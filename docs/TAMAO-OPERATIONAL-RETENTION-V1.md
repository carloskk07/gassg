# Retenção operacional incremental

Diagnóstico de 15/12/2026: 183 MB de banco, 106 MB em cron.job_run_details, cerca de 604 mil execuções, 56 mil desafios expirados, 26 mil limites de acesso. Aproximadamente 9.800 execuções por dia.

A instalação da função não exclui nada e não instala agendamento. Por padrão executa somente prévia (até 5.000 candidatos por tabela). O modo de aplicação explícito é exclusivo do proprietário postgres, usa bloqueio transacional e lotes limitados; conserva sucessos de 30 dias, todos os status diferentes de succeeded, desafios com evidência de visualização e desafios dos últimos sete dias, limites dos últimos 30 dias. Não toca em dados comerciais, pagamentos, recibos, comissões, usuários ou anúncios comerciais.

Antes de ativar: aprovar teste isolado, confirmar backup recente e restauração; conferir contagens e ACL em produção em modo prévia. Depois, executar lote controlado e verificar contagens, saúde e impacto. Considerar execução horária somente após observar o primeiro lote. Não usar VACUUM FULL nem prometer redução imediata de espaço em disco: VACUUM normal pode permitir reutilização sem encolher o arquivo. Não eliminar evidência antiga de falha.

A regra de 7/30 dias é escolha conservadora operacional; não é política fiscal ou legal. O histórico financeiro permanece fora do escopo. Índices existentes e políticas RLS não são removidos.
