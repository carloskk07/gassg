function tamaoAccountProfileReady(){
  const user=liveRuntime?.session?.user;
  const name=String(user?.user_metadata?.full_name||'').trim().replace(/\s+/g,' ');
  const phone=String(user?.user_metadata?.phone||'').replace(/\D/g,'');
  return liveReady()&&user?.is_anonymous!==true&&Boolean(user?.email)&&
    Boolean(user.email_confirmed_at)&&name.length>=5&&name.length<=100&&
    name.split(' ').length>=2&&/^[0-9]{10,11}$/.test(phone);
}
async function liveUpgradeAccount(email,profile={}){
  if(typeof globalThis.tamaoLoadCustomerRegistration!=='function')
    throw Error('Cadastro ainda não está disponível. Atualize a página.');
  await globalThis.tamaoLoadCustomerRegistration();
  return globalThis.tamaoRegisterIdentifiedAccount(email,profile);
}

Object.assign(globalThis,{tamaoAccountProfileReady,liveUpgradeAccount});
let tamaoRegistrationLoader=null;
async function tamaoLoadCustomerRegistration(){
  if(!tamaoRegistrationLoader){
    tamaoRegistrationLoader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const source=document.querySelector('script[src*="welcome-bonus.js"]')?.src||location.href;
      const v=new URL(source).searchParams.get('v')||'';
      script.src='./js/customer-registration-deferred.js'+(v?'?v='+encodeURIComponent(v):'');
      script.async=true;
      script.onload=()=>typeof globalThis.tamaoRegisterIdentifiedAccount==='function'
        ?resolve(true):reject(Error('Cadastro não inicializou.'));
      script.onerror=()=>reject(Error('Cadastro indisponível. Tente novamente.'));
      document.head.appendChild(script);
    }).catch(error=>{tamaoRegistrationLoader=null;throw error;});
  }
  await tamaoRegistrationLoader;
  return true;
}

globalThis.tamaoLoadCustomerRegistration=tamaoLoadCustomerRegistration;
/* Welcome bonus #815: server is sole authority for the promotion and wallet.
   Absence of an authoritative response is not an available promotion. */
const tamaoWelcomeBonus={status:null,lastUser:null,lastClaimTryAt:0,inflight:false,loading:false,checkedAt:null};
const tamaoCouponHome={package:null,loading:false,checkedAt:null};
function tamaoWelcomeRender(){
  const status=tamaoWelcomeBonus.status;
  const active=status?.active===true &&
    Number.isInteger(Number(status.remaining)) && Number(status.remaining)>0 &&
    Number(status.awardCents)===100;
  document.querySelectorAll('.tamao-welcome-offer').forEach(node=>{
    node.hidden=!active;
    if(active){
      const count=node.querySelector('[data-welcome-remaining]');
      if(count){
        const next=String(Math.min(100,Number(status.remaining)));
        if(count.textContent!==next)count.textContent=next;
      }
    }
  });
}
function tamaoCampaignVisible(){
  return document.visibilityState!=='hidden'&&globalThis.navigator?.onLine!==false;
}
function tamaoCampaignDue(resource){
  const age=Date.now()-resource.checkedAt;
  return resource.checkedAt===null||age<0||age>=60000;
}
async function tamaoWelcomeRefreshStatus(){
  if(tamaoWelcomeBonus.loading||!tamaoCampaignVisible())return;
  const config=typeof CHAMA_BACKEND!=='undefined'?CHAMA_BACKEND:null;
  if(!config?.url||!config?.publishableKey)return;
  tamaoWelcomeBonus.loading=true;
  try{
    const response=await fetch(config.url+'/rest/v1/rpc/welcome_bonus_status_v1_815',{
      method:'POST',cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(10000),
      headers:{'apikey':config.publishableKey,'Content-Type':'application/json'},
      body:'{}'
    });
    if(!response.ok)throw new Error('campaign_status_unavailable');
    const data=await response.json();
    tamaoWelcomeBonus.status=data;
  }catch{
    tamaoWelcomeBonus.status=null;
  }finally{
    tamaoWelcomeBonus.checkedAt=Date.now();
    tamaoWelcomeBonus.loading=false;
    tamaoWelcomeRender();
  }
}
function tamaoWelcomePendingUser(){
  const runtime=globalThis.liveRuntime;
  const session=runtime?.session;
  const user=session?.user;
  if(!runtime?.client||runtime.status!=='ready'||!session?.access_token||
     !user?.id||user.is_anonymous===true||!user.email||
     !user.email_confirmed_at||tamaoWelcomeBonus.lastUser===user.id)return null;
  return {runtime,session,user};
}
async function tamaoWelcomeClaimVerifiedUser(){
  if(tamaoWelcomeBonus.inflight||!tamaoCampaignVisible())return;
  const pending=tamaoWelcomePendingUser();
  if(!pending)return;
  const {runtime,session,user}=pending;
  if(tamaoWelcomeBonus.status?.active!==true ||
     Date.now()-tamaoWelcomeBonus.lastClaimTryAt<60000)return;
  tamaoWelcomeBonus.lastClaimTryAt=Date.now();
  tamaoWelcomeBonus.inflight=true;
  const sameAccount=()=>globalThis.liveRuntime===runtime&&
    runtime.session?.user?.id===user.id&&
    runtime.session?.access_token===session.access_token;
  try{
    const {data,error}=await runtime.client.rpc('claim_welcome_bonus_v1_815');
    if(error)throw error;
    // A request may outlive logout/account switching. Only the actual
    // authenticated recipient can receive the local profile readback.
    if(!sameAccount())return;
    if(data?.granted===true){
      tamaoWelcomeBonus.lastUser=user.id;
      if(data.alreadyGranted!==true&&
         typeof liveSyncFinancialProfile==='function'){
        await liveSyncFinancialProfile({force:true});
      }
    }
    // Failed/ineligible/paused claims must not permanently mark the user as
    // granted; later eligibility or a resumed campaign may be retried.
    if(sameAccount()){
      tamaoWelcomeBonus.checkedAt=null;
      await tamaoWelcomeRefreshStatus();
    }
  }catch{
    // Fail closed and allow retry on next page load; never credit locally.
  }finally{
    tamaoWelcomeBonus.inflight=false;
  }
}
function tamaoWelcomeBoot(){
  if(globalThis.__CHAMA_TEST__===true)return;
  const app=document.getElementById('app');
  let banner=null,near=false,timer=null;
  let lastActivity=Date.now(),paused=false,seenAccount=null;
  const idleAfter=120000;
  function stop(){
    if(timer!==null)clearInterval(timer);
    timer=null;
  }
  function activity(event){
    if(event?.isTrusted===false||!tamaoCampaignVisible())return;
    lastActivity=Date.now();
    if(paused||timer===null){
      paused=false;
      resume();
    }
  }
  function lifecycle(){
    if(!tamaoCampaignVisible()){stop();return}
    lastActivity=Date.now();
    paused=false;
    resume();
  }
  // The offer and price start hidden. Observe their permanent parent so
  // observing them never depends on a successful response.
  function check(){
    if(!tamaoCampaignVisible())return;
    const pending=tamaoWelcomePendingUser();
    const now=Date.now();
    if(now<lastActivity||pending&&pending.user.id!==seenAccount)lastActivity=now;
    seenAccount=pending?.user.id||null;
    // During cold start an off-route session can arrive without a redraw.
    // Keep the local readiness check until the runtime resolves, without I/O.
    if(!near&&!pending&&(!globalThis.liveRuntime?.status||globalThis.liveRuntime.status==='loading'))return;
    if(now-lastActivity>=idleAfter){
      if(tamaoWelcomeBonus.loading||tamaoWelcomeBonus.inflight||tamaoCouponHome.loading)return;
      paused=true;
      stop();
      // No tick will be around to retire a nearly expired response.
      tamaoWelcomeBonus.status=null;
      tamaoCouponHome.package=null;
      tamaoWelcomeBonus.checkedAt=tamaoCouponHome.checkedAt=null;
      tamaoWelcomeRender();
      tamaoCouponHomeRender();
      return;
    }
    if(near&&tamaoCampaignDue(tamaoCouponHome))tamaoCouponHomeRefresh();
    if(!near&&!pending)return;
    if(tamaoCampaignDue(tamaoWelcomeBonus)){
      if(!tamaoWelcomeBonus.inflight)tamaoWelcomeRefreshStatus();
    }else if(pending&&!tamaoWelcomeBonus.loading)tamaoWelcomeClaimVerifiedUser();
  }
  function resume(){
    if(!tamaoCampaignVisible()||paused){stop();return}
    if(timer===null)timer=setInterval(check,2500);
    if(near){
      if(tamaoCampaignDue(tamaoWelcomeBonus))tamaoWelcomeBonus.status=null;
      if(tamaoCampaignDue(tamaoCouponHome))tamaoCouponHome.package=null;
      tamaoWelcomeRender();
      tamaoCouponHomeRender();
    }
    check();
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.target===banner)near=entry.isIntersecting;
    resume();
  },{rootMargin:'480px 0px'}):null;
  function attach(){
    // A newly restored account may render a non-home route while idle.
    if(paused){
      const user=tamaoWelcomePendingUser()?.user;
      if(user&&user.id!==seenAccount)activity();
    }
    const next=app?.querySelector?.('.tamao-coupon-banner')||null;
    if(next===banner)return;
    if(banner)observer?.unobserve(banner);
    banner=next;
    near=!!banner&&!observer;
    if(banner)observer?.observe(banner);
    resume();
  }
  // Route rendering replaces the app's direct children. Text changes inside
  // a card must not reformat the entire storefront or schedule more reads.
  if(app)new MutationObserver(attach).observe(app,{childList:true});
  document.addEventListener('visibilitychange',lifecycle);
  for(const name of ['online','offline','pageshow'])globalThis.addEventListener?.(name,lifecycle);
  for(const name of ['pointerdown','keydown','wheel','touchstart','scroll','focusin'])
    document.addEventListener(name,activity,{passive:true,capture:true});
  globalThis.addEventListener?.('focus',activity);
  attach();
  resume();
}
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',tamaoWelcomeBoot,{once:true});
}else tamaoWelcomeBoot();

/* Only the audited general-purpose package is displayed, as a catalog price.
   Checkout remains controlled by the independently gated coupon-credit-pix API. */
function tamaoCouponHomeRender(){
  const p=tamaoCouponHome.package;
  const valid=p?.key==='all_products_3x5_sponsor'&&
    Number.isSafeInteger(p.priceCents)&&p.priceCents>=100&&
    Number.isSafeInteger(p.faceCents)&&p.faceCents>=100&&
    Number.isSafeInteger(p.couponCount)&&p.couponCount>=1&&p.couponCount<=15&&
    Number.isSafeInteger(p.minOrderCents)&&p.minOrderCents>=100&&
    Number.isSafeInteger(p.validDays)&&p.validDays>=1&&p.validDays<=365;
  const fmt=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  document.querySelectorAll('.tamao-coupon-price-board').forEach(node=>{
    node.hidden=!valid;
    if(!valid)return;
    const updates={
      '[data-coupon-price]':fmt.format(p.priceCents/100),
      '[data-coupon-face]':p.couponCount+' cupons de '+fmt.format(p.faceCents/100),
      '[data-coupon-minimum]':'Para pedidos a partir de '+fmt.format(p.minOrderCents/100)+' • validade de '+p.validDays+' dias após emissão',
      '[data-coupon-availability]':p.databaseReleased===true
        ?'Confira e compre seu pacote com Pix pelo Clube TAMÃO.'
        :'Use os cupons em compras elegíveis após a emissão, conforme as condições do Clube TAMÃO.'
    };
    for(const [selector,value] of Object.entries(updates)){
      const el=node.querySelector(selector);
      if(el&&el.textContent!==value)el.textContent=value;
    }
  });
}
async function tamaoCouponHomeRefresh(){
  if(tamaoCouponHome.loading||!tamaoCampaignVisible())return;
  const config=typeof CHAMA_BACKEND!=='undefined'?CHAMA_BACKEND:null;
  if(!config?.url||!config?.publishableKey)return;
  tamaoCouponHome.loading=true;
  try{
    const response=await fetch(config.url+'/rest/v1/rpc/clube_coupon_home_prices_v1_820',{
      method:'POST',cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(10000),
      headers:{apikey:config.publishableKey,'Content-Type':'application/json'},
      body:'{}'
    });
    if(!response.ok)throw new Error('public_coupon_prices_unavailable');
    const data=await response.json();
    if(data?.source!=='clube_coupon_home_prices_v1_820'||
       !Array.isArray(data.packages)||data.packages.length!==1)
      throw new Error('unverified_coupon_price_contract');
    tamaoCouponHome.package=data.packages[0];
  }catch{
    tamaoCouponHome.package=null;
  }finally{
    tamaoCouponHome.checkedAt=Date.now();
    tamaoCouponHome.loading=false;
    tamaoCouponHomeRender();
  }
}
function tamaoWelcomeShowSignup(){
  const wrapper=document.querySelector('.tamao-welcome-offer:not([hidden])');
  if(!wrapper)return;
  const form=wrapper.querySelector('.tamao-welcome-signup');
  if(!form)return;
  form.hidden=false;
  form.querySelector('input[type=email]')?.focus();
}
// Existing members request a login link; registration preserves the visitor's
// anonymous account through the existing upgrade path. Neither action is a purchase.
async function tamaoClubSendAccess(email,{returnToCheckout=false,returnToSponsor=false,returnToNetwork=false}={}){
  const value=String(email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw Error('INVALID_EMAIL');
  const runtime=globalThis.liveRuntime;
  if(!runtime?.client?.auth||
     typeof customerOriginSafe!=='function'||customerOriginSafe()!==true)
    throw Error('ACCOUNT_SERVICE_UNAVAILABLE');
  const client=runtime.client,userId=runtime.session?.user?.id;
  if(!globalThis.chamaTurnstile?.challenge)throw Error('AUTH_PROTECTION_UNAVAILABLE');
  const captchaToken=await globalThis.chamaTurnstile.challenge('customer_login');
  if(!captchaToken||customerOriginSafe()!==true||
     runtime!==globalThis.liveRuntime||client!==runtime.client||
     userId!==runtime.session?.user?.id)throw Error('ACCOUNT_CONTEXT_CHANGED');
  const redirect=new URL('/',location.origin);
  // Auth uses the URL fragment for tokens. Preserve the destination in a
  // query hint so the SDK can consume its fragment before routing.
  const product=!returnToNetwork&&!returnToSponsor&&!returnToCheckout&&globalThis.tamaoStudioPurchaseReturn?.();
  if(returnToNetwork)redirect.searchParams.set('entrada','rede');
  else if(product)redirect.searchParams.set('pacote',product);
  else if(!returnToSponsor&&!returnToCheckout&&globalThis.tamaoPublicaLoginPending?.())redirect.search='?publica=1';
  else redirect.searchParams.set('entrada',returnToSponsor?'marca':(returnToCheckout?'pedido':'clube'));
  const {error}=await client.auth.signInWithOtp({email:value,
    options:{emailRedirectTo:redirect.toString(),shouldCreateUser:false,captchaToken}});
  if(error)throw error;
  return {accessRequested:true};
}
function tamaoWelcomeRegister(event){
  event.preventDefault();
  const form=event.currentTarget;
  if(!form||form.dataset.tamaoAuthLoading==='1')return false;
  form.dataset.tamaoAuthLoading='1';
  const mode=form.dataset.tamaoAccountContext==='network'&&form.querySelector('.th-mode');
  if(mode)mode.disabled=true;
  // Native Event.currentTarget is cleared when dispatch returns. Preserve
  // the form and submitter before lazy-loading the registration script.
  const submitted={currentTarget:form,submitter:event.submitter,preventDefault:()=>{}};
  tamaoLoadCustomerRegistration().then(()=>globalThis.tamaoRegisterForm(submitted))
    .catch(()=>{
      const status=form.querySelector('[data-welcome-signup-status]');
      if(status)status.textContent='Não foi possível carregar o cadastro. Tente novamente.';
    }).finally(()=>{
      if(mode)mode.disabled=false;
      delete form.dataset.tamaoAuthLoading;
    });
  return false;
}

Object.assign(globalThis,{tamaoWelcomeShowSignup,tamaoWelcomeRegister});

function tamaoAccountGateMarkup(){
  return globalThis.__CHAMA_TEST__===true||globalThis.tamaoAccountProfileReady?.()
    ?'':(document.getElementById('tamao-checkout-identity-template')?.innerHTML||'');
}
globalThis.tamaoAccountGateMarkup=tamaoAccountGateMarkup;

// The campaign module loads after window.load. A deep link to checkout may
// have painted before this module existed; reconcile that one route exactly
// once so the mandatory identification form is never missing.
if(typeof route==='function'&&route()==='order'&&typeof render==='function')render();
