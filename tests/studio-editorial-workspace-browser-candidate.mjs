import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/scripts/studio-business-kit-workspace-candidate.css"><script type="module" src="/test.mjs"></script>';
const modules=new Set(["/scripts/studio-editorial-workspace-candidate-v1.mjs","/scripts/studio-editorial-production-candidate-v1.mjs","/scripts/studio-campaign-factory-candidate-v1.mjs","/scripts/studio-campaign-png-browser-candidate-v1.mjs","/scripts/studio-specialized-kits-candidate-v1.mjs","/scripts/studio-brand-kit-candidate-v1.mjs","/scripts/studio-portable-brand-candidate-v1.mjs","/scripts/studio-local-integrity-candidate-v1.mjs","/scripts/studio-collection/zip.js"]);
const source="import {mountStudioEditorialCandidate} from '/scripts/studio-editorial-workspace-candidate-v1.mjs';\nconst eq=(a,b,m)=>{if(a!==b)throw Error(m+': '+a+' != '+b);};const ok=(v,m)=>{if(!v)throw Error(m);};const wait=async(fn)=>{for(let i=0;i<500;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');};\nconst root=document.createElement('main');document.body.append(root);eq(mountStudioEditorialCandidate(root).mounted,false,'closed');const saved=[],app=mountStudioEditorialCandidate(root,{enabled:true,save:(blob,name)=>saved.push({blob,name})});const form=root.querySelector('form'),set=(k,v)=>{const n=form.querySelector('[name='+k+']');n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));},button=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t);set('name','Marca');set('initials','MA');set('start','2026-12-28');set('days','30');button('Criar calendário').click();eq(root.querySelectorAll('fieldset').length,30,'30 editable days');eq(form.querySelector('[name=week]').options.length,5,'five blocks');button('Prévia deste dia').click();await root.querySelector('img').decode();eq(root.querySelector('img').naturalWidth,1080,'actual preview');button('Baixar calendário HTML e CSV').click();eq(saved.length,2,'calendar formats');set('week','5');form.requestSubmit();await wait(()=>button('Baixar bloco ZIP'));const stale=button('Baixar bloco ZIP');stale.click();eq(saved.length,3,'weekly zip');eq(saved[2].name,'tamao-editorial-restaurante-2027-01-25.zip','dated zip');const bytes=new Uint8Array(await saved[2].blob.arrayBuffer()),dv=new DataView(bytes.buffer),entries=new Map();let at=0;while(dv.getUint32(at,true)===0x04034b50){const n=dv.getUint16(at+26,true),extra=dv.getUint16(at+28,true),size=dv.getUint32(at+18,true),start=at+30+n+extra;entries.set(new TextDecoder().decode(bytes.slice(at+30,at+30+n)),bytes.slice(start,start+size));at=start+size;}eq(entries.size,19,'two days with PNGs');const p=entries.get('2027-01-25-post-1080.png'),view=new DataView(p.buffer,p.byteOffset,p.byteLength);eq(view.getUint32(0),0x89504e47,'PNG magic');eq(view.getUint32(16),1080,'width');const first=root.querySelector('fieldset input');first.value='Editado';first.dispatchEvent(new Event('input',{bubbles:true}));stale.click();eq(saved.length,3,'stale guard');window.confirm=()=>false;button('Criar calendário').click();eq(first.value,'Editado','preserved');ok(document.documentElement.scrollWidth<=innerWidth,'mobile');app.dispose();eq(root.children.length,0,'dispose');globalThis.result={ok:true,saves:3};";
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
 for(let i=0;i<600;i++){if(errors.length)throw Error(errors.join('\n'));const r=await send('Runtime.evaluate',{expression:'globalThis.result||null',returnByValue:true});result=r.result.value;if(result)break;await sleep(100);}
 assert.deepEqual(result,{ok:true,saves:3});
 console.log('STUDIO_EDITORIAL_WORKSPACE_OK: editable monthly calendar, dated PNG ZIP and stale prevention');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
