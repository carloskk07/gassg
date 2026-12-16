import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const handlers=new Map();
const store=new Map();

function keyOf(key){
  if(typeof key==='string')return key;
  return String(key?.url||key);
}
const cache={
  async put(key,response){store.set(keyOf(key),response.clone())},
  async match(key){const value=store.get(keyOf(key)); return value?value.clone():undefined},
  async addAll(){},
};
const cachesMock={
  async open(){return cache},
  async keys(){return ['tamao-sg-v1.57','tamao-sg-v1.70.29']},
  async delete(name){return name!=='tamao-sg-v1.70.29'}
};
let fetchImpl=async()=>{throw new Error('fetch not configured')};

const context={
  self:{
    location:{origin:'https://tamao.com.br'},
    registration:{scope:'https://tamao.com.br/'},
    clients:{claim:async()=>{},matchAll:async()=>[],openWindow:async()=>{}},
    skipWaiting:async()=>{},
    addEventListener(type,fn){handlers.set(type,fn)}
  },
  caches:cachesMock,
  fetch:(...args)=>fetchImpl(...args),
  URL,Response,Promise,console
};
vm.runInNewContext(source,context,{filename:'sw.js'});

async function dispatchFetch(req){
  let responsePromise=null;
  handlers.get('fetch')({
    request:req,
    respondWith(value){responsePromise=Promise.resolve(value)}
  });
  assert.ok(responsePromise,'fetch handler precisa responder');
  return await responsePromise;
}

// 1) A navegação direta para um JSON não pode envenenar ./index.html.
store.set('./index.html',new Response('<html>shell-antigo</html>',{status:200,headers:{'content-type':'text/html'}}));
fetchImpl=async req=>{
  assert.equal(req.url,'https://tamao.com.br/portal-build.json');
  return new Response('{"schemaVersion":1}',{status:200,headers:{'content-type':'application/json'}});
};
const jsonReq={method:'GET',url:'https://tamao.com.br/portal-build.json',mode:'navigate'};
const jsonRes=await dispatchFetch(jsonReq);
assert.equal(await jsonRes.text(),'{"schemaVersion":1}');
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-antigo</html>','JSON não pode substituir o app shell');
assert.equal(await (await cache.match(jsonReq)).text(),'{"schemaVersion":1}','recurso não-HTML pode ser cacheado na própria chave');

// 2) Uma navegação HTML válida deve renovar o app shell.
fetchImpl=async()=>new Response('<html>shell-novo</html>',{status:200,headers:{'content-type':'text/html; charset=utf-8'}});
const homeReq={method:'GET',url:'https://tamao.com.br/',mode:'navigate'};
const homeRes=await dispatchFetch(homeReq);
assert.equal(await homeRes.text(),'<html>shell-novo</html>');
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>');

// 2.1) Uma landing editorial HTML não pode substituir o shell principal.
fetchImpl=async()=>new Response('<html>pagina-editorial-revendas</html>',{status:200,headers:{'content-type':'text/html; charset=utf-8'}});
const editorialReq={method:'GET',url:'https://tamao.com.br/para-revendas/',mode:'navigate'};
const editorialRes=await dispatchFetch(editorialReq);
assert.match(await editorialRes.text(),/pagina-editorial-revendas/);
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>',
  'landings independentes não podem substituir o app shell em cache');
assert.match(await (await cache.match(editorialReq)).text(),/pagina-editorial-revendas/);

// A URL editorial visitada segue disponível no modo offline.
fetchImpl=async()=>{throw new Error('offline')};
const editorialOfflineRes=await dispatchFetch(editorialReq);
assert.match(await editorialOfflineRes.text(),/pagina-editorial-revendas/);
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>');

// 2.2) All independent public pages use their own cache keys.
// A tool or discovery landing must never overwrite the application shell.
const publicPaths=['/ferramentas/','/ferramentas/criar-cartao-de-visita/','/ferramentas/calcular-consumo-energia-eletrica/?ref=ABC123','/profissionais/','/caronas/','/ar/profesionales/','/ar/viajes-compartidos/','/hospedagens/','/agenda/','/p/perfil-publico/','/convite/minha-rede/'];
for(const [i,path] of publicPaths.entries()){
 const req={method:'GET',url:'https://tamao.com.br'+path,mode:'navigate'};
 const body='<html>independent-'+i+'</html>';
 fetchImpl=async()=>new Response(body,{status:200,headers:{'content-type':'text/html'}});
 assert.equal(await (await dispatchFetch(req)).text(),body);
 assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>');
 fetchImpl=async()=>{throw new Error('offline')};
 assert.equal(await (await dispatchFetch(req)).text(),body);
}
const unvisited={method:'GET',url:'https://tamao.com.br/ferramentas/criar-curriculo/',mode:'navigate'};
fetchImpl=async()=>{throw new Error('offline')};
const unavailable=await dispatchFetch(unvisited);
assert.equal(unavailable.status,503);
assert.match(unavailable.headers.get('x-robots-tag'),/noindex/);
assert.match(await unavailable.text(),/indisponível sem conexão/);
assert.equal(await cache.match(unvisited),undefined);
const unknown={method:'GET',url:'https://tamao.com.br/alguma-rota',mode:'navigate'};
fetchImpl=async()=>new Response('<html>unknown-html</html>',{status:200,headers:{'content-type':'text/html'}});
assert.equal(await (await dispatchFetch(unknown)).text(),'<html>unknown-html</html>');
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>');
// A root redirect to a different URL also cannot replace the shell.
fetchImpl=async()=>{
 const res=new Response('<html>redirected-tool</html>',{status:200,headers:{'content-type':'text/html'}});
 Object.defineProperty(res,'url',{value:'https://tamao.com.br/ferramentas/'});
 return res;
};
await dispatchFetch(homeReq);
assert.equal(await (await cache.match('./index.html')).text(),'<html>shell-novo</html>');
// Published user creations remain network-only; never serve or cache an old snapshot.
const creation={method:'GET',url:'https://tamao.com.br/criacao/perfil-teste/',mode:'navigate'};
fetchImpl=async(req,options)=>{
 assert.equal(options.cache,'no-store');
 return new Response('missing',{status:404});
};
assert.equal((await dispatchFetch(creation)).status,404);
assert.equal(await cache.match(creation),undefined);
console.log('PWA_PUBLIC_ROUTE_ISOLATION_OK: 11 independent pages, exact offline keys, explicit offline unavailable, root redirect and unknown HTML isolation, published creations network-only.');
// 3) Offline em rota não cacheada deve cair no shell HTML, nunca em JSON.
fetchImpl=async()=>{throw new Error('offline')};
const offlineReq={method:'GET',url:'https://tamao.com.br/outra-rota',mode:'navigate'};
const offlineRes=await dispatchFetch(offlineReq);
assert.match(await offlineRes.text(),/shell-novo/);

// 4) Um 5xx de asset same-origin deve usar a última cópia boa.
const cssReq={method:'GET',url:'https://tamao.com.br/css/base.css',mode:'same-origin'};
store.set(cssReq.url,new Response('body{display:block}',{status:200,headers:{'content-type':'text/css'}}));
fetchImpl=async()=>new Response('erro temporário',{status:503,headers:{'content-type':'text/plain'}});
const cssRes=await dispatchFetch(cssReq);
assert.equal(await cssRes.text(),'body{display:block}','5xx deve cair no cache bom do asset');

// 4.1) Versioned bundle uses the exact installed snapshot without an HTTP
// roundtrip. Runtime-config and unversioned assets must remain network-first.
const pinnedReq={method:'GET',url:'https://tamao.com.br/js/admin.js?v=stable-source-sha',mode:'same-origin'};
store.set(pinnedReq.url,new Response('window.adminPage=function(){}',{status:200}));
fetchImpl=async()=>{throw new Error('Cache-first should not use the network for a pinned snapshot')};
const cachedAdmin=await dispatchFetch(pinnedReq);
assert.equal(await cachedAdmin.text(),'window.adminPage=function(){}');
const runtimeReq={method:'GET',url:'https://tamao.com.br/js/runtime-config.js?v=stable-source-sha',mode:'same-origin'};
store.set(runtimeReq.url,new Response('old-config',{status:200}));
fetchImpl=async()=>new Response('new-config',{status:200});
const runtimeRes=await dispatchFetch(runtimeReq);
assert.equal(await runtimeRes.text(),'new-config','Runtime configuration may not be pinned in stale cache');

// 5) A rede do SW deve ignorar HTTP cache para reduzir bundle obsoleto pós-deploy.
assert.match(source,/fetch\(req,\{cache:'no-store'\}\)/);
assert.match(source,/contentType\.includes\('text\/html'\)/);
assert.ok(!source.includes("req.mode==='navigate'?'./index.html':req"),'padrão antigo de cache poisoning não pode voltar');

console.log('Service worker cache integrity passou.');
