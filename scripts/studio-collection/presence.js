import {el,field,form,message,resetOutput,button,toolbar,cents,money,asDate,safeUrl,escapeHtml as esc,plainPage,previewHtml,localImage,makeCanvas,jsonFile} from './ui.js';
import {validateDocument,MAX_BLOCKS} from '../document-v1.js';
const id=Number(document.body.dataset.studioId),slug=document.body.dataset.studioSlug;
const types={
 52:['Nome do perfil','Apresentação','Link','Título do link','Por que abrir','link'],
 53:['Nome da vitrine','Sobre a loja','Produto','Nome do produto','Descrição','item'],
 54:['Nome do catálogo','Apresentação','Item','Nome do item','Descrição','item'],
 55:['Nome do estabelecimento','Horários ou informações','Prato','Nome do prato','Ingredientes ou porção','item'],
 56:['Nome do profissional','Sobre seu trabalho','Projeto','Nome do projeto','Sua participação e resultado','work'],
 57:['Nome do evento','Sobre o evento','Atividade','Atividade da programação','Detalhes','event'],
 58:['Nome do negócio','Sua proposta','Oferta','Produto ou serviço','Condições da oferta','offer'],
 60:['Título da página','Sua apresentação','Recomendação','O que você recomenda','Seu comentário','link']
};
const [head,lead,item,title,details,mode]=types[id], entries=[];
const withPhotos=['item','work','offer'].includes(mode);
const hosting=document.getElementById('ts-publica-next');
const {fields,f}=form(render,'Gerar página');
field(fields,'title',head,'text',{required:true,maxlength:100});field(fields,'intro',lead,'textarea',{maxlength:800});
field(fields,'theme','Tema visual',[['forest','Verde TAMÃO'],['ocean','Azul profundo'],['wine','Vinho e areia']]);
field(fields,'layout','Organização da página',[['cards','Cartões em grade'],['list','Lista editorial']]);
if(mode==='event'){field(fields,'date','Data do evento','date',{required:true,min:'0001-01-01',max:'9999-12-31'});field(fields,'place','Local ou endereço da transmissão','text',{required:true,maxlength:180});}
field(fields,'contact','Link de contato '+(id===53||id===58?'':'(opcional)'),'url',{placeholder:'https://...',required:id===53||id===58});
const container=el('div');fields.append(container);
let revision=0;
const formatNote=el('aside',null,{class:'sc-page-formats','aria-label':'Formatos disponíveis'});
const summary=el('small',null,{'aria-live':'polite'});
formatNote.append(el('strong',hosting?'Opções de publicação':'Arquivo HTML e versão para a conta'),summary);
fields.append(formatNote);
function describeFormats(){
 const link=f.elements.contact.value.trim();
 const longIntro=f.elements.intro.value.length>180;
 const photos=entries.filter(r=>r.picture||r.photo?.files.length).length;
 let count=Number(Boolean(link))+Number(longIntro)+Number(mode==='event');
 for(const r of entries){
  const hasLink=Boolean(r.link?.value.trim());
  const hasDetail=Boolean(r.body.value.trim()||r.cat||r.hour);
  count+=Number(hasLink)+Number(hasDetail||!hasLink);
 }
 const extra=count-MAX_BLOCKS;
 if(hosting){
  const limit=extra>0?' Reduza '+extra+(extra===1?' bloco':' blocos')+' para usar a versão gratuita da conta.':'';
  summary.textContent=entries.length+' de 12 itens no HTML gratuito e na hospedagem opcional'+(photos?' com fotos':'')+'. Na conta gratuita, textos e links ocupam '+count+' de '+MAX_BLOCKS+' blocos.'+limit;
  return;
 }
 const guidance=extra>0?' Para solicitar a publicação, reduza '+extra+(extra===1?' bloco.':' blocos.'):' A publicação pela conta passa por aprovação.';
 const imageNote=photos?' As fotos acompanham o HTML e o projeto baixado aqui. O projeto da conta leva apenas textos e links.':'';
 summary.textContent=entries.length+' de 12 itens no HTML. Projeto da conta com '+count+' de '+MAX_BLOCKS+' blocos previstos.'+guidance+imageNote;
}
function change(){revision++;resetOutput();describeFormats();if(previewButton)previewButton.hidden=true;}
// The file picker is never the source of truth after a restore. Keep the same
// optimized JPEG for preview, HTML and later saves to avoid repeated compression.
function addPicture(row){
 const pick=row.photo,preview=el('div',null,{class:'sc-photo',hidden:true});
 const thumb=el('img',null,{alt:'Foto do item'}),title=pick.parentElement.querySelector('span');
 row.picture='';
 row.setPicture=src=>{
  row.picture=src;
  preview.hidden=!src;
  if(src)thumb.src=src;else thumb.removeAttribute('src');
  pick.parentElement.hidden=Boolean(src);
  title.textContent='Imagem (opcional)';
  pick.value='';
 };
 const remove=button('Remover foto',()=>{row.pending=null;row.setPicture('');change();});
 preview.append(thumb,button('Trocar foto',()=>pick.click()),remove);
 pick.parentElement.before(preview);
 pick.addEventListener('change',async()=>{
  const file=pick.files[0];
  if(!file)return;
  const pending=row.pending=imageData(file);
  title.textContent='Preparando foto…';
  try{
   const src=await pending;
   if(row.pending===pending)row.setPicture(src);
  }catch(e){
   if(row.pending!==pending)return;
   row.setPicture(row.picture);
   if(row.row.isConnected)message(e.message,true);
  }finally{if(row.pending===pending)row.pending=null;}
 });
}
function numberItems(){
 entries.forEach((r,i)=>{
  r.legend.textContent=item+' '+(i+1);
  if(!r.up)return;
  r.up.hidden=i===0;r.down.hidden=i===entries.length-1;
  r.up.setAttribute('aria-label','Subir '+item.toLowerCase()+' '+(i+1));
  r.down.setAttribute('aria-label','Descer '+item.toLowerCase()+' '+(i+1));
 });
}
let previewButton,saveButton;
function jumpTo(element){
 element.tabIndex=-1; element.focus({preventScroll:true});element.scrollIntoView({block:'start'});
}
function move(record,step){
 const from=entries.indexOf(record),to=from+step;
 if(!entries[to])return;
 entries.splice(from,1);entries.splice(to,0,record);
 container.insertBefore(record.row,entries[to+1]?.row||null);
 numberItems();change();record.name.focus();
}
function hasWork(){
 return entries.length>1||entries.some(r=>r.picture||r.pending)||
  [...f.querySelectorAll('input:not([type=file]),textarea,select')].some(n=>n.tagName==='SELECT'?n.selectedIndex>0:n.value.trim());
}
function projectPanel(){
 const panel=el('section',null,{class:'sc-project','aria-label':withPhotos?'Projeto com fotos':'Projeto editável'});
 const status=el('small',null,{role:'status'});
 function report(text,error=false){status.textContent=text;status.dataset.error=String(error);}
 const picker=el('input',null,{type:'file',accept:'application/json,.json',hidden:true,'aria-label':withPhotos?'Arquivo de projeto com fotos':'Arquivo de projeto'});
 const save=saveButton=button('Baixar projeto',async()=>{
  const before=revision;
  report('Preparando o arquivo…');
  try{
   const {downloadProject}=await import('./photo-project.js');
   await Promise.all(entries.map(r=>r.pending));
   if(before!==revision)throw Error('O conteúdo mudou. Baixe o projeto novamente.');
   const keys=['title','intro','theme','layout','contact'];
   if(mode==='event')keys.push('date','place');
   const page=Object.fromEntries(keys.map(k=>[k,f.elements[k].value]));
   const items=entries.map(r=>({name:r.name.value,body:r.body.value,picture:r.picture||'',
    ...(r.cat?{cat:r.cat.value,price:r.price.value}:r.hour?{hour:r.hour.value}:{link:r.link.value})}));
   await downloadProject(slug,page,items);
   report('Arquivo preparado. Para continuar, abra a cópia mais recente nesta ferramenta.');
  }catch(e){report(e.message,true);}
 });
 picker.addEventListener('change',async()=>{
  const file=picker.files[0],before=revision;
  picker.value='';
  if(!file)return;
  report(withPhotos?'Conferindo o arquivo e as fotos…':'Conferindo o arquivo…');
  try{
   const {readProject}=await import('./photo-project.js');
   const project=await readProject(file,slug);
   if(before!==revision)throw Error('O conteúdo mudou durante a leitura. Abra o projeto novamente.');
   if(hasWork()&&!confirm('Substituir o trabalho atual pelo projeto do arquivo? As alterações que você não baixou serão perdidas.')){
    report('Projeto atual mantido.');return;
   }
   entries.length=0;container.replaceChildren();
   for(const [key,value] of Object.entries(project.page))f.elements[key].value=value;
   for(const {picture,...values} of project.items){
    const r=entry();
    for(const [key,value] of Object.entries(values))r[key].value=value;
    r.setPicture?.(picture);
   }
   change();message('');
   const ready=f.checkValidity()&&project.page.title.trim()&&entries.every(r=>r.name.value.trim()&&(!r.cat||r.cat.value.trim()));
   const photos=entries.filter(r=>r.picture).length;
   report('Projeto aberto. '+entries.length+' de 12 itens'+(withPhotos?' e '+photos+(photos===1?' foto.':' fotos.'):'.')+(ready?'':' Complete os campos para gerar a página.'));
   if(ready)f.requestSubmit();
  }catch(e){report(e.message,true);}
 });
 previewButton=button('Ver prévia',()=>jumpTo(document.getElementById('sc-output')));
 previewButton.hidden=true;
 panel.append(el('strong','Continuar depois'),el('small',withPhotos?'Guarde textos e fotos otimizadas no arquivo. Abra aqui para continuar em outro aparelho.':'Guarde os dados e a ordem dos itens. Abra o arquivo aqui para continuar em outro aparelho.'),
  toolbar(save,button('Abrir projeto',()=>picker.click())),picker,status,previewButton);
 // Outside the form so opening or cancelling a file never clears the current preview.
 f.before(panel);
}
function entry(){
 if(entries.length>=12)throw Error('A página aceita até 12 itens.');
 const row=el('fieldset'),legend=el('legend',item+' '+(entries.length+1));row.append(legend);
 const name=field(row,'name',title,'text',{required:true,maxlength:100}),body=field(row,'detail',details,'textarea',{maxlength:550});
 const cat=mode==='item'?field(row,'group','Seção ou coleção','text',{required:true,maxlength:60}):null;
 const price=mode==='item'?field(row,'price','Preço (R$)','text',{inputmode:'decimal',required:true,placeholder:'0,00'}):null;
 const link=['link','work','offer'].includes(mode)?field(row,'url','Link '+(mode==='link'?'':'(opcional)'),'url',{required:mode==='link',placeholder:'https://...'}):null;
 const hour=mode==='event'?field(row,'hour','Horário','time',{required:true}):null;
 const photo=withPhotos?field(row,'photo','Imagem (opcional)','file',{accept:'image/jpeg,image/png,image/webp'}):null;
 const record={row,name,body,cat,price,link,hour,photo,legend};
 entries.push(record);container.append(row);
 const remove=button('Remover '+item.toLowerCase(),()=>{
  if(entries.length===1)throw Error('Mantenha pelo menos um item.');
  if((name.value||body.value||record.picture||record.pending||cat?.value||price?.value||link?.value||hour?.value)&&
     !confirm(record.picture?'Remover este item e sua foto do projeto?':'Remover este item do projeto?'))return;
  entries.splice(entries.indexOf(record),1);row.remove();numberItems();change();
 });
 if(photo)addPicture(record);
 record.up=button('Subir',()=>move(record,-1));
 record.down=button('Descer',()=>move(record,1));
 row.append(toolbar(record.up,record.down,remove));
 numberItems();change();
 return record;
}
projectPanel();
entry();fields.append(button('Adicionar '+item.toLowerCase(),entry));f.addEventListener('input',change);f.addEventListener('change',change);
const examples={
 52:['Meu perfil','Um espaço para encontrar meus principais links.','Conheça meu trabalho','Projetos e informações','Contato e novidades','Encontre meus canais de atendimento'],
 53:['Minha loja','Produtos selecionados para o dia a dia.','Caderno artesanal','Capa resistente, 80 folhas','Kit de organização','Itens para o escritório'],
 54:['Meu catálogo','Uma coleção de produtos para explorar.','Caneca de cerâmica','Modelo com acabamento fosco','Garrafa reutilizável','Capacidade de 500 ml'],
 55:['Cardápio da casa','Almoço e opções para todos os dias.','Prato da casa','Arroz, feijão e legumes','Salada da estação','Folhas e vegetais frescos'],
 56:['Meu portfólio','Conheça alguns projetos do meu trabalho.','Projeto editorial','Organização e identidade visual','Projeto comercial','Apresentação de produtos'],
 57:['Encontro de ideias','Uma programação para compartilhar experiências.','Abertura','Apresentação da programação','Conversa em grupo','Troca de experiências'],
 58:['Meu negócio','Conheça nossos serviços e entre em contato.','Atendimento personalizado','Informações e orçamento sob consulta','Planejamento','Organização das próximas etapas'],
 60:['Minhas recomendações','Uma seleção de referências úteis.','Material de referência','Conteúdo para consultar','Guia de organização','Ideias para a rotina']
};
const example=el('section',null,{class:'sc-presence-example'});
example.append(el('strong','Comece com um exemplo'),el('small','Preenche dois itens de demonstração, sem publicar nada. Você pode editar todos os dados.'),button('Preencher exemplo',()=>{
  const existing=hasWork()||entries.some(r=>r.photo?.files.length);
  if(existing&&!window.confirm('Substituir os campos e itens atuais pelo exemplo?'))return;
  const [name,intro,n1,d1,n2,d2]=examples[id];
  while(entries.length>1)entries.pop().row.remove();
  entry();
  for(const [key,value] of Object.entries({title:name,intro,theme:'forest',layout:'cards',contact:'https://example.org/contato',date:'2027-01-15',place:'Local a definir'})){const n=f.elements.namedItem(key);if(n)n.value=value;}
  entries.forEach((row,i)=>{row.name.value=i?n2:n1;row.body.value=i?d2:d1;if(row.cat)row.cat.value='Destaques';if(row.price)row.price.value=i?'19,90':'29,90';if(row.link)row.link.value='https://example.org/'+(i?'referencia':'projeto');if(row.hour)row.hour.value=i?'11:00':'09:00';if(row.photo){row.pending=null;row.setPicture('');}});
  change();message('');f.requestSubmit();
}));
fields.prepend(example);
async function imageData(file){const img=await localImage(file),k=Math.min(1,900/img.naturalWidth,800/img.naturalHeight),c=makeCanvas(Math.max(1,Math.round(img.naturalWidth*k)),Math.max(1,Math.round(img.naturalHeight*k)),'Imagem');const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.78);}
async function render(data){
 const rev=revision;if(!data.title.trim())throw Error('Informe um título para a página.');
 const contact=data.contact?safeUrl(data.contact):'';
 const colors={forest:'#124a36',ocean:'#153d58',wine:'#682944'};
 const intro='<header><h1>'+esc(data.title)+'</h1><p>'+esc(data.intro)+'</p>'+(mode==='event'?'<p>'+esc(asDate(data.date))+' · '+esc(data.place)+'</p>':'')+(contact?'<a rel="noreferrer" href="'+esc(contact)+'">Entrar em contato</a>':'')+'</header>';
 const groups=new Map(),blocks=[],fullItems=[];
 if(data.intro.length>180)blocks.push({type:'text',heading:'Apresentação',body:data.intro});
 if(mode==='event')blocks.push({type:'text',heading:'Data e local',body:asDate(data.date)+' · '+data.place});
 let hasPhotos=false;
 for(const r of entries){if(!r.name.value.trim())throw Error('Preencha o título de cada item.');const link=r.link?.value?safeUrl(r.link.value):'',pic=r.pending?await r.pending:r.picture||'',group=r.cat?.value.trim()||'';
   if(rev!==revision)return;
   hasPhotos ||= Boolean(pic);
   fullItems.push({name:r.name.value,body:r.body.value,picture:pic,...(r.cat?{cat:r.cat.value,price:r.price.value}:r.hour?{hour:r.hour.value}:{link})});
   const detail=[group,r.price?money(cents(r.price.value)):'',r.hour?.value,r.body.value.trim()].filter(Boolean).join('\n');
   if(detail||!link)blocks.push({type:'text',heading:r.name.value,body:detail});
   if(link)blocks.push({type:'link',label:r.name.value,url:link});
   const html='<article>'+(pic?'<img alt="'+esc(r.name.value)+'" src="'+pic+'">':'')+'<h2>'+esc(r.name.value)+'</h2>'+(r.price?'<strong>'+esc(money(cents(r.price.value)))+'</strong>':'')+(r.hour?'<strong>'+esc(r.hour.value)+'</strong>':'')+'<p>'+esc(r.body.value)+'</p>'+(link?'<a href="'+esc(link)+'" rel="noreferrer">Abrir '+esc(r.name.value)+'</a>':'')+'</article>';
   if(!groups.has(group))groups.set(group,[]);groups.get(group).push(html);
 }
 if(rev!==revision)return;
 const layout=data.layout==='list'?'list':'cards';
 const body=intro+[...groups].map(([group,items])=>'<section>'+(group?'<h2>'+esc(group)+'</h2>':'')+'<div class="studio-page-'+layout+'">'+items.join('')+'</div></section>').join('');
 const html=plainPage(data.title,body,'header{padding:28px;border-radius:16px;background:'+colors[data.theme]+';color:white}header a{color:white}article img{max-height:280px;border-radius:9px}section>h2{color:'+colors[data.theme]+'}.studio-page-cards,.studio-page-list{display:grid;gap:12px;margin-top:16px}.studio-page-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr))}.studio-page-list{grid-template-columns:minmax(0,1fr)}.studio-page-cards article,.studio-page-list article{border:1px solid #d4ded7;border-radius:14px;padding:16px;min-width:0;overflow-wrap:anywhere;background:#f8faf8}.studio-page-cards article h2,.studio-page-list article h2{margin:0 0 8px}.studio-page-cards article strong,.studio-page-list article strong{color:'+colors[data.theme]+'}');
 previewHtml(data.title,html,slug+'.html',colors[data.theme]);
 previewButton.hidden=false;
 const output=document.getElementById('sc-output');
 const result=document.getElementById('sc-result');
 result.append(toolbar(button('Salvar cópia editável',()=>{saveButton.click();jumpTo(saveButton.closest('section'));}),
  button('Voltar ao editor',()=>jumpTo(f))));
 jumpTo(output);
 if(contact)blocks.push({type:'link',label:'Entrar em contato',url:contact});
 const project={version:1,theme:data.theme==='wine'?'sand':data.theme,title:data.title,subtitle:data.intro.length<=180?data.intro:'',blocks};
 const fullPage={title:data.title,intro:data.intro,theme:data.theme,layout,contact,...(mode==='event'?{date:data.date,place:data.place}:{})};
 const fullPreview=button('Conferir página completa',async()=>{
  const {showPublicaPreview}=await import('../publica-preview-v1.js');
  await showPublicaPreview(document.body,{kind:'tamao.studio.photos',version:1,slug,page:fullPage,items:fullItems},{stillCurrent:()=>rev===revision&&fullPreview.isConnected});
 });
 const next=hosting?.content.firstElementChild.cloneNode(true);
 if(next)next.append(fullPreview);
 result.append(next||fullPreview);
 const publication=el('details');publication.append(el('summary',hosting?'Publicação gratuita de textos e links':'Obter um endereço público no TAMÃO'));
 publication.append(el('p','Baixe o projeto, abra Minhas criações e selecione Importar projeto editável. Salve e solicite a publicação. A conta recebe o endereço público quando a página for aprovada.'));
 if(hasPhotos)publication.append(el('small',hosting?'A versão gratuita da conta inclui textos e links. Para manter as fotos, baixe o HTML ou use a hospedagem opcional.':'O projeto da conta leva textos e links. As fotos acompanham o arquivo HTML. Para continuar editando com fotos, use “Baixar projeto” no início do editor.'));
 if(blocks.length>MAX_BLOCKS)publication.append(el('p','Esta página usa '+blocks.length+' blocos de texto e links. Para publicar na conta gratuita, reduza para até '+MAX_BLOCKS+'.'));
 else {
   try{const checked=validateDocument(project);publication.append(toolbar(button('Baixar projeto para Minhas criações',()=>jsonFile(checked,slug+'-studio.json')),el('a','Abrir Minhas criações',{href:'/#studio',class:'sc-link'})));}
   catch{publication.append(el('p','Para o projeto da conta, use até 90 caracteres no título e no nome de cada item, até 700 por bloco de texto e links HTTPS públicos.'));}
 }
 document.getElementById('sc-result').append(publication);
 const blob=new File([html],slug+'.html',{type:'text/html'});
 if(navigator.canShare?.({files:[blob]}))document.getElementById('sc-result').append(button('Compartilhar arquivo',async()=>{try{await navigator.share({title:data.title,files:[blob]});}catch(e){if(e.name!=='AbortError')throw e;}}));
 message('Página pronta para compartilhar ou preparar para publicação.');
}
