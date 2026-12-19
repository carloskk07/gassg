import {byId,controls,el,field,form,message,output,button,toolbar,escapeHtml,previewHtml,plainPage,printResult,makeCanvas,exportCanvas,today,splitLines,saveText,asDate,resetOutput} from './ui.js';
const id=Number(document.body.dataset.studioId);
const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
function ean(value){
  if(!/^\d{12,13}$/.test(value))throw Error('Informe 12 dígitos ou um EAN-13 completo.');
  const raw=value.slice(0,12),sum=[...raw].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0);
  const full=raw+(10-sum%10)%10;
  if(value.length===13&&value!==full)throw Error('O dígito verificador não corresponde ao código informado.');
  const complement=s=>s.replace(/[01]/g,b=>b==='1'?'0':'1');
  const a=[...full.slice(1,7)].map((n,i)=>parity[full[0]][i]==='L'?left[n]:complement([...left[n]].reverse().join(''))).join('');
  const b=[...full.slice(7)].map(n=>complement(left[n])).join('');
  return {full,bits:'101'+a+'01010'+b+'101'};
}
function barcode(){
  const {fields,f}=form(({code})=>{
    const {full,bits}=ean(code.trim()),scale=4,margin=12,c=makeCanvas((95+2*margin)*scale,256,'Código de barras '+full),ctx=c.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black';
    [...bits].forEach((v,i)=>{if(v==='1')ctx.fillRect((margin+i)*scale,12,scale,i<3||(i>=45&&i<50)||i>=92?203:191);});
    ctx.font='22px monospace';ctx.textAlign='center';ctx.fillText(full,c.width/2,242);
    output(c,el('p','EAN-13 · '+full),toolbar(exportCanvas(c,'ean-'+full),button('Imprimir código',printResult)));message('Código gerado.');
  },'Gerar código de barras');
  field(fields,'code','Número do produto','text',{inputmode:'numeric',maxlength:13,required:true,placeholder:'Ex.: 789123456789',hint:'Use 12 dígitos para calcular o verificador ou 13 para validar. Use o número atribuído ao seu produto: calcular o dígito não registra um GTIN. Confira a leitura e as dimensões na etiqueta impressa antes de usar.'});
  f.addEventListener('input',resetOutput);
}
export function calendarGrid(month,notes={}){
  const [year,m]=month.split('-').map(Number),days=new Date(year,m,0).getDate(),offset=new Date(year,m-1,1).getDay();
  const table=el('table',null,{class:'sc-calendar'}),head=el('thead'),row=el('tr'),body=el('tbody');
  for(const day of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'])row.append(el('th',day,{scope:'col'}));
  head.append(row);table.append(head,body);
  for(let w=0;w<Math.ceil((days+offset)/7);w++){const tr=el('tr');for(let d=0;d<7;d++){const n=7*w+d-offset+1,td=el('td');if(n>=1&&n<=days){td.append(el('b',String(n)));for(const text of notes[n]||[])td.append(el('small',text));}tr.append(td);}body.append(tr);}
  return table;
}
function calendar(){
  const {fields,f}=form(({month,title,notes})=>{
    if(!/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(month))throw Error('Escolha um mês entre 1900 e 2099.');
    const [year,m]=month.split('-').map(Number),days=new Date(year,m,0).getDate(),events={};
    for(const line of splitLines(notes)){const match=line.match(/^(\d{1,2})\s*[-:–]\s*(.+)$/);if(!match||+match[1]<1||+match[1]>days)throw Error('Revise a data na linha “'+line.slice(0,45)+'”.');(events[+match[1]]??=[]).push(match[2]);}
    const name=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(new Date(year,m-1,1));
    output(el('h3',title.trim()||'Calendário'),el('p',name),calendarGrid(month,events),button('Imprimir calendário ou salvar PDF',printResult));message('Calendário pronto.');
  },'Montar calendário');
  field(fields,'month','Mês','month',{value:today().slice(0,7),min:'1900-01',max:'2099-12',required:true});
  field(fields,'title','Título','text',{maxlength:80});
  field(fields,'notes','Datas importantes','textarea',{maxlength:2500,placeholder:'7 - Aniversário\n14 - Reunião',hint:'Use uma data por linha, como 14 - Reunião.'});
  f.addEventListener('input',resetOutput);
}
function editor(){
  const {fields,f}=form(generate,'Formatar documento');
  field(fields,'title','Título','text',{required:true,maxlength:120});
  field(fields,'subtitle','Subtítulo (opcional)','text',{maxlength:160});
  field(fields,'author','Autor ou organização (opcional)','text',{maxlength:100});
  field(fields,'body','Texto do documento','textarea',{required:true,maxlength:20000,rows:8,hint:'Separe parágrafos por uma linha vazia. Comece um subtítulo com # e um espaço.'});
  field(fields,'font','Tipografia',['Clássica','Moderna']);
  field(fields,'align','Alinhamento',['À esquerda','Justificado']);
  field(fields,'fontSize','Tamanho do texto',[['16','Padrão · 16 px'],['14','Compacto · 14 px'],['18','Ampliado · 18 px']]);
  field(fields,'accent','Cor de destaque','color',{value:'#16513b'});
  const preview=el('section',null,{class:'sc-document-live',hidden:true,'aria-label':'Prévia do documento'});
  const stats=el('small','0 palavras · 0 seções',{class:'sc-document-stats','aria-live':'polite'});
  fields.append(stats,preview);
  function model(data){
    const title=data.title.trim(),subtitle=data.subtitle.trim(),author=data.author.trim();
    const blocks=data.body.trim().split(/\r?\n\s*\n/).map(text=>text.trim()).filter(Boolean).map(text=>({heading:text.startsWith('# '),text:text.startsWith('# ')?text.slice(2).trim():text})).filter(b=>b.text);
    const words=blocks.reduce((n,b)=>n+b.text.split(/\s+/u).filter(Boolean).length,0);
    return {title,subtitle,author,blocks,words,font:data.font==='Clássica'?'Georgia,serif':'system-ui,sans-serif',align:data.align==='Justificado'?'justify':'left',fontSize:['14','16','18'].includes(data.fontSize)?data.fontSize:'16',accent:/^#[a-f0-9]{6}$/i.test(data.accent)?data.accent:'#16513b'};
  }
  function article(doc){
    const node=el('article',null,{class:'sc-document-sheet'});
    node.style.fontFamily=doc.font;node.style.fontSize=doc.fontSize+'px';node.style.setProperty('--sc-document-accent',doc.accent);
    const header=el('header');header.append(el('h1',doc.title||'Título do documento'));
    if(doc.subtitle)header.append(el('p',doc.subtitle,{class:'sc-document-subtitle'}));
    if(doc.author)header.append(el('p',doc.author,{class:'sc-document-author'}));
    node.append(header);
    for(const b of doc.blocks){const p=el(b.heading?'h2':'p',b.text,{class:b.heading?'sc-document-heading':'sc-document-paragraph'});if(!b.heading)p.style.textAlign=doc.align;node.append(p);}
    return node;
  }
  function htmlDocument(doc){
    const content='<header><h1>'+escapeHtml(doc.title)+'</h1>'+
      (doc.subtitle?'<p class="subtitle">'+escapeHtml(doc.subtitle)+'</p>':'')+
      (doc.author?'<p class="author">'+escapeHtml(doc.author)+'</p>':'')+'</header>'+
      doc.blocks.map(b=>b.heading?'<h2>'+escapeHtml(b.text)+'</h2>':'<p class="paragraph">'+escapeHtml(b.text)+'</p>').join('');
    const css='main{font-family:'+doc.font+';font-size:'+doc.fontSize+'px;line-height:1.65}header{border-bottom:3px solid '+doc.accent+';padding-bottom:1em;margin-bottom:1.5em}h1{font-size:2em;line-height:1.18;margin:0;overflow-wrap:anywhere}h2{font-size:1.3em;color:'+doc.accent+';margin:1.25em 0 .4em;break-after:avoid}p{margin:.7em 0;white-space:pre-wrap}p.subtitle{font-size:1.1em;color:#43564a}p.author{font-size:.85em;color:#516158}p.paragraph{text-align:'+doc.align+';orphans:3;widows:3}@media print{main{max-width:none;padding:0}header{break-after:avoid}}';
    return plainPage(doc.title,content,css);
  }
  function update(){
    resetOutput();message('');
    const doc=model(Object.fromEntries(new FormData(f)));
    stats.textContent=doc.words+' palavra(s) · '+doc.blocks.filter(b=>b.heading).length+' subtítulo(s) · '+doc.blocks.filter(b=>!b.heading).length+' parágrafo(s)';
    preview.replaceChildren();preview.hidden=!doc.title&&!doc.subtitle&&!doc.author&&!doc.blocks.length;
    if(!preview.hidden)preview.append(el('strong','Prévia ao vivo'),article(doc));
  }
  function generate(data){
    const doc=model(data);
    if(!doc.title||!doc.blocks.some(b=>!b.heading))throw Error('Escreva um título e ao menos um parágrafo.');
    const html=htmlDocument(doc);
    output(article(doc),toolbar(button('Baixar documento HTML',()=>saveText(html,'documento.html','text/html;charset=utf-8')),button('Imprimir ou salvar PDF',printResult)));message('Documento formatado.');
  }
  f.addEventListener('input',update);f.addEventListener('change',update);
}
if(id===3)barcode();else if(id===9)calendar();else if(id===30)editor();
