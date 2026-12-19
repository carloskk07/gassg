export async function photos([items,a,b,c,d],r,{root,add,h,file,table,csv,url,button,current,status,save,lines}){
 const {integer,check}=h,mode=r.mode;
 const records=[['Origem','Perfil','Dimensões','Bytes','Observação']];
 let total=0,area=0,outs=0;
 function canvas(w,t){
  check(w>=1&&t>=1&&w<=8192&&t<=8192&&w*t<=16000000,'Limite de 16 megapixels e 8.192 pixels por lado.');
  const el=document.createElement('canvas');el.width=w;el.height=t;return el.getContext('2d',{willReadFrequently:mode==='mask'||mode==='tone'||mode==='up'});
 }
 function bounds(s){const m=s.match(/^(\d{1,4})x(\d{1,4})$/i);check(m,'Use dimensões como 1080x1350.');return [integer(m[1],10,4096),integer(m[2],10,4096)];}
 const encode=(ctx,fmt,q=.92)=>new Promise((resolve,reject)=>ctx.canvas.toBlob(blob=>blob&&blob.type==='image/'+fmt?resolve(blob):reject(Error('Formato de exportação indisponível neste navegador.')),'image/'+fmt,q));
 function draw(t,img,x,y,w,ht,fit=true,horizontal=.5,vertical=.5){
  const k=fit?Math.max(w/img.width,ht/img.height):Math.min(w/img.width,ht/img.height);
  const iw=img.width*k,ih=img.height*k;
  t.save();t.beginPath();t.rect(x,y,w,ht);t.clip();t.drawImage(img,x+(w-iw)*horizontal,y+(ht-ih)*vertical,iw,ih);t.restore();
 }
 const gray='#f5f6fa';
 function fill(ctx,color){ctx.fillStyle=color;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);}
 async function emit(ctx,label,fmt='png',quality=.92,note='',ready){
  const blob=ready||await encode(ctx,fmt,quality);
  total+=blob.size;check(total<96*1024**2,'Lote maior que 96 MB. Reduza a quantidade ou as dimensões.');
  check(current(),'Seleção alterada.');
  const name='imagem-'+(++outs)+'-'+label+'.'+(fmt==='jpeg'?'jpg':fmt);
  file(name,blob);
  const dim=ctx.canvas.width+' × '+ctx.canvas.height;
  records.push([items[idx]?.name||'Composição',label,dim,blob.size,note]);
  if(outs<=4){
   const box=add(previews,'article');const img=add(box,'img');img.src=url(blob);img.alt=label;
   add(box,'p',label+' · '+dim);
  }
  ctx.canvas.width=ctx.canvas.height=1;
 }
 const previews=add(root,'div',undefined,'grid');let idx=0;
 async function bitmap(f){
  check(/^image\/(jpeg|png|webp)$/.test(f.type),'Use arquivos PNG, JPEG ou WebP.');
  let img;try{img=await createImageBitmap(f);}catch{throw Error('Imagem inválida ou formato indisponível.');}
  area+=img.width*img.height;
  if(img.width*img.height>16000000||img.width>8192||img.height>8192||area>48000000){img.close();throw Error('Use até 16 megapixels por imagem e 48 no lote.');}
  return img;
 }
 if(mode==='collage'){
  check(items.length>=2&&items.length<=9,'Selecione de duas a nove fotos.');
  const size=integer(a,800,3500),gap=integer(b,0,60),color=h.color(c),images=[];
  try{
   for(const item of items)images.push(await bitmap(item));
   for(const [name,t] of [['quadrada',size],['retrato',Math.round(size*1.25)]]){
    const ctx=canvas(size,t);fill(ctx,color);
    const across=name==='quadrada'?Math.ceil(Math.sqrt(items.length)):2;
    const rows=Math.ceil(items.length/across),dh=(t-gap)/rows;
    images.forEach((img,j)=>{
     const row=Math.floor(j/across),n=Math.min(across,items.length-row*across),dw=(size-gap)/n;
     draw(ctx,img,gap+(j%across)*dw,gap+row*dh,dw-gap,dh-gap);
    });
    await emit(ctx,name);
   }
  }finally{images.forEach(img=>img.close());}
 }else{
  for(const [i,f] of items.entries()){
   idx=i;check(current());status.textContent='Imagem '+(i+1)+' de '+items.length;
   const img=await bitmap(f);
   try{
    const {width:w,height:t}=img;
    if(mode==='mask'){
     check(items.length===1,'Use uma foto por vez.');
     const factor=Math.min(1,3200/Math.max(w,t)),ctx=canvas(Math.max(1,Math.round(w*factor)),Math.max(1,Math.round(t*factor)));
     const work=ctx.canvas;ctx.drawImage(img,0,0,work.width,work.height);
     const original=canvas(work.width,work.height);original.drawImage(work,0,0);
     work.style.cssText='touch-action:none;cursor:crosshair;background:repeating-conic-gradient(#e4ebe5 0% 25%,white 0% 50%) 0/24px 24px';
     add(root,'p','Arraste sobre a área que quer apagar. Alterne entre apagar e recuperar. A transparência aparece sobre o quadriculado.');
     const size=add(add(root,'label','Raio do pincel em pixels'),'input');size.type='range';size.min=1;size.max=200;size.value=integer(a,1,200);
     const softness=integer(b,0,99)/100;
     let erase=true,previous=null;
     const toggle=button('Alternar para recuperar',()=>{erase=!erase;toggle.textContent=erase?'Alternar para recuperar':'Alternar para apagar';});
     button('Restaurar foto',()=>{ctx.clearRect(0,0,work.width,work.height);ctx.drawImage(original.canvas,0,0);});
     button('Salvar PNG transparente',async()=>{const blob=await encode(ctx,'png');if(current())save('recorte.png',blob);});
     function stroke(e){
      const rect=work.getBoundingClientRect(),x=(e.clientX-rect.left)*work.width/rect.width,y=(e.clientY-rect.top)*work.height/rect.height;
      const [lx,ly]=previous||[x,y],radius=Number(size.value);
      const steps=Math.max(1,Math.ceil(Math.hypot(x-lx,y-ly)/Math.max(1,radius/3)));
      ctx.save();ctx.globalCompositeOperation=erase?'destination-out':'source-over';
      for(let n=1;n<=steps;n++){
       const ax=lx+(x-lx)*n/steps,ay=ly+(y-ly)*n/steps;
       const g=ctx.createRadialGradient(ax,ay,0,ax,ay,radius);g.addColorStop(1-softness,'black');g.addColorStop(1,softness?'transparent':'black');
       if(erase){ctx.fillStyle=g;ctx.fillRect(ax-radius,ay-radius,radius*2,radius*2);}
       else{
        ctx.save();ctx.beginPath();ctx.arc(ax,ay,radius,0,2*Math.PI);ctx.clip();ctx.clearRect(ax-radius,ay-radius,radius*2,radius*2);ctx.drawImage(original.canvas,0,0);ctx.restore();
       }
      }
      ctx.restore();previous=[x,y];
     }
     work.onpointerdown=e=>{work.setPointerCapture(e.pointerId);previous=null;stroke(e);};
     work.onpointermove=e=>{if(work.hasPointerCapture(e.pointerId))stroke(e);};
     work.onpointerup=work.onpointercancel=()=>{previous=null;};
     root.append(work);return {summary:'Máscara manual · '+work.width+' × '+work.height+' px',manual:true};
    }else if(mode==='crop'||mode==='resize'){
     const sizes=a.split(',').map(x=>x.trim());check(sizes.length<=6&&new Set(sizes).size===sizes.length,'Informe até seis formatos diferentes.');
     for(const dim of sizes){
      const [x,y]=bounds(dim),ctx=canvas(x,y);
      if(mode==='resize')fill(ctx,h.color(b));
      draw(ctx,img,0,0,x,y,mode==='crop',mode==='crop'?integer(b,0,100)/100:.5,mode==='crop'?integer(c,0,100)/100:.5);
      await emit(ctx,dim.toLowerCase());
     }
    }else if(mode==='up'){
     const scale=integer(a,2,3);
     for(const method of ['vizinho','suave','nitido']){
      const ctx=canvas(w*scale,t*scale);ctx.imageSmoothingEnabled=method!=='vizinho';ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w*scale,t*scale);
      if(method==='nitido'){
       const image=ctx.getImageData(0,0,w*scale,t*scale),p=image.data,copy=p.slice(),line=4*w*scale;
       for(let y=1;y<t*scale-1;y++)for(let x=1;x<w*scale-1;x++)for(let k=0;k<3;k++){
        const j=y*line+x*4+k;p[j]=2*copy[j]-(copy[j-4]+copy[j+4]+copy[j-line]+copy[j+line])/4;
       }
       ctx.putImageData(image,0,0);
      }
      await emit(ctx,method);
     }
    }else if(mode==='tone'){
     const pts=a.split(',').map(s=>integer(s,0,255));check(pts.length===5,'Informe cinco valores entre 0 e 255.');
     const ctx=canvas(w,t);ctx.drawImage(img,0,0);
     const image=ctx.getImageData(0,0,w,t),p=image.data;
     const lut=Array.from({length:256},(_,x)=>{const n=x*4/255,j=Math.min(3,Math.floor(n));return pts[j]+(pts[j+1]-pts[j])*(n-j);});
     for(let j=0;j<p.length;j+=4)for(let k=0;k<3;k++)p[j+k]=lut[p[j+k]];
     ctx.putImageData(image,0,0);await emit(ctx,'curva');
     if(!i)file('perfil.txt',pts.join(','));
    }else if(mode==='mark'){
     check(a.length<=80,'A marca deve ter até 80 caracteres.');
     for(const [j,[pos,opacity]] of lines(b,2,4).entries()){
      check(['topo','centro','base'].includes(pos),'Use topo, centro ou base.');
      const ctx=canvas(w,t);ctx.drawImage(img,0,0);ctx.globalAlpha=integer(opacity,1,100)/100;
      const size=Math.max(1,Math.min(t*.09,w*.06));ctx.font='bold '+size+'px sans-serif';ctx.fillStyle=h.color(c);ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.shadowColor=h.ink(c);ctx.shadowBlur=size/12;ctx.fillText(a,w/2,t*({topo:.13,centro:.5,base:.87}[pos]),w*.9);
      await emit(ctx,pos+'-'+(j+1));
     }
    }else if(mode==='compress'){
     const target=integer(a,5,20000)*1024,fmt=b==='JPEG'?'jpeg':'webp';
     let candidate,ctx;
     for(let step=0;step<9;step++){
      const k=.78**step;ctx=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(t*k)));
      if(fmt==='jpeg')fill(ctx,'white');ctx.drawImage(img,0,0,ctx.canvas.width,ctx.canvas.height);
      let lo=.2,hi=.98;
      for(let j=0;j<7;j++){
       const mid=(lo+hi)/2,blob=await encode(ctx,fmt,mid);
       if(blob.size<=target){lo=mid;candidate=blob;}else hi=mid;
      }
      if(candidate||step===8)break;
      ctx.canvas.width=ctx.canvas.height=1;
     }
     await emit(ctx,'meta',fmt,.2,candidate?'Meta atingida':'Acima da meta',candidate);
    }else{
     let profiles;
     if(mode==='batch'){
      check(items.length>=2,'Escolha pelo menos duas imagens para usar os dois perfis.');const first=i<integer(a,1,items.length-1);const dim=first?b:c;
      const [x,y]=bounds(dim);profiles=[[first?'grupo-a':'grupo-b',x,y,first?'jpeg':'webp',.9]];
     }else{
      const quality=integer(a,10,100)/100;
      profiles=[['web',w,t,'webp',quality],['impressao',w,t,'png',1],['fundo-branco',w,t,'jpeg',quality]];
     }
     for(const [label,x,y,fmt,q] of profiles){
      const ctx=canvas(x,y);if(fmt==='jpeg')fill(ctx,'white');
      draw(ctx,img,0,0,x,y,false);await emit(ctx,label,fmt,q);
     }
    }
   }finally{img.close();}
  }
 }
 table(root,records);file('relatorio.csv',csv(records),'text/csv');
 return {private:true,summary:outs+' imagem(ns) gerada(s) · confira dimensões e tamanhos no relatório'};
}
