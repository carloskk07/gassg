// Only the customer build uses this module. Never ship the generators, test
// data, pricing rules, contracts or account identifiers in the public pages.
import fs from 'node:fs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from './studio-specialized-kits-candidate-v1.mjs';
import {publicStudioStoreIndex,studioProductOnQualityHold} from './build-studio-store-index-v1.mjs';
import {previewFor} from './studio-showcase-preview-v1.mjs';

const css=fs.readFileSync(new URL('./studio-showcase-v1.css',import.meta.url),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=cents=>'R$ '+(cents/100).toFixed(2).replace('.',',');
const names={extra:'Extra',planner:'Planejador',suite:'Suíte'};
const jewel='<span class="tp-jewel" aria-hidden="true"><svg width="27" height="27" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="m4 9 7 6 5-10 5 10 7-6-3 14H7L4 9ZM9 27h14"/><path d="M16 16v3"/></svg></span>';
const arrow='<span class="tp-arrow" aria-hidden="true"></span>';
function action(p,live,next=false){
 const href=live?'/?pacote='+p.key+'#studio':'/?tamao_help=cliente&amp;modulo=studio&amp;studio_interesse='+p.key+'#contact';
 const label=live?'Comprar por '+money(p.cents):'Quero comprar na abertura';
 return '<a class="tp-go'+(next?' tp-next':'')+'" href="'+href+'" target="_blank" rel="nofollow noopener noreferrer" referrerpolicy="no-referrer" aria-label="'+label+' · '+names[p.kind]+' '+esc(p.title)+' (abre em outra aba)">'+label+' <span aria-hidden="true">↗</span></a>';
}
function terms(live){
 return live?'Pix único · Sem assinatura':
  'Vendas em breve · Contato sem cobrança.';
}
function summary(title,subtitle,price,button){
 return '<summary>'+jewel+'<span class="tp-copy"><span class="tp-label">Studio Premium</span>'+
   '<strong>'+esc(title)+'</strong><span class="tp-sub">'+esc(subtitle)+'</span></span>'+
   '<span class="tp-price">'+price+'</span><span class="tp-more"><span>'+button+'</span>'+arrow+'</span></summary>';
}
// Explicit column contracts: never compare different units or totals with components.
function sampleChart(slug,headers,rows){
 const configs={
  'calcular-churrasco':['Pessoas','Custo total','Custo total por grupo',' pessoas'],
  'calcular-combustivel':['Trajeto','Total','Custo total por trajeto',''],
  'calcular-consumo-gas':['Aparelho','Custo proporcional','Custo mensal por aparelho',''],
  'calcular-ponto-equilibrio':['Produto','Para a meta (un.)','Unidades necessárias para a meta',''],
  'calcular-consumo-energia-eletrica':['Equipamento','kWh','Consumo mensal por equipamento','']
 };
 const config=configs[slug];
 if(!config||!headers||!rows||rows.length<2||rows.length>3)return '';
 const [label,metric,title,suffix]=config;
 const li=headers.indexOf(label),vi=headers.indexOf(metric);
 if(li<0||vi<0)return '';
 if(metric==='kWh')rows=rows.filter(row=>row[li]!=='Total mensal');
 if(rows.length<2)return '';
 const values=rows.map(row=>{
  const raw=String(row[vi]).trim();
  if(metric==='Para a meta (un.)')return /^\d+$/.test(raw)?Number(raw):NaN;
  if(metric==='kWh')return /^[\d.]+(?:,\d+)?$/.test(raw)?Number(raw.replaceAll('.','').replace(',','.')):NaN;
  if(!/^R\$\s*[\d.]+,\d{2}$/.test(raw))return NaN;
  return Number(raw.replace(/R\$\s*/,'').replaceAll('.','').replace(',','.'));
 });
 if(values.some(v=>!Number.isFinite(v)||v<0)||Math.max(...values)<=0)return '';
 const max=Math.max(...values);
 return '<figure class="tp-sample-chart"><figcaption>'+esc(title)+' · exemplo calculado</figcaption>'+
 rows.map((row,i)=>'<div class="tp-chart-row"><span>'+esc(String(row[li])+suffix)+'</span><strong>'+esc(String(row[vi]))+'</strong><span class="tp-chart-track" aria-hidden="true"><span style="width:'+((values[i]/max)*100).toFixed(2)+'%"></span></span></div>').join('')+'</figure>';
}
function extra(p,live){
 const {benefit,headline,fields,headers,rows,formats,note,caption,document}=previewFor(p.slug);
 const tags=values=>'<ul>'+[...new Set(values)].map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>';
 const line=(values,tag)=>'<tr>'+values.map(v=>'<'+tag+'>'+esc(v)+'</'+tag+'>').join('')+'</tr>';
 const sampleLabel='<span class="tp-sample-label">Amostra calculada · dados de exemplo</span>';
 const renderDoc=(model,style=0,editable=false)=>'<figure class="tp-document tp-document-style-'+style+'"><figcaption>Amostra de conteúdo · '+['Clássico','Contemporâneo','Destaque'][style]+'</figcaption><div class="tp-document-paper"><header><small'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(document.brand.toUpperCase())+'</small><h3'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(model[0])+'</h3><strong'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(document.topic)+'</strong><p'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(document.recipient)+'</p></header><hr><p'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(model[1])+'</p>'+document.body.map(v=>'<p'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(v)+'</p>').join('')+'<hr><h4'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(model[2])+'</h4><p'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(document.closing)+'</p><strong'+(editable?' contenteditable="plaintext-only" spellcheck="true" aria-label="Editar texto da amostra"':'')+'>'+esc(document.brand)+'</strong></div></figure>';
 const doc=document?renderDoc(document.model)+(document.models||[]).slice(1).map((model,i)=>'<section class="tp-model-option" aria-label="'+esc(model[0])+'">'+renderDoc(model,1+i%2)+'</section>').join(''):'';
 const editor=document?'<section class="tp-doc-editor"><h3>Experimente os estilos</h3><p>Prévia ilustrativa: escolha o acabamento de cada modelo. Clique nos textos para experimentar seu conteúdo. As alterações não são salvas nem enviadas. A edição completa está no arquivo do pacote.</p>'+[document.model,...(document.models||[]).slice(1)].map((model,i)=>'<div class="tp-doc-switch"><p><strong>'+esc(model[0])+'</strong></p>'+['Clássico','Contemporâneo','Destaque'].map((name,j)=>'<label><input type="radio" name="tp-doc-'+i+'" value="'+j+'"'+(j===0?' checked':'')+'>'+name+'</label>').join('')+renderDoc(model,0,true)+'</div>').join('')+'</section>':'';
 const output=headers?
  sampleLabel+sampleChart(p.slug,headers,rows)+
  '<div class="tp-sample-scroll" tabindex="0" role="region" aria-label="Tabela de exemplo"><table><caption>'+esc(caption||'Exemplo de resultado')+'</caption><thead>'+line(headers,'th')+'</thead><tbody>'+
  rows.map(row=>line(row,'td')).join('')+'</tbody></table></div>':
  editor+(formats.length?'<h3>Formatos incluídos</h3><div class="tp-format-list">'+tags(formats)+'</div>':'')+'<p>'+esc(note)+'</p>';
 const card='<section id="studio-premium" class="tp-box tp-extra" aria-labelledby="tp-title" data-nosnippet>'+
  '<div class="tp-head">'+jewel+'<div class="tp-copy"><span class="tp-label">Studio Premium</span>'+
  '<h2 id="tp-title">'+esc(p.title)+'</h2></div>'+
  '<div class="tp-buy">'+action(p,live)+'<small>'+(live?'':money(p.cents)+' · ')+terms(live)+'</small></div></div>'+
  '<div class="tp-options"><a href="#usar-gratis">Usar grátis ↓</a></div>'+
  '<details id="tp-preview"><summary>Ver por dentro '+arrow+'</summary>'+
  '<div class="tp-body"><div class="tp-preview tp-luxury-preview" data-preview-kind="'+(headers?'calculated':document?'document':'formats')+'"><p class="tp-benefit">'+esc(benefit)+'</p><div class="tp-luxury-stage"><div class="tp-luxury-stage-label">'+(headers?'Resultado de exemplo':document?'Experimente o documento':'Conteúdo do pacote')+'</div>'+output+'</div>'+
  '<h3>O que você personaliza</h3>'+tags(fields)+'</div>'+
  '<div class="tp-choice"><h3>Como funciona</h3>'+
  '<p>Após a confirmação do Pix, baixe o ZIP em Minhas compras. Extraia e abra o HTML no navegador. Seus dados ficam no aparelho.</p>'+
  '<p>Use o arquivo mesmo sem internet. Você tem 30 dias após a liberação para baixar novamente o mesmo pacote.</p>'+
  '<a class="tp-link" href="/ferramentas/#premium">Ver pacotes por profissão</a></div></div></details></section>';
 // This second entry point lives beside the result, outside the free form.
 // Only the public product key goes to checkout, even when a tool has files.
 const illustration=headers?.length>1?output:document?doc:formats?.length?tags(formats):'';
 const reminder='<aside class="tp-return" aria-labelledby="tp-question"><div class="tp-box tp-after" data-nosnippet>'+
  '<div class="tp-story"><span class="tp-label">Premium · '+esc(p.title)+'</span>'+
  '<h2 id="tp-question">'+esc(headline)+'</h2><p>'+esc(benefit.replace(/^[^?]+\? /,''))+'</p></div>'+
  (illustration?'<div class="tp-preview">'+illustration+'</div>':'')+
  '<div class="tp-finish">'+action(p,live,true)+'<small>'+(live?'':money(p.cents)+' · ')+terms(live)+'</small>'+
  '<a class="tp-again" href="#studio-premium">Rever o pacote ↑</a></div></div></aside>';
 return {intro:card+'<div id="usar-gratis" tabindex="-1"></div>',reminder};
}
// Curated by the task of the free tool, never by visitor data.
const relatedSectors=Object.freeze({
 "calcular-margem-lucro": [
  "comercio",
  "loja-online",
  "restaurante"
 ],
 "calcular-preco-venda": [
  "comercio",
  "loja-online",
  "artesanato"
 ],
 "calcular-ponto-equilibrio": [
  "comercio",
  "restaurante",
  "freelancer"
 ],
 "calcular-desconto": [
  "comercio",
  "loja-online"
 ],
 "calcular-valor-hora": [
  "freelancer",
  "oficina",
  "assistencia"
 ],
 "calcular-custo-por-quilometro": [
  "entregas",
  "transportadora",
  "mudancas"
 ],
 "calcular-combustivel": [
  "entregas",
  "transportadora"
 ],
 "calcular-quantidade-revestimento": [
  "reforma",
  "pintor"
 ],
 "criar-proposta-comercial": [
  "freelancer",
  "marketing",
  "reforma"
 ],
 "gerar-orcamento": [
  "oficina",
  "reforma",
  "laboratorio-protese"
 ],
 "gerar-recibo": [
  "freelancer",
  "limpeza",
  "oficina"
 ],
 "gerar-codigo-de-barras": [
  "comercio",
  "papelaria",
  "loja-online"
 ],
 "criar-etiquetas": [
  "personalizados",
  "artesanato",
  "comercio"
 ],
 "criar-post": [
  "produtor-conteudo",
  "marketing",
  "comercio"
 ],
 "criar-panfleto": [
  "grafica",
  "marketing",
  "comercio"
 ],
 "criar-logotipo": [
  "marketing",
  "freelancer",
  "personalizados"
 ],
 "criar-anuncio": [
  "marketing",
  "loja-online",
  "comercio"
 ],
 "planejar-conteudo": [
  "produtor-conteudo",
  "marketing"
 ],
 "criar-vitrine": [
  "comercio",
  "loja-online",
  "artesanato"
 ],
 "criar-catalogo": [
  "comercio",
  "loja-online",
  "personalizados"
 ],
 "criar-cardapio": [
  "restaurante",
  "pizzaria",
  "lancheria"
 ],
 "criar-portfolio": [
  "fotografia",
  "freelancer",
  "artesanato"
 ],
 "criar-pagina-evento": [
  "eventos",
  "fotografia"
 ],
 "organizar-agenda": [
  "barbearia",
  "salao-beleza",
  "manicure"
 ],
 "gerenciar-clientes": [
  "barbearia",
  "assistencia",
  "freelancer"
 ],
 "controlar-estoque": [
  "comercio",
  "loja-online",
  "papelaria"
 ],
 "registrar-vendas": [
  "comercio",
  "feirante",
  "loja-online"
 ],
 "gerenciar-despesas": [
  "comercio",
  "restaurante",
  "oficina"
 ],
 "emitir-ordem-servico": [
  "laboratorio-protese",
  "oficina",
  "reparos-celular"
 ],
 "gerenciar-entregas": [
  "entregas",
  "transportadora",
  "mudancas"
 ],
 "controlar-fidelidade": [
  "barbearia",
  "comercio",
  "restaurante"
 ],
 "organizar-evento": [
  "eventos",
  "fotografia"
 ],
 "ajustar-receita": [
  "confeitaria",
  "padaria",
  "restaurante"
 ],
 "editar-fotografia": [
  "fotografia",
  "produtor-conteudo"
 ],
 "criar-convite": [
  "eventos",
  "personalizados"
 ],
 "criar-certificado": [
  "educacao",
  "eventos"
 ],
 "gerar-descricao-comercial": [
  "loja-online",
  "comercio",
  "marketing"
 ],
 "criar-legenda": [
  "produtor-conteudo",
  "marketing"
 ],
 "gerar-qr-code": [
  "comercio",
  "restaurante",
  "eventos"
 ],
 "criar-cartao-digital": [
  "freelancer",
  "fotografia",
  "barbearia"
 ],
 "criar-pagina": [
  "freelancer",
  "loja-online",
  "marketing"
 ],
 "gerar-link-whatsapp": [
  "comercio",
  "barbearia",
  "entregas"
 ],
 "gerar-marca-dagua": [
  "fotografia",
  "produtor-conteudo",
  "loja-online"
 ],
 "redimensionar-imagem": [
  "grafica",
  "fotografia",
  "loja-online"
 ],
 "remover-fundo": [
  "loja-online",
  "personalizados",
  "fotografia"
 ],
 "criar-colagem": [
  "fotografia",
  "eventos",
  "produtor-conteudo"
 ],
 "editar-imagens-em-lote": [
  "fotografia",
  "loja-online",
  "grafica"
 ],
 "criar-cartao-de-visita": [
  "grafica",
  "freelancer",
  "assistencia"
 ],
 "criar-banner": [
  "marketing",
  "grafica",
  "eventos"
 ],
 "criar-link-na-bio": [
  "produtor-conteudo",
  "marketing",
  "freelancer"
 ],
 "criar-pagina-comercial": [
  "comercio",
  "loja-online",
  "freelancer"
 ],
 "criar-pagina-recomendacoes": [
  "produtor-conteudo",
  "marketing"
 ],
 "controlar-receitas": [
  "freelancer",
  "comercio",
  "feirante"
 ],
 "criar-pesquisa-satisfacao": [
  "restaurante",
  "barbearia",
  "hotelaria"
 ],
 "controlar-contas": [
  "comercio",
  "freelancer"
 ],
 "registrar-despesas-veiculo": [
  "entregas",
  "transportadora",
  "estacionamento"
 ],
 "assistente-atendimento": [
  "comercio",
  "assistencia",
  "loja-online"
 ],
 "gerar-imagem": [
  "marketing",
  "produtor-conteudo",
  "personalizados"
 ],
 "baixar-artes-digitais": [
  "grafica",
  "personalizados",
  "marketing"
 ],
 "baixar-planilhas": [
  "comercio",
  "freelancer"
 ],
 "materiais-educativos": [
  "educacao"
 ],
 "servicos-remotos": [
  "freelancer",
  "assistencia"
 ],
 "trabalhos-pontuais": [
  "freelancer",
  "eventos"
 ],
 "ratear-desconto": [
  "comercio",
  "loja-online"
 ],
 "calcular-prazo": [
  "reforma",
  "marcenaria",
  "personalizados"
 ],
 "somar-horas": [
  "freelancer",
  "oficina",
  "reforma"
 ],
 "criar-contato-vcf": [
  "freelancer",
  "comercio",
  "eventos"
 ],
 "criar-evento-ics": [
  "eventos",
  "barbearia",
  "educacao"
 ],
 "extrair-paleta": [
  "grafica",
  "marketing",
  "personalizados"
 ],
 "verificar-contraste": [
  "grafica",
  "marketing",
  "produtor-conteudo"
 ],
 "gerar-link-utm": [
  "marketing",
  "loja-online",
  "produtor-conteudo"
 ]
});
const sectorSuites=new Map(MONEY_PRODUCTS.filter(p=>p.kind==='suite').map(p=>[p.sector,p]));
const toolSlugs=new Set(MONEY_PRODUCTS.filter(p=>p.kind==='extra').map(p=>p.slug));
for(const [slug,sectors] of Object.entries(relatedSectors)){
 if(!toolSlugs.has(slug)||sectors.length<1||sectors.length>3||new Set(sectors).size!==sectors.length||sectors.some(s=>!sectorSuites.has(s)))throw Error('STUDIO_CONTEXTUAL_KIT '+slug);
}
function contextualKits(slug){
 const sectors=relatedSectors[slug];
 if(!sectors)return '';
 return '<aside class="tp-contextual" aria-labelledby="tp-contextual-title"><h2 id="tp-contextual-title">Trabalha com esta ferramenta?</h2><p>Compare planejadores e suítes para sua atividade. A ferramenta gratuita continua disponível.</p><nav aria-label="Kits profissionais relacionados">'+sectors.map(sector=>{
  const p=sectorSuites.get(sector);
  return '<a href="/ferramentas/#premium-'+sector+'">'+esc(p.title)+' <span aria-hidden="true">→</span></a>';
 }).join('')+'</nav></aside>';
}
const professionProfiles=new Map(STUDIO_SPECIALIZED_KITS.map(p=>[p.id,p]));
function profession(p,live){
 const profile=professionProfiles.get(p.sector);
 if(!profile||profile.title!==p.title)throw Error('STUDIO_PROFESSION_PROFILE');
 const deliverables=p.kind==='planner'?
  ['Planejamento em HTML','Planilha CSV','Manifesto de integridade']:
  ['Kit de divulgação (ZIP)','Kit para o cliente (ZIP)','Kit de controle interno (ZIP)','Kit de operações (ZIP)','Guia HTML'];
 const list=items=>'<ul>'+items.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>';
 return '<article class="tp-plan"><h3>'+names[p.kind]+' <span>'+money(p.cents)+'</span></h3>'+
  '<p>'+esc(p.description)+'</p><div class="tp-package-content"><p><strong>Você recebe</strong></p>'+list(deliverables)+
  '<p><strong>Planejamento: '+esc(profile.task)+'</strong></p><p>Indicadores calculados:</p>'+list(profile.outputs)+'</div>'+
  action(p,live)+'<small>'+terms(live)+'</small>'+(live?'<button type="button" class="tp-list-add" data-list-key="'+p.key+'" data-list-title="'+esc(names[p.kind]+' · '+p.title)+'" data-list-cents="'+p.cents+'" hidden>Adicionar à lista</button>':'')+'</article>';
}
function directory(products,released){
 const suites=products.filter(p=>p.kind==='suite').sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
 const plans=new Map(products.filter(p=>p.kind==='planner').map(p=>[p.sector,p]));
 const extras=products.filter(p=>p.kind==='extra');
 const options=[],rows=[];
 const extraOptions=extras.slice().sort((a,b)=>a.title.localeCompare(b.title,'pt-BR')).map(p=>
  '<option value="'+p.slug+'" data-benefit="'+esc(previewFor(p.slug).benefit)+'" data-name="'+esc(p.title)+'"'+
  (released.has(p.key)?' data-product="'+p.key+'"':'')+' data-price="'+money(p.cents)+'" data-cents="'+p.cents+'">'+esc(p.title)+' · '+money(p.cents)+'</option>').join('');
 for(const suite of suites){
  const plan=plans.get(suite.sector);
  if(!plan||plan.title!==suite.title||!plans.delete(suite.sector))throw Error('STUDIO_SECTOR_MISMATCH');
  const title=esc(suite.title);
  options.push('<option value="'+suite.sector+'">'+title+'</option>');
  rows.push('<div class="tp-pair" data-sector="'+suite.sector+'"><h2>'+title+'</h2>'+
   [plan,suite].map(p=>profession(p,released.has(p.key))).join('')+'</div>');
 }
 if(plans.size)throw Error('STUDIO_SECTOR_MISMATCH');
 const from=money(Math.min(...extras.map(p=>p.cents)));
 const note=extras.length+' extras a partir de '+from+' nas ferramentas gratuitas. Planejadores por '+money(products.find(p=>p.kind==='planner').cents)+' e suítes por '+money(suites[0].cents)+'.';
 return '<div id="tp-match" class="tp-box tp-match" aria-live="polite" data-nosnippet hidden></div><details id="premium" class="tp-box tp-directory">'+summary('Escolha um extra ou um kit para o seu negócio',note,'<b>'+suites.length+' áreas</b>','Ver ofertas')+
  '<div class="tp-directory-body" data-nosnippet><section class="tp-shopping-list" id="tp-shopping-list" aria-labelledby="tp-list-title" hidden><h2 id="tp-list-title">Minha lista de compras</h2><p>Escolha os produtos que quer comparar. Cada compra tem seu próprio Pix e confirmação. Nenhum pedido é criado nesta lista. A seleção fica nesta aba; preços e disponibilidade são conferidos novamente ao recarregar.</p><ul id="tp-list-items"></ul><p id="tp-list-total" role="status" aria-live="polite"></p><button type="button" id="tp-list-clear" class="tp-list-add">Limpar lista</button></section><div class="tp-pick" hidden><label for="tp-extra">Escolha um extra para sua ferramenta</label>'+
  '<div><select id="tp-extra">'+extraOptions+'</select></div>'+
  '<div id="tp-selected" class="tp-selected"><p id="tp-benefit"></p><div class="tp-links">'+
  '<a id="tp-pay" class="tp-go tp-next" rel="nofollow noopener noreferrer" target="_blank" referrerpolicy="no-referrer" hidden></a>'+
  '<a id="tp-view" class="tp-link">Ver extra →</a><button type="button" class="tp-list-add" id="tp-list-extra" hidden>Adicionar extra à lista</button></div></div></div>'+
  '<div id="tp-profession-search" class="tp-profession-search" hidden><label for="tp-profession-query">Encontre sua profissão</label><input type="search" id="tp-profession-query" placeholder="Ex.: barbeiro, mecânico, confeiteira" autocomplete="off" maxlength="100" aria-controls="tp-profession-results"><p id="tp-profession-status" role="status" aria-live="polite"></p><div id="tp-profession-results" class="tp-profession-results"></div></div>'+
  '<label for="tp-sector">Qual é a sua atividade?</label>'+
  '<select id="tp-sector">'+options.join('')+'</select><div aria-live="polite">'+rows.join('')+'</div></div></details>'+
  '<script defer src="/ferramentas/pacotes-v2.js"></script>';
}
function decorate(html,card,hub=false){
 if(html.includes('class="tp-box')||html.split('</head>').length!==2)throw Error('STUDIO_SHOWCASE_LINK_TARGET');
 const hero=hub?/<div class="ts-search">[\s\S]*?<\/div><\/section>/g:
  /<div class="ts-trust"[^>]*>[^\n]*?<\/div>\s*(?:<\/div>\s*)?<\/section>/g;
 if(html.match(hero)?.length!==1)throw Error('STUDIO_SHOWCASE_HERO');
 const style=html.includes("style-src 'unsafe-inline'")?'<style>'+css+'</style>':'<link rel="stylesheet" href="/ferramentas/premium-20261214b.css">';
 return html.replace('</head>',()=>style+'</head>').replace(hero,match=>match+card);
}

export function writeStudioShowcase(target,approvals){
 const released=new Set(approvals===null?[]:publicStudioStoreIndex(approvals).map(entry=>entry.key));
 const dir=path.join(target,'ferramentas');
 const file=path.join(dir,'index.html'),pages=[],products=[],tools=new Map(),interests=[];
 for(const p of MONEY_PRODUCTS){
  if(studioProductOnQualityHold(p.key))continue;
  if(p.delivery!=='server'||!/^studio_(micro|suite|planner)_[a-z0-9_]+$/.test(p.key)||
     !/^[a-z0-9-]+$/.test(p.slug||p.sector||''))throw Error('STUDIO_SHOWCASE_PRODUCT');
  const live=released.has(p.key);
  products.push(p);
  if(!live)interests.push([p.key,names[p.kind]+' · '+p.title]);
  if(p.kind!=='extra')continue;
  const dest=path.join(dir,p.slug,'index.html');
  const original=fs.readFileSync(dest,'utf8');
  const {intro,reminder}=extra(p,live);
  const related=/<(?:section|aside|div) [^>]*aria-labelledby="ts-next-title"/;
  if(!related.test(original))throw Error('STUDIO_SHOWCASE_END '+p.slug);
  pages.push([dest,decorate(original,intro).replace(related,m=>reminder+contextualKits(p.slug)+m)]);
  tools.set(p.slug,p);
 }
 const hub=fs.readFileSync(file,'utf8').replace(/<a class="ts-card" href="\/ferramentas\/([a-z0-9-]+)\/">[\s\S]*?<\/a>/g,(card,slug)=>{
  const p=tools.get(slug);
  const badge='<span class="ts-free">Grátis</span>';
  if(!p||!tools.delete(slug)||card.split(badge).length!==2)throw Error('STUDIO_SHOWCASE_TOOL '+slug);
  return card.replace(badge,()=>'<span class="tp-badges">'+badge+'<span class="tp-tag">'+(released.has(p.key)?'Premium':'Em breve')+' '+money(p.cents)+'</span></span>');
 });
 if(tools.size)throw Error('STUDIO_SHOWCASE_COVERAGE');
 pages.push([file,decorate(hub,directory(products,released),true)]);
 pages.push([path.join(dir,'premium-20261214b.css'),css]);
 // The contact form resolves a single public ID on demand. Nothing from the
 // tool, the URL or the customer account is submitted by opening a link.
 pages.push([path.join(dir,'interesse-v1.mjs'),'const titles=new Map('+JSON.stringify(interests)+');\n'+
  fs.readFileSync(new URL('./studio-showcase-interest-v1.mjs',import.meta.url),'utf8')]);
 pages.push([path.join(dir,'pacotes-v2.js'),fs.readFileSync(new URL('./studio-showcase-sectors-v1.js',import.meta.url),'utf8')]);
 for(const [dest,body] of pages)fs.writeFileSync(dest,body,'utf8');
 return {products:products.length,available:released.size};
}
