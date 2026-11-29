# TAMÃO Studio — contrato de evolução permanente

Data: 29/11/2026 | Programa: #1283 | Base inspecionada: 9886abf5592f482553ed246669d8a433dcdfe899

## Decisões do proprietário (preservar)
- Ferramentas essenciais gratuitas, para qualquer pessoa, com utilidade mesmo em cidades não abertas comercialmente. Identidade pessoal, páginas compartilháveis, fotos e interações sociais opcionais.
- Premium opcional, taxas próprias pequenas e economicamente sustentáveis; comissões recorrentes e fundo coletivo sobre receitas próprias elegíveis efetivamente recebidas, reconhecidas e conciliadas. Preservar percentuais e critérios atuais; não cobrar nem auditar vendas externas, custodiar dinheiro de terceiros ou remunerar simples recrutamento.
- SEO nacional desde o desenho; não prometer posições, publicar páginas vazias nem indexar dados privados.
- Sem reiniciar o sistema, ampliar plano ou exigir equipe grande. Não desabilitar fluxos existentes. Cada entrega exige evidência de código, testes e publicação separadamente.

## Inventário confirmado
| Componente | Reutilização / restrição |
|---|---|
| scripts/build-live-portals.mjs | Build separado por portal, sitemap e robots; inserir ferramentas somente no Cliente. |
| scripts/build-public-site.mjs | Build alternativo; respeitar noindex de pré-lançamento e origem validada. |
| scripts/build-public-landing-pages.mjs / build-discovery-landings.mjs | Páginas HTML estáticas e metadados; manter slugs e testes legados. |
| scripts/cloudflare-native-routes-v1-1073.mjs / cloudflare-functions-routes-v1-1074.mjs | Preservar rotas nativas e atribuição existente; não invadir /p ou /agenda. |
| js/qr-generator.js | Biblioteca MIT local com UTF-8; reaproveitar sem dependência remota. |
| js/network-pages-editor.js | Editor de convite com opções locais; não equivale a CMS persistente. |
| js/participant-native-owner.js, functions/p | Páginas por identidade/escopo; revisar propriedade e privacidade antes de expandir. |
| docs/ADS-PREPAID-CREDITS-V1-1097.md | Recarga, consumo elegível, estorno; separar caixa recebido de obrigação de serviço. |
| Rede, carteira, conciliação existentes | Revisar adaptadores e regras de elegibilidade; não criar segundo ledger concorrente. |

## Contrato de produto e SEO
Catálogo versionado de ferramentas e rotas estáveis /ferramentas/<slug>/, HTML estático com título, descrição, h1, canonical absoluto, meta robots por ambiente, Open Graph e links HTML reais. Sitemap apenas páginas públicas úteis com HTTP 200; preview, rascunho, conta e conteúdo pessoal não são indexáveis por padrão. Privacidade por autorização real, nunca só robots/noindex. Não indexar UGC automaticamente, evitar spam, links pagos identificados, remover conteúdo abusivo. Fonte primária: https://developers.google.com/search/docs/essentials/technical ; https://developers.google.com/search/docs/crawling-indexing/links-crawlable ; https://developers.google.com/search/docs/essentials/spam-policies . Sitemap não garante indexação.
Primeira ferramenta: QR Code estático de texto/link, uso sem conta e sem API, PNG para download, biblioteca local MIT, limites de entrada, erros claros, contraste e margem de leitura; nenhum input em URL, analytics, persistência ou backend. Cadastro apenas para ações persistentes, sem alterar compra/cadastro atual. Não alegar métricas, armazenamento gratuito ilimitado ou recursos ainda indisponíveis.
Próximos candidatos: cartão digital, convite, currículo, catálogo e página pessoal. Ferramentas com compartilhamento trazem aquisição; ferramentas utilitárias trazem tráfego; priorizar com evidência Search Console e custo, não volume presumido.
Critérios: mobile e teclado, entrada Unicode, erros, exportação real, teste de decodificação QR independente, CSP, isolamento dos portais, sitemap/metadata/links, noindex em preview, URL real e mesma SHA oficial pós-deploy. Meta de desempenho: manter orçamento vigente; não carregar SPA/SDK desnecessário nas ferramentas.
## Premium
Catálogo de produtos/direitos, versão de preço e regras, cobrança própria, idempotência, confirmação independente, entrega/entitlement, reconhecimento de receita elegível, reversões e conciliação; separar recargas não consumidas de receitas realizadas. Sem alteração de percentuais ou ativação comercial antes de homologação. Rastrear custos diretos e subsídio gratuito; nenhuma remuneração por curtidas, acesso repetitivo, publicidade artificial ou compra obrigatória. Indicadores: uso bem-sucedido, compartilhamento, retorno, conversão e margem.
## Continuidade
Issue #1283 é a fila de execução; #493 continua governança original. S0 registrado; S1 inventário e contrato neste documento, sujeito a revisão na PR. S2 primeiro QR público: não confundir candidato com produção. Cada rodada registrar referência, checks, SHA, resultado publicado e próxima ação. Não reabrir etapas comprovadas nem fabricar transações.
