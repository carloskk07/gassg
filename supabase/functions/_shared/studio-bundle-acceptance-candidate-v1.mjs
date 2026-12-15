// Candidate: trusted authenticated server only, never mounted in production.
// The client must explicitly accept the exact displayed quote. No money movement.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const stable=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function acceptStudioBundleCandidate(owner,request,{enabled=false,loadIdentity,rpc}={}){
 if(enabled!==true)throw Error('BUNDLE_ACCEPTANCE_DISABLED');
 if(!uuid(owner)||!exact(request,['reservationId','snapshot','accepted'])||!uuid(request.reservationId)||request.accepted!==true||!request.snapshot||typeof request.snapshot!=='object'||Array.isArray(request.snapshot)||typeof loadIdentity!=='function'||typeof rpc!=='function')throw Error('BUNDLE_ACCEPTANCE_INVALID');
 const {reservationId,snapshot}=structuredClone(request);
 if(new TextEncoder().encode(JSON.stringify(snapshot)).length>65536||snapshot.passes!==true||snapshot.chargeAllowed!==false||snapshot.activationAuthorized!==false)throw Error('BUNDLE_ACCEPTANCE_INVALID');
 const identity=await loadIdentity(owner);
 if(identity?.id!==owner||identity.confirmed!==true||identity.anonymous!==false)throw Error('BUNDLE_ACCEPTANCE_IDENTITY');
 const result=await rpc('studio_bundle_accept_candidate_v1',{p_reservation:reservationId,p_owner:owner,p_snapshot:snapshot,p_accepted:true});
 const a=result?.data;
 if(result?.error||a?.reservationId!==reservationId||a.ownerId!==owner||a.accepted!==true||!Number.isFinite(Date.parse(a.acceptedAt))||stable(a.snapshot)!==stable(snapshot))throw Error('BUNDLE_ACCEPTANCE_UNAVAILABLE');
 return Object.freeze({reservationId,acceptedAt:new Date(a.acceptedAt).toISOString(),accepted:true,chargeAllowed:false,activationAuthorized:false});
}
export function studioBundleAcceptanceLoader(rpc){
 return async({ownerId,reservationId})=>{
  if(!uuid(ownerId)||!uuid(reservationId)||typeof rpc!=='function')return null;
  const r=await rpc('studio_bundle_acceptance_context_candidate_v1',{p_reservation:reservationId,p_owner:ownerId});
  return r?.error?null:r?.data??null;
 };
}
