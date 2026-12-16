import assert from 'node:assert/strict';
import {verifyOfficialSeo,verifyOfficialSeoSelfTest} from './official-seo-http-proof-v1.mjs';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {studioPublicEnabled} from '../scripts/cloudflare-functions-routes-v1-1074.mjs';
import {STUDIO_PUBLIC_ENDPOINT} from '../scripts/studio-public-route-v1.mjs';
// Official read-only preflight. Never create accounts, drafts, reviews or
// reports in production. The API's normal abuse counters may increment.
// Retry only the observed transport timeout, never an HTTP response or assertion.
function createReadOnlyRequest(fetchImpl=fetch,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),warn=console.warn){
 return async function request(url,options={}){
  for(let attempt=1;attempt<=2;attempt++){
   try{
    return await fetchImpl(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   }catch(error){
    if(error?.name!=='TimeoutError'||attempt===2)throw error;
    warn('STUDIO_PREFLIGHT_TIMEOUT_RETRY: '+new URL(url).origin+' attempt=2/2');
    await delay(750);
   }
  }
 };
}
async function verifyRetryContract(){
 const url='https://example.invalid/probe';
 const timeout=()=>new DOMException('test timeout','TimeoutError');
 let calls=0,signals=[],delays=[],warnings=[];
 const recovered=createReadOnlyRequest(async(_url,options)=>{
  calls++;signals.push(options.signal);
  assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
  assert.equal(options.method,'POST');assert.equal(options.body,'{"action":"mine"}');
  if(calls===1)throw timeout();
  return new Response('{}',{status:400});
 },async ms=>delays.push(ms),message=>warnings.push(message));
 assert.equal((await recovered(url,{method:'POST',body:'{"action":"mine"}'})).status,400);
 assert.equal(calls,2);assert.notEqual(signals[0],signals[1]);
 assert.deepEqual(delays,[750]);assert.equal(warnings.length,1);
 calls=0;
 const persistent=createReadOnlyRequest(async()=>{calls++;throw timeout();},async()=>{},()=>{});
 await assert.rejects(persistent(url),{name:'TimeoutError'});assert.equal(calls,2);
 for(const status of [401,403,404,429,503]){
  calls=0;
  const rejected=createReadOnlyRequest(async()=>{calls++;return new Response('{}',{status});},async()=>assert.fail('unexpected delay'),()=>assert.fail('unexpected retry'));
  assert.equal((await rejected(url)).status,status);assert.equal(calls,1);
 }
 for(const error of [new TypeError('redirect disallowed'),new DOMException('aborted','AbortError')]){
  calls=0;
  const invalid=createReadOnlyRequest(async()=>{calls++;throw error;},async()=>assert.fail('unexpected delay'),()=>assert.fail('unexpected retry'));
  await assert.rejects(invalid(url),e=>e===error);assert.equal(calls,1);
 }
 console.log('STUDIO_PREFLIGHT_RETRY_CONTRACT_OK: bounded timeout retry, fresh signal, HTTP and other errors not retried');
}

if(process.argv.includes('--self-test')){
 await verifyRetryContract();
 await verifyOfficialSeoSelfTest();
 const source=readFileSync(new URL(import.meta.url),'utf8');
 assert.ok(source.includes("if(process.env.TAMAO_REQUIRE_OFFICIAL_SEO==='1'||process.env.TAMAO_REQUIRE_STUDIO_PUBLIC_ROUTE==='1')await verifyOfficialSeo(request);"));
}else{
const backend=readFileSync(new URL('../js/backend.js',import.meta.url),'utf8');
const key=backend.match(/publishableKey:'(sb_publishable_[A-Za-z0-9_-]+)'/)[1];
const slug='studio-probe-'+randomUUID().replaceAll('-','');
const request=createReadOnlyRequest();
async function edge(body,extra={}){
 const res=await request(STUDIO_PUBLIC_ENDPOINT,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...extra},body:JSON.stringify(body)});
 assert.match(res.headers.get('cache-control')||'',/no-store/);
 return {status:res.status,data:await res.json()};
}
assert.deepEqual(await edge({action:'view',slug}),{status:404,data:{error:'NOT_FOUND'}});
assert.equal((await edge({action:'mine'})).status,400);
assert.equal((await edge({action:'view',slug},{Authorization:'Bearer invalid'})).status,401);
assert.equal((await edge({action:'view',slug},{Origin:'https://invalid.example'})).status,403);
const customer='https://tamao.com.br',admin='https://admin.tamao.com.br',partner='https://parceiro.tamao.com.br';
const sw=await request(customer+'/sw.js?studio-preflight='+slug);
assert.equal(sw.status,200);
const worker=await sw.text();
assert.match(worker,/if\(\/\^\\\/criacao\(\?:\\\/\|\$\)\/i\.test\(route\)\)\s*\{\s*event\.respondWith\(fetch\(req,\{cache:'no-store'\}\)\);/);
console.log('STUDIO_OFFICIAL_EDGE_PREFLIGHT_OK: canonical missing, rejected private/forged/origin requests, served network-only SW');
if(process.env.TAMAO_REQUIRE_STUDIO_PUBLIC_ROUTE==='1'&&studioPublicEnabled()){
 for(const path of ['/criacao/'+slug+'/','/criacao/'+slug+'/denunciar','/criacao/admin']){
  const r=await request(customer+path);
  if(r.status!==404)console.log('STUDIO_OFFICIAL_ROUTE_DIAGNOSTIC: status='+r.status+' code='+(r.headers.get('x-tamao-studio-diagnostic')||'none'));
  assert.equal(r.status,404,path);
  assert.match(r.headers.get('cache-control')||'',/no-store/);
  assert.match(r.headers.get('x-robots-tag')||'',/noindex/);
  assert.match(r.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
  assert.match(await r.text(),/Página indisponível/);
 }
 const owner=await request(customer+'/js/studio-account-portal-candidate.js');
 assert.equal(owner.status,200);assert.match(await owner.text(),/const publicationEnabled=true;/);
 const mod=await request(admin+'/js/studio-moderation-admin-v1.js');
 assert.equal(mod.status,200);assert.match(await mod.text(),/createStudioModerationController/);
 for(const origin of [customer,partner]){
  const absent=await request(origin+'/js/studio-moderation-admin-v1.js');
  assert.ok(absent.status===404||!((await absent.text()).includes('export function createStudioModerationController')),origin+' leaked Admin module');
 }
 console.log('STUDIO_OFFICIAL_ROUTE_OK: canonical 404, no-store, noindex, owner/Admin assets and role isolation');
}
// Search discovery is independent of whether user-created pages are enabled.
if(process.env.TAMAO_REQUIRE_OFFICIAL_SEO==='1'||process.env.TAMAO_REQUIRE_STUDIO_PUBLIC_ROUTE==='1')await verifyOfficialSeo(request);
}
