// Internal deterministic report candidate, not accounting, tax or commercial authorization.
export function compareStudioSaleScenarios(input){
 const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 if(!exact(input,['unitCostCents','scenarios'])||!int(input.unitCostCents,0,100000000)||!Array.isArray(input.scenarios)||input.scenarios.length<1||input.scenarios.length>30)throw Error('INVALID_SCENARIOS');
 const seen=new Set(),cost=BigInt(input.unitCostCents);
 const scenarios=input.scenarios.map(s=>{
  if(!exact(s,['id','label','listCents','discountBps','feeBps','fixedFeeCents'])||typeof s.id!=='string'||!/^[a-z0-9_-]{1,40}$/.test(s.id)||seen.has(s.id)||typeof s.label!=='string'||s.label.trim().length<1||s.label.length>80||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(s.label)||!int(s.listCents,1,100000000)||!int(s.discountBps,0,10000)||!int(s.feeBps,0,10000)||!int(s.fixedFeeCents,0,100000000))throw Error('INVALID_SCENARIO');
  seen.add(s.id);const list=BigInt(s.listCents),discount=(list*BigInt(s.discountBps)+5000n)/10000n,paid=list-discount,fee=(paid*BigInt(s.feeBps)+9999n)/10000n+BigInt(s.fixedFeeCents),profit=paid-fee-cost;
  // Margin over actual paid price; preserve sign and use truncation toward zero, null at zero revenue.
  const marginBps=paid===0n?null:Number(profit*10000n/paid);
  return Object.freeze({id:s.id,label:s.label.trim(),listCents:s.listCents,discountCents:Number(discount),paidCents:Number(paid),feeCents:Number(fee),unitCostCents:Number(cost),profitCents:Number(profit),marginBps,status:profit>0n?'profit':profit===0n?'break_even':'loss'});
 });
 return Object.freeze({currency:'BRL',scope:'one_unit_per_scenario',rounding:'discount_half_up_fee_up_margin_toward_zero',scenarios:Object.freeze(scenarios)});
}
export function exportStudioSaleScenariosCsv(input){
 const r=compareStudioSaleScenarios(input),dec=n=>{if(n===null)return '';const a=Math.abs(n);return (n<0?'-':'')+Math.floor(a/100)+','+String(a%100).padStart(2,'0');};
 const label=s=>'"'+(/^[\s\uFEFF]*[=+\-@]/u.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
 const header='Cenário;Preço tabela (R$);Desconto (R$);Preço recebido (R$);Taxas (R$);Custo (R$);Resultado (R$);Margem (%)';
 return '\uFEFF'+[header,...r.scenarios.map(s=>[label(s.label),...['listCents','discountCents','paidCents','feeCents','unitCostCents','profitCents','marginBps'].map(k=>dec(s[k]))].join(';'))].join('\r\n')+'\r\n';
}
