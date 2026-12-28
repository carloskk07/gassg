import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {writeStudioToolPages} from '../scripts/build-studio-tool-pages.mjs';
import {PUBLICA_TOOLS} from '../scripts/studio-publica-document-v1.mjs';
const root=path.resolve(import.meta.dirname,'..');
let port=process.env.PUBLICA_BROWSER_PORT||'0';
const exe=process.env.CHROME_BIN||['google-chrome','google-chrome-stable','chromium','chromium-browser'].find(c=>spawnSync('which',[c]).status===0);
assert.ok(exe,'Chrome/Chromium required');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-publica-chrome-'));
const site=path.join(profile,'test-site'),downloads=path.join(profile,'test-downloads');
fs.mkdirSync(downloads);
writeStudioToolPages(site,{indexing:true,publicaEnabled:true});
const document={version:1,theme:'midnight',title:'Minha vitrine',subtitle:'Projeto de teste',blocks:[{type:'text',heading:'Apresentação',body:'Conteúdo da vitrine'}]};
const fixture='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/js/studio-publica-workspace-v1.css"><div id="app"></div><script type="module">import {mountPublicaWorkspace} from "/js/studio-publica-workspace-v1.js"; const owner={id:"a0000000-0000-4000-8000-000000000001",verified:true,sessionKey:"fixture"}, doc='+JSON.stringify(document)+', offerId="b0000000-0000-4000-8000-000000000001", orderId="c0000000-0000-4000-8000-000000000001"; let page=null,orders=[],submitted=null,approved=null;window.actor=owner;window.calls=[];window.installPrepaid=(order,p,submittedCopy)=>{orders=order?[order]:[];page=p;submitted=submittedCopy;approved=null;plan.termsVersion=plan.policyVersion="publica-20261228-v2";};window.approve=()=>{page={...page,approvedRevision:page.pendingRevision,pendingRevision:null,revision:page.revision+1};approved=submitted;};const plan={id:offerId,productKey:"studio_publica_30",currency:"BRL",grossCents:290,durationDays:30,terms:"Condições de teste. Não é uma oferta real.",approvalSha256:"a".repeat(64),policyVersion:"fixture",termsVersion:"fixture"};window.mounted=mountPublicaWorkspace(document.querySelector("#app"),{currentAccount:()=>window.actor,confirmAction:()=>true,invoke:async (body,opts)=>{if(!opts.sessionGuard())throw Error("STALE");calls.push(body);switch(body.action){case "mine":return {pages:page?[page]:[]};case "create":page={id:body.pageId,slug:body.slug,title:body.slug,revision:1,status:"active",approvedRevision:null,pendingRevision:null,views30:0,paidUntil:null,live:false};return page;case "submit":submitted=body.document;window.fixData=null;page={...page,needsCorrection:false,title:doc.title,revision:page.revision+1,pendingRevision:page.revision+1};return page;case "detail":return {page,pending:page.pendingRevision?submitted:null,approved,feedback:window.fixData||null};case "discard-fix":window.fixData={...window.fixData,copy:null,until:null};return {removed:true};case "orders":return {orders};case "catalog":return {offers:[plan]};case "contract":return {...plan,orderId,pageId:page.id,slug:page.slug,createdAt:new Date().toISOString(),approvalSha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(plan.terms))),x=>x.toString(16).padStart(2,"0")).join("")};case "intent":orders=[{orderId,productKey:plan.productKey,durationDays:30,grossCents:290,receiptState:"absent",anchored:false,expiresAt:null}];return {state:"intent_created",orderId,pageId:page.id};case "request":orders[0].anchored=true;orders[0].canRequest=false;if(window.lostResponse)throw Error("TIMEOUT");return {state:"recover"};case "recover":if(window.pauseLookup)await new Promise(ok=>{window.releaseLookup=ok;});if(window.returnFromBank){page={...page,checkoutLocked:true,reviewPaid:true};orders[0]={...orders[0],receiptState:"confirmed"};return {state:"payment_confirmed"};}if(window.paid){page={...page,live:true,paidUntil:"2030-01-01T00:00:00Z",views30:7};orders[0]={...orders[0],receiptState:"confirmed",expiresAt:page.paidUntil};return {state:"delivered"};}return {state:"payable",pix:{copyPaste:"00020101021253039865802BR6304ABCD",grossCents:290,expiresAt:new Date(Date.now()+120000).toISOString()}};default:throw Error(body.action);}}});</script>';
const files={
 '/js/studio-publica-admin-portal-v1.js':['scripts/studio-publica-admin-portal-v1.js','text/javascript'],
 '/js/studio-publica-admin-v1.js':['scripts/studio-publica-admin-v1.mjs','text/javascript'],
 '/js/studio-publica-admin-v1.css':['scripts/studio-publica-admin-v1.css','text/css'],
 '/js/studio-publica-document-v1.mjs':['scripts/studio-publica-document-v1.mjs','text/javascript'],
 '/js/studio-document-v1.mjs':['scripts/studio-document-v1.mjs','text/javascript'],
 '/js/studio-publica-workspace-v1.js':['scripts/studio-publica-workspace-v1.js','text/javascript'],
 '/js/studio-publica-workspace-v1.edit.js':['scripts/studio-publica-workspace-v1.edit.js','text/javascript'],
 '/js/studio-publica-workspace-v1.css':['scripts/studio-publica-workspace-v1.css','text/css'],
 '/js/qr-generator.js':['js/qr-generator.js','text/javascript']
};
// Run the customer route and hosting portal together with a disposable login.
// Only the unrelated private editor and the remote service are substituted.
const hostingFixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/public-ux.css"><style>*{box-sizing:border-box}body{font:16px system-ui;margin:0}</style>
<a class="tamao-account-entry" href="#studio">Editor</a><main id="app"></main>
<script>
 window.CHAMA_PORTAL_ROLE='customer';window.route=()=>location.hash.slice(1);window.go=r=>{location.hash=r;};
 window.liveRuntime={status:'guest',session:null};window.liveReady=()=>liveRuntime.status==='ready';
 window.customerOriginSafe=()=>true;window.updatePublicPageIdentity=()=>{};window.shell=s=>s;window.lookups=[];
 window.liveInvoke=async(name,b,options)=>{
  if(!options.sessionGuard()||b.action!=='mine')throw Error('unexpected call');
  lookups.push(name);return name==='studio-private'?{source:'studio_private_v1'}:{pages:[]};
 };
 window.render=()=>{
  const app=document.querySelector('#app');
  if(!tamaoStudioPrivateRender(app,route()))app.replaceChildren();
 };
 window.addEventListener('hashchange',render);
</script><script src="/js/studio-account-route-v1.js"></script><script>render()</script>`;
const server=http.createServer((req,res)=>{
 if(['/?publica=1','/?publica=1&source=fixture','/?publica=1&publica=1','/?publica=1&pacote=studio_micro_example'].includes(req.url)){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(hostingFixture);return;
 }
 if(req.url==='/css/public-ux.css'){
  res.writeHead(200,{'Content-Type':'text/css; charset=utf-8'});res.end(fs.readFileSync(path.join(root,'css/public-ux.css')));return;
 }
 if(['/js/studio-account-route-v1.js','/js/studio-account-portal-candidate.js'].includes(req.url)){
  const routeSource=fs.readFileSync(path.join(root,'scripts',path.basename(req.url)),'utf8');
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(routeSource.replace('const publicaEnabled=false;','const publicaEnabled=true;'));return;
 }
 if(req.url==='/js/studio-account-workspace-v1.js'){
  res.writeHead(200,{'Content-Type':'text/javascript'});res.end('export const mountStudioAccountWorkspace=()=>({dispose(){},sync(){},hasUnsaved:()=>false})');return;
 }
 if(req.url==='/'||req.url.startsWith('/?publica=1')){
  if(req.url!=='/'&&!/^\/\?publica=1&publicaTransfer=[a-f0-9-]{36}$/.test(req.url)){res.writeHead(400).end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fixture);return;}
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(/^\/ferramentas\/(?:[\w-]+\/)*(?:[\w-]+\.(?:js|css))?$/.test(pathname)){
  const file=path.join(site,pathname,pathname.endsWith('/')?'index.html':'');
  if(!fs.existsSync(file)){res.writeHead(404).end();return;}
  const type=pathname.endsWith('.js')?'text/javascript':pathname.endsWith('.css')?'text/css':'text/html';
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});res.end(fs.readFileSync(file));return;
 }
 const f=files[req.url];if(!f){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':f[1],'Cache-Control':'no-store'});res.end(fs.readFileSync(path.join(root,f[0])));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const chrome=spawn(exe,['--headless','--disable-popup-blocking','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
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
 // Real canvas JPEGs. Use high entropy for a deterministic oversized album.
 const photoCheck=await ev(`(async()=>{
  const {preparePublicaCopy}=await import('/ferramentas/publica-preview-v1.js');
  const {publicationDocument,publicationStorageBytes,PUBLICA_MAX_BYTES}=await import('/ferramentas/publica-document-v1.js');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const small=canvas.toDataURL('image/jpeg',.8);
  canvas.width=900;canvas.height=800;
  const pixels=ctx.createImageData(canvas.width,canvas.height);
  let state=42;
  for(let i=0;i<pixels.data.length;i++){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   pixels.data[i]=i%4===3?255:state>>>24;
  }
  ctx.putImageData(pixels,0,0);
  const large=canvas.toDataURL('image/jpeg',.92);
  const album={kind:'tamao.studio.photos',version:1,slug:'criar-catalogo',
   page:{title:'Catálogo: verão, 2027',intro:'Acessórios',theme:'wine',layout:'list',contact:'https://example.com/'},
   items:Array.from({length:12},(_,i)=>({name:'Produto '+i,body:'Descrição '+i,cat:'Verão',price:'19,90',picture:i?large:small}))};
  let rejected=false;
  try{publicationDocument(album);}catch{rejected=true;}
  const fitted=await preparePublicaCopy(album);
  const result=publicationDocument(fitted.project);
  const unchanged=await preparePublicaCopy(result);
  const noPictures=items=>items.map(({picture,...item})=>item);
  const dt=new DataTransfer(),input=document.querySelector('input[type=file]');
  dt.items.add(new File([JSON.stringify(album)],'catalogo.json',{type:'application/json'}));
  input.files=dt.files;input.dispatchEvent(new Event('change'));
  return {before:fitted.before,after:fitted.after,changed:fitted.changed,rejected,
   fits:fitted.before>PUBLICA_MAX_BYTES&&fitted.after===publicationStorageBytes(result)&&fitted.after<=PUBLICA_MAX_BYTES,
   reused:unchanged.changed===0&&unchanged.after===fitted.after,
   preserved:album.items.every((item,i)=>item.picture===(i?large:small))&&result.content.items[0].picture===small&&
    result.content.items.every(i=>i.picture)&&JSON.stringify(result.content.page)===JSON.stringify(album.page)&&
    JSON.stringify(noPictures(result.content.items))===JSON.stringify(noPictures(album.items))};
 })()`);
 assert.ok(photoCheck.rejected&&photoCheck.fits&&photoCheck.changed>0&&photoCheck.preserved&&photoCheck.reused,JSON.stringify(photoCheck));
 await until(()=>ev('document.body.innerText.includes("Cópia ajustada")'),'large album import failed');
 assert.equal(await ev('!document.querySelector(".tp-consent input").checked&&calls.every(c=>c.action==="mine")'),true,'album uploaded before consent');
 await click('Conferir prévia');
 await until(()=>ev('document.querySelector("dialog[open] iframe")?.srcdoc.split("<img ").length===13'),'missing optimized photos');
 await click('Fechar');await until(()=>ev('!document.querySelector("dialog[open]")'),'album did not close');
 console.log('PUBLICA_ALBUM_OK',JSON.stringify(photoCheck));
 await ev('(()=>{const file=document.querySelector("input[type=file]"),dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(JSON.stringify(document))+'],"projeto.json",{type:"application/json"}));file.files=dt.files;file.dispatchEvent(new Event("change"));})()');
 await until(()=>ev('document.body.innerText.includes("Arquivo carregado")'),'import failed');
 assert.equal(await ev('calls.filter(c=>["create","submit"].includes(c.action)).length'),0,'local import leaked');
 await click('Conferir prévia');await until(()=>ev('!!document.querySelector("dialog[open] iframe")'),'missing preview');
 await click('Fechar');await until(()=>ev('!document.querySelector("dialog[open]")'),'preview close failed');
 await ev('document.querySelector(".tp-local input[maxlength]").value="minha-vitrine";document.querySelector(".tp-consent input").click()');
 assert.equal(await click('Conferir e escolher plano'),true);
 await until(()=>ev('document.body.innerText.includes("Conteúdo enviado para análise")'),'submitted page missing');
 assert.equal(await ev('calls.filter(c=>c.action==="intent").length'),0,'purchase before consent');
 await ev('window.approve()');await click('Atualizar');
 await until(()=>ev('document.body.innerText.includes("Escolher hospedagem")'),'approved offer missing');
 assert.equal(await ev('!!document.querySelector(".tp-share")'),false,'unpaid page advertised');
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
 assert.equal(await ev('!!document.querySelector(".tp-page-qr")'),false,'payment confused with page address');
 await ev(`(()=>{
  Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.shared=data}});
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('DENIED')}}});
 })()`);
 await ev('window.paid=true');assert.equal(await click('Consultar pagamento'),true);
 await until(()=>ev('document.body.innerText.includes("Hospedagem liberada")&&document.body.innerText.includes("No ar")'),'confirmed delivery not reflected');
 assert.equal(await ev('calls.filter(x=>x.action==="request").length'),1,'Pix reissued');
 assert.equal(await ev('document.querySelector(".tp-pix")'),null,'payment data retained after delivery');
 assert.equal(await ev('[...document.querySelectorAll("a")].find(a=>a.href==="https://tamao.com.br/publica/minha-vitrine/")?.textContent'), 'Abrir página publicada');
 const url='https://tamao.com.br/publica/minha-vitrine/';
 const beforeShare=await ev('calls.length');
 await click('Compartilhar link');assert.deepEqual(await ev('window.shared'),{url});
 await click('Copiar endereço');
 assert.equal(await ev('document.querySelector(".tp-share input:not([hidden])")?.value'),url);
 await ev('document.querySelector(".tp-page-qr summary").click()');
 await until(()=>ev('!!document.querySelector(".tp-page-qr canvas")'),'public QR missing');
 const png=await ev(`(()=>{
  const canvas=document.querySelector('.tp-page-qr canvas'),link=document.querySelector('.tp-page-qr a[download]');
  const qr=qrcode(0,'M');qr.addData(${JSON.stringify(url)});qr.make();
  const n=qr.getModuleCount(),unit=canvas.width/(n+8);
  if(!Number.isInteger(unit)||canvas.width<1024||canvas.width!==canvas.height||link.href!==canvas.toDataURL('image/png'))return false;
  const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  for(let y=-4;y<n+4;y++)for(let x=-4;x<n+4;x++){
   const dark=x>=0&&y>=0&&x<n&&y<n&&qr.isDark(y,x);
   const offset=4*(Math.floor((y+4.5)*unit)*canvas.width+Math.floor((x+4.5)*unit));
   if(pixels[offset]!== (dark?0:255)||pixels[offset+3]!==255)return false;
  }
  return link.download;
 })()`);
 assert.equal(png,'tamao-minha-vitrine-qr.png','wrong QR symbol, resolution, margin or filename');
 await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 await ev('document.querySelector(".tp-page-qr a[download]").click()');
 const saved=path.join(downloads,png);
 await until(()=>fs.existsSync(saved)&&fs.statSync(saved).size>100,'PNG not downloaded');
 assert.equal(fs.readFileSync(saved).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(await ev('calls.length'),beforeShare,'sharing used customer API');
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true,'mobile share overflow');
 console.log('PUBLICA_SHARE_OK: public URL only, manual copy, printable PNG file and four-module margin; no extra order');
 assert.equal(await ev('document.characterSet'),'UTF-8');
 await ev('document.querySelector(".tp-contract summary").click()');
 await until(()=>ev('document.querySelector(".tp-contract pre")?.textContent.includes("Condições de teste. Não é uma oferta real.")&&document.body.innerText.includes("Baixar condições")'),'owner could not retrieve agreed terms').catch(async error=>{
  console.error(await ev('JSON.stringify({contract:document.querySelector(".tp-contract")?.innerText.slice(0,250),actions:calls.map(c=>c.action)})'));
  throw error;
 });
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth&&calls.filter(c=>c.action==="contract").length===1'),true,'mobile contract overflow');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true,'desktop overflow');
 await ev('window.realNow=Date.now;Date.now=()=>Date.parse("2030-01-02T00:00:00Z");document.querySelector(".tp-page-qr a").click();Date.now=window.realNow');
 assert.equal(await ev('!!document.querySelector(".tp-share canvas,.tp-share a")'),false,'expired link remained available');
 // Editing the live version must not publish, re-bill or clear the project on target change.
 const nBefore=await ev('calls.length');
 assert.equal(await click('Editar versão aprovada'),true);
 await until(()=>ev('!!document.querySelector("dialog.tp-edit[open]")'),'account editor did not open');
 assert.equal(await ev('document.querySelector(".tp-edit [name=title]").value'),'Minha vitrine');
 await ev('const titleField=document.querySelector(".tp-edit [name=title]");titleField.value="Vitrine atualizada";titleField.dispatchEvent(new Event("input"));');
 assert.equal(await click('Conferir alterações'),true);
 await until(()=>ev('document.querySelector(".ts-publica-preview[open] iframe")?.srcdoc.includes("Vitrine atualizada")'),'local editing lost title');
 await click('Fechar');
 assert.equal(await ev('calls.length'),nBefore);
 assert.equal(await ev('mounted.hasUnsaved()&&!document.querySelector(".tp-consent input").checked'),true);
 await click('Nova página');
 await until(()=>ev('!document.querySelector(".tp-local input[maxlength]").closest("label").hidden'),'new address unavailable');
 await ev('document.querySelector(".tp-consent input").click()');
 await click('Minha vitrine');
 await until(()=>ev('document.querySelector(".tp-local .tp-address").textContent.endsWith("/minha-vitrine/")&&!document.querySelector("[aria-busy=true]")'),'local copy lost while selecting an existing address');
 assert.equal(await ev('mounted.hasUnsaved()&&!document.querySelector(".tp-consent input").checked&&document.querySelector(".tp-local").innerText.includes("Vitrine atualizada")'),true);
 await ev('document.querySelector(".tp-consent input").click()');
 assert.equal(await click('Enviar atualização para análise'),true);
 await until(()=>ev('calls.filter(c=>c.action==="submit").length===2&&!document.querySelector("[aria-busy=true]")'),'update not submitted');
 assert.equal(await ev('calls.filter(c=>c.action==="create").length===1&&calls.filter(c=>c.action==="intent").length===1&&calls.filter(c=>c.action==="submit").at(-1).document.content.title==="Vitrine atualizada"'),true);
 assert.equal(await ev('!!document.querySelector(".tp-share a")&&document.body.innerText.includes("validade estimada")'),true);
 await send('Emulation.setDeviceMetricsOverride',{width:320,height:780,deviceScaleFactor:1,mobile:true});
 // Simulated prepaid page in the same customer fixture, with no real PSP.
 await ev('window.pp={id:crypto.randomUUID(),status:"active",title:"Cardápio pago",slug:"cardapio-pago",pendingRevision:2,revision:2,approvedRevision:null,live:false,paymentFirst:true}; window.ppOrder={orderId:crypto.randomUUID(),productKey:"studio_publica_30",durationDays:30,grossCents:290,receiptState:"confirmed",expiresAt:null};installPrepaid(null,pp,'+JSON.stringify({...document,blocks:[{type:'link',label:'Contato',url:'https://example.org/contato'}]})+');mounted.refresh();');
 await until(()=>ev('document.querySelector(".tp-pages").innerText.includes("Cardápio pago")'),'prepaid list');
 await click('Cardápio pago');
 await until(()=>ev('document.body.innerText.includes("Há links de exemplo")&&!document.querySelector(".tp-plans")'),'demo payment allowed');
 await ev('Object.freeze(pp);installPrepaid(null,pp,'+JSON.stringify(document)+');mounted.refresh()');
 await until(()=>ev('document.body.innerText.includes("O prazo integral começa na aprovação")'),'plan missing before approval');
 assert.equal(await ev('!document.querySelector(".tp-share")&&document.documentElement.scrollWidth<=innerWidth+1'),true);
 await click('Conferir condições');
 assert.equal(await ev('document.querySelector(".tp-checkout button").disabled'),true,'no consent');
 await ev('window.paid=false;window.lostResponse=false;document.querySelector(".tp-checkout input").click()');
 await click('Criar pedido e gerar Pix');
 await until(()=>ev('calls.some(c=>c.action==="intent"&&c.expectedRevision===2)&&!!document.querySelector(".tp-pix textarea")'),'missing version-bound Pix');
 // A lost tab never requires another order, even after expiry on the device.
 assert.equal(await ev('!pp.checkoutLocked&&!document.querySelector(".tp-plans")&&!document.body.innerText.includes("Editar versão para pagamento")'),true,'temporary lock leaked into account or no lock');
 const beforeResume=await ev('calls.filter(c=>["intent","request"].includes(c.action)).length');
 const pendingCopy=JSON.stringify(document);
 await ev('window.pendingOrder={...ppOrder,anchored:true,receiptState:"pending",canRequest:false};installPrepaid(pendingOrder,{...pp,checkoutLocked:true},'+pendingCopy+');mounted.refresh()');
 await until(()=>ev('!!document.querySelector(".tp-resume button")&&!document.querySelector(".tp-pix,.tp-plans,.tp-workspace[aria-busy]")'),'resume missing');
 assert.equal(await click('Retomar Pix'),true);
 await until(()=>ev('document.querySelector(".tp-clock")?.textContent.includes("Tempo restante")&&!document.querySelector(".tp-workspace[aria-busy]")'),'no countdown');
 assert.equal(await ev('calls.at(-1).action==="recover"&&calls.at(-1).orderId===pendingOrder.orderId&&document.documentElement.scrollWidth<=innerWidth+1'),true);
 await ev('Date.now=()=>realNow()+130000;window.dispatchEvent(new Event("focus"));Date.now=realNow');
 assert.equal(await ev('!document.querySelector(".tp-pix,.tp-plans")&&document.body.innerText.includes("O Pix venceu")'),true,'local timeout unlocked order');
 await click('Retomar Pix');
 await until(()=>ev('!!document.querySelector(".tp-pix canvas")&&!document.querySelector(".tp-workspace[aria-busy]")'),'lookup did not restore verified QR');
 const beforeWake=await ev('calls.length');
 await ev('window.pauseLookup=true;window.releaseLookup=null;Date.now=()=>realNow()+10000;window.dispatchEvent(new Event("focus"));window.dispatchEvent(new Event("online"));Date.now=realNow');
 await until(()=>ev('!!window.releaseLookup'),'return from bank did not consult');
 assert.equal(await ev('calls.length'),beforeWake+1,'overlapping auto queries');
 // Replacing the selected order while the response is outstanding must fence it.
 await ev('window.pauseLookup=false;installPrepaid({...pendingOrder,receiptState:"held"},{...pp,checkoutLocked:true},'+pendingCopy+');mounted.refresh()');
 await until(()=>ev('document.body.innerText.includes("Aguarde a conferência")&&!document.querySelector(".tp-plans,.tp-pix,.tp-resume,.tp-workspace[aria-busy]")'),'ambiguous payment unlocked');
 await ev('window.releaseLookup();');
 assert.equal(await ev('!document.querySelector(".tp-pix,.tp-plans")'),true,'old QR returned');
 await ev('installPrepaid({...pendingOrder,receiptState:"held",cancelledUnpaid:true},{...pp,checkoutLocked:false},'+pendingCopy+');mounted.refresh()');
 await until(()=>ev('!!document.querySelector(".tp-plans")&&document.body.innerText.includes("Pix cancelado sem pagamento")&&!document.querySelector(".tp-workspace[aria-busy]")'),'provider cancellation not actionable').catch(async error=>{console.error(await ev('document.body.innerText.slice(0,800)'));throw error;});
 await click('Conferir condições');
 assert.equal(await ev('!document.querySelector(".tp-checkout input").checked&&document.querySelector(".tp-checkout button").disabled'),true,'consent reused');
 await ev('installPrepaid(pendingOrder,{...pp,checkoutLocked:true},'+pendingCopy+');mounted.refresh()');
 await until(()=>ev('!!document.querySelector(".tp-resume button")&&!document.querySelector(".tp-workspace[aria-busy]")'),'second resume missing');
 await click('Retomar Pix');
 await until(()=>ev('!!document.querySelector(".tp-pix canvas")&&!document.querySelector(".tp-workspace[aria-busy]")'),'return payment missing');
 await ev('window.returnFromBank=true;Date.now=()=>realNow()+11000;window.dispatchEvent(new Event("focus"));Date.now=realNow;');
 await until(()=>ev('document.body.innerText.includes("Pix confirmado. Sua página está em análise")&&!document.querySelector(".tp-pix,.tp-workspace[aria-busy]")'),'confirmation did not close QR');
 assert.equal(await ev('calls.filter(c=>["intent","request"].includes(c.action)).length'),beforeResume,'resume or bank return caused another charge');
 assert.equal(await ev('!document.querySelector(".tp-resume")&&document.documentElement.scrollWidth<=innerWidth+1'),true);
 console.log('PUBLICA_RESUME_BROWSER_OK: same order, countdown, stale clock and response, hold, new consent, focus, automatic paid status and no issuance');
 await until(()=>ev('document.body.innerText.includes("Pix confirmado. Sua página está em análise")'),'paid review missing');
 assert.equal(await ev('!document.querySelector(".tp-plans,.tp-share")&&!document.body.innerText.includes("Editar versão")'),true);
 for(const [refundState,message] of [['queued','devolução integral em processamento'],['requested','Estorno integral solicitado'],['review','Estorno em conferência'],['confirmed','Estorno integral confirmado']]){
  await ev('installPrepaid({...ppOrder,refundState:'+JSON.stringify(refundState)+'},{...pp,pendingRevision:null,revision:3},null);mounted.refresh()');
  await until(()=>ev('document.body.innerText.includes('+JSON.stringify(message)+')'),'missing refund state '+refundState);
  assert.equal(await ev('!document.querySelector(".tp-pix,.tp-share,.tp-plans")&&document.documentElement.scrollWidth<=innerWidth+1'),true,'unexpected pay or share');
 }
 console.log('PUBLICA_CUSTOMER_V2_OK: local update, existing URL, fresh consent, payment before approval, locked version and all refund states');
 const beforeFix=await ev('calls.filter(c=>["create","intent","request"].includes(c.action)).length');
 await ev(`window.fixPage={...pp,pendingRevision:null,revision:3,checkoutLocked:false,needsCorrection:true};
  window.fixOrder={...ppOrder,receiptState:"revoked",refundState:"requested"};
  window.fixDoc={kind:"tamao.publica",version:1,content:{...(${JSON.stringify(document)}),blocks:[{type:"text",heading:"Nota",body:"Texto"},{type:"link",label:"Site",url:"https://tamao.com.br/"}]}};
  window.loadFix=ms=>{window.fixData={reason:"link",item:2,revision:2,until:new Date(Date.now()+ms).toISOString(),reviewedAt:new Date().toISOString(),copy:fixDoc};installPrepaid(fixOrder,fixPage,null);mounted.refresh()};loadFix(-1000)`);
 await until(()=>ev('document.querySelector(".tp-feedback")?.innerText.includes("Sem cópia privada")&&!document.querySelector(".tp-feedback button,.tp-workspace[aria-busy]")'),'expired copy visible');
 await ev('loadFix(86400000)');
 await until(()=>ev('!!document.querySelector(".tp-feedback button")&&!document.querySelector(".tp-workspace[aria-busy]")'),'private copy unavailable');
 assert.equal(await click('Excluir cópia'),true);
 await until(()=>ev('calls.some(c=>c.action==="discard-fix"&&c.pageId===pp.id&&c.expectedRevision===3)&&!document.querySelector(".tp-feedback button,.tp-workspace[aria-busy]")'),'private copy not removed');
 await ev('loadFix(86400000)');
 await until(()=>ev('!!document.querySelector(".tp-feedback button")&&!document.querySelector(".tp-workspace[aria-busy]")'),'copy missing');
 assert.equal(await ev('document.querySelector(".tp-feedback strong").textContent==="Item 2 · Destino do link"&&!document.querySelector(".tp-plans,.tp-share")&&document.documentElement.scrollWidth<=innerWidth+1'),true);
 assert.equal(await click('Corrigir esta versão'),true);
 await until(()=>ev('document.activeElement.name==="url"&&!!document.querySelector(".tp-edit details[open] input[name=url]")'),'wrong correction target');
 assert.equal(await ev('!!document.querySelector(".tp-fix-hint")&&document.querySelector(".tp-edit").scrollWidth<=document.querySelector(".tp-edit").clientWidth+1'),true);
 await ev('document.activeElement.value="https://tamao.com.br/ferramentas/";document.activeElement.dispatchEvent(new Event("input"))');
 await click('Conferir alterações');
 await until(()=>ev('!!document.querySelector("dialog[open]")&&!document.querySelector(".tp-edit,.tp-workspace[aria-busy]")'),'corrected preview missing');
 await click('Fechar');
 await until(()=>ev('!document.querySelector("dialog[open],.tp-workspace[aria-busy]")'),'corrected preview still open');
 assert.equal(await ev('!document.querySelector(".tp-consent input").checked&&!document.querySelector(".tp-keep input").checked&&calls.filter(c=>c.action==="submit").every(c=>c.keepForFix===false)'),true,'consent reused');
 await ev('document.querySelector(".tp-consent input").click();document.querySelector(".tp-keep input").click()');
 assert.equal(await click('Enviar correção'),true);
 await until(()=>ev('document.body.innerText.includes("Correção recebida")&&!document.querySelector(".tp-feedback,.tp-plans,.tp-workspace[aria-busy]")'),'correction not held for refund');
 assert.equal(await ev('calls.some(c=>c.action==="submit"&&c.pageId===pp.id&&c.keepForFix===true&&c.expectedRevision===3&&c.document.content.blocks[1].url==="https://tamao.com.br/ferramentas/")'),true);
 const waitingRefund=()=>ev('[".tp-pages",".tp-stats"].every(s=>document.querySelector(s)?.innerText.includes("Aguardando estorno"))&&document.body.innerText.includes("Editar versão corrigida")&&!document.body.innerText.includes("Aguardando pagamento")&&!document.querySelector(".tp-plans,.tp-pix,.tp-resume,.tp-workspace[aria-busy]")');
 assert.equal(await waitingRefund(),true,'correction suggested payment before refund confirmation');
 // The status in the detail can lag behind the payment history or vice versa.
 await ev('window.loadCorrected=flag=>installPrepaid({...fixOrder,refundState:"confirmed"},{...pp,revision:4,pendingRevision:4,refundPending:flag},calls.filter(c=>c.action==="submit").at(-1).document);loadCorrected(true)');
 assert.equal(await click('Consultar estorno'),true);
 await until(()=>ev('document.body.innerText.includes("Estorno integral confirmado")&&!document.querySelector(".tp-workspace[aria-busy]")'),'status did not refresh');
 assert.equal(await waitingRefund(),true,'lagging detail released checkout');
 await ev('loadCorrected(false)');
 assert.equal(await click('Consultar estorno'),true);
 await until(()=>ev('!!document.querySelector(".tp-plans")&&!document.querySelector(".tp-workspace[aria-busy]")'),'plan missing after refund');
 assert.equal(await ev('!document.body.innerText.includes("Aguardando estorno")&&document.querySelector(".tp-stats").innerText.includes("Escolher plano")'),true);
 await click('Conferir condições');
 assert.equal(await ev('!document.querySelector(".tp-checkout input").checked&&document.querySelector(".tp-checkout button").disabled'),true,'old consent after refund');
 assert.equal(await ev('calls.filter(c=>["create","intent","request"].includes(c.action)).length'),beforeFix,'correction issued a purchase');
 console.log('PUBLICA_FEEDBACK_OWNER_OK: expiry, removal, second link, 320 px, optional consent, corrected content and no second order until refund');
 const tested=await ev(`(async()=>{
  const {editPublicaCopy}=await import('/js/studio-publica-workspace-v1.edit.js');
  const {PUBLICA_TOOLS}=await import('/ferramentas/publica-document-v1.js');
  const pic=document.createElement('canvas').toDataURL('image/jpeg',.8);
  let tested=0;
  for(const slug of PUBLICA_TOOLS){
   const event=slug==='criar-pagina-evento',priced=['criar-cardapio','criar-vitrine','criar-catalogo'].includes(slug);
   const photos=priced||['criar-portfolio','criar-pagina-comercial'].includes(slug);
   const original=slug==='criar-pagina'?{version:1,theme:'forest',title:'Origem',subtitle:'',blocks:[{type:'text',body:'Corpo',heading:'Texto'}]}:
    {kind:'tamao.studio.photos',version:1,slug,page:{title:'Origem',intro:'Olá',theme:'wine',layout:'list',contact:'https://example.org/',...(event?{date:'2028-02-29',place:'Praça'}:{})},
     items:[{name:'Item',body:'Revisão',picture:photos?pic:'',...(priced?{cat:'Grupo',price:'1,90'}:event?{hour:'09:40'}:{link:'https://example.org/'})}]};
   const targets=slug==='criar-pagina'?[['text',null,'title'],['text',1,'body']]:
    [['text',1,'body'],['contact',null,'contact'],...(priced?[['price',1,'price']]:event?[['event',null,'date'],['event',1,'hour']]:[['link',1,'link']]),...(photos?[['photo',1,'file']]:[])];
   for(const [reason,item,key] of targets){
    const form=editPublicaCopy(document.querySelector('.tp-workspace'),original,{address:'teste',source:'Teste',stillCurrent:()=>true,confirmDiscard:()=>true,onFinish:()=>{},correction:{reason,item,summary:'Ajuste',hint:'Conferir o campo indicado.'}});
    const focus=document.activeElement;
    if((focus.name||focus.type)!==key||!focus.getAttribute('aria-describedby')||!focus.getClientRects().length||item&&!focus.closest('details[open]'))throw Error('focus '+slug+' '+key);
    form.dispose();
   }
   const unchanged=JSON.stringify(original);
   const done=new Promise(resolve=>editPublicaCopy(document.querySelector('.tp-workspace'),original,{address:'teste',source:'Teste',stillCurrent:()=>true,confirmDiscard:()=>true,onFinish:resolve}));
   const d=document.querySelector('.tp-edit');
   if(d.scrollWidth>d.clientWidth+1)throw Error('overflow '+slug+' '+d.clientWidth+' / '+d.scrollWidth+' '+Array.from(d.querySelectorAll('*')).filter(el=>el.getBoundingClientRect().right>d.getBoundingClientRect().right+1).map(el=>el.tagName+' '+(el.name||el.className)).join(','));
   const set=(key,value)=>{const f=d.querySelector('[name='+key+']');f.value=value;f.dispatchEvent(new Event('input'));};
   set('title','Atualizado');
   if(priced)set('price','23,90');
   const stage=d.querySelector('footer .tp-primary');
   if(priced){
    set('price','-1');stage.click();
    if(!d.open||!d.querySelector(':invalid'))throw Error('invalid price');
    set('price','23,90');
   }
   stage.click();
   const result=(await Promise.race([done,new Promise((_,reject)=>setTimeout(()=>reject(Error('editor timeout '+slug+' '+d.querySelector(':invalid')?.name+' '+d.querySelector('.tp-edit-status')?.textContent)),4000))])).project.content;
   if(unchanged!==JSON.stringify(original)||(result.page||result).title!=='Atualizado'||
    (priced&&result.items[0].price!=='23,90')||(photos&&result.items[0].picture!==pic)||
    (event&&result.items[0].hour!=='09:40'))throw Error('copy '+slug);
   tested++;
  }
  return tested;
 })()`);
 assert.equal(tested,9);
 console.log('PUBLICA_EDIT_V2_OK: nine editable formats at 320 pixels, photos, prices, original preserved, no upload');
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
  const page=window.adminPage={id:'b0000000-0000-4000-8000-000000000001',slug:'pagina-teste',revision:4,pendingRevision:4,approvedRevision:2,status:'active',reports:[{reason:'privacy',count:1}],reportKey:'a'.repeat(64)};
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
    case 'reject':page.pendingRevision=null;page.revision++;return Response.json(page);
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
 await ev('adminPage.revision=6;adminPage.pendingRevision=6;');
 await click('Atualizar fila');await choose();
 assert.equal(await click('Recusar esta versão'),true);
 await until(()=>ev('!!document.querySelector(".tpr-fix select[name=reason]")&&!document.querySelector(".tpr[aria-busy]")'),'no moderation form');
 await click('Confirmar recusa');
 assert.equal(await ev('!modCalls.some(p=>p.action==="reject")&&document.querySelector(".tpr-fix select[name=reason]").validity.valueMissing'),true);
 await ev('window.reasonField=document.querySelector(".tpr-fix select[name=reason]"); reasonField.value="link";reasonField.dispatchEvent(new Event("change"))');
 assert.equal(await ev('document.querySelector(".tpr-fix select[name=item]").value==="2"&&!reasonField.querySelector("option[value=photo]")&&document.documentElement.scrollWidth<=innerWidth+1'),true,'wrong target/overflow');
 assert.equal(await click('Confirmar recusa'),true);
 await until(()=>ev('document.body.innerText.includes("Envio recusado.")'),'rejection missing');
 assert.equal(await ev('modCalls.filter(p=>p.action==="reject"&&p.reason==="link"&&p.item===2&&p.expectedRevision===6&&p.snapshotRevision===6&&!p.actor).length'),1);
 console.log('PUBLICA_FEEDBACK_ADMIN_OK: mandatory reason, only compatible item and exact revision at 360 px');
 await ev('adminRuntime.data.currentAdmin.admin_role="finance"; syncReview()');
 assert.equal(await ev('document.querySelector(".admin-main").childElementCount'),0,'role change retained review');
 console.log('PUBLICA_ADMIN_BROWSER_OK: role, version comparison, inert links, report conflict, approval, desktop/mobile and access removal');
 // A second real tab receives the canonical project, entirely in memory.
 await ev(`(async()=>{
  const {showPublicaPreview}=await import('/ferramentas/publica-preview-v1.js');
  const canvas=document.createElement('canvas');canvas.width=8;canvas.height=6;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#743';ctx.fillRect(0,0,8,6);
  const picture=canvas.toDataURL('image/jpeg',.8);
  const project={kind:'tamao.studio.photos',version:1,slug:'criar-cardapio',
   page:{title:'Cardápio do dia',intro:'Teste de transferência',theme:'forest',layout:'cards',contact:'https://example.com/'},
   items:Array.from({length:12},(_,i)=>({name:'Opção '+(i+1),body:'Prato do dia',cat:'Almoço',price:'18,90',picture}))};
  await showPublicaPreview(document.body,project);
 })()`);
 assert.equal(await click('Hospedar no TAMÃO'),true,'editor hosting action missing');
 let popupTab;
 await until(async()=>{
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  popupTab=targets.find(t=>t.type==='page'&&t.id!==tabs[0].id&&t.url.startsWith(base+'/?publica=1'));
  return !!popupTab?.webSocketDebuggerUrl;
 },'hosting tab did not open');
 const popup=new WebSocket(popupTab.webSocketDebuggerUrl);
 try{
  await new Promise((ok,fail)=>{popup.addEventListener('open',ok,{once:true});popup.addEventListener('error',fail,{once:true});});
  let popupId=0;
  const inspect=expression=>new Promise((ok,fail)=>{
   const id=++popupId;
   const timeout=setTimeout(()=>{popup.removeEventListener('message',handle);fail(Error('popup unresponsive'));},2000);
   function handle(event){
    const msg=JSON.parse(event.data);
    if(msg.id!==id)return;
    clearTimeout(timeout);popup.removeEventListener('message',handle);
    if(msg.error||msg.result?.exceptionDetails)fail(Error('popup evaluation failed'));
    else ok(msg.result.result.value);
   }
   popup.addEventListener('message',handle);
   popup.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true,userGesture:true}}));
  });
  await until(()=>inspect('document.body.innerText.includes("Projeto recebido do editor")'),'automatic project handoff failed');
  assert.equal(await inspect('location.search'),'?publica=1');
  assert.equal(await inspect('window.opener===null'),true);
  assert.equal(await inspect('calls.every(c=>c.action==="mine")&&mounted.hasUnsaved()'),true,'unapproved content transmitted');
  assert.equal(await inspect('!document.querySelector(".tp-consent input").checked'),true,'handoff pre-authorized');
  await inspect('[...document.querySelectorAll("button")].find(b=>b.textContent==="Conferir prévia").click()');
  await until(()=>inspect('!!document.querySelector("dialog[open] iframe")'),'transferred menu preview failed');
  assert.equal(await inspect('document.querySelector("dialog iframe").srcdoc.split("<img ").length-1'),12);
  assert.equal(await inspect('document.querySelector("dialog iframe").srcdoc.includes("Opção 12")&&document.querySelector("dialog iframe").srcdoc.includes("18,90")'),true);
  assert.equal(await inspect('document.body.innerText.includes("Hospedar no TAMÃO")'),false,'recursive handoff');
  await inspect('document.querySelector("dialog").close();window.actor={...window.actor,sessionKey:"new-session"};mounted.refresh()');
  assert.equal(await inspect('!mounted.hasUnsaved()&&document.querySelector("#app").childElementCount===0'),true,'transfer survived session change');
 }finally{popup.close();}
 await ev('document.querySelector("dialog").close()');
 console.log('PUBLICA_HANDOFF_OK: two isolated tabs, no opener, 12 photos, prices, fresh consent, no project sent to API, session cleanup');
 for(const slug of PUBLICA_TOOLS){
  const pathname='/ferramentas/'+slug+'/';
  await send('Emulation.setDeviceMetricsOverride',{width:320,height:790,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:base+pathname});
  await until(()=>ev('location.pathname==='+JSON.stringify(pathname)+'&&document.readyState==="complete"&&!!document.querySelector("#ts-publica-offer summary")'),slug+' editor missing');
  await ev('document.querySelector("#ts-publica-offer summary").click()');
  assert.equal(await ev(`(()=>{
   const card=document.getElementById('ts-publica-offer');
   return card.open&&['R$ 2,90','R$ 6,90','R$ 24,90','Sem renovação automática'].every(v=>card.innerText.includes(v))&&
    card.scrollWidth<=card.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;
  })()`),true,slug+' narrow offer');
  await ev('document.querySelector("#ts-publica-offer summary").click()');
  if(slug==='criar-pagina'){
   await ev(`(()=>{
    document.getElementById('page-add-text').click();
    for(const [id,v] of [['page-title','Café da praça'],['block-1-body','Atendimento aos sábados']]){
     const f=document.getElementById(id);f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}));
    }
   })()`);
  }else assert.equal(await click('Preencher exemplo'),true,slug+' example missing');
  await until(()=>ev('!!document.querySelector(".ts-host-next button:not(:disabled)")'),slug+' missing full action');
  assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth+1'),true,slug+' narrow result');
  await click('Conferir página completa');
  await until(()=>ev('!!document.querySelector("dialog[open] .ts-publica-host")'),slug+' preview missing');
  assert.equal(await ev('document.querySelector("dialog[open]").innerText.includes("R$ 24,90")'),true,slug+' hidden rates');
  await click('Fechar');
 }
 console.log('PUBLICA_INVITE_OK: all nine built editors at 320 px, rates before editing, free generation, optional hosting in preview');
 // A hosting deep link must survive the sign-in round trip without creating an order.
 for(const [search,heading] of [['?publica=1&publica=1','Minhas criações'],['?publica=1&pacote=studio_micro_example','Seu pacote Premium'],['?publica=1','Minhas páginas']]){
  await send('Page.navigate',{url:base+'/'+search+'#studio'});
  await until(()=>ev('location.search==='+JSON.stringify(search)+'&&document.readyState==="complete"&&document.querySelector("h1")?.textContent==='+JSON.stringify(heading)),'wrong Studio destination '+search);
 }
 assert.equal(await ev('document.title==="Minhas páginas — TAMÃO Publica"&&document.querySelector(".tamao-account-entry").getAttribute("href")==="/#studio"&&document.documentElement.scrollWidth<=innerWidth+1&&lookups.length===0'),true,'guest hosting entry');
 assert.equal(await click('Entrar para gerenciar'),true);
 await until(()=>ev('route()==="club"&&!document.querySelector(".studio-page")'),'no login');
 assert.equal(await ev('tamaoPublicaLoginPending()'),true,'email must return to hosting');
 await ev('liveRuntime.status="ready";liveRuntime.session={user:{id:crypto.randomUUID(),is_anonymous:false,email_confirmed_at:null}};render()');
 assert.equal(await ev('route()==="club"&&lookups.length===0'),true,'unconfirmed email returned to hosting');
 await ev('liveRuntime.session.user.email_confirmed_at=new Date().toISOString();render()');
 await until(()=>ev('route()==="studio"&&document.querySelector(".tp-workspace")?.innerText.includes("Você ainda não possui páginas")'),'hosting login lost destination');
 assert.equal(await ev('location.search==="?publica=1"&&document.querySelector(".studio-publica-access button").hidden&&document.querySelector(".studio-publica-access>h2").hidden&&lookups.join(",")==="studio-private,studio-publica"&&document.querySelector(".tp-workspace h2").textContent==="Minhas páginas"'),true,'hosting did not open automatically');
 assert.equal(await ev('tamaoPublicaLoginPending()'),false,'login destination must be consumed');
 // A guest tab receives a confirmed sign-in from another tab before reloading.
 await send('Page.navigate',{url:base+'/?publica=1&source=fixture#studio'});
 await until(()=>ev('location.search.includes("source=fixture")&&document.querySelector("[data-studio-access]")!==null'),'missing second guest');
 assert.equal(await click('Entrar para gerenciar'),true);
 await until(()=>ev('route()==="club"&&tamaoPublicaLoginPending()'),'missing reload destination');
 await ev('tamaoStudioBeforeAuthReload()');
 assert.equal(await ev('location.search==="?publica=1&source=fixture"&&route()==="studio"&&lookups.length===0'),true,'reload lost original tab');
 console.log('PUBLICA_DESTINATION_OK: 320 px guest, verified return, private editor and Premium separate, no order');
 console.log('STUDIO_PUBLICA_BROWSER_OK: private file import, preview, consent, moderation state, plans, Pix QR, confirmation, responsive layout and session isolation; simulated API only.');
}finally{ws?.close();chrome.kill();server.close();await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true});}catch{}}
