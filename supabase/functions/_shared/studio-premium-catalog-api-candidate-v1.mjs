// Candidate only. No hosted endpoint, PSP, grants, price configuration or deployment.
// A trusted adapter must select ONE explicitly approved, immutable offer by ID.
// A stored offer alone is not evidence of commercial approval.
import {readJsonBody,DomainError} from './domain.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const origins=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const source='studio_premium_catalog_candidate_v1';
function approvedOffer(row){
 if(row===null)return null;
 if(!row||!uuid(row.id)||row.product_key!=='studio_extra_projects'||!version(row.policy_version)||!version(row.terms_version)||!Number.isSafeInteger(row.price_cents)||row.price_cents<1||row.price_cents>1_000_000_000||!Number.isSafeInteger(row.duration_days)||row.duration_days<1||row.duration_days>366)throw Error('INVALID_OFFER');
 return {id:row.id,productKey:row.product_key,policyVersion:row.policy_version,termsVersion:row.terms_version,grossCents:row.price_cents,durationDays:row.duration_days,currency:'BRL'};
}
export function createStudioPremiumCatalogHandler({enabled=false,intentEnabled=false,authenticate,quota,loadApprovedOffer,createIntent}={}){
 return async req=>{
  const origin=req.headers.get('Origin'),allowed=!origin||origins.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&allowed)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!allowed)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  if(enabled!==true)return reply({error:'UNAVAILABLE'},503);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))return reply({error:'LOGIN_REQUIRED'},401);
   const u=await authenticate(token.slice(7));
   const confirmed=typeof u?.email_confirmed_at==='string'?Date.parse(u.email_confirmed_at):NaN;
   if(!uuid(u?.id)||u.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now()||typeof u.email!=='string'||u.email.length>254||!/^\S+@\S+\.\S+$/.test(u.email))return reply({error:'LOGIN_REQUIRED'},401);
   await quota(u.id);
   const body=await readJsonBody(req,{maxBytes:2048});
   if(exact(body,['action'])&&body.action==='catalog'){
    const offer=approvedOffer(await loadApprovedOffer());
    return reply({source,offer,intentAvailable:offer!==null&&intentEnabled===true});
   }
   if(!exact(body,['action','offerId','policyVersion','termsVersion','requestId','termsAccepted'])||body.action!=='intent'||!uuid(body.offerId)||!uuid(body.requestId)||!version(body.policyVersion)||!version(body.termsVersion)||body.termsAccepted!==true)return reply({error:'INVALID_REQUEST'},400);
   if(intentEnabled!==true)return reply({error:'UNAVAILABLE'},503);
   const offer=approvedOffer(await loadApprovedOffer());
   if(!offer||offer.id!==body.offerId||offer.policyVersion!==body.policyVersion||offer.termsVersion!==body.termsVersion)return reply({error:'OFFER_CHANGED'},409);
   // Server-side RPC independently gates checkout and exact replay. This
   // operation creates an order reference only, never a Pix or entitlement.
   const id=await createIntent({p_owner:u.id,p_key:body.requestId,p_offer:offer.id,p_terms:offer.termsVersion});
   if(!uuid(id))throw Error('INVALID_ORDER');
   return reply({source,state:'intent_created',orderId:id});
  }catch(e){
   if(e instanceof DomainError&&[400,413,429].includes(e.status))return reply({error:e.status===429?'TOO_MANY_REQUESTS':'INVALID_REQUEST'},e.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
