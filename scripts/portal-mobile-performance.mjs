import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BASE=new URL(process.env.TAMAO_PERF_BASE||'http://127.0.0.1:4186/');
const DEBUG=new URL(process.env.CHROME_DEBUG||'http://127.0.0.1:9226');
for(const url of [BASE,DEBUG])assert.ok(url.protocol==='http:'&&url.hostname==='127.0.0.1','Disposable local endpoints only');
const transport=process.env.TAMAO_PERF_TRANSPORT||'identity';
assert.ok(['identity','gzip'].includes(transport),'Unknown local transport');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Every measurement uses a new page target. Reusing a throttled renderer
// across portal origins/roles can leave a paused navigation from the previous
// document (especially on the second gzip run).
let ws=null,target=null,seq=0,blockedExternal=0;
const pending=new Map();
function send(method,params={}){
 const socket=ws,id=++seq;
 if(!socket||socket.readyState!==WebSocket.OPEN)return Promise.reject(new Error('CDP connection unavailable'));
 return new Promise((resolve,reject)=>{
  const t=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout '+method));},method==='Page.navigate'?30000:12000);
  pending.set(id,{resolve,reject,t});
  try{socket.send(JSON.stringify({id,method,params}));}
  catch(error){clearTimeout(t);pending.delete(id);reject(error);}
 });
}
function rejectPending(){
 for(const p of pending.values()){clearTimeout(p.t);p.reject(new Error('CDP target closed'));}
 pending.clear();
}
async function openSampleTarget(){
 const response=await fetch(new URL('/json/new?about:blank',DEBUG),{method:'PUT'});
 assert.ok(response.ok,'Could not create a fresh local Chrome page');
 target=await response.json();
 assert.match(target.id,/^[A-Za-z0-9-]+$/,'Invalid local target ID');
 const endpoint=new URL(target.webSocketDebuggerUrl);
 assert.equal(endpoint.protocol,'ws:');
 assert.equal(endpoint.hostname,DEBUG.hostname);
 assert.equal(endpoint.port,DEBUG.port);
 const socket=ws=new WebSocket(endpoint);
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('CDP connection timeout')),5000);
  socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
  socket.addEventListener('error',error=>{clearTimeout(timer);reject(error);},{once:true});
 });
 socket.addEventListener('message',ev=>{
  if(ws!==socket)return;
  const m=JSON.parse(String(ev.data));
  if(m.id&&pending.has(m.id)){
   const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.t);
   if(m.error)p.reject(new Error(JSON.stringify(m.error)));else p.resolve(m.result);
  }
  if(m.method==='Fetch.requestPaused'){
   let allowed=false;
   try{
    const u=new URL(m.params.request.url);
    allowed=u.origin===BASE.origin&&['GET','HEAD'].includes(m.params.request.method);
   }catch{}
   if(!allowed)blockedExternal++;
   send(allowed?'Fetch.continueRequest':'Fetch.failRequest',
    allowed?{requestId:m.params.requestId}:{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});
  }
 });
 socket.addEventListener('close',()=>{if(ws===socket)rejectPending();});
}
async function closeSampleTarget(observerId){
 if(ws){
  if(observerId)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:observerId}).catch(()=>{});
  await send('Fetch.disable').catch(()=>{});
  const socket=ws;ws=null;rejectPending();socket.close();
 }
 if(target){
  const id=target.id;target=null;
  const response=await fetch(new URL('/json/close/'+id,DEBUG));
  assert.ok(response.ok,'Could not close the isolated sample target');
 }
}
async function evaluate(expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);
 return r.result?.value;
}
async function waitFor(expr,timeout=90000){
 const end=Date.now()+timeout;
 while(Date.now()<end){
  try{if(await evaluate(expr))return;}catch{}
  await sleep(250);
 }
 throw new Error('Timed out: '+expr);
}
const observerSource=String.raw`
// Injected exclusively in disposable local browser tests. Bypassing a
// worker does not prevent installation/precache; suppress registration
// consistently so background downloads cannot compete with navigation.
if(navigator.serviceWorker){
 Object.defineProperty(navigator.serviceWorker,'register',{
  configurable:true,value:()=>Promise.reject(new Error('Service worker registration excluded from cold-start diagnostic'))
 });
 globalThis.__tamaoPerfWorkerRegistrationExcluded=true;
}
globalThis.__tamaoPerf={lcp:null,lcpElement:null,cls:0,session:0,first:0,last:0,longTasks:0,blockingMs:0,shifts:[],events:[]};
const p=globalThis.__tamaoPerf;
// Only coarse structural labels, never rendered text, IDs, query strings or user data.
function structure(node){
 if(!node||node.nodeType!==1)return null;
 const tag=String(node.tagName||'').toLowerCase();
 const zone=node.closest?.('.tamao-preboot')?'preboot':
  node.closest?.('header')?'header':node.closest?.('nav')?'navigation':
  node.closest?.('footer')?'footer':node.closest?.('#app')?'application':'other';
 const area=node.closest?.('.tamao-quote-no-offer')?'quote':node.closest?.('.tamao-public-header')?'public-header':node.closest?.('.site-footer')?'site-footer':node.closest?.('#tamao-ads-home-slot')?'ads-slot':null;
 return {tag:/^[a-z][a-z0-9-]{0,29}$/.test(tag)?tag:'other',zone,area};
}
function localAsset(raw){
 try{
  const u=new URL(raw,location.href);
  return u.origin===location.origin&&/^\/(customer|merchant|admin)\/(js|css|assets|img|images|icons)\/[A-Za-z0-9._/-]{1,160}$/.test(u.pathname)?u.pathname:null;
 }catch{return null;}
}
function record(kind,detail){
 if(p.events.length>=80)return;
 p.events.push({atMs:performance.now(),kind,detail});
}
function rect(r){
 if(!r)return null;
 return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};
}
// Only fixed structural categories, counts and geometry; no content or arbitrary attributes.
document.addEventListener('load',e=>{
 const n=e.target;
 if(n?.tagName==='LINK'&&n.rel==='stylesheet'){
  const asset=localAsset(n.href);
  if(asset)record('style-loaded',asset);
 }
},true);
let appObserved=false;
const rootObserver=new MutationObserver(()=>{
 const app=document.querySelector('#app');
 if(!app||appObserved)return;
 appObserved=true;rootObserver.disconnect();
 const capture=()=>record('application-replaced',{children:app.childElementCount,preboot:!!app.querySelector('.tamao-preboot')});
 capture();
 new MutationObserver(capture).observe(app,{childList:true});
});
rootObserver.observe(document,{childList:true,subtree:true});
for(const type of ['largest-contentful-paint','layout-shift','longtask']){
 try{new PerformanceObserver(list=>{
  for(const e of list.getEntries()){
   if(type==='largest-contentful-paint'){
    p.lcp=e.startTime;
    p.lcpElement={structure:structure(e.element),asset:e.url?localAsset(e.url):null,
     size:e.size,loadMs:e.loadTime,renderMs:e.renderTime};
   }
   if(type==='layout-shift'&&!e.hadRecentInput){
    if(p.last&&e.startTime-p.last<1000&&e.startTime-p.first<5000)p.session+=e.value;
    else{p.session=e.value;p.first=e.startTime;}
    p.last=e.startTime;p.cls=Math.max(p.cls,p.session);
    p.shifts.push({atMs:e.startTime,value:e.value,sources:(e.sources||[]).slice(0,5).map(s=>({structure:structure(s.node),previous:rect(s.previousRect),current:rect(s.currentRect)}))});
    p.shifts.sort((a,b)=>b.value-a.value);p.shifts.length=Math.min(p.shifts.length,5);
   }
   if(type==='longtask'){p.longTasks++;p.blockingMs+=Math.max(0,e.duration-50);}
  }
 }).observe({type,buffered:true});}catch{}
}
`;
let observerId=null;
try{
 const results=[];
 const routes=process.env.TAMAO_PERF_CUSTOMER_ONLY==='1'?[['customer','home']]:[['customer','home'],['merchant','merchant'],['admin','admin']];
 for(const [role,route] of routes){
  console.log('TAMAO_PERF_SAMPLE '+transport+' '+role);
  console.log('TAMAO_PERF_NAVIGATION '+transport+' '+role+' fresh target');
  await openSampleTarget();
  await send('Page.enable');await send('Page.bringToFront');await send('Runtime.enable');await send('Network.enable');
  // No external requests and no mutating requests: this is a local test bundle,
  // not an authenticated session, analytics collector or production load test.
  await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
  await send('Emulation.setCPUThrottlingRate',{rate:4});
  await send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'});
  observerId=(await send('Page.addScriptToEvaluateOnNewDocument',{source:observerSource})).identifier;

  await waitFor('location.href==="about:blank" && document.readyState==="complete"',12000);
  await send('Storage.clearDataForOrigin',{origin:BASE.origin,storageTypes:'all'});
  await send('Network.clearBrowserCache');
  const url=new URL(role+'/#'+route,BASE).href;
  const before=blockedExternal;
  console.log('TAMAO_PERF_NAVIGATION '+transport+' '+role+' entry');
  await send('Page.navigate',{url});
  await waitFor('location.origin+location.pathname==='+JSON.stringify(new URL(url).origin+new URL(url).pathname)+' && document.readyState==="complete" && !!document.querySelector("#app") && document.querySelector("#app").innerText.trim().length>20');
  await sleep(1600);
  assert.equal(await evaluate('globalThis.__tamaoPerfWorkerRegistrationExcluded===true'),true,'Cold-start worker suppression must be installed');
  const sample=await evaluate(`(()=>{
   const nav=performance.getEntriesByType('navigation')[0];
   const paint=performance.getEntriesByType('paint');
   const perf=globalThis.__tamaoPerf;
   const resources=performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/'));
   const assetRows=resources.flatMap(e=>{
    const u=new URL(e.name);
    if(!/^\\/(customer|merchant|admin)\\/(js|css|assets|img|images|icons)\\/[A-Za-z0-9._/-]{1,160}$/.test(u.pathname))return [];
    return [{path:u.pathname,transferBytes:e.transferSize,encodedBytes:e.encodedBodySize,decodedBytes:e.decodedBodySize,startMs:e.startTime,durationMs:e.duration,endMs:e.responseEnd}];
   });
   return {role:globalThis.CHAMA_PORTAL_ROLE,lcpElement:perf.lcpElement,largestLayoutShifts:perf.shifts,layoutTimeline:perf.events,
     coreAsset:assetRows.find(e=>e.path==='/'+globalThis.CHAMA_PORTAL_ROLE+'/js/'+globalThis.CHAMA_PORTAL_ROLE+'.js')??null,
     largestLocalAssets:assetRows.slice().sort((a,b)=>b.transferBytes-a.transferBytes).slice(0,8),
     latestLocalAssets:assetRows.slice().sort((a,b)=>b.endMs-a.endMs).slice(0,8),fcpMs:paint.find(e=>e.name==='first-contentful-paint')?.startTime??null,
     lcpMs:perf.lcp,cls:perf.cls,longTasks:perf.longTasks,blockingMs:perf.blockingMs,
     domContentLoadedMs:nav?.domContentLoadedEventEnd??null,loadMs:nav?.loadEventEnd??null,
     observedLocalResources:resources.length,localResourceTransferBytes:resources.reduce((a,e)=>a+e.transferSize,0),
     localEncodedBytes:resources.reduce((a,e)=>a+e.encodedBodySize,0),
     localDecodedBytes:resources.reduce((a,e)=>a+e.decodedBodySize,0),
     compressedResources:resources.filter(e=>e.encodedBodySize>0&&e.decodedBodySize>e.encodedBodySize).length,
     horizontalOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
  })()`);
  assert.equal(sample.role,role,'Wrong isolated portal rendered');
  for(const key of ['fcpMs','lcpMs','cls','longTasks','blockingMs','domContentLoadedMs','loadMs','observedLocalResources','localResourceTransferBytes','localEncodedBytes','localDecodedBytes','compressedResources','horizontalOverflow'])
    assert.ok(sample[key]===null||(Number.isFinite(sample[key])&&sample[key]>=0),'Invalid '+key);
  for(const group of [sample.largestLocalAssets,sample.latestLocalAssets]){
    assert.ok(Array.isArray(group)&&group.length<=8,'Invalid asset attribution');
    for(const asset of group){
      assert.ok(/^\/(customer|merchant|admin)\/(js|css|assets|img|images|icons)\/[A-Za-z0-9._/-]{1,160}$/.test(asset.path),'Asset must be a local static path');
      for(const key of ['transferBytes','encodedBytes','decodedBytes','startMs','durationMs','endMs'])
        assert.ok(Number.isFinite(asset[key])&&asset[key]>=0,'Invalid asset metric '+key);
    }
  }
  assert.ok(sample.coreAsset&&sample.coreAsset.decodedBytes>0&&sample.coreAsset.encodedBytes>0,'Expected portal core asset');
  assert.ok(Array.isArray(sample.largestLayoutShifts)&&sample.largestLayoutShifts.length<=5);
  assert.ok(Array.isArray(sample.layoutTimeline)&&sample.layoutTimeline.length<=80);
  for(const event of sample.layoutTimeline){
    assert.ok(Number.isFinite(event.atMs)&&event.atMs>=0);
    if(event.kind==='style-loaded')assert.match(event.detail,/^\/(customer|merchant|admin)\/css\/[A-Za-z0-9._/-]+$/);
    else {assert.equal(event.kind,'application-replaced');assert.ok(Number.isInteger(event.detail.children)&&event.detail.children>=0);assert.equal(typeof event.detail.preboot,'boolean');}
  }
  if(transport==='gzip')assert.ok(sample.compressedResources>0&&sample.localEncodedBytes<sample.localDecodedBytes,'Expected actual compressed resource bodies');
  else assert.equal(sample.compressedResources,0,'Identity reference must not use compressed responses');
  results.push({...sample,blockedExternalRequests:blockedExternal-before});
  await closeSampleTarget(observerId);observerId=null;
 }
 const report={schemaVersion:4,kind:'synthetic-local-cold-start',transport,serviceWorkerRegistrationExcluded:true,viewport:{width:390,height:844},cpuSlowdown:4,
   network:{latencyMs:150,downloadBytesPerSecond:200000,uploadBytesPerSecond:93750},
   limitations:['Single sample per role; not field data or p75','External requests blocked; no authenticated flows','Service worker registration/precache excluded; fresh local origin storage for every sample',transport==='gzip'?'Local gzip model, not Cloudflare/CDN measurements':'Local HTTP server does not simulate CDN compression','LCP and CLS observed through 1.6s after load; INP not measured'],portals:results};
 const dest=path.resolve(process.env.TAMAO_PERF_REPORT||'dist/portal-mobile-performance.json');
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{
 await closeSampleTarget(observerId);
}
