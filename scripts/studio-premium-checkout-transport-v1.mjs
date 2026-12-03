// Candidate checkout transport. Recovery is independent of issuance.
// No token storage, order discovery, offer creation, or direct PSP call.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const fault=code=>Object.assign(Error(code),{code});
export function createStudioCheckoutTransport({enabled=false,issuanceEnabled=false,available,currentAccount,liveInvoke,orderId}={}){
 let closed=false;
 function account(){
  if(closed||enabled!==true||!uuid(orderId)||available?.()!==true)return null;
  const a=currentAccount?.();
  return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id,verified:true,sessionKey:a.sessionKey}:null;
 }
 async function invoke(body,owner,options){
  const initial=account();
  if(!initial||initial.id!==owner||typeof options?.sessionGuard!=='function')throw fault('ACCOUNT_CHANGED');
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'action')||!Object.hasOwn(body,'orderId')||body.orderId!==orderId||!['recover','request'].includes(body.action))throw fault('INVALID_REQUEST');
  if(body.action==='request'&&issuanceEnabled!==true)throw fault('ISSUANCE_DISABLED');
  const current=()=>{const a=account();return !!a&&a.id===initial.id&&a.sessionKey===initial.sessionKey&&options.sessionGuard()===true;};
  if(!current())throw fault('ACCOUNT_CHANGED');
  try{
   const result=await liveInvoke('studio-premium-checkout',{action:body.action,orderId},{sessionGuard:current});
   if(!current())throw fault('ACCOUNT_CHANGED');
   return result;
  }catch(e){if(!current())throw fault('ACCOUNT_CHANGED');throw e;}
 }
 return Object.freeze({currentAccount:account,invoke,dispose(){closed=true;}});
}
