import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {prepareStudioSectorPackage,deliverStudioSectorPackage} from '../scripts/studio-sector-server-delivery-candidate-v1.mjs';
const orderId='11111111-1111-4111-8111-111111111111',ownerId='22222222-2222-4222-8222-222222222222';
const brand={name:'Marca Comum 451',initials:'MC',tagline:'Texto público',primary:'#124a37',accent:'#e9b65a',contact:''};
const suite={brand,quote:{reference:'ORC-1',customer:'CLIENTE EXCLUSIVO 772',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:1000}]},sales:{unitCostCents:5000,scenarios:[{id:'s',label:'CUSTO INTERNO 883',listCents:10000,discountBps:0,feeBps:500,fixedFeeCents:0}]},style:'editorial'};
let products=0,files=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS){
 const productKey=spec.productKey;
 if(spec.kind==='campaign'){await assert.rejects(prepareStudioSectorPackage(productKey,{}),/UNAVAILABLE/);continue;}
 const planning={id:spec.sector,rows:[{label:'OPERACAO PRIVADA 994',values:[2,3,2]}]};
 const input=spec.kind==='suite'?{...suite,planning}:{...planning,brand};
 const args={enabled:true,orderId,ownerId,productKey,input};
 let calls=0,commits=0,sha=null,result='delivered';
 const deps={loadContext:async()=>{calls++;return {expected:{id:orderId,ownerId,productKey},receiptState:'confirmed',grantState:'absent',reversedCents:0};},commit:async a=>{commits++;assert.deepEqual(Object.keys(a).sort(),['p_files','p_order','p_owner','p_product','p_sha'].sort());assert.equal(a.p_product,productKey);sha=a.p_sha;return result;}};
 assert.deepEqual(await deliverStudioSectorPackage({...args,enabled:false},deps),{kind:'disabled'});assert.equal(calls,0);
 assert.deepEqual(await deliverStudioSectorPackage(args,{...deps,loadContext:async()=>({expected:{id:orderId,ownerId,productKey},receiptState:'pending',grantState:'absent',reversedCents:0})}),{kind:'blocked'});assert.equal(commits,0);
 const delivered=await deliverStudioSectorPackage(args,deps);assert.equal(delivered.kind,'delivered');const p=delivered.package;assert.equal(p.sha256,sha);assert.equal(p.files.length,spec.kind==='suite'?5:1);assert.equal(p.manifest.length,p.files.length);
 for(const [i,f] of p.files.entries()){const bytes=Buffer.from(await f.blob.arrayBuffer());assert.equal(createHash('sha256').update(bytes).digest('hex'),p.manifest[i].sha256);assert.equal(bytes.length,p.manifest[i].bytes);if(f.name.endsWith('.zip'))assert.equal(bytes.readUInt32LE(0),0x04034b50);files++;}
 result='replayed';const again=await deliverStudioSectorPackage(args,deps);assert.equal(again.kind,'replayed');assert.equal(again.package.sha256,p.sha256);
 result='conflict';assert.deepEqual(await deliverStudioSectorPackage(args,deps),{kind:'conflict'});
 assert.deepEqual(await deliverStudioSectorPackage(args,{...deps,commit:async()=>{throw Error('uncertain');}}),{kind:'review'});
 const wrong=spec.kind==='suite'?{...input,planning:{...planning,id:'unknown'}}:{...input,id:'unknown'};
 await assert.rejects(prepareStudioSectorPackage(productKey,wrong),/MISMATCH/);
 products++;
}
assert.equal(products,100);assert.equal(files,300);
console.log('STUDIO_SECTOR_SERVER_PACKAGE_OK: 100 exact server products, 300 output files, deterministic replay and commit gate; 50 campaigns remain blocked');
