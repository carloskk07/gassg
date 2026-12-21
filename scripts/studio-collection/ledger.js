import {controls,el,field,form,message,output,resetOutput,button,toolbar,money,cents,asDate,today,readJson,jsonFile,printResult,saveText} from './ui.js';
import {calendarGrid} from './utility.js';
const id=Number(document.body.dataset.studioId);
const date=(title='Data')=>['date',title,'date'],subject=title=>['subject',title,'text'],category=(title,opts)=>['category',title,opts||'text'];
const amount=(title='Valor (R$)')=>['amount',title,'money'],quantity=title=>['quantity',title,'integer'],notes=title=>['notes',title,'notes'];
const state=opts=>['status','Situação',opts],time=title=>['time',title,'time'];
const specs={
 50:[date('Data de publicação'),subject('Pauta'),category('Canal',['Instagram','WhatsApp','Site','E-mail','Outro']),state(['Ideia','Em produção','Agendado','Publicado']),notes('Detalhes')],
 61:[date(),time('Início'),['end','Término','time'],subject('Compromisso'),category('Pessoa ou equipe'),notes('Observações')],
 62:[subject('Nome do cliente'),['contact','Contato','text'],category('Grupo'),notes('Anotações de atendimento')],
 63:[date(),subject('Produto ou código'),category('Movimento',['Entrada','Saída']),quantity('Quantidade inteira'),notes('Referência')],
 64:[date(),subject('Item vendido'),quantity('Quantidade'),amount('Preço unitário (R$)'),category('Canal de venda')],
 65:[date(),subject('Despesa'),category('Categoria'),amount(),notes('Observações')],
 66:[date(),subject('Recebimento'),category('Fonte da receita'),amount(),notes('Observações')],
 67:[date(),subject('Serviço'),['client','Cliente','text'],['owner','Responsável','text'],amount(),state(['Aberta','Em andamento','Concluída','Cancelada']),notes('Escopo da ordem')],
 68:[date('Data prevista'),subject('Pedido ou destinatário'),['address','Endereço','text'],state(['Pendente','Em rota','Entregue','Devolvida']),notes('Instruções')],
 69:[date('Data da concessão'),subject('Cliente'),category('Benefício concedido'),state(['Disponível','Utilizado','Cancelado']),notes('Condições do benefício')],
 71:[date(),subject('Descrição'),category('Movimento',['Receita','Despesa']),amount(),notes('Observações')],
 72:[date('Vencimento'),subject('Conta'),amount(),state(['Em aberto','Paga']),notes('Observações')],
 76:[date(),subject('Veículo'),category('Tipo de gasto',['Combustível','Manutenção','Estacionamento','Pedágio','Seguro','Outro']),amount(),notes('Descrição')],
 77:[date(),subject('Atividade'),category('Destino'),amount('Custo previsto (R$)'),notes('Detalhes do roteiro')],
 78:[date(),subject('Descrição ou nome'),category('Tipo de registro',['Tarefa','Convidado','Despesa']),amount('Custo previsto (R$)'),state(['Pendente','Confirmado','Concluído']),notes('Observações')],
 79:[date(),time('Horário'),subject('Compromisso'),category('Pessoa da família'),notes('Observações')],
 80:[date('Prazo'),subject('Meta'),category('Unidade da meta'),quantity('Alvo'),['done','Quantidade alcançada','natural'],notes('Próxima etapa')]
};
const schema=specs[id],slug=document.body.dataset.studioSlug,key='tamao.studio.'+slug+'.v1';
let rows=[],editing=null,revision=0,saved=false,previousRows=null,snapshot=null,dirty=false;const nodes={};
if(id===61){
  const native=el('p','Para receber reservas de clientes pela sua página profissional, acesse a ');
  native.append(el('a','Agenda TAMÃO',{href:'/agenda/'}),document.createTextNode('. Os compromissos deste organizador são guardados separadamente.'));
  controls.append(native);
}
const {fields,f,submit}=form(addRow,'Adicionar registro');
for(const [name,label,type] of schema){
  const numeric=type==='integer'||type==='natural';
  const inputType=Array.isArray(type)?type:type==='money'?'text':type==='notes'?'textarea':numeric?'number':type;
  const opts={required:type!=='notes'};
  if(type==='date')Object.assign(opts,{value:today(),min:'1900-01-01',max:'2199-12-31'});if(numeric)Object.assign(opts,{min:type==='natural'?0:1,max:999999,step:1});
  if(type==='money')Object.assign(opts,{inputmode:'decimal',placeholder:'0,00',value:[67,77,78].includes(id)?'0,00':''});
  if(['text','notes'].includes(type))opts.maxlength=type==='notes'?1200:140;
  nodes[name]=field(fields,name,label,inputType,opts);
}
const cancelButton=button('Cancelar edição',()=>{resetForm();message('Edição cancelada.');});cancelButton.hidden=true;f.append(cancelButton);
const draft=el('div',null,{class:'sc-ledger-draft','aria-live':'polite',hidden:true});
submit.before(draft);
function preview(){
  const data=Object.fromEntries(new FormData(f));
  const lines=[data.subject.trim(),data.date&&asDate(data.date),data.time,data.category,data.status];
  if(id===63&&data.quantity)lines.push(data.quantity+' un.');
  if(id===80&&data.quantity)lines.push((data.done||'0')+' de '+data.quantity);
  if(data.amount)try{
    const value=cents(data.amount)*(id===64?Number(data.quantity):1);
    if(Number.isSafeInteger(value)&&(id!==64||Number(data.quantity)>0))lines.push((id===64?'Total da venda · ':'')+money(value));
  }catch{/* Continue typing. Validate the full amount on submit. */}
  draft.replaceChildren(el('strong',editing===null?'Prévia · ainda não adicionado':'Prévia da alteração'),el('span',lines.filter(Boolean).join(' · ')));
  draft.hidden=false;
}
f.addEventListener('input',()=>{dirty=true;preview();});
function discard(){return !dirty||confirm('Descartar os dados ainda não salvos no formulário?');}
function populate(i,asTemplate){
  if(!discard())return;
  const entry=rows[i];
  editing=asTemplate?null:i;
  for(const [k,n] of Object.entries(nodes))n.value=entry[k];
  if(asTemplate){
    if(nodes.date)nodes.date.value=today();
    if(nodes.status)nodes.status.selectedIndex=0;
    if(nodes.done)nodes.done.value='0';
  }
  submit.textContent=asTemplate?'Adicionar novo registro':'Salvar alteração';
  cancelButton.hidden=false;
  dirty=asTemplate;
  preview();
  message(asTemplate?'Confira os campos. O novo registro só entra na lista após a confirmação.':'');
  nodes.subject.focus();
}
const undo=button('Desfazer última alteração',()=>{
  if(!previousRows||!discard())return;
  rows=previousRows;
  previousRows=null;
  undo.hidden=true;
  revision++;
  resetForm();
  render();
  if(persist())message('Última alteração desfeita.');
  submit.focus({preventScroll:true});
});
undo.hidden=true;
f.after(undo);
const queryPanel=el('section',null,{class:'sc-ledger-query','aria-label':'Consultar registros'});
queryPanel.append(el('h3','Consultar registros'));
const search=field(queryPanel,'filter','Buscar nos registros','search',{maxlength:140,placeholder:'Nome, categoria ou descrição'});
const period=nodes.date?field(queryPanel,'period','Mês para consulta','month'):null;
const order=field(queryPanel,'sort','Ordenação',[['asc','Mais antigos primeiro'],['desc','Mais recentes primeiro'],['name','Nome de A a Z']]);
if(!nodes.date)order.value='name';
const clearQuery=button('Limpar filtros',()=>{search.value='';if(period)period.value='';render();});
queryPanel.append(clearQuery);controls.append(queryPanel);
const filterBox=el('details'),filterSummary=el('summary','Guardar ou recuperar meus registros');filterBox.append(filterSummary);controls.append(filterBox);
if(id===79||id===50)period.value=today().slice(0,7);
const local=el('input',null,{type:'checkbox'}),opt=el('label','Guardar neste navegador');opt.prepend(local);filterBox.append(opt,el('small','Em aparelho compartilhado, prefira baixar o arquivo. A cópia JSON permite retomar em outro dispositivo.'));
const backup=button('Baixar cópia editável',()=>jsonFile({version:1,tool:id,rows},slug+'.json'));
const picker=field(filterBox,'restore','Abrir cópia JSON','file',{accept:'.json,application/json'});
filterBox.append(backup);search.addEventListener('input',render);period?.addEventListener('input',render);order.addEventListener('change',render);
function valid(v){
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Há um registro inválido.');
  const out={};for(const [name,label,type] of schema){
    let value=v[name];if(typeof value!=='string'||value.length>(type==='notes'?1200:140))throw Error('Confira o campo '+label+'.');value=value.trim();
    if(!value&&type!=='notes')throw Error('Preencha '+label+'.');
    if(Array.isArray(type)&&!type.includes(value))throw Error('Opção inválida em '+label+'.');
    if(type==='money')cents(value);
    if(type==='date'){if(!/^((19|20|21)\d{2})-\d{2}-\d{2}$/.test(value)||new Date(value+'T12:00:00Z').toJSON()?.slice(0,10)!==value)throw Error('Data inválida.');}
    if(type==='time'&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Horário inválido.');
    if((type==='integer'||type==='natural')&&(!/^\d{1,6}$/.test(value)||type==='integer'&&+value<1))throw Error('Quantidade inválida em '+label+'.');
    out[name]=value;
  }
  if(id===61&&out.end<=out.time)throw Error('O término precisa ser posterior ao início.');
  if(id===64&&!Number.isSafeInteger(cents(out.amount)*Number(out.quantity)))throw Error('O total da venda excede a precisão suportada.');
  return out;
}
const fold=s=>s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
function validateSet(items){
  if(!Array.isArray(items)||items.length>1500)throw Error('O arquivo aceita até 1.500 registros.');
  const set=items.map(valid);
  if(id===63){const balances=new Map();for(const r of [...set].sort((a,b)=>a.date.localeCompare(b.date))){const k=fold(r.subject),n=(balances.get(k)||0)+Number(r.quantity)*(r.category==='Saída'?-1:1);if(n<0)throw Error('A saída de '+r.subject+' deixaria o estoque negativo em '+asDate(r.date)+'.');balances.set(k,n);}}
  if(id===61){const latest=new Map();for(const r of [...set].sort((a,b)=>a.time.localeCompare(b.time))){const k=r.date+'|'+fold(r.category);if((latest.get(k)||'')>r.time)throw Error('Há um compromisso que se sobrepõe para esta pessoa ou equipe.');latest.set(k,r.end);}}
  if(nodes.amount){let total=0;for(const r of set){total+=cents(r.amount)*(id===64?Number(r.quantity):1);if(!Number.isSafeInteger(total))throw Error('O total dos valores excede a precisão suportada.');}}
  return set;
}
function persist(){
  if(!saved)return true;
  try{
    if(localStorage.getItem(key)!==snapshot){
      saved=local.checked=false;
      message('A cópia local mudou em outra aba. Baixe os dados desta tela antes de recarregar. A cópia local foi preservada.',true);
      return false;
    }
    const next=JSON.stringify({version:1,tool:id,rows});
    localStorage.setItem(key,next);
    snapshot=next;
    return true;
  }catch{saved=local.checked=false;message('Os dados continuam na tela. Baixe uma cópia porque o navegador não conseguiu guardar.',true);return false;}
}
function resetForm(){
  editing=null;dirty=false;draft.hidden=true;draft.replaceChildren();f.reset();
  if(nodes.date)nodes.date.value=today();
  if(nodes.amount&&[67,77,78].includes(id))nodes.amount.value='0,00';
  submit.textContent='Adicionar registro';cancelButton.hidden=true;
}
function setRows(next){
  const validRows=validateSet(next);
  previousRows=rows;
  rows=validRows;
  undo.hidden=false;
  revision++;resetForm();render();return persist();
}
function addRow(data){const next=rows.slice();if(editing===null)next.push(data);else next[editing]=data;if(!setRows(next))return;const hiddenByFilter=(period?.value&&!data.date.startsWith(period.value))||(search.value.trim()&&!Object.values(data).some(v=>fold(v).includes(fold(search.value))));message(hiddenByFilter?'Registro salvo, mas está fora dos filtros atuais. Use Limpar filtros para encontrá-lo.':'Registro atualizado.');}
function decode(data){if(!data||data.version!==1||data.tool!==id)throw Error('Escolha uma cópia gerada por esta ferramenta.');return validateSet(data.rows);}
try{
  const copy=localStorage.getItem(key);
  if(copy){rows=decode(JSON.parse(copy));snapshot=copy;local.checked=saved=true;}
}catch{message('Não foi possível abrir a cópia local. Você pode importar seu arquivo JSON.',true);}
local.addEventListener('change',()=>{
  saved=local.checked;
  if(saved)persist();
  else try{
    if(localStorage.getItem(key)!==snapshot){message('A cópia local mudou em outra aba e foi preservada.',true);return;}
    localStorage.removeItem(key);snapshot=null;
  }catch{message('Não foi possível remover a cópia local.',true);}
});
picker.addEventListener('change',async()=>{const before=revision;try{const next=decode(await readJson(picker.files[0],4));if(before!==revision)throw Error('Os registros mudaram durante a leitura. Abra o arquivo novamente.');if((rows.length||dirty)&&!confirm('Substituir os registros e o formulário desta tela pelos dados do arquivo?'))return;if(setRows(next))message('Cópia aberta.');}catch(e){message(e.message,true);}finally{picker.value='';}});
function totals(entries){
  if(id===63){const map=new Map();for(const r of entries){const k=fold(r.subject),v=map.get(k)||{name:r.subject,n:0};v.n+=Number(r.quantity)*(r.category==='Saída'?-1:1);map.set(k,v);}return [...map.values()].map(v=>v.name+': '+v.n+' un.').join(' · ');}
  if(!nodes.amount)return '';
  const groups=new Map();let sum=0;
  for(const r of entries){let n=cents(r.amount);if(id===64)n*=Number(r.quantity);const group=r.category||r.status||'Total';groups.set(group,(groups.get(group)||0)+n);sum+=id===71&&r.category==='Despesa'?-n:n;}
  return (id===71?'Saldo: ':'Total: ')+money(sum)+(nodes.category||nodes.status?' · '+[...groups].map(([name,n])=>name+': '+money(n)).join(' · '):'');
}
// Monetary summaries are computed solely from the current filtered records.
function financialDashboard(entries){
 if(![64,65,66,71,72,76].includes(id))return null;
 const groups=new Map();let gross=0,income=0,expense=0,paid=0,pending=0,overdue=0,units=0;
 for(const r of entries){
  const value=cents(r.amount)*(id===64?Number(r.quantity):1);
  gross+=value;if(id===64)units+=Number(r.quantity);
  if(id===71){if(r.category==='Receita')income+=value;else expense+=value;}
  if(id===72){if(r.status==='Paga')paid+=value;else{pending+=value;if(r.date<today())overdue+=value;}}
  const group=r.category||r.status||'Total';groups.set(group,(groups.get(group)||0)+value);
 }
 const panel=el('section',null,{class:'sc-ledger-insights','aria-label':'Indicadores da consulta'});
 const metrics=el('div',null,{class:'sc-ledger-kpis'});
 const add=(label,value)=>{const item=el('div',null,{class:'sc-ledger-kpi'});item.append(el('small',label),el('b',value));metrics.append(item);};
 if(id===71){add('Receitas',money(income));add('Despesas',money(expense));add('Saldo',money(income-expense));}
 else if(id===72){add('Pago',money(paid));add('Em aberto',money(pending));add('Vencido (parte em aberto)',money(overdue));}
 else {add(id===64?'Total vendido':id===66?'Total recebido':'Total de despesas',money(gross));add('Valor médio por registro',money(Math.round(gross/entries.length)));if(id===64)add('Unidades vendidas',units.toLocaleString('pt-BR'));}
 panel.append(el('h3','Indicadores da consulta'),metrics,el('h4',id===72?'Distribuição por situação':'Distribuição por '+(id===64?'canal':id===66?'fonte':'categoria')));
 const bars=el('div',null,{class:'sc-ledger-bars'});
 for(const [label,value] of [...groups].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'))){
  const row=el('div',null,{class:'sc-ledger-bar'});row.append(el('span',label),el('b',money(value)),el('progress',null,{max:Math.max(1,gross),value,'aria-label':label+' · '+money(value)}));bars.append(row);
 }
 panel.append(bars,el('small','Valores calculados somente sobre os registros desta consulta. Não representam confirmação bancária.'));
 return panel;
}
function downloadConsulta(entries){
 // Prefix dangerous spreadsheet text; numeric values are generated from validated inputs.
 const quote=value=>'"'+String(value).replace(/"/g,'""')+'"';
 const textCell=value=>quote(/^[\s\u0000-\u001f]*[=+\-@]/u.test(value)?"'"+value:value);
 const currency=value=>String(Math.floor(value/100))+','+String(value%100).padStart(2,'0');
 const headers=schema.map(([,label])=>quote(label));
 if(id===64)headers.push(quote('Total da venda (R$)'));
 const lines=entries.map(r=>{
  const cells=schema.map(([name,,type])=>type==='money'?currency(cents(r[name])):type==='integer'||type==='natural'?String(Number(r[name])):textCell(r[name]));
  if(id===64)cells.push(currency(cents(r.amount)*Number(r.quantity)));
  return cells.join(';');
 });
 saveText('\ufeff'+[headers.join(';'),...lines].join('\r\n')+'\r\n',slug+'-consulta.csv','text/csv;charset=utf-8');
}
function render(){
  if(!rows.length){resetOutput();return;}
  const query=fold(search.value),filtered=rows.map((r,i)=>({r,i})).filter(({r})=>(!period?.value||r.date.startsWith(period.value))&&(!query||Object.values(r).some(v=>fold(v).includes(query))));
  const chronological=(a,b)=>(a.r.date||'').localeCompare(b.r.date||'')||(a.r.time||'').localeCompare(b.r.time||'');
  filtered.sort((a,b)=>order.value==='name'?a.r.subject.localeCompare(b.r.subject,'pt-BR',{sensitivity:'base'}):order.value==='desc'?-chronological(a,b):chronological(a,b));const entries=filtered.map(x=>x.r);
  const summary=el('section',null,{class:'sc-ledger-summary','aria-label':'Resumo da consulta'});
  summary.append(el('small','REGISTROS NESTA CONSULTA'),el('strong',filtered.length+' de '+rows.length),el('p',filtered.length+' registro(s) nesta consulta.'));
  if(query||period?.value)summary.append(el('small','Filtros ativos. Os demais registros continuam guardados.'));
  const blocks=[summary],sum=totals(entries);if(sum&&entries.length)summary.append(el('p',id===63&&(query||period?.value)?'Movimento na seleção (não é o saldo total): '+sum:sum));
  if(!entries.length){output(summary,el('p','Nenhum registro corresponde aos filtros.'),button('Mostrar todos os registros',()=>{search.value='';if(period)period.value='';render();}));return;}
  blocks.push(toolbar(button('Baixar consulta CSV',()=>downloadConsulta(entries)),button('Imprimir consulta',printResult)));
  const dashboard=financialDashboard(entries);if(dashboard)blocks.push(dashboard);
  if((id===79||id===50)&&period.value){const events={};for(const r of entries)(events[Number(r.date.slice(-2))]??=[]).push((r.time?r.time+' ':'')+r.subject+' · '+r.category);blocks.push(calendarGrid(period.value,events));}
  for(const {r,i} of filtered){const card=el('article');card.append(el('h3',r.subject));
    for(const [name,label,type] of schema)if(name!=='subject'&&r[name])card.append(el('p',label+' · '+(type==='money'?money(cents(r[name])):type==='date'?asDate(r[name]):r[name])));
    if(id===64)card.append(el('strong','Total da venda · '+money(cents(r.amount)*Number(r.quantity))));
    if(id===80){card.append(el('progress',null,{max:r.quantity,value:Math.min(+r.done,+r.quantity),'aria-label':'Progresso'}),el('p',Math.round(+r.done*100/+r.quantity)+'% · Faltam '+Math.max(0,+r.quantity-+r.done)+' '+r.category));}
    if(id===72&&r.status==='Em aberto'&&r.date<today())card.append(el('strong','Vencida'));
    const actions=toolbar(button('Editar',()=>populate(i,false)),button('Usar como modelo',()=>populate(i,true)),button('Excluir',()=>{
      if(confirm(dirty?'Excluir este registro e descartar os dados ainda não salvos no formulário?':'Excluir este registro?')&&setRows(rows.filter((_,k)=>k!==i)))message('Registro excluído. Você pode desfazer esta alteração.');
    }));
    if(id===67)actions.prepend(button('Imprimir esta ordem',()=>{card.classList.add('sc-selected-order');try{printResult();}finally{card.classList.remove('sc-selected-order');}}));
    card.append(actions);blocks.push(card);
  }
  output(...blocks);
}
render();
