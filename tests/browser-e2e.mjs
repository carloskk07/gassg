import assert from 'node:assert/strict';

const BASE=process.env.CHAMA_BASE_URL||'http://127.0.0.1:4173/';
const DEBUG=process.env.CHROME_DEBUG||'http://127.0.0.1:9222';

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getTarget(){
  for(let i=0;i<30;i++){
    try{
      const list=await fetch(DEBUG+'/json/list').then(r=>r.json());
      const page=list.find(x=>x.type==='page');
      if(page)return page;
    }catch{}
    await sleep(200);
  }
  throw new Error('Chrome DevTools não respondeu');
}

const target=await getTarget();
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(new Error('timeout websocket')),5000);
  ws.addEventListener('open',()=>{clearTimeout(t);resolve()},{once:true});
  ws.addEventListener('error',reject,{once:true});
});
let seq=0;
const pending=new Map();
const pageErrors=[];
ws.addEventListener('message',ev=>{
  const msg=JSON.parse(String(ev.data));
  if(msg.method==='Runtime.exceptionThrown'){
    pageErrors.push(msg.params?.exceptionDetails?.exception?.description||msg.params?.exceptionDetails?.text||'Runtime exception');
  }
  if(msg.method==='Log.entryAdded'&&['error','warning'].includes(msg.params?.entry?.level)){
    pageErrors.push(msg.params.entry.text||'Browser log error');
  }
  if(msg.id&&pending.has(msg.id)){
    const {resolve,reject,t}=pending.get(msg.id);clearTimeout(t);pending.delete(msg.id);
    if(msg.error)reject(new Error(JSON.stringify(msg.error)));else resolve(msg.result);
  }
});
function send(method,params={}){
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout '+method))},7000);
    pending.set(id,{resolve,reject,t});
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.text||'Runtime exception');
  return r.result?.value;
}
async function waitFor(expression,label,timeout=7000){
  const end=Date.now()+timeout;
  let lastEvalError='';
  while(Date.now()<end){
    try{if(await evaluate(expression))return}catch(e){lastEvalError=String(e?.message||e)}
    await sleep(100);
  }
  let debug={};
  try{
    debug=JSON.parse(await evaluate(`JSON.stringify({hash:location.hash,href:location.href,text:document.body.innerText.slice(0,1600),renderError:window.__lastRenderError||null})`));
  }catch{}
  throw new Error('Timeout: '+label+' | '+JSON.stringify({debug,lastEvalError,pageErrors}));
}
async function navigate(url){
  await send('Page.navigate',{url});
  await waitFor("document.readyState==='complete'","page load");
  await waitFor("document.querySelector('#app') && document.querySelector('#app').innerText.length>20","app render");
}
async function setMobileViewport(width,height=844){
  await send('Emulation.setDeviceMetricsOverride',{
    width,height,deviceScaleFactor:1,mobile:true,
    screenWidth:width,screenHeight:height
  });
}
async function clearViewportOverride(){
  await send('Emulation.clearDeviceMetricsOverride');
}
const text=()=>evaluate("document.body.innerText");
async function auditDom(label){
  const raw=await evaluate(`JSON.stringify((()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id).filter(Boolean);const dup=ids.filter((id,i)=>ids.indexOf(id)!==i);const controls=[...document.querySelectorAll('input,select,textarea')].filter(e=>e.type!=='hidden');const labels=[...document.querySelectorAll('label')];const unlabeled=controls.filter(e=>!(e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.closest('label')||(e.id&&labels.some(l=>l.htmlFor===e.id)))).map(e=>e.id||e.outerHTML.slice(0,80));const buttons=[...document.querySelectorAll('button')].filter(b=>!(b.textContent.trim()||b.getAttribute('aria-label')||b.title)).length;return {overflow:document.documentElement.scrollWidth-window.innerWidth,dup:[...new Set(dup)],unlabeled,buttons};})())`);
  const a=JSON.parse(raw);
  assert.ok(a.overflow<=1,label+' tem overflow horizontal de '+a.overflow+'px');
  assert.deepEqual(a.dup,[],label+' tem IDs duplicados');
  assert.deepEqual(a.unlabeled,[],label+' tem controles sem label');
  assert.equal(a.buttons,0,label+' tem botões sem nome acessível');
}

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Page.addScriptToEvaluateOnNewDocument',{source:'globalThis.__CHAMA_TEST__=true;'});
await navigate(BASE+'#home');
await evaluate("localStorage.clear()");
await navigate(BASE+'#home');
await waitFor("document.body.innerText.includes('Pediu? Tá na mão.')","home after reset");

let body=await text();
assert.match(body,/Pediu\? Tá na mão\./);
assert.match(body,/Consultar produtos/);
assert.match(body,/Entender como funciona/);
assert.match(body,/Botijão de cozinha 13 kg/);
assert.match(body,/SEU PEDIDO, SEM FICAR NA DÚVIDA\./);
assert.match(body,/Conhecer os benefícios/);
assert.match(body,/Tenho uma empresa/);
assert.match(body,/Ambiente isolado de teste automatizado/);
const publicP13ReferenceHtml=await evaluate("publicP13PriceReference()");
assert.match(publicP13ReferenceHtml,/Referência de preço/);
assert.match(publicP13ReferenceHtml,/115,90/);
assert.match(publicP13ReferenceHtml,/120,00/);
assert.match(publicP13ReferenceHtml,/125,00/);
assert.match(publicP13ReferenceHtml,/entrega incluída/);
assert.doesNotMatch(publicP13ReferenceHtml,/Gas e Lenheira do JR/);
assert.match(publicP13ReferenceHtml,/revenda disponível e o valor final são confirmados/);
assert.equal(await evaluate("marketingAnalyticsEnabled()"),false);
const marketingContextProbe=JSON.parse(await evaluate("JSON.stringify(marketingAnalyticsContext())"));
assert.equal(marketingContextProbe.source,'');
assert.equal(marketingContextProbe.medium,'');
assert.equal(marketingContextProbe.campaign,'');
assert.equal(marketingContextProbe.content,'');
assert.equal(marketingContextProbe.landingPath,'/#home');
assert.equal(typeof marketingContextProbe.referrerHost,'string');
await auditDom('home');

for(const width of [320,360,390]){
  await setMobileViewport(width);
  await navigate(BASE+'#home');
  await waitFor("document.body.innerText.includes('Pediu? Tá na mão.')","mobile home "+width);
  assert.equal(await evaluate("window.innerWidth"),width,'viewport mobile precisa respeitar '+width+'px');
  await auditDom('home mobile '+width+'px');

  for(const routeName of ['learn','earn','merchants','club','sponsors','order','tracking','contact','privacy','terms']){
    await evaluate("go("+JSON.stringify(routeName)+")");
    await waitFor("document.querySelector('#app') && document.querySelector('#app').innerText.length>20",'mobile '+routeName+' '+width);
    if(routeName==='learn')await waitFor("document.querySelector('.learn-hero') && document.querySelector('.learn-step-grid')",'premium learn mobile '+width);
    await auditDom(routeName+' mobile '+width+'px');
  }
}
await clearViewportOverride();
await navigate(BASE+'#home');
await waitFor("document.body.innerText.includes('Pediu? Tá na mão.')","home after mobile matrix");

assert.equal(
  await evaluate("buildPortalHref('https://revenda.example.com','merchant',{origin:'https://app.example.com',hostname:'app.example.com',pathname:'/gassg/'})"),
  'https://revenda.example.com/?merchant=1#merchant'
);
assert.equal(
  await evaluate("buildPortalHref('https://admin.example.com','admin',{origin:'https://app.example.com',hostname:'app.example.com',pathname:'/gassg/'})"),
  'https://admin.example.com/?admin=1#admin'
);
assert.equal(
  await evaluate("buildPortalHref('https://app.example.com','customer',{origin:'https://revenda.example.com',hostname:'revenda.example.com',pathname:'/gassg/'})"),
  'https://app.example.com/#home'
);
assert.equal(
  await evaluate("buildPortalHref('https://revenda.example.com','merchant',{origin:'http://127.0.0.1:4173',hostname:'127.0.0.1',pathname:'/'})"),
  'http://127.0.0.1:4173/?merchant=1#merchant'
);

assert.equal(
  await evaluate(`(async()=>{const original=window.fetch;window.fetch=(_input,init={})=>new Promise((_resolve,reject)=>{const signal=init.signal;if(signal?.aborted)return reject(signal.reason||new DOMException('Aborted','AbortError'));signal?.addEventListener('abort',()=>reject(signal.reason||new DOMException('Aborted','AbortError')),{once:true})});try{await chamaFetch('/timeout-probe',{},25);return 'NO_TIMEOUT'}catch(error){return error?.code||error?.name||String(error)}finally{window.fetch=original}})()`),
  'NETWORK_TIMEOUT'
);

const retryProbe=JSON.parse(await evaluate(`(async()=>{let attempts=0;const result=await retryAmbiguousOnce(async()=>{attempts++;if(attempts===1){const error=new Error('ACK perdido');error.code='NETWORK_TIMEOUT';throw error}return 'OK'});return JSON.stringify({attempts,result})})()`));
assert.deepEqual(retryProbe,{attempts:2,result:'OK'});

const noRetryProbe=JSON.parse(await evaluate(`(async()=>{let attempts=0;try{await retryAmbiguousOnce(async()=>{attempts++;const error=new Error('regra');error.code='INVALID_ACTION';error.status=400;throw error})}catch(error){return JSON.stringify({attempts,code:error.code})}})()`));
assert.deepEqual(noRetryProbe,{attempts:1,code:'INVALID_ACTION'});

assert.equal(await evaluate("typeof adminAcquisitionMetrics"),'function');
const acquisitionProbeEnvelope=JSON.parse(await evaluate(`(()=>{try{return JSON.stringify({ok:true,value:adminAcquisitionMetrics({acquisitionMetrics:{total:20,customers:14,merchants:6,new:3,contacted:15,qualified:8,converted:4,closed:2,staleNew24h:1,last7d:9,last30d:20,contactRatePct:75,qualificationRatePct:40,conversionRatePct:20,qualifiedToConvertedPct:50,medianFirstContactMinutes:42,campaigns:[{source:'meta',medium:'paid_social',campaign:'sg_launch_customer',total:10,customers:10,merchants:0,contacted:8,qualified:5,converted:3,contactRatePct:80,qualificationRatePct:50,conversionRatePct:30}]}},[])})}catch(error){return JSON.stringify({ok:false,error:String(error?.stack||error)})}})()`));
assert.equal(acquisitionProbeEnvelope.ok,true,acquisitionProbeEnvelope.error);
const acquisitionProbe=acquisitionProbeEnvelope.value;
assert.equal(acquisitionProbe.total,20);
assert.equal(acquisitionProbe.campaigns[0].conversionRatePct,30);
assert.equal(await evaluate("adminMetricPercent(37.5)"),'37,5%');
assert.equal(await evaluate("adminMetricDuration(42)"),'42 min');
const campaignProof=await evaluate("adminAcquisitionCampaigns({generatedAt:'2026-10-17T03:30:00Z',landingViews:40,formViews:20,total:10,customers:10,merchants:0,contacted:8,qualified:5,converted:3,last7d:2,staleNew24h:1,campaigns:[{audience:'customer',source:'meta',medium:'paid_social',campaign:'sg_launch_customer',content:'creative_a',landingViews:40,formViews:20,total:10,qualified:5,converted:3}]})");
assert.match(campaignProof,/Fontes comerciais, sem taxas artificiais/);
assert.match(campaignProof,/Qualificados/);
assert.doesNotMatch(campaignProof,/Entrada → lead|Entrada → form\./);
assert.equal(await evaluate("typeof adminBootstrapAccessMessage"),'function');
assert.match(await evaluate("adminRuntime.bootstrapStatus='not_reserved';adminBootstrapAccessMessage()"),/não corresponde à reserva administrativa inicial/i);
assert.match(await evaluate("adminRuntime.bootstrapStatus='bootstrap_closed';adminBootstrapAccessMessage()"),/outro administrador ativo/i);
assert.match(await evaluate("adminRuntime.bootstrapStatus='unknown';adminBootstrapAccessMessage()"),/não confirmou uma condição válida/i);
assert.match(await evaluate("adminRuntime.bootstrapStatus='not_reserved';adminNoAccessView()"),/Validar acesso novamente/);
assert.match(await evaluate("adminRuntime.bootstrapError='Falha simulada';adminBootstrapErrorView()"),/Nenhuma permissão foi concedida por fallback/);
await evaluate("adminRuntime.bootstrapStatus=null;adminRuntime.bootstrapError=null");

await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false,screenWidth:1366,screenHeight:768});
await evaluate("go('learn')");
await waitFor("document.querySelector('.learn-hero') && document.querySelector('.learn-step-grid')","premium learn route");
assert.equal(await evaluate("(()=>{const c=document.querySelector('.learn-hero .learn-button-primary');if(!c)return false;const r=c.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=window.innerHeight-8;})()"),true,
 'first primary product CTA should be visible without scrolling on a 1366x768 desktop');
assert.equal(await evaluate("(()=>{const c=document.querySelector('.learn-hero .learn-button-outline');if(!c)return false;const r=c.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom<=window.innerHeight-8;})()"),true,
 'guide action should be visible in the initial desktop viewport');
body=await text();
assert.match(body,/Simples para pedir/);
assert.match(body,/Claro para acompanhar/);
assert.match(body,/UMA RELAÇÃO TRANSPARENTE/);
assert.match(body,/A revenda precisa aceitar/);
assert.match(body,/SUA JORNADA, SEM SURPRESAS/);
await evaluate("document.querySelectorAll('.learn-phase')[2].click()");
assert.equal(await evaluate("document.querySelector('.learn-visual').dataset.step"),'3',
 'selecting the third buyer guide step must update the live illustration');
assert.equal(await evaluate("document.querySelector('.learn-phase[aria-pressed=true]')?.textContent.includes('Confirme')"),true);
assert.equal(await evaluate("document.querySelector('[data-learn-step-count]')?.textContent"),'03 / 04');
assert.equal(await evaluate("document.querySelector('[data-learn-scene=\"3\"]')?.hidden"),false,
 'third step must change the illustration, not merely its text');
assert.equal(await evaluate("document.querySelector('[data-learn-scene=\"1\"]')?.hidden"),true);
await evaluate("document.querySelectorAll('.learn-phase')[0].click()");
assert.equal(await evaluate("document.querySelector('.learn-visual').dataset.step"),'1');
await evaluate("(()=>{const b=document.querySelectorAll('.learn-phase')[0];b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));})()");
assert.equal(await evaluate("document.querySelector('.learn-visual').dataset.step"),'2');
assert.equal(await evaluate("document.querySelector('.learn-phase[aria-pressed=true]')?.textContent.includes('Consulte')"),true);
await evaluate("(()=>{const b=document.querySelectorAll('.learn-phase')[1];b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));})()");
assert.equal(await evaluate("document.querySelector('.learn-visual').dataset.step"),'1');
assert.equal(await evaluate("document.querySelectorAll('.learn-product-tile').length"),3);
await evaluate("document.querySelectorAll('.learn-phase')[3].click()");
assert.equal(await evaluate("document.querySelector('[data-learn-stage-cta-label]')?.textContent.trim()"),'Acompanhar meu pedido');
assert.equal(await evaluate("document.querySelectorAll('[data-learn-scene]')[3].hidden"),false);
await evaluate("document.querySelectorAll('.learn-phase')[0].click()");
assert.equal(await evaluate("document.querySelector('[data-learn-stage-cta-label]')?.textContent.trim()"),'Explorar produtos');
await evaluate("document.querySelector('[data-learn-faq-topic=entrega]').click()");
assert.equal(await evaluate("document.querySelectorAll('.learn-faq-items details:not([hidden])').length"),3);
await evaluate("(()=>{const input=document.querySelector('#learn-faq-search');input.value='código';input.dispatchEvent(new Event('input',{bubbles:true}));})()");
assert.equal(await evaluate("document.querySelectorAll('.learn-faq-items details:not([hidden])').length"),1);
assert.equal(await evaluate("document.querySelector('.learn-faq-items details:not([hidden]) summary')?.textContent.includes('entrega')"),true);
await evaluate("(()=>{const input=document.querySelector('#learn-faq-search');input.value='palavra-inexistente';input.dispatchEvent(new Event('input',{bubbles:true}));})()");
assert.equal(await evaluate("document.querySelector('[data-learn-faq-empty]').hidden"),false);
await evaluate("document.querySelector('[data-learn-faq-empty] button').click()");
assert.equal(await evaluate("document.querySelectorAll('.learn-faq-items details:not([hidden])').length"),8);
await auditDom('learn');
await clearViewportOverride();

await evaluate("go('privacy')");
await waitFor("document.body.innerText.includes('Aviso de Privacidade')","privacy route");
body=await text();
assert.match(body,/Seus direitos/);
assert.match(body,/Exercer um direito de privacidade/);
assert.match(body,/IP bruto não é gravado nas tabelas de captação nem na tabela de analytics/i);
await auditDom('privacy');

await evaluate("go('terms')");
await waitFor("document.body.innerText.includes('Termos de Uso')","terms route");
body=await text();
assert.match(body,/Disponibilidade do serviço/);
assert.match(body,/regiões sem oferta ativa não criam cobrança nem reserva de estoque/i);
assert.match(body,/não promete volume de pedidos, faturamento ou renda/i);
await auditDom('terms');

await evaluate("go('contact')");
await waitFor("document.body.innerText.includes('Fale com o TAMÃO')","contact route");
body=await text();
assert.match(body,/Privacidade \/ LGPD/);
await evaluate("document.querySelector('#public-request-kind').value='privacy'; contactKindChanged()");
assert.equal(await evaluate("document.querySelector('#privacy-action-wrap').hidden"),false);
await evaluate("document.querySelector('#public-contact-channel').value='email'; contactChannelChanged()");
assert.equal(await evaluate("document.querySelector('#public-contact-value').type"),'email');
await auditDom('contact');

await evaluate("go('earn')");
await waitFor("document.querySelector('.earn-signature') && document.body.innerText.includes('Indique pessoas.')","earn premium route");
body=await text();
assert.match(body,/Seu link\. Sua indicação\./);
assert.match(body,/Fundo de pacotes/);
assert.match(body,/fundo coletivo/);
assert.match(await evaluate("document.querySelector('.earn-fund-clarity')?.textContent||''"),/R\$ 10,00 irão para o fundo coletivo/);

assert.equal(await evaluate("document.querySelector('[data-earn-fund-total]')?.textContent"),'R$ 10,00');
assert.equal(await evaluate("document.querySelector('.earn-fund-clarity')?.tagName"),'DIV');
await evaluate("earnPremiumFundChoose(500)");
assert.equal(await evaluate("document.querySelector('[data-earn-fund-total]')?.textContent"),await evaluate("BRL.format(50)"));
assert.equal(await evaluate("document.querySelectorAll('[data-earn-fund-preset]')[2]?.getAttribute('aria-pressed')"),'true');
assert.match(await evaluate("document.querySelector('[data-earn-fund-description]')?.textContent||''"),/não para cada participante/);
await evaluate("earnPremiumFundChoose(250)");
assert.equal(await evaluate("document.querySelector('[data-earn-fund-total]')?.textContent"),await evaluate("BRL.format(25)"));
await evaluate("earnPremiumFundChoose(100)");
assert.equal(await evaluate("document.querySelector('[data-earn-fund-total]')?.textContent"),await evaluate("BRL.format(10)"));

assert.match(body,/SIMULADOR DE COMISSÕES/);
assert.equal(await evaluate("document.querySelectorAll('.earn-benefit-board .earn-assurance>article').length"),4);
assert.equal(await evaluate("document.querySelector('.earn-hero .earn-benefit-simulator')!==null"),true);
assert.match(await evaluate("document.querySelector('.earn-faq')?.textContent||''"),/Apenas cadastrar alguém gera comissão/,
 'Condições financeiras e qualificação devem permanecer acessíveis na Rede');
assert.match(body,/Sua empresa em uma Rede local/);
assert.match(body,/comissão recorrente/i);
assert.match(body,/não gera comissão/i);
assert.equal(await evaluate("document.querySelectorAll('.earn-step-grid article').length"),3);
assert.equal(await evaluate("document.querySelectorAll('.earn-faq details').length"),6);
assert.equal(await evaluate("document.querySelectorAll('[data-earn-scenario]').length"),3);
await evaluate("earnPremiumScenarioChoose(10)");
assert.equal(await evaluate("document.querySelector('[data-earn-scenario=\"10\"]')?.getAttribute('aria-pressed')"),'true');
assert.equal(await evaluate("document.querySelector('[data-earn-scenario-total]')?.textContent"),await evaluate("BRL.format(referralExample(120,10))"));
assert.equal(await evaluate("document.querySelector('[data-earn-scenario=\"5\"]')?.getAttribute('aria-pressed')"),'false');
assert.equal(await evaluate("document.querySelectorAll('[data-earn-ticket-preset]').length"),3);
await evaluate("earnPremiumTicketPreset(200)");
assert.equal(await evaluate("document.querySelector('[data-earn-scenario-total]')?.textContent"),await evaluate("BRL.format(referralExample(200,10))"));
assert.equal(await evaluate("document.querySelector('[data-earn-count]')?.textContent"),'10');
assert.equal(await evaluate("document.querySelector('[data-earn-gross]')?.textContent"),await evaluate("BRL.format(200*10)"));
assert.equal(await evaluate("document.querySelector('[data-earn-per-order]')?.textContent"),await evaluate("BRL.format(referralExample(200,1))"));
await evaluate("document.querySelector('[data-earn-ticket]').value='150';earnPremiumUpdateEstimate()");
assert.equal(await evaluate("document.querySelector('[data-earn-scenario-total]')?.textContent"),await evaluate("BRL.format(referralExample(150,10))"));
await evaluate("document.querySelector('[data-earn-ticket]').value='20000';earnPremiumUpdateEstimate()");
assert.equal(await evaluate("document.querySelector('[data-earn-scenario-total]')?.textContent"),'—');
assert.equal(await evaluate("document.querySelector('[data-earn-gross]')?.textContent"),'—');
assert.equal(await evaluate("document.querySelector('[data-earn-per-order]')?.textContent"),'—');
assert.equal(await evaluate("document.querySelector('[data-earn-ticket]')?.getAttribute('aria-invalid')"),'true');
await evaluate("earnPremiumTicketPreset(120)");

assert.equal(await evaluate("document.querySelector('.earn-action-primary')?.getAttribute('onclick')"),"go('refer')");
await auditDom('earn');

await evaluate("go('merchants')");
await waitFor("document.body.innerText.includes('FAÇA AS CONTAS DO SEU JEITO')","merchant commercial route");
body=await text();
assert.match(body,/9%/);
assert.match(body,/6,5%/);
assert.match(body,/Sem exclusividade/);
assert.match(body,/Como o TAMÃO apresenta as opções aos clientes\?/);
assert.match(body,/Saiba exatamente o que a plataforma cobra\./);
assert.equal(await evaluate("document.querySelector('.merchant-v1114-simulator-details')?.open"),false,'a calculadora avançada não deve sobrecarregar a primeira visita');
await evaluate("document.querySelector('.merchant-v1114-simulator-details').open=true");
assert.equal(await evaluate("document.querySelector('.merchant-v1114-simulator-details')?.open"),true,'simulador acessível para fazer as contas');
assert.match(body,/TAMÃO NEGÓCIOS/);
assert.equal(await evaluate("document.querySelector('#merchant-sim-product-cost').value"),'');
assert.equal(await evaluate("document.querySelector('#merchant-sim-contribution').textContent"),'—');
assert.match(await evaluate("document.querySelector('#merchant-sim-costs').textContent"),/Informe o custo do produto/);
await evaluate("document.querySelector('#merchant-sim-orders').value='20'; document.querySelector('#merchant-sim-ticket').value='150'; document.querySelector('#merchant-sim-product-cost').value='100'; document.querySelector('#merchant-sim-delivery-cost').value='5'; document.querySelector('#merchant-sim-payment-cost').value='2'; document.querySelector('#merchant-sim-tax-rate').value='0'; updateMerchantSimulator()");
assert.match(await evaluate("document.querySelector('#merchant-sim-gross').textContent"),/3\.000,00/);
assert.match(await evaluate("document.querySelector('#merchant-sim-fee').textContent"),/270,00/);
assert.match(await evaluate("document.querySelector('#merchant-sim-costs').textContent"),/2\.140,00/);
assert.match(await evaluate("document.querySelector('#merchant-sim-contribution').textContent"),/590,00/);
assert.match(await evaluate("document.querySelector('#merchant-sim-unit').textContent"),/29,50/);
await auditDom('merchant acquisition');

await evaluate("go('home')");
await waitFor("document.body.innerText.includes('Pediu? Tá na mão.')","return home");
await evaluate("quickProduct('WATER20')");
await waitFor("location.hash==='#order'","order route");
await evaluate("document.querySelector('#address').value='Rua <img src=x onerror=window.__xss=1> Teste, 123'; setAddress()");
await waitFor("document.querySelector('.offer-stack')","offers rendered");
await auditDom('order');

const basket=await evaluate("JSON.stringify([...document.querySelectorAll('.cart-item')].map(row=>({name:row.querySelector('.product-left strong').textContent,qty:Number(row.querySelector('.qty strong').textContent)})))");
const parsed=JSON.parse(basket);
assert.equal(parsed.find(x=>x.name==='Botijão de cozinha 13 kg').qty,0);
assert.equal(parsed.find(x=>x.name==='Água 20 L').qty,1);

assert.equal(await evaluate("window.__xss===undefined"),true);
await evaluate("checkout('A')");
await waitFor("location.hash==='#tracking' && document.body.innerText.includes('Aguardando parceiro')","tracking pending");
assert.equal(await evaluate("window.__xss===undefined"),true);
await auditDom('tracking pending');

await evaluate("setMode('merchant')");
await waitFor("location.hash==='#merchant' && document.querySelector('.order-card.new')","merchant pending card");
await evaluate("document.querySelector('.order-card.new .primary').click()");
await waitFor("document.body.innerText.includes('Confirmar saída')","merchant preparing");
await auditDom('merchant preparing');

await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('Em preparação')","customer preparing");
body=await text();
assert.match(body,/Revenda Parceira A/);
await auditDom('customer preparing');

await evaluate("setMode('merchant')");
await waitFor("document.body.innerText.includes('Confirmar saída')","merchant dispatch action");
await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Confirmar saída')).click()");
await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('A caminho')","customer out for delivery");

await evaluate("setMode('merchant')");
await waitFor("document.body.innerText.includes('Estou chegando')","merchant arriving action");
await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Estou chegando')).click()");
await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('Código de recebimento')","customer PIN");
body=await text();
const pin=(body.match(/Código de recebimento:\s*(\d{4})/)||[])[1];
assert.ok(pin,'Código de recebimento não encontrado');

await evaluate("setMode('merchant')");
await waitFor("document.querySelector('.pin-input') && document.querySelector('input[id^=paid-]')","merchant PIN and payment confirmation");
await evaluate("document.querySelector('input[id^=paid-]').checked=true; document.querySelector('.pin-input').value='0000'; [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Confirmar entrega')).click()");
await waitFor("document.querySelector('.pin-input')","wrong PIN keeps order open");
await evaluate("document.querySelector('input[id^=paid-]').checked=true; document.querySelector('.pin-input').value="+JSON.stringify(pin)+"; [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Confirmar entrega')).click()");
await waitFor("document.body.innerText.includes('Nenhum pedido ativo')","merchant order closes");

await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('Concluído')","customer settled");
body=await text();
assert.match(body,/cashback/i);

await evaluate("go('club')");
await waitFor("document.body.innerText.includes('CLUBE TAMÃO')","club route");
body=await text();
assert.match(body,/R\$\s*7,65/);
await auditDom('club');

await evaluate("go('refer')");
await waitFor("document.body.innerText.includes('Seu próximo convite pode abrir novas portas.')","referral route");
body=await text();
assert.match(body,/Tudo acompanhado em um só lugar/);
assert.match(body,/R\$\s*24,00/);
assert.match(body,/A comissão de 2% pode se repetir a cada compra válida/i);
assert.match(body,/Compras posteriores também podem gerar comissão/i);
assert.equal(await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Saque Pix ainda não disponível')&&b.disabled)"),false);
await evaluate("document.querySelector('#ref-sim-clients').value='25'; document.querySelector('#ref-sim-ticket').value='150'; updateReferralSimulator()");
assert.match(await evaluate("document.querySelector('#ref-sim-total').textContent"),/75,00/);
// A route redraw (for example, after a background module loads) must not
// reset a visitor's simulated values to the default R$ 24,00.
await evaluate("render()");
assert.deepEqual(await evaluate("[document.querySelector('#ref-sim-clients').value,document.querySelector('#ref-sim-ticket').value]"),['25','150']);
assert.match(await evaluate("document.querySelector('#ref-sim-total').textContent"),/75,00/);
assert.match(await evaluate("document.querySelector('#ref-sim-detail').textContent"),/25 compras elegíveis/);
await auditDom('refer');

// Commercial merchant acquisition leads to actual authenticated signup.
// The isolated demo stays in its own test origin; do not advertise it as a
// buyer/merchant production checkout or navigate away from the test browser.
await evaluate("go('merchants')");
await waitFor("document.querySelector('.merchant-landing-premium') && [...document.querySelectorAll('button')].some(b=>b.getAttribute('onclick')==='openMerchantPortal(true)')","merchant commercial registration entry");
assert.equal(await evaluate("document.querySelector('a.merchant-demo-link')===null"),true,
 'public merchant acquisition must not expose the separate test simulator');
assert.match(await text(),/Cadastrar minha revenda/);
assert.equal(await evaluate("liveRequested()"),false,
 'isolated QA page must never initialize real checkout');
await auditDom('merchant commercial entry');

// Internal pilot on GitHub Pages reuses the proven simulation engine with a
// single JR supplier. Exercise the complete customer ↔ merchant path separately.
await evaluate("globalThis.CHAMA_INTERNAL_PILOT=true; reset(); render()");
await waitFor("document.body.innerText.includes('AMBIENTE INTERNO') && document.body.innerText.includes('Gas e Lenheira do JR')","internal pilot home");
assert.equal(await evaluate("document.querySelector('a.merchant-demo-link')===null"),true,
 'the internal pilot must not link to itself as a separate demonstration');
body=await text();
assert.match(body,/115,90/);
assert.match(body,/AMBIENTE INTERNO/);
assert.equal(await evaluate("state.merchants.length"),1);
assert.equal(await evaluate("state.merchants[0].id"),'JR-PILOT');
assert.equal(await evaluate("state.merchants[0].priceP13"),120);
assert.deepEqual(
  JSON.parse(await evaluate("JSON.stringify(state.merchants[0].pricingP13)")),
  {mode:'range',min:115.9,preferred:120,max:125,strategy:'balanced'}
);
assert.equal(await evaluate("productPrice(state.merchants[0],'P13',1)"),117.95);

await evaluate("go('merchants')");
await waitFor("document.body.innerText.includes('Abrir ambiente interno') && document.body.innerText.includes('TAMÃO NEGÓCIOS')","pilot merchant conversion landing");
body=await text();
assert.match(body,/Sem exclusividade/);
assert.match(body,/FAÇA AS CONTAS DO SEU JEITO/);
await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Abrir ambiente interno')).click()");
await waitFor("location.hash==='#merchant' && document.body.innerText.includes('PAINEL DA REVENDA — AMBIENTE INTERNO')","pilot merchant CTA");

// JR now starts with the confirmed commercial range. Change only the
// simulated strategy to prove that the engine remains inside the authorized bounds.
assert.equal(await evaluate("document.querySelector('.merchant-demo-settings')?.open"),false,
 'pricing is secondary in the merchant demo and starts collapsed');
await evaluate("document.querySelector('.merchant-demo-settings').open=true");
await waitFor("document.body.innerText.includes('Faixa automática de preço')","pilot confirmed pricing range visible");
await evaluate("document.querySelector('#m-pricing-strategy').value='volume'; merchantUpdate('JR-PILOT')");
assert.deepEqual(
  JSON.parse(await evaluate("JSON.stringify(state.merchants[0].pricingP13)")),
  {mode:'range',min:115.9,preferred:120,max:125,strategy:'volume'}
);
assert.equal(await evaluate("productPrice(state.merchants[0],'P13',1)"),115.9);

await evaluate("setMode('customer'); go('home')");

await evaluate("quickProduct('P13')");
await waitFor("location.hash==='#order'","pilot order route");
await evaluate("document.querySelector('#address').value='Rua Piloto Interno, 100'; setAddress()");
await waitFor("document.body.innerText.includes('OPÇÃO DISPONÍVEL AGORA')","pilot single supplier offer");
body=await text();
assert.match(body,/Simulação operacional/);
assert.match(body,/115,90/);
assert.doesNotMatch(body,/Parceiro local verificado/);
assert.equal(await evaluate("offers().length"),1);
assert.deepEqual(JSON.parse(await evaluate("JSON.stringify(offers()[0].roles)")),['Disponível agora']);

await evaluate("checkout('JR-PILOT')");
await waitFor("location.hash==='#tracking' && document.body.innerText.includes('Aguardando parceiro')","pilot tracking pending");
await evaluate("setMode('merchant')");
await waitFor("document.body.innerText.includes('PAINEL DA REVENDA — AMBIENTE INTERNO') && document.querySelector('.order-card.new')","pilot merchant pending");
body=await text();
assert.match(body,/não alteram a operação pública/);
await evaluate("document.querySelector('.order-card.new .primary').click()");
await waitFor("document.body.innerText.includes('Confirmar saída')","pilot merchant accepted");
await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Confirmar saída')).click()");
await waitFor("document.body.innerText.includes('Estou chegando')","pilot dispatched");
await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Estou chegando')).click()");

await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('Código de recebimento')","pilot customer PIN");
body=await text();
const pilotPin=(body.match(/Código de recebimento:\s*(\d{4})/)||[])[1];
assert.ok(pilotPin,'Código de recebimento do piloto não encontrado');
assert.match(body,/Gas e Lenheira do JR/);

await evaluate("setMode('merchant')");
await waitFor("document.querySelector('.pin-input') && document.querySelector('input[id^=paid-]')","pilot merchant delivery");
await evaluate("document.querySelector('input[id^=paid-]').checked=true; document.querySelector('.pin-input').value="+JSON.stringify(pilotPin)+"; [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Confirmar entrega')).click()");
await waitFor("document.body.innerText.includes('Nenhum pedido ativo')","pilot merchant settled");

await evaluate("setMode('customer'); go('tracking')");
await waitFor("document.body.innerText.includes('Concluído')","pilot customer settled");
body=await text();
assert.match(body,/R\$\s*1,15/);

assert.deepEqual(pageErrors,[],`Chrome registrou erros: ${pageErrors.join(' | ')}`);

console.log('E2E Chrome passou: fluxo padrão + faixa comercial JR 115,90/120/125 + P13 até settlement e cashback.');
ws.close();
