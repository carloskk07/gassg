// Candidate private project manager; not imported by the published Studio.
// invoke must bind the supplied actor to its verified session, not a body ID.
import {validateDocument,renderDocument} from './studio-document-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fault=code=>Object.assign(Error(code),{code});
const empty=()=>({version:1,theme:'forest',title:'',subtitle:'',blocks:[]});
const copy=x=>structuredClone(x);
export function createExtraWorkspace({currentAccount,invoke,requestId,onChange=()=>{},enabled=false}){
 let actor=null,sessionScope='',epoch=0,disposed=false,projects=[],page=null,draft=empty(),dirty=false,busy=false,retry=null,error=null,loaded=false;
 // A verified identity alone is insufficient after sign-out/re-login.
 // Require an opaque session generation, not a JWT or persisted secret.
 const identity=()=>{const a=currentAccount();return !disposed&&enabled===true&&a?.verified===true&&typeof a.id==='string'&&UUID.test(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id.toLowerCase(),scope:JSON.stringify([a.id.toLowerCase(),a.sessionKey])}:null;};
 function snapshot(){return copy({actor,projects,page,draft,dirty,busy,hasRetry:!!retry,error,loaded});}
 function notify(){if(!disposed)onChange(snapshot());}
 function sync(){const next=identity(),scope=next?.scope||'';if(scope!==sessionScope){epoch++;sessionScope=scope;actor=next?.id||null;projects=[];page=null;draft=empty();dirty=false;busy=false;retry=null;error=null;loaded=false;notify();}return actor;}
 function check(){if(!sync())throw fault('LOGIN_REQUIRED');if(busy)throw fault('BUSY');}
 function safePage(raw,id){if(!raw||raw.id!==id||!Number.isSafeInteger(raw.revision)||raw.revision<1)throw fault('UNAVAILABLE');return {id,revision:raw.revision,draft:validateDocument(raw.draft)};}
 function safeList(raw){if(!Array.isArray(raw)||raw.length>4)throw fault('UNAVAILABLE');const ids=new Set();return raw.map(x=>{if(!x||!UUID.test(x.id)||ids.has(x.id)||!Number.isSafeInteger(x.revision)||x.revision<1||typeof x.title!=='string'||x.title.length>90||!Number.isFinite(Date.parse(x.updatedAt)))throw fault('UNAVAILABLE');ids.add(x.id);return {id:x.id,revision:x.revision,title:x.title,updatedAt:x.updatedAt};});}
 async function run(body,accept,{mutation=false}={}){
  check();const owner=actor,lease=epoch,scope=sessionScope;
  const current=()=>!disposed&&epoch===lease&&sessionScope===scope&&identity()?.scope===scope;
  busy=true;error=null;notify();
  try{
   if(!current())throw fault('ACCOUNT_CHANGED');
   const result=await invoke(copy(body),owner,{sessionGuard:current});
   if(!current())throw fault('ACCOUNT_CHANGED');
   if(result?.source!=='studio_extra_candidate_v1')throw fault('UNAVAILABLE');
   accept(result);retry=null;return snapshot();
  }catch(e){
   if(!current()){sync();throw fault('ACCOUNT_CHANGED');}
   if(current()){const code=e?.code||'UNAVAILABLE';error=code;
    // Unconfirmed requests are replayed byte-for-byte; definitive denials
    // leave the editor intact, never silently replace user content.
    if(mutation&&!['STUDIO_EXTRA_ACCESS_REQUIRED','STUDIO_EXTRA_NOT_FOUND','STUDIO_EXTRA_REVISION_CONFLICT','STUDIO_EXTRA_REPLAY_CONFLICT','STUDIO_EXTRA_EXISTS','STUDIO_EXTRA_CAPACITY','STUDIO_EXTRA_REVIEW_REQUIRED','INVALID_DOCUMENT','INVALID_REQUEST','INVALID_REVISION','LOGIN_REQUIRED'].includes(code))retry={body:copy(body),accept};else retry=null;
   }throw e;
  }finally{if(current()){busy=false;notify();}}
 }
 function guardDiscard(discard){if((dirty||retry)&&discard!==true)throw fault('DISCARD_REQUIRED');}
 function replace(p){page=p;draft=p?copy(p.draft):empty();dirty=false;loaded=true;}
 function acceptWrite(body,result){
  if(body.action==='delete'){if(result.project!==null)throw fault('UNAVAILABLE');projects=projects.filter(x=>x.id!==body.projectId);replace(null);loaded=false;return;}
  const p=safePage(result.project,body.projectId);
  if(p.revision!==(body.action==='create'?1:body.expectedRevision+1))throw fault('UNAVAILABLE');
  replace(p);
  // The list timestamp belongs to the server: refresh explicitly, never invent it.
  projects=projects.filter(x=>x.id!==p.id);
 }
 return {
  getState(){sync();return snapshot();},
  async list(){check();if(retry)throw fault('RETRY_PENDING');await run({action:'list'},r=>{projects=safeList(r.projects);});return snapshot();},
  async open(id,{discard=false}={}){check();guardDiscard(discard);if(!UUID.test(id))throw fault('INVALID_REQUEST');await run({action:'read',projectId:id},r=>replace(safePage(r.project,id)));return snapshot();},
  newProject({discard=false}={}){check();guardDiscard(discard);retry=null;error=null;replace(null);notify();},
  edit(value){check();if(!loaded||retry||error==='STUDIO_EXTRA_REVISION_CONFLICT')throw fault('EDITOR_LOCKED');draft=copy(value);dirty=true;notify();},
  async save(){check();if(!loaded||retry||error==='STUDIO_EXTRA_REVISION_CONFLICT')throw fault('EDITOR_LOCKED');const document=validateDocument(draft);const id=page?.id||requestId(),key=requestId();if(!UUID.test(id)||!UUID.test(key))throw fault('INVALID_REQUEST');const body=page?{action:'save',projectId:id,requestId:key,expectedRevision:page.revision,document}:{action:'create',projectId:id,requestId:key,document};await run(body,r=>acceptWrite(body,r),{mutation:true});return snapshot();},
  async remove({confirmDelete=false}={}){check();if(!page||retry||confirmDelete!==true)throw fault('INVALID_REQUEST');const key=requestId();if(!UUID.test(key))throw fault('INVALID_REQUEST');const body={action:'delete',projectId:page.id,requestId:key,expectedRevision:page.revision,confirmDelete:true};await run(body,r=>acceptWrite(body,r),{mutation:true});return snapshot();},
  async replay(){check();if(!retry)throw fault('NO_RETRY');const pending=retry;await run(pending.body,pending.accept,{mutation:true});return snapshot();},
  exportHtml(){check();if(!loaded)throw fault('LOAD_REQUIRED');return renderDocument(draft);},
  dispose(){disposed=true;epoch++;actor=null;sessionScope='';projects=[];page=null;draft=empty();dirty=false;retry=null;busy=false;loaded=false;error=null;}
 };
}
