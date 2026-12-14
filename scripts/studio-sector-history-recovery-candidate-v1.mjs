// Private order-resumption surface. A history row can select an order but
// cannot grant access, issue another Pix, or change its canonical product.
import {mountStudioPremiumHistory} from './studio-premium-history-ui-v1.mjs';
import {mountPremiumCheckout} from './studio-premium-checkout-ui-candidate.mjs';
import {mountStudioSectorDelivery} from './studio-sector-delivery-ui-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const fail=code=>Object.assign(Error(code),{code});
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
export function sectorRecoveryOrder(id,options){
 const productKey=options?.productKey,spec=studioSectorDeliverySpec(productKey),grossCents=options?.grossCents;
 if(!uuid(id)||!spec||spec.kind==='campaign'||!Number.isSafeInteger(grossCents)||grossCents<1||grossCents>1e9)throw fail('INVALID_ORDER');
 return Object.freeze({id,productKey,grossCents});
}
export function isSectorHistoryRequest(body,selected){
 if(body?.action==='history')return exact(body,['action','cursor'])&&(body.cursor===null||(exact(body.cursor,['createdAt','id'])&&typeof body.cursor.createdAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(body.cursor.createdAt)&&Number.isFinite(Date.parse(body.cursor.createdAt))&&uuid(body.cursor.id)));
 return !!selected&&exact(body,['action','orderId'])&&['recover','download'].includes(body.action)&&body.orderId===selected.id;
}
export function mountStudioSectorHistory(root,{enabled=false,available,currentAccount,liveInvoke,copyText,loadQr,save,showTerms=false,orderTools=null}={}){
 const inactive=Object.freeze({mounted:false,refresh(){},dispose(){},hasUnsaved:()=>false});
 if(enabled!==true||!root?.isConnected||available?.()!==true||typeof liveInvoke!=='function')return inactive;
 const identity=()=>{const a=currentAccount?.();return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length?{id:a.id,verified:true,sessionKey:a.sessionKey}:null;};
 const initial=identity();if(!initial)return inactive;
 let closed=false,history=null,checkout=null,delivery=null,selected=null,epoch=0;
 const shell=document.createElement('section'),list=document.createElement('div'),pay=document.createElement('div'),files=document.createElement('div');
 shell.className='studio-sector-history';shell.append(list,pay,files);root.append(shell);
 const current=()=>{const a=identity();return !closed&&root.isConnected&&shell.isConnected&&available?.()===true&&a?.id===initial.id&&a?.sessionKey===initial.sessionKey;};
 const account=()=>current()?{...initial}:null;
 async function invoke(body,owner,options){
  if(owner!==initial.id||!isSectorHistoryRequest(body,selected))throw fail('INVALID_REQUEST');
  const lease=epoch,guard=()=>current()&&options?.sessionGuard?.()===true&&(body.action==='history'||epoch===lease&&selected?.id===body.orderId);
  if(!guard())throw fail('ACCOUNT_CHANGED');
  try{const r=await liveInvoke('studio-sector-commerce',{...body},{sessionGuard:guard});if(!guard())throw fail('ACCOUNT_CHANGED');return r;}catch(e){if(!guard())throw fail('ACCOUNT_CHANGED');throw e;}
 }
 const clear=()=>{epoch++;delivery?.dispose();checkout?.dispose();delivery=null;checkout=null;selected=null;files.replaceChildren();pay.replaceChildren();};
 function dispose(){if(closed)return;closed=true;clear();history?.dispose();shell.remove();}
 function onOrder(id,options){
  if(!current()||options?.sessionGuard?.()!==true)throw fail('ACCOUNT_CHANGED');
  const next=sectorRecoveryOrder(id,options);clear();selected=next;
  const lease=epoch,active=()=>current()&&epoch===lease&&selected===next;
  if(showTerms===true){
   const box=document.createElement('section'),read=document.createElement('button'),info=document.createElement('p'),terms=document.createElement('p');
   read.type='button';read.textContent='Consultar condições aceitas';info.setAttribute('role','status');
   Object.assign(terms.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:'280px',overflow:'auto'});
   box.append(read,info,terms);pay.append(box);
   const setTerms=orderTools?.(box,next,active);
   read.onclick=async()=>{
    if(!active()||read.disabled)return;
    read.disabled=true;setTerms?.(null);terms.textContent='';info.textContent='Consultando pedido…';
    try{
     const r=await liveInvoke('studio-sector-commerce',{action:'order-terms',orderId:id},{sessionGuard:active});
     if(!active())return;
     if(!r||r.source!=='studio_sector_commerce_v1'||r.orderId!==id||r.productKey!==next.productKey||
       r.grossCents!==next.grossCents||!Number.isFinite(Date.parse(r.registeredAt))||typeof r.text!=='string'||!r.text.trim()||r.text.length>40000)throw Error();
     const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r.text))),v=>v.toString(16).padStart(2,'0')).join('');
     if(!active())return;
     if(sha!==r.digest)throw Error();
     info.textContent='Pedido registrado em '+new Date(r.registeredAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' (Brasília). Esse registro independe da confirmação do pagamento.';
     terms.textContent=r.text;setTerms?.(r);
    }catch{if(active())info.textContent='Não foi possível conferir as condições desse pedido.';}
    finally{if(active())read.disabled=false;}
   };
  }
  try{
   checkout=mountPremiumCheckout(pay,{enabled:true,issuanceEnabled:false,currentAccount:()=>active()?account():null,invoke,orderId:id,sectorCommerce:true,expectedGrossCents:next.grossCents,copyText,loadQr,onConfirmed:()=>{
    if(!active()||delivery)return;
    // Only a fixed offline SKU can finish a first delivery from history.
    // Its product is bound by the order. No customer-supplied data or Pix request.
    const spec=studioSectorDeliverySpec(next.productKey);
    const offline=showTerms===true&&spec?.kind==='extra';
    const deliver=async(body,opts)=>{
     if(body?.action!=='deliver')return invoke(body,initial.id,opts);
     const guard=()=>active()&&opts?.sessionGuard?.()===true;
     if(!offline||!guard()||!exact(body,['action','orderId','input','consent'])||body.orderId!==id||
       body.consent!==true||!exact(body.input,['tool'])||body.input.tool!==spec.sector)throw fail('INVALID_REQUEST');
     const result=await liveInvoke('studio-sector-commerce',{action:'deliver',orderId:id,input:{tool:spec.sector},consent:true},{sessionGuard:guard});
     if(!guard())throw fail('ACCOUNT_CHANGED');
     return result;
    };
    delivery=mountStudioSectorDelivery(files,{enabled:true,currentAccount:()=>active()?account():null,invoke:deliver,
     getValidatedInput:offline?()=>({tool:spec.sector}):undefined,orderId:id,productKey:next.productKey,save});
   }});
   if(!active())throw fail('ACCOUNT_CHANGED');
  }catch(e){clear();throw e;}
 }
 try{history=mountStudioPremiumHistory(list,{enabled:true,currentAccount:account,invoke,onOrder,sectorCommerce:true});}catch(e){dispose();throw e;}
 return Object.freeze({mounted:true,refresh(){if(!current()){dispose();return;}history.refresh();checkout?.refresh();delivery?.refresh();},hasUnsaved:()=>current()&&selected!==null,dispose});
}
