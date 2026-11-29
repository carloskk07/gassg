// Studio document contract v1. Pure functions for browser, tests and future Edge API.
export const MAX_BLOCKS=8;
const themes=Object.freeze({
 forest:Object.freeze({bg:'#edf5ef',paper:'#ffffff',ink:'#18352c',accent:'#146c51',muted:'#486459'}),
 midnight:Object.freeze({bg:'#0e1626',paper:'#1b293d',ink:'#f9f5e9',accent:'#f0cc81',muted:'#cbd5e1'}),
 sand:Object.freeze({bg:'#f4ede1',paper:'#fffaf2',ink:'#372d24',accent:'#824b2e',muted:'#65564b'}),
 ocean:Object.freeze({bg:'#e9f3f8',paper:'#ffffff',ink:'#12364b',accent:'#14658b',muted:'#415f72'})
});
export const THEME_KEYS=Object.freeze(Object.keys(themes));
const plain=(value,max)=>{
 if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value))throw Error('Revise os textos e seus limites.');
 return value.trim();
};
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function exactKeys(value,keys){
 if(!record(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k)))throw Error('Formato de documento inválido.');
}
export function safeLink(raw){
 const s=plain(raw,500);
 if(!s||/[\s\\]/u.test(s))throw Error('Informe um endereço HTTPS válido.');
 let url;try{url=new URL(s);}catch{throw Error('Informe um endereço HTTPS válido.');}
 if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||url.hostname.endsWith('.')||url.port||url.hostname.startsWith('[')||/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)||/\.(local|internal|localhost|test|invalid|example)$/i.test(url.hostname))throw Error('Informe um endereço HTTPS público, sem usuário ou senha.');
 return url.href;
}
export function validateDocument(value){
 exactKeys(value,['version','theme','title','subtitle','blocks']);
 if(value.version!==1||!THEME_KEYS.includes(value.theme)||!Array.isArray(value.blocks)||value.blocks.length>MAX_BLOCKS)throw Error('Documento ou tema inválido.');
 const title=plain(value.title,90),subtitle=plain(value.subtitle,180);
 if(!title)throw Error('Informe um título para sua página.');
 const blocks=value.blocks.map(block=>{
  if(block?.type==='text'){exactKeys(block,['type','heading','body']);const heading=plain(block.heading,90),body=plain(block.body,700);if(!heading&&!body)throw Error('Preencha ou remova o bloco de texto.');return {type:'text',heading,body};}
  if(block?.type==='link'){exactKeys(block,['type','label','url']);const label=plain(block.label,90);if(!label)throw Error('Informe o título do link.');return {type:'link',label,url:safeLink(block.url)};}
  throw Error('Tipo de bloco inválido.');
 });
 return {version:1,theme:value.theme,title,subtitle,blocks};
}
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderDocument(input){
 const d=validateDocument(input);
 const t=themes[d.theme];
 const body=d.blocks.map(b=>b.type==='text'
  ?'<section class="tile">'+(b.heading?'<h2>'+esc(b.heading)+'</h2>':'')+(b.body?'<p>'+esc(b.body)+'</p>':'')+'</section>'
  :'<a class="tile link" rel="nofollow noopener noreferrer" href="'+esc(b.url)+'">'+esc(b.label)+' <span aria-hidden="true">↗</span></a>').join('');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+esc(d.title)+'</title><style>:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:'+t.bg+';color:'+t.ink+';font:16px/1.65 system-ui,sans-serif}main{max-width:680px;margin:auto;padding:40px 20px 48px}.hero{padding:28px 0 16px;text-align:center}h1{font-size:clamp(2rem,7vw,3.4rem);line-height:1.1;letter-spacing:-.045em;margin:16px 0;overflow-wrap:anywhere}h2{font-size:1.25rem;margin:0 0 8px;overflow-wrap:anywhere}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}.hero p{color:'+t.muted+'}.tile{display:block;background:'+t.paper+';border:1px solid '+t.muted+'35;border-radius:18px;padding:20px 24px;margin:14px 0;overflow-wrap:anywhere}.link{color:'+t.accent+';text-decoration:none;font-weight:700}.link span{float:right;margin-left:12px}.link:focus-visible{outline:3px solid '+t.accent+';outline-offset:3px}.mark{width:48px;height:5px;background:'+t.accent+';border-radius:20px;margin:auto}</style></head><body><main><header class="hero"><div class="mark"></div><h1>'+esc(d.title)+'</h1>'+(d.subtitle?'<p>'+esc(d.subtitle)+'</p>':'')+'</header>'+body+'</main></body></html>';
}
