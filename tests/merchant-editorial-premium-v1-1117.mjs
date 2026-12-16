import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const growth=read('js/growth.js');
const lazy=read('js/merchant-public-plans.js');
const css=read('css/merchant-landing-executive.css');
const sw=read('sw.js');

new vm.Script(growth,{filename:'js/growth.js'});
const helperStart=lazy.indexOf('function merchantPlanTicketPreview(value){');
const helperEnd=lazy.indexOf('\nglobalThis.merchantPlanTicketPreview=merchantPlanTicketPreview;',helperStart);
assert.ok(helperStart>0&&helperEnd>helperStart,'Quick comparison helper must be isolated and readable');

const money=value=>'R$ '+Number(value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const tickets=[100,120,200].map(value=>({
 value,
 attrs:{'aria-pressed':String(value===120)},
 getAttribute(name){return name==='data-merchant-ticket'?String(this.value):this.attrs[name]},
 setAttribute(name,value){this.attrs[name]=String(value)}
}));
const reference=[{textContent:''},{textContent:''},{textContent:''},{textContent:''},{textContent:''}];
const savings=[100,150,200,250].map(bps=>({
 bps,textContent:'',
 getAttribute(name){return name==='data-merchant-saving-bps'?String(this.bps):null}
}));
const section={querySelectorAll(selector){
 if(selector==='[data-merchant-ticket]')return tickets;
 if(selector==='[data-merchant-order-ticket]')return reference;
 if(selector==='[data-merchant-saving-bps]')return savings;
 throw new Error('Unknown query '+selector);
}};
const context={
 document:{getElementById:id=>id==='merchant-plans'?section:null},
 BRL:{format:money}
};
vm.runInNewContext(lazy.slice(helperStart,helperEnd)+';this.preview=merchantPlanTicketPreview;',context);
assert.equal(context.preview(200),true);
assert.deepEqual(tickets.map(b=>b.attrs['aria-pressed']),['false','false','true']);
assert.ok(reference.every(item=>item.textContent==='R$ 200,00'));
assert.deepEqual(savings.map(x=>x.textContent),['R$ 2,00','R$ 3,00','R$ 4,00','R$ 5,00']);
assert.equal(context.preview(100),true);
assert.deepEqual(tickets.map(b=>b.attrs['aria-pressed']),['true','false','false']);
assert.deepEqual(savings.map(x=>x.textContent),['R$ 1,00','R$ 1,50','R$ 2,00','R$ 2,50']);
assert.equal(context.preview(99),false,'Invalid or unlisted ticket must not change the visible rates');
assert.equal(context.preview('abc'),false);
assert.equal(context.preview(120),true);
assert.deepEqual(savings.map(x=>x.textContent),['R$ 1,20','R$ 1,80','R$ 2,40','R$ 3,00']);
assert.deepEqual(tickets.map(b=>b.attrs['aria-pressed']),['false','true','false']);

const start=growth.indexOf('function tamaoMerchantExecutiveStyles(){');
const end=growth.indexOf('\nfunction currentMerchantPilotInviteToken(){',start);
assert.ok(start>=0&&end>start);
const source=growth.slice(start,end);
const merchantPlans=[
 {key:'flex_daily',name:'Flex Diário',bps:900,cents:0},
 {key:'credit_01990',name:'Essencial',bps:800,cents:1990},
 {key:'credit_04990',name:'Popular',bps:750,cents:4990},
 {key:'credit_09990',name:'Profissional',bps:700,cents:9990},
 {key:'credit_19990',name:'Alto Volume',bps:650,cents:19990}
];
const render=plans=>vm.runInNewContext(source+';merchantsLanding()',{
 globalThis:{merchantPortalRequested:()=>false,CHAMA_INTERNAL_PILOT:false},
 MERCHANT_PUBLIC_BILLING_PLANS:plans,
 policyPercent:rate=>Number(rate*100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%',
 merchantMarginExample:()=>({gross:6000,chamaFee:540}),
 prelaunchMerchantLeadSection:()=>'<form id="partner-interest"></form>',
 BRL:{format:money},shell:html=>html
});
const html=render(merchantPlans);
assert.match(html,/merchant-landing-v1117/);

assert.doesNotMatch(html,/merchant-v1118-receipt|data-merchant-compare-plan=/,
 'The receipt must load only on merchant visit, not in customer initial JS');
assert.match(growth,/merchantPlanReceiptHydrate/);
assert.match(lazy,/function merchantPlanReceiptHydrate\(\)/);
assert.match(lazy,/function merchantPlanReceiptPreview\(key,ticketValue\)/);
assert.match(lazy,/grid.insertAdjacentElement\('afterend',receipt\)/);
assert.match(lazy,/setTimeout\(merchantPlanReceiptHydrate,0\)/);
assert.ok(css.includes('.merchant-v1118-receipt-numbers'));

assert.match(html,/merchant-v1117-ticketbar/);
assert.equal((html.match(/data-merchant-ticket="/g)||[]).length,3);
assert.match(html,/globalThis\.merchantPlanTicketPreview\?\.\(100\)/);
assert.match(growth,/merchant-public-plans\.js\?v=1123/);
assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
assert.equal((html.match(/data-merchant-saving-bps="/g)||[]).length,4);
assert.equal((html.match(/O crédito abate taxas; a redução depende do plano ativo e do saldo/g)||[]).length,0,
  'Identical disclaimers must not repeat in each card');
assert.match(html,/Como funciona o pré-pago\?/);
assert.match(lazy,/merchant-v1122-selected/);
assert.match(lazy,/Ver taxa e saldo/);
assert.ok(css.includes('.merchant-v1115-plan.merchant-v1122-selected'));

assert.match(html,/data-merchant-saving-bps="250">R\$ 3,00/);
assert.match(html,/merchant-v1115-plan-featured[\s\S]*?Alto Volume/);
assert.match(html,/MAIOR REDUÇÃO DE TAXA/);
assert.match(html,/FLEX DIÁRIO · SEM RECARGA/);
assert.match(html,/Crédito antecipado/);
assert.match(html,/Condições conferidas no catálogo oficial|Valores de referência\. Confira as taxas/);
assert.ok(html.includes('onclick="openMerchantPortal(true)"'),'All options must keep actual signup');
assert.doesNotMatch(html,/Pedidos garantidos|mensalidade obrigatória|Renda garantida/);

for(const cls of ['.merchant-landing-v1117','.merchant-v1117-ticketbar',
 '.merchant-v1117-ticketbar-controls button[aria-pressed="true"]',
 '.merchant-landing-v1117 .merchant-v1115-plan-featured',
 '.merchant-landing-v1117 .merchant-v1114-index']){
 assert.ok(css.includes(cls),'Missing premium design token '+cls);
}
assert.ok(css.includes('prefers-reduced-motion:reduce'));
assert.ok(css.includes('@media(max-width:520px)'));
assert.ok(css.includes(':focus-visible'));
const cacheVersion=/\bconst CACHE='tamao-sg-v1\.(\d+)'/.exec(sw);
assert.ok(cacheVersion&&Number(cacheVersion[1])>=1123,'service worker must retain a numeric cache version no older than 1123');

const startReceipt=lazy.indexOf('function merchantPlanReceiptPreview(key,ticketValue){');
const endReceipt=lazy.indexOf('globalThis.merchantPlanReceiptPreview=merchantPlanReceiptPreview;',startReceipt);
assert.ok(startReceipt>0&&endReceipt>startReceipt,'Receipt helper must stay in lazy module');
const makeChoice=(key,bps,credit,name)=>{
 const attrs={'data-merchant-compare-plan':key,'data-merchant-plan-bps':String(bps),
  'data-merchant-plan-credit-cents':String(credit),'data-merchant-plan-name':name,
  'aria-pressed':String(key==='credit_01990')};
 return {getAttribute:k=>attrs[k],setAttribute:(k,v)=>{attrs[k]=String(v)}};
};
const choices=[makeChoice('credit_01990',800,1990,'Essencial'),makeChoice('credit_04990',750,4990,'Popular')];
const receiptOutputs=Object.fromEntries(['plan','flex','fee','saving','credit','balance','status'].map(k=>[k,{textContent:''}]));
const receiptTicket=[{getAttribute:k=>k==='aria-pressed'?'true':k==='data-merchant-ticket'?'120':null}];
const receiptSection={
 getAttribute:k=>k==='data-merchant-flex-bps'?'900':null,
 querySelectorAll:s=>{
  if(s==='[data-merchant-compare-plan]')return choices;
  if(s==='[data-merchant-ticket]')return receiptTicket;
  const match=/^\[data-merchant-receipt-([a-z]+)\]$/.exec(s);
  if(match&&receiptOutputs[match[1]])return [receiptOutputs[match[1]]];
  throw new Error('Unexpected receipt selector '+s);
 }
};
const receiptContext={BRL:{format:money},document:{getElementById:k=>
 k==='merchant-plans'?receiptSection:k==='merchant-plan-receipt'?{}:null}};
vm.runInNewContext(lazy.slice(startReceipt,endReceipt)+';this.receiptPreview=merchantPlanReceiptPreview;',receiptContext);
assert.equal(receiptContext.receiptPreview('credit_01990',200),true);
assert.equal(receiptOutputs.flex.textContent,'R$ 18,00');
assert.equal(receiptOutputs.fee.textContent,'R$ 16,00');
assert.equal(receiptOutputs.saving.textContent,'R$ 2,00');
assert.equal(receiptOutputs.balance.textContent,'R$ 3,90');
assert.equal(receiptContext.receiptPreview('credit_04990',120),true);
assert.equal(receiptOutputs.fee.textContent,'R$ 9,00');
assert.equal(receiptOutputs.balance.textContent,'R$ 40,90');
assert.equal(choices[1].getAttribute('aria-pressed'),'true');
assert.equal(choices[0].getAttribute('aria-pressed'),'false');

assert.equal(receiptContext.receiptPreview('invalid',120),false);
choices[1].setAttribute('data-merchant-plan-credit-cents','100');
assert.equal(receiptContext.receiptPreview('credit_04990',200),true);
assert.equal(receiptOutputs.balance.textContent,'Saldo insuficiente');
assert.match(receiptOutputs.status.textContent,/Saldo insuficiente/);
assert.doesNotMatch(lazy.slice(startReceipt,endReceipt),/fetch\(|\.rpc\(|merchant-billing-pix/);


assert.match(lazy,/function merchantPlanCoverageCount\(ticket,bps,cents\)/);
assert.match(lazy,/function merchantPlanCoverageRefresh\(ticket\)/);
assert.match(lazy,/merchant-v1119-ways-grid/);
assert.match(lazy,/data-merchant-way-signup/);
assert.match(lazy,/data-merchant-receipt-coverage/);
assert.match(growth,/merchant-v1119-conversion-actions/);
for(const cls of ['.merchant-v1119-coverage','.merchant-v1119-ways-grid',
 '.merchant-v1119-receipt-coverage','.merchant-v1119-conversion-actions'])
 assert.ok(css.includes(cls),'Missing premium V1.1119 UI '+cls);
const coverageStart=lazy.indexOf('function merchantPlanCoverageCount(ticket,bps,cents){');
const coverageEnd=lazy.indexOf('function merchantPlanCoverageRefresh(ticket){',coverageStart);
assert.ok(coverageStart>0&&coverageEnd>coverageStart);
const coverageContext={};
vm.runInNewContext(lazy.slice(coverageStart,coverageEnd)+';this.count=merchantPlanCoverageCount;',coverageContext);
assert.equal(coverageContext.count(120,800,1990),2);
assert.equal(coverageContext.count(200,800,1990),1);
assert.equal(coverageContext.count(100,650,19990),30);
assert.equal(coverageContext.count(120,700,9990),11);
assert.equal(coverageContext.count(120,0,1990),null);
assert.equal(coverageContext.count(120,800,-1),null);
assert.equal(coverageContext.count(0.99,800,1990),null);
assert.equal(coverageContext.count(125.90,800,1990),1);
assert.equal(coverageContext.count(125.90,650,19990),24);
assert.doesNotMatch(lazy.slice(coverageStart,coverageEnd),/fetch\(|\.rpc\(|billing-pix/);


new vm.Script(lazy,{filename:'js/merchant-public-plans.js'});
assert.ok(css.includes('merchant-landing-v1117 .merchant-landing-premium-copy{justify-content:flex-start'),'Desktop CTA must remain above fold after brand preview');
assert.match(lazy,/function merchantBrandPreviewHydrate\(\)/);
assert.match(lazy,/function merchantPlanCustomTicketPreview\(value\)/);
assert.match(lazy,/input\.addEventListener\('change'/);
assert.match(lazy,/display\.textContent=value\|\|'Sua revenda'/);
assert.match(lazy,/merchantPreviewAmount\|\|activeTicket/);
assert.match(lazy,/input\.inputMode='decimal'/);
assert.match(lazy,/merchant-v1120-brand-demo/);
assert.match(lazy,/merchant-v1120-custom-ticket/);
for(const cls of ['.merchant-v1120-brand-demo','.merchant-v1120-brand-input',
 '.merchant-v1120-custom-ticket','.merchant-v1120-brand-name'])
 assert.ok(css.includes(cls),'V1.1120 UI missing '+cls);

const customStart=lazy.indexOf('function merchantPlanCustomTicketPreview(value){');
const customEnd=lazy.indexOf('function merchantPlanCustomTicketChange(input){',customStart);
assert.ok(customStart>0&&customEnd>customStart);
const customRefs=[{textContent:''}];
const customSavings=[{getAttribute:k=>k==='data-merchant-saving-bps'?'100':null,textContent:''}];
const customButtons=[{pressed:'',setAttribute(k,v){if(k==='aria-pressed')this.pressed=v}}];
const customSection={
 getAttribute:k=>k==='data-merchant-flex-bps'?'900':null,
 querySelectorAll:sel=>sel==='[data-merchant-ticket]'?customButtons:
  sel==='[data-merchant-order-ticket]'?customRefs:
  sel==='[data-merchant-saving-bps]'?customSavings:[],
 querySelector:sel=>sel==='[data-merchant-compare-plan][aria-pressed="true"]'?
  {getAttribute:()=> 'credit_01990'}:null
};
const customCalls=[];
const customCtx={document:{getElementById:id=>id==='merchant-plans'?customSection:null},
 BRL:{format:money},
 merchantPlanReceiptPreview:(key,ticket)=>{customCalls.push(['receipt',key,ticket]);return true},
 merchantPlanCoverageRefresh:ticket=>{customCalls.push(['coverage',ticket]);return true}};
customCtx.globalThis=customCtx;
vm.runInNewContext(lazy.slice(customStart,customEnd)+';this.customPreview=merchantPlanCustomTicketPreview;',customCtx);
assert.equal(customCtx.customPreview('125,90'),true);
assert.equal(customRefs[0].textContent,'R$ 125,90');
assert.equal(customSavings[0].textContent,'R$ 1,26');
assert.equal(customCtx.merchantPreviewAmount,125.9);
assert.equal(customCalls[0][1],'credit_01990');
assert.equal(customCalls[0][2],125.9);
assert.equal(customCtx.customPreview('0,99'),false);
assert.equal(customCtx.customPreview('10000,01'),false);
assert.equal(customCtx.customPreview('125,999'),false);
assert.equal(customCtx.customPreview('<svg onload=alert(1)>'),false);
assert.doesNotMatch(lazy.slice(customStart,customEnd),/fetch\(|localStorage|sessionStorage|\.rpc\(/);

const brandStart=lazy.indexOf('function merchantBrandPreviewHydrate(){');
const brandEnd=lazy.indexOf('globalThis.merchantBrandPreviewHydrate=merchantBrandPreviewHydrate;',brandStart);
assert.ok(brandStart>0&&brandEnd>brandStart);
const brandListeners={};
const brandInput={value:'',addEventListener:(name,cb)=>{brandListeners[name]=cb}};
const brandName={textContent:''},brandLetter={textContent:''};
const brandBlock={className:'',innerHTML:'',querySelector:s=>
 s==='input'?brandInput:s==='.merchant-v1120-brand-name'?brandName:
 s==='.merchant-v1120-brand-monogram'?brandLetter:null};
let appended=null;
const intro={insertAdjacentElement:(position,node)=>{assert.equal(position,'afterend');appended=node}};
const showcase={querySelector:s=>
 s==='.merchant-v1120-window-intro'||s==='.merchant-v1112-window-intro'?intro:
 s==='.merchant-v1120-brand-demo'?appended:null};
const brandCtx={document:{
 querySelector:s=>s==='.merchant-v1112-window'?showcase:null,
 createElement:tag=>{assert.equal(tag,'div');return brandBlock}
}};
brandCtx.globalThis=brandCtx;
vm.runInNewContext(lazy.slice(brandStart,brandEnd)+';this.brandPreview=merchantBrandPreviewHydrate;',brandCtx);
assert.equal(brandCtx.brandPreview(),true);
brandInput.value='<img src=x onerror=alert(1)>';
brandListeners.input();
assert.equal(brandName.textContent,'<img src=x onerror=alert(1)>');
assert.equal(brandLetter.textContent,'<');
assert.ok(!brandBlock.innerHTML.includes('onerror=alert'));
assert.equal(brandCtx.brandPreview(),true,'Hydration is idempotent');
assert.doesNotMatch(lazy.slice(brandStart,brandEnd),/fetch\(|localStorage|sessionStorage|\.rpc\(/);


// V1.1123: interactive executive tour is self-contained, read-only and keyboard accessible.
assert.doesNotMatch(html,/merchant-v1123-tour-tabs/,'Tour belongs to the merchant-only lazy module');
assert.match(lazy,/function merchantExecutiveTourHydrate\(\)/);
assert.match(lazy,/merchantExecutiveTourHydrate\(\);\s*const section=document\.getElementById/);
assert.match(lazy,/role="tablist"/);
assert.match(lazy,/aria-controls="merchant-v1123-view-pedidos"/);
assert.match(lazy,/aria-controls="merchant-v1123-view-financeiro"/);
assert.match(lazy,/aria-labelledby/);
assert.match(lazy,/event\.key==='ArrowRight'/);
assert.match(lazy,/event\.key==='ArrowLeft'/);
for(const selector of ['.merchant-v1123-tour-tabs','.merchant-v1123-tour-panel[hidden]',
 '.merchant-v1123-tour-steps','.merchant-v1123-money-grid',
 '.merchant-v1123-tour-tabs button:focus-visible'])
 assert.ok(css.includes(selector),'Missing V1.1123 premium tour style '+selector);
assert.match(lazy,/Sua venda pertence à sua revenda/);
assert.match(lazy,/Você aceita quando puder/);
assert.match(lazy,/Recebimento direto/);
const tourStart=lazy.indexOf('function merchantExecutiveTourHydrate(){');
const tourEnd=lazy.indexOf('globalThis.merchantExecutiveTourHydrate=merchantExecutiveTourHydrate;',tourStart);
assert.ok(tourStart>0&&tourEnd>tourStart);
const tourSource=lazy.slice(tourStart,tourEnd);
assert.doesNotMatch(tourSource,/fetch\(|localStorage|sessionStorage|\.rpc\(|\.insert\(|\.update\(/);
const tourTabs=['vitrine','pedidos','financeiro'].map(key=>{
 const attrs={'data-merchant-tour-tab':key,'aria-selected':'false'};
 return {
  attrs,handlers:{},tabIndex:-1,focused:false,
  getAttribute(name){return this.attrs[name]},
  setAttribute(name,value){this.attrs[name]=String(value)},
  addEventListener(name,handler){this.handlers[name]=handler},
  focus(){this.focused=true}
 };
});
let tourNode=null;
const built=[];
function makeTourNode(tag){
 const node={tag,className:'',id:'',innerHTML:'',hidden:false,children:[],attrs:{},
  setAttribute(name,value){this.attrs[name]=String(value)},
  appendChild(child){this.children.push(child)},
  insertAdjacentElement(where,child){assert.equal(where,'afterend');this.after=child},
  querySelectorAll(selector){
   if(selector==='[role="tab"]'&&this===tourNode)return tourTabs;
   return [];
  }};
 built.push(node);
 return node;
}
const tourIntro={insertAdjacentElement(where,node){assert.equal(where,'afterend');tourNode=node}};
const tourBrand={},tourProducts={},tourControlbar={};
const tourShowcase={querySelector(selector){
 return {
  '.merchant-v1123-tour':tourNode,
  '.merchant-v1112-window-intro':tourIntro,
  '.merchant-v1120-brand-demo':tourBrand,
  '.merchant-v1113-products':tourProducts,
  '.merchant-v1113-controlbar':tourControlbar
 }[selector]||null;
}};
const tourContext={document:{
 querySelector(selector){return selector==='.merchant-v1112-window'?tourShowcase:null},
 createElement:makeTourNode
}};
tourContext.globalThis=tourContext;
vm.runInNewContext(tourSource+';this.runTour=merchantExecutiveTourHydrate;',tourContext);
assert.equal(tourContext.runTour(),true);
assert.equal(built.length,4,'Only navigation and 3 read-only panels created');
assert.equal(tourTabs[0].getAttribute('aria-selected'),'true');
assert.equal(built[1].hidden,false);
assert.equal(built[2].hidden,true);
assert.equal(built[3].hidden,true);
assert.equal(built[1].children.length,3,'Existing brand, product and control panels reused');
tourTabs[1].handlers.click();
assert.equal(tourTabs[1].getAttribute('aria-selected'),'true');
assert.equal(built[1].hidden,true);
assert.equal(built[2].hidden,false);
let prevented=false;
tourTabs[1].handlers.keydown({key:'ArrowRight',preventDefault(){prevented=true}});
assert.equal(prevented,true);
assert.equal(tourTabs[2].getAttribute('aria-selected'),'true');
assert.equal(built[3].hidden,false);
assert.equal(tourTabs[2].focused,true);
tourTabs[2].handlers.keydown({key:'Home',preventDefault(){}});
assert.equal(tourTabs[0].getAttribute('aria-selected'),'true');
assert.equal(built[1].hidden,false);
assert.equal(tourContext.runTour(),true,'Tour hydration must be idempotent');
assert.equal(built.length,4,'No duplicate panels on refresh');

console.log('V1.1117 PASS: premium art direction, live billing plan integrity, accessible one-tap savings and real signup.');
