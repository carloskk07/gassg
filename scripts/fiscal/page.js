import {present} from './present.mjs?v=2';
import {fiscalRules} from './rules.mjs?v=2';
const {brl,fixed}=fiscalRules();
const $=s=>document.querySelector(s);
const form=$('#fiscal-form');
if(form){
 $('#submit').disabled=false;
 const fields=[...form.querySelectorAll('[data-field]')],panel=$('#answer'),note=$('#feedback');
 const example=JSON.parse(form.dataset.example);
 let demo=true,pinned=null,current=null;
 const pin=$('#pin'),comparison=$('#comparison'),marker=$('#pinned');
 const metricLabel={mei:'Saldo até o teto',annual:'Saldo do IR (a pagar − a restituir)',rent:'Receita menos referência',nano:'Receita considerada',invoice:'Acréscimo estimado'}[form.dataset.tool];
 const describe=el=>{
  if(el.tagName==='SELECT')return el.selectedOptions[0].textContent;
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
  fields.forEach((el,i)=>{el.value=pinned.values[i];});demo=pinned.demo;forget();if(compute())panel.focus();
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
  fields.forEach((e,i)=>{e.value=example[i]});demo=true;
  if(compute())panel.focus();
 };
 $('#clear').onclick=()=>{form.reset();demo=false;current=null;forget();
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
if($('#profiles'))$('#profiles').hidden=false;
const choices=[...document.querySelectorAll('[data-profile]')];
for(const button of choices){
 button.addEventListener('click',()=>{
  for(const b of choices)b.setAttribute('aria-pressed',String(b===button));
  const filter=button.dataset.profile;
  for(const a of document.querySelectorAll('[data-audience]'))a.hidden=!!filter&&!a.dataset.audience.split(' ').includes(filter);
  $('#hint').textContent=button.dataset.hint;
 });
}
