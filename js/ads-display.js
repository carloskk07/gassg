// Legacy V1.884 views are diagnostics only. Prepaid V1.1098 ads use the
// separate server-gated billing path after challenge, cooldown and wallet checks.

const tamaoAdsDisplayCache=new Map();
let tamaoAdsViewportObserver=null;
let tamaoAdsViewTimer=null;
let tamaoAdsActiveToken=null;
let tamaoAdsViewportCleanup=null;
let tamaoAdsLoadSequence=0;
let tamaoAdsWaiting=null,tamaoAdsServing=null;
function tamaoAdsPublicGateway(payload){
 const config=typeof CHAMA_BACKEND!=='undefined'?CHAMA_BACKEND:null;
 const base=String(config?.url||'').trim();
 const key=String(config?.publishableKey||'').trim();
 if(!base||!key)throw Error('ADS_NOT_CONFIGURED');
 const token=String(globalThis.liveRuntime?.session?.access_token||'');
 return fetch(base+'/functions/v1/ads-independent',{
  method:'POST',cache:'no-store',
  ...(payload.action==='serve'?{signal:globalThis.AbortSignal?.timeout?.(10000)}:{}),
  headers:{'Content-Type':'application/json','apikey':key,
   ...(token?{authorization:'Bearer '+token}:{})},
  body:JSON.stringify(payload)
 }).then(async response=>{
   let data=null;try{data=await response.json()}catch{}
   if(!response.ok)throw Error(data?.message||'Consulta indisponível');
   return data;
 });
}
function tamaoAdsStopView(){
 tamaoAdsViewportCleanup?.();tamaoAdsViewportCleanup=null;
 if(tamaoAdsViewTimer){clearTimeout(tamaoAdsViewTimer);tamaoAdsViewTimer=null}
 if(tamaoAdsViewportObserver){tamaoAdsViewportObserver.disconnect();tamaoAdsViewportObserver=null}
 tamaoAdsActiveToken=null;
}
function tamaoAdsSafeUrl(raw){
 try{
  const url=new URL(String(raw||''));
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
   url.hostname.includes('.')&&!url.hostname.endsWith('.local')&&
   !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)&&!url.hostname.startsWith('[')
   ?url.href:null;
 }catch{return null}
}
function tamaoAdsDraw(target,slot){
 tamaoAdsStopView();
 const host=document.getElementById(target);
 if(!host)return;
 if(!slot){host.textContent='';return}
 const url=tamaoAdsSafeUrl(slot.url);
 const institutional=slot.label==='Institucional';
 if(!['Patrocinado','Institucional'].includes(slot.label)||!url||
   (institutional&&(slot.advertiser!=='TAMÃO'||
     !url.startsWith('https://tamao.com.br/')))||
   !/^[0-9a-f-]{36}$/i.test(String(slot.challenge||''))||
   !/^[0-9a-f-]{36}$/i.test(String(slot.campaignId||''))||
   typeof slot.title!=='string'||slot.title.length>80||
   typeof slot.description!=='string'||slot.description.length>240||
   typeof slot.advertiser!=='string'||slot.advertiser.length>120){
  host.textContent='';return;
 }
 host.innerHTML='<article class="card flat tamao-paid-placement" aria-label="Publicidade identificada" '+
  'style="border:1px solid var(--border, #ddd);padding:18px">'+
  '<span class="section-kicker">'+(institutional?'INSTITUCIONAL • TAMÃO':'PATROCINADO')+'</span>'+
  '<h3>'+esc(slot.title)+'</h3><p>'+esc(slot.description)+'</p>'+
  '<p class="tiny muted">Anunciante: '+esc(slot.advertiser)+' · '+
   esc(slot.city)+'/'+esc(slot.state)+'</p>'+
  '<a href="'+esc(url)+'" target="_blank" rel="'+
     (institutional?'nofollow noopener noreferrer':'nofollow noopener noreferrer sponsored')+'" '+
   'referrerpolicy="no-referrer" class="tamao-ad-cta">'+
   (institutional?'Conhecer o TAMÃO':'Conhecer o anunciante')+
   '<span aria-hidden="true">↗</span></a>'+
  '</article>';
 const creative=host.querySelector('article');
 if(!creative||typeof IntersectionObserver!=='function')return;
 const token=String(slot.challenge);
 tamaoAdsActiveToken=token;
 const runtime=globalThis.liveRuntime,generation=runtime?.authGeneration,actor=runtime?.session?.user?.id;
 const canMeasure=()=>tamaoAdsActiveToken===token&&creative.isConnected&&
   runtime===globalThis.liveRuntime&&runtime?.authGeneration===generation&&runtime?.session?.user?.id===actor&&
   document.visibilityState==='visible'&&document.hasFocus()&&
   (globalThis.route?.()||'')!=='admin';
 let ratio=0,start=0,reported=false;
 const stop=()=>{
  start=0;
  if(tamaoAdsViewTimer){clearTimeout(tamaoAdsViewTimer);tamaoAdsViewTimer=null}
 };
 const schedule=()=>{
  if(reported||!canMeasure()||ratio<0.5){stop();return}
  if(start)return;
  start=performance.now();
  tamaoAdsViewTimer=setTimeout(async()=>{
   tamaoAdsViewTimer=null;
   if(reported||!canMeasure()||ratio<0.5){stop();return}
   const elapsed=Math.floor(performance.now()-start);
   if(elapsed<1000){stop();return}
   reported=true;
   tamaoAdsViewportObserver?.disconnect();
   try{
    await tamaoAdsPublicGateway({action:'confirm',challenge:token,
     visibleMs:Math.min(60000,elapsed),visiblePercent:Math.min(100,Math.floor(ratio*100)),
     tabVisible:true});
   }catch{/* Never interrupt client navigation for advertising measurement. */}
  },1250);
 };
 tamaoAdsViewportObserver=new IntersectionObserver(entries=>{
  if(tamaoAdsActiveToken!==token)return;
  for(const e of entries)if(e.target===creative){ratio=e.intersectionRatio;schedule()}
 },{threshold:[0,0.49,0.5,0.75,1]});
 tamaoAdsViewportObserver.observe(creative);
 const onHidden=()=>{if(document.visibilityState!=='visible')stop();else schedule()};
 const onWindowBlur=()=>stop();
 const onWindowFocus=()=>schedule();
 document.addEventListener('visibilitychange',onHidden,{passive:true});
 // Browser focus can change without visibilitychange or a new IntersectionObserver
 // threshold crossing; restart the 1.25s proof window only after focus returns.
 window.addEventListener('blur',onWindowBlur,{passive:true});
 window.addEventListener('focus',onWindowFocus,{passive:true});
 // Remove all handlers with the original creative to avoid duplicate signals.
 tamaoAdsViewportCleanup=()=>{
  document.removeEventListener('visibilitychange',onHidden);
  window.removeEventListener('blur',onWindowBlur);
  window.removeEventListener('focus',onWindowFocus);
 };
}
async function tamaoAdsDisplaySlot(city,state,targetId,{institutionalOnly=false}={}){
 const name=String(city||'').trim(),uf=String(state||'').trim().toUpperCase();
 const target=String(targetId||'');
 if(name.length<2||name.length>100||!/^[A-Z]{2}$/.test(uf)||!/^tamao-ads-home-slot$|^sponsor-ad-live-slot$/.test(target))return;
 // An advertiser-controlled preview city is not reliable evidence of a visitor's
 // market. Never spend a participant's credits in the campaign planning area.
 const previewOnly=target==='sponsor-ad-live-slot';
 const billableRegion=!institutionalOnly&&!previewOnly;
 const key=uf+'/'+name.toLocaleUpperCase('pt-BR')+'/'+(billableRegion?'regional':'institutional');
 const host=document.getElementById(target);
 if(!host||host.isConnected===false)return;
 const runtime=globalThis.liveRuntime,generation=runtime?.authGeneration,actor=runtime?.session?.user?.id;
 const pending=tamaoAdsServing;
 // Share only an unresolved serve for this exact placement. A new DOM
 // node, market, authentication context or completed view needs a new proof.
 if(pending&&pending.host===host&&pending.key===key&&pending.target===target&&
    pending.runtime===runtime&&pending.generation===generation&&pending.actor===actor)
  return pending.promise;
 const existing=tamaoAdsDisplayCache.get(key);
 const current=Date.now();
 const seq=++tamaoAdsLoadSequence;
 tamaoAdsServing=null;
 tamaoAdsStopView();
 host.textContent='';
 // Only absence can be cached. Every positive placement carries a
 // single-use server challenge; reusing it after route rerender would
 // silently lose verified impression signals.
 if(existing&&existing.expires>current&&existing.slot===null){
  tamaoAdsDraw(target,null);return;
 }
 const request={host,key,target,runtime,generation,actor};
 tamaoAdsServing=request;
 request.promise=(async()=>{
 try{
  const r=await tamaoAdsPublicGateway({action:'serve',city:name,state:uf,
    ...(!billableRegion?{institutionalOnly:true}:{})});
  if(seq!==tamaoAdsLoadSequence||host.isConnected===false||
    globalThis.liveRuntime!==runtime||runtime?.authGeneration!==generation||
    runtime?.session?.user?.id!==actor)return;
  const credit=r?.source==='ads_credit_issue_v1_1098' &&
    r?.pricingMode==='prepaid_per_view' && r?.billingEnabled===true &&
    r?.noCharge===false;
  const legacy=r?.source==='ads_independent_issue_v1_884' &&
    r?.billingEnabled===false && r?.noCharge===true;
  if(!credit&&!legacy)return;
  const slot=r.slot||null;
  // No paid advertising is ever displayed against an inferred region.
  if(!billableRegion&&slot&&slot.label!=='Institucional'){
    tamaoAdsDraw(target,null);return;
  }
  // A challenge is single-use. Re-request a fresh challenge for every
  // genuine placement; only a negative response is cached for 60 seconds.
  if(slot)tamaoAdsDisplayCache.delete(key);
  else tamaoAdsDisplayCache.set(key,{slot:null,expires:current+60000});
  tamaoAdsDraw(target,slot);
 }catch{/* Ads are optional; failures never hide organic catalog or payments. */}
 })();
 try{return await request.promise}
 finally{if(tamaoAdsServing===request)tamaoAdsServing=null;}
}
function tamaoAdsDisplayHome(){
 const target='tamao-ads-home-slot';
 const host=document.getElementById(target);
 if(tamaoAdsWaiting&&tamaoAdsWaiting.host===host&&globalThis.route?.()==='home')return;
 tamaoAdsWaiting?.stop();
 if(!host||host.isConnected===false||globalThis.route?.()!=='home')return;
 // The empty placement lies below the first screen. Do not issue a
 // single-use challenge for a hidden page or a distant section.
 let observer=null,near=typeof IntersectionObserver!=='function';
 const wait={host,stop(){
  observer?.disconnect();
  document.removeEventListener('visibilitychange',ready);
  if(tamaoAdsWaiting===wait)tamaoAdsWaiting=null;
 }};
 function ready(){
  if(tamaoAdsWaiting!==wait)return;
  if(globalThis.route?.()!=='home'||host.isConnected===false||document.getElementById(target)!==host){
   wait.stop();return;
  }
  if(!near||document.visibilityState==='hidden')return;
  wait.stop();
  return tamaoAdsServeHome();
 }
 tamaoAdsWaiting=wait;
 document.addEventListener('visibilitychange',ready,{passive:true});
 if(!near){
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.target===host)near=entry.isIntersecting;
   return ready();
  },{rootMargin:'800px 0px'});
  observer.observe(host);
 }
 return ready();
}
function tamaoAdsServeHome(){
 const region=typeof rememberedMarketRegion==='function'?rememberedMarketRegion():null;
 if(region)return tamaoAdsDisplaySlot(region.city,region.state,'tamao-ads-home-slot');
 // The site's São Gabriel showcase is not evidence of where the person lives.
 return tamaoAdsDisplaySlot('São Gabriel','RS','tamao-ads-home-slot',
   {institutionalOnly:true});
}
