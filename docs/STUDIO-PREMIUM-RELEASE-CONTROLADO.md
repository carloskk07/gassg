# Studio Premium — release controlado S4

> **BLOQUEIO: referência histórica, não instalar o SQL de #1329.** O arquivo permanente abaixo antecede #1397–#1400 e não inclui a proteção de escritores. Usar apenas um novo pacote gerado pelo CI da versão revisada, com hash e evidências vinculados ao commit exato, após aprovação da instalação. A instalação incremental específica foi autorizada e concluída em 08/12/2026; não reaplicar. Nenhuma ativação comercial está autorizada. A recuperação do novo schema privado foi homologada com dados sintéticos (backup #65 e #66); comprovação hospedada permanece pendente.

Mandato #1283. Pacote fechado, sem oferta comercial e sem novo cron. Código homologado: PR #1329, head 9b97c5853f21ba6d23db38af9dda15cee85c88fb, main f1ed1f4c0d9868ea8d2bf06722a83797fb6c2f8c.
- SQL: scripts/releases/20261130151110_studio_premium_release_v1.sql (nome gerado por CLI no CI).
- SHA-256: 54d61ad37e20c5fcc01bbe2c994144e8c864fafb7ad39a00eccaadec55b18fdf. Reconstrução da main conferida byte a byte pelo hash. Original: run 46446264396, artifact 15392270932.
- Audit 46446264176; visual 46446264177; integração isolada 46446264396: todos SUCCESS.
- 18 tabelas RLS, 29 RPCs de serviço, controles fechados, nenhum registro comercial; não confundir com saldo disponível.
## Estado hospedado confirmado em 04/12/2026
O baseline histórico já consta no histórico hospedado como `20261130152515 studio_premium_release_v1`. A consulta somente leitura confirmou 18 tabelas RLS, controles comerciais fechados, zero pedidos/ofertas/recibos/concessões/realizações/projetos extras e ausência do schema privado de intenções. Portanto NÃO reaplicar o baseline nem o pacote integral atualizado.

## Candidato incremental preservado
- PR #1402, integrada em `7369259b9e782519e18d5099b170e5396c207c8d`; CI #47332373050 tentativa 1, commit testado `56a5348084b52eb873469be2ce2db6b3f044b6d8`.
- Arquivo permanente: `scripts/releases/20261204121906_studio_premium_intent_upgrade_v1.sql`, fora de migrations.
- SHA-256 SQL: `a92338b97af0c6644c6f03527450863457f038d5173cbe3977681c419222ea69`.
- Artefato original 15840045641, ZIP SHA-256 `75ce9fc587f079f5e5dbe0aaf3622817654eb0ea4415c4c425bdfe9b25bc69ff`. ZIP conferido; arquivo e três evidências preservados byte a byte (Git blob SHA correspondente); cinco fontes idênticas entre commit testado e merge #1402.
- Evidência em `scripts/releases/studio-premium-intent-upgrade-evidence/`: manifesto e checksums originais. Não editar estes arquivos históricos. A instalação foi posteriormente autorizada de forma específica e concluída; a ativação permanece não autorizada.
- Homologação: preflight fechado, locks NOWAIT, 18 tabelas RLS, 29 RPCs de serviço, bloqueio de escritor legado, teste de realização e rejeição de gate aberto/schema parcial; rollback integral.
- Para futura instalação incremental: revalidar baseline, estado atual e backup/restore recentes; executar o SQL exato em uma única transação somente após aprovação específica. Nenhuma criação de ofertas, flags ou transações. A prova isolada não equivale a instalação hospedada.

## Evidência de candidato atualizado
O gerador `scripts/generate-studio-premium-release-package.sh` produz o artefato `studio-premium-release-package-candidate` somente após testar o SQL exato em PostgreSQL descartável e reverter a transação. `manifest.json` identifica o commit realmente testado, workflow/run/attempt, nome e SHA-256 do SQL, escopo de teste e autorização de instalação/ativação explicitamente falsa. `SHA256SUMS` verifica a cópia do pacote; `SOURCE-SHA256SUMS` vincula os 16 módulos em ordem. Não confundir SHA de merge sintético da PR com o head ou a main. Antes de qualquer instalação futura, exigir prova de equivalência ao commit aprovado e conservar os bytes e evidências fora de artefatos temporários. O manifesto não é uma autorização de instalação.

## Instalação controlada
O SQL histórico fica fora de supabase/migrations enquanto o CI ainda executa os fixtures candidatos de criação/rollback; replay duplo falharia. Não usar db push ou reaplicar. Conservar o nome/hash histórico apenas como evidência; não usar aquele arquivo em instalação; registrar a versão efetivamente atribuída pelo Supabase na issue, não presumir igualdade de timestamps.
1. Antes de instalar: confirmar PR aprovada e main exata; comparar SHA-256; verificar backup recente e restauração validada; conferir baseline hospedado 20261130152515, presença das 18 tabelas, controles fechados, ledger vazio, ACL esperadas e ausência do schema privado/guard. Conferir os anchors do extrato e preservar fontes preexistentes. Repetir imediatamente antes da instalação.
2. Aplicar somente o candidato incremental preservado, após autorização específica, em uma única migração transacional, sem fixtures, ofertas ou habilitação de controles. Nunca reaplicar o pacote integral. Em caso de falha, verificar rollback e histórico antes de qualquer tentativa. Não alterar cron, credenciais ou Edge nesta etapa.
3. Após instalar: executar somente leitura para conferir tabela/ACL/RLS, gates, ausência de ofertas e registros comerciais, preservação das fontes existentes, readback do extrato e cron. Registrar versão real, checar advisors e backup/restore posterior.
4. Implantar Edge candidata separadamente mantendo flags desativadas; testar autenticação, autorização e cron existente. Validar prova real de conta e relatórios do Mercado Pago antes de liberar pagamento. Aprovar oferta, termos, percentual direto e política de resgate antes de habilitar; não inventar percentuais.
## Rollback operacional
Manter todos os controles fechados; nenhuma exclusão de dados nem restauração destrutiva automática. Se for necessário desfazer DDL, revisar dependências e estado dos registros, preservar extrato e fontes preexistentes, obter backup e testar reversão isoladamente. Não executar drop em produção por tentativa.
## Estado
Baseline histórico instalado em 30/11. Atualização incremental instalada em 08/12/2026, versão hospedada 20261208221652, após autorização específica, SHA-256 e backup/restore pré-DDL verificados. NÃO reaplicar.

### Readback e abertura comercial
- 18 tabelas RLS, 29 RPCs autorizadas ao serviço, guard privado instalado, escritor legado e escrita direta de pedidos bloqueados; seis gates fechados, ledger vazio. Extrato e 23 rotinas existentes preservados. Evidência: #1283, comentário 7533041662.
- Checkpoint 48127930526, restauração 48128261582 e health 48145395371 aprovados ANTES da instalação. Exigir novo checkpoint e restauração que incluam a versão 20261208221652 antes de implantar a próxima etapa. Não presumir que backup anterior cubra o novo schema privado.
- Checkout hospedado v2 conferido em 08/12: nove arquivos idênticos à main 69b96b17; apenas recuperação/consulta, emissão, conciliação e entrega bloqueadas no código. Catálogo ainda não hospedado.
- Primeiro piloto: somente `studio_extra_projects`, uma oferta imutável com ID, preço em centavos, duração, versão de política e termos explicitamente aprovados. O adaptador candidato não tem aprovação por padrão e mantém intentEnabled=false; o endpoint oficial permanece exatamente somente leitura, sem vincular escritor ou oferta até revisão comercial específica. Não aprovar uma oferta apenas por existir na tabela.
- Para abertura: homologar a conta real do Mercado Pago (identidade do vendedor Brasil e evidências), adaptadores de claim/POST idempotente/recuperação/entrega/conciliação, fluxo de expiração, estorno e suporte; aprovar oferta, termos, limites, comissão, fundo e resgate antes da ativação. Não prometer renovação/segunda compra: guard atual a bloqueia até política específica. Nenhum pagamento real nesta fase.
