import {createHash} from 'node:crypto';
import {studioReleaseDigest} from '../supabase/functions/_shared/studio-reviewed-terms-v1.mjs';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {STUDIO_SUSPENDED_SLUGS} from './studio-collection/catalog.mjs';
const withdrawnKeys=new Set(STUDIO_SUSPENDED_SLUGS.map(s=>'studio_micro_'+s.replaceAll('-','_')));
export const studioProductOnQualityHold=key=>withdrawnKeys.has(key);
// Validate the complete pinned record before filtering public discovery. Keep the administrative and recovery inventory unchanged.
export function publicStudioStoreIndex(approvals){return Object.freeze(studioStoreIndex(approvals).filter(row=>!studioProductOnQualityHold(row.key)));}
import {STUDIO_SECTOR_APPROVED_TERMS} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';
import {createStudioSectorTermsResolver} from './studio-sector-terms-resolver-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';

// A production build reads the same independently reviewed terms that the
// server checks. Never use proposed prices, a browser flag or arbitrary JSON.
export function releasedStudioTerms(env){
  const flag=env.TAMAO_STUDIO_PAID_PACKAGES??(STUDIO_SECTOR_APPROVED_TERMS.length?'1':'0');
  if(flag==='0')return null;
  if(flag!=='1'||!STUDIO_SECTOR_APPROVED_TERMS.length)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  return STUDIO_SECTOR_APPROVED_TERMS;
}
export function studioStoreIndex(approvals){
  if(!Array.isArray(approvals)||approvals.length<1)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  const pinned=approvals===STUDIO_SECTOR_APPROVED_TERMS;
  if(pinned){
    const rows=approvals.map(({offer:o,sha256})=>[o.productKey,o.id,o.grossCents,sha256]);
    if(rows.length!==218||new Set(rows.map(r=>r[0])).size!==rows.length||
       new Set(rows.map(r=>r[1])).size!==rows.length||
       createHash('sha256').update(JSON.stringify(rows)).digest('hex')!==studioReleaseDigest)
      throw Error('STUDIO_RELEASE_CONFLICT');
  }else createStudioSectorTermsResolver({approvals});
  return Object.freeze(approvals.map(({offer:o,text,sha256})=>{
    const spec=studioSectorDeliverySpec(o.productKey);
    if((!pinned&&createHash('sha256').update(text,'utf8').digest('hex')!==sha256)||o.durationDays!==30||o.currency!=='BRL'||
       o.grossCents!==MONEY_PRODUCTS.find(p=>p.key===spec.productKey&&p.delivery==='server')?.cents)throw Error('STUDIO_RELEASE_CONFLICT');
    return Object.freeze({key:o.productKey,id:o.id,digest:sha256,cents:o.grossCents,days:o.durationDays});
  }));
}
