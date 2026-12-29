import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Real isolated Chrome: visual and functional contract for #professionals.
// No production writes or synthetic listings.
const origin=String(process.env.TAMAO_VISUAL_BASE||'http://127.0.0.1:4179').replace(/\/$/,'');
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const debug=String(process.env.TAMAO_VISUAL_CDP||'http://127.0.0.1:9230').replace(/\/$/,'');
const out=path.resolve(process.env.TAMAO_VISUAL_OUTPUT||'public-visual-screenshots');
fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const res=await fetch(debug+'/json/new?'+encodeURIComponent(origin+'/#professionals'),{method:'PUT'});
assert.ok(res.ok,'Chrome CDP target unavailable');
const tab=await res.json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('Chrome timeout')),11000);
 ws.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});
 ws.addEventListener('error',reject,{once:true});
});
let seq=0;
const pending=new Map();
ws.addEventListener('message',e=>{
 const msg=JSON.parse(String(e.data)),p=pending.get(msg.id);
 if(!p)return;
 pending.delete(msg.id);clearTimeout(p.timer);
 msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);
});
function send(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP '+method+' timeout'))},22000);
  pending.set(id,{resolve,reject,timer});
  ws.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const res=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(res.exceptionDetails)throw Error('Chrome: '+(res.exceptionDetails.exception?.description||res.exceptionDetails.text));
 return res.result?.value;
}
const snapshots=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{
   width,height:950,screenWidth:width,screenHeight:950,deviceScaleFactor:1,mobile:width<768
  });
  await send('Page.navigate',{url:origin+'/?pro_layout='+width+'#professionals'});
  let ready=false;
  for(let i=0;i<90;i++){
   ready=await evaluate("document.readyState==='complete'&&!!document.querySelector('.discovery-professionals .pros-finder')&&!!document.querySelector('.pros-specialty-grid')&&!!document.getElementById('discovery-occupation')&&!!document.querySelector('link[href*=\"discovery.css\"]')?.sheet");
   if(ready)break;
   await sleep(180);
  }
  assert.ok(ready,'Premium professionals module must paint at '+width+'px');
  // Measure the actual results container, including the empty or offline state.
  // No stock-photo dependency, duplicate signup or extra scroll to start a search.
  const value=await evaluate(`(()=>{
    const box=q=>document.querySelector(q).getBoundingClientRect();
    const controls=['.pros-advertise','.pros-form .primary','.pros-clear',
      '#discovery-occupation','#discovery-city','#discovery-uf','.pros-choices summary','.pros-agenda a'];
    const rects=controls.map(q=>box(q));
    const scope=document.querySelector('.discovery-professionals');
    return {
     title:scope.querySelector('h1')?.textContent,
     viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,
     finderWidth:box('.pros-finder').width,
     primaryTop:box('.pros-form .primary').top,primaryBottom:box('.pros-form .primary').bottom,
     resultsTop:box('.discovery-results').top,agendaTop:box('.pros-agenda').top,
     minTarget:Math.min(...rects.map(rect=>rect.height)),
     clipped:controls.filter((q,i)=>rects[i].width<1||rects[i].left < -1||rects[i].right>innerWidth+1),
     photosBeforeSearch:scope.querySelectorAll('.pros-finder img').length,
     specialties:scope.querySelectorAll('.pros-specialty').length,
     agendaLink:scope.querySelector('.pros-agenda a')?.getAttribute('href'),
     ownerLinks:[...scope.querySelectorAll('a[href$="#advertise"]')].map(a=>a.getAttribute('href'))
    };
  })()`);
  assert.match(value.title,/Encontre profissionais/);
  assert.equal(value.specialties,6);
  assert.equal(value.photosBeforeSearch,0);
  assert.equal(value.agendaLink,'/agenda/');
  assert.deepEqual(value.ownerLinks,['/#advertise']);
  assert.ok(value.finderWidth>0&&value.finderWidth<=width);
  assert.ok(value.documentWidth<=width+2,'Horizontal overflow at '+width+': '+value.documentWidth);
  assert.ok(value.minTarget>=44,'Small action or field at '+width);
  assert.deepEqual(value.clipped,[],'Clipped control at '+width);
  assert.ok(value.primaryTop>=0&&value.primaryBottom<=520,'Search must be usable in the first screen');
  assert.ok(value.resultsTop>=value.primaryBottom&&value.resultsTop<720,'First results should be visible before scrolling');
  assert.ok(value.agendaTop>=value.resultsTop,'Results come before the Agenda');
  const shortcutCheck=await evaluate(`(()=>{
    document.querySelector('.pros-choices summary').click();
    const options=[...document.querySelectorAll('.pros-specialty')];
    const boxes=options.map(n=>n.getBoundingClientRect());
    const usable=boxes.every(b=>b.height>=44&&b.left>=0&&b.right<=innerWidth+1);
    const icons=new Set(options.map(n=>getComputedStyle(n.querySelector('.pros-specialty-icon')).getPropertyValue('--pros-icon').trim()));
    return {usable,icons:icons.size,missing:icons.has('')};
  })()`);
  assert.deepEqual(shortcutCheck,{usable:true,icons:6,missing:false});
  if(width===390){
   await evaluate("document.querySelector('.pros-specialty').click()");
   const filter=await evaluate("document.getElementById('discovery-occupation')?.value");
   assert.equal(filter,'Eletricista','Specialty shortcut must drive the real search input');
  }else await evaluate("document.querySelector('.pros-choices summary').click()");
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
  fs.writeFileSync(path.join(out,'professionals-premium-1138-'+width+'.png'),Buffer.from(shot.data,'base64'));
  snapshots.push({width,...value});
 }
 // A direct transport filter must also inform the advertiser action.
 await send('Page.navigate',{url:origin+'/?servico=fretes#professionals'});
 let target;
 for(let n=0;n<80;n++){
  target=await evaluate("document.getElementById('discovery-occupation')?.value==='Frete'&&document.querySelector('.pros-advertise')?.getAttribute('href')");
  if(target)break;
  await sleep(150);
 }
 assert.equal(target,'/?anunciar=fretes#advertise');
}finally{ws.close()}
fs.writeFileSync(path.join(out,'professionals-premium-1138.json'),JSON.stringify(snapshots,null,2));
console.log('Professionals PASS — six distinct specialty icons, real search, first-screen results, signup, Agenda and no overflow at 320/390/768/1440.');
