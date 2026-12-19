// Isolated build with one synthetic order. Intercept every browser request.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {writeStudioAccountAssets} from '../scripts/build-studio-account-assets.mjs';
import {reviewStudioOfferBatch} from '../scripts/studio-money-release-v1.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const item=MONEY_PRODUCTS[0],id='11111111-1111-4111-8111-111111111111';
const costs={providerBps:100,fixed:0,taxBps:100,refundBps:100,inviterBps:100,extra:1,suite:1,planner:1,minimum:1};
const plan={schema:'studio_prices_v1',reference:'test',costs,tiers:[],selected:[item.key],overrides:{}};
const details={seller:'Teste local',support:'test@example.invalid',delivery:'Entrega para teste.',privacy:'Privacidade de teste.',cancellation:'Cancelamento de teste.',policyVersion:'p1',termsVersion:'t1'};
const {review}=await reviewStudioOfferBatch(plan,details);
const order={id,productKey:item.key,createdAt:'2026-12-01T12:00:00Z',state:'access_active',currency:'BRL',grossCents:item.cents,durationDays:30};
const text=review.rows[0].text;
const proof={source:'studio_sector_commerce_v1',productKey:item.key,orderId:id,registeredAt:order.createdAt,text,grossCents:item.cents,digest:createHash('sha256').update(text).digest('hex')};
const src=fs.readFileSync(new URL('../js/backend.js',import.meta.url),'utf8');
const transport=src.slice(src.indexOf('let pendingPublicRequest='),src.indexOf('function liveCartItems()'));
assert.match(transport,/function publicRequestSubmit/);
const script=`
const CHAMA_BACKEND={url:'https://studio.invalid',publishableKey:'fixture'};
const prelaunchAttribution=()=>({source:'generic'}),liveIdempotency=()=>'fixture-contact-001';
let mode='ok',sent=[],active=true,session='A',wrong=false,store;
const retryAmbiguousOnce=async op=>{try{return await op()}catch(e){if(e.message==='ambiguous')return op();throw e;}};
async function chamaFetch(url,o){
 if(url!=='https://studio.invalid/functions/v1/submit-public-request')throw Error('wrong service');
 sent.push({body:JSON.parse(o.body),headers:o.headers});
 if(mode==='retry'&&sent.length===1)throw Error('ambiguous');
 if(mode==='revoke'){session='B';throw Error('ambiguous');}
 if(mode==='delayed')await new Promise(ok=>globalThis.deliver=ok);
 return new Response(JSON.stringify({ok:true,accepted:true,protocol:mode==='invalid'?'bad':'A193ABCD',replayed:sent.length>1}),{status:mode==='limited'?429:201});
}
${transport}
const currentAccount=()=>({id:'22222222-2222-4222-8222-222222222222',verified:true,sessionKey:session});
const liveInvoke=async(name,b,options)=>{
 if(name!=='studio-sector-commerce'||!options.sessionGuard())throw Error('unavailable');
 if(b.action==='history')return {source:'studio_sector_commerce_v1',orders:[${JSON.stringify(order)}],nextCursor:null};
 if(b.orderId!==${JSON.stringify(id)})throw Error('wrong order');
 if(b.action==='recover')return {source:'studio_sector_commerce_v1',state:'review'};
 if(b.action==='order-terms'){const p=${JSON.stringify(proof)};if(wrong)p.text+='edited';return p;}
 throw Error('unexpected action');
};
import('/js/studio-pro/studio-money-entry-v1.mjs').then(m=>{
 store=m.mountStudioSectorPortal(document.querySelector('main'),{enabled:true,available:()=>active,currentAccount,liveInvoke});
 if(!store.mounted)throw Error('store unavailable');
});`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-order-help-'));
let browser;
try{
 fs.mkdirSync(path.join(dir,'js'));
 fs.writeFileSync(path.join(dir,'js','bootstrap.js'),'    tamaoEnsurePublicExperienceStyles(r);');
 fs.writeFileSync(path.join(dir,'js','backend.js'),'function liveForgetAccount(){}');
 fs.writeFileSync(path.join(dir,'index.html'),'          <a class="tamao-account-entry" href="#tracking">');
 writeStudioAccountAssets(dir,{approvedPackages:review.rows});
 browser=await chromium.launch({executablePath:process.env.STUDIO_TEST_BROWSER||undefined,headless:true,args:['--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check']});
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:800},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});page.on('requestfailed',r=>console.error(r.url(),r.failure()?.errorText));page.setDefaultTimeout(9000);
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://studio.invalid'){errors.push('network');return route.abort();}
   if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!DOCTYPE html><meta name="viewport" content="width=device-width"><main></main><script>'+script+'</script>'});
   if(!/^\/js\/studio-pro\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.m?js$/.test(url.pathname)){errors.push(url.pathname);console.error(url.pathname);return route.abort();}
   return route.fulfill({body:fs.readFileSync(path.join(dir,url.pathname),'utf8'),contentType:'text/javascript; charset=utf-8'});
  });
  const btn=name=>page.getByRole('button',{name,exact:true});
  const load=async()=>{
   await page.goto('https://studio.invalid/');
   await btn('Consultar meus pedidos').click();await btn('Consultar pedido').click();
   await page.getByText('Solicitar cancelamento ou reembolso',{exact:true}).click();
   assert.equal(await page.evaluate(()=>sent.length),0);
  };
  const prepare=async()=>{
   await page.getByLabel('Seu nome').fill('Pessoa de Teste');await page.getByLabel('E-mail para resposta').fill('Comprador@example.invalid');
   await page.getByRole('checkbox',{name:/Confirmo a solicitação/}).check();
  };
  const download=async name=>{const [f]=await Promise.all([page.waitForEvent('download'),btn(name).click()]);return fs.readFileSync(await f.path(),'utf8');};
  const send=btn('Enviar solicitação de cancelamento');
  await load();
  assert.equal(await btn('Baixar condições em TXT').count(),0);
  await btn('Consultar condições aceitas').click();
  const file=await download('Baixar condições em TXT');
  assert.ok(file.includes(id)&&file.includes(proof.digest)&&file.endsWith(text));assert.doesNotMatch(file,/sessionKey/);
  await page.evaluate(()=>{wrong=true;});await btn('Consultar condições aceitas').click();
  await page.getByText(/Não foi possível conferir as condições/).waitFor();assert.equal(await btn('Baixar condições em TXT').count(),0);
  await send.click();assert.equal(await page.evaluate(()=>sent.length),0);
  await prepare();await page.evaluate(()=>{mode='retry';});await send.click();
  await page.getByText(/Protocolo A193ABCD/).waitFor();
  const calls=await page.evaluate(()=>sent);
  assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].body.requestKind,'support');
  assert.equal(calls[0].body.contactValue,'comprador@example.invalid');
  assert.ok(calls[0].body.message.includes(id));assert.equal(calls[0].body.acknowledged,true);
  assert.match(calls[0].headers['Idempotency-Key'],/^studio-[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(calls),/Authorization|sessionKey|22222222|terms_body|approval_sha256|access_token/);
  const receipt=await download('Baixar protocolo');assert.ok(receipt.includes('A193ABCD')&&receipt.includes(id));assert.doesNotMatch(receipt,/example.invalid|Pessoa de Teste/);
  assert.equal(await send.count(),0);
  await load();await prepare();await page.evaluate(()=>{mode='invalid';});await send.click();
  await page.getByText(/não foi possível confirmar o protocolo/).waitFor();assert.equal(await btn('Baixar protocolo').count(),0);
  assert.deepEqual((await page.evaluate(()=>sent))[0],calls[0]);
  await page.evaluate(()=>{mode='limited';});await send.click();await page.getByText(/Limite de envios/).waitFor();
  await load();await prepare();await page.evaluate(()=>{mode='revoke';});await send.click();
  await page.waitForFunction(()=>session==='B');assert.equal(await page.evaluate(()=>sent.length),1);
  await page.evaluate(()=>store.refresh());assert.equal(await send.count(),0);
  await load();await prepare();await page.evaluate(()=>{mode='delayed';});await send.click();await page.waitForFunction(()=>!!globalThis.deliver);
  await page.evaluate(()=>{session='B';store.refresh();globalThis.deliver();});
  assert.equal(await btn('Baixar protocolo').count(),0);assert.equal(await page.locator('main').innerText(),'');
  await page.evaluate(async()=>{mode='ok';await publicRequestSubmit({requestKind:'general',message:'Apenas teste local'});});
  const generic=await page.evaluate(()=>sent.at(-1));
  assert.equal(generic.body.attribution.source,'generic');assert.equal(generic.headers['Idempotency-Key'],'fixture-contact-001');
  assert.deepEqual(errors,[]);await page.close();
  console.log('STUDIO_HELP_OK',width,'termos, consentimento, protocolo, repetição e troca de conta');
 }
}finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
