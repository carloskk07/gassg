import assert from 'node:assert/strict';
import {createStudioAccountController} from '../scripts/studio-account-controller-v1.mjs';
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',P='10000000-0000-4000-8000-000000000003';
const doc={version:1,theme:'forest',title:'Criação privada',subtitle:'',blocks:[]};
let actor={id:A,verified:true},saved=null,sequence=0,transportError=null,hold=null;
const calls=[],states=[];
const reply=page=>({source:'studio_private_v1',page});
const page=(d,revision=1)=>({id:P,slug:'minha-pagina',revision,draft:d,isPublished:false,publishedRevision:null});
const c=createStudioAccountController({
 currentAccount:()=>actor,requestId:()=>('10000000-0000-4000-8000-'+String(++sequence+10).padStart(12,'0')),
 onChange:s=>states.push(s),
 invoke:async (body,{sessionGuard})=>{
  if(hold)await hold.promise;
  if(!sessionGuard())throw Object.assign(Error('session changed'),{code:'ACCOUNT_CHANGED'});
  calls.push(structuredClone(body));
  if(body.action==='mine')return reply(saved);
  if(transportError){const e=transportError;transportError=null;throw e;}
  if(body.action==='delete'){saved=null;return reply(null);}
  saved=page(body.document,body.action==='create'?1:body.expectedRevision+1);return reply(saved);
 }
});
const reject=(p,code)=>assert.rejects(p,e=>e.code===code);
await reject(c.save({slug:'minha-pagina',document:doc}),'LOAD_REQUIRED');
assert.equal((await c.load()).phase,'empty');
assert.equal((await c.save({slug:'minha-pagina',document:doc})).page.revision,1);
const edited={...doc,title:'Editado'};
transportError=Object.assign(Error('network'),{code:'NETWORK'});
await reject(c.save({document:edited}),'NETWORK');
assert.equal(c.getState().hasRetry,true);
await reject(c.save({document:doc}),'RETRY_PENDING');
await reject(c.load(),'RETRY_PENDING');
const original=calls.at(-1);
assert.equal((await c.retry()).page.revision,2);
assert.deepEqual(calls.at(-1),original,'retry must keep request id and exact body');
assert.equal(c.getState().hasRetry,false);
transportError=Object.assign(Error('conflict'),{code:'REVISION_CONFLICT',status:409});
await reject(c.save({document:doc}),'REVISION_CONFLICT');
assert.equal(c.getState().hasRetry,false);
await c.load();
assert.equal((await c.remove()).page,null);
assert.equal(calls.at(-1).documentId,P);
assert.equal(calls.at(-1).confirmDelete,true);
await c.save({slug:'minha-pagina',document:doc});
let release;hold={promise:new Promise(resolve=>{release=resolve;})};
const inFlight=c.save({document:doc});
const count=calls.length;
actor={id:B,verified:true};c.sync();release();
await reject(inFlight,'ACCOUNT_CHANGED');hold=null;
assert.equal(calls.length,count,'old owner must not be submitted after session changes');
assert.equal(c.getState().page,null);
saved=null;await c.load();
assert.equal(c.getState().phase,'empty');
actor=null;c.sync();assert.equal(c.getState().page,null);
await reject(c.load(),'LOGIN_REQUIRED');
actor={id:A,verified:false};await reject(c.load(),'LOGIN_REQUIRED');
assert.ok(states.some(s=>s.phase==='saving'));
console.log('STUDIO_ACCOUNT_CONTROLLER_OK: load before save, exact replay, conflict, account switch, no anonymous access');
