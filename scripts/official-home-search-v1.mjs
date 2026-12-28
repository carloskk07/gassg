// Only the official indexable customer homepage receives the site identity.
// No executable inline code, new runtime dependencies or speculative claims.
import {OFFICIAL_CUSTOMER_TITLE} from '../supabase/functions/_shared/portal-title-contract.mjs';
export {OFFICIAL_CUSTOMER_TITLE,hasExactPortalTitle} from '../supabase/functions/_shared/portal-title-contract.mjs';
export function applyOfficialHomeSearch(html,origin){
 if(origin!=='https://tamao.com.br')return html;
 if(html.includes('data-tamao-site-identity')||!/<title>[^<]+<\/title>/.test(html)||!html.includes('</head>')||!html.includes('<h1>Preparando o TAMÃO</h1>'))throw Error('SEO_HOME_CONTRACT_CHANGED');
 const title=OFFICIAL_CUSTOMER_TITLE;
 const description='Consulte ofertas de gás e água pelo CEP, procure profissionais e horários na sua cidade ou use ferramentas grátis para editar imagens, criar páginas e organizar PDFs.';
 const identity={"@context":"https://schema.org","@type":"WebSite","name":"TAMÃO","alternateName":["Tamao","tamao.com.br"],"url":origin+'/'};
 const fallback='<noscript><p>Ative o JavaScript para consultar produtos, fazer pedidos ou cadastrar sua empresa. Conheça também o <a href="/para-revendas/">TAMÃO para revendas</a> e a <a href="/indicacoes/">rede de indicações</a>.</p></noscript>';
 // Static routes stay available on slow connections before the app takes over.
 const links='<nav aria-label="Acesso rápido" style="display:flex;flex-wrap:wrap;gap:8px 16px;font-size:.9rem;max-width:1100px;margin:0 auto;width:100%"><a href="/ferramentas/">Ferramentas grátis</a><a href="/reforma-tributaria/">Reforma tributária</a><a href="/como-funciona/">Como comprar</a><a href="/profissionais/">Profissionais</a><a href="/agenda/">Agenda</a><a href="/caronas/">Caronas</a></nav>';
 const before='<noscript><p>Ative o JavaScript no navegador para consultar produtos, fazer pedidos ou cadastrar sua empresa.</p></noscript>';
 if(html.split(before).length!==2)throw Error('SEO_HOME_FALLBACK_CHANGED');
 return html
 .replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+'</title>')
 .replace(/<meta name="description" content="[^"]*" \/>/,()=>'<meta name="description" content="'+description+'" />')
 .replace(/<meta property="og:title" content="[^"]*" \/>/,()=>'<meta property="og:title" content="'+title+'" />')
 .replace(/<meta property="og:description" content="[^"]*" \/>/,()=>'<meta property="og:description" content="'+description+'" />')
 .replace(/<meta name="twitter:title" content="[^"]*" \/>/,()=>'<meta name="twitter:title" content="'+title+'" />')
 .replace(/<meta name="twitter:description" content="[^"]*" \/>/,()=>'<meta name="twitter:description" content="'+description+'" />')
 .replace('<h1>Preparando o TAMÃO</h1>','<h1>Compras, serviços e ferramentas do TAMÃO</h1>')
 .replace('<p>Carregando preços, serviços e vantagens disponíveis.</p>','<p><span data-nosnippet>Carregando preços, serviços e vantagens disponíveis.</span></p>')
 .replace(before,()=>links+fallback)
 .replace('<span>Seu Studio:</span>','<span>Seu Studio:</span><a href="/reforma-tributaria/">Reforma tributária</a>')
 .replace('<a href="#rides">Caronas</a>','<a href="#rides">Caronas</a><a href="/caronas/">Como combinar uma carona</a>')
 .replace('<a href="/ferramentas/#ts-gestao">Ferramentas de gestão</a>','<a href="/ferramentas/#ts-gestao">Ferramentas de gestão</a><a href="/ferramentas/criar-portfolio/">Criar portfólio</a>')
 .replace('</head>',()=>'<script type="application/ld+json" data-tamao-site-identity="v1">'+JSON.stringify(identity)+'</script>\n</head>');
}
