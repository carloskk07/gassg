import {guides} from './studio-editorial-guides-v1.mjs';
const entries=new Map(Object.entries(guides).map(([slug,guide])=>['ferramentas/'+slug,guide]));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const SEARCH_INTENT_ROUTES=Object.freeze([...entries.keys()]);
const style='<style>.ts-trust .ts-guide-link{display:inline-flex;align-items:center;gap:5px;min-height:36px;color:#fff;text-decoration:underline;text-underline-offset:3px}.ts-trust .ts-guide-link:hover{color:#ffdc94}.ts-trust .ts-guide-link:focus-visible{outline:3px solid #ffdc94;outline-offset:3px}#ts-search-intent-title{scroll-margin-top:6rem}#ts-search-intent-title:focus-visible{outline:3px solid #a16006;outline-offset:4px}.ts-guide{box-sizing:border-box;min-width:0;max-width:100%;margin:clamp(20px,4vw,38px) 0;padding:clamp(18px,4vw,32px);border:1px solid #cddfd5;border-radius:20px;background:#fff;color:#173c30;line-height:1.6;overflow-wrap:anywhere}.ts-guide h2{color:#123e2e;max-width:42ch;font-size:clamp(1.24rem,2.4vw,1.7rem);letter-spacing:-.035em;line-height:1.22;margin:0 0 .65em}.ts-guide p{font-size:1rem;line-height:1.65;max-width:75ch;margin:.65em 0;color:#365649}.ts-guide .ts-case{margin:1em 0;border-left:4px solid #23805b;padding:12px 16px;border-radius:0 12px 12px 0;background:#eff7f2}.ts-guide .ts-case strong{display:block;color:#10593f;font-size:.84rem}.ts-guide nav{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:12px}.ts-guide a{display:inline-flex;min-width:0;min-height:44px;align-items:center;font-weight:700;font-size:.94rem;text-decoration:underline;text-underline-offset:3px;color:#14634a}.ts-guide a:focus-visible{outline:3px solid #a16006;outline-offset:3px}@media print{.ts-guide{display:none!important}}</style>';

export function applyStudioSearchIntent(html,slug,knownRoutes){
 const entry=entries.get(slug);if(!entry)return html;
 const next='<section class="ts-next"';
 if((html.match(/<title>[^<]*<\/title>/g)||[]).length!==1||(html.match(/<meta name="description" content="[^"]*">/g)||[]).length!==1||html.split(next).length!==2||html.includes('data-studio-search-intent'))throw Error('Unexpected SEO page structure '+slug);
 const targets=new Set();
 for(const [route,label] of entry.links){
  if(!label||targets.has(route)||!knownRoutes.includes('ferramentas/'+route)||slug==='ferramentas/'+route)throw Error('Invalid SEO guide link '+route);
  targets.add(route);
 }
 const links=entry.links.map(([route,label])=>'<a href="/ferramentas/'+esc(route)+'/">'+esc(label)+'</a>').join('');
 const section='<section class="ts-guide" data-studio-search-intent="v1" aria-labelledby="ts-search-intent-title">'+
  '<h2 id="ts-search-intent-title" tabindex="-1">'+esc(entry.heading)+'</h2><p>'+esc(entry.answer)+'</p>'+
  '<p class="ts-case"><strong>Exemplo prático</strong>'+esc(entry.example)+'</p><p>'+esc(entry.tip)+'</p>'+
  '<nav aria-label="Ferramentas deste guia">'+links+'</nav></section>';
 const trust='<div class="ts-trust"';
 const end=html.indexOf('</div>',html.indexOf(trust));
 if(html.split(trust).length!==2||end<0||end>html.indexOf(next))throw Error('Missing guide navigation '+slug);
 const jump='<a class="ts-guide-link" href="#ts-search-intent-title">Ver guia e exemplo <span aria-hidden="true">↓</span></a>';
 const modes='<nav class="ts-modes" aria-label="Opções da ferramenta">'+focusButton+jump+'</nav>';
 const after=html.indexOf('</section>',end);
 if(after<end||after>=html.indexOf(next))throw Error('Missing Studio hero '+slug);
 const linked=html.slice(0,end)+modes+html.slice(end,after+10)+'<div id="ts-start" tabindex="-1"></div>'+html.slice(after+10);
 return linked.replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(entry.title)+'</title>')
 .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc(entry.description)+'">')
 .replace(/<meta property="og:title" content="[^"]*">/,()=>'<meta property="og:title" content="'+esc(entry.title)+'">')
 .replace(/<meta property="og:description" content="[^"]*">/,()=>'<meta property="og:description" content="'+esc(entry.description)+'">')
 .replace('</head>',()=>style+focusStyle+'</head>').replace(next,()=>section+'<a class="ts-return" href="#ts-start">Voltar à ferramenta ↑</a>'+next);
}
import {focusButton,focusStyle} from './studio-focus.mjs';
