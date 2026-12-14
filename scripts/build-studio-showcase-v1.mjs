// Only the customer build uses this module. Never ship the generators, test
// data, pricing rules, contracts or account identifiers in the public pages.
import fs from 'node:fs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {studioStoreIndex} from './build-studio-store-index-v1.mjs';
import {previewFor} from './studio-showcase-preview-v1.mjs';

const css=fs.readFileSync(new URL('./studio-showcase-v1.css',import.meta.url),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=cents=>'R$ '+(cents/100).toFixed(2).replace('.',',');
const names={extra:'Extra',planner:'Planejador',suite:'Suíte'};
const jewel='<span class="tp-jewel" aria-hidden="true"><svg width="27" height="27" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="m4 9 7 6 5-10 5 10 7-6-3 14H7L4 9ZM9 27h14"/><path d="M16 16v3"/></svg></span>';
const arrow='<span class="tp-arrow" aria-hidden="true"></span>';
function action(p,live){
 const href=live?'/?pacote='+p.key+'#studio':'/?tamao_help=cliente&amp;modulo=studio&amp;studio_interesse='+p.key+'#contact';
 const label=live?'Comprar por '+money(p.cents):'Quero comprar na abertura';
 return '<a class="tp-go" href="'+href+'" target="_blank" rel="nofollow noopener noreferrer" referrerpolicy="no-referrer" aria-label="'+label+' · '+names[p.kind]+' '+esc(p.title)+' (abre em outra aba)">'+label+' <span aria-hidden="true">↗</span></a>';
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
function extra(p,live){
 const {benefit,fields,headers,rows,formats,note}=previewFor(p.slug);
 const tags=values=>'<ul>'+[...new Set(values)].map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>';
 const line=(values,tag)=>'<tr>'+values.map(v=>'<'+tag+'>'+esc(v)+'</'+tag+'>').join('')+'</tr>';
 const output=headers?
  '<table><caption>Exemplo de resultado</caption><thead>'+line(headers,'th')+'</thead><tbody>'+
  rows.map(row=>line(row,'td')).join('')+'</tbody></table>':
  (formats.length?'<h3>Opções do pacote</h3>'+tags(formats):'')+'<p>'+esc(note)+'</p>';
 const card='<section id="studio-premium" class="tp-box tp-extra" aria-labelledby="tp-title">'+
  '<div class="tp-head">'+jewel+'<div class="tp-copy"><span class="tp-label">Studio Premium</span>'+
  '<h2 id="tp-title">'+esc(p.title)+'</h2><p>'+esc(benefit)+'</p></div>'+
  '<div class="tp-buy">'+action(p,live)+'<small>'+(live?'':money(p.cents)+' · ')+terms(live)+'</small></div></div>'+
  '<div class="tp-options"><a href="#usar-gratis">Usar grátis ↓</a></div>'+
  '<details id="tp-preview"><summary>Ver por dentro '+arrow+'</summary>'+
  '<div class="tp-body"><div class="tp-preview">'+output+
  '<h3>O que você personaliza</h3>'+tags(fields)+'</div>'+
  '<div class="tp-choice"><h3>Como funciona</h3>'+
  '<p>Após a confirmação do Pix, baixe o ZIP em Minhas compras. Extraia e abra o HTML no navegador. Seus dados ficam no aparelho.</p>'+
  '<p>Use o arquivo mesmo sem internet. Você tem 30 dias após a liberação para baixar novamente o mesmo pacote.</p>'+
  '<a class="tp-link" href="/ferramentas/#premium">Ver pacotes por profissão</a></div></div></details></section>';
 return card+'<div id="usar-gratis" tabindex="-1"></div>';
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
 const extraOptions=extras.slice().sort((a,b)=>a.title.localeCompare(b.title,'pt-BR')).map(p=>
  '<option value="'+p.slug+'">'+esc(p.title)+' · '+money(p.cents)+'</option>').join('');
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
 return '<details id="premium" class="tp-box tp-directory">'+summary('Studio Premium para o seu dia a dia',note,'<b>'+suites.length+' áreas</b>','Ver ofertas')+
  '<div class="tp-directory-body"><div class="tp-pick" hidden><label for="tp-extra">Escolha um extra para sua ferramenta</label>'+
  '<div><select id="tp-extra">'+extraOptions+'</select><a id="tp-view" class="tp-link">Ver extra →</a></div></div>'+
  '<label for="tp-sector">Qual é a sua atividade?</label>'+
  '<select id="tp-sector">'+options.join('')+'</select><div aria-live="polite">'+rows.join('')+'</div></div></details>'+
  '<script defer src="/ferramentas/pacotes-v1.js"></script>';
}
function decorate(html,card,hub=false){
 if(html.includes('class="tp-box')||html.split('</head>').length!==2)throw Error('STUDIO_SHOWCASE_LINK_TARGET');
 const hero=hub?/<div class="ts-search">[\s\S]*?<\/div><\/section>/g:
  /<div class="ts-trust"[^>]*>[^\n]*?<\/div>\s*(?:<\/div>\s*)?<\/section>/g;
 if(html.match(hero)?.length!==1)throw Error('STUDIO_SHOWCASE_HERO');
 const style=html.includes("style-src 'unsafe-inline'")?'<style>'+css+'</style>':'<link rel="stylesheet" href="/ferramentas/premium-20261214.css">';
 return html.replace('</head>',()=>style+'</head>').replace(hero,match=>match+card);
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
  const original=fs.readFileSync(dest,'utf8');
  const reminder='<aside class="tp-return"><a href="#studio-premium">'+jewel+'<span><small>Studio Premium</small>'+
   esc(p.title)+'</span><b>'+money(p.cents)+' →</b></a></aside>';
  const related=/<(?:section|aside|div) [^>]*aria-labelledby="ts-next-title"/;
  if(!related.test(original))throw Error('STUDIO_SHOWCASE_END '+p.slug);
  pages.push([dest,decorate(original.replace(related,m=>reminder+m),extra(p,live))]);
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
 pages.push([path.join(dir,'premium-20261214.css'),css]);
 // The contact form resolves a single public ID on demand. Nothing from the
 // tool, the URL or the customer account is submitted by opening a link.
 pages.push([path.join(dir,'interesse-v1.mjs'),'const titles=new Map('+JSON.stringify(interests)+');\n'+
  fs.readFileSync(new URL('./studio-showcase-interest-v1.mjs',import.meta.url),'utf8')]);
 pages.push([path.join(dir,'pacotes-v1.js'),fs.readFileSync(new URL('./studio-showcase-sectors-v1.js',import.meta.url),'utf8')]);
 for(const [dest,body] of pages)fs.writeFileSync(dest,body,'utf8');
 return {products:products.length,available:released.size};
}
