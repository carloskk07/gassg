import assert from 'node:assert/strict';
import {createExtraWorkspace} from '../scripts/studio-extra-workspace-candidate.mjs';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',id='10000000-0000-4000-8000-000000000003';
let actor={id:a,verified:true,sessionKey:'session-1'},n=10,calls=[],mode='normal',release,stored=null;
const doc={version:1,theme:'forest',title:'Meu projeto <privado>',subtitle:'',blocks:[]};
const deps={currentAccount:()=>actor,requestId:()=>id.slice(0,-3)+String(n++).padStart(3,'0'),invoke:async(body,owner,options)=>{
 assert.equal(options.sessionGuard(),true);calls.push([structuredClone(body),owner]);if(mode==='delay')await new Promise(ok=>release=ok);
 if(mode==='deny')throw Object.assign(Error('denied'),{code:'STUDIO_EXTRA_ACCESS_REQUIRED'});
 if(mode==='list-fail'&&body.action==='list')throw Error('offline');
 const response={source:'studio_extra_candidate_v1'};
 if(body.action==='list')return {...response,projects:stored?[{id:stored.id,revision:stored.revision,title:stored.draft.title,updatedAt:'2026-11-29T00:00:00Z'}]:[]};
 if(body.action==='read')return {...response,project:stored};
 if(body.action==='delete'){stored=null;return {...response,project:null};}
 if(mode==='lost'){stored={id:body.projectId,revision:1,draft:body.document};throw Error('lost ACK');}
 stored={id:body.projectId,revision:body.action==='create'?1:body.expectedRevision+1,draft:body.document};return {...response,project:stored};
}};
const disabled=createExtraWorkspace(deps);await assert.rejects(disabled.list(),{code:'LOGIN_REQUIRED'});assert.equal(calls.length,0);
const c=createExtraWorkspace({...deps,enabled:true});await c.list();c.newProject();c.edit(doc);assert.throws(()=>c.newProject(),{code:'DISCARD_REQUIRED'});
mode='lost';await assert.rejects(c.save());assert.equal(c.getState().hasRetry,true);const sent=calls.at(-1);mode='normal';await c.replay();assert.deepEqual(calls.at(-1),sent);assert.equal(c.getState().page.revision,1);assert.equal(c.getState().dirty,false);
await c.list();assert.equal(c.getState().projects.length,1);assert.ok(c.exportHtml().includes('&lt;privado&gt;'));
assert.equal(c.getState().inventory,'confirmed');
mode='list-fail';await assert.rejects(c.list());assert.equal(c.getState().inventory,'unavailable');assert.deepEqual(c.getState().projects,[]);assert.equal(c.getState().page.revision,1);assert.equal(c.getState().draft.title,doc.title);
mode='normal';await c.list();assert.equal(c.getState().inventory,'confirmed');
c.edit({...doc,title:'Não perder'});mode='deny';await assert.rejects(c.save(),{code:'STUDIO_EXTRA_ACCESS_REQUIRED'});assert.equal(c.getState().draft.title,'Não perder');assert.equal(c.getState().hasRetry,false);mode='normal';await c.open(stored.id,{discard:true});await assert.rejects(c.remove(),{code:'INVALID_REQUEST'});await c.remove({confirmDelete:true});assert.equal(c.getState().page,null);
// Same actor, different sign-in generation: discard old in-flight result.
mode='delay';const old=c.list();actor={id:a,verified:true,sessionKey:'session-2'};
assert.deepEqual(c.getState().projects,[]);assert.equal(c.getState().draft.title,'');
release();await assert.rejects(old,{code:'ACCOUNT_CHANGED'});
assert.equal(c.getState().busy,false);
actor={id:a,verified:true};await assert.rejects(c.list(),{code:'LOGIN_REQUIRED'});
actor={id:a,verified:true,sessionKey:'session-3'};
mode='delay';const pending=c.list();actor={id:b,verified:true,sessionKey:'session-b'};c.getState();release();await assert.rejects(pending,{code:'ACCOUNT_CHANGED'});assert.equal(c.getState().actor,b);assert.deepEqual(c.getState().projects,[]);assert.equal(c.getState().draft.title,'');c.dispose();assert.equal(c.getState().actor,null);
console.log('STUDIO_EXTRA_WORKSPACE_CANDIDATE_OK: disabled gate, exact retry, safe export, explicit discard/delete, denied save retains draft, account switch clears private data');


 // Customer adapter contract: only the canonical Edge and five private
 // operations; never an implicit purchase or unguarded session lookup.
 const {createStudioExtraCustomerTransport}=await import('../scripts/studio-extra-customer-transport-v1.mjs');
 let login={id:a,verified:true,sessionKey:'generation-1'},available=true,guard=true,wireCalls=[],unblock,held=false;
 const dependencies={currentAccount:()=>login,available:()=>available,liveInvoke:async(name,body,options)=>{
  assert.equal(name,'studio-extra');
  if(held)await new Promise(ok=>unblock=ok);
  assert.equal(options.sessionGuard(),guard&&available&&login.sessionKey==='generation-1');
  if(!options.sessionGuard())throw Error('revoked');
  wireCalls.push(body);return {source:'studio_extra_candidate_v1',projects:[]};
 }};
 const disabledTransport=createStudioExtraCustomerTransport(dependencies);
 assert.equal(disabledTransport.currentAccount(),null);
 await assert.rejects(disabledTransport.invoke({action:'list'},a,{sessionGuard:()=>true}),{code:'ACCOUNT_CHANGED'});
 const transport=createStudioExtraCustomerTransport({...dependencies,enabled:true});
 assert.deepEqual(await transport.invoke({action:'list'},a,{sessionGuard:()=>guard}),{source:'studio_extra_candidate_v1',projects:[]});
 await assert.rejects(transport.invoke({action:'checkout'},a,{sessionGuard:()=>true}),{code:'INVALID_REQUEST'});
 await assert.rejects(transport.invoke({action:'list',ownerId:b},a,{sessionGuard:()=>true}),{code:'INVALID_REQUEST'});
 await assert.rejects(transport.invoke({action:'list'},b,{sessionGuard:()=>true}),{code:'ACCOUNT_CHANGED'});
 held=true;const delayed=transport.invoke({action:'list'},a,{sessionGuard:()=>guard});
 login={...login,sessionKey:'generation-2'};unblock();
 await assert.rejects(delayed,{code:'ACCOUNT_CHANGED'});
 assert.equal(wireCalls.length,1);
 available=false;assert.equal(transport.currentAccount(),null);
 available=true;transport.dispose();assert.equal(transport.currentAccount(),null);
 await assert.rejects(transport.invoke({action:'list'},a,{sessionGuard:()=>true}),{code:'ACCOUNT_CHANGED'});
 console.log('STUDIO_EXTRA_CUSTOMER_TRANSPORT_OK: closed default, canonical Edge, private actions, pre-send session guard, same-user revocation, disposal');
