import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/studio-business-kit-workspace-candidate.css"><script type="module" src="/test.mjs"></script>';
const modules=new Set(["/scripts/studio-business-kit-workspace-candidate-v1.mjs","/scripts/studio-business-kit-candidate-v1.mjs","/scripts/studio-brand-kit-candidate-v1.mjs","/scripts/studio-branded-quote-candidate-v1.mjs","/scripts/studio-sale-scenarios-candidate-v1.mjs","/scripts/studio-discount-batch-candidate-v1.mjs","/scripts/studio-local-integrity-candidate-v1.mjs","/scripts/studio-collection/zip.js","/scripts/studio-specialized-kits-candidate-v1.mjs","/scripts/studio-premium-suites-candidate-v1.mjs"]);
const source="import {mountStudioBusinessKitCandidate} from '/scripts/studio-business-kit-workspace-candidate-v1.mjs';\nconst eq=(a,b,m)=>{if(a!==b)throw Error(m+': '+a+' != '+b);};const ok=(v,m)=>{if(!v)throw Error(m);};const wait=async(fn)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');};\nconst root=document.createElement('main');document.body.append(root);eq(mountStudioBusinessKitCandidate(root,{suiteMode:true}).mounted,false,'default closed');const saved=[],app=mountStudioBusinessKitCandidate(root,{enabled:true,suiteMode:true,save:(blob,name)=>saved.push({blob,name})});const form=root.querySelector('form'),set=(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));};const named=(k,v)=>set(form.querySelector('[name='+k+']'),v);const button=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);const select=form.querySelector('[name=suiteSector]');\nnamed('name','Empresa Teste');named('initials','ET');named('reference','ORC-1');named('customer','Cliente Teste');named('issued','2026-12-10');named('validUntil','2026-12-20');named('unitCost','50');const [item,scenario]=form.querySelectorAll('fieldset');const fill=(row,vals)=>vals.forEach((v,i)=>set(row.querySelectorAll('input')[i],v));fill(item,['Produto','100','2','10']);fill(scenario,['Venda','100','0','5','0']);eq(select.options.length,20,'profiles');\nfor(const option of [...select.options]){select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));const planning=[...form.querySelectorAll('fieldset')].at(-1);fill(planning,['Planejamento '+option.value,'2','2','2']);button('Conferir prévia').click();eq(root.querySelectorAll('iframe').length,2,'quote and planning');ok(root.querySelectorAll('iframe')[1].srcdoc.includes(option.textContent),'profile preview');form.requestSubmit();await wait(()=>root.querySelectorAll('.bk-download').length===4);const cards=[...root.querySelectorAll('.bk-download')];for(let i=0;i<4;i++){const b=cards[i].querySelector('button');if(i>=2){eq(b.disabled,true,'private lock');cards[i].querySelector('input').click();}b.click();}eq(saved.at(-1).name,'tamao-'+option.value+'-pro.zip','planning zip');const guide=button('Baixar guia de utilização');guide.click();const bytes=new Uint8Array(await saved.at(-2).blob.arrayBuffer());eq(new DataView(bytes.buffer).getUint32(0,true),0x04034b50,'ZIP');const count=saved.length,stale=cards[3].querySelector('button');set(planning.querySelector('input'),'Outro');stale.click();eq(saved.length,count,'stale blocked');ok(document.documentElement.scrollWidth<=innerWidth,'mobile width');}\neq(saved.length,100,'20 suites five downloads');button('Adicionar linha de planejamento').click();eq(form.querySelectorAll('fieldset').length,4,'add planning');button('Limpar dados').click();eq(form.querySelectorAll('fieldset').length,3,'reset');app.dispose();eq(root.children.length,0,'dispose');globalThis.result={ok:true,saves:100};";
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
 assert.deepEqual(result,{ok:true,saves:100});
 console.log('STUDIO_PREMIUM_SUITES_WORKSPACE_OK: twenty complete local suites and one hundred downloads');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
