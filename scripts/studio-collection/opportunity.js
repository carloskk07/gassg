import {controls,el,field,form,message,output,resetOutput,button,toolbar,cents,money,asDate,today,saveText,readJson,jsonFile} from './ui.js';
import {linkFor,invitation,shareLink} from './share.js';
const id=Number(document.body.dataset.studioId),task=id===97;
const slots=[['title',task?'Trabalho a realizar':'Título da chamada',100],['issuer','Pessoa ou organização responsável',110],['description',task?'Escopo e entrega esperada':'Material ou contribuição solicitada',750],['criteria','Critérios de participação e seleção',550]];
function validate(d){
 for(const [k,,n] of slots)if(typeof d[k]!=='string'||!d[k].trim()||d[k].length>n)throw Error('Confira os dados da chamada.');
 if(typeof d.email!=='string'||d.email.length>150||!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(d.email))throw Error('Use um e-mail de contato válido.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d.closes)||new Date(d.closes+'T12:00:00Z').toJSON()?.slice(0,10)!==d.closes)throw Error('Informe um prazo válido.');
 if(typeof d.pay!=='string'||cents(d.pay)<=0)throw Error('Informe a remuneração oferecida.');
 return d;
}
function detail(d){
 const article=el('article');article.append(el('h3',d.title),el('p','Responsável · '+d.issuer),el('p',d.description),el('h4','Critérios e entrega'),el('p',d.criteria),el('strong','Remuneração informada · '+money(cents(d.pay))),el('p','Recebe propostas até '+asDate(d.closes)),el('p','Contato do responsável · '+d.email));return article;
}
function author(){
 controls.append(el('p','Crie um convite e envie a quem pode participar. Para consultar uma chamada recebida, abra o link enviado pelo responsável. As propostas seguem diretamente para o contato indicado.'));
 const {fields,f}=form(d=>{const data=validate({...d,version:1,tool:id});if(data.closes<today())throw Error('Escolha um prazo que ainda esteja aberto.');const url=linkFor(data);output(detail(data),shareLink(url));message('Convite pronto para compartilhar.');},'Criar chamada por convite');
 for(const [k,label,n] of slots)field(fields,k,label,n>150?'textarea':'text',{required:true,maxlength:n});
 field(fields,'pay','Remuneração total oferecida (R$)','text',{required:true,inputmode:'decimal',placeholder:'150,00'});field(fields,'closes','Prazo final','date',{required:true,min:today()});
 field(fields,'email','E-mail público para propostas','email',{required:true,maxlength:150,hint:'As pessoas que receberem o link poderão ver este endereço.'});f.addEventListener('input',resetOutput);
}
function applicant(data){
 const d=validate(data);controls.append(el('p','Convite criado pelo responsável abaixo. Confira os dados e as condições com ele.'),detail(d));
 if(d.closes<today()){message('O prazo desta chamada terminou.');return;}
 const {fields,f}=form(v=>{
  if(d.closes<today())throw Error('O prazo desta chamada terminou.');if(!v.name.trim()||!v.proposal.trim())throw Error('Preencha os dados da proposta.');
  const text='Chamada: '+d.title+'\nNome: '+v.name+'\n\n'+v.proposal+'\n\nEntrega prevista: '+asDate(v.date);
  const mail='mailto:'+d.email+'?subject='+encodeURIComponent('Proposta · '+d.title)+'&body='+encodeURIComponent(text);
  output(el('p',text,{class:'sc-text'}),toolbar(el('a','Abrir e-mail para revisar e enviar',{class:'sc-link',href:mail}),button('Baixar proposta em TXT',()=>saveText(text,'proposta.txt'))));message('Proposta pronta para sua revisão. O envio é feito no seu e-mail.');
 },'Preparar candidatura');
 field(fields,'name','Seu nome','text',{required:true,maxlength:120});field(fields,'proposal','Como você atende aos critérios?','textarea',{required:true,maxlength:900});field(fields,'date','Entrega prevista','date',{required:true,min:today()});f.addEventListener('input',resetOutput);
}
function openCall(){controls.replaceChildren();resetOutput();message('');try{const data=invitation();if(data)applicant(data);else author();}catch(e){message(e.message,true);controls.append(el('a','Abrir a central',{href:location.pathname}));}}
openCall();window.addEventListener('hashchange',openCall);
