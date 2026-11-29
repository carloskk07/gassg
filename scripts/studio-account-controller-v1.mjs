// Candidate account-bound controller. No persistence, no network by itself.
// Adapter invokes the existing authenticated customer transport with a guard.
// A private document is discarded on account change; never auto-save or publish.
import {validateDocument} from './studio-document-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const clone=d=>validateDocument(d);
const fail=code=>Object.assign(new Error(code),{code});
export function createStudioAccountController({currentAccount,invoke,requestId,onChange=()=>{}}){
 let owner=null,epoch=0,page=null,pending=null,busy=false,phase='idle',error=null;
 const account=()=>{const a=currentAccount();return a&&UUID.test(a.id||'')&&a.verified===true?a.id.toLowerCase():null;};
 const state=()=>({phase,busy,error,page:page?{...page,draft:clone(page.draft)}:null,hasRetry:pending!==null});
 function emit(){onChange(state());}
 function reset(){epoch++;owner=null;page=null;pending=null;busy=false;phase='idle';error=null;emit();}
 function sync(){if(owner&&account()!==owner){reset();return false;}return true;}
 function getState(){sync();return state();}
 function start(){sync();if(busy)throw fail('BUSY');const actor=account();if(!actor)throw fail('LOGIN_REQUIRED');if(owner!==actor){reset();owner=actor;}const version=++epoch;busy=true;phase='loading';error=null;emit();return {actor,version};}
 function guard(op){return epoch===op.version&&owner===op.actor&&account()===op.actor;}
 function accept(response){
  if(response?.source!=='studio_private_v1')throw fail('INVALID_RESPONSE');
  const p=response.page;
  if(p===null)return null;
  if(!p||!UUID.test(p.id||'')||typeof p.slug!=='string'||!Number.isSafeInteger(p.revision)||p.revision<1||p.isPublished!==false||p.publishedRevision!==null)throw fail('INVALID_RESPONSE');
  return {id:p.id,slug:p.slug,revision:p.revision,draft:clone(p.draft),isPublished:false,publishedRevision:null};
 }
 function finish(op,err){
  if(!guard(op)){if(epoch===op.version)reset();throw fail('ACCOUNT_CHANGED');}
  busy=false;error=err?.code||null;phase=err?'error':(page?'ready':'empty');emit();
 }
 async function load({discardRetry=false}={}){
  sync();if(pending&&!discardRetry)throw fail('RETRY_PENDING');
  const op=start();
  try{const res=await invoke({action:'mine'},{sessionGuard:()=>guard(op)});if(!guard(op))throw fail('ACCOUNT_CHANGED');page=accept(res);pending=null;finish(op);return state();}
  catch(e){finish(op,e);throw e;}
 }
 async function send(body){
  const op=start();
  // Set retry before I/O so a lost acknowledgement uses the identical request.
  pending=body;phase='saving';emit();
  try{
   const res=await invoke(body,{sessionGuard:()=>guard(op)});
   if(!guard(op))throw fail('ACCOUNT_CHANGED');
   const next=accept(res);
   if(body.action==='delete'){if(next!==null)throw fail('INVALID_RESPONSE');}
   else if(!next||next.revision!==(body.action==='create'?1:body.expectedRevision+1)||next.slug!==(body.action==='create'?body.slug:page?.slug)|| (body.action==='save'&&next.id!==page?.id))throw fail('INVALID_RESPONSE');
   page=next;pending=null;finish(op);return state();
  }catch(e){
   if(guard(op)&&[400,401,403,404,409,413].includes(e?.status))pending=null;
   finish(op,e);throw e;
  }
 }
 async function save({slug,document}){
  sync();if(!owner||!['ready','empty','error'].includes(phase))throw fail('LOAD_REQUIRED');
  if(busy)throw fail('BUSY');if(pending)throw fail('RETRY_PENDING');
  const d=clone(document),key=requestId();if(!UUID.test(key))throw fail('INVALID_REQUEST_ID');
  if(!page&&(typeof slug!=='string'||!(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).test(slug)||slug.length<4||slug.length>48))throw fail('INVALID_SLUG');
  const body=page?{action:'save',requestId:key,documentId:page.id,expectedRevision:page.revision,document:d}:{action:'create',requestId:key,slug,document:d};
  return send(body);
 }
 async function remove(){
  sync();if(!owner||!page)throw fail('LOAD_REQUIRED');if(busy)throw fail('BUSY');if(pending)throw fail('RETRY_PENDING');
  const key=requestId();if(!UUID.test(key))throw fail('INVALID_REQUEST_ID');
  return send({action:'delete',requestId:key,documentId:page.id,expectedRevision:page.revision,confirmDelete:true});
 }
 async function retry(){sync();if(!pending)throw fail('NO_RETRY');if(busy)throw fail('BUSY');return send(pending);}
 return Object.freeze({getState,load,save,remove,retry,reset,sync});
}
