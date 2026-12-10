import assert from 'node:assert/strict';
import {searchStudioSuites,STUDIO_SUITE_CATEGORIES} from '../scripts/studio-suite-discovery-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from '../scripts/studio-specialized-kits-candidate-v1.mjs';
assert.equal(searchStudioSuites().length,50);assert.equal(STUDIO_SUITE_CATEGORIES.length,8);
for(const p of STUDIO_SPECIALIZED_KITS)assert.ok(searchStudioSuites(p.title).some(x=>x.id===p.id),p.id);
for(const [q,id] of [['protese','laboratorio-protese'],['pão','padaria'],['motoboy','entregas'],['cabeleireiro','salao-beleza'],['hamburguer','lancheria'],['smartphone','reparos-celular'],['tráfego','marketing'],['frete','transportadora']])assert.ok(searchStudioSuites(q).some(p=>p.id===id),q);
const all=STUDIO_SUITE_CATEGORIES.flatMap(c=>searchStudioSuites('',c));assert.equal(new Set(all.map(p=>p.id)).size,50);assert.equal(all.length,50);assert.deepEqual(searchStudioSuites('zzzzqqq'),[]);assert.deepEqual(searchStudioSuites('','inválida'),[]);assert.deepEqual(searchStudioSuites('x'.repeat(121)),[]);
console.log('STUDIO_SUITE_DISCOVERY_OK: exact coverage, 8 groups, accents, synonyms and no-result cases');