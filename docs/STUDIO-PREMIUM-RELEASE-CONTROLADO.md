# Studio Premium — release controlado S4

> **BLOQUEIO: referência histórica, não instalar o SQL de #1329.** O arquivo permanente abaixo antecede #1397–#1400 e não inclui a proteção de escritores. Usar apenas um novo pacote gerado pelo CI da versão revisada, com hash e evidências vinculados ao commit exato, após aprovação da instalação. Nenhum pacote atual está autorizado a ser instalado. A recuperação do novo schema privado foi homologada com dados sintéticos (backup #65 e #66); comprovação hospedada permanece pendente.

Mandato #1283. Pacote fechado, sem oferta comercial e sem novo cron. Código homologado: PR #1329, head 9b97c5853f21ba6d23db38af9dda15cee85c88fb, main f1ed1f4c0d9868ea8d2bf06722a83797fb6c2f8c.
- SQL: scripts/releases/20261130151110_studio_premium_release_v1.sql (nome gerado por CLI no CI).
- SHA-256: 54d61ad37e20c5fcc01bbe2c994144e8c864fafb7ad39a00eccaadec55b18fdf. Reconstrução da main conferida byte a byte pelo hash. Original: run 46446264396, artifact 15392270932.
- Audit 46446264176; visual 46446264177; integração isolada 46446264396: todos SUCCESS.
- 18 tabelas RLS, 29 RPCs de serviço, controles fechados, nenhum registro comercial; não confundir com saldo disponível.
## Evidência de candidato atualizado
O gerador `scripts/generate-studio-premium-release-package.sh` produz o artefato `studio-premium-release-package-candidate` somente após testar o SQL exato em PostgreSQL descartável e reverter a transação. `manifest.json` identifica o commit realmente testado, workflow/run/attempt, nome e SHA-256 do SQL, escopo de teste e autorização de instalação/ativação explicitamente falsa. `SHA256SUMS` verifica a cópia do pacote; `SOURCE-SHA256SUMS` vincula os 16 módulos em ordem. Não confundir SHA de merge sintético da PR com o head ou a main. Antes de qualquer instalação futura, exigir prova de equivalência ao commit aprovado e conservar os bytes e evidências fora de artefatos temporários. O manifesto não é uma autorização de instalação.

## Instalação controlada
O SQL histórico fica fora de supabase/migrations enquanto o CI ainda executa os fixtures candidatos de criação/rollback; replay duplo falharia. Não usar db push ou reaplicar. Conservar o nome/hash histórico apenas como evidência; não usar aquele arquivo em instalação; registrar a versão efetivamente atribuída pelo Supabase na issue, não presumir igualdade de timestamps.
1. Antes de instalar: confirmar PR aprovada e main exata; comparar SHA-256; verificar backup recente e restauração validada; conferir divergência de schema e ausência das tabelas candidatas. Produção em 30/11: tabelas orders/controls ausentes; papel backup existente; duas constraints esperadas presentes; os dois anchors do extrato correspondem exatamente uma vez; zero fontes Studio. Repetir imediatamente antes da instalação.
2. Aplicar o pacote íntegro, uma única migração transacional, sem fixtures, sem ofertas, sem habilitar controles. Em caso de falha, verificar rollback e histórico antes de qualquer tentativa. Não alterar cron, credenciais ou Edge nesta etapa.
3. Após instalar: executar somente leitura para conferir tabela/ACL/RLS, gates, ausência de ofertas e registros comerciais, preservação das fontes existentes, readback do extrato e cron. Registrar versão real, checar advisors e backup/restore posterior.
4. Implantar Edge candidata separadamente mantendo flags desativadas; testar autenticação, autorização e cron existente. Validar prova real de conta e relatórios do Mercado Pago antes de liberar pagamento. Aprovar oferta, termos, percentual direto e política de resgate antes de habilitar; não inventar percentuais.
## Rollback operacional
Manter todos os controles fechados; nenhuma exclusão de dados nem restauração destrutiva automática. Se for necessário desfazer DDL, revisar dependências e estado dos registros, preservar extrato e fontes preexistentes, obter backup e testar reversão isoladamente. Não executar drop em produção por tentativa.
## Estado
Pacote homologado em ambiente descartável; arquivo permanente em revisão. A instalação hospedada, confirmação de backup recente e abertura comercial ainda não realizadas.
