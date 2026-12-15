// Unmounted candidate: canonical central account, read-only recovery.
// No receipt mutation, delivery, settlement or authorization to charge.
import {mercadoPagoFetch,readMercadoPagoJson,moneyToCents,mercadoPagoPixDeadline,verifyPlatformMercadoPagoReceiver} from './mercadopago.js';
import {validatePremiumPixCode} from './studio-premium-checkout-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const digits=(x,n,m)=>((typeof x==='string'||Number.isSafeInteger(x))&&new RegExp('^[1-9][0-9]{'+(n-1)+','+(m-1)+'}$').test(String(x)))?String(x):null;
const ms=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):NaN;
const state=kind=>Object.freeze({kind,chargeAllowed:false,activationAuthorized:false});
const cents=x=>typeof x==='number'||typeof x==='string'&&/^\d+(?:\.\d{1,2})?$/.test(x)?moneyToCents(x):null;
export async function recoverStudioBundlePixCandidate(owner,id,{enabled=false,loadContext,loadIdentity,getEnv,verifyAccount=verifyPlatformMercadoPagoReceiver,fetchPayment=mercadoPagoFetch,readJson=readMercadoPagoJson,now=Date.now,observeAdverse}={}){
 if(enabled!==true)return state('disabled');
 if(!uuid(owner)||!uuid(id)||[loadContext,loadIdentity,getEnv,verifyAccount,fetchPayment,readJson,now].some(f=>typeof f!=='function'))return state('review');
 try{
  const identity=await loadIdentity(owner);
  if(identity?.id!==owner||identity.confirmed!==true||identity.anonymous!==false)return state('review');
  // Context must be read from the owner-scoped reservation and immutable claim.
  const c=await loadContext({ownerId:owner,reservationId:id});
  if(c?.ownerId!==owner||c.reservationId!==id||c.reference!=='tamao-studio-bundle-'+id.replaceAll('-','')||
   c.currency!=='BRL'||!Number.isSafeInteger(c.grossCents)||c.grossCents<1||c.grossCents>11800||
   typeof c.sellerId!=='string'||digits(c.sellerId,4,20)!==c.sellerId||
   (c.providerPaymentId!==null&&(typeof c.providerPaymentId!=='string'||digits(c.providerPaymentId,5,30)!==c.providerPaymentId)))return state('review');
  const created=ms(c.createdAt),claimed=ms(c.claimedAt),expires=ms(c.expiresAt),start=now();
  if(![created,claimed,expires,start].every(Number.isFinite)||created>claimed||claimed>start||expires!==created+86400000||claimed>=expires)return state('review');
  const v=await verifyAccount(getEnv);
  if(v?.kind!=='verified'||v.account?.verifiedPlatform!==true||v.account.sellerId!==c.sellerId||typeof v.account.token!=='string'||!/^APP_USR-[^\s\x00-\x1f\x7f]{20,}$/.test(v.account.token))return state('review');
  const get=async path=>{const r=await fetchPayment(path,{accessToken:v.account.token,method:'GET'});if(!r?.ok)throw Error('BUNDLE_PROVIDER_READ');return readJson(r);};
  // Always search by unique reference: a notification or persisted ID cannot bypass duplicate detection.
  const list=await get('/v1/payments/search?'+new URLSearchParams({external_reference:c.reference,limit:'2',offset:'0'}));
  const rows=list?.results,p=list?.paging;
  if(!Array.isArray(rows)||!Number.isSafeInteger(p?.total)||p.offset!==0)return state('review');
  if(p.total===0&&rows.length===0)return state(c.providerPaymentId===null?'recover':'review');
  if(p.total!==1||rows.length!==1||rows[0]?.external_reference!==c.reference)return state('review');
  const pid=digits(rows[0]?.id,5,30);
  if(!pid||(c.providerPaymentId!==null&&c.providerPaymentId!==pid))return state('review');
  const payment=await get('/v1/payments/'+pid),observed=now(),providerCreated=ms(payment?.date_created);
  if(digits(payment?.id,5,30)!==pid||digits(payment?.collector_id,4,20)!==c.sellerId||
   (payment?.collector?.id!=null&&digits(payment.collector.id,4,20)!==c.sellerId)||
   payment.external_reference!==c.reference||cents(payment.transaction_amount)!==c.grossCents||
   payment.currency_id!=='BRL'||payment.payment_method_id!=='pix'||payment.live_mode!==true||
   !Number.isFinite(observed)||!Number.isFinite(providerCreated)||providerCreated<claimed||providerCreated>observed)return state('review');
  const zeroRefund=payment.transaction_amount_refunded===0||typeof payment.transaction_amount_refunded==='string'&&/^0(?:\.0{1,2})?$/.test(payment.transaction_amount_refunded);
  const refundAmount=cents(payment.transaction_amount_refunded);
  const dispute=['charged_back','in_mediation'].includes(payment.status)||Array.isArray(payment.chargebacks)&&payment.chargebacks.length>0;
  const refund=payment.status==='refunded'||payment.status_detail==='partially_refunded'||refundAmount!==null&&refundAmount>0||Array.isArray(payment.refunds)&&payment.refunds.length>0;
  const adverse=['cancelled','rejected'].includes(payment.status);
  if(dispute||refund||adverse){
   // Only a fully matched, already bound payment can cause a durable hold.
   if(c.providerPaymentId===pid&&typeof observeAdverse==='function')await observeAdverse({p_reservation:id,p_owner:owner,p_payment:pid,p_reference:c.reference,p_seller:c.sellerId,p_gross:c.grossCents,p_reason:dispute?'dispute':refund?'refund':'provider_adverse',p_observed:new Date(observed).toISOString()});
   return state('not_payable');
  }
  if(!zeroRefund)return state('not_payable');
  // Approved is not a release/net receipt; no entitlement or financial posting here.
  if(payment.status==='approved'&&payment.status_detail==='accredited'){
   const approved=ms(payment.date_approved);
   return state(Number.isFinite(approved)&&approved>=providerCreated&&approved<=observed?'payment_observed':'review');
  }
  if(payment.status!=='pending'||payment.status_detail!=='pending_waiting_transfer'||payment.date_approved!=null)return state('not_payable');
  if(!Number.isFinite(ms(payment.date_of_expiration)))return state('review');
  const deadline=mercadoPagoPixDeadline(null,payment,c.createdAt,observed);
  if(!deadline||ms(deadline)>expires)return state('expired');
  const qr=payment.point_of_interaction?.transaction_data?.qr_code;
  if(!validatePremiumPixCode(qr,c.grossCents))return state('review');
  return Object.freeze({...state('payable'),copyPaste:qr,expiresAt:deadline,grossCents:c.grossCents});
 }catch{return state('review');}
}
