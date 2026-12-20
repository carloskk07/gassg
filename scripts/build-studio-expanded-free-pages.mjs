// V9 free tool templates, extracted from private archive a15871e36a2348f2a69a4944ad511528b5580601.
// Existing QR, card and page creator stay on their official implementation.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {applyCalculatorWorkspace} from './studio-calculator-workspace.mjs';
import {compactToolStyles,specializeRuntime} from './studio-delivery.mjs';
import {ADVANCED_PRICE_HTML,ADVANCED_PRICE_CSS} from './studio-advanced-price-presentation.mjs';
import { PUBLIC_COLLECTION } from './studio-collection/catalog.mjs';
import path from 'node:path';
import {STUDIO_HEADER,STUDIO_FOOTER,STUDIO_TRUST,STUDIO_BRAND_CSS} from './studio-brand-system.mjs';
import {studioToolIcon} from './studio-tool-icons.mjs';
import {studioRelatedHtml,studioJourneyHtml} from './studio-tool-journeys.mjs';
import {isStudioDocument,withStudioDocumentModels,STUDIO_DOCUMENT_CSS} from './studio-document-models.mjs';
import {isStudioImageWorkspace,withStudioImageWorkspace,STUDIO_IMAGE_CSS} from './studio-image-workspace.mjs';
export const EXPANDED_TOOLS=Object.freeze([
  {
    "slug": "calcular-churrasco",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-combustivel",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-consumo-energia-eletrica",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-consumo-gas",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-custo-por-quilometro",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-desconto",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-margem-lucro",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-porcentagem",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-preco-venda",
    "group": "Calculadoras"
  },
  {
    "slug": "calcular-quantidade-revestimento",
    "group": "Calculadoras"
  },
  {
    "slug": "comprimir-imagem",
    "group": "Imagens"
  },
  {
    "slug": "contar-palavras",
    "group": "Utilidades digitais"
  },
  {
    "slug": "converter-imagem",
    "group": "Imagens"
  },
  {
    "slug": "converter-imagens-para-pdf",
    "group": "Documentos e PDF"
  },
  {
    "slug": "converter-unidades",
    "group": "Utilidades digitais"
  },
  {
    "slug": "cortar-imagem",
    "group": "Imagens"
  },
  {
    "slug": "criar-carta-apresentacao",
    "group": "Documentos e PDF"
  },
  {
    "slug": "criar-curriculo",
    "group": "Documentos e PDF"
  },
  {
    "slug": "criar-proposta-comercial",
    "group": "Documentos e PDF"
  },
  {
    "slug": "gerar-link-whatsapp",
    "group": "Utilidades digitais"
  },
  {
    "slug": "gerar-listas",
    "group": "Utilidades digitais"
  },
  {
    "slug": "gerar-marca-dagua",
    "group": "Imagens"
  },
  {
    "slug": "gerar-orcamento",
    "group": "Documentos e PDF"
  },
  {
    "slug": "gerar-recibo",
    "group": "Documentos e PDF"
  },
  {
    "slug": "gerar-senha",
    "group": "Utilidades digitais"
  },
  {
    "slug": "organizar-lista-de-compras",
    "group": "Vida pessoal"
  },
  {
    "slug": "organizar-tarefas",
    "group": "Vida pessoal"
  },
  {
    "slug": "organizar-texto",
    "group": "Utilidades digitais"
  },
  {
    "slug": "planejar-estudos",
    "group": "Vida pessoal"
  },
  {
    "slug": "redimensionar-imagem",
    "group": "Imagens"
  }
]);
export const EXPANDED_SLUGS=Object.freeze(EXPANDED_TOOLS.map(t=>'ferramentas/'+t.slug));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=slug=>fs.readFileSync(new URL('./studio-expanded-free-pages/'+slug+'.html',import.meta.url),'utf8');
const title=html=>{const m=html.match(/<title>([^<]+)<\/title>/);if(!m)throw Error('Missing tool title');return m[1].replace(/\s*\|\s*TAMÃO Studio\s*$/,'');};
export const STUDIO_HERO_SEARCH='<div class="ts-search"><label for="ts-tool-search">O que você precisa fazer hoje?</label><input id="ts-tool-search" type="search" placeholder="Ex.: currículo, PDF, 15% de 240" autocomplete="off" aria-controls="ts-catalog-results ts-shortcuts ts-quick"><small id="ts-search-status" role="status" aria-live="polite">'+(EXPANDED_TOOLS.length+PUBLIC_COLLECTION.length+3)+' ferramentas disponíveis</small><div id="ts-quick" role="group" aria-label="Cálculo rápido" hidden></div><div class="ts-shortcuts" id="ts-shortcuts" role="group" aria-label="Abrir ferramenta" hidden></div></div>';
export function expandedCatalogHtml(officialPages=[]){
 const groups=new Map();
 const groupIds={'Calculadoras':'calculadoras','Imagens':'imagens','Documentos e PDF':'documentos','Utilidades digitais':'utilidades','Vida pessoal':'organizacao','Presença digital':'presenca','Design e marketing':'design','Gestão profissional':'gestao','Assistentes de texto e criação':'assistentes','Oportunidades':'oportunidades'};
 function add(group,tool){if(!groups.has(group))groups.set(group,[]);groups.get(group).push(tool);}
 for(const t of EXPANDED_TOOLS){const html=load(t.slug),desc=html.match(/<meta name="description" content="([^"]+)">/);if(!desc)throw Error('Missing tool description '+t.slug);add(t.group,{slug:'ferramentas/'+t.slug,title:title(html),description:desc[1]});}
 for(const t of PUBLIC_COLLECTION)add(t.group,{slug:'ferramentas/'+t.slug,title:esc(t.title),description:esc(t.description)});
 for(const p of officialPages){if(p.slug==='ferramentas')continue;add(p.script?'Utilidades digitais':'Presença digital',{slug:p.slug,title:esc(p.title.split(' | ')[0].replace(/ grátis online.*$/,'').replace(/ grátis.*$/,'')),description:esc(p.desc)});}
 return '<section class="ts-section" aria-labelledby="expanded-tools-title"><h2 id="expanded-tools-title">Encontre sua próxima solução</h2><p>'+[...groups.values()].reduce((n,list)=>n+list.length,0)+' ferramentas gratuitas para o seu trabalho, seus projetos e sua rotina.</p><p><a class="ts-all" href="#ts-journeys-title">Não sabe por onde começar? Veja 12 caminhos práticos ↗</a></p><nav class="ts-categories" aria-label="Categorias de ferramentas">'+[...groups].map(([group,tools])=>'<a href="#ts-'+groupIds[group]+'">'+esc(group)+' · '+tools.length+'</a>').join('')+'</nav><nav class="ts-business-links" aria-label="Serviços TAMÃO para negócios"><span>Além das ferramentas:</span> <a href="/agenda/">Conhecer agendas de profissionais</a> · <a href="/#merchants">Conhecer o comércio parceiro</a> · <a href="/#advertise">Divulgar meu negócio</a></nav><div id="ts-catalog-results"><div id="ts-empty-search" class="ts-empty-search" hidden><h3>Nenhuma ferramenta encontrada</h3><p>Tente uma palavra mais simples, como imagem, PDF ou cálculo, ou volte a ver todas as ferramentas.</p><button type="button" id="ts-clear-search">Ver todas as ferramentas</button></div>'+[...groups].map(([group,tools])=>'<section class="ts-group" id="ts-'+groupIds[group]+'"><h3>'+esc(group)+'</h3><div class="ts-grid">'+tools.map(t=>'<a class="ts-card" href="/'+t.slug+'/"><span class="ts-card-top"><span class="ts-art" aria-hidden="true">'+studioToolIcon(t.slug)+'</span><span class="ts-free">Grátis</span></span><strong>'+t.title+'</strong><p>'+t.description+'</p><span class="ts-action">Abrir ferramenta <span aria-hidden="true">↗</span></span></a>').join('')+'</div></section>').join('')+'</div></section>'+studioJourneyHtml();
}
// Compare the final, patched code. Tool-specific initializers must stay in their own directories.
function shareRuntimes(target,groups){
 // The energy template is the normal calculator plus one optional kWh operation.
 // Reuse that superset only for byte-identical cores. Never discard a custom tool's changes.
 const energy=[...groups.keys()].find(code=>code.includes("kwh:target=>planningTool('kwh',target)")&&code.includes('ts-calc-workspace'));
 if(energy){
  const core=energy.replace(/  case 'kwh':\{[\s\S]+?\n  \}\n/,'')
   .replace(/"kwh":\[\[.*?\]\],/,'').replace("    kwh:target=>planningTool('kwh',target),\n",'');
  if(core!==energy&&groups.has(core)){
   const calculators=groups.get(core);
   for(const {dest} of calculators)fs.writeFileSync(path.join(dest,'runtime-1.js'),energy,'utf8');
   groups.get(energy).push(...calculators);
   groups.delete(core);
  }
 }
 for(const [source,pages] of groups){
  if(pages.length<2)continue;
  const name=createHash('sha256').update(source).digest('hex')+'.js';
  const dir=path.join(target,'ferramentas','recursos');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,name),source,'utf8');
  for(const {slug,dest,html} of pages){
   const old='<script src="/ferramentas/'+slug+'/runtime-1.js"></script>';
   if(html.split(old).length!==2)throw Error('Missing Studio runtime '+slug);
   const shared='<script src="/ferramentas/recursos/'+name+'"></script>';
   fs.writeFileSync(path.join(dest,'index.html'),html.replace(old,shared),'utf8');
   // Keep the old URL available to already open pages from the preceding release.
  }
 }
}

export function writeExpandedFreePages(target,{origin,indexing=false}){
 const groups=new Map();
 const routes=new Set([...EXPANDED_TOOLS.map(t=>t.slug),'gerar-qr-code','criar-cartao-digital','criar-pagina']);
 for(const t of EXPANDED_TOOLS){
  let html=load(t.slug),i=0,modelPatched=false,imagePatched=false;
  const dest=path.join(target,'ferramentas',t.slug);fs.mkdirSync(dest,{recursive:true});
  const robots='<meta name="robots" content="noindex,nofollow,noarchive,nosnippet">';
  if(!html.includes(robots)||!html.includes("script-src 'unsafe-inline'")||/<script\b(?!>)/i.test(html))throw Error('Invalid Studio source '+t.slug);
  html=html.replace(robots,'<meta name="robots" content="'+(indexing?'index,follow':'noindex,nofollow,noarchive,nosnippet')+'">')
   .replace('</head>','<link rel="canonical" href="'+esc(origin+'/ferramentas/'+t.slug+'/')+'">\n</head>')
   .replace("script-src 'unsafe-inline'","script-src 'self'")
   .replace(/href="\.\.\/\.\.\/index\.html"/g,'href="/ferramentas/"')
   .replace(/href="\.\.\/([a-z0-9-]+)\/index\.html"/g,(_,slug)=>{if(!routes.has(slug))throw Error('Unknown related route '+slug);return 'href="/ferramentas/'+slug+'/"';})
   .replace(/<script>([\s\S]*?)<\/script>/g,(_,js)=>{const name='runtime-'+(++i)+'.js';const documentRuntime=withStudioDocumentModels(t.slug,js);if(documentRuntime!==js)modelPatched=true;const runtime=withStudioImageWorkspace(t.slug,documentRuntime);if(runtime!==documentRuntime)imagePatched=true;fs.writeFileSync(path.join(dest,name),runtime,'utf8');return '<script src="/ferramentas/'+t.slug+'/'+name+'"></script>';});
  if(isStudioDocument(t.slug)!==modelPatched)throw Error('Document model coverage '+t.slug);
  if(isStudioImageWorkspace(t.slug)!==imagePatched)throw Error('Image workspace coverage '+t.slug);
  if(indexing)html=html.replace(/<span class="private">[\s\S]*?<\/span>\s*Revisão privada<\/span>/g,'').replace(/<section class="feature feature-premium" aria-labelledby="premium-title">[\s\S]*?<\/section>/g,'');
  if(indexing&&/Revisão privada|id="premium-title"/.test(html.replace(/<style>[\s\S]*?<\/style>/g,'')))throw Error('Private copy remains '+t.slug);
  html=html.replace(/<header class="header">[\s\S]*?<\/header>/,STUDIO_HEADER).replace(/<footer class="footer">[\s\S]*?<\/footer>/,STUDIO_FOOTER)
   .replace('</head>','<style>'+STUDIO_BRAND_CSS+(modelPatched?STUDIO_DOCUMENT_CSS:'')+(imagePatched?STUDIO_IMAGE_CSS:'')+'</style></head>')
   .replace(/<div class="studio-mark" aria-hidden="true">[^<]*<\/div>/,'<div class="studio-mark" aria-hidden="true">'+studioToolIcon(t.slug)+'</div>')
   .replace(/(<div class="studio-hero-copy">[\s\S]*?<p>[\s\S]*?<\/p>)/,'$1'+STUDIO_TRUST);
  const related=/<nav class="related"[^>]*>[\s\S]*?<\/nav>/;
  if(!related.test(html))throw Error('Missing original tool navigation '+t.slug);
  if(t.slug==='calcular-preco-venda'){
   fs.copyFileSync(new URL('./studio-advanced-price.mjs',import.meta.url),path.join(dest,'advanced-price.js'));
   html=html.replace('</head>','<style>'+ADVANCED_PRICE_CSS+'</style></head>')
    .replace(related,()=>ADVANCED_PRICE_HTML+studioRelatedHtml(t.slug))
    .replace('</body>','<script type="module" src="/ferramentas/calcular-preco-venda/advanced-price.js"></script></body>');
   if(!html.includes('id="ts-advanced-price"'))throw Error('Advanced price missing');
  }else html=html.replace(related,studioRelatedHtml(t.slug));
  if(!html.includes('data-tool-icon="'+t.slug+'"'))throw Error('Missing tool icon '+t.slug);
  if(!html.includes('data-studio-brand="tamao-studio-brand-v1"')||!html.includes('class="ts-footer"')||!html.includes('class="ts-trust"'))throw Error('Missing shared brand '+t.slug);
  if(i<1||/<script>/i.test(html)||!html.includes('connect-src \'none\''))throw Error('Incomplete Studio page '+t.slug);
  html=compactToolStyles(applyCalculatorWorkspace(t.slug,dest,html));
  fs.writeFileSync(path.join(dest,'index.html'),html,'utf8');
  const file=path.join(dest,'runtime-1.js');
  const raw=fs.readFileSync(file,'utf8');
  const source=specializeRuntime(raw,fs.readFileSync(path.join(dest,'runtime-2.js'),'utf8'));
  if(source!==raw)fs.writeFileSync(file,source,'utf8');
  if(!groups.has(source))groups.set(source,[]);
  groups.get(source).push({slug:t.slug,dest,html});
 }
 shareRuntimes(target,groups);
}
