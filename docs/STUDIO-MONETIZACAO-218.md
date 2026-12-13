# TAMÃO Studio | Preço, pedido e entrega

Em 12/12/2026 o proprietário escolheu os valores de referência de 118 extras (R$ 1,90 a R$ 4,90), 50 planejadores (R$ 2,90) e 50 suítes (R$ 5,90). O acesso gratuito foi preservado. Não há assinatura. A tabela de preços não comprova ativação.

## Operação no Admin

Acesse Financeiro, abra o resumo e selecione **TAMÃO Studio · Preços e rentabilidade**. Os perfis Financeiro e Superadmin podem pesquisar produtos, conferir custos, selecionar itens e baixar a planilha. O painel carrega a estimativa do Pix do Admin e a política econômica geral da sessão, quando disponíveis. A comissão própria do Studio tem preferência quando há termos aprovados. A taxa geral de indicação serve como referência para análise. Somente a apuração financeira oficial determina o valor devido.

A tarifa e as reservas usam o bruto. O fundo usa 10% do líquido e conserva microcentavos. A comissão estimada usa o líquido e é truncada no centavo. A contribuição mínima e o custo podem usar percentual do preço ou valor fixo. O custo por produto prevalece sobre a categoria. Identifique a fonte dos custos e informe reservas validadas. O plano JSON é local e não inclui dados de clientes. Os descontos de 2 e 5 itens são estudos de margem com distribuição dos centavos por maior resto. Não há cobrança conjunta.

## Fluxo do comprador

A área autenticada em Minhas criações utiliza exclusivamente a lista revisada de produtos. A cobrança exige consulta à oferta canônica, correspondência do valor e do resumo SHA-256, aceite das condições, registro idempotente do pedido e confirmação separada para gerar Pix. A entrega exige nova conferência de pagamento e autorização de geração e guarda. O histórico permite consultar condições e recuperar os arquivos originais dentro da vigência. Os controles de venda e o recebedor central continuam no servidor. A lista pública de aprovação começa vazia.

## Revisão de lote

1. No Admin, filtre produtos com gerador. Selecione os produtos individuais a revisar e salve o plano de custos. Os 118 extras dependem da integração de entregas próprias e não entram nesse lote. Uma cesta com desconto nunca é convertida silenciosamente em um único pagamento.
2. Prepare os textos comerciais revisados em um JSON com os campos seller, support, delivery, privacy, cancellation, policyVersion e termsVersion. O canal de atendimento é https://tamao.com.br/#contact. Não copie documentos do vendedor do Clube para o repositório. Não inclua dados privados de clientes ou segredos no texto público.
3. Execute `node scripts/studio-money-release-v1.mjs plano.json termos.json revisao` em pasta privada. Confira os 100 produtos ou o subconjunto escolhido, margens e condições em revisao.json. Uma revisão não é autorização de lançamento.
4. Para exportar a versão conferida, use `node scripts/studio-money-release-v1.mjs plano.json termos.json pacote DIGEST` com o resumo conferido. Mudanças de preço, texto, custo ou referência exigem uma nova revisão. O gerador escreve o manifesto de termos e o SQL de dados, sem executar comandos remotos. Mantenha a análise de custos privada.
5. A instalação fechada exige a estrutura de consentimento de scripts/studio-money-consent-v1.sql sobre o esquema já compatível. O lote usa texto UTF-8 vinculado ao hash e exige que a venda esteja fechada. O manifesto público correspondente fica em supabase/functions/_shared/studio-reviewed-terms-v1.mjs. Repetir o lote idêntico preserva os IDs e uma oferta conflitante interrompe a transação.
6. A abertura é independente. Verifique a política do Studio, conta central, condições, backup e recuperação, conciliação e reversões. A versão oficial do servidor permanece fechada até a homologação comercial. O build do Cliente com TAMAO_STUDIO_PAID_PACKAGES=1 exige manifesto revisado e recusa a combinação com prévia interna. Desativar novas vendas deve preservar a consulta dos pedidos e a recuperação de arquivos já pagos.

## Testes reproduzíveis

- `node tests/studio-money-v1.mjs` valida os preços, o rateio, o catálogo, as negativas de consentimento e as duas modalidades de build.
- A integração isolada executa tests/sql/studio-money-consent-v1.sql em PostgreSQL descartável. A carga é sintética, deve ser executada somente nesse teste e termina em rollback. O teste verifica 100 ofertas, repetição segura, proteção de alterações, proprietário e prova após revogação.
