// Only the official indexable customer homepage receives the site identity.
// No executable inline code, new runtime dependencies or speculative claims.
import {finder,highlights,homeStyle,homeDescription,quickTools} from './home-discovery.mjs';
import {OFFICIAL_CUSTOMER_TITLE} from '../supabase/functions/_shared/portal-title-contract.mjs';
export {OFFICIAL_CUSTOMER_TITLE,hasExactPortalTitle} from '../supabase/functions/_shared/portal-title-contract.mjs';
// Keep the campaign's real price, stock and registration controls. The public
// home has a single service directory and a single benefits area.
function customerSections(html){
 const campaign=html.match(/<template id="tamao-coupon-home-template">([\s\S]*?)<\/template>/)?.[1];
 const controls=campaign?.match(/<aside class="tamao-coupon-price-board"[\s\S]*?(?=\s*<div class="tamao-coupon-banner-tags")/)?.[0];
 const terms=html.match(/<details class="tamao-benefits-details"><summary>Como funcionam os benefícios e campanhas\?<\/summary>\s*(<p>[\s\S]*?<\/p>)/)?.[1];
 if(!controls?.includes('data-welcome-signup-status')||!terms)throw Error('HOME_CAMPAIGN_CONTRACT_CHANGED');
 const banner=`<section class="tamao-coupon-banner" aria-label="Clube e indicações">
   <div class="th-rewards">
    <div><h2>Clube TAMÃO</h2><p>Consulte seus cupons e acompanhe o cashback nas compras elegíveis.</p>
     <button type="button" onclick="go('club')">Abrir meu Clube <span aria-hidden="true">→</span></button></div>
    <div><h2>Rede de indicações</h2><p>Indique amigos com seu link pessoal e acompanhe as compras elegíveis.</p>
     <button type="button" onclick="go('refer')">Acessar minha Rede <span aria-hidden="true">→</span></button></div>
   </div>
   ${controls}
   <details class="th-conditions"><summary>Como funcionam os benefícios?</summary>${terms}<button type="button" onclick="go('earn')">Simular benefícios da Rede <span aria-hidden="true">→</span></button></details>
  </section>`;
 function replace(id,body){
  const pattern=new RegExp('<template id="'+id+'">[\\s\\S]*?<\\/template>','g');
  if((html.match(pattern)||[]).length!==1)throw Error('HOME_TEMPLATE_CHANGED '+id);
  html=html.replace(pattern,()=>body);
 }
 replace('tamao-home-journeys-template',finder+'<template id="tamao-home-journeys-template">'+highlights+'</template>');
 replace('tamao-home-strip-template','');
 replace('tamao-home-benefits-template','');
 replace('tamao-coupon-home-template','<template id="tamao-coupon-home-template">'+banner+'</template>');
 // The account menu goes directly to the member's panel. The public guide stays in the header.
 const entry='<a class="tamao-account-entry" href="#earn">';
 if(html.split(entry).length!==2)throw Error('HOME_ACCOUNT_ENTRY_CHANGED');
 const manage='<a class="tamao-account-entry" href="/agenda/">';
 if(html.split(manage).length!==2)throw Error('HOME_AGENDA_ENTRY_CHANGED');
 return html.replace(entry,'<a class="tamao-account-entry" href="#refer">')
  .replace(manage,'<a class="tamao-account-entry" href="/agenda/?agenda=1&amp;criar=1">');
}
export function applyOfficialHomeSearch(html,origin){
 if(origin!=='https://tamao.com.br')return html;
 if(html.includes('data-tamao-site-identity')||!/<title>[^<]+<\/title>/.test(html)||!html.includes('</head>')||!html.includes('<h1>Preparando o TAMÃO</h1>'))throw Error('SEO_HOME_CONTRACT_CHANGED');
 const title=OFFICIAL_CUSTOMER_TITLE;
 const description=homeDescription;
 const identity={"@context":"https://schema.org","@type":"WebSite","name":"TAMÃO","alternateName":["Tamao","tamao.com.br"],"url":origin+'/'};
 const fallback='<noscript><p>Ative o JavaScript para consultar produtos, fazer pedidos ou cadastrar sua empresa. Conheça também o <a href="/para-revendas/">TAMÃO para revendas</a> e a <a href="/indicacoes/">rede de indicações</a>.</p></noscript>';
 // Static routes stay available on slow connections before the app takes over.
 const links='<nav aria-label="Acesso rápido" style="display:flex;flex-wrap:wrap;gap:8px 16px;font-size:.9rem;max-width:1100px;margin:0 auto;width:100%"><a href="/ferramentas/">Ferramentas grátis</a><a href="/reforma-tributaria/">Reforma tributária</a><a href="/como-funciona/">Como comprar</a><a href="/profissionais/">Profissionais</a><a href="/agenda/">Agenda</a><a href="/caronas/">Caronas</a>'+quickTools+'</nav>';
 const before='<noscript><p>Ative o JavaScript no navegador para consultar produtos, fazer pedidos ou cadastrar sua empresa.</p></noscript>';
 if(html.split(before).length!==2)throw Error('SEO_HOME_FALLBACK_CHANGED');
 return customerSections(html)
 .replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+'</title>')
 .replace(/<meta name="description" content="[^"]*" \/>/,()=>'<meta name="description" content="'+description+'" />')
 .replace(/<meta property="og:title" content="[^"]*" \/>/,()=>'<meta property="og:title" content="'+title+'" />')
 .replace(/<meta property="og:description" content="[^"]*" \/>/,()=>'<meta property="og:description" content="'+description+'" />')
 .replace(/<meta name="twitter:title" content="[^"]*" \/>/,()=>'<meta name="twitter:title" content="'+title+'" />')
 .replace(/<meta name="twitter:description" content="[^"]*" \/>/,()=>'<meta name="twitter:description" content="'+description+'" />')
 .replace('<h1>Preparando o TAMÃO</h1>','<h1>Compras, serviços e ferramentas do TAMÃO</h1>')
 .replace('<p>Carregando preços, serviços e vantagens disponíveis.</p>','<p><span data-nosnippet>Carregando preços, serviços e vantagens disponíveis.</span></p>')
 .replace(before,()=>links+fallback)
 .replace('</head>',()=>homeStyle+'<script type="application/ld+json" data-tamao-site-identity="v1">'+JSON.stringify(identity)+'</script>\n</head>');
}
