// Only authored public routes. The same, visible navigation carries the
// breadcrumb microdata. No extra client code, location or inventory inference.
const topics={
 'como-funciona':['Como comprar','Antes de comparar ofertas','Estime quando o botijão pode acabar e confira o valor por unidade quando as embalagens forem diferentes.',[
  ['calcular-consumo-gas','Estimar a duração do botijão'],['comparar-embalagens','Comparar embalagens']]],
 'para-revendas':['Para revendas','Prepare sua vitrine','Organize os produtos e confira quantas unidades estão disponíveis antes de divulgar uma oferta.',[
  ['criar-catalogo','Criar catálogo de produtos'],['controlar-estoque','Registrar entradas e saídas']]],
 'para-marcas':['Para marcas','Prepare o material da divulgação','Revise a foto da campanha e identifique a origem dos acessos nos links que você divulga fora do TAMÃO.',[
  ['redimensionar-imagem','Ajustar a imagem em pixels'],['gerar-link-utm','Montar um link com parâmetros UTM']]],
 'indicacoes':['Rede de indicações','Compartilhe o convite certo','Copie o endereço da sua Rede sem alterar o código. Se for imprimir o convite, teste a leitura com outro celular antes de distribuir.',[
  ['gerar-qr-code','Criar QR Code para o link de convite']]],
 profissionais:['Profissionais','Como comparar dois orçamentos?','Envie a mesma descrição do serviço a cada profissional. Informe a cidade, o prazo e as medidas necessárias. Confira se os dois valores incluem material e deslocamento.',[
  ['gerar-orcamento','Criar um orçamento para o cliente'],['criar-portfolio','Apresentar serviços em um portfólio']]],
 'ar/profesionales':['Profesionales','¿Cómo comparar presupuestos?','Enviá la misma descripción del trabajo a cada profesional. Indicá ciudad, plazo y medidas. Consultá si los importes incluyen materiales y traslado. Estas herramientas están en portugués.',[
  ['gerar-orcamento','Preparar un presupuesto'],['criar-portfolio','Crear un portafolio de trabajos']]],
 caronas:['Caronas','Como planejar o trajeto antes de combinar a carona?','Confira se o embarque e o desembarque ficam perto dos locais de que você precisa. Se a busca não mostrar vagas, consulte outra data ou revise as cidades de origem e destino. Uma estimativa de combustível é só uma referência para a conversa.',[
  ['calcular-combustivel','Calcular o combustível da viagem'],['planejar-viagem','Organizar o roteiro e as despesas']]],
 'ar/viajes-compartidos':['Viajes compartidos','¿Cómo organizar el recorrido?','Confirmá el punto de encuentro y el destino. Si no encontrás asientos, probá otra fecha o revisá las ciudades de salida y llegada. El cálculo del combustible es orientativo. Estas herramientas están en portugués.',[
  ['calcular-combustivel','Estimar el gasto de combustible'],['planejar-viagem','Organizar el recorrido y los gastos']]]
};

export function editorialPaths(slug){
 const entry=topics[slug];
 if(!entry)throw Error('Missing editorial path '+slug);
 const [name,heading,copy,related]=entry,es=slug.startsWith('ar/');
 const item=(position,body)=>'<span itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">'+body+'<meta itemprop="position" content="'+position+'"></span>';
 const first='<a itemprop="item" href="/"><span itemprop="name">'+(es?'Inicio':'Início')+'</span></a>';
 const current='<span itemprop="name" aria-current="page">'+name+'</span>';
 const trail='<nav aria-label="'+(es?'Ruta de navegación':'Caminho da página')+'" class="ed-shell" style="padding-top:14px;font-size:.86rem;color:#295840" itemscope itemtype="https://schema.org/BreadcrumbList">'+item(1,first)+' <span aria-hidden="true"> / </span> '+item(2,current)+'</nav>';
 const links=related.map(([target,label])=>'<a href="/ferramentas/'+target+'/" hreflang="pt-BR" style="text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px;color:#10593f;font-weight:750">'+label+' →</a>').join('');
 const tools='<section class="ed-shell ed-section" aria-labelledby="ed-tools-title"><div class="ed-section-head"><h2 id="ed-tools-title">'+heading+'</h2></div><p style="max-width:74ch;line-height:1.65">'+copy+'</p><nav aria-label="'+(es?'Herramientas en portugués':'Ferramentas relacionadas')+'" style="display:flex;flex-wrap:wrap;column-gap:24px">'+links+'</nav></section>';
 return {trail,tools};
}
