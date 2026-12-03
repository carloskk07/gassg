// Candidate owner-only reader for additional private Studio projects.
// Not shipped or mounted by any portal. No purchase, write or entitlement logic.
// The future adapter must use existing verified customer transport and revoke
// the reader on session generation changes; a list is never proof of paid access.
import {validateDocument} from './studio-document-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const revision=x=>Number.isSafeInteger(x)&&x>=1;
const fail=code=>Object.assign(Error(code),{code});
function parseList(r){
 if(!exact(r,['source','projects'])||r.source!=='studio_extra_candidate_v1'||!Array.isArray(r.projects)||r.projects.length>4)throw fail('INVALID_RESPONSE');
 const seen=new Set();
 return r.projects.map(p=>{
  if(!exact(p,['id','revision','title','updatedAt'])||typeof p.id!=='string'||!UUID.test(p.id)||!revision(p.revision)||typeof p.title!=='string'||!p.title.trim()||p.title.length>90||typeof p.updatedAt!=='string'||!Number.isFinite(Date.parse(p.updatedAt)))throw fail('INVALID_RESPONSE');
  const id=p.id.toLowerCase();
  if(seen.has(id))throw fail('INVALID_RESPONSE');seen.add(id);
  return {id,revision:p.revision,title:p.title,updatedAt:new Date(p.updatedAt).toISOString()};
 });
}
function parseProject(r,id){
 if(!exact(r,['source','project'])||r.source!=='studio_extra_candidate_v1'||!exact(r.project,['id','revision','draft'])||r.project.id!==id||!revision(r.project.revision))throw fail('INVALID_RESPONSE');
 let draft;try{draft=validateDocument(r.project.draft);}catch{throw fail('INVALID_RESPONSE');}
 return {id,revision:r.project.revision,draft};
}
export function createStudioExtraReadController({currentAccount,invoke,onChange=()=>{}}){
 let scope='',epoch=0,phase='idle',projects=[],selected=null,error=null,listed=false,disposed=false;
 const account=()=>{
  const a=currentAccount();
  return !disposed&&a?.verified===true&&typeof a.id==='string'&&UUID.test(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0
   ?JSON.stringify([a.id.toLowerCase(),a.sessionKey]):'';
 };
 const state=()=>({phase,projects:projects.map(x=>({...x})),selected:selected?{...selected,draft:structuredClone(selected.draft)}:null,error,listed});
 const emit=()=>onChange(state());
 function clear(next=''){epoch++;scope=next;phase='idle';projects=[];selected=null;error=null;listed=false;}
 function sync(){const next=account();if(next!==scope){clear(next);emit();}return !!next;}
 function start(){if(!sync())throw fail('LOGIN_REQUIRED');const lease=++epoch,owner=scope;phase='loading';error=null;selected=null;emit();return ()=>epoch===lease&&scope===owner&&account()===owner;}
 function failure(current,e,listing){
  if(!current())return false;
  phase='error';selected=null;
  if(listing||e?.status===401||e?.status===403){projects=[];listed=false;}
  error=e?.code==='INVALID_RESPONSE'?'INVALID_RESPONSE':e?.status===429?'RATE_LIMITED':e?.status===401||e?.status===403?'ACCESS_DENIED':'UNAVAILABLE';
  emit();return false;
 }
 async function list(){
  if(!sync())return false;
  projects=[];listed=false;const current=start();
  try{const r=await invoke({action:'list'},{sessionGuard:current});if(!current())return false;
   projects=parseList(r);listed=true;phase='ready';emit();return true;
  }catch(e){return failure(current,e,true);}
 }
 async function read(id){
  if(!sync()||!listed||phase==='loading'||!projects.some(p=>p.id===id))return false;
  const current=start();
  try{const r=await invoke({action:'read',projectId:id},{sessionGuard:current});if(!current())return false;
   const result=parseProject(r,id);
   if(result.revision<projects.find(p=>p.id===id).revision)throw fail('INVALID_RESPONSE');
   selected=result;phase='ready';emit();return true;
  }catch(e){return failure(current,e,false);}
 }
 function getState(){sync();return state();}
 function reset(){clear();emit();}
 function dispose(){disposed=true;reset();}
 return Object.freeze({list,read,getState,reset,dispose});
}
