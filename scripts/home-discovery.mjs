// Customer only. Reuse the public catalogues, including their release holds.
import {studioToolLabels} from './studio-tool-journeys.mjs';
import {tools} from './fiscal/catalog.mjs';
import fs from 'node:fs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={
 pin:'M12 22s8-8 8-13A8 8 0 1 0 4 9c0 5 8 13 8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 calendar:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM3 10h18M8 3v4m8-4v4m-8 8 3 3 5-5',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3.5 2',
 trade:'M3 8h18v12H3ZM8 8V4h8v4M3 12l9 3 9-3m-9 1v4',
 moto:'M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 17l5-7h6m3 7-5-12h-3m-8 5h4l4 7H5l-2-3m8 3 5-7',
 auto:'M4 10 6 5h12l2 5 2 2v6H2v-6l2-2Zm0 0h16M4 18v3m16-3v3M6 14h2m8 0h2',
 truck:'M2 17V5h12v12H9M2 17h3M14 9h4l4 5v3h-2M14 17h2M14 14h8M9 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 box:'M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5m-9 5v10M7.5 4.5l9 5V13',
 people:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20v-2c0-5 14-5 14 0v2m0-16a4 4 0 0 1 0 8m2 3c2 1 3 2 3 5',
 pdf:'M6 3h9l5 5v12H6zM15 3v6h5M3 7v15h13M9 13h8m-8 3h5',
 qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v5h-2v2h-5',
 estimate:'M8 4H5v17h14V4h-3M8 3h8v4H8zM8 11h8m-8 4h4m3 0h1',
 shop:'M4 12v9h16v-9M2 9l3-6h14l3 6a3.3 3.3 0 0 1-6.7 0 3.3 3.3 0 0 1-6.6 0A3.3 3.3 0 0 1 2 9ZM9 21v-6h6v6',
 mic:'M3 9v6h5l11 4V5L8 9H3ZM8 9v6m-3 0 2 6h4l-2-5m13-6v4',
 tag:'M3 3h9l10 10-9 9L3 12zM9 7.5A1.5 1.5 0 1 1 6 7.5 1.5 1.5 0 1 1 9 7.5Z',
 house:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
 cart:'M2 4h3l3 12h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm10 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
 receipt:'M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2ZM9 10h6m-6 4h4',
 share:'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 11l7-5M8 13l7 5',
 star:'m12 2 3 6.5 7 .9-5 5 .9 7L12 18 6 21.4l1-7-5-5 7-.9z',
 find:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 tax:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 14l6-7M9 7h.1M15 14h.1',
 arrow:'M4 12h16M14 6l6 6-6 6',
 meter:'M2 19V5h20v14zM6 9v6m3-6v6m5-6v6m4-6v6',
 fuel:'M3 21h12M5 21V3h9v18M5 10h9M14 13h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4M19 6v4h3',
 web:'M2 4h20v16H2zM2 9h20M6 6.5h.1M9 6.5h.1M6 13h6M6 16h9',
 card:'M2 5h20v14H2zM6 10h3v4H6zm7 0h5m-5 4h3'
};
const icon=k=>'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const shortcuts=[
 ['calcular-combustivel','Calcular combustível','fuel'],
 ['gerar-codigo-de-barras','Código de barras','meter'],
 ['criar-pagina','Criar site','web'],
 ['criar-cartao-digital','Cartão digital','card'],
 ['unir-pdfs','Unir PDFs','pdf'],
 ['gerar-qr-code','Gerar QR Code','qr'],
 ['gerar-orcamento','Criar orçamento','estimate']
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
   <input id="th-query" type="search" autocomplete="off" maxlength="80" enterkeyhint="search" spellcheck="false" placeholder="Buscar no TAMÃO" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="th-list">
   <button type="button" id="th-submit" aria-label="Ver sugestões">${icon('arrow')}</button>
   <div class="th-pop" hidden><p id="th-caption"></p><div role="listbox" aria-label="Resultados" id="th-list"></div></div>
   <span class="th-sr" role="status" id="th-status"></span>
  </div>
  <button type="button" class="th-local" aria-controls="th-services">${icon('pin')}Serviços locais</button>
  <a href="/ferramentas/">${icon('grid')}Ferramentas grátis</a>
 </div>
</template>
<template id="th-network-entry">
 <section class="th-network" aria-labelledby="th-invite-title">
  <div class="th-invite">
   <div class="th-network-brand">${icon('share')} REDE TAMÃO</div>
   <h1 id="th-invite-title">Indique o TAMÃO para seus amigos.</h1>
   <p>Compartilhe seu link pessoal. As compras elegíveis de quem você indicar podem gerar comissão após a validação.</p>
   <a href="#earn">Simular benefícios e ver regras ${icon('arrow')}</a>
  </div>
  <div class="th-signin">
   <h2>Minha Rede</h2>
   <form method="post" data-tamao-account-context="network" onsubmit="event.preventDefault();return tamaoNetworkSubmit(event)">
    <fieldset class="th-mode" aria-label="Forma de acesso" onchange="tamaoNetworkAccessMode(this.form)">
     <label><input type="radio" name="access" value="login" checked><span>Já tenho conta</span></label>
     <label><input type="radio" name="access" value="register"><span>Criar conta</span></label>
    </fieldset>
    <fieldset name="profile" disabled hidden>
     <label>Nome e sobrenome<input class="input" name="full_name" autocomplete="name" required maxlength="100"></label>
     <label>Telefone com DDD<input class="input" name="phone" type="tel" autocomplete="tel" required maxlength="18"></label>
    </fieldset>
    <label>Seu e-mail<input class="input" type="email" name="email" required maxlength="160" autocomplete="email" placeholder="voce@exemplo.com"></label>
    <button type="submit" name="intent" value="login" class="primary">Receber link de acesso</button>
    <p data-welcome-signup-status role="status" aria-live="polite">Abra o link no e-mail para acessar seus convites e seu extrato.</p>
   </form>
  </div>
 </section>
</template>
<template id="th-nav-icons">${['house','cart','receipt','share','star'].map(icon).join('')}</template>`;
export const quickTools=shortcuts.map(([slug,title])=>'<a href="'+toolURL(slug)+'">'+title+'</a>').join('');
const transport=[
 ['moto','Moto','/?servico=moto#professionals','Pedir uma moto'],
 ['auto','Carro','/?servico=carro#professionals','Pedir um carro'],
 ['truck','Frete','/?servico=fretes#professionals','Pedir um frete'],
 ['box','Entrega','/?servico=entregas#professionals','Pedir uma entrega'],
 ['people','Caronas','/#rides','Encontrar caronas']
];
const workChoices=[
 ['Serviços profissionais','/#advertise'],['Entregas','/?anunciar=entregas#advertise'],
 ['Fretes e mudanças','/?anunciar=fretes#advertise'],['Mototáxi','/?anunciar=moto#advertise'],
 ['Carro ou táxi','/?anunciar=carro#advertise'],['Caronas','/?anunciar=carona#advertise']
];
const feature=(key,title,desc,href)=>`<a href="${href}">${icon(key)}<span><strong>${title}</strong><small>${desc}</small></span>${icon('arrow')}</a>`;
export const highlights=`<section id="th-services" class="th-section" aria-labelledby="th-service-title">
 <h2 id="th-service-title" tabindex="-1">Serviços na sua cidade</h2>
 <nav class="th-feature" aria-label="Profissionais e agenda">
  ${feature('trade','Encontrar profissionais','Busque por profissão e cidade.','/#professionals')}
  ${feature('calendar','Agendar horário','Consulte os horários livres.','/agenda/')}
 </nav>
 <nav class="th-transport" aria-label="Transporte e entregas">${transport.map(([key,label,url,action])=>`<a href="${url}" aria-label="${action}">${icon(key)}${label}</a>`).join('')}</nav>
 <details class="th-work" id="th-work">
  <summary>${icon('mic')}<span>Quero oferecer serviços ou carona</span>${icon('arrow')}</summary>
  <nav aria-label="Escolha o que você quer oferecer">${workChoices.map(([title,url])=>`<a href="${url}">${title}${icon('arrow')}</a>`).join('')}</nav>
  <p>Escolha uma atividade para começar seu anúncio. A publicação depende da análise e da disponibilidade na sua cidade.</p>
 </details>
</section>
<section class="th-section th-studio" aria-labelledby="th-studio-title">
 <div class="th-heading"><h2 id="th-studio-title">TAMÃO Studio</h2><a href="/ferramentas/#ts-tool-search" aria-label="Ver todas as ferramentas">Ver todas ${icon('arrow')}</a></div>
 <nav class="th-tools" aria-label="Ferramentas gratuitas">${shortcuts.map(([slug,title,key])=>`<a href="${toolURL(slug)}">${icon(key)}<span>${title}</span></a>`).join('')}<a href="/reforma-tributaria/">${icon('tax')}<span>Reforma tributária</span></a></nav>
 <nav class="th-personal" aria-label="Meu Studio"><a href="/ferramentas/#ts-personal">Favoritos e recentes</a><a href="/ferramentas/#premium">Extras e kits</a></nav>
</section>
<section class="th-section th-business" aria-labelledby="th-business-title">
 <h2 id="th-business-title">Para o seu negócio</h2>
 <nav class="th-business-links" aria-label="Trabalhe com o TAMÃO">
  ${feature('clock','Criar minha agenda','Receba reservas pelo seu link.','/agenda/?agenda=1&amp;criar=1')}
  ${feature('shop','Cadastrar revenda','Venda gás, água e outros produtos.','/#merchants')}
  ${feature('tag','Divulgar marca','Crie um anúncio para sua cidade.','/#sponsors')}
 </nav>
 <nav class="th-personal" aria-label="Recursos para negócios"><a href="/ferramentas/#ts-gestao">Ferramentas de gestão</a><a href="${toolURL('criar-portfolio')}">Criar portfólio</a></nav>
</section>`;
