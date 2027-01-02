import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {once} from 'node:events';

// A second loopback origin keeps the passenger's tab and the driver notification
// entirely separate from the merchant fixture. No accounts, push service or DB.
const port=4177,origin='http://127.0.0.1:'+port;
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script>
function esc(x){return String(x)}
function route(){return location.hash.slice(1)}
function shell(x){return x}
function render(){document.querySelector('main').innerHTML=mobilityPage()}
const CHAMA_BACKEND={},chamaFetch=()=>{throw Error('no remote API')};
async function loadSupabaseBrowser(){return {createClient:()=>({auth:{getUser:async()=>({data:{user:null}})}})}}
</script><script src="/js/mobility.js"></script>
<main><label>Destino <input id="draft" value="DRAFT-SYNTHETIC"></label></main>
<script>if(mobilityDriverEntry())mobilityInit()</script>`;
const assets=new Map([['/sw.js','text/javascript'],['/js/mobility.js','text/javascript'],
 ['/css/mobility.css','text/css'],['/icons/icon.svg','image/svg+xml']]);
function fixture(routes){
 return http.createServer((req,res)=>{
  const url=new URL(req.url,origin);
  if(url.origin!==origin||req.method!=='GET'){res.writeHead(403);res.end();return;}
  res.setHeader('Content-Security-Policy',"connect-src 'self'");
  if(assets.has(url.pathname)){
   res.setHeader('Content-Type',assets.get(url.pathname));
   res.end(fs.readFileSync(new URL('..'+url.pathname,import.meta.url)));return;
  }
  if(url.pathname==='/')routes.push(url.search);
  res.setHeader('Content-Type','text/html');
  res.end(url.pathname==='/'||url.pathname==='/index.html'?html:'');
 });
}
export async function checkAndroidMobility({runAdb,ws,send,evaluate,wait,sleep}){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
 assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
 const shell=(...args)=>runAdb('shell',...args);
 assert.equal(shell('getprop','ro.kernel.qemu'),'1','Only run against a disposable emulator');
 const poll=async(read,label,limit=30)=>{
  for(let i=0;i<limit;i++){
   const result=await read();
   if(result)return result;
   await sleep(500);
  }
  throw Error('Android mobility timeout: '+label);
 };
 const locked=()=>/showing=true|mKeyguardShowing=true|isStatusBarKeyguard=true/i.test(shell('dumpsys','window','policy'));
 const asleep=()=>/mWakefulness=(Asleep|Dozing)/i.test(shell('dumpsys','power'));
 const wake=async()=>{
  shell('input','keyevent','KEYCODE_WAKEUP');await sleep(600);
  shell('wm','dismiss-keyguard');
  await poll(()=>!asleep()&&!locked(),'return to the unlocked test profile');
 };
 const privateMarker='PRIVATE-'+crypto.randomUUID();
 const tapNotice=async title=>{
  shell('cmd','statusbar','expand-notifications');
  const point=await poll(()=>{
   const file='/data/local/tmp/tamao-notifications.xml';
   try{shell('uiautomator','dump',file);}catch{return false;}
   const xml=shell('cat',file);
   assert.ok(!xml.includes(privateMarker));
   const node=xml.match(/<node\b[^>]*>/g)?.find(item=>item.includes('text="'+title+'"'));
   const bounds=node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number);
   if(!bounds)return false;
   const [l,t,r,b]=bounds;
   return r>l&&b>t&&[String(Math.floor((l+r)/2)),String(Math.floor((t+b)/2))];
  },'system notification in the Android tray',6);
  shell('input','tap',...point);
 };
 const lock=async()=>{
  shell('input','keyevent','KEYCODE_SLEEP');
  await poll(()=>asleep()&&locked(),'screen off and keyguard showing');
 };
 const routes=[],server=fixture(routes);
 let registrationId='';
 const listener=event=>{
  const msg=JSON.parse(String(event.data));
  if(msg.method!=='ServiceWorker.workerRegistrationUpdated')return;
  for(const row of msg.params.registrations){
   if(!row.isDeleted&&row.scopeURL===origin+'/')registrationId=row.registrationId;
  }
 };
 server.listen(port,'127.0.0.1');await once(server,'listening');
 ws.addEventListener('message',listener);
 try{
  runAdb('reverse','tcp:'+port,'tcp:'+port);
  shell('pm','grant','com.android.chrome','android.permission.POST_NOTIFICATIONS');
  await send('Page.navigate',{url:origin+'/?pedir=moto#mobility'});
  await wait('location.origin==="'+origin+'"&&!!document.querySelector("#draft")','passenger draft');
  await send('ServiceWorker.enable');
  await send('Browser.grantPermissions',{origin,permissions:['notifications']});
  await wait('Notification.permission==="granted"','emulator notification permission');
  await evaluate('(async()=>{await navigator.serviceWorker.register("/sw.js");await navigator.serviceWorker.ready;return true})()');
  await wait('!!navigator.serviceWorker.controller','worker controls Android Chrome');
  await poll(()=>registrationId,'registration on the isolated origin');
  // Test the guest path through the actual page control. A tap must be
  // distinguishable from browser acceptance and keep unsent form fields.
  shell('locksettings','set-disabled','false');
  await send('Page.navigate',{url:origin+'/?atender=1&teste=aviso#mobility'});
  await wait('mobilityRuntime.phase==="ready"&&mobilityHandset.checked&&!mobilityHandset.busy&&!!document.querySelector("[data-handset-action]")',
   'local test available before sign-in');
  await evaluate('document.querySelector("input[name=email]").value="draft@example.invalid";document.querySelector("[data-handset-action]").click()');
  await wait('mobilityHandset.row?.state==="waiting"','scheduled device test');
  await lock();
  await poll(()=>shell('dumpsys','notification','--noredact').includes('TAMÃO · Teste neste aparelho'),
   'local test posted while locked',54);
  assert.ok(asleep()&&locked(),'device test must arrive before wake');
  await wake();
  await wait('mobilityHandset.row?.state==="posted"&&!mobilityHandset.busy','posted without confirming a tap');
  await tapNotice('TAMÃO · Teste neste aparelho');
  await wait('document.querySelector("[data-handset-state]")?.textContent.includes("Toque confirmado")','actual device test tap');
  assert.equal(await evaluate('document.querySelector("input[name=email]").value'),'draft@example.invalid');
  assert.equal(await evaluate('!mobilityRuntime.user&&!mobilityRuntime.pushEnabled&&!mobilityRuntime.items.length'),true);
  console.log('ANDROID_HANDSET_OK: guest test posted while locked, actual tap confirmed, no login, enrollment or ride');
  await send('Page.navigate',{url:origin+'/?pedir=moto#mobility'});
  await wait('location.search==="?pedir=moto"&&!!document.querySelector("#draft")&&!!navigator.serviceWorker.controller',
   'return to a fresh passenger draft');
  await evaluate('document.querySelector("#draft").value="PRESERVE-ME"');
  await lock();
  console.log('ANDROID_MOBILITY_LOCKED: screen asleep and keyguard visible');
  const push=()=>send('ServiceWorker.deliverPushMessage',{origin,registrationId,
   data:JSON.stringify({kind:'mobility_request',request_id:privateMarker,origin:privateMarker,
    destination:privateMarker,url:'https://invalid.example/'+privateMarker})});
  await push();await push();
  const shown=await poll(()=>{
   const system=shell('dumpsys','notification','--noredact');
   return system.includes('Nova solicitação no TAMÃO')&&system;
  },'generic notification posted by Chrome while locked');
  assert.ok(asleep()&&locked(),'notification must arrive before wake');
  assert.ok(!shown.includes(privateMarker),'system notifications must exclude private request data');
  console.log('ANDROID_MOBILITY_POSTED: Chrome posted the generic notification before wake');
  await wake();
  const notices=await evaluate(`(async()=>{
   const reg=await navigator.serviceWorker.ready;
   return (await reg.getNotifications({tag:'tamao-mobility-pending'})).map(n=>({title:n.title,body:n.body,data:n.data}));
  })()`);
  assert.deepEqual(notices,[{title:'Nova solicitação no TAMÃO',body:'Abra seus atendimentos para consultar uma nova chamada.',
   data:{url:'./?mobility=1#mobility'}}]);
  await tapNotice('Nova solicitação no TAMÃO');
  await poll(()=>routes.includes('?mobility=1&atender=1&aviso=1'),'driver link after system tap');
  await poll(async()=>{
   const tabs=await (await fetch('http://127.0.0.1:9222/json/list')).json();
   return tabs.some(tab=>tab.type==='page'&&tab.url===origin+'/?atender=1#mobility');
  },'clean driver view in a new tab');
  assert.equal(await evaluate('document.querySelector("#draft")?.value'),'PRESERVE-ME');
  console.log('ANDROID_MOBILITY_TAP_OK: one notice, actual Android tray tap, driver view opened and passenger draft preserved');
 }finally{
  ws.removeEventListener('message',listener);
  try{shell('input','keyevent','KEYCODE_WAKEUP');shell('wm','dismiss-keyguard');}catch{}
  try{shell('rm','-f','/data/local/tmp/tamao-notifications.xml');}catch{}
  try{await send('Browser.resetPermissions');}catch{}
  try{runAdb('reverse','--remove','tcp:'+port);}catch{}
  server.closeAllConnections();server.close();
 }
}
