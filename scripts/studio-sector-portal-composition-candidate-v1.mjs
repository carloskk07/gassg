// Internal customer-only composition. No mutation, terms approval, or Pix issuance.
import {mountStudioProWorkbench} from './studio-pro-workbench-candidate-v1.mjs';
import {mountStudioSectorHistory} from './studio-sector-history-recovery-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const inactive=Object.freeze({mounted:false,refresh(){},dispose(){},hasUnsaved:()=>false});
const scope=a=>a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey?JSON.stringify([a.id,a.sessionKey]):'';
export function isStudioSectorPreviewRead(body){
 if(body?.action==='catalog'){const s=studioSectorDeliverySpec(body.productKey);return exact(body,['action','productKey'])&&!!s&&s.kind!=='campaign';}
 if(body?.action==='history')return exact(body,['action','cursor'])&&(body.cursor===null||(exact(body.cursor,['createdAt','id'])&&uuid(body.cursor.id)&&typeof body.cursor.createdAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(body.cursor.createdAt)&&Number.isFinite(Date.parse(body.cursor.createdAt))));
 return ['recover','download'].includes(body?.action)&&exact(body,['action','orderId'])&&uuid(body.orderId);
}
export function mountStudioSectorPortal(root,{enabled=false,available,currentAccount,liveInvoke,confirmDiscard}={}){
 if(enabled!==true||!root?.isConnected||available?.()!==true||typeof liveInvoke!=='function')return inactive;
 const initial=scope(currentAccount?.());if(!initial)return inactive;
 const shell=document.createElement('section'),edit=document.createElement('div'),historyHost=document.createElement('section'),title=document.createElement('h2'),note=document.createElement('p');
 shell.className='studio-sector-portal';historyHost.className='card studio-sector-history-panel';title.textContent='Minhas compras';note.textContent='Consulte pedidos anteriores e recupere arquivos originais, quando disponíveis. Novas compras não estão habilitadas nesta validação.';historyHost.append(title,note);shell.append(edit,historyHost);root.append(shell);
 let closed=false,workbench=null,history=null;
 const current=()=>!closed&&root.isConnected&&shell.isConnected&&available?.()===true&&scope(currentAccount?.())===initial;
 const account=()=>current()?currentAccount():null;
 const guarded=async(name,body,options)=>{
  const guard=()=>current()&&options?.sessionGuard?.()===true;
  if(name!=='studio-sector-commerce'||!isStudioSectorPreviewRead(body)||!guard())throw Error('STUDIO_PREVIEW_READ_ONLY');
  const result=await liveInvoke(name,structuredClone(body),{sessionGuard:guard});
  if(!guard())throw Error('ACCOUNT_CHANGED');return result;
 };
 function dispose(){if(closed)return;closed=true;history?.dispose();workbench?.dispose();shell.remove();}
 try{
  workbench=mountStudioProWorkbench(edit,{enabled:true,available:current,currentAccount:account,confirmDiscard,commerce:{enabled:true,issuanceEnabled:false,liveInvoke:guarded,resolveTerms:async()=>null,requestId:()=>{throw Error('STUDIO_PREVIEW_READ_ONLY');},confirmAction:()=>false}});
  history=mountStudioSectorHistory(historyHost,{enabled:true,available:current,currentAccount:account,liveInvoke:guarded});
  if(!current()||!workbench.mounted||!history.mounted)throw Error('STUDIO_SECTOR_PORTAL_UNAVAILABLE');
 }catch(e){dispose();throw e;}
 return Object.freeze({mounted:true,refresh(){if(!current()){dispose();return;}workbench.refresh();history.refresh();},hasUnsaved:()=>current()&&(workbench.hasUnsaved()||history.hasUnsaved()),dispose});
}
