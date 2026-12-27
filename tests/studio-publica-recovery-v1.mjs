import assert from 'node:assert/strict';
import {runPublicaRecoveryBatch} from '../supabase/functions/_shared/studio-publica-recovery-v1.mjs';
const orderId='a0000000-0000-4000-8000-000000000001',ownerId='a0000000-0000-4000-8000-000000000002',leaseToken='a0000000-0000-4000-8000-000000000003';
const productKey='studio_publica_30',grossCents=290,durationDays=30,sellerId='123456789',paymentId='912345678901',reference='tamao-studio-premium-'+orderId.replaceAll('-','');
const createdAt=new Date(Date.now()-300000).toISOString(),confirmedAt=new Date(Date.now()-1000).toISOString();
const account={verifiedPlatform:true,sellerId,token:'APP_USR-fixture-not-real-credential'};
const job={orderId,ownerId,leaseToken,productKey,grossCents,durationDays};
let receiptState='absent',grantState='absent',reversedCents=0,deliveries=0,calls=[],failedSave=false,failedDelivery=false,invalidJob=false,wrongOwner=false;
let body={id:paymentId,collector_id:sellerId,external_reference:reference,currency_id:'BRL',payment_method_id:'pix',live_mode:true,transaction_amount:2.90,transaction_amount_refunded:0,status:'approved',status_detail:'accredited',date_created:createdAt,date_approved:confirmedAt};
const rpc=async(name,args)=>{
 calls.push([name,args]);let data=null;
 if(name==='studio_publica_recovery_claim_v1'){assert.equal(args.p_limit,2);data={enabled:true,items:[invalidJob?{...job,grossCents:291}:job]};}
 else if(name==='studio_premium_context_candidate_v1'){
  assert.deepEqual(args,{p_order:orderId,p_owner:ownerId});
  data={expected:{id:orderId,ownerId:wrongOwner?orderId:ownerId,productKey,policyVersion:'p1',reference,currency:'BRL',grossCents,sellerId,createdAt,providerPaymentId:receiptState==='absent'?null:paymentId},receiptState,grantState,reversedCents};
 }else if(name==='studio_premium_record_receipt_candidate_v1'){
  assert.equal(args.p_amount,grossCents);assert.equal(args.p_payment,paymentId);
  receiptState=args.p_status==='refunded'?'revoked':args.p_status;reversedCents=args.p_reversed;data=receiptState;
 }else if(name==='studio_premium_apply_candidate_v1'){assert.equal(args.p_action,'hold');grantState='held';data='applied';}
 else if(name==='studio_publica_deliver_v1'){
  assert.equal(receiptState,'confirmed');assert.equal(grantState,'absent');deliveries++;
  if(failedDelivery)return {error:{code:'42501'}};
  data={orderId,startsAt:confirmedAt,expiresAt:new Date(Date.parse(confirmedAt)+durationDays*86400000).toISOString()};
 }else if(name==='studio_publica_recovery_finish_v1'){
  assert.equal(args.p_token,leaseToken);data=!failedSave;
 }else if(name==='studio_publica_recovery_heartbeat_v1'){assert.deepEqual(args,{});data=true;}else throw Error('Forbidden action '+name);
 return {data,error:null};
};
const provider={
 fetchPayment:async(path,opts)=>{
  assert.equal(opts.method,'GET');
  if(path.startsWith('/v1/payments/search?'))return {ok:true,body:{paging:{total:body?1:0,offset:0},results:body?[{id:paymentId,external_reference:reference}]:[]}};
  assert.equal(path,'/v1/payments/'+paymentId);return {ok:true,body};
 },readJson:async r=>r.body
};
const deps={rpc,provider,verifyAccount:async()=>({kind:'verified',account})};
assert.deepEqual(await runPublicaRecoveryBatch(deps),{state:'disabled',checked:0,saved:0,counts:{},moneyMoved:false});assert.equal(calls.length,0);
invalidJob=true;assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).state,'review');assert.equal(calls.length,1);invalidJob=false;
const previous=calls.filter(([name])=>name==='studio_publica_recovery_heartbeat_v1').length;
assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true,verifyAccount:async()=>({kind:'unavailable'})})).state,'unavailable');
assert.equal(calls.filter(([name])=>name==='studio_publica_recovery_heartbeat_v1').length,previous);
wrongOwner=true;assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).counts.review,1);wrongOwner=false;
failedDelivery=true;assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).counts.payment_confirmed,1);assert.equal(receiptState,'confirmed');failedDelivery=false;
assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).counts.delivered,1);
failedSave=true;assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).state,'incomplete');failedSave=false;
let before=deliveries;
const lastBeats=calls.filter(([name])=>name==='studio_publica_recovery_heartbeat_v1').length;
for(const broken of [
 {...provider,fetchPayment:async()=>{throw Error('timeout');}},
 {...provider,fetchPayment:async()=>({ok:false,status:503})},
 {...provider,readJson:async()=>{throw Error('incomplete response');}}
]){
 const failed=await runPublicaRecoveryBatch({...deps,enabled:true,provider:broken});
 assert.equal(failed.state,'incomplete');assert.equal(failed.counts.retry,1);assert.equal(grantState,'absent');
 assert.equal(deliveries,before);
 assert.equal(calls.filter(([name])=>name==='studio_publica_recovery_heartbeat_v1').length,lastBeats);
}
assert.equal(calls.filter(([name])=>name==='studio_premium_apply_candidate_v1').length,0);

body={...body,status:'refunded',status_detail:'refunded',transaction_amount_refunded:2.90};
assert.equal((await runPublicaRecoveryBatch({...deps,enabled:true})).counts.reversed,1);assert.equal(deliveries,before);
assert.ok(calls.every(([name])=>!name.includes('issuance')&&!name.includes('anchor')&&!name.includes('intent')));
assert.equal(JSON.stringify(await runPublicaRecoveryBatch({...deps,enabled:false})).includes(account.token),false);
console.log('PUBLICA_RECOVERY_JS_OK: background provider GET, no payment issuance, saved lease, exact amount, delivered after central receipt, retry and reversal');
