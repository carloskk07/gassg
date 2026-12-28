// These modules are embedded only by the authenticated package generator.
// Keep the original extra, single-file CSP, archive layout and recovery contract.
import {tools,review} from './catalog.mjs';
import {fiscalRules} from './rules.mjs';

const batches={
 invoice:{fields:['Identificação','Base (R$)','Redução (%)','CBS na nota (R$)','IBS na nota (R$)'],example:[['Item A','1000','0','104','1'],['Item B','1000','60','42','0,40']],
  note:'Regime regular de 2027. Use a base fiscal ajustada. Em janeiro e fevereiro, confira só o destaque de teste. A previsão de cobrança começa em março. Alíquotas de 10,4% e 0,1% antes da redução. Use 0, 30, 60 ou 100 para o redutor confirmado. Uma linha por item.'},
 price:{fields:['Produto','Custo (R$)','Crédito (R$)','Margem (%)','Taxas (%)','Redução (%)','Preço atual (R$)'],example:[['Produto A','85','5','20','0','0','105'],['Produto B','140','10','25','2','60','180']],
  note:'Regime regular de março a dezembro de 2027. Margem e despesas sobre a base anterior a IBS e CBS. Informe apenas crédito confirmado ainda incluído no custo. Use 0, 30, 60 ou 100 para a redução. Alíquotas padrão de 10,4% e 0,1%. Cenário simplificado.'},
 mei:{fields:['Mês (1 a 12)','Receita bruta (R$)'],example:[['7','8500'],['8','6000'],['9','7400'],['10','8100']],
  note:'MEI comum. Comece em janeiro ou no mês de abertura e preencha em ordem até o último mês apurado, inclusive meses sem vendas. O cenário da LC 238 para 2027 depende da condição orçamentária do art. 3º. A projeção usa a média acumulada.'},
 cash:{fields:['Mês (3 a 12)','CBS da casa (R$)','CBS do GLP (R$)','Demais CBS (R$)','Devolvido (R$)'],example:[['3','18','5','40','22'],['4','20','0','45','25']],
  note:'Março a dezembro de 2027. Para famílias que atendem aos critérios do cashback. Use só CBS de itens elegíveis. Serviços residenciais de luz, água, esgoto, gás canalizado e telecomunicações e GLP até 13 kg entram a 100%. Outras compras elegíveis entram a 20%. Considere descontos já recebidos na fatura. Diferença estimada, sem garantia de saldo a receber.'},
 ir:{fields:['Mês (1 a 12)','Renda tributável (R$)','Previdência (R$)','Dependentes','Outras deduções (R$)','IR retido (R$)'],example:[['1','6000','649,60','0','0','382,88'],['2','5000','480','0','0','0']],
  note:'Rendimentos comuns de uma única fonte em 2026. Sem férias, décimo terceiro e ajuste anual. Aplica a maior dedução entre o simplificado e as legais, antes de dispensas de retenção. Uma linha por mês.'}
};
export function batchReport(id,rows,year,rules){
 const {brl,fixed}=rules;
 const labels={invoice:['Item','Base','CBS calculada','IBS calculado','Dif. CBS','Dif. IBS'],price:['Produto','Base','CBS','IBS','Preço final','Ajuste','Margem em R$'],mei:['Mês','Receita','Acumulado','Teto','Saldo','Projeção anual'],cash:['Mês','Serviços','GLP','Outras','Estimativa','Devolvido','Diferença'],ir:['Mês','Base','Redução','IR calculado','IR retido','Diferença']};
 const limit={invoice:200,price:200,mei:12,cash:10,ir:12}[id];
 if(!rows.length||rows.length>limit)throw Error('Preencha de 1 a '+limit+' linhas.');
 let a=0,b=0,c=0,total=0,start=0,previous=0;
 const output=rows.map((row,i)=>{
  try{
   if(row.some(s=>!String(s).trim()))throw Error('Preencha os campos. Use zero quando não houver valor.');
   const [name,x,y,z,u,v,w]=row.map(s=>String(s).trim());
   if(id==='invoice'){
    const r=rules.invoice({base:x,reduction:y,cbs:z,ibs:u,period:'live'});
    a+=r.cbs;b+=r.ibs;if(r.dc||r.di)c++;
    return [name,r.base,r.cbs,r.ibs,r.dc,r.di];
   }
   if(id==='price'){
    const r=rules.price({cost:x,credit:y,margin:z,fee:u,reduction:v,current:w});
    if(r.delta===null)throw Error('Informe o preço atual para comparar.');
    if(r.delta>0)a++;else if(r.delta<0)b++;else c++;
    return [name,r.base,r.cbs,r.ibs,r.total,r.delta,r.profit];
   }
   const m=Number(name);
   if(!/^\d{1,2}$/.test(name)||m<=previous||m>12||id==='cash'&&m<3)throw Error('Confira a ordem e o intervalo dos meses.');
   if(id==='mei'&&i&&m!==previous+1)throw Error('Inclua os meses intermediários, mesmo sem receita.');
   if(!i)start=m;
   previous=m;
   if(id==='mei'){
    const month=fixed(x,'Receita');total+=month;
    const r=rules.mei({year,start,through:m,revenue:Math.floor(total/100)+','+String(total%100).padStart(2,'0')});
    a=r.rest;b=r.limit;c=r.forecast;
    return [name,month,total,r.limit,r.rest,r.forecast];
   }
   if(id==='cash'){
    const s=fixed(x),g=fixed(y),other=Math.floor((fixed(z)+2)/5),expected=s+g+other,received=fixed(u);
    a+=expected;b+=received;
    return [name,s,g,other,expected,received,expected-received];
   }
   const r=rules.ir({gross:x,inss:y,dependents:z,other:u}),paid=fixed(v);
   a+=r.total;b+=paid;
   return [name,r.base,r.reduction,r.total,paid,r.total-paid];
  }catch(e){throw Error('Linha '+(i+1)+' · '+e.message);}
 });
 const summary=id==='invoice'?'CBS '+brl(a)+' · IBS '+brl(b)+' · '+c+(c===1?' linha com diferença entre nota e cálculo':' linhas com diferença entre nota e cálculo'):
  id==='price'?a+' acima, '+b+' abaixo e '+c+' iguais ao preço atual.':
  id==='mei'?year+' · '+(a<0?'Excesso de ':'Disponível ')+brl(Math.abs(a))+' · '+(c>b?'Projeção acima do teto.':'Projeção dentro do teto.'):
  (id==='cash'?'Estimativa ':'IR calculado ')+brl(a)+(id==='cash'?' · Devolvido ':' · Retido ')+brl(b)+' · Diferença '+brl(a-b);
 return {headers:labels[id],rows:output.map(row=>row.map((v,i)=>i?brl(v):v)),summary,raw:output};
}

function offlineTax(config,report,rules,csv){
 const $=id=>document.getElementById(id);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const host=$('fiscal-bonus'),grid=$('fiscal-grid'),out=$('fiscal-out'),hint=$('fiscal-status'),year=$('fiscal-year'),source=$('fiscal-paste');
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const max=({mei:12,cash:10,ir:12})[config.id]||200;
 function reset(){out.replaceChildren();hint.textContent='';}
 function add(values=[]){
  if(grid.childElementCount>=max){hint.textContent='Limite de '+max+' linhas.';return;}
  reset();
  const group=el('fieldset');
  config.fields.forEach((label,i)=>{
   const l=el('label',label),input=el('input');input.value=values[i]??'';input.maxLength=96;input.autocomplete='off';
   if(i||!['invoice','price'].includes(config.id))input.inputMode='decimal';
   l.append(input);group.append(l);
  });
  group.append(button('Excluir',()=>{group.remove();reset();if(!grid.childElementCount)add();}));
  grid.append(group);
 }
 function replace(rows){
  if(!rows.length||rows.length>max||rows.some(line=>line.length!==config.fields.length||line.some(c=>c.length>96))){hint.textContent='Confira o número de colunas, o tamanho dos campos e o limite de '+max+' linhas.';return;}
  grid.replaceChildren();for(const row of rows)add(row);source.value='';
 }
 $('fiscal-paste-title').textContent=config.fields.join(' · ');
 $('fiscal-fill').onclick=()=>{const data=source.value.replace(/\r/g,'').split('\n').filter(s=>s.trim());replace(data.map(s=>s.split(s.includes('\t')?'\t':';')));};
 $('fiscal-sample').onclick=()=>{if(![...grid.querySelectorAll('input')].some(f=>f.value)||confirm('Substituir os dados fiscais pelo exemplo?'))replace(config.example);};
 $('fiscal-new').onclick=()=>add();$('fiscal-reset').onclick=()=>{grid.replaceChildren();source.value='';add();};
 host.addEventListener('input',reset);
 $('fiscal-run').onclick=()=>{
  reset();
  try{
   const rows=Array.from(grid.children,g=>Array.from(g.querySelectorAll('input'),i=>i.value));
   const result=report(config.id,rows,year?.value,rules);
   const table=el('table'),frame=el('div'),body=el('tbody'),head=el('thead'),tr=el('tr');
   for(const col of result.headers)tr.append(el('th',col));
   head.append(tr);
   for(const row of result.rows){
    const line=el('tr');
    row.forEach((value,i)=>{const td=el('td',value);td.dataset.title=result.headers[i];line.append(td);});
    body.append(line);
   }
   table.append(head,body);frame.className='table';frame.append(table);
   const summary=el('p',result.summary);summary.tabIndex=-1;
   out.append(summary,button('Exportar CSV fiscal',()=>{
    const head=[...result.headers];
    if(config.id==='mei')head[0]+=' de '+year.value;
    const data=result.raw.map(row=>row.map((v,i)=>i?(v/100).toFixed(2).replace('.',','):v));
    const link=el('a'),url=URL.createObjectURL(new Blob([csv([head,...data])],{type:'text/csv;charset=utf-8'}));
    link.href=url;link.download='tamao-fiscal-'+config.id+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   }),button('Imprimir relatório fiscal',()=>{document.body.classList.add('fiscal-print');window.print();}),frame);
   summary.focus();
  }catch(e){hint.textContent=e.message;hint.focus();}
 };
 window.addEventListener('afterprint',()=>document.body.classList.remove('fiscal-print'));
 add();
}
export function fiscalEdition(slug,spreadsheet){
 const t=tools.find(item=>item.extra===slug);
 if(!t)return {script:'',markup:'',css:''};
 const config={id:t.id,...batches[t.id]};
 const script='\n;('+offlineTax.toString()+')('+JSON.stringify(config)+','+batchReport.toString()+',('+fiscalRules.toString()+')(),'+spreadsheet.toString()+');';
 const markup=`<section id="fiscal-bonus"><details><summary>Módulo fiscal · ${t.bonus}</summary><p>${config.note}</p><small>Revisão de ${review}. Simulação educativa. Confira o enquadramento antes de tomar decisões.</small>
 <div id="fiscal-controls"><div class="row"><button id="fiscal-sample">Preencher exemplo</button><button id="fiscal-reset">Limpar módulo</button>${t.id==='mei'?'<label>Ano<select id="fiscal-year"><option>2026</option><option>2027</option></select></label>':''}</div>
 <details><summary>Colar dados da planilha</summary><p id="fiscal-paste-title"></p><label>Sem cabeçalho, use tabulação ou ponto e vírgula<textarea id="fiscal-paste" rows="3" maxlength="140000" autocomplete="off" spellcheck="false"></textarea></label><button id="fiscal-fill">Substituir linhas</button></details>
 <div id="fiscal-grid"></div><div class="row"><button id="fiscal-new">Adicionar linha</button><button id="fiscal-run">Conferir e comparar</button></div><p role="alert" id="fiscal-status" tabindex="-1"></p></div><div id="fiscal-out"></div></details></section>`;
 const css=`#fiscal-bonus{border-color:#bd9539;background:#fffdf7}#fiscal-bonus summary{cursor:pointer;font-weight:750;color:#154a3c}#fiscal-bonus select{padding:10px;font:inherit}#fiscal-bonus .row{margin-block:12px}#fiscal-run{background:#064a38;color:white}#fiscal-out p{font-weight:700}#fiscal-out button{margin:4px 6px 10px 0}#fiscal-out td{overflow-wrap:anywhere}#fiscal-status{color:#932814}@media print{body:not(.fiscal-print) #fiscal-bonus,.fiscal-print #output,#fiscal-controls,#fiscal-out button{display:none}}`;
 return {script,markup,css};
}
