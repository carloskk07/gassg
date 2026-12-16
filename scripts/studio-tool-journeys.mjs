// Static editorial navigation, adapted from archived map 1b71c40d41a077a598a22be3524f723d08b52d25.
// No user data, persistence, tracking or automatic cross-tool transfer.
import {studioToolIcon} from './studio-tool-icons.mjs';
import { COLLECTION } from './studio-collection/catalog.mjs';
const labels=Object.freeze({
  ...Object.fromEntries(COLLECTION.map(t=>[t.slug,t.title])),
  "calcular-churrasco": "Calculadora de churrasco",
  "calcular-combustivel": "Calculadora de combustível",
  "calcular-consumo-energia-eletrica": "Calculadora de energia elétrica",
  "calcular-consumo-gas": "Calculadora de consumo de gás",
  "calcular-custo-por-quilometro": "Calculadora de custo por quilômetro",
  "calcular-desconto": "Calculadora de descontos",
  "calcular-margem-lucro": "Calculadora de margem de lucro",
  "calcular-porcentagem": "Calculadora de porcentagem",
  "calcular-preco-venda": "Calculadora de preço de venda",
  "calcular-quantidade-revestimento": "Calculadora de materiais de construção",
  "comprimir-imagem": "Compressor de imagens",
  "contar-palavras": "Contador de palavras",
  "converter-imagem": "Conversor de imagens",
  "converter-imagens-para-pdf": "Conversor de imagens para PDF",
  "converter-unidades": "Conversor de unidades",
  "cortar-imagem": "Cortador de imagens",
  "criar-carta-apresentacao": "Criador de cartas de apresentação",
  "criar-cartao-digital": "Criador de cartão digital",
  "criar-curriculo": "Criador de currículos",
  "criar-proposta-comercial": "Criador de propostas comerciais",
  "gerar-link-whatsapp": "Gerador de link WhatsApp",
  "gerar-listas": "Gerador de listas",
  "gerar-marca-dagua": "Gerador de marca d'água",
  "gerar-orcamento": "Gerador de orçamentos",
  "gerar-qr-code": "Gerador de QR Code",
  "gerar-recibo": "Gerador de recibos",
  "gerar-senha": "Gerador de senhas",
  "organizar-lista-de-compras": "Lista de compras",
  "organizar-tarefas": "Organizador de tarefas",
  "organizar-texto": "Organizador de textos",
  "planejar-estudos": "Planejador de estudos",
  "redimensionar-imagem": "Redimensionador de imagens",
  "criar-pagina": "Criador de páginas"
});
const descriptions=Object.freeze({
  ...Object.fromEntries(COLLECTION.map(t=>[t.slug,t.description])),
  "calcular-churrasco": "Estime as quantidades para reunir sua turma.",
  "calcular-combustivel": "Planeje o gasto de combustível de um deslocamento.",
  "calcular-consumo-energia-eletrica": "Estime o consumo elétrico dos aparelhos.",
  "calcular-consumo-gas": "Estime o consumo e o custo de gás.",
  "calcular-custo-por-quilometro": "Estime o custo por distância percorrida.",
  "calcular-desconto": "Compare o preço original com o preço descontado.",
  "calcular-margem-lucro": "Confira a margem sobre o preço de venda.",
  "calcular-porcentagem": "Calcule percentuais e variações.",
  "calcular-preco-venda": "Estime um preço a partir do custo e da margem.",
  "calcular-quantidade-revestimento": "Estime a quantidade de revestimento necessária.",
  "comprimir-imagem": "Reduza o tamanho de um arquivo de imagem.",
  "contar-palavras": "Confira o tamanho de um texto.",
  "converter-imagem": "Escolha outro formato para sua imagem.",
  "converter-imagens-para-pdf": "Reúna imagens em um documento PDF.",
  "converter-unidades": "Converta medidas sem fazer contas à mão.",
  "cortar-imagem": "Ajuste o enquadramento de uma imagem.",
  "criar-carta-apresentacao": "Prepare uma carta para acompanhar o currículo.",
  "criar-cartao-digital": "Crie uma imagem de apresentação ou contato.",
  "criar-curriculo": "Organize seu perfil em um currículo.",
  "criar-proposta-comercial": "Apresente escopo, condições e valores de uma proposta.",
  "gerar-link-whatsapp": "Monte um endereço para iniciar conversas.",
  "gerar-listas": "Organize itens em uma lista.",
  "gerar-marca-dagua": "Adicione uma marca à sua imagem.",
  "gerar-orcamento": "Prepare um orçamento para apresentar ao cliente.",
  "gerar-qr-code": "Transforme um texto ou endereço em código QR.",
  "gerar-recibo": "Registre um pagamento efetivamente recebido.",
  "gerar-senha": "Gere uma senha para uso privado.",
  "organizar-lista-de-compras": "Prepare a lista antes de sair às compras.",
  "organizar-tarefas": "Organize as próximas atividades.",
  "organizar-texto": "Ajuste a apresentação de um texto.",
  "planejar-estudos": "Organize os próximos períodos de estudo.",
  "redimensionar-imagem": "Ajuste a largura e a altura de uma imagem.",
  "criar-pagina": "Monte uma página e baixe o HTML para uso local."
});
const graph=Object.freeze({
  ...Object.fromEntries(COLLECTION.map(t=>[t.slug,t.related])),
  "calcular-churrasco": [
    "organizar-lista-de-compras",
    "calcular-desconto",
    "converter-unidades"
  ],
  "calcular-combustivel": [
    "calcular-custo-por-quilometro",
    "converter-unidades",
    "calcular-porcentagem"
  ],
  "calcular-consumo-energia-eletrica": [
    "calcular-consumo-gas",
    "calcular-porcentagem",
    "organizar-tarefas"
  ],
  "calcular-consumo-gas": [
    "calcular-consumo-energia-eletrica",
    "organizar-lista-de-compras",
    "converter-unidades"
  ],
  "calcular-custo-por-quilometro": [
    "calcular-combustivel",
    "calcular-preco-venda",
    "gerar-orcamento"
  ],
  "calcular-desconto": [
    "calcular-porcentagem",
    "calcular-preco-venda",
    "gerar-orcamento"
  ],
  "calcular-margem-lucro": [
    "calcular-preco-venda",
    "calcular-desconto",
    "gerar-orcamento"
  ],
  "calcular-porcentagem": [
    "calcular-desconto",
    "calcular-margem-lucro",
    "calcular-preco-venda"
  ],
  "calcular-preco-venda": [
    "calcular-margem-lucro",
    "gerar-orcamento",
    "criar-proposta-comercial"
  ],
  "calcular-quantidade-revestimento": [
    "converter-unidades",
    "organizar-lista-de-compras",
    "gerar-orcamento"
  ],
  "comprimir-imagem": [
    "redimensionar-imagem",
    "converter-imagem",
    "converter-imagens-para-pdf"
  ],
  "contar-palavras": [
    "organizar-texto",
    "criar-curriculo",
    "criar-carta-apresentacao"
  ],
  "converter-imagem": [
    "comprimir-imagem",
    "redimensionar-imagem",
    "converter-imagens-para-pdf"
  ],
  "converter-imagens-para-pdf": [
    "comprimir-imagem",
    "converter-imagem",
    "redimensionar-imagem"
  ],
  "converter-unidades": [
    "calcular-quantidade-revestimento",
    "calcular-churrasco",
    "calcular-consumo-gas"
  ],
  "cortar-imagem": [
    "redimensionar-imagem",
    "comprimir-imagem",
    "gerar-marca-dagua"
  ],
  "criar-carta-apresentacao": [
    "criar-curriculo",
    "organizar-texto",
    "contar-palavras"
  ],
  "criar-cartao-digital": [
    "gerar-link-whatsapp",
    "gerar-qr-code",
    "criar-pagina"
  ],
  "criar-curriculo": [
    "criar-carta-apresentacao",
    "organizar-texto",
    "contar-palavras"
  ],
  "criar-proposta-comercial": [
    "gerar-orcamento",
    "calcular-preco-venda",
    "criar-cartao-digital"
  ],
  "gerar-link-whatsapp": [
    "gerar-qr-code",
    "criar-cartao-digital",
    "organizar-texto"
  ],
  "gerar-listas": [
    "organizar-tarefas",
    "organizar-lista-de-compras",
    "planejar-estudos"
  ],
  "gerar-marca-dagua": [
    "cortar-imagem",
    "redimensionar-imagem",
    "comprimir-imagem"
  ],
  "gerar-orcamento": [
    "calcular-preco-venda",
    "criar-proposta-comercial",
    "gerar-recibo"
  ],
  "gerar-qr-code": [
    "gerar-link-whatsapp",
    "criar-cartao-digital",
    "criar-pagina"
  ],
  "gerar-recibo": [
    "gerar-orcamento",
    "criar-proposta-comercial",
    "organizar-tarefas"
  ],
  "gerar-senha": [
    "organizar-tarefas",
    "planejar-estudos",
    "gerar-listas"
  ],
  "organizar-lista-de-compras": [
    "calcular-desconto",
    "gerar-listas",
    "calcular-churrasco"
  ],
  "organizar-tarefas": [
    "gerar-listas",
    "planejar-estudos",
    "organizar-lista-de-compras"
  ],
  "organizar-texto": [
    "contar-palavras",
    "gerar-listas",
    "criar-carta-apresentacao"
  ],
  "planejar-estudos": [
    "organizar-tarefas",
    "gerar-listas",
    "contar-palavras"
  ],
  "redimensionar-imagem": [
    "cortar-imagem",
    "comprimir-imagem",
    "converter-imagem"
  ],
  "criar-pagina": [
    "criar-cartao-digital",
    "gerar-link-whatsapp",
    "gerar-qr-code"
  ]
});
// Targeted discovery of tools with no inbound recommendation in the base graph.
const discoveryLinks=Object.freeze({
  "editar-fotografia": [
    "remover-fundo",
    "Precisa destacar o assunto? Experimente separar o fundo da imagem."
  ],
  "redimensionar-imagem": [
    "melhorar-resolucao",
    "Para ampliar uma foto, conheça a ferramenta de interpolação e nitidez."
  ],
  "converter-imagem": [
    "editar-imagens-em-lote",
    "Tem várias imagens? Redimensione e converta um conjunto de arquivos."
  ],
  "organizar-evento": [
    "criar-certificado",
    "Depois de uma atividade, prepare certificados personalizados."
  ],
  "criar-vitrine": [
    "criar-cardapio",
    "Se você vende alimentos, organize pratos e preços em um cardápio."
  ],
  "criar-cartao-digital": [
    "criar-pagina-comercial",
    "Para apresentar ofertas além do contato, monte uma página comercial exportável."
  ],
  "registrar-vendas": [
    "gerenciar-entregas",
    "Organize as entregas dos pedidos registrados em sua própria lista."
  ],
  "calcular-combustivel": [
    "registrar-despesas-veiculo",
    "Acompanhe também os gastos do veículo além do combustível."
  ],
  "editar-documento": [
    "resumir-documento",
    "Antes de editar um documento longo, organize suas principais informações."
  ],
  "gerenciar-clientes": [
    "assistente-atendimento",
    "Prepare respostas para as dúvidas comuns de clientes."
  ],
  "revisar-texto": [
    "traduzir-texto",
    "Se precisar de outra língua, consulte os recursos de tradução disponíveis."
  ],
  "controlar-metas": [
    "assistente-planejamento",
    "Organize os próximos passos para alcançar uma meta."
  ],
  "criar-post": [
    "gerar-imagem",
    "Explore recursos de criação de ilustrações para suas publicações."
  ],
  "organizar-tarefas": [
    "assistente-produtividade",
    "Organize prioridades e próximos passos com o assistente de produtividade."
  ],
  "baixar-modelos-documentos": [
    "explorar-produtos-digitais",
    "Conheça também a coleção de materiais digitais para outras tarefas."
  ],
  "planejar-estudos": [
    "materiais-educativos",
    "Encontre atividades e materiais educativos para complementar seus estudos."
  ],
  "criar-portfolio": [
    "servicos-remotos",
    "Prepare sua apresentação para oferecer serviços a distância."
  ],
  "criar-curriculo": [
    "trabalhos-pontuais",
    "Conheça os recursos para preparar propostas de trabalhos pontuais."
  ],
  "criar-proposta-comercial": [
    "contribuicoes-remuneradas",
    "Organize chamadas e propostas de contribuições com escopo e condições."
  ],
  "indicacoes-comerciais": [
    "prosperidade-coletiva",
    "Consulte as regras do fundo e os registros de benefícios da Rede."
  ],
  "calcular-porcentagem": [
    "regra-de-tres",
    "Para resolver uma relação proporcional entre valores, use a regra de três."
  ],
  "calcular-margem-lucro": [
    "calcular-ponto-equilibrio",
    "Estime também o volume necessário para cobrir seus custos."
  ],
  "calcular-desconto": [
    "ratear-desconto",
    "Se o desconto pertence a vários itens, distribua-o proporcionalmente."
  ],
  "contar-dias": [
    "calcular-idade",
    "Para calcular anos, meses e dias desde um nascimento, use a calculadora de idade."
  ],
  "gerar-link-whatsapp": [
    "criar-contato-vcf",
    "Para salvar um contato no celular, gere um arquivo vCard separado."
  ],
  "planejar-conteudo": [
    "gerar-link-utm",
    "Identifique a origem de campanhas com parâmetros UTM nos seus links."
  ],
  "criar-pagina": [
    "gerar-senha",
    "Se precisar criar uma conta para hospedar o arquivo, gere uma senha exclusiva e guarde-a em local seguro. Nunca coloque senhas na página."
  ]
});
const journeys=Object.freeze([
  {
    "title": "Vender com mais clareza",
    "desc": "Do cálculo de preço à documentação da venda.",
    "steps": [
      "calcular-preco-venda",
      "gerar-orcamento",
      "gerar-recibo"
    ]
  },
  {
    "title": "Preparar uma candidatura",
    "desc": "Organize sua apresentação profissional.",
    "steps": [
      "criar-curriculo",
      "criar-carta-apresentacao",
      "contar-palavras"
    ]
  },
  {
    "title": "Deixar imagens prontas",
    "desc": "Ajuste o enquadramento, as dimensões e o tamanho do arquivo.",
    "steps": [
      "cortar-imagem",
      "redimensionar-imagem",
      "comprimir-imagem"
    ]
  },
  {
    "title": "Divulgar seu trabalho",
    "desc": "Crie materiais e facilite o contato com seus clientes.",
    "steps": [
      "criar-cartao-digital",
      "gerar-link-whatsapp",
      "gerar-qr-code"
    ]
  },
  {
    "title": "Organizar uma confraternização",
    "desc": "Estime quantidades, organize compras e compare preços.",
    "steps": [
      "calcular-churrasco",
      "organizar-lista-de-compras",
      "calcular-desconto"
    ]
  },
  {
    "title": "Organizar documentos em PDF",
    "desc": "Reúna arquivos, extraia as páginas necessárias e compare o tamanho final.",
    "steps": [
      "unir-pdfs",
      "separar-pdf",
      "comprimir-pdf"
    ]
  },
  {
    "title": "Criar uma presença comercial",
    "desc": "Monte uma vitrine, prepare uma oferta e facilite o contato.",
    "steps": [
      "criar-vitrine",
      "criar-anuncio",
      "gerar-link-whatsapp"
    ]
  },
  {
    "title": "Planejar as finanças da família",
    "desc": "Registre o orçamento, acompanhe contas e organize suas metas.",
    "steps": [
      "planejar-orcamento-familiar",
      "controlar-contas",
      "controlar-metas"
    ]
  },
  {
    "title": "Organizar produtos e vendas",
    "desc": "Prepare etiquetas, registre o estoque e acompanhe as vendas.",
    "steps": [
      "criar-etiquetas",
      "controlar-estoque",
      "registrar-vendas"
    ]
  },
  {
    "title": "Preparar uma publicação",
    "desc": "Planeje o conteúdo, crie uma arte e escreva a legenda.",
    "steps": [
      "planejar-conteudo",
      "criar-post",
      "criar-legenda"
    ]
  },
  {
    "title": "Organizar uma viagem",
    "desc": "Planeje o roteiro, estime combustível e registre os gastos do veículo.",
    "steps": [
      "planejar-viagem",
      "calcular-combustivel",
      "registrar-despesas-veiculo"
    ]
  },
  {
    "title": "Preparar um evento",
    "desc": "Organize as tarefas, crie o convite e reúna informações em uma página.",
    "steps": [
      "organizar-evento",
      "criar-convite",
      "criar-pagina-evento"
    ]
  }
]);
const missions=Object.freeze([
  [
    "primeira-venda",
    "Preparar minha primeira venda",
    "vender venda começar negócio loja produto preço margem lucro empreendedor",
    "Preço calculado, vitrine e proposta para apresentar ao cliente.",
    [
      "calcular-preco-venda",
      "criar-vitrine",
      "criar-proposta-comercial",
      "gerar-link-whatsapp"
    ]
  ],
  [
    "novo-cliente",
    "Atender um novo cliente",
    "cliente atendimento orçamento serviço profissional autônomo contrato",
    "Orçamento, ordem de serviço e recibo quando houver pagamento.",
    [
      "gerar-orcamento",
      "emitir-ordem-servico",
      "gerar-recibo",
      "gerenciar-clientes"
    ]
  ],
  [
    "negocio-digital",
    "Colocar meu negócio na internet",
    "internet site digital comércio cardápio divulgação presença negócio online",
    "Página comercial, cartão de contato e QR para divulgação.",
    [
      "criar-pagina-comercial",
      "criar-cartao-digital",
      "gerar-link-whatsapp",
      "gerar-qr-code"
    ]
  ],
  [
    "emprego",
    "Preparar minha candidatura",
    "emprego vaga currículo entrevista trabalho carreira candidatura",
    "Currículo, carta e apresentação revisada.",
    [
      "criar-curriculo",
      "criar-carta-apresentacao",
      "organizar-texto",
      "contar-palavras"
    ]
  ],
  [
    "economia-casa",
    "Organizar as despesas de casa",
    "casa família orçamento economia contas luz gás gastos despesas energia",
    "Orçamento doméstico e estimativas de consumo.",
    [
      "planejar-orcamento-familiar",
      "calcular-consumo-energia-eletrica",
      "calcular-consumo-gas",
      "controlar-contas"
    ]
  ],
  [
    "evento",
    "Organizar uma festa ou evento",
    "festa aniversário casamento confraternização convite evento churrasco",
    "Plano do evento, convite e lista de compras.",
    [
      "organizar-evento",
      "criar-convite",
      "calcular-churrasco",
      "organizar-lista-de-compras"
    ]
  ],
  [
    "conteudo",
    "Preparar uma campanha digital",
    "marketing campanha instagram post anúncio conteúdo publicidade redes social",
    "Planejamento, arte, legenda e anúncio.",
    [
      "planejar-conteudo",
      "criar-post",
      "criar-legenda",
      "criar-anuncio"
    ]
  ],
  [
    "documentos",
    "Montar um pacote de documentos",
    "documento documentos pdf arquivo digitalizar fotos juntar comprimir páginas",
    "Documentos convertidos, reunidos e compactados.",
    [
      "converter-imagens-para-pdf",
      "unir-pdfs",
      "comprimir-pdf"
    ]
  ]
]);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validateStudioJourneys(routes){
 const known=new Set(routes.map(s=>s.replace(/^ferramentas\//,'')));
 known.delete('ferramentas');
 if(known.size!==Object.keys(graph).length||known.size!==Object.keys(labels).length||known.size!==Object.keys(descriptions).length)throw Error('Incomplete Studio journey map');
 let links=0;
 for(const source of known){
  const related=graph[source];if(!labels[source]||!descriptions[source]||!Array.isArray(related)||related.length!==3||new Set(related).size!==3||related.some(x=>x===source||!known.has(x)))throw Error('Invalid related tools '+source);
  links+=related.length;
 }
 // All tools must be reachable from at least one other tool, not only from the hub.
 const incoming=new Set([...known].flatMap(slug=>graph[slug]));
 for(const [slug,[target,reason]] of Object.entries(discoveryLinks)){
  if(!known.has(slug)||!known.has(target)||slug===target||graph[slug].includes(target)||typeof reason!=='string'||!reason.trim())throw Error('Invalid contextual discovery '+slug);
  incoming.add(target);
 }
 if([...known].some(slug=>!incoming.has(slug)))throw Error('Missing incoming Studio discovery link');
 for(const j of journeys){if(j.steps.length!==3||new Set(j.steps).size!==3||j.steps.some(x=>!known.has(x)))throw Error('Invalid Studio journey '+j.title);}
 for(const [id,title,keywords,outcome,steps] of missions){if(!id||!title||!keywords||!outcome||steps.length<3||steps.length>5||new Set(steps).size!==steps.length||steps.some(x=>!known.has(x)))throw Error('Invalid Studio mission '+id);}
 return {tools:known.size,links,journeys:journeys.length};
}
// Only services with an existing public route; no automatic upload or account changes.
const publicationPath=Object.freeze({href:'/#studio',title:'Quer publicar no TAMÃO?',description:'Gere a página, baixe o projeto editável quando disponível e importe em Minhas criações. Entre na sua conta e solicite a publicação. A página pública depende de aprovação. O HTML com fotos continua disponível para download.',action:'Abrir Minhas criações'});
const bookingPath=Object.freeze({href:'/agenda/',title:'Precisa receber agendamentos?',description:'Conheça a Agenda TAMÃO para atender seus clientes. Os registros desta ferramenta ficam separados; nenhuma informação é enviada automaticamente.',action:'Conhecer a Agenda TAMÃO'});
const servicePaths=Object.freeze({
 ...Object.fromEntries(COLLECTION.filter(t=>t.engine==='presence').map(t=>[t.slug,publicationPath])),
 'gerenciar-clientes':bookingPath,
 'emitir-ordem-servico':bookingPath
});
function studioServiceHtml(slug){
 const service=servicePaths[slug];
 if(!service)return '';
 return '<aside class="ts-service-path" aria-label="Serviço complementar TAMÃO"><div><p class="ts-eyebrow">SERVIÇOS TAMÃO</p><h3>'+esc(service.title)+'</h3><p>'+esc(service.description)+'</p></div><a class="ts-all" data-studio-service="'+esc(slug)+'" href="'+esc(service.href)+'">'+esc(service.action)+' ↗</a></aside>';
}
function studioDiscoveryHtml(slug){
 const link=discoveryLinks[slug];if(!link)return '';
 const [target,reason]=link;
 return '<p class="ts-discovery-link" data-studio-discovery="v1">'+esc(reason)+' <a href="/ferramentas/'+esc(target)+'/" data-studio-discovery-target="'+esc(target)+'">'+esc(labels[target])+' ↗</a></p>';
}
export function studioRelatedHtml(source){
 const slug=source.replace(/^ferramentas\//,'');
 const related=graph[slug];if(!related)throw Error('Unknown Studio tool '+slug);
 const notice=slug==='gerar-senha'?'Nunca copie senhas para listas, mensagens, códigos QR ou documentos. As sugestões abaixo servem apenas para organizar outras atividades.':'Cada ferramenta funciona separadamente. Seus dados e arquivos não são enviados automaticamente para a próxima.';
 return '<section class="ts-next" aria-labelledby="ts-next-title"><div class="ts-next-head"><div><p class="ts-eyebrow">CONTINUE COM O TAMÃO</p><h2 id="ts-next-title">O próximo passo está na mão.</h2><p>'+esc(notice)+'</p></div><a href="/ferramentas/" class="ts-all">Ver todas as ferramentas ↗</a></div><nav class="ts-next-grid" aria-label="Ferramentas complementares">'+related.map(target=>'<a class="ts-next-card" href="/ferramentas/'+target+'/" data-related-tool="'+target+'"><span class="ts-art" aria-hidden="true">'+studioToolIcon(target)+'</span><span><strong>'+esc(labels[target])+'</strong><small>'+esc(descriptions[target])+'</small></span><span class="ts-next-arrow" aria-hidden="true">↗</span></a>').join('')+'</nav>'+studioDiscoveryHtml(slug)+studioServiceHtml(slug)+'</section>';
}
function studioMissionHtml(){
 return '<section class="ts-mission" aria-labelledby="ts-mission-title"><p class="ts-eyebrow">TAMÃO · PLANO DE AÇÃO</p><h2 id="ts-mission-title">O que você precisa realizar hoje?</h2><p>Encontre um plano com ferramentas reais. Escolha um objetivo ou descreva sua necessidade. As sugestões usam combinações prontas de ferramentas, sem enviar seu texto a um servidor.</p><div id="ts-mission-search" hidden><label for="ts-mission-query">Descreva seu objetivo</label><input id="ts-mission-query" type="search" maxlength="160" placeholder="Ex.: quero divulgar minha loja"><p id="ts-mission-status" role="status"></p><button type="button" id="ts-mission-clear">Mostrar todos os planos</button></div><div class="ts-mission-grid">'+missions.map(([id,title,keywords,outcome,steps])=>'<article class="ts-mission-card" data-mission="'+esc(id)+'" data-keywords="'+esc(keywords)+'"><h3>'+esc(title)+'</h3><p>'+esc(outcome)+'</p><details><summary>Ver plano de '+steps.length+' etapas</summary><ol>'+steps.map(slug=>'<li><a href="/ferramentas/'+slug+'/">'+esc(labels[slug])+'</a></li>').join('')+'</ol></details></article>').join('')+'</div></section>';
}
export function studioJourneyHtml(){
 return studioMissionHtml()+'<section class="ts-journeys" aria-labelledby="ts-journeys-title"><p class="ts-eyebrow">DO COMEÇO AO FIM</p><h2 id="ts-journeys-title">O que você quer resolver?</h2><p>Escolha um objetivo e siga as ferramentas no seu ritmo. Você decide o que inserir em cada etapa. Algumas ações vinculadas à conta exigem identificação.</p><div class="ts-journey-grid">'+journeys.map(j=>'<article class="ts-journey"><h3>'+esc(j.title)+'</h3><p>'+esc(j.desc)+'</p><ol>'+j.steps.map((slug,i)=>'<li><a href="/ferramentas/'+slug+'/" data-journey-step="'+(i+1)+'"><span class="ts-step-num" aria-hidden="true">'+(i+1)+'</span><span>'+esc(labels[slug])+'</span><span aria-hidden="true">↗</span></a></li>').join('')+'</ol></article>').join('')+'</div></section>';
}
