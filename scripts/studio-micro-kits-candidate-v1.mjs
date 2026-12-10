// Internal curated journeys, not commercial offers, purchase suggestions based on tracking, or checkout.
import {microPremiumCandidateFor} from './studio-micro-premium-catalog-candidate-v1.mjs';
export const STUDIO_MICRO_KIT_CANDIDATES=Object.freeze([
  {
    "id": "negocio-local",
    "title": "Meu negócio pronto para divulgar",
    "slugs": [
      "criar-logotipo",
      "criar-cartao-de-visita",
      "criar-vitrine",
      "gerar-qr-code"
    ]
  },
  {
    "id": "emprego",
    "title": "Minha próxima oportunidade profissional",
    "slugs": [
      "criar-curriculo",
      "criar-carta-apresentacao",
      "criar-portfolio"
    ]
  },
  {
    "id": "vendas",
    "title": "Vender com organização",
    "slugs": [
      "calcular-preco-venda",
      "gerar-orcamento",
      "gerar-recibo",
      "registrar-vendas"
    ]
  },
  {
    "id": "redes-sociais",
    "title": "Conteúdo para a semana",
    "slugs": [
      "planejar-conteudo",
      "criar-post",
      "criar-legenda",
      "editar-fotografia"
    ]
  },
  {
    "id": "restaurante",
    "title": "Cardápio e divulgação",
    "slugs": [
      "criar-cardapio",
      "gerar-qr-code",
      "criar-panfleto",
      "calcular-margem-lucro"
    ]
  },
  {
    "id": "evento",
    "title": "Evento bem organizado",
    "slugs": [
      "criar-convite",
      "criar-pagina-evento",
      "organizar-evento",
      "calcular-churrasco"
    ]
  },
  {
    "id": "estudos",
    "title": "Meu plano de estudos",
    "slugs": [
      "planejar-estudos",
      "criar-calendario",
      "organizar-tarefas",
      "materiais-educativos"
    ]
  },
  {
    "id": "documentos",
    "title": "Documentos prontos para apresentar",
    "slugs": [
      "editar-documento",
      "unir-pdfs",
      "comprimir-pdf",
      "converter-imagens-para-pdf"
    ]
  },
  {
    "id": "fotografia",
    "title": "Fotos prontas para publicar",
    "slugs": [
      "editar-fotografia",
      "remover-fundo",
      "redimensionar-imagem",
      "comprimir-imagem"
    ]
  },
  {
    "id": "familia",
    "title": "Organização financeira familiar",
    "slugs": [
      "planejar-orcamento-familiar",
      "controlar-contas",
      "organizar-lista-de-compras",
      "controlar-metas"
    ]
  },
  {
    "id": "prestador",
    "title": "Prestação de serviços organizada",
    "slugs": [
      "organizar-agenda",
      "gerenciar-clientes",
      "emitir-ordem-servico",
      "gerar-orcamento"
    ]
  },
  {
    "id": "estoque",
    "title": "Etiquetas e estoque",
    "slugs": [
      "gerar-codigo-de-barras",
      "criar-etiquetas",
      "controlar-estoque",
      "registrar-vendas"
    ]
  },
  {
    "id": "viagem",
    "title": "Viagem organizada",
    "slugs": [
      "planejar-viagem",
      "calcular-combustivel",
      "calcular-custo-por-quilometro",
      "organizar-lista-de-compras"
    ]
  },
  {
    "id": "identidade",
    "title": "Minha presença profissional",
    "slugs": [
      "criar-pagina",
      "criar-cartao-digital",
      "criar-link-na-bio",
      "criar-portfolio"
    ]
  },
  {
    "id": "economia",
    "title": "Compras e economia",
    "slugs": [
      "calcular-desconto",
      "calcular-porcentagem",
      "organizar-lista-de-compras",
      "planejar-orcamento-familiar"
    ]
  },
  {
    "id": "atendimento",
    "title": "Atendimento e relacionamento",
    "slugs": [
      "assistente-atendimento",
      "gerar-link-whatsapp",
      "criar-pesquisa-satisfacao",
      "gerenciar-clientes"
    ]
  }
].map(k=>Object.freeze({...k,slugs:Object.freeze(k.slugs)})));
export function studioMicroKitsFor(slug){
 if(!microPremiumCandidateFor(slug))return Object.freeze([]);
 return Object.freeze(STUDIO_MICRO_KIT_CANDIDATES.filter(k=>k.slugs.includes(slug)));
}
