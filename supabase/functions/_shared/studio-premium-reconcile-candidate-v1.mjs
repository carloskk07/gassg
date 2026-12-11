// Server-only candidate: compose verified provider GET with persisted intent.
 // No checkout, delivery, settlement, commission, or automatic reactivation.
import {readPremiumProviderEvidence} from './studio-premium-provider-proof-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const payment=x=>typeof x==='string'&&/^[0-9]{5,30}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const state=(kind)=>Object.freeze({kind});
const validBinding=(e)=>!!e&&uuid(e.id)&&uuid(e.ownerId)&&e.reference==='tamao-studio-premium-'+e.id.replaceAll('-','')&&typeof e.sellerId==='string'&&/^[0-9]{4,20}$/.test(e.sellerId)&&e.currency==='BRL'&&Number.isSafeInteger(e.grossCents)&&e.grossCents>0&&e.grossCents<=1_000_000_000&&(e.providerPaymentId===null||payment(e.providerPaymentId));
const match=(r,e)=>r?.providerVerified===true&&r.fundsOwner==='platform'&&r.orderId===e.id&&r.ownerId===e.ownerId&&r.productKey===e.productKey&&r.policyVersion===e.policyVersion&&r.currency===e.currency&&r.grossCents===e.grossCents&&payment(r.providerPaymentId)&&(!e.providerPaymentId||r.providerPaymentId===e.providerPaymentId)&&hash(r.providerEventId);
async function eventId(e,observationId){
 const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['studio-premium-local-review-v1',e.id,e.providerPaymentId,observationId])));
 return Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,'0')).join('');
}
// expected and receiptState must originate from trusted storage; observationId
// is generated once by the server per actual observation, not a webhook ID.
// readEnabled defaults false. Ambiguous results are not a provider refund.
// A previously confirmed, bound payment may be conservatively held for review.
// This is a deliberate no-auto-reactivation policy; operator recovery needed.
export async function reconcilePremiumReceiptCandidate({readEnabled,expected,account,observedAt,observationId,receiptState,sectorProductKey=null}={},deps={}){
 if(readEnabled!==true)return state('disabled');
 if(!validBinding(expected)||!uuid(observationId)||!['absent','pending','confirmed','held','revoked'].includes(receiptState)||((receiptState!=='absent')!==payment(expected.providerPaymentId)))return state('review');
 const boundConfirmed=receiptState==='confirmed';
 const review=async()=>{
  if(!boundConfirmed)return state('review');
  if(typeof deps.hold!=='function')throw Error('PREMIUM_REVIEW_HOLD_UNAVAILABLE');
  const result=await deps.hold({p_order:expected.id,p_owner:expected.ownerId,p_payment:expected.providerPaymentId,p_event:await eventId(expected,observationId),p_action:'hold',p_amount:0});
  if(!['applied','replayed'].includes(result))throw Error('PREMIUM_REVIEW_HOLD_UNCONFIRMED');
  return state('held_for_review');
 };
 // Credential mismatch is configuration error; do not mutate based on an
 // unverified account. No confirmation can be recorded in that case.
 if(account?.verifiedPlatform!==true||account.sellerId!==expected.sellerId)return state('review');
 const evidence=await readPremiumProviderEvidence({readEnabled:true,expected,account,observedAt,sectorProductKey},deps.provider);
 if(evidence.kind==='none')return boundConfirmed?review():state('none');
 if(evidence.kind!=='evidence'||!match(evidence.receipt,expected))return review();
 const r=evidence.receipt;
 if(boundConfirmed&&r.status==='pending')return review();
 if(typeof deps.record!=='function')throw Error('PREMIUM_RECEIPT_RECORD_UNAVAILABLE');
 const args={p_order:expected.id,p_owner:expected.ownerId,p_reference:expected.reference,p_seller:expected.sellerId,p_payment:r.providerPaymentId,p_event:r.providerEventId,p_currency:r.currency,p_amount:r.grossCents,p_status:r.status,p_reversed:r.reversedCents,p_disputed:r.disputed,p_confirmed:r.confirmedAt};
 try{
  const result=await deps.record(args);
  if(!['pending','confirmed','held','revoked','replayed'].includes(result))throw Error('PREMIUM_RECEIPT_UNCONFIRMED');
  // Replay does not prove current access, and confirmation is not delivery.
  return state('recorded');
 }catch(err){
  if(boundConfirmed&&['PREMIUM_RECEIPT_DATE_CONFLICT','PREMIUM_RECEIPT_EVENT_CONFLICT','PREMIUM_RECEIPT_PAYMENT_CONFLICT'].includes(err?.code||err?.message))return review();
  throw err;
 }
}

// Private orchestrator: only identifiers supplied by the trusted caller.
// All financial bindings and receipt state are loaded together by the
// restricted context RPC. No client-controlled payment or offer fields.
// An account is freshly verified by the server adapter before use.
export async function reconcilePersistedPremiumCandidate({readEnabled,orderId,ownerId,sectorProductKey=null}={},deps={}){
 if(readEnabled!==true)return state('disabled');
 if(!uuid(orderId)||!uuid(ownerId))return state('review');
 if(typeof deps.loadContext!=='function'||typeof deps.verifyAccount!=='function')throw Error('PREMIUM_CONTEXT_UNAVAILABLE');
 const context=await deps.loadContext({p_order:orderId,p_owner:ownerId});
 if(!context||!validBinding(context.expected)||context.expected.id!==orderId||context.expected.ownerId!==ownerId)return state('review');
 if(!['absent','active','held','revoked'].includes(context.grantState)||!Number.isSafeInteger(context.reversedCents)||context.reversedCents<0||context.reversedCents>context.expected.grossCents)return state('review');
 const verified=await deps.verifyAccount();
 if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true||verified.account.sellerId!==context.expected.sellerId)return state('review');
 // Observation generated here, never accepted from a webhook or caller.
 return reconcilePremiumReceiptCandidate({readEnabled:true,expected:context.expected,account:verified.account,
  observedAt:new Date().toISOString(),observationId:crypto.randomUUID(),receiptState:context.receiptState,sectorProductKey},deps);
}

// Server-only composition; caller gates must originate from trusted server
// configuration. The product-specific RPC independently checks both DB gates,
// owner, offer, receipt, reversals and current grant under the order lock.
// A replay or confirmed payment alone never means the feature was delivered.
export async function reconcileAndDeliverExtraCandidate({readEnabled,deliveryEnabled,orderId,ownerId}={},deps={}){
 let product=null,confirmed=false;
 const result=await reconcilePersistedPremiumCandidate({readEnabled,orderId,ownerId},{
  ...deps,
  loadContext:async args=>{
   if(typeof deps.loadContext!=='function')throw Error('PREMIUM_CONTEXT_UNAVAILABLE');
   const context=await deps.loadContext(args);
   product=context?.expected?.productKey??null;
   return context;
  },
  record:async args=>{
   if(typeof deps.record!=='function')throw Error('PREMIUM_RECEIPT_RECORD_UNAVAILABLE');
   const recorded=await deps.record(args);
   confirmed=args.p_status==='confirmed'&&args.p_reversed===0&&args.p_disputed===false&&['confirmed','replayed'].includes(recorded);
   return recorded;
  }
 });
 if(result.kind!=='recorded'||deliveryEnabled!==true||!confirmed||product!=='studio_extra_projects')return result;
 if(typeof deps.deliver!=='function')throw Error('STUDIO_EXTRA_DELIVERY_UNAVAILABLE');
 const delivered=await deps.deliver({p_order:orderId,p_owner:ownerId});
 if(!['delivered','already_delivered','expired','blocked','disabled','awaiting_confirmation','unavailable'].includes(delivered))throw Error('STUDIO_EXTRA_DELIVERY_UNCONFIRMED');
 return Object.freeze({kind:'recorded',delivery:delivered});
}
