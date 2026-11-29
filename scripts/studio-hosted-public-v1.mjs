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
export async function hostedStudioPage(request,{readApproved}){
 const headers=securityHeaders(),method=request.method,url=new URL(request.url);
 const respond=(html,status)=>new Response(method==='HEAD'?null:html,{status,headers});
 const missing=()=>respond(errorPage('Página indisponível','Esta criação não está publicada ou não está mais disponível.'),404);
 const unavailable=()=>respond(errorPage('Tente novamente','Não foi possível consultar a página agora.'),503);
 // Unique route namespace. No fallback to SPA, no leaked slug or status.
 if(!['GET','HEAD'].includes(method)){headers.Allow='GET, HEAD';return respond('',405);}
 if(url.hostname!=='tamao.com.br'||url.protocol!=='https:')return missing();
 const match=/^\/criacao\/([a-z0-9-]+)\/?$/.exec(url.pathname);
 if(!match||!publicSlug(match[1]))return missing();
 const slug=match[1];
 try{
  const payload=await readApproved(slug);
  if(payload===null)return missing();
  const document=validatePublicProjection(payload,slug);
  return respond(renderDocument(document),200);
 }catch{return unavailable();}
}
