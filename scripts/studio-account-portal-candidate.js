// Customer portal candidate. The existing customer runtime is the only auth
// transport. No second Supabase client, no copied access token, no storage.
(function(){
 let current=null,epoch=0;
 const publicationEnabled=false; // replaced only by the gated official build
 function valid(){
  return typeof liveReady==='function'&&liveReady()&&customerOriginSafe()
   &&globalThis.adminPortalRequested?.()!==true&&globalThis.merchantPortalRequested?.()!==true;
 }
 function account(){
  const u=valid()?liveRuntime.session?.user:null;
  return u&&u.is_anonymous===false&&u.email_confirmed_at?{id:u.id,verified:true}:null;
 }
 function close(){
  epoch++;current?.dispose();current=null;
 }
 globalThis.tamaoStudioAccountCandidateClose=close;
 globalThis.tamaoStudioAccountHasUnsaved=()=>current?.hasUnsaved()===true;
 globalThis.tamaoStudioAccountSync=()=>current?.sync();
 globalThis.tamaoStudioAccountCandidateMount=async root=>{
  close();const lease=epoch;
  if(!root||!valid())throw Error('STUDIO_ACCOUNT_UNAVAILABLE');
  const module=await import('./studio-account-workspace-v1.js');
  if(epoch!==lease||!root.isConnected||!valid())return false;
  current=module.mountStudioAccountWorkspace(root,{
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
  return true;
 };
 const sync=()=>current?.sync();
 window.addEventListener('pagehide',close);
 window.addEventListener('storage',sync);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('focus',sync);
})();
