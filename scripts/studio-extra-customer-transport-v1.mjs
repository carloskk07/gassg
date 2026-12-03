// Candidate adapter for the existing customer liveInvoke transport.
// Deliberately not wired into the production build. No second Auth client,
// credential storage, purchase, publication or grant endpoint.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const actions=new Set(['list','read','create','save','delete']);
const fail=code=>Object.assign(Error(code),{code});
export function createStudioExtraCustomerTransport({currentAccount,liveInvoke,available,enabled=false}){
 let closed=false;
 function account(){
  if(closed||enabled!==true||available()!==true)return null;
  const a=currentAccount();
  return a?.verified===true&&typeof a.id==='string'&&UUID.test(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0
   ?{id:a.id.toLowerCase(),verified:true,sessionKey:a.sessionKey}:null;
 }
 async function invoke(body,owner,options){
  const initial=account();
  if(!initial||initial.id!==owner||typeof options?.sessionGuard!=='function')throw fail('ACCOUNT_CHANGED');
  if(!body||!actions.has(body.action)||Object.hasOwn(body,'ownerId')||Object.hasOwn(body,'owner_id'))throw fail('INVALID_REQUEST');
  const current=()=>{
   const next=account();
   return !!next&&next.id===initial.id&&next.sessionKey===initial.sessionKey&&options.sessionGuard()===true;
  };
  if(!current())throw fail('ACCOUNT_CHANGED');
  try{
   const result=await liveInvoke('studio-extra',body,{sessionGuard:current});
   if(!current())throw fail('ACCOUNT_CHANGED');
   return result;
  }catch(e){if(!current())throw fail('ACCOUNT_CHANGED');throw e;}
 }
 return Object.freeze({currentAccount:account,invoke,dispose(){closed=true;}});
}
