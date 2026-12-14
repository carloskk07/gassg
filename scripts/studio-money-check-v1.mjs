// Preparation only. A local plan and a release index never authorize a sale.
import {estimate,kinds,quoteBundle,toHundredths} from './studio-money-v1.mjs';

export const publicationLabels=Object.freeze({
  absent:'Sem termos nesta versão',published:'Termos na versão · comparar com a revisão',
  different:'Termos ou oferta diferentes',matched:'Oferta e termos coincidem com a revisão'
});
const minCents=(price,costs)=>costs.percentage?Math.ceil(price*costs.minimum/10000):costs.minimum;
export function inspectItems(catalog,costs,overrides,release,reviewed){
  return catalog.map(p=>{
    const v=costs?estimate(p,costs,overrides):null;
    const min=costs?minCents(p.cents,costs):null;
    // Whole additional cents needed, retaining the fractional cost of the pool.
    const gap=v?.contributionMicrocents==null?null:Math.max(0,min-Math.floor(v.contributionMicrocents/1e6));
    const entry=release.get(p.key),row=reviewed.get(p.key);
    const same=entry&&row&&entry.key===p.key&&entry.id===row.offer.id&&row.offer.productKey===p.key&&
      entry.digest===row.sha256&&entry.cents===p.cents&&row.offer.grossCents===p.cents&&
      entry.days===p.durationDays&&row.offer.durationDays===p.durationDays&&row.offer.currency==='BRL';
    const publication=!entry?'absent':!row?'published':same?'matched':'different';
    const issue=p.delivery!=='server'?'Entrega pendente':!v?'Conferir custos':v.state==='fee'?'Tarifa acima do preço':
      !v.passes?'Abaixo da margem':'Margem atingida';
    return {p,v,min,gap,publication,issue,eligible:p.delivery==='server'&&v?.passes===true};
  });
}

// Fixed fee apportionment and individually rounded deductions can break
// monotonicity. Compare concrete baskets instead of interpolating a price.
export async function bestWholeDiscount(catalog,keys,costs,overrides={},current=()=>true){
  if(!Array.isArray(keys)||keys.length<2||!costs)throw Error('STUDIO_BASKET_INCOMPLETE');
  for(let percent=99;percent>=0;percent--){
    if(!current())return null;
    const quote=quoteBundle(catalog,keys,costs,overrides,[{from:2,bps:percent*100}]);
    if(quote.passes)return {percent,quote};
    if(percent%8===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return null;
}

export function invalidCostFields(fields,rate){
  return Object.keys(fields).filter(k=>{
    try{
      const n=toHundredths(fields[k]);
      if(k==='inviterBps')return n<1||n>500;
      if(k==='minimum'&&!n)return true;
      return n>10000&&(k.endsWith('Bps')||rate&&k!=='fixed');
    }catch{return true;}
  });
}

export function itemCheckCsv(rows,selection){
  const cell=s=>'"'+String(s??'').replace(/^[\s]*[=+@-]/,v=>"'"+v).replaceAll('"','""')+'"';
  const money=c=>c==null?'':(c/100).toFixed(2).replace('.',',');
  const lines=rows.map(({p,min,gap,issue,publication})=>[p.key,kinds[p.kind],p.title,selection.has(p.key)?'Sim':'Não',
    money(p.cents),issue,money(min),money(gap),publicationLabels[publication]].map(cell).join(';'));
  return '\uFEFF'+['Produto;Categoria;Nome;Selecionado;Preço (R$);Análise individual;Margem mínima (R$);Quanto falta para o mínimo (R$);Termos nesta versão',...lines].join('\r\n')+'\r\n';
}

const recent=(time,now)=>Number.isSafeInteger(time)&&time>0&&time<=now&&now-time<300000;
export function operationLines(check,rate,now=Date.now()){
  const fresh=recent(check?.checkedAt,now),provider=recent(check?.providerAt,now)?check.provider:null;
  const s=fresh?check.controls:null,d=fresh?check.policy:null;
  const lines=[['Recebedor central',provider==='platform_verified'?'Conferido':provider==='review'?'Revisar conta':'Sem confirmação recente']];
  for(const [k,label] of [['checkout','Cobrança'],['delivery','Entrega'],['net','Conciliação do líquido'],['realization','Realização da receita'],['pool','Fundo coletivo']]){
    lines.push([label,s?.[k]===true?'Ativo':s?.[k]===false?'Desligado':'Sem confirmação recente']);
  }
  const ok=d?.configured===true&&d.termsApproved===true&&Number.isInteger(d.inviterBps)&&d.inviterBps>0&&d.inviterBps<=500;
  const pct=ok?(d.inviterBps/100).toFixed(2).replace('.',',')+'%':'';
  lines.push(['Indicação do Studio',!d?'Sem confirmação recente':!ok?'Sem percentual aprovado':
    pct+(rate==null?' · conferir custos':rate!==d.inviterBps?' · difere do plano':' · coincide com o plano')]);
  lines.push(['Apuração da indicação',!d?'Sem confirmação recente':ok&&d.accrualEnabled===true?'Ativa':'Desligada']);
  return lines;
}
