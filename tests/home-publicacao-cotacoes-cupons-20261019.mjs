import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const home=read('js/home-showcase.js');
const customer=read('js/customer.js');
const css=read('css/marketing-premium.css');
new vm.Script(home,{filename:'js/home-showcase.js'});
new vm.Script(customer,{filename:'js/customer.js'});
assert.ok(!home.includes('Os preços reais substituem as referências automaticamente'));
assert.ok(!home.includes('const savingGuide=')&&!home.includes('city-price-shopping-steps'),
 'Quote board must not duplicate the compact Club/Network section.');
assert.ok(!home.includes('class="city-price-place"'),'City is identified only once in the title.');
assert.match(home,/tamao-home-coupon-rail/);
assert.match(home,/Ver cupons e Clube/);
assert.match(home,/Consulta por CEP|consulta por CEP|consulte ofertas|consulte as ofertas/i);
assert.match(home,/snapshot.real===true/);
assert.match(home,/snapshot.notAQuote===true/);
assert.ok(!home.slice(home.indexOf('function homeRegionalPriceBoard('),
 home.indexOf('// Count only fresh')).includes('homeQuoteCouponRail()+'),
 'The quote must not repeat the Club promotion on the same home page');
const from=customer.indexOf('function home(){');
const to=customer.indexOf('\nfunction orderPage(){',from);
const homePage=customer.slice(from,to);
assert.ok(from>=0&&to>from);
assert.match(homePage,/COMPRE BEM. ECONOMIZE MAIS. COMPARTILHE./);
assert.ok(!homePage.includes('PRIMEIRO ESCOLHA. DEPOIS, CONFIRA A ENTREGA.'));
assert.ok(homePage.indexOf('homeRegionalPriceBoard(homeRegion)')<
  homePage.indexOf('home-discover-grid'),'quotes must appear before full catalog');
assert.match(homePage,/Cupons, cashback e Clube/);
for(const rule of ['.tamao-home-coupon-rail','.city-price-research-grid',
  '.tamao-home-checkout-compare']){
  assert.ok(css.includes(rule),'missing responsive CSS '+rule);
}

const money={format:value=>'R$ '+Number(value).toFixed(2)};
const quoteContext=vm.createContext({
  globalThis:{liveRuntime:{},liveReady:()=>false},
  BRL:money,
  PUBLIC_P13_REFERENCE:{minimum:115.90,usual:120,maximum:125},
  products:{P13:{name:'Gás P13'},WATER20:{name:'Água 20 L'},WOOD:{name:'Lenha'}},
  customerProductName:(code,obj)=>obj?.name||code,
  esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;'),
  Date
});
vm.runInContext(home+';this.priceBoard=homeRegionalPriceBoard;',quoteContext);
const local=quoteContext.priceBoard({city:'São Gabriel',state:'RS'});
assert.match(local,/Sem ofertas confirmadas em São Gabriel\/RS/);
assert.doesNotMatch(local,/Ver cupons e Clube/,
 'Standalone quote cannot duplicate the separate Clube offer');
assert.doesNotMatch(local,/R\$ 115.90|R\$ 15.90|R\$ 25.00|REFERÊNCIA LOCAL|15\/10\/2026/,
  'historical research must not appear as a public price');
assert.ok(!local.includes('Os preços reais substituem as referências'));
assert.ok(!local.includes('class="city-price-card verified"'));
const elsewhere=quoteContext.priceBoard({city:'Santa Maria',state:'RS'});
assert.ok(!elsewhere.includes('R$ 115.90'),'research must not be used as other-city price');
quoteContext.globalThis.liveRuntime.cityPriceSnapshot={
 source:'public_city_price_board_v1_341',city:'São Gabriel',state:'RS',
 real:true,notAQuote:true,checkedAt:new Date().toISOString(),
 products:[{code:'WATER20',fromCents:1690,toCents:1690,merchantCount:1}]
};
const eligible=quoteContext.priceBoard({city:'São Gabriel',state:'RS'});
assert.match(eligible,/class="city-price-card verified"/);
assert.match(eligible,/R\$ 16\.90/);
assert.match(eligible,/PREÇO DE REVENDA/);
assert.match(eligible,/Preço final, descontos e entrega são confirmados/);
assert.ok(!eligible.includes('Pesquisa local informada em 15/10/2026.'),
 'eligible current data must replace local research');
// With the public home template, show each verified price or range once.
quoteContext.globalThis.document={getElementById:id=>id==='home-finder-template'?{}:null};
quoteContext.globalThis.liveRuntime.cityPriceSnapshot.products.push(
 {code:'P13',fromCents:11500,toCents:11900,merchantCount:2});
const compact=quoteContext.priceBoard({city:'São Gabriel',state:'RS'});
assert.match(compact,/city-price-grid th-prices/);
assert.equal((compact.match(/class="city-price-card verified"/g)||[]).length,2);
assert.match(compact,/>R\$ 16\.90<\/strong>/);
assert.match(compact,/>R\$ 115\.00 a R\$ 119\.00<\/strong>/);
assert.match(compact,/>2 revendas elegíveis<\/small>/);
assert.doesNotMatch(compact,/preço informado pela revenda/i);
assert.match(compact,/Preço final, descontos e entrega são confirmados/);
assert.match(compact,/homeQuoteQuickAdd\('P13'\)/);
assert.match(compact,/id="city-price-postal-P13"/);
quoteContext.globalThis.liveRuntime.cityPriceSnapshot.real=false;
assert.ok(!quoteContext.priceBoard({city:'São Gabriel',state:'RS'})
  .includes('class="city-price-card verified"'),
  'unverified source must not be presented as an offer');

const offerStart=customer.indexOf('function offerCard(o,facts={}){');
const offerEnd=customer.indexOf('// V1.380',offerStart);
assert.ok(offerStart>=0&&offerEnd>offerStart);
const state={user:{cashback:10},checkout:{useCashback:true,paymentMethod:'pix'}};
const offerContext=vm.createContext({
 state,globalThis:{liveRuntime:{},CHAMA_INTERNAL_PILOT:false},
 BRL:money,roundMoney:x=>Math.round(x*100)/100,paymentLabel:()=> 'Pix',
 esc:x=>String(x??'')
});
vm.runInContext(customer.slice(offerStart,offerEnd)+';this.card=offerCard;',offerContext);
const quote={id:'test-quote',total:150,deliveryFee:10,eta:30,etaMax:45,roles:[]};
const selected=offerContext.card(quote);
assert.match(selected,/SEM BENEFÍCIO/);
assert.match(selected,/COM CASHBACK TAMÃO/);
assert.match(selected,/R\$ 150\.00/);
assert.match(selected,/R\$ 140\.00/);
state.checkout.useCashback=false;
const preview=offerContext.card(quote);
assert.match(preview,/selecione o benefício acima/);
assert.ok(!preview.includes('Cashback solicitado (estimativa)'),
  'unselected cashback preview is not an applied discount');
state.user.cashback=0;
const empty=offerContext.card(quote);
assert.match(empty,/Sem desconto aplicado/);
assert.ok(!empty.includes('COM CASHBACK TAMÃO'));
assert.ok(!offerContext.card({id:'invalid',eta:30,roles:[]})
  .includes('class="tamao-home-checkout-compare"'));
console.log('PASS: production-safe home research/verified offers, coupon CTA, cashback comparison and empty state.');
