import {controls,el,field,form,message,resetOutput,plainPage,escapeHtml as esc,safeUrl,previewHtml} from './ui.js';
const id=Number(document.body.dataset.studioId);
const link=(label,href)=>el('a',label,{href,class:'sc-link'});
if(id===96){
 controls.append(link('Pesquisar profissionais no TAMÃO','/#professionals'),el('h3','Perfil para compartilhar'));
 const {fields,f}=form(d=>{
  const url=safeUrl(d.contact);if(!d.name.trim()||!d.service.trim())throw Error('Preencha seu nome e sua atividade.');
  const html=plainPage(d.name,'<h1>'+esc(d.name)+'</h1><h2>'+esc(d.service)+'</h2><p>'+esc(d.scope)+'</p><p>Atendimento remoto · '+esc(d.hours)+'</p><p><a href="'+esc(url)+'" rel="noreferrer">Consultar disponibilidade</a></p>');
  previewHtml(d.name,html,'perfil-servicos-remotos.html');message('Perfil pronto para enviar como arquivo.');
 },'Preparar meu perfil');
 for(const [name,label] of [['name','Nome profissional'],['service','Serviço oferecido'],['scope','O que está incluído'],['hours','Horários ou forma de agendamento'],['contact','Link para contato']])field(fields,name,label,name==='contact'?'url':name==='scope'?'textarea':'text',{required:true,maxlength:500});
 f.addEventListener('input',resetOutput);
}else{
 const options=id===99?[
 ['Consultar minhas indicações','Acesse Minha Rede com sua conta para ver os vínculos e benefícios registrados.','Abrir Minha Rede','/#refer'],
 ['Como participar','Consulte a apresentação da Rede e as condições para participar.','Conhecer a Rede','/#earn'],
 ['Consultar as regras','Leia o regulamento da Rede antes de compartilhar seu convite.','Ler regulamento','/rede-regulamento-2026-11-22.html']
 ]:[
 ['Consultar meu extrato','Na área Minha Rede, abra o extrato de benefícios por origem para conferir os registros vinculados à sua conta.','Abrir meu extrato na Rede','/#refer'],
 ['Entender o fundo','Consulte a explicação do fundo coletivo e a origem dos benefícios na página Ganhe.','Ver como funciona','/#earn'],
 ['Consultar os critérios','Veja os critérios oficiais de elegibilidade e as regras do fundo coletivo.','Ler regulamento','/rede-regulamento-2026-11-22.html']
 ];
 const menu=el('nav',null,{class:'sc-directory-actions','aria-label':'Acessos oficiais da Rede TAMÃO'});
 for(const [i,[name,hint,action,url]] of options.entries()){
  const card=el('article',null,{class:'sc-directory-card'});
  card.append(el('small',i===0?'Área da conta':'Consulta pública'),el('h3',name),el('p',hint),link(action,url));
  menu.append(card);
 }
 controls.append(menu,el('p','Não é necessário entrar na conta para consultar as regras. Seus dados individuais ficam na área Minha Rede. A disponibilidade de benefícios depende dos critérios do programa.'));
}
