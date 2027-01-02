const CACHE='tamao-sg-v1.1124';
const AUTH_SDK_URL='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
const ASSETS=['./','./index.html','./css/base.css','./css/components.css','./css/marketing-premium.css','./css/visual-finish.css','./css/learn-premium.css','./css/merchant-landing-executive.css','./css/public-ux.css','./css/workspace-experience.css','./js/runtime-config.js','./js/turnstile.js','./js/backend.js','./js/core.js','./js/analytics.js','./js/acquisition.js','./js/legal.js','./js/home-showcase.js','./js/customer.js','./js/growth.js','./js/learn-premium.js','./js/merchant-public-plans.js','./js/merchant.js','./js/merchant-ui-state.js','./js/merchant-offline-delivery.js','./js/admin-acquisition.js','./js/admin.js','./js/admin-test-center.js','./js/admin-activations.js','./js/bootstrap.js','./manifest.webmanifest','./robots.txt','./icons/icon.svg','./assets/tamao-products-sprite.webp'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(async cache=>{
    await cache.addAll(ASSETS);
    // Offline startup needs this public, SRI-pinned SDK, never auth tokens.
    // A CDN outage must not block installing the application's own shell.
    const abort=new AbortController();
    const timeout=setTimeout(()=>abort.abort(),3500);
    try{
      const request=new Request(AUTH_SDK_URL,{mode:'cors'});
      const response=await fetch(request,{signal:abort.signal});
      if(response.ok&&response.type==='cors')await cache.put(request,response);
    }catch{}finally{clearTimeout(timeout)}
  }).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('message',event=>{
 if(event.data==='SKIP_WAITING')self.skipWaiting();
 else if(event.data?.kind==='mobility_handset')mobilityHandsetMessage(event);
 else mobilityProbeMessage(event);
});

async function networkFirst(req,cacheKey=req){
  const cache=await caches.open(CACHE);
  try{
    const res=await fetch(req,{cache:'no-store'});
    if(res.ok){
      await cache.put(cacheKey,res.clone());
      return res;
    }
    return (await cache.match(cacheKey))||res;
  }catch{
    return (await cache.match(cacheKey))||Response.error();
  }
}

async function versionedAssetCacheFirst(req){
  const cache=await caches.open(CACHE);
  const saved=await cache.match(req);
  return saved||networkFirst(req);
}

// Only the root document may refresh the offline SPA shell. Independent
// static tools and editorial pages keep their exact URL, including query.
// Never present the storefront as a missing tool when the network is offline.
function isIndependentPublicNavigation(pathname){
  let route=pathname;
  try{route=decodeURIComponent(route);}catch{}
  return /^\/(?:ferramentas|profissionais|caronas|hospedagens|ar)(?:\/|$)/i.test(route)
    || /^\/(?:rede-regulamento-2026-11-22\.html)$/i.test(route)
    || /^\/(?:como-funciona|para-revendas|para-marcas|indicacoes)(?:\/|$)/i.test(route)
    || /^\/agenda(?:\/|$)/i.test(route)
    || /^\/convite(?:\/|$)/i.test(route)
    || /^\/p(?:\/|$)/i.test(route);
}
function unavailableIndependentPage(){
  return new Response('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Página indisponível | TAMÃO</title></head><body><main><h1>Esta página está indisponível sem conexão.</h1><p>Verifique sua internet e tente novamente. Você pode voltar à página inicial do TAMÃO.</p><p><a href="/">Voltar ao TAMÃO</a></p></main></body></html>',{
    status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}
  });
}
async function navigationNetworkFirst(req){
  const cache=await caches.open(CACHE);
  const navPath=new URL(req.url).pathname;
  const shellPath=navPath==='/'||navPath==='/index.html';
  const independent=isIndependentPublicNavigation(navPath);
  try{
    const res=await fetch(req,{cache:'no-store'});
    if(res.ok){
      const contentType=String(res.headers.get('content-type')||'').toLowerCase();
      // A non-root route can be a real static page or a fallback HTML
      // document; neither is authorized to replace the root snapshot.
      if(contentType.includes('text/html')&&shellPath){
        // A redirect from the root to a different document must not poison it.
        let finalRoot=true;
        if(res.url){
          const final=new URL(res.url);
          finalRoot=final.origin===self.location.origin&&(final.pathname==='/'||final.pathname==='/index.html');
        }
        if(finalRoot)await cache.put('./index.html',res.clone());
      }else{
        await cache.put(req,res.clone());
      }
    }
    return res;
  }catch{
    const exact=await cache.match(req);
    if(exact)return exact;
    if(independent)return unavailableIndependentPage();
    return (await cache.match('./index.html'))||Response.error();
  }
}

self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin){
    event.respondWith(url.href===AUTH_SDK_URL?networkFirst(req):fetch(req));return
  }
  // Studio pages can be withdrawn or blocked at any time. Never cache, serve
  // an offline copy, or replace the application's shell with their content.
  let route=url.pathname;
  try{route=decodeURIComponent(route);}catch{}
  if(/^\/criacao(?:\/|$)/i.test(route)){
    event.respondWith(fetch(req,{cache:'no-store'}));
    return;
  }
  if(req.mode==='navigate'){
    // Independent OAuth information and legal pages must never read or overwrite the PWA shell.
    if(/^\/backup-seguro(?:\/|$)/i.test(url.pathname))return;
    event.respondWith(navigationNetworkFirst(req));
    return;
  }
  // Only content-addressed Studio scripts. Never match an HTML page, a query or a private file.
  if(req.destination==='script'&&!url.search&&/^\/ferramentas\/recursos\/[a-f0-9]{64}\.js$/.test(url.pathname)){
    event.respondWith(versionedAssetCacheFirst(req));
    return;
  }
  // Release build pins all static assets to its source SHA. Serve a matching
  // installed snapshot immediately on repeated visits; network-first remains
  // mandatory for HTML, unversioned URLs and dynamic runtime configuration.
  if(url.searchParams.has('v')&&/^\/(?:js|css)\/[A-Za-z0-9._/-]+$/.test(url.pathname)
    &&url.pathname!=='/js/runtime-config.js'){
    event.respondWith(versionedAssetCacheFirst(req));
    return;
  }
  event.respondWith(networkFirst(req));
});

// A single, expiring, non-login receipt. No user, endpoint, URL or trip data.
// Only a matching signed-in device can redeem it, and only once.
const mobilityProbeNonce=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function mobilityReceiptStore(operation){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('tamao-mobility-probe',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('latest');
  open.onerror=open.onblocked=()=>reject(Error('STORAGE'));
  open.onsuccess=()=>{
   const db=open.result;
   try{
    const tx=db.transaction('latest','readwrite'),store=tx.objectStore('latest');
    let value=null;
    operation(store,result=>{value=result;});
    tx.oncomplete=()=>{db.close();resolve(value);};
    tx.onabort=()=>{db.close();reject(Error('STORAGE'));};
   }catch(err){db.close();reject(err);}
  };
 });
}
function mobilityProbeRecord(write=null,clearProof=''){
 return mobilityReceiptStore((store,done)=>{
  if(write){store.put(write,1);return;}
  const read=store.get(1);
  read.onsuccess=()=>{
   const row=read.result;
   if(!row)return;
   const age=Date.now()-row.at;
   if(!Number.isFinite(age)||age<0||age>=600000||!mobilityProbeNonce.test(row.proof)||clearProof===row.proof)store.delete(1);
   else done(row);
  };
 });
}
function mobilityProbeMessage(event){
 const kind=event.data?.kind,port=event.ports?.[0];
 if(!port||event.source?.type!=='window'||event.origin!==self.location.origin||
    !['mobility_probe_read','mobility_probe_clear'].includes(kind))return;
 const proof=kind==='mobility_probe_clear'?event.data.proof:'';
 if(kind==='mobility_probe_clear'&&!mobilityProbeNonce.test(proof))return;
 event.waitUntil(mobilityProbeRecord(null,proof).then(receipt=>port.postMessage({ready:true,receipt}))
  .catch(()=>port.postMessage({ready:false})));
}
async function mobilityProbeNotify(proof){
 let context='unknown',windows=[];
 try{
  windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  context=!windows.length?'no_window':windows.some(c=>c.visibilityState==='visible')?'visible':
   windows.every(c=>c.visibilityState==='hidden')?'hidden':'unknown';
 }catch{/* The OS notification can still be requested without a visibility signal. */}
 await self.registration.showNotification('TAMÃO · Teste de mobilidade',{
  body:'Aviso solicitado neste aparelho. Toque para conferir o resultado. Nenhuma corrida foi criada.',
  icon:'./icons/icon.svg',badge:'./icons/icon.svg',tag:'tamao-mobility-probe',
  renotify:false,data:{url:'./?mobility=1#mobility'}
 });
 await mobilityProbeRecord({proof,context,at:Date.now()});
 for(const client of windows){
  try{client.postMessage({kind:'mobility_probe_ready'});}catch{}
 }
}

// Only reuse controlled driver windows. A passenger can have a route in
// progress in another tab at the same origin and with the same hash.
function mobilityDriverWindow(client){
 try{
  const base=new URL('./',self.registration.scope),page=new URL(client.url);
  const keys=page.searchParams.getAll('atender');
  return page.origin===base.origin&&[base.pathname,base.pathname+'index.html'].includes(page.pathname)&&
   page.hash==='#mobility'&&keys.length===1&&
   (keys[0]==='1'||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(keys[0]))&&
   [...page.searchParams.keys()].every(k=>['atender','mobility','aviso'].includes(k)||
    k==='teste'&&page.searchParams.get(k)==='aviso');
 }catch{return false;}
}
async function mobilityNotifyWindows(){
 try{
  for(const client of await self.clients.matchAll({type:'window'})){
   if(client.visibilityState==='visible'&&mobilityDriverWindow(client)){
    try{client.postMessage({kind:'mobility_inbox_changed'});}catch{}
   }
  }
 }catch{/* A closed tab does not affect OS delivery. */}
}
const mobilityHandsetUrl='./?atender=1&teste=aviso#mobility';
async function mobilityOpenDriver(pending,handset=false){
 const target=new URL(handset?mobilityHandsetUrl:pending?'./?mobility=1&atender=1&aviso=1#mobility':'./?mobility=1&atender=1#mobility',
  self.registration.scope).href;
 try{
  for(const client of await self.clients.matchAll({type:'window'})){
   if(!mobilityDriverWindow(client))continue;
   try{
    await client.focus();
    client.postMessage({kind:handset?'mobility_handset_open':pending?'mobility_open_inbox':'mobility_probe_ready'});
    return;
   }catch{/* The window may have closed during focus. */}
  }
 }catch{}
 if(self.clients.openWindow)await self.clients.openWindow(target);
}

// Key 2 is a device-only check, independent of the remote receipt (key 1).
// A single transaction serializes scheduling and cancellation across tabs.
function mobilityHandsetRecord(action,at,context){
 return mobilityReceiptStore((store,done)=>{
  const read=store.get(2);
  read.onsuccess=()=>{
   let row=read.result||null,changed=false;
   const now=Date.now(),age=now-row?.at;
   if(row&&(!Number.isSafeInteger(row.at)||age<0||age>=600000)){store.delete(2);row=null;}
   if(row&&age>=30000&&['waiting','posting'].includes(row.state)){
    row.state='failed';store.put(row,2);
   }
   if(action==='start'&&(!row||age>=15000&&!['waiting','posting'].includes(row.state)||row.state==='cancelled')){
    row={at:now,state:'waiting'};changed=true;
   }else if(row&&row.at===at){
    const transitions={waiting:['cancelled','posting'],posting:['posted','opened','failed'],posted:['opened']};
    if(transitions[row.state]?.includes(action)){
     row.state=action;changed=true;
     if(action==='posting')row.context=context;
    }
   }
   if(changed)store.put(row,2);
   done({row,changed});
  };
 });
}
async function mobilityHandsetAlarm(at){
 await new Promise(resolve=>setTimeout(resolve,12000));
 let windows=[],context='unknown';
 try{
  windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  context=!windows.length?'closed':windows.some(c=>c.visibilityState==='visible')?'visible':'hidden';
 }catch{}
 if(!(await mobilityHandsetRecord('posting',at,context)).changed)return;
 try{
  await self.registration.showNotification('TAMÃO · Teste neste aparelho',{
   body:'Toque para conferir o teste. Nenhuma corrida foi criada.',
   icon:'./icons/icon.svg',badge:'./icons/icon.svg',tag:'tamao-mobility-handset',
   renotify:false,data:{url:mobilityHandsetUrl,at}
  });
  await mobilityHandsetRecord('posted',at);
 }catch{await mobilityHandsetRecord('failed',at);}
 for(const client of windows){
  if(mobilityDriverWindow(client))try{client.postMessage({kind:'mobility_handset_update'});}catch{}
 }
}
function mobilityHandsetMessage(event){
 const port=event.ports?.[0],{action,at}=event.data;
 if(!port||event.origin!==self.location.origin||event.source?.type!=='window'||
    !mobilityDriverWindow(event.source)||!['status','start','cancel'].includes(action)||
    action==='start'&&event.source.visibilityState!=='visible')return;
 event.waitUntil((async()=>{
  const {row,changed}=await mobilityHandsetRecord(action==='cancel'?'cancelled':action,at);
  port.postMessage({ok:true,row,changed});
  if(changed&&action==='start')await mobilityHandsetAlarm(row.at);
 })().catch(()=>{try{port.postMessage({ok:false});}catch{}}));
}

// V1.286: accepts only generic merchant events. No address, phone, PIN,
// customer name, order ID or financial amount is shown on a lock screen.
self.addEventListener('push',event=>{
  let payload=null;
  try{payload=event.data?.json()??null}catch{}
  const kind=payload?.kind;
  if(kind==='mobility_probe'){
    if(typeof payload.proof==='string'&&mobilityProbeNonce.test(payload.proof))
      event.waitUntil(mobilityProbeNotify(payload.proof));
    return;
  }
  if(!['new_offer','assigned_delivery','test','mobility_request'].includes(kind))return;
  const isDriver=kind==='assigned_delivery';
  const isTest=kind==='test';
  const isMobility=kind==='mobility_request';
  const shown=self.registration.showNotification(
    isTest?'Teste de notificação TAMÃO':isMobility?'Nova solicitação no TAMÃO':isDriver?'Nova entrega no TAMÃO':'Novo pedido no TAMÃO',{
      body:isTest?'Você solicitou este aviso no Portal das Revendas TAMÃO.':isMobility?'Abra seus atendimentos para consultar uma nova chamada.':isDriver?'Confira a entrega atribuída no painel.':'Um pedido precisa da sua atenção no painel.',
      icon:'./icons/icon.svg',
      badge:'./icons/icon.svg',
      tag:isMobility?'tamao-mobility-pending':'tamao-merchant-push-'+kind,
      // A user-triggered test should not repeatedly buzz like a campaign.\n      renotify:!isTest,
      data:{url:isMobility?'./?mobility=1#mobility':'./?merchant=1#merchant'}
    }
  );
  event.waitUntil(isMobility?Promise.resolve(shown).then(mobilityNotifyWindows):shown);
});

self.addEventListener('notificationclick',event=>{
  event.notification?.close();
  // Only these two fixed routes are permitted; never follow a URL supplied
  // by an arbitrary push payload. Existing merchant alerts retain their route.
  const mobility=event.notification?.data?.url==='./?mobility=1#mobility';
  const tag=event.notification?.tag;
  if(tag==='tamao-mobility-handset'){
    event.waitUntil(mobilityHandsetRecord('opened',event.notification.data?.at)
     .catch(()=>null).then(()=>mobilityOpenDriver(false,true)));
    return;
  }
  if(mobility&&['tamao-mobility-pending','tamao-mobility-probe','tamao-mobility-local-check'].includes(tag)){
    event.waitUntil(mobilityOpenDriver(tag==='tamao-mobility-pending'));
    return;
  }
  const target=new URL(mobility?'./?mobility=1#mobility':'./?merchant=1#merchant',
    self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{
      for(const client of windows){
        // A reopened mobile mobility page may remove its query parameter.
        const page=new URL(client.url);
        const base=new URL('./',self.registration.scope);
        const matchingRoute=mobility?
          (page.searchParams.get('mobility')==='1'||page.hash==='#mobility'):
          page.searchParams.get('merchant')==='1';
        if(page.origin===base.origin&&page.pathname.startsWith(base.pathname)&&matchingRoute){
          try{await client.focus()}catch{}
          try{await client.navigate(target)}catch{}
          return;
        }
      }
      if(self.clients.openWindow)await self.clients.openWindow(target);
    })
  );
});
