// Only the build sees these definitions. The public page gets a short, fixed
// excerpt of the output or the available formats. No customer input is read.
import {editions} from './studio-offline-catalog-v1.mjs';
import {offlineDefinition} from './studio-offline-tools-v1.mjs';
import {offlineHelpers,runOffline} from './studio-offline-core-v1.mjs';

const benefits={
 'gerar-qr-code':'Do cartão à fachada, imprima o mesmo QR sem perder nitidez. Escolha as cores e exporte em SVG.',
 'criar-cartao-digital':'Mude seu contato uma vez e gere as três artes para publicar, enviar e imprimir.',
 'criar-pagina':'Troque o visual sem reescrever a página. Escolha entre três temas e guarde a versão em HTML.',
 'calcular-churrasco':'Se mais gente confirmar, a lista já está pronta. Compare pacotes, sobras e custo para três grupos.',
 'calcular-combustivel':'A rota mais curta sai mais barata? Compare combustível e pedágios na mesma conta.',
 'calcular-consumo-energia-eletrica':'Descubra o peso de cada aparelho na conta. Compare o consumo em kWh com três tarifas.',
 'calcular-consumo-gas':'Veja quanto cada aparelho consome por mês e a parte de cada um no custo do gás.',
 'calcular-custo-por-quilometro':'Compare meses de uso leve e intenso. Veja o peso dos custos fixos em cada quilômetro.',
 'calcular-desconto':'Qual promoção compensa levar? Compare preços finais de várias ofertas de uma vez.',
 'calcular-margem-lucro':'Descubra quanto sobra se o custo subir ou o preço mudar. Compare a margem por produto.',
 'calcular-porcentagem':'Cole sua lista uma vez e compare os valores com aumento e com desconto, lado a lado.',
 'calcular-preco-venda':'Balcão ou entrega? Veja quanto sobra por unidade em cada canal após taxas e descontos.',
 'calcular-quantidade-revestimento':'Leve a lista de caixas por ambiente, com a perda prevista e o custo de cada compra.',
 'comprimir-imagem':'Defina o limite em KB, processe várias fotos e veja quais ficaram dentro da meta.',
 'contar-palavras':'Compare duas versões do texto e encontre as palavras que você passou a repetir.',
 'converter-imagem':'Uma foto, três arquivos. Gere PNG, JPEG e WebP de uma vez para escolher onde usar cada um.',
 'converter-imagens-para-pdf':'Monte um álbum em A4 com uma foto por página. Ajuste margens, orientação e numeração.',
 'converter-unidades':'Converta uma lista de medidas de uma vez. Veja o que é exato e o que foi arredondado.',
 'cortar-imagem':'Acerte o enquadramento e gere recortes para o feed e os stories em uma única rodada.',
 'criar-carta-apresentacao':'Prepare três versões da carta e escolha a abordagem que combina com a vaga.',
 'criar-curriculo':'Saia com dois modelos de currículo e uma carta de apresentação no mesmo estilo.',
 'criar-proposta-comercial':'Envie sua proposta junto com dois anexos para definir o escopo e conferir a entrega.',
 'gerar-link-whatsapp':'Prepare links com uma mensagem por cliente. Você decide quais conversas abrir.',
 'gerar-listas':'Separe itens por grupo e leve uma lista para marcar o que já está feito.',
 'gerar-marca-dagua':'Assine uma coleção inteira de fotos e compare a posição e a transparência da marca.',
 'gerar-orcamento':'Faça uma versão detalhada e outra resumida com seus preços, validade e forma de pagamento.',
 'gerar-recibo':'Cole os pagamentos recebidos e prepare os recibos de uma vez, com a identidade do seu negócio.',
 'gerar-senha':'Gere várias senhas no aparelho e escolha o tamanho e os tipos de caracteres.',
 'organizar-lista-de-compras':'Veja onde cada item custa menos e quanto fica a cesta combinando lojas.',
 'organizar-tarefas':'Separe o urgente do importante. Veja a prioridade e a duração de cada tarefa na semana.',
 'organizar-texto':'Limpe uma coluna inteira de textos e confira o antes e o depois de cada linha.',
 'planejar-estudos':'Transforme a lista de assuntos em um calendário com as datas de cada revisão.',
 'redimensionar-imagem':'Uma foto em até seis tamanhos. Ajuste o fundo para preservar o enquadramento.',
 'gerar-codigo-de-barras':'Monte uma folha de etiquetas em sequência com legenda e conferência do dígito verificador.',
 'criar-calendario':'Marque suas datas uma vez e prepare os doze meses do ano em um só tema.',
 'criar-formulario':'Crie versões com respostas abertas e múltipla escolha e organize as respostas importadas.',
 'remover-fundo':'Use o pincel para corrigir o recorte à mão e suavizar as bordas da sua foto.',
 'editar-fotografia':'Ajuste luzes e sombras em cinco pontos e reaproveite a mesma curva em outras fotos.',
 'criar-colagem':'Combine de duas a nove fotos e gere versões quadrada e vertical com a mesma paleta.',
 'melhorar-resolucao':'Compare três formas de ampliar a foto e escolha a que preserva melhor o seu material.',
 'editar-imagens-em-lote':'Separe as fotos em dois grupos e gere JPEG e WebP em tamanhos diferentes, com relatório.',
 'comprimir-pdf':'Reduza vários PDFs e compare os tamanhos. O original fica quando já é menor.',
 'unir-pdfs':'Dê ordem aos documentos com um sumário e divisórias personalizadas entre os arquivos.',
 'separar-pdf':'Nomeie cada intervalo de páginas e baixe os PDFs separados em um único ZIP.',
 'editar-documento':'Transforme seu texto em um caderno editorial ou guia numerado com capa personalizada.',
 'criar-post':'Escreva uma vez e leve a arte quadrada, vertical e horizontal para publicar em três formatos.',
 'criar-panfleto':'Compare duas versões da arte e imprima dois panfletos por folha, com margens de segurança.',
 'criar-cartao-de-visita':'Prepare dez cartões por folha A4 com frente, verso e marcas para o corte.',
 'criar-banner':'Crie quatro tamanhos de banner com as mesmas cores e chamada, do site às redes sociais.',
 'criar-convite':'Leve o convite e a confirmação no mesmo estilo, prontos para imprimir em A4.',
 'criar-logotipo':'Use a marca em tamanhos diferentes e guarde os códigos das cores para as próximas artes.',
 'criar-etiquetas':'Cole os produtos e suas referências para montar uma folha de etiquetas personalizadas.',
 'criar-certificado':'Cole a lista de participantes e gere certificados com nome, data e carga horária de cada um.',
 'criar-anuncio':'Compare chamadas e formatos de anúncio sem precisar montar cada arte do zero.',
 'planejar-conteudo':'Distribua as publicações por data e canal e imprima o calendário do mês.',
 'criar-link-na-bio':'Organize seus links em três estilos e prepare cartões para compartilhar.',
 'criar-vitrine':'Use a mesma seleção de produtos na vitrine digital e no catálogo para impressão.',
 'criar-catalogo':'Apresente sua linha de produtos com capa personalizada, índice e páginas para imprimir.',
 'criar-cardapio':'Atualize os itens uma vez e gere o cardápio digital e a versão para imprimir.',
 'criar-portfolio':'Apresente cada projeto como estudo de caso e escolha o tema do seu portfólio.',
 'criar-pagina-evento':'Monte a página do evento e a programação impressa com os mesmos horários.',
 'criar-pagina-comercial':'Apresente seus serviços em uma página e leve uma versão para mostrar ao cliente.',
 'criar-pagina-recomendacoes':'Reúna suas indicações em listas e cartões com um visual consistente.',
 'organizar-agenda':'Compare os minutos agendados com sua capacidade diária e exporte os compromissos.',
 'gerenciar-clientes':'Descubra quem está há mais tempo sem atendimento e consulte o histórico por cliente.',
 'controlar-estoque':'Veja quantos dias o estoque cobre e quantas unidades comprar para repor cada produto.',
 'registrar-vendas':'Compare as vendas de cada produto mês a mês com quantidades, descontos e total líquido.',
 'gerenciar-despesas':'Descubra qual categoria ficou mais cara comparando as despesas mês a mês.',
 'controlar-receitas':'Compare quanto entrou de cada fonte e como os valores mudaram de um mês para outro.',
 'emitir-ordem-servico':'Prepare a ordem de serviço e o relatório para a entrega usando os mesmos dados.',
 'gerenciar-entregas':'Identifique pedidos em atraso e confira o tempo de cada entrega.',
 'controlar-fidelidade':'Crie cartões de selos para imprimir com as regras e recompensas do seu negócio.',
 'criar-pesquisa-satisfacao':'Transforme as notas de 1 a 5 em gráficos e veja a média por pergunta.',
 'planejar-orcamento-familiar':'Veja o efeito de uma mudança de renda ou de gastos na sua reserva ao longo dos meses.',
 'controlar-contas':'Veja o saldo previsto depois de cada entrada e vencimento, na ordem em que acontecem.',
 'registrar-despesas-veiculo':'Compare a manutenção e as outras despesas de cada veículo mês a mês.',
 'planejar-viagem':'Qual roteiro cabe no bolso? Compare as despesas do grupo e a divisão por viajante.',
 'organizar-evento':'Veja o que falta pagar e quais fornecedores ainda precisam confirmar, por data e horário.',
 'organizar-calendario-familiar':'Reúna os compromissos da casa e imprima uma agenda mensal com cores por pessoa.',
 'controlar-metas':'Compare duas medições para ver o que falta e estimar quando você alcança a meta.',
 'assistente-escrita':'Adapte o mesmo conteúdo a diferentes formatos de texto com modelos editáveis.',
 'revisar-texto':'Coloque o original e a revisão lado a lado para conferir mudanças e ajustes de pontuação.',
 'resumir-documento':'Compare três versões do resumo e escolha quanto detalhe manter.',
 'gerar-descricao-comercial':'Use as características do produto para montar descrições adaptadas a cada canal.',
 'criar-legenda':'Compare variações de tom para a mesma publicação e escolha a que fala com seu público.',
 'assistente-atendimento':'Guarde respostas editáveis para situações diferentes, do primeiro contato ao retorno.',
 'traduzir-texto':'Monte seu próprio glossário por área e identifique traduções diferentes do mesmo termo.',
 'assistente-planejamento':'Organize o que fazer e quando entregar em um plano de ação com cronograma.',
 'gerar-imagem':'Personalize uma série de três artes vetoriais com as suas cores e assinatura.',
 'assistente-produtividade':'Reúna as prioridades da semana e prepare uma revisão para acompanhar o que avançou.',
 'explorar-produtos-digitais':'Organize o lançamento da sua coleção com materiais editáveis para cada etapa.',
 'baixar-modelos-documentos':'Prepare a pauta e registre decisões e próximos passos com modelos de reunião.',
 'baixar-artes-digitais':'Escolha duas cores e leve uma série de três artes vetoriais para usar em conjunto.',
 'baixar-planilhas':'Gere três planilhas com fórmulas para acompanhar estoque, caixa e vendas.',
 'materiais-educativos':'Monte uma lista com dez desafios de matemática e guarde o gabarito separado.',
 'servicos-remotos':'Mostre seus trabalhos e apresente uma proposta de serviço com o mesmo visual.',
 'trabalhos-pontuais':'Saiba a quem dar retorno, em que data e qual o valor de cada proposta em aberto.',
 'contribuicoes-remuneradas':'Confira o valor combinado, o que já recebeu e quais comprovantes ainda faltam.',
 'indicacoes-comerciais':'Transforme sua recomendação em artes com diferentes chamadas e tamanhos para as redes.',
 'prosperidade-coletiva':'Veja quanto do saldo do mês cabe em cada meta e quanto ainda falta para chegar lá.',
 'dividir-conta':'Separe o que cada um consumiu, divida os itens em comum e inclua o serviço.',
 'comparar-embalagens':'Descubra qual combinação cobre a quantidade desejada com menor gasto e veja a sobra.',
 'ajustar-receita':'Calcule quanto cada ingrediente custa na receita e por porção usando o preço do pacote.',
 'regra-de-tres':'Resolva uma lista de proporções e confira o cálculo e a precisão de cada resposta.',
 'calcular-valor-hora':'Compare o que sobra no mês com diferentes preços, custos e horas faturadas.',
 'calcular-ponto-equilibrio':'Veja quantas unidades cobrem os custos e quantas precisa vender para chegar à meta.',
 'ratear-desconto':'Divida o desconto entre os itens de cada pedido e confira os centavos no valor final.',
 'contar-dias':'Compare vários períodos de uma vez, separando os dias de semana dos fins de semana.',
 'calcular-prazo':'Aplique dias de trabalho e exceções por tarefa e veja todos os vencimentos em uma lista.',
 'somar-horas':'Some as horas de cada projeto com as pausas já descontadas e confira a folha por dia.',
 'calcular-idade':'Organize aniversários por grupo e veja a idade que cada pessoa vai completar.',
 'criar-contato-vcf':'Transforme uma lista em contatos para importar de uma vez na agenda do celular.',
 'criar-evento-ics':'Monte vários eventos com frequência e lembretes para importar no seu calendário.',
 'extrair-paleta':'Crie variações de cada cor e confira qual texto, branco ou preto, dá mais contraste.',
 'verificar-contraste':'Confira as combinações da sua marca e compare cada uma com a cor sugerida.',
 'gerar-link-utm':'Crie os links de uma campanha em lote, separados por origem e canal.',
 'remover-duplicados':'Revise as repetições linha por linha antes de ficar com a lista final.',
 'comparar-listas':'Cruze duas listas pela mesma chave e veja o que confere e o que precisa de revisão.'
};

export function previewFor(slug){
 const edition=editions.get(slug),table=offlineDefinition(slug);
 const benefit=benefits[slug];
 if(!benefit||!!table===!!edition)throw Error('STUDIO_PREVIEW_MISSING '+slug);
 const labels=edition?edition.fields.map(f=>f[0]):[...table.fields,...table.options.map(o=>o[0])];
 const fields=[...new Set(labels.flatMap(s=>s.split('|')).map(s=>s.trim()).filter(Boolean))];
 if(edition){
  const {recipe,fields:inputs}=edition;
  const formats=recipe.sizes?.map(([w,h])=>w+' × '+h+' px')||recipe.models?.map(row=>row[0])||
   inputs.find(f=>f[2]==='select')?.[1];
  return {benefit,fields,formats:Array.isArray(formats)?formats:[],note:edition.note};
 }
 const options=table.options.map(o=>o[1]);
 if(slug==='prosperidade-coletiva')options.splice(0,2,'2100','1850');
 if(slug==='calcular-consumo-gas')options[1]='120';
 const {headers,rows}=runOffline(table,table.sample,options,offlineHelpers());
 // Suppress contact details and links, including invented ones.
 const subset=headers.map((_,i)=>i).filter(i=>!/(telefone|e-mail|link|mensagem)/i.test(headers[i]));
 const columns=subset.length>3?[subset[0],...subset.slice(-2)]:subset;
 const project=r=>columns.map(i=>String(r[i]));
 return {benefit,fields,headers:project(headers),rows:rows.slice(0,3).map(project),note:table.note};
}
