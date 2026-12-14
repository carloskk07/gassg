import {createHash} from 'node:crypto';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {STUDIO_SECTOR_APPROVED_TERMS} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';
import {createStudioSectorTermsResolver} from './studio-sector-terms-resolver-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';

// A production build reads the same independently reviewed terms that the
// server checks. Never use proposed prices, a browser flag or arbitrary JSON.
export function releasedStudioTerms(env){
  const flag=env.TAMAO_STUDIO_PAID_PACKAGES;
  if(flag===undefined||flag==='0')return null;
  if(flag!=='1'||!STUDIO_SECTOR_APPROVED_TERMS.length)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  return STUDIO_SECTOR_APPROVED_TERMS;
}
export function studioStoreIndex(approvals){
  if(!Array.isArray(approvals)||approvals.length<1)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  createStudioSectorTermsResolver({approvals});
  return Object.freeze(approvals.map(({offer:o,text,sha256})=>{
    const spec=studioSectorDeliverySpec(o.productKey);
    if(createHash('sha256').update(text,'utf8').digest('hex')!==sha256||o.durationDays!==30||
       o.grossCents!==MONEY_PRODUCTS.find(p=>p.key===spec.productKey&&p.delivery==='server')?.cents)throw Error('STUDIO_RELEASE_CONFLICT');
    return Object.freeze({key:o.productKey,id:o.id,digest:sha256,cents:o.grossCents,days:o.durationDays});
  }));
}
