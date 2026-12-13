# TAMÃO Studio | Preço, pedido e entrega

Em 12/12/2026 o proprietário escolheu os valores de referência de 118 extras (R$ 1,90 a R$ 4,90), 50 planejadores (R$ 2,90) e 50 suítes (R$ 5,90). O acesso gratuito foi preservado. Não há assinatura. A tabela de preços não comprova ativação.

## Operação no Admin

Acesse Financeiro, abra o resumo e selecione **TAMÃO Studio · Preços e rentabilidade**. Os perfis Financeiro e Superadmin podem pesquisar produtos, conferir custos, selecionar itens e baixar a planilha. O painel carrega a estimativa do Pix do Admin e a política econômica geral da sessão, quando disponíveis. A comissão própria do Studio tem preferência quando há termos aprovados. A taxa geral de indicação serve como referência para análise. Somente a apuração financeira oficial determina o valor devido.

A tarifa e as reservas usam o bruto. O fundo usa 10% do líquido e conserva microcentavos. A comissão estimada usa o líquido e é truncada no centavo. A contribuição mínima e o custo podem usar percentual do preço ou valor fixo. O custo por produto prevalece sobre a categoria. Identifique a fonte dos custos e informe reservas validadas. O plano JSON é local e não inclui dados de clientes. Os descontos de 2 e 5 itens são estudos de margem com distribuição dos centavos por maior resto. Não há cobrança conjunta.

## Fluxo do comprador

A área autenticada em Minhas criações utiliza exclusivamente a lista revisada de produtos. A cobrança exige consulta à oferta canônica, correspondência do valor e do resumo SHA-256, aceite das condições, registro idempotente do pedido e confirmação separada para gerar Pix. A entrega exige nova conferência de pagamento e autorização de geração e guarda. O histórico permite consultar condições e recuperar os arquivos originais dentro da vigência. Os controles de venda e o recebedor central continuam no servidor. A lista pública de aprovação começa vazia.

## Revisão de lote

1. No Admin, filtre produtos com gerador. Selecione os produtos individuais a revisar e salve o plano de custos. Cinquenta extras possuem entrega em ZIP para uso local. Os outros 68 continuam fora do lote até terem entregas integradas. Uma cesta com desconto nunca é convertida silenciosamente em um único pagamento.
2. Prepare os textos comerciais revisados em um JSON com os campos seller, support, delivery, privacy, cancellation, policyVersion e termsVersion. O canal de atendimento é https://tamao.com.br/#contact. Não copie documentos do vendedor do Clube para o repositório. Não inclua dados privados de clientes ou segredos no texto público.
3. Execute `node scripts/studio-money-release-v1.mjs plano.json termos.json revisao` em pasta privada. Confira os 150 produtos ou o subconjunto escolhido, margens e condições em revisao.json. Uma revisão não é autorização de lançamento.
4. Para exportar a versão conferida, use `node scripts/studio-money-release-v1.mjs plano.json termos.json pacote DIGEST` com o resumo conferido. Mudanças de preço, texto, custo ou referência exigem uma nova revisão. O gerador escreve o manifesto de termos e o SQL de dados, sem executar comandos remotos. Mantenha a análise de custos privada.
5. A instalação fechada exige a estrutura de consentimento de scripts/studio-money-consent-v1.sql sobre o esquema já compatível. Em uma transação fechada, aplique em seguida scripts/studio-money-extras-v1.sql para estender os filtros do mesmo livro de pedidos e a verificação de preço dos extras. Nenhum desses scripts altera os controles de abertura. O lote usa texto UTF-8 vinculado ao hash e exige que a venda esteja fechada. O manifesto público correspondente fica em supabase/functions/_shared/studio-reviewed-terms-v1.mjs. Repetir o lote idêntico preserva os IDs e uma oferta conflitante interrompe a transação.
6. A abertura é independente. Verifique a política do Studio, conta central, condições, backup e recuperação, conciliação e reversões. A versão oficial do servidor permanece fechada até a homologação comercial. O build do Cliente com TAMAO_STUDIO_PAID_PACKAGES=1 exige manifesto revisado e recusa a combinação com prévia interna. Desativar novas vendas deve preservar a consulta dos pedidos e a recuperação de arquivos já pagos.

## Extras para uso no aparelho

Em 13/12/2026, o gerador passou a atender 50 das 118 ferramentas. O primeiro grupo reúne os 18 utilitários mais recentes e 12 funções de margem, porcentagem, revestimento, links, compras, tarefas, estudos, despesas, receitas, vendas, estoque e contas. O segundo grupo acrescenta vinte relatórios e organizadores de consumo, rotas, textos, listas, medidas, atendimento, entregas, viagens, oportunidades e orçamento. Os contratos antigos medidos por arquivo ou linha continuam independentes.

Apenas páginas com produto revisado recebem o link opcional. O link carrega só a chave do produto e abre a área de conta. A seleção não registra pedido. A consulta volta ao servidor antes do aceite e o Pix exige confirmação separada.

O pacote contém uma ferramenta HTML e um manifesto com SHA-256. Extraia o ZIP e abra o HTML em um navegador com JavaScript. As linhas podem ser coladas de uma planilha. O limite é de 500 linhas por processamento. A ferramenta permite imprimir e exportar, sem enviar dados para o TAMÃO. O arquivo não salva alterações ao fechar a página. O comprador conserva sua cópia após o período de recuperação. Uma revogação bloqueia novos downloads e não remove cópias locais.

O prazo proposto de recuperação é de 30 dias, seguindo os pacotes existentes. A conta pode terminar a primeira entrega de um extra após voltar ao histórico, pois o pedido já identifica integralmente o produto. O histórico dos planejadores e suítes continua limitado à recuperação do conteúdo original.

## Testes reproduzíveis

- `node tests/studio-money-v1.mjs` valida os preços, o rateio, o catálogo, as negativas de consentimento e as duas modalidades de build.
- A integração isolada executa tests/sql/studio-money-consent-v1.sql em PostgreSQL descartável. A carga é sintética, deve ser executada somente nesse teste e termina em rollback. O teste verifica 150 ofertas, repetição segura, proteção de alterações, proprietário e prova após revogação. Também testa um ZIP real com recibo sintético, recuperação exata e bloqueio após estorno.
