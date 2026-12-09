// Internal pilot recovery candidate. No public route, cron, issuance or authorization.
// The pilot binding is supplied by trusted release configuration, not a request.
// The claim reader must load the existing durable issuance claim from the DB.
import {reconcileAndDeliverExtraCandidate} from './studio-premium-reconcile-candidate-v1.mjs';
import {createStudioPremiumReceiptRpcCandidate} from './studio-premium-receipt-rpc-candidate-v1.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const state=kind=>Object.freeze({kind});
export function createStudioPilotRecoveryCandidate({enabled=false,deliveryEnabled=false,pilot=null,loadClaim,rpc,verifyAccount,provider}={}){
 const binding=pilot&&uuid(pilot.orderId)&&uuid(pilot.ownerId)?Object.freeze({orderId:pilot.orderId,ownerId:pilot.ownerId}):null;
 let running=false;
 return async()=>{
  if(enabled!==true)return state('disabled');
  if(!binding||typeof loadClaim!=='function'||typeof rpc!=='function'||typeof verifyAccount!=='function')return state('review');
  if(running)return state('busy');
  running=true;
  try{
   const {orderId,ownerId}=binding;
   const claim=await loadClaim(binding);
   if(!claim||claim.orderId!==orderId||claim.ownerId!==ownerId||claim.productKey!=='studio_extra_projects'||typeof claim.claimedAt!=='string'||!Number.isFinite(Date.parse(claim.claimedAt))||Date.parse(claim.claimedAt)>Date.now())return state('review');
   const receipt=createStudioPremiumReceiptRpcCandidate({enabled:true,deliveryEnabled:deliveryEnabled===true,orderId,ownerId,rpc});
   const observed=await reconcileAndDeliverExtraCandidate({readEnabled:true,deliveryEnabled:deliveryEnabled===true,orderId,ownerId},{
    loadContext:async args=>{
     if(args.p_order!==orderId||args.p_owner!==ownerId)throw Error('STUDIO_PILOT_SCOPE_MISMATCH');
     const r=await rpc('studio_premium_context_candidate_v1',args);
     if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('STUDIO_PILOT_CONTEXT_UNAVAILABLE');
     if(r.data?.expected?.productKey!=='studio_extra_projects'||r.data?.grantState==='revoked'||r.data?.receiptState==='revoked')return null;
     return r.data;
    },verifyAccount,provider,...receipt
   });
   return observed;
  }catch{return state('retry_required');}finally{running=false;}
 };
}
