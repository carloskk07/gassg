import assert from 'node:assert/strict';
import {STUDIO_MICRO_KIT_CANDIDATES,studioMicroKitsFor} from '../scripts/studio-micro-kits-candidate-v1.mjs';
import {microPremiumCandidateFor} from '../scripts/studio-micro-premium-catalog-candidate-v1.mjs';
assert.equal(STUDIO_MICRO_KIT_CANDIDATES.length,16);
assert.equal(new Set(STUDIO_MICRO_KIT_CANDIDATES.map(x=>x.id)).size,16);
for(const k of STUDIO_MICRO_KIT_CANDIDATES){assert.ok(Object.isFrozen(k)&&Object.isFrozen(k.slugs));assert.deepEqual(Object.keys(k).sort(),['id','slugs','title']);assert.ok(k.slugs.length>=3&&k.slugs.length<=5);assert.equal(new Set(k.slugs).size,k.slugs.length);for(const s of k.slugs){assert.equal(microPremiumCandidateFor(s).status,'candidate');assert.ok(studioMicroKitsFor(s).includes(k));}}
for(const invalid of [null,{},'constructor','__proto__','unknown'])assert.deepEqual(studioMicroKitsFor(invalid),[]);
assert.ok(studioMicroKitsFor('gerar-qr-code').length>=2);
console.log('STUDIO_MICRO_KITS_OK: 16 internal journeys, no active pricing or checkout');
