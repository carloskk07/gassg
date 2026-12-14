// Synthetic Admin session on an ephemeral loopback server. No production credentials.
import os from 'node:os';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {writeStudioMoneyAssets} from '../scripts/build-studio-money-v1.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-money-admin-'));
const boot=writeStudioMoneyAssets(path.join(dir,'js'));
const admin=`
globalThis.CHAMA_PORTAL_ROLE='admin';
const adminReady=()=>true,adminFinanceWorkspaceCurrent=()=>'summary',adminRoleCanSection=()=>true;
const adminRuntime={session:{user:{id:'11111111-1111-4111-8111-111111111111',is_anonymous:false,email_confirmed_at:'2026-12-01T00:00:00Z'}},data:{currentAdmin:{admin_role:'superadmin'},commercialPolicy:{active:true,policy_version:1,variable_cost_bps:75,minimum_contribution_bps:250,direct_referral_bps:200}},refreshSeq:1,section:'finance'};
function adminStudioPremiumActor(){
 const id=adminRuntime.session?.user?.id,role=adminRuntime.data?.currentAdmin?.admin_role;
 return adminReady()&&adminRuntime.section==='finance'&&adminFinanceWorkspaceCurrent()==='summary'&&
  ['finance','superadmin'].includes(role)&&adminRoleCanSection('finance',role)&&
  typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id)?{id,role,epoch:adminRuntime.refreshSeq}:null;
}
function adminFinancePixTariff(cents){
 if(!Number.isSafeInteger(cents)||cents<1||cents>1000000000)return null;
 const rateBps=99,feeCents=Math.ceil(cents*rateBps/10000);
 return {grossCents:cents,rateBps,feeCents,netCents:cents-feeCents,
  estimate:true};
}
`;
const mock=`
 globalThis.sellerCalls=0;
 globalThis.adminInvoke=async req=>{
  if(req.action!=='clube-coupon-commercial-status'||Object.keys(req).length!==1)throw Error('unexpected request');
  sellerCalls++;
  if(globalThis.waitForSeller)await new Promise(ok=>globalThis.returnSeller=ok);
  return {ok:true,source:'clube_commercial_release_status_v1_819',packageKey:'all_products_3x5_sponsor',enabled:true,
   seller:{name:'Oficina Demonstração',supportEmail:'teste@example.invalid',taxDocument:'DOCUMENT-SENTINEL',address:'ADDRESS-SENTINEL'},providerSeller:{name:'PROVIDER-SENTINEL'}};
 };
`;
const html='<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><meta charset="utf-8"><body style="background:#f5f3ef"><main class="admin-main"></main><script>'+admin+mock+boot+';globalThis.tamaoStudioMoneySync(document.body)</script></body></html>';
const server=createServer((req,res)=>{const url=new URL(req.url,'http://localhost');if(url.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
const file=path.resolve(dir,'.'+url.pathname);if(!file.startsWith(dir+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/javascript; charset=utf-8');fs.createReadStream(file).pipe(res);});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.STUDIO_TEST_BROWSER||undefined,headless:true,args:['--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check']});
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:840},acceptDownloads:true});page.setDefaultTimeout(12000);
  const failures=[];page.on('pageerror',e=>failures.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin))failures.push(r.url().slice(0,30));});
  await page.goto(origin);
  const btn=t=>page.getByRole('button',{name:t,exact:true});
  await page.locator('button.secondary').click();await page.locator('article').first().waitFor();
  const field=n=>page.locator('[name="'+n+'"]');
  assert.equal(await field('providerBps').inputValue(),'0,99');assert.equal(await field('minimum').inputValue(),'2,50');
  assert.equal(await field('extra').inputValue(),'0,75');assert.equal(await field('inviterBps').inputValue(),'2,00');
  assert.equal(await field('taxBps').inputValue(),'');
  await page.getByText(/Limite estimado para a soma/).first().waitFor();
  const download=async label=>{const [file]=await Promise.all([page.waitForEvent('download'),btn(label).click()]);return fs.readFileSync(await file.path(),'utf8');};
  const upload=async value=>page.locator('input[type=file]').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(value)});
  const panel=page.locator('summary').nth(2);
  await panel.click();
  assert.equal(await page.evaluate(()=>sellerCalls),0);
  await field('seller').fill('Nome já definido');
  await btn('Usar cadastro do Clube').click();
  await page.getByText(/Campos em branco preenchidos/).waitFor();
  assert.equal(await field('seller').inputValue(),'Nome já definido');
  assert.equal(await field('support').inputValue(),'teste@example.invalid');
  await field('seller').fill('');
  await btn('Usar cadastro do Clube').click();
  assert.equal(await field('seller').inputValue(),'Oficina Demonstração');
  await btn('Revisar ofertas').click();
  await page.getByText(/Falta preencher.*tributária.*estorno/).waitFor();
  const draft=await download('Salvar rascunho');
  assert.doesNotMatch(draft,/SENTINEL/);
  assert.equal(JSON.parse(draft).fields.taxBps,'');
  assert.equal(JSON.parse(draft).fields.refundBps,'');
  await field('seller').fill('Modificação temporária');
  await upload(draft);await page.getByText(/Rascunho carregado/).waitFor();
  assert.equal(await field('seller').inputValue(),'Oficina Demonstração');
  await panel.click();
  await page.locator('summary').first().click();
  await field('taxBps').fill('3,25');await field('refundBps').fill('1,00');
  await page.locator('summary').first().click();
  await field('search').fill('protese');
  assert.equal(await page.locator('article').count(),2);
  await btn('Selecionar resultados').click();
  await page.locator('summary').nth(1).click();
  await field('two').fill('5');await field('five').fill('10');
  assert.match(await page.locator('details').nth(1).innerText(),/8,36/);
  const csv=await download('Baixar tabela CSV');assert.equal(csv.trim().split('\n').length,219);
  const plan=await download('Salvar plano');const data=JSON.parse(plan);
  assert.equal(data.selected.length,2);assert.ok(data.costs.percentage);
  await btn('Limpar seleção').click();
  await upload('{"schema":"foo"}');await page.getByText(/Arquivo incompatível/).waitFor();
  await upload(plan);await page.getByText(/Plano carregado/).waitFor();
  assert.equal(await field('seller').inputValue(),'');
  await page.locator('summary').nth(1).click();
  await field('search').fill('');
  await btn('Selecionar resultados').click();
  await panel.click();
  await btn('Usar cadastro do Clube').click();
  await field('policyVersion').fill('p1');
  await field('termsVersion').fill('t1');
  await btn('Usar instruções de entrega').click();
  assert.match(await field('delivery').inputValue(),/Minhas criações/);
  await field('delivery').fill('Entrega conferida apenas em teste.');
  await field('privacy').fill('Armazenamento privado de teste.');
  await field('cancellation').fill('Regra de teste sem efeito real.');
  await btn('Revisar ofertas').click();
  await page.getByText(/218 ofertas para conferência/).waitFor();
  assert.equal(await page.locator('details').nth(2).locator('option').count(),218);
  const prv=page.locator('pre');const a=await prv.textContent();assert.ok(a.includes('Oficina Demonstração'));
  await page.locator('details').nth(2).locator('select').selectOption({index:217});
  assert.notEqual(await prv.textContent(),a);
  const reviewed=await download('Baixar revisão');
  assert.doesNotMatch(reviewed,/SENTINEL|INSERT INTO|ofertas.sql/i);
  assert.equal(JSON.parse(reviewed).plan.selected.length,218);
  await field('delivery').fill('Segunda edição privada.');
  assert.equal(await btn('Baixar revisão').count(),0);
  await upload(reviewed.replace('Oficina Demonstração','Alteração na identidade'));await page.getByText(/Arquivo incompatível/).waitFor();
  assert.equal(await field('delivery').inputValue(),'Segunda edição privada.');
  await upload(reviewed);await page.getByText(/Revisão conferida/).waitFor();
  assert.equal(await download('Baixar revisão'),reviewed);
  await page.getByText(/218 ofertas para conferência/).scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await btn('Limpar seleção').click();assert.equal(await btn('Baixar revisão').count(),0);
  await field('seller').fill('');
  await page.evaluate(()=>globalThis.waitForSeller=true);
  await btn('Usar cadastro do Clube').click();
  await field('seller').fill('Mantido pelo editor');
  await page.evaluate(()=>globalThis.returnSeller());
  assert.equal(await field('seller').inputValue(),'Mantido pelo editor');
  await field('seller').fill('');
  await page.evaluate(()=>globalThis.returnSeller=null);
  await btn('Usar cadastro do Clube').click();
  await page.evaluate(()=>{adminRuntime.data.currentAdmin.admin_role='finance';globalThis.tamaoStudioMoneySync(document.body);globalThis.returnSeller();});
  await page.locator('button.secondary').click();await page.locator('article').first().waitFor();
  await panel.click();assert.equal(await btn('Usar cadastro do Clube').count(),0);assert.equal(await field('seller').inputValue(),'');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.evaluate(()=>{adminRuntime.data.currentAdmin.admin_role='support';globalThis.tamaoStudioMoneySync(document.body);});
  assert.equal(await page.locator('article').count(),0);assert.equal(await page.locator('button.secondary').count(),0);
  assert.deepEqual(failures,[]);console.log('ADMIN STUDIO OK',width,'CSV plano, rascunho, cadastro, termos, revisão 218, arquivos alterados, troca de perfil e revogação');await page.close();
 }
}finally{await browser?.close();server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});}
