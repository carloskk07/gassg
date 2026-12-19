// Candidate only. Never POST or expose provider credentials. The caller must
// be a trusted server, derive owner from Auth and supply canonical account verification.
import {inspectStudioBundle} from './studio-bundle-quote-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const state=kind=>Object.freeze({kind,chargeAllowed:false,activationAuthorized:false});
export async function prepareStudioBundlePixClaim(owner,reservation,{enabled=false,loadReservation,verifyAccount,loadIdentity,rpc,catalog,ready,policy}={}){
 if(enabled!==true)return state('disabled');
 if(!uuid(owner)||!uuid(reservation)||[loadReservation,verifyAccount,loadIdentity,rpc].some(f=>typeof f!=='function'))return state('review');
 const stored=await loadReservation({ownerId:owner,reservationId:reservation});
 if(stored?.id!==reservation||stored.ownerId!==owner||!Array.isArray(stored.snapshot?.lines))return state('review');
 const identity=await loadIdentity(owner);
 if(identity?.id!==owner||identity.confirmed!==true||identity.anonymous!==false)return state('review');
 const account=await verifyAccount();
 if(account?.kind!=='verified'||account.account?.verifiedPlatform!==true||typeof account.account.sellerId!=='string'||!/^\d{4,20}$/.test(account.account.sellerId))return state('review');
 const quote=await inspectStudioBundle({productKeys:stored.snapshot.lines.map(l=>l.key)},{catalog,ready,policy});
 if(!quote.passes)return state('review');
 const response=await rpc('studio_bundle_claim_pix_candidate_v1',{p_reservation:reservation,p_owner:owner,p_seller:account.account.sellerId,p_snapshot:quote});
 if(response?.error)return state('review');
 const r=response?.data;
 if(r?.kind==='recover'||r?.kind==='expired')return state(r.kind);
 if(r?.kind!=='claimed'||r.reference!=='tamao-studio-bundle-'+reservation.replaceAll('-','')||r.grossCents!==quote.total||!Number.isFinite(Date.parse(r.expiresAt)))return state('review');
 return Object.freeze({...state('claimed'),reference:r.reference,grossCents:r.grossCents,expiresAt:new Date(r.expiresAt).toISOString()});
}
