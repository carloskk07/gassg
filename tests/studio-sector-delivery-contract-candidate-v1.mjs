import assert from 'node:assert/strict';
import {STUDIO_SECTOR_DELIVERY_SPECS,studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {MICRO_DELIVERY_SPECS,STUDIO_ALL_DELIVERY_SPECS,assessMicroDeliveryCandidate as assess} from '../supabase/functions/_shared/studio-micro-delivery-contract-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from '../scripts/studio-specialized-kits-candidate-v1.mjs';
import {STUDIO_CAMPAIGN_PROFILES} from '../scripts/studio-campaign-factory-candidate-v1.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at='2026-12-10T18:00:00.000Z',created='2026-12-10T17:00:00.000Z',confirmed='2026-12-10T17:01:00.000Z',issued='2026-12-10T17:02:00.000Z',expires='2026-12-11T17:02:00.000Z';
function fixture(s){
 const o={id:id(1),ownerId:id(2),offerId:id(3),productKey:s.productKey,policyVersion:'p1',termsVersion:'t1',resourceVersion:s.version,termsAccepted:true,currency:'BRL',grossCents:290,createdAt:created};
 const binding={orderId:o.id,ownerId:o.ownerId,offerId:o.offerId,productKey:o.productKey,policyVersion:o.policyVersion,resourceVersion:o.resourceVersion};
 return {at,controls:{deliveryEnabled:true,evidenceAudited:true},actor:{id:o.ownerId,verified:true,anonymous:false},order:o,
 approval:{approved:true,offerId:o.offerId,productKey:o.productKey,policyVersion:o.policyVersion,termsVersion:o.termsVersion,resourceVersion:s.version,currency:'BRL',priceCents:290,resource:s.resource,unit:s.unit,units:s.maxUnits,approvedAt:'2026-12-10T16:00:00.000Z',revoked:false},
 receipt:{...binding,providerPaymentId:'fixture-payment',providerVerified:true,fundsOwner:'platform',centralReceiverVerified:true,currency:'BRL',grossCents:290,reversedCents:0,disputed:false,status:'confirmed',confirmedAt:confirmed},
 grant:{...binding,id:id(4),providerPaymentId:'fixture-payment',resource:s.resource,unit:s.unit,units:s.maxUnits,consumed:0,reserved:0,revoked:false,issuedAt:issued,expiresAt:expires},
 request:{requestId:id(5),resource:s.resource,version:s.version,units:1}};
}

assert.equal(STUDIO_SECTOR_DELIVERY_SPECS.length,150);assert.equal(STUDIO_ALL_DELIVERY_SPECS.length,157);assert.equal(MICRO_DELIVERY_SPECS.length,7);assert.equal(new Set(STUDIO_ALL_DELIVERY_SPECS.map(s=>s.productKey)).size,157);assert.equal(new Set(STUDIO_ALL_DELIVERY_SPECS.map(s=>s.resource)).size,157);
const expected=STUDIO_SPECIALIZED_KITS.map(p=>p.id).sort();assert.deepEqual(STUDIO_CAMPAIGN_PROFILES.map(p=>p.id).sort(),expected);
for(const kind of ['suite','planner','campaign'])assert.deepEqual(STUDIO_SECTOR_DELIVERY_SPECS.filter(s=>s.kind===kind).map(s=>s.sector).sort(),expected);
let checks=0;
for(const s of STUDIO_SECTOR_DELIVERY_SPECS){
 assert.equal(studioSectorDeliverySpec(s.productKey),s);assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.deliverables));assert.equal(s.maxUnits,1);assert.equal(s.unit,'package');
 const f=fixture(s);assert.equal(assess(f).state,'reservation_candidate');checks++;
 const other=STUDIO_SECTOR_DELIVERY_SPECS.find(x=>x.sector===s.sector&&x.kind!==s.kind);const wrong=STUDIO_SECTOR_DELIVERY_SPECS.find(x=>x.kind===s.kind&&x.sector!==s.sector);
 for(const [patch,state] of [
 [{request:{...f.request,resource:other.resource}},'invalid_request'],
 [{request:{...f.request,resource:wrong.resource}},'invalid_request'],
 [{request:{...f.request,units:2}},'invalid_request'],
 [{approval:{...f.approval,productKey:other.productKey}},'unavailable'],
 [{approval:{...f.approval,units:2}},'unavailable'],
 [{receipt:{...f.receipt,productKey:wrong.productKey}},'review_required'],
 [{receipt:{...f.receipt,centralReceiverVerified:false}},'review_required'],
 [{receipt:{...f.receipt,providerVerified:false}},'review_required'],
 [{receipt:{...f.receipt,grossCents:289}},'review_required'],
 [{receipt:{...f.receipt,status:'pending'}},'awaiting_payment'],
 [{receipt:{...f.receipt,reversedCents:1}},'hold'],
 [{receipt:{...f.receipt,disputed:true}},'hold'],
 [{receipt:{...f.receipt,reversedCents:290}},'reversed'],
 [{grant:{...f.grant,productKey:other.productKey}},'review_required'],
 [{grant:{...f.grant,consumed:1}},'insufficient_units'],
 [{grant:{...f.grant,reserved:1}},'insufficient_units'],
 [{grant:{...f.grant,expiresAt:at}},'expired'],
 [{actor:{...f.actor,id:id(9)}},'unavailable'],
 [{controls:{...f.controls,deliveryEnabled:false}},'disabled']
 ]){assert.deepEqual(assess({...f,...patch}),{state,reservationCandidate:false},s.productKey+' '+state);checks++;}
}
assert.equal(studioSectorDeliverySpec('studio_suite_unknown'),null);
console.log('STUDIO_SECTOR_DELIVERY_CONTRACT_OK: '+checks+' exact product and evidence checks; no transaction or entitlement');