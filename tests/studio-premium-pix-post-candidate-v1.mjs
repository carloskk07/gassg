import assert from 'node:assert/strict';
import {createStudioPremiumPixPostCandidate} from '../supabase/functions/_shared/studio-premium-pix-post-candidate-v1.mjs';
import {requestPremiumPixCandidate} from '../supabase/functions/_shared/studio-premium-checkout-candidate-v1.mjs';
const orderId='11111111-1111-4111-8111-111111111111',ownerId='22222222-2222-4222-8222-222222222222',sellerId='123456789';
const reference='tamao-studio-premium-'+orderId.replaceAll('-',''),token='APP_USR-fixture-not-a-real-credential';
const body={transaction_amount:1.99,description:'TAMÃO Studio — projetos adicionais',payment_method_id:'pix',external_reference:reference,date_of_expiration:new Date(Date.now()+3600000).toISOString(),payer:{email:'fixture@example.invalid'}};
const options={accessToken:token,method:'POST',idempotencyKey:'studio-premium-v1-'+orderId,body};
let calls=0,cancels=0;
const transport=createStudioPremiumPixPostCandidate({enabled:true,fetchImpl:async(url,init)=>{
 calls++;assert.equal(url,'https://api.mercadopago.com/v1/payments');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.ok(init.signal instanceof AbortSignal);
 assert.equal(init.headers.Authorization,'Bearer '+token);assert.equal(init.headers['X-Idempotency-Key'],options.idempotencyKey);assert.deepEqual(JSON.parse(init.body),body);
 return {ok:true,body:{cancel:async()=>{cancels++;}},json:async()=>{throw Error('never parse POST response');}};
}});
const closed=createStudioPremiumPixPostCandidate({fetchImpl:async()=>{throw Error('unexpected network');}});
await assert.rejects(closed('/v1/payments',options),/DISABLED/);
for(const [path,opt] of [
 ['https://evil.invalid/v1/payments',options],['/v1/payments?foo=bar',options],
 ['/v1/payments',{...options,method:'GET'}],['/v1/payments',{...options,accessToken:'TEST-fixture-not-a-real-credential'}],
 ['/v1/payments',{...options,accessToken:token+'\n'}],['/v1/payments',{...options,idempotencyKey:'wrong'}],
 ...[{external_reference:'another-order'},{payment_method_id:'visa'},{transaction_amount:0},{transaction_amount:1.001},{transaction_amount:'1.99'},{date_of_expiration:new Date(Date.now()+20*60000).toISOString()},{date_of_expiration:new Date(Date.now()+25*3600000).toISOString()},{payer:{email:'invalid'}},{payer:{email:'fixture@example.invalid',extra:true}},{notification_url:'https://evil.invalid'}].map(change=>['/v1/payments',{...options,body:{...body,...change}}])
])await assert.rejects(transport(path,opt),/INVALID/);
assert.equal(calls,0);assert.equal(await transport('/v1/payments',options),undefined);assert.equal(calls,1);assert.equal(cancels,1);
let attempts=0;const uncertain=createStudioPremiumPixPostCandidate({enabled:true,fetchImpl:async()=>{attempts++;throw Error('fixture timeout');}});
await assert.rejects(uncertain('/v1/payments',options),/fixture timeout/);assert.equal(attempts,1);
let claims=0,posts=0;
const expected={id:orderId,ownerId,productKey:'studio_extra_projects',policyVersion:'fixture-v1',reference,currency:'BRL',grossCents:199,sellerId,createdAt:new Date(Date.now()-86400000+20*60000).toISOString(),providerPaymentId:null};
const state=await requestPremiumPixCandidate({checkoutEnabled:true,readEnabled:true,orderId,ownerId},{
 loadContext:async()=>({expected,receiptState:'absent',grantState:'absent',reversedCents:0}),
 verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId,token}}),
 provider:{fetchPayment:async()=>({ok:true,body:{paging:{total:0,offset:0},results:[]}}),readJson:async r=>r.body},
 loadIdentity:async()=>({id:ownerId,confirmed:true,anonymous:false,email:body.payer.email}),
 claim:async()=>{claims++;return 'acquired';},post:async()=>{posts++;}
});
assert.deepEqual(state,{kind:'expired'});assert.equal(claims,0);assert.equal(posts,0);
console.log('STUDIO_PREMIUM_PIX_POST_CANDIDATE_OK: closed default, fixed endpoint, exact payload, single transport attempt, no response disclosure, no claim for short expiry');
