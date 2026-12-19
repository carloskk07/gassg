// Disposable S4 API candidate. No public route or production deployment.
// Authentication and quota are supplied by the trusted Edge adapter.
// The caller cannot supply a payment ID, seller, price, identity or flags.
import {readJsonBody,DomainError} from './domain.js';
import {requestPremiumPixCandidate,recoverPremiumPixCandidate,validatePremiumPixCode} from './studio-premium-checkout-candidate-v1.mjs';
import {reconcileAndDeliverExtraCandidate} from './studio-premium-reconcile-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const allowedOrigins=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const safeStates=new Set(['disabled','review','recover','expired','not_payable','payment_confirmed','access_active','access_expired','held','reversed']);
const persistedStates=new Set(['payment_confirmed','access_active','access_expired','held','reversed','review']);
/** @param {{enabled?:boolean,readEnabled?:boolean,checkoutEnabled?:boolean,reconcileEnabled?:boolean,deliveryEnabled?:boolean,authenticate?:(token:string)=>Promise<any>,quota?:(owner:string)=>Promise<void>,adapters?:Record<string,any>,createScopedAdapters?:(scope:{orderId:string,ownerId:string})=>Record<string,any>}} options */
export function createStudioPremiumCheckoutHandler({enabled=false,readEnabled=false,checkoutEnabled=false,reconcileEnabled=false,deliveryEnabled=false,authenticate,quota,adapters:baseAdapters,createScopedAdapters}={}){
 return async req=>{
  const origin=req.headers.get('Origin');
  const allowed=!origin||allowedOrigins.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&allowed)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!allowed)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))return reply({error:'LOGIN_REQUIRED'},401);
   // A missing session is an authentication error even while closed.
   // A closed route never reaches Auth, quota, storage or provider calls.
   if(enabled!==true||readEnabled!==true)return reply({error:'UNAVAILABLE'},503);
   const user=await authenticate(token.slice(7));
   const confirmed=typeof user?.email_confirmed_at==='string'?Date.parse(user.email_confirmed_at):NaN;
   if(!uuid(user?.id)||user.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now()||typeof user.email!=='string'||user.email.length>254||!/^\S+@\S+\.\S+$/.test(user.email))return reply({error:'LOGIN_REQUIRED'},401);
   const ownerId=user.id;
   await quota(ownerId);
   const body=await readJsonBody(req,{maxBytes:2048});
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'action')||!Object.hasOwn(body,'orderId')||!uuid(body.orderId)||!['request','recover'].includes(body.action))return reply({error:'INVALID_REQUEST'},400);
   const args={orderId:body.orderId,ownerId,readEnabled:true,checkoutEnabled};
   // Build per-request adapters only after Auth, quota and exact body validation.
   // Never retain a mutable owner/order binding across concurrent requests.
   const adapters=typeof createScopedAdapters==='function'?createScopedAdapters(Object.freeze({orderId:body.orderId,ownerId})):baseAdapters;
   const deps={...adapters,loadIdentity:async id=>id===ownerId?{id:ownerId,confirmed:true,anonymous:false,email:user.email}:null};
   const stateReply=state=>reply({source:'studio_premium_checkout_candidate_v1',state});
   const statusArgs={p_order:body.orderId,p_owner:ownerId};
   const loadStatus=()=>adapters.loadStatus(statusArgs);
   if(body.action==='recover'){
    if(typeof adapters?.loadStatus!=='function')throw Error('PREMIUM_STATUS_ADAPTER_UNAVAILABLE');
    let status=await loadStatus();
    // A foreign or inconsistent order never triggers provider reads or writes.
    if(status!=='awaiting_payment'&&!persistedStates.has(status))return stateReply('review');
    if(reconcileEnabled===true&&status!=='review'&&status!=='reversed'){
     // Server flags only. The orchestrator independently verifies the seller,
     // reads canonical PSP evidence, records idempotently and optionally
     // delivers the actual product under its own transactional DB guards.
     const observed=await reconcileAndDeliverExtraCandidate({readEnabled:true,deliveryEnabled:deliveryEnabled===true,orderId:body.orderId,ownerId},deps);
     status=await loadStatus();
     if(!['recorded','held_for_review','none'].includes(observed?.kind))return stateReply(status==='reversed'||status==='held'?status:'review');
     if(observed.kind==='none'&&status!=='awaiting_payment')return stateReply(status==='reversed'||status==='held'?status:'review');
    }
    if(persistedStates.has(status))return stateReply(status);
    if(status!=='awaiting_payment')return stateReply('review');
   }
   // Only an explicitly enabled request may create the seller anchor.
   // Recovery remains read-only until the separate reconciliation gate.
   if(body.action==='request'&&checkoutEnabled===true&&typeof adapters?.prepareAnchor==='function'){
    const prepared=await adapters.prepareAnchor({orderId:body.orderId,ownerId});
    if(prepared?.kind!=='ready')return stateReply(['disabled','expired','review'].includes(prepared?.kind)?prepared.kind:'review');
   }
   const result=body.action==='request'?await requestPremiumPixCandidate(args,deps):await recoverPremiumPixCandidate(args,deps);
   // Re-read persisted status after asynchronous PSP work. A concurrent
   // confirmation, hold or reversal must suppress the previously read QR.
   if(body.action==='recover'){
    const current=await loadStatus();
    if(persistedStates.has(current))return stateReply(current);
    if(current!=='awaiting_payment')return stateReply('review');
   }
   if(safeStates.has(result?.kind))return reply({source:'studio_premium_checkout_candidate_v1',state:result.kind});
   if(body.action==='recover'&&result?.kind==='payable'&&Number.isSafeInteger(result.grossCents)&&result.grossCents>0&&result.grossCents<=1_000_000_000&&validatePremiumPixCode(result.copyPaste,result.grossCents)&&typeof result.expiresAt==='string'&&Number.isFinite(Date.parse(result.expiresAt))&&Date.parse(result.expiresAt)>Date.now()){
    return reply({source:'studio_premium_checkout_candidate_v1',state:'payable',pix:{copyPaste:result.copyPaste,expiresAt:result.expiresAt,grossCents:result.grossCents}});
   }
   return reply({error:'UNAVAILABLE'},503);
  }catch(error){
   if(error instanceof DomainError&&[400,413,429].includes(error.status))return reply({error:error.status===429?'TOO_MANY_REQUESTS':'INVALID_REQUEST'},error.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
