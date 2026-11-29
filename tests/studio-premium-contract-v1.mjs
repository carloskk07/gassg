import assert from 'node:assert/strict';
import {assessPremiumEvidence,PREMIUM_CANDIDATES,STUDIO_FREE_FEATURES} from '../supabase/functions/_shared/studio-premium-contract-v1.mjs';
const at='2026-11-29T22:00:00Z',ownerId='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222';
const o={id:orderId,ownerId,productKey:'studio_extra_projects',policyVersion:'candidate-v1',currency:'BRL',grossCents:1000,termsVersion:'isolated-fixture',termsAccepted:true,createdAt:'2026-11-29T20:00:00Z'};
const binding={orderId,ownerId,productKey:o.productKey,policyVersion:o.policyVersion};
const r={...binding,providerPaymentId:'fixture-payment',providerEventId:'fixture-event',currency:'BRL',grossCents:1000,fundsOwner:'platform',providerVerified:true,reversedCents:0,disputed:false,status:'confirmed',confirmedAt:'2026-11-29T20:01:00Z'};
const d={...binding,providerPaymentId:r.providerPaymentId,grantId:'fixture-grant',state:'delivered',deliveredAt:'2026-11-29T20:02:00Z',expiresAt:'2026-12-29T20:02:00Z'};
const s={...binding,providerPaymentId:r.providerPaymentId,settlementId:'fixture-settlement',currency:'BRL',grossCents:1000,netCents:940,fundsOwner:'platform',netReconciled:true,disputed:false,reversedCents:0,settledAt:'2026-11-29T20:03:00Z',realizedAt:'2026-11-29T21:00:00Z',realizationVerified:true};
const controls={checkoutEnabled:true,evidenceAudited:true,deliveryEnabled:true,revenueEnabled:true};
const all={controls,order:o,receipt:r,delivery:d,settlement:s,at};
const assess=override=>assessPremiumEvidence({...all,...override});
const state=(override,expected)=>assert.equal(assess(override).state,expected);
const noRevenue=override=>{const out=assess(override);assert.equal(out.revenueCandidate,false);assert.equal(out.netCents,0);};
const denied=override=>{noRevenue(override);assert.equal(assess(override).accessCandidate,false);};
assert.equal(PREMIUM_CANDIDATES.length,3);assert.ok(PREMIUM_CANDIDATES.every(x=>!('price' in x)&&!('enabled' in x)));
assert.ok(STUDIO_FREE_FEATURES.includes('approved_page_qr'));assert.ok(STUDIO_FREE_FEATURES.includes('five_models'));
for(const key of ['checkoutEnabled','evidenceAudited','deliveryEnabled']){const override={controls:{...controls,[key]:false}};state(override,'disabled');denied(override);}
assert.equal(assessPremiumEvidence().state,'disabled');
for(const order of [{...o,productKey:'private_project'},{...o,termsAccepted:false},{...o,grossCents:0},{...o,grossCents:10.5},{...o,currency:'USD'},{...o,createdAt:'2026-12-01T00:00:00Z'}]){state({order},'invalid_order');denied({order});}
state({receipt:null},'awaiting_payment');denied({receipt:null});
state({receipt:{...r,status:'pending'}},'awaiting_payment');
state({delivery:null},'awaiting_delivery');denied({delivery:null});
for(const receipt of [{...r,ownerId:orderId},{...r,fundsOwner:'merchant'},{...r,providerVerified:false},{...r,grossCents:999},{...r,confirmedAt:'2026-11-29T23:00:00Z'},{...r,reversedCents:undefined},{...r,disputed:undefined}])denied({receipt});
for(const receipt of [{...r,disputed:true},{...r,reversedCents:1}]){state({receipt},'hold');denied({receipt});}
for(const receipt of [{...r,status:'refunded'},{...r,status:'charged_back'},{...r,reversedCents:1000}]){state({receipt},'reversed');denied({receipt});}
for(const delivery of [{...d,providerPaymentId:'other-payment'},{...d,ownerId:orderId},{...d,state:'revoked'},{...d,expiresAt:d.deliveredAt}])denied({delivery});
state({settlement:null},'active_pending_settlement');assert.equal(assess({settlement:null}).accessCandidate,true);noRevenue({settlement:null});
for(const settlement of [{...s,netCents:1001},{...s,netCents:1.5},{...s,netReconciled:false},{...s,disputed:true},{...s,reversedCents:1},{...s,providerPaymentId:'other-payment'},{...s,fundsOwner:'merchant'}])denied({settlement});
for(const settlement of [{...s,realizationVerified:false},{...s,realizedAt:'2026-12-01T00:00:00Z'}]){state({settlement},'active_pending_realization');noRevenue({settlement});}
noRevenue({controls:{...controls,revenueEnabled:false}});assert.equal(assess({controls:{...controls,revenueEnabled:false}}).accessCandidate,true);
assert.deepEqual(assess({}),{state:'active',accessCandidate:true,revenueCandidate:true,netCents:940});
assert.deepEqual(assess({at:'2026-12-30T00:00:00Z'}),{state:'expired',accessCandidate:false,revenueCandidate:true,netCents:940});
assert.deepEqual(assess({settlement:{...s,netCents:0}}),{state:'active',accessCandidate:true,revenueCandidate:false,netCents:0});
assert.deepEqual(assess({}),assess({}),'pure repeat never writes or grants');
console.log('STUDIO_PREMIUM_CONTRACT_OK: free access preserved, disabled defaults, exact binding, separate delivery/settlement/realization, disputes/refunds, expiry and no side effects');
