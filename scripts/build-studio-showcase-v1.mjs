// Only the customer build uses this module. Never ship the generators, test
// data, pricing rules, contracts or account identifiers in the public pages.
import fs from 'node:fs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {studioStoreIndex} from './build-studio-store-index-v1.mjs';
import {editions} from './studio-offline-catalog-v1.mjs';
import {offlineDefinition} from './studio-offline-tools-v1.mjs';

const css=fs.readFileSync(new URL('./studio-showcase-v1.css',import.meta.url),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=cents=>'R$ '+(cents/100).toFixed(2).replace('.',',');
const names={extra:'Extra',planner:'Planejador',suite:'Suíte'};
const jewel='<span class="tp-jewel" aria-hidden="true"><svg width="27" height="27" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="m4 9 7 6 5-10 5 10 7-6-3 14H7L4 9ZM9 27h14"/><path d="M16 16v3"/></svg></span>';
const arrow='<span class="tp-arrow" aria-hidden="true"></span>';
function action(p,live){
 const href=live?'/?pacote='+p.key+'#studio':'/?tamao_help=cliente&amp;modulo=studio&amp;studio_interesse='+p.key+'#contact';
 const label=live?'Comprar por '+money(p.cents):'Tenho interesse';
 return '<a class="tp-go" href="'+href+'" target="_blank" rel="nofollow noopener noreferrer" referrerpolicy="no-referrer" aria-label="'+label+' · '+names[p.kind]+' '+esc(p.title)+' (abre em outra aba)">'+label+' <span aria-hidden="true">↗</span></a>';
}
function terms(live){
 return live?'Compra única por Pix. Confira as condições antes de pagar.':
  'Registre seu interesse antes da abertura das vendas, sem cobrança ou reserva.';
}
function summary(title,subtitle,price,button){
 return '<summary>'+jewel+'<span class="tp-copy"><span class="tp-label">Studio Premium</span>'+
   '<strong>'+esc(title)+'</strong><span class="tp-sub">'+esc(subtitle)+'</span></span>'+
   '<span class="tp-price">'+price+'</span><span class="tp-more"><span>'+button+'</span>'+arrow+'</span></summary>';
}
function extra(p,live){
 // Preview actual field labels only. No sample values, computation or DOM inputs.
 const edition=editions.get(p.slug),table=offlineDefinition(p.slug);
 const fields=edition?edition.fields.map(f=>f[0]):table?.fields;
 if(!fields?.length)throw Error('STUDIO_MISSING_PREVIEW '+p.slug);
 const labels=[...new Set(fields.flatMap(s=>s.split('|')).map(s=>s.trim()).filter(Boolean))];
 const tags=labels.slice(0,6).map(s=>'<li>'+esc(s)+'</li>').join('');
 const price='<b>'+money(p.cents)+'</b><small>'+(live?'Compra única':'Em breve')+'</small>';
 return '<details id="studio-premium" class="tp-box">'+summary(p.title,p.description,price,live?'Ver e comprar':'Ver extra')+
   '<div class="tp-body"><div class="tp-preview"><h2>Por dentro do extra</h2><ul>'+tags+'</ul>'+
   '<p>Baixe o ZIP, extraia os arquivos e abra a ferramenta no navegador, mesmo sem internet. A versão gratuita continua disponível.</p></div>'+
   '<div class="tp-choice">'+action(p,live)+'<p>'+terms(live)+'</p>'+
   '<a class="tp-link" href="/ferramentas/#premium">Ver planejadores e suítes</a></div></div></details>';
}
function profession(p,live){
 return '<article class="tp-plan"><h3>'+names[p.kind]+' <span>'+money(p.cents)+'</span></h3>'+
  '<p>'+esc(p.description)+'</p>'+action(p,live)+'<small>'+terms(live)+'</small></article>';
}
function directory(products,released){
 const suites=products.filter(p=>p.kind==='suite').sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
 const plans=new Map(products.filter(p=>p.kind==='planner').map(p=>[p.sector,p]));
 const extras=products.filter(p=>p.kind==='extra');
 const options=[],rows=[];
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
 return '<details id="premium" class="tp-box tp-directory">'+summary('Ferramentas e pacotes profissionais',note,'<b>'+suites.length+' áreas</b>','Ver pacotes')+
  '<div class="tp-directory-body"><label for="tp-sector">Qual é a sua atividade?</label>'+
  '<select id="tp-sector">'+options.join('')+'</select><div aria-live="polite">'+rows.join('')+'</div></div></details>'+
  '<script defer src="/ferramentas/pacotes-v1.js"></script>';
}
function decorate(html,card,hub=false){
 if(html.includes('class="tp-box')||html.split('</head>').length!==2)throw Error('STUDIO_SHOWCASE_LINK_TARGET');
 const hero=hub?/<div class="ts-search">[\s\S]*?<\/div><\/section>/g:
  /<div class="ts-trust"[^>]*>[^\n]*?<\/div>\s*(?:<\/div>\s*)?<\/section>/g;
 if(html.match(hero)?.length!==1)throw Error('STUDIO_SHOWCASE_HERO');
 return html.replace('</head>',()=>'<style>'+css+'</style></head>').replace(hero,match=>match+card);
}

export function writeStudioShowcase(target,approvals){
 const released=new Set(approvals===null?[]:studioStoreIndex(approvals).map(entry=>entry.key));
 const dir=path.join(target,'ferramentas');
 const file=path.join(dir,'index.html'),pages=[],products=[],tools=new Map(),interests=[];
 for(const p of MONEY_PRODUCTS){
  if(p.delivery!=='server'||!/^studio_(micro|suite|planner)_[a-z0-9_]+$/.test(p.key)||
     !/^[a-z0-9-]+$/.test(p.slug||p.sector||''))throw Error('STUDIO_SHOWCASE_PRODUCT');
  const live=released.has(p.key);
  products.push(p);
  if(!live)interests.push([p.key,names[p.kind]+' · '+p.title]);
  if(p.kind!=='extra')continue;
  const dest=path.join(dir,p.slug,'index.html');
  pages.push([dest,decorate(fs.readFileSync(dest,'utf8'),extra(p,live))]);
  tools.set(p.slug,p);
 }
 const hub=fs.readFileSync(file,'utf8').replace(/<a class="ts-card" href="\/ferramentas\/([a-z0-9-]+)\/">[\s\S]*?<\/a>/g,(card,slug)=>{
  const p=tools.get(slug);
  const badge='<span class="ts-free">Grátis</span>';
  if(!p||!tools.delete(slug)||card.split(badge).length!==2)throw Error('STUDIO_SHOWCASE_TOOL '+slug);
  return card.replace(badge,()=>'<span class="tp-badges">'+badge+'<span class="tp-tag">Premium '+money(p.cents)+'</span></span>');
 });
 if(tools.size)throw Error('STUDIO_SHOWCASE_COVERAGE');
 pages.push([file,decorate(hub,directory(products,released),true)]);
 // The contact form resolves a single public ID on demand. Nothing from the
 // tool, the URL or the customer account is submitted by opening a link.
 pages.push([path.join(dir,'interesse-v1.mjs'),'const titles=new Map('+JSON.stringify(interests)+');\n'+
  fs.readFileSync(new URL('./studio-showcase-interest-v1.mjs',import.meta.url),'utf8')]);
 pages.push([path.join(dir,'pacotes-v1.js'),fs.readFileSync(new URL('./studio-showcase-sectors-v1.js',import.meta.url),'utf8')]);
 for(const [dest,body] of pages)fs.writeFileSync(dest,body,'utf8');
 return {products:products.length,available:released.size};
}
