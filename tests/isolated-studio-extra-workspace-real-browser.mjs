import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
// Real Chrome with real disposable Auth tokens and an allowlisted loopback proxy.
// The proxy is exclusively a CI transport, not a production authentication layer.
export async function testExtraRealBrowser({base,anon,a,b,aFresh,id,order,checkoutOrder,liveOrder,revoke}){
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_EXTRA_EDGE,'1');
assert.equal(base,'http://127.0.0.1:54321');
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-extra-chrome-'));
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio extra CI</title><style>*{box-sizing:border-box}body{font:16px system-ui;margin:12px}section{min-width:0}button,input,textarea,select{font:inherit;max-width:100%;min-height:42px}button{white-space:normal;overflow-wrap:anywhere;margin:4px}label{display:block;margin:8px 0}label span{display:block}input,textarea,select{width:100%}fieldset{min-width:0}.card{border:1px solid #aaa;padding:12px;border-radius:14px}.actions{display:flex;flex-wrap:wrap}[hidden]{display:none!important}</style><main id="app"></main><script type="module">
import {mountStudioExtraCustomer} from '/scripts/studio-extra-customer-mount-v1.mjs';
import {mountStudioCommercialJourney} from '/scripts/studio-premium-commercial-journey-v1.mjs';
const accounts=${JSON.stringify([a,b,aFresh])};
let actor=accounts[0],sessionGeneration=1;globalThis.downloaded='';
const currentAccount=()=>({id:actor.id,verified:true,sessionKey:String(sessionGeneration)});
let surfaceAvailable=true;
const mountOptions={enabled:true,available:()=>surfaceAvailable&&document.querySelector('#app').isConnected,currentAccount,
 liveInvoke:async(name,body,options)=>{
  if(name!=='studio-extra'||options.sessionGuard()!==true)throw Object.assign(Error('account changed'),{code:'ACCOUNT_CHANGED'});
  const r=await fetch('/api/extra',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+actor.token},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok)throw Object.assign(Error('operation rejected'),{code:data.error||'UNAVAILABLE',status:r.status});
  return data;
 },requestId:()=>crypto.randomUUID(),confirmAction:()=>true,downloadHtml:s=>globalThis.downloaded=s
};
const inactive=mountStudioExtraCustomer(document.querySelector('#app'),{...mountOptions,enabled:false});
if(inactive.mounted||document.querySelector('#app').children.length)throw Error('Disabled mount exposed surface');
const mount=mountStudioExtraCustomer(document.querySelector('#app'),mountOptions);
if(!mount.mounted)throw Error('Verified candidate mount unavailable');
globalThis.hasExtraUnsaved=()=>mount.hasUnsaved();
globalThis.revokeSurface=()=>{surfaceAvailable=false;mount.refresh();};
globalThis.reloginSameAccount=()=>{sessionGeneration++;mount.refresh();};
globalThis.switchAccount=()=>{actor=accounts[1];sessionGeneration++;mount.refresh();};
let commercial;
const commercialOptions={enabled:true,historyEnabled:true,available:()=>document.querySelector('#app').isConnected,currentAccount,
 liveInvoke:async(name,body,options)=>{
  if(options.sessionGuard()!==true)throw Object.assign(Error('account changed'),{code:'ACCOUNT_CHANGED'});
  const route=name==='studio-premium-catalog'&&body.action==='history'?'/api/history':name==='studio-premium-checkout'&&body.action==='recover'?'/api/recover':null;
  if(!route)throw Error('Read-only browser proof');
  const r=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+actor.token},body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok)throw Object.assign(Error('operation rejected'),{code:data.error||'UNAVAILABLE',status:r.status});return data;
 }};
globalThis.commercialStart=index=>{actor=accounts[index];sessionGeneration++;commercial=mountStudioCommercialJourney(document.querySelector('#app'),commercialOptions);if(!commercial.mounted)throw Error('commercial mount unavailable');};
globalThis.commercialSwitch=index=>{actor=accounts[index];sessionGeneration++;commercial.refresh();};
globalThis.commercialDispose=()=>commercial.dispose();
globalThis.ready=true;
</script></html>`;
const allowed=new Set(['studio-extra-workspace-ui-candidate.mjs','studio-extra-workspace-candidate.mjs','studio-document-v1.mjs','studio-extra-customer-transport-v1.mjs','studio-extra-customer-mount-v1.mjs','studio-premium-commercial-journey-v1.mjs','studio-premium-history-ui-v1.mjs','studio-premium-catalog-ui-v1.mjs','studio-premium-catalog-client-v1.mjs','studio-premium-checkout-transport-v1.mjs','studio-premium-checkout-ui-candidate.mjs','studio-premium-checkout-client-candidate.mjs']);
const commercialReads=[];
const server=createServer(async(req,res)=>{
 if(req.method==='POST'&&['/api/history','/api/recover'].includes(req.url)){
  try{
   const authorization=req.headers.authorization||'';
   const owner=[a,b,aFresh].find(account=>authorization==='Bearer '+account.token);
   if(!owner){res.writeHead(401);return res.end('{}');}
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>2048){res.writeHead(413);return res.end('{}');}chunks.push(chunk);}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   const history=req.url==='/api/history';
   if(history?body?.action!=='history':body?.action!=='recover'){res.writeHead(400);return res.end('{}');}
   commercialReads.push({owner:owner.id,fresh:owner===aFresh,action:body.action,orderId:body.orderId});
   const upstream=await fetch(base+'/functions/v1/'+(history?'studio-premium-catalog-candidate':'studio-premium-checkout-candidate'),{method:'POST',headers:{apikey:anon,Authorization:authorization,Origin:'https://tamao.com.br','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
   res.writeHead(upstream.status,{'Content-Type':'application/json','Cache-Control':'private, no-store'});return res.end(await upstream.text());
  }catch{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});return res.end('{"error":"UNAVAILABLE"}');}
 }
 if(req.method==='POST'&&req.url==='/api/extra'){
  try{
   const authorization=req.headers.authorization||'';
   if(![a.token,b.token].some(t=>authorization==='Bearer '+t)){res.writeHead(401);return res.end('{}');}
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>50000){res.writeHead(413);return res.end('{}');}chunks.push(chunk);}
   const upstream=await fetch(base+'/functions/v1/studio-extra-candidate',{method:'POST',headers:{apikey:anon,Authorization:authorization,Origin:'https://tamao.com.br','Content-Type':'application/json'},body:Buffer.concat(chunks),signal:AbortSignal.timeout(30000)});
   res.writeHead(upstream.status,{'Content-Type':'application/json','Cache-Control':'private, no-store'});return res.end(await upstream.text());
  }catch{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});return res.end('{"error":"UNAVAILABLE"}');}
 }
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html);}
 const file=req.url?.split('/').at(-1);
 if(req.url==='/scripts/'+file&&allowed.has(file)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('scripts/'+file));}
 if(req.url==='/supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs'));}
 res.writeHead(404);res.end();
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port;
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+root,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
let ws;
try{
 let target;
 for(let i=0;i<100&&!target;i++){try{const port=fs.readFileSync(path.join(root,'DevToolsActivePort'),'utf8').split('\n')[0];target=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json())).find(t=>t.type==='page');}catch{}if(!target)await sleep(200);}
 assert.ok(target);ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('CDP connection timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(t);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const pending=new Map();
 const send=(method,params={})=>new Promise((ok,fail)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},15000);pending.set(id,{ok,fail,t});ws.send(JSON.stringify({id,method,params}));});
 ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.t);m.error?p.fail(Error(m.error.message)):p.ok(m.result);});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=async(expression)=>{for(let i=0;i<100;i++){try{if(await ev(expression))return;}catch{}await sleep(100);}throw Error('workspace wait '+expression);};
 const find=label=>'[...document.querySelectorAll("#app button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
 const click=async label=>{const f=find(label);await wait('!!('+f+')&&!('+f+').disabled');await ev('('+f+').click()');};
 const input=async(index,value)=>ev('(()=>{const e=document.querySelectorAll("#app input,#app textarea")['+index+'];e.focus();e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url});await wait('globalThis.ready===true');
 await click('Atualizar projetos');
 await wait('document.querySelector("#app").innerText.includes("Versão 2")');
 const open='[...document.querySelectorAll("#app .studio-model-option")][0]';
 await wait('!!('+open+')&&!('+open+').disabled');
 await ev('('+open+').click()');
 await wait('document.querySelector("#app").innerText.includes("Versão 2 salva.")');
 const oldTitle=await ev('document.querySelector("#app input").value');
 assert.ok(oldTitle==='A'||oldTitle==='B');
 await click('Exportar HTML');assert.ok((await ev('downloaded')).includes('<title>'+oldTitle+'</title>'));
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'));}
 await revoke();
 await input(0,'Rascunho local após estorno');
 assert.equal(await ev('globalThis.hasExtraUnsaved()'),true);
 await click('Salvar na conta');await wait('document.querySelector("#app").innerText.includes("Seus arquivos continuam acessíveis.")');
 assert.equal(await ev('document.querySelector("#app input").value'),'Rascunho local após estorno');
 await click('Exportar HTML');assert.ok((await ev('downloaded')).includes('Rascunho local após estorno'));
 // Explicitly reopen the authoritative saved document after the rejected edit.
 await ev('('+open+').click()');
 await wait('document.querySelector("#app").innerText.includes("Versão 2 salva.")');
 assert.equal(await ev('document.querySelector("#app input").value'),oldTitle);
 await click('Exportar HTML');
 assert.ok((await ev('downloaded')).includes('<title>'+oldTitle+'</title>'));
 // Simulate a new session generation for the same disposable Auth identity.
 // The previous document must disappear before any new authorized read.
 await ev('reloginSameAccount()');
 assert.equal(await ev('document.querySelector("#app input").value'),'');
 assert.equal(await ev('document.querySelectorAll("#app .studio-model-option").length'),0);
 await click('Atualizar projetos');
 await wait('document.querySelector("#app").innerText.includes("Versão 2")');
 await ev('('+open+').click()');
 await wait('document.querySelector("#app").innerText.includes("Versão 2 salva.")');
 assert.equal(await ev('document.querySelector("#app input").value'),oldTitle);
 await ev('switchAccount()');assert.equal(await ev('document.querySelector("#app input").value'),'');
 await click('Atualizar projetos');await wait('!document.querySelector("#app").innerText.includes("Processando")');
 assert.equal(await ev('document.querySelectorAll("#app .studio-model-option").length'),0);
 assert.equal(await ev('document.querySelector("#app input").value'),'');
 await ev('globalThis.revokeSurface()');
 assert.equal(await ev('document.querySelector("#app").children.length'),0);
 assert.equal(await ev('globalThis.hasExtraUnsaved()'),false);
 console.log('STUDIO_EXTRA_REAL_BROWSER_OK: Chrome, real local Auth tokens, gateway, persisted project, export, refund denial, account isolation, responsive widths');
 // Same Chrome, actual disposable Auth tokens, actual history and checkout
 // RPCs through the local gateway. The fixture proxy accepts reads only.
 await ev('commercialStart(0)');
 assert.equal(commercialReads.length,0);
 await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===2');
 assert.ok(await ev('document.querySelector(".studio-premium-history").innerText.includes("Pagamento estornado")&&document.querySelector(".studio-premium-history").innerText.includes("Aguardando pagamento")'));
 await click('Consultar pedido');await wait('document.querySelectorAll(".studio-premium-checkout").length===1');
 assert.equal(commercialReads.length,1);
 assert.equal(await ev('('+find('Gerar Pix')+').hidden'),true);
 await click('Consultar cobrança');await wait('document.querySelector(".studio-premium-checkout").innerText.includes("Pagamento revertido")');
 assert.equal(commercialReads.at(-1).orderId,order);
 const second='[...document.querySelectorAll(".studio-premium-history article button")][1]';
 await ev('('+second+').click()');await click('Consultar cobrança');
 await wait('document.querySelector(".studio-premium-checkout").innerText.includes("recuperação")');
 assert.equal(commercialReads.at(-1).orderId,checkoutOrder);
 await ev('commercialSwitch(2)');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 await ev('commercialStart(2)');await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===2');
 await click('Consultar pedido');await click('Consultar cobrança');await wait('document.querySelector(".studio-premium-checkout").innerText.includes("Pagamento revertido")');
 assert.equal(commercialReads.at(-1).orderId,order);assert.equal(commercialReads.at(-1).fresh,true);
 await ev('commercialSwitch(1)');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 await ev('commercialStart(1)');await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===1');
 await click('Consultar pedido');await click('Consultar cobrança');await wait('document.querySelector(".studio-premium-checkout").innerText.includes("Pagamento revertido")');
 assert.equal(commercialReads.at(-1).orderId,liveOrder);assert.equal(commercialReads.at(-1).owner,b.id);
 assert.ok(commercialReads.every(r=>r.action==='history'||r.action==='recover'));
 await ev('commercialDispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 console.log('STUDIO_PREMIUM_REAL_HISTORY_BROWSER_OK: actual local gateway, two real sessions of same owner, other owner, persisted orders, terminal refund, recovery only');
 }finally{
 ws?.close();
 const stopped=()=>child.exitCode!==null||child.signalCode!==null;
 if(!stopped()){
  const exited=new Promise(ok=>child.once('exit',ok));
  child.kill('SIGTERM');
  await Promise.race([exited,sleep(2000)]);
  if(!stopped()){child.kill('SIGKILL');await Promise.race([exited,sleep(2000)]);}
 }
 await new Promise(ok=>server.close(ok));
 // Chrome helpers can briefly retain or recreate files after the parent exits.
 // Retry only within Node's bounded recursive removal; persistent failures still fail CI.
 fs.rmSync(root,{recursive:true,force:true,maxRetries:8,retryDelay:150});
}

}
