import {cardContact,makeContactPdf} from './studio-card-contact.mjs';
// Shared Studio composition primitive: allowlisted themes, typed fields, local PNG.
// No HTML from user input, persistence, remote image URLs or server writes.
export const CARD_SLUG='ferramentas/criar-cartao-digital';
export const CARD_CSS='.card-field{margin:16px 0}.card-field input,.card-field select{width:100%;min-width:0;font:inherit;background:white;color:var(--ink);border:1px solid #9cb5ad;border-radius:10px;padding:11px}.card-field input:focus-visible,.card-field select:focus-visible{outline:3px solid #bc8114;outline-offset:3px}.card-preview{gap:14px;justify-content:flex-start}.card-preview canvas{image-rendering:auto;border-radius:14px;box-shadow:0 14px 36px #102d2620;width:100%;height:auto}.card-preview canvas[hidden]{display:none}.card-preview h2{margin:0}.studio-catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:18px;margin:26px 0}.studio-catalog-grid .catalog{margin:0}.studio-catalog-grid .panel{display:flex;flex-direction:column;align-items:flex-start}.studio-catalog-grid .cta{margin-top:auto}';
// Only the card page needs these editor styles.
export const CARD_EDITOR_STYLE='<style>.card-studio{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);align-items:start;gap:22px}.card-studio .panel{padding:clamp(16px,2.4vw,26px)}.card-studio [hidden]{display:none!important}.card-studio .card-row{display:flex;width:100%;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px 12px}.card-row h2{margin:0;font-size:1.24rem;letter-spacing:-.035em}.card-row small{font-variant-numeric:tabular-nums}.card-studio #card-clear{border:0;text-decoration:underline;text-underline-offset:4px;padding:6px 0;font-size:.88rem;min-height:42px}.card-studio .card-field{margin:12px 0}.card-studio label{font-size:.92rem;line-height:1.4}.card-studio .card-field :is(input,select){display:block;padding:10px 12px;line-height:1.35;min-height:46px}.card-studio .card-field small,.card-note{display:block;margin-top:8px;line-height:1.45}.card-note{margin-top:17px;border-top:1px solid var(--border);padding-top:14px}.card-studio #card-suggest{padding:9px 12px;background:#ecf7f1;font-size:.91rem}.card-studio .card-preview{text-align:left;align-items:stretch;gap:16px}.card-stage{min-width:0;border-radius:14px;overflow:hidden;box-shadow:0 12px 25px #122b2320}.card-studio .card-stage canvas{width:100%;display:block;box-shadow:none;image-rendering:auto}.card-studio .status,.card-caption,#card-destination{margin:0;line-height:1.5;min-height:0;font-size:.91rem}.card-studio .status:empty{display:none}.card-studio .actions{margin:0;gap:10px}.card-studio button{overflow-wrap:anywhere;line-height:1.4}.card-studio .actions button{flex:1 1 165px;font-size:.95rem;padding:12px 8px}.card-caption{color:var(--muted)}#card-destination{overflow-wrap:anywhere;background:#f1f7f4;color:#154a39;border-left:3px solid #448466;border-radius:0 8px 8px 0;padding:10px 12px}.card-faq{max-width:78ch}.card-faq summary{font-weight:650}@media(min-width:861px) and (min-height:700px){.card-studio .card-preview{position:sticky;top:20px}}@media(max-width:860px){.workspace.card-studio{grid-template-columns:minmax(0,1fr);gap:14px}.card-studio .card-preview{min-height:0}}</style>';
export const CARD_PAGE={
 slug:CARD_SLUG,
 title:'Criar cartão de visita digital grátis para WhatsApp | TAMÃO',
 desc:'Crie um cartão de visita digital com QR Code para WhatsApp, site ou e-mail. Escolha um estilo e baixe o PNG ou o PDF clicável sem cadastro.',
 card:true,
 body:`<p class="kicker">TAMÃO Studio · Gratuito</p><h1>Crie seu cartão de visita digital</h1><p class="lead">Seu nome, sua atividade e uma forma de contato. Baixe a imagem para compartilhar ou crie um PDF com link e QR Code.</p>
<noscript><p>Ative o JavaScript para personalizar o cartão neste navegador.</p></noscript>
<div class="workspace card-studio">
 <section class="panel" aria-labelledby="card-editor">
  <div class="card-row"><h2 id="card-editor">Dados do cartão</h2><button class="secondary" id="card-clear" type="button">Limpar</button></div>
  <div class="card-field"><label for="card-name">Nome ou marca</label><input id="card-name" maxlength="70" placeholder="Seu nome ou o da empresa" autocomplete="off" required></div>
  <div class="card-field"><label for="card-title">Atividade ou especialidade</label><input id="card-title" maxlength="90" placeholder="Ex. Fotografia de eventos" autocomplete="off"></div>
  <div class="card-field"><label for="card-theme">Estilo</label><select id="card-theme"><option value="forest">Bosque · verde e menta</option><option value="midnight">Noite · marinho e dourado</option><option value="sand">Editorial · areia e terracota</option><option value="ocean">Oceano · azul e turquesa</option></select></div>
  <div class="card-field"><label for="card-mode">Como as pessoas vão entrar em contato?</label><select id="card-mode"><option value="text">Somente texto, sem link</option><option value="whatsapp">WhatsApp com QR Code</option><option value="email">E-mail com QR Code</option><option value="site">Site com QR Code</option></select></div>
  <div class="card-field"><label id="card-contact-label" for="card-contact">Contato ou endereço (opcional)</label><input id="card-contact" maxlength="140" placeholder="Telefone, e-mail, site ou endereço" aria-describedby="card-help" autocomplete="off" spellcheck="false"><small id="card-help">Você pode deixar este campo em branco.</small></div>
  <button class="secondary" id="card-suggest" type="button" hidden></button>
  <small class="card-note">Os dados ficam neste navegador durante a edição. Inclua apenas o que deseja compartilhar.</small>
 </section>
 <section class="panel preview card-preview" aria-labelledby="card-preview-title">
  <div class="card-row"><h2 id="card-preview-title">Prévia ao vivo</h2><small>1.200 × 675 px</small></div>
  <div class="card-stage"><canvas id="card-canvas" role="img" aria-label="Prévia do cartão personalizado"></canvas></div>
  <p id="card-destination" hidden></p>
  <p class="status" id="card-status" role="status" aria-live="polite"></p>
  <button type="button" id="card-again" class="secondary" hidden>Carregar o QR Code novamente</button>
  <div class="actions"><button type="button" id="card-download" disabled>Baixar cartão PNG</button><button type="button" class="secondary" id="card-pdf" disabled>Baixar PDF clicável</button></div>
  <p class="card-caption" id="card-caption">Para liberar o PDF, escolha WhatsApp, e-mail ou site no campo de contato.</p>
 </section>
</div>
<section class="card-faq"><h2>Como criar um cartão de visita com QR Code?</h2><ol><li>Informe seu nome, descreva o que você faz e escolha um dos quatro estilos.</li><li>Escolha o canal de contato e confira o endereço mostrado abaixo da prévia.</li><li>Baixe o arquivo e teste o QR Code com outro celular antes de divulgá-lo.</li></ol>
<details><summary>Qual arquivo enviar pelo WhatsApp?</summary><p>Use o PNG para mostrar o cartão na conversa. Para que a pessoa toque diretamente no contato, envie o PDF como documento. O link depende do leitor de PDF.</p></details>
<details><summary>Posso compartilhar sem divulgar meu telefone?</summary><p>Sim. Escolha um e-mail profissional ou um site com HTTPS. O QR Code contém o destino visível na prévia. Quem tiver o arquivo poderá lê-lo.</p></details>
<details><summary>Preciso publicar uma página ou criar uma conta?</summary><p>Não. A criação e o download são locais. Para mudar o contato depois, gere o cartão novamente e envie o novo arquivo.</p></details><p><a href="/ferramentas/gerar-qr-code/">Criar um QR Code separado para outro link</a></p></section>`
};

// This renderer draws only local shapes and fitted text. It never clips an
// identifier that a recipient might need to read or retype.
function drawCard(ctx,theme,name,title,contact,action,qr){
 const palettes={
  forest:['#083b32','#fffdf4','#bde1d2','#c2efac','#165345','#0e473a'],
  midnight:['#131c34','#fff9ed','#c6d4ed','#f2c78a','#263354','#1c2946'],
  sand:['#fbf1e2','#3e281f','#6e4636','#993e25','#edd0ae','#f5e3c9'],
  ocean:['#0c3651','#f7fcff','#c1e3ef','#83ebe0','#135677','#104666']
 };
 const [bg,ink,muted,accent,shape,tone]=Object.hasOwn(palettes,theme)?palettes[theme]:palettes.forest;
 const serif=theme==='sand'||theme==='midnight';
 function rect(color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
 function disk(color,x,y,r){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();}
 function ring(x,y,r,color){ctx.lineWidth=2;ctx.strokeStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();}
 rect(bg,0,0,1200,675);
 if(theme==='sand'){
  disk(tone,1200,60,390);disk(shape,1192,579,300);
  for(let j=0;j<8;j++)ring(1150,625,255+13*j,accent);
 }else if(theme==='midnight'){
  rect(tone,854,0,346,675);rect(shape,980,0,220,675);
  for(let j=0;j<9;j++)ring(1120,337,159+17*j,accent);
 }else if(theme==='ocean'){
  for(let j=0;j<6;j++)disk(j%2?tone:shape,1120+j*24,100+j*130,300-j*10);
  for(let j=0;j<6;j++)ring(1130,644,227+j*12,accent);
 }else{
  disk(tone,1180,20,370);disk(shape,1220,555,355);
  ring(1130,130,276,accent);ring(1208,566,275,accent);
 }
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('pt-BR',{granularity:'grapheme'}):null;
 const chars=s=>segmenter?Array.from(segmenter.segment(s),item=>item.segment):Array.from(s);
 const max=action?722:776;
 const family='system-ui, sans-serif';
 function fit(value,x,y,width,size,min,count,color,weight,font=family){
  if(!value)return {height:0,draw(){}};
  const parts=chars(value);
  for(let n=size;n>=min;n-=2){
   ctx.font=weight+' '+n+'px '+font;
   const rows=[];let row='';
   for(const ch of parts){
    if(row&&ctx.measureText(row+ch).width>width){
     const split=row.lastIndexOf(' ');
     if(split>row.length*.44&&ch!==' '){
      rows.push(row.slice(0,split));row=row.slice(split+1);
     }else{rows.push(row.trim());row='';}
    }
    row+=ch;if(rows.length>=count)break;
   }
   if(rows.length>=count)continue;
   if(row.trim())rows.push(row.trim());
   if(rows.length>count||rows.some(r=>ctx.measureText(r).width>width))continue;
   const face=ctx.font;
   return {height:n*(1+(rows.length-1)*1.15),draw(top=y){
    ctx.font=face;ctx.fillStyle=color;rows.forEach((r,i)=>ctx.fillText(r,x,top+n*1.15*i));
   }};
  }
  return false;
 }
 ctx.textBaseline='middle';ctx.textAlign='center';
 const words=(name||'Seu nome').split(/\s+/);
 const initials=[words[0],...(words.length>1?[words.at(-1)]:[])].map(w=>chars(w)[0]).join('').toLocaleUpperCase('pt-BR');
 disk(accent,120,105,46);ctx.fillStyle=bg;ctx.font='700 34px '+family;
 ctx.fillText(initials,120,104,72);
 rect(accent,190,104,86,3);
 ctx.textAlign='left';ctx.textBaseline='top';
 const label=action?action.display:contact;
 const heading=fit(name||'Seu nome',76,0,max,82,34,2,ink,700,serif?'Georgia, serif':family);
 if(!heading)return 'Encurte o nome para que caiba em duas linhas.';
 const service=fit(title||(!name?'Sua especialidade':''),78,0,max,44,26,2,muted,450);
 if(!service)return 'Resuma a atividade para que ela caiba em duas linhas.';
 const gap=service.height?18:0;
 const y=(label?326:386)-(heading.height+service.height+gap)/2;
 heading.draw(y);service.draw(y+heading.height+gap);
 if(label){
  rect(shape,76,502,max,2);
  if(action){
   ctx.fillStyle=accent;ctx.font='700 22px '+family;ctx.fillText(action.label.toUpperCase()+'  ↗',78,520);
  }
  const detail=fit(label,78,558,max,44,26,1,ink,600)||fit(label,78,556,max,28,22,2,ink,600);
  if(!detail)return 'Reduza o contato para mantê-lo legível.';
  detail.draw((action?580:566)-detail.height/2);
 }
 if(qr){
  // Four full quiet modules, integer squares, independent of colors or fonts.
  const m=qr.getModuleCount(),step=Math.floor(280/(m+8));
  if(step<4)return 'Use um link mais curto para o QR Code.';
  const startX=1002-Math.floor(step*m/2),startY=337-Math.floor(step*m/2);
  rect('#fff',860,195,284,284);
  for(let r=0;r<m;r++)for(let c=0;c<m;c++)if(qr.isDark(r,c))rect('#000',startX+c*step,startY+r*step,step,step);
 }
 return '';
}

function mountCard(cardContact,drawCard,makeContactPdf){
 'use strict';
 const id=s=>document.getElementById('card-'+s);
 const name=id('name'),title=id('title'),contact=id('contact'),mode=id('mode'),theme=id('theme');
 const canvas=id('canvas'),ctx=canvas.getContext('2d'),download=id('download'),pdf=id('pdf');
 const status=id('status'),suggest=id('suggest'),destination=id('destination'),again=id('again');
 const captions={
  text:['Contato ou endereço (opcional)','Telefone, e-mail, site ou endereço','Você pode deixar este campo em branco.','text'],
  whatsapp:['WhatsApp com DDD','(55) 90000-0000','Use um número brasileiro com DDD. O código +55 é opcional.','tel'],
  email:['E-mail de contato','nome@exemplo.com.br','Digite apenas o endereço de e-mail.','email'],
  site:['Link do site ou portfólio','https://exemplo.com.br','Cole o endereço completo começando por https://.','url']
 };
 let generation=0,pendingDownload=null,active=null,suggestion='';
 const clean=value=>String(value).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
 function message(value,error=false){status.textContent=value;status.dataset.error=String(error);}
 canvas.width=1200;canvas.height=675;
 const loading=new Map();
 function library(file,available){
  if(available())return Promise.resolve(available());
  if(loading.has(file))return loading.get(file);
  const task=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   let done=false;
   function finish(ok){
    if(done)return;
    done=true;clearTimeout(timer);script.onload=null;script.onerror=null;
    if(ok&&available())resolve(available());
    else{script.remove();reject(Error('Biblioteca local indisponível.'));}
   }
   const timer=setTimeout(()=>finish(false),12000);
   script.onload=()=>finish(true);script.onerror=()=>finish(false);script.src=file;
   document.head.append(script);
  });
  loading.set(file,task);
  task.catch(()=>loading.delete(file));
  return task;
 }
 let lastQr=null;
 function render(){
  const current=++generation;
  if(pendingDownload)clearTimeout(pendingDownload.timer);
  pendingDownload=null;active=null;pdf.disabled=true;download.disabled=true;again.hidden=true;
  destination.hidden=true;destination.textContent='';message('');
  if(!ctx){message('Seu navegador não consegue gerar a imagem.',true);return;}
  const kind=Object.hasOwn(captions,mode.value)?mode.value:'text';
  const [label,example,hint,inputMode]=captions[kind];
  id('contact-label').textContent=label;contact.placeholder=example;contact.inputMode=inputMode;
  id('help').textContent=hint;
  const n=clean(name.value),a=clean(title.value),c=clean(contact.value);
  const action=cardContact(kind,contact.value);
  if(!action||lastQr?.url!==action.url)lastQr=null;
  suggestion=kind==='text'?['whatsapp','email','site'].find(t=>cardContact(t,contact.value)):'';
  suggest.hidden=!suggestion;suggest.textContent=suggestion?'Criar QR Code para '+cardContact(suggestion,contact.value).label:'';
  id('caption').textContent=kind==='text'?'Para liberar o PDF, escolha WhatsApp, e-mail ou site no campo de contato.':'No PDF, toque no contato ou no QR Code. No PNG, use a câmera de outro aparelho.';
  function show(qr){
   if(current!==generation)return;
   const error=drawCard(ctx,theme.value,n,a,c,action,qr);
   if(error){message(error,true);return;}
   if(action&&qr){
    destination.hidden=false;destination.textContent='Destino do QR Code e do PDF · '+action.url;
    active=action;
   }
   download.disabled=!n;pdf.disabled=!n||!active;
   if(!n)message('Digite o nome ou a marca para baixar.');
   else message(active?'Confira o destino antes de compartilhar.':'');
  }
  if(kind==='text'){show(null);return;}
  if(!action){
   drawCard(ctx,theme.value,n,a,'',null,null);
   message(c?'Revise o contato. '+hint:hint,!!c);
   return;
  }
  if(lastQr){show(lastQr.qr);return;}
  drawCard(ctx,theme.value,n,a,'',null,null);
  message('Preparando QR Code…');
  library('/js/qr-generator.js',()=>globalThis.qrcode).then(create=>{
   if(current!==generation)return;
   const qr=create(0,'M');qr.addData(action.url,'Byte');qr.make();
   lastQr={url:action.url,qr};show(qr);
  }).catch(()=>{
   if(current!==generation)return;
   again.hidden=false;message('Não foi possível gerar o QR Code. Tente novamente ou escolha somente texto.',true);
  });
 }
 for(const input of [name,title,contact,theme,mode])input.addEventListener('input',render);
 for(const select of [theme,mode])select.addEventListener('change',render);
 again.addEventListener('click',render);
 suggest.addEventListener('click',()=>{if(suggestion){mode.value=suggestion;render();mode.focus();}});
 id('clear').addEventListener('click',()=>{
  name.value='';title.value='';contact.value='';theme.value='forest';mode.value='text';render();name.focus();
 });
 function save(asPdf){
  if(pendingDownload||(asPdf?pdf:download).disabled)return;
  const action=active,attempt={generation};
  pendingDownload=attempt;pdf.disabled=true;download.disabled=true;
  const current=()=>pendingDownload===attempt&&generation===attempt.generation;
  function finish(error=false){
   if(!current())return;
   clearTimeout(attempt.timer);pendingDownload=null;download.disabled=false;pdf.disabled=!active;
   message(error?'Não foi possível salvar. Tente novamente.':asPdf?'PDF pronto. Confira o link no seu leitor.':'Imagem pronta para salvar.',error);
  }
  function deliver(blob){
   if(!current())return;
   if(!blob){finish(true);return;}
   let url,anchor;
   try{
    url=URL.createObjectURL(blob);anchor=document.createElement('a');
    anchor.href=url;anchor.download=asPdf?'cartao-tamao.pdf':'cartao-tamao.png';document.body.append(anchor);anchor.click();finish();
   }catch{finish(true);}
   finally{if(anchor)anchor.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);}
  }
  attempt.timer=setTimeout(()=>finish(true),asPdf?25000:15000);
  if(!asPdf){
   try{canvas.toBlob(deliver,'image/png');}catch{finish(true);}
   return;
  }
  message('Preparando seu PDF…');
  library('/ferramentas/colecao/vendor/pdf-lib-1.17.1.min.js',()=>globalThis.PDFLib?.PDFDocument&&globalThis.PDFLib)
   .then(async lib=>{
    if(!current())return;
    const bytes=await makeContactPdf(lib,canvas.toDataURL('image/png'),action.url);
    if(current())deliver(new Blob([bytes],{type:'application/pdf'}));
   }).catch(()=>finish(true));
 }
 download.addEventListener('click',()=>save(false));pdf.addEventListener('click',()=>save(true));
 render();
}
export const CARD_JS='('+mountCard.toString()+')('+cardContact.toString()+','+drawCard.toString()+','+makeContactPdf.toString()+');';
