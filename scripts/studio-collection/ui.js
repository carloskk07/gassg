export function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== false && value != null) node.setAttribute(key, value === true ? '' : String(value));
  }
  return node;
}
export const byId = id => document.getElementById(id);
export const controls = byId('sc-controls'), result = byId('sc-result');
export const money = cents => (cents / 100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const asDate = value => value.split('-').reverse().join('/');
export const today = () => {const d = new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
export function cents(value) {
  const s=String(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)) throw Error('Informe um valor em reais, como 125,90.');
  const [whole,fraction='']=s.replace(/\./g,'').split(',');
  const number=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(number)||number>99999999999)throw Error('O valor excede o limite deste campo.');
  return number;
}
export function field(parent,key,label,type='text',options={}) {
  const wrapper=el('label',null,{class:'sc-field'}), title=el('span',label);
  let node;
  if(Array.isArray(type)) {
    node=el('select');
    for(const option of type){const [value,caption]=Array.isArray(option)?option:[option,option]; node.append(el('option',caption,{value}));}
  } else if(type==='textarea') node=el('textarea',null,{rows:options.rows||3});
  else node=el('input',null,{type});
  node.name=key;
  if(['textarea','text','email','url'].includes(type))node.maxLength=options.maxLength||500;
  for(const [k,v] of Object.entries(options)){
    if(k==='hint'||k==='value'||k==='rows')continue;
    if(v!==false&&v!=null)node.setAttribute(k,v===true?'':String(v));
  }
  if(options.value!==undefined)node.value=options.value;
  wrapper.append(title,node);
  if(options.hint)wrapper.append(el('small',options.hint));
  parent.append(wrapper);
  return node;
}
export function message(text,error=false){const box=byId('sc-status');box.textContent=text;box.dataset.error=String(error);}
export function resetOutput(){result.replaceChildren();byId('sc-output').hidden=true;}
export function output(...nodes){result.replaceChildren(...nodes);byId('sc-output').hidden=false;}
export function button(label,action,primary=false){
  const node=el('button',label,{type:'button',class:primary?'sc-primary':'sc-secondary'});
  node.addEventListener('click',async()=>{if(node.disabled)return;node.disabled=true;try{await action();}catch(e){message(e.message||'Não foi possível concluir.',true);}finally{node.disabled=false;}});
  return node;
}
export function form(onSubmit,caption='Gerar resultado') {
  const f=el('form',null,{class:'sc-form'}),fields=el('div',null,{class:'sc-fields'}),submit=el('button',caption,{type:'submit',class:'sc-primary'});
  f.append(fields,submit);controls.append(f);
  f.addEventListener('submit',async event=>{
    event.preventDefault();if(submit.disabled)return;submit.disabled=true;message('');
    try{await onSubmit(Object.fromEntries(new FormData(f)),f);}catch(e){message(e.message||'Confira os dados e tente novamente.',true);}
    finally{submit.disabled=false;}
  });
  return {f,fields,submit};
}
export function fileCheck(file,maxMB=16){
  if(!(file instanceof File)||!file.size)throw Error('Escolha um arquivo válido.');
  if(file.size>maxMB*1024*1024)throw Error('Cada arquivo pode ter até '+maxMB+' MB.');
}
export function download(blob,name){
  const url=URL.createObjectURL(blob),a=el('a',null,{href:url,download:name});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function saveText(text,name,type='text/plain;charset=utf-8'){download(new Blob([text],{type}),name);}
export function printResult(){window.print();}
export const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeUrl(value){
  let url;
  try{url=new URL(String(value));}catch{throw Error('Informe um endereço completo que comece com https://.');}
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.'))throw Error('Use um link HTTPS válido, sem credenciais.');
  return url.href;
}
export function plainPage(title,body,extraCss=''){
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escapeHtml(title)+'</title><style>*{box-sizing:border-box}body{color:#172b22;background:#fff;font:17px/1.6 system-ui,sans-serif;margin:0}main{max-width:860px;margin:auto;padding:clamp(18px,5vw,56px);overflow-wrap:anywhere}h1{font-size:clamp(2rem,5vw,3rem);line-height:1.12}h2{font-size:1.35rem}article{padding:18px 0;border-top:1px solid #ced8d1;break-inside:avoid}p{white-space:pre-wrap}img{max-width:100%;height:auto}a{color:#12533e}table{border-collapse:collapse}th,td{padding:8px;border:1px solid #ccd6ce;text-align:left}'+extraCss+'</style></head><body><main>'+body+'</main></body></html>';
}
export function previewHtml(title,html,name,color='#124a36'){
  const preview=el('div',null,{class:'sc-page-preview','aria-label':'Prévia de '+title});
  preview.style.setProperty('--sc-preview-color',color);
  const allowed=new Set(['HEADER','SECTION','ARTICLE','P','H1','H2','STRONG','A','IMG','DIV']);
  function append(parent,node){
    if(node.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(node.textContent));return;}
    if(!allowed.has(node.tagName))return;
    const tag=node.tagName==='H1'?'h3':node.tagName==='H2'?'h4':node.tagName==='HEADER'?'section':node.tagName.toLowerCase();
    const child=el(tag);
    if(node.tagName==='HEADER')child.className='sc-page-heading';
    if(tag==='div'&&['studio-page-cards','studio-page-list'].includes(node.className))child.className=node.className;
    if(tag==='img'){const src=node.getAttribute('src')||'';if(!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(src))return;child.src=src;child.alt=node.getAttribute('alt')||'';}
    if(tag==='a'){child.href=safeUrl(node.getAttribute('href'));child.rel='noopener noreferrer';child.target='_blank';}
    for(const next of node.childNodes)append(child,next);
    parent.append(child);
  }
  const content=new DOMParser().parseFromString(html,'text/html').querySelector('main');
  for(const node of content.childNodes)append(preview,node);
  output(preview,button('Baixar página HTML',()=>saveText(html,name,'text/html;charset=utf-8')));
}
export async function readJson(file,limit=2){fileCheck(file,limit);try{return JSON.parse(await file.text());}catch{throw Error('O arquivo não contém JSON válido.');}}
export function jsonFile(value,name){saveText(JSON.stringify(value,null,2),name,'application/json');}
export function toolbar(...nodes){const row=el('div',null,{class:'sc-toolbar'});row.append(...nodes);return row;}
export function splitLines(text){return String(text).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);}
export function canvasBlob(canvas,type='image/png',quality){return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('O navegador não conseguiu exportar a imagem.')),type,quality));}
export async function localImage(file){
  fileCheck(file);if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Escolha uma imagem JPG, PNG ou WebP.');
  const url=URL.createObjectURL(file),img=new Image();
  try{img.src=url;await img.decode();if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>32000000)throw Error();return img;}
  catch{throw Error('Use uma imagem legível de até 32 megapixels.');}
  finally{URL.revokeObjectURL(url);}
}
export function makeCanvas(width,height,label){
  const c=el('canvas',null,{'aria-label':label,role:'img'});c.width=width;c.height=height;return c;
}
export function frameImage(ctx,img,x,y,w,h){
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/scale,sh=h/scale;
  ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);
}
export function exportCanvas(canvas,name){return button('Baixar PNG',async()=>download(await canvasBlob(canvas),name+'.png'));}

// Local navigation must leave a questionnaire or proposal's #convite intact.
for(const nav of document.querySelectorAll('.sc-switch,.ts-guide-link,.ts-return,.tp-options a[href^="#"]')){
  nav.addEventListener('click',event=>{
    if(event.defaultPrevented)return;
    const control=nav.getAttribute('aria-controls');
    if(!control&&!location.hash.startsWith('#convite='))return;
    const target=byId(control||nav.hash.slice(1));
    if(!target||target.hidden)return;
    event.preventDefault();
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  });
}
