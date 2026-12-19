// Candidate integration with installed canonical SQL. Read-only catalog may be
// mounted separately; intent remains inaccessible from the official Edge.
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fault=code=>Object.assign(Error(code),{code});
const columns=['id','product_key','policy_version','terms_version','price_cents','duration_days'];
function parse(row,key){
 if(!exact(row,columns)||!uuid(row.id)||row.product_key!==key||!version(row.policy_version)||!version(row.terms_version)||!Number.isSafeInteger(row.price_cents)||row.price_cents<1||row.price_cents>1_000_000_000||!Number.isSafeInteger(row.duration_days)||row.duration_days<1||row.duration_days>366)throw fault('SECTOR_OFFER_INVALID');
 return Object.freeze({id:row.id,productKey:key,policyVersion:row.policy_version,termsVersion:row.terms_version,grossCents:row.price_cents,durationDays:row.duration_days,currency:'BRL'});
}
/** @param {{readEnabled?:boolean,intentEnabled?:boolean,rpc?:(name:string,args:Record<string,unknown>)=>Promise<any>}} options */
export function createStudioSectorCommercialAdapter({readEnabled=false,intentEnabled=false,rpc}={}){
 async function loadApprovedOffer(key){
  const spec=studioSectorDeliverySpec(key);
  if(!spec)throw fault('SECTOR_PRODUCT_UNKNOWN');
  if(readEnabled!==true)return null;
  const response=await rpc('studio_sector_approved_offer_candidate_v1',{p_product:key});
  if(!response||response.error||!Array.isArray(response.data)||response.data.length>1)throw fault('SECTOR_OFFER_UNAVAILABLE');
  if(response.data.length===0)return null;
  return parse(response.data[0],key);
 }
 async function createIntent(owner,body){
  if(readEnabled!==true||intentEnabled!==true)throw fault('SECTOR_INTENT_DISABLED');
  if(!uuid(owner)||!exact(body,['productKey','offerId','policyVersion','termsVersion','requestId','termsAccepted','grossCents','durationDays','approvalSha256'])||!studioSectorDeliverySpec(body.productKey)||studioSectorDeliverySpec(body.productKey).kind==='campaign'||!Number.isSafeInteger(body.grossCents)||body.grossCents<1||body.grossCents>1e9||!Number.isSafeInteger(body.durationDays)||body.durationDays<1||body.durationDays>366||typeof body.approvalSha256!=='string'||!/^[a-f0-9]{64}$/.test(body.approvalSha256)||!uuid(body.offerId)||!uuid(body.requestId)||!version(body.policyVersion)||!version(body.termsVersion)||body.termsAccepted!==true)throw fault('SECTOR_INVALID_INTENT');
  const offer=await loadApprovedOffer(body.productKey);
  if(!offer||offer.id!==body.offerId||offer.policyVersion!==body.policyVersion||offer.termsVersion!==body.termsVersion||offer.grossCents!==body.grossCents||offer.durationDays!==body.durationDays)throw fault('SECTOR_OFFER_CHANGED');
  const response=await rpc('studio_sector_intent_with_terms_candidate_v1',{p_owner:owner,p_key:body.requestId,p_offer:offer.id,p_product:offer.productKey,p_policy:offer.policyVersion,p_terms:offer.termsVersion,p_gross:body.grossCents,p_days:body.durationDays,p_sha:body.approvalSha256});
  if(response?.error?.code==='P0001'&&response.error.message==='SECTOR_OFFER_UNAVAILABLE')throw fault('SECTOR_OFFER_CHANGED');
  if(response?.error?.code==='P0001'&&['SECTOR_ORDER_EXISTS','SECTOR_REPLAY_CONFLICT'].includes(response.error.message))throw fault(response.error.message);
  if(!response||response.error||!uuid(response.data))throw fault('SECTOR_INTENT_UNAVAILABLE');
  return Object.freeze({orderId:response.data});
 }
 return Object.freeze({loadApprovedOffer,createIntent});
}
