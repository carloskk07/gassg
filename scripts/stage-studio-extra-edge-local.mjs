import assert from 'node:assert/strict';
import fs from 'node:fs';
// Never stage this candidate in a normal checkout or a hosted deployment.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_EXTRA_EDGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const dest='supabase/functions/studio-extra-candidate';
const config='supabase/config.toml';
assert.ok(!fs.existsSync(dest));
const raw=fs.readFileSync(config,'utf8');
assert.ok(!raw.includes('[functions.studio-extra-candidate]'));
fs.mkdirSync(dest);
fs.copyFileSync('scripts/studio-extra-edge-candidate.ts',dest+'/index.ts');
fs.appendFileSync(config,'\n[functions.studio-extra-candidate]\nverify_jwt = false\n');
console.log('STUDIO_EXTRA_EDGE_STAGED_DISPOSABLE_ONLY');
