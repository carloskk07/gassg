// Candidate only. No hosted endpoint, PSP, grants, price configuration or deployment.
// A trusted adapter must select ONE explicitly approved, immutable offer by ID.
// A stored offer alone is not evidence of commercial approval.
import {readJsonBody,DomainError} from './domain.js';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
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
const HISTORY_LIMIT=10;
const historyStates=new Set(['awaiting_payment','payment_confirmed','access_active','access_expired','held','reversed','review']);
const instant=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const cursorValid=x=>exact(x,['createdAt','id'])&&instant(x.createdAt)&&uuid(x.id);
function historyPage(rows,cursor){
 if(!Array.isArray(rows)||rows.length>HISTORY_LIMIT+1)throw Error('INVALID_HISTORY');
 const seen=new Set();
 // Preserve the database's microsecond ordering. Truncating to milliseconds
 // in a pagination cursor could skip orders created within the same ms.
 const key=r=>r.createdAt.replace(/(?:\.(\d+))?Z$/,(_,fraction)=>'.'+(fraction||'').padEnd(6,'0')+'Z')+'|'+r.id;
 let previous=cursor?key(cursor):null;
 const parsed=rows.map(r=>{
  if(!r||!uuid(r.id)||!instant(r.createdAt)||r.productKey!=='studio_extra_projects'||!Number.isSafeInteger(r.grossCents)||r.grossCents<1||r.grossCents>1_000_000_000||!Number.isSafeInteger(r.durationDays)||r.durationDays<1||r.durationDays>366||!historyStates.has(r.state)||seen.has(r.id))throw Error('INVALID_HISTORY');
  const next=key(r);if(previous!==null&&next>=previous)throw Error('INVALID_HISTORY_ORDER');previous=next;seen.add(r.id);
  return {id:r.id,createdAt:r.createdAt,productKey:r.productKey,grossCents:r.grossCents,durationDays:r.durationDays,currency:'BRL',state:r.state};
 });
 const orders=parsed.slice(0,HISTORY_LIMIT),last=orders.at(-1);
 return {source,orders,nextCursor:parsed.length>HISTORY_LIMIT?{createdAt:last.createdAt,id:last.id}:null};
}
/** @param {{enabled?:boolean,intentEnabled?:boolean,historyEnabled?:boolean,sectorReadEnabled?:boolean,loadSectorOffer?:(productKey:string)=>Promise<any>,authenticate?:(token:string)=>Promise<unknown>,quota?:(owner:string)=>Promise<void>,loadApprovedOffer?:()=>Promise<unknown>,createIntent?:(args:{p_owner:string,p_key:string,p_offer:string,p_terms:string})=>Promise<unknown>,loadHistory?:(owner:string,cursor:{createdAt:string,id:string}|null,limit:number)=>Promise<unknown>}} options */
export function createStudioPremiumCatalogHandler({enabled=false,intentEnabled=false,historyEnabled=false,sectorReadEnabled=false,loadSectorOffer,authenticate,quota,loadApprovedOffer,createIntent,loadHistory}={}){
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
   if(body?.action==='sector-catalog'){
    if(!exact(body,['action','productKey'])||!studioSectorDeliverySpec(body.productKey))return reply({error:'INVALID_REQUEST'},400);
    if(sectorReadEnabled!==true)return reply({error:'UNAVAILABLE'},503);
    const offer=await loadSectorOffer(body.productKey);
    // No official purchase path until checkout and fulfillment are ready.
    // Do not expose an approved amount as an actionable offer yet.
    if(offer!==null&&(!offer||offer.productKey!==body.productKey))throw Error('SECTOR_OFFER_MISMATCH');
    return reply({source:'studio_sector_catalog_v1',productKey:body.productKey,offer:null,intentAvailable:false});
   }
   if(exact(body,['action'])&&body.action==='catalog'){
    const offer=approvedOffer(await loadApprovedOffer());
    return reply({source,offer,intentAvailable:offer!==null&&intentEnabled===true});
   }
   if(body?.action==='history'){
    if(!exact(body,['action','cursor'])||!(body.cursor===null||cursorValid(body.cursor)))return reply({error:'INVALID_REQUEST'},400);
    if(historyEnabled!==true)return reply({error:'UNAVAILABLE'},503);
    return reply(historyPage(await loadHistory(u.id,body.cursor,HISTORY_LIMIT+1),body.cursor));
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
   if(e instanceof DomainError&&e.code==='ORDER_EXISTS'&&e.status===409)return reply({error:'ORDER_EXISTS'},409);
   if(e instanceof DomainError&&[400,413,429].includes(e.status))return reply({error:e.status===429?'TOO_MANY_REQUESTS':'INVALID_REQUEST'},e.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
