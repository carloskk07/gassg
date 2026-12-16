import {controls,el,field,button,output,resetOutput,message,download,saveText,plainPage,escapeHtml as esc} from './ui.js';
import {archive} from './zip.js';
const id=Number(document.body.dataset.studioId);
const terms='Material original do TAMÃO Studio. Uso e edição gratuitos em projetos pessoais e comerciais.';
const docs=[
 ['Briefing de projeto','Registre o objetivo, o público e as entregas antes de começar.',[['Objetivo','O que o projeto deve resolver?'],['Público','Para quem será a entrega?'],['Escopo','Entregas incluídas, formatos e quantidades.'],['Cronograma','Marcos, datas e responsáveis.'],['Aceite','Como o resultado será conferido?']]],
 ['Ata de reunião','Organize decisões, responsáveis e prazos.',[['Identificação','Data, local, pauta e participantes.'],['Decisões','Síntese dos assuntos e do que foi decidido.'],['Encaminhamentos','Ação, responsável e prazo.'],['Próximo encontro','Data e assuntos a retomar.']]],
 ['Relatório de visita','Registre a observação, o serviço e as próximas ações.',[['Identificação','Cliente, data, local e responsável.'],['Objetivo da visita','Motivo e escopo.'],['Observações','Inclua fatos, medições e fotos disponíveis.'],['Próximos passos','Atividades, prazos e condições.']]]
];
const art=[
 ['Sol dos Pampas','Paisagem de colinas em verde e areia.','<rect width="960" height="640" fill="#f5d9ab"/><circle cx="685" cy="190" r="94" fill="#e59946"/><path d="M0 390Q200 190 480 360T960 310V640H0Z" fill="#829d6c"/><path d="M0 490Q240 310 565 470T960 420V640H0Z" fill="#32604d"/><path d="M0 555Q220 470 545 565T960 510V640H0Z" fill="#1c4336"/>'],
 ['Encontro de formas','Composição abstrata em terracota, lilás e verde.','<rect width="960" height="640" fill="#f6ecdf"/><circle cx="295" cy="310" r="190" fill="#cc7558"/><path d="M280 540 530 88 780 540Z" fill="#344e48"/><circle cx="680" cy="235" r="105" fill="#bc9ebc"/><path d="M0 565H960V640H0Z" fill="#ead4aa"/>'],
 ['Janela para o mar','Uma onda azul e um sol geométrico.','<rect width="960" height="640" fill="#d5e8e8"/><circle cx="648" cy="205" r="90" fill="#ecad61"/><path d="M0 370Q180 240 380 370T760 370 1100 340V640H0Z" fill="#77b5c0"/><path d="M0 440Q185 330 415 455T820 432 1010 420V640H0Z" fill="#347789"/><path d="M0 538Q265 455 530 562T1030 520V640H0Z" fill="#204d5b"/>']
];
const sheets=[
 ['Fluxo de caixa','Lance entradas e saídas para calcular o saldo acumulado.',['Data','Descrição','Entrada (R$)','Saída (R$)','Saldo (R$)'],r=>'SUM(C$2:C'+r+')-SUM(D$2:D'+r+')'],
 ['Saldo de estoque','Registre um produto por linha com saldo inicial, entradas e saídas.',['Produto','Saldo inicial','Entradas','Saídas','Saldo final'],r=>'B'+r+'+C'+r+'-D'+r],
 ['Orçamento de itens','Multiplique quantidade pelo preço e aplique o desconto em reais.',['Item','Quantidade','Preço unitário','Desconto (R$)','Total (R$)'],r=>'B'+r+'*C'+r+'-D'+r]
];
const lessons=[
 ['Porcentagem no comércio','Atividade com três problemas de desconto e margem simples.',[['Um produto de R$ 80 tem desconto de 15%. Quanto custa?','R$ 68. O desconto é 80 × 0,15 = R$ 12.'],['Quanto é 12% de R$ 250?','R$ 30. Multiplique 250 por 0,12.'],['Um item de R$ 60 passa a R$ 75. Qual o aumento percentual?','25%. A diferença é R$ 15 e 15 ÷ 60 = 0,25.']]],
 ['Medidas no dia a dia','Pratique conversões de comprimento, volume e área.',[['Quantos centímetros há em 2,4 metros?','240 cm. Cada metro tem 100 cm.'],['Três garrafas de 750 ml somam quantos litros?','2,25 L. O total é 2.250 ml.'],['Qual a área de uma sala de 3 por 4 metros?','12 m². Multiplique os dois lados.']]],
 ['Sequência e planejamento','Exercite ordem lógica, estimativa e revisão.',[['Liste três etapas para organizar uma feira de livros.','Exemplo: definir local e data, reunir os livros e divulgar.'],['Se a montagem leva 45 minutos e a feira abre às 9h, quando deve começar?','Até 8h15, sem contar imprevistos.'],['Como conferir se as etapas ficaram prontas?','Defina um resultado observável e uma pessoa responsável por etapa.']]]
];
const types={92:['Documentos','HTML editável',docs],93:['Artes','SVG vetorial',art],94:['Planilhas','XLSX com fórmulas',sheets],95:['Materiais educativos','HTML imprimível',lessons]};
const blob=(text,type='application/xml')=>new Blob([text],{type});
async function workbook(item){
 const [, ,cols,formula]=item,ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',pkg='http://schemas.openxmlformats.org/package/2006/relationships',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const lines=['<row r="1">'+cols.map((name,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+esc(name)+'</t></is></c>').join('')+'</row>'];
 for(let r=2;r<=101;r++)lines.push('<row r="'+r+'"><c r="E'+r+'"><f>'+formula(r)+'</f><v>0</v></c></row>');
 const parts={
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Controle" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><cols><col min="1" max="5" width="23" customWidth="1"/></cols><sheetData>'+lines.join('')+'</sheetData></worksheet>'
 };
 const zipped=await archive(Object.entries(parts).map(([name,data])=>({name,blob:blob(data)})));return blob(zipped,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function asset(type,item){
 const [name,desc,parts]=item;
 if(type===93){const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640"><title>'+esc(name)+'</title><desc>'+esc(desc+' '+terms)+'</desc>'+parts+'</svg>';return {content:svg,ext:'svg',mime:'image/svg+xml'};}
 if(type===94)return {ext:'xlsx'};
 let body='<h1>'+esc(name)+'</h1><p>'+esc(desc)+'</p>';
 if(type===92)body+=parts.map(([label,help])=>'<section><h2>'+esc(label)+'</h2><p>'+esc(help)+'</p><p contenteditable="true">[Preencha aqui]</p></section>').join('');
 else body+='<h2>Exercícios</h2><ol>'+parts.map(([q])=>'<li>'+esc(q)+'<p>Resposta: ____________________________</p></li>').join('')+'</ol><details><summary>Conferir gabarito</summary><ol>'+parts.map(([,answer])=>'<li>'+esc(answer)+'</li>').join('')+'</ol></details>';
 body+='<footer><small>'+esc(terms)+'</small></footer>';
 return {content:plainPage(name,body),ext:'html',mime:'text/html;charset=utf-8'};
}
function choose(type,item){
 const product=asset(type,item),[name,desc]=item,preview=el('div');if(type===93){const img=el('img',null,{alt:name,src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(product.content)});preview.append(img);}
 else if(type===94)preview.append(el('p','Colunas: '+item[2].join(' · ')),el('p','100 linhas com fórmulas prontas. Preencha os dados nas quatro primeiras colunas.'));
 else item[2].forEach(([label,detail])=>preview.append(el('p',type===95?label:label+' · '+detail)));
 if(type===92)preview.append(el('p','Abra o HTML em um editor de documentos para editar e guardar sua versão.'));
 output(el('h3',name),el('p',desc),preview,el('small',terms),button('Baixar '+product.ext.toUpperCase(),async()=>{const filename=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'-')+'.'+product.ext;if(type===94)download(await workbook(item),filename);else saveText(product.content,filename,product.mime);},true));message('Material selecionado.');
}
const groups=id===91?Object.keys(types).map(Number).filter(n=>n!==93):[id],filter=field(controls,'find','Buscar material','search',{placeholder:'Procure pelo nome ou pela finalidade'}),list=el('div');controls.append(list);
function render(){list.replaceChildren();const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();let count=0;
 for(const type of groups){const [group,format,items]=types[type];const matches=items.filter(i=>norm(i.slice(0,2).join(' ')).includes(norm(filter.value)));if(!matches.length)continue;list.append(el('h3',group));for(const item of matches){const card=el('article');card.append(el('strong',item[0]),el('p',item[1]),button('Ver '+item[0],()=>choose(type,item)));list.append(card);count++;}}
 if(!count)list.append(el('p','Nenhum material corresponde à busca.'));
}
render();filter.addEventListener('input',()=>{resetOutput();render();});
