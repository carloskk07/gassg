# TAMÃO ERP — Despesas operacionais gerais

## Limite desta entrega
O contrato executável de domínio em supabase/functions/_shared/operating-expense-contract.js é uma base técnica sem persistência, API ou interface administrativa. Não habilita despesas em produção. Uma consulta somente leitura ao catálogo em 28/11/2026 encontrou as tabelas de custos de campanhas V1.255 e outras autoridades financeiras, mas não identificou tabela geral de despesas operacionais.

## Escopo e fontes
Despesas próprias: infraestrutura, software, comunicação, serviços profissionais, impostos, escritório, tarifas bancárias não registradas em outra fonte, outros custos operacionais documentados. Não registrar novamente marketing V1.255, benefícios, saques de participantes, estornos, taxas de PSP já deduzidas do líquido, aportes ou fundos de revendas. Uma categoria "outros" nunca autoriza dupla contabilização. Separar competência, vencimento e pagamento. Declaração de pagamento não é conciliação bancária.

## Contrato de domínio
Registro com identificador, competência, vencimento, valor inteiro em centavos, categoria, descrição, ator e data de registro. Eventos posteriores de declaração de pagamentos parciais ou integrais, correção de pagamento e correção de despesa. Não editar nem excluir eventos anteriores. Referência documental única, comparação sem distinguir maiúsculas/minúsculas, identificadores únicos, limite de pagamento pelo saldo, correção de despesa apenas sem pagamento ativo. Projeção determinística de valor comprometido, pagamentos declarados, saldo aberto e vencido. Eventos devem chegar em ordem de persistência; replays idempotentes devem ser resolvidos na transação antes da projeção. Nenhuma função emite Pix ou movimenta dinheiro.

## Próxima integração obrigatória
- Criar migração em ambiente isolado com tabelas/eventos imutáveis, chaves e índices; RLS, ACL restritas, sem leitura/escrita direta por clientes, nem exposição de dados nos portais públicos.
- Usar autorização real de admin no servidor: superadmin para mutações, superadmin/finance para leitura; ator obtido do JWT e validado novamente no banco. Não confiar nos IDs enviados pelo navegador. Idempotência com conteúdo idêntico, conflito explícito, bloqueio transacional por despesa, unicidade global de referências. Validar ordem e data no servidor em America/Sao_Paulo. Impedir double-counting cruzado com autoridades existentes, inclusive tarifas de PSP.
- Testar transações concorrentes, replays, correções, papéis, ausência de bypass, falha de rede e limites monetários. Projetar agregados completos por competência e vencimento no banco; paginar apenas registros detalhados.
- Integrar no Financeiro existente sem telas fictícias: registrar obrigação, declarar pagamento, corrigir com motivo, filtrar por período e categoria, consultar histórico e exportar. Acessibilidade e testes de navegador. Preservar histórico PF durante migração PJ.
- Só publicar após validação isolada da migração, integração real, auditoria e verificação dos três portais. Não criar despesa de teste em produção.

## Resultado gerencial futuro
Somar fontes não sobrepostas somente após vincular receitas por competência, despesas gerais, custos de divulgação, encargos de PSP e incentivos efetivamente realizados. O caixa exige saldo inicial e extrato/transferências conciliados. Nenhuma projeção deste contrato isolado representa DRE, caixa disponível, lucro ou prova bancária.
