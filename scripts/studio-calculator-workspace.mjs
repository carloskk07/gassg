import fs from 'node:fs';
import path from 'node:path';
import {planningControls,estimateInitializer,estimateInstructions} from './studio-estimate-options.mjs';
const CALCULATORS=new Set(['calcular-churrasco','calcular-combustivel','calcular-consumo-energia-eletrica','calcular-consumo-gas','calcular-custo-por-quilometro','calcular-desconto','calcular-margem-lucro','calcular-preco-venda','calcular-quantidade-revestimento','converter-unidades']);
const CSS=String.raw`
.studio-layout:has(#tool-workspace){grid-template-columns:minmax(0,1fr)}
.studio-layout:has(#tool-workspace) .studio-aside{grid-template-columns:repeat(2,minmax(0,1fr))}
.studio-editor .ts-calc-workspace{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr);gap:clamp(16px,3vw,28px);align-items:start}
.ts-calc-fields{display:grid;gap:15px;min-width:0}
.ts-calc-fields label[hidden]{display:none}
.ts-calc-result{min-width:0;display:grid;gap:14px;align-content:start;min-height:220px;padding:clamp(18px,3vw,28px);border:1px solid #c7ddce;border-radius:17px;background:linear-gradient(150deg,#f7fbf7,#eaf4ed);box-shadow:0 9px 25px #183d2410}
.ts-calc-kicker{font-size:.73rem;font-weight:800;letter-spacing:.12em;color:#206348;margin:0}
.ts-calc-result h3{font-size:1.24rem;line-height:1.3;margin:0;color:#164832}
.ts-calc-result .tool-result{width:100%;min-width:0;padding:12px;font-size:clamp(1.15rem,3vw,1.6rem);font-weight:800;color:#124b34;background:#fff;border:1px solid #b8d3c2;border-radius:11px}
.ts-calc-result .tool-message{font-size:.95rem;line-height:1.6;margin:0;overflow-wrap:anywhere}
.ts-calc-empty{color:#436654;margin:0;line-height:1.6}
.ts-calc-result [hidden]{display:none!important}
@media(max-width:760px){.studio-editor .ts-calc-workspace,.studio-layout:has(#tool-workspace) .studio-aside{grid-template-columns:minmax(0,1fr)}.ts-calc-result{min-height:170px}}
`;
function transform(js,slug){
 const start=js.indexOf('  function mount(target, {');
 if(start<0)return js;
 const end=js.indexOf('\n  const fail',start);
 if(end<0)throw Error('Calculator boundary '+slug);
 let block=js.slice(start,end);
 const edits=[
 ["    function clear() {","    let timer;\n    const empty=element('p','ts-calc-empty','Preencha os valores ou use o exemplo para conferir o resultado.');\n    function clear() {\n      clearTimeout(timer);\n      empty.hidden=false;"],
 ["    form.addEventListener('input',clear);","    function calculate(explicit=false){\n      clear();\n      const answer=compute();\n      if(answer.error){\n        if(explicit||Array.from(form.querySelectorAll('input:not([readonly]),textarea:not([readonly])')).every(n=>n.disabled||n.dataset.optional||n.value.trim()))say(answer.error,true);\n        if(explicit)answer.focus?.focus();\n        return;\n      }\n      result.value=answer.text;\n      resultField.hidden=copy.hidden=empty.hidden=false;\n      empty.hidden=true;\n      say(answer.message||'Resultado pronto.');\n    }\n    function schedule(){clear();timer=setTimeout(()=>{if(form.isConnected)calculate();},200);}\n    form.addEventListener('input',schedule);"],
 ["      clear();\n      onChange(event.target);","      onChange(event.target);\n      schedule();"],
 ["      event.preventDefault();\n      clear();\n      const answer = compute();\n      if (answer.error) {\n        say(answer.error,true);\n        answer.focus?.focus();\n        return;\n      }\n      result.value = answer.text;\n      resultField.hidden = copy.hidden = false;\n      say(answer.message || 'Resultado pronto.');","      event.preventDefault();\n      calculate(true);"],
 ["    form.append(actions,resultField,status);","    form.append(actions);\n    const editor=element('div','ts-calc-fields');editor.append(...form.children);\n    const panel=element('section','ts-calc-result');panel.setAttribute('aria-label','Resultado e memória do cálculo');\n    panel.append(element('p','ts-calc-kicker','RESULTADO EM TEMPO REAL'),element('h3','','Confira seu cálculo'),empty,resultField,status);\n    form.classList.add('ts-calc-workspace');form.append(editor,panel);"]
 ];
 for(const [a,b] of edits){if(block.split(a).length!==2)throw Error('Unexpected calculator anchor '+slug+': '+a);block=block.replace(a,()=>b);}
 return planningControls(js.slice(0,start)+block+js.slice(end));
}
export function applyCalculatorWorkspace(slug,dest,html){
 if(!CALCULATORS.has(slug))return html;
 let count=0;
 for(const file of fs.readdirSync(dest).filter(name=>/^runtime-\d+\.js$/.test(name))){
  const filename=path.join(dest,file),source=fs.readFileSync(filename,'utf8'),runtime=transform(source,slug);
  if(runtime!==source){fs.writeFileSync(filename,runtime,'utf8');count++;}
 }
 if(count!==1)throw Error('Calculator workspace coverage '+slug);
 if(['calcular-churrasco','calcular-consumo-energia-eletrica','calcular-consumo-gas'].includes(slug)){
  const file=path.join(dest,'runtime-2.js');
  fs.writeFileSync(file,estimateInitializer(fs.readFileSync(file,'utf8'),slug),'utf8');
  if(slug!=='calcular-consumo-gas')html=estimateInstructions(html,slug);
 }
 // Reserve the row count of the initial form while its script loads. The live
 // layout and no-script fallback remain unconstrained, including at larger font sizes.
 const rows=slug==='converter-unidades'||slug==='calcular-consumo-energia-eletrica'?4:
  ['calcular-consumo-gas','calcular-churrasco','calcular-combustivel','calcular-custo-por-quilometro','calcular-quantidade-revestimento'].includes(slug)?3:2;
 const desktop=slug==='calcular-preco-venda'?257:Math.round(46+88.5*rows);
 const mobile=slug==='calcular-preco-venda'?486:desktop+210;
 // The selling-price hint wraps once more before the two-column editor reaches full width.
 const hint=slug==='calcular-preco-venda'?'@media (scripting:enabled) and (min-width:761px) and (max-width:1040px){#tool-workspace:empty{min-height:276px}}':'';
 const reserve='@media (scripting:enabled){#tool-workspace:empty{min-height:'+desktop+'px}}'+
  '@media (scripting:enabled) and (max-width:760px){#tool-workspace:empty{min-height:'+mobile+'px}}'+
  '@media (scripting:enabled) and (max-width:349px){#tool-workspace:empty{min-height:'+(mobile+26)+'px}}';
 return html.replace('</head>','<style>'+CSS+reserve+hint+'</style></head>');
}
