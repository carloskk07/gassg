// Private candidate composition. Not imported by the deployed Edge entrypoint.
// Gates are server configuration, never HTTP request data.
import {createStudioPremiumCheckoutHandler} from './studio-premium-checkout-api-candidate-v1.mjs';
import {createStudioPremiumAnchorAdapter} from './studio-premium-anchor-adapter-candidate-v1.mjs';
import {createStudioPremiumPixPostCandidate} from './studio-premium-pix-post-candidate-v1.mjs';
import {createStudioPremiumReceiptRpcCandidate} from './studio-premium-receipt-rpc-candidate-v1.mjs';
export function createStudioPremiumScopedCheckoutCandidate({enabled=false,readEnabled=false,checkoutEnabled=false,reconcileEnabled=false,deliveryEnabled=false,authenticate,quota,loadOrder,verifyAccount,rpc,provider,fetchImpl}={}){
 const readable=enabled===true&&readEnabled===true;
 const issue=readable&&checkoutEnabled===true;
 const reconcile=readable&&reconcileEnabled===true;
 const delivery=reconcile&&deliveryEnabled===true;
 const call=async(name,args)=>{
  let r;
  try{r=await rpc(name,args);}catch{throw Error('STUDIO_PREMIUM_RPC_UNCERTAIN');}
  if(r?.error||!r||!Object.hasOwn(r,'data'))throw Error('STUDIO_PREMIUM_RPC_FAILED');
  return r.data;
 };
 return createStudioPremiumCheckoutHandler({
  enabled:readable,readEnabled:readable,checkoutEnabled:issue,reconcileEnabled:reconcile,deliveryEnabled:delivery,authenticate,quota,
  createScopedAdapters:({orderId,ownerId})=>{
   const bound=args=>args?.p_order===orderId&&args?.p_owner===ownerId;
   const scopedCall=(name,args)=>{
    if(!bound(args))throw Error('STUDIO_PREMIUM_SCOPE_MISMATCH');
    return call(name,args);
   };
   const loadContext=args=>scopedCall('studio_premium_context_candidate_v1',args);
   const prepareAnchor=createStudioPremiumAnchorAdapter({
    enabled:issue,
    loadOrder:args=>{if(!bound(args))throw Error('STUDIO_PREMIUM_SCOPE_MISMATCH');return loadOrder(args);},
    verifyAccount,
    anchor:args=>scopedCall('studio_premium_anchor_candidate_v1',args),
    loadContext
   });
   const receipt=createStudioPremiumReceiptRpcCandidate({enabled:reconcile,deliveryEnabled:delivery,orderId,ownerId,rpc});
   const post=createStudioPremiumPixPostCandidate({enabled:issue,fetchImpl});
   return Object.freeze({
    loadContext,prepareAnchor,verifyAccount,provider,post,
    loadStatus:args=>scopedCall('studio_premium_checkout_status_candidate_v1',args),
    claim:args=>{if(!issue)throw Error('STUDIO_PREMIUM_ISSUANCE_DISABLED');return scopedCall('studio_premium_claim_issuance_candidate_v1',args);},
    ...receipt
   });
  }
 });
}
