// Private review only. Reuses the existing pilot economics; never creates an offer.
import {assessStudioPilotEconomics} from './studio-premium-pilot-economics-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const specs=STUDIO_SECTOR_DELIVERY_SPECS.filter(s=>s.kind!=='campaign');
const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
const bps=x=>Number.isInteger(x)&&x>=0&&x<=10000;
const exact=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const ref=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
const ceil=(n,b)=>Number((BigInt(n)*BigInt(b)+9999n)/10000n);
export const STUDIO_SECTOR_PRICE_PROPOSALS=Object.freeze(specs.map(s=>Object.freeze({productKey:s.productKey,kind:s.kind,sector:s.sector,grossCents:s.kind==='planner'?290:590,durationDays:30,currency:'BRL',approved:false})));
export function reviewStudioSectorPrices({assumptions=null,productCosts=[]}={}){
 if(!Array.isArray(productCosts)||productCosts.length>100)throw Error('STUDIO_COST_INPUT');
 const cost=new Map();
 for(const c of productCosts){
  if(!exact(c,['productKey','variableCostCents','evidenceReference'])||!specs.some(s=>s.productKey===c.productKey)||cost.has(c.productKey)||!cents(c.variableCostCents)||!ref(c.evidenceReference))throw Error('STUDIO_COST_INPUT');
  cost.set(c.productKey,Object.freeze({...c}));
 }
 if(assumptions!==null&&(!exact(assumptions,['providerFeeBps','providerFixedCents','taxReserveBps','refundReserveBps','inviterBps','minContributionCents','reference'])||![assumptions.providerFeeBps,assumptions.taxReserveBps,assumptions.refundReserveBps,assumptions.inviterBps].every(bps)||assumptions.inviterBps>500||!cents(assumptions.providerFixedCents)||!cents(assumptions.minContributionCents)||assumptions.minContributionCents===0||!ref(assumptions.reference)))throw Error('STUDIO_ASSUMPTIONS_INVALID');
 const rows=STUDIO_SECTOR_PRICE_PROPOSALS.map(p=>{
  const c=cost.get(p.productKey),missing=[...(!assumptions?['assumptions']:[]),...(!c?['product_cost']:[])];
  if(missing.length)return Object.freeze({...p,state:'missing_inputs',missing:Object.freeze(missing),economics:null,activationAuthorized:false});
  const a=assumptions,g=p.grossCents,fee=ceil(g,a.providerFeeBps)+a.providerFixedCents;
  if(fee>g)return Object.freeze({...p,state:'insufficient_gross',economics:null,activationAuthorized:false});
  const e=assessStudioPilotEconomics({grossCents:g,realizedNetCents:g-fee,taxReserveCents:ceil(g,a.taxReserveBps),refundReserveCents:ceil(g,a.refundReserveBps),variableCostCents:c.variableCostCents,inviterBps:a.inviterBps,minContributionCents:a.minContributionCents});
  if(!e.valid)throw Error('STUDIO_ECONOMICS_INVALID');
  return Object.freeze({...p,state:e.economicPass?'estimate_pass':'estimate_fail',economics:e,assumptionsReference:a.reference,costReference:c.evidenceReference,activationAuthorized:false});
 });
 return Object.freeze({mode:'private_price_review',priceApproved:false,activationAuthorized:false,providerSettlementVerified:false,rows:Object.freeze(rows),counts:Object.freeze(Object.fromEntries(['missing_inputs','insufficient_gross','estimate_pass','estimate_fail'].map(k=>[k,rows.filter(r=>r.state===k).length])))});
}
