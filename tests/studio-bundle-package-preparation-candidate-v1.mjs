import assert from 'node:assert/strict';
import {prepareStudioBundlePackages} from '../scripts/studio-bundle-package-preparation-candidate-v1.mjs';
import {decodeStudioSectorRecovery} from '../scripts/studio-sector-package-decode-v1.mjs';
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const reservationId=uid(1000);
const brand={name:'Marca Comum 451',initials:'MC',tagline:'Texto público',primary:'#124a37',accent:'#e9b65a',contact:''};
const suite={brand,quote:{reference:'ORC-1',customer:'CLIENTE EXCLUSIVO 772',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:1000}]},sales:{unitCostCents:5000,scenarios:[{id:'s',label:'CUSTO INTERNO 883',listCents:10000,discountBps:0,feeBps:500,fixedFeeCents:0}]},style:'editorial'};
function fixture(products){
 const lines=products.map((p,i)=>({key:p.key,offerId:uid(i+1),approvalSha256:'a'.repeat(64),durationDays:30,grossCents:p.cents,listCents:p.cents,discountCents:0,passes:true}));
 const inputs=products.map(p=>{const s=studioSectorDeliverySpec(p.key),planning={id:s.sector,rows:[{label:'Operação',values:[2,3,2]}]};return {productKey:p.key,input:s.kind==='extra'?{tool:s.sector}:s.kind==='suite'?{...suite,planning}:{...planning,brand}};});
 return {enabled:true,reservationId,quote:{passes:true,currency:'BRL',chargeAllowed:false,activationAuthorized:false,total:lines.reduce((n,l)=>n+l.grossCents,0),lines},inputs};
}
const selected=['extra','planner','suite'].map(kind=>MONEY_PRODUCTS.find(p=>p.kind===kind));
const f=fixture(selected);
const first=await prepareStudioBundlePackages(f);
assert.equal(first.kind,'prepared_internal');assert.equal(first.packages.length,3);assert.equal(first.deliveryAuthorized,false);assert.equal(first.activationAuthorized,false);assert.equal(first.moneyMoved,false);
assert.equal(first.bytes,first.packages.reduce((n,p)=>n+p.bytes,0));
assert.equal(JSON.parse(first.index).packages.length,3);assert.match(first.indexSha256,/^[a-f0-9]{64}$/);
assert.ok(!first.index.includes('payload'));assert.equal(first.packages.reduce((n,p)=>n+p.grossCents,0),f.quote.total);
const second=await prepareStudioBundlePackages({...f,quote:{...f.quote,lines:[...f.quote.lines].reverse()},inputs:[...f.inputs].reverse()});
assert.deepEqual(second,first);
for(const p of first.packages){const recovered=await decodeStudioSectorRecovery(p.productKey,p.sha256,p.payload);assert.equal(recovered.files.length,p.fileCount);}
for(const patch of [{enabled:false},{reservationId:'wrong'},{quote:{...f.quote,total:1}},{quote:{...f.quote,chargeAllowed:true}},{quote:{...f.quote,lines:[f.quote.lines[0],f.quote.lines[0],f.quote.lines[2]]}},{inputs:f.inputs.slice(1)},{inputs:[f.inputs[0],f.inputs[0],f.inputs[2]]},{inputs:f.inputs.map((p,i)=>i===1?{...p,input:{id:'wrong'}}:p)}])await assert.rejects(()=>prepareStudioBundlePackages({...f,...patch}));
const seen=new Set();
for(let i=0;i<MONEY_PRODUCTS.length;i+=10){
 const batch=MONEY_PRODUCTS.slice(i,i+10),result=await prepareStudioBundlePackages(fixture(batch));
 for(const item of result.packages){assert.ok(!seen.has(item.productKey));seen.add(item.productKey);assert.ok(item.bytes>0);assert.equal(item.fileCount,studioSectorDeliverySpec(item.productKey).kind==='suite'?5:1);}
 assert.equal(result.deliveryAuthorized,false);
}
assert.equal(seen.size,218);
console.log('STUDIO_BUNDLE_PACKAGES_CANDIDATE_OK: 218 products, exact original files, all-or-nothing preparation, no grants');
