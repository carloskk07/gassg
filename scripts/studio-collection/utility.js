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
  field(fields,'code','Número do produto','text',{inputmode:'numeric',maxlength:13,required:true,placeholder:'Ex.: 789123456789',hint:'Use o número atribuído ao seu produto. Calcular o dígito não registra um GTIN.'});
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
  const {fields,f}=form(({title,body,font,align})=>{
    if(!title.trim()||!body.trim())throw Error('Escreva um título e ao menos um parágrafo.');
    const blocks=body.trim().split(/\r?\n\s*\n/).map(p=>p.startsWith('# ')?'<h2>'+escapeHtml(p.slice(2))+'</h2>':'<p>'+escapeHtml(p)+'</p>').join('');
    const css='main{font-family:'+(font==='Clássica'?'Georgia,serif':'system-ui,sans-serif')+'}p{text-align:'+(align==='Justificado'?'justify':'left')+'}';
    const html=plainPage(title,'<h1>'+escapeHtml(title)+'</h1>'+blocks,css);
    const article=el('article');article.style.fontFamily=font==='Clássica'?'Georgia,serif':'system-ui,sans-serif';article.append(el('h1',title));
    for(const text of body.trim().split(/\r?\n\s*\n/)){const n=el(text.startsWith('# ')?'h2':'p',text.startsWith('# ')?text.slice(2):text,{class:'sc-text'});n.style.textAlign=align==='Justificado'?'justify':'left';article.append(n);}
    output(article,toolbar(button('Baixar documento HTML',()=>saveText(html,'documento.html','text/html;charset=utf-8')),button('Imprimir ou salvar PDF',printResult)));message('Documento formatado.');
  },'Formatar documento');
  field(fields,'title','Título','text',{required:true,maxlength:120});field(fields,'body','Texto do documento','textarea',{required:true,maxlength:20000,rows:8,hint:'Separe parágrafos por uma linha vazia. Comece um subtítulo com # e um espaço.'});
  field(fields,'font','Tipografia',['Clássica','Moderna']);field(fields,'align','Alinhamento',['À esquerda','Justificado']);f.addEventListener('input',resetOutput);
}
if(id===3)barcode();else if(id===9)calendar();else if(id===30)editor();
