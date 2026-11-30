import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tamaoPagesFunctionsRouting,studioPublicEnabled} from '../scripts/cloudflare-functions-routes-v1-1074.mjs';
import {onRequest as cloudflareStudioRequest} from '../functions/criacao/[[path]].js';
import {createStudioHostedRoute,createStudioPublicReader,STUDIO_PUBLIC_ENDPOINT} from '../scripts/studio-public-route-v1.mjs';
import {runInNewContext} from 'node:vm';
import {hostedStudioPage,projectApprovedSnapshot,validatePublicProjection,publicSlug} from '../scripts/studio-hosted-public-v1.mjs';
const slug='minha-criacao',d={version:1,theme:'midnight',title:'<script>alert(1)</script>',subtitle:'Página pessoal',blocks:[{type:'text',heading:'Sobre',body:'<img src=x onerror=alert(1)>'},{type:'link',label:'Contato',url:'https://example.com.br/?a=1&b=2'}]};
const row={slug,status:'approved',publishedRevision:3,approvedRevision:3,publishedDocument:d,withdrawn:false,draft:{...d,title:'RASCUNHO NÃO PUBLICADO'},owner_id:'PRIVATE',last_request:'PRIVATE'};
const expected=projectApprovedSnapshot(row,slug);
assert.equal(expected.source,'studio_public_v1');
assert.deepEqual(Object.keys(expected).sort(),['source','slug','revision','document','indexable'].sort());
for(const changed of [{status:'pending'},{status:'rejected'},{status:'blocked'},{approvedRevision:2},{withdrawn:true},{publishedDocument:null},{publishedRevision:null},{slug:'outra-criacao'}])assert.equal(projectApprovedSnapshot({...row,...changed},slug),null);
for(const x of ['admin','abc','a--b','a/b','A-b','%2e%2e','a'.repeat(49)])assert.equal(publicSlug(x),false);
let calls=0,payload=expected,throwRead=false;
const readApproved=async s=>{calls++;assert.equal(s,slug);if(throwRead)throw Error('PRIVATE_DATABASE_DETAIL');return payload;};
const req=(path='/criacao/'+slug+'/',method='GET',origin='https://tamao.com.br')=>hostedStudioPage(new Request(origin+path,{method}),{readApproved});
const ok=await req();assert.equal(ok.status,200);
assert.match(ok.headers.get('cache-control'),/no-store/);
assert.match(ok.headers.get('x-robots-tag'),/noindex/);
assert.match(ok.headers.get('content-security-policy'),/frame-ancestors 'none'/);
const html=await ok.text();
assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(html,/<script|<img|PRIVATE|RASCUNHO NÃO PUBLICADO/);
assert.match(html,/rel="nofollow noopener noreferrer"/);
assert.match(html,/a=1&amp;b=2/);
const head=await req('/criacao/'+slug,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
const prior=calls;
for(const path of ['/criacao/admin','/criacao/a--b','/criacao/%2e%2e/secret','/p/'+slug,'/criacao/'+slug+'/private'])assert.equal((await req(path)).status,404);
assert.equal((await req('/criacao/'+slug,'POST')).status,405);
assert.equal((await req('/criacao/'+slug,'GET','https://admin.tamao.com.br')).status,404);
assert.equal(calls,prior);
payload=null;const missing=await req();assert.equal(missing.status,404);assert.doesNotMatch(await missing.text(),new RegExp(slug));
payload={...expected,owner_id:'PRIVATE'};assert.equal((await req()).status,503);
assert.throws(()=>validatePublicProjection({...expected,indexable:true},slug));
payload={...expected,document:{...d,blocks:[{type:'link',label:'x',url:'javascript:alert(1)'}]}};assert.equal((await req()).status,503);
throwRead=true;const unavailable=await req();assert.equal(unavailable.status,503);assert.doesNotMatch(await unavailable.text(),/PRIVATE_DATABASE_DETAIL/);
console.log('STUDIO_HOSTED_PUBLIC_OK: approved snapshot only, strict projection, escaped HTML, noindex, no-store, origin, methods, missing and backend failures');

 // Real service-worker source: a withdrawn page may never return from offline
 // cache or replace the app shell, even if an earlier cached copy exists.
 const listeners=new Map(),requests=[];
 let networkMode='ok';
 runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{
  self:{location:{origin:'https://tamao.com.br'},addEventListener:(name,fn)=>listeners.set(name,fn)},
  URL,Response,Request,AbortController,setTimeout,clearTimeout,
  caches:{open:async()=>{throw Error('Studio must never open CacheStorage');}},
  fetch:async(req,options)=>{requests.push({url:req.url,cache:options?.cache});if(networkMode==='offline')throw Error('OFFLINE');return new Response(networkMode==='withdrawn'?'unavailable':'approved',{status:networkMode==='withdrawn'?404:200});}
 });
 const fetchEvent=(pathname,mode='navigate')=>{
  let response;
  listeners.get('fetch')({request:{method:'GET',url:'https://tamao.com.br'+pathname,mode},respondWith:p=>{response=p;}});
  assert.ok(response);return response;
 };
 assert.equal((await fetchEvent('/criacao/minha-criacao/')).status,200);
 networkMode='withdrawn';
 assert.equal((await fetchEvent('/criacao/minha-criacao/?v=old')).status,404);
 assert.equal((await fetchEvent('/cria%63ao/minha-criacao/','cors')).status,404);
 networkMode='offline';
 await assert.rejects(fetchEvent('/criacao/minha-criacao/'),/OFFLINE/);
 assert.equal(requests.length,4);
 assert.ok(requests.every(x=>x.cache==='no-store'));
 console.log('STUDIO_PUBLIC_PWA_OK: network-only, immediate withdrawal, no CacheStorage and no offline copy');

 // Test the complete candidate transport and renderer with controlled HTTP.
 const pubKey='sb_publishable_test_only_0123456789';
 let upstreamCalls=0,upstreamStatus=200,upstreamBody=JSON.stringify(expected),upstreamHeaders={'content-type':'application/json','cache-control':'private, no-store'};
 const route=createStudioHostedRoute({publicKey:pubKey,fetcher:async(url,options)=>{
  upstreamCalls++;
  assert.equal(url,STUDIO_PUBLIC_ENDPOINT);
  assert.equal(options.method,'POST');
  assert.deepEqual(options.headers,{'Content-Type':'application/json','Cache-Control':'no-store',apikey:pubKey});
  assert.deepEqual(JSON.parse(options.body),{action:'view',slug});
  assert.equal(options.redirect,'manual');
  // Legacy Pages compatibility rejects Request.cache before dispatch.
  assert.equal(Object.hasOwn(options,'cache'),false);
  assert.equal(Object.hasOwn(options,'credentials'),false);
  assert.equal(Object.hasOwn(options,'cf'),false);
  return new Response(upstreamBody,{status:upstreamStatus,headers:upstreamHeaders});
 }});
 const routed=()=>route(new Request('https://tamao.com.br/criacao/'+slug+'/?secret=ignored',{headers:{Cookie:'private=secret',Authorization:'Bearer private'}}));
 assert.equal((await routed()).status,200);
 const called=upstreamCalls;
 assert.equal((await route(new Request('https://admin.tamao.com.br/criacao/'+slug))).status,404);
 assert.equal((await route(new Request('https://tamao.com.br/criacao/admin'))).status,404);
 assert.equal(upstreamCalls,called);
 upstreamStatus=404;upstreamBody=JSON.stringify({error:'NOT_FOUND'});assert.equal((await routed()).status,404);
 upstreamBody=JSON.stringify({message:'Function not found'});assert.equal((await routed()).status,503);
 // A redirect is never followed, even with a valid-looking body and headers.
 upstreamHeaders={'content-type':'application/json','cache-control':'private, no-store',location:'https://external.invalid/redirect'};
 upstreamBody=JSON.stringify(expected);
 for(const status of [301,302,303,307,308]){
  const before=upstreamCalls;upstreamStatus=status;
  const denied=await routed();
  assert.equal(denied.status,503);
  assert.equal(denied.headers.get('x-tamao-studio-diagnostic'),'STUDIO_UPSTREAM_REDIRECT');
  assert.equal(denied.headers.get('location'),null);
  assert.equal(upstreamCalls,before+1,'No second request to redirected destination');
 }
 upstreamHeaders={'content-type':'application/json','cache-control':'private, no-store'};
 upstreamStatus=401;assert.equal((await routed()).status,503);
 upstreamStatus=429;assert.equal((await routed()).status,503);
 upstreamStatus=200;upstreamBody=JSON.stringify({...expected,owner_id:'PRIVATE'});assert.equal((await routed()).status,503);
 upstreamBody=' '.repeat(65537);assert.equal((await routed()).status,503);
 upstreamBody=JSON.stringify(expected);upstreamHeaders={'content-type':'text/html','cache-control':'private, no-store'};assert.equal((await routed()).status,503);
 upstreamHeaders={'content-type':'application/json','cache-control':'public, max-age=60'};const cacheUnsafe=await routed();assert.equal(cacheUnsafe.status,503);assert.equal(cacheUnsafe.headers.get('x-tamao-studio-diagnostic'),'STUDIO_UPSTREAM_CACHE_UNSAFE');
 upstreamHeaders={'content-type':'application/json','cache-control':'private, no-store'};assert.equal((await routed()).status,200);
 assert.throws(()=>createStudioPublicReader({publicKey:'sb_secret_not_a_public_key'}),/PUBLIC_KEY_REQUIRED/);
 const timeoutRoute=createStudioHostedRoute({publicKey:pubKey,timeoutMs:20,fetcher:(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('timed out')),{once:true}))});
 const timedOut=await timeoutRoute(new Request('https://tamao.com.br/criacao/'+slug));
 assert.equal(timedOut.status,503);assert.equal(timedOut.headers.get('x-tamao-studio-diagnostic'),'STUDIO_UPSTREAM_TIMEOUT');
 const runtimeRoute=createStudioHostedRoute({publicKey:pubKey,fetcher:async()=>{throw new TypeError('Illegal invocation: private detail');}});
 const failedRuntime=await runtimeRoute(new Request('https://tamao.com.br/criacao/'+slug));
 assert.equal(failedRuntime.status,503);assert.equal(failedRuntime.headers.get('x-tamao-studio-diagnostic'),'STUDIO_UPSTREAM_INVOCATION');
 assert.doesNotMatch(await failedRuntime.text(),/private detail/);
 const savedFetch=globalThis.fetch;
 try{
  globalThis.fetch=function(url,options){
   assert.equal(this,globalThis,'runtime receiver must survive transport delegation');
   assert.equal(url,STUDIO_PUBLIC_ENDPOINT);
   assert.equal(options.method,'POST');
   return Promise.resolve(new Response(JSON.stringify({error:'NOT_FOUND'}),{status:404,headers:{'content-type':'application/json','cache-control':'no-store'}}));
  };
  const defaultRoute=createStudioHostedRoute({publicKey:pubKey});
  const missingRuntime=await defaultRoute(new Request('https://tamao.com.br/criacao/'+slug));
  assert.equal(missingRuntime.status,404);
  assert.equal(missingRuntime.headers.get('x-tamao-studio-diagnostic'),null);
 }finally{globalThis.fetch=savedFetch;}
 console.log('STUDIO_HOSTED_TRANSPORT_OK: fixed upstream, no forwarded session, bounded JSON, timeout, private projection, 404 only for canonical withdrawal');

 // Real routing configuration, including enabled release, explicit rollback and portal isolation.
 assert.equal(studioPublicEnabled({}),true);
 assert.equal(studioPublicEnabled({TAMAO_STUDIO_PUBLIC_ENABLED:'0'}),false);
 assert.equal(studioPublicEnabled({TAMAO_STUDIO_PUBLIC_ENABLED:'1'}),true);
 assert.throws(()=>studioPublicEnabled({TAMAO_STUDIO_PUBLIC_ENABLED:'yes'}));
 const paths=(role,studioPublic)=>JSON.parse(tamaoPagesFunctionsRouting(role,{studioPublic})).include;
 assert.deepEqual(paths('customer',false),['/p/*','/agenda/*']);
 assert.deepEqual(paths('customer',true),['/p/*','/agenda/*','/criacao','/criacao/*']);
 for(const role of ['merchant','admin'])assert.deepEqual(paths(role,true),paths(role,false));
 const routeSource=readFileSync(new URL('../functions/criacao/[[path]].js',import.meta.url),'utf8');
 const backend=readFileSync(new URL('../js/backend.js',import.meta.url),'utf8');
 const key=backend.match(/publishableKey:'(sb_publishable_[A-Za-z0-9_-]+)'/)[1];
 assert.ok(routeSource.includes("const PUBLIC_KEY='"+key+"';"),'Cloudflare public key must match canonical customer configuration');
 for(const url of ['https://tamao.com.br/criacao/','https://tamao.com.br/criacao/admin','https://admin.tamao.com.br/criacao/'+slug]){
  const res=await cloudflareStudioRequest({request:new Request(url)});
  assert.equal(res.status,404);
  assert.match(res.headers.get('cache-control'),/no-store/);
 }
 // Official Pages adapter allows a bounded cold start without weakening
 // the canonical 404, redirect, cache or private-data requirements.
 const savedTimer=globalThis.setTimeout;
 const recordedBudgets=[];
 try{
  globalThis.setTimeout=(fn,ms,...args)=>{recordedBudgets.push(ms);return savedTimer(fn,ms,...args);};
  globalThis.fetch=async(url,options)=>{
   assert.equal(url,STUDIO_PUBLIC_ENDPOINT);
   assert.equal(options.redirect,'manual');
   assert.equal(options.signal.aborted,false);
   return new Response(JSON.stringify({error:'NOT_FOUND'}),{status:404,headers:{'content-type':'application/json','cache-control':'private, no-store'}});
  };
  const missingOfficial=await cloudflareStudioRequest({request:new Request('https://tamao.com.br/criacao/'+slug)});
  assert.equal(missingOfficial.status,404);
  assert.match(missingOfficial.headers.get('cache-control'),/no-store/);
  assert.deepEqual(recordedBudgets,[5000],'Official route must retain an explicit bounded 5s latency ceiling');
 }finally{globalThis.fetch=savedFetch;globalThis.setTimeout=savedTimer;}
 console.log('STUDIO_CLOUDFLARE_ROUTE_OK: real route adapter, customer-only release gate, canonical public key and strict origin');

 // Public form is reachable without JS or credentials. A report never
 // changes page visibility, forwards personal fields, or accepts stale content.
 const reportCalls=[];
 const reportRoute=hostedRequest=>hostedStudioPage(hostedRequest,{readApproved:async()=>expected,report:async(...args)=>{reportCalls.push(args);return args[1]===3?true:null;}});
 const reportUrl='https://tamao.com.br/criacao/'+slug+'/denunciar';
 const pageWithReport=await reportRoute(new Request('https://tamao.com.br/criacao/'+slug+'/'));
 assert.match(await pageWithReport.text(),/Denunciar esta página/);
 const form=await reportRoute(new Request(reportUrl));
 assert.equal(form.status,200);assert.match(form.headers.get('content-security-policy'),/form-action 'self'/);
 assert.match(await form.text(),/name="snapshotRevision" value="3"/);
 const reportPost=(body,origin='https://tamao.com.br')=>reportRoute(new Request(reportUrl,{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body}));
 assert.equal((await reportPost('snapshotRevision=3&reason=privacy')).status,200);
 assert.deepEqual(reportCalls,[[slug,3,'privacy']]);
 assert.equal((await reportPost('snapshotRevision=3&reason=privacy','https://evil.example')).status,403);
 assert.equal((await reportPost('snapshotRevision=3&reason=privacy&email=x')).status,400);
 assert.equal((await reportPost('snapshotRevision=3&reason=privacy&reason=fraud')).status,400);
 assert.equal((await reportPost('snapshotRevision=3&reason='+('x'.repeat(600)))).status,400);
 assert.equal(reportCalls.length,1);
 assert.equal((await reportPost('snapshotRevision=2&reason=privacy')).status,404);
 console.log('STUDIO_REPORT_FORM_OK: no visitor credentials, bounded categories, exact snapshot, origin and input checks');
