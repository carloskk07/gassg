import assert from 'node:assert/strict';
import {normalizePremiumPayment,selectPremiumPayment,readPremiumProviderEvidence} from '../supabase/functions/_shared/studio-premium-provider-proof-v1.mjs';
import {assessPremiumEvidence} from '../supabase/functions/_shared/studio-premium-contract-v1.mjs';
const expected={id:'11111111-1111-4111-8111-111111111111',ownerId:'22222222-2222-4222-8222-222222222222',productKey:'studio_extra_projects',policyVersion:'fixture-v1',reference:'tamao-studio-premium-11111111111141118111111111111111',currency:'BRL',grossCents:1990,sellerId:'123456789',createdAt:'2026-11-29T18:00:00Z',providerPaymentId:null};
const at='2026-11-29T20:00:00Z',id='123456789012',payment={id,collector_id:123456789,external_reference:expected.reference,currency_id:'BRL',payment_method_id:'pix',live_mode:true,transaction_amount:19.90,transaction_amount_refunded:0,status:'approved',status_detail:'accredited',date_created:'2026-11-29T15:01:00-03:00',date_approved:'2026-11-29T15:02:00-03:00',payer:{email:'private-fixture@example.org'}};
const normalize=(p=payment,o=expected,i=id)=>normalizePremiumPayment(p,o,i,at);
const good=await normalize();assert.equal(good.kind,'evidence');assert.equal(good.receipt.status,'confirmed');assert.equal(good.receipt.grossCents,1990);assert.equal(good.receipt.confirmedAt,'2026-11-29T18:02:00.000Z');assert.match(good.receipt.providerEventId,/^[a-f0-9]{64}$/);
assert.deepEqual(await normalize(),good);assert.equal(JSON.stringify(good).includes('private-fixture'),false);
assert.equal('settlement' in good,false);assert.equal('delivery' in good,false);
const controls={checkoutEnabled:true,deliveryEnabled:true,evidenceAudited:true,revenueEnabled:true};
const order={...expected,termsVersion:'fixture',termsAccepted:true};
assert.deepEqual(assessPremiumEvidence({controls,order,receipt:good.receipt,at}),{state:'awaiting_delivery',accessCandidate:false,revenueCandidate:false,netCents:0});
for(const p of [{...payment,id:9007199254740992},{...payment,collector_id:123456788},{...payment,collector:{id:123456788}},{...payment,external_reference:'tamao-ads-credit-11111111111141118111111111111111'},{...payment,transaction_amount:19.91},{...payment,transaction_amount:true},{...payment,currency_id:'USD'},{...payment,payment_method_id:'visa'},{...payment,live_mode:false},{...payment,transaction_amount_refunded:undefined},{...payment,transaction_amount_refunded:20},{...payment,transaction_amount_refunded:false},{...payment,date_created:'2026-11-29T17:59:00Z'},{...payment,date_approved:'2026-11-29T20:01:00Z'},{...payment,status_detail:'partially_refunded'}])assert.deepEqual(await normalize(p),{kind:'review'});
assert.deepEqual(await normalize(payment,{...expected,providerPaymentId:'99999999999'}),{kind:'review'});
const partial=await normalize({...payment,transaction_amount_refunded:1,status_detail:'partially_refunded'});
assert.equal(partial.receipt.status,'review_required');assert.equal(partial.receipt.reversedCents,100);assert.notEqual(partial.receipt.providerEventId,good.receipt.providerEventId);
assert.equal((await normalize({...payment,status:'refunded',status_detail:'refunded',transaction_amount_refunded:19.90})).receipt.status,'refunded');
assert.equal((await normalize({...payment,status:'charged_back',status_detail:'settled'})).receipt.disputed,true);
assert.equal((await normalize({...payment,status:'in_mediation',status_detail:'in_mediation'})).receipt.status,'review_required');
assert.equal((await normalize({...payment,status:'approved',status_detail:'unknown'})).receipt.status,'review_required');
assert.equal((await normalize({...payment,status:'pending',status_detail:'pending_waiting_transfer',date_approved:null})).receipt.status,'pending');
const row={id,external_reference:expected.reference},listing={paging:{total:1,offset:0},results:[row]};
assert.deepEqual(selectPremiumPayment(listing,expected),{kind:'single',paymentId:id});
for(const list of [{...listing,paging:{total:2,offset:0}},{...listing,paging:{total:1,offset:1}},{...listing,results:[{...row,id:9007199254740992}]},{...listing,results:[{...row,external_reference:'other'}]},{...listing,results:[]}])assert.deepEqual(selectPremiumPayment(list,expected),{kind:'review'});
assert.deepEqual(selectPremiumPayment({paging:{total:0,offset:0},results:[]},expected),{kind:'none'});
const account={verifiedPlatform:true,sellerId:expected.sellerId,token:'APP_USR-fixture-token-not-a-real-secret'};
let calls=[];
const deps={fetchPayment:async(path,opts)=>{calls.push(path);assert.equal(opts.method,'GET');assert.equal(opts.accessToken,account.token);return {ok:true,body:path.includes('/search?')?listing:payment};},readJson:async r=>r.body};
const arg={readEnabled:true,expected,account,observedAt:at};
assert.deepEqual(await readPremiumProviderEvidence({...arg,readEnabled:false},deps),{kind:'disabled'});assert.equal(calls.length,0);
assert.deepEqual(await readPremiumProviderEvidence({...arg,account:{...account,verifiedPlatform:false}},deps),{kind:'review'});assert.equal(calls.length,0);
assert.deepEqual(await readPremiumProviderEvidence(arg,deps),good);assert.equal(calls.length,2);assert.match(calls[0],/external_reference=tamao-studio-premium-/);assert.equal(calls[1],'/v1/payments/'+id);
calls=[];assert.deepEqual(await readPremiumProviderEvidence({...arg,expected:{...expected,providerPaymentId:id}},deps),good);assert.deepEqual(calls,['/v1/payments/'+id]);
calls=[];const none={...deps,fetchPayment:async(path,opts)=>{calls.push(path);assert.equal(opts.method,'GET');return {ok:true,body:{paging:{total:0,offset:0},results:[]}};}};
assert.deepEqual(await readPremiumProviderEvidence(arg,none),{kind:'none'});assert.equal(calls.length,1);
assert.deepEqual(await readPremiumProviderEvidence(arg,{...deps,fetchPayment:async()=>({ok:false})}),{kind:'review'});
console.log('STUDIO_PREMIUM_PROVIDER_PROOF_OK: disabled read, unique recovery, verified account and Pix binding, exact refund and status, deterministic evidence, no delivery or revenue');

import {verifyPremiumPlatformAccount} from '../supabase/functions/_shared/studio-premium-platform-account-candidate-v1.mjs';
const env={STUDIO_PREMIUM_PROVIDER_READ_ENABLED:'true',STUDIO_PREMIUM_MP_SELLER_ID:expected.sellerId,MERCADOPAGO_ACCESS_TOKEN:account.token};
const envReader=(values)=>name=>values[name];
let lookupCount=0;
const identity={id:123456789,site_id:'MLB',tags:[]};
const lookup=async(url,options)=>{
 lookupCount++;assert.equal(url,'https://api.mercadolibre.com/users/me');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+account.token);
 return {ok:true,text:async()=>JSON.stringify(identity)};
};
for(const values of [{...env,STUDIO_PREMIUM_PROVIDER_READ_ENABLED:undefined},{...env,STUDIO_PREMIUM_PROVIDER_READ_ENABLED:'false'}])assert.deepEqual(await verifyPremiumPlatformAccount(envReader(values),{fetchImpl:lookup}),{kind:'disabled'});
for(const values of [{...env,STUDIO_PREMIUM_MP_SELLER_ID:undefined},{...env,STUDIO_PREMIUM_MP_SELLER_ID:'0123456'},{...env,MERCADOPAGO_ACCESS_TOKEN:undefined,ADS_MP_ACCESS_TOKEN:account.token},{...env,MERCADOPAGO_ACCESS_TOKEN:'TEST-invalid'}])assert.deepEqual(await verifyPremiumPlatformAccount(envReader(values),{fetchImpl:lookup}),{kind:'review'});
assert.equal(lookupCount,0);
const verified=await verifyPremiumPlatformAccount(envReader(env),{fetchImpl:lookup});
assert.equal(verified.kind,'verified');assert.equal(verified.account.verifiedPlatform,true);assert.equal(verified.account.sellerId,expected.sellerId);assert.equal(verified.account.token,account.token);assert.equal(JSON.stringify(verified).includes(account.token),false);
assert.equal(lookupCount,1);
assert.deepEqual(await readPremiumProviderEvidence({...arg,account:verified.account},deps),good);
for(const badIdentity of [{...identity,id:123456788},{...identity,id:9007199254740992},{...identity,site_id:'MLA'},{...identity,tags:['test_user']},{...identity,tags:undefined}]){
 assert.deepEqual(await verifyPremiumPlatformAccount(envReader(env),{fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify(badIdentity)})}),{kind:'review'});
}
for(const fetchImpl of [async()=>{throw Error('network');},async()=>({ok:false}),async()=>({ok:true,text:async()=>'<html>'}),async()=>({ok:true,text:async()=> 'x'.repeat(20001)})])assert.deepEqual(await verifyPremiumPlatformAccount(envReader(env),{fetchImpl}),{kind:'review'});
console.log('STUDIO_PREMIUM_PLATFORM_ACCOUNT_OK: explicit seller, fail closed, no fallback, Brazil and live identity, no token in serialized evidence');

import {requestPremiumPixCandidate as checkout} from '../supabase/functions/_shared/studio-premium-checkout-candidate-v1.mjs';
const fresh={...expected,createdAt:new Date(Date.now()-120000).toISOString()};
const checkoutContext={expected:fresh,receiptState:'absent',grantState:'absent',reversedCents:0};
const checkoutReq={checkoutEnabled:true,readEnabled:true,orderId:expected.id,ownerId:expected.ownerId};
let checkoutPosts=[],claimCalls=0,claimed=false;
const checkoutDeps={loadContext:async()=>checkoutContext,verifyAccount:async()=>({kind:'verified',account}),
 loadIdentity:async()=>({id:expected.ownerId,confirmed:true,anonymous:false,email:'fixture@example.org'}),
 provider:{fetchPayment:async(path,opt)=>{assert.equal(opt.method,'GET');assert.match(path,/\/search\?/);return {ok:true,body:{paging:{total:0,offset:0},results:[]}};},readJson:async r=>r.body},
 claim:async args=>{claimCalls++;assert.deepEqual(args,{p_order:expected.id,p_owner:expected.ownerId,p_seller:expected.sellerId});if(claimed)return 'existing';claimed=true;return 'acquired';},
 post:async(path,opt)=>{checkoutPosts.push({path,opt});throw Error('fixture ambiguous timeout');}};
assert.deepEqual(await checkout({...checkoutReq,checkoutEnabled:false},{}),{kind:'disabled'});
assert.deepEqual(await checkout(checkoutReq,{...checkoutDeps,loadContext:async()=>({...checkoutContext,expected:{...fresh,ownerId:expected.id}})}),{kind:'review'});
assert.deepEqual(await checkout(checkoutReq,{...checkoutDeps,loadIdentity:async()=>({id:expected.ownerId,confirmed:false})}),{kind:'review'});
assert.deepEqual(await checkout(checkoutReq,{...checkoutDeps,loadContext:async()=>({...checkoutContext,receiptState:'pending'})}),{kind:'recover'});
assert.deepEqual(await checkout(checkoutReq,{...checkoutDeps,verifyAccount:async()=>({kind:'review'})}),{kind:'review'});
assert.equal(claimCalls,0);
assert.deepEqual(await checkout(checkoutReq,{...checkoutDeps,provider:{...checkoutDeps.provider,fetchPayment:async()=>({ok:false})}}),{kind:'recover'});
assert.equal(claimCalls,0);
const both=await Promise.all([checkout(checkoutReq,checkoutDeps),checkout(checkoutReq,checkoutDeps)]);
assert.deepEqual(both,[{kind:'recover'},{kind:'recover'}]);assert.equal(checkoutPosts.length,1);
assert.equal(checkoutPosts[0].path,'/v1/payments');assert.equal(checkoutPosts[0].opt.method,'POST');
assert.equal(checkoutPosts[0].opt.idempotencyKey,'studio-premium-v1-'+expected.id);
assert.equal(checkoutPosts[0].opt.body.transaction_amount,19.9);assert.equal(checkoutPosts[0].opt.body.external_reference,expected.reference);
assert.equal(checkoutPosts[0].opt.body.date_of_expiration,new Date(Date.parse(fresh.createdAt)+86400000).toISOString());
assert.deepEqual(await checkout(checkoutReq,checkoutDeps),{kind:'recover'});assert.equal(checkoutPosts.length,1);
await assert.rejects(checkout(checkoutReq,{...checkoutDeps,claim:async()=>{throw Error('claim uncertain');}}),/claim uncertain/);
assert.equal(checkoutPosts.length,1);
console.log('STUDIO_PREMIUM_PIX_CHECKOUT_CANDIDATE_OK: gates, verified owner and seller, search before claim, one POST in concurrent fixture, uncertain claim/POST recover without duplicate');

import {recoverPremiumPixCandidate as recoverPix,validatePremiumPixCode} from '../supabase/functions/_shared/studio-premium-checkout-candidate-v1.mjs';
const tlv=(tag,v)=>tag+String(v.length).padStart(2,'0')+v;
const fixtureCode=(price='19.90',accountUrl='pix.example.invalid/fixture')=>{
 const fields='000201010212'+tlv('26',tlv('00','br.gov.bcb.pix')+tlv('25',accountUrl))+'520400005303986'+tlv('54',price)+'5802BR'+tlv('59','FIXTURE')+tlv('60','SAO GABRIEL')+'6304';
 let crc=0xffff;
 for(const byte of new TextEncoder().encode(fields)){crc^=byte<<8;for(let i=0;i<8;i++)crc=crc&0x8000?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
 return fields+crc.toString(16).toUpperCase().padStart(4,'0');
};
const code=fixtureCode(),expiry=new Date(Date.now()+3600000).toISOString();
assert.equal(validatePremiumPixCode(code,1990),true);
assert.equal(validatePremiumPixCode(code,1991),false);
assert.equal(validatePremiumPixCode(code.slice(0,-1)+(code.at(-1)==='0'?'1':'0'),1990),false);
assert.equal(validatePremiumPixCode(code+'X',1990),false);
const pending={...payment,status:'pending',status_detail:'pending_waiting_transfer',date_created:new Date(Date.now()-60000).toISOString(),date_approved:null,date_of_expiration:expiry,point_of_interaction:{transaction_data:{qr_code:code,qr_code_base64:'never returned'}}};
const recoverDeps={...checkoutDeps,provider:{fetchPayment:async(path,opts)=>{assert.equal(opts.method,'GET');return {ok:true,body:path.includes('/search?')?listing:pending};},readJson:async r=>r.body}};
const recovered=await recoverPix(checkoutReq,recoverDeps);
assert.deepEqual(recovered,{kind:'payable',copyPaste:code,expiresAt:expiry,grossCents:1990});
assert.equal(JSON.stringify(recovered).includes('private-fixture'),false);
assert.deepEqual(await recoverPix({...checkoutReq,readEnabled:false},{}),{kind:'disabled'});
assert.deepEqual(await recoverPix(checkoutReq,{...recoverDeps,loadIdentity:async()=>({id:expected.ownerId,confirmed:false,anonymous:false})}),{kind:'review'});
assert.deepEqual(await recoverPix(checkoutReq,{...recoverDeps,loadContext:async()=>({...checkoutContext,receiptState:'confirmed'})}),{kind:'not_payable'});
for(const [patch,kind] of [[{collector_id:123456788},'review'],[{date_of_expiration:null},'review'],[{date_of_expiration:new Date(Date.now()-1000).toISOString()},'expired'],[{status:'approved',status_detail:'accredited',date_approved:new Date(Date.now()-30000).toISOString()},'not_payable'],[{point_of_interaction:{transaction_data:{qr_code:fixtureCode('19.91')}}},'review']]){
 const provider={...recoverDeps.provider,fetchPayment:async(path,opts)=>{assert.equal(opts.method,'GET');return {ok:true,body:path.includes('/search?')?listing:{...pending,...patch}};}};
 assert.deepEqual(await recoverPix(checkoutReq,{...recoverDeps,provider}),{kind});
}
assert.equal(checkoutPosts.length,1);
console.log('STUDIO_PREMIUM_PIX_RECOVERY_CANDIDATE_OK: GET only, owner and seller, pending payable, bounded expiry, EMV integrity, no private provider payload');

import {createStudioPremiumCheckoutHandler} from '../supabase/functions/_shared/studio-premium-checkout-api-candidate-v1.mjs';
const user={id:expected.ownerId,is_anonymous:false,email_confirmed_at:new Date(Date.now()-1000).toISOString(),email:'verified-fixture@example.org'};
let apiAuth=0,apiQuota=0;
const apiOptions={enabled:true,readEnabled:true,checkoutEnabled:false,authenticate:async token=>{apiAuth++;return token==='fixture.jwt'?user:null;},quota:async owner=>{assert.equal(owner,user.id);apiQuota++;},adapters:{...recoverDeps,loadStatus:async args=>{assert.deepEqual(args,{p_order:expected.id,p_owner:expected.ownerId});return 'awaiting_payment';}}};
const api=createStudioPremiumCheckoutHandler(apiOptions);
const apiRequest=(body,headers={},method='POST')=>new Request('https://edge.example.invalid/checkout',{method,headers:{Origin:'https://tamao.com.br',Authorization:'Bearer fixture.jwt','Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const validBody={action:'recover',orderId:expected.id};
let response=await api(apiRequest(validBody,{Origin:'https://evil.example.invalid'}));assert.equal(response.status,403);assert.equal(apiAuth,0);
response=await api(apiRequest(validBody,{},'OPTIONS'));assert.equal(response.status,204);assert.equal(apiAuth,0);
response=await createStudioPremiumCheckoutHandler({...apiOptions,enabled:false})(apiRequest(validBody));assert.equal(response.status,503);assert.equal(apiAuth,0);
response=await api(apiRequest(validBody,{Authorization:'Bearer invalid'}));assert.equal(response.status,401);assert.equal(apiQuota,0);
for(const extraField of [{ownerId:expected.ownerId},{grossCents:1},{sellerId:'1234'},{checkoutEnabled:true},{paymentId:id}]){
 response=await api(apiRequest({...validBody,...extraField}));assert.equal(response.status,400);
}
response=await api(apiRequest(validBody));assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
assert.deepEqual(await response.json(),{source:'studio_premium_checkout_candidate_v1',state:'payable',pix:{copyPaste:code,expiresAt:expiry,grossCents:1990}});
response=await api(apiRequest({action:'request',orderId:expected.id}));assert.deepEqual(await response.json(),{source:'studio_premium_checkout_candidate_v1',state:'disabled'});
response=await createStudioPremiumCheckoutHandler({...apiOptions,authenticate:async()=>({...user,is_anonymous:true})})(apiRequest(validBody));assert.equal(response.status,401);
response=await createStudioPremiumCheckoutHandler({...apiOptions,adapters:{...apiOptions.adapters,loadContext:async()=>{throw Error('secret provider error');}}})(apiRequest(validBody));assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'UNAVAILABLE'});
assert.equal(checkoutPosts.length,1);
console.log('STUDIO_PREMIUM_AUTH_CHECKOUT_API_CANDIDATE_OK: trusted actor, strict request, no-store safe DTO, disabled issuance and sanitized errors');

for(const state of ['payment_confirmed','access_active','access_expired','held','reversed','review']){
 const statusApi=createStudioPremiumCheckoutHandler({...apiOptions,adapters:{loadStatus:async()=>state}});
 const r=await statusApi(apiRequest(validBody));assert.equal(r.status,200);assert.deepEqual(await r.json(),{source:'studio_premium_checkout_candidate_v1',state});
}
const foreignStatus=await createStudioPremiumCheckoutHandler({...apiOptions,adapters:{loadStatus:async()=>null}})(apiRequest(validBody));
assert.deepEqual(await foreignStatus.json(),{source:'studio_premium_checkout_candidate_v1',state:'review'});
console.log('STUDIO_PREMIUM_STATUS_DTO_OK: confirmed receipt distinct from active grant, no QR after held or reversed, owner-scoped status');

 // A status read is repeated after the provider GET: concurrent delivery,
 // suspension or reversal wins over a stale, previously payable QR.
 for(const state of ['payment_confirmed','access_active','held','reversed']){
  let reads=0;
  const raceApi=createStudioPremiumCheckoutHandler({...apiOptions,adapters:{...apiOptions.adapters,loadStatus:async()=>++reads===1?'awaiting_payment':state}});
  const r=await raceApi(apiRequest(validBody));assert.equal(r.status,200);assert.deepEqual(await r.json(),{source:'studio_premium_checkout_candidate_v1',state});assert.equal(reads,2);
 }
 let persisted='awaiting_payment',records=0,deliveries=0,remoteReads=0,remotePayment=null;
 const approved={...pending,status:'approved',status_detail:'accredited',date_approved:new Date(Date.now()-30000).toISOString()};
 remotePayment=approved;
 const liveAdapters={...apiOptions.adapters,
  loadStatus:async()=>persisted,
  loadContext:async()=>persisted==='awaiting_payment'?checkoutContext:{...checkoutContext,expected:{...fresh,providerPaymentId:String(approved.id)},receiptState:'confirmed',grantState:persisted==='access_active'?'active':'absent'},
  provider:{...recoverDeps.provider,fetchPayment:async(path,opts)=>{assert.equal(opts.method,'GET');remoteReads++;return {ok:true,body:path.includes('/search?')?listing:remotePayment};}},
  record:async args=>{assert.equal(args.p_order,expected.id);assert.equal(args.p_owner,expected.ownerId);assert.equal(args.p_status,'confirmed');records++;persisted='payment_confirmed';return records===1?'confirmed':'replayed';},
  deliver:async args=>{assert.deepEqual(args,{p_order:expected.id,p_owner:expected.ownerId});deliveries++;persisted='access_active';return 'delivered';}
 };
 let liveApi=createStudioPremiumCheckoutHandler({...apiOptions,adapters:liveAdapters,reconcileEnabled:true});
 let liveResult=await liveApi(apiRequest(validBody));assert.equal(liveResult.status,200);assert.deepEqual(await liveResult.json(),{source:'studio_premium_checkout_candidate_v1',state:'payment_confirmed'});assert.equal(records,1);assert.equal(deliveries,0);
 liveApi=createStudioPremiumCheckoutHandler({...apiOptions,adapters:liveAdapters,reconcileEnabled:true,deliveryEnabled:true});
 liveResult=await liveApi(apiRequest(validBody));assert.equal(liveResult.status,200);assert.deepEqual(await liveResult.json(),{source:'studio_premium_checkout_candidate_v1',state:'access_active'});assert.equal(records,2);assert.equal(deliveries,1);
 // A bound confirmation must not expose a QR or an active status when the
 // newly observed payment cannot be independently verified.
 remotePayment={...approved,collector_id:123456788};
 let holds=0;
 const reviewApi=createStudioPremiumCheckoutHandler({...apiOptions,reconcileEnabled:true,deliveryEnabled:true,adapters:{...liveAdapters,hold:async args=>{assert.equal(args.p_order,expected.id);assert.equal(args.p_owner,expected.ownerId);assert.equal(args.p_action,'hold');holds++;persisted='held';return 'applied';}}});
 liveResult=await reviewApi(apiRequest(validBody));assert.deepEqual(await liveResult.json(),{source:'studio_premium_checkout_candidate_v1',state:'held'});assert.equal(holds,1);assert.equal(records,2);assert.equal(deliveries,1);
 const readsBeforeTerminal=remoteReads;
 persisted='reversed';liveResult=await liveApi(apiRequest(validBody));assert.deepEqual(await liveResult.json(),{source:'studio_premium_checkout_candidate_v1',state:'reversed'});assert.equal(records,2);assert.equal(deliveries,1);
 persisted=null;liveResult=await liveApi(apiRequest(validBody));assert.deepEqual(await liveResult.json(),{source:'studio_premium_checkout_candidate_v1',state:'review'});assert.equal(records,2);assert.equal(deliveries,1);
 assert.equal(remoteReads,readsBeforeTerminal);
 console.log('STUDIO_PREMIUM_GATED_LIVE_RECOVERY_OK: stale QR suppression, confirmed receipt, explicit delivery gate, terminal reversal, foreign order denied');
