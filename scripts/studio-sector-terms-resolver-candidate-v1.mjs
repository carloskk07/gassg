// Closed-by-default, release-supplied approvals only. No offer, DB write or payment.
import {studioSectorDeliverySpec,STUDIO_OFFLINE_PACKAGES} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const keys=['id','productKey','policyVersion','termsVersion','grossCents','durationDays','currency'];
const exact=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
function valid(o){const s=studioSectorDeliverySpec(o?.productKey);return !!s&&s.kind!=='campaign'&&exact(o,keys)&&uuid(o.id)&&version(o.policyVersion)&&version(o.termsVersion)&&Number.isSafeInteger(o.grossCents)&&o.grossCents>0&&o.grossCents<=1e9&&Number.isSafeInteger(o.durationDays)&&o.durationDays>=1&&o.durationDays<=366&&o.currency==='BRL';}
export function createStudioSectorTermsResolver({approvals=[]}={}){
 if(!Array.isArray(approvals)||approvals.length>100+STUDIO_OFFLINE_PACKAGES.length)throw Error('SECTOR_TERMS_INVALID');
 const index=new Map(),ids=new Set();
 for(const a of approvals){
  if(!exact(a,['offer','text','sha256'])||!valid(a.offer)||typeof a.text!=='string'||!a.text.trim()||a.text.length>40000||typeof a.sha256!=='string'||!/^[a-f0-9]{64}$/.test(a.sha256)||index.has(a.offer.productKey)||ids.has(a.offer.id))throw Error('SECTOR_TERMS_INVALID');
  ids.add(a.offer.id);index.set(a.offer.productKey,Object.freeze({offer:Object.freeze({...a.offer}),text:a.text,sha256:a.sha256}));
 }
 return async(version,displayed)=>{
  if(!valid(displayed))return null;
  const a=index.get(displayed.productKey);
  if(!a||version!==a.offer.termsVersion||keys.some(k=>displayed[k]!==a.offer[k])||!globalThis.crypto?.subtle)return null;
  const actual=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(a.text))),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==a.sha256)return null;
  return Object.freeze({version:a.offer.termsVersion,text:a.text});
 };
}
