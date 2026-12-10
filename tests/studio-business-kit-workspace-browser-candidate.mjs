import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/studio-business-kit-workspace-candidate.css"><script type="module" src="/test.mjs"></script>';
const modules=new Set(["/scripts/studio-business-kit-workspace-candidate-v1.mjs","/scripts/studio-business-kit-candidate-v1.mjs","/scripts/studio-brand-kit-candidate-v1.mjs","/scripts/studio-branded-quote-candidate-v1.mjs","/scripts/studio-sale-scenarios-candidate-v1.mjs","/scripts/studio-discount-batch-candidate-v1.mjs","/scripts/studio-local-integrity-candidate-v1.mjs","/scripts/studio-collection/zip.js"]);
const source="import {mountStudioBusinessKitCandidate} from '/scripts/studio-business-kit-workspace-candidate-v1.mjs';\nconst eq=(a,b,m)=>{if(a!==b)throw Error(m+': '+a+' != '+b);};\nconst ok=(v,m)=>{if(!v)throw Error(m);};\nconst wait=async(fn)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');};\nconst root=document.createElement('main');document.body.append(root);\neq(mountStudioBusinessKitCandidate(root).mounted,false,'closed by default');\nconst saved=[],app=mountStudioBusinessKitCandidate(root,{enabled:true,save:(blob,name)=>saved.push({blob,name})});\nconst form=root.querySelector('form'),set=(sel,v)=>{const n=form.querySelector(sel);if(!n)throw Error(sel);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));};\nconst button=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);\nset('[name=name]','Café & Arte');set('[name=initials]','CA');set('[name=reference]','ORC-1');set('[name=customer]','Cliente reservado');set('[name=issued]','2026-12-10');set('[name=validUntil]','2026-12-20');\nconst [item,scenario]=form.querySelectorAll('fieldset');const put=(row,index,value)=>{const n=row.querySelectorAll('input')[index];n.value=value;n.dispatchEvent(new Event('input',{bubbles:true}));};\nput(item,0,'Produto');put(item,1,'100,00');put(item,2,'2');put(item,3,'10');put(scenario,0,'Cenário interno');put(scenario,1,'100');set('[name=unitCost]','50,00');\nbutton('Conferir prévia').click();ok(root.querySelector('.bk-total').textContent.includes('180,00'),'totals');eq(root.querySelector('iframe').getAttribute('sandbox'),'','isolated preview');\nok(document.documentElement.scrollWidth<=innerWidth,'mobile width');for(const b of root.querySelectorAll('button'))ok(b.getBoundingClientRect().height>=44,'touch target');\nform.requestSubmit();await wait(()=>root.querySelectorAll('.bk-download').length===3);\nconst internal=button('Baixar controle interno');eq(internal.disabled,true,'private confirmation');button('Baixar divulgação').click();button('Baixar cliente').click();eq(saved.length,2,'separate downloads');\nroot.querySelector('.bk-consent input').click();internal.click();button('Baixar guia de utilização').click();eq(saved.length,4,'all files saved');\neq(saved[0].name,'tamao-marca.zip','marketing');eq(saved[1].name,'tamao-orcamento-cliente.zip','customer');eq(saved[2].name,'tamao-controle-interno.zip','private');\nfor(const s of saved.slice(0,3)){const data=new Uint8Array(await s.blob.arrayBuffer());eq(new DataView(data.buffer).getUint32(0,true),0x04034b50,'actual ZIP');}\nconst stale=button('Baixar cliente');set('[name=customer]','Outro cliente');stale.click();eq(saved.length,4,'stale cannot save');eq(root.querySelector('.bk-download'),null,'stale cleared');\nbutton('Adicionar item').click();eq(form.querySelectorAll('fieldset').length,3,'add item');button('Limpar dados').click();eq(form.querySelectorAll('fieldset').length,2,'reset removes extra');app.dispose();eq(root.children.length,0,'dispose');stale.click();eq(saved.length,4,'dispose guard');globalThis.result={ok:true,saves:4};";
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
 for(let i=0;i<150;i++){if(errors.length)throw Error(errors.join('\n'));const r=await send('Runtime.evaluate',{expression:'globalThis.result||null',returnByValue:true});result=r.result.value;if(result)break;await sleep(100);}
 assert.deepEqual(result,{ok:true,saves:4});
 console.log('STUDIO_BUSINESS_KIT_WORKSPACE_OK: separated downloads, mobile, preview, stale and private confirmation');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
