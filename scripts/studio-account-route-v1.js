// Studio private workspace route. Only installed in the customer release.
// No account contents in URL, browser storage, analytics or server-rendered HTML.
(function(){
 let currentRoot=null,currentOwner='',loadEpoch=0,pending=false,dirtyGuard=false,active=false;
 const requested=new URLSearchParams(location.search).getAll('pacote');
 const buying=requested.length===1&&/^studio_(micro|suite|planner)_[a-z0-9_]{1,90}$/.test(requested[0]);
 const loadSelection=null;
 const publicaEnabled=false;
 const hostingParams=new URLSearchParams(location.search).getAll('publica');
 const hosting=publicaEnabled&&!requested.length&&hostingParams.length===1&&hostingParams[0]==='1';
 function describeHosting(intro){
  intro.querySelector('.studio-kicker').textContent='TAMÃO PUBLICA · HOSPEDAGEM';
  intro.querySelector('h1').textContent='Minhas páginas';
  intro.querySelector('.studio-lead').textContent='Gerencie seu endereço, suas correções e os pagamentos.';
  intro.querySelector('.studio-description').textContent='Importe um projeto do Studio ou abra uma página da sua conta. A hospedagem custa a partir de R$ 2,90 por 30 dias, sem renovação automática.';
  const aside=intro.querySelector('.studio-intro-aside');
  aside.setAttribute('aria-label','Recursos de hospedagem');
  aside.querySelector('.studio-aside-label').textContent='NA SUA CONTA';
  const steps=[
   ['Publicar uma página','Confira a prévia e escolha o plano. O prazo começa na aprovação.'],
   ['Corrigir uma versão','Veja o que precisa mudar e reenvie no mesmo endereço.'],
   ['Acompanhar o Pix','Consulte o pagamento ou a devolução no histórico.']
  ];
  aside.querySelectorAll(':scope > div').forEach((row,i)=>{
   row.querySelector('strong').textContent=steps[i][0];row.querySelector('p').textContent=steps[i][1];
  });
 }
 // The link identifies a product only. Never trust a title, amount or consent
 // from URL parameters. This summary cannot initiate an order or grant access.
 let selectedKey='';
 async function describeSelection(intro){
  if(!loadSelection)return;
  if(!document.getElementById('studio-selection-style')){
   const style=document.createElement('link');style.id='studio-selection-style';
   style.rel='stylesheet';style.href='/js/studio-selection-v1.css';document.head.append(style);
  }
  let offer;
  try{offer=(await loadSelection()).selectionFor(requested[0]);}catch{return;}
  if(!intro.isConnected||!allowed()||route()!=='studio')return;
  const title=intro.querySelector('h1'),lead=intro.querySelector('.studio-lead');
  const description=intro.querySelector('.studio-description'),back=intro.querySelector('.studio-tools-link');
  if(!offer){
   title.textContent='Pacote indisponível';
   lead.textContent='Escolha outra opção do Studio.';
   description.textContent='';back.href='/ferramentas/#premium';back.textContent='Ver pacotes disponíveis';return;
  }
  selectedKey=requested[0];
  const type={extra:'Extra',suite:'Suíte',planner:'Planejador'}[offer.kind];
  intro.querySelector('.studio-kicker').textContent='STUDIO PREMIUM · '+type.toUpperCase();
  title.textContent=offer.title;
  lead.textContent='R$ '+(offer.cents/100).toFixed(2).replace('.',',')+' · Pix único · Sem assinatura';
  description.textContent=offer.benefit;
  if(offer.slug){
   back.href='/ferramentas/'+offer.slug+'/#studio-premium';
   back.textContent='Ver a ferramenta gratuita';
  }else{
   back.href='/ferramentas/#premium-'+offer.sector;
   back.textContent='Comparar os dois pacotes';
  }
 }
 let returning=false;
 const signIn=()=>{returning=buying||hosting;go('club');};
 const allowed=()=>globalThis.CHAMA_PORTAL_ROLE==='customer'&&
  globalThis.adminPortalRequested?.()!==true&&globalThis.merchantPortalRequested?.()!==true&&
  typeof customerOriginSafe==='function'&&customerOriginSafe();
 // A confirmed session may also arrive in the original tab by an Auth event.
 globalThis.tamaoPublicaLoginPending=()=>hosting&&returning&&allowed()&&route()==='club';
 // Only a key found in the released catalog can cross to a separate email tab.
 globalThis.tamaoStudioPurchaseReturn=()=>buying&&returning&&allowed()&&route()==='club'?selectedKey:'';
 globalThis.tamaoStudioBeforeAuthReload=()=>{
  if(globalThis.tamaoPublicaLoginPending()||globalThis.tamaoStudioPurchaseReturn())history.replaceState(history.state,'',location.pathname+location.search+'#studio');
 };
 const verified=()=>typeof liveReady==='function'&&liveReady()&&
  liveRuntime.session?.user?.is_anonymous===false&&Boolean(liveRuntime.session?.user?.email_confirmed_at);
 const ownerKey=()=>verified()?JSON.stringify([String(liveRuntime.session.user.id||''),liveRuntime.authGeneration||0,String(liveRuntime.session.user.last_sign_in_at||'')]):'';
 function close(){
  loadEpoch++;pending=false;active=false;dirtyGuard=false;currentOwner='';
  globalThis.tamaoStudioAccountCandidateClose?.();currentRoot=null;
 }
 function shouldDiscard(){
  return !globalThis.tamaoStudioAccountHasUnsaved?.()||confirm('Você tem alterações ou um salvamento sem confirmação. Sair da criação?');
 }
 function makeButton(text,action){
  const b=document.createElement('button');b.type='button';b.className='primary';b.textContent=text;b.addEventListener('click',action);return b;
 }
 function show(root,text,action,label){
  const panel=document.createElement('div');panel.className='studio-access-panel';
  const kicker=document.createElement('span');kicker.className='studio-access-kicker';kicker.textContent='ACESSO À CONTA';
  const p=document.createElement('p');p.className='studio-access-message';p.setAttribute('role','status');p.textContent=text;panel.append(kicker,p);
  if(action)panel.append(makeButton(label,action));
  root.replaceChildren(panel);
 }
 function start(root){
  if(!allowed()||!root?.isConnected||route()!=='studio')return;
  const owner=ownerKey();
  if(currentRoot!==root||currentOwner!==owner){close();currentRoot=root;currentOwner=owner;}
  if(pending)return;
  if(active){globalThis.tamaoStudioAccountSync?.();return;}
  if(!verified()){
   if(typeof liveRuntime!=='undefined'&&liveRuntime.status==='loading'){show(root,'Conectando à sua conta TAMÃO…');return;}
   if(typeof liveRuntime!=='undefined'&&liveRuntime.status==='guest'){
    if(hosting){show(root,'Entre com seu e-mail confirmado para abrir suas páginas hospedadas.',signIn,'Entrar e continuar');return;}
    show(root,buying?'Entre com seu e-mail confirmado para continuar. Você confere as condições e o valor antes de gerar o Pix.':'Entre na sua conta e confirme seu e-mail para abrir suas criações privadas.',signIn,buying?'Entrar e continuar':'Acessar minha conta');return;
   }
   if(typeof liveReady==='function'&&liveReady()){
    show(root,'Confirme o e-mail da sua conta antes de continuar.',signIn,'Minha conta');return;
   }
   const lease=++loadEpoch;pending=true;
   show(root,'Conectando à sua conta TAMÃO…');
   backendInit().then(()=>{
    if(lease!==loadEpoch||!root.isConnected||route()!=='studio')return;
    pending=false;if(verified()||liveRuntime.status==='guest')start(root);
    else show(root,'Não foi possível conectar à sua conta.',()=>start(root),'Tentar novamente');
   }).catch(()=>{if(lease===loadEpoch&&root.isConnected){pending=false;show(root,'Não foi possível conectar à sua conta.',()=>start(root),'Tentar novamente');}});
   return;
  }
  const lease=++loadEpoch;pending=true;
  const current=()=>lease===loadEpoch&&root.isConnected&&route()==='studio'&&allowed()&&ownerKey()===owner&&!!owner;
  const restart=()=>{if(lease===loadEpoch){close();if(root.isConnected&&route()==='studio')start(root);}};
  show(root,'Abrindo o Studio privado…');
  import('./studio-account-portal-candidate.js').then(async()=>{
   if(!current()){restart();return;}
   // Confirm storage readiness before mounting the editor, without creating anything.
   const ready=await liveInvoke('studio-private',{action:'mine'},{sessionGuard:current});
   if(!current()){restart();return;}
   if(ready?.source!=='studio_private_v1')throw Error('STUDIO_BACKEND_UNAVAILABLE');
   const ok=await globalThis.tamaoStudioAccountCandidateMount(root,{hosting});
   if(!current()){restart();return;}
   pending=false;active=ok===true;dirtyGuard=active;
   if(!active)show(root,'Não foi possível abrir o editor.',()=>start(root),'Tentar novamente');
  }).catch(()=>{if(!current()){restart();return;}pending=false;show(root,'Não foi possível abrir o editor.',()=>start(root),'Tentar novamente');});
 }
 globalThis.tamaoStudioPrivateRender=function(app,r){
  if(!allowed()){if(currentRoot)close();return false;}
  if(returning&&r==='club'&&verified()){
   returning=false;go('studio');return true;
  }
  if(r!=='club')returning=false;
  if(r!=='studio'){
   if(currentRoot&&dirtyGuard&&!shouldDiscard()){
    history.replaceState(history.state,'',location.pathname+location.search+'#studio');return true;
   }
   if(currentRoot)close();
   return false;
  }
  if(!app)return true;
  let root=app.querySelector('#studio-account-root');
  if(!root){
   close();
   app.innerHTML=shell('<section class="page studio-page"><div class="studio-intro"><div class="studio-intro-copy"><p class="studio-kicker">TAMÃO STUDIO <span>•</span> SEU ESPAÇO CRIATIVO</p><h1>Minhas criações</h1><p class="studio-lead">Crie uma página com a sua identidade, no seu ritmo.</p><p class="studio-description">Seu espaço privado para criar e editar uma página por conta, com cinco modelos e exportação de projetos. Nesta etapa, nenhuma criação é publicada na internet.</p><div class="studio-hero-actions"><button type="button" class="studio-hero-cta" data-studio-access>Acessar meu Studio <span aria-hidden="true">→</span></button><a class="studio-tools-link" href="/ferramentas/">Ferramentas gratuitas <span aria-hidden="true">→</span></a></div></div><aside class="studio-intro-aside" aria-label="Recursos do Studio"><p class="studio-aside-label">DO SEU JEITO</p><div><span class="studio-step">01</span><div><strong>Personalize</strong><p>Textos, links e estilos visuais.</p></div></div><div><span class="studio-step">02</span><div><strong>Salve com segurança</strong><p>Seu projeto editável na sua conta.</p></div></div><div><span class="studio-step">03</span><div><strong>Decida o que compartilhar</strong><p>Você controla suas criações.</p></div></div></aside></div><div id="studio-account-root" class="studio-account-surface"></div></section>');
   root=app.querySelector('#studio-account-root');
   if(hosting)describeHosting(app.querySelector('.studio-intro'));
   if(buying){
    const intro=app.querySelector('.studio-intro');
    intro.closest('.studio-page').classList.add('studio-choosing');
    intro.querySelector('.studio-kicker').textContent='TAMÃO STUDIO · PREMIUM';
    intro.querySelector('h1').textContent='Seu pacote Premium';
    intro.querySelector('.studio-lead').textContent='Confira o produto antes de pagar.';
    intro.querySelector('.studio-description').textContent='Compra avulsa por Pix. Você pode reabrir o pacote em Minhas compras por 30 dias após a liberação.';
    intro.querySelector('.studio-intro-aside')?.remove();
    intro.querySelector('[data-studio-access]')?.remove();
    describeSelection(intro);
   }
   app.querySelector('[data-studio-access]')?.addEventListener('click',()=>{if(!verified()){signIn();return;}const section=hosting&&root.querySelector('.tp-workspace')||root;section.scrollIntoView({block:'start'});section.querySelector('button:not([disabled]):not([hidden])')?.focus({preventScroll:true});});
  }
  updatePublicPageIdentity('studio');
  if(hosting){
   // The other account link must leave this query, even from the same hash.
   for(const link of document.querySelectorAll('a.tamao-account-entry[href="#studio"]'))link.setAttribute('href','/#studio');
   document.title='Minhas páginas — TAMÃO Publica';
   document.querySelector('meta[name="description"]')?.setAttribute('content','Gerencie suas páginas hospedadas no TAMÃO, envie correções e acompanhe o Pix.');
   const button=app.querySelector('[data-studio-access]');
   if(button)button.firstChild.textContent=verified()?'Abrir minhas páginas ':'Entrar para gerenciar ';
  }
  if(root)start(root);
  return true;
 };
 window.addEventListener('beforeunload',event=>{if(dirtyGuard&&globalThis.tamaoStudioAccountHasUnsaved?.()){event.preventDefault();event.returnValue='';}});
 window.addEventListener('pagehide',close);
 // A history-restored document has had its private DOM disposed. Re-enter
 // through the same authenticated read gate, never resurrect old editor data.
 window.addEventListener('pageshow',event=>{if(event.persisted&&allowed()&&route()==='studio')render();});
})();
