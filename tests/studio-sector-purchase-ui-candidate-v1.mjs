import assert from 'node:assert/strict';
import {createStudioPremiumCatalogClient} from '../scripts/studio-premium-catalog-client-v1.mjs';
import {createPremiumCheckoutClient} from '../scripts/studio-premium-checkout-client-candidate.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const id='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',request='33333333-3333-4333-8333-333333333333';
let a={id:owner,verified:true,sessionKey:'session1'},n=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS.filter(x=>x.kind!=='campaign')){
 const key=spec.productKey,offer={id,productKey:key,policyVersion:'p1',termsVersion:'t1',grossCents:290,durationDays:30,currency:'BRL'};
 let calls=[];
 const c=createStudioPremiumCatalogClient({enabled:true,sectorCommerce:true,productKey:key,currentAccount:()=>a,requestId:()=>request,invoke:async b=>{calls.push(b);return b.action==='catalog'?{source:'studio_sector_commerce_v1',productKey:key,offer,terms:{version:'t1',text:'fixture',sha256:'a'.repeat(64)},intentAvailable:true}:{source:'studio_sector_commerce_v1',state:'intent_created',orderId:id};}});
 await c.load();assert.deepEqual(calls[0],{action:'catalog',productKey:key});
 await assert.rejects(c.begin({displayedOffer:offer,termsAccepted:false}),{code:'CONFIRM_REQUIRED'});
 await assert.rejects(c.begin({displayedOffer:{...offer,grossCents:1},termsAccepted:true}),{code:'OFFER_CHANGED'});
 await assert.rejects(c.begin({displayedOffer:offer,termsAccepted:true}),{code:'CONFIRM_REQUIRED'});
 await c.begin({displayedOffer:offer,termsAccepted:true,approvalSha256:'a'.repeat(64)});assert.equal(c.getState().orderId,id);assert.deepEqual(calls[1],{action:'intent',productKey:key,grossCents:290,durationDays:30,approvalSha256:'a'.repeat(64),offerId:id,policyVersion:'p1',termsVersion:'t1',requestId:request,termsAccepted:true});
 a={...a,sessionKey:a.sessionKey+'x'};assert.equal(c.getState().orderId,null);c.dispose();
 const p=createPremiumCheckoutClient({enabled:true,currentAccount:()=>a,orderId:id,sectorCommerce:true,expectedGrossCents:290,invoke:async()=>({source:'studio_sector_commerce_v1',state:'payable',pix:{copyPaste:'000201'+ 'A'.repeat(30)+'6304FFFF',grossCents:1,expiresAt:new Date(Date.now()+60000).toISOString()}})});
 await assert.rejects(p.recover(),{code:'UNAVAILABLE'});assert.equal(p.getState().pix,null);p.dispose();
 n++;
}
assert.equal(n,100);console.log('STUDIO_SECTOR_PURCHASE_UI_CONTRACT_OK: 100 exact offer and amount bindings, consent and session reset');
