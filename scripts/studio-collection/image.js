import {el,field,form,message,output,resetOutput,button,toolbar,localImage,makeCanvas,frameImage,exportCanvas,download,canvasBlob} from './ui.js';
import {archive} from './zip.js';
import {removeColor,sharpen} from './image-pixels.js';
const id=Number(document.body.dataset.studioId),multi=id===17||id===20;
let revision=0,reference=null,referenceFile=null,timer;
const {fields,f}=form(run,id===20?'Processar imagens':'Gerar imagem');
const files=field(fields,'photos',multi?'Fotos':'Foto original','file',{accept:'image/png,image/jpeg,image/webp',multiple:multi,required:true,hint:multi?'As imagens entram na ordem da seleção. Até nove fotos e 40 MB no total.':'JPG, PNG ou WebP de até 16 MB.'});
const dials=new Map();
function makeRange(key,label,min,max,value){
  const input=field(fields,key,label,'number',{min,max,value,step:1,required:true});
  const row=el('div',null,{class:'sc-photo-dial'});
  // The named number field is authoritative, including native validation.
  const slider=el('input',null,{type:'range',min,max,value,step:1,'aria-label':label+' · controle deslizante'});
  const wrapper=input.parentElement;
  fields.append(row);row.append(wrapper,slider);
  dials.set(input,slider);
  slider.addEventListener('input',()=>{input.value=slider.value;});
  input.addEventListener('input',()=>{if(input.validity.valid)slider.value=input.value;});
}
let color,sample,version=0;
if(id===14){
  color=field(fields,'color','Cor do fundo','color',{value:'#ffffff'});makeRange('tolerance','Tolerância de cor (0 a 160)',0,160,40);makeRange('feather','Suavização de bordas (%)',0,100,0);
  makeRange('spill','Reduzir halo de cor (%)',0,100,0);
  fields.append(el('small','Se ficar um contorno da cor do fundo, aumente aos poucos. Funciona melhor em fundos uniformes.'));
  field(fields,'mode','Área a remover',[['edge','Somente o fundo conectado às bordas'],['all','Todas as áreas da mesma cor']]);
  sample=makeCanvas(1,1,'Prévia para escolher a cor do fundo');sample.hidden=true;fields.append(el('small','Toque na foto original para escolher a cor ou use o seletor acima.'));
  sample.addEventListener('click',e=>{const rect=sample.getBoundingClientRect();if(!rect.width)return;
    const x=Math.min(sample.width-1,Math.max(0,Math.floor((e.clientX-rect.left)*sample.width/rect.width))),y=Math.min(sample.height-1,Math.max(0,Math.floor((e.clientY-rect.top)*sample.height/rect.height)));
    if(!reference)return;
    const pixel=makeCanvas(1,1,'Amostra de cor').getContext('2d');
    pixel.drawImage(reference,Math.floor(x*reference.naturalWidth/sample.width),Math.floor(y*reference.naturalHeight/sample.height),1,1,0,0,1,1);
    const rgb=pixel.getImageData(0,0,1,1).data;
    if(!rgb[3]){message('Escolha um ponto visível da foto.');return;}
    color.value='#'+[...rgb.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('');remember();updatePreview();message('Cor selecionada · '+color.value);
  });
}
if(id!==14){
  sample=makeCanvas(1,1,'Prévia da primeira foto selecionada');sample.hidden=true;
}
if(id===15){makeRange('brightness','Brilho (%)',25,200,100);makeRange('contrast','Contraste (%)',25,200,100);makeRange('saturation','Saturação (%)',0,200,100);makeRange('warmth','Temperatura de cor',-100,100,0);makeRange('shadows','Sombras',-100,100,0);makeRange('highlights','Realces',-100,100,0);makeRange('sharp','Nitidez adaptativa (%)',0,100,0);}
if(id===17){makeRange('columns','Colunas',1,4,2);makeRange('gap','Espaçamento (px)',0,60,12);field(fields,'back','Cor entre fotos','color',{value:'#ffffff'});field(fields,'framing','Enquadramento',[['cover','Preencher e recortar o centro'],['contain','Mostrar a foto inteira']]);field(fields,'cell','Resolução por foto',[['420','Padrão · 420 px'],['640','Alta · 640 px'],['900','Detalhada · 900 px']]);}
if(id===19){field(fields,'scale','Ampliação',[['2','2 vezes'],['3','3 vezes'],['4','4 vezes']]);makeRange('sharp','Nitidez adaptativa (%)',0,100,30);fields.append(el('small','A ampliação interpola os pixels existentes.')); }
if(id===20){makeRange('edge','Maior dimensão em pixels',64,4096,1200);field(fields,'format','Formato de saída',[['image/jpeg','JPG com fundo branco'],['image/png','PNG com transparência']]);field(fields,'quality','Qualidade JPG',[['0.9','Alta · 90%'],['0.98','Máxima · 98%'],['0.75','Compacta · 75%']]);fields.append(el('small','A qualidade JPG não altera arquivos PNG.'));}
// In-memory history contains only adjustment values, never files or pixels.
const settings=[...fields.querySelectorAll('[name]')].filter(node=>node!==files);
const snapshot=()=>settings.map(node=>node.value);
const defaults=snapshot();
let history=[defaults],position=0;
const equal=(a,b)=>a.every((v,i)=>v===b[i]);
function historyButton(label,action){
  const b=el('button',label,{type:'button',class:'sc-secondary'});
  b.addEventListener('click',action);
  return b;
}
const undo=historyButton('Desfazer',()=>applySettings(history[--position]));
const redo=historyButton('Refazer',()=>applySettings(history[++position]));
const reset=historyButton('Restaurar padrões',()=>{applySettings(defaults);remember();});
const actions=toolbar(undo,redo,reset);
actions.classList.add('sc-photo-history');
fields.append(actions);
function refreshActions(){
  undo.disabled=position===0;
  redo.disabled=position===history.length-1;
  reset.disabled=equal(defaults,snapshot());
}
function applySettings(state){
  settings.forEach((node,i)=>{node.value=state[i];if(dials.has(node))dials.get(node).value=state[i];});
  refreshActions();
  updatePreview();
}
function remember(){
  const state=snapshot();
  if(settings.every(node=>node.validity.valid)&&!equal(history[position],state)){
    history.length=position+1;
    history.push(state);
    if(history.length>31)history.shift();
    position=history.length-1;
  }
  refreshActions();
}
refreshActions();
const live=makeCanvas(1,1,'Prévia dos ajustes em resolução reduzida');
const workspace=el('div',null,{class:'sc-image-comparison',id:'sc-photo-preview',role:'group',tabindex:'-1','aria-label':'Conferir as imagens'});
const originalPanel=el('section',null,{class:'sc-image-live',hidden:true});
const originalInfo=el('small');
originalPanel.append(el('strong',multi?'Primeira foto original':'Original'),sample,originalInfo);
const livePanel=el('section',null,{class:'sc-image-live',hidden:true}),liveInfo=el('small'),liveDetails=el('div',null,{class:'sc-image-dimensions'});
livePanel.append(el('strong','Prévia do resultado'),live,liveInfo,liveDetails);
// Once a real image is available the adjacent space belongs to the editor.
// Keep both canvases mounted so picking a colour and changing layout are safe.
f.parentElement.classList.add('sc-photo-editor');
f.after(workspace);
const jump=el('button','Ver prévia ↓',{type:'button',class:'sc-photo-jump','aria-controls':workspace.id});
const back=el('button','Voltar aos ajustes ↑',{type:'button',class:'sc-photo-jump','aria-controls':'sc-input'});
files.parentElement.after(jump);
workspace.append(originalPanel,livePanel,back);
function reveal(node){
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'start',behavior:'instant'});
}
jump.addEventListener('click',()=>reveal(workspace));
back.addEventListener('click',()=>reveal(jump));
function invalidate(){revision++;message('');resetOutput();clearTimeout(timer);livePanel.hidden=true;liveDetails.replaceChildren();}
const dimensions=(w,h)=>w+' × '+h+' px';
function fitPreview(w,h){const k=Math.min(1,600/w,450/h);return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];}
function collageGeometry(count,data){
 const cols=Math.min(+data.columns,count),rows=Math.ceil(count/cols),cell=Number(data.cell||420),gap=+data.gap;
 return {cols,rows,cell,gap,w:cols*cell+(cols+1)*gap,h:rows*cell+(rows+1)*gap};
}
function drawCell(ctx,img,g,index,data){
 const x=g.gap+(index%g.cols)*(g.cell+g.gap),y=g.gap+Math.floor(index/g.cols)*(g.cell+g.gap);
 if(data.framing!=='contain')return frameImage(ctx,img,x,y,g.cell,g.cell);
 const k=g.cell/Math.max(img.naturalWidth,img.naturalHeight);
 const w=img.naturalWidth*k,h=img.naturalHeight*k;
 ctx.drawImage(img,x+(g.cell-w)/2,y+(g.cell-h)/2,w,h);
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
 if(id===14||((id===15||id===19)&&+data.sharp)){
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   if(id===14)removeColor(pixels,data.color,+data.tolerance,data.mode==='edge',+data.feather,+data.spill);
   else sharpen(pixels,+data.sharp/100);
   ctx.putImageData(pixels,0,0);
 }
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
     drawCell(ctx,img,g,i,data);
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
    if(tw*th>12000000||Math.max(tw,th)>10000){
      message('A saída de '+dimensions(tw,th)+' supera 12 megapixels ou 10.000 px de lado. Reduza o arquivo ou a ampliação.',true);
      return;
    }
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
f.addEventListener('input',event=>{if(event.target===files){invalidate();reference=null;referenceFile=null;version++;sample.hidden=true;originalPanel.hidden=true;}else{refreshActions();updatePreview();}});
f.addEventListener('change',event=>{if(event.target!==files){remember();updatePreview();}});
f.addEventListener('submit',()=>{clearTimeout(timer);},true);
files.addEventListener('change',async()=>{invalidate();history=[settings.every(n=>n.validity.valid)?snapshot():defaults];position=0;refreshActions();const epoch=++version;reference=null;referenceFile=null;message('');if(sample)sample.hidden=true;originalPanel.hidden=true;if(!sample||!files.files[0])return;try{const img=await localImage(files.files[0]);if(epoch!==version)return;reference=img;referenceFile=files.files[0];const k=Math.min(1,550/img.naturalWidth,340/img.naturalHeight);sample.width=Math.max(1,Math.round(img.naturalWidth*k));sample.height=Math.max(1,Math.round(img.naturalHeight*k));sample.getContext('2d').drawImage(img,0,0,sample.width,sample.height);sample.hidden=false;originalInfo.textContent=dimensions(img.naturalWidth,img.naturalHeight);originalPanel.hidden=false;updatePreview();}catch(e){if(epoch===version)message(e.message,true);}});
function adjustTone(canvas,warmth,shadows,highlights){
 if(!warmth&&!shadows&&!highlights)return;
 const ctx=canvas.getContext('2d'),image=ctx.getImageData(0,0,canvas.width,canvas.height),a=image.data;
 for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const l=(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])/255;const delta=shadows*.65*(1-l)**3+highlights*.65*l**3;const t=warmth*.3*4*l*(1-l);a[i]+=delta+t;a[i+1]+=delta;a[i+2]+=delta-t;}
 ctx.putImageData(image,0,0);
}
function inspect(label,options){
 const control=button(label,async()=>{
   const {inspectImage}=await import('./image-inspector.js');
   if(control.isConnected)await inspectImage(control,options);
 });
 control.classList.add('sc-photo-open');
 control.setAttribute('aria-haspopup','dialog');
 return control;
}
async function run(data){
  const rev=revision,items=[...files.files];if(!items.length||items.length>9||items.reduce((n,f)=>n+f.size,0)>40*1024*1024)throw Error('Escolha de uma a nove fotos, com até 40 MB no total.');
  if(id===17&&items.length<2)throw Error('Escolha pelo menos duas fotos para a colagem.');
  if(id===20){
    const batch=[],thumb=makeCanvas(600,Math.ceil(Math.min(items.length,3))*180,'Prévia de até três imagens processadas'),tc=thumb.getContext('2d');
    tc.fillStyle='#eef4ef';tc.fillRect(0,0,thumb.width,thumb.height);
    for(const [i,file] of items.entries()){
      const img=await localImage(file);
      if(rev!==revision)return;
      const [w,h]=batchGeometry(img,data),c=makeCanvas(w,h,'Foto convertida'),ctx=c.getContext('2d');
      drawBatch(ctx,img,0,0,w,h,data.format);
      const blob=await canvasBlob(c,data.format,Number(data.quality||.9));
      c.width=1;
      if(rev!==revision)return;
      if(blob.type!==data.format)throw Error('O navegador não conseguiu converter para o formato escolhido.');
      batch.push({name:String(i+1).padStart(2,'0')+'-'+file.name.replace(/\.[^.]*$/,'').replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,60)+(data.format==='image/png'?'.png':'.jpg'),blob,w,h});
      if(i<3){
        // Show the encoded file, including compression artifacts.
        const bitmap=await createImageBitmap(blob);
        try{
          if(rev!==revision)return;
          const scale=Math.min(580/w,160/h);
          tc.drawImage(bitmap,(600-w*scale)/2,i*180+(180-h*scale)/2,w*scale,h*scale);
        }finally{bitmap.close();}
      }
    }
    const zip=await archive(batch);if(rev!==revision)return;
    const rows=batch.map(({name,blob,w,h},i)=>{
      const row=el('article',null,{class:'sc-batch-file'});
      const view=inspect('Comparar',{source:items[i],result:blob,name});
      const save=button('Baixar',()=>download(blob,name));
      view.setAttribute('aria-label','Comparar '+name);
      save.setAttribute('aria-label','Baixar '+name);
      row.append(el('strong',name),el('small',dimensions(w,h)+' · '+(blob.size/1024).toFixed(1)+' KB'),toolbar(view,save));
      return row;
    });
    output(thumb,el('p','Prévia de '+Math.min(batch.length,3)+' de '+batch.length+' imagem(ns) processada(s).'),
      el('p',batch.length+' arquivo(s) preparado(s) · '+(zip.size/1024/1024).toFixed(2)+' MB no ZIP.'),
      button('Baixar imagens em ZIP',()=>download(zip,'imagens-tamao.zip'),true),...rows);
    message('Lote concluído.');return;
  }
  const img=reference&&referenceFile===items[0]?reference:await localImage(items[0]);if(rev!==revision)return;let canvas;
  if(id===17){const g=collageGeometry(items.length,data),{w,h}=g;canvas=makeCanvas(w,h,'Colagem de fotos');const ctx=canvas.getContext('2d');ctx.fillStyle=data.back;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    for(const [i,file] of items.entries()){const photo=i===0?img:await localImage(file);if(rev!==revision)return;drawCell(ctx,photo,g,i,data);}
  }else{const k=id===19?+data.scale:1,w=img.naturalWidth*k,h=img.naturalHeight*k;if(w*h>12000000||Math.max(w,h)>10000)throw Error('A saída supera 12 megapixels ou 10.000 px de lado. Reduza o arquivo ou a ampliação.');
    canvas=makeCanvas(w,h,'Resultado da edição');drawSingle(canvas,img,data);
  }
  if(rev!==revision)return;
  const comparison=el('details');comparison.append(el('summary','Ver foto original'));img.className='sample-image';comparison.append(img);
  const view=inspect(id===17?'Ampliar colagem':'Comparar antes e depois',{
    source:id===17?null:img,result:canvas,name:document.body.dataset.studioSlug+'.png'
  });
  output(canvas,el('p',dimensions(canvas.width,canvas.height)),toolbar(view,exportCanvas(canvas,document.body.dataset.studioSlug)),...(id===17?[]:[comparison]));
  message('Imagem pronta.');
}
