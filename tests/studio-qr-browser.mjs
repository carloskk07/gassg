import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import vm from 'node:vm';
import path from 'node:path';
import {createRequire} from 'node:module';
import {EXPANDED_SLUGS} from '../scripts/build-studio-expanded-free-pages.mjs';
import {testCollection,checkStudioFocus,checkImageInspector} from './studio-collection-browser.mjs';
import {testCollectionFiles} from './studio-collection-files.mjs';

const origin=process.env.TAMAO_VISUAL_BASE||'http://127.0.0.1:4179';
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const debug=process.env.TAMAO_VISUAL_CDP||'http://127.0.0.1:9230';
assert.match(debug,/^http:\/\/127\.0\.0\.1:\d+$/);
const require=createRequire(path.join(process.env.STUDIO_QR_TEST_DEPS||'/tmp/tamao-studio-deps','package.json'));
const jsQR=require('jsqr'), {PNG}=require('pngjs');
const out=path.resolve(process.env.TAMAO_VISUAL_OUTPUT||'public-visual-screenshots');
fs.mkdirSync(out,{recursive:true});
const downloads=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-qr-download-'));
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const tab=await (await fetch(debug+'/json/new?'+encodeURIComponent(origin+'/ferramentas/'),{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Chrome connection timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(t);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
let sequence=0;const pending=new Map(),requests=[];
ws.addEventListener('message',event=>{
 const m=JSON.parse(String(event.data));
 if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url);
 const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);
 m.error?p.fail(Error(m.error.message)):p.ok(m.result);
});
function send(method,params={}){return new Promise((ok,fail)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},15000);pending.set(id,{ok,fail,timer});ws.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await sleep(100);}throw Error(label);}
async function navigate(url){await send('Page.navigate',{url});await until(async()=>await evaluate('location.href==='+JSON.stringify(url)+'&&document.readyState==="complete"'),'Page not loaded '+url);}
const payloads=['https://tamao.com.br/ferramentas/','  Ação em São Gabriel ☀️ — TAMÃO  '];
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 await navigate(origin+'/ferramentas/');
 assert.equal(await evaluate("document.querySelector('h1').textContent"),'Crie, resolva e compartilhe.');
 assert.equal(await evaluate("document.querySelector('.ts-breadcrumb [aria-current=page]').textContent"),'Ferramentas');
 await until(()=>evaluate("!document.getElementById('ts-share-link').hidden"),'Share unavailable');
 assert.equal(await evaluate("document.querySelector('#ts-share-link input').value"),'https://tamao.com.br/ferramentas/');
 await evaluate("(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.__studioCopied=v}}});history.replaceState(null,'','?private=do-not-copy#private');document.querySelector('#ts-share-link button').click()})()");
 await until(()=>evaluate("window.__studioCopied==='https://tamao.com.br/ferramentas/'"),'Canonical share failed');
 await evaluate("(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}});document.querySelector('#ts-share-link button').click()})()");
 await until(()=>evaluate("!document.querySelector('#ts-share-link input').hidden"),'Clipboard fallback missing');
 assert.equal(await evaluate("document.querySelector('#ts-share-link input').value"),'https://tamao.com.br/ferramentas/');
 await evaluate("history.replaceState(null,'','/ferramentas/');delete navigator.clipboard");

 assert.equal(await evaluate("document.querySelector('.ts-breadcrumb a').getAttribute('href')"),'/');
 assert.equal(await evaluate("document.querySelector('a[href=\"/ferramentas/gerar-qr-code/\"]').getAttribute('href')"),'/ferramentas/gerar-qr-code/');
 assert.equal(await evaluate("document.querySelectorAll('.ts-card').length"),107);
 // Catalog links must already be named before anyone scrolls, including off-screen cards.
 const publicLabels=await evaluate("[...document.querySelectorAll('.ts-grid .ts-card strong')].map(n=>n.textContent.trim())");
 assert.equal(publicLabels.length,107);
 const publicText=await evaluate("document.querySelector('main').innerText");
 assert.deepEqual(publicLabels.filter(name=>!publicText.includes(name)),[],'Tool names missing from rendered text');
 await send('Accessibility.enable');
 try{
  const {nodes}=await send('Accessibility.getFullAXTree');
  const links=nodes.filter(n=>!n.ignored&&n.role?.value==='link').map(n=>(n.name?.value||'').replace(/\s+/g,' '));
  assert.deepEqual(publicLabels.filter(name=>!links.some(text=>text.includes(name.replace(/\s+/g,' ')))),[],'Unnamed catalog links');
 }finally{await send('Accessibility.disable');}
 console.log('STUDIO_CATALOG_ACCESS_OK: 107 names in rendered text and accessible links before scrolling');
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey').length"),12);
 assert.equal(await evaluate("document.querySelectorAll('[data-journey-step]').length"),36);
 await until(()=>evaluate("!document.getElementById('ts-mission-search').hidden"),'Mission planner unavailable');
 assert.equal(await evaluate("document.querySelectorAll('[data-mission]:not([hidden])').length"),8);
 for(const [query,id] of [['quero divulgar minha loja','primeira-venda'],['preciso de currículo','emprego'],['conta de luz','economia-casa'],['juntar PDF','documentos'],['organizar aniversário','evento']]){
  await evaluate("(()=>{const i=document.getElementById('ts-mission-query');i.value="+JSON.stringify(query)+";i.dispatchEvent(new Event('input'))})()");
  assert.ok((await evaluate("[...document.querySelectorAll('[data-mission]:not([hidden])')].map(a=>a.dataset.mission)")).includes(id),query);
 }
 await evaluate("(()=>{const i=document.getElementById('ts-mission-query');i.value='zzzzsemresultado';i.dispatchEvent(new Event('input'))})()");
 assert.equal(await evaluate("document.querySelectorAll('[data-mission]:not([hidden])').length"),0);
 assert.match(await evaluate("document.getElementById('ts-mission-status').textContent"),/Nenhum plano/);
 await evaluate("document.getElementById('ts-mission-clear').click()");
 assert.equal(await evaluate("document.querySelectorAll('[data-mission]:not([hidden])').length"),8);
 await until(()=>evaluate("document.querySelectorAll('.ts-journey-toggle').length===12"),'Journey controls missing');
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-check[hidden]').length"),36);
 await evaluate("document.querySelector('.ts-journey-toggle').click()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-check:not([hidden])').length"),3);
 assert.equal(await evaluate("document.querySelectorAll('[data-journey-step][target=_blank][rel=noopener]').length"),3);
 await evaluate("document.querySelectorAll('.ts-journey-check input')[0].click();document.querySelectorAll('.ts-journey-check input')[1].click()");
 assert.deepEqual(await evaluate("[...document.querySelectorAll('.ts-journey progress')].map(p=>p.value)"),[2,...Array(11).fill(0)]);
 await evaluate("document.querySelectorAll('.ts-journey-check input')[2].click()");
 assert.match(await evaluate("document.querySelector('.ts-journey-progress [role=status]').textContent"),/Roteiro concluído/);
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-complete').length"),3);
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-finished').length"),1);
 await evaluate("document.querySelector('.ts-journey-progress button').click()");
 assert.equal(await evaluate("document.querySelector('.ts-journey progress').value"),0);
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-complete,.ts-journey-finished').length"),0);
 await evaluate("document.querySelector('.ts-journey-toggle').click()");
 assert.equal(await evaluate("document.querySelectorAll('[data-journey-step][target]').length"),0);
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-check[hidden]').length"),36);
 const journeyKeys="Object.keys(sessionStorage).filter(k=>k.startsWith('tamao.studio.journey.session.v1:'))";
 assert.equal(await evaluate(journeyKeys+".length"),0);
 await evaluate("document.querySelector('.ts-journey-toggle').click();document.querySelector('.ts-journey-check input').click()");
 assert.equal(await evaluate(journeyKeys+".length"),0,'No storage before opt-in');
 await evaluate("document.querySelector('.ts-journey-remember').click()");
 assert.equal(await evaluate(journeyKeys+".length"),1);
 await navigate(origin+'/ferramentas/gerar-qr-code/');
 await navigate(origin+'/ferramentas/');
 await until(()=>evaluate("document.querySelector('.ts-journey-remember')?.checked===true"),'Journey session not restored');
 assert.equal(await evaluate("document.querySelector('.ts-journey progress').value"),1);
 assert.equal(await evaluate("document.querySelectorAll('.ts-journey-active').length"),1);
 await evaluate("document.querySelector('.ts-journey-remember').click()");
 assert.equal(await evaluate(journeyKeys+".length"),0);
 await evaluate("document.querySelector('.ts-journey-toggle').click()");
 assert.equal(await evaluate("document.querySelector('.ts-journey progress').value"),0);

 assert.equal(await evaluate("new Set([...document.querySelectorAll('.ts-card svg[data-tool-icon]')].map(x=>x.getAttribute('data-tool-icon'))).size"),107);
 assert.equal(await evaluate("document.querySelector('.ts-hero #ts-tool-search')!==null"),true);
 await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value='curriculo';i.dispatchEvent(new Event('input'));})()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-card:not([hidden])').length"),1);
 // Query results are available at the input, even with all 107 cards below.
 const catalogStats=await evaluate(`(()=>{
  const input=document.getElementById('ts-tool-search');
  const type=value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));};
  const quick=document.getElementById('ts-shortcuts');
  const first=quick.querySelector('a');
  const target=document.querySelector('.ts-card:not([hidden])');
  let clicked=0;
  const stop=e=>{e.preventDefault();clicked++;};
  target.addEventListener('click',stop);
  const enter=opts=>input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true,...opts}));
  enter({isComposing:true});enter({ctrlKey:true});enter({});
  target.removeEventListener('click',stop);
  const mutations=new MutationObserver(()=>{});
  mutations.observe(document.querySelector('main'),{attributes:true,childList:true,subtree:true,characterData:true});
  type('  CURRÍCULO  ');
  const repeated=mutations.takeRecords().length;
  mutations.disconnect();
  const one=first.getAttribute('href')===target.getAttribute('href')&&first.textContent===target.querySelector('strong').textContent.trim();
  const fits=quick.getBoundingClientRect().width>0&&quick.scrollWidth<=quick.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;
  type('pdf');
  const matches=[...document.querySelectorAll('.ts-card:not([hidden])')];
  const direct=[...quick.querySelectorAll('a')];
  const categories=[...document.querySelectorAll('.ts-categories a')].every(a=>{
    const count=document.querySelector(a.getAttribute('href')).querySelectorAll('.ts-card:not([hidden])').length;
    return a.hidden===(count===0)&&a.textContent.trim().endsWith('· '+count);
  });
  const mapped=direct.length===Math.min(3,matches.length)&&direct.every(a=>matches.some(m=>m.href===a.href));
  type('zzzzsemresultado');
  const missing=quick.hidden&&!quick.childElementCount;
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',cancelable:true}));
  const reset=document.querySelectorAll('.ts-card:not([hidden])').length===107&&quick.hidden&&document.activeElement===input;
  return {one,clicked,repeated,fits,categories,mapped,missing,reset};
 })()`);
 assert.deepEqual(catalogStats,{one:true,clicked:1,repeated:0,fits:true,categories:true,mapped:true,missing:true,reset:true});
 console.log('STUDIO_PERF_OK: direct search, category counts, 320 px layout, Enter and IME, empty state and zero mutations for equivalent terms.');
 const fast=await evaluate(`(()=>{
  const q=document.getElementById('ts-tool-search'),box=document.getElementById('ts-quick');
  const set=(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));};
  const answer=()=>box.querySelector('strong')?.textContent||'';
  const values=[];
  set(q,'54 kWh/mês quanto custa');
  q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true}));
  const focused=document.activeElement.id;
  set(document.getElementById('ts-quick-tariff'),'0,95');
  values.push(answer());
  const clean=document.querySelector('#ts-shortcuts a')?.getAttribute('href')==='/ferramentas/calcular-consumo-energia-eletrica/';
  set(q,'30 kWh por dia');
  values.push(answer());
  set(document.getElementById('ts-quick-days'),'30');
  set(document.getElementById('ts-quick-tariff'),'0,95');
  values.push(answer());
  const fits=document.documentElement.scrollWidth<=innerWidth+1;
  for(const v of ['churrasco para 20 pessoas com 350 g','churrasco para 30 pessoas com 350 g','15% de 240','20% de desconto em R$ 150']){
   set(q,v);values.push(answer());
  }
  const saved=box.textContent.includes('30,00');
  set(q,'1.000 kWh');
  const reset=box.hidden&&!box.childElementCount;
  set(q,'');
  return {values:values.map(v=>v.replace(/\\s/g,' ')),clean,focused,fits,saved,reset};
 })()`);
 assert.deepEqual(fast,{values:['R$ 51,30','','R$ 855,00','7 kg','10,5 kg','36','R$ 120,00'],clean:true,focused:'ts-quick-tariff',fits:true,saved:true,reset:true});
 console.log('STUDIO_QUICK_UI_OK: tariff focus, canonical URLs, mobile fit, same-query corrections, discount and ambiguity');
 for(const [query,slug] of [
  ['quero fazer um currículo','criar-curriculo'],
  ['quero criar meu currículo','criar-curriculo'],
  ['montar um curriculo','criar-curriculo'],
  ['criar QR code','gerar-qr-code'],
  ['gerar um QR','gerar-qr-code'],
  ['criar orçamento','gerar-orcamento'],
  ['quero comprimir PDF','comprimir-pdf'],
  ['quanto custa o churrasco','calcular-churrasco'],
  ['explodir PDF','separar-pdf'],
  ['site para colocar link na bio','criar-link-na-bio'],
  ['quais são as melhores opções de teste gratuito para dividir pdfs online?','separar-pdf'],
  ['quantos anos eu tenho','calcular-idade'],
  ['tabela de consumo de energia','calcular-consumo-energia-eletrica'],
  ['conso kWh','calcular-consumo-energia-eletrica'],
  ['calcul combustibil','calcular-combustivel'],
  ['melhorar minha foto','melhorar-resolucao'],
  ['como juntar arquivos PDF','unir-pdfs'],
  ['tirar fundo da foto','remover-fundo'],
  ['link do zap','gerar-link-whatsapp'],
  ['conta de luz','calcular-consumo-energia-eletrica'],
  ['transformar foto em PDF','converter-imagens-para-pdf'],
  ['planilha Excel','baixar-planilhas'],
  ['custo km rodado','calcular-custo-por-quilometro'],
  ['watermark foto','gerar-marca-dagua'],
  ['cronograma estudo','planejar-estudos'],
  ['roteiro turístico','planejar-viagem'],
  ['site negócio','criar-pagina-comercial'],
  ['atividade escolar gabarito','materiais-educativos'],
  ['rachar conta','dividir-conta'],
  ['preço quilo','comparar-embalagens'],
  ['ingredientes porções','ajustar-receita'],
  ['proporção inversa','regra-de-tres'],
  ['quanto cobrar','calcular-valor-hora'],
  ['cobrir custos fixos','calcular-ponto-equilibrio'],
  ['distribuir desconto','ratear-desconto'],
  ['intervalo datas','contar-dias'],
  ['dias úteis feriados','calcular-prazo'],
  ['banco de horas','somar-horas'],
  ['data nascimento','calcular-idade'],
  ['vcf','criar-contato-vcf'],
  ['ics','criar-evento-ics'],
  ['paleta foto','extrair-paleta'],
  ['wcag contraste','verificar-contraste'],
  ['utm','gerar-link-utm'],
  ['remover duplicatas','remover-duplicados'],
  ['cruzar listas','comparar-listas'],
  ['fundo coletivo regulamento','prosperidade-coletiva']
 ]){
  await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value="+JSON.stringify(query)+";i.dispatchEvent(new Event('input'));})()");
  const visible=await evaluate("[...document.querySelectorAll('.ts-card:not([hidden])')].map(a=>a.getAttribute('href'))");
  assert.ok(visible.includes('/ferramentas/'+slug+'/'),query+': '+visible.join(', '));
  assert.ok(visible.length<107,query+': busca não pode retornar tudo');
 }
 // A complete public label takes priority over near matches in a longer title.
 const misplaced=await evaluate(`(()=>{
   const input=document.querySelector('#ts-tool-search');
   const cards=Array.from(document.querySelectorAll('a.ts-card'));
   return cards.filter(card=>{
    input.value=card.querySelector('strong').textContent.trim();
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return document.querySelector('#ts-shortcuts a')?.pathname!==card.pathname||card.hidden;
   }).map(card=>card.pathname);
 })()`);
 assert.deepEqual(misplaced,[]);
 // Check quantities, accented terms and tasks the catalog cannot do.
 for(const [query,slug] of [["56 kWh/mês quanto custa","calcular-consumo-energia-eletrica"],
  ["1,5kWh","calcular-consumo-energia-eletrica"],
  ["calcular churrasco 23 pessoas","calcular-churrasco"],
  ["idade","calcular-idade"],
  ["criar site","criar-pagina"],
  ["montar cartão de visita digital","criar-cartao-digital"],
  ["cartão de apresentação","criar-cartao-digital"],
  ["aplicativo para montar um cardápio","criar-cardapio"],
  ["gerador de catálogo virtual","criar-catalogo"],
  ["redimensionar fotos em massa","editar-imagens-em-lote"],
  ["redimensionar foto em cm","redimensionar-imagem"],
  ["verificar ean 13","gerar-codigo-de-barras"],
  ["regra de 3","regra-de-tres"],
  ["cartão de crédito",""],
  ["gás encanado","calcular-consumo-gas"],
  ["como calcular consumo de gás encanado","calcular-consumo-gas"],
  ["gás canalizado m3","calcular-consumo-gas"],
  ["programa para cadastrar produtos com código de barras grátis","gerar-codigo-de-barras"],
  ["gerenciador de codigo","gerar-codigo-de-barras"],
  ["como criar código de barras para produtos","gerar-codigo-de-barras"],
  ["portfólio online","criar-portfolio"],
  ["reabrir cardápio com fotos","criar-cardapio"],
  ["redimensionar ico",""],
  ["imprimir cartão de visita frente e verso",""],
  ["minha ferramenta inexistente",""]]){
  const result=await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value="+JSON.stringify(query)+";i.dispatchEvent(new Event('input'));return [document.querySelector('#ts-shortcuts a')?.getAttribute('href')||'',document.querySelectorAll('.ts-card:not([hidden])').length]})()");
  assert.equal(result[0],slug?'/ferramentas/'+slug+'/':'',query);
  if(!slug||query==='idade')assert.equal(result[1],slug?1:0,query);
 }
 await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value='';i.dispatchEvent(new Event('input'));})()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-card:not([hidden])').length"),107);
 await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value='zzzzsemresultado';i.dispatchEvent(new Event('input'));})()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-card:not([hidden])').length"),0);
 assert.equal(await evaluate("document.getElementById('ts-empty-search').hidden"),false);
 assert.equal(await evaluate("document.querySelectorAll('.ts-categories a:not([hidden])').length"),0);
 await evaluate("document.getElementById('ts-clear-search').click()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-card:not([hidden])').length"),107);
 assert.equal(await evaluate("document.getElementById('ts-empty-search').hidden"),true);
 assert.equal(await evaluate("document.activeElement.id"),'ts-tool-search');
 // Personalization is voluntary and persists only explicit choices and tool routes.
 await until(()=>evaluate("!document.getElementById('ts-personal').hidden"),'Personalization unavailable');
 const personalKey='tamao.studio.catalog.personal.v1';
 assert.equal(await evaluate("localStorage.getItem("+JSON.stringify(personalKey)+")"),null);
 assert.equal(await evaluate("document.querySelectorAll('.ts-favorite-button').length"),0);
 await evaluate("document.getElementById('ts-personal-toggle').click()");
 assert.equal(await evaluate("document.querySelectorAll('.ts-favorite-button').length"),107);
 const favoriteSelector='.ts-card[href="/ferramentas/criar-curriculo/"]';
 const updatedFavorites=await evaluate(`(()=>{
  const root=document.getElementById('ts-catalog-results'),changes=new MutationObserver(()=>{});
  changes.observe(root,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  const target=document.querySelector('.ts-card[href="/ferramentas/criar-curriculo/"]');
  target.parentElement.querySelector('button').click();
  const writes=changes.takeRecords().length;changes.disconnect();return writes;
 })()`);
 assert.equal(updatedFavorites,1,'saving a favorite should only update its own button');
 assert.equal(await evaluate("document.querySelector('#ts-favorites a').getAttribute('href')"),'/ferramentas/criar-curriculo/');
 assert.equal(await evaluate("document.querySelectorAll('#ts-suggestions a').length"),3);
 await evaluate("(()=>{const a=document.querySelector("+JSON.stringify(favoriteSelector)+");a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click();})()");
 assert.equal(await evaluate("document.querySelector('#ts-recent a').getAttribute('href')"),'/ferramentas/criar-curriculo/');
 const savedPersonal=await evaluate("JSON.parse(localStorage.getItem("+JSON.stringify(personalKey)+"))");
 assert.deepEqual(savedPersonal,{enabled:true,favorites:['/ferramentas/criar-curriculo/'],recent:['/ferramentas/criar-curriculo/']});
 await navigate(origin+'/ferramentas/');
 await until(()=>evaluate("document.querySelectorAll('.ts-favorite-button').length===107"),'Favorites did not restore');
 assert.equal(await evaluate("document.querySelector('#ts-favorites a').getAttribute('href')"),'/ferramentas/criar-curriculo/');
 await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value='curriculo';i.dispatchEvent(new Event('input'));})()");
 assert.equal(await evaluate("[...document.querySelectorAll('.ts-personal-card')].filter(x=>getComputedStyle(x).display!=='none').length"),1);
 await evaluate("(()=>{const i=document.getElementById('ts-tool-search');i.value='';i.dispatchEvent(new Event('input'));})()");
 await send('Emulation.setDeviceMetricsOverride',{width:320,height:950,deviceScaleFactor:1,mobile:true});
 assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true);
 await evaluate("document.getElementById('ts-recent-clear').click()");
 assert.equal(await evaluate("document.querySelectorAll('#ts-recent a').length"),0);
 assert.equal(await evaluate("document.querySelectorAll('#ts-favorites a').length"),1);
 await evaluate("document.getElementById('ts-personal-forget').click()");
 assert.equal(await evaluate("localStorage.getItem("+JSON.stringify(personalKey)+")"),null);
 assert.equal(await evaluate("document.querySelectorAll('.ts-favorite-button').length"),0);
 assert.equal(await evaluate("document.querySelectorAll('.ts-card:not([hidden])').length"),107);
 // Use a second same-origin browsing context to generate genuine storage events.
 await evaluate("(()=>{const f=document.createElement('iframe');f.id='ts-test-context';f.hidden=true;document.body.append(f);})()");
 const peer="document.getElementById('ts-test-context').contentWindow.localStorage";
 await evaluate(peer+".setItem("+JSON.stringify(personalKey)+","+JSON.stringify(JSON.stringify({enabled:true,favorites:['/ferramentas/gerar-qr-code/'],recent:[]}))+")");
 await until(()=>evaluate("document.querySelector('#ts-favorites a')?.getAttribute('href')==='/ferramentas/gerar-qr-code/'"),'Favorites did not synchronize from second context');
 await evaluate("(()=>{"+peer+".removeItem("+JSON.stringify(personalKey)+");document.querySelector('.ts-favorite-button')?.click();})()");
 await until(()=>evaluate("document.querySelectorAll('.ts-favorite-button').length===0"),'Revocation did not synchronize');
 assert.equal(await evaluate("localStorage.getItem("+JSON.stringify(personalKey)+")"),null,'Stale context resurrected revoked personalization');
 await evaluate("document.getElementById('ts-test-context').remove()");
 console.log('STUDIO_PERSONAL_CONTEXT_SYNC_OK: genuine storage event and revocation without resurrection');

 for(const width of [360,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true);
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-catalog-brand-'+width+'.png'),Buffer.from(shot.data,'base64'));
 }
 for(const width of [320,390,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/gerar-qr-code/');
  await checkStudioFocus(evaluate);
  await until(()=>evaluate("typeof qrcode==='function'&&document.getElementById('qr-download').disabled"),'QR scripts unavailable');
  assert.equal(await evaluate("document.querySelector('meta[name=robots]').content"),'noindex,nofollow,noarchive,nosnippet');
  assert.equal(await evaluate("document.querySelector('link[rel=canonical]').href"),'https://tamao.com.br/ferramentas/gerar-qr-code/');
  const payload=payloads[width===390?1:0];
  await evaluate("document.getElementById('qr-generate').click()");
  assert.equal(await evaluate("document.getElementById('qr-status').dataset.error"),'true');
  await evaluate("(()=>{const input=document.getElementById('qr-input');input.value="+JSON.stringify(payload)+";input.dispatchEvent(new Event('input'));document.getElementById('qr-generate').click()})()");
  const state=await evaluate("(()=>{const c=document.getElementById('qr-canvas'),b=document.getElementById('qr-download'),r=b.getBoundingClientRect();return {hidden:c.hidden,disabled:b.disabled,scroll:document.documentElement.scrollWidth,width:innerWidth,button:r.height,canvas:c.getBoundingClientRect().width}})()");
  assert.equal(state.hidden,false);assert.equal(state.disabled,false);assert.ok(state.scroll<=state.width+1,JSON.stringify(state));assert.ok(state.canvas<=state.width&&state.button>=40);
  const dest=path.join(downloads,'qrcode-tamao.png');fs.rmSync(dest,{force:true});
  await evaluate("document.getElementById('qr-download').click()");
  await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,'Actual PNG download missing');
  const png=PNG.sync.read(fs.readFileSync(dest));
  const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
  assert.ok(decoded,'Independent QR decoder could not read PNG');
  assert.equal(decoded.data,payload,'QR must preserve exact UTF-8 content');
  fs.copyFileSync(dest,path.join(out,'studio-qr-'+width+'.png'));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-tool-'+width+'.png'),Buffer.from(shot.data,'base64'));
  await evaluate("(()=>{const i=document.getElementById('qr-input');i.value='á'.repeat(600);i.dispatchEvent(new Event('input'));document.getElementById('qr-generate').click()})()");
  assert.equal(await evaluate("document.getElementById('qr-download').disabled&&document.getElementById('qr-canvas').hidden&&document.getElementById('qr-status').dataset.error==='true'"),true);
  await evaluate("document.getElementById('qr-clear').click()");
  assert.equal(await evaluate("document.getElementById('qr-input').value"),'');
 }
 // The owner shares the final assigned slug, including a suffix after a name collision.
 // Render the actual Agenda SVG in Chrome and read the pixels with the independent decoder.
 const agenda=vm.createContext({});
 for(const name of ['qr-generator','agenda']){
  const file=new URL('../js/'+name+'.js',import.meta.url);
  vm.runInContext(fs.readFileSync(file,'utf8'),agenda,{filename:name+'.js'});
 }
 for(const slug of ['barbearia-central-a1b2c3','a'.repeat(60)]){
  const svg=agenda.agendaQrSvg(slug);
  assert.ok(svg.startsWith('<svg'));
  const uri='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
  const data=await evaluate("(async()=>{const img=new Image();img.src="+JSON.stringify(uri)+";await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return c.toDataURL().split(',')[1]})()");
  const png=PNG.sync.read(Buffer.from(data,'base64'));
  const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
  assert.equal(decoded?.data,'https://tamao.com.br/agenda/'+slug);
 }
 console.log('Agenda SVG decoded in Chrome for both final URLs.');
 const pixels=[];
 for(const [width,theme] of [[320,'forest'],[1280,'sand']]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/criar-cartao-digital/');
  await checkStudioFocus(evaluate);
  await until(()=>evaluate("document.getElementById('card-canvas').width===1200"),'Card editor unavailable');
  assert.equal(await evaluate("document.getElementById('card-download').disabled"),true);
  await evaluate("(()=>{for(const [id,value] of Object.entries({name:'Pessoa de teste — São Gabriel',title:'Artes e projetos ☀️',contact:'exemplo@invalid.example',theme:"+JSON.stringify(theme)+"})){const e=document.getElementById('card-'+id);e.value=value;e.dispatchEvent(new Event('input'));}})()");
  const cardState=await evaluate("(()=>{const c=document.getElementById('card-canvas'),b=document.getElementById('card-download');return {disabled:b.disabled,width:innerWidth,scroll:document.documentElement.scrollWidth,canvas:c.getBoundingClientRect().width,button:b.getBoundingClientRect().height}})()");
  assert.equal(cardState.disabled,false);assert.ok(cardState.scroll<=cardState.width+1,JSON.stringify(cardState));assert.ok(cardState.canvas<=cardState.width&&cardState.button>=40);
  const dest=path.join(downloads,'cartao-tamao.png');fs.rmSync(dest,{force:true});
  await evaluate("document.getElementById('card-download').click()");
  await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,'Card PNG missing');
  const png=PNG.sync.read(fs.readFileSync(dest));assert.equal(png.width,1200);assert.equal(png.height,675);
  pixels.push(Array.from(png.data.subarray(0,4)));
  assert.ok(new Set(png.data).size>16,'Card PNG must contain painted content');
  fs.copyFileSync(dest,path.join(out,'studio-card-'+width+'.png'));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-card-editor-'+width+'.png'),Buffer.from(shot.data,'base64'));
  const channel=width===320?'whatsapp':'email',value=width===320?'+55 (55) 90000-0000':'contato+studio@example.org';
  const wanted=width===320?'https://wa.me/5555900000000':'mailto:contato+studio@example.org';
  await evaluate("(()=>{const m=document.getElementById('card-mode'),v=document.getElementById('card-contact');m.value="+JSON.stringify(channel)+";v.value="+JSON.stringify(value)+";m.dispatchEvent(new Event('change'));})()");
  await until(()=>evaluate("!document.getElementById('card-pdf').disabled"),'Card link unavailable');
  const cardUrl=await evaluate("document.getElementById('card-canvas').toDataURL('image/png')");
  const linkedCard=PNG.sync.read(Buffer.from(cardUrl.split(',')[1],'base64'));
  const result=jsQR(new Uint8ClampedArray(linkedCard.data),linkedCard.width,linkedCard.height);
  assert.equal(result?.data,wanted,'Decoded card must match the contact');
  const pdfFile=path.join(downloads,'cartao-tamao.pdf');
  fs.rmSync(pdfFile,{force:true});
  await evaluate("document.getElementById('card-pdf').click()");
  await until(()=>fs.existsSync(pdfFile)&&fs.statSync(pdfFile).size>100,'Linked PDF missing');
  const pdfReader=createRequire(import.meta.url)('../scripts/studio-collection/vendor/pdf-lib-1.17.1.min.js');
  const doc=await pdfReader.PDFDocument.load(fs.readFileSync(pdfFile));
  assert.equal(doc.getPageCount(),1);
  const annotations=doc.getPage(0).node.Annots();
  assert.equal(annotations.size(),2);
  for(const ref of annotations.asArray()){
   const action=doc.context.lookup(ref).get(pdfReader.PDFName.of('A'));
   assert.equal(action.get(pdfReader.PDFName.of('S')).toString(),'/URI');
   assert.equal(action.get(pdfReader.PDFName.of('URI')).decodeText(),wanted);
  }
  assert.equal(await evaluate("(()=>{const c=document.getElementById('card-contact');c.value='inválido';c.dispatchEvent(new Event('input'));return document.getElementById('card-pdf').disabled&&document.getElementById('card-destination').hidden;})()"),true);
  await evaluate("document.getElementById('card-clear').click()");
  assert.equal(await evaluate("document.getElementById('card-download').disabled&&document.getElementById('card-name').value===''"),true);
 }
 assert.notDeepEqual(pixels[0],pixels[1],'Theme changes must reach the PNG');
 console.log('STUDIO_CARD_PNG_OK: 320/1280; live editor, theme, real 1200x675 downloads, reset');
 for(const width of [320,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/criar-pagina/');
  await checkStudioFocus(evaluate);
  await until(()=>evaluate("document.getElementById('page-preview').children.length>0"),'Composer module unavailable');
  assert.equal(await evaluate("document.getElementById('page-export').disabled"),true);
  await evaluate("(()=>{const v=(id,value)=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input'));};v('page-title','Página QA — ação');v('page-subtitle','Teste local');v('page-theme','midnight');document.getElementById('page-add-text').click();v('block-1-heading','Sobre');v('block-1-body','<img src=x onerror=alert(1)>');document.getElementById('page-add-link').click();v('block-2-label','Site');v('block-2-url','javascript:alert(1)');})()");
  assert.equal(await evaluate("document.getElementById('page-export').disabled"),true);
  await evaluate("(()=>{const e=document.getElementById('block-2-url');e.value='https://tamao.com.br/';e.dispatchEvent(new Event('input'));document.querySelectorAll('#page-blocks fieldset')[1].querySelector('button').click()})()");
  assert.equal(await evaluate("document.getElementById('page-export').disabled"),false);
  assert.equal(await evaluate("document.getElementById('page-preview').querySelectorAll('img,script,a').length"),0);
  assert.equal(await evaluate("document.getElementById('page-preview').dataset.theme"),'midnight');
  assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"));
  for(const [id,name] of [['page-export','minha-pagina-tamao.html'],['page-save','projeto-tamao.json']]){
   const dest=path.join(downloads,name);fs.rmSync(dest,{force:true});
   await evaluate("document.getElementById("+JSON.stringify(id)+").click()");
   await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,'Composer download missing');
   const payload=fs.readFileSync(dest,'utf8');
   if(id==='page-export'){assert.ok(payload.includes('&lt;img src=x onerror=alert(1)&gt;'));assert.doesNotMatch(payload,/<img|<script/);assert.match(payload,/noindex,nofollow/);}
   else{const d=JSON.parse(payload);assert.equal(d.blocks[0].type,'link');assert.equal(d.theme,'midnight');assert.equal(d.title,'Página QA — ação');}
   fs.copyFileSync(dest,path.join(out,'studio-composer-'+width+'-'+name));
  }
  await evaluate("document.getElementById('page-publica').click()");
  await until(()=>evaluate("!!document.querySelector('dialog.ts-publica-preview[open]')"),'Publica composer preview missing');
  const publicaState=await evaluate("(()=>{const f=document.querySelector('.ts-publica-preview iframe');return {sandbox:f.getAttribute('sandbox'),html:f.srcdoc,phone:f.classList.contains('ts-publica-phone')};})()");
  assert.equal(publicaState.sandbox,'');assert.equal(publicaState.phone,width===320);
  assert.match(publicaState.html,/Página QA — ação/);assert.match(publicaState.html,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(publicaState.html,/<img src=x|<a[^>]*href=/);
  const previewFile=path.join(downloads,'tamao-publica-projeto.json');fs.rmSync(previewFile,{force:true});
  await evaluate("[...document.querySelectorAll('dialog.ts-publica-preview button')].find(b=>b.textContent==='Baixar projeto completo').click()");
  await until(()=>fs.existsSync(previewFile)&&fs.statSync(previewFile).size>100,'Publica project missing');
  assert.equal(JSON.parse(fs.readFileSync(previewFile,'utf8')).content.title,'Página QA — ação');
  await evaluate("[...document.querySelectorAll('dialog.ts-publica-preview button')].find(b=>b.textContent==='Fechar').click()");
  await until(()=>evaluate("!document.querySelector('dialog.ts-publica-preview')"),'Publica dialog must close');
  await send('DOM.enable');
  const dom=await send('DOM.getDocument');
  const target=await send('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#page-import'});
  await evaluate("(()=>{const e=document.getElementById('page-title');e.value='Alterado';e.dispatchEvent(new Event('input'))})()");
  await send('DOM.setFileInputFiles',{nodeId:target.nodeId,files:[previewFile]});
  await until(()=>evaluate("document.getElementById('page-title').value==='Página QA — ação'"),'Import roundtrip failed');
  assert.equal(await evaluate("document.querySelector('#page-blocks legend').textContent"),'1. Link');
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,'studio-composer-'+width+'.png'),Buffer.from(shot.data,'base64'));
 }
 console.log('STUDIO_COMPOSER_OK: safe local block editor, real HTML/JSON downloads and reimport at 320/1280');

 // Real module loading, invalidation, form safety and mobile bounds on the public pages.
 for(const width of [320,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  for(const [slug,expected,input] of [['redimensionar-imagem','1.182 × 1.772 px','width'],['planejar-viagem','R$ 140,00','price']]){
   await navigate(origin+'/ferramentas/'+slug+'/');
   await until(()=>evaluate("!!document.querySelector('[data-studio-calc]:not([hidden])')"),'Extra calculation '+slug);
   await evaluate("document.querySelector('[data-studio-calc] [data-example]').click()");
   assert.ok((await evaluate("document.querySelector('[data-result]').textContent")).includes(expected),slug);
   assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"));
   await evaluate("(()=>{const f=document.querySelector('[data-studio-calc]'),n=f.elements.namedItem('"+input+"');n.value='-1';n.dispatchEvent(new Event('input',{bubbles:true}));if(f.parentNode.querySelector('[data-result]').textContent)throw Error('stale result');f.requestSubmit();})()");
   assert.ok(await evaluate("!!document.querySelector('[data-result][data-error=true]')"));
  }
  await navigate(origin+'/ferramentas/criar-pagina/');
  await until(()=>evaluate("document.getElementById('page-preview').children.length>0"),'Starter module unavailable');
  await evaluate("document.getElementById('page-starter').open=true;document.getElementById('page-apply').click()");
  assert.equal(await evaluate("document.querySelectorAll('#page-blocks fieldset').length"),3);
  await evaluate("(()=>{const n=document.querySelector('#page-blocks textarea');n.value='Minha apresentação';n.dispatchEvent(new Event('input'));document.getElementById('page-kind').value='event';document.getElementById('page-apply').click();})()");
  assert.equal(await evaluate("document.querySelector('#page-blocks textarea').value"),'Minha apresentação');
 }
 // Exercise every newly integrated page in actual Chrome, not just the original tools.
 for(const width of [360,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  for(const slug of EXPANDED_SLUGS){
   const url=origin+'/'+slug+'/';
   await navigate(url);
   await checkStudioFocus(evaluate);
   await until(()=>evaluate("Boolean(document.querySelector('#tool-workspace input,#tool-workspace textarea,#tool-workspace button,#tool-workspace select'))"),'Tool failed to mount '+slug);
   const state=await evaluate("(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,h1:document.querySelectorAll('h1').length,robots:document.querySelector('meta[name=robots]').content,canonical:document.querySelector('link[rel=canonical]').href,example:!!document.getElementById('load-example'),failure:document.body.innerText.includes('Não foi possível abrir a ferramenta')}))()");
   assert.ok(state.scroll<=state.width+1,slug+' overflow '+JSON.stringify(state));
   assert.equal(state.h1,1,slug);
   assert.equal(await evaluate("document.querySelectorAll('.ts-breadcrumb').length"),1,slug+' breadcrumb uniqueness');
   assert.equal(await evaluate("document.querySelector('.ts-breadcrumb [aria-current=page]').textContent.trim()===document.querySelector('h1').textContent.trim()"),true,slug+' breadcrumb heading');
   assert.equal(await evaluate("document.querySelector('.ts-breadcrumb a[href=\\\"/ferramentas/\\\"]').getBoundingClientRect().width>0"),true,slug+' breadcrumb catalog link');
   assert.equal(await evaluate("document.querySelectorAll('[data-related-tool]').length"),3,slug+' related');
   assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-related-tool]')).every(a=>a.href.startsWith(location.origin+'/ferramentas/')&&a.href!==location.href)"),true,slug+' related links');
   assert.equal(await evaluate("document.querySelector('.studio-mark svg[data-tool-icon]')?.getAttribute('data-tool-icon')"),slug.split('/').pop());
   assert.equal(state.robots,'noindex,nofollow,noarchive,nosnippet',slug);
   assert.equal(state.canonical,'https://tamao.com.br/'+slug+'/',slug);
   assert.equal(state.failure,false,slug);
   assert.equal(await evaluate("Boolean(document.querySelector('[data-studio-brand] .ts-logo img')?.complete&&document.querySelector('.ts-trust')&&document.querySelector('.ts-footer'))"),true,slug+' brand');
   if(state.example){
    const filled=await evaluate("(()=>{const b=document.getElementById('load-example');if(b.hidden)return true;if(b.disabled)return false;b.click();return !b.disabled})()");
    assert.equal(filled,true,slug+' example unavailable');
   }
  }
 }
 console.log('STUDIO_EXPANDED_CHROME_MOUNT_OK: 30 tools x 2 widths, local examples and canonical policy');
 for(const width of [360,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  for(const slug of ['redimensionar-imagem','cortar-imagem','comprimir-imagem','converter-imagem','gerar-marca-dagua']){
   await navigate(origin+'/ferramentas/'+slug+'/');
   await until(()=>evaluate("!!document.getElementById('image-live')"),'Image editor mounted '+slug);
   assert.ok(await evaluate("document.querySelector('.ts-image-empty').getBoundingClientRect().height>0"));
   await evaluate("document.getElementById('image-example').click()");
   assert.ok(await evaluate("!document.getElementById('image-live').hidden && !document.getElementById('image-original').hidden && document.getElementById('image-download').hidden"),slug+' visual preview before export');
   if(slug==='redimensionar-imagem')await evaluate("(()=>{const n=document.getElementById('image-width');n.value=320;n.dispatchEvent(new Event('input',{bubbles:true}));})()");
   if(slug==='cortar-imagem')await evaluate("(()=>{const n=document.getElementById('image-width');n.value=320;n.dispatchEvent(new Event('input',{bubbles:true}));})()");
   if(['redimensionar-imagem','cortar-imagem'].includes(slug))assert.equal(await evaluate("document.getElementById('image-live').width"),320,slug+' immediate dimension preview');
   await evaluate("document.getElementById('image-apply').click()");
   await until(()=>evaluate("!document.getElementById('image-download').hidden"),'Actual image export '+slug);
   assert.ok(await evaluate("!document.getElementById('image-result').hidden && document.getElementById('image-live').hidden"),slug+' actual exported preview');
   assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),slug+' responsive workspace');
   await checkImageInspector(evaluate);
   await evaluate("document.getElementById('image-clear').click()");
   assert.ok(await evaluate("document.getElementById('image-compare').hidden"),slug+' sem resultado antigo');
   assert.ok(await evaluate("document.getElementById('image-live').hidden && document.getElementById('image-result').hidden && document.getElementById('image-download').hidden"),slug+' cleared result');
  }
 }
 console.log('STUDIO_IMAGE_WORKSPACE_OK: five editors, live geometry, actual encoded preview, 360 and 1280 px');
 const documents=['criar-curriculo','gerar-orcamento','gerar-recibo','criar-proposta-comercial','criar-carta-apresentacao'];
 let pdfCount=0;
 for(const slug of documents){
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:950,deviceScaleFactor:1,mobile:false});
  await navigate(origin+'/ferramentas/'+slug+'/');
  await until(()=>evaluate("Boolean(document.getElementById('ts-document-model'))"),'Document model unavailable '+slug);
  assert.ok(await evaluate("document.querySelector('.ts-document-empty').getBoundingClientRect().height>0 && document.querySelector('.print-sheet').hidden"),slug+' initial preview area');
  await evaluate("document.getElementById('load-example').click()");
  await until(()=>evaluate("!document.querySelector('.print-sheet').hidden"),'Automatic document example preview '+slug);
  assert.equal(await evaluate("document.querySelector('.ts-document-empty').hidden"),true,slug+' initial preview replaced');
  await evaluate("document.querySelector('#tool-workspace form').requestSubmit()");
  assert.equal(await evaluate("document.querySelector('.print-sheet').hidden"),false,slug+' document generation');
  const original=await evaluate("document.querySelector('.print-sheet').textContent");
  assert.ok(original.length>30,slug+' content');
  const colors=[];
  for(const model of ['classic','forest','navy']){
   await evaluate("(()=>{const s=document.getElementById('ts-document-model');s.value="+JSON.stringify(model)+";s.dispatchEvent(new Event('change',{bubbles:true}));})()");
   const state=await evaluate("(()=>{const s=document.querySelector('.print-sheet');return {hidden:s.hidden,model:s.dataset.documentModel,text:s.textContent,accent:getComputedStyle(s).borderTopColor}})()");
   assert.equal(state.hidden,false,slug);
   assert.equal(state.model,model,slug);
   assert.equal(state.text,original,slug+' document content must not change');
   colors.push(state.accent);
   await send('Emulation.setEmulatedMedia',{media:'print'});
   assert.equal(await evaluate("getComputedStyle(document.querySelector('.ts-document-style')).display"),'none');
   assert.equal(await evaluate("getComputedStyle(document.querySelector('.ts-next')).display"),'none');
   assert.notEqual(await evaluate("getComputedStyle(document.querySelector('.print-sheet')).display"),'none');
   const result=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
   const pdf=Buffer.from(result.data,'base64');
   assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
   assert.ok(pdf.length>1000,slug+' empty PDF');
   fs.writeFileSync(path.join(out,'studio-document-'+slug+'-'+model+'.pdf'),pdf);
   pdfCount++;
   await send('Emulation.setEmulatedMedia',{media:'screen'});
  }
  assert.equal(new Set(colors).size,3,slug+' model colors');
  if(['gerar-orcamento','gerar-recibo','criar-proposta-comercial'].includes(slug)){
   await evaluate("(()=>{for(const [id,value] of [['ts-commercial-reference','2026/017 & revisão'],['ts-commercial-issuer-id','Empresa <teste>']]){const n=document.getElementById(id);n.value=value;n.dispatchEvent(new Event('input',{bubbles:true}));}})()");
   assert.equal(await evaluate("document.getElementById('ts-commercial-download').hidden"),true,slug+' no stale export');
   await until(()=>evaluate("!document.getElementById('ts-commercial-download').hidden && document.querySelector('.ts-commercial-identity').textContent.includes('2026/017 & revisão')"),slug+' reference in live preview');
   const expectedText=await evaluate("document.querySelector('.print-sheet').textContent");
   const dest=path.join(downloads,slug+'.html');fs.rmSync(dest,{force:true});
   await evaluate("document.getElementById('ts-commercial-download').click()");
   await until(()=>fs.existsSync(dest)&&fs.statSync(dest).size>100,slug+' actual standalone HTML download');
   const html=fs.readFileSync(dest,'utf8');
   assert.match(html,/2026\/017 &amp; revisão/);assert.match(html,/Empresa &lt;teste&gt;/);
   const exported=await evaluate("(()=>{const d=new DOMParser().parseFromString("+JSON.stringify(html)+",'text/html');const s=d.querySelector('.print-sheet');return {text:s.textContent,model:s.dataset.documentModel,scripts:d.querySelectorAll('script').length,remote:d.querySelectorAll('link,iframe,script').length};})()");
   assert.deepEqual(exported,{text:expectedText,model:'navy',scripts:0,remote:0},slug+' standalone content fidelity');
   await evaluate("(()=>{const n=document.getElementById('ts-commercial-reference');n.value='';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
   assert.equal(await evaluate("document.getElementById('ts-commercial-download').hidden"),true);
   await until(()=>evaluate("!document.getElementById('ts-commercial-download').hidden&&!document.querySelector('.ts-commercial-identity').textContent.includes('2026/017')"),slug+' cleared reference');
  }

  await send('Emulation.setDeviceMetricsOverride',{width:360,height:950,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),slug+' document overflow');
  await evaluate("(()=>{const i=document.querySelector('#tool-workspace form input');i.value+=' editado';i.dispatchEvent(new Event('input',{bubbles:true}));})()");
  assert.equal(await evaluate("document.querySelector('.print-sheet').hidden"),true,slug+' stale preview');
  await until(()=>evaluate("!document.querySelector('.print-sheet').hidden && document.querySelector('.print-sheet').textContent.includes('editado')"),'Updated automatic document preview '+slug);
 }
 assert.equal(pdfCount,15);
 // Explicit cross-tool reuse: never auto-populate or store customer/identifier fields.
 const profileKey='tamao.studio.commercial.issuer.v1';
 await navigate(origin+'/ferramentas/gerar-orcamento/');
 await until(()=>evaluate("!!document.getElementById('ts-commercial-save-issuer')"),'Issuer profile available');
 await evaluate("localStorage.removeItem("+JSON.stringify(profileKey)+");");
 assert.equal(await evaluate("document.getElementById('quote-issuer').value"),'');
 await evaluate("(()=>{document.getElementById('quote-issuer').value='Empresa de teste';document.getElementById('quote-client').value='Cliente privado';document.getElementById('ts-commercial-issuer-id').value='Identificador privado';document.getElementById('ts-commercial-save-issuer').click();})()");
 assert.deepEqual(await evaluate("JSON.parse(localStorage.getItem("+JSON.stringify(profileKey)+"))"),{version:1,name:'Empresa de teste'});
 for(const [slug,issuer] of [['criar-proposta-comercial','proposal-issuer'],['gerar-recibo','receipt-recipient']]){
  await navigate(origin+'/ferramentas/'+slug+'/');
  await until(()=>evaluate("!!document.getElementById('ts-commercial-use-issuer')"),'Issuer reuse '+slug);
  assert.equal(await evaluate("document.getElementById("+JSON.stringify(issuer)+").value"),'',slug+' no automatic insertion');
  await evaluate("document.getElementById('ts-commercial-use-issuer').click()");
  assert.equal(await evaluate("document.getElementById("+JSON.stringify(issuer)+").value"),'Empresa de teste');
  assert.equal(await evaluate("document.getElementById('ts-commercial-issuer-id').value"),'');
 }
 await evaluate("document.getElementById('ts-commercial-forget-issuer').click()");
 assert.equal(await evaluate("localStorage.getItem("+JSON.stringify(profileKey)+")"),null);
 assert.equal(await evaluate("document.getElementById('receipt-recipient').value"),'Empresa de teste','delete storage does not change current document');
 await navigate(origin+'/ferramentas/gerar-orcamento/');
 await until(()=>evaluate("!!document.getElementById('ts-commercial-use-issuer')"),'Issuer removal propagated');
 assert.equal(await evaluate("document.getElementById('ts-commercial-use-issuer').disabled"),true);
 console.log('STUDIO_COMMERCIAL_PROFILE_OK: opt-in name reuse across three tools, no customer or identifier persistence, deletion');

 console.log('STUDIO_COMMERCIAL_DOCUMENT_EXPORT_OK: three actual HTML files, exact preview content, reference, issuer, selected model and stale-export protection');
 for(const width of [360,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  for(const [slug,prefix,expected] of [
   ['calcular-churrasco','barbecue','4,2 kg'],['calcular-combustivel','fuel','125,00'],['calcular-consumo-energia-eletrica','energy','85,50'],['calcular-consumo-gas','gas','26 dias'],['calcular-custo-por-quilometro','kmcost','0,80'],['calcular-desconto','discount','102,00'],['calcular-margem-lucro','margin','20%'],['calcular-preco-venda','price','100,00'],['calcular-quantidade-revestimento','materials','44 unidades'],['converter-unidades','unit','1.500 m']
  ]){
   await navigate(origin+'/ferramentas/'+slug+'/');
   await until(()=>evaluate("!!document.querySelector('.ts-calc-workspace')"),'Calculator mounted '+slug);
   assert.ok(await evaluate("document.querySelector('.ts-calc-empty').getBoundingClientRect().height>0"),slug+' initial result panel');
   await evaluate("document.getElementById('load-example').click()");
   const resultId=JSON.stringify(prefix+'-result');
   await until(()=>evaluate("document.getElementById("+resultId+").value.includes("+JSON.stringify(expected)+")"),'Live calculation '+slug);
   assert.ok(await evaluate("document.querySelector('.ts-calc-empty').hidden && document.querySelector('.ts-calc-result .tool-message').textContent.length>0"),slug+' explanation');
   assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),slug+' result overflow');
   await evaluate("(()=>{const n=document.querySelector('.ts-calc-fields input');n.value='invalid';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
   assert.equal(await evaluate("document.getElementById("+resultId+").value"),'',slug+' stale value cleared');
   await until(()=>evaluate("document.querySelector('.ts-calc-result .tool-message').dataset.error==='true'"),'Invalid input reported '+slug);
   await evaluate("document.getElementById('load-example').click()");
   await until(()=>evaluate("document.getElementById("+resultId+").value.includes("+JSON.stringify(expected)+")"),'Calculator recovered '+slug);
   if(prefix==='gas'){
    await evaluate("document.getElementById('gas-meter-example').click()");
    await until(()=>evaluate("document.getElementById('gas-result').value==='12,5 m³ · R$ 68,75'"),'Gas meter with optional tariff');
    assert.ok(await evaluate("document.getElementById('gas-stock').disabled&&document.documentElement.scrollWidth<=innerWidth+1"),'Gas units kept separate');
    await evaluate("(()=>{const n=document.getElementById('gas-current');n.value='100';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
    assert.equal(await evaluate("document.getElementById('gas-result').value"),'');
    await until(()=>evaluate("document.querySelector('.ts-calc-result .tool-message').dataset.error==='true'"),'Reversed meter readings');
    await evaluate("document.getElementById('load-example').click()");
    await until(()=>evaluate("document.getElementById('gas-previous').disabled&&document.getElementById('gas-result').value==='26 dias'"),'Cylinder example restores kilograms');
   }
   if(prefix==='energy'||prefix==='barbecue'){
    const daily=prefix==='energy';
    const group=daily?'kwh':'barbecue',id=daily?'kwh-period':'barbecue-mode';
    const expectedTotal=daily?'855,00':'3,6 kg';
    const fill=daily?{period:'day',usage:'30',tariff:'0,95',days:'30'}:{mode:'two',people:'8',grams:'350',people2:'4',grams2:'200'};
    await evaluate("(()=>{for(const [k,v] of Object.entries("+JSON.stringify(fill)+")){const n=document.getElementById('"+group+"-'+k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}})()");
    await until(()=>evaluate("document.getElementById('"+group+"-result').value.endsWith("+JSON.stringify(expectedTotal)+")"),'Extra fields '+group);
    assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),'Extra fields fit '+group);
    if(daily){
     await evaluate("document.querySelector('#kwh-workspace .button-outline').click()");
     assert.ok(await evaluate("document.getElementById('kwh-days').disabled&&document.getElementById('kwh-result').value===''"));
    }else{
     await evaluate("document.getElementById('load-example').click()");
     await until(()=>evaluate("document.getElementById('barbecue-grams2').disabled&&document.getElementById('barbecue-result').value==='4,2 kg'"),'Reset group example');
    }
    assert.equal(await evaluate("document.getElementById('"+id+"').selectedIndex"),0);
   }
   if(prefix==='energy'){
    for(const [units,rate,total] of [['54','0,95','51,30'],['0.4','0.987654','0,40'],['0','0,95','0,00'],['1','0,005','0,01'],['900','0.95','855,00']]){
     await evaluate("(()=>{for(const [k,v] of Object.entries("+JSON.stringify({usage:units,tariff:rate})+")){const e=document.getElementById('kwh-'+k);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}})()");
     await until(()=>evaluate("document.getElementById('kwh-result').value.endsWith("+JSON.stringify(total)+")"),'Metered kWh '+units);
    }
    await evaluate("(()=>{const e=document.getElementById('kwh-usage');e.value='-1';e.dispatchEvent(new Event('input',{bubbles:true}));})()");
    assert.equal(await evaluate("document.getElementById('kwh-result').value"),'');
    await until(()=>evaluate("document.querySelector('#kwh-workspace .tool-message').dataset.error==='true'"),'Reject negative consumption');
    assert.ok(await evaluate("document.getElementById('energy-result').value.includes('85,50')"),'Appliance result remains independent');
    assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),'Metered energy overflow');
    await evaluate("document.getElementById('energy-tariff').value='0,80';document.querySelector('[data-energy-example=\"60/4\"]').click()");
    await until(()=>evaluate("document.getElementById('energy-result').value.endsWith('5,76')"),'Table preserves personal tariff');
    assert.equal(await evaluate("document.getElementById('energy-tariff').value"),'0,80');
   }
  }
 }
 console.log('STUDIO_CALCULATOR_WORKSPACE_OK: ten live calculators, verified values, invalid input and recovery at two widths');
 await testCollection({origin,navigate,evaluate,viewport:width=>send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600})});
 await testCollectionFiles({origin,navigate,evaluate,downloads,PNG});
 console.log('STUDIO_DOCUMENT_MODELS_PDF_OK: five tools, three visual models, 15 real Chromium PDFs; content invariant, print isolation, edit invalidation');

 for(const width of [360,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<600});
  await navigate(origin+'/ferramentas/calcular-preco-venda/');
  await evaluate("(()=>{const f=document.querySelector('#ts-advanced-price form');for(const [k,v] of Object.entries({cost:'80',overhead:'10',fixedFee:'2',fee:'5',margin:'20',discount:'10'}))f.elements.namedItem(k).value=v;f.requestSubmit();})()");
  const state=await evaluate("(()=>{const e=document.querySelector('[data-ap-result]');return {hidden:e.hidden,values:Object.fromEntries([...e.querySelectorAll('[data-ap-value]')].map(x=>[x.dataset.apValue,x.textContent])),width:innerWidth,scroll:document.documentElement.scrollWidth}})()");
  assert.equal(state.hidden,false);
  assert.match(state.values.list,/136,32/);
  assert.match(state.values.sale,/122,68/);
  assert.match(state.values.variableFee,/6,14/);
  assert.match(state.values.profit,/24,54/);
  assert.ok(state.scroll<=state.width+1);
  await evaluate("(()=>{const f=document.querySelector('#ts-advanced-price form');f.elements.namedItem('margin').value='99';f.elements.namedItem('margin').dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit();})()");
  assert.equal(await evaluate("document.querySelector('[data-ap-result]').hidden"),true);
 }
 console.log('STUDIO_ADVANCED_PRICE_BROWSER_OK: exact scenario, invalidation, rejection and responsive widths');


 assert.ok(requests.every(url=>url.startsWith(origin+'/')||url.startsWith('blob:'+origin+'/')||url.startsWith('data:')),JSON.stringify(requests));
 assert.ok(requests.every(url=>!url.includes(encodeURIComponent(payloads[1]))));
 console.log('STUDIO_REAL_CHROME_QR_PNG_OK: 320/390/1280; actual downloads independently decoded; exact UTF-8; no external requests');
}finally{ws.close();await fetch(debug+'/json/close/'+tab.id).catch(()=>{});fs.rmSync(downloads,{recursive:true,force:true});}
