import assert from 'node:assert/strict';
import {STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
import {MICRO_PREMIUM_CANDIDATES,microPremiumCandidateFor} from '../scripts/studio-micro-premium-catalog-candidate-v1.mjs';
const expected=STUDIO_TOOL_SLUGS.filter(s=>s!=='ferramentas').map(s=>s.replace(/^ferramentas\//,''));
assert.equal(expected.length,100);
assert.equal(new Set(expected).size,100);
assert.equal(MICRO_PREMIUM_CANDIDATES.length,expected.length);
assert.deepEqual(MICRO_PREMIUM_CANDIDATES.map(x=>x.slug).sort(),expected.slice().sort());
assert.equal(new Set(MICRO_PREMIUM_CANDIDATES.map(x=>x.key)).size,100);
assert.ok(Object.isFrozen(MICRO_PREMIUM_CANDIDATES));
for(const item of MICRO_PREMIUM_CANDIDATES){
 assert.ok(Object.isFrozen(item));
 assert.deepEqual(Object.keys(item).sort(),['benefit','key','kind','proposedCents','slug','status']);
 assert.equal(item.key,'studio_micro_'+item.slug.replace(/-/g,'_'));
 assert.match(item.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
 assert.equal(item.status,'candidate');
 assert.ok([190,290,390,490].includes(item.proposedCents));
 assert.ok(['export','asset','report','batch'].includes(item.kind));
 assert.ok(item.benefit.length>=20);
 assert.equal(microPremiumCandidateFor(item.slug),item);
}
for(const invalid of [null,undefined,'','ferramentas','../gerar-qr-code','__proto__','constructor',{},1])assert.equal(microPremiumCandidateFor(invalid),null);
assert.throws(()=>{MICRO_PREMIUM_CANDIDATES[0].status='active';},TypeError);
console.log('STUDIO_MICRO_PREMIUM_CANDIDATES_OK: 100/100; no live commercial offer');
