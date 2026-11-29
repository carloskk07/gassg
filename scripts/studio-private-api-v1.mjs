// Candidate private HTTP boundary. Not registered as a deployed Edge Function.
// Adapter contract: authenticate verifies the bearer at Auth, quota is server-side,
// read/write use only the verified actor UUID. No publication endpoint in this stage.
import {validateDocument} from './studio-document-v1.mjs';
import {readJsonBody,DomainError} from '../supabase/functions/_shared/domain.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED=new Set(['admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar']);
const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const fail=(code,status)=>{throw new DomainError(code,code,status);};
function exact(body,keys){if(!body||Object.keys(body).length!==keys.length||!keys.every(k=>Object.hasOwn(body,k)))fail('INVALID_REQUEST',400);}
function slug(s){if(typeof s!=='string'||s.length<4||s.length>48||!SLUG.test(s)||RESERVED.has(s))fail('INVALID_SLUG',400);return s;}
function uuid(s){if(typeof s!=='string'||!UUID.test(s))fail('INVALID_REQUEST_ID',400);return s.toLowerCase();}
function revision(n){if(!Number.isSafeInteger(n)||n<1||n>=Number.MAX_SAFE_INTEGER)fail('INVALID_REVISION',400);return n;}
function document(raw){try{return validateDocument(raw);}catch{fail('INVALID_DOCUMENT',400);}}
function dto(row){
 if(row===null)return null;
 if(!row||typeof row!=='object'||!UUID.test(row.id||'')||typeof row.isPublished!=='boolean'||!Number.isSafeInteger(row.revision)||row.revision<1)fail('UNAVAILABLE',503);
 // Never return owner ID, last request, credentials, or storage internals.
 // No public publication in this API: reject inconsistent states, not silently leak.
 if(row.isPublished!==false||row.publishedRevision!==null)fail('UNAVAILABLE',503);
 return {id:row.id,slug:slug(row.slug),revision:row.revision,draft:document(row.draft),isPublished:false,publishedRevision:null};
}
export function createStudioPrivateHandler({authenticate,quota,read,write}){
 return async function handle(req){
  const origin=req.headers.get('Origin');
  const permitted=!origin||ORIGINS.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&permitted)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!permitted)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))fail('LOGIN_REQUIRED',401);
   const user=await authenticate(token.slice(7));
   if(!user||!UUID.test(user.id||'')||user.is_anonymous!==false||typeof user.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(user.email_confirmed_at)))fail('LOGIN_REQUIRED',401);
   const owner=user.id.toLowerCase();
   await quota(owner);
   const body=await readJsonBody(req,{maxBytes:50000});
   if(body.action==='mine'){
    exact(body,['action']);
    return reply({source:'studio_private_v1',page:dto(await read(owner))});
   }
   let args;
   if(body.action==='create'){
    exact(body,['action','requestId','slug','document']);
    args={p_owner:owner,p_action:'create',p_key:uuid(body.requestId),p_expected:null,p_slug:slug(body.slug),p_document:document(body.document),p_confirm:null};
   }else if(body.action==='save'){
    exact(body,['action','requestId','documentId','expectedRevision','document']);
    args={p_owner:owner,p_action:'save',p_key:uuid(body.requestId),p_expected:revision(body.expectedRevision),p_id:uuid(body.documentId),p_document:document(body.document)};
   }else if(body.action==='delete'){
    exact(body,['action','requestId','documentId','expectedRevision','confirmDelete']);
    if(body.confirmDelete!==true)fail('INVALID_REQUEST',400);
    args={p_owner:owner,p_action:'delete',p_key:uuid(body.requestId),p_expected:revision(body.expectedRevision),p_id:uuid(body.documentId),p_document:null};
   }else fail('INVALID_ACTION',400);
   const page=dto(await write(args));
   if(body.action==='delete'?page!==null:!page)fail('UNAVAILABLE',503);
   return reply({source:'studio_private_v1',page});
  }catch(e){
   if(e instanceof DomainError&&[400,401,403,404,409,413,429,503].includes(e.status))return reply({error:e.code},e.status);
   // Never reflect database messages, JWTs or arbitrary exception details.
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
export function studioRpcError(error){
 const code=String(error?.code||''),message=String(error?.message||'');
 const known={
  SLUG_UNAVAILABLE:[23505,409],DRAFT_ALREADY_EXISTS:[23505,409],
  REVISION_CONFLICT:[40001,409],IDEMPOTENCY_CONFLICT:[22023,409],
  INVALID_DOCUMENT:[22023,400],INVALID_SLUG:[22023,400],INVALID_REVISION:[22023,400],INVALID_REQUEST:[22023,400]
 };
 if(message==='NOT_FOUND'&&code==='P0002')fail('NOT_FOUND',404);
 if(Object.hasOwn(known,message)&&String(known[message][0])===code)fail(message,known[message][1]);
 fail('UNAVAILABLE',503);
}
