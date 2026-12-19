// Candidate binding for a single explicitly approved commercial offer.
// No approval defaults, PSP requests, browser-provided owner, or fallback prices.
import {DomainError} from './domain.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const keys=['id','product_key','policy_version','terms_version','price_cents','duration_days'];
const valid=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&keys.every(k=>Object.hasOwn(x,k))&&uuid(x.id)&&x.product_key==='studio_extra_projects'&&version(x.policy_version)&&version(x.terms_version)&&Number.isSafeInteger(x.price_cents)&&x.price_cents>=1&&x.price_cents<=1000000000&&Number.isSafeInteger(x.duration_days)&&x.duration_days>=1&&x.duration_days<=366;
/** @param {{approval?:any,intentEnabled?:boolean,loadOffer:(id:string)=>Promise<any>,writeIntent:(args:{p_owner:string,p_key:string,p_offer:string,p_terms:string})=>Promise<any>}} options */
export function createApprovedStudioOfferAdapter({approval=null,intentEnabled=false,loadOffer,writeIntent}){
 if(approval!==null&&!valid(approval))throw Error('STUDIO_APPROVAL_INVALID');
 const binding=approval===null?null:Object.freeze(Object.fromEntries(keys.map(k=>[k,approval[k]])));
 async function loadApprovedOffer(){
  if(binding===null)return null;
  const row=await loadOffer(binding.id);
  if(!valid(row)||keys.some(k=>row[k]!==binding[k]))return null;
  return Object.fromEntries(keys.map(k=>[k,row[k]]));
 }
 async function createIntent(args){
  if(intentEnabled!==true||binding===null)throw Error('STUDIO_INTENT_DISABLED');
  if(!args||!uuid(args.p_owner)||!uuid(args.p_key)||args.p_offer!==binding.id||args.p_terms!==binding.terms_version)throw Error('STUDIO_APPROVAL_MISMATCH');
  const offer=await loadApprovedOffer();
  if(offer===null)throw Error('STUDIO_APPROVAL_MISMATCH');
  const result=await writeIntent({p_owner:args.p_owner,p_key:args.p_key,p_offer:binding.id,p_terms:binding.terms_version});
  if(result?.error?.code==='P0001'&&result.error.message==='PREMIUM_ORDER_EXISTS')throw new DomainError('ORDER_EXISTS','Pedido já existente',409);
  if(result?.error||!uuid(result?.data))throw Error('STUDIO_INTENT_UNAVAILABLE');
  return result.data;
 }
 return Object.freeze({loadApprovedOffer,createIntent});
}
