// V1.908 — shortcuts only fill inputs; financial decisions still need server checks and confirmation.
const ADMIN_CLUBE_AMOUNTS=Object.freeze({
  adminClubeSponsorTopupValue:Object.freeze([25,50,100,200,500]),
  adminClubeGeneralMinimumValue:Object.freeze([30,50,80,100,150,200])
});
function adminClubeAmountChoose(id,value){
  const permitted=Object.hasOwn(ADMIN_CLUBE_AMOUNTS,String(id))?ADMIN_CLUBE_AMOUNTS[id]:null;
  if(!permitted||!permitted.some(v=>String(v)===String(value)))return false;
  const input=document.getElementById(id);
  if(!input||input.disabled)return false;
  input.value=Number(value).toFixed(2).replace('.',',');
  return true;
}
function adminClubeAmountChoices(id){
  if(!Object.hasOwn(ADMIN_CLUBE_AMOUNTS,id))return '';
  return '<label for="'+id+'-quick">Escolher valor pronto (R$)</label>'+
    '<select id="'+id+'-quick" class="input" onchange="adminClubeAmountChoose(\''+id+'\',this.value)">'+
    '<option value="">Escolha um valor ou use o campo abaixo</option>'+
    ADMIN_CLUBE_AMOUNTS[id].map(v=>'<option value="'+v+'">R$ '+v+'</option>').join('')+
    '</select><small class="tiny muted">A escolha não salva nem autoriza despesas. Confira e confirme no botão.</small>';
}
// V1.907 — notes selected during Clube negotiations remain editable, never imply contract.
const ADMIN_CLUBE_REVIEW_NOTES=Object.freeze({
 documents:'Solicitar documentação necessária antes de prosseguir com a análise comercial.',
 economics:'Analisar as condições econômicas propostas, sem aprovar custeio nem benefícios.',
 pending:'Aguardar informações adicionais da revenda antes da próxima decisão.',
 close:'Encerrar a negociação sem acordo nesta etapa e preservar o histórico.'
});
function adminClubeReviewNoteChoice(key,choice){
 if(!/^[0-9a-f-]{36}-(?:gas_3x5|water_5x2)$/i.test(String(key||'')))return;
 const input=document.getElementById('clube-review-note-'+key);
 const custom=document.getElementById('clube-review-custom-'+key);
 if(!input||!custom)return;
 if(choice==='custom'){custom.open=true;input.focus?.();return;}
 if(!Object.prototype.hasOwnProperty.call(ADMIN_CLUBE_REVIEW_NOTES,choice))return;
 input.value=ADMIN_CLUBE_REVIEW_NOTES[choice];custom.open=false;
}
function adminClubeReviewNoteSelect(key,saved){
 const note=String(saved||'');
 const extra=note&&!Object.values(ADMIN_CLUBE_REVIEW_NOTES).includes(note);
 return '<div class="input-wrap"><label for="clube-review-choice-'+esc(key)+'">Próximo passo (marque a opção correta)</label>'+
 '<select id="clube-review-choice-'+esc(key)+'" class="input" onchange="adminClubeReviewNoteChoice(\''+esc(key)+'\',this.value)">'+
 '<option value="">'+(note?'Manter observação atual':'Selecione uma observação')+'</option>'+
 Object.entries(ADMIN_CLUBE_REVIEW_NOTES).map(([id,value])=>
 '<option value="'+esc(id)+'">'+esc(value)+'</option>').join('')+
 '<option value="custom">Outra observação</option></select></div>'+
 '<details id="clube-review-custom-'+esc(key)+'" '+(extra?'open':'')+'><summary>Personalizar observação</summary>'+
 '<div class="input-wrap"><label for="clube-review-note-'+esc(key)+'">Observação confirmada (12 a 500 caracteres)</label>'+
 '<textarea id="clube-review-note-'+esc(key)+'" class="input" maxlength="500" rows="2">'+esc(note)+'</textarea></div></details>';
}
const adminRuntime={
  requested:String(globalThis.CHAMA_PORTAL_ROLE||'').trim().toLowerCase()
    ? String(globalThis.CHAMA_PORTAL_ROLE||'').trim().toLowerCase()==='admin'
    : new URLSearchParams(location.search).get('admin')==='1',
  status:'disabled',
  client:null,
  session:null,
  data:null,
  actionPending:false,
  refreshPending:0,
  error:null,
  notice:null,
  bootstrapStatus:null,
  bootstrapError:null,
  lastSyncAt:null,
  refreshSeq:0,
  pollPending:false,
  lastPollAt:0,
  searchQuery:'',
  searchResults:[],
  searchPending:false,
  detail:null,
  detailPending:false,
  health:null,
  healthPending:false,
  pushReliability:{data:null,loading:false,error:null,checkedAt:null,loadedFor:null},
  governance:{data:null,loading:false,error:null,loadedFor:null,role:null},
  operationalAlerts:{data:null,loadedFor:null,role:null,loading:false,error:null,checkedAt:null},
  operationalAlertFilter:'all',
  providerHealth:(()=>{
    try{
      const cached=JSON.parse(sessionStorage.getItem('tamao-admin-provider-health-v1')||'null');
      const health=cached?.health||null;
      const cachedAt=Date.parse(cached?.cachedAt||health?.checkedAt||'');
      if(!health||!Number.isFinite(cachedAt)||Date.now()-cachedAt>10*60*1000){
        sessionStorage.removeItem('tamao-admin-provider-health-v1');
        return null;
      }
      return health;
    }catch{return null}
  })(),
  providerHealthPending:false,
  paymentPreflights:{},
  saleRefundFilter:'all',
  salePaymentHistory:{attempts:[],interruptedOrders:[],nextCursor:null,hasMore:false,loading:false,error:null,started:false,checkedAt:null},
  financeHistory:{data:null,loading:false,error:null,checkedAt:null},
  operatingExpenses:null,
  merchantFinance:{data:null,loading:false,error:null,checkedAt:null},
  financeWorkspace:'summary',
  supportPager:null,
  financeLab:{preview:null,sandbox:null,amountCents:null,idempotencyKey:null,pending:false,error:null,readiness:null,readinessLoading:false,status:null,charges:null,chargesLoading:false,chargesError:null,providerCheckingId:null,providerCheck:null,providerCheckError:null,providerChecks:{},providerCheckErrors:{},providerBatchPending:false,providerBatchResult:null,live:null,liveStatus:null,liveReadiness:null,liveReadinessLoading:false,livePending:false,liveError:null,liveKey:null,liveAmountCents:null},
  growthBenefitPreview:{data:null,pending:false,error:null},
  clubePreview:{data:null,pending:false,error:null,inputs:null},
  clubeFinance:{data:null,pending:false,error:null,loadedFor:null,checkedAt:null,
    reports:null,reportsPending:false,reportsError:null,reportsFor:null,reportsAt:null},
  prospectReport:null,
  prospectLoadedAt:null,
  prospectLoadedFor:null,
  prospectFollowupUi:null,
  cityPipelineUi:null,
  cityEvolutionBaseline:null,
  cityEvolutionRefreshing:false,
  cityHistory:{items:[],loading:false,loaded:false,error:null,loadedFor:null,chosen:null,saving:false,scheduler:null,health:null},
  expansionRadar:[],
  expansionRadarLoaded:false,
  expansionRadarCheckedAt:null,
  expansionRadarLoading:false,
  expansionRadarError:null,
  commercialOpportunityFilter:'all',
  enablementMerchants:[],
  enablementLoading:false,
  enablementLoaded:false,
  enablementError:null,
  enablementCheckedAt:null,
  prospectLoading:false,
  prospectError:null,
  prospectCity:'São Gabriel',
  prospectState:'RS',
  cityNotifications:[],
  cityNotificationsPending:false,
  cityNotificationsError:null,
  auditResults:null,
  auditPending:false,
  section:(()=>{
    try{
      const saved=sessionStorage.getItem('tamao-admin-section');
      return ['overview','orders','customers','partners','growth','prospects','enablement','catalog','finance','ads','alerts','incidents','audit','system','activations','discovery'].includes(saved)?saved:'overview';
    }catch{return 'overview'}
  })()
};

function adminOriginSafe(){
  if(['localhost','127.0.0.1'].includes(location.hostname))return true;
  const configured=String(globalThis.CHAMA_ADMIN_ORIGIN||'').trim();
  return configured.length>0&&location.origin===configured;
}
function adminPortalRequested(){return adminRuntime.requested}
function adminReady(){return adminRuntime.requested&&adminOriginSafe()&&adminRuntime.status==='ready'}

async function adminBackendInit(){
  if(!adminRuntime.requested){
    adminRuntime.status='disabled';
    return false;
  }
  if(!adminOriginSafe()){
    adminRuntime.status='unsafe-origin';
    adminRuntime.error='O painel administrativo exige uma origem dedicada e isolada.';
    return false;
  }
  if(['ready','no-access','unauthenticated'].includes(adminRuntime.status)&&adminRuntime.client){
    return adminRuntime.status==='ready';
  }

  const initSeq=adminRuntime.refreshSeq;
  adminRuntime.status='loading';
  adminRuntime.error=null;
  try{
    // Capture the implicit-grant fragment before the SDK or router can mutate it.
    // This is a defensive fallback; Supabase detectSessionInUrl remains enabled.
    const callbackSession=globalThis.captureSupabaseImplicitSessionFromUrl?.()??null;

    const lib=await loadSupabaseBrowser();
    const client=lib.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
      auth:{
        persistSession:true,
        autoRefreshToken:true,
        detectSessionInUrl:true,
        storage:sessionStorage,
        storageKey:'chama-sg-admin-auth-v1'
      },
      global:{fetch:globalThis.chamaFetch}
    });
    adminRuntime.client=client;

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
    if(initSeq!==adminRuntime.refreshSeq)return false;
    if(error)throw error;

    if(session?.access_token){
      globalThis.clearSupabaseAuthFragment?.('admin');
    }
    adminRuntime.session=session??null;

    if(!session?.access_token){
      adminRuntime.status='unauthenticated';
      return false;
    }
    if(session.user?.is_anonymous===true){
      await client.auth.signOut().catch(()=>{});
      adminRuntime.session=null;
      adminRuntime.status='unauthenticated';
      adminRuntime.error='A administração exige uma conta permanente.';
      return false;
    }

    // A returning authorized admin needs only one summary request. Bootstrap
    // claim is reserved for a confirmed access-denied identity, never as an
    // unconditional network roundtrip on every page load or session refresh.
    await adminRefresh({silent:true});
    if(adminRuntime.status==='ready'){
      adminRuntime.bootstrapError=null;
      return true;
    }
    if(adminRuntime.status!=='no-access')return false;
    let bootstrapFailure=null;
    try{
      await adminClaimBootstrap();
    }catch(error){
      bootstrapFailure=error;
      adminRuntime.bootstrapError=String(error?.message||error||'Falha ao validar o primeiro acesso.');
    }
    await adminRefresh({silent:true});
    if(adminRuntime.status==='ready'){
      adminRuntime.bootstrapError=null;
      return true;
    }
    if(adminRuntime.status==='no-access'&&bootstrapFailure){
      adminRuntime.status='bootstrap-error';
      adminRuntime.error='Não foi possível confirmar a autorização administrativa. Tente validar o acesso novamente.';
    }
    return false;
  }catch(error){
    adminRuntime.status='unavailable';
    adminRuntime.error=String(error?.message||error||'Administração indisponível');
    return false;
  }
}

async function adminAccessToken(){
  if(!adminRuntime.client)throw new Error('Cliente administrativo indisponível');
  const epoch=adminRuntime.refreshSeq;
  const userId=adminRuntime.session?.user?.id;
  const {data:{session},error}=await adminRuntime.client.auth.getSession();
  if(epoch!==adminRuntime.refreshSeq||adminRuntime.status==='unauthenticated'||
     userId&&userId!==session?.user?.id)
    throw new Error('A sessão administrativa mudou. Entre novamente.');
  if(error||!session?.access_token)throw error||new Error('Sessão administrativa expirada');
  if(session.user?.is_anonymous===true)throw new Error('Conta permanente obrigatória');
  adminRuntime.session=session;
  return session.access_token;
}

function adminIdempotency(prefix='admin'){
  const uuid=globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36);
  return prefix+':'+uuid;
}

async function adminInvoke(body={},options={}){
  const token=await adminAccessToken();
  const headers={
    'Content-Type':'application/json',
    'apikey':CHAMA_BACKEND.publishableKey,
    'Authorization':'Bearer '+token
  };
  if(options.idempotencyKey)headers['Idempotency-Key']=options.idempotencyKey;
  // Only the read-only administrative snapshot needs a longer bounded
  // timeout: it queries several subsystems. Never extend/retry PSP writes.
  const readTimeoutMs=body?.action==='summary'?25000:undefined;
  const response=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/admin-ops',{
    method:'POST',
    headers,
    body:JSON.stringify(body),
    cache:'no-store'
  },readTimeoutMs);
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

async function adminAuthInvoke(body={},options={}){
  const headers={
    'Content-Type':'application/json',
    'apikey':CHAMA_BACKEND.publishableKey
  };
  if(options.withSession===true){
    headers.Authorization='Bearer '+await adminAccessToken();
  }
  const response=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/admin-auth',{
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

async function adminClaimBootstrap(){
  if(!adminRuntime.session?.access_token)return null;
  const result=await adminAuthInvoke({action:'claim'},{withSession:true});
  adminRuntime.bootstrapStatus=String(result?.status||'unknown');
  adminRuntime.bootstrapError=null;
  if(adminRuntime.bootstrapStatus==='claimed'){
    adminRuntime.notice='Primeiro acesso confirmado. A administração foi ativada com segurança.';
  }
  return result;
}

function adminBootstrapAccessMessage(){
  if(adminRuntime.bootstrapStatus==='not_reserved'){
    return 'Esta conta permanente foi autenticada, mas não corresponde à reserva administrativa inicial.';
  }
  if(adminRuntime.bootstrapStatus==='bootstrap_closed'){
    return 'O bootstrap inicial já foi encerrado porque existe outro administrador ativo. Esta conta só pode ser adicionada por um administrador existente.';
  }
  if(adminRuntime.bootstrapStatus==='unknown'){
    return 'A identidade foi autenticada, mas o servidor não confirmou uma condição válida de bootstrap.';
  }
  return 'Esta conta está autenticada, mas não possui autorização administrativa ativa.';
}

async function adminRetryBootstrapFromUi(){
  if(adminRuntime.actionPending)return;
  adminRuntime.actionPending=true;
  adminRuntime.status='loading';
  adminRuntime.error=null;
  adminRuntime.bootstrapError=null;
  render();
  try{
    await adminClaimBootstrap();
    await adminRefresh({silent:true});
    if(adminRuntime.status==='no-access'&&adminRuntime.bootstrapStatus==='claimed'){
      adminRuntime.status='bootstrap-error';
      adminRuntime.error='O primeiro acesso foi reivindicado, mas o control plane ainda não confirmou a permissão. Tente novamente.';
    }
  }catch(error){
    adminRuntime.status='bootstrap-error';
    adminRuntime.bootstrapError=String(error?.message||error||'Falha ao validar o acesso.');
    adminRuntime.error='A validação administrativa falhou antes de qualquer elevação de privilégio.';
  }finally{
    adminRuntime.actionPending=false;
    render();
  }
}

async function adminSendLogin(email){
  if(adminRuntime.actionPending)return null;
  const value=String(email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error('Informe um e-mail válido');

  adminRuntime.actionPending=true;
  adminRuntime.error=null;
  adminRuntime.notice='Abrindo a verificação de segurança…';
  render();

  try{
    const redirect=new URL(location.origin+location.pathname);
    redirect.searchParams.set('admin','1');
    // Supabase implicit auth returns access/refresh tokens in the URL fragment.
    // Keep the redirect hash empty until detectSessionInUrl consumes that fragment;
    // bootstrap.js routes to #admin only after authentication initializes.
    redirect.hash='';

    if(!globalThis.chamaTurnstile?.challenge){
      throw new Error('Proteção anti-bot indisponível. Atualize a página e tente novamente.');
    }

    const captchaToken=await globalThis.chamaTurnstile.challenge('admin_login');
    if(!captchaToken)throw new Error('A verificação anti-bot não gerou um token válido.');

    adminRuntime.notice='Verificação concluída. Solicitando o link de acesso…';
    render();

    // A solicitação do magic link não depende do SDK Supabase no navegador.
    // O servidor valida origem, Turnstile, rate limit e elegibilidade do e-mail.
    const result=await adminAuthInvoke({
      action:'request-link',
      email:value,
      captchaToken,
      redirectTo:redirect.toString()
    });

    adminRuntime.notice=String(result?.message||'A solicitação foi processada, mas a entrega do link não foi confirmada.');
    adminRuntime.status='unauthenticated';
    return result;
  }catch(error){
    adminRuntime.notice=null;
    adminRuntime.error=String(error?.message||error||'Não foi possível solicitar o link de acesso.');
    throw error;
  }finally{
    adminRuntime.actionPending=false;
    render();
  }
}

async function adminSignOut(){
  adminRuntime.studioPremiumSummary=null;
  // Revoke every in-flight privileged read before the asynchronous sign-out.
  adminRuntime.refreshSeq++;
  adminRuntime.refreshPending=0;
  adminRuntime.status='unauthenticated';
  adminRuntime.session=null;
  adminRuntime.data=null;
  adminRuntime.helpReportPager=null;
  adminRuntime.supportPager=null;
  adminRuntime.merchantTrial=null;
  adminOrderDemoForget(); // also purge the only in-tab synthetic order state
  adminRuntime.clubeFinance={data:null,pending:false,error:null,loadedFor:null,checkedAt:null,
    reports:null,reportsPending:false,reportsError:null,reportsFor:null,reportsAt:null};
  adminRuntime.searchQuery='';
  adminRuntime.searchResults=[];
  adminRuntime.searchPending=false;
  adminRuntime.searchRequest=null;
  adminRuntime.detailRequest=null;
  adminRuntime.healthRequest=null;
  adminRuntime.auditRequest=null;
  adminRuntime.detail=null;
  adminRuntime.detailPending=false;
  adminRuntime.health=null;
  adminRuntime.healthPending=false;
  adminRuntime.pushReliability={data:null,loading:false,error:null,checkedAt:null,loadedFor:null};
  adminRuntime.governance={data:null,loading:false,error:null,loadedFor:null,role:null};
  adminRuntime.operationalAlerts={data:null,loadedFor:null,role:null,loading:false,error:null,checkedAt:null};
  adminRuntime.providerHealth=null;
  adminRuntime.providerHealthPending=false;
  adminRuntime.paymentPreflights={};
  adminRuntime.salePaymentHistory={attempts:[],interruptedOrders:[],nextCursor:null,hasMore:false,loading:false,error:null,started:false,checkedAt:null};
  adminRuntime.financeHistory={data:null,loading:false,error:null,checkedAt:null};
  adminRuntime.operatingExpenses=null;
  adminRuntime.merchantFinance={data:null,loading:false,error:null,checkedAt:null};
  // Clear previous account's payment details before a new login.
  adminFinanceLabLiveCancelAutoCheck();
  adminFinanceLabLiveScheduleExpiry(null);
  adminRuntime.financeLab={preview:null,sandbox:null,amountCents:null,
    idempotencyKey:null,pending:false,error:null,readiness:null,
    readinessLoading:false,live:null,liveStatus:null,liveReadiness:null,
    liveReadinessLoading:false,livePending:false,liveError:null,liveKey:null,
    liveAmountCents:null};
  try{sessionStorage.removeItem('tamao-admin-provider-health-v1')}catch{}
  adminRuntime.auditResults=null;
  adminRuntime.auditPending=false;
  adminRuntime.enablementMerchants=[];
  adminRuntime.enablementLoaded=false;
  adminRuntime.enablementLoading=false;
  adminRuntime.enablementError=null;
  adminRuntime.enablementCheckedAt=null;
  adminRuntime.expansionRadar=[];
  adminRuntime.expansionRadarLoaded=false;
  adminRuntime.expansionRadarCheckedAt=null;
  adminRuntime.prospectReport=null;
  adminRuntime.prospectLoadedAt=null;
  adminRuntime.prospectLoadedFor=null;
  adminRuntime.prospectFollowupUi=null;
  adminRuntime.cityPipelineUi=null;
  adminRuntime.cityEvolutionBaseline=null;
  adminRuntime.cityHistory={items:[],loading:false,loaded:false,error:null,loadedFor:null,chosen:null,saving:false,scheduler:null,health:null};
  adminRuntime.cityEvolutionRefreshing=false;
  adminRuntime.expansionRadarError=null;
  adminRuntime.commercialOpportunityFilter='all';
  adminRuntime.status='unauthenticated';
  adminRuntime.error=null;
  adminRuntime.notice=null;
  adminRuntime.bootstrapStatus=null;
  adminRuntime.bootstrapError=null;
  render();
  if(adminRuntime.client)await adminRuntime.client.auth.signOut().catch(()=>{});
}

async function adminRefresh({silent=false}={}){
  if(!adminRuntime.client)return null;
  if(!silent&&adminRuntime.refreshPending)return null;
  const seq=++adminRuntime.refreshSeq;
  adminRuntime.refreshPending=seq;
  if(!silent)render();
  try{
    // A summary is safe to retry once after a transient network/5xx failure.
    // Access denials and invalid sessions are never retried.
    const data=await globalThis.retryAmbiguousOnce(
      ()=>adminInvoke({action:'summary'})
    );
    if(seq!==adminRuntime.refreshSeq)return data;
    const previousRole=adminRuntime.data?.currentAdmin?.admin_role;
    adminRuntime.data=data;
    adminRuntime.status='ready';
    if(previousRole&&previousRole!==data?.currentAdmin?.admin_role)
      adminPurgeSensitiveReads();
    // Saved tabs can outlive a role change: never leave a read-only user
    // on a tab whose server data is now forbidden by the RBAC policy.
    if(!adminRoleCanSection(adminRuntime.section)){
      adminRuntime.section=adminFirstSectionForRole();
      try{sessionStorage.setItem('tamao-admin-section',adminRuntime.section)}catch{}
    }
    adminRuntime.error=null;
    adminRuntime.lastSyncAt=new Date().toISOString();
    queueMicrotask(()=>adminEnsureProviderHealth().catch(()=>{}));
    if(['overview','system'].includes(String(adminRuntime.section||'')))
      queueMicrotask(()=>adminLoadGovernanceGates().catch(()=>{}));
    if(adminRuntime.section==='activations')queueMicrotask(()=>adminActivationLoadOnDemand().catch(()=>{}));
    if(['prospects','enablement'].includes(adminRuntime.section))
      queueMicrotask(()=>adminExpansionLoadOnDemand().catch(()=>{}));
    if(adminRuntime.section==='growth'&&adminGrowthWorkspaceTab==='budget'&&adminCurrentRole()==='superadmin')
      queueMicrotask(()=>adminOwnerFinanceLoadOnDemand().catch(()=>{}));
    if(adminRuntime.section==='growth'&&adminGrowthWorkspaceTab==='benefits'&&
       typeof adminWelcomeCampaignLoad==='function'&&
       ['superadmin','finance'].includes(String(adminCurrentRole())))
      queueMicrotask(()=>adminWelcomeCampaignLoad({silent:true}).catch(()=>{}));
    if(adminRuntime.section==='finance')queueMicrotask(()=>adminLoadFinanceHistory().catch(()=>{}));
    if(adminRuntime.section==='finance')queueMicrotask(()=>adminLoadMerchantFinance().catch(()=>{}));
    if(adminRuntime.section==='alerts')queueMicrotask(()=>adminLoadOperationalAlerts().catch(()=>{}));
    if(adminRuntime.section==='orders'&&['superadmin','operations','support'].includes(adminCurrentRole()))
      queueMicrotask(()=>adminHelpReportsPage(0).catch(()=>{}));
    return data;
  }catch(error){
    if(seq!==adminRuntime.refreshSeq)return null;
    if(error?.code==='ADMIN_ACCESS_DENIED'||error?.status===403&&error?.code==='ADMIN_ACCESS_DENIED'){
      adminRuntime.status='no-access';
      adminRuntime.data=null;
      adminPurgeSensitiveReads();
  adminRuntime.helpReportPager=null;
  adminRuntime.supportPager=null;
      adminRuntime.operationalAlerts={data:null,loadedFor:null,role:null,loading:false,error:null,checkedAt:null};
      adminRuntime.salePaymentHistory={attempts:[],interruptedOrders:[],nextCursor:null,hasMore:false,loading:false,error:null,started:false,checkedAt:null};
  adminRuntime.financeHistory={data:null,loading:false,error:null,checkedAt:null};
  adminRuntime.operatingExpenses=null;
  adminRuntime.merchantFinance={data:null,loading:false,error:null,checkedAt:null};
      adminRuntime.enablementMerchants=[];
      adminRuntime.enablementLoaded=false;
  adminRuntime.expansionRadar=[];
  adminRuntime.expansionRadarLoaded=false;
  adminRuntime.expansionRadarCheckedAt=null;
  adminRuntime.expansionRadarError=null;
      adminRuntime.prospectReport=null;
      adminRuntime.prospectLoadedAt=null;
      adminRuntime.prospectLoadedFor=null;
  adminRuntime.prospectFollowupUi=null;
  adminRuntime.cityPipelineUi=null;
  adminRuntime.cityEvolutionBaseline=null;
  adminRuntime.cityHistory={items:[],loading:false,loaded:false,error:null,loadedFor:null,chosen:null,saving:false,scheduler:null,health:null};
  adminRuntime.cityEvolutionRefreshing=false;
      adminRuntime.error=null;
      return null;
    }
    if(error?.status===401){
      adminRuntime.status='unauthenticated';
      adminRuntime.session=null;
      adminRuntime.data=null;
      adminPurgeSensitiveReads();
  adminRuntime.helpReportPager=null;
  adminRuntime.supportPager=null;
      adminRuntime.operationalAlerts={data:null,loadedFor:null,role:null,loading:false,error:null,checkedAt:null};
      adminRuntime.salePaymentHistory={attempts:[],interruptedOrders:[],nextCursor:null,hasMore:false,loading:false,error:null,started:false,checkedAt:null};
  adminRuntime.financeHistory={data:null,loading:false,error:null,checkedAt:null};
  adminRuntime.operatingExpenses=null;
  adminRuntime.merchantFinance={data:null,loading:false,error:null,checkedAt:null};
      adminRuntime.searchQuery='';
      adminRuntime.searchResults=[];
      adminRuntime.detail=null;
      adminRuntime.health=null;
      adminRuntime.auditResults=null;
      adminRuntime.enablementMerchants=[];
      adminRuntime.enablementLoaded=false;
  adminRuntime.expansionRadar=[];
  adminRuntime.expansionRadarLoaded=false;
  adminRuntime.expansionRadarCheckedAt=null;
  adminRuntime.expansionRadarError=null;
      adminRuntime.prospectReport=null;
      adminRuntime.prospectLoadedAt=null;
      adminRuntime.prospectLoadedFor=null;
  adminRuntime.prospectFollowupUi=null;
  adminRuntime.cityPipelineUi=null;
  adminRuntime.cityEvolutionBaseline=null;
  adminRuntime.cityHistory={items:[],loading:false,loaded:false,error:null,loadedFor:null,chosen:null,saving:false,scheduler:null,health:null};
  adminRuntime.cityEvolutionRefreshing=false;
      adminRuntime.error='Sua sessão expirou. Entre novamente.';
      return null;
    }
    adminRuntime.status='unavailable';
    adminRuntime.lastPollAt=Date.now();
    adminRuntime.error=error?.code==='NETWORK_TIMEOUT'
      ?'A consulta administrativa excedeu o tempo limite, mesmo após nova tentativa. A conexão ou o servidor podem estar lentos. Tente novamente.'
      :String(error?.message||error);
    throw error;
  }finally{
    if(adminRuntime.refreshPending===seq)adminRuntime.refreshPending=0;
    if(!silent)render();
  }
}

async function adminPerform(action,payload={}){
  if(adminRuntime.actionPending)return null;
  adminRuntime.actionPending=true;
  adminRuntime.error=null;
  render();
  try{
    const idempotencyKey=adminIdempotency('admin-'+action);
    const result=await globalThis.retryAmbiguousOnce(
      ()=>adminInvoke(
        {action,...payload},
        {idempotencyKey}
      )
    );
    await adminRefresh({silent:true});
    return result;
  }catch(error){
    adminRuntime.error=String(error?.message||error);
    try{await adminRefresh({silent:true})}catch{}
    throw error;
  }finally{
    adminRuntime.actionPending=false;
    render();
  }
}

// V1.962: the 15/60-second *background* Admin poll must never discard a
// text field, selected option, or unfinished contact form while being edited.
// Manual actions still go through the normal server-side auth/readback.
function adminFocusedDraftActive(){
  if(typeof document==='undefined')return false;
  const active=document.activeElement,app=document.getElementById('app');
  if(!active||!app?.contains?.(active))return false;
  const tag=String(active.tagName||'').toUpperCase();
  return ['INPUT','TEXTAREA','SELECT'].includes(tag)||active.isContentEditable===true;
}
async function adminPoll(){
  const recovering=adminRuntime.status==='unavailable'&&adminRuntime.requested===true&&
    adminOriginSafe()&&Boolean(adminRuntime.client&&adminRuntime.session?.access_token&&
      adminRuntime.session?.user?.id&&adminRuntime.session.user.is_anonymous!==true);
  if((!adminReady()&&!recovering)||adminRuntime.actionPending||adminRuntime.pollPending||
     adminRuntime.refreshPending||document.visibilityState==='hidden')return;
  // As soon as the user leaves the field, the next scheduled poll resumes.
  if(adminFocusedDraftActive())return;
  const now=Date.now();
  const fastSections=new Set(['overview','orders','finance','incidents']);
  const pollIntervalMs=!recovering&&fastSections.has(String(adminRuntime.section||''))?15000:60000;
  if(adminRuntime.lastPollAt&&now-adminRuntime.lastPollAt<pollIntervalMs)return;
  adminRuntime.lastPollAt=now;
  adminRuntime.pollPending=true;
  try{
    await adminRefresh({silent:true});
    render();
  }catch{
    render();
  }
  finally{adminRuntime.pollPending=false}
}

function openAdminPortal(){
  const href=globalThis.buildPortalHref?.(globalThis.CHAMA_ADMIN_ORIGIN,'admin');
  if(!href){
    toast('A administração ainda não possui uma origem dedicada configurada');
    return;
  }
  location.href=href;
}

function adminLoginFromUi(){
  const email=document.querySelector('#admin-email')?.value.trim()||'';
  adminSendLogin(email).catch(e=>toast(String(e?.message||e)));
}


function adminPurgeSensitiveReads(){
  adminRuntime.studioPremiumSummary=null;
  adminRuntime.searchRequest=null;
  adminRuntime.searchPending=false;
  adminRuntime.searchQuery='';
  adminRuntime.searchResults=[];
  adminRuntime.detailRequest=null;
  adminRuntime.detailPending=false;
  adminRuntime.detail=null;
  adminRuntime.auditRequest=null;
  adminRuntime.auditPending=false;
  adminRuntime.auditResults=null;
  adminRuntime.healthRequest=null;
  adminRuntime.healthPending=false;
  adminRuntime.health=null;
  adminVerificationMerchantId='';
}
function adminSensitiveReadCurrent(session,role){
  return !!session?.user?.id&&adminReady()&&
    adminRuntime.session===session&&adminCurrentRole()===role;
}
async function adminRunSearch(query){
  const value=String(query||'').trim();
  if(value.length<2){
    adminRuntime.searchRequest=null;
    adminRuntime.searchPending=false;
    adminRuntime.searchQuery='';
    adminRuntime.searchResults=[];
    render();
    return;
  }
  if(adminRuntime.searchPending||!adminReady())return;
  const session=adminRuntime.session,role=adminCurrentRole(),ticket={};
  adminRuntime.searchRequest=ticket;
  adminRuntime.searchPending=true;
  adminRuntime.searchQuery=value;
  render();
  const current=()=>adminRuntime.searchRequest===ticket&&
    adminRuntime.searchQuery===value&&adminSensitiveReadCurrent(session,role);
  try{
    const result=await adminInvoke({action:'search',query:value});
    if(!current())return;
    adminRuntime.searchResults=Array.isArray(result?.results)?result.results:[];
  }catch(error){
    if(!current())return;
    adminRuntime.searchResults=[];
    adminRuntime.error=String(error?.message||error||'Falha na busca administrativa');
  }finally{
    if(adminRuntime.searchRequest===ticket){
      adminRuntime.searchPending=false;
      if(current())render();
    }
  }
}
function adminSearchFromUi(){
  const input=document.getElementById('admin-global-search');
  return adminRunSearch(input?.value||'');
}
function adminClearSearch(){
  adminRuntime.searchRequest=null;
  adminRuntime.searchPending=false;
  adminRuntime.searchQuery='';
  adminRuntime.searchResults=[];
  render();
}
function adminFocusSearch(){
  const input=document.getElementById(adminRuntime.section==='testcenter'?'admin-support-search':'admin-global-search');
  if(!input)return;
  input.focus();
  input.select();
}
function adminBindKeyboardShortcuts(){
  if(globalThis.__tamaoAdminKeyboardBound)return;
  globalThis.__tamaoAdminKeyboardBound=true;
  document.addEventListener('keydown',event=>{
    if(!adminPortalRequested()||adminRuntime.status!=='ready')return;
    if((event.ctrlKey||event.metaKey)&&String(event.key).toLowerCase()==='k'){
      event.preventDefault();
      adminFocusSearch();
      return;
    }
    if(event.key==='Escape'&&adminRuntime.detail){
      event.preventDefault();
      adminCloseDetail();
    }
  });
}
adminBindKeyboardShortcuts();
function adminOpenSearchResult(type,id){
  if(['order','merchant','customer'].includes(String(type))){
    return adminOpenEntity(type,id);
  }
  adminRuntime.searchQuery='';
  adminRuntime.searchResults=[];
  adminSetSection('partners');
  toast('Registro localizado na área de parceiros e solicitações');
}
async function adminOpenEntity(entityType,entityId){
  if(adminRuntime.detailPending||!adminReady())return;
  const session=adminRuntime.session,role=adminCurrentRole();
  const type=String(entityType),id=String(entityId),ticket={};
  adminRuntime.detailRequest=ticket;
  adminRuntime.detailPending=true;
  adminRuntime.detail={loading:true,type,id};
  render();
  const current=()=>adminRuntime.detailRequest===ticket&&
    adminSensitiveReadCurrent(session,role)&&
    adminRuntime.detail?.loading===true&&
    adminRuntime.detail.type===type&&adminRuntime.detail.id===id;
  try{
    const result=await adminInvoke({action:'entity-detail',entityType:type,entityId:id});
    if(!current())return;
    if(!result||result.type!==type||
       (result.id!==id&&!(type==='order'&&result.order?.public_code===id)))
      throw new Error('A consulta retornou outro registro. Atualize e tente novamente.');
    adminRuntime.detail=result;
  }catch(error){
    if(!current())return;
    adminRuntime.detail={error:String(error?.message||error||'Não foi possível carregar os detalhes.'),type,id};
  }finally{
    if(adminRuntime.detailRequest===ticket){
      adminRuntime.detailPending=false;
      if(adminSensitiveReadCurrent(session,role))render();
    }
  }
}
// Admin 360 is consultative. Return to the existing audited review controls
// for the *same* merchant without granting permissions or saving anything.
function adminMerchantReturnToControls(merchantId){
  const id=String(merchantId||'');
  if(adminRuntime.status!=='ready'||!adminRoleCanSection('partners')||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||
     !Array.isArray(adminRuntime.data?.merchants)||
     !adminRuntime.data.merchants.some(x=>x?.id===id))return false;
  const session=adminRuntime.session;
  adminRuntime.detail=null;
  adminRuntime.section='partners';
  adminPartnersWorkspaceTab='verification';
  adminVerificationMerchantId=id;
  render();
  requestAnimationFrame(()=>{
    if(adminRuntime.status!=='ready'||adminRuntime.session!==session||
       !adminRoleCanSection('partners'))return;
    const card=document.getElementById('admin-partner-work-merchant-'+id);
    if(!card){
      toast('O cadastro não está visível nesta consulta. Atualize os parceiros.');
      return;
    }
    const compliance=document.getElementById('cnpj-'+id);
    (compliance||card).focus({preventScroll:true});
    card.scrollIntoView({block:'center',behavior:'instant'});
  });
  return true;
}
function adminCloseDetail(){
  adminRuntime.detailRequest=null;
  adminRuntime.detailPending=false;
  adminRuntime.detail=null;
  render();
}
async function adminLoadSystemHealth({force=false}={}){
  if(!adminReady()||!adminRoleCanSection('system')||
     adminRuntime.healthPending||(!force&&adminRuntime.health))return;
  const session=adminRuntime.session,role=adminCurrentRole(),ticket={};
  adminRuntime.healthRequest=ticket;
  adminRuntime.healthPending=true;
  render();
  const current=()=>adminRuntime.healthRequest===ticket&&
    adminSensitiveReadCurrent(session,role)&&adminRoleCanSection('system');
  try{
    const result=await adminInvoke({action:'system-health'});
    if(current())adminRuntime.health=result;
  }catch(error){
    if(current())adminRuntime.health={status:'critical',error:String(error?.message||error||'Diagnóstico indisponível'),checkedAt:new Date().toISOString()};
  }finally{
    if(adminRuntime.healthRequest===ticket){
      adminRuntime.healthPending=false;
      if(current())render();
    }
  }
}

const ADMIN_PROVIDER_HEALTH_CACHE_MS=10*60*1000;
function adminProviderHealthFresh(){
  const checkedAt=Date.parse(adminRuntime.providerHealth?.checkedAt||'');
  return Number.isFinite(checkedAt)&&Date.now()-checkedAt<ADMIN_PROVIDER_HEALTH_CACHE_MS;
}
function adminCacheProviderHealth(health){
  adminRuntime.providerHealth=health||null;
  try{
    if(health){
      sessionStorage.setItem('tamao-admin-provider-health-v1',JSON.stringify({
        cachedAt:new Date().toISOString(),
        health
      }));
    }else{
      sessionStorage.removeItem('tamao-admin-provider-health-v1');
    }
  }catch{}
}
async function adminCheckBillingProviderHealth({silent=false,force=true}={}){
  if(adminRuntime.providerHealthPending)return adminRuntime.providerHealth;
  if(!force&&adminProviderHealthFresh())return adminRuntime.providerHealth;
  adminRuntime.providerHealthPending=true;
  if(!silent)render();
  try{
    const health=await adminInvoke({action:'billing-provider-health'});
    adminCacheProviderHealth(health);
    const provider=health?.provider==='mercadopago'?'Mercado Pago':health?.provider==='woovi'?'Woovi/OpenPix':'PSP ativo';
    if(!silent)toast(health?.ok?provider+' validado':provider+' exige atenção: '+String(health?.reason||health?.status||'indisponível'));
    return health;
  }catch(error){
    const health={
      ok:false,
      status:'unavailable',
      provider:null,
      reason:String(error?.message||error||'Diagnóstico do PSP indisponível'),
      checkedAt:new Date().toISOString()
    };
    adminCacheProviderHealth(health);
    return health;
  }finally{
    adminRuntime.providerHealthPending=false;
    render();
  }
}
async function adminEnsureProviderHealth(){
  if(!adminReady()||adminRuntime.providerHealthPending||adminProviderHealthFresh())return adminRuntime.providerHealth;
  const ingress=adminRuntime.data?.merchantBilling?.paymentIngress;
  if(!ingress?.livePspReady)return adminRuntime.providerHealth;
  return adminCheckBillingProviderHealth({silent:true,force:false});
}

function adminLatestBillingWebhookProbe(d=adminRuntime.data,provider='mercadopago'){
  const rows=Array.isArray(d?.merchantBilling?.webhookProbes)
    ?d.merchantBilling.webhookProbes:[];
  return rows
    .filter(x=>String(x.provider||'').toLowerCase()===String(provider||'').toLowerCase())
    .sort((a,b)=>Date.parse(b.requested_at||0)-Date.parse(a.requested_at||0))[0]||null;
}
function adminFreshVerifiedWebhookProbe(d=adminRuntime.data,provider='mercadopago'){
  const rows=Array.isArray(d?.merchantBilling?.webhookProbes)
    ?d.merchantBilling.webhookProbes:[];
  const cutoff=Date.now()-24*60*60*1000;
  return rows
    .filter(x=>
      String(x.provider||'').toLowerCase()===String(provider||'').toLowerCase()
      &&x.status==='verified'
      &&Date.parse(x.verified_at||0)>=cutoff
    )
    .sort((a,b)=>Date.parse(b.verified_at||0)-Date.parse(a.verified_at||0))[0]||null;
}
async function adminCopyText(value,label='Valor'){
  const text=String(value||'');
  if(!text)return toast('Nada para copiar');
  try{
    await navigator.clipboard.writeText(text);
    toast(label+' copiado');
  }catch{
    prompt('Copie este valor:',text);
  }
}
async function adminGenerateBillingWebhookProbe(){
  const ingress=adminRuntime.data?.merchantBilling?.paymentIngress||{};
  if(String(ingress.activeBillingProvider||'').toLowerCase()!=='mercadopago'){
    return toast('A prova remota desta versão está disponível para Mercado Pago.');
  }
  if(
    ingress.adapterReadiness?.mercadopago?.webhookSecretConfigured!==true
    ||ingress.liveEndpoints?.mercadopago==null
  ){
    return toast('Configure primeiro o webhook HMAC e o endpoint Mercado Pago.');
  }
  try{
    const result=await adminPerform('create-billing-webhook-probe',{provider:'mercadopago'});
    if(!result?.resourceId)return toast('Não foi possível gerar o ID de prova');
    try{await navigator.clipboard.writeText(result.resourceId)}catch{}
    toast('ID de prova criado e copiado. Nenhuma cobrança foi gerada.');
  }catch(e){toast(String(e?.message||e))}
}

async function adminRetryBillingProviderCancel(paymentRequestId){
  if(!paymentRequestId)return toast('Solicitação financeira inválida');
  if(!confirm('Repetir o cancelamento desta cobrança no PSP? A solicitação financeira continuará encerrada.'))return;
  try{
    const result=await adminPerform('merchant-billing-provider-cancel-retry',{paymentRequestId});
    const cancel=result?.providerCancellation||{};
    if(Number(cancel.failed||0)>0){
      toast('Cancelamento no PSP ainda falhou; a pendência continua registrada');
    }else if(Number(cancel.cancelled||0)>0){
      toast('Cobrança cancelada no PSP');
    }else{
      toast('Nenhum cancelamento de PSP está pendente para esta solicitação');
    }
  }catch(e){toast(String(e?.message||e))}
}
function adminSeverityLabel(level){
  return ({critical:'CRÍTICO',high:'ALTO',medium:'MÉDIO',low:'BAIXO'})[String(level)]||String(level||'INFO').toUpperCase();
}
function adminAttentionItems(d){
  const items=[];
  const push=(severity,title,detail,target={})=>items.push({severity,title,detail,...target});
  const readiness=d.launchReadiness||{};
  for(const code of readiness.securityBlockers||[]){
    push('critical','Bloqueio de segurança',adminSecurityBlockerLabel(code),{section:'overview'});
  }
  for(const o of d.controlOrders||[]){
    if(['AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(o.status)||adminOrderIsLate(o)){
      push('critical','Pedido exige intervenção',(o.public_code||o.id)+' • '+adminOrderStatusLabel(o.status),{type:'order',id:o.id});
    }
  }
  for(const x of d.rewardFailures||[]){
    if(x.dead_lettered_at)push('critical','Benefício em dead-letter','Pedido '+x.order_id,{section:'finance'});
  }
  for(const x of d.accountingFailures||[]){
    if(x.dead_lettered_at)push('critical','Settlement em dead-letter','Pedido '+x.order_id,{section:'finance'});
  }
  const now=Date.now();
  for(const x of d.finance?.receivables||[]){
    if(x.due_at&&Date.parse(x.due_at)<now)push('high','Taxa vencida',adminMerchantName(x.merchant_id)+' • '+adminMoney(x.platform_fee_cents),{section:'finance'});
  }
  for(const x of d.finance?.cashbackReimbursements||[]){
    if(x.due_at&&Date.parse(x.due_at)<now)push('high','Cashback vencido',adminMerchantName(x.merchant_id)+' • '+adminMoney(x.cashback_cents),{section:'finance'});
  }
  const billing=d.merchantBilling||{};
  for(const row of adminInterruptedSalePaymentRows(d).filter(x=>x.kind!=='refunded').slice(0,10)){
    const urgency=adminInterruptedSalePaymentUrgency(row);
    push(urgency.level==='critical'?'critical':'high',
      'Conferir pagamento de pedido interrompido',
      (row.order.public_code||String(row.order.id).slice(0,8))+' • '+adminBillingProviderName(row.attempt.provider)+
        ' • '+(row.kind==='approved'?'aprovado sem estorno registrado':
        row.kind==='review'?'resultado em revisão':'registros inconsistentes')+
        ' • '+urgency.label,
      {section:'finance'});
  }
  for(const refund of billing.refunds||[]){
    if(refund.status==='review_required'){
      const linked=Boolean(refund.merchant_id&&refund.payment_request_id);
      push(linked?'critical':'high',
        linked?'Refund do PSP bloqueia revenda':'Refund do PSP sem vínculo',
        (linked?adminMerchantName(refund.merchant_id)+' • ':'')+adminMoney(refund.amount_cents)+' • '+adminBillingRefundReasonLabel(refund.match_reason),
        {section:'finance'});
    }
  }
  for(const statement of billing.statements||[]){
    if(statement.status==='overdue'){
      push('critical','Fechamento diário vencido',
        adminMerchantName(statement.merchant_id)+' • '+adminMoney(statement.amount_due_cents),
        {section:'finance'});
    }
  }
  for(const request of billing.paymentRequests||[]){
    if(request.status==='pending'){
      const age=now-Date.parse(request.requested_at||request.updated_at||new Date().toISOString());
      if(age>24*60*60*1000){
        push('high','Pagamento aguardando conferência há +24h',
          adminMerchantName(request.merchant_id)+' • '+adminMoney(request.expected_amount_cents),
          {section:'finance'});
      }
    }
  }
  for(const event of billing.paymentEvents||[]){
    if(event.status==='review_required'){
      push('high','Evento financeiro exige revisão',
        String(event.provider||'PSP')+' • '+adminMoney(event.amount_cents)+' • '+adminBillingPaymentMatchReasonLabel(event.match_reason),
        {section:'finance'});
    }
  }
  for(const account of billing.accounts||[]){
    if(account.sales_hold){
      push('critical','Revenda em hold financeiro',
        adminMerchantName(account.merchant_id)+' • '+String(account.sales_hold_reason||'débito financeiro'),
        {section:'finance'});
    }
  }
  for(const attempt of d.merchantPayments?.attempts||[]){
    if(attempt.pilot_guard!==true)continue;
    const status=String(attempt.status||'');
    if(status==='review_required'){
      push('critical','Pagamento automático exige revisão',
        adminMerchantName(attempt.merchant_id)+' • '+adminBillingProviderName(attempt.provider)+' • '+adminMerchantPilotIssueLabel(attempt.last_error_code),
        attempt.order_id?{type:'order',id:attempt.order_id}:{section:'finance'});
      continue;
    }
    if(['preparing','checkout_ready','pending','approved'].includes(status)){
      const age=now-Date.parse(attempt.created_at||attempt.updated_at||new Date().toISOString());
      if(age>2*60*60*1000){
        push('high','Validação de pagamento aberta há +2h',
          adminMerchantName(attempt.merchant_id)+' • '+adminBillingProviderName(attempt.provider)+' • '+status.toUpperCase(),
          attempt.order_id?{type:'order',id:attempt.order_id}:{section:'finance'});
      }
    }
  }
  for(const x of d.supportCases||[]){
    if(['open','in_review'].includes(x.status)){
      const age=now-Date.parse(x.created_at||x.updated_at||new Date().toISOString());
      push(age>60*60*1000?'high':'medium','Atendimento '+(age>60*60*1000?'acima de 1h':'aberto'),String(x.category||'Suporte')+' • pedido '+String(x.order_id||'—'),x.order_id?{type:'order',id:x.order_id}:{section:'orders'});
    }
  }
  for(const m of d.merchants||[]){
    if(m.status!=='active')continue;
    const heartbeat=Date.parse(m.last_seen_at||'');
    if(!Number.isFinite(heartbeat)||now-heartbeat>15*60*1000){
      push('high','Revenda sem heartbeat',m.name+' • última atividade '+(m.last_seen_at?formatDateTime(m.last_seen_at):'nunca'),{type:'merchant',id:m.id});
    }
    const price=Date.parse(m.price_confirmed_at||'');
    if(!Number.isFinite(price)||now-price>24*60*60*1000){
      push('medium','Preço precisa reconfirmação',m.name+' • preço '+(m.price_confirmed_at?formatDateTime(m.price_confirmed_at):'nunca confirmado'),{type:'merchant',id:m.id});
    }
  }
  for(const a of d.applications||[]){
    if(a.status==='pending'&&now-Date.parse(a.created_at||'')>24*60*60*1000){
      push('medium','Cadastro aguardando análise',a.company_name+' • há mais de 24h',{section:'partners'});
    }
  }
  for(const warning of readiness.warningDetails||[]){
    if(!warning.confirmed)push('medium','Pendência de produção',adminProductionRequirementLabel(warning.key),{section:'overview'});
  }
  const rank={critical:0,high:1,medium:2,low:3};
  return items.sort((a,b)=>(rank[a.severity]??9)-(rank[b.severity]??9)).slice(0,20);
}
function adminAttentionCenter(d){
  const items=adminAttentionItems(d).filter(item=>{
    const target=item.type==='order'?'orders':item.type==='merchant'?'partners':
      String(item.section||'overview');
    return adminRoleCanSection(target);
  });
  const critical=items.filter(x=>x.severity==='critical').length;
  const high=items.filter(x=>x.severity==='high').length;
  const medium=items.filter(x=>x.severity==='medium').length;
  const action=(x)=>{
    if(x.type&&x.id)return "adminOpenEntity('"+String(x.type).replace(/'/g,'')+"','"+String(x.id).replace(/'/g,'')+"')";
    return "adminSetSection('"+String(x.section||'overview').replace(/'/g,'')+"')";
  };
  return `<section class="section admin-attention">
    <div class="admin-command-card">
      <div class="admin-command-head">
        <div><span class="section-kicker">ATENÇÃO AGORA</span><h2>Decisões prioritárias</h2><p>Exceções operacionais, financeiras e de segurança ordenadas para você agir primeiro no que realmente importa.</p></div>
        <div class="admin-severity-summary">
          <span class="admin-severity-chip critical"><b>${critical}</b> crítico</span>
          <span class="admin-severity-chip high"><b>${high}</b> alto</span>
          <span class="admin-severity-chip medium"><b>${medium}</b> médio</span>
        </div>
      </div>
      ${items.length?`<div class="admin-attention-list">${items.map((x,index)=>`<button type="button" class="admin-attention-item ${esc(x.severity)}" onclick="${action(x)}"><span class="admin-attention-rank">${String(index+1).padStart(2,'0')}</span><span class="admin-attention-severity">${esc(adminSeverityLabel(x.severity))}</span><span class="admin-attention-copy"><strong>${esc(x.title)}</strong><small>${esc(x.detail)}</small></span><span class="admin-attention-arrow" aria-hidden="true">→</span></button>`).join('')}</div>`:'<div class="admin-all-clear"><span aria-hidden="true">✓</span><div><strong>Nenhuma prioridade identificada nas áreas deste perfil.</strong><small>Este resumo é limitado aos dados e às permissões da sessão. Confira as filas especializadas quando necessário.</small></div></div>'}
    </div>
  </section>`;
}
function adminRecentCustomers(d){
  const map=new Map(),seen=new Set();
  for(const o of Array.isArray(d?.controlOrders)?d.controlOrders:[]){
    if(!o||!o.id||seen.has(o.id)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(o.customer_id||'')))continue;
    seen.add(o.id);
    const current=map.get(o.customer_id)||{id:o.customer_id,phone:'',orders:0,totalCents:0,lastAt:null,lastOrder:null};
    current.orders++;
    const amount=adminOverviewMetricInt(o.total_cents);
    if(current.totalCents!==null){
      const total=amount===null?null:adminOverviewMetricInt(current.totalCents+amount);
      current.totalCents=total;
    }
    const at=Date.parse(o.updated_at||'');
    if(!current.lastOrder||(Number.isFinite(at)&&(!current.lastAt||at>Date.parse(current.lastAt)))){
      current.lastAt=Number.isFinite(at)?o.updated_at:null;
      current.lastOrder=o.public_code||o.id;
      current.phone=o.customer_phone_digits||current.phone;
    }
    map.set(o.customer_id,current);
  }
  return [...map.values()].sort((a,b)=>(Date.parse(b.lastAt||'')||0)-(Date.parse(a.lastAt||'')||0));
}
function adminCustomersSection(d){
  if(!adminRoleCanSection('customers'))return '';
  const available=Array.isArray(d?.controlOrders);
  const customers=adminRecentCustomers(d);
  return `<section class="section admin-people-customers">
    <div class="section-head"><div><span class="section-kicker">CLIENTES 360°</span><h2>Relacionamento com clientes</h2><p>Abra o cadastro 360° para consultar o histórico, suporte e feedback. A lista é derivada dos pedidos carregados, não do total de contas cadastradas.</p></div><span class="status-pill ${available?'':'risk'}">${available?customers.length+' cliente(s) na amostra':'Consulta indisponível'}</span></div>
    <div class="admin-people-search card flat"><div><strong>Localizar qualquer registro autorizado</strong><p class="tiny muted">Use a busca geral para encontrar clientes por telefone ou outros identificadores aceitos. Não é necessário ter um pedido nesta lista.</p></div><button type="button" class="secondary" onclick="adminFocusSearch()">Buscar registro</button></div>
    ${!available?'<div class="notice" role="status">Os pedidos não foram recebidos nesta consulta. Atualize o painel antes de interpretar a ausência de resultados.</div>':customers.length?`<div class="admin-entity-grid">${customers.map(x=>`<button type="button" class="card flat admin-entity-card" onclick="adminOpenEntity('customer','${esc(x.id)}')"><div><strong>${esc(x.phone||'Cliente')}</strong><small>${esc(x.lastOrder||'Sem pedido')} • ${x.orders} pedido(s) na amostra</small></div><div><strong>${x.totalCents===null?'—':adminMoney(x.totalCents)}</strong><small>Valor dos pedidos carregados, não pagamento</small></div></button>`).join('')}</div>`:'<div class="empty card">Nenhum cliente identificado nos pedidos carregados. Consulte a busca geral.</div>'}
  </section>`;
}
function adminGlobalSearchView(){
  const results=adminRuntime.searchResults||[];
  const searched=adminRuntime.searchQuery;
  return `<div class="admin-global-search">
    <div class="admin-search-input-wrap">
      <span class="admin-search-icon" aria-hidden="true">${adminNavIcon('audit')}</span>
      <input id="admin-global-search" class="input" type="search" aria-label="Buscar pedido, telefone, CNPJ, revenda ou cliente" maxlength="120" autocomplete="off" placeholder="Buscar pedido, telefone, CNPJ, revenda ou cliente…" value="${esc(searched||'')}" onkeydown="if(event.key==='Enter'){event.preventDefault();adminSearchFromUi()}">
      <kbd class="admin-search-shortcut">Ctrl K</kbd>
      <button class="secondary small admin-search-submit" type="button" onclick="adminSearchFromUi()" ${adminRuntime.searchPending?'disabled aria-busy="true"':''}>${adminRuntime.searchPending?'Buscando…':'Buscar'}</button>
      ${searched?'<button class="ghost small admin-search-clear" type="button" onclick="adminClearSearch()">Limpar</button>':''}
    </div>
    ${searched?`<div class="admin-search-results">
      <div class="tiny muted">${adminRuntime.searchPending?'Consultando control plane…':results.length+' resultado(s) para “'+esc(searched)+'”'}</div>
      ${!adminRuntime.searchPending&&results.length?results.map(x=>`<button type="button" class="admin-search-result" onclick="adminOpenSearchResult('${esc(x.type)}','${esc(x.id)}')"><span class="status-pill">${esc(String(x.type||'').toUpperCase())}</span><span><strong>${esc(x.title||x.id)}</strong><small>${esc(x.subtitle||'')}</small></span><span aria-hidden="true">›</span></button>`).join(''):!adminRuntime.searchPending?'<div class="empty">Nenhum registro encontrado.</div>':''}
    </div>`:''}
  </div>`;
}
function adminTimeline(events=[]){
  const clean=events.filter(x=>x?.at).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  return clean.length?`<div class="admin-timeline">${clean.map(x=>`<div class="admin-timeline-row"><span></span><div><strong>${esc(x.label)}</strong><small>${esc(formatDateTime(x.at))}${x.detail?' • '+esc(x.detail):''}</small></div></div>`).join('')}</div>`:'<div class="tiny muted">Sem eventos cronológicos.</div>';
}
// Read-only simulator for a merchant's SAVED catalogue. It does not use the
// public quote service, create an order, reserve stock, or confer compliance.
function adminMerchantTrialEstimate(detail,productCode,quantity,assumedDiscountCents=0){
  const merchant=detail?.type==='merchant'?detail.merchant:null;
  const rows=Array.isArray(detail?.catalog)?detail.catalog:[];
  const code=String(productCode||'').trim().toUpperCase();
  const product=rows.find(r=>r&&r.product_code===code);
  if(!merchant||!product||product.active!==true)
    return {ok:false,reason:'Produto indisponível neste cadastro para a simulação.'};
  const unit=Number(product.price_cents);
  const stock=Number(product.available_stock);
  const delivery=Number(merchant.delivery_fee_cents);
  const qty=Number(quantity),discount=Number(assumedDiscountCents);
  if(assumedDiscountCents==null||
    ![unit,stock,delivery,qty,discount].every(Number.isSafeInteger)
    ||unit<=0||stock<0||delivery<0||delivery>100000
    ||qty<1||qty>20||qty>stock||discount<0){
    return {ok:false,reason:'Quantidade, preço, estoque ou benefício inválidos.'};
  }
  const subtotal=unit*qty,total=subtotal+delivery;
  if(!Number.isSafeInteger(total)||discount>total)
    return {ok:false,reason:'Benefício de teste maior que o total cadastrado.'};
  const minimum=Number(product.min_price_cents);
  const maximum=Number(product.max_price_cents);
  const range=String(product.pricing_mode||'fixed')==='range'&&
    Number.isSafeInteger(minimum)&&Number.isSafeInteger(maximum)&&
    minimum>0&&maximum>=minimum&&unit>=minimum&&unit<=maximum;
  return {ok:true,source:'admin_merchant_catalog_internal_calculator_v1',
    productCode:code,productName:String(product.product_name||code),
    pricingMode:String(product.pricing_mode||'fixed'),
    hasPriceRange:range,minUnitPriceCents:range?minimum:null,
    maxUnitPriceCents:range?maximum:null,
    quantity:qty,unitPriceCents:unit,stock,deliveryCents:delivery,
    subtotalCents:subtotal,originalTotalCents:total,
    assumedDiscountCents:discount,simulatedTotalCents:total-discount,
    lastConfirmedAt:product.price_confirmed_at||null,
    publicQuote:false,orderCreated:false,merchantActivated:false,
    complianceVerified:false,paymentCreated:false};
}
// Cesta de testes administrativos: múltiplos SKUs do MESMO catálogo salvo.
// Não usa a cotação pública, estoque real, fluxo de pedidos ou PSP.
function adminMerchantTrialBasketEstimate(detail,quantities,assumedDiscountCents=0){
  const merchant=detail?.type==='merchant'?detail.merchant:null;
  const catalog=Array.isArray(detail?.catalog)?detail.catalog:[];
  const requested=quantities&&typeof quantities==='object'&&!Array.isArray(quantities)
    ?Object.entries(quantities):[];
  const discount=Number(assumedDiscountCents);
  const delivery=Number(merchant?.delivery_fee_cents);
  if(!merchant||!requested.length||requested.length>40||
    assumedDiscountCents==null||!Number.isSafeInteger(discount)||discount<0||
    !Number.isSafeInteger(delivery)||delivery<0||delivery>100000)
    return {ok:false,reason:'Seleção, frete ou desconto inválidos para a cesta.'};
  const items=[];
  let subtotal=0,totalQuantity=0;
  for(const [key,rawQty] of requested){
    const code=String(key).trim().toUpperCase();
    if(!/^[A-Z0-9_-]{1,24}$/.test(code))
      return {ok:false,reason:'Código de produto inválido.'};
    const qty=Number(rawQty);
    if(!Number.isSafeInteger(qty)||qty<0||qty>20)
      return {ok:false,reason:'Quantidade inválida na cesta.'};
    if(qty===0)continue;
    const product=catalog.find(p=>p?.product_code===code);
    const price=Number(product?.price_cents),stock=Number(product?.available_stock);
    if(!product||product.active!==true||
       !Number.isSafeInteger(price)||price<=0||
       !Number.isSafeInteger(stock)||stock<qty){
      return {ok:false,reason:'Há produto sem preço, estoque ou cadastro ativo.'};
    }
    const line=price*qty;
    if(!Number.isSafeInteger(line)||!Number.isSafeInteger(subtotal+line))
      return {ok:false,reason:'Total da cesta excede o limite de cálculo.'};
    subtotal+=line;
    totalQuantity+=qty;
    items.push({
      productCode:code,productName:String(product.product_name||code),
      quantity:qty,priceCents:price,lineTotalCents:line,
      priceConfirmedAt:product.price_confirmed_at||null
    });
  }
  const total=subtotal+delivery;
  if(!items.length||totalQuantity>20||!Number.isSafeInteger(total)||discount>total)
    return {ok:false,reason:'Cesta vazia, acima de 20 unidades ou benefício maior que o total.'};
  const now=Date.now();
  const staleItemCount=items.filter(item=>{
    const date=Date.parse(String(item.priceConfirmedAt||''));
    return !Number.isFinite(date)||date>now||now-date>86400000;
  }).length;
  const freightCheckedAt=Date.parse(String(merchant.delivery_fee_confirmed_at||''));
  const deliveryNeedsReview=!Number.isFinite(freightCheckedAt)||
    freightCheckedAt>now||now-freightCheckedAt>86400000;
  // Match the server's P1–P90 / cylinder family; classify registered custom
  // codes using the already-authorized admin registry, without new requests.
  const profiles=Array.isArray(adminRuntime.data?.productRegistry?.products)
    ?adminRuntime.data.productRegistry.products:[];
  const isGlp=item=>{
    const code=String(item.productCode||'').toUpperCase();
    if(/^P(?:[1-9]|[1-8][0-9]|90)(?:_CONTAINER)?$/.test(code))return true;
    return profiles.some(p=>p?.active===true&&p.product_code===code&&
      ['regulated_glp','regulated_glp_container'].includes(p.delivery_class));
  };
  const mixedLoad=items.some(isGlp)&&items.some(item=>!isGlp(item));
  const mixedLoadVerified=Array.isArray(detail?.deliveryCapabilities)&&
    detail.deliveryCapabilities.some(x=>x?.capability_code==='regulated_glp_mixed_load_verified'&&x.active===true);
  return {ok:true,source:'admin_merchant_basket_internal_calculator_v1',
    items,subtotalCents:subtotal,deliveryCents:delivery,
    originalTotalCents:total,assumedDiscountCents:discount,
    simulatedTotalCents:total-discount,totalQuantity,staleItemCount,deliveryNeedsReview,
    mixedLoadRequiresVerification:mixedLoad&&!mixedLoadVerified,
    publicQuote:false,orderCreated:false,merchantActivated:false,
    complianceVerified:false,paymentCreated:false,stockReserved:false};
}
// V1.909 — purely hypothetical discount; never a real coupon, invoice or order.
function adminMerchantTrialDiscountChoose(value){
  if(!['0','5','10','15','20','30'].includes(String(value)))return false;
  const field=document.getElementById('admin-merchant-trial-benefit');
  if(!field||field.disabled)return false;
  field.value=Number(value).toFixed(2).replace('.',',');return true;
}
function adminMerchantTrialView(detail){
  if(!adminRoleCanSection('partners')||detail?.type!=='merchant')return '';
  const merchant=detail.merchant||{};
  const list=Array.isArray(detail.catalog)?detail.catalog:[];
  const offers=list.filter(p=>p&&p.active===true&&
    Number.isSafeInteger(p.price_cents)&&p.price_cents>0&&
    Number.isSafeInteger(p.available_stock)&&p.available_stock>0);
  const state=adminRuntime.merchantTrial||{};
  const ownerId=String(adminRuntime.session?.user?.id||'');
  const mine=ownerId!==''&&state.adminUserId===ownerId&&
    state.merchantId===merchant.id;
  const code=mine&&offers.some(p=>p.product_code===state.code)
    ?state.code:offers[0]?.product_code||'';
  const quantity=mine&&Number.isSafeInteger(state.quantity)?state.quantity:1;
  const discount=mine&&Number.isSafeInteger(state.discountCents)?state.discountCents:0;
  const result=mine?state.result:null;
  const currentProduct=offers.find(p=>p.product_code===code);
  const dated=currentProduct?.price_confirmed_at?
    Date.parse(currentProduct.price_confirmed_at):NaN;
  const old=Number.isFinite(dated)&&Date.now()-dated>86400000;
  const money=adminMoney;
  return `<section class="section" aria-label="Simulador interno do catálogo">
    <div class="card flat form-stack">
      <h3>Simular preços desta revenda</h3>
      <p class="tiny muted">Área exclusiva do Admin. Usa apenas preços e estoque cadastrados;
        não cria cotação comercial, pedido, pagamento ou desconto real.</p>
      ${old?'<div class="notice">Preço sem reconfirmação nas últimas 24 horas. O cálculo é histórico, não uma oferta atual.</div>':''}
      ${merchant.status!=='active'||merchant.online!==true?
        '<div class="notice">Revenda não disponível para pedidos reais. A simulação não ativa o cadastro.</div>':''}
      ${offers.length?`<div class="form-grid">
        <div class="input-wrap"><label for="admin-merchant-trial-sku">Produto</label>
          <select class="input" id="admin-merchant-trial-sku">
            ${offers.map(p=>'<option value="'+esc(p.product_code)+'"'+
              (p.product_code===code?' selected':'')+'>'+esc(p.product_name)+
              ' — '+money(p.price_cents)+'</option>').join('')}
          </select></div>
        <div class="input-wrap"><label for="admin-merchant-trial-qty">Quantidade (1 a 20)</label>
          <select class="input" id="admin-merchant-trial-qty">
            ${Array.from({length:20},(_,i)=>'<option value="'+(i+1)+'"'+(quantity===i+1?' selected':'')+'>'+(i+1)+' unidade(s)</option>').join('')}
          </select></div>
        <div class="input-wrap"><label for="admin-merchant-trial-benefit">Desconto hipotético (R$)</label>
          <select class="input" aria-label="Desconto hipotético pronto" onchange="adminMerchantTrialDiscountChoose(this.value)">
            <option value="">Escolha um desconto de simulação ou edite abaixo</option>
            ${[0,5,10,15,20,30].map(v=>'<option value="'+v+'">'+(v===0?'Sem desconto':'R$ '+v)+'</option>').join('')}
          </select>
          <input class="input" id="admin-merchant-trial-benefit" type="text"
            inputmode="decimal" maxlength="11"
            value="${esc((discount/100).toFixed(2).replace('.',','))}"></div>
      </div>
      <div class="order-actions"><button class="secondary small" type="button"
        onclick="adminMerchantTrialCalculate()">Calcular total de teste</button></div>`
       :'<p class="muted">Não há produtos ativos com preço e estoque para simular.</p>'}
      ${offers.length?'<details class="admin-merchant-trial-basket"><summary>Simular cesta com vários produtos</summary>'+
        '<div class="form-grid">'+offers.map(p=>
          '<div class="input-wrap"><label for="admin-merchant-basket-'+esc(p.product_code)+'">'+
          esc(p.product_name)+' — '+money(p.price_cents)+'</label>'+
          '<input class="input" id="admin-merchant-basket-'+esc(p.product_code)+
          '" type="number" inputmode="numeric" min="0" max="20" step="1" value="'+
          (mine&&state.mode==='basket'&&Number.isSafeInteger(state.basket?.[p.product_code])
            ?state.basket[p.product_code]:0)+'"></div>').join('')+'</div>'+
        '<p class="tiny muted">O total soma os produtos e a taxa cadastrada apenas uma vez. Estoque, entrega, regras de gás e descontos são conferidos no pedido real, não neste teste.</p>'+
        '<button class="secondary small" type="button" onclick="adminMerchantTrialBasketCalculate()">Simular cesta completa</button>'+
        '</details>':''}
      ${mine&&state.error?'<div class="notice danger" role="alert">'+esc(state.error)+'</div>':''}
      ${result?.ok&&state.mode==='basket'?`<div class="card flat" aria-label="Resultado do teste da cesta">
        <strong>Cesta simulada · ${result.totalQuantity} unidade(s)</strong>
        ${result.items.map(item=>'<div class="order-line">'+
          esc(item.quantity+' × '+item.productName)+'<strong>'+
          money(item.lineTotalCents)+'</strong></div>').join('')}
        <div class="order-line">Produtos: <strong>${money(result.subtotalCents)}</strong></div>
        <div class="order-line">Entrega cadastrada, não confirmada: <strong>${money(result.deliveryCents)}</strong></div>
        <div class="order-line">Sem benefício: <strong>${money(result.originalTotalCents)}</strong></div>
        <div class="order-line">Benefício hipotético: <strong>− ${money(result.assumedDiscountCents)}</strong></div>
        <div class="order-line">Total de teste: <strong>${money(result.simulatedTotalCents)}</strong></div>
        ${result.staleItemCount>0?'<div class="notice">Preços sem reconfirmação recente: '+esc(result.staleItemCount)+' item(ns). Consulte a revenda antes de uma venda real.</div>':''}
        ${result.deliveryNeedsReview?'<div class="notice">Taxa de entrega cadastrada sem confirmação nas últimas 24 horas.</div>':''}
        ${result.mixedLoadRequiresVerification?'<div class="notice">Gás com outros produtos: capacidade de transporte misto ainda não validada.</div>':''}
        <small>Cálculo interno. Nenhuma oferta pública, pedido, Pix ou reserva de estoque foi criada.</small>
      </div>`:''}
      ${result?.ok&&state.mode!=='basket'?`<div class="card flat" aria-label="Resultado do teste de preços">
        <strong>${esc(result.productName)} · ${result.quantity} unidade(s)</strong>
        ${result.hasPriceRange?'<small>Faixa cadastrada por unidade: '+
          money(result.minUnitPriceCents)+' a '+money(result.maxUnitPriceCents)+
          '. Cálculo ilustrativo pelo preço registrado de '+money(result.unitPriceCents)+'.</small>':''}
        <div class="order-line">Produtos: <strong>${money(result.subtotalCents)}</strong></div>
        <div class="order-line">Taxa de entrega cadastrada (não verificada): <strong>${money(result.deliveryCents)}</strong></div>
        <div class="order-line">Sem benefício: <strong>${money(result.originalTotalCents)}</strong></div>
        <div class="order-line">Benefício hipotético: <strong>− ${money(result.assumedDiscountCents)}</strong></div>
        <div class="order-line">Total de teste: <strong>${money(result.simulatedTotalCents)}</strong></div>
        <small>Última confirmação cadastrada: ${result.lastConfirmedAt?esc(formatDateTime(result.lastConfirmedAt)):'não informada'}.
          Nenhum valor foi cobrado nem creditado.</small>
      </div>`:''}
    </div>
  </section>`;
}
function adminMerchantTrialBasketCalculate(){
  if(!adminReady()||!adminRoleCanSection('partners'))return;
  const detail=adminRuntime.detail;
  if(detail?.type!=='merchant'||!detail.merchant?.id)return;
  const rows=Array.isArray(detail.catalog)?detail.catalog:[];
  const basket={};
  for(const p of rows){
    if(!p?.product_code||!p.active||!Number.isSafeInteger(p.price_cents)||
       p.price_cents<=0||!Number.isSafeInteger(p.available_stock)||p.available_stock<=0)continue;
    const raw=document.getElementById('admin-merchant-basket-'+p.product_code)?.value;
    if(raw==null)continue;
    const value=String(raw).trim();
    basket[p.product_code]=/^(?:0|[1-9]|1\d|20)$/.test(value)?Number(value):NaN;
  }
  const discountRaw=String(document.getElementById('admin-merchant-trial-benefit')?.value||'').trim();
  const discount=discountRaw==='0'||discountRaw==='0,00'||discountRaw==='0.00'
    ?0:adminFinanceLabCents(discountRaw);
  const result=adminMerchantTrialBasketEstimate(detail,basket,discount);
  adminRuntime.merchantTrial={
    mode:'basket',adminUserId:String(adminRuntime.session?.user?.id||''),
    merchantId:detail.merchant.id,basket,discountCents:discount,
    result:result.ok?result:null,error:result.ok?null:result.reason
  };
  render();
}
function adminMerchantTrialCalculate(){
  if(!adminReady()||!adminRoleCanSection('partners'))return;
  const detail=adminRuntime.detail;
  if(detail?.type!=='merchant'||!detail.merchant?.id)return;
  const code=String(document.getElementById('admin-merchant-trial-sku')?.value||'');
  const rawQty=String(document.getElementById('admin-merchant-trial-qty')?.value||'');
  const rawDiscount=String(document.getElementById('admin-merchant-trial-benefit')?.value||'').trim();
  const quantity=/^(?:[1-9]|1\d|20)$/.test(rawQty)?Number(rawQty):NaN;
  const discount=rawDiscount==='0'||rawDiscount==='0,00'||rawDiscount==='0.00'
    ?0:adminFinanceLabCents(rawDiscount);
  const result=adminMerchantTrialEstimate(detail,code,quantity,discount);
  adminRuntime.merchantTrial={
    adminUserId:String(adminRuntime.session?.user?.id||''),
    merchantId:detail.merchant.id,code,quantity,discountCents:discount,
    result:result.ok?result:null,error:result.ok?null:result.reason
  };
  render();
}

function adminDetailView(){
  const d=adminRuntime.detail;
  if(!d)return '';
  if(d.loading)return '<div class="admin-drawer-backdrop" onclick="adminCloseDetail()"><aside class="admin-drawer" onclick="event.stopPropagation()"><div class="empty card">Carregando visão 360°…</div></aside></div>';
  if(d.error)return `<div class="admin-drawer-backdrop" onclick="adminCloseDetail()"><aside class="admin-drawer" onclick="event.stopPropagation()"><div class="admin-drawer-head"><h2>Detalhes</h2><button class="ghost small" onclick="adminCloseDetail()">Fechar</button></div><div class="notice danger">${esc(d.error)}</div></aside></div>`;

  let content='';
  if(d.type==='order'){
    const o=d.order||{};
    const timeline=[
      {label:'Pedido criado',at:o.created_at},
      {label:'Revenda aceitou',at:o.accepted_at},
      {label:'Saiu para entrega',at:o.dispatched_at},
      {label:'Chegando',at:o.arriving_at},
      {label:'Entregue',at:o.delivered_at},
      {label:'Liquidado',at:o.settled_at}
    ];
    content=`<div class="admin-drawer-head"><div><span class="section-kicker">PEDIDO 360°</span><h2>${esc(o.public_code||o.id)}</h2></div><button class="ghost small" onclick="adminCloseDetail()">Fechar</button></div>
      <div class="merchant-kpis">
        <div class="kpi"><span class="label">Status</span><strong>${esc(adminOrderStatusLabel(o.status))}</strong></div>
        <div class="kpi"><span class="label">Total</span><strong>${adminMoney(o.total_cents)}</strong></div>
        <div class="kpi"><span class="label">Pagamento</span><strong>${esc(o.payment_method||'—')}</strong></div>
        <div class="kpi"><span class="label">Financeiro</span><strong>${esc(o.financial_state||'—')}</strong></div>
      </div>
      <div class="order-actions" style="margin:12px 0">
        ${o.customer_id?`<button class="secondary small" onclick="adminOpenEntity('customer','${esc(o.customer_id)}')">Cliente 360°</button>`:''}
        ${o.merchant_id?`<button class="secondary small" onclick="adminOpenEntity('merchant','${esc(o.merchant_id)}')">Revenda 360°</button>`:''}
      </div>
      <section class="section"><h3>Timeline</h3>${adminTimeline(timeline)}</section>
      <section class="section"><h3>Itens</h3><div class="list">${(d.items||[]).map(x=>`<div class="list-row"><div><strong>${esc(x.product_name)}</strong><br><small>${Number(x.quantity)} × ${adminMoney(x.unit_price_cents)}</small></div><strong>${adminMoney(x.line_total_cents)}</strong></div>`).join('')||'<div class="tiny muted">Sem itens.</div>'}</div></section>
      <section class="section"><h3>Entrega</h3><div class="card flat"><div class="order-line"><strong>Telefone:</strong> ${esc(o.customer_phone_digits||'—')}</div><div class="order-line"><strong>CEP:</strong> ${esc(o.postal_code||'—')}</div><div class="order-line"><strong>Endereço:</strong> ${esc(o.address_text||'dados minimizados')}</div>${o.delivery_reference?`<div class="order-line"><strong>Referência:</strong> ${esc(o.delivery_reference)}</div>`:''}</div></section>
      <section class="section"><h3>Suporte e financeiro</h3><div class="merchant-kpis"><div class="kpi"><span class="label">Atendimentos</span><strong>${(d.support||[]).length}</strong></div><div class="kpi"><span class="label">Taxa plataforma</span><strong>${adminMoney(d.finance?.receivable?.platform_fee_cents)}</strong></div><div class="kpi"><span class="label">Cashback</span><strong>${adminMoney(d.finance?.reimbursement?.cashback_cents)}</strong></div><div class="kpi"><span class="label">Ajustes</span><strong>${(d.finance?.adjustments||[]).length}</strong></div></div></section>
      <section class="section"><h3>Auditoria</h3><div class="list">${(d.audit||[]).map(x=>`<div class="list-row"><div><strong>${esc(x.action)}</strong><br><small>${esc(x.target_type)}</small></div><small>${esc(formatDateTime(x.created_at))}</small></div>`).join('')||'<div class="tiny muted">Sem ações administrativas.</div>'}</div></section>`;
  }else if(d.type==='merchant'){
    const m=d.merchant||{};
    const metrics=d.metrics||{};
    content=`<div class="admin-drawer-head"><div><span class="section-kicker">REVENDA 360°</span><h2>${esc(m.name||m.id)}</h2></div><button class="ghost small" onclick="adminCloseDetail()">Fechar</button></div>
      <div class="merchant-kpis">
        <div class="kpi"><span class="label">Status</span><strong>${esc(m.status||'—')}</strong></div>
        <div class="kpi"><span class="label">Trust</span><strong>${Number(m.trust_score||0)}/100</strong></div>
        <div class="kpi"><span class="label">Pedidos</span><strong>${Number(metrics.orders||0)}</strong></div>
        <div class="kpi"><span class="label">Cancelamento</span><strong>${metrics.cancellationRate==null?'—':Math.round(metrics.cancellationRate*100)+'%'}</strong></div>
      </div>
      ${adminMerchantProgressView((Array.isArray(adminRuntime.data?.merchants)?adminRuntime.data.merchants:[]).find(x=>x?.id===m.id))}
      <div class="order-actions" style="margin:12px 0">
        <button type="button" class="primary small" onclick="adminMerchantReturnToControls('${esc(m.id)}')">Revisar documentos e habilitação</button>
      </div>
      <section class="section"><h3>Operação</h3><div class="card flat"><div class="order-line"><strong>Online:</strong> ${m.online?'sim':'não'} • <strong>Heartbeat:</strong> ${m.last_seen_at?esc(formatDateTime(m.last_seen_at)):'nunca'}</div><div class="order-line"><strong>Preço confirmado:</strong> ${m.price_confirmed_at?esc(formatDateTime(m.price_confirmed_at)):'nunca'}</div><div class="order-line"><strong>CNPJ:</strong> ${esc(m.cnpj||'—')}</div>${d.business?`<div class="order-line"><strong>Responsável:</strong> ${esc(d.business.responsible_name||'—')} • ${esc(d.business.whatsapp||'')}</div>`:''}</div></section>
      <section class="section"><h3>Compliance e capacidade</h3><div class="merchant-kpis"><div class="kpi"><span class="label">CNPJ</span><strong>${esc(d.compliance?.cnpj_status||'—')}</strong></div><div class="kpi"><span class="label">ANP</span><strong>${esc(d.compliance?.anp_status||'—')}</strong></div><div class="kpi"><span class="label">Pagamentos</span><strong>${(d.payments||[]).filter(x=>x.active).length}</strong></div><div class="kpi"><span class="label">Equipe</span><strong>${(d.members||[]).filter(x=>x.active).length}</strong></div></div></section>
      <section class="section"><h3>Catálogo</h3><div class="list">${(d.catalog||[]).map(x=>`<div class="list-row"><div><strong>${esc(x.product_name)}</strong><br><small>${x.available_stock} em estoque • ${x.active?'ativo':'pausado'}</small></div><strong>${adminMoney(x.price_cents)}</strong></div>`).join('')||'<div class="tiny muted">Catálogo vazio.</div>'}</div></section>
      ${adminMerchantTrialView(d)}
      <section class="section"><h3>Pedidos recentes</h3><div class="list">${(d.orders||[]).slice(0,20).map(x=>`<button class="list-row admin-row-button" onclick="adminOpenEntity('order','${esc(x.id)}')"><div><strong>${esc(x.public_code)}</strong><br><small>${esc(adminOrderStatusLabel(x.status))}</small></div><strong>${adminMoney(x.total_cents)}</strong></button>`).join('')||'<div class="tiny muted">Sem pedidos.</div>'}</div></section>
      <section class="section"><h3>Financeiro e suporte</h3><div class="merchant-kpis"><div class="kpi"><span class="label">Atendimentos</span><strong>${(d.support||[]).length}</strong></div><div class="kpi"><span class="label">Recebíveis</span><strong>${(d.finance?.receivables||[]).filter(x=>x.status==='open').length}</strong></div><div class="kpi"><span class="label">Cashback</span><strong>${(d.finance?.reimbursements||[]).filter(x=>x.status==='open').length}</strong></div><div class="kpi"><span class="label">Ajustes</span><strong>${(d.finance?.adjustments||[]).filter(x=>x.status==='open').length}</strong></div></div></section>`;
  }else if(d.type==='customer'){
    const m=d.metrics||{};
    const latest=(d.orders||[])[0]||{};
    content=`<div class="admin-drawer-head"><div><span class="section-kicker">CLIENTE 360°</span><h2>${esc(latest.customer_phone_digits||'Cliente')}</h2><small class="muted">${esc(d.id)}</small></div><button class="ghost small" onclick="adminCloseDetail()">Fechar</button></div>
      <div class="merchant-kpis">
        <div class="kpi"><span class="label">Pedidos</span><strong>${Number(m.orders||0)}</strong></div>
        <div class="kpi"><span class="label">Liquidados</span><strong>${Number(m.settled||0)}</strong></div>
        <div class="kpi"><span class="label">Volume</span><strong>${adminMoney(m.spendCents)}</strong></div>
        <div class="kpi"><span class="label">Cashback</span><strong>${adminMoney(m.cashbackCents)}</strong></div>
      </div>
      <section class="section"><h3>Conta</h3><div class="card flat"><div class="order-line"><strong>Código de indicação:</strong> ${esc(d.profile?.referral_code||'—')}</div><div class="order-line"><strong>Desde:</strong> ${d.profile?.created_at?esc(formatDateTime(d.profile.created_at)):'—'}</div><div class="order-line"><strong>Atendimentos:</strong> ${(d.support||[]).length} • <strong>Feedbacks:</strong> ${(d.feedback||[]).length}</div></div></section>
      <section class="section"><h3>Histórico de pedidos</h3><div class="list">${(d.orders||[]).map(x=>`<button class="list-row admin-row-button" onclick="adminOpenEntity('order','${esc(x.id)}')"><div><strong>${esc(x.public_code)}</strong><br><small>${esc(adminOrderStatusLabel(x.status))} • ${esc(x.supplier_name_snapshot||'sem revenda')}</small></div><strong>${adminMoney(x.total_cents)}</strong></button>`).join('')||'<div class="tiny muted">Sem pedidos.</div>'}</div></section>
      <section class="section"><h3>Feedback</h3><div class="list">${(d.feedback||[]).map(x=>`<div class="list-row"><div><strong>${Number(x.rating||0)}/5</strong><br><small>${esc((x.tags||[]).join(' • ')||x.note||'Sem observação')}</small></div><small>${esc(formatDateTime(x.created_at))}</small></div>`).join('')||'<div class="tiny muted">Sem feedback.</div>'}</div></section>`;
  }
  return `<div class="admin-drawer-backdrop" onclick="adminCloseDetail()"><aside class="admin-drawer" onclick="event.stopPropagation()">${content}</aside></div>`;
}
function adminPublicationRecoveryView(p){
  if(!p||p.readOnly!==true)return '';
  const recovery=p.recovery||{};
  const checks=Array.isArray(recovery.checks)?recovery.checks:[];
  const guidance=Array.isArray(p.guidance)?p.guidance:[];
  const proven=recovery.verified===true&&p.status==='healthy'&&checks.length===4&&
    checks.every(item=>item.ok===true)&&guidance.length===0;
  const list=checks.map(item=>'<div class="order-line"><strong>'+
    (item.ok===true?'Confirmado: ':'Não confirmado: ')+esc(item.label||'Verificação')+
    '</strong> — '+esc(item.evidence||'sem evidência')+'</div>').join('');
  const advisory=guidance.slice(0,10).map(item=>
    '<article class="card flat"><h4>'+esc(item.problem||'Situação a conferir')+'</h4>'+
    '<p><strong>Impacto:</strong> '+esc(item.impact||'Não determinado')+'</p>'+
    '<p><strong>Próxima ação:</strong> '+esc(item.action||'Conferir evidências')+'</p>'+
    '<p><strong>Como confirmar:</strong> '+esc(item.recoveryCriteria||'Repetir diagnóstico')+'</p>'+
    '<small class="muted">Orientação administrativa. Nenhuma correção foi executada automaticamente.</small>'+
    '</article>').join('');
  const heading=proven?'Conformidade atual comprovada':'Plano de verificação e recuperação';
  const description=proven
    ?'A consulta atual confirmou as quatro evidências para a mesma versão. Não comprova quando uma falha anterior foi resolvida.'
    :'Prioridades sugeridas com base nos dados disponíveis. Sem prova completa, não consideramos a publicação recuperada.';
  return '<section class="section admin-publication-recovery" aria-label="Orientações para publicação">'+
    '<div class="section-head"><div><h3>'+heading+'</h3><p>'+description+'</p></div></div>'+
    '<div class="card flat"><h4>Comprovações necessárias</h4>'+list+'</div>'+
    (advisory?'<div class="list">'+advisory+'</div>':'')+
    '<p class="tiny muted">Diagnóstico consultivo, somente leitura. Atualize Sistema para obter uma nova observação.</p>'+
    '</section>';
}
function adminPublicationHealthView(p){
 if(!p||p.source!=='publication_v1_220')return '<div class="notice">Diagnóstico da publicação indisponível.</div>';
 const labels={healthy:'Confirmada',attention:'Exige atenção',checking:'Verificando',unverified:'Sem comprovação'};
 const brief=x=>/^[0-9a-f]{40}$/.test(String(x||''))?String(x).slice(0,12):'não confirmado';
 const flow=(p.workflows||[]).map(x=>{
   const state={ok:'Aprovado',checking:'Executando',unknown:'Sem confirmação',attention:'Exige atenção'}[x.status]||'Sem confirmação';
   const link=typeof x.url==='string'&&/^https:\/\/github\.com\/carloskk07\/gassg\/actions\/runs\/\d+$/.test(x.url)
     ?' <a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Ver execução</a>':'';
   return '<div class="order-line"><strong>'+esc(x.name)+'</strong> — '+esc(state)+link+'</div>';
 }).join('');
 const probes=(p.portals?.probes||[]).map(x=>'<div class="order-line">'+
   esc(({customer:'Clientes',merchant:'Revendas',admin:'Administração'})[x.role]||x.role)+
   ': '+esc(brief(x.sourceSha))+' • '+(x.ok&&p.headSha&&x.sourceSha===p.headSha?'Versão atual':x.ok?'Versão diferente':'Não validado')+'</div>').join('');
 const findings=(p.issues||[]).map(x=>'<div class="order-line">• '+esc(x)+'</div>').join('');
 return '<section class="section"><div class="section-head"><div><span class="section-kicker">RASTREABILIDADE</span>'+
 '<h3>Publicação GitHub, Cloudflare e Supabase</h3>'+
 '<p>Diagnóstico somente para leitura. Não autoriza alterações operacionais.</p></div>'+
 '<span class="status-pill '+(p.status==='healthy'?'online':'risk')+'">'+
 esc(labels[p.status]||'Sem comprovação')+'</span></div>'+
 '<div class="merchant-kpis"><div class="kpi"><span class="label">GitHub main</span><strong>'+esc(brief(p.headSha))+'</strong></div>'+
 '<div class="kpi"><span class="label">Cloudflare</span><strong>'+esc(brief(p.portals?.sourceSha))+'</strong></div>'+
 '<div class="kpi"><span class="label">Atestação Supabase</span><strong>'+
 (p.attestation?.status==='ok'?'Vigente':'Pendente')+'</strong></div></div>'+
 '<div class="card flat"><h4>Três portais</h4>'+probes+'</div>'+
 '<div class="card flat"><h4>Automação GitHub</h4>'+flow+'</div>'+
 (findings?'<div class="notice"><strong>Verificar</strong>'+findings+'</div>':'')+
 adminPublicationRecoveryView(p)+
 '<small class="muted">Última consulta: '+esc(formatDateTime(p.checkedAt))+'</small></section>';
}
// V1.294 — founder/operations push reliability view; never enables message delivery.
async function adminPushReliabilityLoadFromUi(){
  const identity=String(adminRuntime.session?.user?.id||'');
  const role=String(adminCurrentRole());
  if(!adminReady()||!identity||!['superadmin','operations','readonly'].includes(role))
    return toast('Entre com um perfil administrativo autorizado.');
  if(adminRuntime.pushReliability.loading)return;
  adminRuntime.pushReliability.loading=true;
  adminRuntime.pushReliability.error=null;
  render();
  try{
    const token=await adminAccessToken();
    const result=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/admin-push-reliability',{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':CHAMA_BACKEND.publishableKey,
        'Authorization':'Bearer '+token},
      body:JSON.stringify({action:'read'}),cache:'no-store'
    });
    let data=null;try{data=await result.json()}catch{}
    if(!result.ok)throw new Error(data?.error==='ADMIN_ACCESS_DENIED'
      ?'Este perfil não pode consultar a confiabilidade do push.'
      :'Não foi possível consultar a central de notificações.');
    if(data?.source!=='admin_push_reliability_v1_294'||data.readOnly!==true||
       !data.summary||!Array.isArray(data.merchants)||
       data.merchants.length>30||!data.gates||data.gates.automaticDeliveryVerified!==false)
      throw new Error('O servidor retornou dados incompletos. Tente novamente.');
    if(!adminReady()||String(adminRuntime.session?.user?.id||'')!==identity||
       String(adminCurrentRole())!==role)return;
    adminRuntime.pushReliability.data=data;
    adminRuntime.pushReliability.loadedFor=identity;
    adminRuntime.pushReliability.checkedAt=new Date().toISOString();
  }catch(error){
    if(adminReady()&&String(adminRuntime.session?.user?.id||'')===identity){
      adminRuntime.pushReliability.error=String(error?.message||'Falha ao consultar o push.');
    }
  }finally{adminRuntime.pushReliability.loading=false;render();}
}
function adminPushReliabilityView(){
  if(!['superadmin','operations','readonly'].includes(adminCurrentRole()))return '';
  const state=adminRuntime.pushReliability;
  const identity=String(adminRuntime.session?.user?.id||'');
  const data=state.loadedFor===identity?state.data:null;
  const count=(obj,key)=>Number.isSafeInteger(obj?.[key])&&obj[key]>=0?String(obj[key]):'0';
  const summary=data?.summary||{};
  const gate=data?.gates||{};
  const button='<button type="button" class="secondary small" '+(state.loading?'disabled':'')+
    ' onclick="adminPushReliabilityLoadFromUi()">'+(state.loading?'Conferindo…':'Atualizar indicadores')+'</button>';
  if(!data)return '<section class="section"><div class="section-head"><div>'+
    '<span class="section-kicker">NOTIFICAÇÕES DAS REVENDAS</span>'+
    '<h2>Confiabilidade dos avisos push</h2>'+
    '<p>Indicadores reais de cadastro, testes e relatos dos aparelhos, sem disparar mensagens.</p>'+
    '</div>'+button+'</div>'+
    (state.error?'<div class="notice danger">'+esc(state.error)+'</div>':'')+
    '<div class="empty card">Selecione Atualizar indicadores para consultar o servidor.</div></section>';
  const rows=data.merchants.map(row=>'<tr><td>'+esc(String(row.name||'Revenda'))+
    '</td><td>'+count(row,'devices')+'</td><td>'+count(row,'tests')+
    '</td><td>'+count(row,'providerAccepted')+'</td><td>'+count(row,'reportedSeen')+
    '</td><td>'+count(row,'reportedNotSeen')+'</td><td>'+count(row,'reportedWarning')+'</td></tr>').join('');
  return '<section class="section"><div class="section-head"><div>'+
    '<span class="section-kicker">NOTIFICAÇÕES DAS REVENDAS</span>'+
    '<h2>Confiabilidade dos avisos push</h2>'+
    '<p>Últimos 7 dias • consultado '+esc(formatDateTime(state.checkedAt))+
    '. Somente fatos registrados; nenhuma notificação é disparada.</p></div>'+button+'</div>'+
    (state.error?'<div class="notice danger">'+esc(state.error)+'</div>':'')+
    '<div class="merchant-kpis">'+
      '<div class="kpi"><span class="label">Aparelhos cadastrados</span><strong>'+count(summary,'registeredDevices')+'</strong></div>'+
      '<div class="kpi"><span class="label">Revendas com push</span><strong>'+count(summary,'merchantsWithDevices')+'</strong></div>'+
      '<div class="kpi"><span class="label">Testes enviados</span><strong>'+count(summary,'tests7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Aceites do provedor</span><strong>'+count(summary,'providerAccepted7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Falhas</span><strong>'+count(summary,'providerFailed7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Avisos vistos, segundo usuários</span><strong>'+count(summary,'reportedSeen7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Avisos não vistos, segundo usuários</span><strong>'+count(summary,'reportedNotSeen7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Chrome sinalizou possível spam</span><strong>'+count(summary,'reportedWarning7d')+'</strong></div>'+
      '<div class="kpi"><span class="label">Aceitos, sem confirmação</span><strong>'+count(summary,'acceptedUnconfirmed7d')+'</strong></div>'+
    '</div>'+
    '<div class="notice"><strong>Envios automáticos: '+
       (gate.senderEnabled===true||gate.cronEnabled===true?'revisar a configuração':'desativados')+
       '</strong><p>Remetente: '+(gate.senderEnabled===true?'ligado':'desligado')+
       ' · Agendador: '+(gate.cronEnabled===true?'ligado':'desligado')+
       '. Relatos manuais não provam que todos os futuros alertas serão entregues.</p>'+
       '<small>Esta tela é somente de leitura e não habilita notificações de pedidos.</small></div>'+
    '<div class="card flat"><h3>Revendas com inscrições ou testes recentes</h3>'+
    (rows?'<div style="overflow-x:auto"><table class="data-table"><thead><tr>'+
      '<th>Revenda</th><th>Aparelhos</th><th>Testes</th><th>Aceitos</th>'+
      '<th>Relatados vistos</th><th>Não vistos</th><th>Aviso de spam</th></tr></thead><tbody>'+rows+'</tbody></table></div>':
      '<p>Nenhuma revenda com inscrição ativa ou testes nos últimos sete dias.</p>')+
    '<small>Exibindo até 30 revendas, ordenadas por volume de testes. Dados de usuários e chaves não são apresentados.</small></div></section>';
}
function adminSystemHealthView(){
  const h=adminRuntime.health;
  if(adminRuntime.healthPending&&!h)return '<section class="section"><div class="empty card">Executando diagnóstico do control plane…</div></section>';
  if(!h)return '<section class="section"><div class="section-head"><div><span class="section-kicker">SAÚDE DO SISTEMA</span><h2>Diagnóstico operacional</h2><p>Portais, banco, Edge Function e filas críticas em uma única verificação.</p></div><button class="secondary small" onclick="adminLoadSystemHealth({force:true})">Executar diagnóstico</button></div></section>';
  const status=String(h.status||'critical');
  const cls=status==='healthy'?'online':status==='degraded'?'risk':'offline';
  const portals=h.portals?.probes||[];
  const publicationSection=adminPublicationHealthView(h.publication);
  const providerName=adminBillingProviderName(h.paymentProvider?.provider);
  const credentialLabel=adminBillingProviderCredentialLabel(h.paymentProvider?.provider);
  const e2e=adminBillingE2EState();
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">SAÚDE DO SISTEMA</span><h2>Control plane ${status==='healthy'?'saudável':status==='degraded'?'degradado':'crítico'}</h2><p>Última checagem: ${esc(formatDateTime(h.checkedAt))} • ${Number(h.latencyMs||0)} ms</p></div><div class="order-actions"><span class="status-pill ${cls}">${esc(status.toUpperCase())}</span><button class="secondary small" onclick="adminLoadSystemHealth({force:true})">Atualizar</button></div></div>
    ${h.error?`<div class="notice danger">${esc(h.error)}</div>`:''}
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Edge admin-ops</span><strong>${h.edge?.ok?'OK':'FALHA'}</strong></div>
      <div class="kpi"><span class="label">Banco</span><strong>${h.database?.ok?'OK':'FALHA'}</strong><small>${esc(h.database?.operationMode||'—')}</small></div>
      <div class="kpi"><span class="label">Portais</span><strong>${h.portals?.ok?'3/3':'ATENÇÃO'}</strong><small>${esc(h.portals?.sourceSha?.slice(0,8)||'SHA divergente')}</small></div>
      <div class="kpi"><span class="label">${esc(providerName)}</span><strong>${h.paymentProvider?.ok?'API OK':String(h.paymentProvider?.status||'PENDENTE').toUpperCase()}</strong><small>${h.paymentProvider?.credentialValid===true?esc(credentialLabel)+' válido':h.paymentProvider?.credentialValid===false?esc(credentialLabel)+' rejeitado':'sem prova de API'}</small></div>
      <div class="kpi"><span class="label">PSP transacional</span><strong>${e2e.validated?'VALIDADO':'PENDENTE'}</strong><small>${e2e.validated?'transação verificada e conciliada':'aguarda primeira transação verificada'}</small></div>
      <div class="kpi"><span class="label">Suporte aberto</span><strong>${Number(h.queues?.openSupport||0)}</strong></div>
      <div class="kpi"><span class="label">Reward failures</span><strong>${Number(h.queues?.rewardFailures||0)}</strong></div>
      <div class="kpi"><span class="label">Accounting failures</span><strong>${Number(h.queues?.accountingFailures||0)}</strong></div>
      <div class="kpi"><span class="label">Heartbeat vencido</span><strong>${Number(h.queues?.staleMerchantHeartbeat||0)}</strong></div>
      <div class="kpi"><span class="label">Preço vencido</span><strong>${Number(h.queues?.staleMerchantPrice||0)}</strong></div>
    </div>
    ${h.paymentProvider?.ok===false?`<div class="notice" style="margin-bottom:12px"><strong>Cobrança automática degradada.</strong><br>A falha do PSP aparece no diagnóstico, mas o TAMÃO não bloqueia vendas automaticamente: o Financeiro mantém a conferência manual como contingência. Motivo: ${esc(h.paymentProvider?.reason||h.paymentProvider?.status||'indisponível')}.</div>`:''}
    <div class="admin-health-portals">${portals.map(p=>`<div class="card flat"><div class="order-head"><strong>${esc(String(p.role||'').toUpperCase())}</strong><span class="status-pill ${p.ok?'online':'offline'}">${p.ok?'OK':'FALHA'}</span></div><small>${esc(p.origin||'')}</small><div class="tiny muted">${esc(p.sourceSha?.slice(0,12)||p.error||'sem SHA')}</div></div>`).join('')}</div>    ${publicationSection}

  </section>`;
}


function adminRoleLabel(role){
  return ({
    superadmin:'Superadmin',
    operations:'Operações',
    finance:'Financeiro',
    support:'Suporte',
    compliance:'Compliance',
    readonly:'Somente leitura'
  })[String(role||'')]||String(role||'—');
}
function adminRoleOptions(selected){
  return ['superadmin','operations','finance','support','compliance','readonly']
    .map(role=>`<option value="${role}" ${role===selected?'selected':''}>${esc(adminRoleLabel(role))}</option>`)
    .join('');
}
function adminCurrentRole(){
  return String(adminRuntime.data?.currentAdmin?.admin_role||'superadmin');
}
function adminIncidentSeverityLabel(value){
  return ({critical:'CRÍTICO',high:'ALTO',medium:'MÉDIO',low:'BAIXO'})[String(value||'')]||String(value||'—').toUpperCase();
}
function adminIncidentStatusLabel(value){
  return ({
    open:'ABERTO',
    investigating:'INVESTIGANDO',
    monitoring:'MONITORANDO',
    resolved:'RESOLVIDO'
  })[String(value||'')]||String(value||'—').toUpperCase();
}
const ADMIN_INCIDENT_TEMPLATES=Object.freeze({
  orders:{title:'Falha no andamento de pedidos',description:'Incidente operacional relacionado ao andamento de pedidos. Verificar o alcance e registrar evidências no acompanhamento.'},
  checkout:{title:'Erro na consulta ou finalização do checkout',description:'Analisar o comportamento relatado do checkout sem presumir falha de pagamento ou perda financeira.'},
  notifications:{title:'Problema de notificações',description:'Investigar a entrega de alertas e identificar quais eventos foram afetados.'},
  admin:{title:'Instabilidade no painel administrativo',description:'Verificar o comportamento do painel e registrar o resultado do diagnóstico.'},
  integration:{title:'Falha de integração externa',description:'Investigar integração externa sem presumir falha do provedor ou da conciliação.'}
});
function adminIncidentTemplateChanged(){
  const choice=String(document.getElementById('admin-incident-template')?.value||'');
  const custom=document.getElementById('admin-incident-custom');
  if(custom)custom.hidden=choice!=='custom';
}
async function adminCreateIncident(){
  const choice=String(document.getElementById('admin-incident-template')?.value||'');
  const preset=Object.prototype.hasOwnProperty.call(ADMIN_INCIDENT_TEMPLATES,choice)
    ?ADMIN_INCIDENT_TEMPLATES[choice]:null;
  if(!preset&&choice!=='custom')return toast('Marque o tipo de incidente real');
  const title=preset?preset.title:String(document.getElementById('admin-incident-title')?.value||'').trim();
  const severity=String(document.getElementById('admin-incident-severity')?.value||'');
  const detail=String(document.getElementById('admin-incident-description')?.value||'').trim();
  const description=preset?preset.description+(detail?' Detalhes informados: '+detail:''):detail;
  const entityType=String(document.getElementById('admin-incident-entity-type')?.value||'');
  const entityId=String(document.getElementById('admin-incident-entity-id')?.value||'').trim();
  if(title.length<3||title.length>160)return toast('Informe um título válido para o incidente');
  if(!['critical','high','medium','low'].includes(severity))return toast('Selecione a severidade');
  if(detail.length>3600)return toast('Os detalhes excedem o limite de tamanho');
  if(!['','order','merchant','system','payment','campaign'].includes(entityType))
    return toast('Tipo de vínculo inválido');
  try{
    await adminPerform('incident-action',{
      incidentAction:'create',title,severity,description,
      source:'admin-panel',entityType:entityType||null,entityId:entityId||null
    });
    toast('Incidente criado');
  }catch(e){toast(String(e?.message||e))}
}
async function adminIncidentAction(incidentId,incidentAction){
  const payload={incidentId,incidentAction};
  if(incidentAction==='resolve'){
    const key=String(document.getElementById('incident-resolution-'+incidentId)?.value||'');
    const reasons={
      restored:'Falha corrigida e funcionamento restabelecido após conferência.',
      mitigated:'Medida de mitigação aplicada e impacto encerrado após conferência.',
      not_reproducible:'Incidente verificado e não reproduzido; encerramento justificado.'
    };
    const extra=String(document.getElementById('incident-resolution-extra-'+incidentId)?.value||'').trim();
    if(!Object.prototype.hasOwnProperty.call(reasons,key))return toast('Selecione a resolução realmente realizada');
    if(document.getElementById('incident-resolution-confirm-'+incidentId)?.checked!==true)
      return toast('Marque que a resolução foi realmente verificada');
    if(extra.length>240)return toast('Detalhes excedem 240 caracteres');
    payload.resolutionNote=reasons[key]+(extra?' Detalhes: '+extra:'');
  }
  if(incidentAction==='set-status'){
    const status=String(document.getElementById('incident-status-'+incidentId)?.value||'');
    if(!['investigating','monitoring'].includes(status))return toast('Selecione o novo status');
    payload.incidentStatus=status;
  }
  if(incidentAction==='assign'){
    const select=document.getElementById('incident-assignee-'+incidentId);
    payload.assignedAdminId=select?.value||null;
  }
  try{
    await adminPerform('incident-action',payload);
    toast('Incidente atualizado');
  }catch(e){toast(String(e?.message||e))}
}
function adminIncidentCard(item,admins){
  const activeAdmins=(admins||[]).filter(x=>x.active);
  const severityClass=item.severity==='critical'?'offline':item.severity==='high'?'risk':'online';
  const resolved=item.status==='resolved';
  const readOnly=adminCurrentRole()==='readonly';
  const assignee=activeAdmins.find(x=>x.user_id===item.assigned_admin_id);
  return `<article class="card admin-incident-card">
    <div class="order-head">
      <div><span class="status-pill ${severityClass}">${esc(adminIncidentSeverityLabel(item.severity))}</span><h3 style="margin:8px 0 2px">${esc(item.title)}</h3><small class="muted">${esc(item.source||'admin')} • ${esc(formatDateTime(item.updated_at))}</small></div>
      <span class="status-pill ${resolved?'online':'risk'}">${esc(adminIncidentStatusLabel(item.status))}</span>
    </div>
    ${item.description?`<p class="muted">${esc(item.description)}</p>`:''}
    ${item.entity_type?`<div class="tiny muted">Entidade: ${esc(item.entity_type)} • ${esc(item.entity_id||'—')}</div>`:''}
    ${readOnly
      ? `<div class="tiny muted" style="margin-top:10px">Responsável: ${esc(assignee?adminRoleLabel(assignee.admin_role)+' • '+assignee.user_id.slice(0,8):'não atribuído')}</div>`
      : `<div class="input-wrap" style="margin-top:10px">
          <label for="incident-assignee-${esc(item.id)}">Responsável</label>
          <select id="incident-assignee-${esc(item.id)}" class="input">
            <option value="">Sem responsável</option>
            ${activeAdmins.map(a=>`<option value="${esc(a.user_id)}" ${item.assigned_admin_id===a.user_id?'selected':''}>${esc(adminRoleLabel(a.admin_role))} • ${esc(a.user_id.slice(0,8))}</option>`).join('')}
          </select>
        </div>
        ${!resolved?`<div class="input-wrap" style="margin-top:10px">
          <label for="incident-status-${esc(item.id)}">Novo status (marque antes de alterar)</label>
          <select id="incident-status-${esc(item.id)}" class="input">
            <option value="">Escolha o status</option>
            <option value="investigating">Investigando</option>
            <option value="monitoring">Monitorando</option>
          </select>
        </div>
        <details style="margin-top:10px"><summary>Registrar resolução</summary>
          <div class="input-wrap"><label for="incident-resolution-${esc(item.id)}">Providência confirmada</label>
            <select id="incident-resolution-${esc(item.id)}" class="input">
              <option value="">Escolha o que foi realmente feito</option>
              <option value="restored">Falha corrigida e serviço restabelecido</option>
              <option value="mitigated">Mitigação realizada e impacto encerrado</option>
              <option value="not_reproducible">Verificado, não reproduzido</option>
            </select></div>
          <details><summary>Detalhes adicionais (opcional)</summary>
            <textarea id="incident-resolution-extra-${esc(item.id)}" class="input" rows="2" maxlength="240"></textarea>
          </details>
          <label class="check-row"><input id="incident-resolution-confirm-${esc(item.id)}" type="checkbox"><span>Confirmei que a providência foi realmente realizada.</span></label>
        </details>` :''}
        <div class="order-actions" style="margin-top:10px">
          <button class="secondary small" onclick="adminIncidentAction('${esc(item.id)}','assign')">Atribuir</button>
          ${!item.acknowledged_at?`<button class="secondary small" onclick="adminIncidentAction('${esc(item.id)}','acknowledge')">Reconhecer</button>`:''}
          ${!resolved?`<button class="secondary small" onclick="adminIncidentAction('${esc(item.id)}','set-status')">Alterar status</button><button class="primary small" onclick="adminIncidentAction('${esc(item.id)}','resolve')">Resolver</button>`:`<button class="secondary small" onclick="adminIncidentAction('${esc(item.id)}','reopen')">Reabrir</button>`}
        </div>`}
    ${item.resolution_note?`<div class="notice success" style="margin-top:10px"><strong>Resolução</strong><br>${esc(item.resolution_note)}</div>`:''}
  </article>`;
}
function adminIncidentDuration(ms){
  if(!Number.isFinite(ms)||ms<0)return '—';
  const minutes=Math.round(ms/60000);
  if(minutes<60)return minutes+' min';
  const hours=minutes/60;
  if(hours<48)return hours.toLocaleString('pt-BR',{maximumFractionDigits:1})+' h';
  return (hours/24).toLocaleString('pt-BR',{maximumFractionDigits:1})+' d';
}
function adminIncidentMedian(values){
  const clean=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!clean.length)return null;
  const mid=Math.floor(clean.length/2);
  return clean.length%2?clean[mid]:(clean[mid-1]+clean[mid])/2;
}
function adminIncidentCenter(d){
  const incidents=d.incidents||[];
  const open=incidents.filter(x=>x.status!=='resolved');
  const resolved=incidents.filter(x=>x.status==='resolved');
  const criticalOpen=open.filter(x=>x.severity==='critical').length;
  const highOpen=open.filter(x=>x.severity==='high').length;
  const mtta=adminIncidentMedian(incidents.map(x=>x.acknowledged_at?Date.parse(x.acknowledged_at)-Date.parse(x.created_at):NaN));
  const mttr=adminIncidentMedian(resolved.map(x=>x.resolved_at?Date.parse(x.resolved_at)-Date.parse(x.created_at):NaN));
  const readOnly=adminCurrentRole()==='readonly';
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">INCIDENTES</span><h2>Central de Incidentes</h2><p>Eventos críticos ganham responsável, severidade, status, MTTA/MTTR e resolução auditável.</p></div><span class="status-pill ${open.length?'risk':'online'}">${open.length} aberto(s)</span></div>
    <div class="merchant-kpis" style="margin-bottom:12px">
      <div class="kpi"><span class="label">Críticos abertos</span><strong>${criticalOpen}</strong></div>
      <div class="kpi"><span class="label">Altos abertos</span><strong>${highOpen}</strong></div>
      <div class="kpi"><span class="label">MTTA mediano</span><strong>${adminIncidentDuration(mtta)}</strong><small>criação → reconhecimento</small></div>
      <div class="kpi"><span class="label">MTTR mediano</span><strong>${adminIncidentDuration(mttr)}</strong><small>criação → resolução</small></div>
    </div>
    ${readOnly
      ? '<div class="notice">Perfil Somente leitura: incidentes podem ser consultados, mas não alterados.</div>'
      : `<div class="card flat form-stack">
          <h3>Novo incidente</h3>
          <div class="input-wrap"><label for="admin-incident-template">Tipo de ocorrência (marque uma opção)</label><select id="admin-incident-template" class="input" onchange="adminIncidentTemplateChanged()"><option value="">Selecione o que realmente foi relatado ou detectado</option><option value="orders">Pedidos</option><option value="checkout">Checkout</option><option value="notifications">Notificações</option><option value="admin">Painel administrativo</option><option value="integration">Integração externa</option><option value="custom">Outra ocorrência (preencher título)</option></select></div>
          <div id="admin-incident-custom" hidden><div class="input-wrap"><label for="admin-incident-title">Título personalizado</label><input id="admin-incident-title" class="input" maxlength="160" placeholder="Descreva a ocorrência real"></div></div>
          <div class="input-wrap"><label for="admin-incident-severity">Severidade observada</label><select id="admin-incident-severity" class="input"><option value="">Selecione</option><option value="critical">Crítico</option><option value="high">Alto</option><option value="medium">Médio</option><option value="low">Baixo</option></select></div>
          <details><summary>Contexto específico (opcional)</summary><div class="input-wrap"><label for="admin-incident-description">Detalhes da ocorrência</label><textarea id="admin-incident-description" class="input" maxlength="3600" rows="3" placeholder="Inclua somente fatos observados ou relatados"></textarea></div></details>
          <details><summary>Vincular um registro (opcional)</summary><div class="grid-2">
            <div class="input-wrap"><label for="admin-incident-entity-type">Tipo relacionado</label><select id="admin-incident-entity-type" class="input"><option value="">Sem vínculo</option><option value="order">Pedido</option><option value="merchant">Revenda</option><option value="system">Sistema</option><option value="payment">Pagamento</option><option value="campaign">Campanha</option></select></div>
            <div class="input-wrap"><label for="admin-incident-entity-id">Identificador real</label><input id="admin-incident-entity-id" class="input" maxlength="160" placeholder="Somente se houver registro confirmado"></div>
          </div></details>
          <button class="primary" onclick="adminCreateIncident()">Criar incidente</button>
        </div>`}
    <div class="admin-incident-grid" style="margin-top:12px">
      ${open.length?open.map(x=>adminIncidentCard(x,d.platformAdmins||[])).join(''):'<div class="notice success"><strong>Nenhum incidente aberto.</strong></div>'}
    </div>
    ${resolved.length?`<details class="card flat" style="margin-top:12px"><summary><strong>Resolvidos (${resolved.length})</strong></summary><div class="admin-incident-grid" style="margin-top:10px">${resolved.slice(0,30).map(x=>adminIncidentCard(x,d.platformAdmins||[])).join('')}</div></details>`:''}
  </section>`;
}
function adminAuditChoiceChanged(field){
  if(!['action','target'].includes(field))return;
  const selected=String(document.getElementById('admin-audit-'+field+'-choice')?.value||'');
  const custom=document.getElementById('admin-audit-'+field+'-custom');
  if(custom)custom.hidden=selected!=='custom';
}
function adminAuditFilterValue(field){
  const choice=document.getElementById('admin-audit-'+field+'-choice');
  const typed=String(document.getElementById('admin-audit-'+field)?.value||'').trim();
  if(!choice)return typed;
  return choice.value==='custom'?typed:choice.value;
}
function adminAuditDatePreset(key){
  if(!['all','today','7d','30d','custom'].includes(key))return;
  const start=document.getElementById('admin-audit-from');
  const end=document.getElementById('admin-audit-to');
  if(!start||!end)return;
  if(key==='custom')return;
  if(key==='all'){start.value='';end.value='';return;}
  const now=new Date(),begin=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  begin.setDate(begin.getDate()-(key==='7d'?6:key==='30d'?29:0));
  const stamp=(date,hour,minute)=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')+'T'+hour+':'+minute;
  start.value=stamp(begin,'00','00');
  end.value=stamp(now,'23','59');
}
function adminAuditFilterOptions(rows,field){
  const safe=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    const value=String(row?.[field]||'');
    if(value.length>0&&value.length<=120&&!/[<>]/.test(value))safe.add(value);
    if(safe.size>=25)break;
  }
  return [...safe].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(value=>'<option value="'+esc(value)+'">'+esc(value)+'</option>').join('');
}
async function adminAuditSearch(){
  if(adminRuntime.auditPending||!adminReady()||!adminRoleCanSection('audit'))return;
  const session=adminRuntime.session,role=adminCurrentRole(),ticket={};
  const query=document.getElementById('admin-audit-query')?.value.trim()||'';
  const auditAction=adminAuditFilterValue('action');
  const targetType=adminAuditFilterValue('target');
  const from=document.getElementById('admin-audit-from')?.value||'';
  const to=document.getElementById('admin-audit-to')?.value||'';
  adminRuntime.auditRequest=ticket;
  adminRuntime.auditPending=true;
  render();
  const current=()=>adminRuntime.auditRequest===ticket&&
    adminSensitiveReadCurrent(session,role)&&adminRoleCanSection('audit');
  try{
    const result=await adminInvoke({action:'audit-search',query,auditAction:auditAction||null,targetType:targetType||null,from:from||null,to:to||null,limit:200});
    if(current())adminRuntime.auditResults=Array.isArray(result?.results)?result.results:[];
  }catch(e){
    if(current())adminRuntime.error=String(e?.message||e);
  }finally{
    if(adminRuntime.auditRequest===ticket){
      adminRuntime.auditPending=false;
      if(current())render();
    }
  }
}
function adminAuditView(d){
  const rows=adminRuntime.auditResults??d.recentAudit??[];
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">AUDITORIA</span><h2>Investigação administrativa</h2><p>Pesquise ações por texto, ação, tipo de alvo e período.</p></div><span class="status-pill online">${rows.length} registro(s)</span></div>
    <div class="card flat">
      <div class="grid-2">
        <div class="input-wrap"><label for="admin-audit-query">Busca livre</label><input id="admin-audit-query" class="input" placeholder="ator, alvo, metadata…"></div>
        <div class="input-wrap"><label for="admin-audit-action-choice">Ação registrada</label><select id="admin-audit-action-choice" class="input" onchange="adminAuditChoiceChanged('action')"><option value="">Todas as ações</option>${adminAuditFilterOptions(rows,'action')}<option value="custom">Outra ação / código exato</option></select><div id="admin-audit-action-custom" hidden><label for="admin-audit-action">Código exato (se necessário)</label><input id="admin-audit-action" class="input" maxlength="120" placeholder="Somente para ações fora da lista"></div></div>
        <div class="input-wrap"><label for="admin-audit-target-choice">Tipo de alvo</label><select id="admin-audit-target-choice" class="input" onchange="adminAuditChoiceChanged('target')"><option value="">Todos os tipos</option>${adminAuditFilterOptions(rows,'target_type')}<option value="custom">Outro tipo (informar)</option></select><div id="admin-audit-target-custom" hidden><label for="admin-audit-target">Tipo exato</label><input id="admin-audit-target" class="input" maxlength="120"></div></div>
        <div class="input-wrap"><label for="admin-audit-period">Período rápido</label><select id="admin-audit-period" class="input" onchange="adminAuditDatePreset(this.value)"><option value="all">Todo o período disponível</option><option value="today">Hoje</option><option value="7d">Últimos 7 dias</option><option value="30d">Últimos 30 dias</option><option value="custom">Datas personalizadas</option></select></div>
        <div class="input-wrap"><label for="admin-audit-from">A partir de</label><input id="admin-audit-from" class="input" type="datetime-local"></div>
        <div class="input-wrap"><label for="admin-audit-to">Até</label><input id="admin-audit-to" class="input" type="datetime-local"></div>
      </div>
      <button class="secondary" onclick="adminAuditSearch()" ${adminRuntime.auditPending?'disabled aria-busy="true"':''}>${adminRuntime.auditPending?'Pesquisando…':'Pesquisar auditoria'}</button>
    </div>
    <div class="list" style="margin-top:12px">
      ${rows.length?rows.map(x=>`<details class="card flat admin-audit-row"><summary><span><strong>${esc(x.action)}</strong><small>${esc(x.target_type)} • ${esc(x.target_id||'—')} • ator ${esc(String(x.actor_user_id||'').slice(0,8))}</small></span><small>${esc(formatDateTime(x.created_at))}</small></summary><pre class="tiny admin-audit-metadata">${esc(JSON.stringify(x.metadata||{},null,2))}</pre></details>`).join(''):'<div class="empty card">Nenhuma ação encontrada.</div>'}
    </div>
  </section>`;
}


/* V1.208 — one fresh, scoped, read-only diagnostic request per consultation. */
async function adminLoadOperationalAlerts({force=false}={}){
  if(!adminReady()||!adminRoleCanSection('alerts'))return;
  const state=adminRuntime.operationalAlerts;
  const user=String(adminRuntime.session?.user?.id||'');
  const role=String(adminCurrentRole());
  if(!user||state.loading)return;
  const age=Date.now()-Date.parse(String(state.checkedAt||''));
  if(!force&&state.data&&state.loadedFor===user&&state.role===role
    &&Number.isFinite(age)&&age>=0&&age<60000)return;
  state.loading=true;state.error=null;render();
  try{
    const result=await adminInvoke({action:'operational-alerts'});
    if(!adminReady()||!adminRoleCanSection('alerts')||
      String(adminRuntime.session?.user?.id||'')!==user||
      String(adminCurrentRole())!==role||adminRuntime.operationalAlerts!==state)return;
    const ts=Date.parse(String(result?.checkedAt||''));
    if(result?.source!=='operational_alerts_v1_208'||result?.readOnly!==true
      ||!result.groups||!Number.isFinite(ts)||Math.abs(Date.now()-ts)>120000)
      throw new Error('O servidor não confirmou uma consulta atual de alertas.');
    state.data=result;state.checkedAt=result.checkedAt;state.loadedFor=user;state.role=role;
  }catch(error){
    if(adminReady()&&adminRuntime.operationalAlerts===state&&
       String(adminRuntime.session?.user?.id||'')===user){
      state.error=String(error?.message||error||'Falha ao consultar alertas.');
      state.data=null;state.checkedAt=null;state.loadedFor=null;state.role=null;
    }
  }finally{
    if(adminRuntime.operationalAlerts===state){state.loading=false;render();}
  }
}
function adminOperationalAlertModel(groups){
  const alerts=[],unavailable=[];
  if(!groups||typeof groups!=='object')return {alerts,unavailable:['Fontes administrativas']};
  const clean=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  const add=(id,severity,title,detail,target)=>{
    alerts.push({id,severity,title,detail,target});
  };
  const inc=groups.incidents;
  if(inc?.valid===true&&clean(inc.open)!==null&&clean(inc.critical)!==null&&
      clean(inc.high)!==null&&inc.critical+inc.high<=inc.open){
    if(inc.open>0)add('incidents',inc.critical>0?'critical':inc.high>0?'high':'medium',
      inc.open+' incidente(s) não resolvido(s)',
      inc.critical+' crítico(s) • '+inc.high+' alto(s) — conferir responsáveis e andamento.','incidents');
  }else unavailable.push('Incidentes');
  const sup=groups.support;
  if(sup?.available===true){
    if(sup.valid===true&&clean(sup.open)!==null){
      if(sup.open>0){
        const cases=clean(sup.cases),reports=clean(sup.reports);
        const detail=cases!==null&&reports!==null&&cases+reports===sup.open
          ?cases+' chamado(s) de pedido • '+reports+' relato(s) do site. Conferir a fila de pedidos.'
          :'Chamados abertos ou em análise. Conferir a fila de pedidos.';
        add('support','medium',sup.open+' atendimento(s) pendente(s)',detail,'orders');
      }
    }else unavailable.push('Atendimentos');
  }
  const fin=groups.finance;
  if(fin?.available===true){
    if(fin.valid===true&&clean(fin.rewardFailures)!==null&&clean(fin.accountingFailures)!==null){
      if(fin.rewardFailures+fin.accountingFailures>0)add('finance','high',
        (fin.rewardFailures+fin.accountingFailures)+' falha(s) de processamento financeiro',
        fin.rewardFailures+' recompensa(s) • '+fin.accountingFailures+' contabilização(ões) pendente(s).','finance');
    }else unavailable.push('Processamento financeiro');
  }
  // V1.222: one publication item replaces the legacy portal badge whenever
  // a complete scoped diagnostic is available. Never create duplicate alerts.
  const pub=groups.publication;
  const statuses=['healthy','attention','unverified','checking'];
  const publicationValid=pub?.available===true&&pub.valid===true&&
    statuses.includes(pub.status)&&Array.isArray(pub.guidance)&&
    pub.guidance.length<=8&&pub.recovery&&
    typeof pub.recovery.verified==='boolean'&&
    typeof pub.recovery.historicalRestorationProven==='boolean';
  if(publicationValid){
    const complete=pub.status==='healthy'&&pub.recovery.verified===true&&
      pub.guidance.length===0;
    if(!complete){
      const first=pub.guidance[0];
      const severity=pub.status==='attention'?'high':'medium';
      const title=pub.status==='attention'?'Publicação requer verificação':
        pub.status==='checking'?'Publicação em verificação':
        'Comprovação da publicação incompleta';
      add('portals',severity,title,
        'GitHub, Cloudflare e Supabase: '+String(first?.problem||'situação não comprovada')+
        '. Isso não comprova indisponibilidade dos sites.','system');
      alerts[alerts.length-1].publication={
        status:pub.status,
        guidance:pub.guidance.filter(g=>g&&typeof g.problem==='string'&&
          typeof g.impact==='string'&&typeof g.action==='string'&&
          typeof g.recoveryCriteria==='string').slice(0,5),
        recurrence:pub.recurrence||null,
        history:groups.publicationHistory?.valid===true?groups.publicationHistory:null,
        recovery:pub.recovery
      };
    }
  }else{
    if(pub?.available===true)unavailable.push('Saúde da publicação');
    const portal=groups.portals;
    if(portal?.available===true){
      if(portal.valid===true&&typeof portal.verified==='boolean'){
        if(!portal.verified)add('portals','high','Verificação dos portais oficiais não aprovada',
          'Confira origem, versão e controles dos três domínios; isso não prova indisponibilidade total.','system');
      }else unavailable.push('Portais oficiais');
    }
  }
  const cap=groups.capture;
  if(cap?.available===true){
    const states=['healthy','awaiting_first','in_grace','missing_capture','run_failed','job_missing','job_disabled','job_changed','watchdog_missing','watchdog_disabled','watchdog_changed','watchdog_late'];
    if(cap.valid!==true||!states.includes(cap.health?.status))unavailable.push('Capturas comerciais');
    else if(!['healthy','awaiting_first','in_grace'].includes(cap.health.status)){
      const label=({
        run_failed:'Falha de captura confirmada',missing_capture:'Captura diária não confirmada',
        job_missing:'Agendamento de captura ausente',job_disabled:'Captura automática desativada',
        job_changed:'Configuração de captura alterada',watchdog_missing:'Monitor de capturas ausente',
        watchdog_disabled:'Monitor de capturas desativado',watchdog_changed:'Configuração do monitor alterada',
        watchdog_late:'Monitor de capturas atrasado'
      })[cap.health.status]||'Verificação das capturas necessária';
      add('capture','high',label,'Acompanhe a prova do agendador e do histórico de cidades.','prospects');
    }
  }
  if(groups.publicationHistory?.available===true&&
    groups.publicationHistory.valid!==true){
    unavailable.push('Histórico de atestação dos portais');
  }
  if(groups.publicationTrends?.available===true&&
    groups.publicationTrends.valid!==true)unavailable.push('Tendências da atestação');
  const cronMonitor=groups.publicationMonitor;
  const cronStates=['healthy','job_missing','job_disabled','job_changed','awaiting_first',
    'missed_run','interrupted','run_failed','run_stalled','run_processing',
    'missing_observation','evidence_unverified','unverified'];
  if(cronMonitor?.available===true){
    const checked=Date.parse(String(cronMonitor.checkedAt||''));
    const validTime=value=>value===null||
      typeof value==='string'&&Number.isFinite(Date.parse(value));
    const valid=cronMonitor.valid===true&&cronMonitor.noOutageClaim===true&&
      cronStates.includes(cronMonitor.status)&&
      ['none','info','warning','high'].includes(cronMonitor.severity)&&
      Number.isFinite(checked)&&
      validTime(cronMonitor.expectedSlotAt)&&cronMonitor.expectedSlotAt!==null&&
      validTime(cronMonitor.graceUntil)&&cronMonitor.graceUntil!==null&&
      validTime(cronMonitor.nextDueAt)&&cronMonitor.nextDueAt!==null&&
      validTime(cronMonitor.lastRunAt)&&validTime(cronMonitor.lastSuccessAt)&&
      Number.isSafeInteger(cronMonitor.missingSlots)&&
      cronMonitor.missingSlots>=0&&cronMonitor.missingSlots<=168&&
      ['cause','impact','action','recoveryCriteria'].every(key=>
        typeof cronMonitor[key]==='string'&&
        cronMonitor[key].length>=20&&cronMonitor[key].length<=550);
    if(!valid)unavailable.push('Diagnóstico do agendador OIDC');
    else if(!['healthy','run_processing'].includes(cronMonitor.status)){
      const critical=cronMonitor.severity==='high';
      const title=critical?'Monitor de atestação OIDC requer correção':
        cronMonitor.status==='awaiting_first'?'Primeira execução automática ainda não comprovada':
        'Monitor de atestação OIDC requer acompanhamento';
      add('portal-monitor',critical?'high':'medium',title,
        String(cronMonitor.cause)+' Isso não prova indisponibilidade dos portais.','system');
      alerts[alerts.length-1].monitor=cronMonitor;
    }
  }

  const weight={critical:0,high:1,medium:2};
  alerts.sort((a,b)=>weight[a.severity]-weight[b.severity]);
  return {alerts,unavailable};
}
function adminOperationalAlertsCurrent(){
  if(!adminReady()||!adminRoleCanSection('alerts'))return null;
  const x=adminRuntime.operationalAlerts;
  if(!x?.data||x.loadedFor!==String(adminRuntime.session?.user?.id||'')||
    x.role!==String(adminCurrentRole()))return null;
  const age=Date.now()-Date.parse(String(x.checkedAt||''));
  if(!Number.isFinite(age)||age<0||age>5*60*1000)return null;
  return {model:adminOperationalAlertModel(x.data.groups),checkedAt:x.checkedAt,
    lifecycle:adminOperationalAlertLifecycle(x.data.lifecycle),
    rawFollowups:x.data.followups||null,
    rawPublicationHistory:x.data.groups?.publicationHistory||null,
    rawPublicationTrends:x.data.groups?.publicationTrends||null,
    rawPublicationMonitor:x.data.groups?.publicationMonitor||null};
}
/* V1.209: lifecycle provenance never overrules the live alert consultation. */
function adminOperationalAlertLifecycle(value){
  if(value?.available!==true||!value.monitor)return null;
  const allowedStatus=['current','stale','awaiting_first','job_missing','job_disabled','job_changed','unverified'];
  if(!allowedStatus.includes(value.monitor.status)||!Array.isArray(value.states)||
    !Array.isArray(value.events)||value.states.length>4||value.events.length>12)return null;
  const sources=['incidents','support','finance','capture'];
  const states=['active','clear','unknown'];
  const timestamp=x=>x===null||x===undefined||
    typeof x==='string'&&Number.isFinite(Date.parse(x));
  if(!timestamp(value.monitor.checkedAt)||!timestamp(value.monitor.asOf))return null;
  const unique=new Set();
  const cleanStates=[];
  for(const row of value.states){
    if(!sources.includes(row?.source)||unique.has(row.source)||!states.includes(row.status)||
      !timestamp(row.checkedAt)||!timestamp(row.openSince)||
      !timestamp(row.lastClearedAt)||!timestamp(row.lastPositiveAt)||
      !Number.isSafeInteger(row.consecutiveChecks)||row.consecutiveChecks<0||
      !Number.isSafeInteger(row.episodes)||row.episodes<0||
      row.count!==null&&(!Number.isSafeInteger(row.count)||row.count<0))return null;
    unique.add(row.source);cleanStates.push(row);
  }
  const cleanEvents=[];
  for(const event of value.events){
    if(!sources.includes(event?.source)||!states.includes(event.status)||
      event.previous!==null&&!states.includes(event.previous)||!timestamp(event.at)||
      event.count!==null&&(!Number.isSafeInteger(event.count)||event.count<0))return null;
    cleanEvents.push(event);
  }
  return {monitor:value.monitor,states:cleanStates,events:cleanEvents};
}
function adminOperationalAlertHistoryDate(value){
  const ms=Date.parse(String(value||''));
  return Number.isFinite(ms)?new Date(ms).toLocaleString('pt-BR'):'Horário não confirmado';
}
function adminOperationalAlertHistoryNote(source,lifecycle){
  if(!lifecycle||lifecycle.monitor.status!=='current')return '';
  const state=lifecycle.states.find(s=>s.source===source);
  if(!state||state.status!=='active')return '';
  const label=state.consecutiveChecks>=3?'Recorrente (3 ou mais verificações)':
    state.consecutiveChecks===2?'Persistente em duas verificações':'Primeira detecção registrada';
  return '<small class="admin-ops-alert-provenance">Histórico horário: '+esc(label)
    +' • desde '+esc(adminOperationalAlertHistoryDate(state.openSince))
    +' • '+state.consecutiveChecks+' verificação(ões) consecutiva(s)</small>';
}
function adminOperationalAlertHistoryView(value){
  const sourceLabels={incidents:'Incidentes',support:'Atendimentos',
    finance:'Processamento financeiro',capture:'Capturas comerciais'};
  if(!value)return '<div class="notice">Acompanhamento recorrente não confirmado pelo servidor. Os alertas acima são apenas da consulta atual.</div>';
  const status=value.monitor.status;
  const statusLabels={
    current:'Verificações horárias atualizadas',
    awaiting_first:'Primeira verificação horária ainda não realizada',
    stale:'Acompanhamento horário desatualizado',
    job_missing:'Agendamento de acompanhamento ausente',
    job_disabled:'Agendamento de acompanhamento desativado',
    job_changed:'Configuração do acompanhamento alterada',
    unverified:'Não foi possível verificar o relógio do acompanhamento'
  };
  const good=status==='current';
  const entries=value.events.slice(0,8).map(event=>{
    const title=event.status==='active'&&event.previous==='active'?'Agravamento observado':
      event.status==='active'?'Problema detectado':
      event.status==='unknown'?'Fonte não confirmada':
      event.previous==='active'?'Normalização confirmada':'Fonte novamente verificada';
    return '<div class="admin-ops-alert-history-row"><strong>'
      +esc(sourceLabels[event.source])+' — '+esc(title)+'</strong><small>'
      +esc(adminOperationalAlertHistoryDate(event.at))+'</small></div>';
  }).join('');
  return '<section class="admin-ops-alert-history" aria-label="Acompanhamento recorrente">'
    +'<h3>Acompanhamento dos problemas</h3>'
    +'<div class="notice '+(good?'':'danger')+'" role="status"><strong>'
    +esc(statusLabels[status])+'</strong><p>Última conferência: '
    +esc(adminOperationalAlertHistoryDate(value.monitor.checkedAt))+'. '
    +(good?'Problemas repetidos são reconhecidos após três observações horárias consecutivas.':
      'Não considerar silêncio do monitor como confirmação de normalização.')
    +'</p></div>'
    +'<p class="tiny muted">Histórico de transições apenas para fontes do banco, sem valores pessoais ou financeiros. A verificação dos portais é pontual, não histórica.</p>'
    +(entries?'<div class="admin-ops-alert-history-list">'+entries+'</div>':
      '<p class="tiny muted">Sem mudanças de estado confirmadas desde o início deste acompanhamento.</p>')
    +'</section>';
}

/* V1.210 — explainable and role-neutral triage of already-authorized live signals.
   Historical bonuses require a healthy fresh independent hourly monitor.
   This never predicts financial harm, public outages or automated human assignment. */
/* V1.211 — authorized, audited human followups. Distinct from an incident's actual status. */
function adminOperationalFollowupsSafe(value){
  if(value?.available!==true||!Array.isArray(value.items)||!Array.isArray(value.owners)||
     !Array.isArray(value.events)||value.items.length>4||value.owners.length>100||
     value.events.length>20)return null;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const sources=['incidents','support','finance','capture'];
  const statuses=['open','monitoring','closed'];
  const roles=['superadmin','operations','finance','support','compliance'];
  const allowed={
    superadmin:sources,operations:['incidents','support','capture'],
    support:['incidents','support'],finance:['incidents','finance'],
    compliance:['incidents','capture'],readonly:['incidents','capture']
  }[adminCurrentRole()]||[];
  const owners=[],items=[],events=[],seen=new Set();
  for(const o of value.owners){
    if(!uuid.test(String(o?.id||''))||!roles.includes(o?.role))return null;
    owners.push({id:o.id,role:o.role});
  }
  for(const x of value.items){
    if(!sources.includes(x?.source)||!allowed.includes(x.source)||
      seen.has(x.source)||!uuid.test(String(x.ownerId||''))||
      !statuses.includes(x.status)||!Number.isSafeInteger(x.revision)||
      x.revision<1||typeof x.note!=='string'||x.note.length>240||
      !Number.isFinite(Date.parse(String(x.dueAt||'')))||
      !Number.isFinite(Date.parse(String(x.updatedAt||'')))||
      (x.ackStatus!==undefined&&!['not_applicable','pending','overdue','acknowledged'].includes(x.ackStatus))||
      (x.acknowledgedAt!==undefined&&x.acknowledgedAt!==null&&
        !Number.isFinite(Date.parse(String(x.acknowledgedAt))))||
      (x.ackStatus==='acknowledged'&&
        !Number.isFinite(Date.parse(String(x.acknowledgedAt||''))))||
      typeof x.overdue!=='boolean'||typeof x.ownerEligible!=='boolean'||
      !['closed','owner_unavailable','severely_overdue','overdue','due_soon','on_track'].includes(x.urgency))
      return null;
    seen.add(x.source);items.push(x);
  }
  for(const e of value.events){
    if(!sources.includes(e?.source)||!allowed.includes(e.source)||
      !['created','updated','closed','reopened','overdue','acknowledged','ack_overdue'].includes(e.kind)||
      !Number.isFinite(Date.parse(String(e.at||'')))||
      !Number.isSafeInteger(e.revision)||e.revision<1)return null;
    events.push(e);
  }
  return {items,owners,events};
}
function adminOperationalFollowupCanWrite(source){
  const role=adminCurrentRole();
  return role==='superadmin'||
    (source==='finance'&&role==='finance')||
    (['incidents','support'].includes(source)&&['operations','support'].includes(role))||
    (source==='capture'&&role==='operations');
}
function adminOperationalFollowupEditView(source,followups){
  if(!['incidents','support','finance','capture'].includes(source))return '';
  if(!followups)return '<p class="tiny muted">Responsável e prazo não verificados nesta consulta.</p>';
  const item=followups.items.find(x=>x.source===source)||null;
  const allowedOwnerRoles={
    incidents:['superadmin','operations','support'],
    support:['superadmin','operations','support'],
    finance:['superadmin','finance'],
    capture:['superadmin','operations']
  }[source];
  const owners=followups.owners.filter(x=>allowedOwnerRoles.includes(x.role));
  const canWrite=adminOperationalFollowupCanWrite(source);
  const dateDisplay=t=>{
    const ms=Date.parse(String(t||''));
    return Number.isFinite(ms)?new Date(ms).toLocaleString('pt-BR'):'Prazo não definido';
  };
  const statusName={open:'Aberto',monitoring:'Em acompanhamento',closed:'Acompanhamento encerrado'};
  const ackName={acknowledged:'Ciência confirmada',overdue:'Ciência pendente há mais de 2 horas',
    pending:'Aguardando ciência do responsável',not_applicable:'Não se aplica'};
  const urgencyName={closed:'Encerrado',owner_unavailable:'Responsável sem acesso autorizado',
    severely_overdue:'Prazo vencido há 24 horas ou mais',
    overdue:'Prazo vencido',due_soon:'Vence em até 2 horas',on_track:'Dentro do prazo'};
  const row=item?'<div class="admin-alert-followup-summary"><strong>Acompanhamento: '+esc(statusName[item.status])+'</strong>'
    +' • <strong>'+esc(urgencyName[item.urgency])+'</strong>'
    +' • '+(item.overdue?'<strong class="admin-alert-overdue">Prazo vencido</strong>':'Prazo: '+esc(dateDisplay(item.dueAt)))
    +' • Revisão '+item.revision+
    ' • '+esc(ackName[item.ackStatus]||'Ciência ainda não verificada')+'</div>':
    '<p class="tiny muted">Ainda não há um acompanhamento com responsável definido.</p>';
  if(!canWrite)return '<div id="admin-followup-details-'+source+'" class="admin-alert-followup" tabindex="-1">'+row+
    (item?'<p class="tiny muted">Responsável: '+esc(item.ownerId.slice(-8))+
      ' • Justificativa: '+esc(item.note)+'</p>':'')+'</div>';
  const ownerOptions=owners.map(o=>'<option value="'+esc(o.id)+'" '+
    (o.id===item?.ownerId?'selected':'')+'>'+esc(o.role)+' • '+esc(o.id.slice(-8))+'</option>').join('');
  const due=new Date(Date.now()+24*3600000);
  const localDue=new Date(due.getTime()-due.getTimezoneOffset()*60000).toISOString().slice(0,16);
  const local=x=>{
    const t=new Date(x);
    return Number.isFinite(t.getTime())?
      new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,16):localDue;
  };
  const ownerId='admin-followup-owner-'+source,dueId='admin-followup-due-'+source,
    statusId='admin-followup-status-'+source,noteId='admin-followup-note-'+source;
  return '<details id="admin-followup-details-'+source+'" class="admin-alert-followup"><summary>Responsável e prazo'+
    (item?.overdue?' • PRAZO VENCIDO':'')+
    (item?' • revisão '+item.revision:'')+'</summary>'+row+
    '<div class="admin-alert-followup-form">'+
      '<label for="'+ownerId+'">Administrador responsável<select id="'+ownerId+'">'+
      '<option value="">Selecione um administrador</option>'+ownerOptions+'</select></label>'+
      '<label for="'+dueId+'">Prazo<input type="datetime-local" id="'+dueId+'" value="'+
        esc(item?local(item.dueAt):localDue)+'"></label>'+

      '<fieldset><legend>Marque o encaminhamento</legend>'+
      '<label class="admin-option-row"><input type="radio" name="admin-followup-reason-'+source+
        '" value="open" data-note="Acompanhamento aberto e encaminhado ao responsável designado."> Encaminhar ao responsável</label>'+
      '<label class="admin-option-row"><input type="radio" name="admin-followup-reason-'+source+
        '" value="monitoring" data-note="Situação e prazo revisados; acompanhamento mantido até nova conferência."> Manter em acompanhamento</label>'+
      '<label class="admin-option-row"><input type="radio" name="admin-followup-reason-'+source+
        '" value="closed" data-note="Acompanhamento administrativo encerrado sem presumir a resolução da origem."> Encerrar acompanhamento</label></fieldset>'+
      '<details><summary>Outro motivo ou observação (opcional)</summary>'+
        '<label for="'+noteId+'">Justificativa específica<textarea id="'+noteId+'" rows="2" maxlength="240"'+
        ' placeholder="Use apenas quando os motivos prontos não servirem."></textarea></label></details>'+
      '<button type="button" class="primary small" onclick="adminOperationalSaveFollowup('+
        "'"+source+"'"+')" '+(!owners.length?'disabled':'')+'>Salvar acompanhamento</button>'+
    '</div><small>Encerrar este acompanhamento não significa que a fonte original foi resolvida. '+
    'O histórico registra quem alterou o responsável ou o prazo.</small></details>';
}
async function adminOperationalSaveFollowup(source){
  if(!adminReady()||!adminRoleCanSection('alerts')||
    !adminOperationalFollowupCanWrite(source)||
    !['incidents','support','finance','capture'].includes(source))return;
  const current=adminOperationalAlertsCurrent();
  const followups=adminOperationalFollowupsSafe(current?.rawFollowups);
  if(!current||!followups)return toast('Atualize os alertas antes de alterar o acompanhamento.');
  const item=followups.items.find(x=>x.source===source);
  const ownerId=document.getElementById('admin-followup-owner-'+source)?.value||'';
  const chosen=adminMarkedChoice('admin-followup-reason-'+source);
  if(!item&&!chosen)return toast('Marque o encaminhamento para criar o acompanhamento.');
  const status=chosen?.value||item?.status||'';
  const dueLocal=document.getElementById('admin-followup-due-'+source)?.value||'';
  const custom=String(document.getElementById('admin-followup-note-'+source)?.value||'').trim();
  const note=custom||String(chosen?.dataset?.note||'').trim()||String(item?.note||'').trim();
  const due=new Date(dueLocal);
  const owner=followups.owners.find(x=>x.id===ownerId);
  if(!owner||!adminOperationalFollowupCanWrite(source)||!Number.isFinite(due.getTime())||
      !['open','monitoring','closed'].includes(status)||note.length<6||note.length>240){
    return toast('Confira responsável, prazo e justificativa (6 a 240 caracteres).');
  }
  const user=String(adminRuntime.session?.user?.id||''),role=adminCurrentRole();
  try{
    await adminPerform('operational-alert-followup',{
      source,ownerId,followupStatus:status,
      dueAt:due.toISOString(),note,expectedRevision:item?.revision||0
    });
    if(adminReady()&&user===String(adminRuntime.session?.user?.id||'')&&role===adminCurrentRole()){
      await adminLoadOperationalAlerts({force:true});
      toast('Acompanhamento registrado com trilha de auditoria.');
    }
  }catch(error){
    if(adminReady()&&user===String(adminRuntime.session?.user?.id||'')){
      await adminLoadOperationalAlerts({force:true}).catch(()=>{});
      toast('Alteração não confirmada. Verifique a revisão atual antes de repetir.');
    }
  }
}

function adminOperationalFollowupsEventsView(followups){
  if(!followups)return '';
  const sourceLabels={incidents:'Incidentes',support:'Atendimentos',
    finance:'Financeiro',capture:'Capturas comerciais'};
  const kindLabels={created:'Acompanhamento criado',updated:'Responsável, prazo ou situação atualizado',
    closed:'Acompanhamento encerrado',reopened:'Acompanhamento reaberto',
    overdue:'Prazo vencido registrado pelo monitor',
    acknowledged:'Responsável confirmou ciência da atribuição',
    ack_overdue:'Ciência do responsável não confirmada no prazo de 2 horas'};
  const events=followups.events.slice(0,8);
  return '<details class="admin-alert-followup-events"><summary>Histórico auditável dos acompanhamentos</summary>'+
    (events.length?'<div class="admin-ops-alert-history-list">'+
      events.map(e=>'<div class="admin-ops-alert-history-row"><strong>'+
      esc(sourceLabels[e.source])+' — '+esc(kindLabels[e.kind])+'</strong><small>'+
      esc(adminOperationalAlertHistoryDate(e.at))+
      ' • revisão '+e.revision+(e.actorId?' • administrador '+esc(String(e.actorId).slice(-8)):
        ' • monitor automático')+'</small></div>').join('')+'</div>':
      '<p class="tiny muted">Ainda não há mudanças de acompanhamento registradas.</p>')+
    '</details>';
}
/* V1.213 — A signed-in admin's own queue, using role-scoped DB assignments only. */
function adminOperationalMyQueueModel(followups,actorId){
  const validUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(!followups||!validUuid.test(String(actorId||'')))return null;
  const user=String(actorId).toLowerCase();
  const urgencyOrder={owner_unavailable:0,severely_overdue:1,overdue:2,due_soon:3,on_track:4,closed:5};
  const items=followups.items.filter(x=>x.status!=='closed'&&x.ownerId.toLowerCase()===user)
    .slice().sort((a,b)=>Number(b.ackStatus==='overdue')-Number(a.ackStatus==='overdue')||
      urgencyOrder[a.urgency]-urgencyOrder[b.urgency]||
      Date.parse(a.dueAt)-Date.parse(b.dueAt)||a.source.localeCompare(b.source));
  return {items,total:items.length,
    critical:items.filter(x=>urgencyOrder[x.urgency]<=2||x.ackStatus==='overdue').length,
    dueSoon:items.filter(x=>x.urgency==='due_soon').length};
}
/* V1.214 — actual owner explicitly confirms receiving a specific revision.
   Acceptance never marks the incident or the follow-up resolved. */
async function adminOperationalConfirmAck(source,revision){
  if(!adminReady()||!adminRoleCanSection('alerts')||
    !['incidents','support','finance','capture'].includes(source)||
    !Number.isSafeInteger(revision)||revision<1||adminRuntime.actionPending)return;
  const actor=String(adminRuntime.session?.user?.id||''),role=String(adminCurrentRole());
  const current=adminOperationalAlertsCurrent();
  const item=adminOperationalFollowupsSafe(current?.rawFollowups)?.items.find(x=>x.source===source);
  if(!actor||!item||item.ownerId.toLowerCase()!==actor.toLowerCase()||
     item.revision!==revision||item.status==='closed'||!item.ownerEligible||
     !['pending','overdue'].includes(item.ackStatus))return;
  try{
    const result=await adminPerform('operational-alert-ack',{source,expectedRevision:revision});
    if(result?.source!=='server_authoritative')throw new Error('Ciência não comprovada');
    if(adminReady()&&actor===String(adminRuntime.session?.user?.id||'')&&
       role===String(adminCurrentRole())){
      await adminLoadOperationalAlerts({force:true});
      toast('Ciência registrada. O acompanhamento permanece em aberto.');
    }
  }catch(error){
    if(adminReady()&&actor===String(adminRuntime.session?.user?.id||'')&&
       role===String(adminCurrentRole())){
      await adminLoadOperationalAlerts({force:true}).catch(()=>{});
      toast('Ciência não confirmada. Atualize sua fila antes de repetir.');
    }
  }
}
function adminOperationalMyQueueView(followups,actorId){
  const queue=adminOperationalMyQueueModel(followups,actorId);
  if(!queue)return '<section class="admin-my-alert-queue"><h3>Meus acompanhamentos</h3>'+
    '<p class="notice">Atribuições pessoais não verificadas nesta consulta. Atualize a central de alertas.</p></section>';
  const labels={incidents:'Incidentes',support:'Atendimentos',
    finance:'Processamento financeiro',capture:'Capturas comerciais'};
  const urgency={owner_unavailable:'Responsável sem autorização',
    severely_overdue:'Atraso de 24 horas ou mais',overdue:'Prazo vencido',
    due_soon:'Vence em até 2 horas',on_track:'Dentro do prazo'};
  const rows=queue.items.map(x=>{
    const urgent=['owner_unavailable','severely_overdue','overdue'].includes(x.urgency)||
      x.ackStatus==='overdue';
    const ackLabel={acknowledged:'Ciência confirmada',
      overdue:'Ciência pendente há mais de 2 horas',
      pending:'Aguardando confirmação de ciência',
      not_applicable:'Sem ciência pendente'};
    const needsAck=['pending','overdue'].includes(x.ackStatus)&&x.ownerEligible;
    return '<article class="admin-my-alert-queue-item'+(urgent?' urgent':'')+'">'+
      '<div><strong>'+esc(labels[x.source])+'</strong>'+
      '<p>'+esc(urgency[x.urgency])+' • '+esc(adminOperationalAlertHistoryDate(x.dueAt))+'</p>'+
      '<small>Situação: '+esc(x.status==='monitoring'?'Em acompanhamento':'Aberto')+
      ' • revisão '+x.revision+'</small>'+
      '<small class="admin-alert-ack-label">'+esc(ackLabel[x.ackStatus]||'Ciência ainda não verificada')+'</small></div>'+
      '<div class="admin-alert-ack-actions">'+
      (needsAck?`<button class="primary small" type="button" onclick="adminOperationalConfirmAck('${x.source}',${x.revision})">Confirmar ciência</button>`:'')+
      `<button class="secondary small" type="button" onclick="adminOperationalFollowupFocus('${x.source}')">Abrir acompanhamento</button>`+
      '</article>';
  }).join('');
  return '<section class="admin-my-alert-queue" aria-label="Minhas responsabilidades">'+
    '<div class="admin-my-alert-queue-head"><div><h3>Meus acompanhamentos</h3>'+
      '<p class="tiny muted">Tarefas atribuídas ao seu acesso administrativo, ordenadas pelo prazo e pela urgência verificados no banco.</p></div>'+
      '<span class="status-pill'+(queue.critical?' risk':'')+'">'+queue.total+' em aberto</span></div>'+
    (rows?'<div class="admin-my-alert-queue-list">'+rows+'</div>':
      '<p class="notice">Nenhum acompanhamento em aberto atribuído a você nesta consulta. Isso não significa ausência de problemas da plataforma.</p>')+
    '</section>';
}
function adminOperationalFollowupFocus(source){
  if(!adminReady()||!adminRoleCanSection('alerts')||
    !['incidents','support','finance','capture'].includes(String(source)))return;
  const current=adminOperationalAlertsCurrent();
  const followups=adminOperationalFollowupsSafe(current?.rawFollowups);
  if(!followups?.items.some(x=>x.source===source))return;
  adminRuntime.operationalAlertFilter='all';
  render();
  requestAnimationFrame(()=>{
    if(!adminReady()||!adminRoleCanSection('alerts')||
      !adminOperationalAlertsCurrent()?.rawFollowups)return;
    const node=document.getElementById('admin-followup-details-'+source);
    if(!node)return;
    if(node.tagName==='DETAILS')node.open=true;
    node.scrollIntoView({block:'center'});
    (node.querySelector('summary')||node).focus?.({preventScroll:true});
  });
}

function adminOperationalFollowupsEscalationsView(followups){
  if(!followups)return '<p class="notice">Prazos e responsáveis não verificados nesta consulta.</p>';
  const critical=['owner_unavailable','severely_overdue','overdue'];
  const watch=['due_soon'];
  const urgent=followups.items.filter(x=>x.status!=='closed'&&
    (critical.includes(x.urgency)||watch.includes(x.urgency)||x.ackStatus==='overdue'));
  if(!urgent.length)return '';
  const sourceName={incidents:'Incidentes',support:'Atendimentos',
    finance:'Processamento financeiro',capture:'Capturas comerciais'};
  const urgencyName={
    owner_unavailable:'Responsável sem acesso atual',
    severely_overdue:'Atraso superior a 24 horas',
    overdue:'Prazo vencido',due_soon:'Prazo próximo (até 2 horas)'
  };
  const rank={owner_unavailable:0,severely_overdue:1,overdue:2,due_soon:3};
  urgent.sort((a,b)=>Number(b.ackStatus==='overdue')-Number(a.ackStatus==='overdue')||
    (rank[a.urgency]??4)-(rank[b.urgency]??4)||
    Date.parse(a.dueAt)-Date.parse(b.dueAt));
  const urgentCount=urgent.filter(x=>critical.includes(x.urgency)||x.ackStatus==='overdue').length;
  const rows=urgent.map(item=>{
    const time=adminOperationalAlertHistoryDate(item.dueAt);
    const isCritical=critical.includes(item.urgency)||item.ackStatus==='overdue';
    return '<div class="admin-alert-escalation-row '+(isCritical?'critical':'')+'">'+
      '<div><strong>'+esc(sourceName[item.source])+'</strong>'+
      '<p>'+esc(urgencyName[item.urgency]||'Prazo verificado')+' • '+esc(time)+'</p>'+ 
      (item.ackStatus==='overdue'?'<p class="admin-alert-ack-label">Ciência do responsável não confirmada há mais de 2 horas.</p>':'')+
      '<small>Administrador '+esc(String(item.ownerId).slice(-8))+
        ' • revisão '+item.revision+'</small></div>'+
      '<small>'+esc(isCritical?'Conferir o responsável e replanejar ou concluir o acompanhamento.':
        'Confirmar que o prazo ainda pode ser atendido.')+'</small></div>';
  }).join('');
  return '<section class="admin-alert-escalations" aria-label="Escalonamento de prazos e ciência">'+
    '<h3>Prazos que exigem atenção</h3>'+
    '<p class="tiny muted">Prazos e confirmações de ciência: '+urgentCount+' situação(ões) crítica(s) e '+
    (urgent.length-urgentCount)+' com prazo próximo. Os registros não são reatribuídos automaticamente.</p>'+
    '<div class="admin-alert-escalation-list">'+rows+'</div>'+
    '<p class="tiny muted">Para agir, confira se o responsável recebeu a atribuição ou abra “Responsável e prazo” no acompanhamento do grupo correspondente. '+
    'Encerrar o acompanhamento não resolve a ocorrência original.</p></section>';
}
function adminOperationalFollowupsDormantView(followups,ranked){
  const alerts=new Set(ranked.map(x=>x.id));
  const entries=followups.items.filter(x=>!alerts.has(x.source));
  if(!entries.length)return '';
  const labels={incidents:'Incidentes',support:'Atendimentos',
    finance:'Processamento financeiro',capture:'Capturas comerciais'};
  return '<section class="admin-alert-followup-dormant"><h3>Acompanhamentos sem alerta ativo nesta consulta</h3>'+
    '<p class="tiny muted">O desaparecimento do alerta não encerra automaticamente o compromisso. Revise o estado e a justificativa.</p>'+
    entries.map(x=>'<article class="card flat"><strong>'+esc(labels[x.source])+'</strong>'+
      adminOperationalFollowupEditView(x.source,followups)+'</article>').join('')+
    '</section>';
}
function adminOperationalAlertTriage(alerts,lifecycle,verifiedAt){
  if(!Array.isArray(alerts))return [];
  const at=Date.parse(String(verifiedAt||''));
  const monitor=lifecycle?.monitor;
  const last=Date.parse(String(monitor?.checkedAt||''));
  const evidenceReady=monitor?.status==='current'&&Number.isFinite(at)&&
    Number.isFinite(last)&&at>=last&&at-last<=90*60000;
  const owner={
    incidents:{team:'Operações',task:'Revisar a fila e confirmar os responsáveis'},
    support:{team:'Atendimento',task:'Conferir os chamados pendentes'},
    finance:{team:'Financeiro',task:'Conferir falhas de processamento e conciliação'},
    portals:{team:'Operações / Tecnologia',task:'Verificar versão e segurança dos domínios oficiais'},
    'portal-monitor':{team:'Operações / Tecnologia',task:'Conferir o agendamento OIDC no Supabase e suas evidências'},
    capture:{team:'Operações',task:'Conferir a captura e o agendador no Supabase'}
  };
  const sevScore={critical:90,high:64,medium:32};
  const cap=n=>Math.max(0,Math.min(100,n));
  return alerts.filter(x=>owner[x?.id]&&Object.hasOwn(sevScore,x?.severity))
    .map(item=>{
      const reasons=[];
      let score=sevScore[item.severity];
      reasons.push(item.severity==='critical'?'Gravidade crítica confirmada':
        item.severity==='high'?'Atenção prioritária pela natureza da pendência':
        'Pendência operacional a acompanhar');
      const row=evidenceReady&&item.id!=='portals'?
        lifecycle.states.find(x=>x.source===item.id):null;
      const historyConfirmed=Boolean(row?.status==='active'&&
        Number.isFinite(Date.parse(String(row.checkedAt||'')))&&
        at-Date.parse(row.checkedAt)>=0&&
        at-Date.parse(row.checkedAt)<=90*60000);
      if(historyConfirmed){
        if(row.consecutiveChecks>=3){
          score+=12;reasons.push('Recorrência comprovada em 3 ou mais verificações');
        }else if(row.consecutiveChecks===2){
          score+=6;reasons.push('Pendência mantida por 2 verificações');
        }
        const worsening=lifecycle.events.find(e=>e.source===item.id&&
          e.previous==='active'&&e.status==='active'&&
          Number.isFinite(Date.parse(String(e.at||'')))&&
          Date.parse(e.at)<=Date.parse(row.checkedAt)+60000);
        const worseningAt=Date.parse(String(worsening?.at||''));
        const obsAt=Date.parse(String(row.checkedAt||''));
        if(Number.isFinite(worseningAt)&&Number.isFinite(obsAt)&&
          obsAt-worseningAt>=0&&obsAt-worseningAt<=75*60000){
          score+=10;reasons.push('Agravamento verificado na última hora');
        }
      }
      const count=Number(row?.count);
      if(historyConfirmed&&Number.isSafeInteger(count)&&
        count>=5&&item.id!=='capture'){
        score+=count>=10?8:4;
        reasons.push(count>=10?'Dez ou mais pendências registradas':
          'Cinco ou mais pendências registradas');
      }
      // A distinct failed GitHub run is one observation, not an outage.
      // Do not count retries or mere failed HTTP probes as recurring incidents.
      if(item.id==='portals'&&item.publication?.recurrence?.valid===true&&
        item.publication.recurrence.source==='github_actions_main_sha_7d'&&
        item.publication.recurrence.recurrent===true&&
        Number.isSafeInteger(item.publication.recurrence.failedRuns)&&
        item.publication.recurrence.failedRuns>=2){
        score+=16;
        reasons.push('Reincidência: '+item.publication.recurrence.failedRuns+
          ' execuções GitHub com falha para o mesmo commit em sete dias');
      }
      // Episodes span releases, unlike same-commit GitHub failure history.
      // Only a current, independent PostgreSQL monitor may raise priority.
      const episodeHistory=item.id==='portals'?item.publication?.history:null;
      const monitoredAt=Date.parse(String(episodeHistory?.monitor?.checkedAt||''));
      const freshHistory=episodeHistory?.valid===true&&
        episodeHistory?.monitor?.status==='current'&&
        Number.isFinite(monitoredAt)&&at-monitoredAt>=0&&
        at-monitoredAt<=90*60000&&Array.isArray(episodeHistory.episodes);
      if(freshHistory){
        const recent=episodeHistory.episodes.filter(e=>{
          const opened=Date.parse(String(e?.openedAt||''));
          return Number.isFinite(opened)&&at-opened>=0&&
            at-opened<=30*24*3600000;
        });
        if(recent.length>=2){
          score+=10;
          reasons.push(recent.length+' episódios de prova OIDC vencida em 30 dias');
        }
      }
      score=cap(score);
      const priority=score>=80?'immediate':score>=55?'high':'watch';
      const labels={immediate:'Ação imediata',high:'Prioritário',watch:'Acompanhar'};
      return {...item,triage:{score,priority,label:labels[priority],
        owner:owner[item.id].team,nextAction:owner[item.id].task,
        reasons,historyConfirmed,historyChecked:evidenceReady}};
    }).sort((a,b)=>b.triage.score-a.triage.score||
      a.id.localeCompare(b.id,'pt-BR'));
}
function adminOperationalAlertSetFilter(value){
  if(!adminReady()||!adminRoleCanSection('alerts'))return;
  if(!['all','immediate','high','watch'].includes(String(value)))return;
  adminRuntime.operationalAlertFilter=String(value);
  render();
}
function adminOperationalAlertBadge(){
  const current=adminOperationalAlertsCurrent();
  if(!current)return '';
  const n=current.model.alerts.length;
  return n?String(n):'';
}
function adminOperationalAlertsOpen(target){
  if(!adminReady()||!adminRoleCanSection('alerts'))return;
  if(!['incidents','orders','finance','prospects','system'].includes(String(target)))return;
  if(!adminRoleCanSection(target))return;
  adminSetSection(target);
}
function adminPublicationEpisodeHistoryView(value){
  if(!value||value.available!==true)return '';
  const statuses=['current','stale','awaiting_first','job_missing',
    'job_disabled','job_changed','unverified'];
  if(value.valid!==true||!statuses.includes(value.monitor?.status)||
    !Array.isArray(value.episodes)||value.episodes.length>12||
    value.noOutageClaim!==true){
    return '<section class="section"><div class="notice">Histórico de publicação não comprovado pelo monitor PostgreSQL. Não considerar ausência de registros como normalização.</div></section>';
  }
  const monitor=value.monitor;
  const current=monitor.status==='current';
  const at=Date.parse(String(monitor.checkedAt||''));
  const fresh=current&&Number.isFinite(at)&&Date.now()-at>=0&&
    Date.now()-at<=90*60000;
  const unique=new Set();
  const rows=[];
  for(const x of value.episodes){
    const id=Number(x?.id);
    const opened=Date.parse(String(x?.openedAt||''));
    const last=Date.parse(String(x?.lastObservedAt||''));
    const resolved=x?.resolvedAt===null?null:Date.parse(String(x.resolvedAt||''));
    if(!Number.isSafeInteger(id)||id<1||unique.has(id)||
      !Number.isFinite(opened)||!Number.isFinite(last)||last<opened||
      (resolved!==null&&(!Number.isFinite(resolved)||resolved<opened))||
      !Number.isSafeInteger(x?.observations)||x.observations<1||
      (resolved!==null&&x.recoveredByOidc!==true)){
      return '<div class="notice">Histórico inconsistente. Consulte novamente o servidor.</div>';
    }
    unique.add(id);
    const duration=resolved===null?null:Math.round((resolved-opened)/60000);
    rows.push('<div class="list-row"><div><strong>'+
      (resolved!==null?'Atestação recuperada por nova prova OIDC':'Atestação sem normalização registrada')+
      '</strong><br><small>Início observado: '+esc(adminOperationalAlertHistoryDate(x.openedAt))+
      (resolved!==null?' • Normalização observada: '+
        esc(adminOperationalAlertHistoryDate(x.resolvedAt))+
        ' • '+duration+' min entre observações':' • Acompanhamento ainda aberto')+
      '</small><br><small>Verificações com problema: '+x.observations+
      ' • Motivo: '+esc(x.latestReason||'não informado')+'</small></div></div>');
  }
  return '<section class="section admin-publication-episodes" aria-label="Histórico de atestações dos portais">'+
    '<div class="section-head"><div><h3>Histórico de provas de publicação</h3>'+
    '<p>Ocorrências horárias persistentes da vigência OIDC entre diferentes versões; não é uma medição de indisponibilidade dos sites.</p></div></div>'+
    '<div class="notice '+(fresh?'':'danger')+'">'+
      (fresh?'Monitor PostgreSQL atualizado':'Monitor sem confirmação atual: '+esc(monitor.status))+
      ' • última observação: '+esc(adminOperationalAlertHistoryDate(monitor.checkedAt))+
    '</div>'+
    (rows.length?'<div class="list">'+rows.join('')+'</div>':
      '<p class="tiny muted">Nenhum episódio foi registrado desde a instalação deste histórico. Isso não comprova ausência de falhas anteriores.</p>')+
    '<p class="tiny muted">Os horários correspondem à primeira constatação e à recuperação comprovada pela consulta horária, não ao início/fim exato de uma eventual falha do site.</p>'+
    '</section>';
}
function adminPublicationTrendView(value){
  if(!value||value.available!==true)return '';
  const monitors=['current','stale','awaiting_first','job_missing','job_disabled',
    'job_changed','unverified','run_failed'];
  const trends=['monitor_unverified','insufficient_evidence',
    'persistent_attestation_issue','recurrent_attestation_issue',
    'attestation_attention','no_recent_attestation_issue_observed'];
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  const h=value.last24h||{},m=value.last30d||{},monitor=value.monitor||{};
  const numeric=[h.scheduledSuccesses,h.scheduledFailures,h.observedSlots,
    h.clearObservations,h.activeObservations,h.unknownObservations,
    m.episodes,m.resolved,m.open,m.persistentOpen];
  const consistent=count(h.observedSlots)&&
    h.clearObservations+h.activeObservations+h.unknownObservations===h.observedSlots&&
    m.resolved+m.open<=m.episodes;
  if(value.valid!==true||value.noOutageClaim!==true||
    !monitors.includes(monitor.status)||!trends.includes(value.trend?.status)||
    value.trend?.scope!=='OIDC_evidence_only_not_portal_uptime'||
    value.trend?.coveragePercentage!==null||!numeric.every(count)||!consistent){
    return '<section class="section"><div class="notice danger">Tendências da publicação indisponíveis ou inconsistentes. Nenhuma conclusão de estabilidade foi comprovada.</div></section>';
  }
  const label={
    monitor_unverified:'Monitor automático não comprovado',
    insufficient_evidence:'Amostra ainda insuficiente',
    persistent_attestation_issue:'Atestação com problema persistente',
    recurrent_attestation_issue:'Episódios recorrentes de atestação',
    attestation_attention:'Atestação requer verificação',
    no_recent_attestation_issue_observed:'Sem problema de atestação observado na amostra'
  }[value.trend.status];
  const cronConfirmed=monitor.status==='current'&&h.scheduledSuccesses>=3;
  const clean=value.trend.status==='no_recent_attestation_issue_observed'&&cronConfirmed;
  const schedulerLabel={
    current:'Agendamento com execução recente comprovada',
    stale:'Agendamento sem execução bem-sucedida recente',
    awaiting_first:'Nenhuma execução automática registrada',
    job_missing:'Agendamento não encontrado',
    job_disabled:'Agendamento desativado',
    job_changed:'Agendamento com configuração divergente',
    unverified:'Execuções automáticas não comprovadas',
    run_failed:'Última execução automática falhou'
  }[monitor.status];
  const last=typeof monitor.lastSucceededAt==='string'?
    esc(adminOperationalAlertHistoryDate(monitor.lastSucceededAt)):'não confirmada';
  return '<section class="section admin-publication-trends" aria-label="Tendências da atestação OIDC">'+
    '<div class="section-head"><div><h3>Tendências das provas de publicação</h3>'+
    '<p>Histórico do agendador PostgreSQL e das observações OIDC. Não é monitoramento de disponibilidade dos sites.</p></div>'+
    '<span class="status-pill '+(clean?'online':'risk')+'">'+esc(label)+'</span></div>'+
    '<div class="notice '+(cronConfirmed?'':'danger')+'">'+esc(schedulerLabel)+
    ' • última execução automática aprovada: '+last+'</div>'+
    '<div class="merchant-kpis">'+
      '<div class="kpi"><span class="label">Execuções automáticas aprovadas (24h)</span><strong>'+
        h.scheduledSuccesses+'</strong></div>'+
      '<div class="kpi"><span class="label">Execuções automáticas com falha (24h)</span><strong>'+
        h.scheduledFailures+'</strong></div>'+
      '<div class="kpi"><span class="label">Observações OIDC (24h)</span><strong>'+
        h.observedSlots+'</strong><small>'+h.clearObservations+' válidas • '+
        h.activeObservations+' com problema • '+h.unknownObservations+' desconhecidas</small></div>'+
      '<div class="kpi"><span class="label">Episódios documentados (30 dias)</span><strong>'+
        m.episodes+'</strong><small>'+m.open+' abertos • '+m.resolved+
        ' recuperados na observação horária</small></div>'+
    '</div>'+
    '<p class="tiny muted">'+
      (h.scheduledSuccesses<3||h.observedSlots<3
        ? 'São necessárias ao menos três execuções automáticas aprovadas e três observações antes de avaliar uma tendência.'
        : 'A tendência considera apenas evidências observadas, sem extrapolar períodos não medidos.')+
    ' Percentual de disponibilidade não calculado. Zero episódios não significa ausência de falhas fora das observações.</p>'+
    '</section>';
}
function adminPublicationCronMonitorView(value){
  if(!value||value.available!==true)return '';
  const validStates=['healthy','job_missing','job_disabled','job_changed','awaiting_first',
    'missed_run','interrupted','run_failed','run_stalled','run_processing',
    'missing_observation','evidence_unverified','unverified'];
  const time=x=>x===null||typeof x==='string'&&Number.isFinite(Date.parse(x));
  const ok=value.valid===true&&value.noOutageClaim===true&&
    validStates.includes(value.status)&&['none','info','warning','high'].includes(value.severity)&&
    time(value.checkedAt)&&value.checkedAt!==null&&
    time(value.expectedSlotAt)&&value.expectedSlotAt!==null&&
    time(value.graceUntil)&&value.graceUntil!==null&&
    time(value.nextDueAt)&&value.nextDueAt!==null&&
    time(value.lastRunAt)&&time(value.lastSuccessAt)&&
    Number.isSafeInteger(value.missingSlots)&&value.missingSlots>=0&&value.missingSlots<=168&&
    ['cause','impact','action','recoveryCriteria'].every(key=>
      typeof value[key]==='string'&&value[key].length>=20&&value[key].length<=550);
  if(!ok)return '<section class="section"><p class="notice danger">Diagnóstico do monitor OIDC não confirmado. Confira o agendamento no Supabase.</p></section>';
  const normal=value.status==='healthy';
  const fmt=x=>x?esc(adminOperationalAlertHistoryDate(x)):'sem registro';
  return '<section class="section admin-publication-cron-monitor" aria-label="Diagnóstico do agendador OIDC">'+
    '<div class="section-head"><div><h3>Saúde do monitor automático</h3>'+
    '<p>O agendamento é avaliado pelo relógio do banco. A janela das 53 min de cada hora tem tolerância de cinco minutos.</p></div>'+
    '<span class="status-pill '+(normal?'online':'risk')+'">'+
    (normal?'Execução comprovada':value.status==='run_processing'?'Em execução':'Requer conferência')+
    '</span></div>'+
    '<div class="card flat"><p><strong>Constatação:</strong> '+esc(value.cause)+'</p>'+
    '<p><strong>Impacto:</strong> '+esc(value.impact)+'</p>'+
    (normal?'':'<p><strong>Próxima ação:</strong> '+esc(value.action)+'</p>')+
    '<p><strong>Como confirmar recuperação:</strong> '+esc(value.recoveryCriteria)+'</p>'+
    '<p class="tiny muted">Última execução: '+fmt(value.lastRunAt)+
    ' • última execução aprovada: '+fmt(value.lastSuccessAt)+
    ' • próxima programada: '+fmt(value.nextDueAt)+'</p>'+
    (value.missingSlots>0?'<p class="tiny muted">Janelas sem nova execução registrada: '+
      value.missingSlots+'</p>':'')+
    '<small class="muted">Diagnóstico somente para leitura, sem correção automática. Não é prova de queda do site.</small></div></section>';
}
function adminOperationalAlertsView(){
  if(!adminReady()||!adminRoleCanSection('alerts'))return '';
  const state=adminRuntime.operationalAlerts;
  const present=adminOperationalAlertsCurrent();
  const content=present?.model||null;
  const ago=state.checkedAt?Date.parse(state.checkedAt):NaN;
  const stale=Number.isFinite(ago)&&Date.now()-ago>5*60*1000;
  const ranked=content?adminOperationalAlertTriage(content.alerts,present?.lifecycle,present?.checkedAt):[];
  const allowedFilter=['all','immediate','high','watch'];
  const filter=allowedFilter.includes(adminRuntime.operationalAlertFilter)?
    adminRuntime.operationalAlertFilter:'all';
  const visible=ranked.filter(x=>filter==='all'||x.triage.priority===filter);
  const items=visible.map(item=>{
    const canOpen=adminRoleCanSection(item.target);
    const history=adminOperationalAlertHistoryNote(item.id,present?.lifecycle);
    const followupHtml=adminOperationalFollowupEditView(item.id,adminOperationalFollowupsSafe(present?.rawFollowups));
    const t=item.triage;
    const publication=item.id==='portals'?item.publication:null;
    const scheduledMonitor=item.id==='portal-monitor'?item.monitor:null;
    const recurrence=publication?.recurrence;
    const recurrenceLine=publication?'<p class="tiny muted">'+(
      recurrence?.valid===true&&recurrence.historyAvailable===true
        ? 'Histórico GitHub dos últimos 7 dias (somente mesmo commit): '+
          Number(recurrence.failedRuns||0)+' execução(ões) com falha. '+
          (recurrence.recurrent?'Reincidência verificada no workflow.':
            'Sem reincidência de workflow comprovada no recorte consultado.')
        : 'Histórico de reincidência indisponível; não presumir que a falha é nova.'
      )+'</p>':'';
    const publicationNotes=publication?publication.guidance.map(g=>
      '<p class="tiny muted"><strong>Impacto:</strong> '+esc(g.impact)+
      ' <strong>Ação:</strong> '+esc(g.action)+
      ' <strong>Normalização:</strong> '+esc(g.recoveryCriteria)+'</p>'
    ).join(''):'';
    const resolutionLine=publication?'<p class="tiny muted">'+
      (publication.recovery?.verified===true
        ? 'Estado atual validado; histórico de resolução não foi comprovado.'
        : 'Resolução não comprovada. Atualize a consulta após revisar as evidências.')+
      '</p>':'';
    const monitorInstructions=scheduledMonitor?
      '<p class="tiny muted"><strong>Impacto:</strong> '+esc(scheduledMonitor.impact)+
      ' <strong>Próxima ação:</strong> '+esc(scheduledMonitor.action)+
      ' <strong>Normalização:</strong> '+esc(scheduledMonitor.recoveryCriteria)+'</p>':'';
    return `<article class='admin-ops-alert-item admin-ops-alert-priority-${t.priority}'>
      <div><span class='status-pill ${t.priority==='immediate'?'risk':''}'>${esc(t.label)}</span>
        <h3>${esc(item.title)}</h3><p>${esc(item.detail)}</p>
        <p class='admin-ops-alert-triage-reason'>${esc(t.reasons.join(' • '))}</p>
        <p class='tiny muted'><strong>Área responsável:</strong> ${esc(t.owner)}.
          ${esc(t.nextAction)}.</p>
        ${!t.historyChecked&&item.id!=='portals'?
          '<small class="tiny muted">Histórico horário indisponível; prioridade baseada somente na consulta atual.</small>':''}
        ${history}${followupHtml}${recurrenceLine}${publicationNotes}${resolutionLine}${monitorInstructions}</div>
      <button type='button' class='secondary small' ${canOpen?'':'disabled'}
        onclick="adminOperationalAlertsOpen('${item.target}')">Conferir área</button>
    </article>`;
  }).join('');
  const gaps=(content?.unavailable||[]).map(x=>`<span>${esc(x)}</span>`).join(' • ');
  return `<section class='section admin-ops-alerts' aria-label='Central de alertas operacionais'>
    <div class='section-head'><div><span class='section-kicker'>SINAIS VERIFICADOS</span>
      <h2>O que precisa de atenção?</h2>
      <p>Alertas consolidados diretamente do servidor, sem criar incidentes, movimentar dinheiro ou acionar parceiros.</p></div></div>
    <div class='admin-ops-alert-toolbar'>
      <button type='button' class='secondary small' onclick='adminLoadOperationalAlerts({force:true})'
        ${state.loading?'disabled':''}>Atualizar diagnóstico</button>
      <small>Verificação ${present?esc(new Date(present.checkedAt).toLocaleString('pt-BR')):'ainda não confirmada'} • leitura pontual, não monitoramento contínuo no navegador.</small>
    </div>
    ${state.loading?'<p class="notice">Consultando fontes administrativas…</p>':''}
    ${state.error?`<div class='notice danger'>Falha ao atualizar: ${esc(state.error)}</div>`:''}
    ${stale&&!present?'<div class="notice danger">Diagnóstico antigo. Atualize para conferir o estado atual.</div>':''}
    ${content?`<div class='admin-ops-alert-kpis'>
      <div><strong>${content.alerts.length}</strong><small>Grupos com pendências</small></div>
      <div><strong>${content.alerts.filter(x=>x.severity==='critical'||x.severity==='high').length}</strong><small>Alta prioridade</small></div>
      <div><strong>${content.unavailable.length}</strong><small>Fontes não confirmadas</small></div>
    </div>
    ${ranked.length?`<div class='admin-ops-alert-triage'>
      <div><strong>Ordem sugerida de atendimento</strong>
        <small>Critérios: gravidade, persistência, agravamento recente e volume comprovado. Esta é uma regra transparente de triagem, não uma previsão de impacto.</small></div>
      <label for='admin-alert-priority-filter'>Mostrar
        <select id='admin-alert-priority-filter' class='input'
          onchange='adminOperationalAlertSetFilter(this.value)'>
          <option value='all' ${filter==='all'?'selected':''}>Todas as prioridades</option>
          <option value='immediate' ${filter==='immediate'?'selected':''}>Ação imediata</option>
          <option value='high' ${filter==='high'?'selected':''}>Prioritário</option>
          <option value='watch' ${filter==='watch'?'selected':''}>Acompanhar</option>
        </select></label>
    </div>`:''}
    ${items?`<div class='admin-ops-alert-list'>${items}</div>`:
      ranked.length?'<p class="notice">Nenhuma pendência nesta prioridade. Mude o filtro para ver os demais alertas.</p>':
      content.unavailable.length===0?
      '<p class="notice success">Nenhuma pendência identificada nas fontes autorizadas nesta consulta. Isso não comprova ausência de problemas fora dessas fontes.</p>':
      '<p class="notice">Não há pendências confirmadas nas fontes acessíveis; o diagnóstico é parcial.</p>'}
    ${content.unavailable.length?`<p class='notice danger'>Fontes indisponíveis nesta consulta: ${gaps}. Não interpretar ausência de dados como situação regular.</p>`:''}
    ${present?adminOperationalMyQueueView(
      adminOperationalFollowupsSafe(present.rawFollowups),adminRuntime.session?.user?.id):''}
    ${present?adminOperationalFollowupsEscalationsView(
      adminOperationalFollowupsSafe(present.rawFollowups)):''}
    ${present&&adminOperationalFollowupsSafe(present.rawFollowups)?
      adminOperationalFollowupsDormantView(adminOperationalFollowupsSafe(present.rawFollowups),ranked):''}
    ${adminOperationalFollowupsEventsView(adminOperationalFollowupsSafe(present?.rawFollowups))}
    ${adminOperationalAlertHistoryView(present?.lifecycle||null)}
    ${typeof adminPublicationEpisodeHistoryView==='function'?adminPublicationEpisodeHistoryView(present?.rawPublicationHistory):''}
    ${typeof adminPublicationTrendView==='function'?adminPublicationTrendView(present?.rawPublicationTrends):''}
    ${typeof adminPublicationCronMonitorView==='function'?adminPublicationCronMonitorView(present?.rawPublicationMonitor):''}
    <p class='tiny muted'>Incidentes são agrupados sem divulgar descrições pessoais. Alertas não marcam chamados como resolvidos e não substituem as verificações específicas de cada área. Notificações externas não estão habilitadas.</p>`:
    '<p class="notice">Consulte os alertas para receber um diagnóstico atual. Sem verificação, nenhuma conclusão de normalidade pode ser apresentada.</p>'}
  </section>`;
}

/* TAMÃO Discovery: one moderation workspace in the existing protected admin portal. */
const adminDiscoveryDesk={status:'idle',items:[],reports:[],live:[],cities:[],readiness:null,readinessStatus:'idle',error:'',pending:false,documents:{},documentPending:null};
function adminDiscoveryImage(key){
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(String(key||'')))return '';
  return String(CHAMA_BACKEND.url||'').replace(/\/+$/,'')+
    '/storage/v1/object/public/tamao-discovery-photos/'+
    String(key).split('/').map(encodeURIComponent).join('/');
}
async function adminDiscoveryLoad(){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending)return;
  const d=adminDiscoveryDesk;
  d.pending=true;d.status='loading';d.error='';
  try{
    const {data,error}=await adminRuntime.client.rpc('discovery_admin_review_queue',{p_limit:50});
    if(error)throw error;
    if(!Array.isArray(data))throw Error('Invalid discovery review response');
    d.items=data.filter(x=>x&&/^[0-9a-f-]{36}$/.test(String(x.id||''))&&x.status==='review');
    const reports=await adminRuntime.client.rpc('discovery_admin_report_queue',{p_limit:50});
    if(reports.error||!Array.isArray(reports.data))throw Error('DISCOVERY_REPORT_QUEUE_UNAVAILABLE');
    d.reports=reports.data.filter(x=>x&&Number.isSafeInteger(Number(x.id))&&
      Number(x.id)>0&&/^[0-9a-f-]{36}$/.test(String(x.listing_id||''))&&x.status==='open');
    const overview=await adminRuntime.client.rpc('discovery_admin_listing_overview',{p_limit:100});
    if(overview.error||!Array.isArray(overview.data))throw Error('DISCOVERY_LISTING_OVERVIEW_UNAVAILABLE');
    d.live=overview.data.filter(x=>x&&/^[0-9a-f-]{36}$/.test(String(x.id||''))&&
      ['published','paused'].includes(x.status)&&['professionals','rides','stays'].includes(x.vertical));
    const cityResult=await adminRuntime.client.rpc('discovery_admin_city_matrix',{p_limit:100});
    if(cityResult.error||!Array.isArray(cityResult.data))throw Error('DISCOVERY_CITY_MATRIX_UNAVAILABLE');
    d.cities=cityResult.data.filter(x=>x&&
      ['professionals','rides','stays'].includes(x.vertical)&&
      /^[A-Z]{2}$/.test(String(x.state_code||''))&&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(x.city_key||''))&&
      typeof x.enabled==='boolean');
    d.documents={}; // Never retain expiring signed document links across refreshes.
    d.status='ready';
  }catch(e){
    d.status='error';d.error='Não foi possível consultar a fila de revisão. Verifique a conexão ou a instalação da modalidade.';
  }
  d.pending=false;
  if(adminRuntime.section==='discovery')render();
}
async function adminDiscoveryReadiness(){
  const d=adminDiscoveryDesk;
  if(!adminReady()||adminCurrentRole()!=='superadmin'||d.pending||
     d.readinessStatus==='loading')return;
  d.readiness=null;d.readinessStatus='loading';
  if(adminRuntime.section==='discovery')render();
  try{
    const {data,error}=await adminRuntime.client.rpc('discovery_admin_readiness');
    if(error||!data||data.source!=='discovery_admin_readiness_v1'||
       !Number.isSafeInteger(data.rlsTables)||!Number.isSafeInteger(data.expectedRlsTables))
      throw Error('UNVERIFIED_DISCOVERY_READINESS');
    d.readiness=data;d.readinessStatus='ready';
  }catch{
    d.readiness=null;d.readinessStatus='error';
  }
  if(adminRuntime.section==='discovery')render();
}
// Only explicit marked controls can request Discovery state changes.
function adminMarkedChoice(group){
 const choice=document.querySelector('input[name="'+group+'"]:checked');
 return choice&&typeof choice.value==='string'?choice:null;
}
function adminDiscoverySelectedReason(group,action,customId,max=240){
 const chosen=adminMarkedChoice(group);
 if(!chosen||chosen.value!==action){
  toast('Marque a providência correspondente antes de confirmar.');return null;
 }
 const custom=String(document.getElementById(customId)?.value||'').trim();
 const reason=custom||String(chosen.dataset?.reason||'').trim();
 if(reason.length<8||reason.length>max){
  toast('Selecione uma justificativa válida ou detalhe o caso.');return null;
 }
 return reason;
}
function adminDiscoverySubmitListing(id){
 if(!/^[0-9a-f-]{36}$/i.test(String(id||'')))return;
 const chosen=adminMarkedChoice('admin-discovery-decision-'+id);
 if(!chosen)return toast('Marque aprovar ou solicitar ajustes antes de confirmar.');
 return adminDiscoveryDecision(id,String(chosen.value||''));
}
function adminDiscoverySubmitCity(){
 const chosen=adminMarkedChoice('admin-discovery-city-action');
 if(!chosen||!['enable','disable'].includes(chosen.value))
  return toast('Marque habilitar ou suspender para esta cidade.');
 return adminDiscoverySetCity(chosen.value==='enable');
}
function adminDiscoverySubmitReport(id){
 if(!Number.isSafeInteger(id)||id<=0)return;
 const chosen=adminMarkedChoice('admin-discovery-report-action-'+id);
 if(!chosen)return toast('Marque a providência da denúncia.');
 if(chosen.value==='paused'){
  const row=adminDiscoveryDesk.reports.find(x=>Number(x.id)===id);
  if(!row||row.listing_status!=='published')return toast('Atualize a denúncia antes de suspender.');
  return adminDiscoverySuspendReportedListing(String(row.listing_id),id);
 }
 return adminDiscoveryReviewReport(id,chosen.value);
}
function adminDiscoveryCitySlug(raw){
  return String(raw||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9 -]/g,'').trim().replace(/\s+/g,'-').slice(0,110);
}
function adminDiscoveryPrefillCity(index){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const city=adminDiscoveryDesk.cities[index];
  if(!city||!['professionals','rides','stays'].includes(city.vertical))return;
  const inputs={
    'admin-discovery-city-kind':city.vertical,
    'admin-discovery-city-state':city.state_code,
    'admin-discovery-city-name':city.city_name
  };
  for(const [id,value] of Object.entries(inputs)){
    const field=document.getElementById(id);
    if(field)field.value=String(value||'');
  }
  document.getElementById('admin-discovery-city-actions')?.focus();
}
async function adminDiscoverySetCity(enabled){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending)return;
  const value=id=>String(document.getElementById(id)?.value||'').trim();
  const vertical=value('admin-discovery-city-kind');
  const state=value('admin-discovery-city-state').toUpperCase();
  const city=value('admin-discovery-city-name');
  const reason=adminDiscoverySelectedReason('admin-discovery-city-action',
    enabled?'enable':'disable','admin-discovery-city-reason');
  if(reason===null)return;
  if(!['professionals','rides','stays'].includes(vertical)||
     !/^[A-Z]{2}$/.test(state)||city.length<2||city.length>120){
   toast('Escolha uma modalidade e confira UF e cidade.');return;
  }
  const d=adminDiscoveryDesk;d.pending=true;
  try{
    const {error}=await adminRuntime.client.rpc('discovery_set_vertical_city',{
      p_vertical:vertical,p_state:state,p_city_key:adminDiscoveryCitySlug(city),
      p_city_name:city,p_enabled:enabled,p_reason:reason
    });
    if(error)throw error;
    toast(enabled?'Modalidade habilitada nesta cidade.':'Modalidade suspensa nesta cidade.');
    d.pending=false;await adminDiscoveryLoad();
  }catch(e){
    d.pending=false;toast('Não foi possível alterar a modalidade na cidade.');
  }
}
function adminDiscoveryView(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return '';
  const d=adminDiscoveryDesk;
  const content=d.status==='idle'?'<p>Consulte os anúncios enviados por anunciantes para análise.</p>':
    d.status==='loading'?'<p role="status">Consultando anúncios pendentes…</p>':
    d.status==='error'?'<p role="alert">'+esc(d.error)+'</p>':
    !d.items.length?'<p>Nenhum anúncio aguardando revisão.</p>':
    d.items.map(x=>{
      const id=String(x.id||'');
      const photo=adminDiscoveryImage(Array.isArray(x.photo_urls)?x.photo_urls[0]:'');
      const driverPortraitReview=x.vertical==='rides'||(x.vertical==='professionals'&&
        /(motot[aá]xi|moto.?taxi|motorista|t[aá]xi|taxista)/i.test(String(x.occupation||'')));
      const hint=x.vertical==='professionals'?x.occupation:
        x.vertical==='rides'?(String(x.departure_city||'')+' → '+String(x.destination_city||'')):
        ('Hospedagem para até '+String(x.guests||'')+' hóspedes');
      const canPublish=x.city_vertical_enabled===true;
      const docs=d.documents[id];
      const documentsHtml=docs===undefined?'':docs===null?
        '<p role="status">Consultando documentos privados…</p>':
        docs.length?'<ul>'+docs.map(f=>'<li><a target="_blank" rel="noopener noreferrer" href="'+
          esc(f.signedUrl)+'">Comprovante '+esc(f.kind)+'</a> (link temporário)</li>').join('')+'</ul>':
        '<p>Nenhum documento privado anexado. Avalie as exigências legais antes de publicar.</p>';
      return '<article class="card flat" style="margin-block:12px;padding:18px">'+
        '<h3>'+esc(x.title)+'</h3><small>'+esc(x.vertical)+' • '+esc(x.city_name)+' / '+esc(x.state_code)+'</small>'+
        (photo?'<img src="'+esc(photo)+'" alt="'+(driverPortraitReview?'Foto principal do motorista a conferir':'Foto de anúncio para revisão')+'" loading="lazy" style="width:100%;max-width:260px;aspect-ratio:'+(driverPortraitReview?'1/1':'16/9')+';object-fit:cover;border-radius:12px;margin-top:12px">':'')+
        (driverPortraitReview?
         '<p class="tiny muted"><strong>Conferência obrigatória do motorista:</strong> a primeira foto precisa mostrar o rosto real, atual e descoberto do anunciante. Compare com os documentos e confirme as exigências aplicáveis antes de aprovar; a foto não é uma verificação automática de identidade.</p>':'')+
        '<p>'+esc(x.description)+'</p><p><strong>'+esc(hint||'')+'</strong></p>'+
        '<p>'+ (canPublish?'Modalidade habilitada nesta cidade.':
          'Modalidade ainda desabilitada nesta cidade — publicar permanece bloqueado.')+'</p>'+
        '<button class="secondary small" type="button" onclick="adminDiscoveryDocuments(\''+id+'\')"'+
        (d.documentPending===id?' disabled':'')+'>Conferir comprovantes privados</button>'+
        documentsHtml+
        '<fieldset><legend>Marque a decisão para este anúncio</legend>'+
        '<label class="admin-option-row"><input type="radio" name="admin-discovery-decision-'+id+
        '" value="rejected" data-reason="Anúncio devolvido para corrigir informações ou apresentar evidências necessárias."> Solicitar ajustes</label>'+
        '<label class="admin-option-row"><input type="radio" name="admin-discovery-decision-'+id+
        '" value="published" data-reason="Conteúdo, requisitos e documentação aplicável revisados para publicação."'+
        (!canPublish?' disabled':'')+'> Aprovar anúncio</label></fieldset>'+
        '<label class="admin-option-row"><input type="checkbox" id="admin-discovery-proof-'+id+
        '"> Conferi as informações e evidências exigíveis antes de aprovar a publicação.</label>'+
        '<details><summary>Outro motivo (opcional)</summary>'+
        '<label for="admin-discovery-reason-'+id+'">Observação específica</label>'+
        '<textarea id="admin-discovery-reason-'+id+'" class="input" maxlength="240" rows="2"></textarea></details>'+
        '<button class="primary small" type="button" onclick="adminDiscoverySubmitListing(\''+id+'\')"'+
        (d.pending?' disabled':'')+'>Confirmar decisão marcada</button>'+
        '</article>';
    }).join('');
  const reportReasonLabels={suspected_fraud:'Possível fraude',incorrect_information:'Informação incorreta',
    unsafe_content:'Conteúdo perigoso',other:'Outros problemas'};
  const reportCards=d.status!=='ready'?'':d.reports.length?
    d.reports.map(x=>{
      const id=Number(x.id),kind=String(x.vertical||''),reason=reportReasonLabels[x.reason]||'Denúncia';
      return '<article class="card flat" style="margin-block:12px;padding:16px">'+
        '<h4>'+esc(reason)+' — '+esc(x.title)+'</h4>'+
        '<p class="tiny muted">'+esc(kind)+' • ID: '+esc(String(x.listing_id))+
          ' • Situação: '+esc(x.listing_status)+'</p>'+
        '<p>'+esc(String(x.details||'').slice(0,600))+'</p>'+
        '<fieldset><legend>Marque a providência para esta denúncia</legend>'+
        (x.listing_status==='published'?
          '<label class="admin-option-row"><input type="radio" name="admin-discovery-report-action-'+id+
            '" value="paused" data-reason="Suspensão preventiva devido a denúncia pendente de apuração."> Suspender anúncio preventivamente</label>':'')+
        '<label class="admin-option-row"><input type="radio" name="admin-discovery-report-action-'+id+
          '" value="dismissed" data-reason="Denúncia analisada; não foram encontrados elementos suficientes para aplicar uma medida."> Registrar como improcedente</label>'+
        '<label class="admin-option-row"><input type="radio" name="admin-discovery-report-action-'+id+
          '" value="resolved" data-reason="Análise concluída; providências administrativas registradas no protocolo."> Registrar providência</label></fieldset>'+
        '<details><summary>Observação adicional (opcional)</summary>'+
        '<label for="admin-discovery-report-custom-'+id+'">Detalhes da decisão</label>'+
        '<textarea class="input" id="admin-discovery-report-custom-'+id+
        '" maxlength="500" rows="2"></textarea></details>'+
        '<button type="button" class="primary small" onclick="adminDiscoverySubmitReport('+id+')"'+
        (d.pending?' disabled':'')+'>Confirmar providência marcada</button>'+
        '</article>';
    }).join(''):'<p>Não há denúncias abertas.</p>';
  const liveCards=d.status!=='ready'?'':d.live.length?d.live.map(x=>{
    const id=String(x.id);
    const enabled=x.city_vertical_enabled===true;
    return '<article class="card flat" style="padding:14px;margin-block:10px">'+
      '<strong>'+esc(String(x.title||''))+'</strong><small> • '+esc(x.vertical)+' • '+
      esc(String(x.city_name||''))+' / '+esc(String(x.state_code||''))+'</small>'+
      '<p class="tiny muted">Estado: '+esc(x.status==='published'?'Publicado':'Pausado')+
        (enabled?' • Localidade habilitada':' • Modalidade desabilitada nesta cidade')+'</p>'+
      '<fieldset><legend>Marque a providência</legend>'+
        (x.status==='published'?
          '<label class="admin-option-row"><input type="radio" name="admin-discovery-live-reason-'+id+
            '" value="paused" data-reason="Publicação pausada preventivamente para nova revisão administrativa."> Pausar publicação</label>':
          '<label class="admin-option-row"><input type="radio" name="admin-discovery-live-reason-'+id+
            '" value="published" data-reason="Publicação revisada e reativada dentro das condições vigentes."> Reativar anúncio</label>')+
      '</fieldset><details><summary>Outro motivo (opcional)</summary>'+
        '<label for="admin-discovery-live-custom-'+id+'">Observação específica</label>'+
        '<textarea class="input" id="admin-discovery-live-custom-'+id+'" maxlength="240" rows="2"></textarea></details>'+
      (x.status==='published'?
        '<button type="button" class="secondary small" onclick="adminDiscoveryChangeLive(\''+id+'\',\'paused\')"'+
          (d.pending?' disabled':'')+'>Confirmar pausa marcada</button>':
        '<button type="button" class="primary small" onclick="adminDiscoveryChangeLive(\''+id+'\',\'published\')"'+
          (!enabled||d.pending?' disabled':'')+'>Reativar anúncio</button>')+
      '</article>';
  }).join(''):'<p>Nenhum anúncio publicado ou pausado nesta consulta.</p>';
  const checks=d.readinessStatus==='ready'&&d.readiness;
  const readinessSummary=checks?
    '<p role="status"><strong>'+(checks.infrastructureReady===true?
      'Estrutura técnica disponível':'Estrutura técnica com pendências')+'</strong></p>'+
    '<p>RLS: '+esc(checks.rlsTables)+' de '+esc(checks.expectedRlsTables)+
      ' tabelas • Fotos: '+(checks.publicPhotoBucketReady===true?'OK':'Verificar')+
      ' • Documentos privados: '+(checks.privateDocumentBucketReady===true?'OK':'Verificar')+'</p>'+
    '<p>Cidades/modalidades abertas: '+esc(checks.enabledCityVerticals)+
      ' • Anúncios: '+esc(checks.totalListings)+
      ' • Aguardando moderação: '+esc(checks.reviewQueueCount)+'</p>'+
    '<p class="tiny muted">A estrutura disponível não comprova login por e-mail, upload real, anúncios publicados ou contratação. Abertura comercial exige teste autenticado e autorização do superadmin.</p>':
    d.readinessStatus==='loading'?'<p role="status">Conferindo infraestrutura…</p>':
    d.readinessStatus==='error'?'<p role="alert">Não foi possível validar a infraestrutura. Nenhuma liberação foi realizada.</p>':
    '<p>Execute um diagnóstico atualizado antes da abertura das modalidades.</p>';
  const readinessCard='<section class="card flat" style="margin-block:16px;padding:18px">'+
    '<h3>Diagnóstico da expansão</h3><p class="tiny muted">Leitura técnica, sem alterar anúncios ou pagamentos.</p>'+
    '<button type="button" class="secondary small" onclick="adminDiscoveryReadiness()"'+
     (d.pending||d.readinessStatus==='loading'?' disabled':'')+
     '>Verificar infraestrutura</button>'+readinessSummary+'</section>';
  const cityMatrix=d.status!=='ready'?'':d.cities.length?
    '<div class="form-stack" role="list" aria-label="Modalidades cadastradas por cidade">'+
      d.cities.map((x,index)=>
        '<div class="card flat" role="listitem" style="padding:12px">'+
        '<strong>'+esc(x.city_name)+' / '+esc(x.state_code)+'</strong>'+
        ' • '+esc(x.vertical)+' • <strong>'+(x.enabled?'Habilitada':'Suspensa')+'</strong>'+
        '<button type="button" class="secondary small" style="margin-left:8px" '+
          'onclick="adminDiscoveryPrefillCity('+index+')">Selecionar</button></div>'
      ).join('')+'</div>':'<p>Nenhuma modalidade habilitada ou suspensa foi cadastrada ainda.</p>';
  const cityControls='<section class="card flat" style="margin-block:16px;padding:18px">'+
    '<h3>Disponibilidade por modalidade e cidade</h3>'+
    '<p class="tiny muted">Ative ou suspenda somente a modalidade escolhida, sem modificar o comércio de gás e água.</p>'+
    '<div class="form-stack">'+
      '<label>Cidade já cadastrada (sem digitar)<select class="input" id="admin-discovery-city-existing" '+
       'onchange="if(this.value!==\'\')adminDiscoveryPrefillCity(Number(this.value))">'+
       '<option value="">Nova cidade ou escolha a existente</option>'+
       d.cities.map((c,i)=>'<option value="'+i+'">'+esc(c.city_name)+' / '+esc(c.state_code)+
         ' • '+esc(c.vertical)+'</option>').join('')+'</select></label>'+
      '<label>Modalidade<select class="input" id="admin-discovery-city-kind">'+
        '<option value="professionals">Profissionais</option>'+
        '<option value="rides">Caronas</option>'+
        '<option value="stays">Hospedagens</option></select></label>'+
      '<label>UF<input class="input" id="admin-discovery-city-state" maxlength="2" value="RS"></label>'+
      '<label>Cidade<input class="input" id="admin-discovery-city-name" maxlength="120" placeholder="São Gabriel"></label>'+
      '<fieldset id="admin-discovery-city-actions" tabindex="-1"><legend>O que deseja fazer?</legend>'+
      '<label class="admin-option-row"><input type="radio" name="admin-discovery-city-action" value="disable" '+
       'data-reason="Modalidade suspensa preventivamente nesta cidade mediante revisão administrativa."> Suspender modalidade</label>'+
      '<label class="admin-option-row"><input type="radio" name="admin-discovery-city-action" value="enable" '+
       'data-reason="Disponibilidade da modalidade na cidade revisada antes da autorização administrativa."> Habilitar modalidade</label>'+
      '</fieldset>'+
      '<details><summary>Outro motivo (opcional)</summary><label for="admin-discovery-city-reason">Justificativa personalizada</label>'+
      '<textarea class="input" id="admin-discovery-city-reason" maxlength="240" rows="2"></textarea></details>'+
      '<button type="button" class="primary small" onclick="adminDiscoverySubmitCity()"'+
       (d.pending?' disabled':'')+'>Confirmar modalidade marcada</button>'+
      '</div></div>'+cityMatrix+'</section>';
  return '<section class="section"><div class="section-head"><div><h2>Revisão de anúncios</h2>'+
    '<p>Decisões reservadas ao superadministrador e auditadas no banco. Nenhum anúncio é aprovado automaticamente.</p>'+
    '</div><button class="secondary small" type="button" onclick="adminDiscoveryLoad()"'+
      (d.pending?' disabled':'')+'>Atualizar fila</button></div>'+
    '<p class="tiny muted">Confira a veracidade do anúncio e as obrigações aplicáveis antes de aprovar. Fotos públicas não substituem documentação.</p>'+
    '<div class="merchant-kpis" aria-label="Registros consultados de moderação">'+
      '<div class="kpi"><span class="label">Denúncias abertas</span><strong>'+(d.status==='ready'?d.reports.length:'—')+'</strong><small>Até 50 registros</small></div>'+
      '<div class="kpi"><span class="label">Aguardando revisão</span><strong>'+(d.status==='ready'?d.items.length:'—')+'</strong><small>Até 50 registros</small></div>'+
      '<div class="kpi"><span class="label">Publicados ou pausados</span><strong>'+(d.status==='ready'?d.live.length:'—')+'</strong><small>Até 100 registros</small></div></div>'+
    '<section class="card flat" style="margin-top:20px;padding:18px"><h3>Denúncias de anúncios</h3>'+
      (d.status==='ready'?reportCards:'<p role="status">Fila ainda não confirmada. Atualize para conferir.</p>')+'</section>'+
    '<section aria-label="Anúncios aguardando revisão"><h3>Anúncios aguardando revisão</h3>'+content+'</section>'+
    '<details class="card flat" style="margin-top:20px;padding:18px"><summary>Publicações e pausas</summary><p class="tiny muted">Até 100 anúncios recentes. A decisão exige justificativa e continua auditada no banco.</p>'+
      (d.status==='ready'?liveCards:'<p role="status">Publicações ainda não confirmadas.</p>')+'</details>'+
    '<details class="card flat"><summary>Configuração de cidades e modalidades</summary>'+cityControls+'</details>'+
    '<details class="card flat"'+(d.readinessStatus!=='idle'?' open':'')+'><summary>Diagnóstico técnico e infraestrutura</summary>'+readinessCard+'</details></section>';
}
async function adminDiscoveryChangeLive(id,next){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending||
     !/^[0-9a-f-]{36}$/.test(String(id||''))||!['paused','published'].includes(next))return;
  const current=adminDiscoveryDesk.live.find(x=>x.id===id);
  if(!current||current.status===(next==='paused'?'paused':'published')||
     (next==='paused'&&current.status!=='published')||
     (next==='published'&&(current.status!=='paused'||current.city_vertical_enabled!==true)))return;
  const note=adminDiscoverySelectedReason('admin-discovery-live-reason-'+id,
    next,'admin-discovery-live-custom-'+id);
  if(note===null)return;
  const d=adminDiscoveryDesk;d.pending=true;
  try{
    const {error}=await adminRuntime.client.rpc('discovery_transition_listing',{
      p_listing_id:id,p_next_status:next,p_reason:note
    });
    if(error)throw error;
    toast(next==='paused'?'Publicação suspensa.':'Anúncio reativado após conferência.');
    d.pending=false;await adminDiscoveryLoad();
  }catch(e){
    d.pending=false;
    toast('Não foi possível confirmar a alteração. Confira situação e requisitos.');
  }
}

async function adminDiscoverySuspendReportedListing(id,selectedReportId=null){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending||
     !/^[0-9a-f-]{36}$/.test(String(id||''))||
     !adminDiscoveryDesk.reports.some(x=>x.listing_id===id&&x.listing_status==='published'))return;
  const report=adminDiscoveryDesk.reports.find(x=>x.listing_id===id&&
    x.listing_status==='published'&&(selectedReportId===null||Number(x.id)===selectedReportId));
  if(!report)return;
  const reportId=Number(report.id);
  if(!Number.isSafeInteger(reportId)||reportId<=0)return;
  const note=adminDiscoverySelectedReason('admin-discovery-report-action-'+reportId,
    'paused','admin-discovery-report-custom-'+reportId);
  if(note===null)return;
  const d=adminDiscoveryDesk;d.pending=true;
  try{
    const {error}=await adminRuntime.client.rpc('discovery_transition_listing',{
      p_listing_id:id,p_next_status:'paused',p_reason:note
    });
    if(error)throw error;
    toast('Anúncio suspenso; a denúncia continua aberta para análise.');
    d.pending=false;await adminDiscoveryLoad();
  }catch(e){
    d.pending=false;toast('Não foi possível suspender o anúncio. Confira a situação atual.');
  }
}

async function adminDiscoveryReviewReport(id,status){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending||
     !Number.isSafeInteger(id)||id<=0||!['resolved','dismissed'].includes(status)||
     !adminDiscoveryDesk.reports.some(x=>Number(x.id)===id))return;
  const value=adminDiscoverySelectedReason('admin-discovery-report-action-'+id,
    status,'admin-discovery-report-custom-'+id,500);
  if(value===null)return;
  const d=adminDiscoveryDesk;d.pending=true;
  try{
    const {error}=await adminRuntime.client.rpc('discovery_review_report',{
      p_report_id:id,p_status:status,p_note:value
    });
    if(error)throw error;
    toast('Denúncia analisada e registrada.');
    d.pending=false;
    await adminDiscoveryLoad();
  }catch(e){
    d.pending=false;
    toast('Não foi possível registrar a decisão; tente novamente.');
  }
}

async function adminDiscoveryDecision(id,status){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||adminDiscoveryDesk.pending||
     !['published','rejected'].includes(status)||!/^[0-9a-f-]{36}$/.test(String(id||'')))return;
  const entry=adminDiscoveryDesk.items.find(x=>x.id===id&&x.status==='review');
  if(!entry||status==='published'&&entry.city_vertical_enabled!==true)return;
  const reason=adminDiscoverySelectedReason('admin-discovery-decision-'+id,status,
    'admin-discovery-reason-'+id);
  if(reason===null)return;
  if(status==='published'&&document.getElementById('admin-discovery-proof-'+id)?.checked!==true)
    return toast('Marque a conferência de documentos e informações antes de aprovar.');
  const d=adminDiscoveryDesk;d.pending=true;
  try{
    const {error}=await adminRuntime.client.rpc('discovery_transition_listing',{
      p_listing_id:id,p_next_status:status,p_reason:reason
    });
    if(error)throw error;
    toast(status==='published'?'Anúncio aprovado.':'Anúncio devolvido ao anunciante.');
    d.pending=false;
    await adminDiscoveryLoad();
  }catch(e){
    d.pending=false;
    toast('Não foi possível confirmar esta decisão. Confira as condições de publicação e tente novamente.');
  }
}


async function adminDiscoveryDocuments(id){
  if(!adminReady()||adminCurrentRole()!=='superadmin'||
     !/^[0-9a-f-]{36}$/.test(String(id||''))||adminDiscoveryDesk.documentPending||
     !adminDiscoveryDesk.items.some(x=>x.id===id&&x.status==='review'))return;
  const d=adminDiscoveryDesk;
  d.documentPending=id;d.documents[id]=null;render();
  try{
    const client=adminRuntime.client;
    const result=await client.from('discovery_documents')
      .select('id,kind,object_path').eq('listing_id',id).limit(20);
    if(result.error||!Array.isArray(result.data))throw Error('PRIVATE_DOCUMENT_LOOKUP_FAILED');
    const allowed=String(CHAMA_BACKEND.url||'').replace(/\/+$/,'')+
      '/storage/v1/object/sign/tamao-discovery-documents/';
    const links=[];
    for(const doc of result.data){
      const key=String(doc.object_path||'');
      if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|jpeg|png|webp)$/.test(key))throw Error('UNSAFE_DOCUMENT_PATH');
      const signed=await client.storage.from('tamao-discovery-documents').createSignedUrl(key,90,{download:true});
      if(signed.error||typeof signed.data?.signedUrl!=='string'||
         !signed.data.signedUrl.startsWith(allowed))throw Error('UNSAFE_DOCUMENT_LINK');
      links.push({kind:String(doc.kind||'de verificação'),signedUrl:signed.data.signedUrl});
    }
    d.documents[id]=links;
  }catch(e){
    delete d.documents[id];
    toast('Não foi possível abrir os comprovantes privados. Verifique as permissões e tente novamente.');
  }
  d.documentPending=null;
  if(adminRuntime.section==='discovery')render();
}

const ADMIN_SECTION_ROLES={
  overview:new Set(['superadmin','readonly','operations','finance','support','compliance']),
  testcenter:new Set(['superadmin']),
  orders:new Set(['superadmin','operations','finance','support']),
  customers:new Set(['superadmin','operations','finance','support']),
  partners:new Set(['superadmin','operations','compliance']),
  growth:new Set(['superadmin','operations','compliance']),
  prospects:new Set(['superadmin','operations','compliance']),
  enablement:new Set(['superadmin','operations','compliance']),
  catalog:new Set(['superadmin','operations']),
  finance:new Set(['superadmin','finance']),
  ads:new Set(['superadmin','operations','compliance','finance']),
  alerts:new Set(['superadmin','readonly','operations','finance','support','compliance']),
  incidents:new Set(['superadmin','readonly','operations','finance','support','compliance']),
  audit:new Set(['superadmin','readonly','operations','finance','support','compliance']),
  system:new Set(['superadmin','readonly','operations']),
  activations:new Set(['superadmin','operations']),
  discovery:new Set(['superadmin'])
};
function adminRoleCanSection(section,role=adminCurrentRole()){
  return ADMIN_SECTION_ROLES[String(section)]?.has(String(role))===true;
}
function adminFirstSectionForRole(role=adminCurrentRole()){
  return ['overview','orders','customers','partners','prospects','enablement','catalog','finance','alerts','incidents','audit','system']
    .find(section=>adminRoleCanSection(section,role))||'overview';
}

function adminSectionMeta(section=adminRuntime.section){
  // Pedidos e atendimento são tarefas distintas, ainda que compartilhem
  // as permissões e a leitura protegida do mesmo módulo operacional.
  if(section==='orders'&&adminOrdersWorkspaceTab==='support')return {
    kicker:'CENTRAL DE ATENDIMENTO',title:'Atendimento',
    description:'Acompanhe solicitações, relatos e retornos dos participantes com a conta Admin autorizada.'
  };
  return ({
    overview:{kicker:'CENTRAL DE COMANDO',title:'Visão geral',description:'Saúde do negócio, prioridades e decisões que exigem atenção agora.'},
    testcenter:{kicker:'ACESSO À PLATAFORMA',title:'Áreas oficiais',description:'Navegue pelas páginas reais do TAMÃO e gerencie participantes com as ferramentas do Admin.'},
    orders:{kicker:'OPERAÇÃO EM TEMPO REAL',title:'Pedidos',description:'Acompanhe aceite, risco, entrega, suporte e intervenções auditadas.'},
    customers:{kicker:'RELACIONAMENTO',title:'Clientes',description:'Visão operacional dos clientes recentes e acesso rápido ao histórico 360°.'},
    partners:{kicker:'REDE DE REVENDA',title:'Revendas',description:'Veja cadastros, documentos e o que falta para cada revenda começar a atender.'},
    growth:{kicker:'CLIENTES E BENEFÍCIOS',title:'Crescimento',description:'Captação de clientes, indicações, cupons e ações de relacionamento num lugar separado das revendas.'},
    prospects:{kicker:'EXPANSÃO NACIONAL',title:'Prospectos',description:'Demanda por município e revendas GLP da fonte oficial ANP.'},
    enablement:{kicker:'HABILITAÇÃO OPERACIONAL',title:'Central de habilitação',description:'Requisitos comprovados de cada revenda, seus bloqueios e próximas ações.'},
    catalog:{kicker:'OFERTA DA PLATAFORMA',title:'Catálogo',description:'Categorias, produtos e governança da oferta disponível na plataforma.'},
    finance:{kicker:'CONTROLADORIA',title:'Financeiro',description:'Consulte pagamentos, cobranças, reembolsos e valores pendentes de conferência.'},
    ads:{kicker:'TAMÃO ADS',title:'Publicidade',description:'Gerencie anunciantes, campanhas e pagamentos, sem precisar cadastrar uma revenda.'},
    alerts:{kicker:'ATENÇÃO OPERACIONAL',title:'Central de alertas',description:'Sinais oficiais reunidos com horário de verificação, responsáveis e acesso às áreas de tratamento.'},
    incidents:{kicker:'CONFIABILIDADE',title:'Incidentes',description:'Severidade, resposta, MTTA/MTTR e resolução auditável dos eventos operacionais.'},
    audit:{kicker:'GOVERNANÇA',title:'Auditoria',description:'Trilha forense das decisões administrativas e mudanças sensíveis da plataforma.'},
    system:{kicker:'SEGURANÇA & PLATAFORMA',title:'Sistema',description:'Saúde técnica, portais, PSP, RBAC e controles estruturais do ambiente.'},
    activations:{kicker:'DECISÕES E CONTROLES',title:'Ativações estratégicas',description:'Campanhas, benefícios, patrocínios, avisos e pagamentos em uma só consulta.'},
    discovery:{kicker:'MODERAÇÃO',title:'Anúncios e revisões',description:'Análise de profissionais, caronas e hospedagens, com decisões auditadas.'}
  })[String(section||'overview')]||{kicker:'CONTROL PLANE',title:'Administração',description:'Controle operacional do TAMÃO.'};
}
function adminRelativeTime(value){
  if(!value)return 'sem sincronização';
  const ms=Date.now()-Date.parse(value);
  // Invalid or implausible future timestamps cannot certify fresh financial data.
  if(!Number.isFinite(ms)||ms< -60000)return 'horário não confirmado';
  const abs=Math.max(0,ms);
  if(abs<45000)return 'agora';
  const min=Math.round(abs/60000);
  if(min<60)return 'há '+min+' min';
  const hours=Math.round(min/60);
  if(hours<24)return 'há '+hours+' h';
  const days=Math.round(hours/24);
  return 'há '+days+' d';
}
function adminNavIcon(id){
  const paths={
    overview:'<path d="M4 12a8 8 0 1 1 16 0v7a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-7Z"/><path d="M8 11h8"/>',
    testcenter:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m8 12 3 3 5-6"/>',
    orders:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    customers:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    prospects:'<path d="M3 4h18v16H3zM7 9h4M7 13h8M7 17h10"/>',
    partners:'<path d="M8 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm8 0a4 4 0 1 0-4-4"/><path d="M1 21a7 7 0 0 1 14 0M14 15a7 7 0 0 1 9 6"/>',
    growth:'<path d="M3 20V12h5v8M10 20V8h5v12M17 20V4h4v16"/><path d="M2 21h20"/>',
    enablement:'<path d="M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7l8-4Z"/><path d="m8 12 3 3 5-6"/>',
    catalog:'<path d="M4 6h16v14H4z"/><path d="M8 6V3h8v3M8 11h8M8 15h5"/>',
    finance:'<path d="M4 7h16v13H4z"/><path d="M7 4h10M8 11h8M8 15h5"/><circle cx="17" cy="16" r="1"/>',
    ads:'<path d="M3 11v2l13 5V6L3 11Z"/><path d="M16 8h3M16 16h3M6 15l2 5h3l-2-4"/>',
    alerts:'<path d="M4 4h16v15H4zM8 9h8M8 13h5"/><path d="M8 22h8"/>',
    incidents:'<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
    audit:'<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h5M8 16h4"/><circle cx="17" cy="16" r="2.5"/>',
    activations:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    system:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.1A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.38.3.6.65.6 1v.4h1v4h-1v.1c0 .2-.2.4-.6.5Z"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(paths[id]||paths.overview)+'</svg>';
}
function adminOperationModeLabel(mode){
  return ({
    PRELAUNCH:'CONFIGURAÇÃO',
    PILOT:'OPERAÇÃO ATIVA',
    LIVE:'PLATAFORMA ATIVA',
    PAUSED:'OPERAÇÃO PAUSADA'
  })[String(mode||'').toUpperCase()]||String(mode||'—').toUpperCase();
}
function adminReadinessStateLabel(state){
  return ({
    READY:'PRONTO',
    READY_WITH_WARNINGS:'ATENÇÃO',
    BLOCKED_SECURITY:'BLOQUEADO'
  })[String(state||'').toUpperCase()]||String(state||'—').toUpperCase();
}
// Read-only freshness indicator: never use a local clock as proof of payment,
// order status or commercial authorization.
function adminDataSyncState(value,now=Date.now()){
 const time=Date.parse(String(value||''));
 if(!Number.isFinite(time)||time>now+60000)return {fresh:false,label:'Sem sincronização confirmada'};
 const age=Math.max(0,now-time);
 const relative=adminRelativeTime(value);
 return {fresh:age<=600000,label:age<=600000?relative:'Desatualizado • '+relative};
}
function adminOperationalStrip(d){
  const readiness=d.launchReadiness||{};
  const mode=String(readiness.operationMode||(readiness.commerceEnabled===true?'LIVE':'UNKNOWN')).toUpperCase();
  const blockers=Array.isArray(readiness.securityBlockers)?readiness.securityBlockers.length:null;
  const warnings=Array.isArray(readiness.unresolvedWarnings)?readiness.unresolvedWarnings.length:null;
  const incidents=Array.isArray(d.incidents)?d.incidents.filter(x=>x.status!=='resolved').length:null;
  const billing=d.merchantBilling||{};
  const ingress=billing.paymentIngress||{};
  const e2e=adminBillingE2EState(d);
  const provider=adminBillingProviderName(ingress.activeBillingProvider||adminRuntime.providerHealth?.provider);
  const providerState=e2e.validated?'integração verificada':adminRuntime.providerHealth?.ok===true?'API acessível':ingress.livePspReady?'configurado':'pendente';
  // A live platform does not mean physical checkout is enabled. Show the
  // independent server-side commerce gate, never infer sales from mode=LIVE.
  const platformLabel=mode==='UNKNOWN'?'PLATAFORMA NÃO VERIFICADA':adminOperationModeLabel(mode);
  const checkoutLabel=readiness.commerceEnabled===true?'COMÉRCIO HABILITADO':
    readiness.commerceEnabled===false?'PEDIDOS NÃO HABILITADOS':'COMÉRCIO NÃO VERIFICADO';
  const operationLabel=['LIVE','PILOT'].includes(mode)?checkoutLabel:platformLabel;
  const sync=adminDataSyncState(adminRuntime.lastSyncAt);
  const tone=blockers>0?'danger':
    warnings>0||blockers===null||warnings===null||readiness.commerceEnabled!==true||!sync.fresh?'warning':'good';
  return '<div class="admin-ops-strip '+tone+(sync.fresh?'':' admin-ops-stale')+'">'+
    '<div class="admin-ops-primary"><span class="admin-live-dot"></span><div><small>'+esc(platformLabel)+'</small><strong>'+esc(operationLabel)+'</strong></div></div>'+
    '<div class="admin-ops-item"><small>Prontidão</small><strong>'+(blockers===null||warnings===null?'não verificada':blockers?blockers+' bloqueio(s)':warnings?warnings+' pendência(s)':'sem bloqueios')+'</strong></div>'+
    '<div class="admin-ops-item"><small>PSP</small><strong>'+esc(provider)+' • '+esc(providerState)+'</strong></div>'+
    '<div class="admin-ops-item"><small>Incidentes</small><strong>'+(incidents===null?'não verificados':incidents+' aberto(s)')+'</strong></div>'+
    '<div class="admin-ops-item admin-ops-sync"><small>Última atualização</small><strong>'+esc(sync.label)+'</strong></div>'+
  '</div>';
}
function adminExecutiveKpi({icon,label,value,detail='',tone='neutral'}){
  return '<article class="admin-exec-kpi '+esc(tone)+'"><span class="admin-exec-icon" aria-hidden="true">'+esc(icon)+'</span><div><small>'+esc(label)+'</small><strong>'+value+'</strong>'+(detail?'<p>'+esc(detail)+'</p>':'')+'</div></article>';
}
// Optional read-only activations desk. Never block login or other admin tabs.
// Keep the existing version-pinned URLs and authorization gates. Bound only
// the static download: no account data, financial action or automatic retry.
function adminAppendDeferredModule(script,reject){
  const loaded=script.onload,failed=script.onerror;
  let settled=false,timer;
  function finish(callback,remove=false){
    if(settled)return;
    settled=true;
    clearTimeout(timer);
    if(remove)script.remove?.();
    callback();
  }
  script.onload=()=>finish(loaded);
  script.onerror=()=>finish(failed,true);
  timer=setTimeout(()=>finish(()=>reject(new Error('O carregamento demorou demais. Verifique a conexão e tente novamente.')),true),20000);
  try{document.head.appendChild(script);}catch{finish(failed,true);}
}
const adminActivationModuleUrl=(()=>{
  try{
    const script=document.currentScript;
    if(!script?.src)return null;
    const parent=new URL(script.src,document.baseURI);
    if(parent.origin!==location.origin||!parent.pathname.endsWith('/js/admin.js'))return null;
    const sibling=new URL('admin-activations.js',parent);
    sibling.search=parent.search; // match the exact release revision
    return sibling.href;
  }catch{return null}
})();
let adminActivationModulePromise=null;
let adminActivationModuleError=null;
async function adminActivationLoadOnDemand(){
  if(!adminReady()||!adminRoleCanSection('activations'))return null;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(typeof adminActivationLoad!=='function'||typeof adminActivationDeskView!=='function'){
    if(!adminActivationModulePromise){
      adminActivationModuleError=null;
      adminActivationModulePromise=new Promise((resolve,reject)=>{
        if(!adminActivationModuleUrl){
          reject(new Error('Módulo de ativações não configurado nesta publicação.'));
          return;
        }
        const script=document.createElement('script');
        script.src=adminActivationModuleUrl;
        script.async=true;
        script.onload=()=>{
          if(typeof adminActivationLoad==='function'&&typeof adminActivationDeskView==='function')
            resolve(true);
          else reject(new Error('A Central de Ativações não inicializou corretamente.'));
        };
        script.onerror=()=>reject(new Error('Não foi possível carregar a Central de Ativações. Verifique a conexão.'));
        adminAppendDeferredModule(script,reject);
      }).catch(error=>{
        adminActivationModuleError=String(error?.message||'Erro ao carregar a Central de Ativações.');
        throw error;
      }).finally(()=>{adminActivationModulePromise=null});
    }
    try{await adminActivationModulePromise}
    catch(error){
      if(adminRuntime.section==='activations')render();
      return null;
    }
  }
  if(!adminReady()||adminRuntime.section!=='activations'||!adminRoleCanSection('activations')
    ||String(adminRuntime.session?.user?.id||'')!==actor)return null;
  adminActivationModuleError=null;
  render();
  return adminActivationLoad();
}
function adminActivationsFallbackView(){
  if(adminActivationModuleError)return '<section class="section"><div class="notice danger">'+
    '<strong>Central de Ativações indisponível.</strong> '+esc(adminActivationModuleError)+
    '</div><button type="button" class="secondary" onclick="adminActivationLoadOnDemand()">'+
    'Tentar novamente</button></section>';
  return '<section class="section"><p class="muted" role="status">'+
    'Carregando Central de Ativações…</p></section>';
}

// Split release bundle: city intelligence, prospects and enablement are
// evaluated only after an authenticated role selects the corresponding tab.
// Development uses the original single file, so the loader is a no-op there.
const adminExpansionModuleUrl=(()=>{
  try{
    const script=document.currentScript;
    if(!script?.src)return null;
    const parent=new URL(script.src,document.baseURI);
    if(parent.origin!==location.origin||!parent.pathname.endsWith('/js/admin.js'))return null;
    const part=new URL('admin-expansion.js',parent);
    part.search=parent.search; // exact SHA of the parent administrative code
    return part.href;
  }catch{return null}
})();
let adminExpansionModulePromise=null;
let adminExpansionModuleError=null;
async function adminExpansionLoadOnDemand(){
  const selected=String(adminRuntime.section||'');
  if(!['prospects','enablement'].includes(selected)||!adminReady()||!adminRoleCanSection(selected))return null;
  const actor=String(adminRuntime.session?.user?.id||'');
  const available=()=>typeof adminProspectsSection==='function'
    &&typeof adminEnablementSection==='function'
    &&typeof adminLoadProspects==='function'
    &&typeof adminLoadEnablement==='function';
  if(!available()){
    if(!adminExpansionModulePromise){
      adminExpansionModuleError=null;
      adminExpansionModulePromise=new Promise((resolve,reject)=>{
        if(!adminExpansionModuleUrl){
          reject(new Error('O módulo de expansão não está configurado nesta versão.'));
          return;
        }
        const script=document.createElement('script');
        script.src=adminExpansionModuleUrl;
        script.async=true;
        script.onload=()=>available()
          ?resolve(true)
          :reject(new Error('O módulo de expansão não inicializou corretamente.'));
        script.onerror=()=>reject(new Error('Falha ao carregar dados de expansão. Verifique sua conexão.'));
        adminAppendDeferredModule(script,reject);
      }).catch(error=>{
        adminExpansionModuleError=String(error?.message||'Não foi possível carregar a área.');
        throw error;
      }).finally(()=>{adminExpansionModulePromise=null});
    }
    try{await adminExpansionModulePromise}
    catch{
      if(['prospects','enablement'].includes(adminRuntime.section))render();
      return null;
    }
  }
  if(!adminReady()||String(adminRuntime.session?.user?.id||'')!==actor
    ||!adminRoleCanSection(adminRuntime.section)
    ||!['prospects','enablement'].includes(adminRuntime.section))return null;
  adminExpansionModuleError=null;
  render();
  if(adminRuntime.section==='enablement')return adminLoadEnablement();
  // Keep the existing three independent server-side prospect reads.
  adminLoadProspects().catch(()=>{});
  adminLoadExpansionRadar().catch(()=>{});
  return adminLoadCityHistory();
}
function adminExpansionFallbackView(){
  if(adminExpansionModuleError)return '<section class="section"><div class="notice danger">'+
    esc(adminExpansionModuleError)+'</div><button type="button" class="secondary"'+
    ' onclick="adminExpansionLoadOnDemand()">Tentar novamente</button></section>';
  return '<section class="section"><p class="muted" role="status">'+
    'Carregando dados de cidades e revendas…</p></section>';
}

// Privileged owner finance utilities are a deferred classic-script chunk of
// the one canonical acquisition source. No automatic payments or releases.
const adminOwnerFinanceModuleUrl=(()=>{
  try{
    const script=document.currentScript;
    if(!script?.src)return null;
    const parent=new URL(script.src,document.baseURI);
    if(parent.origin!==location.origin||!parent.pathname.endsWith('/js/admin.js'))return null;
    const next=new URL('admin-owner-finance.js',parent);
    next.search=parent.search;
    return next.href;
  }catch{return null}
})();
let adminOwnerFinanceModulePromise=null;
let adminOwnerFinanceModuleError=null;
async function adminOwnerFinanceLoadOnDemand(){
  if(!adminReady()||adminRuntime.section!=='growth'
    ||!adminRoleCanSection('growth')||adminCurrentRole()!=='superadmin')return null;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(typeof adminOwnerFinanceWorkspaceSection!=='function'){
    if(!adminOwnerFinanceModulePromise){
      adminOwnerFinanceModuleError=null;
      adminOwnerFinanceModulePromise=new Promise((resolve,reject)=>{
        if(!adminOwnerFinanceModuleUrl){
          reject(new Error('Gestão financeira não está configurada nesta publicação.'));
          return;
        }
        const script=document.createElement('script');
        script.src=adminOwnerFinanceModuleUrl;
        script.async=true;
        script.onload=()=>typeof adminOwnerFinanceWorkspaceSection==='function'
          ?resolve(true)
          :reject(new Error('A gestão financeira não inicializou corretamente.'));
        script.onerror=()=>reject(new Error('Não foi possível carregar a gestão financeira. Verifique a conexão.'));
        adminAppendDeferredModule(script,reject);
      }).catch(error=>{
        adminOwnerFinanceModuleError=String(error?.message||'Erro ao carregar recursos de gestão.');
        throw error;
      }).finally(()=>{adminOwnerFinanceModulePromise=null});
    }
    try{await adminOwnerFinanceModulePromise}
    catch{
      if(adminRuntime.section==='growth')render();
      return null;
    }
  }
  if(!adminReady()||adminRuntime.section!=='growth'
    ||adminCurrentRole()!=='superadmin'||!adminRoleCanSection('growth')
    ||String(adminRuntime.session?.user?.id||'')!==actor)return null;
  adminOwnerFinanceModuleError=null;
  render();
  return true;
}
function adminOwnerFinanceFallbackView(){
  if(adminCurrentRole()!=='superadmin'||adminRuntime.section!=='growth')return '';
  if(adminOwnerFinanceModuleError)return '<section class="section"><div class="notice danger">'+
    esc(adminOwnerFinanceModuleError)+'</div><button type="button" class="secondary"'+
    ' onclick="adminOwnerFinanceLoadOnDemand()">Tentar novamente</button></section>';
  return '<section class="section"><p class="muted" role="status">'+
    'Carregando ferramentas de gestão financeira…</p></section>';
}

// V1.1033 — payout executor is a deferred, superadmin-only finance module.
const adminNetworkPayoutModuleUrl=(()=>{
  try{
    const script=document.currentScript;
    if(!script?.src)return null;
    const original=new URL(script.src,document.baseURI);
    if(original.origin!==location.origin||!original.pathname.endsWith('/js/admin.js'))return null;
    const next=new URL('admin-network-payout.js',original);
    next.search=original.search;
    return next.href;
  }catch{return null}
})();
let adminNetworkPayoutModulePromise=null;
let adminNetworkPayoutModuleError=null;
async function adminNetworkPayoutLoadOnDemand(){
  if(!adminReady()||adminRuntime.section!=='growth'||
    !adminRoleCanSection('growth')||adminCurrentRole()!=='superadmin')return;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(typeof globalThis.adminNetworkPayoutPanel!=='function'){
    if(!adminNetworkPayoutModulePromise){
      adminNetworkPayoutModulePromise=new Promise((resolve,reject)=>{
        if(!adminNetworkPayoutModuleUrl){
          reject(Error('Módulo financeiro indisponível nesta publicação.'));return;
        }
        const script=document.createElement('script');
        script.src=adminNetworkPayoutModuleUrl;script.async=true;
        script.onload=()=>typeof globalThis.adminNetworkPayoutPanel==='function'
          ?resolve(true):reject(Error('A central de saques não inicializou.'));
        script.onerror=()=>reject(Error('Não foi possível carregar a central de saques.'));
        adminAppendDeferredModule(script,reject);
      }).finally(()=>{adminNetworkPayoutModulePromise=null});
    }
    try{await adminNetworkPayoutModulePromise}
    catch(e){adminNetworkPayoutModuleError=String(e?.message||e);render();return;}
  }
  if(!adminReady()||adminRuntime.section!=='growth'||
    adminCurrentRole()!=='superadmin'||actor!==String(adminRuntime.session?.user?.id||''))return;
  adminNetworkPayoutModuleError=null;render();
  if(typeof globalThis.adminNetworkPayoutRefresh==='function')
    await globalThis.adminNetworkPayoutRefresh();
}
function adminNetworkPayoutFallbackView(){
  if(adminCurrentRole()!=='superadmin')return '';
  return '<section class="section"><div class="card flat"><h3>Execução segura de saques da Rede</h3>'+
   '<p class="tiny muted">Fluxo com identificação, reserva, autorização por Pix, assinatura do provedor e comprovação bancária independente. Nenhum envio é automático.</p>'+
   (adminNetworkPayoutModuleError?'<p class="notice danger">'+esc(adminNetworkPayoutModuleError)+'</p>':'')+
   '<button class="secondary small" type="button" onclick="adminNetworkPayoutLoadOnDemand()">Abrir central de saques</button></div></section>';
}

// V1.1160 — a identidade jurídica agora tem uma área PRÓPRIA no Financeiro,
// sem depender da Rede, da fila de saques ou de qualquer Pix.
// O módulo nunca é carregado nos portais Cliente ou Parceiro.
const adminOperatorFinanceModuleUrl=(()=>{
  if(!adminNetworkPayoutModuleUrl)return null;
  const source=new URL(adminNetworkPayoutModuleUrl);
  const moduleUrl=new URL('admin-operator-transition.js',source);
  moduleUrl.search=source.search; // cache-busting version same as canonical Admin
  return moduleUrl.href;
})();
let adminOperatorFinanceModulePromise=null;
let adminOperatorFinanceModuleError=null;
async function adminOperatorFinanceLoadOnDemand(){
  if(!adminReady()||adminRuntime.section!=='finance'||
     adminFinanceWorkspaceCurrent()!=='operator'||
     adminCurrentRole()!=='superadmin')return;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(typeof globalThis.adminOperatorPanel!=='function'){
    if(!adminOperatorFinanceModulePromise){
      adminOperatorFinanceModulePromise=new Promise((resolve,reject)=>{
        if(!adminOperatorFinanceModuleUrl){
          reject(Error('Assistente PJ não está disponível nesta publicação.'));return;
        }
        const script=document.createElement('script');
        script.src=adminOperatorFinanceModuleUrl;script.async=true;
        script.onload=()=>typeof globalThis.adminOperatorPanel==='function'
          ?resolve(true):reject(Error('O assistente PJ não inicializou.'));
        script.onerror=()=>reject(Error('Não foi possível abrir o assistente PJ.'));
        adminAppendDeferredModule(script,reject);
      }).finally(()=>{adminOperatorFinanceModulePromise=null});
    }
    try{await adminOperatorFinanceModulePromise}
    catch(e){adminOperatorFinanceModuleError=String(e?.message||e);render();return}
  }
  if(!adminReady()||adminRuntime.section!=='finance'||
     adminFinanceWorkspaceCurrent()!=='operator'||
     adminCurrentRole()!=='superadmin'||
     actor!==String(adminRuntime.session?.user?.id||''))return;
  adminOperatorFinanceModuleError=null;render();
  if(typeof globalThis.adminOperatorRefresh==='function')
    await globalThis.adminOperatorRefresh();
}
function adminOperatorFinanceView(){
  if(!adminReady()||adminRuntime.section!=='finance'||
     adminCurrentRole()!=='superadmin')return '';
  if(typeof globalThis.adminOperatorPanel==='function')
    return globalThis.adminOperatorPanel();
  return '<section class="section admin-operator-pj">'+
    '<div class="section-head"><div><span class="section-kicker">ADMIN • EMPRESA</span>'+
    '<h3>Preparar o TAMÃO para CNPJ</h3>'+
    '<p>Cadastro empresarial, 12 conferências e virada formal. Sua operação atual em pessoa física permanece preservada.</p></div></div>'+
    (adminOperatorFinanceModuleError?'<p class="notice danger">'+
       esc(adminOperatorFinanceModuleError)+'</p>':'')+
    '<button type="button" class="primary small" onclick="adminOperatorFinanceLoadOnDemand()">'+
    'Abrir preparação de empresa</button></section>';
}
globalThis.adminOperatorFinanceLoadOnDemand=adminOperatorFinanceLoadOnDemand;

// Official areas and support links are optional, superadmin-only UI.
let adminOfficialAreasLoading=null,adminOfficialAreasError='';
function adminOfficialAreasAllowed(){
  return adminReady()&&adminRuntime.section==='testcenter'&&adminCurrentRole()==='superadmin'&&adminRoleCanSection('testcenter');
}
async function adminOfficialAreasLoad(){
  if(!adminOfficialAreasAllowed())return false;
  if(typeof adminTestCenterView==='function'&&typeof adminSupportHubSearch==='function')return true;
  if(!adminOfficialAreasLoading){
    adminOfficialAreasError='';
    adminOfficialAreasLoading=new Promise((resolve,reject)=>{
      if(!adminActivationModuleUrl){reject(Error('Módulo indisponível nesta publicação.'));return;}
      const url=new URL('admin-test-center.js',adminActivationModuleUrl);
      url.search=new URL(adminActivationModuleUrl).search;
      const tag=document.createElement('script');
      tag.src=url.href;tag.async=true;
      tag.onload=()=>{
        if(typeof adminTestCenterView==='function'&&typeof adminSupportHubSearch==='function')resolve(true);
        else{tag.remove?.();reject(Error('Não foi possível inicializar as áreas oficiais.'));}
      };
      tag.onerror=()=>reject(Error('Não foi possível carregar as áreas oficiais.'));
      adminAppendDeferredModule(tag,reject);
    }).catch(error=>{
      adminOfficialAreasError=String(error?.message||error);
      return false;
    }).finally(()=>{
      adminOfficialAreasLoading=null;
      if(adminOfficialAreasAllowed())render();
    });
  }
  return adminOfficialAreasLoading;
}
function adminOfficialAreasView(){
  if(!adminOfficialAreasAllowed())return '';
  if(typeof adminTestCenterView==='function'&&typeof adminSupportHubSearch==='function')return adminTestCenterView();
  if(adminOfficialAreasError)return '<section class="section"><p class="notice danger">'+esc(adminOfficialAreasError)+'</p><button type="button" class="secondary" onclick="adminOfficialAreasLoad()">Tentar novamente</button></section>';
  if(!adminOfficialAreasLoading)queueMicrotask(()=>adminOfficialAreasLoad());
  return '<section class="section"><p role="status" class="muted">Carregando áreas oficiais…</p></section>';
}

// Release builds defer the advanced operational views; canonical local source retains them.
let adminAdvancedViewsLoading=null,adminAdvancedViewsError='';
function adminAdvancedViewsAllowed(section=adminRuntime.section){
 return ['incidents','audit','catalog'].includes(section)&&section===adminRuntime.section&&adminReady()&&adminRoleCanSection(section);
}
function adminAdvancedViewRenderer(section){
 if(section==='incidents'&&typeof adminIncidentCenter==='function')return adminIncidentCenter;
 if(section==='audit'&&typeof adminAuditView==='function')return adminAuditView;
 if(section==='catalog'&&typeof adminProductRegistrySection==='function')return adminProductRegistrySection;
 return null;
}
function adminAdvancedViewsReady(){
 return ['incidents','audit','catalog'].every(section=>typeof adminAdvancedViewRenderer(section)==='function');
}
async function adminAdvancedViewsLoad(){
 if(!adminAdvancedViewsAllowed())return false;
 if(adminAdvancedViewsReady())return true;
 if(!adminAdvancedViewsLoading){
  adminAdvancedViewsError='';
  adminAdvancedViewsLoading=new Promise((resolve,reject)=>{
   if(!adminActivationModuleUrl){reject(Error('Módulo indisponível nesta publicação.'));return;}
   const url=new URL('admin-operational-views.js',adminActivationModuleUrl);
   url.search=new URL(adminActivationModuleUrl).search;
   const tag=document.createElement('script');
   tag.src=url.href;tag.async=true;
   tag.onload=()=>{if(adminAdvancedViewsReady())resolve(true);else{tag.remove?.();reject(Error('Não foi possível inicializar a área.'));}};
   tag.onerror=()=>reject(Error('Não foi possível carregar a área.'));
   adminAppendDeferredModule(tag,reject);
  }).catch(error=>{adminAdvancedViewsError=String(error?.message||error);return false;})
   .finally(()=>{adminAdvancedViewsLoading=null;if(adminAdvancedViewsAllowed())render();});
 }
 return adminAdvancedViewsLoading;
}
function adminAdvancedViewsRender(section,data){
 if(!adminAdvancedViewsAllowed(section))return '';
 const view=adminAdvancedViewRenderer(section);
 if(view)return view(data);
 if(adminAdvancedViewsError)return '<section class="section"><p class="notice danger">'+esc(adminAdvancedViewsError)+'</p><button type="button" class="secondary" onclick="adminAdvancedViewsLoad()">Tentar novamente</button></section>';
 if(!adminAdvancedViewsLoading)queueMicrotask(()=>adminAdvancedViewsLoad());
 return '<section class="section"><p role="status" class="muted">Carregando área administrativa…</p></section>';
}
// The protected financial test views are presentation-only deferred code.
let adminFinanceViewsLoading=null,adminFinanceViewsError='';
function adminFinanceViewsAllowed(){
 return adminReady()&&adminRuntime.section==='finance'&&adminCurrentRole()==='superadmin'&&adminRoleCanSection('finance')&&
  ['lab','homologation'].includes(adminFinanceWorkspaceCurrent());
}
function adminFinanceViewsReady(){
 return typeof adminFinanceLabView==='function'&&typeof adminFinanceHomologationView==='function'&&typeof adminFinanceRealPanel==='function';
}
async function adminFinanceViewsLoad(){
 if(!adminFinanceViewsAllowed())return false;
 if(adminFinanceViewsReady())return true;
 if(!adminFinanceViewsLoading){
  adminFinanceViewsError='';
  adminFinanceViewsLoading=new Promise((resolve,reject)=>{
   if(!adminActivationModuleUrl){reject(Error('Módulo indisponível nesta publicação.'));return;}
   const url=new URL('admin-finance-test-views.js',adminActivationModuleUrl);
   url.search=new URL(adminActivationModuleUrl).search;
   const tag=document.createElement('script');tag.src=url.href;tag.async=true;
   tag.onload=()=>{if(adminFinanceViewsReady())resolve(true);else{tag.remove?.();reject(Error('Não foi possível inicializar a área financeira.'));}};
   tag.onerror=()=>reject(Error('Não foi possível carregar a área financeira.'));
   adminAppendDeferredModule(tag,reject);
  }).catch(error=>{adminFinanceViewsError=String(error?.message||error);return false;})
   .finally(()=>{adminFinanceViewsLoading=null;if(adminFinanceViewsAllowed())render();});
 }
 return adminFinanceViewsLoading;
}
function adminFinanceDeferredView(){
 if(!adminFinanceViewsAllowed())return '<div class="notice">Área disponível ao administrador principal.</div>';
 if(adminFinanceViewsError)return '<section class="section"><p class="notice danger">'+esc(adminFinanceViewsError)+'</p><button type="button" class="secondary" onclick="adminFinanceViewsLoad()">Tentar novamente</button></section>';
 if(!adminFinanceViewsLoading)queueMicrotask(()=>adminFinanceViewsLoad());
 return '<section class="section"><p role="status" class="muted">Carregando área financeira…</p></section>';
}
// Commercial billing and Club reports are not needed for Admin entry.
let adminBillingViewsLoading=null,adminBillingViewsError='';
function adminBillingViewsAllowed(){
 return adminReady()&&adminRuntime.section==='finance'&&['superadmin','finance'].includes(adminCurrentRole())&&
  adminRoleCanSection('finance')&&['billing','policy'].includes(adminFinanceWorkspaceCurrent());
}
function adminBillingViewsReady(){
 return typeof adminMerchantBillingSection==='function'&&typeof adminMobilityBillingSection==='function'&&
  typeof adminClubeFinanceView==='function'&&typeof adminClubeReleaseReportsView==='function';
}
async function adminBillingViewsLoad(){
 if(!adminBillingViewsAllowed())return false;
 if(adminBillingViewsReady())return true;
 if(!adminBillingViewsLoading){
  adminBillingViewsError='';
  adminBillingViewsLoading=new Promise((resolve,reject)=>{
   if(!adminActivationModuleUrl){reject(Error('Módulo indisponível nesta publicação.'));return;}
   const url=new URL('admin-billing-club-views.js',adminActivationModuleUrl);
   url.search=new URL(adminActivationModuleUrl).search;
   const tag=document.createElement('script');tag.src=url.href;tag.async=true;
   tag.onload=()=>{if(adminBillingViewsReady())resolve(true);else{tag.remove?.();reject(Error('Não foi possível inicializar os relatórios.'));}};
   tag.onerror=()=>reject(Error('Não foi possível carregar os relatórios.'));
   adminAppendDeferredModule(tag,reject);
  }).catch(error=>{adminBillingViewsError=String(error?.message||error);return false;})
   .finally(()=>{adminBillingViewsLoading=null;if(adminBillingViewsAllowed())render();});
 }
 return adminBillingViewsLoading;
}
function adminBillingViewsPlaceholder(){
 if(!adminBillingViewsAllowed())return '<div class="notice">Área disponível aos perfis financeiros autorizados.</div>';
 if(adminBillingViewsError)return '<section class="section"><p role="alert" class="notice danger">'+esc(adminBillingViewsError)+'</p><button type="button" class="secondary" onclick="adminBillingViewsLoad()">Tentar novamente</button></section>';
 if(!adminBillingViewsLoading)queueMicrotask(()=>adminBillingViewsLoad());
 return '<section class="section"><p role="status" class="muted">Carregando relatórios financeiros…</p></section>';
}
let adminBusinessNavOpenGroup='';
let adminBusinessNavLastSection='';
let adminAdsWorkspaceTab='campaigns';
let adminIndependentAdsPane='campaigns';
// Independent Rede financial controls; do not mix with prelaunch CRM counts
// or the legacy illustrative 5%-merchant incentive.
let adminNetworkFeePackageState=null;
let adminNetworkFeePackageBusy=false;
async function adminNetworkFeePackageRefresh(){
  if(adminNetworkFeePackageBusy||!['superadmin','finance'].includes(adminCurrentRole()))return;
  adminNetworkFeePackageBusy=true;
  try{
    const result=await adminPerform('network-fee-package-status',{});
    if(result?.source!=='network_fee_package_admin_v1_1030'||
      result?.readOnly!==true||result?.payoutsEnabled!==false||
      result.payouts?.source!=='network_payout_overview_v1_1031'||
      result.payouts?.readOnly!==true||result.payouts?.payoutsEnabled!==false||
      result.payouts?.moneyMoved!==false||
      !Number.isSafeInteger(Number(result.payouts?.activeReservations))||
      !Number.isSafeInteger(Number(result.payouts?.reversalReviews))||
      result.conservation?.source!=='network_conservation_v1_1030'||
      result.conservation?.readOnly!==true||
      !Number.isSafeInteger(Number(result.conservation.violations)))
      throw Error('Conferência da Rede não validada pelo servidor');
    if(result.moduleAds?.source!=='network_module_ads_admin_v1_1042'||
      result.moduleAds.readOnly!==true||
      result.moduleAds.cashPayoutsEnabled!==false||
      typeof result.moduleAds.enabled!=='boolean'||
      !Number.isSafeInteger(result.moduleAds.inviterBps)||
      !Number.isSafeInteger(result.moduleAds.maturityDays)||
      !Number.isSafeInteger(result.moduleAds.validatedAwards)||
      !Number.isSafeInteger(result.moduleAds.reversedAwards))
      throw Error('Benefícios de publicidade ainda sem confirmação financeira');
    if(result.moduleDirect?.source!=='network_direct_admin_v1_1044'||
      result.moduleDirect.readOnly!==true||
      result.moduleDirect.cashPayoutsEnabled!==false||
      result.moduleDirect.moneyMoved!==false||
      !['mobility','club'].every(k=>{
        const m=result.moduleDirect.modules?.[k];
        return typeof m?.enabled==='boolean'&&
          ['inviterBps','maturityDays','validatedAwards','reversedAwards','validatedCents']
            .every(x=>Number.isSafeInteger(m[x])&&m[x]>=0);
      }))
      throw Error('Bonificações diretas ainda sem confirmação financeira.');
    if(result.celebra?.source!=='network_celebra_admin_v1_1046'||
       result.celebra.readOnly!==true||result.celebra.moneyMoved!==false||
       result.celebra.cashPayoutsEnabled!==false||
       !Array.isArray(result.celebra.items)||result.celebra.items.length!==2||
       !result.celebra.items.every(c=>typeof c.enabled==='boolean'&&
         ['extraBps','budgetLimitCents','spentCents','memberLimitCents',
           'validatedAwards','reversedAwards'].every(k=>
             Number.isSafeInteger(c[k])&&c[k]>=0)))
      throw Error('Campanhas especiais ainda sem verificação.');
    if(result.adsPool?.source!=='network_ads_pool_admin_v1_1154'||
       result.adsPool.readOnly!==true||result.adsPool.payoutsEnabled!==false||
       result.adsPool.poolBps!==1000||
       typeof result.adsPool.redemptionTermsApproved!=='boolean'||
       !Array.isArray(result.adsPool.sources)||
       !result.adsPool.sources.every(x=>Number.isSafeInteger(Number(x.receipts))&&
         Number.isSafeInteger(Number(x.poolMicrocents))&&
         Number.isSafeInteger(Number(x.heldForReview))&&
         Number.isSafeInteger(Number(x.heldMicrocents))))
      throw Error('O relatório do fundo de publicidade não foi validado.');
    adminNetworkFeePackageState=result;
  }catch(e){
    adminNetworkFeePackageState={error:String(e?.message||e)};
  }finally{adminNetworkFeePackageBusy=false;render();}
}
async function adminNetworkFeePackageToggle(enabled){
  if(adminCurrentRole()!=='superadmin'||adminNetworkFeePackageBusy)return;
  const status=adminNetworkFeePackageState;
  if(!status||status.error||status.conservation?.balanced!==true)
    return toast('Conclua primeiro a conferência dos valores da Rede.');
  const termsReference=enabled?
    String(document.getElementById('network-fee-terms-reference')?.value||'').trim():'';
  if(enabled&&(!/^[^<>]{12,160}$/.test(termsReference)))
    return toast('Informe a versão ou referência comprovada dos termos aprovados.');
  if(!confirm(enabled?
    'Ativar apenas futuras apurações de 10% dos pacotes de taxas? O saque continuará bloqueado.':
    'Suspender novas apurações de pacotes? Valores históricos serão preservados.'))return;
  adminNetworkFeePackageBusy=true;
  try{
    const x=await adminPerform('network-fee-package-set-enabled',{enabled,termsReference});
    if(x?.source!=='network_policy_v1_1030'||x?.accrualEnabled!==enabled||
       x?.payoutsEnabled!==false||x?.moneyMoved!==false)
      throw Error('A decisão não foi confirmada pelo servidor');
    toast(enabled?'Programa de apuração ativado; saques seguem desativados.':
      'Novas apurações suspensas; histórico preservado.');
  }catch(e){toast(String(e?.message||e))}
  finally{adminNetworkFeePackageBusy=false;await adminNetworkFeePackageRefresh();}
}

async function adminNetworkAdsPoolTermsToggle(approved){
  if(adminCurrentRole()!=='superadmin'||adminNetworkFeePackageBusy)return;
  const d=adminNetworkFeePackageState?.adsPool;
  if(d?.source!=='network_ads_pool_admin_v1_1154'||d.readOnly!==true||
     d.payoutsEnabled!==false)return toast('Conferência da publicidade indisponível.');
  const termsReference=approved?
    String(document.getElementById('network-ads-pool-terms-ref')?.value||'').trim():'';
  if(approved&&!/^[^<>]{12,160}$/.test(termsReference))
    return toast('Informe uma referência real da versão publicada e juridicamente revisada dos termos.');
  if(!confirm(approved?
     'Confirma a aprovação de termos já publicados e revisados para o resgate MANUAL das parcelas elegíveis de publicidade? Esta decisão não cria pagamento nem autoriza Pix automático.':
     'Suspender novas solicitações baseadas exclusivamente na publicidade? O histórico será preservado.'))
    return;
  adminNetworkFeePackageBusy=true;
  try{
    const x=await adminPerform('network-ads-pool-terms-set',{approved,termsReference});
    if(x?.source!=='network_ads_pool_terms_v1_1155'||
      x.termsApproved!==approved||x.moneyMoved!==false||x.automaticPayouts!==false)
      throw Error('A decisão sobre os termos não foi comprovada.');
    toast(approved?'Termos publicitários aprovados; somente saldo validado pode solicitar retirada manual.':
      'Novas solicitações publicitárias sem autorização; apuração e histórico preservados.');
  }catch(e){toast(String(e?.message||e))}
  finally{adminNetworkFeePackageBusy=false;await adminNetworkFeePackageRefresh();}
}
function adminNetworkAdsPoolPanel(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const d=adminNetworkFeePackageState?.adsPool;
  if(d?.source!=='network_ads_pool_admin_v1_1154')return '';
  const moneyMicro=(n)=>BRL.format(Math.floor(Math.max(0,Number(n)||0)/1000000)/100);
  const kind=(k)=>d.sources?.find(x=>x.kind===k)||{};
  const views=kind('ads_verified_view'),fixed=kind('ads_fixed_campaign');
  const pool=(Number(views.poolMicrocents)||0)+(Number(fixed.poolMicrocents)||0);
  const pending=(Number(views.pendingMicrocents)||0)+(Number(fixed.pendingMicrocents)||0);
  const validated=(Number(views.validatedMicrocents)||0)+(Number(fixed.validatedMicrocents)||0);
  const unallocated=(Number(views.unallocatedMicrocents)||0)+(Number(fixed.unallocatedMicrocents)||0);
  const held=(Number(views.heldMicrocents)||0)+(Number(fixed.heldMicrocents)||0);
  const heldCount=(Number(views.heldForReview)||0)+(Number(fixed.heldForReview)||0);
  return '<section class="section admin-network-ads-pool" aria-label="Fundo publicitário da Rede">'+
    '<div class="section-head"><div><span class="section-kicker">REDE • PUBLICIDADE REALIZADA</span>'+
    '<h3>10% dos anúncios para o fundo coletivo</h3>'+
    '<p>Créditos de visualização efetivamente consumidos e campanhas por período entregues, sempre com comprovantes e proteção contra estornos. Recargas ainda não gastas não entram.</p></div></div>'+
    '<div class="card flat">'+
    '<p><strong>'+(d.accrualEnabled?'Apuração de publicidade ativa':'Apuração pausada')+
    '</strong> · '+(d.redemptionTermsApproved?'Termos de retirada aprovados':'Retirada pendente de termos aprovados')+'</p>'+
    '<div class="merchant-kpis">'+
      '<div class="kpi"><span class="label">Visualizações cobradas</span><strong>'+Number(views.receipts||0)+'</strong></div>'+
      '<div class="kpi"><span class="label">Campanhas concluídas</span><strong>'+Number(fixed.receipts||0)+'</strong></div>'+
      '<div class="kpi"><span class="label">Total reservado ao fundo</span><strong>'+moneyMicro(pool)+'</strong></div>'+
      '<div class="kpi"><span class="label">Em conferência</span><strong>'+moneyMicro(pending)+'</strong></div>'+
      '<div class="kpi"><span class="label">Bloqueado por contestação</span><strong>'+moneyMicro(held)+'</strong><small>'+heldCount+' fonte(s) sob revisão</small></div>'+
      '<div class="kpi"><span class="label">Validado (sem saque automático)</span><strong>'+moneyMicro(validated)+'</strong></div>'+
      '<div class="kpi"><span class="label">Sem participantes elegíveis</span><strong>'+moneyMicro(unallocated)+'</strong></div>'+
    '</div>'+
    '<p class="tiny muted">A regra de 10% conserva frações de centavo. A apuração funciona mesmo antes da liberação de retiradas. Saldo disponível depende de termos publicados, identidade, maturação, mínimo de R$ 50 e conferência manual. Nenhum Pix é realizado por esta tela.</p>'+
    (adminCurrentRole()==='superadmin'?
      (d.redemptionTermsApproved?
        '<p class="tiny muted">Termos registrados: '+esc(d.termsReference||'referência não exibida')+'</p>'+
        '<button type="button" class="secondary small" onclick="adminNetworkAdsPoolTermsToggle(false)">Suspender novas retiradas publicitárias</button>':
        '<label>Referência real dos termos publicados e aprovados'+
        '<input class="input" id="network-ads-pool-terms-ref" maxlength="160" placeholder="Identificador da versão final aprovada"></label>'+
        '<button type="button" class="primary small" onclick="adminNetworkAdsPoolTermsToggle(true)" '+
        (adminNetworkFeePackageBusy?'disabled':'')+'>Aprovar condições de retirada manual</button>'):'')+
    '</div></section>';
}
async function adminNetworkAdsBonusToggle(enabled){
  if(adminCurrentRole()!=='superadmin'||adminNetworkFeePackageBusy)return;
  const d=adminNetworkFeePackageState?.moduleAds;
  if(d?.source!=='network_module_ads_admin_v1_1042'||d.readOnly!==true||
     d.cashPayoutsEnabled!==false)return toast('Conferência dos anúncios não disponível.');
  const termsReference=enabled?
    String(document.getElementById('network-ads-bonus-terms')?.value||'').trim():'';
  if(enabled&&!/^[^<>]{12,160}$/.test(termsReference))
    return toast('Indique a versão dos termos aprovados e publicados.');
  if(!confirm(enabled?
    'Habilitar até 5% do líquido da PRIMEIRA campanha futura de anunciante indicado, após sete dias? O saque permanecerá bloqueado.':
    'Suspender novas bonificações de publicidade? O histórico será preservado.'))return;
  adminNetworkFeePackageBusy=true;
  try{
    const result=await adminPerform('network-module-ads-set-enabled',{enabled,termsReference});
    if(result?.source!=='network_ads_bonus_policy_v1_1041'||
       result.enabled!==enabled||result.cashPayoutsEnabled!==false||
       result.moneyMoved!==false)
      throw Error('Alteração não confirmada pelo servidor.');
    toast(enabled?'Novas apurações de publicidade habilitadas; saque ainda bloqueado.':
      'Novas bonificações de publicidade suspensas.');
  }catch(e){toast(String(e?.message||e))}
  finally{adminNetworkFeePackageBusy=false;await adminNetworkFeePackageRefresh();}
}
function adminNetworkAdsBonusPanel(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const d=adminNetworkFeePackageState?.moduleAds;
  if(d?.source!=='network_module_ads_admin_v1_1042')return '';
  return '<section class="section admin-network-ads-bonus">'+
    '<div class="section-head"><div><span class="section-kicker">REDE • OUTROS MÓDULOS</span>'+
    '<h3>Indicação de anunciantes</h3>'+
    '<p>Até '+(d.inviterBps/100).toLocaleString('pt-BR')+
      '% da receita líquida confirmada da primeira campanha, após '+
      d.maturityDays+' dias e sem estorno. Sem transferência automática.</p></div></div>'+
    '<div class="card flat"><p><strong>'+
      (d.enabled?'Apuração habilitada':'Apuração desativada')+'</strong></p>'+
    '<div class="merchant-kpis"><div class="kpi"><span class="label">Bonificações verificadas</span>'+
      '<strong>'+d.validatedAwards+'</strong></div>'+
      '<div class="kpi"><span class="label">Revertidas</span><strong>'+
      d.reversedAwards+'</strong></div></div>'+
    '<p class="tiny muted">Esta é uma fonte separada do fundo de 10% dos pacotes. Não inclui cupons, vendas de mercadorias ou cliques. Ganhos ainda não são sacáveis.</p>'+
    (adminCurrentRole()==='superadmin'?
      (d.enabled?
       '<button class="secondary small" type="button" onclick="adminNetworkAdsBonusToggle(false)">Suspender novas apurações de anúncios</button>':
       '<label>Referência dos termos aprovados e publicados<input class="input" id="network-ads-bonus-terms" maxlength="160" placeholder="Identificação do documento já aprovado"></label>'+
       '<button class="primary small" type="button" onclick="adminNetworkAdsBonusToggle(true)" '+
       (adminNetworkFeePackageBusy?'disabled':'')+'>Ativar somente para campanhas futuras</button>'):'')+
    '</div></section>';
}
async function adminNetworkDirectBonusToggle(module,enabled){
  if(adminCurrentRole()!=='superadmin'||adminNetworkFeePackageBusy||
    !['mobility','club'].includes(module))return;
  const d=adminNetworkFeePackageState?.moduleDirect?.modules?.[module];
  if(!d||typeof d.enabled!=='boolean'||d.enabled===enabled)return;
  const termsReference=enabled?
    String(document.getElementById('network-direct-terms-'+module)?.value||'').trim():'';
  if(enabled&&!/^[^<>]{12,160}$/.test(termsReference))
    return toast('Indique a versão real dos termos aprovados e publicados.');
  if(!confirm(enabled?
    'Ativar 5% do líquido apenas da primeira compra futura e elegível neste módulo? Saques continuam indisponíveis.':
    'Suspender novos bônus diretos neste módulo? Os registros anteriores serão preservados e estornos continuarão sendo conferidos.'))return;
  adminNetworkFeePackageBusy=true;
  try{
    const x=await adminPerform('network-direct-module-set-enabled',{module,enabled,termsReference});
    if(x?.source!=='network_direct_policy_v1_1044'||x.module!==module||
      x.enabled!==enabled||x.cashPayoutsEnabled!==false||x.moneyMoved!==false)
      throw Error('A alteração não foi confirmada pelo banco.');
    toast(enabled?'Bonificações futuras habilitadas; saques continuam desligados.':
      'Novas bonificações diretas suspensas.');
  }catch(e){toast(String(e?.message||e))}
  finally{adminNetworkFeePackageBusy=false;await adminNetworkFeePackageRefresh();}
}
function adminNetworkDirectBonusPanel(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const root=adminNetworkFeePackageState?.moduleDirect;
  if(root?.source!=='network_direct_admin_v1_1044'||root.readOnly!==true)return '';
  return '<section class="section admin-network-direct-bonus">'+
    '<div class="section-head"><div><span class="section-kicker">REDE • INDICAÇÕES DIRETAS</span>'+
    '<h3>Novos incentivos por serviço</h3>'+
    '<p>Até 5% do líquido comprovado da primeira compra elegível. Valores separados do fundo coletivo e ainda sem saque.</p>'+
    '</div></div><div class="grid cards-2">'+
    [['mobility','Moto e carro','Primeiro pacote pré-pago integralmente usado, conciliado e maduro.'],
     ['club','Clube TAMÃO','Primeiro pacote financiado pela revenda, sem subsídio do TAMÃO e sem pedido de estorno.']]
    .map(([key,label,explain])=>{
      const d=root.modules?.[key];
      if(!d||typeof d.enabled!=='boolean')return '';
      return '<div class="card flat"><h4>'+label+'</h4>'+
        '<p class="muted tiny">'+explain+'</p><p><strong>'+
        (d.enabled?'Apuração habilitada':'Apuração desativada')+'</strong></p>'+
        '<div class="merchant-kpis">'+
        '<div class="kpi"><span class="label">Comprovadas</span><strong>'+
          d.validatedAwards+'</strong></div>'+
        '<div class="kpi"><span class="label">Revertidas</span><strong>'+
          d.reversedAwards+'</strong></div>'+
        '<div class="kpi"><span class="label">Bonificação sem saque</span><strong>'+
          BRL.format(d.validatedCents/100)+'</strong></div></div>'+
        (adminCurrentRole()==='superadmin'?
          (d.enabled?
            '<button class="secondary small" onclick="adminNetworkDirectBonusToggle(\''+key+'\',false)">Suspender novas bonificações</button>':
            '<label>Referência real dos termos publicados'+
              '<input class="input" id="network-direct-terms-'+key+'" maxlength="160" '+
              'placeholder="Identificação do documento aprovado"></label>'+
            '<button class="primary small" onclick="adminNetworkDirectBonusToggle(\''+key+'\',true)" '+
              (adminNetworkFeePackageBusy?'disabled':'')+'>Ativar para novas compras</button>'):'')+
        '</div>';
    }).join('')+
    '</div><p class="tiny muted">Para profissionais, o bônus já existente de publicidade pode alcançar a primeira campanha paga — sem pagar duas vezes pela mesma campanha. O Clube não remunera cupons patrocinados pelo TAMÃO. Nenhum valor nesta seção integra a carteira sacável.</p></section>';
}
function adminNetworkCelebraLoad(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return;
  if(globalThis.adminCelebraPanel){render();return}
  if(globalThis.adminCelebraModuleLoading)return;
  globalThis.adminCelebraModuleLoading=true;
  import('/js/admin-celebra.js').then(()=>{
    globalThis.adminCelebraModuleLoading=false;render();
  }).catch(()=>{
    globalThis.adminCelebraModuleLoading=false;
    toast('Não foi possível abrir as campanhas especiais.');
  });
}
async function adminNetworkCelebraToggle(key,enabled){
  if(adminCurrentRole()!=='superadmin'||adminNetworkFeePackageBusy||
    !['natal_2026','ano_novo_2027'].includes(key))return;
  const c=adminNetworkFeePackageState?.celebra?.items?.find(c=>c.key===key);
  if(!c||c.enabled===enabled)return;
  const budget=enabled?
    Number(document.getElementById('celebra-budget-'+key)?.value):0;
  const terms=enabled?
    String(document.getElementById('celebra-terms-'+key)?.value||'').trim():'';
  if(enabled&&(![2000,5000,10000].includes(budget)||!/^[^<>]{12,160}$/.test(terms)))
    return toast('Escolha o teto de despesas e informe a referência dos termos aprovados.');
  if(!confirm(enabled?
      'Autorizar campanha especial com limite total de '+BRL.format(budget/100)+
      '? Somente compras futuras elegíveis, nunca visita/cadastro. A promoção não cria saques automáticos.':
      'Suspender novos bônus desta campanha? Estornos de valores anteriores continuarão sendo verificados.'))
    return;
  adminNetworkFeePackageBusy=true;
  try{
    const result=await adminPerform('network-celebra-set-enabled',{
      campaign:key,enabled,budgetCents:budget,termsReference:terms
    });
    if(result?.source!=='network_celebra_policy_v1_1046'||
      result.campaignKey!==key||result.enabled!==enabled||
      result.cashPayoutsEnabled!==false||result.moneyMoved!==false)
      throw Error('A campanha não foi confirmada pelo banco.');
    toast(enabled?'Campanha preparada para o período, respeitando os limites.':
      'Novas bonificações especiais suspensas.');
  }catch(e){toast(String(e?.message||e))}
  finally{adminNetworkFeePackageBusy=false;await adminNetworkFeePackageRefresh();}
}
function adminNetworkFeePackagePanel(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const d=adminNetworkFeePackageState;
  const moneyMicro=(v)=>{
    const n=Number(v);
    return BRL.format(Math.floor((Number.isSafeInteger(n)&&n>=0?n:0)/1000000)/100);
  };
  const label=d?.error?'Diagnóstico indisponível':
    !d?'Ainda não consultado':d.accrualEnabled?'Pacotes habilitados':(d.adsPool?.accrualEnabled?'Pacotes pendentes • anúncios em apuração':'Apuração pausada');
  return '<section class="section admin-network-fee-packages">'+
    '<div class="section-head"><div><span class="section-kicker">REDE TAMÃO • FINANCEIRO</span>'+
    '<h3>Fundo coletivo: pacotes e publicidade</h3>'+
    '<p>10% do líquido verificado de pacotes e 10% da publicidade efetivamente cobrada. Os totais incluem ambas as modalidades; o detalhamento de anúncios aparece abaixo. Cupons e receitas de terceiros não entram.</p></div>'+
    '<button type="button" class="secondary small" onclick="adminNetworkFeePackageRefresh()" '+
    (adminNetworkFeePackageBusy?'disabled':'')+'>Conferir valores</button></div>'+
    '<div class="card flat"><p><strong>'+esc(label)+'</strong></p>'+
    (d?.error?'<p class="notice danger">'+esc(d.error)+'</p>':'')+
    (d&&!d.error?
      '<div class="merchant-kpis">'+
      '<div class="kpi"><span class="label">Fontes conciliadas</span><strong>'+d.sourceCount+'</strong></div>'+
      '<div class="kpi"><span class="label">Membros ativos em 24h</span><strong>'+d.membersActive24h+'</strong></div>'+
      '<div class="kpi"><span class="label">Valor do fundo</span><strong>'+moneyMicro(d.totalPoolMicrocents)+'</strong></div>'+
      '<div class="kpi"><span class="label">Em apuração</span><strong>'+moneyMicro(d.pendingMicrocents)+'</strong></div>'+
      '<div class="kpi"><span class="label">Validado, sem saque</span><strong>'+moneyMicro(d.validatedMicrocents)+'</strong></div>'+
      '<div class="kpi"><span class="label">Sem elegíveis</span><strong>'+moneyMicro(d.unallocatedMicrocents)+'</strong></div>'+
      '<div class="kpi"><span class="label">Reservas para saque (não pagas)</span><strong>'+Number(d.payouts?.activeReservations||0)+'</strong></div>'+
      '<div class="kpi"><span class="label">Revisões após estorno</span><strong>'+Number(d.payouts?.reversalReviews||0)+'</strong></div></div>'+
      '<p class="tiny muted">Conservação contábil: <strong>'+
      (d.conservation?.balanced===true?'confere':('REVISAR ('+d.conservation?.violations+')'))+
      '</strong>. Saques automáticos continuam desabilitados. '+Number(d.payouts?.activeReservations||0)+
      ' reserva(s) contabilizada(s); valor ainda não transferido: '+BRL.format(Number(d.payouts?.reservedCents||0)/100)+
      '. Sem prova externa do destinatário e do crédito bancário, nenhum valor aparece como pago.</p>'+
      (adminCurrentRole()==='superadmin'?
         (d.accrualEnabled?
         '<button class="secondary small" type="button" onclick="adminNetworkFeePackageToggle(false)">Pausar novas apurações</button>':
         '<div class="form-stack"><label>Referência dos termos publicados e aprovados'+
         '<input class="input" id="network-fee-terms-reference" maxlength="160" placeholder="Versão dos termos e evidência registrada"></label>'+
         '<button class="primary small" type="button" onclick="adminNetworkFeePackageToggle(true)" '+
         (d.conservation?.balanced!==true?'disabled':'')+
         '>Ativar apuração para vendas futuras</button></div>'):''):'')+
    '</div><p class="tiny muted">Este fundo é separado do cashback e da indicação direta. Ganhos em validação não são dinheiro sacável. A oferta depende de condições aprovadas.</p></section>'+ 
    adminNetworkAdsPoolPanel()+
    adminNetworkAdsBonusPanel()+
    adminNetworkDirectBonusPanel()+
    (globalThis.adminCelebraPanel?.()||
      '<section class="card flat"><h3>TAMÃO Celebra</h3><p class="muted tiny">Campanhas especiais com orçamento limitado, data definida e benefícios exclusivamente de receita verificada.</p><button class="secondary small" onclick="adminNetworkCelebraLoad()">Ver campanhas de Natal e Ano Novo</button></section>')+
    (adminCurrentRole()==='superadmin'?(globalThis.adminNetworkPayoutPanel?.()||adminNetworkPayoutFallbackView()):'');
}


let adminGrowthWorkspaceTab='acquisition';
let adminPartnersWorkspaceTab='queue';
let adminOrdersWorkspaceTab='orders';
let adminVerificationMerchantId='';
// Navigation-only state: no authorization, storage, network request or business mutation.
const ADMIN_BUSINESS_NAV_GROUPS=Object.freeze({
 command:Object.freeze(['overview']),
 operations:Object.freeze(['orders','alerts','incidents']),
 people:Object.freeze(['customers','partners','enablement']),
 finance:Object.freeze(['finance']),
 growth:Object.freeze(['growth','ads','prospects']),
 products:Object.freeze(['catalog','discovery','testcenter']),
 settings:Object.freeze(['activations','audit','system'])
});
function adminBusinessGroupForSection(section){
 return Object.keys(ADMIN_BUSINESS_NAV_GROUPS).find(key=>ADMIN_BUSINESS_NAV_GROUPS[key].includes(section))||'command';
}
function adminBusinessNavToggle(key){
 if(!Object.hasOwn(ADMIN_BUSINESS_NAV_GROUPS,key))return;
 const nav=document.querySelector('.admin-sidebar.admin-business-nav');
 const trigger=nav?.querySelector('[data-admin-group-toggle="'+key+'"]');
 if(!trigger)return;
 const wasOpen=trigger.getAttribute('aria-expanded')==='true';
 adminBusinessNavOpenGroup=wasOpen?'closed':key;
 for(const button of nav.querySelectorAll('[data-admin-group-toggle]')){
  const group=button.getAttribute('data-admin-group-toggle');
  const expanded=!wasOpen&&group===key;
  button.setAttribute('aria-expanded',String(expanded));
  const panel=nav.querySelector('[data-admin-group-panel="'+group+'"]');
  if(panel)panel.hidden=!expanded;
 }
}
function adminBusinessNavGroupView(key,label,items){
 const body=items.filter(Boolean).join('');
 if(!body)return '';
 const current=adminBusinessGroupForSection(adminRuntime.section)===key;
 const attention=body.includes('class="admin-nav-badge"');
 const opened=(adminBusinessNavOpenGroup||adminBusinessGroupForSection(adminRuntime.section))===key;
 return '<div class="admin-business-group'+(current?' admin-business-group-current':'')+'">'+
  '<button type="button" class="admin-business-group-toggle" data-admin-group-toggle="'+key+
  '" aria-expanded="'+opened+'" aria-controls="admin-business-group-'+key+'" onclick="adminBusinessNavToggle(\''+key+'\')">'+
  '<span>'+esc(label)+'</span><span class="admin-business-group-tools">'+(attention?'<span class="admin-business-attention" title="Há itens que exigem atenção" aria-label="Há itens que exigem atenção">!</span>':'')+'<span class="admin-business-chevron" aria-hidden="true">›</span></span></button>'+
  '<div class="admin-business-group-panel" data-admin-group-panel="'+key+'" id="admin-business-group-'+key+'"'+(opened?'':' hidden')+'>'+body+'</div></div>';
}
function adminAdsSetWorkspaceTab(tab){
 if(!adminReady()||adminRuntime.section!=='ads'||!adminRoleCanSection('ads'))return;
 if(!['campaigns','diagnostics'].includes(tab))return;
 if(tab==='diagnostics'&&!adminRoleCanSection('partners'))return;
 adminAdsWorkspaceTab=tab;
 render();
 if(tab==='campaigns'&&typeof adminIndependentAdsRefresh==='function')
  adminIndependentAdsRefresh().catch(()=>{});
}
function adminGrowthSetWorkspaceTab(tab){
 if(!adminReady()||adminRuntime.section!=='growth'||!adminRoleCanSection('growth'))return;
 if(!['acquisition','benefits','budget'].includes(tab))return;
 if(tab==='budget'&&adminCurrentRole()!=='superadmin')return;
 adminGrowthWorkspaceTab=tab;
 render();
 if(tab==='budget')adminOwnerFinanceLoadOnDemand().catch(()=>{});
 if(tab==='benefits'&&typeof adminWelcomeCampaignLoad==='function')
  adminWelcomeCampaignLoad({silent:true}).catch(()=>{});
 if(tab==='benefits'&&typeof adminNetworkFeePackageRefresh==='function'&&
    ['superadmin','finance'].includes(adminCurrentRole()))
  adminNetworkFeePackageRefresh().catch(()=>{});
}
function adminOrdersSetWorkspaceTab(tab){
 if(!adminReady()||adminRuntime.section!=='orders'||!adminRoleCanSection('orders'))return;
 if(!['orders','support'].includes(tab))return;
 adminOrdersWorkspaceTab=tab;
 render();
 if(tab==='support'&&['superadmin','operations','support'].includes(adminCurrentRole()))
   adminHelpReportsPage(0).catch(()=>{});
}
function adminVerificationSelectMerchant(value){
 if(!adminReady()||adminRuntime.section!=='partners'||
    adminPartnersWorkspaceTab!=='verification'||!adminRoleCanSection('partners'))return;
 const id=String(value||'');
 const merchants=adminRuntime.data?.merchants;
 if(id!==''&&(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||
    !Array.isArray(merchants)||!merchants.some(m=>m?.id===id)))return;
 adminVerificationMerchantId=id;
 render();
 requestAnimationFrame(()=>document.getElementById('admin-verification-merchant')?.focus({preventScroll:true}));
}
function adminVerificationMerchantView(d){
 const merchants=Array.isArray(d?.merchants)?d.merchants:[];
 const selected=merchants.find(m=>m?.id===adminVerificationMerchantId)||
   (!adminVerificationMerchantId&&merchants.length===1?merchants[0]:null);
 const options=merchants.map(m=>'<option value="'+esc(m.id)+'"'+
   (selected?.id===m.id?' selected':'')+'>'+
   esc(String(m.name||'Revenda sem nome'))+' — '+esc(String(m.status||'pendente'))+
   '</option>').join('');
 return '<section class="section"><div class="section-head"><div><h2>Documentos e ativação</h2>'+
  '<p>CNPJ é obrigatório para toda revenda ativa. Qualquer produto GLP ativo exige também validação ANP. As decisões continuam protegidas.</p>'+
  '</div></div>'+
  (merchants.length?
    '<div class="card flat"><label for="admin-verification-merchant">Escolha a revenda para conferir</label>'+
    '<select id="admin-verification-merchant" class="input" onchange="adminVerificationSelectMerchant(this.value)">'+
    (merchants.length>1||!selected?'<option value=""'+(!selected?' selected':'')+'>Selecione uma revenda</option>':'')+
    options+'</select><small class="field-help">'+merchants.length+
    ' revenda(s) carregada(s) nesta consulta. Nenhuma validação é automática.</small></div>'+
    (selected?adminMerchantCard(selected):'<div class="empty card">Selecione uma revenda para abrir suas verificações.</div>'):
    '<div class="empty card">Nenhuma revenda criada.</div>')+
 '</section>';
}
function adminPartnersSetWorkspaceTab(tab){
 if(!adminReady()||adminRuntime.section!=='partners'||!adminRoleCanSection('partners'))return;
 if(!['queue','applications','verification'].includes(tab))return;
 adminPartnersWorkspaceTab=tab;
 render();
}

// This selector navigates only to known read/workspaces. It never submits forms,
// changes business states, calls the payment provider or bypasses role checks.
const ADMIN_TASK_NAV_ITEMS=[
 {id:'testcenter',section:'testcenter',label:'Testes — abrir páginas e conferir módulos'},
 {id:'orders',section:'orders',label:'Pedidos — acompanhar entregas'},
 {id:'support',section:'orders',tab:'support',label:'Atendimento — suporte e relatos'},
 {id:'partners-queue',section:'partners',tab:'queue',label:'Revendas — fila e situação'},
 {id:'partners-applications',section:'partners',tab:'applications',label:'Revendas — cadastros'},
 {id:'partners-verification',section:'partners',tab:'verification',label:'Revendas — verificar documentos'},
 {id:'ads-campaigns',section:'ads',tab:'campaigns',pane:'campaigns',label:'Publicidade — revisar campanhas'},
 {id:'ads-finance',section:'ads',tab:'campaigns',pane:'finance',label:'Publicidade — configuração de vendas'},
 {id:'ads-refunds',section:'ads',tab:'campaigns',pane:'refunds',label:'Publicidade — reembolsos'},
 {id:'ads-diagnostics',section:'ads',tab:'diagnostics',label:'Publicidade — métricas e ferramentas'},
 {id:'growth-acquisition',section:'growth',tab:'acquisition',label:'Crescimento — captação'},
 {id:'growth-benefits',section:'growth',tab:'benefits',label:'Crescimento — cupons e indicações'},
 {id:'growth-budget',section:'growth',tab:'budget',label:'Crescimento — investimentos'},
 {id:'finance-summary',section:'finance',tab:'summary',label:'Financeiro — resumo'},
 {id:'finance-billing',section:'finance',tab:'billing',label:'Financeiro — cobranças'},
 {id:'finance-homologation',section:'finance',tab:'homologation',label:'Financeiro — homologação financeira'},
 {id:'finance-reconciliation',section:'finance',tab:'reconciliation',label:'Financeiro — conciliação'},
 {id:'alerts',section:'alerts',label:'Alertas — o que exige atenção'},
 {id:'customers',section:'customers',label:'Clientes — histórico'},
 {id:'catalog',section:'catalog',label:'Catálogo — produtos'},
 {id:'system',section:'system',label:'Sistema — segurança'}
];
function adminTaskNavChoices(){
 return ADMIN_TASK_NAV_ITEMS.filter(t=>adminRoleCanSection(t.section)
  &&(t.id!=='growth-budget'||adminCurrentRole()==='superadmin')
  &&(t.id!=='ads-diagnostics'||adminRoleCanSection('partners'))
  &&(t.id!=='finance-homologation'||adminCurrentRole()==='superadmin'));
}
// V1.970 — the task picker reflects the actual open workspace, including its subtab.
// Only tasks allowed for the current role can ever appear selected.
function adminCurrentTaskFromState(choices=adminTaskNavChoices()){
 const section=String(adminRuntime.section||'');
 const current=choices.filter(item=>item.section===section);
 const active=current.find(item=>{
  if(section==='orders')return (item.tab||'orders')===String(adminOrdersWorkspaceTab||'orders');
  if(section==='partners')return item.tab===String(adminPartnersWorkspaceTab||'queue');
  if(section==='growth')return item.tab===String(adminGrowthWorkspaceTab||'acquisition');
  if(section==='finance')return item.tab===String(adminRuntime.financeWorkspace||'summary');
  if(section==='ads')return item.tab===String(adminAdsWorkspaceTab||'campaigns')&&
    (item.tab==='diagnostics'||(item.pane||'campaigns')===String(adminIndependentAdsPane||'campaigns'));
  return current.length===1;
 });
 return active?.id||'';
}
function adminOpenTask(taskId){
 // Use the very same role-scoped task allowlist as the Admin task picker.
 // Navigation never creates a payment, impersonates an account or bypasses RBAC.
 if(!adminReady())return false;
 const task=adminTaskNavChoices().find(t=>t.id===String(taskId||''));
 if(!task)return false;
 if(task.section==='orders')adminOrdersWorkspaceTab=task.tab||'orders';
 if(task.section==='partners')adminPartnersWorkspaceTab=task.tab;
 if(task.section==='ads'){
  adminAdsWorkspaceTab=task.tab;
  if(task.pane&&['campaigns','finance','refunds'].includes(task.pane))adminIndependentAdsPane=task.pane;
 }
 if(task.section==='growth')adminGrowthWorkspaceTab=task.tab;
 if(task.section==='finance')adminRuntime.financeWorkspace=task.tab;
 adminSetSection(task.section);
 return true;
}
function adminSelectTaskFromUi(){
 return adminOpenTask(document.getElementById('admin-task-nav')?.value);
}
function adminTaskNavView(){
 const choices=adminTaskNavChoices();
 const current=adminCurrentTaskFromState(choices);
 let lastSection='';
 const options=choices.map(t=>{
  let group='';
  if(lastSection!==t.section){
   group=(lastSection?'</optgroup>':'')+'<optgroup label="'+esc(adminSectionMeta(t.section).title)+'">';
   lastSection=t.section;
  }
  return group+'<option value="'+esc(t.id)+'"'+(current===t.id?' selected':'')+'>'+esc(t.label)+'</option>';
 }).join('')+(lastSection?'</optgroup>':'');
 return '<details class="admin-task-disclosure"><summary>Atalhos de tarefas <span aria-hidden="true">⌄</span></summary><div class="admin-task-navigator">'+
 '<label for="admin-task-nav">Ir direto para uma tarefa</label>'+
 '<select id="admin-task-nav" class="input" aria-label="Escolher tarefa do painel" onchange="adminSelectTaskFromUi()">'+
 '<option value=""'+(current?'':' selected')+'>'+esc(adminRuntime.section==='overview'?'Visão geral — escolha sua tarefa':
  'Outra tarefa em '+adminSectionMeta(adminRuntime.section).title)+'</option>'+
 options+
 '</select></div></details>';
}
function adminQuickGo(section){
 if(!adminReady()||!adminRoleCanSection(section))return;
 adminSetSection(section);
}
function adminSetSection(section){
  const allowed=['overview','testcenter','orders','customers','partners','growth','prospects','enablement','catalog','finance','ads','alerts','incidents','audit','system','activations','discovery'];
  const requested=allowed.includes(String(section||''))?String(section):'overview';
  const next=adminRoleCanSection(requested)?requested:adminFirstSectionForRole();
  adminRuntime.section=next;
  if(next!=='finance')adminRuntime.studioPremiumSummary=null;
  if(next!=='finance')adminFinanceLabLiveCancelAutoCheck();
  adminBusinessNavOpenGroup=adminBusinessGroupForSection(next);
  try{sessionStorage.setItem('tamao-admin-section',next)}catch{}
  render();
  if(next==='system')adminLoadSystemHealth().catch(()=>{});
  if(['system','overview'].includes(next))adminLoadGovernanceGates().catch(()=>{});
  if(next==='activations')adminActivationLoadOnDemand().catch(()=>{});
  if(next==='discovery')adminDiscoveryLoad().catch(()=>{});
  if(next==='ads'&&typeof adminIndependentAdsRefresh==='function')
    adminIndependentAdsRefresh().catch(()=>{});
  if(next==='alerts')adminLoadOperationalAlerts({force:true}).catch(()=>{});
  if(next==='orders'&&['superadmin','operations','support'].includes(adminCurrentRole()))
    adminHelpReportsPage(0).catch(()=>{});
  if(['prospects','enablement'].includes(next))adminExpansionLoadOnDemand().catch(()=>{});
  if(next==='growth'&&adminGrowthWorkspaceTab==='budget'&&adminCurrentRole()==='superadmin')
    adminOwnerFinanceLoadOnDemand().catch(()=>{});
  if(next==='growth'&&adminGrowthWorkspaceTab==='benefits'&&
     typeof adminWelcomeCampaignLoad==='function')
    adminWelcomeCampaignLoad({silent:true}).catch(()=>{});
  if(next==='finance')adminLoadFinanceHistory().catch(()=>{});
  if(next==='finance')adminLoadMerchantFinance().catch(()=>{});
  if(next==='finance'&&adminFinanceWorkspaceCurrent()==='homologation'
    &&adminCurrentRole()==='superadmin'){
    // Returning through the main menu must also re-read the original
    // account-bound payment receipt. Read-only; never create another Pix.
    if(typeof adminFinanceHomologationRefresh==='function')
      adminFinanceHomologationRefresh().catch(()=>{});
    if(typeof adminFinanceRealRefresh==='function')
      adminFinanceRealRefresh().catch(()=>{});
  }
  if(next==='finance'&&adminFinanceWorkspaceCurrent()==='lab'
    &&adminCurrentRole()==='superadmin')
    adminFinanceLabLiveReadinessFromUi().catch(()=>{});
  if(next==='finance'&&adminFinanceLabLiveVisible()){
    const lab=adminRuntime.financeLab;
    const pendingWebhook=lab.liveStatus?.providerProcessed===true&&
      lab.liveStatus.webhookProcessed!==true&&lab.liveStatus.reversalObserved!==true;
    const orderToWatch=lab.live?.orderId||(pendingWebhook?lab.liveStatus.orderId:null);
    if(orderToWatch)adminFinanceLabLiveWatchOrder(orderToWatch,
      lab,String(adminRuntime.session?.user?.id||''));
  }
  requestAnimationFrame(()=>{
    document.querySelector('.admin-main')?.scrollIntoView({block:'start'});
    document.getElementById('admin-current-section-title')?.focus({preventScroll:true});
  });
}

function adminMenuTaskButton(taskId,label,icon,badge=''){
 // Only tasks already granted to the current Admin role can be shown.
 const choices=adminTaskNavChoices();
 const task=choices.find(item=>item.id===taskId);
 if(!task)return '';
 const active=adminCurrentTaskFromState(choices)===taskId;
 return '<button class="admin-nav-item '+(active?'active':'')+
   '" type="button" onclick="adminOpenTask(\''+taskId+'\')" aria-current="'+
   (active?'page':'false')+'">'+
   '<span class="admin-nav-icon" aria-hidden="true">'+adminNavIcon(icon)+'</span>'+
   '<span class="admin-nav-label">'+esc(label)+'</span>'+
   (badge!==''?'<span class="admin-nav-badge">'+esc(String(badge))+'</span>':'')+
   '</button>';
}
function adminMenuButton(id,label,icon,badge=''){
  if(!adminRoleCanSection(id))return '';
  const active=adminRuntime.section===id;
  return `<button class="admin-nav-item ${active?'active':''}" type="button" onclick="adminSetSection('${id}')" aria-current="${active?'page':'false'}">
    <span class="admin-nav-icon" aria-hidden="true">${adminNavIcon(id)}</span>
    <span class="admin-nav-label">${esc(label)}</span>
    ${badge!==''?`<span class="admin-nav-badge">${esc(String(badge))}</span>`:''}
  </button>`;
}

function adminPanel(id,content){
  if(!adminRoleCanSection(id))return '';
  return `<div class="admin-panel ${adminRuntime.section===id?'active':''}" data-admin-panel="${id}">${content}</div>`;
}

function adminMoney(cents){
  return BRL.format(Math.max(0,Number(cents||0))/100);
}
function adminParseMoneyToCents(value){
  let raw=String(value??'').trim().replace(/\s+/g,'').replace(/^R\$/i,'');
  if(!raw)return null;
  if(raw.includes(',')){
    raw=raw.replace(/\./g,'').replace(',','.');
  }else if(/^\d{1,3}(\.\d{3})+$/.test(raw)){
    raw=raw.replace(/\./g,'');
  }
  if(!/^\d+(?:\.\d{1,2})?$/.test(raw))return null;
  const cents=Math.round(Number(raw)*100);
  return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
function adminNormalizePaymentMethod(value){
  const raw=String(value??'').trim().toLowerCase();
  const map={
    pix:'pix',
    transferencia:'bank_transfer',
    'transferência':'bank_transfer',
    bank_transfer:'bank_transfer',
    dinheiro:'cash',
    cash:'cash',
    cartao:'card',
    'cartão':'card',
    card:'card',
    outro:'other',
    other:'other'
  };
  return map[raw]||null;
}
function adminPaymentMethodLabel(value){
  return ({pix:'Pix',bank_transfer:'Transferência',cash:'Dinheiro',card:'Cartão',other:'Outro'})[String(value||'')]||String(value||'—');
}
function adminMerchantName(id){
  const m=(adminRuntime.data?.merchants||[]).find(x=>x.id===id);
  return m?.name||String(id||'Revenda');
}
function adminStatusPill(status){
  const good=['active','verified','paid'].includes(status);
  const bad=['rejected','suspended','reversed'].includes(status);
  return '<span class="status-pill '+(good?'online':bad?'offline':'')+'">'+esc(String(status||'—').toUpperCase())+'</span>';
}

function adminLoginView(){
  return shell(`<section class="page">
    <span class="eyebrow">CENTRAL DE CONTROLE</span>
    <h1 class="page-title">Administração protegida</h1>
    <p class="muted">Acesso exclusivo para contas permanentes previamente autorizadas no banco.</p>
    ${adminRuntime.notice?`<div class="notice" role="status" style="margin-top:14px">${esc(adminRuntime.notice)}</div>`:''}
    ${adminRuntime.error?`<div class="notice danger" style="margin-top:14px">${esc(adminRuntime.error)}</div>`:''}
    <form class="card flat form-stack" style="margin-top:16px" onsubmit="event.preventDefault();adminLoginFromUi()">
      <div class="input-wrap"><label for="admin-email">E-mail administrativo</label><input id="admin-email" type="email" autocomplete="email" maxlength="160" class="input" placeholder="voce@email.com" required></div>
      <button type="submit" class="primary" ${adminRuntime.actionPending?'disabled aria-busy="true"':''}>${adminRuntime.actionPending?'Processando…':'Enviar link de acesso'}</button>
    </form>
    <div class="notice" style="margin-top:14px">Uma confirmação nesta tela não comprova a entrega do e-mail. O envio depende do provedor e pode estar temporariamente limitado. Evite solicitações repetidas. O acesso administrativo exige autorização prévia no servidor.</div>
  </section>`);
}

function adminNoAccessView(){
  const email=adminRuntime.session?.user?.email||'conta autenticada';
  return shell(`<section class="page">
    <span class="eyebrow">ACESSO NEGADO</span>
    <h1 class="page-title">Conta não autorizada</h1>
    <p class="muted">${esc(email)} está autenticada, mas o servidor não concedeu acesso ao control plane.</p>
    <div class="notice danger" style="margin-top:14px">${esc(adminBootstrapAccessMessage())}</div>
    <div class="notice" style="margin-top:10px">Não existe autoelevação de privilégio. O primeiro admin só pode nascer da reserva criptográfica server-side; depois disso, novos administradores dependem de um admin já ativo.</div>
    <button class="secondary full" style="margin-top:12px" onclick="adminRetryBootstrapFromUi()">Validar acesso novamente</button>
    <button class="ghost full" style="margin-top:8px" onclick="adminSignOut()">Sair desta conta</button>
  </section>`);
}

function adminBootstrapErrorView(){
  return shell(`<section class="page">
    <span class="eyebrow">VALIDAÇÃO ADMINISTRATIVA</span>
    <h1 class="page-title">Não foi possível concluir a validação</h1>
    <p class="muted">Sua sessão foi autenticada, mas a autoridade de bootstrap não respondeu de forma conclusiva.</p>
    <div class="notice danger" style="margin-top:14px">${esc(adminRuntime.bootstrapError||adminRuntime.error||'Falha temporária na validação administrativa.')}</div>
    <div class="notice" style="margin-top:10px">Nenhuma permissão foi concedida por fallback. O acesso permanece fechado até o servidor confirmar a autorização.</div>
    <button class="primary full" style="margin-top:12px" onclick="adminRetryBootstrapFromUi()">Tentar validação novamente</button>
    <button class="ghost full" style="margin-top:8px" onclick="adminSignOut()">Sair desta conta</button>
  </section>`);
}

/* V1.195 — source-limited partner triage, navigation only. */
function adminMerchantOperationsQueue(d){
  if(!d||!['applications','pilotPartners','merchants'].every(k=>Array.isArray(d[k])))return {valid:false,items:[],total:0,sampled:false};
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const rows=[],seen=new Set();
  const add=(type,r,priority,title,why,time)=>{
    const id=String(r?.id||'');
    if(!uuid.test(id)||seen.has(type+':'+id))return;
    seen.add(type+':'+id);
    const timestamp=Date.parse(String(time||''));
    rows.push({type,id,priority,title:String(title||'Cadastro'),why:String(why||'Confira os detalhes'),timestamp:Number.isFinite(timestamp)?timestamp:null});
  };
  for(const a of d.applications)if(a?.status==='pending')
    add('application',a,0,a.company_name||'Cadastro recebido','Cadastro aguardando análise. Aprovação não valida compliance nem ativa a revenda.',a.created_at);
  for(const p of d.pilotPartners){
    if(['converted','cancelled'].includes(String(p?.onboarding_status||'')))continue;
    const next=String(p?.onboarding?.nextAction||'');
    const priority=next==='review_and_convert'?1:['issue_invite','issue_new_invite'].includes(next)?2:['partner_claim_invite','partner_resubmit'].includes(next)?4:3;
    add('pilot',p,priority,p.display_name||'Parceiro em entrada',next?adminPilotNextActionCopy(p):'Confira o convite e o próximo passo operacional.',p.updated_at||p.created_at);
  }
  for(const m of d.merchants){
    if(m?.readiness?.offerReady===true)continue;
    const next=String(m?.readiness?.nextAction||'');
    const priority=['verify_compliance','assign_owner','activate_merchant'].includes(next)?1:
      ['confirm_payment','confirm_offer','confirm_logistics'].includes(next)?2:
      m?.status==='suspended'?1:['go_online','refresh_heartbeat'].includes(next)?4:3;
    add('merchant',m,priority,m.name||'Revenda cadastrada',
      next?adminPilotNextActionCopy({onboarding:{nextAction:next}}):'Prontidão não confirmada; confira compliance, oferta e habilitação.',
      m.updated_at||m.created_at);
  }
  rows.sort((a,b)=>a.priority-b.priority||Number(a.timestamp===null)-Number(b.timestamp===null)
    ||(a.timestamp??0)-(b.timestamp??0)||a.type.localeCompare(b.type)||a.id.localeCompare(b.id));
  return {valid:true,items:rows.slice(0,8),total:rows.length,
    sampled:['applications','pilotPartners','merchants'].some(k=>d[k].length>=300)};
}
function adminMerchantOperationsQueueView(d){
  if(!adminRoleCanSection('partners'))return '';
  const q=adminMerchantOperationsQueue(d);
  if(!q.valid)return `<section class='section admin-partner-worklist'><div class='notice danger'><strong>Fila de parceiros indisponível.</strong> Cadastros ou revendas não foram recebidos integralmente. Atualize o painel.</div></section>`;
  const age=Date.parse(String(adminRuntime.lastSyncAt||''));
  const fresh=Number.isFinite(age)&&age<=Date.now()+60000&&Date.now()-age<=5*60000;
  const cards=q.items.map(r=>`<div class='admin-partner-work-row'>
    <div><strong>${esc(r.title)}</strong><small>${esc(r.why)}</small>
    <span class='admin-partner-work-kind'>${r.type==='application'?'Cadastro recebido':r.type==='pilot'?'Parceiro em entrada':'Revenda cadastrada'}</span></div>
    <button type='button' class='secondary small' onclick="adminFocusMerchantOperationsRecord('${r.type}','${r.id}')">Ver pendência</button>
  </div>`).join('');
  return `<section class='section admin-partner-worklist' aria-label='Fila operacional de parceiros'>
    <div class='section-head'><div><span class='section-kicker'>REDE DE REVENDA</span><h2>Parceiros que precisam de atenção</h2>
    <p>Veja os próximos passos e abra diretamente o cadastro correspondente.</p></div>
    <span class='admin-data-freshness'>${fresh?'Consulta recente':'Dados desatualizados'}</span></div>
    <div class='card flat'><div class='admin-partner-work-heading'>
      <strong>${q.total} registro(s) com atenção na amostra</strong><span class='tiny muted'>Até 8 atalhos por prioridade</span></div>
      ${!fresh?'<div class="notice danger">Atualize os dados antes de tomar decisões administrativas.</div>':''}
      ${q.sampled?'<p class="tiny muted">Uma lista atingiu 300 registros. Outros parceiros podem estar fora da amostra.</p>':''}
      ${q.items.length?`<div class='admin-partner-work-grid'>${cards}</div>`:'<p class="tiny muted">Nenhuma pendência identificada nesta amostra. Isso não comprova que todas as revendas estejam habilitadas.</p>'}
      <p class='tiny muted'>A fila apenas navega: não aprova cadastro, não valida CNPJ ou ANP e não ativa revendas.</p>
    </div>
  </section>`;
}
function adminFocusMerchantOperationsRecord(type,id){
  if(adminRuntime.status!=='ready'||!adminRoleCanSection('partners'))return;
  if(!['application','pilot','merchant'].includes(type)
    ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id||'')))return;
  const q=adminMerchantOperationsQueue(adminRuntime.data);
  if(!q.valid||!q.items.some(r=>r.type===type&&r.id===id)){
    toast('Este registro mudou ou saiu da fila. Atualize os dados antes de continuar.');
    return;
  }
  const session=adminRuntime.session;
  adminRuntime.section='partners';
  adminPartnersWorkspaceTab=type==='merchant'?'verification':'applications';
  if(type==='merchant')adminVerificationMerchantId=id;
  render();
  requestAnimationFrame(()=>{
    if(adminRuntime.status!=='ready'||adminRuntime.session!==session||!adminRoleCanSection('partners'))return;
    const card=document.getElementById('admin-partner-work-'+type+'-'+id);
    if(!card){toast('O registro não está visível. Atualize o painel.');return;}
    card.focus({preventScroll:true});
    card.scrollIntoView({block:'center',behavior:'instant'});
  });
}
function adminPilotApplicationReview(a,pilots=adminRuntime.data?.pilotPartners||[]){
  const draftId=String(a?.pilot_partner_draft_id||'');
  if(!draftId)return {linked:false,ready:true,pilot:null,notice:''};
  const pilot=Array.isArray(pilots)?pilots.find(p=>p.id===draftId)||null:null;
  if(!pilot)return {linked:true,ready:false,pilot:null,
    notice:'Cadastro piloto vinculado, mas não carregado neste resumo. Atualize e revise o parceiro.'};
  const sameApplication=pilot.onboarding?.application?.id===a.id;
  const claimed=sameApplication&&pilot.onboarding?.ownerClaimed===true&&
    Number.isFinite(Date.parse(String(pilot.onboarding?.inviteClaimedAt||'')));
  const convertible=!['converted','cancelled'].includes(String(pilot.onboarding_status||''));
  const ready=Boolean(claimed&&convertible);
  const notice=!sameApplication
    ?'Vínculo divergente entre solicitação e cadastro piloto. Atualize e revise.'
    :!convertible
    ?'O cadastro piloto já foi convertido ou cancelado. Revise antes de aprovar.'
    :!claimed
    ?'O convite ainda não tem reivindicação confirmada pela mesma conta da solicitação.'
    :'Convite reivindicado por conta vinculada à solicitação. Aprovação não ativa a revenda.';
  return {linked:true,ready,pilot,notice};
}
function adminApplicationCard(a){
  const pending=a.status==='pending';
  const pilotReview=adminPilotApplicationReview(a);
  const pilotDetail=pilotReview.linked
    ?'<div class="notice '+(pilotReview.ready?'success':'')+'"><strong>Vínculo com parceiro piloto</strong><p>'+
      esc(pilotReview.pilot?.display_name||'Cadastro ainda não carregado')+
      ' — '+esc(pilotReview.notice)+'</p>'+
      (pilotReview.pilot?'<button type="button" class="secondary small" onclick="adminFocusPilotFromApplication(\''+
        esc(a.id)+'\')">Ver cadastro piloto</button>':'')+'</div>'
    :'';

  return `<article class="order-card" id="admin-partner-work-application-${esc(a.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(a.company_name)}</div><div class="tiny muted">${esc(a.cnpj)}</div></div>${adminStatusPill(a.status)}</div>
    <div class="order-line"><strong>Responsável:</strong> ${esc(a.responsible_name)}</div>
    <div class="order-line"><strong>WhatsApp:</strong> ${esc(a.phone)}</div>
    <div class="order-line"><strong>Endereço:</strong> ${esc(a.address_text)}</div>
    <div class="tiny muted">Recebido em ${new Date(a.created_at).toLocaleString('pt-BR')}</div>
    ${pilotDetail}
    ${pending?`<div class="order-actions"><button class="primary small" onclick="adminApproveApplication('${a.id}')">Aprovar cadastro</button></div>
      <details><summary>Rejeitar cadastro (selecionar motivo)</summary>
        <label for="application-reject-${esc(a.id)}">Motivo conferido</label>
        <select id="application-reject-${esc(a.id)}" class="input">
          <option value="">Selecione o motivo real</option>
          <option value="incomplete">Dados ou documentos incompletos</option>
          <option value="inconsistent">Dados inconsistentes após revisão</option>
          <option value="ineligible">Requisitos de cadastro não atendidos</option>
          <option value="duplicate">Cadastro duplicado identificado</option>
          <option value="requested">Cancelamento solicitado pelo interessado</option>
        </select><button class="danger-btn small" onclick="adminRejectApplication('${a.id}')">Confirmar rejeição</button>
      </details>`:''}
  </article>`;
}


function adminProductName(code){
  const value=String(code||'').toUpperCase();
  if(/^P([1-9]|[1-8][0-9]|90)$/.test(value))return 'Gás GLP '+value;
  return ({WATER20:'Água 20 L',CHARCOAL4:'Carvão 4 kg',WOOD:'Lenha',ICE5:'Gelo 5 kg'})[value]||value;
}
function adminPilotInviteControls(p,id){
  const convertible=!['converted','cancelled'].includes(String(p?.onboarding_status||''));
  if(!convertible)return '';
  const invite=p?.activeInvite||null;
  const expiresAt=invite?.expiresAt?Date.parse(invite.expiresAt):NaN;
  const active=Boolean(invite&&Number.isFinite(expiresAt)&&expiresAt>Date.now());
  const label=active?'ativo até '+new Date(invite.expiresAt).toLocaleString('pt-BR'):invite?'expirado':'nenhum convite ativo';
  return '<div class="order-line"><strong>Convite do parceiro:</strong> '+esc(label)+'</div>'+
    (active?'<div class="tiny muted">Por segurança, o link não é armazenado em claro e não pode ser recuperado depois. Se você não salvou o link quando ele foi criado, use <strong>Rotacionar convite</strong>.</div>':'')+
    '<div class="order-actions"><label>Validade do convite <select id="pilot-invite-days-'+esc(id)+'" class="input">'+
    '<option value="7">7 dias</option><option value="14" selected>14 dias</option>'+
    '<option value="30">30 dias</option><option value="60">60 dias</option>'+
    '<option value="90">90 dias</option></select></label>'+
    '<button class="secondary small" onclick="adminIssuePilotInvite(\''+esc(id)+'\')">'+(active?'Rotacionar convite':'Gerar convite')+'</button>'+
    (active?'<button class="danger-btn small" onclick="adminRevokePilotInvite(\''+esc(id)+'\')">Revogar convite</button>':'')+'</div>';
}

function adminPilotNextActionCopy(p){
  const next=String(p?.onboarding?.nextAction||'');
  return ({
    issue_invite:'Gere o convite e envie ao parceiro. Nenhuma revenda será criada antes de ele entrar com uma conta permanente.',
    issue_new_invite:'O convite anterior não está utilizável. Gere um novo link e envie ao parceiro.',
    partner_claim_invite:'Convite ativo. O próximo passo é o parceiro abrir o link, entrar com o e-mail dele e concluir o cadastro.',
    review_and_convert:'Convite reivindicado e cadastro ligado ao parceiro. Revise os dados reais abaixo e converta a revenda.',
    partner_resubmit:'O cadastro ligado ao convite foi rejeitado. O parceiro precisa corrigir e reenviar antes da conversão.',
    merchant_setup_review:'A revenda já foi criada. Revise as pendências operacionais abaixo antes de ativá-la.',
    assign_owner:'Vincule um owner operacional permanente à revenda.',
    verify_compliance:'Valide CNPJ e, quando aplicável, ANP antes de ativar a operação.',
    confirm_payment:'Confirme ao menos uma forma de pagamento aceita pela revenda.',
    confirm_offer:'Confirme produto ativo, estoque disponível e preço recente.',
    confirm_logistics:'Confirme atendimento da área e taxa de entrega recente.',
    activate_merchant:'As bases estão prontas. Ative a revenda no painel administrativo.',
    go_online:'A revenda está ativa; o responsável precisa entrar no portal e colocá-la online.',
    refresh_heartbeat:'A revenda está online, mas precisa renovar a presença no portal para ficar ofertável.',
    check_city_launch:'A revenda ainda não aparece no motor público de cotações. Confira autorização comercial da plataforma e da cidade, modo operacional e demais condições do servidor, sem liberar automaticamente.',
    ready:'Revenda pronta e ofertável agora.',
    none:'Este parceiro não possui próxima ação operacional.'
  })[next]||'Revise o estado do parceiro antes de continuar.';
}
function adminPilotPartnerCard(p){
  const statusLabel={
    awaiting_legal_data:'AGUARDANDO DADOS REAIS',
    ready_for_review:'PRONTO PARA REVISÃO',
    converted:'CONVERTIDO',
    cancelled:'CANCELADO'
  }[p.onboarding_status]||String(p.onboarding_status||'—').toUpperCase();
  const statusClass=p.onboarding_status==='converted'?'online':p.onboarding_status==='cancelled'?'offline':'risk';
  const id=String(p.id);
  const prefix='pilot-'+id;
  const convertible=!['converted','cancelled'].includes(p.onboarding_status);
  const onboarding=p.onboarding||{};
  const application=onboarding.application||null;
  const applicationUsable=Boolean(application&&['pending','approved'].includes(String(application.status||'')));
  const readyToConvert=convertible&&onboarding.ownerClaimed===true&&applicationUsable;
  const steps=Array.isArray(onboarding.steps)?onboarding.steps:[];
  const stepLabel={
    invite:'Convite',
    claim:'Conta vinculada',
    application:'Cadastro',
    merchant:'Revenda criada',
    owner:'Owner',
    compliance:'Compliance',
    payment:'Pagamento',
    offer:'Oferta',
    online:'Online'
  };
  const stepHtml=steps.length
    ? '<div class="pilot-step-grid">'+steps.map((step,index)=>{
        const done=step?.done===true;
        return '<div class="pilot-step '+(done?'done':'pending')+'"><span>'+(index+1)+'</span><div><strong>'+esc(stepLabel[step.key]||step.key)+'</strong><small>'+esc(done?'concluído':'pendente')+'</small></div></div>';
      }).join('')+'</div>'
    : '';
  const prefill={
    legal:application?.companyName||'',
    cnpj:application?.cnpj||'',
    responsible:application?.responsibleName||'',
    phone:application?.phone||'',
    whatsapp:application?.phone||'',
    address:application?.addressText||''
  };
  const inviteState={
    none:'SEM CONVITE',
    active:'CONVITE ATIVO',
    claimed:'REIVINDICADO',
    expired:'EXPIRADO',
    revoked:'REVOGADO'
  }[String(onboarding.inviteStatus||'none')]||String(onboarding.inviteStatus||'').toUpperCase();
  return `<article class="order-card" id="admin-partner-work-pilot-${esc(p.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(p.display_name)}</div><div class="tiny muted">Cadastro de parceiro • ${esc(p.proposed_product_code)}</div></div><span class="status-pill ${statusClass}">${esc(statusLabel)}</span></div>
    <div class="order-line"><strong>${p.pricing_mode==='range'?'Faixa comercial confirmada':'Preço comercial informado'}:</strong> ${p.pricing_mode==='range'?adminMoney(p.min_delivered_price_cents)+' mínimo • '+adminMoney(p.preferred_delivered_price_cents)+' normal • '+adminMoney(p.max_delivered_price_cents)+' máximo':adminMoney(p.proposed_delivered_price_cents)} ${p.delivery_included?'com entrega incluída':'antes da entrega'}</div>
    ${p.pricing_mode==='range'?`<div class="order-line"><strong>Estratégia inicial:</strong> ${esc(({volume:'Priorizar volume',balanced:'Equilibrado',margin:'Priorizar margem'})[p.pricing_strategy]||p.pricing_strategy||'—')}</div>`:''}
    <div class="order-line"><strong>Status do preço:</strong> ${p.price_status==='confirmed'?'confirmado':'proposto — ainda não publicar como oferta real'}</div>
    ${p.notes?`<div class="tiny muted">${esc(p.notes)}</div>`:''}
    <div class="divider"></div>
    <div class="status-bar"><strong>Onboarding real</strong><span class="status-pill ${onboarding.inviteStatus==='claimed'?'online':onboarding.inviteStatus==='active'?'risk':'offline'}">${esc(inviteState)}</span></div>
    ${stepHtml}
    <div class="notice ${readyToConvert?'success':''}" style="margin-top:10px"><strong>Próxima ação</strong><br>${esc(adminPilotNextActionCopy(p))}</div>
    ${application?`<div class="order-line"><strong>Cadastro do parceiro:</strong> ${esc(String(application.status||'—').toUpperCase())} • atualizado ${esc(formatDateTime(application.updatedAt))}</div>`:''}
    ${adminPilotInviteControls(p,id)}
    ${p.onboarding_status==='converted'?`<div class="notice success" style="margin-top:10px"><strong>Revenda criada.</strong><br>ID: ${esc(p.merchant_id||'—')}. Compliance e ativação continuam separados.</div>`:''}
    ${convertible&&!readyToConvert?'<p class="tiny muted">Não é necessário preencher dados do parceiro agora. Primeiro vincule a conta pelo convite; o próprio responsável informa os dados básicos.</p>':''}
    ${readyToConvert?`<div class="divider"></div>
      <div class="notice"><strong>Concluir cadastro e criar revenda</strong><br>Cria cadastro, dados comerciais, catálogo, estoque inicial e pagamentos selecionados. Confirme apenas os dados e condições reais que faltarem. Compliance permanece <strong>pendente</strong>; a autorização de vendas é separada.</div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-legal">Razão social</label><input id="${prefix}-legal" class="input" maxlength="180" value="${esc(prefill.legal)}" placeholder="Razão social real"></div>
        <div class="input-wrap"><label for="${prefix}-cnpj">CNPJ</label><input id="${prefix}-cnpj" class="input" maxlength="24" value="${esc(prefill.cnpj)}" placeholder="CNPJ real"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-responsible">Responsável</label><input id="${prefix}-responsible" class="input" maxlength="120" value="${esc(prefill.responsible)}" placeholder="Nome do responsável"></div>
        <div class="input-wrap"><label for="${prefix}-owner-name">Nome no portal</label><button type="button" class="secondary small" onclick="adminPilotReuseField('${id}','responsible','owner-name')">Usar nome do responsável</button><input id="${prefix}-owner-name" class="input" maxlength="60" value="${esc(prefill.responsible)}" placeholder="Opcional"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-phone">Telefone</label><input id="${prefix}-phone" class="input" maxlength="24" value="${esc(prefill.phone)}" placeholder="55..."></div>
        <div class="input-wrap"><label for="${prefix}-whatsapp">WhatsApp</label><button type="button" class="secondary small" onclick="adminPilotReuseField('${id}','phone','whatsapp')">Mesmo telefone informado</button><input id="${prefix}-whatsapp" class="input" maxlength="24" value="${esc(prefill.whatsapp)}" placeholder="55..."></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-postal">CEP</label><input id="${prefix}-postal" class="input" maxlength="12" placeholder="97300000"></div>
        <div class="input-wrap"><label for="${prefix}-city">Cidade</label><input id="${prefix}-city" class="input" maxlength="120" value="São Gabriel"></div>
        <div class="input-wrap"><label for="${prefix}-state">UF</label><input id="${prefix}-state" class="input" maxlength="2" value="RS" placeholder="RS" autocomplete="address-level1"></div>
      </div>
      <div class="input-wrap"><label for="${prefix}-address">Endereço</label><input id="${prefix}-address" class="input" maxlength="240" value="${esc(prefill.address)}" placeholder="Rua, número e complemento"></div>
      <div class="notice ${onboarding.ownerClaimed?'success':''}"><strong>Owner automático pelo convite.</strong><br>${onboarding.ownerClaimed?'Conta permanente do parceiro já vinculada. A autoridade do banco impedirá trocar o owner por outra conta.':'Ainda aguardando o parceiro reivindicar o convite. A conversão permanece bloqueada para não criar revenda órfã.'}</div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-stock-quick">Estoque conferido: escolha rápida</label><select id="${prefix}-stock-quick" class="input" onchange="adminPilotQuickValue('${id}','stock',this.value)"><option value="">Escolha ou informe abaixo</option><option value="0">Esgotado</option><option value="5">5 unidades</option><option value="10">10 unidades</option><option value="25">25 unidades</option><option value="50">50 unidades</option></select><label for="${prefix}-stock">Estoque inicial</label><input id="${prefix}-stock" class="input" type="number" min="0" max="1000000" step="1" value="0"></div>
        <div class="input-wrap"><label for="${prefix}-fee-quick">Taxa de entrega (R$): escolha rápida</label><select id="${prefix}-fee-quick" class="input" onchange="adminPilotQuickValue('${id}','fee',this.value)"><option value="">Escolha ou informe abaixo</option><option value="0">R$ 0</option><option value="5">R$ 5</option><option value="10">R$ 10</option><option value="15">R$ 15</option></select><label for="${prefix}-fee">Taxa de entrega</label><input id="${prefix}-fee" class="input" type="number" min="0" max="1000" step="0.01" value="0.00"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="${prefix}-eta-quick">Prazo estimado (min): escolha rápida</label><select id="${prefix}-eta-quick" class="input" onchange="adminPilotQuickValue('${id}','eta',this.value)"><option value="">Escolha ou informe abaixo</option><option value="15">15 minutos</option><option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">60 minutos</option></select><label for="${prefix}-eta">ETA base (min)</label><input id="${prefix}-eta" class="input" type="number" min="5" max="180" step="1" value="30"></div>
        <div class="input-wrap"><label for="${prefix}-radius">Raio km</label><input id="${prefix}-radius" class="input" type="number" min="0" max="100" step="0.5" placeholder="Opcional"></div>
      </div>
      <label class="check-row"><input id="${prefix}-citywide" type="checkbox"><span><strong>Atende toda a cidade informada</strong><small>Marque apenas se a cobertura foi confirmada.</small></span></label>
      <div class="card flat"><strong>Formas de pagamento aceitas do cliente final</strong><div class="tiny muted" style="margin-top:4px">Isto descreve como a revenda recebe a venda do cliente. Não é a cobrança de taxas do TAMÃO.</div>
        <label class="check-row"><input id="${prefix}-pay-pix" type="checkbox"><span>Pix</span></label>
        <label class="check-row"><input id="${prefix}-pay-cash" type="checkbox"><span>Dinheiro</span></label>
        <label class="check-row"><input id="${prefix}-pay-card" type="checkbox"><span>Cartão na entrega</span></label>
      </div>
      <div class="input-wrap"><label for="${prefix}-notes">Observações administrativas</label><input id="${prefix}-notes" class="input" maxlength="2000" placeholder="Evidências, combinações e pendências"></div>
      <button class="primary" onclick="adminConvertPilotPartner('${id}')" ${readyToConvert?'':'disabled title="Aguarde o parceiro reivindicar o convite e concluir um cadastro válido"'}>Converter em revenda pendente</button>
    `:''}
  </article>`;
}

/* V1.196 — evidence-specific merchant checkpoints, not an automatic approval score. */
function adminMerchantProgressSnapshot(m,now=Date.now()){
  if(!m||typeof m!=='object')return {valid:false,steps:[],done:0,total:7,unknown:7,ready:false,conflict:false,notice:'Cadastro não carregado'};
  const has=(obj,key)=>obj!==null&&typeof obj==='object'&&Object.prototype.hasOwnProperty.call(obj,key);
  const c=m.compliance||{};
  const owner=String(m.activeOwnerUserId||'');
  const ownerIsKnown=has(m,'activeOwnerUserId');
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ownerValid=uuid.test(owner);
  const status=(raw,positive,negative=[])=>positive.includes(raw)?'done':negative.includes(raw)?'blocked':
    raw===null||raw===undefined?'unknown':'pending';
  const ownerState=ownerValid?'done':ownerIsKnown?'pending':'unknown';
  // Use server-authoritative checks, including the current compliance policy
  // and whether the active catalog now requires ANP.
  const cnpjRecorded=status(c.cnpj_status,['verified'],['rejected']);
  const anpRecorded=status(c.anp_status,['verified','not_required'],['rejected']);
  const cnpjCurrent=m.readiness?.cnpjVerificationCurrent;
  const anpCurrent=m.readiness?.anpVerificationCurrent;
  const cnpjState=cnpjRecorded==='done'?
    (cnpjCurrent===true?'done':cnpjCurrent===false?'pending':'unknown'):cnpjRecorded;
  const anpState=anpRecorded==='done'?
    (anpCurrent===true?'done':anpCurrent===false?'pending':'unknown'):anpRecorded;
  const rep=m.representationReview||null;
  const expiry=Date.parse(String(rep?.expires_at||''));
  const repVerified=!!rep&&rep.revoked_at==null
    &&ownerValid&&rep.owner_user_id===owner&&rep.merchant_cnpj===m.cnpj
    &&Number.isFinite(expiry)&&expiry>now;
  const repState=repVerified?'done':rep?.revoked_at?'blocked':rep?'pending':
    ownerState==='unknown'?'unknown':'pending';
  const activation=status(m.status,['active'],['suspended','rejected']);
  const presence=typeof m.online==='boolean'?(m.online?'done':'pending'):'unknown';
  const sourceReady=m.readiness?.offerReady;
  const prereqsOk=[ownerState,cnpjState,anpState,repState,activation,presence].every(s=>s==='done');
  const conflict=sourceReady===true&&!prereqsOk;
  const offerState=conflict?'unknown':
    sourceReady===true?'done':sourceReady===false?'pending':'unknown';
  const steps=[
    {key:'owner',label:'Responsável vinculado',status:ownerState,detail:ownerState==='done'?'Conta permanente vinculada':'Confirmar o proprietário da conta'},
    {key:'cnpj',label:'CNPJ vigente',status:cnpjState,
      detail:cnpjState==='done'?'Verificação vigente no servidor':
        cnpjRecorded==='done'&&cnpjCurrent===false?'Reconfirmar CNPJ: validação anterior não está vigente':
        cnpjRecorded==='done'?'Validade não retornada pelo servidor; atualize a consulta':'Verificar documento e fonte oficial'},
    {key:'anp',label:'Exigência ANP vigente',status:anpState,
      detail:anpState==='done'
        ?(c.anp_status==='not_required'?'ANP não exigida para o catálogo ativo':'Verificação ANP vigente no servidor')
        :anpRecorded==='done'&&anpCurrent===false?'Revalidar ANP ou revisar aplicabilidade ao catálogo ativo':
        anpRecorded==='done'?'Validade ANP não retornada; atualize a consulta':'Verificar situação ANP quando aplicável'},
    {key:'representation',label:'Representação legal vigente',status:repState,detail:repState==='done'?'Poder de representação válido nesta consulta':'Conferir autorização e prazo de validade'},
    {key:'activation',label:'Cadastro operacional ativo',status:activation,detail:activation==='done'?'Ativado administrativamente':'A ativação exige análise individual'},
    {key:'presence',label:'Revenda online',status:presence,detail:presence==='done'?'Presença informada no servidor':'Responsável precisa estar disponível no portal'},
    {key:'offer',label:'Oferta disponível',status:offerState,detail:conflict?'Prontidão declarada diverge das outras evidências':offerState==='done'?'Prontidão para oferta confirmada pelo servidor':'Conferir produto, estoque, preço, área e prazo'}
  ];
  const done=steps.filter(x=>x.status==='done').length;
  const unknown=steps.filter(x=>x.status==='unknown').length;
  const next=String(m.readiness?.nextAction||'');
  const label=conflict?'Evidências divergentes':
    sourceReady===true&&prereqsOk?'Ofertável segundo o servidor':
    m.status==='suspended'?'Revenda suspensa':
    unknown?'Dados ainda não confirmados':'Etapas por concluir';
  return {valid:true,steps,done,total:steps.length,unknown,ready:sourceReady===true&&prereqsOk,
    conflict,next,label};
}
function adminMerchantProgressView(m){
  if(!adminRoleCanSection('partners'))return '';
  const p=adminMerchantProgressSnapshot(m);
  if(!p.valid)return '';
  const checkedAt=Date.parse(String(adminRuntime.lastSyncAt||''));
  const fresh=Number.isFinite(checkedAt)&&checkedAt<=Date.now()+60000&&Date.now()-checkedAt<=5*60000;
  const statusLabel={done:'Concluído',pending:'Pendente',blocked:'Requer revisão',unknown:'Não confirmado'};
  const rows=p.steps.map(step=>`<li class='admin-merchant-progress-step ${step.status}'>
    <span class='admin-merchant-progress-dot' aria-hidden='true'>${step.status==='done'?'✓':'·'}</span>
    <div><strong>${esc(step.label)}</strong><small>${esc(step.detail)}</small></div>
    <span class='admin-merchant-progress-tag'>${statusLabel[step.status]}</span>
  </li>`).join('');
  const next=p.next&&p.next!=='ready'?adminPilotNextActionCopy({onboarding:{nextAction:p.next}}):null;
  return `<section class='admin-merchant-progress' aria-label='Etapas de habilitação da revenda'>
    <div class='admin-merchant-progress-head'>
      <div><strong>Evolução da revenda</strong><small>${p.done} de ${p.total} verificações com evidência positiva
      ${p.unknown?' • '+p.unknown+' sem confirmação':''}</small></div>
      <span class='status-pill ${p.ready&&fresh?'online':p.conflict?'offline':''}'>${esc(fresh?p.label:'Consulta desatualizada')}</span>
    </div>
    <div class='admin-merchant-progress-track' role='meter' aria-label='Verificações positivas'
      aria-valuemin='0' aria-valuemax='${p.total}' aria-valuenow='${p.done}'
      aria-valuetext='${p.done} de ${p.total} verificações positivas'>
      <span style='width:${Math.round(p.done*100/p.total)}%'></span></div>
    <ul class='admin-merchant-progress-steps'>${rows}</ul>
    ${!fresh?'<div class="notice danger"><strong>Dados antigos.</strong> Atualize o painel antes de interpretar o estado atual da revenda.</div>':''}
    ${p.conflict?'<div class="notice danger"><strong>Revisão obrigatória.</strong> Os indicadores de prontidão e as demais evidências não coincidem; não trate esta revenda como habilitada.</div>':''}
    ${next?`<p class='tiny muted'><strong>Próximo passo:</strong> ${esc(next)}</p>`:''}
    <p class='tiny muted'>Estes marcos são informativos, não equivalem a uma aprovação. Somente os controles administrativos e as regras do servidor podem validar ou ativar revendas.</p>
  </section>`;
}

/* V1.197 — auditable city-by-city merchant network view; never inferred national totals. */
function adminMerchantNetworkSnapshot(d,now=Date.now()){
  if(!d||!Array.isArray(d.merchants))return {valid:false,rows:[],cities:[],totals:null,fresh:false,sampled:false};
  const synced=Date.parse(String(adminRuntime.lastSyncAt||''));
  const fresh=Number.isFinite(synced)&&synced<=now+60000&&now-synced<=5*60000;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const rows=[],cities=new Map(),seen=new Set();
  const counts={registered:0,active:0,available:0,active_no_offer:0,pending:0,review:0,unknown:0};
  for(const m of d.merchants){
    const id=String(m?.id||'');
    if(!uuid.test(id)||seen.has(id))continue;
    seen.add(id);
    const city=String(m?.businessDetails?.city||'').trim().replace(/\s+/g,' ').slice(0,100);
    const state=String(m?.businessDetails?.state||'').trim().toUpperCase();
    const validLocation=!!city&&/^[A-Z]{2}$/.test(state);
    const normalized=validLocation?city.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):'';
    const cityKey=validLocation&&normalized?state+':'+normalized:'__unknown__';
    const cityLabel=cityKey==='__unknown__'?'Cidade não informada':city+'/'+state;
    if(!cities.has(cityKey))cities.set(cityKey,cityLabel);
    const progress=adminMerchantProgressSnapshot(m,now);
    const status=String(m?.status||'');
    const blocked=status==='suspended'||status==='rejected'||progress.conflict
      ||progress.steps.some(x=>x.status==='blocked');
    const available=fresh&&progress.ready===true&&status==='active';
    const category=blocked?'review':available?'available':
      status==='active'&&m?.readiness?.offerReady===false?'active_no_offer':
      status==='pending'?'pending':'unknown';
    const name=String(m?.name||'Revenda sem nome').trim().slice(0,130);
    const next=String(m?.readiness?.nextAction||'');
    rows.push({id,name,cityKey,cityLabel,status,category,next,
      offerSource:m?.readiness?.offerReady===true?'ready':m?.readiness?.offerReady===false?'not_ready':'unknown'});
    counts.registered++;
    if(status==='active')counts.active++;
    counts[category]++;
  }
  rows.sort((a,b)=>a.cityLabel.localeCompare(b.cityLabel,'pt-BR')
    ||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
  const cityOptions=Array.from(cities.entries()).map(([key,label])=>({key,label,
    count:rows.filter(x=>x.cityKey===key).length}))
    .sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'));
  return {valid:true,rows,cities:cityOptions,totals:counts,fresh,
    sampled:d.merchants.length>=300,sourceCount:d.merchants.length};
}
function adminMerchantNetworkView(d){
  if(!adminRoleCanSection('partners'))return '';
  const snap=adminMerchantNetworkSnapshot(d);
  if(!snap.valid)return `<section class='section admin-merchant-network' aria-label='Rede de revendas por cidade'>
    <div class='notice danger'><strong>Rede indisponível.</strong> A lista de revendas não chegou completa. Atualize os dados antes de avaliar a operação.</div></section>`;
  const categoryLabels={all:'Todas as situações',available:'Ofertáveis confirmadas',
    active_no_offer:'Ativas sem oferta confirmada',pending:'Aguardando ativação',
    review:'Exigem revisão',unknown:'Dados insuficientes'};
  const rawCity=String(adminRuntime.merchantNetworkCity||'all');
  const city=rawCity==='all'||snap.cities.some(c=>c.key===rawCity)?rawCity:'all';
  const rawCategory=String(adminRuntime.merchantNetworkStatus||'all');
  const category=Object.prototype.hasOwnProperty.call(categoryLabels,rawCategory)?rawCategory:'all';
  const shown=snap.rows.filter(x=>(city==='all'||x.cityKey===city)
    &&(category==='all'||x.category===category));
  const labels={available:'Ofertável (verificada)',active_no_offer:'Ativa, oferta não confirmada',
    pending:'Pendente de ativação',review:'Requer revisão',unknown:'Estado insuficiente'};
  const cards=shown.slice(0,40).map(x=>`<article class='admin-merchant-network-row'>
    <div><strong>${esc(x.name)}</strong><small>${esc(x.cityLabel)}</small>
      <span class='admin-merchant-network-state ${x.category}'>${esc(labels[x.category])}</span>
      ${x.next&&x.next!=='ready'?`<small>Próxima ação: ${esc(adminPilotNextActionCopy({onboarding:{nextAction:x.next}}))}</small>`:''}
    </div>
    <button type='button' class='secondary small'
      onclick="adminOpenMerchantNetworkRecord('${x.id}')">Abrir revenda</button>
  </article>`).join('');
  const selectCity=`<label for='admin-network-city'>Município e UF</label><select class='input' id='admin-network-city'
    onchange="adminSetMerchantNetworkFilter('city',this.value)">
      <option value='all' ${city==='all'?'selected':''}>Todas as cidades</option>
      ${snap.cities.map(x=>`<option value='${esc(x.key)}' ${city===x.key?'selected':''}>${esc(x.label)} (${x.count})</option>`).join('')}
    </select>`;
  const selectStatus=`<label for='admin-network-status'>Situação</label><select class='input' id='admin-network-status'
    onchange="adminSetMerchantNetworkFilter('status',this.value)">
      ${Object.entries(categoryLabels).map(([key,label])=>`<option value='${key}' ${category===key?'selected':''}>${esc(label)}</option>`).join('')}
    </select>`;
  const countText=x=>snap.fresh?String(x):'—';
  return `<section class='section admin-merchant-network' aria-label='Rede de revendas por cidade'>
    <div class='section-head'><div><span class='section-kicker'>REDE POR MUNICÍPIO</span>
      <h2>Como está nossa rede de revendas?</h2>
      <p>Cadastro e disponibilidade para venda são situações diferentes. Os números refletem a amostra de revendas carregada.</p></div>
      <span class='admin-data-freshness'>${snap.fresh?'Consulta recente':'Consulta desatualizada'}</span></div>
    ${!snap.fresh?'<div class="notice danger">Os indicadores de disponibilidade não são atuais. Atualize a página antes de concluir que uma revenda pode vender.</div>':''}
    ${snap.sampled?'<div class="notice">A lista atingiu 300 registros. Os resultados podem não representar a rede completa; não use este painel como total nacional.</div>':''}
    <div class='admin-merchant-network-kpis'>
      <div><small>Cadastradas na amostra</small><strong>${snap.totals.registered}</strong></div>
      <div><small>Ativas no cadastro</small><strong>${snap.totals.active}</strong></div>
      <div><small>Ofertáveis verificadas</small><strong>${countText(snap.totals.available)}</strong></div>
      <div><small>Aguardando ativação</small><strong>${snap.totals.pending}</strong></div>
      <div><small>Exigem revisão</small><strong>${snap.totals.review}</strong></div>
      <div><small>Dados insuficientes</small><strong>${snap.totals.unknown}</strong></div>
    </div>
    <div class='card flat'>
      <div class='admin-merchant-network-filters'><div>${selectCity}</div><div>${selectStatus}</div></div>
      <p class='tiny muted'>${shown.length} de ${snap.rows.length} revenda(s) da amostra correspondem aos filtros.${shown.length>40?' Exibindo as primeiras 40.':''}
      Ativas e ofertáveis são contagens sobrepostas; não somar. Cidade não informada fica separada de cidades com nome semelhante.</p>
      ${shown.length?`<div class='admin-merchant-network-list'>${cards}</div>`:
        '<div class="empty">Nenhuma revenda corresponde a estes filtros na amostra carregada.</div>'}
      <p class='tiny muted'>Filtros e atalhos não ativam, bloqueiam nem alteram revendas. Confirme sempre a situação no cadastro completo.</p>
    </div>
  </section>`;
}
function adminSetMerchantNetworkFilter(type,value){
  if(!adminRoleCanSection('partners')||adminRuntime.status!=='ready')return;
  const snap=adminMerchantNetworkSnapshot(adminRuntime.data);
  if(!snap.valid)return;
  const key=String(value||'');
  if(type==='city'){
    if(key!=='all'&&!snap.cities.some(c=>c.key===key))return;
    adminRuntime.merchantNetworkCity=key;
  }else if(type==='status'){
    if(!['all','available','active_no_offer','pending','review','unknown'].includes(key))return;
    adminRuntime.merchantNetworkStatus=key;
  }else return;
  render();
  requestAnimationFrame(()=>{
    document.getElementById(type==='city'?'admin-network-city':'admin-network-status')?.focus({preventScroll:true});
  });
}
function adminOpenMerchantNetworkRecord(id){
  if(!adminRoleCanSection('partners')||adminRuntime.status!=='ready'
    ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id||'')))return;
  const snap=adminMerchantNetworkSnapshot(adminRuntime.data);
  const record=snap.rows.find(x=>x.id===id);
  if(!record){toast('Revenda não encontrada. Atualize o painel.');return;}
  const session=adminRuntime.session;
  adminRuntime.section='partners';
  adminPartnersWorkspaceTab='verification';
  adminVerificationMerchantId=id;
  render();
  requestAnimationFrame(()=>{
    if(adminRuntime.status!=='ready'||adminRuntime.session!==session||!adminRoleCanSection('partners'))return;
    const target=document.getElementById('admin-partner-work-merchant-'+id);
    if(!target){toast('Cadastro não localizado. Atualize a lista de revendas.');return;}
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',behavior:'instant'});
  });
}

// A pending partner may already have a permanent owner and payment methods.
// Missing self-declared business details are an owner action, not a reason to
// create a duplicate merchant or infer legal/commercial approval.
function adminMerchantMissingProfileNotice(m){
  if(m?.status!=='pending'||!Object.prototype.hasOwnProperty.call(m,'businessDetails')
    ||m.businessDetails!==null)return '';
  const ownerLinked=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(String(m.activeOwnerUserId||''));
  return '<div class="notice" role="status"><strong>Cadastro empresarial ainda não enviado</strong><br>'+
    (ownerLinked
      ?'O proprietário já está vinculado. Não é necessário criar outra revenda ou conta. '
      :'Vincule primeiro o proprietário responsável por esta revenda. ')+
    'No <a href="https://parceiro.tamao.com.br" target="_blank" rel="noopener noreferrer">Portal do Parceiro</a>, '+
    'o proprietário deve abrir “Dados e endereço da minha revenda”, conferir as sugestões do cadastro anterior, '+
    'completar CEP, cidade e UF e clicar em “Salvar meus dados para conferência”. '+
    '<small>Isso não aprova CNPJ/ANP, não confirma representação, preço, estoque ou entrega e não ativa vendas.</small></div>';
}
// Consult the existing regional registry without changing compliance decisions.
function adminMerchantAnpReference(report,merchant,now=Date.now()){
  const city=String(merchant?.businessDetails?.city||'').trim();
  const state=String(merchant?.businessDetails?.state||'').trim().toUpperCase();
  const cnpj=String(merchant?.cnpj||'').toUpperCase().replace(/[^0-9A-Z]/g,'');
  if(!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj)||!city||!state||
    report?.sourceStatus!=='ok'||report.state!==state||
    String(report.city||'').trim().toUpperCase()!==city.toUpperCase()||
    !Array.isArray(report.prospects))return null;
  const matches=report.prospects.filter(p=>String(p?.cnpj||'').toUpperCase().replace(/[^0-9A-Z]/g,'')===cnpj);
  if(matches.length!==1)return null;
  const p=matches[0],checked=Date.parse(p.source_checked_at||''),reportChecked=Date.parse(report.checkedAt||'');
  const fresh=t=>Number.isFinite(t)&&t<=now&&now-t<=86400000;
  const reference=String(p.anp_authorization||'').trim();
  if(!fresh(checked)||!fresh(reportChecked)||!reference||reference.length>240)return null;
  return {reference,name:String(p.legal_name||''),status:String(p.sigaf_status||'não informado'),checkedAt:p.source_checked_at};
}
async function adminConsultMerchantAnp(id){
  const m=adminPartnerVerificationMutationTarget(id);
  const panel=document.getElementById('anp-lookup-'+id);
  const result=document.getElementById('anp-result-'+id);
  const button=document.getElementById('anp-consult-'+id);
  if(!m||!panel||!result||!button||button.disabled)return;
  const copy=document.getElementById('anp-copy-'+id);
  if(copy){copy.hidden=true;copy.onclick=null;}
  const identity=merchant=>JSON.stringify([
    String(merchant?.cnpj||'').toUpperCase().replace(/[^0-9A-Z]/g,''),
    String(merchant?.businessDetails?.city||'').trim(),
    String(merchant?.businessDetails?.state||'').trim().toUpperCase()
  ]);
  const originalIdentity=identity(m);
  const [cnpj,city,state]=JSON.parse(originalIdentity);
  if(!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj)||!city||! /^[A-Z]{2}$/.test(state)){
    result.textContent='A revenda precisa informar CNPJ, cidade e UF válidos antes da consulta.';return;
  }
  const session=adminRuntime.session;
  const current=()=>adminRuntime.session===session&&adminPartnerVerificationMutationTarget(id)===m&&
    identity(m)===originalIdentity&&document.getElementById('anp-lookup-'+id)===panel&&
    document.getElementById('anp-result-'+id)===result&&document.getElementById('anp-consult-'+id)===button;
  button.disabled=true;result.textContent='Consultando a fonte ANP…';
  let timer;
  try{
    // Bound the whole read (including token acquisition and response parsing).
    // A late read cannot apply evidence or trigger a write.
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('ANP_LOOKUP_TIMEOUT')),20000);
    });
    const report=await Promise.race([deadline,adminInvoke({action:'prospect-intelligence',city,state,force:false})]);
    if(!current())return;
    const suggestion=adminMerchantAnpReference(report,m);
    if(!suggestion){result.textContent='Não foi possível obter uma referência recente e inequívoca para este CNPJ. Confira a fonte oficial manualmente.';return;}
    result.textContent=suggestion.name+' • Registro '+suggestion.reference+' • Situação SIGAF: '+suggestion.status+' • Consulta '+formatDateTime(suggestion.checkedAt)+'. Confira antes de decidir.';
    if(copy&&document.getElementById('anp-copy-'+id)===copy){
      copy.hidden=false;
      copy.onclick=()=>{
        if(!current()||document.getElementById('anp-copy-'+id)!==copy)return;
        const fresh=adminMerchantAnpReference(report,m);
        if(!fresh||fresh.reference!==suggestion.reference){
          copy.hidden=true;copy.onclick=null;
          result.textContent='A referência perdeu a validade. Consulte novamente antes de utilizar.';
          return;
        }
        const ref=document.getElementById('anpref-'+id);
        if(!ref||String(ref.value||'').trim())return toast('O campo já contém uma referência. Revise-a antes de substituir.');
        ref.value=fresh.reference;
        ref.focus();
        toast('Referência preenchida. Nenhuma validação foi salva.');
      };
    }
  }catch(e){
    if(current())result.textContent=e?.message==='ANP_LOOKUP_TIMEOUT'
      ?'A consulta demorou demais. Tente novamente ou confira a fonte oficial manualmente.'
      :'Consulta indisponível. Tente novamente ou confira a fonte oficial manualmente.';
  }finally{
    if(timer!==undefined)clearTimeout(timer);
    if(document.getElementById('anp-consult-'+id)===button)button.disabled=false;
  }
}
function adminMerchantCard(m){
  const c=m.compliance||{};
  const readiness=m.readiness||null;
  const active=m.status==='active';
  const representation=m.representationReview||null;
  const activationGate=adminMerchantActivationGate(m);
  const ownerUserId=String(m.activeOwnerUserId||'');
  const representationCurrent=Boolean(
    representation&&representation.revoked_at==null
    &&representation.owner_user_id===ownerUserId
    &&representation.merchant_cnpj===m.cnpj
    &&Date.parse(representation.expires_at)>Date.now()
  );
  const canVerifyRepresentation=['superadmin','operations','compliance'].includes(adminCurrentRole());
  const readOnly=canVerifyRepresentation?'':' disabled';
  const actionPending=adminRuntime.actionPending===true;
  const actionDisabled=actionPending?' disabled':'';
  const representationKindId='rep-kind-'+m.id;
  const representationEvidenceId='rep-evidence-'+m.id;
  const cnpjId='cnpj-'+m.id;
  const anpId='anp-'+m.id;
  const refId='anpref-'+m.id;
  const notesId='notes-'+m.id;
  const mixed=(m.deliveryCapabilities||[]).find(x=>x.capability_code==='regulated_glp_mixed_load_verified');
  const mixedId='mixed-'+m.id;
  const mixedNotesId='mixednotes-'+m.id;
  return `<article class="order-card" id="admin-partner-work-merchant-${esc(m.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(m.name)}</div><div class="tiny muted">${esc(m.cnpj)}</div></div>${adminStatusPill(m.status)}</div>
    <div class="order-line">Online: <strong>${m.online?'sim':'não'}</strong> • Trust: ${Number(m.trust_score||0)}/100</div>
    ${adminMerchantProgressView(m)}
    ${adminMerchantMissingProfileNotice(m)}
    ${readiness?`<div class="notice ${readiness.offerReady?'success':''}" style="margin-top:10px"><strong>${readiness.offerReady?'Revenda ofertável':'Próximo passo operacional'}</strong><br>${esc(adminPilotNextActionCopy({onboarding:{nextAction:readiness.nextAction}}))}</div>`:''}
    ${m.businessDetails?`<div class="order-line"><strong>Responsável:</strong> ${esc(m.businessDetails.responsible_name)} • ${esc(m.businessDetails.city)}/${esc(m.businessDetails.state)} • WhatsApp ${esc(m.businessDetails.whatsapp)}</div>`:''}
    <section class="section" aria-label="Documentação empresarial">
    <h4>1. Documentação empresarial</h4>
    ${canVerifyRepresentation?'':'<p class="tiny muted" role="status">Consulta somente leitura. Seu perfil não pode alterar a documentação, a representação ou a ativação.</p>'}
    <div class="field-row" style="margin-top:12px">
      <div class="input-wrap"><label for="${cnpjId}">CNPJ</label><select id="${cnpjId}" class="input"${readOnly}><option value="pending" ${c.cnpj_status==='pending'?'selected':''}>Pendente</option><option value="verified" ${c.cnpj_status==='verified'?'selected':''}>Verificado</option><option value="rejected" ${c.cnpj_status==='rejected'?'selected':''}>Rejeitado</option></select><small>Última verificação: ${c.cnpj_verified_at?esc(formatDateTime(c.cnpj_verified_at)):'nunca'}</small></div>
      <div class="input-wrap"><label for="${anpId}">ANP</label><select id="${anpId}" class="input"${readOnly}><option value="pending" ${c.anp_status==='pending'?'selected':''}>Pendente</option><option value="verified" ${c.anp_status==='verified'?'selected':''}>Verificada</option><option value="not_required" ${c.anp_status==='not_required'?'selected':''}>Não se aplica</option><option value="rejected" ${c.anp_status==='rejected'?'selected':''}>Rejeitada</option></select><small>Última verificação: ${c.anp_verified_at?esc(formatDateTime(c.anp_verified_at)):c.anp_status==='not_required'?'não se aplica':'nunca'}</small></div>
    </div>
    ${canVerifyRepresentation?`<div id="anp-lookup-${m.id}" class="card flat"><strong>Consulta à base ANP</strong><p class="tiny muted">Use o CNPJ e a cidade registrados para localizar a referência. A consulta não comprova representação nem aprova a revenda.</p><div class="order-actions"><button type="button" class="secondary small" id="anp-consult-${m.id}" onclick="adminConsultMerchantAnp('${m.id}')">Consultar registro ANP</button><button type="button" class="secondary small" id="anp-copy-${m.id}" hidden>Usar referência no campo</button></div><p id="anp-result-${m.id}" class="tiny muted" role="status"></p></div>`:''}
    <div class="input-wrap"><label for="${refId}">Referência ANP</label><input id="${refId}" class="input" maxlength="240" value="${esc(c.anp_reference||'')}" placeholder="Número/consulta/evidência"${readOnly}></div>
    <div class="input-wrap"><label for="${notesId}">Evidência / observações de compliance</label><input id="${notesId}" class="input" maxlength="1000" value="${esc(c.notes||'')}" placeholder="Fonte consultada, data, resultado e referência da validação"${readOnly}><small>Ao marcar CNPJ como verificado, registre aqui a fonte/evidência. ANP verificada também exige a referência acima.</small></div>
    ${c.verified_by?`<div class="tiny muted">Última decisão de compliance por admin ${esc(String(c.verified_by).slice(0,8))} • ${esc(formatDateTime(c.updated_at))}</div>`:''}
    ${canVerifyRepresentation?`<div class="order-actions"><button type="button" class="secondary small" onclick="adminSaveCompliance('${m.id}')"${actionDisabled}>Salvar validação documental</button></div>`:''}</section>
    <div class="divider"></div>
    <section class="section" aria-label="Representação legal da revenda">
      <h4>2. Representação legal — confirmação administrativa</h4>
      <div class="notice ${representationCurrent?'success':''}">
        <strong>${representationCurrent?'Representante com revisão vigente':'Representação ainda não validada'}</strong>
        <div class="tiny muted">Proprietário da conta: ${ownerUserId?esc(ownerUserId.slice(0,8))+'…':'nenhuma conta vinculada'}.
        ${representation?.verified_at?' Última revisão: '+esc(formatDateTime(representation.verified_at)):''}
        ${representation?.expires_at?' • Válida até '+esc(formatDateTime(representation.expires_at)):''}
        ${representation?.revoked_at?' • Revogada em '+esc(formatDateTime(representation.revoked_at)):''}</div>
      </div>
      <p class="tiny muted">Aprovar cadastro não comprova poder de representação. Confira fonte oficial, contrato social ou procuração antes de confirmar. Nenhum documento pessoal é armazenado aqui.</p>
      ${canVerifyRepresentation?`<div class="field-row">
        <div class="input-wrap"><label for="${representationKindId}">Poder de representação</label><select id="${representationKindId}" class="input"><option value="legal_representative" ${representation?.authority_kind==='legal_representative'?'selected':''}>Representante legal</option><option value="authorized_delegate" ${representation?.authority_kind==='authorized_delegate'?'selected':''}>Procurador autorizado</option></select></div>
        <div class="input-wrap"><label for="${representationEvidenceId}">Referência da evidência</label><input id="${representationEvidenceId}" class="input" maxlength="240" placeholder="Fonte, registro, protocolo ou procuração"></div>
      </div>
      <div class="order-actions"><button class="secondary small" onclick="adminReviewMerchantRepresentation('${m.id}','verify','${esc(ownerUserId)}')" ${ownerUserId&&!actionPending?'':'disabled title="Vincule o proprietário ou aguarde a ação atual"'}>Validar representante</button>
      ${representationCurrent?`<button class="danger-btn small" onclick="adminReviewMerchantRepresentation('${m.id}','revoke',null)"${actionDisabled}>Revogar autorização</button>`:''}</div>`:''}
    </section>
    <div class="divider"></div>
    <section class="section" aria-label="Capacidade de entrega">
    <h4>3. Capacidade de entrega</h4>
    <label class="check-row"><input id="${mixedId}" type="checkbox" ${mixed?.active?'checked':''}${readOnly}><span><strong>Capacidade logística verificada para cesta mista com GLP</strong><small>Ative somente após validação operacional específica. CNPJ e ANP precisam estar verificados.</small></span></label>
    <div class="input-wrap"><label for="${mixedNotesId}">Evidência / observação logística</label><input id="${mixedNotesId}" class="input" maxlength="1000" value="${esc(mixed?.notes||'')}" placeholder="Veículo, procedimento, evidência ou referência da validação"${readOnly}></div>
    ${canVerifyRepresentation?`<div class="order-actions"><button type="button" class="secondary small" onclick="adminSaveDeliveryCapability('${m.id}')"${actionDisabled}>Salvar capacidade logística</button></div>`:''}
    </section>
    <div class="divider"></div>
    <section class="section" aria-label="Ativação operacional">
      <h4>4. Ativação operacional</h4>
      <div class="notice ${active?'success':''}"><strong>${active?'Cadastro ativo':'Cadastro ainda não ativo'}</strong><p class="tiny muted">Ativar o cadastro não abre vendas automaticamente. A oferta depende das verificações do servidor, disponibilidade, catálogo, preços, logística e liberação comercial da cidade.</p></div>
      ${canVerifyRepresentation&&!active&&!activationGate.allowed?
        '<div class="notice" role="status"><strong>Antes de ativar</strong><ul>'+activationGate.reasons.map(reason=>'<li>'+esc(reason)+'</li>').join('')+'</ul></div>':''}
      <div class="order-actions"><button type="button" class="secondary small" onclick="adminOpenEntity('merchant','${m.id}')">Ver preços e simular cesta</button>${canVerifyRepresentation?(active?`<button type="button" class="danger-btn small" onclick="adminSetMerchantStatus('${m.id}','suspend-merchant')"${actionDisabled}>Suspender cadastro</button>`:`<button type="button" class="primary small" onclick="adminSetMerchantStatus('${m.id}','activate-merchant')" ${activationGate.allowed&&!actionPending?'':'disabled title="Conclua as verificações indicadas ou aguarde a ação atual"'}>Ativar cadastro</button>`):''}</div>
    </section>
  </article>`;
}

function adminReferralReasonLabel(code){
  const map={
    same_delivery_address_as_referrer:'Mesmo endereço de entrega do indicador',
    high_referral_velocity_24h:'Volume alto de indicações em 24h',
    multiple_referred_accounts_same_address:'Múltiplas contas indicadas no mesmo endereço'
  };
  return map[String(code||'')]||String(code||'Sinal de risco');
}
function adminReferralReviewCard(x){
  const financiallyReversed=x.financialState==='reversed'||!!x.financialReversedAt;
  const pending=x.risk_status==='review_required'&&!financiallyReversed;
  const reasons=Array.isArray(x.risk_reasons)?x.risk_reasons:[];
  return `<article class="order-card">
    <div class="order-head"><div><div class="order-id">Pedido ${esc(x.order_id)}</div><div class="tiny muted">Indicador ${esc(x.referrer_user_id)} • comprador ${esc(x.referred_user_id)}</div></div>${adminStatusPill(x.risk_status)}</div>
    <div class="order-line"><strong>Sinais:</strong> ${reasons.length?reasons.map(r=>esc(adminReferralReasonLabel(r))).join(' • '):'Nenhum sinal automático'}</div>
    <div class="tiny muted">Criado em ${new Date(x.created_at).toLocaleString('pt-BR')}</div>
    ${x.review_notes?`<div class="order-line"><strong>Revisão:</strong> ${esc(x.review_notes)}</div>`:''}
    ${financiallyReversed?'<div class="notice danger" style="margin-top:10px"><strong>Pedido financeiramente revertido.</strong><br>A comissão já foi estornada; nenhuma nova ação financeira deve ser aplicada.</div>':''}
    ${pending?`<details class="admin-referral-review"><summary>Decidir sobre indicação (conferir risco)</summary>
      <label class="check-row"><input type="checkbox" id="referral-reviewed-${esc(x.order_id)}"><span>Conferi os sinais de risco e a elegibilidade desta comissão.</span></label>
      <label for="referral-reason-${esc(x.order_id)}">Se for rejeitar, marque o motivo verificado</label>
      <select class="input" id="referral-reason-${esc(x.order_id)}">
        <option value="">Selecione somente para rejeitar</option>
        <option value="address">Relação de endereço não justificada</option>
        <option value="velocity">Velocidade atípica não esclarecida</option>
        <option value="duplicate">Cadastro ou vínculo duplicado confirmado</option>
        <option value="insufficient">Elegibilidade não comprovada</option>
      </select>
      <div class="order-actions"><button class="primary small" onclick="adminReviewReferral('${x.order_id}','approved')">Aprovar comissão</button><button class="danger-btn small" onclick="adminReviewReferral('${x.order_id}','rejected')">Rejeitar comissão</button></div>
    </details>`:''}
  </article>`;
}
function adminBillingPlanLabel(planKey){
  const plan=(adminRuntime.data?.merchantBilling?.plans||[]).find(x=>x.plan_key===planKey);
  return plan?.display_name||String(planKey||'—');
}
function adminBillingStatementStatus(status){
  return ({
    open:'ABERTO',
    paid:'PAGO',
    overdue:'VENCIDO',
    waived:'ABONADO'
  })[String(status||'')]||String(status||'—').toUpperCase();
}
function adminBillingPlanCard(plan){
  const feeNumber=Number(plan.platform_fee_bps||0)/100;
  const fee=feeNumber.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const feeInput=feeNumber.toFixed(2);
  const prepaid=plan.billing_mode==='prepaid_credit';
  const version=Number(plan.policy_version||1);
  const flex=plan.plan_key==='flex_daily';
  const inputId='billing-plan-fee-'+String(plan.plan_key).replace(/[^a-z0-9_-]/gi,'');
  const activeId='billing-plan-active-'+String(plan.plan_key).replace(/[^a-z0-9_-]/gi,'');
  return `<article class="card flat">
    <div class="order-head"><div><strong>${esc(plan.display_name)}</strong><br><small>${prepaid?'Crédito pré-pago':'Pós-pago diário'} • versão ${version}</small></div><span class="status-pill ${plan.active?'online':'offline'}">${plan.active?'ATIVO':'PAUSADO'}</span></div>
    ${prepaid?`<div class="order-line"><strong>Pacote:</strong> ${adminMoney(plan.purchase_amount_cents)} → ${adminMoney(plan.credit_grant_cents)} em crédito de taxas</div>`:'<div class="order-line">Sem compra antecipada • fechamento diário D+1</div>'}
    <div class="field-row" style="margin-top:12px">
      <div class="input-wrap"><label for="billing-plan-rate-${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}">Taxa TAMÃO para pedidos futuros</label>
        <select id="billing-plan-rate-${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}" class="input"
          onchange="adminBillingRatePresetChange('${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}')">
          <option value="keep">Manter taxa atual (${fee}%)</option>
          <option value="9">9%</option><option value="10">10%</option><option value="12">12%</option>
          <option value="15">15%</option><option value="custom">Outra taxa (digitar)</option>
        </select>
        <div id="billing-plan-custom-${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}" hidden>
          <label for="${inputId}">Taxa personalizada (%)</label>
          <input id="${inputId}" class="input" data-initial="${feeInput}" type="number" min="0.01" max="100" step="0.05" value="${feeInput}">
        </div>
      </div>
      <label class="check-row"><input id="${activeId}" type="checkbox" ${plan.active?'checked':''} ${flex?'disabled':''}><span><strong>${flex?'Fallback obrigatório':'Plano disponível'}</strong><small>${flex?'O Flex Diário não pode ser desativado.':'Pausar afeta apenas novas seleções; pedidos já criados mantêm o snapshot.'}</small></span></label>
    </div>
    <details class="admin-billing-plan-decision"><summary>Salvar ajuste do plano (marcar motivo)</summary>
      <label for="billing-choice-plan-${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}">Motivo revisado</label>
      <select id="billing-choice-plan-${esc(String(plan.plan_key).replace(/[^a-z0-9_-]/gi,''))}" class="input">
        <option value="">Selecione a decisão real</option>
        <option value="terms">Revisão das condições do plano</option>
        <option value="pricing">Ajuste de taxa comercial</option>
        <option value="availability">Disponibilidade para novas adesões</option>
      </select>
      <button class="secondary small" onclick="adminSaveBillingPlan('${esc(plan.plan_key)}',${version})">Salvar somente para pedidos futuros</button>
    </details>
    ${plan.last_change_reason?`<small class="field-help">Última decisão: ${esc(plan.last_change_reason)} • ${esc(formatDateTime(plan.updated_at))}</small>`:''}
  </article>`;
}
function adminBillingAccountCard(account){
  const held=account.sales_hold===true;
  const available=Math.max(0,Number(account.credit_balance_cents||0)-Number(account.credit_reserved_cents||0));
  return `<article class="order-card">
    <div class="order-head"><div><div class="order-id">${esc(adminMerchantName(account.merchant_id))}</div><div class="tiny muted">${esc(adminBillingPlanLabel(account.plan_key))} • atualizado ${esc(account.updated_at?new Date(account.updated_at).toLocaleString('pt-BR'):'—')}</div></div><span class="status-pill ${held?'offline':'online'}">${held?'VENDAS EM HOLD':'FINANCEIRO OK'}</span></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Crédito</span><strong>${adminMoney(account.credit_balance_cents)}</strong></div>
      <div class="kpi"><span class="label">Reservado</span><strong>${adminMoney(account.credit_reserved_cents)}</strong></div>
      <div class="kpi"><span class="label">Disponível</span><strong>${adminMoney(available)}</strong></div>
      <div class="kpi"><span class="label">Último fechamento</span><strong>${esc(account.last_daily_close_date||'—')}</strong></div>
    </div>
    ${held?`<div class="notice danger" style="margin-top:10px"><strong>Novas vendas bloqueadas.</strong><br>${esc(account.sales_hold_reason||'Débito vencido')} • desde ${esc(account.sales_hold_at?new Date(account.sales_hold_at).toLocaleString('pt-BR'):'—')}</div>`:''}
    <details class="admin-billing-flex"><summary>Voltar ao Flex (marcar motivo)</summary>
      <label for="billing-choice-flex-${esc(account.merchant_id)}">Motivo real</label>
      <select id="billing-choice-flex-${esc(account.merchant_id)}" class="input">
        <option value="">Selecione após conferir a conta</option>
        <option value="requested">Solicitação verificada da revenda</option>
        <option value="obsolete">Pré-pago encerrado e sem reservas</option>
        <option value="correction">Correção de seleção de plano</option>
      </select>
      <button class="ghost small" onclick="adminSetMerchantFlex('${esc(account.merchant_id)}')">Voltar ao Flex</button>
    </details>
  </article>`;
}
function adminBillingStatementCard(statement){
  const overdue=statement.status==='overdue';
  const open=['open','overdue'].includes(statement.status);
  const paidByCredit=Number(statement.prepaid_credit_applied_cents||0);
  return `<article class="order-card" id="admin-finance-statement-${esc(statement.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(adminMerchantName(statement.merchant_id))} • ${esc(statement.business_date)}</div><div class="tiny muted">Fechado em ${esc(new Date(statement.closed_at).toLocaleString('pt-BR'))} • vence ${esc(new Date(statement.due_at).toLocaleString('pt-BR'))}</div></div><span class="status-pill ${statement.status==='paid'?'online':overdue?'offline':'risk'}">${esc(adminBillingStatementStatus(statement.status))}</span></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Vendas</span><strong>${adminMoney(statement.gross_sales_cents)}</strong></div>
      <div class="kpi"><span class="label">Taxa bruta</span><strong>${adminMoney(statement.gross_fee_cents)}</strong></div>
      <div class="kpi"><span class="label">Crédito usado</span><strong>${adminMoney(paidByCredit)}</strong></div>
      <div class="kpi"><span class="label">A pagar</span><strong>${adminMoney(statement.amount_due_cents)}</strong></div>
    </div>
    ${open?`<div class="notice" style="margin-top:10px"><strong>Quitação somente pela fila de pagamentos informados.</strong><br>Para marcar este fechamento como pago, a revenda precisa informar o pagamento e o Financeiro deve aprovar o valor exato. O abono administrativo continua separado.</div><details class="admin-billing-waive"><summary>Abono excepcional (marcar motivo)</summary>
      <label for="billing-choice-waive-${esc(statement.id)}">Motivo real conferido</label>
      <select id="billing-choice-waive-${esc(statement.id)}" class="input">
        <option value="">Selecione o motivo verdadeiro</option>
        <option value="correction">Cobrança indevida identificada</option>
        <option value="adjustment">Ajuste comercial autorizado</option>
        <option value="dispute">Contestação revisada e dispensa autorizada</option>
      </select>
      <label class="check-row"><input type="checkbox" id="billing-waive-confirm-${esc(statement.id)}">
        <span>Conferi o valor e autorizo a dispensa da obrigação, sem declarar pagamento.</span></label>
      <button class="ghost small" onclick="adminResolveDailyStatement('${esc(statement.merchant_id)}','${esc(statement.id)}','waive-statement')">Confirmar abono</button>
    </details>`:''}
    ${statement.resolution_reference?`<div class="tiny muted">Referência: ${esc(statement.resolution_reference)}</div>`:''}
  </article>`;
}
/* V1.194 — guided financial evidence review; never removes server-side approval safeguards. */
function adminBillingGuidedReview(request,matchedEvent,hasConflict=false){
  if(!adminRoleCanSection('finance')||request?.status!=='pending')return '';
  const id=String(request.id||'');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return '';
  const base='admin-billing-review-'+id;
  const amount=Number(request.expected_amount_cents);
  const valid=Number.isSafeInteger(amount)&&amount>0;
  const money=valid?adminMoney(amount):'Valor indisponível';
  const effect=request.request_kind==='package_purchase'
    ?'Crédito pré-pago será concedido, não é receita ganha automaticamente.'
    :request.request_kind==='refund_recovery'
      ?'Recuperação de refund: confirmar obrigação exata, sem criar nova venda.'
      :'Fechamento D+1 será quitado. A venda pertence à revenda.';
  const age=Date.parse(String(adminRuntime.lastSyncAt||''));
  const fresh=Number.isFinite(age)&&age<=Date.now()+60000&&Date.now()-age<=5*60000;
  const safeEvent=matchedEvent&&matchedEvent.status==='matched_exact'
    &&matchedEvent.payment_request_id===request.id;
  const disabled=!valid||hasConflict||!fresh;
  const why=hasConflict?'Há mais de um evento PSP conciliado para esta solicitação. A confirmação está bloqueada até revisão.'
    :!valid?'A cobrança não possui um valor válido. Não é possível confirmar.'
    :!fresh?'O painel está desatualizado. Atualize os dados antes da conferência.'
    :'';
  const defaultNote=safeEvent
    ?'Evento '+String(matchedEvent.provider||'')+' • '+String(matchedEvent.provider_event_id||'')
    :'';
  const evidence=safeEvent
    ?`<div class='admin-billing-guide-evidence'><strong>Prova PSP vinculada</strong>
       <p>${esc(matchedEvent.provider||'Provedor não informado')} • ${adminMoney(matchedEvent.amount_cents)} • ${esc(adminPaymentMethodLabel(matchedEvent.payment_method))}</p>
       <small>Transação ${esc(matchedEvent.reconciliation_key||'não informada')} • Evento ${esc(matchedEvent.provider_event_id||'não informado')}</small>
       <p>Os dados da transação são obtidos do evento; não podem ser alterados neste formulário.</p></div>`
    :`<div class='admin-billing-guide-fields'>
       <label for='${base}-amount'>Valor recebido, conferido no banco/PSP</label>
       <input id='${base}-amount' class='input' type='text' inputmode='decimal'
         autocomplete='off' maxlength='24' placeholder='Ex.: 125,90' value='${valid?esc((amount/100).toFixed(2).replace('.',',')):''}'>
       <label for='${base}-method'>Meio de pagamento realmente recebido</label>
       <select id='${base}-method' class='input'>
         <option value=''>Selecione após conferir</option>
         <option value='pix'>Pix</option>
         <option value='bank_transfer'>Transferência</option>
         <option value='cash'>Dinheiro</option>
         <option value='card'>Cartão</option>
         <option value='other'>Outro</option>
       </select>
       <label for='${base}-key'>Identificador único da transação ou recibo</label>
       <input id='${base}-key' class='input' type='text' maxlength='160'
         autocomplete='off' placeholder='ID do Pix (EndToEndId) ou do comprovante'>
       <p class='tiny muted'>Sem uma prova única de recebimento, não confirme esta solicitação.</p>
     </div>`;
  return `<details class='admin-billing-guided-review' id='${base}'>
    <summary>Revisar recebimento em 3 etapas</summary>
    <div class='admin-billing-guide-body'>
      <div class='admin-billing-guide-step'><span>1</span><div><strong>Confira a cobrança</strong>
        <p>${esc(adminMerchantName(request.merchant_id))} • ${money} • ${esc(request.merchant_reference||'Sem referência da revenda')}</p>
        <small>${esc(effect)}</small></div></div>
      <div class='admin-billing-guide-step'><span>2</span><div><strong>Confira a origem do dinheiro</strong>
        ${evidence}</div></div>
      <div class='admin-billing-guide-step'><span>3</span><div><strong>Registre a evidência e confirme</strong>
        <label for='${base}-note'>Observação da conferência financeira</label>
        <textarea id='${base}-note' class='input' rows='2' maxlength='240'
          placeholder='Referência ou observação verificável'>${esc(defaultNote)}</textarea>
        <label class='admin-billing-guide-check'>
          <input type='checkbox' id='${base}-checked'>
          <span>Conferi o recebimento e a referência em fonte financeira confiável.</span>
        </label>
        ${why?`<div class='notice danger'>${esc(why)}</div>`:''}
        <button type='button' class='primary small' ${disabled?'disabled':''}
          onclick="adminSubmitBillingGuidedReview('${id}')">Confirmar recebimento com revisão</button>
      </div></div>
    </div>
  </details>`;
}
async function adminSubmitBillingGuidedReview(id){
  if(!adminRoleCanSection('finance')||adminRuntime.status!=='ready'
    ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id||'')))return;
  const bill=adminRuntime.data?.merchantBilling||{};
  const request=(bill.paymentRequests||[]).find(x=>x.id===id&&x.status==='pending');
  if(!request)return toast('Solicitação alterada. Atualize o painel antes de decidir.');
  const events=(bill.paymentEvents||[]).filter(x=>x.status==='matched_exact'&&x.payment_request_id===id);
  if(events.length>1)return toast('Conciliação ambígua. A confirmação foi bloqueada.');
  const last=Date.parse(String(adminRuntime.lastSyncAt||''));
  if(!Number.isFinite(last)||last>Date.now()+60000||Date.now()-last>5*60000)
    return toast('Atualize os dados antes de confirmar o pagamento.');
  const root=document.getElementById('admin-billing-review-'+id);
  if(!root||!root.querySelector)return toast('Formulário de conferência não encontrado.');
  if(!root.querySelector('#admin-billing-review-'+id+'-checked')?.checked)
    return toast('Confirme que verificou o recebimento na fonte financeira.');
  const text=field=>String(root.querySelector('#admin-billing-review-'+id+'-'+field)?.value||'').trim();
  const reference=text('note');
  if(reference.length<3||reference.length>240)return toast('Informe uma observação válida para a auditoria.');
  const matched=events[0]||null;
  const review={confirmed:true,reference};
  if(!matched){
    review.receivedRaw=text('amount');
    review.paymentMethod=text('method');
    review.reconciliationKey=text('key');
  }
  return adminResolveBillingPaymentRequest(id,'approve',matched?.id||null,review);
}

function adminBillingPaymentRequestCard(request){
  const plans=adminRuntime.data?.merchantBilling?.plans||[];
  const events=adminRuntime.data?.merchantBilling?.paymentEvents||[];
  const plan=plans.find(p=>p.plan_key===request.plan_key);
  const matches=events.filter(e=>e.status==='matched_exact'&&e.payment_request_id===request.id);
  const matchedEvent=matches.length===1?matches[0]:null;
  const hasConflict=matches.length>1;
  const pending=request.status==='pending';
  const approved=request.status==='approved';
  const title=request.request_kind==='package_purchase'
    ? 'Compra de '+(plan?.display_name||request.plan_key||'pacote')
    : request.request_kind==='refund_recovery'
      ? 'Recuperação de refund/estorno'
      : 'Pagamento de fechamento diário';
  const statusLabel=({
    pending:'PENDENTE',
    approved:'APROVADO',
    rejected:'REJEITADO',
    cancelled:'CANCELADO'
  })[String(request.status||'')]||String(request.status||'—').toUpperCase();
  const statusClass=approved?'online':request.status==='rejected'?'offline':pending?'risk':'';
  const detail=request.request_kind==='package_purchase'
    ? `${adminMoney(request.expected_amount_cents)} • crédito ${adminMoney(request.credit_grant_cents_snapshot)} • taxa ${(Number(request.platform_fee_bps_snapshot||0)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}%`
    : request.request_kind==='refund_recovery'
      ? `${adminMoney(request.expected_amount_cents)} • obrigação ${esc(request.refund_recovery_id||'—')}`
      : `${adminMoney(request.expected_amount_cents)} • fechamento ${esc(request.statement_id||'—')}`;
  return `<article class="order-card" id="admin-finance-request-${esc(request.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(adminMerchantName(request.merchant_id))} • ${esc(title)}</div><div class="tiny muted">${esc(request.requested_at?new Date(request.requested_at).toLocaleString('pt-BR'):'—')} • ${detail}</div></div><span class="status-pill ${statusClass}">${esc(statusLabel)}</span></div>
    <div class="order-line"><strong>Referência informada pela revenda:</strong> ${esc(request.merchant_reference||'—')}</div>
    ${request.admin_reference?`<div class="tiny muted">Referência administrativa: ${esc(request.admin_reference)}</div>`:''}
    ${approved&&request.received_amount_cents!=null?`<div class="tiny muted">Recebido: ${adminMoney(request.received_amount_cents)} • ${esc(adminPaymentMethodLabel(request.payment_method))}${request.reconciliation_key?' • ID '+esc(request.reconciliation_key):''} • origem ${esc(request.approval_source==='provider_event'?'evento do provedor':'conferência manual')}</div>`:''}
    ${pending?`${matchedEvent?`<div class="notice success" style="margin-top:10px"><strong>Conciliação pronta para revisão.</strong><br>${esc(matchedEvent.provider)} • ${adminMoney(matchedEvent.amount_cents)} • ${esc(matchedEvent.reconciliation_key)}</div>`:`<div class="notice" style="margin-top:10px"><strong>Recebimento ainda não comprovado.</strong><br>Confira no banco/PSP antes de confirmar; a informação da revenda não é prova de pagamento.</div>`}
      ${adminBillingGuidedReview(request,matchedEvent,hasConflict)}
      <div class="order-actions">
        <button class="danger-btn small" onclick="adminResolveBillingPaymentRequest('${esc(request.id)}','reject')">Rejeitar com justificativa</button>
      </div>`:''}
  </article>`;
}

function adminBillingPaymentEventLabel(status){
  return ({
    received:'RECEBIDO',
    matched_exact:'CONCILIADO',
    review_required:'REVISAR',
    already_applied:'JÁ APLICADO',
    ignored:'IGNORADO',
    superseded:'SUBSTITUÍDO',
    refunded:'REEMBOLSADO',
    applied:'APLICADO'
  })[String(status||'')]||String(status||'—').toUpperCase();
}
function adminBillingPaymentMatchReasonLabel(reason){
  return ({
    exact_reference_and_amount:'referência + valor exatos',
    multiple_exact_candidates:'mais de uma cobrança candidata',
    reference_found_but_amount_differs:'referência encontrada com valor diferente',
    no_exact_pending_request:'nenhuma cobrança pendente correspondente',
    approved_payment_already_uses_transaction:'transação já aplicada em cobrança aprovada',
    transaction_key_already_used_with_other_amount:'ID já usado com outro valor',
    duplicate_transaction_event:'outro evento conflitante já é o registro canônico desta transação',
    sibling_provider_event_same_transaction:'notificação irmã do PSP para a mesma transação; registro canônico preservado',
    sibling_provider_event_resolved_by_charge:'notificação genérica do PSP substituída pela cobrança correlacionada',
    approved_payment_request_applied:'evento aplicado pela aprovação conciliada',
    manual_approval_payment_already_confirmed:'pagamento confirmado manualmente pelo Financeiro',
    provider_charge_correlation_and_amount:'cobrança Pix correlacionada ao TAMÃO + valor exato',
    provider_charge_request_not_pending:'Pix recebido para solicitação que já não está pendente',
    provider_charge_merchant_mismatch:'correlação Pix aponta para outra revenda',
    provider_charge_amount_mismatch:'Pix correlacionado com valor diferente do esperado',
    provider_refund_before_approval:'pagamento devolvido pelo PSP antes da aprovação financeira',
    ignored_by_finance:'evento encerrado pelo Financeiro'
  })[String(reason||'')]||String(reason||'—');
}

function adminBillingPaymentEventCard(event){
  const status=String(event.status||'');
  const matched=status==='matched_exact';
  const review=status==='review_required';
  const statusClass=matched||status==='applied'||status==='already_applied'||status==='refunded'?'online':review?'risk':'';
  const merchant=event.merchant_id?adminMerchantName(event.merchant_id):'Sem revenda vinculada';
  return `<article class="order-card" id="admin-finance-event-${esc(event.id)}" tabindex="-1">
    <div class="order-head"><div><div class="order-id">${esc(event.provider)} • ${esc(event.provider_event_id)}</div><div class="tiny muted">${esc(event.received_at?new Date(event.received_at).toLocaleString('pt-BR'):'—')} • ${esc(merchant)}</div></div><span class="status-pill ${statusClass}">${esc(adminBillingPaymentEventLabel(status))}</span></div>
    <div class="order-line"><strong>Pagamento:</strong> ${adminMoney(event.amount_cents)} • ${esc(adminPaymentMethodLabel(event.payment_method))}</div>
    <div class="tiny muted">ID conciliável: ${esc(event.reconciliation_key)}${event.payer_reference?' • pagador '+esc(event.payer_reference):''}</div>
    ${event.match_reason?`<div class="tiny muted">Conciliação: ${esc(adminBillingPaymentMatchReasonLabel(event.match_reason))}</div>`:''}
    ${event.provider_correlation_id?`<div class="tiny muted">Correlação TAMÃO/PSP: ${esc(event.provider_correlation_id)}</div>`:''}
    ${matched&&event.payment_request_id?`<div class="notice success" style="margin-top:10px"><strong>Correspondência exata encontrada.</strong><br>Valor e identificador coincidem com uma solicitação pendente.</div><div class="order-actions"><button class="secondary small" onclick="adminFocusFinanceRecord('request','${esc(event.payment_request_id)}')">Revisar solicitação conciliada</button></div>`:''}
    ${review?`<div class="notice" style="margin-top:10px"><strong>Revisão obrigatória.</strong><br>O evento não movimentou saldo porque não houve correspondência exata e única.</div><div class="order-actions"><button class="secondary small" onclick="adminBillingPaymentEventAction('${esc(event.id)}','recheck')">Reprocessar conciliação</button><button class="ghost small" onclick="adminBillingPaymentEventAction('${esc(event.id)}','ignore')">Ignorar evento</button></div>`:''}
  </article>`;
}

/* V1.188 — database-wide historical numbers, never estimated from recent rows. */
function adminPlatformReceiptsValid(data){
  const amount=v=>Number.isSafeInteger(v)&&v>=0;
  const kinds=['billing','coupon','mobility','advertising'];
  const statuses=['net_verified','awaiting_report','coverage_incomplete','provider_unavailable','requires_review','reversed'];
  if(data?.source!=='platform_receipt_net_summary'||data.readOnly!==true||data.moneyMoved!==false||
    data.merchantFundsIncluded!==false||data.accountBalanceVerified!==false||
    !amount(data.totalCount)||!amount(data.returnedCount)||data.returnedCount>30||
    data.returnedCount!==Math.min(30,data.totalCount)||data.truncated!==(data.totalCount>30)||
    !Number.isFinite(Date.parse(String(data.generatedAt||'')))||!data.kindTotals||
    !Array.isArray(data.rows)||data.rows.length!==data.returnedCount)return false;
  let total=0;
  for(const kind of kinds){
    const r=data.kindTotals[kind];
    if(!r||!['count','grossCents','verifiedCount','verifiedNetCents','reversedCount','pendingCount'].every(k=>amount(r[k]))||
      r.verifiedCount+r.reversedCount+r.pendingCount!==r.count||r.verifiedNetCents>r.grossCents)return false;
    total+=r.count;
  }
  return total===data.totalCount&&data.rows.every(r=>kinds.includes(r.kind)&&statuses.includes(r.netStatus)&&
    /^[0-9a-f-]{36}$/i.test(String(r.resourceId||''))&&amount(r.grossCents)&&r.grossCents>0&&
    Number.isFinite(Date.parse(String(r.paidAt||'')))&&
    (r.netCents===null||amount(r.netCents)&&r.netCents>0&&r.netCents<=r.grossCents)&&
    (r.netStatus!=='net_verified'||r.netCents!==null&&Number.isFinite(Date.parse(String(r.verifiedAt||'')))&&
      String(r.evidenceReference||'').startsWith('mp-release:')));
}

// Export only complete, classified aggregates; omit individual identifiers and receipts.
function adminPlatformReceiptsCsv(data){
  if(!adminPlatformReceiptsValid(data))return null;
  const keys=['billing','coupon','mobility','advertising'];
  const labels={billing:'Planos e taxas de revendas',coupon:'Pacotes de cupons',mobility:'Planos e taxas de motoristas',advertising:'Publicidade'};
  const stamp=new Date(data.generatedAt).toISOString();
  const header=['fonte','gerado_em_utc','modalidade','recebimentos','bruto_historico_centavos','quantidade_liquido_conferido','liquido_conferido_centavos','quantidade_pendente','quantidade_estornada_ou_em_revisao','escopo','saldo_bancario_verificado','lucro_verificado'];
  const lines=keys.map(key=>{
    const r=data.kindTotals[key];
    return ['platform_receipt_net_summary',stamp,labels[key],r.count,r.grossCents,r.verifiedCount,r.verifiedNetCents,r.pendingCount,r.reversedCount,'historico integral por modalidade','nao','nao'].join(';');
  });
  return '\uFEFF'+[header.join(';'),...lines].join('\r\n')+'\r\n';
}
function adminDownloadPlatformReceiptsCsv(){
  if(!adminReady()||adminRuntime.section!=='finance'||!adminRoleCanSection('finance')||
    !['superadmin','finance'].includes(adminCurrentRole()))return false;
  const state=adminRuntime.financeHistory;
  if(state?.loading||state?.error||!adminFinanceHistoryIsFresh(state)){
    toast('Atualize o histórico financeiro antes de exportar.');return false;
  }
  const csv=adminPlatformReceiptsCsv(state.data.platformReceipts);
  if(!csv){toast('Recebimentos sem comprovação suficiente para exportação.');return false;}
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  try{
    const link=document.createElement('a');
    link.href=url;
    link.download='tamao-recebimentos-'+new Date(state.data.platformReceipts.generatedAt).toISOString().slice(0,10)+'.csv';
    document.body.appendChild(link);
    try{link.click();}finally{link.remove();}
    return true;
  }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
function adminPlatformReceiptsView(data,canExport=false){
  if(!adminPlatformReceiptsValid(data))return `<div class='notice'>Conciliação dos recebimentos indisponível. Atualize o histórico.</div>`;
  const labels={billing:'Planos e taxas de revendas',coupon:'Pacotes de cupons',mobility:'Planos e taxas de motoristas',advertising:'Publicidade'};
  const statuses={net_verified:'Líquido conferido',awaiting_report:'Aguardando relatório',coverage_incomplete:'Relatório incompleto',provider_unavailable:'Conferência indisponível',requires_review:'Conferir divergência',reversed:'Estornado ou em revisão após pagamento'};
  // Aggregate the authoritative, mutually classified receipt kinds, not the 30-row sample.
  const aggregateKeys=['count','grossCents','verifiedCount','verifiedNetCents','reversedCount','pendingCount'];
  const aggregate=Object.fromEntries(aggregateKeys.map(k=>[k,0]));
  for(const kind of Object.keys(labels)){
    for(const key of aggregateKeys){
      aggregate[key]+=data.kindTotals[kind][key];
      if(!Number.isSafeInteger(aggregate[key]))
        return `<div class='notice danger'>Totais consolidados indisponíveis: limite de cálculo seguro excedido.</div>`;
    }
  }
  const coverage=aggregate.count?Math.floor(1000*(aggregate.verifiedCount/aggregate.count))/10:null;
  const summary=`<div class='admin-managerial-grid' aria-label='Posição consolidada dos recebimentos da plataforma'>
    <div class='admin-managerial-stat'><small>Bruto histórico registrado</small><strong>${adminMoney(aggregate.grossCents)}</strong><span>${aggregate.count} recebimento(s), inclusive estornos e revisões. Não é faturamento contábil.</span></div>
    <div class='admin-managerial-stat'><small>Líquido liberado e conferido</small><strong>${adminMoney(aggregate.verifiedNetCents)}</strong><span>${aggregate.verifiedCount} recebimento(s) com evidência de liberação no PSP. Não é saldo bancário.</span></div>
    <div class='admin-managerial-stat'><small>Aguardando comprovação</small><strong>${aggregate.pendingCount}</strong><span>Recebimentos ainda sem evidência de líquido suficiente.</span></div>
    <div class='admin-managerial-stat'><small>Estornados ou em revisão</small><strong>${aggregate.reversedCount}</strong><span>Não compõem o líquido conferido atual.</span></div>
  </div>
  <p class='tiny muted'>Cobertura de comprovação por quantidade: ${coverage===null?'Sem recebimentos para medir':coverage.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'} • fonte gerada em ${esc(formatDateTime(data.generatedAt))}. Totais de todo o histórico por modalidade, não apenas dos 30 registros exibidos. Não some com o histórico de taxas e pacotes abaixo, que pode incluir as mesmas operações.</p>`;
  const totals=Object.entries(labels).map(([kind,label])=>{
    const r=data.kindTotals[kind];
    return `<div class='admin-managerial-row'><div><strong>${esc(label)}</strong><small>${r.count} recebimento(s) • ${r.pendingCount} aguardando conferência • ${r.reversedCount} estornado(s) ou em revisão</small></div><div class='admin-finance-history-amount'><strong>${adminMoney(r.verifiedNetCents)} liberados e conferidos</strong><small>Bruto histórico: ${adminMoney(r.grossCents)}</small></div></div>`;
  }).join('');
  const rows=data.rows.map(r=>`<div class='admin-managerial-row'><div><strong>${esc(labels[r.kind])} • ${esc(statuses[r.netStatus])}</strong><small>${esc(formatDateTime(r.paidAt))} • ${esc(r.resourceId.slice(0,8))}</small>${r.evidenceReference?`<small>Comprovante: ${esc(r.evidenceReference)}</small>`:''}</div><div class='admin-finance-history-amount'><strong>Bruto: ${adminMoney(r.grossCents)}</strong><small>${r.netStatus==='net_verified'?'Líquido conferido':r.netStatus==='reversed'?'Líquido anterior à revisão/estorno':'Último líquido registrado'}: ${r.netCents===null?'aguardando comprovação':adminMoney(r.netCents)}</small>${r.lastCheckedAt?`<small>Conferido em ${esc(formatDateTime(r.lastCheckedAt))}</small>`:''}</div></div>`).join('');
  return `<div class='card flat'><div class='section-head'><div><h3>Conciliação automática dos recebimentos</h3><p class='tiny muted'>Exportação gerencial: valores em centavos, sem dados pessoais ou comprovantes individuais.</p></div><button type='button' class='secondary small' onclick='adminDownloadPlatformReceiptsCsv()' ${canExport?'':'disabled'}>Exportar CSV</button></div><p class='tiny muted'>O relatório do Mercado Pago confere o líquido liberado de planos, cupons, motoristas e publicidade. Vendas recebidas diretamente pelas revendas ficam fora destes totais.</p>${summary}${totals}<details><summary>Ver recebimentos e comprovantes (${data.returnedCount}${data.truncated?' mais recentes de '+data.totalCount:''})</summary>${rows||`<p class='tiny muted'>Nenhum recebimento confirmado no histórico.</p>`}</details><p class='tiny muted'>São liberações conferidas no provedor. Os valores não representam saldo atual da conta, lucro ou repasse bancário. Liberações anteriores de pagamentos estornados ficam apenas no histórico.</p></div>`;
}

function adminFinanceHistoryIsFresh(state,now=Date.now()){
  if(!state?.data||!state.checkedAt)return false;
  const t=Date.parse(state.checkedAt);
  return Number.isFinite(t)&&t<=now+60000&&now-t<=10*60000;
}
async function adminLoadFinanceHistory({force=false}={}){
  if(adminRuntime.status!=='ready'||!adminRuntime.session)return;
  if(!['superadmin','finance'].includes(adminCurrentRole()))return;
  const state=adminRuntime.financeHistory||{};
  if(state.loading||(!force&&adminFinanceHistoryIsFresh(state)))return;
  const session=adminRuntime.session;
  adminRuntime.financeHistory={...state,loading:true,error:null};
  render();
  try{
    const data=await adminInvoke({action:'finance-receipts-history'});
    if(session!==adminRuntime.session||adminRuntime.status!=='ready'||!['superadmin','finance'].includes(adminCurrentRole()))return;
    const numeric=v=>Number.isSafeInteger(v)&&v>=0;
    if(data?.source!=='database_complete'||!Array.isArray(data.monthly)||data.monthly.length!==6
      ||!data.kindTotals||!Number.isFinite(Date.parse(String(data.generatedAt||'')))||!adminPlatformReceiptsValid(data.platformReceipts)
      ||!['package_purchase','statement_payment','refund_recovery'].every(key=>{
        const row=data.kindTotals[key];
        return row&&['approvedCents','linkedRefundCents','approved30dCents','linkedRefund30dCents','approvedCount','linkedRefundCount'].every(field=>numeric(row[field]));
      })||!numeric(data.unlinkedRefundCount)||!numeric(data.unlinkedRefundCents)
      ||!numeric(data.unverifiableApprovedCount)||!data.monthly.every(row=>
        /^\d{4}-\d{2}$/.test(String(row.month||''))
        &&numeric(row.approvedCents)&&numeric(row.linkedRefundCents)&&numeric(row.approvedCount)))
      throw new Error('Os totais históricos retornaram um formato inesperado.');
    adminRuntime.financeHistory={data,loading:false,error:null,checkedAt:new Date().toISOString()};
  }catch(e){
    if(session===adminRuntime.session){
      adminRuntime.financeHistory={...state,loading:false,error:String(e?.message||e),checkedAt:state.checkedAt||null};
    }
  }finally{if(session===adminRuntime.session)render();}
}
/* V1.189 — only completed Brazilian calendar months compared; no revenue inference. */
function adminFinanceMonthlyComparison(data){
  const fail=reason=>({ok:false,reason});
  if(data?.source!=='database_complete'||!Array.isArray(data.monthly)||data.monthly.length!==6)
    return fail('Não há seis meses consecutivos com fonte verificável.');
  const generatedAt=new Date(data.generatedAt);
  if(!Number.isFinite(generatedAt.getTime()))return fail('Data de referência indisponível.');
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(generatedAt);
  const year=parts.find(x=>x.type==='year')?.value;
  const month=parts.find(x=>x.type==='month')?.value;
  const referenceMonth=year&&month?year+'-'+month:null;
  const rows=data.monthly;
  let previousIndex=null;
  for(const r of rows){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(r?.month||'')))
      return fail('Períodos mensais inconsistentes.');
    const [yy,mm]=r.month.split('-').map(Number);
    const index=yy*12+mm-1;
    if(previousIndex!==null&&index!==previousIndex+1)
      return fail('Há meses ausentes ou repetidos no histórico.');
    previousIndex=index;
    if(!['approvedCents','linkedRefundCents','approvedCount'].every(k=>
      Number.isSafeInteger(r[k])&&r[k]>=0))
      return fail('Valores mensais inválidos.');
    if(!Number.isSafeInteger(r.approvedCents-r.linkedRefundCents)||
      r.netAfterLinkedRefundsCents!==r.approvedCents-r.linkedRefundCents)
      return fail('Os totais e reembolsos não conferem.');
  }
  if(rows[5].month!==referenceMonth)
    return fail('Período atual diferente da referência do servidor.');
  const previous=rows[3],latest=rows[4],partial=rows[5];
  const delta=(a,b)=>Number.isSafeInteger(a-b)?a-b:null;
  const approvedDelta=delta(latest.approvedCents,previous.approvedCents);
  const refundDelta=delta(latest.linkedRefundCents,previous.linkedRefundCents);
  const netDelta=delta(latest.netAfterLinkedRefundsCents,previous.netAfterLinkedRefundsCents);
  const countDelta=delta(latest.approvedCount,previous.approvedCount);
  if([approvedDelta,refundDelta,netDelta,countDelta].some(x=>x===null))
    return fail('Variação fora do limite seguro de cálculo.');
  const percentage=previous.approvedCents>0?100*approvedDelta/previous.approvedCents:null;
  return {ok:true,previous,latest,partial,referenceMonth,approvedDelta,refundDelta,
    netDelta,countDelta,percentage:Number.isFinite(percentage)?percentage:null,
    firstActivity:previous.approvedCents===0&&latest.approvedCents>0,
    noActivity:previous.approvedCents===0&&latest.approvedCents===0};
}
function adminFinanceMonthlyComparisonView(data){
  if(!adminRoleCanSection('finance'))return '';
  const m=adminFinanceMonthlyComparison(data);
  if(!m.ok)return `<div class='notice danger admin-finance-monthly'><strong>Comparação indisponível.</strong><br>${esc(m.reason)} Não foram calculadas variações a partir de períodos incompletos.</div>`;
  const signedMoney=c=>(c>0?'+':c<0?'−':'')+adminMoney(Math.abs(c));
  const netMoney=c=>Number.isSafeInteger(c)?(c<0?'−':'')+adminMoney(Math.abs(c)):'—';
  const percentage=m.noActivity?'Sem movimentação nos meses comparados'
    :m.firstActivity?'Início de atividade no último mês fechado'
    :m.percentage===null?'Sem base percentual comparável'
    :(m.percentage>0?'+':'')+m.percentage.toLocaleString('pt-BR',{maximumFractionDigits:1})+'% ante o mês anterior';
  const largest=Math.max(...data.monthly.map(r=>r.approvedCents),0);
  const bars=data.monthly.map(r=>{
    const progress=largest>0?Math.round(r.approvedCents/largest*100):0;
    const current=r.month===m.referenceMonth;
    return `<div class='admin-finance-month-row'><span>${esc(r.month)}${current?' <small>(parcial)</small>':''}</span><div class='admin-finance-month-track' aria-hidden='true'><i style='width:${progress}%'></i></div><strong>${adminMoney(r.approvedCents)}</strong></div>`;
  }).join('');
  return `<section class='admin-finance-monthly' aria-label='Comparação financeira entre meses fechados'>
    <div class='section-head'><div><span class='section-kicker'>DESEMPENHO ENTRE MESES</span><h3>${esc(m.latest.month)} comparado com ${esc(m.previous.month)}</h3><p>Apenas meses encerrados são comparados. ${esc(m.referenceMonth)} está em andamento e aparece apenas na evolução, sem projeção.</p></div></div>
    <div class='admin-finance-trend-grid'>
      <div class='admin-managerial-stat'><small>Aprovações registradas • ${esc(m.latest.month)}</small><strong>${adminMoney(m.latest.approvedCents)}</strong><span>${esc(percentage)} • diferença ${signedMoney(m.approvedDelta)}</span></div>
      <div class='admin-managerial-stat'><small>Após reembolsos vinculados</small><strong>${netMoney(m.latest.netAfterLinkedRefundsCents)}</strong><span>Diferença ante ${esc(m.previous.month)}: ${signedMoney(m.netDelta)}. Pode ser negativo.</span></div>
      <div class='admin-managerial-stat'><small>Reembolsos vinculados</small><strong>${adminMoney(m.latest.linkedRefundCents)}</strong><span>Variação: ${signedMoney(m.refundDelta)}. Podem se referir a aprovações antigas.</span></div>
      <div class='admin-managerial-stat'><small>Quantidade de aprovações</small><strong>${Number(m.latest.approvedCount)}</strong><span>Variação: ${m.countDelta>0?'+':''}${m.countDelta} evento(s)</span></div>
    </div>
    <div class='card flat'><h3>Valores aprovados mês a mês</h3><div class='admin-finance-month-bars'>${bars}</div>
      <p class='tiny muted'>Escala relativa ao maior mês exibido; os valores exatos ficam à direita. O mês atual é parcial. Inclui pacotes, D+1 e recuperações; não é receita por competência, lucro ou saldo no PSP.</p>
    </div>
  </section>`;
}

/* V1.190 — source-authoritative, scoped merchant finance, no direct financial actions. */
function adminMerchantFinanceIsFresh(state,now=Date.now()){
  if(!state?.data||!state.checkedAt)return false;
  const t=Date.parse(state.checkedAt);
  return Number.isFinite(t)&&t<=now+60000&&now-t<=10*60000;
}
function adminMerchantFinanceValidate(data){
  const integers=['creditBalanceCents','creditReservedCents','recordedFees30dCents','openReceivablesCents','openStatementCount','openStatementCents','overdueStatementCount','overdueStatementCents','approvedPaymentCount','approvedDailyCents','approvedPackagesCents','approvedRecoveriesCents','pendingPaymentCount','pendingPaymentCents','unverifiableApprovedCount','linkedRefundCount','linkedRefundCents'];
  const numberSafe=n=>Number.isSafeInteger(n)&&n>=0;
  if(data?.source!=='database_complete_per_merchant'||data.rowLimit!==200
    ||!numberSafe(data.totalMerchants)||!Array.isArray(data.rows)
    ||data.rows.length>200||data.rows.length>data.totalMerchants
    ||!Number.isFinite(Date.parse(String(data.generatedAt||''))))return false;
  const ids=new Set();
  for(const row of data.rows){
    if(!row||typeof row.merchantId!=='string'
      ||!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(row.merchantId)
      ||ids.has(row.merchantId)
      ||typeof row.merchantName!=='string'
      ||typeof row.city!=='string'
      ||typeof row.state!=='string'
      ||typeof row.salesHold!=='boolean'
      ||!integers.every(key=>numberSafe(row[key]))
      ||row.overdueStatementCents>row.openStatementCents
      ||row.overdueStatementCount>row.openStatementCount
      ||row.creditReservedCents>row.creditBalanceCents
    )return false;
    ids.add(row.merchantId);
  }
  return true;
}
async function adminLoadMerchantFinance({force=false}={}){
  if(adminRuntime.status!=='ready'||!adminRuntime.session)return;
  if(!['superadmin','finance'].includes(adminCurrentRole()))return;
  const old=adminRuntime.merchantFinance||{};
  if(old.loading||(!force&&adminMerchantFinanceIsFresh(old)))return;
  const session=adminRuntime.session;
  adminRuntime.merchantFinance={...old,loading:true,error:null};
  render();
  try{
    const data=await adminInvoke({action:'finance-merchant-performance'});
    if(session!==adminRuntime.session||adminRuntime.status!=='ready'
      ||!['superadmin','finance'].includes(adminCurrentRole()))return;
    if(!adminMerchantFinanceValidate(data))throw new Error('Indicadores por revenda indisponíveis ou inconsistentes.');
    adminRuntime.merchantFinance={data,loading:false,error:null,checkedAt:new Date().toISOString()};
  }catch(e){
    if(session===adminRuntime.session)
      adminRuntime.merchantFinance={...old,loading:false,error:String(e?.message||e),checkedAt:old.checkedAt||null};
  }finally{if(session===adminRuntime.session)render();}
}
function adminMerchantFinanceFilter(value){
  const query=String(value||'').trim().toLocaleLowerCase('pt-BR');
  let visible=0;
  document.querySelectorAll('.admin-merchant-finance-row').forEach(row=>{
    const match=String(row.dataset.search||'').includes(query);
    row.hidden=!match;
    if(match)visible++;
  });
  const count=document.getElementById('admin-merchant-finance-visible');
  if(count)count.textContent=String(visible);
  const empty=document.getElementById('admin-merchant-finance-no-match');
  if(empty)empty.hidden=visible>0;
}
function adminMerchantFinanceView(){
  if(!adminRoleCanSection('finance')||!['superadmin','finance'].includes(String(adminCurrentRole())))return '';
  const state=adminRuntime.merchantFinance||{};
  const data=state.data;
  const recent=adminMerchantFinanceIsFresh(state);
  const m=c=>adminMoney(c);
  const riskCount=data?data.rows.filter(r=>r.overdueStatementCents>0||r.salesHold).length:0;
  const cards=data?data.rows.map(r=>{
    const city=r.city+' / '+r.state;
    const attention=r.overdueStatementCents>0||r.salesHold;
    const label=attention?'REVISÃO':'SEM ATRASO D+1 REGISTRADO';
    const search=(r.merchantName+' '+city).toLocaleLowerCase('pt-BR');
    return `<article class='card flat admin-merchant-finance-row' data-search='${esc(search)}'>
      <div class='order-head'><div><strong>${esc(r.merchantName)}</strong><br><small>${esc(city)} • ${esc(r.planKey||'Plano não informado')}</small></div><span class='status-pill ${attention?'offline':'online'}'>${label}</span></div>
      <div class='admin-merchant-finance-kpis'>
        <div><small>Taxas registradas • 30 dias</small><strong>${m(r.recordedFees30dCents)}</strong></div>
        <div><small>D+1 em aberto</small><strong>${m(r.openStatementCents)}</strong><small>${Number(r.openStatementCount)} fechamento(s)</small></div>
        <div><small>D+1 vencido (incluído no aberto)</small><strong>${m(r.overdueStatementCents)}</strong><small>${Number(r.overdueStatementCount)} vencimento(s)</small></div>
        <div><small>Crédito pré-pago em conta</small><strong>${m(r.creditBalanceCents)}</strong><small>${m(r.creditReservedCents)} reservado(s)</small></div>
      </div>
      <details class='admin-merchant-finance-details'><summary>Ver recebimentos e pendências</summary>
        <div class='admin-managerial-rows'>
          <div class='admin-managerial-row'><span>Taxas D+1 aprovadas</span><strong>${m(r.approvedDailyCents)}</strong></div>
          <div class='admin-managerial-row'><span>Pacotes aprovados (adiantamento)</span><strong>${m(r.approvedPackagesCents)}</strong></div>
          <div class='admin-managerial-row'><span>Recuperações aprovadas</span><strong>${m(r.approvedRecoveriesCents)}</strong></div>
          <div class='admin-managerial-row'><span>Refunds vinculados (PSP)</span><strong>${m(r.linkedRefundCents)}</strong></div>
          <div class='admin-managerial-row'><span>Pagamento informado, pendente de aprovação</span><strong>${m(r.pendingPaymentCents)}</strong></div>
        </div>
        ${r.unverifiableApprovedCount?`<div class='notice danger'>${Number(r.unverifiableApprovedCount)} aprovação(ões) sem valor ou data verificável.</div>`:''}
        <p class='tiny muted'>${Number(r.approvedPaymentCount)} pagamento(s) aprovado(s) e ${Number(r.pendingPaymentCount)} em conferência. Histórico acumulado; não é extrato bancário.</p>
      </details>
    </article>`;
  }).join(''):'';
  return `<section class='section admin-merchant-finance' aria-label='Desempenho financeiro por revenda'>
    <div class='section-head'><div><span class='section-kicker'>CONTROLADORIA POR REVENDA</span><h2>Desempenho financeiro dos parceiros</h2><p>Taxas do TAMÃO, recebimentos e pendências separados por revenda e município. A receita das vendas continua pertencendo à revenda.</p></div>
      <button type='button' class='secondary small' onclick='adminLoadMerchantFinance({force:true})' ${state.loading?'disabled':''}>${state.loading?'Consultando…':'Atualizar revendas'}</button></div>
    ${state.error?`<div class='notice danger'>${esc(state.error)}</div>`:''}
    ${!data?`<div class='empty card'>${state.loading?'Consultando posição financeira por revenda…':'A consulta financeira por revenda ainda não foi validada.'}</div>`:
    `<p class='tiny muted'>Fonte: banco completo por revenda • ${esc(formatDateTime(data.generatedAt))} • ${recent?'atualizado':'desatualizado — confirme novamente'}. ${Number(data.totalMerchants)} revenda(s) cadastrada(s); ${data.rows.length} exibida(s), ordenadas por atraso e valores em aberto.</p>
      ${data.totalMerchants>data.rows.length?`<div class='notice'>Exibição limitada às 200 revendas prioritárias. Os valores desta lista não representam toda a operação.</div>`:''}
      ${data.rows.length?`<div class='admin-merchant-finance-tools'>
        <label for='admin-merchant-finance-search'>Buscar revenda ou município</label>
        <input id='admin-merchant-finance-search' type='search' class='input' placeholder='Revenda, município ou UF' oninput='adminMerchantFinanceFilter(this.value)' autocomplete='off'>
        <span class='tiny muted'><span id='admin-merchant-finance-visible'>${data.rows.length}</span> na lista • ${riskCount} com alerta de atraso ou bloqueio</span>
      </div>
      <div class='admin-merchant-finance-list'>${cards}</div>
      <div id='admin-merchant-finance-no-match' class='empty card' hidden>Nenhuma revenda encontrada nesta lista.</div>`:
      `<div class='empty card'>Nenhuma revenda cadastrada. O painel exibirá os resultados automaticamente quando houver parceiros com dados reais.</div>`}
      <p class='tiny muted'>D+1 vencido faz parte do total aberto; não somar. Taxas registradas não provam recebimento. Pacotes pré-pagos, saldo de crédito e recuperações não devem ser confundidos com receita por competência. Consultas somente leitura.</p>`}
  </section>`;
}

function adminFinanceHistoryView(){
  if(!adminRoleCanSection('finance'))return '';
  const state=adminRuntime.financeHistory||{};
  const data=state.data;
  const fresh=adminFinanceHistoryIsFresh(state);
  const netMoney=c=>Number.isSafeInteger(c)?(c<0?'−':'')+adminMoney(Math.abs(c)):'—';
  const types=[
    ['package_purchase','Pacotes de crédito','Pré-pagamento para taxas futuras; não equivale a receita ganha'],
    ['statement_payment','Taxas diárias D+1','Cobranças de taxas já apuradas'],
    ['refund_recovery','Recuperações de refund','Ressarcimentos, não vendas novas']
  ];
  const rows=data?types.map(([kind,label,detail])=>{
    const x=data.kindTotals[kind];
    if(!x)return '';
    return `<div class='admin-managerial-row'><div><strong>${esc(label)}</strong><small>${esc(detail)} • ${Number(x.approvedCount)} aprovação(ões) no histórico</small></div><div class='admin-finance-history-amount'><strong>${adminMoney(x.approvedCents)}</strong><small>Reembolsos vinculados: ${adminMoney(x.linkedRefundCents)}</small><small>Após reembolsos: ${netMoney(x.netAfterLinkedRefundsCents)}</small><small>Últimos 30 dias: ${adminMoney(x.approved30dCents)}</small></div></div>`;
  }).join(''):'';
  const months=data?data.monthly.map(row=>
    `<tr><th scope='row'>${esc(row.month)}</th><td>${adminMoney(row.approvedCents)}</td><td>${adminMoney(row.linkedRefundCents)}</td><td>${netMoney(row.netAfterLinkedRefundsCents)}</td></tr>`
  ).join(''):'';
  const warnings=data&&(Number(data.unlinkedRefundCount)>0||Number(data.unverifiableApprovedCount)>0)
    ?`<div class='notice danger'><strong>Dados para conferir.</strong><br>${Number(data.unlinkedRefundCount)} reembolso(s) não vinculado(s) a aprovações • ${adminMoney(data.unlinkedRefundCents)} • ${Number(data.unverifiableApprovedCount)} aprovação(ões) sem classificação ou comprovação completa. O líquido exibido considera apenas reembolsos vinculados.</div>`:'';
  return `<section class='section admin-finance-history' aria-label='Histórico financeiro completo'>
    <div class='section-head'><div><span class='section-kicker'>HISTÓRICO CONSOLIDADO</span><h2>Recebimentos aprovados no TAMÃO</h2><p>Todos os registros elegíveis do banco, sem limite de paginação. Aprovado pelo Financeiro não substitui o extrato do provedor.</p></div><button type='button' class='secondary small' onclick='adminLoadFinanceHistory({force:true})' ${state.loading?'disabled':''}>${state.loading?'Conferindo…':'Atualizar histórico'}</button></div>
    ${state.error?`<div class='notice danger'>${esc(state.error)}</div>`:''}
    ${!data?`<div class='card flat'><p class='tiny muted'>${state.loading?'Consultando histórico completo…':'Ainda não há consulta histórica validada nesta sessão.'}</p></div>`:
    `<div class='tiny muted'>Fonte: banco completo • gerado em ${esc(formatDateTime(data.generatedAt))} • ${fresh?'Consulta recente':'Consulta desatualizada: confirme novamente'}</div>
     ${warnings}
     ${adminPlatformReceiptsView(data.platformReceipts,fresh&&!state.error&&!state.loading)}
     <div class='card flat'><h3>Histórico por tipo de recebimento</h3>${rows}</div>
     ${adminFinanceMonthlyComparisonView(data)}
     <div class='card flat' style='margin-top:12px'><h3>Evolução dos últimos seis meses</h3><div class='admin-finance-history-scroll'><table><thead><tr><th>Mês</th><th>Aprovado</th><th>Refund vinculado</th><th>Após refunds</th></tr></thead><tbody>${months}</tbody></table></div></div>
     <p class='tiny muted'>Períodos mensais em horário de Brasília. O total após refunds é uma leitura operacional, não saldo bancário nem lucro líquido. Crédito antecipado e recuperação seguem separados da receita por competência.</p>`}
  </section>`;
}

/* V1.187 — management reading, not an accounting cash statement.
   Exact server aggregates and bounded receipt samples must never be summed together. */
// ERP directory: route to existing authorities, never create a parallel ledger.
function adminFinanceWorkflowDirectory(){
  if(!adminRoleCanSection('finance'))return '';
  const tasks=new Set(adminTaskNavChoices().map(t=>t.id));
  const isOwner=adminCurrentRole()==='superadmin';
  const entries=[
    {workspace:'expenses',title:'Despesas operacionais',detail:'Obrigações próprias, pagamentos declarados e correções.'},
    {task:'finance-billing',title:'Recebíveis, taxas e planos',detail:'Faturas das revendas, créditos e cobranças D+1.'},
    {task:'finance-reconciliation',title:'Conciliação e obrigações',detail:'Taxas, reembolsos, reversões e filas de processamento.'},
    {task:'growth-benefits',title:'Benefícios, fundo e indicações',detail:'Acompanhe as regras, benefícios e controles da Rede.'},
    {task:'growth-budget',title:'Investimentos e despesas de divulgação',detail:'Aportes, orçamentos e despesas declaradas por campanha.'},
    {task:'ads-finance',title:'Publicidade por créditos',detail:'Configuração comercial da carteira e vendas publicitárias.'},
    {task:'ads-refunds',title:'Reembolsos de publicidade',detail:'Consulte o fluxo de revisão e devolução de créditos.'},
    {workspace:'policy',title:'Política econômica e Clube',detail:'Regras de pedidos futuros, cobertura e liberação de cupons.'},
    {workspace:'operator',ownerOnly:true,title:'Identidade empresarial',detail:'Preparação para CNPJ e transição formal, sem migrar automaticamente.'},
    {task:'finance-homologation',title:'Comprovação de pagamentos',detail:'Consulte recibos e confirme pagamentos existentes, sem emitir novo Pix.'}
  ];
  const visible=entries.filter(e=>e.task?tasks.has(e.task):(!e.ownerOnly||isOwner)&&ADMIN_FINANCE_WORKSPACES.some(w=>w.id===e.workspace));
  const cards=visible.map(e=>{
    const action=e.task?"adminOpenTask('"+e.task+"')":"adminSetFinanceWorkspace('"+e.workspace+"')";
    return '<button type="button" class="admin-finance-area" onclick="'+action+'"><strong>'+esc(e.title)+'</strong><small>'+esc(e.detail)+'</small></button>';
  }).join('');
  return '<section class="section" aria-label="Mapa da controladoria"><details id="admin-finance-related-areas" class="admin-finance-related-areas"><summary>Outras áreas e integrações financeiras</summary><div class="section-head"><div>'+
    '<span class="section-kicker">ERP • CONTROLADORIA INTEGRADA</span><h2>Controles relacionados</h2>'+
    '<p>Acesse os controles oficiais existentes, sem cadastrar valores novamente nem misturar fontes financeiras.</p></div></div>'+
    '<div class="admin-finance-areas" role="group" aria-label="Áreas financeiras integradas">'+cards+'</div>'+
    '<details><summary>O que ainda não é um demonstrativo contábil completo?</summary>'+
    '<p>Os controles atuais distinguem taxas geradas, cobranças, créditos, benefícios, aportes e despesas de divulgação declaradas. Uma despesa declarada não comprova liquidação bancária.</p>'+
    '<p>Saldo bancário livre, despesas gerais, impostos e lucro líquido exigem fontes completas e conciliação próprias. Nenhum desses totais deve ser inferido somando os indicadores parciais deste painel.</p>'+
    '</details></details></section>';
}

function adminFinanceManagementSnapshot(d){
  const billing=d?.merchantBilling||{};
  const requests=Array.isArray(billing.paymentRequests)?billing.paymentRequests:[];
  const kinds={
    package_purchase:{count:0,cents:0},
    statement_payment:{count:0,cents:0},
    refund_recovery:{count:0,cents:0}
  };
  const safeCents=value=>{
    if(value===null||value===undefined||value==='')return null;
    const n=Number(value);
    return Number.isSafeInteger(n)&&n>=0?n:null;
  };
  const seen=new Set();
  let amountUnavailable=0;
  for(const req of requests){
    if(!req||req.status!=='approved'||!Object.hasOwn(kinds,req.request_kind))continue;
    const id=String(req.id||'');
    if(!id||seen.has(id))continue;
    seen.add(id);
    const amount=safeCents(req.received_amount_cents);
    const bucket=kinds[req.request_kind];
    bucket.count++;
    if(amount===null||!Number.isSafeInteger(bucket.cents+amount)){
      amountUnavailable++;
    }else bucket.cents+=amount;
  }
  return {
    generated30d:safeCents(d?.businessMetrics?.platformFeeGeneratedCents30d),
    openDaily:safeCents(billing.metrics?.openStatementCents),
    overdueDaily:safeCents(billing.metrics?.overdueStatementCents),
    pendingReview:safeCents(billing.metrics?.pendingPaymentCents),
    disputes:safeCents(billing.reconciliation?.issueCount),
    kinds,approvedCount:seen.size,amountUnavailable,
    recordsShown:requests.length,recordsCapped:requests.length>=300,
    totalsAvailable:!!billing.metrics&&!!billing.reconciliation&&!!d?.businessMetrics,
    directMerchantPayments:billedDirect(d)
  };
}
function billedDirect(d){
  return d?.merchantPayments?.fundsOwner==='merchant'
    &&d?.merchantPayments?.tamaoReceivesSaleProceeds===false;
}
function adminFinanceManagementView(d){
  if(!adminRoleCanSection('finance'))return '';
  const s=adminFinanceManagementSnapshot(d);
  const money=value=>value===null?'—':adminMoney(value);
  const bucket=(kind,label,detail)=>{
    const b=s.kinds[kind];
    return `<div class='admin-managerial-row'><div><strong>${label}</strong><small>${detail} • ${b.count} confirmação(ões) na amostra</small></div><strong>${adminMoney(b.cents)}</strong></div>`;
  };
  const updated=adminRuntime.lastSyncAt&&Number.isFinite(Date.parse(adminRuntime.lastSyncAt))
    ?formatDateTime(adminRuntime.lastSyncAt):'horário da atualização indisponível';
  return `<section class='section admin-finance-management' aria-label='Resumo financeiro gerencial'>
    <div class='section-head'><div><span class='section-kicker'>CONTROLE GERENCIAL</span><h2>O dinheiro do TAMÃO, sem confundir com as vendas</h2><p>Taxas geradas, cobranças em aberto e recebimentos registrados têm naturezas diferentes. Consulte cada grupo separadamente.</p></div><span class='admin-data-freshness'>Dados de ${esc(updated)}</span></div>
    ${!s.totalsAvailable?`<div class='notice danger'><strong>Indicadores completos indisponíveis.</strong><br>Não interprete valores ausentes como zero. Atualize o painel e confira a conciliação.</div>`:''}
    <div class='admin-managerial-grid'>
      <div class='admin-managerial-stat'><small>Taxas TAMÃO geradas • 30 dias</small><strong>${money(s.generated30d)}</strong><span>Receita por competência; não comprova dinheiro recebido.</span></div>
      <div class='admin-managerial-stat'><small>D+1 ainda a receber</small><strong>${money(s.openDaily)}</strong><span>Inclui o vencido de ${money(s.overdueDaily)}. Não some os dois valores.</span></div>
      <div class='admin-managerial-stat'><small>Pagamentos informados • conferência</small><strong>${money(s.pendingReview)}</strong><span>Não é receita confirmada nem crédito liberado.</span></div>
      <div class='admin-managerial-stat'><small>Divergências na conciliação</small><strong>${s.disputes===null?'—':s.disputes}</strong><span>${s.disputes===null?'Sem diagnóstico disponível':s.disputes?'Necessitam revisão do Financeiro':'Nenhuma divergência informada pelo servidor'}.</span></div>
    </div>
    <div class='admin-managerial-details'>
      <div class='card flat'><h3>Recebimentos registrados por finalidade</h3>
        <p class='tiny muted'>Amostra das ${s.recordsShown} solicitações mais recentes carregadas (limite de 300). Apenas aprovadas, usando valores recebidos registrados; não é extrato bancário nem total histórico.</p>
        <div class='admin-managerial-rows'>
          ${bucket('package_purchase','Pacotes de crédito','Entrada antecipada para taxas futuras; não contabilizar tudo como receita')} 
          ${bucket('statement_payment','Cobranças diárias D+1','Pagamento de taxas já apuradas')} 
          ${bucket('refund_recovery','Recuperações de refund','Ressarcimentos; não são nova venda')} 
        </div>
        <small class='tiny muted'>${s.approvedCount} solicitação(ões) aprovada(s) com finalidade conhecida na amostra.${s.amountUnavailable?' '+s.amountUnavailable+' sem valor monetário confiável (excluídas das somas).':''}${s.recordsCapped?' Há registros anteriores fora da amostra.':''} Valores brutos, sem subtrair refunds ou ajustes posteriores.</small>
      </div>
      <div class='card flat'><h3>Separação financeira</h3>
        <div class='admin-managerial-rule'><strong>Vendas dos clientes</strong><span>${s.directMerchantPayments?'Pagas diretamente à revenda':'Rota de fundos sem confirmação neste resumo; conferir configuração'}. Não entram na receita do TAMÃO.</span></div>
        <div class='admin-managerial-rule'><strong>Crédito pré-pago</strong><span>Saldo disponível para taxas futuras é obrigação operacional, não caixa livre nem taxa já ganha.</span></div>
        <div class='admin-managerial-rule'><strong>Conciliação</strong><span>Consulte o PSP e os registros contábeis antes de aprovar ou reverter qualquer pagamento.</span></div>
        <p class='tiny muted'>Este resumo é somente leitura e não inicia cobranças, repasses ou estornos.</p>
      </div>
    </div>
  </section>`;
}

// Studio Premium: official read-only finance entry. No provider or payment actions.
function adminStudioPremiumValidate(x,days){
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const controls=['checkout','delivery','net','realization','pool','redemption','directCommission'];
 const orders=['orders','orderedGrossCents','confirmedOrders','confirmedGrossCents','historicalVerifiedNetCents','historicalRealizedNetCents','currentlyRealizedNetCents','blockedRealizedNetCents','reversedGrossCents','awaitingRelease','awaitingDelivery','awaitingCompletion','awaitingRecheck','reviewOrBlocked'];
 const pool=['sources','historicalMicrocents','pendingMicrocents','unallocatedMicrocents','reversedMicrocents','redeemableMicrocents','availableCents'];
 const direct=['awards','historicalCents','pendingCents','reversedCents','availableCents','policy'];
 const policy=['configured','accrualEnabled','inviterBps','maturityDays','termsApproved'];
 function validateStudioPremiumAdminSummary(x,days){
  if(!keys(x,['source','readOnly','moneyMoved','periodBasis','from','to','controls','orders','pool','direct','currency','microcentsPerCent','notBankBalance'])||
  x.source!=='studio_premium_admin_candidate_v1'||x.readOnly!==true||x.moneyMoved!==false||x.notBankBalance!==true||
  x.periodBasis!=='order_created_at'||x.currency!=='BRL'||x.microcentsPerCent!==1000000||
  !keys(x.controls,controls)||!controls.every(k=>typeof x.controls[k]==='boolean')||x.controls.redemption||x.controls.directCommission||
  !keys(x.orders,orders)||!orders.every(k=>integer(x.orders[k]))||!keys(x.pool,pool)||!pool.every(k=>integer(x.pool[k]))||!keys(x.direct,direct)||!direct.filter(k=>k!=='policy').every(k=>integer(x.direct[k]))||!keys(x.direct.policy,policy))return null;
  const d=x.direct,q=d.policy;
  if(typeof q.configured!=='boolean'||typeof q.accrualEnabled!=='boolean'||typeof q.termsApproved!=='boolean'||!integer(q.maturityDays)||q.maturityDays<7||q.maturityDays>60||q.configured!==(q.inviterBps!==null)||(q.configured&&(!integer(q.inviterBps)||q.inviterBps<1||q.inviterBps>500))||(q.accrualEnabled&&(!q.configured||!q.termsApproved)))return null;
  if(d.awards>x.orders.orders||d.awards>d.historicalCents||(d.awards===0)!==(d.historicalCents===0)||d.pendingCents+d.reversedCents!==d.historicalCents||d.availableCents!==0||d.historicalCents>Math.floor(x.orders.historicalRealizedNetCents/20))return null;
  const from=typeof x.from==='string'?Date.parse(x.from):NaN,to=typeof x.to==='string'?Date.parse(x.to):NaN;
  if(!Number.isFinite(from)||!Number.isFinite(to)||to> Date.now()+300000||to-from<days*86400000-7200000||to-from>days*86400000+7200000)return null;
  const o=x.orders,p=x.pool;
  if(o.confirmedOrders>o.orders||o.confirmedGrossCents>o.orderedGrossCents||o.historicalVerifiedNetCents>o.orderedGrossCents||
  o.historicalRealizedNetCents>o.historicalVerifiedNetCents||o.currentlyRealizedNetCents+o.blockedRealizedNetCents!==o.historicalRealizedNetCents||
  o.reversedGrossCents>o.orderedGrossCents||o.awaitingRelease+o.awaitingDelivery+o.awaitingCompletion+o.awaitingRecheck+o.reviewOrBlocked>o.orders||
  p.sources>o.orders||p.redeemableMicrocents!==0||p.availableCents!==0||p.pendingMicrocents+p.unallocatedMicrocents+p.reversedMicrocents!==p.historicalMicrocents)return null;
  return x;
 }
 return validateStudioPremiumAdminSummary(x,days);
}
function adminStudioPremiumActor(){
 const id=adminRuntime.session?.user?.id,role=adminRuntime.data?.currentAdmin?.admin_role;
 return adminReady()&&adminRuntime.section==='finance'&&adminFinanceWorkspaceCurrent()==='summary'&&
  ['finance','superadmin'].includes(role)&&adminRoleCanSection('finance',role)&&
  typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id)?{id,role}:null;
}
function adminStudioPremiumClear(){
 adminRuntime.studioPremiumSummary=null;
}
function adminStudioPremiumState(){
 const actor=adminStudioPremiumActor();
 if(!actor){adminStudioPremiumClear();return null;}
 let s=adminRuntime.studioPremiumSummary;
 if(!s||s.id!==actor.id||s.role!==actor.role){
  s={...actor,days:30,data:null,loading:false,error:'',checkedAt:0};
  adminRuntime.studioPremiumSummary=s;
 }
 return s;
}
async function adminStudioPremiumLoad(days=30){
 if(![7,30,90].includes(days))return;
 const s=adminStudioPremiumState();if(!s||s.loading)return;
 const current=()=>{const a=adminStudioPremiumActor();return adminRuntime.studioPremiumSummary===s&&a?.id===s.id&&a?.role===s.role;};
 s.days=days;s.loading=true;s.data=null;s.error='';s.checkedAt=0;render();
 try{
  const token=await adminAccessToken();
  if(!current())return;
  const response=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/studio-premium-admin',{
   method:'POST',headers:{'Content-Type':'application/json','apikey':CHAMA_BACKEND.publishableKey,'Authorization':'Bearer '+token},
   body:JSON.stringify({days}),cache:'no-store'
  });
  if(!current())return;
  if(response.status===503){s.error='Consulta ainda indisponível. Nenhum valor foi confirmado.';return;}
  if(response.status===401||response.status===403){s.error='A sessão não autorizou esta consulta.';return;}
  if(!response.ok)throw Error('STUDIO_READ_FAILED');
  const data=adminStudioPremiumValidate(await response.json(),days);
  if(!current())return;
  if(!data)throw Error('STUDIO_INVALID_SUMMARY');
  s.data=data;s.checkedAt=Date.now();
 }catch{if(current())s.error='Não foi possível confirmar os indicadores. Tente novamente.';}
 finally{if(current()){s.loading=false;render();}}
}
function adminStudioPremiumView(){
 const s=adminStudioPremiumState();if(!s)return '';
 const money=n=>esc(adminMoney(n));
 const count=n=>esc(new Intl.NumberFormat('pt-BR').format(n));
 const micro=n=>esc(new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:8}).format(n/100000000));
 const stat=(name,value,hint)=>'<div class="admin-managerial-stat"><small>'+name+'</small><strong>'+value+'</strong><span>'+hint+'</span></div>';
 const row=(name,value)=>'<div class="admin-managerial-row"><strong>'+name+'</strong><strong>'+value+'</strong></div>';
 const fresh=s.data&&Date.now()-s.checkedAt<=300000&&Date.now()>=s.checkedAt;
 const x=fresh?s.data:null;
 const controls=[['checkout','Checkout'],['delivery','Entrega'],['net','Conciliação do líquido'],['realization','Realização financeira'],['pool','Fundo coletivo'],['redemption','Resgates Studio'],['directCommission','Liberação de comissão direta']];
 const periods=[7,30,90].map(d=>'<button type="button" class="secondary small '+(s.days===d?'active':'')+'" aria-pressed="'+(s.days===d)+'" '+(s.loading?'disabled':'')+' onclick="adminStudioPremiumLoad('+d+')">'+d+' dias</button>').join('');
 let result='';
 if(x){
  const o=x.orders,p=x.pool,c=x.direct,q=c.policy;
  result='<p class="tiny muted">Período dos pedidos: '+esc(formatDateTime(x.from))+' a '+esc(formatDateTime(x.to))+' · Consultado '+esc(formatDateTime(new Date(s.checkedAt).toISOString()))+'</p>'+
   '<div class="admin-managerial-grid">'+
   stat('Pedidos registrados',count(o.orders),'Não representa recebimento')+
   stat('Pagamentos confirmados',money(o.confirmedGrossCents),'Valor bruto atualmente confirmado')+
   stat('Líquido comprovado',money(o.historicalVerifiedNetCents),'Histórico de comprovações')+
   stat('Receita realizada vigente',money(o.currentlyRealizedNetCents),'Serviço entregue e líquido conferido')+'</div>'+
   '<div class="admin-managerial-details"><div class="card flat"><h3>Conferência de receitas</h3><div class="admin-managerial-rows">'+
   row('Total de pedidos',money(o.orderedGrossCents))+row('Realização bloqueada',money(o.blockedRealizedNetCents))+row('Estornos brutos',money(o.reversedGrossCents))+row('Aguardando líquido',count(o.awaitingRelease))+row('Aguardando entrega',count(o.awaitingDelivery))+row('Período em andamento',count(o.awaitingCompletion))+row('Aguardando reconferência',count(o.awaitingRecheck))+row('Em revisão ou bloqueados',count(o.reviewOrBlocked))+'</div></div>'+
   '<div class="card flat"><h3>Rede TAMÃO · Studio</h3><p class="tiny muted">Benefícios separados da receita e indisponíveis para resgate enquanto a liberação estiver bloqueada.</p><div class="admin-managerial-rows">'+
   row('Fundo coletivo pendente',micro(p.pendingMicrocents))+row('Fundo sem beneficiários',micro(p.unallocatedMicrocents))+row('Fundo revertido',micro(p.reversedMicrocents))+row('Fundo disponível para saque',money(p.availableCents))+row('Comissões diretas históricas',money(c.historicalCents))+row('Comissões diretas pendentes',money(c.pendingCents))+row('Comissões diretas revertidas',money(c.reversedCents))+row('Comissões diretas resgatáveis',money(c.availableCents))+'</div>'+
   '<p class="tiny muted">'+(q.configured?'Percentual configurado: '+esc(new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(q.inviterBps/100))+'%':'Percentual não definido')+' · '+(q.accrualEnabled?'Apuração habilitada':'Apuração desativada')+' · Prazo: '+count(q.maturityDays)+' dias · '+(q.termsApproved?'Termos registrados':'Termos pendentes')+'</p></div></div>'+
   '<div class="card flat"><h3>Controles operacionais</h3><div class="admin-managerial-rows">'+controls.map(([k,label])=>row(label,x.controls[k]?'Habilitado':'Desativado')).join('')+'</div></div>';
 }
 const message=s.loading?'Conferindo indicadores…':s.error||(!x?(s.data?'Consulta anterior expirada. Atualize os indicadores.':'Selecione um período para consultar os indicadores reais.'):'Consulta confirmada pelo serviço oficial.');
 return '<section class="section admin-finance-management" aria-label="Central financeira Studio Premium"><div class="section-head"><div><span class="section-kicker">STUDIO PREMIUM · CONTROLADORIA</span><h2>Receitas e benefícios do Studio</h2><p>Consulta somente leitura. Não representa saldo bancário e não inicia cobranças, repasses ou estornos.</p></div></div>'+
  '<div class="admin-task-tabs" role="group" aria-label="Período dos pedidos">'+periods+'</div><p class="muted" role="status">'+esc(message)+'</p>'+result+'</section>';
}

/* V1.192 — source-aware daily finance triage; never approve, charge or settle from navigation. */
function adminFinanceDailyPriorities(d,now=Date.now()){
  const metrics=d?.merchantBilling?.metrics;
  const reconciliation=d?.merchantBilling?.reconciliation;
  const safe=value=>Number.isSafeInteger(value)&&value>=0?value:null;
  const updated=Date.parse(String(adminRuntime.lastSyncAt||''));
  const fresh=Number.isFinite(updated)&&updated<=now+60_000&&now-updated<=120_000;
  const overdue=safe(metrics?.overdueStatementCount);
  const overdueCents=safe(metrics?.overdueStatementCents);
  const open=safe(metrics?.openStatementCount);
  const openCents=safe(metrics?.openStatementCents);
  const pending=safe(metrics?.pendingPaymentCount);
  const pendingCents=safe(metrics?.pendingPaymentCents);
  const disputes=safe(reconciliation?.issueCount);
  const sla=safe(metrics?.queueSla?.breachCount);
  const counts=[overdue,open,pending,disputes,sla];
  const money=[overdueCents,openCents,pendingCents];
  const consistent=counts.every(v=>v!==null)&&money.every(v=>v!==null)
    &&overdue<=open&&overdueCents<=openCents;
  return {fresh,consistent,
    ready:consistent&&fresh,
    overdue,overdueCents,open,openCents,pending,pendingCents,disputes,sla,
    attention:consistent?[overdue,pending,disputes,sla].some(v=>v>0):null};
}
function adminFinanceDailyPrioritiesView(d){
  if(!adminRoleCanSection('finance'))return '';
  const p=adminFinanceDailyPriorities(d);
  const lines=[
    {id:'overdue',value:p.overdue,title:'D+1 vencido',detail:p.overdueCents===null?'Valor indisponível':adminMoney(p.overdueCents)+' já incluídos no D+1 em aberto.',area:'billing',action:'Ver cobranças'},
    {id:'pending',value:p.pending,title:'Pagamentos informados',detail:p.pendingCents===null?'Valor indisponível':adminMoney(p.pendingCents)+' aguardando conferência; não são recebimentos confirmados.',area:'billing',action:'Conferir pagamentos'},
    {id:'disputes',value:p.disputes,title:'Divergências de conciliação',detail:'Registros que precisam de análise antes de qualquer ajuste.',area:'reconciliation',action:'Ver conciliação'},
    {id:'sla',value:p.sla,title:'Itens fora do SLA',detail:'Podem se sobrepor aos grupos acima; não somar as contagens.',area:'reconciliation',action:'Revisar pendências'}
  ];
  const active=lines.filter(x=>x.value!==null&&x.value>0);
  const unknown=lines.filter(x=>x.value===null);
  const cards=active.map(x=>`<div class='admin-finance-priority-card'>
    <div class='admin-finance-priority-top'><strong>${esc(x.title)}</strong><span class='admin-finance-priority-count'>${x.value}</span></div>
    <p>${esc(x.detail)}</p>
    <button type='button' class='secondary small' onclick="adminSetFinanceWorkspace('${x.area}')">${esc(x.action)}</button>
  </div>`).join('');
  const check=unknown.length?`<p class='tiny muted'>Indicadores sem confirmação: ${unknown.map(x=>esc(x.title)).join(', ')}.</p>`:'';
  const freshness=p.fresh?'Dados recentes':'Consulta desatualizada ou sem horário válido';
  const message=!p.consistent?'Não foi possível validar todos os indicadores financeiros. Atualize antes de concluir que não há pendências.'
    :!p.fresh?'Os indicadores podem ter mudado desde a última atualização. Consulte novamente antes de agir.'
    :!p.attention?'Nenhuma pendência identificada nestes quatro indicadores. Isso não substitui a conciliação financeira.':'Priorize a conferência; nenhuma cobrança ou ajuste será executado automaticamente.';
  return `<section class='section admin-finance-priorities' aria-label='Prioridades de análise financeira'>
    <div class='section-head'><div><span class='section-kicker'>PRIORIDADES DO FINANCEIRO</span>
      <h2>O que precisa de atenção?</h2>
      <p>Atalhos de análise baseados nos totais informados pelo servidor. Nenhuma ação financeira é automática.</p></div>
      <span class='admin-data-freshness'>${esc(freshness)}</span></div>
    ${!p.ready?`<div class='notice danger'><strong>Conferência necessária.</strong> ${esc(message)}
      <button type='button' class='secondary small' onclick='adminRefresh({silent:false})'>Atualizar dados</button></div>`:''}
    ${p.ready&&p.attention?`<div class='admin-finance-priority-grid'>${cards}</div>`:''}
    ${p.ready&&!p.attention?`<div class='admin-finance-priority-clear'><strong>Nenhuma prioridade identificada nos indicadores verificados.</strong><p>${esc(message)}</p></div>`:''}
    ${!p.ready&&cards?`<div class='admin-finance-priority-grid is-stale'>${cards}</div>`:''}
    ${check}
    <p class='tiny muted'>D+1 vencido faz parte do aberto. Uma mesma pendência pode aparecer na conciliação e no SLA; não somar estes números. Pagamentos e valores de vendas das revendas não são receita do TAMÃO.</p>
  </section>`;
}

/* V1.193 — one-click finance record triage over the bounded privileged snapshot only. */
function adminFinanceTriageRecords(d){
  const b=d?.merchantBilling||{};
  const required=['paymentRequests','paymentEvents','refunds','statements'];
  if(!required.every(key=>Array.isArray(b[key])))return {valid:false,items:[],sampled:false,total:0};
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const seen=new Set(),items=[];
  const add=(kind,record,priority,label,subtitle,cents,time)=>{
    if(!uuid.test(String(record?.id||'')))return;
    const id=String(record.id);
    if(seen.has(kind+id))return;
    seen.add(kind+id);
    const money=Number.isSafeInteger(cents)&&cents>=0?cents:null;
    const at=Date.parse(String(time||''));
    items.push({kind,id,priority,label,subtitle,cents:money,
      at:Number.isFinite(at)?at:null});
  };
  for(const r of b.refunds)if(r?.status==='review_required'){
    add('refund',r,0,'Refund precisa de revisão',
      r.merchant_id?adminMerchantName(r.merchant_id):'Revenda não vinculada',
      r.amount_cents,r.occurred_at||r.received_at);
  }
  for(const e of b.paymentEvents)if(e?.status==='review_required'){
    add('event',e,1,'Evento PSP com divergência',
      e.merchant_id?adminMerchantName(e.merchant_id):'Sem revenda vinculada',
      e.amount_cents,e.received_at||e.updated_at);
  }
  const exact=new Set(b.paymentEvents.filter(x=>x?.status==='matched_exact')
    .map(x=>String(x.payment_request_id||'')));
  for(const r of b.paymentRequests)if(r?.status==='pending'){
    const matched=exact.has(String(r.id));
    add('request',r,matched?2:4,
      matched?'Pagamento conciliado para conferência':'Pagamento informado sem prova exata',
      adminMerchantName(r.merchant_id),r.expected_amount_cents,r.requested_at);
  }
  for(const s of b.statements)if(s?.status==='overdue'){
    add('statement',s,3,'D+1 vencido',
      adminMerchantName(s.merchant_id),s.amount_due_cents,s.due_at);
  }
  items.sort((a,b)=>a.priority-b.priority
    ||(a.at===null?1:0)-(b.at===null?1:0)
    ||(a.at??0)-(b.at??0)
    ||a.id.localeCompare(b.id));
  return {valid:true,items:items.slice(0,8),total:items.length,
    sampled:required.some(key=>b[key].length>=300)};
}
function adminFinanceTriageView(d){
  if(!adminRoleCanSection('finance'))return '';
  const state=adminFinanceTriageRecords(d);
  const current=adminFinanceDailyPriorities(d);
  const date=adminRuntime.lastSyncAt?formatDateTime(adminRuntime.lastSyncAt):'sem horário confirmado';
  const freshness=current.fresh?'consulta recente':'consulta antiga: atualize antes de decidir';
  if(!state.valid)return `<section class='section admin-finance-triage' aria-label='Fila de análise financeira'><div class='notice danger'><strong>Fila de análise indisponível.</strong><br>As listas necessárias não foram recebidas integralmente. Atualize o painel; dados ausentes não significam que não existam pendências.</div></section>`;
  const cards=state.items.map(item=>`<div class='admin-finance-triage-row'>
    <div><strong>${esc(item.label)}</strong><small>${esc(item.subtitle)} • ${item.cents===null?'valor não confirmado':adminMoney(item.cents)}</small></div>
    <button type='button' class='secondary small' onclick="adminFocusFinanceRecord('${item.kind}','${item.id}')">Analisar</button>
  </div>`).join('');
  return `<section class='section admin-finance-triage' aria-label='Fila rápida de análise financeira'>
    <div class='section-head'><div><span class='section-kicker'>ACESSO DIRETO</span>
      <h2>Conferência sem procurar registros</h2>
      <p>Abra o registro para conferir a prova e decidir no fluxo normal. Este atalho não aprova nem movimenta valores.</p></div></div>
    <div class='card flat'><div class='admin-finance-triage-meta'>
      <strong>${state.total} item(ns) na amostra carregada</strong>
      <small>${esc(freshness)} • ${esc(date)}</small>
    </div>
    ${state.sampled?'<p class="tiny muted">Listas limitadas pelo servidor (até 300 por tipo). Podem existir registros anteriores fora desta fila.</p>':''}
    ${state.total>8?`<p class='tiny muted'>Exibindo 8 de ${state.total} nesta amostra, priorizados por necessidade de revisão.</p>`:''}
    ${state.items.length?`<div class='admin-finance-triage-list'>${cards}</div>`:
      `<p class='tiny muted'>Nenhum item desses tipos na amostra carregada. Isso não comprova ausência de outras pendências.</p>`}
    ${!current.fresh?`<div class='notice'><strong>Consulta desatualizada.</strong> Atualize os dados antes de confirmar qualquer decisão.</div>`:''}
    </div>
  </section>`;
}
function adminFocusFinanceRecord(kind,id){
  if(!adminRoleCanSection('finance')||adminRuntime.status!=='ready')return;
  const listKeys={request:'paymentRequests',event:'paymentEvents',
    refund:'refunds',statement:'statements'};
  if(!Object.hasOwn(listKeys,kind)
    ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id||'')))return;
  const rows=adminRuntime.data?.merchantBilling?.[listKeys[kind]];
  const item=Array.isArray(rows)?rows.find(x=>x?.id===id):null;
  const allowed=kind==='request'?'pending':kind==='event'?'review_required':
    kind==='refund'?'review_required':'overdue';
  if(!item||item.status!==allowed){toast('Este registro mudou ou saiu da fila. Atualize os dados antes de decidir.');return;}
  adminRuntime.financeWorkspace='billing';
  render();
  requestAnimationFrame(()=>{
    if(adminRuntime.status!=='ready'||!adminRoleCanSection('finance'))return;
    const target=document.getElementById('admin-finance-'+kind+'-'+id);
    if(!target){toast('O registro não está visível. Atualize as cobranças.');return;}
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',behavior:'instant'});
  });
}

/* V1.191 — stable finance workspaces, never change financial authority. */
const ADMIN_FINANCE_WORKSPACES=[
 {id:'expenses',label:'Despesas',detail:'Obrigações e pagamentos declarados'},
 {id:'summary',label:'Início',detail:'Pendências e visão geral'},
 {id:'homologation',label:'Testes e Pix',detail:'Verificar pagamentos reais'},
 {id:'billing',label:'Cobranças',detail:'Faturas, planos e taxas'},
 {id:'reconciliation',label:'Conciliação',detail:'Repasses e divergências'},
 {id:'operator',label:'Empresa / CNPJ',detail:'Preparar futura pessoa jurídica'},
 {id:'policy',label:'Regras e cupons',detail:'Liberação e valor líquido'},
 {id:'lab',label:'Laboratório',detail:'Diagnóstico técnico do gateway'}
];

/* Finance Lab: admin-only orchestration; mock invoices never enter accounting. */
function adminFinanceLabCents(value){
  const raw=String(value??'').trim();
  if(!/^(?:0|[1-9]\d{0,6})(?:[,.]\d{1,2})?$/.test(raw))return null;
  const [reais,centavos='']=raw.replace(',','.').split('.');
  const cents=Number(reais)*100+Number(centavos.padEnd(2,'0'));
  return Number.isSafeInteger(cents)&&cents>=1&&cents<=100000000?cents:null;
}

// No credentials or secret values ever leave the Supabase environment.
// These boolean checks are supplied by admin-ops for superadmins only.
function adminFinanceLabPrerequisiteChecks(readiness){
  const flags=readiness?.prerequisites||{};
  return [
    {key:'enabled',label:'Laboratório de testes habilitado',setting:'FINANCE_LAB_SANDBOX_ENABLED'},
    {key:'tokenConfigured',label:'Access Token de TESTE cadastrado',setting:'MERCADOPAGO_TEST_ACCESS_TOKEN'},
    {key:'payerConfigured',label:'E-mail pagador de TESTE cadastrado',setting:'FINANCE_LAB_TEST_PAYER_EMAIL'},
    {key:'distinctToken',label:'Token de TESTE diferente do de produção',setting:'isolamento do token'}
  ].map(item=>({...item,ready:flags[item.key]===true}));
}

async function adminFinanceLabDiagnoseChargesFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const state=adminRuntime.financeLab;
  if(state.chargesLoading||state.providerBatchPending||state.providerCheckingId)return;
  const actor=String(adminRuntime.session?.user?.id||'');
  state.chargesLoading=true;state.chargesError=null;render();
  try{
    const result=await adminInvoke({action:'finance-lab-charge-diagnostics'});
    if(result?.ok!==true||result.readOnly!==true||
      !Array.isArray(result.charges)||result.charges.length>20){
      throw new Error('O diagnóstico não confirmou os registros financeiros.');
    }
    if(!adminReady()||adminCurrentRole()!=='superadmin'||adminRuntime.financeLab!==state
      ||String(adminRuntime.session?.user?.id||'')!==actor)return;
    state.charges=result;
    state.providerChecks={};state.providerCheckErrors={};state.providerBatchResult=null;
    state.providerCheck=null;state.providerCheckError=null;
  }catch(e){
    if(adminReady()&&adminCurrentRole()==='superadmin'&&adminRuntime.financeLab===state
      &&String(adminRuntime.session?.user?.id||'')===actor){
      state.chargesError=String(e?.message||e);
      state.charges=null;
    }
  }finally{if(adminRuntime.financeLab===state){state.chargesLoading=false;render();}}
}

const ADMIN_FINANCE_CHARGE_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function adminFinanceProviderProofValid(proof,id){
  return proof?.ok===true&&proof.source==='mercadopago_order_lookup_v1'
    &&proof.readOnly===true&&proof.chargeId===id
    &&proof.identifiersAndAmountMatched===true
    &&proof.settlementVerified===false&&proof.creditIssued===false
    &&proof.financialActionTaken===false
    &&typeof proof.providerProcessed==='boolean'
    &&typeof proof.providerAdverseState==='boolean';
}
function adminFinanceProviderReviewCandidates(state){
  const rows=Array.isArray(state?.charges?.charges)?state.charges.charges:[];
  // Do not request the PSP for cancelled charges or general historical rows.
  // Prioritize unresolved money questions and limit to five GETs per review.
  return rows.filter(x=>x?.provider==='mercadopago'
    &&ADMIN_FINANCE_CHARGE_UUID.test(String(x.chargeId||''))
    &&['preparing','active','expired','completed'].includes(x.status)
    &&(x.requestStatus==='pending'
      ||(x.issues||[]).includes('SETTLEMENT_EVENT_NOT_FOUND')))
    .sort((a,b)=>{
      const rank=x=>x.requestStatus==='pending'&&x.status==='expired'?0
        :x.requestStatus==='pending'?1:2;
      return rank(a)-rank(b)||String(a.chargeId).localeCompare(String(b.chargeId));
    }).slice(0,5);
}
async function adminFinanceLabVerifyProviderFromUi(chargeId){
  if(!adminReady()||adminCurrentRole()!=='superadmin'
    ||!ADMIN_FINANCE_CHARGE_UUID.test(String(chargeId||'')))return;
  const state=adminRuntime.financeLab;
  if(state.providerCheckingId||state.providerBatchPending)return;
  const actor=String(adminRuntime.session?.user?.id||'');
  state.providerCheckingId=String(chargeId);
  state.providerCheck=null;state.providerCheckError=null;
  if(state.providerChecks)delete state.providerChecks[chargeId];
  if(state.providerCheckErrors)delete state.providerCheckErrors[chargeId];
  render();
  try{
    const proof=await adminInvoke({
      action:'finance-lab-provider-verify',chargeId:String(chargeId)
    });
    if(!adminReady()||adminCurrentRole()!=='superadmin'
      ||adminRuntime.financeLab!==state||adminRuntime.session?.user?.id!==actor)return;
    if(!adminFinanceProviderProofValid(proof,String(chargeId)))
      throw new Error('O provedor não retornou uma conferência segura da cobrança.');
    state.providerCheck=proof;
    state.providerChecks??={};
    state.providerChecks[chargeId]=proof;
  }catch(e){
    if(adminReady()&&adminRuntime.financeLab===state
       &&adminRuntime.session?.user?.id===actor)
      state.providerCheckError={chargeId:String(chargeId),message:String(e?.message||e)};
  }finally{
    if(adminRuntime.financeLab===state){state.providerCheckingId=null;render();}
  }
}
// A bounded, read-only recovery review for provider notifications that may be
// delayed. Never POST to the PSP, invoke settlement RPCs, or infer bank receipt.
async function adminFinanceLabVerifyPendingBatchFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const state=adminRuntime.financeLab;
  if(state.providerBatchPending||state.providerCheckingId||state.chargesLoading)return;
  const candidates=adminFinanceProviderReviewCandidates(state);
  if(!candidates.length)return;
  const actor=String(adminRuntime.session?.user?.id||'');
  state.providerBatchPending=true;
  state.providerBatchResult={checked:0,errors:0,discrepancies:0,total:candidates.length};
  state.providerChecks={};state.providerCheckErrors={};
  state.providerCheck=null;state.providerCheckError=null;
  render();
  try{
    for(const charge of candidates){
      if(!adminReady()||adminCurrentRole()!=='superadmin'
        ||adminRuntime.financeLab!==state||adminRuntime.session?.user?.id!==actor)break;
      try{
        const proof=await adminInvoke({
          action:'finance-lab-provider-verify',chargeId:charge.chargeId
        });
        if(!adminReady()||adminCurrentRole()!=='superadmin'
          ||adminRuntime.financeLab!==state||adminRuntime.session?.user?.id!==actor)break;
        if(!adminFinanceProviderProofValid(proof,charge.chargeId))
          throw new Error('Conferência externa sem prova verificável.');
        state.providerChecks[charge.chargeId]=proof;
        state.providerBatchResult.checked++;
        if((proof.providerProcessed&&(charge.status!=='completed'||charge.requestStatus==='pending'))
          ||(proof.providerAdverseState&&charge.status==='completed'))
          state.providerBatchResult.discrepancies++;
      }catch(error){
        if(!adminReady()||adminRuntime.financeLab!==state
          ||adminRuntime.session?.user?.id!==actor)break;
        state.providerCheckErrors[charge.chargeId]=String(error?.message||error);
        state.providerBatchResult.errors++;
      }
      render();
    }
  }finally{
    if(adminRuntime.financeLab===state){
      state.providerBatchPending=false;
      state.providerBatchResult.checkedAt=new Date().toISOString();
      render();
    }
  }
}

async function adminFinanceLabReadinessFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const state=adminRuntime.financeLab;
  if(state.readinessLoading)return;
  state.readinessLoading=true;state.error=null;render();
  try{
    const result=await adminInvoke({action:'finance-lab-readiness'});
    if(result?.ok!==true||result.mode!=='sandbox'
      ||result.officialTestAmountCents!==5000||!Array.isArray(result.recentTests)){
      throw new Error('O diagnóstico retornou um formato inesperado.');
    }
    state.readiness=result;
  }catch(e){state.error=String(e?.message||e);state.readiness=null;}
  finally{state.readinessLoading=false;render();}
}
async function adminFinanceLabCheckOrderFromUi(orderId){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const state=adminRuntime.financeLab;
  if(state.pending||!String(orderId||'').match(/^[A-Za-z0-9_-]{10,120}$/))return;
  state.pending=true;state.error=null;render();
  try{
    const data=await adminInvoke({action:'finance-lab-sandbox-check',orderId:String(orderId)});
    if(data?.ok!==true||data.mode!=='sandbox'||data.orderId!==String(orderId)
      ||data.credited!==false||data.paymentSimulated!==true
      ||data.settlementVerified!==false)throw new Error('A consulta não comprovou a condição de teste.');
    state.status=data;
  }catch(e){state.error=String(e?.message||e);state.status=null;}
  finally{state.pending=false;render();}
}

function adminFinanceLabPreviewFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const input=document.getElementById('admin-finance-lab-value')?.value;
  const amountCents=adminFinanceLabCents(input);
  const kind=String(document.getElementById('admin-finance-lab-kind')?.value||'pix');
  const state=adminRuntime.financeLab;
  if(amountCents==null||!['pix','invoice','expiration','webhook','reconciliation'].includes(kind)){
    state.error='Informe um valor positivo até R$ 1.000.000,00 (máximo de duas casas decimais).';
    render();return;
  }
  const checkedAt=new Date().toISOString();
  state.preview={kind,amountCents,checkedAt,
    reference:'SIMULACAO-'+checkedAt.slice(0,19).replace(/[-:T]/g,''),
    dueAt:new Date(Date.now()+86400000).toISOString()};
  state.error=null;state.sandbox=null;
  render();
}
async function adminFinanceLabSandboxPixFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const state=adminRuntime.financeLab;
  if(state.pending)return;
  const amountCents=5000; // MP's documented Pix test is fixed at R$ 50.
  if(state.readiness?.configured!==true){
    const pending=state.readiness
      ?adminFinanceLabPrerequisiteChecks(state.readiness).filter(item=>!item.ready)
      :[];
    state.error=pending.length
      ?'O provedor de testes ainda não está configurado. Pendências: '+
        pending.map(item=>item.setting).join(', ')+
        '. Configure em Supabase > Edge Functions > Secrets e use Verificar requisitos.'
      :'O provedor de testes ainda não está configurado. Use Verificar requisitos.';
    render();return;
  }
  if(!confirm('Criar Pix oficial de TESTE de R$ 50,00? O Mercado Pago usa um valor pré-definido; não será pagável por bancos nem criará créditos.'))return;
  if(state.amountCents!==amountCents||!state.idempotencyKey){
    state.idempotencyKey=adminIdempotency('finance-lab-pix');
    state.amountCents=amountCents;
  }
  state.pending=true;state.error=null;state.sandbox=null;render();
  try{
    const result=await adminInvoke({
      action:'finance-lab-sandbox-pix',amountCents
    },{idempotencyKey:state.idempotencyKey});
    if(result?.ok!==true||result.mode!=='sandbox'||result.amountCents!==5000
      ||typeof result.orderId!=='string'||!result.orderId
      ||result.credited!==false||typeof result.brCode!=='string'
      ||typeof result.pixCodeAvailable!=='boolean'
      ||typeof result.providerTestApproved!=='boolean'
      ||!(result.pixCodeAvailable===true&&result.brCode.length>=30
        ||result.providerTestApproved===true
           &&result.pixCodeAvailable===false&&result.brCode.length===0)){
      throw new Error('O provedor não confirmou a ordem em ambiente de testes.');
    }
    state.sandbox=result;
    state.status=null;
    state.idempotencyKey=null; // a subsequent, explicitly confirmed test is a new order
    adminFinanceLabReadinessFromUi().catch(()=>{});
  }catch(e){
    // A definitive 400/401/403 rejection created no usable order. A corrected
    // manual test needs a new key; ambiguous network/5xx results retain it.
    if(e?.code==='FINANCE_LAB_SANDBOX_PROVIDER_REJECTED'
      &&[400,401,403].includes(Number(e?.data?.apiStatus))){
      state.idempotencyKey=null;
    }
    state.error=String(e?.message||e);
  }
  finally{state.pending=false;render();}
}
async function adminFinanceLabCopySandboxPixFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const data=adminRuntime.financeLab.sandbox;
  if(data?.mode!=='sandbox'||!data.brCode)return;
  try{await navigator.clipboard.writeText(data.brCode);toast('Código do ambiente de TESTE copiado — não pagável em bancos.');}
  catch{toast('Não foi possível copiar o PIX de teste.');}
}
// QR is generated locally from the verified BR Code, never by a remote QR API.
// MIT QR encoder loads on demand from the same versioned TAMÃO deployment.
let adminFinanceLabQrLoader=null;
let adminFinanceLabQrLoadFailed=false;
const adminFinanceLabQrCache={brCode:'',svg:''};
function adminFinanceLabLiveQrMarkup(brCode){
  if(typeof brCode!=='string'||brCode.length<30||brCode.length>1200
    ||typeof globalThis.qrcode!=='function')return '';
  if(adminFinanceLabQrCache.brCode===brCode&&adminFinanceLabQrCache.svg)
    return adminFinanceLabQrCache.svg;
  try{
    const qr=globalThis.qrcode(0,'M');
    qr.addData(brCode,'Byte');
    qr.make();
    const svg=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
    if(!/^<svg\b/i.test(svg))return '';
    adminFinanceLabQrCache.brCode=brCode;
    adminFinanceLabQrCache.svg=svg;
    return svg;
  }catch{adminFinanceLabQrLoadFailed=true;return ''}
}
function adminFinanceLabLoadQrEncoder(retry=true){
  if(typeof globalThis.qrcode==='function')return Promise.resolve(true);
  if(adminFinanceLabQrLoader)return adminFinanceLabQrLoader;
  if(adminFinanceLabQrLoadFailed&&!retry)return Promise.resolve(false);
  if(typeof document==='undefined')return Promise.resolve(false);
  const adminScript=Array.from(document.scripts).find(tag=>
    /\/js\/admin\.js(?:\?|$)/.test(String(tag.src||'')));
  const version=adminScript?new URL(adminScript.src,document.baseURI).searchParams.get('v'):null;
  const url='./js/qr-generator.js'+(version?'?v='+encodeURIComponent(version):'');
  adminFinanceLabQrLoader=new Promise(resolve=>{
    const tag=document.createElement('script');
    tag.src=url;tag.async=true;
    let settled=false,timer;
    const finish=ready=>{
      if(settled)return;
      settled=true;clearTimeout(timer);
      if(!ready)tag.remove?.();
      resolve(ready);
    };
    tag.onload=()=>finish(typeof globalThis.qrcode==='function');
    tag.onerror=()=>finish(false);
    timer=setTimeout(()=>finish(false),15000);
    try{document.head.appendChild(tag);}catch{finish(false);}
  }).then(ready=>{
    adminFinanceLabQrLoadFailed=!ready;
    adminFinanceLabQrLoader=null;
    if(adminRuntime.financeLab?.live?.brCode)render();
    return ready;
  });
  return adminFinanceLabQrLoader;
}
function adminFinanceLabLiveQrBlock(order){
  const code=String(order?.brCode||'');
  if(code.length<30)return '';
  const svg=adminFinanceLabLiveQrMarkup(code);
  if(!svg)return adminFinanceLabQrLoadFailed&&!adminFinanceLabQrLoader
    ?'<p class="notice">Não foi possível desenhar o QR neste navegador. Use o link oficial do Mercado Pago ou o copia e cola.</p><button class="secondary small" type="button" onclick="adminFinanceLabLoadQrEncoder()">Tentar desenhar QR novamente</button>'
    :'<p class="muted tiny">Preparando QR Code local… O copia e cola permanece disponível abaixo.</p>';
  return '<div class="input-wrap"><label>QR Code Pix REAL — escaneie pelo aplicativo do banco</label>'+
    '<div role="img" aria-label="QR Code do mesmo Pix real do copia e cola" '+
    'style="width:min(100%,290px);aspect-ratio:1/1;margin:10px auto;background:white;padding:10px;border-radius:12px;">'+
    svg.replace('<svg ','<svg style="width:100%;height:100%;display:block" ')+'</div></div>';
}


function adminFinanceLabLiveIsPayable(order,status=null,now=Date.now()){
  if(order?.mode!=='live'||typeof order.brCode!=='string'
    ||order.brCode.length<30)return false;
  const deadline=Date.parse(String(order.expiresAt||''));
  if(!Number.isFinite(deadline)||deadline<=now+60_000)return false;
  if(status?.orderId===order.orderId
    &&(status.orderStatus!=='action_required'
      ||status.paymentStatus!=='action_required'
      ||status.providerProcessed===true||status.reversalObserved===true))return false;
  return true;
}
// Stop showing the QR and copy/paste automatically before its validity ends.
// This timer does not contact the PSP, emit an order or make money movements.
let adminFinanceLabLiveExpiryTimer=null;
function adminFinanceLabLiveScheduleExpiry(order){
  if(adminFinanceLabLiveExpiryTimer!==null){
    clearTimeout(adminFinanceLabLiveExpiryTimer);
    adminFinanceLabLiveExpiryTimer=null;
  }
  const deadline=Date.parse(String(order?.expiresAt||''))-60_000;
  if(!Number.isFinite(deadline))return;
  adminFinanceLabLiveExpiryTimer=setTimeout(()=>{
    adminFinanceLabLiveExpiryTimer=null;
    const lab=adminRuntime.financeLab;
    if(lab?.live?.orderId!==order.orderId)return;
    if(!adminFinanceLabLiveIsPayable(lab.live,lab.liveStatus)){
      lab.live=null;
      lab.liveError='O Pix não está mais dentro da janela segura de exibição. Consulte a ordem existente; não gere outra cobrança.';
      render();
    }
  },Math.min(Math.max(0,deadline-Date.now())+50,2_147_483_647));
}

// An original PSP ticket is safe to open only while the audit-bound Pix
// remains pending, unreversed and inside the persisted expiration window.
function adminFinanceLabLiveOriginalTicketUrl(order,status=null,now=Date.now()){
  if(order?.mode!=='live'||!order.orderId)return '';
  const expiry=Date.parse(String(order.expiresAt||''));
  if(!Number.isFinite(expiry)||expiry<=now+60_000)return '';
  const info=status?.orderId===order.orderId?status:order;
  if(info.orderStatus&&info.orderStatus!=='action_required'
    ||info.paymentStatus&&info.paymentStatus!=='action_required'
    ||info.providerProcessed===true||info.reversalObserved===true)return '';
  try{
    const url=new URL(String(order.paymentLinkUrl||''));
    const host=url.hostname.toLowerCase();
    if(url.protocol!=='https:'||url.username||url.password
      ||!(host==='mercadopago.com'||host.endsWith('.mercadopago.com')
        ||host==='mercadopago.com.br'||host.endsWith('.mercadopago.com.br'))
      ||url.pathname.toLowerCase().includes('/sandbox/'))return '';
    return url.toString();
  }catch{return ''}
}

// REAL Pix is operator-initiated only. No automatic payment or credit.
// A financial PSP result belongs only to the authenticated superadmin and
// the exact laboratory state that started the request. No stale response
// may restore an old Pix QR, error or copy confirmation in another session.
function adminFinanceLabLiveActorCurrent(lab,actor){
  return !!actor&&adminReady()&&adminCurrentRole()==='superadmin'&&
    adminRuntime.financeLab===lab&&
    String(adminRuntime.session?.user?.id||'')===actor;
}
// V1.923 — poll only the original authenticated Pix by GET; no charges or credits.
let adminFinanceLabLiveStatusTimer=null;
function adminFinanceLabLiveCancelAutoCheck(){
 if(adminFinanceLabLiveStatusTimer!==null){
  clearTimeout(adminFinanceLabLiveStatusTimer);
  adminFinanceLabLiveStatusTimer=null;
 }
}
function adminFinanceLabLiveVisible(){
 return adminRuntime.section==='finance'&&
  (adminRuntime.financeWorkspace==='lab'||
   (adminRuntime.financeWorkspace==='homologation'&&adminRuntime.financeHomologationLabOpen===true));
}
function adminFinanceLabLiveWatchOrder(orderId,lab,actor){
 adminFinanceLabLiveCancelAutoCheck();
 const status=lab?.liveStatus?.orderId===orderId?lab.liveStatus:null;
 const awaitingSignedWebhook=status?.providerProcessed===true&&
   status.webhookProcessed!==true&&status.reversalObserved!==true;
 if(!adminFinanceLabLiveActorCurrent(lab,actor)||!adminFinanceLabLiveVisible())return;
 if(awaitingSignedWebhook){
  // The PSP processed the ORIGINAL order; poll only GET until its signed callback.
  // The finite observation window does not permit credits or another Pix.
  if(lab.liveWebhookWait?.orderId!==orderId)
   lab.liveWebhookWait={orderId,startedAt:Date.now()};
  const elapsed=Date.now()-Number(lab.liveWebhookWait.startedAt);
  if(!Number.isFinite(elapsed)||elapsed>15*60_000)return;
 }else{
  if(lab.liveWebhookWait?.orderId===orderId)lab.liveWebhookWait=null;
  const deadline=Date.parse(String(lab?.live?.expiresAt||''));
  if(lab.live?.orderId!==orderId||!Number.isFinite(deadline)||
    Date.now()>deadline+5*60_000||
    status&&(status.providerProcessed===true||status.reversalObserved===true||
      !['action_required',''].includes(String(status.orderStatus||''))))return;
 }
 adminFinanceLabLiveStatusTimer=setTimeout(async()=>{
  adminFinanceLabLiveStatusTimer=null;
  if(!adminFinanceLabLiveActorCurrent(lab,actor)||!adminFinanceLabLiveVisible()||
    lab.live?.orderId!==orderId&&lab.liveStatus?.orderId!==orderId)return;
  if(document.visibilityState==='hidden'||lab.livePending||lab.liveSilentCheck===true){
   adminFinanceLabLiveWatchOrder(orderId,lab,actor);return;
  }
  await adminFinanceLabLiveCheckFromUi(orderId,true);
 },15000);
}
async function adminFinanceLabLiveReadinessFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const lab=adminRuntime.financeLab;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(lab.liveReadinessLoading||!adminFinanceLabLiveActorCurrent(lab,actor))return;
  lab.liveReadinessLoading=true;lab.liveError=null;render();
  try{
    const data=await adminInvoke({action:'finance-lab-live-readiness'});
    if(!adminFinanceLabLiveActorCurrent(lab,actor))return;
    if(data?.ok!==true||data.mode!=='live'||data.readOnly!==true
      ||!Array.isArray(data.recent))
      throw new Error('Histórico auditado do Pix real indisponível.');
    lab.liveReadiness=data;
    const recent=data.recent[0];
    const when=Date.parse(String(recent?.createdAt||''));
    if(adminFinanceLabLiveVisible()&&/^[A-Za-z0-9_-]{10,120}$/.test(String(recent?.orderId||''))&&
      Number.isFinite(when)&&Date.now()-when<48*60*60*1000&&
      lab.liveStatus?.orderId!==recent.orderId&&!lab.livePending)
      adminFinanceLabLiveCheckFromUi(recent.orderId,true).catch(()=>{});
    else if(adminFinanceLabLiveVisible()&&lab.liveStatus?.orderId===recent?.orderId&&
      lab.liveStatus.providerProcessed===true&&lab.liveStatus.webhookProcessed!==true&&
      lab.liveStatus.reversalObserved!==true)
      adminFinanceLabLiveWatchOrder(recent.orderId,lab,actor);
  }catch(e){
    if(adminFinanceLabLiveActorCurrent(lab,actor)){
      lab.liveReadiness=null;lab.liveError=String(e?.message||e);
    }
  }finally{
    if(adminFinanceLabLiveActorCurrent(lab,actor)){
      lab.liveReadinessLoading=false;
      render();
    }
  }
}
async function adminFinanceLabLiveCreateFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const lab=adminRuntime.financeLab;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceLabLiveActorCurrent(lab,actor)||lab.livePending)return;
  if(lab.liveReadiness?.providerReady!==true||lab.liveReadiness.accountBound!==true
    ||lab.liveReadiness.remoteWebhookVerified!==true){
    lab.liveError='Verifique a conta e a assinatura do webhook antes de emitir Pix real.';
    render();return;
  }
  const testPurpose=adminRuntime.section==='finance'&&
    adminRuntime.financeWorkspace==='homologation'?
    String(adminRuntime.financeHomologationEvidence?.selected||'gateway'):'gateway';
  const cents=adminFinanceLabCents(document.getElementById('admin-finance-lab-live-amount')?.value);
  if(cents==null||cents<100||cents>500){
    lab.liveError='O Pix controlado precisa ter valor entre R$ 1,00 e R$ 5,00.';
    render();return;
  }
  if(lab.liveKey&&lab.livePurpose!==testPurpose){
    lab.liveError='Já existe uma tentativa com outro módulo. Recupere o Pix original antes de iniciar outro teste.';
    render();return;
  }
  const moduleName=adminFinanceHomologationCatalog().find(m=>m.key===testPurpose)?.name||'gateway';
  const approved=globalThis.confirm?.('Gerar um Pix REAL de '+adminMoney(cents)+' para testar '+moduleName+'?\n\nEsta é uma cobrança real do Mercado Pago. Não ativa vendas, cupons ou créditos. Você ainda precisará pagá-la separadamente caso queira concluir o ensaio.\n\nContinuar?');
  if(approved!==true||!adminFinanceLabLiveActorCurrent(lab,actor))return;
  if(lab.liveAmountCents!==cents||!lab.liveKey){
    lab.liveKey=adminIdempotency('finance-lab-live-pix');lab.liveAmountCents=cents;
    lab.livePurpose=testPurpose;
  }
  lab.livePending=true;lab.liveError=null;render();
  try{
    const data=await adminInvoke({action:'finance-lab-live-pix',amountCents:cents,
      testPurpose,authorization:'GERAR_PIX_REAL'},{idempotencyKey:lab.liveKey});
    if(!adminFinanceLabLiveActorCurrent(lab,actor))return;
    if(data?.ok!==true||data.mode!=='live'||data.amountCents!==cents||
      String(data.testPurpose||'gateway')!==testPurpose
      ||!data.orderId||!data.brCode||data.credited!==false||data.settlementVerified!==false)
      throw new Error('A emissão do Pix real não foi confirmada. Confira a situação antes de repetir.');
    lab.live=data;lab.liveStatus=null;lab.liveKey=null;lab.liveAmountCents=null;
    lab.livePurpose=null;lab.liveWebhookWait=null;
    adminFinanceLabLiveScheduleExpiry(lab.live);
    adminFinanceLabLiveWatchOrder(lab.live.orderId,lab,actor);
    adminFinanceLabLoadQrEncoder(false).catch(()=>{});
    adminFinanceLabLiveReadinessFromUi().catch(()=>{});
  }catch(e){
    if(adminFinanceLabLiveActorCurrent(lab,actor))lab.liveError=String(e?.message||e);
  }finally{
    if(adminFinanceLabLiveActorCurrent(lab,actor)){lab.livePending=false;render();}
  }
}
async function adminFinanceLabLiveRecoverFromUi(orderId=''){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const lab=adminRuntime.financeLab;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceLabLiveActorCurrent(lab,actor)||lab.livePending)return;
  lab.livePending=true;lab.liveError=null;render();
  try{
    const data=await adminInvoke({action:'finance-lab-live-recover',...(orderId?{orderId}:{})});
    if(!adminFinanceLabLiveActorCurrent(lab,actor))return;
    // Never install a recovered PSP order different from the identifier
    // explicitly requested by the operator. Even read-only endpoints may
    // return a stale/contradictory payload after a network interruption.
    if(data?.found&&(
      !/^[A-Za-z0-9_-]{10,120}$/.test(String(data.orderId||''))||
      orderId&&data.orderId!==orderId))
      throw new Error('A consulta retornou outra ordem. Confira o ID antes de prosseguir.');
    if(data?.ok!==true||data.mode!=='live'||data.credited!==false)
      throw new Error('Não foi possível conferir a emissão existente no Mercado Pago.');
    if(!data.found){
      lab.liveError='A busca automática não comprovou uma ordem. Utilize a recuperação pelo ID da notificação oficial; não gere novo Pix.';
    }else if(typeof data.brCode==='string'&&data.brCode.length>30
      &&data.recovered===true&&data.settlementVerified===false&&data.orderId
      &&data.expiresAt&&Date.parse(data.expiresAt)>Date.now()+60_000){
      lab.live=data;lab.liveStatus=data.alreadyBound?data:null;
      lab.liveKey=null;lab.liveAmountCents=null;
      adminFinanceLabLiveScheduleExpiry(lab.live);
      adminFinanceLabLiveWatchOrder(lab.live.orderId,lab,actor);
      adminFinanceLabLoadQrEncoder(false).catch(()=>{});
      toast('Ordem original aberta, sem gerar outra cobrança.');
      adminFinanceLabLiveReadinessFromUi().catch(()=>{});
    }else if(data.alreadyBound===true&&data.orderId){
      lab.live=null;lab.liveStatus=data;
      adminFinanceLabLiveScheduleExpiry(null);
      lab.liveKey=null;lab.liveAmountCents=null;
      lab.liveError=data.paymentLinkUrl?null:
        'Ordem localizada, mas sem QR Code ou link pagável confirmado. Confira o status abaixo.';
      if(data.providerProcessed===true&&data.webhookProcessed!==true&&
        data.reversalObserved!==true)
        adminFinanceLabLiveWatchOrder(data.orderId,lab,actor);
    }else{
      throw new Error('O Pix existente não passou em todas as verificações.');
    }
  }catch(e){
    if(adminFinanceLabLiveActorCurrent(lab,actor))lab.liveError=String(e?.message||e);
  }finally{
    if(adminFinanceLabLiveActorCurrent(lab,actor)){lab.livePending=false;render();}
  }
}

async function adminFinanceLabLiveRecoverByIdFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const value=String(document.getElementById('admin-finance-lab-recovery-id')?.value||'').trim();
  if(!/^[A-Za-z0-9_-]{10,120}$/.test(value)){
    adminRuntime.financeLab.liveError='Digite o ID exato da Order do Mercado Pago; nenhum pagamento será criado.';
    render();return;
  }
  await adminFinanceLabLiveRecoverFromUi(value);
}

async function adminFinanceLabLiveCheckFromUi(orderId,quiet=false){
 if(!adminReady()||adminCurrentRole()!=='superadmin')return;
 const lab=adminRuntime.financeLab;
 const actor=String(adminRuntime.session?.user?.id||'');
 if(!adminFinanceLabLiveActorCurrent(lab,actor)||lab.livePending||
   quiet&&lab.liveSilentCheck===true||
   !/^[A-Za-z0-9_-]{10,120}$/.test(String(orderId||'')))return;
 if(quiet)lab.liveSilentCheck=true;
 else{lab.livePending=true;lab.liveError=null;render();}
 let changed=false;
 try{
  const data=await adminInvoke({action:'finance-lab-live-check',orderId});
  if(!adminFinanceLabLiveActorCurrent(lab,actor))return;
  if(data?.ok!==true||data.mode!=='live'||data.orderId!==orderId
    ||data.credited!==false||data.settlementVerified!==false)
    throw new Error('A ordem real não foi comprovada pelo provedor.');
  const previous=lab.liveStatus;
  // Never overwrite confirmed processing with a delayed pending read.
  if(previous?.orderId===orderId&&previous.providerProcessed===true
    &&data.providerProcessed!==true&&data.reversalObserved!==true)return;
  changed=!previous||previous.orderId!==orderId||
    previous.orderStatus!==data.orderStatus||previous.paymentStatus!==data.paymentStatus||
    previous.providerProcessed!==data.providerProcessed||
    previous.webhookProcessed!==data.webhookProcessed||
    previous.reversalObserved!==data.reversalObserved;
  lab.liveStatus=data;
  if(typeof data.brCode==='string'&&data.brCode.length>30
    &&data.orderStatus==='action_required'
    &&data.paymentStatus==='action_required'
    &&data.expiresAt&&Date.parse(data.expiresAt)>Date.now()+60_000){
    if(lab.live?.orderId!==orderId||lab.live.brCode!==data.brCode)changed=true;
    lab.live={mode:'live',orderId,amountCents:data.amountCents,
      brCode:data.brCode,paymentLinkUrl:data.paymentLinkUrl||'',
      expiresAt:data.expiresAt,credited:false,settlementVerified:false};
    adminFinanceLabLiveScheduleExpiry(lab.live);
    adminFinanceLabLoadQrEncoder(false).catch(()=>{});
  }else if(lab.live?.orderId===orderId){
    lab.live=null;changed=true;
    adminFinanceLabLiveScheduleExpiry(null);
  }
 }catch(e){
  if(adminFinanceLabLiveActorCurrent(lab,actor)&&!quiet){
   lab.liveError=String(e?.message||e);changed=true;
  }
 }finally{
  if(adminFinanceLabLiveActorCurrent(lab,actor)){
   if(quiet)lab.liveSilentCheck=false;else lab.livePending=false;
   const awaitingWebhook=lab.liveStatus?.orderId===orderId&&
     lab.liveStatus.providerProcessed===true&&lab.liveStatus.webhookProcessed!==true&&
     lab.liveStatus.reversalObserved!==true;
   if(adminFinanceLabLiveVisible()&&(lab.live?.orderId===orderId||awaitingWebhook))
    adminFinanceLabLiveWatchOrder(orderId,lab,actor);
   else adminFinanceLabLiveCancelAutoCheck();
   if(!quiet||changed)render();
  }
 }
}
async function adminFinanceLabLiveCopyFromUi(){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return;
  const lab=adminRuntime.financeLab;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceLabLiveActorCurrent(lab,actor))return;
  const order=lab.live;
  if(!adminFinanceLabLiveIsPayable(order,lab.liveStatus)){
    toast('Pix não está mais pagável ou vence em menos de um minuto. Consulte a ordem antes de copiar.');
    return;
  }
  if(lab.liveStatus?.orderId===order.orderId
    &&(lab.liveStatus.orderStatus!=='action_required'
      ||lab.liveStatus.paymentStatus!=='action_required')){
    toast('Este Pix deixou de estar pendente. Não reutilize o código.');return;
  }
  if(Date.parse(String(order.expiresAt||''))<=Date.now()){
    toast('Pix vencido. Não copie o código.');return;
  }
  try{
    await navigator.clipboard.writeText(order.brCode);
    if(adminFinanceLabLiveActorCurrent(lab,actor)&&lab.live===order)
      toast('Pix REAL copiado. Verifique beneficiário e valor no banco.');
  }catch{
    if(adminFinanceLabLiveActorCurrent(lab,actor))
      toast('Não foi possível copiar o código Pix.');
  }
}

function adminFinanceLabLiveHistoryLabel(item){
  // This reflects only the latest signed callback, NOT bank settlement.
  switch(item?.webhookEvidence){
    case 'psp_processed':return 'Último webhook assinado: pagamento processado no PSP';
    case 'reversal':return 'ATENÇÃO: reversão ou estorno observado no webhook';
    case 'pending':return 'Último webhook assinado: pagamento ainda não processado';
    case 'unverified':return 'Evidência inconsistente — verificar no Mercado Pago';
    case 'unavailable':return 'Histórico de webhooks indisponível — consultar ordem';
    default:return 'Sem confirmação de pagamento no webhook auditado';
  }
}
function adminFinanceLabLivePaymentBanner(state){
 const status=state.liveStatus;
 if(!status||status.credited!==false||status.settlementVerified!==false)return '';
 if(status.reversalObserved===true)
  return '<div class="notice danger" role="alert"><strong>Estorno ou contestação identificado.</strong> Confira a ordem no Mercado Pago. Não reutilize o Pix.</div>';
 if(status.providerProcessed!==true)return '';
 const signed=status.webhookProcessed===true;
 return '<div class="notice '+(signed?'success':'')+'" role="status"><strong>'+
  (signed?'Pagamento processado no Mercado Pago — webhook assinado confirmado':
   'Pagamento processado no Mercado Pago — aguardando confirmação assinada')+
  '</strong><div class="order-line">Pix REAL de '+adminMoney(status.amountCents)+
  ' • Ordem: '+esc(status.orderId)+'</div>'+
  '<small>Ensaio do gateway, não é extrato bancário e não credita cupons. '+(signed?'':'O webhook será consultado automaticamente por até 15 minutos enquanto esta tela estiver aberta.')+'</small></div>';
}
function adminFinanceLabView(d){
  const compact=adminRuntime.section==='finance'&&adminRuntime.financeWorkspace==='homologation';
  if(adminCurrentRole()!=='superadmin')return '<div class="notice">Laboratório disponível ao administrador principal.</div>';
  const state=adminRuntime.financeLab||{};
  const awaitingSignedWebhook=state.liveStatus?.providerProcessed===true&&
    state.liveStatus?.webhookProcessed!==true&&state.liveStatus?.reversalObserved!==true;
  const preview=state.preview||null;
  const sandbox=state.sandbox||null;
  const ingress=d?.merchantBilling?.paymentIngress||{};
  const charges=Array.isArray(d?.merchantBilling?.providerCharges)
    ?d.merchantBilling.providerCharges:[];
  const pending=charges.filter(c=>c.status==='active').length;
  const expired=charges.filter(c=>c.status==='expired').length;
  const completed=charges.filter(c=>c.status==='completed').length;
  const provider=adminRuntime.providerHealth||null;
  const previewLabels={
    pix:'Pix de exemplo',invoice:'Fatura de exemplo',
    expiration:'Vencimento de exemplo',webhook:'Webhook de exemplo',
    reconciliation:'Conciliação de exemplo'
  };
  return `<section class="section" id="admin-finance-lab">
    <div class="section-head"><div><span class="section-kicker">ADMIN • LABORATÓRIO FINANCEIRO</span>
      <h2>Testar sem entrar em uma revenda</h2>
      <p>Simule valores, examine cobranças e valide o PSP. Nenhuma simulação concede créditos nem gera dívida.</p>
    </div><span class="status-pill">ACESSO SUPERADMIN</span></div>
    <div class="${compact?'admin-finance-lab-guided':'admin-entity-grid'}">
      ${compact?'<details class="card flat admin-finance-lab-extra"><summary>Simulações e Pix sandbox (opcional)</summary>':'<div class="card flat"><h3>Simulador e fatura de teste</h3>'}
        <p class="muted tiny">Valor livre para ensaios internos, sem registro de venda ou recebimento.</p>
        <div class="field-row">
          <div class="input-wrap"><label for="admin-finance-lab-value">Valor em R$</label>
            <input id="admin-finance-lab-value" class="input" type="text" inputmode="decimal"
              placeholder="Ex.: 12,35" maxlength="12" value="${esc(preview?String((preview.amountCents/100).toFixed(2)).replace('.',','):'10,00')}"></div>
          <div class="input-wrap"><label for="admin-finance-lab-kind">Cenário</label>
            <select id="admin-finance-lab-kind" class="input">
              ${Object.entries(previewLabels).map(([value,label])=>
                '<option value="'+value+'"'+(preview?.kind===value?' selected':'')+'>'+label+'</option>').join('')}
            </select></div>
        </div>
        <div class="order-actions">
          <button class="primary small" onclick="adminFinanceLabPreviewFromUi()">Gerar teste / fatura</button>
          <button class="secondary small" onclick="adminFinanceLabSandboxPixFromUi()" ${state.pending?'disabled':''}>
            ${state.pending?'Consultando provedor…':'Gerar Pix oficial de teste (R$ 50,00)'}
          </button>
        </div>
        <small class="field-help">Valor livre para simulações. O teste oficial de PIX do Mercado Pago é de R$ 50,00 e não depende do valor acima.</small>
        ${state.error?'<div class="notice danger" role="alert">'+esc(state.error)+'</div>':''}
        ${preview?`<div class="card flat" style="margin-top:12px">
          <span class="status-pill">DOCUMENTO SIMULADO • NÃO PAGÁVEL</span>
          <h3>${esc(previewLabels[preview.kind])}</h3>
          <div class="order-line"><strong>Valor:</strong> ${adminMoney(preview.amountCents)}</div>
          <div class="order-line"><strong>Referência:</strong> ${esc(preview.reference)}</div>
          <div class="order-line"><strong>Data:</strong> ${esc(formatDateTime(preview.checkedAt))}</div>
          <div class="order-line"><strong>Vencimento ilustrativo:</strong> ${esc(formatDateTime(preview.dueAt))}</div>
          <small>Nenhum PIX, documento fiscal, cobrança, recebimento ou lançamento financeiro foi criado.</small>
        </div>`:''}
        ${sandbox?`<div class="card flat" style="margin-top:12px">
          <span class="status-pill">MERCADO PAGO • TESTE</span>
          <h3>PIX sandbox — ${adminMoney(sandbox.amountCents)}</h3>
          <p class="muted tiny">Resultado exclusivo do ambiente de TESTE, não pagável por bancos reais. Não gera crédito no TAMÃO.</p>
          ${sandbox.brCode
            ?`<div class="input-wrap"><label>BR Code de teste</label><textarea class="input" readonly rows="3">${esc(sandbox.brCode)}</textarea></div>`
            :'<p class="notice" role="status">Cenário APRO aprovado em teste. O provedor não devolveu QR Code nesta resposta; nenhum código pagável foi criado.</p>'}
          <div class="order-actions">
          ${sandbox.brCode?'<button class="secondary small" onclick="adminFinanceLabCopySandboxPixFromUi()">Copiar código de teste</button>':''}
          ${sandbox.paymentLinkUrl?'<a class="ghost small" target="_blank" rel="noopener noreferrer" href="'+esc(sandbox.paymentLinkUrl)+'">Abrir página de teste</a>':''}</div>
          <small>Referência: ${esc(sandbox.reference||'—')} • status na emissão: ${esc(sandbox.orderStatus||'—')}</small>
          <button type="button" class="secondary small" onclick="adminFinanceLabCheckOrderFromUi('${esc(sandbox.orderId||'')}')" ${state.pending?'disabled':''}>Consultar status no Mercado Pago</button>
        </div>`:''}
      ${compact?'</details>':'</div>'}
      <div class="card flat admin-finance-lab-main"><h3>${compact?'Seu teste Pix — resultado e próxima ação':'Pix REAL controlado — homologação'}</h3>
        ${adminRuntime.section==='finance'&&adminRuntime.financeWorkspace==='homologation'
          ?'<p><strong>Módulo escolhido:</strong> '+esc(adminFinanceHomologationCatalog().find(m=>m.key===adminRuntime.financeHomologationEvidence?.selected)?.name||'Gateway')+
            '. O Pix de laboratório não cria direitos, créditos ou pedidos comerciais.</p>':''}
        <p class="muted tiny">Apenas superadmin. Não ativa comércio, vendas, benefícios ou créditos. A emissão gera Pix pagável somente após confirmação explícita.</p>
        ${!compact||state.liveReadiness?.providerReady!==true||state.liveReadiness?.remoteWebhookVerified!==true
          ?'<div class="order-actions"><button class="secondary small" type="button" onclick="adminFinanceLabLiveReadinessFromUi()" '+
            (state.liveReadinessLoading?'disabled':'')+'>'+(state.liveReadinessLoading?'Verificando…':'Conferir Mercado Pago e webhook')+'</button></div>':''}
        ${state.liveReadiness?'<p class="tiny muted">Conta Mercado Pago: '+
          (state.liveReadiness.providerReady&&state.liveReadiness.accountBound?'Conectada':'Pendente')+
          ' • Webhook: '+(state.liveReadiness.remoteWebhookVerified?'Verificado':'Pendente')+'</p>':''}
        ${adminFinanceLabLivePaymentBanner(state)}
        <label for="admin-finance-lab-live-amount">Valor do próximo Pix real</label>
        <select class="input" id="admin-finance-lab-live-amount" aria-label="Escolha o valor do Pix real">
          ${[100,200,300,500].map(cents=>'<option value="'+(cents/100).toFixed(2).replace('.',',')+'"'+
            ((state.liveAmountCents||200)===cents?' selected':'')+'>'+adminMoney(cents)+'</option>').join('')}
        </select>
        <div class="order-actions"><button class="primary small" type="button"
          onclick="adminFinanceLabLiveCreateFromUi()"
          ${state.livePending||awaitingSignedWebhook||state.liveReadiness?.providerReady!==true||state.liveReadiness?.remoteWebhookVerified!==true?'disabled':''}>
          ${state.livePending?'Consultando provedor…':awaitingSignedWebhook?'Aguardando webhook assinado':'Gerar outro Pix real (exige confirmação)'}</button></div>
        <p class="tiny muted">O Pix cria uma cobrança real, somente após sua confirmação. O teste anterior deve estar processado, assinado e sem estorno. Máximo de 3 emissões por hora.</p>
        ${state.liveError?'<div class="notice danger" role="alert">'+esc(state.liveError)+'</div>':''}
        ${state.live&&adminFinanceLabLiveIsPayable(state.live,state.liveStatus)?'<div class="notice" role="status"><strong>Pix REAL • '+adminMoney(state.live.amountCents)+'</strong><div class="order-line">Ordem: '+esc(state.live.orderId)+' • Vencimento: '+esc(formatDateTime(state.live.expiresAt))+'</div>'+adminFinanceLabLiveQrBlock(state.live)+(adminFinanceLabLiveOriginalTicketUrl(state.live,state.liveStatus)?'<div class="order-actions"><a class="secondary small" href="'+esc(adminFinanceLabLiveOriginalTicketUrl(state.live,state.liveStatus))+'" target="_blank" rel="noopener noreferrer">Abrir Pix original no Mercado Pago</a></div>':'')+'<div class="input-wrap"><label>Código Pix REAL</label><textarea class="input" readonly rows="3">'+esc(state.live.brCode)+'</textarea></div><div class="order-actions"><button class="secondary small" type="button" onclick="adminFinanceLabLiveCopyFromUi()">Copiar Pix REAL</button><button class="secondary small" type="button" onclick="adminFinanceLabLiveCheckFromUi(\''+esc(state.live.orderId)+'\')">Consultar status real</button></div></div>':''}
        <details class="admin-finance-homologation-details admin-finance-lab-recovery"><summary>Histórico e recuperar um Pix existente</summary>
        <div class="order-actions"><button class="secondary small" type="button"
          onclick="adminFinanceLabLiveRecoverFromUi()" ${state.livePending?'disabled':''}>
          ${state.livePending?'Conferindo ordem existente…':'Recuperar Pix real já emitido — sem criar outro'}</button></div>
        <small>Após erro na emissão, use <strong>Recuperar Pix real já emitido</strong>. Esta consulta apenas busca a cobrança original no Mercado Pago e não cria outra. Confira sempre o recebedor no banco.</small>
        <label for="admin-finance-lab-recovery-id">Busca não encontrou? Informe o ID da Order recebido na notificação oficial</label>
        <input id="admin-finance-lab-recovery-id" class="input" type="text" maxlength="120" autocomplete="off"
          placeholder="ORD…" aria-label="ID da ordem Mercado Pago para recuperar o Pix existente">
        <div class="order-actions"><button type="button" class="secondary small"
          onclick="adminFinanceLabLiveRecoverByIdFromUi()" ${state.livePending?'disabled':''}>Consultar Pix existente pelo ID — não cria outro</button></div>
        <div class="section-head"><div><h4>Emissões reais auditadas</h4>
          <p class="muted tiny">Último webhook assinado registrado por ordem (pode estar desatualizado). Consulte o PSP para status atual; isso não comprova liquidação bancária nem emite outro Pix.</p></div>
          <button type="button" class="secondary small" onclick="adminFinanceLabLiveReadinessFromUi()"
            ${state.liveReadinessLoading?'disabled':''}>${state.liveReadinessLoading?'Atualizando…':'Atualizar emissões'}</button></div>
        ${state.liveReadinessLoading&&!state.liveReadiness
          ?'<p role="status" class="muted">Carregando emissões auditadas…</p>'
          :state.liveReadiness
            ?(state.liveReadiness.recent.length
              ?state.liveReadiness.recent.map(item=>'<div class="order-line">'+esc(item.orderId)+' • '+adminMoney(item.amountCents)+' • '+esc(formatDateTime(item.createdAt))+'<div class="muted tiny">'+esc(adminFinanceLabLiveHistoryLabel(item))+' • Ensaio: '+esc(String(item.testPurpose||'gateway'))+(item.webhookObservedAt?' • '+esc(formatDateTime(item.webhookObservedAt)):'')+'</div> <button type="button" class="ghost small" onclick="adminFinanceLabLiveCheckFromUi(\''+esc(item.orderId)+'\')">'+(item.webhookEvidence==='psp_processed'||item.webhookEvidence==='reversal'?'Consultar situação atual':'Abrir Pix / consultar ordem')+'</button></div>').join('')
              :'<p class="muted tiny">Nenhuma emissão real auditada nesta conta.</p>')
            :'<p class="muted tiny">Histórico ainda não carregado. Clique em Atualizar emissões — sem gerar nova cobrança.</p>'}
        ${state.liveReadiness?.providerCheckFailed
          ?'<div class="notice">Histórico carregado, mas o Mercado Pago não respondeu à verificação de prontidão. Nenhuma cobrança foi emitida.</div>':''}
        </details>
        ${state.liveStatus?'<details class="admin-finance-homologation-details"><summary>Detalhes da confirmação do Mercado Pago</summary><div class="order-line">Ordem: '+esc(state.liveStatus.orderStatus)+' • Pix: '+esc(state.liveStatus.paymentStatus)+'</div><div class="order-line">Processado no PSP: '+(state.liveStatus.providerProcessed?'Sim':'Não')+' • Webhook processado: '+(state.liveStatus.webhookProcessed?'Sim':'Não')+'</div><small>'+esc(state.liveStatus.nextStep)+'</small>'+(adminFinanceLabLiveOriginalTicketUrl(state.liveStatus)?'<div class="order-actions"><a class="secondary small" href="'+esc(adminFinanceLabLiveOriginalTicketUrl(state.liveStatus))+'" target="_blank" rel="noopener noreferrer">Abrir QR Code oficial no Mercado Pago</a></div>':'')+'<p class="tiny muted">Não é extrato bancário.</p></details>':''}
      </div>
      ${compact?'<details class="card flat admin-finance-lab-diagnostics"><summary>Diagnóstico de cobranças e webhooks (avançado)</summary>':'<div class="card flat"><h3>Verificações integradas</h3>'}
        <div class="merchant-kpis">
          <div class="kpi"><span class="label">PIX ativos</span><strong>${pending}</strong></div>
          <div class="kpi"><span class="label">PIX vencidos</span><strong>${expired}</strong></div>
          <div class="kpi"><span class="label">Recebimentos PSP</span><strong>${completed}</strong></div>
        </div>
        <p class="muted tiny">Contagem dos registros financeiros retornados ao Admin. Não inclui pedidos artificiais.</p>
        <div class="order-line"><strong>Provedor configurado:</strong> ${esc(String(ingress.activeBillingProvider||'Não informado'))}</div>
        <h4 style="margin-top:12px">Prontidão do sandbox</h4>
        <div class="order-line"><strong>Gerador:</strong> ${state.readiness?.configured===true?'Pronto para teste oficial':'Configuração de testes ainda não comprovada'}</div>
        ${state.readiness?.prerequisites
          ?adminFinanceLabPrerequisiteChecks(state.readiness).map(item=>
            '<div class="order-line"><strong>'+esc(item.label)+':</strong> '+
            (item.ready?'Configurado':'Pendente')+
            (item.ready?'':' <code>'+esc(item.setting)+'</code>')+'</div>').join('')
          :'<p class="muted tiny">Use Verificar requisitos para consultar as quatro condições reais do servidor.</p>'}
        ${state.readiness?.configured===false?'<p class="muted tiny">Configure apenas os segredos de TESTE em '+
          '<a href="https://supabase.com/dashboard/project/lgugwujpunhslavewffd/functions/secrets" target="_blank" rel="noopener noreferrer">Supabase Edge Functions → Secrets</a>. '+
          'Nunca cole tokens nesta tela nem substitua o token de produção.</p>':''}
        <div class="order-actions"><button type="button" class="secondary small" onclick="adminFinanceLabReadinessFromUi()" ${state.readinessLoading?'disabled':''}>${state.readinessLoading?'Verificando…':'Verificar requisitos do sandbox'}</button></div>
        ${state.status?'<div class="notice" role="status">Ordem de TESTE '+esc(state.status.orderId)+
          ' • '+esc(state.status.orderStatus)+' / '+esc(state.status.paymentStatus)+
          ' • consultada '+esc(formatDateTime(state.status.checkedAt))+
          '. Simulação do Mercado Pago: não comprova recebimento de dinheiro real nem concede créditos.</div>':''}
        ${state.readiness?.recentTests?.length?'<h4>Últimas ordens de TESTE</h4>'+
          state.readiness.recentTests.slice(0,6).map(t=>'<div class="order-line">'+
            esc(t.orderId)+' • na emissão: '+esc(t.providerStatus)+' • '+esc(formatDateTime(t.createdAt))+
            ' <button type="button" class="ghost small" onclick="adminFinanceLabCheckOrderFromUi(&quot;'+esc(t.orderId)+'&quot;)">Consultar</button></div>').join('')
          :'<small>Nenhuma ordem de teste comprovada nesta consulta.</small>'}
        <h4>Auditoria dos PIX já emitidos</h4>
        <p class="muted tiny">Verifica código, valor, vencimento e registros de webhook das últimas 20 cobranças, sem criar PIX ou pagamentos e sem expor chaves.</p>
        <div class="order-actions"><button type="button" class="secondary small" onclick="adminFinanceLabDiagnoseChargesFromUi()" ${state.chargesLoading||state.providerBatchPending||state.providerCheckingId?'disabled':''}>
          ${state.chargesLoading?'Conferindo cobranças…':'Diagnosticar cobranças PIX e webhooks'}
        </button>
        <button type="button" class="secondary small" onclick="adminFinanceLabVerifyPendingBatchFromUi()"
          ${state.providerBatchPending||state.providerCheckingId||!adminFinanceProviderReviewCandidates(state).length?'disabled':''}>
          ${state.providerBatchPending?'Conferindo no PSP…':'Conferir pendências no Mercado Pago (até 5)'}
        </button></div>
        ${state.providerBatchResult?'<div class="notice" role="status">Conferência externa somente leitura: '+
          state.providerBatchResult.checked+' ordem(ns) verificadas, '+
          state.providerBatchResult.discrepancies+' divergência(s) entre PSP e registro local, '+
          state.providerBatchResult.errors+' consulta(s) inconclusiva(s). Sem baixa financeira automática.</div>':''}
        ${state.chargesError?'<div class="notice danger" role="alert">'+esc(state.chargesError)+'</div>':''}
        ${state.charges?'<div role="status"><small>Conferência: '+esc(formatDateTime(state.charges.checkedAt))+' • últimas '+state.charges.count+' cobranças, sem movimentação de dinheiro.</small></div>':''}
        ${state.charges?.charges?.length?state.charges.charges.slice(0,state.providerBatchResult?20:8).map(item=>
          '<div class="card flat" style="margin-top:8px">'+
          '<strong>'+esc(String(item.provider||'PSP'))+' • '+esc(String(item.status||'—'))+'</strong>'+
          '<div class="order-line">Valor: '+(item.amountCents!=null?adminMoney(item.amountCents):'não identificado')+
          ' • '+esc(String(item.requestStatus||'—'))+'</div>'+
          '<div class="order-line">Código Pix: '+(item.codeValid===true?'Estrutura válida':'Inconsistente')+
          ' • Vencimento: '+esc(item.expiresAt?formatDateTime(item.expiresAt):'não informado')+'</div>'+
          '<div class="order-line">Webhook: '+esc(item.webhook?.status==='applied'?'Evento aplicado':
            item.webhook?.status==='ignored'?'Evento ignorado':
            item.webhook?.status==='received'?'Evento recebido, sem aplicação':
            'Sem evento registrado')+
          ' • recebidos '+esc(String(item.webhook?.receivedCount??0))+
          ' • aplicados '+esc(String(item.webhook?.appliedCount??0))+
          ' • ignorados '+esc(String(item.webhook?.ignoredCount??0))+'</div>'+
          '<small>Diagnóstico: '+esc((item.issues||[]).join(', ')||'Sem divergência estrutural detectada')+'</small>'+
          (item.provider==='mercadopago'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(item.chargeId||''))
            ?'<div class="order-actions"><button type="button" class="secondary small" onclick="adminFinanceLabVerifyProviderFromUi(\''+esc(String(item.chargeId))+'\')" '+(state.providerCheckingId||state.providerBatchPending?'disabled':'')+'>'+
              (state.providerCheckingId===item.chargeId?'Consultando Mercado Pago…':'Conferir esta cobrança no Mercado Pago')+'</button></div>'
            :'')+
          ((state.providerChecks?.[item.chargeId]||state.providerCheck?.chargeId===item.chargeId&&state.providerCheck)
            ?(()=>{const proof=state.providerChecks?.[item.chargeId]||state.providerCheck;
              const inconsistent=proof.providerProcessed===true&&(item.status!=='completed'||item.requestStatus==='pending')
                ||proof.providerAdverseState===true&&item.status==='completed';
              return '<div class="notice'+(inconsistent?' danger':'')+'"><strong>Conferência direta Mercado Pago</strong> • '+esc(formatDateTime(proof.checkedAt))+
                '<div class="order-line">Ordem: '+esc(proof.providerOrderStatus)+
                ' • Pix: '+esc(proof.providerPaymentStatus)+'</div>'+
                (inconsistent?'<strong>ATENÇÃO: PSP e registro local divergentes. Exige análise; não baixar automaticamente.</strong>':'')+
                '<small>'+esc(proof.nextStep)+'</small>'+
                '<small>Sem crédito, repasse ou comprovação de liquidação. Identidade e valor conferidos na consulta.</small></div>';})()
            :'')+
          (state.providerCheckErrors?.[item.chargeId]||state.providerCheckError?.chargeId===item.chargeId
            ?'<div class="notice danger" role="alert">'+esc(state.providerCheckErrors?.[item.chargeId]||state.providerCheckError?.message)+'</div>':'')+
          '</div>').join(''):(state.charges?'<small>Nenhuma cobrança disponível para diagnóstico.</small>':'')}
        <small class="muted">O diagnóstico usa registros internos. A conferência direta consulta uma única ordem no Mercado Pago, sem criar pagamentos, modificar o banco ou liberar créditos. Mesmo uma ordem processada requer conciliação e prova independente de recebimento.</small>
        <div class="order-line"><strong>API do PSP:</strong> ${esc(provider?.ok===true?'Conexão validada':provider?.ok===false?'Requer atenção':'Ainda não verificada')}</div>
        <div class="order-actions">
          <button class="secondary small" onclick="adminCheckBillingProviderHealth()">Testar conexão com PSP</button>
          <button class="ghost small" onclick="adminSetFinanceWorkspace('billing')">Examinar cobranças e webhooks</button>
          <button class="ghost small" onclick="adminSetFinanceWorkspace('reconciliation')">Examinar conciliação</button>
        </div>
        <div class="notice"><strong>Diferença entre testes e dinheiro real.</strong>
          O Pix de sandbox não comprova recebimento. Para conciliar pagamentos são necessários registros financeiros reais, prova do provedor e identificação do recebimento.</div>
      ${compact?'</details>':'</div>'}
    </div>
  </section>`;
}

// ERP: on-demand administrative expense workspace; no bank transfers or Pix.
const adminExpenseLabels={infrastructure:'Infraestrutura',software:'Software',communications:'Comunicação',professional_services:'Serviços profissionais',taxes:'Impostos',office:'Escritório',bank_fees:'Tarifas bancárias',other:'Outras despesas'};
const adminExpenseMethods={pix:'Pix',bank_transfer:'Transferência',card:'Cartão',cash:'Dinheiro',other:'Outro'};
function adminExpenseAllowed(){
 return adminReady()&&adminRuntime.section==='finance'&&adminFinanceWorkspaceCurrent()==='expenses'&&adminRoleCanSection('finance')&&['superadmin','finance'].includes(adminCurrentRole())&&!!adminRuntime.session?.user?.id;
}
// Store only an unconfirmed request, in this Admin tab, scoped to the actor.
const adminExpensePendingKey='tamao-admin-expense-pending-v1';
function adminExpensePendingRead(actor){
 try{
  const raw=sessionStorage.getItem(adminExpensePendingKey);
  if(!raw)return null;
  const x=JSON.parse(raw);
  if(x.actor!==actor)return null;
  if(!/^[0-9a-f-]{36}$/i.test(x.request?.requestId||'')||!x.request?.payload||
     !['record','payment_declared','payment_voided','expense_voided'].includes(x.request.payload.kind)||
     !/^[0-9a-f-]{36}$/i.test(x.request.payload.expenseId||'')||
     !/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month))return null;
  return x;
 }catch{return null;}
}
function adminExpensePendingSave(s,request){
 try{
  const raw=sessionStorage.getItem(adminExpensePendingKey);
  if(raw){
   const existing=JSON.parse(raw);
   if(existing.actor!==s.actor||existing.request?.requestId!==request.requestId)return false;
  }
  sessionStorage.setItem(adminExpensePendingKey,JSON.stringify({actor:s.actor,month:s.month,request}));
  return true;
 }catch{return false;}
}
function adminExpensePendingClear(s,request){
 try{
  const x=adminExpensePendingRead(s.actor);
  if(x?.request.requestId===request.requestId)sessionStorage.removeItem(adminExpensePendingKey);
 }catch{}
}
function adminExpenseState(){
 const actor=String(adminRuntime.session?.user?.id||'');
 const role=adminCurrentRole();
 if(!adminRuntime.operatingExpenses||adminRuntime.operatingExpenses.actor!==actor||adminRuntime.operatingExpenses.role!==role){
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  const get=k=>month.find(x=>x.type===k)?.value;
  const recovered=role==='superadmin'?adminExpensePendingRead(actor):null;
  adminRuntime.operatingExpenses={actor,role,month:recovered?.month||get('year')+'-'+get('month'),category:'',offset:0,data:null,checkedAt:0,loading:false,error:'',selected:'',history:null,historyLoading:false,historyOffset:0,draft:{},pending:recovered?.request||null,writing:false,message:recovered?'Solicitação anterior recuperada. Confira usando a mesma solicitação.':''};
 }
 return adminRuntime.operatingExpenses;
}
function adminExpenseStillCurrent(s){
 return adminReady()&&adminRuntime.operatingExpenses===s&&s.actor===String(adminRuntime.session?.user?.id||'')&&s.role===adminCurrentRole();
}
async function adminExpenseLoad(offset=0){
 if(!adminExpenseAllowed())return;
 const s=adminExpenseState();if(s.loading||s.writing||s.pending)return;
 if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return;
 s.loading=true;s.error='';s.data=null;s.checkedAt=0;s.selected='';s.history=null;s.offset=offset;render();
 try{
  const d=await adminInvoke({action:'operating-expense-report',month:s.month+'-01',offset,category:s.category||null});
  if(!adminExpenseStillCurrent(s))return;
  if(d?.source!=='operating_expense_report_v1'||d.readOnly!==true||d.bankVerified!==false||d.cashMoved!==false||
     d.month!==s.month+'-01'||d.category!==(s.category||null)||d.offset!==offset||!Array.isArray(d.rows))throw Error('Relatório de despesas não confirmado.');
  s.data=d;s.checkedAt=Date.now();
 }catch(e){if(adminExpenseStillCurrent(s))s.error=String(e?.message||e);}
 finally{if(adminExpenseStillCurrent(s)){s.loading=false;if(adminExpenseAllowed())render();}}
}
function adminExpenseCategory(value){
 if(!adminExpenseAllowed()||(value!==''&&!Object.hasOwn(adminExpenseLabels,value)))return;
 const s=adminExpenseState();if(s.loading||s.historyLoading||s.writing||s.pending)return;
 s.category=value;s.draft={};void adminExpenseLoad(0);
}
function adminExpenseMonth(value){
 if(!adminExpenseAllowed()||!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return;
 const s=adminExpenseState();if(s.loading||s.writing||s.pending)return;
 s.month=value;s.draft={};void adminExpenseLoad(0);
}
async function adminExpenseHistory(expenseId,offset=0){
 if(!adminExpenseAllowed())return;
 const s=adminExpenseState();if(s.loading||s.writing||s.pending||s.historyLoading||!s.data?.rows.some(r=>r.expenseId===expenseId))return;
 if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return;
 s.selected=expenseId;s.history=null;s.historyLoading=true;s.historyOffset=offset;s.error='';s.draft={};render();
 try{
  const h=await adminInvoke({action:'operating-expense-payments',expenseId,offset});
  if(!adminExpenseStillCurrent(s)||s.selected!==expenseId)return;
  if(h?.source!=='operating_expense_payment_history_v1'||h.readOnly!==true||h.cashMoved!==false||h.bankVerified!==false||
     h.expenseId!==expenseId||h.offset!==offset||!Array.isArray(h.rows))throw Error('Histórico de pagamentos não confirmado.');
  s.history=h;
 }catch(e){if(adminExpenseStillCurrent(s))s.error=String(e?.message||e);}
 finally{if(adminExpenseStillCurrent(s)){s.historyLoading=false;if(adminExpenseAllowed())render();}}
}
function adminExpenseDraft(key,value){
 if(!adminExpenseAllowed()||adminCurrentRole()!=='superadmin')return;
 const s=adminExpenseState();if(s.pending||s.writing)return;
 if(['category','amount','competence','due','description','paymentAmount','paidOn','method','reference','reason','paymentId'].includes(key))s.draft[key]=String(value).slice(0,240);
}
function adminExpenseSubmit(kind){
 if(!adminExpenseAllowed()||adminCurrentRole()!=='superadmin')return;
 const s=adminExpenseState(),d=s.draft;
 if(!s.data||s.loading||s.historyLoading||s.writing||s.pending)return;
 const row=s.data.rows.find(r=>r.expenseId===s.selected);
 const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
 const parse=v=>adminFinanceLabCents(v);
 let payload;
 if(kind==='record'){
  const amountCents=parse(d.amount);
  if(amountCents===null||!Object.hasOwn(adminExpenseLabels,d.category)||!date(d.competence)||!date(d.due)||String(d.description||'').trim().length<3)return toast('Preencha categoria, valor, competência, vencimento e descrição.');
  if(!d.competence.startsWith(s.month+'-'))return toast('Escolha a competência do mês selecionado.');
  if(s.category&&d.category!==s.category)return toast('Escolha a categoria do filtro atual ou altere o filtro.');
  payload={kind,expenseId:crypto.randomUUID(),amountCents,category:d.category,competenceOn:d.competence,dueOn:d.due,description:d.description.trim()};
 }else{
  if(!row||row.voided||!s.history)return;
  if(kind==='payment_declared'){
   const amountCents=parse(d.paymentAmount);
   if(amountCents===null||amountCents>row.outstandingCents||!date(d.paidOn)||d.paidOn>s.data.asOf||!Object.hasOwn(adminExpenseMethods,d.method)||!/^[A-Za-z0-9 .:/_-]{12,120}$/.test(String(d.reference||'').trim()))return toast('Revise valor, data, forma de pagamento e referência documental.');
   payload={kind,expenseId:row.expenseId,paymentId:crypto.randomUUID(),amountCents,paidOn:d.paidOn,method:d.method,proofReference:d.reference.trim()};
  }else if(kind==='payment_voided'||kind==='expense_voided'){
   if(String(d.reason||'').trim().length<12)return toast('Informe o motivo da correção (mínimo de 12 caracteres).');
   if(kind==='expense_voided'&&row.declaredPaidCents!==0)return toast('Corrija os pagamentos ativos antes de corrigir a despesa.');
   if(kind==='payment_voided'&&!s.history.rows.some(p=>p.paymentId===d.paymentId&&!p.voided))return toast('Selecione um pagamento ativo deste histórico.');
   payload={kind,expenseId:row.expenseId,reason:d.reason.trim(),...(kind==='payment_voided'?{paymentId:d.paymentId}:{})};
  }else return;
 }
 if(!confirm(kind==='record'?'Registrar esta obrigação? Nenhum pagamento será realizado.':kind==='payment_declared'?'Declarar um pagamento externo já realizado? O TAMÃO não movimentará dinheiro.':'Registrar correção permanente, sem excluir o histórico?'))return;
 const request={requestId:crypto.randomUUID(),payload};
 if(!adminExpensePendingSave(s,request))return toast('Não foi possível proteger a solicitação nesta aba. Nenhum registro foi enviado.');
 s.pending=request;
 void adminExpenseRetry();
}
async function adminExpenseRetry(){
 if(!adminExpenseAllowed()||adminCurrentRole()!=='superadmin')return;
 const s=adminExpenseState();if(!s.pending||s.writing)return;
 const request=s.pending;s.writing=true;s.error='';s.message='';render();
 try{
  const r=await adminInvoke({action:'operating-expense-event',...request},{idempotencyKey:'operating-expense:'+request.requestId});
  if(!adminExpenseStillCurrent(s))return;
  if(r?.source!=='operating_expense_event_v1'||r.recorded!==true||r.bankVerified!==false||r.cashMoved!==false)throw Error('Registro não confirmado.');
  adminExpensePendingClear(s,request);s.pending=null;s.draft={};s.message='Registro confirmado. Nenhum dinheiro foi movimentado.';
 }catch(e){
  if(adminExpenseStillCurrent(s)){
   const rejected=(e?.status===400&&e?.code==='OPERATING_EXPENSE_INVALID')||(e?.status===409&&e?.code==='OPERATING_EXPENSE_REJECTED');
   if(rejected){adminExpensePendingClear(s,request);s.pending=null;s.error='Lançamento rejeitado: '+String(e?.message||e)+'. Consulte novamente e corrija os dados.';}
   else s.error='Sem confirmação: '+String(e?.message||e)+'. Repetir a conferência usa a mesma solicitação.';
  }
 }finally{
  if(adminExpenseStillCurrent(s)){
   s.writing=false;
   if(adminExpenseAllowed()){render();if(!s.pending&&!s.error)void adminExpenseLoad(s.offset);}
  }
 }
}
function adminExpenseReportCsv(data){
 if(data?.source!=='operating_expense_report_v1'||data.readOnly!==true||data.bankVerified!==false||data.cashMoved!==false||
   !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(data.month)||!/^\d{4}-\d{2}-\d{2}$/.test(data.asOf)||
   !(data.category===null||Object.hasOwn(adminExpenseLabels,data.category))||
   !['totalCount','committedCents','declaredPaidCents','openCents','overdueCents'].every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)||
   data.committedCents-data.declaredPaidCents!==data.openCents||data.overdueCents>data.openCents)return null;
 const header='fonte;competencia;posicao_em;categoria;registros;comprometido_centavos;pagamentos_declarados_centavos;aberto_centavos;vencido_centavos;liquidacao_bancaria_verificada';
 const values=[data.source,data.month,data.asOf,data.category===null?'todas':adminExpenseLabels[data.category],data.totalCount,data.committedCents,data.declaredPaidCents,data.openCents,data.overdueCents,'nao'];
 return '\uFEFF'+header+'\r\n'+values.join(';')+'\r\n';
}
function adminExpenseExportAvailable(s){
 return !!s.data&&!s.loading&&!s.writing&&!s.pending&&!s.error&&Number.isFinite(s.checkedAt)&&Date.now()-s.checkedAt>=0&&Date.now()-s.checkedAt<=600000;
}
function adminExpenseExport(){
 if(!adminExpenseAllowed())return false;
 const s=adminExpenseState();
 if(!adminExpenseExportAvailable(s)){toast('Atualize as despesas antes de exportar.');return false;}
 const csv=adminExpenseReportCsv(s.data);
 if(!csv){toast('Relatório não confirmado.');return false;}
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 try{
  const a=document.createElement('a');
  a.href=url;a.download='tamao-despesas-'+s.month+'-'+(s.category||'todas')+'.csv';
  document.body.appendChild(a);try{a.click()}finally{a.remove()}
  return true;
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
function adminExpenseWorkspaceView(){
 if(!adminExpenseAllowed())return '';
 const s=adminExpenseState(),d=s.data,owner=s.role==='superadmin',draft=s.draft,locked=s.loading||s.historyLoading||s.writing||!!s.pending;
 const safeId=v=>/^[0-9a-f-]{36}$/i.test(String(v||''))?String(v):'';
 const input=(key,label,type='text',extra='')=>'<div class="input-wrap"><label for="expense-'+key+'">'+esc(label)+'</label><input id="expense-'+key+'" class="input" type="'+type+'" value="'+esc(draft[key]||'')+'" oninput="adminExpenseDraft(\''+key+'\',this.value)" '+extra+'></div>';
 const select=(key,label,options)=>'<div class="input-wrap"><label for="expense-'+key+'">'+esc(label)+'</label><select id="expense-'+key+'" class="input" onchange="adminExpenseDraft(\''+key+'\',this.value)"><option value="">Selecione</option>'+Object.entries(options).map(([v,t])=>'<option value="'+esc(v)+'" '+(draft[key]===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></div>';
 const stat=(label,v,detail)=>'<div class="admin-managerial-stat"><small>'+label+'</small><strong>'+adminMoney(v)+'</strong><span>'+detail+'</span></div>';
 const row=d?.rows.find(r=>r.expenseId===s.selected);
 const pager=(data,call)=>data?'<div class="row flex-wrap">'+(data.offset>0?'<button class="secondary small" onclick="'+call(Math.max(0,data.offset-data.rowLimit))+'" '+(locked?'disabled':'')+'>Anterior</button>':'')+'<span class="tiny muted">'+(data.totalCount?Math.min(data.offset+1,data.totalCount):0)+'–'+Math.min(data.offset+data.rows.length,data.totalCount)+' de '+data.totalCount+'</span>'+(data.truncated?'<button class="secondary small" onclick="'+call(data.offset+data.rowLimit)+'" '+(locked?'disabled':'')+'>Próxima</button>':'')+'</div>':'';
 return '<section class="section admin-finance-management" aria-label="Despesas operacionais"><div class="section-head"><div><span class="section-kicker">ERP • CONTAS A PAGAR</span><h2>Despesas operacionais</h2><p>Obrigações próprias do TAMÃO. Pagamentos externos são declarados, não conciliados pelo banco.</p></div><button type="button" class="secondary small" onclick="adminExpenseLoad(0)" '+(locked?'disabled':'')+'>'+ (s.loading?'Consultando…':'Consultar despesas')+'</button></div>'+
 '<label for="expense-month">Competência</label><input type="month" id="expense-month" class="input" value="'+esc(s.month)+'" onchange="adminExpenseMonth(this.value)" '+(locked?'disabled':'')+'>'+
 '<label for="expense-category-filter">Categoria do relatório</label><select id="expense-category-filter" class="input" onchange="adminExpenseCategory(this.value)" '+(locked?'disabled':'')+'><option value="">Todas as categorias</option>'+Object.entries(adminExpenseLabels).map(([v,t])=>'<option value="'+esc(v)+'" '+(s.category===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'+
 (s.error?'<p class="notice danger" role="alert">'+esc(s.error)+'</p>':'')+(s.message?'<p class="notice" role="status">'+esc(s.message)+'</p>':'')+
 (s.pending?'<div class="notice"><strong>Registro aguardando confirmação</strong><p>Não crie outra solicitação para a mesma despesa.</p><button class="secondary" onclick="adminExpenseRetry()" '+(s.writing?'disabled':'')+'>Repetir a mesma solicitação</button></div>':'')+
 (!d?'<p class="muted" role="status">'+(s.loading?'Consultando fonte oficial…':'Consulte a competência antes de registrar despesas.')+'</p>':
 '<div class="admin-managerial-grid">'+stat('Comprometidas',d.committedCents,'Obrigações registradas da competência')+stat('Pagamentos declarados',d.declaredPaidCents,'Não comprovam liquidação bancária')+stat('Em aberto',d.openCents,'Saldo das obrigações desta competência')+stat('Vencidas',d.overdueCents,'Parte do saldo aberto')+'</div>'+
 '<button type="button" class="secondary small" onclick="adminExpenseExport()" '+(adminExpenseExportAvailable(s)?'':'disabled')+'>Exportar resumo CSV</button><p class="tiny muted">A exportação reúne os totais de toda a competência e categoria selecionadas, sem descrições ou comprovantes individuais.</p>'+
 '<p class="tiny muted">Posição em '+esc(d.asOf)+'. Não representa caixa, extrato bancário ou despesas de outras competências. Não registre campanhas, benefícios ou tarifas já contabilizadas em outra fonte.</p>'+
 (owner&&!locked?'<div class="card flat form-stack"><h3>Registrar nova despesa</h3><div class="form-stack">'+select('category','Categoria',adminExpenseLabels)+input('amount','Valor em reais','text','inputmode="decimal"')+input('competence','Data de competência','date')+input('due','Vencimento','date')+input('description','Descrição','text','maxlength="240"')+'<button class="primary" onclick="adminExpenseSubmit(\'record\')">Registrar obrigação</button></div></div>':'')+
 '<div class="card flat"><h3>Despesas da competência</h3>'+d.rows.map(r=>'<div class="admin-managerial-row"><div><strong>'+esc(r.description)+'</strong><small>'+esc(adminExpenseLabels[r.category]||r.category)+' • vencimento '+esc(r.dueOn)+' • '+(r.voided?'Corrigida':r.outstandingCents===0?'Paga por declaração':r.dueOn<d.asOf?'Vencida':'Em aberto')+'</small></div><div><strong>'+adminMoney(r.amountCents)+'</strong><small>Em aberto: '+adminMoney(r.outstandingCents)+'</small><button type="button" class="secondary small" onclick="adminExpenseHistory(\''+safeId(r.expenseId)+'\',0)" '+(locked?'disabled':'')+'>Histórico e ações</button></div></div>').join('')+(d.rows.length?'':'<p class="muted">Nenhuma despesa registrada nesta competência.</p>')+pager(d,o=>'adminExpenseLoad('+o+')')+'</div>'+
 (row?'<div class="card flat form-stack"><h3>Histórico — '+esc(row.description)+'</h3>'+
 (s.historyLoading?'<p role="status">Consultando pagamentos…</p>':s.history?s.history.rows.map(p=>'<div class="admin-managerial-row"><div><strong>'+adminMoney(p.amountCents)+'</strong><small>'+esc(p.paidOn)+' • '+esc(adminExpenseMethods[p.method]||p.method)+(p.voided?' • Corrigido: '+esc(p.voidReason):' • Declarado')+'</small></div></div>').join('')+pager(s.history,o=>"adminExpenseHistory('"+safeId(row.expenseId)+"',"+o+")"):'<p class="muted">Histórico indisponível.</p>')+
 (owner&&!locked&&s.history&&!row.voided?'<div class="form-stack">'+(row.outstandingCents>0?'<h4>Declarar pagamento já realizado</h4>'+input('paymentAmount','Valor em reais','text','inputmode="decimal"')+input('paidOn','Data de pagamento','date')+select('method','Forma de pagamento',adminExpenseMethods)+input('reference','Referência documental','text','maxlength="120"')+'<button class="primary" onclick="adminExpenseSubmit(\'payment_declared\')">Declarar pagamento externo</button>':'')+
 '<h4>Correção auditada</h4>'+input('reason','Motivo (mínimo de 12 caracteres)','text','maxlength="240"')+
 (s.history.rows.some(p=>!p.voided)?select('paymentId','Pagamento a corrigir',Object.fromEntries(s.history.rows.filter(p=>!p.voided).map(p=>[p.paymentId,adminMoney(p.amountCents)+' • '+p.paidOn+' • '+p.paymentId.slice(0,8)])))+'<button class="secondary" onclick="adminExpenseSubmit(\'payment_voided\')">Corrigir pagamento</button>':'')+
 (row.declaredPaidCents===0?'<button class="secondary" onclick="adminExpenseSubmit(\'expense_voided\')">Corrigir despesa</button>':'')+'</div>':'')+'</div>':''))+'</section>';
}

function adminFinanceRenderPart(name,renderPart){
  try{return renderPart()}
  catch(error){
    console.error('Falha no Financeiro: '+name,error);
    globalThis.__lastFinanceRenderError={area:name,type:String(error?.name||'Error')};
    return '<section class="section"><div class="notice danger"><strong>'+esc(name)+
      ' indisponível.</strong> As demais áreas continuam acessíveis. Verifique o diagnóstico no console.</div></section>';
  }
}

// V1.918 — the existing Lab and Ads preflight form one guided Admin workspace.
// Rendering or switching steps NEVER creates a charge or changes accounting.

// V1.919 — all module financial test evidence lives in this Admin workspace.
// Switching a module is UI-only and never creates a payment, credit or refund.
function adminFinanceReceiptProgressValid(p){
 const flags=['readOnly','moneyMoved','receivingCompleted','refundCompleted','paymentRecorded',
  'entitlementVerified','netRecorded','historicalNet','reviewRequired','commercialCycleVerified','bankPayoutVerified'];
 if(p?.source!=='canonical_receipt_progress'||!flags.every(k=>typeof p[k]==='boolean')||
  p.readOnly!==true||p.moneyMoved!==false||p.commercialCycleVerified!==false||p.bankPayoutVerified!==false||
  !['receiving_completed','refunded','awaiting_net','awaiting_entitlement','requires_review',
   'unavailable','outside_recent_window','no_receipt'].includes(p.state)||
  !(p.netCents===null||Number.isSafeInteger(p.netCents)&&p.netCents>0)||
  p.netRecorded!==(p.netCents!==null)||p.historicalNet&&(!p.netRecorded||p.state!=='refunded')||
  p.receivingCompleted!==(p.state==='receiving_completed')||
  p.receivingCompleted&&(!p.paymentRecorded||!p.entitlementVerified||!p.netRecorded||p.historicalNet||p.reviewRequired)||
  p.refundCompleted&&(!['refunded','requires_review'].includes(p.state)||!p.paymentRecorded||!p.entitlementVerified)||
  p.state==='requires_review'&&!p.reviewRequired)return false;
 return true;
}
function adminFinanceReceiptProgressView(p,key,nextAction){
 if(!adminFinanceReceiptProgressValid(p))return '<div class="notice danger">A conferência da cobrança precisa ser atualizada.</div>';
 const labels={receiving_completed:'Recebimento concluído',refunded:p.refundCompleted?'Devolução concluída':'Devolução em conferência',
  awaiting_net:'Aguardando líquido do provedor',awaiting_entitlement:'Conferir benefício da cobrança',
  requires_review:'Conferir divergência',unavailable:'Consulta indisponível',
  outside_recent_window:'Consultar recebimentos anteriores',no_receipt:'Sem recebimento confirmado'};
 const entitlement=p.refundCompleted?'Cancelamento dos cupons':key==='advertising'?'Campanha vinculada':key==='coupons'?'Cupons vinculados':'Crédito ou benefício';
 return '<div class="card flat" data-finance-receipt-progress="'+esc(p.state)+'">'+
  '<h4>'+esc(labels[p.state])+'</h4>'+
  '<div class="order-line"><strong>Pagamento:</strong> '+(p.paymentRecorded?'registrado':'sem comprovação nesta consulta')+'</div>'+
  '<div class="order-line"><strong>'+esc(entitlement)+':</strong> '+(p.entitlementVerified?'conferido na mesma cobrança':'conferência pendente')+'</div>'+
  '<div class="order-line"><strong>'+(p.historicalNet?'Líquido histórico':'Líquido liberado')+':</strong> '+
    (p.netRecorded?adminMoney(p.netCents):'conferência pendente')+'</div>'+
  (p.historicalNet?'<p class="tiny muted">Liberação anterior à devolução, preservada no histórico e fora dos valores vigentes.</p>':'')+
  (typeof nextAction==='string'?'<p><strong>Próxima etapa:</strong> '+esc(nextAction)+'</p>':'')+
  '<small>Esta consulta acompanha uma cobrança existente. Consumo, operação comercial e repasses têm comprovação própria.</small></div>';
}
function adminFinanceHomologationCatalog(){
 return [
  {key:'coupons',name:'Cupons pagos',detail:'3 cupons universais de R$ 5 por R$ 8,90',
   labels:{invoices:'Compras registradas',issuances:'Emissões de cupons',refunds:'Solicitações de devolução'},
   guide:'Validar compra verdadeira, QR/checkout do comprador, webhook, emissão única, resgate, estorno e extrato. O Pix de laboratório não cria cupons.'},
  {key:'mobility',name:'Planos moto e carro',detail:'Recargas de R$ 9,90, R$ 24,90 e R$ 49,90; Flex 9%',
   labels:{plans:'Planos pré-pagos ofertados',invoices:'Faturas Pix',providerEvidence:'Comprovantes do provedor',lots:'Lotes de crédito'},
   guide:'Validar recarga, confirmação do provedor, crédito único, reserva, consumo, cancelamento e estorno. Não gerar saldo de motorista usando Pix de laboratório.'},
  {key:'merchants',name:'Planos e taxas das revendas',detail:'Cobranças e carteira de créditos operacionais',
   labels:{charges:'Cobranças do provedor',events:'Eventos de pagamento'},
   guide:'Usar a conta vinculada ao titular para conferir o pagamento e o crédito. Depois, validar consumo e reversão dos créditos existentes. Comprar créditos não exige ativar as vendas da revenda.'},
  {key:'orders',name:'Pagamentos de pedidos',detail:'Checkout, pagamento e conciliação de pedidos',
   labels:{attempts:'Tentativas de pagamento',verifications:'Verificações do provedor'},
   guide:'Validar o provedor e o webhook sem revenda aqui. Um pedido real, suas taxas e eventual repasse só serão homologados com vendedor e compra legítimos.'},
  {key:'advertising',name:'Publicidade comercial',detail:'Teste real autorizado de R$ 19,90 por 7 dias',
   labels:{checkouts:'Checkouts emitidos',paymentEvents:'Eventos financeiros Ads',refunds:'Devoluções Ads'},
   guide:'Validar campanha aprovada, checkout do anunciante, valor, conta recebedora, webhook, ativação, cancelamento e conciliação. Institucional gratuita fica fora.'},
  {key:'benefits',name:'Bônus, cashback e comissões',detail:'Origem do crédito, devolução, repasse e saques',
   labels:{payoutClaims:'Solicitações de saque',providerObservations:'Consultas de pagamento no provedor',mobilityWelcomeUses:'Benefícios usados em corridas'},
   guide:'Testar origem financeira, reserva, débito único, reversão, saque autorizado e identificação do destinatário. Pix do laboratório não equivale a comissão paga.'},
  {key:'professional_ads',name:'Anúncios de profissionais',detail:'Diárias e faturamento de anúncios locais',
   labels:{billedDays:'Diárias lançadas'},
   guide:'Conferir contratação, cobrança e baixa pela origem correta. Não fabricar visualização, diária ou repasse para comprovar funcionamento.'}
 ];
}
function adminFinanceHomologationEvidenceState(){
 const actor=String(adminRuntime?.session?.user?.id||'');
 if(!adminRuntime.financeHomologationEvidence||
    adminRuntime.financeHomologationEvidence.actor!==actor){
  adminRuntime.financeHomologationEvidence={
    actor,selected:'coupons',loading:false,data:null,error:null};
 }
 return adminRuntime.financeHomologationEvidence;
}
function adminFinanceHomologationChoose(key){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||
    adminRuntime.section!=='finance'||adminFinanceWorkspaceCurrent()!=='homologation'||
    !adminFinanceHomologationCatalog().some(m=>m.key===key))return false;
 adminFinanceHomologationEvidenceState().selected=key;
 if(key==='advertising'&&typeof adminAdsIndependentLoad==='function')
  adminAdsIndependentLoad();
 if(key!=='coupons'&&adminRuntime.financeReal?.couponWatch)
  adminFinanceRealCouponStopWatch(adminRuntime.financeReal);
 render();
 if(['coupons','mobility','merchants','advertising'].includes(key))
  adminFinanceRealRefresh().catch(()=>{});
 return true;
}
async function adminFinanceHomologationRefresh(){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||
    adminRuntime.section!=='finance'||adminFinanceWorkspaceCurrent()!=='homologation')return;
 const state=adminFinanceHomologationEvidenceState();
 if(state.loading)return;
 const actor=state.actor;
 state.loading=true;state.error=null;render();
 try{
  const r=await adminInvoke({action:'finance-homologation-modules'});
  const keys=adminFinanceHomologationCatalog().map(m=>m.key);
  if(r?.source!=='admin_finance_homologation_modules_v1_919'||
     r?.readOnly!==true||r?.paymentsCreated!==0||r?.moneyMoved!==false||
     r?.merchantRequiredForLab!==false||
     r?.proofScope!=='counts_and_configuration_only'||
     r?.assessmentVersion!=='v1.920'||
     r.receiptProofScope!==undefined&&(r.receiptProofScope!=='same_receipt_entitlement_and_net'||
       !['coupons','mobility','merchants','advertising'].every(key=>
         adminFinanceReceiptProgressValid(r.modules?.find(m=>m.key===key)?.diagnosis?.receiptProgress)))||
     !Number.isSafeInteger(r?.labRecentCount)||r.labRecentCount<0||r.labRecentCount>6||
     !Array.isArray(r.modules)||r.modules.length!==keys.length||
     !keys.every(key=>r.modules.some(m=>m?.key===key&&
       (m.configured===true||m.configured===false||m.configured===null)&&
       m.counts&&Object.values(m.counts).every(n=>Number.isSafeInteger(n)&&n>=0)&&
       m.diagnosis?.financiallyHomologated===false&&
       m.diagnosis?.bankSettlementChecked===false&&
       m.diagnosis?.gatewayLabIsCommercialProof===false&&
       ['pending_real_payment','provider_or_ledger_evidence','needs_review']
        .includes(m.diagnosis?.state)&&
       Number.isSafeInteger(m.diagnosis.providerOrLedgerEvidence)&&
       m.diagnosis.providerOrLedgerEvidence>=0&&
       Number.isSafeInteger(m.diagnosis.labPixCount)&&
       m.diagnosis.labPixCount>=0&&m.diagnosis.labPixCount<=6&&
       ['none','pending','psp_processed','reversal','unverified','unavailable']
        .includes(m.diagnosis.latestLabWebhook)&&
       typeof m.diagnosis.nextAction==='string'&&m.diagnosis.nextAction.length>10)))
   throw Error('O servidor não confirmou as evidências de todos os módulos.');
  if(actor!==String(adminRuntime?.session?.user?.id||'')||
     adminCurrentRole()!=='superadmin')return;
  state.data=r;
 }catch(e){
  if(actor===String(adminRuntime?.session?.user?.id||'')){
   state.error=String(e?.message||'Falha ao consultar os módulos.');
   state.data=null;
  }
 }finally{
  if(actor===String(adminRuntime?.session?.user?.id||'')){
   state.loading=false;render();
  }
 }
}
// V1.927: genuine owner-bound module checkouts, inside the protected Finance Admin.
// Read-only actions never create a charge. All financial writes remain in the
// original customer/advertiser/driver backend with its own eligibility gates.
function adminFinanceRealState(){
 const actor=String(adminRuntime.session?.user?.id||'');
 if(!adminRuntime.financeReal||adminRuntime.financeReal.actor!==actor)
  adminRuntime.financeReal={actor,loadedKey:null,busy:false,data:null,error:null,
   payment:null,paymentUntil:0,requests:{},message:null,couponWatch:null,adsWatch:null,autoStatus:null};
 return adminRuntime.financeReal;
}
// Published Checkout Pix tariff. Conservative cent rounding is a forecast,
// never provider receipt evidence or authority to write funds/benefits.
function adminFinancePixTariff(cents){
 if(!Number.isSafeInteger(cents)||cents<1||cents>1000000000)return null;
 const rateBps=99,feeCents=Math.ceil(cents*rateBps/10000);
 return {grossCents:cents,rateBps,feeCents,netCents:cents-feeCents,
  sourceUrl:'https://www.mercadopago.com.br/ferramentas-para-vender/check-out',
  checkedOn:'2026-11-13',estimate:true};
}
function adminFinancePixTariffView(cents){
 const e=adminFinancePixTariff(cents);
 if(!e)return '';
 const money=c=>'R$ '+(c/100).toFixed(2).replace('.',',');
 return '<p class="tiny muted" data-mp-pix-estimate="true">'+
  '<strong>Taxa Pix prevista: '+money(e.feeCents)+' ('+String(e.rateBps/100).replace('.',',')+'%)</strong> · '+
  'Líquido previsto: <strong>'+money(e.netCents)+'</strong>.'+
  '<br><a href="'+e.sourceUrl+'" target="_blank" rel="noopener noreferrer">'+
  'Tarifa pública do Mercado Pago · consultada em 13/11/2026</a>. '+
  'Cálculo automático, arredondado para cima ao centavo. A conciliação confirma o valor efetivo.</p>';
}
function adminFinanceRealAllowed(key){
 return adminReady()&&adminCurrentRole()==='superadmin'&&
  adminRuntime.section==='finance'&&adminFinanceWorkspaceCurrent()==='homologation'&&
  adminFinanceHomologationEvidenceState().selected===key&&
  ['coupons','mobility','merchants','advertising'].includes(key);
}
async function adminFinanceRealApi(endpoint,body,idempotencyKey=''){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||
    adminRuntime.section!=='finance'||adminFinanceWorkspaceCurrent()!=='homologation'||
    !['coupon-credit-pix','mobility-fee-pix','merchant-billing-pix','ads-independent','ads-independent-checkout'].includes(endpoint))
  throw Error('Acesso à operação financeira não autorizado.');
 const token=await adminAccessToken();
 const response=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/'+endpoint,{
  method:'POST',headers:{'Content-Type':'application/json',
   'apikey':CHAMA_BACKEND.publishableKey,'Authorization':'Bearer '+token,
   ...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},
  body:JSON.stringify(body),cache:'no-store'
 });
 let data=null;try{data=await response.json()}catch{}
 if(!response.ok)throw Error(String(data?.message||data?.error||'Operação não autorizada pelo serviço financeiro.'));
 return data;
}
function adminFinanceRealPaymentUrl(value){
 try{
  const u=new URL(String(value||''));const h=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443'||
     !(['mercadopago.com','mercadopago.com.br'].includes(h)||
       h.endsWith('.mercadopago.com')||h.endsWith('.mercadopago.com.br'))||
     u.pathname.toLowerCase().split('/').includes('sandbox'))return '';
  return u.href;
 }catch{return ''}
}
function adminFinanceRealClearPayment(){
 const state=adminFinanceRealState();state.payment=null;state.paymentUntil=0;
}
function adminFinanceRealRememberPayment(kind,record){
 const state=adminFinanceRealState();
 const source=['mobility','merchants'].includes(kind)?record?.charge:record;
 if(!source){adminFinanceRealClearPayment();return;}
 const raw=kind==='advertising'?source.checkoutUrl:
   ['mobility','merchants'].includes(kind)?source.paymentLinkUrl:source.paymentUrl;
 const link=adminFinanceRealPaymentUrl(raw);
 const deadline=Date.parse(String(source.expiresAt||''));
 // Original coupon/driver Pix requires a fresh, future expiry from its own
 // authenticated backend. An Ads preference has a separate checkout contract.
 const withinDeadline=Number.isFinite(deadline)
  &&deadline>Date.now()+60000;
 const payable=withinDeadline&&(kind==='advertising'?source.status==='checkout_ready'&&source.pixPayable===true:
   ['mobility','merchants'].includes(kind)?source.status==='active':source.pixPayable===true);
 const pix=['mobility','merchants'].includes(kind)?source.brCode:source.pixCode;
 state.payment={kind,status:String(source.status||''),amountCents:Number(source.amountCents)||0,
  url:payable?link:'',pix:payable&&typeof pix==='string'&&pix.length>30?pix:''};
 state.paymentUntil=payable?deadline:0;
 // Reuse the OFFLINE QR encoder already shipped for the Admin Pix laboratory.
 // Its SVG uses the exact verified BR Code; no remote QR endpoint is involved.
 if(state.payment.pix){
  const snapshot=state.payment;
  (globalThis.tamaoPixLoadEncoder?.()||adminFinanceLabLoadQrEncoder()).then(()=>{
   if(adminRuntime.financeReal===state&&state.payment===snapshot&&
      Date.now()<state.paymentUntil&&adminReady()&&
      adminRuntime.section==='finance')render();
  }).catch(()=>{});
 }
 setTimeout(()=>{
  if(adminRuntime.financeReal===state&&Date.now()>=state.paymentUntil){
   adminFinanceRealClearPayment();
   if(adminReady()&&adminRuntime.section==='finance')render();
  }
 },Math.max(0,state.paymentUntil-Date.now()));
}
function adminFinanceRealCopyPix(){
 const state=adminFinanceRealState();
 if(!adminReady()||adminCurrentRole()!=='superadmin'||
    Date.now()>state.paymentUntil||!state.payment?.pix)return false;
 adminCopyText(state.payment.pix,'Pix da operação real');return true;
}
function adminFinanceRealFocusPayment(key){
 const state=adminFinanceRealState(),current=state.payment;
 if(!adminFinanceRealAllowed(key)||!current||current.kind!==key||
    Date.now()>state.paymentUntil||!current.pix&&!current.url||
    typeof requestAnimationFrame!=='function')return;
 requestAnimationFrame(()=>{
  if(adminFinanceRealAllowed(key)&&adminFinanceRealState()===state&&
     state.payment===current&&Date.now()<state.paymentUntil)
   document.getElementById('admin-finance-real-pix')?.scrollIntoView?.({
    behavior:'smooth',block:'center'
   });
 });
}
// Poll ONLY the existing customer-owned Pix, never create another charge.
// Stop as soon as the ledger records the payment or the page/session changes.
function adminFinanceRealCouponStopWatch(state){
 const w=state?.couponWatch;
 if(w?.timer!=null&&typeof clearTimeout==='function')clearTimeout(w.timer);
 if(state)state.couponWatch=null;
}
function adminFinanceRealCouponWatch(state,invoiceId){
 if(!adminFinanceRealAllowed('coupons')||!/^[0-9a-f-]{36}$/i.test(String(invoiceId)))return;
 if(state.couponWatch?.invoiceId===invoiceId)return;
 adminFinanceRealCouponStopWatch(state);
 const w={invoiceId,startedAt:Date.now(),timer:null};state.couponWatch=w;
 const active=()=>adminRuntime.financeReal===state&&state.couponWatch===w&&
  state.actor===String(adminRuntime.session?.user?.id||'')&&adminFinanceRealAllowed('coupons');
 const poll=async()=>{
  w.timer=null;
  if(!active()){adminFinanceRealCouponStopWatch(state);return;}
  if(Date.now()-w.startedAt>=900000){adminFinanceRealCouponStopWatch(state);return;}
  if(!state.busy&&document.visibilityState!=='hidden'){
   try{
    const result=await adminFinanceRealApi('coupon-credit-pix',
     {action:'invoice-status',invoiceId});
    if(!active())return;
    if(result?.ok===true&&result.invoiceId===invoiceId&&
       ['paid','review_required','refunded','cancelled','expired'].includes(result.status)){
     const history=await adminFinanceRealApi('coupon-credit-pix',{action:'my-vouchers'});
     if(!active())return;
     if(history?.source==='clube_coupon_paid_my_vouchers_v1'&&
        Array.isArray(history.purchases)&&
        history.purchases.some(p=>p.invoiceId===invoiceId&&p.status===result.status)){
      if(state.data)state.data.history=history;
      adminFinanceRealClearPayment();
      adminFinanceRealCouponStopWatch(state);
      state.message=result.status==='paid'?'Pix pago e registrado no TAMÃO. Confira seus cupons; a conciliação contábil é separada.':
       'O status da compra mudou. Consulte a situação financeira, sem pagar novamente.';
      render();return;
     }
    }
   }catch{/* A failed read never changes financial status. */}
  }
  if(active())w.timer=setTimeout(poll,50000);
 };
 w.timer=setTimeout(poll,50000);
}
// V1.944: automatic reconciliation of ONE existing, owner-bound Ads checkout.
// Only an authenticated provider GET + the original billing fact RPC can
// confirm approval. This watcher NEVER creates a preference or a charge.
// Cap at five checks (45s, then every 3 minutes), below the PSP/Edge quota.
function adminFinanceRealAdsStopWatch(state){
 const w=state?.adsWatch;
 if(w?.timer!=null&&typeof clearTimeout==='function')clearTimeout(w.timer);
 if(state)state.adsWatch=null;
}
function adminFinanceRealAdsWatch(state,campaignId){
 if(!adminFinanceRealAllowed('advertising')||
    !/^[0-9a-f-]{36}$/i.test(String(campaignId||'')))return;
 if(state.adsWatch?.campaignId===campaignId)return;
 adminFinanceRealAdsStopWatch(state);
 const w={campaignId,startedAt:Date.now(),timer:null,attempts:0};
 state.adsWatch=w;
 const active=()=>adminRuntime.financeReal===state&&state.adsWatch===w&&
  state.actor===String(adminRuntime.session?.user?.id||'')&&
  adminFinanceRealAllowed('advertising');
 const poll=async()=>{
  w.timer=null;
  if(!active()||w.attempts>=5||Date.now()-w.startedAt>1200000){
   adminFinanceRealAdsStopWatch(state);return;
  }
  if(!state.busy&&document.visibilityState!=='hidden'){
   w.attempts++;
   try{
    const result=await adminFinanceRealApi('ads-independent-checkout',{
     action:'reconcile',campaignId});
    if(!active())return;
    if(result?.source!=='ads_independent_reconcile_v1_886')
     throw Error('Conciliação da campanha não confirmada.');
    if(result.status==='payment_approved'&&result.paymentApproved===true){
     const mine=await adminFinanceRealApi('ads-independent',{action:'mine'});
     if(!active())return;
     if(mine?.source==='ads_independent_mine_v1_884'&&
       mine.noCharge===true&&Array.isArray(mine.rows)&&
       mine.rows.some(r=>r.id===campaignId&&
         r.fixedFeeStatus==='payment_approved')){
      if(state.data)state.data.mine=mine;
      adminFinanceRealClearPayment();
      adminFinanceRealAdsStopWatch(state);
      state.message='Pagamento confirmado pelo Mercado Pago. A publicação da campanha depende da aprovação comercial; liquidação bancária continua separada.';
      render();return;
     }
    }
    if(result.status==='payment_reversed'){
     adminFinanceRealClearPayment();
     adminFinanceRealAdsStopWatch(state);
     state.message='O Mercado Pago registrou reversão. A campanha permanece sem liberação financeira.';
     render();return;
    }
   }catch(error){
    if(!active())return;
    // A malformed financial readback is not an approved payment: fail closed.
    // Ordinary network/PSP availability errors should not silence monitoring
    // of the SAME checkout while the existing five-attempt budget remains.
    if(String(error?.message||'')==='Conciliação da campanha não confirmada.'){
     adminFinanceRealAdsStopWatch(state);
     state.message='O Mercado Pago não confirmou a conferência. Revise a cobrança existente; não gere outra.';
     render();return;
    }
    if(w.attempts>=5){
     adminFinanceRealAdsStopWatch(state);
     state.message='Conferência temporária indisponível após cinco tentativas. Consulte o checkout existente; não gere outra cobrança.';
     render();return;
    }
    state.message='Falha temporária na consulta ao Mercado Pago. O TAMÃO verificará novamente esta mesma campanha, sem emitir outra cobrança.';
    render();
   }
  }
  if(active())w.timer=setTimeout(poll,180000);
 };
 w.timer=setTimeout(poll,45000);
}
function adminFinanceOwnedBillingValid(data){
 return data?.source==='admin_finance_owned_billing_v1'&&data.readOnly===true&&data.paymentsCreated===0&&
  Array.isArray(data.accounts)&&data.accounts.length<=50&&
  data.accounts.every(m=>/^[0-9a-f-]{36}$/i.test(String(m.id||''))&&typeof m.name==='string')&&
  (!data.selectedMerchantId||data.accounts.some(m=>m.id===data.selectedMerchantId))&&
  Array.isArray(data.plans)&&data.plans.every(p=>/^[a-z][a-z0-9_]{1,39}$/.test(String(p.planKey||''))&&
   Number.isSafeInteger(p.priceCents)&&p.priceCents>=100&&Number.isSafeInteger(p.creditCents)&&p.creditCents>0);
}
function adminFinanceOwnMerchantChoose(id){
 const state=adminFinanceRealState();
 if(!adminFinanceRealAllowed('merchants')||state.busy||
   !state.data?.billing?.accounts?.some(m=>m.id===id))return false;
 state.selectedMerchantId=id;adminFinanceRealClearPayment();
 adminFinanceRealMerchantStopWatch(state);adminFinanceRealRefresh();return true;
}
function adminFinanceRealMerchantStopWatch(state){
 if(state?.merchantWatch?.timer)globalThis.clearTimeout?.(state.merchantWatch.timer);
 if(state)state.merchantWatch=null;
}
function adminFinanceRealMerchantWatch(state,merchantId){
 if(!adminFinanceRealAllowed('merchants')||state.actor!==String(adminRuntime.session?.user?.id||''))return;
 if(state.merchantWatch?.merchantId===merchantId)return;
 adminFinanceRealMerchantStopWatch(state);
 const w={merchantId,timer:null,startedAt:Date.now(),attempts:0};state.merchantWatch=w;
 const poll=async()=>{
  w.timer=null;
  if(adminRuntime.financeReal!==state||state.merchantWatch!==w||
    !adminFinanceRealAllowed('merchants')||state.actor!==String(adminRuntime.session?.user?.id||'')||
    Date.now()-w.startedAt>900000||w.attempts>=30){adminFinanceRealMerchantStopWatch(state);return;}
  if(!state.busy&&document.visibilityState!=='hidden'){
   w.attempts++;await adminFinanceRealRefresh();
  }
  if(state.merchantWatch===w)w.timer=setTimeout(poll,20000);
 };
 w.timer=setTimeout(poll,20000);
}
function adminFinanceMerchantReceiptEvidence(state,status){
 if(!adminFinanceRealAllowed('merchants')||status?.entitlementApplied!==true||
    status.charge?.status!=='completed'||!status.charge.id||
    state!==adminFinanceRealState()||state.evidenceReceipt===status.charge.id||
    typeof adminFinanceHomologationRefresh!=='function'||adminFinanceHomologationEvidenceState().loading)return false;
 state.evidenceReceipt=status.charge.id;
 adminFinanceHomologationRefresh().catch(()=>{});return true;
}
function adminFinanceAdsDraftField(field,value){
 const state=adminFinanceRealState(),limits={advertiser:120,title:80,description:240,destination:500};
 if(!adminFinanceRealAllowed('advertising')||state.busy||!Object.hasOwn(limits,field))return false;
 state.adsDraft={...(state.adsDraft||{}),[field]:String(value||'').slice(0,limits[field])};return true;
}
function adminFinanceAdsDraftTamao(){
 const state=adminFinanceRealState();
 if(!adminFinanceRealAllowed('advertising')||state.busy)return false;
 state.adsDraft={advertiser:'TAMÃO',title:'Conheça o TAMÃO em São Gabriel',
  description:'Conheça a plataforma TAMÃO e acompanhe as novidades de comércio e serviços locais em São Gabriel. Cadastre-se para participar.',
  destination:'https://tamao.com.br/'};
 state.message='Anúncio do TAMÃO preenchido para sua revisão. O envio, a aprovação e o pagamento continuam nas ações correspondentes.';
 render();return true;
}
async function adminFinanceAdsReadOwned(){
 const mine=await adminFinanceRealApi('ads-independent',{action:'mine'});
 const review=await adminInvoke({action:'ads-independent-read',ownedOnly:true});
 if(mine?.source!=='ads_independent_mine_v1_884'||mine.noCharge!==true||
    !Array.isArray(mine.rows)||mine.rows.length>30||
    review?.source!=='admin_ads_independent_read_v1_884'||review.readOnly!==true||
    review.ownedOnly!==true||!Array.isArray(review.rows)||review.rows.length!==mine.rows.length||
    new Set(review.rows.map(r=>r.id)).size!==review.rows.length||
    !review.rows.every(r=>mine.rows.some(m=>m.id===r.id&&m.version===r.version&&m.status===r.status)&&
      typeof r.title==='string'&&typeof r.description==='string'&&typeof r.destination==='string'))
  throw Error('As campanhas mudaram ou sua titularidade não foi confirmada. Atualize a consulta.');
 return {mine,reviewRows:review.rows,deliveryEnabled:review.deliveryEnabled===true};
}
async function adminFinanceAdsCheckout(campaignId){
 if(!adminFinanceRealAllowed('advertising'))return false;
 const state=adminFinanceRealState(),actor=state.actor;
 if(state.busy||adminRuntime.actionPending)return false;
 const selected=state.data?.mine?.rows?.find(r=>r.id===campaignId);
 const snapshot=state.data?.reviewRows?.find(r=>r.id===campaignId);
 const focusError=()=>{
  if(typeof requestAnimationFrame!=='function')return;
  requestAnimationFrame(()=>{
   if(adminRuntime.financeReal===state&&actor===String(adminRuntime.session?.user?.id||''))
    document.getElementById('admin-finance-real-operation')?.scrollIntoView?.({behavior:'smooth',block:'start'});
  });
 };
 const fail=message=>{state.error=message;render();focusError();return false};
 if(!selected||!snapshot||!/^[0-9a-f-]{36}$/i.test(String(campaignId))||
    !['submitted','approved'].includes(selected.status)||selected.budgetCents!==1990||selected.durationDays!==7)
  return fail('Selecione o anúncio desta conta de R$ 19,90 por 7 dias.');
 if(selected.fixedFeeStatus==='payment_approved')return fail('O pagamento desta campanha já está confirmado. Consulte a operação existente.');
 const recovering=selected.fixedFeeStatus==='checkout_ready';
 if(!recovering&&document.getElementById('admin-finance-real-ads-consent-'+campaignId)?.checked!==true)
  return fail('Marque a confirmação abaixo do anúncio para aprovar e gerar a cobrança de R$ 19,90.');
 const fingerprint=r=>JSON.stringify([r.id,r.advertiser,r.title,r.description,r.destination,r.budgetCents,r.durationDays]);
 const consented=fingerprint(snapshot);
 const active=()=>adminRuntime.financeReal===state&&actor===String(adminRuntime.session?.user?.id||'')&&adminFinanceRealAllowed('advertising');
 const check=()=>{if(!active())throw Error('A conta ou a área financeira mudou. Nenhuma nova etapa será iniciada.')};
 let phase='Conferindo campanha';
 state.busy=true;state.error=null;state.message='Conferindo o anúncio e a conta recebedora…';render();
 try{
  let data=await adminFinanceAdsReadOwned();check();
  let row=data.reviewRows.find(r=>r.id===campaignId),owned=data.mine.rows.find(r=>r.id===campaignId);
  if(!row||!owned||fingerprint(row)!==consented||!['submitted','approved'].includes(row.status))
   throw Error('O anúncio foi alterado. Confira o conteúdo atualizado antes de autorizar.');
  state.data=data;
  if(owned.fixedFeeStatus==='checkout_ready'&&owned.fixedFeePixPayable===true&&
     typeof owned.fixedFeePixCode==='string'&&Date.parse(owned.fixedFeePixExpiresAt)>Date.now()+60000){
   adminFinanceRealRememberPayment('advertising',{status:'checkout_ready',pixPayable:true,
    pixCode:owned.fixedFeePixCode,expiresAt:owned.fixedFeePixExpiresAt,amountCents:owned.budgetCents});
   state.message='Pix original recuperado. Escaneie o QR Code ou copie o código abaixo.';
   adminFinanceRealAdsWatch(state,campaignId);return true;
  }
  if(recovering&&owned.fixedFeeStatus!=='checkout_ready')
   throw Error('A cobrança existente mudou de situação. Consulte o pagamento antes de qualquer nova emissão.');
  if(owned.fixedFeeStatus&&!['reserved','checkout_ready'].includes(owned.fixedFeeStatus))
   throw Error('A cobrança desta campanha já está em outra etapa. Consulte a operação existente.');
  phase='Conferindo Mercado Pago';
  const preflight=await adminInvoke({action:'ads-independent-psp-preflight'});check();
  if(preflight?.source!=='ads_independent_psp_preflight_v1_890'||preflight.readOnly!==true||
     preflight.paymentsCreated!==0||
     !Number.isSafeInteger(preflight.salesVersion)||preflight.salesVersion<1)
   throw Error('A verificação do Mercado Pago da publicidade não foi confirmada.');
  if(preflight.readyForFinancialHomologation!==true){
   const missing=[['tokenConfigured','credencial de produção'],['sellerVerified','conta recebedora'],
    ['checkoutConfigured','Checkout Pro'],['webhookConfigured','webhook Ads'],
    ['signedWebhookConfigured','assinatura do webhook Ads']].filter(([key])=>preflight[key]!==true).map(([,label])=>label);
   throw Error('Configuração de publicidade pendente: '+missing.join(', ')+'. Confira o diagnóstico de Ads.');
  }
  if(row.status==='submitted'){
   phase='Aprovando o anúncio revisado';
   const approved=await adminPerform('ads-independent-action',{decision:'approve',campaignId,
    expectedVersion:row.version,reason:'Anúncio revisado pelo titular e aprovado explicitamente para homologação financeira.'});check();
   if(approved?.source!=='admin_ads_independent_action_v1_884'||approved.campaignId!==campaignId||
      approved.status!=='approved'||approved.billingEnabled!==false||approved.paymentCreated!==false)
    throw Error('A aprovação do anúncio não foi confirmada.');
   data=await adminFinanceAdsReadOwned();check();row=data.reviewRows.find(r=>r.id===campaignId);owned=data.mine.rows.find(r=>r.id===campaignId);
   if(!row||row.status!=='approved'||fingerprint(row)!==consented)throw Error('A campanha aprovada não corresponde ao anúncio revisado.');
   state.data=data;
  }
  if(data.mine.fixedFeeSalesEnabled!==true&&!(data.mine.homologationCampaignId===campaignId&&
     Date.parse(String(data.mine.homologationExpiresAt||''))>Date.now())){
   phase='Autorizando esta cobrança de homologação';
   const allowed=await adminPerform('ads-independent-homologation-action',{enabled:true,campaignId,
    expectedVersion:preflight.salesVersion,confirmation:'HOMOLOGAR',
    reason:'Titular revisou o anúncio e autorizou exclusivamente sua cobrança real de R$ 19,90 por sete dias.'});check();
   if(allowed?.source!=='admin_ads_independent_homologation_v1_892'||allowed.homologationAuthorized!==true||
      allowed.salesEnabled!==false||allowed.billingEnabled!==false||allowed.newChargesCreated!==false)
    throw Error('A autorização específica da campanha não foi confirmada.');
   data=await adminFinanceAdsReadOwned();check();state.data=data;
  }
  if(data.mine.fixedFeeSalesEnabled!==true&&!(data.mine.homologationCampaignId===campaignId&&
     Date.parse(String(data.mine.homologationExpiresAt||''))>Date.now()))
   throw Error('Esta campanha ainda não possui autorização válida para checkout.');
  phase='Gerando a cobrança original';
  const result=await adminFinanceRealApi('ads-independent-checkout',{action:'purchase',campaignId,
    requestId:campaignId,acceptFixedFee:true});check();
  if(result?.source==='ads_independent_reconcile_v1_886'&&result.status==='payment_approved'&&result.paymentApproved===true){
   state.data=await adminFinanceAdsReadOwned();check();
   adminFinanceRealClearPayment();state.message='Pagamento de publicidade confirmado.';return true;
  }
  if(result?.source!=='ads_independent_checkout_v1_886'||result.status!=='checkout_ready'||
     result.amountCents!==1990||result.viewChargesCents!==0||result.pixPayable!==true||
     typeof result.pixCode!=='string'||result.pixCode.length<30||
     !Number.isFinite(Date.parse(String(result.expiresAt||'')))||Date.parse(String(result.expiresAt||''))<=Date.now()+60000)
   throw Error('O Mercado Pago ainda não confirmou um Pix válido. Consulte esta mesma cobrança.');
  adminFinanceRealRememberPayment('advertising',result);
  const saved=state.data.mine.rows.find(r=>r.id===campaignId);
  if(saved){saved.fixedFeeStatus='checkout_ready';saved.fixedFeeCheckoutUrl=null;
   saved.fixedFeePaymentMethod='pix';saved.fixedFeePixCode=result.pixCode;
   saved.fixedFeePixExpiresAt=result.expiresAt;saved.fixedFeePixPayable=true;}
  adminFinanceRealAdsWatch(state,campaignId);
  state.message='Pix de R$ 19,90 pronto. Pague pelo QR Code ou pelo código copia e cola abaixo.';
  return true;
 }catch(error){
  if(active()){
   state.error=phase+': '+String(error?.message||error);
   state.message='Retome esta mesma campanha. A consulta não cria outra cobrança.';
   try{const updated=await adminFinanceAdsReadOwned();if(active())state.data=updated}catch{}
  }
  return false;
 }finally{
  state.busy=false;
  if(active()){render();if(state.error)focusError();else if(state.payment?.kind==='advertising')adminFinanceRealFocusPayment('advertising');}
 }
}
async function adminFinanceAdsCopyPix(campaignId){
 if(!adminFinanceRealAllowed('advertising'))return false;
 const state=adminFinanceRealState(),actor=state.actor;
 const fresh=await adminFinanceAdsReadOwned();
 if(!adminFinanceRealAllowed('advertising')||adminFinanceRealState()!==state||actor!==state.actor)return false;
 state.data=fresh;
 const row=fresh.mine.rows.find(r=>r.id===campaignId);
 if(row?.fixedFeeStatus!=='checkout_ready'||row.fixedFeePixPayable!==true||
   typeof row.fixedFeePixCode!=='string'||Date.parse(row.fixedFeePixExpiresAt)<=Date.now()+60000){render();return false;}
 adminCopyText(row.fixedFeePixCode,'Código Pix da publicidade');return true;
}

async function adminFinanceRealRefresh(){
 const key=adminFinanceHomologationEvidenceState().selected;
 if(!adminFinanceRealAllowed(key))return;
 const state=adminFinanceRealState(),actor=state.actor;
 if(state.busy)return;
 state.busy=true;state.error=null;render();
 try{
  let data,recoveredPix=null,recoveryError='';
  if(key==='coupons'){
   const history=await adminFinanceRealApi('coupon-credit-pix',{action:'my-vouchers'});
   const catalog=await adminFinanceRealApi('coupon-credit-pix',{action:'catalog'});
   if(catalog?.source!=='clube_paid_catalog_v1_807'||!Array.isArray(catalog.packages)||
      history?.source!=='clube_coupon_paid_my_vouchers_v1'||!Array.isArray(history.purchases))
    throw Error('O checkout de cupons não confirmou o catálogo e o histórico.');
   data={catalog,history};
   // Read-only machine status: never create Pix during page refresh.
   // Voucher spendability and provider NET are independent. A sponsor-paid
   // voucher can be usable while the original Pix remains NET-unreconciled.
   const awaiting=history.purchases.find(p=>p.status==='paid'&&
     (p.fundingPending===true||p.netReconciliationRecorded===false)&&
     /^[0-9a-f-]{36}$/i.test(String(p.invoiceId||'')));
   state.autoStatus=null;
   if(awaiting){
    try{
     const status=await adminInvoke({action:'clube-coupon-auto-status',
       invoiceId:awaiting.invoiceId});
     if(status?.source==='coupon_auto_net_status_v1_931'&&
       status.readOnly===true&&status.invoiceId===awaiting.invoiceId)
       state.autoStatus=status;
    }catch{/* Original paid receipt remains visible if auto-status is offline. */}
   }
   // Fetch the ORIGINAL pending invoice, GET-only at Mercado Pago. Never
   // perform action:purchase as a side effect of opening this Admin page.
   const pending=history.purchases.find(row=>
    ['prepared','awaiting_payment'].includes(row?.status)&&
    /^[0-9a-f-]{36}$/i.test(String(row?.invoiceId||'')));
   if(pending){
    try{
     const read=await adminFinanceRealApi('coupon-credit-pix',{
      action:'invoice-status',invoiceId:pending.invoiceId});
     if(read?.ok===true){
      recoveredPix=read;
      // A fresh PSP confirmation may have repaired a delayed webhook.
      // Re-read the authoritative voucher history before rendering Admin.
      if(['paid','review_required','refunded'].includes(read.status)){
       const latest=await adminFinanceRealApi('coupon-credit-pix',{
        action:'my-vouchers'});
       if(latest?.source==='clube_coupon_paid_my_vouchers_v1'&&
          Array.isArray(latest.purchases)&&
          latest.purchases.some(p=>p.invoiceId===pending.invoiceId&&
            p.status===read.status))data.history=latest;
      }
     }else recoveryError='Não foi possível recuperar o Pix original. Consulte a fatura existente.';
    }catch{recoveryError='A consulta do Pix original falhou. Tente consultar a fatura existente.';}
   }
  }else if(key==='merchants'){
   let billing=await adminInvoke({action:'finance-owned-billing-read',merchantId:state.selectedMerchantId||''});
   if(!adminFinanceOwnedBillingValid(billing))throw Error('A conta e o catálogo de créditos da revenda não foram confirmados.');
   let status={ok:true,charge:null};
   if(billing.selectedMerchantId){
    state.selectedMerchantId=billing.selectedMerchantId;
    status=await adminFinanceRealApi('merchant-billing-pix',{action:'status',merchantId:billing.selectedMerchantId});
    if(status?.source!=='merchant_billing_pix_status_v1'||status.ok!==true||status.newChargesCreated!==0)
     throw Error('A consulta da cobrança original não foi confirmada.');
    if(status.charge?.status==='completed'){
     billing=await adminInvoke({action:'finance-owned-billing-read',merchantId:billing.selectedMerchantId});
     if(!adminFinanceOwnedBillingValid(billing))throw Error('O saldo da revenda não pôde ser confirmado após o pagamento.');
    }
    if(status.charge?.status==='active')recoveredPix=status;
   }
   data={billing,status};
  }else if(key==='mobility'){
   const response=await adminFinanceRealApi('mobility-fee-pix',{action:'status'});
   if(response?.ok!==true)throw Error('A cobrança do motorista não foi verificada.');
   data={status:response};
   if(response.charge)recoveredPix=response;
   if(response.charge?.status==='active'&&typeof globalThis.tamaoPixWatch==='function'){
    const invoiceId=response.charge.invoiceId;
    globalThis.tamaoPixWatch('admin-mobility:'+actor+':'+invoiceId,
     ()=>adminFinanceRealAllowed('mobility')&&adminFinanceRealState()===state&&state.data?.status?.charge?.status==='active',
     async()=>{
      if(state.busy)return;
      const fresh=await adminFinanceRealApi('mobility-fee-pix',{action:'status'});
      if(!adminFinanceRealAllowed('mobility')||adminFinanceRealState()!==state||fresh?.ok!==true)return;
      state.data.status=fresh;
      if(fresh.charge?.status==='active')adminFinanceRealRememberPayment('mobility',fresh);
      else adminFinanceRealClearPayment();render();
     });
   }
  }else{
   data=await adminFinanceAdsReadOwned();
   const response=data.mine;
   // Recover the ORIGINAL checkout after refresh, never generate a duplicate.
   const original=response.rows.find(r=>r.status==='approved'&&
     r.fixedFeeStatus==='checkout_ready'&&
     r.fixedFeePixPayable===true&&typeof r.fixedFeePixCode==='string'&&
     Date.parse(r.fixedFeePixExpiresAt)>Date.now()+60000);
   if(original)recoveredPix={status:'checkout_ready',pixPayable:true,
     pixCode:original.fixedFeePixCode,expiresAt:original.fixedFeePixExpiresAt,amountCents:original.budgetCents};
  }
  if(actor!==String(adminRuntime.session?.user?.id||'')||!adminFinanceRealAllowed(key))return;
  state.data=data;state.loadedKey=key;
  if(recoveredPix)adminFinanceRealRememberPayment(key,recoveredPix);
  else adminFinanceRealClearPayment();
  if(key==='advertising'){
   const active=data.mine.rows.find(r=>r.status==='approved'&&
     r.fixedFeeStatus==='checkout_ready'&&
     (r.fixedFeePixPayable===true||adminFinanceRealPaymentUrl(r.fixedFeeCheckoutUrl)));
   if(active)adminFinanceRealAdsWatch(state,active.id);
   else adminFinanceRealAdsStopWatch(state);
  }else adminFinanceRealAdsStopWatch(state);
  if(key==='coupons'){
   const pending=data.history.purchases.find(p=>
    ['prepared','awaiting_payment'].includes(p.status)&&
    /^[0-9a-f-]{36}$/i.test(String(p.invoiceId||'')));
   if(pending)adminFinanceRealCouponWatch(state,pending.invoiceId);
   else adminFinanceRealCouponStopWatch(state);
   const paid=data.history.purchases.some(p=>p.status==='paid');
   state.message=paid?'Pix pago e registrado no TAMÃO. Confira os benefícios na lista abaixo.':
    recoveryError||'Conferência concluída, sem criar cobrança.';
  }else state.message=recoveryError||'Conferência concluída, sem criar cobrança.';
  if(key==='merchants'&&(['preparing','active'].includes(data.status?.charge?.status)||
     data.status?.charge?.status==='completed'&&data.status.entitlementApplied!==true))
   adminFinanceRealMerchantWatch(state,data.billing.selectedMerchantId);
  else adminFinanceRealMerchantStopWatch(state);
  if(key==='merchants')adminFinanceMerchantReceiptEvidence(state,data.status);
 }catch(e){
  if(actor===String(adminRuntime.session?.user?.id||'')){
   state.error=String(e?.message||e);state.data=null;state.loadedKey=null;
  }
 }finally{
  if(actor===String(adminRuntime.session?.user?.id||'')){
   state.busy=false;render();
   if(key==='coupons'&&state.payment?.pix)adminFinanceRealFocusPayment(key);
  }
 }
}
// V1.961 — return from a banking/payment tab must re-read the ORIGINAL
// account-owned financial state. Visibility/focus/network recovery do not
// mint charges, mark invoices paid, or bypass the ordinary role check.
function adminFinanceReadbackOnReturn(){
 if(typeof document==='undefined'||document.visibilityState!=='visible')return false;
 const key=adminFinanceHomologationEvidenceState().selected;
 if(!adminFinanceRealAllowed(key))return false;
 const state=adminFinanceRealState();
 if(state.busy)return false;
 const now=Date.now();
 if(now-(Number(state.returnReadAt)||0)<15000)return false;
 state.returnReadAt=now;
 adminFinanceRealRefresh().catch(()=>{});
 return true;
}
function adminBindFinanceReadbackOnReturn(){
 if(globalThis.__tamaoFinanceReturnBound||typeof document==='undefined'||
    typeof document.addEventListener!=='function')return;
 globalThis.__tamaoFinanceReturnBound=true;
 document.addEventListener('visibilitychange',adminFinanceReadbackOnReturn);
 if(typeof globalThis.addEventListener==='function'){
  globalThis.addEventListener('focus',adminFinanceReadbackOnReturn);
  globalThis.addEventListener('online',adminFinanceReadbackOnReturn);
 }
}
adminBindFinanceReadbackOnReturn();

async function adminFinanceRealAction(operation,choice=''){
 const key=adminFinanceHomologationEvidenceState().selected;
 if(!adminFinanceRealAllowed(key))return;
 if(key==='advertising'&&operation==='purchase')return adminFinanceAdsCheckout(choice);
 const state=adminFinanceRealState(),actor=state.actor;
 if(state.busy||state.loadedKey!==key)return;
 const consent=()=>globalThis.confirm?.('Esta operação pode criar uma cobrança REAL e obrigações financeiras. O pagamento será feito separadamente por você. Confirmar?')===true;
 let endpoint='',body=null;
 if(key==='coupons'&&operation==='purchase'){
  const pkg=state.data?.catalog?.packages?.find(p=>p.packageKey===choice);
  const pending=state.data?.history?.purchases?.some(p=>['prepared','awaiting_payment'].includes(p.status));
  const paid=state.data?.history?.purchases?.some(p=>
   ['paid','refunded'].includes(p.status)&&p.packageKey===choice);
  if(!pkg||pending||paid||state.data.catalog.couponSalesEnabled!==true||
     document.getElementById('admin-finance-real-coupon-terms')?.checked!==true||
     pkg.termsVersion!=='clube_coupon_terms_v1_813'||!consent())return;
  if(!state.requests['coupon-'+choice])state.requests['coupon-'+choice]=crypto.randomUUID();
  endpoint='coupon-credit-pix';body={action:'purchase',packageKey:choice,
   requestId:state.requests['coupon-'+choice],termsAccepted:true,termsVersion:pkg.termsVersion};
 }else if(key==='coupons'&&operation==='check'){
  if(!/^[0-9a-f-]{36}$/i.test(choice)||!state.data?.history?.purchases?.some(p=>p.invoiceId===choice))return;
  endpoint='coupon-credit-pix';body={action:'invoice-status',invoiceId:choice};
 }else if(key==='mobility'&&operation==='plan'){
  if(state.data?.status?.driverEligible===false||!['essential','popular','professional'].includes(choice)||!consent()||
     state.data?.status?.charge?.status==='active')return;
  endpoint='mobility-fee-pix';body={action:'plan',planKey:choice};
 }else if(key==='merchants'&&['purchase','check'].includes(operation)){
  const billing=state.data?.billing;
  if(!adminFinanceOwnedBillingValid(billing)||!billing.selectedMerchantId)return;
  const active=state.data?.status?.charge;
  endpoint='merchant-billing-pix';
  if(operation==='check')body={action:'status',merchantId:billing.selectedMerchantId,
   ...(active?.id?{chargeId:active.id}:{})};
  else{
   const plan=billing.plans.find(p=>p.planKey===choice);
   if(!plan||active&&!['expired','cancelled'].includes(active.status)||
     document.getElementById('admin-finance-real-merchant-consent')?.checked!==true||!consent())return;
   const request='merchant-'+billing.selectedMerchantId+'-'+choice;
   if(!state.requests[request])state.requests[request]=crypto.randomUUID();
   body={action:'charge',merchantId:billing.selectedMerchantId,planKey:choice};
  }
 }else if(key==='advertising'&&operation==='submit'){
  const field=id=>String(document.getElementById('admin-finance-real-ads-'+id)?.value||'').trim();
  const advertiser=field('advertiser'),title=field('title'),
   description=field('description'),destination=field('destination');
  if(advertiser.length<2||title.length<12||description.length<20||
     !/^https:\/\//i.test(destination))return toast('Preencha os dados verdadeiros da campanha e o link HTTPS.');
  if(!globalThis.confirm?.('Enviar esta campanha real para revisão, sem gerar cobrança?'))return;
  if(!state.requests.adsSubmit)state.requests.adsSubmit=crypto.randomUUID();
  endpoint='ads-independent';body={action:'submit',requestId:state.requests.adsSubmit,
   advertiser,title,description,destination,city:'São Gabriel',state:'RS',
   budgetCents:1990,durationDays:7};
 }else if(key==='advertising'&&operation==='reconcile'){
  const owned=state.data?.mine?.rows?.find(r=>r.id===choice);
  if(!owned)return toast('A campanha não pertence à consulta desta conta.');
  endpoint='ads-independent-checkout';body={action:'reconcile',campaignId:choice};
 }else return;
 state.busy=true;state.error=null;state.message=null;render();
 try{
  const merchantKey=key==='merchants'&&operation==='purchase'
   ?state.requests['merchant-'+body.merchantId+'-'+choice]:'';
  const result=await adminFinanceRealApi(endpoint,body,merchantKey);
  if(actor!==String(adminRuntime.session?.user?.id||'')||!adminFinanceRealAllowed(key))return;
  if(key==='coupons'){
   if(result?.ok!==true||!['purchase','check'].includes(operation))throw Error('Fatura real não confirmada.');
   if(['paid','refunded','cancelled','expired'].includes(result.status))adminFinanceRealClearPayment();
   else adminFinanceRealRememberPayment(key,result);
   state.message=result.status==='paid'
    ?'Pix pago e registrado no TAMÃO. Confira os benefícios e a situação do pagamento.'
    :result.status==='refunded'?'Estorno registrado no TAMÃO. A compra está encerrada; os cupons devolvidos não podem ser utilizados.'
    :'Fatura original consultada. Se pagou, verifique o status; não gere outro Pix.';
   if(operation==='purchase'||['paid','refunded','cancelled','expired','review_required'].includes(result.status)){
    try{
     const updated=await adminFinanceRealApi('coupon-credit-pix',{action:'my-vouchers'});
     if(updated?.source==='clube_coupon_paid_my_vouchers_v1'&&
        Array.isArray(updated.purchases)&&state.data&&
        actor===String(adminRuntime.session?.user?.id||'')){
      state.data.history=updated;
      const pending=updated.purchases.find(p=>['prepared','awaiting_payment'].includes(p.status));
      if(pending)adminFinanceRealCouponWatch(state,pending.invoiceId);
      else adminFinanceRealCouponStopWatch(state);
     }
    }catch{}
   }
  }else if(key==='merchants'){
   if(result?.ok!==true||operation==='purchase'&&!result.charge||
     operation==='check'&&(result.source!=='merchant_billing_pix_status_v1'||result.newChargesCreated!==0))
    throw Error('A fatura original da revenda não foi confirmada.');
   state.data.status=result;
   if(result.charge)adminFinanceRealRememberPayment(key,result);
   if(result.charge?.status==='completed'){
    const updated=await adminInvoke({action:'finance-owned-billing-read',merchantId:body.merchantId});
    if(!adminFinanceOwnedBillingValid(updated))throw Error('Pagamento recebido; o saldo da revenda ainda precisa ser consultado.');
    if(actor!==String(adminRuntime.session?.user?.id||''))return;
    state.data.billing=updated;adminFinanceRealClearPayment();
    if(result.entitlementApplied===true){
     adminFinanceRealMerchantStopWatch(state);
     state.message='Pagamento confirmado e créditos liberados na carteira. Consumo e reversão devem ser testados no ambiente isolado antes da operação comercial.';
     adminFinanceMerchantReceiptEvidence(state,result);
    }else{
     adminFinanceRealMerchantWatch(state,body.merchantId);
     state.message='Pagamento reconhecido; os créditos ainda estão em processamento. A consulta automática acompanhará esta mesma cobrança.';
    }
   }else{
    state.message='Fatura original disponível. A confirmação e o crédito são automáticos; não gere outro Pix.';
    if(['preparing','active'].includes(result.charge?.status))adminFinanceRealMerchantWatch(state,body.merchantId);
   }
  }else if(key==='mobility'){
   if(result?.ok!==true||!result.charge)throw Error('Fatura real do motorista não confirmada.');
   adminFinanceRealRememberPayment(key,result);
   state.message='Cobrança original criada ou recuperada. O plano só recebe créditos após confirmação real.';
  }else if(operation==='submit'){
   if(result?.source!=='ads_independent_submit_v1_884'||result.paymentCreated!==false)
    throw Error('Envio da campanha não confirmado.');
   const updated=await adminFinanceAdsReadOwned();
   if(actor!==String(adminRuntime.session?.user?.id||'')||!adminFinanceRealAllowed(key))return;
   state.data=updated;
   state.message='Anúncio enviado. Revise o conteúdo abaixo e autorize a cobrança quando estiver correto.';
  }else{
   if(result?.source!=='ads_independent_reconcile_v1_886')
    throw Error('O Mercado Pago não confirmou o resultado desta consulta.');
   state.message='Conciliação do checkout: '+String(result.status||'não confirmada')+
    '. Não equivale a crédito bancário.';
  }
 }catch(e){
  if(actor===String(adminRuntime.session?.user?.id||''))state.error=String(e?.message||e);
 }finally{
  if(actor===String(adminRuntime.session?.user?.id||'')){
   state.busy=false;render();
   adminFinanceRealFocusPayment(key);
  }
 }
}
function adminFinanceRealPanel(key){
 if(!['coupons','mobility','merchants','advertising'].includes(key))
  return '<div class="card flat"><h3>Operação financeira real</h3>'+
   '<p>Este fluxo depende de contraparte e titularidade legítimas. A consulta do laboratório só verifica o gateway; não cria uma venda, entrega ou comissão. Nenhuma cobrança artificial será lançada.</p></div>';
 const state=adminFinanceRealState(),known=state.loadedKey===key&&adminFinanceRealAllowed(key)?state.data:null;
 const money=n=>'R$ '+((Number(n)||0)/100).toFixed(2).replace('.',',');
 const busy=state.busy?' disabled':'';
 const action=(text,script)=>'<button type="button" class="secondary small"'+busy+
  ' onclick="'+script+'">'+text+'</button>';
 let html='<div class="card flat" id="admin-finance-real-operation">'+
  '<h3>Operação REAL do módulo</h3><p>Conta autenticada do próprio titular, cobrança oficial e conferência posterior. Não há pagamento automático ou criação fictícia de saldo.</p>'+
  action(state.busy?'Conferindo…':'Conferir operações existentes','adminFinanceRealRefresh()');
 if(state.error)html+='<p class="notice danger" role="alert">'+esc(state.error)+'</p>';
 if(state.message)html+='<p role="status">'+esc(state.message)+'</p>';
 const payment=state.payment;
 if(key!=='advertising'&&payment&&Date.now()<state.paymentUntil&&payment.kind===key)
  html+='<div class="notice" id="admin-finance-real-pix" role="region" aria-label="Pagamento original verificado">'+
   '<h4>'+(key==='advertising'?'Checkout REAL da campanha':'Pix REAL da fatura original')+' · '+money(payment.amountCents)+'</h4>'+ 
   '<p>Situação: '+esc(String(payment.status))+'. Confira o recebedor no aplicativo do banco.</p>'+
   (payment.pix?(globalThis.tamaoPixRecipientHtml?.({scope:'platform'})||'')+
    (globalThis.tamaoPixMarkup?.(payment.pix,{amountCents:payment.amountCents})||adminFinanceLabLiveQrBlock({brCode:payment.pix}))+
    '<label for="admin-finance-real-pix-code">Pix copia e cola</label>'+
    '<textarea class="input" id="admin-finance-real-pix-code" readonly rows="3" autocomplete="off">'+
     esc(payment.pix)+'</textarea>'+
    '<div class="order-actions">'+action('Copiar Pix copia e cola','adminFinanceRealCopyPix()')+'</div>':'')+
   (payment.url?'<p><a href="'+esc(payment.url)+'" target="_blank" rel="noopener noreferrer">Abrir pagamento original no Mercado Pago</a></p>':'')+
   ((!payment.pix&&!payment.url)?'<p>Não há QR ou link pagável confirmado. Consulte a fatura novamente.</p>':'')+
   '<small>Válido até '+esc(new Date(state.paymentUntil).toLocaleString('pt-BR'))+'. A confirmação é atualizada nesta tela.</small></div>';
 if(key==='coupons'&&known){
  const purchases=known.history?.purchases||[],packs=known.catalog?.packages||[];
  const pending=purchases.filter(p=>['prepared','awaiting_payment'].includes(p.status));
  const paid=purchases.filter(p=>p.status==='paid');
  const refunded=purchases.filter(p=>p.status==='refunded');
  html+='<p>Compras desta conta: '+purchases.length+' · Ofertas comerciais autorizadas: '+packs.length+'</p>';
  html+=refunded.slice(0,3).map(p=>'<div class="notice" role="status" aria-label="Compra de cupons estornada">'+
   '<strong>Estorno registrado no TAMÃO · '+money(p.amountCents)+'</strong>'+
   '<p>Compra encerrada. Os cupons desta compra foram cancelados. Não repita o pagamento para comprovar esta etapa.</p>'+
   (p.refundStatus==='refunded'?'<p>Protocolo de devolução concluído.</p>':'<p>Confira o protocolo de devolução no histórico financeiro.</p>')+
   action('Conferir compra original','adminFinanceRealAction(\'check\',\''+esc(p.invoiceId)+'\')')+'</div>').join('');
  if(paid.length)html+=paid.slice(0,3).map(p=>{
   const count=(known.history?.vouchers||[]).filter(v=>v.invoiceId===p.invoiceId&&v.status==='issued').length;
   // Never display one invoice's machine observations beside another paid Pix.
   const netStatus=state.autoStatus?.invoiceId===p.invoiceId?state.autoStatus:null;
   return '<div class="notice" role="status" aria-label="Pagamento Pix confirmado">'+
    '<strong>Pix PAGO e registrado no TAMÃO · '+money(p.amountCents)+'</strong>'+
    '<p>Pagamento registrado em '+esc(formatDateTime(p.paidAt||p.createdAt))+
    '. Não pague novamente.</p>'+
    (p.netReconciliationRecorded!==true?adminFinancePixTariffView(p.amountCents):'')+
    (p.fundingPending===true
      ?'<p><strong>Conciliação do líquido pendente.</strong> Os cupons não estão liberados para uso enquanto o extrato oficial do Mercado Pago não for conferido.</p>'+
       (netStatus?.enabled===true
        ?'<p><strong>Conferência automática ativa.</strong> O TAMÃO consulta o relatório oficial sem gerar outro Pix. '+
          (netStatus.status==='requires_review'
            ?'O Mercado Pago não concluiu o relatório ou há uma divergência que exige revisão.':
             netStatus.reason==='MP_REPORT_PROCESSING'
              ?'O Mercado Pago está gerando o relatório. Não gere outro Pix nem outra cobrança.':
              'Nenhuma ação manual necessária enquanto o relatório estiver pendente.')+'</p>'
        :'<p>A conferência automática ainda não está ativa. A comprovação oficial permanece necessária.</p>')+
       '<details><summary>Detalhes e recuperação manual, somente se necessário</summary>'+
       '<button type="button" class="secondary small" onclick="adminSetFinanceWorkspace(&quot;policy&quot;)">Conferir valor líquido no Financeiro</button></details>'
      :p.sponsorFundedSpendable===true&&p.netReconciliationRecorded===false
       ?'<p><strong>Patrocínio conferido: benefício financeiramente elegível.</strong> Cupons emitidos visíveis: '+count+'. O uso exige pedido válido, revenda apta e demais regras do checkout.</p>'+
        '<p><strong>Conciliação do líquido do Mercado Pago ainda pendente.</strong> O relatório contábil do Mercado Pago continua independente dos benefícios financiados. Não gere outro Pix.</p>'+
        (netStatus?.enabled===true
          ?'<p><strong>Conferência automática ativa</strong> para esta fatura. '+
            (netStatus.status==='requires_review'?'Há divergência a revisar.':
             netStatus.reason==='MP_REPORT_PROCESSING'?'O Mercado Pago está gerando o relatório.':
             'O extrato líquido ainda não foi confirmado.')+'</p>'
          :'')
       :'<p>Financiamento do benefício confirmado. Cupons emitidos visíveis: '+count+'. O relatório contábil do Mercado Pago continua independente dos benefícios financiados.</p>')+
    '</div>';
  }).join('');
  if(pending.length)html+='<p class="notice">Fatura original aguardando confirmação. Consulta automática a cada 50 segundos nesta tela.</p>'+
   pending.slice(0,3).map(p=>action('Verificar pagamento agora ('+money(p.amountCents)+')',
    'adminFinanceRealAction(\'check\',\''+esc(p.invoiceId)+'\')')).join('');
  else if(!paid.length&&!refunded.length&&packs.length)html+='<p><a href="https://tamao.com.br/#terms" target="_blank" rel="noopener noreferrer">Ler os termos completos do Clube TAMÃO</a></p>'+
   '<label class="check-row"><input type="checkbox" id="admin-finance-real-coupon-terms"> Li e aceito os termos, a validade e as regras de reembolso do pacote; sei que pode não haver revenda ativa.</label>'+
   packs.filter(p=>p.termsVersion==='clube_coupon_terms_v1_813').map(p=>
    '<p><strong>'+esc(p.title)+' · '+money(p.priceCents)+'</strong></p>'+
    action('Gerar checkout real deste pacote','adminFinanceRealAction(\'purchase\',\''+esc(p.packageKey)+'\')')).join('');
  else if(!paid.length&&!refunded.length)html+='<p class="notice">Venda de cupons bloqueada pelos controles comerciais existentes. Regularize a Política comercial; o Admin não ignora esse bloqueio.</p>';
 }else if(key==='merchants'&&known){
  const billing=known.billing,charge=known.status?.charge;
  if(!billing?.accounts?.length)html+='<p class="notice">Esta conta não possui uma revenda vinculada como titular ou gerente. A homologação usará uma conta legítima; não é necessário ativar suas vendas.</p>';
  else{
   const account=billing.accounts.find(m=>m.id===billing.selectedMerchantId);
   html+='<p><strong>Conta financeira: '+esc(account?.name||'Revenda')+'</strong></p>'+
    '<p>Saldo de créditos: '+money(billing.account?.credit_balance_cents)+
    ' · Reservado: '+money(billing.account?.credit_reserved_cents)+'</p>';
   if(billing.accounts.length>1)html+='<label>Conta da revenda<select class="input" onchange="adminFinanceOwnMerchantChoose(this.value)"'+busy+'>'+
    billing.accounts.map(m=>'<option value="'+esc(m.id)+'"'+(m.id===billing.selectedMerchantId?' selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></label>';
   if(charge?.status==='completed'&&known.status.entitlementApplied===true)
    html+='<p class="notice" role="status"><strong>Pagamento do pacote confirmado e créditos liberados.</strong> O saldo acima foi consultado após o lançamento na carteira. Próxima etapa: usar os créditos em uma operação legítima.</p>'+
     action('Preparar homologação de publicidade','adminFinanceHomologationChoose(\'advertising\')');
   else if(charge?.status==='completed')html+='<p class="notice" role="status"><strong>Pagamento reconhecido; créditos em processamento.</strong> A consulta automática acompanha o lançamento na carteira. Use o pagamento existente.</p>'+
    action('Consultar liberação dos créditos','adminFinanceRealAction(\'check\')');
   else if(charge&&!['expired','cancelled'].includes(charge.status))
    html+='<p class="notice" role="status">Existe uma cobrança original em verificação. A consulta automática acompanha o mesmo Pix, sem emitir outro.</p>'+
     action('Consultar Pix original','adminFinanceRealAction(\'check\')');
   else if(billing.plans.length){
    if(charge)html+='<p class="tiny muted">A cobrança anterior está '+esc(charge.status==='expired'?'expirada':'cancelada')+'.</p>';
    html+='<label>Pacote de créditos<select id="admin-finance-real-merchant-plan" class="input"'+busy+'>'+
     billing.plans.map(p=>'<option value="'+esc(p.planKey)+'">'+esc(p.title)+' · '+money(p.priceCents)+' por '+money(p.creditCents)+' em créditos</option>').join('')+'</select></label>'+
     '<label class="check-row"><input type="checkbox" id="admin-finance-real-merchant-consent"'+busy+'> Autorizo comprar o pacote selecionado para esta conta. O pagamento é real e gera créditos após confirmação.</label>'+
     action('Gerar Pix do pacote escolhido','adminFinanceRealAction(\'purchase\',document.getElementById(\'admin-finance-real-merchant-plan\').value)')+
     '<p class="tiny muted">A compra de créditos não ativa as vendas da revenda.</p>';
   }else html+='<p class="notice">O catálogo não possui um pacote disponível para compra.</p>';
  }
 }else if(key==='mobility'&&known){
  const c=known.status?.charge;
  html+='<p>Última cobrança desta conta: '+(c?
   esc(String(c.status))+' · '+money(c.amountCents):'nenhuma')+'</p>';
  if(known.status?.driverEligible===false)html+='<p class="notice">Esta conta ainda não possui perfil de motorista publicado. Cadastre o motorista legítimo antes da recarga; nenhum Pix será gerado nesta etapa.</p>';
  else if(c?.status!=='active')html+='<p>Somente um motorista legítimo pode contratar para sua própria conta.</p>'+
   (Array.isArray(known.status?.plans)?known.status.plans:
     [{planKey:'essential',priceCents:990},{planKey:'popular',priceCents:2490},{planKey:'professional',priceCents:4990}])
    .filter(p=>['essential','popular','professional'].includes(p.planKey)&&Number.isSafeInteger(p.priceCents)&&p.priceCents>=100)
    .map(p=>action('Criar recarga real '+money(p.priceCents),'adminFinanceRealAction(\'plan\',\''+p.planKey+'\')')).join(' ');
  else html+='<p>Existe um Pix ativo. Não gere outra recarga antes de conferir o pagamento.</p>';
 }else if(key==='advertising'&&known){
  const mine=known.mine,rows=mine?.rows||[];
  html+='<p>Campanhas desta conta: '+rows.length+
   '. Uma campanha deve ser submetida e aprovada antes do pagamento.</p>';
  const original=rows.filter(r=>r.status==='approved'&&
    r.fixedFeeStatus==='checkout_ready');
  const reserved=rows.filter(r=>r.status==='approved'&&r.fixedFeeStatus==='reserved');
  const confirmed=rows.filter(r=>r.fixedFeeStatus==='payment_approved');
  if(confirmed.length)html+=confirmed.map(r=>{
   const starts=Date.parse(String(r.runStartedAt||'')),ends=Date.parse(String(r.runEndsAt||''));
   const period=Number.isFinite(starts)&&Number.isFinite(ends)&&ends>starts;
   let progress='Confira o período e a situação da campanha.',label='Acompanhar campanha',pane='campaigns';
   if(r.status==='ended'||Number.isFinite(ends)&&ends<=Date.now())
    progress='Período de publicação encerrado.';
   else if(r.status==='approved'){
    progress='Aguardando início da publicação.';
    label=known.deliveryEnabled?'Iniciar publicação':'Habilitar exibição';
    pane=known.deliveryEnabled?'campaigns':'finance';
   }else if(r.status==='paused')progress='Publicação pausada. O prazo original é preservado.';
   else if(r.status==='active'&&period&&starts<=Date.now()){
    if(known.deliveryEnabled)progress='Anúncio ativo. Ativo até '+new Date(ends).toLocaleString('pt-BR')+'.';
    else{progress='Exibição pausada. O prazo original é preservado.';label='Habilitar exibição';pane='finance';}
   }
   return '<article class="notice" aria-label="Publicidade paga">'+
    '<h4>Pagamento de publicidade confirmado</h4><p><strong>'+esc(r.title||'Campanha')+'</strong><br>'+
    money(r.budgetCents)+' por '+esc(r.durationDays)+' dias</p><p role="status">'+esc(progress)+'</p>'+
    action(label,'adminFinanceHomologationOpenAds(\''+pane+'\')')+'</article>';
  }).join('');
  if(original.length&&typeof globalThis.tamaoPixWatch==='function'){
   const actor=state.actor;
   globalThis.tamaoPixWatch('admin-ads:'+actor,()=>adminFinanceRealAllowed('advertising')&&
    adminFinanceRealState()===state&&state.actor===String(adminRuntime.session?.user?.id||'')&&
    state.data?.mine?.rows?.some(r=>r.fixedFeeStatus==='checkout_ready'),async()=>{
     if(state.busy)return;
     const fresh=await adminFinanceAdsReadOwned();
     if(!adminFinanceRealAllowed('advertising')||adminFinanceRealState()!==state)return;
     state.data=fresh;state.loadedKey='advertising';render();
   });
  }
  if(original.length)html+='<div id="admin-finance-real-pix" role="region" aria-label="Pagamento original da campanha">'+
    original.map(r=>{
     const code=String(r.fixedFeePixCode||''),payable=r.fixedFeePixPayable===true&&
      code.length>30&&Date.parse(String(r.fixedFeePixExpiresAt||''))>Date.now()+60000;
     return '<article class="notice"><h4>Pix da publicidade</h4>'+
      '<p><strong>'+esc(r.title||'Campanha')+'</strong><br>'+money(r.budgetCents)+' por '+esc(r.durationDays)+' dias</p>'+
      (payable?(globalThis.tamaoPixRecipientHtml?.({scope:'platform'})||'')+
       (globalThis.tamaoPixMarkup?.(code,{amountCents:r.budgetCents})||adminFinanceLabLiveQrBlock({brCode:code}))+
       '<label>Pix copia e cola<textarea class="input" readonly rows="3">'+esc(code)+'</textarea></label>'+
       action('Copiar código Pix','adminFinanceAdsCopyPix(\''+esc(r.id)+'\')')+
       '<p>Válido até '+esc(new Date(r.fixedFeePixExpiresAt).toLocaleString('pt-BR'))+'. A confirmação aparece automaticamente aqui.</p>':
       action('Preparar Pix desta cobrança','adminFinanceRealAction(\'purchase\',\''+esc(r.id)+'\')'))+
      '</article>';
    }).join('')+'</div>';
  if(reserved.length)html+='<p role="status"><strong>Checkout em recuperação:</strong> o pedido anterior já foi reservado, mas ainda não possui link. Retome a mesma cobrança; o servidor reutiliza o identificador original.</p>';
  const payable=rows.filter(r=>['submitted','approved'].includes(r.status)&&
    r.budgetCents===1990&&r.durationDays===7&&(!r.fixedFeeStatus||r.fixedFeeStatus==='reserved'));
  if(!original.length&&!confirmed.length&&payable.length)html+=payable.map(r=>{
   const detail=known.reviewRows?.find(d=>d.id===r.id&&d.version===r.version);
   if(!detail)return '<p class="notice">Consulte novamente o anúncio para conferir seu conteúdo antes da cobrança.</p>';
   return '<article class="card flat"><h4>'+esc(detail.title)+'</h4>'+
    '<p>'+esc(detail.advertiser)+' · '+esc(detail.description)+'</p>'+
    '<p>Destino: '+esc(detail.destination)+'</p>'+
    '<p><strong>R$ 19,90 por 7 dias</strong> · '+(r.status==='submitted'?'Anúncio enviado, aguardando sua revisão.':'Anúncio aprovado.')+'</p>'+
    '<label class="check-row"><input type="checkbox" id="admin-finance-real-ads-consent-'+esc(r.id)+'"'+busy+'> '+
    'Revisei este anúncio e autorizo sua aprovação e uma cobrança real de R$ 19,90 por 7 dias, exclusivamente para esta campanha.</label>'+
    action(r.fixedFeeStatus==='reserved'?'Retomar cobrança existente':'Aprovar e gerar cobrança de R$ 19,90',
      'adminFinanceRealAction(\'purchase\',\''+esc(r.id)+'\')')+'</article>';
  }).join('');
  if(!rows.some(r=>['approved','submitted'].includes(r.status)))html+=
   (rows.length?'':action('Preencher com anúncio do TAMÃO','adminFinanceAdsDraftTamao()'))+
   '<details'+(state.adsDraft?' open':'')+'><summary>'+
   (rows.length?'Criar outra campanha':'Revisar e enviar minha campanha para aprovação')+'</summary>'+
   (rows.length?action('Preencher com anúncio do TAMÃO','adminFinanceAdsDraftTamao()'):'')+
   '<label>Anunciante<input id="admin-finance-real-ads-advertiser" class="input" maxlength="120" value="'+esc(state.adsDraft?.advertiser||'')+'" oninput="adminFinanceAdsDraftField(\'advertiser\',this.value)"></label>'+
   '<label>Título<input id="admin-finance-real-ads-title" class="input" maxlength="80" value="'+esc(state.adsDraft?.title||'')+'" oninput="adminFinanceAdsDraftField(\'title\',this.value)"></label>'+
   '<label>Descrição<input id="admin-finance-real-ads-description" class="input" maxlength="240" value="'+esc(state.adsDraft?.description||'')+'" oninput="adminFinanceAdsDraftField(\'description\',this.value)"></label>'+
   '<label>Destino HTTPS<input id="admin-finance-real-ads-destination" class="input" type="url" value="'+esc(state.adsDraft?.destination??'https://tamao.com.br/')+'" oninput="adminFinanceAdsDraftField(\'destination\',this.value)"></label>'+
   '<p>Modalidade comercial: São Gabriel/RS · R$ 19,90 por 7 dias, cobrado somente ao autorizar o checkout após aprovação. A opção institucional gratuita continua separada.</p>'+
   action('Enviar para aprovação','adminFinanceRealAction(\'submit\')')+'</details>';
 }
 return html+'</div>';
}
function adminFinanceHomologationView(d){
 if(adminCurrentRole()!=='superadmin')
  return '<div class="notice">Homologação disponível somente ao superadmin.</div>';
 const actor=String(adminRuntime?.session?.user?.id||'');
 const evidenceState=adminFinanceHomologationEvidenceState();
 const registry=adminFinanceHomologationCatalog();
 const chosen=registry.find(m=>m.key===evidenceState.selected)||registry[0];
 const remote=evidenceState.data?.modules?.find(m=>m.key===chosen.key);
 const realState=adminFinanceRealState();
 const couponPaid=chosen.key==='coupons'&&realState.loadedKey==='coupons'&&
  (realState.data?.history?.purchases||[]).some(p=>['paid','refunded'].includes(p.status));
 const lab=adminRuntime.financeLab||{};
 const readiness=lab.liveReadiness||null;
 const accountReady=readiness?.providerReady===true&&readiness.accountBound===true;
 const webhookReady=readiness?.remoteWebhookVerified===true;
 const latestProbe=adminLatestBillingWebhookProbe(d,'mercadopago');
 const pendingProbe=latestProbe?.status==='pending'&&
  Number.isFinite(Date.parse(String(latestProbe.expires_at||'')))&&
  Date.parse(String(latestProbe.expires_at))>Date.now();
 const ads=typeof adminIndependentAdsState==='object'&&adminIndependentAdsState.loadedFor===actor
  ?adminIndependentAdsState:null;
 const adsEligible=ads?.rows?.filter(c=>c.status==='approved'&&c.budgetCents===1990&&
  c.durationDays===7&&!c.fixedFeeStatus)||[];
 const labOpen=adminRuntime.financeHomologationLabOpen===true;
 const all=evidenceState.data?.modules||[];
 const needsReview=all.filter(m=>m.diagnosis?.state==='needs_review').length;
 const withRecords=all.filter(m=>m.diagnosis?.state==='provider_or_ledger_evidence').length;
 const diagnoses={
  pending_real_payment:'Ainda sem ciclo financeiro real comprovado',
  provider_or_ledger_evidence:'Registros existentes — precisam de conciliação',
  needs_review:'Divergência entre registros — exige revisão'
 };
 const selectedOptions=registry.map(m=>'<option value="'+m.key+'"'+
  (chosen.key===m.key?' selected':'')+'>'+esc(m.name)+'</option>').join('');
 const counts=remote?.counts?Object.entries(chosen.labels).map(([key,label])=>
  '<div class="order-line"><strong>'+esc(label)+':</strong> '+
  Number(remote.counts[key]||0)+'</div>').join(''):'';
 const note=remote?.diagnosis||null;
 const latestEvent={
  none:'Sem webhook auditado',pending:'Pendente no PSP',
  psp_processed:'Processado no PSP — não é liquidação bancária',
  reversal:'Reversão observada',unverified:'Evidência inconsistente',
  unavailable:'Indisponível'
 }[note?.latestLabWebhook]||'Não comprovado';
 const blockedMessage=readiness?
  !accountReady?'Conta do Mercado Pago não validada. Verifique a conexão.':
  !webhookReady?'Webhook sem prova assinada recente. Renove a prova antes de emitir Pix real.':
  'Conta e assinatura verificados. A emissão real ainda exige sua confirmação explícita.':
  'Confira a conta e a assinatura; nenhum pagamento será criado nesta etapa.';
 const providerDetails=typeof adminIndependentAdsProviderPreflight==='object'&&
  adminIndependentAdsProviderPreflight?.actor===actor?adminIndependentAdsProviderPreflight.data:null;
 const configDetails=providerDetails?[
  ['Token de produção',providerDetails.tokenConfigured===true],
  ['Conta recebedora',providerDetails.sellerVerified===true],
  ['Checkout Pro',providerDetails.checkoutConfigured===true],
  ['Webhook de pagamentos Ads',providerDetails.webhookConfigured===true],
  ['Assinatura Ads',providerDetails.signedWebhookConfigured===true]
 ].map(([label,ok])=>'<div class="order-line">'+esc(label)+': '+
  (ok?'Registrado':'Pendente')+'</div>').join(''):'';
 return '<section class="section admin-finance-homologation" aria-label="Homologação financeira">'+
  '<div class="section-head"><div><span class="section-kicker">FINANCEIRO</span>'+
  '<h2>Testes financeiros</h2><p>Escolha o módulo e confira o resultado. Nenhuma revenda de teste é necessária.</p>'+
  '</div><span class="status-pill">SUPERADMIN</span></div>'+
  '<div class="card flat" id="admin-finance-module-homologation">'+
  '<h3>1. Escolha o módulo</h3>'+
  (all.length?'<p class="tiny muted" role="status"><strong>7 módulos conferidos</strong>. As etapas concluídas aparecem na cobrança correspondente.</p>':
    '<p class="tiny muted" role="status">Você pode conferir as evidências quando precisar.</p>')+
  '<div class="field-row"><div class="input-wrap">'+
  '<label for="admin-finance-homologation-module">Módulo que deseja testar</label>'+
  '<select id="admin-finance-homologation-module" class="input" onchange="adminFinanceHomologationChoose(this.value)">'+
  selectedOptions+'</select></div>'+
  '</div>'+
  '<p><strong>'+esc(chosen.name)+'</strong> — '+esc(chosen.detail)+'</p>'+
  (note?'<p class="notice" role="status"><strong>Situação:</strong> '+
    esc(note.progressLabel||diagnoses[note.state]||'Indisponível')+'. <strong>Ciclo completo:</strong> pendente.</p>':
    '<p class="muted">Conferência necessária para exibir os registros deste módulo.</p>')+
  (note?.receiptProgress?adminFinanceReceiptProgressView(note.receiptProgress,chosen.key,note.nextAction):'')+
  (chosen.key==='coupons'&&!note?.receiptProgress&&Number.isSafeInteger(note?.recordedNetReceipts)&&note.recordedNetReceipts>0
   ?'<p class="notice" role="status"><strong>Líquido registrado em '+note.recordedNetReceipts+' fatura(s) de cupons.</strong> Reutilize os cupons já pagos para validar uso e devolução; não repita a compra para testar o recebimento.</p>':'')+
  (evidenceState.error?'<div class="notice danger" role="alert">'+esc(evidenceState.error)+'</div>':'')+
  '<details class="admin-finance-homologation-details"><summary>Evidências e requisitos deste módulo</summary>'+
  '<div class="order-actions"><button type="button" class="secondary small" onclick="adminFinanceHomologationRefresh()" '+
  (evidenceState.loading?'disabled':'')+'>'+
  (evidenceState.loading?'Conferindo…':'Conferir evidências dos 7 módulos')+'</button></div>'+
  '<div class="admin-finance-homologation-detail-body">'+counts+
  (note?'<div class="order-line">Sinais financeiros: '+note.providerOrLedgerEvidence+
    ' • Pix de laboratório associados: '+note.labPixCount+
    ' • Último webhook: '+esc(latestEvent)+'</div>'+
    '<p><strong>Próxima verificação:</strong> '+esc(note.nextAction)+'</p>':'')+
  '<p>'+esc(chosen.guide)+'</p>'+
  '<small>O laboratório não emite créditos, não prova recebimento bancário nem homologa automaticamente o módulo.</small>'+
  '</div></details></div>'+
  adminFinanceRealPanel(chosen.key)+
  '<details class="admin-finance-homologation-details admin-finance-connection"'+
   (couponPaid||chosen.key==='advertising'?'':' open')+'><summary>Conexão e webhook (configuração técnica)</summary>'+
  '<div class="card flat"><h3>Conexão e recebimento</h3>'+
  '<div class="order-line"><strong>Conta:</strong> '+
    (readiness?(accountReady?'Verificada':'Não verificada'):'Aguardando consulta')+
    ' • <strong>Webhook assinado:</strong> '+
    (readiness?(webhookReady?'Prova recente':'Prova pendente'):'Aguardando consulta')+'</div>'+
  '<p role="status">'+esc(blockedMessage)+'</p>'+
  ((!readiness||!accountReady||!webhookReady)?
    '<div class="order-actions"><button type="button" class="secondary small" '+
    'onclick="adminFinanceLabLiveReadinessFromUi()" '+
    (lab.liveReadinessLoading?'disabled':'')+'>'+
    (lab.liveReadinessLoading?'Conferindo…':'Verificar conexão e webhook')+
    '</button></div>':'')+
  (readiness&&!webhookReady?
    '<div class="notice"><strong>Renovar prova do webhook (sem cobrança)</strong>'+
    '<p>O TAMÃO só libera o Pix real após receber uma notificação assinada recente do Mercado Pago.</p>'+
    '<button type="button" class="secondary small" onclick="adminGenerateBillingWebhookProbe()" '+
      (adminRuntime.actionPending?'disabled':'')+'>Gerar ID de prova do webhook</button>'+
    (pendingProbe?
     '<p>No Mercado Pago, abra <strong>Webhooks → Simular</strong>, escolha <strong>Order</strong> no endpoint do TAMÃO e cole este Data ID:</p>'+
     '<div class="admin-webhook-probe-code"><code>'+esc(String(latestProbe.resource_id||''))+'</code>'+
     '<button type="button" class="ghost small" onclick="adminCopyText(\''+
       esc(String(latestProbe.resource_id||''))+'\',\'Data ID\')">Copiar ID</button></div>'+
     '<small>A prova expira em '+esc(formatDateTime(latestProbe.expires_at))+
     '. Depois de simular, clique em “Verificar conta e webhook de produção”.</small>':
     '<p class="tiny muted">Gere o ID acima e envie a simulação assinada no painel oficial do Mercado Pago. A simples criação do ID não valida o webhook.</p>')+
    '</div>':'')+
  (lab.liveError?'<div class="notice danger" role="alert">'+esc(lab.liveError)+'</div>':'')+
  '<details class="admin-finance-homologation-details"><summary>Detalhes técnicos e configuração de Ads</summary>'+
  '<div class="admin-finance-homologation-detail-body">'+
  (readiness?.providerCheckFailed?'<p>Não foi possível verificar agora a API do Mercado Pago.</p>':'')+
  (configDetails||'<p>Para verificar o checkout de publicidade, selecione Publicidade acima.</p>')+
  '<div class="order-actions"><button type="button" class="ghost small" onclick="adminIndependentAdsCheckProvider()">Verificar configuração de Ads</button></div>'+
  '</div></details></div>'+
  '</details>'+
  '<div class="card flat"><h3>Laboratório do gateway (opcional)</h3>'+
  '<p>Este Pix testa apenas a comunicação com o Mercado Pago. Para comprovar compra real de cupom, recarga ou publicidade, use a operação original acima.</p>'+
  '<button type="button" class="secondary small" onclick="adminFinanceHomologationToggleLab()" '+
    'aria-expanded="'+labOpen+'" aria-controls="admin-homologation-lab">'+
    (labOpen?'Recolher teste':'Abrir teste Pix do módulo escolhido')+'</button>'+
  '<div id="admin-homologation-lab">'+
    (labOpen?adminFinanceRenderPart('Laboratório Pix',()=>adminFinanceLabView(d)):
    '<p class="muted tiny">Nenhuma cobrança é gerada ao abrir o laboratório.</p>')+
  '</div></div>'+
  (chosen.key==='advertising'?'<details class="admin-finance-homologation-details"><summary>Controles administrativos de publicidade</summary><div class="card flat"><h3>Publicidade comercial</h3>'+
    '<p>Campanhas aptas ao teste de R$ 19,90 por 7 dias: <strong>'+adsEligible.length+'</strong>. '+
    'Institucional gratuita não exige cobrança.</p>'+
    (typeof adminIndependentAdsHomologationControlsForFinance==='function'?
      adminIndependentAdsHomologationControlsForFinance():'')+
    '<button class="ghost small" type="button" onclick="adminFinanceHomologationOpenAds(\'campaigns\')">Revisar campanhas</button>'+
    '</div></details>':'')+
  '<details class="admin-finance-homologation-details"><summary>Critérios para liberar vendas</summary>'+
  '<p>O Pix de laboratório comprova apenas o teste do gateway. Cada módulo deve validar sua própria cobrança, webhook, crédito, estorno e conciliação antes da ativação. Nenhuma liberação é automática.</p>'+
  '</details></section>';
}
function adminFinanceHomologationToggleLab(){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||adminRuntime.section!=='finance'||
   adminFinanceWorkspaceCurrent()!=='homologation')return false;
 adminRuntime.financeHomologationLabOpen=adminRuntime.financeHomologationLabOpen!==true;
 if(!adminRuntime.financeHomologationLabOpen)adminFinanceLabLiveCancelAutoCheck();
 render();
 if(adminRuntime.financeHomologationLabOpen){
  const lab=adminRuntime.financeLab;
  const pendingWebhook=lab.liveStatus?.providerProcessed===true&&
    lab.liveStatus.webhookProcessed!==true&&lab.liveStatus.reversalObserved!==true;
  const orderToWatch=lab.live?.orderId||(pendingWebhook?lab.liveStatus.orderId:null);
  if(orderToWatch)adminFinanceLabLiveWatchOrder(orderToWatch,
    lab,String(adminRuntime.session?.user?.id||''));
  adminFinanceLabReadinessFromUi().catch(()=>{});
  adminFinanceLabLiveReadinessFromUi().catch(()=>{});
 }
 return true;
}
function adminFinanceHomologationOpenAds(pane){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||!adminRoleCanSection('ads')||
   !['finance','campaigns'].includes(pane))return false;
 adminAdsWorkspaceTab='campaigns';adminIndependentAdsPane=pane;
 adminSetSection('ads');
 if(typeof adminIndependentAdsRefresh==='function')
  adminIndependentAdsRefresh().catch(()=>{});
 return true;
}
function adminOpenFinanceHomologation(){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||!adminRoleCanSection('finance'))return false;
 adminRuntime.financeWorkspace='homologation';
 adminSetSection('finance');
 return true;
}

// V1.930: continue the existing coupon receipt; never generate Pix on navigation.
function adminFinanceOpenCouponReview(){
 if(!adminReady()||adminCurrentRole()!=='superadmin'||!adminRoleCanSection('finance'))return false;
 adminFinanceHomologationEvidenceState().selected='coupons';
 if(adminRuntime.section==='finance')adminSetFinanceWorkspace('homologation');
 else{
  adminRuntime.financeWorkspace='homologation';
  adminSetSection('finance');
  adminFinanceRealRefresh().catch(()=>{});
 }
 return true;
}
function adminFinanceWorkspaceCurrent(){
  const selected=String(adminRuntime.financeWorkspace||'summary');
  return ADMIN_FINANCE_WORKSPACES.some(item=>item.id===selected)
    &&(!['lab','homologation','operator'].includes(selected)||adminCurrentRole()==='superadmin')?selected:'summary';
}
function adminFinanceWorkspaceNav(){
 if(!adminRoleCanSection('finance'))return '';
 const selected=adminFinanceWorkspaceCurrent();
 const superadmin=adminCurrentRole()==='superadmin';
 const visible=ADMIN_FINANCE_WORKSPACES.filter(item=>
  !['lab','homologation','operator'].includes(item.id)||superadmin);
 const primary=['summary','billing','reconciliation','expenses','homologation']
  .map(id=>visible.find(item=>item.id===id)).filter(Boolean);
 const advanced=['policy','operator','lab']
  .map(id=>visible.find(item=>item.id===id)).filter(Boolean);
 const actor=String(adminRuntime.session?.user?.id||'');
 const real=adminRuntime.financeReal;
 // A paid Pix and its independently backed vouchers are different facts
 // from the PSP net report. Only account-bound authenticated readback may
 // change this shortcut; an unknown response cannot claim any payment.
 const ownPurchases=superadmin&&real?.actor===actor&&real.loadedKey==='coupons'&&
  Array.isArray(real.data?.history?.purchases)?real.data.history.purchases:[];
 const unsettled=ownPurchases.some(p=>p?.status==='paid'&&p.fundingPending===true);
 const covered=!unsettled&&ownPurchases.some(p=>p?.status==='paid'&&
  p.fundingPending===false);
 const button=item=>`<button type='button'
   id='admin-finance-switch-${item.id}'
   class='admin-finance-area ${selected===item.id?'active':''}'
   aria-pressed='${selected===item.id}'
   onclick="adminSetFinanceWorkspace('${item.id}')">
   <strong>${esc(item.label)}</strong><small>${esc(item.detail)}</small>
  </button>`;
 return `<section class='admin-finance-workspace-nav' aria-label='Navegação interna do Financeiro'>
   <div class='section-head'><div><span class='section-kicker'>CENTRAL FINANCEIRA</span>
    <h2>Gestão financeira</h2>
    <p>Área atual: <strong>${esc(visible.find(item=>item.id===selected)?.label||'Início')}</strong>. Consultas não emitem novo Pix.</p></div></div>
   ${superadmin?`<div class='admin-finance-shortcut'>
     <div><strong>${unsettled?'Pix já pago: conferir valor líquido':
       covered?'Pix já pago: cupons financiados':'Consultar pagamento de cupons'}</strong>
     <p>${unsettled?'O Pix está registrado; a cobertura dos cupons ainda requer conferência. Não pague novamente.':
       covered?'O Pix está registrado e os benefícios têm cobertura confirmada. A conciliação líquida do Mercado Pago é independente; não pague novamente.':
       'Consulte a fatura e os cupons da sua conta, sem emitir outra cobrança.'}</p></div>
     <button type='button' class='secondary' onclick='adminFinanceOpenCouponReview()'>${unsettled?'Continuar conferência':covered?'Ver recibo e benefícios':'Abrir cupons pagos'}</button>
    </div>`:''}
   <nav class='admin-finance-areas admin-finance-primary admin-finance-focus-primary' aria-label='Tarefas principais do Financeiro'>
    ${primary.map(button).join('')}
   </nav>
   ${advanced.length?`<details class='admin-finance-secondary' ${advanced.some(x=>x.id===selected)?'open':''}>
    <summary>Configurações e ferramentas avançadas</summary>
    <nav class='admin-finance-areas' aria-label='Outras áreas do Financeiro'>
     ${advanced.map(button).join('')}
    </nav>
   </details>`:''}
  </section>`;
}
function adminSetFinanceWorkspace(workspace){
  if(!adminRoleCanSection('finance'))return;
  const key=String(workspace||'');
  if(!ADMIN_FINANCE_WORKSPACES.some(item=>item.id===key)
    ||(['lab','homologation','operator'].includes(key)&&adminCurrentRole()!=='superadmin'))return;
  adminRuntime.financeWorkspace=key;
  if(key!=='summary')adminRuntime.studioPremiumSummary=null;
  adminFinanceLabLiveCancelAutoCheck();
  render();
  if(key==='expenses'&&adminExpenseAllowed()&&!adminExpenseState().data&&!adminExpenseState().pending)void adminExpenseLoad(0);
  if(key==='operator'&&adminCurrentRole()==='superadmin'){
    void adminOperatorFinanceLoadOnDemand();
  }
  if(key==='policy'&&adminCurrentRole()==='superadmin'){
    adminCouponCommercialRefresh().catch(()=>{});
  }
  if(key==='homologation'&&typeof adminFinanceHomologationRefresh==='function'){
    adminFinanceHomologationRefresh().catch(()=>{});
    if(adminCurrentRole()==='superadmin')adminFinanceRealRefresh().catch(()=>{});
  }
  if(key!=='homologation'&&adminRuntime.financeReal?.couponWatch)
    adminFinanceRealCouponStopWatch(adminRuntime.financeReal);
  if(key==='lab'){
    adminFinanceLabReadinessFromUi().catch(()=>{});
    // Existing receipts are read-only and do not depend on a new Pix.
    adminFinanceLabLiveReadinessFromUi().catch(()=>{});
  }
  if(adminFinanceLabLiveVisible()&&adminRuntime.financeLab.live?.orderId)
    adminFinanceLabLiveWatchOrder(adminRuntime.financeLab.live.orderId,
      adminRuntime.financeLab,String(adminRuntime.session?.user?.id||''));
  requestAnimationFrame(()=>{
    document.getElementById('admin-finance-switch-'+key)?.focus({preventScroll:true});
    document.getElementById('admin-finance-workspace-panel')?.scrollIntoView({
      behavior:'instant',block:'start'
    });
  });
}

function adminGrowthMoneyInputCents(value){
  const text=String(value??'').trim();
  if(!/^(?:0|[1-9][0-9]{0,6})(?:[.,][0-9]{1,2})?$/.test(text))return null;
  const parts=text.replace(',','.').split('.');
  const cents=Number(parts[0])*100+Number((parts[1]||'').padEnd(2,'0'));
  return Number.isSafeInteger(cents)&&cents>=0&&cents<=100000000?cents:null;
}
async function adminGrowthBenefitPreviewFromUi(){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
    adminRuntime.status!=='ready')return;
  const x=adminRuntime.growthBenefitPreview;
  if(x.pending)return;
  const fields=['receivedFeeCents','existingRewardsCents','variableCostCents',
    'minimumContributionCents','priorCreditsCents'];
  const inputs=Object.fromEntries(fields.map(k=>[
    k,String(document.getElementById('admin-growth-'+k)?.value??'')
  ]));
  x.inputs=inputs;
  const values=fields.map(k=>adminGrowthMoneyInputCents(inputs[k]));
  if(values.some(v=>v===null)){
    x.error='Use valores positivos em reais, com até duas casas decimais.';
    x.data=null;render();return;
  }
  x.pending=true;x.error=null;x.data=null;render();
  try{
    const payload=Object.fromEntries(fields.map((key,i)=>[key,values[i]]));
    const result=await adminInvoke({action:'growth-benefit-preview',...payload});
    if(result?.source!=='merchant_referral_finance_preview_v1_228'||
       result?.readOnly!==true||result?.rewardEnabled!==false||
       result?.grantableCents!==0||result?.noPayout!==true||
       result?.noMerchantSaleProceeds!==true||
       result?.isScenarioNotRealPayment!==true||
       !Number.isSafeInteger(result?.illustrativeBenefitCents)||
       result.illustrativeBenefitCents<0||
       result.illustrativeBenefitCents>values[0]){
      throw new Error('A simulação não teve sua integridade comprovada.');
    }
    x.data=result;
  }catch(error){
    x.error=String(error?.message||'Não foi possível simular.');
  }finally{x.pending=false;render();}
}

/* V1.239 — Clube TAMÃO: illustrative, server-verified economics only.
 * Never issue a coupon, create a payable order or promise a discount. */
async function adminClubeCouponPreviewFromUi(){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const x=adminRuntime.clubePreview;
  if(x.pending)return;
  const identity=String(adminRuntime.session?.user?.id||'');
  const keys=['orderValueCents','paymentCostCents','variableCostCents',
    'cashbackCostCents','referralCostCents','minimumContributionCents'];
  const bpKeys=['feeBps','merchantSponsorBps','brandSponsorBps'];
  const names=['packageKey',...keys,...bpKeys];
  const inputs=Object.fromEntries(names.map(key=>[
    key,String(document.getElementById('admin-clube-'+key)?.value??'')
  ]));
  x.inputs=inputs;
  const money=Object.fromEntries(keys.map(key=>[key,adminGrowthMoneyInputCents(inputs[key])]));
  const bps=Object.fromEntries(bpKeys.map(key=>[
    key,/^(?:0|[1-9][0-9]{0,4})$/.test(inputs[key])?Number(inputs[key]):null
  ]));
  if(!['gas_3x5','water_5x2'].includes(inputs.packageKey)||
    Object.values(money).some(v=>v===null)||
    Object.values(bps).some(v=>v===null)||
    bps.feeBps>1500||bps.merchantSponsorBps>10000||
    bps.brandSponsorBps>10000||
    bps.merchantSponsorBps+bps.brandSponsorBps>10000){
    x.error='Revise os valores. As parcelas de financiamento não podem superar 100% do desconto.';
    x.data=null;render();return;
  }
  x.pending=true;x.data=null;x.error=null;render();
  try{
    const result=await adminInvoke({action:'clube-coupon-preview',
      packageKey:inputs.packageKey,...money,...bps});
    if(result?.source!=='clube_coupon_finance_preview_v1_239'||
      result?.readOnly!==true||result?.salesEnabled!==false||
      result?.redemptionEnabled!==false||result?.noCharge!==true||
      result?.noCouponIssued!==true||result?.noMerchantSaleProceeds!==true||
      result?.sponsorVerified!==false||result?.scenariosAreNotForecasts!==true||
      result?.isScenarioNotRealPayment!==true||
      result?.packageKey!==inputs.packageKey||
      !Number.isSafeInteger(result?.totalTamaoSubsidyCents)||
      !Number.isSafeInteger(result?.scenarioZeroIncrementalAfterMinCents)||
      !Number.isSafeInteger(result?.scenarioAllIncrementalAfterMinCents)){
      throw new Error('A simulação não teve sua integridade comprovada.');
    }
    if(identity===String(adminRuntime.session?.user?.id||''))x.data=result;
  }catch(e){
    if(identity===String(adminRuntime.session?.user?.id||'')){
      x.error=String(e?.message||'Não foi possível simular.');
    }
  }finally{x.pending=false;render();}
}
/* Clube TAMÃO — consulta do estado financeiro, sem cobrança nem ativação.
 * Totalizadores limitados ou migração ausente nunca equivalem a aprovação. */
// Conservative check of a NOT-FOR-SALE draft. It uses editable fee
// hypotheses, never the account's actual PSP rate or a promise of earnings.
// Reserve every coupon's face value even if redemptions occur months apart.
function adminClubeDraftEconomicsPreview(){
  const input=id=>String(document.getElementById('admin-coupon-draft-'+id)?.value??'').trim();
  const price=adminGrowthMoneyInputCents(input('price'));
  const face=adminGrowthMoneyInputCents(input('face'));
  const countText=input('count');
  const count=/^[1-9][0-9]?$/.test(countText)?Number(countText):null;
  const feeText=input('feeBps');
  const feeBps=/^(?:0|[1-9][0-9]{0,4})$/.test(feeText)?Number(feeText):null;
  const fixed=adminGrowthMoneyInputCents(input('extraFee'));
  const perRedemption=adminGrowthMoneyInputCents(input('redCost'));
  const marginReserve=adminGrowthMoneyInputCents(input('minMargin'));
  const valid=Number.isSafeInteger(price)&&price>=100&&
    Number.isSafeInteger(face)&&face>=100&&
    Number.isSafeInteger(count)&&count>=1&&count<=15&&
    Number.isSafeInteger(feeBps)&&feeBps>=0&&feeBps<=1500&&
    Number.isSafeInteger(fixed)&&Number.isSafeInteger(perRedemption)&&
    Number.isSafeInteger(marginReserve);
  let result={valid:false,marginCents:null,totalFaceCents:null,
    pspCostCents:null,redemptionCostCents:null,conservative:true,
    saleEnabled:false,realPspFeeVerified:false};
  if(valid){
    const totalFace=face*count;
    const pspCost=Math.ceil(price*feeBps/10000)+fixed;
    const operations=perRedemption*count;
    const margin=price-totalFace-pspCost-operations-marginReserve;
    result={valid:true,marginCents:margin,totalFaceCents:totalFace,
      pspCostCents:pspCost,redemptionCostCents:operations,
      conservative:true,saleEnabled:false,realPspFeeVerified:false};
  }
  const node=document.getElementById('admin-coupon-draft-risk');
  if(node){
    if(!result.valid)node.textContent='Preencha o preço, os cupons e os custos para ver o risco antes de salvar o rascunho.';
    else{
      const brl=cents=>'R$ '+(Math.abs(cents)/100).toFixed(2).replace('.',',');
      node.textContent=(result.marginCents<0?'DÉFICIT ESTIMADO: ':'Folga estimada: ')+
        brl(result.marginCents)+'. Reserva integral de cupons: '+brl(result.totalFaceCents)+
        '; custos Pix estimados: '+brl(result.pspCostCents)+
        '; custos por resgate: '+brl(result.redemptionCostCents)+
        '. A taxa efetiva da conta não foi consultada. Não autoriza vendas.';
    }
  }
  return result;
}
async function adminClubeDraftCreate(){
  if(adminCurrentRole()!=='superadmin'||adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  if(st.draftPending)return;
  const userId=String(adminRuntime.session?.user?.id||'');
  const val=id=>String(document.getElementById('admin-coupon-draft-'+id)?.value||'').trim();
  const packageKey=val('key'),title=val('title');
  const salePriceCents=adminGrowthMoneyInputCents(val('price'));
  const couponFaceCents=adminGrowthMoneyInputCents(val('face'));
  const count=val('count'),days=val('days');
  const couponsPerPack=/^[1-9][0-9]?$/.test(count)?Number(count):NaN;
  const validDays=/^[1-9][0-9]{0,2}$/.test(days)?Number(days):NaN;
  if(!/^[a-z][a-z0-9_]{2,39}$/.test(packageKey)||
     title.length<6||title.length>120||
     !Number.isSafeInteger(salePriceCents)||salePriceCents<100||
     !Number.isSafeInteger(couponFaceCents)||couponFaceCents<100||
     !Number.isSafeInteger(couponsPerPack)||couponsPerPack>15||
     !Number.isSafeInteger(validDays)||validDays>365||
     salePriceCents<couponFaceCents*couponsPerPack){
    st.draftError='Revise o identificador, os valores e a cobertura total dos cupons.';
    st.draftResult=null;render();return;
  }
  const input={packageKey,title,salePriceCents,couponFaceCents,couponsPerPack,validDays};
  const stress=adminClubeDraftEconomicsPreview();
  const stressNotice=stress.valid?(stress.marginCents<0
    ?' A simulação aponta DÉFICIT se todos os cupons forem usados.'
    :' A simulação tem folga hipotética, sem confirmar tarifas, custos ou dinheiro líquido.')
    :' As tarifas e os custos não foram conferidos.';
  if(!globalThis.confirm('Criar pacote interno NÃO VENDÁVEL para análise financeira? Isso não habilita Pix, descontos ou repasses.'+stressNotice))return;
  Object.assign(st,{draftPending:true,draftError:null,draftResult:null});
  render();
  try{
    const reply=await adminInvoke({action:'clube-coupon-package-draft-create',...input});
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(reply?.source!=='clube_coupon_paid_package_draft_v1'||
       reply?.ok!==true||reply?.packageKey!==packageKey||
       reply?.saleEnabled!==false||reply?.fundingVerified!==false||
       reply?.costCoverageVerified!==false||reply?.moneyMoved!==false||
       reply?.checkoutEnabled!==false||
       !/^[0-9a-f-]{36}$/i.test(String(reply?.auditId||'')))
       throw new Error('Criação do rascunho não foi confirmada pelo financeiro.');
    st.draftResult=reply;
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId)
      st.draftError=String(error?.message||'Não foi possível preparar o pacote.');
  }finally{
    st.draftPending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId){
      render();
      if(st.draftResult)adminClubeFinanceRefresh();
    }
  }
}

async function adminClubeFinanceRefresh(){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
    adminRuntime.status!=='ready')return;
  const userId=String(adminRuntime.session?.user?.id||'');
  if(!userId)return;
  const state=adminRuntime.clubeFinance;
  if(state.pending)return;
  Object.assign(state,{pending:true,error:null,data:null,loadedFor:userId,checkedAt:null,
    refundInspectResult:null,refundInspectError:null,refundInspectFor:null,
    refundProviderFor:null,refundProviderResult:null,refundProviderError:null,
    refundHistoryFor:null,refundHistoryResult:null,refundHistoryError:null});
  render();
  try{
    const result=await adminInvoke({action:'clube-coupon-finance-status'});
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(result?.source!=='clube_coupon_finance_status_v1'||
      result.readOnly!==true||result.paymentsChecked!==false||
      typeof result.schemaInstalled!=='boolean'||
      !['unavailable','partial','bounded_under_limits'].includes(result.coverage)){
      throw new Error('A consulta financeira não retornou dados verificáveis.');
    }
    state.data=result;
    state.checkedAt=new Date().toISOString();
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId){
      state.error=String(error?.message||error||'Não foi possível consultar cupons.');
    }
  }finally{
    state.pending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId)render();
  }
}
async function adminClubeRefundClaim(invoiceId,requestId){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const inspected=st.refundInspectFor===userId?st.refundInspectResult:null;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!userId||!uuid.test(invoiceId)||!uuid.test(requestId)||
     st.loadedFor!==userId||st.refundClaimPending||
     st.refundInspectPending||!inspected||
     inspected.invoiceId!==invoiceId||inspected.requestId!==requestId||
     inspected.requestStatus!=='requested'||inspected.readOnly!==true||
     inspected.refundClosureAuthorized!==false)return;
  if(!globalThis.confirm('Assumir a análise deste protocolo? Isso registra o responsável, mas NÃO devolve Pix, encerra reembolso ou quita revenda.'))return;
  const sameAttempt=st.refundClaimFor===userId&&
     st.refundClaimInvoiceId===invoiceId&&
     st.refundClaimRequestId===requestId;
  const attemptId=sameAttempt&&uuid.test(String(st.refundClaimAttemptId||''))
    ?st.refundClaimAttemptId:globalThis.crypto?.randomUUID?.();
  if(!uuid.test(String(attemptId||'')))return;
  Object.assign(st,{refundClaimPending:true,refundClaimFor:userId,
    refundClaimInvoiceId:invoiceId,refundClaimRequestId:requestId,
    refundClaimAttemptId:attemptId,refundClaimError:null,refundClaimReceipt:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-refund-review-start',
      invoiceId,requestId,attemptId});
    if(String(adminRuntime.session?.user?.id||'')!==userId||
       st.refundClaimRequestId!==requestId)return;
    if(r?.ok!==true||r?.source!=='clube_coupon_review_start_v1_865'||
       r.invoiceId!==invoiceId||r.requestId!==requestId||
       r.auditId!==attemptId||r.status!=='in_review'||
       !Number.isFinite(Date.parse(String(r.reviewStartedAt||'')))||
       typeof r.replayed!=='boolean'||r.readbackVerified!==true||
       r.moneyMoved!==false||r.refundConfirmed!==false||
       r.caseClosed!==false)
      throw Error('A revisão não foi confirmada pelo histórico financeiro.');
    st.refundClaimReceipt=r;
    st.refundInspectResult=null;
    await adminClubeFinanceRefresh();
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       Array.isArray(st.data?.refundWorkQueue)&&
       st.data.refundWorkQueue.some(x=>x.invoiceId===invoiceId&&x.requestId===requestId))
      await adminClubeRefundInspect(invoiceId,requestId);
  }catch(e){
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundClaimRequestId===requestId)
      st.refundClaimError=String(e?.message||'Não foi possível assumir a análise.');
  }finally{
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundClaimRequestId===requestId){st.refundClaimPending=false;render();}
  }
}
async function adminClubeRefundTriage(decision){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const inspected=st.refundInspectFor===userId?st.refundInspectResult:null;
  const allowed=['provider_refund_proof_pending',
    'merchant_history_review','financial_anomaly_escalation'];
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!userId||!inspected||!allowed.includes(decision)||
     inspected.requestStatus!=='in_review'||inspected.reviewClaimed!==true||
     inspected.reviewerCanTriage!==true||inspected.triageDecision!==null||
     inspected.refundClosureAuthorized!==false||
     inspected.providerRefundVerified!==false||
     st.loadedFor!==userId||st.refundTriagePending||st.refundInspectPending||
     !Array.isArray(st.data?.refundWorkQueue)||
     !st.data.refundWorkQueue.some(x=>x.invoiceId===inspected.invoiceId&&
       x.requestId===inspected.requestId&&x.status==='in_review')||
     !uuid.test(inspected.invoiceId)||!uuid.test(inspected.requestId)||
     (inspected.historicalOrderCount>0&&decision==='provider_refund_proof_pending')||
     (inspected.historicalOrderCount===0&&decision==='merchant_history_review'))return;
  if(!globalThis.confirm('Registrar esta classificação financeira? Não comprova estorno, quita revenda ou encerra o protocolo.'))return;
  const invoiceId=inspected.invoiceId,requestId=inspected.requestId;
  const sameAttempt=st.refundTriageFor===userId&&
    st.refundTriageInvoiceId===invoiceId&&
    st.refundTriageRequestId===requestId&&st.refundTriageDecision===decision;
  const attemptId=sameAttempt&&uuid.test(String(st.refundTriageAttemptId||''))
    ?st.refundTriageAttemptId:globalThis.crypto?.randomUUID?.();
  if(!uuid.test(String(attemptId||'')))return;
  Object.assign(st,{refundTriageFor:userId,refundTriageInvoiceId:invoiceId,
    refundTriageRequestId:requestId,refundTriageDecision:decision,
    refundTriageAttemptId:attemptId,refundTriagePending:true,
    refundTriageError:null,refundTriageReceipt:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-refund-triage-record',
      invoiceId,requestId,attemptId,decision});
    if(String(adminRuntime.session?.user?.id||'')!==userId||
       st.refundTriageRequestId!==requestId||
       st.refundTriageDecision!==decision)return;
    if(r?.ok!==true||r?.source!=='clube_coupon_refund_triage_v1_866'||
       r.invoiceId!==invoiceId||r.requestId!==requestId||
       r.auditId!==attemptId||r.decision!==decision||
       !Number.isSafeInteger(r.historicalOrderCount)||
       r.historicalOrderCount!==inspected.historicalOrderCount||
       !Number.isFinite(Date.parse(String(r.recordedAt||'')))||
       typeof r.replayed!=='boolean'||r.readbackVerified!==true||
       r.moneyMoved!==false||r.providerRefundVerified!==false||r.caseClosed!==false)
      throw Error('A triagem não foi confirmada pelo histórico financeiro.');
    st.refundTriageReceipt=r;
    await adminClubeRefundInspect(invoiceId,requestId);
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundInspectResult?.triageDecision!==decision)
      throw Error('A classificação ainda não apareceu na consulta. Recarregue o protocolo.');
  }catch(e){
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundTriageRequestId===requestId)
      st.refundTriageError=String(e?.message||'Não foi possível registrar a triagem.');
  }finally{
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundTriageRequestId===requestId){st.refundTriagePending=false;render();}
  }
}
async function adminClubeRefundProviderInspect(invoiceId,requestId){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance,userId=String(adminRuntime.session?.user?.id||'');
  const inspected=st.refundInspectFor===userId?st.refundInspectResult:null;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!userId||!uuid.test(invoiceId)||!uuid.test(requestId)||
     st.loadedFor!==userId||st.refundProviderPending||st.refundInspectPending||
     !inspected||inspected.invoiceId!==invoiceId||
     inspected.requestId!==requestId||inspected.paymentReferencePresent!==true||
     !['requested','in_review'].includes(inspected.requestStatus)||
     !Array.isArray(st.data?.refundWorkQueue)||
     !st.data.refundWorkQueue.some(x=>x.invoiceId===invoiceId&&x.requestId===requestId))return;
  Object.assign(st,{refundProviderFor:userId,refundProviderInvoiceId:invoiceId,
    refundProviderRequestId:requestId,refundProviderPending:true,
    refundProviderResult:null,refundProviderError:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-refund-provider-inspect',
      invoiceId,requestId});
    if(String(adminRuntime.session?.user?.id||'')!==userId||
       st.refundProviderRequestId!==requestId||
       st.refundProviderInvoiceId!==invoiceId)return;
    if(r?.ok!==true||r?.source!=='clube_coupon_refund_provider_get_v1_867'||
       r.invoiceId!==invoiceId||r.requestId!==requestId||
       !['requested','in_review'].includes(r.caseStatus)||
       !['paid','review_required'].includes(r.invoiceStatus)||
       r.readOnly!==true||r.providerQuerySucceeded!==true||
       r.providerOrderBound!==true||typeof r.providerRefundVerified!=='boolean'||
       !['PROVIDER_REFUND_NOT_VERIFIED','PROVIDER_REFUND_HISTORY_INCOMPLETE',
        'PROVIDER_REFUND_TRANSACTION_UNVERIFIED','PROVIDER_FULL_REFUND_NOT_CONFIRMED',
        'PROVIDER_FULL_REFUND_CONFIRMED'].includes(r.providerRefundReason)||
       !Number.isSafeInteger(r.refundTransactionCount)||
       r.refundTransactionCount<0||r.refundTransactionCount>15||
       !Number.isSafeInteger(r.historicalOrderCount)||
       r.historicalOrderCount!==inspected.historicalOrderCount||
       r.merchantHistoryRequiresReview!==(r.historicalOrderCount>0)||
       r.merchantSettlementVerified!==false||
       r.refundClosureAuthorized!==false||r.caseClosed!==false||
       r.moneyMoved!==false||r.providerMutationPerformed!==false||
       !Number.isFinite(Date.parse(String(r.checkedAt||'')))||
       (r.providerRefundVerified===true&&
        (r.providerRefundReason!=='PROVIDER_FULL_REFUND_CONFIRMED'||
         r.refundAmountCents!==inspected.salePriceCents||
         r.refundTransactionCount<1))||
       (r.providerRefundVerified===false&&
        (r.refundAmountCents!==null||
         r.providerRefundReason==='PROVIDER_FULL_REFUND_CONFIRMED')))
      throw Error('O Mercado Pago não retornou comprovação financeira consistente.');
    st.refundProviderResult=r;
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundProviderInvoiceId===invoiceId&&st.refundProviderRequestId===requestId)
      st.refundProviderError=String(error?.message||'Não foi possível verificar o estorno.');
  }finally{
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundProviderInvoiceId===invoiceId&&st.refundProviderRequestId===requestId){
      st.refundProviderPending=false;render();
    }
  }
}
async function adminClubeRefundMerchantHistoryInspect(invoiceId,requestId){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const inspected=st.refundInspectFor===userId?st.refundInspectResult:null;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!userId||!uuid.test(invoiceId)||!uuid.test(requestId)||
     st.loadedFor!==userId||st.refundHistoryPending||st.refundInspectPending||
     !inspected||inspected.invoiceId!==invoiceId||inspected.requestId!==requestId||
     !['requested','in_review'].includes(inspected.requestStatus)||
     !Number.isSafeInteger(inspected.historicalOrderCount)||
     inspected.historicalOrderCount<1||
     !Array.isArray(st.data?.refundWorkQueue)||
     !st.data.refundWorkQueue.some(x=>x.invoiceId===invoiceId&&x.requestId===requestId))
    return;
  Object.assign(st,{refundHistoryFor:userId,refundHistoryInvoiceId:invoiceId,
    refundHistoryRequestId:requestId,refundHistoryPending:true,
    refundHistoryResult:null,refundHistoryError:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-refund-merchant-history-inspect',
      invoiceId,requestId});
    if(String(adminRuntime.session?.user?.id||'')!==userId||
       st.refundHistoryRequestId!==requestId||st.refundHistoryInvoiceId!==invoiceId)return;
    const rows=r?.entries;
    const sum=Array.isArray(rows)?rows.reduce((v,x)=>v+x.discountCents,0):NaN;
    const distinctVoucherFaces=new Map();
    if(Array.isArray(rows))for(const row of rows){
      if(!distinctVoucherFaces.has(row.voucherId))
        distinctVoucherFaces.set(row.voucherId,row.discountCents);
    }
    const uniqueFaceSum=[...distinctVoucherFaces.values()].reduce((a,b)=>a+b,0);
    if(r?.ok!==true||r?.source!=='clube_coupon_merchant_history_v1_868'||
       r.invoiceId!==invoiceId||r.requestId!==requestId||
       r.caseStatus!==inspected.requestStatus||
       r.invoiceStatus!==inspected.invoiceStatus||
       r.readOnly!==true||r.historyCoverage!=='bounded_complete'||
       !['platform_reimbursed','partner_funded'].includes(r.fundingModel)||
       !Number.isSafeInteger(r.applicationCount)||
       r.applicationCount!==inspected.historicalOrderCount||
       r.applicationCount>25||r.applicationCount<1||
       !Number.isSafeInteger(r.partnerUseCount)||
       !Number.isSafeInteger(r.returnCount)||
       r.partnerUseCount<0||r.partnerUseCount>r.applicationCount||
       r.returnCount<0||r.returnCount>r.partnerUseCount||
       !Number.isSafeInteger(r.historicalDiscountCents)||
       r.historicalDiscountCents<=0||r.historicalDiscountCents!==sum||
       !Number.isSafeInteger(r.uniqueVoucherCount)||
       r.uniqueVoucherCount<1||r.uniqueVoucherCount>r.applicationCount||
       r.uniqueVoucherCount!==distinctVoucherFaces.size||
       !Number.isSafeInteger(r.uniqueVoucherFaceCents)||
       r.uniqueVoucherFaceCents<=0||r.uniqueVoucherFaceCents!==uniqueFaceSum||
       !Number.isSafeInteger(r.historicalReusedDiscountCents)||
       r.historicalReusedDiscountCents<0||
       r.historicalReusedDiscountCents!==r.historicalDiscountCents-r.uniqueVoucherFaceCents||
       r.walletReturnNeutralized!==true||
       !Number.isSafeInteger(r.walletReturnPairCount)||
       r.walletReturnPairCount!==r.returnCount||
       r.walletReturnNetCents!==0||
       r.cashbackReleaseCoverage!=='bounded_complete'||
       !Number.isSafeInteger(r.cashbackReleaseCount)||
       r.cashbackReleaseCount!==r.returnCount||
       r.unmatchedCashbackReleaseCount!==0||
       r.quarantineHoldCoverage!=='bounded_complete'||
       !Number.isSafeInteger(r.quarantineHoldCount)||
       r.quarantineHoldCount!==r.returnCount||
       r.unmatchedQuarantineHoldCount!==0||
       !Number.isSafeInteger(r.otherCashbackReserveCount)||
       r.otherCashbackReserveCount<0||r.otherCashbackReserveCount>100||
       r.couponSeedCoverage!=='bounded_complete'||
       !Number.isSafeInteger(r.couponSeedCount)||
       r.couponSeedCount!==(r.fundingModel==='partner_funded'?r.applicationCount:0)||
       r.unmatchedCouponSeedCount!==0||
       r.canonicalSeedCoverage!=='bounded_complete'||
       !Number.isSafeInteger(r.canonicalSeedCount)||
       r.canonicalSeedCount!==r.couponSeedCount||
       r.unmatchedCanonicalSeedCount!==0||
       r.invoicePaymentProvenance!=='bounded_complete'||
       !Number.isSafeInteger(r.verifiedPaymentSeedCount)||
       r.verifiedPaymentSeedCount!==(r.fundingModel==='partner_funded'
         ?r.applicationCount:0)||
       !Array.isArray(rows)||rows.length!==r.applicationCount||
       rows.some(x=>!uuid.test(String(x.orderId||''))||
         !uuid.test(String(x.voucherId||''))||
         distinctVoucherFaces.get(x.voucherId)!==x.discountCents||
         !uuid.test(String(x.merchantId||''))||
         !Number.isSafeInteger(x.discountCents)||x.discountCents<=0||
         !Number.isSafeInteger(x.originalOrderCents)||x.originalOrderCents<0||
         typeof x.orderStatus!=='string'||x.orderStatus.length>64||
         !(x.financialState===null||typeof x.financialState==='string')||
         typeof x.partnerUseRecorded!=='boolean'||
         typeof x.returnRecorded!=='boolean'||
         typeof x.walletReturnNeutralized!=='boolean'||
         x.walletReturnNeutralized!==x.returnRecorded||
         (x.returnRecorded&&!x.partnerUseRecorded)||
         (x.returnRecorded&&!['reissued','manual_review'].includes(x.returnDisposition))||
         (!x.returnRecorded&&x.returnDisposition!==null)||
         (x.partnerUseRecorded&&
           (!Number.isSafeInteger(x.contractFeeBps)||x.contractFeeBps<1||x.contractFeeBps>1000))||
         (!x.partnerUseRecorded&&x.contractFeeBps!==null))||
       (r.fundingModel==='partner_funded'&&r.partnerUseCount!==r.applicationCount)||
       (r.fundingModel==='platform_reimbursed'&&r.partnerUseCount!==0)||
       r.nominalDiscountNotPayableDebt!==true||
       r.merchantPayoutVerified!==false||r.bankCreditVerified!==false||
       r.refundClosureAuthorized!==false||r.caseClosed!==false||
       r.moneyMoved!==false||!Number.isFinite(Date.parse(String(r.checkedAt||''))))
      throw Error('O histórico não foi confirmado de forma consistente.');
    st.refundHistoryResult=r;
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundHistoryInvoiceId===invoiceId&&st.refundHistoryRequestId===requestId)
      st.refundHistoryError=String(error?.message||'Não foi possível reconciliar os descontos.');
  }finally{
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       st.refundHistoryInvoiceId===invoiceId&&st.refundHistoryRequestId===requestId){
      st.refundHistoryPending=false;render();
    }
  }
}
async function adminClubeRefundInspect(invoiceId,requestId){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const s=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!userId||!uuid.test(invoiceId)||!uuid.test(requestId)||
     s.loadedFor!==userId||!Array.isArray(s.data?.refundWorkQueue)||
     !s.data.refundWorkQueue.some(x=>x.invoiceId===invoiceId&&x.requestId===requestId)||
     s.refundInspectPending)return;
  Object.assign(s,{refundInspectFor:userId,refundInspectInvoiceId:invoiceId,
    refundInspectRequestId:requestId,refundInspectPending:true,
    refundInspectResult:null,refundInspectError:null,
    refundProviderFor:null,refundProviderResult:null,refundProviderError:null,
    refundHistoryFor:null,refundHistoryResult:null,refundHistoryError:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-refund-review-inspect',
      invoiceId,requestId});
    if(String(adminRuntime.session?.user?.id||'')!==userId||
       s.refundInspectRequestId!==requestId)return;
    const states=['issued','reserved','redeemed','void','review_required'];
    if(r?.ok!==true||r?.source!=='clube_coupon_refund_case_inspection_v1'||
       r.readOnly!==true||r.moneyMoved!==false||
       r.writeAuthorized!==false||r.refundClosureAuthorized!==false||
       r.providerRefundVerified!==false||
       typeof r.reviewClaimed!=='boolean'||typeof r.reviewerCanTriage!=='boolean'||
       (r.reviewerCanTriage===true&&r.reviewClaimed!==true)||
       (r.reviewClaimed===true&&!Number.isFinite(Date.parse(String(r.reviewAssignedAt??''))))||
       (r.reviewClaimed===false&&r.reviewAssignedAt!==null)||
       (r.triageDecision!==null&&
        (!['provider_refund_proof_pending','merchant_history_review',
         'financial_anomaly_escalation'].includes(r.triageDecision)||
         r.reviewClaimed!==true||
         !uuid.test(String(r.triageAuditId||''))||
         !Number.isFinite(Date.parse(String(r.triageAt||'')))))||
       (r.triageDecision===null&&(r.triageAt!==null||r.triageAuditId!==null))||
       r.invoiceId!==invoiceId||r.requestId!==requestId||
       !['requested','in_review'].includes(r.requestStatus)||
       !['paid','review_required','refunded','cancelled','expired','prepared','awaiting_payment'].includes(r.invoiceStatus)||
       !Number.isSafeInteger(r.salePriceCents)||r.salePriceCents<0||
       !Number.isSafeInteger(r.voucherCount)||r.voucherCount<0||
       !Number.isSafeInteger(r.historicalOrderCount)||r.historicalOrderCount<0||
       !['partial','bounded_complete'].includes(r.historyCoverage)||
       !states.every(k=>Number.isSafeInteger(r.voucherStatuses?.[k])&&r.voucherStatuses[k]>=0)||
       states.reduce((sum,k)=>sum+r.voucherStatuses[k],0)!==r.voucherCount||
       !Array.isArray(r.orderReconciliations)||r.orderReconciliations.length>25||
       !r.orderReconciliations.every(x=>uuid.test(String(x.orderId||''))&&
         /^[A-Z][A-Z0-9_]{2,79}$/.test(String(x.status||'')))||
       !Array.isArray(r.closureBlockers)||
       !r.closureBlockers.includes('PROVIDER_REFUND_PROOF_REQUIRED')||
       (r.historicalOrderCount>0&&
        !r.closureBlockers.includes('HISTORICAL_DISCOUNTS_REQUIRE_REVIEW'))||
       (r.historyCoverage==='partial'&&
        !r.closureBlockers.includes('INCOMPLETE_ORDER_HISTORY')))
      throw Error('O detalhamento não apresentou garantias financeiras suficientes.');
    s.refundInspectResult=r;
  }catch(e){
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       s.refundInspectRequestId===requestId)
      s.refundInspectError=String(e?.message||'Falha ao consultar o protocolo.');
  }finally{
    if(String(adminRuntime.session?.user?.id||'')===userId&&
       s.refundInspectRequestId===requestId){
      s.refundInspectPending=false;render();
    }
  }
}
async function adminClubeReleaseReportsRefresh(){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const userId=String(adminRuntime.session?.user?.id||'');
  if(!userId)return;
  const state=adminRuntime.clubeFinance;
  if(state.reportsPending)return;
  Object.assign(state,{reports:null,reportsPending:true,
    reportsError:null,reportsFor:userId,reportsAt:null,
    releaseEvidence:null,releaseEvidenceError:null,releaseEvidenceFor:null});
  render();
  try{
    const reply=await adminInvoke({action:'clube-coupon-mp-release-reports'});
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(reply?.source!=='mercadopago_release_reports_list_v1'||
       reply.readOnly!==true||reply.moneyVerified!==false||
       typeof reply.available!=='boolean'||
       !['unavailable','partial','list_only'].includes(reply.coverage)||
       !Array.isArray(reply.reports)||reply.reports.length>50)
      throw Error('Resposta de extratos não verificada.');
    state.reports=reply;
    state.reportsAt=new Date().toISOString();
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId){
      state.reportsError=String(error?.message||error||'Extratos indisponíveis.');
    }
  }finally{
    state.reportsPending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId)render();
  }
}
// Finance-only PSP credit inspection. It never closes a merchant reimbursement.
function adminClubePayoutInputChanged(field,value){
  if(!['payoutOrderId','payoutBatchId','payoutTransactionId'].includes(field))return;
  const s=adminRuntime.clubeFinance,v=String(value??'').trim();
  const userId=String(adminRuntime.session?.user?.id||'');
  if(!userId)return;
  if(s.payoutInputFor!==userId){
    for(const key of ['payoutOrderId','payoutBatchId','payoutTransactionId'])s[key]='';
    s.payoutInputFor=userId;
    s.payoutEvidence=null;s.payoutError=null;s.payoutFor=null;
  }
  if(s[field]!==v){s.payoutEvidence=null;s.payoutError=null;s.payoutFor=null;}
  s[field]=v;
}
async function adminClubePayoutInspect(){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.status!=='ready')return;
  const s=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  if(!userId||s.payoutPending)return;
  if(s.payoutInputFor!==userId){
    Object.assign(s,{payoutFor:userId,payoutEvidence:null,payoutError:'Informe identificadores desta sessão.'});
    render();return;
  }
  const orderId=String(s.payoutOrderId||'').trim();
  const payoutId=String(s.payoutBatchId||'').trim();
  const transactionId=String(s.payoutTransactionId||'').trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)||
     !/^POP[A-Za-z0-9]{12,60}$/.test(payoutId)||
     !/^TOP[A-Za-z0-9]{12,60}$/.test(transactionId)){
    Object.assign(s,{payoutFor:userId,payoutEvidence:null,payoutError:'Informe UUID do pedido e IDs POP/TOP válidos.'});
    render();return;
  }
  Object.assign(s,{payoutPending:true,payoutFor:userId,payoutEvidence:null,payoutError:null});
  render();
  try{
    const r=await adminInvoke({action:'clube-coupon-mp-payout-inspect',orderId,payoutId,transactionId});
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(r?.source!=='coupon_merchant_payout_inspection_v1'||
       r.readOnly!==true||r.moneyMoved!==false||
       typeof r.available!=='boolean'||
       typeof r.providerTransactionAccredited!=='boolean'||
       r.merchantBeneficiaryVerified!==false||
       r.merchantExternalSettlementVerified!==false||
       r.eligibleForFinancialWrite!==false||
       (r.recipientReadiness!=null&&(
         r.recipientReadiness.payoutRecipientVerified!==false||
         r.recipientReadiness.independentBankCreditVerified!==false||
         r.recipientReadiness.eligibleForFinancialWrite!==false||
         !Array.isArray(r.recipientReadiness.blockingReasons)))||
       (r.providerTransactionAccredited===true&&
        r.reason!=='COUPON_PAYOUT_BENEFICIARY_IDENTITY_REQUIRED'))
       throw Error('Conferência do provedor sem garantias financeiras.');
    s.payoutEvidence=r;
  }catch(e){
    if(String(adminRuntime.session?.user?.id||'')===userId)
      s.payoutError=String(e?.message||'Não foi possível consultar o repasse.');
  }finally{
    s.payoutPending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId)render();
  }
}
// Finance-only on-demand inspection: neither UI nor Edge applies net funding.
function adminClubeReleaseInvoiceChanged(value){
  const state=adminRuntime.clubeFinance;
  const next=String(value??"").trim();
  if(state.releaseInvoiceId!==next){
    state.releaseEvidence=null;
    state.releaseEvidenceError=null;
    state.releaseRegistration=null;
  }
  state.releaseInvoiceId=next;
}
async function adminClubeReleaseInspect(index){
  if(!['superadmin','finance'].includes(adminCurrentRole())||
    adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const invoiceId=String(st.releaseInvoiceId??"").trim();
  const report=st.reportsFor===userId?st.reports?.reports?.[index]:null;
  if(!userId||st.releaseEvidencePending)return;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(invoiceId)||
    !report||report.status!=='processed'||report.currency!=='BRL'||
    report.test!==false||!report.fileName){
    st.releaseEvidenceError='Informe uma fatura válida e escolha um CSV processado em BRL.';
    st.releaseEvidence=null;st.releaseEvidenceFor=userId;render();return;
  }
  Object.assign(st,{releaseEvidence:null,releaseEvidenceError:null,
    releaseRegistration:null,
    releaseEvidencePending:true,releaseEvidenceFor:userId});
  render();
  try{
    const result=await adminInvoke({
      action:'clube-coupon-mp-release-inspect',
      invoiceId,reportFileName:report.fileName
    });
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(result?.source!=='coupon_mp_released_net_evidence_v1'||
      result.readOnly!==true||result.moneyMoved!==false||
      result.merchantPayoutVerified!==false||
      result.couponFundingApplied!==false||
      typeof result.available!=='boolean'||
      result.eligible===true&&(!Number.isSafeInteger(result.netCents)||
        result.netCents<=0||!result.evidenceReference))
      throw Error('O extrato não passou na validação da resposta financeira.');
    st.releaseEvidence=result;
    st.releaseEvidenceInvoiceId=invoiceId;
    st.releaseEvidenceReportFileName=report.fileName;
  }catch(e){
    if(String(adminRuntime.session?.user?.id||'')===userId)
      st.releaseEvidenceError=String(e?.message||'Não foi possível conferir a liberação.');
  }finally{
    st.releaseEvidencePending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId)render();
  }
}
async function adminClubeReleaseRegisterNet(){
  // Explicit superadmin authorization, after inspecting the SAME invoice.
  // The server MUST fetch the provider and CSV again and compare evidence.
  if(adminCurrentRole()!=='superadmin'||adminRuntime.status!=='ready')return;
  const st=adminRuntime.clubeFinance;
  const userId=String(adminRuntime.session?.user?.id||'');
  const preview=st.releaseEvidenceFor===userId?st.releaseEvidence:null;
  const invoiceId=String(st.releaseInvoiceId||'').trim();
  const reportFileName=String(st.releaseEvidenceReportFileName||'');
  if(!userId||st.releaseEvidencePending||
     !preview||preview.eligible!==true||preview.providerReportChecked!==true||
     invoiceId!==st.releaseEvidenceInvoiceId||!reportFileName||
     !Number.isSafeInteger(preview.netCents)||preview.netCents<=0||
     !preview.evidenceReference)return;
  if(!globalThis.confirm('Registrar no financeiro o valor líquido conferido no Mercado Pago? Isso NÃO transfere dinheiro à revenda nem habilita vendas de cupons.'))return;
  st.releaseEvidencePending=true;
  st.releaseEvidenceError=null;
  st.releaseRegistration=null;
  render();
  try{
    const result=await adminInvoke({
      action:'clube-coupon-mp-funding-finalize',invoiceId,reportFileName,
      expectedNetCents:preview.netCents,
      expectedEvidenceReference:preview.evidenceReference,
      confirmation:'CONFIRMAR_LIQUIDO'
    });
    if(String(adminRuntime.session?.user?.id||'')!==userId)return;
    if(result?.source!=='coupon_mp_released_net_registration_v1'||
       result.ok!==true||result.invoiceId!==invoiceId||
       result.netEvidenceRegistered!==true||
       result.auditRecorded!==true||
       !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(result.auditId||''))||
       result.moneyMoved!==false||result.couponFundingApplied!==false||
       result.merchantPayoutVerified!==false||
       result.couponsAvailableForCheckout!==false||
       result.netCents!==preview.netCents||
       result.evidenceReference!==preview.evidenceReference)
      throw Error('Registro líquido não confirmado; examine novamente o financeiro.');
    st.releaseRegistration=result;
    st.releaseEvidence=null;
    st.releaseEvidenceFor=userId;
  }catch(error){
    if(String(adminRuntime.session?.user?.id||'')===userId)
      st.releaseEvidenceError=String(error?.message||'A liberação não pôde ser registrada.');
  }finally{
    st.releaseEvidencePending=false;
    if(String(adminRuntime.session?.user?.id||'')===userId)render();
  }
}
function adminClubeReleaseReportsView(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const state=adminRuntime.clubeFinance||{};
  const userId=String(adminRuntime.session?.user?.id||'');
  const sameUser=Boolean(userId&&state.reportsFor===userId);
  const data=sameUser?state.reports:null;
  const err=sameUser?state.reportsError:null;
  const count=data?.available===true?Number(data.listedCount):null;
  const processed=data?.available===true?data.reports.filter(item=>
     item.status==='processed'&&item.currency==='BRL'&&item.test!==true).length:null;
  const reports=data?.available===true?data.reports.filter(item=>
    item.status==='processed'&&item.currency==='BRL'&&item.test===false&&item.fileName):[];
  const evidence=state.releaseEvidenceFor===userId?state.releaseEvidence:null;
  const evidenceError=state.releaseEvidenceFor===userId?state.releaseEvidenceError:null;
  const financeData=state.loadedFor===userId?state.data:null;
  const invoiceQueue=financeData?.schemaInstalled===true&&
    Array.isArray(financeData.invoiceWorkQueue)
    ?financeData.invoiceWorkQueue.slice(0,12).filter(item=>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(item.invoiceId||''))&&
      ['paid','review_required'].includes(item.status)&&
      Number.isSafeInteger(item.salePriceCents)&&item.salePriceCents>=0)
    :[];
  const registration=state.releaseEvidenceFor===userId?state.releaseRegistration:null;
  const canRegister=adminCurrentRole()==='superadmin'&&
    evidence?.eligible===true&&evidence?.providerReportChecked===true&&
    state.releaseEvidenceInvoiceId===String(state.releaseInvoiceId||'').trim()&&
    Boolean(state.releaseEvidenceReportFileName);
  return `<div class="card flat admin-clube-mp-extracts" aria-label="Extratos Mercado Pago">
    <h4>Extratos de liberação do Mercado Pago</h4>
    <p>Consulte os relatórios gerados na conta do TAMÃO, sem criar pagamentos.</p>
    <button type="button" class="secondary" onclick="adminClubeReleaseReportsRefresh()"
      ${state.reportsPending?'disabled':''}>
      ${state.reportsPending?'Consultando…':'Consultar relatórios do Mercado Pago'}
    </button>
    ${err?'<p role="alert" class="notice danger">'+esc(err)+'</p>':''}
    ${data?.available===false?'<p class="notice">Conta Mercado Pago não configurada para esta consulta.</p>':''}
    ${data?.available===true?'<p role="status">'+
       (Number.isSafeInteger(count)?esc(count):'Não verificado')+
       ' relatórios listados • '+
       (Number.isSafeInteger(processed)?esc(processed):'Não verificado')+
       ' processados em BRL, fora do ambiente de teste.</p>':''}
    ${data?.coverage==='partial'?'<p class="notice">Lista parcial: há relatórios adicionais que não foram analisados.</p>':''}
    ${data?.available===true&&data.reports.length===0?'<p class="muted">Nenhum relatório gerado foi encontrado na conta consultada.</p>':''}
    ${invoiceQueue.length?'<div class="admin-coupon-pending-invoices" role="group" aria-label="Faturas pendentes de conciliação">'+
      '<h5>Faturas a conferir</h5>'+
      (financeData?.invoiceWorkQueueCoverage==='partial'
        ?'<p class="tiny muted">Fila parcial: consulte o histórico financeiro para outras faturas.</p>':'')+
      invoiceQueue.map(item=>item.needsNetProof===true&&item.status==='paid'
        ?'<button type="button" class="secondary" '+
          'onclick="adminClubeReleaseInvoiceChanged(&quot;'+item.invoiceId+'&quot;);render()" '+
          (state.releaseEvidencePending?'disabled':'')+
          '>Selecionar fatura '+esc(item.invoiceId.slice(0,8))+
          ' • Pix pago, líquido pendente • R$ '+esc((item.salePriceCents/100).toFixed(2))+'</button>'+
          adminFinancePixTariffView(item.salePriceCents)
        :'<p class="tiny muted">Fatura '+esc(item.invoiceId.slice(0,8))+
          ' • Revisão financeira obrigatória; não conciliar como pagamento regular.'+
          (item.settlementReviewReason==='PARTNER_COUPON_SUPPLY_LOST_AT_SETTLEMENT'
            ?' Pix recebido após indisponibilidade da revenda; verificar cancelamento e possível devolução.':
           item.settlementReviewReason==='COUPON_REFUND_REQUEST_PRECEDES_SETTLEMENT'
            ?' Pix recebido após solicitação de cancelamento; verificar devolução.':'')+
          '</p>').join('')+
      '<p class="tiny muted">Esta fila não certifica pagamentos. Exige extrato oficial e conferência independente.</p></div>':''}
    ${reports.length?'<label for="admin-clube-release-invoice">ID da fatura de cupom pago</label>'+
      '<input id="admin-clube-release-invoice" class="input" type="text" maxlength="36" autocomplete="off" '+
      'placeholder="UUID da fatura" value="'+esc(state.releaseInvoiceId||'')+'" '+
      'oninput="adminClubeReleaseInvoiceChanged(this.value)">'+
      '<p class="tiny muted">Conferir somente a fatura indicada, sem divulgar dados do extrato.</p>'+
      reports.slice(0,5).map((report)=>'<button type="button" class="secondary" '+
        'onclick="adminClubeReleaseInspect('+data.reports.indexOf(report)+')" '+
        (state.releaseEvidencePending?'disabled':'')+'>Conferir CSV '+esc(report.generatedAt?.slice(0,10)||'processado')+'</button>').join(''):''}
    ${evidenceError?'<p role="alert" class="notice danger">'+esc(evidenceError)+'</p>':''}
    ${evidence?.available===false?'<p role="status" class="notice">Conferência indisponível: '+esc(evidence.reason||'sem estrutura financeira')+'</p>':''}
    ${registration?.netEvidenceRegistered===true?'<p role="status" class="notice"><strong>Comprovante líquido registrado na fatura.</strong> Valor R$ '+
      esc((registration.netCents/100).toFixed(2))+
      (registration.replayed===true?' (registro idempotente já existente)':'')+
      '. Protocolo de auditoria: '+esc(registration.auditId)+
      '. Isso NÃO comprova repasse à revenda nem libera o checkout.</p>':''}
    ${evidence?.available===true?'<p role="status" class="notice">'+
      (evidence.eligible===true?
       'Liberação líquida localizada no Mercado Pago: R$ '+esc((evidence.netCents/100).toFixed(2))+
       '. Referência para revisão: '+esc(evidence.evidenceReference):
       'Sem prova suficiente: '+esc(evidence.reason||'não conciliado'))+
      '. Nenhum crédito aplicado; repasse à revenda ainda não comprovado.</p>':''}
    ${canRegister?'<button type="button" class="secondary" onclick="adminClubeReleaseRegisterNet()" '+
      (state.releaseEvidencePending?'disabled':'')+
      '>Registrar líquido conferido na fatura (superadmin)</button>':''}
    <div class="admin-coupon-payout-inspect" role="group" aria-label="Conferência do repasse à revenda">
      <h5>Repasse da revenda • consulta sem movimentação</h5>
      <p class="tiny muted">Apenas consulta oficial ao Mercado Pago. Não transfere recursos nem baixa obrigações.</p>
      <label for="admin-clube-payout-order">UUID do pedido</label>
      <input class="input" id="admin-clube-payout-order" type="text" maxlength="36"
        autocomplete="off" placeholder="UUID do pedido" value="${esc(state.payoutInputFor===userId?state.payoutOrderId:'')}"
        oninput="adminClubePayoutInputChanged('payoutOrderId',this.value)"
        ${state.payoutPending?'disabled':''}>
      <label for="admin-clube-payout-batch">Lote do Mercado Pago (POP)</label>
      <input class="input" id="admin-clube-payout-batch" type="text" maxlength="63"
        autocomplete="off" placeholder="POP…" value="${esc(state.payoutInputFor===userId?state.payoutBatchId:'')}"
        oninput="adminClubePayoutInputChanged('payoutBatchId',this.value)"
        ${state.payoutPending?'disabled':''}>
      <label for="admin-clube-payout-transaction">Transação (TOP)</label>
      <input class="input" id="admin-clube-payout-transaction" type="text" maxlength="63"
        autocomplete="off" placeholder="TOP…" value="${esc(state.payoutInputFor===userId?state.payoutTransactionId:'')}"
        oninput="adminClubePayoutInputChanged('payoutTransactionId',this.value)"
        ${state.payoutPending?'disabled':''}>
      <button type="button" class="secondary" onclick="adminClubePayoutInspect()"
        ${state.payoutPending?'disabled':''}>
        ${state.payoutPending?'Consultando…':'Conferir crédito de repasse'}
      </button>
      ${state.payoutFor===userId&&state.payoutError
        ?'<p class="notice danger" role="alert">'+esc(state.payoutError)+'</p>':''}
      ${state.payoutFor===userId&&state.payoutEvidence
        ?'<p class="notice" role="status">'+
           (state.payoutEvidence.providerTransactionAccredited===true
             ?'<strong>Provedor informa crédito no destino.</strong> '
             :'<strong>Crédito não confirmado pelo provedor.</strong> ')+
           'Beneficiário da revenda NÃO verificado. Quitação externa NÃO comprovada. '+
           'Escrita financeira BLOQUEADA. '+
           (state.payoutEvidence.recipientReadiness
             ?'CNPJ cadastrado: '+(state.payoutEvidence.recipientReadiness.legalDocumentOnFile===true?'sim':'não')+
               ' • Conta Mercado Pago conectada/validada: '+
               (state.payoutEvidence.recipientReadiness.merchantProviderAccountConnected===true?'sim':'não')+
               ' (não prova destinatário do Pix). '
             :'')+
           'Motivo: '+
           esc(state.payoutEvidence.reason||'sem prova')+
           (Number.isSafeInteger(state.payoutEvidence.observedCents)
             ?' • Valor informado R$ '+esc((state.payoutEvidence.observedCents/100).toFixed(2)):'')+
           '</p>':''}
      <p class="tiny muted">Mesmo success/accredited não identifica o recebedor. Sem prova independente da titularidade, nenhuma dívida pode ser quitada.</p>
    </div>
    <p class="tiny muted">Listar relatórios não confirma o PIX líquido, nem o pagamento à revenda. Antes de liberar cupons, confira a transação e as tarifas no relatório de Liberações.</p>
  </div>`;
}
function adminClubeFinanceView(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const state=adminRuntime.clubeFinance||{};
  const sameUser=String(adminRuntime.session?.user?.id||'')&&
    state.loadedFor===String(adminRuntime.session.user.id);
  const data=sameUser?state.data:null;
  const issue=sameUser?state.error:null;
  const amount=(value)=>Number.isSafeInteger(value)&&value>=0
    ?String(value):'Não verificado';
  const schemaMissing=data&&data.schemaInstalled!==true;
  const incomplete=data&&data.coverage!=='bounded_under_limits';
  const refundQueue=data?.schemaInstalled===true&&
    Array.isArray(data.refundWorkQueue)
    ?data.refundWorkQueue.slice(0,12).filter(item=>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(item.invoiceId||''))&&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(item.requestId||''))&&
      ['requested','in_review'].includes(item.status)&&
      Number.isSafeInteger(item.historicalOrderCount)&&item.historicalOrderCount>=0&&
      item.requiresHistoryReview===(item.historicalOrderCount>0))
    :[];
  const inspected=sameUser&&state.refundInspectFor===String(adminRuntime.session.user.id)
    ?state.refundInspectResult:null;
  const inspectionError=sameUser&&state.refundInspectFor===String(adminRuntime.session.user.id)
    ?state.refundInspectError:null;
  const inspectionPending=sameUser&&state.refundInspectFor===String(adminRuntime.session.user.id)
    &&state.refundInspectPending===true;
  const claimReceipt=sameUser&&state.refundClaimFor===String(adminRuntime.session.user.id)
    ?state.refundClaimReceipt:null;
  const claimError=sameUser&&state.refundClaimFor===String(adminRuntime.session.user.id)
    ?state.refundClaimError:null;
  const triageError=sameUser&&state.refundTriageFor===String(adminRuntime.session.user.id)
    ?state.refundTriageError:null;
  const triageReceipt=sameUser&&state.refundTriageFor===String(adminRuntime.session.user.id)
    ?state.refundTriageReceipt:null;
  const providerResult=sameUser&&state.refundProviderFor===String(adminRuntime.session.user.id)
    ?state.refundProviderResult:null;
  const providerError=sameUser&&state.refundProviderFor===String(adminRuntime.session.user.id)
    ?state.refundProviderError:null;
  const providerPending=sameUser&&state.refundProviderFor===String(adminRuntime.session.user.id)
    &&state.refundProviderPending===true;
  const historyResult=sameUser&&state.refundHistoryFor===String(adminRuntime.session.user.id)
    ?state.refundHistoryResult:null;
  const historyError=sameUser&&state.refundHistoryFor===String(adminRuntime.session.user.id)
    ?state.refundHistoryError:null;
  const historyPending=sameUser&&state.refundHistoryFor===String(adminRuntime.session.user.id)
    &&state.refundHistoryPending===true;
  const triageNames={
    provider_refund_proof_pending:'Comprovação de estorno pendente no provedor',
    merchant_history_review:'Histórico de descontos e obrigações da revenda em análise',
    financial_anomaly_escalation:'Anomalia financeira escalada para investigação'
  };
  const readyCount=data&&data.schemaInstalled===true&&
    data.coverage==='bounded_under_limits';
  const entries=readyCount?[
    ['Pacotes cadastrados',data.packageCount],
    ['Faturas de cupons',data.invoiceCount],
    ['Cupons registrados (não significa disponíveis)',data.issuedCount],
    ['Cupons utilizados',data.redeemedCount],
    ['Faturas pagas sem cobertura líquida registrada',data.pendingNetCount],
    ['Cupons registrados aguardando lastro',data.unavailableVoucherCount],
    ['Cupons e faturas em revisão',data.refundReviewCount],
    ['Reembolsos de cupons aguardando análise',data.refundRequestPendingCount],
    ['Obrigações de revendas pendentes',data.merchantSettlementPendingCount]
  ]:[];
  return `<section class="section admin-clube-finance" aria-label="Conciliação financeira dos cupons">
    <div class="section-head"><div><span class="section-kicker">CLUBE TAMÃO • CONTROLADORIA</span>
      <h3>Cupons, recebimentos e compensação às revendas</h3>
      <p>Acompanhe o que falta conciliar, sem gerar cobranças ou liberar descontos.</p></div>
      <button type="button" class="secondary"
        onclick="adminClubeFinanceRefresh()" ${state.pending?'disabled':''}>
        ${state.pending?'Consultando…':'Conferir situação dos cupons'}
      </button></div>
    ${issue?'<div role="alert" class="notice danger">'+esc(issue)+'</div>':''}
    ${!sameUser||!data?'<p class="tiny muted">Use a consulta para verificar as condições financeiras atuais.</p>':''}
    ${schemaMissing?'<div class="notice" role="status"><strong>Cupons pagos ainda não instalados.</strong><br>O financeiro continua protegido; faltam etapas de implantação e homologação.</div>':''}
    ${schemaMissing&&(data?.salesEnabled||data?.checkoutEnabled)?'<div role="alert" class="notice danger"><strong>Configuração incoerente:</strong> vendas ou cupons habilitados sem banco financeiro completo. Suspenda esta operação.</div>':''}
    ${data?.financialIntegrityRisk===true?'<div role="alert" class="notice danger"><strong>Anomalia financeira:</strong> reserva ou uso de cupom sem lastro registrado. Suspenda e revise a conciliação.</div>':''}
    ${incomplete&&!schemaMissing?'<div class="notice" role="status"><strong>Informação incompleta.</strong><br>Há registros além do limite, uso de cupom sem lastro ou conciliação sem evidência. Não use esta consulta para autorizar vendas.</div>':''}
    ${adminCurrentRole()==='superadmin'?'<div class="card flat admin-coupon-draft" aria-label="Preparação interna de cupons">'+
      '<h4>Preparar pacote de cupons (somente rascunho)</h4>'+
      '<p>O pacote não aparecerá à venda. A diferença entre preço e valor de face é apenas uma reserva bruta, não lucro confirmado.</p>'+
      '<div class="grid cards-3" oninput="adminClubeDraftEconomicsPreview()">'+
      '<label>Identificador<input id="admin-coupon-draft-key" class="input" placeholder="piloto_sg" maxlength="40" autocomplete="off"></label>'+
      '<label>Descrição<input id="admin-coupon-draft-title" class="input" placeholder="Pacote piloto interno" maxlength="120" autocomplete="off"></label>'+
      '<label>Preço do pacote (R$)<input id="admin-coupon-draft-price" class="input" inputmode="decimal" placeholder="12,00"></label>'+
      '<label>Valor de cada cupom (R$)<input id="admin-coupon-draft-face" class="input" inputmode="decimal" placeholder="5,00"></label>'+
      '<label>Quantidade<input id="admin-coupon-draft-count" class="input" inputmode="numeric" placeholder="2"></label>'+
      '<label>Validade (dias)<input id="admin-coupon-draft-days" class="input" inputmode="numeric" placeholder="60"></label>'+
      '<div>Pix Mercado Pago · <strong>0,99% automático</strong><input type="hidden" id="admin-coupon-draft-feeBps" value="'+adminFinancePixTariff(10000).rateBps+'"></div>'+
      '<label>Tarifa extra estimada (R$)<input id="admin-coupon-draft-extraFee" class="input" inputmode="decimal" value="0,00"></label>'+
      '<label>Custo por uso do cupom (R$)<input id="admin-coupon-draft-redCost" class="input" inputmode="decimal" value="0,50"></label>'+
      '<label>Reserva de segurança do pacote (R$)<input id="admin-coupon-draft-minMargin" class="input" inputmode="decimal" value="1,00"></label>'+
      '</div>'+
      '<p id="admin-coupon-draft-risk" class="tiny muted" role="status">Calcule o risco preenchendo os valores. Todos os cupons devem estar reservados, mesmo se resgatados em datas diferentes.</p>'+
      '<p class="tiny muted">A tarifa padrão Pix é calculada automaticamente sobre o preço do pacote. <a href="'+adminFinancePixTariff(10000).sourceUrl+'" target="_blank" rel="noopener noreferrer">Fonte oficial · 13/11/2026</a>. A conciliação automática confirma o custo efetivo.</p>'+
      '<button class="secondary" type="button" onclick="adminClubeDraftEconomicsPreview()">Conferir custo estimado</button>'+
      '<button class="secondary" type="button" onclick="adminClubeDraftCreate()" '+
      (state.draftPending?'disabled':'')+'>Preparar rascunho auditado</button>'+
      (state.draftError?'<p role="alert" class="notice danger">'+esc(state.draftError)+'</p>':'')+
      (state.draftResult?.ok===true?'<p role="status" class="notice">Rascunho salvo com auditoria: '+
         esc(state.draftResult.packageKey)+'. Reserva bruta: R$ '+
         esc((state.draftResult.grossBufferCents/100).toFixed(2))+
         '. Falta comprovar tarifas, lastro líquido, termos e repasse; venda desativada.</p>':'')+
      '</div>':''}
    ${entries.length?'<div class="grid cards-3">'+entries.map(([name,value])=>
      '<div class="card flat"><small>'+esc(name)+'</small><strong>'+
       esc(amount(value))+'</strong></div>').join('')+'</div>':''}
    ${data?.schemaInstalled===true?'<div class="card flat admin-coupon-refund-review" role="region" aria-label="Solicitações de reembolso de cupons">'+
      '<h4>Solicitações de reembolso aguardando análise</h4>'+
      '<p class="tiny muted">Fila somente leitura. Uma solicitação não comprova devolução bancária. Confira o Pix, os pedidos anteriores e a obrigação com a revenda antes de concluir a análise.</p>'+
      (Number.isSafeInteger(data.refundRequestPendingCount)&&data.refundRequestPendingCount>=0
        ?'<p role="status"><strong>'+esc(data.refundRequestPendingCount)+'</strong> protocolos abertos</p>'
        :'<p role="alert" class="notice danger">Quantidade de solicitações não verificada. Não conclua a conciliação.</p>')+
      (data.refundWorkQueueCoverage==='partial'
        ?'<p class="notice" role="status">Exibidas apenas as solicitações mais recentes. Há outros protocolos a conferir.</p>':'')+
      refundQueue.map(item=>
        '<div class="card flat" data-refund-status="'+esc(item.status)+'">'+
        '<p><strong>Fatura '+esc(item.invoiceId.slice(0,8))+
        '</strong> • '+(item.status==='requested'?'Solicitado':'Em análise')+
        ' • '+esc(String(item.receivedAt||'').slice(0,10))+'</p>'+
        '<p class="tiny muted">ID da fatura: <code>'+esc(item.invoiceId)+'</code></p>'+
        '<p class="tiny muted">Protocolo: <code>'+esc(item.requestId)+'</code></p>'+
        (item.requiresHistoryReview
          ?'<p role="alert" class="notice">Histórico: '+esc(item.historicalOrderCount)+
            ' pedido(s) com cupom. Reembolso automático bloqueado; conferir descontos, cancelamentos e obrigações com revendas.</p>'
          :'<p class="tiny muted">Nenhum pedido anterior localizado para esta fatura. Ainda exige confirmação independente do provedor.</p>')+
        '<button type="button" class="secondary" onclick="adminClubeRefundInspect(&quot;'+
         esc(item.invoiceId)+'&quot;,&quot;'+esc(item.requestId)+'&quot;)">'+
         (inspectionPending&&state.refundInspectRequestId===item.requestId?'Conferindo…':'Examinar histórico')+'</button>'+
        '</div>').join('')+
      (inspectionError?'<p role="alert" class="notice danger">'+esc(inspectionError)+'</p>':'')+
      (claimError?'<p role="alert" class="notice danger">'+esc(claimError)+'</p>':'')+
      (triageError?'<p role="alert" class="notice danger">'+esc(triageError)+'</p>':'')+
      (claimReceipt&&refundQueue.some(x=>x.requestId===claimReceipt.requestId&&
          x.invoiceId===claimReceipt.invoiceId)
       ?'<p role="status" class="notice">Análise assumida e registrada. Auditoria: <code>'+
         esc(claimReceipt.auditId)+'</code>. Nenhum valor foi devolvido ou quitado.</p>':'')+
      (inspected&&refundQueue.some(item=>item.invoiceId===inspected.invoiceId&&item.requestId===inspected.requestId)
       ?'<div class="card flat admin-refund-case-detail" role="region" aria-label="Detalhamento do protocolo">'+
        '<h5>Detalhamento financeiro — somente leitura</h5>'+
        '<p>Protocolo <code>'+esc(inspected.requestId)+'</code> • Fatura <code>'+esc(inspected.invoiceId)+'</code></p>'+
        '<p>Fatura: '+esc(inspected.invoiceStatus)+' • Valor registrado: R$ '+
          esc((inspected.salePriceCents/100).toFixed(2))+'</p>'+
        '<p>Cupons: '+esc(inspected.voucherCount)+' • Emitidos '+esc(inspected.voucherStatuses.issued)+
          ' • Reservados '+esc(inspected.voucherStatuses.reserved)+
          ' • Utilizados '+esc(inspected.voucherStatuses.redeemed)+
          ' • Em revisão '+esc(inspected.voucherStatuses.review_required)+'</p>'+
        '<p><strong>Histórico permanente:</strong> '+esc(inspected.historicalOrderCount)+
          ' utilização(ões), '+(inspected.historyCoverage==='partial'?'consulta parcial':'consulta dentro do limite')+'</p>'+
        inspected.orderReconciliations.map(x=>'<p class="tiny muted">Pedido <code>'+
          esc(x.orderId)+'</code> • Conciliação: '+esc(x.status)+'</p>').join('')+
        '<p role="alert" class="notice">Encerramento bloqueado: esta análise NÃO comprova estorno do Pix nem pagamento à revenda; nenhuma alteração financeira foi realizada.</p>'+

        (inspected.historicalOrderCount>0
          ?'<button type="button" class="secondary" onclick="adminClubeRefundMerchantHistoryInspect(&quot;'+
            esc(inspected.invoiceId)+'&quot;,&quot;'+esc(inspected.requestId)+'&quot;)" '+
            (historyPending?'disabled':'')+'>'+
            (historyPending?'Reconciliando descontos…':'Conferir histórico de descontos e revendas')+'</button>'
          :'')+
        (historyError&&state.refundHistoryRequestId===inspected.requestId
          ?'<p role="alert" class="notice danger">'+esc(historyError)+'</p>':'')+
        (historyResult&&historyResult.invoiceId===inspected.invoiceId&&
          historyResult.requestId===inspected.requestId
          ?'<div class="card flat admin-refund-merchant-history" role="region" aria-label="Conciliação histórica de descontos">'+
            '<h5>Histórico financeiro dos descontos</h5>'+
            '<p><strong>Valor nominal histórico:</strong> R$ '+
              esc((historyResult.historicalDiscountCents/100).toFixed(2))+
              ' em '+esc(historyResult.applicationCount)+' pedido(s). '+
              'Este valor não é dívida líquida apurada.</p>'+
            '<p><strong>Cupons distintos utilizados:</strong> '+esc(historyResult.uniqueVoucherCount)+
              ' • Valor nominal de cupons distintos: R$ '+
              esc((historyResult.uniqueVoucherFaceCents/100).toFixed(2))+
              ' • Reutilizações históricas após devolução: R$ '+
              esc((historyResult.historicalReusedDiscountCents/100).toFixed(2))+
              '. Reutilização não significa novo cupom vendido nem dívida adicional.</p>'+
            '<p>Modalidade original: '+
              (historyResult.fundingModel==='partner_funded'
               ?'desconto patrocinado pela revenda':'financiamento pela plataforma')+
              ' • Compromissos de desconto da revenda registrados: '+
              esc(historyResult.partnerUseCount)+
              ' • Devoluções de benefícios registradas: '+
              esc(historyResult.returnCount)+'.</p>'+
            '<p><strong>Contrapartidas de carteira conferidas:</strong> '+
              esc(historyResult.walletReturnPairCount)+
              ' devolução(ões), com reserva compensatória total e saldo líquido liberado '+
              'de R$ '+esc((historyResult.walletReturnNetCents/100).toFixed(2))+
              '. Liberações totais de cashback nos pedidos conferidos: '+
              esc(historyResult.cashbackReleaseCount)+
              '; créditos adicionais não conciliados: '+
              esc(historyResult.unmatchedCashbackReleaseCount)+
              '. Reservas de quarentena conferidas: '+
              esc(historyResult.quarantineHoldCount)+
              '; reservas de quarentena não conciliadas: '+
              esc(historyResult.unmatchedQuarantineHoldCount)+
              '; outras reservas de cashback nos pedidos: '+
              esc(historyResult.otherCashbackReserveCount)+
              '. Origens de créditos dos cupons conferidas: '+
              esc(historyResult.couponSeedCount)+
              '; origens sem vínculo: '+esc(historyResult.unmatchedCouponSeedCount)+
              '. Chaves canônicas verificadas em todas as carteiras: '+
              esc(historyResult.canonicalSeedCount)+
              '; créditos canônicos sem conciliação: '+
              esc(historyResult.unmatchedCanonicalSeedCount)+
              '. Créditos conferidos contra comprovantes internos da fatura: '+
              esc(historyResult.verifiedPaymentSeedCount)+
              '. Essa conferência interna não comprova crédito bancário.</p>'+
            historyResult.entries.map(row=>
              '<p class="tiny muted">Pedido <code>'+esc(row.orderId)+'</code>'+
              ' • Revenda <code>'+esc(row.merchantId.slice(0,8))+'</code>'+
              ' • Desconto original R$ '+esc((row.discountCents/100).toFixed(2))+
              ' • Pedido: '+esc(row.orderStatus)+
              ' • Financeiro: '+esc(row.financialState||'sem confirmação')+
              (row.returnRecorded?' • Devolução de benefício: '+esc(row.returnDisposition):'')+
              '</p>').join('')+
            '<p role="alert" class="notice">Não comprova crédito ao comprador, pagamento à revenda ou obrigação líquida. A baixa e o encerramento permanecem bloqueados.</p>'+
          '</div>':'')+
        (inspected.paymentReferencePresent===true
          ?'<button type="button" class="secondary" onclick="adminClubeRefundProviderInspect(&quot;'+
            esc(inspected.invoiceId)+'&quot;,&quot;'+esc(inspected.requestId)+'&quot;)" '+
            (providerPending?'disabled':'')+'>'+
            (providerPending?'Consultando Mercado Pago…':'Conferir estorno no Mercado Pago')+'</button>'
          :'<p class="tiny muted">Identificadores originais do Pix ausentes: conferência no provedor indisponível.</p>')+
        (providerError&&state.refundProviderRequestId===inspected.requestId
          ?'<p class="notice danger" role="alert">'+esc(providerError)+'</p>':'')+
        (providerResult&&providerResult.invoiceId===inspected.invoiceId&&
           providerResult.requestId===inspected.requestId
          ?'<div class="notice" role="status">'+
            (providerResult.providerRefundVerified===true
              ?'<strong>Mercado Pago indica estorno integral processado.</strong> Valor R$ '+
                 esc((providerResult.refundAmountCents/100).toFixed(2))+
                 ' • registros: '+esc(providerResult.refundTransactionCount)+'. '
              :'<strong>Estorno integral não confirmado no provedor.</strong> ')+
            'Conferido em '+esc(providerResult.checkedAt)+'. '+
            (providerResult.historicalOrderCount>0
              ?'Há '+esc(providerResult.historicalOrderCount)+
                ' utilização(ões) históricas; obrigações da revenda não conciliadas. '
              :'Nenhuma utilização histórica identificada nesta consulta. ')+
            'Não comprova crédito bancário ao comprador, não quita revenda e não permite encerrar o protocolo.</div>'
          :'')+
        (inspected.requestStatus==='requested'
          ?'<button type="button" class="secondary" '+
           (state.refundClaimPending?'disabled ':'')+
           'onclick="adminClubeRefundClaim(&quot;'+esc(inspected.invoiceId)+
           '&quot;,&quot;'+esc(inspected.requestId)+'&quot;)">'+
           (state.refundClaimPending?'Registrando…':'Assumir análise auditada')+'</button>'
          :'<p class="tiny muted">Este protocolo já está em análise. Confira o histórico auditável antes de tomar qualquer decisão.</p>')+
        (inspected.requestStatus==='in_review'&&inspected.triageDecision
          ?'<p role="status" class="notice"><strong>Classificação registrada:</strong> '+
            esc(triageNames[inspected.triageDecision]||'Em análise')+
            '. Auditoria: <code>'+esc(inspected.triageAuditId)+'</code>. O caso permanece aberto.</p>'
          :inspected.requestStatus==='in_review'&&inspected.reviewClaimed&&
            inspected.reviewerCanTriage&&inspected.triageDecision===null
           ?'<div role="group" aria-label="Classificação auditada do reembolso">'+
             '<p class="tiny muted">Registre a pendência dominante; não autoriza pagamentos ou encerramento.</p>'+
             (inspected.historicalOrderCount===0
               ?'<button type="button" class="secondary" onclick="adminClubeRefundTriage(&quot;provider_refund_proof_pending&quot;)" '+
                 (state.refundTriagePending?'disabled':'')+'>Exigir prova do provedor</button>':'')+
             (inspected.historicalOrderCount>0
               ?'<button type="button" class="secondary" onclick="adminClubeRefundTriage(&quot;merchant_history_review&quot;)" '+
                 (state.refundTriagePending?'disabled':'')+'>Revisar descontos e revenda</button>':'')+
             '<button type="button" class="secondary" onclick="adminClubeRefundTriage(&quot;financial_anomaly_escalation&quot;)" '+
               (state.refundTriagePending?'disabled':'')+'>Escalar anomalia financeira</button>'+
             '</div>'
           :inspected.requestStatus==='in_review'&&!inspected.reviewClaimed
            ?'<p role="alert" class="notice">Protocolo sem atribuição auditada; classificação bloqueada.</p>'
            :'')+
        (triageReceipt?.requestId===inspected.requestId&&
         triageReceipt?.decision===inspected.triageDecision
          ?'<p class="tiny muted">Registro confirmado nesta sessão. Sem estorno ou quitação.</p>':'')+
        '</div>':'')+
      (Number.isSafeInteger(data.refundRequestPendingCount)&&data.refundRequestPendingCount===0
        ?'<p class="tiny muted">Nenhum protocolo aberto na consulta atual.</p>':'')+
      '</div>':''}
    ${adminCurrentRole()==='superadmin'?(globalThis.adminClubeCommercialPanel?.()||
    '<div class="card flat form-stack"><h4>Venda comercial de cupons</h4>'+
    '<p>Ative a oferta de R$ 8,90 com garantia pessoal, identificação do fornecedor e Pix real, sem depender de revenda.</p>'+
    '<button type="button" class="primary" onclick="import(\'/js/admin-clube-commercial.js\').then(()=>render())">Configurar ativação comercial</button></div>'):''}
    ${adminClubeReleaseReportsView()}
    ${data?'<div class="notice"><strong>Mercado Pago:</strong> esta consulta não confere o extrato de liberação nem comprova repasse bancário. '+
      'Cobrança de cupons: '+(data.salesEnabled===true?'indicada como habilitada na configuração':'não habilitada na configuração')+
      '. Uso no pedido: '+(data.checkoutEnabled===true?'indicado como habilitado':'não habilitado')+
      '. Antes de comercializar, confira a liquidação real no provedor e a homologação completa.</div>':''}
  </section>`;
}


/* A genuine one-time commercial release, approved by the signed-in founder.
   The public home must never collect/store a supplier's CPF/CNPJ. */
/* Preserve native disclosures across Ajax-driven Admin repaint. Opening any
   <details> must not be undone by a background data refresh. */
// V1.964: other Admin read-only refreshes may render while a user types.
// Restore only a focused NON-financial field, from the same owner/role/section.
// No persistence and no financial consent/confirmation or PSP input recovery.
let adminLastRenderedEditorScope='';
function adminEditorScope(){
 const user=String(adminRuntime.session?.user?.id||''),role=adminCurrentRole();
 const section=String(adminRuntime.section||'');
 if(!user||!adminReady()||!adminRoleCanSection(section,role)||
    !['partners','ads','orders','customers','prospects','enablement',
      'catalog','alerts','incidents','discovery'].includes(section))return '';
 return user+'|'+role+'|'+section;
}
function adminEditorCapture(app){
 const scope=adminEditorScope(),input=document.activeElement;
 if(!scope||scope!==adminLastRenderedEditorScope||!input||
    !app?.contains?.(input)||!(/^[A-Za-z][A-Za-z0-9_-]{0,90}$/).test(String(input.id||'')))return null;
 const tag=String(input.tagName||'').toUpperCase(),type=String(input.type||'').toLowerCase();
 if(!['INPUT','TEXTAREA','SELECT'].includes(tag)||
    !['text','email','tel','url','search','number','textarea','select-one'].includes(type)||
    input.disabled||input.readOnly)return null;
 const value=String(input.value??'');
 if(value.length>2048)return null;
 return {scope,id:input.id,tag,type,value,
   from:Number.isInteger(input.selectionStart)?input.selectionStart:null,
   to:Number.isInteger(input.selectionEnd)?input.selectionEnd:null};
}
function adminEditorRestore(app,saved){
 const scope=adminEditorScope();
 adminLastRenderedEditorScope=scope;
 if(!scope||scope!==saved?.scope||!app)return;
 const target=document.getElementById(saved.id);
 if(!target||!app.contains?.(target)||
    String(target.tagName||'').toUpperCase()!==saved.tag||
    String(target.type||'').toLowerCase()!==saved.type||
    target.disabled||target.readOnly)return;
 if(saved.tag==='SELECT'&&
    !Array.from(target.options||[]).some(option=>option.value===saved.value))return;
 target.value=saved.value;
 target.focus?.({preventScroll:true});
 if(saved.from!==null&&saved.to!==null&&
    typeof target.setSelectionRange==='function'){
   try{target.setSelectionRange(saved.from,saved.to)}catch{}
 }
}
function adminDisclosureKey(details,occurrences){
  const id=String(details.id||'').trim();
  if(id)return 'id:'+id;
  const data=String(details.getAttribute?.('data-admin-disclosure-key')||'').trim();
  if(data)return 'data:'+data;
  const summary=String(details.querySelector?.(':scope > summary')?.textContent||'')
    .replace(/\s+/g,' ').trim().slice(0,220);
  const className=String(details.className||'').replace(/\s+/g,' ').trim();
  const base='summary:'+className+'|'+summary;
  const order=occurrences.get(base)||0;
  occurrences.set(base,order+1);
  return base+'#'+order;
}
function adminDisclosureCapture(app){
  if(!app||typeof app.querySelectorAll!=='function')return null;
  const occurrences=new Map(),states=new Map();
  let focused=null;
  const active=document.activeElement;
  for(const details of app.querySelectorAll('details')){
    const key=adminDisclosureKey(details,occurrences);
    states.set(key,details.open===true);
    if(active?.tagName==='SUMMARY'&&active.parentElement===details)focused=key;
  }
  return {states,focused,editor:typeof adminEditorCapture==='function'?adminEditorCapture(app):null};
}
function adminDisclosureRestore(app,snapshot){
  if(!app||!snapshot||typeof app.querySelectorAll!=='function')return;
  const occurrences=new Map();
  for(const details of app.querySelectorAll('details')){
    const key=adminDisclosureKey(details,occurrences);
    if(snapshot.states.has(key))details.open=snapshot.states.get(key);
    if(key===snapshot.focused){
      details.querySelector?.(':scope > summary')?.focus?.({preventScroll:true});
    }
  }
  if(typeof adminEditorRestore==='function')adminEditorRestore(app,snapshot.editor);
}

const adminCouponCommercial={busy:false,data:null,loadedFor:null,requestId:null};

/* Transient, account-scoped form draft. Global Admin refreshes replace #app HTML;
   input/change handlers save only fields the user edits so fresh PSP data is not
   accidentally overwritten. Nothing is written to localStorage or a server. */
const adminCouponCommercialDraft={owner:null,values:Object.create(null),accepted:false};
const adminCouponCommercialDraftFieldIds=new Set([
  'clube-seller-name','clube-seller-tax','clube-seller-address','clube-seller-support'
]);
function adminCouponCommercialDraftOwner(){
  const owner=String(adminRuntime?.session?.user?.id||'');
  if(adminCouponCommercialDraft.owner!==owner){
    adminCouponCommercialDraft.owner=owner;
    adminCouponCommercialDraft.values=Object.create(null);
    adminCouponCommercialDraft.accepted=false;
  }
  return owner;
}
function adminCouponCommercialDraftInput(input){
  const owner=adminCouponCommercialDraftOwner();
  if(!owner||adminCurrentRole()!=='superadmin'||!input||
     document.getElementById('clube-commercial-release-button')?.dataset?.couponOwner!==owner)
    return;
  if(adminCouponCommercialDraftFieldIds.has(input.id)&&input.type!=='hidden'){
    adminCouponCommercialDraft.values[input.id]=String(input.value||'');
  }else if(input.id==='clube-accept-all'){
    adminCouponCommercialDraft.accepted=input.checked===true;
  }
}
function adminCouponCommercialDraftValue(id,initial){
  adminCouponCommercialDraftOwner();
  return Object.prototype.hasOwnProperty.call(adminCouponCommercialDraft.values,id)
    ?adminCouponCommercialDraft.values[id] :initial;
}
function adminCouponCommercialDraftReset(){
  adminCouponCommercialDraft.values=Object.create(null);
  adminCouponCommercialDraft.accepted=false;
}
function adminCouponCommercialCaptureFocus(){
  const owner=adminCouponCommercialDraftOwner();
  if(!owner||adminCurrentRole()!=='superadmin'||
     document.getElementById('clube-commercial-release-button')?.dataset?.couponOwner!==owner)
    return null;
  const input=document.activeElement;
  if(!input||(!adminCouponCommercialDraftFieldIds.has(input.id)&&
      input.id!=='clube-accept-all'))return null;
  adminCouponCommercialDraftInput(input);
  const start=Number.isInteger(input.selectionStart)?input.selectionStart:null;
  const end=Number.isInteger(input.selectionEnd)?input.selectionEnd:null;
  return {owner,id:input.id,start,end};
}
function adminCouponCommercialRestoreFocus(previous){
  if(!previous||previous.owner!==adminCouponCommercialDraftOwner()||
     adminCurrentRole()!=='superadmin')return;
  const input=document.getElementById(previous.id);
  if(!input||input.type==='hidden')return;
  input.focus({preventScroll:true});
  if(previous.start!==null&&previous.end!==null&&
     typeof input.setSelectionRange==='function'){
    try{input.setSelectionRange(previous.start,previous.end)}catch{}
  }
}

async function adminCouponCommercialRefresh(){
  if(adminCouponCommercial.busy||!adminReady()||
     adminCurrentRole()!=='superadmin')return;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!actor)return;
  adminCouponCommercial.busy=true;
  try{
    const data=await adminInvoke({action:'clube-coupon-commercial-status'});
    if(!adminReady()||String(adminRuntime.session?.user?.id||'')!==actor)return;
    if(data?.ok!==true||data?.source!=='clube_commercial_release_status_v1_819'||
       data?.packageKey!=='all_products_3x5_sponsor'||
       typeof data.providerConfigured!=='boolean'||
       typeof data.commercialEnabled!=='boolean')
      throw Error('Estado comercial não confirmado');
    adminCouponCommercial.data=data;
    adminCouponCommercial.loadedFor=actor;
    render();
  }catch{
    toast('Não foi possível conferir a situação comercial dos cupons.');
  }finally{
    adminCouponCommercial.busy=false;
  }
}
async function adminCouponCommercialRelease(){
  if(adminCouponCommercial.busy||!adminReady()||
     adminCurrentRole()!=='superadmin')return;
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!actor)return;
  const read=id=>String(document.getElementById(id)?.value||'').trim();
  const sellerName=read('clube-seller-name');
  const sellerTaxDocument=read('clube-seller-tax').replace(/[.\/\-\s]/g,'');
  const sellerAddress=read('clube-seller-address');
  const sellerSupportEmail=read('clube-seller-support').toLowerCase();
  const terms=document.getElementById('clube-accept-all')?.checked===true;
  const status=document.getElementById('clube-commercial-result');
  if(sellerName.length<5||![11,14].includes(sellerTaxDocument.length)||
     sellerAddress.length<20||!/^.+@[^@]+\.[^@]+$/.test(sellerSupportEmail)||!terms){
    if(status)status.textContent='Confira os dados do recebedor, informe o contato/endereço faltante e aceite as condições comerciais.';
    return;
  }
  if(!globalThis.crypto?.randomUUID)return toast('Identificador seguro não disponível.');
  const requestId=adminCouponCommercial.requestId||crypto.randomUUID();
  adminCouponCommercial.requestId=requestId;
  adminCouponCommercial.busy=true;
  const button=document.getElementById('clube-commercial-release-button');
  if(button)button.disabled=true;
  if(status)status.textContent='Conferindo conta recebedora e registrando a liberação…';
  try{
    const result=await adminInvoke({
      action:'clube-coupon-commercial-release',requestId,
      sellerName,sellerTaxDocument,sellerAddress,sellerSupportEmail,
      acceptRefund:true,acceptMerchantReimbursement:true,
      acceptNoMerchantYet:true,acceptPublicSellerDisclosure:true,
      termsVersion:'clube_coupon_terms_v1_813'
    },{idempotencyKey:'clube-commercial:'+requestId});
    if(result?.ok!==true||result?.source!=='clube_commercial_release_v1_819'||
       result?.commercialEnabled!==true||
       result?.packageKey!=='all_products_3x5_sponsor'||
       result?.moneyMoved!==false)
      throw Error('O servidor não confirmou a ativação.');
    adminCouponCommercial.requestId=null;
    adminCouponCommercial.data=null;
    adminCouponCommercialDraftReset();
    toast('Venda do pacote geral liberada e registrada no servidor.');
    adminCouponCommercial.busy=false;
    await adminCouponCommercialRefresh();
  }catch(error){
    const code=String(error?.message||'');
    if(status)status.textContent=/COUPON_LIVE_PIX_NOT_CONFIGURED|COUPON_PROVIDER_PROFILE_NOT_VERIFIED|COUPON_PROVIDER_NOT_BRAZIL_LIVE/i.test(code)
      ?'A conta de cobrança Mercado Pago precisa ser confirmada no servidor.'
      :'Não foi possível comprovar a liberação. Confira os dados e consulte o estado comercial.';
  }finally{
    adminCouponCommercial.busy=false;
    if(button)button.disabled=false;
  }
}
async function adminCouponCommercialSuspend(){
  if(adminCouponCommercial.busy||!adminReady()||
     adminCurrentRole()!=='superadmin'||!globalThis.crypto?.randomUUID)return;
  if(!window.confirm('Confirma suspender novas compras de cupons? Isso não cancela os direitos de clientes anteriores.'))return;
  adminCouponCommercial.busy=true;
  try{
    const result=await adminInvoke({
      action:'clube-coupon-commercial-suspend',requestId:crypto.randomUUID()
    });
    if(result?.ok!==true||result?.source!=='clube_commercial_release_v1_819'||
       result?.commercialEnabled!==false)throw Error('Suspensão não confirmada');
    adminCouponCommercial.data=null;
    adminCouponCommercial.busy=false;
    toast('Novas compras suspensas.');
    await adminCouponCommercialRefresh();
  }catch{toast('Não foi possível confirmar a suspensão. Confira o estado comercial.');}
  finally{adminCouponCommercial.busy=false;}
}
const ADMIN_COUPON_EDITOR_FIELD_IDS=['clube-seller-name','clube-seller-tax','clube-seller-address','clube-seller-support','clube-accept-all'];
function adminCouponCommercialBeforeRender(){
  if(adminCurrentRole()!=='superadmin')return null;
  const userId=String(adminRuntime.session?.user?.id||'');
  if(!userId||
     document.getElementById('clube-commercial-release-button')?.dataset?.couponOwner!==userId)
    return null;
  const values={};
  const current=document.activeElement;
  for(const id of ADMIN_COUPON_EDITOR_FIELD_IDS){
    const field=document.getElementById(id);
    if(!field||field.type==='hidden')continue;
    values[id]=field.type==='checkbox'
      ?{checked:field.checked===true}:{value:String(field.value||'')};
  }
  const focusedId=ADMIN_COUPON_EDITOR_FIELD_IDS.includes(current?.id)
    ?current.id:null;
  return {userId,values,focusedId,
    selection:focusedId&&typeof current?.selectionStart==='number'
      ?[current.selectionStart,current.selectionEnd]:null};
}
function adminCouponCommercialAfterRender(snapshot){
  if(!snapshot||adminCurrentRole()!=='superadmin'||
     String(adminRuntime.session?.user?.id||'')!==snapshot.userId||
     document.getElementById('clube-commercial-release-button')?.dataset?.couponOwner!==snapshot.userId)
    return;
  for(const id of ADMIN_COUPON_EDITOR_FIELD_IDS){
    const saved=snapshot.values[id],field=document.getElementById(id);
    if(!saved||!field||field.type==='hidden')continue;
    if(field.type==='checkbox'&&Object.hasOwn(saved,'checked'))
      field.checked=saved.checked;
    else if(Object.hasOwn(saved,'value'))field.value=saved.value;
  }
  if(!snapshot.focusedId)return;
  const target=document.getElementById(snapshot.focusedId);
  if(!target)return;
  target.focus({preventScroll:true});
  if(snapshot.selection&&typeof target.setSelectionRange==='function'){
    try{target.setSelectionRange(...snapshot.selection)}
    catch{}
  }
}

function adminCouponCommercialReleaseView(){
  if(adminCurrentRole()!=='superadmin')return '';
  const uid=String(adminRuntime.session?.user?.id||'');
  const d=adminCouponCommercial.loadedFor===uid?adminCouponCommercial.data:null;
  const active=d?.commercialEnabled===true&&d?.providerConfigured===true&&
    d?.privateEmergencyStop!==true;
  const provider=d?.profileFromMercadoPago===true?d?.providerSeller:null;
  const owner=provider&&typeof provider==='object'?provider:{};
  const providerName=String(owner.name||'').trim();
  const providerDoc=String(owner.taxDocument||'').replace(/\D/g,'');
  const recipientIdentified=providerName.length>=5&&
    /^[0-9]{11}$|^[0-9]{14}$/.test(providerDoc);
  const field=(id,label,type,value='')=>'<div class="input-wrap">'+
    '<label for="'+id+'">'+label+'</label>'+
    '<input class="input" type="'+type+'" id="'+id+
    '" autocomplete="off" required maxlength="260" oninput="adminCouponCommercialDraftInput(this)" value="'+
    esc(adminCouponCommercialDraftValue(id,value))+'"></div>';
  const merchantIdentity=recipientIdentified?(
     '<div class="card flat" style="margin:0 0 12px">'+
     '<strong>Recebedor identificado no Mercado Pago</strong>'+
     '<p style="margin:6px 0 0">'+esc(providerName)+
     ' • CPF/CNPJ com final '+esc(providerDoc.slice(-4))+'</p>'+
     '<input type="hidden" id="clube-seller-name" value="'+esc(providerName)+'">'+
     '<input type="hidden" id="clube-seller-tax" value="'+esc(providerDoc)+'">'+
     '</div>'
  ):field('clube-seller-name','Nome do titular da conta Mercado Pago','text',providerName)+
    field('clube-seller-tax','CPF/CNPJ do recebedor','text',providerDoc);
  return '<section class="section" aria-label="Ativação comercial dos cupons TAMÃO">'+
   '<div class="section-head"><div><span class="section-kicker">CLUBE TAMÃO • VENDA DE CUPONS</span>'+
   '<h3>Ativar venda do pacote geral</h3>'+
   '<p>3 cupons de R$ 5 por R$ 8,90, válidos para pedidos de qualquer produto elegível a partir de R$ 50.</p></div>'+
   '<button type="button" class="secondary small" onclick="adminCouponCommercialRefresh()">Conferir situação</button></div>'+
   (active?'<div class="notice success"><strong>Venda comercial autorizada.</strong> O checkout Pix mantém a verificação individual de cada compra.</div>'+
     '<button class="secondary" type="button" onclick="adminCouponCommercialSuspend()">Suspender novas compras</button>':
     '<div class="card flat form-stack">'+
      (d?.providerConfigured===false?'<p class="tiny muted">Configure no servidor o Mercado Pago de produção para receber o Pix.</p>':'')+
      (d?.privateEmergencyStop===true?'<p class="tiny muted">O controle de emergência de cupons está ativo no servidor.</p>':'')+
      '<p>O vendedor é identificado pela conta de recebimento do Mercado Pago. Confirme somente o endereço comercial e o contato de atendimento necessários para a oferta.</p>'+
      (d?.profileFromMercadoPago===false?'<p class="tiny muted">Não foi possível recuperar os dados do titular no Mercado Pago. Informe-os para identificação.</p>':'')+
      merchantIdentity+
      '<div class="grid cards-2">'+
       field('clube-seller-address','Endereço comercial para contato','text',String(d?.seller?.address||''))+
       field('clube-seller-support','E-mail de atendimento ao consumidor','email',String(d?.seller?.supportEmail||owner.supportEmail||''))+
      '</div>'+
      '<label class="check-row"><input type="checkbox" id="clube-accept-all" onchange="adminCouponCommercialDraftInput(this)"'+
      (adminCouponCommercialDraftOwner()&&adminCouponCommercialDraft.accepted?' checked':'')+'><span>'+
       'Confirmo a identidade e os contatos do vendedor; aceito a divulgação desses dados aos compradores, as regras de cancelamento e reembolso, o ressarcimento às revendas pelos descontos utilizados e a venda de pacotes mesmo antes da entrada de revendas, respeitando os direitos dos consumidores.'+
      '</span></label>'+
      '<button id="clube-commercial-release-button" class="primary" type="button" data-coupon-owner="'+esc(uid)+'" onclick="adminCouponCommercialRelease()">Ativar vendas com Pix</button>'+
      '<p class="tiny muted" role="status" id="clube-commercial-result"></p>'+
     '</div>')+'</section>';
}

function adminClubeCouponPreviewView(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const x=adminRuntime.clubePreview||{};
  const inputs=x.inputs||{};
  const value=(key,def)=>esc(inputs[key]??def);
  const fields=[
    ['orderValueCents','Pedido bruto ilustrativo (R$)','120,00'],
    ['paymentCostCents','Custo do pagamento do pacote (R$)','1,50'],
    ['variableCostCents','Custo variável por pedido (R$)','0,90'],
    ['cashbackCostCents','Cashback por pedido (R$)','0,00'],
    ['referralCostCents','Custo de indicação por pedido (R$)','0,00'],
    ['minimumContributionCents','Margem mínima por pedido (R$)','0,00']
  ];
  const rates=[
    ['feeBps','Taxa TAMÃO em pontos-base (750 = 7,5%)','0'],
    ['merchantSponsorBps','Parte da revenda (10000 = 100%)','0'],
    ['brandSponsorBps','Parte da marca patrocinadora (0 a 10000)','0']
  ];
  const d=x.data;
  return `<section class="section admin-clube-preview" aria-label="Simulador financeiro do Clube TAMÃO">
    <div class="section-head"><div><span class="section-kicker">CLUBE TAMÃO • NOVA RECEITA</span>
      <h3>Pacotes de descontos — simulação econômica</h3>
      <p>Planeje o preço e o patrocínio antes de negociar com as revendas. Não são ofertas disponíveis para compra.</p></div>
      <span class="status-pill risk">Pacotes não comercializados</span></div>
    <div class="card flat form-stack">
      <div class="input-wrap"><label for="admin-clube-packageKey">Pacote em estudo</label>
      <select class="input" id="admin-clube-packageKey">
        <option value="gas_3x5" ${(inputs.packageKey??'gas_3x5')==='gas_3x5'?'selected':''}>Gás: R$ 8,90 • 3 × R$ 5 • 180 dias</option>
        <option value="water_5x2" ${inputs.packageKey==='water_5x2'?'selected':''}>Água: R$ 4,90 • 5 × R$ 2 • 90 dias</option>
      </select></div>
      <div class="grid cards-3">${fields.map(([key,label,def])=>`
        <div class="input-wrap"><label for="admin-clube-${key}">${esc(label)}</label>
        <input class="input" inputmode="decimal" id="admin-clube-${key}"
          autocomplete="off" maxlength="11" value="${value(key,def)}"></div>`).join('')}
        ${rates.map(([key,label,def])=>`
        <div class="input-wrap"><label for="admin-clube-${key}">${esc(label)}</label>
        <input class="input" inputmode="numeric" id="admin-clube-${key}"
          autocomplete="off" maxlength="5" value="${value(key,def)}"></div>`).join('')}
      </div>
      <p class="tiny muted">Cenário inicial conservador: 0% de patrocínio e 0% de taxa incremental não comprovados. Ajuste somente para estudar contratos hipotéticos; a parcela não financiada do desconto é custo do TAMÃO. A taxa, se informada, considera o pedido descontado e não é receita garantida.</p>
      <button type="button" class="secondary" onclick="adminClubeCouponPreviewFromUi()"
        ${x.pending?'disabled':''}>${x.pending?'Conferindo…':'Simular sem vender cupons'}</button>
      ${x.error?'<div class="notice danger">'+esc(x.error)+'</div>':''}
      ${d?`<div class="merchant-kpis">
        <div class="kpi"><span class="label">Receita líquida ilustrativa do pacote</span>
          <strong>${adminMoney(d.netPackageRevenueCents)}</strong><small>Antes de financiar cupons e custos</small></div>
        <div class="kpi"><span class="label">Descontos custeados pelo TAMÃO</span>
          <strong>${adminMoney(d.totalTamaoSubsidyCents)}</strong><small>${Number(d.couponCount)} usos (100% resgatados)</small></div>
        <div class="kpi"><span class="label">Resultado conservador</span>
          <strong>${adminMoney(d.scenarioZeroIncrementalAfterMinCents)}</strong><small>Sem atribuir novas taxas à campanha</small></div>
        <div class="kpi"><span class="label">Hipótese: todos os pedidos adicionais</span>
          <strong>${adminMoney(d.scenarioAllIncrementalAfterMinCents)}</strong><small>Não é previsão de vendas</small></div>
      </div>
      <p class="tiny muted">Acordos de revendas/marcas a comprovar: ${adminMoney(d.sponsorFundingRequiredCents)}. Desconto total ofertado no rascunho: ${adminMoney(d.totalDiscountCents)}. Pedido mínimo: ${adminMoney(d.minOrderCents)}. Nenhum cupom foi emitido e nenhum pagamento foi cobrado.</p>`:''}
      <div class="notice"><strong>Antes de liberar:</strong> validar patrocinadores, orçamento por cidade e revenda, regras do consumidor, reembolso, bloqueio de cupom duplicado, liquidação e conciliação. O cenário de pedidos adicionais não é receita garantida.</div>
    </div>
  </section>`;
}

function adminGrowthBenefitPreviewView(){
  if(!['superadmin','finance'].includes(adminCurrentRole()))return '';
  const preview=adminRuntime.growthBenefitPreview||{};
  const result=preview.data;
  const fields=[
    {id:'receivedFeeCents',name:'Taxa TAMÃO comprovadamente recebida',value:'9,00'},
    {id:'existingRewardsCents',name:'Cashback e recompensas já custeadas',value:'3,60'},
    {id:'variableCostCents',name:'Reserva de custos variáveis',value:'0,90'},
    {id:'minimumContributionCents',name:'Contribuição mínima preservada',value:'3,00'},
    {id:'priorCreditsCents',name:'Créditos de indicação já concedidos à mesma rede',value:'0,00'}
  ];
  return `<section class="section admin-growth-benefit-preview" aria-label="Simulador de benefício da Rede TAMÃO">
    <div class="section-head"><div><span class="section-kicker">REDE TAMÃO • MODELO FINANCEIRO</span>
      <h3>Simular benefício por revenda indicada</h3>
      <p>Exemplo ilustrativo. Nunca gera crédito, saque, cobrança ou promessa de rendimento.</p></div>
      <span class="status-pill risk">Campanha ainda desativada</span></div>
    <div class="card flat form-stack">
      <p class="tiny muted">Informe parcelas em reais. A base será exclusivamente a taxa do TAMÃO efetivamente recebida e conciliada, não o valor do produto vendido pela revenda. A simulação não consulta uma transação real.</p>
      <div class="grid cards-3">${fields.map(item=>`
        <div class="input-wrap"><label for="admin-growth-${item.id}">${esc(item.name)} (R$)</label>
        <input class="input" inputmode="decimal" id="admin-growth-${item.id}"
          autocomplete="off" placeholder="${item.value}" value="${esc(preview.inputs?.[item.id]??item.value)}" maxlength="11"></div>
      `).join('')}</div>
      <button class="secondary" type="button" onclick="adminGrowthBenefitPreviewFromUi()"
       ${preview.pending?'disabled':''}>${preview.pending?'Conferindo premissas…':'Calcular cenário sem liberar créditos'}</button>
      ${preview.error?'<p class="notice danger">'+esc(preview.error)+'</p>':''}
      ${result?`
        <div class="merchant-kpis">
          <div class="kpi"><span class="label">Benefício ilustrativo dentro da margem</span><strong>${adminMoney(result.illustrativeBenefitCents)}</strong><small>Sujeito a comprovações futuras</small></div>
          <div class="kpi"><span class="label">Crédito realmente autorizável hoje</span><strong>${adminMoney(result.grantableCents)}</strong><small>Campanha inativa no banco</small></div>
          <div class="kpi"><span class="label">Margem remanescente após os custos</span><strong>${adminMoney(result.safeMarginRemainingCents)}</strong></div>
        </div>
        <p class="tiny muted">Exemplo: ${Number(result.shareBps)/100}% da taxa recebida, por até ${Number(result.days)} dias, teto de ${adminMoney(result.perReferredMerchantCapCents)} por empresa indicada. Nenhum valor é pago nem prometido.</p>
      `:''}
    </div></section>`;
}
function adminFinanceOverview(d){
  if(!adminRoleCanSection('finance'))return '';
  const billing=d?.merchantBilling||{};
  const metrics=billing.metrics||{};
  const reconciliation=billing.reconciliation||{};
  const whole=value=>{
    if(typeof value!=='number'&&!(typeof value==='string'&&/^\d+$/.test(value)))return null;
    const n=Number(value);
    return Number.isSafeInteger(n)&&n>=0?n:null;
  };
  const money=value=>whole(value)===null?'—':adminMoney(whole(value));
  const count=value=>whole(value)===null?'não informado':String(whole(value));
  const reviewsAvailable=Array.isArray(billing.paymentEvents)&&Array.isArray(billing.refunds);
  const pendingReviews=reviewsAvailable?billing.paymentEvents.filter(x=>x?.status==='review_required').length
    +billing.refunds.filter(x=>x?.status==='review_required').length:null;
  const overdue=whole(metrics.overdueStatementCount);
  const pending=whole(metrics.pendingPaymentCount);
  const issues=whole(reconciliation.issueCount);
  const critical=whole(reconciliation.criticalCount);
  const complete=['openStatementCents','openStatementCount','overdueStatementCents','overdueStatementCount',
    'pendingPaymentCents','pendingPaymentCount','prepaidCreditBalanceCents','prepaidAccountCount',
    'refundRecoveryOutstandingCents'].every(k=>whole(metrics[k])!==null)
    &&reviewsAvailable&&issues!==null&&critical!==null&&typeof reconciliation.healthy==='boolean';
  const attention=overdue>0||whole(metrics.overdueStatementCents)>0||pending>0||
    whole(metrics.pendingPaymentCents)>0||pendingReviews>0||issues>0||critical>0||reconciliation.healthy===false;
  const status=attention?'EXIGE ATENÇÃO':!complete?'DADOS INCOMPLETOS':'SEM ALERTAS NA CONSULTA';
  const e2e=adminBillingE2EState(d);
  const ingress=billing.paymentIngress||{};
  const pspLabel=e2e.validated?'Integração verificada':adminRuntime.providerHealth?.ok===true?'API acessível':ingress.livePspReady?'Configurado':'Pendente';
  return `<section class="section admin-finance-overview">
    <div class="section-head"><div><span class="section-kicker">POSIÇÃO FINANCEIRA</span><h2>Visão executiva</h2><p>O que o TAMÃO tem a receber, o que está em risco e a situação real do PSP. Não representa saldo bancário disponível nem lucro.</p></div><span class="status-pill ${attention||!complete?'risk':'online'}">${status}</span></div>
    ${!complete?'<div class="notice"><strong>Consulta financeira incompleta.</strong> Os campos sem evidência aparecem como — ou não informado. Não interprete ausência de dados como saldo zero ou ausência de risco.</div>':''}
    <div class="admin-exec-grid finance">
      ${adminExecutiveKpi({icon:'R$',label:'D+1 em aberto',value:money(metrics.openStatementCents),detail:count(metrics.openStatementCount)+' fechamento(s)',tone:overdue>0?'warning':'neutral'})}
      ${adminExecutiveKpi({icon:'!',label:'Vencido',value:money(metrics.overdueStatementCents),detail:count(metrics.overdueStatementCount)+' fechamento(s)',tone:overdue>0?'danger':'neutral'})}
      ${adminExecutiveKpi({icon:'↗',label:'Aguardando conferência',value:money(metrics.pendingPaymentCents),detail:count(metrics.pendingPaymentCount)+' pagamento(s)',tone:pending>0?'warning':'neutral'})}
      ${adminExecutiveKpi({icon:'C',label:'Crédito pré-pago',value:money(metrics.prepaidCreditBalanceCents),detail:count(metrics.prepaidAccountCount)+' conta(s) • obrigação operacional',tone:'neutral'})}
      ${adminExecutiveKpi({icon:'↺',label:'Refunds em revisão',value:pendingReviews===null?'—':String(pendingReviews),detail:money(metrics.refundRecoveryOutstandingCents)+' em recuperação • revisões nos registros carregados',tone:pendingReviews>0?'danger':'neutral'})}
      ${adminExecutiveKpi({icon:'PSP',label:'Mercado Pago',value:esc(pspLabel),detail:reconciliation.healthy===true&&issues===0&&critical===0?'Sem alertas de conciliação na consulta atual':'Conciliação sob observação',tone:e2e.validated?'good':adminRuntime.providerHealth?.ok===true?'money':'warning'})}
    </div>
  </section>`;
}

function adminBillingMetricsView(metrics){
  if(!metrics)return '';
  const planMix=Array.isArray(metrics.planMix)?metrics.planMix:[];
  const sla=metrics.queueSla||{};
  const buckets=metrics.pendingAgeBuckets||{};
  const oldest=metrics.oldestPendingRequestedAt
    ? new Date(metrics.oldestPendingRequestedAt).toLocaleString('pt-BR')
    : null;
  const slaBreaches=Number(sla.breachCount||0);
  return `<div class="card flat" style="margin-bottom:16px">
    <div class="section-head"><div><h3>Cockpit financeiro</h3><p>Totais exatos calculados no servidor sobre toda a base, sem depender do limite das listas abaixo.</p></div><span class="status-pill ${Number(metrics.overdueStatementCount||0)>0?'offline':'online'}">${Number(metrics.overdueStatementCount||0)>0?'ATENÇÃO':'SAUDÁVEL'}</span></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Crédito em circulação</span><strong>${adminMoney(metrics.prepaidCreditBalanceCents)}</strong><small>${Number(metrics.prepaidAccountCount||0)} conta(s) pré-paga(s)</small></div>
      <div class="kpi"><span class="label">Reservado em pedidos</span><strong>${adminMoney(metrics.prepaidCreditReservedCents)}</strong><small>disponível ${adminMoney(metrics.prepaidCreditAvailableCents)}</small></div>
      <div class="kpi"><span class="label">D+1 em aberto</span><strong>${adminMoney(metrics.openStatementCents)}</strong><small>${Number(metrics.openStatementCount||0)} fechamento(s)</small></div>
      <div class="kpi"><span class="label">Vencido</span><strong>${adminMoney(metrics.overdueStatementCents)}</strong><small>${Number(metrics.overdueStatementCount||0)} fechamento(s)</small></div>
      <div class="kpi"><span class="label">Vence em até 24h</span><strong>${adminMoney(metrics.dueWithin24hCents)}</strong><small>${Number(metrics.dueWithin24hCount||0)} fechamento(s)</small></div>
      <div class="kpi"><span class="label">Aguardando conferência</span><strong>${adminMoney(metrics.pendingPaymentCents)}</strong><small>${Number(metrics.pendingPaymentCount||0)} pagamento(s)</small></div>
      <div class="kpi"><span class="label">Recuperações de refund</span><strong>${adminMoney(metrics.refundRecoveryOutstandingCents||0)}</strong><small>${Number(metrics.refundRecoveryOutstandingCount||0)} obrigação(ões) em aberto • ${Number(sla.refundRecoveryOpenBreachCount||0)} fora de 24h</small></div>
      <div class="kpi"><span class="label">Conciliados prontos</span><strong>${Number(sla.matchedAwaitingApprovalCount||0)}</strong><small>${Number(sla.matchedApprovalBreachCount||0)} fora do SLA de ${Number(sla.matchedApprovalTargetHours||2)}h</small></div>
      <div class="kpi"><span class="label">Eventos em revisão</span><strong>${Number(sla.reviewEventCount||0)}</strong><small>${Number(sla.reviewEventBreachCount||0)} fora do SLA de ${Number(sla.eventReviewTargetHours||4)}h</small></div>
      <div class="kpi"><span class="label">SLA financeiro</span><strong>${slaBreaches}</strong><small>${slaBreaches?'item(ns) exigem prioridade':'fila dentro do prazo'}</small></div>
      <div class="kpi"><span class="label">Vendas em hold</span><strong>${Number(metrics.salesHoldCount||0)}</strong><small>de ${Number(metrics.accountCount||0)} conta(s)</small></div>
    </div>
    <div class="tiny muted" style="margin-top:10px">Pacotes a conferir: ${Number(metrics.pendingPackageCount||0)} • ${adminMoney(metrics.pendingPackageCents)} · D+1 informado: ${Number(metrics.pendingStatementPaymentCount||0)} • ${adminMoney(metrics.pendingStatementPaymentCents)} · recuperação informada: ${Number(metrics.pendingRefundRecoveryCount||0)} • ${adminMoney(metrics.pendingRefundRecoveryCents||0)}${oldest?' · solicitação pendente mais antiga: '+esc(oldest):''}</div>
    <div class="tiny muted" style="margin-top:6px">Idade da fila: &lt;1h ${Number(buckets.under1hCount||0)} · 1–4h ${Number(buckets.from1To4hCount||0)} · 4–24h ${Number(buckets.from4To24hCount||0)} · &gt;24h ${Number(buckets.over24hCount||0)} (${adminMoney(buckets.over24hCents||0)})</div>
    ${slaBreaches?`<div class="notice" style="margin-top:10px"><strong>SLA financeiro vencido.</strong><br>Priorize pagamentos já conciliados há mais de ${Number(sla.matchedApprovalTargetHours||2)}h, eventos em revisão há mais de ${Number(sla.eventReviewTargetHours||4)}h, obrigações de recuperação ainda sem tentativa de pagamento há mais de ${Number(sla.refundRecoveryOpenTargetHours||24)}h e avisos sem conciliação há mais de ${Number(sla.pendingEscalationHours||24)}h. Nenhum item é cancelado automaticamente.</div>`:''}
    ${planMix.length?`<div class="order-actions" style="margin-top:10px">${planMix.map(p=>`<span class="status-pill">${esc(p.displayName||p.planKey)}: ${Number(p.accountCount||0)} conta(s) • ${(Number(p.platformFeeBps||0)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}%</span>`).join('')}</div>`:''}
    <div class="notice" style="margin-top:10px"><strong>Leitura contábil.</strong><br>Crédito em circulação é saldo pré-pago ainda disponível para taxas; “aguardando conferência” é apenas valor informado pela revenda e não vira crédito nem quitação até aprovação administrativa.</div>
  </div>`;
}

function adminBillingReconciliationMessage(issue){
  const labels={
    account_ledger_balance_mismatch:'Saldo da conta diverge do razão de créditos.',
    account_reserved_order_mismatch:'Reserva financeira diverge dos pedidos ainda não liquidados.',
    flex_with_prepaid_credit:'Conta em Flex ainda carrega crédito ou reserva pré-paga.',
    approved_package_without_ledger_credit:'Pacote aprovado sem crédito correspondente no ledger.',
    linked_package_credit_not_approved:'Crédito de pacote ligado a uma solicitação que não está aprovada.',
    approved_statement_not_paid:'Pagamento D+1 aprovado sem fechamento marcado como pago.',
    pending_statement_terms_changed:'Aviso de pagamento está pendente, mas os termos do fechamento mudaram.',
    resolved_statement_has_open_receivable:'Fechamento resolvido ainda possui recebível aberto.',
    overdue_without_sales_hold:'Fechamento vencido ainda não gerou hold de novas vendas.',
    sales_hold_without_overdue_statement:'Hold financeiro existe sem fechamento vencido correspondente.',
    pending_payment_review_over_24h:'Aviso de pagamento sem conciliação exata aguarda ação há mais de 24 horas.',
    matched_payment_approval_sla_over_2h:'Pagamento já conciliado aguarda confirmação do Financeiro há mais de 2 horas.',
    payment_event_review_sla_over_4h:'Evento de pagamento permanece em revisão há mais de 4 horas.',
    refund_review_recovery_mismatch:'Refund ligado não possui obrigação de recuperação exata e coerente.',
    refund_provider_anchor_request_conflict:'O estorno está associado a uma cobrança, mas o pagamento identificado pelo provedor aponta para outra. Conferir antes de conciliar ou liberar valores.',
    refund_recovery_request_mismatch:'Obrigação de recuperação diverge da solicitação financeira vinculada.',
    resolved_refund_without_recovered_obligation:'Refund foi marcado como recuperado sem obrigação + pagamento aprovados.',
    recovered_obligation_refund_not_resolved:'Obrigação foi recuperada, mas o refund não foi encerrado de forma coerente.',
    refund_review_without_sales_hold:'Refund ligado está em revisão sem hold efetivo de novas vendas.',
    refund_hold_without_review:'Existe hold de refund sem refund vinculado ainda em revisão.',
    refund_recovery_open_over_24h:'Obrigação de recuperação está aberta há mais de 24 horas sem tentativa de pagamento.'
  };
  return labels[String(issue?.issueType||'')]||String(issue?.issueType||'Divergência financeira');
}

function adminBillingReconciliationView(reconciliation){
  if(!reconciliation)return '';
  const issues=Array.isArray(reconciliation.issues)?reconciliation.issues:[];
  const critical=Number(reconciliation.criticalCount||0);
  const warnings=Number(reconciliation.warningCount||0);
  const issueCount=Number(reconciliation.issueCount||0);
  const healthy=reconciliation.healthy===true&&critical===0&&warnings===0&&issueCount===0;
  const severityClass=critical>0?'offline':warnings>0?'risk':healthy?'online':'risk';
  const severityLabel=critical>0
    ?critical+' crítico(s)'+(warnings?' • '+warnings+' alerta(s)':'')
    :warnings>0?warnings+' alerta(s)'
    :healthy?'ÍNTEGRA':'Conferência necessária';
  const issueRows=issues.map(issue=>{
    const severity=String(issue.severity||'warning');
    const merchant=adminMerchantName(issue.merchantId);
    const expected=Number(issue.expectedCents||0);
    const actual=Number(issue.actualCents||0);
    const amountDiff=expected!==actual
      ? `<div class="tiny muted">Esperado: ${adminMoney(expected)} • atual: ${adminMoney(actual)}</div>`
      : '';
    const age=Number(issue.ageHours);
    return `<div class="list-row"><div><strong>${esc(adminBillingReconciliationMessage(issue))}</strong><br><small>${esc(merchant)} • ${esc(issue.entityId||'—')}${Number.isFinite(age)?' • '+age.toLocaleString('pt-BR',{maximumFractionDigits:1})+'h':''}</small>${amountDiff}</div><span class="status-pill ${severity==='critical'?'offline':'risk'}">${severity==='critical'?'CRÍTICO':'ATENÇÃO'}</span></div>`;
  }).join('');
  return `<div class="card flat" style="margin-bottom:16px">
    <div class="section-head"><div><h3>Reconciliação financeira</h3><p>Auditoria independente entre conta, ledger, reservas de pedidos, solicitações de pagamento, fechamentos D+1, refunds e obrigações de recuperação.</p></div><span class="status-pill ${severityClass}">${esc(severityLabel)}</span></div>
    <div class="tiny muted">Divergências: ${Number(reconciliation.issueCount||0)} • críticas: ${critical} • alertas: ${warnings} • pagamentos aguardando revisão há mais de 24h: ${Number(reconciliation.stalePendingReviewCount||0)} • recuperações abertas >24h: ${Number(reconciliation.refundRecoveryOpenSlaBreachCount||0)}</div>
    ${issueRows?`<div class="list" style="margin-top:10px">${issueRows}</div>`:healthy
      ?'<div class="notice success" style="margin-top:10px"><strong>Conciliação fechada.</strong><br>Nenhuma divergência encontrada entre os registros financeiros auditados.</div>'
      :'<div class="notice" style="margin-top:10px"><strong>Conferência necessária.</strong><br>A ausência de linhas na amostra não comprova conciliação íntegra. Atualize os dados e verifique os alertas.</div>'}
    ${Number(reconciliation.issueCount||0)>issues.length?`<div class="tiny muted" style="margin-top:8px">Mostrando as primeiras ${issues.length} divergências de ${Number(reconciliation.issueCount||0)}.</div>`:''}
  </div>`;
}

function adminBillingRefundReasonLabel(reason){
  return ({
    original_payment_not_found:'pagamento original não localizado no TAMÃO',
    refund_before_finance_approval:'refund chegou antes da aprovação financeira',
    refund_before_finance_approval_manual_reference:'refund antes da aprovação identificado pela referência manual da revenda',
    multiple_manual_payment_candidates:'mais de uma solicitação manual usa o mesmo identificador bancário',
    partial_refund_confirmed:'reembolso parcial confirmado pelo PSP',
    full_refund_confirmed:'reembolso total confirmado pelo PSP',
    refund_total_exceeds_original:'soma de reembolsos excede o pagamento original',
    refund_of_recovery_payment:'reembolso de um pagamento usado para quitar recuperação anterior'
  })[String(reason||'')]||String(reason||'—');
}
function adminBillingRefundCard(refund){
  const billing=adminRuntime.data?.merchantBilling||{};
  const recoveries=billing.refundRecoveries||[];
  const requests=billing.paymentRequests||[];
  const recovery=recoveries.find(x=>x.refund_id===refund.id)||null;
  const reopenedRecovery=refund.reopened_refund_recovery_id
    ?recoveries.find(x=>x.id===refund.reopened_refund_recovery_id)||null
    :null;
  const recoveryRequest=recovery?.recovery_payment_request_id
    ?requests.find(x=>x.id===recovery.recovery_payment_request_id)||null
    :null;
  const review=refund.status==='review_required';
  const linked=Boolean(refund.payment_request_id&&refund.merchant_id);
  const original=refund.original_payment_amount_cents==null
    ?null:Number(refund.original_payment_amount_cents);
  const cumulative=refund.cumulative_refunded_cents==null
    ?null:Number(refund.cumulative_refunded_cents);
  const progress=original&&cumulative!=null
    ?` • acumulado ${adminMoney(cumulative)} / ${adminMoney(original)}`
    :'';
  const persistedRecoverable=refund.recoverable_amount_cents==null
    ?null:Number(refund.recoverable_amount_cents);
  const persistedExcess=refund.excess_amount_cents==null
    ?null:Number(refund.excess_amount_cents);
  const statusLabel=({
    review_required:'REVISÃO',
    resolved_recovered:
      persistedExcess>0?'EXPOSIÇÃO RECUPERADA':'RECUPERADO',
    ignored_unrelated:'NÃO RELACIONADO',
    resolved_excess:'EXCESSO RECONHECIDO',
    resolved_preapproval:'DEVOLVIDO ANTES DA APROVAÇÃO',
    resolved_recovery_reopened:'RECUPERAÇÃO REABERTA'
  })[String(refund.status||'')]||String(refund.status||'—').toUpperCase();

  let recoveryState='';
  if(review&&linked){
    const refunded=Number(refund.amount_cents||0);
    const recoverable=Number(
      recovery?.outstanding_cents
      ??persistedRecoverable
      ??recovery?.amount_cents
      ??0
    );
    const excess=persistedExcess==null
      ?Math.max(0,refunded-recoverable)
      :persistedExcess;
    if(!recovery&&refund.match_reason==='refund_total_exceeds_original'){
      recoveryState='<div class="notice" style="margin-top:8px"><strong>Exposição original já totalmente coberta.</strong><br>Este fato do PSP permanece auditável, mas nenhum valor adicional foi convertido em dívida. O Financeiro precisa reconhecer o excesso para encerrar a revisão e liberar o hold quando não houver outra pendência.</div>';
    }else if(!recovery){
      recoveryState='<div class="notice danger" style="margin-top:8px"><strong>Obrigação de recuperação ausente.</strong><br>Este refund está ligado e ainda possui exposição econômica, mas a obrigação não apareceu. Não encerre manualmente; atualize/reconcilie o backend.</div>';
    }else if(recovery.status==='open'){
      recoveryState=`<div class="notice" style="margin-top:8px"><strong>Obrigação aberta: ${adminMoney(recoverable)}.</strong><br>A revenda precisa pagar somente a exposição recuperável. O hold permanece ativo e uma referência administrativa sozinha não resolve o caso.${excess>0?' Excesso do PSP não convertido em dívida: '+adminMoney(excess)+'.':''}</div>`;
    }else if(recovery.status==='payment_pending'){
      recoveryState=`<div class="notice risk" style="margin-top:8px"><strong>Pagamento de recuperação pendente: ${adminMoney(recoverable)}.</strong><br>${recoveryRequest?'Solicitação '+esc(recoveryRequest.id)+' está na fila financeira.':'A obrigação possui solicitação vinculada; atualize a fila para conferir.'} Aprove somente após valor exato + identificador da transação.${excess>0?' Excesso fora da obrigação: '+adminMoney(excess)+'.':''}</div>`;
    }else if(recovery.status==='recovered'){
      recoveryState=`<div class="notice success" style="margin-top:8px"><strong>Recuperação economicamente comprovada.</strong><br>O pagamento de ${adminMoney(recoverable)} foi aprovado pela autoridade financeira.${excess>0?' O excesso de '+adminMoney(excess)+' não virou dívida.':''}</div>`;
    }
  }

  const actions=review&&!linked
    ?`<div class="order-actions"><button class="ghost small" onclick="adminResolveBillingRefund('${esc(refund.id)}','dismiss-unrelated')">Marcar não relacionado</button></div>`
    :review&&linked&&refund.match_reason==='refund_total_exceeds_original'&&!recovery
      ?`<div class="order-actions"><button class="secondary small" onclick="adminResolveBillingRefund('${esc(refund.id)}','dismiss-excess')">Reconhecer excesso do PSP</button></div>`
      :'';

  return `<article class="order-card" id="admin-finance-refund-${esc(refund.id)}" tabindex="-1">
    <div class="order-head"><div><strong>${linked?esc(adminMerchantName(refund.merchant_id)):'Refund sem vínculo TAMÃO'}</strong><br><small>${esc(refund.provider||'—')} • ${esc(formatDateTime(refund.occurred_at))}</small></div><span class="status-pill ${review?'offline':'online'}">${esc(statusLabel)}</span></div>
    <div class="tiny muted">Refund: ${esc(refund.refund_reconciliation_key||'—')} • original: ${esc(refund.original_reconciliation_key||'—')}</div>
    <div class="tiny muted">Valor devolvido: ${adminMoney(refund.amount_cents)}${progress}</div>
    ${linked&&persistedRecoverable!=null&&persistedExcess!=null
      ?refund.status==='resolved_preapproval'
        ?`<div class="tiny muted">Alocação econômica: recuperável R$ 0,00 • não recuperável porque nenhum benefício foi concedido ${adminMoney(persistedExcess)} • prova ${adminMoney(persistedRecoverable+persistedExcess)} = refund</div>`
        :`<div class="tiny muted">Alocação econômica: recuperável ${adminMoney(persistedRecoverable)} • excedente não cobrável ${adminMoney(persistedExcess)} • prova ${adminMoney(persistedRecoverable+persistedExcess)} = refund</div>`
      :''}
    <div class="tiny muted">Motor: ${esc(adminBillingRefundReasonLabel(refund.match_reason))}</div>
    ${linked&&!refund.payment_event_id?`<div class="tiny muted">Âncora financeira: confirmação Pix manual exata (sem payment_event original). EndToEndId e valor foram conferidos contra a solicitação.</div>`:''}
    ${refund.status==='resolved_preapproval'?'<div class="notice success" style="margin-top:8px"><strong>Sem exposição da revenda.</strong><br>O PSP devolveu o pagamento antes da aprovação financeira. A solicitação foi cancelada automaticamente; nenhum crédito, quitação ou obrigação de recuperação foi criado.</div>':''}
    ${refund.status==='resolved_recovery_reopened'&&reopenedRecovery?`<div class="notice" style="margin-top:8px"><strong>Pagamento da recuperação foi reembolsado pelo PSP.</strong><br>A obrigação original foi reaberta sem criar uma dívida encadeada. Saldo atual: ${adminMoney(reopenedRecovery.outstanding_cents)} de ${adminMoney(reopenedRecovery.amount_cents)} originalmente alocados.</div>`:''}
    ${recovery?`<div class="tiny muted">Obrigação de recuperação: ${esc(recovery.id)} • saldo ${adminMoney(recovery.outstanding_cents)} / alocado ${adminMoney(recovery.amount_cents)} • ${esc(String(recovery.status||'—').toUpperCase())}</div>`:''}
    ${refund.resolution_reference?`<div class="tiny muted">Resolução: ${esc(refund.resolution_reference)}</div>`:''}
    ${review&&linked?'<div class="notice danger" style="margin-top:8px"><strong>Hold financeiro ativo.</strong><br>Novas vendas e novos benefícios financeiros permanecem suspensos até a recuperação comprovada.</div>':''}
    ${recoveryState}
    ${actions}
  </article>`;
}

function adminBillingProviderChargeRow(charge){
  const cancelRetry=charge.status==='cancelled'
    &&['PROVIDER_CANCEL_REQUIRED','PROVIDER_CANCEL_FAILED'].includes(String(charge.last_error_code||''));
  const retryButton=cancelRetry&&charge.payment_request_id
    ? `<br><button class="secondary small" style="margin-top:6px" onclick="adminRetryBillingProviderCancel('${esc(charge.payment_request_id)}')">Repetir cancelamento no PSP</button>`
    : '';
  const pendingNote=cancelRetry
    ? '<br><small>Cancelamento externo pendente; a cobrança local já está encerrada.</small>'
    : '';
  return `<div class="list-row"><div><strong>${esc(adminMerchantName(charge.merchant_id))}</strong><br><small>${esc(charge.provider||'—')} • correlação ${esc(charge.correlation_id||'—')}${charge.end_to_end_id?' • EndToEndId '+esc(charge.end_to_end_id):''}</small>${pendingNote}</div><div style="text-align:right"><strong>${adminMoney(charge.amount_cents)}</strong><br><span class="status-pill ${charge.status==='completed'?'online':charge.last_error_code?'offline':charge.status==='expired'||charge.status==='cancelled'?'':'risk'}">${esc(String(charge.status||'—').toUpperCase())}</span>${charge.expired_at?`<br><small>expirou ${esc(formatDateTime(charge.expired_at))}</small>`:''}${charge.last_error_code?`<br><small>${esc(charge.last_error_code)}</small>`:''}${retryButton}</div></div>`;
}


function adminBillingProviderName(value){
  const provider=String(value||'').trim().toLowerCase();
  return ({
    mercadopago:'Mercado Pago',
    pagbank:'PagBank',
    stone:'Stone',
    getnet:'Getnet',
    pagarme:'Pagar.me',
    asaas:'Asaas',
    cielo:'Cielo',
    rede:'Rede',
    woovi:'Woovi/OpenPix',
    nubank:'Nu Empresas',
    manual:'Sem integração automática'
  })[provider]||(provider||'PSP ativo');
}
function adminBillingProviderCredentialLabel(value){
  return String(value||'').trim().toLowerCase()==='mercadopago'?'Access Token':'credencial API';
}
function adminBillingE2EState(d=adminRuntime.data){
  const billing=d?.merchantBilling||{};
  const ingress=billing.paymentIngress||{};
  const active=String(ingress.activeBillingProvider||adminRuntime.providerHealth?.provider||'').trim().toLowerCase();
  if(!active)return {validated:false,event:null,provider:null};
  const events=Array.isArray(billing.paymentEvents)?billing.paymentEvents:[];
  const event=events.find(x=>String(x.provider||'').trim().toLowerCase()===active
    &&['matched_exact','applied','already_applied','refunded'].includes(String(x.status||'')))||null;
  return {validated:Boolean(event),event,provider:active};
}
function adminBillingProviderHealthNotice(h){
  if(!h)return '';
  const ok=h.ok===true;
  const provider=adminBillingProviderName(h.provider);
  const e2e=adminBillingE2EState();
  let detail='';
  if(h.provider==='mercadopago'){
    const verifiedAt=h.remoteWebhookVerifiedAt?formatDateTime(h.remoteWebhookVerifiedAt):null;
    detail='Access Token '+(h.credentialValid===true?'válido':h.credentialValid===false?'inválido':'não confirmado')
      +' • criação '+(h.chargeReady?'pronta':'não confirmada')
      +' • webhook HMAC local '+(h.receiveReady?'configurado':'não confirmado')
      +' • conta '+(h.accountBound?'vinculada':'não confirmada')
      +' • registro remoto do webhook '+(h.remoteWebhookRegistrationVerified===true?'verificado'+(verifiedAt?' em '+verifiedAt:''):'ainda não comprovado por notificação assinada');
  }else{
    detail='credencial '+(h.credentialValid===true?'válida':h.credentialValid===false?'inválida':'não confirmada')
      +' • webhook pagamento '+(h.chargeWebhookReady?'ativo':'não confirmado')
      +' • expiração '+(h.chargeExpiredWebhookReady?'ativa':'não confirmada')
      +' • refund '+(h.refundWebhookReady?'ativo':'não confirmado')
      +' • empresa '+(h.companyBound?'vinculada':'não confirmada');
  }
  if(h.reason)detail+=' • '+esc(h.reason);
  const e2eCopy=e2e.validated
    ?' • webhook financeiro real observado e conciliado'
    :' • validação transacional ainda pendente';
  return '<div class="notice '+(ok?'success':'danger')+'" style="margin-top:10px"><strong>'+(ok?'API '+provider+' validada.':'Integração '+provider+' requer atenção.')+'</strong><br>'+detail+e2eCopy+'</div>';
}

function adminMerchantPaymentAdapterLabel(status){
  return ({
    implemented:'IMPLEMENTADO',
    ready_for_credentials:'PREPARADO',
    manual_only:'MANUAL',
    planned:'PLANEJADO'
  })[String(status||'')]||String(status||'—').toUpperCase();
}
function adminMerchantPaymentVerificationLabel(value){
  return ({
    provider:'PROVEDOR',
    device:'TERMINAL',
    merchant:'MANUAL'
  })[String(value||'')]||String(value||'—').toUpperCase();
}
function adminPaymentPreflightKey(merchantId,provider){
  return String(merchantId||'')+'|'+String(provider||'').toLowerCase();
}
// V1.269 — a green preflight belongs to this actor/merchant/provider and expires.
// The backend independently revalidates all gates again before any activation.
function adminPaymentPreflightCurrent(state,merchantId,provider){
  const actor=String(adminRuntime?.session?.user?.id||'');
  const when=Date.parse(String(state?.checkedAt||''));
  const age=Date.now()-when;
  return Boolean(
    actor&&state?.checkedFor===actor&&
    state?.checkedMerchantId===String(merchantId||'')&&
    state?.checkedProvider===String(provider||'').toLowerCase()&&
    Number.isFinite(when)&&age>=0&&age<=120000
  );
}
async function adminRunMerchantPaymentPreflight(merchantId,provider,{silent=false}={}){
  const providerKey=String(provider||'').toLowerCase();
  const key=adminPaymentPreflightKey(merchantId,providerKey);
  try{
    const result=await adminInvoke({
      action:'merchant-payment-preflight',
      merchantId,
      provider:providerKey
    });
    adminRuntime.paymentPreflights[key]={
      ...result,
      checkedAt:new Date().toISOString(),
      checkedFor:String(adminRuntime?.session?.user?.id||''),
      checkedMerchantId:String(merchantId||''),
      checkedProvider:providerKey
    };
    if(!silent)render();
    return adminRuntime.paymentPreflights[key];
  }catch(error){
    adminRuntime.paymentPreflights[key]={
      ok:false,
      readyForActivation:false,
      error:String(error?.message||error),
      checkedAt:new Date().toISOString(),
      gates:[]
    };
    if(!silent)render();
    throw error;
  }
}
function adminMerchantPaymentPreflightView(merchantId,provider){
  const state=adminRuntime.paymentPreflights[adminPaymentPreflightKey(merchantId,provider)]||null;
  if(!state)return '<div class="tiny muted" style="margin-top:8px">Verificação de ativação ainda não executada nesta sessão.</div>';
  if(!adminPaymentPreflightCurrent(state,merchantId,provider))
    return '<div class="notice" style="margin-top:8px"><strong>Verificação expirada ou de outra sessão.</strong><br>Repita o checklist técnico antes de autorizar a ativação.</div>';
  const gates=Array.isArray(state.gates)?state.gates:[];
  const blocked=gates.filter(g=>g?.ok!==true);
  const rows=gates.map(g=>
    '<div class="list-row"><div><strong>'+esc(g.label||g.key||'Gate')+'</strong><br><small>'+esc(g.detail||'—')+'</small></div><span class="status-pill '+(g.ok===true?'online':'offline')+'">'+(g.ok===true?'OK':'BLOQUEADO')+'</span></div>'
  ).join('');
  const summary=state.readyForActivation===true
    ?'<div class="notice success" style="margin-top:8px"><strong>Verificação de ativação aprovada.</strong><br>Todos os requisitos obrigatórios estão atendidos. O estado será conferido novamente antes da ativação.</div>'
    :'<div class="notice danger" style="margin-top:8px"><strong>Ativação bloqueada.</strong><br>'+blocked.length+' requisito(s) ainda precisam ser resolvidos. Nenhuma configuração financeira foi alterada.</div>';
  return summary
    +'<details class="card flat" style="margin-top:8px"><summary><strong>Checklist técnico ('+(gates.length-blocked.length)+'/'+gates.length+')</strong></summary><div class="list" style="margin-top:8px">'+(rows||'<div class="tiny muted">Sem gates retornados.</div>')+'</div><div class="tiny muted" style="margin-top:8px">Verificado '+esc(adminRelativeTime(state.checkedAt))+'.</div></details>';
}

function adminMerchantPaymentAccountCard({merchant,account}){
  const provider=String(account?.provider||'').toLowerCase();
  const providerName=adminBillingProviderName(provider);
  const catalog=(adminRuntime.data?.merchantPayments?.providerCatalog||[])
    .find(x=>x.provider_key===provider)||null;
  const connected=account?.status==='active';
  const directEnabled=account?.capabilities?.directSalePaymentsEnabled===true;
  const canValidate=account?.capabilities?.canValidateProviderTransactions===true;
  const e2eValidated=account?.capabilities?.e2eValidated===true;
  const homologated=connected&&directEnabled&&canValidate&&e2eValidated;
  const pilotActive=connected&&directEnabled&&canValidate&&!e2eValidated;
  const inconsistent=connected&&directEnabled&&!canValidate;
  const globalEnabled=adminRuntime.data?.merchantPayments?.globalDirectPaymentsEnabled===true;
  const accountRef=String(account?.provider_account_id||'');
  const safeAccountRef=accountRef?('•••• '+accountRef.slice(-6)):'—';
  const adapterImplemented=catalog?.adapter_status==='implemented';
  const statusLabel=!connected
    ?String(account?.status||'NÃO CONECTADO').toUpperCase()
    :homologated?'INTEGRAÇÃO VERIFICADA'
      :pilotActive?'AUTOMAÇÃO ATIVA'
        :inconsistent?'INCONSISTENTE'
          :adapterImplemented?'PRONTO PARA ATIVAR':'CONECTADO';
  const statusClass=homologated&&globalEnabled?'online':inconsistent?'offline':connected?'risk':'';
  let notice='';
  if(!connected){
    notice='<div class="notice" style="margin-top:8px">A conexão deste provedor não está ativa.</div>';
  }else if(homologated){
    notice='<div class="notice success" style="margin-top:8px"><strong>Integração de pagamento verificada.</strong><br>Já existe evidência transacional confirmada pelo provedor/terminal para esta revenda. O dinheiro continua indo diretamente para a revenda.</div>';
  }else if(pilotActive){
    notice='<div class="notice" style="margin-top:8px"><strong>Confirmação automática ativa.</strong><br>A integração está liberada e aguarda a primeira transação liquidada para registrar a verificação operacional do provedor/terminal.</div>';
  }else if(inconsistent){
    notice='<div class="notice danger" style="margin-top:8px"><strong>Estado inconsistente.</strong><br>A capability de pagamento direto está ativa sem autoridade de validação do provedor. Suspenda a automação e revise a integração.</div>';
  }else if(adapterImplemented){
    notice='<div class="notice" style="margin-top:8px"><strong>Conta conectada, automação ainda desativada.</strong><br>Execute a verificação de ativação e habilite a confirmação automática quando todos os requisitos estiverem atendidos.</div>';
  }else{
    notice='<div class="notice" style="margin-top:8px"><strong>Conta conectada; automação ainda indisponível para este provedor.</strong><br>A revenda pode continuar usando a forma de recebimento cadastrada enquanto a confirmação automática não estiver disponível.</div>';
  }
  const directActive=homologated||pilotActive||inconsistent;
  const preflight=adminRuntime.paymentPreflights[adminPaymentPreflightKey(merchant.id,provider)]||null;
  const preflightReady=preflight?.readyForActivation===true
    &&adminPaymentPreflightCurrent(preflight,merchant.id,provider);
  const action=connected&&adapterImplemented
    ?directActive
      ?'<div class="order-actions"><button class="danger-btn small" onclick="adminSetMerchantPaymentCapability(\''+esc(merchant.id)+'\',\''+esc(provider)+'\',false)">Suspender confirmação automática</button></div>'
      :'<div class="order-actions"><button class="secondary small" onclick="adminRunMerchantPaymentPreflight(\''+esc(merchant.id)+'\',\''+esc(provider)+'\').catch(e=>toast(String(e?.message||e)))">Verificar ativação</button><button class="primary small" '+(preflightReady?'':'disabled title="Conclua a verificação antes da ativação"')+' onclick="adminSetMerchantPaymentCapability(\''+esc(merchant.id)+'\',\''+esc(provider)+'\',true)">'+(e2eValidated?'Reativar confirmação automática':'Ativar confirmação automática')+'</button></div>'
    :'';
  return '<article class="order-card">'
    +'<div class="order-head"><div><div class="order-id">'+esc(merchant?.name||merchant?.id||'Revenda')+'</div><div class="tiny muted">'+esc(providerName)+' • conta '+esc(safeAccountRef)+'</div></div><span class="status-pill '+statusClass+'">'+esc(statusLabel)+'</span></div>'
    +notice
    +'<div class="tiny muted" style="margin-top:8px">Verificação: <strong>'+esc(adminMerchantPaymentVerificationLabel(account?.verification_level||catalog?.verification_level))+'</strong> • adaptador: '+esc(adminMerchantPaymentAdapterLabel(catalog?.adapter_status))+' • validação do provedor: <strong>'+(canValidate?'ATIVA':'BLOQUEADA')+'</strong> • integração verificada: <strong>'+(e2eValidated?'VALIDADA':'PENDENTE')+'</strong> • controle global: <strong>'+(globalEnabled?'ATIVO':'DESATIVADO')+'</strong>'+(account?.connected_at?' • desde '+esc(formatDateTime(account.connected_at)):'')+'</div>'
    +(!directActive&&connected&&adapterImplemented?adminMerchantPaymentPreflightView(merchant.id,provider):'')
    +action
    +'</article>';
}
function adminMerchantPaymentProviderCatalog(d){
  const providers=(d.merchantPayments?.providerCatalog||[]).filter(x=>x.provider_key!=='manual');
  if(!providers.length)return '';
  return '<div class="admin-entity-grid admin-provider-catalog">'
    +providers.map(provider=>{
      const implemented=provider.adapter_status==='implemented';
      const prepared=provider.adapter_status==='ready_for_credentials';
      const cls=implemented?'online':prepared?'risk':'';
      return '<article class="card flat"><div class="order-head"><div><strong>'+esc(provider.display_name)+'</strong><br><small>'+esc(adminMerchantPaymentVerificationLabel(provider.verification_level))+' • '+esc(String(provider.connection_mode||'').toUpperCase())+'</small></div><span class="status-pill '+cls+'">'+esc(adminMerchantPaymentAdapterLabel(provider.adapter_status))+'</span></div><div class="tiny muted">Métodos: '+esc((provider.supported_methods||[]).join(' • ')||'—')+'</div></article>';
    }).join('')
    +'</div>';
}
function adminMerchantDeclaredPspRadar(d){
  const routes=Array.isArray(d.merchantPayments?.routes)?d.merchantPayments.routes:[];
  const catalog=Array.isArray(d.merchantPayments?.providerCatalog)?d.merchantPayments.providerCatalog:[];
  const declared=routes.filter(route=>
    route?.active===true
    &&route?.provider!=='manual'
    &&route?.verification_mode==='merchant_confirmed'
    &&(
      route?.metadata?.merchantDeclaredProvider===true
      ||(route?.connection_id==null&&route?.channel==='external')
    )
  );
  if(!declared.length){
    return '<div class="card flat" style="margin-top:12px"><div class="order-head"><div><strong>Demanda real por PSP</strong><br><small>Nenhuma revenda declarou um provedor externo em uso manual ainda.</small></div><span class="status-pill">0 DECLARAÇÕES</span></div><div class="tiny muted" style="margin-top:8px">Quando uma revenda marcar “Eu uso este PSP”, ela aparecerá aqui sem expor credenciais nem movimentar dinheiro.</div></div>';
  }
  const groups=new Map();
  for(const route of declared){
    const key=String(route.provider||'').toLowerCase();
    if(!groups.has(key))groups.set(key,{provider:key,merchantMethods:new Map(),routes:0});
    const group=groups.get(key);
    group.routes++;
    const merchantId=String(route.merchant_id||'');
    if(!group.merchantMethods.has(merchantId))group.merchantMethods.set(merchantId,new Set());
    group.merchantMethods.get(merchantId).add(String(route.payment_method||'').toLowerCase());
  }
  const ranked=[...groups.values()].sort((a,b)=>
    b.merchantMethods.size-a.merchantMethods.size
    ||b.routes-a.routes
    ||a.provider.localeCompare(b.provider,'pt-BR')
  );
  const cards=ranked.map(group=>{
    const definition=catalog.find(x=>x.provider_key===group.provider)||null;
    const providerName=definition?.display_name||adminBillingProviderName(group.provider);
    const adapter=adminMerchantPaymentAdapterLabel(definition?.adapter_status);
    const merchants=[...group.merchantMethods.entries()].map(([merchantId,methods])=>{
      const methodLabel=[...methods].map(method=>adminPaymentMethodLabel(method)).join(' • ');
      return '<div class="list-row"><span>'+esc(adminMerchantName(merchantId))+'</span><small>'+esc(methodLabel||'manual')+'</small></div>';
    }).join('');
    return '<article class="card flat"><div class="order-head"><div><strong>'+esc(providerName)+'</strong><br><small>Uso declarado pelas revendas</small></div><span class="status-pill risk">'+group.merchantMethods.size+' REVENDA'+(group.merchantMethods.size===1?'':'S')+'</span></div>'
      +'<div class="tiny muted" style="margin-top:8px">Adaptador: <strong>'+esc(adapter)+'</strong> • confirmação atual: <strong>MANUAL</strong> • credenciais: <strong>NÃO COLETADAS</strong></div>'
      +'<div class="list" style="margin-top:8px">'+merchants+'</div></article>';
  }).join('');
  const totalMerchants=new Set(declared.map(route=>String(route.merchant_id||''))).size;
  return '<div class="section-head" style="margin-top:14px"><div><span class="section-kicker">DEMANDA OBSERVADA</span><h3>PSPs realmente usados pelas revendas</h3><p>Este radar nasce das rotas manuais externas configuradas pela própria revenda. Use-o para priorizar integrações automáticas onde existe demanda real, sem exigir troca de provedor.</p></div><span class="status-pill risk">'+totalMerchants+' REVENDA'+(totalMerchants===1?'':'S')+'</span></div>'
    +'<div class="notice"><strong>Sinal de produto, não prova financeira.</strong><br>Essas declarações dizem qual PSP a revenda usa; não confirmam pagamento e nunca liberam checkout automático.</div>'
    +'<div class="admin-entity-grid">'+cards+'</div>';
}
function adminMerchantPspHomologationQueue(d){
  const catalog=(d.merchantPayments?.providerCatalog||[]).filter(x=>x.provider_key!=='manual');
  const routes=Array.isArray(d.merchantPayments?.routes)?d.merchantPayments.routes:[];
  const merchants=Array.isArray(d.merchants)?d.merchants:[];
  if(!catalog.length)return '';

  const declaredByProvider=new Map();
  for(const route of routes){
    if(
      route?.active!==true
      ||route?.provider==='manual'
      ||route?.verification_mode!=='merchant_confirmed'
      ||route?.connection_id!=null
      ||route?.channel!=='external'
    )continue;
    const provider=String(route.provider||'').toLowerCase();
    if(!declaredByProvider.has(provider))declaredByProvider.set(provider,new Set());
    declaredByProvider.get(provider).add(String(route.merchant_id||''));
  }

  const accountsByProvider=new Map();
  for(const merchant of merchants){
    for(const account of merchant.paymentAccounts||[]){
      const provider=String(account?.provider||'').toLowerCase();
      if(!provider)continue;
      if(!accountsByProvider.has(provider))accountsByProvider.set(provider,[]);
      accountsByProvider.get(provider).push({merchant,account});
    }
  }

  const models=catalog.map(definition=>{
    const provider=String(definition.provider_key||'').toLowerCase();
    const declaredMerchants=declaredByProvider.get(provider)?.size||0;
    const accountRows=accountsByProvider.get(provider)||[];
    const activeRows=accountRows.filter(row=>row.account?.status==='active');
    const homologatedRows=activeRows.filter(row=>
      row.account?.capabilities?.directSalePaymentsEnabled===true
      &&row.account?.capabilities?.canValidateProviderTransactions===true
      &&row.account?.capabilities?.e2eValidated===true
    );
    const pilotRows=activeRows.filter(row=>
      row.account?.capabilities?.directSalePaymentsEnabled===true
      &&row.account?.capabilities?.canValidateProviderTransactions===true
      &&row.account?.capabilities?.e2eValidated!==true
    );
    const inconsistentRows=activeRows.filter(row=>
      row.account?.capabilities?.directSalePaymentsEnabled===true
      &&row.account?.capabilities?.canValidateProviderTransactions!==true
    );
    const adapterStatus=String(definition.adapter_status||'planned');
    const implemented=adapterStatus==='implemented';
    const prepared=adapterStatus==='ready_for_credentials';
    const manualOnly=adapterStatus==='manual_only'||definition.connection_mode==='manual';

    let stage='PLANEJADO';
    let stageClass='';
    let nextAction='Planejar conector somente quando houver demanda observada.';
    if(inconsistentRows.length){
      stage='AÇÃO IMEDIATA';
      stageClass='offline';
      nextAction='Suspender a configuração inconsistente e repetir a verificação da integração.';
    }else if(homologatedRows.length){
      stage='INTEGRAÇÃO VERIFICADA';
      stageClass='online';
      nextAction='Monitorar saúde da integração, webhooks/lookups e conciliação.';
    }else if(pilotRows.length){
      stage='AUTOMAÇÃO ATIVA';
      stageClass='risk';
      nextAction='Acompanhar a primeira transação até liquidação; a evidência do provedor marcará a integração como verificada.';
    }else if(activeRows.length&&implemented){
      stage='PRONTO PARA ATIVAR';
      stageClass='risk';
      nextAction='Ativar confirmação automática; a primeira venda liquidada deve produzir a evidência transacional necessária para verificar a integração.';
    }else if(activeRows.length){
      stage='CONECTADO';
      stageClass='risk';
      nextAction='Concluir o adaptador do provedor e depois validar uma transação.';
    }else if(implemented){
      stage='IMPLEMENTADO';
      stageClass='risk';
      nextAction='Conectar a conta da revenda e executar a validação transacional.';
    }else if(prepared){
      stage='PREPARADO';
      nextAction='Finalizar credenciais/OAuth/terminal e implementar validação transacional.';
    }else if(manualOnly){
      stage='MANUAL';
      nextAction='Manter confirmação manual até existir integração oficial adequada.';
    }

    let priority='P3';
    let priorityOrder=3;
    if(inconsistentRows.length||pilotRows.length||activeRows.length&&implemented&&!homologatedRows.length){
      priority='P0';
      priorityOrder=0;
    }else if(declaredMerchants>=2){
      priority='P0';
      priorityOrder=0;
    }else if(declaredMerchants===1){
      priority='P1';
      priorityOrder=1;
    }else if(implemented){
      priority='P2';
      priorityOrder=2;
    }

    return {
      provider,
      displayName:definition.display_name||adminBillingProviderName(provider),
      definition,
      declaredMerchants,
      activeAccounts:activeRows.length,
      homologatedAccounts:homologatedRows.length,
      pilotAccounts:pilotRows.length,
      inconsistentAccounts:inconsistentRows.length,
      stage,
      stageClass,
      nextAction,
      priority,
      priorityOrder
    };
  }).sort((a,b)=>
    a.priorityOrder-b.priorityOrder
    ||b.inconsistentAccounts-a.inconsistentAccounts
    ||b.declaredMerchants-a.declaredMerchants
    ||b.activeAccounts-a.activeAccounts
    ||Number(a.definition.sort_order||999)-Number(b.definition.sort_order||999)
  );

  const cards=models.map(model=>{
    const demand=model.declaredMerchants
      ?model.declaredMerchants+' revenda'+(model.declaredMerchants===1?'':'s')+' declarou uso'
      :'sem demanda declarada';
    const accountSummary=model.activeAccounts
      ?model.activeAccounts+' conta'+(model.activeAccounts===1?'':'s')+' ativa'+(model.activeAccounts===1?'':'s')
      :'nenhuma conta conectada';
    const proof=model.homologatedAccounts
      ?model.homologatedAccounts+' verificada'+(model.homologatedAccounts===1?'':'s')
      :model.pilotAccounts
        ?model.pilotAccounts+' conta'+(model.pilotAccounts===1?'':'s')+' com automação ativa aguardando validação'
        :'0 verificadas';
    return '<article class="card flat">'
      +'<div class="order-head"><div><strong>'+esc(model.displayName)+'</strong><br><small>'+esc(demand)+' • '+esc(accountSummary)+'</small></div><div style="text-align:right"><span class="status-pill '+model.stageClass+'">'+esc(model.stage)+'</span><br><small>'+esc(model.priority)+'</small></div></div>'
      +'<div class="tiny muted" style="margin-top:8px">Adaptador: <strong>'+esc(adminMerchantPaymentAdapterLabel(model.definition.adapter_status))+'</strong> • modo: <strong>'+esc(String(model.definition.connection_mode||'—').toUpperCase())+'</strong> • '+esc(proof)+'</div>'
      +(model.inconsistentAccounts?'<div class="notice danger" style="margin-top:8px"><strong>'+model.inconsistentAccounts+' inconsistência'+(model.inconsistentAccounts===1?'':'s')+'.</strong><br>Pagamento direto não pode permanecer habilitado sem validação do provedor.</div>':'')
      +'<div class="notice" style="margin-top:8px"><strong>Próxima ação:</strong><br>'+esc(model.nextAction)+'</div>'
      +'</article>';
  }).join('');

  const p0=models.filter(x=>x.priority==='P0').length;
  const observed=models.filter(x=>x.declaredMerchants>0).length;
  return '<div class="section-head" style="margin-top:16px"><div><span class="section-kicker">INTEGRAÇÕES MULTI-PSP</span><h3>Fila técnica de provedores</h3><p>Prioridade calculada por risco operacional, contas prontas para validação transacional e demanda declarada. Sem demanda, o TAMÃO não força integração nem troca de PSP.</p></div><span class="status-pill '+(p0?'risk':'')+'">'+p0+' P0 • '+observed+' COM DEMANDA</span></div>'
    +'<div class="notice"><strong>Regra de autoridade.</strong><br>Conectar uma conta não significa validar a integração. O status de integração verificada só aparece após uma venda liquidada gerar evidência confirmada pelo provedor/terminal. O dinheiro continua pertencendo à revenda.</div>'
    +'<div class="admin-entity-grid">'+cards+'</div>';
}

function adminMerchantPilotIssueLabel(code){
  return ({
    PROVIDER_CHECKOUT_OUTCOME_UNKNOWN:'resultado remoto desconhecido',
    PROVIDER_CHECKOUT_RESPONSE_MISMATCH:'resposta divergente do PSP',
    PROVIDER_CHECKOUT_COMMIT_FAILED:'checkout remoto não consolidado localmente',
    PROVIDER_CHECKOUT_REJECTED:'PSP rejeitou a criação do checkout',
    LOCAL_CHECKOUT_PREPARATION_FAILED:'falha local antes do checkout'
  })[String(code||'')]||String(code||'sem erro registrado').replaceAll('_',' ').toLowerCase();
}
function adminMerchantPspPilotCenter(d){
  const attempts=(d.merchantPayments?.attempts||[]).filter(x=>x?.pilot_guard===true);
  const verifications=(d.merchantPayments?.verifications||[]).filter(x=>x?.status==='verified');
  const merchants=Array.isArray(d.merchants)?d.merchants:[];
  const orderById=new Map((d.controlOrders||[]).map(x=>[String(x.id),x]));
  const merchantById=new Map(merchants.map(x=>[String(x.id),x]));
  const accountByKey=new Map();
  const attemptByKey=new Map();
  const verificationByAttempt=new Map();

  for(const merchant of merchants){
    for(const account of merchant.paymentAccounts||[]){
      const provider=String(account?.provider||'').toLowerCase();
      if(!provider)continue;
      accountByKey.set(String(merchant.id)+'|'+provider,{merchant,account});
    }
  }
  for(const attempt of attempts){
    const key=String(attempt.merchant_id||'')+'|'+String(attempt.provider||'').toLowerCase();
    if(!attemptByKey.has(key))attemptByKey.set(key,[]);
    attemptByKey.get(key).push(attempt);
  }
  for(const rows of attemptByKey.values()){
    rows.sort((a,b)=>Date.parse(b.created_at||b.updated_at||0)-Date.parse(a.created_at||a.updated_at||0));
  }
  for(const verification of verifications){
    if(!verification.payment_attempt_id)continue;
    const key=String(verification.payment_attempt_id);
    const current=verificationByAttempt.get(key);
    if(!current||Date.parse(verification.verified_at||verification.created_at||0)>Date.parse(current.verified_at||current.created_at||0)){
      verificationByAttempt.set(key,verification);
    }
  }

  const keys=new Set(attemptByKey.keys());
  for(const [key,row] of accountByKey){
    const account=row.account||{};
    const caps=account.capabilities||{};
    if(
      account.status==='active'
      &&caps.canValidateProviderTransactions===true
      &&(caps.directSalePaymentsEnabled===true||caps.e2eValidated===true)
    )keys.add(key);
  }

  const LIVE=new Set(['preparing','checkout_ready','pending','approved','review_required']);
  const models=[...keys].map(key=>{
    const [merchantId,provider]=key.split('|');
    const accountRow=accountByKey.get(key)||{};
    const merchant=accountRow.merchant||merchantById.get(merchantId)||{id:merchantId,name:adminMerchantName(merchantId)};
    const account=accountRow.account||null;
    const allAttempts=attemptByKey.get(key)||[];
    const liveAttempt=allAttempts.find(x=>LIVE.has(String(x.status||'')))||null;
    const latestAttempt=liveAttempt||allAttempts[0]||null;
    const verification=latestAttempt?verificationByAttempt.get(String(latestAttempt.id))||null:null;
    const caps=account?.capabilities||{};
    const e2eValidated=caps.e2eValidated===true||Boolean(verification);
    const directEnabled=caps.directSalePaymentsEnabled===true;
    const canValidate=caps.canValidateProviderTransactions===true;
    const status=String(latestAttempt?.status||'');

    let stage='AGUARDA 1ª VENDA';
    let stageClass='risk';
    let order=2;
    let nextAction='Aguardar a primeira transação validável; somente uma transação automática pendente poderá permanecer ativa neste PSP.';
    if(status==='review_required'){
      stage='REVISÃO';
      stageClass='offline';
      order=0;
      nextAction='Não libere nova tentativa. Suspenda a automação e confira o PSP até determinar o resultado real.';
    }else if(e2eValidated){
      stage='INTEGRAÇÃO VERIFICADA';
      stageClass='online';
      order=3;
      nextAction='Evidência transacional registrada. A integração está verificada para operação automática.';
    }else if(status==='approved'){
      stage='AGUARDA LIQUIDAÇÃO';
      stageClass='risk';
      order=1;
      nextAction='O PSP aprovou a transação; aguarde entrega/liquidação para concluir a verificação da integração.';
    }else if(liveAttempt){
      stage='VALIDAÇÃO EM CURSO';
      stageClass='risk';
      order=1;
      nextAction='Acompanhe esta transação até resultado terminal ou liquidação. Outra ordem automática do mesmo PSP permanece bloqueada.';
    }else if(latestAttempt){
      stage='VALIDAÇÃO ENCERRADA';
      stageClass='';
      order=4;
      nextAction=directEnabled&&canValidate
        ?'A tentativa anterior encerrou sem evidência conclusiva; uma nova transação poderá iniciar outra validação.'
        :'Automação suspensa ou indisponível; mantenha confirmação manual até nova decisão.';
    }

    const anchor=stage==='INTEGRAÇÃO VERIFICADA'
      ?caps.e2eValidatedAt||verification?.verified_at||verification?.created_at||latestAttempt?.updated_at
      :status==='review_required'
        ?latestAttempt?.last_error_at||latestAttempt?.updated_at||latestAttempt?.created_at
        :latestAttempt?.created_at||account?.updated_at||account?.connected_at;
    return {
      key,merchantId,provider,merchant,account,attempt:latestAttempt,verification,
      e2eValidated,directEnabled,canValidate,stage,stageClass,order,nextAction,anchor
    };
  }).sort((a,b)=>
    a.order-b.order
    ||Date.parse(a.anchor||0)-Date.parse(b.anchor||0)
    ||String(a.merchant?.name||'').localeCompare(String(b.merchant?.name||''))
  );

  const review=models.filter(x=>x.stage==='REVISÃO').length;
  const inFlight=models.filter(x=>['VALIDAÇÃO EM CURSO','AGUARDA LIQUIDAÇÃO'].includes(x.stage)).length;
  const waiting=models.filter(x=>x.stage==='AGUARDA 1ª VENDA').length;
  const validated=models.filter(x=>x.stage==='INTEGRAÇÃO VERIFICADA').length;
  const active=models.filter(x=>x.order<4);
  const readOnly=adminCurrentRole()==='readonly';

  const cards=active.map(model=>{
    const attempt=model.attempt;
    const orderRow=attempt?orderById.get(String(attempt.order_id)):null;
    const providerRef=attempt?.provider_payment_id||attempt?.provider_order_id||'';
    const maskedRef=providerRef?'•••• '+String(providerRef).slice(-8):'sem ID externo';
    const errorCode=String(attempt?.last_error_code||'');
    const paymentLine=attempt
      ?(orderRow?.public_code||String(attempt.order_id||'').slice(0,8))
        +' • '+adminPaymentMethodLabel(attempt.payment_method_snapshot||orderRow?.payment_method)
        +' • '+adminMoney(attempt.amount_cents)
      :'nenhuma tentativa criada';
    const detail=attempt
      ?'tentativa '+String(attempt.id||'').slice(0,8)
        +' • '+adminRelativeTime(attempt.created_at)
        +' • '+maskedRef
      :(model.account?.connected_at?'conta conectada '+adminRelativeTime(model.account.connected_at):'conta pronta para ativação');
    const reviewNotice=model.stage==='REVISÃO'
      ?'<div class="notice danger" style="margin-top:8px"><strong>Validação automática bloqueada por segurança.</strong><br>'+esc(adminMerchantPilotIssueLabel(errorCode))+(errorCode?' • '+esc(errorCode):'')+'. O TAMÃO não deve criar uma segunda cobrança automática até existir prova do resultado.</div>'
      :model.stage==='INTEGRAÇÃO VERIFICADA'
        ?'<div class="notice success" style="margin-top:8px"><strong>Integração verificada.</strong><br>'+(model.verification?'Evidência '+esc(adminMerchantPaymentVerificationLabel(model.verification.verification_level))+' em '+esc(formatDateTime(model.verification.verified_at||model.verification.created_at))+'.':'Conta promovida por evidência transacional persistida.')+'</div>'
        :'';
    const canSuspend=!readOnly&&model.directEnabled&&model.canValidate&&!model.e2eValidated;
    return '<article class="card flat">'
      +'<div class="order-head"><div><strong>'+esc(model.merchant?.name||adminMerchantName(model.merchantId))+' • '+esc(adminBillingProviderName(model.provider))+'</strong><br><small>'+esc(paymentLine)+'</small></div><span class="status-pill '+model.stageClass+'">'+esc(model.stage)+'</span></div>'
      +'<div class="tiny muted" style="margin-top:8px">'+esc(detail)+(model.anchor?' • '+esc(adminRelativeTime(model.anchor)):'' )+'</div>'
      +(attempt?.provider_status?'<div class="tiny muted">Status PSP: <strong>'+esc(String(attempt.provider_status).toUpperCase())+'</strong> • nível '+esc(adminMerchantPaymentVerificationLabel(attempt.verification_level))+'</div>':'')
      +reviewNotice
      +'<div class="notice" style="margin-top:8px"><strong>Próxima ação:</strong><br>'+esc(model.nextAction)+'</div>'
      +'<div class="order-actions">'
      +(attempt?.order_id?'<button class="secondary small" onclick="adminOpenEntity(\'order\',\''+esc(attempt.order_id)+'\')">Abrir pedido</button>':'')
      +'<button class="ghost small" onclick="adminOpenEntity(\'merchant\',\''+esc(model.merchantId)+'\')">Revenda 360°</button>'
      +(canSuspend?'<button class="danger-btn small" onclick="adminSetMerchantPaymentCapability(\''+esc(model.merchantId)+'\',\''+esc(model.provider)+'\',false)">Suspender automação</button>':'')
      +'</div></article>';
  }).join('');

  const recentClosed=models.filter(x=>x.order===4).slice(0,20);
  return '<div class="section-head" style="margin-top:16px"><div><span class="section-kicker">PAGAMENTOS AUTOMÁTICOS</span><h3>Central de validação transacional</h3><p>Antes da primeira evidência transacional conclusiva, cada revenda pode manter somente uma transação automática pendente por PSP. Resultado ambíguo permanece bloqueado até investigação; não existe atalho para forçar validação.</p></div><span class="status-pill '+(review?'offline':inFlight?'risk':'online')+'">'+review+' REVISÃO • '+inFlight+' EM CURSO</span></div>'
    +'<div class="merchant-kpis" style="margin-bottom:12px">'
    +'<div class="kpi"><span class="label">Em revisão</span><strong>'+review+'</strong><small>fail-closed</small></div>'
    +'<div class="kpi"><span class="label">Validações em curso</span><strong>'+inFlight+'</strong><small>1 por revenda/PSP</small></div>'
    +'<div class="kpi"><span class="label">Aguardando 1ª venda</span><strong>'+waiting+'</strong></div>'
    +'<div class="kpi"><span class="label">Integrações verificadas</span><strong>'+validated+'</strong><small>prova real</small></div>'
    +'</div>'
    +'<div class="notice"><strong>Autoridade financeira preservada.</strong><br>Esta central observa e pode suspender automação, mas não aprova pagamento, não altera evidência e não transforma manualmente uma integração em verificada.</div>'
    +(cards?'<div class="admin-entity-grid" style="margin-top:12px">'+cards+'</div>':'<div class="empty card" style="margin-top:12px">Nenhuma conta está em ativação, revisão ou validação transacional neste momento.</div>')
    +(recentClosed.length?'<details class="card flat" style="margin-top:12px"><summary><strong>Validações encerradas recentemente ('+recentClosed.length+')</strong></summary><div class="list" style="margin-top:10px">'+recentClosed.map(model=>{const a=model.attempt;return '<div class="list-row"><div><strong>'+esc(model.merchant?.name||adminMerchantName(model.merchantId))+' • '+esc(adminBillingProviderName(model.provider))+'</strong><br><small>'+esc(a?.status||'—')+' • '+esc(a?.last_error_code||'sem erro')+'</small></div><small>'+esc(a?.updated_at?formatDateTime(a.updated_at):'—')+'</small></div>';}).join('')+'</div></details>':'');
}


/* V1.182 — sale proceeds belong to merchants; review candidates are not
   verified refund debts and never authorize an automatic refund. */

/* V1.183 — age is derived from trustworthy recorded timestamps, never from a
   promised banking SLA. The alert is recomputed on each dashboard refresh. */
function adminInterruptedSalePaymentUrgency(row,now=Date.now()){
  const kind=String(row?.kind||'');
  if(kind==='refunded')return {level:'done',rank:4,label:'Reembolso registrado',anchor:null};
  if(kind==='conflicting')return {level:'critical',rank:0,label:'Divergência de registros — conferir já',anchor:null};
  const attempt=row?.attempt||{};
  const anchorRaw=kind==='approved'?attempt.approved_at
    :kind==='review'?attempt.last_error_at||attempt.updated_at||attempt.created_at:null;
  const ms=typeof anchorRaw==='string'&&/^20\d\d-\d\d-\d\dT/.test(anchorRaw)?Date.parse(anchorRaw):NaN;
  if(!Number.isFinite(now)||!Number.isFinite(ms)||ms<Date.UTC(2020,0,1)||ms>now+5*60000){
    return {level:'unknown',rank:3,label:'Horário da pendência não comprovado',anchor:null};
  }
  const hours=(now-ms)/3600000;
  const basis=kind==='approved'?'desde a aprovação':'desde a última atualização conhecida';
  if(hours>=24)return {level:'critical',rank:0,label:'Mais de 24h '+basis+' — prioridade de conferência',anchor:ms};
  if(hours>=4)return {level:'warning',rank:1,label:'Mais de 4h '+basis+' — conferir',anchor:ms};
  return {level:'recent',rank:2,label:'Atualização recente — em acompanhamento',anchor:ms};
}
function adminSetSaleRefundFilter(value){
  const filter=String(value||'');
  if(!['all','critical','approved','review'].includes(filter))return;
  if(!['superadmin','finance','readonly'].includes(adminCurrentRole()))return;
  adminRuntime.saleRefundFilter=filter;
  render();
}

/* V1.185: a historical snapshot is not live PSP reconciliation.
   Never present its unresolved flags as current once evidence is old. */
function adminSalePaymentHistoryIsFresh(history,now=Date.now()){
  if(!history||history.started!==true)return true;
  if(!history.checkedAt)return false; // Missing proof of consultation is not fresh evidence.
  const ms=Date.parse(String(history.checkedAt));
  return Number.isFinite(ms)&&Number.isFinite(now)&&ms<=now+5*60*1000
    &&ms>=now-10*60*1000;
}

function adminInterruptedSalePaymentRows(d){
  const payments=d?.merchantPayments||{};
  const history=adminRuntime.salePaymentHistory||{};
  const fresh=adminSalePaymentHistoryIsFresh(history);
  const archived=fresh?history:{attempts:[],interruptedOrders:[]};
  // Freshly polled records are authoritative over the older on-demand snapshot.
  const orders=new Map([...archived.interruptedOrders||[],...payments.interruptedOrders||[],...(d?.controlOrders||[])]
    .filter(row=>row&&typeof row.id==='string').map(row=>[String(row.id),row]));
  const attempts=[...new Map([...archived.attempts||[],...payments.attempts||[]]
    .filter(row=>row&&typeof row.id==='string').map(row=>[String(row.id),row])).values()];
  const rows=[];
  for(const attempt of attempts){
    const order=orders.get(String(attempt?.order_id||''));
    if(!order||!['CANCELLED','REASSIGNING'].includes(String(order.status||'')))continue;
    const status=String(attempt?.status||'');
    let kind='';
    let priority=4;
    if(status==='approved'&&attempt.refunded_at){
      kind='conflicting';priority=0;
    }else if(status==='approved'){
      kind='approved';priority=1;
    }else if(status==='review_required'){
      kind='review';priority=2;
    }else if(status==='refunded'){
      kind='refunded';priority=3;
    }
    if(kind)rows.push({order,attempt,kind,priority});
  }
  return rows.sort((a,b)=>{
    const ua=adminInterruptedSalePaymentUrgency(a);
    const ub=adminInterruptedSalePaymentUrgency(b);
    return ua.rank-ub.rank||a.priority-b.priority
      ||(ua.anchor??Number.POSITIVE_INFINITY)-(ub.anchor??Number.POSITIVE_INFINITY);
  });
}

async function adminLoadSalePaymentHistory(){
  if(!['superadmin','finance','readonly'].includes(adminCurrentRole()))return;
  if(adminRuntime.status!=='ready'||!adminRuntime.data)return;
  const current=adminRuntime.salePaymentHistory||{};
  if(current.loading||!adminSalePaymentHistoryIsFresh(current))return;
  const recent=adminRuntime.data.merchantPayments?.attempts||[];
  const isFirst=current.started!==true;
  if(isFirst&&recent.length<500)return;
  if(!isFirst&&!current.hasMore)return;
  const last=recent[recent.length-1];
  const cursor=isFirst?{createdAt:last?.created_at,id:last?.id}:current.nextCursor;
  if(!cursor?.createdAt||!cursor?.id)return;
  const session=adminRuntime.session;
  adminRuntime.salePaymentHistory={...current,loading:true,error:null};
  render();
  try{
    const result=await adminInvoke({action:'sale-payment-history',cursor});
    if(session!==adminRuntime.session||adminRuntime.status!=='ready')return;
    if(result?.readOnly!==true||!Array.isArray(result.attempts)
       ||!Array.isArray(result.interruptedOrders)||result.attempts.length>200){
      throw new Error('O histórico retornou um formato inesperado. Atualize e tente novamente.');
    }
    const existing=adminRuntime.salePaymentHistory;
    const attempts=new Map((existing.attempts||[]).map(x=>[String(x.id),x]));
    for(const item of result.attempts)if(item&&typeof item.id==='string')attempts.set(item.id,item);
    const orders=new Map((existing.interruptedOrders||[]).map(x=>[String(x.id),x]));
    for(const item of result.interruptedOrders)if(item&&typeof item.id==='string')orders.set(item.id,item);
    adminRuntime.salePaymentHistory={
      attempts:[...attempts.values()],interruptedOrders:[...orders.values()],
      nextCursor:result.hasMore?result.nextCursor:null,hasMore:result.hasMore===true,
      loading:false,error:null,started:true,checkedAt:existing.checkedAt||new Date().toISOString()
    };
  }catch(e){
    if(session===adminRuntime.session){
      adminRuntime.salePaymentHistory={
        ...adminRuntime.salePaymentHistory,loading:false,error:String(e?.message||e)
      };
    }
  }finally{if(session===adminRuntime.session)render();}
}

async function adminRevalidateSalePaymentHistory(){
  if(!['superadmin','finance','readonly'].includes(adminCurrentRole()))return;
  if(adminRuntime.status!=='ready'||!adminRuntime.data)return;
  if(adminRuntime.salePaymentHistory?.loading)return;
  const currentSession=adminRuntime.session;
  try{
    await adminRefresh({silent:true});
    if(currentSession!==adminRuntime.session||adminRuntime.status!=='ready')return;
    adminRuntime.salePaymentHistory={
      attempts:[],interruptedOrders:[],nextCursor:null,hasMore:false,
      loading:false,error:null,started:false,checkedAt:null
    };
    render();
    if((adminRuntime.data.merchantPayments?.attempts||[]).length>=500){
      await adminLoadSalePaymentHistory();
    }
  }catch(e){
    if(currentSession===adminRuntime.session){
      adminRuntime.salePaymentHistory={
        ...(adminRuntime.salePaymentHistory||{}),loading:false,
        error:'Não foi possível revalidar os registros: '+String(e?.message||e)
      };
      render();
    }
  }
}

function adminInterruptedSalePaymentWatch(d){
  if(!['superadmin','finance','readonly'].includes(adminCurrentRole()))return '';
  const rows=adminInterruptedSalePaymentRows(d);
  const active=rows.filter(x=>x.kind!=='refunded');
  const approved=active.filter(x=>x.kind==='approved').length;
  const reviews=active.filter(x=>x.kind==='review').length;
  const contradictory=active.filter(x=>x.kind==='conflicting').length;
  const history=rows.filter(x=>x.kind==='refunded');
  const urgent=active.filter(x=>adminInterruptedSalePaymentUrgency(x).level==='critical').length;
  const aging=active.filter(x=>adminInterruptedSalePaymentUrgency(x).level==='warning').length;
  const filter=['all','critical','approved','review'].includes(adminRuntime.saleRefundFilter)
    ?adminRuntime.saleRefundFilter:'all';
  const visible=active.filter(x=>filter==='all'||
    filter==='critical'&&adminInterruptedSalePaymentUrgency(x).level==='critical'||
    filter==='approved'&&['approved','conflicting'].includes(x.kind)||
    filter==='review'&&x.kind==='review');
  const limited=d.merchantPayments?.reviewSampleLimited===true;
  const historyState=adminRuntime.salePaymentHistory||{};
  const historicalFresh=adminSalePaymentHistoryIsFresh(historyState);
  const olderCount=historicalFresh&&Array.isArray(historyState.attempts)?historyState.attempts.length:0;
  const historyAvailable=limited&&historicalFresh&&(historyState.started!==true||historyState.hasMore===true);
  const archiveCheckedAt=historyState.checkedAt&&Number.isFinite(Date.parse(historyState.checkedAt))
    ?formatDateTime(historyState.checkedAt):null;
  const statusInfo={
    approved:{label:'APROVADO • CONFERIR ESTORNO',detail:'Pagamento aprovado registrado. Não há confirmação de estorno nesta tentativa; consulte o provedor e a revenda.'},
    review:{label:'RESULTADO EM REVISÃO',detail:'O resultado financeiro está indefinido. Confirme primeiro com o provedor; não suponha cobrança nem devolução.'},
    conflicting:{label:'REGISTROS INCONSISTENTES',detail:'Há data de reembolso, mas a situação ainda consta como aprovada. Verifique a trilha do provedor antes de concluir.'},
    refunded:{label:'REEMBOLSO REGISTRADO',detail:'O registro local indica reembolso desta tentativa. O crédito efetivo depende da instituição financeira.'}
  };
  const render=row=>{
    const {attempt,order,kind}=row,details=statusInfo[kind];
    const urgency=adminInterruptedSalePaymentUrgency(row);
    const cents=Number(attempt.amount_cents);
    const amount=Number.isSafeInteger(cents)&&cents>0?adminMoney(cents):'Valor não confirmado';
    const date=attempt.refunded_at&&kind==='refunded'?attempt.refunded_at:
      attempt.approved_at&&kind==='approved'?attempt.approved_at:attempt.updated_at||attempt.created_at;
    const validDate=date&&Number.isFinite(Date.parse(String(date)))?formatDateTime(date):'sem horário confirmado';
    const safeId=/^[0-9a-f-]{36}$/i.test(String(order.id||''))?String(order.id):'';
    return '<article class="order-card admin-sale-refund-card">'+
      '<div class="order-head"><div><strong>'+esc(order.public_code||String(order.id||'').slice(0,8))+
      '</strong><div class="tiny muted">'+esc(adminMerchantName(attempt.merchant_id))+
      ' • '+esc(adminBillingProviderName(attempt.provider))+'</div></div>'+
      '<span class="status-pill '+(kind==='refunded'?'online':'risk')+'">'+esc(details.label)+'</span></div>'+
      '<div class="order-line"><strong>'+esc(amount)+'</strong> • '+esc(order.status==='CANCELLED'?'Pedido encerrado':'Pedido em reavaliação')+'</div>'+
      '<div class="tiny muted">Registro: '+esc(validDate)+' • tentativa '+esc(String(attempt.id||'').slice(0,8))+
      ' • estado financeiro interno '+esc(String(order.financial_state||'não informado'))+'</div>'+
      '<div class="admin-sale-refund-urgency '+esc(urgency.level)+'" role="status">'+
        esc(urgency.label)+'</div>'+
      '<p class="tiny">'+esc(details.detail)+'</p>'+
      (order.financial_reversed_at?'<div class="tiny muted">Há reversão contábil interna. Isso não comprova estorno da venda.</div>':'')+
      (safeId?'<div class="order-actions"><button class="secondary small" onclick="adminOpenEntity(\'order\',\''+
        esc(safeId)+'\')">Conferir pedido</button></div>':'')+
      '</article>';
  };
  return '<section class="section admin-sale-refund-watch">'+
    '<div class="section-head"><div><span class="section-kicker">VENDAS DIRETAS • REVISÃO</span>'+
    '<h2>Pagamentos de pedidos interrompidos</h2>'+
    '<p>Identifique cobranças aprovadas em pedidos cancelados ou em reavaliação. '+
    'Esta fila é de conferência: não faz estornos, não movimenta recursos e não integra o caixa TAMÃO.</p></div>'+
    '<span class="status-pill '+(active.length?'risk':'online')+'">'+active.length+' PARA CONFERIR</span></div>'+
    '<div class="merchant-kpis">'+
    '<div class="kpi"><span class="label">Aprovados sem estorno registrado</span><strong>'+approved+'</strong></div>'+
    '<div class="kpi"><span class="label">Resultado em revisão</span><strong>'+reviews+'</strong></div>'+
    '<div class="kpi"><span class="label">Divergências</span><strong>'+contradictory+'</strong></div>'+
    '<div class="kpi"><span class="label">Reembolsos registrados</span><strong>'+history.length+'</strong></div>'+
    '<div class="kpi"><span class="label">Prioridade de conferência</span><strong>'+urgent+'</strong><small>divergências ou registro com mais de 24h</small></div>'+
    '<div class="kpi"><span class="label">Atenção após 4h</span><strong>'+aging+'</strong><small>tempo desde o registro disponível</small></div>'+
    '</div>'+
    '<div class="admin-sale-refund-filters" role="group" aria-label="Filtrar pendências financeiras">'+
    [['all','Todas',active.length],['critical','Prioritárias',urgent],['approved','Aprovadas',approved+contradictory],['review','Em revisão',reviews]]
      .map(([key,label,count])=>'<button type="button" class="secondary small '+(filter===key?'selected':'')+
        '" aria-pressed="'+(filter===key?'true':'false')+'" onclick="adminSetSaleRefundFilter(\''+key+'\')">'+
        esc(label)+' ('+count+')</button>').join('')+'</div>'+
    (limited?'<div class="notice">Amostra limitada às 500 tentativas de pagamento mais recentes.'+
      (olderCount?' Mais '+olderCount+' tentativas históricas consultadas.':'')+
      ' Estes números não representam a totalidade da base enquanto houver histórico não consultado.</div>':
      '<div class="tiny muted">Conferência com base nas tentativas retornadas; não equivale a extrato completo do provedor.</div>')+
    (historyState.started===true?
      '<div class="admin-sale-history-freshness" role="status">'+
      (historicalFresh?
        'Histórico consultado em '+esc(archiveCheckedAt||'horário indisponível')+
        '. As situações do provedor podem mudar após essa consulta.'
        :'Histórico antigo desatualizado. Suas ocorrências foram retiradas dos indicadores até uma nova conferência.')+
      '</div>':'')+
    (historyState.started===true?
      '<div class="admin-sale-history-actions"><button type="button" class="secondary" onclick="adminRevalidateSalePaymentHistory()" '+
      (historyState.loading?'disabled':'')+'>Revalidar histórico</button></div>':'')+
    (historyAvailable?
      '<div class="admin-sale-history-actions"><button type="button" class="secondary" onclick="adminLoadSalePaymentHistory()" '+
        (historyState.loading?'disabled':'')+'>'+
        (historyState.loading?'Consultando histórico…':'Consultar tentativas mais antigas')+'</button>'+
        '<small>Consulta paginada de até 200 tentativas por vez. Os alertas antigos continuam no banco e são exibidos quando consultados.</small></div>':
      olderCount?'<div class="tiny muted">Não há mais tentativas antigas nesta consulta.</div>':'')+
    (historyState.error?'<div class="notice danger" role="alert">'+esc(historyState.error)+'</div>':'')+
    (visible.length?'<div class="admin-entity-grid">'+visible.slice(0,30).map(render).join('')+'</div>':
      '<div class="empty card">'+(active.length?'Nenhuma ocorrência corresponde ao filtro selecionado.':'Nenhum registro nesta amostra exige conferência de estorno. Confira também a conciliação diretamente no PSP.')+'</div>')+
    (visible.length>30?'<div class="tiny muted">Exibindo os primeiros 30 registros do filtro; outros estão incluídos nos contadores da amostra.</div>':'')+
    (history.length?'<details class="card flat"><summary>Reembolsos registrados ('+history.length+')</summary>'+
      '<div class="admin-entity-grid">'+history.slice(0,20).map(render).join('')+'</div></details>':'')+
    '<div class="notice"><strong>Regra financeira.</strong> Toda verificação ou solicitação de estorno deve ocorrer na conta da própria revenda e ser comprovada pelo provedor. Não use esta fila para aprovar ou executar reembolsos automaticamente.</div>'+
    '</section>';
}

function adminMerchantSaleVerificationSection(d){
  const rows=(d.merchantPayments?.verifications||[]).slice(0,20);
  const orderById=new Map((d.controlOrders||[]).map(x=>[String(x.id),x]));
  if(!rows.length){
    return '<div class="card flat" style="margin-top:12px"><h3>Evidências de pagamento das vendas</h3><div class="tiny muted">Nenhuma venda possui evidência registrada ainda. Quando houver operação, esta área distinguirá confirmação por provedor, terminal e revenda.</div></div>';
  }
  return '<div class="card flat" style="margin-top:12px"><div class="section-head"><div><h3>Evidências de pagamento das vendas</h3><p>Somente prova transacional. Estes valores pertencem às revendas e não compõem o caixa do TAMÃO.</p></div></div><div class="list">'
    +rows.map(row=>{
      const order=orderById.get(String(row.order_id));
      const merchantName=adminMerchantName(row.merchant_id);
      const transaction=String(row.provider_transaction_id||'');
      const safeTx=transaction?'•••• '+transaction.slice(-8):'sem ID externo';
      const level=adminMerchantPaymentVerificationLabel(row.verification_level);
      return '<div class="list-row"><div><strong>'+esc(order?.public_code||String(row.order_id).slice(0,8))+' • '+esc(merchantName)+'</strong><br><small>'+esc(adminBillingProviderName(row.provider))+' • '+esc(level)+' • '+esc(safeTx)+'</small></div><div style="text-align:right"><strong>'+adminMoney(row.amount_cents)+'</strong><br><small>'+esc(formatDateTime(row.verified_at||row.occurred_at||row.created_at))+'</small></div></div>';
    }).join('')
    +'</div></div>';
}
function adminMerchantPaymentAccountsSection(d){
  const merchants=d.merchants||[];
  const rows=[];
  for(const merchant of merchants){
    for(const account of merchant.paymentAccounts||[]){
      rows.push({merchant,account});
    }
  }
  const globalEnabled=d.merchantPayments?.globalDirectPaymentsEnabled===true;
  return '<div class="section-head" style="margin-top:18px"><div><span class="section-kicker">VENDA DO CLIENTE → REVENDA</span><h3>Recebimento direto multi-PSP</h3><p>A revenda pode usar o provedor que já possui. Conectar ou validar um PSP serve apenas para confirmar a transação; nenhuma venda passa pela conta do TAMÃO.</p></div><span class="status-pill '+(globalEnabled?'online':'risk')+'">AUTOMAÇÃO GLOBAL '+(globalEnabled?'ATIVA':'DESATIVADA')+'</span></div>'
    +'<div class="notice"><strong>Arquitetura agnóstica de provedor.</strong><br>Mercado Pago não é obrigatório. Pix próprio, dinheiro e cartão na entrega continuam válidos; PagBank, Stone, Getnet e outros entram como conectores independentes.</div>'
    +adminMerchantPaymentProviderCatalog(d)
    +adminMerchantDeclaredPspRadar(d)
    +adminMerchantPspHomologationQueue(d)
    +adminMerchantPspPilotCenter(d)
    +(rows.length?'<div class="admin-entity-grid" style="margin-top:12px">'+rows.map(adminMerchantPaymentAccountCard).join('')+'</div>':'<div class="empty card" style="margin-top:12px">Nenhuma revenda possui conexão automática com PSP ainda. Isso não impede uma revenda de operar com formas de pagamento manuais confirmadas.</div>')
    +adminMerchantSaleVerificationSection(d);
}

// #836: financeiro de mobilidade, autoritativo do banco. Sem pagamento falso.
// Os totais cobrem o livro-razão INTEIRO; as tabelas são amostras de até 80.
function adminMobilityBillingSection(d){
 const m=d?.mobilityBilling;
 if(!['superadmin','finance','readonly'].includes(adminCurrentRole()))return '';
 if(!m||m.source!=='database_full'||
    !['not_collected','partially_collected','provider_verified'].includes(m.collectionStatus)||
    typeof m.paymentVerified!=='boolean'||!Array.isArray(m.recentEntries)||
    !Array.isArray(m.recentDrivers))return '<section class="section"><div class="notice danger">Não foi possível conferir o extrato financeiro da mobilidade no servidor. Atualize o Admin.</div></section>';
 const cents=x=>Number.isSafeInteger(Number(x))&&Number(x)>=0?adminMoney(Number(x)):'—';
 const total=Number(m.accruedCents),collected=Number(m.collectedCents),
       outstanding=Number(m.outstandingCents),count=Number(m.recordedCount),
       mismatch=Number(m.integrityIssues);
 if(![total,collected,outstanding,count,mismatch].every(Number.isSafeInteger)||
    total<0||count<0||collected<0||outstanding<0||
    collected>total||outstanding+collected!==total||mismatch<0||
    m.paymentVerified!==(collected>0))
    return '<section class="section"><div class="notice danger">Conferência financeira indisponível. Os totais recebidos não passaram na validação.</div></section>';
 const entries=m.recentEntries.map(x=>{
   const bps=Number(x.feeBps),fee=Number(x.feeCents),net=Number(x.netCents);
   if(!['moto','carro'].includes(x.service)||![500,550,600,800,900].includes(bps)||
      !Number.isSafeInteger(fee)||fee<0||!Number.isSafeInteger(net)||net<0||
      !['not_collected','provider_verified','prepaid_credit'].includes(x.collectionStatus))return '';
   return '<div class="list-row"><div><strong>'+esc(x.service==='moto'?'Moto':'Carro')+
     ' · '+esc(String(x.driverId||'—'))+'</strong><br><small>Corrida '+esc(String(x.requestId||'—'))+
     ' · tarifa líquida '+cents(net)+' · '+esc(String(bps/100))+'% · '+
     esc(formatDateTime(x.recordedAt))+'</small></div>'+
     '<span class="status-pill '+(x.collectionStatus==='provider_verified'||x.collectionStatus==='prepaid_credit'?'online':'risk')+'">'+
     cents(fee)+' · '+(x.collectionStatus==='prepaid_credit'?'crédito pré-pago':
       x.collectionStatus==='provider_verified'?'Pix confirmado':'a receber')+'</span></div>';
 }).join('');
 const drivers=m.recentDrivers.map(x=>{
   const rides=Number(x.rides);
   return '<div class="list-row"><div><strong>Motorista '+esc(String(x.driverId||'—'))+
     '</strong><br><small>'+esc(String(Number.isSafeInteger(rides)?rides:0))+
     ' corrida(s) concluída(s)</small></div><strong>'+cents(x.accruedCents)+'</strong></div>';
 }).join('');
 // PSP contestations are NOT settled fees or fresh Pix charges. The Admin can
 // identify them without a write operation or unverified recovery amount.
 const disputed=d?.mobilityDisputes;
 const disputesVerified=disputed?.source==='psp_review_queue'&&
   Number.isSafeInteger(disputed.total)&&disputed.total>=0&&
   Array.isArray(disputed.cases)&&disputed.cases.length<=50&&
   disputed.cases.length<=disputed.total&&
   disputed.cases.every(x=>
     ['fee','prepaid_credit'].includes(x.invoice_kind)&&
     Number.isSafeInteger(x.amount_cents)&&x.amount_cents>=100&&
     typeof x.id==='string'&&typeof x.driver_id==='string'&&
     typeof x.external_reference==='string');
 const disputedRows=disputesVerified?disputed.cases.map(x=>
   '<div class="list-row"><div><strong>'+esc(x.invoice_kind==='prepaid_credit'?'Recarga de plano':'Taxa de corridas')+
   ' · '+esc(String(x.driver_id))+'</strong><br><small>Fatura '+esc(String(x.id))+
   (x.plan_key?' · plano '+esc(String(x.plan_key)):'')+
   ' · referência '+esc(String(x.external_reference))+
   ' · Order '+esc(String(x.provider_order_id||'a verificar'))+
   ' · Payment '+esc(String(x.provider_payment_id||'a verificar'))+
   ' · revisão '+esc(formatDateTime(x.review_at||x.created_at))+
   (x.paid_at?' · recebimento anterior sob revisão':'')+
   '</small></div><span class="status-pill risk">'+cents(x.amount_cents)+
   ' · conferir com PSP</span></div>'
 ).join(''):'';
 const disputedCard=!disputesVerified
   ?'<div class="card flat"><h3>Contestações Pix</h3><div class="notice danger">A fila de revisão financeira não foi confirmada pelo servidor. Não faça baixas.</div></div>'
   :'<div class="card flat"><h3>Contestações Pix — revisão financeira</h3>'+
    '<p>'+esc(String(disputed.total))+' fatura(s) aguardando conferência do Mercado Pago. Nenhuma contestação é automaticamente recuperada, reapresentada ou quitada.</p>'+
    (disputedRows?'<div class="list">'+disputedRows+'</div>':'<p>Nenhuma contestação pendente.</p>')+
    (disputed.truncated?'<p class="tiny muted">Exibindo as 50 contestações mais antigas. A contagem considera toda a fila.</p>':'')+
    '</div>';
 return '<section class="section" aria-label="Financeiro da mobilidade">'+
  '<div class="section-head"><div><span class="section-kicker">MOTO E CARRO</span>'+
  '<h2>Taxas de atendimento — conferência</h2>'+
  '<p>Consolidado exato por corrida concluída. O cliente paga a corrida diretamente ao motorista, enquanto a taxa TAMÃO é uma obrigação separada.</p>'+
  '</div><span class="status-pill '+(mismatch?'offline':'online')+'">'+
  (mismatch?'DIVERGÊNCIAS':'LIVRO-RAZÃO CONFERIDO')+'</span></div>'+
  '<div class="merchant-kpis">'+
   '<div class="kpi"><span class="label">Taxas registradas</span><strong>'+cents(total)+'</strong></div>'+
   '<div class="kpi"><span class="label">Recebido e comprovado</span><strong>'+cents(collected)+'</strong></div>'+
   '<div class="kpi"><span class="label">Taxas ainda não quitadas</span><strong>'+cents(outstanding)+'</strong></div>'+
   '<div class="kpi"><span class="label">Abatido de recargas pagas</span><strong>'+cents(m.prepaidConsumedCents??0)+'</strong></div>'+
   '<div class="kpi"><span class="label">Corridas lançadas</span><strong>'+count+'</strong></div>'+
   '<div class="kpi"><span class="label">Motoristas com taxas</span><strong>'+esc(String(Number(m.driverCount)||0))+'</strong></div>'+
   '<div class="kpi"><span class="label">Inconsistências</span><strong>'+mismatch+'</strong></div>'+
  '</div>'+
  '<div class="notice"><strong>Conferência com o provedor.</strong> Pagamentos Pix só contam como recebidos quando a order e a transação são verificadas diretamente no Mercado Pago. O Admin não permite registrar quitação por declaração manual, e estornos permanecem em revisão.</div>'+
  '<div class="card flat"><h3>Taxas por modalidade comercial</h3><p>Flex 9%: '+
   esc(String(Number(m.ninePercent?.count)||0))+' corrida(s), '+cents(m.ninePercent?.cents)+
   ' · Programa de Benefícios 8%: '+esc(String(Number(m.eightPercent?.count)||0))+
   ' corrida(s), '+cents(m.eightPercent?.cents)+
   ' · descontos assumidos pelos motoristas: '+cents(m.benefitsCents)+'.</p>'+
   (mismatch?'<p class="notice danger">Existem '+mismatch+' divergência(s) entre recibos, contratos e lançamentos. Investigue antes de iniciar cobranças.</p>':'')+
  '</div>'+
  '<div class="card flat"><h3>Histórico por motorista</h3>'+
   (drivers?'<div class="list">'+drivers+'</div>':'<p>Nenhum motorista com taxa registrada.</p>')+
   (m.recentDriversTruncated?'<p class="tiny muted">Exibindo 80 motoristas. Totais acima consideram todos os registros.</p>':'')+
  '</div>'+
  '<div class="card flat"><h3>Últimos lançamentos</h3>'+
   (entries?'<div class="list">'+entries+'</div>':'<p>Nenhuma corrida concluída com taxa registrada.</p>')+
   (m.recentEntriesTruncated?'<p class="tiny muted">Exibindo os últimos 80 lançamentos. Totais acima são integrais.</p>':'')+
  '</div>'+disputedCard+'</section>';
}
function adminMerchantBillingSection(d){
  const billing=d.merchantBilling||{};
  const plans=billing.plans||[];
  const accounts=billing.accounts||[];
  const statements=billing.statements||[];
  const paymentRequests=billing.paymentRequests||[];
  const paymentEvents=billing.paymentEvents||[];
  const refunds=billing.refunds||[];
  const refundRecoveries=billing.refundRecoveries||[];
  const providerCharges=billing.providerCharges||[];
  const webhookProbes=billing.webhookProbes||[];
  const paymentIngress=billing.paymentIngress||null;
  const providerHealth=adminRuntime.providerHealth;
  const latestWebhookProbe=adminLatestBillingWebhookProbe(d,'mercadopago');
  const verifiedWebhookProbe=adminFreshVerifiedWebhookProbe(d,'mercadopago');
  const remoteWebhookVerified=
    providerHealth?.remoteWebhookRegistrationVerified===true
    ||Boolean(verifiedWebhookProbe);
  const pspApiValidated=providerHealth?.ok===true;
  const pspE2E=adminBillingE2EState(d);
  const pspFailed=Boolean(providerHealth)&&providerHealth?.ok===false;
  const pspConfigured=paymentIngress?.livePspReady===true;
  const pspBadgeLabel=pspE2E.validated?'INTEGRAÇÃO VERIFICADA':pspApiValidated?'API VALIDADA':pspFailed?'PSP FALHANDO':pspConfigured?'PSP CONFIGURADO':paymentIngress?.normalizedIngressConfigured?'INGRESS PRONTO':'PENDENTE';
  const pspBadgeClass=pspE2E.validated||pspApiValidated?'online':pspFailed?'offline':pspConfigured||paymentIngress?.normalizedIngressConfigured?'risk':'';
  const metrics=billing.metrics||null;
  const reconciliation=billing.reconciliation||null;
  const pendingPaymentRequests=paymentRequests
    .filter(x=>x.status==='pending')
    .sort((a,b)=>Date.parse(a.requested_at||0)-Date.parse(b.requested_at||0));
  const openStatements=statements.filter(x=>['open','overdue'].includes(x.status));
  const overdue=openStatements.filter(x=>x.status==='overdue');
  const held=accounts.filter(x=>x.sales_hold);
  const pendingRefunds=refunds
    .filter(x=>x.status==='review_required')
    .sort((a,b)=>Date.parse(a.occurred_at||0)-Date.parse(b.occurred_at||0));
  const actionableEvents=paymentEvents
    .filter(x=>['matched_exact','review_required'].includes(x.status))
    .sort((a,b)=>{
      const priority=(x)=>x.status==='matched_exact'?0:1;
      return priority(a)-priority(b)||Date.parse(a.updated_at||a.received_at||0)-Date.parse(b.updated_at||b.received_at||0);
    });
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">COBRANÇA DAS REVENDAS</span><h2>Fechamento diário + pacotes</h2><p>Cada pedido mantém sua taxa auditável. À 00:05 o dia anterior é consolidado; o saldo vence no fim do dia seguinte. Crédito pré-pago reduz a taxa e evita pagamento diário enquanto houver saldo.</p></div><div class="order-actions"><span class="status-pill ${Number(metrics?.overdueStatementCount??overdue.length)?'offline':'online'}">${Number(metrics?.overdueStatementCount??overdue.length)} vencido(s)</span><span class="status-pill ${Number(metrics?.salesHoldCount??held.length)?'offline':'online'}">${Number(metrics?.salesHoldCount??held.length)} hold(s)</span></div></div>
    ${paymentIngress?`<div class="card flat admin-psp-card">
      <div class="section-head admin-psp-head"><div><span class="section-kicker">PAGAMENTOS DA PLATAFORMA</span><h3>Entrada Pix / PSP</h3><p>Estado operacional primeiro. Credenciais, webhooks e endpoints técnicos permanecem server-side e auditáveis; segredos nunca saem do ambiente server-side.</p></div><span class="status-pill ${pspBadgeClass}">${esc(pspBadgeLabel)}</span></div>
      <div class="admin-psp-status-grid">
        <div class="admin-psp-status"><span class="admin-state-dot ${paymentIngress.livePspReady?'ok':'pending'}"></span><div><small>Provedor ativo</small><strong>${esc(adminBillingProviderName(paymentIngress.activeBillingProvider||'—'))}</strong></div></div>
        <div class="admin-psp-status"><span class="admin-state-dot ${paymentIngress.adapterReadiness?.mercadopago?.accessTokenConfigured?'ok':'pending'}"></span><div><small>Access Token</small><strong>${paymentIngress.adapterReadiness?.mercadopago?.accessTokenConfigured?'Configurado':'Pendente'}</strong></div></div>
        <div class="admin-psp-status"><span class="admin-state-dot ${paymentIngress.adapterReadiness?.mercadopago?.webhookSecretConfigured?'ok':'pending'}"></span><div><small>Webhook HMAC</small><strong>${paymentIngress.adapterReadiness?.mercadopago?.webhookSecretConfigured?'Configurado':'Pendente'}</strong></div></div>
        <div class="admin-psp-status"><span class="admin-state-dot ${pspApiValidated?'ok':pspFailed?'bad':'pending'}"></span><div><small>API Mercado Pago</small><strong>${pspApiValidated?'Validada':pspFailed?'Falhando':'Não testada'}</strong></div></div>
        <div class="admin-psp-status"><span class="admin-state-dot ${remoteWebhookVerified?'ok':'pending'}"></span><div><small>Webhook remoto</small><strong>${remoteWebhookVerified?'Assinatura comprovada':latestWebhookProbe?.status==='pending'?'Prova aguardando envio':'Não comprovado'}</strong></div></div>
        <div class="admin-psp-status"><span class="admin-state-dot ${pspE2E.validated?'ok':'pending'}"></span><div><small>Validação transacional</small><strong>${pspE2E.validated?'Validado':'Aguardando primeira transação verificada'}</strong></div></div>
      </div>
      <div class="admin-psp-actions">
        <button class="secondary small" onclick="adminCheckBillingProviderHealth()" ${adminRuntime.providerHealthPending?'disabled':''}>${adminRuntime.providerHealthPending?'Testando conexão…':'Testar PSP ativo'}</button>
        ${paymentIngress.activeBillingProvider==='mercadopago'&&!remoteWebhookVerified
          ?`<button class="secondary small" onclick="adminGenerateBillingWebhookProbe()" ${adminRuntime.actionPending?'disabled':''}>Gerar prova Webhook</button>`
          :''}
        <small>Os dois testes são não financeiros: não criam Pix, cobrança, saldo ou crédito.</small>
      </div>
      ${latestWebhookProbe&&latestWebhookProbe.status==='pending'&&Date.parse(latestWebhookProbe.expires_at)>Date.now()
        ?`<div class="notice admin-psp-notice">
          <strong>Prova Webhook pronta para o simulador oficial.</strong><br>
          No Mercado Pago, abra Webhooks → Configurar notificações → Simular, escolha o endpoint de produção e o evento <strong>Order (Mercado Pago)</strong>. No campo Data ID, cole:
          <div class="admin-webhook-probe-code"><code>${esc(latestWebhookProbe.resource_id)}</code><button type="button" class="ghost small" onclick="adminCopyText('${esc(latestWebhookProbe.resource_id)}','Data ID')">Copiar ID</button></div>
          <small>Expira ${esc(formatDateTime(latestWebhookProbe.expires_at))}. A prova só é aceita se o Mercado Pago assinar a notificação com o HMAC configurado; nenhuma tabela financeira é alterada.</small>
        </div>`
        :remoteWebhookVerified
          ?`<div class="notice success admin-psp-notice"><strong>Webhook remoto comprovado criptograficamente.</strong><br>O endpoint recebeu uma notificação assinada pelo Mercado Pago e validou o HMAC oficial${(providerHealth?.remoteWebhookVerifiedAt||verifiedWebhookProbe?.verified_at)?' em '+esc(formatDateTime(providerHealth?.remoteWebhookVerifiedAt||verifiedWebhookProbe?.verified_at)):''}. Esta prova confirma transporte + assinatura, não um pagamento.</div>`
          :''}
      ${adminBillingProviderHealthNotice(providerHealth)}
      ${paymentIngress.configValid===false
        ?`<div class="notice danger admin-psp-notice"><strong>Configuração de webhook inválida.</strong><br>O mapa BILLING_PAYMENT_WEBHOOK_SECRETS não pôde ser validado. Nenhum recebimento automático deve ser considerado pronto.</div>`
        :pspE2E.validated
          ?`<div class="notice success admin-psp-notice"><strong>Integração financeira verificada.</strong><br>Além da API, já existe evidência de transação e webhook financeiro conciliados. O TAMÃO continua exigindo correlação, valor e evidência exatos antes de movimentar o financeiro.</div>`
          :pspApiValidated
            ?`<div class="notice success admin-psp-notice"><strong>API do PSP validada; integração transacional ainda pendente.</strong><br>A credencial respondeu e os requisitos locais estão prontos${remoteWebhookVerified?', inclusive o webhook remoto assinado':''}. A integração será marcada como verificada após uma transação real ser conciliada.</div>`
          :paymentIngress.livePspReady
            ?`<div class="notice admin-psp-notice"><strong>PSP configurado; validação transacional pendente.</strong><br>Os requisitos server-side existem, mas a configuração por si só não comprova credencial, webhook e conciliação do PSP. Use “Testar PSP ativo”.</div>`
            :paymentIngress.normalizedIngressConfigured
              ?`<div class="notice admin-psp-notice"><strong>Canal técnico pronto; PSP automático não configurado.</strong><br>O contrato HMAC normalizado do TAMÃO está disponível, mas nenhum adaptador nativo de PSP está configurado. A confirmação pela revenda continua disponível.</div>`
              :`<div class="notice admin-psp-notice"><strong>PSP/Pix ainda não conectado.</strong><br>O motor interno de conciliação está pronto, mas não há integração automática validada. O fluxo manual continua disponível.</div>`}
      <details class="admin-tech-details">
        <summary><span>Detalhes técnicos da integração</span><small>contratos, adaptadores e endpoints</small></summary>
        <div class="admin-tech-details-body">
          <div class="tiny muted">Contrato HMAC normalizado: ${esc(paymentIngress.contract||'—')} • provedores configurados nesse contrato: ${Number(paymentIngress.providerCount||0)}${Array.isArray(paymentIngress.providers)&&paymentIngress.providers.length?' • '+paymentIngress.providers.map(esc).join(', '):''}</div>
          <div class="tiny muted">Adaptadores nativos de PSP ativos: ${Number(paymentIngress.liveProviderCount||0)}${Array.isArray(paymentIngress.liveProviders)&&paymentIngress.liveProviders.length?' • '+paymentIngress.liveProviders.map(esc).join(', '):''}</div>
          <div class="tiny muted">PSP ativo: <strong>${esc(paymentIngress.activeBillingProvider||'—')}</strong></div>
          ${paymentIngress.adapterReadiness?.mercadopago?`<div class="tiny muted">Mercado Pago: adaptador ${paymentIngress.adapterReadiness.mercadopago.implemented?'implementado':'ausente'} • Access Token ${paymentIngress.adapterReadiness.mercadopago.accessTokenConfigured?'configurado':'pendente'} • webhook HMAC ${paymentIngress.adapterReadiness.mercadopago.webhookSecretConfigured?'configurado':'pendente'} • cobrança ${paymentIngress.adapterReadiness.mercadopago.chargeReady?'pronta':'pendente'} • recebimento ${paymentIngress.adapterReadiness.mercadopago.receiveReady?'pronto':'pendente'}</div>`:''}
          ${paymentIngress.liveEndpoints?.mercadopago?`<div class="tiny muted">Webhook Mercado Pago único (Order): ${esc(paymentIngress.liveEndpoints.mercadopago)}</div>`:''}
          ${paymentIngress.adapterReadiness?.woovi?`<div class="tiny muted">Woovi/OpenPix: adaptador ${paymentIngress.adapterReadiness.woovi.implemented?'implementado':'ausente'} • webhook ${paymentIngress.adapterReadiness.woovi.receiveReady?'pronto':'pendente'} • criação de cobrança ${paymentIngress.adapterReadiness.woovi.chargeReady?'pronta':'pendente'} • App ID ${paymentIngress.adapterReadiness.woovi.appIdConfigured?'configurado':'pendente'} • token privado ${paymentIngress.adapterReadiness.woovi.webhookAuthorizationConfigured?'configurado':'pendente'} • vínculo da empresa ${paymentIngress.adapterReadiness.woovi.companyBound?'configurado':'pendente'} • ambiente ${esc(paymentIngress.adapterReadiness.woovi.environment||'—')} • assinatura ${esc(paymentIngress.adapterReadiness.woovi.signature||'—')}</div>`:''}
          ${paymentIngress.liveEndpoints?.woovi?`<div class="tiny muted">Webhook Woovi: ${esc(paymentIngress.liveEndpoints.woovi)}</div>`:''}
          ${paymentIngress.liveEndpoints?.merchantPix?`<div class="tiny muted">Pix de cobrança TAMÃO → revenda: ${esc(paymentIngress.liveEndpoints.merchantPix)}</div>`:''}
          ${paymentIngress.endpoint?`<div class="tiny muted">Ingress normalizado: ${esc(paymentIngress.endpoint)}</div>`:''}
        </div>
      </details>
    </div>`:''}
    ${adminMerchantPaymentAccountsSection(d)}
    ${adminBillingMetricsView(metrics)}
    ${adminBillingReconciliationView(reconciliation)}
    ${pendingRefunds.length?`<div class="section-head" style="margin-top:18px"><div><h3>Reembolsos do PSP exigem decisão</h3><p>Refund confirmado nunca desfaz crédito ou quitação silenciosamente. Refund ligado cria obrigação de recuperação no valor exato; o hold só cai depois que o pagamento dessa obrigação for conciliado e aprovado.</p></div><span class="status-pill offline">${pendingRefunds.length} em revisão</span></div>${pendingRefunds.map(adminBillingRefundCard).join('')}`:''}
    ${refunds.some(x=>x.status!=='review_required')?`<details class="card flat" style="margin-bottom:16px"><summary><strong>Histórico de refunds do PSP</strong></summary><div style="margin-top:10px">${refunds.filter(x=>x.status!=='review_required').slice(0,50).map(adminBillingRefundCard).join('')}</div></details>`:''}
    ${providerCharges.length?`<details class="card flat" style="margin-bottom:16px"><summary><strong>Cobranças Pix geradas pelo TAMÃO</strong> • ${providerCharges.length}</summary><div class="list" style="margin-top:10px">${providerCharges.slice(0,50).map(adminBillingProviderChargeRow).join('')}</div></details>`:''}
    ${actionableEvents.length?`<div class="section-head" style="margin-top:18px"><div><h3>Eventos de pagamento</h3><p>Eventos autenticados do provedor são conciliados por valor + identificador. Ambiguidades nunca movimentam saldo automaticamente.</p></div><span class="status-pill ${actionableEvents.some(x=>x.status==='review_required')?'risk':'online'}">${actionableEvents.length} evento(s)</span></div>${actionableEvents.map(adminBillingPaymentEventCard).join('')}`:''}
    ${plans.length?`<div class="admin-entity-grid">${plans.map(adminBillingPlanCard).join('')}</div>`:'<div class="notice">Motor de cobrança diária ainda não está ativo neste ambiente.</div>'}
    <div class="section-head" style="margin-top:18px"><div><h3>Pagamentos aguardando conferência</h3><p>Aprovar é uma ação financeira: pacote gera crédito; fechamento diário é quitado. A referência da revenda, sozinha, nunca movimenta saldo.</p></div><span class="status-pill ${pendingPaymentRequests.length?'risk':'online'}">${pendingPaymentRequests.length} pendente(s)</span></div>
    ${pendingPaymentRequests.length?pendingPaymentRequests.map(adminBillingPaymentRequestCard).join(''):'<div class="empty card">Nenhum pagamento aguarda conferência.</div>'}
    ${paymentRequests.some(x=>x.status!=='pending')?`<details class="card flat" style="margin-top:12px"><summary><strong>Histórico de solicitações financeiras</strong></summary><div style="margin-top:10px">${paymentRequests.filter(x=>x.status!=='pending').slice(0,50).map(adminBillingPaymentRequestCard).join('')}</div></details>`:''}
    ${accounts.length?`<div class="section-head" style="margin-top:18px"><div><h3>Contas de cobrança</h3><p>Saldo, reservas e bloqueio financeiro por revenda.</p></div></div><div class="admin-entity-grid">${accounts.map(adminBillingAccountCard).join('')}</div>`:''}
    <div class="section-head" style="margin-top:18px"><div><h3>Fechamentos diários</h3><p>Prioridade para vencidos e abertos; históricos liquidados permanecem auditáveis.</p></div></div>
    ${openStatements.length?openStatements.map(adminBillingStatementCard).join(''):'<div class="empty card">Nenhum fechamento em aberto.</div>'}
    ${statements.some(x=>!['open','overdue'].includes(x.status))?`<details class="card flat" style="margin-top:12px"><summary><strong>Histórico recente</strong></summary><div style="margin-top:10px">${statements.filter(x=>!['open','overdue'].includes(x.status)).slice(0,30).map(adminBillingStatementCard).join('')}</div></details>`:''}
  </section>`;
}

function adminReceivableRow(x){
  return `<div class="list-row"><div><strong>${esc(adminMerchantName(x.merchant_id))}</strong><br><small>Taxa da plataforma • pedido ${esc(x.order_id)}</small></div><div style="text-align:right"><strong>${adminMoney(x.platform_fee_cents)}</strong><div class="order-actions"><button class="secondary small" onclick="adminFinancial('platform_receivable','${x.order_id}','paid')">Pago</button><button class="ghost small" onclick="adminFinancial('platform_receivable','${x.order_id}','waived')">Abonar</button></div></div></div>`;
}
function adminReimbursementRow(x){
  // A missing classification must not restore a premature "Pago" action.
  const couponBacked=x?.couponBacked===true;
  const normalReimbursement=x?.couponBacked===false;
  const action=normalReimbursement
    ?`<button class="secondary small" onclick="adminFinancial('cashback_reimbursement','${esc(x.order_id)}','paid')">Registrar quitação</button>`
    :`<span class="tiny muted" role="status">${couponBacked
      ?'Cupom TAMÃO • aguardando identidade do recebedor e crédito bancário comprovado'
      :'Origem financeira não verificada • atualize o painel'}</span>`;
  return `<div class="list-row"><div><strong>${esc(adminMerchantName(x.merchant_id))}</strong><br><small>Reembolso de cashback • pedido ${esc(x.order_id)}</small></div><div style="text-align:right"><strong>${adminMoney(x.cashback_cents)}</strong><div class="order-actions">${action}</div></div></div>`;
}
function adminAdjustmentRow(x){
  const direction=x.direction==='merchant_owes_platform'?'Revenda → plataforma':'Plataforma → revenda';
  return `<div class="list-row"><div><strong>${esc(adminMerchantName(x.merchant_id))}</strong><br><small>${esc(direction)} • ${esc(x.adjustment_type)} • pedido ${esc(x.order_id)}</small></div><div style="text-align:right"><strong>${adminMoney(x.amount_cents)}</strong><div class="order-actions"><button class="secondary small" onclick="adminFinancial('settlement_adjustment','${x.id}','paid')">Liquidado</button><button class="ghost small" onclick="adminFinancial('settlement_adjustment','${x.id}','waived')">Abonar</button></div></div></div>`;
}

function adminRewardFailureCard(x){
  const dead=!!x.dead_lettered_at;
  const next=x.next_retry_at?new Date(x.next_retry_at).toLocaleString('pt-BR'):'—';
  const last=x.last_attempt_at?new Date(x.last_attempt_at).toLocaleString('pt-BR'):new Date(x.updated_at||x.created_at).toLocaleString('pt-BR');
  return `<article class="order-card">
    <div class="order-head"><div><div class="order-id">Pedido ${esc(x.order_id)}</div><div class="tiny muted">Tentativas: ${Number(x.attempts||0)} • última: ${esc(last)}</div></div><span class="status-pill ${dead?'offline':''}">${dead?'DEAD LETTER':'RETRY'}</span></div>
    <div class="order-line"><strong>Último erro:</strong> ${esc(x.last_error||'Falha de processamento')}</div>
    ${x.last_sqlstate?`<div class="tiny muted">SQLSTATE: ${esc(x.last_sqlstate)}</div>`:''}
    <div class="tiny muted">${dead?'Retry automático interrompido para evitar loop infinito.':'Próxima tentativa automática: '+esc(next)}</div>
    <div class="order-actions"><button class="${dead?'primary':'secondary'} small" onclick="adminRetryReward('${x.order_id}')">Reprocessar agora</button></div>
  </article>`;
}

function adminAccountingFailureCard(x){
  const dead=!!x.dead_lettered_at;
  const next=x.next_retry_at?new Date(x.next_retry_at).toLocaleString('pt-BR'):'—';
  const last=x.last_attempt_at?new Date(x.last_attempt_at).toLocaleString('pt-BR'):new Date(x.updated_at||x.created_at).toLocaleString('pt-BR');
  return `<article class="order-card">
    <div class="order-head"><div><div class="order-id">Pedido ${esc(x.order_id)}</div><div class="tiny muted">Tentativas: ${Number(x.attempts||0)} • última: ${esc(last)}</div></div><span class="status-pill ${dead?'offline':''}">${dead?'DEAD LETTER':'RETRY'}</span></div>
    <div class="order-line"><strong>Falha contábil:</strong> ${esc(x.last_error||'Falha ao registrar settlement')}</div>
    ${x.last_sqlstate?`<div class="tiny muted">SQLSTATE: ${esc(x.last_sqlstate)}</div>`:''}
    <div class="tiny muted">${dead?'Retry automático interrompido; exige revisão administrativa.':'Próxima tentativa automática: '+esc(next)}</div>
    <div class="order-actions"><button class="${dead?'primary':'secondary'} small" onclick="adminRetryAccounting('${x.order_id}')">Reprocessar contabilidade</button></div>
  </article>`;
}

// V1.385 — Prioritization is presentation only: statuses and dates are
// limited to the order-scoped facts returned by the privileged admin API.
let adminSupportQueueFilter='pending';
let adminSupportQueueSearch='';
function adminSupportPagerState(){
  const id=String(adminRuntime.session?.user?.id||'');
  if(adminRuntime.status!=='ready'||!id)return null;
  const key=id+'|'+String(adminCurrentRole())+'|'+String(adminRuntime.lastSyncAt||'');
  if(adminRuntime.supportPager?.key!==key){
    adminRuntime.supportPager={key,page:1,items:[],total:null,hasMore:null,loading:false,error:null};
  }
  return adminRuntime.supportPager;
}
async function adminSupportLoadMore(){
  const pager=adminSupportPagerState();
  if(!pager||pager.loading||pager.hasMore===false||
     !['superadmin','operations','support'].includes(adminCurrentRole()))return;
  const page=pager.page;
  pager.loading=true;pager.error=null;render();
  try{
    const result=await adminInvoke({action:'support-cases-page',page});
    if(result?.source!=='admin_support_cases_page_v1_493'||result.readOnly!==true||
       result.page!==page||result.pageSize!==100||
       !Number.isSafeInteger(result.total)||result.total<0||
       !Array.isArray(result.items)||result.items.length>100||
       !result.items.every(x=>/^[0-9a-f-]{36}$/i.test(String(x?.id||''))&&
         ['open','in_review'].includes(x?.status)))
      throw new Error('A página de atendimentos não foi validada.');
    if(adminRuntime.supportPager!==pager||adminRuntime.status!=='ready')return;
    const seen=new Set([...(adminRuntime.data?.supportCases||[]),...pager.items].map(x=>x.id));
    pager.items.push(...result.items.filter(x=>!seen.has(x.id)));
    pager.total=result.total;
    pager.hasMore=(page+1)*100<result.total&&result.items.length===100;
    pager.page++;
  }catch(error){
    if(adminRuntime.supportPager===pager&&adminRuntime.status==='ready')
      pager.error=String(error?.message||'Falha ao carregar atendimentos.');
  }finally{
    if(adminRuntime.supportPager===pager){
      pager.loading=false;render();
    }
  }
}
const ADMIN_SUPPORT_CATEGORIES={
  late:'Atraso',wrong_item:'Produto incorreto',
  price_payment:'Preço ou pagamento',no_show:'Entrega não apareceu',
  delivery:'Problema na entrega',other:'Outro problema'
};
const ADMIN_SUPPORT_STATUS={
  open:['ABERTO','Registrado e aguardando análise'],
  in_review:['EM ANÁLISE','Em análise pela operação'],
  resolved:['RESOLVIDO','Resolução registrada'],
  closed:['ENCERRADO','Atendimento encerrado']
};
function adminSupportCaseDate(value){
  if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value))return '';
  const ts=Date.parse(value);
  if(!Number.isFinite(ts)||ts<Date.UTC(2020,0,1)||ts>Date.now()+5*60*1000)return '';
  return new Date(ts).toLocaleString('pt-BR',{
    day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'
  });
}
function adminSupportQueueSort(cases){
  const group={open:0,in_review:1,resolved:2,closed:3};
  return (Array.isArray(cases)?cases:[]).slice().sort((a,b)=>{
    const ga=Object.prototype.hasOwnProperty.call(group,a?.status)?group[a.status]:4;
    const gb=Object.prototype.hasOwnProperty.call(group,b?.status)?group[b.status]:4;
    if(ga!==gb)return ga-gb;
    const ta=Date.parse(a?.created_at||''),tb=Date.parse(b?.created_at||'');
    const va=Number.isFinite(ta)?ta:(ga<2?Infinity:-Infinity);
    const vb=Number.isFinite(tb)?tb:(gb<2?Infinity:-Infinity);
    return ga<2?va-vb:vb-va;
  });
}
function adminSupportCaseCard(x,{visible=true}={}){
  const category=Object.prototype.hasOwnProperty.call(ADMIN_SUPPORT_CATEGORIES,x?.category)
    ?ADMIN_SUPPORT_CATEGORIES[x.category]:'Assunto registrado';
  const known=Object.prototype.hasOwnProperty.call(ADMIN_SUPPORT_STATUS,x?.status);
  const info=known?ADMIN_SUPPORT_STATUS[x.status]:['NÃO CONFIRMADO','Atualize os atendimentos'];
  const pending=['open','in_review'].includes(x?.status);
  const statusClass=['resolved','closed'].includes(x?.status)?'online':
    x?.status==='open'?'offline':'risk';
  const created=adminSupportCaseDate(x?.created_at);
  const updated=adminSupportCaseDate(x?.updated_at);
  const validCaseId=/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(String(x?.id||''));
  const orderId=String(x?.order_id||'');
  const validOrderId=/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(orderId);
  const canAction=['superadmin','operations','support'].includes(adminCurrentRole())&&validCaseId;
  const actions=pending&&canAction
    ?'<div class="order-actions">'+
      (x.status==='open'?'<button class="secondary small" onclick="adminSetSupportStatus(\''+
        esc(x.id)+'\',\'in_review\')">Assumir análise</button>':'')+
      '<details class="admin-support-decision"><summary>Resolver ou encerrar (marcar motivo)</summary>'+
      '<label for="support-reason-'+esc(x.id)+'">Tratativa realmente realizada</label>'+
      '<select id="support-reason-'+esc(x.id)+'" class="input">'+
        '<option value="">Marque a situação real</option>'+
        '<option value="guidance">Orientação prestada e atendimento resolvido</option>'+
        '<option value="corrected">Falha corrigida e conferida</option>'+
        '<option value="not_reproducible">Verificado, não reproduzido</option>'+
        '<option value="withdrawn">Solicitante desistiu do atendimento</option>'+
        '<option value="duplicate">Solicitação duplicada identificada</option>'+
        '<option value="no_reply">Encerrado após tentativas documentadas</option>'+
        '<option value="custom">Outro (detalhar abaixo)</option></select>'+
      '<details><summary>Outro motivo / detalhes adicionais (opcional)</summary>'+
        '<textarea id="support-reason-extra-'+esc(x.id)+'" class="input" rows="2" maxlength="500"></textarea></details>'+
      '<label class="check-row"><input id="support-confirm-'+esc(x.id)+'" type="checkbox"><span>Confirmei a tratativa indicada após conferir o caso.</span></label>'+
      '<button class="primary small" onclick="adminSetSupportStatus(\''+
        esc(x.id)+'\',\'resolved\')">Resolver</button>'+
      '<button class="ghost small" onclick="adminSetSupportStatus(\''+
        esc(x.id)+'\',\'closed\')">Encerrar</button></details></div>':'';
  const link=validOrderId
    ?'<button class="secondary small" onclick="adminOpenEntity(\'order\',\''+
      esc(orderId)+'\')">Abrir pedido</button>':'';
  const filterText=[orderId,category,info[0],x?.category].join(' ').toLocaleLowerCase('pt-BR');
  return '<article class="order-card admin-support-case" data-support-status="'+
    esc(String(x?.status||'unknown'))+'" data-support-search="'+esc(filterText)+'"'+
    (visible?'':' hidden')+'>'+
    '<div class="order-head"><div><div class="order-id">'+esc(category)+'</div>'+
    '<div class="tiny muted">Pedido '+esc(orderId||'não identificado')+
    ' • '+(created?'registrado em '+esc(created):'data não confirmada')+'</div></div>'+
    '<span class="status-pill '+statusClass+'">'+esc(info[0])+'</span></div>'+
    '<p class="admin-support-case-subtitle">'+esc(info[1])+
    (updated?' • última atualização registrada: '+esc(updated):'')+'</p>'+
    (x?.message?'<div class="order-line"><strong>Relato do cliente:</strong> '+esc(x.message)+'</div>':'')+
    (x?.resolution_note?'<div class="notice success" style="margin-top:10px"><strong>Tratativa registrada:</strong> '+esc(x.resolution_note)+'</div>':'')+
    '<div class="admin-support-case-actions">'+link+actions+'</div>'+
    '</article>';
}
function adminSupportQueueApplyFilter(){
  const filter=document.getElementById('admin-support-filter');
  const input=document.getElementById('admin-support-search');
  if(filter)adminSupportQueueFilter=String(filter.value||'pending');
  if(input)adminSupportQueueSearch=String(input.value||'').slice(0,120);
  const allowed=['pending','open','in_review','resolved','all'];
  if(!allowed.includes(adminSupportQueueFilter))adminSupportQueueFilter='pending';
  const query=adminSupportQueueSearch.trim().toLocaleLowerCase('pt-BR');
  let visible=0;
  for(const node of document.querySelectorAll('.admin-support-case')){
    const status=node.getAttribute('data-support-status')||'';
    const text=node.getAttribute('data-support-search')||'';
    const match=(adminSupportQueueFilter==='all'||
      (adminSupportQueueFilter==='pending'&&['open','in_review'].includes(status))||
      adminSupportQueueFilter===status)&&(!query||text.includes(query));
    node.hidden=!match;
    if(match)visible++;
  }
  const count=document.getElementById('admin-support-visible-count');
  if(count)count.textContent=visible+' atendimento(s) exibido(s)';
  const noMatch=document.getElementById('admin-support-no-match');
  if(noMatch)noMatch.hidden=visible!==0;
}
function adminSupportQueueMatches(item,filter,search){
  const category=Object.prototype.hasOwnProperty.call(ADMIN_SUPPORT_CATEGORIES,item?.category)
    ?ADMIN_SUPPORT_CATEGORIES[item.category]:'Assunto registrado';
  const terms=[item?.order_id,category,item?.category,
    Object.prototype.hasOwnProperty.call(ADMIN_SUPPORT_STATUS,item?.status)
      ?ADMIN_SUPPORT_STATUS[item.status][0]:''].join(' ').toLocaleLowerCase('pt-BR');
  const query=String(search||'').trim().toLocaleLowerCase('pt-BR');
  return (filter==='all'||(filter==='pending'&&['open','in_review'].includes(item?.status))||
    filter===item?.status)&&(!query||terms.includes(query));
}
function adminSupportQueueView(cases){
  const pager=adminSupportPagerState();
  const sorted=adminSupportQueueSort([...(cases||[]),...(pager?.items||[])]);
  const pending=sorted.filter(x=>['open','in_review'].includes(x?.status));
  const pendingTotal=Number(pager?.total??adminRuntime.data?.supportCasesPendingTotal??pending.length);
  const more=pager?.hasMore===false?false:pendingTotal>pending.length;
  const open=pending.filter(x=>x.status==='open').length;
  const review=pending.length-open;
  const resolved=sorted.filter(x=>x?.status==='resolved').length;
  const filter=['pending','open','in_review','resolved','all'].includes(adminSupportQueueFilter)
    ?adminSupportQueueFilter:'pending';
  const q=adminSupportQueueSearch.slice(0,120);
  const initial=sorted.filter(x=>adminSupportQueueMatches(x,filter,q)).length;
  return '<section class="section admin-support-queue" id="admin-support-queue">'+
    '<div class="section-head"><div><span class="section-kicker">ATENDIMENTO</span>'+
    '<h2>Fila de solicitações dos clientes</h2>'+
    '<p>Priorize chamados abertos e em análise. Cada atendimento permanece vinculado ao pedido e às decisões auditadas.</p></div>'+
    '<span class="status-pill '+(pendingTotal?'risk':'online')+'">'+pendingTotal+' pendente(s)</span></div>'+
    '<div class="admin-support-queue-kpis">'+
      '<div><small>Aguardam análise</small><strong>'+open+'</strong></div>'+
      '<div><small>Em análise</small><strong>'+review+'</strong></div>'+
      '<div><small>Resolvidos exibidos</small><strong>'+resolved+'</strong></div>'+
    '</div>'+
    '<div class="card flat admin-support-queue-tools"><div class="field-row">'+
      '<div class="input-wrap"><label for="admin-support-filter">Situação</label>'+
      '<select id="admin-support-filter" class="input" onchange="adminSupportQueueApplyFilter()">'+
      [['pending','Pendentes'],['open','Abertos'],['in_review','Em análise'],
       ['resolved','Resolvidos'],['all','Todos carregados']]
        .map(([value,label])=>'<option value="'+value+'" '+(filter===value?'selected':'')+'>'+label+'</option>').join('')+
      '</select></div>'+
      '<div class="input-wrap"><label for="admin-support-search">Localizar atendimento</label>'+
      '<input id="admin-support-search" class="input" maxlength="120" value="'+esc(q)+
      '" placeholder="Pedido, assunto ou situação" oninput="adminSupportQueueApplyFilter()"></div>'+
    '</div><p class="admin-support-queue-disclosure">Primeiro os até 100 atendimentos pendentes mais antigos, depois até 30 resolvidos recentes. Os filtros agem sobre os registros carregados. Dados consultados: '+
      esc(adminRelativeTime(adminRuntime.lastSyncAt))+'.</p>'+
    '<div id="admin-support-visible-count" role="status" aria-live="polite">'+initial+
      ' atendimento(s) exibido(s)</div></div>'+
    '<div class="admin-support-queue-results">'+
      sorted.map(x=>adminSupportCaseCard(x,{visible:adminSupportQueueMatches(x,filter,q)})).join('')+
      '<div id="admin-support-no-match" class="empty card" '+(initial?'hidden':'')+
        '>Nenhum atendimento corresponde aos filtros carregados.</div>'+
    '</div>'+
    (more?'<div class="card flat"><button type="button" class="secondary" onclick="adminSupportLoadMore()" '+
      (pager?.loading?'disabled':'')+'>'+(pager?.loading?'Carregando':'Carregar mais atendimentos pendentes')+
      '</button><small> '+pending.length+' de '+pendingTotal+' pendentes carregados</small></div>':'')+
    (pager?.error?'<p class="notice danger" role="alert">'+esc(pager.error)+'</p>':'')+
    '</section>';
}

function adminProductionRequirementLabel(code){
  return ({
    admin_required:'Administrador ativo',
    real_supply_required:'Primeira oferta real',
    merchant_owner_required:'Responsável da revenda',
    merchant_payment_required:'Forma de pagamento',
    offerable_supply_required:'Capacidade de atender agora',
    live_portals_verification_required:'Portais live e Turnstile'
  })[String(code||'')]||String(code||'Pendência');
}
function adminSecurityBlockerLabel(code){
  return ({
    browser_sensitive_table_acl:'Acesso direto do navegador a tabelas sensíveis detectado.',
    sensitive_table_rls_disabled:'RLS desativado em tabela sensível.',
    admin_rpc_browser_exposure:'RPC administrativa privilegiada exposta ao navegador.',
    live_portals_verification_required:'Portais oficiais sem verificação técnica recente e consistente.'
  })[String(code||'')]||String(code||'Bloqueio técnico');
}
function adminLaunchControl(readiness={}){
  const security=Array.isArray(readiness.securityBlockers)?readiness.securityBlockers:[];
  const warningDetails=Array.isArray(readiness.warningDetails)?readiness.warningDetails:[];
  const mode=String(readiness.operationMode|| (readiness.commerceEnabled?'LIVE':'PRELAUNCH')).toUpperCase();
  const readinessState=String(readiness.readinessState|| (security.length?'BLOCKED_SECURITY':warningDetails.length?'READY_WITH_WARNINGS':'READY'));
  const canActivate=readiness.canActivateOperation===true;
  const canOpenPlatform=security.length===0&&readiness.portalsFresh===true&&Number(readiness.activeAdminCount)>0;
  const verifiedAt=readiness.portalsVerifiedAt
    ? new Date(readiness.portalsVerifiedAt).toLocaleString('pt-BR')
    : 'ainda não verificados';
  const sourceSha=String(readiness.portalsSourceSha||'');
  const stateClass=readinessState==='READY'?'online':readinessState==='BLOCKED_SECURITY'?'offline':'risk';
  const modeClass=['PILOT','LIVE'].includes(mode)?'online':mode==='PAUSED'?'offline':'risk';
  const warnings=warningDetails.map(item=>{
    const confirmed=item.confirmed===true;
    const expiry=item.expiresAt?new Date(item.expiresAt).toLocaleString('pt-BR'):null;
    return `<article class="order-card">
      <div class="order-head"><div><div class="order-id">${esc(adminProductionRequirementLabel(item.key))}</div><div class="tiny muted">${esc(item.condition||'Pendência operacional')}</div></div><span class="status-pill ${confirmed?'online':'risk'}">${confirmed?'CONFIRMADO PELO ADMIN':esc(item.status||'PENDENTE')}</span></div>
      <div class="order-line"><strong>Risco:</strong> ${esc(item.risk||'Pendência operacional.')}</div>
      <div class="order-line"><strong>Recomendação:</strong> ${esc(item.recommendation||'Revisar antes de operar.')}</div>
      ${item.reason?`<div class="notice success" style="margin-top:10px"><strong>Decisão registrada:</strong> ${esc(item.reason)}${expiry?' • válida até '+esc(expiry):''}</div>`:''}
      ${!confirmed?adminLaunchRequirementDecisionUI(item.key):''}
    </article>`;
  }).join('');
  const securityHtml=security.length
    ? `<div class="notice danger"><strong>Bloqueios críticos — não podem ser ignorados</strong><br>${security.map(x=>'• '+esc(adminSecurityBlockerLabel(x))).join('<br>')}</div>`
    : '<div class="notice success"><strong>Segurança estrutural sem bloqueios detectados.</strong><br>RLS, ACLs privilegiadas e autoridade administrativa permanecem fail-closed.</div>';

  return `<section class="section"><div class="section-head"><div><span class="section-kicker">CENTRAL DE PRODUÇÃO</span><h2>Operação real sob controle do administrador</h2><p>Segurança técnica continua obrigatória. Pendências comerciais e operacionais são exibidas com risco, recomendação e decisão auditada.</p></div><div class="order-actions"><span class="status-pill ${stateClass}">${esc(adminReadinessStateLabel(readinessState))}</span><span class="status-pill ${modeClass}">${esc(adminOperationModeLabel(mode))}</span></div></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Admins ativos</span><strong>${Number(readiness.activeAdminCount||0)}</strong></div>
      <div class="kpi"><span class="label">Revendas configuradas</span><strong>${Number(readiness.configuredMerchantCount||0)}</strong></div>
      <div class="kpi"><span class="label">Owner pronto</span><strong>${Number(readiness.ownerReadyMerchantCount||0)}</strong></div>
      <div class="kpi"><span class="label">Pagamento pronto</span><strong>${Number(readiness.paymentReadyMerchantCount||0)}</strong></div>
      <div class="kpi"><span class="label">Ofertável agora</span><strong>${Number(readiness.offerReadyMerchantCount||0)}</strong><small>${readiness.availableNow?'há oferta real possível':'nenhuma oferta real possível'}</small></div>
      <div class="kpi"><span class="label">Portais</span><strong>${readiness.portalsFresh?'OK':'ATENÇÃO'}</strong><small>${esc(verifiedAt)}</small></div>
    </div>
    <div class="card flat form-stack" style="margin-top:12px">
      ${securityHtml}
      ${warningDetails.length?`<div><strong>Alertas operacionais</strong><div class="tiny muted" style="margin-top:4px">Resolva a condição ou registre conscientemente a decisão administrativa antes de ativar novos pedidos.</div></div>${warnings}`:'<div class="notice success"><strong>Checklist operacional recomendado concluído.</strong></div>'}
      ${sourceSha?`<small class="field-help">Bundle live atestado: <code>${esc(sourceSha.slice(0,12))}…</code></small>`:''}
      ${adminOperationModePicker(mode)}
      <div class="order-actions">
        <button class="secondary" onclick="adminVerifyLaunchPortals()">Verificar portais live</button>
        ${mode==='PRELAUNCH'
          ?`<button class="primary" ${canOpenPlatform?'':'disabled'} onclick="adminSetOperationMode('LIVE')">ATIVAR PLATAFORMA</button>`
          :['PILOT','LIVE'].includes(mode)
            ?'<button class="danger-btn" onclick="adminSetOperationMode(\'PAUSED\')">Pausar a plataforma</button>'
            :''}
        ${mode==='LIVE'&&!readiness.commerceEnabled
          ?`<span class="status-pill risk">Pedidos físicos aguardam ofertas reais</span>`:''
        }
        ${mode==='LIVE'&&!readiness.commerceEnabled&&canActivate
          ?`<button class="secondary" onclick="adminSetOperationMode('LIVE')">Autorizar pedidos físicos</button>`:''
        }
        ${mode==='PILOT'?`<button class="secondary" ${canActivate?'':'disabled'} onclick="adminSetOperationMode('LIVE')">Confirmar operação normal</button>`:''}
        ${mode==='PAUSED'?'<button class="ghost" onclick="adminSetOperationMode(\'PRELAUNCH\')">Voltar para configuração</button>':''}
      </div>
      <small class="field-help">${security.length?'A ativação está bloqueada por segurança.':canActivate?'Abertura de pedidos físicos depende de oferta comprovada.':'Há alertas ainda não confirmados.'} O controle de novos pedidos preserva pedidos existentes e bloqueia apenas novas compras.</small>
    </div>
  </section>`;
}

function adminOrderStatusLabel(status){
  return ({
    OFFERED_TO_MERCHANT:'AGUARDANDO PARCEIRO',
    MERCHANT_ACCEPTED:'ACEITO',
    PREPARING:'PREPARANDO',
    AT_RISK:'EM RISCO',
    REASSIGNING:'REATRIBUINDO',
    REQUOTE_REQUIRED:'CONFIRMAÇÃO DE PREÇO',
    OUT_FOR_DELIVERY:'A CAMINHO',
    ARRIVING:'CHEGANDO',
    DELIVERED:'ENTREGUE',
    SETTLED:'CONCLUÍDO',
    CANCELLED:'CANCELADO'
  })[String(status||'')]||String(status||'—');
}
function adminOrderIsLate(o){
  const now=Date.now();
  if(['DELIVERED','SETTLED','CANCELLED'].includes(o.status))return false;
  const promised=Date.parse(o.promised_by||'');
  const dispatch=Date.parse(o.dispatch_due_at||'');
  if(Number.isFinite(promised)&&promised<now)return true;
  if(['PREPARING','AT_RISK'].includes(o.status)&&Number.isFinite(dispatch)&&dispatch<now)return true;
  return false;
}
function adminControlOrderCard(o){
  const merchant=(adminRuntime.data?.merchants||[]).find(x=>x.id===o.merchant_id);
  const proposed=(adminRuntime.data?.merchants||[]).find(x=>x.id===o.proposed_merchant_id);
  const items=(o.items||[]).map(i=>`${Number(i.quantity||0)}× ${esc(i.product_name||i.product_code||'Item')}`).join(' • ');
  const late=adminOrderIsLate(o);
  const risk=['AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(o.status)||late;
  const rescueable=['OFFERED_TO_MERCHANT','PREPARING','AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(o.status)&&!o.dispatched_at;
  const cancellable=rescueable;
  const postDispatchIncident=['OUT_FOR_DELIVERY','ARRIVING'].includes(o.status)&&!!o.dispatched_at;
  const customerPhone=String(o.customer_phone_digits||'').replace(/\D/g,'');
  const merchantWhatsapp=String(merchant?.businessDetails?.whatsapp||'').replace(/\D/g,'');
  const statusClass=['DELIVERED','SETTLED'].includes(o.status)?'online':o.status==='CANCELLED'?'offline':risk?'offline':'risk';
  const destination=[o.address_text,o.address_complement,o.delivery_reference].filter(Boolean).join(' • ');
  return `<article class="order-card ${risk?'new':''}">
    <div class="order-head"><div><div class="order-id">${esc(o.public_code||o.id)}</div><div class="tiny muted">${items||'Itens não carregados'}</div></div><div style="text-align:right"><span class="status-pill ${statusClass}">${esc(adminOrderStatusLabel(o.status))}</span>${late?'<div class="tiny" style="margin-top:4px"><strong>ATRASADO</strong></div>':''}</div></div>
    <div class="order-line"><strong>${adminMoney(o.total_cents)}</strong> • pagamento ${esc(String(o.payment_method||'—').toUpperCase())} • versão ${Number(o.version||0)}</div>
    <div class="order-line"><strong>Revenda:</strong> ${esc(merchant?.name||o.supplier_name_snapshot||'Ainda não definida')}${proposed?' • alternativa '+esc(proposed.name):''}</div>
    ${destination?`<div class="order-line"><strong>Entrega:</strong> ${esc(destination)}</div>`:''}
    ${o.risk_reason?`<div class="notice danger" style="margin-top:8px"><strong>Risco:</strong> ${esc(o.risk_reason)}</div>`:''}
    <div class="tiny muted">Atualizado ${esc(formatDateTime(o.updated_at))}${o.promised_by?' • prometido '+esc(formatDateTime(o.promised_by)):''}</div>
    <div class="order-actions">
      <button class="ghost small" onclick="adminOpenEntity('order','${o.id}')">Abrir 360°</button>
      ${customerPhone?`<button class="ghost small" onclick="adminOpenWhatsapp('${customerPhone}')">Cliente</button>`:''}
      ${merchantWhatsapp?`<button class="ghost small" onclick="adminOpenWhatsapp('${merchantWhatsapp}')">Revenda</button>`:''}
    </div>
    <details class="admin-order-actions"><summary>Intervir no pedido (marcar motivo)</summary>
      ${adminOrderActionChoice(o,'note','Registrar observação','secondary')}
      ${rescueable?adminOrderActionChoice(o,'rescue','Buscar outra revenda','secondary'):''}
      ${cancellable?adminOrderActionChoice(o,'cancel','Cancelar antes da saída','danger-btn'):''}
      ${postDispatchIncident?adminOrderActionChoice(o,'cancel-after-dispatch','Encerrar entrega com falha','danger-btn'):''}
    </details>
    ${postDispatchIncident?'<small class="field-help">Use apenas quando a entrega falhou definitivamente depois da saída. O pedido será encerrado e o cashback liberado, mas o estoque NÃO será devolvido automaticamente; a revenda deve reconciliar fisicamente o produto.</small>':''}
  </article>`;
}
// Browser-only, superadmin-accessible presentation of the order lifecycle.
// All three perspectives share ONE synthetic in-tab model. This is NOT the
// production Buyer/Merchant API; canonical APIs are verified by isolated CI.
const ADMIN_ORDER_DEMO_STEPS=['OFFERED_TO_MERCHANT','PREPARING','OUT_FOR_DELIVERY','ARRIVING','SETTLED'];
const ADMIN_ORDER_DEMO_KEY='tamao-admin-orders-demo-v2';
const ADMIN_ORDER_DEMO_TTL_MS=8*60*60*1000;
const ADMIN_ORDER_DEMO_FIXTURES=[
  {id:'DEMO-001',product:'Gás P13',quantity:1,amountCents:11590,pin:'4826'},
  {id:'DEMO-002',product:'Água 20 L',quantity:2,amountCents:3180,pin:'5937'},
  {id:'DEMO-003',product:'Carvão 4 kg',quantity:1,amountCents:2500,pin:'6148'}
];
let adminOrderDemoState=null;
function adminOrderDemoAllowed(){
  return adminReady()&&adminCurrentRole()==='superadmin'
    &&adminRuntime.section==='orders'
    &&!!adminRuntime.session?.user?.id;
}
function adminOrderDemoForget(){
  adminOrderDemoState=null;
  try{sessionStorage.removeItem(ADMIN_ORDER_DEMO_KEY)}catch{}
}
function adminOrderDemoLoad(){
  try{
    const raw=sessionStorage.getItem(ADMIN_ORDER_DEMO_KEY);
    if(!raw)return null;
    const saved=JSON.parse(raw);
    const actorId=String(adminRuntime.session?.user?.id||'');
    if(saved?.v!==2||saved.actorId!==actorId||
       !Number.isFinite(saved.expiresAt)||saved.expiresAt<=Date.now()||
       !Array.isArray(saved.steps)||saved.steps.length!==3||
       !Array.isArray(saved.cancelled)||saved.cancelled.length!==3){
      adminOrderDemoForget();return null;
    }
    return {
      actorId,viewRole:['admin','customer','merchant'].includes(saved.viewRole)?saved.viewRole:'admin',
      items:ADMIN_ORDER_DEMO_FIXTURES.map((f,i)=>({
        ...f,step:Number.isInteger(saved.steps[i])&&saved.steps[i]>=0&&
          saved.steps[i]<ADMIN_ORDER_DEMO_STEPS.length?saved.steps[i]:0,
        cancelled:saved.cancelled[i]===true,error:''
      }))
    };
  }catch{return null}
}
function adminOrderDemoCurrent(){
  if(!adminOrderDemoAllowed())return null;
  const actorId=String(adminRuntime.session.user.id);
  if(adminOrderDemoState?.actorId!==actorId)adminOrderDemoState=adminOrderDemoLoad();
  return adminOrderDemoState;
}
function adminOrderDemoSave(){
  const state=adminOrderDemoState;
  if(!state)return;
  try{
    sessionStorage.setItem(ADMIN_ORDER_DEMO_KEY,JSON.stringify({
      v:2,actorId:state.actorId,expiresAt:Date.now()+ADMIN_ORDER_DEMO_TTL_MS,
      viewRole:state.viewRole,steps:state.items.map(x=>x.step),
      cancelled:state.items.map(x=>x.cancelled===true)
    }));
  }catch{}
}
function adminOrderDemoCreate(){
  if(!adminOrderDemoAllowed())return;
  adminOrderDemoState={
    actorId:String(adminRuntime.session.user.id),viewRole:'admin',
    items:ADMIN_ORDER_DEMO_FIXTURES.map(f=>({...f,step:0,cancelled:false,error:''}))
  };
  adminOrderDemoSave();render();
}
function adminOrderDemoSelectRole(role){
  const state=adminOrderDemoCurrent();
  if(!state||!['admin','customer','merchant'].includes(role))return;
  state.viewRole=role;state.items.forEach(x=>x.error='');
  adminOrderDemoSave();render();
}
// The original Admin shortcut is intentionally only a VISUAL step advance.
function adminOrderDemoAdvance(id){
  const state=adminOrderDemoCurrent();
  if(!state||state.viewRole!=='admin')return;
  const order=state.items.find(x=>x.id===id);
  if(!order||order.cancelled||order.step>=ADMIN_ORDER_DEMO_STEPS.length-1)return;
  order.step++;adminOrderDemoSave();render();
}
function adminOrderDemoAction(id,action){
  const state=adminOrderDemoCurrent();
  if(!state)return;
  const order=state.items.find(x=>x.id===id);
  if(!order||order.cancelled||order.step===4)return;
  const status=ADMIN_ORDER_DEMO_STEPS[order.step];
  const customer=state.viewRole==='customer';
  const merchant=state.viewRole==='merchant';
  if(customer&&action==='cancel'&&['OFFERED_TO_MERCHANT','PREPARING'].includes(status)){
    order.cancelled=true;
  }else if(merchant&&action==='accept'&&status==='OFFERED_TO_MERCHANT'){
    order.step=1;
  }else if(merchant&&action==='reject'&&status==='OFFERED_TO_MERCHANT'){
    order.cancelled=true;
  }else if(merchant&&action==='dispatch'&&status==='PREPARING'){
    order.step=2;
  }else if(merchant&&action==='arriving'&&status==='OUT_FOR_DELIVERY'){
    order.step=3;
  }else if(merchant&&action==='complete'&&status==='ARRIVING'){
    const pin=String(document.getElementById('admin-order-demo-pin-'+id)?.value||'').trim();
    const attested=document.getElementById('admin-order-demo-paid-'+id)?.checked===true;
    if(pin!==order.pin||!attested){
      order.error=pin!==order.pin?'PIN fictício incorreto. Veja o código na visão Cliente.':
        'Confirme o recebimento fictício na entrega.';
      render();return;
    }
    order.step=4;
  }else{return}
  order.error='';
  adminOrderDemoSave();render();
}
function adminOrderDemoClear(){
  if(!adminOrderDemoAllowed())return;
  adminOrderDemoForget();render();
}
function adminOrderDemoView(){
  if(!adminOrderDemoAllowed())return '';
  const state=adminOrderDemoCurrent();
  const items=state?.items||[];
  const viewRole=state?.viewRole||'admin';
  const roleNames={customer:'Cliente fictício',merchant:'Revenda fictícia',admin:'Admin — acompanhamento'};
  const actions=items.map(x=>{
    const status=x.cancelled?'CANCELLED':ADMIN_ORDER_DEMO_STEPS[x.step];
    const terminal=x.cancelled||x.step===ADMIN_ORDER_DEMO_STEPS.length-1;
    let buttons='';
    if(!terminal){
      if(viewRole==='admin'){
        buttons='<button class="secondary small" type="button" onclick="adminOrderDemoAdvance(\''+x.id+'\')">Avançar etapa fictícia</button>';
      }else if(viewRole==='customer'&&x.step<=1){
        buttons='<button class="secondary small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'cancel\')">Cancelar pedido fictício</button>';
      }else if(viewRole==='merchant'){
        if(x.step===0){
          buttons='<button class="primary small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'accept\')">Aceitar pedido</button>'+
            '<button class="ghost small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'reject\')">Recusar</button>';
        }else if(x.step===1){
          buttons='<button class="secondary small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'dispatch\')">Saiu para entrega</button>';
        }else if(x.step===2){
          buttons='<button class="secondary small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'arriving\')">Chegando ao cliente</button>';
        }else if(x.step===3){
          buttons='<div class="form-grid">'+
            '<label class="input-wrap">PIN do cliente (simulação)<input class="input" id="admin-order-demo-pin-'+x.id+'" inputmode="numeric" type="text" maxlength="4" autocomplete="off" placeholder="4 dígitos"></label>'+
            '<label class="input-wrap"><input id="admin-order-demo-paid-'+x.id+'" type="checkbox"> Pagamento fictício recebido na entrega</label></div>'+
            '<button class="primary small" type="button" onclick="adminOrderDemoAction(\''+x.id+'\',\'complete\')">Confirmar entrega fictícia</button>';
        }
      }
    }
    const step=x.cancelled?'Cancelado':(x.step+1)+' de '+ADMIN_ORDER_DEMO_STEPS.length;
    const buyerPin=viewRole==='customer'&&!terminal&&x.step>=2?
      '<div class="order-line">Código de entrega fictício (só na visão Cliente): <strong>'+x.pin+'</strong></div>':'';
    const statusText=status==='CANCELLED'?'Cancelado':adminOrderStatusLabel(status);
    return '<article class="order-card" data-demo-only="true" data-demo-status="'+status+'">'+
      '<div class="order-head"><div><div class="order-id">'+x.id+' · FICTÍCIO</div>'+
      '<strong>'+esc(x.product)+'</strong><small> · '+x.quantity+' unidade(s)</small></div>'+
      '<span class="status-pill '+(terminal&&!x.cancelled?'online':'risk')+'">'+esc(statusText)+'</span></div>'+
      '<div class="order-line">Produto: <strong>'+adminMoney(x.amountCents)+
      '</strong> · entrega ilustrativa: '+adminMoney(400)+'</div>'+
      '<div class="order-line">Total fictício: <strong>'+adminMoney(x.amountCents+400)+'</strong></div>'+
      '<div class="order-line">Etapa: '+step+' · nenhuma revenda foi notificada</div>'+
      buyerPin+(x.error?'<p class="notice danger" role="alert">'+esc(x.error)+'</p>':'')+
      '<div class="order-actions">'+(terminal?(x.cancelled?'Demonstração cancelada':'Demonstração concluída'):buttons)+'</div>'+
    '</article>';
  }).join('');
  const tabs=state?['customer','merchant','admin'].map(r=>
    '<button class="'+(viewRole===r?'primary':'secondary')+' small" type="button" '+
    'aria-pressed="'+(viewRole===r)+'" onclick="adminOrderDemoSelectRole(\''+r+'\')">'+
    roleNames[r]+'</button>').join(''):'';
  return '<section class="section" aria-label="Pedidos de demonstração sem operações reais">'+
    '<div class="section-head"><div><span class="section-kicker">LABORATÓRIO VISUAL SEM OPERAÇÕES REAIS</span>'+
    '<h2>Pedidos de teste — sem revendas reais</h2>'+
    '<p>Simule cliente, revenda e administrador acompanhando os mesmos três pedidos fictícios, sem criar dados comerciais.</p></div></div>'+
    '<div class="notice"><strong>NÃO SÃO PEDIDOS REAIS.</strong> As três visões abaixo são apenas '+
    'uma representação local no navegador do Admin, NÃO os outros dois portais reais. '+
    'Os pedidos verdadeiros das APIs são testados separadamente em Supabase descartável. '+
    'A simulação fica nesta aba por até 8 horas e é apagada ao sair do Admin.</div>'+
    '<div class="order-actions" style="margin-top:12px">'+
    '<button class="primary" type="button" onclick="adminOrderDemoCreate()">Criar 3 pedidos fictícios</button>'+
    (items.length?'<button class="ghost" type="button" onclick="adminOrderDemoClear()">Limpar testes</button>':'')+
    '</div>'+
    (items.length?'<div class="card flat" style="margin-top:12px"><strong>Alternar perspectiva da mesma operação</strong>'+
      '<div class="order-actions" style="margin-top:8px">'+tabs+'</div>'+
      '<p class="tiny muted">Visão atual: '+roleNames[viewRole]+'. Na visão Revenda, aceite, despache e conclua usando o PIN mostrado ao Cliente; também é possível cancelar e recusar.</p></div>'+
      '<div style="margin-top:12px">'+actions+'</div>':
      '<div class="empty card" style="margin-top:12px">Nenhuma simulação nesta aba. Pedidos comerciais reais aparecem separadamente na Torre de Controle abaixo.</div>')+
    '<small class="field-help">Os valores são exemplos, não ofertas ou pagamentos. '+
    '<a href="https://github.com/carloskk07/gassg/actions/workflows/isolated-supabase-integration.yml" target="_blank" rel="noopener noreferrer">Ver testes das APIs reais no GitHub</a>.</small>'+
  '</section>';
}

function adminControlTower(d){
  if(!adminRoleCanSection('orders'))return '';
  if(!Array.isArray(d?.controlOrders))return '<section class="section admin-operations-tower"><div class="notice" role="status"><strong>Consulta de pedidos indisponível.</strong> Atualize o painel antes de concluir que não há pedidos.</div></section>';
  const orders=d.controlOrders;
  const terminal=new Set(['DELIVERED','SETTLED','CANCELLED']);
  const active=orders.filter(o=>!terminal.has(o.status));
  const waiting=active.filter(o=>o.status==='OFFERED_TO_MERCHANT');
  const isRisk=o=>['AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(o.status)||adminOrderIsLate(o);
  const risks=active.filter(isRisk);
  const delivery=active.filter(o=>['OUT_FOR_DELIVERY','ARRIVING'].includes(o.status));
  const priority=o=>isRisk(o)?0:o.status==='OFFERED_TO_MERCHANT'?1:['OUT_FOR_DELIVERY','ARRIVING'].includes(o.status)?2:3;
  const deadline=o=>{
    const dates=[o.promised_by,o.dispatch_due_at].map(v=>Date.parse(v||'')).filter(Number.isFinite);
    return dates.length?Math.min(...dates):Infinity;
  };
  const ranked=active.slice().sort((a,b)=>priority(a)-priority(b)||
    (deadline(a)===deadline(b)?0:deadline(a)<deadline(b)?-1:1));
  const recent=orders.filter(o=>terminal.has(o.status)).slice(0,12);
  return `<section class="section admin-operations-tower">
    <div class="section-head"><div><span class="section-kicker">TORRE DE CONTROLE • PEDIDOS REAIS</span><h2>Pedidos agora</h2><p>Prioridades primeiro, seguidas de aceites e entregas. Resgate preserva estoque, capacidade, compliance e confirmação de preço.</p></div><span class="status-pill ${risks.length?'offline':'online'}">${risks.length} em risco na consulta</span></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Ativos</span><strong>${active.length}</strong></div>
      <div class="kpi"><span class="label">Aguardando aceite</span><strong>${waiting.length}</strong></div>
      <div class="kpi"><span class="label">Em risco/atrasados</span><strong>${risks.length}</strong></div>
      <div class="kpi"><span class="label">Em entrega</span><strong>${delivery.length}</strong></div>
    </div>
    <p class="tiny muted">Contagens sobre os registros carregados. Um pedido pode estar em mais de um indicador; não some os cartões. A consulta não altera pedidos.</p>
    <div class="admin-operations-active" aria-label="Fila de pedidos ativos">${ranked.length?ranked.map(adminControlOrderCard).join(''):'<div class="empty card">Nenhum pedido ativo nos registros carregados.</div>'}</div>
    ${recent.length?`<details id="admin-operations-recent" class="admin-operations-recent"><summary>Histórico recente • ${recent.length} pedido(s) concluído(s) ou cancelado(s)</summary><div class="admin-operations-history">${recent.map(adminControlOrderCard).join('')}</div></details>`:''}
  </section>`;
}

function adminBpsPct(bps){
  const n=Number(bps||0)/100;
  return Number.isInteger(n)?String(n):n.toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
}
const ADMIN_REGISTRY_REASON_OPTIONS=Object.freeze({
  category_create:[['organize','Criar categoria para organizar produtos gerais'],['new_scope','Adicionar categoria conforme demanda do catálogo']],
  category_activate:[['verified','Revisão de categoria concluída para ativação'],['reopen','Reabrir categoria anteriormente pausada']],
  category_pause:[['review','Pausar categoria para revisão'],['obsolete','Categoria sem uso atual; pausar novos cadastros']],
  product_create:[['new_catalog','Adicionar produto geral ao catálogo para revisão'],['new_demand','Cadastrar produto geral por demanda identificada']],
  product_activate:[['reviewed','Produto revisado e liberado para exibição'],['resumed','Retomar produto geral anteriormente pausado']],
  product_pause:[['review','Pausar produto enquanto passa por revisão'],['availability','Suspender produto por indisponibilidade informada']]
});
function adminRegistryReasonSelect(id,action){
  const options=ADMIN_REGISTRY_REASON_OPTIONS[action]||[];
  return '<div class="input-wrap"><label for="'+esc(id)+'">Motivo da decisão (marque uma opção)</label>'+
    '<select id="'+esc(id)+'" class="input"><option value="">Selecione o motivo</option>'+
    options.map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')+
    '</select></div>';
}
function adminRegistrySelectedReason(id,action){
  const key=String(document.getElementById(id)?.value||'');
  const option=(ADMIN_REGISTRY_REASON_OPTIONS[action]||[]).find(([value])=>value===key);
  return option?option[1]+'.':null;
}
function adminRegistrySuggestCode(sourceId,targetId,kind){
  const source=document.getElementById(sourceId),target=document.getElementById(targetId);
  if(!source||!target||target.dataset.manual==='1')return;
  let result=String(source.value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');
  result=(kind==='category'?result.toLowerCase():result.toUpperCase()).slice(0,kind==='category'?40:32);
  if(!/^[a-zA-Z]/.test(result))result='';
  target.value=result;
  target.dataset.generated=result;
}
function adminProductRegistrySection(d){
  const registry=d.productRegistry||{};
  const categories=Array.isArray(registry.categories)?registry.categories:[];
  const profiles=Array.isArray(registry.products)?registry.products:[];
  const general=profiles.filter(x=>x.delivery_class==='household_general');
  const glpGas=profiles.filter(x=>/^P([1-9][0-9]?)$/.test(String(x.product_code||'')));
  const glpContainers=profiles.filter(x=>/^P([1-9][0-9]?)_CONTAINER$/.test(String(x.product_code||'')));
  const selectableCategories=categories.filter(x=>x.active&&x.category_key!=='glp');
  const categoryOptions=categories.map(cat=>`<option value="${esc(cat.category_key)}">${esc(cat.category_name)}</option>`).join('');
  const categoryCards=categories.map(cat=>`<div class="list-row">
    <div><strong>${esc(cat.category_name)}</strong><br><small>${esc(cat.category_key)} • ordem ${Number(cat.sort_order||100)}</small></div>
    <div class="order-actions">${adminRegistryReasonSelect('registry-category-reason-'+cat.category_key,cat.active?'category_pause':'category_activate')}<span class="status-pill ${cat.active?'online':'offline'}">${cat.active?'ATIVA':'PAUSADA'}</span><button class="${cat.active?'danger-btn':'secondary'} small" onclick="adminToggleProductCategory('${esc(cat.category_key)}',${cat.active?'false':'true'},${Number(cat.sort_order||100)})">${cat.active?'Pausar':'Ativar'}</button></div>
  </div>`).join('');
  const productRows=general.map(item=>`<div class="list-row admin-registry-product" data-product-search="${esc((String(item.product_name||'')+' '+String(item.product_code||'')).toLowerCase())}" data-product-category="${esc(item.category_key||'')}">
    <div><strong>${esc(item.product_name)}</strong><br><small>${esc(item.product_code)} • ${esc(item.category_key)} • ordem ${Number(item.sort_order||100)}</small></div>
    <div class="order-actions">${adminRegistryReasonSelect('registry-product-reason-'+item.product_code,item.active?'product_pause':'product_activate')}<span class="status-pill ${item.active?'online':'offline'}">${item.active?'ATIVO':'PAUSADO'}</span><button class="${item.active?'danger-btn':'secondary'} small" onclick="adminSetProductActive('${esc(item.product_code)}',${item.active?'false':'true'})">${item.active?'Pausar':'Ativar'}</button></div>
  </div>`).join('');
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">CATÁLOGO DA PLATAFORMA</span><h2>Categorias e produtos</h2><p>Produtos gerais podem ser criados sem novo deploy. A família GLP P1–P90 e seus vasilhames permanece canônica e protegida.</p></div></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Categorias</span><strong>${categories.length}</strong></div>
      <div class="kpi"><span class="label">Produtos gerais</span><strong>${general.length}</strong></div>
      <div class="kpi"><span class="label">Cargas GLP</span><strong>${glpGas.length}</strong></div>
      <div class="kpi"><span class="label">Vasilhames GLP</span><strong>${glpContainers.length}</strong></div>
    </div>
    <div class="card flat" style="margin-top:12px">
      <div class="field-row">
        <div class="input-wrap"><label for="registry-search">Buscar produto</label><input id="registry-search" class="input" maxlength="120" placeholder="Nome ou código" oninput="adminFilterRegistry()"></div>
        <div class="input-wrap"><label for="registry-category-filter">Filtrar categoria</label><select id="registry-category-filter" class="input" onchange="adminFilterRegistry()"><option value="">Todas</option>${categoryOptions}</select></div>
      </div>
      <small class="field-help">O filtro é somente visual; ativação e pausa continuam sendo decisões auditadas no servidor.</small>
    </div>
    <div class="card flat form-stack" style="margin-top:12px">
      <h3>Nova categoria</h3>
      <div class="field-row">
        <div class="input-wrap"><label for="registry-category-key">Chave</label><input id="registry-category-key" class="input" maxlength="40" placeholder="Gerado pelo nome" oninput="this.dataset.manual='1'"></div>
        <div class="input-wrap"><label for="registry-category-name">Nome</label><input id="registry-category-name" class="input" maxlength="80" placeholder="Bebidas" oninput="adminRegistrySuggestCode('registry-category-name','registry-category-key','category')"></div>
        <div class="input-wrap"><label for="registry-category-sort">Ordem</label><input id="registry-category-sort" class="input" type="number" min="0" max="10000" step="1" value="100"></div>
      </div>
      ${adminRegistryReasonSelect('registry-category-reason','category_create')}
      <button class="secondary" onclick="adminCreateProductCategory()">Criar categoria</button>
      <div class="divider"></div>
      <h3>Novo produto geral</h3>
      <div class="field-row">
        <div class="input-wrap"><label for="registry-product-code">Código</label><input id="registry-product-code" class="input" maxlength="32" placeholder="Gerado pelo nome" oninput="this.dataset.manual='1'"></div>
        <div class="input-wrap"><label for="registry-product-name">Nome</label><input id="registry-product-name" class="input" maxlength="120" placeholder="Refrigerante 2 L" oninput="adminRegistrySuggestCode('registry-product-name','registry-product-code','product')"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="registry-product-category">Categoria</label><select id="registry-product-category" class="input">${selectableCategories.map(cat=>`<option value="${esc(cat.category_key)}">${esc(cat.category_name)}</option>`).join('')}</select></div>
        <div class="input-wrap"><label for="registry-product-sort">Ordem</label><input id="registry-product-sort" class="input" type="number" min="0" max="10000" step="1" value="100"></div>
      </div>
      <label class="check-row"><input id="registry-product-visible" type="checkbox" checked><span><strong>Visível ao cliente</strong><small>Só aparece na vitrine quando houver oferta configurada.</small></span></label>
      <label class="check-row"><input id="registry-product-merchant" type="checkbox" checked><span><strong>Revendas podem adicionar ao catálogo</strong><small>A revenda ainda precisa definir preço, estoque e disponibilidade.</small></span></label>
      ${adminRegistryReasonSelect('registry-product-reason','product_create')}
      <button class="primary" onclick="adminCreateRegistryProduct()" ${selectableCategories.length?'':'disabled'}>Cadastrar produto</button>
      ${selectableCategories.length?'':'<div class="notice danger">Crie ou ative uma categoria geral antes de cadastrar produto.</div>'}
    </div>
    <div class="card flat" style="margin-top:12px"><h3>Categorias</h3><div class="list">${categoryCards||'<div class="tiny muted">Nenhuma categoria cadastrada.</div>'}</div></div>
    <div class="card flat" style="margin-top:12px"><h3>Produtos gerais • <span id="registry-visible-count">${general.length}</span> visível(is)</h3><div class="list">${productRows||'<div class="tiny muted">Nenhum produto geral cadastrado.</div>'}</div></div>
  </section>`;
}

function adminCommercialPolicySection(d){
  const p=d.commercialPolicy;
  const validInteger=(value,max,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
  if(!p||typeof p.active!=='boolean'||!validInteger(p.policy_version,Number.MAX_SAFE_INTEGER,1)||
    !['platform_fee_bps','variable_cost_bps','minimum_contribution_bps','cashback_bps','direct_referral_bps'].every(k=>validInteger(p[k],5000))||
    !validInteger(p.commission_hold_hours,2160))
    return `<section class="section"><div class="notice danger"><strong>Política comercial indisponível.</strong><br>Dados incompletos ou inválidos da autoridade financeira. Atualize o painel antes de editar; nenhum percentual será presumido.</div></section>`;
  const fee=Number(p.platform_fee_bps||0);
  const variable=Number(p.variable_cost_bps||0);
  const contribution=Number(p.minimum_contribution_bps||0);
  const cashback=Number(p.cashback_bps||0);
  const referral=Number(p.direct_referral_bps||0);
  const rewards=cashback+referral;
  const headroom=fee-variable-contribution-rewards;
  const per100=(bps)=>adminMoney(Math.floor(10000*Number(bps||0)/10000));
  return `<section class="section">
    <div class="section-head"><div><span class="section-kicker">ECONOMIA GLOBAL E INCENTIVOS</span><h2>Política econômica</h2><p>Custos, contribuição mínima, cashback e indicação são globais. Para revendas reais, a taxa efetiva TAMÃO vem do plano de cobrança da revenda; o percentual global abaixo é apenas fallback/compatibilidade. Pedidos existentes preservam o snapshot vigente quando foram criados.</p></div><span class="status-pill ${p.active?'online':'offline'}">V${Number(p.policy_version||1)} • ${p.active?'ATIVA':'INATIVA'}</span></div>
    <div class="merchant-kpis">
      <div class="kpi"><span class="label">Taxa global de fallback</span><strong>${adminBpsPct(fee)}%</strong><small>não substitui a taxa do plano da revenda</small></div>
      <div class="kpi"><span class="label">Reserva variável</span><strong>${adminBpsPct(variable)}%</strong><small>${per100(variable)} por R$ 100</small></div>
      <div class="kpi"><span class="label">Contribuição mínima</span><strong>${adminBpsPct(contribution)}%</strong><small>${per100(contribution)} por R$ 100</small></div>
      <div class="kpi"><span class="label">Cashback</span><strong>${adminBpsPct(cashback)}%</strong><small>${per100(cashback)} por R$ 100</small></div>
      <div class="kpi"><span class="label">Indicação</span><strong>${adminBpsPct(referral)}%</strong><small>${per100(referral)} por R$ 100</small></div>
      <div class="kpi"><span class="label">${headroom<0?'Déficit econômico (fallback)':'Folga econômica'}</span><strong>${adminBpsPct(Math.abs(headroom))}%</strong><small>${per100(Math.abs(headroom))} por R$ 100 no pior caso</small></div>
    </div>
    <div class="card flat form-stack" style="margin-top:12px">
      <label class="check-row"><input id="policy-active" type="checkbox" ${p.active?'checked':''} onchange="adminPreviewCommercialPolicy()"><span><strong>Política ativa para novos pedidos</strong><small>Para desativar durante a operação, pause novos pedidos primeiro.</small></span></label>
      <div class="field-row">
        <div class="input-wrap"><label for="policy-fee">Taxa fallback/legado (%)</label><input id="policy-fee" type="number" min="0" max="50" step="0.05" class="input" value="${adminBpsPct(fee)}" oninput="adminPreviewCommercialPolicy()"></div>
        <div class="input-wrap"><label for="policy-variable">Reserva de custo (%)</label><input id="policy-variable" type="number" min="0" max="50" step="0.05" class="input" value="${adminBpsPct(variable)}" oninput="adminPreviewCommercialPolicy()"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="policy-contribution">Contribuição mínima (%)</label><input id="policy-contribution" type="number" min="0" max="50" step="0.05" class="input" value="${adminBpsPct(contribution)}" oninput="adminPreviewCommercialPolicy()"></div>
        <div class="input-wrap"><label for="policy-cashback">Cashback (%)</label><input id="policy-cashback" type="number" min="0" max="50" step="0.05" class="input" value="${adminBpsPct(cashback)}" oninput="adminPreviewCommercialPolicy()"></div>
      </div>
      <div class="field-row">
        <div class="input-wrap"><label for="policy-referral">Indicação direta (%)</label><input id="policy-referral" type="number" min="0" max="50" step="0.05" class="input" value="${adminBpsPct(referral)}" oninput="adminPreviewCommercialPolicy()"></div>
        <div class="input-wrap"><label for="policy-hold">Carência da indicação (horas)</label><input id="policy-hold" type="number" min="0" max="2160" step="1" class="input" value="${Number(p.commission_hold_hours||0)}"></div>
      </div>
      <div id="policy-preview" class="notice ${headroom<0?'danger':''}"><strong>Prévia por R$ 100:</strong><br>Taxa ${per100(fee)} • custo ${per100(variable)} • contribuição mínima ${per100(contribution)} • cashback ${per100(cashback)} • indicação ${per100(referral)} • ${headroom<0?'déficit ':'folga '}${per100(Math.abs(headroom))}${headroom<0?' • <strong>POLÍTICA NÃO FINANCIADA</strong>':''}.</div>
      <div class="input-wrap"><label for="policy-reason">Motivo da alteração</label><input id="policy-reason" class="input" maxlength="1000" placeholder="Ex.: ajustar cashback após revisão de margem"></div>
      <button class="primary" onclick="adminSaveCommercialPolicy(${Number(p.policy_version||1)})">Salvar política para pedidos futuros</button>
      ${p.last_change_reason?`<small class="field-help">Última decisão: ${esc(p.last_change_reason)} • ${esc(formatDateTime(p.updated_at))}</small>`:''}
    </div>
  </section>`;
}

// V1.300 — one map of existing, enforced administrative authorities.
// Buttons navigate to real audited workflows; they do not impersonate approval.
// V1.304: explicit business-control evidence, never an alternate permission layer.
async function adminLoadGovernanceGates({force=false}={}){
  if(!adminReady()||!['superadmin','operations','readonly'].includes(adminCurrentRole()))return null;
  const state=adminRuntime.governance||{};
  const actor=String(adminRuntime.session?.user?.id||'');
  const role=adminCurrentRole();
  const fresh=Date.now()-Date.parse(state.data?.checkedAt||'')<2*60*1000;
  if(state.loading)return null;
  if(!force&&state.loadedFor===actor&&state.role===role&&fresh&&state.data)return state.data;
  state.loading=true;state.error=null;
  adminRuntime.governance=state;
  render();
  try{
    const report=await adminInvoke({action:'governance-gates'});
    if(report?.source!=='admin_governance_gates_v1_304'||report.readOnly!==true||
      report.noAutomaticActivation!==true||!Array.isArray(report.cities)||
      !report.counts||!report.runtime||!report.controls){
      throw new Error('Relatório de governança sem comprovação do servidor.');
    }
    if(actor!==String(adminRuntime.session?.user?.id||'')||role!==adminCurrentRole())return null;
    state.data=report;state.loadedFor=actor;state.role=role;
    return report;
  }catch(error){
    if(actor===String(adminRuntime.session?.user?.id||'')){
      state.error=String(error?.message||'Não foi possível consultar as liberações.');
      state.data=null;
    }
    return null;
  }finally{state.loading=false;render();}
}
const ADMIN_CITY_REASON_CHOICES=Object.freeze({
  maintenance:'Manutenção operacional programada da cidade.',
  operational:'Revisão de risco e condições operacionais da cidade.',
  availability:'Revisão de disponibilidade comercial e capacidade local.',
  compliance:'Revisão administrativa dos requisitos de operação local.',
  verified:'Requisitos novamente revisados, conforme conferência administrativa.'
});
function adminCityGovernanceReason(index){
  const key=String(document.getElementById('governance-reason-'+index)?.value||'');
  if(!Object.prototype.hasOwnProperty.call(ADMIN_CITY_REASON_CHOICES,key)){
    toast('Marque o motivo real antes de alterar a cidade.');
    return null;
  }
  return ADMIN_CITY_REASON_CHOICES[key];
}
async function adminGovernanceChangeCityPause(index){
  if(!adminReady()||!['superadmin','operations'].includes(adminCurrentRole()))return false;
  const report=adminRuntime.governance?.data;
  const location=Number.isInteger(index)&&index>=0&&index<200?report?.cities?.[index]:null;
  if(!location||report?.controls?.cityPause!==true)return false;
  const city=String(location.city||''),state=String(location.state||'');
  const paused=!location.adminPaused;
  const action=paused?'pausar novas cotações':'retirar a pausa administrativa';
  const reason=adminCityGovernanceReason(index);
  if(!reason)return false;
  if(!confirm('Deseja '+action+' em '+city+'/'+state+'? Motivo marcado: '+reason+' Pedidos existentes não serão apagados.'))return false;
  try{
    await adminPerform('market-city-pause',{city,state,paused:Boolean(paused),reason:reason.trim()});
    // Reading refreshed database evidence prevents a stale switch-looking UI.
    await adminLoadGovernanceGates({force:true});
    toast(paused?'Pausa administrativa registrada.':'Pausa removida; vendas ainda dependem da habilitação comercial.');
    return true;
  }catch(error){toast(String(error?.message||error));return false;}
}
// V1.306 — founder authorization only. The city is identified by the
// authenticated, server-produced list index, never interpolated user content.
async function adminGovernanceChangeCityCommerce(index){
  if(!adminReady()||adminCurrentRole()!=='superadmin')return false;
  const report=adminRuntime.governance?.data;
  const row=Number.isInteger(index)&&index>=0&&index<200?report?.cities?.[index]:null;
  if(!row||report?.controls?.cityCommerce!==true)return false;
  const city=String(row.city||''),state=String(row.state||'');
  if(!city||!state)return false;
  const enabled=!row.commerceEnabled;
  if(enabled&&row.adminPaused){
    toast('Primeiro retire a pausa administrativa desta cidade.');
    return false;
  }
  const action=enabled?'autorizar comercialmente':'suspender a habilitação comercial';
  const message=enabled
    ?'Confirmar a liberação de '+city+'/'+state+
      '? A cidade precisa ter revenda habilitada e continuará sujeita ao modo global da plataforma.'
    :'Suspender a autorização comercial de '+city+'/'+state+
      '? Novas cotações serão bloqueadas, sem apagar pedidos existentes.';
  const reason=adminCityGovernanceReason(index);
  if(!reason)return false;
  if(!confirm(message+' Motivo marcado: '+reason))return false;
  try{
    const result=await adminPerform('market-city-commerce',{
      city,state,enabled,reason:reason.trim()
    });
    if(!result||result.enabled!==enabled||result.globalModeUnchanged!==true){
      throw new Error('Decisão não confirmada pelo servidor. Atualize o painel.');
    }
    await adminLoadGovernanceGates({force:true});
    toast(enabled?'Cidade habilitada pelo administrador. A venda ainda depende das verificações globais e da revenda.':
      'Habilitação comercial suspensa. Novos pedidos não são autorizados nesta cidade.');
    return true;
  }catch(error){
    toast(String(error?.message||error));
    await adminLoadGovernanceGates({force:true});
    return false;
  }
}
function adminGovernanceView(){
  const role=adminCurrentRole();
  if(!['superadmin','operations','readonly'].includes(role))return '';
  const state=adminRuntime.governance||{};
  const actor=String(adminRuntime.session?.user?.id||'');
  const valid=state.loadedFor===actor&&state.role===role&&state.data;
  const r=valid?state.data:null;
  const review='<button type="button" class="secondary small" '+(state.loading?'disabled':'')+
    ' onclick="adminLoadGovernanceGates({force:true})">'+(state.loading?'Conferindo…':'Atualizar estados reais')+'</button>';
  if(!r)return '<section class="section admin-governance" aria-label="Estado das liberações">'+
    '<div class="section-head"><div><span class="section-kicker">CONTROLES EFETIVOS</span>'+
    '<h2>O que está realmente liberado?</h2><p>Consulta protegida ao estado do banco e das configurações do servidor.</p>'+
    '</div>'+review+'</div>'+
    (state.error?'<div class="notice danger">'+esc(state.error)+'</div>':
      '<p class="muted tiny">Os estados ainda não foram confirmados nesta sessão.</p>')+
    '</section>';
  const merchantCounts=r.counts?.merchantsByStatus||{};
  const applicationCounts=r.counts?.applicationsByStatus||{};
  const t=r.truncated||{};
  const globalMode=String(adminRuntime.data?.launchReadiness?.operationMode||'PRELAUNCH').toUpperCase();
  const active=Number(merchantCounts.active||0);
  const pending=Number(merchantCounts.pending||0);
  const approved=Number(applicationCounts.approved||0);
  const values=[
    {title:'Modo global',detail:adminOperationModeLabel(globalMode),note:'Ativação comercial precisa de autorização explícita.',section:'overview'},
    {title:'Revendas',detail:active+' ativa(s) • '+pending+' pendente(s)',note:(t.merchants?'Contagem parcial; ':'')+'Status de cadastro não prova aptidão para receber pedidos.',section:'partners'},
    {title:'Solicitações empresariais',detail:approved+' aprovada(s)',note:(t.applications?'Contagem parcial; ':'')+'Aprovar cadastro não ativa a revenda.',section:'partners'},
    {title:'Pagamento integrado',detail:r.runtime.merchantDirectPaymentsEnabled===true?'Habilitado no ambiente':'Desabilitado no ambiente',note:'Configuração técnica verificada, não comprovante de transação.',section:'finance'}
  ];
  const indicators=values.filter(v=>adminRoleCanSection(v.section)).map(v=>
    '<div class="admin-governance-indicator"><strong>'+esc(v.title)+'</strong>'+
    '<span>'+esc(v.detail)+'</span><small>'+esc(v.note)+'</small>'+
    '<button type="button" class="ghost small" onclick="adminSetSection(\''+v.section+'\')">Abrir área →</button></div>').join('');
  const cities=r.cities.map((c,index)=>{
    const canEdit=r.controls?.cityPause===true&&
      ['superadmin','operations'].includes(role);
    // Never change commerce_enabled through this pause action.
    const canOpen=role==='superadmin'&&r.controls?.cityCommerce===true;
    const commerceButton=canOpen?
      '<button type="button" class="primary small" '+(c.adminPaused&&!c.commerceEnabled?'disabled title="Retire a pausa antes de abrir a cidade"':'')+
      ' onclick="adminGovernanceChangeCityCommerce('+index+')">'+
      (c.commerceEnabled?'Suspender comércio':'Autorizar comércio')+'</button>':'';
    const pauseButton=canEdit?
      '<button type="button" class="secondary small" onclick="adminGovernanceChangeCityPause('+index+')">'+
      (c.adminPaused?'Retirar pausa':'Pausar novas cotações')+'</button>':'';
    const choice=(canOpen||canEdit)?
      '<details class="admin-governance-city-actions"><summary>Alterar cidade (marcar motivo)</summary>'+
      '<label for="governance-reason-'+index+'">Motivo da decisão</label>'+
      '<select id="governance-reason-'+index+'" class="input">'+
      '<option value="">Selecione a situação realmente observada</option>'+
      '<option value="maintenance">Manutenção programada</option>'+
      '<option value="operational">Revisão de risco operacional</option>'+
      '<option value="availability">Revisão de disponibilidade comercial</option>'+
      '<option value="compliance">Revisão dos requisitos de operação</option>'+
      '<option value="verified">Requisitos conferidos pela administração</option>'+
      '</select><div class="order-actions">'+commerceButton+pauseButton+'</div></details>':
      '<span class="tiny muted">Somente consulta</span>';
    const commerce=c.commerceEnabled===true?'Habilitada no cadastro':'Comércio ainda não habilitado';
    const pause=c.adminPaused===true?'Pausa administrativa ativa':'Sem pausa administrativa';
    return '<div class="admin-governance-city"><div><strong>'+esc(c.city)+'/'+esc(c.state)+'</strong>'+
      '<small>'+esc(commerce)+' • '+esc(pause)+'</small></div>'+choice+'</div>';
  }).join('');
  return '<section class="section admin-governance" aria-label="Estados reais de ativação">'+
    '<div class="section-head"><div><span class="section-kicker">EVIDÊNCIA AO VIVO • V1.304</span>'+
    '<h2>Liberações e ativações</h2>'+
    '<p>Dados consultados no servidor. Uma aprovação ou ausência de pausa não significa que a venda está liberada.</p>'+
    '</div>'+review+'</div>'+
    '<div class="admin-governance-indicators">'+indicators+'</div>'+
    '<div class="admin-governance-city-block"><div class="section-head"><div>'+
    '<h3>Cidades cadastradas</h3><p>Agora a cidade precisa de autorização comercial explícita do administrador principal, além da operação global, de revendas aptas e da ausência de pausa.</p>'+
    '</div><button type="button" class="ghost small" onclick="adminSetSection(\'prospects\')">Ver expansão →</button></div>'+
    (cities||'<p class="muted">Nenhuma cidade registrada.</p>')+
    (t.cities?'<p class="tiny muted">Lista parcial: consulte a área de expansão para completar a análise.</p>':'')+
    '</div><p class="tiny muted">Verificado '+esc(String(r.checkedAt||'—'))+
    '. Atos administrativos exigem confirmação, motivo e validação no servidor. Ações técnicas não equivalem a autorização financeira.</p>'+
    '</section>';
}
// V1.305 — real business readiness, distinct from portal publication.
// No local checkboxes, optimism, or alternative activation path.
function adminLaunchWorklistModel(readiness,merchants=[]){
  const r=readiness&&typeof readiness==='object'?readiness:{};
  const count=(key)=>Number.isSafeInteger(r[key])&&r[key]>=0?r[key]:null;
  const supply=r.supply&&typeof r.supply==='object'?r.supply:null;
  // A pending merchant is NOT an approved offer. It is, however, evidence
  // that asking the owner to register ANOTHER merchant may duplicate work.
  const pendingMerchantExists=Array.isArray(merchants)&&
    merchants.some(m=>m?.status==='pending');
  // Show the existing single pending merchant's evidence separately from
  // the global launch gate. No inference across multiple merchants, stale
  // IDs or missing/malformed boolean evidence. This is informational only.
  const sole=Array.isArray(merchants)&&merchants.length===1?merchants[0]:null;
  const snapshot=sole?.readiness;
  const bound=sole?.status==='pending'&&typeof sole.id==='string'&&sole.id.length>0&&
    snapshot?.merchantId===sole.id&&snapshot.merchantStatus==='pending';
  const pendingEvidence=bound?[
    ['ownerReady','Responsável vinculado'],
    ['paymentReady','Forma de pagamento cadastrada'],
    ['catalogConfigured','Catálogo com preço cadastrado'],
    ['complianceReady','Regularidade vigente'],
    ['inventoryPriceReady','Preço e estoque atualizados'],
    ['deliveryReady','Entrega confirmada'],
    ['merchantActive','Cadastro operacional ativo'],
    ['online','Revenda online'],
    ['heartbeatFresh','Disponibilidade recente']
  ].map(([key,label])=>({label,state:snapshot[key]===true?'confirmed':snapshot[key]===false?'pending':'unknown'})):null;
  const checks=[
    {key:'real_supply_required',title:'Primeira revenda com oferta real',
      detail:pendingMerchantExists
        ?'Já existe revenda cadastrada em análise. Revise elegibilidade, documentação e catálogo antes de cadastrar outra.'
        :'Cadastre uma revenda, valide seus produtos e confirme um catálogo vendável.',
      section:'partners',task:pendingMerchantExists?'partners-verification':null,ready:supply?.realSupplyConfigured===true&&count('configuredMerchantCount')>0},
    {key:'merchant_owner_required',title:'Responsável operacional',
      detail:pendingMerchantExists
        ?'Este indicador só conta revendas elegíveis. Confira o vínculo existente e a representação antes de adicionar outro responsável.'
        :'Vincule um responsável ativo e verifique a representação da empresa.',
      section:'partners',task:pendingMerchantExists?'partners-verification':null,ready:count('ownerReadyMerchantCount')>0},
    {key:'merchant_payment_required',title:'Recebimento da revenda',
      detail:pendingMerchantExists
        ?'Este indicador só conta revendas elegíveis. Confira os meios já cadastrados e sua habilitação antes de duplicá-los.'
        :'Defina uma forma de recebimento compatível com a habilitação da empresa.',
      section:'enablement',ready:count('paymentReadyMerchantCount')>0},
    {key:'offerable_supply_required',title:'Preço, estoque e entrega confirmados',
      detail:'A revenda precisa estar apta a atender agora, com disponibilidade atualizada.',
      section:'enablement',ready:count('offerReadyMerchantCount')>0&&supply?.availableNow===true}
  ];
  const completed=checks.filter(c=>c.ready===true).length;
  const next=checks.find(c=>c.ready!==true)||null;
  const blockers=Array.isArray(r.securityBlockers)?r.securityBlockers:[];
  const portalsVerified=r.portalsFresh===true&&r.adminPortalOk===true&&
    r.customerPortalOk===true&&r.merchantPortalOk===true&&
    typeof r.portalsSourceSha==='string'&&r.portalsSourceSha.length>=7;
  const authorized=r.canActivateOperation===true&&r.readyToEnable===true;
  const canConsiderActivation=completed===checks.length&&portalsVerified&&
    Array.isArray(r.securityBlockers)&&blockers.length===0&&authorized&&typeof r.commerceEnabled==='boolean'&&typeof r.operationMode==='string';
  return {checks,completed,next,portalsVerified,pendingEvidence,blockerCount:Array.isArray(r.securityBlockers)?blockers.length:'não informado',
    readyForAdminReview:canConsiderActivation,
    mode:String(r.operationMode||'UNKNOWN').toUpperCase(),
    serverVerified:readiness!=null&&typeof readiness==='object'&&
      typeof r.operationMode==='string'&&typeof r.commerceEnabled==='boolean',
    refreshedAt:r.portalsVerifiedAt||null};
}
function adminLaunchWorklist(d){
  const role=adminCurrentRole();
  if(!['superadmin','operations','readonly'].includes(role))return '';
  const model=adminLaunchWorklistModel(d?.launchReadiness,d?.merchants);
  const next=model.next;
  const canAccess=(s)=>adminRoleCanSection(s);
  const navigate=step=>step.task?"adminOpenTask('"+step.task+"')":"adminSetSection('"+step.section+"')";
  const steps=model.checks.map((step,i)=>{
    const done=step.ready===true;
    const action=canAccess(step.section)?
      '<button type="button" class="secondary small" aria-label="'+esc((done?'Revisar':'Resolver')+': '+step.title)+'" onclick="'+navigate(step)+'">'+
      (done?'Revisar':'Resolver')+' →</button>':'';
    return '<li class="'+(done?'is-ready':'is-blocked')+'">'+
      '<span class="admin-launch-step-mark" aria-hidden="true">'+(done?'✓':String(i+1))+'</span>'+
      '<div><strong>'+esc(step.title)+'</strong><small>'+esc(step.detail)+'</small></div>'+action+'</li>';
  }).join('');
  const mode=model.mode==='UNKNOWN'?'não confirmado':adminOperationModeLabel(model.mode);
  const title=!model.serverVerified?'Aguardando diagnóstico do servidor':
    model.readyForAdminReview?'Requisitos comerciais comprovados':
    model.completed+' de 4 requisitos comprovados';
  let summary='';
  if(!model.serverVerified){
    summary='Sem dados completos de prontidão. Nenhuma liberação pode ser inferida.';
  }else if(model.readyForAdminReview){
    summary='As verificações desta consulta permitem solicitar a decisão administrativa. Isso ainda não ativa vendas.';
  }else{
    summary='Resolva os itens pendentes antes de considerar a abertura comercial. Revenda cadastrada não é revenda habilitada; publicação não libera pedidos.';
  }
  const evidence=model.serverVerified&&model.pendingEvidence&&!model.readyForAdminReview
    ?'<details open class="admin-launch-evidence"><summary>Revenda em análise: o que já está cadastrado?</summary>'+
      '<p>Última consulta do servidor. Estes registros não representam uma oferta habilitada nem substituem os quatro requisitos globais abaixo.</p>'+
      [['confirmed','Comprovado nesta consulta'],['pending','Ainda pendente'],['unknown','Sem confirmação do servidor']]
        .map(([state,label])=>{
          const items=model.pendingEvidence.filter(item=>item.state===state);
          return items.length?'<p><strong>'+esc(label)+':</strong> '+esc(items.map(item=>item.label).join(' • '))+'</p>':'';
        }).join('')+'</details>':'';
  const nextAction=next&&canAccess(next.section)?
    '<button type="button" class="primary" aria-label="'+esc('Resolver próxima etapa: '+next.title)+'" onclick="'+navigate(next)+'">Resolver próxima etapa →</button>':
    '<button type="button" class="secondary" onclick="adminSetSection(\'system\')">Verificar sistema →</button>';
  return '<section class="section admin-launch-worklist" aria-label="Roteiro da primeira operação real">'+
    '<div class="admin-launch-worklist-head"><div><span class="section-kicker">PRIMEIRA OPERAÇÃO COMERCIAL</span>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(summary)+'</p></div>'+
    '<span class="status-pill '+(model.readyForAdminReview?'online':'risk')+'">'+
    esc(mode)+'</span></div>'+
    '<div class="admin-launch-meter" role="meter" aria-label="Requisitos técnicos comprovados" aria-valuemin="0" aria-valuemax="4" aria-valuenow="'+model.completed+'">'+
    '<div style="width:'+(model.completed*25)+'%"></div></div>'+
    evidence+'<ol class="admin-launch-worklist-steps">'+steps+'</ol>'+
    '<div class="admin-launch-worklist-footer">'+
    (model.readyForAdminReview?
      '<p class="tiny">Conferência concluída. A autorização de operação continua exclusiva do fluxo administrativo protegido.</p>':
      '<p class="tiny">Próximo passo: '+esc(next?.title||'revisar as condições de liberação')+'.</p>')+
    nextAction+'</div>'+
    '<details class="admin-launch-evidence"><summary>O que falta para liberar com segurança?</summary>'+
    '<p>Este quadro mostra apenas quatro requisitos para considerar a abertura. Não homologa Pix, cobranças, cupons, cashback, comissões, repasses ou estornos. Essas operações exigem provas independentes e autorização por módulo.</p>'+
    '<p>A operação global exige confirmação administrativa, ausência de bloqueios de segurança e portais verificados. Testes reais de compra e entrega só são legítimos com empresas e cidades habilitadas.</p>'+
    '<p>Portais: '+(model.portalsVerified?'verificados':'sem confirmação completa')+
    ' • Bloqueios de segurança: '+model.blockerCount+
    ' • Ativação automática: não.</p></details>'+
    '</section>';
}
function adminReleaseHub(d){
  const role=adminCurrentRole();
  if(!['superadmin','operations','readonly'].includes(role))return '';
  const pending=(d.applications||[]).filter(x=>x.status==='pending').length;
  const inactive=(d.merchants||[]).filter(x=>x.status!=='active').length;
  const incidents=(d.incidents||[]).filter(x=>x.status!=='resolved').length;
  const canFinance=adminRoleCanSection('finance');
  const entry=(title,info,section,label,tone='')=>{
    if(!adminRoleCanSection(section))return '';
    return '<div class="admin-release-card '+tone+'"><strong>'+esc(title)+'</strong>'+
      '<p>'+esc(info)+'</p><button type="button" class="secondary small" onclick="adminSetSection(\''+
      section+'\')">'+esc(label)+' →</button></div>';
  };
  const cards=[
    entry('Revendas e autorizações',
      pending+' cadastro(s) aguardando avaliação; '+inactive+' revenda(s) ainda sem situação ativa.',
      'partners','Revisar cadastros'),
    entry('Cidades e cobertura',
      'Confira demanda, parceiros e disponibilidade antes de ampliar a operação.',
      'prospects','Planejar cidades'),
    entry('Prontidão para vender',
      'Acompanhe documentos, produtos, entrega e requisitos antes de liberar a operação.',
      'enablement','Ver habilitações'),
    entry('Catálogo e categorias',
      'Valide a oferta e as categorias no painel oficial; o estoque diário continua com cada revenda.',
      'catalog','Governar catálogo'),
    canFinance?entry('Pagamentos e benefícios',
      'Provedores, taxas e políticas financeiras devem passar pelos controles autorizados.',
      'finance','Abrir financeiro'):'',
    entry('Serviços e notificações',
      'Cheque portais, integrações e evidências reais antes de qualquer ativação automática.',
      'system','Verificar serviços'),
    entry('Alertas e incidentes',
      incidents+' incidente(s) não resolvido(s). Falhas exigem acompanhamento.',
      'incidents','Acompanhar incidentes')
  ].filter(Boolean).join('');
  return '<section class="section admin-release-hub" aria-label="Central de decisões e liberações">'+
    '<div class="section-head"><div><span class="section-kicker">GOVERNANÇA DA PLATAFORMA</span>'+
    '<h2>Central de decisões e liberações</h2>'+
    '<p>Encontre as autorizações e verificações de cada área. Cada decisão continua sujeita às permissões do servidor e à auditoria.</p>'+
    '</div><span class="status-pill risk">CONTROLE ADMINISTRATIVO</span></div>'+
    '<div class="admin-release-grid">'+cards+'</div>'+
    '<p class="tiny muted">A revenda organiza sua operação diária. A habilitação comercial, as regras da plataforma e os recursos de risco dependem dos controles administrativos existentes. Atalhos não concedem privilégios.</p>'+
    '</section>';
}
// V1.349 — bounded read-only executive guidance. Never infers a server permission.
function adminExecutiveNextDecision(d,role,now=Date.now(),syncedAt=null){
  const can=section=>adminRoleCanSection(section,role);
  const choice=(tone,title,detail,section,label,kind='section')=>({
    tone,title,detail,section,label,kind
  });
  const refreshed=Date.parse(String(syncedAt||''));
  if(!Number.isFinite(refreshed)||refreshed>now+60000||now-refreshed>15*60*1000){
    return choice('stale','Confira a atualização dos dados',
      'Este resumo pode estar desatualizado. Atualize antes de tomar decisões de operação ou pagamento.',
      '', 'Atualizar informações','refresh');
  }
  const security=Array.isArray(d?.launchReadiness?.securityBlockers)
    ?d.launchReadiness.securityBlockers.length:0;
  if(security&&can('system'))return choice('critical','Revise os bloqueios de segurança',
    security+' '+(security===1?'bloqueio informado pelo servidor':'bloqueios informados pelo servidor')+'. Verifique os detalhes antes de qualquer liberação.',
    'system','Ver segurança');
  const incidents=(Array.isArray(d?.incidents)?d.incidents:[]).filter(x=>x?.status!=='resolved').length;
  if(incidents&&can('incidents'))return choice('critical','Há incidentes para acompanhar',
    incidents+' '+(incidents===1?'incidente permanece aberto':'incidentes permanecem abertos')+'. Acesse a central de tratamento.',
    'incidents','Acompanhar incidentes');
  const support=(Array.isArray(d?.supportCases)?d.supportCases:[])
    .filter(x=>['open','in_review'].includes(x?.status)).length;
  const orderRisk=(Array.isArray(d?.controlOrders)?d.controlOrders:[])
    .filter(x=>['AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(x?.status)
      ||adminOrderIsLate(x)).length;
  if(orderRisk&&can('orders'))return choice('high','Pedidos exigem atenção',
    orderRisk+' '+(orderRisk===1?'pedido apresenta risco ou atraso':'pedidos apresentam risco ou atraso')+'. Confira a fila oficial antes de intervir.',
    'orders','Abrir pedidos');
  const finance=d?.merchantBilling||{};
  const financialCount=
    (Array.isArray(d?.rewardFailures)?d.rewardFailures:[]).filter(x=>x?.dead_lettered_at).length+
    (Array.isArray(d?.accountingFailures)?d.accountingFailures:[]).filter(x=>x?.dead_lettered_at).length+
    (Array.isArray(finance.paymentRequests)?finance.paymentRequests:[]).filter(x=>x?.status==='pending').length+
    (Array.isArray(finance.paymentEvents)?finance.paymentEvents:[]).filter(x=>x?.status==='review_required').length+
    (Array.isArray(finance.refunds)?finance.refunds:[]).filter(x=>x?.status==='review_required').length+
    (Array.isArray(finance.statements)?finance.statements:[]).filter(x=>x?.status==='overdue').length+
    (Array.isArray(finance.accounts)?finance.accounts:[]).filter(x=>x?.sales_hold===true).length;
  if(financialCount&&can('finance'))return choice('high','Revise as pendências financeiras',
    financialCount+' sinal(is) de conferência na controladoria. Nenhum pagamento ou estorno é executado por este atalho.',
    'finance','Abrir financeiro');
  if(support&&can('orders'))return choice('attention','Atendimentos aguardam acompanhamento',
    support+' '+(support===1?'caso está aberto ou em revisão':'casos estão abertos ou em revisão')+'.',
    'orders','Ver atendimentos');
  const partners=(Array.isArray(d?.applications)?d.applications:[])
    .filter(x=>x?.status==='pending').length;
  if(partners&&can('partners'))return choice('attention','Há cadastros para avaliar',
    partners+' '+(partners===1?'revenda aguarda análise':'revendas aguardam análise')+'. Cada aprovação permanece sujeita às verificações e autorizações do servidor.',
    'partners','Revisar cadastros');
  const readiness=d?.launchReadiness;
  if(readiness?.commerceEnabled===false
    &&['superadmin','operations','readonly'].includes(role)){
    const launch=adminLaunchWorklistModel(readiness,d?.merchants);
    if(launch.serverVerified&&launch.next&&can(launch.next.section)){
      return choice('setup','Prepare a próxima etapa comercial',launch.next.title+
        '. Nenhuma cidade é aberta automaticamente.',launch.next.section,'Ver próxima etapa');
    }
  }
  const targets=[['alerts','Conferir alertas'],['overview','Voltar à visão geral'],
    ['orders','Acompanhar pedidos'],['partners','Ver parceiros']];
  const fallback=targets.find(([section])=>can(section));
  return choice('calm','Acompanhe a operação',
    'Este resumo não detectou prioridade nas categorias verificadas. Consulte as filas especializadas antes de concluir que não há pendências.',
    fallback?.[0]||'overview',fallback?.[1]||'Visão geral');
}
function adminExecutiveNextDecisionView(d,role,now=Date.now(),syncedAt=null){
  if(!adminRoleCanSection('overview',role))return '';
  const next=adminExecutiveNextDecision(d,role,now,syncedAt);
  const action=next.kind==='refresh'?'adminRefresh()':"adminSetSection('"+next.section+"')";
  return '<section class="admin-executive-focus admin-executive-focus--'+esc(next.tone)+
    '" aria-label="Orientação da próxima decisão">'+
    '<div class="admin-executive-focus-main"><span class="section-kicker">PRÓXIMA DECISÃO</span>'+
    '<h2>'+esc(next.title)+'</h2><p>'+esc(next.detail)+'</p>'+
    '<div class="admin-executive-focus-meta"><span>Orientação baseada na última consulta administrativa</span>'+
    '<span>Dados: '+esc(adminRelativeTime(syncedAt))+'</span></div></div>'+
    '<button type="button" class="primary admin-executive-focus-action" onclick="'+action+'">'+
      esc(next.label)+' <span aria-hidden="true">→</span></button></section>';
}

// Executive metrics must distinguish a confirmed zero from missing or invalid evidence.
function adminOverviewMetricInt(value){
 if(typeof value!=='number'&&!(typeof value==='string'&&/^\d+$/.test(value)))return null;
 const n=Number(value);
 return Number.isSafeInteger(n)&&n>=0?n:null;
}
function adminOverviewMetricCount(value){
 const n=adminOverviewMetricInt(value);
 return n===null?'—':String(n);
}
function adminOverviewMetricMoney(value){
 const n=adminOverviewMetricInt(value);
 return n===null?'—':adminMoney(n);
}
function adminOverviewMetricRate(value){
 if(typeof value!=='number'&&!(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value)))return '—';
 const n=Number(value);
 return Number.isFinite(n)&&n>=0&&n<=1?Math.round(n*100)+'%':'—';
}
function adminPage(){
  if(typeof document!=='undefined'&&typeof document.title==='string')
    document.title='Acesso ao Admin — TAMÃO';
  if(!adminPortalRequested()){
    return shell('<section class="page"><h1 class="page-title">Área administrativa protegida</h1>'+
      '<div class="notice danger" role="alert">O Admin só pode ser acessado pelo portal protegido do TAMÃO.</div>'+
      '<button type="button" class="secondary" onclick="openCustomerPortal()">Ver site TAMÃO</button></section>');
  }
  if(adminRuntime.status==='loading'){
    return shell('<section class="page"><h1 class="page-title">Acessando o Admin</h1>'+
      '<div class="empty card" role="status" aria-live="polite">Verificando sua sessão e suas permissões…</div></section>');
  }
  if(adminRuntime.status==='disabled'){
    return shell('<section class="page"><h1 class="page-title">Admin indisponível neste momento</h1>'+
      '<div class="notice" role="alert">O painel administrativo não pôde ser iniciado neste ambiente. Nenhuma alteração foi realizada.</div>'+
      '<button type="button" class="secondary" onclick="openCustomerPortal()">Ver site TAMÃO</button></section>');
  }
  if(adminRuntime.status==='unsafe-origin'){
    return shell('<section class="page"><span class="eyebrow">ACESSO PROTEGIDO</span><h1 class="page-title">Este endereço não permite acesso ao Admin</h1><div class="notice danger" role="alert">Por segurança, o painel admin não autentica em uma origem compartilhada como GitHub Pages. Use uma origem administrativa isolada e autorizada.</div></section>');
  }
  if(adminRuntime.status==='unauthenticated')return adminLoginView();
  if(adminRuntime.status==='no-access')return adminNoAccessView();
  if(adminRuntime.status==='bootstrap-error')return adminBootstrapErrorView();
  if(adminRuntime.status!=='ready'||!adminRuntime.data){
    return shell(`<section class="page"><h1 class="page-title">Não foi possível atualizar o Admin</h1><div class="notice danger" role="alert"><strong>Não foi possível carregar o painel.</strong><p>${esc(adminRuntime.error||'Tente novamente.')}</p><p>Os dados e as permissões precisam ser confirmados antes de qualquer operação.</p>${adminRuntime.status==='unavailable'&&adminRuntime.session?.access_token?'<p>O painel verificará a conexão novamente em até um minuto enquanto esta aba estiver visível.</p>':''}</div><button type="button" class="secondary full" style="margin-top:12px" onclick="adminRefresh()" ${adminRuntime.refreshPending?'disabled':''}>${adminRuntime.refreshPending?'Conferindo…':'Tentar novamente'}</button></section>`);
  }

  const d=adminRuntime.data;
  const currentRole=adminCurrentRole();
  if(!adminRoleCanSection(adminRuntime.section,currentRole)){
    adminRuntime.section=adminFirstSectionForRole(currentRole);
  }
  // The browser tab must never describe a section that the current role cannot access.
  if(typeof document!=='undefined'&&typeof document.title==='string')
    document.title=adminSectionMeta(adminRuntime.section).title+' — TAMÃO Admin';
  const pending=(d.applications||[]).filter(x=>x.status==='pending');
  const pilotPartners=d.pilotPartners||[];
  const active=(d.merchants||[]).filter(x=>x.status==='active');
  const referralReviews=d.referralReviews||[];
  const pendingReferralReviews=referralReviews.filter(x=>x.risk_status==='review_required'&&x.financialState!=='reversed'&&!x.financialReversedAt);
  const rewardFailures=d.rewardFailures||[];
  const deadRewardFailures=rewardFailures.filter(x=>!!x.dead_lettered_at);
  const accountingFailures=d.accountingFailures||[];
  const deadAccountingFailures=accountingFailures.filter(x=>!!x.dead_lettered_at);
  const receivables=d.finance?.receivables||[];
  const reimbursements=d.finance?.cashbackReimbursements||[];
  const adjustments=d.finance?.adjustments||[];
  const platformAdmins=d.platformAdmins||[];
  const supportCases=d.supportCases||[];
  const openSupportCases=supportCases.filter(x=>['open','in_review'].includes(x.status));
  const pendingHelpReports=Number.isSafeInteger(d.pendingHelpReportTotal)&&d.pendingHelpReportTotal>=0
    ?d.pendingHelpReportTotal
    :(Array.isArray(d.publicRequests)?d.publicRequests:[])
      .filter(x=>x.request_kind==='support'&&['new','in_review'].includes(x.status)).length;
  const controlOrders=d.controlOrders||[];
  const metrics=d.businessMetrics||{};
  const openFees=receivables.reduce((s,x)=>s+Number(x.platform_fee_cents||0),0);
  const openCashback=reimbursements.reduce((s,x)=>s+Number(x.cashback_cents||0),0);
  const openAdjustments=adjustments.reduce((s,x)=>s+Number(x.amount_cents||0),0);
  const billing=d.merchantBilling||{};
  const actionableFinanceCount=
    pendingReferralReviews.length
    +deadRewardFailures.length
    +deadAccountingFailures.length
    +(billing.paymentRequests||[]).filter(x=>x.status==='pending').length
    +(billing.paymentEvents||[]).filter(x=>x.status==='review_required').length
    +(billing.refunds||[]).filter(x=>x.status==='review_required').length
    +(billing.statements||[]).filter(x=>x.status==='overdue').length
    +(billing.accounts||[]).filter(x=>x.sales_hold===true).length;
  const activeOrderAttention=controlOrders.filter(x=>['AT_RISK','REASSIGNING','REQUOTE_REQUIRED'].includes(x.status)||adminOrderIsLate(x)).length;
  const partnerAttention=pending.length+pilotPartners.filter(x=>!['cancelled','converted'].includes(String(x.onboarding_status||''))).length;
  const incidentAttention=(d.incidents||[]).filter(x=>x.status!=='resolved').length;
  const securityAttention=(d.launchReadiness?.securityBlockers||[]).length;
  const badge=(n)=>Number(n)>0?String(Number(n)):'';
  // A hidden/unauthorized panel must not build its costly HTML or invoke
  // feature renderers. Keep nav counters above independent of this gate.
  const sectionActive=id=>adminRuntime.section===id&&adminRoleCanSection(id,currentRole);

  const overviewContent=(sectionActive('overview'))?(`
    ${adminExecutiveNextDecisionView(d,currentRole,Date.now(),adminRuntime.lastSyncAt)}
    ${adminAttentionCenter(d)}
    <section class="section admin-overview-pulse">
      <div class="section-head"><div><span class="section-kicker">NEGÓCIO • 30 DIAS</span><h2>Resultados do negócio</h2><p>Vendas liquidadas e taxas geradas são medidas diferentes. Não representam lucro nem saldo bancário. — indica dado não confirmado.</p></div><span class="admin-data-freshness">Atualizado ${esc(adminRelativeTime(adminRuntime.lastSyncAt))}</span></div>
      <div class="admin-exec-grid">
        ${adminExecutiveKpi({icon:'R$',label:'Vendas liquidadas · 30 dias',value:adminOverviewMetricMoney(metrics.gmvCents30d),detail:adminOverviewMetricCount(metrics.settledOrders30d)+' pedidos liquidados',tone:'money'})}
        ${adminExecutiveKpi({icon:'T',label:'Taxas TAMÃO geradas · 30 dias',value:adminOverviewMetricMoney(metrics.platformFeeGeneratedCents30d),detail:'Taxas apuradas; não são recebimentos',tone:'money'})}
        ${adminExecutiveKpi({icon:'↗',label:'Pedidos ativos',value:Array.isArray(d.controlOrders)&&adminRoleCanSection('orders')?String(controlOrders.filter(o=>!['DELIVERED','SETTLED','CANCELLED'].includes(o.status)).length):'—',detail:Array.isArray(d.controlOrders)&&adminRoleCanSection('orders')?activeOrderAttention+' em risco ou atraso nos registros carregados':'Consulta não disponível neste perfil',tone:activeOrderAttention?'warning':'neutral'})}
        ${adminExecutiveKpi({icon:'◇',label:'Revendas ativas',value:Array.isArray(d.merchants)&&adminRoleCanSection('partners')?String(active.length):'—',detail:Array.isArray(d.merchants)&&adminRoleCanSection('partners')?partnerAttention+' pendência(s) nos registros carregados':'Consulta não disponível neste perfil',tone:partnerAttention?'warning':'neutral'})}
        ${adminExecutiveKpi({icon:'₿',label:'Financeiro',value:adminRoleCanSection('finance')&&actionableFinanceCount>0?String(actionableFinanceCount):'—',detail:adminRoleCanSection('finance')?(actionableFinanceCount>0?'Sinais que exigem revisão nos registros carregados':'Consulte a fila financeira para confirmar pendências'):'Consulta não disponível neste perfil',tone:actionableFinanceCount?'danger':'neutral'})}
        ${adminExecutiveKpi({icon:'!',label:'Incidentes',value:Array.isArray(d.incidents)&&adminRoleCanSection('incidents')?String(incidentAttention):'—',detail:Array.isArray(d.incidents)&&adminRoleCanSection('incidents')?(incidentAttention?'Abertos nos registros carregados':'Nenhum aberto nos registros carregados'):'Consulta não disponível neste perfil',tone:Array.isArray(d.incidents)&&adminRoleCanSection('incidents')?(incidentAttention?'danger':'good'):'neutral'})}
      </div>
    </section>
    ${adminLaunchWorklist(d)}
    ${adminGovernanceView()}
    ${currentRole==='superadmin'?adminLaunchControl(d.launchReadiness||{}):''}
    <details class="admin-overview-quick-navigation"><summary>Atalhos de trabalho <small>Acessos conforme seu perfil</small></summary>
    <section class="section admin-quick-actions" aria-label="Acesso rápido">
      <div class="section-head"><div><span class="section-kicker">SEM COMPLICAÇÃO</span><h2>O que você quer fazer?</h2>
      <p>Escolha uma área. Consultas não precisam de formulários nem confirmações.</p></div></div>
      <div class="admin-quick-grid">
        ${adminRoleCanSection('orders')?'<button type="button" onclick="adminOpenTask(\'orders\')"><strong>Pedidos</strong><small>Acompanhar entregas</small></button>':''}
        ${adminRoleCanSection('orders')?'<button type="button" onclick="adminOpenTask(\'support\')"><strong>Atendimento</strong><small>Mensagens e relatos dos participantes</small></button>':''}
        ${adminRoleCanSection('ads')?'<button type="button" onclick="adminQuickGo(\'ads\')"><strong>Publicidade</strong><small>Anunciantes, campanhas e pagamento</small></button>':''}
        ${adminRoleCanSection('finance')?'<button type="button" onclick="adminQuickGo(\'finance\')"><strong>Financeiro</strong><small>Verificar cobranças e conciliação</small></button>':''}
        ${adminRoleCanSection('partners')?'<button type="button" onclick="adminQuickGo(\'partners\')"><strong>Revendas</strong><small>Cadastros e situação operacional</small></button>':''}
        ${adminRoleCanSection('growth')?'<button type="button" onclick="adminQuickGo(\'growth\')"><strong>Crescimento</strong><small>Clientes, cupons e indicações</small></button>':''}
      </div>
    </section></details>
    <details class="admin-overview-extra"><summary>Publicação e indicadores complementares <small>Consulte quando precisar aprofundar a análise</small></summary><div class="admin-overview-extra-body">
    ${adminReleaseHub(d)}
    <section class="section admin-secondary-metrics"><div class="section-head"><div><span class="section-kicker">QUALIDADE & RETENÇÃO</span><h2>Indicadores de sustentação</h2></div></div><div class="merchant-kpis">
      <div class="kpi"><span class="label">Ticket médio</span><strong>${adminOverviewMetricMoney(metrics.averageTicketCents30d)}</strong></div>
      <div class="kpi"><span class="label">Clientes recorrentes</span><strong>${adminOverviewMetricRate(metrics.repeatRate30d)}</strong><small>${adminOverviewMetricCount(metrics.repeatCustomers30d)} de ${adminOverviewMetricCount(metrics.activeCustomers30d)} ativos</small></div>
      <div class="kpi"><span class="label">Cancelamentos</span><strong>${adminOverviewMetricRate(metrics.cancellationRate30d)}</strong><small>${adminOverviewMetricCount(metrics.cancelledOrders30d)} de ${adminOverviewMetricCount(metrics.createdOrders30d)} pedidos</small></div>
      <div class="kpi"><span class="label">Pontualidade 90d</span><strong>${adminOverviewMetricRate(metrics.onTimeRate90d)}</strong></div>
      <div class="kpi"><span class="label">Cashback 30d</span><strong>${adminOverviewMetricMoney(metrics.cashbackGrantedCents30d)}</strong></div>
      <div class="kpi"><span class="label">Atendimentos abertos</span><strong>${adminRoleCanSection('orders')?adminOverviewMetricCount(metrics.openSupportCases):'—'}</strong></div>
      <div class="kpi"><span class="label">Cadastros pendentes</span><strong>${Array.isArray(d.applications)&&adminRoleCanSection('partners')?String(pending.length):'—'}</strong></div>
      <div class="kpi"><span class="label">Taxas a receber na consulta</span><strong>${Array.isArray(d.finance?.receivables)&&adminRoleCanSection('finance')?adminOverviewMetricMoney(openFees):'—'}</strong></div>
    </div></section></div></details>`):'';

  const ordersContent=(sectionActive('orders'))?(`
    <section class="section admin-orders-workspace">
      <div class="section-head"><div><span class="section-kicker">OPERAÇÃO E ATENDIMENTO</span>
        <h2>Escolha o trabalho</h2><p>Entregas e solicitações ficam em áreas separadas.</p></div></div>
      <div class="admin-task-tabs" role="group" aria-label="Tarefas de pedidos">
        <button type="button" class="secondary small ${adminOrdersWorkspaceTab==='orders'?'active':''}"
         aria-pressed="${adminOrdersWorkspaceTab==='orders'}" onclick="adminOrdersSetWorkspaceTab('orders')">Pedidos e entregas</button>
        <button type="button" class="secondary small ${adminOrdersWorkspaceTab==='support'?'active':''}"
         aria-pressed="${adminOrdersWorkspaceTab==='support'}" onclick="adminOrdersSetWorkspaceTab('support')">Atendimento e relatos</button>
      </div>
    </section>
    ${adminOrdersWorkspaceTab==='orders'?
      adminControlTower(d)+(adminOrderDemoAllowed()?'<details id="admin-operations-qa" class="admin-operations-recent"><summary>Ferramentas de verificação interna (somente Superadmin)</summary>'+adminOrderDemoView()+'</details>':''):''}
    ${adminOrdersWorkspaceTab==='support'?
      adminSupportQueueView(supportCases)+adminProblemReportsSection(d):''}`):'';

  const customersContent=(sectionActive('customers'))?(adminCustomersSection(d)):'';

  const growthContent=(sectionActive('growth'))?adminPrelaunchLeadsSection(d):'';

  const partnerTab=(id,label)=>'<button type="button" class="secondary small '+
    (adminPartnersWorkspaceTab===id?'active':'')+'" aria-pressed="'+
    (adminPartnersWorkspaceTab===id)+'" onclick="adminPartnersSetWorkspaceTab(\''+id+'\')">'+label+'</button>';
  const partnersContent=(sectionActive('partners'))?(`
    <section class="section admin-partner-workspace"><div class="section-head"><div>
      <span class="section-kicker">REVENDEDORAS</span><h2>Gestão das revendas</h2>
      <p>Escolha uma tarefa. Os formulários de validação só aparecem quando necessários.</p>
    </div></div>
      <div class="admin-task-tabs" role="group" aria-label="Tarefas de revendas">
        ${partnerTab('queue','Fila e situação')}
        ${partnerTab('applications','Cadastros')}
        ${partnerTab('verification','Validação e ativação')}
      </div>
    </section>
    ${adminPartnersWorkspaceTab==='queue'?
        adminMerchantOperationsQueueView(d)+adminMerchantNetworkView(d)+adminPublicRequestsSection(d):''}
    ${adminPartnersWorkspaceTab==='applications'?`
      <section class="section"><div class="section-head"><div><h2>Parceiros em cadastramento</h2><p>Interesses comerciais ainda não são ofertas ativas.</p></div></div>${pilotPartners.length?pilotPartners.map(adminPilotPartnerCard).join(''):'<div class="empty card">Nenhum parceiro aguardando conclusão de cadastro.</div>'}</section>
      <section class="section"><div class="section-head"><div><h2>Cadastros de parceiros</h2><p>Aprovação vincula owner, mas não coloca a revenda online.</p></div></div>${(d.applications||[]).length?(d.applications||[]).map(adminApplicationCard).join(''):'<div class="empty card">Nenhum cadastro recebido.</div>'}</section>` : ''}
    ${adminPartnersWorkspaceTab==='verification'?adminVerificationMerchantView(d):''}
  `):'';

  const catalogContent=(sectionActive('catalog'))?(`${adminAdvancedViewsRender('catalog',d)}`):'';

  // Only the selected finance workspace is assembled and retained.
  const financeSelection=sectionActive('finance')?adminFinanceWorkspaceCurrent():'summary';
  const financeSummaryContent=(sectionActive('finance')&&financeSelection==='summary')?(`
    ${adminFinanceRenderPart('Resumo financeiro',()=>adminFinanceOverview(d))}
    ${adminFinanceRenderPart('Controle gerencial',()=>adminFinanceManagementView(d))}
    ${adminFinanceRenderPart('Studio Premium',()=>adminStudioPremiumView())}
    ${adminFinanceRenderPart('Histórico financeiro',()=>adminFinanceHistoryView())}
    ${adminFinanceRenderPart('Financeiro por revenda',()=>adminMerchantFinanceView())}
    ${adminFinanceRenderPart('Mapa da controladoria',()=>adminFinanceWorkflowDirectory())}
`):'';
  const financeBillingContent=(sectionActive('finance')&&financeSelection==='billing')?(`
    ${adminFinanceRenderPart('Pagamentos interrompidos',()=>adminInterruptedSalePaymentWatch(d))}
    ${adminBillingViewsReady()?adminFinanceRenderPart('Cobranças',()=>adminMerchantBillingSection(d))+adminFinanceRenderPart('Taxas de moto e carro',()=>adminMobilityBillingSection(d)):adminBillingViewsPlaceholder()}
`):'';
  const financeReconciliationContent=(sectionActive('finance')&&financeSelection==='reconciliation')?(`
    <section class="section"><div class="section-head"><div><h2>Revisão de indicações</h2><p>Comissões suspeitas não amadurecem automaticamente. Aprovação ainda exige identidades permanentes e fim da quarentena.</p></div><span class="status-pill ${pendingReferralReviews.length?'offline':'online'}">${pendingReferralReviews.length} pendente(s)</span></div>${referralReviews.length?referralReviews.map(adminReferralReviewCard).join(''):'<div class="empty card">Nenhuma indicação exige revisão.</div>'}</section>
    <section class="section"><div class="section-head"><div><h2>Fila de benefícios</h2><p>Falhas transitórias usam backoff. Dead-letter exige revisão manual; a entrega do pedido permanece concluída.</p></div><span class="status-pill ${deadRewardFailures.length?'offline':'online'}">${deadRewardFailures.length} dead-letter</span></div>${rewardFailures.length?rewardFailures.map(adminRewardFailureCard).join(''):'<div class="empty card">Nenhuma dívida de processamento de benefícios.</div>'}</section>
    <section class="section"><div class="section-head"><div><h2>Fila contábil de settlement</h2><p>Taxa da plataforma e reembolso de cashback são processados independentemente dos benefícios.</p></div><span class="status-pill ${deadAccountingFailures.length?'offline':'online'}">${deadAccountingFailures.length} dead-letter</span></div>${accountingFailures.length?accountingFailures.map(adminAccountingFailureCard).join(''):'<div class="empty card">Nenhuma dívida contábil de settlement.</div>'}</section>
    <section class="section"><div class="section-head"><div><h2>Conciliação financeira</h2><p>Taxa da plataforma, cashback usado e ajustes são contas separadas.</p></div></div>
      <div class="card flat"><h3>Taxas da plataforma</h3><div class="list">${receivables.length?receivables.map(adminReceivableRow).join(''):'<div class="tiny muted">Nenhuma taxa em aberto.</div>'}</div></div>
      <div class="card flat" style="margin-top:12px"><h3>Cashback a reembolsar</h3><div class="list">${reimbursements.length?reimbursements.map(adminReimbursementRow).join(''):'<div class="tiny muted">Nenhum reembolso em aberto.</div>'}</div></div>
      <div class="card flat" style="margin-top:12px"><h3>Ajustes de reversão • ${adminMoney(openAdjustments)}</h3><div class="list">${adjustments.length?adjustments.map(adminAdjustmentRow).join(''):'<div class="tiny muted">Nenhum ajuste em aberto.</div>'}</div></div>
    </section>
`):'';
  const financePolicyContent=(sectionActive('finance')&&financeSelection==='policy')?(`
    ${adminFinanceRenderPart('Política comercial',()=>adminCommercialPolicySection(d))}
    ${adminFinanceRenderPart('Benefícios da Rede',()=>adminGrowthBenefitPreviewView())}
    ${adminFinanceRenderPart('Venda do Clube',()=>adminCouponCommercialReleaseView())}
    ${adminFinanceRenderPart('Prévia de cupons',()=>adminClubeCouponPreviewView())}
    ${adminBillingViewsReady()?adminFinanceRenderPart('Clube financeiro',()=>adminClubeFinanceView()):adminBillingViewsPlaceholder()}
    <section class="section"><div class="card flat form-stack"><h3>Reversão financeira auditada</h3><p class="muted tiny">Somente para um pedido já liquidado que teve estorno/refund confirmado. O histórico operacional de entrega permanece.</p><div class="input-wrap"><label for="admin-reverse-order">ID do pedido</label><input id="admin-reverse-order" class="input" placeholder="UUID do pedido"></div><div class="input-wrap"><label for="admin-reverse-reason">Motivo</label><input id="admin-reverse-reason" class="input" maxlength="240" placeholder="Motivo confirmado"></div><div class="input-wrap"><label for="admin-reverse-ref">Referência</label><input id="admin-reverse-ref" class="input" maxlength="120" placeholder="ID do estorno/comprovante"></div><button class="danger-btn" onclick="adminReverseOrder()">Executar reversão</button></div></section>
`):'';
  const financeAreas={
    summary:financeSummaryContent,
    billing:financeBillingContent,
    lab:sectionActive('finance')&&financeSelection==='lab'?(adminFinanceViewsReady()?adminFinanceRenderPart('Laboratório',()=>adminFinanceLabView(d)):adminFinanceDeferredView()):'',
    homologation:sectionActive('finance')&&financeSelection==='homologation'?
      (adminFinanceViewsReady()?adminFinanceRenderPart('Homologação financeira',()=>adminFinanceHomologationView(d)):adminFinanceDeferredView()):'',
    reconciliation:financeReconciliationContent,
    expenses:sectionActive('finance')&&financeSelection==='expenses'?adminFinanceRenderPart('Despesas operacionais',()=>adminExpenseWorkspaceView()):'',
    policy:financePolicyContent,
    operator:sectionActive('finance')&&financeSelection==='operator'
      ?adminOperatorFinanceView():''
  };
  const adsContent=(sectionActive('ads'))?(
    '<section class="section admin-ads-workspace"><div class="section-head"><div><span class="section-kicker">PUBLICIDADE</span>'+
    '<h2>Publicidade TAMÃO Ads</h2><p>Campanhas, aprovação e conferência financeira sem depender de revendas.</p></div></div>'+
    '<div class="admin-task-tabs" role="group" aria-label="Áreas da publicidade">'+
    '<button type="button" class="secondary small '+(adminAdsWorkspaceTab==='campaigns'?'active':'')+
      '" aria-pressed="'+(adminAdsWorkspaceTab==='campaigns')+'" onclick="adminAdsSetWorkspaceTab(\'campaigns\')">Campanhas e pagamentos</button>'+
    (adminRoleCanSection('partners')?
    '<button type="button" class="secondary small '+(adminAdsWorkspaceTab==='diagnostics'?'active':'')+
      '" aria-pressed="'+(adminAdsWorkspaceTab==='diagnostics')+'" onclick="adminAdsSetWorkspaceTab(\'diagnostics\')">Medição e ferramentas</button>':'')+
    '</div></section>'+
    (adminAdsWorkspaceTab==='campaigns'||!adminRoleCanSection('partners')?
      (typeof adminAdsIndependentSection==='function'?
       adminAdsIndependentSection():
       (adminAdsIndependentLoad(),'<section class="section" role="status">Carregando campanhas e pagamentos…</section>')):
      adminAdsCampaignSection()+adminAdsAudienceSection()+adminAdsPreviewSummarySection()+
        adminAdsPlacementSection()+adminAdsDemandSection())):'';

  const financeContent=(sectionActive('finance'))?(`
    ${adminFinanceRenderPart('Navegação financeira',()=>adminFinanceWorkspaceNav())}
    ${financeSelection==='summary'?adminFinanceRenderPart('Prioridades financeiras',()=>adminFinanceDailyPrioritiesView(d)):''}
    ${financeSelection==='summary'?adminFinanceRenderPart('Fila financeira',()=>adminFinanceTriageView(d)):''}
    <div id='admin-finance-workspace-panel' class='admin-finance-workspace-panel'
      aria-label='Área financeira selecionada'>
      ${financeAreas[financeSelection]}
    </div>`):'';


  const alertsContent=(sectionActive('alerts'))?(adminOperationalAlertsView()):'';
  const incidentsContent=(sectionActive('incidents'))?(adminAdvancedViewsRender('incidents',d)):'';
  const auditContent=(sectionActive('audit'))?(adminAdvancedViewsRender('audit',d)):'';

  const adminAccessContent=(sectionActive('system'))?(currentRole==='superadmin'
    ? `<section class="section"><div class="section-head"><div><span class="section-kicker">ACESSO ADMINISTRATIVO</span><h2>Administradores da plataforma</h2><p>RBAC explícito: Superadmin, Operações, Financeiro, Suporte, Compliance e Somente leitura. O último Superadmin ativo não pode ser removido nem rebaixado.</p></div><div class="order-actions"><span class="status-pill online">${platformAdmins.filter(x=>x.active).length} ativo(s)</span><span class="status-pill">${esc(adminRoleLabel(currentRole))}</span></div></div>
      <div class="card flat form-stack">
        <div class="list">${platformAdmins.length?platformAdmins.map(x=>`<div class="list-row admin-access-row"><div><strong>${esc(x.user_id)}</strong><br><small>${x.active?'Administrador ativo':'Acesso administrativo suspenso'} • ${esc(adminRoleLabel(x.admin_role))}</small></div><div class="order-actions"><select id="admin-role-${esc(x.user_id)}" class="input small-input" aria-label="Perfil administrativo">${adminRoleOptions(x.admin_role)}</select><button class="secondary small" onclick="adminChangePlatformAdminRole('${esc(x.user_id)}')">Salvar perfil</button><span class="status-pill ${x.active?'online':'offline'}">${x.active?'ATIVO':'INATIVO'}</span><button class="${x.active?'danger-btn':'secondary'} small" onclick="adminSetPlatformAdmin('${esc(x.user_id)}',${x.active?'false':'true'},document.getElementById('admin-role-${esc(x.user_id)}')?.value)">${x.active?'Desativar':'Ativar'}</button></div></div>`).join(''):'<div class="tiny muted">Nenhum administrador bootstrapado ainda.</div>'}</div>
        <div class="divider"></div>
        <div class="input-wrap"><label for="admin-new-user-email">E-mail da conta permanente</label><input id="admin-new-user-email" class="input" type="email" maxlength="160" autocomplete="off" placeholder="pessoa@empresa.com"><small class="field-help">A conta precisa ser permanente e confirmada antes de receber acesso administrativo.</small></div>
        <div class="input-wrap"><label for="admin-new-user-role">Perfil inicial</label><select id="admin-new-user-role" class="input"><option value="readonly">Somente leitura</option><option value="support">Suporte</option><option value="compliance">Compliance</option><option value="operations">Operações</option><option value="finance">Financeiro</option><option value="superadmin">Superadmin</option></select><small class="field-help">Use Superadmin somente para quem precisa controlar acessos e modo operacional.</small></div>
        <button class="secondary" onclick="adminAddPlatformAdmin()">Adicionar administrador</button>
      </div>
    </section>`
    : currentRole==='readonly'
      ? `<section class="section"><div class="section-head"><div><span class="section-kicker">ACESSO ADMINISTRATIVO</span><h2>Administradores</h2><p>Consulta sem permissão para alterar perfis ou acessos.</p></div></div><div class="list">${platformAdmins.map(x=>`<div class="list-row"><div><strong>${esc(x.user_id)}</strong><br><small>${esc(adminRoleLabel(x.admin_role))}</small></div><span class="status-pill ${x.active?'online':'offline'}">${x.active?'ATIVO':'INATIVO'}</span></div>`).join('')}</div></section>`
      : ''):'';

  const systemContent=(sectionActive('system'))?(`
    ${adminReleaseHub(d)}
    ${adminLaunchWorklist(d)}
    ${adminGovernanceView()}
    ${adminPushReliabilityView()}
    ${adminSystemHealthView()}
    ${adminAccessContent}
  `):'';

  const sectionMeta=adminSectionMeta(adminRuntime.section);
  const operationMode=String(d.launchReadiness?.operationMode||(d.launchReadiness?.commerceEnabled?'LIVE':'PRELAUNCH')).toUpperCase();
  // Deep links and role fallback can change section without adminSetSection.
  if(adminBusinessNavLastSection!==adminRuntime.section){
    adminBusinessNavLastSection=adminRuntime.section;
    adminBusinessNavOpenGroup=adminBusinessGroupForSection(adminRuntime.section);
  }
  const menu=`
    <nav class="admin-sidebar admin-business-nav" aria-label="Áreas administrativas">
      ${adminMenuButton('overview','Central de comando','⌂')}
      ${adminBusinessNavGroupView('operations','Operações',[
        adminMenuTaskButton('orders','Pedidos','orders',badge(activeOrderAttention)),
        adminMenuTaskButton('support','Atendimento','customers',badge(openSupportCases.length+pendingHelpReports)),
        adminMenuButton('alerts','Alertas','!',adminOperationalAlertBadge()),
        adminMenuButton('incidents','Incidentes','! ',badge(incidentAttention))
      ])}
      ${adminBusinessNavGroupView('people','Pessoas e empresas',[
        adminMenuButton('customers','Clientes','◎'),
        adminMenuButton('partners','Revendas','◇',badge(partnerAttention)),
        adminMenuButton('enablement','Habilitação','✓')
      ])}
      ${adminMenuButton('finance','Financeiro','₿',badge(actionableFinanceCount))}
      ${adminBusinessNavGroupView('growth','Crescimento',[
        adminMenuButton('growth','Crescimento','↗'),
        adminMenuButton('ads','Publicidade','◉'),
        adminMenuButton('prospects','Cidades e prospectos','⌕')
      ])}
      ${adminBusinessNavGroupView('products','Produtos e serviços',[
        adminMenuButton('catalog','Catálogo','▤'),
        adminMenuButton('discovery','Moderação de anúncios','▣'),
        adminMenuButton('testcenter','Áreas oficiais','✓')
      ])}
      ${adminBusinessNavGroupView('settings','Configurações',[
        adminMenuButton('activations','Ativações','◈'),
        adminMenuButton('audit','Auditoria','⌕'),
        adminMenuButton('system','Segurança e sistema','⚙',badge(securityAttention))
      ])}
      <div class="admin-sidebar-foot">
        <span class="admin-sidebar-mode ${['LIVE','PILOT'].includes(operationMode)?'live':operationMode==='PAUSED'?'paused':'prelaunch'}"><i></i>${esc(adminOperationModeLabel(operationMode))}</span>
        <small>${esc(adminRoleLabel(currentRole))} • atualizado ${esc(adminRelativeTime(adminRuntime.lastSyncAt))}</small>
      </div>
    </nav>`;

  tamaoEnsureWorkspaceStyles();
  return shell(`<section class="page admin-page">
    <header class="admin-page-header">
      <div class="admin-page-heading"><span class="section-kicker">${esc(sectionMeta.kicker)}</span><h1 tabindex="-1" id="admin-current-section-title">${esc(sectionMeta.title)}</h1><p>${esc(sectionMeta.description)}</p></div>
      <div class="admin-page-actions"><span class="admin-role-chip">${esc(adminRoleLabel(currentRole))}</span><button class="secondary small" onclick="adminRefresh()" ${adminRuntime.actionPending||adminRuntime.refreshPending?'disabled':''}><span aria-hidden="true">↻</span> ${adminRuntime.refreshPending?'Conferindo…':'Atualizar'}</button><button class="ghost small" onclick="adminSignOut()">Sair</button></div>
    </header>
    ${adminOperationalStrip(d)}
    <div class="admin-workspace-tools">${sectionActive('testcenter')?'':adminGlobalSearchView()}
    ${adminTaskNavView()}</div>
    ${adminRuntime.error?`<div class="notice danger admin-page-error">${esc(adminRuntime.error)}</div>`:''}
    <div class="admin-workspace">
      ${menu}
      <section class="admin-main" aria-labelledby="admin-current-section-title">
        ${adminPanel('overview',overviewContent)}
        ${adminPanel('testcenter',sectionActive('testcenter')?adminOfficialAreasView():'')}
        ${adminPanel('orders',ordersContent)}
        ${adminPanel('customers',customersContent)}
        ${adminPanel('partners',partnersContent)}
        ${adminPanel('growth',growthContent)}
        ${adminPanel('prospects',sectionActive('prospects')?(typeof adminProspectsSection==='function'?adminProspectsSection(d):adminExpansionFallbackView()):'')}
        ${adminPanel('enablement',sectionActive('enablement')?(typeof adminEnablementSection==='function'?adminEnablementSection(d):adminExpansionFallbackView()):'')}
        ${adminPanel('catalog',catalogContent)}
        ${adminPanel('finance',financeContent)}
        ${adminPanel('ads',adsContent)}
        ${adminPanel('activations',sectionActive('activations')?(typeof adminActivationDeskView==='function'?adminActivationDeskView(d):adminActivationsFallbackView()):'')}
        ${adminPanel('discovery',sectionActive('discovery')?adminDiscoveryView():'')}
        ${adminPanel('alerts',alertsContent)}
        ${adminPanel('incidents',incidentsContent)}
        ${adminPanel('audit',auditContent)}
        ${adminPanel('system',systemContent)}
      </section>
    </div>
    ${adminDetailView()}
  </section>`);
}

function adminFilterRegistry(){
  const query=String(document.getElementById('registry-search')?.value||'').trim().toLowerCase();
  const category=String(document.getElementById('registry-category-filter')?.value||'').trim();
  let visible=0;
  document.querySelectorAll('.admin-registry-product').forEach(row=>{
    const hay=String(row.dataset.productSearch||'');
    const cat=String(row.dataset.productCategory||'');
    const show=(!query||hay.includes(query))&&(!category||cat===category);
    row.hidden=!show;
    if(show)visible++;
  });
  const count=document.getElementById('registry-visible-count');
  if(count)count.textContent=String(visible);
}

async function adminCreateProductCategory(){
  const categoryKey=String(document.getElementById('registry-category-key')?.value||'').trim().toLowerCase();
  const categoryName=String(document.getElementById('registry-category-name')?.value||'').trim();
  const sortOrder=Number(document.getElementById('registry-category-sort')?.value||100);
  if(!/^[a-z][a-z0-9_]{1,39}$/.test(categoryKey))return toast('Use uma chave simples, como bebidas ou limpeza');
  if(categoryName.length<2)return toast('Informe o nome da categoria');
  if(!Number.isSafeInteger(sortOrder)||sortOrder<0||sortOrder>10000)return toast('Ordem inválida');
  const reason=adminRegistrySelectedReason('registry-category-reason','category_create');
  if(!reason)return toast('Marque o motivo para criar a categoria');
  try{
    await adminPerform('product-registry',{
      registryAction:'upsert-category',categoryKey,categoryName,
      active:true,sortOrder,reason
    });
    toast('Categoria salva');
  }catch(e){toast(String(e?.message||e))}
}
async function adminToggleProductCategory(categoryKey,active,sortOrder){
  const category=(adminRuntime.data?.productRegistry?.categories||[]).find(x=>x.category_key===categoryKey);
  const categoryName=String(category?.category_name||categoryKey);
  const reason=adminRegistrySelectedReason('registry-category-reason-'+categoryKey,active?'category_activate':'category_pause');
  if(!reason)return toast('Marque o motivo para alterar a categoria');
  if(!active&&!confirm('Pausar esta categoria? SKUs ativos das revendas serão pausados e precisarão ser reconfirmados antes de voltar a vender.'))return;
  try{
    await adminPerform('product-registry',{
      registryAction:'upsert-category',categoryKey,categoryName,
      active:active===true,sortOrder:Number(sortOrder||100),reason
    });
    toast(active?'Categoria ativada':'Categoria pausada');
  }catch(e){toast(String(e?.message||e))}
}
async function adminCreateRegistryProduct(){
  const productCode=String(document.getElementById('registry-product-code')?.value||'').trim().toUpperCase();
  const productName=String(document.getElementById('registry-product-name')?.value||'').trim();
  const categoryKey=String(document.getElementById('registry-product-category')?.value||'').trim().toLowerCase();
  const sortOrder=Number(document.getElementById('registry-product-sort')?.value||100);
  const customerVisible=document.getElementById('registry-product-visible')?.checked===true;
  const merchantAddAllowed=document.getElementById('registry-product-merchant')?.checked===true;
  if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(productCode))return toast('Código inválido. Use letras, números e underscore.');
  if(/^P[0-9]/.test(productCode))return toast('Códigos Pxx são reservados à família GLP canônica');
  if(productName.length<2)return toast('Informe o nome do produto');
  if(!categoryKey||categoryKey==='glp')return toast('Escolha uma categoria geral');
  if(!Number.isSafeInteger(sortOrder)||sortOrder<0||sortOrder>10000)return toast('Ordem inválida');
  const reason=adminRegistrySelectedReason('registry-product-reason','product_create');
  if(!reason)return toast('Marque o motivo para criar o produto');
  try{
    await adminPerform('product-registry',{
      registryAction:'upsert-product',
      categoryKey,productCode,productName,
      deliveryClass:'household_general',
      requiresIsolatedDelivery:false,
      customerVisible,merchantAddAllowed,
      active:false,sortOrder,reason
    });
    toast('Produto criado como PAUSADO. Revise os dados e ative explicitamente quando estiver pronto para publicação.');
  }catch(e){toast(String(e?.message||e))}
}
async function adminSetProductActive(productCode,active){
  const reason=adminRegistrySelectedReason('registry-product-reason-'+productCode,active?'product_activate':'product_pause');
  if(!reason)return toast('Marque o motivo para alterar o produto');
  if(!active&&!confirm('Pausar este produto? Itens ativos das revendas serão pausados e não serão reativados automaticamente.'))return;
  try{
    await adminPerform('product-registry',{
      registryAction:'set-product-active',
      productCode,active:active===true,sortOrder:100,reason
    });
    toast(active?'Produto ativado':'Produto pausado');
  }catch(e){toast(String(e?.message||e))}
}

function adminPolicyFieldBps(id){
  const raw=document.getElementById(id)?.value;
  if(typeof raw!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(raw.trim()))return null;
  const n=Number(raw);
  if(!Number.isFinite(n)||n<0||n>50)return null;
  return Math.round(n*100);
}
function adminPreviewCommercialPolicy(){
  const el=document.getElementById('policy-preview');
  if(!el)return;
  const fee=adminPolicyFieldBps('policy-fee');
  const variable=adminPolicyFieldBps('policy-variable');
  const contribution=adminPolicyFieldBps('policy-contribution');
  const cashback=adminPolicyFieldBps('policy-cashback');
  const referral=adminPolicyFieldBps('policy-referral');
  if([fee,variable,contribution,cashback,referral].some(x=>x==null)){
    el.className='notice danger';
    el.innerHTML='<strong>Prévia indisponível.</strong><br>Revise os percentuais.';
    return;
  }
  const headroom=fee-variable-contribution-cashback-referral;
  const cents=(bps)=>adminMoney(Math.floor(10000*bps/10000));
  el.className='notice '+(headroom>=0?'success':'danger');
  el.innerHTML='<strong>Prévia por R$ 100:</strong><br>Taxa '+cents(fee)+' • custo '+cents(variable)+' • contribuição mínima '+cents(contribution)+' • cashback '+cents(cashback)+' • indicação '+cents(referral)+(headroom<0?' • déficit ':' • folga ')+cents(Math.abs(headroom))+(headroom<0?' • <strong>POLÍTICA NÃO FINANCIADA</strong>':'');
}
async function adminSaveCommercialPolicy(expectedVersion){
  const active=document.getElementById('policy-active')?.checked===true;
  const platformFeeBps=adminPolicyFieldBps('policy-fee');
  const variableCostBps=adminPolicyFieldBps('policy-variable');
  const minimumContributionBps=adminPolicyFieldBps('policy-contribution');
  const cashbackBps=adminPolicyFieldBps('policy-cashback');
  const directReferralBps=adminPolicyFieldBps('policy-referral');
  const holdRaw=document.getElementById('policy-hold')?.value;
  const commissionHoldHours=typeof holdRaw==='string'&&/^\d+$/.test(holdRaw.trim())?Number(holdRaw):NaN;
  const reason=document.getElementById('policy-reason')?.value.trim()||'';
  if([platformFeeBps,variableCostBps,minimumContributionBps,cashbackBps,directReferralBps].some(x=>x==null)){
    return toast('Revise os percentuais da política');
  }
  if(!Number.isSafeInteger(commissionHoldHours)||commissionHoldHours<0||commissionHoldHours>2160){
    return toast('A carência precisa estar entre 0 e 2160 horas');
  }
  if(reason.length<3)return toast('Informe o motivo da alteração');
  if(active&&platformFeeBps<variableCostBps+minimumContributionBps+cashbackBps+directReferralBps){
    return toast('A taxa TAMÃO não financia custos, contribuição mínima e recompensas informadas');
  }
  if(!confirm('Salvar esta política para PEDIDOS FUTUROS? Pedidos existentes manterão seus snapshots atuais.'))return;
  try{
    await adminPerform('commercial-policy',{
      expectedVersion,
      active,
      platformFeeBps,
      variableCostBps,
      minimumContributionBps,
      cashbackBps,
      directReferralBps,
      commissionHoldHours,
      reason
    });
    toast('Política comercial atualizada para pedidos futuros');
  }catch(e){toast(String(e?.message||e))}
}

function adminOpenWhatsapp(phone){
  const digits=String(phone||'').replace(/\D/g,'');
  if(digits.length<10)return toast('Contato indisponível');
  window.open('https://wa.me/'+digits,'_blank','noopener,noreferrer');
}
// V1.904 — no order action is performed by selecting its explanation.
const ADMIN_ORDER_ACTION_REASONS=Object.freeze({
  note:Object.freeze({
    review:'Análise administrativa do andamento do pedido registrada.',
    followup:'Pedido sinalizado para acompanhamento administrativo.',
    merchant:'Situação da revenda revisada no contexto deste pedido.'
  }),
  rescue:Object.freeze({
    unable:'Revenda informou impossibilidade de atender este pedido.',
    delay:'Pedido em risco por atraso identificado e conferido.',
    conditions:'Necessário revalidar condições de atendimento e alternativa.'
  }),
  cancel:Object.freeze({
    customer:'Cancelamento solicitado pelo cliente, conforme contato confirmado.',
    unable:'Impossibilidade de atendimento confirmada pela revenda.',
    invalid:'Pedido não pode prosseguir após conferência das condições.'
  }),
  'cancel-after-dispatch':Object.freeze({
    failed:'Falha definitiva de entrega confirmada após saída.',
    declined:'Destinatário recusou o recebimento após saída, fato confirmado.',
    return:'Entrega não concluída e retorno à revenda confirmado.'
  })
});
function adminOrderActionChoice(o,action,label,buttonClass){
  const options=ADMIN_ORDER_ACTION_REASONS[action]||{};
  const id=esc(String(o.id||'')),version=Number(o.version||0);
  const suffix=action==='cancel-after-dispatch'
    ?'<label class="check-row"><input type="checkbox" id="admin-order-verified-'+id+'">'+
      '<span>Confirmei a falha e sei que o estoque físico precisa ser conferido.</span></label>':'';
  return '<details class="admin-order-action"><summary>'+esc(label)+'</summary>'+
    '<label for="admin-order-reason-'+id+'-'+esc(action)+'">Motivo realmente verificado</label>'+
    '<select class="input" id="admin-order-reason-'+id+'-'+esc(action)+'">'+
    '<option value="">Marque o motivo real</option>'+
    Object.entries(options).map(([key,text])=>'<option value="'+esc(key)+'">'+esc(text)+'</option>').join('')+
    '</select>'+suffix+
    '<button type="button" class="'+esc(buttonClass)+' small" onclick="adminOrderControl(\''+
    id+'\','+version+',\''+esc(action)+'\')">'+esc(label)+'</button></details>';
}
async function adminOrderControl(orderId,expectedVersion,controlAction){
  const reasons=ADMIN_ORDER_ACTION_REASONS[controlAction];
  const chosen=String(document.getElementById('admin-order-reason-'+orderId+'-'+controlAction)?.value||'');
  if(!reasons||!Object.prototype.hasOwnProperty.call(reasons,chosen))
    return toast('Marque o motivo realmente observado para esta intervenção.');
  if(controlAction==='cancel-after-dispatch'&&
     document.getElementById('admin-order-verified-'+orderId)?.checked!==true)
    return toast('Confirme a falha real da entrega e a necessidade de conferir o estoque.');
  const reason=reasons[chosen];
  if(controlAction==='rescue'&&!confirm('Buscar outra revenda agora? O sistema revalidará estoque, preço, compliance, pagamento e capacidade. Se a nova condição for mais cara, o cliente deverá confirmar.'))return;
  if(controlAction==='cancel'&&!confirm('Cancelar este pedido antes da saída? Estoque reservado e cashback serão restaurados quando aplicável.'))return;
  if(controlAction==='cancel-after-dispatch'&&!confirm('Encerrar esta entrega após a saída? O cashback será liberado e o PIN invalidado, mas o estoque NÃO será restaurado automaticamente. Use somente após confirmar que a entrega falhou.'))return;
  try{
    const result=await adminPerform('order-control',{orderId,expectedVersion,controlAction,reason});
    toast(controlAction==='note'?'Observação registrada':controlAction==='rescue'?'Resgate executado':controlAction==='cancel-after-dispatch'?'Entrega falhada encerrada; revisar estoque físico':'Pedido cancelado');
    return result;
  }catch(e){toast(String(e?.message||e))}
}

async function adminVerifyLaunchPortals(){
  try{
    const result=await adminPerform('verify-launch-portals',{});
    if(result?.ok)toast('Os três portais live foram verificados');
  }catch(e){toast(String(e?.message||e))}
}

function adminOwnerFundingPreset(key,kind){
  if(!['budget','cap'].includes(kind)||!/^[a-z0-9_]{2,80}$/.test(String(key||'')))return;
  const dropdown=document.getElementById('owner-funding-quick-'+kind+'-'+key);
  const number=document.getElementById('owner-funding-'+kind+'-'+key);
  const manual=document.getElementById('owner-funding-manual-'+kind+'-'+key);
  if(!dropdown||!number)return;
  const choice=String(dropdown.value||'');
  if(choice==='custom'){
    if(manual)manual.hidden=false;
  }else{
    if(manual)manual.hidden=true;
    if(choice!=='keep'&&/^(0|1|5|10|20|50|100|200|500|1000)$/.test(choice))
      number.value=choice;
    else if(choice!=='keep')return;
  }
}
function adminClubeTermsNotePreset(key){
  const selected=document.getElementById('clube-terms-note-template-'+key);
  const details=document.getElementById('clube-terms-note-manual-'+key);
  const note=document.getElementById('clube-terms-note-'+key);
  if(!selected||!note)return;
  const notes={
    discussion:'Minuta comercial para discussão. Não há contrato firmado nem dinheiro reservado.',
    documents:'Solicitar documentação e condições necessárias antes de nova análise comercial.',
    revision:'Revisar condições comerciais e responsabilidades antes de compartilhar a minuta.'
  };
  const option=String(selected.value||'');
  if(option==='custom'){
    if(details)details.open=true;
  }else{
    if(details)details.open=false;
    if(Object.prototype.hasOwnProperty.call(notes,option))note.value=notes[option];
  }
}
const ADMIN_LAUNCH_EXCEPTION_REASONS=Object.freeze({
  follow_up:'Risco revisado. Acompanhamento administrativo temporário assumido para esta pendência.',
  mitigated:'Medida mitigadora implantada e verificada para esta pendência.',
  temporary:'Exceção temporária aprovada após revisão dos limites e do risco operacional.'
});
const ADMIN_OPERATION_REASONS=Object.freeze({
  PRELAUNCH:Object.freeze({review:'Retorno à configuração para revisão operacional.'}),
  PILOT:Object.freeze({controlled:'Operação limitada autorizada após conferência das regras.'}),
  LIVE:Object.freeze({
    readiness:'Prontidão operacional consultada para autorizar ou revalidar a operação.',
    review:'Revisão das condições de operação e dos bloqueios de pedidos físicos.'
  }),
  PAUSED:Object.freeze({
    maintenance:'Pausa administrativa para manutenção programada.',
    risk:'Pausa por risco operacional identificado.',
    capacity:'Pausa por indisponibilidade de atendimento conferida.'
  })
});
function adminLaunchRequirementDecisionUI(key){
  const safe=String(key||'');
  if(!/^[a-z0-9_]{2,100}$/.test(safe))return '';
  const id=esc(safe);
  return '<details class="admin-launch-exception"><summary>Revisar e confirmar (marcar opções)</summary>'+
    '<label for="launch-exception-reason-'+id+'">Motivo realmente verificado</label>'+
    '<select id="launch-exception-reason-'+id+'" class="input">'+
      '<option value="">Selecione após conferir</option>'+
      '<option value="follow_up">Risco revisado e acompanhamento assumido</option>'+
      '<option value="mitigated">Mitigação implantada e verificada</option>'+
      '<option value="temporary">Exceção temporária autorizada</option></select>'+
    '<label for="launch-exception-hours-'+id+'">Validade da decisão</label>'+
    '<select id="launch-exception-hours-'+id+'" class="input">'+
      '<option value="24">24 horas</option><option value="72">3 dias</option>'+
      '<option value="168">7 dias</option></select>'+
    '<details><summary>Referência real existente (opcional)</summary>'+
      '<input id="launch-exception-evidence-'+id+'" class="input" maxlength="400"></details>'+
    '<label class="check-row"><input type="checkbox" id="launch-exception-confirm-'+id+'">'+
      '<span>Li o risco e assumo esta decisão; bloqueios de segurança continuam obrigatórios.</span></label>'+
    '<button class="secondary small" onclick="adminConfirmLaunchRequirement(&quot;'+id+'&quot;)">Registrar decisão</button></details>';
}
function adminOperationModePicker(mode){
  const permitted=mode==='PRELAUNCH'?['LIVE']:mode==='PAUSED'?['PRELAUNCH']:
    mode==='PILOT'?['LIVE','PAUSED']:mode==='LIVE'?['LIVE','PAUSED']:[];
  if(!permitted.length)return '';
  return '<details class="admin-operation-decision"><summary>Escolher motivo da mudança operacional</summary>'+
    '<label for="admin-operation-reason">Motivo conferido</label>'+
    '<select class="input" id="admin-operation-reason">'+
      '<option value="">Marque a situação real</option>'+
      permitted.map(status=>Object.entries(ADMIN_OPERATION_REASONS[status]).map(([key,reason])=>
        '<option value="'+esc(status+':'+key)+'">'+esc(reason)+'</option>').join('')).join('')+
    '</select><label class="check-row"><input id="admin-operation-confirm" type="checkbox">'+
    '<span>Conferi o estado operacional e confirmo a decisão selecionada.</span></label></details>';
}
function adminOperationalChosenReason(target){
  const choices=ADMIN_OPERATION_REASONS[target];
  const value=String(document.getElementById('admin-operation-reason')?.value||'');
  const prefix=target+':';
  if(!choices||!value.startsWith(prefix))return null;
  const key=value.slice(prefix.length);
  if(!Object.prototype.hasOwnProperty.call(choices,key)||
     document.getElementById('admin-operation-confirm')?.checked!==true)return null;
  return choices[key];
}
async function adminConfirmLaunchRequirement(requirementKey){
  const safe=String(requirementKey||'');
  if(!/^[a-z0-9_]{2,100}$/.test(safe))return toast('Pendência inválida.');
  const key=String(document.getElementById('launch-exception-reason-'+safe)?.value||'');
  if(!Object.prototype.hasOwnProperty.call(ADMIN_LAUNCH_EXCEPTION_REASONS,key))
    return toast('Marque o motivo verdadeiro após revisar o risco.');
  if(document.getElementById('launch-exception-confirm-'+safe)?.checked!==true)
    return toast('Confirme a revisão consciente da pendência.');
  const hours=Number(document.getElementById('launch-exception-hours-'+safe)?.value);
  if(![24,72,168].includes(hours))return toast('Selecione um período válido.');
  const expiresAt=new Date(Date.now()+hours*3600000).toISOString();
  const evidence=String(document.getElementById('launch-exception-evidence-'+safe)?.value||'').trim();
  if(evidence.length>400)return toast('Referência excessivamente longa.');
  const reason=ADMIN_LAUNCH_EXCEPTION_REASONS[key];
  if(!confirm('Estou ciente do risco e desejo registrar esta decisão administrativa.'))return;
  try{
    await adminPerform('confirm-launch-requirement',{
      requirementKey,
      status:'confirmed',
      reason,
      evidence,
      expiresAt,
      source:'admin-panel'
    });
    toast('Decisão registrada na auditoria');
  }catch(e){toast(String(e?.message||e))}
}
function adminRequireTypedConfirmation(expected,message){
  const value=prompt(message+'\n\nDigite exatamente: '+expected);
  return value===expected;
}
async function adminSetOperationMode(mode){
  const target=String(mode||'').toUpperCase();
  const labels={PRELAUNCH:'voltar para configuração',PILOT:'autorizar pedidos',LIVE:'ativar a plataforma ou revalidar pedidos',PAUSED:'pausar a plataforma'};
  if(!labels[target])return toast('Modo operacional inválido');
  const reason=adminOperationalChosenReason(target);
  if(!reason)return toast('Marque o motivo real e confirme a decisão operacional.');
  const confirmText=target==='PAUSED'
    ?'Pausar novos pedidos agora? Pedidos existentes e o painel continuarão acessíveis.'
    :target==='LIVE'
      ?'A plataforma poderá funcionar sem revendas. Pedidos físicos permanecerão bloqueados até haver fornecedor ofertável e confirmação administrativa. Continuar?'
      :target==='PILOT'
        ?'Ativar a operação agora? Novos pedidos serão permitidos conforme as regras e limites configurados.'
        :'Voltar para configuração? Novos pedidos ficarão bloqueados.';
  if(!confirm(confirmText))return;
  if(target==='LIVE'&&!adminRequireTypedConfirmation('CONFIRMAR OPERAÇÃO','Confirmação reforçada para manter a operação normal.'))return toast('Confirmação da operação cancelada');
  try{
    await adminPerform('set-operation-mode',{mode:target,reason});
    toast('Modo operacional atualizado para '+adminOperationModeLabel(target));
  }catch(e){toast(String(e?.message||e))}
}
async function adminSetCommerceEnabled(enabled){
  return adminSetOperationMode(enabled?'PILOT':'PAUSED');
}

const ADMIN_SUPPORT_RESOLUTION_REASONS=Object.freeze({
  guidance:'Orientação prestada ao solicitante e atendimento resolvido após conferência.',
  corrected:'Falha corrigida e verificada no contexto do atendimento.',
  not_reproducible:'Situação investigada e não reproduzida após conferência.',
  withdrawn:'Solicitante desistiu do atendimento, após confirmação.',
  duplicate:'Solicitação duplicada identificada após conferência.',
  no_reply:'Atendimento encerrado após tentativas de contato efetivamente documentadas.'
});
async function adminSetSupportStatus(caseId,status){
  if(!['in_review','resolved','closed'].includes(status))return;
  const label=status==='in_review'?'colocar este atendimento em análise':status==='resolved'?'resolver este atendimento':'encerrar este atendimento';
  let resolutionNote='';
  if(['resolved','closed'].includes(status)){
    const choice=String(document.getElementById('support-reason-'+caseId)?.value||'');
    const extra=String(document.getElementById('support-reason-extra-'+caseId)?.value||'').trim();
    if(document.getElementById('support-confirm-'+caseId)?.checked!==true)
      return toast('Confirme a tratativa real antes de concluir o atendimento.');
    if(extra.length>500)return toast('Detalhes muito longos.');
    if(choice==='custom')resolutionNote=extra.length>=5?extra:'';
    else if(Object.prototype.hasOwnProperty.call(ADMIN_SUPPORT_RESOLUTION_REASONS,choice))
      resolutionNote=ADMIN_SUPPORT_RESOLUTION_REASONS[choice]+(extra?' Detalhes: '+extra:'');
    if(resolutionNote.length<5)return toast('Marque a tratativa realizada ou informe outro motivo.');
  }
  if(!confirm('Confirma '+label+'?'))return;
  try{
    await adminPerform('support-case-status',{caseId,status,resolutionNote});
    toast(status==='in_review'?'Atendimento em análise':status==='resolved'?'Atendimento resolvido':'Atendimento encerrado');
  }catch(e){toast(String(e?.message||e))}
}

function adminGeneratePilotInviteToken(){
  const bytes=new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary='';
  for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function adminPilotInviteLink(token){
  const configured=String(globalThis.CHAMA_MERCHANT_ORIGIN||'https://parceiro.tamao.com.br').trim();
  const url=new URL(configured||'https://parceiro.tamao.com.br',location.href);
  url.pathname='/';
  url.search='';
  url.searchParams.set('pilot',token);
  url.hash='merchant-join';
  return url.toString();
}
async function adminIssuePilotInvite(id){
  const p=(adminRuntime.data?.pilotPartners||[]).find(x=>x.id===id);
  if(!p)return toast('Parceiro não encontrado');
  if(['converted','cancelled'].includes(String(p.onboarding_status||'')))return toast('Este parceiro não pode receber novo convite');
  const days=Number(document.getElementById('pilot-invite-days-'+id)?.value);
  if(![7,14,30,60,90].includes(days))return toast('Marque a validade do convite');
  if(p.activeInvite&&!confirm('Já existe um convite ativo. Rotacionar agora invalidará o link anterior. Continuar?'))return;
  const token=adminGeneratePilotInviteToken();
  const expiresAt=new Date(Date.now()+days*24*60*60*1000).toISOString();
  try{
    const result=await adminPerform('pilot-invite',{pilotPartnerId:id,inviteAction:'issue',token,expiresAt});
    const link=adminPilotInviteLink(token);
    try{await navigator.clipboard?.writeText(link)}catch{}
    prompt('Convite criado'+(Number(result?.rotatedPreviousCount||0)>0?' e o link anterior foi revogado':'')+'. Copie este link agora e envie ao parceiro. Por segurança, ele não poderá ser recuperado depois; se for perdido, rotacione o convite:',link);
    toast('Convite de parceiro criado com validade até '+new Date(result?.expiresAt||expiresAt).toLocaleString('pt-BR'));
  }catch(e){toast(String(e?.message||e))}
}
async function adminRevokePilotInvite(id){
  const p=(adminRuntime.data?.pilotPartners||[]).find(x=>x.id===id);
  if(!p)return toast('Parceiro não encontrado');
  if(!confirm('Revogar o convite ativo deste parceiro? O link deixará de funcionar imediatamente.'))return;
  try{
    const result=await adminPerform('pilot-invite',{pilotPartnerId:id,inviteAction:'revoke'});
    toast(Number(result?.revokedCount||0)>0?'Convite revogado':'Nenhum convite ativo para revogar');
  }catch(e){toast(String(e?.message||e))}
}

// V1.909 — selected shortcuts reuse ONLY user-reviewed fields; no remote mutation.
const ADMIN_PILOT_QUICK_FIELDS=Object.freeze({
  stock:Object.freeze(['0','5','10','25','50']),
  fee:Object.freeze(['0','5','10','15']),
  eta:Object.freeze(['15','30','45','60']),
});
function adminPilotQuickValue(id,field,value){
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(id||'')))return false;
  if(!Object.hasOwn(ADMIN_PILOT_QUICK_FIELDS,field)||
    !ADMIN_PILOT_QUICK_FIELDS[field].includes(String(value)))return false;
  const input=document.getElementById('pilot-'+id+'-'+field);
  if(!input||input.disabled)return false;
  input.value=String(value);return true;
}
function adminPilotReuseField(id,source,destination){
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(id||''))||
     !((source==='responsible'&&destination==='owner-name')||
       (source==='phone'&&destination==='whatsapp')))return false;
  const from=document.getElementById('pilot-'+id+'-'+source);
  const to=document.getElementById('pilot-'+id+'-'+destination);
  if(!from||!to||to.disabled||!String(from.value||'').trim())return false;
  to.value=String(from.value).trim();return true;
}
async function adminConvertPilotPartner(id){
  const p=(adminRuntime.data?.pilotPartners||[]).find(x=>x.id===id);
  if(!p)return toast('Parceiro não encontrado');
  if(['converted','cancelled'].includes(String(p.onboarding_status||'')))
    return toast('Este cadastro piloto já foi convertido ou cancelado. Atualize o painel.');
  const linked=p.onboarding?.application;
  if(p.onboarding?.ownerClaimed!==true||!['pending','approved'].includes(String(linked?.status||'')))
    return toast('Aguarde a reivindicação do convite e o cadastro válido pela mesma conta do parceiro. Atualize o painel.');
  const prefix='pilot-'+id;
  const value=(suffix)=>document.getElementById(prefix+'-'+suffix)?.value?.trim()||'';
  const checked=(suffix)=>document.getElementById(prefix+'-'+suffix)?.checked===true;
  const paymentMethods=[];
  if(checked('pay-pix'))paymentMethods.push('pix');
  if(checked('pay-cash'))paymentMethods.push('cash');
  if(checked('pay-card'))paymentMethods.push('card');
  const required={
    legalName:value('legal'),cnpj:value('cnpj'),responsibleName:value('responsible'),
    phone:value('phone'),whatsapp:value('whatsapp'),postalCode:value('postal'),
    city:value('city'),addressText:value('address')
  };
  if(Object.values(required).some(x=>!x))return toast('Preencha os dados reais obrigatórios da revenda');
  const state=String(value('state')).toUpperCase();
  if(!'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ').includes(state))
    return toast('Informe uma UF brasileira válida com duas letras.');
  const ownerUserId=null;
  const availableStock=Number(value('stock')||0);
  const deliveryFeeCents=Math.round(Number(value('fee')||0)*100);
  const baseEtaMinutes=Number(value('eta')||30);
  const radiusText=value('radius');
  if(!confirm('Criar esta revenda como PENDENTE? Compliance não será marcado como verificado e a revenda não ficará online automaticamente.'))return;
  try{
    const result=await adminPerform('assisted-merchant-onboarding',{
      draftId:id,
      tradeName:p.display_name,
      ...required,
      state,
      ownerUserId,
      ownerDisplayName:value('owner-name')||null,
      productCode:p.proposed_product_code,
      productName:adminProductName(p.proposed_product_code),
      pricingMode:p.pricing_mode||'fixed',
      minPriceCents:Number(p.min_delivered_price_cents||p.proposed_delivered_price_cents),
      preferredPriceCents:Number(p.preferred_delivered_price_cents||p.proposed_delivered_price_cents),
      maxPriceCents:Number(p.max_delivered_price_cents||p.proposed_delivered_price_cents),
      pricingStrategy:p.pricing_strategy||'balanced',
      availableStock,
      paymentMethods,
      deliveryFeeCents,
      baseEtaMinutes,
      acceptsCitywide:checked('citywide'),
      serviceRadiusKm:radiusText===''?null:Number(radiusText),
      adminNotes:value('notes')||null
    });
    toast(result?.alreadyConverted?'Parceiro já estava convertido':'Revenda criada como pendente');
  }catch(e){toast(String(e?.message||e))}
}

function adminFocusPilotFromApplication(id){
  const application=(adminRuntime.data?.applications||[]).find(a=>a.id===id);
  if(!application)return toast('Solicitação não está carregada. Atualize o painel.');
  const review=adminPilotApplicationReview(application);
  if(!review.pilot)return toast(review.notice||'O cadastro piloto não está visível.');
  const card=document.getElementById('admin-partner-work-pilot-'+review.pilot.id);
  if(!card)return toast('O cadastro piloto não está visível. Atualize o painel.');
  card.focus({preventScroll:true});
  card.scrollIntoView({block:'center',behavior:'instant'});
}
async function adminApproveApplication(id){
  const application=(adminRuntime.data?.applications||[]).find(a=>a.id===id);
  if(!application||application.status!=='pending')
    return toast('Esta solicitação já mudou ou não está carregada. Atualize o painel.');
  const review=adminPilotApplicationReview(application);
  if(review.linked){
    if(!review.ready)return toast(review.notice);
    const loaded=Date.parse(String(adminRuntime.lastSyncAt||''));
    if(!Number.isFinite(loaded)||loaded>Date.now()+60000||Date.now()-loaded>5*60000)
      return toast('Atualize o painel para confirmar o vínculo piloto antes de aprovar.');
  }
  const message='Aprovar o cadastro de '+String(application.company_name||'esta revenda')+
    ' ('+String(application.cnpj||'sem CNPJ')+')?\n'+
    (review.linked
      ?'Convite piloto associado à mesma conta do cadastro. A revenda permanece pendente e offline; estoque e preços ativos são protegidos pelo banco.'
      :'Aprovação não libera vendas, cidade ou compliance automaticamente.');
  if(!confirm(message))return;
  try{await adminPerform('approve-application',{applicationId:id});
    toast('Cadastro aprovado para validação')}
  catch(e){toast(String(e?.message||e))}
}
const ADMIN_APPLICATION_REJECTION_REASONS=Object.freeze({
  incomplete:'Rejeição após análise: dados ou documentos obrigatórios incompletos.',
  inconsistent:'Rejeição após análise: informações do cadastro inconsistentes.',
  ineligible:'Rejeição após análise: requisitos do cadastro não atendidos.',
  duplicate:'Rejeição após análise: cadastro duplicado identificado.',
  requested:'Rejeição após análise: cancelamento solicitado pelo interessado.'
});
async function adminRejectApplication(id){
  const choice=String(document.getElementById('application-reject-'+id)?.value||'');
  if(!Object.prototype.hasOwnProperty.call(ADMIN_APPLICATION_REJECTION_REASONS,choice))
    return toast('Marque o motivo verdadeiro da rejeição.');
  const reason=ADMIN_APPLICATION_REJECTION_REASONS[choice];
  if(!confirm('Rejeitar o cadastro? '+reason))return;
  try{await adminPerform('reject-application',{applicationId:id,reason});toast('Cadastro rejeitado')}catch(e){toast(String(e?.message||e))}
}
async function adminReviewMerchantRepresentation(id,decision,ownerUserId){
  const kind=document.getElementById('rep-kind-'+id)?.value||'legal_representative';
  const evidenceReference=String(document.getElementById('rep-evidence-'+id)?.value||'').trim();
  if(evidenceReference.length<8)return toast('Informe a fonte documental ou referência verificada (mínimo 8 caracteres).');
  if(decision==='verify'&&!ownerUserId)return toast('Esta revenda ainda não tem proprietário vinculado.');
  const msg=decision==='verify'
    ?'Você verificou documentalmente que o proprietário da conta representa esta empresa e está autorizado a vender em nome dela?'
    :'Confirma revogar agora a autorização do representante? Novos pedidos dessa revenda serão bloqueados.';
  if(!confirm(msg))return;
  try{
    const result=await adminPerform('merchant-representation-review',{
      merchantId:id,ownerUserId:decision==='verify'?ownerUserId:null,
      decision,authorityKind:decision==='verify'?kind:null,evidenceReference
    });
    toast(result?.representationCurrent?'Representante validado e registrado em auditoria':'Representação revogada. Novas vendas bloqueadas.');
  }catch(e){toast(String(e?.message||e));}
}

// V1.967 — Never turn a missing/stale verification form into an implicit
// pending CNPJ/ANP decision or a logistics capability revocation.
// These UI guards supplement, never replace, the server authority/RPC checks.
function adminMerchantActivationGate(merchant,now=Date.now()){
  const reasons=[];
  const checkedAt=Date.parse(String(adminRuntime.lastSyncAt||''));
  if(!Number.isFinite(checkedAt)||!Number.isFinite(now)||checkedAt>now+60000||now-checkedAt>5*60000)
    reasons.push('Atualize a consulta antes de ativar.');
  if(!merchant||!['pending','suspended'].includes(merchant.status))
    reasons.push('O estado atual do cadastro não permite ativação.');
  const owner=String(merchant?.activeOwnerUserId||'');
  const rep=merchant?.representationReview;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner)||
     !rep||rep.revoked_at!=null||rep.owner_user_id!==owner||
     typeof merchant?.cnpj!=='string'||!merchant.cnpj||rep.merchant_cnpj!==merchant.cnpj||
     !Number.isFinite(Date.parse(rep.expires_at))||Date.parse(rep.expires_at)<=now)
    reasons.push('Confirme a representação legal vigente na etapa 2.');
  const readiness=merchant?.readiness;
  if(readiness?.merchantId!==merchant?.id||readiness?.merchantStatus!==merchant?.status||
     readiness?.cnpjVerificationCurrent!==true||merchant?.compliance?.cnpj_status!=='verified')
    reasons.push('Confirme a regularidade vigente do CNPJ na etapa 1.');
  return {allowed:reasons.length===0,reasons};
}
function adminPartnerVerificationMutationTarget(id){
  const key=String(id||'');
  if(!adminReady()||adminRuntime.section!=='partners'||
     adminPartnersWorkspaceTab!=='verification'||
     !['superadmin','operations','compliance'].includes(adminCurrentRole())||
     adminRuntime.actionPending||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)||
     !Array.isArray(adminRuntime.data?.merchants))return null;
  return adminRuntime.data.merchants.find(m=>m?.id===key)||null;
}
async function adminSaveCompliance(id){
  if(!adminPartnerVerificationMutationTarget(id))
    return toast('Atualize a revenda e abra Documentos e ativação antes de salvar.');
  const cnpj=document.getElementById('cnpj-'+id);
  const anp=document.getElementById('anp-'+id);
  const reference=document.getElementById('anpref-'+id);
  const note=document.getElementById('notes-'+id);
  // A partial rebuild must never reset a previously verified status to pending.
  if(!cnpj||!anp||!reference||!note||
     !['pending','verified','rejected'].includes(cnpj.value)||
     !['pending','verified','not_required','rejected'].includes(anp.value)||
     typeof reference.value!=='string'||typeof note.value!=='string')
    return toast('Formulário de conformidade incompleto. Atualize e revise antes de salvar.');
  const cnpjStatus=cnpj.value,anpStatus=anp.value;
  const anpReference=reference.value.trim(),notes=note.value.trim();
  if(cnpjStatus==='verified'&&notes.length<5)return toast('Registre a fonte/evidência usada para verificar o CNPJ');
  if(anpStatus==='verified'&&anpReference.length<3)return toast('Informe a referência da consulta ANP');
  if((cnpjStatus==='rejected'||anpStatus==='rejected')&&notes.length<5)return toast('Documente a evidência da rejeição');
  const actor=String(adminRuntime.session?.user?.id||'');
  try{
    const result=await adminPerform('verify-merchant',{merchantId:id,cnpjStatus,anpStatus,anpReference,notes});
    if(actor!==String(adminRuntime.session?.user?.id||''))return;
    if(!result||result.ok===false)return toast('Validação não confirmada. Consulte o cadastro antes de repetir.');
    toast('Validação salva');
  }catch(e){if(actor===String(adminRuntime.session?.user?.id||''))toast(String(e?.message||e))}
}
async function adminSaveDeliveryCapability(id){
  if(!adminPartnerVerificationMutationTarget(id))
    return toast('Atualize a revenda e abra Documentos e ativação antes de salvar.');
  const checkbox=document.getElementById('mixed-'+id);
  const note=document.getElementById('mixednotes-'+id);
  if(!checkbox||typeof checkbox.checked!=='boolean'||!note||
     typeof note.value!=='string')
    return toast('Formulário de logística incompleto. Atualize antes de salvar.');
  const active=checkbox.checked,notes=note.value.trim();
  if(active&&!confirm('Confirma que esta revenda foi validada operacionalmente para cesta mista com GLP?'))return;
  const actor=String(adminRuntime.session?.user?.id||'');
  try{
    const result=await adminPerform('set-delivery-capability',{merchantId:id,active,notes});
    if(actor!==String(adminRuntime.session?.user?.id||''))return;
    if(!result||result.ok===false)return toast('Capacidade não confirmada. Consulte a revenda antes de repetir.');
    toast(active?'Capacidade logística verificada':'Capacidade logística revogada');
  }catch(e){if(actor===String(adminRuntime.session?.user?.id||''))toast(String(e?.message||e))}
}

async function adminSetMerchantPaymentCapability(merchantId,provider,enabled){
  const merchant=(adminRuntime.data?.merchants||[]).find(x=>x.id===merchantId);
  const name=merchant?.name||'esta revenda';
  const providerKey=String(provider||'').toLowerCase();
  const providerName=adminBillingProviderName(providerKey);
  const account=(merchant?.paymentAccounts||[]).find(x=>String(x?.provider||'').toLowerCase()===providerKey)||null;

  let preflight=null;
  if(enabled){
    try{
      preflight=await adminRunMerchantPaymentPreflight(merchantId,providerKey,{silent:true});
      render();
    }catch(e){
      return toast(String(e?.message||e));
    }
    if(preflight?.readyForActivation!==true){
      const blocked=(preflight?.blockingGates||[]).join(', ');
      return toast('Ativação bloqueada pela verificação obrigatória'+(blocked?' • '+blocked:''));
    }
  }

  const e2eValidated=preflight
    ?preflight.e2eValidated===true
    :account?.capabilities?.e2eValidated===true;
  const activationKind=e2eValidated?'reactivation':'pilot';
  const reference=prompt(
    enabled
      ?activationKind==='pilot'
        ?'Referência da ativação de '+providerName+' (ticket, plano ou acompanhamento):'
        :'Referência da reativação de '+providerName+' (integração já verificada):'
      :'Motivo/referência da suspensão de '+providerName+':'
  )||'';
  if(reference.trim().length<3)return toast('Informe uma referência auditável');

  const message=!enabled
    ?'Suspender confirmação automática via '+providerName+' para '+name+'? Transações já iniciadas continuam sujeitas ao controle seguro.'
    :activationKind==='pilot'
      ?'Verificação aprovada. Ativar confirmação automática via '+providerName+' para '+name+'? A primeira transação será acompanhada de forma controlada até existir evidência conclusiva. O dinheiro continuará indo diretamente à revenda.'
      :'Verificação aprovada. Reativar confirmação automática via '+providerName+' para '+name+'? Esta conta já possui evidência transacional persistida e o dinheiro continuará indo diretamente à revenda.';
  if(!confirm(message))return;

  if(enabled){
    const typed=activationKind==='pilot'?'ATIVAR PAGAMENTOS':'REATIVAR';
    const copy=activationKind==='pilot'
      ?'Todos os requisitos da verificação estão atendidos. A ativação libera a confirmação automática e mantém a primeira transação sob controle reforçado até a validação transacional.'
      :'Todos os requisitos da verificação estão atendidos. A reativação reutiliza a evidência transacional já registrada, sem alterar quem recebe o dinheiro.';
    if(!adminRequireTypedConfirmation(typed,copy)){
      return toast(activationKind==='pilot'?'Ativação dos pagamentos cancelada':'Reativação cancelada');
    }

    try{
      const fresh=await adminRunMerchantPaymentPreflight(merchantId,providerKey,{silent:true});
      if(fresh?.readyForActivation!==true){
        render();
        return toast('O estado mudou depois da confirmação. A ativação permaneceu bloqueada.');
      }
    }catch(e){
      render();
      return toast(String(e?.message||e));
    }
  }

  try{
    const result=await adminPerform('merchant-payment-capability',{
      merchantId,
      provider:providerKey,
      enabled:enabled===true,
      reference:reference.trim()
    });
    delete adminRuntime.paymentPreflights[adminPaymentPreflightKey(merchantId,providerKey)];
    toast(
      !result?.enabled
        ?'Confirmação automática suspensa em '+providerName
        :result?.activationKind==='pilot'
          ?'Confirmação automática ativada em '+providerName+' — aguardando validação transacional'
          :'Confirmação automática reativada em '+providerName+' — integração já verificada'
    );
  }catch(e){toast(String(e?.message||e))}
}

async function adminSetMerchantStatus(id,action){
  const merchant=adminPartnerVerificationMutationTarget(id);
  if(!merchant||!['activate-merchant','suspend-merchant'].includes(action))
    return toast('Revenda ou operação não confirmada. Atualize e revise o cadastro.');
  if(action==='activate-merchant'&&merchant.status==='active')
    return toast('Esta revenda já está ativa.');
  if(action==='suspend-merchant'&&merchant.status!=='active')
    return toast('Esta revenda já está fora de operação.');
  if(action==='activate-merchant'){
    const gate=adminMerchantActivationGate(merchant);
    if(!gate.allowed)return toast(gate.reasons.join(' '));
  }
  const label=action==='activate-merchant'?'ativar':'suspender';
  if(!confirm('Confirma '+label+' esta revenda?'))return;
  const actor=String(adminRuntime.session?.user?.id||'');
  try{
    const result=await adminPerform(action,{merchantId:id});
    if(actor!==String(adminRuntime.session?.user?.id||''))return;
    const expectedStatus=action==='activate-merchant'?'active':'suspended';
    if(result?.ok!==true||result.merchantId!==id||result.status!==expectedStatus)
      return toast('Status não confirmado para esta revenda. Consulte o cadastro antes de repetir.');
    toast('Status atualizado');
  }catch(e){if(actor===String(adminRuntime.session?.user?.id||''))toast(String(e?.message||e))}
}
const ADMIN_REFERRAL_REJECTION_REASONS=Object.freeze({
  address:'Vínculo de endereço de entrega confirmado e não justificado na revisão.',
  velocity:'Padrão anormal de indicações não esclarecido após a análise.',
  duplicate:'Cadastro ou vínculo duplicado confirmado na conferência.',
  insufficient:'Elegibilidade da indicação não comprovada após verificação.'
});
async function adminReviewReferral(orderId,decision){
  if(!['approved','rejected'].includes(decision))return;
  // Approval/rejection is a financial decision. Another Admin write must not
  // turn a null (busy) result into a falsely reported approved commission.
  if(!adminReady()||!['superadmin','finance'].includes(adminCurrentRole())||
     adminRuntime.actionPending)
    return toast('Outra ação ou sessão impede a revisão. Consulte a indicação novamente.');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(orderId||'')))
    return toast('Identificador da indicação inválido.');
  if(document.getElementById('referral-reviewed-'+orderId)?.checked!==true)
    return toast('Marque somente após conferir os sinais e a elegibilidade desta indicação.');
  let notes='Risco da indicação revisado individualmente; continuidade autorizada pelo administrador.';
  if(decision==='rejected'){
    const chosen=String(document.getElementById('referral-reason-'+orderId)?.value||'');
    if(!Object.prototype.hasOwnProperty.call(ADMIN_REFERRAL_REJECTION_REASONS,chosen))
      return toast('Selecione o motivo efetivamente confirmado para rejeitar.');
    notes=ADMIN_REFERRAL_REJECTION_REASONS[chosen];
  }
  if(!confirm(decision==='approved'?'Aprovar esta comissão após a revisão de risco?':'Rejeitar esta comissão? O pedido e cashback do comprador continuarão válidos.'))return;
  const actor=String(adminRuntime.session?.user?.id||'');
  try{
    const result=await adminPerform('review-referral',{orderId,decision,notes});
    if(actor!==String(adminRuntime.session?.user?.id||''))return;
    // The original idempotent SQL returns these exact three authority fields.
    // A 200 response alone is never proof that the selected order was reviewed.
    if(result?.ok!==true||String(result.orderId)!==String(orderId)||
       result.riskStatus!==decision)
      return toast('A revisão não foi confirmada para este pedido. Atualize a fila antes de tentar novamente.');
    toast(decision==='approved'?'Revisão aprovada; a comissão ainda depende das demais condições financeiras.':
      'Revisão rejeitada; consulte o histórico antes de considerar o saldo ajustado.');
  }catch(e){if(actor===String(adminRuntime.session?.user?.id||''))toast(String(e?.message||e))}
}
async function adminRetryReward(orderId){
  if(!confirm('Reprocessar os benefícios deste pedido agora? A entrega não será alterada.'))return;
  try{
    const result=await adminPerform('retry-reward',{orderId});
    if(result?.ok){
      toast(result?.alreadyResolved?'A dívida já estava resolvida':'Benefícios reprocessados com sucesso');
    }else{
      toast('O reprocessamento falhou e permaneceu registrado para revisão');
    }
  }catch(e){toast(String(e?.message||e))}
}

async function adminRetryAccounting(orderId){
  if(!confirm('Reprocessar a contabilidade deste pedido agora? A entrega e os benefícios não serão alterados.'))return;
  try{
    const result=await adminPerform('retry-accounting',{orderId});
    if(result?.ok){
      toast(result?.alreadyResolved?'A dívida contábil já estava resolvida':'Contabilidade reprocessada com sucesso');
    }else{
      toast('A contabilidade continuou em falha e permaneceu registrada');
    }
  }catch(e){toast(String(e?.message||e))}
}

async function adminSetPlatformAdmin(targetUserId,active,adminRole=null){
  const current=(adminRuntime.data?.platformAdmins||[]).find(x=>x.user_id===targetUserId);
  const role=adminRole||document.getElementById('admin-role-'+targetUserId)?.value||current?.admin_role||'readonly';
  if(active!==true&&!confirm('Desativar este administrador? O último Superadmin ativo nunca pode ser removido.'))return;
  try{
    await adminPerform('set-platform-admin',{targetUserId,active:active===true,adminRole:role});
    toast(active?'Acesso administrativo atualizado':'Administrador desativado');
  }catch(e){toast(String(e?.message||e))}
}
async function adminChangePlatformAdminRole(targetUserId){
  const current=(adminRuntime.data?.platformAdmins||[]).find(x=>x.user_id===targetUserId);
  if(!current)return toast('Administrador não encontrado');
  const role=document.getElementById('admin-role-'+targetUserId)?.value||current.admin_role;
  if(role===current.admin_role)return toast('O perfil já está selecionado');
  if(!confirm('Alterar o perfil deste administrador para '+adminRoleLabel(role)+'?'))return;
  if(role==='superadmin'&&!adminRequireTypedConfirmation('SUPERADMIN','Elevar uma conta a Superadmin concede autoridade máxima sobre o control plane.'))return toast('Alteração cancelada');
  return adminSetPlatformAdmin(targetUserId,current.active,role);
}
async function adminAddPlatformAdmin(){
  const targetEmail=document.querySelector('#admin-new-user-email')?.value.trim().toLowerCase()||'';
  const adminRole=document.querySelector('#admin-new-user-role')?.value||'readonly';
  if(targetEmail.length<3||targetEmail.length>160||!/^\S+@\S+\.\S+$/.test(targetEmail)){
    return toast('Informe um e-mail válido de conta permanente');
  }
  if(adminRole==='superadmin'&&!adminRequireTypedConfirmation('SUPERADMIN','Conceder Superadmin a uma nova conta entrega autoridade máxima sobre o control plane.'))return toast('Inclusão cancelada');
  try{
    await adminPerform('set-platform-admin',{targetEmail,active:true,adminRole});
    toast('Administrador adicionado como '+adminRoleLabel(adminRole));
  }catch(e){toast(String(e?.message||e))}
}

// A financial mutation is not confirmed by its HTTP ACK. Only a newly
// installed, same-operator finance summary may prove its terminal result.
function adminFinanceDecisionScope(actor){
  return !!actor&&adminReady()&&adminRoleCanSection('finance')&&
    String(adminRuntime.session?.user?.id||'')===actor;
}
async function adminFinanceDecisionProof(actor,action,payload,collection,id,check){
  const same=()=>adminFinanceDecisionScope(actor);
  if(!same()||adminRuntime.actionPending||
     adminRuntime.financeDecisionPending?.actor===actor)
    return {confirmed:false,blocked:true};
  const lock={actor};
  adminRuntime.financeDecisionPending=lock;
  let operationError=null;
  try{
    try{await adminPerform(action,payload)}catch(error){operationError=error}
    if(!same())return {changedAccount:true};
    const requestedAt=Date.now();
    let fresh=null;
    try{fresh=await adminRefresh({silent:true})}catch{}
    if(!same())return {changedAccount:true};
    const checked=Date.parse(String(adminRuntime.lastSyncAt||''));
    if(!fresh||adminRuntime.data!==fresh||
       !Number.isFinite(checked)||checked<requestedAt||checked>Date.now()+2000)
      return {confirmed:false,operationError};
    const row=(fresh.merchantBilling?.[collection]||[]).find(x=>x.id===id);
    return {confirmed:!!row&&check(row,fresh),row,operationError};
  }finally{
    if(adminRuntime.financeDecisionPending===lock)
      adminRuntime.financeDecisionPending=null;
  }
}
function adminFinanceDecisionMessage(result,success){
  if(result?.changedAccount)return;
  if(result?.confirmed)return toast(success);
  toast(result?.blocked
    ?'Há outra ação financeira em andamento ou o acesso mudou. Atualize antes de decidir.'
    :'A decisão financeira não foi confirmada na consulta atual. Confira o registro antes de repetir; não presuma que a operação falhou.');
}

async function adminResolveBillingRefund(refundId,refundAction){
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceDecisionScope(actor))
    return toast('Atualize o acesso financeiro antes de resolver um refund.');
  const billing=adminRuntime.data?.merchantBilling||{};
  const refund=(billing.refunds||[]).find(x=>x.id===refundId);
  if(!refund)return toast('Refund financeiro não encontrado');
  if(refund.status!=='review_required')return toast('Este refund já foi resolvido');

  const recovery=(billing.refundRecoveries||[]).find(x=>x.refund_id===refund.id)||null;

  if(refundAction==='dismiss-unrelated'){
    if(refund.payment_request_id||refund.merchant_id){
      return toast('Refund ligado não pode ser descartado como não relacionado.');
    }
    const reference=prompt('Explique por que este refund não pertence a uma cobrança TAMÃO:')||'';
    if(reference.trim().length<3)return toast('Informe a referência da resolução');
    if(!confirm('Confirmar que este refund não está relacionado ao TAMÃO? Esta opção só funciona para item sem revenda/solicitação vinculada.'))return;
    const outcome=await adminFinanceDecisionProof(actor,'merchant-billing-refund',
      {refundId,refundAction:'dismiss-unrelated',reference},'refunds',refundId,
      row=>row.status==='ignored_unrelated'&&
        !row.payment_request_id&&!row.merchant_id&&
        row.provider_event_id===refund.provider_event_id&&
        Number(row.amount_cents)===Number(refund.amount_cents));
    adminFinanceDecisionMessage(outcome,'Refund encerrado como não relacionado e confirmado na consulta financeira');
    return;
  }

  if(refundAction==='dismiss-excess'){
    if(!refund.payment_request_id||!refund.merchant_id){
      return toast('Somente refund ligado pode ser reconhecido como excesso.');
    }
    if(refund.match_reason!=='refund_total_exceeds_original'){
      return toast('Este refund não excede a exposição original.');
    }
    if(recovery){
      return toast('Ainda existe valor recuperável. Quite/aprove a obrigação antes de tratar o excesso.');
    }
    const reference=prompt('Referência para reconhecer que este valor excede a exposição original e não deve virar dívida:')||'';
    if(reference.trim().length<3)return toast('Informe a referência da resolução');
    if(!confirm('Reconhecer este refund como excesso acima do pagamento original? O fato do PSP permanecerá auditável, mas nenhum valor adicional será cobrado da revenda.'))return;
    const outcome=await adminFinanceDecisionProof(actor,'merchant-billing-refund',
      {refundId,refundAction:'dismiss-excess',reference},'refunds',refundId,
      row=>row.status==='resolved_excess'&&
        row.payment_request_id===refund.payment_request_id&&
        row.merchant_id===refund.merchant_id&&
        row.provider_event_id===refund.provider_event_id&&
        Number(row.amount_cents)===Number(refund.amount_cents));
    adminFinanceDecisionMessage(outcome,'Excesso do PSP reconhecido sem criar dívida adicional; registro confirmado');
    return;
  }

  toast('Refund ligado só pode ser recuperado por pagamento aprovado; excesso só pode ser reconhecido quando não houver exposição restante.');
}

async function adminBillingPaymentEventAction(paymentEventId,eventAction){
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceDecisionScope(actor))
    return toast('Atualize o acesso financeiro antes de revisar eventos.');
  const event=(adminRuntime.data?.merchantBilling?.paymentEvents||[]).find(x=>x.id===paymentEventId);
  if(!event)return toast('Evento financeiro não encontrado');
  if(eventAction==='ignore'){
    if(event.status!=='review_required')return toast('Somente eventos em revisão podem ser ignorados');
    const reason=prompt('Motivo para ignorar este evento financeiro:')||'';
    if(reason.trim().length<3)return toast('Informe o motivo');
    if(!confirm('Ignorar este evento sem apagar seu histórico? Ele continuará auditável.'))return;
    const outcome=await adminFinanceDecisionProof(actor,'merchant-billing-payment-event',
      {paymentEventId,eventAction,reason},'paymentEvents',paymentEventId,
      row=>row.status==='ignored'&&row.payment_request_id==null&&
        row.provider===event.provider&&
        row.provider_event_id===event.provider_event_id&&
        Number(row.amount_cents)===Number(event.amount_cents));
    adminFinanceDecisionMessage(outcome,'Evento encerrado como ignorado e confirmado na consulta financeira');
    return;
  }
  if(eventAction!=='recheck')return toast('Ação financeira inválida');
  const outcome=await adminFinanceDecisionProof(actor,'merchant-billing-payment-event',
    {paymentEventId,eventAction,reason:null},'paymentEvents',paymentEventId,
    row=>row.provider===event.provider&&
      row.provider_event_id===event.provider_event_id&&
      Number(row.amount_cents)===Number(event.amount_cents));
  if(outcome?.changedAccount)return;
  if(!outcome?.confirmed)return adminFinanceDecisionMessage(outcome,'Conciliação reprocessada');
  const status=String(outcome.row.status||'');
  if(status==='review_required'){
    toast('Evento consultado: permanece em revisão; nenhum crédito ou quitação confirmado.');
  }else if(['matched_exact','applied','already_applied'].includes(status)){
    toast('Evento reconciliado e confirmado no painel. Confira a solicitação antes de atribuir quitação.');
  }else{
    toast('Evento consultado com estado '+status+'. Confira o Financeiro antes de prosseguir.');
  }
}

async function adminResolveBillingPaymentRequest(paymentRequestId,requestAction,reconciledEventId=null,review=null){
  // Financial review belongs to exactly the account that opened the form.
  // A prompt or network response from an old operator may not authorize a
  // decision or display a successful settlement in the next session.
  const actor=String(adminRuntime.session?.user?.id||'');
  const scope=()=>!!actor&&adminReady()&&adminRoleCanSection('finance')&&
    String(adminRuntime.session?.user?.id||'')===actor;
  if(!scope()||adminRuntime.actionPending)
    return toast('Aguarde a operação atual ou atualize a sessão financeira.');
  const billing=adminRuntime.data?.merchantBilling||{};
  const request=(billing.paymentRequests||[]).find(x=>x.id===paymentRequestId);
  if(!request)return toast('Solicitação financeira não encontrada');
  if(request.status!=='pending')return toast('Esta solicitação já foi resolvida');
  const approve=requestAction==='approve';
  const expectedCents=Number(request.expected_amount_cents||0);
  const reconciledEvent=reconciledEventId
    ?(billing.paymentEvents||[]).find(x=>x.id===reconciledEventId)
    :null;
  if(reconciledEventId&&(
    !reconciledEvent
    ||reconciledEvent.status!=='matched_exact'
    ||reconciledEvent.payment_request_id!==request.id
  )){
    return toast('O evento conciliado mudou. Atualize o painel antes de aprovar.');
  }
  if(approve&&review&&review.confirmed!==true)return toast('Conferência do recebimento não confirmada.');
  let receivedAmountCents=null;
  let paymentMethod=null;
  let reconciliationKey=null;
  if(approve&&reconciledEvent){
    receivedAmountCents=Number(reconciledEvent.amount_cents||0);
    paymentMethod=String(reconciledEvent.payment_method||'');
    reconciliationKey=String(reconciledEvent.reconciliation_key||'').trim();
    if(receivedAmountCents!==expectedCents){
      return toast('O evento não possui o valor exato desta solicitação.');
    }
  }else if(approve&&review){
    if(review.confirmed!==true)return toast('Confirme a conferência do recebimento.');
    receivedAmountCents=adminParseMoneyToCents(review.receivedRaw);
    if(receivedAmountCents!==expectedCents)return toast('Valor recebido diferente do esperado. Não é possível aprovar esta solicitação.');
    paymentMethod=adminNormalizePaymentMethod(review.paymentMethod);
    if(!paymentMethod)return toast('Informe uma forma de pagamento válida');
    reconciliationKey=String(review.reconciliationKey||'').trim().replace(/\s+/g,' ');
    if(reconciliationKey.length<6||reconciliationKey.length>160){
      return toast('Informe um identificador único da transação entre 6 e 160 caracteres');
    }
  }else if(approve){
    const defaultAmount=(expectedCents/100).toFixed(2).replace('.',',');
    const receivedRaw=prompt('Valor efetivamente recebido (R$):',defaultAmount);
    if(receivedRaw==null)return;
    receivedAmountCents=adminParseMoneyToCents(receivedRaw);
    if(receivedAmountCents==null)return toast('Informe um valor recebido válido');
    if(receivedAmountCents!==expectedCents){
      return toast('Valor recebido diferente do esperado. Não é possível aprovar esta solicitação.');
    }
    const methodRaw=prompt('Forma confirmada: pix, transferencia, dinheiro, cartao ou outro','pix');
    if(methodRaw==null)return;
    paymentMethod=adminNormalizePaymentMethod(methodRaw);
    if(!paymentMethod)return toast('Informe uma forma de pagamento válida');
    const keyHint=paymentMethod==='pix'
      ? 'Identificador único da transação (EndToEndId do Pix):'
      : 'Identificador único da transação/recibo:';
    reconciliationKey=prompt(keyHint)||'';
    reconciliationKey=reconciliationKey.trim().replace(/\s+/g,' ');
    if(reconciliationKey.length<6||reconciliationKey.length>160){
      return toast('Informe um identificador único da transação entre 6 e 160 caracteres');
    }
  }
  const defaultReference=reconciledEvent
    ?'Evento '+reconciledEvent.provider+' • '+reconciledEvent.provider_event_id
    :'';
  const reference=review&&approve
    ?String(review.reference||'')
    :prompt(approve?'Referência/observação da conferência financeira:':'Motivo da rejeição:',defaultReference)||'';
  if(reference.trim().length<3)return toast('Informe uma referência');
  const amount=adminMoney(expectedCents);
  const approvalEffect=request.request_kind==='package_purchase'
    ?'creditará o pacote na conta da revenda.'
    :request.request_kind==='refund_recovery'
      ?'comprovará a recuperação do refund e permitirá retirar o hold se não houver outra pendência.'
      :'quitará o fechamento diário.';
  const message=approve
    ? 'Confirmar recebimento exato de '+amount+' via '+adminPaymentMethodLabel(paymentMethod)+'? Esta ação '+approvalEffect
    : 'Rejeitar esta solicitação de '+amount+'? Nenhum saldo será movimentado.';
  if(!confirm(message)||!scope())return;
  // Do not send a decision prepared for a request that changed while the
  // confirmation dialog was open, even when the same account remains active.
  const current=(adminRuntime.data?.merchantBilling?.paymentRequests||[])
    .find(x=>x.id===paymentRequestId);
  if(!current||current.status!=='pending'||
      Number(current.expected_amount_cents)!==expectedCents)
    return toast('A solicitação mudou. Atualize o financeiro antes de decidir.');
  const expectedStatus=approve?'approved':'rejected';
  const decision={
    paymentRequestId,requestAction,reference,receivedAmountCents,
    paymentMethod,reconciliationKey,paymentEventId:reconciledEvent?.id??null
  };
  // A successful RPC response is not proof that the current finance panel
  // received and installed the matching authenticated request state.
  // On an ambiguous transport failure, recover by summary GET only.
  async function confirmedByFreshSummary(){
    if(!scope())return false;
    const started=Date.now();
    let fresh=null;
    try{fresh=await adminRefresh({silent:true})}catch{}
    if(!scope())return false;
    const checked=Date.parse(String(adminRuntime.lastSyncAt||''));
    if(!fresh||adminRuntime.data!==fresh||!Number.isFinite(checked)||
        checked<started||checked>Date.now()+2000)return false;
    const row=(fresh.merchantBilling?.paymentRequests||[])
      .find(x=>x.id===paymentRequestId);
    if(!row||row.status!==expectedStatus||
        Number(row.expected_amount_cents)!==expectedCents)return false;
    if(!approve)return true;
    return Number(row.received_amount_cents)===receivedAmountCents&&
      String(row.payment_method||'')===paymentMethod&&
      String(row.reconciliation_key||'')===reconciliationKey&&
      (!decision.paymentEventId||
        String(row.provider_payment_event_id||'')===decision.paymentEventId);
  }
  let operationError=null;
  try{
    // Existing server RPC is idempotent; do not create a second write here.
    const accepted=await adminPerform('merchant-billing-payment-request',decision);
    if(accepted==null&&!adminRuntime.actionPending)
      operationError=new Error('O servidor não retornou confirmação da decisão.');
  }catch(error){operationError=error;}
  if(!scope())return;
  const proven=await confirmedByFreshSummary();
  if(!scope())return;
  if(proven){
    toast(approve?'Pagamento confirmado e conciliado no painel atualizado':'Rejeição confirmada no painel atualizado');
  }else{
    // A failed read is NOT a failed financial mutation. Do not encourage
    // blind retries, which might create duplicate or conflicting records.
    toast(operationError
      ?'Não foi possível confirmar o resultado da decisão financeira. Atualize a solicitação antes de qualquer nova tentativa.'
      :'Decisão enviada, mas não confirmada na leitura atual. Atualize a solicitação antes de qualquer nova tentativa.');
  }
}
const ADMIN_BILLING_CHOICE_REASONS=Object.freeze({
  plan:Object.freeze({
    terms:'Revisão administrativa das condições do plano para pedidos futuros.',
    pricing:'Ajuste da taxa comercial aplicável somente a novos pedidos.',
    availability:'Revisão de disponibilidade do plano para novas adesões.'
  }),
  flex:Object.freeze({
    requested:'Mudança para Flex solicitada pelo responsável da revenda, após conferência.',
    obsolete:'Plano pré-pago encerrado e retorno administrativo ao Flex após conferência.',
    correction:'Correção de seleção de plano conforme solicitação verificada.'
  }),
  waive:Object.freeze({
    correction:'Abono autorizado para corrigir cobrança indevida identificada e conferida.',
    adjustment:'Ajuste comercial excepcional autorizado após conferência do fechamento.',
    dispute:'Dispensa da obrigação autorizada após revisão documentada da contestação.'
  })
});
function adminBillingChoice(kind,id){
  const choices=ADMIN_BILLING_CHOICE_REASONS[kind];
  const key=String(document.getElementById('billing-choice-'+kind+'-'+id)?.value||'');
  if(!choices||!Object.prototype.hasOwnProperty.call(choices,key)){
    toast('Marque a justificativa verdadeira antes de continuar.');
    return null;
  }
  return choices[key];
}
function adminBillingRatePresetChange(safeId){
  const select=document.getElementById('billing-plan-rate-'+safeId);
  const input=document.getElementById('billing-plan-fee-'+safeId);
  const custom=document.getElementById('billing-plan-custom-'+safeId);
  if(!select||!input)return;
  const key=String(select.value||'');
  if(custom)custom.hidden=key!=='custom';
  if(['9','10','12','15'].includes(key))input.value=key;
  else if(key==='keep')input.value=String(input.dataset.initial||input.value);
}
function adminBillingRateValue(safeId){
  const selected=String(document.getElementById('billing-plan-rate-'+safeId)?.value||'');
  const input=document.getElementById('billing-plan-fee-'+safeId);
  if(selected==='keep')return Number(input?.dataset.initial||input?.value);
  if(['9','10','12','15'].includes(selected))return Number(selected);
  if(selected==='custom'||!selected)return Number(input?.value);
  return NaN;
}
async function adminSaveBillingPlan(planKey,expectedVersion){
  const safeId=String(planKey).replace(/[^a-z0-9_-]/gi,'');
  const feePct=adminBillingRateValue(safeId);
  if(!Number.isFinite(feePct)||feePct<=0||feePct>100)return toast('Informe uma taxa válida entre 0,01% e 100%');
  const platformFeeBps=Math.round(feePct*100);
  const active=planKey==='flex_daily'?true:document.getElementById('billing-plan-active-'+safeId)?.checked===true;
  const reason=adminBillingChoice('plan',safeId);
  if(!reason)return;
  if(!confirm('Salvar esta alteração somente para PEDIDOS FUTUROS? Pedidos já criados manterão suas taxas snapshotadas.'))return;
  try{
    await adminPerform('merchant-billing-plan',{planKey,expectedVersion,platformFeeBps,active,reason});
    toast('Plano de cobrança atualizado para pedidos futuros');
  }catch(e){toast(String(e?.message||e))}
}

async function adminSetMerchantFlex(merchantId){
  const reference=adminBillingChoice('flex',merchantId);
  if(!reference)return;
  if(!confirm('Voltar '+adminMerchantName(merchantId)+' ao Flex Diário? Só será permitido sem crédito pré-pago disponível ou reservado.'))return;
  try{
    await adminPerform('merchant-billing-action',{merchantId,billingAction:'set-flex',reference});
    toast('Plano Flex ativado');
  }catch(e){toast(String(e?.message||e))}
}
async function adminResolveDailyStatement(merchantId,statementId,billingAction){
  const actor=String(adminRuntime.session?.user?.id||'');
  if(!adminFinanceDecisionScope(actor))
    return toast('Atualize o acesso financeiro antes de abonar um fechamento.');
  if(billingAction!=='waive-statement'){
    return toast('Quitação D+1 exige uma solicitação de pagamento informada pela revenda.');
  }
  const statement=(adminRuntime.data?.merchantBilling?.statements||[])
    .find(x=>x.id===statementId&&x.merchant_id===merchantId);
  if(!statement||!['open','overdue'].includes(statement.status))
    return toast('O fechamento mudou. Atualize o Financeiro antes de abonar.');
  const reference=adminBillingChoice('waive',statementId);
  if(!reference)return;
  if(document.getElementById('billing-waive-confirm-'+statementId)?.checked!==true)
    return toast('Confirme que revisou o fechamento e que o abono dispensa o pagamento, sem registrá-lo como recebido.');
  if(!confirm('Abonar este fechamento diário?'))return;
  const current=(adminRuntime.data?.merchantBilling?.statements||[])
    .find(x=>x.id===statementId&&x.merchant_id===merchantId);
  if(!current||!['open','overdue'].includes(current.status)||
     Number(current.amount_due_cents)!==Number(statement.amount_due_cents))
    return toast('O fechamento mudou durante a confirmação. Atualize antes de decidir.');
  const outcome=await adminFinanceDecisionProof(actor,'merchant-billing-action',
    {merchantId,statementId,billingAction,reference},'statements',statementId,
    row=>row.status==='waived'&&row.merchant_id===merchantId&&
      row.paid_at==null&&!!row.waived_at&&
      Number(row.amount_due_cents)===Number(statement.amount_due_cents));
  adminFinanceDecisionMessage(outcome,'Fechamento diário abonado e confirmado na consulta financeira');
}

// A summary contains only OPEN items. A resolved item disappears after a
// successful action, so approval must be proven through an exact order detail,
// never through absence from the pending queue or a successful HTTP ACK.
function adminFinancialLedgerRecord(source,kind,targetId){
  if(kind==='platform_receivable')
    return (source?.receivables||[]).find(x=>x.order_id===targetId)||null;
  if(kind==='cashback_reimbursement')
    return (source?.cashbackReimbursements||[]).find(x=>x.order_id===targetId)||null;
  if(kind==='settlement_adjustment')
    return (source?.adjustments||[]).find(x=>x.id===targetId)||null;
  return null;
}
function adminFinancialDetailRecord(detail,kind,targetId,orderId){
  if(detail?.type!=='order'||detail.id!==orderId||
     detail.order?.id!==orderId)return null;
  const finance=detail.finance||{};
  if(kind==='platform_receivable')return finance.receivable?.order_id===orderId?finance.receivable:null;
  if(kind==='cashback_reimbursement')return finance.reimbursement?.order_id===orderId?finance.reimbursement:null;
  if(kind==='settlement_adjustment')
    return (finance.adjustments||[]).find(x=>x.id===targetId&&x.order_id===orderId)||null;
  return null;
}
function adminFinancialSameFact(row,base,kind,expectedStatus){
  const key=kind==='platform_receivable'?'platform_fee_cents':
    kind==='cashback_reimbursement'?'cashback_cents':'amount_cents';
  if(!row||!base||row.status!==expectedStatus||
     row.merchant_id!==base.merchant_id||row.order_id!==base.order_id||
     !Number.isSafeInteger(Number(base[key]))||
     Number(row[key])!==Number(base[key]))return false;
  if(kind==='settlement_adjustment'&&
     (row.id!==base.id||row.direction!==base.direction||
      row.adjustment_type!==base.adjustment_type))return false;
  return true;
}
async function adminFinancial(kind,targetId,financialAction){
  const actor=String(adminRuntime.session?.user?.id||'');
  const same=()=>adminFinanceDecisionScope(actor);
  const allowed=kind==='platform_receivable'?['paid','waived']:
    kind==='cashback_reimbursement'?['paid']:
    kind==='settlement_adjustment'?['paid','waived']:[];
  if(!same()||adminRuntime.actionPending||adminRuntime.financeDecisionPending)
    return toast('Atualize o acesso ou conclua a ação financeira em andamento.');
  if(!allowed.includes(financialAction))
    return toast('Ação financeira inválida. Atualize o painel.');
  const base=adminFinancialLedgerRecord(adminRuntime.data?.finance,kind,targetId);
  if(!base||base.status!=='open'||!base.order_id||
     (kind==='cashback_reimbursement'&&base.couponBacked!==false))
    return toast('Lançamento não está aberto ou a origem não foi verificada. Atualize o Financeiro.');
  const snapshot={...base};
  const lock={actor,kind,targetId};
  adminRuntime.financeDecisionPending=lock;
  try{
    const referenceRaw=prompt(financialAction==='paid'
      ?'Referência do comprovante externo conferido (obrigatória; não é validação automática do banco):'
      :'Justificativa auditável do abono (obrigatória):');
    if(referenceRaw==null)return;
    const reference=String(referenceRaw).trim();
    if(reference.length<3||reference.length>240)
      return toast('Informe referência auditável de 3 a 240 caracteres.');
    if(!confirm(financialAction==='paid'
      ?'Você conferiu o recebimento ou crédito fora do TAMÃO? Esta ação registrará uma quitação manual, sem comprovação bancária automática.'
      :'Confirmar abono contábil desta obrigação? O valor será dispensado sem registrar pagamento.'))return;
    if(!same())return;
    const command=(financialAction==='paid'?'PAGO ':'ABONAR ')+targetId;
    if(!adminRequireTypedConfirmation(command,'Confirmação reforçada da decisão financeira.'))return;
    if(!same())return;
    // Read the exact order once before writing. This catches a stale tab,
    // including changes that occurred during either confirmation prompt.
    let current=null;
    try{current=await adminInvoke({action:'entity-detail',entityType:'order',entityId:snapshot.order_id})}catch{}
    if(!same())return;
    const before=adminFinancialDetailRecord(current,kind,targetId,snapshot.order_id);
    if(!adminFinancialSameFact(before,snapshot,kind,'open'))
      return toast('O lançamento mudou ou não pode ser conferido. Atualize o Financeiro antes de decidir.');
    let result=null;
    try{result=await adminPerform('financial-action',{kind,targetId,financialAction,reference})}catch{}
    if(!same())return;
    let detail=null;
    try{detail=await adminInvoke({action:'entity-detail',entityType:'order',entityId:snapshot.order_id})}catch{}
    if(!same())return;
    const applied=adminFinancialDetailRecord(detail,kind,targetId,snapshot.order_id);
    const terminal=adminFinancialSameFact(applied,snapshot,kind,financialAction)&&
      applied.resolved_by===actor&&
      applied.resolution_reference===reference&&
      (kind==='settlement_adjustment'
        ?Number.isFinite(Date.parse(String(applied.settled_at||'')))
        :financialAction==='paid'
          ?Number.isFinite(Date.parse(String(applied.paid_at||'')))
          :Number.isFinite(Date.parse(String(applied.waived_at||''))));
    if(terminal){
      toast(financialAction==='paid'
        ?'Quitação manual confirmada no registro contábil. Não equivale a comprovante bancário automático.'
        :'Abono confirmado no registro contábil e vinculado à sua referência.');
    }else{
      toast('Resultado financeiro não confirmado no detalhe do pedido. Consulte o histórico antes de repetir; não presuma que a ação falhou.');
    }
  }finally{
    if(adminRuntime.financeDecisionPending===lock)
      adminRuntime.financeDecisionPending=null;
  }
}
async function adminReverseOrder(){
  const actor=String(adminRuntime.session?.user?.id||'');
  const same=()=>adminFinanceDecisionScope(actor);
  const orderId=document.querySelector('#admin-reverse-order')?.value.trim()||'';
  const reason=document.querySelector('#admin-reverse-reason')?.value.trim()||'';
  const reference=document.querySelector('#admin-reverse-ref')?.value.trim()||'';
  if(!same()||adminRuntime.actionPending||
     adminRuntime.reverseOrderPending?.actor===actor)
    return toast('Atualize o acesso ou conclua a ação financeira em andamento.');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)
     ||reason.length<3)return toast('Informe o UUID do pedido e o motivo');
  const lock={actor,orderId};
  adminRuntime.reverseOrderPending=lock;
  try{
    // This authenticated entity detail is authoritative even if the order is
    // outside the 120 most recently updated rows in the regular Admin summary.
    let original=null;
    try{original=await adminInvoke({action:'entity-detail',entityType:'order',entityId:orderId})}catch{}
    if(!same())return;
    const baseline=original?.order;
    if(original?.type!=='order'||original.id!==orderId||
       baseline?.id!==orderId||baseline.status!=='SETTLED'||
       baseline.financial_state!=='settled'||!baseline.settled_at)
      return toast('Pedido não está comprovadamente liquidado. Consulte os detalhes antes de reverter.');
    if(!confirm('Esta ação estornará benefícios e recebíveis do pedido. Confirmar?'))return;
    if(!same())return;
    if(!adminRequireTypedConfirmation('ESTORNAR '+orderId,'Confirmação reforçada de reversão financeira.'))
      return toast('Reversão cancelada');
    if(!same())return;
    // A lost ACK is ambiguous: never issue a second independent reversal.
    // Recover the actual financial state through a read-only exact-order GET.
    try{await adminPerform('reverse-order',{orderId,reason,reference})}catch{}
    if(!same())return;
    let proof=null;
    try{proof=await adminInvoke({action:'entity-detail',entityType:'order',entityId:orderId})}catch{}
    if(!same())return;
    const order=proof?.order,finance=proof?.finance;
    const matching=proof?.type==='order'&&proof.id===orderId&&
      order?.id===orderId&&order.merchant_id===baseline.merchant_id&&
      Number(order.total_cents)===Number(baseline.total_cents)&&
      order.status==='SETTLED'&&order.financial_state==='reversed'&&
      Number.isFinite(Date.parse(String(order.financial_reversed_at||'')))&&
      finance&&Array.isArray(finance.adjustments)&&
      (!finance.receivable||finance.receivable.order_id===orderId&&finance.receivable.status==='reversed')&&
      (!finance.reimbursement||finance.reimbursement.order_id===orderId&&finance.reimbursement.status==='reversed')&&
      finance.adjustments.every(x=>x.order_id===orderId&&
        x.merchant_id===order.merchant_id&&
        Number.isSafeInteger(Number(x.amount_cents))&&Number(x.amount_cents)>=0);
    if(matching){
      toast('Reversão financeira registrada e confirmada no pedido e nos lançamentos consultados.');
    }else{
      toast('Reversão sem confirmação atual do pedido e dos lançamentos. Consulte o histórico antes de repetir; não presuma que a operação falhou.');
    }
  }finally{
    if(adminRuntime.reverseOrderPending===lock)adminRuntime.reverseOrderPending=null;
  }
}

globalThis.adminRuntime=adminRuntime;
globalThis.adminPortalRequested=adminPortalRequested;
globalThis.adminReady=adminReady;
globalThis.adminBackendInit=adminBackendInit;
globalThis.adminSendLogin=adminSendLogin;
globalThis.adminRetryBootstrapFromUi=adminRetryBootstrapFromUi;
globalThis.adminSignOut=adminSignOut;
globalThis.adminRefresh=adminRefresh;
globalThis.adminLoadFinanceHistory=adminLoadFinanceHistory;
globalThis.adminLoadMerchantFinance=adminLoadMerchantFinance;
globalThis.adminMerchantFinanceFilter=adminMerchantFinanceFilter;
globalThis.adminSetFinanceWorkspace=adminSetFinanceWorkspace;
globalThis.adminFocusMerchantOperationsRecord=adminFocusMerchantOperationsRecord;
globalThis.adminSetMerchantNetworkFilter=adminSetMerchantNetworkFilter;
globalThis.adminOpenMerchantNetworkRecord=adminOpenMerchantNetworkRecord;
globalThis.adminFocusFinanceRecord=adminFocusFinanceRecord;
globalThis.adminPoll=adminPoll;
globalThis.adminPage=adminPage;
globalThis.adminRetryReward=adminRetryReward;
globalThis.adminRetryAccounting=adminRetryAccounting;
globalThis.adminSetPlatformAdmin=adminSetPlatformAdmin;
globalThis.adminAddPlatformAdmin=adminAddPlatformAdmin;
globalThis.adminChangePlatformAdminRole=adminChangePlatformAdminRole;
globalThis.adminCreateIncident=adminCreateIncident;
globalThis.adminIncidentAction=adminIncidentAction;
globalThis.adminAuditSearch=adminAuditSearch;
globalThis.adminResolveBillingPaymentRequest=adminResolveBillingPaymentRequest;
globalThis.adminSubmitBillingGuidedReview=adminSubmitBillingGuidedReview;
globalThis.adminGenerateBillingWebhookProbe=adminGenerateBillingWebhookProbe;
globalThis.adminCopyText=adminCopyText;
globalThis.adminSaveBillingPlan=adminSaveBillingPlan;
globalThis.adminSetMerchantFlex=adminSetMerchantFlex;
globalThis.adminResolveDailyStatement=adminResolveDailyStatement;
globalThis.openAdminPortal=openAdminPortal;


globalThis.adminFilterRegistry=adminFilterRegistry;
globalThis.adminCreateProductCategory=adminCreateProductCategory;
globalThis.adminToggleProductCategory=adminToggleProductCategory;
globalThis.adminCreateRegistryProduct=adminCreateRegistryProduct;
globalThis.adminSetProductActive=adminSetProductActive;
globalThis.adminPreviewCommercialPolicy=adminPreviewCommercialPolicy;
globalThis.adminSaveCommercialPolicy=adminSaveCommercialPolicy;
globalThis.adminOpenWhatsapp=adminOpenWhatsapp;
globalThis.adminOrderControl=adminOrderControl;
globalThis.adminVerifyLaunchPortals=adminVerifyLaunchPortals;
globalThis.adminConfirmLaunchRequirement=adminConfirmLaunchRequirement;
globalThis.adminSetOperationMode=adminSetOperationMode;
globalThis.adminSetCommerceEnabled=adminSetCommerceEnabled;
globalThis.adminSetSupportStatus=adminSetSupportStatus;
globalThis.adminIssuePilotInvite=adminIssuePilotInvite;
globalThis.adminRevokePilotInvite=adminRevokePilotInvite;
globalThis.adminConvertPilotPartner=adminConvertPilotPartner;
globalThis.adminFocusPilotFromApplication=adminFocusPilotFromApplication;
