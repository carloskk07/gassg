// Called only after the existing Mercado Pago HMAC validation.
import {mercadoPagoFetch,readMercadoPagoJson,moneyToCents,verifyPlatformMercadoPagoReceiver} from './mercadopago.js';
export async function wakeStudioBundlePayment({paymentId,getEnv,rpc,verifyAccount=verifyPlatformMercadoPagoReceiver,providerGet=mercadoPagoFetch,readJson=readMercadoPagoJson}){
 if(typeof paymentId!=='string'||!/^[1-9][0-9]{4,19}$/.test(paymentId))return 'ignored';
 try{
  const account=await verifyAccount(getEnv);
  if(account?.kind!=='verified'||account.account?.verifiedPlatform!==true)return 'retry';
  const response=await providerGet('/v1/payments/'+paymentId,{method:'GET',accessToken:account.account.token,timeoutMs:5000});
  if(response?.status===404)return 'ignored';
  if(!response?.ok)return 'retry';
  const p=await readJson(response);
  if(typeof p?.external_reference!=='string'||!/^tamao-studio-bundle-[a-f0-9]{32}$/.test(p.external_reference))return 'ignored';
  const gross=moneyToCents(p.transaction_amount);
  if(String(p.id)!==paymentId||String(p.collector_id)!==account.account.sellerId||p.currency_id!=='BRL'||p.payment_method_id!=='pix'||p.live_mode!==true||!Number.isSafeInteger(gross)||gross<1||gross>11800)return 'ignored';
  // Only approved/accredited notifications wake delivery. Fresh independent
  // reference search, refund proof and owner-bound delivery are still required.
  if(p.status!=='approved'||p.status_detail!=='accredited')return 'ignored';
  const r=await rpc('studio_bundle_webhook_wake_v3',{p_reference:p.external_reference,p_seller:account.account.sellerId,p_gross:gross});
  if(r?.error)return 'retry';
  return r?.data===true?'queued':'ignored';
 }catch{return 'retry';}
}
