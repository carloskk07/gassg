// These modules are embedded only by the authenticated package generator.
// Keep the original extra, single-file CSP, archive layout and recovery contract.
import {tools,review} from './catalog.mjs';
import {fiscalRules} from './rules.mjs';

const batches={
 annual:{fields:['Cenário','Fonte 1 (R$)','Demais fontes (R$)','IR pago (R$)','Previdência (R$)','Dependentes','Instrução do titular (R$)','Outras deduções (R$)'],example:[['Duas fontes','36000','36000','0','6480','0','0','0'],['Com deduções','36000','36000','800','6480','1','4000','5400']],
  note:'IRPF 2027. Uma simulação anual por linha para rendas comuns de 2026. Inclua somente rendimentos e IR sujeitos ao ajuste, inclusive dos dependentes. Informe todas as deduções admitidas sem repetir itens. O limite de instrução é aplicado só ao titular. Outros gastos de educação já devem respeitar R$ 3.561,50 por pessoa. Exclua 13º e rendas exclusivas ou isentas. Não cobre rendas totais acima de R$ 600 mil, incentivos ou regimes especiais. Saldo negativo indica possível restituição.'},
 nano:{fields:['Mês (1 a 12)','Corridas e entregas (R$)','Outras atividades (R$)'],example:[['1','12000','1800'],['2','10000','1200'],['3','10500','2400']],
  note:'Receita bruta de janeiro de 2027 em diante, sem pular meses. Use só transporte privado individual de passageiros e entrega de bens na segunda coluna. Neste teste, contam 25% dessas receitas e 100% das demais. Faixa anual inferior a R$ 55 mil no cenário da LC 238, sujeito ao art. 3º. Confirme ocupações permitidas e impedimentos do MEI. Não use para apurar o próprio MEI ou o IR.'},
 rent:{fields:['Código da unidade','Recebido em 2026 (R$)','Recebido em 2027 (R$)'],example:[['U1','72000','58000'],['U2','64000','60000'],['U1','12000','0'],['U3','78000','76000'],['U4','74000','85000']],
  note:'Pessoa física que explora apenas locação. Repita o mesmo código para somar recebimentos da mesma unidade. Use só sua parte da receita. Cada unidade com valor positivo conta uma vez no ano. Se houver locação sem recebimento, confira a contagem no simulador público. Referências aproximadas da cartilha da Receita em outubro de 2026, sujeitas a atualização mensal pelo IPCA. São necessários quatro imóveis e receita acima da referência. O teste de 2027 não cancela o de 2026.'},
 das:{fields:['Mês (1 a 12)','Valor da guia (R$)','Já reservado (R$)','Dias de trabalho'],example:[['3','94,15','24,15','14'],['4','94,15','100','15']],
  note:'Planejamento de 2027 com as guias do PGMEI. Use o valor da guia oficial de cada competência, com um mês por linha e de 1 a 31 dias de trabalho restantes até o pagamento. Uma sobra de reserva em um mês não quita outra guia. Não emite boleto nem realiza pagamentos.'},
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
export function batchReport(id,rows,year,rules,references=[]){
 const {brl,fixed}=rules;
 const labels={
  annual:['Cenário','Renda anual','IR completo','IR simplificado','Menor IR','Pago','Saldo','Diferença entre modelos'],
  nano:['Mês','Bruto mensal','Parcela de 25%','Outras atividades','Acumulado considerado','Projeção anual','Faixa acumulada'],
  rent:['Unidade','Receita 2026','Receita 2027','Variação'],
  das:['Mês','Guia','Reservado','Falta','Por dia'],
  invoice:['Item','Base','CBS calculada','IBS calculado','Dif. CBS','Dif. IBS'],price:['Produto','Base','CBS','IBS','Preço final','Ajuste','Margem em R$'],mei:['Mês','Receita','Acumulado','Teto','Saldo','Projeção anual'],cash:['Mês','Serviços','GLP','Outras','Estimativa','Devolvido','Diferença'],ir:['Mês','Base','Redução','IR calculado','IR retido','Diferença']};
 const limit={annual:200,rent:200,nano:12,das:12,invoice:200,price:200,mei:12,cash:10,ir:12}[id];
 if(!rows.length||rows.length>limit)throw Error('Preencha de 1 a '+limit+' linhas.');
 let a=0,b=0,c=0,total=0,start=0,previous=0;
 const units=new Map(),amount=n=>Math.floor(n/100)+','+String(n%100).padStart(2,'0');
 let output=rows.map((row,i)=>{
  try{
   if(row.some(s=>!String(s).trim()))throw Error('Preencha os campos. Use zero quando não houver valor.');
   const [name,x,y,z,u,v,w,q]=row.map(s=>String(s).trim());
   if(id==='annual'){
    const r=rules.annual({first:x,more:y,paid:z,inss:u,dependents:v,education:w,other:q});
    if(r.full.tax<r.flat.tax)a++;else if(r.full.tax>r.flat.tax)b++;else c++;
    return [name,r.gross,r.full.tax,r.flat.tax,r.best.tax,r.paid,r.balance,r.delta];
   }
   if(id==='rent'){
    const key=name.toUpperCase(),entry=units.get(key)||[name,0,0,0];
    const last=fixed(x),now=fixed(y);
    if(!last&&!now)throw Error('Informe receita em pelo menos um dos anos.');
    entry[1]+=last;entry[2]+=now;entry[3]=entry[2]-entry[1];
    units.set(key,entry);return entry;
   }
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
   if(id==='nano'&&m!==i+1)throw Error('Comece em janeiro e inclua todos os meses até a apuração.');
   if(id==='mei'&&i&&m!==previous+1)throw Error('Inclua os meses intermediários, mesmo sem receita.');
   if(!i)start=m;
   previous=m;
   if(id==='das'){
    const r=rules.das({month:m,guide:x,saved:y,days:z});
    a+=r.amount;b+=r.saved;c+=r.needed;
    return [name,r.amount,r.saved,r.needed,r.daily];
   }
   if(id==='nano'){
    const rides=fixed(x),other=fixed(y);a+=rides;b+=other;
    const r=rules.nano({rides:amount(a),ordinary:amount(b),through:m,choice:'unknown'});
    if(!r.within&&!c)c=m;
    total=r.weighted;
    return [name,rides+other,Math.floor((rides+2)/4),other,r.weighted,r.forecast,r.within?'Abaixo':'Atingida'];
   }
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
 let rentSummary='';
 if(id==='rent'){
  output=Array.from(units.values());
  rentSummary=[1,2].map(i=>{
   const n=output.filter(row=>row[i]>0).length,sum=output.reduce((s,row)=>s+row[i],0);
   const r=n?rules.rent({units:n,revenue:amount(sum),period:i===1?'previous':'current',reference:references[i-1]}):null;
   return (2025+i)+' · '+n+' un. · '+brl(sum)+(r?(r.estimate?' · aprox. ':' · limite informado com ajuste ')+brl(r.threshold)+(r.both?' · dois critérios atingidos':' · critérios não atingidos em conjunto'):'');
  }).join(' / ')+' · Linhas agrupadas pelo código de unidade — '+(rows.length-output.length)+'.';
 }
 const summary=id==='annual'?'Cenários com menor IR · Completo '+a+' · Simplificado '+b+' · Empate '+c:
  id==='rent'?rentSummary:
  id==='nano'?'Receita considerada '+brl(total)+(c?' · Referência atingida no mês '+c+'.':' · Abaixo da referência até o último mês informado.'):
  id==='das'?'Guias '+brl(a)+' · Reservado '+brl(b)+' · Falta reservar '+brl(c):
  id==='invoice'?'CBS '+brl(a)+' · IBS '+brl(b)+' · '+c+(c===1?' linha com diferença entre nota e cálculo':' linhas com diferença entre nota e cálculo'):
  id==='price'?a+' acima, '+b+' abaixo e '+c+' iguais ao preço atual.':
  id==='mei'?year+' · '+(a<0?'Excesso de ':'Disponível ')+brl(Math.abs(a))+' · '+(c>b?'Projeção acima do teto.':'Projeção dentro do teto.'):
  (id==='cash'?'Estimativa ':'IR calculado ')+brl(a)+(id==='cash'?' · Devolvido ':' · Retido ')+brl(b)+' · Diferença '+brl(a-b);
 return {headers:labels[id],rows:output.map(row=>row.map(v=>typeof v==='number'?brl(v):v)),summary,raw:output};
}

function offlineTax(config,report,rules,csv){
 const $=id=>document.getElementById(id);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const host=$('fiscal-bonus'),grid=$('fiscal-grid'),out=$('fiscal-out'),hint=$('fiscal-status'),year=$('fiscal-year'),source=$('fiscal-paste');
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const references=[...host.querySelectorAll('[data-rent-limit]')];
 const max=({mei:12,cash:10,ir:12,nano:12,das:12})[config.id]||200;
 function reset(){out.replaceChildren();hint.textContent='';}
 function add(values=[]){
  if(grid.childElementCount>=max){hint.textContent='Limite de '+max+' linhas.';return;}
  reset();
  const group=el('fieldset');
  config.fields.forEach((label,i)=>{
   const l=el('label',label),input=el('input');input.value=values[i]??'';input.maxLength=96;input.autocomplete='off';
   if(i||!['invoice','price','annual','rent'].includes(config.id))input.inputMode='decimal';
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
 $('fiscal-new').onclick=()=>add();$('fiscal-reset').onclick=()=>{grid.replaceChildren();source.value='';for(const field of references)field.value='';add();};
 host.addEventListener('input',reset);
 $('fiscal-run').onclick=()=>{
  reset();
  try{
   const rows=Array.from(grid.children,g=>Array.from(g.querySelectorAll('input'),i=>i.value));
   const result=report(config.id,rows,year?.value,rules,references.map(field=>field.value));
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
    const data=result.raw.map(row=>row.map(v=>typeof v==='number'?(v/100).toFixed(2).replace('.',','):v));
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
 ${t.id==='rent'?'<details><summary>Atualizar limites de locação</summary><p>Use o limite-base oficial sem o adicional de 20%. Deixe em branco para usar a referência aproximada de outubro de 2026.</p><div class="row"><label>Para receitas de 2026 (R$)<input data-rent-limit inputmode="decimal" maxlength="20" autocomplete="off"></label><label>Para receitas de 2027 (R$)<input data-rent-limit inputmode="decimal" maxlength="20" autocomplete="off"></label></div></details>':''}
 <details><summary>Colar dados da planilha</summary><p id="fiscal-paste-title"></p><label>Sem cabeçalho, use tabulação ou ponto e vírgula<textarea id="fiscal-paste" rows="3" maxlength="140000" autocomplete="off" spellcheck="false"></textarea></label><button id="fiscal-fill">Substituir linhas</button></details>
 <div id="fiscal-grid"></div><div class="row"><button id="fiscal-new">Adicionar linha</button><button id="fiscal-run">Conferir e comparar</button></div><p role="alert" id="fiscal-status" tabindex="-1"></p></div><div id="fiscal-out"></div></details></section>`;
 const css=`#fiscal-bonus{border-color:#bd9539;background:#fffdf7}#fiscal-bonus summary{cursor:pointer;font-weight:750;color:#154a3c}#fiscal-bonus select{padding:10px;font:inherit}#fiscal-bonus .row{margin-block:12px}#fiscal-run{background:#064a38;color:white}#fiscal-out p{font-weight:700}#fiscal-out button{margin:4px 6px 10px 0}#fiscal-out td{overflow-wrap:anywhere}#fiscal-status{color:#932814}@media print{body:not(.fiscal-print) #fiscal-bonus,.fiscal-print #output,#fiscal-controls,#fiscal-out button{display:none}}`;
 return {script,markup,css};
}
