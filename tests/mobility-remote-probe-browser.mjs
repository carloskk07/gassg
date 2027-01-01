import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {once} from 'node:events';

// Disposable loopback only. Chrome injects an event into the real worker.
// No push provider, subscription, credentials, database or production account.
assert.equal(process.env.CI,'true');
const debug='http://127.0.0.1:9230';
const file=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script>function esc(x){return String(x)} function route(){return "mobility"}</script><script src="./js/mobility.js"></script><body><section class="mobility-driver-inbox"></section></body></html>';
const server=http.createServer((req,res)=>{
 const path=req.url.split('?')[0].slice(1);
 if(path==='sw.js'||path==='js/mobility.js'||path==='css/mobility.css'){
  res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');
  res.end(file(path));return;
 }
 res.setHeader('Content-Type','text/html');res.end(html);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const tab=await (await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await once(ws,'open');
const pending=new Map();
let seq=0,registrationId='';
ws.addEventListener('message',({data})=>{
 const msg=JSON.parse(data);
 if(msg.method==='ServiceWorker.workerRegistrationUpdated'){
  for(const entry of msg.params.registrations){
   if(entry.scopeURL===origin+'/'&&!entry.isDeleted)registrationId=entry.registrationId;
  }
 }
 const cb=pending.get(msg.id);
 if(!cb)return;
 clearTimeout(cb.timer);pending.delete(msg.id);
 if(msg.error)cb.reject(Error(msg.error.message));else cb.resolve(msg.result);
});
function send(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>reject(Error('Timeout '+method)),18000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
 if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
 return response.result?.value;
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function poll(check,title){
 for(let i=0;i<60;i++){
  try{if(await check())return;}catch{}
  await sleep(180);
 }
 throw Error(title);
}
async function open(){
 await send('Page.navigate',{url:origin+'/#mobility'});
 await poll(()=>evaluate("location.origin==="+JSON.stringify(origin)+"&&document.readyState==='complete'&&typeof mobilityProbeExchange==='function'"),'page');
 await evaluate("(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;return true})()");
 await poll(()=>registrationId&&evaluate('!!navigator.serviceWorker.controller'),'worker');
}
const read='(async()=>mobilityProbeExchange(await navigator.serviceWorker.ready))()';
const proof=crypto.randomUUID();
try{
 await send('Page.enable');await send('Runtime.enable');await send('ServiceWorker.enable');
 await send('Browser.grantPermissions',{origin,permissions:['notifications']});
 await open();
 assert.deepEqual(await evaluate(read),{ready:true,receipt:null});
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  const fits=await evaluate(`(()=>{
   const root=document.querySelector('.mobility-driver-inbox');
   mobilityRuntime.probe={state:'received',context:'no_window',requestedAt:new Date().toISOString()};
   root.innerHTML=mobilityRemoteProbePanel();
   return document.documentElement.scrollWidth<=innerWidth+1&&root.textContent.includes('sem janela')&&
    [...root.querySelectorAll('button')].every(el=>el.getBoundingClientRect().height>=44);
  })()`);
  assert.ok(fits,'probe panel at '+width);
 }
 await send('Page.navigate',{url:'about:blank'});
 await poll(()=>evaluate("location.href==='about:blank'&&document.readyState==='complete'"),'window close');
 await sleep(500);
 await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({kind:'mobility_probe',proof})});
 // A ride notification must be distinct from the self-test, with no
 // private data or caller-controlled navigation in the closed-window case.
 for(let i=0;i<2;i++){
  await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({
   kind:'mobility_request',request_id:proof,body:'PRIVATE',url:'https://invalid.example/',origin:'PRIVATE'
  })});
 }
 await sleep(1500);
 await open();
 const rides=await evaluate(`(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const notices=await reg.getNotifications({tag:'tamao-mobility-pending'});
  const out=notices.map(n=>({title:n.title,body:n.body,data:n.data}));
  for(const n of notices)n.close();
  return out;
 })()`);
 assert.deepEqual(rides,[{title:'Nova solicitação no TAMÃO',body:'Abra seus atendimentos para consultar uma nova chamada.',data:{url:'./?mobility=1#mobility'}}]);
 const saved=await evaluate(read);
 assert.equal(saved?.receipt?.context,'no_window','Chrome must observe no open TAMÃO page');
 assert.equal(saved.receipt.proof,proof);
 assert.deepEqual(Object.keys(saved.receipt).sort(),['at','context','proof']);
 const details=await evaluate(`(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const notices=await reg.getNotifications({tag:'tamao-mobility-probe'});
  const result=notices.map(x=>({title:x.title,url:x.data?.url,private:JSON.stringify(x.data).includes('proof')}));
  for(const notice of notices)notice.close();
  await mobilityProbeExchange(reg,${JSON.stringify(proof)});
  return result;
 })()`);
 assert.deepEqual(details,[{title:'TAMÃO · Teste de mobilidade',url:'./?mobility=1#mobility',private:false}]);
 assert.deepEqual(await evaluate(read),{ready:true,receipt:null});
 console.log('Chrome: closed-window synthetic push, deduplicated ride and independent probe notifications, receipt after reopening, cleanup and 4 layouts passed.');
}finally{
 await send('Browser.resetPermissions').catch(()=>{});
 ws.close();await fetch(debug+'/json/close/'+tab.id).catch(()=>{});
 server.closeAllConnections();server.close();
}
