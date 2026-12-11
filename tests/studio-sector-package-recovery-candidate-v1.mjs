import assert from 'node:assert/strict';
import {commitRecoverableStudioPackage,recoverStudioPackage} from '../scripts/studio-sector-package-recovery-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const ownerId='22222222-2222-4222-8222-222222222222',orderId='11111111-1111-4111-8111-111111111111';
const brand={name:'Marca Comum 451',initials:'MC',tagline:'Texto público',primary:'#124a37',accent:'#e9b65a',contact:''};
const suite={brand,quote:{reference:'ORC-1',customer:'CLIENTE EXCLUSIVO 772',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:1000}]},sales:{unitCostCents:5000,scenarios:[{id:'s',label:'CUSTO INTERNO 883',listCents:10000,discountBps:0,feeBps:500,fixedFeeCents:0}]},style:'editorial'};
let products=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS.filter(x=>x.kind!=='campaign')){
 const productKey=spec.productKey,planning={id:spec.sector,rows:[{label:'Operação',values:[2,3,2]}]},input=spec.kind==='suite'?{...suite,planning}:{...planning,brand},args={enabled:true,consent:true,orderId,ownerId,productKey,input};
 let saved=null,reads=0;
 const deps={loadContext:async()=>{reads++;return {expected:{id:orderId,ownerId,productKey},receiptState:'confirmed',grantState:'absent',reversedCents:0};},commit:async a=>{saved={sha256:a.p_sha,payload:structuredClone(a.p_payload)};return 'delivered';},load:async a=>a.p_order===orderId&&a.p_owner===ownerId&&a.p_product===productKey?structuredClone(saved):null};
 assert.deepEqual(await commitRecoverableStudioPackage({...args,consent:false},deps),{kind:'consent_required'});assert.equal(reads,0);
 const d=await commitRecoverableStudioPackage(args,deps);assert.equal(d.kind,'delivered');const r=await recoverStudioPackage(args,deps);assert.equal(r.kind,'recovered');assert.equal(r.package.sha256,d.package.sha256);
 for(const [i,f] of r.package.files.entries())assert.deepEqual(new Uint8Array(await f.blob.arrayBuffer()),new Uint8Array(await d.package.files[i].blob.arrayBuffer()));
 assert.deepEqual(await recoverStudioPackage({...args,ownerId:orderId},deps),{kind:'unavailable'});
 const bad=structuredClone(saved);bad.payload.files[0]='AAAA';assert.deepEqual(await recoverStudioPackage(args,{load:async()=>bad}),{kind:'review'});
 assert.deepEqual(await recoverStudioPackage(args,{load:async()=>null}),{kind:'unavailable'});
 assert.deepEqual(await commitRecoverableStudioPackage(args,{...deps,commit:async()=>{throw Error('uncertain');}}),{kind:'review'});
 products++;
}
assert.equal(products,100);
console.log('STUDIO_SECTOR_RECOVERY_OK: 100 products, byte-identical re-download, consent and corrupt data rejection (synthetic)');
