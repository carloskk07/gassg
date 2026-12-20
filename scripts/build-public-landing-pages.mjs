import fs from 'node:fs';
import {editorialPaths} from './public-editorial-paths-v1.mjs';
import path from 'node:path';

// Public, factual, static editorial pages. They send visitors to the existing
// controlled SPA journeys, never to an independent order/payment/contact API.
export const PUBLIC_LANDING_SLUGS=Object.freeze([
  'como-funciona','para-revendas','para-marcas','indicacoes'
]);

const PAGES=[
 {
  slug:'como-funciona',
  title:'Economize com o TAMÃO | Compare preços, cashback e vantagens',
  description:'Compare ofertas de gás, água e essenciais para seu CEP. Escolha pelo preço total e consulte sua economia e cashback no Clube TAMÃO.',
  kicker:'PARA QUEM QUER COMPRAR',
  heading:'Compare o preço total. Escolha com mais vantagem.',
  lead:'Gás, água e essenciais em um só lugar. Veja as opções para seu CEP, confira entrega e acompanhe os benefícios de compras elegíveis no Clube TAMÃO.',
  primary:['Conhecer os produtos','/'],
  secondary:['Ver o passo a passo','/#learn'],
  mark:'ESCOLHER, CONFERIR, ACOMPANHAR',
  trustNotes:["Compare preços pelo CEP","Cashback em compras elegíveis","Acompanhe seus pedidos"],
  stepsHeading:"Da escolha à entrega: você sabe o próximo passo.",
  proofTitle:"Economizar também faz parte da experiência TAMÃO",
  highlights:[["💰","Compare para gastar menos","Consulte os preços totais das revendas que atendem seu CEP e escolha a opção que faz sentido para você."],["🎁","Cashback na sua conta","Acompanhe o cashback registrado em compras elegíveis e consulte seu saldo no Clube."],["📦","Acompanhe do pedido à entrega","Confira as etapas do pedido após o aceite da revenda, sem depender de conversas espalhadas."]],
  scenario:["Em vez de correr atrás de respostas, comece pela escolha.","ANTES","Perguntar preço, prazo e entrega em várias conversas.","COM O TAMÃO","Escolher seus produtos e consultar as opções que atendem seu CEP.","As condições dependem da revenda disponível; o pedido só é confirmado após o aceite."],
  savingsPitch:["ECONOMIA NA SUA ROTINA","Compare preços totais de gás, água e essenciais e acompanhe cashback de compras elegíveis.","Escolha o que precisa, consulte seu CEP e avance com preços e entrega apresentados antes de pedir.","Comparar ofertas agora","/"],
  visualTitle:'Sua compra começa com uma escolha melhor.',
  visualText:'Veja as opções para sua região, escolha a que faz sentido e acompanhe o pedido depois que a revenda confirmar o atendimento.',
  steps:[
   ['01','Escolha o que precisa','Explore os produtos. Água e outros itens não exigem adicionar gás à cesta.'],
   ['02','Consulte sua região','Informe o CEP e veja as opções que realmente podem atender o seu endereço.'],
   ['03','Confirme com clareza','Confira o valor total e a previsão. A revenda precisa aceitar o pedido.']
  ],
  storyTitle:'Mais controle do primeiro clique à entrega.',
  storyText:'Compare as opções que realmente atendem seu endereço. Conheça o valor, entenda cada etapa e escolha com mais tranquilidade.',
  storyPoints:['O preço final aparece antes da confirmação do pedido.','O acompanhamento diferencia pedido solicitado, aceito e enviado.','Quando não houver atendimento disponível, você pode solicitar um aviso.'],
  questions:[
   ['Preciso comprar gás para pedir água?','Não. Você escolhe livremente os itens e consulta se há oferta para eles no seu CEP.'],
   ['Quando meu pedido está confirmado?','Depois que a revenda aceita. Antes disso, a disponibilidade e as condições devem ser verificadas.'],
   ['O TAMÃO atende minha cidade?','A cobertura depende de revendas autorizadas e disponíveis para seu endereço. Consulte o CEP para saber.']
  ],
  closing:'O próximo passo é simples: escolha o que precisa.'
 },
 {
  slug:'para-revendas',
  title:'TAMÃO para Revendas | Conquiste visibilidade e oportunidades de pedidos',
  description:'Sua revenda pode ser encontrada por novos clientes no TAMÃO e receber oportunidades de pedidos, sem mensalidade no modelo atual e sem perder o controle do negócio.',
  kicker:'TAMÃO PARA EMPRESAS',
  heading:'Sua revenda no caminho de quem precisa comprar.',
  lead:'Uma nova vitrine para sua região, com oportunidades de pedidos e produtos complementares. Você continua no controle de preços, estoque, pagamentos e entregas. Sem exclusividade.',
  primary:['Cadastrar minha revenda','/?entrada=cadastro-revenda'],
  secondary:['Entender a parceria','/#merchants'],
  mark:'MAIS UM CANAL, SEM PERDER SUA AUTONOMIA',
  trustNotes:["Seja encontrada por novos clientes","Oportunidades de pedidos","Sem mensalidade e sem exclusividade"],
  stepsHeading:"Do cadastro ao primeiro pedido, sem complicar.",
  proofTitle:"Mais visibilidade, novos contatos e potencial de novas vendas",
  highlights:[["📍","Novos clientes podem encontrar você","Sua revenda aparece como uma opção nas buscas elegíveis de sua área atendida."],["🛒","Mais oportunidades de pedidos","Solicitações organizadas no painel, com aceite conforme estoque e entrega."],["🔁","Mais chances de recompra","Histórico e campanhas elegíveis podem criar motivos para o cliente voltar."]],
  scenario:["Sua empresa ganha uma nova vitrine sem abrir mão do seu jeito de vender.","ANTES","Depender apenas de quem já conhece seu telefone ou suas redes.","COM O TAMÃO","Expor seu catálogo a quem procura itens essenciais e administrar pedidos no seu painel.","A habilitação é controlada; você mantém preços, estoque, entregas e recebimentos."],
  savingsPitch:["NOVOS CLIENTES, NOVOS PEDIDOS","Coloque sua revenda diante de pessoas que procuram gás, água e essenciais na sua região.","Entre por um canal adicional sem exclusividade. Você mantém controle sobre catálogo, preços, pagamentos e entregas.","Cadastrar minha revenda","/?entrada=cadastro-revenda"],
  visualTitle:'Mais uma vitrine. A mesma autonomia.',
  visualText:'Você define o que vende e onde atende. Quando um pedido chegar, sua revenda confirma se pode realizá-lo.',
  steps:[
   ['01','Apresente sua empresa','Informe o contato da revenda e as categorias que comercializa.'],
   ['02','Configure a operação','Defina produtos, preços, estoque, recebimento e entregas após a habilitação.'],
   ['03','Atenda no seu ritmo','Quando estiver apta e online, a revenda decide quais pedidos pode confirmar.']
  ],
  storyTitle:'Mais presença na cidade. Mais controle no seu negócio.',
  storyText:'Tenha um novo ponto de encontro com compradores da região e organize catálogo, disponibilidade, pedidos e entregas em um painel.',
  storyPoints:['Sem exclusividade: seus clientes e canais atuais permanecem seus.','No modelo atual, não há mensalidade; a taxa do TAMÃO incide sobre pedidos concluídos.','O pagamento da compra é feito à própria revenda conforme as formas que ela oferece.'],
  questions:[
   ['Preciso deixar de usar WhatsApp e telefone?','Não. O TAMÃO funciona como mais um canal de vendas, sem exigir exclusividade.'],
   ['Quem define os preços e a disponibilidade?','A própria revenda define produtos, preços, estoque e disponibilidade, respeitando as condições da plataforma.'],
   ['O cadastro já libera minha empresa para vender?','Não. A habilitação depende de verificações operacionais, comerciais e, quando aplicável, de autorizações para produtos regulados.']
  ],
  closing:'Seu negócio merece ser encontrado. Apresente sua revenda.'
 },
 {
  slug:'para-marcas',
  title:'Divulgação e Parcerias no TAMÃO | Marcas e Comércio Local',
  description:'Conheça TAMÃO Ads: publicidade local por créditos e visualizações elegíveis, com controle de saldo, revisão de campanhas e propostas de parceria.',
  kicker:'PARA MARCAS E PATROCINADORES',
  heading:'Sua marca mais perto da vida da cidade.',
  lead:'Crie sua campanha local com TAMÃO Ads: carregue créditos, acompanhe o consumo por visualização elegível e divulgue sua empresa na região escolhida. Prepare sua proposta gratuitamente.',
  primary:['Criar meu anúncio','/#sponsors'],
  secondary:['Conversar sobre parceria','/?entrada=marca'],
  mark:'DIVULGAÇÃO COM CONTEXTO LOCAL',
  trustNotes:["Créditos por visualização","Publicidade identificada","Controle do saldo"],
  stepsHeading:"Da ideia à ação comercial.",
  proofTitle:"Sua marca em conversas que fazem sentido",
  highlights:[["📣","Divulgação regional","Publicidade por créditos: consulte o preço vigente e escolha a recarga no TAMÃO Ads. O débito depende de visualizações elegíveis."],["🎁","Ações com benefícios","Propostas de campanhas e vantagens para públicos elegíveis."],["🏪","Comércio local","Parcerias pensadas para aproximar marcas e revendas."]],
  scenario:["Uma boa campanha conversa com a rotina de quem vive na cidade.","SEM CONTEXTO","Divulgar a mesma mensagem, sem relação com o comércio local.","COM O TAMÃO","Planejar uma ação identificada por cidade, público e objetivo comercial.","Uma boa divulgação começa por conectar sua marca às pessoas certas, em sua região."],
  savingsPitch:['SUA MARCA NA CIDADE','Uma proposta regional com identidade e propósito.','Escolha a região, personalize a peça e consulte os valores vigentes no estúdio de anúncios. Para ações especiais, converse com o TAMÃO.','Conhecer TAMÃO Ads','/#sponsors'],
  visualTitle:'Sua marca com propósito e presença local.',
  visualText:'Prepare uma campanha regional, consulte a recarga mínima e o preço vigente por visualização elegível. A peça passa por revisão antes da veiculação.',
  steps:[
   ['01','Prepare sua campanha','Escolha a cidade, a mensagem e o orçamento no estúdio de anúncios. Enviar a proposta é gratuito.'],
   ['02','Aguarde a revisão','Após a análise, escolha a recarga de créditos e acompanhe a confirmação do Pix.'],
   ['03','Acompanhe o consumo','Com campanha ativa e saldo disponível, acompanhe visualizações elegíveis, débitos e situação da campanha.']
  ],
  storyTitle:'Publicidade que conversa com a vida real.',
  storyText:'Pense além de um banner: uma marca pode participar de ações regionais com comerciantes e consumidores, sempre com identificação publicitária e objetivos definidos.',
  storyPoints:['Publicidade patrocinada deve ser claramente identificada.','O saldo é consumido por visualizações elegíveis, não por pacotes de dias. A audiência disponível determina a entrega.','Nenhuma campanha é ativada automaticamente pelo envio de interesse.'],
  questions:[
   ['Quais tipos de marcas podem conversar com o TAMÃO?','Empresas interessadas em ações relevantes para os consumidores e revendas da região podem apresentar uma proposta.'],
   ['Como funciona o investimento em TAMÃO Ads?','A recarga antecipada é consumida por visualizações elegíveis, após revisão e ativação da campanha. Consulte o preço e a recarga mínima vigentes no estúdio de anúncios. Ações especiais podem exigir proposta própria.'],
   ['O TAMÃO garante alcance ou vendas?','Não há garantia de alcance, pedidos ou retorno. Cada ação precisa de objetivos e condições definidos.']
  ],
  closing:'Prepare sua próxima campanha local com controle do investimento.'
 },
 {
  slug:'indicacoes',
  title:'Rede TAMÃO | Indique Pessoas e Revendas',
  description:'Conheça a Rede TAMÃO. Compartilhe seu convite, apresente compradores e revendas e acompanhe benefícios elegíveis conforme as condições de cada campanha.',
  kicker:'REDE TAMÃO',
  heading:'Indique pessoas. Aproxime negócios. Amplie sua rede.',
  lead:'Seu convite conecta amigos, vizinhos e revendas ao TAMÃO. Compartilhe, acompanhe suas indicações e conheça os benefícios previstos nas campanhas elegíveis.',
  primary:['Conhecer minha rede','/?entrada=indicar'],
  secondary:['Entender os benefícios','/#earn'],
  mark:'CONEXÕES QUE APROXIMAM A CIDADE',
  trustNotes:["Convite pessoal","Acompanhamento da rede","Benefícios por campanha elegível"],
  stepsHeading:"Três passos para começar sua rede.",
  proofTitle:"Indicar fica mais fácil quando o caminho é claro",
  highlights:[["🫶","Convide pessoas","Compartilhe o TAMÃO com quem pode gostar da plataforma."],["🏪","Apresente revendas","Ajude empresas da cidade a conhecer a oportunidade."],["🔗","Acompanhe convites","Consulte as participações atribuídas ao seu código."]],
  scenario:["Seu convite merece mais do que se perder em uma conversa.","SEM REDE","Apresentar alguém e depois não ter como acompanhar o convite.","COM A REDE TAMÃO","Compartilhar seu código e consultar participações atribuídas na sua rede.","Convites e remuneração são coisas diferentes; benefícios seguem as campanhas elegíveis."],
  savingsPitch:['REDE TAMÃO','Seu convite aproxima pessoas e revendas.','Compartilhe, consulte as participações atribuídas ao seu convite e conheça os benefícios de cada campanha elegível.','Conhecer minha rede','/?entrada=indicar'],
  visualTitle:'Sua rede começa com quem você conhece.',
  visualText:'Convites para quem compra e para quem vende seguem caminhos próprios. Acompanhe as participações e veja as regras de cada benefício quando disponível.',
  steps:[
   ['01','Compartilhe','Convide amigos e apresente revendas interessadas.'],
   ['02','Acompanhe','Consulte seus convites e as participações atribuídas à sua rede.'],
   ['03','Conheça os benefícios','Cada campanha tem regras, condições e momentos de validação próprios.']
  ],
  storyTitle:'Compartilhe com propósito. Acompanhe com clareza.',
  storyText:'Um convite pode ajudar um amigo a conhecer produtos ou apresentar uma revenda à plataforma. A Rede organiza essas conexões e separa convites de benefícios financeiros.',
  storyPoints:['Convites de clientes e de revendas possuem caminhos próprios.','Cashback por compras e comissões por indicação são benefícios distintos.','Os benefícios por indicação seguem as regras e a elegibilidade de cada campanha.'],
  questions:[
   ['Posso indicar uma revenda?','Sim. A Rede TAMÃO contempla convites para empresas interessadas, com atribuição e validação próprias.'],
   ['Toda indicação gera uma comissão?','Não. Benefícios financeiros dependem de campanha ativa, elegibilidade e dos eventos exigidos em suas regras.'],
   ['Onde vejo meus convites?','Na área Minha Rede TAMÃO, acessível pela apresentação da Rede.']
  ],
  closing:'Apresente o TAMÃO. Faça sua rede acontecer.'
 }
];

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
 .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

// Editorial representations explain the audience, not real orders, merchants,
// sponsors, earnings, availability or business performance.
function renderAudienceVisual(page){
  if(page.slug==='como-funciona')return `<div class="ed-product-scene" aria-hidden="true">
    <div class="ed-halo"></div><div class="ed-product ed-product-gas"></div><div class="ed-product ed-product-water"></div>
    <span class="ed-scene-label">Gás • Água • Essenciais</span></div>`;
  if(page.slug==='para-revendas')return `<div class="ed-audience-scene ed-audience-merchant" aria-hidden="true">
    <span class="ed-scene-overline">PAINEL • ILUSTRAÇÃO</span>
    <div class="ed-scene-primary"><span class="ed-scene-symbol">🏪</span><div><small>SUA EMPRESA</small><strong>Produtos sob controle</strong></div></div>
    <div class="ed-scene-pills"><span>📦 Catálogo</span><span>🚚 Entregas</span><span>✓ Disponibilidade</span></div>
    <span class="ed-scene-bottom">Autonomia para operar</span></div>`;
  if(page.slug==='para-marcas')return `<div class="ed-audience-scene ed-audience-brand" aria-hidden="true">
    <span class="ed-scene-overline">PROPOSTA • ILUSTRAÇÃO</span>
    <div class="ed-scene-primary"><span class="ed-scene-symbol">✦</span><div><small>MARCA + COMÉRCIO LOCAL</small><strong>Presença com contexto</strong></div></div>
    <div class="ed-scene-pills"><span>📍 Região</span><span>📣 Divulgação</span><span>🎁 Benefícios</span></div>
    <span class="ed-scene-bottom">Formatos sujeitos à aprovação</span></div>`;
  return `<div class="ed-audience-scene ed-audience-network" aria-hidden="true">
    <span class="ed-scene-overline">REDE • ILUSTRAÇÃO</span>
    <div class="ed-scene-primary"><span class="ed-scene-symbol">🤝</span><div><small>SEU CONVITE</small><strong>Mais pessoas conectadas</strong></div></div>
    <div class="ed-scene-pills"><span>🛍️ Quem compra</span><span>🏪 Quem vende</span></div>
    <span class="ed-scene-bottom">Benefícios conforme cada campanha</span></div>`;
}


/* V1.412 — each audience gets its own editorial illustration.
   These are conceptual diagrams, not real prices, merchants or payouts. */
const EDITORIAL_SCENES=Object.freeze({
 'como-funciona':{
  top:'ESCOLHA INTELIGENTE',title:'Compare antes de pedir',
  detail:'Preço total e entrega na mesma decisão',
  side:'Clube TAMÃO',sideDetail:'Cashback em compras elegíveis',
  tags:['Consulta por CEP','Pedido acompanhado']
 },
 'para-revendas':{
  top:'SUA VITRINE LOCAL',title:'Mais pessoas podem encontrar você',
  detail:'Catálogo e pedidos em um único painel',
  side:'Você decide',sideDetail:'Preços, estoque e entregas',
  tags:['Sem exclusividade','Sem mensalidade no modelo atual']
 },
 'para-marcas':{
  top:'PRESENÇA REGIONAL',title:'Sua marca com contexto',
  detail:'Créditos por visualizações elegíveis',
  side:'Seu saldo',sideDetail:'Consumo e acompanhamento',
  tags:['Publicidade identificada','Créditos pré-pagos']
 },
 'indicacoes':{
  top:'CONEXÕES REAIS',title:'Sua rede começa com um convite',
  detail:'Pessoas e revendas, cada uma em seu caminho',
  side:'Rede TAMÃO',sideDetail:'Convites atribuídos',
  tags:['Convide quem compra','Apresente quem vende']
 }
});
function renderEditorialScene(page){
 const scene=EDITORIAL_SCENES[page.slug];
 if(!scene)throw new Error('Cena editorial inválida');
 return `<div class="ed-value-scene ed-value-scene-${esc(page.slug)}" aria-hidden="true">
    <div class="ed-value-scene-top"><span class="ed-value-scene-spark">✦</span><span>${esc(scene.top)}</span></div>
    <div class="ed-value-scene-stack">
      <div class="ed-value-scene-card-main"><span class="ed-value-scene-deco">↗</span>
        <small>O TAMÃO NA PRÁTICA</small><strong>${esc(scene.title)}</strong><span>${esc(scene.detail)}</span>
      </div>
      <div class="ed-value-scene-card-side"><small>✦ ${esc(scene.side)}</small><strong>${esc(scene.sideDetail)}</strong></div>
    </div>
    <div class="ed-value-scene-tags">${scene.tags.map(tag=>'<span>✓ '+esc(tag)+'</span>').join('')}</div>
  </div>`;
}

function renderLanding(page,origin,indexing){
 const paths=editorialPaths(page.slug);
 const canonical=origin+'/'+page.slug+'/';
 const highlights=page.highlights.map(([symbol,title,description])=>`<article class="ed-proof-card"><span class="ed-proof-symbol" aria-hidden="true">${esc(symbol)}</span><h3>${esc(title)}</h3><p>${esc(description)}</p></article>`).join('');

 const [scenarioHeading,oldLabel,oldText,newLabel,newText,scenarioNote]=page.scenario;
 const contrast=`<section class="ed-shell ed-contrast ed-contrast-${esc(page.slug)}" aria-labelledby="contraste">
  <div class="ed-contrast-heading"><span class="ed-eyebrow">IMAGINE NA PRÁTICA</span><h2 id="contraste">${esc(scenarioHeading)}</h2></div>
  <div class="ed-contrast-grid">
   <article class="ed-contrast-before"><span class="ed-contrast-label">${esc(oldLabel)}</span><p>${esc(oldText)}</p></article>
   <article class="ed-contrast-after"><span class="ed-contrast-label">${esc(newLabel)}</span><p>${esc(newText)}</p></article>
  </div>
  <p class="ed-contrast-note">${esc(scenarioNote)}</p>
 </section>`;
 const audienceLinks=[
  ['como-funciona','QUERO COMPRAR','Escolha o que precisa','Gás, água e essenciais: produtos e consulta por CEP.'],
  ['para-revendas','TENHO UMA EMPRESA','Mais uma vitrine para vender','Mostre seus produtos e mantenha o controle da operação.'],
  ['para-marcas','QUERO DIVULGAR','Sua marca na conversa local','Conheça publicidade por créditos e parcerias regionais.'],
  ['indicacoes','QUERO INDICAR','Sua rede, seus convites','Apresente pessoas e revendas com um caminho próprio.']
 ];
 const related=audienceLinks.filter(([slug])=>slug!==page.slug).map(([slug,kicker,heading,description])=>
  `<a class="ed-related-card" data-tamao-handoff href="/${esc(slug)}/">
    <small>${esc(kicker)}</small><strong>${esc(heading)}</strong><span>${esc(description)}</span><b aria-hidden="true">Explorar →</b>
   </a>`).join('');
 const savingsPitch=page.savingsPitch?(()=>{
  const [tagline,heading,detail,ctaLabel,ctaHref]=page.savingsPitch;
  return `<section class="ed-shell ed-savings" aria-label="${esc(page.mark)}">
   <div class="ed-savings-copy"><span class="ed-eyebrow">${esc(tagline)}</span>
    <h2>${esc(heading)}</h2><p>${esc(detail)}</p>
    <a data-tamao-handoff class="ed-savings-cta" href="${esc(ctaHref)}">${esc(ctaLabel)} <span aria-hidden="true">→</span></a>
   </div>
   ${renderEditorialScene(page)}
  </section>`;
 })():'';
 const cards=page.steps.map(([number,title,description])=>`<article class="ed-step">
   <span class="ed-step-number">${esc(number)}</span>
   <h3>${esc(title)}</h3><p>${esc(description)}</p>
  </article>`).join('');
 const bullets=page.storyPoints.map(item=>'<li>'+esc(item)+'</li>').join('');
 const questions=page.questions.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('');
 const primary=`<a class="ed-btn ed-btn-primary" data-tamao-handoff href="${esc(page.primary[1])}">${esc(page.primary[0])} <span aria-hidden="true">→</span></a>`;
 const secondary=`<a class="ed-btn ed-btn-outline" data-tamao-handoff href="${esc(page.secondary[1])}">${esc(page.secondary[0])}</a>`;
 const headerAction={
  'como-funciona':['Ver produtos','/'],
  'para-revendas':['Sou revenda','/?entrada=cadastro-revenda'],
  'para-marcas':['Tenho uma marca','/?entrada=marca'],
  'indicacoes':['Quero indicar','/?entrada=indicar']
 }[page.slug];
 const navigation=PAGES.map(x=>`<a data-tamao-handoff href="/${x.slug}/" ${x.slug===page.slug?'aria-current="page"':''}>${esc(x.slug==='como-funciona'?'Como funciona':x.slug==='para-revendas'?'Para revendas':x.slug==='para-marcas'?'Para marcas':'Indicações')}</a>`).join('');
 return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="${indexing?'index,follow,max-image-preview:large':'noindex,nofollow,noarchive,nosnippet'}" />
<meta name="theme-color" content="#0d6b4b" />
<meta name="description" content="${esc(page.description)}" />
<link rel="canonical" href="${esc(canonical)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="TAMÃO" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:title" content="${esc(page.title)}" />
<meta property="og:description" content="${esc(page.description)}" />
<meta property="og:url" content="${esc(canonical)}" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="${esc(page.title)}" />
<meta name="twitter:description" content="${esc(page.description)}" />
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="/css/landing-editorial.css" />
<script src="/js/landing-handoff.js" defer></script>
<title>${esc(page.title)}</title>
</head><body class="ed-page ed-page-${esc(page.slug)}">
<a class="ed-skip" href="#conteudo">Pular para o conteúdo</a>
<header class="ed-header"><div class="ed-shell ed-header-inner">
  <a href="/" data-tamao-handoff class="ed-brand" aria-label="TAMÃO, ir para a home"><img src="/icons/icon.svg" width="43" height="43" alt="" /><span><strong>TAMÃO</strong><small>Pediu? Tá na mão.</small></span></a>
  <nav class="ed-nav" aria-label="Conheça o TAMÃO">${navigation}</nav>
  <a class="ed-header-cta" data-tamao-handoff href="${esc(headerAction[1])}">${esc(headerAction[0])} <span aria-hidden="true">→</span></a>
</div></header>
<main id="conteudo">
 ${paths.trail}
 <section class="ed-hero"><div class="ed-shell ed-hero-grid">
  <div class="ed-hero-copy">
   <span class="ed-eyebrow">${esc(page.kicker)}</span>
   <h1>${esc(page.heading)}</h1>
   <p>${esc(page.lead)}</p>
   <div class="ed-actions">${primary}${secondary}</div>
   <div class="ed-hero-notes" aria-label="Principais vantagens">${page.trustNotes.map(note=>'<span>✓ '+esc(note)+'</span>').join('')}</div>
  </div>
  <aside class="ed-hero-visual" aria-label="Apresentação ilustrativa da proposta do TAMÃO">
   <span class="ed-visual-kicker">${esc(page.mark)}</span>
   ${renderAudienceVisual(page)}
   <div class="ed-visual-copy"><h2>${esc(page.visualTitle)}</h2><p>${esc(page.visualText)}</p></div>
  </aside>
 </div></section>
 <section class="ed-shell ed-proof" aria-labelledby="vantagens"><div class="ed-proof-head"><span class="ed-eyebrow">VANTAGENS NA PRÁTICA</span><h2 id="vantagens">${esc(page.proofTitle)}</h2></div><div class="ed-proof-grid">${highlights}</div></section>
 ${savingsPitch}
 ${contrast}
 <section class="ed-section ed-shell" aria-labelledby="etapas"><div class="ed-section-head"><span class="ed-eyebrow">DO INTERESSE À AÇÃO</span><h2 id="etapas">${esc(page.stepsHeading)}</h2></div>
 <div class="ed-steps">${cards}</div></section>
 <section class="ed-section ed-shell ed-value" aria-labelledby="beneficios">
  <div><span class="ed-eyebrow">O QUE FAZ DIFERENÇA</span><h2 id="beneficios">${esc(page.storyTitle)}</h2><p>${esc(page.storyText)}</p></div>
  <ul>${bullets}</ul>
 </section>
 <section class="ed-section ed-shell ed-faq" aria-labelledby="duvidas">
  <div class="ed-section-head"><span class="ed-eyebrow">RESPOSTAS DIRETAS</span><h2 id="duvidas">Dúvidas que vale esclarecer.</h2></div><div class="ed-faq-items">${questions}</div>
 </section>
 ${paths.tools}
 <section class="ed-shell ed-related" aria-labelledby="mais-caminhos"><div class="ed-related-heading"><span class="ed-eyebrow">O TAMÃO VAI ALÉM</span><h2 id="mais-caminhos">Descubra outras formas de participar.</h2><p>Quem compra, vende, indica ou anuncia encontra seu próprio caminho no TAMÃO.</p></div><nav class="ed-related-grid" aria-label="Conheça outras possibilidades no TAMÃO">${related}</nav></section>
 <section class="ed-shell ed-last"><div><span class="ed-eyebrow">SEU PRÓXIMO PASSO</span><h2>${esc(page.closing)}</h2></div>${primary}</section>
</main>
<footer class="ed-footer"><div class="ed-shell ed-footer-inner">
 <div><a href="/" data-tamao-handoff class="ed-footer-brand">TAMÃO</a> <a href="/ferramentas/">Ferramentas gratuitas</a><small>Gás, água e essenciais perto de você. Consulte a disponibilidade para sua região.</small></div>
 <nav aria-label="Informações e privacidade"><a href="/#contact">Contato</a><a href="/#privacy">Privacidade</a><a href="/#terms">Termos de uso</a></nav>
</div></footer>
</body></html>`;
}

export function writePublicLandingPages(target,{origin='https://tamao.com.br',indexing=true}={}){
 const parsed=new URL(origin);
 if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash){
  throw new Error('origem inválida para páginas públicas');
 }
 for(const page of PAGES){
  const dir=path.join(target,page.slug);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),renderLanding(page,parsed.origin,indexing),'utf8');
 }
 return PUBLIC_LANDING_SLUGS.map(slug=>'/'+slug+'/');
}
