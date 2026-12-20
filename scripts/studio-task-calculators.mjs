// Use scaled integers through the division. Never round liters before pricing the trip.
function units(value,scale,label,allowZero=false){
 const text=String(value??'').trim();
 const parts=/^(\d{1,7})(?:[.,](\d+))?$/.exec(text);
 if(!parts||(parts[2]?.length||0)>scale){
  throw Error(label+' deve ter até sete dígitos inteiros'+(scale?' e até '+scale+' casas decimais.':'.'));
 }
 const n=BigInt(parts[1]+(parts[2]||'').padEnd(scale,'0'));
 if(!allowZero&&n===0n)throw Error(label+' precisa ser maior que zero.');
 return n;
}
const integer=n=>n.toLocaleString('pt-BR');
const reais=n=>'R$ '+integer(n/100n)+','+String(n%100n).padStart(2,'0');
const people=n=>integer(n)+(n===1n?' pessoa':' pessoas');
export function tripCost(values){
 const km=units(values.km,2,'Distância');
 const efficiency=units(values.efficiency,2,'Rendimento');
 const price=units(values.price,3,'Preço por litro');
 const extras=units(String(values.extras??'').trim()||'0',2,'Outras despesas',true);
 const count=units(values.count,0,'Número de pessoas');
 if(count>999n)throw Error('Informe até 999 pessoas para o rateio.');
 const distance=km*(values.roundTrip?2n:1n);
 const fuel=(distance*price+5n*efficiency)/(10n*efficiency);
 const total=fuel+extras,low=total/count,more=total%count;
 const breakdown=more?people(more)+' × '+reais(low+1n)+' e '+people(count-more)+' × '+reais(low):
  count===1n?'1 pessoa paga '+reais(total):people(count)+' × '+reais(low);
 return {total,fuel,low,more,title:reais(total)+' no total',
  detail:'Combustível de '+reais(fuel)+' para '+(Number(distance)/100).toLocaleString('pt-BR',{maximumFractionDigits:2})+' km. Outras despesas de '+reais(extras)+'.',
  result:breakdown};
}

export function printPixels(values){
 const w=units(values.width,2,'Largura'),h=units(values.height,2,'Altura');
 const ppi=units(values.ppi,0,'Resolução');
 if(ppi>9600n)throw Error('Informe uma resolução de até 9.600 pixels por polegada.');
 // One inch is exactly 254 hundredths of a centimeter. Round upwards to meet the requested minimum.
 const pixels=cm=>(cm*ppi+253n)/254n;
 const width=pixels(w),height=pixels(h);
 let a=w,b=h;
 while(b)[a,b]=[b,a%b];
 return {width,height,title:integer(width)+' × '+integer(height)+' px',
  detail:'Proporção do papel de '+integer(w/a)+' para '+integer(h/a)+'. Se a foto tiver outra proporção, recorte antes de mudar o tamanho.',
  result:'Mínimo a '+integer(ppi)+' ppi, sem margem ou sangria. Ampliar a foto não recupera detalhes perdidos.'};
}

function mount(form){
 const print=form.dataset.studioCalc==='print';
 const calculate=print?printPixels:tripCost;
 const region=form.parentNode.querySelector('[data-result]');
 const controls=form.elements;
 function clear(){region.replaceChildren();region.removeAttribute('data-error');}
 function show(){
  clear();
  try{
   const {title,detail,result}=calculate(Object.fromEntries(new FormData(form)));
   for(const [tag,value] of [['strong',title],['span',detail],['b',result]]){
    const part=document.createElement(tag);part.textContent=value;region.append(part);
   }
  }catch(error){region.dataset.error='true';region.textContent=error.message;}
 }
 form.addEventListener('input',clear);
 form.addEventListener('change',clear);
 form.addEventListener('submit',event=>{event.preventDefault();show();});
 form.addEventListener('reset',clear);
 form.querySelector('[data-example]').addEventListener('click',()=>{
  for(const field of controls){
   if(field.type==='checkbox')field.checked=true;
   else if(field.hasAttribute('data-value'))field.value=field.dataset.value;
  }
  show();
 });
 form.hidden=false;
}
if(typeof document!=='undefined')document.querySelectorAll('[data-studio-calc]').forEach(mount);
