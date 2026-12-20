// Independent release gate for Studio catalog coverage. Does not change deployment.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {writeStudioToolPages,STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';

const HUB='ferramentas';
const publicOrigin='https://tamao.com.br';
const previewOrigin='https://preview.example.com';
const expected=Number(process.argv[2]??107);
assert.ok(Number.isSafeInteger(expected)&&expected>0,'Expected tool count must be a positive integer');
const unique=(items,label)=>assert.equal(new Set(items).size,items.length,label);
const capture=(html,re,label)=>{
 const matches=[...html.matchAll(re)];
 assert.equal(matches.length,1,label);
 return matches[0][1];
};
function catalogCards(html){
 return [...html.matchAll(/<a\b[^>]*class="ts-card"[^>]*href="\/([^"]+)\/"[^>]*>/g)].map(m=>m[1]);
}
function checkCatalog(html,routes){
 const cards=catalogCards(html);
 unique(cards,'Duplicate catalog cards');
 assert.deepEqual([...cards].sort(),[...routes].sort(),'Catalog cards must match the actual tool routes');
 const sections=[...html.matchAll(/<section\b[^>]*class="ts-group"[^>]*id="([^"]+)"/g)].map(m=>m[1]);
 unique(sections,'Duplicate category IDs');
 assert.ok(sections.length>0,'Missing tool categories');
 const nav=capture(html,/<nav class="ts-categories"[^>]*>([\s\S]*?)<\/nav>/g,'Catalog category navigation');
 const targets=[...nav.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
 unique(targets,'Duplicate category links');
 assert.deepEqual([...targets].sort(),[...sections].sort(),'Category links must resolve to real sections');
}
const serviceRoutes=new Map([
 ...['criar-link-na-bio','criar-vitrine','criar-catalogo','criar-cardapio','criar-portfolio','criar-pagina-evento','criar-pagina-comercial','criar-pagina-recomendacoes'].map(s=>['ferramentas/'+s,'/#studio']),
 ...['gerenciar-clientes','emitir-ordem-servico'].map(s=>['ferramentas/'+s,'/agenda/'])
]);
const routes=STUDIO_TOOL_SLUGS.filter(s=>s!==HUB);
unique(STUDIO_TOOL_SLUGS,'Duplicate registered routes');
assert.equal(routes.length,expected,'Unexpected number of registered tools');
assert.ok(routes.every(s=>/^ferramentas\/[a-z0-9-]+$/.test(s)),'Invalid tool route');
assert.equal(STUDIO_TOOL_SLUGS.filter(s=>s===HUB).length,1,'Missing or duplicated catalog');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-coverage-'));
try{
 for(const [mode,origin,indexing] of [['public',publicOrigin,true],['preview',previewOrigin,false]]){
  const dest=path.join(root,mode);
  const urls=writeStudioToolPages(dest,{origin,indexing});
  unique(urls,mode+': duplicate generated URLs');
  assert.deepEqual([...urls].sort(),STUDIO_TOOL_SLUGS.map(s=>origin+'/'+s+'/').sort(),mode+': route/URL mismatch');
  const titles=[],descriptions=[];
  for(const route of STUDIO_TOOL_SLUGS){
   const html=fs.readFileSync(path.join(dest,route,'index.html'),'utf8');
   const title=capture(html,/<title>([^<]+)<\/title>/g,route+': title').trim();
   const desc=capture(html,/<meta name="description" content="([^"]+)">/g,route+': description').trim();
   assert.ok(title&&desc,route+': empty metadata');
   titles.push(title.toLowerCase());descriptions.push(desc.toLowerCase());
   assert.equal(capture(html,/<link rel="canonical" href="([^"]+)">/g,route+': canonical'),origin+'/'+route+'/');
   const robots=capture(html,/<meta name="robots" content="([^"]+)">/g,route+': robots').split(',').map(s=>s.trim());
   if(indexing){
    assert.ok(robots.includes('index')&&robots.includes('follow')&&!robots.includes('noindex')&&!robots.includes('nofollow'),route+': public robots');
    assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>/g,''),/Revisão privada|id="premium-title"/,route+': private content');
   }else{
    assert.ok(robots.includes('noindex')&&!robots.includes('index'),route+': preview robots');
   }
   const service=serviceRoutes.get(route);
   const bridges=[...html.matchAll(/data-studio-service="([^"]+)" href="([^"]+)"/g)];
   assert.equal(bridges.length,service?1:0,route+': service bridge count');
   if(service){
    assert.equal(bridges[0][1],route.replace(/^ferramentas\//,''),route+': matching tool');
    assert.equal(bridges[0][2],service,route+': existing official route');
    if(service==='/#studio')assert.match(html,/A página pública depende de aprovação/);
    else assert.match(html,/nenhuma informação é enviada automaticamente/);
   }
   if(route===HUB){
    checkCatalog(html,routes);
    assert.equal((html.match(/id="ts-personal"[^>]*\bhidden>/g)||[]).length,1,mode+': voluntary panel');
    const entry=capture(html,/src="\/ferramentas\/(catalog-[a-f0-9]{64}\.js)"/g,mode+': catalog bundle');
    const bundle=fs.readFileSync(path.join(dest,'ferramentas',entry),'utf8');
    const runtime=fs.readFileSync(path.join(dest,'ferramentas','personal.js'),'utf8');
    assert.ok(bundle.includes(runtime.trim()),mode+': local personalization in the catalog');
    new vm.Script(bundle);
    assert.doesNotMatch(bundle,/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/,mode+': no network telemetry');
   }else{
    assert.doesNotMatch(html,/id="ts-personal"|src="\/ferramentas\/(?:personal|catalog-[a-f0-9]{64})\.js"/,route+': personalization confined to catalog');
   }
  }
  unique(titles,mode+': duplicate titles');
  unique(descriptions,mode+': duplicate descriptions');
  console.log(mode+': '+routes.length+' tools + catalog passed static coverage checks');
 }
}finally{fs.rmSync(root,{recursive:true,force:true});}
