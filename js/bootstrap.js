/* V1.371 — Page identity and accessible navigation for public visitors.
   Client-side titles improve browser context. Hash URLs retain the site's
   current canonical policy; this does not claim independent SEO indexing. */
const TAMAO_PUBLIC_PAGE_IDENTITY=Object.freeze({
  home:['TAMÃO | Compras locais, serviços e ferramentas gratuitas','Consulte gás e água por CEP, encontre serviços na sua cidade e use ferramentas grátis para calcular impostos, criar sites e organizar PDFs.'],
  learn:['Como funciona o TAMÃO — Do pedido à entrega','Entenda como escolher produtos, consultar o preço total, receber a confirmação da revenda e acompanhar a entrega.'],
  earn:['Rede TAMÃO — Indicações e benefícios','Convide pessoas e revendas, acompanhe suas indicações e conheça as condições dos benefícios da Rede TAMÃO.'],
  club:['Clube TAMÃO — Benefícios para suas compras','Consulte seu cashback, histórico e benefícios de compras elegíveis no Clube TAMÃO.'],
  refer:['Minha Rede TAMÃO — Convites e indicações','Compartilhe seu convite pessoal e acompanhe indicações e benefícios conforme as regras de cada campanha.'],
  merchants:['Para revendas — Venda pelo TAMÃO','Apresente sua empresa a novos clientes da região. Você controla preços, produtos, estoque e entregas.'],
  professionals:['Profissionais — TAMÃO','Busque profissionais por cidade e entre em contato diretamente com os anunciantes.'],
  rides:['Caronas — TAMÃO','Consulte viagens compartilhadas anunciadas, trajetos e contatos diretos.'],
  stays:['Hospedagens indisponíveis — TAMÃO','A modalidade de hospedagens está suspensa. O TAMÃO não aceita anúncios nem reservas de hospedagem neste momento.'],
  mobility:['Corrida — TAMÃO','Moto, carro e GPS com consentimento.'],
  advertise:['Anunciar no TAMÃO — Meus anúncios','Cadastre serviços e caronas para revisão, respeitando a disponibilidade de cada modalidade.'],
  sponsors:['Anuncie no TAMÃO — Publicidade local','Divulgue sua marca na sua cidade. Conheça os formatos de publicidade, planeje o orçamento e envie sua campanha para análise.'],
  contact:['Contato — TAMÃO','Fale com o TAMÃO sobre compras, revendas, publicidade, parceria ou atendimento.'],
  privacy:['Privacidade — TAMÃO','Veja como o TAMÃO trata dados pessoais e protege sua privacidade.'],
  terms:['Termos de uso — TAMÃO','Consulte as condições de utilização da plataforma TAMÃO.'],
  order:['Escolher produtos — TAMÃO','Monte sua cesta e consulte ofertas e condições para seu endereço antes de confirmar.'],
  studio:['Minhas criações — TAMÃO Studio','Crie, personalize e salve seus projetos privados. Você escolhe quando solicitar a publicação.'],
  tracking:['Acompanhar meu pedido — TAMÃO','Consulte as etapas registradas do seu pedido TAMÃO.']
});
function updatePublicPageIdentity(page){
  if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
  const identity=TAMAO_PUBLIC_PAGE_IDENTITY[page]||TAMAO_PUBLIC_PAGE_IDENTITY.home;
  document.title=identity[0];
  const description=document.querySelector('meta[name="description"]');
  description?.setAttribute('content',identity[1]);
}
function announcePublicPageNavigation(){
  if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
  const identity=TAMAO_PUBLIC_PAGE_IDENTITY[route()];
  if(!identity)return;
  const main=document.getElementById('tamao-main');
  if(!main)return;
  const heading=main.querySelector('h1');
  const target=heading||main;
  target.setAttribute('tabindex','-1');
  window.scrollTo?.({top:0,left:0,behavior:'instant'});
  target.focus?.({preventScroll:true});
  const announcement=document.getElementById('tamao-route-announcement');
  if(announcement)announcement.textContent=heading?.textContent?.trim()||identity[0];
}
/* V1.375 — Explicit, allowlisted marketing entry points.
   UTMs and referral hints stay in the query string; this only chooses which
   existing public page to show, without auth, cart or order mutations. */
function tamaoPublicEntryIntent(){
  try{
    const value=String(new URLSearchParams(location.search).get('entrada')||'').trim().toLowerCase();
    return ['revenda','cadastro-revenda','marca','indicar','rede','agua','gas','clube','pedido'].includes(value)?value:'';
  }catch{return ''}
}
// V1.1072: a merchant's page can preselect one real catalogue product.
// Never overwrite an existing buyer basket or create an order on URL entry.
let tamaoDirectSellerCartEntrySeen=false;
function tamaoDirectSellerCartEntry(){
 if(tamaoDirectSellerCartEntrySeen)return false;
 if(globalThis.__CHAMA_TEST__===true||globalThis.CHAMA_INTERNAL_PILOT===true||
  globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return false;
 const p=new URLSearchParams(location.search),seller=String(p.get('seller')||'').toLowerCase();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(seller))return false;
 tamaoDirectSellerCartEntrySeen=true;
 const item=String(p.get('item')||'').trim().toUpperCase();
 if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(item)||hasCartItems())return false;
 state.cart=normalizeCart({[item]:1});
 save();return true;
}

let tamaoSignupHandoffAttempted=false;
function tamaoPublicEntryRoute(){
  if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.()||
     globalThis.__CHAMA_TEST__===true||globalThis.CHAMA_INTERNAL_PILOT===true)return false;
  // A visitor's explicit link to a page always takes precedence.
  if(String(location.hash||'').length>0)return false;
  const intent=tamaoPublicEntryIntent();
  if(intent==='cadastro-revenda'){
    // Distinguish a real registration from generic commercial discovery.
    // No origin configured: keep the person on a useful public route.
    const target=typeof buildPortalHref==='function'
      ?buildPortalHref(globalThis.CHAMA_MERCHANT_ORIGIN,'merchant'):null;
    if(!target||typeof openMerchantPortal!=='function'){
      go('merchants');
      return true;
    }
    if(tamaoSignupHandoffAttempted)return true;
    tamaoSignupHandoffAttempted=true;
    openMerchantPortal(true);
    return true;
  }
  const destination={revenda:'merchants',marca:'sponsors',indicar:'earn',rede:'refer',clube:'club',pedido:'order'}[intent];
  if(!destination)return false;
  go(destination);
  return true;
}
let discoveryModuleRequested=false;
let discoveryModuleError=false;
// Returning home clears only the specific OAuth route hints.
function tamaoPublicModuleGoHome(){
 if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return false;
 const previousHash=String(location.hash||'');
 try{
  const url=new URL(location.href);
  let changed=false;
  for(const key of ['advertise','mobility']){
   if(url.searchParams.get(key)==='1'){url.searchParams.delete(key);changed=true;}
  }
  if(changed&&typeof history!=='undefined')
   history.replaceState(history.state,'',url.pathname+url.search+url.hash);
 }catch{}
 go('home');
 if(previousHash==='#home'){
  render();announcePublicPageNavigation();
 }
 return true;
}
// Bound optional route downloads without retry loops or late callback races.
function tamaoAppendPublicRouteScript(script,isReady){
  const onReady=script.onload,onFailure=script.onerror;
  let settled=false;
  let timer;
  const finish=ok=>{
    if(settled)return;
    settled=true;
    clearTimeout(timer);
    if(!ok)script.remove();
    if(ok)onReady();else onFailure();
  };
  script.onload=()=>finish(isReady());
  script.onerror=()=>finish(false);
  timer=setTimeout(()=>finish(false),20000);
  try{document.head.appendChild(script);}catch{finish(false);}
}
// V1.971 — one honest, accessible recovery layout for every lazy public route.
function tamaoPublicModuleState({title,loading,error,retry}){
 const safeTitle=esc(title);
 return shell('<section class="page tamao-module-state">'+
   '<div class="empty card" '+(error?'role="alert"':'role="status"')+'>'+
   '<span class="eyebrow">TAMÃO • '+(error?'CONEXÃO INDISPONÍVEL':'CONSULTANDO')+'</span>'+
   '<h1 class="page-title">'+safeTitle+'</h1>'+
   '<p>'+esc(error?'Não foi possível abrir esta área. Nenhum pedido, anúncio ou cobrança foi criado.':
     loading)+'</p>'+
   '<div class="order-actions">'+
   (error?'<button type="button" class="primary" onclick="'+retry+'()">Tentar novamente</button>':'')+
   '<button type="button" class="secondary" onclick="tamaoPublicModuleGoHome()">Ver produtos</button>'+
   '</div></div></section>');
}
function discoveryLoadingPage(){
  const titles={professionals:'Encontrar profissionais',rides:'Buscar caronas',stays:'Hospedagens'};
  return tamaoPublicModuleState({title:titles[route()]||'Consultar anúncios',
    loading:'Preparando os anúncios disponíveis para consulta.',error:discoveryModuleError,retry:'retryDiscoveryModule'});
}
function retryDiscoveryModule(){
  if(!discoveryModuleError)return;
  discoveryModuleRequested=false;discoveryModuleError=false;
  discoveryRequestModule();
  render();
}
function discoveryRequestModule(){
  if(discoveryModuleRequested||typeof discoveryPage==='function')return;
  if(!['professionals','rides','stays'].includes(route())||
    globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
  discoveryModuleRequested=true;
  const source=document.querySelector('script[src*="/js/bootstrap.js"]')?.src||'';
  let version='';
  try{version=new URL(source,location.href).searchParams.get('v')||'';}catch{}
  const suffix=/^[A-Za-z0-9._-]{1,120}$/.test(version)?'?v='+encodeURIComponent(version):'';
  if(!document.querySelector('link[href*="css/discovery.css"]')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.href='./css/discovery.css'+suffix;
    document.head.appendChild(css);
  }
  const script=document.createElement('script');
  script.src='./js/discovery.js'+suffix;
  script.onload=()=>render();
  script.onerror=()=>{discoveryModuleError=true;render();};
  tamaoAppendPublicRouteScript(script,()=>typeof discoveryPage==='function');
}
let mobilityModuleRequested=false,mobilityModuleError=false;
function mobilityReturnIntent(){
 try{return new URLSearchParams(location.search).get('mobility')==='1'}catch{return false}
}
function mobilityLoadingPage(){
 return tamaoPublicModuleState({title:'Moto e carro',
  loading:'Preparando as opções de transporte e seus critérios de disponibilidade.',
  error:mobilityModuleError,retry:'mobilityRetryModule'});
}
function mobilityRetryModule(){
 if(!mobilityModuleError)return;
 mobilityModuleRequested=mobilityModuleError=false;mobilityRequestModule();render();
}
function mobilityRequestModule(){
 if(mobilityModuleRequested||mobilityModuleError||typeof mobilityPage==='function'||
  (route()!=='mobility'&&!mobilityReturnIntent())||
  globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
 mobilityModuleRequested=true;
 const s=document.createElement('script');
 s.src='./js/mobility.js'+(document.querySelector('script[src*="/js/bootstrap.js"]')?.src.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'');
 s.onload=()=>render();s.onerror=()=>{mobilityModuleError=true;render()};
 tamaoAppendPublicRouteScript(s,()=>typeof mobilityPage==='function');
}
let discoveryOwnerModuleRequested=false;
let discoveryOwnerModuleError=false;
// Preserve the route hint while OTP temporarily owns the URL fragment.
function discoveryOwnerReturnPending(){
  if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return false;
  try{return new URLSearchParams(location.search).get('advertise')==='1';}
  catch{return false;}
}
function discoveryOwnerLoadingPage(){
  return tamaoPublicModuleState({title:'Meus anúncios',
    loading:'Preparando sua área de anúncios e solicitações.',
    error:discoveryOwnerModuleError,retry:'retryDiscoveryOwnerModule'});
}
function retryDiscoveryOwnerModule(){
  if(!discoveryOwnerModuleError)return;
  discoveryOwnerModuleRequested=false;discoveryOwnerModuleError=false;
  discoveryOwnerRequestModule();render();
}
function discoveryOwnerRequestModule(){
  if(discoveryOwnerModuleRequested||typeof discoveryOwnerPage==='function')return;
  if((route()!=='advertise'&&!discoveryOwnerReturnPending())||
     globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
  discoveryOwnerModuleRequested=true;
  const source=document.querySelector('script[src*="/js/bootstrap.js"]')?.src||'';
  let version='';
  try{version=new URL(source,location.href).searchParams.get('v')||'';}catch{}
  const suffix=/^[A-Za-z0-9._-]{1,120}$/.test(version)?'?v='+encodeURIComponent(version):'';
  if(!document.querySelector('link[href*="css/discovery.css"]')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.href='./css/discovery.css'+suffix;
    document.head.appendChild(css);
  }
  const script=document.createElement('script');
  script.src='./js/discovery-owner.js'+suffix;
  script.onload=()=>render();
  script.onerror=()=>{discoveryOwnerModuleError=true;render();};
  tamaoAppendPublicRouteScript(script,()=>typeof discoveryOwnerPage==='function');
}
/* Page styles load on demand. */
function tamaoEnsurePublicExperienceStyles(page){
  if(!['home','order','tracking','learn','club','earn','refer','merchants','sponsors','professionals','rides','stays','mobility','advertise','merchant-join','merchant-team','contact','privacy','terms','studio'].includes(page)||
     globalThis.adminPortalRequested?.()||
     document.querySelector('link[href*="/css/public-ux.css"]'))return;
  const base=document.querySelector('script[src*="/js/bootstrap.js"]')?.src||'';
  const version=base.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'';
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href='./css/public-ux.css'+version;
  document.head.appendChild(link);
}
// Editorial upgrades are optional: retain functional fallback and explicit recovery.
const tamaoEditorialAssets=Object.freeze({
 learn:Object.freeze({css:'./css/learn-premium.css',js:'./js/learn-premium.js'}),
 earn:Object.freeze({css:'./css/earn-premium.css',js:'./js/earn-premium.js'})
});
const tamaoEditorialState={learn:{loading:false,failed:false},earn:{loading:false,failed:false}};
function tamaoEditorialAllowed(page){
 return (page==='learn'||page==='earn')&&route()===page&&
  !globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.();
}
function tamaoEditorialReady(page){
 return page==='learn'?typeof learnPremiumPage==='function':typeof earnPremiumPage==='function';
}
function tamaoEditorialRequest(page,retry=false){
 if(!tamaoEditorialAllowed(page))return;
 const state=tamaoEditorialState[page];
 if(state.loading||tamaoEditorialReady(page)||(state.failed&&!retry))return;
 state.loading=true;state.failed=false;
 const base=document.querySelector('script[src*="/js/bootstrap.js"]')?.src||'';
 const version=base.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'';
 const redraw=()=>{if(tamaoEditorialAllowed(page))render();};
 const fail=()=>{state.loading=false;state.failed=true;queueMicrotask(redraw);};
 try{
  if(!document.querySelector('link[data-tamao-'+page+'-premium]')){
   const link=document.createElement('link');
   link.rel='stylesheet';
   link.setAttribute('data-tamao-'+page+'-premium','');
   link.href=tamaoEditorialAssets[page].css+version;
   link.onerror=()=>link.remove();
   document.head.appendChild(link);
  }
  const script=document.createElement('script');
  script.src=tamaoEditorialAssets[page].js+version;
  script.onload=()=>{state.loading=false;state.failed=false;redraw();};
  script.onerror=fail;
  tamaoAppendPublicRouteScript(script,()=>tamaoEditorialReady(page));
 }catch{fail();}
}
function tamaoEditorialRecovery(page){
 if(!tamaoEditorialAllowed(page)||!tamaoEditorialState[page].failed||tamaoEditorialReady(page))return '';
 return '<div class="notice" role="status"><p>Você pode continuar usando os recursos abaixo. Não foi possível carregar a apresentação completa.</p><button class="secondary" type="button" onclick="tamaoRetryEditorialPremium(\''+page+'\')">Tentar novamente</button></div>';
}
function tamaoRetryEditorialPremium(page){
 if(!tamaoEditorialAllowed(page)||!tamaoEditorialState[page].failed)return;
 tamaoEditorialRequest(page,true);
 render();
}
function tamaoEnsureLearnPremium(page){
 if(page==='learn')tamaoEditorialRequest(page);
}
function tamaoEnsureEarnPremium(page){
 if(page==='earn')tamaoEditorialRequest(page);
}
let renderLock=false;
let tamaoLastPublicRenderRoute='';
let tamaoLastHomeMarkup=null;
function render(preserveIdenticalHome=false){
  if(renderLock)return;
  renderLock=true;
  try{
    if(globalThis.CHAMA_PORTAL_ROLE==='admin'||globalThis.adminPortalRequested?.()){
      const couponForm=typeof adminCouponCommercialBeforeRender==='function'&&
        adminCouponCommercialBeforeRender();
      const app=document.querySelector('#app');
      const disclosures=typeof adminDisclosureCapture==='function'
        ?adminDisclosureCapture(app):null;
      if(app)app.innerHTML=typeof adminPage==='function'?adminPage():
        '<main class="shell page"><div class="notice danger">Administração indisponível. Recarregue a página.</div></main>';
      if(disclosures&&typeof adminDisclosureRestore==='function')
        adminDisclosureRestore(app,disclosures);
      if(couponForm)adminCouponCommercialAfterRender(couponForm);
      return;
    }
    housekeeping();
    const r=discoveryOwnerReturnPending()?'advertise':
      mobilityReturnIntent()?'mobility':route();
    tamaoEnsurePublicExperienceStyles(r);
    tamaoEnsureLearnPremium(r);
    tamaoEnsureEarnPremium(r);
    const pages={home,learn,earn,order:orderPage,tracking,club,refer,merchants:merchantsLanding,sponsors:sponsorsLanding,professionals:typeof discoveryPage==='function'?discoveryPage:discoveryLoadingPage,rides:typeof discoveryPage==='function'?discoveryPage:discoveryLoadingPage,stays:typeof discoveryPage==='function'?discoveryPage:discoveryLoadingPage,advertise:typeof discoveryOwnerPage==='function'?discoveryOwnerPage:discoveryOwnerLoadingPage,mobility:typeof mobilityPage==='function'?mobilityPage:mobilityLoadingPage,'merchant-join':merchantJoin,...(typeof merchantPage==='function'?{merchant:merchantPage,'merchant-orders':merchantOrders,'merchant-team':merchantTeamPage,catalog,'merchant-metrics':merchantMetrics}:{}),privacy:privacyPage,terms:termsPage,contact:contactPage,admin:(typeof adminPage==='function'?adminPage:home)};
    const app=document.querySelector('#app');
    const menuOpen=r===tamaoLastPublicRenderRoute&&app?.querySelector('.tamao-account-access')?.open===true;
    if(app){
      const markup=(pages[r]||home)();
      // Only the redundant window-load pass may keep the existing Home DOM.
      // Recompute first: new prices, availability and other state must render.
      const preserve=preserveIdenticalHome===true&&r==='home'&&
        tamaoLastPublicRenderRoute==='home'&&tamaoLastHomeMarkup===markup&&
        typeof merchantUiRender!=='function'&&!!app.querySelector('#tamao-main')&&
        !app.querySelector('.tamao-preboot');
      if(!preserve){
        const restoreHome=r==='home'&&tamaoLastPublicRenderRoute==='home'&&globalThis.tamaoCaptureHome?.(app);
        if(typeof merchantUiRender==='function')merchantUiRender(app,markup);
        else app.innerHTML=markup;
        if(r==='home')globalThis.tamaoBindHome?.(app,restoreHome);
      }
      tamaoLastHomeMarkup=r==='home'?markup:null;
    }
    if(menuOpen){
      const menu=app?.querySelector('.tamao-account-access');
      if(menu)menu.open=true;
    }
    tamaoLastPublicRenderRoute=r;
    if(r==='home'&&typeof homeRestoreProductFilter==='function')homeRestoreProductFilter();
    updatePublicPageIdentity(r);
    queueMicrotask(()=>globalThis.marketingAnalyticsAfterRender?.());
    queueMicrotask(()=>globalThis.discoveryAfterRender?.());
    queueMicrotask(()=>discoveryRequestModule());
    queueMicrotask(()=>globalThis.discoveryOwnerAfterRender?.());
    queueMicrotask(()=>discoveryOwnerRequestModule());
    queueMicrotask(()=>globalThis.mobilityAfterRender?.());
    queueMicrotask(()=>mobilityRequestModule());
  }catch(e){
    tamaoLastHomeMarkup=null;
    globalThis.__lastRenderError=String(e?.stack||e?.message||e);
    console.error('Falha de renderização',e);
    const app=document.querySelector('#app');
    if(app){
      document.title='TAMÃO — tela indisponível';
      app.innerHTML=document.getElementById('tamao-render-recovery')?.innerHTML||
        '<main class="shell page"><h1>Não foi possível carregar esta tela.</h1></main>';
      document.getElementById('tamao-recovery-title')?.focus?.({preventScroll:true});
    }
  }finally{renderLock=false}
}
window.addEventListener('hashchange',()=>{
  render();
  announcePublicPageNavigation();
  if((['order','tracking'].includes(route())||route()==='club'||route()==='refer')&&globalThis.liveRequested?.()
    &&!['loading','ready'].includes(liveRuntime.status)){
    backendInit().then(()=>render()).catch(()=>{});
  }
});
window.addEventListener('storage',e=>{
  if([STORAGE,LEGACY_STORAGE].includes(e.key)){state=load();render()}
});
window.addEventListener('error',e=>console.error('Erro global',e.error||e.message));
window.addEventListener('unhandledrejection',e=>console.error('Promise rejeitada',e.reason));
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&globalThis.merchantPortalRequested?.()){
    globalThis.merchantWakeSync?.('visible')?.catch?.(()=>{});
  }
});
window.addEventListener('online',()=>{
  if(globalThis.merchantPortalRequested?.()){
    globalThis.merchantWakeSync?.('online')?.catch?.(()=>{});
  }
});


// Start the existing Partner auth once, at DOM readiness, without waiting
// for unrelated image/style downloads. Do not change the callback hash
// before the backend has captured its OAuth session.
let merchantInitialStartup=null;
function merchantStartInitialSession(){
 if(!merchantInitialStartup)merchantInitialStartup=merchantBackendInit();
 return merchantInitialStartup;
}

window.addEventListener('DOMContentLoaded',()=>{
  if(globalThis.adminPortalRequested?.()){
    const init=adminBackendInit();
    if(route()!=='admin')go('admin');
    render();
    init.then(render).catch(()=>{adminRuntime.status='unavailable';render()});
    if(globalThis.location?.search&&new URLSearchParams(globalThis.location.search).get('publicidade')==='creditos'){
      init.then(ready=>{
        if(!ready||!adminReady()||adminCurrentRole()!=='superadmin')return;
        adminAdsWorkspaceTab='campaigns';adminIndependentAdsPane='credit';
        adminSetSection('ads');
        globalThis.adminCreditAdsLoad?.();
      }).catch(()=>{});
    }
    return;
  }
  if(globalThis.merchantPortalRequested?.()){
    merchantStartInitialSession();
    return;
  }
  tamaoDirectSellerCartEntry();
  tamaoPublicEntryRoute();
  render();
});
window.addEventListener('load',async()=>{
  if(globalThis.merchantPortalRequested?.()){
    await merchantStartInitialSession();
    const invitedPartner=Boolean(globalThis.merchantPilotInviteToken?.()||globalThis.merchantProspectInviteToken?.());
    const returningToSignup=new URLSearchParams(location.search).get('signup')==='1';
    if((invitedPartner||returningToSignup)&&globalThis.merchantRuntime?.status==='no-access'){
      if(route()!=='merchant-join')go('merchant-join');
    }else if(!['merchant','merchant-orders','merchant-team','catalog','merchant-metrics','merchants','merchant-join'].includes(route())){
      go('merchant');
    }
    render();
  }else if(!globalThis.adminPortalRequested?.()){
    tamaoPublicEntryRoute();
    render(true);
    if(globalThis.liveRequested?.()&&(['order','tracking'].includes(route())||route()==='club'||route()==='refer'
      ||/(?:^#|&)access_token=/.test(String(globalThis.location?.hash||''))
      ||/"access_token"\s*:/.test(localStorage.getItem('chama-sg-customer-auth-v2')||''))){
      await backendInit();
      tamaoPublicEntryRoute();
      if(globalThis.liveReady?.()&&route()==='order'&&state.address&&hasCartItems()){
        try{await liveRefreshOffers({silent:true})}catch{}
      }
      render();
    }
  }
  if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
    try{
      const reg=await navigator.serviceWorker.register('./sw.js');
      reg.update().catch(()=>{});
    }catch(e){console.warn('Service worker indisponível',e)}
  }
  if(globalThis.merchantReady?.())globalThis.merchantPushCheckLive?.().catch(()=>{});
  setInterval(()=>{
    if(!globalThis.liveRequested?.()&&!globalThis.merchantPortalRequested?.()&&!globalThis.adminPortalRequested?.()&&housekeeping())render();
    if(globalThis.liveReady?.())livePoll().catch(()=>{});
    if(globalThis.merchantPortalRequested?.())merchantPoll().catch(()=>{});
    if(globalThis.adminPortalRequested?.())adminPoll().catch(()=>{});
  },5000);
});

if(globalThis.CHAMA_PORTAL_ROLE!=='admin')Object.assign(window,{
  go,setMode,openSponsorContact,publicLandingJump,startOrder,quickProduct,homeChooseProduct,startHomeBrowse,homeFilterProducts,homeDiscoverFocus,buyerCartFilter,customerCheckoutFocusStep,customerCartEditorToggle,customerRefreshOrders,setAddress,deliveryAddressDraftChanged,qty,checkout,setPaymentMethod,toggleCashback,
  confirmRequote,cancelBeforeDispatch,cancelPending,shareReferral,shareTamaoGrowthInvite,activateCashAccount,joinMerchant,merchantPickOwnApplicationFromUi,reset,homeRefreshQuotePrices
});
if(typeof merchantPage==='function')Object.assign(window,{
  selectMerchant,toggleOnline,merchantUpdate,merchantAction,
  merchantLoginFromUi,merchantLiveRefresh,merchantLiveSelect,merchantLiveToggleOnline,merchantWorkspaceJump,
  merchantLiveSaveP13,merchantLiveSaveProduct,merchantLiveSaveLogistics,merchantLiveAction,merchantLiveCannotFulfill,
  merchantLiveDeliver,merchantLiveAssignDelivery,merchantLiveSaveMemberProfile,
  merchantEnableAlertsFromUi,merchantDisableAlertsFromUi,merchantPushEnableFromUi,merchantPushDisableFromUi,merchantPushDiagnoseFromUi,merchantPushTestFromUi,merchantPushLastFromUi,merchantPushReportFromUi,merchantPushCorrectChromeWarningFromUi,
  merchantOpenTeam,merchantTeamReloadFromUi,merchantTeamInviteFromUi,merchantTeamRevokeMemberFromUi,merchantTeamRevokeInviteFromUi,copyMerchantTeamInstructions,
  merchantGrowthLoadFromUi,merchantGrowthShareFromUi,
  merchantClubeInterestLoadFromUi,merchantClubeInterestRegisterFromUi,merchantClubeInterestWithdrawFromUi,
  merchantClubeTermsLoadFromUi,merchantClubeTermsReplyFromUi,
  merchantLiveLogout
});
if(typeof adminPage==='function')Object.assign(window,{
  adminLoginFromUi,adminRetryBootstrapFromUi,adminRefresh,adminSignOut,adminFinanceLabPreviewFromUi,adminFinanceLabSandboxPixFromUi,adminFinanceLabCopySandboxPixFromUi,adminFinanceLabReadinessFromUi,adminFinanceLabCheckOrderFromUi,adminFinanceLabDiagnoseChargesFromUi,adminFinanceLabVerifyProviderFromUi,adminSetFinanceWorkspace,adminCheckBillingProviderHealth,adminLoadGovernanceGates,adminGovernanceChangeCityPause,adminGovernanceChangeCityCommerce,adminPushReliabilityLoadFromUi,adminApproveApplication,adminRejectApplication,adminSaveCompliance,adminSetMerchantStatus,adminFinancial,adminReverseOrder,adminGrowthBenefitPreviewFromUi,adminNetworkFeePackageRefresh,adminNetworkFeePackageToggle,adminClubeCouponPreviewFromUi,adminClubeLaunchReadinessLoadFromUi,adminClubeInterestLoadFromUi,adminClubeCampaignLoadFromUi,adminClubeCampaignReviewFromUi,adminClubeTermsLoadFromUi,adminClubeTermsSaveFromUi,adminOwnerFundingLoadFromUi,adminOwnerFundingSaveFromUi,adminOwnerEvidenceLoadFromUi,adminOwnerEvidenceSubmitFromUi,adminOwnerEvidenceReviewFromUi,adminOwnerBudgetLoadFromUi,adminOwnerBudgetAllocateFromUi,adminOwnerBudgetReleaseFromUi,
  ...(typeof adminOwnerFinanceLoadFromUi==='function'?{
    adminOwnerFinanceLoadFromUi,adminOwnerFinanceSelectFromUi,adminOwnerFinanceHistoryLoadFromUi,adminOwnerCampaignSignalsLoadFromUi,adminOwnerCampaignSignalsCopyFromUi,adminOwnerCampaignOrdersLoadFromUi,adminOwnerCampaignFeeReceiptsLoadFromUi,adminOwnerBatchLedgerLoadFromUi,adminCampaignCostsLoadFromUi,adminCampaignCostsRecordFromUi,adminCampaignCostsVoidFromUi,adminCampaignReceiptsLoadFromUi,adminCampaignReceiptUploadFromUi,adminCampaignReceiptDownloadFromUi,adminOwnerBridgeLoadFromUi,adminOwnerOrphanAuditLoadFromUi,adminOwnerBenefitsLoadFromUi,adminOwnerOrphanCleanupLoadFromUi,adminOwnerOrphanCleanupDeleteFromUi,adminOwnerWalletReconLoadFromUi,adminOwnerSourceLotsLoadFromUi,adminOwnerReferralTraceLoadFromUi,adminOwnerPayoutReadFromUi,adminOwnerPayoutRecordFromUi,adminOwnerPayoutVoidFromUi,adminOwnerPayoutProofsLoadFromUi,adminOwnerPayoutProofUploadFromUi,adminOwnerPayoutProofVerifyFromUi,adminOwnerPayoutProofViewFromUi,adminOwnerPayoutProviderLoadFromUi,adminOwnerPayoutProviderCheckFromUi,adminOwnerPayoutQueueSetFilterFromUi,adminOwnerPayoutQueuePrepareCheckFromUi,adminPayoutReviewOpenFromUi,adminPayoutReviewRecordFromUi,adminPayoutFollowupLoadFromUi,adminPayoutGlobalLoadFromUi,adminPayoutGlobalOpenMonthFromUi,adminPayoutArchivedLoadFromUi,adminOwnerRecipientProofLoadFromUi,adminOwnerMultiPspLoadFromUi
  }:{} )
});

/* Optional customer-only campaign: load after interactive content. */
window.addEventListener('load',()=>{
  if(globalThis.adminPortalRequested?.()||globalThis.merchantPortalRequested?.())return;
  const script=document.createElement('script');
  const source=document.querySelector('script[src*="/js/bootstrap.js"]')?.src||'';
  script.src='./js/welcome-bonus.js'+(source.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'');
  script.async=true;
  document.head.append(script);
},{once:true});
