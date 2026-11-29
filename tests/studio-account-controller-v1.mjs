import assert from 'node:assert/strict';
import {createStudioModerationController} from '../scripts/studio-moderation-admin-v1.mjs';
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

 // Publication uses the same account, document revision and retry discipline.
 let pubActor={id:A,verified:true},stored=page(doc),pubStatus='private',snapshotRevision=null,pubError=null,wrongRead=false,holdPub=null;
 const pubCalls=[],privateCalls=[];
 const dto=()=>({documentId:stored.id,slug:stored.slug,revision:stored.revision,status:pubStatus,snapshotRevision});
 const publicationReply=()=>({source:'studio_publication_v1',publication:dto()});
 const pub=createStudioAccountController({
  currentAccount:()=>pubActor,requestId:()=>('10000000-0000-4000-8000-'+String(++sequence+100).padStart(12,'0')),
  invoke:async(body,{sessionGuard})=>{assert.ok(sessionGuard());privateCalls.push(body);return reply(stored);},
  invokePublication:async(body,{sessionGuard})=>{
   if(holdPub)await holdPub;
   if(!sessionGuard())throw Object.assign(Error('changed'),{code:'ACCOUNT_CHANGED'});
   pubCalls.push(structuredClone(body));
   if(body.action==='mine')return wrongRead?{source:'studio_publication_v1',publication:{...dto(),revision:999}}:publicationReply();
   if(pubError){const e=pubError;pubError=null;throw e;}
   assert.equal(body.documentId,stored.id);assert.equal(body.expectedRevision,stored.revision);
   snapshotRevision=body.action==='submit'?stored.revision:null;
   pubStatus=body.action==='submit'?'pending':'withdrawn';
   stored={...stored,revision:stored.revision+1};return publicationReply();
  }
 });
 assert.equal((await pub.load()).publication.status,'private');
 await reject(pub.publish('submit'),'PUBLIC_CONFIRMATION_REQUIRED');
 pubError=Object.assign(Error('network'),{code:'NETWORK'});
 await reject(pub.publish('submit',{confirmPublic:true}),'NETWORK');
 assert.equal(pub.getState().publicationRetry,true);
 const submitBody=pubCalls.at(-1);
 await reject(pub.save({document:doc}),'RETRY_PENDING');
 assert.equal((await pub.retry()).publication.status,'pending');
 assert.deepEqual(pubCalls.at(-1),submitBody);
 assert.equal(pub.getState().page.revision,2);
 await reject(pub.publish('submit',{confirmPublic:true}),'PUBLICATION_BLOCKED');
 pubStatus='approved';stored={...stored,revision:3};
 assert.equal((await pub.load()).publication.status,'approved');
 assert.equal((await pub.publish('withdraw')).publication.status,'withdrawn');
 assert.equal(pub.getState().page.revision,4);
 wrongRead=true;assert.equal((await pub.load()).publication,null);
 await reject(pub.publish('submit',{confirmPublic:true}),'LOAD_REQUIRED');
 wrongRead=false;await pub.load();
 let releasePub;holdPub=new Promise(resolve=>{releasePub=resolve;});
 const inFlightPub=pub.publish('submit',{confirmPublic:true});
 const before=pubCalls.length;pubActor={id:B,verified:true};pub.sync();releasePub();
 await reject(inFlightPub,'ACCOUNT_CHANGED');assert.equal(pubCalls.length,before);
 assert.equal(pub.getState().publication,null);assert.equal(pub.getState().page,null);
 await reject(c.publish('submit',{confirmPublic:true}),'PUBLICATION_DISABLED');
 console.log('STUDIO_OWNER_PUBLICATION_OK: consent, shared revision, exact retry, stale read, withdrawal and account isolation');

 // Admin uses only the submitted snapshot, with exact review and request IDs.
 let moderator={id:A,role:'superadmin',verified:true},moderationError=null,moderationHold=null,moderationReplyInvalid=false;
 const moderateCalls=[];
 const entry={documentId:P,slug:'minha-pagina',revision:4,snapshotRevision:3,document:doc,submittedAt:'2026-11-29T00:00:00Z'};
 const mc=createStudioModerationController({
  currentAdmin:()=>moderator,requestId:()=>('10000000-0000-4000-8000-'+String(++sequence+1000).padStart(12,'0')),
  invoke:async(body,{sessionGuard})=>{
   if(moderationHold)await moderationHold;
   if(!sessionGuard())throw Object.assign(Error('changed'),{code:'ACCOUNT_CHANGED'});
   moderateCalls.push(structuredClone(body));
   if(body.action==='queue')return {source:'studio_publication_queue_v1',items:[moderationReplyInvalid?{...entry,owner_id:'PRIVATE'}:entry]};
   if(moderationError){const e=moderationError;moderationError=null;throw e;}
   return {source:'studio_publication_v1',publication:{documentId:P,slug:entry.slug,revision:5,status:{approve:'approved',reject:'rejected',block:'blocked'}[body.action],snapshotRevision:body.action==='approve'?3:null}};
  }
 });
 await reject(mc.decide(P,'approve'),'REVIEW_STALE');
 assert.equal((await mc.load()).items[0].document.title,doc.title);
 moderationError=Object.assign(Error('lost response'),{code:'NETWORK'});
 await reject(mc.decide(P,'approve'),'NETWORK');
 const decision=moderateCalls.at(-1);
 assert.equal(decision.snapshotRevision,3);assert.equal(decision.expectedRevision,4);
 await reject(mc.load(),'RETRY_PENDING');await reject(mc.decide(P,'reject'),'RETRY_PENDING');
 assert.equal((await mc.retry()).pending,null);assert.deepEqual(moderateCalls.at(-1),decision);
 assert.equal(mc.getState().items,null);
 moderationReplyInvalid=true;await reject(mc.load(),'INVALID_RESPONSE');assert.equal(mc.getState().items,null);
 moderationReplyInvalid=false;await mc.load();
 moderationError=Object.assign(Error('conflict'),{status:409,code:'REVISION_CONFLICT'});
 await reject(mc.decide(P,'reject'),'REVISION_CONFLICT');assert.equal(mc.getState().pending,null);assert.equal(mc.getState().items,null);
 await mc.load();
 let releaseModeration;moderationHold=new Promise(resolve=>{releaseModeration=resolve;});
 const inFlightDecision=mc.decide(P,'block');const callsBefore=moderateCalls.length;
 moderator={id:A,role:'operations',verified:true};mc.sync();releaseModeration();
 await reject(inFlightDecision,'ACCOUNT_CHANGED');assert.equal(moderateCalls.length,callsBefore);assert.equal(mc.getState().items,null);
 await reject(mc.load(),'ADMIN_ACCESS_DENIED');
 console.log('STUDIO_MODERATION_CONTROLLER_OK: submitted snapshot, exact decision retry, stale conflict, private DTO refusal and role revocation');
