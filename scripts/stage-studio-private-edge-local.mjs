import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeStudioAccountAssets} from './build-studio-account-assets.mjs';
// Only the disposable CI runner admits loopback. Production uses the committed
// Edge files and migration unchanged; the source mirrors are byte-checked here.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const root='supabase/functions',dest=path.join(root,'studio-private');
assert.ok(fs.existsSync(dest));
const config=fs.readFileSync('supabase/config.toml','utf8');
assert.equal(config.split('[functions.studio-private]').length,2);
const edge=fs.readFileSync(path.join(dest,'index.ts'),'utf8');
assert.equal(edge,fs.readFileSync('scripts/studio-private-edge-candidate.ts','utf8').replace('// Candidate staged exclusively by the disposable integration workflow.\n// No production deployment or browser service credential.','// Studio private v1. Auth is verified in the handler; no browser service credential.'));
assert.equal(fs.readFileSync(path.join(root,'_shared/studio-document-v1.mjs'),'utf8'),fs.readFileSync('scripts/studio-document-v1.mjs','utf8'));
const original=fs.readFileSync('scripts/studio-private-api-v1.mjs','utf8');
const api=path.join(root,'_shared/studio-private-api-v1.mjs');
assert.equal(fs.readFileSync(api,'utf8'),original.replace('../supabase/functions/_shared/domain.js','./domain.js'));
const originAnchor="const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br']);";
assert.equal(original.split(originAnchor).length,2);
fs.writeFileSync(api,fs.readFileSync(api,'utf8').replace(originAnchor,"const ORIGINS=new Set(['https://tamao.com.br','https://www.tamao.com.br','http://127.0.0.1:4179']);"));
const migrations='supabase/migrations';
const canonical=fs.readdirSync(migrations).filter(n=>/^\d{14}_studio_private_v1\.sql$/.test(n));
assert.deepEqual(canonical,['20261129162159_studio_private_v1.sql']);
assert.equal(fs.readFileSync(path.join(migrations,canonical[0]),'utf8'),fs.readFileSync('scripts/studio-private-drafts-candidate.sql','utf8'));
console.log('STUDIO_CANONICAL_MIGRATION='+canonical[0]);
// Generate the hosted-public candidate migration only in disposable CI.
let reviews=fs.readdirSync(migrations).filter(n=>/^\d{14}_studio_publication_v1\.sql$/.test(n));
if(!reviews.length){
 execFileSync('supabase',['migration','new','studio_publication_v1'],{stdio:'inherit',timeout:30000});
 reviews=fs.readdirSync(migrations).filter(n=>/^\d{14}_studio_publication_v1\.sql$/.test(n));
 assert.equal(reviews.length,1);
 fs.copyFileSync('scripts/studio-publication-reviews-candidate.sql',path.join(migrations,reviews[0]));
}
assert.equal(reviews.length,1);
assert.equal(fs.readFileSync(path.join(migrations,reviews[0]),'utf8'),fs.readFileSync('scripts/studio-publication-reviews-candidate.sql','utf8'));
console.log('STUDIO_PUBLICATION_MIGRATION='+reviews[0]);
// Stage the publication adapter exclusively on the isolated stack.
const pubDest=path.join(root,'studio-publication');
assert.ok(!fs.existsSync(pubDest));
assert.ok(!config.includes('[functions.studio-publication]'));
fs.mkdirSync(pubDest,{recursive:true});
fs.copyFileSync('scripts/studio-publication-edge-candidate.ts',path.join(pubDest,'index.ts'));
fs.copyFileSync('scripts/studio-hosted-public-v1.mjs',path.join(root,'_shared/studio-hosted-public-v1.mjs'));
const publicationApi=fs.readFileSync('scripts/studio-publication-api-v1.mjs','utf8').replace('../supabase/functions/_shared/domain.js','./domain.js');
fs.writeFileSync(path.join(root,'_shared/studio-publication-api-v1.mjs'),publicationApi);
fs.appendFileSync('supabase/config.toml','\n[functions.studio-publication]\nverify_jwt = false\n');
console.log('STUDIO_PUBLICATION_EDGE_STAGED_LOCAL_ONLY');
writeStudioAccountAssets('.');
console.log('STUDIO_EDGE_STAGED_LOCAL_ONLY');
