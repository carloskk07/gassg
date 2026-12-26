// Loaded on demand by both families of image editors. The inspection surface
// never replaces the export canvas, changes its pixels or re-encodes a file.
const styles=`
html:has(dialog.ts-proof[open]){overflow:hidden}
dialog.ts-proof{box-sizing:border-box;border:1px solid #456257;border-radius:20px;color:#f5faf7;background:#0b2922;padding:clamp(12px,2vw,22px);margin:auto;width:min(1190px,96vw);height:min(920px,94vh);height:min(920px,94dvh);max-width:none;max-height:none;font:500 15px/1.35 system-ui;box-shadow:0 24px 85px #071b18a6;overscroll-behavior:contain}
dialog.ts-proof::backdrop{background:#031d19c7}
dialog.ts-proof[open]{display:flex;flex-direction:column;gap:12px}
dialog.ts-proof *{box-sizing:border-box}
dialog.ts-proof .proof-head,dialog.ts-proof .proof-bar,dialog.ts-proof .proof-split{display:flex;align-items:center;gap:8px;justify-content:space-between;min-width:0}
dialog.ts-proof .proof-title{min-width:0}
dialog.ts-proof strong,dialog.ts-proof small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#f7fffc}
dialog.ts-proof strong{font-size:1.07rem}
dialog.ts-proof small{color:#cde3d8;font-size:.85rem}
dialog.ts-proof :is(select,button){appearance:auto;font:600 .9rem system-ui;background:#173d34;border:1px solid #729387;color:#fff;padding:8px 12px;min-height:44px;min-width:0;border-radius:11px;cursor:pointer;margin:0;width:auto;box-shadow:none}
dialog.ts-proof button[aria-pressed=true],dialog.ts-proof button:hover{background:#ffdf98;color:#103a2f;border-color:#ffdf98}
dialog.ts-proof :focus-visible{outline:3px solid #ffdc89;outline-offset:2px}
dialog.ts-proof .proof-bar{flex-wrap:wrap;justify-content:flex-start;gap:6px}
dialog.ts-proof .proof-bar label{display:flex;align-items:center;gap:6px;margin:0 0 0 auto;font:inherit;color:#e1f4e9}
dialog.ts-proof .proof-view{flex:1;min-height:120px;min-width:0;position:relative;border-radius:12px;overflow:hidden;background:#15332c}
dialog.ts-proof canvas{position:absolute;inset:0;display:block;width:100%;height:100%;max-height:none;max-width:none;touch-action:none;border:0;margin:0;cursor:grab}
dialog.ts-proof canvas:active{cursor:grabbing}
dialog.ts-proof canvas:focus-visible{outline-offset:-3px}
dialog.ts-proof .proof-split input{appearance:auto;min-width:0;flex:1;max-width:none;min-height:44px;accent-color:#ffda86;padding:0;margin:0;cursor:ew-resize}
dialog.ts-proof .proof-help{margin:0;color:#cee3d9;font:500 .86rem/1.4 system-ui;text-align:center}
@media(max-width:540px){
 dialog.ts-proof[open]{gap:8px}
 dialog.ts-proof .proof-bar button{padding:7px 5px;flex:1}
 dialog.ts-proof .proof-bar label{margin:auto}
 dialog.ts-proof .proof-bar select{font-size:16px}
 dialog.ts-proof .proof-split button{padding:8px}
}
@media(max-height:480px){dialog.ts-proof[open]{gap:6px;padding:8px}dialog.ts-proof .proof-help{display:none}}
`;

function node(tag,text,cls){
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text)item.textContent=text;
  return item;
}
function action(text,fn){
  const b=node('button',text);
  b.type='button';b.addEventListener('click',fn);
  return b;
}
const clamp=(value,max)=>Math.min(max,Math.max(-max,value));

export async function inspectImage(trigger,{source,result,crop,name}){
  if(document.querySelector('dialog.ts-proof[open]'))return;
  const dialog=node('dialog',null,'ts-proof');
  const head=node('div',null,'proof-head'),title=node('div',null,'proof-title');
  const summary=node('small','Preparando imagem…');
  title.append(node('strong',name),summary);
  const close=action('Fechar',()=>dialog.close());
  head.append(title,close);
  dialog.setAttribute('aria-label',source?'Comparar original e resultado':'Conferir colagem');
  dialog.append(node('style',styles),head);
  const owned=[];
  let observer,frame=0;
  dialog.addEventListener('close',()=>{
    observer?.disconnect();cancelAnimationFrame(frame);
    for(const item of owned)item.close();
    dialog.remove();
    if(trigger.isConnected&&!trigger.hidden)trigger.focus({preventScroll:true});
  },{once:true});
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.stopPropagation();event.preventDefault();dialog.close();}
  });
  document.body.append(dialog);
  dialog.showModal();
  // A batch decodes only the selected pair. A reused raster belongs to its
  // editor and must stay open for further exports.
  async function read(item){
    if(!(item instanceof Blob))return item;
    const bitmap=await createImageBitmap(item);
    if(!dialog.open){bitmap.close();return null;}
    owned.push(bitmap);
    return bitmap;
  }
  try{
    const after=await read(result);
    if(!dialog.open)return;
    const before=await read(source);
    if(!dialog.open)return;
    if(!trigger.isConnected||trigger.hidden){dialog.close();return;}
    const w=after.width,h=after.height;
    const rect=crop||(before&&[0,0,before.naturalWidth||before.width,before.naturalHeight||before.height]);
    const view=node('div',null,'proof-view'),canvas=node('canvas');
    const ctx=canvas.getContext('2d');
    canvas.tabIndex=0;
    canvas.setAttribute('aria-label','Imagem ampliada. Use as setas para mover.');
    view.append(canvas);
    const bar=node('div',null,'proof-bar');
    const matte=node('select'),label=node('label','Fundo');
    for(const [value,caption] of [['grid','Quadriculado'],['#ffffff','Branco'],['#111418','Escuro']]){
      const option=node('option',caption);option.value=value;matte.append(option);
    }
    label.append(matte);
    const slider=node('input');
    slider.type='range';slider.min='0';slider.max='100';slider.value=before?'50':'0';
    slider.setAttribute('aria-label','Divisão entre original e resultado');
    let zoom=0,dx=0,dy=0,scale=1,drag=null;
    const levels=[0,1,2,4];
    const controls=levels.map(level=>action(level?level*100+'%':'Ajustar',()=>{
      zoom=level;
      dx=zoom?dx*zoom/scale:0;dy=zoom?dy*zoom/scale:0;
      render();
    }));
    bar.append(...controls,label);
    dialog.append(bar,view);
    if(before){
      const split=node('div',null,'proof-split');
      split.append(action('Original',()=>{slider.value='100';render();}),slider,
        action('Resultado',()=>{slider.value='0';render();}));
      dialog.append(split);
    }
    dialog.append(node('p',(before?'Deslize para comparar. ':'')+'Com zoom, arraste a imagem ou use as setas. O fundo serve só para conferência.','proof-help'));
    function render(){
      const cw=view.clientWidth,ch=view.clientHeight;
      if(!dialog.open||!cw||!ch)return;
      // One device-independent pixel per output pixel at 100%. The buffer
      // stays bounded by the viewport even at 400% on a 12 megapixel file.
      if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
      scale=zoom||Math.min(cw/w,ch/h);
      const width=w*scale,height=h*scale;
      dx=clamp(dx,Math.max(0,(width-cw)/2));dy=clamp(dy,Math.max(0,(height-ch)/2));
      const x=Math.round((cw-width)/2+dx),y=Math.round((ch-height)/2+dy);
      const amount=+slider.value;
      const left=Math.max(0,x),right=Math.min(cw,x+width);
      const split=Math.round(left+(right-left)*amount/100);
      const top=Math.max(0,y),bottom=Math.min(ch,y+height);
      ctx.clearRect(0,0,cw,ch);
      ctx.fillStyle=matte.value==='grid'?'#fff':matte.value;
      ctx.fillRect(x,y,width,height);
      if(matte.value==='grid'){
        ctx.fillStyle='#d7e1dd';
        for(let row=top;row<bottom;row+=12){
          for(let col=left+(((row-top)/12)%2)*12;col<right;col+=24){
            ctx.fillRect(col,row,Math.min(12,right-col),Math.min(12,bottom-row));
          }
        }
      }
      function layer(img,box,from,to){
        ctx.save();ctx.beginPath();ctx.rect(from,0,to-from,ch);ctx.clip();
        ctx.imageSmoothingEnabled=scale<1;ctx.imageSmoothingQuality='high';
        ctx.drawImage(img,...box,x,y,width,height);
        ctx.restore();
      }
      if(amount>0)layer(before,rect,0,split);
      if(amount<100)layer(after,[0,0,w,h],split,cw);
      if(amount>0&&amount<100){
        ctx.fillStyle='#0a2a24';ctx.fillRect(split-2,top,4,bottom-top);
        ctx.fillStyle='#ffdc89';ctx.fillRect(split-1,top,2,bottom-top);
      }
      controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(levels[i]===zoom)));
      const mode=amount===100?'Original':amount===0?'Resultado':'Antes e depois';
      summary.textContent=w+' × '+h+' px · '+Math.round(scale*100)+'% · '+mode;
      slider.setAttribute('aria-valuetext',amount+'% original e '+(100-amount)+'% resultado');
    }
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}
    slider.addEventListener('input',schedule);
    matte.addEventListener('change',render);
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX-dx,y:e.clientY-dy};
    });
    canvas.addEventListener('pointermove',e=>{
      if(drag?.id!==e.pointerId)return;
      dx=e.clientX-drag.x;dy=e.clientY-drag.y;schedule();
    });
    canvas.addEventListener('lostpointercapture',()=>{drag=null;});
    canvas.addEventListener('keydown',e=>{
      const move={ArrowRight:[-48,0],ArrowLeft:[48,0],ArrowDown:[0,-48],ArrowUp:[0,48]}[e.key];
      if(move){e.preventDefault();dx+=move[0];dy+=move[1];schedule();}
    });
    observer=new ResizeObserver(schedule);observer.observe(view);
    render();
  }catch{
    if(dialog.open)summary.textContent='Não foi possível ampliar. Feche para voltar ao editor.';
  }
}
