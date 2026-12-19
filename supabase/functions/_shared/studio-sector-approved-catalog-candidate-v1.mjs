// Reproduce reviewed conditions from the approved private record. Both the
// precise offer and its content digest must match this server release.
import {createStudioSectorTermsResolver} from '../../../scripts/studio-sector-terms-resolver-candidate-v1.mjs';
import {reviewedTerms} from './studio-reviewed-terms-v1.mjs';
export const STUDIO_SECTOR_APPROVED_TERMS=reviewedTerms;
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const fault=code=>Object.assign(Error(code),{code});
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
/** @param {{adapter?:any,approvals?:any[],loadApproval?: (id:string)=>Promise<any>}} options */
export function createStudioSectorApprovedCatalog({adapter,approvals=STUDIO_SECTOR_APPROVED_TERMS,loadApproval}={}){
 const pins=approvals===reviewedTerms?new Map(reviewedTerms.map(p=>[p.offer.productKey,p])):null;
 const resolve=pins?null:createStudioSectorTermsResolver({approvals});
 async function loadApprovedPresentation(key){
  const offer=await adapter.loadApprovedOffer(key);
  if(!offer)return null;
  if(typeof loadApproval!=='function'||offer.productKey!==key)return null;
  let row,terms;
  if(pins){
   const pin=pins.get(key);
   if(!pin||pin.offer.id!==offer.id)return null;
   const record=await loadApproval(offer.id);
   if(!record||typeof record.terms_body!=='string'||!record.terms_body.trim()||
      record.terms_body.length>40000||record.approval_sha256!==pin.sha256)return null;
   const {terms_body,...proof}=record;
   row=proof;
   const verify=createStudioSectorTermsResolver({approvals:[{...pin,text:terms_body}]});
   terms=await verify(offer.termsVersion,offer);
  }else if(resolve){
   terms=await resolve(offer.termsVersion,offer);
   if(terms)row=await loadApproval(offer.id);
  }
  if(!terms)return null;
  if(!exact(row,['offer_id','product_key','policy_version','terms_version','price_cents','duration_days','approval_sha256','approved_at','revoked_at'])||row.offer_id!==offer.id||row.product_key!==offer.productKey||row.policy_version!==offer.policyVersion||row.terms_version!==offer.termsVersion||row.price_cents!==offer.grossCents||row.duration_days!==offer.durationDays||row.revoked_at!==null||typeof row.approved_at!=='string'||!Number.isFinite(Date.parse(row.approved_at))||Date.parse(row.approved_at)>Date.now()||!hex(row.approval_sha256)||!globalThis.crypto?.subtle)return null;
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(terms.text))),b=>b.toString(16).padStart(2,'0')).join('');
  if(sha256!==row.approval_sha256)return null;
  return Object.freeze({offer,terms:Object.freeze({version:terms.version,text:terms.text,sha256})});
 }
 async function createIntent(owner,body){
  const p=await loadApprovedPresentation(body?.productKey);
  if(!p||p.terms.sha256!==body.approvalSha256||p.offer.id!==body.offerId||p.offer.policyVersion!==body.policyVersion||p.offer.termsVersion!==body.termsVersion||p.offer.grossCents!==body.grossCents||p.offer.durationDays!==body.durationDays)throw fault('SECTOR_OFFER_CHANGED');
  return adapter.createIntent(owner,body);
 }
 return Object.freeze({loadApprovedPresentation,createIntent});
}
