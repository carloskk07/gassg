// Internal only. The payload is always empty. Only a committed paid refusal
// can mint one database ticket. A probe checks the receiver without a payment.
import {sha256Hex} from './domain.js';
import {publicaPlan} from './studio-publica-plans-v1.mjs';
import {normalizePremiumPayment} from './studio-premium-provider-proof-v1.mjs';
import {createStudioPremiumReceiptRpcCandidate} from './studio-premium-receipt-rpc-candidate-v1.mjs';
import {readMercadoPagoJson} from './mercadopago.js';

const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const digits=x=>typeof x==='string'&&/^[0-9]{5,30}$/.test(x);
const result=(state,id=null)=>({state,id});
async function processRefund(job,account,rpc,fetchImpl){
 const {orderId,owner:ownerId,payment,seller,reference,gross,product,key}=job;
 if(!uuid(orderId)||!uuid(ownerId)||!uuid(key)||!digits(payment)||!publicaPlan(product)||publicaPlan(product).cents!==gross||
    seller!==account.sellerId||reference!=='tamao-studio-premium-'+orderId.replaceAll('-',''))return result('review');
 const context=async()=>{
  const c=await rpc('studio_premium_context_candidate_v1',{p_order:orderId,p_owner:ownerId});
  const v=c?.data,e=v?.expected;
  if(c?.error||!e||e.id!==orderId||e.ownerId!==ownerId||e.productKey!==product||e.policyVersion!=='publica-20261228-v2'||
    e.reference!==reference||e.currency!=='BRL'||e.sellerId!==seller||e.providerPaymentId!==payment||e.grossCents!==gross)throw Error('SCOPE');
  return v;
 };
 const url='https://api.mercadopago.com/v1/payments/'+payment;
 const get=async()=>{
  const r=await fetchImpl(url,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+account.token},signal:AbortSignal.timeout(7500)});
  if(!r.ok)throw Error('UNAVAILABLE');
  return readMercadoPagoJson(r);
 };
 const initial=await context();
 const evidence=async body=>(await normalizePremiumPayment(body,initial.expected,payment,new Date().toISOString(),product))?.receipt;
 const verify=async (receipt,id)=>{
  if(!receipt||receipt.status!=='refunded'||receipt.reversedCents!==gross||receipt.disputed||receipt.providerPaymentId!==payment)return result('review',id);
  const writer=createStudioPremiumReceiptRpcCandidate({enabled:true,deliveryEnabled:false,orderId,ownerId,rpc});
  await writer.record({p_order:orderId,p_owner:ownerId,p_reference:reference,p_seller:seller,p_payment:payment,p_event:receipt.providerEventId,
   p_currency:'BRL',p_amount:gross,p_status:'refunded',p_reversed:gross,p_disputed:false,p_confirmed:receipt.confirmedAt});
  return result('confirmed',id);
 };
 const before=await get(),proof=await evidence(before);
 if(proof?.status==='refunded'&&before.status==='refunded')return verify(proof,null);
 if(!proof||proof.status!=='confirmed'||proof.disputed||proof.reversedCents!==0)return result('review');
 if(job.send!==true)return result('requested');
 if(before.refunds!=null&&(!Array.isArray(before.refunds)||before.refunds.length))return result('review');
 const fresh=await context();
 if(fresh.receiptState!=='confirmed'||fresh.reversedCents!==0||!['active','absent'].includes(fresh.grantState))return result('review');
 // Never capture, split, redirect or accept an amount from the UI. The same
 // key survives a lost response. Every retry begins with payment evidence.
 const answer=await fetchImpl(url+'/refunds',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
  headers:{Authorization:'Bearer '+account.token,'Content-Type':'application/json','X-Idempotency-Key':key},body:'{}'});
 if(!answer.ok)return result(answer.status>=500||[408,429].includes(answer.status)?'retry':'review');
 let refund;
 try{refund=await readMercadoPagoJson(answer);}catch{return result('requested');}
 const id=String(refund?.id??'');
 if(!/^[0-9]{1,30}$/.test(id)||String(refund?.payment_id)!==payment||!['number','string'].includes(typeof refund.amount)
    ||!/^\d{1,3}(\.\d{1,2})?$/.test(String(refund.amount))||Number(refund.amount)!==gross/100||
    !['approved','in_process','pending'].includes(refund.status))return result('review');
 try{
  const after=await get();
  if(after.status==='refunded')return await verify(await evidence(after),id);
 }catch{/* An accepted POST is never repeated while waiting for read-back. */}
 return result('requested',id);
}
/** @param {{rpc:Function,verifyAccount:Function,fetchImpl?:typeof fetch,enabled:boolean}} options */
export async function handlePublicaRefund(req,{rpc,verifyAccount,fetchImpl=fetch,enabled}){
 const response=status=>new Response(JSON.stringify({ok:status===200}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 const ticket=req.headers.get('X-Tamao-Refund-Ticket')||'';
 if(enabled!==true||req.method!=='POST'||req.headers.has('origin')||req.headers.has('authorization')||
   !/^[0-9a-f]{64}$/.test(ticket)||req.headers.get('content-type')?.split(';')[0]!=='application/json')return response(403);
 try{
  const reader=req.body?.getReader();if(!reader)return response(400);
  let body='';
  while(true){const part=await reader.read();if(part.done)break;if(body.length+part.value.length>2){await reader.cancel();return response(400);}body+=new TextDecoder().decode(part.value);}
  if(body!=='{}')return response(400);
  const claim=await rpc('studio_publica_refund_claim_v2',{p_sha:await sha256Hex(ticket)});
  const job=claim?.data;
  if(claim?.error||!job||!('probe' in Object(job)?job.probe===true&&Object.keys(job).length===1:uuid(job.orderId)&&uuid(job.lease)))return response(403);
  const verified=await verifyAccount(),account=verified?.account;
  if(verified?.kind!=='verified'||account?.verifiedPlatform!==true||!/^APP_USR-\S{20,}$/.test(account.token))return response(503);
  let out;
  if(job.probe===true)out=result('probe');
  else{
   try{out=await processRefund(job,account,rpc,fetchImpl);}
   catch{out=result('retry');}
  }
  const saved=await rpc('studio_publica_refund_finish_v2',{p_order:job.orderId??null,p_lease:job.lease??null,p_result:out.state,p_refund:out.id});
  return response(!saved?.error&&saved?.data===true&&!['retry','review'].includes(out.state)?200:503);
 }catch{return response(503);}
}
