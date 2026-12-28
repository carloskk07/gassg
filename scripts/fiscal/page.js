import {present} from './present.mjs';
const $=s=>document.querySelector(s);
const form=$('#fiscal-form');
if(form){
 $('#submit').disabled=false;
 const fields=[...form.querySelectorAll('[data-field]')],panel=$('#answer'),note=$('#feedback');
 const example=JSON.parse(form.dataset.example);
 let demo=true;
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
   panel.hidden=false;$('#initial').hidden=true;
   return true;
  }catch(error){
   panel.hidden=true;$('#initial').hidden=false;note.textContent=error.message;
   return false;
  }
 }
 form.addEventListener('input',()=>{demo=false;note.textContent='';panel.hidden=true;$('#initial').hidden=false;});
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
 $('#clear').onclick=()=>{form.reset();demo=false;note.textContent='';panel.hidden=true;$('#initial').hidden=false;fields[0].focus();};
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
