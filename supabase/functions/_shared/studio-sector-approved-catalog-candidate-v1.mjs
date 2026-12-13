// One canonical consent source. The checked-in approved manifest is empty until
// reviewed text and the database approval explicitly agree. No suggested price.
import {createStudioSectorTermsResolver} from '../../../scripts/studio-sector-terms-resolver-candidate-v1.mjs';
import {reviewedTerms} from './studio-reviewed-terms-v1.mjs';
export const STUDIO_SECTOR_APPROVED_TERMS=reviewedTerms;
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const fault=code=>Object.assign(Error(code),{code});
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
/** @param {{adapter?:any,approvals?:any[],loadApproval?: (id:string)=>Promise<any>}} options */
export function createStudioSectorApprovedCatalog({adapter,approvals=STUDIO_SECTOR_APPROVED_TERMS,loadApproval}={}){
 const resolve=createStudioSectorTermsResolver({approvals});
 async function loadApprovedPresentation(key){
  const offer=await adapter.loadApprovedOffer(key);
  if(!offer)return null;
  const terms=await resolve(offer.termsVersion,offer);
  if(!terms||typeof loadApproval!=='function')return null;
  const row=await loadApproval(offer.id);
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
