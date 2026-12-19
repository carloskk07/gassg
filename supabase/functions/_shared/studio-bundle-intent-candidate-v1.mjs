// Candidate adapter. Never mounted by the live commerce handler.
import {inspectStudioBundle} from './studio-bundle-quote-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
export async function reserveStudioBundle(owner,request,{enabled=false,rpc,catalog,ready,policy}={}){
 if(enabled!==true)throw Error('BUNDLE_RESERVATION_DISABLED');
 if(!uuid(owner)||!exact(request,['requestId','productKeys'])||!uuid(request.requestId)||typeof rpc!=='function')throw Error('BUNDLE_INVALID_REQUEST');
 const quote=await inspectStudioBundle({productKeys:request.productKeys},{catalog,ready,policy});
 if(!quote.passes)throw Error('BUNDLE_MARGIN_REJECTED');
 const response=await rpc('studio_bundle_reserve_candidate_v1',{p_owner:owner,p_request:request.requestId,p_snapshot:quote});
 if(response?.error?.message==='BUNDLE_REPLAY_CONFLICT')throw Error('BUNDLE_REPLAY_CONFLICT');
 if(response?.error||!uuid(response?.data))throw Error('BUNDLE_RESERVATION_UNAVAILABLE');
 return Object.freeze({reservationId:response.data,quote,chargeAllowed:false,activationAuthorized:false});
}
