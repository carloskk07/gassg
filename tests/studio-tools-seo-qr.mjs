import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {validateDocument,renderDocument,safeLink,MAX_BLOCKS} from '../scripts/studio-document-v1.mjs';
import {writeStudioToolPages,STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
import {EXPANDED_SLUGS} from '../scripts/build-studio-expanded-free-pages.mjs';
import {isStudioDocument,withStudioDocumentModels} from '../scripts/studio-document-models.mjs';

import {advancedPrice,parseFixed} from '../scripts/studio-advanced-price.mjs';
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
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-'));
try{
 const urls=writeStudioToolPages(root,{origin:'https://tamao.com.br',indexing:true});
 assert.deepEqual(urls,['https://tamao.com.br/ferramentas/','https://tamao.com.br/ferramentas/gerar-qr-code/','https://tamao.com.br/ferramentas/criar-cartao-digital/','https://tamao.com.br/ferramentas/criar-pagina/',...EXPANDED_SLUGS.map(s=>'https://tamao.com.br/'+s+'/')]);
 assert.equal(new Set(STUDIO_TOOL_SLUGS).size,34);
 for(const slug of STUDIO_TOOL_SLUGS){
  const html=fs.readFileSync(path.join(root,slug,'index.html'),'utf8');
  assert.match(html,/<html lang="pt-BR">/);
  assert.match(html,/<meta name="robots" content="index,follow">/);
  assert.ok(html.includes('<link rel="canonical" href="https://tamao.com.br/'+slug+'/">'));
  assert.ok(html.includes('data-studio-brand="tamao-studio-brand-v1"'),slug);
  assert.ok(html.includes('class="ts-trust"'),slug);
  assert.ok(html.includes('class="ts-footer"'),slug);
  if(slug!=='ferramentas'){
   const links=[...html.matchAll(/data-related-tool="([a-z0-9-]+)"/g)].map(m=>m[1]);
   assert.equal(links.length,3,slug);
   assert.equal(new Set(links).size,3,slug);
   assert.ok(links.every(x=>'ferramentas/'+x!==slug&&STUDIO_TOOL_SLUGS.includes('ferramentas/'+x)),slug);
   assert.ok(html.includes('id="ts-next-title"'),slug);
  }
  assert.equal((html.match(/<h1(?:\s[^>]*)?>/g)||[]).length,1);
  assert.doesNotMatch(html,/<script[^>]*src="https?:/);
 }
 const advanced=fs.readFileSync(path.join(root,'ferramentas/calcular-preco-venda/index.html'),'utf8');
 assert.ok(advanced.includes('id="ts-advanced-price"')&&advanced.includes('src="/ferramentas/calcular-preco-venda/advanced-price.js"'));
 const hub=fs.readFileSync(path.join(root,'ferramentas/index.html'),'utf8');
 assert.ok(hub.includes('href="/ferramentas/gerar-qr-code/"'));
 assert.ok(hub.includes('href="/ferramentas/criar-cartao-digital/"'));
 for(const slug of EXPANDED_SLUGS){
  assert.ok(hub.includes('href="/'+slug+'/"'));
  const html=fs.readFileSync(path.join(root,slug,'index.html'),'utf8');
  assert.doesNotMatch(html,/<script>/i);
  assert.doesNotMatch(html,/Revisão privada|id="premium-title"/);
  assert.match(html,/script-src 'self'/);
  assert.match(html,/connect-src 'none'/);
  const scripts=[...html.matchAll(/<script src="\/([^"]+)"><\/script>/g)].map(m=>fs.readFileSync(path.join(root,m[1]),'utf8'));
  for(const script of scripts)new vm.Script(script);
  assert.equal(scripts.filter(s=>s.includes("style.id = 'ts-document-model'")).length,isStudioDocument(slug.split('/').pop())?1:0,slug);
  assert.equal(html.includes('.ts-document-style{display:grid'),isStudioDocument(slug.split('/').pop()),slug);
 }
 assert.equal((hub.match(/class="ts-card"/g)||[]).length,33);
 assert.equal((hub.match(/class="ts-journey"/g)||[]).length,5);
 assert.equal((hub.match(/data-journey-step="/g)||[]).length,15);
 assert.ok(hub.includes('id="ts-tool-search"'));
 assert.ok(hub.includes('id="ts-empty-search" class="ts-empty-search" hidden'));
 assert.ok(hub.includes('id="ts-clear-search"'));
 assert.equal(new Set([...hub.matchAll(/data-tool-icon="([a-z0-9-]+)"/g)].map(m=>m[1])).size,33);
 assert.ok(hub.indexOf('id="ts-tool-search"')<hub.indexOf('id="expanded-tools-title"'));
 new vm.Script(fs.readFileSync(path.join(root,'ferramentas/catalog.js'),'utf8'));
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
 assert.throws(()=>writeStudioToolPages(root,{origin:'http://example.com'}));
 assert.throws(()=>writeStudioToolPages(root,{origin:'https://example.com/path'}));
 const nodes=new Map(),rects=[];
 function node(id){if(!nodes.has(id))nodes.set(id,{value:'',dataset:{},events:{},hidden:false,disabled:false,focus(){},addEventListener(k,f){this.events[k]=f;}});return nodes.get(id);}
 const canvas=node('qr-canvas');
 canvas.getContext=()=>({fillStyle:'',fillRect(...a){rects.push([this.fillStyle,...a]);}});
 const sandbox={document:{getElementById:node},TextEncoder};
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
 input.value='á'.repeat(600);input.events.input();assert.equal(download.disabled,true);
 gen.events.click();assert.equal(status.dataset.error,'true');assert.equal(canvas.hidden,true);
 node('qr-clear').events.click();assert.equal(input.value,'');assert.equal(download.disabled,true);
 const live=fs.readFileSync(new URL('../scripts/build-live-portals.mjs',import.meta.url),'utf8');
 assert.match(live,/if\(role==='customer'\)writeStudioToolPages/);
 assert.ok(live.includes('.concat(STUDIO_TOOL_SLUGS)'));
 const pub=fs.readFileSync(new URL('../scripts/build-public-site.mjs',import.meta.url),'utf8');
 assert.ok(pub.includes('writeStudioToolPages(out,{origin:publicOrigin,indexing:cloudflare&&indexing})'));
 assert.ok(pub.includes('.concat(STUDIO_TOOL_SLUGS)'));
 console.log('STUDIO_TOOL_STATIC_CONTRACT_OK (metadata, preview noindex, local UTF-8 QR, state, quiet zone, build hooks)');
}finally{fs.rmSync(root,{recursive:true,force:true});}
