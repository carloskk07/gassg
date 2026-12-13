// Build-only catalog. Public tool pages must never import internal price hypotheses.
import {MICRO_PREMIUM_CANDIDATES} from './studio-micro-premium-catalog-candidate-v1.mjs';
import {STUDIO_SECTOR_PRICE_PROPOSALS} from './studio-sector-price-review-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from './studio-specialized-kits-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS,STUDIO_OFFLINE_PACKAGES} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';

const bySector = new Map(STUDIO_SPECIALIZED_KITS.map(p=>[p.id,p]));
const byProduct = new Map(STUDIO_SECTOR_DELIVERY_SPECS.map(p=>[p.productKey,p]));
const offline=new Map(STUDIO_OFFLINE_PACKAGES.map(p=>[p.productKey,p]));
const extras = MICRO_PREMIUM_CANDIDATES.map(p=>{
  if(p.status!=='candidate'||p.key!=='studio_micro_'+p.slug.replaceAll('-','_')||![190,290,390,490].includes(p.proposedCents)) throw Error('INVALID_EXTRA');
  const tool=offline.get(p.key);
  if(tool?.sector===p.slug)return {key:p.key,kind:'extra',title:tool.title,description:tool.description,
    slug:p.slug,cents:p.proposedCents,delivery:'server',durationDays:30};
  return {key:p.key,kind:'extra',title:p.slug.replaceAll('-',' '),description:p.benefit,
    slug:p.slug,cents:p.proposedCents,delivery:'pending',durationDays:null};
});
const packages = STUDIO_SECTOR_PRICE_PROPOSALS.map(p=>{
  const profile=bySector.get(p.sector),spec=byProduct.get(p.productKey);
  if(!profile||spec?.kind!==p.kind||spec.sector!==p.sector||p.currency!=='BRL'||
     !['planner','suite'].includes(p.kind)||p.grossCents!==(p.kind==='planner'?290:590)||p.durationDays!==30)throw Error('INVALID_PACKAGE');
  return {key:p.productKey,kind:p.kind,sector:p.sector,title:profile.title,
    description:p.kind==='planner'?profile.task+' · relatório e planilha CSV':
      'Divulgação, orçamento do cliente, controle interno e planejamento · '+profile.task,
    cents:p.grossCents,delivery:'server',durationDays:p.durationDays};
});
const rows=[...extras,...packages];
if(extras.length!==118||packages.length!==100||new Set(rows.map(p=>p.key)).size!==rows.length)throw Error('STUDIO_MONEY_COVERAGE');
export const MONEY_PRODUCTS=Object.freeze(rows.map(p=>Object.freeze(p)));
