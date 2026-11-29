// Studio publication API candidate. The private editor's existing endpoint stays
// unchanged. SQL is the authority for ownership, role, snapshot and revision.
import {readJsonBody,DomainError} from '../supabase/functions/_shared/domain.js';
import {validateDocument} from './studio-document-v1.mjs';
import {publicSlug,validatePublicProjection} from './studio-hosted-public-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ownerOrigins=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const adminOrigin='https://admin.tamao.com.br';
const states=new Set(['private','pending','approved','rejected','withdrawn','blocked']);
const fail=(code,status)=>{throw new DomainError(code,code,status);};
const exact=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const uuid=x=>{if(typeof x!=='string'||!UUID.test(x))fail('INVALID_REQUEST',400);return x.toLowerCase();};
const rev=x=>{if(!Number.isSafeInteger(x)||x<1||x>=Number.MAX_SAFE_INTEGER)fail('INVALID_REVISION',400);return x;};
function statusDto(x){
 if(x===null)return null;
 if(!exact(x,['documentId','slug','revision','status','snapshotRevision'])||
 !UUID.test(x.documentId||'')||!publicSlug(x.slug)||!Number.isSafeInteger(x.revision)||x.revision<1||
 !states.has(x.status)||(['pending','approved'].includes(x.status)?!Number.isSafeInteger(x.snapshotRevision)||x.snapshotRevision<1||x.snapshotRevision>=x.revision:x.snapshotRevision!==null))fail('UNAVAILABLE',503);
 return x;
}
function queueDto(rows){
 if(!Array.isArray(rows)||rows.length>25)fail('UNAVAILABLE',503);
 return rows.map(x=>{
  if(!exact(x,['documentId','slug','revision','snapshotRevision','document','submittedAt'])||
    !UUID.test(x.documentId||'')||!publicSlug(x.slug)||!Number.isSafeInteger(x.revision)||!Number.isSafeInteger(x.snapshotRevision)||
    x.snapshotRevision<1||x.snapshotRevision>=x.revision||typeof x.submittedAt!=='string'||!Number.isFinite(Date.parse(x.submittedAt)))fail('UNAVAILABLE',503);
  return {...x,document:validateDocument(x.document)};
 });
}
export function createStudioPublicationHandler({authenticate,quota,publicQuota,validPublicKey,readOwner,change,readQueue,readPublic}){
 return async req=>{
  const origin=req.headers.get('Origin');
  const permitted=!origin||ownerOrigins.has(origin)||origin===adminOrigin;
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&permitted)headers['Access-Control-Allow-Origin']=origin;
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
  if(!permitted)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
   // No arbitrary browser origin, no client-supplied actor and no direct RPC.
   const token=req.headers.get('Authorization')||'';
   const key=req.headers.get('apikey')||'';
   // The gateway may synthesize a Bearer token from the public API key.
   // Only exact configured public keys qualify; no decoded/unverified JWT claims.
   const publicBearer=token.startsWith('Bearer ')&&validPublicKey(token.slice(7));
   if(!token||publicBearer){
    if(!validPublicKey(key))fail('LOGIN_REQUIRED',401);
    // A fixed server-side quota is required even if network headers are spoofed.
    await publicQuota(req);
    const body=await readJsonBody(req,{maxBytes:1024});
    if(!exact(body,['action','slug'])||body.action!=='view'||!publicSlug(body.slug))fail('INVALID_REQUEST',400);
    const row=await readPublic(body.slug);
    if(row===null)return reply({error:'NOT_FOUND'},404);
    const document=validatePublicProjection(row,body.slug);
    return reply({source:'studio_public_v1',slug:body.slug,revision:row.revision,document,indexable:false});
   }
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))fail('LOGIN_REQUIRED',401);
   const user=await authenticate(token.slice(7));
   if(!user||!UUID.test(user.id||'')||user.is_anonymous!==false||typeof user.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(user.email_confirmed_at)))fail('LOGIN_REQUIRED',401);
   const actor=user.id.toLowerCase();
   await quota(actor);
   const body=await readJsonBody(req,{maxBytes:4096});
   const action=body?.action;
   const admin=['queue','approve','reject','block'].includes(action);
   if(admin&&origin!==adminOrigin)fail('ORIGIN_NOT_ALLOWED',403);
   if(!admin&&origin&&!ownerOrigins.has(origin))fail('ORIGIN_NOT_ALLOWED',403);
   if(action==='mine'){
    if(!exact(body,['action']))fail('INVALID_REQUEST',400);
    return reply({source:'studio_publication_v1',publication:statusDto(await readOwner(actor))});
   }
   if(action==='queue'){
    if(!exact(body,['action']))fail('INVALID_REQUEST',400);
    return reply({source:'studio_publication_queue_v1',items:queueDto(await readQueue(actor))});
   }
   if(!['submit','withdraw','approve','reject','block'].includes(action))fail('INVALID_ACTION',400);
   const keys=['action','documentId','requestId','expectedRevision'];
   if(action==='submit')keys.push('confirmPublic');
   if(action==='approve'||action==='reject')keys.push('snapshotRevision');
   if(!exact(body,keys)||action==='submit'&&body.confirmPublic!==true)fail('INVALID_REQUEST',400);
   const args={p_actor:actor,p_id:uuid(body.documentId),p_action:action,p_key:uuid(body.requestId),p_expected:rev(body.expectedRevision),p_snapshot_revision:['approve','reject'].includes(action)?rev(body.snapshotRevision):null,p_confirm:action==='submit'?true:null};
   const x=statusDto(await change(args));
   if(!x||x.documentId!==args.p_id||x.revision!==args.p_expected+1)fail('UNAVAILABLE',503);
   return reply({source:'studio_publication_v1',publication:x});
  }catch(e){
   if(e instanceof DomainError&&[400,401,403,404,409,413,429,503].includes(e.status))return reply({error:e.code},e.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
export function studioPublicationRpcError(e){
 const code=String(e?.code||''),message=String(e?.message||'');
 const known={INVALID_REQUEST:['22023',400],IDEMPOTENCY_CONFLICT:['22023',409],REVISION_CONFLICT:['40001',409],REVIEW_STALE:['40001',409],ADMIN_ACCESS_DENIED:['42501',403],SELF_APPROVAL_DENIED:['42501',403],PUBLICATION_BLOCKED:['42501',403],NOT_FOUND:['P0002',404]};
 if(Object.hasOwn(known,message)&&known[message][0]===code)fail(message,known[message][1]);
 fail('UNAVAILABLE',503);
}
