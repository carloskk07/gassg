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
- Endereço candidato `/publica/{slug}/`, HTML de projeção aprovada, sem
  propagação de dados privados, cache ou indexação inicial.
- Modelo do ciclo de revisão e vigência, três valores em centavos, vínculo de
  um pedido a uma única página, confirmação e reversão da fonte financeira
  autoritativa. O modelo não é uma API financeira nem um banco de produção.

## Ainda NÃO disponível para venda

O renderizador e a prévia podem ser publicados sem cobrar. A rota candidata
não foi registrada. Os três SKUs não foram inseridos no catálogo aprovado.
Nenhum Pix, saldo, pedido ou comissão foi criado.

Antes de abrir vendas: persistência e transações com bloqueio por página e
unicidade de pedido e comprovante; limites de espaço e envio no servidor,
decodificação real de JPEG; moderação administrativa, denúncia e retirada;
vincular os novos SKUs ao checkout, termos e recebimento central já existentes
sem duplicar carteira ou destinatário; comprovar conciliação, entrega e reversão
de ganhos/indicações/fundo usando a política vigente; verificar restauração e
desempenho; QR real, publicação e renovação, histórico no Studio e contador de
visitas agregado sem dados pessoais. Habilitar somente após homologação desses
fluxos. Não reaproveitar ofertas de produtos existentes para liberar hospedagem.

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

As tabelas e funções candidatas permanecem fora das migrações de produção.
As três travas independentes do banco começam fechadas, e o servidor inicia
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

Instalar `studio-publica-finance-v1.sql` somente após storage e journey,
com revisão explícita. A transação recusa divergência das funções centrais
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
