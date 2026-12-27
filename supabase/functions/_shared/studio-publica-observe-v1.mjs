// The customer and unattended recovery use the same receipt writer. A failed
// transport has no provider evidence and must never revoke an existing page.
import {reconcilePersistedPremiumCandidate} from './studio-premium-reconcile-candidate-v1.mjs';
import {createStudioPremiumReceiptRpcCandidate} from './studio-premium-receipt-rpc-candidate-v1.mjs';
export async function observePublicaReceipt({orderId,ownerId,sectorProductKey,loadContext,verifyAccount,provider,rpc}){
 if(typeof provider?.fetchPayment!=='function'||typeof provider?.readJson!=='function')return {kind:'retry'};
 let unavailable=false;
 const readOnly={
  fetchPayment:async(path,opts)=>{
   if(opts?.method!=='GET')throw Error('PUBLICA_READ_ONLY');
   try{
    const response=await provider.fetchPayment(path,opts);
    if(!response?.ok)unavailable=true;
    return response;
   }catch(error){unavailable=true;throw error;}
  },
  readJson:async response=>{
   try{return await provider.readJson(response);}
   catch(error){unavailable=true;throw error;}
  }
 };
 const receipt=createStudioPremiumReceiptRpcCandidate({enabled:true,deliveryEnabled:false,orderId,ownerId,rpc});
 try{
  const observed=await reconcilePersistedPremiumCandidate({readEnabled:true,orderId,ownerId,sectorProductKey},{
   loadContext,verifyAccount,provider:readOnly,record:receipt.record,
   hold:async args=>{
    if(unavailable)throw Error('PUBLICA_PROVIDER_UNAVAILABLE');
    return receipt.hold(args);
   }
  });
  return unavailable?{kind:'retry'}:observed;
 }catch(error){
  if(unavailable)return {kind:'retry'};
  throw error;
 }
}
