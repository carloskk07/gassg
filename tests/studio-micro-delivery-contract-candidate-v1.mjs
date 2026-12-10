import assert from 'node:assert/strict';
import {MICRO_DELIVERY_SPECS,assessMicroDeliveryCandidate as assess} from '../supabase/functions/_shared/studio-micro-delivery-contract-candidate-v1.mjs';
import {MICRO_PREMIUM_CANDIDATES} from '../scripts/studio-micro-premium-catalog-candidate-v1.mjs';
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
assert.equal(assess().state,'disabled');
assert.equal(MICRO_DELIVERY_SPECS.length,7);
assert.ok(Object.isFrozen(MICRO_DELIVERY_SPECS));
const keys=new Set(MICRO_PREMIUM_CANDIDATES.map(x=>x.key));
assert.equal(new Set(MICRO_DELIVERY_SPECS.map(x=>x.productKey)).size,7);
let checks=0;
for(const s of MICRO_DELIVERY_SPECS){
 assert.ok(keys.has(s.productKey));assert.ok(Object.isFrozen(s));
 const f=fixture(s);
 assert.deepEqual(assess(f),{state:'reservation_candidate',reservationCandidate:true});
 const mutations=[
 ['controls',{deliveryEnabled:false},'disabled'],['controls',{evidenceAudited:false},'disabled'],
 ['actor',{anonymous:true},'unauthenticated'],['actor',{verified:false},'unauthenticated'],
 ['actor',{id:id(9)},'unavailable'],['order',{productKey:'studio_extra_projects'},'unavailable'],
 ['order',{termsAccepted:false},'unavailable'],['order',{grossCents:0},'unavailable'],
 ['order',{currency:'USD'},'unavailable'],['order',{resourceVersion:'v2'},'unavailable'],
 ['approval',{approved:false},'unavailable'],['approval',{revoked:true},'unavailable'],
 ['approval',{priceCents:1},'unavailable'],['approval',{resource:'other'},'unavailable'],
 ['approval',{units:s.maxUnits+1},'unavailable'],['approval',{termsVersion:'other'},'unavailable'],
 ['receipt',{ownerId:id(9)},'review_required'],['receipt',{grossCents:289},'review_required'],
 ['receipt',{centralReceiverVerified:false},'review_required'],['receipt',{fundsOwner:'partner'},'review_required'],
 ['receipt',{providerVerified:false},'review_required'],['receipt',{disputed:true},'hold'],
 ['receipt',{reversedCents:1},'hold'],['receipt',{reversedCents:290},'reversed'],
 ['receipt',{status:'charged_back'},'reversed'],['receipt',{status:'pending'},'awaiting_payment'],
 ['grant',{providerPaymentId:'other'},'review_required'],['grant',{resource:'other'},'review_required'],
 ['grant',{ownerId:id(9)},'review_required'],['grant',{revoked:true},'review_required'],
 ['grant',{units:s.maxUnits+1},'review_required'],['grant',{reserved:s.maxUnits+1},'review_required'],
 ['grant',{consumed:s.maxUnits},'insufficient_units'],['grant',{reserved:s.maxUnits},'insufficient_units'],
 ['grant',{expiresAt:at},'expired'],['request',{units:0},'invalid_request'],
 ['request',{units:s.maxUnits+1},'invalid_request'],['request',{resource:'other'},'invalid_request'],
 ['request',{version:'v2'},'invalid_request'],['request',{ownerId:id(2)},'invalid_request']
 ];
 for(const [section,patch,state] of mutations){
  const actual=assess({...f,[section]:{...f[section],...patch}});
  assert.deepEqual(actual,{state,reservationCandidate:false},section+' '+JSON.stringify(patch));checks++;
 }
 assert.equal(assess({...f,approval:null}).state,'unavailable');
 assert.equal(assess({...f,receipt:null}).state,'awaiting_payment');
 assert.equal(assess({...f,grant:null}).state,'awaiting_grant');
 assert.equal(assess({...f,at:'2026-02-30T00:00:00.000Z'}).state,'unauthenticated');
 assert.equal(assess({...f,request:{...f.request,units:s.maxUnits}}).reservationCandidate,true);
 checks+=6;
}
console.log('STUDIO_MICRO_DELIVERY_CONTRACT_OK: '+checks+' resource/evidence checks; no actual grant or reservation');
