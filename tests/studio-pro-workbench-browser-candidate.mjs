import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/studio-business-kit-workspace-candidate.css"><script type="module" src="/test.mjs"></script>';
const modules=new Set(["/scripts/studio-pro-workbench-candidate-v1.mjs","/scripts/studio-business-kit-workspace-candidate-v1.mjs","/scripts/studio-business-kit-candidate-v1.mjs","/scripts/studio-premium-suites-candidate-v1.mjs","/scripts/studio-specialized-kits-candidate-v1.mjs","/scripts/studio-specialized-kits-workspace-candidate-v1.mjs","/scripts/studio-suite-discovery-candidate-v1.mjs","/scripts/studio-brand-kit-candidate-v1.mjs","/scripts/studio-portable-brand-candidate-v1.mjs","/scripts/studio-branded-quote-candidate-v1.mjs","/scripts/studio-sale-scenarios-candidate-v1.mjs","/scripts/studio-discount-batch-candidate-v1.mjs","/scripts/studio-local-integrity-candidate-v1.mjs","/scripts/studio-campaign-factory-candidate-v1.mjs","/scripts/studio-campaign-factory-workspace-candidate-v1.mjs","/scripts/studio-campaign-png-browser-candidate-v1.mjs","/scripts/studio-collection/zip.js","/scripts/studio-editorial-production-candidate-v1.mjs","/scripts/studio-editorial-workspace-candidate-v1.mjs","/scripts/studio-suite-portable-project-candidate-v1.mjs"]);
const source="import {mountStudioProWorkbench} from '/scripts/studio-pro-workbench-candidate-v1.mjs';\nconst eq=(a,b,m)=>{if(a!==b)throw Error(m+': '+a+' != '+b);};const ok=(v,m)=>{if(!v)throw Error(m);};\nconst root=document.createElement('main');document.body.append(root);let account={id:'a',verified:true,sessionKey:'one'},allow=true,discard=false;const opts={enabled:true,available:()=>allow,currentAccount:()=>account,confirmDiscard:()=>discard,save:()=>{throw Error('unexpected download');}};eq(mountStudioProWorkbench(root,{...opts,enabled:false}).mounted,false,'closed');eq(mountStudioProWorkbench(root,{...opts,currentAccount:()=>null}).mounted,false,'no account');const hub=mountStudioProWorkbench(root,opts),button=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);eq(hub.mounted,true,'mounted');button('Abrir Suítes profissionais').click();eq(root.querySelector('[name=suiteSector]').options.length,50,'all suites');ok(button('Salvar projeto completo'),'portable project in hub');const name=root.querySelector('[name=name]');name.value='Minha marca';name.dispatchEvent(new Event('input',{bubbles:true}));eq(hub.hasUnsaved(),true,'dirty');button('Abrir Fábrica de Campanhas').click();eq(name.value,'Minha marca','decline preserves');ok(root.querySelector('[name=suiteSector]'),'same editor');discard=true;button('Abrir Fábrica de Campanhas').click();ok(root.querySelector('[name=headline]'),'campaign mounted');eq(root.querySelector('[name=suiteSector]'),null,'old editor disposed');eq(hub.hasUnsaved(),false,'new clean');button('Abrir Planejadores Pro').click();ok(root.querySelector('[name=kit]'),'planner mounted');button('Abrir Central Editorial Pro').click();ok(root.querySelector('[name=days]'),'editorial mounted');button('Abrir Minha Empresa Pro').click();ok(root.querySelector('[name=customer]'),'business mounted');ok(document.documentElement.scrollWidth<=innerWidth,'mobile');account={...account,sessionKey:'two'};hub.refresh();eq(root.children.length,0,'session change disposes');eq(hub.hasUnsaved(),false,'no stale dirty');globalThis.result={ok:true,saves:0};";
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html);}
 if(req.url==='/test.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(source);}
 if(req.url==='/scripts/studio-business-kit-workspace-candidate.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(fs.readFileSync('.'+req.url));}
 if(modules.has(req.url)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(fs.readFileSync('.'+req.url));}
 res.writeHead(404);res.end();
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port;
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+root,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));let ws;
try{
 let target;
 for(let i=0;i<100&&!target;i++){try{const port=fs.readFileSync(path.join(root,'DevToolsActivePort'),'utf8').split('\n')[0];target=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json())).find(t=>t.type==='page');}catch{}if(!target)await sleep(200);}
 assert.ok(target);ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('CDP connect timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(t);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
 let seq=0;const pending=new Map(),errors=[];
 const send=(method,params={})=>new Promise((ok,fail)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},15000);pending.set(id,{ok,fail,t});ws.send(JSON.stringify({id,method,params}));});
 ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.t);m.error?p.fail(Error(m.error.message)):p.ok(m.result);});
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});await send('Page.navigate',{url});
 let result;
 for(let i=0;i<300;i++){if(errors.length)throw Error(errors.join('\n'));const r=await send('Runtime.evaluate',{expression:'globalThis.result||null',returnByValue:true});result=r.result.value;if(result)break;await sleep(100);}
 assert.deepEqual(result,{ok:true,saves:0});
 console.log('STUDIO_PRO_WORKBENCH_OK: five real editors, discard guard and session disposal');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
