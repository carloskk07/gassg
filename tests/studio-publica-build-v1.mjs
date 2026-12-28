// Compile actual portal bundles in disposable directories. No production config.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {buildLivePortals} from '../scripts/build-live-portals.mjs';
import {studioPublicaUiEnabled} from '../scripts/build-studio-account-assets.mjs';
import {STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
import {PUBLICA_TOOLS} from '../scripts/studio-publica-document-v1.mjs';
// Exercise the actual email options and a fresh page without the first tab's JS.
async function checkPublicaLogin(read,boot,enabled){
 const origin='https://tamao.com.br',sent=[];
 let session=null;
 const auth={
  getSession:async()=>({data:{session}}),
  signInWithOtp:async({options})=>{sent.push(options);return {};},
  updateUser:async(_,options)=>{sent.push(options);return {data:{}};}
 };
 const ctx=vm.createContext({
  document:{readyState:'loading',addEventListener(){}},URL,Intl,location:{origin},
  liveRuntime:{client:{auth}},customerOriginSafe:()=>true,
  chamaTurnstile:{challenge:async()=>'fixture'},tamaoPublicaLoginPending:()=>enabled
 });
 vm.runInContext(read('js/welcome-bonus.js')+'\n'+read('js/customer-registration-deferred.js'),ctx);
 const email='cliente@example.invalid',profile={fullName:'Cliente Teste',phone:'51999999999'};
 await ctx.tamaoClubSendAccess(email);
 await ctx.tamaoRegisterIdentifiedAccount(email,profile);
 await ctx.tamaoClubSendAccess(email,{returnToCheckout:true});
 await ctx.tamaoRegisterIdentifiedAccount(email,{...profile,returnToSponsor:true});
 session={user:{is_anonymous:true}};
 await ctx.tamaoRegisterIdentifiedAccount(email,profile);
 const target=origin+(enabled?'/?publica=1':'/?entrada=clube');
 assert.deepEqual(sent.map(o=>o?.emailRedirectTo),[target,target,origin+'/?entrada=pedido',origin+'/?entrada=marca',enabled?target:undefined]);
 assert.deepEqual(sent.slice(0,4).map(o=>o.shouldCreateUser),[false,true,false,true]);
 const location=new URL(sent[0].emailRedirectTo),destinations=[];
 const tab=vm.createContext({URLSearchParams,location,go:r=>destinations.push(r)});
 const start=boot.indexOf('function tamaoPublicEntryIntent(){'),end=boot.indexOf('let renderLock=false;',start);
 assert.ok(start>=0&&end>start);
 vm.runInContext(boot.slice(start,end),tab);
 location.hash='#access_token=fixture';
 assert.equal(tab.tamaoPublicEntryRoute(),false);
 assert.equal(location.hash,'#access_token=fixture');
 location.hash='';
 assert.equal(tab.tamaoPublicEntryRoute(),true);
 assert.deepEqual(destinations,[enabled?'studio':'club']);
 const sku='studio_micro_calcular_porcentagem';
 ctx.tamaoPublicaLoginPending=()=>false;
 ctx.tamaoStudioPurchaseReturn=()=>sku;
 session=null;
 await ctx.tamaoClubSendAccess(email);
 await ctx.tamaoRegisterIdentifiedAccount(email,profile);
 await ctx.tamaoClubSendAccess(email,{returnToSponsor:true});
 assert.deepEqual(sent.slice(-3).map(o=>o.emailRedirectTo),[origin+'/?pacote='+sku,origin+'/?pacote='+sku,origin+'/?entrada=marca']);
 location.search='?pacote='+sku;
 assert.equal(tab.tamaoPublicEntryRoute(),true);
 assert.equal(destinations.at(-1),'studio');
 location.search+='&pacote='+sku;
 assert.equal(tab.tamaoPublicEntryRoute(),false);
 location.search='?publica=1';
 location.hash='#club';
 assert.equal(tab.tamaoPublicEntryRoute(),false);
 location.hash='';
 assert.equal(tab.tamaoPublicEntryRoute(),enabled);
 for(const query of ['?publica=1&publica=1','?publica=1&pacote=studio_micro_example','?publica=https://example.invalid']){
  location.search=query;
  assert.equal(tab.tamaoPublicEntryRoute(),false);
 }
}
const env={
 CHAMA_CUSTOMER_ORIGIN:'https://tamao.com.br',CHAMA_MERCHANT_ORIGIN:'https://parceiro.tamao.com.br',CHAMA_ADMIN_ORIGIN:'https://admin.tamao.com.br',
 CHAMA_TURNSTILE_SITE_KEY:'1x00000000000000000000AA',CHAMA_ALLOW_TEST_TURNSTILE:'1',CHAMA_SOURCE_SHA:'ci-publica-isolation'
};
const gates={TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'1',TAMAO_STUDIO_PUBLICA_UI:'1'};
assert.equal(studioPublicaUiEnabled({}),true);
assert.equal(studioPublicaUiEnabled({TAMAO_STUDIO_PUBLICA_UI:'0'}),false);
assert.equal(studioPublicaUiEnabled({TAMAO_STUDIO_PRIVATE_ENABLED:'0'}),false);
assert.equal(studioPublicaUiEnabled({TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'0'}),false);
assert.throws(()=>studioPublicaUiEnabled({TAMAO_STUDIO_PUBLICA_UI:'1',TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'0'}));
assert.throws(()=>studioPublicaUiEnabled({...gates,TAMAO_STUDIO_PRIVATE_ENABLED:'0'}));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'publica-build-'));
try{
 for(const enabled of [false,true]){
  const out=path.join(tmp,enabled?'released':'rollback');
  const portals=buildLivePortals(enabled?env:{...env,TAMAO_STUDIO_PUBLICA_UI:'0',TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'0'},{outputRoot:out});
  assert.equal(portals.length,3);
  for(const {role,path:dir} of portals){
   const has=file=>fs.existsSync(path.join(dir,file));
   const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
   const customer=role==='customer',admin=role==='admin',boot=read('js/bootstrap.js');
   const routes=JSON.parse(read('_routes.json')).include;
   assert.equal(routes.includes('/publica/*'),enabled&&customer);
   assert.equal(routes.includes('/criacao/*'),customer);
   assert.equal(boot.includes('tamaoPublicaAdminSync'),enabled&&admin);
   assert.equal(has('js/studio-publica-admin-v1.js'),enabled&&admin);
   assert.equal(has('js/studio-publica-admin-v1.css'),enabled&&admin);
   assert.equal(has('js/studio-publica-workspace-v1.js'),enabled&&customer);
   assert.equal(has('js/studio-publica-workspace-v1.edit.js'),enabled&&customer);
   assert.equal(read('index.html').includes('class="tamao-account-entry" href="/?publica=1#studio"'),enabled&&customer);
   if(customer){
    await checkPublicaLogin(read,boot,enabled);
    assert.equal(read('js/studio-account-route-v1.js').includes('const publicaEnabled=true;'),enabled);
    const offered=[];
    for(const path of STUDIO_TOOL_SLUGS){
     const html=read(path+'/index.html'),matches=html.match(/id="ts-publica-offer"/g)||[];
     assert.ok(matches.length<=1,path+' duplicate hosting disclosure');
     if(!matches.length){assert.ok(!html.includes('ts-host-next'),path+' stray hosting pitch');continue;}
     offered.push(path);
     for(const price of ['R$ 2,90','R$ 6,90','R$ 24,90'])assert.ok(html.includes(price),path+' '+price);
     assert.ok(html.includes('Sem renovação automática')&&html.includes('verificação técnica é gratuita')&&html.includes('devolução integral do Pix'));
     assert.ok(html.includes('href="/?publica=1#studio" target="_blank" rel="noopener noreferrer"'));
    }
    assert.deepEqual(offered.sort(),enabled?PUBLICA_TOOLS.map(slug=>'ferramentas/'+slug).sort():[]);
    assert.ok(read('ferramentas/publica-preview-v1.js').includes('const publicaHostingUi='+enabled+';'));
    assert.ok(read('js/studio-account-portal-candidate.js').includes('const publicaEnabled='+enabled+';'));
   }
   if(admin&&enabled){
    new vm.Script(boot);
    assert.ok(read('js/studio-publica-admin-v1.js').includes("'./studio-publica-document-v1.js'"));
    assert.ok(read('js/studio-publica-document-v1.js').includes("'./studio-document-v1.js'"));
    assert.ok(has('js/studio-document-v1.js'));
   }
  }
 }
 console.log('PUBLICA_BUILD_OK: released and rollback customer, merchant and Admin bundles isolated, free route preserved');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
