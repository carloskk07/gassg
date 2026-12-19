import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/studio-business-kit-workspace-candidate.css"><script type="module" src="/test.mjs"></script>';
const modules=new Set(["/scripts/studio-specialized-kits-workspace-candidate-v1.mjs","/scripts/studio-specialized-kits-candidate-v1.mjs","/scripts/studio-brand-kit-candidate-v1.mjs","/scripts/studio-local-integrity-candidate-v1.mjs","/scripts/studio-collection/zip.js"]);
const source="import {mountStudioSpecializedKitsCandidate} from '/scripts/studio-specialized-kits-workspace-candidate-v1.mjs';\nimport {STUDIO_SPECIALIZED_KITS} from '/scripts/studio-specialized-kits-candidate-v1.mjs';\nconst eq=(a,b,m)=>{if(a!==b)throw Error(m+': '+a+' != '+b);};const ok=(v,m)=>{if(!v)throw Error(m);};const wait=async(fn)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');};\nconst root=document.createElement('main');document.body.append(root);eq(mountStudioSpecializedKitsCandidate(root).mounted,false,'closed');const saved=[],app=mountStudioSpecializedKitsCandidate(root,{enabled:true,save:(blob,name)=>saved.push({blob,name})});const form=root.querySelector('form'),select=form.querySelector('select');eq(select.options.length,50,'all profiles');\nconst set=(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));};\nconst button=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);\nset(form.querySelector('[name=brandName]'),'Marca Teste');set(form.querySelector('[name=initials]'),'MT');\nfor(const p of STUDIO_SPECIALIZED_KITS){select.value=p.id;select.dispatchEvent(new Event('change',{bubbles:true}));const fields=form.querySelector('fieldset').querySelectorAll('input');set(fields[0],'Linha '+p.id);for(let i=1;i<4;i++)set(fields[i],p.types[i-1]==='n'?(i===2?'3':'2'):(i===2?'3,00':'2,00'));button('Conferir prévia').click();ok(root.querySelector('iframe').srcdoc.includes(p.title),'actual preview '+p.id);eq(root.querySelector('iframe').getAttribute('sandbox'),'','sandbox');\nform.requestSubmit();await wait(()=>button('Baixar ZIP'));const dl=button('Baixar ZIP');eq(dl.disabled,true,'private confirmation');root.querySelector('.bk-consent input').click();dl.click();eq(saved.at(-1).name,'tamao-'+p.id+'-pro.zip','correct package');const bytes=new Uint8Array(await saved.at(-1).blob.arrayBuffer());eq(new DataView(bytes.buffer).getUint32(0,true),0x04034b50,'ZIP');const count=saved.length;set(fields[0],'Alterado');dl.click();eq(saved.length,count,'stale rejected');ok(document.documentElement.scrollWidth<=innerWidth,'mobile width');}\neq(saved.length,50,'one download per kit');button('Adicionar linha').click();eq(form.querySelectorAll('fieldset').length,2,'add');button('Limpar linhas').click();eq(form.querySelectorAll('fieldset').length,1,'clear');app.dispose();eq(root.children.length,0,'dispose');globalThis.result={ok:true,saves:50};";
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
 for(let i=0;i<500;i++){if(errors.length)throw Error(errors.join('\n'));const r=await send('Runtime.evaluate',{expression:'globalThis.result||null',returnByValue:true});result=r.result.value;if(result)break;await sleep(100);}
 assert.deepEqual(result,{ok:true,saves:50});
 console.log('STUDIO_SPECIALIZED_KITS_WORKSPACE_OK: fifty actual browser previews and ZIPs, stale prevention and mobile');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
