// Candidate resolver. No terms are approved by default, no network or storage.
// Approval must come from a reviewed release, never a customer-provided value.
const keys=['id','productKey','policyVersion','termsVersion','grossCents','durationDays','currency'];
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const version=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v);
const validOffer=o=>exact(o,keys)&&typeof o.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(o.id)&&o.productKey==='studio_extra_projects'&&o.currency==='BRL'&&version(o.policyVersion)&&version(o.termsVersion)&&Number.isSafeInteger(o.grossCents)&&o.grossCents>0&&o.grossCents<=1000000000&&Number.isSafeInteger(o.durationDays)&&o.durationDays>=1&&o.durationDays<=366;
export function createStudioPremiumTermsResolver({approval=null}={}){
 if(approval===null)return async()=>null;
 if(!exact(approval,['offer','text','sha256'])||!validOffer(approval.offer)||typeof approval.text!=='string'||!approval.text.trim()||approval.text.length>40000||typeof approval.sha256!=='string'||!/^[a-f0-9]{64}$/.test(approval.sha256))throw Error('STUDIO_TERMS_APPROVAL_INVALID');
 const offer=Object.freeze({...approval.offer}),text=approval.text,digest=approval.sha256;
 return async(requestedVersion,displayedOffer)=>{
  if(requestedVersion!==offer.termsVersion||!validOffer(displayedOffer)||keys.some(k=>displayedOffer[k]!==offer[k]))return null;
  if(!globalThis.crypto?.subtle)return null;
  const actual=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==digest)return null;
  return Object.freeze({version:offer.termsVersion,text});
 };
}
