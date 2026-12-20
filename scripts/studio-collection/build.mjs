import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_COLLECTION } from './catalog.mjs';
import { STUDIO_HEADER, STUDIO_FOOTER, STUDIO_TRUST } from '../studio-brand-system.mjs';
import { studioRelatedHtml } from '../studio-tool-journeys.mjs';
import { studioToolIcon } from '../studio-tool-icons.mjs';

const source = path.dirname(fileURLToPath(import.meta.url));
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scripts = ['ui','utility','pdf','image','zip','presence','ledger','survey','writing','language','library','directory','opportunity','share','everyday-math','everyday-dates','everyday-calendar','everyday-colors','everyday-text','everyday-ui'];
const startLabels = {image:'Escolha suas imagens',pdf:'Escolha seus PDFs',design:'Personalize sua arte',presence:'Monte a sua página',ledger:'Seus registros',library:'Escolha um material',survey:'Perguntas e respostas',opportunity:'Chamada e proposta',directory:'Acesse o serviço'};
export function writeCollection(target,{origin,indexing}) {
  const dir=path.join(target,'ferramentas','colecao');
  fs.mkdirSync(dir,{recursive:true});
  for(const name of ['collection.css',...scripts.map(s=>s+'.js')])fs.copyFileSync(path.join(source,name),path.join(dir,name));
  fs.cpSync(path.join(source,'vendor'),path.join(dir,'vendor'),{recursive:true});
  for(const tool of PUBLIC_COLLECTION){
    if(!scripts.includes(tool.engine))throw Error('Motor de ferramenta ausente: '+tool.slug);
    const route='/ferramentas/'+tool.slug+'/',canonical=origin+route,title=esc(tool.title),desc=esc(tool.description);
    const pageDir=path.join(target,'ferramentas',tool.slug);
    fs.mkdirSync(pageDir,{recursive:true});
    const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a3e2d"><meta name="robots" content="'+(indexing?'index,follow':'noindex,nofollow,noarchive,nosnippet')+'"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' blob: data:; frame-src \'self\' about:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>'+title+' grátis | TAMÃO Studio</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:title" content="'+title+' | TAMÃO Studio"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:description" content="'+desc+'"><link rel="stylesheet" href="/ferramentas/studio.css"><link rel="stylesheet" href="/ferramentas/colecao/collection.css">';
    const access=tool.id===99||tool.id===100?STUDIO_TRUST.replace('Sem cadastro','Conta para dados pessoais'):STUDIO_TRUST;
    const hero='<section class="ts-hero"><span class="ts-primary-icon">'+studioToolIcon(tool.slug)+'</span><p class="kicker">TAMÃO Studio · '+esc(tool.group)+'</p><h1>'+title+'</h1><p class="lead">'+desc+'</p>'+access+'</section>';
    const preview=(tool.id===99||tool.id===100)?'':'<section class="sc-panel sc-empty-preview" aria-label="Área de resultado" data-nosnippet><span class="sc-preview-kicker">ESTÚDIO DE CRIAÇÃO</span><h2>Seu resultado aparece aqui</h2><div class="sc-empty-art" aria-hidden="true">'+studioToolIcon(tool.slug)+'</div><p>'+ (tool.engine==='design'?'Preencha os campos para acompanhar a prévia da sua arte.':tool.engine==='image'?'Selecione uma imagem e use os controles para preparar a edição.':'Preencha os campos e use a ação principal para conferir o resultado.')+'</p><small>Confira o resultado antes de copiar, imprimir ou baixar, quando disponível.</small></section>';
    const work='<div class="sc-work'+((tool.id===99||tool.id===100)?' sc-directory-work':'')+'"><section id="sc-input" class="sc-panel" aria-labelledby="sc-input-title"><h2 id="sc-input-title">'+(startLabels[tool.engine]||'Comece aqui')+'</h2><noscript><p>Ative o JavaScript para usar esta ferramenta.</p></noscript><div id="sc-controls"></div><p id="sc-status" class="sc-status" role="status" aria-live="polite"></p></section><section id="sc-output" class="sc-panel" aria-labelledby="sc-output-title" hidden><h2 id="sc-output-title">Resultado</h2><div id="sc-result" class="sc-output-data"></div></section>'+preview+'</div>';
    const html='<!doctype html><html lang="pt-BR"><head>'+head+'</head><body data-studio-id="'+tool.id+'" data-studio-slug="'+tool.slug+'">'+STUDIO_HEADER+'<main class="sc-shell"><p class="crumb"><a href="/">Início</a> / <a href="/ferramentas/">Ferramentas</a> / '+title+'</p>'+hero+work+studioRelatedHtml(tool.slug)+'</main>'+STUDIO_FOOTER+(tool.engine==='pdf'?'<script src="/ferramentas/colecao/vendor/pdf-lib-1.17.1.min.js" defer></script>':'')+'<script type="module" src="/ferramentas/colecao/'+tool.engine+'.js"></script></body></html>';
    fs.writeFileSync(path.join(pageDir,'index.html'),html);
  }
}
