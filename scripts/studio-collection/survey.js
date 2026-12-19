import {controls,el,field,form,message,output,resetOutput,button,toolbar,readJson,jsonFile} from './ui.js';
import {linkFor,invitation,shareLink} from './share.js';
const id=Number(document.body.dataset.studioId),rating=id===70;
function checked(data){
 if(typeof data?.title!=='string'||!data.title.trim()||data.title.length>100||!Array.isArray(data.questions)||data.questions.length<1||data.questions.length>10||data.questions.some(q=>typeof q!=='string'||!q.trim()||q.length>160)||! /^[a-f0-9-]{36}$/i.test(data.key))throw Error('Revise o convite, o título e as perguntas (até 160 caracteres cada).');
 return data;
}
function owner(){
 const {fields,f}=form(d=>{
  const questions=d.questions.split(/\r?\n/).map(q=>q.trim()).filter(Boolean);
  const data=checked({tool:id,version:1,key:crypto.randomUUID(),title:d.title.trim(),questions});
  showOwner(data);
 },'Criar link de resposta');
 const title=field(fields,'title','Título','text',{required:true,maxlength:100});
 const questions=field(fields,'questions',rating?'Perguntas para avaliar de 1 a 5':'Perguntas abertas, uma por linha','textarea',{required:true,maxlength:1600,rows:5,placeholder:rating?'Como você avalia o atendimento?\nComo avalia a entrega?':'Qual atividade prefere?\nEm qual horário pode participar?'});
 const preview=el('section',null,{class:'sc-survey-preview','aria-label':'Prévia das perguntas'});
 function previewQuestions(){
  const list=questions.value.split(/\r?\n/).map(q=>q.trim()).filter(Boolean);
  preview.replaceChildren(el('strong','Prévia para o participante'),el('h3',title.value.trim()||'Título da pesquisa'),el('small',list.length+' de 10 perguntas'));
  if(list.length>10||list.some(q=>q.length>160))preview.append(el('p','Use até 10 perguntas de até 160 caracteres.'));
  for(const [i,q] of list.slice(0,10).entries()){
   const card=el('article');card.append(el('p',(i+1)+'. '+q));
   if(rating){const scale=el('div',null,{class:'sc-survey-scale','aria-label':'Escala de 1 a 5'});for(let n=1;n<=5;n++)scale.append(el('span',String(n)));card.append(scale,el('small','1 · Muito ruim / 5 · Excelente'));}
   else card.append(el('p','Campo de resposta aberta',{class:'sc-survey-placeholder'}));
   preview.append(card);
  }
  if(!list.length)preview.append(el('p','Adicione suas perguntas para conferir como serão apresentadas.'));
 }
 const sample=button('Preencher exemplo',()=>{
  if((title.value.trim()||questions.value.trim())&&!confirm('Substituir o título e as perguntas atuais?'))return;
  title.value=rating?'Avaliação de atendimento':'Preferências dos participantes';
  questions.value=rating?'Como você avalia o atendimento?\nComo avalia a clareza das informações?':'Qual atividade você prefere?\nQual horário é mais adequado?';
  f.dispatchEvent(new Event('input',{bubbles:true}));
 });
 fields.prepend(sample);fields.append(preview);previewQuestions();f.addEventListener('input',previewQuestions);
 controls.append(el('p','O convite contém as perguntas. Cada participante baixa a resposta e a devolve a você. Guarde o projeto para reunir os arquivos depois.'));
 const project=field(controls,'project','Retomar projeto da pesquisa','file',{accept:'.json,application/json'});
 project.addEventListener('change',async()=>{try{const p=await readJson(project.files[0]);if(p.kind!=='projeto'||p.tool!==id||p.version!==1)throw Error('Selecione um projeto desta ferramenta.');showOwner(checked(p));}catch(e){message(e.message,true);}finally{project.value='';}});
 f.addEventListener('input',resetOutput);
}
function showOwner(data){
 const entries=new Map(),info=el('div'),importer=el('div'),pick=field(importer,'answers','Importar respostas recebidas','file',{multiple:true,accept:'.json,application/json'});const action=toolbar(button('Guardar projeto',()=>jsonFile({...data,kind:'projeto'},'projeto-'+data.key+'.json')),button('Exportar respostas reunidas',()=>jsonFile({title:data.title,questions:data.questions,respostas:[...entries.values()]},'respostas-'+data.key+'.json')));
 function summary(){
  const total=el('section',null,{class:'sc-survey-summary'});total.append(el('small','RESPOSTAS IMPORTADAS'),el('h3',entries.size+' resposta(s)'),el('p',entries.size?'Resultados dos arquivos recebidos.':'Nenhuma resposta importada. Envie o convite e importe os arquivos devolvidos.'));
  info.replaceChildren(total);
  data.questions.forEach((q,i)=>{
   const values=[...entries.values()].map(a=>a.values[i]),box=el('article');box.append(el('strong',q));
   if(rating&&values.length){
    box.append(el('p','Média: '+(values.reduce((n,x)=>n+Number(x),0)/values.length).toLocaleString('pt-BR',{maximumFractionDigits:2})+' / 5'));
    const chart=el('div',null,{class:'sc-survey-distribution','aria-label':'Distribuição das avaliações'});
    for(let n=5;n>=1;n--){const count=values.filter(v=>Number(v)===n).length;const row=el('div',null,{class:'sc-survey-bar'});row.append(el('span',n+' / 5'),el('strong',count+' · '+(100*count/values.length).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'),el('progress',null,{value:count,max:values.length,'aria-label':'Nota '+n+': '+count+' respostas'}));chart.append(row);}
    box.append(chart);
   }else values.forEach(v=>box.append(el('p',v)));
   info.append(box);
  });
 }
 pick.addEventListener('change',async()=>{pick.disabled=true;try{const incoming=[];if(pick.files.length>100)throw Error('Importe até 100 arquivos por vez.');for(const file of pick.files){const a=await readJson(file,1);if(a.kind!=='resposta'||a.version!==1||a.key!==data.key||a.tool!==id||! /^[a-f0-9-]{36}$/i.test(a.response)||!Array.isArray(a.values)||a.values.length!==data.questions.length||a.values.some(v=>typeof v!=='string'||!v.trim()||v.length>1500||(rating&&!/^[1-5]$/.test(v))))throw Error('“'+file.name+'” não é uma resposta válida deste convite.');incoming.push(a);}
 for(const a of incoming)entries.set(a.response,a);summary();message('Respostas importadas. Arquivos repetidos contam uma única vez.');}catch(e){message(e.message,true);}finally{pick.disabled=false;pick.value='';}});
 summary();output(el('h3',data.title),shareLink(linkFor({version:1,tool:id,key:data.key,title:data.title,questions:data.questions})),action,importer,info);message('Convite pronto.');
}
function response(data){
 checked(data);controls.append(el('h3',data.title),el('p','Perguntas de quem enviou o convite. Você decide a quem entregar o arquivo de resposta. Evite incluir senhas e dados sensíveis.'));
 const responseId=crypto.randomUUID();const {fields}=form(d=>{const values=data.questions.map((q,i)=>d['q'+i].trim());if(values.some(v=>!v))throw Error('Responda a todas as perguntas.');const record={kind:'resposta',version:1,tool:id,key:data.key,response:responseId,values};output(el('p','Baixe o arquivo e envie-o à pessoa que compartilhou a pesquisa.'),button('Baixar minha resposta',()=>jsonFile(record,'resposta-'+responseId+'.json'),true));message('Resposta preparada.');},'Preparar minha resposta');
 data.questions.forEach((q,i)=>field(fields,'q'+i,q,rating?[['','Selecione'],['1','1 · Muito ruim'],'2','3','4',['5','5 · Excelente']]:'textarea',{required:true,maxlength:1500}));
 controls.addEventListener('input',resetOutput);
}
function openSurvey(){controls.replaceChildren();resetOutput();message('');try{const data=invitation();if(data)response(data);else owner();}catch(e){message(e.message,true);controls.append(el('a','Criar novo convite',{href:location.pathname}));}}
openSurvey();window.addEventListener('hashchange',openSurvey);
