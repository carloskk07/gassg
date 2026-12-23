import {el,field,form,message,output,resetOutput,button,toolbar,localImage,makeCanvas,frameImage,exportCanvas,download,canvasBlob} from './ui.js';
import {archive} from './zip.js';
const id=Number(document.body.dataset.studioId),multi=id===17||id===20;
let revision=0,reference=null,referenceFile=null,timer;
const {fields,f}=form(run,id===20?'Processar imagens':'Gerar imagem');
const files=field(fields,'photos',multi?'Fotos':'Foto original','file',{accept:'image/png,image/jpeg,image/webp',multiple:multi,required:true,hint:multi?'As imagens entram na ordem da seleção. Até nove fotos e 40 MB no total.':'JPG, PNG ou WebP de até 16 MB.'});
const makeRange=(key,label,min,max,value)=>field(fields,key,label,'number',{min,max,value,step:1,required:true});
let color,sample,version=0;
if(id===14){
  color=field(fields,'color','Cor do fundo','color',{value:'#ffffff'});makeRange('tolerance','Tolerância de cor (0 a 160)',0,160,40);makeRange('feather','Suavização de bordas',0,100,0);
  field(fields,'mode','Área a remover',[['edge','Somente o fundo conectado às bordas'],['all','Todas as áreas da mesma cor']]);
  sample=makeCanvas(1,1,'Prévia para escolher a cor do fundo');sample.hidden=true;fields.append(el('small','Clique na prévia para colher uma cor, ou use o seletor acima.'),sample);
  sample.addEventListener('click',e=>{const rect=sample.getBoundingClientRect();if(!rect.width)return;
    const x=Math.min(sample.width-1,Math.max(0,Math.floor((e.clientX-rect.left)*sample.width/rect.width))),y=Math.min(sample.height-1,Math.max(0,Math.floor((e.clientY-rect.top)*sample.height/rect.height)));
    const rgb=sample.getContext('2d').getImageData(x,y,1,1).data;color.value='#'+[...rgb.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('');updatePreview();message('Cor selecionada: '+color.value);
  });
}
if(id!==14){
  sample=makeCanvas(1,1,'Prévia da primeira foto selecionada');sample.hidden=true;
  fields.append(el('small',multi?'Prévia da primeira foto selecionada.':'Prévia da foto original.'),sample);
}
if(id===15){makeRange('brightness','Brilho (%)',25,200,100);makeRange('contrast','Contraste (%)',25,200,100);makeRange('saturation','Saturação (%)',0,200,100);makeRange('warmth','Temperatura de cor',-100,100,0);makeRange('shadows','Sombras',-100,100,0);makeRange('highlights','Realces',-100,100,0);}
if(id===17){makeRange('columns','Colunas',1,4,2);makeRange('gap','Espaçamento (px)',0,60,12);field(fields,'back','Cor entre fotos','color',{value:'#ffffff'});field(fields,'cell','Resolução por foto',[['420','Padrão · 420 px'],['640','Alta · 640 px'],['900','Detalhada · 900 px']]);}
if(id===19){field(fields,'scale','Ampliação',[['2','2 vezes'],['3','3 vezes'],['4','4 vezes']]);makeRange('sharp','Nitidez (%)',0,100,30);fields.append(el('small','A ampliação interpola os pixels existentes.')); }
if(id===20){makeRange('edge','Maior dimensão em pixels',64,4096,1200);field(fields,'format','Formato de saída',[['image/jpeg','JPG com fundo branco'],['image/png','PNG com transparência']]);field(fields,'quality','Qualidade JPG',[['0.9','Alta · 90%'],['0.98','Máxima · 98%'],['0.75','Compacta · 75%']]);fields.append(el('small','A qualidade JPG não altera arquivos PNG.'));}
const live=makeCanvas(1,1,'Prévia dos ajustes em resolução reduzida');
const workspace=el('div',null,{class:'sc-image-comparison'});
const originalPanel=el('section',null,{class:'sc-image-live',hidden:true});
const originalInfo=el('small');
originalPanel.append(el('strong',multi?'Primeira foto original':'Original'),sample,originalInfo);
const livePanel=el('section',null,{class:'sc-image-live',hidden:true}),liveInfo=el('small'),liveDetails=el('div',null,{class:'sc-image-dimensions'});
livePanel.append(el('strong','Prévia do resultado'),live,liveInfo,liveDetails);
workspace.append(originalPanel,livePanel);fields.append(workspace);
function invalidate(){revision++;resetOutput();clearTimeout(timer);livePanel.hidden=true;liveDetails.replaceChildren();}
const dimensions=(w,h)=>w+' × '+h+' px';
function fitPreview(w,h){const k=Math.min(1,600/w,450/h);return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];}
function collageGeometry(count,data){
 const cols=Math.min(+data.columns,count),rows=Math.ceil(count/cols),cell=Number(data.cell||420),gap=+data.gap;
 return {cols,rows,cell,gap,w:cols*cell+(cols+1)*gap,h:rows*cell+(rows+1)*gap};
}
function batchGeometry(img,data){
 const k=Math.min(1,Number(data.edge)/Math.max(img.naturalWidth,img.naturalHeight));
 return [Math.max(1,Math.round(img.naturalWidth*k)),Math.max(1,Math.round(img.naturalHeight*k))];
}
function drawBatch(ctx,img,x,y,w,h,format){
 if(format==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(x,y,w,h);}
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,x,y,w,h);
}
function drawSingle(canvas,img,data){
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(id===15)ctx.filter='brightness('+data.brightness+'%) contrast('+data.contrast+'%) saturate('+data.saturation+'%)';
 ctx.drawImage(img,0,0,canvas.width,canvas.height);
 if(id===15)adjustTone(canvas,Number(data.warmth||0),Number(data.shadows||0),Number(data.highlights||0));
 if(id===14)removeColor(canvas,data.color,+data.tolerance,data.mode==='edge',Number(data.feather||0));
 if(id===19)sharpen(canvas,+data.sharp/100);
}
function updatePreview(){
 invalidate();
 const items=[...files.files];
 if(!reference||referenceFile!==items[0]||!f.checkValidity()||items.length>9||items.reduce((n,file)=>n+file.size,0)>40*1024*1024||(id===17&&items.length<2))return;
 const rev=revision,source=reference;
 const current=()=>rev===revision&&source===reference;
 timer=setTimeout(async()=>{
  if(!current())return;
  try{
   const data=Object.fromEntries(new FormData(f)),w=source.naturalWidth,h=source.naturalHeight;
   let info,details=[];
   // Render in a detached canvas. A stale asynchronous decode cannot mutate the visible preview.
   const draft=makeCanvas(1,1,'Prévia temporária');
   if(id===17){
    const g=collageGeometry(items.length,data);[draft.width,draft.height]=fitPreview(g.w,g.h);
    const ctx=draft.getContext('2d');ctx.scale(draft.width/g.w,draft.height/g.h);ctx.fillStyle=data.back;ctx.fillRect(0,0,g.w,g.h);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    for(const [i,file] of items.entries()){
     const img=i===0?source:await localImage(file);if(!current())return;
     frameImage(ctx,img,g.gap+(i%g.cols)*(g.cell+g.gap),g.gap+Math.floor(i/g.cols)*(g.cell+g.gap),g.cell,g.cell);
    }
    info='Saída PNG · '+dimensions(g.w,g.h)+' · '+items.length+' fotos';
   }else if(id===20){
    const count=Math.min(items.length,3),height=count*180;[draft.width,draft.height]=fitPreview(600,height);
    const ctx=draft.getContext('2d');ctx.scale(draft.width/600,draft.height/height);ctx.fillStyle='#eef4ef';ctx.fillRect(0,0,600,height);
    for(const [i,file] of items.entries()){
     const img=i===0?source:await localImage(file);if(!current())return;
     const [tw,th]=batchGeometry(img,data);details.push((i+1)+'. '+file.name+' · '+dimensions(tw,th));
     if(i<count){const k=Math.min(580/tw,160/th);drawBatch(ctx,img,(600-tw*k)/2,i*180+(180-th*k)/2,tw*k,th*k,data.format);}
    }
    info=(data.format==='image/png'?'PNG':'JPG')+' · '+items.length+' arquivos · prévia de '+count+' imagens';
   }else{
    const k=id===19?Number(data.scale):1,tw=w*k,th=h*k;
    if(tw*th>12000000||Math.max(tw,th)>10000)return;
    [draft.width,draft.height]=fitPreview(tw,th);drawSingle(draft,source,data);
    info='Saída PNG · '+dimensions(tw,th);
   }
   if(!current())return;
   live.width=draft.width;live.height=draft.height;live.getContext('2d').drawImage(draft,0,0);
   liveInfo.textContent=info+' · visualização reduzida quando necessário.';
   liveDetails.replaceChildren(...details.map(t=>el('small',t)));livePanel.hidden=false;
  }catch(e){if(current()){livePanel.hidden=true;message(e.message||'Não foi possível mostrar a prévia.',true);}}
 },160);
}
f.addEventListener('input',event=>{if(event.target===files){invalidate();reference=null;referenceFile=null;version++;sample.hidden=true;originalPanel.hidden=true;}else updatePreview();});
f.addEventListener('change',event=>{if(event.target!==files)updatePreview();});
f.addEventListener('submit',()=>{clearTimeout(timer);},true);
files.addEventListener('change',async()=>{invalidate();const epoch=++version;reference=null;referenceFile=null;message('');if(sample)sample.hidden=true;originalPanel.hidden=true;if(!sample||!files.files[0])return;try{const img=await localImage(files.files[0]);if(epoch!==version)return;reference=img;referenceFile=files.files[0];const k=Math.min(1,550/img.naturalWidth,340/img.naturalHeight);sample.width=Math.max(1,Math.round(img.naturalWidth*k));sample.height=Math.max(1,Math.round(img.naturalHeight*k));sample.getContext('2d').drawImage(img,0,0,sample.width,sample.height);sample.hidden=false;originalInfo.textContent=dimensions(img.naturalWidth,img.naturalHeight);originalPanel.hidden=false;updatePreview();}catch(e){if(epoch===version)message(e.message,true);}});
function adjustTone(canvas,warmth,shadows,highlights){
 if(!warmth&&!shadows&&!highlights)return;
 const ctx=canvas.getContext('2d'),image=ctx.getImageData(0,0,canvas.width,canvas.height),a=image.data;
 for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const l=(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])/255;const delta=shadows*.65*(1-l)**3+highlights*.65*l**3;const t=warmth*.3*4*l*(1-l);a[i]+=delta+t;a[i+1]+=delta;a[i+2]+=delta-t;}
 ctx.putImageData(image,0,0);
}
function removeColor(canvas,hex,tolerance,edges,feather=0){
  const ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,canvas.width,canvas.height),a=pixels.data,w=canvas.width,h=canvas.height,match=hex.match(/[a-f\d]{2}/gi).map(n=>parseInt(n,16));
  const same=i=>Math.abs(a[i*4]-match[0])<=tolerance&&Math.abs(a[i*4+1]-match[1])<=tolerance&&Math.abs(a[i*4+2]-match[2])<=tolerance;
  if(edges){const seen=new Uint8Array(w*h),queue=new Uint32Array(w*h);let take=0,add=0;
    const visit=i=>{if(seen[i])return;seen[i]=1;if(a[4*i+3]===0||same(i)){a[4*i+3]=0;queue[add++]=i;}};
    for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
    while(take<add){const i=queue[take++],x=i%w;if(x)visit(i-1);if(x<w-1)visit(i+1);if(i>=w)visit(i-w);if(i+w<w*h)visit(i+w);}
  }else for(let i=0;i<w*h;i++)if(same(i))a[i*4+3]=0;
  if(feather){const mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)mask[i]=a[i*4+3];const band=feather*.8;for(let i=0;i<mask.length;i++){if(!mask[i])continue;const x=i%w;if(!((x>0&&!mask[i-1])||(x<w-1&&!mask[i+1])||(i>=w&&!mask[i-w])||(i+w<mask.length&&!mask[i+w])))continue;const d=Math.max(...match.map((v,k)=>Math.abs(a[i*4+k]-v)));const coverage=Math.max(0,Math.min(1,(d-tolerance)/band));a[i*4+3]=Math.round(mask[i]*coverage);}}
  ctx.putImageData(pixels,0,0);
}
function sharpen(canvas,amount){
  if(!amount)return;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,image=ctx.getImageData(0,0,w,h),dst=image.data,src=new Uint8ClampedArray(dst);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=4*(y*w+x);for(let c=0;c<3;c++)dst[i+c]=src[i+c]+amount*(4*src[i+c]-src[i+c-4]-src[i+c+4]-src[i+c-w*4]-src[i+c+w*4])/4;}
  ctx.putImageData(image,0,0);
}
async function run(data){
  const rev=revision,items=[...files.files];if(!items.length||items.length>9||items.reduce((n,f)=>n+f.size,0)>40*1024*1024)throw Error('Escolha de uma a nove fotos, com até 40 MB no total.');
  if(id===17&&items.length<2)throw Error('Escolha pelo menos duas fotos para a colagem.');
  if(id===20){
    const batch=[],thumb=makeCanvas(600,Math.ceil(Math.min(items.length,3))*180,'Prévia de até três imagens processadas'),tc=thumb.getContext('2d');
    tc.fillStyle='#eef4ef';tc.fillRect(0,0,thumb.width,thumb.height);
    for(const [i,file] of items.entries()){
      const img=await localImage(file),[w,h]=batchGeometry(img,data),c=makeCanvas(w,h,'Foto convertida'),ctx=c.getContext('2d');
      drawBatch(ctx,img,0,0,w,h,data.format);
      batch.push({name:String(i+1).padStart(2,'0')+'-'+file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,60)+(data.format==='image/png'?'.png':'.jpg'),blob:await canvasBlob(c,data.format,Number(data.quality||.9))});
      if(i<3){const scale=Math.min(580/c.width,160/c.height);tc.drawImage(c,(600-c.width*scale)/2,i*180+(180-c.height*scale)/2,c.width*scale,c.height*scale);}
      c.width=1;if(rev!==revision)return;
    }
    const zip=await archive(batch);if(rev!==revision)return;
    output(thumb,el('p','Prévia de '+Math.min(batch.length,3)+' de '+batch.length+' imagem(ns) processada(s).'),el('p',batch.length+' arquivo(s) preparado(s) · '+(zip.size/1024/1024).toFixed(2)+' MB no ZIP.'),...batch.map(x=>el('p',x.name+' · '+(x.blob.size/1024).toFixed(1)+' KB')),button('Baixar imagens em ZIP',()=>download(zip,'imagens-tamao.zip'),true));message('Lote concluído.');return;
  }
  const img=reference&&referenceFile===items[0]?reference:await localImage(items[0]);if(rev!==revision)return;let canvas;
  if(id===17){const {cols,cell,gap,w,h}=collageGeometry(items.length,data);canvas=makeCanvas(w,h,'Colagem de fotos');const ctx=canvas.getContext('2d');ctx.fillStyle=data.back;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    for(const [i,file] of items.entries()){frameImage(ctx,i===0?img:await localImage(file),gap+(i%cols)*(cell+gap),gap+Math.floor(i/cols)*(cell+gap),cell,cell);if(rev!==revision)return;}
  }else{const k=id===19?+data.scale:1,w=img.naturalWidth*k,h=img.naturalHeight*k;if(w*h>12000000||Math.max(w,h)>10000)throw Error('A saída supera 12 megapixels ou 10.000 px de lado. Reduza o arquivo ou a ampliação.');
    canvas=makeCanvas(w,h,'Resultado da edição');drawSingle(canvas,img,data);
  }
  if(rev!==revision)return;
  const comparison=el('details');comparison.append(el('summary','Ver foto original'));img.className='sample-image';comparison.append(img);
  output(canvas,el('p',canvas.width+' × '+canvas.height+' px'),...(id===17?[]:[comparison]),exportCanvas(canvas,document.body.dataset.studioSlug));message('Imagem pronta.');
}
