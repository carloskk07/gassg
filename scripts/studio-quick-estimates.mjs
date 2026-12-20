// Keep this grammar anchored. An unrecognized phrase remains an ordinary catalog search.
export function readTask(raw) {
 if(typeof raw!=='string'||raw.length>150)return null;
 const q=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  .replace(/\s+/g,' ').replace(/\s*\?$/,'').replace(/^(?:quero |preciso )?(?:quanto custa|quanto (?:e|da)|calcular|calculo de) /,'')
  .replace(/ quanto custa$/,'');
 // In an unstructured query "1.000" may be one or a thousand. Never choose for the visitor.
 if(/\b[1-9]\d{0,2}\.\d{3}\b/.test(q))return null;
 let m=q.match(/^(\d+(?:[.,]\d+)?) *kw *h(?:(?: *\/ *| por | ao | no )(dia|mes))?(?: (?:por|em|durante) (\d+) dias?)?(?: (?:a |com tarifa de )(?:r\$ *)?(\d+(?:[.,]\d+)?)(?: *\/ *kwh| por kwh)?)?$/);
 if(m){
  if(m[3]&&m[2]!=='dia')return null;
  return {kind:'kwh',slug:'calcular-consumo-energia-eletrica',usage:m[1],daily:m[2]==='dia',days:m[3]||'',tariff:m[4]||''};
 }
 m=q.match(/^(?:um )?churrasco (?:para |pra )?(\d+) (?:pessoa|convidado)s?(?: (?:com |a )?(\d+(?:[.,]\d+)?) *(?:g|gramas?)(?: por pessoa)?)?$/);
 if(m)return {kind:'barbecue',slug:'calcular-churrasco',people:m[1],grams:m[2]||''};
 m=q.match(/^(\d+(?:[.,]\d+)?) *(?:%|por cento) (?:(?:de )?(desconto) (?:em|sobre|de)|de) (r\$ *)?(\d+(?:[.,]\d+)?)$/);
 if(!m)return null;
 return {kind:m[2]?'discount':'percent',slug:m[2]?'calcular-desconto':'calcular-porcentagem',rate:m[1],base:m[4],currency:!!m[3]};
}

// Decimal strings in, formatted text out. Round a monetary amount only once, at the end.
export function calculateTask(kind,raw) {
 const S=1000000n;
 const read=(key,places,min,max)=>{
  const value=raw[key]?.trim();
  if(!value||!/^\d{1,9}(?:[.,]\d{1,6})?$/.test(value))return null;
  const [whole,fraction='']=value.replace(',','.').split('.');
  if(fraction.length>places)return null;
  const n=BigInt(whole)*S+BigInt(fraction.padEnd(6,'0'));
  return n>=BigInt(min)*S&&n<=BigInt(max)*S?n:null;
 };
 const invalid=(error,hint)=>({error,message:hint});
 const group=n=>new Intl.NumberFormat('pt-BR').format(n);
 const fixed=(n,scale=S)=>group(n/scale)+(n%scale?','+String(scale+n%scale).slice(1).replace(/0+$/,''):'');
 const money=c=>'R$\u00a0'+group(c/100n)+','+String(c%100n).padStart(2,'0');
 const round=(n,d)=>(n+d/2n)/d;
 if(kind==='kwh'){
  const usage=read('usage',6,0,100000000),days=raw.daily?read('days',0,1,366):S,tariff=read('tariff',6,0,100);
  if(usage===null)return invalid('usage','Informe o consumo de 0 a 100000000 kWh, com até seis casas decimais.');
  if(days===null)return invalid('days','Informe de 1 a 366 dias inteiros.');
  const total=usage*(days/S);
  const detail=(raw.daily?fixed(usage)+' kWh/dia × '+fixed(days)+(days===S?' dia = ':' dias = '):'')+fixed(total)+' kWh';
  if(tariff===null)return invalid('tariff',detail+'. Informe a tarifa da conta, de R$ 0 a R$ 100 por kWh, com até seis casas decimais.');
  const cents=round(total*tariff*100n,S*S);
  return {text:money(cents),message:detail+' × R$ '+fixed(tariff)+' por kWh. Estimativa da parcela variável.'+(cents===0n&&total*tariff>0n?' Valor positivo inferior a meio centavo.':'')};
 }
 if(kind==='barbecue'){
  let total=0n;
  const parts=[];
  for(const suffix of raw.withSecond?['','2']:['']){
   const count=read('people'+suffix,0,1,10000),grams=read('grams'+suffix,3,0,5000);
   const prefix=raw.withSecond?'Grupo '+(suffix||'1')+' · ':'';
   if(count===null)return invalid('people'+suffix,prefix+'Informe de 1 a 10000 pessoas, em números inteiros.');
   if(grams===null)return invalid('grams'+suffix,prefix+'Escolha a porção por pessoa, de 0 a 5000 g, com até três casas decimais.');
   const kg=count*grams/(1000n*S);
   parts.push(fixed(count)+' × '+fixed(grams)+' g = '+fixed(kg)+' kg');
   total+=kg;
  }
  return {text:fixed(total)+' kg',message:parts.join(' e ')+'. Total para as porções informadas.'};
 }
 if(kind!=='discount'&&kind!=='percent')return invalid('kind','Operação indisponível.');
 const discount=kind==='discount',cash=discount||raw.currency;
 const rate=read('rate',2,0,discount?100:999999999),base=read('base',cash?2:4,0,999999999);
 if(rate===null)return invalid('rate',discount?'Informe um desconto de 0 a 100%, com até duas casas decimais.':'Use uma porcentagem positiva ou zero, com até duas casas decimais.');
 if(base===null)return invalid('base',cash?'Use um valor em reais com até duas casas decimais.':'Use até quatro casas decimais no valor base.');
 const portion=rate*base;
 const cents=round(portion,S*S),price=base/10000n;
 if(discount)return {text:money(price-cents),message:'Economia de '+money(cents)+' ('+fixed(rate)+'% de '+money(price)+'). Desconto arredondado ao centavo.'};
 return {text:cash?money(cents):fixed(portion,100n*S*S),message:fixed(rate)+'% de '+(cash?money(price):fixed(base))+(cash?'. Valor arredondado ao centavo.':'.')};
}

function quickPanel(input,box,parse,calculate){
 const node=(tag,text='')=>{
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
 };
 let previous,slug;
 function refresh(){
  if(!box||previous===input.value)return slug;
  previous=input.value;
  const value=parse(previous);
  slug=value?.slug;
  if(!value){
   if(!box.hidden){box.hidden=true;box.replaceChildren();}
   return;
  }
  const title={kwh:'Custo da energia',barbecue:'Carne para o churrasco',percent:'Valor da porcentagem',discount:'Preço após o desconto'};
  const grid=node('div'),result=node('div'),answer=node('strong'),details=node('span');
  result.setAttribute('role','status');
  result.setAttribute('aria-atomic','true');
  result.tabIndex=-1;
  result.append(answer,details);
  grid.className='ts-quick-grid';
  const fields=new Map();
  function recompute(){
   const v=calculate(value.kind,value);
   for(const [key,control] of fields){
    const bad=key===v.error&&!!control.value.trim();
    control.setAttribute('aria-invalid',String(bad));
   }
   answer.textContent=v.text||'';
   details.textContent=v.message;
  }
  function field(key,name,numeric=false){
   const label=node('label',name),control=node('input');
   control.id='ts-quick-'+key;
   control.inputMode=numeric?'numeric':'decimal';
   control.autocomplete='off';
   control.spellcheck=false;
   control.value=value[key].replace('.',',');
   control.addEventListener('input',()=>{value[key]=control.value;recompute();});
   fields.set(key,control);
   label.append(control);
   grid.append(label);
  }
  if(value.kind==='kwh'){
   field('usage',value.daily?'kWh por dia':'Consumo (kWh)');
   if(value.daily)field('days','Dias de uso',true);
   field('tariff','Tarifa (R$/kWh)');
  }else if(value.kind==='barbecue'){
   field('people','Pessoas',true);
   field('grams','Gramas por pessoa');
  }else{
   field('rate',value.kind==='discount'?'Desconto (%)':'Porcentagem (%)');
   field('base',value.kind==='discount'?'Preço (R$)':value.currency?'Valor (R$)':'Valor base');
  }
  box.replaceChildren(node('b',title[value.kind]),grid,result);
  box.hidden=false;
  recompute();
  return slug;
 }
 function focus(){
  if(!box||box.hidden)return false;
  const fields=[...box.querySelectorAll('input')];
  (fields.find(n=>!n.value.trim()||n.getAttribute('aria-invalid')==='true')||box.querySelector('[role=status]')).focus();
  return true;
 }
 return {refresh,focus};
}

export const QUICK_RUNTIME='const quick=('+quickPanel.toString()+')(input,document.getElementById("ts-quick"),'+readTask.toString()+','+calculateTask.toString()+');';

export const QUICK_STYLE='<style>'+String.raw`
#ts-quick{padding:clamp(12px,2.6vw,20px);margin:6px 0;border-radius:16px;background:#f5f9f4;color:#103a2d;min-width:0;text-align:left;overflow-wrap:anywhere}
#ts-quick[hidden]{display:none}
#ts-quick b{font-size:1.08rem;letter-spacing:-.02em}
#ts-quick .ts-quick-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(142px,100%),1fr));gap:9px;margin:10px 0 12px}
#ts-quick label{font-size:.85rem;color:#244a40;min-width:0}
#ts-quick input{background:white;display:block;margin:4px 0 0;min-height:44px;border:1px solid #92ada2;box-shadow:none;border-radius:10px;padding:8px 11px;font:600 1rem/1.3 system-ui;font-variant-numeric:tabular-nums}
#ts-quick input[aria-invalid=true]{border-color:#a23a1d}
#ts-quick :focus-visible{outline:3px solid #14724e;outline-offset:2px}
#ts-quick [role=status]{border-top:1px solid #cbded1;padding-top:10px;font-size:.9rem;line-height:1.45}
#ts-quick strong:not(:empty){display:block;font-size:clamp(1.4rem,4vw,1.9rem);line-height:1.2;letter-spacing:-.03em;margin-bottom:5px;color:#075839}
`+'</style>';
