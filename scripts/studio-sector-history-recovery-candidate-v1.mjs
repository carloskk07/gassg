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
export function mountStudioSectorHistory(root,{enabled=false,available,currentAccount,liveInvoke,copyText,loadQr,save}={}){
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
  try{
   checkout=mountPremiumCheckout(pay,{enabled:true,issuanceEnabled:false,currentAccount:()=>active()?account():null,invoke,orderId:id,sectorCommerce:true,expectedGrossCents:next.grossCents,copyText,loadQr,onConfirmed:()=>{
    if(!active()||delivery)return;
    // Never regenerate paid content from arbitrary replacement data here.
    // Recovery of the stored original is the only available download action.
    delivery=mountStudioSectorDelivery(files,{enabled:true,currentAccount:()=>active()?account():null,invoke:(body,opts)=>invoke(body,initial.id,opts),orderId:id,productKey:next.productKey,save});
   }});
   if(!active())throw fail('ACCOUNT_CHANGED');
  }catch(e){clear();throw e;}
 }
 try{history=mountStudioPremiumHistory(list,{enabled:true,currentAccount:account,invoke,onOrder,sectorCommerce:true});}catch(e){dispose();throw e;}
 return Object.freeze({mounted:true,refresh(){if(!current()){dispose();return;}history.refresh();checkout?.refresh();delivery?.refresh();},hasUnsaved:()=>current()&&selected!==null,dispose});
}
