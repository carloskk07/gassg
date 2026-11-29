import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeStudioAccountAssets} from './build-studio-account-assets.mjs';
// Only the disposable CI runner calls this script. Never stage a hosted deployment.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const root='supabase/functions';
const dest=path.join(root,'studio-private');
assert.ok(!fs.existsSync(dest));
const config='supabase/config.toml';
const initial=fs.readFileSync(config,'utf8');
assert.ok(!initial.includes('[functions.studio-private]'));
const original=fs.readFileSync('scripts/studio-private-api-v1.mjs','utf8');
const anchor='../supabase/functions/_shared/domain.js';
assert.equal(original.split(anchor).length,2);
for(const name of ['studio-private-api-v1.mjs','studio-document-v1.mjs'])assert.ok(!fs.existsSync(path.join(root,'_shared',name)));
fs.mkdirSync(dest,{recursive:true});
fs.copyFileSync('scripts/studio-private-edge-candidate.ts',path.join(dest,'index.ts'));
fs.copyFileSync('scripts/studio-document-v1.mjs',path.join(root,'_shared','studio-document-v1.mjs'));
const originAnchor="const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br']);";
assert.equal(original.split(originAnchor).length,2);
fs.writeFileSync(path.join(root,'_shared','studio-private-api-v1.mjs'),original.replace(anchor,'./domain.js').replace(originAnchor,"const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br','http://127.0.0.1:4179']);"));
// Generate via the pinned CLI, then run the exact candidate as part of the
// real local migration chain. A committed canonical migration must match.
const migrations='supabase/migrations';
let canonical=fs.readdirSync(migrations).filter(n=>/^\d{14}_studio_private_v1\.sql$/.test(n));
if(!canonical.length){
 execFileSync('supabase',['migration','new','studio_private_v1'],{stdio:'inherit',timeout:30000});
 canonical=fs.readdirSync(migrations).filter(n=>/^\d{14}_studio_private_v1\.sql$/.test(n));
 assert.equal(canonical.length,1);
 fs.copyFileSync('scripts/studio-private-drafts-candidate.sql',path.join(migrations,canonical[0]));
}
assert.equal(canonical.length,1);
assert.equal(fs.readFileSync(path.join(migrations,canonical[0]),'utf8'),fs.readFileSync('scripts/studio-private-drafts-candidate.sql','utf8'));
console.log('STUDIO_CANONICAL_MIGRATION='+canonical[0]);
writeStudioAccountAssets('.');
fs.appendFileSync(config,'\n# Disposable Studio candidate only; Auth validated inside handler.\n[functions.studio-private]\nverify_jwt = false\n');
console.log('STUDIO_EDGE_STAGED_LOCAL_ONLY');
