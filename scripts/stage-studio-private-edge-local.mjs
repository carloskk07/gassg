import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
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
for(const name of ['studio-document-v1','studio-account-controller-v1','studio-account-workspace-v1']){
 const target='js/'+name+'.js';assert.ok(!fs.existsSync(target));
 fs.writeFileSync(target,fs.readFileSync('scripts/'+name+'.mjs','utf8').replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'").replaceAll("'./studio-account-controller-v1.mjs'","'./studio-account-controller-v1.js'"));
}
assert.ok(!fs.existsSync('js/studio-account-portal-candidate.js'));
fs.copyFileSync('scripts/studio-account-portal-candidate.js','js/studio-account-portal-candidate.js');
const backend='js/backend.js',source=fs.readFileSync(backend,'utf8'),forget='function liveForgetAccount(){';
assert.equal(source.split(forget).length,2);
fs.writeFileSync(backend,source.replace(forget,forget+'\n  globalThis.tamaoStudioAccountCandidateClose?.();'));
fs.appendFileSync(config,'\n# Disposable Studio candidate only; Auth validated inside handler.\n[functions.studio-private]\nverify_jwt = false\n');
console.log('STUDIO_EDGE_STAGED_LOCAL_ONLY');
