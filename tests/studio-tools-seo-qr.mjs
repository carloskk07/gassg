import './studio-publica-v1.mjs';
import './studio-image-pixels.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {compactToolStyles,specializeRuntime} from '../scripts/studio-delivery.mjs';
import {tripCost,printPixels} from '../scripts/studio-task-calculators.mjs';
import {guides} from '../scripts/studio-editorial-guides-v1.mjs';
import {SEARCH_INTENT_ROUTES,applyStudioSearchIntent} from '../scripts/studio-search-intent-v1.mjs';
import {cardContact} from '../scripts/studio-card-contact.mjs';
import {readTask,calculateTask} from '../scripts/studio-quick-estimates.mjs';
import { PUBLIC_COLLECTION, STUDIO_SUSPENDED_SLUGS } from '../scripts/studio-collection/catalog.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateDocument,renderDocument,safeLink,MAX_BLOCKS} from '../scripts/studio-document-v1.mjs';
import {writeStudioToolPages,STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
import {EXPANDED_SLUGS} from '../scripts/build-studio-expanded-free-pages.mjs';
import {isStudioDocument,withStudioDocumentModels} from '../scripts/studio-document-models.mjs';

import {advancedPrice,parseFixed} from '../scripts/studio-advanced-price.mjs';
import {meteredGas} from '../scripts/studio-gas-meter.mjs';
for(const [input,expected] of [
 [{previous:'120,5',current:'133',tariff:'5,50'},'12,5 m³ · R$ 68,75'],
 [{previous:'95.8',current:'104,2',tariff:'6,25'},'8,4 m³ · R$ 52,50'],
 [{previous:'7',current:'7',tariff:'0'},'0 m³ · R$ 0,00'],
 [{previous:'999999998,999999',current:'999999999'},'0,000001 m³'],
 [{volume:'1',tariff:'0,005'},'1 m³ · R$ 0,01'],
 [{volume:'12.500000',tariff:''},'12,5 m³']
])assert.equal(meteredGas(input).text,expected);
for(const [input,key] of [
 [{previous:'1',current:'0'},'current'],[{previous:'-2',current:'4'},'previous'],
 [{volume:'1e2'},'volume'],[{volume:'4',tariff:'-1'},'tariff'],
 [{volume:'1.000,01'},'volume'],[{volume:'1,0000001'},'volume']
])assert.equal(meteredGas(input).error,key);
console.log('STUDIO_GAS_OK: six meter and cost calculations, six rejected inputs');
for(const phrase of ['54 kWh e 32 kWh','1.000 kWh','1.234,50 kwh','59 kWh por 15 dias','20 kWh/mês em 3 dias','-2 kWh','churrasco 20 pessoas e 5 crianças','10% de 5 e 2','PDF 2 MB','15% de 30<','a'.repeat(151)])assert.equal(readTask(phrase),null,phrase);
for(const [q,expected] of [
 ['54 kWh/mês a R$ 0,95','R$ 51,30'],['30 kWh por dia em 30 dias a 0.95','R$ 855,00'],
 ['0,40kwh a 0,987654','R$ 0,40'],['1 kWh a 0,005','R$ 0,01'],['0 kWh a 0','R$ 0,00'],
 ['churrasco para 20 pessoas com 350 g','7 kg'],['churrasco 1 convidado 0,001g','0,000001 kg'],
 ['Quanto é 15% de 240?','36'],['100,25 por cento de 0,0001','0,00010025'],['50% de R$ 0,01','R$ 0,01'],
 ['20% de desconto em R$ 150','R$ 120,00'],['50% de desconto sobre 0,01','R$ 0,00']
]){
 const p=readTask(q);
 assert.equal(calculateTask(p.kind,p).text.replace(/\s/g,' '),expected,q);
}
for(const [q,error] of [['30 kWh por dia','days'],['54 kWh','tariff'],['30 kWh/dia por 367 dias a 1','days'],['1kWh a 100,1','tariff'],['churrasco 3 pessoas','grams'],['churrasco 0 pessoas','people'],['101% desconto em 100','rate']]){
 const p=readTask(q);
 assert.equal(calculateTask(p.kind,p).error,error,q);
}
const meal={people:'8',grams:'350',people2:'4',grams2:'200'};
assert.equal(calculateTask('barbecue',meal).text,'2,8 kg');
assert.equal(calculateTask('barbecue',{...meal,withSecond:true}).text,'3,6 kg');
assert.equal(calculateTask('barbecue',{...meal,withSecond:true,people2:'1.1'}).error,'people2');
// Integer-cent oracle, independently using small safe integers.
for(const cents of [1,2,17,99,999,23232])for(const bps of [0,1,500,5000,9999,10000]){
 const shown=calculateTask('discount',{rate:(bps/100).toFixed(2),base:(cents/100).toFixed(2)});
 assert.equal(Number(shown.text.replace(/\D/g,'')),cents-Math.round(cents*bps/10000));
}
console.log('STUDIO_QUICK_MATH_OK: decimal inputs, ambiguous phrases, group totals and 36 discount boundaries');

assert.equal(parseFixed('80,05'),8005n);
for(const bad of ['1.000,00','-1','1,234','Infinity',''])assert.equal(parseFixed(bad),null);
assert.equal(advancedPrice({cost:8000n,overhead:0n,fixedFee:0n,fee:0n,margin:2000n,discount:0n}).list,10000n);
let priceCases=0;
for(const cost of [1n,2n,17n,100n,999n])for(const overhead of [0n,7n])for(const fee of [0n,500n,2375n,4999n])for(const margin of [0n,1000n,5000n])for(const discount of [0n,1000n,3333n]){
 const args={cost,overhead,fixedFee:1n,fee,margin,discount},r=advancedPrice(args);
 const qualifies=p=>(p-cost-overhead-1n-(p*fee+9999n)/10000n)*10000n>=p*margin;
 let expected=1n;while(!qualifies(expected))expected++;
 assert.equal(r.sale,expected);
 assert.equal(r.list*(10000n-discount)/10000n,r.sale);
 assert.ok((r.list-1n)*(10000n-discount)/10000n<r.sale);
 assert.equal(r.sale,r.cost+r.overhead+r.fixedFee+r.variableFee+r.profit);
 priceCases++;
}
assert.equal(priceCases,360);
assert.equal(advancedPrice({cost:100n,overhead:0n,fixedFee:0n,fee:5000n,margin:5000n,discount:0n}).error,'invalid');
console.log('STUDIO_ADVANCED_PRICE_EXACT_OK: '+priceCases+' exhaustive oracle cases');
const coverage=spawnSync(process.execPath,[fileURLToPath(new URL('./studio-catalog-coverage.mjs',import.meta.url)),'107'],{stdio:'inherit',timeout:120000});
if(coverage.error)throw coverage.error;
assert.equal(coverage.status,0,'Independent Studio catalog coverage failed');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-'));
try{
 const urls=writeStudioToolPages(root,{origin:'https://tamao.com.br',indexing:true});
 assert.deepEqual(urls,['https://tamao.com.br/ferramentas/','https://tamao.com.br/ferramentas/gerar-qr-code/','https://tamao.com.br/ferramentas/criar-cartao-digital/','https://tamao.com.br/ferramentas/criar-pagina/',...EXPANDED_SLUGS.map(s=>'https://tamao.com.br/'+s+'/'),...PUBLIC_COLLECTION.map(t=>'https://tamao.com.br/ferramentas/'+t.slug+'/')]);
 assert.equal(new Set(STUDIO_TOOL_SLUGS).size,108);
 for(const slug of STUDIO_TOOL_SLUGS){
  const html=fs.readFileSync(path.join(root,slug,'index.html'),'utf8');
  assert.match(html,/<html lang="pt-BR">/);
  assert.match(html,/<meta name="robots" content="index,follow">/);
  assert.ok(html.includes('<link rel="canonical" href="https://tamao.com.br/'+slug+'/">'));
  assert.ok(html.includes('data-studio-brand="tamao-studio-brand-v1"'),slug);
  assert.ok(html.includes('class="ts-trust"'),slug);
  assert.equal((html.match(/<link rel="icon"/g)||[]).length,1,slug+' own icon');
  if(html.includes('img-src data:;'))assert.match(html,/<link rel="icon" href="data:image\/svg\+xml;base64,/);
  const searchTitle=html.match(/<title>([^<]+)<\/title>/)[1],description=html.match(/<meta name="description" content="([^"]+)">/)[1];
  for(const [key,value] of Object.entries({'og:title':searchTitle,'og:description':description,'og:url':'https://tamao.com.br/'+slug+'/','og:locale':'pt_BR','og:site_name':'TAMÃO','og:type':'website','twitter:card':'summary','twitter:title':searchTitle,'twitter:description':description})){
   const attr=key.startsWith('og:')?'property':'name';
   assert.equal(html.split('<meta '+attr+'="'+key+'"').length,2,slug+' '+key);
   assert.ok(html.includes('<meta '+attr+'="'+key+'" content="'+value+'">'),slug+' '+key);
  }
  assert.ok(html.includes('class="ts-footer"'),slug);
  if(slug!=='ferramentas'){
   const links=[...html.matchAll(/data-related-tool="([a-z0-9-]+)"/g)].map(m=>m[1]);
   assert.equal(links.length,3,slug);
   assert.equal(new Set(links).size,3,slug);
   assert.ok(links.every(x=>'ferramentas/'+x!==slug&&STUDIO_TOOL_SLUGS.includes('ferramentas/'+x)),slug);
   assert.ok(html.includes('id="ts-next-title"'),slug);
  }
  const breadcrumb=[...html.matchAll(/<nav class="ts-breadcrumb"[^>]*>([\s\S]*?)<\/nav>/g)];
  assert.equal(breadcrumb.length,1,slug+' breadcrumb');
  assert.match(breadcrumb[0][0],/itemtype="https:\/\/schema\.org\/BreadcrumbList"/);
  const trail=breadcrumb[0][1];
  const positions=[...trail.matchAll(/itemprop="position" content="(\d+)"/g)].map(m=>Number(m[1]));
  assert.deepEqual(positions,slug==='ferramentas'?[1,2]:[1,2,3],slug);
  const links=[...trail.matchAll(/<a itemprop="item" href="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(links,slug==='ferramentas'?['/']:['/','/ferramentas/'],slug);
  const current=[...trail.matchAll(/<span itemprop="name" aria-current="page">([^<]+)<\/span>/g)];
  assert.equal(current.length,1,slug);
  assert.equal(current[0][1],slug==='ferramentas'?'Ferramentas':html.match(/<h1(?:\s[^>]*)?>([^<]+)<\/h1>/)[1].trim(),slug);
  assert.equal((html.match(/id="ts-share-link" hidden/g)||[]).length,1,slug+' share control');
  if(slug!=='ferramentas')assert.equal((html.match(/src="\/ferramentas\/share-link\.js"/g)||[]).length,1,slug+' share runtime');
  assert.match(html,/<input type="text" aria-label="Endereço público para copiar" readonly hidden>/);
  assert.equal((html.match(/<h1(?:\s[^>]*)?>/g)||[]).length,1);
  assert.doesNotMatch(html,/<script[^>]*src="https?:/);
  for(const withdrawn of STUDIO_SUSPENDED_SLUGS)assert.ok(!html.includes('href="/ferramentas/'+withdrawn+'/"'),slug+' must not recommend suspended '+withdrawn);
 }

 // Search-intent guides retain canonical URLs, original tool and privacy gates.
 const intentPages={
 'criar-cartao-digital':['para WhatsApp','Como enviar um cartão de visita clicável pelo WhatsApp?','id="card-canvas"'],
 'criar-pagina':['página HTML grátis','Crie uma página HTML sem começar do código','id="page-preview"'],
 'redimensionar-imagem':['largura e altura','Como alterar o tamanho de uma imagem em pixels','id="tool-workspace"']
 };
 const seoTitles=new Set();
 for(const [slug,[fragment,heading,control]] of Object.entries(intentPages)){
  const html=fs.readFileSync(path.join(root,'ferramentas',slug,'index.html'),'utf8');
  const title=html.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.includes(fragment),slug);
  assert.ok(html.includes(control),slug);
  assert.equal((html.match(/data-studio-search-intent="v1"/g)||[]).length,1,slug);
  assert.ok(html.includes(heading),slug);
  assert.ok(html.includes('href="https://tamao.com.br/ferramentas/'+slug+'/"'),slug);
  assert.ok(!seoTitles.has(title));seoTitles.add(title);
  assert.equal((html.match(/<meta name="description"/g)||[]).length,1);
 }
 const examples=new Set(),questions=new Set();
 assert.deepEqual([...SEARCH_INTENT_ROUTES].sort(),STUDIO_TOOL_SLUGS.filter(x=>x!=='ferramentas').sort());
 for(const [slug,panel] of [['redimensionar-imagem','print'],['planejar-viagem','travel']]){
  const html=fs.readFileSync(path.join(root,'ferramentas',slug,'index.html'),'utf8');
  assert.ok(html.includes('data-studio-calc="'+panel+'"')&&html.includes('href="#ts-'+panel+'"')&&html.includes('id="ts-'+panel+'"'));
  assert.equal((html.match(/src="\/ferramentas\/task-calculators.js"/g)||[]).length,1);
 }
 assert.ok(fs.readFileSync(path.join(root,'ferramentas/criar-pagina/index.html'),'utf8').includes('id="page-starter"'));
 const route={km:'120',roundTrip:true,efficiency:'12',price:'6,25',extras:'15,00',count:'3'};
 const cost=tripCost(route);
 assert.equal(cost.total,14000n);assert.equal(cost.low,4666n);assert.equal(cost.more,2n);
 assert.equal(tripCost({...route,roundTrip:false,extras:''}).total,6250n);
 assert.equal(tripCost({...route,km:'1',efficiency:'1',price:'0,005',roundTrip:false,extras:0}).fuel,1n);
 for(let n=1;n<=999;n++){
  const {total,low,more}=tripCost({...route,count:n,price:'5.999'});
  assert.equal(total,13498n);
  assert.equal(low*BigInt(n)+more,total);
  assert.ok(more>=0n&&more<BigInt(n));
 }
 for(const change of [{km:'0'},{price:'1,2,3'},{price:'0,0001'},{count:'2,1'},{count:1000},{count:'0'},{efficiency:'0'},{extras:'-3'}])assert.throws(()=>tripCost({...route,...change}));
 for(const [width,height,ppi,x,y] of [['10','15',300,1182,1772],['2,54','5.08',100,100,200],['21','29,7',300,2481,3508],['10','15',150,591,886]]){
  const r=printPixels({width,height,ppi});assert.deepEqual([r.width,r.height],[BigInt(x),BigInt(y)]);
 }
 for(const invalid of ['0','1e9','-2','0,123','Infinity',''])assert.throws(()=>printPixels({width:invalid,height:10,ppi:300}));
 console.log('STUDIO_TRIP_PRINT_OK 999 exact splits, 4 print sizes and invalid cases');
 for(const route of SEARCH_INTENT_ROUTES){
  assert.ok(STUDIO_TOOL_SLUGS.includes(route),route);
  const guide=guides[route.split('/')[1]],html=fs.readFileSync(path.join(root,route,'index.html'),'utf8');
  const sections=[...html.matchAll(/<section class="ts-guide"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.equal(sections.length,1,route);
  for(const id of ['ts-focus','ts-start'])assert.equal(html.split('id="'+id+'"').length,2,route+' '+id);
  assert.ok(html.includes('class="ts-return" href="#ts-start"'),route+' retorno do guia');
  assert.ok(sections[0].index<html.indexOf('<section class="ts-next"'));
  const body=sections[0][1];
  const jump='href="#ts-search-intent-title"';
  assert.equal(html.split(jump).length,2,route);
  assert.ok(html.indexOf(jump)<sections[0].index,route);
  assert.equal(html.split('id="ts-search-intent-title"').length,2,route);
  assert.ok(body.includes('<h2 id="ts-search-intent-title" tabindex="-1">'),route);
  assert.equal(guide.links.length,2,route);
  for(const key of ['heading','answer','example','tip'])assert.ok(guide[key]?.trim()&&body.includes(guide[key]),route+' '+key);
  assert.equal((body.match(/<a href=/g)||[]).length,guide.links.length);
  for(const [slug,label] of guide.links){
   assert.ok(body.includes('<a href="/ferramentas/'+slug+'/">'+label+'</a>'));
   assert.ok(STUDIO_TOOL_SLUGS.includes('ferramentas/'+slug)&&route!=='ferramentas/'+slug);
  }
  assert.doesNotMatch(body,/<script|<form|onclick|data-nosnippet|hidden|target="_blank"/i);
  assert.throws(()=>applyStudioSearchIntent(html,route,STUDIO_TOOL_SLUGS),/Unexpected SEO page/);
  examples.add(guide.example);questions.add(guide.heading);
 }
 assert.equal(examples.size,SEARCH_INTENT_ROUTES.length);
 assert.equal(questions.size,SEARCH_INTENT_ROUTES.length);
 assert.ok(guides['gerar-codigo-de-barras'].example.includes('4006381333931'));
 assert.ok(guides['criar-portfolio'].tip.includes('aprovação'));
 assert.ok(guides['calcular-consumo-gas'].tip.includes('metros cúbicos'));
 console.log('STUDIO_SEARCH_INTENT_OK '+examples.size+' practical examples and distinct questions with verified destinations.');
 // Rendered cross-tool discovery: retain the three core suggestions and
 // independently verify every tool has an incoming recommendation.
 const discovered=new Set(), supplemental=new Set();
 for(const route of STUDIO_TOOL_SLUGS.filter(s=>s!=='ferramentas')){
  const html=fs.readFileSync(path.join(root,route,'index.html'),'utf8');
  const primary=[...html.matchAll(/data-related-tool="([a-z0-9-]+)"/g)].map(m=>m[1]);
  primary.forEach(s=>discovered.add(s));
  for(const m of html.matchAll(/href="\/ferramentas\/([a-z0-9-]+)\/" data-studio-discovery-target="([a-z0-9-]+)"/g)){
   assert.equal(m[1],m[2]);assert.ok(!primary.includes(m[1]));assert.notEqual('ferramentas/'+m[1],route);
   assert.ok(STUDIO_TOOL_SLUGS.includes('ferramentas/'+m[1]));supplemental.add(m[1]);discovered.add(m[1]);
  }
 }
 assert.equal(supplemental.size,24);
 assert.deepEqual([...discovered].sort(),STUDIO_TOOL_SLUGS.filter(s=>s!=='ferramentas').map(s=>s.split('/').pop()).sort());
 console.log('STUDIO_DISCOVERY_GRAPH_OK: 107/107 tools receive a contextual incoming recommendation; 24 supplemental paths; all 321 active core links preserved.');
 const advanced=fs.readFileSync(path.join(root,'ferramentas/calcular-preco-venda/index.html'),'utf8');
 assert.ok(advanced.includes('id="ts-advanced-price"')&&advanced.includes('src="/ferramentas/calcular-preco-venda/advanced-price.js"'));
 assert.ok(advanced.includes('id="tool-workspace"'),'Simple workspace remains available');
 assert.equal(fs.readFileSync(path.join(root,'ferramentas/calcular-preco-venda/advanced-price.js'),'utf8'),fs.readFileSync(new URL('../scripts/studio-advanced-price.mjs',import.meta.url),'utf8'));
 const hub=fs.readFileSync(path.join(root,'ferramentas/index.html'),'utf8');
 assert.ok(hub.includes('href="/ferramentas/gerar-qr-code/"'));
 assert.ok(hub.includes('href="/ferramentas/criar-cartao-digital/"'));
 const notFound=fs.readFileSync(path.join(root,'ferramentas','404.html'),'utf8');
 assert.match(notFound,/data-studio-missing="v1"/);
 assert.match(notFound,/name="robots" content="noindex,follow"/);
 assert.doesNotMatch(notFound,/<script|rel="canonical"/);
 assert.ok(!fs.existsSync(path.join(root,'404.html')),'Keep the SPA fallback outside Studio');
 for(const [,link] of notFound.matchAll(/href="\/(ferramentas(?:\/[a-z0-9-]+)?)\/"/g))assert.ok(STUDIO_TOOL_SLUGS.includes(link),link);
 const sharedScripts=new Map();
 for(const slug of ['comprimir-pdf','unir-pdfs','separar-pdf']){
  const html=fs.readFileSync(path.join(root,'ferramentas',slug,'index.html'),'utf8');
  assert.doesNotMatch(html,/vendor\/pdf-lib-/);
  assert.ok(html.includes('src="/ferramentas/colecao/pdf.js"'));
 }
 for(const slug of EXPANDED_SLUGS){
  assert.ok(hub.includes('href="/'+slug+'/"'));
  const html=fs.readFileSync(path.join(root,slug,'index.html'),'utf8');
  assert.doesNotMatch(html,/<script>/i);
  assert.doesNotMatch(html,/Revisão privada|id="premium-title"/);
  assert.match(html,/script-src 'self'/);
  assert.match(html,/connect-src 'none'/);
  for(const [,name] of html.matchAll(/src="\/ferramentas\/recursos\/([0-9a-f]{64})\.js"/g)){
   const bytes=fs.readFileSync(path.join(root,'ferramentas','recursos',name+'.js'));
   assert.equal(createHash('sha256').update(bytes).digest('hex'),name);
   assert.deepEqual(bytes,fs.readFileSync(path.join(root,slug,'runtime-1.js')),slug);
   assert.ok(!html.includes('/'+slug+'/runtime-1.js'));
   sharedScripts.set(name,(sharedScripts.get(name)||0)+1);
  }
  const scripts=[...html.matchAll(/<script src="\/([^"]+)"><\/script>/g)].map(m=>fs.readFileSync(path.join(root,m[1]),'utf8'));
  for(const script of scripts)new vm.Script(script);
  if(html.includes('--surface:')){
   assert.doesNotMatch(html,/\.quick-top\{|\.family-button\{|\.ts-shortcuts\{/);
   assert.match(html,/\.tool-form\{/);
   assert.match(html,/\.studio-layout\{/);
   const js=fs.readFileSync(path.join(root,slug,'runtime-1.js'),'utf8');
   const init=fs.readFileSync(path.join(root,slug,'runtime-2.js'),'utf8');
   const kind=init.match(/const setup = \{"tool":"([a-zA-Z]+)"/)?.[1];
   assert.ok(kind,slug);
   const basic=['percent','words','whatsapp'].includes(kind);
   assert.equal(js.includes('function whatsAppTool('),basic,slug);
   if(js.includes('TAMAO_COLLECTION_UTILITIES =')){
    const math=js.includes('ts-calc-workspace');
    if(math){
     assert.ok(html.includes('@media (scripting:enabled){#tool-workspace:empty{min-height:'),slug+' reserve during loading');
     assert.ok(html.includes('.studio-layout:has(#tool-workspace)'),slug+' initial column layout');
    }
    assert.equal(js.includes('function planningTool('),math,slug);
    assert.equal(js.includes('function password('),!math,slug);
    assert.equal(js.includes('function organizer('),!math,slug);
    assert.ok(gzipSync(js).length<10000,slug+' utility transfer budget');
   }
   const window={};
   vm.runInNewContext(js,{window,TextEncoder,TextDecoder},{timeout:1000});
   assert.equal(typeof window.TAMAO_TOOL_WORKSPACE.mount,'function',slug);
   if(!basic){
    const lookup=[window.TAMAO_COLLECTION_IMAGES,window.TAMAO_COLLECTION_DOCUMENTS,window.TAMAO_COLLECTION_UTILITIES];
    assert.equal(lookup.filter(x=>typeof x?.[kind]==='function').length,1,slug);
   }
  }
  assert.equal(scripts.filter(s=>s.includes("style.id = 'ts-document-model'")).length,isStudioDocument(slug.split('/').pop())?1:0,slug);
  assert.equal(html.includes('.ts-document-style{display:grid'),isStudioDocument(slug.split('/').pop()),slug);
 }
 assert.ok(sharedScripts.size>=5&&[...sharedScripts.values()].reduce((n,c)=>n+c,0)>=25,'Studio shared bundles');
 assert.ok(hub.includes('id="ts-quick"'));
 const bundle=slug=>fs.readFileSync(path.join(root,'ferramentas',slug,'index.html'),'utf8').match(/src="(\/ferramentas\/recursos\/[0-9a-f]{64}\.js)"/)?.[1];
 const power=bundle('calcular-consumo-energia-eletrica');
 assert.ok(power&&power===bundle('calcular-churrasco'),'Same calculator runtime for energy and group estimates');
 assert.equal((hub.match(/class="ts-card"/g)||[]).length,107);
 assert.equal((hub.match(/class="ts-journey"/g)||[]).length,12);
 assert.equal((hub.match(/data-journey-step="/g)||[]).length,36);
 assert.equal((hub.match(/data-mission="/g)||[]).length,8);
 const deferred=[...hub.matchAll(/<script src="\/ferramentas\/(catalog-([a-f0-9]{64})\.js)" defer><\/script>/g)];
 assert.equal(deferred.length,1);
 assert.equal((hub.match(/<script\b[^>]*\bsrc=/g)||[]).length,1,'One external script on the catalog');
 const payload=fs.readFileSync(path.join(root,'ferramentas',deferred[0][1]),'utf8');
 assert.equal(createHash('sha256').update(payload).digest('hex'),deferred[0][2]);
 new vm.Script(payload);
 let last=-1;
 for(const part of ['catalog','personal','journey-progress','catalog-share','mission-search']){
  const source=fs.readFileSync(path.join(root,'ferramentas',part+'.js'),'utf8').trim();
  assert.ok(payload.indexOf(source)>last&&payload.indexOf(source)===payload.lastIndexOf(source),part);
  last=payload.indexOf(source);
 }
 const editorNav=fs.readFileSync(path.join(root,'ferramentas/share-link.js'),'utf8');
 const navigation=fs.readFileSync(new URL('../scripts/studio-focus-controls.js',import.meta.url),'utf8');
 const share=fs.readFileSync(new URL('../scripts/studio-share-link.js',import.meta.url),'utf8');
 assert.equal(editorNav,navigation+'\n'+share,'single existing request for both editor behaviours');
 new vm.Script(editorNav);
 assert.ok(payload.includes(share.trim())&&!payload.includes(navigation.trim()),'catalog omits editor navigation');
 assert.doesNotMatch(navigation,/localStorage|sessionStorage|\.value\b|fetch\s*\(|sendBeacon/);
 assert.ok(gzipSync(payload).length<14000,'Catalog script transfer budget');
 new vm.Script(fs.readFileSync(path.join(root,'ferramentas/mission-search.js'),'utf8'));
 const missionMarkup=hub.match(/<div class="ts-mission-grid">[\s\S]*?<\/div><\/section>/)[0];
 const missionLinks=[...missionMarkup.matchAll(/href="\/(ferramentas\/[a-z0-9-]+)\/"/g)];
 assert.equal(missionLinks.length,31);
 assert.ok(missionLinks.every(m=>STUDIO_TOOL_SLUGS.includes(m[1])));
 assert.throws(()=>specializeRuntime('','const setup = {"tool":"fuel"}'),/registry/);
 const fixture='<style>.grid{color:red}.status,.button{display:block}@media print{.product{color:black}.button{color:blue}}</style><span class="grid"></span>';
 assert.equal(compactToolStyles(fixture),fixture.replace('.product{color:black}',''));
 new vm.Script(fs.readFileSync(path.join(root,'ferramentas/journey-progress.js'),'utf8'));
 assert.equal((hub.match(/href="#ts-journeys-title"/g)||[]).length,1);
 assert.equal((hub.match(/id="ts-journeys-title"/g)||[]).length,1);
 assert.ok(hub.indexOf('href="#ts-journeys-title"')<hub.indexOf('class="ts-card"'));
 const journeySteps=[...hub.matchAll(/href="\/(ferramentas\/[a-z0-9-]+)\/" data-journey-step="([123])"/g)];
 assert.equal(journeySteps.length,36);
 assert.ok(journeySteps.every(m=>STUDIO_TOOL_SLUGS.includes(m[1])));
 for(let i=0;i<journeySteps.length;i+=3){
  const triplet=journeySteps.slice(i,i+3);
  assert.deepEqual(triplet.map(m=>m[2]),['1','2','3']);
  assert.equal(new Set(triplet.map(m=>m[1])).size,3);
 }
 assert.ok(hub.includes('id="ts-tool-search"'));
 assert.ok(hub.includes('id="ts-empty-search" class="ts-empty-search" hidden'));
 assert.ok(hub.includes('id="ts-clear-search"'));
 assert.equal(new Set([...hub.matchAll(/data-tool-icon="([a-z0-9-]+)"/g)].map(m=>m[1])).size,107);
 assert.ok(hub.indexOf('id="ts-tool-search"')<hub.indexOf('id="expanded-tools-title"'));
 const catalogRuntime=fs.readFileSync(path.join(root,'ferramentas/catalog.js'),'utf8');
 new vm.Script(catalogRuntime);
 const aliasMatch=catalogRuntime.match(/const aliases=(\{[^\n]+\});/);
 assert.ok(aliasMatch,'Missing local search vocabulary');
 const aliases=JSON.parse(aliasMatch[1]);
 const expectedAliases=STUDIO_TOOL_SLUGS.filter(s=>s!=='ferramentas').map(s=>s.split('/').pop()).sort();
 assert.deepEqual(Object.keys(aliases).filter(slug=>!STUDIO_SUSPENDED_SLUGS.includes(slug)).sort(),expectedAliases,'All active tools must have search vocabulary');
 assert.ok(Object.values(aliases).every(v=>typeof v==='string'&&v.trim().length>0),'Empty search vocabulary');
 assert.equal(STUDIO_SUSPENDED_SLUGS.length,11);
 for(const slug of STUDIO_SUSPENDED_SLUGS){
  const route='ferramentas/'+slug;
  assert.ok(!STUDIO_TOOL_SLUGS.includes(route)&&!urls.includes('https://tamao.com.br/'+route+'/'));
  const held=fs.readFileSync(path.join(root,route,'index.html'),'utf8');
  assert.match(held,/data-studio-suspended="true"/);assert.match(held,/<meta name="robots" content="noindex,nofollow/);
  assert.doesNotMatch(held,/<script\b|<form\b|<canvas\b|id="sc-controls"/i);
  const alternative=held.match(/data-studio-alternative>[\s\S]*?href="\/(ferramentas\/[a-z0-9-]+)\/"/)?.[1];
  assert.ok(STUDIO_TOOL_SLUGS.includes(alternative),route+' must point to an active substitute');
  assert.doesNotMatch(held,/rel="canonical"|property="og:url"|http-equiv="refresh"/i);
 }
 assert.ok(!fs.existsSync(path.join(root,'ferramentas/colecao/design.js'))&&!fs.existsSync(path.join(root,'ferramentas/colecao/illustration.js')));
 {
  const good=[['whatsapp','(55) 90000-0000','https://wa.me/5555900000000'],['whatsapp','+55 55 90000-0000','https://wa.me/5555900000000'],['email','nome+projeto@example.org','mailto:nome+projeto@example.org'],['site','https://example.org/ação?tema=(luz)&item=7','https://example.org/a%C3%A7%C3%A3o?tema=(luz)&item=7'],['site','https://example.org','https://example.org/']];
  for(const [k,v,url] of good)assert.equal(cardContact(k,v).url,url);
  for(const [k,v] of [['whatsapp','99999-9999'],['whatsapp','+1 1234567890'],['whatsapp','0055900000000'],['whatsapp','55abcd 900000000'],['site','https://user@example.org'],['site','https://example.org:88'],['site','http://example.org'],['site','javascript:alert(1)'],['site','https://localhost'],['site','https://abc.com/%0a'],['email','a@example.org?subject=...'],['email','a@example.org\ncc:abc@example.org'],['email','a@@example.org']])assert.equal(cardContact(k,v),null);
 }
 const card=fs.readFileSync(path.join(root,'ferramentas/criar-cartao-digital/index.html'),'utf8');
 assert.ok(card.includes('id="card-canvas"')&&card.includes('src="/ferramentas/card.js"'));
 const cardRuntime=fs.readFileSync(path.join(root,'ferramentas/card.js'),'utf8');
 new vm.Script(cardRuntime);
 assert.doesNotMatch(cardRuntime,/fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML/);
 assert.ok(hub.includes('href="/ferramentas/criar-pagina/"'));
 const composer=fs.readFileSync(path.join(root,'ferramentas/criar-pagina/index.html'),'utf8');
 assert.ok(composer.includes('id="page-preview"')&&composer.includes('src="/ferramentas/composer.js"'));
 assert.ok(composer.includes('não hospeda páginas públicas'));
 const doc={version:1,theme:'forest',title:'<script>alert(1)</script>',subtitle:'Texto & aspas "duplas"',blocks:[{type:'text',heading:'Sobre',body:'<img src=x onerror=alert(1)>'},{type:'link',label:'Meu site',url:'https://tamao.com.br/?a=1&b=2'}]};
 const valid=validateDocument(doc);
 assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(valid))),valid);
 const html=renderDocument(valid);
 assert.ok(html.includes('&lt;script&gt;')&&html.includes('&lt;img')&&html.includes('a=1&amp;b=2'));
 assert.doesNotMatch(html,/<script|<img|<iframe/);
 assert.match(html,/noindex,nofollow/);
 assert.match(html,/default-src 'none'/);
 for(const bad of ['javascript:alert(1)','data:text/html,abc','http://tamao.com.br','https://user:pass@tamao.com.br','https://127.0.0.1','https://[::1]','https://x.local','https://tamao.com.br\\@other.com'])assert.throws(()=>safeLink(bad),bad);
 for(const bad of [{...doc,owner_id:'fake'},{...doc,theme:'__proto__'},{...doc,version:2},{...doc,blocks:Array(MAX_BLOCKS+1).fill(doc.blocks[0])},{...doc,blocks:[{type:'html',body:'bad'}]},{...doc,title:''},{...doc,blocks:[{type:'link',label:'x',url:'javascript:alert(1)'}]}])assert.throws(()=>validateDocument(bad));
 const runtimeComposer=fs.readFileSync(path.join(root,'ferramentas/composer.js'),'utf8');
 assert.doesNotMatch(runtimeComposer,/fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML/);
 assert.equal(fs.readFileSync(path.join(root,'ferramentas/document-v1.js'),'utf8'),fs.readFileSync(new URL('../scripts/studio-document-v1.mjs',import.meta.url),'utf8'));
 const page=fs.readFileSync(path.join(root,'ferramentas/gerar-qr-code/index.html'),'utf8');
 assert.ok(page.includes('href="/ferramentas/"'));
 assert.match(page,/<script src="\/js\/qr-generator.js" defer>/);
 const preview=path.join(root,'preview');
 writeStudioToolPages(preview,{origin:'https://preview.example.com'});
 assert.match(fs.readFileSync(path.join(preview,'ferramentas/index.html'),'utf8'),/noindex,nofollow/);
 for(const slug of STUDIO_TOOL_SLUGS){
  const html=fs.readFileSync(path.join(preview,slug,'index.html'),'utf8');
  assert.equal((html.match(/class="ts-breadcrumb"/g)||[]).length,1,slug+' preview breadcrumb');
  assert.match(html,/<meta name="robots" content="noindex,nofollow/);
  assert.doesNotMatch(html.match(/<nav class="ts-breadcrumb"[\s\S]*?<\/nav>/)[0],/href="https?:/);
 }

 assert.throws(()=>writeStudioToolPages(root,{origin:'http://example.com'}));
 assert.throws(()=>writeStudioToolPages(root,{origin:'https://example.com/path'}));
 const nodes=new Map(),rects=[];
 function node(id){if(!nodes.has(id))nodes.set(id,{value:'',dataset:{},events:{},hidden:false,disabled:false,focus(){},addEventListener(k,f){this.events[k]=f;}});return nodes.get(id);}
 const canvas=node('qr-canvas');
 canvas.getContext=()=>({fillStyle:'',fillRect(...a){rects.push([this.fillStyle,...a]);}});
 const exports=[],revocations=[],timers=new Map();let timerId=0,failClick=false,failUrl=false,removed=0;
 function runTimers(delay){for(const [id,timer] of [...timers])if(timer.delay===delay){timers.delete(id);timer.fn();}}
 const sandbox={document:{getElementById:node,body:{append(){}},createElement(tag){
  assert.equal(tag,'a');return {click(){if(failClick)throw Error('click failure');exports.push([this.href,this.download]);},remove(){removed++;}};
 }},TextEncoder,URL:{createObjectURL(){if(failUrl)throw Error('URL failure');return 'blob:qr-test';},revokeObjectURL(url){revocations.push(url);}},setTimeout(fn,delay){const id=++timerId;timers.set(id,{fn,delay});return id;},clearTimeout(id){timers.delete(id);}};
 vm.createContext(sandbox);
 vm.runInContext(fs.readFileSync(new URL('../js/qr-generator.js',import.meta.url),'utf8'),sandbox);
 const runtime=fs.readFileSync(path.join(root,'ferramentas/qr.js'),'utf8');
 assert.doesNotMatch(runtime,/fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/);
 vm.runInContext(runtime,sandbox);
 const input=node('qr-input'),gen=node('qr-generate'),download=node('qr-download'),status=node('qr-status');
 assert.equal(download.disabled,true);
 gen.events.click();assert.equal(status.dataset.error,'true');
 input.value='https://tamao.com.br/ — ação ☀️';gen.events.click();
 assert.equal(canvas.hidden,false);assert.equal(download.disabled,false);
 assert.equal(rects[0][0],'#fff');assert.equal(rects[0][3],canvas.width);
 assert.ok(rects.length>100);
 for(const [color,x,y,w,h] of rects.slice(1)){
  assert.equal(color,'#000');assert.ok(x>=w*4&&y>=h*4);
  assert.ok(x+w<=canvas.width-4*w&&y+h<=canvas.height-4*h);
 }
 // Export must recover without losing the valid preview or letting a stale callback publish.
 const callbacks=[];canvas.toBlob=(callback,type)=>{assert.equal(type,'image/png');callbacks.push(callback);};
 download.events.click();download.events.click();
 assert.equal(callbacks.length,1);assert.equal(download.disabled,true);
 callbacks.shift()(null);
 assert.equal(download.disabled,false);assert.equal(status.dataset.error,'true');assert.equal(canvas.hidden,false);
 canvas.toBlob=()=>{throw Error('encoding failed');};
 download.events.click();assert.equal(download.disabled,false);assert.equal(status.dataset.error,'true');
 canvas.toBlob=callback=>callbacks.push(callback);
 download.events.click();const stale=callbacks.shift();
 input.value='novo QR';input.events.input();gen.events.click();
 download.events.click();const fresh=callbacks.shift();
 stale({});assert.equal(exports.length,0);assert.equal(download.disabled,true);
 fresh({});assert.deepEqual(exports,[['blob:qr-test','qrcode-tamao.png']]);assert.equal(download.disabled,false);
 fresh({});assert.equal(exports.length,1);assert.equal(status.dataset.error,'false');
 failUrl=true;download.events.click();callbacks.shift()({});failUrl=false;
 assert.equal(status.dataset.error,'true');assert.equal(download.disabled,false);
 failClick=true;download.events.click();callbacks.shift()({});failClick=false;
 assert.equal(status.dataset.error,'true');assert.equal(download.disabled,false);assert.equal(removed,2);
 download.events.click();callbacks.shift()({});
 assert.equal(exports.length,2);assert.equal(status.dataset.error,'false');assert.equal(removed,3);
 runTimers(30000);
 assert.deepEqual(revocations,['blob:qr-test','blob:qr-test','blob:qr-test']);
 download.events.click();const cleared=callbacks.shift();node('qr-clear').events.click();cleared({});
 assert.equal(exports.length,2);assert.equal(download.disabled,true);assert.equal(canvas.hidden,true);
 input.value='á'.repeat(600);input.events.input();assert.equal(download.disabled,true);
 gen.events.click();assert.equal(status.dataset.error,'true');assert.equal(canvas.hidden,true);
 node('qr-clear').events.click();assert.equal(input.value,'');assert.equal(download.disabled,true);
 // A missing encoder callback must not leave either tool permanently disabled.
 input.value='QR com timeout';gen.events.click();download.events.click();
 const lateQR=callbacks.shift();runTimers(15000);
 assert.equal(download.disabled,false);assert.equal(status.dataset.error,'true');
 download.events.click();const retryQR=callbacks.shift();lateQR({});
 assert.equal(exports.length,2);assert.equal(download.disabled,true);
 retryQR({});assert.equal(exports.length,3);assert.equal(download.disabled,false);
 assert.ok([...timers.values()].every(t=>t.delay===30000));runTimers(30000);
 const cardCanvas=node('card-canvas'),cardName=node('card-name'),cardDownload=node('card-download'),cardStatus=node('card-status');
 cardCanvas.getContext=()=>({fill(){},fillRect(){},strokeRect(){},beginPath(){},arc(){},stroke(){},fillText(){},measureText(v){return {width:v.length*20};}});
 vm.runInContext(cardRuntime,sandbox);
 assert.equal(cardDownload.disabled,true);
 cardName.value='Pessoa de teste';cardName.events.input();assert.equal(cardDownload.disabled,false);
 const cardCallbacks=[];cardCanvas.toBlob=(cb,type)=>{assert.equal(type,'image/png');cardCallbacks.push(cb);};
 cardDownload.events.click();cardDownload.events.click();assert.equal(cardCallbacks.length,1);
 const lateCard=cardCallbacks.shift();runTimers(15000);
 assert.equal(cardDownload.disabled,false);assert.equal(cardStatus.dataset.error,'true');
 cardDownload.events.click();const newCard=cardCallbacks.shift();lateCard({});
 assert.equal(exports.length,3);assert.equal(cardDownload.disabled,true);
 newCard(null);assert.equal(cardDownload.disabled,false);assert.equal(cardStatus.dataset.error,'true');
 cardCanvas.toBlob=()=>{throw Error('encoding failed');};
 cardDownload.events.click();assert.equal(cardDownload.disabled,false);
 cardCanvas.toBlob=cb=>cardCallbacks.push(cb);
 cardDownload.events.click();const editedCard=cardCallbacks.shift();
 cardName.value='Outro nome';cardName.events.input();editedCard({});
 assert.equal(exports.length,3);assert.equal(cardDownload.disabled,false);
 failUrl=true;cardDownload.events.click();cardCallbacks.shift()({});failUrl=false;
 assert.equal(cardStatus.dataset.error,'true');assert.equal(cardDownload.disabled,false);
 failClick=true;cardDownload.events.click();cardCallbacks.shift()({});failClick=false;
 assert.equal(cardStatus.dataset.error,'true');assert.equal(cardDownload.disabled,false);
 cardDownload.events.click();const savedCard=cardCallbacks.shift();savedCard({});savedCard({});
 assert.deepEqual(exports.at(-1),['blob:qr-test','cartao-tamao.png']);assert.equal(exports.length,4);
 assert.equal(cardStatus.dataset.error,'false');assert.equal(cardDownload.disabled,false);
 cardDownload.events.click();const clearedCard=cardCallbacks.shift();node('card-clear').events.click();clearedCard({});
 assert.equal(cardDownload.disabled,true);assert.equal(exports.length,4);
 assert.ok([...timers.values()].every(t=>t.delay===30000));runTimers(30000);assert.equal(timers.size,0);
 console.log('STUDIO_PNG_EXPORT_RECOVERY_OK (QR/card: timeout, retry, stale callback, failure, duplicate clicks)');
 const live=fs.readFileSync(new URL('../scripts/build-live-portals.mjs',import.meta.url),'utf8');
 assert.match(live,/if\(role==='customer'\)writeStudioToolPages/);
 assert.ok(live.includes('.concat(STUDIO_TOOL_SLUGS)'));
 const pub=fs.readFileSync(new URL('../scripts/build-public-site.mjs',import.meta.url),'utf8');
 assert.ok(pub.includes('writeStudioToolPages(out,{origin:publicOrigin,indexing:cloudflare&&indexing})'));
 assert.ok(pub.includes('.concat(STUDIO_TOOL_SLUGS)'));
 console.log('STUDIO_TOOL_STATIC_CONTRACT_OK (metadata, preview noindex, local UTF-8 QR, state, quiet zone, build hooks)');
}finally{fs.rmSync(root,{recursive:true,force:true});}
