// Curated guidance for four existing search intents; no new URLs, scripts or tracking.
const entries=Object.freeze({
  "ferramentas/criar-cartao-de-visita": {
    "title": "Criar cartão de visita grátis online para imprimir | TAMÃO",
    "description": "Faça seu cartão de visita horizontal com nome, profissão e contato. Personalize as cores e baixe a arte para imprimir, gratuitamente.",
    "heading": "Cartão de visita para entregar aos clientes",
    "steps": [
      "Informe o nome ou a marca, a atividade e os contatos que deseja divulgar.",
      "Ajuste a apresentação e confira a arte antes de baixar.",
      "Confira as margens e a escala de impressão com sua gráfica antes de produzir várias cópias."
    ],
    "note": "Para enviar uma imagem de apresentação pelo celular, use o cartão digital. Para impressão, escolha o cartão de visita.",
    "links": [
      [
        "criar-cartao-digital",
        "Criar cartão digital para WhatsApp"
      ],
      [
        "gerar-qr-code",
        "Gerar QR Code de contato ou site"
      ]
    ]
  },
  "ferramentas/criar-cartao-digital": {
    "title": "Criar cartão digital grátis para WhatsApp em PNG | TAMÃO",
    "description": "Crie uma imagem de apresentação pessoal ou profissional de 1200 × 675 px, com nome e contato. Baixe em PNG e envie pelo WhatsApp.",
    "heading": "Um cartão digital para compartilhar pelo celular",
    "steps": [
      "Escolha nome, apresentação e um contato que possa ser divulgado.",
      "Selecione um estilo e verifique a leitura na prévia.",
      "Baixe o PNG de 1200 × 675 px e anexe a imagem na conversa."
    ],
    "note": "O cartão é uma imagem, não uma página com botões clicáveis. Para impressão, use o cartão de visita; para links clicáveis, crie uma página HTML.",
    "links": [
      [
        "criar-cartao-de-visita",
        "Criar cartão de visita para imprimir"
      ],
      [
        "criar-pagina",
        "Criar página HTML com links"
      ]
    ]
  },
  "ferramentas/criar-pagina": {
    "title": "Criar página HTML grátis online com textos e links | TAMÃO",
    "description": "Monte uma página pessoal ou profissional com até oito blocos, temas e links. Baixe HTML e projeto JSON editável, sem hospedagem automática.",
    "heading": "Crie uma página HTML sem começar do código",
    "steps": [
      "Informe título e apresentação do negócio, projeto ou perfil.",
      "Organize até oito blocos de texto ou links e escolha um tema.",
      "Baixe o HTML para abrir no navegador e o JSON para editar depois."
    ],
    "note": "O arquivo não ganha um endereço público automaticamente. Para divulgar uma página na internet, será necessário hospedá-la separadamente.",
    "links": [
      [
        "criar-link-na-bio",
        "Organizar links para sua bio"
      ],
      [
        "criar-pagina-comercial",
        "Criar apresentação comercial"
      ]
    ]
  },
  "ferramentas/redimensionar-imagem": {
    "title": "Redimensionar imagem online grátis por largura e altura | TAMÃO",
    "description": "Altere largura e altura de imagens PNG, JPEG e WebP em pixels, com opção de manter a proporção. Faça o ajuste no dispositivo, sem cadastro.",
    "heading": "Como alterar o tamanho de uma imagem em pixels",
    "steps": [
      "Escolha um arquivo PNG, JPEG ou WebP.",
      "Defina a largura e a altura. Mantenha a proporção para evitar deformações.",
      "Confira o resultado e baixe a imagem redimensionada."
    ],
    "note": "Redimensionar altera as dimensões em pixels. Para reduzir o peso do arquivo, use o compressor; para retirar partes da foto, use o cortador.",
    "links": [
      [
        "comprimir-imagem",
        "Comprimir imagem"
      ],
      [
        "cortar-imagem",
        "Cortar imagem"
      ]
    ]
  }
});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const SEARCH_INTENT_ROUTES=Object.freeze(Object.keys(entries));
export function applyStudioSearchIntent(html,slug,knownRoutes){
 const entry=entries[slug];if(!entry)return html;
 if((html.match(/<title>[^<]*<\/title>/g)||[]).length!==1||(html.match(/<meta name="description" content="[^"]*">/g)||[]).length!==1||!html.includes('</main>')||html.includes('data-studio-search-intent'))throw Error('Unexpected SEO page structure '+slug);
 for(const [route] of entry.links)if(!knownRoutes.includes('ferramentas/'+route)||slug==='ferramentas/'+route)throw Error('Invalid SEO guide link '+route);
 const section='<section class="ts-section" data-studio-search-intent="v1" aria-labelledby="ts-search-intent-title"><h2 id="ts-search-intent-title">'+esc(entry.heading)+'</h2><ol>'+entry.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol><p>'+esc(entry.note)+'</p><p>'+entry.links.map(([route,label])=>'<a href="/ferramentas/'+esc(route)+'/">'+esc(label)+'</a>').join(' · ')+'</p></section>';
 return html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(entry.title)+'</title>')
 .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc(entry.description)+'">')
 .replace(/<meta property="og:title" content="[^"]*">/,()=>'<meta property="og:title" content="'+esc(entry.title)+'">')
 .replace(/<meta property="og:description" content="[^"]*">/,()=>'<meta property="og:description" content="'+esc(entry.description)+'">')
 .replace('</main>',()=>section+'</main>');
}
