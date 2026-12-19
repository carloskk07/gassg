# Primeira oferta Studio Premium — proposta interna, NÃO APROVADA

## Produto candidato

- Produto: `studio_extra_projects` — Projetos privados adicionais.
- Capacidade proposta: até quatro projetos adicionais ativos simultaneamente, além do projeto gratuito. O limite de quatro existe no SQL como limite técnico; esta proposta não o transforma em compromisso comercial aprovado.
- Vigência proposta: 30 dias contados da entrega comprovada.
- Preço experimental proposto: R$ 4,90, pagamento único por Pix. Não é preço vigente. Confirmar tarifa, valor mínimo, custo operacional, tratamento tributário e margem antes da aprovação.
- Sem assinatura, renovação automática ou segunda compra prometida. O guard atual bloqueia novo pedido do mesmo produto.
- Durante a vigência: criar e editar projetos adicionais, respeitando os limites técnicos.
- Após vencimento ou revogação: manter leitura e exclusão dos projetos não excluídos, sem criar ou editar projetos adicionais. Não prometer retenção indefinida. Validar exportação no portal antes de incluí-la na oferta.
- Ferramentas gratuitas continuam independentes da compra.

## Minuta de informação pré-contratual (não publicar)

O pacote amplia a capacidade de projetos privados do Studio em até quatro projetos adicionais simultâneos durante 30 dias após a liberação. O valor total proposto é R$ 4,90, mediante pagamento único por Pix. O benefício não é liberado apenas pela geração do Pix: depende da confirmação financeira e da entrega registrada. Não há cobrança automática. Após o término, a criação e edição dos projetos adicionais ficam indisponíveis, preservadas as funções de consulta e exclusão enquanto os projetos estiverem armazenados. O acesso gratuito não depende da contratação.

Antes da venda, completar e aprovar identificação do fornecedor, canais de atendimento, prazo de atendimento e liberação, política de retenção, cancelamento, reembolso e exercício dos direitos do consumidor, com revisão jurídica e contábil. Não usar esta minuta como termos finais nem limitar direitos por cláusula técnica.

## Controle de liberação

1. Comprovar backup e restauração posteriores à migração 20261208221652.
2. Validar conta recebedora, requisitos Pix e taxas efetivas do Mercado Pago; homologar confirmação, entrega, estorno e conciliação com autorização separada.
3. Aprovar explicitamente preço, duração, quantidade, termos finais versionados, política de suporte/reembolso, distribuição do fundo e comissão direta. Não aplicar percentual por analogia com outros produtos.
4. Vincular ID imutável da oferta, versão da política, versão dos termos e SHA-256 do conteúdo aprovado. Revalidar as versões exibidas no fluxo.
5. Instalar apenas os componentes autorizados, inicialmente com flags fechadas; comprovar readback e isolamento. Ativação comercial exige decisão separada.

Não contém oferta cadastrada, credencial, cobrança ou autorização de produção. Todos os valores e condições são propostas de revisão.

## Economia unitária e decisão do piloto

A regra candidata atual reserva 10% do líquido realizado ao fundo coletivo (microcentavos), com comissão direta configurável de até 5%, arredondada para baixo em centavos. São limites do código atual, não autorização de distribuição. A margem deve descontar reservas de tributos, custo variável e reembolsos, explicitamente informadas; nenhuma delas é presumida zero.

Exemplo exclusivamente hipotético: venda de R$ 4,90, líquido R$ 4,85, fundo R$ 0,485, comissão direta máxima R$ 0,24. Com reservas ilustrativas somando R$ 1,00, contribuição restante R$ 3,125. A contribuição não é lucro contábil. Confirmar dados reais e critério de margem antes de aprovar oferta. O cálculo interno em `scripts/studio-premium-pilot-economics-v1.mjs` não autoriza ativação.

## Recuperação pós-migração: ação operacional

Workflow verificado: [Encrypted application and Auth checkpoint](https://github.com/carloskk07/tamao-backup/actions/workflows/auth-application-checkpoint.yml). Selecionar main, Run workflow, confirmação AUTH. Conferir novo checkpoint e restauração isolada vinculada ao novo run, sem reutilizar evidência anterior à migração 20261208221652. A execução manual requer acesso ao GitHub; não confundir health/retention com restauração de um novo dump. Storage é excluído desse checkpoint. Não alterar credenciais, cron, políticas ou chaves para disparar a rotina.
