import assert from 'node:assert/strict';
import {prepareStudioPurchaseSnapshot} from '../scripts/studio-sector-purchase-snapshot-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const brand={name:'Empresa',initials:'EM',tagline:'',contact:'',primary:'#124a37',accent:'#e9b65a'};
const common={brand,quote:{reference:'ORC-1',customer:'Cliente',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:0}]},sales:{unitCostCents:5000,scenarios:[{id:'s',label:'Venda',listCents:10000,discountBps:0,feeBps:500,fixedFeeCents:0}]},style:'editorial'};
let count=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS.filter(s=>s.kind!=='campaign')){
 const planning={id:spec.sector,rows:[{label:'Operação',values:[2,3,2]}]},input=structuredClone(spec.kind==='suite'?{...common,planning}:{...planning,brand});
 const snap=await prepareStudioPurchaseSnapshot(spec.kind,input);
 assert.equal(snap.productKey,spec.productKey);assert.equal(snap.files,spec.kind==='suite'?5:1);assert.ok(snap.bytes>0&&snap.bytes<=1048576);
 assert.deepEqual(Object.keys(snap).sort(),['bytes','files','input','productKey']);
 input.brand.name='Alteração posterior';assert.equal(snap.input.brand.name,'Empresa');assert.ok(Object.isFrozen(snap.input.brand));assert.throws(()=>{snap.input.brand.name='Mutação';},TypeError);
 count++;
}
assert.equal(count,100);
await assert.rejects(prepareStudioPurchaseSnapshot('campaign',{}));
await assert.rejects(prepareStudioPurchaseSnapshot('planner',{id:'unknown',brand,rows:[]}));
await assert.rejects(prepareStudioPurchaseSnapshot('planner',{id:'restaurante',brand,rows:[{label:'x'.repeat(200001),values:[2,3,2]}]}),/PROJECT_TOO_LARGE/);
console.log('STUDIO_PURCHASE_SNAPSHOT_OK: 100 validated immutable project inputs; byte bounds, unknown products and no file export');
