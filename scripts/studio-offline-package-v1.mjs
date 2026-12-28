// This module belongs exclusively to the server package graph. Never copy the
// renderer or its calculation functions into a public portal asset.
import {fiscalEdition} from './fiscal/offline.mjs';
import {professionalPage} from './studio-offline-editions-v1.mjs';
import {archive} from './studio-collection/zip.js';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {offlineHelpers,runOffline,sheetText} from './studio-offline-core-v1.mjs';
import {offlineDefinition} from './studio-offline-tools-v1.mjs';

// The browser receives this code only inside the authorized download.
export function offlinePage(tool,helpers,run,spreadsheet){
 const $=id=>document.getElementById(id);
 const el=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
 const btn=(text,action)=>{const b=el('button',text);b.type='button';b.onclick=action;return b;};
 const field=(label,value)=>{
   const l=el('label',label),i=el('input');i.value=value;i.maxLength=2048;i.autocomplete='off';i.spellcheck=false;
   l.append(i);return l;
 };
 const status=$('status'),editor=$('rows'),report=$('report'),actions=$('exports');
 const settings=tool.options.map(([label,value])=>{const item=field(label,value);$('options').append(item);return item.lastChild;});
 function reset(){
   status.textContent='';report.replaceChildren();actions.replaceChildren();$('summary').textContent='';$('output').hidden=true;
 }
 function update(){
   reset();
   Array.from(editor.children).forEach((box,i)=>box.querySelector('legend').textContent='Linha '+(i+1));
   $('count').textContent=editor.children.length+' / 500';
   $('add').disabled=editor.children.length>=500;
 }
 function insert(values=[]){
   if(editor.children.length>=500)return;
   const box=el('fieldset');box.append(el('legend'));
   tool.fields.forEach((name,i)=>box.append(field(name,values[i]||'')));
   const remove=btn('Remover',()=>{box.remove();if(!editor.children.length)insert();update();});
   remove.className='small';box.append(remove);editor.append(box);return box;
 }
 function values(){return Array.from(editor.children,box=>Array.from(box.querySelectorAll('input'),i=>i.value));}
 const changed=()=>values().some(r=>r.some(v=>v!==''));
 function replace(rows){
   if(changed()&&!confirm('Substituir todas as linhas preenchidas?'))return;
   editor.replaceChildren();rows.forEach(insert);update();
 }
 $('paste').onclick=()=>{
   const text=$('source').value;
   const rows=text.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n').map(line=>line.split('\t'));
   if(!text.trim()||rows.length>500||rows.some(r=>r.length!==tool.fields.length||r.some(s=>s.length>2048))){
     status.textContent='Cole até 500 linhas com '+tool.fields.length+' colunas separadas por tabulação, sem cabeçalho. Confira a ordem indicada.';return;
   }
   replace(rows);
 };
 $('example').onclick=()=>replace(tool.sample);
 $('clear').onclick=()=>{if(!changed()||confirm('Limpar os dados preenchidos?')){
   editor.replaceChildren();insert();$('source').value='';settings.forEach((n,i)=>n.value=tool.options[i][1]);update();
 }};
 $('add').onclick=()=>{const row=insert();update();row?.querySelector('input').focus();};
 $('inputs').addEventListener('input',reset);
 $('columns').textContent=tool.fields.join('  ·  ');
 function download(name,text,type='text/csv'){
   const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'})),a=el('a');
   a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function table(headers,rows,part=''){
   const div=el('div'),t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
   div.className='table '+part;div.tabIndex=0;
   for(const label of headers){const cell=el('th',label);cell.scope='col';tr.append(cell);}
   head.append(tr);
   for(const row of rows){
     const line=el('tr');
     for(const [column,value] of row.entries()){
       const cell=el('td',value);cell.dataset.title=headers[column];
       if(/^#[0-9A-F]{6}$/.test(String(value))){
         cell.style.backgroundColor=value;cell.style.color=helpers.ink(value);cell.style.printColorAdjust='exact';
       }
       line.append(cell);
     }
     body.append(line);
   }
   t.append(head,body);div.append(t);report.append(div);
 }
 $('generate').onclick=()=>{
   reset();
   try{
     const result=run(tool,values(),settings.map(x=>x.value),helpers);
     $('summary').textContent=result.summary;
     if(result.questions)table(['Exercício','Tipo','Relação','Resolva'],result.questions,'questions');
     table(result.headers,result.rows);
     const file=result.file;
     if(file)actions.append(btn('Baixar '+file.name,()=>download(file.name,file.text,file.type)));
     if(result.clean)actions.append(btn('Baixar sem repetições',()=>download('unicos.csv',spreadsheet(result.clean))));
     actions.append(btn('Exportar planilha CSV',()=>download(tool.slug+'.csv',spreadsheet([result.headers,...result.rows]))),btn('Imprimir ou salvar PDF',()=>window.print()));
     $('output').hidden=false;$('summary').focus();
   }catch(e){reset();status.textContent=e.message||'Confira os dados preenchidos.';}
 };
 insert();update();
}

const css=`*{box-sizing:border-box}body{margin:0;color:#153c34;background:#f0f5f1;font:16px/1.5 system-ui,sans-serif}
main{max-width:1140px;margin:auto;padding:clamp(12px,3vw,36px)}header,section{padding:clamp(16px,3vw,32px);border-radius:20px;margin-bottom:18px;background:white;border:1px solid #d7e5dc}
header{background:#073f36;color:#f7fffb;border:0}header b{color:#9bf0bb;letter-spacing:.13em;font-size:.78rem}
h1{font-size:clamp(1.55rem,4vw,2.6rem);line-height:1.14;margin:.5em 0}h2{font-size:1.35rem;margin:0}p{max-width:78ch;margin:.6rem 0}header p{color:#d8f1e7}
.row,#exports,fieldset,#options{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}fieldset,#options{border:none;padding:0;min-width:0;margin:14px 0}
fieldset{background:#f4f8f5;border-radius:14px;padding:10px 14px 14px}legend{padding:4px 10px;border-radius:6px;background:#d9f2e3;font-size:.78rem;font-weight:750}
label{display:grid;flex:1 1 130px;min-width:0;gap:5px;font-weight:650;font-size:.9rem}input,textarea{border:1px solid #aac3b5;border-radius:9px;background:white;color:#13342e;width:100%;min-width:0;font:400 16px system-ui;padding:10px 11px;min-height:44px}
button{font:700 .92rem system-ui;min-height:44px;background:#e3f2eb;color:#095343;cursor:pointer;border:0;border-radius:12px;padding:10px 16px}
button:hover{background:#c8ebdb}button:disabled{opacity:.55}button.small{background:transparent;color:#8c3129}#generate,#exports button:first-child{background:#076147;color:white}button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid #d99b20;outline-offset:2px}
details{margin:16px 0}summary{cursor:pointer;color:#085c46;font-weight:700}#status{color:#9a2318;font-weight:650}#summary{color:#095d48;font-size:1.15rem;font-weight:700}#count{margin-left:auto;font-size:.8rem}.table{overflow:auto;margin:18px 0}table{border-collapse:collapse;width:100%;font-size:.94rem;font-variant-numeric:tabular-nums}td,th{padding:10px 14px;text-align:left;border-bottom:1px solid #d7e6df;min-width:90px;overflow-wrap:anywhere}th{background:#153e38;color:white}tr:nth-child(even){background:#f1f7f4}footer{font-size:.86rem;color:#4a695f}
@media screen and (max-width:660px){.table{overflow:visible}.table thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.table table,.table tbody,.table tr{display:block}.table tr{margin:12px 0;border:1px solid #d3e6dc;border-radius:13px;overflow:hidden}.table td{display:grid;grid-template-columns:minmax(0,42%) minmax(0,1fr);align-items:start;gap:10px;padding:9px 12px;font-size:.9rem}.table td::before{content:attr(data-title);font-weight:650}.table td:last-child{border:0}}
@media print{#inputs,#exports,footer,header p{display:none}body,header,section,header b,th{background:white;color:black}main,header,section{padding:0;border:0}.table{overflow:visible}table{font-size:9pt}td,th{min-width:0;padding:5px;overflow-wrap:anywhere}tr{break-inside:avoid}.questions{break-after:page}}`;
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const sha=async blob=>new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
const hex=async b=>Array.from(await sha(b),v=>v.toString(16).padStart(2,'0')).join('');

export async function prepareStudioOfflinePackage(productKey,input){
 const spec=studioSectorDeliverySpec(productKey);
 if(spec?.kind!=='extra'||!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).length!==1||!Object.hasOwn(input,'tool')||input.tool!==spec.sector)throw Error('OFFLINE_TOOL_MISMATCH');
 const definition=offlineDefinition(spec.sector);
 let content;
 if(!definition){
  content=await professionalPage(spec);
  if(!content)throw Error('OFFLINE_TOOL_UNAVAILABLE');
 }else{
 const {calculate,...config}=definition;
 const fiscal=fiscalEdition(spec.sector,sheetText);
 const script='"use strict";('+offlinePage.toString()+')({...'+JSON.stringify(config)+',calculate:'+calculate.toString()+'},('+offlineHelpers.toString()+')(),'+runOffline.toString()+','+sheetText.toString()+');'+fiscal.script;
 if(script.toLowerCase().includes('</script'))throw Error('OFFLINE_SCRIPT');
 const hash=btoa(String.fromCharCode(...await sha(new Blob([script]))));
 content=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(spec.title)} · TAMÃO Studio</title><style>${css}${fiscal.css}</style></head>
<body><main><header><b>TAMÃO STUDIO • EXTRA</b><h1>${esc(spec.title)}</h1><p>${esc(spec.description)}</p></header>${fiscal.markup}
<section id="inputs"><h2>Seus dados</h2><p>${esc(definition.note)}</p><p>${definition.fields.some(f=>/Data|Vencimento|Nascimento|estudo|^Início$/.test(f))?'Preencha datas em dia/mês/ano. ':''}${definition.fields.some(f=>/R\$|%|m²|Base|Qtd|Quantidade|Preço/.test(f))?'Use vírgula para decimais, sem ponto de milhar.':''}</p>
<div id="options"></div><div class="row"><button id="example">Carregar exemplo</button><button id="clear">Limpar dados</button><span id="count"></span></div>
<details><summary>Colar da planilha</summary><p id="columns"></p><label>Copie as linhas sem títulos, na ordem acima<textarea rows="4" id="source" maxlength="1000000" spellcheck="false" autocomplete="off"></textarea></label><button id="paste">Usar linhas coladas</button></details>
<div id="rows"></div><div class="row"><button id="add">+ Adicionar linha</button><button id="generate">Gerar resultado</button></div><p role="alert" id="status"></p></section>
<section id="output" hidden><h2>Resultado</h2><p id="summary" tabindex="-1"></p><div id="exports"></div><div id="report"></div></section>
<footer>Funciona sem internet. Os dados ficam nesta página. Exporte o resultado antes de fechar.</footer>
<noscript>Habilite o JavaScript local no navegador para usar esta ferramenta.</noscript></main><script>${script}</script></body></html>`;
 }
 const name='tamao-'+spec.sector;
 const html=new Blob([content],{type:'text/html;charset=utf-8'});
 const integrity=new Blob([JSON.stringify({productKey,version:spec.version,file:name+'.html',sha256:await hex(html)})],{type:'application/json'});
 const blob=await archive([{name:name+'.html',blob:html},{name:'integridade.json',blob:integrity}]);
 if(blob.size>1048576)throw Error('OFFLINE_SIZE_LIMIT');
 const entry={name:name+'.zip',audience:'operations',blob};
 const manifest=[{name:entry.name,audience:entry.audience,bytes:blob.size,mime:blob.type,sha256:await hex(blob)}];
 const sha256=await hex(new Blob([JSON.stringify({schema:'studio_sector_server_package_v1',productKey,version:spec.version,files:manifest})]));
 return {productKey,version:spec.version,files:[entry],manifest,sha256};
}
