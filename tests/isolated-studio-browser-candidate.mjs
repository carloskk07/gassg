import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startOwnerLocalDemo} from '../scripts/owner-local-demo-server.mjs';

export async function testStudioBrowser({base,anon,a,b,sql,q}){
 assert.equal(process.env.CI,'true');assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE,'1');
 assert.equal(base,'http://127.0.0.1:54321');
 const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 const sdkUrl='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
 const sdk=execFileSync('curl',['--fail','--silent','--show-error','--location','--retry','3','--connect-timeout','10','--max-time','60',sdkUrl],{maxBuffer:8*1024*1024,timeout:240000});
 assert.equal('sha384-'+createHash('sha384').update(sdk).digest('base64'),'sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok');
 const demo=await startOwnerLocalDemo({api:base,anon,customer:a,merchant:b,admin:b});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-browser-'));
 const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
 const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--window-size=1280,900','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
 let ws;
 try{
  let target;
  for(let i=0;i<100&&!target;i++){try{const port=fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];target=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json())).find(t=>t.type==='page');}catch{}if(!target)await sleep(200);}
  assert.ok(target,'Chrome unavailable');ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('CDP connection timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(timer);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
  let acceptDialog=true;
  let seq=0;const pending=new Map();
  const send=(method,params={})=>new Promise((ok,fail)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},30000);pending.set(id,{ok,fail,timer});ws.send(JSON.stringify({id,method,params}));});
  ws.addEventListener('message',event=>{
   const m=JSON.parse(String(event.data));
   if(m.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:acceptDialog}).catch(()=>{});
   if(m.method==='Fetch.requestPaused'){
    const req=m.params.request,url=new URL(req.url),requestId=m.params.requestId;
    if(req.url===sdkUrl&&req.method==='GET'){void send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/javascript; charset=utf-8'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Cache-Control',value:'no-store'}],body:sdk.toString('base64')}).catch(()=>{});return;}
    const allowed=url.protocol==='http:'&&url.hostname==='127.0.0.1'&&['4179','4180','4181','54321'].includes(url.port);
    void send(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId}:{requestId,errorReason:'BlockedByClient'}).catch(()=>{});
   }
   const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.fail(Error(m.error.message)):p.ok(m.result);
  });
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error('Studio browser evaluation failed: '+r.exceptionDetails.text);return r.result?.value;};
  async function wait(expression,label){for(let i=0;i<240;i++){try{if(await ev(expression))return;}catch{}await sleep(250);}throw Error('Studio browser timeout '+label);}
  const find=label=>'[...document.querySelectorAll("#studio-account-root button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
  async function click(label){const f=find(label);await wait('!!('+f+')&&!('+f+').disabled&&!('+f+').hidden',label);await ev('('+f+').click()');}
  const contains=t=>'document.querySelector("#studio-account-root")?.innerText.includes('+JSON.stringify(t)+')';
  await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'http*://*',requestStage:'Request'}]});
  await send('Page.navigate',{url:'http://127.0.0.1:4179/#club'});
  await wait('typeof liveReady==="function"&&liveReady()','existing customer session');
  assert.equal(await ev('liveRuntime.session.user.id'),a.id);
  // Enable only the role in this already authenticated disposable customer browser.
  // Enter through the actual navigation added by the release asset writer.
  await ev("globalThis.CHAMA_PORTAL_ROLE='customer'");
  await wait('!!document.querySelector(\'a[href="#studio"]\')','Studio account menu');
  await ev("document.querySelector('a[href=\"#studio\"]').click()");
  await wait('location.hash==="#studio"&&!!document.querySelector("#studio-account-root")','real Studio route');
  await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'loaded');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),'Edge CI');
  assert.equal(await ev('document.querySelectorAll("[data-model]").length'),5);
  const revisionBeforeModel=sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid");
  acceptDialog=false;await ev("document.querySelector('[data-model=resume]').click()");
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),'Edge CI');
  acceptDialog=true;await ev("document.querySelector('[data-model=resume]').click()");
  await wait(contains('Modelo aplicado.'),'editable outline');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),'');
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),revisionBeforeModel);
  await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'restore saved version after model');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),'Edge CI');
  for(const width of [360,390,1280]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
   await wait('innerWidth==='+width,'viewport');
   assert.ok(await ev('document.querySelector("#studio-account-root").scrollWidth<=innerWidth+1'),'workspace overflow '+width);
  }
  await ev("(()=>{const e=document.querySelector('#studio-account-root select');e.value='midnight';e.dispatchEvent(new Event('change',{bubbles:true}))})()");
  assert.equal(await ev('document.querySelector("#studio-account-root [data-theme=midnight]").style.backgroundColor'),'rgb(14, 22, 38)');
  const title='Criação privada Chrome CI';
  await ev("(()=>{const e=document.querySelector('#studio-account-root input');e.value="+JSON.stringify(title)+";e.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await click('Salvar na conta');await wait(contains('Criação salva. Continua privada.'),'save confirmation');
  assert.equal(sql("select draft->>'title' from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),title);
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where published_document is not null"),'0');
  // Commit then drop the acknowledgement: retry must replay exactly one revision.
  await ev("(()=>{const original=globalThis.chamaFetch;let dropped=false;globalThis.chamaFetch=async(input,init,...rest)=>{const res=await original(input,init,...rest);if(!dropped&&String(input).endsWith('/functions/v1/studio-private')&&JSON.parse(init?.body||'{}').action==='save'){if(!res.ok)throw Error('Local write rejected');dropped=true;throw Error('Synthetic lost ACK after commit')}return res;}})()");
  const retryTitle='Criação com confirmação interrompida CI';
  await ev("(()=>{const e=document.querySelector('#studio-account-root input');e.value="+JSON.stringify(retryTitle)+";e.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await click('Salvar na conta');await wait(contains('Salvamento sem confirmação'),'lost ACK');
  assert.equal(await ev('document.querySelector("#studio-account-root input").disabled'),true);
  const revision=sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid");
  assert.equal(sql("select draft->>'title' from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),retryTitle);
  await click('Tentar o mesmo salvamento');await wait(contains('Criação salva. Continua privada.'),'exact replay');
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),revision);
  assert.equal(await ev('document.querySelector("#studio-account-root input").disabled'),false);
  // The actual opt-in build mounts the extra UI lazily beside the free editor.
  // Do not call the extra Edge here: its receipt-gated persistence is proved
  // separately in the real extra Auth/Edge integration, with disposable grants.
  await wait('!!document.querySelector(".studio-extra-access")','candidate extra access');
  assert.equal(await ev('!!document.querySelector(".studio-extra-workspace")'),false);
  await ev("(()=>{const original=globalThis.chamaFetch;globalThis.extraRouteCalls=0;globalThis.chamaFetch=async(input,init,...rest)=>{if(String(input).endsWith('/functions/v1/studio-extra'))globalThis.extraRouteCalls++;return original(input,init,...rest);};})()");
  await click('Abrir biblioteca adicional');
  await wait('!!document.querySelector(".studio-extra-workspace")','lazy extra mount');
  assert.equal(await ev('globalThis.extraRouteCalls'),0);
  assert.equal(await ev('document.querySelector(".studio-free-workspace input").value'),retryTitle);
  await click('Novo projeto');
  await ev("(()=>{const e=document.querySelector('.studio-extra-workspace input');e.value='Projeto adicional local CI';e.dispatchEvent(new Event('input',{bubbles:true}));})()");
  assert.equal(await ev('globalThis.tamaoStudioAccountHasUnsaved()'),true);
  acceptDialog=false;await ev("go('club')");
  await wait('location.hash==="#studio"&&document.querySelector(".studio-extra-workspace input")?.value==="Projeto adicional local CI"','cancel extra-only unsaved navigation');
  assert.equal(await ev('document.querySelector(".studio-free-workspace input").value'),retryTitle);
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),revision);
  assert.equal(await ev('globalThis.extraRouteCalls'),0);
  acceptDialog=true;await ev("go('club')");
  await wait('location.hash==="#club"&&!document.querySelector("#studio-account-root")','private route teardown');
  assert.equal(await ev('!!document.querySelector(".studio-extra-workspace")'),false);
  assert.equal(await ev('globalThis.tamaoStudioAccountHasUnsaved()'),false);
  console.log('STUDIO_EXTRA_CUSTOMER_ROUTE_OK: real disposable customer route, lazy mount, no extra API call, free revision preserved, cancel and discard navigation');
  await ev("go('studio')");
  await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'reopen from actual route');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  // Cancel a route change with an unsaved edit, then explicitly discard.
  const unsaved='Edição local não salva CI';
  await ev("(()=>{const e=document.querySelector('#studio-account-root input');e.value="+JSON.stringify(unsaved)+";e.dispatchEvent(new Event('input',{bubbles:true}))})()");
  acceptDialog=false;await ev("go('club')");
  await wait('location.hash==="#studio"&&document.querySelector("#studio-account-root input")?.value==='+JSON.stringify(unsaved),'cancel unsaved navigation');
  acceptDialog=true;await ev("go('club')");
  await wait('location.hash==="#club"&&!document.querySelector("#studio-account-root")','confirmed discard');
  await ev("go('studio')");await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'reopen persisted version');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  // Simulate the lifecycle of a history-restored document. Private content
  // must be removed on pagehide and re-opened through a fresh account read.
  const historyRevision=sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid");
  await ev("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))");
  assert.equal(await ev("document.querySelector('#studio-account-root').children.length"),0);
  await ev("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))");
  await click('Abrir minha criação');
  await wait(contains('Criação recuperada.'),'history-restored Studio');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),historyRevision);
  // Delay the first readiness response, leave the route and return. The
  // obsolete response cannot remount or erase the newly loaded editor.
  await ev("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))");
  await ev("(()=>{const original=globalThis.chamaFetch;let held=false;globalThis.chamaFetch=async(input,init,...rest)=>{const res=await original(input,init,...rest);if(!held&&String(input).endsWith('/functions/v1/studio-private')&&JSON.parse(init?.body||'{}').action==='mine'){held=true;await new Promise(resolve=>{globalThis.releaseOldStudioRead=resolve});}return res;};})()");
  await ev("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))");
  await wait("typeof globalThis.releaseOldStudioRead==='function'",'held readiness response');
  await ev("go('club')");
  await wait('location.hash==="#club"&&!document.querySelector("#studio-account-root")','leave pending Studio');
  await ev("go('studio')");
  await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'fresh Studio readiness');
  await ev("globalThis.releaseOldStudioRead()");
  await sleep(300);
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),historyRevision);
  // Import is a purely local restoration of a validated exported document.
  // File selection is simulated in the disposable browser, without filesystem
  // access or network writes. The reserved slug and saved revision stay intact.
  const imported={version:1,theme:'ocean',title:'Projeto restaurado CI',subtitle:'Recuperado de arquivo',blocks:[{type:'text',heading:'Sobre',body:'Texto restaurado'}]};
  const importFile=async value=>ev("(()=>{const e=document.querySelector('#studio-account-root input[type=file]');const transfer=new DataTransfer();transfer.items.add(new File(["+JSON.stringify(value)+"],'projeto.json',{type:'application/json'}));e.files=transfer.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()");
  const beforeImportRevision=sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid");
  await importFile(JSON.stringify({...imported,owner:'not allowed'}));
  await wait(contains('Arquivo inválido'),'strict import schema');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  await importFile(' '.repeat(65537));
  await wait(contains('até 64 KB'),'bounded import');
  acceptDialog=false;await importFile(JSON.stringify(imported));
  await wait("!"+find('Importar projeto editável')+".disabled",'declined import');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  acceptDialog=true;await importFile(JSON.stringify(imported));
  await wait(contains('Projeto importado.'),'valid import');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),imported.title);
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),beforeImportRevision);
  assert.equal(sql("select draft->>'title' from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),retryTitle);
  await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'restore saved creation after import');
  assert.equal(await ev('document.querySelector("#studio-account-root input").value'),retryTitle);
  // The local HTML download is the same safe document renderer, not a
  // publication request. Intercept only the local Blob and download click.
  const exportRevision=sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid");
  await ev("(()=>{const original=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;globalThis.studioExportBlobs=[];globalThis.studioExportNames=[];URL.createObjectURL=function(blob){globalThis.studioExportBlobs.push(blob);return original.call(URL,blob)};HTMLAnchorElement.prototype.click=function(){if(this.download){globalThis.studioExportNames.push(this.download);return;}return click.call(this)};globalThis.restoreStudioExport=()=>{URL.createObjectURL=original;HTMLAnchorElement.prototype.click=click;delete globalThis.studioExportBlobs;delete globalThis.studioExportNames;};})()");
  try{
   acceptDialog=false;await click('Baixar página HTML');
   assert.equal(await ev('globalThis.studioExportBlobs.length'),0);
   acceptDialog=true;await click('Baixar página HTML');
   await wait(contains('Arquivo HTML preparado.'),'local HTML export');
   assert.equal(await ev('globalThis.studioExportNames[0]'),'pagina-tamao.html');
   const exported=await ev('globalThis.studioExportBlobs[0].text()');
   assert.match(exported,/<!doctype html>/i);
   assert.ok(exported.includes(retryTitle));
   assert.match(exported,/noindex,nofollow/);
   assert.match(exported,/Content-Security-Policy/);
   assert.doesNotMatch(exported,/<script\b|<iframe\b|<form\b/i);
   assert.ok(!exported.includes(a.id));
   await click('Baixar projeto editável');
   assert.equal(await ev('globalThis.studioExportNames[1]'),'projeto-tamao.json');
   const editable=JSON.parse(await ev('globalThis.studioExportBlobs[1].text()'));
   assert.equal(editable.title,retryTitle);
   assert.deepEqual(Object.keys(editable).sort(),['blocks','subtitle','theme','title','version']);
  }finally{await ev('globalThis.restoreStudioExport()');}
  assert.equal(sql("select revision from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),exportRevision);
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid and published_document is not null"),'0');
  const reserved=await ev('document.querySelectorAll("#studio-account-root input")[1].value');
  assert.ok(reserved);
  acceptDialog=false;await click('Excluir criação');
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),'1');
  acceptDialog=true;await click('Excluir criação');await wait(contains('Criação excluída da conta.'),'confirmed deletion');
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),'0');
  assert.match(await ev("document.querySelector('#studio-save-help').textContent"),/Informe um título/);
  await ev("(()=>{const [title,slug]=document.querySelectorAll('#studio-account-root input');title.value='João — Criação Premium';title.dispatchEvent(new Event('input',{bubbles:true}));slug.value='A b';slug.dispatchEvent(new Event('input',{bubbles:true}));})()");
  assert.equal(await ev(find('Salvar na conta')+'.disabled'),true);
  assert.equal(await ev("document.querySelectorAll('#studio-account-root input')[1].getAttribute('aria-invalid')"),'true');
  assert.match(await ev("document.querySelector('#studio-save-help').textContent"),/endereço válido/);
  await click('Sugerir endereço pelo título');
  assert.equal(await ev("document.querySelectorAll('#studio-account-root input')[1].value"),'joao-criacao-premium');
  assert.equal(await ev(find('Salvar na conta')+'.disabled'),false);
  assert.match(await ev("document.querySelector('#studio-save-help').textContent"),/Isso não publica/);
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),'0');
  await ev("(()=>{const [title,slug]=document.querySelectorAll('#studio-account-root input');title.value='Nova criação Chrome CI';title.dispatchEvent(new Event('input',{bubbles:true}));slug.value="+JSON.stringify(reserved)+";slug.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await click('Salvar na conta');await wait(contains('Criação salva. Continua privada.'),'create replacement after deletion');
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where owner_id="+q(a.id)+"::uuid"),'1');

  console.log('STUDIO_PRIVATE_BROWSER_OK: actual existing customer session, Chrome workspace, real Edge save, private persisted document, responsive widths, teardown');
 }finally{ws?.close();child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(2000)]);if(child.exitCode===null)child.kill('SIGKILL');await demo.close();fs.rmSync(dir,{recursive:true,force:true});}
}
