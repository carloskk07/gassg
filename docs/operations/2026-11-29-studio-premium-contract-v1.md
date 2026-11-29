# TAMÃO Studio S4 — contrato do motor Premium universal (candidato)
 
## Decisão e limite desta entrega
S3 foi distribuído em 340391ba com deploy oficial 46316435435, STUDIO_OFFICIAL_ROUTE_OK, 7/7 CI candidato e captura Opera. A validação positiva com sessão Cliente real em produção continua pendente; não fabricar páginas ou pagamentos. S4 começa em paralelo apenas na camada de contrato sem ativação comercial.

O módulo puro `supabase/functions/_shared/studio-premium-contract-v1.mjs` não é um endpoint, não está ligado a nenhum checkout, não grava dados e não concede direitos. Nenhum preço ou prazo comercial aprovado. Os três candidatos iniciais são mais projetos privados, personalização avançada e indicadores da própria página. Não vender até implementação e prova de entrega; hoje os recursos gratuitos enumerados no contrato permanecem gratuitos. Valores do teste são exclusivamente sintéticos.

## Reutilização obrigatória
- `payment-entitlement.js`: comprovante não equivale à entrega. Usar confirmação/recuperação PSP oficial e validação de efeitos reais; não confiar em status enviado pelo navegador.
- `merchant-billing-entitlement.js`: vincular pedido/conta/valor e prova aplicada.
- `network_fee_package_tick_v1_1030`, `network_ads_pool_tick_v1_1154` e guardas V1.1156: fonte única, liquidação, reversão, maturação e bloqueio. Não estender tipos de fonte sem migração auditada; não criar outra carteira/payout nem alterar percentuais.
- Reaproveitar vínculo de indicação autenticado e imutável, regras aprovadas, fundo e extrato existentes. Sem bônus por cliques/cadastros, autoindicação ou venda de terceiros. Valores e elegibilidade específicos de Premium exigem política explícita; nenhum cálculo de comissão neste contrato.
- Saques mantêm regras vigentes, nunca iniciados por este módulo.

## Próxima implementação transacional (não implementada aqui)
1. Catálogo versionado com preço em centavos, duração, capacidade efetivamente entregue, termos e gates desligados por padrão; snapshot imutável da oferta na intenção.
2. Intenção idempotente por titular autenticado; PSP no recebedor oficial; referência única, moeda, valor, titular e evento verificados; recuperação de ACK perdido sem duplicar Pix. Não armazenar dados do cartão nem receber valores de terceiros.
3. Ledger de direitos de acesso com unicidade por pedido/provedor, revisão e vigência explícitas; transação serializa criação, repetição e reversão. Função pura apenas classifica evidência carregada pelo servidor; jamais substitui ACL/RLS ou autorização real. Entrega idempotente e revogação sem apagar os projetos do usuário. Sem redução de direitos gratuitos.
4. Liquidação e realização verificadas separadamente do acesso. Períodos parcialmente realizados exigem razão de reconhecimento própria, com chave de evento única; não chamar este contrato para contabilizar cada período ou repartir valores. O caso inicial do contrato só aceita prova de realização integral. Receita elegível não significa crédito concedido: usar os fluxos existentes de maturação, reversão e payout.
5. Contestação, refund total/parcial, estorno após uso ou expiração: bloquear fonte e direitos pagos para revisão conservadora, preservar histórico, impedir novos créditos e reprocessamento. Resolver via trilha autorizada; não reativar automaticamente a partir de payload.
6. RLS/ACL serviço apenas, Auth permanente, Admin somente leitura/controle com auditoria, não vazar evidências, valor ou identidade de terceiros. Isolar portais; política de recuperação e backup/restore pós-migração.
7. CI com banco e Auth descartáveis: concorrência, replay, falsificação, entrega, expiração, reversão, corte de receita, isolamento, ausência de regressão. Depois prova financeira real no Admin autorizada e termos/contabilização antes de liberação. Nenhum Pix real ou gate comercial ativado por esta PR.

## Gate de conclusão
O resultado `accessCandidate` ou `revenueCandidate` é classificação, jamais ordem de pagamento ou direito persistido. Provar atomicidade e idempotência no banco na próxima PR. Não considerar S4 concluído até entrega, integração PSP e Rede, evidência de receita e operação oficial.
