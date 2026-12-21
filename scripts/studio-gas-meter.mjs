// Included only by the gas page. Keep readings in millionths of a cubic metre
// and round the product once, when displaying cents.
export function meteredGas({previous,current,volume,tariff}){
 const scale=1000000n;
 function decimal(value){
  const parts=/^(\d{1,9})(?:[,.](\d{1,6}))?$/.exec(value?.trim()||'');
  return parts?BigInt(parts[1])*scale+BigInt((parts[2]||'').padEnd(6,'0')):null;
 }
 function number(value,min=0){
  const fraction=String(value%scale).padStart(6,'0').replace(/0+$/,'').padEnd(min,'0');
  return (value/scale).toLocaleString('pt-BR')+(fraction?','+fraction:'');
 }
 const invalid=error=>({error,message:'Use um número positivo ou zero, com até 9 dígitos inteiros e 6 decimais. Digite sem separador de milhar.'});
 let used,detail;
 if(volume!==undefined){
  used=decimal(volume);
  if(used===null)return invalid('volume');
  detail='Consumo informado de '+number(used)+' m³.';
 }else{
  const start=decimal(previous),end=decimal(current);
  if(start===null)return invalid('previous');
  if(end===null)return invalid('current');
  if(end<start)return {error:'current',message:'A leitura atual é menor que a anterior. Confira a ordem e se as duas leituras são do mesmo medidor.'};
  used=end-start;
  detail=number(end)+' − '+number(start)+' = '+number(used)+' m³.';
 }
 const amount=number(used)+' m³';
 if(!tariff?.trim())return {text:amount,message:detail+' Para estimar o custo, informe a tarifa por m³ da sua conta.'};
 const rate=decimal(tariff);
 if(rate===null)return invalid('tariff');
 const cents=(used*rate*100n+scale*scale/2n)/(scale*scale);
 const total='R$ '+(cents/100n).toLocaleString('pt-BR')+','+String(cents%100n).padStart(2,'0');
 return {text:amount+' · '+total,message:detail+' '+number(used)+' m³ × R$ '+number(rate,2)+'/m³ = '+total+'. Estimativa com tarifa única, sem parcela fixa, faixas de consumo ou outros ajustes.'};
}

export function bindGas(target,calculate){
 if(!target)return;
 target.tsEstimate=(controls,{field,select,decimalInput})=>{
  const mode=select('gas-mode',[['bottle','Botijão (kg)'],['meter','Gás encanado · medidor'],['volume','Gás encanado · consumo em m³']]);
  const inputs={},fields=[];
  for(const [key,label,placeholder] of [
   ['previous','Leitura anterior (m³)','120,5'],['current','Leitura atual (m³)','133'],
   ['volume','Consumo do período (m³)','12,5'],['tariff','Tarifa por m³ (R$) · opcional','5,50']
  ]){
   const input=inputs[key]=decimalInput('gas-'+key,placeholder);
   if(key==='tariff')input.dataset.optional='true';
   fields.push(field(label,input));
  }
  function show(input,active){
   input.disabled=!active;
   if(input.parentElement)input.parentElement.hidden=!active;
  }
  function update(){
   const bottle=mode.value==='bottle',meter=mode.value==='meter';
   for(const {input} of controls)show(input,bottle);
   show(inputs.previous,meter);
   show(inputs.current,meter);
   show(inputs.volume,mode.value==='volume');
   show(inputs.tariff,!bottle);
  }
  function reset(){mode.value='bottle';update();}
  for(const event of ['input','change'])mode.addEventListener(event,update);
  target.addEventListener('reset',reset);
  document.getElementById('load-example')?.addEventListener('click',reset,true);
  const sample=document.getElementById('gas-meter-example');
  sample.hidden=false;
  sample.addEventListener('click',()=>{
   mode.value='meter';
   update();
   inputs.previous.value='120,5';
   inputs.current.value='133';
   inputs.tariff.value='5,50';
   inputs.current.dispatchEvent(new Event('input',{bubbles:true}));
   inputs.previous.focus();
  });
  update();
  function compute(){
   if(mode.value==='bottle')return null;
   const result=calculate(Object.fromEntries(Object.entries(inputs).filter(([,input])=>!input.disabled).map(([key,input])=>[key,input.value])));
   if(result.error)return {error:result.message,focus:inputs[result.error]};
   return result;
  }
  return {first:field('Botijão ou gás encanado?',mode),fields,compute};
 };
}
