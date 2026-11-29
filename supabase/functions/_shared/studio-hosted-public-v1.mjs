// Studio hosted page contract, separate from participant storefronts.
// A public page is a projection of an explicitly approved immutable snapshot,
// never of a draft, identity record, or arbitrary row from the owner API.
import {validateDocument,renderDocument} from './studio-document-v1.mjs';
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED=new Set(['admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar']);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const publicSlug=v=>typeof v==='string'&&v.length>=4&&v.length<=48&&SLUG.test(v)&&!RESERVED.has(v);
const securityHeaders=()=>({
 'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
 'X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','X-Content-Type-Options':'nosniff',
 'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
});
export function projectApprovedSnapshot(row,slug){
 if(!publicSlug(slug)||!row||row.slug!==slug||row.status!=='approved'||
  !Number.isSafeInteger(row.publishedRevision)||row.publishedRevision<1||
  row.approvedRevision!==row.publishedRevision||row.withdrawn!==false)return null;
 try{return {source:'studio_public_v1',slug,revision:row.publishedRevision,document:validateDocument(row.publishedDocument),indexable:false};}
 catch{return null;}
}
export function validatePublicProjection(value,slug){
 if(!publicSlug(slug)||!exact(value,['source','slug','revision','document','indexable'])||
  value.source!=='studio_public_v1'||value.slug!==slug||value.indexable!==false||
  !Number.isSafeInteger(value.revision)||value.revision<1)throw Error('INVALID_PUBLIC_PROJECTION');
 return validateDocument(value.document);
}
const errorPage=(title,message)=>'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+title+'</title><style>body{font:16px/1.6 system-ui,sans-serif;background:#edf5ef;color:#18352c;margin:0}main{max-width:540px;margin:12vh auto;padding:24px}a{color:#146c51}</style></head><body><main><h1>'+title+'</h1><p>'+message+'</p><a href="https://tamao.com.br/ferramentas/">Conheça o TAMÃO Studio</a></main></body></html>';
const reportReasons=Object.freeze({fraud:'Golpe ou fraude',harassment:'Assédio ou discriminação',privacy:'Exposição de dados pessoais',illegal:'Conteúdo ilegal ou perigoso',other:'Outro conteúdo inadequado'});
function reportForm(slug,revision){
 const options=Object.entries(reportReasons).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');
 return errorPage('Denunciar página','Selecione o motivo. Não informe dados pessoais. A denúncia será analisada pela equipe TAMÃO.').replace('</main>','<form method="post" action="/criacao/'+slug+'/denunciar" style="display:grid;gap:16px;margin:24px 0"><input type="hidden" name="snapshotRevision" value="'+revision+'"><label for="reason">Motivo</label><select id="reason" name="reason" required style="font:inherit;padding:12px"><option value="">Selecione</option>'+options+'</select><button type="submit" style="font:inherit;padding:12px;cursor:pointer">Enviar denúncia</button></form><p><a href="/criacao/'+slug+'/">Voltar à página</a></p></main>');
}
async function readReportBody(req){
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('content-type')||''))throw Error('INVALID_REPORT');
 const len=req.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>512))throw Error('INVALID_REPORT');
 if(!req.body)throw Error('INVALID_REPORT');
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>512)throw Error('INVALID_REPORT');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
 const params=new URLSearchParams(text),revision=params.get('snapshotRevision'),reason=params.get('reason');
 if([...params].length!==2||!/^\d{1,16}$/.test(revision||'')||!Object.hasOwn(reportReasons,reason||'')||!Number.isSafeInteger(Number(revision))||Number(revision)<1)throw Error('INVALID_REPORT');
 return {revision:Number(revision),reason};
}
export async function hostedStudioPage(request,{readApproved,report}){
 const headers=securityHeaders(),method=request.method,url=new URL(request.url);
 const respond=(html,status)=>new Response(method==='HEAD'?null:html,{status,headers});
 const missing=()=>respond(errorPage('Página indisponível','Esta criação não está publicada ou não está mais disponível.'),404);
 const unavailable=()=>respond(errorPage('Tente novamente','Não foi possível consultar a página agora.'),503);
 // Unique route namespace. No fallback to SPA, no leaked slug or status.
 if(url.hostname!=='tamao.com.br'||url.protocol!=='https:')return missing();
 const reportMatch=/^\/criacao\/([a-z0-9-]+)\/denunciar\/?$/.exec(url.pathname);
 if(reportMatch&&typeof report==='function'&&publicSlug(reportMatch[1])){
  const slug=reportMatch[1];
  headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace("form-action 'none'","form-action 'self'");
  // Same-origin form submission must retain its Origin; do not disclose
  // a page address to external sites through a Referer header.
  headers['Referrer-Policy']='same-origin';
  if(method==='POST'){
   if(request.headers.get('Origin')!=='https://tamao.com.br')return respond(errorPage('Solicitação recusada','Abra o formulário na página oficial.'),403);
   let input;try{input=await readReportBody(request);}catch{return respond(errorPage('Revise a denúncia','Selecione um motivo válido e tente novamente.'),400);}
   try{
    const accepted=await report(slug,input.revision,input.reason);
    return accepted===true?respond(errorPage('Denúncia recebida','O motivo foi registrado para análise. Nenhuma retirada ocorre automaticamente.'),200):missing();
   }catch{return unavailable();}
  }
  if(!['GET','HEAD'].includes(method)){headers.Allow='GET, HEAD, POST';return respond('',405);}
  try{const payload=await readApproved(slug);if(payload===null)return missing();validatePublicProjection(payload,slug);return respond(reportForm(slug,payload.revision),200);}catch{return unavailable();}
 }
 if(!['GET','HEAD'].includes(method)){headers.Allow='GET, HEAD';return respond('',405);}
 const match=/^\/criacao\/([a-z0-9-]+)\/?$/.exec(url.pathname);
 if(!match||!publicSlug(match[1]))return missing();
 const slug=match[1];
 try{
  const payload=await readApproved(slug);
  if(payload===null)return missing();
  const document=validatePublicProjection(payload,slug);
  const html=renderDocument(document);
  return respond(typeof report==='function'?html.replace('</main>','<footer style="text-align:center;margin-top:28px;font-size:.875rem"><a style="color:inherit" href="/criacao/'+slug+'/denunciar">Denunciar esta página</a></footer></main>'):html,200);
 }catch{return unavailable();}
}
