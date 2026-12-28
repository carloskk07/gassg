import {present} from './present.mjs?v=3';
import {fiscalRules} from './rules.mjs?v=3';
const {brl,fixed,windowFor,goods}=fiscalRules();
const $=s=>document.querySelector(s);
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const form=$('#fiscal-form');
function productSearch(){
 const selector=$('#f-product'),lookup=$('#lookup'),options=Array.from(selector.options);
 if(!lookup)return;
 $('.market-picker').hidden=false;
 function filter(){
  const q=normalize(lookup.value),digits=q.replace(/\s/g,'');
  const matches=options.filter(option=>{
   const [name,codes]=goods[option.value];
   if(/^\d+$/.test(digits))return codes.split(', ').some(code=>{
    const prefix=code.replace(/\D/g,'');
    return prefix.startsWith(digits)||(digits.length<=8&&digits.startsWith(prefix));
   });
   return q.split(' ').every(word=>normalize(name).includes(word));
  });
  const choice=selector.value;
  selector.replaceChildren(...matches);
  if(matches.length)selector.value=matches.find(option=>option.value===choice)?.value??matches[0].value;
  selector.disabled=!matches.length;
  $('#found').textContent=!matches.length?'Nenhum exemplo encontrado. Consulte os anexos da lei antes de concluir sobre a alíquota.':
   q?matches.length+' resultado(s). Confirme o produto abaixo.':'Busque entre '+options.length+' exemplos. O número pode vir com ou sem pontos.';
 }
 lookup.oninput=filter;
 for(const b of document.querySelectorAll('[data-goods]')){
  b.hidden=false;
  b.onclick=()=>{lookup.value='';filter();selector.value=b.dataset.goods;selector.dispatchEvent(new Event('input',{bubbles:true}));$('#f-amount').focus();selector.scrollIntoView({block:'center'});};
 }
 const reset=()=>{lookup.value='';filter();selector.value=options.find(option=>option.defaultSelected)?.value??options[0].value;};
 reset();return reset;
}
function monthGrid(){
 const month=$('#f-month'),age=$('#f-age'),receipts=$('#f-receipts'),payroll=$('#f-payroll');
 const target=$('#month-rows'),alert=$('#month-error'),holder=$('#monthly-list');
 $('.history').hidden=false;
 const totals=[receipts,...(payroll?[payroll]:[])];
 function render(clear=false){
  const {period,count,dates}=windowFor(month.value,age.value);
  $('#range').textContent=count?'Some de '+period+(count===1?' (um mês)':''):'Primeira faixa · sem histórico anterior';
  holder.hidden=!count;holder.open=false;target.replaceChildren();alert.textContent='';
  for(const el of totals){
   if(clear||!count)el.value='';
   el.disabled=!count;el.closest('.field').hidden=!count;
  }
  for(const date of dates){
   const row=document.createElement('div');
   totals.forEach((el,i)=>{
    const l=document.createElement('label'),input=document.createElement('input');
    l.textContent=(i?'Folha ':'Receita ')+date+' (R$)';
    input.inputMode='decimal';input.maxLength=20;input.autocomplete='off';input.dataset.period=date;input.dataset.col=String(i);
    l.append(input);row.append(l);
   });
   target.append(row);
  }
 }
 for(const el of [month,age])el.oninput=()=>render(true);
 target.oninput=()=>{for(const el of totals)el.value='';alert.textContent='Use os totais após concluir o histórico.';};
 function discard(){for(const el of target.querySelectorAll('input'))el.value='';alert.textContent='';}
 for(const el of totals)el.oninput=discard;
 $('#apply-months').onclick=()=>{
  let active;
  try{
   const sums=totals.map(()=>0);
   for(const el of target.querySelectorAll('input')){
    active=el;
    sums[+el.dataset.col]+=fixed(el.value,(+el.dataset.col?'Folha de ':'Receita de ')+el.dataset.period);
   }
   if(sums.some(n=>n>99999999999))throw Error('O total excede o limite de entrada.');
   totals.forEach((el,i)=>{el.value=(sums[i]/100).toFixed(2).replace('.',',');});
   alert.textContent='';holder.open=false;form.dispatchEvent(new Event('input'));receipts.focus();
  }catch(e){alert.textContent=e.message;active?.focus();}
 };
 render();return ()=>render();
}
if(form){
 const resetProduct=$('#lookup')?productSearch():null;
 const resetMonths=$('#month-rows')?monthGrid():null;
 $('#submit').disabled=false;
 const fields=[...form.querySelectorAll('[data-field]')],panel=$('#answer'),note=$('#feedback');
 const example=JSON.parse(form.dataset.example);
 let demo=true,pinned=null,current=null;
 const pin=$('#pin'),comparison=$('#comparison'),marker=$('#pinned');
 const metricLabel={mei:'Saldo até o teto',annual:'Saldo do IR (a pagar − a restituir)',rent:'Receita menos referência',nano:'Receita considerada',invoice:'Acréscimo estimado'}[form.dataset.tool];
 const describe=el=>{
  if(el.tagName==='SELECT')return el.selectedOptions[0]?.textContent||'sem seleção';
  if(!el.value.trim())return 'em branco';
  return el.labels[0].textContent.includes('(R$)')?brl(fixed(el.value)):el.value.trim();
 };
 function forget(){
  pinned=null;marker.hidden=true;comparison.hidden=true;
  $('#previous').textContent='';$('#change').textContent='';$('#versus').textContent='';$('#differences').replaceChildren();
  pin.hidden=!current||!Number.isFinite(current.report.metric);
 }
 function compare(){
  comparison.hidden=!pinned;pin.hidden=!!pinned||!Number.isFinite(current.report.metric);
  if(!pinned)return;
  const a=pinned.report.metric,b=current.report.metric,delta=b-a;
  const format=x=>Number.isFinite(x)?brl(x):'a confirmar';
  $('#change').textContent=!Number.isFinite(b)?'Confirme os requisitos para comparar':delta===0?'Sem diferença no indicador':(delta>0?'Aumento de ':'Queda de ')+brl(Math.abs(delta));
  $('#versus').textContent=(metricLabel||current.report.label)+' · A '+format(a)+' → B '+format(b);
  const entries=[];
  fields.forEach((el,i)=>{
   if(pinned.values[i]===current.values[i])return;
   const li=document.createElement('li');
   li.textContent=el.labels[0].textContent+' · '+pinned.labels[i]+' → '+current.labels[i];
   entries.push(li);
  });
  $('#differences').replaceChildren(...entries);
 }
 pin.onclick=()=>{
  if(!current||!Number.isFinite(current.report.metric))return;
  pinned=current;pin.hidden=true;marker.hidden=false;
  $('#previous').textContent='Cenário A'+(pinned.demo?' (exemplo)':'')+' · '+pinned.report.label+' · '+pinned.report.value;
  marker.focus();marker.scrollIntoView({block:'center'});
 };
 $('#restore').onclick=()=>{
  resetProduct?.();fields.forEach((el,i)=>{el.value=pinned.values[i];});resetMonths?.();demo=pinned.demo;forget();if(compute())panel.focus();
 };
 $('#unpin').onclick=()=>{forget();fields[0].focus();};
 function compute(showExample=false){
  note.textContent='';
  const values=Object.fromEntries(fields.map((el,i)=>[el.dataset.field,showExample?example[i]:el.value.trim()]));
  try{
   const report=present(form.dataset.tool,values);
   $('#report-label').textContent=report.label;$('#total').textContent=report.value;
   $('#details').replaceChildren(...report.rows.map(([key,value])=>{
    const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=key;dd.textContent=value;row.append(dt,dd);return row;
   }));
   $('#explain').textContent=report.note;
   $('#flag').textContent=report.flag;$('#stamp').textContent=showExample?'Exemplo ilustrativo':demo?'Exemplo preenchido':'Sua simulação';
   current={report,demo,labels:fields.map(describe),values:fields.map(el=>el.value.trim())};
   $('#print').hidden=false;compare();
   panel.hidden=false;$('#initial').hidden=true;
   return true;
  }catch(error){
   panel.hidden=true;$('#initial').hidden=false;note.textContent=error.message;
   return false;
  }
 }
 form.addEventListener('input',()=>{demo=false;current=null;note.textContent='';panel.hidden=true;$('#initial').hidden=false;});
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(compute())panel.focus();
  else note.focus();
 });
 $('#example').onclick=()=>{
  if(!demo&&fields.some(e=>e.tagName==='INPUT'&&e.value)&&!confirm('Substituir os valores preenchidos pelo exemplo?'))return;
  resetProduct?.();fields.forEach((e,i)=>{e.value=example[i]});resetMonths?.();demo=true;
  if(compute())panel.focus();
 };
 $('#clear').onclick=()=>{resetProduct?.();form.reset();resetMonths?.();demo=false;current=null;forget();
  for(const id of ['details','total','report-label','explain','stamp','flag','copied'])$('#'+id).textContent='';note.textContent='';panel.hidden=true;$('#initial').hidden=false;fields[0].focus();};
 $('#print').onclick=()=>window.print();
 $('#copy').onclick=async()=>{
  const status=$('#copied');
  try{await navigator.clipboard.writeText(document.querySelector('link[rel="canonical"]').href);status.textContent='Link copiado sem seus valores.';}
  catch{status.textContent='Copie o endereço da página. Ele não inclui seus valores.';}
 };
 form.addEventListener('input',()=>{$('#copied').textContent='';});
 // The server renders an explicitly labelled example. Restored form fields must never inherit it.
 if(fields.some(f=>f.tagName==='INPUT'&&f.value))form.dispatchEvent(new Event('input'));
}
if($('#profiles')){
 $('#profiles').hidden=false;$('#locator').hidden=false;
 const choices=[...document.querySelectorAll('[data-profile]')],search=$('#look');
 const cards=[...document.querySelectorAll('.choose [data-audience]')];
 let selected=choices[0];
 function show(){
  let count=0;
  for(const b of choices)b.setAttribute('aria-pressed',String(b===selected));
  const profile=selected.dataset.profile,terms=normalize(search.value).split(' ').filter(w=>!['a','de','do','da','o','e','com','em','para'].includes(w));
  for(const card of cards){
   const keys=normalize(card.dataset.query+' '+card.textContent).split(' ');
   card.hidden=!!profile&&!card.dataset.audience.split(' ').includes(profile)||!terms.every(term=>keys.some(k=>k.startsWith(term)));
   if(!card.hidden)count++;
  }
  $('#hint').textContent=search.value?count+(count===1?' ferramenta encontrada':' ferramentas encontradas'):selected.dataset.hint;
  $('#no-match').hidden=!!count;
 }
 for(const b of choices)b.onclick=()=>{selected=b;show();};
 search.oninput=show;
 search.onkeydown=e=>{
  if(e.key==='Enter'&&cards.filter(c=>!c.hidden).length===1)cards.find(c=>!c.hidden).click();
 };
 $('#see-all').onclick=()=>{selected=choices[0];search.value='';show();search.focus();};show();
}
