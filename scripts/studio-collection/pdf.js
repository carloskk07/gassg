import {controls,el,field,form,message,output,resetOutput,button,download,toolbar,fileCheck} from './ui.js';
const id=Number(document.body.dataset.studioId),merge=id===28,split=id===29;
const queue=[];let generation=0,selectionError=false;
const size=b=>b<1024?b+' B':(b/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KB';
const {fields,f}=form(processPdf,merge?'Unir documentos':split?'Extrair páginas':'Otimizar PDF');
const picker=field(fields,'files',merge?'Adicionar PDFs na sequência':'Documento PDF','file',{multiple:merge,accept:'.pdf,application/pdf',hint:'Até 20 MB por arquivo e 40 MB por operação. PDFs com senha ou assinatura digital exigem o aplicativo de origem.'});
const list=el('ol',null,{class:'sc-pdf-queue','aria-label':'Documentos selecionados'});
const queueInfo=el('p','Nenhum documento selecionado.',{class:'sc-pdf-queue-info','aria-live':'polite'});
fields.append(queueInfo,list,button('Limpar documentos',()=>{queue.length=0;selectionError=false;picker.value='';invalidate();ordered();}));
if(split)field(fields,'interval','Páginas ou intervalos','text',{placeholder:'1, 3-5, 2',required:true,hint:'A ordem informada será preservada. A primeira página é 1.'});
const summary=el('small',merge||split?'Esta ferramenta extrai páginas estáticas. Documentos com formulários ou anexos devem ser tratados no aplicativo de origem.':'A otimização é estrutural. Um PDF já compacto pode continuar com o mesmo tamanho.');fields.append(summary);
function invalidate(){generation++;resetOutput();message('');}
function ordered(){
  list.replaceChildren();
  queueInfo.textContent=queue.length?queue.length+' documento(s) · '+size(queue.reduce((n,f)=>n+f.size,0)):'Nenhum documento selecionado.';
  queue.forEach((file,i)=>{const li=el('li',file.name+' · '+size(file.size));if(merge){const actions=toolbar();
    for(const [caption,delta] of [['Subir',-1],['Descer',1]])if(queue[i+delta])actions.append(button(caption,()=>{[queue[i],queue[i+delta]]=[queue[i+delta],queue[i]];invalidate();ordered();}));
    actions.append(button('Remover',()=>{queue.splice(i,1);invalidate();ordered();}));li.append(actions);
  }list.append(li);});
}
picker.addEventListener('change',()=>{
  invalidate();
  const files=[...picker.files];
  if(!files.length)return;
  try{
    for(const file of files){fileCheck(file,20);if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name))throw Error('Selecione somente arquivos PDF.');}
    const next=merge?[...queue,...files]:files;
    if(next.length>15||next.reduce((n,f)=>n+f.size,0)>40*1024*1024)throw Error('Use até 15 documentos e 40 MB no total.');
    queue.splice(0,queue.length,...next);selectionError=false;ordered();
  }catch(e){
    selectionError=true;
    if(!merge)queue.length=0;
    ordered();message(e.message+' Selecione novamente ou limpe os documentos.',true);
  }finally{picker.value='';}
});
f.addEventListener('input',invalidate);
function selection(text,max){
  const indices=[];
  for(const part of text.split(',')){const m=part.trim().match(/^([1-9]\d*)(?:\s*-\s*([1-9]\d*))?$/);if(!m)throw Error('Use números separados por vírgula ou intervalos como 2-4.');
    const start=+m[1],end=+(m[2]||m[1]);if(start>end||end>max||indices.length+end-start+1>1500)throw Error('Confira o intervalo. O PDF tem '+max+' página(s) e a saída aceita até 1.500.');
    for(let n=start;n<=end;n++)indices.push(n-1);}
  return indices;
}
async function processPdf(data){
  if(selectionError)throw Error('Corrija a seleção de documentos ou use Limpar documentos antes de continuar.');
  const rev=generation,files=queue.slice();if(!files.length||(merge&&files.length<2))throw Error(merge?'Adicione pelo menos dois PDFs.':'Selecione um PDF.');
  const lib=window.PDFLib;if(!lib)throw Error('O leitor de PDF não carregou. Atualize a página.');
  const docs=[],pagePlan=[];
  for(const file of files){let doc;try{doc=await lib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});}catch{throw Error('Não foi possível abrir “'+file.name+'”. Verifique o arquivo e a proteção por senha.');}
    if(!doc.getPageCount()||doc.getPageCount()>1500)throw Error('Use documentos com 1 a 1.500 páginas.');
    const N=lib.PDFName.of,formRef=doc.catalog.get(N('AcroForm')),hasSignature=doc.catalog.has(N('Perms'))||doc.context.enumerateIndirectObjects().some(([,o])=>o instanceof lib.PDFDict&&(String(o.get(N('FT')))==='/Sig'||String(o.get(N('Type')))==='/Sig'||o.has(N('ByteRange'))));
    if(hasSignature)throw Error('O arquivo tem assinatura. A alteração invalidaria a assinatura.');
    const names=doc.catalog.lookupMaybe(N('Names'),lib.PDFDict);
    if((merge||split)&&(formRef||doc.catalog.has(N('AF'))||names?.has(N('EmbeddedFiles'))))throw Error('Este PDF contém formulário ou anexos. A extração de páginas omitiria esses conteúdos.');
    docs.push(doc);
  }
  let out=docs[0];
  if(merge||split)out=await lib.PDFDocument.create();
  for(const [index,doc] of docs.entries()){
    const ix=split?selection(data.interval,doc.getPageCount()):doc.getPageIndices();
    if(pagePlan.length+ix.length>1500)throw Error('O resultado aceita até 1.500 páginas.');
    for(const p of ix){
      const page=doc.getPage(p),rotation=page.getRotation().angle;
      const rotated=Math.abs(rotation%180)===90;
      pagePlan.push({source:files[index].name,page:p+1,width:rotated?page.getHeight():page.getWidth(),height:rotated?page.getWidth():page.getHeight()});
    }
    if(merge||split)for(const page of await out.copyPages(doc,ix))out.addPage(page);
    if(rev!==generation)return;
  }
  const bytes=await out.save({useObjectStreams:true,updateFieldAppearances:false});
  if(rev!==generation)return;
  const original=files.reduce((s,f)=>s+f.size,0),blob=id===27&&bytes.length>=original?files[0]:new Blob([bytes],{type:'application/pdf'});
  const info=id===27?'Antes: '+size(original)+' · Depois: '+size(blob.size)+' · Economia: '+size(original-blob.size):out.getPageCount()+' página(s) no documento final · '+size(blob.size);
  const overview=el('section',null,{class:'sc-pdf-overview','aria-label':'Mapa das páginas do PDF final'});
  overview.append(el('h3','Confira a sequência final'),el('p',pagePlan.length+' página(s) · mapa de ordem e formato, sem renderizar o conteúdo.'));
  const cards=el('ol',null,{class:'sc-pdf-pages'});
  function appendPages(start){
    for(const [offset,p] of pagePlan.slice(start,start+24).entries()){
      const i=start+offset,card=el('li',null,{'data-pdf-page':i+1,'data-source-page':p.page});
      const sheet=el('div',String(i+1),{class:'sc-pdf-sheet','aria-hidden':'true'});
      const ratio=Math.max(.35,Math.min(2.8,p.width/p.height));
      sheet.style.aspectRatio=String(ratio);
      card.append(sheet,el('strong','Página '+(i+1)),el('span',p.source+' · pág. '+p.page),el('small',Math.round(p.width)+' × '+Math.round(p.height)+' pt'));
      cards.append(card);
    }
  }
  appendPages(0);overview.append(cards);
  if(pagePlan.length>24){const more=button('Mostrar mais páginas',()=>{appendPages(cards.children.length);if(cards.children.length===pagePlan.length)more.hidden=true;});overview.append(more);}
  output(el('p',info),overview,button('Baixar PDF',()=>download(blob,merge?'documentos-unidos.pdf':split?'paginas-extraidas.pdf':'documento-otimizado.pdf'),true));
  message(id===27&&blob===files[0]?'A versão original já é a menor.':'PDF pronto para baixar.');
}
