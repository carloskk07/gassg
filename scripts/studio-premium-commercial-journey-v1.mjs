// Candidate composition: a single authenticated catalog -> order -> recovery
// journey. No official build hook or hosted catalog. Issuance opt-in is candidate only.
// The parent must provide a connected authorized surface and approved terms.
import {mountStudioPremiumCatalog} from './studio-premium-catalog-ui-v1.mjs';
import {createStudioCheckoutTransport} from './studio-premium-checkout-transport-v1.mjs';
import {mountPremiumCheckout} from './studio-premium-checkout-ui-candidate.mjs';
import {mountStudioPremiumHistory} from './studio-premium-history-ui-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fault=code=>Object.assign(Error(code),{code});
export function mountStudioCommercialJourney(root,{enabled=false,historyEnabled=false,issuanceEnabled=false,confirmAction,available,currentAccount,liveInvoke,requestId,resolveTerms,copyText,loadQr}={}){
 const inactive=Object.freeze({mounted:false,refresh(){},hasUnsaved:()=>false,dispose(){}});
 if(enabled!==true||!root?.isConnected||available?.()!==true)return inactive;
 const identity=()=>{const a=currentAccount?.();return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id,verified:true,sessionKey:a.sessionKey}:null;};
 const initial=identity();if(!initial)return inactive;
 let closed=false,catalog=null,history=null,checkout=null,transport=null,activeOrder=null,activeIssuance=false;
 const shell=document.createElement('section');shell.className='studio-commercial-journey';
 const catalogRoot=document.createElement('div'),historyRoot=document.createElement('div'),paymentRoot=document.createElement('div');
 shell.append(catalogRoot,historyRoot,paymentRoot);root.append(shell);
 const current=()=>{const a=identity();return !closed&&root.isConnected&&shell.isConnected&&available?.()===true&&a?.id===initial.id&&a?.sessionKey===initial.sessionKey;};
 const account=()=>current()?{...initial}:null;
 async function invoke(body,owner,options){
  if(!current()||owner!==initial.id||typeof options?.sessionGuard!=='function')throw fault('ACCOUNT_CHANGED');
  const read=exact(body,['action'])&&body.action==='catalog';
  const intent=exact(body,['action','offerId','policyVersion','termsVersion','requestId','termsAccepted'])&&body.action==='intent'&&uuid(body.offerId)&&uuid(body.requestId)&&version(body.policyVersion)&&version(body.termsVersion)&&body.termsAccepted===true;
  const h=body?.cursor;
  const historyRead=historyEnabled===true&&exact(body,['action','cursor'])&&body.action==='history'&&(h===null||(exact(h,['createdAt','id'])&&typeof h.createdAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(h.createdAt)&&Number.isFinite(Date.parse(h.createdAt))&&uuid(h.id)));
  if(!read&&!intent&&!historyRead)throw fault('INVALID_REQUEST');
  const guard=()=>current()&&options.sessionGuard()===true;
  if(!guard())throw fault('ACCOUNT_CHANGED');
  try{const result=await liveInvoke('studio-premium-catalog',{...body},{sessionGuard:guard});if(!guard())throw fault('ACCOUNT_CHANGED');return result;}
  catch(e){if(!guard())throw fault('ACCOUNT_CHANGED');throw e;}
 }
 function dispose(){if(closed)return;closed=true;transport?.dispose();checkout?.dispose();history?.dispose();catalog?.dispose();activeOrder=null;shell.remove();}
 function onOrder(orderId,options,fromCatalog=false){
  const guard=()=>current()&&options?.sessionGuard?.()===true;
  if(!guard()||!uuid(orderId))throw fault('ACCOUNT_CHANGED');
  if(activeOrder===orderId&&checkout&&(fromCatalog===true||!activeIssuance)){checkout.refresh();return;}
  // A different order can be selected only by another explicit handoff.
  // Dispose the old checkout before replacing it, including in-flight QR.
  transport?.dispose();checkout?.dispose();activeOrder=null;transport=null;checkout=null;
  // The history row authorizes selection, not ongoing possession. Once
  // selected, keep the exact order bound to this session even if list refreshes.
  // History is recovery-only, even when the candidate issuance gate is open.
  // Only a catalog order handoff with an explicit confirmation callback may issue.
  const mayIssue=fromCatalog===true&&issuanceEnabled===true&&typeof confirmAction==='function';
  transport=createStudioCheckoutTransport({enabled:true,issuanceEnabled:mayIssue,available:current,currentAccount:account,liveInvoke,orderId});
  try{
   checkout=mountPremiumCheckout(paymentRoot,{enabled:true,issuanceEnabled:mayIssue,confirmAction,currentAccount:transport.currentAccount,invoke:transport.invoke,orderId,copyText,loadQr});
   if(!guard())throw fault('ACCOUNT_CHANGED');
   activeOrder=orderId;activeIssuance=mayIssue;
  }catch(e){transport.dispose();checkout?.dispose();transport=null;checkout=null;throw e;}
 }
 try{catalog=mountStudioPremiumCatalog(catalogRoot,{enabled:true,currentAccount:account,invoke,requestId,resolveTerms,onOrder:(id,options)=>onOrder(id,options,true)});
 if(historyEnabled===true)history=mountStudioPremiumHistory(historyRoot,{enabled:true,currentAccount:account,invoke,onOrder});}
 catch(e){dispose();throw e;}
 return Object.freeze({mounted:true,refresh(){if(!current()){dispose();return;}catalog.refresh();history?.refresh();checkout?.refresh();},hasUnsaved:()=>current()&&catalog.hasUnsaved()===true,dispose});
}
