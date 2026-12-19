import assert from 'node:assert/strict';
import {STUDIO_SECTOR_PRICE_PROPOSALS,reviewStudioSectorPrices} from '../scripts/studio-sector-price-review-candidate-v1.mjs';
const p=STUDIO_SECTOR_PRICE_PROPOSALS;assert.equal(p.length,100);assert.equal(new Set(p.map(x=>x.productKey)).size,100);assert.equal(p.filter(x=>x.kind==='planner'&&x.grossCents===290).length,50);assert.equal(p.filter(x=>x.kind==='suite'&&x.grossCents===590).length,50);assert.ok(p.every(x=>!x.approved));
const base=reviewStudioSectorPrices();assert.equal(base.counts.missing_inputs,100);assert.ok(base.rows.every(r=>r.economics===null&&!r.activationAuthorized));
const a={providerFeeBps:99,providerFixedCents:0,taxReserveBps:600,refundReserveBps:500,inviterBps:200,minContributionCents:50,reference:'synthetic-fixture'};
const costs=p.map(x=>({productKey:x.productKey,variableCostCents:20,evidenceReference:'fixture-cost'}));
const r=reviewStudioSectorPrices({assumptions:a,productCosts:costs});assert.equal(r.counts.estimate_pass,100);assert.ok(!r.priceApproved&&!r.activationAuthorized&&!r.providerSettlementVerified);
for(const x of r.rows){const e=x.economics;assert.equal(e.settlementDifferenceCents,x.grossCents===290?3:6);assert.equal(e.poolMicrocents,e.realizedNetCents*100000);assert.equal(e.contributionMicrocents,(e.realizedNetCents-e.directCents-e.reserveCents)*1000000-e.poolMicrocents);assert.equal(x.approved,false);}
assert.equal(reviewStudioSectorPrices({assumptions:a,productCosts:costs.slice(0,1)}).counts.missing_inputs,99);
assert.equal(reviewStudioSectorPrices({assumptions:{...a,providerFixedCents:999},productCosts:costs}).counts.insufficient_gross,100);
assert.equal(reviewStudioSectorPrices({assumptions:a,productCosts:costs.map(x=>({...x,variableCostCents:1000}))}).counts.estimate_fail,100);
assert.throws(()=>reviewStudioSectorPrices({assumptions:{...a,inviterBps:501},productCosts:costs}));
assert.throws(()=>reviewStudioSectorPrices({assumptions:{...a,providerFeeBps:NaN},productCosts:costs}));
assert.throws(()=>reviewStudioSectorPrices({assumptions:a,productCosts:[costs[0],costs[0]]}));
assert.throws(()=>reviewStudioSectorPrices({assumptions:a,productCosts:[{...costs[0],productKey:'studio_campaign_restaurante'}]}));
assert.throws(()=>reviewStudioSectorPrices({assumptions:a,productCosts:[{...costs[0],variableCostCents:-1}]}));
console.log('STUDIO_SECTOR_PRICE_REVIEW_OK: 100 proposals, conservative cent rounding, missing costs block assessment, no approval or actual settlement');
