// Shared Studio composition primitive: allowlisted themes, typed fields, local PNG.
// No HTML from user input, persistence, remote image URLs or server writes.
export const CARD_SLUG='ferramentas/criar-cartao-digital';
export const CARD_CSS='.card-field{margin:16px 0}.card-field input,.card-field select{width:100%;min-width:0;font:inherit;background:white;color:var(--ink);border:1px solid #9cb5ad;border-radius:10px;padding:11px}.card-field input:focus-visible,.card-field select:focus-visible{outline:3px solid #bc8114;outline-offset:3px}.card-preview{gap:14px;justify-content:flex-start}.card-preview canvas{image-rendering:auto;border-radius:14px;box-shadow:0 14px 36px #102d2620;width:100%;height:auto}.card-preview canvas[hidden]{display:none}.card-preview h2{margin:0}.studio-catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:18px;margin:26px 0}.studio-catalog-grid .catalog{margin:0}.studio-catalog-grid .panel{display:flex;flex-direction:column;align-items:flex-start}.studio-catalog-grid .cta{margin-top:auto}';
export const CARD_PAGE={
 slug:CARD_SLUG,
 title:'Criar cartão digital grátis online em PNG | TAMÃO',
 desc:'Crie um cartão de apresentação pessoal ou profissional com nome, contato e estilo personalizável. Baixe em PNG grátis, sem cadastro.',
 card:true,
 body:'<p class="kicker">TAMÃO Studio · Gratuito</p><h1>Seu cartão digital, do seu jeito.</h1><p class="lead">Crie uma apresentação pessoal ou profissional, escolha um visual e baixe uma imagem pronta para enviar aos seus contatos.</p><noscript><p>Ative JavaScript para criar e baixar o cartão no navegador.</p></noscript><div class="workspace"><section class="panel" aria-labelledby="card-editor"><h2 id="card-editor">Personalize seu cartão</h2><div class="card-field"><label for="card-name">Nome ou marca</label><input id="card-name" maxlength="70" placeholder="Seu nome ou negócio" autocomplete="off"></div><div class="card-field"><label for="card-title">O que você faz ou gosta</label><input id="card-title" maxlength="90" placeholder="Uma profissão, interesse ou apresentação" autocomplete="off"></div><div class="card-field"><label for="card-contact">Contato ou endereço (opcional)</label><input id="card-contact" maxlength="100" placeholder="Seu WhatsApp, e-mail ou site" autocomplete="off"></div><div class="card-field"><label for="card-theme">Estilo</label><select id="card-theme"><option value="forest">Verde elegante</option><option value="midnight">Noite premium</option><option value="sand">Editorial natural</option><option value="ocean">Azul contemporâneo</option></select></div><small>Criação local. Não publicamos seus dados; escolha apenas informações que deseja compartilhar na imagem.</small><div class="actions"><button type="button" id="card-download" disabled>Baixar cartão PNG</button><button type="button" class="secondary" id="card-clear">Limpar</button></div><p class="status" id="card-status" role="status" aria-live="polite"></p></section><section class="panel preview card-preview" aria-labelledby="card-preview-title"><h2 id="card-preview-title">Prévia ao vivo</h2><canvas id="card-canvas" role="img" aria-label="Prévia do cartão personalizado"></canvas><small>Imagem em alta resolução · 1200 × 675 px</small></section></div><section><h2>Como criar um cartão digital?</h2><ol><li>Preencha seu nome e uma breve apresentação.</li><li>Escolha um dos estilos gratuitos e confira a prévia.</li><li>Baixe a imagem PNG e compartilhe pelo aplicativo que preferir.</li></ol><h2>Perguntas frequentes</h2><details><summary>Preciso ter empresa?</summary><p>Não. Você pode criar cartões pessoais ou profissionais, mesmo sem empresa.</p></details><details><summary>O cartão é publicado automaticamente?</summary><p>Não. Esta ferramenta gera uma imagem no seu dispositivo. Você decide com quem compartilhar.</p></details><details><summary>O cartão tem um link clicável?</summary><p>Não. O arquivo é uma imagem PNG; o contato aparece como texto.</p></details><p><a href="/ferramentas/gerar-qr-code/">Crie também um QR Code gratuito para seus links.</a></p></section>'
};

export const CARD_JS=String.raw`(()=>{
'use strict';
const id=s=>document.getElementById('card-'+s);
const name=id('name'),title=id('title'),contact=id('contact'),theme=id('theme'),canvas=id('canvas'),download=id('download'),clear=id('clear'),status=id('status');
const themes=Object.freeze({
 forest:{bg:'#10362b',fg:'#ffffff',muted:'#c4e7d8',accent:'#b8df8b'},
 midnight:{bg:'#151b2b',fg:'#fff8e7',muted:'#e2d4b6',accent:'#d8b66c'},
 sand:{bg:'#f4e9d9',fg:'#332a20',muted:'#554334',accent:'#925b39'},
 ocean:{bg:'#143b57',fg:'#ffffff',muted:'#d4eaf3',accent:'#80d6df'}
});
let generation=0,pendingDownload=null;
const ctx=canvas.getContext('2d');
canvas.width=1200;canvas.height=675;
function message(value,error=false){status.textContent=value;status.dataset.error=String(error);}
function clean(value){return String(value).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();}
function graphemes(value){return typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('pt-BR',{granularity:'grapheme'}).segment(value),x=>x.segment):Array.from(value);}
function lines(value,width){
 const out=[];let line='';
 for(const c of graphemes(value)){if(line&&ctx.measureText(line+c).width>width){out.push(line);line=c;}else line+=c;}
 if(line)out.push(line);return out;
}
function block(value,{y,size,min,maxLines,weight,color}){
 let fitted=[];
 for(let n=size;n>=min;n-=2){ctx.font=weight+' '+n+'px system-ui, sans-serif';fitted=lines(value,1000);if(fitted.length<=maxLines){ctx.fillStyle=color;for(let i=0;i<fitted.length;i++)ctx.fillText(fitted[i],100,y+i*n*1.18);return true;}}
 return false;
}
function paint(){
 generation++;if(pendingDownload)clearTimeout(pendingDownload.timer);pendingDownload=null;message('');download.disabled=true;
 if(!ctx){message('Seu navegador não consegue gerar a imagem.',true);return;}
 const t=Object.hasOwn(themes,theme.value)?themes[theme.value]:themes.forest;
 const n=clean(name.value),a=clean(title.value),c=clean(contact.value);
 ctx.fillStyle=t.bg;ctx.fillRect(0,0,1200,675);
 ctx.strokeStyle=t.accent;ctx.lineWidth=2;ctx.strokeRect(45,45,1110,585);
 ctx.fillStyle=t.accent;ctx.fillRect(100,112,90,8);
 ctx.beginPath();ctx.arc(1120,110,20,0,Math.PI*2);ctx.stroke();
 ctx.textBaseline='top';
 const ok=block(n||'Seu nome',{y:180,size:76,min:40,maxLines:2,weight:'700',color:t.fg})
 &&block(a||(!n?'Sua apresentação':''),{y:365,size:40,min:26,maxLines:2,weight:'400',color:t.muted})
 &&block(c,{y:525,size:32,min:22,maxLines:2,weight:'500',color:t.fg});
 if(!ok){message('Reduza o texto para caber no cartão.',true);return;}
 download.disabled=!n;
}
for(const input of [name,title,contact,theme])input.addEventListener('input',paint);
theme.addEventListener('change',paint);
clear.addEventListener('click',()=>{name.value='';title.value='';contact.value='';theme.value='forest';paint();name.focus();});
download.addEventListener('click',()=>{
 if(download.disabled||pendingDownload)return;
 const attempt={generation};pendingDownload=attempt;download.disabled=true;
 const current=()=>pendingDownload===attempt&&generation===attempt.generation;
 const finish=(error=false)=>{
  if(!current())return;
  clearTimeout(attempt.timer);pendingDownload=null;download.disabled=false;
  message(error?'Não foi possível salvar. Tente novamente.':'Imagem pronta para salvar.',error);
 };
 attempt.timer=setTimeout(()=>finish(true),15000);
 try{
  canvas.toBlob(blob=>{
   if(!current())return;
   if(!blob){finish(true);return;}
   let url,a;
   try{
    url=URL.createObjectURL(blob);a=document.createElement('a');
    a.href=url;a.download='cartao-tamao.png';document.body.append(a);a.click();
    finish();
   }catch{finish(true);}
   finally{if(a)a.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);}
  },'image/png');
 }catch{finish(true);}
});
paint();
})();`;
