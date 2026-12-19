// S4 private additional-project API candidate. No deployed endpoint.
// Adapter must derive Auth actor via getUser, enforce server quota, and call
// receipt-protected SQL RPCs. No checkout/publication/payment actions.
import {validateDocument} from './studio-document-v1.mjs';
import {readJsonBody,DomainError} from './domain.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const fail=(code,status)=>{throw new DomainError(code,code,status);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>{if(!obj(x)||Object.keys(x).length!==keys.length||!keys.every(k=>Object.hasOwn(x,k)))fail('INVALID_REQUEST',400);};
const uuid=x=>{if(typeof x!=='string'||!UUID.test(x))fail('INVALID_REQUEST',400);return x.toLowerCase();};
const revision=x=>{if(!Number.isSafeInteger(x)||x<1||x>=Number.MAX_SAFE_INTEGER)fail('INVALID_REVISION',400);return x;};
const doc=x=>{try{return validateDocument(x);}catch{fail('INVALID_DOCUMENT',400);}};
const responseDoc=x=>{try{return validateDocument(x);}catch{fail('UNAVAILABLE',503);}};
function project(row,expectedId){
 if(row===null)return null;
 if(!obj(row)||typeof row.id!=='string'||!UUID.test(row.id)||row.id.toLowerCase()!==expectedId||!Number.isSafeInteger(row.revision)||row.revision<1)fail('UNAVAILABLE',503);
 return {id:expectedId,revision:row.revision,draft:responseDoc(row.draft)};
}
function listDto(rows){
 if(!Array.isArray(rows)||rows.length>4)fail('UNAVAILABLE',503);
 const seen=new Set();
 return rows.map(r=>{
  if(!obj(r)||typeof r.id!=='string'||!UUID.test(r.id)||!Number.isSafeInteger(r.revision)||r.revision<1||typeof r.title!=='string'||r.title.length>90||!r.title.trim()||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))fail('UNAVAILABLE',503);
  const id=r.id.toLowerCase();if(seen.has(id))fail('UNAVAILABLE',503);seen.add(id);
  // Return only public-safe metadata to the authenticated owner; never
  // include internal owner IDs, financial facts, or raw database errors.
  return {id,revision:r.revision,title:r.title,updatedAt:new Date(r.updatedAt).toISOString()};
 });
}
export function studioExtraRpcError(e){
 const code=String(e?.code||''),message=String(e?.message||'');
 const known={STUDIO_EXTRA_INVALID_REQUEST:400,STUDIO_EXTRA_INVALID_DOCUMENT:400,STUDIO_EXTRA_ACCESS_REQUIRED:403,STUDIO_EXTRA_NOT_FOUND:404,STUDIO_EXTRA_REVISION_CONFLICT:409,STUDIO_EXTRA_REPLAY_CONFLICT:409,STUDIO_EXTRA_EXISTS:409,STUDIO_EXTRA_CAPACITY:409,STUDIO_EXTRA_REVIEW_REQUIRED:409};
 if(code==='P0001'&&Object.hasOwn(known,message))fail(message,known[message]);
 // Do not reveal whether a supplied ID is already owned by another account.
 if(code==='23505')fail('STUDIO_EXTRA_EXISTS',409);
 fail('UNAVAILABLE',503);
}
export function createStudioExtraHandler({authenticate,quota,list,read,write,enabled=false}){
 return async req=>{
  const origin=req.headers.get('Origin'),permitted=!origin||ORIGINS.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&permitted)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!permitted)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))fail('LOGIN_REQUIRED',401);
   // A missing session is an authentication error even while closed.
   // A closed route never reaches Auth, quota, storage or provider calls.
   if(enabled!==true)return reply({error:'UNAVAILABLE'},503);
   const user=await authenticate(token.slice(7));
   if(!user||typeof user.id!=='string'||!UUID.test(user.id)||user.is_anonymous!==false||typeof user.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(user.email_confirmed_at)))fail('LOGIN_REQUIRED',401);
   const owner=user.id.toLowerCase();
   await quota(owner);
   const body=await readJsonBody(req,{maxBytes:50000});
   if(!obj(body))fail('INVALID_REQUEST',400);
   if(body.action==='list'){
    exact(body,['action']);return reply({source:'studio_extra_candidate_v1',projects:listDto(await list(owner))});
   }
   if(body.action==='read'){
    exact(body,['action','projectId']);const id=uuid(body.projectId);
    const page=project(await read(owner,id),id);
    if(!page)fail('STUDIO_EXTRA_NOT_FOUND',404);
    return reply({source:'studio_extra_candidate_v1',project:page});
   }
   let args;
   if(body.action==='create'){
    exact(body,['action','projectId','requestId','document']);
    args={p_owner:owner,p_id:uuid(body.projectId),p_action:'create',p_key:uuid(body.requestId),p_expected:null,p_document:doc(body.document)};
   }else if(body.action==='save'){
    exact(body,['action','projectId','requestId','expectedRevision','document']);
    args={p_owner:owner,p_id:uuid(body.projectId),p_action:'save',p_key:uuid(body.requestId),p_expected:revision(body.expectedRevision),p_document:doc(body.document)};
   }else if(body.action==='delete'){
    exact(body,['action','projectId','requestId','expectedRevision','confirmDelete']);
    if(body.confirmDelete!==true)fail('INVALID_REQUEST',400);
    args={p_owner:owner,p_id:uuid(body.projectId),p_action:'delete',p_key:uuid(body.requestId),p_expected:revision(body.expectedRevision),p_document:null};
   }else fail('INVALID_ACTION',400);
   const page=project(await write(args),args.p_id);
   if(body.action==='delete'?page!==null:!page)fail('UNAVAILABLE',503);
   if(page&&(body.action==='create'?page.revision!==1:page.revision!==args.p_expected+1))fail('UNAVAILABLE',503);
   return reply({source:'studio_extra_candidate_v1',project:page});
  }catch(e){
   if(e instanceof DomainError&&[400,401,403,404,409,413,429,503].includes(e.status))return reply({error:e.code},e.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
