// Only static PDFs. Refuse known forms, signatures and attachments before any rewrite.
export async function pdf([items,arg,num,orientation],r,{root,h,file,table,csv,lines}){
 const {PDFDocument,PDFName:N,PDFDict,StandardFonts,rgb}=PDFLib;
 const check=h.check,create=()=>PDFDocument.create();
 const save=async doc=>new Blob([await doc.save({useObjectStreams:true,addDefaultPage:false,updateFieldAppearances:false})],{type:'application/pdf'});
 const records=[];
 if(r.mode==='photos'){
  const out=await create(),font=await out.embedFont(StandardFonts.Helvetica);
  const margin=h.integer(arg,0,60)*72/25.4,start=h.integer(num,1,99999);
  for(const [i,f] of items.entries()){
   check(/^image\/(png|jpeg|webp)$/.test(f.type),'Use JPEG, PNG ou WebP.');
   const bitmap=await createImageBitmap(f);
   try{
    check(bitmap.width*bitmap.height<=20000000,'A imagem excede 20 megapixels.');
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0);
    const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.94));check(blob,'Não foi possível ler a imagem.');
    const img=await out.embedJpg(await blob.arrayBuffer());canvas.width=canvas.height=1;
    const landscape=orientation==='Paisagem'||(orientation==='Automática'&&img.width>img.height);
    const p=out.addPage(landscape?[842,595]:[595,842]),{width:w,height:t}=p.getSize();
    const scale=Math.min((w-2*margin)/img.width,(t-2*margin-24)/img.height);
    const width=img.width*scale,height=img.height*scale;
    p.drawImage(img,{x:(w-width)/2,y:12+(t-height)/2,width,height});
    const label=String(start+i);p.drawText(label,{font,size:10,x:(w-font.widthOfTextAtSize(label,10))/2,y:margin+6});
    records.push([f.name,start+i,landscape?'Paisagem':'Retrato']);
   }finally{bitmap.close();}
  }
  file('imagens.pdf',await save(out));table(root,[['Imagem','Página','Formato'],...records]);return;
 }
 let total=0;
 check(r.mode!=='join'||items.length>1,'Escolha pelo menos dois arquivos.');
 check(r.mode!=='split'||items.length===1,'Escolha somente o documento que deseja separar.');
 const docs=[];
 for(const f of items){
  let doc;
  try{doc=await PDFDocument.load(await f.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});}
  catch{throw Error('Confira o documento e a proteção por senha.');}
  const n=N.of,cat=doc.catalog,count=doc.getPageCount();
  total+=count;check(count>0&&total<=1000,'Use de 1 a 1.000 páginas por lote.');
  const bad=cat.has(n('Perms'))||cat.has(n('AcroForm'))||cat.has(n('AF'))||cat.has(n('OpenAction'))||
   doc.context.enumerateIndirectObjects().some(([,v])=>v instanceof PDFDict&&
    (['/Sig','/Filespec','/EmbeddedFile'].includes(String(v.get(n('Type'))))||String(v.get(n('FT')))==='/Sig'||
     ['ByteRange','EmbeddedFiles','JavaScript','JS','XFA'].some(x=>v.has(n(x)))));
  check(!bad,'Use PDFs estáticos, sem assinaturas, anexos, automações ou formulários.');
  docs.push(doc);
 }
 if(r.mode==='compress'){
  for(const [i,d] of docs.entries()){
   const b=await save(d),orig=items[i],smaller=b.size<orig.size;
   file('documento-'+(i+1)+(smaller?'-compacto':'-original')+'.pdf',smaller?b:orig);
   records.push([orig.name,orig.size,Math.min(b.size,orig.size),smaller?'Compactado':'Original mantido']);
  }
  records.unshift(['Documento','Antes (bytes)','Entrega (bytes)','Resultado']);
 }else if(r.mode==='join'){
  const out=await create(),font=await out.embedFont(StandardFonts.Helvetica);
  const clean=s=>{const v=s.normalize('NFC').replace(/[^\x20-\x7E\u00A0-\u00FF]/g,'?');return v.length>64?v.slice(0,61)+'...':v;};
  const heading=(p,s)=>p.drawText(clean(s),{font,size:13,x:46,y:770,color:rgb(.02,.3,.23)});
  const index=out.addPage([595,842]);heading(index,'Sumário - '+arg);
  for(const [i,d] of docs.entries()){
   const name=clean(items[i].name),start=out.getPageCount()+2;
   index.drawText((i+1)+'. '+name,{x:46,y:720-i*29,size:10,font});
   index.drawText(String(start),{x:505,y:720-i*29,size:10,font});
   const div=out.addPage([595,842]);heading(div,arg+' - '+(i+1));
   div.drawText(name,{x:46,y:410,size:11,font});
   for(const p of await out.copyPages(d,d.getPageIndices()))out.addPage(p);
   records.push([items[i].name,start,out.getPageCount()]);
  }
  file('documentos-com-sumario.pdf',await save(out));records.unshift(['Ordem','Início','Fim']);
 }else{
  const specs=lines(arg,2,40);let pages=0;
  for(const [i,[title,span]] of specs.entries()){
   check(/^[a-zA-Z0-9_-]{1,48}$/.test(title),'Use até 48 letras sem acentos, números, hífen ou sublinhado no nome.');
   const indices=[];
   for(const range of span.split(',')){
    const m=range.trim().match(/^(\d{1,4})(?:-(\d{1,4}))?$/);check(m,'Informe intervalos como 1-3,5.');
    const a=Number(m[1]),b=Number(m[2]||m[1]);pages+=b-a+1;
    check(a>=1&&b>=a&&b<=total&&pages<=1000,'Revise os intervalos e o limite de 1.000 páginas.');
    for(let j=a;j<=b;j++)indices.push(j-1);
   }
   const out=await create();for(const p of await out.copyPages(docs[0],indices))out.addPage(p);
   file((i+1)+'-'+title+'.pdf',await save(out));records.push([title,span,indices.length]);
  }
  records.unshift(['Arquivo','Páginas','Quantidade']);
 }
 table(root,records);file('relatorio.csv',csv(records),'text/csv');
}
