import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const origin=String(process.env.TAMAO_VISUAL_BASE||'http://127.0.0.1:4179').replace(/\/$/,'');
const debug=String(process.env.TAMAO_VISUAL_CDP||'http://127.0.0.1:9230').replace(/\/$/,'');
const out=path.resolve(process.env.TAMAO_VISUAL_OUTPUT||'public-visual-screenshots');
fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
const cases=[
 ['home','/'],['merchants-app','/#merchants'],['como-funciona','/como-funciona/'],
 ['para-revendas','/para-revendas/'],['para-marcas','/para-marcas/'],
 ['indicacoes','/indicacoes/']
];
const sizes=[{width:360,height:800},{width:768,height:900},{width:1440,height:900}];
let target;
for(let i=0;i<30;i++){
 try{
  const r=await fetch(debug+'/json/new?'+encodeURIComponent(origin+'/'),{method:'PUT'});
  if(r.ok){target=await r.json();break}
 }catch{}
 await sleep(250);
}
assert.ok(target?.webSocketDebuggerUrl,'Chrome remote debugging unavailable');
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{
 const deadline=setTimeout(()=>reject(new Error('Chrome websocket timeout')),8000);
 ws.addEventListener('open',()=>{clearTimeout(deadline);resolve()},{once:true});
 ws.addEventListener('error',reject,{once:true});
});
let seq=0;
const pending=new Map();
const requests=new Map(),diagnostics=[];
let recording=false;
function safeResource(raw){
 try{
  const u=new URL(raw);
  if(!['http:','https:'].includes(u.protocol))return null;
  const local=u.origin===origin;
  // Never log query strings, fragments, credentials, request headers or bodies.
  return {host:local?'same-origin':u.hostname,asset:local&&/^\/(?:js|css|assets|images|icons)\/[A-Za-z0-9._/-]{1,160}$/.test(u.pathname)?u.pathname:local&&u.pathname==='/'?'/':'other'};
 }catch{return null;}
}
function recordNetwork(m){
 if(!recording||!m.params)return;
 const p=m.params;
 if(m.method==='Network.requestWillBeSent'){
  const resource=safeResource(p.request.url);
  if(resource)requests.set(p.requestId,{...resource,type:p.type||'Other',started:p.timestamp,state:'pending'});
 }else if(m.method==='Network.responseReceived'){
  const r=requests.get(p.requestId);if(r){r.status=p.response.status;r.responseMs=Math.round((p.timestamp-r.started)*1000);}
 }else if(m.method==='Network.loadingFinished'||m.method==='Network.loadingFailed'){
  const r=requests.get(p.requestId);if(r){r.state=m.method==='Network.loadingFinished'?'finished':'failed';r.elapsedMs=Math.round((p.timestamp-r.started)*1000);}
 }
 if(requests.size>500)requests.delete(requests.keys().next().value);
}

ws.addEventListener('message',event=>{
 const message=JSON.parse(String(event.data));
 recordNetwork(message);
 const request=pending.get(message.id);
 if(!request)return;
 pending.delete(message.id);clearTimeout(request.timeout);
 if(message.error)request.reject(new Error(message.error.message||JSON.stringify(message.error)));
 else request.resolve(message.result);
});
function send(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq, timeout=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout '+method))},15000);
  pending.set(id,{resolve,reject,timeout});
  ws.send(JSON.stringify({id,method,params}));
 });
}
async function readDOM(){
 const expression=`JSON.stringify((()=>{
 const heading=document.querySelector('main h1, h1, .tamao-quote-first .city-price-heading h2');
 const rect=heading?.getBoundingClientRect();
 return {
  url:location.pathname, title:document.title,
  viewport:innerWidth, documentWidth:document.documentElement.scrollWidth,
  heading:heading?.innerText?.trim()||'', headingLeft:rect?.left||0,
  headingRight:rect?.right||0,
  brokenImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0)
   .map(i=>i.getAttribute('src')).filter(Boolean).slice(0,8),
  savingsScene:document.querySelectorAll('.ed-value-scene').length,
  firstVisit:!!document.querySelector('.home-first-visit'),
  benefitPanels:document.querySelectorAll('.tamao-perks-panel').length,
  compactPerks:document.querySelectorAll('.tamao-value-compact .tamao-perks-panel').length,
  campaignBanners:document.querySelectorAll('.tamao-coupon-banner').length,
  visibleCatalogue:document.querySelectorAll('.home-discover-tile:not([hidden])').length,
  activeStudioShortcut:!!document.querySelector('.tamao-home-shortcuts a[href="/ferramentas/gerar-orcamento/"]'),
  suspendedStudioShortcut:!!document.querySelector('.tamao-home-shortcuts a[href="/ferramentas/criar-post/"]'),
  merchantPremium:!!document.querySelector('.merchant-landing-v1112 .merchant-v1112-window'),
  merchantStyleLoaded:!!document.getElementById('merchant-executive-styles')?.sheet,
  merchantSignup:!!document.querySelector('.merchant-v1112-primary[onclick="openMerchantPortal(true)"]'),
  merchantPremiumHero:!!document.querySelector('.merchant-landing-v1113 .merchant-v1112-hero'),
  merchantProductPhotos:document.querySelectorAll('.merchant-v1113-product .tamao-product-photo').length,
  merchantPhotoAsset:getComputedStyle(document.querySelector('.merchant-v1113-product-main .tamao-product-photo')||document.body).backgroundImage.includes('tamao-products-sprite.webp'),
  merchantPrimaryTop:Math.round(document.querySelector('.merchant-v1112-primary')?.getBoundingClientRect().top??9999),
  merchantExecutiveNav:document.querySelectorAll('.merchant-v1114-index button').length,
  merchantPricing:!!document.querySelector('.merchant-v1114-pricing-grid'),
  merchantFiveCategories:document.querySelectorAll('.merchant-v1114-catalogue-grid>div').length,
  merchantProgressiveCalc:!!document.querySelector('details.merchant-v1114-simulator-details>summary'),
  merchantCardCount:document.querySelectorAll('.merchant-v1114-benefits article').length
 }})())`;
 const res=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(res.exceptionDetails)throw new Error('DOM evaluate exception: '+res.exceptionDetails.text);
 return JSON.parse(res.result.value);
}
async function awaitReady(label){
 for(let i=0;i<60;i++){
  const selector=label.startsWith('home ')?'.tamao-quote-first .city-price-heading :is(h1,h2)':label.startsWith('merchants-app ')?'.merchant-landing-v1112 h1':'h1';
  const state=await send('Runtime.evaluate',{expression:
   "document.readyState==='complete'&&!!document.querySelector("+JSON.stringify(selector)+")",returnByValue:true});
  if(state.result?.value)return;
  await sleep(200);
 }
 try{
  const state=await send('Runtime.evaluate',{expression:
   "JSON.stringify({href:location.href,ready:document.readyState,title:document.title,body:document.body?.innerText?.slice(0,500),error:window.__lastRenderError||null})",
   returnByValue:true});
  console.error('VISUAL_DIAGNOSTIC',label,state.result?.value||state.exceptionDetails||'no result');
  const perf=await send('Runtime.evaluate',{expression:
   "JSON.stringify((()=>{const n=performance.getEntriesByType('navigation')[0];return {elapsedMs:Math.round(performance.now()),navigation:n?{responseStart:Math.round(n.responseStart),responseEnd:Math.round(n.responseEnd),domInteractive:Math.round(n.domInteractive),domContentLoadedEventEnd:Math.round(n.domContentLoadedEventEnd),loadEventEnd:Math.round(n.loadEventEnd)}:null,scriptCount:document.scripts.length,bootstrapPresent:[...document.scripts].some(s=>s.src.includes('/js/bootstrap.js')),renderDefined:typeof window.render==='function'}})())",returnByValue:true});
  const record={label,timing:JSON.parse(perf.result?.value||'null'),resources:[...requests.values()].sort((a,b)=>(b.state==='pending')-(a.state==='pending')||(b.elapsedMs||0)-(a.elapsedMs||0)).slice(0,40).map(({started,...resource})=>resource)};
  diagnostics.push(record);
  console.error('VISUAL_LOAD_TIMING',JSON.stringify(record));

 }catch(e){console.error('VISUAL_DIAGNOSTIC_ERROR',String(e?.message||e))}
 throw new Error(label+': heading did not appear in 12 seconds');
}
const results=[],issues=[];
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 for(const [name,route] of cases){
  // Candidate-only: production read-only verification runs before main is published.
  if(name==='merchants-app'&&new URL(origin).hostname==='tamao.com.br')continue;
  for(const size of sizes){
   await send('Emulation.setDeviceMetricsOverride',{
    width:size.width,height:size.height,deviceScaleFactor:1,mobile:size.width<800,
    screenWidth:size.width,screenHeight:size.height
   });
   requests.clear();recording=true;
   await send('Page.navigate',{url:origin+route});
   await awaitReady(name+' '+size.width);
   recording=false;
   await sleep(400);
   const data=await readDOM();
   const file=name+'-'+size.width+'.png';
   const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
   fs.writeFileSync(path.join(out,file),Buffer.from(shot.data,'base64'));
   results.push({page:name,width:size.width,...data,screenshot:file});
   if(data.viewport!==size.width)issues.push(name+' '+size.width+': wrong viewport '+data.viewport);
   if(data.documentWidth>size.width+2)issues.push(name+' '+size.width+': horizontal overflow '+(data.documentWidth-size.width)+'px');
   if(data.headingLeft< -2||data.headingRight>size.width+2)issues.push(name+' '+size.width+': clipped heading');
   if(!data.heading)issues.push(name+' '+size.width+': empty heading');
   if(data.brokenImages.length)issues.push(name+' '+size.width+': broken images '+data.brokenImages.join(','));
   if(name!=='home'&&name!=='merchants-app'&&data.savingsScene!==1)issues.push(name+' '+size.width+': expected one distinct visual benefit scene');
   if(name==='merchants-app'&&(!data.merchantPremium||!data.merchantStyleLoaded||!data.merchantSignup||!data.merchantPremiumHero||data.merchantProductPhotos!==3||!data.merchantPhotoAsset||data.merchantExecutiveNav!==5||!data.merchantPricing||data.merchantFiveCategories!==5||!data.merchantProgressiveCalc||data.merchantCardCount!==3))issues.push(name+' '+size.width+': missing premium revenda page, catalogue photos, lazy style or real CTA');
   if(name==='merchants-app'&&data.merchantPrimaryTop>size.height-35)issues.push(name+' '+size.width+': cadastro principal abaixo da primeira tela ('+data.merchantPrimaryTop+'px)');
   if(name==='home'&&data.campaignBanners!==1)issues.push(name+' '+size.width+': expected one Club campaign banner');
   if(name==='home'&&data.benefitPanels!==0)issues.push(name+' '+size.width+': redundant benefit panels remain');
   if(name==='home'&&data.visibleCatalogue===0)issues.push(name+' '+size.width+': catalogue missing');
   if(name==='home'&&new URL(origin).hostname!=='tamao.com.br'&&(!data.activeStudioShortcut||data.suspendedStudioShortcut))issues.push(name+' '+size.width+': incorrect Studio shortcut in candidate');
  }
 }
}finally{
 fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify({testedAt:new Date().toISOString(),results,issues,diagnostics},null,2)+'\n');
 ws.close();
}
for(const problem of issues)console.error('VISUAL: '+problem);
assert.equal(issues.length,0,'Public visitor viewport regression; inspect uploaded browser screenshots and audit.json');
console.log('TAMÃO V1.413 visual PASS: six real browser pages × three viewport widths, without horizontal overflow.');
