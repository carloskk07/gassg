// Candidate only: not imported by the deployed checkout entrypoint.
// A verified seller and durable one-shot claim must precede this adapter.
// Never treat a POST response as evidence of payment; recover by canonical GET.
import {moneyToCents} from './mercadopago.js';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
import {publicaPlan,publicaAmount,publicaDescription} from './studio-publica-plans-v1.mjs';
export const PIX_MIN_ISSUANCE_REMAINING_MS=31*60*1000;
const keyPattern=/^studio-premium-v1-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
export function createStudioPremiumPixPostCandidate({enabled=false,sectorProductKey=null,fetchImpl=fetch}={}){
 return async(path,options)=>{
  if(enabled!==true)throw Error('STUDIO_PIX_POST_DISABLED');
  if(sectorProductKey!==null&&!studioSectorDeliverySpec(sectorProductKey)&&!publicaPlan(sectorProductKey))throw Error('STUDIO_PIX_POST_INVALID');
  if(path!=='/v1/payments'||!exact(options,['accessToken','method','idempotencyKey','body'])||options.method!=='POST'||typeof options.accessToken!=='string'||!/^APP_USR-[^\s\x00-\x1f\x7f]{20,}$/.test(options.accessToken))throw Error('STUDIO_PIX_POST_INVALID');
  const match=typeof options.idempotencyKey==='string'&&keyPattern.exec(options.idempotencyKey),b=options.body;
  if(!match||!exact(b,['transaction_amount','description','payment_method_id','external_reference','date_of_expiration','payer'])||b.external_reference!=='tamao-studio-premium-'+match[1].replaceAll('-','')||b.description!==(publicaDescription(sectorProductKey)||(sectorProductKey===null?'TAMÃO Studio — projetos adicionais':'TAMÃO Studio — pacote profissional'))||b.payment_method_id!=='pix')throw Error('STUDIO_PIX_POST_INVALID');
  const cents=typeof b.transaction_amount==='number'?moneyToCents(b.transaction_amount):null;
  const expiry=typeof b.date_of_expiration==='string'?Date.parse(b.date_of_expiration):NaN,now=Date.now();
  if(!Number.isSafeInteger(cents)||cents<1||cents>1_000_000_000||!publicaAmount(sectorProductKey,cents)||!Number.isFinite(expiry)||new Date(expiry).toISOString()!==b.date_of_expiration||expiry-now<30*60*1000||expiry-now>86400000)throw Error('STUDIO_PIX_POST_INVALID');
  if(!exact(b.payer,['email'])||typeof b.payer.email!=='string'||b.payer.email.length>254||!/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(b.payer.email))throw Error('STUDIO_PIX_POST_INVALID');
  const response=await fetchImpl('https://api.mercadopago.com/v1/payments',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{Authorization:'Bearer '+options.accessToken,Accept:'application/json','Content-Type':'application/json','X-Idempotency-Key':options.idempotencyKey},
   body:JSON.stringify({transaction_amount:cents/100,description:b.description,payment_method_id:'pix',external_reference:b.external_reference,date_of_expiration:b.date_of_expiration,payer:{email:b.payer.email}})
  });
  // No response contents, identifier, QR or status is returned to the caller.
  try{await response.body?.cancel();}catch{/* canonical GET is still required */}
 };
}
