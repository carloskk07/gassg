# TAMÃO Studio | Preço, pedido e entrega

Em 12/12/2026 o proprietário escolheu os valores de referência de 118 extras (R$ 1,90 a R$ 4,90), 50 planejadores (R$ 2,90) e 50 suítes (R$ 5,90). O acesso gratuito foi preservado. Não há assinatura. A tabela de preços não comprova ativação.

## Versão comercial de 14/12/2026

A versão `studio-20261214-v1` identifica 118 extras, 50 planejadores e 50 suítes. A página gratuita permite continuar a tarefa ou iniciar uma compra. A conta abre o pacote selecionado. A consulta à oferta ocorre quando a pessoa escolhe conferir as condições. Registrar o pedido exige aceite. Emitir o Pix exige confirmação separada.

O arquivo público `studio-reviewed-terms-v1.mjs` contém apenas identificadores, preço, prazo e hashes. O cadastro do vendedor, o canal de suporte e o texto completo ficam no registro aprovado do servidor. O catálogo confere o hash de cada texto e a identidade completa da oferta a cada consulta e novamente antes do pedido. O resumo conjunto usa SHA-256 do JSON compacto das linhas ordenadas por chave, com chave, UUID, centavos e SHA-256 do texto. O aplicativo e o servidor precisam da mesma versão.

Para suspender **novas vendas** imediatamente, desligue `checkout_enabled` nos controles financeiros do Studio e `enabled` e `checkout_ready` no controle de intenção. Preserve entrega, recuperação, conciliação e histórico de pedidos existentes. Uma parada adicional de emissão pode usar `STUDIO_SECTOR_SALES_ENABLED=false`. Não use a desativação completa da rota para parar novas vendas. O histórico e a consulta de pagamentos dependem dela. A reabertura requer a conferência do lote atual, da conta recebedora e dos controles de entrega.

## Operação no Admin

Acesse Financeiro, abra o resumo e selecione **TAMÃO Studio · Preços e rentabilidade**. Os perfis Financeiro e Superadmin podem pesquisar produtos, conferir custos, selecionar itens e baixar a planilha. O painel carrega a estimativa do Pix do Admin e a política econômica geral da sessão, quando disponíveis. A comissão própria do Studio tem preferência quando há termos aprovados. A taxa geral de indicação serve como referência para análise. Somente a apuração financeira oficial determina o valor devido.

A tarifa e as reservas usam o bruto. O fundo usa 10% do líquido e conserva microcentavos. A comissão estimada usa o líquido e é truncada no centavo. A contribuição mínima e o custo podem usar percentual do preço ou valor fixo. O custo por produto prevalece sobre a categoria. Identifique a fonte dos custos e informe reservas validadas. O plano JSON é local e não inclui dados de clientes. Os descontos de 2 e 5 itens são estudos de margem com distribuição dos centavos por maior resto. Não há cobrança conjunta.

### Conferência comercial

**Selecionar os 218 produtos** inclui o catálogo inteiro, independentemente da busca. Sem seleção, a conferência considera o catálogo. Com uma seleção, ela passa a acompanhar esse grupo. **Ver pendências** leva aos campos incompletos, aos produtos sem entrega ou margem e às divergências entre os termos da revisão e os da versão instalada.

- O valor que falta para a margem mínima considera os custos e as duas reservas. O cálculo mantém as frações do fundo e arredonda o déficit para cima no centavo. Quando a tarifa supera o preço, o painel indica essa condição separadamente.
- A comparação confere identificador da oferta, chave, preço, moeda, prazo e SHA-256 das condições contra a lista da versão do software. Uma coincidência não confirma a aprovação no banco nem a abertura da loja.
- **Conferir servidor** reaproveita as consultas do Financeiro ao resumo do Studio e ao recebedor central. O painel mostra a hora da leitura, descarta retornos de sessões ou atualizações diferentes e deixa de considerar o resultado após cinco minutos. Uma consulta ausente ou incompleta não comprova que o serviço está desligado. A consulta não preenche nem modifica o plano.
- **Baixar diagnóstico CSV** inclui o catálogo completo e marca a seleção. O arquivo informa a margem mínima, o déficit e a situação dos termos por item. Não inclui contatos, texto dos termos, respostas do servidor ou dados da conta.
- Em **Estudar descontos progressivos**, use **Calcular limite de desconto** com ao menos dois produtos e os custos preenchidos. A análise procura, de 99% a 0%, o maior percentual inteiro que preserva o mínimo de cada item da cesta. Cada tentativa usa o rateio efetivo dos centavos. O resultado depende da combinação, do custo informado e da hipótese de um único Pix. O cálculo não muda as faixas nem oferece venda conjunta.

### Preparar ofertas e condições de venda

O painel funciona no navegador. Selecione um produto ou use **Selecionar resultados** para incluir todos os itens filtrados, inclusive os das outras páginas. Para revisar o catálogo inteiro, limpe a busca e os filtros antes de selecionar.

- Em **Preparar ofertas e condições de venda**, o Superadmin pode escolher **Usar cadastro do Clube**. A consulta somente lê o registro comercial ativo e preenche nome e suporte vazios. Confira se são adequados ao Studio. O editor não importa documento fiscal, endereço ou dados de acesso e não transfere autorizações entre produtos. O perfil Financeiro pode preencher os campos manualmente. **Usar instruções de entrega** oferece um texto editável sobre a recuperação em Minhas criações. Confira a redação antes de concluir.
- O limite conjunto em reais indica quanto cabe nas duas reservas mantendo a margem mínima por venda. Considera a estimativa do Pix, o custo variável, a comissão e o fundo. O limite não determina percentuais. As reservas em branco impedem a revisão. O painel arredonda cada dedução em separado.
- **Salvar rascunho** guarda campos incompletos no aparelho. **Importar plano** aceita plano de custos, rascunho ou revisão. Um plano simples não contém textos comerciais e limpa os textos anteriores. Os arquivos têm dados internos, inclusive custos e contatos. Mantenha-os fora do repositório e de pastas públicas.
- **Revisar ofertas** exige custos completos, referência, seleção atendida pelos geradores, margem mínima e condições por escrito, com as respectivas versões. Confira a prévia de cada produto. **Baixar revisão** inclui o plano e os textos para reproduzir a conferência. Mudanças nos dados invalidam a prévia. Ao importar uma revisão, o painel refaz os cálculos e compara os resumos SHA-256. Esses resumos verificam o conteúdo e não autenticam quem o aprovou.
- A preparação não grava ofertas, registra aceite, altera comissões ou gera Pix. Fechar a sessão descarta o trabalho que não tiver sido exportado.

## Fluxo do comprador

A área autenticada em Minhas criações utiliza exclusivamente a lista revisada de produtos. A cobrança exige consulta à oferta canônica, correspondência do valor e do resumo SHA-256, aceite das condições, registro idempotente do pedido e confirmação separada para gerar Pix. A entrega exige nova conferência de pagamento e autorização de geração e guarda. O histórico permite consultar condições e recuperar os arquivos originais dentro da vigência. Os controles de venda e o recebedor central continuam no servidor. A lista de aprovação restringe a vitrine aos itens revisados.

### Cópia das condições e pedido de cancelamento

Na loja com ofertas aprovadas, abra **Minhas criações → Minhas compras → Consultar meus pedidos → Consultar pedido**. Em **Consultar condições aceitas**, o histórico confere o pedido, o produto, o valor e o SHA-256 do texto devolvido pelo servidor. **Baixar condições em TXT** guarda a versão aceita com a data de registro. Uma falha de verificação invalida a cópia anterior. Esse registro é independente da liquidação do Pix.

**Solicitar cancelamento ou reembolso** permite encaminhar uma solicitação à fila de atendimento já existente. A conta deve estar ativa, o comprador informa nome e e-mail, confirma a finalidade e escolhe enviar. A mensagem inclui o identificador do pedido. O sistema reutiliza a mesma chave para o mesmo pedido e dados normalizados. A via de atendimento permanece disponível mesmo que a consulta aos termos falhe.

O protocolo pode ser baixado assim que o serviço confirmar o recebimento. Ele não comprova titularidade, cancelamento, pagamento ou estorno. O atendimento deve verificar a titularidade e o estado real do pedido antes de qualquer medida financeira. A solicitação não altera o acesso, o recebimento, a comissão ou o fundo. A liberação comercial e a validação dos procedimentos de atendimento e reembolso permanecem separadas.

## Revisão de lote

Para verificar o arquivo único do Admin em ambiente privado, execute `node scripts/studio-money-release-v1.mjs --revisao tamao-revisao.json conferencia`. O resultado inclui somente revisao.json. Para produzir o pacote de instalação após a conferência, indique outra pasta e forneça separadamente o SHA-256 da revisão conferida como último argumento. A verificação interna do arquivo nunca aciona essa etapa sozinha. As etapas de instalação e abertura abaixo continuam independentes.

O fluxo com dois arquivos também está disponível.

1. No Admin, filtre produtos com gerador. Selecione os produtos individuais a revisar e salve o plano de custos. Os 118 extras possuem entrega em ZIP para uso local. Uma cesta com desconto nunca é convertida silenciosamente em um único pagamento.
2. Prepare os textos comerciais revisados em um JSON com os campos seller, support, delivery, privacy, cancellation, policyVersion e termsVersion. O canal de atendimento é https://tamao.com.br/#contact. Não copie documentos do vendedor do Clube para o repositório. Não inclua dados privados de clientes ou segredos no texto público.
3. Execute `node scripts/studio-money-release-v1.mjs plano.json termos.json revisao` em pasta privada. Confira os 218 produtos ou o subconjunto escolhido, margens e condições em revisao.json. Uma revisão não é autorização de lançamento.
4. Para exportar a versão conferida, use `node scripts/studio-money-release-v1.mjs plano.json termos.json pacote DIGEST` com o resumo conferido. Mudanças de preço, texto, custo ou referência exigem uma nova revisão. O gerador escreve o manifesto de termos e o SQL de dados, sem executar comandos remotos. Mantenha a análise de custos privada.
5. A instalação fechada exige a estrutura de consentimento de scripts/studio-money-consent-v1.sql sobre o esquema já compatível. Em uma transação fechada, aplique em seguida scripts/studio-money-extras-v1.sql e scripts/studio-money-editions-v1.sql, nessa ordem, uma única vez por ambiente, para estender os filtros do mesmo livro de pedidos e a verificação de preço dos extras. Em ambiente com a migração 20261213140526 já aplicada, execute apenas o último script. Nenhum desses scripts altera os controles de abertura. O lote usa texto UTF-8 vinculado ao hash e exige que a venda esteja fechada. O manifesto público correspondente fica em supabase/functions/_shared/studio-reviewed-terms-v1.mjs. Repetir o lote idêntico preserva os IDs e uma oferta conflitante interrompe a transação.
6. A abertura é independente. Verifique a política do Studio, conta central, condições, backup e recuperação, conciliação e reversões. O build do Cliente usa o manifesto aprovado por padrão e recusa a combinação com prévia interna. TAMAO_STUDIO_PAID_PACKAGES=0 é destinado a builds sem a loja e sem o histórico. Use o controle de novas vendas para uma pausa comercial. Desativar novas vendas deve preservar a consulta dos pedidos e a recuperação de arquivos já pagos.

## Extras para uso no aparelho

Em 13/12/2026, o gerador passou a atender as 118 ferramentas. O primeiro grupo reúne os 18 utilitários mais recentes e 12 funções de margem, porcentagem, revestimento, links, compras, tarefas, estudos, despesas, receitas, vendas, estoque e contas. O segundo grupo acrescenta vinte relatórios e organizadores de consumo, rotas, textos, listas, medidas, atendimento, entregas, viagens, oportunidades e orçamento. O terceiro grupo reúne 68 extras de criação, produtividade, agenda, documentos, artes, cálculos, imagens e PDFs. Os contratos antigos medidos por arquivo ou linha continuam independentes.

Apenas páginas com produto revisado recebem o link opcional. O link carrega só a chave do produto e abre a área de conta. A seleção não registra pedido. A consulta volta ao servidor antes do aceite e o Pix exige confirmação separada.

O pacote contém uma ferramenta HTML e um manifesto com SHA-256. Extraia o ZIP e abra o HTML em um navegador com JavaScript. As ferramentas de tabela permitem colar até 500 linhas de uma planilha. As demais indicam seus campos, formatos e limites na própria página. A ferramenta permite imprimir e exportar, sem enviar dados para o TAMÃO. O arquivo não salva alterações ao fechar a página. O comprador conserva sua cópia após o período de recuperação. Uma revogação bloqueia novos downloads e não remove cópias locais.

O prazo proposto de recuperação é de 30 dias, seguindo os pacotes existentes. A conta pode terminar a primeira entrega de um extra após voltar ao histórico, pois o pedido já identifica integralmente o produto. O histórico dos planejadores e suítes continua limitado à recuperação do conteúdo original.

## Testes reproduzíveis

- `node tests/studio-money-v1.mjs` valida os preços, o rateio, o catálogo, as negativas de consentimento e as duas modalidades de build.
- `node tests/studio-money-admin-browser-v1.mjs` usa Playwright e uma sessão sintética para conferir o editor em duas larguras, a importação de arquivos, as permissões e o descarte de consultas atrasadas. STUDIO_TEST_BROWSER aceita o caminho do navegador compatível.
- `node tests/studio-order-help-browser-v1.mjs` verifica no navegador o histórico, a cópia dos termos, o aceite, as tentativas repetidas, a confirmação do protocolo e a troca de conta. A rede é interceptada e os dados são sintéticos.
- A integração isolada executa tests/sql/studio-money-consent-v1.sql em PostgreSQL descartável. A carga é sintética, deve ser executada somente nesse teste e termina em rollback. O teste verifica 218 ofertas, repetição segura, proteção de alterações, proprietário e prova após revogação. Também testa os ZIPs da divisão de conta e da compressão de PDF com recibos sintéticos, recuperação exata e bloqueio após estorno.


## Conteúdo e verificação dos novos extras

O HTML usa os recursos já presentes em js/qr-generator.js e scripts/studio-collection, com os avisos de licença incorporados. O arquivo gerado studio-offline-assets-v1.mjs contém os recursos em gzip para o pacote de servidor. Se mudar a origem, execute `node scripts/studio-offline-assets-build-v1.mjs --write`. O teste de integridade compara o conteúdo descompactado com a origem. O navegador recebe somente a edição comprada e os recursos utilizados, sem buscar bibliotecas externas.

Os PDFs aceitos são estáticos. A otimização é estrutural, a separação não preserva recursos interativos e os originais devem ser guardados. O editor de fundo é manual. A ampliação interpola pixels. A escrita usa modelos e os resumos extraem frases do texto. As planilhas com fórmulas usam CSV e precisam de importação em um editor compatível. Modelos de página são HTML local para exportação. Não há publicação automática, hospedagem ou envio de conteúdo a terceiros.

Para repetir os testes em navegador com Playwright e Chromium disponíveis, execute `node tests/studio-offline-editions-browser-v1.mjs`. A variável STUDIO_TEST_BROWSER permite apontar para um executável local compatível. As entradas e as contas dos testes são sintéticas.
