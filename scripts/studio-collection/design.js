import {el,field,form,message,output,resetOutput,localImage,makeCanvas,frameImage,toolbar,exportCanvas,button,printResult} from './ui.js';
const id=Number(document.body.dataset.studioId);
const designs={
 41:[1080,1080,'Publicação','Título do post','Mensagem','Assinatura'],
 42:[872,1240,'Panfleto','Título do panfleto','Oferta ou informações','Contato'],
 43:[1063,591,'Cartão de visita','Nome ou marca','Profissão ou atividade','Telefone, e-mail ou endereço'],
 44:[1600,600,'Banner','Título','Mensagem','Chamada final'],
 45:[1080,1350,'Convite','Nome do evento','Data, hora e local','Mensagem aos convidados'],
 46:[900,900,'Logotipo','Iniciais (até 4 caracteres)','Nome da marca','Assinatura opcional'],
 47:[800,400,'Etiqueta','Produto ou identificação','Detalhe','Referência'],
 48:[1404,993,'Certificado','Nome do participante','Atividade ou motivo','Responsável e data'],
 49:[1080,1080,'Anúncio','Nome da oferta','Preço e condições','Chamada para contato']
};
const [width,height,kind,a,b,c]=designs[id];
const {fields,f}=form(renderArt,'Gerar '+kind.toLowerCase());
field(fields,'title',a,'text',{required:true,maxlength:id===46?4:74});
field(fields,'detail',b,'textarea',{required:id!==47,maxlength:200});
field(fields,'foot',c,'text',{maxlength:95});
field(fields,'layout','Composição',id===46?['Círculo','Losango','Quadrado']:['Faixa lateral','Moldura clássica','Blocos de cor']);
field(fields,'color','Cor principal','color',{value:'#124a37'});field(fields,'accent','Cor de destaque','color',{value:'#e9b65a'});
let file;if(id!==46)file=field(fields,'photo','Foto opcional','file',{accept:'image/png,image/jpeg,image/webp'});
if(id===44){field(fields,'width','Largura (px)','number',{value:width,min:200,max:4096,required:true});field(fields,'height','Altura (px)','number',{value:height,min:200,max:4096,required:true});}
let dimensions;
if(id===47)dimensions=field(fields,'format','Tamanho de impressão',[['70x35','70 × 35 mm'],['60x40','60 × 40 mm'],['50x30','50 × 30 mm']]);
let revision=0,timer;
const previewBar=el('div',null,{class:'sc-preview-mode'});
previewBar.append(el('p','Prévia automática · atualizada ao editar'),button('Experimentar exemplo',()=>{
  const sample=id===46?['TM','Minha marca','Feito com cuidado']:id===48?['Nome do participante','Conclusão de curso','Equipe organizadora · 2026']:id===43?['Seu nome','Sua profissão','contato@exemplo.com']:id===45?['Um dia especial','Sábado · 15h · local a definir','Esperamos você!']:['Seu título','Uma mensagem que se destaca','Seu contato ou assinatura'];
  for(const [key,value] of [['title',sample[0]],['detail',sample[1]],['foot',sample[2]]])f.elements.namedItem(key).value=value;
  schedulePreview();
}));
f.prepend(previewBar);
function schedulePreview(){
  const rev=++revision;clearTimeout(timer);resetOutput();message('');
  if(!f.checkValidity())return;
  timer=setTimeout(async()=>{if(rev!==revision)return;try{await renderArt(Object.fromEntries(new FormData(f)));}catch(e){if(rev===revision)message(e.message||'Não foi possível atualizar a prévia.',true);}},240);
}
f.addEventListener('input',schedulePreview);f.addEventListener('change',schedulePreview);
f.addEventListener('submit',()=>{clearTimeout(timer);revision++;},true);
function ink(color){const c=color.slice(1).match(/../g).map(v=>{const n=parseInt(v,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return .2126*c[0]+.7152*c[1]+.0722*c[2]>.179?'#121b16':'#ffffff';}
function lines(ctx,text,max){
  const list=[];let row='';
  for(const word of String(text).trim().split(/\s+/)){const next=row?row+' '+word:word;
    if(ctx.measureText(next).width<=max){row=next;continue;}
    if(row)list.push(row);row='';
    for(const ch of word){if(row&&ctx.measureText(row+ch).width>max){list.push(row);row='';}row+=ch;}
  }if(row)list.push(row);return list;
}
function textBlock(ctx,text,x,y,w,h,initial,weight=500,align='left',family='system-ui'){
  if(!text.trim())return;
  let size=initial,rows=[];
  while(size>=8){ctx.font=weight+' '+size+'px '+family;rows=lines(ctx,text,w);if(rows.length*size*1.21<=h)break;size--;}
  if(rows.length*size*1.21>h)throw Error('Encurte o texto ou aumente a altura da arte.');
  ctx.textAlign=align;ctx.textBaseline='top';
  rows.forEach((line,i)=>ctx.fillText(line,align==='center'?x+w/2:x,y+i*size*1.21));
}
async function renderArt(d){
  const rev=revision;let w=Number(d.width)||width,h=Number(d.height)||height,mm=null;
  if(dimensions){mm=dimensions.value.split('x').map(Number);w=mm[0]*12;h=mm[1]*12;}
  if(w*h>10000000)throw Error('O banner pode ter até 10 megapixels.');
  const photo=file?.files[0]?await localImage(file.files[0]):null;if(rev!==revision)return;
  const canvas=makeCanvas(w,h,kind+' personalizado'),ctx=canvas.getContext('2d'),s=Math.min(w,h),pad=Math.round(s*.075),minSize=Math.round(s*.085);
  ctx.fillStyle=id===48||id===46?'#fffdf7':d.color;ctx.fillRect(0,0,w,h);
  if(id===46){const mid=w/2,y=h*.34,r=s*.225;ctx.fillStyle=d.color;ctx.beginPath();
    if(d.layout==='Círculo')ctx.arc(mid,y,r,0,Math.PI*2);else if(d.layout==='Losango'){ctx.moveTo(mid,y-r);ctx.lineTo(mid+r,y);ctx.lineTo(mid,y+r);ctx.lineTo(mid-r,y);ctx.closePath();}else ctx.rect(mid-r,y-r,r*2,r*2);ctx.fill();
    ctx.fillStyle=ink(d.color);textBlock(ctx,d.title,mid-r*.72,y-r*.45,r*1.44,r*.95,r*.85,800,'center');
    ctx.fillStyle='#182a20';textBlock(ctx,d.detail,pad,h*.61,w-2*pad,h*.2,minSize,800,'center');ctx.fillStyle='#364a3d';textBlock(ctx,d.foot,pad,h*.84,w-2*pad,h*.1,s*.04,500,'center');
  }else if(id===48){
    ctx.strokeStyle=d.color;ctx.lineWidth=s*.008;ctx.strokeRect(pad/2,pad/2,w-pad,h-pad);
    ctx.fillStyle=d.accent;ctx.fillRect(w*.35,h*.15,w*.3,s*.013);ctx.fillStyle='#142c20';
    textBlock(ctx,'CERTIFICADO',pad,h*.2,w-2*pad,h*.11,s*.072,650,'center','Georgia');
    textBlock(ctx,d.title,pad,h*.36,w-2*pad,h*.18,s*.09,750,'center','Georgia');textBlock(ctx,d.detail,pad,h*.56,w-2*pad,h*.18,s*.04,450,'center');textBlock(ctx,d.foot,pad,h*.84,w-2*pad,h*.1,s*.035,550,'center');
    if(photo)frameImage(ctx,photo,w*.44,h*.035,w*.12,h*.09);
  }else{
    let x=pad,y=pad,tw=w-2*pad,th=h-2*pad;
    if(photo&&w>=h*1.15){const start=Math.round(w*.62);frameImage(ctx,photo,start,0,w-start,h);tw=start-2*pad;}
    else if(photo){const cut=Math.round(h*.33);frameImage(ctx,photo,0,0,w,cut);y=cut+pad*.65;th=h-y-pad;}
    ctx.fillStyle=d.accent;
    if(d.layout==='Moldura clássica'){ctx.strokeStyle=d.accent;ctx.lineWidth=Math.max(3,s*.009);ctx.strokeRect(x-pad*.42,y-pad*.34,tw+pad*.84,th+pad*.68);}
    else if(d.layout==='Blocos de cor'){ctx.fillRect(x,y,tw*.26,s*.035);y+=s*.065;th-=s*.065;}
    else ctx.fillRect(0,y,s*.025,th);
    ctx.fillStyle=ink(d.color);textBlock(ctx,d.title,x,y,tw,th*.45,minSize*1.2,800);textBlock(ctx,d.detail,x,y+th*.49,tw,th*.29,minSize*.62,500);textBlock(ctx,d.foot,x,y+th*.83,tw,th*.17,minSize*.50,650);
  }
  if(mm||id===43||id===48){const physical=mm|| (id===43?[90,50]:[277,196]);canvas.style.setProperty('--print-art-width',physical[0]+'mm');canvas.style.setProperty('--print-art-height',physical[1]+'mm');canvas.className='sc-print-art';}
  output(canvas,el('p',w+' × '+h+' px'+(mm?' · '+mm.join(' × ')+' mm':''),{class:'sc-screen-only'}),toolbar(exportCanvas(canvas,document.body.dataset.studioSlug),button('Imprimir arte',printResult)));message('Arte pronta para exportar.');
}
