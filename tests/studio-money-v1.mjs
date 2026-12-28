import assert from 'node:assert/strict';
import {inspectItems,invalidCostFields,operationLines,bestWholeDiscount,itemCheckCsv} from '../scripts/studio-money-check-v1.mjs';
import {invalidTermFields} from '../scripts/studio-money-review-v1.mjs';
import {orderHelpRequest} from '../scripts/studio-order-help-v1.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readStudioDraft,createStudioReviewFile,readStudioReviewFile,reserveBound} from '../scripts/studio-money-review-v1.mjs';
import fs from 'node:fs';
import './studio-offline-v1.mjs';
import {writeStudioToolPages} from '../scripts/build-studio-tool-pages.mjs';
import {writeStudioShowcase} from '../scripts/build-studio-showcase-v1.mjs';
import {studioStoreIndex,releasedStudioTerms,publicStudioStoreIndex,studioProductOnQualityHold} from '../scripts/build-studio-store-index-v1.mjs';
import {writeStudioAccountAssets} from '../scripts/build-studio-account-assets.mjs';
import path from 'node:path';
import os from 'node:os';
import {MONEY_PRODUCTS as catalog} from '../scripts/studio-money-catalog-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from '../scripts/studio-specialized-kits-candidate-v1.mjs';
import {financeReference,estimate,quoteBundle,reportCsv,costsFromFields,validatePlan,toHundredths} from '../scripts/studio-money-v1.mjs';
import {reviewStudioOfferBatch,exportReviewedStudioBatch} from '../scripts/studio-money-release-v1.mjs';
import {writeStudioMoneyAssets} from '../scripts/build-studio-money-v1.mjs';
import {createStudioSectorApprovedCatalog} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';
import {createStudioSectorCommercialAdapter} from '../supabase/functions/_shared/studio-sector-commercial-adapter-candidate-v1.mjs';
import {createStudioSectorCommerceHandler} from '../supabase/functions/_shared/studio-sector-commerce-api-candidate-v1.mjs';

assert.equal(catalog.length,218);
const heldCatalog=catalog.filter(p=>studioProductOnQualityHold(p.key)),publicCatalog=catalog.filter(p=>!studioProductOnQualityHold(p.key));
assert.equal(heldCatalog.length,11);assert.equal(publicCatalog.length,207);
assert.equal(catalog.filter(p=>p.kind!=='extra'&&p.delivery==='server').length,100);
assert.equal(catalog.filter(p=>p.kind==='extra'&&p.delivery==='server').length,118);
assert.equal(catalog.filter(p=>p.delivery==='pending').length,0);
for(const [cents,n] of [[190,20],[290,69],[390,28],[490,1]])assert.equal(catalog.filter(p=>p.kind==='extra'&&p.cents===cents).length,n);
for(const n of ['-1','1.055','NaN','1e2','',null,0,'1,234','90000000','1,2.3'])assert.throws(()=>toHundredths(n));
assert.equal(toHundredths('1,90'),190);
const fields={providerBps:'0,99',fixed:'0,01',taxBps:'3,45',refundBps:'1,50',inviterBps:'2,50',minimum:'0,01',extra:'0,03',planner:'0,06',suite:'0,12'};
for(const patch of [{inviterBps:'0'},{inviterBps:'5,01'},{fixed:''},{minimum:'0,00'},{taxBps:'101'}])assert.throws(()=>costsFromFields({...fields,...patch}));
const costs=costsFromFields(fields);
const model=catalog.find(p=>p.kind==='planner'),prices=estimate(model,costs);
const general={policy_version:1,active:true,variable_cost_bps:75,minimum_contribution_bps:250,direct_referral_bps:200};
assert.deepEqual(financeReference(null,{...general,active:false},null),{});
assert.deepEqual(financeReference({estimate:true,grossCents:10000,feeCents:99,rateBps:99},general,null),{providerBps:99,fixed:0,policy:1,variable:75,minimum:250,inviterBps:200});
assert.equal(financeReference(null,general,{configured:true,termsApproved:false,inviterBps:300}).inviterBps,200);
assert.equal(financeReference(null,general,{configured:true,termsApproved:true,inviterBps:300}).inviterBps,300);
const rated=costsFromFields({...fields,minimum:'2,50',planner:'0,75'},true);
assert.equal(estimate(model,rated).variableCents,3);
assert.equal(estimate(model,rated,{[model.key]:2}).variableCents,2);
assert.equal(quoteBundle(catalog,[model.key],rated).lines[0].variableCents,3);
assert.throws(()=>costsFromFields({...fields,planner:'100,01'},true));
assert.deepEqual([prices.providerCents,prices.netCents,prices.reserveTaxCents,prices.reserveRefundCents,prices.commissionCents,prices.poolMicrocents,prices.contributionMicrocents],[4,286,11,5,7,28600000,228400000]);
assert.equal(estimate(model,costs,{[model.key]:290}).passes,false);
assert.equal(estimate(model,{...costs,fixed:500}).state,'fee');
assert.equal(reportCsv(catalog,costs).trim().split('\r\n').length,219);
const tiers=[{from:2,bps:250},{from:5,bps:600}];
for(let count=1;count<=catalog.length;count++){
 const keys=catalog.slice(0,count).map(p=>p.key),q=quoteBundle(catalog,keys,costs,{},tiers);
 assert.equal(q.chargeAllowed,false);
 assert.equal(q.discountBps,count>=5?600:count>=2?250:0);
 assert.equal(q.lines.reduce((s,l)=>s+l.discountCents,0),q.discount);
 assert.equal(q.lines.reduce((s,l)=>s+l.providerCents,0),q.provider);
 assert.equal(q.lines.reduce((s,l)=>s+l.grossCents,0),q.total);
 assert.equal(q.total+q.discount,q.subtotal);
 assert.deepEqual(quoteBundle(catalog,[...keys].reverse(),costs,{},tiers),q);
}
const selected=catalog.filter(p=>p.delivery==='server').map(p=>p.key);
const plan={schema:'studio_prices_v1',reference:'fixture-only',costs,overrides:{},selected,tiers};
for(const patch of [{selected:[model.key,model.key]},{selected:['unknown']},{extra:true},{overrides:{unknown:1}},{costs:{...costs,fixed:-1}},{tiers:[{from:5,bps:10000}]}]) assert.throws(()=>validatePlan({...plan,...patch},catalog));
const details={seller:"Oficina d'Exemplo",support:'teste@example.invalid',delivery:'Entrega de teste conferida.',privacy:'Armazenamento privado de teste.',cancellation:'Regra de teste sem efeitos reais.',policyVersion:'p1',termsVersion:'t1'};
const review=await reviewStudioOfferBatch(plan,details);
assert.equal(review.review.rows.length,218);
// Incomplete input stays local, blanks are distinct from zero and the bound
// deducts the actual minimum and rounds down only at the final cent.
const blank={...fields,taxBps:'',refundBps:''};
const draft={schema:'studio_preparo_v1',mode:'cash',fields:blank,two:'',five:'',reference:'',overrides:{},selected,details:{...details,privacy:''}};
assert.deepEqual(readStudioDraft(draft,catalog),draft);
assert.throws(()=>costsFromFields(readStudioDraft(draft,catalog).fields));
assert.equal(reserveBound(model,blank,false),243);
assert.equal(reserveBound(model,{...blank,minimum:'2,50',planner:'0,75'},true),239);
assert.equal(reserveBound(model,blank,false,{[model.key]:250}),-1);
assert.equal(reserveBound(model,{...blank,fixed:'5'},false),null);
for(const patch of [{selected:['other']},{selected:[model.key,model.key]},{overrides:{other:1}},
  {details:{...details,extra:'unexpected'}},{fields:{...blank,taxBps:'1e2'}},{extra:'unexpected'}]){
  assert.throws(()=>readStudioDraft({...draft,...patch},catalog));
}
const prepared=await createStudioReviewFile(plan,details,catalog);
assert.deepEqual(prepared.result,review);
assert.deepEqual(await readStudioReviewFile(JSON.parse(JSON.stringify(prepared.file)),catalog),prepared);
for(const patch of [{plan:{...plan,tiers:[{from:2,bps:200},tiers[1]]}},{details:{...details,support:'alterado@example.invalid'}},
  {plan:{...plan,selected:selected.slice(1)}},{plan:{...plan,overrides:{[model.key]:2}}},{digest:'0'.repeat(64)},
  {checksum:'0'.repeat(64)},{extra:true}]){
  await assert.rejects(readStudioReviewFile({...prepared.file,...patch},catalog));
}
await assert.rejects(readStudioReviewFile(prepared.file,catalog.map(p=>p===model?{...p,cents:p.cents+1}:p)),/CHANGED/);
await assert.rejects(createStudioReviewFile(plan,draft.details,catalog),/INCOMPLETE/);
await assert.rejects(createStudioReviewFile({...plan,selected:[]},details,catalog),/EVIDENCE/);
await assert.rejects(createStudioReviewFile({...plan,overrides:{[model.key]:900}},details,catalog),/MARGIN/);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-review-'));
try{
 const cli=fileURLToPath(new URL('../scripts/studio-money-release-v1.mjs',import.meta.url));
 const input=path.join(tmp,'tamao-revisao.json'),out=path.join(tmp,'inspecao');
 fs.writeFileSync(input,JSON.stringify(prepared.file));
 execFileSync(process.execPath,[cli,'--revisao',input,out]);
 assert.deepEqual(fs.readdirSync(out),['revisao.json']);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'revisao.json'),'utf8')),review);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
assert.equal(review.salesEnabled,false);
await assert.rejects(exportReviewedStudioBatch(plan,{...details,delivery:'Texto alterado.'},review.digest),/CHANGED/);
assert.equal((await reviewStudioOfferBatch({...plan,selected:[catalog[0].key]},details)).review.rows.length,1);
await assert.rejects(reviewStudioOfferBatch({...plan,selected:['studio_micro_unknown']},details));
await assert.rejects(reviewStudioOfferBatch({...plan,reference:''},details),/EVIDENCE/);
await assert.rejects(reviewStudioOfferBatch({...plan,overrides:{[model.key]:900}},details),/MARGIN/);
await assert.rejects(reviewStudioOfferBatch(plan,{...details,termsVersion:"x'; --"}),/VERSION/);
const batch=await exportReviewedStudioBatch(plan,details,review.digest);
assert.equal(releasedStudioTerms({TAMAO_STUDIO_PAID_PACKAGES:'0'}),null);
const published=releasedStudioTerms({});
assert.equal(studioStoreIndex(published).length,218);
assert.equal(publicStudioStoreIndex(published).length,207);
assert.equal(releasedStudioTerms({TAMAO_STUDIO_PAID_PACKAGES:'1'}),published);
assert.throws(()=>releasedStudioTerms({TAMAO_STUDIO_PAID_PACKAGES:'yes'}),/RELEASE_REQUIRED/);
for(const {offer,sha256} of published){
 assert.equal(offer.grossCents,catalog.find(p=>p.key===offer.productKey).cents);
 assert.match(sha256,/^[a-f0-9]{64}$/);
 assert.ok(Object.isFrozen(offer));
}
assert.equal(studioStoreIndex(batch.manifest).length,218);
const release=new Map(studioStoreIndex(batch.manifest).map(p=>[p.key,p]));
const checkedRows=new Map(batch.manifest.map(r=>[r.offer.productKey,r]));
const inspected=inspectItems(catalog,costs,{},release,checkedRows);
assert.equal(inspected.length,218);
assert.ok(inspected.every(r=>r.eligible&&r.gap===0&&r.publication==='matched'));
assert.ok(inspectItems(catalog,null,{},new Map(),new Map()).every(r=>!r.eligible&&r.gap===null&&r.publication==='absent'));
assert.ok(inspectItems(catalog,costs,{},release,new Map()).every(r=>r.publication==='published'));
const change=new Map(release);change.set(model.key,{...release.get(model.key),digest:'0'.repeat(64)});
const discrepant=inspectItems([model],costs,{[model.key]:250},change,checkedRows)[0];
assert.equal(discrepant.publication,'different');assert.equal(discrepant.gap,17);assert.equal(discrepant.eligible,false);
assert.equal(inspectItems([model],costs,{[model.key]:234},release,checkedRows)[0].gap,1);
assert.equal(inspectItems([model],rated,{},release,new Map())[0].min,8);
assert.equal(inspectItems([model],{...costs,fixed:500},{},release,new Map())[0].gap,null);
assert.equal(itemCheckCsv(inspected,new Set(selected)).trim().split('\r\n').length,219);
assert.doesNotMatch(itemCheckCsv(inspected,new Set(selected)),/example\.invalid|fixture-only|Oficina d'Exemplo|registeredAt/);
assert.deepEqual(invalidCostFields(blank,false),['taxBps','refundBps']);
assert.deepEqual(invalidCostFields({...fields,minimum:'0',inviterBps:'5,01',suite:'101'},true),['inviterBps','minimum','suite']);
assert.deepEqual(invalidTermFields(details),[]);
assert.deepEqual(invalidTermFields({...details,delivery:'curto',policyVersion:'a b',seller:''}),['seller','delivery','policyVersion']);
const now=Date.now();
const signal={providerAt:now,provider:'platform_verified',checkedAt:now,controls:{checkout:false,delivery:true},policy:{configured:true,inviterBps:250,termsApproved:true,accrualEnabled:false}};
const seenStatus=Object.fromEntries(operationLines(signal,200,now));
assert.equal(seenStatus['Recebedor central'],'Conferido');assert.equal(seenStatus['Cobrança'],'Desligado');
assert.match(seenStatus['Indicação do Studio'],/difere/);
for(const elapsed of [-1,300000])assert.ok(operationLines(signal,250,now+elapsed).every(x=>x[1]==='Sem confirmação recente'));
for(const size of [2,5,17,218]){
 const ids=selected.slice(0,size);
 const choice=await bestWholeDiscount(catalog,ids,costs);
 assert.ok(choice&&choice.quote.passes&&!choice.quote.chargeAllowed);
 assert.equal(choice.quote.discountBps,choice.percent*100);
 for(let n=choice.percent+1;n<=99;n++)assert.ok(!quoteBundle(catalog,ids,costs,{},[{from:2,bps:n*100}]).passes);
}
assert.equal(await bestWholeDiscount(catalog,selected.slice(0,2),costs,{[selected[0]]:1e6}),null);
assert.equal(await bestWholeDiscount(catalog,selected,costs,{},()=>false),null);
await assert.rejects(bestWholeDiscount(catalog,selected.slice(0,1),costs),/INCOMPLETE/);
await assert.rejects(bestWholeDiscount(catalog,selected,null),/INCOMPLETE/);
assert.throws(()=>studioStoreIndex([{...batch.manifest[0],text:'Alterado'}]),/CONFLICT/);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-approved-test-'));
try{
 fs.mkdirSync(path.join(dir,'js'));
 // Use the actual router for both the deferred Studio entry and email confirmation.
 fs.copyFileSync(new URL('../js/bootstrap.js',import.meta.url),path.join(dir,'js','bootstrap.js'));
 fs.writeFileSync(path.join(dir,'js','backend.js'),'function liveForgetAccount(){}');
 fs.writeFileSync(path.join(dir,'index.html'),'          <a class="tamao-account-entry" href="#tracking">');
 writeStudioAccountAssets(dir);
 assert.equal(fs.existsSync(path.join(dir,'js','studio-pro')),false);
 const selectionFile=path.join(dir,'js','studio-selection-v1.mjs');
 assert.equal(fs.existsSync(selectionFile),false);
 assert.throws(()=>writeStudioAccountAssets(dir,{proPreviewEnabled:true,approvedPackages:batch.manifest}),/PREVIEW_CONFLICT/);
 writeStudioAccountAssets(dir,{approvedPackages:batch.manifest});
 const {selectionFor}=await import(pathToFileURL(selectionFile).href);
 assert.equal(selectionFor('studio_micro_missing'),undefined);
 assert.doesNotMatch(fs.readFileSync(selectionFile,'utf8'),/example\.invalid|approval_sha256|terms_body|sessionKey|evidenceReference|\.fetch\(/);
 for(const p of heldCatalog)assert.equal(selectionFor(p.key),undefined,p.key);
 for(const p of publicCatalog){
  const selected=selectionFor(p.key);
  assert.deepEqual([selected.title,selected.kind,selected.cents],[p.title,p.kind,p.cents],p.key);
  assert.ok(selected.benefit&&selected.benefit.length>10,p.key);
  if(['calcular-porcentagem','calcular-margem-lucro','gerenciar-despesas','planejar-orcamento-familiar','controlar-receitas','controlar-metas','calcular-custo-por-quilometro','controlar-contas','calcular-ponto-equilibrio','organizar-lista-de-compras','registrar-vendas','calcular-valor-hora','comparar-embalagens'].includes(p.slug)){
   assert.ok(selected.benefit.includes('módulo fiscal'),p.key);
   assert.equal(selected.cents,['calcular-porcentagem','controlar-metas','organizar-lista-de-compras'].includes(p.slug)?190:p.slug==='registrar-vendas'?390:290);
  }
  assert.equal(p.kind==='extra'?selected.slug:selected.sector,p.kind==='extra'?p.slug:p.sector,p.key);
 }
 // Check the actual free pages, including all layout families, with closed,
 // partially approved and fully approved catalogs. Reject double decoration.
 for(const manifest of [null,[batch.manifest[0],batch.manifest[118]],batch.manifest]){
  const target=path.join(dir,'tools-'+(manifest?.length||0));
  writeStudioToolPages(target,{indexing:true});
  const active=new Set((manifest||[]).map(a=>a.offer.productKey).filter(k=>!studioProductOnQualityHold(k)));
  assert.deepEqual(writeStudioShowcase(target,manifest),{products:207,available:active.size});
  const hub=fs.readFileSync(path.join(target,'ferramentas','index.html'),'utf8');
  const contacts=fs.readFileSync(path.join(target,'ferramentas','interesse-v1.mjs'),'utf8');
  assert.equal(hub.match(/class="tp-tag"/g)?.length,107);
  assert.equal(hub.match(/ data-product="/g)?.length||0,catalog.filter(p=>p.kind==='extra'&&active.has(p.key)).length);
  assert.equal(hub.match(/class="tp-pair"/g)?.length,50);
  assert.equal(hub.match(/class="tp-go"/g)?.length,100);
  for(const p of heldCatalog){
   const retired=fs.readFileSync(path.join(target,'ferramentas',p.slug,'index.html'),'utf8');
   assert.match(retired,/data-studio-suspended="true"/);
   assert.doesNotMatch(retired,/class="tp-|\?pacote=|studio_interesse=/);
   assert.ok(!hub.includes(p.key)&&!contacts.includes(p.key),p.key+' hidden from premium discovery');
  }
  for(const p of publicCatalog){
   const page=p.kind==='extra'?fs.readFileSync(path.join(target,'ferramentas',p.slug,'index.html'),'utf8'):hub;
   const card=page.match(/<(?:details|section) id="(?:studio-)?premium" class="tp-box[\s\S]*?<\/details>/)?.[0];
   assert.ok(card&&card.includes(p.title)&&card.includes('R$ '+(p.cents/100).toFixed(2).replace('.',',')),p.key);
   assert.equal(card.includes('href="/?pacote='+p.key+'#studio"'),active.has(p.key),p.key);
   assert.equal(card.includes('studio_interesse='+p.key+'#contact"'),!active.has(p.key),p.key);
   assert.equal(contacts.includes('"'+p.key+'"'),!active.has(p.key),p.key);
   assert.doesNotMatch(card,/example\.invalid|<script|\.fetch\(|<form|sessionKey|localStorage|approval_sha256|terms_body/);
   if(p.kind==='suite')assert.ok(card.includes('id="tp-profession-query"')&&card.includes('id="tp-profession-results"'));
   if(p.kind==='extra'){
    assert.equal(card.match(/class="tp-go"/g).length,1);
    assert.ok(card.indexOf('class="tp-go"')<card.indexOf('<details id="tp-preview"'));
    assert.equal(card.includes('Comprar por R$'),active.has(p.key));
    assert.ok(card.includes('href="#usar-gratis"')&&page.includes('id="usar-gratis"'));
    assert.ok(page.includes('class="tp-return"')&&page.includes('href="#studio-premium"'));
    const after=page.match(/<aside class="tp-return"[\s\S]*?<\/aside>/)?.[0];
    assert.ok(after&&after.includes(p.title)&&after.includes('id="tp-question"'),p.key);
    assert.equal(after.includes('href="/?pacote='+p.key+'#studio"'),active.has(p.key),p.key);
    assert.equal(after.includes('studio_interesse='+p.key+'#contact"'),!active.has(p.key),p.key);
    assert.equal(hub.includes('data-product="'+p.key+'"'),active.has(p.key),p.key);
    assert.ok(after.includes('rel="nofollow noopener noreferrer" referrerpolicy="no-referrer"'));
    assert.doesNotMatch(after,/undefined|NaN|example\.invalid|https?:\/\/wa\.me|[0-9]{11}|<script|<form/);
    if(p.slug==='calcular-churrasco')for(const n of [8,12,16])assert.ok(after.includes('<td>'+n+'</td>'));
    assert.doesNotMatch(card,/undefined|NaN|https?:\/\/wa\.me|[0-9]{11}/);
    assert.ok(page.indexOf(card)<page.indexOf('id="ts-next-title"')&&card.includes('<li>'));
    assert.ok(page.includes('class="ts-trust"'));
   }
  }
  assert.ok(hub.includes('id="tp-shopping-list"')&&hub.includes('id="tp-list-total"'));
  const listKeys=[...hub.matchAll(/data-list-key="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(listKeys.sort(),catalog.filter(p=>p.kind!=='extra'&&active.has(p.key)).map(p=>p.key).sort());
  assert.ok(hub.includes('Cada compra tem seu próprio Pix e confirmação.'));
  const sectors=[...hub.matchAll(/<div class="tp-pair" data-sector="([a-z0-9-]+)">([\s\S]*?)<\/article><\/div>/g)];
  assert.equal(sectors.length,50);
  const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  for(const [,sector,body] of sectors){
   const profile=STUDIO_SPECIALIZED_KITS.find(p=>p.id===sector);
   assert.ok(profile,sector);
   assert.equal((body.match(/class="tp-package-content"/g)||[]).length,2,sector);
   for(const label of ['Planejamento em HTML','Planilha CSV','Manifesto de integridade','Kit de divulgação (ZIP)','Kit para o cliente (ZIP)','Kit de controle interno (ZIP)','Kit de operações (ZIP)','Guia HTML',profile.task,...profile.outputs])assert.ok(body.includes(escapeText(label)),sector+' '+label);
   assert.equal((body.match(/class="tp-go"/g)||[]).length,2,sector);
  }
  const contextualPages=publicCatalog.filter(p=>p.kind==='extra').map(p=>({slug:p.slug,html:fs.readFileSync(path.join(target,'ferramentas',p.slug,'index.html'),'utf8')})).map(p=>({...p,block:p.html.match(/<aside class="tp-contextual"[\s\S]*?<\/aside>/)?.[0]})).filter(p=>p.block);
  assert.equal(contextualPages.length,60);
  const knownSectors=new Set(catalog.filter(p=>p.kind==='suite').map(p=>p.sector));
  for(const {slug,html,block} of contextualPages){
   const destinations=[...block.matchAll(/href="\/ferramentas\/#premium-([a-z0-9-]+)"/g)].map(m=>m[1]);
   assert.ok(destinations.length>=1&&destinations.length<=3&&new Set(destinations).size===destinations.length,slug);
   for(const sector of destinations){assert.ok(knownSectors.has(sector),sector);assert.ok(hub.includes('data-sector="'+sector+'"'),sector);}
   assert.ok(html.indexOf('id="usar-gratis"')<html.indexOf(block)&&html.indexOf(block)<html.indexOf('id="ts-next-title"'),slug);
   assert.doesNotMatch(block,/\?pacote=|studio_interesse=|<script|<form|<input|localStorage/i);
  }
  for(const [slug,sector] of [['emitir-ordem-servico','laboratorio-protese'],['organizar-agenda','barbearia'],['criar-cardapio','restaurante'],['controlar-estoque','comercio'],['gerar-qr-code','restaurante'],['redimensionar-imagem','fotografia'],['criar-pagina','freelancer'],['gerar-link-utm','marketing'],['materiais-educativos','educacao'],['registrar-despesas-veiculo','transportadora']])assert.ok(contextualPages.find(p=>p.slug===slug)?.block.includes('#premium-'+sector),slug);
  assert.ok(!contextualPages.some(p=>p.slug==='gerar-senha'||p.slug==='calcular-idade'));
  assert.throws(()=>writeStudioShowcase(target,manifest),/LINK_TARGET/);
 }
 assert.ok(!fs.readdirSync(path.join(dir,'js','studio-pro')).some(name=>name.startsWith('studio-offline-')));
 const asset=fs.readFileSync(path.join(dir,'js','studio-pro','studio-money-entry-v1.mjs'),'utf8');
 assert.doesNotMatch(asset,/Exemplo|example\.invalid|approval_sha256|terms_body|evidenceReference/);
 for(const p of heldCatalog)assert.ok(!asset.includes(p.key),p.key+' excluded from authenticated store');
 assert.match(asset,/publicRequestSubmit/);
 assert.doesNotMatch(asset,/mountStudioBundlePanel/);
 assert.equal(fs.existsSync(path.join(dir,'js','studio-pro','studio-bundle-panel-candidate-v1.mjs')),false);
 assert.throws(()=>writeStudioAccountAssets(dir,{bundlePreviewEnabled:true}),/PREVIEW_REQUIRES_STORE/);
 assert.ok(fs.existsSync(path.join(dir,'js','studio-pro','studio-order-help-v1.mjs')));
 const portal=fs.readFileSync(path.join(dir,'js','studio-account-portal-candidate.js'),'utf8');
 assert.match(portal,/studio-money-entry-v1/);
 assert.doesNotMatch(portal,/validação interna/);
 for(const name of fs.readdirSync(path.join(dir,'js','studio-pro')).filter(n=>n.endsWith('.mjs'))){
  const js=fs.readFileSync(path.join(dir,'js','studio-pro',name),'utf8');
  for(const [,dep] of js.matchAll(/from ['"](\.\.?\/[^'"]+)['"]/g))assert.ok(fs.existsSync(path.resolve(dir,'js','studio-pro',dep)),name+' '+dep);
 }
}finally{fs.rmSync(dir,{recursive:true,force:true});}
assert.doesNotMatch(batch.sql,/Exemplo|example\.invalid|\bdelete\b|\bupdate\b|\bgrant\b|insert into public.studio_premium_orders/i);
assert.equal(new Set(batch.manifest.map(a=>a.offer.id)).size,218);
const owner='22222222-2222-4222-8222-222222222222',order='11111111-1111-4111-8111-111111111111';
const help=await orderHelpRequest(order,' Pessoa  de Teste ','Nome@EXAMPLE.invalid',true);
assert.deepEqual(help,await orderHelpRequest(order,'Pessoa de Teste','nome@example.invalid',true));
assert.notEqual(help.key,(await orderHelpRequest(owner,'Pessoa de Teste','nome@example.invalid',true)).key);
assert.equal(help.payload.requestKind,'support');assert.equal(help.payload.contactChannel,'email');
assert.match(help.key,/^studio-[a-f0-9]{64}$/);assert.ok(help.payload.message.includes(order));
assert.deepEqual(Object.keys(help.payload).sort(),['acknowledged','contactChannel','contactName','contactValue','message','requestKind']);
for(const params of [[order,'Nome','teste@example.invalid',false],[order,'Nome','invalid',true],['invalid','Nome','teste@example.invalid',true],[order,'','teste@example.invalid',true]]){
 await assert.rejects(orderHelpRequest(...params),/INVALID_CONTACT/);
}
let intents=0;
const index=new Map(batch.manifest.map(x=>[x.offer.productKey,x]));
function row({offer:o}){return {id:o.id,product_key:o.productKey,price_cents:o.grossCents,policy_version:o.policyVersion,terms_version:o.termsVersion,duration_days:o.durationDays};}
async function rpc(name,args){
 const item=index.get(args.p_product);
 if(name==='studio_sector_approved_offer_candidate_v1')return {data:[row(item)]};
 assert.equal(name,'studio_sector_intent_with_terms_candidate_v1');
 assert.equal(args.p_owner,owner);assert.equal(args.p_sha,item.sha256);
 assert.equal(args.p_gross,item.offer.grossCents);intents++;return {data:order};
}
let revoked=false;
const adapter=createStudioSectorCommercialAdapter({readEnabled:true,intentEnabled:true,rpc});
const gateway=createStudioSectorApprovedCatalog({adapter,approvals:batch.manifest,loadApproval:async id=>{
 const item=batch.manifest.find(x=>x.offer.id===id);const {id:offer_id,...rest}=row(item);
 return {...rest,offer_id,approval_sha256:item.sha256,approved_at:'2020-01-01T00:00:00Z',revoked_at:revoked?'2021-01-01T00:00:00Z':null};
}});
const handler=createStudioSectorCommerceHandler({enabled:true,authenticate:async()=>({id:owner,email:'owner@example.invalid',is_anonymous:false,email_confirmed_at:'2020-01-01T00:00:00Z'}),quota:async()=>{},ready:async()=>true,catalog:gateway});
const call=async body=>handler(new Request('https://fixture.invalid',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify(body)}));
for(const {offer:o,sha256} of batch.manifest){
 const c=await (await call({action:'catalog',productKey:o.productKey})).json();
 
 const req={action:'intent',productKey:o.productKey,offerId:o.id,policyVersion:o.policyVersion,termsVersion:o.termsVersion,requestId:crypto.randomUUID(),termsAccepted:true,grossCents:o.grossCents,durationDays:o.durationDays,approvalSha256:sha256};
 if(studioProductOnQualityHold(o.productKey)){
   assert.equal(c.offer,null);assert.equal(c.terms,null);assert.equal(c.intentAvailable,false);
   const before=intents;
   assert.equal((await call(req)).status,503);assert.equal(intents,before);
   continue;
  }
  assert.deepEqual(c.offer,o);assert.equal(c.terms.sha256,sha256);assert.equal(c.intentAvailable,true);
  assert.equal((await call({...req,grossCents:1})).status,409);
 assert.equal((await call({...req,approvalSha256:'0'.repeat(64)})).status,409);
 assert.equal((await call({...req,termsAccepted:false})).status>=400,true);
 assert.equal((await (await call(req)).json()).orderId,order);
}
// Exercise the same local matcher used by the two catalog searches, without a browser or purchase.
const finderSource=fs.readFileSync(new URL('../scripts/studio-showcase-sectors-v1.js',import.meta.url),'utf8');
const aliasSource=finderSource.match(/const jobs=\{[\s\S]*?\n   \};/)[0];
const matcher=finderSource.match(/function findSectors\(term\)\{[\s\S]*?\n   \}/)[0];
const normalizeSource=finderSource.match(/const fold=s=>[^\n]+/)[0];
const indexSource=finderSource.match(/const sectors=Array\.from\(select\.options,[^\n]+/)[0];
const stopSource=finderSource.match(/const ignore=new Set\([^\n]+/)[0];
const options=catalog.filter(p=>p.kind==='suite').map(p=>({value:p.sector,text:p.title}));
const matchSectors=new Function('select',normalizeSource+'\n'+aliasSource+'\n'+indexSource+'\n'+stopSource+'\n'+matcher+'\nreturn findSectors')({options});
for(const [query,sector] of [['barbeiro','barbearia'],['mecânico','oficina'],['técnico em prótese','laboratorio-protese'],['confeiteira','confeitaria']])assert.deepEqual(matchSectors(query).map(s=>s.option.value),[sector],query);
assert.deepEqual(matchSectors('zzzzsemcorrespondencia'),[]);
assert.deepEqual(matchSectors('quero'),[]);
assert.match(finderSource,/button\.type='button';[\s\S]*?select\.value=option\.value;choose\(\)/);
const listSource=finderSource.match(/function validListItem\(key,title,cents\)\{[\s\S]*?\n \}/)[0];
const validList=new Function(listSource+';return validListItem')();
assert.equal(validList('studio_suite_barbearia','Suíte · Barbearia Pro',590),true);
for(const args of [['studio_suite_barbearia','',590],['https://example.invalid','X',590],['studio_suite_barbearia','X',1],['studio_suite_barbearia','X',590.5]])assert.equal(validList(...args),false);
assert.match(finderSource,/basket\.has\(key\)/);
const restoreSource=finderSource.match(/function restoreComparison\(raw,approved\)\{[\s\S]*?\n \}/)[0];
const restoreComparison=new Function(restoreSource+';return restoreComparison')();
const approvedComparison=new Map([['studio_suite_barbearia',{title:'Atual',cents:590}],['studio_micro_gerar_qr_code',{title:'QR',cents:190}]]);
assert.deepEqual(restoreComparison(JSON.stringify(['studio_suite_barbearia','studio_suite_barbearia','revoked','studio_micro_gerar_qr_code',null,{},7]),approvedComparison),['studio_suite_barbearia','studio_micro_gerar_qr_code']);
for(const bad of [null,'','[','{}','null','123',JSON.stringify(Array(219).fill('studio_suite_barbearia'))])assert.deepEqual(restoreComparison(bad,approvedComparison),[]);
assert.deepEqual(restoreComparison('["studio_suite_barbearia"]',new Map()),[]);
assert.match(finderSource,/sessionStorage\.setItem\(comparisonKey,JSON\.stringify\(\[\.\.\.basket\.keys\(\)\]\)\)/);
assert.match(finderSource,/basket\.set\(key,approvedList\.get\(key\)\)/);
assert.match(finderSource,/basket\.clear\(\);saveComparison\(\)/);
assert.doesNotMatch(finderSource,/localStorage|\bfetch\s*\(|sendBeacon/);
assert.match(finderSource,/Soma dos preços individuais/);
assert.equal(intents,207);revoked=true;
const original=batch.manifest[0],proof={order_id:order,product_key:original.offer.productKey,
 terms_body:original.text,approval_sha256:original.sha256,price_cents:original.offer.grossCents,duration_days:30,registered_at:'2026-12-01T00:00:00Z'};
const requestTerms=async(body,rows)=>{
 let accessed=false;
 const service=createStudioSectorCommerceHandler({enabled:true,authenticate:async()=>({id:owner,email:'owner@example.invalid',is_anonymous:false,email_confirmed_at:'2020-01-01T00:00:00Z'}),quota:async()=>{},rpc:async(name,args)=>{
  assert.equal(name,'studio_sector_order_terms_v1');assert.deepEqual(args,{p_order:order,p_owner:owner});accessed=true;return {data:rows};
 }});
 const response=await service(new Request('https://fixture.invalid',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)}));
 return {status:response.status,result:await response.json(),accessed};
};
const readTerms={action:'order-terms',orderId:order};
assert.equal((await requestTerms(readTerms,[proof])).result.text,original.text);
assert.equal((await requestTerms({...readTerms,ownerId:owner},[proof])).accessed,false);
assert.equal((await requestTerms(readTerms,[])).status,404);
assert.equal((await requestTerms(readTerms,[{...proof,terms_body:'alterado'}])).result.state,'review');
assert.equal(await gateway.loadApprovedPresentation(model.key),null);
const target=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-money-'));
try{
 const hook=writeStudioMoneyAssets(target);assert.match(hook,/adminStudioPremiumActor/);
 const files=fs.readdirSync(path.join(target,'studio-money'));
 assert.ok(files.includes('studio-money-review-v1.js')&&files.includes('studio-money-check-v1.js'));
 const tested=path.join(target,'approved');
 writeStudioMoneyAssets(tested,batch.manifest);
 const browserIndex=fs.readFileSync(path.join(tested,'studio-money','index.js'),'utf8');
 assert.ok(browserIndex.includes(batch.manifest[0].sha256));
 assert.doesNotMatch(browserIndex,/example\.invalid|fixture-only|Oficina d'Exemplo|Entrega de teste conferida/);
 assert.throws(()=>writeStudioMoneyAssets(tested,[{...batch.manifest[0],text:'Diferente'}]),/CONFLICT/);
 assert.match(hook,/clube-coupon-commercial-status/);
 assert.doesNotMatch(hook,/taxDocument|providerSeller|\.address|clube-coupon-commercial-release/);
 for(const name of files) {
  const content=fs.readFileSync(path.join(target,'studio-money',name),'utf8');
  assert.doesNotMatch(content,/service_role|\.rpc\(|access_token|Deno\.env|node:|ofertas\.sql|createClient\(|\.mjs'/);
 }
}finally{fs.rmSync(target,{recursive:true,force:true});}
console.log('STUDIO_MONEY_OK · 218 preços, 218 tamanhos de cesta, 218 ofertas no handler autenticado, recusa de alterações, sem emissão real.');


// Bundle candidate uses canonical offer proof and a trusted policy. No route
// or money movement is enabled by these fixture-only tests.
{
 const {inspectStudioBundle,STUDIO_BUNDLE_MAX_LINES}=await import('../supabase/functions/_shared/studio-bundle-quote-candidate-v1.mjs');
 const entries=catalog.filter(p=>p.kind==='planner').slice(0,STUDIO_BUNDLE_MAX_LINES+1);
 const selection=entries.slice(0,3).map(p=>p.key);
 const table=new Map(entries.map((p,i)=>[p.key,{offer:{id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),productKey:p.key,policyVersion:'fixture-policy',termsVersion:'fixture-terms',grossCents:p.cents,currency:'BRL',durationDays:30},terms:{version:'fixture-terms',sha256:'a'.repeat(64)}}]));
 let calls=0;
 const deps={catalog:{loadApprovedPresentation:async key=>{calls++;return table.get(key);}},ready:async()=>true,policy:{version:'fixture-bundle',costs,overrides:{},tiers:[{from:2,bps:250},{from:3,bps:500}]}};
 const req={productKeys:selection};
 const q=await inspectStudioBundle(req,deps);
 assert.equal(q.subtotal,870);
 assert.equal(q.discount,43);
 assert.equal(q.total,827);
 assert.equal(q.lines.reduce((n,l)=>n+l.grossCents,0),q.total);
 assert.equal(q.lines.reduce((n,l)=>n+l.providerCents,0),q.provider);
 assert.equal(q.lines.reduce((n,l)=>n+l.discountCents,0),q.discount);
 assert.equal(q.chargeAllowed,false);
 assert.equal(q.activationAuthorized,false);
 assert.ok(q.lines.every(l=>l.approvalSha256==='a'.repeat(64)&&l.durationDays===30));
 assert.deepEqual(q,await inspectStudioBundle({productKeys:[...selection].reverse()},deps));
 assert.ok(Object.isFrozen(q)&&Object.isFrozen(q.lines)&&q.lines.every(Object.isFrozen));
 const noDiscount=await inspectStudioBundle(req,{...deps,policy:{...deps.policy,tiers:[]}});
 assert.equal(noDiscount.total,noDiscount.subtotal);
 const blocked=await inspectStudioBundle(req,{...deps,policy:{...deps.policy,costs:{...costs,fixed:1000}}});
 assert.equal(blocked.passes,false);
 assert.equal(blocked.chargeAllowed,false);
 const before=calls;
 for(const bad of [{productKeys:[selection[0]]},{productKeys:[selection[0],selection[0]]},{productKeys:entries.map(p=>p.key)},{productKeys:[selection[0],'unknown']},{...req,grossCents:1},{...req,discountBps:9900}]){
  await assert.rejects(()=>inspectStudioBundle(bad,deps),/BUNDLE_INVALID_SELECTION/);
 }
 assert.equal(calls,before);
 await assert.rejects(()=>inspectStudioBundle(req,{...deps,policy:null}),/BUNDLE_POLICY_UNAVAILABLE/);
 await assert.rejects(()=>inspectStudioBundle(req,{...deps,ready:async()=>false}),/BUNDLE_OFFER_UNAVAILABLE/);
 for(const patch of [{grossCents:1},{currency:'USD'},{durationDays:1},{productKey:'other'},{termsVersion:'changed'}]){
  await assert.rejects(()=>inspectStudioBundle(req,{...deps,catalog:{loadApprovedPresentation:async key=>{const p=table.get(key);return {...p,offer:{...p.offer,...patch}};}}}),/BUNDLE_OFFER_UNAVAILABLE/);
 }
 await assert.rejects(()=>inspectStudioBundle(req,{...deps,catalog:{loadApprovedPresentation:async()=>null}}),/BUNDLE_OFFER_UNAVAILABLE/);
}

{
 const {reserveStudioBundle}=await import('../supabase/functions/_shared/studio-bundle-intent-candidate-v1.mjs');
 const products=catalog.filter(p=>p.kind==='planner').slice(0,2);
 const key=id=>'00000000-0000-4000-8000-'+String(id).padStart(12,'0');
 const owner=key(101),request={requestId:key(102),productKeys:products.map(p=>p.key)};
 const table=new Map(products.map((p,i)=>[p.key,{offer:{id:key(i+1),productKey:p.key,policyVersion:'fixture-policy',termsVersion:'fixture-terms',grossCents:p.cents,currency:'BRL',durationDays:30},terms:{version:'fixture-terms',sha256:'a'.repeat(64)}}]));
 let calls=0;
 const deps={enabled:true,catalog:{loadApprovedPresentation:async k=>table.get(k)},ready:async()=>true,policy:{version:'fixture',costs,overrides:{},tiers:[]},rpc:async(name,args)=>{
  calls++;assert.equal(name,'studio_bundle_reserve_candidate_v1');assert.equal(args.p_owner,owner);assert.equal(args.p_request,request.requestId);
  assert.equal(args.p_snapshot.total,580);assert.equal(args.p_snapshot.chargeAllowed,false);return {data:key(103)};
 }};
 await assert.rejects(()=>reserveStudioBundle(owner,request,{...deps,enabled:false}),/DISABLED/);
 await assert.rejects(()=>reserveStudioBundle(owner,{...request,total:1},deps),/INVALID_REQUEST/);
 await assert.rejects(()=>reserveStudioBundle(owner,request,{...deps,policy:{...deps.policy,costs:{...costs,fixed:1000}}}),/MARGIN_REJECTED/);
 assert.equal(calls,0);
 const result=await reserveStudioBundle(owner,request,deps);
 assert.equal(result.reservationId,key(103));assert.equal(result.activationAuthorized,false);assert.equal(calls,1);
 await assert.rejects(()=>reserveStudioBundle(owner,request,{...deps,rpc:async()=>({error:{message:'BUNDLE_REPLAY_CONFLICT'}})}),/REPLAY_CONFLICT/);
 await assert.rejects(()=>reserveStudioBundle(owner,request,{...deps,rpc:async()=>({data:null})}),/UNAVAILABLE/);
}


// Candidate claim: central account and confirmed owner, no provider POST.
{
 const {prepareStudioBundlePixClaim}=await import('../supabase/functions/_shared/studio-bundle-pix-claim-candidate-v1.mjs');
 const items=catalog.filter(p=>p.kind==='planner').slice(0,2);
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const owner=uid(201),id=uid(202);
 const table=new Map(items.map((p,i)=>[p.key,{offer:{id:uid(i+1),productKey:p.key,policyVersion:'fixture-policy',termsVersion:'fixture-terms',grossCents:p.cents,currency:'BRL',durationDays:30},terms:{version:'fixture-terms',sha256:'a'.repeat(64)}}]));
 let calls=0;
 const deps={enabled:true,loadReservation:async()=>({id,ownerId:owner,snapshot:{lines:items.map(p=>({key:p.key}))}}),
  loadIdentity:async()=>({id:owner,confirmed:true,anonymous:false}),
  verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:'123456'}}),
  catalog:{loadApprovedPresentation:async k=>table.get(k)},ready:async()=>true,policy:{version:'fixture',costs,overrides:{},tiers:[]},
  rpc:async(name,args)=>{calls++;assert.equal(name,'studio_bundle_claim_pix_candidate_v1');assert.equal(args.p_owner,owner);assert.equal(args.p_reservation,id);assert.equal(args.p_seller,'123456');assert.equal(args.p_snapshot.total,580);return {data:{kind:'claimed',reference:'tamao-studio-bundle-'+id.replaceAll('-',''),grossCents:580,expiresAt:'2027-01-01T00:00:00.000Z'}};}
 };
 for(const patch of [{enabled:false},{loadIdentity:async()=>({id:owner,confirmed:false})},{verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:false,sellerId:'123456'}})},{loadReservation:async()=>({id,ownerId:uid(999)})}])assert.equal((await prepareStudioBundlePixClaim(owner,id,{...deps,...patch})).chargeAllowed,false);
 assert.equal(calls,0);
 const r=await prepareStudioBundlePixClaim(owner,id,deps);
 assert.equal(r.kind,'claimed');assert.equal(r.grossCents,580);assert.equal(r.chargeAllowed,false);assert.equal(calls,1);
 assert.equal((await prepareStudioBundlePixClaim(owner,id,{...deps,rpc:async()=>({data:{kind:'recover'}})})).kind,'recover');
 assert.equal((await prepareStudioBundlePixClaim(owner,id,{...deps,rpc:async()=>({data:{kind:'expired'}})})).kind,'expired');
 assert.equal((await prepareStudioBundlePixClaim(owner,id,{...deps,rpc:async()=>({error:{message:'BUNDLE_QUOTE_CHANGED'}})})).kind,'review');
 assert.equal((await prepareStudioBundlePixClaim(owner,id,{...deps,rpc:async()=>({data:{kind:'claimed',reference:'wrong',grossCents:1}})})).kind,'review');
}


// Read-only grouped Pix recovery: fixture provider, no network or financial writes.
{
 const {recoverStudioBundlePixCandidate}=await import('../supabase/functions/_shared/studio-bundle-pix-recovery-candidate-v1.mjs');
 const owner='00000000-0000-4000-8000-000000000301',id='00000000-0000-4000-8000-000000000302';
 const reference='tamao-studio-bundle-'+id.replaceAll('-',''),pid='123456789';
 const context={ownerId:owner,reservationId:id,reference,currency:'BRL',grossCents:580,sellerId:'123456',providerPaymentId:null,
  createdAt:'2026-12-15T10:00:00Z',claimedAt:'2026-12-15T10:01:00Z',expiresAt:'2026-12-16T10:00:00Z'};
 const tag=(k,v)=>k+String(v.length).padStart(2,'0')+v;
 const raw=tag('00','01')+tag('01','12')+tag('26',tag('00','br.gov.bcb.pix')+tag('25','example.invalid/fixture'))+tag('53','986')+tag('54','5.80')+tag('58','BR')+'6304';
 let crc=0xffff;
 for(const ch of raw){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;}
 const qr=raw+crc.toString(16).toUpperCase().padStart(4,'0');
 const listing={paging:{total:1,offset:0},results:[{id:pid,external_reference:reference}]};
 const pending={id:pid,collector_id:'123456',external_reference:reference,transaction_amount:5.8,currency_id:'BRL',payment_method_id:'pix',live_mode:true,date_created:'2026-12-15T10:02:00Z',date_of_expiration:'2026-12-16T10:00:00Z',transaction_amount_refunded:0,status:'pending',status_detail:'pending_waiting_transfer',point_of_interaction:{transaction_data:{qr_code:qr}}};
 let calls=[];
 const deps={enabled:true,loadContext:async()=>context,loadIdentity:async()=>({id:owner,confirmed:true,anonymous:false}),getEnv:()=>undefined,
  verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:'123456',token:'APP_USR-'+'x'.repeat(24)}}),
  now:()=>Date.parse('2026-12-15T10:05:00Z'),readJson:async r=>r.data};
 const fetcher=(list,payment)=>async(path,opts)=>{assert.equal(opts.method,'GET');calls.push(path);return {ok:true,data:path.startsWith('/v1/payments/search?')?list:payment};};
 const run=(list=listing,payment=pending,patch={})=>recoverStudioBundlePixCandidate(owner,id,{...deps,fetchPayment:fetcher(list,payment),...patch});
 assert.equal((await run(listing,pending,{enabled:false})).kind,'disabled');
 assert.equal((await run(listing,pending,{loadContext:async()=>({...context,ownerId:id})})).kind,'review');
 assert.equal((await run(listing,pending,{verifyAccount:async()=>({kind:'review'})})).kind,'review');
 assert.equal(calls.length,0);
 const ok=await run();assert.equal(ok.kind,'payable');assert.equal(ok.copyPaste,qr);assert.equal(ok.grossCents,580);assert.equal(ok.chargeAllowed,false);assert.equal(calls.length,2);
 assert.equal((await run({paging:{total:0,offset:0},results:[]})).kind,'recover');
 assert.equal((await run({paging:{total:2,offset:0},results:[...listing.results,...listing.results]})).kind,'review');
 for(const patch of [{collector_id:'999999'},{transaction_amount:1},{external_reference:'other'},{live_mode:false},{payment_method_id:'credit_card'},{date_created:'2026-12-15T09:59:00Z'},{point_of_interaction:{transaction_data:{qr_code:qr+'0'}}}])assert.equal((await run(listing,{...pending,...patch})).kind,'review');
 assert.equal((await run(listing,{...pending,transaction_amount_refunded:1})).kind,'not_payable');
 assert.equal((await run(listing,{...pending,status:'approved',status_detail:'accredited',date_approved:'2026-12-15T10:03:00Z'})).kind,'payment_observed');
 assert.equal((await run(listing,{...pending,date_of_expiration:'2026-12-15T10:05:30Z'})).kind,'expired');
 const {bindStudioBundlePaymentCandidate}=await import('../supabase/functions/_shared/studio-bundle-payment-binding-candidate-v1.mjs');
 const approved={...pending,status:'approved',status_detail:'accredited',date_approved:'2026-12-15T10:03:00Z',payment_type_id:'bank_transfer',refunds:[],chargebacks:[],transaction_details:{total_paid_amount:5.8}};
 let writes=0;
 const bind=(p=approved,patch={})=>bindStudioBundlePaymentCandidate(owner,id,{...deps,fetchPayment:fetcher(listing,p),rpc:async(name,args)=>{
  writes++;assert.equal(name,'studio_bundle_bind_payment_candidate_v1');assert.equal(args.p_reservation,id);assert.equal(args.p_owner,owner);assert.equal(args.p_payment,pid);assert.equal(args.p_gross,580);return {data:'bound'};
 },...patch});
 assert.equal((await bind(approved,{enabled:false})).kind,'disabled');
 assert.equal((await bind(pending)).kind,'awaiting_payment');
 for(const p of [{...approved,refunds:[{}]},{...approved,chargebacks:[{}]},{...approved,transaction_amount_refunded:0.01},{...approved,transaction_details:{total_paid_amount:1}},{...approved,collector_id:'999999'}])assert.notEqual((await bind(p)).kind,'bound');
 assert.equal(writes,0);
 const bound=await bind();assert.equal(bound.kind,'bound');assert.equal(bound.activationAuthorized,false);assert.equal(writes,1);
 assert.equal((await bind(approved,{rpc:async()=>({data:'replayed'})})).kind,'replayed');

}

{
 const {createStudioBundleCommerceHandler}=await import('../supabase/functions/_shared/studio-bundle-commerce-api-candidate-v1.mjs');
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const owner=uid(801),id=uid(802),requestId=uid(803);
 const keys=catalog.filter(p=>p.kind==='planner').slice(0,2).map(p=>p.key);
 const terms='Condições comerciais sintéticas para teste isolado.';
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(terms))),b=>b.toString(16).padStart(2,'0')).join('');
 const presentations=new Map(keys.map((k,i)=>[k,{offer:{id:uid(i+1),productKey:k,policyVersion:'fixture',termsVersion:'fixture',grossCents:290,currency:'BRL',durationDays:30},terms:{version:'fixture',text:terms,sha256:sha}}]));
 let stored=null,writes=0,auths=0,posts=0;
 const options={enabled:true,authenticate:async token=>{auths++;return token==='fixture'?{id:owner,is_anonymous:false,email:'fixture@example.org',email_confirmed_at:'2026-01-01T00:00:00Z'}:null;},quota:async()=>{},commercialReady:async()=>true,readReady:async()=>false,
 catalog:{loadApprovedPresentation:async k=>presentations.get(k)},ready:async()=>true,policy:{version:'fixture',costs,overrides:{},tiers:[]},
 loadReservation:async args=>args.ownerId===owner&&args.reservationId===id?stored:null,
 provider:{fetchImpl:async()=>{posts++;throw Error('UNEXPECTED');}},
 rpc:async(name,args)=>{
  assert.equal(args.p_owner,owner);writes++;
  if(name==='studio_bundle_reserve_candidate_v1'){assert.equal(args.p_request,requestId);stored={id,ownerId:owner,snapshot:structuredClone(args.p_snapshot),createdAt:new Date().toISOString()};return {data:id};}
  assert.equal(name,'studio_bundle_accept_candidate_v1');assert.equal(args.p_reservation,id);assert.deepEqual(args.p_snapshot,stored.snapshot);
  return {data:{ownerId:owner,reservationId:id,accepted:true,acceptedAt:new Date().toISOString(),snapshot:stored.snapshot}};
 }};
 const send=async(handler,body,token='fixture',origin='https://tamao.com.br')=>{
  const response=await handler(new Request('https://example.org/bundle',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
 };
 const handler=createStudioBundleCommerceHandler(options),body={action:'quote',productKeys:keys};
 const available=(await send(createStudioBundleCommerceHandler({...options,readReady:async()=>true}),{action:'availability'})).data;
 assert.deepEqual(available,{source:'studio_bundle_commerce_v1',state:'availability',readReady:true,commercialReady:true});
 assert.equal((await send(handler,{action:'availability'})).data.commercialReady,false);
 assert.equal((await send(handler,{action:'availability',ownerId:owner})).status,400);
 const authsBeforeDisabled=auths;
 assert.equal((await send(createStudioBundleCommerceHandler({...options,enabled:false}),body)).status,503);assert.equal(auths,authsBeforeDisabled);
 assert.equal((await send(handler,body,'fixture','https://evil.example')).status,403);
 assert.equal((await send(handler,body,'invalid')).status,401);
 assert.equal((await send(handler,{...body,ownerId:uid(804)})).status,400);
 assert.equal((await send(createStudioBundleCommerceHandler({...options,commercialReady:async()=>false}),body)).data.state,'disabled');
 const q=(await send(handler,body)).data;assert.equal(q.state,'quoted');assert.equal(q.quote.total,580);assert.equal(q.terms.length,2);assert.equal(q.terms[0].text,terms);assert.equal(Object.hasOwn(q.quote,'provider'),false);assert.equal(Object.hasOwn(q.quote.lines[0],'contributionMicrocents'),false);assert.equal(writes,0);
 const reservation=(await send(handler,{action:'reserve',requestId,productKeys:keys})).data;
 assert.equal(reservation.state,'reserved');assert.equal(reservation.reservationId,id);assert.equal(reservation.quote.quoteSha256,q.quote.quoteSha256);assert.equal(writes,1);
 const accept={action:'accept',reservationId:id,quoteSha256:q.quote.quoteSha256,accepted:true};
 assert.equal((await send(handler,{...accept,quoteSha256:'0'.repeat(64)})).data.state,'review');assert.equal(writes,1);
 assert.equal((await send(handler,accept)).data.state,'accepted');assert.equal(writes,2);
 assert.equal((await send(handler,{action:'request',reservationId:id})).data.state,'disabled');assert.equal(posts,0);
 assert.equal((await send(handler,{action:'download',reservationId:uid(805),productKey:keys[0]})).data.state,'unavailable');
 assert.equal((await send(handler,{action:'deliver',reservationId:id,consent:false,inputs:[]})).status,400);
 assert.equal(posts,0);

 const noPrep=createStudioBundleCommerceHandler({...options,readReady:async()=>true,rpc:async(name,args)=>{assert.equal(name,'studio_bundle_prepared_status_candidate_v1');assert.equal(args.p_owner,owner);return {data:null};}});
 assert.equal((await send(noPrep,{action:'request',reservationId:id})).data.state,'preparation_required');assert.equal(posts,0);
 assert.equal((await send(noPrep,{action:'prepare',reservationId:id,inputs:[],consent:false})).status,400);
 const historic={reservationId:id,createdAt:'2026-01-01T00:00:00.000000Z',grossCents:580,productKeys:keys,status:'awaiting_payment',products:[]};
 const historyHandler=createStudioBundleCommerceHandler({...options,readReady:async()=>true,rpc:async(name,args)=>{
  assert.equal(name,'studio_bundle_history_candidate_v1');assert.equal(args.p_owner,owner);
  return {data:args.p_reservation===null||args.p_reservation===id?[historic]:[]};
 }});
 assert.deepEqual((await send(historyHandler,{action:'history',cursor:null})).data.orders,[historic]);
 assert.equal((await send(historyHandler,{action:'resume',reservationId:id})).data.order.reservationId,id);
 assert.equal((await send(historyHandler,{action:'resume',reservationId:uid(805)})).data.state,'unavailable');
 assert.equal((await send(historyHandler,{action:'history',cursor:null,ownerId:uid(805)})).status,400);
 console.log('STUDIO_BUNDLE_COMMERCE_BOUNDARY_OK: exact authenticated quote, scoped reservation, digest consent, closed issuance');
}

{
 const {buildStudioBundlePolicy,studioBundleTerms}=await import('../supabase/functions/_shared/studio-bundle-commercial-policy-v1.mjs');
 const source={policy_key:'default',active:true,policy_version:1,variable_cost_bps:75,minimum_contribution_bps:250,direct_referral_bps:200};
 const p=buildStudioBundlePolicy(source);
 assert.equal(p.costs.inviterBps,200);assert.equal(p.costs.percentage,true);
 assert.equal(buildStudioBundlePolicy({...source,active:false}),null);
 assert.equal(buildStudioBundlePolicy({...source,direct_referral_bps:300}),null);
 assert.equal(buildStudioBundlePolicy({...source,variable_cost_bps:-1}),null);
 // Every individual product at each valid count; conservative fee is charged
 // to a single product here, stricter than spreading over a whole bundle.
 for(const item of catalog){
  const single=quoteBundle(catalog,[item.key],p.costs,{},[]);
  assert.equal(single.passes,true,item.key);
 }
 const ordered=[...catalog].sort((a,b)=>a.cents-b.cents||a.key.localeCompare(b.key));
 for(let n=2;n<=20;n++)for(const list of [ordered.slice(0,n),ordered.slice(-n)]){
  const quote=quoteBundle(catalog,list.map(x=>x.key),p.costs,p.overrides,p.tiers);
  assert.equal(quote.passes,true);assert.equal(quote.lines.reduce((sum,x)=>sum+x.grossCents,0),quote.total);
 }
 const terms=await studioBundleTerms();
 assert.match(terms.sha256,/^[a-f0-9]{64}$/);assert.match(terms.text,/valor efetivo de cada item/);
 console.log('STUDIO_BUNDLE_COMMERCIAL_POLICY_OK: 218 products, progressive discounts, conservative provisions and exact grouped terms');
}
