import assert from 'node:assert/strict';
import {createStudioSectorCommercialAdapter} from '../supabase/functions/_shared/studio-sector-commercial-adapter-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let calls=[],row=null,response={data:uuid(4),error:null};
const rpc=async(name,args)=>{calls.push({name,args});return name==='studio_sector_approved_offer_candidate_v1'?{data:row,error:null}:response;};
const off=createStudioSectorCommercialAdapter({rpc});
assert.equal(await off.loadApprovedOffer(STUDIO_SECTOR_DELIVERY_SPECS[0].productKey),null);
assert.equal(calls.length,0);
await assert.rejects(off.createIntent(uuid(1),{}),{code:'SECTOR_INTENT_DISABLED'});
const on=createStudioSectorCommercialAdapter({readEnabled:true,intentEnabled:true,rpc}),readOnly=createStudioSectorCommercialAdapter({readEnabled:true,rpc});
let checks=0;
for(const s of STUDIO_SECTOR_DELIVERY_SPECS){
 row=[{id:uuid(2),product_key:s.productKey,policy_version:'p1',terms_version:'t1',price_cents:190,duration_days:30}];const body={productKey:s.productKey,offerId:uuid(2),policyVersion:'p1',termsVersion:'t1',requestId:uuid(3),termsAccepted:true,grossCents:190,durationDays:30,approvalSha256:'a'.repeat(64)};
 const offer=await on.loadApprovedOffer(s.productKey);assert.equal(offer.productKey,s.productKey);assert.equal(offer.grossCents,190);
 if(s.kind==='campaign'){await assert.rejects(on.createIntent(uuid(1),body),{code:'SECTOR_INVALID_INTENT'});continue;}
 assert.deepEqual(await on.createIntent(uuid(1),body),{orderId:uuid(4)});
 assert.deepEqual(calls.at(-1),{name:'studio_sector_intent_with_terms_candidate_v1',args:{p_owner:uuid(1),p_key:uuid(3),p_offer:uuid(2),p_product:s.productKey,p_policy:'p1',p_terms:'t1',p_gross:190,p_days:30,p_sha:'a'.repeat(64)}});
 await assert.rejects(readOnly.createIntent(uuid(1),body),{code:'SECTOR_INTENT_DISABLED'});
 await assert.rejects(on.createIntent(uuid(1),{...body,grossCents:1}),{code:'SECTOR_OFFER_CHANGED'});
 await assert.rejects(on.createIntent(uuid(1),{...body,termsAccepted:false}),{code:'SECTOR_INVALID_INTENT'});
 await assert.rejects(on.createIntent(uuid(1),{...body,durationDays:31}),{code:'SECTOR_OFFER_CHANGED'});
 await assert.rejects(on.createIntent(uuid(1),{...body,approvalSha256:'invalid'}),{code:'SECTOR_INVALID_INTENT'});
 response={data:null,error:{code:'P0001',message:'SECTOR_OFFER_UNAVAILABLE'}};await assert.rejects(on.createIntent(uuid(1),body),{code:'SECTOR_OFFER_CHANGED'});response={data:uuid(4),error:null};
 await assert.rejects(on.createIntent(uuid(1),{...body,policyVersion:'p2'}),{code:'SECTOR_OFFER_CHANGED'});
 await assert.rejects(on.createIntent('invalid',body),{code:'SECTOR_INVALID_INTENT'});
 const good=row;row=[{...good[0],product_key:'studio_extra_projects'}];await assert.rejects(on.loadApprovedOffer(s.productKey),{code:'SECTOR_OFFER_INVALID'});
 row=[...good,...good];await assert.rejects(on.loadApprovedOffer(s.productKey),{code:'SECTOR_OFFER_UNAVAILABLE'});
 row=[];assert.equal(await on.loadApprovedOffer(s.productKey),null);
 await assert.rejects(on.createIntent(uuid(1),body),{code:'SECTOR_OFFER_CHANGED'});
 row=good;response={data:null,error:{code:'P0001',message:'SECTOR_ORDER_EXISTS'}};await assert.rejects(on.createIntent(uuid(1),body),{code:'SECTOR_ORDER_EXISTS'});response={data:uuid(4),error:null};checks+=15;
}
await assert.rejects(on.loadApprovedOffer('studio_suite_unknown'),{code:'SECTOR_PRODUCT_UNKNOWN'});
console.log('STUDIO_SECTOR_COMMERCIAL_ADAPTER_OK: '+checks+' synthetic checks, installed RPC contract, no PSP or production writes');
