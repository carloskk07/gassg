// Use the final, already escaped metadata from all three generators. Never
// serialize account information, form values or campaign URLs into previews.
export function studioSearchSurface(html,canonical){
 const split=html.indexOf('</head>');
 if(split<0)throw Error('STUDIO_HEAD '+canonical);
 let head=html.slice(0,split);
 const tail=html.slice(split);
 function read(re){
  const m=[...head.matchAll(re)];
  if(m.length!==1||!m[0][1].trim())throw Error('STUDIO_HEAD_FIELD '+canonical);
  return m[0][1];
 }
 const title=read(/<title>([^<]+)<\/title>/g);
 const desc=read(/<meta name="description" content="([^"]+)">/g);
 if(read(/<link rel="canonical" href="([^"]+)">/g)!==canonical)throw Error('STUDIO_PREVIEW_URL '+canonical);
 head=head.replace(/<meta property="og:(?:type|title|description|url|site_name|locale)" content="[^"]*">/g,'')
          .replace(/<meta name="twitter:(?:card|title|description)" content="[^"]*">/g,'');
 const meta=(attr,key,value)=>'<meta '+attr+'="'+key+'" content="'+value+'">';
 const og={type:'website',site_name:'TAMÃO',locale:'pt_BR',url:canonical,title,description:desc};
 const card={card:'summary',title,description:desc};
 for(const [k,v] of Object.entries(og))head+=meta('property','og:'+k,v);
 for(const [k,v] of Object.entries(card))head+=meta('name','twitter:'+k,v);
 // Keep image policies of offline tools intact, including data-only documents.
 const images=head.match(/\bimg-src\s+([^;"]+)/)?.[1];
 if((!images||images.split(/\s+/).includes("'self'"))&&!head.includes('rel="icon"'))head+='<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">';
 else if(images?.split(/\s+/).includes('data:')&&!head.includes('rel="icon"')){
  const logo=tail.match(/class="ts-logo"[^>]*><img src="(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)"/)?.[1];
  if(logo)head+='<link rel="icon" href="'+logo+'" type="image/svg+xml">';
 }
 return head+tail;
}

// Old bookmarks stay noindex. Each fallback describes only a capability
// that is actually in the active catalog, without a redirect or a sale.
const alternatives={
 'criar-cartao-de-visita':['criar-cartao-digital','Criar cartão digital em PNG','Para enviar seu contato pelo celular, monte um cartão com nome, atividade e telefone.'],
 'criar-banner':['redimensionar-imagem','Ajustar as dimensões da arte','Se você já tem uma arte, ajuste a largura e a altura em pixels.'],
 'criar-etiquetas':['gerar-codigo-de-barras','Gerar código de barras EAN-13','Se já tem o número do produto, confira o dígito e baixe o código para incluir na sua etiqueta.'],
 'criar-post':['criar-legenda','Preparar legenda para publicação','Organize a mensagem que vai acompanhar a foto na rede social.'],
 'criar-panfleto':['criar-pagina-comercial','Montar uma página comercial','Reúna o que você oferece e o contato em uma página HTML.'],
 'criar-convite':['criar-pagina-evento','Criar página do evento','Compartilhe programação, local e data em um arquivo HTML.'],
 'criar-logotipo':['extrair-paleta','Extrair a paleta de uma imagem','Se você já tem uma referência visual, identifique as cores para outros materiais.'],
 'criar-anuncio':['gerar-descricao-comercial','Preparar a descrição da oferta','Descreva o produto e organize os pontos principais da oferta em texto.'],
 'criar-certificado':['editar-documento','Abrir o editor de documentos','Para preparar o texto, organize o título e os parágrafos em um documento simples.'],
 'gerar-imagem':['criar-colagem','Fazer uma colagem de fotos','Combine de duas a nove imagens que você já tem em uma nova composição.'],
 'baixar-artes-digitais':['editar-fotografia','Editar uma fotografia','Se já tem uma foto, ajuste a iluminação, o contraste e as cores.']
};
export function archivedAlternative(slug,active){
 const option=alternatives[slug];
 if(!option)return '';
 const [target,label,description]=option;
 if(!active.includes('ferramentas/'+target))return '';
 return '<div class="ts-section" data-studio-alternative><h2>Outra opção gratuita</h2><p>'+description+'</p><a class="ts-all" href="/ferramentas/'+target+'/">'+label+' →</a></div>';
}
