import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {buildLivePortals} from '../scripts/build-live-portals.mjs';
import {studioPrivateEnabled,studioExtraUiEnabled,studioProPreviewEnabled} from '../scripts/build-studio-account-assets.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-release-'));
const env={TAMAO_STUDIO_PAID_PACKAGES:'0',CHAMA_CUSTOMER_ORIGIN:'https://tamao.com.br',CHAMA_MERCHANT_ORIGIN:'https://parceiro.tamao.com.br',CHAMA_ADMIN_ORIGIN:'https://admin.tamao.com.br',CHAMA_TURNSTILE_SITE_KEY:'0x4AAAAAAFNKDvnzxtYQ9WM2',CHAMA_SOURCE_SHA:'studio-release-contract'};
const modules=['studio-document-v1.js','studio-account-controller-v1.js','studio-account-workspace-v1.js','studio-account-portal-candidate.js','studio-account-route-v1.js'];
const extraModules=['studio-extra-workspace-candidate.js','studio-extra-workspace-ui-candidate.js','studio-extra-customer-transport-v1.js','studio-extra-customer-mount-v1.js'];
try{
 assert.equal(studioExtraUiEnabled({}),false);
 assert.equal(studioExtraUiEnabled({TAMAO_STUDIO_EXTRA_UI_ENABLED:'0'}),false);
 assert.equal(studioExtraUiEnabled({TAMAO_STUDIO_EXTRA_UI_ENABLED:'1'}),true);
 assert.throws(()=>studioExtraUiEnabled({TAMAO_STUDIO_EXTRA_UI_ENABLED:'unknown'}));
 const off=path.join(root,'off'),on=path.join(root,'on');
 assert.equal(studioPrivateEnabled({}),true);
 assert.equal(studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'1'}),true);
 assert.equal(studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'0'}),false);
 assert.throws(()=>studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'unknown'}));
 // Private editor only. Both moderation clients use the same public renderer.
 const privateOnly={...env,TAMAO_STUDIO_PUBLIC_ENABLED:'0',TAMAO_STUDIO_PUBLICA_UI:'0'};
 buildLivePortals({...privateOnly,TAMAO_STUDIO_PRIVATE_ENABLED:'0',TAMAO_STUDIO_EXTRA_UI_ENABLED:'1'},{outputRoot:off});
 buildLivePortals(privateOnly,{outputRoot:on});
 for(const [dir,enabled] of [[off,false],[on,true]]){
  for(const role of ['customer','merchant','admin']){
   const base=path.join(dir,role),expected=enabled&&role==='customer';
   const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
   assert.equal(html.includes('href="#studio"'),expected,role+' menu gate');
   if(role==='customer'){
    const home=html.match(/<template id="tamao-home-journeys-template">([\s\S]*?)<\/template>/)?.[1]||'';
    const finder=html.match(/<template id="home-finder-template">([\s\S]*?)<\/template>/)?.[1]||'';
    assert.ok(finder.includes('href="/ferramentas/"'),'Public Studio catalog accessible next to search independently of private account gate');
    assert.doesNotMatch(finder+home,/href="#studio"/);
    assert.ok(home.includes('href="/ferramentas/#ts-tool-search"'),'Studio section retains direct access to catalog search');
    assert.ok(fs.existsSync(path.join(base,'ferramentas','index.html')),'Public catalog built even when private account is disabled');
    const catalog=fs.readFileSync(path.join(base,'ferramentas','index.html'),'utf8');
    for(const id of ['ts-tool-search','premium','ts-personal','ts-gestao']){
     assert.ok(home.includes('href="/ferramentas/#'+id+'"'),'Home links to public catalog '+id);
     assert.ok(catalog.includes('id="'+id+'"'),'Public catalog anchor exists with private gate on/off: '+id);
    }
    const business=catalog.match(/<nav class="ts-business-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||'';
    for(const href of ['/agenda/','/#merchants','/#advertise'])assert.ok(business.includes('href="'+href+'"'),'Studio business return path '+href);
    assert.doesNotMatch(business,/\?pacote=|#studio|admin\.tamao/);
    assert.match(catalog,/<section class="ts-personal ts-section" id="ts-personal"[^>]* hidden>/);
    const personal=fs.readFileSync(path.join(base,'ferramentas','personal.js'),'utf8');
    new vm.Script(personal);
    assert.match(personal,/render\(\);panel\.hidden=false;[\s\S]*?if\(location\.hash==='#ts-personal'\)panel\.scrollIntoView/);
    assert.match(personal,/toggle\.addEventListener\('click',\(\)=>\{enabled=true;save\(\)/);
   }
   for(const name of modules)assert.equal(fs.existsSync(path.join(base,'js',name)),expected,role+' '+name);
   for(const name of extraModules)assert.equal(fs.existsSync(path.join(base,'js',name)),false,role+' closed extra UI '+name);
   const bootstrap=fs.readFileSync(path.join(base,'js/bootstrap.js'),'utf8');
   assert.equal(bootstrap.includes("import('./studio-account-route-v1.js')"),expected);
   new vm.Script(bootstrap);
   const sw=fs.readFileSync(path.join(base,'sw.js'),'utf8');
   assert.ok(!sw.includes('studio-account-'),'No private workspace precache');
   const sitemap=path.join(base,'sitemap.xml');
   if(fs.existsSync(sitemap))assert.doesNotMatch(fs.readFileSync(sitemap,'utf8'),/#studio|studio-account/);
   assert.doesNotMatch(html,/<script[^>]+src="[^"]*studio-account/);
  }
 }

 // Hosting moderation must still work if free publication is rolled back.
 // Only the stateless renderer is shared. No customer account module in Admin.
 const hosted=path.join(root,'hosting-only');
 buildLivePortals({...env,TAMAO_STUDIO_PUBLIC_ENABLED:'0'},{outputRoot:hosted});
 for(const role of ['customer','merchant','admin']){
  const dir=path.join(hosted,role),admin=role==='admin',customer=role==='customer';
  const has=name=>fs.existsSync(path.join(dir,'js',name));
  const routes=JSON.parse(fs.readFileSync(path.join(dir,'_routes.json'),'utf8')).include;
  assert.equal(routes.includes('/criacao/*'),false);
  assert.equal(routes.includes('/publica/*'),customer);
  assert.equal(has('studio-moderation-admin-v1.js'),false);
  assert.equal(has('studio-publica-admin-v1.js'),admin);
  assert.equal(has('studio-publica-document-v1.js'),admin);
  assert.equal(has('studio-publica-workspace-v1.js'),customer);
  for(const name of modules)assert.equal(has(name),customer||(admin&&name==='studio-document-v1.js'),role+' hosting '+name);
  if(admin)assert.equal(fs.readFileSync(path.join(dir,'js','studio-document-v1.js'),'utf8'),fs.readFileSync(new URL('../scripts/studio-document-v1.mjs',import.meta.url),'utf8'));
 }
 // Default official build enables publication. Explicit rollback keeps private editor.
 const publicCandidate=path.join(root,'public-candidate');
 buildLivePortals(env,{outputRoot:publicCandidate});
 for(const role of ['customer','merchant','admin']){
  const base=path.join(publicCandidate,role);
  const bootstrap=fs.readFileSync(path.join(base,'js/bootstrap.js'),'utf8');
  new vm.Script(bootstrap);
  assert.equal(fs.existsSync(path.join(base,'js','studio-moderation-admin-v1.js')),role==='admin');
  assert.equal(bootstrap.includes('globalThis.tamaoStudioAdminSync?.(app)'),role==='admin');
  assert.equal(JSON.parse(fs.readFileSync(path.join(base,'_routes.json'),'utf8')).include.includes('/criacao/*'),role==='customer');
  const sw=fs.readFileSync(path.join(base,'sw.js'),'utf8');
  assert.doesNotMatch(sw,/studio-moderation-admin-v1|studio-account-/);
  if(role==='customer'){
   assert.match(fs.readFileSync(path.join(base,'js','studio-account-portal-candidate.js'),'utf8'),/const publicationEnabled=true;/);
   assert.match(fs.readFileSync(path.join(base,'js','studio-account-route-v1.js'),'utf8'),/publicação voluntária/);
  }
  const normal=path.join(on,role);
  assert.ok(!fs.existsSync(path.join(normal,'js','studio-moderation-admin-v1.js')));
  assert.doesNotMatch(fs.readFileSync(path.join(normal,'js/bootstrap.js'),'utf8'),/tamaoStudioAdminSync/);
 }
 // Candidate opt-in: no extra assets in other portals or default production.
 const extraCandidate=path.join(root,'extra-candidate');
 buildLivePortals({...env,TAMAO_STUDIO_EXTRA_UI_ENABLED:'1'},{outputRoot:extraCandidate});
 for(const role of ['customer','merchant','admin']){
  const base=path.join(extraCandidate,role),expected=role==='customer';
  for(const name of extraModules){
   assert.equal(fs.existsSync(path.join(base,'js',name)),expected,role+' candidate '+name);
   assert.ok(!fs.existsSync(path.join(publicCandidate,role,'js',name)),role+' default extra asset');
   if(expected)assert.doesNotMatch(fs.readFileSync(path.join(base,'js',name),'utf8'),/from ['"][^'"]+\.mjs['"]/);
  }
  const html=fs.readFileSync(path.join(base,'index.html'),'utf8'),sw=fs.readFileSync(path.join(base,'sw.js'),'utf8');
  assert.doesNotMatch(html,/<script[^>]+src="[^"]*studio-extra/);
  assert.doesNotMatch(sw,/studio-extra-/);
  if(expected){
   const portal=fs.readFileSync(path.join(base,'js','studio-account-portal-candidate.js'),'utf8');
   assert.match(portal,/const extraEnabled=true;/);new vm.Script(portal);
   assert.match(portal,/import\('\.\/studio-extra-customer-mount-v1\.js'\)/);
   assert.match(fs.readFileSync(path.join(publicCandidate,role,'js','studio-account-portal-candidate.js'),'utf8'),/const extraEnabled=false;/);
   assert.match(fs.readFileSync(path.join(base,'js','studio-account-route-v1.js'),'utf8'),/uma página gratuita por conta/);
  }
 }
 assert.equal(studioProPreviewEnabled({}),false);assert.equal(studioProPreviewEnabled({TAMAO_STUDIO_PRO_PREVIEW:'1'}),true);assert.throws(()=>studioProPreviewEnabled({TAMAO_STUDIO_PRO_PREVIEW:'yes'}));
 const paid=path.join(root,'paid');
 const {TAMAO_STUDIO_PAID_PACKAGES:paidOff,...approved}=env;
 buildLivePortals(approved,{outputRoot:paid});
 for(const role of ['customer','merchant','admin']){
  const base=path.join(paid,role,'js','studio-pro');
  assert.equal(fs.existsSync(path.join(base,'studio-money-entry-v1.mjs')),role==='customer');
  assert.ok(!fs.existsSync(path.join(base,'studio-pro-workbench-candidate-v1.mjs')));
  if(role==='customer'){
   const portal=fs.readFileSync(path.join(base,'../studio-account-portal-candidate.js'),'utf8');
   assert.match(portal,/const storeEnabled=true;/);
   assert.doesNotMatch(portal,/validação interna/);
   new vm.Script(portal);
  }
 }
 const proCandidate=path.join(root,'pro-candidate');buildLivePortals({...env,TAMAO_STUDIO_PRO_PREVIEW:'1'},{outputRoot:proCandidate});
 for(const role of ['customer','merchant','admin']){
  const p=path.join(proCandidate,role),expected=role==='customer';
  assert.equal(fs.existsSync(path.join(p,'js/studio-pro/studio-pro-workbench-candidate-v1.mjs')),expected);
  assert.equal(fs.existsSync(path.join(p,'js/studio-pro/studio-suite-portable-project-candidate-v1.mjs')),expected);
  assert.equal(fs.existsSync(path.join(p,'js/studio-pro/studio-editorial-workspace-candidate-v1.mjs')),expected);
  assert.equal(fs.existsSync(path.join(p,'js/studio-pro/studio-editorial-production-candidate-v1.mjs')),expected);
  for(const name of ["studio-sector-purchase-snapshot-candidate-v1.mjs","studio-sector-server-delivery-candidate-v1.mjs","studio-sector-purchase-journey-candidate-v1.mjs","studio-sector-delivery-ui-candidate-v1.mjs","studio-sector-package-decode-v1.mjs","studio-premium-catalog-ui-v1.mjs","studio-premium-catalog-client-v1.mjs","studio-premium-checkout-ui-candidate.mjs","studio-premium-checkout-client-candidate.mjs","studio-sector-delivery-registry-candidate-v1.mjs"])assert.equal(fs.existsSync(path.join(p,'js/studio-pro',name)),expected,role+' private commercial module '+name);
  if(expected){
   const pro=path.join(p,'js/studio-pro');
   for(const name of fs.readdirSync(pro).filter(n=>n.endsWith('.mjs'))){
    const source=fs.readFileSync(path.join(pro,name),'utf8');
    for(const m of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)){
     const dep=path.resolve(pro,m[1]);
     assert.ok(dep.startsWith(pro+path.sep)&&fs.existsSync(dep),name+' missing private dependency '+m[1]);
    }
   }
  }
  assert.ok(!fs.existsSync(path.join(publicCandidate,role,'js/studio-pro')));
  assert.doesNotMatch(fs.readFileSync(path.join(p,'sw.js'),'utf8'),/studio-pro\//);
  assert.doesNotMatch(fs.readFileSync(path.join(p,'index.html'),'utf8'),/<script[^>]+src="[^"]*studio-pro/);
  if(expected){const src=fs.readFileSync(path.join(p,'js/studio-account-portal-candidate.js'),'utf8');assert.match(src,/const proPreviewEnabled=true;/);new vm.Script(src);}
 }
 const sectorCandidate=path.join(root,'sector-candidate');
 buildLivePortals({...env,TAMAO_STUDIO_PRO_PREVIEW:'1',TAMAO_STUDIO_SECTOR_PREVIEW:'1'},{outputRoot:sectorCandidate});
 const sectorNames=['studio-premium-history-ui-v1.mjs','studio-sector-history-recovery-candidate-v1.mjs','studio-sector-portal-composition-candidate-v1.mjs'];
 for(const role of ['customer','merchant','admin']){
  const p=path.join(sectorCandidate,role),expected=role==='customer';
  for(const name of sectorNames){
   assert.equal(fs.existsSync(path.join(p,'js/studio-pro',name)),expected);
   assert.ok(!fs.existsSync(path.join(proCandidate,role,'js/studio-pro',name)));
   assert.ok(!fs.existsSync(path.join(publicCandidate,role,'js/studio-pro',name)));
   if(expected){const source=fs.readFileSync(path.join(p,'js/studio-pro',name),'utf8');for(const m of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)){const dep=path.resolve(p,'js/studio-pro',m[1]);assert.ok(dep.startsWith(path.join(p,'js/studio-pro')+path.sep)&&fs.existsSync(dep));}}
  }
  if(expected){const source=fs.readFileSync(path.join(p,'js/studio-account-portal-candidate.js'),'utf8');assert.match(source,/const sectorPreviewEnabled=true;/);new vm.Script(source);}
  assert.doesNotMatch(fs.readFileSync(path.join(p,'sw.js'),'utf8'),/studio-pro\//);
 }
 console.log('STUDIO_SECTOR_PREVIEW_BUILD_OK: isolated opt-in, customer only, no production assets');
 console.log('STUDIO_PRO_PREVIEW_BUILD_OK: default closed, customer only, lazy loading and no precache');
 console.log('STUDIO_EXTRA_UI_BUILD_OK: independent closed default, customer-only candidate assets, lazy import, no startup script or precache');
 console.log('STUDIO_PUBLIC_RELEASE_BUILD_OK: customer-only owner controls and route, Admin-only moderation, default enabled, explicit rollback and no precache');
 console.log('STUDIO_PRIVATE_RELEASE_BUILD_OK: versioned on, explicit off switch, customer-only assets, lazy route, no private sitemap or precache');
}finally{fs.rmSync(root,{recursive:true,force:true});}
