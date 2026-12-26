// Shared local preview adapter for the five legacy photo tools. No external dependencies.
const TOOLS=new Set(['redimensionar-imagem','cortar-imagem','comprimir-imagem','converter-imagem','gerar-marca-dagua']);
export const isStudioImageWorkspace=slug=>TOOLS.has(slug);
const LIVE=String.raw`
    const inspect=button('Comparar antes e depois','button-outline');
    inspect.id='image-compare';
    inspect.setAttribute('aria-haspopup','dialog');
    inspect.hidden=true;

    inspect.addEventListener('click',async()=>{
      const current=finished;
      if(!current||!raster||inspect.disabled)return;
      inspect.disabled=true;
      try{
        const {inspectImage}=await import('/ferramentas/colecao/image-inspector.js');
        if(current!==finished||!form.isConnected)return;
        await inspectImage(inspect,{source:raster,result:current.blob,name:current.name,crop:current.crop});
      }catch{
        if(current===finished)say('Não foi possível ampliar. O arquivo continua disponível para baixar.',true);
      }finally{inspect.disabled=false;}
    });
    const liveLabel=node('p','ts-image-label','Prévia dos ajustes');
    const live=canvasPreview('image-live','Prévia visual dos ajustes');
    const empty=node('p','ts-image-empty','Escolha uma imagem ou experimente o exemplo gratuito.');
    const previewNote=node('p','tool-message','A prévia mostra a composição. Gere o arquivo para conferir a compressão, o tamanho e o formato finais.');
    function showLive(){
      live.hidden=liveLabel.hidden=true;
      live.width=live.height=1;
      empty.hidden=false;
      if(!raster)return;
      const scaled=mode==='resize'||mode==='crop';
      const options=imageOutputSettings({mode,type:format.control.value,w:scaled?width.control.valueAsNumber:raster.width,h:scaled?height.control.valueAsNumber:raster.height,
        left:x.control.valueAsNumber,top:y.control.valueAsNumber,sourceWidth:raster.width,sourceHeight:raster.height,quality:quality.control.valueAsNumber,
        text:caption.control.value.trim(),opacity:opacity.control.valueAsNumber,position:position.control.value});
      if(options.error){empty.textContent=options.error;return;}
      const scale=Math.min(1,640/options.w,480/options.h);
      const w=Math.max(1,Math.round(options.w*scale)),h=Math.max(1,Math.round(options.h*scale));
      live.width=w;live.height=h;
      const ctx=live.getContext('2d');
      if(!ctx)return;
      if(options.type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      if(mode==='crop')ctx.drawImage(raster,options.left,options.top,options.w,options.h,0,0,w,h);
      else ctx.drawImage(raster,0,0,w,h);
      if(mode==='watermark')drawWatermark(ctx,w,h,options.text,options.opacity,options.position);
      live.hidden=liveLabel.hidden=false;
      empty.hidden=true;
    }
`;
export function withStudioImageWorkspace(slug,js){
 if(!isStudioImageWorkspace(slug)||!js.includes('function makeTool(target,mode)'))return js;
 const start=js.indexOf('function makeTool(target,mode)'),end=js.indexOf('window.TAMAO_COLLECTION_IMAGES',start);
 if(end<0)throw Error('Image workspace boundary '+slug);
 let block=js.slice(start,end);
 const edits=[
 ["      finished = null;","      finished = null;inspect.hidden=true;"],
 ["        const comparison=imageSizeComparison(sourceSize,blob.size);","        if(mode==='crop')finished.crop=[options.left,options.top,w,h];\n        inspect.hidden=false;\n        const comparison=imageSizeComparison(sourceSize,blob.size);"],
 ["    const types = mode === 'compress'",LIVE+"\n    const types = mode === 'compress'"],
 ["    form.append(source.wrapper,info,picker,originalLabel,original);","    form.append(source.wrapper,info,picker);"],
 ["    form.append(format.wrapper,formatNotice,quality.wrapper,operations,status,summary,outputLabel,output);","    form.append(format.wrapper,formatNotice,quality.wrapper,operations,status);\n    operations.append(inspect);const controls=node('div','ts-image-controls');controls.append(...form.children);\n    const previews=node('section','ts-image-previews');previews.setAttribute('aria-label','Comparação da imagem');\n    const before=node('div','ts-image-card');before.append(originalLabel,original);\n    const after=node('div','ts-image-card');after.append(empty,liveLabel,live,outputLabel,output,summary,previewNote);\n    previews.append(before,after);form.classList.add('ts-image-workspace');form.append(controls,previews);"],
 ["      original.hidden = originalLabel.hidden = true;\n      say('');","      original.hidden = originalLabel.hidden = true;\n      live.hidden=liveLabel.hidden=true;live.width=live.height=1;empty.hidden=false;empty.textContent='Escolha uma imagem ou experimente o exemplo gratuito.';\n      say('');"],
 ["      showCropGuide();\n      say(`Imagem carregada:","      showCropGuide();showLive();\n      say(`Imagem carregada:"],
 ["      if (raster) say('Ajustes atualizados. Gere um novo resultado.');","      if (raster){showLive();say('Prévia atualizada. Gere o arquivo para baixar.');}"],
 ["        output.hidden=outputLabel.hidden=summary.hidden=download.hidden=false;","        live.hidden=liveLabel.hidden=true;empty.hidden=true;\n        output.hidden=outputLabel.hidden=summary.hidden=download.hidden=false;"]
 ];
 for(const [a,b] of edits){if(block.split(a).length!==2)throw Error('Unexpected image workspace anchor '+slug+': '+a);block=block.replace(a,()=>b);}
 return js.slice(0,start)+block+js.slice(end);
}
export const STUDIO_IMAGE_CSS=String.raw`
.studio-layout:has(.ts-image-workspace){grid-template-columns:minmax(0,1fr)}
.studio-layout:has(.ts-image-workspace) .studio-aside{grid-template-columns:repeat(2,minmax(0,1fr))}
.studio-editor .ts-image-workspace{display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);gap:clamp(16px,3vw,30px);align-items:start}
.ts-image-controls,.ts-image-previews{display:grid;min-width:0;gap:13px}
.ts-image-card{background:#f3f7f4;border:1px solid #d4e3d9;border-radius:15px;padding:16px;min-width:0;overflow-wrap:anywhere}
.ts-image-card:has(#image-original[hidden]){display:none}
.ts-image-card canvas{max-width:100%;max-height:440px;object-fit:contain;margin:0 auto;background:repeating-conic-gradient(#e1e7e3 0% 25%,#fff 0% 50%) 0 0/18px 18px;box-shadow:0 5px 20px #123d2420;border:1px solid #c2d2c7;border-radius:6px}
.ts-image-card [hidden]{display:none!important}.ts-image-label,.ts-image-card>p.tool-message:first-child{font-weight:750;color:#14543b;margin:0 0 10px}
.ts-image-empty{min-height:220px;display:grid;place-items:center;text-align:center;border:1px dashed #a8c8b4;border-radius:12px;padding:20px;font-weight:650;color:#315b46;margin:0}
.ts-image-card #image-summary{margin:12px 0 0;font-size:.92rem;overflow-wrap:anywhere}
@media(max-width:760px){.studio-editor .ts-image-workspace,.studio-layout:has(.ts-image-workspace) .studio-aside{grid-template-columns:minmax(0,1fr)}.ts-image-card{padding:12px}}
`;
