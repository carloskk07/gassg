// Package only the exact local Deno dependency closure of the official Edge.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_SECTOR_EDGE_PACKAGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const entry='supabase/functions/studio-sector-commerce/index.ts';
const root=fs.realpathSync('.');
const out='test-results/studio-sector-edge-closed';
assert.ok(!fs.existsSync(out));
const graph=JSON.parse(execFileSync('deno',['info','--json',entry],{encoding:'utf8',maxBuffer:16*1024*1024}));
assert.ok(Array.isArray(graph.modules)&&graph.modules.length>0);
const local=new Map();
for(const m of graph.modules){
 assert.ok(!m.error,JSON.stringify(m.error));
 if(!m.specifier?.startsWith('file:'))continue;
 const absolute=fs.realpathSync(fileURLToPath(m.specifier));
 const relative=path.relative(root,absolute).split(path.sep).join('/');
 assert.ok(!relative.startsWith('../')&&!path.isAbsolute(relative));
 assert.ok(/^(supabase\/functions\/(?:studio-sector-commerce|_shared)\/|scripts\/)[A-Za-z0-9_.\/-]+\.(?:ts|mjs|js|json)$/.test(relative),relative);
 assert.ok(!local.has(relative));
 local.set(relative,fs.readFileSync(absolute));
}
assert.ok(local.has(entry));
assert.ok(local.has('scripts/studio-sector-package-recovery-candidate-v1.mjs'));
assert.ok(local.has('scripts/studio-sector-server-delivery-candidate-v1.mjs'));
assert.ok(local.has('supabase/functions/_shared/studio-sector-commercial-adapter-candidate-v1.mjs'));
const text=local.get(entry).toString('utf8');
assert.ok(text.includes('const releaseApproved=false;'));
assert.ok(text.includes('enabled:releaseApproved&&enabled("STUDIO_SECTOR_COMMERCE_ROUTE_ENABLED")'));
assert.ok(text.includes('intentEnabled:releaseApproved'));
const files=[...local].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,bytes])=>({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}));
fs.mkdirSync(out,{recursive:true});
for(const {path:name} of files){const dest=path.join(out,'source',name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,local.get(name));}
const config=fs.readFileSync('supabase/config.toml','utf8');
assert.match(config,/\[functions\.studio-sector-commerce\]\s*\nverify_jwt = false(?:\r?\n|$)/);
const sha=files.map(f=>f.sha256+'  source/'+f.path).join('\n')+'\n';
fs.writeFileSync(path.join(out,'SHA256SUMS'),sha);
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({schema:'studio_sector_edge_closed_v1',entrypoint:entry,verifyJwt:false,releaseApproved:false,files},null,2)+'\n');
console.log('STUDIO_SECTOR_EDGE_PACKAGE_OK: '+files.length+' exact local dependencies, closed release, no hosted changes');
