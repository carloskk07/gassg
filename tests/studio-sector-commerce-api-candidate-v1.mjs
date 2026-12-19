import assert from 'node:assert/strict';
import {createStudioSectorCommerceHandler} from '../supabase/functions/_shared/studio-sector-commerce-api-candidate-v1.mjs';
const owner='22222222-2222-4222-8222-222222222222',order='11111111-1111-4111-8111-111111111111',key='studio_suite_restaurante';
let reads=0,issues=0,ready=false;
const options={enabled:true,authenticate:async()=>({id:owner,is_anonymous:false,email:'fixture@example.invalid',email_confirmed_at:'2020-01-01T00:00:00Z'}),quota:async()=>{},ready:async()=>ready,catalog:{loadApprovedPresentation:async()=>({offer:{productKey:key},terms:{version:'t1',text:'fixture',sha256:'a'.repeat(64)}}),createIntent:async()=>{issues++;return {orderId:order};}},loadOrder:async()=>{reads++;return {id:order,ownerId:owner,productKey:key};}};
const invoke=async(handler,body,headers={})=>{const r=await handler(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json',Origin:'https://tamao.com.br',...headers},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};};
const h=createStudioSectorCommerceHandler(options);
assert.equal((await invoke(createStudioSectorCommerceHandler(),{action:'catalog',productKey:key})).status,503);
assert.equal((await invoke(h,{action:'catalog',productKey:key},{Origin:'https://evil.invalid'})).status,403);
assert.equal((await invoke(h,{action:'catalog',productKey:'studio_campaign_restaurante'})).status,400);
assert.equal((await invoke(h,{action:'catalog',productKey:key})).body.offer,null);
assert.equal((await invoke(h,{action:'request',orderId:order})).body.state,'disabled');
assert.equal((await invoke(h,{action:'request',orderId:order,price:1})).status,400);
assert.equal(reads,1);assert.equal(issues,0);
const intent={action:'intent',productKey:key,offerId:order,policyVersion:'p1',termsVersion:'t1',requestId:order,termsAccepted:true,grossCents:590,durationDays:30,approvalSha256:'a'.repeat(64)};
assert.equal((await invoke(h,intent)).status,503);
ready=true;assert.equal((await invoke(h,{action:'catalog',productKey:key})).body.intentAvailable,true);
assert.equal((await invoke(h,{...intent,approvalSha256:'bad'})).status,400);
const {approvalSha256,...legacyIntent}=intent;assert.equal((await invoke(h,legacyIntent)).status,400);
assert.equal((await invoke(h,intent)).body.orderId,order);assert.equal(issues,1);
const foreign=createStudioSectorCommerceHandler({...options,loadOrder:async()=>({id:order,ownerId:order,productKey:key})});
assert.equal((await invoke(foreign,{action:'request',orderId:order})).body.state,'review');
console.log('STUDIO_SECTOR_COMMERCE_BOUNDARY_OK: closed default, owner-derived scope, exact actions, campaign exclusion, readiness; synthetic only');

const unavailableDelivery=createStudioSectorCommerceHandler({...options,fulfillment:{available:async()=>false}});
assert.equal((await invoke(unavailableDelivery,{action:'deliver',orderId:order,consent:true,input:{}})).status,503);
assert.equal((await invoke(unavailableDelivery,{action:'deliver',orderId:order,consent:false,input:{}})).status,400);
assert.equal((await invoke(unavailableDelivery,{action:'download',orderId:order})).status,503);

 // Verify the server independently rejects a direct request, even with sales readiness true.
 // A historical order may still access its terms and fulfillment/recovery branch.
const {STUDIO_SUSPENDED_SLUGS,studioProductOnQualityHold}=await import('../supabase/functions/_shared/studio-quality-hold-v1.mjs');
assert.equal(STUDIO_SUSPENDED_SLUGS.length,11);
let heldSideEffects=0,heldReadiness=0,termsReads=0,fulfillmentChecks=0;
const historicalText='Historical accepted terms';
const historicalDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(historicalText))),n=>n.toString(16).padStart(2,'0')).join('');
for(const slug of STUDIO_SUSPENDED_SLUGS){
 const heldKey='studio_micro_'+slug.replaceAll('-','_');
 assert.equal(studioProductOnQualityHold(heldKey),true);
 const heldHandler=createStudioSectorCommerceHandler({...options,
  ready:async()=>{heldReadiness++;return true;},
  catalog:{loadApprovedPresentation:async()=>{heldSideEffects++;throw Error('unexpected offer');},createIntent:async()=>{heldSideEffects++;throw Error('unexpected intent');}},
  verifyAccount:async()=>{heldSideEffects++;throw Error('unexpected payment');},
  loadOrder:async()=>({id:order,ownerId:owner,productKey:heldKey}),
  rpc:async(name)=>{assert.equal(name,'studio_sector_order_terms_v1');termsReads++;return {data:[{order_id:order,product_key:heldKey,terms_body:historicalText,registered_at:'2026-12-01T00:00:00Z',price_cents:190,duration_days:30,approval_sha256:historicalDigest}]};},
  loadHistory:async()=>[],
  fulfillment:{available:async()=>{fulfillmentChecks++;return false;}}
 });
 const listing=await invoke(heldHandler,{action:'catalog',productKey:heldKey});
 assert.equal(listing.status,200);assert.equal(listing.body.offer,null);assert.equal(listing.body.intentAvailable,false);
 assert.equal((await invoke(heldHandler,{...intent,productKey:heldKey})).status,503);
 assert.equal((await invoke(heldHandler,{action:'request',orderId:order})).body.state,'disabled');
 assert.equal((await invoke(heldHandler,{action:'order-terms',orderId:order})).body.text,historicalText);
 assert.equal((await invoke(heldHandler,{action:'history',cursor:null})).status,200);
 assert.equal((await invoke(heldHandler,{action:'download',orderId:order})).status,503);
}
assert.equal(heldSideEffects,0);assert.equal(heldReadiness,0);
assert.equal(termsReads,11);assert.equal(fulfillmentChecks,11);
assert.equal(studioProductOnQualityHold(key),false);
console.log('STUDIO_QUALITY_HOLD_BOUNDARY_OK: 11 direct sale blocks; historical terms, history and fulfillment entry preserved');
