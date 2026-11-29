import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {writeStudioToolPages,STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-'));
try{
 const urls=writeStudioToolPages(root,{origin:'https://tamao.com.br',indexing:true});
 assert.deepEqual(urls,['https://tamao.com.br/ferramentas/','https://tamao.com.br/ferramentas/gerar-qr-code/','https://tamao.com.br/ferramentas/criar-cartao-digital/']);
 assert.equal(new Set(STUDIO_TOOL_SLUGS).size,3);
 for(const slug of STUDIO_TOOL_SLUGS){
  const html=fs.readFileSync(path.join(root,slug,'index.html'),'utf8');
  assert.match(html,/<html lang="pt-BR">/);
  assert.match(html,/<meta name="robots" content="index,follow">/);
  assert.ok(html.includes('<link rel="canonical" href="https://tamao.com.br/'+slug+'/">'));
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.doesNotMatch(html,/<script[^>]*src="https?:/);
 }
 const hub=fs.readFileSync(path.join(root,'ferramentas/index.html'),'utf8');
 assert.ok(hub.includes('href="/ferramentas/gerar-qr-code/"'));
 assert.ok(hub.includes('href="/ferramentas/criar-cartao-digital/"'));
 const card=fs.readFileSync(path.join(root,'ferramentas/criar-cartao-digital/index.html'),'utf8');
 assert.ok(card.includes('id="card-canvas"')&&card.includes('src="/ferramentas/card.js"'));
 const cardRuntime=fs.readFileSync(path.join(root,'ferramentas/card.js'),'utf8');
 new vm.Script(cardRuntime);
 assert.doesNotMatch(cardRuntime,/fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML/);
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
