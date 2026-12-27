// Shared, bounded content contract for TAMÃO Publica. The original nine
// editable formats remain valid; HTML supplied by a customer is never accepted.
import {validateDocument,safeLink,renderDocument} from './studio-document-v1.mjs';
export const PUBLICA_TOOLS=Object.freeze(['criar-pagina','criar-link-na-bio','criar-vitrine','criar-catalogo','criar-cardapio','criar-portfolio','criar-pagina-evento','criar-pagina-comercial','criar-pagina-recomendacoes']);
export const PUBLICA_MAX_BYTES=6*1024*1024;
const priced=new Set(['criar-vitrine','criar-catalogo','criar-cardapio']);
const photos=new Set([...priced,'criar-portfolio','criar-pagina-comercial']);
const requiredContact=new Set(['criar-vitrine','criar-pagina-comercial']);
const requiredLink=new Set(['criar-link-na-bio','criar-pagina-recomendacoes']);
const fail=()=>{throw Error('Projeto incompatível com a publicação completa. Confira os campos e o tipo de arquivo.');};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const plain=(value,max,required=false)=>{
 if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value))fail();
 const t=value.trim();if(required&&!t)fail();return t;
};
const link=(v,required=false)=>plain(v,500,required)?safeLink(v):'';
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000')||new Date(v+'T12:00:00Z').toJSON()?.slice(0,10)!==v)fail();return v;};
const hour=v=>{if(typeof v!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))fail();return v;};
function price(v){
 const s=plain(v,500,true);
 if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))fail();
 const [whole,fraction='']=s.replace(/\./g,'').split(',');
 const c=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(c)||c<0||c>99999999999)fail();
 return String(Math.floor(c/100))+','+String(c%100).padStart(2,'0');
}
// Parse actual JPEG marker structure, not just a MIME prefix. Only bounded 8-bit
// baseline/progressive frames, exact end marker, no trailing payload. Remove
// comment and APP metadata (including EXIF/GPS); keep the image codestream.
// The browser preview separately decodes each photo before displaying it.
export function publicationJpeg(value){
 if(value==='')return '';
 const bad=()=>{throw Error('Foto inválida ou muito grande. Abra o projeto no editor e substitua a foto.');};
 const prefix='data:image/jpeg;base64,';
 if(typeof value!=='string'||value.length>1600000||!value.startsWith(prefix))bad();
 const base=value.slice(prefix.length);
 if(base.length%4!==0||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(base))bad();
 let bytes;try{bytes=atob(base);}catch{bad();}
 if(btoa(bytes)!==base||bytes.charCodeAt(0)!==255||bytes.charCodeAt(1)!==216)bad();
 const b=i=>bytes.charCodeAt(i),word=i=>b(i)*256+b(i+1);
 let pos=2,frame=false,scan=false,inScan=false,segments=0,start=2;
 const chunks=[bytes.slice(0,2)];
 while(pos<bytes.length){
  if(++segments>4096)bad();
  if(inScan){
   start=pos;
   while(pos<bytes.length){
    if(b(pos++)!==255)continue;
    const mark=pos-1;while(b(pos)===255)pos++;
    const m=b(pos);
    if(m===0||(m>=208&&m<=215)){pos++;continue;}
    pos=mark;break;
   }
   chunks.push(bytes.slice(start,pos));inScan=false;
  }
  start=pos;if(b(pos++)!==255)bad();while(b(pos)===255)pos++;
  const m=b(pos++);
  if(m===217){
   if(!frame||!scan||pos!==bytes.length)bad();
   chunks.push(bytes.slice(start,pos));
   return prefix+btoa(chunks.join(''));
  }
  if(![192,194,196,219,221,218,254].includes(m)&&!(m>=224&&m<=239))bad();
  if(pos+2>bytes.length)bad();const length=word(pos),end=pos+length;
  if(length<2||end>bytes.length)bad();
  if(m===192||m===194){
   if(frame||scan||length<11||b(pos+2)!==8)bad();
   const h=word(pos+3),w=word(pos+5),n=b(pos+7);
   if(!h||!w||h>800||w>900||![1,3].includes(n)||length!==8+3*n)bad();
   frame=true;
  }
  if(m===218){
   if(!frame||length<8||![1,2,3].includes(b(pos+2))||length!==6+2*b(pos+2))bad();
   scan=true;inScan=true;
  }
  if(m!==254&&!(m>=225&&m<=239))chunks.push(bytes.slice(start,end));
  // Keep only standard JFIF APP0 without thumbnails. Drop arbitrary APP0.
  if(m===224&&(length!==16||bytes.slice(pos+2,pos+7)!=='JFIF\0'||b(end-2)!==0||b(end-1)!==0))chunks.pop();
  pos=end;
 }
 return bad();
}
function presence(input,localDraft){
 if(!exact(input,['kind','version','slug','page','items'])||input.kind!=='tamao.studio.photos'||input.version!==1||!PUBLICA_TOOLS.slice(1).includes(input.slug)||!Array.isArray(input.items)||input.items.length<1||input.items.length>12)fail();
 const slug=input.slug,event=slug==='criar-pagina-evento',hasPrice=priced.has(slug),p=input.page;
 if(!exact(p,['title','intro','theme','layout','contact',...(event?['date','place']:[])])||!['forest','ocean','wine'].includes(p.theme)||!['cards','list'].includes(p.layout))fail();
 const page={title:plain(p.title,100,true),intro:plain(p.intro,800),theme:p.theme,layout:p.layout,contact:link(p.contact,requiredContact.has(slug)),...(event?{date:date(p.date),place:plain(p.place,180,true)}:{})};
 let photoBytes=0;
 const items=input.items.map(item=>{
  if(!exact(item,['name','body','picture',...(hasPrice?['cat','price']:event?['hour']:['link'])]))fail();
  if(!photos.has(slug)&&item.picture!=='')fail();
  if(typeof item.picture!=='string')fail();
  photoBytes+=item.picture.length;
  if(!localDraft&&photoBytes>PUBLICA_MAX_BYTES)throw Error('As fotos ultrapassam o limite da página. Reduza o tamanho das imagens e tente novamente.');
  return {name:plain(item.name,100,true),body:plain(item.body,550),picture:publicationJpeg(item.picture),
   ...(hasPrice?{cat:plain(item.cat,60,true),price:price(item.price)}:event?{hour:hour(item.hour)}:{link:link(item.link,requiredLink.has(slug))})};
 });
 return {kind:'tamao.studio.photos',version:1,slug,page,items};
}
// Canonical envelope, accepting every legacy file directly. No lossy conversion
// to the free eight-block document, no owner data or publication flag in file.
function canonical(input,localDraft){
 let content=input;
 if(input?.kind==='tamao.publica'){
  if(!exact(input,['kind','version','content'])||input.version!==1)fail();content=input.content;
 }
 const clean=content?.kind==='tamao.studio.photos'?presence(content,localDraft):validateDocument(content);
 return {kind:'tamao.publica',version:1,content:clean};
}
// Only the local editor can prepare an oversized draft. Item count, JPEG
// structure, dimensions, per-image limit and all content checks still apply.
export function publicationSizingDraft(input){return canonical(input,true);}
// PostgreSQL checks octet_length(doc::text). Its jsonb output adds one space
// per structural comma or colon. Never count punctuation inside user text.
export function publicationStorageBytes(project){
 const spaces=value=>{
  if(!value||typeof value!=='object')return 0;
  const values=Object.values(value);
  return Math.max(0,values.length-1)+(Array.isArray(value)?0:values.length)+values.reduce((n,v)=>n+spaces(v),0);
 };
 return new TextEncoder().encode(JSON.stringify(project)).byteLength+spaces(project);
}
export function publicationDocument(input){
 const result=canonical(input,false);
 if(publicationStorageBytes(result)>PUBLICA_MAX_BYTES)throw Error('O projeto ultrapassa 6 MiB. Reduza o tamanho das fotos.');
 return result;
}
export function publicationTitle(input){const d=publicationDocument(input).content;return d.page?.title||d.title;}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href=(url,label)=>'<a rel="nofollow noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
const themes=Object.freeze({forest:['#123e31','#166348','#eef5ef','#203a30'],ocean:['#143850','#1d6185','#ecf4f9','#17374a'],wine:['#51233c','#863b5e','#f8f0e9','#442d39']});
export const PUBLICA_CSP="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function branding(html){return html.replace('</main>','<footer style="text-align:center;padding:32px 12px 12px;color:inherit;font-size:13px"><a style="color:inherit" rel="noopener noreferrer" href="https://tamao.com.br/ferramentas/">Criado com TAMÃO Studio</a></footer></main>');}
export function renderPublica(input,{hosted=false}={}){
 const d=publicationDocument(input).content;
 if(!d.page){const html=renderDocument(d);return hosted?branding(html):html;}
 const {page:p,items}=d,[dark,accent,bg,ink]=themes[p.theme];
 const groups=new Map();
 for(const n of items){
  const group=n.cat||'';
  const item='<article>'+(n.picture?'<img alt="'+esc(n.name)+'" src="'+n.picture+'" decoding="async" loading="lazy">':'')+'<div class="item-copy"><h3>'+esc(n.name)+'</h3>'+
    (n.price!==undefined?'<strong>'+esc((Number(n.price.replace(',','.'))).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))+'</strong>':'')+
    (n.hour?'<strong>'+esc(n.hour)+'</strong>':'')+(n.body?'<p>'+esc(n.body)+'</p>':'')+(n.link?href(n.link,'Abrir '+n.name):'')+'</div></article>';
  if(!groups.has(group))groups.set(group,[]);groups.get(group).push(item);
 }
 const hero='<header><h1>'+esc(p.title)+'</h1>'+(p.intro?'<p>'+esc(p.intro)+'</p>':'')+(p.date?'<p>'+esc(p.date.split('-').reverse().join('/')+' · '+p.place)+'</p>':'')+(p.contact?href(p.contact,'Entrar em contato'):'')+'</header>';
 const body=hero+[...groups].map(([name,list])=>'<section>'+(name?'<h2>'+esc(name)+'</h2>':'')+'<div class="studio-page-'+p.layout+'">'+list.join('')+'</div></section>').join('');
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+PUBLICA_CSP+'"><title>'+esc(p.title)+'</title><style>*{box-sizing:border-box}body{margin:0;background:'+bg+';color:'+ink+';font:16px/1.6 system-ui,sans-serif}main{max-width:1080px;margin:auto;padding:clamp(16px,4vw,48px)}header{background:'+dark+';color:#fff;border-radius:25px;padding:clamp(24px,5vw,58px);box-shadow:0 12px 32px #17372d18}h1{max-width:850px;font-size:clamp(2.2rem,7vw,4rem);line-height:1.06;letter-spacing:-.045em;margin:0 0 18px;overflow-wrap:anywhere}header p{max-width:680px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}a{color:'+accent+';font-weight:750;display:inline-block;padding:11px 0;overflow-wrap:anywhere}header a{background:#fff;color:'+dark+';padding:12px 20px;border-radius:12px;margin-top:12px;text-decoration:none}section{margin:28px 0}h2{font-size:1.5rem;letter-spacing:-.025em;margin:0 0 12px;overflow-wrap:anywhere}.studio-page-cards,.studio-page-list{display:grid;gap:16px}.studio-page-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr))}.studio-page-list{grid-template-columns:minmax(0,1fr)}article{min-width:0;overflow:hidden;background:#fff;border:1px solid '+accent+'25;border-radius:18px;box-shadow:0 6px 18px #17372d0a}article img{display:block;width:100%;height:auto;max-height:330px;object-fit:contain;background:'+bg+'}article .item-copy{padding:20px}h3{font-size:1.2rem;line-height:1.3;margin:0 0 6px;overflow-wrap:anywhere}strong{color:'+accent+';font-size:1.15rem}a:focus-visible{outline:3px solid '+accent+';outline-offset:3px}@media(min-width:650px){.studio-page-list article:has(img){display:grid;grid-template-columns:minmax(0,1fr) 2fr;align-items:center}}@media print{header,article{box-shadow:none}article{break-inside:avoid}}</style></head><body><main>'+body+'</main></body></html>';
 return hosted?branding(html):html;
}
