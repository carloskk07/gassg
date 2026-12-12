import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
// Real Chromium + local synthetic adapter. No production session or network.
assert.equal(process.env.CI,'true');
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-extra-chrome-'));
const html="<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Checkout CI</title><style>*{box-sizing:border-box}body{font:16px system-ui;margin:12px}button,textarea{font:inherit;max-width:100%;min-height:42px}button{white-space:normal;margin:4px}.card{border:1px solid #aaa;border-radius:14px}[hidden]{display:none!important}</style><main id=\"app\"></main><script type=\"module\">\nimport {mountPremiumCheckout} from '/scripts/studio-premium-checkout-ui-candidate.mjs';\nconst a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',orderId='10000000-0000-4000-8000-000000000003';\nlet actor={id:a,verified:true,sessionKey:'generation-1'},allow=false,mode='normal',release;\nglobalThis.calls=[];globalThis.copied='';\nconst tlv=(tag,v)=>tag+String(v.length).padStart(2,'0')+v;\nconst raw='000201010212'+tlv('26',tlv('00','br.gov.bcb.pix')+tlv('25','pix.example.invalid/fixture'))+'520400005303986540519.905802BR'+tlv('59','FIXTURE')+tlv('60','SAO GABRIEL')+'6304';\nlet crc=65535;for(const byte of new TextEncoder().encode(raw)){crc^=byte<<8;for(let j=0;j<8;j++)crc=((crc<<1)^((crc&32768)?4129:0))&65535;}\nconst code=raw+crc.toString(16).toUpperCase().padStart(4,'0');globalThis.fixtureCode=code;\nconst reply=(state,extra={})=>({source:'studio_premium_checkout_candidate_v1',state,...extra});\nconst invoke=async(body,owner,options)=>{if(!options.sessionGuard())throw Error('stale session');calls.push({body,owner});if(mode==='delay')await new Promise(ok=>release=ok);if(mode==='paid')return reply('not_payable');if(['payment_confirmed','access_active','access_expired','held','reversed'].includes(mode))return reply(mode);if(mode==='expired')return reply('payable',{pix:{copyPaste:code,expiresAt:new Date(Date.now()-1000).toISOString(),grossCents:1990}});return body.action==='request'?reply('recover'):reply('payable',{pix:{copyPaste:code,expiresAt:new Date(Date.now()+60000).toISOString(),grossCents:1990}});};\nconst checkoutOptions={enabled:true,currentAccount:()=>actor,orderId,invoke,confirmAction:()=>allow,copyText:async v=>{if(globalThis.failCopy===true)throw Error('clipboard denied');globalThis.copied=v;}};\nconst recovery=mountPremiumCheckout(document.querySelector('#app'),checkoutOptions);\nif(![...document.querySelectorAll('#app button')].find(b=>b.textContent==='Gerar Pix')?.hidden)throw Error('Recovery mode exposed issuance');\nrecovery.dispose();\nconst mount=mountPremiumCheckout(document.querySelector('#app'),{...checkoutOptions,issuanceEnabled:true});\nglobalThis.approve=()=>{allow=true;};globalThis.setMode=v=>{mode=v;};globalThis.release=()=>release?.();globalThis.relogin=()=>{actor={id:a,verified:true,sessionKey:'generation-2'};mount.refresh();};globalThis.switchAccount=()=>{actor={id:b,verified:true,sessionKey:'generation-b'};mount.refresh();};globalThis.dispose=()=>mount.dispose();globalThis.ready=true;\n</script></html>";
const allowed=new Set(['studio-premium-checkout-ui-candidate.mjs','studio-premium-checkout-client-candidate.mjs','studio-premium-admin-ui-candidate.mjs','studio-premium-catalog-ui-v1.mjs','studio-premium-catalog-client-v1.mjs','studio-premium-checkout-transport-v1.mjs','studio-premium-commercial-journey-v1.mjs','studio-premium-history-ui-v1.mjs']);
const sharedAllowed=new Set(['studio-premium-admin-api-candidate-v1.mjs','domain.js','studio-sector-delivery-registry-candidate-v1.mjs']);
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html);}
 if(req.url==='/js/qr-generator.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('js/qr-generator.js'));}
 const file=req.url?.split('/').at(-1);
 if(req.url==='/scripts/'+file&&allowed.has(file)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('scripts/'+file));}
 if(req.url==='/supabase/functions/_shared/'+file&&sharedAllowed.has(file)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('supabase/functions/_shared/'+file));}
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

 await click('Gerar Pix');await sleep(100);assert.equal(await ev('calls.length'),0);
 await ev('approve()');await click('Gerar Pix');await wait('document.querySelector("canvas").width>0&&document.querySelector("canvas").style.display==="block"');
 assert.equal(await ev('document.querySelector("textarea").value'),await ev('fixtureCode'));
 assert.equal(await ev('calls.filter(x=>x.body.action==="request").length'),1);
 assert.equal(await ev('('+find('Gerar Pix')+').disabled'),true);
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Aguardando pagamento Pix")'));
 await click('Copiar código Pix');await wait('copied===fixtureCode');
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Tempo restante:")'));
 await ev('globalThis.failCopy=true');
 await click('Copiar código Pix');await wait('document.querySelector("#app").innerText.includes("Cópia automática indisponível")');
 assert.equal(await ev('document.activeElement===document.querySelector("#app textarea")'),true);
 assert.equal(await ev('document.querySelector("#app textarea").selectionEnd-document.querySelector("#app textarea").selectionStart'),await ev('fixtureCode.length'));
 await ev('globalThis.failCopy=false');
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'checkout overflow '+width);}
 await ev('setMode("expired")');await click('Consultar cobrança');await wait('document.querySelector("#app").innerText.includes("prazo desta cobrança terminou")');
 assert.equal(await ev('document.querySelector("textarea").value'),'');assert.equal(await ev('document.querySelector("canvas").width'),0);
 await ev('setMode("paid")');await click('Consultar cobrança');await wait('document.querySelector("#app").innerText.includes("Isso não confirma a entrega")');
 for(const [state,label] of [['payment_confirmed','Aguardando liberação do benefício'],['access_active','Benefício Premium ativo'],['access_expired','A validade do benefício terminou'],['held','Benefício suspenso'],['reversed','Pagamento revertido']]){
  await ev('setMode('+JSON.stringify(state)+')');await click('Consultar cobrança');await wait('document.querySelector("#app").innerText.includes('+JSON.stringify(label)+')');
  assert.equal(await ev('document.querySelector("textarea").value'),'');assert.equal(await ev('document.querySelector("canvas").width'),0);
 }
 await ev('setMode("delay")');await click('Consultar cobrança');await wait('document.querySelector("#app").innerText.includes("Consultando")');
 await ev('relogin()');await ev('release()');await sleep(200);
 assert.equal(await ev('document.querySelector("textarea").value'),'');assert.equal(await ev('document.querySelector("canvas").width'),0);
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Consulte ou gere")'));
 await ev('setMode("normal")');await click('Consultar cobrança');await wait('document.querySelector("textarea").value===fixtureCode');
 await ev('setMode("delay")');await click('Consultar cobrança');await wait('document.querySelector("#app").innerText.includes("Consultando")');
 await ev('switchAccount()');await ev('release()');await sleep(200);
 assert.equal(await ev('document.querySelector("textarea").value'),'');assert.equal(await ev('document.querySelector("canvas").width'),0);
 await ev('dispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 await ev(`(async()=>{
 const {mountStudioPremiumCatalog}=await import('/scripts/studio-premium-catalog-ui-v1.mjs');
 const root=document.querySelector('#app'),id='10000000-0000-4000-8000-000000000001',offerId='10000000-0000-4000-8000-000000000004',orderId='10000000-0000-4000-8000-000000000003',key='10000000-0000-4000-8000-000000000005';
 let actor={id,verified:true,sessionKey:'1'},mode='missing',calls=[],lost=true;
 globalThis.catalogCalls=calls;globalThis.catalogOrder='';
 const offer={id:offerId,productKey:'studio_extra_projects',policyVersion:'fixture-v1',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'};
 const view=mountStudioPremiumCatalog(root,{enabled:true,currentAccount:()=>actor,requestId:()=>key,resolveTerms:async version=>mode==='missing'?null:{version,text:'Condições exclusivamente de teste.'},invoke:async(body,owner,options)=>{if(!options.sessionGuard()||owner!==id)throw Error('session');calls.push(body);if(body.action==='catalog')return {source:'studio_premium_catalog_candidate_v1',offer,intentAvailable:true};if(lost){lost=false;throw Error('ack lost');}return {source:'studio_premium_catalog_candidate_v1',state:'intent_created',orderId};},onOrder:(order,options)=>{if(options.sessionGuard())globalThis.catalogOrder=order;}});
 globalThis.enableTerms=()=>{mode='ready';};
 globalThis.catalogDispose=()=>view.dispose();
 })()`);
 await click('Consultar oferta');await wait('document.querySelector("#app").innerText.includes("Condições indisponíveis")');
 assert.equal(await ev('('+find('Registrar pedido')+').disabled'),true);
 await ev('enableTerms()');await click('Consultar oferta');await wait('document.querySelector("#app").innerText.includes("Condições exclusivamente de teste")');
 assert.equal(await ev('document.querySelector(".studio-premium-catalog [aria-current=step]").textContent'),'Escolha e condições');
 assert.ok(await ev('document.querySelector(".studio-premium-catalog").innerText.includes("Valor total da oferta")'));
 assert.ok(await ev('document.querySelector(".studio-premium-catalog").innerText.includes("Mais espaço para seus projetos")'));
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'catalog overflow '+width);}

 assert.equal(await ev('('+find('Registrar pedido')+').disabled'),true);
 await ev('document.querySelector("#app input[type=checkbox]").click()');
 await click('Registrar pedido');await wait('document.querySelector("#app").innerText.includes("Pedido sem confirmação")');
 await click('Recuperar mesmo pedido');await wait('document.querySelector("#app").innerText.includes("Pedido registrado.")');
 assert.deepEqual(await ev('catalogCalls.filter(x=>x.action==="intent")[0]'),await ev('catalogCalls.filter(x=>x.action==="intent")[1]'));
 assert.equal(await ev('catalogOrder'),'');
 await click('Consultar pagamento');await wait('catalogOrder.length===36');
 await ev('catalogDispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 console.log('STUDIO_PREMIUM_CATALOG_BROWSER_OK: approved terms required, explicit consent, exact intent replay, separate handoff');
 await ev(`(async()=>{
 const {mountStudioCommercialJourney}=await import('/scripts/studio-premium-commercial-journey-v1.mjs');
 const root=document.querySelector('#app'),id='10000000-0000-4000-8000-000000000001',offerId='10000000-0000-4000-8000-000000000004',orderId='10000000-0000-4000-8000-000000000003',key='10000000-0000-4000-8000-000000000005';
 let actor={id,verified:true,sessionKey:'1'},available=true,release;
 const offer={id:offerId,productKey:'studio_extra_projects',policyVersion:'fixture-v1',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'};
 globalThis.journeyCalls=[];
 const deps={available:()=>available,currentAccount:()=>actor,requestId:()=>key,resolveTerms:async version=>({version,text:'Condições exclusivamente de teste.'}),liveInvoke:async(name,body,options)=>{
 if(!options.sessionGuard())throw Error('stale');journeyCalls.push({name,body});
 if(name==='studio-premium-catalog')return body.action==='catalog'?{source:'studio_premium_catalog_candidate_v1',offer,intentAvailable:true}:{source:'studio_premium_catalog_candidate_v1',state:'intent_created',orderId};
 if(name!=='studio-premium-checkout'||body.action!=='recover'||body.orderId!==orderId)throw Error('unexpected transport');
 await new Promise(ok=>release=ok);return {source:'studio_premium_checkout_candidate_v1',state:'payment_confirmed'};
 }};
 const inactive=mountStudioCommercialJourney(root,deps);
 if(inactive.mounted||root.children.length)throw Error('default gate');
 const view=mountStudioCommercialJourney(root,{...deps,enabled:true});
 if(!view.mounted)throw Error('mount failed');
 globalThis.journeyRelogin=()=>{actor={...actor,sessionKey:'2'};view.refresh();};
 globalThis.journeyRelease=()=>release?.();
 globalThis.journeyDispose=()=>view.dispose();
 })()`);
 assert.equal(await ev('journeyCalls.length'),0);
 await click('Consultar oferta');await wait('document.querySelector("#app").innerText.includes("Condições exclusivamente de teste")');
 await ev('document.querySelector("#app input[type=checkbox]").click()');
 await click('Registrar pedido');await wait('document.querySelector("#app").innerText.includes("Pedido registrado.")');
 assert.equal(await ev('journeyCalls.length'),2);
 assert.equal(await ev('document.querySelectorAll(".studio-premium-checkout").length'),0);
 await click('Consultar pagamento');await wait('document.querySelectorAll(".studio-premium-checkout").length===1');
 assert.equal(await ev('journeyCalls.length'),2);
 assert.equal(await ev('('+find('Gerar Pix')+').hidden'),true);
 await click('Consultar pagamento');assert.equal(await ev('document.querySelectorAll(".studio-premium-checkout").length'),1);
 await click('Consultar cobrança');await wait('journeyCalls.length===3');
 assert.deepEqual(await ev('journeyCalls[2]'),{name:'studio-premium-checkout',body:{action:'recover',orderId:'10000000-0000-4000-8000-000000000003'}});
 await ev('journeyRelogin()');await ev('journeyRelease()');await sleep(200);
 assert.equal(await ev('document.querySelector("#app").children.length'),0);
 await ev('journeyDispose()');
 console.log('STUDIO_PREMIUM_COMMERCIAL_JOURNEY_OK: explicit order to recovery, no issuance, one checkout and revoked session disposal');
 await ev(`(async()=>{
 const {mountStudioCommercialJourney}=await import('/scripts/studio-premium-commercial-journey-v1.mjs');
 const root=document.querySelector('#app'),id='10000000-0000-4000-8000-000000000001',offerId='10000000-0000-4000-8000-000000000004',orderId='10000000-0000-4000-8000-000000000003',key='10000000-0000-4000-8000-000000000005';
 const actor={id,verified:true,sessionKey:'issuance-fixture'},offer={id:offerId,productKey:'studio_extra_projects',policyVersion:'fixture-v1',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'};
 let approved=false;globalThis.issuanceCalls=[];globalThis.approveIssuance=()=>approved=true;
 const view=mountStudioCommercialJourney(root,{enabled:true,issuanceEnabled:true,confirmAction:()=>approved,available:()=>true,currentAccount:()=>actor,requestId:()=>key,resolveTerms:async version=>({version,text:'Condições exclusivamente de teste.'}),liveInvoke:async(name,body,options)=>{
 if(!options.sessionGuard())throw Error('stale');issuanceCalls.push({name,body});
 if(name==='studio-premium-catalog')return body.action==='catalog'?{source:'studio_premium_catalog_candidate_v1',offer,intentAvailable:true}:{source:'studio_premium_catalog_candidate_v1',state:'intent_created',orderId};
 if(name!=='studio-premium-checkout'||body.orderId!==orderId)throw Error('unexpected operation');
 return {source:'studio_premium_checkout_candidate_v1',state:body.action==='request'?'recover':'payment_confirmed'};
 }});
 globalThis.issuanceDispose=()=>view.dispose();
 })()`);
 await click('Consultar oferta');await wait('document.querySelector("#app").innerText.includes("Condições exclusivamente de teste")');
 await ev('document.querySelector("#app input[type=checkbox]").click()');
 await click('Registrar pedido');await wait('document.querySelector("#app").innerText.includes("Pedido registrado.")');
 await click('Consultar pagamento');await wait('document.querySelectorAll(".studio-premium-checkout").length===1');
 assert.equal(await ev('('+find('Gerar Pix')+').hidden'),false);
 await click('Gerar Pix');await sleep(100);assert.equal(await ev('issuanceCalls.length'),2);
 await ev('approveIssuance()');await click('Gerar Pix');await wait('issuanceCalls.length===4');
 assert.deepEqual(await ev('issuanceCalls.slice(2).map(x=>x.body.action)'),['request','recover']);
 assert.equal(await ev('('+find('Gerar Pix')+').disabled'),true);
 await ev('issuanceDispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 console.log('STUDIO_PREMIUM_CUSTOMER_ISSUANCE_OK: explicit candidate opt-in, accepted terms, confirmation, one request and recovery');

 await ev(`(async()=>{
 const {mountStudioCommercialJourney}=await import('/scripts/studio-premium-commercial-journey-v1.mjs');
 const root=document.querySelector('#app'),id='10000000-0000-4000-8000-000000000001';
 let actor={id,verified:true,sessionKey:'fresh-login'},mode='normal',release;
 const items=Array.from({length:11},(_,i)=>({id:'10000000-0000-4000-8000-'+String(30-i).padStart(12,'0'),createdAt:'2026-01-01T00:00:00.123'+String(999-i).padStart(3,'0')+'Z',productKey:'studio_extra_projects',grossCents:1990,durationDays:30,currency:'BRL',state:i===0?'reversed':'awaiting_payment'}));
 globalThis.historyCalls=[];globalThis.historyItems=items;
 const deps={enabled:true,historyEnabled:true,issuanceEnabled:true,confirmAction:()=>true,available:()=>true,currentAccount:()=>actor,liveInvoke:async(name,body,options)=>{
 if(!options.sessionGuard())throw Error('stale');historyCalls.push({name,body});
 if(name==='studio-premium-catalog'&&body.action==='history'){
  if(mode==='fail')throw Error('offline');
  if(mode==='empty')return {source:'studio_premium_catalog_candidate_v1',orders:[],nextCursor:null};
  const last=items[9];return {source:'studio_premium_catalog_candidate_v1',orders:body.cursor?[items[10]]:items.slice(0,10),nextCursor:body.cursor?null:{id:last.id,createdAt:last.createdAt}};
 }
 if(name==='studio-premium-checkout'&&body.action==='recover'){if(mode==='delay')await new Promise(ok=>release=ok);return {source:'studio_premium_checkout_candidate_v1',state:'payment_confirmed'};}
 throw Error('unexpected operation');
 }};
 let view=mountStudioCommercialJourney(root,deps);
 globalThis.historyMode=v=>{mode=v;};globalThis.historyRelease=()=>release?.();
 globalThis.historyRelogin=()=>{actor={...actor,sessionKey:'another-login'};view.refresh();};
 globalThis.historyRemount=()=>{view=mountStudioCommercialJourney(root,deps);};
 globalThis.historyDispose=()=>view.dispose();
 })()`);
 assert.equal(await ev('historyCalls.length'),0);
 await ev('historyMode("empty")');await click('Consultar meus pedidos');await wait('document.querySelector("#app").innerText.includes("Nenhum pedido encontrado.")');
 await ev('historyMode("fail")');await click('Consultar meus pedidos');await wait('document.querySelector("#app").innerText.includes("Histórico indisponível")');
 assert.equal(await ev('document.querySelectorAll(".studio-premium-history article").length'),0);
 await ev('historyMode("normal")');await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===10');
 assert.ok(await ev('document.querySelector(".studio-premium-history").innerText.includes("Pagamento estornado")'));
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'history overflow '+width);}
 await click('Próximos pedidos');await wait('document.querySelector(".studio-premium-history").innerText.includes("Página 2")');
 assert.deepEqual(await ev('historyCalls.at(-1).body.cursor'),await ev('({id:historyItems[9].id,createdAt:historyItems[9].createdAt})'));
 await click('Consultar pedido');await wait('document.querySelectorAll(".studio-premium-checkout").length===1');
 assert.equal(await ev('('+find('Gerar Pix')+').hidden'),true);
 await ev('historyMode("delay")');await click('Consultar cobrança');await wait('historyCalls.at(-1).body.action==="recover"');
 assert.equal(await ev('historyCalls.at(-1).body.orderId'),await ev('historyItems[10].id'));
 await ev('historyMode("normal")');await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===10');
 await click('Consultar pedido');await wait('document.querySelectorAll(".studio-premium-checkout").length===1');
 await ev('historyRelease()');await sleep(200);
 assert.equal(await ev('document.querySelector(".studio-premium-checkout").innerText.includes("Aguardando liberação")'),false);
 await click('Consultar cobrança');await wait('document.querySelector(".studio-premium-checkout").innerText.includes("Aguardando liberação")');
 assert.equal(await ev('historyCalls.at(-1).body.orderId'),await ev('historyItems[0].id'));
 await ev('historyRelogin()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 await ev('historyRemount()');await click('Consultar meus pedidos');await wait('document.querySelectorAll(".studio-premium-history article").length===10');
 await click('Consultar pedido');await click('Consultar cobrança');await wait('document.querySelector(".studio-premium-checkout").innerText.includes("Aguardando liberação")');
 assert.equal(await ev('historyCalls.some(x=>x.body.action==="request"||x.body.action==="intent")'),false);
 await ev('historyDispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 console.log('STUDIO_PREMIUM_HISTORY_BROWSER_OK: empty/error, microsecond cursor, responsive widths, fixed-order recovery, stale checkout disposal and fresh login');

 await ev(`(async()=>{
 const {mountStudioPremiumAdmin}=await import('/scripts/studio-premium-admin-ui-candidate.mjs');
 let a={id:'10000000-0000-4000-8000-000000000001',role:'finance'},mode='normal',resolve;
 globalThis.adminCalls=[];
 const fixture=days=>{const now=Date.now();return {source:'studio_premium_admin_candidate_v1',readOnly:true,moneyMoved:false,periodBasis:'order_created_at',from:new Date(now-days*86400000).toISOString(),to:new Date(now).toISOString(),currency:'BRL',microcentsPerCent:1000000,notBankBalance:true,
 controls:{checkout:false,delivery:false,net:false,realization:false,pool:false,redemption:false,directCommission:false},
 orders:{orders:1,orderedGrossCents:1990,confirmedOrders:1,confirmedGrossCents:1990,historicalVerifiedNetCents:1970,historicalRealizedNetCents:1970,currentlyRealizedNetCents:1970,blockedRealizedNetCents:0,reversedGrossCents:0,awaitingRelease:0,awaitingDelivery:0,awaitingCompletion:0,awaitingRecheck:0,reviewOrBlocked:0},
 pool:{sources:1,historicalMicrocents:197000000,pendingMicrocents:197000000,unallocatedMicrocents:0,reversedMicrocents:0,redeemableMicrocents:0,availableCents:0},direct:{awards:1,historicalCents:39,pendingCents:39,reversedCents:0,availableCents:0,policy:{configured:true,accrualEnabled:false,inviterBps:200,maturityDays:7,termsApproved:true}}};};
 const invoke=async(body,id)=>{adminCalls.push({body,id});if(mode==='delay')await new Promise(ok=>resolve=ok);const data=fixture(body.days);if(mode==='invalid')data.pool.availableCents=1;return data;};
 const root=document.querySelector('#app');
 mountStudioPremiumAdmin(root,{enabled:false,currentAccount:()=>a,invoke});
 if(root.children.length)throw Error('disabled route mounted');
 const admin=mountStudioPremiumAdmin(root,{enabled:true,currentAccount:()=>a,invoke});
 globalThis.adminRefresh=()=>admin.refresh();
 globalThis.adminMode=v=>{mode=v;};
 globalThis.adminRelease=()=>resolve?.();
 globalThis.adminSwitch=(role,id)=>{a={id,role};admin.identityChanged();};
 globalThis.adminDispose=()=>admin.dispose();
 })()`);
 await ev('adminRefresh()');await wait('document.querySelector("#app").innerText.includes("19,70")');
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Comissões diretas pendentes")&&document.querySelector("#app").innerText.includes("0,39")&&document.querySelector("#app").innerText.includes("Resgate bloqueado")'));
 assert.equal(await ev('adminCalls[0].body.days'),30);
 assert.equal(await ev('adminCalls[0].id'),'10000000-0000-4000-8000-000000000001');
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'admin overflow '+width);}
 await ev('(()=>{const s=document.querySelector("#app select");s.value="7";s.dispatchEvent(new Event("change"))})()');
 await wait('adminCalls.length===2&&document.querySelector("#app").innerText.includes("19,70")');
 assert.equal(await ev('adminCalls[1].body.days'),7);
 await ev('adminMode("invalid")');await ev('adminRefresh()');await wait('document.querySelector("#app").innerText.includes("Não foi possível confirmar")');
 assert.equal(await ev('document.querySelector("#app").innerText.includes("19,70")'),false);
 await ev('adminMode("delay")');await ev('void adminRefresh()');await wait('document.querySelector("#app").innerText.includes("Conferindo indicadores")');
 await ev('adminSwitch("customer","10000000-0000-4000-8000-000000000002")');await ev('adminRelease()');await sleep(300);
 assert.equal(await ev('document.querySelector("#app").innerText.includes("19,70")'),false);
 await ev('adminRefresh()');assert.ok(await ev('document.querySelector("#app").innerText.includes("Acesso restrito")'));assert.equal(await ev('adminCalls.length'),4);
 await ev('adminSwitch("finance","10000000-0000-4000-8000-000000000002")');await ev('adminMode("normal")');await ev('adminRefresh()');await wait('document.querySelector("#app").innerText.includes("19,70")');
 assert.equal(await ev('adminCalls.at(-1).id'),'10000000-0000-4000-8000-000000000002');
 await ev('adminDispose()');assert.equal(await ev('document.querySelector("#app").children.length'),0);
 console.log('STUDIO_PREMIUM_ADMIN_CHROME_OK: real local browser, three viewports, period selection, invalid totals, role and identity fencing, disabled mount, teardown');
 console.log('STUDIO_PREMIUM_CHECKOUT_CHROME_OK: real local QR, explicit consent, copy, 320/390/1280, expiry, no inferred delivery, stale session and teardown');
}finally{
 // Chrome can retain profile writers briefly after the parent exits.
 // Wait for termination, then retry only transient filesystem cleanup errors.
 ws?.close();
 const stopped=()=>child.exitCode!==null||child.signalCode!==null;
 if(!stopped()){
  const closed=new Promise(ok=>child.once('exit',ok));
  child.kill('SIGTERM');
  await Promise.race([closed,sleep(2000)]);
  if(!stopped()){
   child.kill('SIGKILL');
   await Promise.race([closed,sleep(2000)]);
  }
 }
 try{
  await new Promise(ok=>server.close(ok));
 }finally{
  await fs.promises.rm(root,{recursive:true,force:true,maxRetries:8,retryDelay:200});
 }
}
