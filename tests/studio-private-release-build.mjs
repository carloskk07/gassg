import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {buildLivePortals} from '../scripts/build-live-portals.mjs';
import {studioPrivateEnabled} from '../scripts/build-studio-account-assets.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-release-'));
const env={CHAMA_CUSTOMER_ORIGIN:'https://tamao.com.br',CHAMA_MERCHANT_ORIGIN:'https://parceiro.tamao.com.br',CHAMA_ADMIN_ORIGIN:'https://admin.tamao.com.br',CHAMA_TURNSTILE_SITE_KEY:'0x4AAAAAAFNKDvnzxtYQ9WM2',CHAMA_SOURCE_SHA:'studio-release-contract'};
const modules=['studio-document-v1.js','studio-account-controller-v1.js','studio-account-workspace-v1.js','studio-account-portal-candidate.js','studio-account-route-v1.js'];
try{
 const off=path.join(root,'off'),on=path.join(root,'on');
 assert.equal(studioPrivateEnabled({}),true);
 assert.equal(studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'1'}),true);
 assert.equal(studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'0'}),false);
 assert.throws(()=>studioPrivateEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'unknown'}));
 buildLivePortals({...env,TAMAO_STUDIO_PRIVATE_ENABLED:'0'},{outputRoot:off});
 buildLivePortals(env,{outputRoot:on});
 for(const [dir,enabled] of [[off,false],[on,true]]){
  for(const role of ['customer','merchant','admin']){
   const base=path.join(dir,role),expected=enabled&&role==='customer';
   const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
   assert.equal(html.includes('href="#studio"'),expected,role+' menu gate');
   for(const name of modules)assert.equal(fs.existsSync(path.join(base,'js',name)),expected,role+' '+name);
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
 console.log('STUDIO_PRIVATE_RELEASE_BUILD_OK: versioned on, explicit off switch, customer-only assets, lazy route, no private sitemap or precache');
}finally{fs.rmSync(root,{recursive:true,force:true});}
