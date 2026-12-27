// Installed only in the explicitly enabled Admin production build.
// Preserve the mounted queue across normal Admin refreshes, but destroy it
// immediately on section, identity or authorization change.
(function(){
 let active=null,epoch=0,modulePromise=null;
 function identity(){
  const u=typeof adminRuntime!=='undefined'?adminRuntime.session?.user:null;
  const a=typeof adminRuntime!=='undefined'?adminRuntime.data?.currentAdmin:null;
  if(globalThis.CHAMA_PORTAL_ROLE!=='admin'||typeof adminReady!=='function'||!adminReady()||
    adminRuntime.section!=='discovery'||a?.admin_role!=='superadmin'||u?.is_anonymous!==false||!u.email_confirmed_at)return null;
  return {id:u.id,role:'superadmin',verified:true};
 }
 function close(){epoch++;active?.handle?.dispose();active?.root.remove();active=null;}
 function sync(app){
  const who=identity(),main=app?.querySelector('.admin-main');
  if(!who||!main){close();return;}
  if(active?.actor!==who.id)close();
  if(active){if(active.root.parentNode!==main)main.prepend(active.root);active.handle?.sync();return;}
  const root=document.createElement('section');root.className='section card';root.setAttribute('aria-label','Moderação TAMÃO Publica');
  root.style.overflowWrap='anywhere';main.prepend(root);
  const title=document.createElement('h2');title.textContent='TAMÃO Publica';
  const open=document.createElement('button');open.type='button';open.className='secondary';open.textContent='Revisar páginas hospedadas';
  root.append(title,open);
  const lease=epoch;active={root,actor:who.id,handle:null};
  open.addEventListener('click',async()=>{
   if(open.disabled||epoch!==lease||identity()?.id!==who.id)return;
   open.disabled=true;open.textContent='Abrindo moderação…';
   try{
    const url=new URL('./studio-publica-admin-v1.js',document.baseURI);
    // document.baseURI is the Admin page, not the JS directory.
    url.pathname='/js/studio-publica-admin-v1.js';
    const bootstrap=document.querySelector('script[src*="/bootstrap.js"],script[src*="js/bootstrap.js"]');
    if(bootstrap?.src)url.search=new URL(bootstrap.src,document.baseURI).search;
    if(!document.querySelector('link[data-publica-admin]')){
     const css=document.createElement('link');
     css.rel='stylesheet';css.dataset.publicaAdmin='';css.href='/js/studio-publica-admin-v1.css'+url.search;
     document.head.append(css);
    }
    modulePromise??=import(url.href).catch(e=>{modulePromise=null;throw e;});
    const module=await modulePromise;
    if(epoch!==lease||identity()?.id!==who.id||!root.isConnected)return;
    active.handle=module.mountPublicaAdmin(root,{
     currentAdmin:identity,requestId:()=>crypto.randomUUID(),confirmDecision:message=>confirm(message),
     invoke:async(body,{sessionGuard})=>{
      const guard=()=>epoch===lease&&root.isConnected&&identity()?.id===who.id&&sessionGuard();
      if(!guard())throw Error('ACCOUNT_CHANGED');
      const token=await adminAccessToken();
      if(!guard())throw Error('ACCOUNT_CHANGED');
      const response=await globalThis.chamaFetch(CHAMA_BACKEND.url+'/functions/v1/studio-publica',{
       method:'POST',headers:{'Content-Type':'application/json',apikey:CHAMA_BACKEND.publishableKey,Authorization:'Bearer '+token},
       body:JSON.stringify(body),cache:'no-store',redirect:'error'
      });
      if(!guard())throw Error('ACCOUNT_CHANGED');
      const data=await response.json().catch(()=>null);
      if(!guard())throw Error('ACCOUNT_CHANGED');
      if(!response.ok)throw Object.assign(Error('Studio moderation unavailable'),{status:response.status,code:data?.error});
      return data;
     }
    });
   }catch{if(epoch===lease&&root.isConnected){open.disabled=false;open.textContent='Tentar abrir moderação novamente';}}
  });
 }
 globalThis.tamaoPublicaAdminSync=sync;
 globalThis.tamaoPublicaAdminClose=close;
 window.addEventListener('pagehide',close);
})();
