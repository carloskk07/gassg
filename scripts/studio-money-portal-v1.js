// Lazily attached beside the official financial summary. No independent session or token.
(function(){
 let active=null;
 const scope=()=>{
  if(globalThis.CHAMA_PORTAL_ROLE!=='admin'||typeof adminStudioPremiumActor!=='function')return '';
  const a=adminStudioPremiumActor(),u=adminRuntime.session?.user;
  if(!a||!u||a.id!==u.id||u.is_anonymous!==false||!u.email_confirmed_at||!['finance','superadmin'].includes(a.role))return '';
  return JSON.stringify([a.id,a.role,u.last_sign_in_at||'']);
 };
 function close(){
  if(!active)return;
  const previous=active;active=null;previous.instance?.dispose();previous.root.remove();
 }
 globalThis.tamaoStudioMoneySync=app=>{
  const key=scope(),main=app?.querySelector('.admin-main');
  if(!key||!main){close();return;}
  if(active?.key!==key)close();
  if(active){main.prepend(active.root);active.instance?.sync();return;}
  const root=document.createElement('section'),toggle=document.createElement('button'),body=document.createElement('div');
  root.className='section card';root.setAttribute('aria-label','Comercial TAMÃO Studio');
  toggle.type='button';toggle.className='secondary';toggle.setAttribute('aria-expanded','false');
  toggle.textContent='TAMÃO Studio · Preços e rentabilidade';root.append(toggle,body);
  main.prepend(root);
  const lease={key,root,instance:null};active=lease;
  const current=()=>active===lease&&root.isConnected&&scope()===key;
  toggle.onclick=async()=>{
   if(!current()||toggle.disabled)return;
   if(lease.instance){
    body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));return;
   }
   toggle.disabled=true;
   try{
    const url=new URL('/js/studio-money/index.js',document.baseURI);
    const src=document.querySelector('script[src*="bootstrap.js"]')?.src;
    if(src)url.search=new URL(src,document.baseURI).search;
    const mod=await import(url.href);
    if(!current())return;
    const references=()=>{
     if(!current())return {};
     const s=adminRuntime.studioPremiumSummary;
     const fresh=s&&s.id===adminRuntime.session.user.id&&s.epoch===adminRuntime.refreshSeq&&Date.now()-s.checkedAt<300000;
     return {tariff:typeof adminFinancePixTariff==='function'?adminFinancePixTariff(10000):null,
      policy:adminRuntime.data?.commercialPolicy,studio:fresh?s.data?.direct?.policy:null};
    };
    lease.instance=mod.mount(body,current,references);toggle.setAttribute('aria-expanded','true');
    toggle.textContent='TAMÃO Studio · Preços e rentabilidade';
   }catch{if(current())toggle.textContent='Tentar abrir preços do Studio novamente';}
   finally{if(current())toggle.disabled=false;}
  };
 };
 window.addEventListener('pagehide',close);
})();
