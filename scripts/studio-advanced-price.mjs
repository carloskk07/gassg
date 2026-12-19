// Exact integer-cent planning; a combined estimated fee on the final sale.
// This does not infer tax rates, installment costs or actual provider rounding.
const B=10000n, MAX=999999999999n;
const ceil=(n,d)=>(n+d-1n)/d;
export function parseFixed(raw){
 if(typeof raw!=='string')return null;
 const m=raw.trim().match(/^(\d{1,10})(?:[,.](\d{1,2}))?$/);
 return m?BigInt(m[1])*100n+BigInt((m[2]||'').padEnd(2,'0')):null;
}
export function advancedPrice({cost,overhead,fixedFee,fee,margin,discount}){
 const v=[cost,overhead,fixedFee,fee,margin,discount];
 if(v.some(x=>typeof x!=='bigint'||x<0n||x>MAX)||cost<=0n||fee+margin>=B||discount>=B)return {error:'invalid'};
 const expenses=cost+overhead+fixedFee,remaining=B-fee-margin;
 let sale=ceil(expenses*B,remaining);
 const bound=ceil((expenses+1n)*B,remaining);
 const fits=p=>(p-expenses-ceil(p*fee,B))*B>=p*margin;
 while(sale<=bound&&!fits(sale))sale++;
 if(sale>bound)throw Error('Price bound invariant');
 const list=ceil(sale*B,B-discount),actual=list*(B-discount)/B;
 const variableFee=ceil(actual*fee,B),profit=actual-expenses-variableFee;
 if(actual!==sale||profit*B<actual*margin)throw Error('Price invariant');
 return {list,sale:actual,discountValue:list-actual,cost,overhead,fixedFee,variableFee,profit,marginBps:profit*B/actual};
}
const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
function brl(cents){return money.formatToParts(cents/100n).map(p=>p.type==='fraction'?String(cents%100n).padStart(2,'0'):p.value).join('');}
function pct(bps){return (bps/100n).toString()+','+String(bps%100n).padStart(2,'0')+'%';}
export function mountAdvancedPrice(root){
 const form=root.querySelector('form'),out=root.querySelector('[data-ap-result]'),status=root.querySelector('[data-ap-status]');
 if(!form||!out||!status)throw Error('Missing advanced price form');
 const names=['cost','overhead','fixedFee','fee','margin','discount'];
 const inputs=Object.fromEntries(names.map(k=>[k,form.elements.namedItem(k)]));
 function reset(){out.hidden=true;out.querySelectorAll('[data-ap-value]').forEach(n=>n.textContent='');status.textContent='';for(const input of Object.values(inputs))input.removeAttribute('aria-invalid');}
 form.addEventListener('input',reset);form.addEventListener('reset',reset);
 form.addEventListener('submit',event=>{
  event.preventDefault();reset();
  const values=Object.fromEntries(names.map(k=>[k,parseFixed(inputs[k].value)]));
  const bad=names.find(k=>values[k]===null||(k==='cost'&&values[k]===0n));
  if(bad){inputs[bad].setAttribute('aria-invalid','true');inputs[bad].focus();status.textContent='Revise o campo indicado. Use números positivos ou zero (custo maior que zero), com até duas casas decimais e sem separador de milhar.';return;}
  const result=advancedPrice(values);
  if(result.error){status.textContent='A taxa percentual somada à margem deve ser menor que 100%; o desconto também deve ser menor que 100%.';return;}
  for(const el of out.querySelectorAll('[data-ap-value]')){const key=el.dataset.apValue;el.textContent=key==='marginBps'?pct(result[key]):brl(result[key]);}
  out.hidden=false;status.textContent='Simulação pronta. Confira as despesas consideradas.';
 });
 reset();
}
if(typeof document!=='undefined'){const root=document.getElementById('ts-advanced-price');if(root)mountAdvancedPrice(root);}
