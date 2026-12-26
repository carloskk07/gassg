import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_COLLECTION } from './catalog.mjs';
import { STUDIO_HEADER, STUDIO_FOOTER, STUDIO_TRUST } from '../studio-brand-system.mjs';
import { studioRelatedHtml } from '../studio-tool-journeys.mjs';
import { guides } from '../studio-editorial-guides-v1.mjs';
import { studioToolIcon } from '../studio-tool-icons.mjs';

const source = path.dirname(fileURLToPath(import.meta.url));
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scripts = ['ui','utility','pdf','image','zip','presence','ledger','survey','writing','language','library','directory','opportunity','share','everyday-math','everyday-dates','everyday-calendar','everyday-colors','everyday-text','everyday-ui'];
const luxurySamples = {
  "dividir-conta": [
    "Total com serviço",
    "R$ 132,00",
    "4 pessoas · R$ 33,00 cada"
  ],
  "comparar-embalagens": [
    "Preço por kg",
    "R$ 12,00",
    "Pacote A: R$ 12/kg · B: R$ 15/kg"
  ],
  "ajustar-receita": [
    "Farinha",
    "450 g",
    "300 g para 4 pessoas → 6 pessoas"
  ],
  "regra-de-tres": [
    "Proporção direta",
    "30",
    "2 → 10 · 6 → 30"
  ],
  "calcular-valor-hora": [
    "Valor por hora",
    "R$ 50,00",
    "R$ 4.000 ÷ 80 horas"
  ],
  "calcular-ponto-equilibrio": [
    "Ponto de equilíbrio",
    "100 unidades",
    "R$ 2.000 ÷ R$ 20 de margem unitária"
  ],
  "ratear-desconto": [
    "Total final",
    "R$ 90,00",
    "R$ 60 + R$ 40 − R$ 10"
  ],
  "contar-dias": [
    "Intervalo",
    "14 dias",
    "01/06/2027 a 15/06/2027 · sem incluir início"
  ],
  "somar-horas": [
    "Horas trabalhadas",
    "8h 00min",
    "08:00–17:00 · intervalo de 1h"
  ],
  "controlar-estoque": [
    "Saldo físico",
    "35 unidades",
    "50 entradas − 15 saídas"
  ],
  "registrar-vendas": [
    "Vendas registradas",
    "R$ 240,00",
    "3 itens × R$ 80,00"
  ],
  "gerenciar-despesas": [
    "Total de despesas",
    "R$ 350,00",
    "Materiais R$ 200 · transporte R$ 150"
  ],
  "controlar-receitas": [
    "Total recebido",
    "R$ 1.200,00",
    "Serviços R$ 800 · vendas R$ 400"
  ],
  "planejar-orcamento-familiar": [
    "Saldo do mês",
    "R$ 800,00",
    "Receitas R$ 4.000 · gastos R$ 3.200"
  ],
  "controlar-metas": [
    "Progresso da meta",
    "60%",
    "R$ 600 de R$ 1.000"
  ],
  "controlar-contas": [
    "A pagar",
    "R$ 180,00",
    "Total R$ 500 · pago R$ 320"
  ]
};
const luxuryEditorialSamples = {
  "editar-documento": [
    "Proposta de serviço",
    "Escopo do trabalho",
    "Entrega: revisão e diagramação",
    "Prazo: 5 dias úteis"
  ],
  "criar-link-na-bio": [
    "Marina Studio",
    "Conheça meu trabalho",
    "Portfólio · Serviços · Contato",
    "Links de demonstração"
  ],
  "criar-vitrine": [
    "Coleção artesanal",
    "Vela aromática · R$ 39",
    "Sabonete vegetal · R$ 18",
    "Contato para encomendas"
  ],
  "criar-catalogo": [
    "Coleção Casa",
    "Linha Essencial",
    "Difusor · R$ 65",
    "Vela · R$ 39"
  ],
  "criar-cardapio": [
    "Café da Praça",
    "Cafés e acompanhamentos",
    "Cappuccino · R$ 12",
    "Pão de queijo · R$ 8"
  ],
  "criar-portfolio": [
    "Marina Design",
    "Projetos selecionados",
    "Identidade visual · Editorial",
    "Apresentação e contato"
  ],
  "criar-pagina-evento": [
    "Feira Criativa",
    "12 de junho · 14h",
    "Exposição · Oficinas",
    "Local: centro cultural"
  ],
  "criar-pagina-comercial": [
    "Ateliê Aurora",
    "Serviços personalizados",
    "Identidade visual · Impressos",
    "Solicite um orçamento"
  ],
  "criar-pagina-recomendacoes": [
    "Minhas recomendações",
    "Seleção de leituras",
    "Design · Organização",
    "Comentários e links"
  ],
  "organizar-agenda": [
    "Agenda de segunda",
    "09h · Atendimento",
    "11h · Reunião",
    "14h · Entrega"
  ],
  "gerenciar-clientes": [
    "Carteira de clientes",
    "Marina · Retorno",
    "Paulo · Orçamento",
    "2 contatos de exemplo"
  ],
  "emitir-ordem-servico": [
    "Ordem de serviço 001",
    "Revisão de equipamento",
    "Valor: R$ 150",
    "Situação: em andamento"
  ],
  "gerenciar-entregas": [
    "Entregas do dia",
    "Pedido 001 · Preparando",
    "Pedido 002 · Entregue",
    "2 pedidos de exemplo"
  ],
  "planejar-conteudo": [
    "Calendário editorial",
    "Segunda · Post",
    "Quarta · Story",
    "Sexta · Vídeo"
  ],
  "planejar-viagem": [
    "Roteiro de viagem",
    "Dia 1 · Chegada",
    "Dia 2 · Passeio",
    "Dia 3 · Retorno"
  ],
  "organizar-evento": [
    "Evento de família",
    "Convidados · 20",
    "Tarefa · Reservar local",
    "Despesa prevista · R$ 300"
  ],
  "criar-formulario": [
    "Pesquisa de preferências",
    "Qual seu horário preferido?",
    "○ Manhã   ○ Tarde",
    "Resposta ilustrativa"
  ],
  "criar-pesquisa-satisfacao": [
    "Avaliação de atendimento",
    "Como foi sua experiência?",
    "1 · 2 · 3 · 4 · 5",
    "Escala ilustrativa"
  ],
  "gerar-codigo-de-barras": [
    "EAN-13",
    "7891234567895",
    "Produto de exemplo",
    "Código ilustrativo"
  ],
  "criar-calendario": [
    "Junho de 2027",
    "12 · Evento",
    "15 · Entrega",
    "Calendário mensal"
  ],
  "controlar-fidelidade": [
    "Benefício de fidelidade",
    "Cliente: Marina",
    "Benefício: desconto na próxima compra",
    "Situação: concedido"
  ],
  "registrar-despesas-veiculo": [
    "Despesas do veículo",
    "Combustível · R$ 200",
    "Manutenção · R$ 150",
    "Total · R$ 350"
  ],
  "organizar-calendario-familiar": [
    "Agenda familiar",
    "Segunda · Consulta",
    "Quarta · Escola",
    "Sábado · Passeio"
  ],
  "assistente-escrita": [
    "Mensagem profissional",
    "Olá, Marina!",
    "Gostaria de confirmar nossa reunião.",
    "Aguardo seu retorno."
  ],
  "revisar-texto": [
    "Revisão de escrita",
    "Original: Os documento estão prontos.",
    "Sugestão: Os documentos estão prontos.",
    "Concordância nominal"
  ],
  "resumir-documento": [
    "Resumo",
    "Objetivo: organizar o projeto.",
    "Prazo: cinco dias úteis.",
    "Entrega: documento revisado."
  ],
  "gerar-descricao-comercial": [
    "Vela artesanal",
    "Aroma suave de lavanda.",
    "120 g · R$ 39,00",
    "Consulte disponibilidade."
  ],
  "criar-legenda": [
    "Legenda para publicação",
    "Transforme pequenos momentos em boas lembranças.",
    "Conheça nossa coleção.",
    "Chamada para ação"
  ],
  "assistente-atendimento": [
    "Resposta ao cliente",
    "Olá! Obrigado pelo contato.",
    "Podemos preparar seu orçamento.",
    "Informe os detalhes do serviço."
  ],
  "traduzir-texto": [
    "Português → Inglês",
    "Bom dia!",
    "Good morning!",
    "Exemplo de tradução"
  ],
  "assistente-planejamento": [
    "Plano de ação",
    "1. Definir objetivo",
    "2. Organizar recursos",
    "3. Revisar a entrega"
  ],
  "assistente-produtividade": [
    "Prioridades",
    "Hoje · Enviar proposta",
    "Amanhã · Revisar orçamento",
    "Próximo passo · Confirmar reunião"
  ],
  "criar-contato-vcf": [
    "Contato digital",
    "Marina Costa",
    "Ateliê Aurora",
    "Arquivo VCF"
  ],
  "criar-evento-ics": [
    "Compromisso",
    "Reunião de projeto",
    "12/06/2027 · 14h",
    "Arquivo ICS"
  ],
  "calcular-prazo": [
    "Prazo ilustrativo",
    "01/06/2027 + 10 dias corridos",
    "11/06/2027",
    "Sem exclusões"
  ],
  "calcular-idade": [
    "Idade na data de referência",
    "Nascimento: 01/06/2000",
    "Referência: 01/06/2027",
    "27 anos completos"
  ],
  "explorar-produtos-digitais": [
    "Biblioteca Studio",
    "Modelo de orçamento",
    "Planilha de caixa",
    "Consulte licença e formato"
  ],
  "baixar-modelos-documentos": [
    "Modelo editável",
    "Proposta comercial",
    "Campos: cliente, escopo e valor",
    "Personalize antes de imprimir"
  ],
  "baixar-planilhas": [
    "Controle de caixa",
    "Entradas · R$ 800",
    "Saídas · R$ 300",
    "Saldo · R$ 500"
  ],
  "materiais-educativos": [
    "Atividade de matemática",
    "12 + 8 = ___",
    "15 − 6 = ___",
    "Exercício com gabarito"
  ],
  "servicos-remotos": [
    "Perfil profissional",
    "Revisão de documentos",
    "Atendimento remoto",
    "Exemplo de apresentação"
  ],
  "trabalhos-pontuais": [
    "Chamada de trabalho",
    "Revisão de catálogo",
    "Prazo: cinco dias úteis",
    "Escopo a combinar"
  ],
  "contribuicoes-remuneradas": [
    "Chamada de contribuição",
    "Organização de materiais",
    "Critérios: clareza e revisão",
    "Remuneração a combinar"
  ],
  "extrair-paleta": [
    "Paleta ilustrativa",
    "#164532 · Verde",
    "#D5B56E · Dourado",
    "#F6F4ED · Marfim"
  ],
  "verificar-contraste": [
    "Contraste de texto",
    "Preto sobre branco",
    "21:1",
    "Atende AA e AAA"
  ],
  "gerar-link-utm": [
    "Campanha de exemplo",
    "Origem: instagram",
    "Mídia: social",
    "Campanha: colecao"
  ],
  "remover-duplicados": [
    "Lista sem repetições",
    "Entrada: A, B, A, C",
    "Saída: A, B, C",
    "1 repetição removida"
  ],
  "comparar-listas": [
    "Comparação de listas",
    "A: maçã, pera",
    "B: pera, uva",
    "Comum: pera"
  ]
};
const luxuryVisualSamples = {"remover-fundo":["Fundo uniforme","Transparência","remove"],"editar-fotografia":["Original","Ajuste de contraste","photo"],"criar-colagem":["Fotos individuais","Composição em grade","collage"],"melhorar-resolucao":["Imagem pequena","Imagem ampliada","scale"],"editar-imagens-em-lote":["Arquivos originais","Imagens padronizadas","batch"],"comprimir-pdf":["PDF original","PDF otimizado","compress"],"unir-pdfs":["Dois documentos","Documento único","merge"],"separar-pdf":["Documento completo","Páginas selecionadas","split"]};
const sampleLandscape = '<svg viewBox="0 0 120 80" aria-hidden="true"><rect width="120" height="80" fill="#dbe8dc"/><circle cx="88" cy="22" r="11" fill="#d6ae61"/><path d="M0 80V55L38 20 72 61 94 38 120 65V80Z" fill="#477d65"/><path d="M0 80V68L35 45 64 72 95 54 120 70V80Z" fill="#174d39"/></svg>';
const sampleSubject = '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M46 28H74L80 69H40Z" fill="#b68b51"/><path d="M52 28V17Q60 8 68 17V28" fill="none" stroke="#174d39" stroke-width="4"/><path d="M49 40H71" stroke="#fff4d8" stroke-width="3"/></svg>';
const samplePage = '<span class="sc-sample-page" aria-hidden="true"><i></i><i></i><i></i></span>';
function luxuryVisual(slug){
 const data=luxuryVisualSamples[slug];if(!data)return '';
 const [before,after,kind]=data;
 const pdf=['compress','merge','split'].includes(kind);
 const art=(side)=>pdf?samplePage.repeat(kind==='merge'&&side==='before'||kind==='split'&&side==='before'?2:1):kind==='remove'?sampleSubject:sampleLandscape.repeat(kind==='collage'&&side==='after'?4:kind==='batch'?2:1);
 return '<div class="sc-luxury-visual" data-kind="'+kind+'"><small>Esquema ilustrativo · não é um arquivo processado</small>'+['before','after'].map((side,i)=>'<figure data-side="'+side+'"><div class="sc-sample-art">'+art(side)+'</div><figcaption>'+esc(i?after:before)+'</figcaption></figure>').join('')+'</div>';
}
const luxuryDesignSamples = {"criar-post":["post","ATELIÊ AURORA","Pequenos detalhes.","Grandes momentos."],"criar-panfleto":["flyer","CAFÉ DA PRAÇA","Uma pausa especial","Conheça nosso cardápio"],"criar-cartao-de-visita":["business","MARINA COSTA","Design & Comunicação","Contato profissional"],"criar-banner":["banner","COLEÇÃO CASA","Design para viver bem","Conheça a coleção"],"criar-convite":["invite","CELEBRAÇÃO","Você é nosso convidado","12 de junho · 19h"],"criar-logotipo":["logo","A","AURORA","Ateliê criativo"],"criar-etiquetas":["label","LINHA ESSENCIAL","Vela artesanal","Lavanda · 120 g"],"criar-certificado":["certificate","CERTIFICADO","Marina Costa","Participação em oficina criativa"],"criar-anuncio":["ad","OFERTA ESPECIAL","R$ 39,00","Vela artesanal · Consulte condições"]};
function luxuryDesign(slug){
 const data=luxuryDesignSamples[slug];if(!data)return '';
 const [kind,kicker,headline,detail]=data;
 return '<div class="sc-luxury-design"><small>Composição ilustrativa · não é a arte exportada</small><div class="sc-design-art" data-kind="'+kind+'"><span>'+esc(kicker)+'</span><strong>'+esc(headline)+'</strong><p>'+esc(detail)+'</p></div></div>';
}
// Fail the build if an eligible collection editor loses its contextual sample.
const luxuryCoverage = new Set([...Object.keys(luxurySamples),...Object.keys(luxuryEditorialSamples),...Object.keys(luxuryVisualSamples),...Object.keys(luxuryDesignSamples)]);
const luxuryMissing = PUBLIC_COLLECTION.filter(tool=>![99,100].includes(tool.id)&&!luxuryCoverage.has(tool.slug));
if(luxuryMissing.length)throw new Error('Missing contextual Studio samples: '+luxuryMissing.map(tool=>tool.slug).join(', '));
const startLabels = {image:'Escolha suas imagens',pdf:'Escolha seus PDFs',design:'Personalize sua arte',presence:'Monte a sua página',ledger:'Seus registros',library:'Escolha um material',survey:'Perguntas e respostas',opportunity:'Chamada e proposta',directory:'Acesse o serviço'};
export function writeCollection(target,{origin,indexing}) {
  const dir=path.join(target,'ferramentas','colecao');
  fs.mkdirSync(dir,{recursive:true});
  for(const name of ['collection.css','luxury-preview.js','photo-project.js','image-pixels.js','image-inspector.js',...scripts.map(s=>s+'.js')])fs.copyFileSync(path.join(source,name),path.join(dir,name));
  fs.cpSync(path.join(source,'vendor'),path.join(dir,'vendor'),{recursive:true});
  for(const tool of PUBLIC_COLLECTION){
    if(!scripts.includes(tool.engine))throw Error('Motor de ferramenta ausente: '+tool.slug);
    const route='/ferramentas/'+tool.slug+'/',canonical=origin+route,title=esc(tool.title),desc=esc(tool.description);
    const pageDir=path.join(target,'ferramentas',tool.slug);
    fs.mkdirSync(pageDir,{recursive:true});
    const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a3e2d"><meta name="robots" content="'+(indexing?'index,follow':'noindex,nofollow,noarchive,nosnippet')+'"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' blob: data:; frame-src \'self\' about:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>'+title+' grátis | TAMÃO Studio</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:title" content="'+title+' | TAMÃO Studio"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:description" content="'+desc+'"><link rel="stylesheet" href="/ferramentas/studio.css"><link rel="stylesheet" href="/ferramentas/colecao/collection.css">';
    const access=tool.id===99||tool.id===100?STUDIO_TRUST.replace('Sem cadastro','Conta para dados pessoais'):STUDIO_TRUST;
    const hero='<section class="ts-hero"><span class="ts-primary-icon">'+studioToolIcon(tool.slug)+'</span><p class="kicker">TAMÃO Studio · '+esc(tool.group)+'</p><h1>'+title+'</h1><p class="lead">'+desc+'</p>'+access+'</section>';
    const directory=tool.id===99||tool.id===100;
    const guide=guides[tool.slug];
    const preview=directory?'':'<section class="sc-panel sc-empty-preview" aria-label="Exemplo de uso" data-nosnippet>'+
      '<span class="sc-preview-kicker">EXEMPLO DE USO</span><div class="sc-empty-art" aria-hidden="true">'+studioToolIcon(tool.slug)+'</div>'+
      '<h2>'+esc(guide.heading)+'</h2><p>'+esc(guide.example)+'</p>'+(luxurySamples[tool.slug]?'<div class="sc-luxury-sample"><small>Dados ilustrativos · não registrados</small><span>'+esc(luxurySamples[tool.slug][0])+'</span><strong>'+esc(luxurySamples[tool.slug][1])+'</strong><p>'+esc(luxurySamples[tool.slug][2])+'</p></div>':'')+(luxuryEditorialSamples[tool.slug]?'<div class="sc-luxury-editorial"><small>Exemplo ilustrativo</small><strong>'+esc(luxuryEditorialSamples[tool.slug][0])+'</strong>'+luxuryEditorialSamples[tool.slug].slice(1).map(line=>'<p>'+esc(line)+'</p>').join('')+'</div>':'')+luxuryVisual(tool.slug)+luxuryDesign(tool.slug)+'</section>';
    const toResult=directory||tool.engine==='presence'?'':'<button type="button" class="sc-switch" aria-controls="sc-output">Ver resultado ↓</button>';
    const toFields=toResult?'<button type="button" class="sc-switch" aria-controls="sc-input">Voltar aos campos ↑</button>':'';
    const work='<div class="sc-work'+(directory?' sc-directory-work':'')+'"><section id="sc-input" class="sc-panel" tabindex="-1" aria-labelledby="sc-input-title"><h2 id="sc-input-title">'+(startLabels[tool.engine]||'Comece aqui')+'</h2><noscript><p>Ative o JavaScript para usar esta ferramenta.</p></noscript><div id="sc-controls"></div><p id="sc-status" class="sc-status" role="status" aria-live="polite"></p>'+toResult+'</section><section id="sc-output" class="sc-panel" tabindex="-1" aria-labelledby="sc-output-title" hidden><h2 id="sc-output-title">Resultado</h2><button type="button" class="sc-luxury-expand sc-screen-only" aria-pressed="false" hidden>Ampliar resultado</button><div id="sc-result" class="sc-output-data"></div>'+toFields+'</section>'+preview+'</div>';
    const html='<!doctype html><html lang="pt-BR"><head>'+head+'</head><body data-studio-id="'+tool.id+'" data-studio-slug="'+tool.slug+'">'+STUDIO_HEADER+'<main class="sc-shell"><p class="crumb"><a href="/">Início</a> / <a href="/ferramentas/">Ferramentas</a> / '+title+'</p>'+hero+work+studioRelatedHtml(tool.slug)+'</main>'+STUDIO_FOOTER+'<script type="module" src="/ferramentas/colecao/'+tool.engine+'.js"></script><script type="module" src="/ferramentas/colecao/luxury-preview.js"></script></body></html>';
    fs.writeFileSync(path.join(pageDir,'index.html'),html);
  }
}
