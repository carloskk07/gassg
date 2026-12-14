// Candidate private purchase surface. Reuses the existing consent and QR UI.
// Explicit product selection from the real registry; no public price or
// availability fabrication. Server readiness and hosted route remain required.
import {mountStudioPremiumCatalog} from './studio-premium-catalog-ui-v1.mjs';
import {mountStudioSectorDelivery} from './studio-sector-delivery-ui-candidate-v1.mjs';
import {mountPremiumCheckout} from './studio-premium-checkout-ui-candidate.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from './studio-specialized-kits-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const fault=code=>Object.assign(Error(code),{code});
export function mountStudioSectorPurchase(root,{enabled=false,issuanceEnabled=false,loadOnOpen=false,productKey,available,currentAccount,liveInvoke,requestId,resolveTerms,confirmAction,copyText,loadQr,onDeliveryReady,getValidatedInput,save}={}){
 const inactive=Object.freeze({mounted:false,refresh(){},dispose(){},hasUnsaved:()=>false});
 const spec=studioSectorDeliverySpec(productKey),profile=spec?.kind==='extra'?spec:spec&&STUDIO_SPECIALIZED_KITS.find(p=>p.id===spec.sector);
 if(enabled!==true||!root?.isConnected||available?.()!==true||!spec||spec.kind==='campaign'||!profile)return inactive;
 const identity=()=>{const a=currentAccount?.();return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{...a}:null;};
 const initial=identity();if(!initial)return inactive;
 let closed=false,catalog=null,checkout=null,delivery=null,activeOrder=null,gross=null,confirmed=false;
 const shell=document.createElement('section');shell.className='studio-sector-purchase';
 const a=document.createElement('div'),b=document.createElement('div'),d=document.createElement('div');shell.append(a,b,d);root.append(shell);
 const current=()=>{const x=identity();return !closed&&shell.isConnected&&available?.()===true&&x?.id===initial.id&&x?.sessionKey===initial.sessionKey;};
 const account=()=>current()?{id:initial.id,verified:true,sessionKey:initial.sessionKey}:null;
 const invoke=async(body,owner,opts)=>{
  const guard=()=>current()&&owner===initial.id&&opts?.sessionGuard?.()===true;
  if(!guard())throw fault('ACCOUNT_CHANGED');
  if(['catalog','intent'].includes(body.action)&&body.productKey!==productKey)throw fault('INVALID_PRODUCT');
  if(['request','recover','deliver','download'].includes(body.action)&&body.orderId!==activeOrder)throw fault('INVALID_ORDER');
  if(body.action==='request'&&issuanceEnabled!==true)throw fault('ISSUANCE_DISABLED');
  const r=await liveInvoke('studio-sector-commerce',{...body},{sessionGuard:guard});
  if(!guard())throw fault('ACCOUNT_CHANGED');return r;
 };
 const dispose=()=>{if(closed)return;closed=true;checkout?.dispose();delivery?.dispose();catalog?.dispose();activeOrder=null;gross=null;confirmed=false;shell.remove();};
 function onOrder(id,opts){
  if(!current()||opts?.sessionGuard?.()!==true||!uuid(id)||!Number.isSafeInteger(opts.grossCents)||opts.grossCents<1)throw fault('UNAVAILABLE');
  if(activeOrder===id&&checkout){checkout.refresh();return;}
  checkout?.dispose();delivery?.dispose();delivery=null;activeOrder=id;gross=opts.grossCents;confirmed=false;
  checkout=mountPremiumCheckout(b,{enabled:true,issuanceEnabled:issuanceEnabled===true&&typeof confirmAction==='function',currentAccount:account,invoke,orderId:id,sectorCommerce:true,expectedGrossCents:gross,confirmAction,copyText,loadQr,onConfirmed:()=>{
   if(!current()||activeOrder!==id||confirmed)return;confirmed=true;
   delivery=mountStudioSectorDelivery(d,{enabled:true,currentAccount:account,invoke:(body,options)=>invoke(body,initial.id,options),orderId:id,productKey,getValidatedInput,save});
   onDeliveryReady?.({orderId:id,productKey},{sessionGuard:()=>current()&&activeOrder===id});
  }});
 }
 const suite=spec.kind==='suite',title=(spec.kind==='extra'?'Extra — ':suite?'Suíte profissional — ':'Planejador — ')+profile.title;
 try{catalog=mountStudioPremiumCatalog(a,{enabled:true,currentAccount:account,invoke,requestId,resolveTerms,onOrder,sectorCommerce:true,loadOnOpen,productKey,productTitle:title,productDescription:spec.kind==='extra'?spec.description+' Arquivo ZIP com ferramenta HTML para uso local e verificação de integridade.':suite?'Quatro pacotes independentes de divulgação, cliente, controle interno e planejamento, além do guia.':'Planejamento especializado, relatório HTML, planilha CSV e manifesto de integridade.'});}
 catch(e){dispose();throw e;}
 return Object.freeze({mounted:true,refresh(){if(!current()){dispose();return;}catalog.refresh();checkout?.refresh();delivery?.refresh();},hasUnsaved:()=>current()&&(catalog.hasUnsaved()||activeOrder!==null),dispose});
}
