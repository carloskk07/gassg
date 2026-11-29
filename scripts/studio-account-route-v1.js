// Studio private workspace route. Only installed in the customer release.
// No account contents in URL, browser storage, analytics or server-rendered HTML.
(function(){
 let currentRoot=null,loadEpoch=0,pending=false,dirtyGuard=false,active=false;
 const allowed=()=>globalThis.CHAMA_PORTAL_ROLE==='customer'&&
  globalThis.adminPortalRequested?.()!==true&&globalThis.merchantPortalRequested?.()!==true&&
  typeof customerOriginSafe==='function'&&customerOriginSafe();
 const verified=()=>typeof liveReady==='function'&&liveReady()&&
  liveRuntime.session?.user?.is_anonymous===false&&Boolean(liveRuntime.session?.user?.email_confirmed_at);
 function close(){
  loadEpoch++;pending=false;active=false;dirtyGuard=false;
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
  if(!allowed()||!root?.isConnected||route()!=='studio'||pending)return;
  if(active&&currentRoot===root){globalThis.tamaoStudioAccountSync?.();return;}
  if(currentRoot!==root){close();currentRoot=root;}
  if(!verified()){
   if(typeof liveRuntime!=='undefined'&&liveRuntime.status==='loading'){show(root,'Conectando à sua conta TAMÃO…');return;}
   if(typeof liveRuntime!=='undefined'&&liveRuntime.status==='guest'){
    show(root,'Entre na sua conta e confirme seu e-mail para abrir suas criações privadas.',()=>go('club'),'Acessar minha conta');return;
   }
   if(typeof liveReady==='function'&&liveReady()){
    show(root,'Confirme o e-mail da sua conta antes de continuar.',()=>go('club'),'Minha conta');return;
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
  show(root,'Abrindo o Studio privado…');
  import('./studio-account-portal-candidate.js').then(async()=>{
   if(lease!==loadEpoch||route()!=='studio'||!root.isConnected)return;
   if(!verified()){pending=false;start(root);return;}
   // Confirm storage readiness before mounting the editor, without creating anything.
   const ready=await liveInvoke('studio-private',{action:'mine'},{sessionGuard:()=>lease===loadEpoch&&root.isConnected&&route()==='studio'&&verified()});
   if(lease!==loadEpoch||!root.isConnected||route()!=='studio')return;
   if(ready?.source!=='studio_private_v1')throw Error('STUDIO_BACKEND_UNAVAILABLE');
   const ok=await globalThis.tamaoStudioAccountCandidateMount(root);
   if(lease!==loadEpoch||!root.isConnected)return;
   pending=false;active=ok===true;dirtyGuard=active;
   if(!active)show(root,'Não foi possível abrir o editor.',()=>start(root),'Tentar novamente');
  }).catch(()=>{if(lease===loadEpoch&&root.isConnected){pending=false;show(root,'Não foi possível abrir o editor.',()=>start(root),'Tentar novamente');}});
 }
 globalThis.tamaoStudioPrivateRender=function(app,r){
  if(!allowed())return false;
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
   app.innerHTML=shell('<section class="page studio-page"><div class="studio-intro"><div class="studio-intro-copy"><p class="studio-kicker">TAMÃO STUDIO <span>•</span> SEU ESPAÇO CRIATIVO</p><h1>Minhas criações</h1><p class="studio-lead">Crie uma página com a sua identidade, no seu ritmo.</p><p class="studio-description">Seu espaço privado para criar, editar e salvar páginas. Nesta etapa, nenhuma criação é publicada na internet.</p><div class="studio-hero-actions"><button type="button" class="studio-hero-cta" data-studio-access>Acessar meu Studio <span aria-hidden="true">→</span></button><a class="studio-tools-link" href="/ferramentas/">Ferramentas gratuitas <span aria-hidden="true">→</span></a></div></div><aside class="studio-intro-aside" aria-label="Recursos do Studio"><p class="studio-aside-label">DO SEU JEITO</p><div><span class="studio-step">01</span><div><strong>Personalize</strong><p>Textos, links e estilos visuais.</p></div></div><div><span class="studio-step">02</span><div><strong>Salve com segurança</strong><p>Seu projeto editável na sua conta.</p></div></div><div><span class="studio-step">03</span><div><strong>Decida o que compartilhar</strong><p>Você controla suas criações.</p></div></div></aside></div><div id="studio-account-root" class="studio-account-surface"></div></section>');
   root=app.querySelector('#studio-account-root');
   app.querySelector('[data-studio-access]')?.addEventListener('click',()=>{if(!verified()){go('club');return;}root.scrollIntoView({block:'start'});root.querySelector('button:not([disabled])')?.focus({preventScroll:true});});
  }
  updatePublicPageIdentity('studio');
  if(root)start(root);
  return true;
 };
 window.addEventListener('beforeunload',event=>{if(dirtyGuard&&globalThis.tamaoStudioAccountHasUnsaved?.()){event.preventDefault();event.returnValue='';}});
 window.addEventListener('pagehide',close);
})();
