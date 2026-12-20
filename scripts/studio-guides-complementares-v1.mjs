// Additional guides for collection and standalone tools. The build verifies every destination.
export const moreGuides={
  "organizar-agenda": {
    "title": "Agenda de compromissos por pessoa e horário | TAMÃO",
    "description": "Organize compromissos por data, início, fim e responsável. Veja conflitos de horário na agenda local e baixe a lista para continuar depois.",
    "heading": "Como reservar dois horários seguidos sem sobreposição?",
    "answer": "Use o mesmo nome para a pessoa ou equipe em todos os registros. Preencha o início e o fim de cada compromisso. Na mesma data, o segundo pode começar exatamente quando o primeiro termina.",
    "example": "Um atendimento das 9h às 9h40 permite outro às 9h40. Se a preparação levar dez minutos, reserve esse intervalo e comece o seguinte às 9h50.",
    "tip": "Esta agenda organiza a sua lista no aparelho. Para receber reservas de clientes por um endereço público, use o acesso ao TAMÃO Agenda acima.",
    "links": [
      [
        "criar-evento-ics",
        "Criar um lembrete para um horário"
      ],
      [
        "gerenciar-clientes",
        "Organizar contatos de clientes"
      ]
    ]
  },
  "gerenciar-clientes": {
    "title": "Cadastro de clientes com contatos e histórico em notas | TAMÃO",
    "description": "Monte uma lista de clientes, organize os contatos por grupo e pesquise as anotações de atendimento. Exporte uma consulta ou guarde a cópia editável.",
    "heading": "Como encontrar a pessoa certa quando dois nomes coincidem?",
    "answer": "Mantenha o nome completo e um contato que permita distinguir os registros. Use o grupo para o tipo de atendimento e anote no campo de observações a data, o assunto tratado e o próximo passo.",
    "example": "Se duas clientes se chamam Ana, consulte o contato antes de editar. Uma nota como “12/05, enviamos opções de tecido, aguardar escolha” ajuda a retomar a conversa.",
    "tip": "O arquivo de consulta pode conter contatos. Confira as linhas selecionadas antes de compartilhá-lo. Para reabrir os registros no Studio, guarde a cópia em JSON.",
    "links": [
      [
        "criar-contato-vcf",
        "Salvar um contato no telefone"
      ],
      [
        "organizar-agenda",
        "Agendar o retorno"
      ]
    ]
  },
  "gerenciar-despesas": {
    "title": "Controle de despesas por categoria com exportação CSV | TAMÃO",
    "description": "Registre gastos com data, descrição, categoria e valor. Filtre o mês e confira o total, a média e a distribuição antes de baixar o CSV.",
    "heading": "Como descobrir qual categoria concentrou os gastos?",
    "answer": "Registre cada gasto uma vez. Use uma categoria constante e reserve a descrição para identificar o item. Escolha o mês e confira se o campo de pesquisa está vazio para ver a distribuição completa.",
    "example": "Com R$ 45,00 de embalagem e mais R$ 35,00 na mesma categoria, o grupo soma R$ 80,00. Se o mês totalizou R$ 200,00, as embalagens representam 40% dos gastos.",
    "tip": "Se a soma parecer baixa, confira o período e retire a busca por palavras. Tanto os indicadores quanto o CSV acompanham a consulta.",
    "links": [
      [
        "controlar-receitas",
        "Conferir os valores recebidos"
      ],
      [
        "baixar-planilhas",
        "Baixar uma planilha de fluxo de caixa"
      ]
    ]
  },
  "controlar-receitas": {
    "title": "Controle de recebimentos por mês e origem | TAMÃO",
    "description": "Anote entradas por data e fonte, procure recebimentos e veja os totais do mês. Exporte a consulta em CSV ou salve a cópia para editar depois.",
    "heading": "Como acompanhar um pedido recebido em duas parcelas?",
    "answer": "Lance cada recebimento na data em que aconteceu e use a mesma referência na descrição. A fonte identifica a origem. Pesquise a referência para reunir as parcelas ou filtre um mês para ver apenas as entradas do período.",
    "example": "Um serviço de R$ 300,00 teve um sinal de R$ 100,00 em agosto e os R$ 200,00 restantes em setembro. A consulta de setembro mostra R$ 200,00 desse serviço.",
    "tip": "Se também registrou a venda em outra ferramenta, lembre que venda e recebimento podem descrever o mesmo negócio. Não some os dois registros como entradas independentes.",
    "links": [
      [
        "registrar-vendas",
        "Consultar o registro de vendas"
      ],
      [
        "gerar-recibo",
        "Preparar o recibo de uma parcela"
      ]
    ]
  },
  "emitir-ordem-servico": {
    "title": "Criar e imprimir ordem de serviço por cliente | TAMÃO",
    "description": "Organize serviço, cliente, responsável, data, valor e andamento. Encontre o pedido pela busca e imprima apenas a ordem selecionada.",
    "heading": "Como separar pedidos parecidos antes de imprimir uma ordem?",
    "answer": "Dê ao serviço uma referência curta e acrescente o objeto do pedido. Registre cliente, responsável e situação. Ao imprimir, abra a ação da própria ordem e confira se a prévia mostra apenas aquele trabalho.",
    "example": "Para duas cadeiras recebidas no mesmo dia, use “014 · cadeira azul” e “015 · cadeira cinza”. Registre nas observações se a troca é do assento ou do encosto.",
    "tip": "Atualize a situação da ordem existente conforme o trabalho avançar. Criar uma linha a cada etapa pode fazer o mesmo serviço aparecer várias vezes.",
    "links": [
      [
        "gerenciar-clientes",
        "Localizar os dados de contato"
      ],
      [
        "gerenciar-entregas",
        "Organizar a entrega depois do serviço"
      ]
    ]
  },
  "gerenciar-entregas": {
    "title": "Controle de entregas com endereço, data e situação | TAMÃO",
    "description": "Organize pedidos por destinatário e data prevista. Consulte entregas pendentes, em rota, entregues ou devolvidas e exporte a seleção em CSV.",
    "heading": "Como preparar a lista de entregas do dia?",
    "answer": "Preencha a data prevista e identifique cada pedido pelo código ou destinatário. Use a busca para localizar o dia ou a situação e confirme os endereços antes de retirar os itens para entrega.",
    "example": "Se o pedido 32 voltou porque o estabelecimento estava fechado, atualize a linha para “Devolvida”. Registre a nova combinação nas notas antes de alterar a data prevista.",
    "tip": "A situação depende de atualização manual. A lista organiza os pedidos e não acompanha o deslocamento do entregador em tempo real.",
    "links": [
      [
        "organizar-agenda",
        "Separar horários para entregas"
      ],
      [
        "calcular-combustivel",
        "Estimar litros para o percurso"
      ]
    ]
  },
  "controlar-fidelidade": {
    "title": "Controle de benefícios de fidelidade por cliente | TAMÃO",
    "description": "Anote a concessão e o uso de benefícios por cliente, consulte o histórico e marque cada registro como disponível, utilizado ou cancelado.",
    "heading": "Como registrar a utilização de um benefício sem duplicá-lo?",
    "answer": "Crie uma linha na data de concessão. Descreva a vantagem e as condições para uso. Quando o cliente retornar, pesquise pelo nome, confira as condições e mude a situação da mesma linha.",
    "example": "Uma oficina oferece uma revisão simples depois de um serviço. Quando o cliente usar a revisão, a oficina altera o registro de “Disponível” para “Utilizado” e anota a data.",
    "tip": "O controle é manual e não calcula pontos. Antes de confirmar um uso, consulte a cópia mais recente para evitar divergências entre aparelhos.",
    "links": [
      [
        "gerenciar-clientes",
        "Organizar os clientes por grupo"
      ],
      [
        "criar-pesquisa-satisfacao",
        "Avaliar o atendimento depois do uso"
      ]
    ]
  },
  "planejar-orcamento-familiar": {
    "title": "Orçamento familiar mensal com receitas e despesas | TAMÃO",
    "description": "Registre entradas e gastos da casa e confira o saldo do mês. Consulte os lançamentos, baixe a seleção em CSV e mantenha uma cópia editável.",
    "heading": "Como conferir o saldo da casa sem contar uma despesa duas vezes?",
    "answer": "Escolha um único jeito de registrar as compras feitas no cartão. Se lançar cada compra individualmente, evite lançar novamente o total da fatura no mesmo controle. Selecione o mesmo período para receitas e despesas.",
    "example": "Em um mês com R$ 3.000,00 de entradas e R$ 2.450,00 de gastos registrados, o saldo dos lançamentos é de R$ 550,00.",
    "tip": "O saldo corresponde às linhas da consulta. Ele pode diferir do saldo no banco quando há valores anteriores ao período ou registros ainda ausentes.",
    "links": [
      [
        "controlar-contas",
        "Organizar contas por vencimento"
      ],
      [
        "comparar-embalagens",
        "Comparar preços nas compras da casa"
      ]
    ]
  },
  "controlar-contas": {
    "title": "Contas a pagar por vencimento, em aberto e pagas | TAMÃO",
    "description": "Cadastre vencimentos e valores, marque as contas pagas e confira quais ainda estão em aberto. Veja a parcela vencida e baixe a consulta.",
    "heading": "Como ler os totais em aberto e vencido?",
    "answer": "O total em aberto reúne as contas que ainda não foram marcadas como pagas. Entre elas, as que têm data anterior a hoje compõem o valor vencido. Essa parcela já está incluída no total em aberto.",
    "example": "Duas contas de R$ 80,00 e R$ 120,00 continuam em aberto. Se apenas a primeira venceu, há R$ 200,00 em aberto, dos quais R$ 80,00 estão vencidos.",
    "tip": "Edite o lançamento original ao confirmar uma quitação. Marcar a conta como paga apenas atualiza a lista e não movimenta dinheiro.",
    "links": [
      [
        "planejar-orcamento-familiar",
        "Conferir entradas e gastos da família"
      ],
      [
        "criar-evento-ics",
        "Criar um lembrete de vencimento"
      ]
    ]
  },
  "registrar-despesas-veiculo": {
    "title": "Controle de gastos do veículo por data e categoria | TAMÃO",
    "description": "Registre combustível, manutenção, pedágio e outras despesas. Consulte um veículo de cada vez e use o total do período para calcular o custo por km.",
    "heading": "Como separar os gastos de dois veículos?",
    "answer": "Escolha um identificador estável para cada veículo e repita-o em todos os lançamentos. Selecione a categoria do gasto, informe o valor e use a descrição para registrar a quilometragem ou o detalhe da manutenção.",
    "example": "Para comparar carro e moto, use identificadores diferentes como “Carro A” e “Moto B”. Pesquise um deles e confira as despesas do mês antes de exportar a seleção.",
    "tip": "Ao calcular o custo por quilômetro, use a distância percorrida pelo mesmo veículo entre as mesmas datas dos gastos.",
    "links": [
      [
        "calcular-custo-por-quilometro",
        "Dividir os gastos pela distância rodada"
      ],
      [
        "planejar-viagem",
        "Estimar despesas de uma viagem"
      ]
    ]
  },
  "organizar-evento": {
    "title": "Planejador de evento com convidados, tarefas e gastos | TAMÃO",
    "description": "Reúna convidados, tarefas e despesas por data. Acompanhe confirmações, consulte o custo previsto e guarde o planejamento para atualizar depois.",
    "heading": "Como separar convidados de tarefas e despesas?",
    "answer": "Crie um registro por convidado, tarefa ou despesa. Escolha o tipo correspondente e reserve o campo de custo para a linha que de fato representa o gasto. Use as observações para indicar responsáveis e detalhes.",
    "example": "A reserva do salão pode ser uma tarefa e o aluguel de R$ 400,00 uma despesa. Informe o valor só no aluguel para que a soma permaneça em R$ 400,00.",
    "tip": "Atualize as confirmações dos convidados antes de definir a quantidade de comida. Se houver mais de uma pessoa por convite, deixe a quantidade explícita.",
    "links": [
      [
        "calcular-churrasco",
        "Estimar quantidades para o grupo"
      ],
      [
        "criar-pagina-evento",
        "Compartilhar a programação do evento"
      ]
    ]
  },
  "controlar-metas": {
    "title": "Controle de metas com prazo e progresso em porcentagem | TAMÃO",
    "description": "Defina uma meta em unidades, registre o quanto já fez e veja o percentual concluído e o que ainda falta. Organize o próximo passo por prazo.",
    "heading": "Como atualizar o progresso de uma meta acumulada?",
    "answer": "Escolha uma unidade fácil de conferir, como capítulos, sessões ou peças. Informe o total pretendido e a quantidade já concluída. Ao editar a meta, substitua o avanço anterior pelo novo total acumulado.",
    "example": "Para ler 12 capítulos, concluir 3 representa 25%. Depois de outros 2, informe 5 no campo de quantidade alcançada. Restam 7 capítulos.",
    "tip": "O percentual aparece arredondado. Confira a quantidade que falta e registre nas notas qual etapa cabe no próximo dia disponível.",
    "links": [
      [
        "planejar-estudos",
        "Distribuir sessões de estudo na semana"
      ],
      [
        "organizar-tarefas",
        "Separar as tarefas por prioridade"
      ]
    ]
  },
  "criar-formulario": {
    "title": "Criar formulário online com perguntas abertas | TAMÃO",
    "description": "Monte até 10 perguntas, confira a prévia e gere um link. Guarde o projeto e importe os arquivos de resposta devolvidos pelos participantes.",
    "heading": "Como reunir as respostas de um formulário?",
    "answer": "Escreva uma pergunta por linha e confira se cada uma pede apenas uma informação. Gere o link e baixe o projeto. Ao terminar, cada participante precisa baixar o arquivo de resposta e devolvê-lo a você.",
    "example": "Em uma escolha de horário, separe “Em que dia você pode participar?” e “Qual horário prefere?”. Depois importe as respostas no projeto que gerou aquele convite.",
    "tip": "O envio do link não reúne respostas automaticamente. Se mudar as perguntas e gerar outro convite, guarde os dois projetos separados.",
    "links": [
      [
        "criar-pesquisa-satisfacao",
        "Usar notas de 1 a 5 em uma pesquisa"
      ],
      [
        "gerar-qr-code",
        "Transformar o link do convite em QR Code"
      ]
    ]
  },
  "criar-pesquisa-satisfacao": {
    "title": "Pesquisa de satisfação com notas de 1 a 5 | TAMÃO",
    "description": "Crie uma pesquisa com até 10 perguntas. Compartilhe o convite, importe os arquivos recebidos e confira a média e a distribuição das notas por pergunta.",
    "heading": "Por que conferir a distribuição além da nota média?",
    "answer": "Avalie um aspecto por pergunta, como prazo ou qualidade do atendimento. Depois de receber os arquivos, importe-os no projeto correspondente. Compare a média com a quantidade de respostas em cada nota.",
    "example": "Duas avaliações com notas 1 e 5 têm média 3. Duas notas 3 também. No primeiro caso, as experiências foram muito diferentes, algo que a média sozinha esconde.",
    "tip": "O resultado considera apenas os arquivos importados. Anote quantas pessoas responderam antes de comparar dois períodos ou duas equipes.",
    "links": [
      [
        "criar-formulario",
        "Fazer perguntas com resposta livre"
      ],
      [
        "comparar-listas",
        "Comparar duas listas de participantes"
      ]
    ]
  },
  "editar-documento": {
    "title": "Editor de documentos online para HTML e impressão | TAMÃO",
    "description": "Organize título, autoria e parágrafos. Escolha a fonte, cor e alinhamento, confira a prévia e baixe o HTML ou use a impressão para salvar em PDF.",
    "heading": "Como separar o documento em seções?",
    "answer": "Comece um subtítulo com o sinal # seguido de um espaço. Deixe uma linha vazia entre parágrafos. Na prévia, confira se cada título aparece destacado e se os parágrafos permanecem na seção certa.",
    "example": "Em um relatório, use “# Atividades realizadas” antes do resumo do trabalho. Em outro bloco, escreva “# Próximas etapas” e relacione o que ainda depende de confirmação.",
    "tip": "Antes de salvar em PDF pelo navegador, confira a divisão das páginas na impressão. Guarde o texto original se quiser fazer outra edição depois.",
    "links": [
      [
        "revisar-texto",
        "Revisar a redação"
      ],
      [
        "contar-palavras",
        "Medir o tamanho do documento"
      ]
    ]
  },
  "criar-pagina-evento": {
    "title": "Criar página de evento com data, local e programação | TAMÃO",
    "description": "Monte uma página em HTML com data, endereço, horários, atividades e contato. Confira a programação antes de enviar o arquivo aos convidados.",
    "heading": "O que colocar na página para quem vai chegar pela primeira vez?",
    "answer": "Informe a data e identifique a entrada ou o endereço da transmissão. Acrescente as atividades na sequência em que ocorrerão e registre o horário de cada uma. Use o contato para esclarecer mudanças de última hora.",
    "example": "Uma oficina pode abrir as portas às 8h30, começar às 9h e ter uma pausa às 10h15. Separar a recepção do início evita que convidados confundam os horários.",
    "tip": "Baixar o HTML cria um arquivo para compartilhar. Se precisar de uma página pública no TAMÃO, observe o número de blocos do projeto e a etapa de aprovação da conta.",
    "links": [
      [
        "criar-evento-ics",
        "Preparar o compromisso para o calendário"
      ],
      [
        "organizar-evento",
        "Acompanhar a lista de convidados"
      ]
    ]
  },
  "criar-pagina-recomendacoes": {
    "title": "Criar uma página de recomendações com links | TAMÃO",
    "description": "Organize até 12 recomendações com comentários e endereços HTTPS. Compare a grade com a lista e baixe uma página em HTML para compartilhar.",
    "heading": "Como explicar por que um link merece ser aberto?",
    "answer": "Escolha um título que identifique o destino. No comentário, diga para quem a indicação é útil e qual ação a pessoa encontrará quando abrir o endereço. Revise os links no arquivo final.",
    "example": "Em uma seleção de recursos para estudar, use “Calendário do mês” com a explicação “Escolha as datas de revisão e imprima a folha para deixar ao lado da mesa”.",
    "tip": "Montar a página não cria vínculos automáticos com a Rede. Caso queira divulgar uma indicação, confira o endereço fornecido pela sua conta antes de incluí-lo.",
    "links": [
      [
        "indicacoes-comerciais",
        "Conferir indicações da conta"
      ],
      [
        "criar-link-na-bio",
        "Montar uma página de links para o perfil"
      ]
    ]
  },
  "gerar-descricao-comercial": {
    "title": "Gerador de descrição de produtos e serviços | TAMÃO",
    "description": "Escreva a partir de características verificáveis e crie uma descrição completa, um texto de vitrine e uma ficha objetiva. Edite cada versão antes de usar.",
    "heading": "Como transformar uma característica em informação útil para o cliente?",
    "answer": "Comece pelo nome do produto e pela situação em que ele será usado. Separe os dados que podem ser conferidos, como tamanho e material, da explicação sobre o uso. Compare os três formatos gerados.",
    "example": "Para uma bolsa com alça ajustável, a característica pode ser “alça de 80 a 120 cm”. Na explicação de uso, descreva como regular a altura para carregar no ombro.",
    "tip": "Confira se unidades, medidas e condições correspondem à versão que será oferecida. Copie o texto final antes de trocar os dados de entrada.",
    "links": [
      [
        "criar-catalogo",
        "Incluir a descrição em um catálogo"
      ],
      [
        "criar-legenda",
        "Preparar uma legenda para a foto"
      ]
    ]
  },
  "assistente-atendimento": {
    "title": "Criar respostas para clientes por WhatsApp e e-mail | TAMÃO",
    "description": "Organize o pedido do cliente, a informação confirmada e o próximo passo. Compare versões para mensagem, e-mail e registro interno do atendimento.",
    "heading": "Como responder quando uma informação ainda depende de confirmação?",
    "answer": "Resuma o que o cliente pediu e escreva somente o que a equipe já verificou. No próximo passo, indique o que precisa ser conferido ou qual informação falta para continuar. Escolha o formato adequado ao canal.",
    "example": "Para uma entrega sem data definida, uma resposta possível é “Recebemos a solicitação. Para consultar a rota de entrega, pode nos enviar o CEP do destino?”",
    "tip": "A versão de registro serve para consultar o histórico. Antes de enviar uma mensagem, revise o destinatário e retire observações internas.",
    "links": [
      [
        "gerenciar-clientes",
        "Guardar as notas do atendimento"
      ],
      [
        "gerar-orcamento",
        "Preparar o orçamento solicitado"
      ]
    ]
  },
  "traduzir-texto": {
    "title": "Traduzir texto entre português, espanhol e inglês | TAMÃO",
    "description": "Consulte expressões disponíveis no aparelho e tente traduzir trechos de até 1.500 caracteres com o recurso do navegador. Veja qual método foi usado.",
    "heading": "O que funciona quando o navegador não tem um modelo de tradução?",
    "answer": "Escolha dois idiomas diferentes. A lista de expressões disponíveis sem download permite testar o dicionário local. Para outro texto, a ferramenta verifica se o navegador oferece tradução no dispositivo.",
    "example": "Escolha português como origem e espanhol como destino. Selecione “Bom dia” nas expressões e traduza para obter “Buenos días”. Invertendo os dois idiomas, a lista muda para espanhol.",
    "tip": "Se não houver uma tradução local, aparece a opção de abrir o Google Tradutor. Ao seguir esse link, o trecho é enviado ao serviço externo. Revise o conteúdo antes de decidir.",
    "links": [
      [
        "organizar-texto",
        "Preparar o trecho antes de traduzir"
      ],
      [
        "contar-palavras",
        "Conferir a quantidade de caracteres"
      ]
    ]
  },
  "assistente-planejamento": {
    "title": "Criar plano de ação com objetivo, prazo e etapas | TAMÃO",
    "description": "Transforme um objetivo em um rascunho de quatro etapas com prazo, recursos e critério de conclusão. Edite as ações antes de distribuir as tarefas.",
    "heading": "Como saber se o plano ficou específico o bastante?",
    "answer": "Descreva o que vai existir ao final do trabalho e escolha uma evidência que permita conferir a entrega. Informe os recursos disponíveis e o prazo. Ao revisar o rascunho, troque ações genéricas por tarefas que alguém possa executar.",
    "example": "Para lançar um catálogo, a primeira entrega pode ser fotografar cinco peças. O critério de conclusão pode ser abrir o arquivo no celular e conferir foto, preço e descrição de todos os produtos.",
    "tip": "Depois de revisar as etapas, separe os itens que dependem de outra pessoa. Reserve tempo para receber uma resposta antes do prazo final.",
    "links": [
      [
        "organizar-tarefas",
        "Montar uma lista por prioridade"
      ],
      [
        "controlar-metas",
        "Acompanhar o progresso da entrega"
      ]
    ]
  },
  "assistente-produtividade": {
    "title": "Organizar anotações em tarefas e prioridades | TAMÃO",
    "description": "Separe ações imediatas, tarefas com prazo indicado e outros próximos passos. Confira a classificação e edite a lista gerada a partir das suas notas.",
    "heading": "Como escrever uma anotação para facilitar a triagem?",
    "answer": "Use uma ação curta por linha. Termos como “hoje” e “urgente” sinalizam prioridade imediata. Referências como “amanhã” ou um dia da semana ajudam a separar os itens com prazo.",
    "example": "Escreva em linhas diferentes “Confirmar a entrega hoje”, “Preparar a lista até sexta” e “Revisar as fotos”. A classificação separa a urgência, o prazo e a ação restante.",
    "tip": "A triagem reconhece expressões como “sem prazo” e “não é urgente”. Confira os grupos antes de usar a lista. Uma data no texto pode ser apenas uma referência.",
    "links": [
      [
        "assistente-planejamento",
        "Preparar um plano por etapas"
      ],
      [
        "organizar-agenda",
        "Reservar horários para as tarefas"
      ]
    ]
  },
  "explorar-produtos-digitais": {
    "title": "Modelos, planilhas e atividades para baixar | TAMÃO",
    "description": "Pesquise modelos de documentos, planilhas com fórmulas e exercícios com gabarito. Confira a prévia e escolha o arquivo HTML ou XLSX para a sua tarefa.",
    "heading": "Qual arquivo escolher para começar um projeto?",
    "answer": "Use um documento se precisar escrever e imprimir decisões, uma planilha se os valores mudarem a cada item ou uma atividade se o objetivo for praticar com o gabarito. Pesquise também pelo assunto.",
    "example": "Para organizar uma feira, procure “briefing” e registre o público e as entregas. Depois, pesquise “orçamento” e calcule o custo dos materiais na planilha.",
    "tip": "Abra a prévia antes de baixar. Guarde uma cópia original e dê à versão preenchida um nome com o projeto e a data.",
    "links": [
      [
        "baixar-modelos-documentos",
        "Escolher um documento editável"
      ],
      [
        "baixar-planilhas",
        "Conferir as colunas das planilhas"
      ]
    ]
  },
  "baixar-modelos-documentos": {
    "title": "Modelos de ata, briefing e relatório de visita | TAMÃO",
    "description": "Baixe modelos em HTML para preencher um briefing, registrar decisões em ata ou elaborar um relatório de visita. Confira os campos antes de editar e imprimir.",
    "heading": "Como transformar uma reunião em uma ata que ajude a equipe?",
    "answer": "Abra a prévia da ata de reunião, baixe o modelo e preencha a identificação. Em cada decisão, registre a ação combinada, quem ficou responsável e a data para conferir o resultado.",
    "example": "Em vez de escrever apenas “orçamento”, registre “Marina vai comparar três cotações de impressão e apresentar os preços na reunião de sexta-feira”.",
    "tip": "Para guardar uma versão que possa editar depois, abra o HTML em um editor compatível e salve uma cópia. Confira se todos os campos de preenchimento foram substituídos.",
    "links": [
      [
        "editar-documento",
        "Redigir outro documento"
      ],
      [
        "organizar-tarefas",
        "Acompanhar as decisões da reunião"
      ]
    ]
  },
  "baixar-planilhas": {
    "title": "Planilhas de caixa, estoque e orçamento em XLSX | TAMÃO",
    "description": "Baixe planilhas XLSX de fluxo de caixa, saldo de estoque e orçamento de itens. Cada modelo tem 100 linhas com fórmulas e uma prévia de preenchimento.",
    "heading": "Como usar o desconto da planilha de orçamento?",
    "answer": "Preencha o item, a quantidade e o preço por unidade. Informe na quarta coluna o desconto em reais para a linha inteira. A quinta coluna multiplica a quantidade pelo preço e subtrai o desconto uma vez.",
    "example": "Para quatro peças de R$ 25 com R$ 10 de desconto no conjunto, digite 4, 25 e 10 nas colunas numéricas. O total calculado será R$ 90.",
    "tip": "Se o desconto for por peça, some os descontos das unidades primeiro. Preserve a coluna de fórmulas ao colar os dados em um aplicativo de planilhas.",
    "links": [
      [
        "ratear-desconto",
        "Distribuir um desconto entre produtos"
      ],
      [
        "controlar-estoque",
        "Registrar entradas e saídas de estoque"
      ]
    ]
  },
  "materiais-educativos": {
    "title": "Atividades com gabarito para baixar e imprimir | TAMÃO",
    "description": "Pratique porcentagens, conversão de medidas e planejamento com atividades em HTML. Resolva as questões e abra o gabarito para comparar o raciocínio.",
    "heading": "Como usar uma atividade sem ver a resposta antes da hora?",
    "answer": "Escolha o tema e baixe o arquivo HTML. Abra no navegador, resolva cada questão no papel e só então expanda o gabarito. Compare as unidades e as etapas da conta.",
    "example": "Na atividade de medidas, três garrafas de 750 mL contêm 2.250 mL. Como 1.000 mL formam um litro, o mesmo volume pode ser escrito como 2,25 L.",
    "tip": "Para distribuir as questões, confira a prévia de impressão com o gabarito fechado. Para corrigir, abra a resposta e peça que cada pessoa explique como chegou ao resultado.",
    "links": [
      [
        "converter-unidades",
        "Conferir a conversão das medidas"
      ],
      [
        "calcular-porcentagem",
        "Praticar contas com porcentagens"
      ]
    ]
  },
  "servicos-remotos": {
    "title": "Criar perfil de serviços remotos para compartilhar | TAMÃO",
    "description": "Apresente seu serviço, as entregas incluídas, os horários e o link de contato. Veja a prévia e baixe seu perfil em HTML para enviar a possíveis clientes.",
    "heading": "O que incluir em um perfil de atendimento a distância?",
    "answer": "Diga o que o cliente recebe, o que ele precisa enviar e como combinar o horário. Acrescente um link de contato que possa ser divulgado e confira a prévia do perfil.",
    "example": "Para revisão de apresentações, descreva “revisão de até 12 slides, entrega de arquivo comentado e uma rodada de ajustes”. Inclua os horários em que você responde.",
    "tip": "O perfil é um arquivo para compartilhar. Baixá-lo não cria uma publicação automática na busca de profissionais. Teste o contato no arquivo antes de enviar.",
    "links": [
      [
        "criar-portfolio",
        "Apresentar exemplos de trabalho"
      ],
      [
        "gerar-link-whatsapp",
        "Preparar um link de contato"
      ]
    ]
  },
  "trabalhos-pontuais": {
    "title": "Criar convite para trabalho pontual com prazo e valor | TAMÃO",
    "description": "Descreva a entrega, os critérios, a remuneração oferecida e a data limite. Compartilhe o link para receber propostas diretamente no e-mail informado.",
    "heading": "Como pedir propostas comparáveis para um trabalho pontual?",
    "answer": "Informe a entrega em uma unidade que os interessados consigam estimar. Separe a data final para receber propostas do prazo para executar o trabalho. Inclua este último na descrição.",
    "example": "Para fotografar 12 produtos, especifique uma imagem por item, o formato de entrega e o fundo desejado. Peça que a proposta indique quando as 12 fotos ficarão prontas.",
    "tip": "O endereço de e-mail fica visível a quem receber o link. Use um contato de trabalho e compartilhe o convite com os interessados. O acordo é feito diretamente entre vocês.",
    "links": [
      [
        "criar-proposta-comercial",
        "Descrever uma proposta de execução"
      ],
      [
        "calcular-valor-hora",
        "Estimar o valor do tempo de trabalho"
      ]
    ]
  },
  "contribuicoes-remuneradas": {
    "title": "Criar chamada para contribuições remuneradas | TAMÃO",
    "description": "Prepare uma chamada com material solicitado, critérios de avaliação, valor oferecido e prazo. Quem receber o link pode revisar a proposta antes de enviá-la.",
    "heading": "Como deixar claro o que será avaliado em uma contribuição?",
    "answer": "Descreva a quantidade, o formato e as condições de uso do material. Explique a que entrega corresponde o valor informado e quais informações a pessoa deve incluir na proposta.",
    "example": "Para um guia de bairro, peça três fotos autorais com local e legenda. Indique a orientação das imagens, como a autoria será creditada e se o valor cobre o conjunto.",
    "tip": "Quem abre o convite pode preparar uma proposta, revisá-la por e-mail ou baixar o texto em TXT. A pessoa precisa enviá-la ao contato indicado. A chamada por si só não confirma seleção ou pagamento.",
    "links": [
      [
        "trabalhos-pontuais",
        "Preparar um convite para uma tarefa"
      ],
      [
        "criar-formulario",
        "Organizar perguntas para os participantes"
      ]
    ]
  },
  "indicacoes-comerciais": {
    "title": "Como consultar indicações na Rede TAMÃO | TAMÃO",
    "description": "Veja onde consultar os vínculos da sua conta, como participar da Rede TAMÃO e quais regras conferir antes de compartilhar um convite comercial.",
    "heading": "Onde verificar se uma indicação está vinculada à sua conta?",
    "answer": "Abra Minha Rede e entre na conta usada para indicar. Consulte os vínculos registrados. Para entender os critérios antes de compartilhar, use a apresentação da Rede e o regulamento disponíveis nesta página.",
    "example": "Se você enviou um convite por mensagem, confira o registro na área da conta. Uma confirmação de leitura da mensagem mostra apenas que o destinatário abriu a conversa.",
    "tip": "Preserve o endereço completo do convite ao copiar e compartilhar. A existência de um vínculo e a liberação de um benefício são informações distintas.",
    "links": [
      [
        "prosperidade-coletiva",
        "Localizar o extrato de benefícios"
      ],
      [
        "gerar-qr-code",
        "Converter o link completo em QR Code"
      ]
    ]
  },
  "prosperidade-coletiva": {
    "title": "Fundo coletivo TAMÃO e extrato de benefícios | TAMÃO",
    "description": "Encontre a explicação do fundo coletivo, consulte os critérios da Rede e veja onde conferir a origem dos benefícios vinculados à sua conta no TAMÃO.",
    "heading": "Como distinguir uma regra do fundo de um lançamento individual?",
    "answer": "Use a página Ganhe para entender a origem do fundo e consulte o regulamento para verificar os critérios aplicáveis. Para conferir registros pessoais, entre em Minha Rede e abra o extrato por origem.",
    "example": "Se você está conferindo uma indicação, localize primeiro o vínculo. Depois consulte a origem de cada lançamento para saber a qual atividade ele corresponde.",
    "tip": "Um exemplo da apresentação pública explica o funcionamento do programa. Para saber o que foi registrado em seu nome, confira os dados da sua própria conta.",
    "links": [
      [
        "indicacoes-comerciais",
        "Conferir os vínculos da Rede"
      ],
      [
        "controlar-receitas",
        "Organizar valores já recebidos"
      ]
    ]
  },
  "calcular-valor-hora": {
    "title": "Calculadora de valor da hora de trabalho | TAMÃO",
    "description": "Some a remuneração desejada e os custos do mês, informe horas e minutos disponíveis para atender clientes e estime quanto cobrar por hora de trabalho.",
    "heading": "Quantas horas do mês entram no cálculo do valor por hora?",
    "answer": "Considere o tempo que você consegue cobrar dos clientes. Desconte períodos reservados para administração e outras atividades sem cobrança. A calculadora divide a meta mensal somada aos custos por esse tempo.",
    "example": "Com meta de R$ 3.000 e custos de R$ 300, são necessários R$ 33 por hora se houver 100 horas de atendimento. Com 80 horas, a mesma meta pede R$ 41,25 por hora.",
    "tip": "Use o campo de minutos para frações de hora. O resultado é arredondado para cima no centavo. Ao montar uma proposta, confira se algum custo já entrou no cálculo.",
    "links": [
      [
        "somar-horas",
        "Somar períodos de atendimento"
      ],
      [
        "criar-proposta-comercial",
        "Descrever o trabalho e o valor"
      ]
    ]
  },
  "calcular-ponto-equilibrio": {
    "title": "Calculadora de ponto de equilíbrio em unidades | TAMÃO",
    "description": "Descubra quantas vendas cobrem os custos fixos. Compare a contribuição por unidade, o faturamento estimado e o resultado após pagar os custos informados.",
    "heading": "Por que o ponto de equilíbrio sobe para a próxima unidade inteira?",
    "answer": "O que sobra do preço após descontar o custo variável de uma unidade ajuda a pagar os custos fixos. Divida os custos fixos do período por essa contribuição. Se vender apenas unidades inteiras, arredonde para cima.",
    "example": "Com R$ 510 de custos fixos, preço de R$ 35 e custo variável de R$ 15, cada venda contribui com R$ 20. Com 25 vendas faltam R$ 10. Com 26 sobram R$ 10.",
    "tip": "Use o mesmo período para custos fixos e meta de vendas. Quando o custo por unidade iguala ou supera o preço, aumentar o volume não cobre os custos fixos.",
    "links": [
      [
        "calcular-preco-venda",
        "Rever o preço por unidade"
      ],
      [
        "calcular-margem-lucro",
        "Comparar custo, preço e margem"
      ]
    ]
  },
  "extrair-paleta": {
    "title": "Extrair paleta de cores de imagem em HEX e CSS | TAMÃO",
    "description": "Envie uma imagem JPG, PNG ou WebP de até 16 MB. Escolha o limite de cores, copie os códigos HEX ou baixe as variáveis CSS da paleta para o seu projeto.",
    "heading": "Como evitar que o fundo domine a paleta da foto?",
    "answer": "Recorte a região que contém as cores de interesse antes de extrair a paleta. Comece com três tons e aumente o limite para cinco, oito ou doze se precisar distinguir mais variações.",
    "example": "Em uma foto de uma caneca azul sobre uma mesa bege, a mesa pode ocupar a maior parte da amostra. Recorte a caneca e compare os códigos com os da foto inteira.",
    "tip": "A extração agrupa tons próximos. Os percentuais descrevem a amostra visível e o limite escolhido é um máximo. Verifique o contraste antes de combinar as cores em textos.",
    "links": [
      [
        "cortar-imagem",
        "Isolar a região que contém as cores"
      ],
      [
        "verificar-contraste",
        "Testar uma cor sobre outra"
      ]
    ]
  },
  "verificar-contraste": {
    "title": "Verificador de contraste de cores para texto e fundo | TAMÃO",
    "description": "Compare as cores do texto e do fundo. Veja a relação de contraste, confira os resultados AA e AAA para dois tamanhos de texto e teste uma frase na prévia.",
    "heading": "Como escolher uma combinação para o texto de um botão?",
    "answer": "Selecione as duas cores e use o próprio rótulo do botão na amostra. Confira a linha de texto comum para um rótulo pequeno. Se o contraste for insuficiente, escureça a cor mais escura ou clareie a mais clara.",
    "example": "Texto preto sobre branco dá contraste de 21 para 1. Inverta as duas cores e veja que a relação permanece a mesma, embora a aparência do botão mude.",
    "tip": "O teste compara duas cores uniformes. Para texto sobre uma foto, verifique também a área de menor contraste atrás das letras ou adote uma faixa de fundo sólido.",
    "links": [
      [
        "extrair-paleta",
        "Encontrar cores em uma imagem"
      ],
      [
        "editar-fotografia",
        "Ajustar a fotografia de fundo"
      ]
    ]
  },
  "calcular-consumo-energia-eletrica": {
    "title": "Calculadora de energia elétrica em kWh e reais | TAMÃO",
    "description": "Converta kWh por dia ou por mês em reais pela tarifa da sua conta. Calcule também o consumo de um aparelho pela potência em watts, horas de uso e dias.",
    "heading": "Como somar o consumo de dois aparelhos no mesmo período?",
    "answer": "Some os kWh dos aparelhos para o mesmo intervalo e use uma tarifa comum. Se somou o consumo diário, escolha Por dia e indique quantos dias de uso houve. Se somou os kWh do mês inteiro, use Total do período.",
    "example": "Uma lâmpada de 10 W ligada por 5 horas diárias durante 30 dias consome 1,5 kWh. Um ventilador de 60 W por 4 horas diárias consome 7,2 kWh no mesmo mês. Juntos, a R$ 0,90 por kWh, custam R$ 7,83.",
    "tip": "A potência pode variar durante o uso. O resultado estima o consumo informado e pode diferir da fatura, que pode incluir outros itens.",
    "links": [
      [
        "somar-horas",
        "Somar os períodos de uso"
      ],
      [
        "planejar-orcamento-familiar",
        "Incluir a despesa no orçamento mensal"
      ]
    ]
  },
  "calcular-preco-venda": {
    "title": "Calcular preço de venda com margem, taxas e desconto | TAMÃO",
    "description": "Calcule o preço de venda a partir do custo e da margem desejada. Confira como taxas e descontos afetam o preço necessário para manter a margem.",
    "heading": "Qual a diferença entre acrescentar 20% ao custo e ter 20% de margem?",
    "answer": "A margem usa o preço final como base. Para calculá-lo sem outras taxas, divida o custo pela parte da venda que resta depois de reservar a margem desejada.",
    "example": "Com custo de R$ 40, somar 20% leva a R$ 48. Os R$ 8 que sobram equivalem a cerca de 16,67% da venda. Para obter 20% de margem, divida R$ 40 por 0,80 e chegue a R$ 50.",
    "tip": "Se houver uma taxa por venda ou um desconto planejado, preencha essas condições no cálculo avançado. Evite incluir a mesma taxa novamente no custo.",
    "links": [
      [
        "calcular-margem-lucro",
        "Conferir a margem de um preço atual"
      ],
      [
        "calcular-ponto-equilibrio",
        "Estimar quantas vendas cobrem os custos"
      ]
    ]
  },
  "contar-palavras": {
    "title": "Contador de palavras, caracteres e linhas online | TAMÃO",
    "description": "Confira quantas palavras, linhas e caracteres há no texto, incluindo espaços e quebras de linha. Copie a contagem para revisar o tamanho de uma mensagem.",
    "heading": "Por que mudar a quebra de linha altera o contador?",
    "answer": "Os espaços e as quebras também entram nos caracteres. Uma linha que só se dobra para caber na tela continua sendo uma linha do texto. Pressionar Enter cria uma quebra real.",
    "example": "Digite “Bom dia” sem as aspas e sem uma quebra no fim. O resultado é de 2 palavras, 7 caracteres e 1 linha. Se substituir o espaço por Enter, serão 2 linhas e os mesmos 7 caracteres.",
    "tip": "Uma plataforma de publicação pode contar emojis ou links de outra maneira. Para um limite exato, confira também a prévia no destino.",
    "links": [
      [
        "organizar-texto",
        "Retirar espaços e linhas vazias"
      ],
      [
        "resumir-documento",
        "Preparar uma versão mais curta"
      ]
    ]
  },
  "converter-imagem": {
    "title": "Converter imagem entre JPG, PNG e WebP online | TAMÃO",
    "description": "Converta uma imagem JPG, PNG ou WebP no navegador. Escolha o formato, confira o fundo e baixe o resultado com a extensão de que precisa.",
    "heading": "Qual formato escolher para preservar o fundo transparente?",
    "answer": "Para manter a transparência de uma imagem, escolha PNG ou WebP e confira se o destino aceita esse formato. Na conversão para JPEG, a ferramenta preenche as áreas transparentes de branco.",
    "example": "Um logotipo com fundo transparente pode ser usado sobre um cartão verde. Se for salvo em JPEG, a área ao redor do desenho ficará branca. Teste a versão PNG sobre o cartão.",
    "tip": "Converter um JPEG para PNG mantém o fundo já existente. Se precisar eliminar um fundo, faça essa edição antes de escolher o novo formato.",
    "links": [
      [
        "remover-fundo",
        "Separar o desenho do fundo"
      ],
      [
        "comprimir-imagem",
        "Reduzir o tamanho do arquivo"
      ]
    ]
  },
  "cortar-imagem": {
    "title": "Cortar imagem online por posição e tamanho em pixels | TAMÃO",
    "description": "Defina o início do recorte nos eixos X e Y, ajuste largura e altura em pixels e confira a área destacada antes de baixar a imagem cortada.",
    "heading": "Como recortar um quadrado no centro de uma foto horizontal?",
    "answer": "Use a altura da foto como lado do quadrado. Subtraia esse lado da largura original e divida a diferença por dois. Esse é o início à esquerda, no campo X. Deixe o início no topo, Y, em zero.",
    "example": "Na imagem de 640 × 400 px, use largura e altura de 400 px, X igual a 120 e Y igual a 0. Assim você retira 120 px de cada lateral.",
    "tip": "Se a diferença for ímpar, use o inteiro menor em X. Para mudar as dimensões sem descartar parte da imagem, use o redimensionador.",
    "links": [
      [
        "redimensionar-imagem",
        "Ajustar as dimensões da imagem"
      ],
      [
        "extrair-paleta",
        "Extrair as cores do recorte"
      ]
    ]
  },
  "criar-proposta-comercial": {
    "title": "Criar proposta comercial para imprimir ou salvar em PDF | TAMÃO",
    "description": "Prepare uma proposta com cliente, escopo do serviço, preço, prazo e condições de pagamento. Revise o documento antes de imprimir ou salvar em PDF.",
    "heading": "Como deixar o prazo e o escopo da proposta claros para o cliente?",
    "answer": "Descreva o que será entregue, quantas unidades ou revisões estão incluídas e a partir de que momento o prazo começa. Separe as condições de pagamento da descrição do serviço.",
    "example": "Para um catálogo, indique “diagramação de oito páginas, uma revisão e arquivo final em PDF”. No prazo, escreva “cinco dias úteis após o recebimento de todas as fotos”.",
    "tip": "Leia a prévia como se fosse o cliente. Confira se o valor se refere a todo o serviço, se há entregas parciais e se os dados do exemplo foram substituídos.",
    "links": [
      [
        "gerar-orcamento",
        "Detalhar os valores por item"
      ],
      [
        "calcular-prazo",
        "Conferir a data de entrega"
      ]
    ]
  },
  "gerar-recibo": {
    "title": "Gerar recibo de pagamento para imprimir ou salvar em PDF | TAMÃO",
    "description": "Informe quem pagou, quem recebeu, valor, data e motivo do pagamento. Confira a prévia do recibo e use a impressão do navegador para gerar o PDF.",
    "heading": "Como preencher um recibo de pagamento parcial?",
    "answer": "Informe apenas a quantia já recebida. No campo de referência, identifique a parcela e o serviço a que corresponde. Use a data em que o recebimento ocorreu.",
    "example": "Em um trabalho de R$ 450 com entrada recebida de R$ 150, preencha R$ 150 e descreva “entrada referente à edição do catálogo”. Registre o restante depois de recebê-lo.",
    "tip": "Confirme o recebimento por conta própria antes de gerar o documento. A ferramenta organiza os dados digitados e não verifica transações.",
    "links": [
      [
        "controlar-receitas",
        "Registrar os recebimentos do mês"
      ],
      [
        "unir-pdfs",
        "Reunir recibos salvos em PDF"
      ]
    ]
  },
  "gerar-senha": {
    "title": "Gerador de senhas com tamanho e caracteres ajustáveis | TAMÃO",
    "description": "Escolha de 12 a 64 caracteres e combine maiúsculas, minúsculas, números e símbolos. Gere uma senha no navegador conforme as opções do formulário.",
    "heading": "Como adaptar a geração às restrições de um cadastro?",
    "answer": "Confira o comprimento aceito e os grupos permitidos no cadastro de destino. Selecione o tamanho e os grupos correspondentes no gerador. Confira o resultado antes de copiá-lo.",
    "example": "Se o formulário aceita 20 caracteres, permite letras e números e não aceita símbolos, selecione 20 e deixe marcadas as opções de letras maiúsculas, minúsculas e números.",
    "tip": "Cada novo resultado substitui o anterior. Se o cadastro limitar quais símbolos podem ser usados, confira os caracteres individualmente. Não envie a senha em mensagens.",
    "links": [
      [
        "organizar-tarefas",
        "Listar etapas de cadastro sem registrar senhas"
      ],
      [
        "criar-contato-vcf",
        "Guardar o contato público do suporte"
      ]
    ]
  },
  "organizar-lista-de-compras": {
    "title": "Lista de compras para marcar, copiar e salvar | TAMÃO",
    "description": "Monte a lista com produtos e quantidades, edite os itens durante a compra, marque o que já pegou e salve um arquivo para abrir a lista novamente.",
    "heading": "Como levar as quantidades junto com cada item da lista?",
    "answer": "Escreva o nome e a quantidade no mesmo campo. Se já tiver uma lista pronta, adicione os itens do texto com um produto por linha. Marque cada item à medida que colocá-lo no carrinho.",
    "example": "Use linhas separadas para “Arroz — 2 pacotes de 1 kg” e “Leite — 3 caixas de 1 L”. Se decidir levar só dois litros, edite a linha do leite antes de marcá-la.",
    "tip": "Copie a lista para compartilhar uma versão em texto. Para recuperar as marcações na própria ferramenta, salve o arquivo JSON e abra-o quando voltar.",
    "links": [
      [
        "comparar-embalagens",
        "Comparar preços por unidade de medida"
      ],
      [
        "ajustar-receita",
        "Calcular quantidades para mais porções"
      ]
    ]
  },
  "organizar-tarefas": {
    "title": "Lista de tarefas com prioridades e itens concluídos | TAMÃO",
    "description": "Adicione tarefas com prioridade alta, normal ou baixa. Edite os itens, marque as entregas concluídas e salve a lista para retomar o trabalho depois.",
    "heading": "Como adicionar várias tarefas com prioridades diferentes?",
    "answer": "Na entrada por texto, escreva uma tarefa por linha. Comece com Alta, Normal ou Baixa, use uma barra vertical e descreva a ação. Sem prioridade indicada, a tarefa entra como normal.",
    "example": "Digite “Alta | Confirmar horário com o cliente” em uma linha e “Baixa | Separar referências” na seguinte. Depois de confirmar o horário, marque só o primeiro item.",
    "tip": "Use uma ação por tarefa para que a marcação tenha um significado claro. Salve o arquivo antes de sair e abra a versão mais recente ao continuar.",
    "links": [
      [
        "assistente-produtividade",
        "Separar as ações das suas anotações"
      ],
      [
        "organizar-agenda",
        "Reservar horários para as prioridades"
      ]
    ]
  },
  "organizar-texto": {
    "title": "Limpar espaços, ordenar texto e remover linhas repetidas | TAMÃO",
    "description": "Retire espaços extras e linhas vazias, elimine repetições ou organize uma lista de A a Z. Confira o resultado e copie o texto já organizado.",
    "heading": "Como limpar uma lista sem perder a ordem da primeira ocorrência?",
    "answer": "Escolha a remoção de linhas repetidas. A ferramenta retira os espaços extras, ignora as linhas vazias e mantém a primeira ocorrência de cada linha igual. A ordenação alfabética é uma escolha separada.",
    "example": "Se as linhas forem “Pera”, “Maçã”, “Pera” e “pera”, o resultado terá “Pera”, “Maçã” e “pera”, nessa ordem. A letra inicial diferente distingue a última entrada.",
    "tip": "Para aplicar duas operações, copie o primeiro resultado para a entrada e escolha a próxima opção. Guarde uma cópia do original se quiser comparar as versões.",
    "links": [
      [
        "remover-duplicados",
        "Ajustar os critérios de comparação"
      ],
      [
        "comparar-listas",
        "Conferir itens em comum em duas listas"
      ]
    ]
  },
  "planejar-estudos": {
    "title": "Planejador de estudos semanal com tempo por sessão | TAMÃO",
    "description": "Organize os estudos por dia, assunto e duração em minutos. Marque as sessões concluídas, acompanhe o tempo estudado e salve seu planejamento semanal.",
    "heading": "Como distribuir duas horas de estudo ao longo da semana?",
    "answer": "Divida as duas horas em 120 minutos e crie uma sessão para cada bloco. Na entrada de várias linhas, separe o dia, os minutos e o assunto por barras verticais.",
    "example": "Use “Segunda | 45 | Matemática”, “Quarta | 45 | Leitura” e “Sábado | 30 | Revisão” em linhas separadas. Ao concluir os dois primeiros blocos, você terá estudado 90 dos 120 minutos.",
    "tip": "Se um bloco for longo demais, divida-o em sessões menores. Salve o plano em arquivo para reabri-lo com as marcações na próxima sessão.",
    "links": [
      [
        "somar-horas",
        "Somar a duração de blocos de estudo"
      ],
      [
        "materiais-educativos",
        "Escolher uma atividade com gabarito"
      ]
    ]
  }
};
