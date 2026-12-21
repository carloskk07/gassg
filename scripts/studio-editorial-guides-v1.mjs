// Editorial content follows actual editor inputs, output formats and limits.
// Each guide augments an existing URL and remains readable without JavaScript.
import {moreGuides} from './studio-guides-complementares-v1.mjs';
export const guides={
  ...moreGuides,
  "criar-cartao-digital": {
    "title": "Criar cartão de visita digital grátis para WhatsApp | TAMÃO",
    "description": "Crie um cartão de visita digital com QR Code para WhatsApp, site ou e-mail. Escolha um estilo e baixe o PNG ou o PDF clicável sem cadastro.",
    "heading": "Como enviar um cartão de visita clicável pelo WhatsApp?",
    "links": [
      [
        "criar-pagina",
        "Criar página HTML com links"
      ],
      [
        "criar-contato-vcf",
        "Gerar um contato para celular em VCF"
      ]
    ],
    "answer": "Preencha seu nome, escolha WhatsApp, e-mail ou site e confira o destino que aparece abaixo da prévia. Baixe o PDF e envie como documento. A pessoa poderá tocar no contato ou no QR Code em um leitor compatível.",
    "example": "Se você divulga um portfólio, selecione Site e cole o endereço completo com https://. Abra o PDF no celular e toque no endereço para conferir se ele leva à página dos seus trabalhos.",
    "tip": "Para exibir o cartão na tela ou compartilhar como imagem, escolha o PNG de 1.200 × 675 pixels. A imagem preserva o QR Code, mas o texto não é clicável. A opção somente texto dispensa o código."
  },
  "criar-pagina": {
    "title": "Criar site de uma página HTML grátis com modelos | TAMÃO",
    "description": "Crie seu site de uma página com quatro modelos, textos e links. Baixe o HTML e o projeto editável. A publicação no TAMÃO passa por aprovação.",
    "heading": "Crie uma página HTML sem começar do código",
    "links": [
      [
        "criar-link-na-bio",
        "Organizar links para sua bio"
      ],
      [
        "criar-portfolio",
        "Criar portfólio com fotos de projetos"
      ]
    ],
    "answer": "Uma página de apresentação pode ter um título, uma frase que explique o que você faz e links de contato. O editor combina até oito blocos de texto ou links HTTPS e mostra o resultado conforme você escreve.",
    "example": "Para divulgar aulas, comece com o nome do curso. Use um bloco para a programação, outro para o material necessário e um link para pedir informações. Confira como o botão aparece na prévia.",
    "tip": "Baixe o HTML para abrir no navegador e guarde o JSON para editar. Para solicitar um endereço no TAMÃO, importe o projeto em Minhas criações e salve. O endereço público depende de aprovação."
  },
  "redimensionar-imagem": {
    "title": "Redimensionar imagem online grátis por largura e altura | TAMÃO",
    "description": "Ajuste largura e altura de fotos PNG, JPEG e WebP e preserve a proporção. Calcule também quantos pixels usar para imprimir uma foto em centímetros.",
    "heading": "Como alterar o tamanho de uma imagem em pixels",
    "links": [
      [
        "comprimir-imagem",
        "Comprimir imagem para reduzir o peso"
      ],
      [
        "editar-imagens-em-lote",
        "Redimensionar várias fotos em lote"
      ]
    ],
    "answer": "Abra uma foto PNG, JPEG ou WebP. Para manter a forma original, preserve a proporção ao ajustar a largura ou a altura. Confira a prévia e baixe a imagem com as dimensões escolhidas.",
    "example": "Uma foto de 1.600 × 900 pixels passa para 800 × 450 quando a largura cai pela metade e a proporção é mantida. Para uma imagem quadrada, recorte primeiro e defina o tamanho depois.",
    "tip": "Se o limite do site estiver em KB ou MB, verifique também o peso do arquivo. Quando houver várias fotos para ajustar, o editor em lote aceita até nove imagens."
  },
 'criar-portfolio':{
  title:'Criar portfólio online grátis com fotos e projetos | TAMÃO',
  description:'Apresente até 12 trabalhos com fotos, links e contato. Baixe seu portfólio em HTML e salve uma cópia editável para atualizar os projetos em outro aparelho.',
  heading:'O que colocar no primeiro projeto do portfólio?',
  answer:'Comece pelo trabalho mais parecido com o serviço que você quer oferecer. Identifique o pedido, diga qual parte você executou e mostre o resultado com uma imagem autorizada.',
  example:'Um exemplo de título é “Identidade visual da padaria do bairro”. Na descrição, conte que criou o letreiro e adaptou as cores para a embalagem. Mostre as duas aplicações.',
  tip:'Compartilhe o HTML e guarde o projeto com fotos para editar depois. Para solicitar um endereço no TAMÃO, importe a versão de textos e links em Minhas criações e aguarde a aprovação.',
  links:[['criar-pagina-comercial','Apresentar os serviços que você oferece'],['gerar-marca-dagua','Identificar as fotos do portfólio']]
 },
 'criar-cardapio':{
  title:'Criar cardápio digital grátis com fotos e preços | TAMÃO',
  description:'Crie um cardápio com até 12 pratos, fotos e preços em reais. Baixe a página em HTML e reabra o projeto para mudar preços ou trocar as fotos.',
  heading:'Como organizar o cardápio para o cliente comparar pratos',
  answer:'Use o mesmo nome de seção nos itens que devem aparecer juntos. Dê um nome curto ao prato e informe a porção antes dos acompanhamentos.',
  example:'Na seção “Almoço”, cadastre “Prato da casa”, indique “Serve uma pessoa, com arroz, feijão e legumes” e preencha o preço. Repita “Almoço” no próximo prato para reuni-los.',
  tip:'Para trocar um preço amanhã, use “Baixar projeto” hoje. Reabra o arquivo em “Abrir projeto”, edite e gere o HTML atualizado. Se usar um QR Code, atualize a página no endereço para o qual ele aponta.',
  links:[['comprimir-imagem','Diminuir o tamanho das fotos dos pratos'],['ajustar-receita','Ajustar uma receita ao número de porções']]
 },
 'criar-colagem':{
  title:'Colagem de fotos online grátis com até 9 imagens | TAMÃO',
  description:'Junte de 2 a 9 fotos JPG, PNG ou WebP em uma colagem. Escolha as colunas, ajuste a cor e o espaço entre fotos e baixe em PNG.',
  heading:'Como montar uma colagem sem deixar espaços vazios',
  answer:'Escolha um número de colunas que divida a quantidade de fotos. O editor usa a ordem da seleção, com uma a quatro colunas e até 40 MB de arquivos no total.',
  example:'Para mostrar seis fotos de uma viagem, escolha três colunas para obter duas linhas. Com duas colunas, as mesmas fotos ocupam três linhas e formam uma composição mais alta.',
  tip:'Comece com pouco espaço entre as fotos e aumente até que as bordas fiquem distintas. Confira na prévia se rostos e textos importantes aparecem inteiros.',
  links:[['cortar-imagem','Ajustar o enquadramento de uma foto'],['editar-imagens-em-lote','Padronizar várias fotos de uma vez']]
 },
 'editar-imagens-em-lote':{
  title:'Redimensionar imagens em lote e baixar em ZIP | TAMÃO',
  description:'Ajuste até 9 fotos de uma vez, defina o limite em pixels e escolha PNG ou JPG. Baixe os arquivos separados em um único ZIP.',
  heading:'Como usar o mesmo limite em fotos verticais e horizontais',
  answer:'Defina em pixels a maior dimensão que cada imagem pode ter. A largura limita uma foto horizontal e a altura limita uma vertical. Você pode selecionar até 40 MB por lote.',
  example:'Um catálogo aceita imagens com até 1.200 pixels no lado maior. Escolha 1200 no controle e selecione as fotos. Confira a prévia antes de exportar o lote.',
  tip:'Escolha PNG para preservar transparências. Na saída JPG, o editor aplica fundo branco. Se o site exigir dimensões exatas, confira também o formato de cada foto.',
  links:[['criar-catalogo','Montar o catálogo com as fotos'],['remover-fundo','Preparar uma imagem com transparência']]
 },
 'gerar-codigo-de-barras':{
  title:'Código de barras para produtos grátis | EAN-13 em PNG | TAMÃO',
  description:'Gere ou verifique um código de barras EAN-13 com 12 ou 13 dígitos. Baixe o PNG, imprima e salve uma lista para buscar cada produto pelo nome ou código.',
  heading:'Como calcular e conferir o último dígito do EAN-13',
  answer:'Lendo os 12 primeiros dígitos da esquerda para a direita, some os das posições ímpares e acrescente três vezes a soma dos pares. O verificador completa o próximo múltiplo de dez. Se a soma já for múltipla de dez, use zero.',
  example:'Em 400638133393, os dígitos das posições ímpares somam 20 e os das posições pares somam 23. A conta fica 20 + 3 × 23 = 89. Falta 1 para 90, então o código completo é 4006381333931.',
  tip:'Use o número atribuído ao produto e preserve os zeros à esquerda. A conferência matemática não registra um GTIN. Para reutilizar o código, informe o nome, gere as barras e escolha “Guardar produto na lista”.',
  links:[['criar-catalogo','Organizar as referências do catálogo'],['comparar-listas','Conferir duas listas de códigos']]
 },
 'assistente-escrita':{
  title:'Assistente de escrita grátis para e-mail e WhatsApp | TAMÃO',
  description:'Transforme quatro informações em um rascunho de e-mail, mensagem de WhatsApp ou comunicado. Edite o texto, copie ou baixe em TXT.',
  heading:'Como pedir uma resposta sem deixar a mensagem vaga',
  answer:'Escreva o assunto, o destinatário, a informação principal e o retorno esperado. Escolha o formato antes de ajustar a saudação e a despedida.',
  example:'Para combinar uma retirada, informe o horário disponível e termine com “Você consegue retirar na quinta-feira entre 14h e 16h?”. A pessoa pode confirmar ou sugerir outro horário.',
  tip:'O editor organiza o que você informar. Confira o nome, a data e o canal de resposta no rascunho antes de enviar pelo seu aplicativo.',
  links:[['assistente-atendimento','Responder a uma solicitação de cliente'],['gerar-link-whatsapp','Preparar um link de conversa']]
 },
 'resumir-documento':{
  title:'Resumidor de texto online grátis em até 10 frases | TAMÃO',
  description:'Cole o texto, defina o limite de frases e edite o resumo. A ferramenta seleciona trechos do original no navegador para copiar ou baixar em TXT.',
  heading:'Como reduzir um texto preservando as palavras do autor',
  answer:'Cole até 16 mil caracteres e escolha de uma a dez frases. O resumo extrativo identifica palavras recorrentes, seleciona frases do texto e mantém a ordem em que aparecem.',
  example:'Para resumir uma ata, comece com três frases. Verifique se a decisão, o responsável e o prazo aparecem. Se faltar algum deles, aumente o limite ou complete o texto editável com base na ata.',
  tip:'Confira números, negações e referências a pessoas no original. Uma frase isolada pode depender do parágrafo anterior para fazer sentido.',
  links:[['contar-palavras','Medir o tamanho do resumo'],['comparar-listas','Comparar duas listas de tópicos']]
 },
 'gerar-orcamento':{
  title:'Fazer orçamento online grátis e salvar em PDF | TAMÃO',
  description:'Crie um orçamento com até 8 itens, quantidades, valores unitários e condições. Confira o total, imprima ou salve em PDF pelo navegador.',
  heading:'Como deixar claro o que está incluído no orçamento',
  answer:'Identifique quem emite a proposta. Use uma linha para cada produto ou serviço e separe a quantidade do preço por unidade. Em condições e prazo, registre o que o cliente precisa confirmar.',
  example:'Para duas peças a R$ 35,00 e uma entrega de R$ 20,00, preencha duas linhas. A primeira soma R$ 70,00 e a segunda, R$ 20,00. O total esperado é R$ 90,00.',
  tip:'Escolha “Imprimir ou salvar PDF” e confira a prévia antes de encaminhar. Quando o navegador oferecer a opção, selecione o destino para salvar em PDF.',
  links:[['calcular-valor-hora','Estimar o valor da hora de trabalho'],['ratear-desconto','Dividir um desconto entre itens']]
 },
 'criar-calendario':{
  title:'Criar calendário mensal para imprimir ou salvar em PDF | TAMÃO',
  description:'Escolha o mês e o ano, dê um título ao calendário e marque datas importantes. Confira a grade mensal e imprima ou salve em PDF.',
  heading:'Como marcar compromissos no calendário mensal',
  answer:'Selecione o mês e informe um compromisso por linha. Escreva o número do dia, um hífen e o nome da atividade. Use datas que existam no mês escolhido.',
  example:'Para organizar as entregas do mês, escreva “7 - Conferir estoque” na primeira linha e “14 - Separar pedidos” na seguinte. Confira as marcações na grade.',
  tip:'Na janela de impressão, revise a orientação da folha e as margens. Para enviar um compromisso a alguém, você também pode preparar um evento para a agenda do celular.',
  links:[['criar-evento-ics','Criar um evento para a agenda'],['contar-dias','Contar dias entre duas datas']]
 },
 'gerar-listas':{
  title:'Criar lista numerada ou checklist online grátis | TAMÃO',
  description:'Cole um item por linha e transforme o texto em lista numerada, marcadores ou checklist. Organize tarefas, etapas e materiais no navegador.',
  heading:'Qual formato de lista usar?',
  answer:'Escolha números para instruções em sequência, marcadores para itens independentes e checklist para atividades que serão conferidas uma a uma.',
  example:'Para preparar uma encomenda, digite em linhas separadas “Separar itens”, “Conferir quantidades” e “Fechar a caixa”. Numere as etapas se a ordem for importante.',
  tip:'Se a lista veio de duas fontes, remova repetições primeiro. Itens parecidos com quantidades diferentes podem representar pedidos distintos.',
  links:[['remover-duplicados','Eliminar linhas repetidas'],['comparar-listas','Encontrar itens em comum']]
 },
 'calcular-combustivel':{
  title:'Calculadora de combustível para viagem em km e reais | TAMÃO',
  description:'Calcule quantos litros vai gastar e quanto custa a viagem. Informe a distância total em km, o consumo do veículo em km/L e o preço por litro.',
  heading:'Quantos litros vou usar na ida e na volta?',
  answer:'Some os quilômetros dos dois trechos e divida pelo rendimento do veículo em km/L. Multiplique os litros pelo preço do combustível para obter o gasto estimado.',
  example:'Uma ida de 120 km e uma volta de 120 km somam 240 km. Com rendimento de 12 km/L, são 20 litros. A R$ 6,25 o litro, o gasto estimado é R$ 125,00.',
  tip:'Se o trajeto de volta for diferente, informe a soma real. Para comparar rotas com pedágio, some essa despesa depois de estimar o combustível.',
  links:[['planejar-viagem','Somar pedágios e dividir o custo da viagem'],['registrar-despesas-veiculo','Registrar os gastos do veículo']]
 },
 'calcular-custo-por-quilometro':{
  title:'Calcular custo por km com combustível e despesas | TAMÃO',
  description:'Descubra o custo por quilômetro em reais. Some combustível e outras despesas do veículo e divida pelos quilômetros do mesmo período.',
  heading:'O que entra no custo por quilômetro rodado?',
  answer:'Escolha uma viagem ou um período. Use o gasto com combustível e some em outras despesas apenas os custos que você quer comparar, como pedágio e estacionamento.',
  example:'Em 500 km, R$ 340,00 de combustível e R$ 60,00 em outros gastos totalizam R$ 400,00. Dividindo por 500, o resultado é R$ 0,80 por km.',
  tip:'Evite dividir as despesas de um mês pela distância de uma única viagem. Anote as leituras inicial e final do mesmo período.',
  links:[['registrar-despesas-veiculo','Organizar os gastos do veículo'],['dividir-conta','Ratear o custo da viagem']]
 },
 'calcular-consumo-gas':{
  title:'Calculadora de gás encanado em m³ e duração do botijão | TAMÃO',
  description:'Calcule o consumo de gás encanado pela leitura do medidor e estime o custo pela tarifa por m³. Para botijão, veja quantos dias o gás em kg pode durar.',
  heading:'Como calcular o consumo de gás encanado pelo medidor?',
  answer:'Subtraia a leitura anterior da atual no mesmo medidor. A diferença é o consumo do período em m³. Com uma tarifa única, multiplique o consumo pelo preço por m³ para estimar a parcela variável.',
  example:'Se o medidor passou de 95,8 para 104,2 m³, a casa consumiu 8,4 m³. Com tarifa ilustrativa de R$ 6,25 por m³, a parcela variável seria R$ 52,50. Consulte a conta para conferir faixas e cobranças fixas.',
  tip:'O botijão usa quilos, não metros cúbicos. Para saber quanto dura um P13, divida os 13 kg pela média diária. Com 325 g por dia, informe 0,325 kg e obtenha 40 dias.',
  links:[['converter-unidades','Converter gramas em quilogramas'],['criar-calendario','Marcar a próxima conferência no calendário']]
 },
 'calcular-churrasco':{
  title:'Calculadora de churrasco por pessoa e quantidade em kg | TAMÃO',
  description:'Calcule quantos quilos de carne comprar para um churrasco. Informe os convidados e as porções em gramas para um ou dois grupos e veja o peso de cada grupo.',
  heading:'Como calcular a carne para grupos com porções diferentes',
  answer:'Escolha Dois grupos e informe o número de pessoas e a porção em gramas de cada grupo. A calculadora multiplica os dois valores de cada grupo, soma os pesos e divide por mil para mostrar o total em quilos.',
  example:'Se oito convidados receberem 350 g cada, o primeiro grupo soma 2,8 kg. Para quatro porções de 200 g, acrescente 0,8 kg. O total desse exemplo é 3,6 kg.',
  tip:'As porções são escolhas de quem organiza. Ao dividir o total entre diferentes cortes, mantenha a soma em 3,6 kg para reproduzir o exemplo.',
  links:[['ajustar-receita','Ajustar os acompanhamentos ao grupo'],['dividir-conta','Repartir o custo das compras']]
 },
 'calcular-margem-lucro':{
  title:'Calculadora de margem de lucro sobre a venda | TAMÃO',
  description:'Calcule o ganho por unidade e a margem percentual pelo custo e preço de venda. Veja por que margem e acréscimo sobre o custo dão valores diferentes.',
  heading:'Por que 25% de acréscimo podem dar 20% de margem?',
  answer:'A margem usa o preço de venda como base. Subtraia o custo do preço de venda, divida a diferença pelo preço de venda e multiplique por cem. O acréscimo usa o custo como base.',
  example:'Uma peça que custa R$ 80,00 e é vendida a R$ 100,00 deixa R$ 20,00 de diferença. Dividir 20 por 100 dá 20% de margem. Dividir 20 por 80 dá 25% de acréscimo.',
  tip:'O resultado considera os custos informados. Confira se incluiu embalagem e outras despesas por unidade antes de interpretar a diferença.',
  links:[['calcular-ponto-equilibrio','Estimar quantas unidades cobrem os custos'],['ratear-desconto','Distribuir um desconto entre itens']]
 },
 'calcular-desconto':{
  title:'Calculadora de desconto em porcentagem e reais | TAMÃO',
  description:'Informe o preço original e a porcentagem de desconto. Veja quanto economiza em reais, o valor final e como calcular duas reduções seguidas.',
  heading:'Dois descontos de 10% equivalem a 20%?',
  answer:'O segundo desconto incide sobre o preço já reduzido. Refaça o cálculo usando o primeiro resultado como novo preço original.',
  example:'Um produto de R$ 100,00 fica em R$ 90,00 após 10% de desconto. Outros 10% sobre R$ 90,00 retiram R$ 9,00. O preço final é R$ 81,00 e a economia total é de 19%.',
  tip:'Para comparar ofertas, confira se o preço inicial e a quantidade de produto são os mesmos. Quando as embalagens mudam, compare também o valor por unidade.',
  links:[['comparar-embalagens','Comparar o preço por unidade'],['ratear-desconto','Ratear o desconto de uma compra']]
 },
 'converter-unidades':{
  title:'Conversor de unidades de comprimento, massa e temperatura | TAMÃO',
  description:'Converta polegadas em centímetros, milhas em km, libras em kg ou Fahrenheit em Celsius. Selecione as unidades e confira o valor convertido.',
  heading:'Quando multiplicar por um fator não basta?',
  answer:'Para passar de polegadas para centímetros, multiplique por 2,54. Ao converter Fahrenheit em Celsius, é preciso descontar 32 antes de multiplicar por 5 e dividir por 9.',
  example:'Uma peça de 12 polegadas mede 30,48 cm. Já 68 °F correspondem a 20 °C, pois (68 − 32) × 5 ÷ 9 = 20.',
  tip:'Selecione a categoria antes de escolher as unidades. Se precisar repetir a conversão, use o valor original para reduzir o efeito de arredondamentos.',
  links:[['calcular-quantidade-revestimento','Estimar quantas peças cobrem uma área'],['regra-de-tres','Resolver uma proporção direta']]
 },
 'calcular-quantidade-revestimento':{
  title:'Calculadora de piso e revestimento por m² e sobra | TAMÃO',
  description:'Estime quantas peças de piso ou revestimento comprar. Informe a área em m², a cobertura de cada peça e a sobra percentual para recortes.',
  heading:'Como passar da medida de uma peça para a quantidade total',
  answer:'Converta a largura e o comprimento para metros antes de multiplicar. Adicione à área a sobra escolhida, divida pela área útil da peça e arredonde para a próxima unidade inteira quando houver fração.',
  example:'Uma peça de 60 cm por 60 cm cobre 0,36 m². Para 12 m² com 10% de sobra, a área calculada é 13,2 m². Dividindo por 0,36, são necessárias 37 peças.',
  tip:'O resultado é em peças. Se a loja vender caixas com seis peças, o exemplo exige sete caixas. Confira a cobertura indicada na embalagem e os recortes do projeto.',
  links:[['converter-unidades','Converter centímetros em metros'],['gerar-orcamento','Incluir materiais em um orçamento']]
 },
 'unir-pdfs':{
  title:'Unir PDF online grátis e organizar a ordem dos arquivos | TAMÃO',
  description:'Junte de 2 a 15 arquivos PDF em um documento. Ajuste a ordem, confira a sequência e baixe o PDF combinado no navegador.',
  heading:'Como juntar vários PDFs na ordem de envio',
  answer:'Selecione pelo menos dois PDFs. Use Subir e Descer para ordenar os documentos e remova anexos repetidos antes de gerar o arquivo final.',
  example:'Para enviar uma proposta de duas páginas com um anexo de três, posicione a proposta primeiro. O arquivo combinado deve ter cinco páginas, com o anexo a partir da terceira.',
  tip:'Use até 20 MB por arquivo e 40 MB na operação. Para documentos com formulário, anexos internos, assinatura digital ou senha, prefira o aplicativo de origem.',
  links:[['editar-documento','Preparar uma folha de apresentação'],['gerar-orcamento','Criar um orçamento para anexar']]
 },
 'separar-pdf':{
  title:'Separar PDF e extrair páginas por intervalo grátis | TAMÃO',
  description:'Escolha as páginas de um PDF por número ou intervalo e baixe um novo arquivo na ordem indicada. Veja como extrair páginas fora de sequência.',
  heading:'Como extrair páginas fora da ordem original',
  answer:'Separe números por vírgulas e use um hífen para indicar um intervalo crescente. A primeira folha do arquivo é a página 1, mesmo se a capa não tiver numeração impressa.',
  example:'Em um PDF com pelo menos cinco páginas, digite “1, 3-5, 2”. O novo arquivo terá as páginas 1, 3, 4, 5 e 2 nessa sequência. Para obter só a terceira página, digite “3”.',
  tip:'O mapa mostra a sequência das páginas. Abra o arquivo baixado para conferir o conteúdo e repita a seleção se precisar de mais de um PDF separado.',
  links:[['converter-imagens-para-pdf','Transformar imagens em outro PDF'],['unir-pdfs','Juntar as páginas escolhidas com outro PDF']]
 },
 'comprimir-pdf':{
  title:'Comprimir PDF online grátis e comparar o tamanho | TAMÃO',
  description:'Otimize a estrutura de um PDF de até 20 MB no navegador. Compare os tamanhos e baixe a menor versão disponível, inclusive o original.',
  heading:'Por que o PDF pode continuar do mesmo tamanho?',
  answer:'O otimizador reorganiza a estrutura do arquivo. Se as imagens já ocupam quase todo o espaço, alterar a estrutura pode reduzir pouco o tamanho. A ferramenta conserva o original quando ele é menor ou igual.',
  example:'Se um PDF de 2 MB resultar em uma cópia de 2,1 MB, o botão entrega o arquivo de 2 MB. Para um limite de envio de 1 MB, você ainda precisa reduzir as imagens de origem ou selecionar menos páginas.',
  tip:'Guarde uma cópia do documento. Quando ele foi montado a partir de fotos, reduzir o peso das fotos antes de gerar outro PDF pode fazer mais diferença.',
  links:[['comprimir-imagem','Reduzir as fotos antes de montar o PDF'],['editar-imagens-em-lote','Ajustar várias imagens juntas']]
 },
 'gerar-link-whatsapp':{
  title:'Gerador de link do WhatsApp com mensagem grátis | TAMÃO',
  description:'Digite o telefone com DDD e personalize a mensagem inicial. Copie o link wa.me para colocar na bio, em um catálogo ou em um QR Code.',
  heading:'Como criar um link para o cliente pedir um orçamento',
  answer:'Informe o telefone brasileiro com DDD, usando 10 ou 11 dígitos. O gerador acrescenta o código do Brasil ao endereço. Escreva a mensagem pela perspectiva da pessoa que vai entrar em contato.',
  example:'Para um catálogo, experimente “Olá, quero saber se o item A12 está disponível para retirada hoje”. O código ajuda a identificar o produto sem exigir que o cliente o digite.',
  tip:'Abra o link para conferir o destinatário e o texto antes de divulgar. Gerar o endereço não envia a mensagem. Evite incluir dados pessoais no texto que será publicado.',
  links:[['criar-cardapio','Adicionar contato a um cardápio'],['criar-pagina-comercial','Usar o link em uma página comercial']]
 },
 'criar-curriculo':{
  title:'Criar currículo online grátis para imprimir em PDF | TAMÃO',
  description:'Organize seu perfil, experiências, formação e contato em um currículo. Revise a apresentação e use a impressão do navegador para salvar em PDF.',
  heading:'Como escrever uma experiência que mostre o que você sabe fazer',
  answer:'Identifique a função desejada e escolha experiências relacionadas. Na descrição de cada atividade, diga qual era a tarefa, como você a realizava e qual entrega era sua responsabilidade.',
  example:'Para uma vaga de atendimento, “Conferia pedidos, registrava alterações e avisava o cliente sobre a retirada” mostra três tarefas concretas. Use apenas experiências suas.',
  tip:'Confira a quebra de página e os dados de contato na prévia de impressão. Se houver a opção Salvar em PDF, abra o arquivo gerado antes de encaminhar.',
  links:[['criar-portfolio','Reunir amostras de trabalho em um portfólio'],['assistente-escrita','Escrever o e-mail de apresentação']]
 },
 'converter-imagens-para-pdf':{
  title:'Converter JPG, PNG e WebP em PDF grátis | TAMÃO',
  description:'Transforme de 1 a 6 imagens em um único PDF, com uma foto por página. Confira a ordem e baixe o documento pelo navegador.',
  heading:'Como montar um PDF de várias fotos de um documento',
  answer:'Prepare uma foto por página e confira a orientação de cada uma antes de converter. Use imagens de até 8 MB cada, com um limite de 20 MB por operação.',
  example:'Para apresentar a frente e o verso de três folhas, selecione as seis imagens na sequência de leitura. O PDF resultante deve ter seis páginas.',
  tip:'Para mais de seis fotos, crie PDFs menores e una os arquivos na ordem correta. Se alguma foto estiver muito pesada, reduza o tamanho antes da conversão e confira se o texto continua legível.',
  links:[['unir-pdfs','Unir os documentos de vários lotes'],['comprimir-imagem','Diminuir o peso de uma foto']]
 },
 'comprimir-imagem':{
  title:'Comprimir imagem online grátis em JPG ou WebP | TAMÃO',
  description:'Reduza o peso de uma foto PNG, JPG ou WebP. Ajuste a qualidade, compare o tamanho dos arquivos e confira a imagem antes de baixar.',
  heading:'Como reduzir os KB de uma imagem sem perder legibilidade',
  answer:'Comece com uma qualidade alta e diminua aos poucos. Compare o peso do resultado com o limite de envio e examine as áreas que têm letras pequenas, contornos e detalhes.',
  example:'Se um formulário aceita até 500 KB e sua foto tem 900 KB, compare os resultados em JPG e WebP. Escolha um formato aceito pelo formulário que mantenha o texto legível.',
  tip:'A porcentagem de qualidade não indica quanto o arquivo vai diminuir. Se a foto ainda estiver pesada, reduza a largura e a altura em pixels e teste novamente.',
  links:[['editar-imagens-em-lote','Ajustar um conjunto de fotos'],['criar-portfolio','Preparar um portfólio com imagens mais leves']]
 },
 'gerar-marca-dagua':{
  title:'Adicionar marca d’água de texto à foto online | TAMÃO',
  description:'Insira seu nome ou marca na imagem. Escolha o centro ou um dos quatro cantos, ajuste a opacidade e confira a foto antes de baixar.',
  heading:'Onde colocar uma marca d’água sem cobrir o assunto da foto?',
  answer:'Identifique uma área com fundo uniforme e compare os cantos disponíveis. Alterne a posição e a opacidade até conseguir ler o nome sem esconder uma parte importante da imagem.',
  example:'Em uma foto de produto centralizado sobre uma mesa, teste a assinatura no canto inferior direito. Se o preço já ocupar esse espaço, compare os cantos superiores.',
  tip:'Conserve o arquivo original. Se pretende recortar a foto, faça o corte primeiro para que a marca permaneça na posição planejada.',
  links:[['cortar-imagem','Recortar a fotografia'],['criar-catalogo','Reunir as imagens no catálogo']]
 },
 'registrar-vendas':{
  title:'Registro de vendas online grátis com consulta em CSV | TAMÃO',
  description:'Registre data, item, quantidade, preço unitário e canal de venda. Consulte os registros e baixe a seleção em CSV para abrir em uma planilha.',
  heading:'Como separar vendas do mesmo produto por canal',
  answer:'Registre cada venda com a quantidade, o valor de uma unidade e o canal usado. Mantenha a mesma grafia para o nome do produto e para cada canal.',
  example:'Registre duas unidades a R$ 12,00 no balcão e outra unidade a R$ 12,00 por mensagem. Os dois lançamentos somam três unidades e R$ 36,00. Informar o total da primeira venda como preço unitário duplicaria parte do valor.',
  tip:'A consulta CSV serve para analisar os registros em uma planilha. Para continuar depois, guarde a cópia de dados do editor e confira se ela abre antes de limpar o navegador.',
  links:[['calcular-margem-lucro','Calcular a margem de uma venda'],['remover-duplicados','Revisar nomes repetidos em uma lista']]
 },
 'gerar-qr-code':{
  title:'Gerador de QR Code grátis para link ou texto em PNG | TAMÃO',
  description:'Gere um QR Code estático de um link ou texto sem cadastro. Baixe em PNG e teste a leitura antes de usar no cardápio, na embalagem ou no cartão.',
  heading:'Como conferir o QR Code antes de imprimir',
  answer:'Para abrir uma página, cole o endereço completo com https:// e gere o código. Teste com a câmera de outro celular e confira o destino. A imagem guarda o conteúdo digitado.',
  example:'Para um cardápio, abra o endereço em uma janela onde você não esteja conectado. Se ele exigir acesso à sua conta, o cliente também poderá ter dificuldade para ler o cardápio.',
  tip:'Mantenha a borda branca e faça uma prova no tamanho final. Se trocar o endereço gravado, gere outra imagem. Você pode atualizar o conteúdo da página mantendo o mesmo endereço.',
  links:[['criar-cardapio','Preparar um cardápio digital'],['gerar-link-utm','Identificar a campanha no endereço de destino']]
 },
 "criar-legenda": {
  title:"Gerador de legendas para fotos e posts grátis | TAMÃO",
  description:"Escreva uma legenda para foto ou story a partir de tema, público, detalhe e convite. Compare três versões editáveis e ajuste o texto antes de publicar.",
  heading:"Como criar uma legenda que acrescente algo à foto?",
  answer:"Use o assunto para identificar o que aparece na imagem. Em seguida, conte algo que a foto sozinha não mostra, como o material usado ou a ocasião. Termine com uma ação que faça sentido para quem lê.",
  example:"Uma foto de uma mesa pronta pode vir com a legenda “Café para dois. A geleia foi feita com as amoras colhidas hoje cedo. Qual fruta você escolheria para a próxima leva?”",
  tip:"Alterne entre a versão direta, a dirigida ao público e a curta. Cada uma mantém suas edições até você mudar as informações de entrada. Copie a escolhida antes de trocar o tema.",
  links:[["planejar-conteudo","Organizar as próximas publicações"],["revisar-texto","Revisar a legenda"]]
 },
 "criar-catalogo": {
  title:"Criar catálogo digital grátis com fotos e preços | TAMÃO",
  description:"Organize até 12 itens por coleção com foto, preço e descrição. Compare a exibição em grade e em lista e baixe o catálogo digital em HTML.",
  heading:"Como separar os produtos do catálogo em coleções?",
  answer:"Repita o mesmo nome no campo de coleção dos produtos que devem aparecer juntos. Dê a cada item um nome que identifique a variação. Informe o preço daquela unidade e use a descrição para esclarecer medidas e acabamento.",
  example:"Duas canecas podem ficar na coleção “Cozinha”. Nomeie uma como “Caneca azul, 250 ml” e a outra como “Caneca azul, 400 ml”. Assim quem consulta consegue comparar os preços sem abrir outra página.",
  tip:"O arquivo HTML inclui as imagens. Se quiser solicitar publicação na conta, confira o limite de oito blocos para textos e links. As fotos ficam no HTML baixado.",
  links:[["criar-vitrine","Criar uma vitrine com contato"],["gerar-orcamento","Preparar um orçamento dos itens"]]
 },
 "organizar-calendario-familiar": {
  title:"Cronograma online e calendário familiar mensal | TAMÃO",
  description:"Organize datas e horários por pessoa em um calendário mensal. Pesquise compromissos da família e guarde uma cópia editável no dispositivo.",
  heading:"Como evitar dois compromissos no mesmo horário?",
  answer:"Use uma linha para cada atividade e identifique a pessoa sempre da mesma forma. Antes de confirmar outro compromisso, consulte o mês inteiro e depois pesquise pelo nome de quem participa.",
  example:"Se a aula começa às 15h e o transporte sai às 14h20, cadastre as duas atividades separadamente. A família consegue ver no cronograma o horário em que alguém precisa sair de casa.",
  tip:"A grade ajuda a conferir conflitos visualmente. Para abrir a lista em outro aparelho, baixe a cópia em JSON e importe o arquivo no calendário familiar.",
  links:[["criar-evento-ics","Criar um evento com lembrete"],["criar-calendario","Imprimir um calendário do mês"]]
 },
 "criar-carta-apresentacao": {
  title:"Criar carta de apresentação para emprego online | TAMÃO",
  description:"Monte uma carta para a vaga desejada. Organize motivação, experiência e contato, revise a prévia e use a impressão do navegador para salvar em PDF.",
  heading:"Como mostrar experiência sem repetir o currículo?",
  answer:"Escolha uma tarefa descrita na vaga e apresente uma situação em que você já a realizou. Explique o que fez e qual problema resolveu. Reserve o último parágrafo para indicar como a empresa pode entrar em contato.",
  example:"Para uma vaga de atendimento, uma experiência concreta seria “Eu registrava os pedidos por data de retirada e avisava o cliente quando o produto estava pronto”. Use uma situação que você realmente viveu.",
  tip:"Confira o nome da empresa e a vaga na prévia. Se for enviar em PDF, abra a janela de impressão e veja se a assinatura e o contato aparecem na mesma página.",
  links:[["criar-curriculo","Montar o currículo para a vaga"],["criar-portfolio","Apresentar projetos em um portfólio"]]
 },
 "planejar-viagem": {
  title:"Planejador de viagem grátis com roteiro e custos | TAMÃO",
  description:"Crie um roteiro de viagem por data e destino, some os gastos e estime combustível, pedágios e custo por pessoa para viajar de carro.",
  heading:"Como montar um roteiro e manter o orçamento atualizado?",
  answer:"Cadastre cada atividade com data, destino e custo previsto. Use os detalhes para anotar horários e o que está incluído. Lance uma despesa compartilhada uma vez no orçamento do grupo ou apenas a sua parte no roteiro pessoal.",
  example:"Uma visita de R$ 40,00 e um almoço de R$ 35,00 somam R$ 75,00. Se o ingresso já inclui almoço, mantenha a atividade na agenda e deixe seu custo em zero para evitar duplicidade.",
  tip:"O cálculo do carro é uma estimativa separada. Para incluir o resultado no roteiro, registre a despesa de transporte e confira a soma antes de baixar uma cópia editável.",
  links:[["calcular-combustivel","Estimar o consumo em litros"],["criar-evento-ics","Salvar um horário no calendário"]]
 },
 "remover-fundo": {
  title:"Remover fundo de imagem e salvar PNG transparente | TAMÃO",
  description:"Remova um fundo de cor uniforme sem enviar a foto. Selecione a cor na prévia, ajuste a tolerância e compare a transparência antes de baixar o PNG.",
  heading:"Como tirar o fundo sem apagar partes do objeto?",
  answer:"Clique numa área representativa do fundo. Comece pela opção que remove somente a área ligada às bordas. Aumente a tolerância aos poucos para incluir tons próximos e observe os contornos na prévia.",
  example:"Ao fotografar uma caneca branca sobre fundo branco, a borda pode desaparecer junto com o fundo. Refazer a foto sobre uma superfície de cor contrastante ajuda a separar as duas áreas.",
  tip:"A ferramenta usa semelhança de cor. Cabelo, sombras complexas e paisagens podem exigir outro tipo de recorte. Confira o PNG sobre um fundo escuro para enxergar resíduos claros.",
  links:[["editar-fotografia","Ajustar luz e contraste"],["cortar-imagem","Recortar as bordas da foto"]]
 },
 "revisar-texto": {
  title:"Revisor de texto online com sugestões explicadas | TAMÃO",
  description:"Confira grafias e concordâncias frequentes em português. Compare sugestões, escolha quais aplicar e edite a versão final do texto no navegador.",
  heading:"Como revisar um texto sem perder o sentido da mensagem?",
  answer:"Cole o trecho e leia cada sugestão junto da justificativa. Desmarque as mudanças que alterem nomes, citações ou a maneira como você costuma escrever. Em seguida, releia o parágrafo inteiro.",
  example:"Em “Concerteza posso ajudar”, a expressão é escrita em duas palavras. Compare com “Com certeza posso ajudar” e veja se o restante da mensagem também ficou claro.",
  tip:"As regras locais cobrem parte dos erros comuns. Confira à parte nomes próprios, datas e valores. Uma revisão sem sugestões ainda pode conter erros de contexto.",
  links:[["contar-palavras","Conferir o tamanho do texto"],["editar-documento","Organizar o documento final"]]
 },
 "melhorar-resolucao": {
  title:"Aumentar resolução de imagem e ajustar nitidez | TAMÃO",
  description:"Amplie uma foto em 2, 3 ou 4 vezes por interpolação. Compare original e prévia, ajuste a nitidez e baixe o resultado em PNG.",
  heading:"Aumentar os pixels melhora a qualidade da imagem?",
  answer:"O aumento por interpolação cria pixels a partir dos vizinhos. Pode suavizar o aspecto quadriculado, mas detalhes ausentes da foto original continuam ausentes. Compare o resultado no tamanho em que a imagem será usada.",
  example:"Uma imagem de 600 × 400 px passa a 1.200 × 800 px ao ampliar duas vezes. As dimensões dobram e a quantidade total de pixels fica quatro vezes maior.",
  tip:"Se surgir um contorno claro em volta das letras, reduza a nitidez. Para imprimir, calcule primeiro quantos pixels a gráfica pede para a medida em centímetros.",
  links:[["redimensionar-imagem","Converter centímetros em pixels para impressão"],["comprimir-imagem","Reduzir o peso do arquivo"]]
 },
 "calcular-porcentagem": {
  title:"Calculadora de porcentagem de um valor online | TAMÃO",
  description:"Descubra quanto é uma porcentagem de um número. Confira a parte calculada com um exemplo em reais e veja como chegar ao valor depois do desconto.",
  heading:"Quanto é 15% de 240?",
  answer:"Para calcular uma porcentagem de um valor, multiplique a base pela taxa e divida por 100. O resultado indica o tamanho da parte. Para chegar ao preço com desconto, subtraia essa parte do preço inicial.",
  example:"Quinze por cento de 240 é 36, pois 240 × 15 ÷ 100 = 36. Uma compra de R$ 240,00 com esse desconto sai por R$ 204,00.",
  tip:"Em duas reduções sucessivas, a segunda usa o preço que restou. Dois descontos de 10% sobre R$ 100,00 levam primeiro a R$ 90,00 e depois a R$ 81,00.",
  links:[["calcular-desconto","Calcular o preço final com desconto"],["regra-de-tres","Resolver uma proporção com três valores"]]
 },
 "criar-evento-ics": {
  title:"Criar evento de calendário em arquivo ICS grátis | TAMÃO",
  description:"Informe início, término, local e lembrete para baixar um arquivo ICS. Importe o compromisso no calendário e confira o horário local antes de compartilhar.",
  heading:"Como enviar um compromisso para o calendário de outra pessoa?",
  answer:"Preencha o título, a data e a hora de início e fim. Escolha se quer acrescentar um lembrete, gere o evento e compartilhe o arquivo ICS. Quem recebe precisa abrir o arquivo e confirmar a importação.",
  example:"Para uma reunião das 14h às 15h, um lembrete de 30 minutos corresponde às 13h30. Verifique se o aplicativo de calendário manteve o aviso depois da importação.",
  tip:"O horário é local no calendário de quem importa. Se as pessoas estiverem em fusos diferentes, combine o horário de referência e confira a conversão com cada participante.",
  links:[["criar-pagina-evento","Montar uma página com a programação"],["organizar-calendario-familiar","Consultar o cronograma familiar"]]
 },
 "calcular-idade": {
  title:"Calcular idade em anos, meses e dias pela data | TAMÃO",
  description:"Informe a data de nascimento e a data de referência. Veja a idade completa, o total de dias decorridos e quantos dias faltam para o próximo aniversário.",
  heading:"Como calcular a idade em uma data diferente de hoje?",
  answer:"Troque a referência pela data que deseja consultar. A calculadora conta os meses completos desde o nascimento, agrupa cada 12 meses em um ano e acrescenta os dias restantes.",
  example:"Quem nasceu em 10 de maio de 2000 tinha 25 anos, 1 mês e 5 dias em 15 de junho de 2025. A data de referência permite repetir a conta mesmo em outro ano.",
  tip:"Quando o dia de nascimento não existe no mês de referência, o cálculo considera o último dia daquele mês. Em fevereiro de um ano comum, a referência para o dia 29 é o dia 28.",
  links:[["contar-dias","Contar os dias entre duas datas"],["criar-evento-ics","Criar um lembrete de aniversário"]]
 },
 "criar-link-na-bio": {
  title:"Criar link na bio com uma página de links grátis | TAMÃO",
  description:"Organize até 12 links em uma página HTML para o seu perfil. Veja como baixar a página ou solicitar um endereço público pela sua conta no TAMÃO.",
  heading:"Como transformar uma lista de links em um endereço para a bio?",
  answer:"Coloque em primeiro lugar a ação principal do perfil. Use títulos que expliquem o que vai abrir. Gere o HTML para conferir os destinos. Para usar a página na bio, ela precisa ter um endereço público.",
  example:"Um ateliê pode começar por “Consultar peças disponíveis”, depois “Ver encomendas anteriores” e terminar com “Conversar sobre medidas”. Abra cada botão antes de divulgar a página.",
  tip:"No TAMÃO, o projeto da conta comporta oito blocos e passa por aprovação. Uma descrição e um link no mesmo item podem ocupar dois blocos. Confira o contador antes de importar.",
  links:[["gerar-link-whatsapp","Criar um link de conversa"],["criar-pagina","Montar um site de uma página"]]
 },
 "criar-pagina-comercial": {
  title:"Criar página comercial com ofertas e contato | TAMÃO",
  description:"Apresente o seu negócio, liste produtos ou serviços e inclua um contato. Confira a página em grade ou lista e baixe o HTML para compartilhar.",
  heading:"Que informações ajudam o cliente a pedir um orçamento?",
  answer:"Explique em uma frase o problema que você resolve. Em cada oferta, indique o que será entregue, a área atendida e o que o cliente precisa informar. Confira se o botão de contato leva ao canal certo.",
  example:"Em uma página de móveis sob medida, separe armários de cozinha e de banheiro. Para cada opção, peça as medidas aproximadas do espaço e a cidade de instalação.",
  tip:"Teste o contato pelo celular antes de enviar o HTML. Se usar fotos, escolha imagens que você tenha autorização para divulgar e confira o tamanho do arquivo.",
  links:[["gerar-link-whatsapp","Preparar uma mensagem de orçamento"],["criar-portfolio","Mostrar trabalhos anteriores"]]
 },
 "criar-vitrine": {
  title:"Vitrine digital grátis com produtos e contato | TAMÃO",
  description:"Exiba produtos por seção, com foto, descrição, preço e link de contato. Gere uma vitrine em HTML e veja como o cliente vai encontrar cada item.",
  heading:"Como organizar uma vitrine para pedidos por mensagem?",
  answer:"Use nomes curtos e inclua uma referência diferente em cada variação de produto. Coloque a unidade de venda na descrição e reúna opções semelhantes na mesma seção. Inclua um link HTTPS para atendimento.",
  example:"Para dois tamanhos de caixa, use códigos como C6 e C12. Um pedido de “duas caixas C6” identifica tanto a quantidade de caixas quanto a apresentação escolhida.",
  tip:"A vitrine apresenta as opções. Revise preços e disponibilidade antes de encaminhar o arquivo e confirme os detalhes pelo canal de contato.",
  links:[["criar-catalogo","Montar um catálogo por coleção"],["controlar-estoque","Conferir entradas e saídas"]]
 },
 "planejar-conteudo": {
  title:"Calendário editorial para planejar posts online | TAMÃO",
  description:"Distribua pautas por data, canal e etapa de produção. Confira o calendário do mês e exporte as publicações selecionadas para uma planilha.",
  heading:"Como organizar uma semana de conteúdo sem repetir a pauta?",
  answer:"Escolha uma dúvida frequente dos clientes. Use uma publicação para explicar o problema e outra para mostrar como resolvê-lo. Registre o canal, o dia e a situação de cada pauta.",
  example:"Uma oficina pode começar na segunda com uma dúvida sobre prazos, mostrar uma etapa do serviço na quarta e explicar o que levar no dia do atendimento na sexta.",
  tip:"Marcar uma pauta como agendada organiza o calendário. A publicação ainda precisa ser programada na rede social. Filtre o mês para revisar o que está em produção.",
  links:[["criar-legenda","Escrever as legendas das publicações"],["gerar-link-utm","Identificar os links de cada campanha"]]
 },
 "gerar-link-utm": {
  title:"Gerador de link UTM para rastrear campanhas | TAMÃO",
  description:"Monte uma URL com origem, mídia, campanha, conteúdo e palavra-chave. Preserve os outros parâmetros e confira o destino antes de divulgar o link.",
  heading:"Como distinguir dois botões que levam à mesma página?",
  answer:"Mantenha a campanha, a origem e a mídia iguais nos dois links. Mude apenas o campo de conteúdo para identificar cada botão. Use a mesma grafia nos relatórios futuros.",
  example:"Em um boletim enviado por e-mail, use “boletim” como origem, “email” como mídia e “inverno” como campanha. Para o conteúdo, compare “topo” e “rodape”.",
  tip:"Os parâmetros UTM anteriores são substituídos. A medição depende do serviço de análise do destino. Evite incluir nomes, telefones ou outros dados pessoais no endereço.",
  links:[["gerar-qr-code","Transformar o link em QR Code"],["planejar-conteudo","Organizar os canais da campanha"]]
 },
 "criar-contato-vcf": {
  title:"Criar arquivo VCF para salvar contato no celular | TAMÃO",
  description:"Monte uma ficha de contato com nome, celular, empresa e e-mail. Baixe o VCF e confira os dados antes de importar para a agenda do telefone.",
  heading:"Como enviar um contato que a pessoa possa salvar?",
  answer:"Informe o nome e pelo menos um telefone ou e-mail. Inclua o DDD e revise os números antes de criar o VCF. A pessoa que recebe o arquivo pode abri-lo no aplicativo de contatos e confirmar a inclusão.",
  example:"Para separar o telefone pessoal do comercial, gere uma ficha com o nome profissional, a empresa e apenas o número de atendimento. Verifique a ficha no aparelho antes de enviá-la.",
  tip:"Se o número mudar, envie a versão atualizada e avise quem recebeu a anterior. Uma cópia já importada pode continuar com o telefone antigo.",
  links:[["criar-cartao-digital","Montar o cartão de apresentação em PNG"],["gerar-link-whatsapp","Facilitar o primeiro contato pelo WhatsApp"]]
 },
 "editar-fotografia": {
  title:"Editar foto online e ajustar brilho e contraste | TAMÃO",
  description:"Ajuste brilho, contraste e saturação com prévia no navegador. Compare a foto original com o resultado e salve a imagem editada em PNG.",
  heading:"Em que ordem ajustar uma foto escura?",
  answer:"Comece pelo brilho até distinguir os detalhes nas sombras. Em seguida, ajuste o contraste para separar tons próximos. Deixe a saturação por último, quando já puder avaliar a cor com a luminosidade corrigida.",
  example:"Em uma foto de produto sobre uma mesa clara, observe primeiro a textura do objeto. Se o fundo virar uma área branca sem detalhes, recue o brilho e compare com o original.",
  tip:"A prévia usa resolução reduzida. Abra o PNG final no tamanho real, principalmente se a imagem incluir letras pequenas ou detalhes finos.",
  links:[["cortar-imagem","Ajustar o enquadramento"],["criar-colagem","Comparar duas fotos lado a lado"]]
 },
 "comparar-embalagens": {
  title:"Comparar preços por kg, litro ou unidade | TAMÃO",
  description:"Compare dois tamanhos de embalagem usando preço e quantidade. Converta gramas em quilos ou mililitros em litros para descobrir o menor preço por medida.",
  heading:"Quando a embalagem maior realmente sai mais barata?",
  answer:"Compare os preços na mesma unidade. Divida o valor da embalagem pela quantidade em quilos, litros ou unidades. Se os produtos tiverem medidas diferentes, escolha a unidade correta em cada opção.",
  example:"Um pacote de 400 g por R$ 7,60 custa R$ 19,00 por kg. Já um pacote de 1 kg por R$ 18,00 economiza R$ 1,00 por kg quando todo o conteúdo é aproveitado.",
  tip:"Para produtos vendidos em conjuntos, use a quantidade total. Se os itens tiverem tamanhos diferentes, compare o volume ou peso de tudo o que vem no pacote.",
  links:[["ajustar-receita","Calcular a quantidade de ingredientes"],["converter-unidades","Converter outras unidades de medida"]]
 },
 "dividir-conta": {
  title:"Dividir conta por pessoa com taxa de serviço | TAMÃO",
  description:"Calcule quanto cada pessoa paga com ou sem taxa de serviço. Confira o total e uma divisão dos centavos que fecha exatamente o valor da conta.",
  heading:"Como dividir uma conta que não fecha em partes iguais?",
  answer:"Informe o consumo antes do serviço. Se a taxa já estiver no total digitado, deixe o percentual em zero. O cálculo separa a parte inteira em centavos e distribui o restante entre as pessoas.",
  example:"Uma conta de R$ 100,00 entre três pessoas, sem taxa, fica em R$ 33,34 para uma pessoa e R$ 33,33 para cada uma das outras duas. A soma continua em R$ 100,00.",
  tip:"O rateio é igual entre os participantes, com diferença de até um centavo. Se houver itens individuais, separe esses valores antes de dividir a parte comum.",
  links:[["calcular-porcentagem","Conferir a parcela da taxa"],["planejar-viagem","Dividir os custos de uma viagem de carro"]]
 },
 "regra-de-tres": {
  title:"Regra de três simples direta e inversa online | TAMÃO",
  description:"Escolha uma proporção direta ou inversa e informe três valores. Confira a operação usada para encontrar a quantidade que falta.",
  heading:"Como saber se a regra de três é direta ou inversa?",
  answer:"Imagine que a primeira quantidade dobrou e que as demais condições continuam iguais. Se o valor procurado também dobra, a relação é direta. Se cai pela metade, a relação é inversa.",
  example:"Se duas máquinas iguais produzem um lote em 12 horas, três máquinas no mesmo ritmo levariam 8 horas. Na opção inversa, informe 2 em A, 12 em B e 3 em C.",
  tip:"Essa conta pressupõe ritmo constante. Quando parte da tarefa exige preparação ou uma etapa que só uma pessoa executa, a duração real pode ser diferente.",
  links:[["ajustar-receita","Aplicar uma proporção a vários ingredientes"],["calcular-porcentagem","Calcular uma parcela em porcentagem"]]
 },
 "ajustar-receita": {
  title:"Ajustar receita para mais ou menos porções | TAMÃO",
  description:"Converta os ingredientes de uma receita pelo número de porções. Digite uma quantidade por linha, inclusive frações, e confira a lista recalculada.",
  heading:"Como passar uma receita de quatro para seis porções?",
  answer:"Divida o número de porções desejadas pelo rendimento original. Multiplique cada ingrediente pelo mesmo fator. Digite a quantidade no início da linha, seguida da unidade e do ingrediente.",
  example:"Para ir de quatro a seis porções, o fator é 1,5. Assim, 250 g de farinha passam a 375 g e meia xícara de leite passa a três quartos de xícara.",
  tip:"Ajuste o tamanho da forma e acompanhe o preparo. O tempo de forno e a intensidade de temperos podem variar de forma diferente das quantidades dos ingredientes.",
  links:[["comparar-embalagens","Escolher o tamanho da embalagem"],["calcular-churrasco","Planejar quantidades para um churrasco"]]
 },
 "ratear-desconto": {
  title:"Ratear desconto proporcional entre produtos | TAMÃO",
  description:"Distribua um desconto em reais pelos itens de uma compra. Veja o abatimento e o preço final de cada produto, com ajuste dos centavos restantes.",
  heading:"Como distribuir um cupom de valor fixo por item?",
  answer:"Digite um preço por linha e o desconto total do pedido. O cálculo considera a participação de cada item no valor original. Os centavos que faltam após a divisão vão para as maiores frações.",
  example:"Em um pedido com itens de R$ 30,00 e R$ 70,00, um cupom de R$ 10,00 reduz o primeiro em R$ 3,00 e o segundo em R$ 7,00. O total final é R$ 90,00.",
  tip:"Use apenas os itens que participam do desconto. Caso haja produtos excluídos, mantenha o preço original deles e some esses valores depois.",
  links:[["calcular-desconto","Conferir o desconto de um produto"],["dividir-conta","Dividir o total entre pessoas"]]
 },
 "contar-dias": {
  title:"Contar dias entre datas com ou sem o dia inicial | TAMÃO",
  description:"Calcule a diferença entre duas datas em dias e semanas. Confira quantos caem de segunda a sexta e quantos ficam no fim de semana.",
  heading:"Por que duas contagens das mesmas datas podem diferir em um dia?",
  answer:"Uma contagem mede o tempo decorrido e considera a data de partida como dia zero. A outra inclui a própria data de início. Escolha a opção que corresponde à pergunta que deseja responder.",
  example:"Do dia 10 ao dia 15 decorrem cinco dias. Se a pergunta for em quantas datas haverá atividade, incluindo tanto o dia 10 quanto o dia 15, serão seis datas.",
  tip:"A separação por dia da semana considera feriados como dias comuns. Se precisar pular datas específicas, use o cálculo de prazo e informe as exceções.",
  links:[["calcular-prazo","Somar dias com datas excluídas"],["criar-calendario","Marcar o período em um calendário"]]
 },
 "calcular-prazo": {
  title:"Somar ou subtrair dias úteis e corridos de uma data | TAMÃO",
  description:"Encontre uma data a partir de um prazo em dias. Escolha entre dias corridos e segunda a sexta e informe manualmente os feriados que precisa excluir.",
  heading:"Como contar um prazo que atravessa um feriado?",
  answer:"Use a data de partida como dia zero. Escolha a direção da conta e informe o número de dias. Para considerar apenas segunda a sexta, selecione essa opção e acrescente as datas a excluir, uma por linha.",
  example:"Ao somar dois dias de segunda a sexta a uma sexta-feira, o resultado é terça-feira. Se a segunda também estiver na lista de exclusões, o resultado passa para quarta-feira.",
  tip:"Os feriados são manuais. Use o formato DD/MM/AAAA e confira as datas da sua localidade antes de calcular.",
  links:[["contar-dias","Ver a distância entre duas datas"],["criar-evento-ics","Gerar um lembrete para o dia encontrado"]]
 },
 "remover-duplicados": {
  title:"Remover linhas duplicadas de uma lista online | TAMÃO",
  description:"Elimine repetições, veja quantas vezes cada linha aparece e copie a lista limpa. Escolha se diferenças de maiúsculas e acentos devem contar.",
  heading:"Como limpar uma lista sem misturar nomes diferentes?",
  answer:"Cole um item por linha e comece pela grafia idêntica. Revise as diferenças antes de permitir que o filtro ignore maiúsculas e acentos. O resultado conserva a primeira grafia encontrada em cada grupo.",
  example:"Com “José”, “JOSÉ” e “Jose”, ignorar apenas maiúsculas preserva dois grupos. Ao ignorar também os acentos, as três linhas viram um único grupo.",
  tip:"Para códigos de produtos que distinguem letras maiúsculas de minúsculas, mantenha a comparação exata. Guarde a lista original para conferir os agrupamentos.",
  links:[["comparar-listas","Comparar a lista original com outra versão"],["contar-palavras","Conferir a extensão do texto"]]
 },
 "comparar-listas": {
  title:"Comparar duas listas e encontrar diferenças online | TAMÃO",
  description:"Veja os itens comuns e os exclusivos de cada lista. Compare uma linha por vez e escolha se quer ignorar maiúsculas, minúsculas e acentos.",
  heading:"Como descobrir o que entrou ou saiu de uma lista?",
  answer:"Coloque a versão antiga na lista A e a nova na lista B. Os itens que aparecem apenas em A saíram da lista. Os que aparecem apenas em B são as inclusões. A parte comum reúne o que permaneceu.",
  example:"Se A contém maçã e banana, e B contém banana e uva, a banana aparece nas duas. A maçã só aparece na antiga e a uva só na nova.",
  tip:"Cada linha representa um item. Para comparar produtos, prefira códigos estáveis. Uma mudança pequena na descrição pode parecer uma exclusão seguida de inclusão.",
  links:[["remover-duplicados","Conferir linhas repetidas"],["controlar-estoque","Organizar movimentos por produto"]]
 },
 "controlar-estoque": {
  title:"Controle de estoque por produto com entradas e saídas | TAMÃO",
  description:"Registre quantidades por data e código do produto. Consulte o saldo, filtre movimentos do período e baixe uma cópia editável para continuar depois.",
  heading:"Por que o movimento do mês pode ser diferente do saldo em estoque?",
  answer:"O saldo considera o histórico completo de entradas e saídas. Com o filtro de mês, você vê a diferença apenas entre os movimentos daquele período. Registre a quantidade inicial como uma entrada anterior às vendas.",
  example:"Se havia 12 unidades no início do mês, entraram 8 e saíram 5, o movimento foi de mais 3. O saldo final é de 15 unidades quando todo o histórico está registrado.",
  tip:"Use sempre o mesmo código para a mesma variação do produto. Confira as datas se uma saída for recusada por deixar o estoque negativo.",
  links:[["registrar-vendas","Registrar os itens vendidos"],["gerar-codigo-de-barras","Conferir um código EAN-13"]]
 },
 "somar-horas": {
  title:"Somar horas trabalhadas com intervalos e turnos | TAMÃO",
  description:"Calcule o total de horas e minutos de vários turnos. Informe as pausas em minutos e confira os períodos que terminam depois da meia-noite.",
  heading:"Como calcular um turno que começa à noite e termina no dia seguinte?",
  answer:"Anote o início e o fim de cada turno em uma linha no formato de 24 horas, separados por hífen. Quando o segundo horário é menor que o primeiro, a calculadora considera que a saída ocorreu no dia seguinte.",
  example:"Um turno das 22h às 2h tem quatro horas. Depois de descontar uma pausa de 15 minutos, o tempo trabalhado fica em 3 horas e 45 minutos.",
  tip:"Para informar a pausa, acrescente um ponto e vírgula e o número de minutos no fim da linha. Evite sobrepor dois turnos para que o mesmo período não entre duas vezes na soma.",
  links:[["calcular-valor-hora","Estimar o valor de uma hora de trabalho"],["organizar-agenda","Organizar os próximos horários"]]
 }
};
