import assert from 'node:assert/strict';
import {renderStudioBrandKit} from '../scripts/studio-brand-kit-candidate-v1.mjs';
import {serializeStudioBrandProfile,parseStudioBrandProfile,readStudioBrandProfile} from '../scripts/studio-portable-brand-candidate-v1.mjs';
const brand={name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:'contato@example.com'};
const text=serializeStudioBrandProfile(brand);
assert.equal(text,renderStudioBrandKit(brand).find(x=>x.name==='identidade.json').content);
assert.deepEqual(parseStudioBrandProfile(text),brand);
assert.deepEqual(parseStudioBrandProfile('\uFEFF'+text),brand);
assert.deepEqual(await readStudioBrandProfile(new Blob([text],{type:'application/json'})),brand);
assert.ok(Object.isFrozen(parseStudioBrandProfile(text)));
const normalize={...brand,name:'Cafe\u0301 & Arte',primary:'#124A37'};
assert.deepEqual(parseStudioBrandProfile(serializeStudioBrandProfile(normalize)),brand);
for(const bad of ['{','null','[]','{}',JSON.stringify({schema:'studio_brand_v2',...brand}),JSON.stringify({schema:'studio_brand_v1',...brand,ownerId:'x'}),JSON.stringify({schema:'studio_brand_v1',...brand,paid:true}),JSON.stringify({schema:'studio_brand_v1',...brand,primary:'url(https://example.com)'}),JSON.stringify({schema:'studio_brand_v1',...brand,initials:'<> '})])assert.throws(()=>parseStudioBrandProfile(bad));
assert.throws(()=>parseStudioBrandProfile('a'.repeat(16385)),/BRAND_FILE_LIMIT/);
await assert.rejects(()=>readStudioBrandProfile(new Blob([Uint8Array.of(0xff,0xfe,0xc0)])),/BRAND_FILE_ENCODING/);
await assert.rejects(()=>readStudioBrandProfile(new Blob([])),/BRAND_FILE_LIMIT/);
await assert.rejects(()=>readStudioBrandProfile(new Blob(['a'.repeat(16385)])),/BRAND_FILE_LIMIT/);
for(const invalid of ['\ud800','\udfff','\ufffe','\uffff','\ufdd0','\u{1ffff}']){
 assert.throws(()=>serializeStudioBrandProfile({...brand,name:'Marca '+invalid}),/INVALID_BRAND_TEXT/);
 assert.throws(()=>parseStudioBrandProfile(JSON.stringify({schema:'studio_brand_v1',...brand,contact:invalid})),/INVALID_BRAND_TEXT/);
}
assert.equal(parseStudioBrandProfile(serializeStudioBrandProfile({...brand,name:'Café ☀️ 🌿'})).name,'Café ☀️ 🌿');
const roundtrip=renderStudioBrandKit(parseStudioBrandProfile(text));assert.deepEqual(roundtrip,renderStudioBrandKit(brand));
console.log('STUDIO_PORTABLE_BRAND_OK: exact roundtrip, schema, encoding, immutable profile and no entitlement');
