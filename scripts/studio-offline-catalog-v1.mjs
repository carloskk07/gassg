import {publish,paperwork,printBatch,schedule} from './studio-offline-publishing-v1.mjs';
import {vector,qr,labels,stationery} from './studio-offline-design-v1.mjs';
import {pricing,passwords,agenda,survey,workbook,examine,exercises} from './studio-offline-analysis-v1.mjs';
import {photos} from './studio-offline-photos-v1.mjs';
import {pdf} from './studio-offline-pdf-v1.mjs';
export const editions=new Map();
const use=(key,make,fields,note,recipe={},asset,action)=>{
 if(editions.has(key))throw Error('DUPLICATE_EDITION');
 editions.set(key,{make,fields,note,recipe,asset,action});
};
const color=['Cor de destaque','#125648','color'],secondary=['Cor complementar','#ffc46a','color'];
const brand=['Identificação','Ateliê Horizonte'];
const area=(label,sample)=>[label,sample,'area'];
const options=(label,...items)=>[label,items,'select'];
const fixed=(k,v)=>[k,v,'fixed'];
const grid='Uma linha por registro. Use | ou cole colunas de uma planilha, sem cabeçalho. ';
const date='Datas em dia/mês/ano. ';
const currency='Use vírgula nos decimais, sem separador de milhar. ';
use('gerar-qr-code',qr,[['Texto ou endereço','https://tamao.com.br/'],['Módulos','#103f37','color'],['Fundo','#ffffff','color'],fixed('Margem em módulos','4')],'Gere um SVG escalável com área livre e alto contraste. Verifique a leitura em outro aparelho antes de produzir materiais.',{},'qr');
use('calcular-desconto',pricing,[area('Promoção | Preço | Quantidade | Desconto (%)','Combo A | 19,90 | 3 | 10\nCombo B | 18,50 | 3 | 5')],grid+currency+'O desconto é aplicado e arredondado por unidade.');
use('calcular-preco-venda',pricing,[area('Canal | Preço | Custo unitário | Desconto (%) | Taxa (%)','Balcão | 32 | 18,50 | 5 | 0\nEntrega | 35 | 18,50 | 0 | 12')],grid+currency+'A taxa incide sobre a venda com desconto. Compare a margem por unidade.',{sale:true});
use('gerar-senha',passwords,[fixed('Quantidade','10'),fixed('Caracteres por senha','20'),options('Política','Com símbolos','Letras e números')],'Senhas aleatórias de 16 a 96 caracteres. O download em texto aberto exige cuidado. Evite aparelhos compartilhados.',{},undefined,'Gerar senhas');
use('gerar-codigo-de-barras',labels,[['Início da sequência','789123456789'],fixed('Quantidade','6'),['Legenda','Linha natural']],'Informe 12 dígitos ou um EAN-13 completo. O cálculo valida o dígito final. Use uma faixa atribuída à sua empresa. Imprima o HTML em escala real.');
use('organizar-agenda',agenda,[fixed('Capacidade diária em minutos','480'),area('Dia | Início | Fim | Atividade','05/03/2027 | 08:30 | 09:45 | Reunião\n05/03/2027 | 13:20 | 14:50 | Planejamento')],grid+date+'Use horários de 00:00 a 23:59. Reserve intervalos sem sobreposição.');
use('criar-formulario',survey,[['Título','Preferências de atendimento'],area('Pergunta | Resposta','Turno preferido | Manhã\nTurno preferido | Tarde\nTurno preferido | Manhã')],grid+'Crie versões para resposta aberta e múltipla escolha. As opções vêm das respostas importadas.');
use('criar-pesquisa-satisfacao',survey,[['Pesquisa','Experiência na loja'],area('Pergunta | Nota de 1 a 5','Agilidade | 5\nAgilidade | 4\nQualidade | 5')],grid+'As notas geram médias e gráficos por pergunta.',{rating:true});
use('revisar-texto',examine,[area('Versão anterior','A feira  abre cedo. A a entrada é livre .'),area('Versão revisada','A feira abre às oito. A entrada é livre.')],'O comparativo considera palavras e sinais de pontuação. O relatório confere espaços, duplicações e extensão das frases.',{compare:true});
use('resumir-documento',examine,[area('Texto com pelo menos três frases','A feira começa sábado. O espaço da feira fica no centro. A entrada é livre. A oficina de sábado acontece pela manhã. As inscrições terminam na sexta.')],'Compare seleções de aproximadamente 15%, 40% e 70% das frases. O método prioriza palavras recorrentes e preserva a ordem do texto.');
use('baixar-planilhas',workbook,[fixed('Linhas por planilha','60')],'Gere três CSVs com fórmulas para estoque, caixa e vendas. Use um editor de planilhas que interprete fórmulas em CSV.');
use('materiais-educativos',exercises,[fixed('Valor inicial','6'),['Nome da atividade','Matemática no bairro']],'Dez problemas de multiplicação, divisão e subtração com gabarito separado.');
const calendar=(id,group,sample,recipe={})=>use(id,schedule,[['Título',recipe.year?'Calendário do ano':'Planejamento de março'],fixed(recipe.year?'Ano':'Ano e mês',recipe.year?'2027':'2027-03'),area('Data | '+group+' | Descrição',sample),options('Tema','Jardim','Oceano','Terracota')],grid+date+'Escolha o período das linhas importadas.',{group,...recipe});
calendar('criar-calendario','Categoria','02/03/2027 | Escola | Início das aulas\n21/06/2027 | Lazer | Passeio',{year:true});
calendar('planejar-conteudo','Canal','03/03/2027 | Reels | Bastidores\n05/03/2027 | E-mail | Novidades',{editorial:true});
calendar('organizar-calendario-familiar','Pessoa','02/03/2027 | Bia | Música\n10/03/2027 | Caio | Natação');
const batch=(id,cols,sample,render,props)=>use(id,printBatch,[brand,['Rodapé','São Gabriel · RS'],area(cols.join(' | '),sample),color],grid+(props.date?date:'')+(props.price?currency:'')+'Revise antes de imprimir ou entregar.',{cols,render,...props});
batch('gerar-recibo',['Pagador','Descrição','Valor (R$)','Data'], 'Cliente A | Revisão de peças | 56,90 | 05/03/2027\nCliente B | Restauração | 70 | 06/03/2027',['Recibo de pagamento','Recebi de {0} o pagamento referente a {1}.','Data de recebimento · {3}'],{single:true,sign:true,price:true,date:3});
batch('criar-etiquetas',['Produto','Referência','Descrição'],'Sabonete | S01 | Lavanda\nLoção | L02 | Neutra',['{0}','{2}','Referência · {1}'],{});
batch('criar-certificado',['Participante','Atividade','Conclusão','Carga horária'],'Participante A | Oficina de cerâmica | 04/03/2027 | 4 horas\nParticipante B | Oficina de cerâmica | 04/03/2027 | 4 horas',['Certificado de participação','Certificamos a participação de {0} em {1}, com carga horária de {3}.','Conclusão · {2}'],{full:true,sign:true,single:true,date:2});
batch('controlar-fidelidade',['Benefício','Espaços','Regra'],'Uma sobremesa | 8 | A cada almoço, um selo\nCafé especial | 6 | Um selo por visita',['{0}','Complete {1} espaços','{2}'],{stamps:true});
const publication=(id,eyebrow,labels,example,extra,name,more={})=>{
 const fields=labels.split('|');
 use(id,publish,[['Título',eyebrow],brand,['Apresentação','Trabalho autoral com produção em pequena escala.'],area(fields.join(' | '),example),color,options('Tema','Editorial','Mosaico','Essencial')],grid+'A apresentação pode ser salva em HTML e impressa. Links precisam começar com https://.',{eyebrow,fields,extra,name,...more});
};
publication('criar-pagina','Página de apresentação','Seção|Texto|Link','Sobre nós | Conheça nossa coleção | https://tamao.com.br/\nAtendimento | Veja horários | https://tamao.com.br/#contact','Apresentação resumida','resumo',{grid:true});
publication('criar-link-na-bio','Meus links','Nome|Descrição|Link','Portfólio | Trabalhos recentes | https://tamao.com.br/\nContato | Fale conosco | https://tamao.com.br/#contact','Diretório','diretorio',{cards:true});
publication('criar-vitrine','Vitrine','Produto|Preço|Detalhes|Link','Caneca | R$ 38,00 | Cerâmica azul | https://tamao.com.br/','Catálogo impresso','catalogo',{cards:true,order:[2,1]});
publication('criar-catalogo','Catálogo','Produto|Código|Descrição|Preço','Copo | C01 | Vidro | R$ 12,00\nJarra | J01 | Vidro | R$ 46,00','Tabela de preços','precos',{index:true,size:4,order:[1,3]});
publication('criar-cardapio','Cardápio','Prato|Ingredientes|Preço','Almoço da casa | Arroz, feijão e legumes | R$ 26,00\nSuco | Uva ou laranja | R$ 9,00','Menu para impressão','menu',{grid:true});
publication('criar-portfolio','Portfólio','Projeto|Desafio|Solução|Resultado','Mostra local | Explicar o processo | Montar guia ilustrado | Visitas guiadas em três turmas','Apresentação de resultados','resultados',{size:1,order:[3,2],cards:true});
publication('criar-pagina-evento','Programa do evento','Atividade|Horário|Local|Responsável','Recepção | 08:30 | Entrada | Equipe\nOficina | 09:00 | Sala 2 | Artesãos','Programação de bolso','programacao',{order:[1,2]});
publication('criar-pagina-comercial','Serviços profissionais','Serviço|Setor|Escopo|Prazo','Manutenção | Comércio | Revisão completa | Dois dias\nConsultoria | Educação | Avaliação de demanda | Uma semana','Apresentação por serviço','servicos',{cards:true,grid:true});
publication('criar-pagina-recomendacoes','Recomendações','Nome|Motivo|Link','Guia local | Ferramentas para a rotina | https://tamao.com.br/ferramentas/','Lista de referências','referencias',{cards:true,index:true});
publication('emitir-ordem-servico','Ordem de serviço','Ordem|Cliente|Serviço|Situação|Valor','OS-017 | Cliente A | Ajuste | Em andamento | R$ 40,00\nOS-018 | Cliente B | Revisão | Pronta | R$ 72,00','Relatório de serviços','relatorio',{cards:true,order:[2,3,4],size:2});
publication('assistente-planejamento','Plano de ação','Etapa|Responsável|Prazo|Entregável','Pesquisa | Equipe A | Semana 1 | Definir público\nLançamento | Equipe B | Semana 2 | Publicar campanha','Cronograma','cronograma',{order:[2,1,3]});
publication('assistente-produtividade','Prioridades da semana','Tarefa|Prioridade|Resultado|Próximo passo','Rever estoque | Alta | Inventário conferido | Pedir itens em falta\nAtualizar agenda | Média | Horários revisados | Confirmar reservas','Revisão semanal','revisao',{order:[2,3]});
publication('servicos-remotos','Serviços remotos','Trabalho|Método|Prazo|Investimento|Link','Identidade visual | Entrevista e duas revisões | Dez dias | R$ 560,00 | https://tamao.com.br/','Proposta comercial','proposta',{order:[1,2,3],cards:true,sign:'Aceite do cliente'});
const docs=(id,who,topic,body,closing,models,recipe={})=>use(id,paperwork,[['Autor ou empresa','Estúdio do Sul'],['Destinatário ou contexto',who],['Assunto',topic],area('Conteúdo · um parágrafo por linha',body),area('Encerramento ou condições',closing),color,options('Estilo','Clássico','Contemporâneo','Destaque')],'Preencha os textos comuns e personalize os modelos em TXT antes de usar. O HTML serve para impressão.',{models,...recipe});
docs('criar-carta-apresentacao','Equipe de seleção','Candidatura à vaga de atendimento','Tenho experiência no atendimento ao público e na organização da agenda.','Estou à disposição para conversar.',[
 ['Carta de apresentação','Prezada equipe, gostaria de apresentar minha experiência para a oportunidade anunciada.','Disponibilidade'],
 ['Apresentação direta','Como posso contribuir com a equipe','Próximo contato'],
 ['Mensagem de interesse','Escrevo para demonstrar interesse e compartilhar parte da minha trajetória.','Agradeço a atenção']],{letter:true});
docs('criar-curriculo','Nome e contato profissional','Atendimento ao público','Experiência • Atendimento e suporte\nFormação • Curso técnico\nHabilidades • Organização e comunicação','Disponibilidade para entrevista no período da tarde.',[
 ['Currículo profissional','Perfil, formação e experiência','Contato'],
 ['Currículo por competências','Principais qualificações','Disponibilidade'],
 ['Carta de apresentação','Prezada equipe, apresento meu perfil para a oportunidade. Destaco os seguintes pontos da minha trajetória.','Agradeço a consideração']]);
docs('criar-proposta-comercial','Cliente A','Projeto de identidade visual','Entrevista inicial\nDuas opções de identidade\nArquivos para impressão e redes sociais','Entrega em 20 dias após aprovação. Investimento de R$ 800,00.',[
 ['Proposta comercial','Objetivo e entregas previstas','Prazo e investimento'],
 ['Anexo de escopo','Itens para conferência do contratante','Critérios de conclusão'],
 ['Anexo de entrega','Material a conferir na entrega final','Observações para o aceite']]);
docs('gerar-orcamento','Cliente A','Reforma de mobiliário','2 cadeiras × R$ 90,00\n1 mesa × R$ 180,00','Total de R$ 360,00. Validade de sete dias. Pagamento na entrega.',[
 ['Orçamento detalhado','Itens, quantidades e valores informados','Total e condições'],
 ['Resumo de orçamento','Serviços contemplados','Validade e forma de pagamento']]);
docs('editar-documento','Edição de março','Caderno de processos','Uma introdução ao tema.\nEtapas de trabalho.\nComo revisar os resultados.','Referências da equipe.',[
 ['Caderno editorial','Apresentação','Notas finais'],['Guia numerado','Roteiro de leitura','Referências']],{cover:true});
docs('assistente-escrita','Leitores da comunidade','Oficinas no bairro','A primeira turma começa em abril.\nAs inscrições podem ser feitas até março.','Consulte o calendário completo.',[
 ['Comunicado','O que muda e a partir de quando','Onde saber mais'],['Guia prático','Como participar, passo a passo','Ao terminar'],['Artigo de opinião','Por que vale a pena discutir este tema','Uma proposta para a comunidade']]);
docs('gerar-descricao-comercial','Cerâmica artesanal','Caneca terracota','Capacidade de 280 ml\nEsmalte acetinado\nProdução em pequenos lotes','Consulte cores e prazos antes da encomenda.',[
 ['Descrição para a loja','Conheça a peça e seus detalhes','Antes da compra'],['Ficha para marketplace','Características do produto','Disponibilidade e envio'],['Apresentação pelo WhatsApp','Olá! Separei as informações que você pediu.','Quer escolher uma opção?']]);
docs('criar-legenda','Série de bastidores','Da ideia à primeira peça','Hoje abrimos o ateliê para mostrar uma etapa da criação.','Qual etapa você gostaria de conhecer?',[
 ['Instagram · conversa','Venha acompanhar os bastidores com a gente!','Conte nos comentários'],['LinkedIn · profissional','Uma observação da nossa prática diária','Para refletir'],['Vídeo curto · curiosidade','Já imaginou como isso acontece?','Participe']]);
docs('assistente-atendimento','Cliente','Prazo do pedido','Vou conferir o andamento com a equipe e registrar o próximo passo.','Retorno por este canal no horário combinado.',[
 ['Primeiro atendimento','Olá! Obrigado pelo contato. Recebi sua solicitação.','Como vamos seguir'],['Acompanhamento','Olá! Retomo nossa conversa para atualizar você.','Próximo retorno'],['Tratamento de atraso','Sinto pelo transtorno. Vamos verificar o que houve com o seu pedido.','Compromisso de retorno']],{letter:true});
docs('explorar-produtos-digitais','Comércio local','Lançamento de coleção','Identificar público\nSelecionar peças\nPreparar campanha','Revisar os resultados em sete dias.',[
 ['Guia de lançamento','Público e proposta','Verificação final'],['Lista de produção','Tarefas para a equipe','O que falta conferir'],['Caderno de campanha','Temas para comunicar ao público','Como avaliar o retorno']]);
docs('baixar-modelos-documentos','Equipe de projeto','Reunião de planejamento','Participantes da reunião\nAjustes de cronograma\nDecisões da equipe','Revisão na próxima reunião.',[
 ['Pauta de reunião','Pontos para discussão','Tempo e próximos passos'],['Ata de decisões','Registro da reunião','Responsáveis e prazos'],['Memória de acompanhamento','Itens para conferência','Próxima revisão']]);
const art=(id,title,detail,cta,sizes,opts={})=>use(id,vector,[['Título',title],['Detalhe',detail],['Chamada ou assinatura',cta],color,secondary],'Escolha as duas cores e baixe as artes vetoriais em SVG. Cada forma e texto pode ser editado no seu editor vetorial.',{sizes,styles:['orb','fold','wave'],...opts});
const social=[[1080,1080],[1080,1920],[1920,1080]];
art('criar-cartao-digital','Lia Silva','Artesã · São Gabriel','Contato pelo ateliê',[[1080,1080],[1080,1920],[1063,591]]);
art('criar-post','Lançamento','Nova coleção de verão','Veja a coleção',social);
art('criar-banner','Semana do ateliê','De quarta a sábado','Visite a loja',[[1600,480],[1200,628],[1080,1350],[1920,1080]]);
art('criar-logotipo','Horizonte','Cerâmica','Oficina',[[1200,1200],[1600,800],[900,900]],{logo:true});
art('criar-anuncio','Oficina aberta','Aulas de cerâmica','Escolha sua turma',social,{actions:['{acao}','Comece hoje · {acao}','Último passo · {acao}']});
art('gerar-imagem','Dunas','Coleção de formas','Nº 01',[[1500,1500],[1500,1500],[1500,1500]]);
art('baixar-artes-digitais','Entrelinhas','Série de estudos gráficos','Edição de março',[[1800,2400],[1800,2400],[1800,2400]],{styles:['wave','orb','fold']});
art('indicacoes-comerciais','Conheça o ateliê','Produção independente','Veja minha indicação',social,{actions:['{acao}','Minha sugestão · {acao}','Compartilhe · {acao}']});
const paper=(id,props,body)=>use(id,stationery,[brand,['Destaque','Coleção de verão'],['Mensagem',body],['Contato','Atendimento no ateliê'],color],'Baixe as folhas HTML e imprima em papel A4 com escala de 100%. Desative cabeçalho, rodapé e margens automáticas. Faça uma prova antes da tiragem.',props);
paper('criar-panfleto',{names:['panfleto-claro','panfleto-colorido'],copies:2,n:1,height:135,pad:10,pt:16},'Visite nossa exposição de peças artesanais.');
paper('criar-cartao-de-visita',{names:['frente','verso'],business:true,copies:10,n:2,height:50,pad:5,pt:9},'Cerâmica artesanal');
paper('criar-convite',{names:['convites','confirmacoes'],invite:true,copies:4,n:2,height:132,pad:7,pt:11},'15 de março, às 18h · Salão principal');
const img=['Imagens',null,'image'],pdfs=['Documentos PDF',null,'pdf'];
const photo=(id,mode,extra,note)=>use(id,photos,[img,...extra],note+' Selecione JPEG, PNG ou WebP. Até 16 megapixels por imagem e 48 por lote.',{mode});
photo('comprimir-imagem','compress',[fixed('Meta por imagem em KB','200'),options('Saída','JPEG','WebP')],'Ajusta qualidade e depois reduz dimensões. O relatório sinaliza metas não atingidas. JPEG usa fundo branco.');
photo('converter-imagem','convert',[fixed('Qualidade JPEG e WebP (%)','90')],'Cada imagem gera PNG, WebP e JPEG com fundo branco.');
photo('cortar-imagem','crop',[fixed('Recortes','1080x1080,1080x1350,1080x1920'),fixed('Posição horizontal em %','50'),fixed('Posição vertical em %','50')],'Informe tamanhos separados por vírgula. Ajuste o ponto de corte de 0 (esquerda ou topo) a 100 (direita ou base).');
photo('gerar-marca-dagua','mark',[['Marca','Ateliê Horizonte'],area('Posição | Opacidade (%)','base | 65\ncentro | 25'),['Cor da marca','#ffffff','color']],'Crie perfis com topo, centro ou base e uma opacidade de 1 a 100.');
photo('redimensionar-imagem','resize',[fixed('Dimensões','1080x1080,1200x628,1080x1920'),['Fundo','#ffffff','color']],'Ajuste sem cortar ou distorcer. Informe até seis tamanhos separados por vírgula.');
photo('remover-fundo','mask',[fixed('Raio inicial do pincel','36'),fixed('Suavidade da borda (%)','35')],'Abra uma foto para recortar à mão. Para edição precisa o lado maior terá até 3.200 px. Ajuste a borda de 0 a 99%.');
photo('editar-fotografia','tone',[fixed('Curva de tons','0,52,132,210,255')],'Defina a saída de preto, sombras, meios-tons, luzes e branco de 0 a 255. Cole os cinco valores do perfil salvo para reutilizá-lo.');
photo('criar-colagem','collage',[fixed('Largura em pixels','2400'),fixed('Espaçamento','20'),color],'Escolha de duas a nove fotos para gerar composições quadrada e vertical.');
photo('melhorar-resolucao','up',[fixed('Ampliação (2 ou 3)','2')],'Compare vizinho mais próximo, suavização e nitidez. O resultado também deve respeitar o limite de pixels. A ampliação não recupera detalhes perdidos.');
photo('editar-imagens-em-lote','batch',[fixed('Quantidade no grupo A','1'),fixed('Grupo A · JPEG','1080x1080'),fixed('Restante · WebP','1200x628')],'O grupo A recebe as primeiras imagens na ordem do seletor. Confira os nomes e dimensões no relatório.');
const pdfKit=(id,mode,fields,note)=>use(id,pdf,fields,note+' Até 20 MB por arquivo e 40 MB no total. Use documentos estáticos sem senha, formulários, anexos ou assinatura.',{mode},'pdf');
pdfKit('converter-imagens-para-pdf','photos',[img,fixed('Margem em milímetros','12'),fixed('Primeiro número','1'),options('Orientação','Automática','Retrato','Paisagem')],'Uma imagem por página A4 com numeração. A ordem segue o seletor.');
pdfKit('comprimir-pdf','compress',[pdfs],'Compressão estrutural por arquivo. Se o original for menor, ele será mantido.');
pdfKit('unir-pdfs','join',[pdfs,['Título das divisórias','Relatórios do ano']],'Escolha dois ou mais arquivos. A ordem segue o seletor. Use nomes curtos com caracteres latinos.');
pdfKit('separar-pdf','split',[pdfs,area('Nome | Páginas','capa | 1\nconteudo | 2-3')],'Selecione um PDF. Cada linha gera um arquivo. Use nomes sem espaços ou acentos e intervalos como 1-3,5.');
