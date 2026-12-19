import assert from 'node:assert/strict';
import {createStudioPremiumAdminHandler} from '../supabase/functions/_shared/studio-premium-admin-api-candidate-v1.mjs';
import {verifyPremiumPlatformAccount} from '../supabase/functions/_shared/studio-premium-platform-account-candidate-v1.mjs';
const id='11111111-1111-4111-8111-111111111111';
const zero=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,0]));
const summary={source:'studio_premium_admin_candidate_v1',readOnly:true,moneyMoved:false,notBankBalance:true,periodBasis:'order_created_at',currency:'BRL',microcentsPerCent:1000000,from:new Date(Date.now()-86400000).toISOString(),to:new Date().toISOString(),controls:Object.fromEntries('checkout delivery net realization pool redemption directCommission'.split(' ').map(k=>[k,false])),orders:zero('orders orderedGrossCents confirmedOrders confirmedGrossCents historicalVerifiedNetCents historicalRealizedNetCents currentlyRealizedNetCents blockedRealizedNetCents reversedGrossCents awaitingRelease awaitingDelivery awaitingCompletion awaitingRecheck reviewOrBlocked'),pool:zero('sources historicalMicrocents pendingMicrocents unallocatedMicrocents reversedMicrocents redeemableMicrocents availableCents'),direct:{...zero('awards historicalCents pendingCents reversedCents availableCents'),policy:{configured:false,accrualEnabled:false,inviterBps:null,maturityDays:7,termsApproved:false}}};
const token='APP_USR-fixture-not-a-real-credential',seller='123456789';
let calls=0,authz=0,allowed=true,identity={id:seller,site_id:'MLB',tags:[]},providerRead=true;
const env=k=>({STUDIO_PREMIUM_PROVIDER_READ_ENABLED:providerRead?'true':'false',STUDIO_PREMIUM_MP_SELLER_ID:seller,MERCADOPAGO_ACCESS_TOKEN:token}[k]);
const verifyAccount=()=>verifyPremiumPlatformAccount(env,{fetchImpl:async(url,init)=>{
 calls++;assert.equal(url,'https://api.mercadolibre.com/users/me');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer '+token);return {ok:true,text:async()=>JSON.stringify(identity)};
}});
const deps={enabled:true,authenticate:async t=>t==='fixture'?{id,is_anonymous:false,email_confirmed_at:'2020-01-01T00:00:00Z'}:null,quota:async()=>{},loadSummary:async args=>{authz++;assert.deepEqual(args,{p_actor:id,p_days:1});if(!allowed)throw {code:'42501'};return summary;},verifyAccount};
const request=(body={days:1,action:'provider-readiness'},auth='fixture',origin='https://admin.tamao.com.br')=>new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+auth,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const closed=createStudioPremiumAdminHandler(deps);
assert.equal((await (await closed(request())).json()).state,'disabled');assert.equal(calls,0);
const handler=createStudioPremiumAdminHandler({...deps,providerDiagnosticEnabled:true});
assert.equal((await handler(request(undefined,'invalid'))).status,401);
assert.equal((await handler(request(undefined,'fixture','https://evil.invalid'))).status,403);
assert.equal((await handler(request({days:1,action:'provider-readiness',sellerId:seller}))).status,400);
allowed=false;assert.equal((await handler(request())).status,403);assert.equal(calls,0);allowed=true;
assert.deepEqual(await (await handler(request({days:1}))).json(),summary);assert.equal(calls,0);
providerRead=false;assert.equal((await (await handler(request())).json()).state,'disabled');assert.equal(calls,0);providerRead=true;
const response=await handler(request());const result=await response.json();assert.deepEqual(result,{source:'studio_premium_provider_readiness_v1',state:'verified',readOnly:true,moneyMoved:false});assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(calls,1);assert.ok(!JSON.stringify(result).includes(seller));assert.ok(!JSON.stringify(result).includes(token));
for(const bad of [{id:'987654321',site_id:'MLB',tags:[]},{id:seller,site_id:'MLA',tags:[]},{id:seller,site_id:'MLB',tags:['test_user']}]){identity=bad;assert.equal((await (await handler(request())).json()).state,'review');}
const failed=createStudioPremiumAdminHandler({...deps,providerDiagnosticEnabled:true,verifyAccount:async()=>{throw Error(token);}});
assert.equal((await (await failed(request())).json()).state,'review');assert.ok(authz>0);
console.log('STUDIO_PREMIUM_ADMIN_PROVIDER_READINESS_OK: finance authorization before provider GET, closed gates, no secrets, seller mismatch and legacy summary');


const {verifyMercadoPagoBrazilianSeller}=await import('../supabase/functions/_shared/mercadopago.js');
let sharedCalls=0;
const valid={id:seller,site_id:'MLB',tags:[]};
const checkShared=(overrides={},body=valid)=>verifyMercadoPagoBrazilianSeller({
 expectedSellerId:seller,accessToken:token,
 fetchImpl:async(url,init)=>{sharedCalls++;assert.equal(url,'https://api.mercadolibre.com/users/me');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');return {ok:true,text:async()=>JSON.stringify(body)};},
 ...overrides
});
for(const overrides of [{expectedSellerId:undefined},{expectedSellerId:'012345678'},{expectedSellerId:123456789},{accessToken:'TEST-fixture-not-a-real-credential'},{accessToken:token+'\u0000'}]){
 const before=sharedCalls;assert.deepEqual(await checkShared(overrides),{kind:'review'});assert.equal(sharedCalls,before);
}
for(const body of [null,[],{...valid,id:'987654321'},{...valid,id:9007199254740992},{...valid,site_id:'MLA'},{...valid,tags:['test_user']},{...valid,tags:[null]},{...valid,tags:null}]){
 assert.deepEqual(await checkShared({},body),{kind:'review'});
}
for(const fetchImpl of [async()=>{throw Error(token);},async()=>({ok:false}),async()=>({ok:true,text:async()=>'{broken'}),async()=>({ok:true,text:async()=>'x'.repeat(20001)})]){
 assert.deepEqual(await checkShared({fetchImpl}),{kind:'review'});
}
const proof=await checkShared();assert.equal(proof.kind,'verified');assert.equal(proof.account.token,token);assert.ok(!JSON.stringify(proof).includes(token));assert.ok(Object.isFrozen(proof.account));assert.ok(Object.isFrozen(proof));
console.log('SHARED_MP_SELLER_VERIFICATION_OK: independent pin, production credentials, strict identity, no POST or token serialization');
