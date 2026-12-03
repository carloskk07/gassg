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
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio extra CI</title><style>*{box-sizing:border-box}body{font:16px system-ui;margin:12px}section{min-width:0}button,input,textarea,select{font:inherit;max-width:100%;min-height:42px}button{white-space:normal;overflow-wrap:anywhere;margin:4px}label{display:block;margin:8px 0}label span{display:block}input,textarea,select{width:100%}fieldset{min-width:0}.card{border:1px solid #aaa;padding:12px;border-radius:14px}.actions{display:flex;flex-wrap:wrap}[hidden]{display:none!important}</style><main id="app"></main><script type="module">
import {mountExtraWorkspace} from '/scripts/studio-extra-workspace-ui-candidate.mjs';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002';
let actor={id:a,verified:true,sessionKey:'session-1'},saved=null,n=10,allow=false,denied=false,holdRead=false,resolveRead=null,listFail=false;
globalThis.downloaded='';globalThis.calls=[];
const invoke=async(body,owner,options)=>{
 if(!options.sessionGuard())throw Error('stale session');
 calls.push({body:structuredClone(body),owner});
 const src={source:'studio_extra_candidate_v1'};
 if(body.action==='list'&&listFail)throw Error('offline');
 if(body.action==='list')return {...src,projects:owner===a&&saved?[{id:saved.id,revision:saved.revision,title:saved.draft.title,updatedAt:'2026-11-29T00:00:00Z'}]:[]};
 if(body.action==='read'){const response={...src,project:structuredClone(saved)};if(holdRead)await new Promise(ok=>resolveRead=ok);return response;}
 if(body.action==='delete'){saved=null;return {...src,project:null};}
 if(denied)throw Object.assign(Error('blocked'),{code:'STUDIO_EXTRA_ACCESS_REQUIRED'});
 saved={id:body.projectId,revision:body.action==='create'?1:body.expectedRevision+1,draft:structuredClone(body.document)};
 return {...src,project:structuredClone(saved)};
};
const mount=mountExtraWorkspace(document.querySelector('#app'),{currentAccount:()=>actor,invoke,requestId:()=>a.slice(0,-3)+String(n++).padStart(3,'0'),enabled:true,confirmAction:()=>allow,downloadHtml:s=>globalThis.downloaded=s});
globalThis.switchAccount=()=>{actor={id:b,verified:true,sessionKey:'session-b'};mount.refresh();};
globalThis.relogin=()=>{actor={id:a,verified:true,sessionKey:'session-2'};mount.refresh();};
globalThis.allowDiscard=()=>{allow=true;};globalThis.denyWrite=()=>{denied=true;};
globalThis.failList=v=>{listFail=v;};
globalThis.hold=()=>{holdRead=true;};globalThis.release=()=>{resolveRead?.();};
globalThis.ready=true;
</script></html>`;
const allowed=new Set(['studio-extra-workspace-ui-candidate.mjs','studio-extra-workspace-candidate.mjs','studio-document-v1.mjs']);
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html);}
 const file=req.url?.split('/').at(-1);
 if(req.url==='/scripts/'+file&&allowed.has(file)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync('scripts/'+file));}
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
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Lista ainda não consultada")'));
 await click('Atualizar projetos');await wait('document.querySelector("#app").innerText.includes("Nenhum projeto adicional salvo.")');
 await click('Novo projeto');await input(0,'Projeto <privado>');
 await click('+ Link');await input(2,'Site');await input(3,'javascript:alert(1)');
 assert.equal(await ev('('+find('Salvar na conta')+').disabled'),true);
 assert.equal(await ev('('+find('Exportar HTML')+').disabled'),true);
 await input(3,'https://tamao.com.br/');
 await ev('failList(true)');await click('Salvar na conta');
 await wait('document.querySelector("#app").innerText.includes("Operação confirmada.")');
 assert.ok(await ev('document.querySelector("#app").innerText.includes("Lista indisponível.")'));
 assert.equal(await ev('document.querySelector("#app input").value'),'Projeto <privado>');
 await ev('failList(false)');await click('Atualizar projetos');
 await wait('document.querySelector("#app").innerText.includes("1 de até 4 projetos adicionais salvos.")');
 await wait('document.querySelector("#app").innerText.includes("Versão 1 salva.")');
 await click('Exportar HTML');assert.ok((await ev('downloaded')).includes('&lt;privado&gt;'));
 for(const width of [320,390,1280]){await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await wait('innerWidth==='+width);assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'workspace overflow '+width);}
 await input(0,'Rascunho não salvo');await ev('denyWrite()');await click('Salvar na conta');await wait('document.querySelector("#app").innerText.includes("Seus arquivos continuam acessíveis.")');
 assert.equal(await ev('document.querySelector("#app input").value'),'Rascunho não salvo');
 await ev('relogin()');
 assert.equal(await ev('document.querySelector("#app input").value'),'');
 assert.equal(await ev('document.querySelector("#app").innerText.includes("Seus arquivos continuam acessíveis.")'),false);
 await ev('switchAccount()');assert.equal(await ev('document.querySelector("#app input").value'),'');assert.equal(await ev('document.querySelector("#app").innerText.includes("Projeto <privado>")'),false);
 await click('Atualizar projetos');await wait('globalThis.calls.some(x=>x.owner.endsWith("002")&&x.body.action==="list")');
 assert.equal(await ev('document.querySelector("#app input").value'),'');
 console.log('STUDIO_EXTRA_WORKSPACE_CHROME_OK: real DOM, strict link validation, save/export, 320/390/1280, denied write retains draft, account switch purges focused input and project list');
}finally{ws?.close();child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(2000)]);if(child.exitCode===null)child.kill('SIGKILL');await new Promise(ok=>server.close(ok));fs.rmSync(root,{recursive:true,force:true});}
