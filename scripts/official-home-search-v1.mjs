// Only the official indexable customer homepage receives the site identity.
// No executable inline code, new runtime dependencies or speculative claims.
export const OFFICIAL_CUSTOMER_TITLE='TAMÃO | Compras locais, serviços e ferramentas gratuitas';
export function hasExactPortalTitle(html,expected){
 const head=String(html).match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0];
 const titles=[...(head||'').matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)];
 return titles.length===1&&titles[0][1].trim()===expected;
}
export function applyOfficialHomeSearch(html,origin){
 if(origin!=='https://tamao.com.br')return html;
 if(html.includes('data-tamao-site-identity')||!/<title>[^<]+<\/title>/.test(html)||!html.includes('</head>')||!html.includes('<h1>Preparando o TAMÃO</h1>'))throw Error('SEO_HOME_CONTRACT_CHANGED');
 const title=OFFICIAL_CUSTOMER_TITLE;
 const description='Consulte gás, água e essenciais por CEP, encontre profissionais e agendas disponíveis e use as ferramentas gratuitas do TAMÃO Studio, sem cadastro nas ferramentas básicas.';
 const identity={"@context":"https://schema.org","@type":"WebSite","name":"TAMÃO","alternateName":["Tamao","tamao.com.br"],"url":origin+'/'};
 const fallback='<noscript><p>Ative o JavaScript para consultar produtos, fazer pedidos ou cadastrar sua empresa. Você também pode conhecer estas páginas:</p><ul><li><a href="/como-funciona/">Como comprar e comparar ofertas</a></li><li><a href="/profissionais/">Encontrar profissionais</a></li><li><a href="/agenda/">Agenda de serviços</a></li><li><a href="/ferramentas/">Ferramentas gratuitas do Studio</a></li><li><a href="/para-revendas/">TAMÃO para revendas</a></li><li><a href="/indicacoes/">Rede de indicações</a></li></ul></noscript>';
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
 .replace(before,()=>fallback)
 .replace('</head>',()=>'<script type="application/ld+json" data-tamao-site-identity="v1">'+JSON.stringify(identity)+'</script>\n</head>');
}
