import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';

const origin=process.env.TAMAO_VISUAL_BASE||'http://127.0.0.1:4179';
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const debug=process.env.TAMAO_VISUAL_CDP||'http://127.0.0.1:9230';
assert.match(debug,/^http:\/\/127\.0\.0\.1:\d+$/);
const require=createRequire(path.join(process.env.STUDIO_QR_TEST_DEPS||'/tmp/tamao-studio-deps','package.json'));
const jsQR=require('jsqr'), {PNG}=require('pngjs');
const out=path.resolve(process.env.TAMAO_VISUAL_OUTPUT||'public-visual-screenshots');
fs.mkdirSync(out,{recursive:true});
const downloads=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-qr-download-'));
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const tab=await (await fetch(debug+'/json/new?'+encodeURIComponent(origin+'/ferramentas/'),{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Chrome connection timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(t);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
let sequence=0;const pending=new Map(),requests=[];
ws.addEventListener('message',event=>{
 const m=JSON.parse(String(event.data));
 if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url);
 const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);
 m.error?p.fail(Error(m.error.message)):p.ok(m.result);
});
function send(method,params={}){return new Promise((ok,fail)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},15000);pending.set(id,{ok,fail,timer});ws.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await sleep(100);}throw Error(label);}
async function navigate(url){await send('Page.navigate',{url});await until(async()=>await evaluate('location.href==='+JSON.stringify(url)+'&&document.readyState==="complete"'),'Page not loaded '+url);}
const payloads=['https://tamao.com.br/ferramentas/','  Ação em São Gabriel ☀️ — TAMÃO  '];
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 await navigate(origin+'/ferramentas/');
 assert.equal(await evaluate("document.querySelector('h1').textContent"),'Crie, resolva e compartilhe.');
 assert.equal(await evaluate("document.querySelector('a[href=\"/ferramentas/gerar-qr-code/\"]').getAttribute('href')"),'/ferramentas/gerar-qr-code/');
 for(const width of [320,390,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/gerar-qr-code/');
  await until(()=>evaluate("typeof qrcode==='function'&&document.getElementById('qr-download').disabled"),'QR scripts unavailable');
  assert.equal(await evaluate("document.querySelector('meta[name=robots]').content"),'noindex,nofollow,noarchive,nosnippet');
  assert.equal(await evaluate("document.querySelector('link[rel=canonical]').href"),'https://tamao.com.br/ferramentas/gerar-qr-code/');
  const payload=payloads[width===390?1:0];
  await evaluate("document.getElementById('qr-generate').click()");
  assert.equal(await evaluate("document.getElementById('qr-status').dataset.error"),'true');
  await evaluate("(()=>{const input=document.getElementById('qr-input');input.value="+JSON.stringify(payload)+";input.dispatchEvent(new Event('input'));document.getElementById('qr-generate').click()})()");
  const state=await evaluate("(()=>{const c=document.getElementById('qr-canvas'),b=document.getElementById('qr-download'),r=b.getBoundingClientRect();return {hidden:c.hidden,disabled:b.disabled,scroll:document.documentElement.scrollWidth,width:innerWidth,button:r.height,canvas:c.getBoundingClientRect().width}})()");
  assert.equal(state.hidden,false);assert.equal(state.disabled,false);assert.ok(state.scroll<=state.width+1,JSON.stringify(state));assert.ok(state.canvas<=state.width&&state.button>=40);
  const dest=path.join(downloads,'qrcode-tamao.png');fs.rmSync(dest,{force:true});
  await evaluate("document.getElementById('qr-download').click()");
  await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,'Actual PNG download missing');
  const png=PNG.sync.read(fs.readFileSync(dest));
  const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
  assert.ok(decoded,'Independent QR decoder could not read PNG');
  assert.equal(decoded.data,payload,'QR must preserve exact UTF-8 content');
  fs.copyFileSync(dest,path.join(out,'studio-qr-'+width+'.png'));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-tool-'+width+'.png'),Buffer.from(shot.data,'base64'));
  await evaluate("(()=>{const i=document.getElementById('qr-input');i.value='á'.repeat(600);i.dispatchEvent(new Event('input'));document.getElementById('qr-generate').click()})()");
  assert.equal(await evaluate("document.getElementById('qr-download').disabled&&document.getElementById('qr-canvas').hidden&&document.getElementById('qr-status').dataset.error==='true'"),true);
  await evaluate("document.getElementById('qr-clear').click()");
  assert.equal(await evaluate("document.getElementById('qr-input').value"),'');
 }
 const pixels=[];
 for(const [width,theme] of [[320,'forest'],[1280,'sand']]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/criar-cartao-digital/');
  await until(()=>evaluate("document.getElementById('card-canvas').width===1200"),'Card editor unavailable');
  assert.equal(await evaluate("document.getElementById('card-download').disabled"),true);
  await evaluate("(()=>{for(const [id,value] of Object.entries({name:'Pessoa de teste — São Gabriel',title:'Artes e projetos ☀️',contact:'exemplo@invalid.example',theme:"+JSON.stringify(theme)+"})){const e=document.getElementById('card-'+id);e.value=value;e.dispatchEvent(new Event('input'));}})()");
  const cardState=await evaluate("(()=>{const c=document.getElementById('card-canvas'),b=document.getElementById('card-download');return {disabled:b.disabled,width:innerWidth,scroll:document.documentElement.scrollWidth,canvas:c.getBoundingClientRect().width,button:b.getBoundingClientRect().height}})()");
  assert.equal(cardState.disabled,false);assert.ok(cardState.scroll<=cardState.width+1,JSON.stringify(cardState));assert.ok(cardState.canvas<=cardState.width&&cardState.button>=40);
  const dest=path.join(downloads,'cartao-tamao.png');fs.rmSync(dest,{force:true});
  await evaluate("document.getElementById('card-download').click()");
  await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,'Card PNG missing');
  const png=PNG.sync.read(fs.readFileSync(dest));assert.equal(png.width,1200);assert.equal(png.height,675);
  pixels.push(Array.from(png.data.subarray(0,4)));
  assert.ok(new Set(png.data).size>16,'Card PNG must contain painted content');
  fs.copyFileSync(dest,path.join(out,'studio-card-'+width+'.png'));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-card-editor-'+width+'.png'),Buffer.from(shot.data,'base64'));
  await evaluate("document.getElementById('card-clear').click()");
  assert.equal(await evaluate("document.getElementById('card-download').disabled&&document.getElementById('card-name').value===''"),true);
 }
 assert.notDeepEqual(pixels[0],pixels[1],'Theme changes must reach the PNG');
 console.log('STUDIO_CARD_PNG_OK: 320/1280; live editor, theme, real 1200x675 downloads, reset');
 assert.ok(requests.every(url=>url.startsWith(origin+'/')||url.startsWith('blob:'+origin+'/')||url.startsWith('data:')),JSON.stringify(requests));
 assert.ok(requests.every(url=>!url.includes(encodeURIComponent(payloads[1]))));
 console.log('STUDIO_REAL_CHROME_QR_PNG_OK: 320/390/1280; actual downloads independently decoded; exact UTF-8; no external requests');
}finally{ws.close();await fetch(debug+'/json/close/'+tab.id).catch(()=>{});fs.rmSync(downloads,{recursive:true,force:true});}
