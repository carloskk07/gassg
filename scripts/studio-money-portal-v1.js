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
    const loadSeller=adminStudioPremiumActor()?.role==='superadmin'?async()=>{
     if(!current()||adminStudioPremiumActor()?.role!=='superadmin')throw Error('ADMIN_REQUIRED');
     const d=await adminInvoke({action:'clube-coupon-commercial-status'});
     if(!current()||d?.ok!==true||d.source!=='clube_commercial_release_status_v1_819'||
       d.packageKey!=='all_products_3x5_sponsor'||d.enabled!==true)throw Error('STUDIO_SELLER_UNAVAILABLE');
     // Only the two public fields from the active record can cross into the editor.
     const seller=typeof d.seller?.name==='string'?d.seller.name.trim():'';
     const support=typeof d.seller?.supportEmail==='string'?d.seller.supportEmail.trim():'';
     if(seller.length<5||seller.length>500||support.length>400||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(support)||
        /[\u0000-\u001f\u007f]/.test(seller))throw Error('STUDIO_SELLER_UNAVAILABLE');
     return {seller,support};
    }:null;
    lease.instance=mod.mount(body,current,references,loadSeller);toggle.setAttribute('aria-expanded','true');
    toggle.textContent='TAMÃO Studio · Preços e rentabilidade';
   }catch{if(current())toggle.textContent='Tentar abrir preços do Studio novamente';}
   finally{if(current())toggle.disabled=false;}
  };
 };
 window.addEventListener('pagehide',close);
})();
