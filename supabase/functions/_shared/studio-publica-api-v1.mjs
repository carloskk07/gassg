// Closed-by-default transport. Every mutation is scoped to the confirmed Auth
// user, never an actor ID from the browser. Documents are canonicalized and
// photos decoded before reaching the moderation queue.
import {publicationDocument,PUBLICA_MAX_BYTES} from '../../../scripts/studio-publica-document-v1.mjs';
import {publicaSlug} from '../../../scripts/studio-publica-hosting-v1.mjs';
import {PUBLICA_PLANS} from './studio-publica-plans-v1.mjs';
import {PUBLICA_INTENT_FIELDS,validPublicaIntent} from './studio-publica-commerce-v1.mjs';
import {readJsonBody,DomainError} from './domain.js';
const ownerOrigins=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const adminOrigins=new Set(['https://admin.tamao.com.br']);
const adminActions=new Set(['queue','review-detail','approve','reject','block','resolve']);
const publicActions=new Set(['view','visit','report']);
const fixes=new Set(['text','link','contact','photo','price','event','privacy','rights','policy']);
const reasons=new Set(['fraud','harassment','privacy','illegal','other']);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>0;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const invalid=()=>{throw new DomainError('INVALID_REQUEST','Confira os dados da página.',400);};
const fields={
 mine:[],detail:['pageId'],create:['pageId','slug'],submit:['pageId','requestId','expectedRevision','document','confirmPublic'],
 withdraw:['pageId','requestId','expectedRevision'],resume:['pageId','requestId','expectedRevision'],
 queue:[],'review-detail':['pageId'],approve:['pageId','requestId','expectedRevision','snapshotRevision'],
 'discard-fix':['pageId','expectedRevision'],
 reject:['pageId','requestId','expectedRevision','snapshotRevision','reason','item'],block:['pageId','requestId','expectedRevision'],
 resolve:['pageId','requestId','expectedRevision','snapshotRevision','reportKey'],
 catalog:[],intent:PUBLICA_INTENT_FIELDS,orders:['pageId'],contract:['pageId','orderId'],request:['pageId','orderId'],recover:['pageId','orderId'],
 view:['slug'],visit:['slug','revision'],report:['slug','revision','reason']
};
function validate(action,body){
 if(!Object.hasOwn(fields,action)||!exact(body,['action',...fields[action],...(action==='submit'&&Object.hasOwn(body,'keepForFix')?['keepForFix']:[]),...(action==='intent'&&body.termsVersion==='publica-20261228-v2'?['expectedRevision']:[])]))invalid();
 for(const k of ['pageId','requestId','orderId'])if(Object.hasOwn(body,k)&&!uuid(body[k]))invalid();
 for(const k of ['expectedRevision','snapshotRevision','revision'])if(Object.hasOwn(body,k)&&!rev(body[k]))invalid();
 if(Object.hasOwn(body,'slug')&&!publicaSlug(body.slug))invalid();
 if(action==='report'&&!reasons.has(body.reason))invalid();
 if(action==='resolve'&&(typeof body.reportKey!=='string'||!/^[a-f0-9]{64}$/.test(body.reportKey)))invalid();
 if(action==='submit'&&(body.confirmPublic!==true||Object.hasOwn(body,'keepForFix')&&typeof body.keepForFix!=='boolean'))invalid();
 if(action==='reject'&&(!fixes.has(body.reason)||body.item!==null&&(!rev(body.item)||body.item>12||!['text','link','photo','price','event'].includes(body.reason))||
  ['link','price','photo'].includes(body.reason)&&body.item===null))invalid();
}
function rpcError(e){
 const codes={'42501':403,'P0002':404,'40001':409,'22023':400,'23505':409};
 const status=codes[e?.code||e?.rpcCode]||503;
 const allowed=new Set(['REVISION_CONFLICT','REVIEW_STALE','PAGE_LIMIT','PENDING_ORDER','PAYMENT_CONFLICT','OFFER_UNAVAILABLE','PAGE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','NOT_FOUND','FORBIDDEN','INVALID_DOCUMENT','NO_REVIEWER','CORRECTION_REQUIRED','INVALID_REQUEST']);
 const message=e?.rpcMessage||e?.message;
 return new DomainError(allowed.has(message)?message:status===409?'CONFLICT':status===403?'FORBIDDEN':status===404?'NOT_FOUND':status===400?'INVALID_REQUEST':'UNAVAILABLE','',status);
}
/** @param {{enabled?: boolean, authenticate?: Function, validPublicKey?: Function, ownerQuota?: Function, publicQuota?: Function, reportQuota?: Function, rpc?: Function, commerce?: object, decodeJpeg?: Function, parseBody?: Function}} [options] */
export function createStudioPublicaHandler({enabled=false,authenticate,validPublicKey,ownerQuota,publicQuota,reportQuota,rpc,commerce,decodeJpeg,parseBody=(req,maxBytes)=>readJsonBody(req,{maxBytes})}={}){
 const call=async(name,args={})=>{
  const r=await rpc(name,args);
  if(!r||r.error||!Object.hasOwn(r,'data'))throw rpcError(r?.error);
  return r.data;
 };
 return async req=>{
  const origin=req.headers.get('origin')||'',cors=ownerOrigins.has(origin)||adminOrigins.has(origin);
  const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','vary':'Origin'};
  if(cors){headers['access-control-allow-origin']=origin;headers['access-control-allow-methods']='POST, OPTIONS';headers['access-control-allow-headers']='authorization, apikey, content-type, x-client-info';}
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{status:cors?204:403,headers});
  if(req.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
  if(enabled!==true)return json({error:'UNAVAILABLE'},503);
  try{
   const bearer=/^Bearer ([^\s]+)$/.exec(req.headers.get('authorization')||'')?.[1]||'';
   const key=req.headers.get('apikey')||'';
   const publicRequest=!origin&&validPublicKey(key)&&(!bearer||validPublicKey(bearer));
   let actor=null;
   if(publicRequest)await publicQuota(req);
   else{
    if(!cors||!bearer)throw new DomainError('FORBIDDEN','',403);
    actor=await authenticate(bearer);
    if(!uuid(actor?.id)||actor.is_anonymous!==false||!actor.email_confirmed_at||typeof actor.email!=='string'||!actor.email||actor.deleted_at||actor.banned_until&&Date.parse(actor.banned_until)>Date.now())throw new DomainError('AUTH_REQUIRED','',401);
    await ownerQuota(actor.id);
   }
   const body=await parseBody(req,publicRequest?2048:PUBLICA_MAX_BYTES+4096);
   const action=body?.action;validate(action,body);
   if(publicActions.has(action)!==publicRequest||!publicRequest&&adminActions.has(action)!==adminOrigins.has(origin))throw new DomainError('FORBIDDEN','',403);
   const ready=await call('studio_publica_ready_v1');
   if(ready!==true&&!['orders','contract','recover'].includes(action))throw new DomainError('UNAVAILABLE','',503);
   if(publicRequest){
    const args={p_slug:body.slug};
    if(action==='view'){
     const data=await call('studio_publica_view_v1',args);
     if(data===null)return json({error:'NOT_FOUND'},404);
     if(!exact(data,['source','slug','revision','document'])||data.source!=='tamao_publica_v1'||data.slug!==body.slug||!rev(data.revision))throw Error('INVALID_RESPONSE');
     return json({...data,document:publicationDocument(data.document)});
    }
    if(action==='report')await reportQuota();
    const accepted=await call('studio_publica_'+action+'_v1',{...args,p_revision:body.revision,...(action==='report'?{p_reason:body.reason}:{})});
    return accepted===true?json({accepted:true}):json({error:'NOT_FOUND'},404);
   }
   const p_actor=actor.id,p_id=body.pageId;
   if(action==='mine'||action==='queue'){
    const pages=await call('studio_publica_'+action+'_v1',{p_actor});
    if(action==='mine')return json({pages});
    const refunds=await call('studio_publica_refund_attention_v2',{p_actor});
    return json({pages,refunds});
   }
   if(action==='detail'||action==='review-detail')return json(await call('studio_publica_detail_v1',{p_actor,p_id,p_moderator:action==='review-detail'}));
   if(action==='create')return json(await call('studio_publica_create_bounded_v1',{p_actor,p_id,p_slug:body.slug}));
   if(action==='catalog'){
    const offers=[];for(const plan of PUBLICA_PLANS){const o=await commerce.catalog(plan.key);if(o)offers.push(o);}
    return json({offers});
   }
   if(action==='intent'){
    const {action:_,...intent}=body;if(!validPublicaIntent(intent))invalid();
    return json(await commerce.intent(actor,intent));
   }
   if(action==='orders')return json({orders:await call('studio_publica_orders_v1',{p_actor,p_page:p_id})});
   if(action==='contract')return json(await call('studio_publica_contract_v1',{p_actor,p_page:p_id,p_order:body.orderId}));
   if(action==='request'||action==='recover')return json(await commerce.payment(actor,p_id,body.orderId,action));
   if(action==='discard-fix')return json(await call('studio_publica_discard_fix_v4',{p_actor,p_id,p_expected:body.expectedRevision}));
   if(action==='reject')return json(await call('studio_publica_reject_v4',{p_actor,p_id,p_key:body.requestId,p_expected:body.expectedRevision,p_snapshot:body.snapshotRevision,p_reason:body.reason,p_item:body.item}));
   if(adminActions.has(action))return json(await call('studio_publica_review_v1',{p_actor,p_id,p_key:body.requestId,p_expected:body.expectedRevision,p_action:action,p_snapshot:body.snapshotRevision??null,p_report_key:body.reportKey??null}));
   let document=null;
   if(action==='submit'){
    try{
     document=publicationDocument(body.document);
     for(const item of document.content.items||[]){if(item.picture&&await decodeJpeg(item.picture)!==true)throw Error('INVALID_JPEG');}
    }catch{throw new DomainError('INVALID_DOCUMENT','Revise o arquivo e as fotos.',400);}
    return json(await call('studio_publica_submit_v4',{p_actor,p_id,p_key:body.requestId,p_expected:body.expectedRevision,p_document:document,p_confirm:true,p_keep:body.keepForFix===true}));
   }
   return json(await call('studio_publica_change_v1',{p_actor,p_id,p_key:body.requestId,p_expected:body.expectedRevision,p_action:action,p_document:null,p_snapshot:null,p_confirm:null}));
  }catch(e){
   const err=e instanceof DomainError?e:e?.rpcCode?rpcError(e):null;
   return json({error:err?.code||'UNAVAILABLE'},err?.status||503);
  }
 };
}
