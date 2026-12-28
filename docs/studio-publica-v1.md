# TAMÃO Publica — abertura comercial e operação

O Studio mantém o HTML gratuito, o projeto editável e a publicação simples já
existente. As nove ferramentas de páginas compartilham uma representação
completa de conteúdo, sem converter fotos, valores, categorias ou programação
em blocos de texto. A prévia é local, isolada, com visual de celular e computador.
O arquivo começa com `kind: "tamao.publica"`, versão 1; também aceita os dois
formatos antigos e pode ser reaberto nos editores de origem.

## Planos de hospedagem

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
- Endereço `/publica/{slug}/`, HTML de projeção aprovada, sem
  propagação de dados privados, cache ou indexação inicial.
- Modelo do ciclo de revisão e vigência, três valores em centavos, vínculo de
  um pedido a uma única página, confirmação e reversão da fonte financeira
  autoritativa. O modelo não é uma API financeira nem um banco de produção.

## Ordem de instalação e abertura

O portal Cliente inclui a rota e o painel de hospedagem. O Admin inclui a revisão em Descoberta. A autorização de compra depende do banco e da API. A prévia local e a exportação gratuita continuam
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
   teste da revisão. Manter o banco fechado durante a instalação inicial.
3. `node scripts/studio-publica-install-v1.mjs bridge` gera uma **mudança
   separada no financeiro compartilhado**. Exige a base fechada, sem pedidos
   ou ofertas de hospedagem. Revalida as definições existentes e remove a
   restrição de instalação dentro da transação. Os controles seguem fechados.

4. Aplicar `scripts/studio-publica-contract-v1.sql` em uma migração e instalar
   os dois pacotes Edge verificados. No projeto oficial, a ausência de uma
   substituição explícita usa a configuração desta versão. Em outros projetos,
   cada função exige ativação explícita. Os controles do banco sempre prevalecem.
5. Executar `scripts/studio-publica-start-v1.sql` uma vez. Ele ativa a gestão
   de páginas e um agendamento de recuperação por minuto. Verificar o uso
   do bilhete, a confirmação recente do recebedor e a consulta de endereço
   inexistente na rota publicada. As compras continuam fechadas.
6. Executar `scripts/studio-publica-open-v1.sql` uma vez. O código herda os
   campos de vendedor, atendimento e cancelamento da oferta aprovada do
   cardápio e grava condições específicas para cada prazo. Os três planos
   entram juntos na mesma transação. Sem confirmação recente, a operação falha.
   A retomada depois de uma pausa não deve reinserir ofertas.

Para pausar novas vendas, definir apenas `sales_enabled=false` na linha única
de `public.studio_publica_control_v1`. Manter a gestão, a rota e a recuperação
para os pedidos existentes. Para retomar, validar a saúde do serviço e as
três ofertas antes de reativar o mesmo controle. O cliente pode consultar
e baixar as condições aceitas em cada pedido mesmo durante uma pausa nas vendas.
A cópia usa o registro original vinculado à página, com verificação de integridade.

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

## Jornada comercial e de administração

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
As travas do banco começam fechadas. No servidor, `STUDIO_PUBLICA_ROUTE_ENABLED=false` desativa a API inteira e `STUDIO_PUBLICA_SALES_ENABLED=false` impede novas compras.
A homologação usa dados e respostas PSP de teste, nunca pagamentos reais.
O candidato financeiro separado estende somente as três combinações de
produto/preço/prazo e reutiliza o comprovante de liquidação, a realização, a
reconciliação e a rede centrais.
A interface privada oferece importação do arquivo completo, prévia,
consentimento, envio para revisão, seleção de oferta autorizada, QR Pix local,
histórico de pedidos, retirada/retomada, vigência e visitas. A compilação oficial inclui a gestão. Para ocultar só os controles, usar `TAMAO_STUDIO_PUBLICA_UI=0`. A opção `TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED=0` retira também a rota pública e interrompe a exibição das páginas. A compra exige uma oferta ativa no servidor. O teste de navegador usa respostas isoladas e não
realiza pagamentos.
A rota do Cloudflare Pages é exclusiva do portal Cliente. O adaptador de rota implementa o acesso ao conteúdo aprovado, contador
agregado de carregamentos, formulário de denúncia da versão atual e rejeição
de upstream com cache, redirecionamento ou resposta inválida. Não habilitar as travas antes desses pontos.

### Integração financeira por vigência

Usar a etapa `bridge` apenas com revisão explícita da mudança financeira.
A transação recusa divergência das funções centrais
inspecionadas e não altera ofertas, valores financeiros nem controles.
A classificação de pacotes digitais não muda; o pedido de hospedagem exige
a vinculação à página e consentimento exato, incluindo a versão histórica
aprovada. O relatório real de liberação Mercado Pago permanece obrigatório.
A primeira versão das ofertas aguardava o vencimento de cada período para a
realização financeira. Para as ofertas de 28/12/2026, vale a regra de início
da vigência descrita na seção de pagamento antes da análise.
Páginas bloqueadas exigem revisão; retirada voluntária não pausa a vigência.
A política existente distribui 2% de indicação e 10% do líquido realizado
via fundo coletivo, observando as elegibilidades, fechamento e carência de
7 dias. Estornos, contestações e divergências de prova revertem os benefícios
pendentes pelos gatilhos centrais. O candidato não libera resgate nem movimenta
dinheiro. A homologação isolada reutiliza definições centrais inspecionadas
e dados fictícios, sem simular recebimentos em produção. Antes da abertura,
revalidar o worker real, termos de serviço e a integração com moderação/suporte.

### Recuperação independente do navegador

O serviço de recuperação processa no máximo dois pedidos ancorados e com emissão
reivindicada por ciclo, mediante lease de três minutos. A confirmação de
Pix depende de GET autenticado ao provedor, e a entrega é feita pelo mesmo
RPC idempotente, inclusive se o cliente fechou o navegador. O banco gera para cada disparo uma autorização de uso único, válida
por 45 segundos e restrita à recuperação da hospedagem. O serviço só recebe
a autorização temporária e responde sem identificadores de clientes. A opção
`recovery_enabled` no banco é obrigatória em todos os projetos. Somente o
projeto oficial aceita a ativação pelo banco quando a variável
`STUDIO_PUBLICA_RECOVERY_ENABLED` está ausente. Quando presente, qualquer
valor diferente de `true` bloqueia o serviço antes de consumir o bilhete.
O site e o agendador usam a mesma leitura da conta central. Assim como na
loja do Studio, a versão oficial habilita a consulta quando a opção
`STUDIO_PREMIUM_PROVIDER_READ_ENABLED` está ausente. Uma opção explícita
diferente de `true` impede a consulta. Nenhum código substitui o recebedor ou
a credencial. Uma falha retorna ao agendador autenticado apenas a etapa,
sem dados do pagamento, da conta ou do cliente.
O banco inicia fechado. Vendas novas também exigem um heartbeat
privado recente do worker com conta verificada (máximo de 10 minutos).
A fila é operacional, não um livro financeiro.
O componente `studio-publica-dispatch-v1.sql` retarda o envio quando a fila
está ociosa e mantém os controles fechados após a instalação. A cada minuto
o agendador pode chamar `public.studio_publica_dispatch_tick_v1()` com o
usuário proprietário. A instalação do agendamento ocorre somente na etapa de gestão.
O teste usa um receptor HTTP local que descarta as requisições ao final.
Falhas de transporte geram nova tentativa, preservando o recibo e a vigência.
Um estorno confirmado percorre a rotina central de bloqueio. A apuração do
líquido, da vigência de cada oferta e da rede continua a usar o agendador central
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

### Primeira publicação com Pix antes da análise humana

A atualização de 28/12/2026 usa as nove tabelas existentes. A conferência dos
dados, dos links e das fotos acontece antes do Pix. O aceite da oferta
`publica-20261228-v2` inclui a revisão conferida pelo titular. O primeiro pedido
reserva essa versão. O moderador só pode decidir depois da confirmação do Pix
pelo recibo central sem bloqueios. A aprovação e a liberação da vigência
ocorrem na mesma transação. O tempo de espera pela decisão não consome o prazo.

A recusa ou o bloqueio inicial grava uma única solicitação de devolução
integral e aciona o envio depois do commit. Se o envio falhar, a rotina
agendada o recupera. A devolução é feita no pagamento de origem, com a mesma
chave de idempotência por pedido. O serviço confere o recebedor, a referência,
a moeda, o valor, o meio de pagamento e o estado no Mercado Pago. A solicitação
aceita passa a ser consultada sem novo POST. A confirmação requer leitura
do pagamento reembolsado e recibo central integralmente revertido. Uma
resposta incerta nunca é apresentada como estorno confirmado.

Em **Admin → Descoberta → Revisar páginas hospedadas**, confira os estornos
pendentes. Em caso de divergência, localize o pedido no histórico, confira
o saldo e a situação do pagamento original no Mercado Pago. Evite qualquer
Pix avulso ou segunda devolução. Uma pendência em conferência ou com mais de
dez minutos suspende novas vendas de hospedagem. O acompanhamento continua
durante a suspensão. O botão de atualizar na conta mostra a situação atual.

Para as ofertas novas, o cálculo da rede pode avançar após a aprovação e o
início do período contratado, condicionado ao valor líquido liberado e à
reconciliação. Permanecem as regras de carência e as retenções por contestação.
O sistema não distribui valores apenas por receber o Pix. Renovações usam o fim
do prazo anterior, quando futuro. Uma alteração de conteúdo não cria pedido.
Recusá-la preserva a versão aprovada. O titular pode preparar uma cópia
editável em Minhas páginas sem compartilhar dados com outro serviço.

#### Ordem de atualização a partir da versão de 27/12

1. Executar os testes de instalação, devolução e navegador. Aplicar
   `scripts/studio-publica-prepay-v2.sql` em transação única. Os controles
   de antecipação e do novo serviço começam desligados.
2. Publicar a função `studio-publica` gerada pelo empacotador oficial.
   A rota do trabalho interno exige um bilhete aleatório de uso único.
   `STUDIO_PUBLICA_REFUND_ENABLED=false` suspende o processamento. A consulta
   periódica original continua separada e somente leitura no provedor.
3. Habilitar `refund_worker` no controle de hospedagem e verificar a resposta da
   sondagem sem compra. Conferir os três portais e a revisão implantada.
4. Aplicar `scripts/studio-publica-prepay-open-v2.sql` em transação única.
   A troca preserva o conteúdo dos contratos anteriores e substitui apenas
   as três ofertas de hospedagem. Para interromper as vendas, desativar
   `sales_enabled` e manter a consulta de pagamentos e estornos.

### Retomar o Pix em Minhas páginas

Após a ativação da oferta de 28/12, aplicar em transação única
`scripts/studio-publica-checkout-resume-v3.sql`. O ajuste preserva o
contrato, os valores e os registros centrais. O painel usa a ação de
consulta existente. **Retomar Pix** consulta o pedido escolhido sem gerar
uma segunda cobrança. O QR e o código ficam somente na página aberta.
A consulta automática ocorre com a página visível, inclusive no retorno
do banco, com até cinco consultas por exibição e intervalo mínimo de oito
segundos. **Consultar pagamento** permite nova consulta manual.

Ao vencer o relógio, o código desaparece do painel. Para liberar outro
pedido após a emissão, o histórico central precisa comprovar o cancelamento
do Pix pelo provedor sem pagamento e o bloqueio correspondente, sem
contestação, valor devolvido, concessão de acesso ou evidência financeira
conflitante. O pedido cancelado, a reserva de emissão e o bloqueio original
permanecem no histórico. Outra contratação exige escolher o plano e aceitar
as condições de novo. Na dúvida, consultar o pagamento original e evitar
outra cobrança. Um Pix recusado pelo provedor fica em conferência. A
recusa de uma página já paga pelo moderador segue a rotina de estorno.

### Orientação de recusa e correção privada

Em **Revisar páginas hospedadas**, o moderador escolhe a razão da recusa.
Para link, preço e foto, o item é obrigatório. O servidor valida a posição
na versão analisada. A decisão registra uma categoria e uma posição, sem
campo livre para armazenar conteúdo da página. A primeira recusa solicita
o estorno integral do Pix uma única vez. Recusar uma atualização preserva
a publicação aprovada e a vigência em curso.

Em **Minhas páginas**, o titular vê a orientação e o histórico de pagamentos.
Uma opção desmarcada por padrão permite guardar a versão recusada para
correção por até 168 horas após a decisão. Privacidade, direitos de uso,
regras de publicação e denúncias em aberto impedem a cópia. Apenas o
titular autenticado pode consultá-la no detalhe ou excluí-la antes do prazo.
O acesso expira pelo relógio do banco. A rotina periódica de recuperação
limpa até 50 cópias vencidas por execução. Exclusão, expiração e nova
submissão não alteram os registros de pagamento ou a decisão do moderador.

**Corrigir esta versão** abre o campo indicado, quando disponível. Sem cópia,
importe o projeto corrigido ou edite a versão já aprovada. Confira a prévia
e autorize o envio. O servidor compara o conteúdo com a última versão
recusada para barrar reenvios idênticos no mesmo endereço. O reenvio
não cria pedido. Enquanto o estorno estiver em fila, solicitado ou em
conferência, outra cobrança no mesmo endereço fica bloqueada. Após a
confirmação, a primeira publicação corrigida exige nova escolha de plano
e novo Pix. A lista e o detalhe mostram **Aguardando estorno** após o
reenvio. **Consultar estorno** atualiza a situação sem iniciar uma cobrança. A atualização de conteúdo aprovado continua gratuita.

Com as versões anteriores já instaladas, aplique
`scripts/studio-publica-feedback-v4.sql` em uma única transação. Atualize
a função `studio-publica` pelo empacotador oficial e publique os portais.
Instalação, permissões e transições são verificadas no banco descartável
de `tests/studio-publica-install-v1.sh`. O teste de navegador usa apenas
projetos e pagamentos fictícios, sem acesso ao provedor.
