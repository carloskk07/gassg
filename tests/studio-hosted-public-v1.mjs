import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
