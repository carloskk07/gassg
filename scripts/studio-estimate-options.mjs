import {calculateTask} from './studio-quick-estimates.mjs';
import {bindGas,meteredGas} from './studio-gas-meter.mjs';

// Only the interested initializers carry the additional form controls and math.
// The shared calculator keeps its original compute path for all other workspaces.
function bindEstimate(target,kind,calculate){
 if(!target)return;
 if(kind==='kwh'){
  for(const button of document.querySelectorAll('[data-energy-example]')){
   button.hidden=false;
   button.addEventListener('click',()=>{
    const [watts,hours]=button.dataset.energyExample.split('/');
    const values={watts,hours,days:'30'};
    for(const [key,value] of Object.entries(values)){
     const control=document.getElementById('energy-'+key);
     control.value=value;
     control.dispatchEvent(new Event('input',{bubbles:true}));
    }
    const tariff=document.getElementById('energy-tariff');
    const focus=tariff.value?'energy-watts':'energy-tariff';
    document.getElementById(focus).focus();
    document.getElementById('tool-workspace').scrollIntoView({block:'start'});
   });
  }
 }
 target.tsEstimate=(controls,{field,select,decimalInput})=>{
  const daily=kind==='kwh';
  const mode=select(daily?'kwh-period':'barbecue-mode',daily
   ?[['period','Total do período'],['day','Por dia']]
   :[['one','Um grupo'],['two','Dois grupos']]);
  const extended=daily?'day':'two';
  const first=field(daily?'Período do consumo':'Número de grupos',mode);
  const fields=[];
  const extras=(daily?[['days','Dias de uso','30']]:[['people2','Pessoas no segundo grupo','4'],['grams2','Porção do segundo grupo (g)','200']])
   .map(([key,label,sample])=>{
    const input=decimalInput(kind+'-'+key,sample);
    if(key!=='grams2')input.inputMode='numeric';
    const wrapper=field(label,input);
    fields.push(wrapper);
    return {key,input,wrapper};
   });
  if(!daily)controls[0].input.inputMode='numeric';
  function update(){
   const active=mode.value===extended;
   for(const {wrapper,input} of extras){
    wrapper.hidden=input.disabled=!active;
    if(!active)input.value='';
   }
   for(const [i,control] of controls.entries()){
    const label=control.input.parentElement;
    if(!label)continue;
    label.firstChild.nodeValue=active?(daily?['Consumo por dia (kWh)',controls[1].label]:['Pessoas no primeiro grupo','Porção do primeiro grupo (g)'])[i]:control.label;
   }
  }
  function reset(){mode.selectedIndex=0;update();}
  update();
  mode.addEventListener('input',update);
  mode.addEventListener('change',update);
  target.addEventListener('reset',reset);
  if(!daily)document.getElementById('load-example')?.addEventListener('click',reset,true);
  function compute(raw){
   const active=mode.value===extended;
   const params={...raw,daily:daily&&active,withSecond:!daily&&active};
   for(const {key,input} of extras)params[key]=input.value;
   const result=calculate(kind,params);
   if(!result.error)return result;
   const input=[...controls,...extras].find(x=>x.key===result.error)?.input;
   return {error:result.message,focus:input};
  }
  return {first,fields,compute};
 };
}
function replaceOnce(source,anchor,value){
 if(source.split(anchor).length!==2)throw Error('Unexpected estimate template near '+anchor.slice(0,56));
 return source.replace(anchor,()=>value);
}
export function planningControls(runtime){
 const controls='prefix:kind,focus:controls[0].input,controls:controls.map(x=>field(x.label,x.input)),';
 const call='const answer=calculatePlanning(kind,Object.fromEntries(controls.map(x=>[x.key,x.input.value])));';
 runtime=replaceOnce(runtime,'    mount(target,{\n      '+controls,
  '    const options=target.tsEstimate?.(controls,{field,select,decimalInput});\n    mount(target,{\n      prefix:kind,focus:controls[0].input,controls:[...(options?[options.first]:[]),...controls.map(x=>field(x.label,x.input)),...(options?.fields||[])],');
 return replaceOnce(runtime,call,'const raw=Object.fromEntries(controls.map(x=>[x.key,x.input.value]));\n        const custom=options?.compute(raw);if(custom)return custom;\n        const answer=calculatePlanning(kind,raw);');
}
export function estimateInitializer(source,slug){
 const daily=slug==='calcular-consumo-energia-eletrica';
 const id=daily?'kwh-workspace':'tool-workspace',kind=daily?'kwh':'barbecue';
 const anchor='  mountStudioExample(setup,document,window.TAMAO_TOOL_WORKSPACE,Event);';
 const install=slug==='calcular-consumo-gas'
  ?'  ('+bindGas.toString()+')(document.getElementById("tool-workspace"),'+meteredGas.toString()+');\n'
  :'  ('+bindEstimate.toString()+')(document.getElementById("'+id+'"),"'+kind+'",'+calculateTask.toString()+');\n';
 return replaceOnce(source,anchor,install+anchor);
}

export function estimateInstructions(html,slug){
 if(slug==='calcular-consumo-energia-eletrica'){
  html=replaceOnce(html,'</head>','<style>.ts-kwh{width:100%;border-collapse:collapse;font-size:clamp(.8rem,2.6vw,1rem);font-variant-numeric:tabular-nums}.ts-kwh th,.ts-kwh td{text-align:left;padding:8px 3px;border-bottom:1px solid #c8ddd1}.ts-kwh thead{background:#edf5ed}.ts-kwh button{font:inherit;color:#105437;background:white;border:1px solid #8ab49b;border-radius:10px;padding:5px;min-height:44px;min-width:44px;cursor:pointer}.ts-kwh button[hidden]{display:none}.ts-kwh button:focus-visible{outline:3px solid #18764f;outline-offset:2px}.ts-kwh:not(:has(button:not([hidden]))) :is(td,th):last-child{display:none}</style></head>');
  html=replaceOnce(html,"<h3>Três exemplos para comparar</h3>\n      <ul><li>Lâmpada de 10 W, 5 horas por dia por 30 dias: 1,5 kWh.</li><li>Aparelho de 100 W, 8 horas por dia por 30 dias: 24 kWh.</li><li>Aparelho de 1.500 W, 2 horas por dia por 30 dias: 90 kWh; com tarifa ilustrativa de R$ 0,95/kWh, o custo variável estimado é R$ 85,50.</li></ul>",energyTable());
  html=replaceOnce(html,'<div id="kwh-workspace"></div>',
   '<p data-studio-estimate="daily">Escolha <strong>Por dia</strong> para informar os kWh diários e os dias de uso. Se já tem o consumo do mês, use <strong>Total do período</strong>.</p><div id="kwh-workspace"></div>');
  return replaceOnce(html,'em 30 dias o total a informar é 900 kWh.','em 30 dias o total é 900 kWh, com custo variável de R$ 855,00 nessa tarifa.');
 }
 const anchor='<div id="tool-workspace"></div>';
 return replaceOnce(html,anchor,'<p data-studio-estimate="groups">Para usar duas porções diferentes, escolha <strong>Dois grupos</strong> e informe quantas pessoas vão receber cada porção. O resultado mostra o peso de cada grupo e o total em quilos.</p>'+anchor);
}

function energyTable(){
 const rows=[[5,24],[10,5],[60,4],[100,8],[1500,2]].map(([w,h])=>{
  const kwh=(w*h*30/1000).toLocaleString('pt-BR');
  const button='<button type="button" hidden data-energy-example="'+w+'/'+h+'" aria-label="Usar '+w+' watts, '+h+' horas por dia e 30 dias na calculadora">Usar</button>';
  return '<tr><th scope="row">'+w.toLocaleString('pt-BR')+' W</th><td>'+h+' h</td><td>'+kwh+'</td><td>'+button+'</td></tr>';
 });
 return '<h3 id="ts-energy-examples">Tabela de consumo de energia em 30 dias</h3>'+
  '<p>Os exemplos usam potência constante. Ao escolher uma linha, você substitui a potência, as horas e os dias na calculadora. A tarifa que você informou permanece a mesma.</p>'+
  '<table class="ts-kwh" aria-labelledby="ts-energy-examples"><thead><tr><th scope="col">Potência</th><th scope="col">Uso/dia</th><th scope="col">kWh</th><th scope="col">Ação</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>'+
  '<p>Uma lâmpada de 10 W ligada 5 horas por dia consome 1,5 kWh em 30 dias. Um aparelho de 1.500 W ligado 2 horas por dia consome 90 kWh. Com tarifa ilustrativa de R$ 0,95/kWh, o custo variável desse aparelho é R$ 85,50.</p>';
}
