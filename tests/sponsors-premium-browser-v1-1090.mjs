import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
// Real Chrome on the isolated PR build, never inject a sample ad in production.
const origin=String(process.env.TAMAO_VISUAL_BASE||'http://127.0.0.1:4179').replace(/\/$/,'');
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/,'Only isolated local preview is eligible');
const debug=String(process.env.TAMAO_VISUAL_CDP||'http://127.0.0.1:9230').replace(/\/$/,'');
const out=path.resolve(process.env.TAMAO_VISUAL_OUTPUT||'public-visual-screenshots');
fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const response=await fetch(debug+'/json/new?'+encodeURIComponent(origin+'/#home'),{method:'PUT'});
assert.ok(response.ok,'Chrome CDP target unavailable');
const target=await response.json();
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('Chrome connection timeout')),10000);
 ws.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});
 ws.addEventListener('error',reject,{once:true});
});
let seq=0;
const pending=new Map();
ws.addEventListener('message',event=>{
 const msg=JSON.parse(String(event.data)),task=pending.get(msg.id);
 if(!task)return;
 pending.delete(msg.id);clearTimeout(task.timer);
 if(msg.error)task.reject(Error(msg.error.message||'CDP failed'));
 else task.resolve(msg.result);
});
function send(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},20000);
  pending.set(id,{resolve,reject,timer});
  ws.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const res=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(res.exceptionDetails)throw Error('Browser JS: '+(res.exceptionDetails.exception?.description||res.exceptionDetails.text));
 return res.result?.value;
}

const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 for(const width of [320,360,390,768,1280]){
  await send('Emulation.setDeviceMetricsOverride',{
   width,height:920,screenWidth:width,screenHeight:920,deviceScaleFactor:1,mobile:width<800
  });
  // A distinct document per viewport prevents the preceding synthetic account
  // from surviving Chrome's same-document navigation to an identical hash URL.
  await send('Page.navigate',{url:origin+'/?credit_visual_width='+width+'#sponsors'});
  let ready=false;
  for(let attempt=0;attempt<100;attempt++){
   ready=await evaluate("(()=>{const hero=document.querySelector('.sponsor-premium-v1090 .sponsor-premium-hero');return document.readyState==='complete'&&!!hero&&!!document.querySelector('#sponsor-pricing')&&document.querySelectorAll('[data-sponsor-demo-budget]').length===4&&getComputedStyle(hero).backgroundImage.includes('gradient')})()");
   if(ready)break;
   await sleep(200);
  }
  assert.ok(ready,'Advertiser page did not load its premium module, planner and CSS at '+width+'px');
  const first=await evaluate("(()=>{const hero=document.querySelector('.sponsor-premium-hero');const ad=document.querySelector('.sponsor-premium-ad-mock');const cta=document.querySelector('.sponsor-premium-main-cta');const rect=cta.getBoundingClientRect();return {title:document.title,h1:hero.querySelector('h1')?.textContent||'',heroBackground:getComputedStyle(hero).backgroundImage,adLabel:ad?.querySelector('.sponsor-premium-ad-tag')?.textContent||'',adNote:document.querySelector('.sponsor-premium-visual-note')?.textContent||'',ctaHeight:rect.height,ctaLeft:rect.left,ctaRight:rect.right,faqCount:document.querySelectorAll('.sponsor-premium-faq details').length,planCount:document.querySelectorAll('[data-sponsor-demo-budget]').length,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,accountInput:!!document.getElementById('sponsor-account-email')}})()");
  assert.match(first.title,/Anuncie no TAMÃO/);
  assert.match(first.h1,/Sua marca merece/);
  assert.match(first.heroBackground,/gradient/);
  assert.match(first.adLabel,/PUBLICIDADE IDENTIFICADA/);
  assert.match(first.adNote,/ilustrativa/);
  const commercialOrder=await evaluate("(()=>{const price=document.querySelector('.sponsor-premium-starting');const cta=document.querySelector('.sponsor-premium-main-cta');return {text:price?.textContent||'',before:!!price&&!!cta&&price.getBoundingClientRect().bottom<=cta.getBoundingClientRect().top+2}})()");
  assert.match(commercialOrder.text,/R\$ 0,02 por visualização elegível/);
  assert.match(commercialOrder.text,/R\$ 19,90/);
  assert.equal(commercialOrder.before,true,'Commercial conditions must be visible before starting a campaign');
  assert.ok(first.ctaHeight>=44,'Sponsor CTA too small at '+width);
  assert.ok(first.ctaLeft>=-2&&first.ctaRight<=width+2,'Sponsor CTA outside viewport at '+width);
  assert.equal(first.faqCount,6,'Commercial FAQ includes per-view pricing and eligibility');
  assert.equal(first.planCount,4);
  assert.equal(first.accountInput,true,'Real advertiser signup input must remain available');
  assert.ok(first.scrollWidth<=width+3,'Sponsor page horizontal overflow at '+width+': '+JSON.stringify(first));
  const geometry=await evaluate("(()=>{const hero=document.querySelector('.sponsor-premium-hero');const row=hero.querySelector('.sponsor-hero-layout');const panel=hero.querySelector('.sponsor-demo-panel');const badge=hero.querySelector('.sponsor-premium-eyebrow');const preview=hero.querySelector('.sponsor-premium-browser');return {panelSibling:panel.parentElement===row.parentElement,panelAfter:panel.getBoundingClientRect().top>=row.getBoundingClientRect().bottom-3,badgeDelta:Math.abs(badge.getBoundingClientRect().top-preview.getBoundingClientRect().top)}})()");
  assert.equal(geometry.panelSibling,true,'Brand customization must not inflate the right column');
  assert.equal(geometry.panelAfter,true,'Controls belong below the two-column hero');
  if(width>=1100)assert.ok(geometry.badgeDelta<90,
   'Sponsor headline and preview misaligned at '+width+': '+JSON.stringify(geometry));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
  fs.writeFileSync(path.join(out,'sponsors-premium-v1-1090-'+width+'.png'),Buffer.from(shot.data,'base64'));
  // Account access must work without accepting a preview or initiating a purchase.
  const access=await evaluate(`(()=>{
   const before=globalThis.tamaoSponsorDemoBudget();
   const login=document.getElementById('sponsor-account-login-email');
   document.querySelector('.sponsor-account-link').click();
   const signedIn=login.closest('details').open&&document.activeElement===login;
   const unchanged=globalThis.tamaoSponsorDemoBudget()===before;
   login.closest('details').open=false;
   const examples=document.getElementById('sponsor-placements');
   const compact=!examples.open;
   examples.querySelector('summary').click();
   const preview=examples.open&&examples.querySelector('.sponsor-placement-gallery').offsetHeight>0;
   examples.open=false;
   return {signedIn,unchanged,compact,preview};
  })()`);
  assert.deepEqual(access,{signedIn:true,unchanged:true,compact:true,preview:true});
  const actions=await evaluate("(async()=>{\n const one=document.querySelector('[data-sponsor-demo-budget=\"1990\"]');\n one.click();\n const summary=document.querySelector('[data-sponsor-demo=planLabel]').textContent;\n document.querySelector('.sponsor-premium-main-cta').click();\n const focused=document.activeElement?.id||'';\n const faq=document.querySelector('.sponsor-premium-faq details');\n const beforeFaq=faq.open;\n faq.querySelector('summary').click();\n await new Promise(r=>requestAnimationFrame(r));\n return {summary,focused,beforeFaq,faqOpened:faq.open,\n hash:location.hash,buttons:[...document.querySelectorAll('[data-sponsor-demo-budget]')]\n .map(x=>x.getAttribute('aria-pressed'))};\n})()");
  assert.equal(actions.summary,'R$ 19,90 em créditos');
  assert.equal(actions.focused,'sponsor-pricing');
  assert.notEqual(actions.faqOpened,actions.beforeFaq);
  assert.equal(actions.hash,'#sponsors');
  assert.deepEqual(actions.buttons,['true','false','false','false']);
  // Personalized visuals must work without a logged-in user at every viewport.
  const demo=await evaluate("(()=>{document.querySelector('[data-sponsor-demo-goal=intro]').click();const input=document.getElementById('sponsor-demo-company');input.value='Ateliê & Cia';input.dispatchEvent(new Event('input',{bubbles:true}));const sector=document.querySelector('[data-sponsor-demo-sector=\"services\"]');sector.click();const brands=[...document.querySelectorAll('[data-sponsor-demo=\"brand\"]')].map(x=>x.textContent);const headline=document.querySelector('[data-sponsor-demo=\"headline\"]').textContent;const sectorActive=sector.getAttribute('aria-pressed');document.querySelector('.sponsor-demo-continue').click();const persisted=JSON.parse(sessionStorage.getItem('tamao-sponsor-showcase-v1092')||'null');return {brands,headline,sectorActive,persisted,focus:document.activeElement?.id||'',width:document.documentElement.scrollWidth}})()");
  assert.ok(demo.brands.length>=3,'Both public mockups and the hero must be updated');
  assert.ok(demo.brands.every(name=>name==='Ateliê & Cia'),'All examples must share the selected brand');
  assert.match(demo.headline,/serviços da nossa cidade/);
  assert.equal(demo.sectorActive,'true');
  assert.equal(demo.persisted.company,'Ateliê & Cia');
  assert.equal(demo.persisted.sector,'services');
  assert.equal(demo.persisted.preparing,true);
  assert.equal(demo.focus,'sponsor-pricing');
  assert.ok(demo.width<=width+3,'Interactive options must not overflow at '+width);
  // V1.1094: creative choices and user-entered copy must remain live and safe at every width.
  const studio=await evaluate("(()=>{const goal=document.querySelector('[data-sponsor-demo-goal=\\\"news\\\"]');goal.click();const input=document.getElementById('sponsor-demo-message');input.value='Novidades especiais no nosso site';input.dispatchEvent(new Event('input',{bubbles:true}));return {goalPressed:goal.getAttribute('aria-pressed'),headline:document.querySelector('[data-sponsor-demo=\\\"headline\\\"]').textContent,copy:document.querySelector('[data-sponsor-demo=\\\"copy\\\"]').textContent,monogram:document.querySelector('[data-sponsor-demo=\\\"monogram\\\"]').textContent,scrollWidth:document.documentElement.scrollWidth}})()");
  assert.equal(studio.goalPressed,'true');
  assert.match(studio.headline,/Tem novidade nos nossos serviços/);
  assert.equal(studio.copy,'Novidades especiais no nosso site');
  assert.equal(studio.monogram,'A');
  assert.ok(studio.scrollWidth<=width+3,'Premium studio overflows at '+width);
  const placements=await evaluate("(()=>{const brands=document.querySelector('[data-sponsor-demo-placement=brands]');brands.click();const region=document.querySelector('.sponsor-premium-visual');const result={placement:region.getAttribute('data-demo-placement'),active:brands.getAttribute('aria-pressed'),context:document.querySelector('[data-sponsor-demo=context]')?.textContent||'',width:document.documentElement.scrollWidth};document.querySelector('[data-sponsor-demo-placement=home]').click();return result})()");
  assert.equal(placements.placement,'brands');
  assert.equal(placements.active,'true');
  assert.match(placements.context,/Marcas da nossa região/);
  assert.ok(placements.width<=width+3,'Contextual preview overflow at '+width);
  const brief=await evaluate("(()=>{\n const plan=document.querySelectorAll('[data-sponsor-demo-budget]')[2];\n plan.click();\n const chosen=plan.getAttribute('aria-pressed');\n const other=document.querySelectorAll('[data-sponsor-demo-budget]')[1].getAttribute('aria-pressed');\n const summary=document.querySelector('[data-sponsor-demo=planLabel]').textContent;\n document.querySelector('.sponsor-demo-continue').click();\n return {chosen,other,summary,budget:globalThis.tamaoSponsorDemoBudget?.(),\n  width:document.documentElement.scrollWidth};\n})()");
  assert.equal(brief.chosen,'true');
  assert.equal(brief.other,'false');
  assert.equal(brief.summary,'R$ 99,90 em créditos');
  assert.equal(brief.budget,9990);
  assert.ok(brief.width<=width+3,'Credit preview overflows at '+width);
  // Only this disposable origin gets a synthetic account and wallet reader.
  // Exercise the actual authenticated credit DOM without a production request.
  let creditReady=false;
  for(let attempt=0;attempt<50;attempt++){
   creditReady=await evaluate("typeof tamaoCreditRefresh==='function'");
   if(creditReady)break;
   await sleep(100);
  }
  assert.ok(creditReady,'Credit module must load at '+width);
  const credits=await evaluate(`(async()=>{
   globalThis.liveRuntime.session={user:{id:'isolated-advertiser'}};
   globalThis.liveRuntime.authGeneration=(globalThis.liveRuntime.authGeneration||0)+1;
   tamaoAdsAccountVerified=()=>true;
   tamaoCreditInvoke=async body=>{
    if(body.action!=='mine')throw Error('Unexpected write in visual fixture');
    return {source:'ads_credit_balance_v1_1097',balanceCents:0,centsPerView:2,
     totalSpentCents:0,totalLoadedCents:0,rechargeEnabled:false,billingEnabled:false,
     entries:[],campaigns:[],topups:[],frozen:false};
   };
   await tamaoCreditRefresh();
   document.querySelector('.sponsor-demo-continue').click();
   const form=document.getElementById('tamao-credit-campaign-form');
   form.scrollIntoView({block:'start',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(r));
   return {company:document.getElementById('tamao-credit-c-advertiser').value,
    title:document.getElementById('tamao-credit-c-title').value,
    description:document.getElementById('tamao-credit-c-description').value,
    consent:document.getElementById('tamao-credit-c-terms').checked,
    destination:document.getElementById('tamao-credit-c-destination').value,
    formTag:form.tagName,checkColor:getComputedStyle(form.querySelector('.check-row')).color,
    checkHeight:form.querySelector('.check-row').getBoundingClientRect().height,
    minInputWidth:Math.min(...[...form.querySelectorAll('.input')].map(el=>el.getBoundingClientRect().width)),
    inputFont:parseFloat(getComputedStyle(form.querySelector('.input')).fontSize),
    width:document.documentElement.scrollWidth,
    fieldsFit:[...form.querySelectorAll('input,textarea,select,button')]
      .every(el=>{const r=el.getBoundingClientRect();return r.left>=-2&&r.right<=innerWidth+3})};
  })()`);
  assert.equal(credits.company,'Ateliê & Cia');
  assert.match(credits.title,/Tem novidade nos nossos serviços/);
  assert.equal(credits.description,'Novidades especiais no nosso site');
  assert.equal(credits.consent,false);
  assert.equal(credits.destination,'');
  assert.equal(credits.formTag,'FORM');
  assert.equal(credits.checkColor,'rgb(36, 62, 50)','Consent must be legible on the white form');
  assert.ok(credits.inputFont>=16,'Form inputs must remain readable and avoid mobile zoom');
  assert.ok(credits.fieldsFit&&credits.width<=width+3,'Credit form overflow at '+width);
  if(width<=390){
   assert.ok(credits.minInputWidth>=width*.66,'Nested margins must not squeeze the mobile form');
   assert.ok(credits.checkHeight<240,'Consent must remain compact and left-aligned on mobile');
  }
  const creditShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
  fs.writeFileSync(path.join(out,'ads-credit-form-v1-1100-'+width+'.png'),Buffer.from(creditShot.data,'base64'));
  const history=await evaluate(`(async()=>{
   const topup={id:'11111111-1111-4111-8111-111111111111',requestId:'22222222-2222-4222-8222-222222222222',
    amountCents:4990,status:'creating',createdAt:'2026-11-19T15:00:00Z'};
   const oldRead=tamaoCreditInvoke;
   tamaoCreditInvoke=async body=>({...await oldRead(body),rechargeEnabled:true,billingEnabled:true,topups:[topup]});
   await tamaoCreditRefresh();
   const item=document.querySelector('.tamao-credit-pending-item');
   const summary=document.getElementById('tamao-credit-statement');
   summary.open=true;await tamaoCreditRefresh();
   const current=document.getElementById('tamao-credit-statement');
   const button=document.querySelector('.tamao-credit-pending-item button');
   const consent=document.getElementById('tamao-credit-terms').closest('label');
   return {hasPending:item.textContent.includes('Em conferência'),open:current.open,
    history:current.textContent.includes('Minhas recargas'),buttonHeight:button.getBoundingClientRect().height,
    buttonRight:button.getBoundingClientRect().right,color:getComputedStyle(consent).color,
    width:document.documentElement.scrollWidth};
  })()`);
  assert.ok(history.hasPending&&history.open&&history.history);
  assert.ok(history.buttonHeight>=44&&history.buttonRight<=width+3&&history.width<=width+3);
  assert.equal(history.color,'rgb(36, 62, 50)','Payment consent must be readable on a light surface');
  results.push({width,...first,...actions,demo,studio,placements,brief,credits,history});

 }
}finally{
 fs.writeFileSync(path.join(out,'sponsors-premium-v1-1090-results.json'),JSON.stringify(results,null,2)+'\n');
 ws.close();
}
console.log('PASS V1.1090 real Chrome: 320/360/390/768/1280, hero contrast, no overflow, 4 prepaid credit values, FAQ and actionable CTA.');
