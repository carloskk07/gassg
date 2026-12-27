export const COMPOSER_SLUG='ferramentas/criar-pagina';
export const COMPOSER_CSS='.composer-starter{margin:14px 0;padding:15px;border-radius:14px;background:#eff7f2;border:1px solid #cde1d4}.composer-starter summary{cursor:pointer;color:#13513a;font-weight:750;line-height:1.4}.composer-starter p{font-size:.92rem;color:#375748;line-height:1.55;margin:10px 0}.composer-starter select{margin:6px 0 12px}.composer-starter button{min-height:44px}.composer-starter [role=status]:empty{display:none}.composer-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:start;margin:28px 0}.composer-grid input,.composer-grid textarea,.composer-grid select{width:100%;min-width:0;font:inherit;color:var(--ink);background:#fff;border:1px solid #9cb5ad;border-radius:10px;padding:10px}.composer-grid textarea{min-height:100px}.composer-field{margin:14px 0}.composer-block{border:1px solid var(--border);border-radius:14px;margin:14px 0;padding:14px}.composer-block legend{font-weight:700;padding:0 6px}.composer-block .actions{margin-top:8px}.composer-block button{font-size:.85rem;padding:8px 11px}.composer-preview{min-width:0;border:1px solid var(--border);border-radius:20px;padding:22px;overflow-wrap:anywhere;background:#edf5ef;color:#18352c}.composer-preview[data-theme=midnight]{background:#0e1626;color:#f9f5e9}.composer-preview[data-theme=sand]{background:#f4ede1;color:#372d24}.composer-preview[data-theme=ocean]{background:#e9f3f8;color:#12364b}.composer-preview .mini-hero{text-align:center;padding:24px 0}.composer-preview .mini-hero h3{font-size:clamp(1.7rem,4vw,2.4rem);line-height:1.15;letter-spacing:-.04em;margin:12px 0}.composer-preview .mini-tile{border:1px solid #789b8b50;background:#fff;color:#18352c;border-radius:14px;padding:16px;margin:12px 0;white-space:pre-wrap;overflow-wrap:anywhere}.composer-preview[data-theme=midnight] .mini-tile{background:#1b293d;color:#f9f5e9}.composer-preview[data-theme=sand] .mini-tile{background:#fffaf2;color:#372d24}.composer-preview[data-theme=ocean] .mini-tile{color:#12364b}.composer-preview .mini-tile h4{margin:0 0 8px;font-size:1.1rem}.composer-file{display:block;margin:14px 0}.composer-grid button:focus-visible,.composer-grid input:focus-visible,.composer-grid select:focus-visible{outline:3px solid #bc8114;outline-offset:3px}@media(max-width:760px){.composer-grid{grid-template-columns:minmax(0,1fr)}}';
export const COMPOSER_PAGE={
 slug:COMPOSER_SLUG,title:'Criar página pessoal grátis online | TAMÃO Studio',
 desc:'Monte uma página pessoal ou profissional com temas, textos e links. Visualize e baixe seu HTML ou projeto editável grátis, sem publicação automática.',
 composer:true,
 body:'<p class="kicker">TAMÃO Studio · Editor gratuito</p><h1>Crie seu site de uma página</h1><p class="lead">Comece com um modelo ou monte sua página do zero. Baixe o HTML grátis e guarde o projeto para editar depois. O editor funciona no seu dispositivo e não hospeda páginas públicas automaticamente.</p><noscript><p>Ative JavaScript para usar o editor.</p></noscript><div class="composer-grid"><section class="panel" aria-labelledby="composer-editor"><h2 id="composer-editor">Sua criação</h2><details class="composer-starter" id="page-starter"><summary>Começar com um modelo</summary><p>Escolha uma estrutura de três blocos. Você escreve o conteúdo e inclui o seu link. O título e o estilo serão mantidos.</p><label for="page-kind">Tipo de site</label><select id="page-kind"><option value="service">Serviço profissional</option><option value="portfolio">Portfólio de projetos</option><option value="class">Curso ou oficina</option><option value="event">Encontro ou evento</option></select><button id="page-apply" type="button">Usar este modelo</button><p role="status" id="page-model-status"></p></details><div class="composer-field"><label for="page-title">Nome ou título</label><input id="page-title" maxlength="90" autocomplete="off" placeholder="Seu nome, projeto ou negócio"></div><div class="composer-field"><label for="page-subtitle">Apresentação</label><textarea id="page-subtitle" maxlength="180" placeholder="Conte um pouco sobre você"></textarea></div><div class="composer-field"><label for="page-theme">Estilo visual</label><select id="page-theme"><option value="forest">Verde elegante</option><option value="midnight">Noite premium</option><option value="sand">Editorial natural</option><option value="ocean">Azul contemporâneo</option></select></div><div id="page-blocks"></div><div class="actions"><button id="page-add-text" type="button" class="secondary">+ Texto</button><button id="page-add-link" type="button" class="secondary">+ Link</button></div><p class="muted" id="page-count">0 de 8 blocos</p><div class="actions"><button id="page-export" disabled type="button">Baixar página HTML</button><button id="page-save" disabled type="button" class="secondary">Baixar projeto editável</button><button id="page-publica" disabled type="button" class="secondary">Conferir página completa</button></div><label class="composer-file" for="page-import">Abrir projeto editável salvo (.json)</label><input id="page-import" type="file" accept=".json,application/json"><p class="status" id="page-status" role="status" aria-live="polite"></p><small>Não há salvamento automático. Baixe o projeto antes de sair. Compartilhe apenas o que deseja tornar público.</small></section><aside class="panel" aria-labelledby="composer-preview-title"><h2 id="composer-preview-title">Prévia ao vivo</h2><div class="composer-preview" id="page-preview" data-theme="forest"></div><p class="muted">A prévia não abre links. O arquivo HTML baixado contém os links selecionados.</p></aside></div><section><h2>O que posso criar?</h2><p>Uma apresentação pessoal, portfólio simples, central de links ou página de um pequeno negócio. Use os blocos para organizar os conteúdos.</p><h2>Como salvar e editar depois?</h2><p>Baixe o projeto editável em JSON e abra-o novamente nesta ferramenta. O HTML pode ser aberto no navegador do computador ou celular. O arquivo baixado, por si só, não cria um endereço público.</p><h2>Como publicar o site no TAMÃO?</h2><p>Em <a href="/#studio">Minhas criações</a>, entre na sua conta e use a opção de importar projeto editável. Selecione o JSON, confira os textos e links, salve e solicite a publicação. O endereço público fica disponível após aprovação.</p><p><a href="/ferramentas/criar-cartao-digital/">Crie também um cartão digital gratuito.</a></p></section>'
};
export const COMPOSER_JS=String.raw`import {MAX_BLOCKS,validateDocument,renderDocument} from './document-v1.js';
const el=id=>document.getElementById(id);
const title=el('page-title'),subtitle=el('page-subtitle'),theme=el('page-theme'),container=el('page-blocks'),preview=el('page-preview'),status=el('page-status');
const download=el('page-export'),save=el('page-save'),publica=el('page-publica'),addText=el('page-add-text'),addLink=el('page-add-link'),load=el('page-import');
let blocks=[],nextId=1,importRevision=0,documentRevision=0;
const models={
 service:[['Serviços','Explique o que está incluído e para quem é.'],['Atendimento','Informe onde atende e como combinar o horário.'],'Solicitar orçamento'],
 portfolio:[['Projeto em destaque','Conte o desafio, sua participação e o resultado.'],['Como trabalho','Descreva o processo e como começar um projeto.'],'Conhecer outros trabalhos'],
 class:[['O que vamos aprender','Explique o que a turma vai conseguir fazer.'],['Data e materiais','Informe horário, duração, local e o que levar.'],'Consultar inscrições'],
 event:[['Quando e onde','Informe data, horário e endereço do encontro.'],['Programação','Liste as atividades na ordem prevista.'],'Confirmar presença']
};
const hints=new Map();
let originalModel='';
function applyModel(){
 const note=el('page-model-status');
 if(blocks.length&&JSON.stringify(blocks)!==originalModel){
  note.textContent='Seus blocos foram preservados. Para trocar de modelo, salve o projeto e remova os blocos atuais.';
  return;
 }
 const [a,b,label]=models[el('page-kind').value];
 hints.clear();
 blocks=[a,b].map(([heading,hint])=>{
  const id=nextId++;hints.set(id,hint);
  return {id,type:'text',heading,body:''};
 });
 blocks.push({id:nextId++,type:'link',label,url:''});
 originalModel=JSON.stringify(blocks);
 rebuild();
 note.textContent='Estrutura aplicada. Preencha os dois textos e o endereço HTTPS ou remova os blocos que não for usar.';
 if(!title.value.trim())title.focus();else container.querySelector('textarea').focus();
}
el('page-apply').addEventListener('click',applyModel);
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function message(value,error=false){status.textContent=value;status.dataset.error=String(error);}
function data(){return {version:1,theme:theme.value,title:title.value,subtitle:subtitle.value,blocks:blocks.map(({id,...b})=>b)};}
function refresh(){
 documentRevision++;
 const hero=make('div',undefined,'mini-hero');hero.append(make('h3',title.value||'Sua página'),make('p',subtitle.value||'Sua apresentação aparece aqui.'));
 preview.dataset.theme=theme.value;preview.replaceChildren(hero);
 for(const b of blocks){const tile=make('div',undefined,'mini-tile');if(b.type==='text'){if(b.heading)tile.append(make('h4',b.heading));tile.append(make('p',b.body||'Seu texto'));}else tile.append(make('strong',(b.label||'Seu link')+' ↗'));preview.append(tile);}
 el('page-count').textContent=blocks.length+' de '+MAX_BLOCKS+' blocos';addText.disabled=addLink.disabled=blocks.length>=MAX_BLOCKS;
 try{
  validateDocument(data());
  if(blocks.some(b=>hints.has(b.id)&&!b.body.trim()))throw Error('Complete ou remova os blocos do modelo que ainda estão sem texto.');
  download.disabled=save.disabled=publica.disabled=false;message('');
 }catch(e){download.disabled=save.disabled=publica.disabled=true;message(blocks.length?e.message:'',blocks.length>0);}
}
function field(parent,b,key,label,max,area=false){
 const id='block-'+b.id+'-'+key,wrap=make('div',undefined,'composer-field'),l=make('label',label),input=make(area?'textarea':'input');l.htmlFor=id;input.id=id;input.maxLength=max;input.value=b[key];if(!area)input.autocomplete='off';
 if(key==='body'&&hints.has(b.id))input.placeholder=hints.get(b.id);
 if(key==='url')input.placeholder='https://';
 input.addEventListener('input',()=>{b[key]=input.value;refresh();});wrap.append(l,input);parent.append(wrap);
}
function act(parent,label,handler,disabled=false){const btn=make('button',label,'secondary');btn.type='button';btn.disabled=disabled;btn.addEventListener('click',handler);parent.append(btn);}
function rebuild(){
 container.replaceChildren();
 blocks.forEach((b,i)=>{const f=make('fieldset',undefined,'composer-block');f.append(make('legend',(i+1)+'. '+(b.type==='text'?'Texto':'Link')));
 if(b.type==='text'){field(f,b,'heading','Título do bloco',90);field(f,b,'body','Texto',700,true);}else{field(f,b,'label','Nome do link',90);field(f,b,'url','Endereço HTTPS',500);}
 const actions=make('div',undefined,'actions');
 const focus=()=>container.querySelector('#block-'+b.id+'-'+(b.type==='text'?'heading':'label'))?.focus();
 function move(dir){[blocks[i],blocks[i+dir]]=[blocks[i+dir],blocks[i]];rebuild();focus();}
 act(actions,'Subir',()=>move(-1),i===0);act(actions,'Descer',()=>move(1),i===blocks.length-1);act(actions,'Remover',()=>{blocks.splice(i,1);rebuild();addText.focus();});f.append(actions);container.append(f);});
 refresh();
}
function add(type){if(blocks.length>=MAX_BLOCKS)return;const id=nextId++;blocks.push(type==='text'?{id,type,heading:'',body:''}:{id,type,label:'',url:''});rebuild();container.querySelector('#block-'+id+'-'+(type==='text'?'heading':'label'))?.focus();}
for(const input of [title,subtitle,theme])input.addEventListener('input',refresh);
theme.addEventListener('change',refresh);addText.addEventListener('click',()=>add('text'));addLink.addEventListener('click',()=>add('link'));
function exportFile(kind){
 if(download.disabled||save.disabled)return;
 try{const d=validateDocument(data());const content=kind==='html'?renderDocument(d):JSON.stringify(d,null,2);const blob=new Blob([content],{type:kind==='html'?'text/html;charset=utf-8':'application/json'});const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=kind==='html'?'minha-pagina-tamao.html':'projeto-tamao.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);message('Arquivo preparado.');}catch(e){message(e.message,true);}
}
download.addEventListener('click',()=>exportFile('html'));save.addEventListener('click',()=>exportFile('json'));
publica.addEventListener('click',async()=>{
 if(publica.disabled)return;
 const rev=documentRevision;
 try{const d=validateDocument(data()),{showPublicaPreview}=await import('./publica-preview-v1.js');await showPublicaPreview(document.body,d,{stillCurrent:()=>rev===documentRevision});}catch(e){message(e.message,true);}
});
load.addEventListener('change',async()=>{
 const file=load.files?.[0],rev=++importRevision,docRev=documentRevision;
 if(!file)return;
 try{if(file.size>50000)throw Error('Projeto excede 50 KB.');const raw=JSON.parse(await file.text());const d=raw?.kind==='tamao.publica'?validateDocument((await import('./publica-document-v1.js')).publicationDocument(raw).content):validateDocument(raw);if(rev!==importRevision)return;if(docRev!==documentRevision){message('O editor mudou durante a leitura. Abra o arquivo novamente.',true);return;}hints.clear();originalModel='';el('page-model-status').textContent='';title.value=d.title;subtitle.value=d.subtitle;theme.value=d.theme;blocks=d.blocks.map(b=>({id:nextId++,...b}));rebuild();message('Projeto aberto.');}catch{if(rev===importRevision)message('Arquivo inválido. O projeto atual foi preservado.',true);}finally{if(rev===importRevision)load.value='';}
});
refresh();
`;
