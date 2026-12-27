// Only the configured public key and fixed endpoint; no cookies, visitor
// headers or service credentials are forwarded. Candidate registration only.
import {PUBLICA_MAX_BYTES} from './studio-publica-document-v1.mjs';
import {hostedPublica,publicaSlug} from './studio-publica-hosting-v1.mjs';
export const PUBLICA_ENDPOINT='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publica';
const maximum=PUBLICA_MAX_BYTES+4096;
const reasons=Object.freeze({fraud:'Fraude ou golpe',harassment:'Assédio ou abuso',privacy:'Violação de privacidade',illegal:'Conteúdo ilegal',other:'Outro motivo'});
const positive=v=>Number.isSafeInteger(v)&&v>0;
async function boundedJson(response,max=maximum){
 if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('UPSTREAM_INVALID');
 const n=response.headers.get('content-length');
 if(n!==null&&(!/^\d+$/.test(n)||Number(n)>max))throw Error('UPSTREAM_SIZE');
 if(!response.body)throw Error('UPSTREAM_INVALID');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,body='';
 try{
  for(;;){const r=await reader.read();if(r.done)break;if((bytes+=r.value.byteLength)>max)throw Error('UPSTREAM_SIZE');body+=decoder.decode(r.value,{stream:true});}
  return JSON.parse(body+decoder.decode());
 }catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
export function createPublicaTransport({publicKey,fetcher=(url,init)=>globalThis.fetch(url,init),timeoutMs=3000}={}){
 if(typeof publicKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(publicKey)||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('PUBLICA_CONFIG');
 return async body=>{
  const action=body?.action;
  if(!publicaSlug(body?.slug)||!['view','visit','report'].includes(action)||action!=='view'&&!positive(body.revision)||action==='report'&&!Object.hasOwn(reasons,body.reason))throw Error('PUBLICA_REQUEST');
  const keys=action==='view'?2:action==='visit'?3:4;if(Object.keys(body).length!==keys)throw Error('PUBLICA_REQUEST');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetcher(PUBLICA_ENDPOINT,{method:'POST',redirect:'manual',signal:controller.signal,headers:{'Content-Type':'application/json','Cache-Control':'no-store',apikey:publicKey},body:JSON.stringify(body)});
   if(response.redirected||response.type==='opaqueredirect'||!/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')||'')||![200,404].includes(response.status))throw Error('UPSTREAM_UNAVAILABLE');
   const data=await boundedJson(response,action==='view'?maximum:2048);
   if(response.status===404){if(data?.error==='NOT_FOUND'&&Object.keys(data).length===1)return null;throw Error('UPSTREAM_UNAVAILABLE');}
   if(action==='view'){
    if(!data||Object.keys(data).length!==4||data.source!=='tamao_publica_v1'||data.slug!==body.slug||!positive(data.revision))throw Error('UPSTREAM_INVALID');
   }else if(data?.accepted!==true||Object.keys(data).length!==1)throw Error('UPSTREAM_INVALID');
   return data;
  }finally{clearTimeout(timer);}
 };
}
const reportHeaders={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const reportPage=(title,content,status=200)=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+'</title><style>body{background:#f3f6f4;color:#173126;font:16px system-ui;margin:0;padding:22px}main{background:white;border:1px solid #d8e4dd;max-width:520px;margin:6vh auto;padding:28px;border-radius:20px}label{display:flex;align-items:center;gap:12px;padding:12px;border-bottom:1px solid #e2e8e4}button{margin:20px 0;background:#136545;color:white;border:0;border-radius:10px;padding:15px;font:inherit;font-weight:700;width:100%}a{color:#126343}</style><main><h1>'+title+'</h1>'+content+'</main></html>',{status,headers:reportHeaders});
export function createPublicaHostedRoute(options={}){
 const transport=createPublicaTransport(options);
 return async(request,{waitUntil}={})=>{
  const url=new URL(request.url),match=/^\/publica\/([a-z0-9-]+)\/denunciar\/?$/.exec(url.pathname);
  if(match&&url.origin==='https://tamao.com.br'&&publicaSlug(match[1])){
   const slug=match[1],back='<p><a href="/publica/'+slug+'/">Voltar à página</a></p>';
   try{
    if(request.method==='GET'){
     const page=await transport({action:'view',slug});if(!page)return reportPage('Página indisponível',back,404);
     return reportPage('Denunciar conteúdo','<p>Escolha o motivo. O TAMÃO vai avaliar esta versão da página.</p><form method="post"><input type="hidden" name="revision" value="'+page.revision+'">'+Object.entries(reasons).map(([key,label])=>'<label><input required name="reason" type="radio" value="'+key+'">'+label+'</label>').join('')+'<button>Enviar denúncia</button></form>'+back);
    }
    if(request.method!=='POST')return reportPage('Método não permitido',back,405);
    if(request.headers.get('origin')!=='https://tamao.com.br'||!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))return reportPage('Solicitação inválida',back,403);
    const reader=request.body?.getReader();if(!reader)return reportPage('Solicitação inválida',back,400);
    let bytes=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
    try{for(;;){const part=await reader.read();if(part.done)break;if((bytes+=part.value.byteLength)>1024){await reader.cancel();return reportPage('Solicitação inválida',back,413);}raw+=decoder.decode(part.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
    const form=new URLSearchParams(raw),revision=Number(form.get('revision')),reason=form.get('reason');
    if([...form].length!==2||form.getAll('revision').length!==1||!positive(revision)||!Object.hasOwn(reasons,reason))return reportPage('Solicitação inválida',back,400);
    if(!await transport({action:'report',slug,revision,reason}))return reportPage('Esta versão não está disponível',back,409);
    return reportPage('Denúncia recebida','<p>O conteúdo foi encaminhado para análise.</p>'+back);
   }catch{return reportPage('Não foi possível enviar ou consultar','<p>Tente novamente mais tarde.</p>'+back,503);}
  }
  let viewed=null;
  const response=await hostedPublica(request,{readApproved:async slug=>{viewed=await transport({action:'view',slug});return viewed;}});
  if(response.status!==200||!viewed||request.method!=='GET')return response;
  // Metrics are approximate and best effort; a failure never prevents a valid
  // page from loading. HEAD requests and moderation previews are not counted.
  const metric=transport({action:'visit',slug:viewed.slug,revision:viewed.revision}).catch(()=>null);
  if(typeof waitUntil==='function')waitUntil(metric);else await metric;
  const html=(await response.text()).replace('</main>','<div style="text-align:center;padding:16px;font-size:12px"><a rel="nofollow" style="color:inherit" href="/publica/'+viewed.slug+'/denunciar/">Denunciar conteúdo</a></div></main>');
  return new Response(html,{status:200,headers:response.headers});
 };
}
