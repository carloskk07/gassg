// Candidate registry of exact product-specific fulfillment contracts, not offers or grants.
// Keep this server-local registry independent of browser modules; CI verifies profile coverage.
const sectors=Object.freeze(["restaurante","confeitaria","barbearia","laboratorio-protese","oficina","comercio","eventos","fotografia","artesanato","jardinagem","limpeza","reforma","educacao","rural","loja-online","assistencia","grafica","estetica-auto","entregas","freelancer","padaria","pizzaria","lancheria","sorveteria","floricultura","petshop","banho-tosa","salao-beleza","manicure","costura","marcenaria","serralheria","eletricista","encanador","pintor","vidracaria","hotelaria","turismo","locacao","transportadora","mudancas","estacionamento","lavanderia","papelaria","produtor-conteudo","marketing","associacao","feirante","reparos-celular","personalizados"]);
const kinds=Object.freeze([
 Object.freeze({kind:'suite',prefix:'studio_suite',resourcePrefix:'suite',unit:'package',maxUnits:1,deliverables:Object.freeze(['marketing ZIP','customer ZIP','internal ZIP','operations ZIP','HTML guide'])}),
 Object.freeze({kind:'planner',prefix:'studio_planner',resourcePrefix:'planner',unit:'package',maxUnits:1,deliverables:Object.freeze(['planning HTML','planning CSV','integrity manifest'])}),
 Object.freeze({kind:'campaign',prefix:'studio_campaign',resourcePrefix:'campaign',unit:'package',maxUnits:1,deliverables:Object.freeze(['3 SVG','3 PNG','printable HTML','caption JSON','integrity manifest'])})
]);
export const STUDIO_SECTOR_DELIVERY_SPECS=Object.freeze(sectors.flatMap(sector=>kinds.map(k=>Object.freeze({productKey:k.prefix+'_'+sector.replaceAll('-','_'),resource:k.resourcePrefix+':'+sector,unit:k.unit,maxUnits:k.maxUnits,version:'v1',kind:k.kind,sector,deliverables:k.deliverables}))));
// Offline tools have one immutable ZIP per order. The earlier seven metered
// micro-delivery contracts are separate and are not enabled by this registry.
export const STUDIO_OFFLINE_PACKAGES=Object.freeze([
 ["dividir-conta","Fechamento por pessoa","Some pedidos individuais e divida itens compartilhados. Cada centavo fica atribuído a uma pessoa."],
 ["comparar-embalagens","Comparador de marcas","Calcule quantas embalagens inteiras comprar para o mesmo volume e compare preço e sobra."],
 ["ajustar-receita","Ficha técnica de receitas","Calcule o custo de cada ingrediente usado e o custo por porção de várias receitas."],
 ["regra-de-tres","Caderno de proporções","Prepare uma folha de exercícios de regra de três direta e inversa e confira os passos no gabarito."],
 ["calcular-valor-hora","Ocupação e remuneração","Compare horas disponíveis e ocupação para estimar receita, custos e remuneração mensal."],
 ["calcular-ponto-equilibrio","Metas por produto","Confira as unidades necessárias para cobrir custos e alcançar o resultado desejado."],
 ["ratear-desconto","Descontos por pedido","Distribua cada desconto entre itens pelo maior resto e exporte todos os pedidos em uma planilha."],
 ["contar-dias","Relatório de intervalos","Filtre períodos por grupo e por faixa de datas. Compare dias corridos, de semana e de fim de semana."],
 ["calcular-prazo","Agenda de prazos","Calcule várias datas de conclusão, selecione dias úteis e informe as exceções de cada calendário."],
 ["somar-horas","Folha de horas por projeto","Registre intervalos com pausas e viradas de dia e confira os totais por projeto e mês."],
 ["calcular-idade","Aniversários em grupo","Monte uma agenda anual por grupo com a idade de cada aniversariante e a opção para 29 de fevereiro."],
 ["criar-contato-vcf","Agenda de contatos","Valide e reúna contatos em um único arquivo vCard para importar na agenda."],
 ["criar-evento-ics","Calendário de eventos","Crie um arquivo de calendário com vários eventos, repetições e lembretes."],
 ["extrair-paleta","Guia de cores da marca","Gere paletas alternativas, amostras e sugestões de uso para cada cor da sua marca."],
 ["verificar-contraste","Relatório de contraste","Compare as combinações de texto e fundo, veja a relação de contraste e obtenha variações com maior contraste."],
 ["gerar-link-utm","Links de campanha","Monte links por origem, mídia e campanha mantendo os demais parâmetros e o destino original."],
 ["remover-duplicados","Revisão de duplicidades","Escolha as colunas que identificam uma linha, revise as repetições e baixe os registros únicos."],
 ["comparar-listas","Conciliação de listas","Cruze até dez listas por chave e grupo. Descubra onde um registro falta ou aparece com dados diferentes."],
 ["calcular-margem-lucro","Margem e sensibilidade","Teste variações de preço, custo e taxas de cada produto e veja como a margem muda."],
 ["calcular-porcentagem","Cenários percentuais","Compare acréscimos e reduções em uma só tabela com os valores antes e depois."],
 ["calcular-quantidade-revestimento","Compras por ambiente","Planeje áreas, perdas e caixas inteiras por ambiente e some o custo da compra."],
 ["gerar-link-whatsapp","Links de atendimento","Prepare links com mensagens diferentes para cada contato. Confira tudo antes de compartilhar."],
 ["organizar-lista-de-compras","Preços por loja","Compare cestas equivalentes, descubra ofertas por produto e identifique lojas com itens em falta."],
 ["organizar-tarefas","Matriz semanal","Separe tarefas entre prioridades por urgência e importância e organize o tempo da semana."],
 ["planejar-estudos","Calendário de revisões","Distribua revisões por assunto e data com intervalos ajustáveis e uma folha para impressão."],
 ["gerenciar-despesas","Despesas por categoria","Compare as despesas mensais de cada categoria e identifique as maiores variações."],
 ["controlar-receitas","Receitas por origem","Acompanhe entradas por origem e mês, com variação em relação ao mês anterior."],
 ["registrar-vendas","Vendas por item","Compare quantidades, descontos e receita de vendas por produto e período."],
 ["controlar-estoque","Giro e reposição","Calcule giro, cobertura e necessidade de reposição conforme consumo, prazo e estoque de segurança."],
 ["controlar-contas","Calendário de contas","Ordene entradas e vencimentos, acompanhe o saldo projetado e imprima a agenda."],
 ["calcular-churrasco","Churrasco em três cenários","Monte a lista de compras por ingrediente para três tamanhos de grupo e compare gastos antes de imprimir."],
 ["calcular-combustivel","Rotas e combustível","Compare rotas, preços por litro, consumo e pedágios em um relatório para impressão."],
 ["calcular-consumo-energia-eletrica","Equipamentos e tarifas","Compare o gasto mensal de cada equipamento e o impacto de três tarifas por kWh."],
 ["calcular-consumo-gas","Consumo de gás por aparelho","Estime os quilos consumidos e o custo mensal de cada aparelho com base no uso informado."],
 ["calcular-custo-por-quilometro","Custo por quilômetro","Compare despesas fixas e variáveis, gasto mensal e custo por quilômetro em cenários de uso do veículo."],
 ["contar-palavras","Frequência de palavras","Compare a presença e frequência de palavras em duas a dez versões de um texto."],
 ["converter-unidades","Tabela de conversão de medidas","Converta lotes de comprimentos, massas, volumes, áreas e tempos. Identifique resultados exatos e arredondados."],
 ["gerar-listas","Listas para a rotina","Crie listas de compras, inventário ou tarefas com agrupamento e exportação em planilha."],
 ["organizar-texto","Regras para textos em lote","Aplique uma sequência de regras a várias linhas de texto e compare o original com a versão organizada."],
 ["gerenciar-clientes","Histórico de atendimento","Reúna o histórico de cada cliente, separe por segmento e descubra quem está há mais tempo sem atendimento."],
 ["gerenciar-entregas","Prazos de entrega","Confira pedidos em aberto, tempo de atendimento e atrasos por entrega."],
 ["planejar-orcamento-familiar","Cenários de orçamento familiar","Compare cenários de entradas e despesas recorrentes e acompanhe a reserva mês a mês."],
 ["registrar-despesas-veiculo","Custos por veículo","Agrupe despesas por veículo e mês, separe manutenção e acompanhe quilometragem e revisões."],
 ["planejar-viagem","Comparativo de roteiros","Detalhe despesas individuais e compartilhadas e compare o total por viajante em cada roteiro."],
 ["organizar-evento","Cronograma de fornecedores","Organize horários, pagamentos, pendências e confirmações dos fornecedores de cada evento."],
 ["controlar-metas","Evolução de metas","Registre o avanço de cada meta e projete a data de conclusão conforme o ritmo observado."],
 ["traduzir-texto","Glossário bilíngue","Organize termos e suas traduções por área e idioma. Localize divergências e exporte seu glossário pessoal."],
 ["trabalhos-pontuais","Candidaturas e propostas","Organize contatos, valores propostos, etapas e datas de retorno das oportunidades."],
 ["contribuicoes-remuneradas","Entregas e comprovantes","Associe entregas aos códigos dos comprovantes e confira o que ainda falta registrar ou receber."],
 ["prosperidade-coletiva","Orçamento e metas pessoais","Distribua o saldo disponível entre metas de acordo com prioridades e acompanhe quanto falta para cada uma."]
].map(([slug,title,description])=>Object.freeze({
 productKey:'studio_micro_'+slug.replaceAll('-','_'),resource:'offline:'+slug,
 unit:'package',maxUnits:1,version:'v1',kind:'extra',sector:slug,title,description,
 deliverables:Object.freeze(['offline HTML','integrity manifest'])
})));
const all=[...STUDIO_SECTOR_DELIVERY_SPECS,...STUDIO_OFFLINE_PACKAGES];
const index=new Map(all.map(s=>[s.productKey,s]));
if(index.size!==all.length)throw Error('DUPLICATE_STUDIO_PRODUCT');
export function studioSectorDeliverySpec(productKey){return index.get(productKey)||null;}
