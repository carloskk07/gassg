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
const {fields,f}=form(render,'Gerar página');
field(fields,'title',head,'text',{required:true,maxlength:100});field(fields,'intro',lead,'textarea',{maxlength:800});
field(fields,'theme','Tema visual',[['forest','Verde TAMÃO'],['ocean','Azul profundo'],['wine','Vinho e areia']]);
field(fields,'layout','Organização da página',[['cards','Cartões em grade'],['list','Lista editorial']]);
if(mode==='event'){field(fields,'date','Data do evento','date',{required:true});field(fields,'place','Local ou endereço da transmissão','text',{required:true,maxlength:180});}
field(fields,'contact','Link de contato '+(id===53||id===58?'':'(opcional)'),'url',{placeholder:'https://...',required:id===53||id===58});
const container=el('div');fields.append(container);
let revision=0;
const formatNote=el('aside',null,{class:'sc-page-formats','aria-label':'Formatos disponíveis'});
const summary=el('small',null,{'aria-live':'polite'});
formatNote.append(el('strong','Arquivo HTML e versão para a conta'),summary);
fields.append(formatNote);
function describeFormats(){
 const link=f.elements.contact.value.trim();
 const longIntro=f.elements.intro.value.length>180;
 const photos=entries.filter(r=>r.photo?.files.length).length;
 let count=Number(Boolean(link))+Number(longIntro)+Number(mode==='event');
 for(const r of entries){
  const hasLink=Boolean(r.link?.value.trim());
  const hasDetail=Boolean(r.body.value.trim()||r.cat||r.hour);
  count+=Number(hasLink)+Number(hasDetail||!hasLink);
 }
 const extra=count-MAX_BLOCKS;
 const guidance=extra>0?' Para solicitar a publicação, reduza '+extra+(extra===1?' bloco.':' blocos.'):' A publicação pela conta passa por aprovação.';
 const imageNote=photos?' As fotos ficam no HTML. O projeto da conta leva apenas textos e links.':'';
 summary.textContent=entries.length+' de 12 itens no HTML. Projeto da conta com '+count+' de '+MAX_BLOCKS+' blocos previstos.'+guidance+imageNote;
}
function change(){revision++;resetOutput();describeFormats();}
function entry(){
 if(entries.length>=12)throw Error('A página aceita até 12 itens.');
 const row=el('fieldset'),legend=el('legend',item+' '+(entries.length+1));row.append(legend);
 const name=field(row,'name',title,'text',{required:true,maxlength:100}),body=field(row,'detail',details,'textarea',{maxlength:550});
 const cat=mode==='item'?field(row,'group','Seção ou coleção','text',{required:true,maxlength:60}):null;
 const price=mode==='item'?field(row,'price','Preço (R$)','text',{inputmode:'decimal',required:true,placeholder:'0,00'}):null;
 const link=['link','work','offer'].includes(mode)?field(row,'url','Link '+(mode==='link'?'':'(opcional)'),'url',{required:mode==='link',placeholder:'https://...'}):null;
 const hour=mode==='event'?field(row,'hour','Horário','time',{required:true}):null;
 const photo=['item','work','offer'].includes(mode)?field(row,'photo','Imagem (opcional)','file',{accept:'image/jpeg,image/png,image/webp'}):null;
 const record={row,name,body,cat,price,link,hour,photo,legend};entries.push(record);container.append(row);row.append(button('Remover '+item.toLowerCase(),()=>{if(entries.length===1)throw Error('Mantenha pelo menos um item.');entries.splice(entries.indexOf(record),1);row.remove();entries.forEach((r,i)=>r.legend.textContent=item+' '+(i+1));change();}));change();
}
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
  const existing=Array.from(f.querySelectorAll('input:not([type=color]),textarea')).some(n=>n.type==='file'?n.files.length:n.value.trim());
  if(existing&&!window.confirm('Substituir os campos e itens atuais pelo exemplo?'))return;
  const [name,intro,n1,d1,n2,d2]=examples[id];
  while(entries.length>1)entries.pop().row.remove();
  entry();
  for(const [key,value] of Object.entries({title:name,intro,theme:'forest',layout:'cards',contact:'https://example.org/contato',date:'2027-01-15',place:'Local a definir'})){const n=f.elements.namedItem(key);if(n)n.value=value;}
  entries.forEach((row,i)=>{row.name.value=i?n2:n1;row.body.value=i?d2:d1;if(row.cat)row.cat.value='Destaques';if(row.price)row.price.value=i?'19,90':'29,90';if(row.link)row.link.value='https://example.org/'+(i?'referencia':'projeto');if(row.hour)row.hour.value=i?'11:00':'09:00';if(row.photo)row.photo.value='';});
  change();message('');f.requestSubmit();
}));
fields.prepend(example);
async function imageData(file){const img=await localImage(file),k=Math.min(1,900/img.naturalWidth,800/img.naturalHeight),c=makeCanvas(Math.max(1,Math.round(img.naturalWidth*k)),Math.max(1,Math.round(img.naturalHeight*k)),'Imagem');const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.78);}
async function render(data){
 const rev=revision;if(!data.title.trim())throw Error('Informe um título para a página.');
 const contact=data.contact?safeUrl(data.contact):'';
 const colors={forest:'#124a36',ocean:'#153d58',wine:'#682944'};
 const intro='<header><h1>'+esc(data.title)+'</h1><p>'+esc(data.intro)+'</p>'+(mode==='event'?'<p>'+esc(asDate(data.date))+' · '+esc(data.place)+'</p>':'')+(contact?'<a rel="noreferrer" href="'+esc(contact)+'">Entrar em contato</a>':'')+'</header>';
 const groups=new Map(),blocks=[];
 if(data.intro.length>180)blocks.push({type:'text',heading:'Apresentação',body:data.intro});
 if(mode==='event')blocks.push({type:'text',heading:'Data e local',body:asDate(data.date)+' · '+data.place});
 let hasPhotos=false;
 for(const r of entries){if(!r.name.value.trim())throw Error('Preencha o título de cada item.');const link=r.link?.value?safeUrl(r.link.value):'',pic=r.photo?.files[0]?await imageData(r.photo.files[0]):'',group=r.cat?.value.trim()||'';
   if(rev!==revision)return;
   hasPhotos ||= Boolean(pic);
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
 if(contact)blocks.push({type:'link',label:'Entrar em contato',url:contact});
 const project={version:1,theme:data.theme==='wine'?'sand':data.theme,title:data.title,subtitle:data.intro.length<=180?data.intro:'',blocks};
 const publication=el('details');publication.append(el('summary','Obter um endereço público no TAMÃO'));
 publication.append(el('p','Baixe o projeto, abra Minhas criações e selecione Importar projeto editável. Salve e solicite a publicação. A conta recebe o endereço público quando a página for aprovada.'));
 if(hasPhotos)publication.append(el('small','O projeto da conta leva textos e links. As fotos acompanham o arquivo HTML.'));
 if(blocks.length>MAX_BLOCKS)publication.append(el('p','Esta página usa '+blocks.length+' blocos de texto e links. Para publicar na conta, reduza para até '+MAX_BLOCKS+'.'));
 else {
   try{const checked=validateDocument(project);publication.append(toolbar(button('Baixar projeto para Minhas criações',()=>jsonFile(checked,slug+'-studio.json')),el('a','Abrir Minhas criações',{href:'/#studio',class:'sc-link'})));}
   catch{publication.append(el('p','Para o projeto da conta, use até 90 caracteres no título e no nome de cada item, até 700 por bloco de texto e links HTTPS públicos.'));}
 }
 document.getElementById('sc-result').append(publication);
 const blob=new File([html],slug+'.html',{type:'text/html'});
 if(navigator.canShare?.({files:[blob]}))document.getElementById('sc-result').append(button('Compartilhar arquivo',async()=>{try{await navigator.share({title:data.title,files:[blob]});}catch(e){if(e.name!=='AbortError')throw e;}}));
 message('Página pronta para compartilhar ou preparar para publicação.');
}
