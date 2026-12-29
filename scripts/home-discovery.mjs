// Customer only. Reuse the public catalogues, including their release holds.
import {studioToolLabels} from './studio-tool-journeys.mjs';
import {tools} from './fiscal/catalog.mjs';
import fs from 'node:fs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={
 find:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 tax:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 14l6-7M9 7h.1M15 14h.1',
 arrow:'M4 12h16M14 6l6 6-6 6',
 meter:'M2 19V5h20v14zM6 9v6m3-6v6m5-6v6m4-6v6',
 fuel:'M3 21h12M5 21V3h9v18M5 10h9M14 13h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4M19 6v4h3',
 web:'M2 4h20v16H2zM2 9h20M6 6.5h.1M9 6.5h.1M6 13h6M6 16h9',
 card:'M2 5h20v14H2zM6 10h3v4H6zm7 0h5m-5 4h3'
};
const icon=k=>' <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const fiscalURL=id=>'/reforma-tributaria/'+tools.find(t=>t.id===id).slug+'/';
const shortcuts=[
 ['calcular-combustivel','Calcular combustível','fuel'],
 ['gerar-codigo-de-barras','Gerar código de barras','meter'],
 ['criar-pagina','Criar site','web'],
 ['criar-cartao-digital','Criar cartão digital','card']
];
function toolURL(slug){
 if(!Object.hasOwn(studioToolLabels,slug))throw Error('Missing public home tool '+slug);
 return '/ferramentas/'+slug+'/';
}
const groups=[
 ['Minha família',[['market','O que entra na cesta básica?'],['cash','Quanto posso receber de cashback?'],['annual','Como fica meu IR em 2027?']]],
 ['MEI e autônomos',[['mei','Quanto ainda posso faturar?'],['das','Quanto reservar para o DAS?'],['nano','Sou nanoempreendedor?']]],
 ['Empresas',[['simple','Quanto vou pagar no Simples?'],['factor','Meu serviço fica no anexo III ou V?'],['suppliers','Qual fornecedor custa menos?']]]
];
export const homeDescription='Consulte gás e água por CEP, encontre serviços na sua cidade e use ferramentas grátis para calcular impostos, criar sites e organizar PDFs.';
export const homeStyle='<style>'+fs.readFileSync(new URL('./home-discovery.css',import.meta.url),'utf8').trim()+'</style>';
// One inert, compact lookup table outside #app. No additional request or client data.
const questions=new Map(groups.flatMap(([,rows])=>rows));
const directory=[Object.entries(studioToolLabels),tools.map(t=>[t.slug,t.short,t.query+' '+(questions.get(t.id)||'')])];
export const finder=`<template id="home-directory">${esc(JSON.stringify(directory))}</template>
<template id="home-finder-template">
 <div class="th-finder">
  <div class="th-lookup" role="search" aria-label="Busca no TAMÃO">
   <label for="th-query">${icon('find')}<span class="th-sr">Buscar produtos, serviços e ferramentas no TAMÃO</span></label>
   <input id="th-query" type="search" autocomplete="off" maxlength="80" enterkeyhint="search" spellcheck="false" placeholder="Buscar gás, PDF, MEI…" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="th-list">
   <button type="button" id="th-submit" aria-label="Ver sugestões">${icon('arrow')}</button>
   <div class="th-pop" hidden><p id="th-caption"></p><div role="listbox" aria-label="Resultados" id="th-list"></div></div>
   <span class="th-sr" role="status" id="th-status"></span>
  </div>
  <a href="/ferramentas/">${icon('grid')}Ferramentas grátis</a>
  <a href="/reforma-tributaria/">${icon('tax')}Reforma tributária</a>
 </div>
</template>`;
export const quickTools=shortcuts.map(([slug,title])=>'<a href="'+toolURL(slug)+'">'+title+'</a>').join('');
export const highlights=`<section class="th-tax" aria-labelledby="th-tax-title">
 <div class="th-head"><div><span class="section-kicker">Reforma tributária · 2027</span><h2 id="th-tax-title">O que muda no seu bolso?</h2></div>
 <a href="/reforma-tributaria/">Ver as ${tools.length} ferramentas grátis ${icon('arrow')}</a></div>
 <div class="th-profiles" role="group" aria-label="Escolha seu perfil">${groups.map(([name],i)=>`<button type="button" aria-pressed="${i===0}" aria-controls="th-topics-${i}">${name}</button>`).join('')}</div>
 ${groups.map(([name,questions],i)=>`<nav id="th-topics-${i}" aria-label="${name}" ${i?'hidden':''}>${questions.map(([id,q])=>`<a href="${fiscalURL(id)}"><span>${q}</span>${icon('arrow')}</a>`).join('')}</nav>`).join('')}
</section>
<nav class="th-tools" aria-label="Atalhos de ferramentas grátis">${shortcuts.map(([slug,title,key])=>`<a href="${toolURL(slug)}">${icon(key)}<span>${title}</span></a>`).join('')}</nav>`;
