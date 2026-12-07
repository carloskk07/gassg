// V9 free tool templates, extracted from private archive a15871e36a2348f2a69a4944ad511528b5580601.
// Existing QR, card and page creator stay on their official implementation.
import fs from 'node:fs';
import path from 'node:path';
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
export function expandedCatalogHtml(){
 const groups=new Map();
 for(const t of EXPANDED_TOOLS){if(!groups.has(t.group))groups.set(t.group,[]);groups.get(t.group).push(t);}
 return '<section aria-labelledby="expanded-tools-title"><h2 id="expanded-tools-title">Mais ferramentas gratuitas</h2><p>Calcule, organize, edite imagens e prepare documentos diretamente no navegador.</p>'+[...groups].map(([group,tools])=>'<section class="panel catalog"><h3>'+esc(group)+'</h3><ul>'+tools.map(t=>'<li><a href="/ferramentas/'+t.slug+'/">'+title(load(t.slug))+'</a></li>').join('')+'</ul></section>').join('')+'</section>';
}
export function writeExpandedFreePages(target,{origin,indexing=false}){
 const routes=new Set([...EXPANDED_TOOLS.map(t=>t.slug),'gerar-qr-code','criar-cartao-digital','criar-pagina']);
 for(const t of EXPANDED_TOOLS){
  let html=load(t.slug),i=0;
  const dest=path.join(target,'ferramentas',t.slug);fs.mkdirSync(dest,{recursive:true});
  const robots='<meta name="robots" content="noindex,nofollow,noarchive,nosnippet">';
  if(!html.includes(robots)||!html.includes("script-src 'unsafe-inline'")||/<script\b(?!>)/i.test(html))throw Error('Invalid Studio source '+t.slug);
  html=html.replace(robots,'<meta name="robots" content="'+(indexing?'index,follow':'noindex,nofollow,noarchive,nosnippet')+'">')
   .replace('</head>','<link rel="canonical" href="'+esc(origin+'/ferramentas/'+t.slug+'/')+'">\n</head>')
   .replace("script-src 'unsafe-inline'","script-src 'self'")
   .replace(/href="\.\.\/\.\.\/index\.html"/g,'href="/ferramentas/"')
   .replace(/href="\.\.\/([a-z0-9-]+)\/index\.html"/g,(_,slug)=>{if(!routes.has(slug))throw Error('Unknown related route '+slug);return 'href="/ferramentas/'+slug+'/"';})
   .replace(/<script>([\s\S]*?)<\/script>/g,(_,js)=>{const name='runtime-'+(++i)+'.js';fs.writeFileSync(path.join(dest,name),js,'utf8');return '<script src="/ferramentas/'+t.slug+'/'+name+'"></script>';});
  if(indexing)html=html.replace(/<span class="private">[\s\S]*?<\/span>\s*Revisão privada<\/span>/g,'').replace(/<section class="feature feature-premium" aria-labelledby="premium-title">[\s\S]*?<\/section>/g,'');
  if(indexing&&/Revisão privada|id="premium-title"/.test(html.replace(/<style>[\s\S]*?<\/style>/g,'')))throw Error('Private copy remains '+t.slug);
  if(i<1||/<script>/i.test(html)||!html.includes('connect-src \'none\''))throw Error('Incomplete Studio page '+t.slug);
  fs.writeFileSync(path.join(dest,'index.html'),html,'utf8');
 }
}
