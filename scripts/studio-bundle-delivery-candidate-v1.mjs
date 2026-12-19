// Candidate only. Fresh canonical GET before every commit/recovery, exact
// accepted quote, explicit storage consent, all packages saved atomically.
// Do not expose private payloads or enable until reversal handling is installed.
import {prepareStudioBundlePackages} from './studio-bundle-package-preparation-candidate-v1.mjs';
import {decodeStudioSectorRecovery} from './studio-sector-package-decode-v1.mjs';
import {bindStudioBundlePaymentCandidate} from '../supabase/functions/_shared/studio-bundle-payment-binding-candidate-v1.mjs';
const state=kind=>Object.freeze({kind,moneyMoved:false,activationAuthorized:false});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
async function fresh(owner,id,deps){
 let evidence=null;
 const proof=await bindStudioBundlePaymentCandidate(owner,id,{...deps,enabled:true,rpc:async(name,args)=>{
  const r=await deps.rpc(name,args);
  if(name==='studio_bundle_bind_payment_candidate_v1'&&!r?.error&&['bound','replayed'].includes(r?.data))evidence={p_reservation:id,p_owner:owner,p_payment:args.p_payment,p_observed:args.p_observed};
  return r;
 }});
 return ['bound','replayed'].includes(proof.kind)?evidence:null;
}
export async function deliverStudioBundleCandidate({enabled=false,ownerId,reservationId,consent=false,inputs}={},deps={}){
 if(enabled!==true)return state('disabled');
 if(consent!==true)return state('consent_required');
 if(!uuid(ownerId)||!uuid(reservationId)||typeof deps.rpc!=='function'||typeof deps.loadAcceptance!=='function')return state('review');
 try{
  // Authenticate the customer before even preparing private packages.
  if(typeof deps.loadIdentity!=='function')return state('review');
  const identity=await deps.loadIdentity(ownerId);
  if(identity?.id!==ownerId||identity.confirmed!==true||identity.anonymous!==false)return state('blocked');
  const a=await deps.loadAcceptance({ownerId,reservationId});
  if(a?.ownerId!==ownerId||a.reservationId!==reservationId||a.accepted!==true)return state('blocked');
  const p=await prepareStudioBundlePackages({enabled:true,reservationId,quote:a.snapshot,inputs});
  const evidence=await fresh(ownerId,reservationId,deps);
  if(!evidence)return state('blocked');
  const r=await deps.rpc('studio_bundle_delivery_candidate_commit_v1',{...evidence,p_consent:true,p_index:p.index,p_sha:p.indexSha256,p_packages:p.packages});
  if(r?.error||!['delivered','replayed'].includes(r?.data))return state(['disabled','blocked','expired','conflict'].includes(r?.data)?r.data:'review');
  // No bytes leave the server before the entire immutable batch commits.
  const packages=await Promise.all(p.packages.map(x=>decodeStudioSectorRecovery(x.productKey,x.sha256,x.payload)));
  return Object.freeze({...state(r.data),packages:Object.freeze(packages)});
 }catch{return state('review');}
}
export async function recoverStudioBundleProductCandidate({enabled=false,ownerId,reservationId,productKey}={},deps={}){
 if(enabled!==true)return state('disabled');
 if(!uuid(ownerId)||!uuid(reservationId)||typeof productKey!=='string'||typeof deps.rpc!=='function')return state('review');
 try{
  const evidence=await fresh(ownerId,reservationId,deps);
  if(!evidence)return state('blocked');
  const r=await deps.rpc('studio_bundle_delivery_candidate_recover_v1',{...evidence,p_product:productKey});
  if(r?.error||!r?.data)return state('unavailable');
  return Object.freeze({...state('recovered'),package:await decodeStudioSectorRecovery(productKey,r.data.sha256,r.data.payload)});
 }catch{return state('review');}
}

export async function prepareStudioBundleCandidate({enabled=false,ownerId,reservationId,consent=false,inputs}={},deps={}){
 if(enabled!==true)return state('disabled');
 if(consent!==true)return state('consent_required');
 if(!uuid(ownerId)||!uuid(reservationId)||typeof deps.rpc!=='function'||typeof deps.loadAcceptance!=='function'||typeof deps.loadIdentity!=='function')return state('review');
 try{
  const u=await deps.loadIdentity(ownerId);
  if(u?.id!==ownerId||u.confirmed!==true||u.anonymous!==false)return state('blocked');
  const a=await deps.loadAcceptance({ownerId,reservationId});
  if(a?.ownerId!==ownerId||a.reservationId!==reservationId||a.accepted!==true)return state('blocked');
  const p=await prepareStudioBundlePackages({enabled:true,reservationId,quote:a.snapshot,inputs});
  const result=await deps.rpc('studio_bundle_prepare_candidate_v1',{p_reservation:reservationId,p_owner:ownerId,p_consent:true,p_index:p.index,p_sha:p.indexSha256,p_packages:p.packages});
  if(result?.error)return state('review');
  return state(['prepared','replayed'].includes(result.data)?'prepared':['disabled','blocked','conflict'].includes(result.data)?result.data:'review');
 }catch{return state('review');}
}
export async function deliverPreparedStudioBundleCandidate({enabled=false,ownerId,reservationId}={},deps={}){
 if(enabled!==true)return state('disabled');
 if(!uuid(ownerId)||!uuid(reservationId)||typeof deps.rpc!=='function')return state('review');
 try{
  const evidence=await fresh(ownerId,reservationId,deps);
  if(!evidence)return state('blocked');
  const r=await deps.rpc('studio_bundle_deliver_prepared_candidate_v1',evidence),v=r?.data;
  if(r?.error)return state('review');
  if(!['delivered','replayed'].includes(v?.state))return state(['disabled','blocked','expired','unavailable','conflict'].includes(v?.state)?v.state:'review');
  if(!Array.isArray(v.products)||v.products.length<2||v.products.length>20||v.products.some(p=>typeof p.productKey!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256)))return state('review');
  return Object.freeze({...state(v.state),products:Object.freeze(v.products.map(p=>Object.freeze({productKey:p.productKey,sha256:p.sha256})))});
 }catch{return state('review');}
}
