import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createStudioIntegrityManifest,verifyStudioIntegrityManifest,packageStudioVerifiedLocalFiles} from '../scripts/studio-local-integrity-candidate-v1.mjs';
import {renderStudioCertificateBatch} from '../scripts/studio-certificate-batch-candidate-v1.mjs';
import {renderStudioCertificatePrintBook,packageStudioCertificatePrintDelivery} from '../scripts/studio-certificate-print-delivery-candidate-v1.mjs';
const brand={name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:''};
const input={brand,event:'Oficina & estudo',date:'2026-12-10',issuer:'Organizador',participants:Array.from({length:100},(_,i)=>({id:'p'+i,name:i===0?'Maria <teste> 🌿':'Pessoa '+i}))};
const a={name:'a.svg',blob:new Blob(['<svg/>'],{type:'image/svg+xml'})},b={name:'b.json',blob:new Blob(['{}'],{type:'application/json'})};
const manifest=await createStudioIntegrityManifest([a,b]);
assert.equal(manifest.files[0].sha256,createHash('sha256').update('<svg/>').digest('hex'));
assert.equal(await verifyStudioIntegrityManifest([b,a],manifest),true);
assert.equal(await verifyStudioIntegrityManifest([{...a,blob:new Blob(['<xvg/>'],{type:'image/svg+xml'})},b],manifest),false);
assert.equal(await verifyStudioIntegrityManifest([a,b],{...manifest,algorithm:'MD5'}),false);
assert.equal(await verifyStudioIntegrityManifest([a,b],{...manifest,files:[manifest.files[0],manifest.files[0]]}),false);
assert.equal(await verifyStudioIntegrityManifest([a,b],{...manifest,files:[{...manifest.files[0],sha256:'0'.repeat(64)},manifest.files[1]]}),false);
for(const bad of [[{...a,name:'../a.svg'}],[a,{...b,name:'A.SVG'}],[{...a,name:'INTEGRIDADE.JSON'}],[{...a,blob:new Blob(['a'],{type:'text/javascript'})}],[{...a,blob:new Blob([])}],[]])await assert.rejects(()=>createStudioIntegrityManifest(bad));
const basic=await packageStudioVerifiedLocalFiles([a,b]);assert.deepEqual(basic.files,['a.svg','b.json','integridade.json']);
const book=renderStudioCertificatePrintBook(input,{style:'editorial'});
assert.equal(book.count,100);assert.equal((book.html.match(/class="sheet"/g)||[]).length,100);assert.match(book.html,/@page\{size:A4 landscape;margin:10mm\}/);assert.doesNotMatch(book.html,/<script/);
const assets=renderStudioCertificateBatch(input,{style:'editorial'});
const first=book.html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1];
assert.equal(decodeURIComponent(first.replace(/&#39;/g,"'")),assets[0].content);
const pkg=await packageStudioCertificatePrintDelivery(input,{style:'editorial'});assert.equal(pkg.count,100);assert.equal(pkg.files.length,102);assert.equal(pkg.manifest.files.length,101);
const raw=new Uint8Array(await pkg.zip.arrayBuffer()),view=new DataView(raw.buffer),entries=new Map();let at=0;
while(view.getUint32(at,true)===0x04034b50){
 const n=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),size=view.getUint32(at+18,true),start=at+30+n+extra;
 const name=new TextDecoder().decode(raw.slice(at+30,at+30+n));assert.ok(!entries.has(name));entries.set(name,raw.slice(start,start+size));at=start+size;
}
assert.equal(entries.size,102);assert.equal(view.getUint32(at,true),0x02014b50);
assert.deepEqual(JSON.parse(new TextDecoder().decode(entries.get('integridade.json'))),pkg.manifest);
for(const e of pkg.manifest.files){const bytes=entries.get(e.name);assert.equal(bytes.length,e.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),e.sha256);}
const restored=pkg.manifest.files.map(e=>({name:e.name,blob:new Blob([entries.get(e.name)],{type:e.mime})}));assert.equal(await verifyStudioIntegrityManifest(restored,pkg.manifest),true);
for(const bad of ['\ud800','\ufffe','\u{1ffff}'])assert.throws(()=>renderStudioCertificatePrintBook({...input,participants:[{id:'p',name:bad}]}),/INVALID_CERTIFICATE_TEXT/);
console.log('STUDIO_CERTIFICATE_PRINT_DELIVERY_OK: 100 SVG, one print HTML, independent SHA-256 for 101 files, exact ZIP entries and tamper rejection');
