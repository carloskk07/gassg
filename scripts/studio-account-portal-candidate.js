// Customer portal candidate. The existing customer runtime is the only auth
// transport. No second Supabase client, no copied access token, no storage.
(function(){
 let publica=null,publicaSurface=null,publicaStyle=null,current=null,extra=null,extraSurface=null,freeSurface=null,pro=null,proSurface=null,proStyle=null,epoch=0;
 const sectorPreviewEnabled=false; // read-only internal composition, never release authorization
 const storeEnabled=false;
 const proPreviewEnabled=false; // internal build preview only, never commercial authorization
 const extraEnabled=false; // candidate build opt-in only, never a server entitlement
 const publicaEnabled=false; // closed by default; independent of free publication
 const publicationEnabled=false; // replaced only by the gated official build
 function valid(){
  return typeof liveReady==='function'&&liveReady()&&customerOriginSafe()
   &&globalThis.adminPortalRequested?.()!==true&&globalThis.merchantPortalRequested?.()!==true;
 }
 function account(){
  const u=valid()?liveRuntime.session?.user:null;
  return u&&u.is_anonymous===false&&u.email_confirmed_at?{id:u.id,verified:true,sessionKey:JSON.stringify([liveRuntime.authGeneration||0,String(u.last_sign_in_at||'')])}:null;
 }
 function close(){
  epoch++;publica?.dispose();publica=null;publicaSurface?.remove();publicaSurface=null;publicaStyle?.remove();publicaStyle=null;pro?.dispose();pro=null;proSurface?.remove();proSurface=null;proStyle?.remove();proStyle=null;extra?.dispose();extra=null;extraSurface?.remove();extraSurface=null;current?.dispose();current=null;freeSurface?.remove();freeSurface=null;
 }
 globalThis.tamaoStudioAccountCandidateClose=close;
 globalThis.tamaoStudioAccountHasUnsaved=()=>publica?.hasUnsaved()===true||current?.hasUnsaved()===true||extra?.hasUnsaved()===true||pro?.hasUnsaved()===true;
 globalThis.tamaoStudioAccountSync=()=>{publica?.refresh();current?.sync();extra?.refresh();pro?.refresh();};
 globalThis.tamaoStudioAccountCandidateMount=async (root,{hosting=false}={})=>{
  close();const lease=epoch;
  if(!root||!valid())throw Error('STUDIO_ACCOUNT_UNAVAILABLE');
  const module=await import('./studio-account-workspace-v1.js');
  if(epoch!==lease||!root.isConnected||!valid())return false;
  let freeRoot=root;
  if(extraEnabled||storeEnabled||publicaEnabled){
   freeRoot=document.createElement('div');freeRoot.className='studio-free-workspace';
   root.replaceChildren(freeRoot);freeSurface=freeRoot;
  }
  current=module.mountStudioAccountWorkspace(freeRoot,{
   currentAccount:account,
   invoke:(body,options)=>liveInvoke('studio-private',body,{
    sessionGuard:()=>epoch===lease&&root.isConnected&&options.sessionGuard()===true
   }),
   invokePublication:publicationEnabled?(body,options)=>liveInvoke('studio-publication',body,{
    sessionGuard:()=>epoch===lease&&root.isConnected&&options.sessionGuard()===true
   }):undefined,
   requestId:()=>crypto.randomUUID(),
   confirmDiscard:()=>confirm('Descartar a edição local e consultar a criação salva? Baixe o projeto antes se quiser guardá-lo.')
  });
  if(publicaEnabled){
   const surface=document.createElement('section');surface.className='card studio-publica-access';
   const title=document.createElement('h2');title.textContent='TAMÃO Publica';
   const description=document.createElement('p');description.textContent='Hospede a página completa com fotos em um endereço seu no TAMÃO. A partir de R$ 2,90 por 30 dias, sem renovação automática. Criar e baixar o projeto continua grátis.';
   const open=document.createElement('button');open.type='button';open.textContent='Gerenciar hospedagens';
   const status=document.createElement('p');status.setAttribute('role','status');const host=document.createElement('div');
   surface.append(title,description,open,status,host);root.prepend(surface);publicaSurface=surface;
   const initial=account(),available=()=>{const a=account();return epoch===lease&&root.isConnected&&host.isConnected&&!!initial&&a?.id===initial.id&&a?.sessionKey===initial.sessionKey;};
   open.addEventListener('click',async()=>{
    if(!available()||route()!=='studio'||publica||open.disabled)return;
    open.disabled=true;status.textContent='Consultando hospedagens…';
    try{
     const mod=await import('./studio-publica-workspace-v1.js');if(!available()||route()!=='studio')return;
     const style=document.createElement('link');style.rel='stylesheet';style.href='/js/studio-publica-workspace-v1.css';document.head.append(style);publicaStyle=style;
     const mounted=mod.mountPublicaWorkspace(host,{available,currentAccount:account,invoke:(body,options)=>liveInvoke('studio-publica',body,{sessionGuard:()=>available()&&route()==='studio'&&options.sessionGuard()===true})});
     if(!available()){mounted.dispose();return;}publica=mounted;open.hidden=true;status.textContent='';
     if(hosting){
      title.hidden=description.hidden=true;
      host.style.scrollMarginTop='90px';
      host.scrollIntoView({block:'start'});
     }
    }catch{if(available()){publicaStyle?.remove();publicaStyle=null;status.textContent='Hospedagens indisponíveis. As ferramentas gratuitas continuam disponíveis.';open.disabled=false;}}
   });
   if(hosting)open.click();
  }
  if(extraEnabled){
   const surface=document.createElement('section');surface.className='card studio-extra-access';
   const heading=document.createElement('h2');heading.textContent='Projetos adicionais';
   const note=document.createElement('p');note.textContent='Área de projetos privados adicionais. A disponibilidade de edição depende da autorização do servidor. Sua criação gratuita continua independente.';
   const open=document.createElement('button');open.type='button';open.textContent='Abrir biblioteca adicional';
   const status=document.createElement('p');status.setAttribute('role','status');
   const host=document.createElement('div');surface.append(heading,note,open,status,host);
   root.append(surface);extraSurface=surface;
   const initial=account();
   // Keep the local edit alive until the parent navigation guard decides
   // whether to discard it. The hash may already be changing at that point.
   const available=()=>{const a=account();return epoch===lease&&root.isConnected&&host.isConnected&&!!initial&&a?.id===initial.id&&a?.sessionKey===initial.sessionKey;};
   const canUse=()=>available()&&route()==='studio';
   open.addEventListener('click',async()=>{
    if(!canUse()||extra||open.disabled)return;
    open.disabled=true;status.textContent='Abrindo biblioteca…';
    try{
     const candidate=await import('./studio-extra-customer-mount-v1.js');
     if(!canUse())return;
     const mounted=candidate.mountStudioExtraCustomer(host,{enabled:true,available,currentAccount:account,liveInvoke:(name,body,options)=>liveInvoke(name,body,{sessionGuard:()=>canUse()&&options.sessionGuard()===true}),
      requestId:()=>crypto.randomUUID(),confirmAction:message=>confirm(message),
      downloadHtml:html=>{
       if(!canUse()||!confirm('Baixar a cópia privada em HTML? Ela não será publicada no TAMÃO.')||!canUse())return;
       const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
       const a=document.createElement('a');a.href=url;a.download='projeto-adicional-tamao.html';
       try{host.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
      }
     });
     if(!canUse()){mounted.dispose();return;}
     if(!mounted.mounted)throw Error('STUDIO_EXTRA_UNAVAILABLE');
     extra=mounted;status.textContent='';open.hidden=true;
    }catch{if(available()){status.textContent='Não foi possível abrir a biblioteca. Sua criação gratuita continua disponível.';open.disabled=false;}}
   });
  }
  if(proPreviewEnabled){
   const surface=document.createElement('section');surface.className='card studio-pro-access';
   const heading=document.createElement('h2');heading.textContent='Central Pro — validação interna';
   const note=document.createElement('p');note.textContent='Ferramentas locais em avaliação. Nenhum pedido ou benefício comercial é liberado aqui.';
   const open=document.createElement('button');open.type='button';open.textContent='Abrir Central Pro';
   const status=document.createElement('p');status.setAttribute('role','status');const host=document.createElement('div');surface.append(heading,note,open,status,host);const requested=new URLSearchParams(location.search).getAll('pacote');
   const direct=storeEnabled&&requested.length===1&&/^studio_(micro|suite|planner)_[a-z0-9_]{1,90}$/.test(requested[0]);
   if(storeEnabled)root.prepend(surface);else root.append(surface);
   proSurface=surface;
   const initial=account(),available=()=>{const a=account();return epoch===lease&&root.isConnected&&host.isConnected&&!!initial&&a?.id===initial.id&&a?.sessionKey===initial.sessionKey;};
   open.addEventListener('click',async()=>{
    if(!available()||route()!=='studio'||pro||open.disabled)return;open.disabled=true;status.textContent='Abrindo Central Pro…';
    try{const mod=sectorPreviewEnabled?await import('./studio-pro/studio-sector-portal-composition-candidate-v1.mjs'):await import('./studio-pro/studio-pro-workbench-candidate-v1.mjs');if(!available()||route()!=='studio')return;
     const style=document.createElement('link');style.rel='stylesheet';style.href='/js/studio-pro/studio-business-kit-workspace-candidate.css';document.head.append(style);proStyle=style;
     const opts={enabled:true,available,currentAccount:account,confirmDiscard:message=>confirm(message)};
     const mounted=sectorPreviewEnabled?mod.mountStudioSectorPortal(host,{...opts,liveInvoke:(name,body,options)=>liveInvoke(name,body,{sessionGuard:()=>available()&&route()==='studio'&&options.sessionGuard()===true})}):mod.mountStudioProWorkbench(host,opts);
     if(!available()){mounted.dispose();return;}if(!mounted.mounted)throw Error('STUDIO_PRO_UNAVAILABLE');pro=mounted;open.hidden=true;status.textContent='';
     if(storeEnabled){
      note.hidden=true;heading.hidden=true;
      if(direct&&route()==='studio')surface.scrollIntoView({block:'start'});
     }
    }catch{if(available()){proStyle?.remove();proStyle=null;status.textContent='Não foi possível abrir a Central Pro. Sua criação gratuita continua disponível.';open.disabled=false;}}
   });
   // Opening a reviewed product only selects it. No intent, consent or payment.
   if(direct)open.click();
  }
  return true;
 };
 const sync=()=>globalThis.tamaoStudioAccountSync();
 window.addEventListener('pagehide',close);
 window.addEventListener('storage',sync);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('focus',sync);
})();
