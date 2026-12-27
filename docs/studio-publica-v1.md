# TAMÃO Publica — primeira entrega e condições de ativação

O Studio mantém o HTML gratuito, o projeto editável e a publicação simples já
existente. As nove ferramentas de páginas compartilham uma representação
completa de conteúdo, sem converter fotos, valores, categorias ou programação
em blocos de texto. A prévia é local, isolada, com visual de celular e computador.
O arquivo começa com `kind: "tamao.publica"`, versão 1; também aceita os dois
formatos antigos e pode ser reaberto nos editores de origem.

## Proposta comercial aprovada para desenvolvimento

| Produto | Prazo exato | Preço avulso |
|---|---:|---:|
| studio_publica_30 | 30 dias | R$ 2,90 |
| studio_publica_90 | 90 dias | R$ 6,90 |
| studio_publica_365 | 365 dias | R$ 24,90 |

Um endereço por compra. Renovação voluntária, com preservação do período
restante e sem débito recorrente automático. O endereço reservado permanece
vinculado ao projeto. A revisão de uma atualização mantém a versão anteriormente
aprovada disponível. O proprietário pode retirar e retomar, o moderador pode
bloquear. Ressarcimento, contestação, prazo vencido, retirada e falta de
aprovação impedem a entrega pública. O arquivo permite recuperação local.

## Contratos implementados nesta entrega

- Conteúdo e renderização comum, 6 MiB por documento, 12 itens nos editores
  especializados, JPEG até 900 × 800, sem HTML arbitrário, script, formulário
  ou imagem externa. Metadados JPEG não essenciais são removidos; a prévia
  decodifica as fotos antes de abrir. A prévia não transmite arquivos.
- O editor e o importador privado aceitam o projeto de origem de até 20 MiB.
  Em vitrine, cardápio, catálogo, portfólio e página comercial, a cópia pode
  ultrapassar o limite de hospedagem por causa das fotos. O aparelho calcula
  o tamanho em bytes incluindo os separadores do JSONB e otimiza somente as
  fotos grandes até a cópia caber em 6 MiB. A ordem, os textos, preços e
  contatos permanecem iguais. O editor mantém o original. A prévia mostra a
  redução antes do envio e o servidor confere o tamanho de novo.
- Endereço candidato `/publica/{slug}/`, HTML de projeção aprovada, sem
  propagação de dados privados, cache ou indexação inicial.
- Modelo do ciclo de revisão e vigência, três valores em centavos, vínculo de
  um pedido a uma única página, confirmação e reversão da fonte financeira
  autoritativa. O modelo não é uma API financeira nem um banco de produção.

## O que falta para abrir as vendas

A versão padrão mantém a rota de hospedagem, o painel, as três ofertas e o
agendamento desativados. A prévia local e a exportação gratuita continuam
disponíveis. Os testes isolados usam pedidos e pagamentos fictícios.

Gerar as duas etapas separadamente a partir da mesma revisão. Cada saída SQL
exige uma migração atômica ou `psql -X -1 -v ON_ERROR_STOP=1`. Os seis
arquivos em `supabase/studio-candidates/` são entradas do gerador. Aplicá-los
diretamente junto com a base duplicaria objetos e alteraria o financeiro.

1. `node scripts/studio-publica-install-v1.mjs foundation` gera a base
   `studio_publica_foundation_closed_v1`. Ela cria nove tabelas com RLS
   e 36 funções próprias, sem habilitar a interface, agendar tarefas,
   criar ofertas ou alterar o preço e o processamento dos produtos atuais.
   A restrição `studio_publica_staged_v1` impede liberar a venda, sinalizar
   prontidão financeira ou iniciar a recuperação durante esta etapa.
2. `node scripts/studio-publica-edge-v1.mjs studio-publica` e o mesmo comando
   com `studio-publica-recovery` emitem os arquivos das funções. A geração
   não publica nada. Conferir o SHA-256 de cada saída com o registrado no
   teste da revisão. Manter as variáveis de ativação ausentes ou falsas.
3. `node scripts/studio-publica-install-v1.mjs bridge` gera uma **mudança
   separada no financeiro compartilhado**. Exige a base fechada, sem pedidos
   ou ofertas de hospedagem. Revalida as definições existentes e remove a
   restrição de instalação dentro da transação. Os controles seguem fechados.

O teste `tests/studio-publica-install-v1.sh` usa apenas o PostgreSQL 17
descartável do CI. Compara o financeiro antes e depois da primeira etapa,
exercita as duas etapas, cria uma página sintética e duas vigências e
confere as nove tabelas após restaurar um arquivo de dados em outro banco.
A restauração depende das tabelas de origem de usuários, pedidos e recibos.
No ambiente real, verificar se o executor de backup inclui essas nove
tabelas e confirmar a restauração conjunta. Os leitores têm apenas SELECT
nas tabelas da hospedagem e não podem executar as funções do módulo.
Nunca instalar as fixtures de teste em produção. Antes de ativar
a jornada, validar as permissões no ambiente de destino, a restauração,
a moderação e os limites de resposta com arquivos completos. Verificar
o agendamento, a rota e o recebedor. Aprovar o texto e o preço de cada
oferta e homologar a operação com o provedor, incluindo renovação, estorno
e conciliação. Manter a emissão fechada até concluir essas verificações.

## Jornada comercial e de administração (candidata)

A instalação isolada da jornada acrescenta limites por proprietário (20
projetos), lista e consulta individual, fila de revisão, denúncias agregadas
por revisão e visualizações por dia (não visitantes únicos; nenhum IP
armazenado nas tabelas de métricas). O servidor separa a origem administrativa
da origem do cliente, exige Auth confirmado e decodifica JPEG com limites
explícitos antes de aceitar o documento. Contas anônimas não podem comprar.

O novo escritor de intenção usa **o pedido central existente**, em uma única
transação com o vínculo da página e o texto/hash exato dos termos aceitos.
Não utiliza a regra de compra única dos pacotes digitais. Um pedido pendente
deve ser recuperado antes de iniciar outro para a mesma página. A autorização
de emissão usa a mesma âncora e reivindicação central irreversível; a resposta
do POST não comprova pagamento. A recuperação consulta o recebedor verificado
e a prova canônica; só o recibo confirmado permite entregar o prazo isolado,
sem confundir a hospedagem com a entrega de um pacote digital. A renovação
preserva o endereço e o saldo de dias.

Os arquivos candidatos permanecem fora do fluxo automático de migrações.
As travas independentes do banco começam fechadas, e o servidor inicia
com `STUDIO_PUBLICA_ROUTE_ENABLED` e `STUDIO_PUBLICA_SALES_ENABLED` falsos.
A homologação usa dados e respostas PSP de teste, nunca pagamentos reais.
O candidato financeiro separado estende somente as três combinações de
produto/preço/prazo e reutiliza o comprovante de liquidação, a realização, a
reconciliação e a rede centrais. Ainda faltam homologar a instalação no banco
autorizado, aprovar as ofertas e termos, validar a rota real e liberar as travas comerciais.
A interface privada candidata oferece importação do arquivo completo, prévia,
consentimento, envio para revisão, seleção de oferta autorizada, QR Pix local,
histórico de pedidos, retirada/retomada, vigência e visitas. O build normal
não inclui a interface ou o botão de hospedagem: ambos exigem os opt-ins
`TAMAO_STUDIO_PUBLICA_UI=1` e `TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED=1`. A interface não autoriza vendas; depende da API
e da oferta aprovada. O teste de navegador usa respostas isoladas e não
realiza pagamentos.
O arquivo da função Pages e a inclusão condicional em _routes.json já estão implementados; a rota permanece excluída do build normal. O adaptador de rota implementa o acesso ao conteúdo aprovado, contador
agregado de carregamentos, formulário de denúncia da versão atual e rejeição
de upstream com cache, redirecionamento ou resposta inválida. Não habilitar as travas antes desses pontos.

### Candidato financeiro por vigência

Usar a etapa `bridge` apenas com revisão explícita da mudança financeira.
A transação recusa divergência das funções centrais
inspecionadas e não altera ofertas, valores financeiros nem controles.
A classificação de pacotes digitais não muda; o pedido de hospedagem exige
a vinculação à página e consentimento exato, incluindo a versão histórica
aprovada. O relatório real de liberação Mercado Pago permanece obrigatório.
Cada período (inclusive renovação antecipada) só é realizado financeiramente
após o vencimento daquele período integral, não na confirmação do Pix.
Páginas bloqueadas exigem revisão; retirada voluntária não pausa a vigência.
A política existente distribui 2% de indicação e 10% do líquido realizado
via fundo coletivo, observando as elegibilidades, fechamento e carência de
7 dias. Estornos, contestações e divergências de prova revertem os benefícios
pendentes pelos gatilhos centrais. O candidato não libera resgate nem movimenta
dinheiro. A homologação isolada reutiliza definições centrais inspecionadas
e dados fictícios, sem simular recebimentos em produção. Antes da abertura,
revalidar o worker real, termos de serviço e a integração com moderação/suporte.

### Recuperação independente do navegador

O worker candidato processa no máximo dois pedidos ancorados e com emissão
reivindicada por ciclo, mediante lease de três minutos. A confirmação de
Pix depende de GET autenticado ao provedor, e a entrega é feita pelo mesmo
RPC idempotente, inclusive se o cliente fechou o navegador. O banco gera para cada disparo uma autorização de uso único, válida
por 45 segundos e restrita à recuperação da hospedagem. O serviço só recebe
a autorização temporária e responde sem identificadores de clientes. O serviço tem duas travas independentes: a
variável `STUDIO_PUBLICA_RECOVERY_ENABLED` e `recovery_enabled` no banco.
Ambas ficam fechadas por padrão. Vendas novas também exigem um heartbeat
privado recente do worker com conta verificada (máximo de 10 minutos).
A fila é operacional, não um livro financeiro.
O componente `studio-publica-dispatch-v1.sql` retarda o envio quando a fila
está ociosa e mantém os controles fechados após a instalação. A cada minuto
o agendador pode chamar `public.studio_publica_dispatch_tick_v1()` com o
usuário proprietário. Nenhum cron de produção é criado pelo candidato.
O teste usa um receptor HTTP local que descarta as requisições ao final.
Falhas de transporte geram nova tentativa, preservando o recibo e a vigência.
Um estorno confirmado percorre a rotina central de bloqueio. A apuração do
líquido, da vigência cumprida e da rede continua a usar o agendador central
de `coupon-net-auto`, separado da recuperação do Pix.

O serviço aceita somente requisições de trabalho sem parâmetros, com leitura
limitada a 64 bytes e cota adicional de dois disparos autorizados por minuto.
Descarta a autorização ao usá-la, mesmo quando o pedido é inválido.

### Revisão de páginas no Admin

Com o recurso habilitado, o superadministrador acessa **Revisar páginas
hospedadas** na área de descoberta. A fila mostra no máximo 25 páginas por vez
e exclui as do próprio moderador. A versão aprovada e a enviada aparecem em
quadros isolados, sem navegação. Os destinos dos links aparecem por escrito.

A aprovação exige a mesma versão analisada e nenhuma denúncia pendente.
Encerrar denúncias conserva o histórico e só reconhece a contagem exibida
para a versão conferida. Se chegar outra denúncia, atualize a fila e confira
novamente. A recusa mantém a versão aprovada. O bloqueio retira a página do
ar e descarta o envio pendente. Cada decisão registra o responsável, a
página, a versão e o horário em uma tabela privada. Nenhuma decisão de
moderação autoriza uma cobrança ou um pagamento.

### Recuperação do pedido pelo cliente

A confirmação de compra inicia uma emissão e uma consulta automática ao
mesmo pedido. Se a conexão cair na emissão, a interface só consulta o Pix.
O QR e o código para copiar dependem da resposta verificada. A consulta
manual permanece disponível depois que a operação terminar.

Quando falta a autorização de emissão e ainda há tempo, o histórico permite
retomar o pedido com confirmação explícita. Depois de 24 horas, somente um
pedido sem autorização de emissão, recibo, benefício ou vigência pode ser
substituído por esse motivo. Pedidos com emissão incerta continuam em
conferência para evitar duplicidade.

### Do editor para Minhas páginas

Nas nove ferramentas, **Hospedar no TAMÃO** abre a conta em outra aba.
O editor e a conta trocam uma cópia em memória por `BroadcastChannel`.
Só um identificador aleatório temporário segue no link. A conta retira
esse parâmetro do endereço e pede o projeto em um canal de resposta
separado. A prévia deve continuar aberta e atualizada. A transferência
só pode ocorrer uma vez em até dois minutos e termina se a prévia fechar.

O projeto recebido passa pelo mesmo validador da importação de arquivo.
O usuário precisa conferir o conteúdo, escolher o endereço e consentir
antes do envio para análise. O projeto é descartado quando a sessão muda.
Se o navegador não permitir a transferência ou o prazo terminar, use
**Baixar projeto completo** na prévia e importe o arquivo na conta.
A prévia da própria conta não oferece outra transferência.
