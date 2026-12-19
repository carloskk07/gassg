import assert from 'node:assert/strict';
import {createStudioPremiumScopedCheckoutCandidate} from '../supabase/functions/_shared/studio-premium-scoped-checkout-candidate-v1.mjs';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333',seller='123456789',reference='tamao-studio-premium-'+order.replaceAll('-',''),token='APP_USR-fixture-not-a-real-credential';
const createdAt=new Date(Date.now()-120000).toISOString(),paymentId='123456789012';
let anchor=false,claimed=false,receiptState='absent',grantState='absent',posted=0,paid=false,refunded=false;
const calls=[];
const rpc=async(name,a)=>{
 calls.push({name,a});assert.equal(a.p_owner,owner);assert.equal(a.p_order,order);
 switch(name){
 case 'studio_premium_anchor_candidate_v1':assert.equal(a.p_seller,seller);anchor=true;return {data:reference};
 case 'studio_premium_context_candidate_v1':return {data:anchor?{expected:{id:order,ownerId:owner,productKey:'studio_extra_projects',policyVersion:'fixture',reference,currency:'BRL',grossCents:199,sellerId:seller,createdAt,providerPaymentId:receiptState==='absent'?null:paymentId},receiptState,grantState,reversedCents:refunded?199:0}:null};
 case 'studio_premium_checkout_status_candidate_v1':return {data:!anchor?null:receiptState==='revoked'?'reversed':grantState==='active'?'access_active':receiptState==='confirmed'?'payment_confirmed':'awaiting_payment'};
 case 'studio_premium_claim_issuance_candidate_v1':assert.equal(a.p_seller,seller);if(claimed)return {data:'existing'};claimed=true;return {data:'acquired'};
 case 'studio_premium_record_receipt_candidate_v1':assert.equal(a.p_amount,199);assert.equal(a.p_reference,reference);assert.equal(a.p_payment,paymentId);receiptState=a.p_status==='refunded'?'revoked':a.p_status==='confirmed'?'confirmed':'pending';if(receiptState==='revoked')grantState='revoked';return {data:receiptState};
 case 'studio_extra_deliver_candidate_v1':assert.equal(receiptState,'confirmed');if(grantState==='active')return {data:'already_delivered'};grantState='active';return {data:'delivered'};
 default:throw Error('unexpected RPC');
 }
};
const deps={
 authenticate:async t=>['fixture','other'].includes(t)?{id:t==='fixture'?owner:other,is_anonymous:false,email_confirmed_at:'2020-01-01T00:00:00Z',email:'fixture@example.invalid'}:null,
 quota:async()=>{},
 loadOrder:async a=>a.p_owner===owner&&a.p_order===order?{id:order,ownerId:owner,productKey:'studio_extra_projects',createdAt}:null,
 verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:seller,token}}),
 rpc,
 provider:{fetchPayment:async(path,options)=>{
 assert.equal(options.method,'GET');
 const payment={id:paymentId,collector_id:seller,external_reference:reference,currency_id:'BRL',payment_method_id:'pix',live_mode:true,transaction_amount:1.99,transaction_amount_refunded:refunded?1.99:0,status:refunded?'refunded':paid?'approved':'pending',status_detail:refunded?'refunded':paid?'accredited':'pending_waiting_transfer',date_created:new Date(Date.parse(createdAt)+1000).toISOString(),date_approved:paid?new Date(Date.parse(createdAt)+2000).toISOString():null};
 return {ok:true,body:path.includes('/search?')?{paging:{total:posted?1:0,offset:0},results:posted?[{id:paymentId,external_reference:reference}]:[]}:payment};
 },readJson:async r=>r.body},
 fetchImpl:async(url,init)=>{assert.equal(url,'https://api.mercadopago.com/v1/payments');assert.equal(init.method,'POST');assert.equal(init.headers['X-Idempotency-Key'],'studio-premium-v1-'+order);assert.equal(JSON.parse(init.body).transaction_amount,1.99);posted++;throw Error('simulated uncertain response');}
};
const request=(action,auth='fixture',extra={})=>new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+auth,Origin:'https://tamao.com.br','Content-Type':'application/json'},body:JSON.stringify({action,orderId:order,...extra})});
const closed=createStudioPremiumScopedCheckoutCandidate(deps);
assert.equal((await closed(request('request'))).status,503);assert.equal(calls.length,0);
const handler=createStudioPremiumScopedCheckoutCandidate({...deps,enabled:true,readEnabled:true,checkoutEnabled:true,reconcileEnabled:true,deliveryEnabled:true});
assert.equal((await handler(request('request','bad'))).status,401);
assert.equal((await handler(request('request','fixture',{ownerId:other}))).status,400);
assert.equal((await (await handler(request('request','other'))).json()).state,'review');
assert.equal(calls.length,0);
const issued=await Promise.all([handler(request('request')),handler(request('request'))]);
for(const r of issued)assert.equal((await r.json()).state,'recover');
assert.equal(posted,1);assert.equal(claimed,true);assert.equal(receiptState,'absent');assert.equal(grantState,'absent');
const {createStudioPilotRecoveryCandidate}=await import('../supabase/functions/_shared/studio-premium-pilot-recovery-candidate-v1.mjs');
const pilot={orderId:order,ownerId:owner};
let claimReads=0,claimOwner=owner,claimPresent=false,releaseClaim;
const recoveryDeps={pilot,rpc,verifyAccount:deps.verifyAccount,provider:deps.provider,loadClaim:async scope=>{
 claimReads++;assert.deepEqual(scope,{orderId:order,ownerId:owner});
 if(releaseClaim)await new Promise(ok=>releaseClaim=ok);
 return claimPresent?{orderId:order,ownerId:claimOwner,productKey:'studio_extra_projects',claimedAt:createdAt}:null;
}};
const disabledRecovery=createStudioPilotRecoveryCandidate(recoveryDeps);
assert.equal((await disabledRecovery()).kind,'disabled');assert.equal(claimReads,0);
const recovery=createStudioPilotRecoveryCandidate({...recoveryDeps,enabled:true,deliveryEnabled:true});
const before=calls.length;
assert.equal((await recovery()).kind,'review');assert.equal(calls.length,before);
claimPresent=true;claimOwner=other;assert.equal((await recovery()).kind,'review');assert.equal(calls.length,before);
claimOwner=owner;paid=true;
const confirmationOnly=createStudioPilotRecoveryCandidate({...recoveryDeps,enabled:true});
assert.equal((await confirmationOnly()).kind,'recorded');assert.equal(grantState,'absent');
assert.equal(receiptState,'confirmed');
releaseClaim=()=>{};
const inProgress=recovery();
assert.equal((await recovery()).kind,'busy');
releaseClaim();releaseClaim=null;
assert.deepEqual(await inProgress,{kind:'recorded',delivery:'delivered'});
assert.deepEqual(await recovery(),{kind:'recorded',delivery:'already_delivered'});
assert.equal(posted,1);assert.equal(grantState,'active');
assert.equal((await (await handler(request('recover'))).json()).state,'access_active');
assert.equal(receiptState,'confirmed');assert.equal(grantState,'active');
assert.equal((await (await handler(request('recover'))).json()).state,'access_active');
assert.equal(posted,1);
refunded=true;
assert.equal((await recovery()).kind,'recorded');
assert.equal((await recovery()).kind,'review');
assert.equal((await (await handler(request('recover'))).json()).state,'reversed');
assert.equal(grantState,'revoked');
console.log('STUDIO_PREMIUM_SCOPED_CHECKOUT_OK: closed default, verified owner, one POST across concurrent requests, uncertain response recovered, delivery replay, refund revocation. All dependencies synthetic.');
