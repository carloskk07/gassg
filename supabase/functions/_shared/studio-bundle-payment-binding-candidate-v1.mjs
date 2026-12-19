// Candidate internal binding. No UI route, entitlement or financial posting.
// Reuse the exact owner, account, reference, amount and Pix proof from recovery.
import {recoverStudioBundlePixCandidate} from './studio-bundle-pix-recovery-candidate-v1.mjs';
import {mercadoPagoFetch,readMercadoPagoJson,moneyToCents} from './mercadopago.js';
const state=kind=>Object.freeze({kind,moneyMoved:false,activationAuthorized:false});
export async function bindStudioBundlePaymentCandidate(owner,id,{enabled=false,rpc,loadContext,fetchPayment=mercadoPagoFetch,readJson=readMercadoPagoJson,now=Date.now,...deps}={}){
 if(enabled!==true)return state('disabled');
 if([rpc,loadContext,fetchPayment,readJson,now].some(f=>typeof f!=='function'))return state('review');
 try{
  let context=null,payment=null;
  const result=await recoverStudioBundlePixCandidate(owner,id,{...deps,enabled:true,now,
   loadContext:async args=>{context=structuredClone(await loadContext(args));return context;},
   fetchPayment:async(path,opts)=>{
    if(opts.method!=='GET')throw Error('BUNDLE_READ_ONLY');
    const response=await fetchPayment(path,opts);
    if(!response?.ok)return response;
    const raw=await readJson(response);
    if(/^\/v1\/payments\/[1-9][0-9]{4,29}$/.test(path))payment=structuredClone(raw);
    return {ok:true,raw};
   },readJson:async r=>r.raw,
   observeAdverse:async args=>{const out=await rpc('studio_bundle_hold_payment_candidate_v1',args);if(out?.error||out?.data!=='held')throw Error('BUNDLE_HOLD_UNAVAILABLE');}
  });
  if(result.kind!=='payment_observed')return state(result.kind==='payable'?'awaiting_payment':result.kind);
  if(!context||!payment||!Array.isArray(payment.refunds)||payment.refunds.length!==0||
   !Array.isArray(payment.chargebacks)||payment.chargebacks.length!==0||payment.payment_type_id!=='bank_transfer'||
   moneyToCents(payment.transaction_details?.total_paid_amount)!==context.grossCents)return state('review');
  const pid=String(payment.id);
  if(!/^[1-9][0-9]{4,19}$/.test(pid))return state('review');
  const out=await rpc('studio_bundle_bind_payment_candidate_v1',{p_reservation:id,p_owner:owner,p_payment:pid,p_reference:context.reference,p_seller:context.sellerId,p_gross:context.grossCents,p_paid:new Date(payment.date_approved).toISOString(),p_observed:new Date(now()).toISOString()});
  return state(!out?.error&&['bound','replayed'].includes(out?.data)?out.data:'review');
 }catch{return state('review');}
}
