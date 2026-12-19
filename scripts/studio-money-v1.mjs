import {assessStudioPilotEconomics} from './studio-premium-pilot-economics-v1.mjs';

const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=1_000_000_000;
const bps=x=>Number.isInteger(x)&&x>=0&&x<=10000;
const fee=(v,b)=>Number((BigInt(v)*BigInt(b)+9999n)/10000n);
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export const kinds=Object.freeze({extra:'Extra',planner:'Planejador',suite:'Suíte'});
export const costKeys=Object.freeze(['providerBps','fixed','taxBps','refundBps','inviterBps','minimum','extra','planner','suite']);
export function toHundredths(value) {
  if(typeof value!=='string'||!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(value.trim()))throw Error('Informe um valor com até duas casas decimais.');
  const [whole,fraction='']=value.trim().split(/[.,]/);
  const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(!cents(n))throw Error('Valor fora do limite.');
  return n;
}
// Read only rates from the host. Never import actor, merchant or receipt details.
export function financeReference(tariff,policy,studio){
  const result={};
  if(tariff?.estimate===true&&tariff.grossCents===10000&&bps(tariff.rateBps)&&tariff.feeCents===tariff.rateBps){
    result.providerBps=tariff.rateBps;result.fixed=0;
  }
  if(policy?.active===true&&Number.isSafeInteger(policy.policy_version)&&policy.policy_version>0&&
      bps(policy.variable_cost_bps)&&bps(policy.minimum_contribution_bps)&&policy.minimum_contribution_bps>0){
    result.policy=policy.policy_version;
    result.variable=policy.variable_cost_bps;result.minimum=policy.minimum_contribution_bps;
    if(bps(policy.direct_referral_bps)&&policy.direct_referral_bps>0&&policy.direct_referral_bps<=500)result.inviterBps=policy.direct_referral_bps;
  }
  if(studio?.configured===true&&studio.termsApproved===true&&bps(studio.inviterBps)&&studio.inviterBps>0&&studio.inviterBps<=500){
    result.inviterBps=studio.inviterBps;result.studioCommission=true;
  }
  return Object.freeze(result);
}
export function costsFromFields(input,percentage=false){
  if(!exact(input,costKeys))throw Error('Preencha todos os custos.');
  const a=Object.fromEntries(costKeys.map(k=>[k,toHundredths(input[k])]));
  if(![a.providerBps,a.taxBps,a.refundBps].every(bps))throw Error('Use percentuais de 0 a 100.');
  if(a.inviterBps<1||a.inviterBps>500)throw Error('Informe uma comissão de 0,01% a 5%.');
  if(!a.minimum)throw Error('A margem mínima deve ser positiva.');
  if(percentage&&![a.minimum,a.extra,a.planner,a.suite].every(bps))throw Error('Use percentuais de 0 a 100.');
  if(percentage)a.percentage=true;
  return Object.freeze(a);
}
function validCosts(a){
  const rated=a?.percentage===true;
  return exact(a,rated?[...costKeys,'percentage']:costKeys)&&(!rated||[a.minimum,a.extra,a.planner,a.suite].every(bps))&&
    [a.fixed,a.extra,a.planner,a.suite,a.minimum].every(cents)&&a.minimum>0&&
    [a.providerBps,a.taxBps,a.refundBps,a.inviterBps].every(bps)&&a.inviterBps>0&&a.inviterBps<=500;
}
function forecast(gross,provider,variable,a){
  if(provider>gross)return Object.freeze({grossCents:gross,providerCents:provider,state:'fee',passes:false});
  const tax=fee(gross,a.taxBps),refund=fee(gross,a.refundBps);
  const e=assessStudioPilotEconomics({grossCents:gross,realizedNetCents:gross-provider,
    taxReserveCents:tax,refundReserveCents:refund,variableCostCents:variable,
    inviterBps:a.inviterBps,minContributionCents:a.minimum});
  if(!e.valid)throw Error('Custo inválido.');
  return Object.freeze({grossCents:gross,providerCents:provider,netCents:gross-provider,
    reserveTaxCents:tax,reserveRefundCents:refund,variableCents:variable,commissionCents:e.directCents,
    poolMicrocents:e.poolMicrocents,contributionMicrocents:e.contributionMicrocents,
    passes:e.economicPass,state:e.economicPass?'pass':'margin'});
}
export function estimate(p,a,overrides={}){
  if(!validCosts(a)||!Object.hasOwn(kinds,p?.kind)||!cents(p.cents)||!p.cents)throw Error('Revise os parâmetros.');
  const cost=Object.hasOwn(overrides,p.key)?overrides[p.key]:a.percentage?fee(p.cents,a[p.kind]):a[p.kind];
  if(!cents(cost))throw Error('Custo por produto inválido.');
  return forecast(p.cents,fee(p.cents,a.providerBps)+a.fixed,cost,a.percentage?{...a,minimum:fee(p.cents,a.minimum)}:a);
}
// Allocate a fixed sum over weights with exact remainders. Ties use stable product order.
function allocate(total,weights){
  const sum=weights.reduce((a,b)=>a+b,0);
  if(!sum)return weights.map(()=>0);
  const rows=weights.map((w,i)=>({i,n:Math.floor(total*w/sum),remainder:total*w%sum}));
  let rest=total-rows.reduce((s,x)=>s+x.n,0);
  for(const row of [...rows].sort((x,y)=>y.remainder-x.remainder||x.i-y.i)){
    if(!rest)break;
    row.n++;rest--;
  }
  return rows.map(r=>r.n);
}
// Internal bundle study. There is no paid cart until a single charge can fulfill every line.
export function quoteBundle(catalog,keys,a,overrides={},tiers=[]){
  if(!Array.isArray(keys)||keys.length<1||keys.length>218||new Set(keys).size!==keys.length||
    !validCosts(a)||!Array.isArray(tiers)||tiers.length>8)throw Error('Seleção inválida.');
  const index=new Map(catalog.map(p=>[p.key,p]));
  const products=[...keys].sort().map(k=>index.get(k));
  if(products.some(p=>!p||!Object.hasOwn(kinds,p.kind)||!Number.isInteger(p.cents)||p.cents<1||p.cents>10000))throw Error('Produto inválido.');
  let discountBps=0,last=1,prior=0;
  for(const t of tiers){
    if(!exact(t,['from','bps'])||!Number.isInteger(t.from)||t.from<=last||t.from>218||!bps(t.bps)||t.bps>=10000||t.bps<prior)throw Error('Faixas de desconto inválidas.');
    last=t.from;prior=t.bps;if(keys.length>=last)discountBps=t.bps;
  }
  const subtotal=products.reduce((sum,p)=>sum+p.cents,0);
  const discount=Math.floor(subtotal*discountBps/10000);
  const shares=allocate(discount,products.map(p=>p.cents));
  const prices=products.map((p,i)=>p.cents-shares[i]);
  if(prices.some(x=>x<1))throw Error('O desconto zera um produto.');
  const total=subtotal-discount,provider=fee(total,a.providerBps)+a.fixed;
  const fees=allocate(provider,prices);
  const lines=products.map((p,i)=>{
    const variable=Object.hasOwn(overrides,p.key)?overrides[p.key]:a.percentage?fee(prices[i],a[p.kind]):a[p.kind];
    if(!cents(variable))throw Error('Custo por produto inválido.');
    const effective=a.percentage?{...a,minimum:fee(prices[i],a.minimum)}:a;
    return Object.freeze({key:p.key,listCents:p.cents,discountCents:shares[i],...forecast(prices[i],fees[i],variable,effective)});
  });
  return Object.freeze({subtotal,discountBps,discount,total,provider,lines:Object.freeze(lines),
    passes:lines.every(x=>x.passes),chargeAllowed:false});
}
export function validatePlan(v,catalog){
  if(!exact(v,['schema','costs','overrides','tiers','selected','reference'])||v.schema!=='studio_prices_v1'||
     !validCosts(v.costs)||typeof v.reference!=='string'||v.reference.length>140||
     !Array.isArray(v.selected)||!v.overrides||typeof v.overrides!=='object'||Array.isArray(v.overrides))throw Error('Plano incompatível.');
  const allowed=new Set(catalog.map(p=>p.key));
  for(const [k,c] of Object.entries(v.overrides))if(!allowed.has(k)||!cents(c))throw Error('Custo individual inválido.');
  quoteBundle(catalog,v.selected.length?v.selected:[catalog[0].key],v.costs,v.overrides,v.tiers);
  return structuredClone(v);
}
export function reportCsv(catalog,a,overrides={}){
  const cell=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"';
  const decimal=(v,divisor=100)=>v==null?'':(v/divisor).toFixed(divisor===100?2:8).replace('.',',');
  const data=catalog.map(p=>{
    const v=a?estimate(p,a,overrides):{};
    const nums=[p.cents,v.providerCents,v.netCents,v.reserveTaxCents,v.reserveRefundCents,v.variableCents,v.commissionCents];
    return [p.key,kinds[p.kind],p.title,p.description].map(cell).concat(nums.map(n=>decimal(n)),decimal(v.poolMicrocents,1e8),decimal(v.contributionMicrocents,1e8),
      cell(({pass:'Atinge o mínimo',margin:'Abaixo do mínimo',fee:'Tarifa superior ao preço'})[v.state]||'Sem custos'),
      cell(p.delivery==='server'?'Pacote com gerador':'Entrega pendente')).join(';');
  });
  return '\uFEFF'+['Produto;Tipo;Nome;Entrega;Preço (R$);Tarifa estimada;Líquido estimado;Reserva tributária;Reserva de estorno;Custo;Comissão estimada;Fundo estimado;Margem estimada;Análise;Integração',...data].join('\r\n')+'\r\n';
}
