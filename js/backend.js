const CHAMA_BACKEND={
  url:'https://lgugwujpunhslavewffd.supabase.co',
  publishableKey:'sb_publishable_3FLGyrWHrUZ5vQc59Iowug_pekOZ9u_',
  orderStorageKey:'chama-live-order-id-v1'
};
const SUPABASE_BROWSER_URL='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
const SUPABASE_BROWSER_SRI='sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok';
const CHAMA_NETWORK_TIMEOUT_MS=15000;
let supabaseLoadPromise=null;

async function chamaFetch(input,init={},timeoutMs=CHAMA_NETWORK_TIMEOUT_MS){
  const controller=new AbortController();
  const externalSignal=init?.signal;
  let timeoutId=null;
  let abortListener=null;
  if(externalSignal?.aborted)controller.abort(externalSignal.reason);
  else if(externalSignal){
    abortListener=()=>controller.abort(externalSignal.reason);
    externalSignal.addEventListener('abort',abortListener,{once:true});
  }
  timeoutId=setTimeout(()=>controller.abort(new DOMException('Tempo limite de rede excedido','TimeoutError')),Math.max(1,Number(timeoutMs)||CHAMA_NETWORK_TIMEOUT_MS));
  try{
    return await fetch(input,{...init,signal:controller.signal});
  }catch(error){
    if(controller.signal.aborted&&!externalSignal?.aborted){
      const timeoutError=new Error('A conexão demorou demais. Verifique sua internet e tente novamente.');
      timeoutError.code='NETWORK_TIMEOUT';
      throw timeoutError;
    }
    throw error;
  }finally{
    clearTimeout(timeoutId);
    if(abortListener)externalSignal.removeEventListener('abort',abortListener);
  }
}

function isAmbiguousTransportError(error){
  return error?.code==='NETWORK_TIMEOUT'
    || error instanceof TypeError
    || (Number.isFinite(Number(error?.status))&&Number(error.status)>=500);
}
async function retryAmbiguousOnce(operation){
  try{return await operation()}
  catch(firstError){
    if(!isAmbiguousTransportError(firstError))throw firstError;
    await new Promise(resolve=>setTimeout(resolve,250));
    return operation();
  }
}

const MERCHANT_PILOT_INVITE_STORAGE='tamao-pilot-invite-v1';
const MERCHANT_PILOT_INVITE_TTL_MS=2*60*60*1000;
function validMerchantPilotInviteToken(value){
  return /^[A-Za-z0-9_-]{20,240}$/.test(String(value||'').trim());
}
function storedMerchantPilotInviteToken(){
  try{
    const raw=localStorage.getItem(MERCHANT_PILOT_INVITE_STORAGE);
    if(!raw)return '';
    const data=JSON.parse(raw);
    const token=String(data?.token||'').trim();
    const expiresAt=Number(data?.expiresAt||0);
    if(!validMerchantPilotInviteToken(token)||!Number.isFinite(expiresAt)||expiresAt<=Date.now()){
      localStorage.removeItem(MERCHANT_PILOT_INVITE_STORAGE);
      return '';
    }
    return token;
  }catch{
    localStorage.removeItem(MERCHANT_PILOT_INVITE_STORAGE);
    return '';
  }
}
function merchantPilotInviteFromUrl(){
  const url=new URL(location.href);
  const rawHash=url.hash.replace(/^#/,'');
  const splitAt=rawHash.indexOf('?');
  const hashRoute=splitAt>=0?rawHash.slice(0,splitAt):rawHash;
  const hashParams=new URLSearchParams(splitAt>=0?rawHash.slice(splitAt+1):'');
  const queryToken=String(url.searchParams.get('pilot')||'').trim();
  const hashToken=String(hashParams.get('pilot')||'').trim();
  const token=validMerchantPilotInviteToken(hashToken)?hashToken:(validMerchantPilotInviteToken(queryToken)?queryToken:'');
  let changed=false;

  if(url.searchParams.has('pilot')){
    url.searchParams.delete('pilot');
    changed=true;
  }
  if(hashParams.has('pilot')){
    hashParams.delete('pilot');
    url.hash=hashRoute
      ? '#'+hashRoute+(hashParams.toString()?'?'+hashParams.toString():'')
      : (hashParams.toString()?'#?'+hashParams.toString():'');
    changed=true;
  }
  if(changed){
    history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  if(token){
    try{
      localStorage.setItem(MERCHANT_PILOT_INVITE_STORAGE,JSON.stringify({
        token,
        expiresAt:Date.now()+MERCHANT_PILOT_INVITE_TTL_MS
      }));
    }catch{}
  }
  return token;
}
function merchantPilotInviteToken(){
  return merchantPilotInviteFromUrl()||storedMerchantPilotInviteToken();
}
function clearMerchantPilotInviteToken(){
  try{localStorage.removeItem(MERCHANT_PILOT_INVITE_STORAGE)}catch{}
  const url=new URL(location.href);
  const rawHash=url.hash.replace(/^#/,'');
  const splitAt=rawHash.indexOf('?');
  const hashRoute=splitAt>=0?rawHash.slice(0,splitAt):rawHash;
  const hashParams=new URLSearchParams(splitAt>=0?rawHash.slice(splitAt+1):'');
  let changed=false;
  if(url.searchParams.has('pilot')){url.searchParams.delete('pilot');changed=true}
  if(hashParams.has('pilot')){
    hashParams.delete('pilot');
    url.hash=hashRoute
      ? '#'+hashRoute+(hashParams.toString()?'?'+hashParams.toString():'')
      : (hashParams.toString()?'#?'+hashParams.toString():'');
    changed=true;
  }
  if(changed)history.replaceState(null,'',url.pathname+url.search+url.hash);
}


const MERCHANT_PROSPECT_INVITE_STORAGE='tamao-prospect-invite-v1';
const MERCHANT_PROSPECT_INVITE_TTL_MS=2*60*60*1000;
function validMerchantProspectInviteToken(value){
  return /^[A-Za-z0-9_-]{32,128}$/.test(String(value||'').trim());
}
function storedMerchantProspectInviteToken(){
  try{
    const value=JSON.parse(localStorage.getItem(MERCHANT_PROSPECT_INVITE_STORAGE)||'null');
    const token=String(value?.token||'');
    if(validMerchantProspectInviteToken(token)&&Number(value?.expiresAt)>Date.now())return token;
  }catch{}
  try{localStorage.removeItem(MERCHANT_PROSPECT_INVITE_STORAGE)}catch{}
  return '';
}
function merchantProspectInviteDetails(){
  try{
    const saved=JSON.parse(localStorage.getItem(MERCHANT_PROSPECT_INVITE_STORAGE)||'null');
    if(!validMerchantProspectInviteToken(saved?.token)||Number(saved?.expiresAt)<=Date.now())return null;
    const cnpj=String(saved.cnpj||'');
    const companyName=String(saved.companyName||'').slice(0,90);
    return {cnpj:/^[0-9]{14}$/.test(cnpj)?cnpj:'',companyName};
  }catch{return null}
}
function merchantProspectInviteFromUrl(){
  const url=new URL(location.href);
  const raw=url.hash.replace(/^#/,'');
  const split=raw.indexOf('?');
  const route=split>=0?raw.slice(0,split):raw;
  const hashParams=new URLSearchParams(split>=0?raw.slice(split+1):'');
  const fromHash=String(hashParams.get('prospect')||'');
  const fromQuery=String(url.searchParams.get('prospect')||'');
  const token=validMerchantProspectInviteToken(fromHash)?fromHash:
    validMerchantProspectInviteToken(fromQuery)?fromQuery:'';
  const cnpj=String(hashParams.get('cnpj')||'');
  const companyName=String(hashParams.get('empresa')||'').trim().slice(0,90);
  let changed=false;
  if(url.searchParams.has('prospect')){url.searchParams.delete('prospect');changed=true}
  if(hashParams.has('prospect')){
    hashParams.delete('prospect');
    url.hash='#'+route+(hashParams.toString()?'?'+hashParams.toString():'');
    changed=true;
  }
  if(hashParams.has('cnpj')||hashParams.has('empresa')){
    hashParams.delete('cnpj');hashParams.delete('empresa');
    url.hash='#'+route+(hashParams.toString()?'?'+hashParams.toString():'');
    changed=true;
  }
  if(changed)history.replaceState(null,'',url.pathname+url.search+url.hash);
  if(token)try{
    localStorage.setItem(MERCHANT_PROSPECT_INVITE_STORAGE,JSON.stringify({
      token,cnpj:/^[0-9]{14}$/.test(cnpj)?cnpj:'',companyName,
      expiresAt:Date.now()+MERCHANT_PROSPECT_INVITE_TTL_MS
    }));
  }catch{}
  return token;
}
function merchantProspectInviteToken(){
  return merchantProspectInviteFromUrl()||storedMerchantProspectInviteToken();
}
function clearMerchantProspectInviteToken(){
  try{localStorage.removeItem(MERCHANT_PROSPECT_INVITE_STORAGE)}catch{}
}

const customerPortalParams=new URLSearchParams(location.search);
const configuredPortalRole=String(globalThis.CHAMA_PORTAL_ROLE||'').trim().toLowerCase();
if(configuredPortalRole==='merchant'||customerPortalParams.get('merchant')==='1'||customerPortalParams.has('pilot')||location.hash.includes('pilot=')||customerPortalParams.has('prospect')||location.hash.includes('prospect=')){
  merchantPilotInviteFromUrl();
  merchantProspectInviteFromUrl();
}
const liveRuntime={
  requested:globalThis.__CHAMA_TEST__===true
    ? false
    : configuredPortalRole
      ? configuredPortalRole==='customer'
      : customerPortalParams.get('merchant')!=='1'&&customerPortalParams.get('admin')!=='1',
  status:'disabled',
  client:null,
  session:null,
  offers:[],
  sponsoredSlot:null,
  order:null,
  orderId:null,
  loadingOffers:false,
  activeOfferFingerprint:null,
  lastOfferFingerprint:null,
  lastOfferCheckedAt:0,
  actionPending:false,
  customerDecisionToken:null,
  error:null,
  deliveryCompatibilityBlocked:false,
  commerceLaunchBlocked:false,
  marketMode:null,
  eligibleMerchantCount:0,
  displayedOfferCount:0,
  marketStatus:null,
  cityPriceSnapshot:null,
  cityPriceProblem:null,
  lastCityPriceBoardAt:0,
  lastOrderTemplate:null,
  reorderPrediction:null,
  comparisonSavingsCents:0,
  cashbackEarnedCents:0,
  referredCount:0,
  qualifiedReferralCount:0,
  scheduledDeliveryUnavailable:false,
  paymentMethodUnavailable:false,
  postalValidated:false,
  lastCityCheck:null,
  lastMarketStatusAt:0,
  lastFinancialSyncAt:0,
  lastFinancialSyncAttemptAt:0,
  customerSummaryState:'unverified',
  ordersRefreshing:false,
  lastSyncAt:null,
  // Tracking proof requires a successful get-order.
  orderCheckedAt:null,
  orderCheckedId:null,
  terminalSupportAttemptAt:0,
  terminalPaymentAttemptAt:0,
  offerRequestSeq:0,
  orderRequestSeq:0,
  financialSyncSeq:0,
  marketStatusSeq:0,
  pollPending:false
};

function customerOriginSafe(){
  if(['localhost','127.0.0.1'].includes(location.hostname))return true;
  const configured=String(globalThis.CHAMA_CUSTOMER_ORIGIN||'').trim();
  return configured.length>0&&location.origin===configured;
}
function liveRequested(){return liveRuntime.requested}
function liveReady(){return liveRuntime.requested&&liveRuntime.status==='ready'}

// Account isolation.
function liveForgetAccount(){
  globalThis.customerSupportReplayReset?.();
  // Revoke all older checkout leases, even when Auth is already loading.
  liveRuntime.authGeneration=(liveRuntime.authGeneration||0)+1;
  liveRuntime.cityPriceProblem=null;
  liveRuntime.customerDecisionToken=null;
  liveRuntime.customerFeedbackToken=null;
  liveRuntime.customerDirectPaymentToken=null;
  liveRuntime.actionPending=false;
  if(liveRuntime.status==='loading')return;
  liveRuntime.status='loading';
  liveRuntime.session=null;
  liveRuntime.orderRequestSeq++;
  liveRuntime.financialSyncSeq++;
  liveRuntime.offerRequestSeq++;
  liveRuntime.marketStatusSeq++;
  liveRuntime.order=null;liveRuntime.orderId=null;
  liveRuntime.customerSummaryState='unverified';
  liveRuntime.lastFinancialSyncAt=liveRuntime.lastFinancialSyncAttemptAt=0;
  liveRuntime.orderCheckedAt=liveRuntime.orderCheckedId=null;
  liveRuntime.terminalSupportAttemptAt=liveRuntime.terminalPaymentAttemptAt=0;
  liveRuntime.offers=[];liveRuntime.lastCityCheck=null;
  liveRuntime.lastOrderTemplate=null;liveRuntime.reorderPrediction=null;
  liveRuntime.referredCount=liveRuntime.qualifiedReferralCount=0;
  liveRuntime.networkPackage=null;
  liveRuntime.moduleBenefits=null;
  liveRuntime.networkDirect=null;
  liveRuntime.networkCelebra=null;
  liveRuntime.comparisonSavingsCents=liveRuntime.cashbackEarnedCents=0;
  state.user=freshSeed().user;
  state.address='';state.postalCode='';state.addressNumber='';
  for(const key of ['customerPhoneDigits','addressComplement','deliveryReference','deliveryNotes'])
    state.checkout[key]='';
  state.checkout.useCashback=false;state.checkout.useWelcomeBonus=false;state.checkout.cashTenderCents=null;
  localStorage.removeItem(CHAMA_BACKEND.orderStorageKey);
  save();
  location.reload();
}
function liveBanner(){
  if(!liveRuntime.requested)return 'demo';
  if(liveRuntime.status==='ready')return 'live';
  if(liveRuntime.status==='loading')return 'connecting';
  return 'blocked';
}

function buildPortalHref(configuredOrigin,portal,current=location){
  const currentOrigin=String(current?.origin||'').trim();
  const currentHostname=String(current?.hostname||'').trim().toLowerCase();
  const configured=String(configuredOrigin||'').trim();
  const local=['localhost','127.0.0.1'].includes(currentHostname);
  const targetOrigin=local?currentOrigin:configured;
  if(!targetOrigin)return null;

  let originUrl;
  try{originUrl=new URL(targetOrigin)}catch{return null}
  if(!local&&originUrl.origin!==targetOrigin)return null;

  const pathname=local?(String(current?.pathname||'/')||'/'):'/';
  const url=new URL(pathname,originUrl.origin);
  url.search='';
  if(portal==='merchant'){
    url.searchParams.set('merchant','1');
    url.hash='merchant';
  }else if(portal==='admin'){
    url.searchParams.set('admin','1');
    url.hash='admin';
  }else if(portal==='customer'){
    url.hash='home';
  }else{
    return null;
  }
  return url.toString();
}

function captureSupabaseImplicitSessionFromUrl(){
  const raw=String(location.hash||'').replace(/^#/,'');
  if(!raw||!raw.includes('access_token='))return null;
  const params=new URLSearchParams(raw);
  const accessToken=String(params.get('access_token')||'').trim();
  const refreshToken=String(params.get('refresh_token')||'').trim();
  const tokenType=String(params.get('token_type')||'').trim();
  const expiresIn=Number(params.get('expires_in')||0);
  if(!accessToken||!refreshToken)return null;
  return {
    access_token:accessToken,
    refresh_token:refreshToken,
    token_type:tokenType||'bearer',
    expires_in:Number.isFinite(expiresIn)&&expiresIn>0?expiresIn:null
  };
}

function clearSupabaseAuthFragment(routeName=''){
  const url=new URL(location.href);
  const raw=String(url.hash||'').replace(/^#/,'');
  if(!raw.includes('access_token=')&&!raw.includes('refresh_token=')&&!raw.includes('error='))return false;
  url.hash=routeName?'#'+routeName:'';
  history.replaceState(null,'',url.pathname+url.search+url.hash);
  return true;
}

function loadSupabaseBrowser(){
  if(globalThis.supabase?.createClient)return Promise.resolve(globalThis.supabase);
  if(supabaseLoadPromise)return supabaseLoadPromise;

  supabaseLoadPromise=new Promise((resolve,reject)=>{
    document.querySelectorAll('script[data-chama-supabase]').forEach(node=>node.remove());
    const script=document.createElement('script');
    let settled=false;
    const timer=setTimeout(()=>finish(false,new Error('Tempo limite ao carregar Supabase JS')),12000);

    function finish(ok,value){
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      script.onload=null;
      script.onerror=null;
      if(!ok){
        script.remove();
        supabaseLoadPromise=null;
        reject(value);
        return;
      }
      resolve(value);
    }

    script.src=SUPABASE_BROWSER_URL;
    script.integrity=SUPABASE_BROWSER_SRI;
    script.async=true;
    script.dataset.chamaSupabase='1';
    script.crossOrigin='anonymous';
    script.onload=()=>globalThis.supabase?.createClient
      ?finish(true,globalThis.supabase)
      :finish(false,new Error('Supabase JS não inicializou'));
    script.onerror=()=>finish(false,new Error('Falha ao carregar Supabase JS'));
    document.head.appendChild(script);
  });
  return supabaseLoadPromise;
}

async function backendInit(){
  if(!liveRuntime.requested){
    liveRuntime.status='disabled';
    return false;
  }
  if(!customerOriginSafe()){
    liveRuntime.status='unsafe-origin';
    liveRuntime.error='A compra online exige o endereço oficial e seguro do TAMÃO.';
    return false;
  }
  if(liveRuntime.status==='ready'||liveRuntime.status==='guest')return true;
  liveRuntime.status='loading';
  liveRuntime.error=null;
  try{
    const lib=await loadSupabaseBrowser();
    const client=lib.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
      auth:{
        persistSession:true,
        autoRefreshToken:true,
        detectSessionInUrl:true,
        storage:localStorage,
        storageKey:'chama-sg-customer-auth-v2'
      },
      global:{fetch:chamaFetch}
    });
    liveRuntime.client=client;

    let {data:{session},error}=await client.auth.getSession();
    if(error)throw error;

    // Browsing never creates an Auth account. Previous anonymous accounts
    // can still be upgraded without losing their first-touch referral code.
    if(!session?.access_token||session.user?.is_anonymous===true){
      liveRuntime.session=session||null;
      liveRuntime.status='guest';
      client.auth.onAuthStateChange((event,next)=>{
        if(['SIGNED_IN','USER_UPDATED'].includes(event)&&
          next?.user?.is_anonymous===false&&next.user.email_confirmed_at){
          try{globalThis.tamaoStudioBeforeAuthReload?.()}finally{location.reload()}
        }
      });
      render();
      return true;
    }
    liveRuntime.session=session;
    liveRuntime.status='ready';
    client.auth.onAuthStateChange((_event,next)=>{
      if(liveRuntime.status==='ready'&&liveRuntime.session?.user?.id&&
         liveRuntime.session.user.id!==next?.user?.id)liveForgetAccount();
    });
    liveRuntime.orderId=localStorage.getItem(CHAMA_BACKEND.orderStorageKey)||null;

    await liveSyncFinancialProfile();
    try{await liveSyncMarketStatus({force:true})}
    catch(e){console.warn('Estado do mercado real indisponível',e)}
    liveRefreshCityPriceBoard({force:true})
      .then(data=>{if(data&&route()==='home')render()})
      .catch(e=>console.warn('Vitrine regional aguardando preços verificados',e));

    if(liveRuntime.orderId){
      try{await liveGetOrder(liveRuntime.orderId,{silent:true})}
      catch(e){
        console.warn('Pedido live anterior não pôde ser restaurado',e);
        liveRuntime.order=null;
        liveRuntime.orderCheckedAt=liveRuntime.orderCheckedId=null;
        if([401,403,404].includes(e?.status)){
          localStorage.removeItem(CHAMA_BACKEND.orderStorageKey);
          liveRuntime.orderId=null;
        }else liveRuntime.error='Não foi possível atualizar seu pedido. Tente novamente.';
      }
    }
    return true;
  }catch(error){
    console.warn('Modo live indisponível',error);
    liveRuntime.status='unavailable';
    liveRuntime.error=String(error?.message||error||'Backend indisponível');
    return false;
  }
}

async function liveAccessToken(){
  if(!liveRuntime.client)throw new Error('Cliente Supabase indisponível');
  const userId=liveRuntime.session?.user?.id;
  const {data:{session},error}=await liveRuntime.client.auth.getSession();
  if(userId&&(!session?.user?.id||session.user.id!==userId||
    liveRuntime.status!=='ready')){
    liveForgetAccount();
    throw new Error('Conta alterada. Atualize para continuar.');
  }
  if(error||!session?.access_token)throw error||new Error('Sessão expirada');
  liveRuntime.session=session;
  return session.access_token;
}

async function liveInvoke(name,body={},options={}){
  if(!liveReady())throw new Error('Modo live não está pronto');
  const token=await liveAccessToken();
  // Callers with account-bound drafts may revoke an in-flight session lookup.
  // Recheck immediately before sending so another account cannot submit it.
  if(typeof options.sessionGuard==='function'&&options.sessionGuard()!==true)
    throw new Error('A conta mudou. Retome a operação na conta atual.');
  const headers={
    'Content-Type':'application/json',
    'apikey':CHAMA_BACKEND.publishableKey,
    'Authorization':'Bearer '+token
  };
  if(options.idempotencyKey)headers['Idempotency-Key']=options.idempotencyKey;

  const response=await chamaFetch(CHAMA_BACKEND.url+'/functions/v1/'+encodeURIComponent(name),{
    method:'POST',
    headers,
    body:JSON.stringify(body),
    cache:'no-store'
  });
  let data=null;
  try{data=await response.json()}catch{}
  if(!response.ok){
    const err=new Error(data?.message||data?.error||('HTTP '+response.status));
    err.code=data?.error||'HTTP_'+response.status;
    err.status=response.status;
    err.data=data;
    throw err;
  }
  return data;
}

function prelaunchAttribution(){
  const p=new URLSearchParams(location.search);
  const safe=(key,max)=>String(p.get(key)||'').trim().slice(0,max)||null;
  return {
    source:safe('utm_source',80),
    medium:safe('utm_medium',80),
    campaign:safe('utm_campaign',120),
    content:safe('utm_content',120),
    term:safe('utm_term',120),
    referrer:String(document.referrer||'').slice(0,500)||null,
    landingPath:String(location.pathname+location.search+location.hash).slice(0,240),
    referralCode:typeof growthAttributionCode==='function'?growthAttributionCode()||null:null
  };
}

async function prelaunchLeadSubmit(payload){
  const body={...payload,...prelaunchAttribution()};
  const idempotencyKey=liveIdempotency('prelaunch-lead');
  return retryAmbiguousOnce(async()=>{
    const response=await chamaFetch(CHAMA_BACKEND.url+'/functions/v1/capture-prelaunch-lead',{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':CHAMA_BACKEND.publishableKey,'Idempotency-Key':idempotencyKey},
      body:JSON.stringify(body),
      cache:'no-store'
    });
    let data=null;
    try{data=await response.json()}catch{}
    if(!response.ok){
      const error=new Error(data?.message||data?.error||('HTTP '+response.status));
      error.code=data?.error||'HTTP_'+response.status;
      error.status=response.status;
      throw error;
    }
    if(payload.leadType==='customer'&&(data?.ok!==true||data?.accepted!==true||data?.leadType!==payload.leadType))
      throw new Error('Não foi possível confirmar o pedido de aviso. Tente novamente.');
    if(payload.leadType==='merchant'&&(data?.ok!==true||data?.accepted!==true||data?.leadType!=='merchant'))
      throw new Error('Não foi possível confirmar o contato sobre anúncios. Tente novamente.');
    return data;
  });
}

let pendingPublicRequest=null;
async function publicRequestSubmit(payload,scope=null){
 if(scope&&(scope.current?.()!==true||!/^studio-[a-f0-9]{64}$/.test(scope.key)||payload?.requestKind!=='support'))throw Error('INVALID_SCOPE');
 const body=JSON.stringify({...payload,attribution:scope?{source:'studio',landingPath:'/?tamao_help=cliente&modulo=studio#contact'}:prelaunchAttribution()});
 const key=scope?scope.key:pendingPublicRequest?.body===body?pendingPublicRequest.key:liveIdempotency('public-request');
 if(!scope)pendingPublicRequest={body,key};
 const data=await retryAmbiguousOnce(async()=>{
  if(scope&&scope.current()!==true)throw Error('ACCOUNT_CHANGED');
  const res=await chamaFetch(CHAMA_BACKEND.url+'/functions/v1/submit-public-request',{
   method:'POST',headers:{'Content-Type':'application/json',apikey:CHAMA_BACKEND.publishableKey,'Idempotency-Key':key},body,cache:'no-store'});
  const json=await res.json().catch(()=>null);
  if(!res.ok)throw Object.assign(new Error(json?.message||json?.error||'HTTP '+res.status),
   {code:json?.error||'HTTP_'+res.status,status:res.status});
  return json;
 });
 if(!scope&&pendingPublicRequest?.key===key)pendingPublicRequest=null;
 return data;
}

function liveCartItems(){
  return Object.entries(state.cart)
    .filter(([,quantity])=>Number(quantity)>0)
    .map(([productCode,quantity])=>({productCode,quantity:Number(quantity)}));
}

function liveOfferView(raw){
  const roleMap={available:'Disponível agora',recommended:'Recomendado',cheapest:'Mais barato',fastest:'Mais rápido',alternative:'Alternativa'};
  return {
    id:raw.quoteId,
    quoteId:raw.quoteId,
    roles:[roleMap[raw.label]||'Opção'],
    total:Number(raw.totalCents||0)/100,
    welcomeBenefitEligible:raw.welcomeBenefitEligible===true&&raw.welcomeDiscountCents===100,
    welcomeDiscountCents:raw.welcomeBenefitEligible===true&&raw.welcomeDiscountCents===100?100:0,
    normalCashbackAvailableCents:Number.isSafeInteger(raw.normalCashbackAvailableCents)&&raw.normalCashbackAvailableCents>=0
      ?raw.normalCashbackAvailableCents:null,
    deliveryFee:raw.deliveryFeeCents==null
      ||!Number.isSafeInteger(Number(raw.deliveryFeeCents))
      ||Number(raw.deliveryFeeCents)<0
      ||Number(raw.deliveryFeeCents)>Number(raw.totalCents)
        ?null:Number(raw.deliveryFeeCents)/100,
    eta:Number(raw.etaMinMinutes||0),
    etaMax:Number(raw.etaMaxMinutes||raw.etaMinMinutes||0),
    trust:Number(raw.trustScore||0),
    completedOrders:Math.max(0,Number(raw.completedOrders||0)),
    completionRate:raw.completionRate==null?null:Number(raw.completionRate),
    onTimeRate:raw.onTimeRate==null?null:Number(raw.onTimeRate),
    avgAcceptSeconds:raw.avgAcceptSeconds==null?null:Number(raw.avgAcceptSeconds),
    feedbackCount:Math.max(0,Number(raw.feedbackCount||0)),
    positiveFeedbackRate:raw.positiveFeedbackRate==null?null:Number(raw.positiveFeedbackRate),
    comparisonSavings:Math.max(0,Number(raw.comparisonSavingsCents||0))/100,
    demandLevel:String(raw.demandLevel||'normal'),
    deliveryWindowStart:raw.deliveryWindowStart??null,
    deliveryWindowEnd:raw.deliveryWindowEnd??null,
    expiresAt:raw.expiresAt,
    live:true
  };
}

let liveOfferTimer=null;
const AUTO_OFFER_MIN_INTERVAL_MS=20000;
function liveAddressDraftReady(){
  return /^[0-9]{8}$/.test(String(state.postalCode||''))
    && /^[0-9]{1,6}[A-Za-z]?$/.test(String(state.addressNumber||''))
    && hasCartItems();
}
// V1.1072 — intentional direct-storefront selection. No cookie or persistent
// buyer preference: only an explicit seller URL changes the current quote scope.
const TAMAO_DIRECT_SELLER_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function tamaoDirectSellerId(){
 try{
  const raw=String(new URLSearchParams(location.search).get('seller')||'').trim().toLowerCase();
  return !raw?'':TAMAO_DIRECT_SELLER_UUID.test(raw)?raw:'invalid';
 }catch{return ''}
}
function tamaoDirectSellerAllOptions(){
 if(!TAMAO_DIRECT_SELLER_UUID.test(tamaoDirectSellerId()))return false;
 const url=new URL(location.href);
 url.searchParams.delete('seller');url.searchParams.delete('item');
 history.replaceState(history.state,'',url.pathname+url.search+url.hash);
 liveInvalidateOfferAddressDraft();
 render();return true;
}

function liveOfferRequestFingerprint(){
  if(!liveAddressDraftReady())return null;
  return JSON.stringify({
    postalCode:state.postalCode,
    addressNumber:String(state.addressNumber||'').trim().toUpperCase(),
    items:liveCartItems(),
    directMerchantId:tamaoDirectSellerId(),
    paymentMethod:state.checkout.paymentMethod,
    deliveryWindowStart:state.checkout.deliveryMode==='scheduled'
      ?state.checkout.deliveryWindowStart:null,
    deliveryWindowEnd:state.checkout.deliveryMode==='scheduled'
      ?state.checkout.deliveryWindowEnd:null
  });
}
function liveInvalidateOfferAddressDraft(){
  clearTimeout(liveOfferTimer);
  liveOfferTimer=null;
  ++liveRuntime.offerRequestSeq;
  liveRuntime.offers=[];
  liveRuntime.sponsoredSlot=null;
  liveRuntime.loadingOffers=false;
  liveRuntime.activeOfferFingerprint=null;
  liveRuntime.lastOfferFingerprint=null;
  liveRuntime.lastOfferCheckedAt=0;
  liveRuntime.postalValidated=false;
  liveRuntime.lastCityCheck=null;
  liveRuntime.lastSyncAt=null;
  liveRuntime.error=null;
}
function liveRenderAfterAutomaticOffers(fingerprint){
  if(route()!=='order'||liveOfferRequestFingerprint()!==fingerprint)return;
  const focused=document.activeElement;
  const focusId=['postal-code','address-number'].includes(focused?.id)?focused.id:null;
  const caret=focusId&&Number.isInteger(focused.selectionStart)?focused.selectionStart:null;
  render();
  if(!focusId||route()!=='order')return;
  const replacement=document.getElementById(focusId);
  if(!replacement)return;
  replacement.focus({preventScroll:true});
  if(caret!==null&&typeof replacement.setSelectionRange==='function'){
    try{replacement.setSelectionRange(caret,caret)}catch{}
  }
}
function liveScheduleOfferRefresh(delay=350){
  clearTimeout(liveOfferTimer);
  liveOfferTimer=null;
  if(!liveReady()||!liveAddressDraftReady())return;
  const scheduledFingerprint=liveOfferRequestFingerprint();
  liveOfferTimer=setTimeout(()=>{
    liveOfferTimer=null;
    if(!liveReady()||!liveAddressDraftReady()||route()!=='order')return;
    if(liveOfferRequestFingerprint()!==scheduledFingerprint)return;
    if(liveRuntime.loadingOffers
      &&liveRuntime.activeOfferFingerprint===scheduledFingerprint)return;
    if(liveRuntime.lastOfferFingerprint===scheduledFingerprint
      &&Date.now()-liveRuntime.lastOfferCheckedAt<AUTO_OFFER_MIN_INTERVAL_MS)return;
    const status=document.querySelector('#address-auto-status span:last-child');
    if(status)status.textContent='Consultando opções para seu CEP e número…';
    liveRefreshOffers({silent:true})
      .catch(()=>{})
      .finally(()=>liveRenderAfterAutomaticOffers(scheduledFingerprint));
  },Math.max(150,Number(delay)||350));
}

async function liveRefreshOffers({silent=false}={}){
  clearTimeout(liveOfferTimer);
  liveOfferTimer=null;
  const fingerprint=liveOfferRequestFingerprint();
  if(fingerprint&&liveRuntime.loadingOffers&&liveRuntime.activeOfferFingerprint===fingerprint){
    return liveRuntime.offers;
  }
  const seq=++liveRuntime.offerRequestSeq;
  if(tamaoDirectSellerId()==='invalid'){
    liveRuntime.offers=[];
    liveRuntime.error='O link desta revenda está inválido. Volte à página da empresa ou consulte todas as ofertas.';
    liveRuntime.loadingOffers=false;
    if(!silent)render();
    return [];
  }
  if(!liveReady()||!liveAddressDraftReady()){
    liveRuntime.offers=[];
  liveRuntime.sponsoredSlot=null;
    liveRuntime.deliveryCompatibilityBlocked=false;
    liveRuntime.commerceLaunchBlocked=false;
    liveRuntime.marketMode=null;
    liveRuntime.eligibleMerchantCount=0;
    liveRuntime.displayedOfferCount=0;
    liveRuntime.scheduledDeliveryUnavailable=false;
    liveRuntime.paymentMethodUnavailable=false;
    liveRuntime.postalValidated=false;
    liveRuntime.loadingOffers=false;
    liveRuntime.activeOfferFingerprint=null;
    if(!silent)render();
    return [];
  }
  const postalCodeSnapshot=String(state.postalCode||'');
  if(liveRuntime.lastCityCheck?.postalCode!==postalCodeSnapshot)liveRuntime.lastCityCheck=null;
  const addressNumberSnapshot=String(state.addressNumber||'').trim().toUpperCase();
  const itemsSnapshot=liveCartItems();
  const scheduleSnapshot=state.checkout.deliveryMode==='scheduled'
    ? {
        start:state.checkout.deliveryWindowStart,
        end:state.checkout.deliveryWindowEnd
      }
    : {start:null,end:null};
  const paymentMethodSnapshot=state.checkout.paymentMethod;
  liveRuntime.offers=[];
  liveRuntime.sponsoredSlot=null;
  liveRuntime.deliveryCompatibilityBlocked=false;
  liveRuntime.commerceLaunchBlocked=false;
  liveRuntime.marketMode=null;
  liveRuntime.eligibleMerchantCount=0;
  liveRuntime.displayedOfferCount=0;
  liveRuntime.scheduledDeliveryUnavailable=false;
  liveRuntime.paymentMethodUnavailable=false;
  liveRuntime.postalValidated=false;
  liveRuntime.loadingOffers=true;
  liveRuntime.activeOfferFingerprint=fingerprint;
  liveRuntime.error=null;
  if(!silent)render();
  try{
    const data=await liveInvoke('get-offers',{
      ...(TAMAO_DIRECT_SELLER_UUID.test(tamaoDirectSellerId())?{directMerchantId:tamaoDirectSellerId()}:{}),
      postalCode:postalCodeSnapshot,
      addressNumber:addressNumberSnapshot,
      items:itemsSnapshot,
      priority:'recommended',
      deliveryWindowStart:scheduleSnapshot.start,
      deliveryWindowEnd:scheduleSnapshot.end,
      paymentMethod:paymentMethodSnapshot
    });
    if(seq!==liveRuntime.offerRequestSeq)return liveRuntime.offers;
    if(String(state.postalCode||'')!==postalCodeSnapshot||String(state.addressNumber||'').trim().toUpperCase()!==addressNumberSnapshot||JSON.stringify(liveCartItems())!==JSON.stringify(itemsSnapshot)){
      return liveRuntime.offers;
    }
    const currentSchedule=state.checkout.deliveryMode==='scheduled'
      ? {start:state.checkout.deliveryWindowStart,end:state.checkout.deliveryWindowEnd}
      : {start:null,end:null};
    if(JSON.stringify(currentSchedule)!==JSON.stringify(scheduleSnapshot)
       || state.checkout.paymentMethod!==paymentMethodSnapshot){
      return liveRuntime.offers;
    }
    liveRuntime.deliveryCompatibilityBlocked=data?.deliveryCompatibilityBlocked===true;
    liveRuntime.commerceLaunchBlocked=data?.commerceLaunchBlocked===true;
    liveRuntime.postalValidated=data?.postalValidated===true;
    if(liveRuntime.postalValidated&&data?.canonicalAddress){
      state.address=String(data.canonicalAddress).slice(0,240);
      state.postalCode=String(data.postalCode||postalCodeSnapshot).replace(/\D/g,'').slice(0,8);
      state.addressNumber=String(data.addressNumber||addressNumberSnapshot).trim().toUpperCase().slice(0,7);
      save();
    }
    liveRuntime.scheduledDeliveryUnavailable=data?.scheduledDeliveryUnavailable===true;
    liveRuntime.paymentMethodUnavailable=data?.paymentMethodUnavailable===true;
    liveRuntime.marketMode=String(data?.marketMode||'')||null;
    liveRuntime.eligibleMerchantCount=Math.max(0,Number(data?.eligibleMerchantCount||0));
    liveRuntime.displayedOfferCount=Math.max(0,Number(data?.displayedOfferCount||0));
    liveRuntime.offers=(data?.offers||[])
      .map(liveOfferView)
      .filter(o=>Number.isFinite(Date.parse(o.expiresAt))&&Date.parse(o.expiresAt)>Date.now());
    const paid=data?.sponsoredSlot;
    if(liveRuntime.offers.length>0&&paid&&paid.label==='Patrocinado'
       &&paid.nonBillable===true&&typeof paid.title==='string'
       &&paid.title.length>=12&&paid.title.length<=80
       &&typeof paid.description==='string'&&paid.description.length<=240
       &&typeof paid.advertiser==='string'&&paid.advertiser.length<=120
       &&typeof paid.city==='string'&&typeof paid.state==='string'
       &&paid.city===String(data.serviceCity||'').trim()
       &&paid.state===String(data.serviceState||'').trim().toUpperCase()){
      liveRuntime.sponsoredSlot={
        label:'Patrocinado',title:paid.title,description:paid.description,
        advertiser:paid.advertiser,city:paid.city,state:paid.state,nonBillable:true
      };
    }
    const confirmedCity=String(data?.serviceCity||'').trim();
    const confirmedState=String(data?.serviceState||'').trim().toUpperCase();
    if(liveRuntime.postalValidated
      &&confirmedCity.length>=2&&confirmedCity.length<=120
      &&/^[A-Z]{2}$/.test(confirmedState)){
      liveRuntime.lastCityCheck={
        postalCode:postalCodeSnapshot,city:confirmedCity,state:confirmedState,
        checkedAt:Date.now(),offerCount:liveRuntime.offers.length,
        regionAvailable:data?.regionAvailable===true
      };
      if(typeof rememberMarketRegion==='function'){
        rememberMarketRegion({city:confirmedCity,state:confirmedState},postalCodeSnapshot);
      }
    }else{
      liveRuntime.lastCityCheck=null;
    }
    liveRuntime.lastSyncAt=new Date().toISOString();
    liveRuntime.lastOfferFingerprint=fingerprint;
    liveRuntime.lastOfferCheckedAt=Date.now();
    return liveRuntime.offers;
  }catch(error){
    if(seq===liveRuntime.offerRequestSeq){
      liveRuntime.offers=[];
  liveRuntime.sponsoredSlot=null;
      liveRuntime.deliveryCompatibilityBlocked=false;
      liveRuntime.marketMode=null;
      liveRuntime.eligibleMerchantCount=0;
      liveRuntime.displayedOfferCount=0;
      liveRuntime.scheduledDeliveryUnavailable=false;
      liveRuntime.paymentMethodUnavailable=false;
      liveRuntime.postalValidated=false;
      liveRuntime.lastCityCheck=null;
      liveRuntime.error=String(error?.message||error);
      liveRuntime.lastOfferFingerprint=null;
      liveRuntime.lastOfferCheckedAt=0;
    }
    throw error;
  }finally{
    if(seq===liveRuntime.offerRequestSeq){
      liveRuntime.loadingOffers=false;
      liveRuntime.activeOfferFingerprint=null;
      if(!silent)render();
    }
  }
}

function liveIdempotency(prefix){
  const uuid=globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36);
  return prefix+':'+uuid;
}

async function liveCreateOrder(quoteId){
  if(liveRuntime.actionPending)return;
  if(!globalThis.tamaoAccountProfileReady?.()){
    toast('Antes de comprar, confirme seu nome, telefone e e-mail.');
    document.getElementById('tamao-checkout-identity')?.scrollIntoView?.({behavior:'smooth',block:'start'});
    return;
  }
  // A previous tracked order is not proof that this checkout succeeded.
  const trackedOrderBeforeCheckout=String(liveRuntime.orderId||'');
  let confirmedOrderId=null;
  const selected=liveRuntime.offers.find(o=>o.quoteId===quoteId);
  if(!selected||!Number.isFinite(Date.parse(selected.expiresAt))||Date.parse(selected.expiresAt)<=Date.now()+1000){
    try{await liveRefreshOffers()}catch{}
    toast('A oferta expirou. Atualizamos os preços disponíveis.');
    return;
  }
  const couponIntent=typeof clubePaidCouponSelectedIntent==='function'
    ?clubePaidCouponSelectedIntent():null;
  const couponVoucher=couponIntent&&typeof clubePaidCouponVoucherForQuote==='function'
    ?clubePaidCouponVoucherForQuote(Math.round(Number(selected.total)*100)):null;
  if(couponIntent&&!couponVoucher){
    toast('Este cupom não cabe nesta cotação. Atualize seus benefícios ou escolha outra oferta.');
    return;
  }
  const applyWelcome=state.checkout.useWelcomeBonus===true;
  if(applyWelcome&&(!selected.welcomeBenefitEligible||selected.welcomeDiscountCents!==100)){
    toast('O bônus não está confirmado nesta cotação. Atualize as ofertas.');
    return;
  }
  if(applyWelcome&&(state.checkout.useCashback===true||couponIntent)){
    toast('Escolha o bônus de R$ 1 ou outro benefício para esta compra.');
    return;
  }
  liveRuntime.actionPending=true;
  liveRuntime.error=null;
  render();
  const idempotencyKey=liveIdempotency('create-order');
  // V1.252 — use only the current first-party inbound UTM from this page.
  // No persistent cross-session identifier and no claim that UTM proves causality.
  const ownerCampaignTag=(()=>{
    const p=new URLSearchParams(location.search);
    if(p.get('utm_source')!=='tamao'||p.get('utm_medium')!=='owner_campaign')return null;
    const tag=String(p.get('utm_campaign')||'').trim();
    return /^tam-(?:customer_cashback|customer_referral|merchant_referral|clube_coupons)-\d{6}-[a-z0-9_-]{8,80}$/.test(tag)
      ?tag:null;
  })();
  const payload={
    quoteId,
    ...(ownerCampaignTag?{campaignTag:ownerCampaignTag}:{}),
    paymentMethod:state.checkout.paymentMethod,
    useCashback:state.checkout.useCashback===true,
    ...(applyWelcome?{applyWelcome:true}:{}),
    ...(couponVoucher?{couponVoucherId:couponVoucher.voucherId}:{}),
    referralCode:(()=>{
      const code=typeof growthAttributionCode==='function'?growthAttributionCode():
        String(state.user.referredBy||'');
      return /^TMR[A-F0-9]{24}$/.test(code)?null:code||null;
    })(),
    cashTenderCents:state.checkout.paymentMethod==='cash'?state.checkout.cashTenderCents:null,
    customerPhone:state.checkout.customerPhoneDigits||'',
    addressComplement:state.checkout.addressComplement||null,
    deliveryReference:state.checkout.deliveryReference||null,
    deliveryNotes:state.checkout.deliveryNotes||null
  };
  try{
    const result=await retryAmbiguousOnce(
      ()=>liveInvoke('create-order',payload,{idempotencyKey})
    );


    const receivedOrderId=String(result?.orderId||'');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(receivedOrderId)){
      throw new Error('A criação do pedido não retornou uma confirmação válida.');
    }
    confirmedOrderId=receivedOrderId;
    liveRuntime.orderId=confirmedOrderId;
    if(liveRuntime.order?.orderId!==confirmedOrderId)liveRuntime.order=null;
    localStorage.setItem(CHAMA_BACKEND.orderStorageKey,confirmedOrderId);
    state.cart=normalizeCart({});
    state.checkout.useCashback=false;
    state.checkout.useWelcomeBonus=false;
    if(typeof clubeClearPaidCheckoutVoucher==='function')clubeClearPaidCheckoutVoucher();
    state.checkout.cashTenderCents=null;
    state.checkout.deliveryMode='now';
    state.checkout.deliveryWindowStart=null;
    state.checkout.deliveryWindowEnd=null;
    state.checkout.deliveryWindowLabel=null;
    save();
    await liveGetOrder(confirmedOrderId,{silent:true});
    go('tracking');
    toast('Pedido real enviado para confirmação do parceiro');
  }catch(error){
    if(confirmedOrderId){
      // The server confirmed this specific checkout. Failure to load its
      // details must never be mistaken for failure to create the order.
      liveRuntime.error='Pedido registrado, mas o acompanhamento não pôde ser atualizado.';
      go('tracking');
      toast('Pedido registrado. Não envie novamente; atualize o acompanhamento.');
    }else{
      // Only a different active server order can recover an ambiguous checkout.
      let newlyDiscoveredActiveOrder=false;
      try{
        await liveSyncFinancialProfile({force:true});
        const activeOrderId=String(liveRuntime.orderId||'');
        if(activeOrderId&&activeOrderId!==trackedOrderBeforeCheckout){
          const activeOrder=await liveGetOrder(activeOrderId,{silent:true});
          newlyDiscoveredActiveOrder=activeOrder?.orderId===activeOrderId
            &&!['SETTLED','CANCELLED'].includes(activeOrder.status);
        }
      }catch{}
      if(newlyDiscoveredActiveOrder){
        go('tracking');
        toast('Encontramos um pedido em andamento. Confira antes de tentar novamente; sua cesta foi preservada.');
      }else{
        liveRuntime.error=String(error?.message||error);
        toast(liveRuntime.error);
      }
    }
  }finally{
    liveRuntime.actionPending=false;
    render();
  }
}

async function liveGetOrder(orderId=liveRuntime.orderId,{silent=false}={}){
  if(!liveReady()||!orderId)return null;
  const userId=liveRuntime.session?.user?.id;
  const generation=Number(liveRuntime.authGeneration||0);
  const seq=++liveRuntime.orderRequestSeq;
  const order=await liveInvoke('get-order',{orderId});
  if(!liveReady()||generation!==Number(liveRuntime.authGeneration||0)||userId!==liveRuntime.session?.user?.id)return null;
  if(!order||String(order.orderId||'')!==String(orderId))
    throw new Error('A consulta retornou outro pedido. Atualize o acompanhamento.');
  if(seq<liveRuntime.orderRequestSeq&&
      liveRuntime.orderId!==orderId)return liveRuntime.order;
  const current=liveRuntime.order;
  if(current?.orderId===order.orderId&&Number(current.version)>Number(order.version))return current;
  if(seq<liveRuntime.orderRequestSeq&&current?.orderId===order.orderId&&Number(current.version)>=Number(order.version))return current;
  if(liveRuntime.orderId&&liveRuntime.orderId!==order.orderId&&liveRuntime.customerDecisionToken){
    liveRuntime.customerDecisionToken=null;
    liveRuntime.actionPending=false;
  }
  liveRuntime.order=order;
  liveRuntime.orderId=order.orderId;
  liveRuntime.error=null;
  liveRuntime.lastSyncAt=new Date().toISOString();
  liveRuntime.orderCheckedAt=liveRuntime.lastSyncAt;
  liveRuntime.orderCheckedId=order.orderId;
  localStorage.setItem(CHAMA_BACKEND.orderStorageKey,order.orderId);
  if(['SETTLED','CANCELLED'].includes(order.status)){
    await liveSyncFinancialProfile({force:true});
  }
  if(!silent)render();
  return order;
}

async function liveStartMerchantPayment(orderId){
  try{
    if(!globalThis.customerDirectPaymentStart)await liveCustomerScript('customer-direct-payment');
    return await globalThis.customerDirectPaymentStart(orderId,{
      liveRuntime,liveReady,liveIdempotency,retryAmbiguousOnce,liveInvoke,liveGetOrder,toast,render,location
    });
  }catch(error){
    liveRuntime.error=String(error?.message||error);
    toast(liveRuntime.error);
    return false;
  }
}

async function liveCopyOrderPix(orderId){
 const actor=String(liveRuntime.session?.user?.id||''),generation=Number(liveRuntime.authGeneration||0);
 const current=()=>!!actor&&liveReady()&&String(liveRuntime.session?.user?.id||'')===actor&&
    Number(liveRuntime.authGeneration||0)===generation&&liveRuntime.orderId===orderId;
 if(!current())return false;
 const requestedAt=Date.now();
 let order;
 try{order=await liveGetOrder(orderId,{silent:true})}
 catch{if(current()){render();toast('Não foi possível conferir o Pix original. Atualize o pedido antes de pagar.')}return false}
 if(!current())return false;
 const p=order?.onlinePayment,checkedAt=Date.parse(String(liveRuntime.orderCheckedAt||''));
 if(order?.orderId!==orderId||liveRuntime.orderCheckedId!==orderId||!Number.isFinite(checkedAt)||
    checkedAt<requestedAt||checkedAt>Date.now()+2000||
    !['MERCHANT_ACCEPTED','PREPARING','AT_RISK','OUT_FOR_DELIVERY','ARRIVING'].includes(order?.status)||
    order?.paymentTiming!=='prepaid'||order?.paymentMethod!=='pix'||p?.pixPayable!==true||
    p.available!==true||p.provider!=='mercadopago'||p.fundsOwner!=='merchant'||p.tamaoReceivesSaleProceeds!==false||
    !['pending','checkout_ready'].includes(p.status)||p.amountCents!==order.totalCents||
    !Number.isFinite(Date.parse(String(p.expiresAt||'')))||Date.parse(String(p.expiresAt||''))<=Date.now()+60000||
    typeof p.pixCode!=='string'||!globalThis.tamaoPixCodeValid?.(p.pixCode,order.totalCents)){
  render();toast('Consulte o pagamento atualizado deste pedido.');return false;
 }
 try{await navigator.clipboard.writeText(p.pixCode);if(!current())return false;toast('Código Pix copiado.');return true}
 catch{if(current())toast('Selecione o código Pix acima e copie.');return false}
}

const liveCustomerScripts={};
async function liveCustomerScript(name){
  if(!liveCustomerScripts[name])liveCustomerScripts[name]=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=(document.querySelector('script[src*="/js/backend.js"]')?.src||'./js/backend.js')
      .replace('/js/backend.js','/js/'+name+'.js');
    script.onload=resolve;script.onerror=()=>reject(Error('Módulo indisponível.'));
    document.head.appendChild(script);
  }).catch(error=>{delete liveCustomerScripts[name];throw error});
  await liveCustomerScripts[name];
}
async function liveCustomerAction(action,orderId){
  try{
    if(!globalThis.customerActionSubmit)await liveCustomerScript('customer-order-action');
    return await globalThis.customerActionSubmit(action,orderId,{
      liveRuntime,liveReady,liveIdempotency,retryAmbiguousOnce,liveInvoke,liveGetOrder,toast,render
    });
  }catch(error){
    liveRuntime.error=String(error?.message||error);toast(liveRuntime.error);return false;
  }
}

async function liveSubmitFeedback(rating,tags=[]){
  if(!globalThis.customerFeedbackConfirmSubmit)
    await liveCustomerScript('customer-feedback-confirmation');
  return globalThis.customerFeedbackConfirmSubmit(rating,tags,{
    liveRuntime,liveReady,isAmbiguousTransportError,liveInvoke,liveGetOrder,render
  });
}

async function liveOpenSupportCase(category,message=''){
  if(!globalThis.customerSupportReplaySubmit)await liveCustomerScript('customer-care-replay');
  return globalThis.customerSupportReplaySubmit(category,message,{
    liveRuntime,liveIdempotency,retryAmbiguousOnce,liveInvoke,liveGetOrder,render
  });
}

const CUSTOMER_FINANCIAL_REFRESH_MS=5*60*1000;
const CUSTOMER_MARKET_REFRESH_MS=3*60*1000;

async function liveSyncFinancialProfile({force=false}={}){
  if(!liveReady())return false;
  const now=Date.now();
  if(!force&&liveRuntime.lastFinancialSyncAttemptAt&&now-liveRuntime.lastFinancialSyncAttemptAt<CUSTOMER_FINANCIAL_REFRESH_MS){
    return false;
  }
  liveRuntime.lastFinancialSyncAttemptAt=now;
  const before=JSON.stringify({
    referralCode:state.user.referralCode,
    cashback:state.user.cashback,
    cashbackDebt:state.user.cashbackDebt,
    commissionPending:state.user.commissionPending,
    commissionAvailable:state.user.commissionAvailable,
    purchases:state.user.purchases,
    reversedPurchases:state.user.reversedPurchases,
    cashEarningEligible:state.user.cashEarningEligible,
    identityType:state.user.identityType,
    lastOrderTemplate:liveRuntime.lastOrderTemplate,
    reorderPrediction:liveRuntime.reorderPrediction,
    referredCount:liveRuntime.referredCount,
    qualifiedReferralCount:liveRuntime.qualifiedReferralCount,
    comparisonSavingsCents:liveRuntime.comparisonSavingsCents,
    cashbackEarnedCents:liveRuntime.cashbackEarnedCents,
    networkPackage:liveRuntime.networkPackage??null,
    moduleBenefits:liveRuntime.moduleBenefits??null,
    networkDirect:liveRuntime.networkDirect??null
  });
  const seq=++liveRuntime.financialSyncSeq;
  const userId=liveRuntime.session?.user?.id,generation=Number(liveRuntime.authGeneration||0);
  const current=()=>liveReady()&&seq===liveRuntime.financialSyncSeq&&generation===Number(liveRuntime.authGeneration||0)&&userId===liveRuntime.session?.user?.id;
  try{
    const invite=typeof growthAttributionCode==='function'?growthAttributionCode():'';
    const summary=await liveInvoke('customer-summary',
      /^[A-Z0-9]{5,40}$/.test(invite)?{referralCode:invite}:{},{sessionGuard:current});
    if(!current())return false;
    if(!summary||typeof summary!=='object'||
       !Object.prototype.hasOwnProperty.call(summary,'activeOrderId')||
       summary.activeOrderId!==null&&(typeof summary.activeOrderId!=='string'||!summary.activeOrderId.trim()))
      throw new Error('Resumo de pedidos incompleto.');
    if(summary?.referralCode)state.user.referralCode=String(summary.referralCode).slice(0,40);
    state.user.cashback=Math.max(0,Number(summary?.cashbackCents||0)/100);
    state.user.cashbackDebt=Math.max(0,Number(summary?.cashbackDebtCents||0)/100);
    state.user.commissionPending=Math.max(0,Number(summary?.commissionPendingCents||0)/100);
    state.user.commissionAvailable=Math.max(0,Number(summary?.commissionAvailableCents||0)/100);
    state.user.purchases=Math.max(0,Number(summary?.settledOrders||0));
    state.user.reversedPurchases=Math.max(0,Number(summary?.reversedOrders||0));
    state.user.cashEarningEligible=summary?.cashEarningEligible===true;
    state.user.identityType=String(summary?.identityType||'anonymous');
    liveRuntime.lastOrderTemplate=summary?.lastOrderTemplate??null;
    liveRuntime.reorderPrediction=summary?.reorderPrediction??null;
    liveRuntime.referredCount=Math.max(0,Number(summary?.referredCount||0));
    liveRuntime.qualifiedReferralCount=Math.max(0,Number(summary?.qualifiedReferralCount||0));
    if(summary?.networkPackage?.source==="network_fee_package_user_v1_1030"&&
       summary.networkPackage.available===true&&summary.networkPackage.readOnly===true&&
       summary.networkPackage.payoutsEnabled===false){
      liveRuntime.networkPackage=summary.networkPackage;
    }else liveRuntime.networkPackage=null;
    liveRuntime.moduleBenefits=summary?.moduleBenefits?.available===true&&
      summary?.moduleBenefits?.source==='network_module_benefits_v1_1041'&&
      summary?.moduleBenefits?.readOnly===true&&
      summary?.moduleBenefits?.cashPayoutsEnabled===false
        ?summary.moduleBenefits:null;
    liveRuntime.networkDirect=summary?.networkDirect?.available===true&&
      summary?.networkDirect?.source==='network_direct_summary_v1_1044'&&
      summary?.networkDirect?.readOnly===true&&
      summary?.networkDirect?.cashPayoutsEnabled===false
        ?summary.networkDirect:null;
    liveRuntime.comparisonSavingsCents=Math.max(0,Number(summary?.comparisonSavingsCents||0));
    liveRuntime.cashbackEarnedCents=Math.max(0,Number(summary?.cashbackEarnedCents||0));
    let activeOrderChanged=false;
    if(summary?.activeOrderId){
      const id=String(summary.activeOrderId);
      activeOrderChanged=liveRuntime.orderId!==id;
      if(activeOrderChanged&&liveRuntime.customerDecisionToken){
        liveRuntime.customerDecisionToken=null;
        liveRuntime.actionPending=false;
      }
      if(activeOrderChanged||liveRuntime.order&&liveRuntime.order.orderId!==id){
        liveRuntime.orderRequestSeq++;
        liveRuntime.order=null;
        liveRuntime.orderCheckedAt=liveRuntime.orderCheckedId=null;
        liveRuntime.error=null;
      }
      liveRuntime.orderId=id;
      localStorage.setItem(CHAMA_BACKEND.orderStorageKey,liveRuntime.orderId);
    }
    liveRuntime.lastFinancialSyncAt=Date.now();
    liveRuntime.customerSummaryState='ready';
    save();
    const after=JSON.stringify({
      referralCode:state.user.referralCode,
      cashback:state.user.cashback,
      cashbackDebt:state.user.cashbackDebt,
      commissionPending:state.user.commissionPending,
      commissionAvailable:state.user.commissionAvailable,
      purchases:state.user.purchases,
      reversedPurchases:state.user.reversedPurchases,
      cashEarningEligible:state.user.cashEarningEligible,
      identityType:state.user.identityType,
      lastOrderTemplate:liveRuntime.lastOrderTemplate,
      reorderPrediction:liveRuntime.reorderPrediction,
      referredCount:liveRuntime.referredCount,
      qualifiedReferralCount:liveRuntime.qualifiedReferralCount,
      comparisonSavingsCents:liveRuntime.comparisonSavingsCents,
      cashbackEarnedCents:liveRuntime.cashbackEarnedCents,
      networkPackage:liveRuntime.networkPackage??null,
      moduleBenefits:liveRuntime.moduleBenefits??null,
      networkDirect:liveRuntime.networkDirect??null
    });
    return before!==after||activeOrderChanged;
  }catch(error){
    if(!current())return false;
    liveRuntime.customerSummaryState='error';
    console.warn('Não foi possível sincronizar o resumo financeiro live',error);
    return false;
  }
}


async function liveSyncMarketStatus({force=false}={}){
  if(!liveReady())return null;
  const now=Date.now();
  if(!force&&liveRuntime.marketStatus&&now-liveRuntime.lastMarketStatusAt<CUSTOMER_MARKET_REFRESH_MS)return liveRuntime.marketStatus;
  const seq=++liveRuntime.marketStatusSeq;
  const data=await liveInvoke('market-status',{});
  if(seq!==liveRuntime.marketStatusSeq)return liveRuntime.marketStatus;
  liveRuntime.marketStatus={
    commerceEnabled:data?.commerceEnabled===true,
    launchMode:String(data?.launchMode||'prelaunch'),
    supplyConfigured:data?.supplyConfigured===true,
    realSupplyConfigured:data?.realSupplyConfigured===true,
    configuredMerchantCount:Math.max(0,Number(data?.configuredMerchantCount||0)),
    availableNow:data?.availableNow===true,
    availableMerchantCount:Math.max(0,Number(data?.availableMerchantCount||0)),
    productCodes:Array.isArray(data?.productCodes)?data.productCodes.map(code=>String(code).trim().toUpperCase()):[],
    productDefinitions:Array.isArray(data?.productDefinitions)
      ? data.productDefinitions.map(item=>({
        productCode:String(item?.productCode||'').trim().toUpperCase(),
        productName:String(item?.productName||'').trim(),
        categoryKey:String(item?.categoryKey||'other').trim().toLowerCase(),
        categoryName:String(item?.categoryName||'Outros').trim(),
        sortOrder:Number(item?.sortOrder||100)
      })).filter(item=>/^[A-Z][A-Z0-9_]{1,31}$/.test(item.productCode)&&item.productName.length>0)
      :[],
    commercialPolicy:data?.commercialPolicy&&typeof data.commercialPolicy==='object'
      ?{
        active:data.commercialPolicy.active===true,
        platformFeeBps:Math.max(0,Number(data.commercialPolicy.platformFeeBps||0)),
        cashbackBps:Math.max(0,Number(data.commercialPolicy.cashbackBps||0)),
        directReferralBps:Math.max(0,Number(data.commercialPolicy.directReferralBps||0)),
        commissionHoldHours:Math.max(0,Number(data.commercialPolicy.commissionHoldHours||0)),
        version:Math.max(1,Number(data.commercialPolicy.version||1))
      }
      :null
  };
  const definitionByCode=new Map(
    (liveRuntime.marketStatus.productDefinitions||[]).map(item=>[item.productCode,item])
  );
  for(const code of liveRuntime.marketStatus.productCodes){
    const definition=definitionByCode.get(code)||null;
    if(globalThis.ensureProductDefinition?.(code,definition)&&!(code in state.cart))state.cart[code]=0;
  }
  save();
  liveRuntime.lastMarketStatusAt=now;
  return liveRuntime.marketStatus;
}


const CUSTOMER_CITY_BOARD_REFRESH_MS=90*1000;
let liveCityBoardPending=null,liveCityBoardFailure=null;
async function liveRefreshCityPriceBoard({force=false}={}){
  if(!liveReady()||!liveRuntime.client||typeof homeMarketRegion!=='function')return null;
  const region=homeMarketRegion();
  const city=String(region?.city||''),uf=String(region?.state||'');
  if(!/^[\p{L}\p{M} .'-]{2,80}$/u.test(city)||!/^[A-Z]{2}$/.test(uf))return null;
  const client=liveRuntime.client,actor=liveRuntime.session?.user?.id,generation=liveRuntime.authGeneration;
  const same=req=>req?.city===city&&req.uf===uf&&req.client===client&&
    req.actor===actor&&req.generation===generation;
  if(same(liveCityBoardPending))return liveCityBoardPending.promise;
  const fresh=liveRuntime.cityPriceSnapshot,age=Date.now()-liveRuntime.lastCityPriceBoardAt;
  if(!force&&fresh&&fresh.city===city&&fresh.state===uf&&
     age>=0&&age<CUSTOMER_CITY_BOARD_REFRESH_MS)return fresh;
  if(!force&&same(liveCityBoardFailure)){
    const elapsed=Date.now()-liveCityBoardFailure.at;
    if(elapsed>=0&&elapsed<30000)return null;
  }
  const request={city,uf,client,actor,generation};
  liveCityBoardPending=request;
  const current=()=>liveCityBoardPending===request&&liveReady()&&liveRuntime.client===client&&
    liveRuntime.session?.user?.id===actor&&liveRuntime.authGeneration===generation;
  request.promise=(async()=>{
  const {data,error}=await liveRuntime.client.rpc('public_city_price_board_v1_341',{
    p_city:city,p_state:uf
  });
  if(!current())return null;
  if(error)throw error;
  if(data?.source!=='public_city_price_board_v1_341'||data?.city!==city||
     data?.state!==uf||data?.kind!=='eligible_merchant_estimates'||
     data?.real!==true||data?.notAQuote!==true||
     data?.requiresPostalConfirmation!==true||
     !Number.isSafeInteger(data?.productCount)||data.productCount<0||
     !Array.isArray(data?.products)||data.products.length!==data.productCount||
     data.products.length>120||
     !Number.isFinite(Date.parse(String(data?.checkedAt||'')))||
     data.products.some(p=>!p||!/^[A-Z][A-Z0-9_]{1,31}$/.test(String(p.code||''))||
       !Number.isSafeInteger(p.fromCents)||p.fromCents<=0||
       !Number.isSafeInteger(p.toCents)||p.toCents<p.fromCents||
       !Number.isSafeInteger(p.merchantCount)||p.merchantCount<1||
       !Number.isFinite(Date.parse(String(p.updatedAt||'')))))
     throw new Error('Vitrine de preços da cidade não validada');
  const nowRegion=typeof homeMarketRegion==='function'?homeMarketRegion():null;
  if(nowRegion?.city!==city||nowRegion?.state!==uf)return null;
  liveRuntime.cityPriceProblem=null;
  liveRuntime.cityPriceSnapshot=data;
  liveRuntime.lastCityPriceBoardAt=Date.now();
  liveCityBoardFailure=null;
  return data;
  })();
  try{return await request.promise}
  catch(error){
    if(!current())return null;
    liveCityBoardFailure={city,uf,client,actor,generation,at:Date.now()};
    globalThis.tamaoCityLookupFailed?.({city,state:uf});
    throw error;
  }finally{if(liveCityBoardPending===request)liveCityBoardPending=null;}
}

function prelaunchExamplesEnabled(){
  if(globalThis.__CHAMA_TEST__===true)return false;
  if(liveRuntime.status==='unsafe-origin')return true;
  return liveRuntime.status==='ready'
    && liveRuntime.marketStatus?.realSupplyConfigured===false;
}

async function livePoll(){
  if(!liveReady()||liveRuntime.actionPending||liveRuntime.pollPending||document.visibilityState==='hidden')return;
  const actor=liveRuntime.session?.user?.id,generation=Number(liveRuntime.authGeneration||0);
  const current=()=>liveReady()&&actor===liveRuntime.session?.user?.id&&generation===Number(liveRuntime.authGeneration||0);
  liveRuntime.pollPending=true;
  try{
    let changed=false;
    try{
      const before=JSON.stringify(liveRuntime.marketStatus);
      await liveSyncMarketStatus();
      if(!current())return;
      changed=before!==JSON.stringify(liveRuntime.marketStatus);
      try{
        const prev=liveRuntime.cityPriceSnapshot;
        const result=await liveRefreshCityPriceBoard();
        if(!current())return;
        if(result&&result!==prev)changed=true;
      }catch{}
    }catch{}
    if(!current())return;
    try{
      const summaryState=liveRuntime.customerSummaryState;
      changed=(await liveSyncFinancialProfile())||changed;
      if(!current())return;
      changed=summaryState!==liveRuntime.customerSummaryState||changed;
    }catch{}
    if(!current())return;
    if(!liveRuntime.orderId){
      if(changed)render();
      return;
    }
    if(liveRuntime.order?.orderId===liveRuntime.orderId&&
      ["SETTLED","CANCELLED"].includes(liveRuntime.order?.status)){
      // Only pending support needs follow-up after the order is terminal.
      const open=liveRuntime.order.supportCases?.some(c=>
        ['open','in_review'].includes(c?.status));
      // A closed order can still await a provider confirmation or refund.
      // Continue reading the original payment only; never issue a checkout.
      const payment=liveRuntime.order.onlinePayment||{};
      const unresolved=liveRuntime.order.paymentTiming==='prepaid'&&
        ['pix','card'].includes(liveRuntime.order.paymentMethod)&&
        ['pending','checkout_ready','review_required'].includes(String(payment.status||''));
      const now=Date.now();
      const supportDue=open&&now-(liveRuntime.terminalSupportAttemptAt||0)>=60000;
      const paymentDue=unresolved&&now-(liveRuntime.terminalPaymentAttemptAt||0)>=30000;
      if(!supportDue&&!paymentDue){
        if(changed)render();
        return;
      }
      if(supportDue)liveRuntime.terminalSupportAttemptAt=now;
      if(paymentDue)liveRuntime.terminalPaymentAttemptAt=now;
    }
    const requestedOrderId=liveRuntime.orderId;
    try{
      await liveGetOrder(requestedOrderId,{silent:true});
      if(current())render();
    }catch(error){
      if(!current())return;
      if(requestedOrderId!==liveRuntime.orderId){render();return;}
      if([401,403,404].includes(error?.status)){
        localStorage.removeItem(CHAMA_BACKEND.orderStorageKey);
        liveRuntime.orderId=null;
        liveRuntime.order=null;
        liveRuntime.orderCheckedAt=liveRuntime.orderCheckedId=null;
        liveRuntime.error=null;
        render();
      }else{
        liveRuntime.error=String(error?.message||error||'Não foi possível atualizar o pedido.');
        render();
      }
    }
  }finally{
    liveRuntime.pollPending=false;
  }
}


const merchantRuntime={
  requested:configuredPortalRole
    ? configuredPortalRole==='merchant'
    : new URLSearchParams(location.search).get('merchant')==='1',
  status:'disabled',
  client:null,
  session:null,
  merchant:null,
  memberships:[],
  ownApplications:[],
  ownApplicationsLoaded:false,
  applicationFetchError:null,
  selectedApplicationId:null,
  newApplicationMode:false,
  deliveryTeam:[],
  team:null,
  teamLoading:false,
  enablement:null,
  enablementLoading:false,
  enablementError:null,
  enablementFetchedAt:0,
  enablementSeq:0,
  catalog:[],
  availableProducts:[],
  billing:null,
  receivingAccount:null,
  receivingAccounts:[],
  paymentProviders:[],
  paymentRoutes:[],
  paymentRouteVersion:1,
  orders:[],
  recentClosedDeliveries:[],
  supportSummary:null,
  selectedMerchantId:localStorage.getItem('chama-merchant-selected-v1')||null,
  actionPending:false,
  error:null,
  notice:null,
  accessReason:null,
  heartbeatError:null,
  lastSyncAt:null,
  lastHeartbeatAt:0,
  lastPollAt:0,
  refreshSeq:0,
  accessEpoch:0,
  pollPending:false,
  recoveryFailures:0,
  nextRecoveryAt:0,
  lastWakeAt:0
};

const MERCHANT_ALERTS_KEY='chama-merchant-alerts-v1';
function merchantStoredAlertsEnabled(){
  try{return localStorage.getItem(MERCHANT_ALERTS_KEY)==='1'}catch{return false}
}
const merchantAlerts={
  enabled:merchantStoredAlertsEnabled(),
  knownOrderIds:new Set(),
  audioContext:null,
  lastAlertAt:0
};

function merchantAlertStatus(){
  const supported=typeof Notification!=='undefined';
  return {
    enabled:merchantAlerts.enabled===true,
    notificationSupported:supported,
    notificationPermission:supported?Notification.permission:'unsupported'
  };
}

function merchantAlertCandidates(orders=[],merchant=merchantRuntime.merchant){
  const role=String(merchant?.memberRole||'');
  if(role==='driver'){
    return (orders||[]).filter(o=>['PREPARING','AT_RISK','OUT_FOR_DELIVERY','ARRIVING'].includes(String(o?.status||'')));
  }
  if(['owner','manager','operator'].includes(role)){
    return (orders||[]).filter(o=>String(o?.status||'')==='OFFERED_TO_MERCHANT');
  }
  return [];
}

async function merchantEnsureAlertAudio(){
  const AudioCtor=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AudioCtor)return null;
  if(!merchantAlerts.audioContext)merchantAlerts.audioContext=new AudioCtor();
  if(merchantAlerts.audioContext.state==='suspended'){
    try{await merchantAlerts.audioContext.resume()}catch{}
  }
  return merchantAlerts.audioContext;
}

async function merchantPlayAlertTone(){
  const ctx=await merchantEnsureAlertAudio();
  if(!ctx||ctx.state!=='running')return false;
  const base=ctx.currentTime+0.01;
  [0,0.24,0.48].forEach((offset,index)=>{
    const osc=ctx.createOscillator();
    const gain=ctx.createGain();
    osc.type='sine';
    osc.frequency.setValueAtTime(index===1?1040:880,base+offset);
    gain.gain.setValueAtTime(0.0001,base+offset);
    gain.gain.exponentialRampToValueAtTime(0.16,base+offset+0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001,base+offset+0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(base+offset);
    osc.stop(base+offset+0.18);
  });
  return true;
}

async function merchantShowSystemNotification(kind,count){
  if(typeof Notification==='undefined'||Notification.permission!=='granted')return false;
  const title=kind==='driver'?'Nova entrega no TAMÃO':'Novo pedido no TAMÃO';
  const body=kind==='driver'
    ? (count>1?count+' entregas foram atribuídas a você.':'Uma entrega foi atribuída a você.')
    : (count>1?count+' pedidos aguardam aceite.':'Um pedido aguarda seu aceite.');
  const options={
    body,
    tag:'chama-merchant-alert',
    renotify:true,
    icon:'./icons/icon.svg',
    badge:'./icons/icon.svg',
    data:{url:'./?merchant=1#merchant'}
  };
  try{
    if(navigator.serviceWorker?.ready){
      const registration=await navigator.serviceWorker.ready;
      await registration.showNotification(title,options);
      return true;
    }
  }catch{}
  try{
    new Notification(title,options);
    return true;
  }catch{return false}
}

async function merchantFireAlert(kind,count){
  if(!merchantAlerts.enabled||count<1)return false;
  const now=Date.now();
  if(now-merchantAlerts.lastAlertAt<1200)return false;
  merchantAlerts.lastAlertAt=now;
  try{navigator.vibrate?.([180,80,180,80,260])}catch{}
  await merchantPlayAlertTone().catch(()=>false);
  await merchantShowSystemNotification(kind,count).catch(()=>false);
  try{
    toast(kind==='driver'
      ?(count>1?count+' novas entregas atribuídas':'Nova entrega atribuída')
      :(count>1?count+' novos pedidos aguardando aceite':'Novo pedido aguardando aceite'));
  }catch{}
  return true;
}

function merchantProcessOrderAlerts(orders=[],merchant=merchantRuntime.merchant){
  const candidates=merchantAlertCandidates(orders,merchant);
  const current=new Set(candidates.map(o=>String(o?.orderId||'')).filter(Boolean));
  const fresh=[...current].filter(id=>!merchantAlerts.knownOrderIds.has(id));
  merchantAlerts.knownOrderIds=current;
  if(merchantAlerts.enabled&&fresh.length){
    const kind=String(merchant?.memberRole||'')==='driver'?'driver':'merchant';
    merchantFireAlert(kind,fresh.length).catch(()=>{});
  }
  return fresh.length;
}

async function merchantEnableAlertsLive(){
  merchantAlerts.enabled=true;
  try{localStorage.setItem(MERCHANT_ALERTS_KEY,'1')}catch{}
  await merchantEnsureAlertAudio().catch(()=>null);
  let permission=typeof Notification==='undefined'?'unsupported':Notification.permission;
  if(typeof Notification!=='undefined'&&Notification.permission==='default'){
    try{permission=await Notification.requestPermission()}catch{permission=Notification.permission}
  }
  merchantAlerts.knownOrderIds=new Set();
  const fresh=merchantProcessOrderAlerts(merchantRuntime.orders,merchantRuntime.merchant);
  if(!fresh)await merchantPlayAlertTone().catch(()=>false);
  try{navigator.vibrate?.(120)}catch{}
  render();
  return {enabled:true,notificationPermission:permission};
}

function merchantDisableAlertsLive(){
  merchantAlerts.enabled=false;
  merchantAlerts.knownOrderIds=new Set();
  try{localStorage.removeItem(MERCHANT_ALERTS_KEY)}catch{}
  render();
  return {enabled:false};
}

const merchantPushRuntime={checked:false,checking:false,available:false,publicKey:null,subscribed:false,merchantId:null,testMode:true,diagnostic:null,testPending:false,reportPending:false,testResult:null,healthPending:false,deviceHealth:null,healthError:null};
function merchantPushStatus(){
  return {
    available:merchantPushRuntime.available===true,
    checked:merchantPushRuntime.checked===true,
    subscribed:merchantPushRuntime.subscribed===true,
    testMode:merchantPushRuntime.testMode!==false,
    testPending:merchantPushRuntime.testPending===true,
    reportPending:merchantPushRuntime.reportPending===true,
    healthPending:merchantPushRuntime.healthPending===true,
    deviceHealth:merchantPushRuntime.deviceHealth&&merchantPushRuntime.deviceHealth.merchantId===String(merchantRuntime.merchant?.merchantId||'')&&merchantPushRuntime.deviceHealth.userId===String(merchantRuntime.session?.user?.id||'')?merchantPushRuntime.deviceHealth:null,
    healthError:merchantPushRuntime.healthError&&merchantPushRuntime.healthError.merchantId===String(merchantRuntime.merchant?.merchantId||'')&&merchantPushRuntime.healthError.userId===String(merchantRuntime.session?.user?.id||'')?merchantPushRuntime.healthError.code:null,
    testResult:merchantPushRuntime.testResult&&merchantPushRuntime.testResult.merchantId===String(merchantRuntime.merchant?.merchantId||'')&&merchantPushRuntime.testResult.userId===String(merchantRuntime.session?.user?.id||'')?merchantPushRuntime.testResult:null,
    diagnostic:merchantPushRuntime.diagnostic&&merchantPushRuntime.diagnostic.merchantId===String(merchantRuntime.merchant?.merchantId||'')?merchantPushRuntime.diagnostic:null,
    supported:typeof Notification!=='undefined'&&'serviceWorker' in navigator&&
      typeof PushManager!=='undefined'&&isSecureContext===true
  };
}
function merchantPushKeyBytes(base64url){
  const encoded=String(base64url||'').replace(/-/g,'+').replace(/_/g,'/');
  const bytes=atob(encoded+'='.repeat((4-encoded.length%4)%4));
  return Uint8Array.from(bytes,char=>char.charCodeAt(0));
}
let merchantPushDiagnosticsLoader=null;
async function merchantLoadPushDiagnostics(){
 if(globalThis.merchantPushDiagnoseImpl&&globalThis.merchantPushDiagnoseServerImpl&&
    globalThis.merchantPushCorrectChromeWarningImpl)return;
 if(!merchantPushDiagnosticsLoader)merchantPushDiagnosticsLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const src=document.querySelector('script[src*="/js/merchant.js"]')?.src||'';
  let v='';
  try{v=new URL(src,location.href).searchParams.get('v')||''}catch(_){}
  script.src='./js/merchant-push-diagnostics.js'+
   (/^[A-Za-z0-9._-]{1,120}$/.test(v)?'?v='+encodeURIComponent(v):'');
  script.onload=()=>{
   if(globalThis.merchantPushDiagnoseImpl&&globalThis.merchantPushDiagnoseServerImpl&&
      globalThis.merchantPushCorrectChromeWarningImpl)resolve();
   else{merchantPushDiagnosticsLoader=null;reject(Error('Diagnóstico de notificações indisponível.'));}
  };
  script.onerror=()=>{
   merchantPushDiagnosticsLoader=null;
   reject(Error('Não foi possível carregar o diagnóstico de notificações.'));
  };
  document.head.appendChild(script);
 });
 return merchantPushDiagnosticsLoader;
}
function merchantPushActorKey(){
 return [merchantRuntime.session?.user?.id||'',merchantRuntime.merchant?.merchantId||'',
  merchantRuntime.accessEpoch||0].join(':');
}
async function merchantPushDiagnoseLive(){
 const actor=merchantPushActorKey();
 await merchantLoadPushDiagnostics();
 if(actor!==merchantPushActorKey())throw Error('A conta mudou durante o diagnóstico.');
 return globalThis.merchantPushDiagnoseImpl();
}
async function merchantPushCheckLive(){
 if(merchantPushRuntime.checking)return false;
 if(!merchantReady()||!merchantRuntime.merchant?.merchantId){
  merchantPushRuntime.checked=false;merchantPushRuntime.available=false;
  merchantPushRuntime.subscribed=false;merchantPushRuntime.publicKey=null;
  merchantPushRuntime.deviceHealth=null;merchantPushRuntime.healthError=null;return false;
 }
 const merchantId=String(merchantRuntime.merchant.merchantId);
 const userId=String(merchantRuntime.session?.user?.id||'');
 const selected=String(merchantRuntime.selectedMerchantId||'');
 const epoch=Number(merchantRuntime.accessEpoch||0);
 const current=()=>merchantReady()&&
  String(merchantRuntime.merchant?.merchantId||'')===merchantId&&
  String(merchantRuntime.session?.user?.id||'')===userId&&
  Number(merchantRuntime.accessEpoch||0)===epoch&&
  String(merchantRuntime.selectedMerchantId||'')===selected;
 if(!userId)return false;
 const token={merchantId,userId,epoch};
 merchantPushRuntime.checkToken=token;
 merchantPushRuntime.checking=true;
 try{
  const result=await merchantInvoke('merchant-push-registration',{action:'config',merchantId});
  if(!current())return false;
  merchantPushRuntime.checked=true;
  merchantPushRuntime.available=result?.available===true&&typeof result.publicKey==='string';
  merchantPushRuntime.publicKey=merchantPushRuntime.available?result.publicKey:null;
  merchantPushRuntime.testMode=result?.testMode!==false;
  merchantPushRuntime.merchantId=merchantId;
  if(merchantPushRuntime.available&&merchantPushStatus().supported){
   const reg=await navigator.serviceWorker.ready;
   if(!current())return false;
   const subscription=await reg.pushManager.getSubscription();
   if(!current())return false;
   merchantPushRuntime.subscribed=!!subscription;
  }else merchantPushRuntime.subscribed=false;
  render();return merchantPushRuntime.available;
 }catch{
  if(current()){
   merchantPushRuntime.checked=true;merchantPushRuntime.available=false;
   merchantPushRuntime.publicKey=null;merchantPushRuntime.subscribed=false;
  }
  return false;
 }finally{
  if(merchantPushRuntime.checkToken===token){
   merchantPushRuntime.checkToken=null;
   merchantPushRuntime.checking=false;
  }
 }
}
async function merchantPushDiagnoseServerLive(){
 const actor=merchantPushActorKey();
 await merchantLoadPushDiagnostics();
 if(actor!==merchantPushActorKey())throw Error('A conta mudou durante o diagnóstico.');
 return globalThis.merchantPushDiagnoseServerImpl();
}
async function merchantPushEnableLive(){
 if(!merchantReady()||!merchantRuntime.merchant?.merchantId)
  throw new Error('Entre na revenda antes de ativar o push.');
 if(!merchantPushRuntime.available||!merchantPushStatus().supported)
  throw new Error('O cadastro push não está disponível neste aparelho.');
 if(merchantPushRuntime.togglePending)
  throw new Error('Aguarde a alteração das notificações terminar.');
 // Bind the browser permission to the original account.
 const merchantId=String(merchantRuntime.merchant.merchantId);
 const userId=String(merchantRuntime.session?.user?.id||'');
 const epoch=Number(merchantRuntime.accessEpoch||0);
 const selected=String(merchantRuntime.selectedMerchantId||'');
 const key=String(merchantPushRuntime.publicKey||'');
 const current=()=>merchantReady()&&
  String(merchantRuntime.merchant?.merchantId||'')===merchantId&&
  String(merchantRuntime.session?.user?.id||'')===userId&&
  Number(merchantRuntime.accessEpoch||0)===epoch&&
  String(merchantRuntime.selectedMerchantId||'')===selected&&
  String(merchantPushRuntime.publicKey||'')===key;
 if(!userId||!key)throw new Error('Atualize a sessão e a chave de notificações.');
 const token={merchantId,userId,epoch};
 merchantPushRuntime.toggleToken=token;
 merchantPushRuntime.togglePending=true;
 render();
 let subscription=null,createdNew=false;
 try{
  if(Notification.permission!=='granted'){
   const permission=await Notification.requestPermission();
   if(!current())throw new Error('A conta mudou durante a autorização de notificações.');
   if(permission!=='granted')throw new Error('Permissão de notificação não concedida.');
  }
  if(!current())throw new Error('A conta mudou antes do cadastro de notificações.');
  const reg=await navigator.serviceWorker.ready;
  if(!current())throw new Error('A conta mudou antes do cadastro de notificações.');
  const wanted=merchantPushKeyBytes(key);
  subscription=await reg.pushManager.getSubscription();
  if(!current())throw new Error('A conta mudou durante a verificação do aparelho.');
  if(subscription){
   const old=subscription.options?.applicationServerKey;
   const stored=old?new Uint8Array(old):new Uint8Array();
   const sameKey=stored.length===wanted.length&&stored.every((value,i)=>value===wanted[i]);
   if(!sameKey){
    if(!await subscription.unsubscribe())throw new Error('Não foi possível renovar a inscrição antiga.');
    if(!current())throw new Error('A conta mudou durante a renovação de notificações.');
    subscription=null;
   }
  }
  if(!subscription){
   subscription=await reg.pushManager.subscribe({
    userVisibleOnly:true,applicationServerKey:wanted
   });
   createdNew=true;
  }
  if(!current())throw new Error('A conta mudou durante o cadastro do aparelho.');
  const json=subscription.toJSON();
  if(!json.endpoint||!json.keys?.p256dh||!json.keys?.auth)
   throw new Error('Navegador não devolveu as chaves de push.');
  const reply=await merchantInvoke('merchant-push-registration',{
   action:'subscribe',merchantId,endpoint:json.endpoint,
   keys:{p256dh:json.keys.p256dh,auth:json.keys.auth}
  });
  if(!current())throw new Error('A conta mudou durante a ativação.');
  if(reply?.ok!==true||reply.active!==true)
   throw new Error('A inscrição deste aparelho não foi confirmada pelo servidor.');
  merchantPushRuntime.subscribed=true;
  render();return true;
 }catch(error){
  // Clean only this actor's newly-created local subscription.
  if(createdNew&&subscription&&current()){
   try{
    const reg=await navigator.serviceWorker.getRegistration('./');
    const still=await reg?.pushManager?.getSubscription();
    if(still?.endpoint===subscription.endpoint)await subscription.unsubscribe();
   }catch(_){}
  }
  if(current())merchantPushRuntime.subscribed=!createdNew;
  throw error;
 }finally{
  if(merchantPushRuntime.toggleToken===token&&
     Number(merchantRuntime.accessEpoch||0)===epoch&&
     String(merchantRuntime.session?.user?.id||'')===userId){
   merchantPushRuntime.toggleToken=null;
   merchantPushRuntime.togglePending=false;
   render();
  }
 }
}

// Push test cannot alter orders or enable Cron.
function merchantPushFriendlyError(error){
  const code=String(error?.data?.code||error?.code||'');
  const messages={
    RATE_LIMITED:'Aguarde 3 minutos entre os testes e tente novamente.',
    DEVICE_NOT_REGISTERED:'Este aparelho não está inscrito no servidor. Desative o push e cadastre novamente.',
    SUBSCRIPTION_GONE:'A inscrição expirou. Desative o push e cadastre novamente.',
    GATEWAY_UNAVAILABLE:'Serviço de notificações indisponível no momento. Tente mais tarde.',
    RESULT_UNAVAILABLE:'Não foi possível consultar o diagnóstico agora. Verifique a conexão.',
    UNAUTHORIZED:'Sua sessão expirou. Entre novamente no portal.',
    ACCESS_DENIED:'Sua conta não tem acesso a esta revenda.'
  };
  return messages[code]||String(error?.message||'Não foi possível concluir o teste.');
}
async function merchantPushSelfTestLive(){
  if(merchantPushRuntime.testPending)
    throw new Error('Um teste de notificação já está em andamento.');
  const merchantId=String(merchantRuntime.merchant?.merchantId||'');
  const userId=String(merchantRuntime.session?.user?.id||'');
  if(!merchantReady()||!merchantId||!userId||!merchantPushRuntime.subscribed||
     !merchantPushStatus().supported||Notification.permission!=='granted')
    throw new Error('Cadastre e autorize as notificações deste aparelho antes de testar.');
  merchantPushRuntime.testPending=true;
  merchantPushRuntime.testResult=null;
  render();
  try{
    const reg=await navigator.serviceWorker.getRegistration('./');
    const subscription=await reg?.pushManager?.getSubscription();
    if(!subscription?.endpoint)
      throw new Error('A inscrição push não foi encontrada neste navegador.');
    const result=await merchantInvoke('merchant-push-self-test',{
      action:'send-self-test',merchantId,endpoint:subscription.endpoint
    });
    if(!merchantReady()||String(merchantRuntime.merchant?.merchantId||'')!==merchantId||
       String(merchantRuntime.session?.user?.id||'')!==userId)
      return false;
    const accepted=result?.providerAccepted===true;
    merchantPushRuntime.deviceHealth=null;
    merchantPushRuntime.testResult={
      merchantId,userId,providerAccepted:accepted,
      runId:String(result?.runId||''),deviceReport:null,
      state:String(result?.state||'unknown'),
      checkedAt:new Date().toISOString()
    };
    render();
    return accepted;
  }finally{
    merchantPushRuntime.testPending=false;
    render();
  }
}
async function merchantPushLatestTestLive(){
  if(merchantPushRuntime.testPending||merchantPushRuntime.reportPending)
    throw new Error('Aguarde a operação de teste em andamento.');
  const merchantId=String(merchantRuntime.merchant?.merchantId||'');
  const userId=String(merchantRuntime.session?.user?.id||'');
  if(!merchantReady()||!merchantId||!userId||!merchantPushRuntime.subscribed)
    throw new Error('Cadastre este aparelho antes de consultar os testes.');
  merchantPushRuntime.reportPending=true;
  render();
  try{
    const reg=await navigator.serviceWorker.getRegistration('./');
    const subscription=await reg?.pushManager?.getSubscription();
    if(!subscription?.endpoint)throw new Error('Inscrição não encontrada neste navegador.');
    const result=await merchantInvoke('merchant-push-self-test',{
      action:'last-test',merchantId,endpoint:subscription.endpoint
    });
    if(!merchantReady()||String(merchantRuntime.merchant?.merchantId||'')!==merchantId||
       String(merchantRuntime.session?.user?.id||'')!==userId)return false;
    merchantPushRuntime.testResult=result?.runId?{
      merchantId,userId,runId:String(result.runId),
      providerAccepted:result.providerAccepted===true,
      state:String(result.state||'unknown'),
      deviceReport:['seen','not_seen','spam_warning'].includes(result.deviceReport)?result.deviceReport:null,
      previousReport:['seen','not_seen'].includes(result.previousReport)?result.previousReport:null,
      checkedAt:String(result.checkedAt||'')
    }:null;
    render();
    return Boolean(result?.runId);
  }finally{merchantPushRuntime.reportPending=false;render();}
}
async function merchantPushReportTestLive(report){
  if(!['seen','not_seen','spam_warning'].includes(report))throw new Error('Confirmação inválida.');
  if(merchantPushRuntime.testPending||merchantPushRuntime.reportPending)
    throw new Error('Aguarde a operação de teste em andamento.');
  const merchantId=String(merchantRuntime.merchant?.merchantId||'');
  const userId=String(merchantRuntime.session?.user?.id||'');
  const last=merchantPushStatus().testResult;
  if(!merchantReady()||!merchantPushRuntime.subscribed||!last?.runId||
    last.providerAccepted!==true||last.deviceReport)
    throw new Error('Consulte primeiro um teste aceito pelo provedor.');
  merchantPushRuntime.reportPending=true;
  render();
  try{
    const reg=await navigator.serviceWorker.getRegistration('./');
    const subscription=await reg?.pushManager?.getSubscription();
    if(!subscription?.endpoint)throw new Error('Inscrição não encontrada neste navegador.');
    const result=await merchantInvoke('merchant-push-self-test',{
      action:'report-display',merchantId,endpoint:subscription.endpoint,
      runId:last.runId,report
    });
    if(!merchantReady()||String(merchantRuntime.merchant?.merchantId||'')!==merchantId||
       String(merchantRuntime.session?.user?.id||'')!==userId)return false;
    if(result?.receiptKind!=='manual_user_report'||result?.deviceReport!==report)
      throw new Error('Confirmação não registrada pelo servidor.');
    if(merchantPushRuntime.testResult?.runId===last.runId)
      merchantPushRuntime.testResult.deviceReport=report;
    merchantPushRuntime.deviceHealth=null;
    render();
    return true;
  }finally{merchantPushRuntime.reportPending=false;render();}
}
async function merchantPushCorrectChromeWarningLive(){
 const actor=merchantPushActorKey();
 await merchantLoadPushDiagnostics();
 if(actor!==merchantPushActorKey())throw Error('A conta mudou antes de corrigir o relato.');
 return globalThis.merchantPushCorrectChromeWarningImpl();
}
async function merchantPushDisableLive(){
 if(merchantPushRuntime.togglePending)
  throw new Error('Aguarde a alteração das notificações terminar.');
 const merchantId=String(merchantRuntime.merchant?.merchantId||'');
 const userId=String(merchantRuntime.session?.user?.id||'');
 const epoch=Number(merchantRuntime.accessEpoch||0);
 const selected=String(merchantRuntime.selectedMerchantId||'');
 const current=()=>merchantReady()&&
  String(merchantRuntime.merchant?.merchantId||'')===merchantId&&
  String(merchantRuntime.session?.user?.id||'')===userId&&
  Number(merchantRuntime.accessEpoch||0)===epoch&&
  String(merchantRuntime.selectedMerchantId||'')===selected;
 if(!current()||!merchantId||!userId)
  throw new Error('Entre na revenda para revogar os alertas no servidor.');
 const token={merchantId,userId,epoch};
 merchantPushRuntime.toggleToken=token;
 merchantPushRuntime.togglePending=true;
 render();
 try{
  const reg=typeof navigator.serviceWorker==='undefined'?null:
   await navigator.serviceWorker.getRegistration('./');
  if(!current())throw new Error('A conta mudou durante a consulta dos alertas.');
  const subscription=reg?await reg.pushManager.getSubscription():null;
  if(!current())throw new Error('A conta mudou durante a consulta dos alertas.');
  if(!subscription){
   merchantPushRuntime.subscribed=false;
   render();return true;
  }
  let reply=null,remoteError=null;
  try{
   reply=await merchantInvoke('merchant-push-registration',{
    action:'unsubscribe',merchantId,endpoint:subscription.endpoint
   });
  }catch(error){remoteError=error;}
  if(!current())throw new Error('A conta mudou durante a revogação dos alertas.');
  const remote=reply?.ok===true&&reply.active===false;
  // Stop delivery locally even when the remote ACK is lost. Never report success.
  const local=await subscription.unsubscribe().catch(()=>false);
  if(!current())throw new Error('A conta mudou antes de concluir a revogação.');
  if(remote||local){
   merchantPushRuntime.subscribed=false;
   merchantPushRuntime.testResult=null;
   merchantPushRuntime.deviceHealth=null;
   merchantPushRuntime.healthError=null;
   render();
  }
  if(!remote)throw new Error(local
   ?'Alertas removidos deste aparelho, mas a revogação no servidor não foi confirmada.'
   :'Nem o servidor nem o navegador confirmaram a revogação dos alertas.');
  if(!local)
   throw new Error('Servidor revogado, mas o navegador não confirmou a exclusão. Verifique as notificações do aparelho.');
  return true;
 }finally{
  if(merchantPushRuntime.toggleToken===token&&
     Number(merchantRuntime.accessEpoch||0)===epoch&&
     String(merchantRuntime.session?.user?.id||'')===userId){
   merchantPushRuntime.toggleToken=null;
   merchantPushRuntime.togglePending=false;
   render();
  }
 }
}

function merchantOriginSafe(){
  if(['localhost','127.0.0.1'].includes(location.hostname))return true;
  const configured=String(globalThis.CHAMA_MERCHANT_ORIGIN||'').trim();
  return configured.length>0&&location.origin===configured;
}
function merchantPortalRequested(){return merchantRuntime.requested}
function merchantReady(){return merchantRuntime.requested&&merchantRuntime.status==='ready'}

async function merchantBackendInit(){
  if(!merchantRuntime.requested){
    merchantRuntime.status='disabled';
    return false;
  }
  if(!merchantOriginSafe()){
    merchantRuntime.status='unsafe-origin';
    merchantRuntime.error='O painel real da revenda exige uma origem dedicada e isolada.';
    return false;
  }
  if(['ready','no-access','unauthenticated'].includes(merchantRuntime.status)&&merchantRuntime.client)return merchantRuntime.status==='ready';
  merchantRuntime.status='loading';
  merchantRuntime.error=null;
  try{
    const callbackSession=captureSupabaseImplicitSessionFromUrl();

    const lib=await loadSupabaseBrowser();
    const client=lib.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
      auth:{
        persistSession:true,
        autoRefreshToken:true,
        detectSessionInUrl:true,
        storage:sessionStorage,
        storageKey:'chama-sg-merchant-auth-v1'
      },
      global:{fetch:chamaFetch}
    });
    merchantRuntime.client=client;

    let {data:{session},error}=await client.auth.getSession();

    if((error||!session?.access_token)&&callbackSession?.access_token&&callbackSession?.refresh_token){
      const restored=await client.auth.setSession({
        access_token:callbackSession.access_token,
        refresh_token:callbackSession.refresh_token
      });
      if(restored.error)throw restored.error;
      session=restored.data.session??null;
      error=null;
    }
    if(error)throw error;

    if(session?.access_token){
      clearSupabaseAuthFragment('merchant');
    }
    merchantRuntime.session=session??null;

    if(!session?.access_token){
      merchantRuntime.status='unauthenticated';
      return false;
    }

    if(session.user?.is_anonymous===true){
      await client.auth.signOut().catch(()=>{});
      merchantRuntime.session=null;
      merchantRuntime.status='unauthenticated';
      merchantRuntime.error='A área da revenda exige uma conta permanente.';
      return false;
    }

    await merchantRefresh({silent:true});
    if(merchantRuntime.status==='no-access'){
      // Auxiliary read cannot invalidate login.
      try{await merchantLoadOwnApplications()}catch(error){
        merchantRuntime.applicationFetchError=String(error?.message||error);
      }
    }
    return merchantRuntime.status==='ready';
  }catch(error){
    merchantRuntime.status='unavailable';
    merchantRuntime.error=String(error?.message||error||'Painel indisponível');
    return false;
  }
}

async function merchantAccessToken(){
  if(!merchantRuntime.client)throw new Error('Cliente da revenda indisponível');
  const {data:{session},error}=await merchantRuntime.client.auth.getSession();
  if(error||!session?.access_token)throw error||new Error('Sessão da revenda expirada');
  if(session.user?.is_anonymous===true)throw new Error('Conta permanente obrigatória');
  merchantRuntime.session=session;
  return session.access_token;
}

async function merchantInvoke(name,body={},options={}){
  const token=await merchantAccessToken();
  // A session can change while getSession awaits a refresh. For submissions
  // that carry a captured actor lease, refuse to send under the NEXT account.
  if(options.expectedUserId&&(
    String(merchantRuntime.session?.user?.id||'')!==String(options.expectedUserId)||
    merchantRuntime.accessEpoch!==options.expectedEpoch))
    throw Error('Sua conta mudou antes de enviar a solicitação.');
  const headers={
    'Content-Type':'application/json',
    'apikey':CHAMA_BACKEND.publishableKey,
    'Authorization':'Bearer '+token
  };
  if(options.idempotencyKey)headers['Idempotency-Key']=options.idempotencyKey;
  const response=await chamaFetch(CHAMA_BACKEND.url+'/functions/v1/'+encodeURIComponent(name),{
    method:'POST',
    headers,
    body:JSON.stringify(body),
    cache:'no-store'
  });
  let data=null;
  try{data=await response.json()}catch{}
  if(!response.ok){
    const err=new Error(data?.message||data?.error||('HTTP '+response.status));
    err.code=data?.error||'HTTP_'+response.status;
    err.status=response.status;
    err.data=data;
    throw err;
  }
  return data;
}

const MERCHANT_ENABLEMENT_CACHE_MS=3*60*1000;
function merchantClearEnablement(){
  merchantRuntime.enablementSeq++;
  merchantRuntime.enablement=null;
  merchantRuntime.enablementLoading=false;
  merchantRuntime.enablementError=null;
  merchantRuntime.enablementFetchedAt=0;
}
async function merchantLoadEnablement({force=false}={}){
  const merchant=merchantRuntime.merchant;
  const merchantId=String(merchant?.merchantId||'');
  const userId=String(merchantRuntime.session?.user?.id||'');
  if(!merchantReady()||!['owner','manager'].includes(String(merchant?.memberRole||''))||!merchantId||!userId)return null;
  if(merchantRuntime.enablementLoading)return null;
  if(!force&&merchantRuntime.enablementFetchedAt&&Date.now()-merchantRuntime.enablementFetchedAt<MERCHANT_ENABLEMENT_CACHE_MS)return merchantRuntime.enablement;
  const attemptSeq=++merchantRuntime.enablementSeq;
  merchantRuntime.enablementLoading=true;
  merchantRuntime.enablementFetchedAt=Date.now();
  merchantRuntime.enablementError=null;
  try{
    const response=await merchantInvoke('merchant-ops',{merchantId,action:'enablement'});
    if(attemptSeq!==merchantRuntime.enablementSeq||!merchantReady()||String(merchantRuntime.session?.user?.id||'')!==userId
      ||String(merchantRuntime.merchant?.merchantId||'')!==merchantId)return null;
    if(response?.readOnly!==true||response.source!=='market_city_offer_scope'
      ||response.merchantId!==merchantId||response.diagnostic?.merchant_id!==merchantId
      ||!Array.isArray(response.diagnostic?.checks)){
      throw new Error('O diagnóstico não corresponde à revenda selecionada');
    }
    merchantRuntime.enablement=response.diagnostic;
    return response.diagnostic;
  }catch(error){
    if(attemptSeq===merchantRuntime.enablementSeq&&merchantReady()&&String(merchantRuntime.session?.user?.id||'')===userId
       &&String(merchantRuntime.merchant?.merchantId||'')===merchantId){
      merchantRuntime.enablementError=String(error?.message||error);
    }
    return null;
  }finally{
    if(attemptSeq===merchantRuntime.enablementSeq){
      merchantRuntime.enablementLoading=false;
      if(merchantReady())render();
    }
  }
}
function merchantEnablementAfterChange(){
  if(merchantReady()&&['owner','manager'].includes(String(merchantRuntime.merchant?.memberRole||'')))
    queueMicrotask(()=>merchantLoadEnablement({force:true}).catch(()=>{}));
}

async function merchantLoadOwnApplications(){
  const userId=String(merchantRuntime.session?.user?.id||'');
  if(!merchantRuntime.session?.access_token||!userId)return [];
  const epoch=merchantRuntime.accessEpoch;
  const result=await merchantInvoke('submit-merchant-application',{action:'my-applications'});
  if(epoch!==merchantRuntime.accessEpoch||
     userId!==String(merchantRuntime.session?.user?.id||'')||
     !['ready','no-access'].includes(merchantRuntime.status))return [];
  merchantRuntime.ownApplications=Array.isArray(result?.applications)?result.applications:[];
  merchantRuntime.ownApplicationsLoaded=true;
  merchantRuntime.applicationFetchError=null;
  return merchantRuntime.ownApplications;
}
function merchantOwnApplicationForInvite(){
  const all=merchantRuntime.ownApplications||[];
  const hinted=globalThis.merchantProspectInviteDetails?.();
  const cnpj=String(hinted?.cnpj||'').replace(/\D/g,'');
  if(cnpj)return all.find(x=>String(x.cnpj||'').replace(/\D/g,'')===cnpj)||null;
  const selected=String(merchantRuntime.selectedApplicationId||'');
  return all.find(x=>String(x.id||'')===selected)||all[0]||null;
}

async function merchantSendLogin(email){
  if(!merchantRuntime.client)await merchantBackendInit();
  const value=String(email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error('Informe um e-mail válido');
  const redirect=new URL(location.origin+location.pathname);
  redirect.searchParams.set('merchant','1');
  if(typeof route==='function'&&route()==='merchant-join')
    redirect.searchParams.set('signup','1');
  merchantPilotInviteToken();
  redirect.hash='';
  if(!globalThis.chamaTurnstile?.challenge)throw new Error('Proteção anti-bot indisponível');
  const captchaToken=await globalThis.chamaTurnstile.challenge('merchant_login');
  const {error}=await merchantRuntime.client.auth.signInWithOtp({
    email:value,
    options:{emailRedirectTo:redirect.toString(),shouldCreateUser:true,captchaToken}
  });
  if(error)throw error;
  merchantRuntime.notice='Enviamos um link de acesso para '+value+'. Abra-o neste navegador.';
  merchantRuntime.status='unauthenticated';
  render();
}

function merchantOfflineGuard(denied){
  const u=merchantRuntime.session?.user?.id,m=merchantRuntime.merchant?.merchantId||merchantRuntime.selectedMerchantId;
  if(u&&m)localStorage[denied?'setItem':'removeItem']('tamao-offline-denied:'+u+':'+m,'1');
}
// Invalidate protected data when merchant access changes.
function merchantClearProtectedSnapshot(){
  merchantRuntime.accessEpoch=(merchantRuntime.accessEpoch||0)+1;
  globalThis.merchantClearQuickDrafts?.();
  merchantPushRuntime.toggleToken=null;
  merchantPushRuntime.togglePending=false;
  merchantPushRuntime.checkToken=null;
  merchantPushRuntime.checking=false;
  merchantRuntime.actionPending=false;
  globalThis.merchantHistoryRequestId=(globalThis.merchantHistoryRequestId||0)+1;
  globalThis.merchantCatalogHistoryState=null;
  merchantClearEnablement();
  merchantRuntime.merchant=null;
  merchantRuntime.memberships=[];
  merchantRuntime.ownApplications=[];
  merchantRuntime.ownApplicationsLoaded=false;
  merchantRuntime.applicationFetchError=null;
  merchantRuntime.selectedApplicationId=null;
  merchantRuntime.newApplicationMode=false;
  merchantRuntime.deliveryTeam=[];
  merchantRuntime.team=null;
  merchantRuntime.teamLoading=false;
  merchantRuntime.catalog=[];
  merchantRuntime.availableProducts=[];
  merchantRuntime.billing=null;
  merchantRuntime.receivingAccount=null;
  merchantRuntime.receivingAccounts=[];
  merchantRuntime.paymentProviders=[];
  merchantRuntime.paymentRoutes=[];
  merchantRuntime.paymentRouteVersion=1;
  merchantRuntime.orders=[];
  merchantRuntime.recentClosedDeliveries=[];
  merchantRuntime.supportSummary=null;
  merchantRuntime.lastSyncAt=null;
  merchantRuntime.heartbeatError=null;
  merchantAlerts.knownOrderIds=new Set();
  merchantPushRuntime.checked=false;
  merchantPushRuntime.available=false;
  merchantPushRuntime.publicKey=null;
  merchantPushRuntime.subscribed=false;
  merchantPushRuntime.merchantId=null;
  merchantPushRuntime.diagnostic=null;
  merchantPushRuntime.deviceHealth=null;
  merchantPushRuntime.healthError=null;
  merchantPushRuntime.testResult=null;
}
async function merchantSignOut(){
  const signOutEpoch=++merchantRuntime.accessEpoch;
  merchantPushRuntime.toggleToken=null;
  merchantPushRuntime.togglePending=false;
  merchantRuntime.refreshSeq++;
  merchantRuntime.actionPending=true;
  merchantOfflineGuard(true);
  if(merchantPushRuntime.subscribed)await merchantPushDisableLive().catch(()=>{});
  if(signOutEpoch!==merchantRuntime.accessEpoch)return;
  merchantRuntime.nextRecoveryAt=0;
  merchantRuntime.recoveryFailures=0;
  merchantClearProtectedSnapshot();
  if(merchantRuntime.client)await merchantRuntime.client.auth.signOut().catch(()=>{});
  merchantRuntime.session=null;
  merchantRuntime.selectedMerchantId=null;
  localStorage.removeItem('chama-merchant-selected-v1');
  merchantRuntime.status='unauthenticated';
  merchantRuntime.error=null;
  merchantRuntime.notice=null;
  merchantRuntime.lastPollAt=0;
  merchantRuntime.accessReason=null;
  render();
}

async function merchantRefresh({silent=false,recoverSelection=true}={}){
  if(!merchantRuntime.client)return null;
  const seq=++merchantRuntime.refreshSeq;
  if(!silent)render();
  try{
    const body={};
    if(merchantRuntime.selectedMerchantId)body.merchantId=merchantRuntime.selectedMerchantId;
    const data=await merchantInvoke('merchant-orders',body);
    if(seq!==merchantRuntime.refreshSeq)return data;
    const previousMerchantId=String(merchantRuntime.merchant?.merchantId||'');
    const previousRole=String(merchantRuntime.merchant?.memberRole||'');
    if(previousMerchantId&&(
      previousMerchantId!==String(data.merchant?.merchantId||'')||
      previousRole!==String(data.merchant?.memberRole||'')))merchantClearProtectedSnapshot();
    merchantRuntime.merchant=data.merchant??null;
    if(previousMerchantId!==String(merchantRuntime.merchant?.merchantId||''))merchantClearEnablement();
    merchantRuntime.memberships=data.memberships??[];
    merchantRuntime.deliveryTeam=data.deliveryTeam??[];
    merchantRuntime.catalog=data.catalog??[];
    merchantRuntime.availableProducts=data.availableProducts??[];
    const previousBilling=merchantRuntime.billing;
    merchantRuntime.billing=data.billing??null;
    globalThis.merchantRestoreBillingPix?.(previousBilling);
    merchantRuntime.receivingAccount=data.receivingAccount??null;
    merchantRuntime.receivingAccounts=Array.isArray(data.receivingAccounts)?data.receivingAccounts:[];
    merchantRuntime.paymentProviders=Array.isArray(data.paymentProviders)?data.paymentProviders:[];
    merchantRuntime.paymentRoutes=Array.isArray(data.paymentRoutes)?data.paymentRoutes:[];
    merchantRuntime.paymentRouteVersion=Number(data.paymentRouteVersion||1);
    merchantRuntime.orders=data.orders??[];
    // Terminal proof stays bound to a fresh driver response.
    merchantRuntime.recentClosedDeliveries=data.merchant?.memberRole==='driver'&&
      Array.isArray(data.recentClosedDeliveries)?data.recentClosedDeliveries:[];
    merchantRuntime.supportSummary=data.supportSummary??null;
    merchantProcessOrderAlerts(merchantRuntime.orders,merchantRuntime.merchant);
    merchantRuntime.selectedMerchantId=data.merchant?.merchantId??merchantRuntime.selectedMerchantId;
    if(merchantRuntime.selectedMerchantId)localStorage.setItem('chama-merchant-selected-v1',merchantRuntime.selectedMerchantId);
    merchantRuntime.status='ready';
    merchantOfflineGuard(data.merchant?.memberRole!=='driver');
    merchantRuntime.error=null;
    merchantRuntime.accessReason=null;
    merchantRuntime.recoveryFailures=0;
    merchantRuntime.nextRecoveryAt=0;
    merchantRuntime.lastSyncAt=new Date().toISOString();
    if(!merchantPushRuntime.checked&&!merchantPushRuntime.checking)
      queueMicrotask(()=>merchantPushCheckLive().catch(()=>{}));
    if(['owner','manager'].includes(String(merchantRuntime.merchant?.memberRole||''))&&!merchantRuntime.enablementFetchedAt)
      queueMicrotask(()=>merchantLoadEnablement().catch(()=>{}));
    return data;
  }catch(error){
    if(seq!==merchantRuntime.refreshSeq)return null;
    const staleSelected=Boolean(merchantRuntime.selectedMerchantId)
      && error?.status===403
      && ['MERCHANT_ACCESS_DENIED','MERCHANT_ROLE_NOT_ENABLED'].includes(error?.code);
    if(staleSelected&&recoverSelection){
      merchantOfflineGuard(true);
      merchantClearProtectedSnapshot();
      merchantRuntime.status='loading';
      merchantRuntime.selectedMerchantId=null;
      localStorage.removeItem('chama-merchant-selected-v1');
      return merchantRefresh({silent:true,recoverSelection:false});
    }
    if(
      error?.code==='NO_MERCHANT_ACCESS'
      || error?.status===403&&['MERCHANT_ACCESS_DENIED','MERCHANT_ROLE_NOT_ENABLED'].includes(error?.code)
    ){
      merchantOfflineGuard(true);
      merchantClearProtectedSnapshot();
      merchantRuntime.status='no-access';
      merchantRuntime.error=null;
      merchantRuntime.accessReason=error?.code||'NO_MERCHANT_ACCESS';
      return null;
    }
    if(error?.status===401||error?.message==='Sessão da revenda expirada'||error?.message==='Conta permanente obrigatória'){
      merchantOfflineGuard(true);
      merchantClearProtectedSnapshot();
      merchantRuntime.status='unauthenticated';
      merchantRuntime.session=null;
      merchantRuntime.error='Sua sessão expirou. Entre novamente.';
      merchantRuntime.accessReason=null;
      return null;
    }
    merchantRuntime.status='unavailable';
    merchantRuntime.error=String(error?.message||error);
    throw error;
  }finally{
    if(!silent)render();
  }
}

async function merchantSelectLive(merchantId){
  const switchEpoch=++merchantRuntime.accessEpoch;
  merchantPushRuntime.toggleToken=null;
  merchantPushRuntime.togglePending=false;
  merchantRuntime.refreshSeq++;
  merchantRuntime.actionPending=true;
  if(merchantPushRuntime.subscribed)await merchantPushDisableLive().catch(()=>{});
  if(switchEpoch!==merchantRuntime.accessEpoch)return;
  merchantOfflineGuard(true);
  merchantClearProtectedSnapshot();
  merchantRuntime.status='loading';
  merchantRuntime.selectedMerchantId=String(merchantId||'')||null;
  if(merchantRuntime.selectedMerchantId){
    localStorage.setItem('chama-merchant-selected-v1',merchantRuntime.selectedMerchantId);
  }else{
    localStorage.removeItem('chama-merchant-selected-v1');
  }
  await merchantRefresh();
}

// A server ACK is not permission to use stale action buttons; rescue differs from success.

// Server rechecks role, order version and transition despite UI guards.
function merchantVerifiedActionOrder(orderId,{action='',now=Date.now()}={}){
  const rt=merchantRuntime;
  const merchantId=String(rt?.merchant?.merchantId||'');
  if(rt?.status!=='ready'||!merchantId){
    throw new Error('Sua operação precisa ser atualizada antes de agir no pedido.');
  }
  const selected=String(rt.selectedMerchantId||'');
  if(selected&&selected!==merchantId){
    throw new Error('A revenda selecionada mudou. Atualize os pedidos antes de continuar.');
  }
  const seen=Date.parse(String(rt.lastSyncAt||''));
  if(!Number.isFinite(seen)||seen>now+60000||now-seen>120000){
    throw new Error('A lista de pedidos precisa ser atualizada antes desta ação.');
  }
  const order=(Array.isArray(rt.orders)?rt.orders:[]).find(o=>o?.orderId===orderId);
  if(!order)throw new Error('Pedido não encontrado nesta revenda. Atualize os pedidos.');
  // Deny expired offer actions even in an outdated tab.
  if(['accept','reject'].includes(action)){
    const raw=String(order.offerExpiresAt||'');
    const deadline=Date.parse(raw);
    if(String(order.status||'')!=='OFFERED_TO_MERCHANT'||
       !/^20\d\d-\d\d-\d\dT/.test(raw)||
       !Number.isFinite(deadline)||deadline<=now+1000){
      throw new Error('O prazo de resposta não está válido. Atualize os pedidos.');
    }
  }
  // Deny stale stage transitions before RPC.
  const permittedStatuses={
    dispatch:['PREPARING','AT_RISK'],
    arriving:['OUT_FOR_DELIVERY'],
    'cannot-fulfill':['PREPARING','AT_RISK'],
    'assign-delivery':['PREPARING','AT_RISK'],
    'complete-delivery':['ARRIVING']
  };
  if(Object.prototype.hasOwnProperty.call(permittedStatuses,action)
     &&!permittedStatuses[action].includes(String(order.status||''))){
    throw new Error('O pedido mudou de etapa. Atualize os pedidos antes de agir.');
  }
  if(!Number.isSafeInteger(order.version)||order.version<1){
    throw new Error('A versão do pedido não está confirmada. Atualize os pedidos.');
  }
  return order;
}

// One confirmation boundary for every merchant order mutation, including PIN delivery.
async function merchantScopedOrderMutation(scope,action,orderId,invoke,annotateError){
  merchantRuntime.actionPending=true;
  merchantRuntime.error=null;
  render();
  try{
    const result=await invoke();
    if(!merchantOrderActionScopeMatches(scope))throw merchantOrderActionScopeLost();
    await merchantRefreshAfterConfirmedMutation(result,{action,orderId,scope});
    if(!merchantOrderActionScopeMatches(scope,{requireReady:false}))
      throw merchantOrderActionScopeLost();
    return result;
  }catch(error){
    if(annotateError)annotateError(error);
    if(merchantOrderActionScopeMatches(scope,{requireReady:false})){
      merchantRuntime.error=String(error?.message||error);
      try{await merchantRefresh({silent:true})}catch{}
    }
    throw error;
  }finally{
    if(merchantOrderActionScopeMatches(scope,{requireReady:false})){
      merchantRuntime.actionPending=false;
      render();
    }
  }
}

async function merchantPerformAction(orderId,action,reason='other_operational'){
  if(merchantRuntime.actionPending)return;
  const order=merchantVerifiedActionOrder(orderId,{action});
  const scope=merchantOrderActionScope(),idempotencyKey=liveIdempotency('merchant-action');
  const body={orderId,action,expectedVersion:order.version};
  if(action==='cannot-fulfill')body.reason=reason;
  return merchantScopedOrderMutation(scope,action,orderId,
    ()=>retryAmbiguousOnce(()=>merchantInvoke('merchant-action',body,{idempotencyKey})));
}

async function merchantTeamLoadLive({silent=false}={}){
  const merchantId=String(merchantRuntime.merchant?.merchantId||'');
  const userId=String(merchantRuntime.session?.user?.id||'');
  if(!merchantId||!userId||!merchantReady())throw new Error('Revenda não selecionada');
  if(!['owner','manager'].includes(String(merchantRuntime.merchant?.memberRole||''))){
    throw new Error('Seu papel não pode gerenciar a equipe');
  }
  const epoch=merchantRuntime.accessEpoch;
  merchantRuntime.teamLoading=true;
  if(!silent)render();
  try{
    const data=await merchantInvoke('merchant-team',{merchantId,action:'list'});
    if(epoch!==merchantRuntime.accessEpoch||!merchantReady()||
       String(merchantRuntime.session?.user?.id||'')!==userId||
       String(merchantRuntime.merchant?.merchantId||'')!==merchantId||
       !['owner','manager'].includes(String(merchantRuntime.merchant?.memberRole||''))){
      throw new Error('O acesso à revenda mudou. Atualize a equipe.');
    }
    merchantRuntime.team=data??{actorRole:null,members:[],pendingInvites:[]};
    return merchantRuntime.team;
  }finally{
    if(epoch===merchantRuntime.accessEpoch){
      merchantRuntime.teamLoading=false;
      if(!silent)render();
    }
  }
}

// Lazy merchant-only operations: do not inflate first-render JS in the
// partner portal. The script shares this exact release SHA and server gates.
let merchantMutationLoader=null;
function merchantMutationScopeKey(){
 const rt=merchantRuntime;
 return [rt.session?.user?.id||'',rt.merchant?.merchantId||'',rt.accessEpoch].join(':');
}
async function merchantLoadMutations(){
 if(globalThis.merchantCatalogMutateImpl&&globalThis.merchantTeamMutateImpl&&
    globalThis.merchantOnlineMutateImpl&&globalThis.merchantPaymentRoutesMutateImpl&&
    globalThis.merchantConfigSettingsMutateImpl&&
    globalThis.merchantProviderConnectImpl&&
    globalThis.merchantMemberProfileMutateImpl)return;
 if(merchantMutationLoader)return merchantMutationLoader;
 merchantMutationLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const src=document.querySelector('script[src*="/js/merchant.js"]')?.src||'';
  let version='';
  try{version=new URL(src,location.href).searchParams.get('v')||''}catch{}
  script.src='./js/merchant-mutations.js'+
   (/^[A-Za-z0-9._-]{1,120}$/.test(version)?'?v='+encodeURIComponent(version):'');
  script.onload=()=>{
   if(globalThis.merchantCatalogMutateImpl&&globalThis.merchantTeamMutateImpl&&
      globalThis.merchantOnlineMutateImpl&&globalThis.merchantPaymentRoutesMutateImpl&&
    globalThis.merchantConfigSettingsMutateImpl&&
      globalThis.merchantProviderConnectImpl&&
      globalThis.merchantMemberProfileMutateImpl)resolve();
   else{merchantMutationLoader=null;reject(Error('Operações da revenda indisponíveis.'));}
  };
  script.onerror=()=>{
   merchantMutationLoader=null;
   reject(Error('Não foi possível carregar as operações da revenda.'));
  };
  document.head.appendChild(script);
 });
 return merchantMutationLoader;
}
async function merchantTeamMutateLive(action,payload={}){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de alterar a equipe.');
 return globalThis.merchantTeamMutateImpl(action,payload);
}

async function merchantTeamInviteLive(email,memberRole,displayName){
  const normalizedEmail=String(email||'').trim().toLowerCase();
  const role=String(memberRole||'').trim().toLowerCase();
  const name=String(displayName||'').trim().replace(/\s+/g,' ');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail))throw new Error('Informe um e-mail válido');
  if(!['manager','operator','driver'].includes(role))throw new Error('Papel de equipe inválido');
  if(name&&name.length>60)throw new Error('Nome operacional muito longo');
  return merchantTeamMutateLive('invite',{
    email:normalizedEmail,
    memberRole:role,
    displayName:name||null
  });
}

async function merchantTeamRevokeMemberLive(targetUserId){
  return merchantTeamMutateLive('revoke-member',{targetUserId:String(targetUserId||'')});
}

async function merchantTeamRevokeInviteLive(inviteId){
  return merchantTeamMutateLive('revoke-invite',{inviteId:String(inviteId||'')});
}

async function merchantOpenTeam(){
  try{
    await merchantTeamLoadLive({silent:true});
    go('merchant-team');
  }catch(error){
    toast(String(error?.message||error));
  }
}

async function merchantAssignDeliveryLive(orderId,deliveryUserId){
  if(merchantRuntime.actionPending)return;
  const order=merchantVerifiedActionOrder(orderId,{action:'assign-delivery'});
  if(!deliveryUserId)throw new Error('Escolha um responsável pela entrega');
  const scope=merchantOrderActionScope(),idempotencyKey=liveIdempotency('merchant-action');
  return merchantScopedOrderMutation(scope,'assign-delivery',orderId,
    ()=>retryAmbiguousOnce(()=>merchantInvoke('merchant-action',{
      orderId,action:'assign-delivery',expectedVersion:order.version,
      deliveryUserId:String(deliveryUserId)
    },{idempotencyKey})));
}

async function merchantUpdateMemberProfileLive(displayName){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou revenda mudou antes de atualizar seu perfil.');
 return globalThis.merchantMemberProfileMutateImpl(displayName);
}

async function merchantCompleteDeliveryLive(orderId,pin,paymentConfirmed,resumeIdempotencyKey){
  if(merchantRuntime.actionPending)return;
  const order=merchantVerifiedActionOrder(orderId,{action:'complete-delivery'});
  if(paymentConfirmed!==true)throw new Error('Confirme o recebimento do pagamento');
  if(!/^\d{4}$/.test(String(pin||'')))throw new Error('Informe o PIN de 4 dígitos');
  const scope=merchantOrderActionScope(),idempotencyKey=liveIdempotency('complete-delivery');
  const retryKey=/^complete-delivery:[\w-]{16,96}$/.test(resumeIdempotencyKey||'')
    ?resumeIdempotencyKey:idempotencyKey;
  return merchantScopedOrderMutation(scope,'complete-delivery',orderId,
    async()=>{
      const result=await retryAmbiguousOnce(()=>merchantInvoke('complete-delivery',{
        orderId,pin:String(pin),expectedVersion:order.version,paymentConfirmed:true
      },{idempotencyKey:retryKey}));
      if(result?.ok===false)
        throw Object.assign(new Error(result.error==='PIN_LOCKED'?'PIN bloqueado. Abra suporte.':'PIN incorreto.'),{code:result.error});
      return result;
    },
    error=>{if(error&&typeof error==='object')error.deliveryIdempotencyKey=retryKey;});
}

async function merchantPaymentConnectLive(provider='mercadopago',action='status'){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou revenda mudou antes de gerenciar o recebimento.');
 return globalThis.merchantProviderConnectImpl(provider,action);
}

async function merchantUpdatePaymentRoutesLive(routes,reason='Atualização das formas de recebimento'){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar as formas de recebimento.');
 return globalThis.merchantPaymentRoutesMutateImpl(routes,reason);
}

// Partner finance checks are loaded only after a financial action is chosen.
let merchantBillingFlowLoader=null;
function merchantBillingScope(){
  return [merchantRuntime.session?.user?.id||'',
    merchantRuntime.merchant?.merchantId||'',
    merchantRuntime.accessEpoch].join(':');
}
async function merchantLoadBillingFlow(){
  if(globalThis.merchantBillingRequestImpl&&globalThis.merchantCreateBillingPixImpl)return;
  if(merchantBillingFlowLoader)return merchantBillingFlowLoader;
  merchantBillingFlowLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const src=document.querySelector('script[src*="/js/merchant.js"]')?.src||'';
    let version='';
    try{version=new URL(src,location.href).searchParams.get('v')||''}catch{}
    script.src='./js/merchant-billing-flow.js'+
      (/^[A-Za-z0-9._-]{1,120}$/.test(version)?'?v='+encodeURIComponent(version):'');
    script.onload=()=>{
      if(globalThis.merchantBillingRequestImpl&&globalThis.merchantCreateBillingPixImpl)resolve();
      else{merchantBillingFlowLoader=null;reject(new Error('Módulo financeiro indisponível.'));}
    };
    script.onerror=()=>{merchantBillingFlowLoader=null;reject(new Error('Não foi possível carregar a conferência financeira.'));};
    document.head.appendChild(script);
  });
  return merchantBillingFlowLoader;
}
async function merchantBillingRequestLive(action,payload={}){
  const scope=merchantBillingScope();
  await merchantLoadBillingFlow();
  if(scope!==merchantBillingScope())throw new Error('O acesso da revenda mudou. Confira antes de repetir.');
  return globalThis.merchantBillingRequestImpl(action,payload);
}
async function merchantCreateBillingPixLive({planKey=null,statementId=null,refundRecoveryId=null}={}){
  const scope=merchantBillingScope();
  await merchantLoadBillingFlow();
  if(scope!==merchantBillingScope())throw new Error('O acesso da revenda mudou. Confira antes de gerar Pix.');
  return globalThis.merchantCreateBillingPixImpl({planKey,statementId,refundRecoveryId});
}

async function merchantRequestBillingPackageLive(planKey,reference){
  const plan=String(planKey||'').trim().toLowerCase();
  const ref=String(reference||'').trim().replace(/\s+/g,' ');
  if(!/^[a-z][a-z0-9_]{1,39}$/.test(plan))throw new Error('Pacote de crédito inválido');
  if(ref.length<3||ref.length>240)throw new Error('Informe a referência do pagamento');
  return merchantBillingRequestLive('request-billing-package',{planKey:plan,reference:ref});
}

async function merchantNotifyBillingPaymentLive(statementId,reference){
  const id=String(statementId||'').trim();
  const ref=String(reference||'').trim().replace(/\s+/g,' ');
  if(!id)throw new Error('Fechamento diário inválido');
  if(ref.length<3||ref.length>240)throw new Error('Informe a referência do pagamento');
  return merchantBillingRequestLive('notify-billing-payment',{statementId:id,reference:ref});
}

async function merchantNotifyRefundRecoveryPaidLive(refundRecoveryId,reference){
  const id=String(refundRecoveryId||'').trim();
  const ref=String(reference||'').trim().replace(/\s+/g,' ');
  if(!id)throw new Error('Obrigação de recuperação inválida');
  if(ref.length<3||ref.length>240)throw new Error('Informe a referência do pagamento');
  return merchantBillingRequestLive(
    'notify-refund-recovery-payment',
    {refundRecoveryId:id,reference:ref}
  );
}

async function merchantCancelBillingRequestLive(paymentRequestId){
  const id=String(paymentRequestId||'').trim();
  if(!id)throw new Error('Solicitação financeira inválida');
  return merchantBillingRequestLive('cancel-billing-request',{paymentRequestId:id});
}

async function merchantSetOnlineLive(online){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de alterar a disponibilidade.');
 return globalThis.merchantOnlineMutateImpl(online);
}

// V1.280 — read-only, authenticated history; no browser access to the protected table.
async function merchantCatalogHistoryLive(merchantId){
  const current=merchantRuntime.merchant;
  if(!current||String(current.merchantId||'')!==String(merchantId||'')||
     !['owner','manager'].includes(String(current.memberRole||''))){
    throw new Error('Histórico disponível somente ao proprietário ou gerente da revenda.');
  }
  const data=await merchantInvoke('merchant-ops',{merchantId,action:'catalog-history'});
  if(data?.source!=='merchant_catalog_history_v1_280'||
     data?.merchantId!==merchantId||data?.readOnly!==true||!Array.isArray(data.events)){
    throw new Error('Histórico não confirmado. Atualize e tente novamente.');
  }
  return data.events.slice(0,30);
}

async function merchantCatalogHistoryPageLive(merchantId,options={}){
  const current=merchantRuntime.merchant;
  if(!current||String(current.merchantId||'')!==String(merchantId||'')||
     !['owner','manager'].includes(String(current.memberRole||''))){
    throw new Error('Histórico disponível somente ao proprietário ou gerente da revenda.');
  }
  const productCode=String(options.productCode||'').trim().toUpperCase();
  if(productCode&&!/^[A-Z][A-Z0-9_]{1,31}$/.test(productCode)){
    throw new Error('Produto inválido para consulta.');
  }
  const beforeId=options.beforeId==null?null:options.beforeId;
  if(beforeId!==null&&(!Number.isSafeInteger(beforeId)||beforeId<=0)){
    throw new Error('Página inválida. Atualize o histórico.');
  }
  const payload={merchantId,action:'catalog-history'};
  if(productCode)payload.productCode=productCode;
  if(beforeId!==null)payload.beforeId=beforeId;
  const data=await merchantInvoke('merchant-catalog-history',payload);
  if(data?.source!=='merchant_catalog_history_v1_280'||
     data?.merchantId!==merchantId||data?.readOnly!==true||
     data?.productCode!==productCode||!Array.isArray(data.events)||
     data.events.length>30||typeof data.hasMore!=='boolean'||
     (data.hasMore&&(!Number.isSafeInteger(data.nextBeforeId)||data.nextBeforeId<=0))){
    throw new Error('Histórico não confirmado. Atualize e tente novamente.');
  }
  return {events:data.events,productCode,hasMore:data.hasMore,
    nextBeforeId:data.hasMore?data.nextBeforeId:null};
}

async function merchantUpdateProductLive(productCode,priceCents,availableStock,active=true,pricing={}){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar o catálogo.');
 return globalThis.merchantCatalogMutateImpl(productCode,priceCents,availableStock,active,pricing);
}

async function merchantConfigMutation(action,payload={}){
  const merchantId=merchantRuntime.merchant?.merchantId;
  if(!merchantId)throw new Error('Revenda não selecionada');
  let expectedUpdatedAt=String(merchantRuntime.merchant?.configUpdatedAt||'').trim();
  if(!expectedUpdatedAt){
    await merchantRefresh({silent:true});
    expectedUpdatedAt=String(merchantRuntime.merchant?.configUpdatedAt||'').trim();
  }
  if(!expectedUpdatedAt)throw Object.assign(new Error('Atualize o painel antes de salvar a configuração'),{code:'CONFIG_VERSION_REQUIRED'});

  const idempotencyKey=liveIdempotency('merchant-config');
  try{
    return await retryAmbiguousOnce(()=>merchantInvoke('merchant-ops',{
      merchantId,
      action,
      expectedUpdatedAt,
      ...payload
    },{idempotencyKey}));
  }catch(error){
    if(['CONFIG_VERSION_CONFLICT','CONFIG_VERSION_REQUIRED'].includes(String(error?.code||''))){
      await merchantRefresh({silent:true});
    }
    throw error;
  }
}

async function merchantUpdateLogisticsLive(deliveryFeeCents,baseEtaMinutes,acceptsCitywide){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar a entrega.');
 return globalThis.merchantConfigSettingsMutateImpl('update-logistics',{
  deliveryFeeCents:Number(deliveryFeeCents),
  baseEtaMinutes:Number(baseEtaMinutes),
  acceptsCitywide:acceptsCitywide===true
 });
}

async function merchantUpdateCapacityLive(maxActiveOrders){
 const capacity=Number(maxActiveOrders);
 if(!Number.isInteger(capacity)||capacity<1||capacity>100)
  throw Error('Capacidade precisa ficar entre 1 e 100 pedidos.');
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar a capacidade.');
 return globalThis.merchantConfigSettingsMutateImpl('update-capacity',{
  maxActiveOrders:capacity
 });
}

async function merchantUpdateSchedulingLive(acceptsScheduledOrders){
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar o agendamento.');
 return globalThis.merchantConfigSettingsMutateImpl('update-scheduling',{
  acceptsScheduledOrders:acceptsScheduledOrders===true
 });
}

async function merchantUpdatePaymentMethodsLive(methods){
 const payload={pix:methods?.pix===true,card:methods?.card===true,cash:methods?.cash===true};
 if(!Object.values(payload).some(Boolean))throw Error('Ative pelo menos uma forma de pagamento.');
 const scope=merchantMutationScopeKey();
 await merchantLoadMutations();
 if(scope!==merchantMutationScopeKey())
  throw Error('A conta ou a revenda mudou antes de salvar pagamentos.');
 return globalThis.merchantConfigSettingsMutateImpl('update-payment-methods',payload);
}

function merchantPilotInviteErrorMessage(error){
  const raw=String(error?.message||error?.details||error?.hint||error||'');
  if(raw.includes('PILOT_INVITE_EXPIRED'))return 'Este convite de parceiro expirou. Solicite um novo link.';
  if(raw.includes('PILOT_INVITE_REVOKED'))return 'Este convite de parceiro foi revogado.';
  if(raw.includes('PILOT_INVITE_ALREADY_CLAIMED'))return 'Este convite de parceiro já foi usado por outra conta.';
  if(raw.includes('PILOT_PARTNER_ALREADY_CONVERTED'))return 'Este parceiro já foi convertido em revenda.';
  if(raw.includes('APPLICATION_PILOT_LINK_CONFLICT'))return 'Este cadastro já está ligado a outro convite de parceiro.';
  if(raw.includes('INVALID_PILOT_INVITE'))return 'Convite de parceiro inválido.';
  return raw||'Não foi possível vincular o convite de parceiro';
}

async function merchantClaimPilotInviteLive(applicationId,pilotInviteToken){
  if(!merchantRuntime.client)throw new Error('Cliente da revenda indisponível');
  const actor=String(merchantRuntime.session?.user?.id||''),epoch=merchantRuntime.accessEpoch;
  if(!actor)throw Error('Entre na conta responsável pelo cadastro antes de vincular o convite.');
  const same=()=>merchantRuntime.accessEpoch===epoch&&
    String(merchantRuntime.session?.user?.id||'')===actor;
  const application=String(applicationId||'').trim();
  const token=String(pilotInviteToken||'').trim();
  if(!application||!/^[A-Za-z0-9_-]{20,240}$/.test(token))return null;
  const {data,error}=await merchantRuntime.client.rpc('claim_my_pilot_partner_invite',{
    p_application_id:application,
    p_token:token
  });
  if(!same())throw Error('A conta mudou durante o vínculo do convite.');
  if(error){
    const raw=String(error?.message||error?.details||error?.hint||error||'');
    if(
      raw.includes('PILOT_INVITE_EXPIRED')
      ||raw.includes('PILOT_INVITE_REVOKED')
      ||raw.includes('PILOT_INVITE_ALREADY_CLAIMED')
      ||raw.includes('INVALID_PILOT_INVITE')
    )if(same())clearMerchantPilotInviteToken();
    throw new Error(merchantPilotInviteErrorMessage(error));
  }
  if(!same())throw Error('A conta mudou durante a confirmação do convite.');
  clearMerchantPilotInviteToken();
  return data??null;
}

async function merchantSubmitApplicationLive(payload){
 const rt=merchantRuntime;
 const actor=String(rt.session?.user?.id||'');
 const epoch=rt.accessEpoch;
 if(!rt.session?.access_token||!actor)
  throw Error('Entre com seu e-mail antes de enviar o cadastro');
 if(!['no-access','ready'].includes(rt.status))
  throw Error('Atualize a sessão da revenda antes de enviar o cadastro.');
 if(rt.actionPending)throw Error('Aguarde a solicitação anterior terminar.');
 const same=()=>rt.accessEpoch===epoch&&
  String(rt.session?.user?.id||'')===actor&&
  ['no-access','ready'].includes(rt.status);
 const submitted={
  cnpj:String(payload?.cnpj||'').toUpperCase().replace(/[^0-9A-Z]/g,''),
  company_name:String(payload?.companyName||'').trim().replace(/\s+/g,' '),
  responsible_name:String(payload?.responsibleName||'').trim().replace(/\s+/g,' '),
  phone:String(payload?.phone||'').replace(/\D/g,''),
  address_text:String(payload?.address||'').trim().replace(/\s+/g,' ')
 };
 const token={epoch,actor};rt.applicationSubmitToken=token;rt.actionPending=true;
 let response=null,ambiguousError=null;
 try{
  // Submission has its own server-side CNPJ ownership authority. A lost ACK
  // must be recovered via the applicant's authenticated list, never by a
  // second blind POST that might re-run invites or update a pending record.
  try{
   response=await merchantInvoke('submit-merchant-application',payload,
    {expectedUserId:actor,expectedEpoch:epoch});
  }catch(error){
   if(!same())throw Error('Sua conta mudou durante o cadastro da revenda.');
   const status=Number(error?.status??0);
   const code=String(error?.code||'').toUpperCase();
   const ambiguous=error?.name==='TypeError'||error?.name==='AbortError'||
     error?.name==='TimeoutError'||status===408||status===429||
     status>=500||(!status&&!code);
   if(!ambiguous)throw error;
   ambiguousError=error;
  }
  if(!same())throw Error('Sua conta mudou durante o cadastro da revenda.');
  if(response&&(!response.applicationId||response.status!=='pending'||
     String(response.cnpj||'').toUpperCase()!==submitted.cnpj||
     String(response.companyName||'')!==submitted.company_name))
   throw Error('A resposta do cadastro não corresponde à empresa enviada.');
  const list=await merchantLoadOwnApplications();
  if(!same())throw Error('Sua conta mudou durante a conferência do cadastro.');
  if(!rt.ownApplicationsLoaded||rt.ownApplications!==list||!Array.isArray(list))
   throw Error('Não foi possível confirmar os cadastros desta conta. Consulte antes de reenviar.');
  const matching=list.filter(row=>
   (!response||String(row?.id||'')===String(response.applicationId||''))&&
   String(row?.cnpj||'').toUpperCase()===submitted.cnpj&&
   String(row?.company_name||'')===submitted.company_name&&
   String(row?.responsible_name||'')===submitted.responsible_name&&
   String(row?.phone||'')===submitted.phone&&
   String(row?.address_text||'')===submitted.address_text&&
   row?.status==='pending');
  if(matching.length!==1)
   throw Error(ambiguousError
    ?'A resposta do cadastro foi interrompida e não foi possível comprovar a gravação. Confira a lista antes de reenviar.'
    :'O cadastro foi recebido, mas os dados salvos não foram confirmados. Confira antes de reenviar.');
  const saved=matching[0];
  if(!response)response={
   applicationId:saved.id,cnpj:saved.cnpj,companyName:saved.company_name,
   status:saved.status,createdAt:saved.created_at??null,
   reused:true,reconciledAfterNetworkError:true
  };
  const pilotInviteToken=String(payload?.pilotInviteToken||'').trim();
  if(pilotInviteToken&&!response.pilotPartner&&response.applicationId){
   if(!same())throw Error('Sua conta mudou antes de vincular o convite.');
   response.pilotPartner=await merchantClaimPilotInviteLive(response.applicationId,pilotInviteToken);
   if(!same())throw Error('Sua conta mudou durante o vínculo do convite.');
  }
  return response;
 }finally{
  if(rt.applicationSubmitToken===token&&rt.accessEpoch===epoch&&
     String(rt.session?.user?.id||'')===actor){
   rt.applicationSubmitToken=null;rt.actionPending=false;
  }
 }
}

async function merchantHeartbeat(){
  if(!merchantReady()||merchantRuntime.actionPending||!merchantRuntime.merchant)return false;
  if(merchantRuntime.merchant.memberRole==='driver')return null;
  const now=Date.now();
  if(now-merchantRuntime.lastHeartbeatAt<60000)return null;
  merchantRuntime.lastHeartbeatAt=now;
  try{
    await merchantInvoke('merchant-ops',{
      merchantId:merchantRuntime.merchant.merchantId,
      action:'heartbeat'
    });
    merchantRuntime.heartbeatError=null;
    return true;
  }catch(error){
    merchantRuntime.heartbeatError=String(error?.message||error||'Falha ao confirmar presença');
    return false;
  }
}

function merchantPollingIntervalMs(orders,online){
  const list=Array.isArray(orders)?orders:[];
  if(list.some(order=>String(order?.status||'')==='OFFERED_TO_MERCHANT'))return 5000;
  if(list.some(order=>!['SETTLED','CANCELLED'].includes(String(order?.status||''))))return 10000;
  return online===true?15000:60000;
}

function merchantRecoveryDelayMs(failures){
  const n=Math.max(1,Math.min(5,Number.isSafeInteger(failures)?failures:1));
  return Math.min(60000,5000*2**(n-1));
}
function merchantCanRecover(){
  return merchantRuntime.requested===true&&merchantRuntime.status==='unavailable';
}
async function merchantPoll(){
  const recovering=merchantCanRecover();
  if(!merchantReady()&&!recovering)return;
  if(merchantRuntime.actionPending||merchantRuntime.pollPending)return;
  if(document.visibilityState==='hidden'&&!merchantAlerts.enabled)return;
  const now=Date.now();
  if(recovering){
    if(now<merchantRuntime.nextRecoveryAt)return;
  }else{
    const interval=merchantPollingIntervalMs(merchantRuntime.orders,merchantRuntime.merchant?.online===true);
    const minIntervalMs=document.visibilityState==='hidden'?Math.max(interval,15000):interval;
    if(merchantRuntime.lastPollAt&&now-merchantRuntime.lastPollAt<minIntervalMs)return;
  }
  merchantRuntime.lastPollAt=now;
  merchantRuntime.pollPending=true;
  try{
    if(!recovering){
      const activeOrders=(merchantRuntime.orders||[]).some(order=>!['SETTLED','CANCELLED'].includes(String(order?.status||'')));
      if(merchantRuntime.merchant?.online===true||activeOrders)await merchantHeartbeat();
    }
    if(recovering&&!merchantRuntime.client){
      await merchantBackendInit();
    }else if(recovering&&!merchantRuntime.session?.access_token){
      const seq=merchantRuntime.refreshSeq;
      const {data,error}=await merchantRuntime.client.auth.getSession();
      if(seq!==merchantRuntime.refreshSeq||merchantRuntime.status!=='unavailable')return;
      if(error)throw error;
      const session=data?.session;
      if(!session?.access_token||session.user?.is_anonymous===true){
        merchantOfflineGuard(true);
        merchantClearProtectedSnapshot();
        merchantRuntime.status='unauthenticated';
        merchantRuntime.session=null;
        render();
      }else{
        merchantRuntime.session=session;
        await merchantRefresh({silent:true});
      }
    }else{
      await merchantRefresh({silent:true});
    }
    if(merchantCanRecover()){
      const failures=++merchantRuntime.recoveryFailures;
      merchantRuntime.nextRecoveryAt=Date.now()+merchantRecoveryDelayMs(failures);
    }
    render();
  }catch{
    if(merchantCanRecover()){
      const failures=++merchantRuntime.recoveryFailures;
      merchantRuntime.nextRecoveryAt=Date.now()+merchantRecoveryDelayMs(failures);
    }
    render();
  }finally{merchantRuntime.pollPending=false}
}
async function merchantWakeSync(reason='visible'){
  if(!['visible','online'].includes(reason))return false;
  if(!merchantReady()&&!merchantCanRecover())return false;
  if(document.visibilityState==='hidden'||merchantRuntime.actionPending||merchantRuntime.pollPending)return false;
  const now=Date.now();
  if(now-merchantRuntime.lastWakeAt<2500)return false;
  if(reason==='visible'&&merchantReady()){
    const synced=Date.parse(merchantRuntime.lastSyncAt||'');
    if(Number.isFinite(synced)&&now-synced<10000)return false;
  }
  merchantRuntime.lastWakeAt=now;
  merchantRuntime.lastPollAt=0;
  merchantRuntime.nextRecoveryAt=0;
  await merchantPoll();
  return true;
}

function openMerchantPortal(signup=false){
  const href=buildPortalHref(globalThis.CHAMA_MERCHANT_ORIGIN,'merchant');
  if(!href){
    toast('O portal da revenda ainda não possui uma origem dedicada configurada');
    return;
  }
  const destination=new URL(href);
  const ref=typeof growthAttributionCode==='function'?growthAttributionCode():'';
  if(/^[A-Z0-9]{5,40}$/.test(ref)){
    // Pass only the invite code to the official merchant origin.
    destination.searchParams.set('ref',ref);
  }
  if(signup===true)destination.hash='merchant-join';
  location.href=destination.toString();
}
function openCustomerPortal(){
  const href=buildPortalHref(globalThis.CHAMA_CUSTOMER_ORIGIN,'customer');
  if(!href){
    toast('O site do cliente ainda não possui uma origem dedicada configurada');
    return;
  }
  location.href=href;
}

globalThis.chamaFetch=chamaFetch;
globalThis.isAmbiguousTransportError=isAmbiguousTransportError;
globalThis.retryAmbiguousOnce=retryAmbiguousOnce;
globalThis.buildPortalHref=buildPortalHref;
globalThis.liveRuntime=liveRuntime;
globalThis.prelaunchLeadSubmit=prelaunchLeadSubmit;
globalThis.publicRequestSubmit=publicRequestSubmit;
globalThis.customerOriginSafe=customerOriginSafe;
globalThis.backendInit=backendInit;
globalThis.liveRequested=liveRequested;
globalThis.liveReady=liveReady;
globalThis.liveBanner=liveBanner;
globalThis.liveAddressDraftReady=liveAddressDraftReady;
globalThis.liveRefreshOffers=liveRefreshOffers;
globalThis.liveScheduleOfferRefresh=liveScheduleOfferRefresh;
globalThis.liveInvalidateOfferAddressDraft=liveInvalidateOfferAddressDraft;
globalThis.liveOfferRequestFingerprint=liveOfferRequestFingerprint;
globalThis.liveCreateOrder=liveCreateOrder;
globalThis.liveGetOrder=liveGetOrder;
globalThis.liveStartMerchantPayment=liveStartMerchantPayment;
globalThis.liveCustomerAction=liveCustomerAction;
// Account registration is intentionally supplied by the deferred welcome module.
globalThis.livePoll=livePoll;
globalThis.liveSyncMarketStatus=liveSyncMarketStatus;
globalThis.liveRefreshCityPriceBoard=liveRefreshCityPriceBoard;
globalThis.prelaunchExamplesEnabled=prelaunchExamplesEnabled;
globalThis.merchantRuntime=merchantRuntime;
globalThis.merchantPortalRequested=merchantPortalRequested;
globalThis.merchantOriginSafe=merchantOriginSafe;
globalThis.merchantReady=merchantReady;
globalThis.merchantAlertStatus=merchantAlertStatus;
globalThis.merchantPushStatus=merchantPushStatus;
globalThis.merchantPushDiagnoseLive=merchantPushDiagnoseLive;
globalThis.merchantPushDiagnoseServerLive=merchantPushDiagnoseServerLive;
globalThis.merchantPushFriendlyError=merchantPushFriendlyError;
globalThis.merchantPushCheckLive=merchantPushCheckLive;
globalThis.merchantPushEnableLive=merchantPushEnableLive;
globalThis.merchantPushSelfTestLive=merchantPushSelfTestLive;
globalThis.merchantPushLatestTestLive=merchantPushLatestTestLive;
globalThis.merchantPushReportTestLive=merchantPushReportTestLive;
globalThis.merchantPushCorrectChromeWarningLive=merchantPushCorrectChromeWarningLive;
globalThis.merchantPushDisableLive=merchantPushDisableLive;
globalThis.merchantEnableAlertsLive=merchantEnableAlertsLive;
globalThis.merchantDisableAlertsLive=merchantDisableAlertsLive;
globalThis.merchantBackendInit=merchantBackendInit;
globalThis.merchantSendLogin=merchantSendLogin;
globalThis.merchantSignOut=merchantSignOut;
globalThis.merchantRefresh=merchantRefresh;
globalThis.merchantSelectLive=merchantSelectLive;
globalThis.merchantPerformAction=merchantPerformAction;
globalThis.merchantTeamLoadLive=merchantTeamLoadLive;
globalThis.merchantTeamInviteLive=merchantTeamInviteLive;
globalThis.merchantTeamRevokeMemberLive=merchantTeamRevokeMemberLive;
globalThis.merchantTeamRevokeInviteLive=merchantTeamRevokeInviteLive;
globalThis.merchantOpenTeam=merchantOpenTeam;
globalThis.merchantAssignDeliveryLive=merchantAssignDeliveryLive;
globalThis.merchantUpdateMemberProfileLive=merchantUpdateMemberProfileLive;
globalThis.merchantCompleteDeliveryLive=merchantCompleteDeliveryLive;
globalThis.merchantPaymentConnectLive=merchantPaymentConnectLive;
globalThis.merchantUpdatePaymentRoutesLive=merchantUpdatePaymentRoutesLive;
globalThis.merchantBillingRequestLive=merchantBillingRequestLive;
globalThis.merchantRequestBillingPackageLive=merchantRequestBillingPackageLive;
globalThis.merchantNotifyBillingPaymentLive=merchantNotifyBillingPaymentLive;
globalThis.merchantCancelBillingRequestLive=merchantCancelBillingRequestLive;
globalThis.merchantSetOnlineLive=merchantSetOnlineLive;
globalThis.merchantUpdateProductLive=merchantUpdateProductLive;
globalThis.merchantUpdateLogisticsLive=merchantUpdateLogisticsLive;
globalThis.captureSupabaseImplicitSessionFromUrl=captureSupabaseImplicitSessionFromUrl;
globalThis.clearSupabaseAuthFragment=clearSupabaseAuthFragment;
globalThis.merchantPilotInviteToken=merchantPilotInviteToken;
globalThis.merchantProspectInviteToken=merchantProspectInviteToken;
globalThis.merchantProspectInviteDetails=merchantProspectInviteDetails;
globalThis.merchantOwnApplicationForInvite=merchantOwnApplicationForInvite;
globalThis.clearMerchantProspectInviteToken=clearMerchantProspectInviteToken;
globalThis.clearMerchantPilotInviteToken=clearMerchantPilotInviteToken;
globalThis.merchantClaimPilotInviteLive=merchantClaimPilotInviteLive;
globalThis.merchantSubmitApplicationLive=merchantSubmitApplicationLive;
globalThis.merchantPoll=merchantPoll;
globalThis.merchantWakeSync=merchantWakeSync;
globalThis.openMerchantPortal=openMerchantPortal;
globalThis.openCustomerPortal=openCustomerPortal;
