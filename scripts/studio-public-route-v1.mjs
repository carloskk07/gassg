// Hosted Studio transport: only the approved public projection is requested.
// No customer cookie, token, referrer, user-supplied endpoint or service key.
import {publicSlug,validatePublicProjection,hostedStudioPage} from './studio-hosted-public-v1.mjs';
export const STUDIO_PUBLIC_ENDPOINT='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publication';
const MAX_RESPONSE_BYTES=65536;
async function boundedJson(response){
 if(!String(response.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('STUDIO_UPSTREAM_INVALID');
 const declared=response.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_RESPONSE_BYTES))throw Error('STUDIO_UPSTREAM_INVALID');
 if(!response.body)throw Error('STUDIO_UPSTREAM_INVALID');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,body='';
 try{
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>MAX_RESPONSE_BYTES)throw Error('STUDIO_UPSTREAM_INVALID');
   body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();
  return JSON.parse(body);
 }catch(e){
  try{await reader.cancel();}catch{}
  throw e;
 }finally{reader.releaseLock();}
}
// Invoke the platform global as a method during the request, not a detached
// reference captured at module initialization (Workers can require its receiver).
function createStudioPublicTransport({publicKey,fetcher=(url,init)=>globalThis.fetch(url,init),timeoutMs=2500}={}){
 if(typeof publicKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(publicKey))throw Error('STUDIO_PUBLIC_KEY_REQUIRED');
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('STUDIO_TIMEOUT_INVALID');
 return async body=>{
  if(!publicSlug(body.slug))throw Error('STUDIO_SLUG_INVALID');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   // Pages projects may use a compatibility date before Request.cache was
   // implemented. A fresh server-side POST does not forward ambient browser
   // credentials and is not cacheable by default. Request/response no-store
   // protects withdrawal. Avoid optional vendor cache overrides for POST.
   let response;
   try{response=await fetcher(STUDIO_PUBLIC_ENDPOINT,{method:'POST',
    headers:{'Content-Type':'application/json','Cache-Control':'no-store',apikey:publicKey},
    // Workers rejects redirect:'error'. Manual mode prevents forwarding the
    // POST or its headers to any Location; reject the response explicitly.
    body:JSON.stringify(body),signal:controller.signal,redirect:'manual'});
   }catch(error){
    // Never expose exception text, request URL, visitor data or credentials.
    throw Error(controller.signal.aborted?'STUDIO_UPSTREAM_TIMEOUT':/illegal invocation/i.test(String(error?.message||''))?'STUDIO_UPSTREAM_INVOCATION':'STUDIO_UPSTREAM_NETWORK');
   }
   if(response.redirected||response.type==='opaqueredirect'||(response.status>=300&&response.status<400))throw Error('STUDIO_UPSTREAM_REDIRECT');
   if(!/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')||''))throw Error('STUDIO_UPSTREAM_CACHE_UNSAFE');
   if(response.status!==200&&response.status!==404)throw Error(response.status===429?'STUDIO_UPSTREAM_QUOTA':[401,403].includes(response.status)?'STUDIO_UPSTREAM_AUTH':'STUDIO_UPSTREAM_UNAVAILABLE');
   const value=await boundedJson(response);
   // A missing Edge Function (gateway 404) is not proof of withdrawal.
   if(response.status===404){
    if(value&&Object.keys(value).length===1&&value.error==='NOT_FOUND')return null;
    throw Error('STUDIO_UPSTREAM_UNAVAILABLE');
   }
   return value;
  }finally{clearTimeout(timer);}
 };
}
export function createStudioPublicReader(options){
 const transport=createStudioPublicTransport(options);
 return async slug=>{
  const value=await transport({action:'view',slug});
  if(value===null)return null;
  const document=validatePublicProjection(value,slug);
  return {source:'studio_public_v1',slug,revision:value.revision,document,indexable:false};
 };
}
export function createStudioReportWriter(options){
 const transport=createStudioPublicTransport(options);
 return async (slug,snapshotRevision,reason)=>{
  const value=await transport({action:'report',slug,snapshotRevision,reason});
  if(value===null)return null;
  if(!value||Object.keys(value).length!==2||value.source!=='studio_report_v1'||value.accepted!==true)throw Error('STUDIO_REPORT_INVALID');
  return true;
 };
}
// Used by the eventual Pages route; not registered in customer _routes.json
// until publication/moderation, real integration and recovery gates pass.
export function createStudioHostedRoute(options){
 const readApproved=createStudioPublicReader(options);
 const report=createStudioReportWriter(options);
 return async request=>{
  // Diagnostic scope is per request; only a fixed non-sensitive enum can leave
  // the server. The public error page and fail-closed HTTP 503 remain unchanged.
  let diagnostic='STUDIO_UNAVAILABLE';
  const allowed=new Set(['STUDIO_UPSTREAM_TIMEOUT','STUDIO_UPSTREAM_INVOCATION','STUDIO_UPSTREAM_NETWORK','STUDIO_UPSTREAM_REDIRECT','STUDIO_UPSTREAM_CACHE_UNSAFE','STUDIO_UPSTREAM_QUOTA','STUDIO_UPSTREAM_AUTH','STUDIO_UPSTREAM_UNAVAILABLE','STUDIO_UPSTREAM_INVALID','INVALID_PUBLIC_PROJECTION','STUDIO_REPORT_INVALID']);
  const observed=operation=>async(...args)=>{
   try{return await operation(...args);}catch(error){
    if(allowed.has(error?.message))diagnostic=error.message;
    throw error;
   }
  };
  const response=await hostedStudioPage(request,{readApproved:observed(readApproved),report:observed(report)});
  if(response.status!==503)return response;
  const headers=new Headers(response.headers);
  headers.set('X-Tamao-Studio-Diagnostic',diagnostic);
  return new Response(response.body,{status:503,headers});
 };
}
