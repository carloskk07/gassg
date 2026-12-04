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

const checkoutDest='supabase/functions/studio-premium-checkout-candidate';
assert.ok(!fs.existsSync(checkoutDest));
assert.ok(!raw.includes('[functions.studio-premium-checkout-candidate]'));
fs.mkdirSync(checkoutDest);
fs.copyFileSync('scripts/studio-premium-checkout-edge-candidate.ts',checkoutDest+'/index.ts');
fs.appendFileSync(config,'\n[functions.studio-premium-checkout-candidate]\nverify_jwt = false\n');
console.log('STUDIO_PREMIUM_CHECKOUT_EDGE_STAGED_DISPOSABLE_ONLY');

const reconciliationDest='supabase/functions/studio-premium-reconcile-candidate';
assert.ok(!fs.existsSync(reconciliationDest));
assert.ok(!raw.includes('[functions.studio-premium-reconcile-candidate]'));
const checkoutSource=fs.readFileSync('scripts/studio-premium-checkout-edge-candidate.ts','utf8');
assert.ok(checkoutSource.includes('const reconcileFixture=false;'));
fs.mkdirSync(reconciliationDest);
fs.writeFileSync(reconciliationDest+'/index.ts',checkoutSource.replace('const reconcileFixture=false;','const reconcileFixture=true;'));
fs.appendFileSync(config,'\n[functions.studio-premium-reconcile-candidate]\nverify_jwt = false\n');
console.log('STUDIO_PREMIUM_RECONCILIATION_STAGED_DISPOSABLE_ONLY');

const adminDest='supabase/functions/studio-premium-admin-candidate';
assert.ok(!fs.existsSync(adminDest));
assert.ok(!raw.includes('[functions.studio-premium-admin-candidate]'));
fs.mkdirSync(adminDest);
fs.copyFileSync('scripts/studio-premium-admin-edge-candidate.ts',adminDest+'/index.ts');
fs.appendFileSync(config,'\n[functions.studio-premium-admin-candidate]\nverify_jwt = false\n');
console.log('STUDIO_PREMIUM_ADMIN_EDGE_STAGED_DISPOSABLE_ONLY');

const catalogDest='supabase/functions/studio-premium-catalog-candidate';
assert.ok(!fs.existsSync(catalogDest));
assert.ok(!raw.includes('[functions.studio-premium-catalog-candidate]'));
fs.mkdirSync(catalogDest);
fs.copyFileSync('scripts/studio-premium-catalog-edge-candidate.ts',catalogDest+'/index.ts');
fs.appendFileSync(config,'\n[functions.studio-premium-catalog-candidate]\nverify_jwt = false\n');
console.log('STUDIO_PREMIUM_CATALOG_STAGED_DISPOSABLE_ONLY');

 // Rehearse the exact official read-only adapter in a distinct local route.
 // The official route remains closed; only the disposable copy enables reads.
 const readonlyDest='supabase/functions/studio-premium-catalog-readonly-ci';
 assert.ok(!fs.existsSync(readonlyDest));
 const readonlySource=fs.readFileSync('supabase/functions/studio-premium-catalog/index.ts','utf8');
 assert.ok(readonlySource.includes('intentEnabled:false'));
 const routeFlag='Deno.env.get("STUDIO_PREMIUM_CATALOG_ROUTE_ENABLED")==="true"';
 const historyFlag='Deno.env.get("STUDIO_PREMIUM_HISTORY_ENABLED")==="true"';
 assert.equal(readonlySource.split(routeFlag).length,2);
 assert.equal(readonlySource.split(historyFlag).length,2);
 fs.mkdirSync(readonlyDest);
 fs.writeFileSync(readonlyDest+'/index.ts',readonlySource.replace(routeFlag,'true').replace(historyFlag,'true'));
 fs.appendFileSync(config,'\n[functions.studio-premium-catalog-readonly-ci]\nverify_jwt = false\n');
