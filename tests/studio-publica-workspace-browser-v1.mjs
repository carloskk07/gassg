import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
let port=process.env.PUBLICA_BROWSER_PORT||'0';
const exe=process.env.CHROME_BIN||['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(c=>spawnSync('which',[c]).status===0);
assert.ok(exe,'Chrome/Chromium required');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-publica-chrome-'));
const document={version:1,theme:'midnight',title:'Minha vitrine',subtitle:'Projeto de teste',blocks:[{type:'text',heading:'Apresentação',body:'Conteúdo da vitrine'}]};
const fixture='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/js/studio-publica-workspace-v1.css"><div id="app"></div><script type="module">import {mountPublicaWorkspace} from "/js/studio-publica-workspace-v1.js"; const owner={id:"a0000000-0000-4000-8000-000000000001",verified:true,sessionKey:"fixture"}, doc='+JSON.stringify(document)+', offerId="b0000000-0000-4000-8000-000000000001", orderId="c0000000-0000-4000-8000-000000000001"; let page=null,orders=[],submitted=null,approved=null;window.actor=owner;window.calls=[];window.approve=()=>{page={...page,approvedRevision:page.pendingRevision,pendingRevision:null,revision:page.revision+1};approved=submitted;};const plan={id:offerId,productKey:"studio_publica_30",currency:"BRL",grossCents:290,durationDays:30,terms:"Condições de teste. Não é uma oferta real.",approvalSha256:"a".repeat(64),policyVersion:"fixture",termsVersion:"fixture"};window.mounted=mountPublicaWorkspace(document.querySelector("#app"),{currentAccount:()=>window.actor,confirmAction:()=>true,invoke:async (body,opts)=>{if(!opts.sessionGuard())throw Error("STALE");calls.push(body);switch(body.action){case "mine":return {pages:page?[page]:[]};case "create":page={id:body.pageId,slug:body.slug,title:body.slug,revision:1,status:"active",approvedRevision:null,pendingRevision:null,views30:0,paidUntil:null,live:false};return page;case "submit":submitted=body.document;page={...page,title:doc.title,revision:page.revision+1,pendingRevision:page.revision+1};return page;case "detail":return {page,pending:page.pendingRevision?submitted:null,approved};case "orders":return {orders};case "catalog":return {offers:[plan]};case "intent":orders=[{orderId,productKey:plan.productKey,durationDays:30,grossCents:290,receiptState:"absent",anchored:false,expiresAt:null}];return {state:"intent_created",orderId,pageId:page.id};case "request":orders[0].anchored=true;orders[0].canRequest=false;if(window.lostResponse)throw Error("TIMEOUT");return {state:"recover"};case "recover":if(window.pauseLookup)await new Promise(ok=>{window.releaseLookup=ok;});if(window.paid){page={...page,live:true,paidUntil:"2030-01-01T00:00:00Z",views30:7};orders[0]={...orders[0],receiptState:"confirmed",expiresAt:page.paidUntil};return {state:"delivered"};}return {state:"payable",pix:{copyPaste:"00020101021253039865802BR6304ABCD",grossCents:290,expiresAt:new Date(Date.now()+120000).toISOString()}};default:throw Error(body.action);}}});</script>';
const files={
 '/js/studio-publica-admin-portal-v1.js':['scripts/studio-publica-admin-portal-v1.js','text/javascript'],
 '/js/studio-publica-admin-v1.js':['scripts/studio-publica-admin-v1.mjs','text/javascript'],
 '/js/studio-publica-admin-v1.css':['scripts/studio-publica-admin-v1.css','text/css'],
 '/js/studio-publica-document-v1.mjs':['scripts/studio-publica-document-v1.mjs','text/javascript'],
 '/js/studio-document-v1.mjs':['scripts/studio-document-v1.mjs','text/javascript'],
 '/js/studio-publica-workspace-v1.js':['scripts/studio-publica-workspace-v1.js','text/javascript'],
 '/js/studio-publica-workspace-v1.css':['scripts/studio-publica-workspace-v1.css','text/css'],
 '/js/qr-generator.js':['js/qr-generator.js','text/javascript'],
 '/ferramentas/publica-document-v1.js':['scripts/studio-publica-document-v1.mjs','text/javascript'],
 '/ferramentas/document-v1.js':['scripts/studio-document-v1.mjs','text/javascript'],
 '/ferramentas/publica-preview-v1.js':['scripts/studio-publica-preview-v1.js','text/javascript'],
 '/ferramentas/publica-preview-v1.css':['scripts/studio-publica-preview-v1.css','text/css']
};
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(fixture);return;}
 const f=files[req.url];if(!f){res.writeHead(404).end();return;}
 let source=fs.readFileSync(path.join(root,f[0]),'utf8');
 if(req.url==='/ferramentas/publica-document-v1.js')source=source.replace("'./studio-document-v1.mjs'","'./document-v1.js'");
 res.writeHead(200,{'Content-Type':f[1],'Cache-Control':'no-store'});res.end(source);
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const chrome=spawn(exe,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
let ws;
try{
 let tabs;
 for(let i=0;i<300;i++){
  if(chrome.exitCode!==null)throw Error('Browser exited during startup: '+chrome.exitCode);
  try{
   if(port==='0'){
    const actual=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];
    if(/^[1-9][0-9]{0,4}$/.test(actual))port=actual;
   }
   if(port!=='0'){
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json();
    tabs=targets.filter(t=>t.type==='page'&&t.webSocketDebuggerUrl);
    if(tabs.length)break;
   }
  }catch{}
  await sleep(100);
 }
 assert.ok(tabs?.length,'Browser did not start');
 ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let n=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const until=async(fn,label)=>{for(let i=0;i<100;i++){try{if(await fn())return;}catch{}await sleep(100);}throw Error(label);};
 const click=text=>ev('(()=>{const n=[...document.querySelectorAll("button")].find(b=>b.textContent.includes('+JSON.stringify(text)+')&&!b.disabled);if(!n)return false;n.click();return true;})()');
 await send('Page.enable');await send('Page.navigate',{url:base});
 await until(()=>ev('window.mounted&&document.body.innerText.includes("Você ainda não possui páginas")'),'workspace failed to mount');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await ev('(()=>{const file=document.querySelector("input[type=file]"),dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(JSON.stringify(document))+'],"projeto.json",{type:"application/json"}));file.files=dt.files;file.dispatchEvent(new Event("change"));})()');
 await until(()=>ev('document.body.innerText.includes("Arquivo carregado")'),'import failed');
 assert.equal(await ev('calls.filter(c=>["create","submit"].includes(c.action)).length'),0,'local import leaked');
 await click('Conferir prévia');await until(()=>ev('!!document.querySelector("dialog[open] iframe")'),'missing preview');
 await click('Fechar');await until(()=>ev('!document.querySelector("dialog[open]")'),'preview close failed');
 await ev('document.querySelector(".tp-local input[maxlength]").value="minha-vitrine";document.querySelector(".tp-consent input").click()');
 assert.equal(await click('Enviar para análise'),true);
 await until(()=>ev('document.body.innerText.includes("Conteúdo enviado para análise")'),'submitted page missing');
 assert.equal(await ev('calls.filter(c=>c.action==="intent").length'),0,'purchase before consent');
 await ev('window.approve()');await click('Atualizar');
 await until(()=>ev('document.body.innerText.includes("Escolher hospedagem")'),'approved offer missing');
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true,'mobile overflow');
 await click('Conferir condições');
 assert.equal(await ev('[...document.querySelectorAll("button")].find(x=>x.textContent.includes("Criar pedido e gerar Pix")).disabled'),true);
 await ev('window.pauseLookup=true;window.lostResponse=true;document.querySelector(".tp-checkout input").click()');await click('Criar pedido e gerar Pix');
 await until(()=>ev('typeof window.releaseLookup==="function"'),'lost request did not recover automatically');
 assert.equal(await click('Consultar pagamento'),false,'second lookup enabled while busy');
 await ev('window.pauseLookup=false;window.releaseLookup()');
 await until(()=>ev('!document.querySelector(".tp-workspace[aria-busy]")&&!!document.querySelector(".tp-pix canvas:not([hidden])")&&document.querySelector(".tp-pix textarea")?.value.includes("000201")'),'automatic QR and copy code missing');
 assert.equal(await ev('calls.filter(c=>c.action==="recover").length'),1);
 assert.equal(await ev('document.body.innerText.includes("Conferir condições")'),false,'duplicate purchase offered');
 assert.equal(await ev('document.querySelector(".tp-pix canvas").getContext("2d").getImageData(0,0,1,1).data[3]'),255,'blank QR canvas');
 assert.equal(await ev('calls.filter(x=>x.action==="intent").length'),1);
 assert.equal(await ev('calls.filter(x=>x.action==="request").length'),1);
 await ev('window.paid=true');assert.equal(await click('Consultar pagamento'),true);
 await until(()=>ev('document.body.innerText.includes("Hospedagem liberada")&&document.body.innerText.includes("No ar")'),'confirmed delivery not reflected');
 assert.equal(await ev('calls.filter(x=>x.action==="request").length'),1,'Pix reissued');
 assert.equal(await ev('document.querySelector(".tp-pix")'),null,'payment data retained after delivery');
 assert.equal(await ev('[...document.querySelectorAll("a")].find(a=>a.href==="https://tamao.com.br/publica/minha-vitrine/")?.textContent'), 'Abrir página publicada');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true,'desktop overflow');
 await ev('window.actor={...window.actor,sessionKey:"changed"};mounted.refresh()');await until(()=>ev('document.querySelector("#app").childElementCount===0'),'session content leak');
 // Exercise the actual Admin portal adapter in the same disposable browser.
 await ev(`(async()=>{
  const app=document.querySelector('#app');
  app.replaceChildren(Object.assign(document.createElement('div'),{className:'admin-main'}));
  window.adminReady=()=>true;window.CHAMA_PORTAL_ROLE='admin';
  window.adminRuntime={session:{user:{id:'d0000000-0000-4000-8000-000000000001',email_confirmed_at:'2025-02-01',is_anonymous:false}},data:{currentAdmin:{admin_role:'finance'}},section:'discovery'};
  window.confirm=()=>true;window.adminAccessToken=async()=>'fixture';
  window.CHAMA_BACKEND={url:'https://edge.invalid',publishableKey:'test'};
  const doc=${JSON.stringify(document)};
  doc.blocks.push({type:'link',url:'https://example.com/',label:'Contato'});
  const page={id:'b0000000-0000-4000-8000-000000000001',slug:'pagina-teste',revision:4,pendingRevision:4,approvedRevision:2,status:'active',reports:[{reason:'privacy',count:1}],reportKey:'a'.repeat(64)};
  window.modCalls=[];
  window.chamaFetch=async(url,opts)=>{
   if(url!=='https://edge.invalid/functions/v1/studio-publica'||opts.headers.Authorization!=='Bearer fixture'||opts.redirect!=='error'||opts.cache!=='no-store')throw Error('wrong endpoint');
   const p=JSON.parse(opts.body);modCalls.push(p);
   switch(p.action){
    case 'queue':return Response.json({pages:page.pendingRevision?[page]:[]});
    case 'review-detail':return Response.json({page,approved:doc,pending:{...doc,title:'Nova versão'}});
    case 'resolve':
     if(window.conflict)return Response.json({error:'REVIEW_STALE'},{status:409});
     page.reports=[];page.reportKey=null;return Response.json(page);
    case 'approve':page.approvedRevision=4;page.pendingRevision=null;page.revision=5;return Response.json(page);
    default:throw Error('unexpected action');
   }
  };
  await import('/js/studio-publica-admin-portal-v1.js');
  window.syncReview=()=>window.tamaoPublicaAdminSync(app);
  syncReview();
 })()`);
 assert.equal(await ev('document.querySelector(".admin-main").childElementCount'),0,'non-superadmin got queue');
 await ev('adminRuntime.data.currentAdmin.admin_role="superadmin"; syncReview()');
 assert.equal(await click('Revisar páginas hospedadas'),true);
 const choose=async()=>{
  await until(()=>click('pagina-teste'),'review list unavailable');
  await until(()=>ev('document.querySelectorAll(".tpr iframe").length===2&&!document.querySelector(".tpr[aria-busy]")'),'missing review comparison');
 };
 await choose();
 assert.equal(await ev('Array.from(document.querySelectorAll(".tpr iframe")).every(f=>f.getAttribute("sandbox")===""&&!f.srcdoc.includes("<a ")&&!f.srcdoc.includes("<script"))'),true,'preview allows navigation');
 assert.equal(await ev('document.querySelector(".tpr-version details p")?.textContent'),'https://example.com/');
 assert.equal(await ev('document.body.innerText.includes("Aprovar esta versão")'),false,'approval despite report');
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true,'desktop review overflow');
 await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
 await until(()=>ev('!!document.querySelector("link[data-publica-admin]")?.sheet&&document.documentElement.scrollWidth<=innerWidth'),'mobile review overflow');
 await ev('window.conflict=true');
 assert.equal(await click('Encerrar denúncias'),true);
 await until(()=>ev('!document.querySelector(".tpr iframe")&&document.body.innerText.includes("denúncias mudaram")'),'stale review remained visible');
 await ev('window.conflict=false');await click('Atualizar fila');await choose();
 await click('Encerrar denúncias');
 await until(()=>ev('document.body.innerText.includes("Denúncias encerradas.")'),'review reports not resolved');
 assert.equal(await ev('modCalls.filter(p=>p.action==="resolve").every(p=>p.expectedRevision===4&&p.snapshotRevision===2&&p.reportKey==="a".repeat(64))'),true);
 await choose();assert.equal(await click('Aprovar esta versão'),true);
 await until(()=>ev('document.body.innerText.includes("Versão aprovada.")'),'moderation did not complete');
 assert.equal(await ev('modCalls.filter(p=>p.action==="approve"&&p.expectedRevision===4&&p.snapshotRevision===4&&!p.actor).length'),1);
 await ev('adminRuntime.data.currentAdmin.admin_role="finance"; syncReview()');
 assert.equal(await ev('document.querySelector(".admin-main").childElementCount'),0,'role change retained review');
 console.log('PUBLICA_ADMIN_BROWSER_OK: role, version comparison, inert links, report conflict, approval, desktop/mobile and access removal');
 console.log('STUDIO_PUBLICA_BROWSER_OK: private file import, preview, consent, moderation state, plans, Pix QR, confirmation, responsive layout and session isolation; simulated API only.');
}finally{ws?.close();chrome.kill();server.close();await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true});}catch{}}
