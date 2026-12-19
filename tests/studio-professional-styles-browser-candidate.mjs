import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawn} from 'node:child_process';
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-real-files-'));
const html='<!doctype html><meta charset="utf-8"><script type="module" src="/test.mjs"></script>';
const modules=new Set(['/scripts/studio-certificate-batch-candidate-v1.mjs','/scripts/studio-branded-quote-candidate-v1.mjs','/scripts/studio-brand-kit-candidate-v1.mjs','/scripts/studio-discount-batch-candidate-v1.mjs','/scripts/studio-collection/zip.js']);
const source="\nimport {renderStudioCertificateBatch} from '/scripts/studio-certificate-batch-candidate-v1.mjs';\nimport {renderStudioBrandedQuote} from '/scripts/studio-branded-quote-candidate-v1.mjs';\nconst ok=(v,m)=>{if(!v)throw Error(m);};\nconst brand={name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:'contato@example.com'};\nconst certificate={brand,event:'Oficina de criatividade e organização',date:'2026-12-10',issuer:'Organizador',participants:[{id:'p1',name:'Maria de Souza & Silva'}]};\nconst quote={brand,reference:'ORC-001',customer:'Cliente de exemplo',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'Entrega e revisão',items:Array.from({length:30},(_,i)=>({id:'i'+i,label:'Item '+i+' — descrição longa de material e serviço',unitCents:15000,quantity:2,discountBps:1000}))};\nfor(const style of ['classic','editorial','minimal']){\n const [asset]=renderStudioCertificateBatch(certificate,{style});\n const svg=new DOMParser().parseFromString(asset.content,'image/svg+xml');\n ok(!svg.querySelector('parsererror'),'valid XML '+style);\n const url=URL.createObjectURL(new Blob([asset.content],{type:'image/svg+xml'})),img=new Image();\n try{img.src=url;await img.decode();ok(img.naturalWidth>img.naturalHeight&&img.naturalHeight>0,'decoded certificate '+style);}finally{URL.revokeObjectURL(url);}\n const html=renderStudioBrandedQuote(quote,{style}).html;\n const frame=document.createElement('iframe');frame.style.width='340px';frame.style.height='680px';frame.style.border='0';frame.srcdoc=html;\n const loaded=new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=reject;});document.body.append(frame);await loaded;\n const doc=frame.contentDocument;ok(doc.body.className===style,'theme '+style);\n ok(doc.querySelectorAll('tbody tr').length===30,'rows');\n ok(doc.documentElement.scrollWidth<=frame.contentWindow.innerWidth,'no document horizontal overflow '+style);\n const scroll=doc.querySelector('.scroll');ok(scroll.scrollWidth>scroll.clientWidth,'contained table scroll '+style);\n ok(doc.querySelector('.totals').textContent.includes('8.100,00'),'totals '+style);\n ok(doc.querySelector('.scroll').tabIndex===0,'keyboard scroll');\n frame.remove();\n}\nglobalThis.result={ok:true,styles:3};\n";
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html);}
 if(req.url==='/test.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(source);}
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
 await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url});
 let result;
 for(let i=0;i<150;i++){if(errors.length)throw Error(errors.join('\n'));const r=await send('Runtime.evaluate',{expression:'globalThis.result||null',returnByValue:true});result=r.result.value;if(result)break;await sleep(100);}
 assert.deepEqual(result,{ok:true,styles:3});
 console.log('STUDIO_PROFESSIONAL_STYLES_OK: three real SVG decodes, 30-row mobile quote layouts, totals and keyboard scroll');
}finally{ws?.close();child.kill();await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
