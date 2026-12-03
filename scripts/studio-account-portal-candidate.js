// Customer portal candidate. The existing customer runtime is the only auth
// transport. No second Supabase client, no copied access token, no storage.
(function(){
 let current=null,extra=null,extraSurface=null,freeSurface=null,epoch=0;
 const extraEnabled=false; // candidate build opt-in only, never a server entitlement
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
  epoch++;extra?.dispose();extra=null;extraSurface?.remove();extraSurface=null;current?.dispose();current=null;freeSurface?.remove();freeSurface=null;
 }
 globalThis.tamaoStudioAccountCandidateClose=close;
 globalThis.tamaoStudioAccountHasUnsaved=()=>current?.hasUnsaved()===true||extra?.hasUnsaved()===true;
 globalThis.tamaoStudioAccountSync=()=>{current?.sync();extra?.refresh();};
 globalThis.tamaoStudioAccountCandidateMount=async root=>{
  close();const lease=epoch;
  if(!root||!valid())throw Error('STUDIO_ACCOUNT_UNAVAILABLE');
  const module=await import('./studio-account-workspace-v1.js');
  if(epoch!==lease||!root.isConnected||!valid())return false;
  let freeRoot=root;
  if(extraEnabled){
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
  return true;
 };
 const sync=()=>globalThis.tamaoStudioAccountSync();
 window.addEventListener('pagehide',close);
 window.addEventListener('storage',sync);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('focus',sync);
})();
