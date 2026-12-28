import assert from 'node:assert/strict';
import {handlePublicaRefund} from '../supabase/functions/_shared/studio-publica-refund-v2.mjs';
import {createStudioPublicaCommerce,validPublicaIntent} from '../supabase/functions/_shared/studio-publica-commerce-v1.mjs';
import {sha256Hex} from '../supabase/functions/_shared/domain.js';
const key=crypto.randomUUID(),orderId=crypto.randomUUID(),owner=crypto.randomUUID(),lease=crypto.randomUUID(),pageId=crypto.randomUUID();
const payment='9876543210',seller='123456789',reference='tamao-studio-premium-'+orderId.replaceAll('-','');
const product='studio_publica_30',gross=290,version='publica-20261228-v2',url='https://api.mercadopago.com/v1/payments/'+payment;
const request={pageId,productKey:product,offerId:crypto.randomUUID(),policyVersion:version,termsVersion:version,requestId:key,termsAccepted:true,grossCents:gross,durationDays:30,approvalSha256:'b'.repeat(64)};
assert.equal(validPublicaIntent(request),false);
const verifyAccount=async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:seller,token:'APP_USR-fixture-never-a-real-key'}});
const commerce=createStudioPublicaCommerce({salesEnabled:true,verifyAccount,rpc:async(name,args)=>{
 assert.equal(name,'studio_publica_intent_v2');assert.equal(args.p_expected,2);return {data:{orderId,pageId}};
}});
assert.equal((await commerce.intent({id:owner},{...request,expectedRevision:2})).state,'intent_created');
let sent=0,writes=0,reads=0,finish,send=true,used=false,mode='',overrides={},allowed=true;
const ticket='e'.repeat(64),createdAt=new Date(Date.now()-300000).toISOString();
const base={id:payment,collector_id:seller,live_mode:true,external_reference:reference,currency_id:'BRL',payment_method_id:'pix',
 transaction_amount:2.90,transaction_amount_refunded:0,status:'approved',status_detail:'accredited',date_created:createdAt,date_approved:createdAt};
const returned={...base,status:'refunded',status_detail:'refunded',transaction_amount_refunded:2.9};
const rpc=async(name,a)=>{
 switch(name){
 case 'studio_publica_refund_claim_v2':
  assert.equal(a.p_sha,await sha256Hex(ticket));if(used||!allowed)return {data:null};used=true;
  return {data:mode==='probe'?{probe:true}:{orderId,payment,owner,seller,reference,gross,product,lease,key,send}};
 case 'studio_premium_context_candidate_v1':
  return {data:{receiptState:'confirmed',grantState:mode==='held'?'held':'absent',reversedCents:0,expected:{id:orderId,ownerId:owner,sellerId:seller,productKey:product,grossCents:gross,createdAt,policyVersion:version,providerPaymentId:payment,currency:'BRL',reference}}};
 case 'studio_premium_record_receipt_candidate_v1':
  assert.equal(a.p_status,'refunded');assert.equal(a.p_amount,gross);assert.equal(a.p_reversed,gross);
  assert.equal(a.p_payment,payment);writes++;return {data:'revoked'};
 case 'studio_publica_refund_finish_v2':
  if(a.p_result!=='probe'){assert.equal(a.p_lease,lease);assert.equal(a.p_order,orderId);}
  finish=a.p_result;return {data:true};
 default:throw Error('unexpected call '+name);
 }
};
const response=(v,status=200)=>new Response(JSON.stringify(v),{status});
const fetchImpl=async(path,opts)=>{
 assert.equal(opts.redirect,'error');
 if(opts.method==='GET'){
  assert.equal(path,url);reads++;
  if(mode==='returned'||mode==='complete'&&reads===2)return response(returned);
  return response({...base,...overrides});
 }
 assert.equal(path,url+'/refunds');assert.equal(opts.method,'POST');assert.equal(opts.body,'{}');
 assert.equal(opts.headers['X-Idempotency-Key'],key);sent++;
 if(mode==='timeout')throw Error('interrupted');
 if(mode==='no_funds')return response({},400);
 if(mode==='unreadable')return new Response('{',{status:201});
 return response({id:1234,payment_id:payment,amount:2.9,status:'approved'},201);
};
const invoke=(extra={},body='{}')=>handlePublicaRefund(new Request('https://example.invalid',{method:'POST',body,
 headers:{'Content-Type':'application/json','X-Tamao-Refund-Ticket':ticket,...extra}}),{enabled:true,rpc,verifyAccount,fetchImpl});
assert.equal((await invoke({Origin:'https://tamao.com.br'})).status,403);
assert.equal((await invoke({Authorization:'Bearer fake'})).status,403);
assert.equal((await invoke({},'{"amount":1}')).status,400);
assert.equal(used,false);
mode='probe';assert.equal((await invoke()).status,200);assert.equal(finish,'probe');
assert.equal((await invoke()).status,403);
for(const bad of [{collector_id:'1234567'},{external_reference:'other'},{id:'123456'},{transaction_amount:6.9},{transaction_amount_refunded:1},
 {currency_id:'USD'},{live_mode:false},{payment_method_id:'card'},{status:'in_mediation'},{refunds:[{id:1234}]}]){
 mode='';used=false;overrides=bad;finish=null;await invoke();assert.equal(finish,'review');
}
overrides={};mode='held';used=false;await invoke();assert.equal(sent,0);assert.equal(writes,0);
for(const [which,result,posts,records] of [['timeout','retry',1,0],['returned','confirmed',0,1],['no_funds','review',1,0],
 ['accepted','requested',1,0],['unreadable','requested',1,0],['complete','confirmed',1,1],['check_only','requested',0,0]]){
 mode=which;send=mode!=='check_only';used=false;finish=null;sent=0;writes=0;reads=0;
 const res=await invoke();
 assert.equal(finish,result,which);assert.equal(sent,posts,which);assert.equal(writes,records,which);
 assert.deepEqual(Object.keys(await res.json()),['ok']);assert.equal((await invoke()).status,403);
}
console.log('PUBLICA_REFUND_OK: exact revision, replay, lost response, insufficient balance, GET-only readback, partial, held, wrong receiver, confirmed full return');
