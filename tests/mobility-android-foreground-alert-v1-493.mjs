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
// A guest can opt into one local test. Neither a driver listing nor a remote
// subscription is involved. The result never substitutes for a remote receipt.
{
 const page=vm.createContext({...ctx,document:{...doc,querySelector:()=>null},
  location:{search:'?atender=1&teste=aviso',hash:'#mobility'},navigator:{serviceWorker:{},userActivation:{isActive:true}},
  Notification:{permission:'default',async requestPermission(){prompts++;this.permission='denied';return 'denied'}},
  isSecureContext:true,URLSearchParams,MessageChannel,setTimeout,clearTimeout,addEventListener(){}});
 page.globalThis=page;
 vm.runInContext(read('js/mobility.js')+';this.h=mobilityHandset;this.s=mobilityRuntime;',page);
 let prompts=0;
 const button={isConnected:true},calls=[];
 page.s.phase='ready';
 page.mobilityReadyPushWorker=async()=>({active:{}});
 page.mobilityHandsetExchange=async(_worker,action,at)=>{
  calls.push([action,at]);return {ok:true,changed:true,row:{at:at||Date.now(),state:action==='cancel'?'cancelled':'waiting'}};
 };
 assert.match(page.mobilityPage(),/Testar aviso em 12 segundos/);
 await page.mobilityHandsetCheck('status');await page.mobilityHandsetCheck('start');
 assert.equal(prompts,0);
 await page.mobilityHandsetCheck('start',button);
 assert.equal(prompts,1);assert.match(page.mobilityPage(),/Notificações bloqueadas/);assert.equal(calls.length,0);
 page.Notification.permission='granted';
 page.document.visibilityState='hidden';await page.mobilityHandsetCheck('start',button);
 page.document.visibilityState='visible';await page.mobilityHandsetCheck('start',{isConnected:false});
 page.navigator.userActivation.isActive=false;await page.mobilityHandsetCheck('start',button);
 page.navigator.userActivation.isActive=true;
 page.location.search='?pedir=carro';await page.mobilityHandsetCheck('start',button);
 assert.doesNotMatch(page.mobilityPage(),/Testar aviso em 12 segundos/);assert.equal(calls.length,0);
 page.location.search='?atender=1';
 await Promise.all([page.mobilityHandsetCheck('start',button),page.mobilityHandsetCheck('start',button)]);
 const at=page.h.row.at;
 assert.equal(calls.length,1);assert.match(page.mobilityPage(),/Cancelar teste/);
 await page.mobilityHandsetCheck('cancel',button);
 assert.deepEqual(calls.at(-1),['cancel',at]);assert.match(page.mobilityPage(),/Teste cancelado/);
 clearTimeout(page.h.timer);
 assert.equal(page.s.pushEnabled,false);assert.equal(page.s.user,null);assert.equal(page.s.probe,null);
 assert.doesNotMatch(page.mobilityHandsetText({state:'posted',at}),/Toque confirmado/);
 assert.match(page.mobilityHandsetText({state:'opened',at,context:'hidden'}),/Toque confirmado.*segundo plano/);
 assert.doesNotMatch(page.mobilityHandsetText({state:'opened',at:Date.now()-600001}),/Toque confirmado/);
}
// Exercise the production worker's state machine with an in-memory object
// store, controlled clock and delayed event lifetime. Chrome covers real IDB.
{
 let now=1900000000000;
 const records=new Map([[1,{proof:'independent'}]]),timers=[],logs=[],handlers={},posts=[];
 const handset=windowFor('https://tamao.com.br/?atender=1&teste=aviso#mobility');handset.type='window';
 const self={...sw,location:{origin:'https://tamao.com.br'},registration:{scope:'https://tamao.com.br/',
  showNotification:async(title,opts)=>{logs.push({title,opts})}},
  clients:{matchAll:async()=>[handset],openWindow:async url=>posts.push(url)},
  addEventListener:(name,fn)=>{handlers[name]=fn}};
 const context=vm.createContext({self,URL,Date:{now:()=>now},setTimeout:(fn,ms)=>timers.push({fn,ms})});
 vm.runInContext(read('sw.js'),context);
 context.mobilityReceiptStore=async operation=>{
  const store={
   get(k){const read={result:structuredClone(records.get(k))};return Object.defineProperty(read,'onsuccess',{set(fn){fn()}})},
   put(v,k){records.set(k,structuredClone(v))},delete:k=>records.delete(k)
  };
  let result;operation(store,v=>{result=v});return result;
 };
 const request=(action,at,source=handset,origin=self.location.origin)=>{
  const step={};
  handlers.message({source,origin,ports:[{postMessage:x=>{step.result=x}}],
   data:{kind:'mobility_handset',action,at},waitUntil(task){step.task=task}});
  return step;
 };
 for(const test of [request('start',0,handset,'https://other.invalid'),request('start',0,{...handset,visibilityState:'hidden'}),
  request('start',0,{...handset,url:'https://tamao.com.br/?pedir=moto#mobility'}),request('opened',now)])
  assert.equal(test.task,undefined);
 const a=request('start'),duplicate=request('start');
 await flush();assert.equal(a.result.row.state,'waiting');assert.equal(duplicate.result.changed,false);
 assert.deepEqual(timers.map(t=>t.ms),[12000]);
 const cancelled=request('cancel',now);await cancelled.task;assert.equal(cancelled.result.row.state,'cancelled');
 now+=12000;timers.shift().fn();await a.task;assert.equal(logs.length,0);
 const b=request('start');await flush();const id=now;
 handset.visibilityState='hidden';now+=12000;timers.shift().fn();await b.task;
 assert.equal(logs.length,1);assert.equal(logs[0].opts.tag,'tamao-mobility-handset');
 assert.deepEqual(records.get(2),{at:id,state:'posted',context:'hidden'});
 assert.deepEqual(Object.keys(logs[0].opts.data).sort(),['at','url']);
 assert.deepEqual(records.get(1),{proof:'independent'});
 const touch=async at=>{
  let task;handlers.notificationclick({notification:{tag:logs[0].opts.tag,
   data:{at,url:'https://other.invalid/'},close(){}},waitUntil:p=>{task=p}});await task;
 };
 await touch(id-1000);assert.equal(records.get(2).state,'posted','stale notice cannot confirm another test');
 self.clients.matchAll=async()=>[];await touch(id);assert.equal(records.get(2).state,'opened');
 assert.deepEqual(posts,['https://tamao.com.br/?atender=1&teste=aviso#mobility']);
 now+=600000;await request('status').task;assert.equal(records.has(2),false);
 handset.visibilityState='visible';
 const interrupted=request('start');await flush();now+=31000;timers.shift().fn();await interrupted.task;
 assert.equal(logs.length,1);assert.equal(records.get(2).state,'failed','late timers cannot notify');
 assert.deepEqual(records.get(1),{proof:'independent'});
}
const audit=read('.github/workflows/audit.yml');
assert.match(audit,/node tests\/mobility-android-foreground-alert-v1-493\.mjs/);
console.log('PASS: driver-only worker routing, draft protection, offline and hidden recovery, expiry, stale reply and session guards');
