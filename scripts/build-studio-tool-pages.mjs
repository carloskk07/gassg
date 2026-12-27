import fs from 'node:fs';
import {studioSearchSurface,archivedAlternative} from './studio-search-surface-v1.mjs';
import {missingStudioPage} from './studio-missing-page.mjs';
import {withTaskPanel} from './studio-task-panels.mjs';
import {applyStudioSearchIntent} from './studio-search-intent-v1.mjs';
import { PUBLIC_COLLECTION, STUDIO_SUSPENDED_SLUGS } from './studio-collection/catalog.mjs';
import { writeCollection } from './studio-collection/build.mjs';
import {withHostingOffer} from './studio-publica-invite-v1.mjs';
import path from 'node:path';
import {studioToolIcon} from './studio-tool-icons.mjs';
import {studioRelatedHtml,validateStudioJourneys} from './studio-tool-journeys.mjs';
import {STUDIO_HEADER,STUDIO_FOOTER,STUDIO_TRUST,STUDIO_BRAND_CSS,STUDIO_CATALOG_JS} from './studio-brand-system.mjs';
import {writeCatalogBundle} from './studio-delivery.mjs';
import {EXPANDED_SLUGS,expandedCatalogHtml,writeExpandedFreePages,STUDIO_HERO_SEARCH} from './build-studio-expanded-free-pages.mjs';
import {CARD_SLUG,CARD_PAGE,CARD_CSS,CARD_JS,CARD_EDITOR_STYLE} from './studio-card-tool.mjs';
import {QUICK_STYLE} from './studio-quick-estimates.mjs';
import {COMPOSER_SLUG,COMPOSER_PAGE,COMPOSER_CSS,COMPOSER_JS} from './studio-page-composer.mjs';

export const STUDIO_TOOL_SLUGS=Object.freeze(['ferramentas','ferramentas/gerar-qr-code',CARD_SLUG,COMPOSER_SLUG,...EXPANDED_SLUGS,...PUBLIC_COLLECTION.map(t=>'ferramentas/'+t.slug)]);
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CSS=`
:root{color-scheme:light;--ink:#102d26;--muted:#526963;--green:#146c51;--border:#dce7e2;--paper:#f6f9f7}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 system-ui,sans-serif}a{color:var(--green);text-underline-offset:3px}a:focus-visible,button:focus-visible,textarea:focus-visible{outline:3px solid #bc8114;outline-offset:4px}header{background:white;border-bottom:1px solid var(--border)}nav,main,footer{max-width:1050px;margin:auto;padding:18px 24px}nav{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.brand{font-weight:900;letter-spacing:-.06em;font-size:26px;text-decoration:none;color:var(--ink)}.crumb{font-size:.9rem;margin:0 0 24px}.kicker{font-weight:700;text-transform:uppercase;letter-spacing:.13em;font-size:.75rem;color:var(--green)}h1{font-size:clamp(2rem,5vw,3.5rem);line-height:1.09;letter-spacing:-.045em;margin:.3em 0 .45em}h2{font-size:1.35rem;line-height:1.3}p{margin:.7em 0}.lead{font-size:1.13rem;color:var(--muted);max-width:700px}.panel{min-width:0;border:1px solid var(--border);border-radius:20px;padding:clamp(18px,4vw,34px);background:white;box-shadow:0 10px 32px #102d2608}.workspace{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:20px;margin:28px 0}.preview{text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:310px}.preview canvas{max-width:100%;height:auto;image-rendering:pixelated;background:white}.preview canvas[hidden]{display:none}label{font-weight:700;display:block;margin-bottom:6px}textarea{width:100%;font:inherit;border:1px solid #9cb5ad;border-radius:10px;padding:12px;min-height:140px;resize:vertical;color:var(--ink);background:#fff}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:16px}button,.cta{background:var(--green);color:#fff;font:inherit;font-weight:700;border:1px solid var(--green);border-radius:10px;padding:11px 18px;cursor:pointer;text-decoration:none;display:inline-block}button.secondary{background:white;color:var(--green)}button:disabled{opacity:.5;cursor:not-allowed}.muted,small{color:var(--muted)}.status{min-height:26px;overflow-wrap:anywhere}.status[data-error=true]{color:#a11d1d}.catalog{margin:28px 0}.tag{display:inline-block;background:#e1f2e9;color:#15523d;font-size:.8rem;font-weight:700;padding:3px 10px;border-radius:100px}footer{font-size:.9rem;color:var(--muted);border-top:1px solid var(--border);margin-top:30px}details{padding:14px 0;border-bottom:1px solid var(--border)}summary{cursor:pointer;font-weight:700}li{margin:6px 0}@media(max-width:700px){.workspace{grid-template-columns:1fr}nav,main,footer{padding:16px}.preview{min-height:250px}button,.cta{min-height:46px}}
`;

const JS=`(() => {
'use strict';
const input=document.getElementById('qr-input'), generate=document.getElementById('qr-generate'),clear=document.getElementById('qr-clear'),download=document.getElementById('qr-download'), canvas=document.getElementById('qr-canvas'), status=document.getElementById('qr-status'), placeholder=document.getElementById('qr-placeholder');
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
let generation=0,pendingDownload=null;
function reset(){generation++;if(pendingDownload)clearTimeout(pendingDownload.timer);pendingDownload=null;canvas.hidden=true;download.disabled=true;placeholder.hidden=false;}
function make(){
 reset();
 const value=input.value;
 if(!value.trim()){message('Digite um texto ou endereço para gerar o QR Code.',true);input.focus();return;}
 if(new TextEncoder().encode(value).length>1000){message('Use até 1.000 bytes de texto (letras e emojis podem ocupar mais de um byte).',true);return;}
 try{
  qrcode.stringToBytes=s=>Array.from(new TextEncoder().encode(s));
  const qr=qrcode(0,'M');qr.addData(value,'Byte');qr.make();
  const modules=qr.getModuleCount(), quiet=4, scale=Math.max(4,Math.floor(640/(modules+quiet*2))), size=(modules+quiet*2)*scale;
  canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.fillStyle='#000';
  for(let row=0;row<modules;row++)for(let col=0;col<modules;col++)if(qr.isDark(row,col))ctx.fillRect((col+quiet)*scale,(row+quiet)*scale,scale,scale);
  canvas.hidden=false;placeholder.hidden=true;download.disabled=false;message('QR Code pronto. Confira com a câmera antes de imprimir.');
 }catch{message('Não foi possível gerar o código. Reduza o texto e tente novamente.',true);}
}
generate.addEventListener('click',make);
input.addEventListener('input',()=>{reset();message('');});
clear.addEventListener('click',()=>{input.value='';reset();message('');input.focus();});
download.addEventListener('click',()=>{
 if(download.disabled||canvas.hidden||pendingDownload)return;
 const attempt={generation};pendingDownload=attempt;download.disabled=true;
 const current=()=>pendingDownload===attempt&&generation===attempt.generation;
 const finish=(error=false)=>{
  if(!current())return;
  clearTimeout(attempt.timer);pendingDownload=null;download.disabled=false;
  message(error?'Não foi possível salvar a imagem. Tente novamente.':'Imagem pronta para salvar.',error);
 };
 attempt.timer=setTimeout(()=>finish(true),15000);
 try{
  canvas.toBlob(blob=>{
   if(!current())return;
   if(!blob){finish(true);return;}
   let url,a;
   try{
    url=URL.createObjectURL(blob);a=document.createElement('a');
    a.href=url;a.download='qrcode-tamao.png';document.body.append(a);a.click();
    finish();
   }catch{finish(true);}
   finally{if(a)a.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);}
  },'image/png');
 }catch{finish(true);}
});
reset();
})();`;

const pages=[
 {slug:'ferramentas',title:'Ferramentas online grátis para PDF, imagens e cálculos | TAMÃO',desc:'Junte PDFs, edite fotos, gere QR Code ou faça cálculos no navegador. Encontre a ferramenta pela tarefa e comece grátis, sem instalar programas.',body:`<p class="kicker">TAMÃO Studio · Ferramentas online grátis</p><h1>Crie, resolva e compartilhe.</h1><p class="lead">Edite imagens, organize PDFs, crie páginas ou faça cálculos no navegador. Busque pelo que precisa fazer.</p><div class="studio-catalog-grid"><section class="panel catalog" aria-labelledby="catalog-title"><span class="tag">Disponível gratuitamente</span><h2 id="catalog-title">Gerador de QR Code</h2><p>Transforme um endereço ou texto em um QR Code e baixe a imagem PNG. O conteúdo é processado no seu dispositivo.</p><a class="cta" href="/ferramentas/gerar-qr-code/">Gerar meu QR Code</a></section><section class="panel catalog" aria-labelledby="card-catalog-title"><span class="tag">Disponível gratuitamente</span><h2 id="card-catalog-title">Criador de cartão digital</h2><p>Crie uma apresentação pessoal ou profissional, personalize o estilo e baixe em PNG.</p><a class="cta" href="/ferramentas/criar-cartao-digital/">Criar meu cartão</a></section><section class="panel catalog" aria-labelledby="composer-catalog-title"><span class="tag">Disponível gratuitamente</span><h2 id="composer-catalog-title">Criador de página pessoal</h2><p>Monte sua apresentação com blocos e estilos. Baixe a página HTML ou o projeto editável, sem hospedagem automática.</p><a class="cta" href="/ferramentas/criar-pagina/">Criar minha página</a></section></div><p class="muted">O TAMÃO também oferece soluções comerciais e benefícios sujeitos às condições e à disponibilidade local.</p>`},
 {slug:'ferramentas/gerar-qr-code',title:'Gerador de QR Code grátis online em PNG | TAMÃO',desc:'Crie QR Code estático de texto ou link grátis, sem cadastro e sem enviar seu conteúdo ao servidor. Baixe a imagem PNG para compartilhar ou imprimir.',body:`<p class="kicker">TAMÃO Studio · Gratuito</p><h1>Gerador de QR Code grátis.</h1><p class="lead">Crie um código para seu site, catálogo, convite ou texto. Baixe a imagem PNG e use onde precisar, sem cadastro.</p><noscript><p>Ative JavaScript para gerar o QR Code diretamente no navegador.</p></noscript><div class="workspace"><section class="panel" aria-labelledby="editor-title"><h2 id="editor-title">Seu conteúdo</h2><label for="qr-input">Endereço ou texto</label><textarea id="qr-input" maxlength="1000" placeholder="https://exemplo.com" aria-describedby="qr-help" autocomplete="off" spellcheck="false"></textarea><small id="qr-help">Até 1.000 bytes. O conteúdo não é enviado ao servidor por esta ferramenta. Não inclua senhas ou dados sigilosos.</small><div class="actions"><button type="button" id="qr-generate">Gerar QR Code</button><button type="button" id="qr-clear" class="secondary">Limpar</button></div><p class="status" id="qr-status" role="status" aria-live="polite"></p></section><section class="panel preview" aria-labelledby="preview-title"><h2 id="preview-title">Seu QR Code</h2><p class="muted" id="qr-placeholder">A imagem aparecerá aqui.</p><canvas id="qr-canvas" hidden role="img" aria-label="QR Code gerado"></canvas><button id="qr-download" type="button" disabled>Baixar PNG</button></section></div><section aria-labelledby="use-title"><h2 id="use-title">Como criar um QR Code?</h2><ol><li>Digite ou cole o texto ou endereço que deseja codificar.</li><li>Selecione Gerar QR Code e teste com a câmera do seu celular.</li><li>Baixe a imagem PNG. Preserve a borda branca e o contraste ao imprimir.</li></ol><h2>Perguntas frequentes</h2><details><summary>O QR Code expira?</summary><p>O código estático não depende de uma assinatura do TAMÃO. Se apontar para um site, o endereço precisa continuar funcionando.</p></details><details><summary>Posso usar em materiais comerciais?</summary><p>Sim. Você pode usar a imagem em cartões, catálogos, etiquetas e convites. Verifique se tem direito de divulgar o conteúdo escolhido.</p></details><details><summary>É possível alterar o destino depois?</summary><p>Não neste gerador estático. Para modificar o texto ou endereço, gere um novo código.</p></details><details><summary>É preciso criar conta?</summary><p>Não. A criação e o download desta ferramenta são gratuitos e funcionam no navegador.</p></details></section>`,script:true},CARD_PAGE,COMPOSER_PAGE
];

const PERSONAL_HTML="<section class=\"ts-personal ts-section\" id=\"ts-personal\" aria-labelledby=\"ts-personal-title\" hidden><p class=\"ts-eyebrow\">SEU ESPAÇO</p><h2 id=\"ts-personal-title\">O seu Studio, do seu jeito.</h2><p>Favorite ferramentas e reencontre as que abriu pelo catálogo. Só ativamos essa memória se você quiser; não guardamos pesquisas, documentos nem informações da sua conta.</p><button type=\"button\" id=\"ts-personal-toggle\">Ativar personalização neste navegador</button><div id=\"ts-personal-content\" hidden><div class=\"ts-personal-grid\"><section aria-labelledby=\"ts-favorites-title\"><h3 id=\"ts-favorites-title\">Seus favoritos</h3><div id=\"ts-favorites\" class=\"ts-personal-links\"></div></section><section aria-labelledby=\"ts-recent-title\"><h3 id=\"ts-recent-title\">Abertas recentemente</h3><div id=\"ts-recent\" class=\"ts-personal-links\"></div><button type=\"button\" id=\"ts-recent-clear\">Limpar recentes</button></section><section aria-labelledby=\"ts-suggestions-title\"><h3 id=\"ts-suggestions-title\">Da mesma categoria</h3><div id=\"ts-suggestions\" class=\"ts-personal-links\"></div></section></div></div><button type=\"button\" id=\"ts-personal-forget\" hidden>Apagar tudo e desativar</button><p id=\"ts-personal-status\" role=\"status\" aria-live=\"polite\"></p></section>";
const PERSONAL_CSS=".ts-personal{padding:clamp(16px,3vw,28px);border:1px solid var(--border);border-radius:20px;background:var(--surface,#fff)}.ts-personal[hidden],.ts-personal [hidden]{display:none!important}.ts-personal h2{margin-top:4px}.ts-personal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin:18px 0}.ts-personal-grid section{min-width:0;border:1px solid var(--border);border-radius:13px;padding:12px}.ts-personal-grid h3{margin:0 0 8px;font-size:1rem}.ts-personal-links{display:grid;gap:8px;overflow-wrap:anywhere}.ts-personal-links p{font-size:.86rem;color:var(--muted);margin:0}.ts-personal-links a{font-size:.9rem;font-weight:700}.ts-personal button,.ts-favorite-button{border:1px solid #9bb9aa;border-radius:10px;padding:9px 12px;background:#f5faf6;color:#124d36;font:inherit;font-size:.85rem;font-weight:700;cursor:pointer;max-width:100%;white-space:normal}.ts-personal button:disabled{opacity:.5;cursor:default}.ts-personal button:focus-visible,.ts-favorite-button:focus-visible{outline:3px solid #b78019;outline-offset:3px}.ts-personal-grid button{margin-top:12px}.ts-personal-card{display:flex;flex-direction:column;gap:6px;min-width:0}.ts-personal-card>.ts-card{flex:1}.ts-personal-card:has(>.ts-card[hidden]){display:none!important}.ts-favorite-button[aria-pressed=\"true\"]{background:#e4f0e6;border-color:#579d7a}.ts-personal-status{font-size:.85rem}@media(max-width:750px){.ts-personal-grid{grid-template-columns:1fr}}";
// A single visible, semantic navigation path across all three page generators.
function applyStudioBreadcrumb(html,slug){
 const heading=html.match(/<h1(?:\s[^>]*)?>([^<]+)<\/h1>/);
 if(!heading)throw Error('Missing plain Studio heading: '+slug);
 const item=(name,position,href)=>'<span itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">'+(href?'<a itemprop="item" href="'+href+'"><span itemprop="name">'+name+'</span></a>':'<span itemprop="name" aria-current="page">'+name+'</span>')+'<meta itemprop="position" content="'+position+'"></span>';
 const separator='<span aria-hidden="true"> / </span>';
 const current=slug==='ferramentas';
 const trail='<nav class="ts-breadcrumb" aria-label="Caminho da página" itemscope itemtype="https://schema.org/BreadcrumbList">'+item('Início',1,'/')+separator+item('Ferramentas',2,current?null:'/ferramentas/')+(current?'':separator+item(heading[1].trim(),3,null))+'</nav>';
 const main=/<main(?:\s[^>]*)?>/;
 if(!main.test(html))throw Error('Missing Studio main: '+slug);
 if(html.includes('class="ts-breadcrumb"'))throw Error('Duplicate Studio breadcrumb: '+slug);
 return html.replace(/<p class="crumb">[\s\S]*?<\/p>/,'').replace(main,m=>m+trail).replace('</head>','<style>.ts-breadcrumb{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;max-width:none;margin:0 0 20px;padding:0;font-size:.82rem;line-height:1.5;color:var(--muted,#526963)}.ts-breadcrumb a{color:var(--green,#146c51);text-decoration:underline;text-underline-offset:3px}.ts-breadcrumb [aria-current=page]{font-weight:650}.ts-breadcrumb a:focus-visible{outline:3px solid #b78019;outline-offset:3px}@media print{.ts-breadcrumb{display:none!important}}</style></head>');
}
function applyStudioShare(html,script='share-link.js'){
 const panel='<aside class="ts-share" id="ts-share-link" hidden><div><strong>Compartilhe esta ferramenta</strong><p>Envie apenas o endereço público, sem seus dados ou resultados.</p></div><button type="button">Copiar link</button><input type="text" aria-label="Endereço público para copiar" readonly hidden><p role="status" aria-live="polite"></p></aside>';
 const css='<style>.ts-share{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 16px;align-items:center;padding:18px;margin:24px 0;border:1px solid var(--border,#dce7e2);border-radius:16px;background:var(--surface,#fff)}.ts-share[hidden],.ts-share [hidden]{display:none!important}.ts-share p{margin:4px 0;font-size:.85rem;color:var(--muted,#526963)}.ts-share button{min-height:44px;border:1px solid #9bb9aa;border-radius:10px;padding:10px 15px;background:#f5faf6;color:#124d36;font:inherit;font-weight:700;cursor:pointer}.ts-share input,.ts-share [role=status]{grid-column:1/-1;min-width:0;width:100%;box-sizing:border-box}.ts-share input{padding:10px;border:1px solid #9bb9aa;border-radius:8px}.ts-share [role=status]:empty{display:none}@media(max-width:600px){.ts-share{grid-template-columns:1fr}}@media print{.ts-share{display:none!important}}</style>';
 if(!html.includes('</main>')||!html.includes('</head>')||!html.includes('</body>'))throw Error('Invalid Studio share template');
 return html.replace('</main>',panel+'</main>').replace('</head>',css+'</head>').replace('</body>','<script src="/ferramentas/'+script+'" defer></script></body>');
}
export function writeStudioToolPages(target,{origin='https://tamao.com.br',indexing=false,publicaEnabled=false}={}){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('Studio: origem HTTPS inválida');
 validateStudioJourneys(STUDIO_TOOL_SLUGS);
 const base=url.origin;
 const dir=path.join(target,'ferramentas');fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'404.html'),missingStudioPage(),'utf8');
 fs.writeFileSync(path.join(dir,'studio.css'),CSS+'\n'+CARD_CSS+'\n'+COMPOSER_CSS+'\n'+STUDIO_BRAND_CSS+'\n'+PERSONAL_CSS,'utf8');
 fs.writeFileSync(path.join(dir,'card.js'),CARD_JS,'utf8');
 fs.writeFileSync(path.join(dir,'composer.js'),COMPOSER_JS,'utf8');
 fs.copyFileSync(new URL('./studio-document-v1.mjs',import.meta.url),path.join(dir,'document-v1.js'));
 const publica=fs.readFileSync(new URL('./studio-publica-document-v1.mjs',import.meta.url),'utf8').replaceAll("'./studio-document-v1.mjs'","'./document-v1.js'");
 fs.writeFileSync(path.join(dir,'publica-document-v1.js'),publica,'utf8');
 const preview=fs.readFileSync(new URL('./studio-publica-preview-v1.js',import.meta.url),'utf8');
 const flag='const publicaHostingUi=false;';
 if(preview.split(flag).length!==2)throw Error('STUDIO_PUBLICA_PREVIEW_GATE');
 fs.writeFileSync(path.join(dir,'publica-preview-v1.js'),publicaEnabled===true?preview.replace(flag,'const publicaHostingUi=true;'):preview,'utf8');
 fs.copyFileSync(new URL('./studio-publica-preview-v1.css',import.meta.url),path.join(dir,'publica-preview-v1.css'));
 fs.writeFileSync(path.join(dir,'qr.js'),JS,'utf8');
 fs.copyFileSync(new URL('./studio-journey-progress.js',import.meta.url),path.join(dir,'journey-progress.js'));
 fs.writeFileSync(path.join(dir,'catalog.js'),STUDIO_CATALOG_JS,'utf8');
 fs.copyFileSync(new URL('./studio-mission-search.js',import.meta.url),path.join(dir,'mission-search.js'));
 fs.copyFileSync(new URL('./studio-personal.js',import.meta.url),path.join(dir,'personal.js'));
 fs.copyFileSync(new URL('./studio-task-calculators.mjs',import.meta.url),path.join(dir,'task-calculators.js'));
 // Keep the editor URL compatible with existing pages. The catalog needs
 // only the public-link handler and should never load editor controls.
 const share=fs.readFileSync(new URL('./studio-share-link.js',import.meta.url),'utf8');
 const navigation=fs.readFileSync(new URL('./studio-focus-controls.js',import.meta.url),'utf8');
 fs.writeFileSync(path.join(dir,'catalog-share.js'),share,'utf8');
 fs.writeFileSync(path.join(dir,'share-link.js'),navigation+'\n'+share,'utf8');
 const catalogBundle=writeCatalogBundle(dir);
 for(const p of pages){
  const dest=path.join(target,p.slug);fs.mkdirSync(dest,{recursive:true});
  const canonical=base+'/'+p.slug+'/';
  const body=p.body.replace(/^(<p class="kicker">[\s\S]*?<\/p><h1>[\s\S]*?<\/h1><p class="lead">[\s\S]*?<\/p>)/,'<section class="ts-hero">'+(p.slug==='ferramentas'?'':'<span class="ts-primary-icon">'+studioToolIcon(p.slug)+'</span>')+'$1'+STUDIO_TRUST+(p.slug==='ferramentas'?STUDIO_HERO_SEARCH:'')+'</section>');
  const content=p.slug==='ferramentas'?body.slice(0,body.indexOf('</section>')+10)+PERSONAL_HTML+expandedCatalogHtml(pages):body+studioRelatedHtml(p.slug);
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#146c51"><title>'+escape(p.title)+'</title><meta name="description" content="'+escape(p.desc)+'"><meta name="robots" content="'+(indexing?'index,follow':'noindex,nofollow,noarchive,nosnippet')+'"><link rel="canonical" href="'+escape(canonical)+'"><meta property="og:type" content="website"><meta property="og:title" content="'+escape(p.title)+'"><meta property="og:description" content="'+escape(p.desc)+'"><meta property="og:url" content="'+escape(canonical)+'"><link rel="stylesheet" href="/ferramentas/studio.css">'+(p.card?CARD_EDITOR_STYLE:p.slug==='ferramentas'?QUICK_STYLE:'')+'</head><body>'+STUDIO_HEADER+'<main><p class="crumb"><a href="/">Início</a> / <a href="/ferramentas/">Ferramentas</a>'+(p.script?' / QR Code':p.card?' / Cartão digital':p.composer?' / Criador de página':'')+'</p>'+content+'</main>'+STUDIO_FOOTER+(p.script?'<script src="/js/qr-generator.js" defer></script><script src="/ferramentas/qr.js" defer></script>':p.card?'<script src="/ferramentas/card.js" defer></script>':p.composer?'<script type="module" src="/ferramentas/composer.js"></script>':'')+'</body></html>';
  fs.writeFileSync(path.join(dest,'index.html'),html,'utf8');
 }
 writeExpandedFreePages(target,{origin:base,indexing});
 writeCollection(target,{origin:base,indexing});
 // Preserve old bookmarks without exposing the withdrawn tools or indexing them.
 for(const slug of STUDIO_SUSPENDED_SLUGS){
  const dest=path.join(target,'ferramentas',slug);fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><title>Ferramenta indisponível | TAMÃO Studio</title><link rel="stylesheet" href="/ferramentas/studio.css"></head><body>'+STUDIO_HEADER+'<main><section class="ts-hero" data-studio-suspended="true"><p class="kicker">TAMÃO Studio</p><h1>Esta ferramenta foi retirada do catálogo</h1><p class="lead">Estamos priorizando a qualidade dos resultados. Esta ferramenta não está disponível para uso ou novas compras por esta página.</p><p><a class="cta" href="/ferramentas/">Ver ferramentas disponíveis</a></p>'+archivedAlternative(slug,STUDIO_TOOL_SLUGS)+'</section></main>'+STUDIO_FOOTER+'</body></html>','utf8');
 }
 for(const slug of STUDIO_TOOL_SLUGS){
  const file=path.join(target,slug,'index.html');
  const article=applyStudioSearchIntent(fs.readFileSync(file,'utf8'),slug,STUDIO_TOOL_SLUGS);
  const page=applyStudioShare(applyStudioBreadcrumb(withTaskPanel(article,slug),slug),slug==='ferramentas'?catalogBundle:undefined);
  const offered=publicaEnabled===true?withHostingOffer(page,slug):page;
  const html=indexing?studioSearchSurface(offered,base+'/'+slug+'/'):offered;
  fs.writeFileSync(file,html,'utf8');
 }
 return STUDIO_TOOL_SLUGS.map(slug=>base+'/'+slug+'/');
}
