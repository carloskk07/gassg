// The same central order, receiver, one-shot Pix claim and provider evidence as
// Studio Premium. No wallet, synthetic sale or second payment provider.
import {publicaPlan} from './studio-publica-plans-v1.mjs';
import {requestPremiumPixCandidate,recoverPremiumPixCandidate} from './studio-premium-checkout-candidate-v1.mjs';
import {createStudioPremiumPixPostCandidate} from './studio-premium-pix-post-candidate-v1.mjs';
import {observePublicaReceipt} from './studio-publica-observe-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const state=(s,extra={})=>({state:s,...extra});
export const PUBLICA_INTENT_FIELDS=['pageId','productKey','offerId','policyVersion','termsVersion','requestId','termsAccepted','grossCents','durationDays','approvalSha256'];
export function validPublicaIntent(x){
 const p=publicaPlan(x?.productKey);
 const v2=x?.termsVersion==='publica-20261228-v2';
 return !!p&&exact(x,v2?[...PUBLICA_INTENT_FIELDS,'expectedRevision']:PUBLICA_INTENT_FIELDS)&&(!v2||x.policyVersion===x.termsVersion&&Number.isSafeInteger(x.expectedRevision)&&x.expectedRevision>0)&&uuid(x.pageId)&&uuid(x.offerId)&&uuid(x.requestId)&&version(x.policyVersion)&&version(x.termsVersion)&&x.termsAccepted===true&&x.grossCents===p.cents&&x.durationDays===p.days&&hash(x.approvalSha256);
}
const resultFields=['id','productKey','policyVersion','termsVersion','grossCents','durationDays','currency','approvalSha256','terms'];
async function cleanOffer(o,key){
 const p=publicaPlan(key);
 if(!p||!exact(o,resultFields)||!uuid(o.id)||o.productKey!==key||!version(o.policyVersion)||!version(o.termsVersion)||o.grossCents!==p.cents||o.durationDays!==p.days||o.currency!=='BRL'||!hash(o.approvalSha256)||typeof o.terms!=='string'||!o.terms.trim()||o.terms.length>40000)throw Error('OFFER_UNAVAILABLE');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(o.terms))),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==o.approvalSha256)throw Error('OFFER_UNAVAILABLE');
 return o;
}
// Callers derive actor from confirmed Auth identity; scope is checked again by
// SQL. Runtime sales is independently closed by default. Read/recovery of
// existing anchored orders is still possible when new sales are stopped.
/** @param {{salesEnabled?: boolean, rpc?: Function, verifyAccount?: Function, provider?: object, fetchImpl?: typeof fetch}} [options] */
export function createStudioPublicaCommerce({salesEnabled=false,rpc,verifyAccount,provider,fetchImpl}={}){
 const call=async(name,args)=>{
  const r=await rpc(name,args);
  if(!r||r.error||!Object.hasOwn(r,'data'))throw Object.assign(Error('PUBLICA_RPC_FAILED'),{rpcCode:r?.error?.code,rpcMessage:r?.error?.message});
  return r.data;
 };
 const receiverReady=async()=>{const v=await verifyAccount();return v?.kind==='verified'&&v.account?.verifiedPlatform===true;};
 const catalog=async(key)=>{
  if(!publicaPlan(key)||salesEnabled!==true||!await receiverReady())return null;
  const o=await call('studio_publica_offer_v1',{p_product:key});
  return o===null?null:cleanOffer(o,key);
 };
 const scope=async(actor,pageId,orderId)=>{
  if(!uuid(actor?.id)||!uuid(pageId)||!uuid(orderId))return null;
  const o=await call('studio_publica_scope_v1',{p_actor:actor.id,p_page:pageId,p_order:orderId});
  const p=publicaPlan(o?.productKey);
  if(!p||!exact(o,['orderId','pageId','productKey','grossCents','durationDays','anchored','issuable'])||o.orderId!==orderId||o.pageId!==pageId||o.grossCents!==p.cents||o.durationDays!==p.days||typeof o.anchored!=='boolean'||typeof o.issuable!=='boolean')return null;
  return o;
 };
 const intent=async(actor,body)=>{
  if(!uuid(actor?.id)||!validPublicaIntent(body))throw Error('INVALID_REQUEST');
  if(salesEnabled!==true||!await receiverReady())return state('disabled');
  const v2=body.termsVersion==='publica-20261228-v2';
  const result=await call(v2?'studio_publica_intent_v2':'studio_publica_intent_v1',{...(v2?{p_expected:body.expectedRevision}:{}),p_actor:actor.id,p_page:body.pageId,p_key:body.requestId,p_product:body.productKey,p_offer:body.offerId,p_policy:body.policyVersion,p_terms:body.termsVersion,p_gross:body.grossCents,p_days:body.durationDays,p_sha:body.approvalSha256});
  if(!exact(result,['orderId','pageId'])||!uuid(result.orderId)||result.pageId!==body.pageId)throw Error('PAYMENT_CONFLICT');
  return state('intent_created',result);
 };
 async function payment(actor,pageId,orderId,action){
  if(!['request','recover'].includes(action))throw Error('INVALID_REQUEST');
  const binding=await scope(actor,pageId,orderId);
  if(!binding)return state('review');
  const ownerId=actor.id,sectorProductKey=binding.productKey,ids={p_order:orderId,p_owner:ownerId};
  const issueArgs={p_actor:ownerId,p_page:pageId,p_order:orderId};
  const loadContext=async args=>{
   if(args.p_order!==orderId||args.p_owner!==ownerId)throw Error('SCOPE');
   const c=await call('studio_premium_context_candidate_v1',ids);
   return c?.expected?.id===orderId&&c.expected.ownerId===ownerId&&c.expected.productKey===sectorProductKey&&c.expected.grossCents===binding.grossCents?c:null;
  };
  const loadIdentity=async id=>id===ownerId?{id:ownerId,confirmed:true,anonymous:false,email:actor.email}:null;
  if(action==='request'){
   if(salesEnabled!==true||!binding.issuable)return state('disabled');
   const verified=await verifyAccount();
   if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true)return state('review');
   const reference=await call('studio_publica_issue_v1',{...issueArgs,p_seller:verified.account.sellerId,p_step:'anchor'});
   if(reference!=='tamao-studio-premium-'+orderId.replaceAll('-',''))return state(reference==='disabled'?'disabled':'review');
   const result=await requestPremiumPixCandidate({checkoutEnabled:true,readEnabled:true,orderId,ownerId,sectorProductKey},{
    loadContext,verifyAccount,provider,loadIdentity,
    claim:args=>args.p_order===orderId&&args.p_owner===ownerId?call('studio_publica_issue_v1',{...issueArgs,p_seller:args.p_seller,p_step:'claim'}):'unavailable',
    post:createStudioPremiumPixPostCandidate({enabled:true,sectorProductKey,fetchImpl})
   });
   return state(result.kind==='expired'?'expired':result.kind==='disabled'?'disabled':'recover');
  }
  if(!binding.anchored)return state('not_issued');
  const observed=await observePublicaReceipt({orderId,ownerId,sectorProductKey,loadContext,verifyAccount,provider,rpc});
  if(!['recorded','held_for_review','none'].includes(observed?.kind))return state('review');
  const c=await loadContext(ids);
  if(!c)return state('review');
  if(c.receiptState==='revoked'||c.grantState==='revoked')return state('reversed');
  if(c.receiptState==='held'||c.grantState==='held'||c.reversedCents>0)return state('held');
  if(c.receiptState==='confirmed'&&c.reversedCents===0){
   // Delivery is a separate idempotent transaction after the canonical receipt
   // was committed; no paid term is inferred from an HTTP response.
   try{
    const term=await call('studio_publica_deliver_v1',{p_order:orderId});
    const start=Date.parse(term?.startsAt),end=Date.parse(term?.expiresAt);
    if(!exact(term,['orderId','startsAt','expiresAt'])||term.orderId!==orderId||!Number.isFinite(start)||!Number.isFinite(end)||end-start!==binding.durationDays*86400000)return state('payment_confirmed');
    return state('delivered',{term});
   }catch{return state('payment_confirmed');}
  }
  // No new QR is served after the operator has stopped sales or the page is
  // blocked. A paid receipt can always be recovered through the path above.
  const fresh=await scope(actor,pageId,orderId);
  if(salesEnabled!==true||fresh?.issuable!==true)return state('disabled');
  const p=await recoverPremiumPixCandidate({readEnabled:true,orderId,ownerId,sectorProductKey},{loadContext,verifyAccount,provider,loadIdentity});
  const after=await loadContext(ids);
  if(!after)return state('review');
  if(after.receiptState==='revoked'||after.grantState==='revoked')return state('reversed');
  if(after.receiptState==='held'||after.grantState==='held'||after.reversedCents>0)return state('held');
  if(after.receiptState==='confirmed')return state('payment_confirmed');
  if(p.kind==='payable'&&p.grossCents===binding.grossCents)return state('payable',{pix:{copyPaste:p.copyPaste,expiresAt:p.expiresAt,grossCents:p.grossCents}});
  return state(['recover','expired','not_payable'].includes(p.kind)?p.kind:'review');
 }
 return Object.freeze({catalog,intent,payment});
}
