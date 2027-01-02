import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const rider='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const one='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const two='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const notifications=[],listeners={};
const listen=(name,fn)=>{listeners[name]=fn};
const doc={visibilityState:'visible',querySelector:()=>null,
 createElement:()=>({}),head:{appendChild(){}},
 addEventListener:listen,getElementById:()=>null};
function MobileNotification(){throw new TypeError('Notification constructor unavailable on Android')}
MobileNotification.permission='granted';
MobileNotification.requestPermission=async()=> 'granted';
const registration={active:{state:'activated'},async showNotification(title,options){
 notifications.push({title,options});
}};
const worker={controller:{},getRegistration:async()=>registration,addEventListener:listen};
const ctx={console,URL,URLSearchParams,Date,document:doc,
 navigator:{serviceWorker:worker},Notification:MobileNotification,
 location:{search:'',hash:'#mobility',origin:'https://tamao.com.br',pathname:'/'},
 route:()=> 'mobility',shell:x=>x,esc:x=>String(x),
 render:()=>{},clearInterval:()=>{},setInterval:()=>1,
 CHAMA_BACKEND:{url:'https://example.supabase.co',publishableKey:'test'},
 addEventListener:listen};
ctx.globalThis=ctx;
vm.runInNewContext(read('js/mobility.js')+';this.runtime=mobilityRuntime;',ctx);
const s=ctx.runtime;s.user={id:rider};s.noticeOptIn=true;s.pendingDriverIds=[];
const pending=id=>({id,role:'driver',status:'requested',
 expires_at:new Date(Date.now()+60_000).toISOString()});
const flush=()=>new Promise(resolve=>setImmediate(resolve));

// Android: showNotification on the active worker, NOT the unsupported constructor.
ctx.mobilityNotifyNewPending([pending(one)]);
await flush();
assert.equal(notifications.length,1,'visible Android driver receives one local alert');
assert.match(notifications[0].title,/Novo pedido/);
assert.equal(notifications[0].options.data.url,'./?mobility=1#mobility');
assert.equal(notifications[0].options.tag,'tamao-mobility-pending');
assert.doesNotMatch(JSON.stringify(notifications),new RegExp(one+'|origem|destino|latitude|longitude'));
ctx.mobilityNotifyNewPending([pending(one)]);
await flush();
assert.equal(notifications.length,1,'same pending request cannot notify twice');

// An asynchronous getRegistration must not fire after logout/account change.
let release;
worker.getRegistration=()=>new Promise(resolve=>{release=resolve});
s.pendingDriverIds=[];
ctx.mobilityNotifyNewPending([pending(two)]);
s.sessionEpoch++;s.user={id:other};s.pendingDriverIds=null;
release(registration);await flush();
assert.equal(notifications.length,1,'stale account cannot show a private request alert');
s.user={id:rider};s.noticeOptIn=true;s.pendingDriverIds=[];
const expiring=pending(two);
ctx.mobilityNotifyNewPending([expiring]);
expiring.expires_at=new Date(0).toISOString();
release(registration);await flush();
assert.equal(notifications.length,1,'expired while waiting for worker registration');
s.pendingDriverIds=[];
worker.getRegistration=async()=>registration;
doc.visibilityState='hidden';
ctx.mobilityNotifyNewPending([pending(two)]);
await flush();
assert.equal(notifications.length,1,'hidden tab does not synthesize a push');
doc.visibilityState='visible';
MobileNotification.permission='denied';s.pendingDriverIds=[];
ctx.mobilityNotifyNewPending([pending(two)]);
await flush();
assert.equal(notifications.length,1,'denied permission does not notify');
MobileNotification.permission='granted';

// Desktop fallback remains possible when no active service worker exists.
const desktop=[];
function DesktopNotification(title,options){desktop.push(this);Object.assign(this,{title,options})}
DesktopNotification.permission='granted';
ctx.Notification=DesktopNotification;
ctx.navigator.serviceWorker=null;s.pendingDriverIds=[];
ctx.mobilityNotifyNewPending([pending(two)]);
await flush();
assert.equal(desktop.length,1,'desktop fallback remains available');
assert.equal(desktop[0].options.data.url,'./?mobility=1#mobility');
const desktopTabs=[];
ctx.open=(...args)=>desktopTabs.push(args);
desktop[0].onclick();
assert.deepEqual(desktopTabs,[['./?mobility=1&atender=1&aviso=1#mobility','_blank','noopener']]);
s.sessionEpoch++;desktop[0].onclick();
assert.equal(desktopTabs.length,1,'desktop click does not carry over to another session');

// Exercise the actual deployed worker notificationclick handler with safe routes.
const handlers={},opened=[],navigations=[];
const sw={registration:{scope:'https://tamao.com.br/'},
 clients:{matchAll:async()=>[],openWindow:async url=>{opened.push(url)}},
 addEventListener:(name,fn)=>{handlers[name]=fn},
 skipWaiting:()=>{}};
vm.runInNewContext(read('sw.js'),{self:sw,URL,console,Request,AbortController,
 caches:{},fetch:async()=>{},setTimeout,clearTimeout});
async function click(url,existing=[],tag=''){
 opened.length=0;navigations.length=0;
 sw.clients.matchAll=async()=>existing;
 let complete=null;
 handlers.notificationclick({notification:{data:{url},tag,close(){}},
  waitUntil(p){complete=p}});
 assert.ok(complete,'notificationclick must wait for completion');
 await complete;
 return opened[0]||navigations[0]||'';
}
assert.equal(await click('./?mobility=1#mobility'),
 'https://tamao.com.br/?mobility=1#mobility');
assert.equal(await click('./?merchant=1#merchant'),
 'https://tamao.com.br/?merchant=1#merchant');
assert.equal(await click('https://evil.example/redirect'),
 'https://tamao.com.br/?merchant=1#merchant',
 'never navigate to untrusted push-supplied URLs');
let focused=0;
const existing=[{url:'https://tamao.com.br/#mobility',
 async focus(){focused++},async navigate(url){navigations.push(url)}}];
assert.equal(await click('./?mobility=1#mobility',existing),
 'https://tamao.com.br/?mobility=1#mobility');
assert.equal(focused,1,'existing mobility tab reused');
const tag='tamao-mobility-pending',route='./?mobility=1#mobility';
const target='https://tamao.com.br/?mobility=1&atender=1&aviso=1#mobility';
const messages=[],visits=[];
const windowFor=(url,visibilityState='visible')=>({url,visibilityState,
 async focus(){visits.push(url)},async navigate(url){navigations.push(url)},
 postMessage(data){messages.push([url,JSON.stringify(data)])}});
const avoid=['?pedir=carro','?corrida='+one+'&modalidade=moto','?atender=1&pedir=moto',
 '?atender=1&atender='+one,'?atender=no','?atender=1&code=private','other?atender=1','']
 .map(query=>windowFor('https://tamao.com.br/'+query+'#mobility'));
avoid.push(windowFor('https://other.invalid/?atender=1#mobility'));
assert.equal(await click(route,avoid,tag),target);
assert.deepEqual([visits,navigations,messages],[[],[],[]],'passenger drafts and auth redirects are untouched');
const driver=windowFor('https://tamao.com.br/?atender='+one+'#mobility');
const background=windowFor('https://tamao.com.br/?atender=1#mobility','hidden');
assert.equal(await click(route,[...avoid,driver],tag),'');
assert.deepEqual(visits,[driver.url]);
assert.deepEqual(messages.splice(0),[[driver.url,'{"kind":"mobility_open_inbox"}']]);
assert.equal(await click(route,[{...driver,focus:async()=>{throw Error('closed')}}],tag),target);
assert.equal(await click(route,avoid,'tamao-mobility-probe'),'https://tamao.com.br/?mobility=1&atender=1#mobility');
assert.equal(await click(route,[background],'tamao-mobility-local-check'),'');
assert.deepEqual(messages.splice(0),[[background.url,'{"kind":"mobility_probe_ready"}']]);
sw.registration.showNotification=async()=>{};
sw.clients.matchAll=async()=>[...avoid,background,driver];
let push;
handlers.push({data:{json:()=>({kind:'mobility_request',id:one,origin:'private'})},waitUntil(p){push=p}});
await push;
assert.deepEqual(messages,[[driver.url,'{"kind":"mobility_inbox_changed"}']],'visible driver only, no trip data');

// Re-enter via a trusted worker, visibility, restored document and network.
// All production methods are exercised against an isolated in-memory RPC.
ctx.navigator.serviceWorker=worker;ctx.location.search='?atender=1';
const receive=(kind,source=worker.controller)=>listeners.message({source,data:{kind}});
let row=pending(one),hold=false,failed=false,focusCount=0;
const reads=[];
doc.querySelector=()=>({focus(){focusCount++}});
Object.assign(s,{phase:'ready',items:[],id:'',detail:null,pendingDriverIds:[],client:{
 async rpc(name,args){
  reads.push(args?.p_action||name);
  if(name==='mobility_my_requests')return {data:row?[{...row}]:[]};
  if(name==='mobility_snapshot'){
   if(hold)return new Promise(resolve=>{release=resolve});
   return {data:row?{...row}:null};
  }
  if(name==='mobility_dispatch_v1'&&args.p_action==='state'){
   if(failed)return {error:Error('connection lost')};
   return {data:{national:true,cities:[],listings:[],shift:null}};
  }
  throw Error('Unexpected write');
 }
}});
const reply={isConnected:true,dataset:{request:one}};
const allowed=()=>ctx.mobilityPage().includes('Aceitar atendimento');
receive('mobility_open_inbox',{});receive('mobility_open_inbox',null);
ctx.location.search='?pedir=moto';receive('mobility_open_inbox');ctx.location.search='?atender=1';
assert.deepEqual(reads,[]);
doc.visibilityState='hidden';listeners.visibilitychange();receive('mobility_open_inbox');listeners.online();
await flush();assert.deepEqual(reads,[],'no reads in a hidden window');
doc.visibilityState='visible';listeners.visibilitychange();listeners.online();
await flush();
assert.deepEqual(reads,['mobility_my_requests','mobility_snapshot','state']);
assert.equal(focusCount,1);assert.ok(allowed());assert.equal(desktop.length,1,'no duplicate alert');
assert.equal(ctx.mobilityAnswerRequest('accept',{...reply,isConnected:false}),false);
assert.equal(ctx.mobilityAnswerRequest('reject',{...reply,dataset:{request:two}}),false);
hold=true;receive('mobility_inbox_changed');await flush();
assert.ok(!allowed(),'cannot answer during revalidation');
ctx.navigator.onLine=false;listeners.offline();
release({data:{...row,driver_whatsapp:'private',position:{lat:1,lng:2}}});await flush();
assert.ok(!allowed()&&s.syncUnavailable&&!s.detail.driver_whatsapp&&!s.detail.position);
assert.equal(ctx.mobilityAnswerRequest('accept',reply),false);
hold=false;failed=true;ctx.navigator.onLine=true;listeners.online();await flush();
assert.ok(!allowed(),'failed shift read cannot re-enable replies');
failed=false;listeners.pageshow({persisted:true});await flush();assert.ok(allowed());
s.detail.expires_at=new Date(0).toISOString();
assert.equal(ctx.mobilityAnswerRequest('reject',reply),false);assert.ok(!allowed());
row=null;receive('mobility_open_inbox');await flush();
assert.match(ctx.mobilityPage(),/Nenhuma chamada aguardando resposta/);
assert.equal(focusCount,2);
row=pending(two);hold=true;receive('mobility_open_inbox');await flush();
ctx.mobilityClearSession();release({data:row});await flush();
assert.equal(s.detail,null);assert.equal(s.user,null);assert.equal(focusCount,2);
assert.ok(reads.every(name=>['mobility_my_requests','mobility_snapshot','state'].includes(name)));
const audit=read('.github/workflows/audit.yml');
assert.match(audit,/node tests\/mobility-android-foreground-alert-v1-493\.mjs/);
console.log('PASS: driver-only worker routing, draft protection, offline and hidden recovery, expiry, stale reply and session guards');
