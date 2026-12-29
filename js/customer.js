const PRELAUNCH_EXAMPLE_PRICES={
  P13:11990,P20:18990,P45:41990,WATER20:1590,CHARCOAL4:1990,WOOD:2490,ICE5:1250
};

const PUBLIC_P13_REFERENCE=Object.freeze({
  minimum:115.90,
  usual:120.00,
  maximum:125.00,
  deliveryIncluded:true
});

function publicP13PriceReference(){
  const p=PUBLIC_P13_REFERENCE;
  return `<div class="notice success" style="margin-top:14px" aria-label="Preço de referência do P13"><strong>Referência de preço • P13</strong><br><strong>R$ 120,00</strong> como valor usual • faixa de <strong>R$ 115,90 a R$ 125,00</strong> • entrega incluída.<br><span class="tiny">Referência comercial local. A disponibilidade, a revenda disponível e o valor final são confirmados para o seu CEP antes do pedido.</span></div>`;
}

function prelaunchExampleOffers(cart={P13:1}){
  let subtotal=0;
  for(const [code,qtyRaw] of Object.entries(cart||{})){
    const qty=Math.max(0,Math.trunc(Number(qtyRaw)||0));
    if(!qty)continue;
    const unit=PRELAUNCH_EXAMPLE_PRICES[code];
    if(!Number.isFinite(unit))continue;
    subtotal+=unit*qty;
  }
  if(subtotal<=0)return[];
  return [
    {id:'example-recommended',roles:['EXEMPLO','Recomendado'],total:(subtotal+300)/100,eta:18,etaMax:25,trust:97,isExample:true},
    {id:'example-cheapest',roles:['EXEMPLO','Mais barato'],total:subtotal/100,eta:30,etaMax:40,trust:94,isExample:true},
    {id:'example-fastest',roles:['EXEMPLO','Mais rápido'],total:(subtotal+500)/100,eta:12,etaMax:18,trust:98,isExample:true}
  ];
}

function exampleOfferCard(o){
  return `<article class="offer example-offer"><div class="best-badge">EXEMPLO — NÃO COMPRÁVEL</div><div class="offer-label">${esc(o.roles.join(' • '))}</div><div class="offer-main"><div><div class="offer-price">${BRL.format(o.total)}</div><div class="tiny muted">valor ilustrativo para visualizar a interface</div></div><div class="offer-eta">${o.eta}–${o.etaMax} min</div></div><div class="offer-meta"><span class="meta-chip">Reputação ${o.trust}/100</span><span class="meta-chip">Exemplo visual</span></div><button class="secondary full" style="margin-top:13px" disabled>Disponível quando houver parceiro real</button></article>`;
}

function prelaunchExampleSection(cart={P13:1}){
  return `<section class="section prelaunch-examples"><div class="section-head"><div><span class="section-kicker">EXEMPLO DE INTERFACE</span><h2>Visualização interna de comparação</h2><p>Conteúdo reservado ao ambiente interno de validação.</p></div></div><div class="offer-stack">${prelaunchExampleOffers(cart).map(exampleOfferCard).join('')}</div></section>`;
}

function tamaoProductArt(code,product,extra=''){
  const sku=String(code||'').toUpperCase();
  const art=({P13:'gas',WATER20:'water',CHARCOAL4:'charcoal',WOOD:'wood',ICE5:'ice'})[sku]||
    (/^CHARCOAL/.test(sku)?'charcoal':/^WOOD/.test(sku)?'wood':/^ICE/.test(sku)?'ice':null);
  const variant=extra==='hero'?' hero-photo':extra==='cart'?' cart-photo':'';
  return art?'<span class="tamao-product-photo product-'+art+variant+'" aria-hidden="true"></span>'
    :'<span class="tamao-product-emoji" aria-hidden="true">'+esc(product?.icon||'🧺')+'</span>';
}
function tamaoHomeBenefits({compact=false}={}){
  const extraBenefits=compact?'':`    <div class="tamao-action-now">
      <div><span class="section-kicker">APROVEITE O TAMÃO AGORA</span>
        <h3>Comece pela escolha. Compare o que importa.</h3>
        <p>Escolha produtos, informe o CEP e acompanhe seus benefícios.</p></div>
      <button type="button" class="primary" onclick="homeDiscoverFocus()">Explorar produtos <span aria-hidden="true">→</span></button>
    </div>
    <div class="grid cards-3 tamao-value-grid">
      <article class="card"><span class="tamao-value-icon" aria-hidden="true">🔎</span>
        <h3>Compare preços e encontre oportunidades de economia</h3>
        <p>Compare preço total e prazo de entrega das ofertas do seu CEP.</p></article>
      <article class="card"><span class="tamao-value-icon" aria-hidden="true">🛡️</span>
        <h3>Seu pedido, com etapas que você acompanha</h3>
        <p>Acompanhe as etapas confirmadas do seu pedido.</p></article>
      <article class="card"><span class="tamao-value-icon" aria-hidden="true">🤝</span>
        <h3>Indique amigos e amplie sua Rede TAMÃO</h3>
        <p>Compartilhe seu convite e acompanhe sua rede.</p></article>
    </div>
    <div class="tamao-value-actions">
      <button type="button" class="secondary" onclick="go('earn')">Conhecer minha Rede TAMÃO →</button>
      <button type="button" class="ghost" onclick="go('merchants')">Tenho uma revenda</button>
    </div>`;
  return `<section class="section tamao-value-section${compact?' tamao-value-compact':''}" aria-label="Vantagens do TAMÃO">
    <div class="section-head"><div><span class="section-kicker">BOM PARA QUEM COMPRA. BOM PARA SUA CIDADE.</span>
      <h2>${compact?'O TAMÃO continua com você.':'Mais economia na escolha. Mais vantagens para voltar.'}</h2>
      <p>${compact?'Clube e indicações em um só lugar.':'Compare pelo CEP, acompanhe pedidos e conheça benefícios no Clube.'}</p></div></div>
    <div class="tamao-perks-stage" aria-label="Clube TAMÃO e Rede TAMÃO">
      <article class="tamao-perks-panel tamao-perks-club">
        <div class="tamao-perks-top"><span class="tamao-perks-symbol" aria-hidden="true">🎁</span><span>CLUBE TAMÃO</span></div>
        <h3>Seu Clube, mais vantagens.</h3>
        <p>Consulte seu saldo, economia e cashback de compras elegíveis.</p>
        <button type="button" onclick="go('club')">Conhecer meu Clube <span aria-hidden="true">→</span></button>
      </article>
      <article class="tamao-perks-panel tamao-perks-network">
        <div class="tamao-perks-top"><span class="tamao-perks-symbol" aria-hidden="true">🤝</span><span>REDE TAMÃO</span></div>
        <h3>Indique quem compra e vende.</h3>
        <p>Indique amigos ou revendas e acompanhe convites. Benefícios conforme cada campanha.</p>
        <button type="button" onclick="go('earn')">Descobrir minha Rede <span aria-hidden="true">→</span></button>
      </article>
    </div>
    ${extraBenefits}
  </section>`;
}

function tamaoHomeValueOverview(){
  return globalThis.document?.getElementById('tamao-home-benefits-template')?.innerHTML||'';
}

function customerProductName(code,p=products[code]){
  const kg=glpKgForProductCode(code);
  if(kg!==null)return kg===13?'Botijão de cozinha 13 kg':`Botijão de gás ${kg} kg`;
  return p?.name||code;
}
function customerProductMeta(code){
  const kg=glpKgForProductCode(code);
  if(kg!==null)return `GLP • ${code}`;
  return 'Item essencial';
}
async function startHomeOrder({addFeatured=true}={}){
  const homeInput=document.querySelector('#home-address');
  const value=String(homeInput?.value||'').trim();
  const testDemo=globalThis.__CHAMA_TEST__===true;
  if(testDemo){
    if(value&&value.length<5)return toast('Informe um endereço válido ou deixe em branco para preencher depois');
    if(value)state.address=value.slice(0,160);
  }else{
    const postalCode=value.replace(/\D/g,'');
    if(value&&!/^[0-9]{8}$/.test(postalCode)){
      homeInput?.focus();
      return toast('Informe um CEP válido com 8 dígitos');
    }
    const changed=Boolean(postalCode)&&postalCode!==String(state.postalCode||'');
    if(postalCode)state.postalCode=postalCode;
    if(changed){
      // Carry the postal code forward, but never carry a street, number or
      // quotation certified for a different delivery address.
      state.address='';
      state.addressNumber='';
      if(globalThis.liveRuntime){
        liveRuntime.offers=[];
        liveRuntime.postalValidated=false;
        liveRuntime.lastCityCheck=null;
        liveRuntime.lastSyncAt=null;
        liveRuntime.error=null;
      }
    }
  }

  const alreadyHasItems=Object.values(state.cart||{}).some(qty=>Number(qty)>0);
  if(!alreadyHasItems){
    state.cart=normalizeCart({});
    state.checkout.glpContainerMode='exchange';
    if(addFeatured){
      const featured=String(document.querySelector('#home-featured-code')?.value||'P13').trim().toUpperCase();
      const selected=/^[A-Z][A-Z0-9_]{1,31}$/.test(featured)&&products[featured]&&!products[featured].hidden?featured:'P13';
      setCartProduct(selected,1);
    }
  }
  save();
  go('order');
  if(!testDemo&&/^[0-9]{8}$/.test(String(state.postalCode||''))&&!state.addressNumber){
    globalThis.setTimeout?.(()=>{
      if(route()==='order')document.querySelector('#address-number')?.focus();
    },120);
  }
}

// Product-first entry: preserve the existing cart and CEP, never silently add gas.
function startHomeBrowse(){
  return startHomeOrder({addFeatured:false});
}

function homeChooseProduct(code){
  const productCode=String(code||'').toUpperCase();
  if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(productCode)||!products[productCode]||products[productCode].hidden)return false;
  const input=document.querySelector('#home-address');
  const raw=String(input?.value||'').trim();
  const testDemo=globalThis.__CHAMA_TEST__===true;
  if(testDemo){
    if(raw&&raw.length<5){
      input?.focus();
      toast('Informe um endereço válido ou deixe para a próxima etapa.');
      return false;
    }
    if(raw)state.address=raw.slice(0,160);
  }else{
    const postalCode=raw.replace(/\D/g,'');
    if(raw&&!/^[0-9]{8}$/.test(postalCode)){
      input?.focus();
      toast('Informe um CEP com 8 dígitos ou deixe o campo em branco.');
      return false;
    }
    if(postalCode&&postalCode!==String(state.postalCode||'').replace(/\D/g,'')){
      state.postalCode=postalCode;
      state.address='';
      state.addressNumber='';
      if(globalThis.liveRuntime){
        liveRuntime.offers=[];
        liveRuntime.postalValidated=false;
        liveRuntime.lastCityCheck=null;
        liveRuntime.lastSyncAt=null;
        liveRuntime.error=null;
      }
    }
  }
  save();
  quickProduct(productCode);
  return true;
}

function homeQuoteSyncPostal(input){
 if(!input)return '';
 const digits=String(input.value||'').replace(/\D/g,'').slice(0,8);
 const formatted=digits.length>5?digits.slice(0,5)+'-'+digits.slice(5):digits;
 input.value=formatted;
 // Hide a previous server quote as soon as someone edits a different CEP.
 if(digits!==String(state.postalCode||'').replace(/\D/g,'')){
  globalThis.liveInvalidateOfferAddressDraft?.();
  homeQuoteUpdateBasket();
 }
 for(const field of document.querySelectorAll?.('.city-price-product-postal')||[]){
  if(field!==input)field.value=formatted;
 }
 return formatted;
}
function homeQuoteAdjustQuantity(code,delta){
 const sku=String(code||'').trim().toUpperCase();
 if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(sku))return false;
 const panel=document.querySelector('[data-city-quote-code="'+sku+'"]');
 const field=panel?.querySelector('.city-price-product-qty');
 if(!field)return false;
 field.value=String(Math.max(1,Math.min(20,(Number(field.value)||1)+Number(delta||0))));
 return true;
}
function homeQuoteUpdateBasket(){
 const node=document.getElementById?.('city-price-basket');
 if(node&&typeof homeQuoteBasketMarkup==='function')node.innerHTML=homeQuoteBasketMarkup(state.cart);
}
function homeQuoteGoToOrder(){
 if(!Object.values(state.cart||{}).some(quantity=>Number(quantity)>0)){
  toast('Adicione um produto para montar sua cesta.');return false;
 }
 // The basket CTA must not discard a CEP entered in a product disclosure.
 const input=document.querySelector?.('.city-price-product-pick[open] .city-price-product-postal')||
   document.querySelector?.('.city-price-product-postal');
 const raw=String(input?.value||'').trim(),postal=raw.replace(/\D/g,'');
 if(raw&&!/^[0-9]{8}$/.test(postal)){
  input?.focus();toast('Informe um CEP válido com 8 dígitos.');return false;
 }
 if(postal&&postal!==String(state.postalCode||'').replace(/\D/g,'')){
  globalThis.liveInvalidateOfferAddressDraft?.();
  state.postalCode=postal;state.address='';state.addressNumber='';
  const rt=globalThis.liveRuntime;
  if(rt){rt.offers=[];rt.postalValidated=false;rt.lastCityCheck=null;
   rt.lastOfferFingerprint=null;rt.lastOfferCheckedAt=0;rt.lastSyncAt=null}
  save();
 }
 go('order');return true;
}

// Product-only one-tap addition: no address requirement or claimed live price.
function homeQuoteQuickAdd(code){
 const sku=String(code||'').trim().toUpperCase();
 if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(sku)||!products[sku]||products[sku].hidden){
  toast('Este produto não está disponível para selecionar.');return false;
 }
 // Only the currently displayed city quote can provide this control.
 if(!document.querySelector?.('[data-city-quote-code="'+sku+'"]'))return false;
 const current=Number(state.cart?.[sku]||0);
 if(!Number.isInteger(current)||current<0||current>=99){
  toast('Limite de quantidade atingido para este produto.');return false;
 }
 setCartProduct(sku,current+1);
 homeQuoteUpdateBasket();
 return true;
}
function homeQuoteSelectProduct(code,buy=false){
 const sku=String(code||'').trim().toUpperCase();
 if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(sku)||!products[sku]||products[sku].hidden){
  toast('Este produto não está disponível para selecionar.');return false;
 }
 const panel=document.querySelector('[data-city-quote-code="'+sku+'"]');
 if(!panel)return false;
 const zipField=panel.querySelector('.city-price-product-postal');
 const qtyField=panel.querySelector('.city-price-product-qty');
 const raw=String(zipField?.value||'').trim(),postal=raw.replace(/\D/g,'');
 if(raw&&!/^[0-9]{8}$/.test(postal)){
  zipField?.focus();toast('Informe um CEP válido com 8 dígitos.');return false;
 }
 if(buy&&!postal){zipField?.focus();toast('Informe seu CEP para consultar as ofertas.');return false}
 const quantity=Number(qtyField?.value);
 if(!Number.isInteger(quantity)||quantity<1||quantity>20){
  qtyField?.focus();toast('Escolha de 1 a 20 unidades.');return false;
 }
 const previous=String(state.postalCode||'').replace(/\D/g,'');
 if(postal&&postal!==previous){
  state.postalCode=postal;
  state.address='';state.addressNumber='';
  const rt=globalThis.liveRuntime;
  if(rt){
   rt.offers=[];rt.postalValidated=false;rt.lastCityCheck=null;
   rt.lastSyncAt=null;rt.error=null;
  }
  globalThis.liveInvalidateOfferAddressDraft?.();
 }
 const existing=Math.max(0,Number(state.cart?.[sku]||0));
 setCartProduct(sku,Math.min(99,existing+quantity));
 if(typeof homeQuoteUpdateBasket==='function')homeQuoteUpdateBasket();
 if(buy){
  go('order');
  if(!state.addressNumber)globalThis.setTimeout?.(()=>{
   if(route()==='order')document.querySelector('#address-number')?.focus();
  },120);
  return true;
 }
 const feedback=panel.querySelector('.city-price-product-feedback');
 if(feedback)feedback.textContent=quantity+' '+(quantity===1?'unidade adicionada':'unidades adicionadas')+
  ' à cesta. Total deste produto: '+Number(state.cart[sku])+'. Continue escolhendo ou consulte a compra.';
 return true;
}

function startCustomerAvailability(){
  const input=globalThis.document?.querySelector('#home-address');
  const raw=String(input?.value||'').trim();
  if(globalThis.__CHAMA_TEST__!==true&&raw&&!/^[0-9]{8}$/.test(raw.replace(/\D/g,''))){
    input?.focus();
    toast('Informe um CEP válido ou deixe para a próxima etapa.');
    return;
  }
  return startHomeOrder();
}

function hasGlpCart(cart=state.cart){
  return Object.entries(cart||{}).some(([code,qty])=>Number(qty)>0&&glpKgForProductCode(code)!==null);
}
function setGlpContainerMode(value){
  state.checkout.glpContainerMode=value==='needs_container'?'needs_container':'exchange';
  synchronizeGlpContainerCart(state.cart,state.checkout.glpContainerMode);
  if(globalThis.liveRequested?.()){
    liveRuntime.offers=[];
    liveRuntime.deliveryCompatibilityBlocked=false;
    liveRuntime.paymentMethodUnavailable=false;
  }
  save();
  render();
  if(globalThis.liveReady?.()&&state.address&&hasCartItems()){
    liveRefreshOffers().catch(()=>{});
  }
}
function repeatLastOrder(){
  const template=globalThis.liveRuntime?.lastOrderTemplate;
  if(!template||!Array.isArray(template.items)||!template.items.length)return toast('Ainda não há uma compra concluída para repetir');
  const needsContainer=template.items.some(item=>glpContainerKgForProductCode(item.productCode)!==null);
  state.cart=normalizeCart({});
  state.checkout.glpContainerMode=needsContainer?'needs_container':'exchange';
  for(const item of template.items){
    const code=String(item.productCode||'').trim().toUpperCase();
    if(glpContainerKgForProductCode(code)!==null)continue;
    if(!ensureProductDefinition(code))continue;
    setCartProduct(code,Math.max(0,Math.min(99,Number(item.quantity)||0)));
  }
  synchronizeGlpContainerCart(state.cart,state.checkout.glpContainerMode);
  if(!hasCartItems())return toast('Os itens da última compra não estão disponíveis nesta versão');
  state.address=String(template.address||state.address||'').slice(0,240);
  state.postalCode=String(template.postalCode||state.postalCode||'').replace(/\D/g,'').slice(0,8);
  state.addressNumber=String(template.addressNumber||state.addressNumber||'').trim().toUpperCase().slice(0,7);
  state.checkout.paymentMethod=['pix','card','cash'].includes(template.paymentMethod)?template.paymentMethod:'pix';
  state.checkout.cashTenderCents=null;
  save();
  go('order');
  globalThis.liveScheduleOfferRefresh?.(50);
}

function deliverySchedulePresets(){
  const now=new Date();
  const make=(dayOffset,startHour,endHour,key,label)=>{
    const start=new Date(now);
    start.setDate(start.getDate()+dayOffset);
    start.setHours(startHour,0,0,0);
    const end=new Date(start);
    end.setHours(endHour,0,0,0);
    if(start.getTime()<Date.now()+30*60*1000)return null;
    if(start.getTime()>Date.now()+72*60*60*1000)return null;
    return {key,label,start:start.toISOString(),end:end.toISOString()};
  };
  return [
    make(0,18,20,'today-evening','Hoje, 18h–20h'),
    make(1,8,12,'tomorrow-morning','Amanhã, 8h–12h'),
    make(1,13,17,'tomorrow-afternoon','Amanhã, 13h–17h')
  ].filter(Boolean);
}
function formatDeliveryWindow(start,end){
  const a=Date.parse(String(start||''));
  const b=Date.parse(String(end||''));
  if(!Number.isFinite(a)||!Number.isFinite(b))return '';
  const startDate=new Date(a);
  const endDate=new Date(b);
  const sameDay=startDate.toDateString()===endDate.toDateString();
  const date=startDate.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
  const from=startDate.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const to=endDate.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  return sameDay?`${date}, ${from}–${to}`:`${date} ${from} até ${endDate.toLocaleString('pt-BR')}`;
}
function setDeliverySchedule(key){
  if(key==='now'){
    state.checkout.deliveryMode='now';
    state.checkout.deliveryWindowStart=null;
    state.checkout.deliveryWindowEnd=null;
    state.checkout.deliveryWindowLabel=null;
  }else{
    const option=deliverySchedulePresets().find(x=>x.key===key);
    if(!option)return toast('Essa janela não está mais disponível');
    state.checkout.deliveryMode='scheduled';
    state.checkout.deliveryWindowStart=option.start;
    state.checkout.deliveryWindowEnd=option.end;
    state.checkout.deliveryWindowLabel=option.label;
  }
  if(globalThis.liveRequested?.()){
    liveRuntime.offers=[];
    liveRuntime.scheduledDeliveryUnavailable=false;
  }
  save();
  render();
  globalThis.liveScheduleOfferRefresh?.(50);
}
function deliveryScheduleBlock(){
  const presets=deliverySchedulePresets();
  const scheduled=state.checkout.deliveryMode==='scheduled';
  const selectedLabel=scheduled
    ? formatDeliveryWindow(state.checkout.deliveryWindowStart,state.checkout.deliveryWindowEnd)
    : 'Assim que possível';
  return `<section class="section"><div class="section-head"><div><h2>Quando você quer receber?</h2><p>O horário só é confirmado quando uma revenda que aceita agendamento assumir o pedido.</p></div></div><div class="card flat form-stack">
    <label class="check-row"><input type="radio" name="delivery-schedule" ${scheduled?'':'checked'} onchange="setDeliverySchedule('now')"><span><strong>Agora</strong><small>Buscar a entrega mais rápida disponível.</small></span></label>
    ${presets.map(p=>`<label class="check-row"><input type="radio" name="delivery-schedule" ${scheduled&&state.checkout.deliveryWindowStart===p.start?'checked':''} onchange="setDeliverySchedule('${p.key}')"><span><strong>${esc(p.label)}</strong><small>Somente revendas que ativaram pedidos agendados entram nesta busca.</small></span></label>`).join('')}
    <div class="notice ${scheduled?'success':''}"><strong>${scheduled?'Entrega solicitada para '+esc(selectedLabel):'Entrega imediata selecionada.'}</strong><br>${scheduled?'A revenda recebe essa janela antes de aceitar.':'Você verá ETA e preço das operações disponíveis agora.'}</div>
  </div></section>`;
}

function homeProductGroup(code,product){
  const key=String(product?.categoryKey||'').trim().toLowerCase();
  const productCode=String(code||'').toUpperCase();
  if(key)return key==='glp'?'gas':key==='water'?'water':'other';
  if(/^P[1-9][0-9]?$/.test(productCode))return 'gas';
  if(/^WATER/.test(productCode))return 'water';
  return 'other';
}
let homePreferredProductGroup='all';
function homeFilterProducts(group){
  const chosen=['all','gas','water','other','catalog'].includes(group)?group:'all';
  homePreferredProductGroup=chosen;
  const grid=document.getElementById('home-discover-grid');
  if(!grid)return false;
  let visible=0;
  const cards=grid.querySelectorAll('[data-tamao-discover-kind]');
  for(const card of cards){
    const matched=chosen==='catalog'||(chosen==='all'?!card.hasAttribute?.('data-variant'):card.dataset.tamaoDiscoverKind===chosen);
    const show=matched&&(chosen!=='all'||visible<6);
    card.hidden=!show;
    if(show)visible++;
  }
  for(const button of document.querySelectorAll('[data-tamao-filter]')){
    button.setAttribute('aria-pressed',String(button.dataset.tamaoFilter===chosen));
  }
  const more=grid.querySelector?.('.th-all-products');
  if(more)more.hidden=chosen!=='all';
  grid.classList?.toggle('th-variants',chosen!=='all');
  const status=document.getElementById('home-discover-status');
  if(status)status.textContent=chosen==='all'
    ?visible+' produtos em destaque.'
    :chosen==='catalog'?visible+' produtos no catálogo.':visible+' '+(visible===1?'produto nesta categoria.':'produtos nesta categoria.');
  return true;
}
function homeRestoreProductFilter(){
  if(homePreferredProductGroup==='all')return false;
  return homeFilterProducts(homePreferredProductGroup);
}
function homeDiscoverFocus(){
  const panel=document.getElementById('home-discover');
  if(!panel)return startHomeBrowse();
  const heading=panel.querySelector('h2');
  panel.scrollIntoView({behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'auto':'smooth',block:'start'});
  heading?.focus({preventScroll:true});
  return true;
}

function tamaoDiscoveryEntryHub(){
 const cards=[
  ['🏍️','Pedir uma moto','Encontre mototaxistas','/?modalidade=moto#mobility'],
  ['🚕','Pedir um carro','Encontre motoristas','/?modalidade=carro#mobility'],
  ['🚚','Pedir um frete','Carretos e mudanças','/?servico=fretes#professionals'],
  ['📦','Pedir uma entrega','Motoboys e entregadores','/?servico=entregas#professionals'],
  ['🛠️','Profissionais','Serviços para sua casa','/#professionals'],
  ['🚙','Caronas','Viagens compartilhadas','/#rides']
 ];
 const tile=([icon,title,description,href])=>
  '<a class="intent-card tamao-home-service" href="'+href+'">'+
  '<span class="intent-icon" aria-hidden="true">'+icon+'</span>'+
  '<span class="tamao-home-service-copy"><strong>'+title+'</strong><small>'+description+'</small></span>'+
  '<b aria-hidden="true">↗</b></a>';
 return '<section class="section tamao-home-services" aria-label="Encontre serviços no TAMÃO">'+
  '<div class="section-head"><div><span class="section-kicker">SERVIÇOS PERTO DE VOCÊ</span>'+
  '<h2>Moto, carro e muito mais. Tá na mão.</h2>'+
  '<p>Encontre profissionais e consulte anúncios da sua região.</p></div></div>'+
  '<div class="tamao-home-mobility-grid" aria-label="Moto e carro">'+cards.slice(0,2).map(tile).join('')+'</div>'+
  '<div class="intent-grid tamao-home-services-grid tamao-home-support-grid" aria-label="Mais serviços">'+cards.slice(2).map(tile).join('')+'</div>'+
  '<div class="tamao-home-partner-strip"><div><strong>Seu negócio também pode estar no TAMÃO.</strong>'+
   '<span>Divulgue serviços ou apresente sua revenda para novos clientes.</span></div>'+
   '<div class="tamao-home-partner-actions"><a href="/#advertise">Anunciar serviço ↗</a>'+
   '<a href="/#merchants">Cadastrar revenda ↗</a></div></div>'+
  '<p class="tiny muted tamao-home-services-note">Consulte anúncios publicados e confirme condições com o anunciante.</p>'+
  '</section>';
}

function homeBalancedHighlights(entries){
 const head=[],tail=[],seen=new Set;
 for(const item of entries){
  const kind=/^(CHARCOAL|WOOD|ICE)/.exec(item[0])?.[0]||homeProductGroup(item[0],item[1]);
  (seen.has(kind)?tail:head).push(item);seen.add(kind);
 }
 return head.concat(tail);
}
function home(){
  const couponBanner=globalThis.document?.getElementById('tamao-coupon-home-template')?.innerHTML||'';
  const testDemo=globalThis.__CHAMA_TEST__===true;
  const internalPilot=globalThis.CHAMA_INTERNAL_PILOT===true;
  const ready=globalThis.liveReady?.()===true;
  const preview=!testDemo&&globalThis.prelaunchExamplesEnabled?.()===true;
  const market=globalThis.liveRuntime?.marketStatus||null;
  const rememberedRegion=!testDemo&&typeof rememberedMarketRegion==='function'?rememberedMarketRegion():null;
  const adHomeSlot=!testDemo&&typeof tamaoAdsLoadHomeDirect==='function'?(tamaoAdsLoadHomeDirect(),'<div id="tamao-ads-home-slot"></div>'):'';
  const homeRegion=!testDemo&&typeof homeMarketRegion==='function'?homeMarketRegion():(
    rememberedRegion?{...rememberedRegion,origin:'confirmed'}:
    {city:'São Gabriel',state:'RS',origin:'showcase'});
  const regionLabel=homeRegion.city+' • '+homeRegion.state;
  const deliveryRegionHint=rememberedRegion?'CEP de entrega em '+rememberedRegion.city:'Informe seu CEP';
  const citySnapshot=globalThis.liveRuntime?.cityPriceSnapshot;
  const regionVerified=citySnapshot?.city===homeRegion.city&&
    citySnapshot?.state===homeRegion.state&&
    citySnapshot?.source==='public_city_price_board_v1_341'&&
    citySnapshot?.real===true&&citySnapshot?.notAQuote===true&&
    Array.isArray(citySnapshot.products);
  const cityPrices=regionVerified?citySnapshot.products:[];
  const cityEvidence=ready?globalThis.liveRuntime?.lastCityCheck:null;
  const cityChecked=Boolean(cityEvidence
    &&cityEvidence.postalCode===String(state.postalCode||'').replace(/\D/g,'')
    &&Date.now()-Number(cityEvidence.checkedAt||0)<10*60*1000);
  const hasConfirmedCityOffers=cityChecked&&Number(cityEvidence.offerCount||0)>0
    &&(globalThis.liveRuntime?.offers||[]).some(o=>Date.parse(o.expiresAt)>Date.now());
  const outsideOriginalMarket=Boolean(rememberedRegion&&!(rememberedRegion.city.toLocaleUpperCase('pt-BR')==='SÃO GABRIEL'&&rememberedRegion.state==='RS'));
  const lastOrder=ready?globalThis.liveRuntime?.lastOrderTemplate:null;
  const prediction=ready?globalThis.liveRuntime?.reorderPrediction:null;
  let reorderCard='';
  if(lastOrder?.items?.length){
    const itemText=lastOrder.items.map(item=>Number(item.quantity)+'× '+customerProductName(item.productCode,ensureProductDefinition(item.productCode))).join(' • ');
    const predictedAt=prediction?.predictedAt?Date.parse(prediction.predictedAt):NaN;
    const daysUntil=Number.isFinite(predictedAt)?Math.ceil((predictedAt-Date.now())/86400000):null;
    const timing=daysUntil==null
      ? 'Repita sua última cesta e consulte a condição de hoje.'
      : daysUntil<=0
        ? 'Pelo seu histórico, pode estar chegando a hora de repor.'
        : daysUntil<=7
          ? 'Pelo seu histórico, sua próxima reposição costuma acontecer por esta época.'
          : 'Seu intervalo típico recente é de aproximadamente '+Number(prediction.typicalIntervalDays||0)+' dias.';
    reorderCard=`<section class="section repeat-order-section"><div class="card flat"><div class="section-head"><div><span class="section-kicker">RECOMPRA RÁPIDA</span><h2>Pedir novamente</h2><p>${esc(timing)}</p></div><span class="status-pill online">1 TOQUE</span></div><div class="list-row"><span>${esc(itemText)}</span><strong>${BRL.format(Number(lastOrder.totalCents||0)/100)}</strong></div><div class="tiny muted" style="margin-top:8px">Última entrega: ${esc(String(lastOrder.address||''))}</div><button class="primary full" style="margin-top:12px" onclick="repeatLastOrder()">Repetir cesta e consultar preço atual</button></div></section>`;
  }

  const p=testDemo?minPrice():null;
  const supplyCodes=Array.isArray(market?.productCodes)?market.productCodes:[];
  const visibleCodes=supplyCodes.filter(code=>products[code]&&!products[code].hidden);
  const featuredCode=ready&&market?.realSupplyConfigured&&visibleCodes.length
    ?(visibleCodes.includes('P13')?'P13':visibleCodes.slice().sort((a,b)=>Number(products[a].sortOrder||100)-Number(products[b].sortOrder||100))[0])
    :'P13';
  const featuredProduct=products[featuredCode]||products.P13;
  const featuredName=featuredCode==='P13'?'Botijão de cozinha 13 kg':customerProductName(featuredCode,featuredProduct);
  const featuredIcon=featuredProduct?.icon||'🧺';
  const showPublicP13Reference=!testDemo&&featuredCode==='P13'&&
    homeRegion.city.toLocaleUpperCase('pt-BR')==='SÃO GABRIEL'&&
    homeRegion.state==='RS'&&cityPrices.length===0&&(
    preview
    ||(ready&&market?.realSupplyConfigured===false)
  );
  const cityFeaturedPrice=cityPrices.find(x=>x.code===featuredCode);
  const priceText=testDemo
    ? (p==null?'Indisponível':BRL.format(p))
    : cityFeaturedPrice
      ? BRL.format(cityFeaturedPrice.fromCents/100)+' desde'
      : showPublicP13Reference
      ? BRL.format(PUBLIC_P13_REFERENCE.usual)+' ref.'
      : ready&&!market
        ? 'Consultar preço'
        : ready&&market?.realSupplyConfigured
          ? 'Consultar preço'
          : ready
            ? 'Consultar disponibilidade'
            : globalThis.liveRuntime?.status==='loading'
              ? 'Conheça os produtos'
              : 'Explorar produtos';

  const freshness=testDemo
    ? internalPilot
      ? 'Ambiente interno: faixa comercial P13 confirmada; os demais dados desta visualização não representam operação pública.'
      : 'Ambiente isolado de teste automatizado'
    : showPublicP13Reference
      ? 'Referência local de preço do P13. Consulte seu CEP para confirmar disponibilidade, revenda e valor final.'
      : ready&&!market
        ? 'Não foi possível confirmar o panorama geral agora. Informe seu endereço para consultar as opções diretamente.'
        : ready&&market?.realSupplyConfigured
          ? hasConfirmedCityOffers
            ? 'Sua última consulta encontrou ofertas válidas para este CEP. Confira condições e validade antes de pedir.'
            : cityChecked
              ? 'Ainda não encontramos uma revenda disponível para seu CEP. Você pode pedir um aviso.'
              : 'A disponibilidade depende do CEP e da cesta. Revendas de outras cidades não confirmam ofertas na sua.'
          : ready
            ? 'A consulta pelo CEP mostra se há uma revenda disponível para atender seu endereço.'
            : globalThis.liveRuntime?.status==='unsafe-origin'
            ? 'Use o endereço oficial do TAMÃO para consultar disponibilidade.'
            : globalThis.liveRuntime?.status==='loading'
              ? 'Conectando ao serviço.'
              : 'Escolha os produtos e consulte ofertas para seu CEP.';

  const disabled=!testDemo&&!ready&&!preview&&!globalThis.customerOriginSafe?.();
  const liveProductCodes=new Set(Array.isArray(market?.productCodes)?market.productCodes:[]);
  // City ordering wins. In a tie, keep the two everyday items in the first mobile row.
  const priority=code=>code==='P13'?0:code==='WATER20'?1:2;
  const homeProductEntries=Object.entries(products)
    .filter(([code,p])=>!p.hidden&&(
      testDemo
      ||preview
      ||!ready
      ||!market
      ||market?.realSupplyConfigured===false
      ||liveProductCodes.has(code)
    ))
    .sort(([left,a],[right,b])=>
      Number(a.sortOrder||100)-Number(b.sortOrder||100)
      ||priority(left)-priority(right)
      ||String(a.name||'').localeCompare(String(b.name||''),'pt-BR')
    );
  const discoveryEntries=homeBalancedHighlights(homeProductEntries.filter(
    ([code])=>/^[A-Z][A-Z0-9_]{1,31}$/.test(code)).slice(0,24));
  const discoveryCounts={gas:0,water:0,other:0};
  for(const [code,product] of discoveryEntries)discoveryCounts[homeProductGroup(code,product)]++;
  const discoveryFilters=[
    ['all','Destaques'],['gas','Gás'],['water','Água'],['other','Outros']
  ].filter(([kind])=>kind==='all'||discoveryCounts[kind]>0).map(([kind,label])=>
    `<button type="button" data-tamao-filter="${kind}" aria-pressed="${kind==='all'}" onclick="homeFilterProducts('${kind}')">${label}</button>`).join('');
  const publicEntryKind=typeof tamaoPublicEntryIntent==='function'?tamaoPublicEntryIntent():'';
  const homeIntentKind=publicEntryKind==='agua'&&discoveryCounts.water>0?'water'
    :publicEntryKind==='gas'&&discoveryCounts.gas>0?'gas':'';
  const homeIntentName=homeIntentKind==='water'?'água':'gás';
  const homeIntentGuide=homeIntentKind
    ? `<div class="home-entry-intent" aria-label="Produtos que você veio conhecer">
      <div class="home-entry-intent-symbol" aria-hidden="true">${homeIntentKind==='water'?'💧':'🔥'}</div>
      <div><strong>Veio procurar ${homeIntentName}?</strong><small>Explore os itens dessa categoria. Preço e entrega serão consultados para seu CEP.</small></div>
      <button type="button" onclick="homeDiscoverFocus();homeFilterProducts('${homeIntentKind}')">Ver ${homeIntentName} <span aria-hidden="true">→</span></button>
    </div>`:'';
  const regionalPriceSection=!testDemo&&typeof homeRegionalPriceBoard==='function'
    ?homeRegionalPriceBoard(homeRegion):'';
  const guided=Boolean(globalThis.document?.getElementById?.('home-finder-template'));
  const featured=new Set();
  let shown=0;
  const discoveryTiles=discoveryEntries.map(([code,product],index)=>{
      const name=customerProductName(code,product);
      const art=typeof tamaoProductArt==='function'
        ?tamaoProductArt(code,product,'hero'):esc(product.icon||'🛍️');
      const group=homeProductGroup(code,product);
      const family=/^(CHARCOAL|WOOD|ICE)/.exec(code)?.[0]||group;
      const extra=guided&&featured.has(family);
      featured.add(family);
      if(!extra&&index<6)shown++;
      const label=guided?name.replace('Botijão de cozinha 13 kg','Gás 13 kg').replace('Carvão — saco ','Carvão '):name;
      return `<button type="button" class="home-discover-tile" data-tamao-discover-kind="${group}" data-name="${esc(name)}" ${extra?'data-variant hidden':index>=6?'hidden':''} onclick="homeChooseProduct('${code}')" aria-label="Escolher ${esc(name)} e conferir a entrega">`+
        `<span class="home-discover-art" aria-hidden="true">${art}</span>`+
        `<strong>${esc(label)}</strong><span class="home-discover-action">Selecionar produto <span aria-hidden="true">→</span></span></button>`;
    }).join('');
  const seeMore=guided&&discoveryEntries.length>shown
    ?'<button class="th-all-products" type="button" onclick="homeFilterProducts(\'catalog\');homeDiscoverFocus()" aria-controls="home-discover-grid"><span aria-hidden="true">＋</span><strong>Ver todos</strong></button>':'';
  const emptyRegion=regionVerified&&cityPrices.length===0;
  const acquisitionOpen=!testDemo&&(preview||!ready||market?.realSupplyConfigured===false
    ||(emptyRegion&&!hasConfirmedCityOffers)
    ||(outsideOriginalMarket&&!hasConfirmedCityOffers)
    ||(cityChecked&&!hasConfirmedCityOffers));
  const o=globalThis.liveRuntime;
  const trackedOrderCard=ready&&o?.session?.user?.id&&o.orderId&&
    !['SETTLED','CANCELLED'].includes(o.order?.status)
    ?'<button class="primary" onclick="go(\'tracking\')">Ver meu pedido →</button>':'';
  if(!testDemo&&!internalPilot)return shell(`${trackedOrderCard}<div class="tamao-storefront">
    ${globalThis.document?.getElementById('home-finder-template')?.innerHTML||''}
    ${regionalPriceSection||
    '<section class="section tamao-quote-fallback"><h1>'+esc('Tamão '+homeRegion.city+'/'+homeRegion.state)+
    '</h1><p>Escolha os produtos e consulte as ofertas para o seu CEP.</p></section>'}
    ${homeIntentGuide}
    ${discoveryTiles?`<section id="home-discover" class="home-discover tamao-home-catalog" aria-label="Produtos do TAMÃO">
      <div class="home-discover-heading"><div><h2 tabindex="-1">O que você precisa hoje?</h2></div><span class="tamao-storefront-step">1. Produto → 2. Seu CEP → 3. Ofertas</span></div>
      <div class="home-discover-filter" role="group" aria-label="Categorias">${discoveryFilters}</div>
      <p id="home-discover-status" class="home-discover-status" role="status">${shown} produtos em destaque.</p>
      <div id="home-discover-grid" class="home-discover-grid">${discoveryTiles}${seeMore}</div>
    </section>`:''}
    ${reorderCard}
    ${globalThis.document?.getElementById('tamao-home-journeys-template')?.innerHTML||''}
    ${globalThis.document?.getElementById('tamao-home-strip-template')?.innerHTML||''}
    ${couponBanner}
    ${typeof tamaoHomeValueOverview==='function'?tamaoHomeValueOverview():''}
    ${adHomeSlot}
    ${guided?'':tamaoDiscoveryEntryHub()}
    ${!acquisitionOpen?'':guided?
      '<details class="th-notice"><summary>Solicitar aviso de entrega pelo WhatsApp</summary>'+prelaunchCustomerLeadSection()+'</details>'
      :prelaunchCustomerLeadSection()}
  </div>`);
  const heroVisualCodes=[...new Set(['P13','WATER20',...discoveryEntries.map(([code])=>code)])]
    .filter(code=>discoveryEntries.some(([entryCode])=>entryCode===code))
    .slice(0,2);
  const heroVisualCards=heroVisualCodes.map((code,index)=>{
    const product=products[code];
    const name=customerProductName(code,product);
    const art=typeof tamaoProductArt==='function'
      ?tamaoProductArt(code,product,'hero'):esc(product.icon||'🛍️');
    const side=index===0?'gas':'water';
    return `<button type="button" class="home-editorial-${side} home-editorial-choice" `+
      `onclick="homeChooseProduct('${code}')" aria-label="Escolher ${esc(name)} e consultar entrega pelo CEP">`+
      `<span class="home-editorial-photo" aria-hidden="true">${art}</span>`+
      `<strong>${esc(name)}</strong><small>Selecionar produto <span aria-hidden="true">→</span></small></button>`;
  }).join('');
  const feeBps=Number(market?.commercialPolicy?.platformFeeBps??750);
  const merchantFeeLabel=(Math.max(0,feeBps)/100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';

  const conciseHome=acquisitionOpen&&!testDemo;
  const eyebrow=testDemo
    ? internalPilot?'● AMBIENTE INTERNO — SEM PEDIDOS':'● AMBIENTE DE TESTE'
    : '● TAMÃO • '+regionLabel.toUpperCase();
  const primaryLabel=internalPilot?'Validar jornada':acquisitionOpen?'Escolher meus produtos':hasConfirmedCityOffers?'Conferir ofertas do meu CEP':'Consultar '+featuredName;
  const primaryAction=acquisitionOpen?'homeDiscoverFocus()':'startCustomerAvailability()';
  const singleMarket=internalPilot||(hasConfirmedCityOffers
    &&(globalThis.liveRuntime?.marketMode==='single_supplier'
      ||Number(globalThis.liveRuntime?.eligibleMerchantCount||0)===1));
  const firstVisitMessage=rememberedRegion
    ? 'Consulte produtos e entrega para seu CEP em '+rememberedRegion.city+'.'
    : 'Escolha gás, água e essenciais e consulte preços e entrega pelo CEP.';
  const heroJourney=singleMarket
    ? internalPilot
      ? 'Valide a jornada completa do ambiente interno: pedido, aceite, preparação, saída, chegada, pagamento e benefícios.'
      : 'Informe onde quer receber, veja o preço total e o prazo do parceiro disponível e acompanhe cada etapa até a entrega.'
    : 'Informe o CEP, compare opções e acompanhe a entrega.';
  const intentSection=acquisitionOpen
    ? `<section class="section intent-section first-visit-intent"><div class="section-head"><div><span class="section-kicker">OUTRAS FORMAS DE PARTICIPAR</span><h2>Mais economia para quem compra. Mais oportunidades para quem vende.</h2><p>Compare ofertas, use o Clube e indique amigos. Revendas podem divulgar produtos e receber pedidos.</p></div></div>
<div class="intent-grid prelaunch-intent-grid first-visit-intent-grid">
  <button class="intent-card" onclick="go('earn')"><span class="intent-icon">🤝</span><span><strong>Indique o TAMÃO</strong><small>Compartilhe com amigos e ajude a trazer novas revendas para sua cidade.</small></span><b>→</b></button>
  <button class="intent-card" onclick="go('learn')"><span class="intent-icon">🛡️</span><span><strong>Entender como funciona</strong><small>Saiba como são apresentados o preço, a confirmação e a entrega.</small></span><b>→</b></button>
  <button class="intent-card intent-primary" onclick="go('merchants')"><span class="intent-icon">🏪</span><span><strong>Cadastrar minha empresa</strong><small>Você continua no controle dos preços, produtos e entregas.</small></span><b>→</b></button>
  <button class="intent-card" onclick="go('sponsors')"><span class="intent-icon">📣</span><span><strong>Divulgar minha marca</strong><small>Conheça possibilidades de campanhas e parcerias na sua região.</small></span><b>→</b></button>
</div></section>`
    : `<section class="section intent-section"><div class="section-head"><div><span class="section-kicker">ESCOLHA SEU CAMINHO</span><h2>O TAMÃO é para quem compra e para quem vende.</h2><p>Conheça produtos, benefícios e como participar.</p></div></div>
<div class="intent-grid">
  <button class="intent-card intent-primary" onclick="startHomeBrowse()"><span class="intent-icon">🧺</span><span><strong>Consultar produtos</strong><small>Confira produtos, preços e prazos disponíveis para o seu endereço.</small></span><b>→</b></button>
  <button class="intent-card" onclick="go('learn')"><span class="intent-icon">🛡️</span><span><strong>Entender como funciona</strong><small>Veja o que acontece desde a escolha até receber o pedido.</small></span><b>→</b></button>
  <button class="intent-card" onclick="go('earn')"><span class="intent-icon">🎁</span><span><strong>Conhecer os benefícios</strong><small>Descubra cashback e indicações quando estiverem disponíveis.</small></span><b>→</b></button>
  <button class="intent-card" onclick="go('merchants')"><span class="intent-icon">🏪</span><span><strong>Tenho uma empresa</strong><small>Aproxime sua revenda dos clientes, mantendo seus canais.</small></span><b>→</b></button>
</div></section>`;

  const valueBridge=`<section class="home-value-bridge tamao-visitor-paths" aria-label="O TAMÃO conecta quem compra, vende e indica">
    <header class="visitor-paths-heading"><span class="section-kicker">UMA CIDADE, MAIS POSSIBILIDADES</span><h2>Compre. Venda. Indique. Divulgue sua marca.</h2><p>Mais facilidade nas compras, mais uma vitrine para empresas e uma rede de pessoas que compartilha oportunidades. Escolha como participar.</p></header>
    <div class="visitor-paths-grid">
      <article class="visitor-path visitor-path-buyer"><span class="visitor-path-icon" aria-hidden="true">🛍️</span><small>PARA VOCÊ</small><h3>Compare, escolha e aproveite mais vantagens.</h3><p>Consulte preços totais das revendas para seu CEP, descubra benefícios de compras elegíveis e acompanhe o pedido.</p><button type="button" onclick="startHomeBrowse()">Escolher produtos →</button></article>
      <article class="visitor-path visitor-path-merchant"><span class="visitor-path-icon" aria-hidden="true">🏪</span><small>PARA SUA EMPRESA</small><h3>Sua revenda pode alcançar novos clientes.</h3><p>Ganhe outra vitrine para ser encontrada, receber oportunidades de pedidos e vender mais itens da sua loja, mantendo preços e entregas sob seu controle.</p><button type="button" onclick="go('merchants')">Quero vender <span aria-hidden="true">→</span></button></article>
      <article class="visitor-path visitor-path-network"><span class="visitor-path-icon" aria-hidden="true">🤝</span><small>PARA SUA REDE</small><h3>Sua indicação pode aproximar pessoas e negócios.</h3><p>Compartilhe seu convite pessoal, apresente revendas e acompanhe suas indicações. Conheça também as campanhas que oferecem benefícios elegíveis.</p><button type="button" onclick="go('earn')">Quero indicar <span aria-hidden="true">→</span></button></article>
      <article class="visitor-path visitor-path-sponsor"><span class="visitor-path-icon" aria-hidden="true">📣</span><small>PARA SUA MARCA</small><h3>Esteja presente nas escolhas da cidade.</h3><p>Conheça propostas de divulgação regional identificada e ações com benefícios, definidas junto ao TAMÃO.</p><button type="button" onclick="go('sponsors')">Quero divulgar <span aria-hidden="true">→</span></button></article>
    </div>
  </section>`;
  return shell(`${regionalPriceSection}
${couponBanner}
<section class="hero marketing-hero ${conciseHome?'home-first-visit':''}"><div class="hero-grid"><div>
    <span class="eyebrow">${esc(eyebrow)}</span>
    ${rememberedRegion&&!testDemo?`<div class="local-welcome" aria-label="Sua região identificada"><span aria-hidden="true">📍</span><span><strong>Olá, ${esc(rememberedRegion.city)}!</strong><small>Consulta por CEP • ${esc(rememberedRegion.state)}. A disponibilidade depende das ofertas para seu endereço.</small></span></div>`:''}
    <div class="hero-overline">COMPRE BEM. ECONOMIZE MAIS. COMPARTILHE.</div>
    <h1>Faltou em casa?<br><span class="hero-highlight">Tá na mão.</span></h1>
    ${homeIntentGuide}
    <p class="hero-lead"><strong>Compare preços e conheça as vantagens do TAMÃO.</strong> Gás, água e o essencial do dia a dia, em um só lugar. Veja referências da sua cidade e consulte ofertas e entrega pelo CEP.</p>

    <div class="purchase-starter ${conciseHome?'home-starter-neutral':''}" aria-label="Consultar produtos e atendimento da sua região">
      <input id="home-featured-code" type="hidden" value="${esc(featuredCode)}">
      ${conciseHome?'<div class="starter-product starter-product-explore"><div class="starter-product-icon" aria-hidden="true">🧺</div><div><span class="starter-label">COMECE PELA SUA ESCOLHA</span><strong>Gás, água e outros essenciais</strong><small>Escolha livre • Consulta por CEP</small></div><div class="starter-price"><small>SEU PRÓXIMO PASSO</small><b>Ver produtos</b></div></div>':`<div class="starter-product"><div class="starter-product-icon">${typeof tamaoProductArt==="function"?tamaoProductArt(featuredCode,featuredProduct,"hero"):esc(featuredIcon)}</div><div><span class="starter-label">COMECE PELO QUE PRECISA</span><strong>${esc(featuredName)}</strong><small>${esc(featuredCode)} • Consulta por CEP</small></div><div class="starter-price"><small>${cityFeaturedPrice?'PREÇO DIVULGADO':showPublicP13Reference?'REFERÊNCIA LOCAL':'CONSULTA'}</small><b>${priceText}</b></div></div>`}
      <details class="starter-postal-optional"><summary>${esc(deliveryRegionHint)} <span>(opcional neste momento)</span></summary><label class="starter-address" for="home-address"><span>${testDemo?'Onde entregar?':'Onde você quer receber?'}</span><div><span aria-hidden="true">📍</span><input id="home-address" autocomplete="${testDemo?'street-address':'postal-code'}" inputmode="${testDemo?'text':'numeric'}" maxlength="${testDemo?'160':'9'}" placeholder="${testDemo?'Digite seu endereço':'Ex.: 97300-000'}" value="${esc(testDemo?(state.address||''):String(state.postalCode||'').replace(/^(\d{5})(\d{0,3}).*$/,(m,a,b)=>b?a+'-'+b:a))}" onkeydown="if(event.key==='Enter'){event.preventDefault();${conciseHome?'startHomeBrowse()':'startCustomerAvailability()'}}" ${disabled&&!acquisitionOpen?'disabled':''}></div></label></details>
      <button class="primary starter-cta" onclick="${primaryAction}" ${disabled&&!acquisitionOpen?'disabled':''}>${esc(featuredIcon)} ${primaryLabel}</button>
      ${cityChecked&&!hasConfirmedCityOffers&&acquisitionOpen?`<div class="regional-action"><button class="ghost" onclick="openPrelaunchCustomerLead()">Sem opção para meu CEP? Quero receber um aviso →</button></div>`:''}
      <small class="starter-footnote">${esc(freshness)}</small>
    </div>
    <div class="hero-emotional-promise"><span aria-hidden="true">✦</span><span>Mais praticidade para comparar, escolher e voltar ao TAMÃO.</span></div>

    <div class="home-benefits-shortcuts" aria-label="Mais motivos para conhecer o TAMÃO">
      <span>✓ Sua cesta, suas escolhas</span>
      <span>✓ Acompanhamento após o aceite</span>
      <button type="button" onclick="go('club')">Cupons, cashback e Clube <span aria-hidden="true">→</span></button>
    </div>
    <div class="home-quick-category" role="group" aria-label="Escolha por onde começar">
      <span>O que você precisa hoje?</span>
      ${discoveryCounts.gas?'<button type="button" onclick="homeDiscoverFocus();homeFilterProducts(\'gas\')">Gás</button>':''}
      ${discoveryCounts.water?'<button type="button" onclick="homeDiscoverFocus();homeFilterProducts(\'water\')">Água</button>':''}
      ${discoveryCounts.other?'<button type="button" onclick="homeDiscoverFocus();homeFilterProducts(\'other\')">Outros itens</button>':''}
    </div>
    <div class="home-hero-links"><button type="button" onclick="go('learn')">Entenda como funciona <span aria-hidden="true">↗</span></button><button type="button" onclick="go('merchants')">Tenho uma empresa <span aria-hidden="true">↗</span></button>${acquisitionOpen?'<button type="button" class="home-notify-shortcut" onclick="openPrelaunchCustomerLead()">Quero receber aviso de disponibilidade <span aria-hidden="true">↗</span></button>':''}</div>

    <div class="trust-row" aria-label="O que você pode esperar"><span class="trust-chip">✓ Compare preços</span><span class="trust-chip">✓ Consulte pelo CEP</span><span class="trust-chip">✓ Descubra seus benefícios</span></div>
    ${internalPilot?'<div class="notice" style="margin-top:14px"><strong>Ambiente de validação interna.</strong><br>Nenhuma ação nesta prévia gera pedido real, cobrança ou baixa de estoque. O dado comercial real carregado no cenário é a faixa P13: R$ 115,90 mínimo, R$ 120,00 normal e R$ 125,00 máximo, com entrega incluída.</div>':''}
  </div>
  ${!conciseHome?`<div class="hero-visual" aria-label="Resumo visual dos benefícios do TAMÃO">
    <div class="visual-top"><span class="visual-dot"></span><strong>Acompanhe cada etapa do pedido</strong><span class="visual-live">EXEMPLO DE JORNADA</span></div>
    <div class="visual-product"><div class="visual-icon">🔥</div><div><strong>Botijão 13 kg</strong><small>Veja o total antes de pedir</small></div></div>
    <div class="visual-choice"><span><strong>Menor total</strong><small>Veja o valor com a entrega</small></span><span><strong>Menor prazo</strong><small>Veja a previsão de chegada</small></span></div>
    <div class="visual-status"><span class="visual-check">✓</span><div><strong>Você sabe quando foi confirmado</strong><small>O status “A caminho” só aparece após a saída informada pela revenda.</small></div></div>
  </div>`:''}
  ${conciseHome?`<aside class="home-editorial-visual" aria-label="Escolha visual de produtos do catálogo, sem oferta ou disponibilidade confirmadas">
    <span class="home-editorial-kicker">UMA ESCOLHA. O COMEÇO DE TUDO.</span>
    <div class="home-editorial-stage">
      <div class="home-editorial-orbit" aria-hidden="true"></div>
      ${heroVisualCards||'<button type="button" class="home-editorial-empty" onclick="startHomeBrowse()">Explorar produtos do catálogo →</button>'}
      ${heroVisualCodes.length>1?'<div class="home-editorial-extra" aria-hidden="true"><span>✦</span> E muito mais</div>':''}
    </div>
    <div class="home-editorial-bottom"><strong>Veja, escolha e consulte pelo CEP.</strong><small>Toque em um produto para montar a cesta. Preço e entrega dependem das opções confirmadas para seu endereço.</small>
      <button type="button" class="home-editorial-all" onclick="homeDiscoverFocus()">Explorar todos os produtos <span aria-hidden="true">→</span></button></div>
  </aside>`:''}
</div></section>

${discoveryTiles?`<section id="home-discover" class="home-discover" aria-label="Explore os produtos do TAMÃO">
  <div class="home-discover-heading"><div><span class="section-kicker">O ESSENCIAL EM UM SÓ LUGAR</span>
    <h2 tabindex="-1">Gás, água e muito mais: escolha por onde começar.</h2>
    <p>${!ready||market?.realSupplyConfigured===false?'Explore o catálogo de possibilidades. A disponibilidade é confirmada no seu CEP, antes de qualquer pedido.':'Escolha um produto para montar sua cesta. Preços finais e entregas dependem da sua região.'}</p></div>
    <button type="button" class="home-discover-all" onclick="startHomeBrowse()">Continuar para a cesta <span aria-hidden="true">→</span></button></div>
  <div class="home-discover-filter" role="group" aria-label="Filtrar produtos por categoria">${discoveryFilters}</div>
  <p id="home-discover-status" class="home-discover-status" role="status">${Math.min(6,discoveryEntries.length)} produtos em destaque. Selecione uma categoria para explorar outras opções.</p>
  <div id="home-discover-grid" class="home-discover-grid">${discoveryTiles}</div>
</section>`:''}

${adHomeSlot}

${tamaoDiscoveryEntryHub()}

${conciseHome&&typeof tamaoHomeBenefits==="function"?tamaoHomeBenefits({compact:true}):''}

${acquisitionOpen?prelaunchCustomerLeadSection():''}
${!conciseHome?valueBridge:''}
${!conciseHome&&typeof tamaoHomeBenefits==="function"?tamaoHomeBenefits():""}
${conciseHome?intentSection:''}

${acquisitionOpen&&!conciseHome?prelaunchTransparencyBand():''}
${reorderCard}

${conciseHome?'':intentSection}

${conciseHome?'':`<section class="section"><div class="protection-band"><div class="protection-icon">🛡️</div><div><span class="section-kicker light">SEU PEDIDO, SEM FICAR NA DÚVIDA.</span><h2>E se a revenda não puder entregar?</h2><p>O TAMÃO pode buscar outra revenda que consiga atender. Se a nova opção custar mais, você decide se aceita antes de qualquer mudança.</p></div><button class="secondary dark-secondary" onclick="go('learn')">Entenda sua proteção</button></div></section>

<section class="section value-proof-section"><div class="section-head"><div><span class="section-kicker">ANTES DE FAZER O PEDIDO</span><h2>Saiba o preço e o prazo antes de escolher.</h2></div></div>
<div class="value-proof-grid">
  <article class="value-proof"><span>01</span><div><strong>Preço total à vista</strong><p>Confira o total apresentado antes de confirmar seu pedido.</p></div></article>
  <article class="value-proof"><span>02</span><div><strong>Prazo para se programar</strong><p>Veja a previsão de entrega das opções disponíveis e escolha a mais conveniente.</p></div></article>
  <article class="value-proof"><span>03</span><div><strong>Você acompanha a entrega</strong><p>O parceiro confirma o pedido, e cada etapa fica visível até o recebimento.</p></div></article>
</div></section>

<section class="section"><div class="section-head"><div><span class="section-kicker">É SIMPLES ASSIM</span><h2>Você escolhe. A revenda confirma. Você acompanha.</h2><p>O pedido só é confirmado depois que a revenda aceita. Depois, você acompanha as etapas da entrega.</p></div><button class="ghost small desktop-only" onclick="go('learn')">Ver detalhes →</button></div>
<div class="how-grid">
  <div class="how-card"><span>1</span><div><strong>Escolha o que precisa</strong><p>Gás, água, carvão, lenha, gelo ou uma cesta com vários itens.</p></div></div>
  <div class="how-card"><span>2</span><div><strong>Informe onde entregar</strong><p>Procuramos revendas que possam entregar seus produtos no endereço informado.</p></div></div>
  <div class="how-card"><span>3</span><div><strong>Confira e escolha</strong><p>Veja total e previsão de entrega antes de confirmar. Quando houver várias opções, compare entre elas.</p></div></div>
  <div class="how-card"><span>4</span><div><strong>Acompanhe até receber</strong><p>Você vê quando o parceiro aceita, prepara, sai e conclui a entrega.</p></div></div>
</div></section>

<section class="section"><div class="section-head"><div><span class="section-kicker">O QUE PRECISA HOJE?</span><h2>O essencial da sua rotina, do jeito mais simples.</h2><p>Gás, água, carvão, lenha e gelo: descubra os itens que as revendas realmente oferecem no seu CEP. Sem precisar comprar gás para consultar os demais produtos.</p></div></div>
<div class="quick-grid">${homeProductEntries.length?homeProductEntries.map(([k,p])=>`<button class="quick-card" onclick="homeChooseProduct('${k}')" ${disabled?'disabled':''}><div class="quick-icon">${typeof tamaoProductArt==="function"?tamaoProductArt(k,p):esc(p.icon)}</div><div class="quick-title">${esc(customerProductName(k,p))}</div><div class="quick-sub">${preview?'Consultar disponibilidade':'Consultar agora'}</div></button>`).join(''):'<div class="empty card">Nenhum produto está configurado para consulta agora.</div>'}</div></section>

${internalPilot?`<section class="section"><div class="card flat"><span class="section-kicker">AMBIENTE INTERNO</span><h2 style="margin-top:6px">Gas e Lenheira do JR</h2><p class="muted">Faixa comercial P13 configurada para validação interna. Esta visualização não altera a operação pública.</p><button class="secondary" onclick="setMode('merchant')">Abrir painel interno da revenda</button></div></section>`:''}



<section class="section"><div class="section-head"><div><span class="section-kicker">CUIDADO EM CADA ETAPA</span><h2>Você sabe o que foi confirmado.</h2></div></div>
<div class="grid cards-3">
  <div class="card feature-card"><div class="feature-icon">🛡️</div><h3>Revenda preparada para seu pedido</h3><p>Uma revenda só aparece nas opções quando cumpre as exigências para vender os produtos e entregar no seu endereço.</p></div>
  <div class="card feature-card"><div class="feature-icon">📍</div><h3>Saiu para entrega? Você fica sabendo.</h3><p>O aviso só aparece quando a revenda confirma que saiu para entregar.</p></div>
  <div class="card feature-card"><div class="feature-icon">🔐</div><h3>Entrega com código</h3><p>A conclusão exige pagamento confirmado e o código de recebimento do pedido.</p></div>
</div></section>

<section class="section"><div class="opportunity-band"><div><span class="section-kicker light">CONHEÇA OS BENEFÍCIOS</span><h2>Benefícios para aproveitar nas próximas compras.</h2><p>Veja como funcionam o cashback e as indicações. Cada benefício tem suas próprias condições de participação.</p></div><div class="opportunity-actions"><button class="primary light-primary" onclick="go('club')">Ver benefícios de compra</button><button class="secondary dark-secondary" onclick="go('earn')">Indicação ou parceria</button></div></div></section>

<section class="section"><div class="section-head"><div><span class="section-kicker">SUA EMPRESA TAMBÉM TEM LUGAR AQUI</span><h2>Anuncie seu comércio. Receber pedidos pelo TAMÃO é opcional.</h2><p>Crie sua campanha ou cadastre sua empresa para vender.</p></div></div><div class="merchant-home-card"><div><span class="merchant-home-rate">TAMÃO ADS</span><small>publicidade local</small></div><div><strong>Mais visibilidade para sua empresa, sem papelada na entrada.</strong><p>Prepare sua campanha sem cadastrar uma revenda. A publicação exige aprovação.</p></div><div><button class="primary" onclick="go('sponsors')">Quero anunciar minha empresa →</button><button class="text-link" onclick="openPrelaunchMerchantLead()">Solicitar contato</button></div></div></section>`}`)
}
// V1.302: explain the next buyer action without bypassing real availability,
// quote validation, server-side permissions or the existing payment flow.
function customerCheckoutJourney({hasItems=false,hasAddress=false,hasPhone=false,
  hasOffers=false,loadingOffers=false,pendingOrder=false}={}){
  if(pendingOrder)return '<aside class="buyer-journey buyer-journey-pending" aria-label="Seu pedido em andamento">'+
    '<strong>Seu pedido já está em andamento.</strong>'+
    '<p>Acompanhe a confirmação da revenda e a entrega antes de iniciar outro.</p>'+
    '<button type="button" class="primary" onclick="go(\'tracking\')">Acompanhar meu pedido →</button></aside>';
  const stages=[
    {key:'cart',label:'Produtos',done:hasItems,enabled:true},
    {key:'address',label:'Endereço',done:hasAddress,enabled:true},
    {key:'contact',label:'Contato',done:hasPhone,enabled:hasAddress},
    {key:'offers',label:'Opções',done:hasOffers,enabled:hasAddress&&hasItems}
  ];
  let nextKey='',nextTitle='',nextDescription='';
  if(!hasItems){
    nextKey='cart';nextTitle='Escolha o que você precisa';
    nextDescription='Escolha seus produtos. A cesta pode mudar antes de enviar.';
  }else if(!hasAddress){
    nextKey='address';nextTitle='Confirme onde quer receber';
    nextDescription='Informe CEP e número para consultar a entrega.';
  }else if(!hasPhone){
    nextKey='contact';nextTitle='Informe um telefone para a entrega';
    nextDescription='Informe um telefone com DDD para a entrega.';
  }else if(loadingOffers){
    nextKey='offers';nextTitle='Consultando opções reais';
    nextDescription='Buscando opções para seu endereço.';
  }else if(!hasOffers){
    nextKey='offers';nextTitle='Confira a disponibilidade';
    nextDescription='Confira os preços e prazos disponíveis. Consultar não cria pedido.';
  }else{
    nextKey='offers';nextTitle='Compare e escolha com tranquilidade';
    nextDescription='Veja total e prazo. A revenda ainda precisará aceitar o pedido.';
  }
  const steps=stages.map((stage,index)=>'<li class="'+(stage.done?'is-done':stage.key===nextKey?'is-current':'is-upcoming')+'">'+
    '<button type="button" '+(stage.enabled?'onclick="customerCheckoutFocusStep(\''+stage.key+'\')"':'disabled')+
      ' aria-current="'+(stage.key===nextKey?'step':'false')+'" aria-label="Etapa '+(index+1)+': '+stage.label+
      (stage.done?', concluída':stage.key===nextKey?', próxima':'')+'">'+
      '<span class="buyer-journey-number" aria-hidden="true">'+(stage.done?'✓':String(index+1))+'</span>'+
      '<span>'+stage.label+'</span></button></li>').join('');
  return '<aside class="buyer-journey buyer-journey-compact" aria-label="Etapas da compra">'+
    '<ol class="buyer-journey-steps">'+steps+'</ol>'+
    '<p class="buyer-journey-next buyer-journey-hint" role="status"><strong>'+nextTitle+'.</strong> '+nextDescription+'</p>'+
    '</aside>';
}
function customerCheckoutFocusStep(step){
  const targets={
    cart:['customer-cart',''],address:['customer-address',''],
    contact:['customer-contact','delivery-phone'],offers:['customer-offers','']
  };
  const target=targets[String(step||'')];
  if(!target)return false;
  const area=document.getElementById(target[0]);
  if(!area)return false;
  const panel=area.closest('details')||(step==='cart'?area.querySelector?.('.buyer-cart-edit'):null);
  if(panel)panel.open=true;
  area.scrollIntoView({block:'start',behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'auto':'smooth'});
  const input=target[1]?document.getElementById(target[1]):
    step==='address'?(document.getElementById('postal-code')||document.getElementById('address')):
    null;
  if(input?.focus)input.focus({preventScroll:true});
  else area.querySelector?.('h2')?.focus({preventScroll:true});
  return true;
}
function buyerCartFilter(group){
  const chosen=['all','gas','water','other'].includes(group)?group:'all';
  const catalog=document.getElementById('buyer-cart-catalog');
  if(!catalog)return false;
  const rows=catalog.querySelectorAll('[data-buyer-cart-kind]');
  let featured=0,visible=0;
  for(const row of rows){
    const selected=row.dataset.buyerCartSelected==='true';
    const show=selected||(chosen==='all'
      ?featured<8:row.dataset.buyerCartKind===chosen);
    if(!selected)featured++;
    row.hidden=!show;
    if(show)visible++;
  }
  for(const tab of document.querySelectorAll('[data-buyer-cart-filter]')){
    tab.setAttribute('aria-pressed',String(tab.dataset.buyerCartFilter===chosen));
  }
  const status=document.getElementById('buyer-cart-feedback');
  if(status)status.textContent=visible+' '+(visible===1?'produto visível.':'produtos visíveis.')+
    ' Os itens da sua cesta continuam à vista.';
  return true;
}
function requestUnavailableDelivery(){
 const items=Object.entries(state.cart||{}).filter(([,q])=>Number(q)>0)
  .map(([code,q])=>q+' x '+(products[code]?.name||code)).join('; ');
 globalThis.tamaoCartRequestDraft=('[Consulta de atendimento] Produtos: '+items+
  '. CEP: '+String(state.postalCode||'')+
  '. Confirme a disponibilidade e o valor. Não é pedido nem cobrança.').slice(0,2000);
 go('contact');
}
globalThis.requestUnavailableDelivery=requestUnavailableDelivery;
let buyerCartEditorOpen=false;
function customerCartEditorToggle(panel){
  if(panel?.isConnected!==true)return false;
  buyerCartEditorOpen=panel.open===true;
  return true;
}
function orderPage(){
  const testDemo=globalThis.__CHAMA_TEST__===true;
  const internalPilot=globalThis.CHAMA_INTERNAL_PILOT===true;
  const liveMode=globalThis.liveRequested?.()===true;
  const ready=globalThis.liveReady?.()===true;
  const preview=!testDemo&&globalThis.prelaunchExamplesEnabled?.()===true;
  const hasAddress=testDemo
    ? !!state.address
    : !!state.address
      && /^[0-9]{8}$/.test(String(state.postalCode||''))
      && /^[0-9]{1,6}[A-Za-z]?$/.test(String(state.addressNumber||''));
  const hasItems=hasCartItems();
  const cartProducts=Object.entries(products).filter(([code,p])=>p?.hidden!==true&&/^[A-Z][A-Z0-9_]{1,31}$/.test(code));
  const cartNeedsFilter=cartProducts.length>8;
  const cartGroups={gas:0,water:0,other:0};
  for(const [code,product] of cartProducts)cartGroups[homeProductGroup(code,product)]++;
  const cartFilterControls=cartNeedsFilter?[
    ['all','Destaques'],['gas','Gás'],['water','Água'],['other','Outros']
  ].filter(([kind])=>kind==='all'||cartGroups[kind]>0).map(([kind,label])=>
    `<button type="button" data-buyer-cart-filter="${kind}" aria-pressed="${kind==='all'}" onclick="buyerCartFilter('${kind}')">${label}</button>`).join(''):'';
  const cartRows=cartProducts.map(([code,product],index)=>{
    const selected=Number(state.cart?.[code]||0)>0;
    return `<div class="buyer-cart-item" data-buyer-cart-kind="${homeProductGroup(code,product)}" data-buyer-cart-selected="${selected}" ${cartNeedsFilter&&!selected&&index>=8?'hidden':''}>${cartRow(code,product)}</div>`;
  }).join('');
  const initiallyVisible=cartProducts.filter(([code],index)=>Number(state.cart?.[code]||0)>0||!cartNeedsFilter||index<8).length;
  const hasGlp=hasGlpCart();
  const needsContainer=hasGlp&&state.checkout.glpContainerMode==='needs_container';
  const os=testDemo?(hasItems?offers():[]):(ready?(liveRuntime.offers||[]):[]);
  // A quote can expire between network refresh and UI render. Only display
  // offers with a valid expiry in the real checkout, never a stale action card.
  const freshOffers=customerEligibleCheckoutOffers(os,{testDemo});
  const singleSupplier=(internalPilot&&freshOffers.length===1)||(!testDemo&&ready&&freshOffers.length===1&&liveRuntime.marketMode==='single_supplier');
  const pendingOrder=testDemo
    ? state.orders.find(isLiveOrder)
    : (liveRuntime.order&&!['SETTLED','CANCELLED'].includes(liveRuntime.order.status)?liveRuntime.order:null);

  let liveNotice='';
  if(internalPilot){
    liveNotice='<div class="notice" style="margin-bottom:14px"><strong>Ambiente interno.</strong><br>Esta jornada não gera venda, cobrança, entrega ou alteração no banco operacional.</div>';
  }else if(!testDemo&&liveMode&&!ready&&liveRuntime?.status!=='guest'){
    const message=liveRuntime?.status==='loading'
      ? 'Preparando a consulta…'
      : liveRuntime?.status==='unsafe-origin'
        ? 'A compra online não está disponível por esta origem. Acesse o endereço oficial do TAMÃO.'
        : 'O serviço de pedidos está indisponível agora. Nenhum pedido foi criado.';
    liveNotice=`<div class="notice ${liveRuntime?.status==='unavailable'?'danger':''}" style="margin-bottom:14px"><strong>Compra online</strong><br>${esc(message)}</div>`;
  }

  let offerBlock='';
  // No supplier: enable a support request without creating an order.
  if(hasItems&&!hasAddress&&!testDemo&&preview){
    offerBlock='<div class="notice" role="status"><strong>Precisa destes produtos?</strong><br>Informe seu endereço para consultar a entrega. Se preferir, envie a cesta ao atendimento TAMÃO e receba uma resposta sobre disponibilidade e valor.<div class="order-actions"><button type="button" class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button></div><small>Solicitação sem compra ou cobrança. O preço final ainda não foi confirmado.</small></div>';
  }
  if(hasItems&&hasAddress){
    if(preview){
      offerBlock='<div class="notice"><strong>Ainda não encontramos uma revenda que entregue neste CEP.</strong><br>Você pode solicitar atendimento sem finalizar uma compra.<div class="order-actions"><button class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button><button class="secondary small" onclick="openPrelaunchCustomerLead()">Receber aviso de disponibilidade</button></div></div>';
    }else if(testDemo&&freshOffers.length){
      offerBlock=checkoutOfferComparison(freshOffers);
    }else if(ready&&liveRuntime.loadingOffers){
      offerBlock='<div class="empty card">Procurando opções para sua cesta…</div>';
    }else if(ready&&liveRuntime.error){
      offerBlock=`<div class="notice danger"><strong>Não foi possível atualizar as opções.</strong><br>${esc(liveRuntime.error)}<div class="order-actions"><button class="secondary small" onclick="liveRefreshOffers().catch(()=>{})">Tentar novamente</button><button class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button></div><small>Não cria compra nem cobrança.</small></div>`;
    }else if(ready&&freshOffers.length){
      offerBlock=checkoutOfferComparison(freshOffers);
    }else if(ready&&liveRuntime.commerceLaunchBlocked){
      offerBlock='<div class="notice"><strong>Pedidos temporariamente indisponíveis.</strong><br>Novas compras estão pausadas no momento. Pedidos existentes continuam acompanháveis normalmente.<div class="order-actions"><button class="secondary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button></div></div>';
    }else if(ready&&liveRuntime.deliveryCompatibilityBlocked){
      offerBlock='<div class="notice"><strong>Não encontramos uma operação habilitada para entregar esta combinação de itens agora.</strong><br>Se precisar com urgência, tente separar o GLP dos demais produtos ou consulte novamente depois.</div>';
    }else if(ready&&liveRuntime.paymentMethodUnavailable){
      offerBlock=`<div class="empty card"><strong>Não encontramos uma revenda que aceite ${esc(paymentLabel(state.checkout.paymentMethod))} neste pedido agora.</strong><br><span class="muted tiny">Escolha outra forma de pagamento ou consulte novamente depois.</span></div>`;
    }else if(ready&&liveRuntime.scheduledDeliveryUnavailable){
      offerBlock='<div class="empty card"><strong>Nenhuma revenda está aceitando essa janela agendada agora.</strong><br><span class="muted tiny">Escolha “Agora” ou outra janela para consultar novamente.</span></div>';
    }else if(ready&&os.length&&freshOffers.length===0){
      offerBlock='<div class="empty card offer-expired-notice" role="status"><strong>As opções desta consulta expiraram.</strong><p class="muted tiny">O preço e o prazo podem ter mudado. Consulte novamente para receber opções atualizadas. Nenhum pedido foi enviado.</p><button type="button" class="primary" onclick="liveRefreshOffers().catch(()=>{})">Atualizar opções →</button></div>';
    }else if(ready&&needsContainer&&liveRuntime.lastSyncAt){
      offerBlock='<div class="empty card"><strong>Ainda não encontramos uma revenda com carga e vasilhame disponíveis para este pedido.</strong><br><span class="muted tiny">A revenda precisa ter carga e vasilhame disponíveis.</span></div>';
    }else if(ready&&liveRuntime.lastSyncAt){
      offerBlock='<div class="empty card"><strong>Nenhuma entrega disponível para esta cesta neste momento.</strong><p class="muted tiny">Você pode solicitar atendimento ou consultar novamente. Não gera compra nem cobrança.</p><div class="order-actions"><button class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button><button class="ghost small" onclick="liveRefreshOffers().catch(()=>{})">Consultar novamente</button></div></div>';
    }else if(ready){
      offerBlock='<div class="empty card"><button class="primary" onclick="liveRefreshOffers().catch(()=>{})">Procurar opções</button></div>';
    }else{
      offerBlock='<div class="empty card">Não foi possível consultar as opções agora.'+
        (!testDemo&&liveMode&&liveRuntime?.status==='unavailable'
          ?'<div class="order-actions"><button class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button></div><small>Não gera compra nem cobrança.</small>'
          :'')+'</div>';
    }
  }

  const savedPhone=String(state.checkout.customerPhoneDigits||'').replace(/\D/g,'');
  const hasPhone=/^[0-9]{10,11}$/.test(savedPhone);
  const currentOffers=hasAddress&&hasItems&&(testDemo||ready)?freshOffers:[];
  const buyerGuide=customerCheckoutJourney({
    hasItems,hasAddress,hasPhone,hasOffers:currentOffers.length>0,
    loadingOffers:ready&&liveRuntime.loadingOffers,pendingOrder:Boolean(pendingOrder)
  });

  const paymentBlock=preview
    ? '<div class="empty card">Escolha os produtos e consulte a disponibilidade para ver as formas de pagamento aceitas.</div>'
    : `<div class="card flat form-stack"><div class="input-wrap"><label for="payment-method">Como você pretende pagar?</label><select id="payment-method" class="input" onchange="setPaymentMethod(this.value)"><option value="pix" ${state.checkout.paymentMethod==='pix'?'selected':''}>Pix na entrega</option><option value="card" ${state.checkout.paymentMethod==='card'?'selected':''}>Cartão na maquininha da revenda</option><option value="cash" ${state.checkout.paymentMethod==='cash'?'selected':''}>Dinheiro na entrega</option></select><small class="field-help">Você paga à revenda na entrega. Não há pagamento antecipado nesta etapa.</small></div>${state.checkout.paymentMethod==='cash'?`<div class="input-wrap"><label>Troco rápido<select class="input" onchange="if(this.value)setCashTender(this.value)"><option value="">Escolha um valor</option><option value="50">R$ 50</option><option value="100">R$ 100</option><option value="150">R$ 150</option><option value="200">R$ 200</option></select></label><label for="cash-tender">Troco para quanto?</label><input id="cash-tender" class="input" type="number" inputmode="decimal" min="1" max="10000" step="0.01" placeholder="Ex.: 150,00" value="${state.checkout.cashTenderCents?esc((state.checkout.cashTenderCents/100).toFixed(2)):''}" onchange="setCashTender(this.value)"><small class="field-help">Deixe vazio se não precisar informar troco. O entregador verá este valor antes de sair.</small></div>`:''}${state.user.cashback>0?`<label class="check-row"><input type="checkbox" ${state.checkout.useCashback?'checked':''} onchange="toggleCashback(this.checked)"><span><strong>Usar cashback</strong><small>Saldo regular disponível conforme a oferta</small></span></label>`:''}${globalThis.liveRequested?.()&&(globalThis.liveRuntime?.offers||[]).some(o=>o.welcomeBenefitEligible===true&&o.welcomeDiscountCents===100)?`<label class="check-row"><input type="checkbox" ${state.checkout.useWelcomeBonus?'checked':''} onchange="toggleWelcomeBonus(this.checked)"><span><strong>Usar presente de boas-vindas de R$ 1</strong><small>Em revendas participantes. Não acumulável com cashback ou cupom pago na mesma compra. Pague o valor líquido à revenda.</small></span></label>`:''}</div>`;

  const containerBlock=hasGlp
    ? `<section class="section"><div class="section-head"><div><h2>Como será o botijão?</h2><p>O preço depende da troca do botijão.</p></div></div><div class="card flat form-stack"><label class="check-row"><input type="radio" name="glp-container" value="exchange" ${state.checkout.glpContainerMode!=='needs_container'?'checked':''} onchange="setGlpContainerMode('exchange')"><span><strong>Tenho botijão vazio para troca</strong><small>Você troca o botijão vazio pela carga cheia.</small></span></label><label class="check-row"><input type="radio" name="glp-container" value="needs_container" ${state.checkout.glpContainerMode==='needs_container'?'checked':''} onchange="setGlpContainerMode('needs_container')"><span><strong>Não tenho vasilhame</strong><small>A consulta inclui um vasilhame compatível para cada carga.</small></span></label>${needsContainer?'<div class="notice"><strong>Vasilhame incluído na consulta.</strong><br>A oferta só aparece se a revenda tiver preço confirmado e estoque tanto da carga quanto do recipiente.</div>':'<div class="notice success"><strong>Compra por troca.</strong><br>O total pressupõe a troca do botijão vazio compatível.</div>'}</div></section>`
    : '';

  const savedDeliveryNote=String(state.checkout.deliveryNotes||'');
  const selectedDeliveryNote=CUSTOMER_DELIVERY_NOTE_PRESETS.find(row=>row[2]===savedDeliveryNote)?.[0]||'';
  const customDeliveryNote=Boolean(savedDeliveryNote&&!selectedDeliveryNote);
  const selectedCart=cartProducts.filter(([code])=>Number(state.cart?.[code]||0)>0);
  const selectedCartUnits=selectedCart.reduce((total,[code])=>total+Number(state.cart[code]),0);
  const selectedCartCopy=selectedCart.map(([code,product])=>Number(state.cart[code])+'× '+customerProductName(code,product)).join(' · ');
  const directSeller=typeof tamaoDirectSellerId==='function'?tamaoDirectSellerId():'';
  const directSellerPanel=/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(directSeller)
    ?'<aside class="card flat" style="margin:14px 0 20px;padding:17px;border:1px solid #b9ddc4;background:#f1f8f2;border-radius:15px" aria-label="Compra direcionada à revenda">'+
     '<strong>Você está comprando pela página de uma revenda.</strong><p class="muted" style="margin:7px 0 12px">Esta consulta mostra ofertas somente da empresa escolhida. Se ela não atender seu CEP, não trocamos de revenda automaticamente.</p>'+
     '<button type="button" class="secondary small" onclick="tamaoDirectSellerAllOptions()">Ver opções de todas as revendas</button></aside>'
    :directSeller==='invalid'?'<div class="notice danger">Link de revenda inválido. Volte à página da empresa antes de solicitar uma compra.</div>':'';
  return shell(`<section class="page tamao-checkout-page"><button class="back" onclick="go('home')">← Voltar</button><span class="eyebrow">PEDIR AGORA</span><h1 class="page-title">Faça seu pedido</h1><p class="muted page-lead">Escolha os produtos, informe o CEP e confira o total com entrega antes de enviar.</p>
${typeof tamaoAccountGateMarkup==='function'?tamaoAccountGateMarkup():''}
${buyerGuide}
${!testDemo&&!ready?'<div class="notice">Para ver ofertas reais e pedir, confirme sua conta com nome, telefone e e-mail. Sua cesta continua disponível.</div>':''}
${directSellerPanel}
${!testDemo&&/^[0-9]{8}$/.test(String(state.postalCode||''))&&!state.addressNumber?`<div class="order-handoff-note" role="status"><span aria-hidden="true">✓</span><div><strong>Seu CEP já veio da consulta.</strong><small>Falta apenas informar o número para verificarmos as ofertas do seu endereço.</small></div></div>`:''}
${liveNotice}
${pendingOrder?`<div class="notice" style="margin-bottom:14px"><strong>Você já possui um pedido em andamento.</strong><br>Conclua ou cancele o pedido ${esc(pendingOrder.publicCode||pendingOrder.id)} antes de criar outro.<br><button class="ghost small" onclick="go('tracking')">Acompanhar pedido →</button></div>`:''}
<div class="tamao-checkout-workspace${hasItems?' has-items':''}"><aside class="tamao-checkout-basket">
<section class="section" id="customer-cart"><div class="section-head"><div><h2 tabindex="-1">Sua cesta</h2>${hasItems?'':'<p>Adicione o que precisa. Cada produto pode ser comprado separadamente.</p>'}</div></div>
  ${hasItems?`<div class="buyer-cart-selection"><strong>${selectedCartUnits} ${selectedCartUnits===1?'unidade selecionada':'unidades selecionadas'}</strong><p>${esc(selectedCartCopy)}</p><small>Preço e entrega são confirmados após a consulta do endereço.</small></div>`:''}
  <details class="buyer-cart-edit" ${!hasItems||buyerCartEditorOpen?'open':''} ontoggle="customerCartEditorToggle(this)"><summary>${hasItems?'Alterar produtos e quantidades':'Escolher produtos'}<span aria-hidden="true">+</span></summary><div class="buyer-cart-edit-body">
  ${cartNeedsFilter?`<div class="buyer-cart-filter" role="group" aria-label="Filtrar produtos para adicionar">${cartFilterControls}</div>
  <p id="buyer-cart-feedback" class="buyer-cart-feedback" role="status">${initiallyVisible} produtos em destaque. Os itens da sua cesta continuam à vista.</p>`:''}
  <div class="card flat buyer-cart-catalog" id="buyer-cart-catalog">${cartRows||'<div class="empty">Nenhum produto configurado para adicionar.</div>'}</div></div></details></section>

</aside><div class="tamao-checkout-details"><div class="card flat form-stack order-address-card" id="customer-address">
  <h2>Onde vamos entregar?</h2>
  ${testDemo?`<div class="field-row">
    <div class="input-wrap"><label for="postal-code">CEP</label><input id="postal-code" class="input" autocomplete="postal-code" inputmode="numeric" maxlength="9" placeholder="Ex.: 97300-000" value="${esc(String(state.postalCode||'').replace(/^(\d{5})(\d{0,3})$/,(m,a,b)=>b?a+'-'+b:a))}"><small class="field-help">Opcional na simulação.</small></div>
    <div class="input-wrap"><label for="address">Endereço de entrega</label><input id="address" class="input" autocomplete="street-address" maxlength="160" placeholder="Ex.: Rua General Câmara, 123" value="${esc(state.address||'')}"></div>
  </div>`:`<div class="field-row">
    <div class="input-wrap"><label for="postal-code">CEP</label><input id="postal-code" class="input" autocomplete="postal-code" inputmode="numeric" maxlength="9" aria-describedby="address-auto-status" placeholder="Ex.: 97300-000" value="${esc(String(state.postalCode||'').replace(/^(\d{5})(\d{0,3})$/,(m,a,b)=>b?a+'-'+b:a))}" oninput="deliveryAddressDraftChanged()" onchange="deliveryAddressDraftChanged()"><small class="field-help">O servidor confirma rua, bairro e atendimento para o CEP informado.</small></div>
    <div class="input-wrap"><label for="address-number">Número</label><input id="address-number" class="input" autocomplete="address-line2" inputmode="text" maxlength="7" aria-describedby="address-auto-status" placeholder="Ex.: 123" value="${esc(state.addressNumber||'')}" oninput="deliveryAddressDraftChanged()" onchange="deliveryAddressDraftChanged()"><small class="field-help">Use números e, se necessário, uma letra.</small></div>
  </div>
  ${state.address?`<div class="notice success"><strong>Endereço confirmado pelo servidor.</strong><br>${esc(state.address)}</div>`:'<div class="notice">A rua não é digitada manualmente: ela vem do CEP validado.</div>'}`}
  ${testDemo
    ?`<button class="primary" onclick="setAddress()">Validar endereço de teste</button>`
    :ready
      ?`<div class="address-auto-status" id="address-auto-status" role="status" aria-live="polite"><span aria-hidden="true">📍</span><span>${liveRuntime.loadingOffers?'Consultando opções para seu endereço…':hasAddress?'Endereço confirmado. Compare as opções disponíveis abaixo.':liveRuntime.error?'Não foi possível concluir a consulta. Você pode tentar novamente.':'Informe CEP e número. Consultaremos as ofertas automaticamente.'}</span></div>
        ${liveRuntime.error?`<button class="secondary small" onclick="setAddress()">Tentar novamente</button>`:''}`
      :`<div class="address-auto-status" id="address-auto-status" role="status" aria-live="polite"><span aria-hidden="true">📍</span><span>Confira o CEP e o número. A consulta depende da conexão com o serviço.</span></div><button class="primary" onclick="setAddress()">Consultar endereço</button>`}
  <small class="field-help">${testDemo?'Dados do ambiente interno.':'Os preços só aparecem após o servidor validar CEP e número.'}</small>
</div>
${hasAddress?`<div class="card flat form-stack buyer-contact-card" id="customer-contact" style="margin-top:12px">
  <h3>Seu contato para a entrega</h3>
  <div class="input-wrap"><label for="delivery-phone">Telefone com DDD</label><input id="delivery-phone" class="input" type="tel" inputmode="tel" autocomplete="tel" maxlength="18" aria-describedby="delivery-phone-feedback" placeholder="Ex.: (55) 99999-1234" value="${esc(formatDeliveryPhone(state.checkout.customerPhoneDigits))}" onchange="deliveryDetailsChanged()"><small id="delivery-phone-feedback" class="field-help" role="status" aria-live="polite">Obrigatório para concluir o pedido. A revenda recebe o contato apenas depois de aceitar.</small></div>
  <details class="buyer-extra-details" ${state.checkout.addressComplement||state.checkout.deliveryReference||state.checkout.deliveryNotes?'open':''}>
    <summary>Complemento, referência ou recado para a entrega (opcional)</summary>
  <div class="field-row">
    <div class="input-wrap"><label for="address-complement">Complemento</label><input id="address-complement" class="input" maxlength="120" placeholder="Ex.: casa dos fundos, ap. 202" value="${esc(state.checkout.addressComplement||'')}" onchange="deliveryDetailsChanged()"></div>
    <div class="input-wrap"><label for="delivery-reference">Ponto de referência</label><input id="delivery-reference" class="input" maxlength="160" placeholder="Ex.: ao lado da farmácia" value="${esc(state.checkout.deliveryReference||'')}" onchange="deliveryDetailsChanged()"></div>
  </div>
  <div class="input-wrap"><label for="delivery-note-choice">Recado para o entregador (opcional)</label>
  <select id="delivery-note-choice" class="input" onchange="customerDeliveryNotePresetChanged(this.value)">
    <option value="" ${!savedDeliveryNote?'selected':''}>Sem recado</option>
    ${CUSTOMER_DELIVERY_NOTE_PRESETS.map(([key,label])=>`<option value="${esc(key)}" ${selectedDeliveryNote===key?'selected':''}>${esc(label)}</option>`).join('')}
    <option value="custom" ${customDeliveryNote?'selected':''}>Escrever outro recado</option>
  </select></div>
  <details id="delivery-notes-custom" ${customDeliveryNote?'open':''}><summary>Escrever recado diferente</summary>
  <div class="input-wrap"><label for="delivery-notes">Instruções para a entrega</label><textarea id="delivery-notes" class="input" maxlength="240" rows="2" placeholder="Ex.: chamar no portão; cachorro no pátio." onchange="deliveryDetailsChanged()">${esc(state.checkout.deliveryNotes||'')}</textarea><small class="field-help">Evite dados desnecessários. Essas informações ficam vinculadas ao pedido para a operação responsável.</small></div>
  </details>
  </details>
</div>`:''}
${deliveryScheduleBlock()}
${containerBlock}
${hasItems&&hasAddress?`<section class="section"><div class="section-head"><div><h2>Como pretende pagar</h2><p>${preview?'As formas disponíveis serão mostradas quando houver atendimento para sua consulta.':'Escolha a forma e confira novamente antes do pedido.'}</p></div></div>${paymentBlock}</section><section class="section" id="customer-offers"><div class="section-head"><div><span class="section-kicker">${singleSupplier?'OPÇÃO DISPONÍVEL':'COMPARE ANTES DE PEDIR'}</span><h2>${preview?'Disponibilidade para sua região':singleSupplier?'Preço total e prazo do parceiro disponível':'Preço total e prazo lado a lado'}</h2><p>${preview?'As opções aparecem aqui assim que houver uma revenda disponível para esta cesta e CEP.':internalPilot?'Há um único fornecedor no cenário interno. A faixa comercial P13 vem da conversa com o parceiro; o preço desta simulação é calculado dentro dela. Prazo, estoque e trust são simulados.':singleSupplier?'Há uma revenda para este pedido. Confira o preço e o prazo antes de decidir.':'Escolha a opção que faz mais sentido para você.'}</p></div></div><div class="mini-protection">🛡️ <strong>Proteção do pedido:</strong> ${internalPilot?'nesta simulação, se o JR recusar ou ficar indisponível o pedido é encerrado, porque não existe segundo fornecedor no cenário.':singleSupplier?'o parceiro precisa aceitar. Se ele não puder atender e ainda não houver outra revenda elegível, o pedido é encerrado sem inventar uma alternativa.':'o parceiro precisa aceitar e qualquer alternativa mais cara depende da sua aprovação.'}</div>${offerBlock}</section>`:hasItems&&!hasAddress?(
  !testDemo&&liveMode&&((ready&&Boolean(liveRuntime.error))||(!ready&&liveRuntime?.status==='unavailable'))
    ?'<div class="notice danger"><strong>Não foi possível validar o endereço ou consultar as ofertas agora.</strong><p>CEP, disponibilidade e valores ainda precisam ser confirmados.</p><div class="order-actions"><button class="primary small" onclick="requestUnavailableDelivery()">Solicitar atendimento →</button></div><small>Não gera compra nem cobrança.</small></div>'
    :'<div class="notice">Informe o endereço para ver preço e prazo.</div>'
  ):!hasItems?'<div class="notice">Adicione pelo menos um produto para consultar as opções.</div>':''}</div></div></section>`)
}
function cartRow(k,p){
  const q=state.cart[k]||0;
  const label=customerProductName(k,p);
  return `<div class="cart-item"><div class="product-left"><div class="product-icon">${typeof tamaoProductArt==="function"?tamaoProductArt(k,p,"cart"):esc(p.icon)}</div><div><strong>${esc(label)}</strong><div class="tiny muted">${esc(customerProductMeta(k))}</div></div></div><div class="qty" aria-label="Quantidade de ${esc(label)}"><button aria-label="Diminuir" onclick="qty('${k}',-1)">−</button><strong>${q}</strong><button aria-label="Aumentar" onclick="qty('${k}',1)">+</button></div></div>`
}
let checkoutOfferSort='recommended';
function customerEligibleCheckoutOffers(all,{testDemo=false,now=Date.now()}={}){
  const rows=Array.isArray(all)?all:[];
  if(testDemo)return rows;
  return rows.filter(o=>{
    const expires=Date.parse(String(o?.expiresAt||''));
    return Number.isFinite(expires)&&expires>now+1000;
  });
}

function sortedCheckoutOffers(all,mode=checkoutOfferSort){
  const offers=Array.isArray(all)?all.slice():[];
  const ranked=offers.map((offer,index)=>({offer,index}));
  if(mode==='lowest')ranked.sort((a,b)=>Number(a.offer.total)-Number(b.offer.total)||a.index-b.index);
  if(mode==='soonest')ranked.sort((a,b)=>
    Number(a.offer.etaMax??a.offer.eta)-Number(b.offer.etaMax??b.offer.eta)
    ||a.index-b.index);
  return ranked.map(x=>x.offer);
}
function offerComparisonFacts(all){
  if(!Array.isArray(all)||all.length<2)return {uniquePrice:null,uniqueTime:null};
  const money=all.map(o=>Math.round(Number(o.total)*100));
  const estimates=all.map(o=>Number(o.etaMax??o.eta));
  const lowest=Math.min(...money),soonest=Math.min(...estimates);
  return {
    uniquePrice:money.filter(n=>n===lowest).length===1?lowest:null,
    uniqueTime:estimates.filter(n=>n===soonest).length===1?soonest:null
  };
}
function checkoutOfferCards(all){
  const facts=offerComparisonFacts(all);
  return sortedCheckoutOffers(all).map(o=>offerCard(o,facts)).join('');
}
function checkoutSponsoredEditorial(){
  // Separate information space; never affects sorting, quote totals or checkout.
  // Server-side rollout is locked OFF until delivery integrity is established.
  const slot=globalThis.liveRuntime?.sponsoredSlot;
  if(!slot||slot.label!=='Patrocinado'||slot.nonBillable!==true||
     !slot.title||!slot.description||!slot.advertiser)return '';
  return '<aside class="card checkout-sponsored-editorial" aria-label="Publicidade patrocinada" '+
    'style="margin:14px 0;padding:16px;border:1px solid var(--border,#d0d6dd)">'+
    '<span class="section-kicker">PATROCINADO</span>'+
    '<p class="tiny muted">Publicidade identificada • não altera as ofertas apresentadas abaixo</p>'+
    '<h3>'+esc(slot.title)+'</h3><p>'+esc(slot.description)+'</p>'+
    '<p class="tiny muted">Anunciante: '+esc(slot.advertiser)+' • '+
     esc([slot.city,slot.state].filter(Boolean).join('/'))+
    '</p></aside>';
}
function checkoutOfferDecisionSummary(all){
  if(!Array.isArray(all)||all.length<2)return '';
  const totals=all.map(o=>Number(o?.total));
  const etaLimits=all.map(o=>Number(o?.etaMax??o?.eta));
  const hasTotals=all.every((o,i)=>o?.total!=null&&Number.isFinite(totals[i])&&totals[i]>0);
  const hasEta=all.every((o,i)=>(o?.etaMax??o?.eta)!=null&&Number.isFinite(etaLimits[i])&&etaLimits[i]>0);
  if(!hasTotals&&!hasEta)return '';
  const lowest=hasTotals?Math.min(...totals):null;
  const shortest=hasEta?Math.min(...etaLimits):null;
  return '<aside class="offer-decision-guide" aria-label="Resumo das opções consultadas">'+
    '<span class="offer-decision-guide-title">Escolha pelo que mais importa para você</span>'+
    '<div class="offer-decision-guide-metrics">'+
    (lowest!==null?'<div><small>MENOR TOTAL COM ENTREGA</small><strong>'+BRL.format(lowest)+'</strong></div>':'')+
    (shortest!==null?'<div><small>MENOR PRAZO MÁXIMO PREVISTO</small><strong>Até '+Math.round(shortest)+' min</strong></div>':'')+
    '</div><p>São dados das opções desta consulta, não promessa de economia ou entrega. A revenda precisa aceitar o pedido.</p>'+
    '</aside>';
}
// V1.381 — This is a request, not a confirmed purchase, payment or
// reserved delivery. Kept outside individual offers to avoid repeating noise.
function checkoutRequestExplainer(){
  return '<aside class="checkout-request-explainer" aria-label="O que acontece ao solicitar um pedido">'+
    '<strong>Antes de enviar, veja os próximos passos</strong>'+
    '<ol>'+
      '<li><span aria-hidden="true">1</span><div><b>Você solicita</b><small>Escolhe uma das opções de preço e prazo desta consulta.</small></div></li>'+
      '<li><span aria-hidden="true">2</span><div><b>A revenda responde</b><small>O pedido depende do aceite real para ser confirmado.</small></div></li>'+
      '<li><span aria-hidden="true">3</span><div><b>Você acompanha</b><small>Após o aceite, acompanhe as etapas e pague à revenda conforme a forma escolhida.</small></div></li>'+
    '</ol>'+
    '</aside>';
}
function checkoutOfferComparison(all){
  if(!Array.isArray(all)||!all.length)return '';
  const controls=all.length>1?`<div class="offer-sort" role="group" aria-label="Ordenar ofertas">
    <button type="button" aria-pressed="${checkoutOfferSort==='recommended'}" onclick="setCheckoutOfferSort('recommended')">Sugeridas</button>
    <button type="button" aria-pressed="${checkoutOfferSort==='lowest'}" onclick="setCheckoutOfferSort('lowest')">Menor total</button>
    <button type="button" aria-pressed="${checkoutOfferSort==='soonest'}" onclick="setCheckoutOfferSort('soonest')">Menor prazo</button>
  </div>`:''; 
  return `<section class="checkout-comparison" aria-label="Comparar opções de entrega">
    <div class="comparison-intro">
      <span class="section-kicker">COMPARE COM TRANQUILIDADE</span>
      <h2>${all.length===1?'Sua cotação com benefícios TAMÃO':'Compare '+all.length+' ofertas e seus benefícios'}</h2>
      <p>Confira o total com entrega.</p>
    </div>
    <div class="tamao-home-coupon-rail">
      <span class="tamao-home-coupon-icon" aria-hidden="true">🎟️</span><div><strong>Tem cupom ou cashback TAMÃO?</strong>
      <p>Confira campanhas no Clube. O desconto em dinheiro só aparece na cotação quando for aplicável; cupons não são descontados automaticamente.</p></div>
      <button type="button" onclick="go('club')">Ver benefícios →</button>
    </div>
    ${typeof clubePaidCouponCheckoutPanel==='function'?clubePaidCouponCheckoutPanel():''}
    ${checkoutOfferDecisionSummary(all)}
    ${checkoutRequestExplainer()}
    ${checkoutSponsoredEditorial()}
    ${controls}
    <p class="offer-sort-feedback" id="checkout-sort-feedback" role="status" aria-live="polite"></p>
    <div id="checkout-offer-choices" class="offer-stack">${checkoutOfferCards(all)}</div>
  </section>`;
}
function setCheckoutOfferSort(mode){
  if(!['recommended','lowest','soonest'].includes(mode))return;
  checkoutOfferSort=mode;
  const container=document.getElementById('checkout-offer-choices');
  if(!container)return;
  const current=globalThis.__CHAMA_TEST__===true?offers():globalThis.liveRuntime?.offers||[];
  const eligible=customerEligibleCheckoutOffers(current,{testDemo:globalThis.__CHAMA_TEST__===true});
  container.innerHTML=eligible.length?checkoutOfferCards(eligible):
    '<div class="empty card offer-expired-notice" role="status"><strong>As opções desta consulta expiraram.</strong><p class="muted tiny">Atualize a consulta para receber preços e prazos atuais. Nenhum pedido foi enviado.</p><button type="button" class="primary" onclick="liveRefreshOffers().catch(()=>{})">Atualizar opções →</button></div>';
  const feedback=document.getElementById('checkout-sort-feedback');
  if(feedback)feedback.textContent=eligible.length?
    eligible.length+' '+(eligible.length===1?'opção disponível':'opções disponíveis')+
    ' • '+({recommended:'Ordem sugerida',lowest:'Menor total primeiro',soonest:'Menor prazo máximo primeiro'})[mode]+'.':
    'Nenhuma oferta válida. Atualize as opções.';
  document.querySelectorAll('.offer-sort button').forEach(button=>{
    const requested=button.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
    button.setAttribute('aria-pressed',String(requested===mode));
  });
}
function offerCard(o,facts={}){
  const internalPilot=globalThis.CHAMA_INTERNAL_PILOT===true;
  const roles=Array.isArray(o.roles)?o.roles:[];
  const recommended=roles.includes('Recomendado');
  const available=roles.includes('Disponível agora');
  const featured=recommended||available;
  const rawTotal=Number(o.total);
  const validTotal=o.total!=null&&Number.isFinite(rawTotal)&&rawTotal>0;
  const gross=validTotal?rawTotal:0;
  const bonusVerified=o.welcomeBenefitEligible===true&&o.welcomeDiscountCents===100
    &&globalThis.liveRequested?.();
  const bonusSelected=bonusVerified&&state.checkout.useWelcomeBonus===true;
  const rawNormalCents=o.live
    ?(Number.isSafeInteger(o.normalCashbackAvailableCents)?o.normalCashbackAvailableCents:0)
    :Math.round(Math.max(0,Number(state.user?.cashback||0))*100);
  const balance=Math.max(0,rawNormalCents)/100;
  const potentialBenefit=validTotal&&balance>0
    ?roundMoney(Math.min(balance,gross)):0;
  const couponVoucher=validTotal&&typeof clubePaidCouponVoucherForQuote==='function'
    ?clubePaidCouponVoucherForQuote(Math.round(gross*100)):null;
  const couponBenefit=couponVoucher?roundMoney(couponVoucher.faceCents/100):0;
  const estimatedBenefits=roundMoney(Math.max(potentialBenefit+couponBenefit,bonusVerified?1:0));
  const discount=bonusSelected?1:(state.checkout.useCashback===true
    ?roundMoney(potentialBenefit+couponBenefit):0);
  const payable=roundMoney(Math.max(0,gross-discount));
  const cashbackPreview=roundMoney(Math.max(0,gross-estimatedBenefits));
  const totalCents=validTotal?Math.round(gross*100):null;
  const fee=Number(o.deliveryFee);
  const hasBreakdown=validTotal&&o.deliveryFee!=null&&Number.isFinite(fee)&&fee>=0&&fee<=gross;
  const safeId=String(o.id||'');
  const allowedId=/^[A-Za-z0-9-]{1,70}$/.test(safeId);
  // A disabled HTML button can still execute injected markup when parsed.
  // Never place a malformed quote identifier in any HTML attribute.
  const rawEtaStart=Number(o.eta);
  const rawEtaEnd=Number(o.etaMax??o.eta);
  const validEta=o.eta!=null&&Number.isFinite(rawEtaStart)&&rawEtaStart>=0
    &&Number.isFinite(rawEtaEnd)&&rawEtaEnd>=rawEtaStart&&rawEtaEnd>0;
  const etaStart=validEta?Math.round(rawEtaStart):null;
  const etaEnd=validEta?Math.round(rawEtaEnd):null;
  const canRequest=allowedId&&validTotal&&validEta;
  const safeAction=canRequest?`onclick="checkout('${safeId}')"`:'';
  const validPrice=validTotal&&facts.uniquePrice!=null&&facts.uniquePrice===totalCents;
  const validTime=validEta&&facts.uniqueTime!=null&&facts.uniqueTime===Number(o.etaMax??o.eta);
  const labels=roles.join(' • ');
  const distanceChip=o.distance!=null&&Number.isFinite(Number(o.distance))&&Number(o.distance)>=0
    ?`<span class="meta-chip">${Number(o.distance).toFixed(1)} km</span>`:'';
  const proof=[];
  if(Number.isSafeInteger(Number(o.completedOrders))&&Number(o.completedOrders)>0)proof.push(`<span class="meta-chip">✓ ${Number(o.completedOrders)} entregas concluídas em 90 dias</span>`);
  if(o.completionRate!=null&&Number.isFinite(Number(o.completionRate))&&Number(o.completionRate)>=0&&Number(o.completionRate)<=1)proof.push(`<span class="meta-chip">${Math.round(Number(o.completionRate)*100)}% concluídos após aceite</span>`);
  if(o.onTimeRate!=null&&Number.isFinite(Number(o.onTimeRate))&&Number(o.onTimeRate)>=0&&Number(o.onTimeRate)<=1)proof.push(`<span class="meta-chip">${Math.round(Number(o.onTimeRate)*100)}% no prazo</span>`);
  if(o.avgAcceptSeconds!=null&&Number.isFinite(Number(o.avgAcceptSeconds))&&Number(o.avgAcceptSeconds)>=0){
    const secs=Math.max(0,Math.round(Number(o.avgAcceptSeconds)));
    proof.push(`<span class="meta-chip">Aceite médio: ${secs<120?secs+' s':Math.round(secs/60)+' min'}</span>`);
  }
  if(Number.isSafeInteger(Number(o.feedbackCount))&&Number(o.feedbackCount)>=3&&o.positiveFeedbackRate!=null&&Number.isFinite(Number(o.positiveFeedbackRate))&&Number(o.positiveFeedbackRate)>=0&&Number(o.positiveFeedbackRate)<=1)proof.push(`<span class="meta-chip">${Math.round(Number(o.positiveFeedbackRate)*100)}% avaliações positivas (${Number(o.feedbackCount)})</span>`);
  if(Number.isFinite(Number(o.comparisonSavings))&&Number(o.comparisonSavings)>0)proof.push(`<span class="meta-chip">${BRL.format(o.comparisonSavings)} abaixo da maior oferta desta consulta</span>`);
  const demandLabel={normal:'Operação normal',elevated:'Demanda moderada',high:'Demanda alta'}[o.demandLevel];
  if(demandLabel)proof.push(`<span class="meta-chip">${esc(demandLabel)}</span>`);
  const payment=esc(paymentLabel(state.checkout.paymentMethod));
  const trustScore=Number(o.trust);
  const hasTrust=o.trust!=null&&Number.isFinite(trustScore)&&trustScore>=0&&trustScore<=100;
  const breakdown=hasBreakdown?`<div class="offer-breakdown">
    <span>Produtos <strong>${BRL.format(roundMoney(gross-fee))}</strong></span>
    <span>Entrega <strong>${fee===0?'Incluída sem custo adicional':BRL.format(fee)}</strong></span>
  </div>`:`<p class="offer-total-note">${validTotal?'Valor total da cesta com a entrega incluída.':'Preço e entrega precisam de nova consulta.'}</p>`;
  const comparison=validTotal?`<div class="tamao-home-checkout-compare" aria-label="Comparação de total sem e com benefício TAMÃO">
    <div class="tamao-checkout-total-base"><small>SEM BENEFÍCIO</small>
      <strong>${BRL.format(gross)}</strong><span>Preço com entrega</span></div>
    <div class="tamao-checkout-total-benefit ${estimatedBenefits>0?'has-discount':''}">
      <small>${bonusVerified?'COM BÔNUS OU CASHBACK':couponBenefit>0?'COM CUPOM E CASHBACK':estimatedBenefits>0?'COM CASHBACK TAMÃO':'COM TAMÃO'}</small>
      <strong>${estimatedBenefits>0?BRL.format(cashbackPreview):'Sem desconto aplicado'}</strong>
      <span>${estimatedBenefits>0
       ?'Até '+BRL.format(estimatedBenefits)+' em benefícios estimados'+
        (couponBenefit>0?' • cupom '+BRL.format(couponBenefit):'')+
        (bonusSelected?' • bônus R$ 1 selecionado':state.checkout.useCashback===true?' • cashback selecionado':' • selecione o benefício acima')
       :'Veja cupons e vantagens disponíveis no Clube'}</span>
    </div>
  </div>`:'';
  const cashback=discount>0?`<div class="offer-cashback">
    <span>${bonusSelected?'Presente de boas-vindas (revenda participante)':couponBenefit>0?'Cupom e cashback selecionados (estimativa)':'Cashback selecionado (estimativa)'}</span><strong>− ${BRL.format(discount)}</strong>
    <small>Total estimado a pagar diretamente à revenda: ${BRL.format(payable)}. A disponibilidade será reconfirmada ao enviar.</small>
  </div>`:'';
  return `<article class="offer offer-comparison-card ${featured?'selected':''}">
    ${available?'<div class="best-badge">OPÇÃO DISPONÍVEL AGORA</div>':recommended?'<div class="best-badge">MELHOR EQUILÍBRIO</div>':''}
    <div class="offer-label">${esc(labels)}</div>
    ${internalPilot?'<div class="offer-internal-flag">🧪 Simulação operacional • Sem cobrança real</div>':''}
    ${validPrice||validTime?`<div class="offer-distinctions">${validPrice?'<span>Menor total desta consulta</span>':''}${validTime?'<span>Menor prazo máximo previsto</span>':''}</div>`:''}
    <div class="offer-main offer-price-row">
      <div><small class="offer-amount-label">TOTAL COM ENTREGA</small>
        <div class="offer-price">${validTotal?BRL.format(gross):'Total indisponível'}</div>
        <div class="tiny muted">${validTotal?'Valor apresentado antes de eventual cashback':'Esta opção precisa de nova consulta antes de solicitar.'}</div>
      </div>
      <div class="offer-eta"><small>PREVISÃO DE ENTREGA</small><strong>${validEta?etaStart+'–'+etaEnd+' min':'Prazo indisponível'}</strong><small>Após confirmação da revenda</small></div>
    </div>
    ${breakdown}${comparison}${cashback}
    <div class="offer-payment"><span aria-hidden="true">✓</span><span>Você paga diretamente à revenda: <strong>${payment} na entrega</strong></span></div>
    <details class="offer-details"><summary>Por que esta opção apareceu?</summary>
      <div class="offer-meta">${distanceChip}
        ${internalPilot?'<span class="meta-chip">🧪 Simulação operacional</span><span class="meta-chip">Sem validação jurídica nesta tela</span>':'<span class="meta-chip">✓ Revenda apta a atender</span><span class="meta-chip">Revenda cadastrada</span>'}
        ${hasTrust?`<span class="meta-chip">${internalPilot?'Trust simulado':'Confiança'} ${Math.round(trustScore)}/100</span>`:''}${proof.join('')}
      </div>
    </details>
    <div class="offer-assurance">${internalPilot?'🧪 Simulação: nenhuma venda ou cobrança real.':'🔒 A revenda precisa aceitar o pedido. Se uma alternativa aumentar o total, você confirma antes da troca.'}</div>
    <button class="${featured?'primary':'secondary'} full offer-submit" type="button"
      ${safeAction} ${!canRequest||globalThis.liveRuntime?.actionPending?'disabled':''}>
      ${internalPilot?'Simular pedido':'Enviar pedido para confirmação'} <span aria-hidden="true">→</span>
    </button>
    <small class="offer-submit-note">${canRequest?'Esta ação envia uma solicitação. A entrega ainda depende do aceite da revenda.':'Esta opção precisa de preço e prazo válidos. Consulte novamente antes de solicitar.'}</small>
  </article>`;
}

// V1.380 — User-facing address hints use the complete input, never a truncated
// CEP or number, and never imply a valid server-side address or quote.
function customerAddressDraftGuidance(postalCode,addressNumber,{hasItems=false,serviceReady=false}={}){
  const postal=String(postalCode||'');
  const number=String(addressNumber||'');
  if(!postal)return 'Informe o CEP de entrega para começar a consulta.';
  if(!/^[0-9]{8}$/.test(postal))
    return postal.length>8?'O CEP tem números a mais. Use exatamente 8 dígitos.':'Complete o CEP com 8 dígitos.';
  if(!number)return 'CEP preenchido. Informe o número do endereço.';
  if(!/^[0-9]{1,6}[A-Z]?$/.test(number))
    return 'Confira o número: use até 6 algarismos e, se necessário, uma letra.';
  if(!hasItems)return 'CEP e número preenchidos. Escolha um produto para consultar ofertas.';
  if(!serviceReady)return 'CEP e número preenchidos. A consulta depende da conexão com o serviço.';
  return 'CEP e número preenchidos. Consultando as opções para esta cesta…';
}
function customerAddressInlineError(inputId,message){
  const field=document.getElementById(inputId)||document.querySelector('#'+inputId);
  field?.setAttribute?.('aria-invalid','true');
  const hint=document.querySelector('#address-auto-status span:last-child');
  if(hint)hint.textContent=message;
  field?.focus?.();
  toast(message);
  return false;
}

function deliveryAddressDraftChanged(){
  if(globalThis.__CHAMA_TEST__===true)return;
  const postalCode=String(document.querySelector('#postal-code')?.value||'').replace(/\D/g,'');
  const addressNumber=String(document.querySelector('#address-number')?.value||'').trim().toUpperCase().replace(/\s+/g,'');
  if(postalCode===String(state.postalCode||'')&&addressNumber===String(state.addressNumber||''))return;
  // Invalidate old quotes immediately (before the input settles), and don't
  // rebuild the form while the person is typing: that would steal keyboard focus.
  globalThis.liveInvalidateOfferAddressDraft?.();
  state.postalCode=postalCode;
  state.addressNumber=addressNumber;
  state.address='';
  if(globalThis.liveRuntime){
    liveRuntime.offers=[];
    liveRuntime.postalValidated=false;
    liveRuntime.lastCityCheck=null;
    liveRuntime.lastSyncAt=null;
    liveRuntime.error=null;
  }
  save();
  const valid=/^[0-9]{8}$/.test(postalCode)
    &&/^[0-9]{1,6}[A-Z]?$/.test(addressNumber);
  const postalInput=document.querySelector('#postal-code');
  const numberInput=document.querySelector('#address-number');
  const flag=(node,invalid)=>{
    if(invalid)node?.setAttribute?.('aria-invalid','true');
    else node?.removeAttribute?.('aria-invalid');
  };
  flag(postalInput,postalCode.length>0&&!/^[0-9]{8}$/.test(postalCode));
  flag(numberInput,addressNumber.length>0&&!/^[0-9]{1,6}[A-Z]?$/.test(addressNumber));
  const hint=document.querySelector('#address-auto-status span:last-child');
  if(hint)hint.textContent=customerAddressDraftGuidance(postalCode,addressNumber,{
    hasItems:hasCartItems(),serviceReady:globalThis.liveReady?.()===true
  });
  if(valid&&globalThis.liveReady?.()&&hasCartItems()){
    globalThis.liveScheduleOfferRefresh?.(650);
  }
}

async function setAddress(){
  const postalCode=String(document.querySelector('#postal-code')?.value??state.postalCode??'').replace(/\D/g,'');
  if(globalThis.__CHAMA_TEST__===true){
    const value=document.querySelector('#address')?.value.trim()||'';
    if(value.length<5)return toast('Informe um endereço válido');
    state.address=value.slice(0,160);
    state.postalCode=postalCode;
    save();
    render();
    return;
  }

  const addressNumber=String(document.querySelector('#address-number')?.value??state.addressNumber??'').trim().toUpperCase().replace(/\s+/g,'');
  if(!/^[0-9]{8}$/.test(postalCode)){
    return customerAddressInlineError('postal-code','Informe um CEP válido com exatamente 8 dígitos.');
  }
  if(!/^[0-9]{1,6}[A-Z]?$/.test(addressNumber)){
    return customerAddressInlineError('address-number','Confira o número do endereço (até 6 algarismos e uma letra).');
  }

  const changed=state.postalCode!==postalCode||state.addressNumber!==addressNumber;
  state.postalCode=postalCode;
  state.addressNumber=addressNumber;
  if(changed){
    globalThis.liveInvalidateOfferAddressDraft?.();
    state.address='';
    liveRuntime.offers=[];
    liveRuntime.postalValidated=false;
    liveRuntime.lastSyncAt=null;
    liveRuntime.error=null;
  }
  save();

  if(globalThis.liveReady?.()&&hasCartItems()){
    try{
      await liveRefreshOffers({silent:true});
    }catch(error){
      toast(String(error?.message||error));
    }
  }
  render();
  setTimeout(()=>{if(route()==='order')document.querySelector('.offer-stack')?.scrollIntoView({behavior:'smooth'});},100);
}
function formatDeliveryPhone(value){
  const d=String(value||'').replace(/\D/g,'').slice(0,11);
  if(d.length<=2)return d;
  if(d.length<=6)return '('+d.slice(0,2)+') '+d.slice(2);
  if(d.length<=10)return '('+d.slice(0,2)+') '+d.slice(2,6)+'-'+d.slice(6);
  return '('+d.slice(0,2)+') '+d.slice(2,7)+'-'+d.slice(7);
}
// V1.906 — optional delivery notes can be selected without typing.
const CUSTOMER_DELIVERY_NOTE_PRESETS=Object.freeze([
  ['gate','Chamar no portão','Por favor, chame no portão ao chegar.'],
  ['phone','Telefonar ao chegar','Por favor, telefone ao chegar.'],
  ['notice','Avisar antes da chegada','Por favor, avise antes de chegar ao endereço.']
]);
function customerDeliveryNotePresetChanged(choice){
  const editor=document.getElementById('delivery-notes');
  const custom=document.getElementById('delivery-notes-custom');
  if(!editor||!custom)return;
  if(choice==='custom'){custom.open=true;editor.focus?.();return;}
  const selected=CUSTOMER_DELIVERY_NOTE_PRESETS.find(row=>row[0]===choice);
  if(choice!==''&&!selected)return;
  editor.value=selected?selected[2]:'';
  custom.open=false;
  deliveryDetailsChanged();
}
function syncDeliveryDetailsFromUi({requirePhone=false}={}){
  const phoneDigits=String(document.getElementById('delivery-phone')?.value??state.checkout.customerPhoneDigits??'').replace(/\D/g,'');
  const complement=String(document.getElementById('address-complement')?.value??state.checkout.addressComplement??'').trim().replace(/\s+/g,' ').slice(0,120);
  const reference=String(document.getElementById('delivery-reference')?.value??state.checkout.deliveryReference??'').trim().replace(/\s+/g,' ').slice(0,160);
  const notes=String(document.getElementById('delivery-notes')?.value??state.checkout.deliveryNotes??'').trim().replace(/\s+/g,' ').slice(0,240);
  const phoneField=document.getElementById('delivery-phone');
  const phoneHint=document.getElementById('delivery-phone-feedback');
  if(requirePhone&&!/^[0-9]{10,11}$/.test(phoneDigits)){
    phoneField?.setAttribute?.('aria-invalid','true');
    if(phoneHint)phoneHint.textContent='Confira o telefone: informe DDD e 8 ou 9 dígitos, sem números extras.';
    phoneField?.focus?.();
    toast('Informe um telefone válido com DDD para a entrega');
    return false;
  }
  if(/^[0-9]{10,11}$/.test(phoneDigits)){
    phoneField?.removeAttribute?.('aria-invalid');
    if(phoneHint)phoneHint.textContent='Telefone preenchido. Será compartilhado com a revenda após o aceite.';
  }
  state.checkout.customerPhoneDigits=phoneDigits;
  state.checkout.addressComplement=complement;
  state.checkout.deliveryReference=reference;
  state.checkout.deliveryNotes=notes;
  save();
  return true;
}
function deliveryDetailsChanged(){
  syncDeliveryDetailsFromUi();
}

function qty(k,d){
  setCartProduct(k,(state.cart[k]||0)+d);
  if(globalThis.liveRequested?.()){
    liveRuntime.offers=[];
    liveRuntime.deliveryCompatibilityBlocked=false;
  }
  save();
  render();
  globalThis.liveScheduleOfferRefresh?.();
}
function quickProduct(k){state.cart=normalizeCart({});state.checkout.glpContainerMode='exchange';setCartProduct(k,1);go('order')}
function setPaymentMethod(v){
  state.checkout.paymentMethod=['pix','card','cash'].includes(v)?v:'pix';
  if(state.checkout.paymentMethod!=='cash')state.checkout.cashTenderCents=null;
  if(globalThis.liveRequested?.()){
    liveRuntime.offers=[];
    liveRuntime.paymentMethodUnavailable=false;
  }
  save();render();
  if(globalThis.liveReady?.()&&state.address&&hasCartItems()){
    liveRefreshOffers().catch(()=>{});
  }
}
function setCashTender(value){
  const raw=String(value??'').trim();
  if(!raw){state.checkout.cashTenderCents=null;save();render();return}
  const amount=Number(raw.replace(',','.'));
  if(!Number.isFinite(amount)||amount<=0||amount>10000)return toast('Informe um valor válido para o troco');
  state.checkout.cashTenderCents=Math.round(amount*100);
  save();render();
}
function toggleCashback(v){state.checkout.useCashback=Boolean(v);if(v)state.checkout.useWelcomeBonus=false;save();render()}
function toggleWelcomeBonus(v){
  state.checkout.useWelcomeBonus=Boolean(v);
  if(v){state.checkout.useCashback=false;if(typeof clubeClearPaidCheckoutVoucher==='function')clubeClearPaidCheckoutVoucher();}
  save();render();
}

async function checkout(mid){
  if(globalThis.liveRequested?.()&&!syncDeliveryDetailsFromUi({requirePhone:true}))return;
  const selected=(globalThis.liveRuntime?.offers||[]).find(o=>o.id===mid||o.quoteId===mid);
  if(state.checkout.paymentMethod==='cash'&&state.checkout.cashTenderCents&&selected){
    const coupon=typeof clubePaidCouponVoucherForQuote==='function'
      ?clubePaidCouponVoucherForQuote(Math.round(selected.total*100)):null;
    const selectedBonus=globalThis.liveRequested?.()&&state.checkout.useWelcomeBonus===true
      &&selected.welcomeBenefitEligible===true&&selected.welcomeDiscountCents===100;
    const regularBalance=selected.normalCashbackAvailableCents==null?0:
      Number(selected.normalCashbackAvailableCents)/100;
    const discount=selectedBonus?1:state.checkout.useCashback
      ?Math.min(selected.total,Math.max(0,regularBalance)+(coupon?coupon.faceCents/100:0)):0;
    const payableCents=Math.round(Math.max(0,selected.total-discount)*100);
    if(state.checkout.cashTenderCents<payableCents)return toast('O valor para troco precisa cobrir o total do pedido');
  }
  if(globalThis.liveRequested?.()){
    if(!globalThis.liveReady?.())return toast('O serviço de pedidos ainda não está disponível');
    await liveCreateOrder(mid);
    return;
  }
  const result=createOrderForMerchant(mid);
  if(!result.ok){toast(result.error);render();return}
  go('tracking');
  setTimeout(()=>toast('Pedido enviado para confirmação do parceiro'),30);
}
const statusCopy={
  CREATED:['Pedido recebido','Recebemos os dados do pedido.'],
  QUOTE_LOCKED:['Preço protegido','O total deste pedido foi congelado.'],
  OFFERED_TO_MERCHANT:['Aguardando parceiro','O parceiro precisa confirmar que realmente vai atender.'],
  MERCHANT_ACCEPTED:['Parceiro confirmou ✓','O pedido possui compromisso real de atendimento.'],
  PREPARING:['Em preparação','Itens reservados e entrega sendo preparada.'],
  AT_RISK:['Acompanhamento prioritário','O pedido exige atenção antes de avançar.'],
  REASSIGNING:['Procurando outra opção','A revenda anterior não conseguiu continuar. Ainda não há substituição confirmada.'],
  REQUOTE_REQUIRED:['Sua confirmação é necessária','Encontramos outra opção com condição diferente.'],
  OUT_FOR_DELIVERY:['A caminho ✓','O parceiro confirmou efetivamente a saída.'],
  ARRIVING:['Chegando','O entregador está próximo do endereço.'],
  DELIVERED:['Entregue ✓','Recebimento confirmado com prova de entrega.'],
  SETTLED:['Concluído','Pedido e benefícios foram conciliados.'],
  CANCELLED:['Cancelado','O pedido não será entregue.']
};

// V1.164 — only server status advances the visible buyer journey.
function customerOrderGuidance(status){
  const copy={
    CREATED:['Pedido registrado','A solicitação foi registrada; uma revenda ainda precisa aceitar.'],
    QUOTE_LOCKED:['Valor registrado','O preço foi registrado. Isso ainda não confirma a entrega.'],
    OFFERED_TO_MERCHANT:['Aguardando aceite da revenda','A solicitação foi enviada. A entrega só fica combinada após a confirmação da revenda.'],
    MERCHANT_ACCEPTED:['Revenda confirmou o pedido','A revenda aceitou. Preparação e saída ainda precisam ser confirmadas.'],
    PREPARING:['Seu pedido está sendo preparado','A revenda está separando os itens. A saída ainda não foi confirmada.'],
    AT_RISK:['Pedido precisa de atenção','Houve um imprevisto operacional. Confira o estado confirmado antes de tomar uma decisão.'],
    REASSIGNING:['Procurando outra revenda','O pedido está sendo reavaliado. Ainda não existe outra entrega confirmada; um valor maior exige sua aprovação.'],
    REQUOTE_REQUIRED:['Sua aprovação é necessária','Uma alternativa com outras condições está disponível para sua análise. Nada muda sem sua escolha.'],
    OUT_FOR_DELIVERY:['A saída foi confirmada','A revenda informou a saída. Guarde o código até ter o pedido em mãos.'],
    ARRIVING:['O entregador informou que está chegando','Confira os produtos e o valor combinado antes de compartilhar o código.'],
    DELIVERED:['Recebimento registrado','A entrega foi registrada. A conciliação financeira pode estar em processamento.'],
    SETTLED:['Pedido concluído','A entrega e a conciliação foram registradas. Você pode avaliar o atendimento.'],
    CANCELLED:['Pedido encerrado','Esta solicitação foi encerrada e não há entrega em andamento. A situação de eventual pagamento depende da confirmação do provedor.']
  };
  return copy[status]||['Acompanhe seu pedido','Consulte as atualizações confirmadas.'];
}
function customerOrderMilestones(status){
  const steps=['Pedido enviado','Revenda aceitou','Saiu para entrega','Recebimento registrado'];
  const stage={
    CREATED:0,QUOTE_LOCKED:0,OFFERED_TO_MERCHANT:0,
    MERCHANT_ACCEPTED:1,PREPARING:1,AT_RISK:1,
    REASSIGNING:0,REQUOTE_REQUIRED:0,
    OUT_FOR_DELIVERY:2,ARRIVING:2,DELIVERED:3,SETTLED:3
  }[status];
  return {steps,stage:Number.isInteger(stage)?stage:-1};
}
function customerOrderProgress(status){
  const result=customerOrderMilestones(status);
  if(result.stage<0)return '';
  return '<nav class="customer-progress" aria-label="Etapas do pedido"><ol>'+
    result.steps.map((label,i)=>{
      const done=i<result.stage||(i===result.stage&&['DELIVERED','SETTLED'].includes(status));
      const current=i===result.stage&&!done;
      const kind=done?'complete':current?'current':'pending';
      const description=done?'Confirmada':current?'Etapa atual':'Aguardando';
      return '<li class="'+kind+'" '+(current?'aria-current="step"':'')+'>'+
        '<span class="customer-progress-dot" aria-hidden="true">'+(done?'✓':i+1)+'</span>'+
        '<span class="customer-progress-copy"><strong>'+esc(label)+'</strong><small>'+description+'</small></span></li>';
    }).join('')+'</ol></nav>';
}
function customerNextAction(status){
  const next={
    REQUOTE_REQUIRED:'Compare o valor anterior e a nova proposta antes de decidir.',
    AT_RISK:'Confira os eventos e atualize o andamento para saber o que foi confirmado.',
    REASSIGNING:'Atualize o acompanhamento para saber se surgiu uma alternativa. Ainda não há nova revenda confirmada.',
    MERCHANT_ACCEPTED:'A revenda aceitou. Aguarde a confirmação da preparação e da saída.',
    PREPARING:'Os itens estão sendo preparados. A saída ainda precisa ser confirmada.',
    ARRIVING:'Confira os itens e o valor antes de compartilhar o código de recebimento.',
    DELIVERED:'Confira o registro do recebimento. Se houver divergência, registre atendimento.',
    OUT_FOR_DELIVERY:'Aguarde a chegada e não informe o código antecipadamente.',
    OFFERED_TO_MERCHANT:'Aguarde o aceite. Você pode cancelar antes da confirmação.',
    CANCELLED:'Você pode consultar novas ofertas ou registrar um atendimento sobre o pedido encerrado.',
    SETTLED:'Consulte os benefícios e, se desejar, avalie o atendimento.'
  };
  return next[status]||'Atualize o acompanhamento para consultar o último estado confirmado.';
}

// A revised price is a decision, never an automatically paid amount.
function customerRequoteDecision(order,previousTotal,proposedTotal,remainingSeconds,{evidence}={}){
  if(order.status!=='REQUOTE_REQUIRED'||!Number.isFinite(proposedTotal)||proposedTotal<=0)return '';
  const actionId=String(order.orderId||'');
  const expired=remainingSeconds===0;
  const unknown=remainingSeconds==null||!Number.isFinite(remainingSeconds)||remainingSeconds<0;
  const unverified=evidence?.kind!=='recent';
  const validPrevious=previousTotal!=null&&Number.isFinite(previousTotal)&&previousTotal>=0;
  const canDecide=!!actionId&&!expired&&!unknown&&!unverified&&validPrevious
    &&!globalThis.liveRuntime?.actionPending;
  const deadline=expired
    ?'O prazo indicado terminou. Atualize para verificar a condição atual.'
    :unknown
      ?'Não foi possível verificar o prazo da proposta. Atualize antes de decidir.'
      :unverified
        ?'O estado desta proposta ainda não foi confirmado em uma consulta recente. Atualize antes de decidir.'
        :'Prazo indicado: aproximadamente '+remainingSeconds+' segundos restantes.';
  return '<div id="customer-requote-decision" class="notice customer-requote" role="region" aria-label="Nova proposta para aprovação">'+
    '<strong>Outra proposta precisa da sua autorização</strong>'+
    '<div class="customer-requote-prices">'+
      '<span>Valor anterior <strong>'+(validPrevious?BRL.format(previousTotal):'Não confirmado')+'</strong></span>'+
      '<span>Nova proposta <strong>'+BRL.format(proposedTotal)+'</strong></span>'+
    '</div>'+
    '<p class="customer-requote-proof '+(canDecide?'verified':'needs-refresh')+'" role="status">O novo valor não é aceito automaticamente. '+esc(deadline)+'</p>'+
    '<div class="order-actions">'+
      '<button class="primary small" data-order-id="'+esc(actionId)+'" onclick="confirmRequote(this.dataset.orderId)" '+
        (canDecide?'':'disabled')+
        '>Aceitar proposta de '+BRL.format(proposedTotal)+'</button>'+
      '<button class="secondary small" data-order-id="'+esc(actionId)+'" onclick="cancelPending(this.dataset.orderId)" '+
        (globalThis.liveRuntime?.actionPending?'disabled':'')+
        '>Cancelar pedido</button>'+
      '<button class="ghost small" onclick="liveGetOrder().catch(()=>{})">Atualizar proposta</button>'+
    '</div></div>';
}


/* V1.179 — buyer-facing incident notices omit internal merchant diagnostics. */
function customerIncidentStatusView(order){
  const content={
    AT_RISK:{
      heading:'Estamos verificando um imprevisto',
      text:'O pedido precisa de atenção da operação. A entrega ainda não foi concluída. Acompanhe as atualizações confirmadas.',
      action:'Se precisar, você pode registrar um atendimento vinculado ao pedido.'
    },
    REASSIGNING:{
      heading:'Seu pedido está sendo reavaliado',
      text:'A revenda anterior não conseguiu continuar. O sistema está verificando outras possibilidades, mas nenhuma nova entrega está garantida.',
      action:'Seu valor não aumenta automaticamente. Atualize para consultar o resultado ou peça ajuda abaixo.'
    },
    REQUOTE_REQUIRED:{
      heading:'Há uma nova proposta para você avaliar',
      text:'Confira o valor atualizado no quadro de aprovação. A troca de proposta depende da sua autorização.',
      action:'Não é necessário pagar uma diferença sem aprovar primeiro as novas condições.'
    }
  }[String(order?.status||'')];
  if(!content)return '';
  return '<section class="customer-incident-status" aria-label="Atualização importante do pedido">'+
    '<strong>'+esc(content.heading)+'</strong><p>'+esc(content.text)+'</p><p>'+esc(content.action)+'</p>'+
    '<div class="customer-incident-actions">'+
    '<button type="button" class="secondary small" onclick="liveGetOrder().catch(()=>{})" '+
      (globalThis.liveRuntime?.actionPending===true?'disabled':'')+'>Atualizar pedido</button>'+
    '<a class="customer-incident-help" href="#customer-care">Falar sobre este pedido</a>'+
    '</div></section>';
}

/* V1.180 — do not infer a refund, a replacement merchant or a payment capture.
   The public order response is the only source for provider-confirmed payment status. */
/* V1.181 — payment evidence is the last recorded provider attempt, not a bank receipt. */
function customerPaymentEvidenceTime(value){
  if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}T/.test(value))return '';
  const ms=Date.parse(value);
  if(!Number.isFinite(ms)||ms<Date.UTC(2020,0,1)||ms>Date.now()+5*60000)return '';
  return new Date(ms).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function customerPaymentEvidenceDetails(order){
  const payment=order?.onlinePayment&&typeof order.onlinePayment==='object'?order.onlinePayment:{};
  const status=String(payment.status||'');
  if(!['approved','refunded','review_required'].includes(status))return '';
  const provider=payment.provider==='mercadopago'?'Mercado Pago':'Provedor de pagamento';
  const time=customerPaymentEvidenceTime(status==='refunded'?payment.refundedAt
    :status==='approved'?payment.approvedAt:null);
  const rawAmount=payment.amountCents;
  const amount=Number(rawAmount);
  const amountText=rawAmount!==null&&rawAmount!==undefined&&
    Number.isSafeInteger(amount)&&amount>0&&amount<=1000000000
      ?'Valor associado à tentativa: '+BRL.format(amount/100):'';
  const description=status==='refunded'
    ?'Reembolso registrado para esta tentativa'
    :status==='approved'?'Aprovação registrada para esta tentativa'
      :'Transação sinalizada para revisão';
  const entries=[
    provider,
    description,
    time?'Registro de '+(status==='refunded'?'reembolso':'aprovação')+': '+time:'',
    amountText
  ].filter(Boolean);
  return '<div class="customer-payment-evidence"><strong>Informações do registro financeiro</strong>'+
    '<ul>'+entries.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>'+
    '<small>Esses dados refletem o último registro consultado pelo TAMÃO. Não são um comprovante bancário, nem demonstram quando os recursos ficam disponíveis.</small></div>';
}

async function customerRefreshOriginalPayment(orderId){
  const rt=liveRuntime,actor=rt.session?.user?.id,generation=Number(rt.authGeneration||0);
  const current=()=>!!actor&&liveReady()&&rt.session?.user?.id===actor&&
    Number(rt.authGeneration||0)===generation&&rt.orderId===orderId&&rt.order?.orderId===orderId;
  if(!current())return false;
  const previous=rt.originalPaymentRefreshToken;
  if(previous?.actor===actor&&previous?.generation===generation&&previous?.orderId===orderId)return false;
  const token={actor,generation,orderId};
  rt.originalPaymentRefreshToken=token;
  render();
  try{
    const requestedAt=Date.now();
    const order=await liveGetOrder(orderId,{silent:true});
    if(!current()||rt.originalPaymentRefreshToken!==token)return false;
    const checkedAt=Date.parse(String(rt.orderCheckedAt||''));
    if(order?.orderId!==orderId||rt.orderCheckedId!==orderId||!Number.isFinite(checkedAt)||
      checkedAt<requestedAt||checkedAt>Date.now()+2000)throw Error('Consulta sem confirmação recente');
    toast('Registro do pagamento atualizado.');
    return true;
  }catch{
    if(current()&&rt.originalPaymentRefreshToken===token){
      rt.error='Não foi possível conferir o pagamento original agora.';
      toast('Não foi possível atualizar. O último registro permanece visível; não pague novamente.');
    }
    return false;
  }finally{
    if(rt.originalPaymentRefreshToken===token){
      rt.originalPaymentRefreshToken=null;
      if(current())render();
    }
  }
}
function customerInterruptedPaymentView(order){
  const status=String(order?.status||'');
  if(!['REASSIGNING','CANCELLED'].includes(status))return '';
  const cancelled=status==='CANCELLED';
  const onDelivery=order?.paymentTiming==='on_delivery'||(order?.paymentMethod==='cash'&&order?.paymentTiming!=='prepaid');
  const payment=order?.onlinePayment&&typeof order.onlinePayment==='object'?order.onlinePayment:{};
  const verification=String(payment.status||'');
  const fields={
    refunded:{
      label:'Reembolso confirmado pelo provedor',
      detail:'A reversão informada pelo provedor está registrada. Consulte a transação na conta de pagamento da revenda para acompanhar a disponibilização dos recursos.'
    },
    approved:{
      label:'Transação aprovada anteriormente',
      detail:'Existe uma aprovação registrada, mas não há confirmação de reembolso nesta consulta. Confira a transação no provedor e registre um atendimento se precisar.'
    },
    pending:{
      label:'Pagamento original aguardando confirmação',
      detail:'Há uma tentativa registrada, mas a confirmação ainda está pendente. Não pague novamente. Atualize o acompanhamento ou solicite atendimento se já realizou o pagamento.'
    },
    checkout_ready:{
      label:'Pagamento original aguardando confirmação',
      detail:'Há uma cobrança registrada, sem confirmação de pagamento nesta consulta. Não utilize um código antigo nem faça novo pagamento. Atualize o acompanhamento.'
    },
    review_required:{
      label:'Pagamento em revisão',
      detail:'O estado do pagamento ainda depende de verificação. Não considere um reembolso concluído sem confirmação do provedor.'
    }
  };
  const known=Object.prototype.hasOwnProperty.call(fields,verification)?fields[verification]:null;
  let label,detail;
  if(known){
    ({label,detail}=known);
  }else if(onDelivery){
    label='Pagamento previsto na entrega';
    detail='Esta consulta não indica um pagamento antecipado confirmado. Se você já pagou por algum meio, confira o comprovante e solicite atendimento.';
  }else{
    label='Situação do pagamento ainda não confirmada';
    detail='Esta consulta não confirma cobrança nem reembolso. Se você já pagou, confira no provedor e registre um atendimento com os dados do pedido.';
  }
  const reversal=customerPaymentEvidenceTime(order?.financialReversedAt);
  const token=liveRuntime.originalPaymentRefreshToken;
  const checking=token?.orderId===order.orderId&&token?.actor===liveRuntime.session?.user?.id&&
    token?.generation===Number(liveRuntime.authGeneration||0);
  const refresh=onDelivery?'':'<div class="order-actions"><button type="button" class="secondary small" data-order-id="'+
    esc(order.orderId)+'" onclick="customerRefreshOriginalPayment(this.dataset.orderId)"'+
    (checking?' disabled aria-busy="true">Conferindo pagamento…':'>Atualizar pagamento original')+
    '</button><a class="customer-incident-help" href="#customer-care">Preciso de ajuda</a></div>';
  return '<section class="customer-interrupted-payment" aria-label="Situação do pagamento">'+
    '<strong>'+esc(label)+'</strong><p>'+esc(detail)+'</p>'+
    customerPaymentEvidenceDetails(order)+refresh+
    (reversal?'<p class="customer-payment-ledger">Ajuste interno do pedido registrado em '+esc(reversal)+
      '. Isso não confirma reembolso da transação junto ao provedor.</p>':'')+
    '<small>'+(cancelled?'O pedido está encerrado. ':'Uma nova revenda ainda não foi confirmada. ')+
    'O TAMÃO não recebe nem repassa diretamente o valor da venda.</small></section>';
}
function customerClosedOrderChoices(order){
  if(String(order?.status||'')!=='CANCELLED')return '';
  return '<section class="customer-closed-next" aria-label="O que fazer após o encerramento">'+
    '<strong>Precisa fazer outro pedido?</strong>'+
    '<p>'+(order?.couponFundingModel==='partner_funded'
      ?order.partnerCouponReturnDisposition==='reissued'
        ?'Cupom pago devolvido. Não é cashback.'
        :'Cupom pago em análise. Não é cashback.'
      :'Pedido encerrado. Consulte novas ofertas.')+'</p>'+
    '<div class="customer-closed-next-actions">'+
    '<button type="button" class="primary small" onclick="go(\'home\')">Consultar novas ofertas</button>'+
    '<a href="#customer-care" class="customer-incident-help">Preciso de ajuda com este pedido</a>'+
    '</div></section>';
}

function customerSupplierPresentation(order){
  const confirmed=['MERCHANT_ACCEPTED','PREPARING','AT_RISK','OUT_FOR_DELIVERY',
    'ARRIVING','DELIVERED','SETTLED'].includes(String(order?.status||''));
  const supplierName=confirmed?String(order?.supplierName||'').trim():'';
  return {name:supplierName||'Revenda em confirmação',
    detail:supplierName?'Revenda vinculada ao estado atual do pedido'
      :'O nome aparece quando houver uma revenda confirmada'};
}
function customerPublicTimelineEvent(event){
  const code=String(event?.type||'').trim().toLowerCase();
  const labels={
    order_created:'Pedido registrado',quote_locked:'Valor do pedido registrado',
    merchant_offered:'Solicitação enviada à revenda',
    merchant_accepted:'Revenda aceitou o pedido',order_accepted:'Revenda aceitou o pedido',
    preparing:'Pedido em preparação',merchant_dispatched:'Saída para entrega informada',
    out_for_delivery:'Saída para entrega informada',
    arriving:'Chegada informada',order_delivered:'Recebimento registrado',
    delivered:'Recebimento registrado',order_settled:'Pedido concluído',
    settled:'Pedido concluído',order_cancelled:'Pedido encerrado',
    cancelled:'Pedido encerrado',reassigning:'Pedido em reavaliação',
    requote_required:'Nova proposta aguardando sua decisão',
    at_risk:'Pedido precisa de atenção'
  };
  return Object.prototype.hasOwnProperty.call(labels,code)
    ?labels[code]:'Atualização registrada no pedido';
}

// V1.352 — a verified order read is different from a fresh offers/profile sync.
// Freshness never advances a business state or certifies a delivery.
function customerTrackingReadEvidence(order,{checkedAt=null,checkedId=null,now=Date.now(),error=false}={}){
  const orderId=String(order?.orderId||'');
  const checked=Date.parse(String(checkedAt||''));
  if(error)return {kind:'unverified',label:'Não conseguimos confirmar mudanças recentes. Atualize para consultar o estado atual.'};
  if(!orderId||checkedId!==orderId||!Number.isFinite(checked)||checked>now+60000||now-checked<0){
    return {kind:'unknown',label:'Ainda não há horário comprovado de consulta deste pedido nesta sessão. Atualize o acompanhamento.'};
  }
  const minutes=Math.floor((now-checked)/60000);
  if(minutes>=3)return {
    kind:'stale',label:'Última consulta deste pedido há '+minutes+' min. Atualize antes de tomar uma decisão.'
  };
  return {kind:'recent',label:minutes===0
    ?'Pedido consultado agora. O andamento pode mudar depois desta consulta.'
    :'Pedido consultado há '+minutes+' min. Novas etapas dependem da confirmação da revenda.'};
}
// V1.382 — A countdown is displayable only with valid timestamp evidence.
// Unknown deadlines are not equivalent to an expired or active proposal.
function customerTrackingRemainingSeconds(expiresAt,now=Date.now()){
  if(typeof expiresAt!=='string'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/.test(expiresAt))return null;
  const parsed=Date.parse(expiresAt);
  if(!Number.isFinite(parsed)||!Number.isFinite(now)||parsed>now+30*24*60*60*1000)return null;
  return Math.max(0,Math.ceil((parsed-now)/1000));
}
function customerTrackingTotal(order){
  const value=order?.totalCents;
  const cents=Number(value);
  return value!=null&&Number.isSafeInteger(cents)&&cents>=0&&cents<=1000000000
    ?cents/100:null;
}
// V1.383 — This card describes only the latest server-confirmed stage.
function customerDeliveryStagePanel(order,{evidence,pending=false}={}){
  const stages={
    MERCHANT_ACCEPTED:['Revenda aceitou o pedido',
      'O aceite foi registrado. A preparação e a saída ainda dependem de outras confirmações.',
      'Aguarde a confirmação de preparação.'],
    PREPARING:['Pedido em preparação',
      'A revenda informou que está separando os itens. A saída para entrega ainda não foi confirmada.',
      'Aguarde a saída ou confira o histórico do pedido.'],
    OUT_FOR_DELIVERY:['Saída para entrega informada',
      'A revenda registrou a saída. O horário de chegada e o recebimento ainda não foram confirmados.',
      'Confira os itens e o valor antes de compartilhar qualquer código.'],
    ARRIVING:['Chegada informada',
      'A entrega informou que está chegando, mas o recebimento ainda não está confirmado.',
      'Ao receber, confira os itens e o valor antes de compartilhar o código.'],
    DELIVERED:['Recebimento registrado',
      'O recebimento consta como registrado. A conciliação financeira pode ainda estar em processamento.',
      'Se houver divergência, registre atendimento vinculado ao pedido.'],
    SETTLED:['Pedido concluído',
      'O recebimento e a conciliação constam como registrados.',
      'Avalie o atendimento ou peça ajuda, se necessário.']
  };
  const currentStatus=String(order?.status||'');
  const stage=Object.prototype.hasOwnProperty.call(stages,currentStatus)
    ?stages[currentStatus]:null;
  if(!stage)return '';
  const recent=evidence?.kind==='recent';
  const title=recent?stage[0]:'Última etapa registrada: '+stage[0];
  const description=recent?stage[1]:
    'Esta é a última informação disponível nesta sessão. Atualize para verificar mudanças.';
  const href=['DELIVERED','SETTLED'].includes(order.status)?'#customer-care'
    :['OUT_FOR_DELIVERY','ARRIVING'].includes(order.status)&&order.deliveryPin
      ?'#customer-delivery-code':'#customer-history';
  const action=recent
    ?'<a class="secondary small" href="'+href+'">'+
      (href==='#customer-delivery-code'?'Ver orientações de recebimento'
        :href==='#customer-care'?'Avaliar ou pedir ajuda':'Ver histórico confirmado')+'</a>'
    :'<button type="button" class="primary small" onclick="liveGetOrder().catch(()=>{})" '+
      (pending?'disabled':'')+'>Atualizar pedido</button>';
  return '<section class="customer-delivery-guide '+(recent?'recent':'needs-update')+
    '" aria-label="Orientações sobre a entrega">'+
    '<span class="customer-delivery-guide-eyebrow">'+
      (recent?'ÚLTIMA ETAPA CONSULTADA':'ATUALIZAÇÃO NECESSÁRIA')+'</span>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(description)+'</p>'+
    '<div class="customer-delivery-guide-next"><strong>O que observar</strong><span>'+
      esc(recent?stage[2]:'O estado pode ter mudado desde a última consulta.')+'</span></div>'+
    '<div class="customer-delivery-guide-actions">'+action+
      '<a class="customer-delivery-guide-help" href="#customer-care">Preciso de ajuda</a></div>'+
    '</section>';
}
function customerTrackingStatusPresentation(status,evidence){
  if(evidence?.kind==='unverified')return {kind:'risk',label:'VERIFIQUE O STATUS'};
  if(status==='CANCELLED')return {kind:'offline',label:'ENCERRADO'};
  if(status==='SETTLED')return {kind:'online',label:'CONCLUÍDO'};
  if(evidence?.kind!=='recent')return {kind:'risk',label:'ATUALIZE O STATUS'};
  const label={
    CREATED:'PEDIDO REGISTRADO',QUOTE_LOCKED:'VALOR REGISTRADO',
    OFFERED_TO_MERCHANT:'AGUARDANDO ACEITE',MERCHANT_ACCEPTED:'REVENDA ACEITOU',
    PREPARING:'EM PREPARAÇÃO',AT_RISK:'PRECISA DE ATENÇÃO',
    REASSIGNING:'EM REAVALIAÇÃO',REQUOTE_REQUIRED:'SUA DECISÃO',
    OUT_FOR_DELIVERY:'SAÍDA INFORMADA',ARRIVING:'CHEGADA INFORMADA',
    DELIVERED:'ENTREGA REGISTRADA'
  }[status]||'ÚLTIMO ESTADO REGISTRADO';
  return {kind:['MERCHANT_ACCEPTED','PREPARING','OUT_FOR_DELIVERY','ARRIVING',
    'DELIVERED'].includes(status)?'online':'risk',label};
}

function customerTrackingPrimaryAction(order,{evidence,pending=false,remainingSeconds=null}={}){
  const status=String(order?.status||'');
  const mustRefresh=evidence?.kind!=='recent';
  const refresh=label=>'<button type="button" class="primary" onclick="liveGetOrder().catch(()=>{})" '+
    (pending?'disabled':'')+'>'+esc(label)+' →</button>';
  if(mustRefresh)return refresh('Atualizar pedido');
  if(status==='REQUOTE_REQUIRED'){
    const proposal=order?.proposedTotalCents;
    if(proposal!=null&&Number.isSafeInteger(Number(proposal))&&
       Number(proposal)>0&&remainingSeconds!=null&&Number.isFinite(remainingSeconds)&&remainingSeconds>0){
      return '<a class="primary customer-tracking-cta" href="#customer-requote-decision">Conferir nova proposta →</a>';
    }
    return refresh('Atualizar proposta');
  }
  if(['CREATED','QUOTE_LOCKED','OFFERED_TO_MERCHANT','REASSIGNING','DELIVERED'].includes(status)){
    return refresh(status==='OFFERED_TO_MERCHANT'?'Conferir aceite':'Atualizar andamento');
  }
  if(status==='AT_RISK')return '<a class="primary customer-tracking-cta" href="#customer-care">Registrar problema →</a>';
  if(['OUT_FOR_DELIVERY','ARRIVING'].includes(status)&&order?.deliveryPin){
    return '<a class="primary customer-tracking-cta" href="#customer-delivery-code">Ver orientações de recebimento →</a>';
  }
  if(['MERCHANT_ACCEPTED','PREPARING','OUT_FOR_DELIVERY','ARRIVING'].includes(status)){
    return '<a class="primary customer-tracking-cta" href="#customer-history">Ver histórico confirmado →</a>';
  }
  if(['SETTLED','CANCELLED'].includes(status)){
    return '<a class="secondary customer-tracking-cta" href="#customer-care">'+
      (status==='SETTLED'?'Avaliar ou pedir ajuda':'Ajuda sobre este pedido')+' →</a>';
  }
  return refresh('Atualizar acompanhamento');
}

// V1.384 — Only order-scoped support cases returned by get-order are shown.
// Created/resolved timestamps are not a live operator response or promised SLA.
let customerSupportSubmitting=false;
const customerSupportCategories={
  late:'Atraso',wrong_item:'Produto incorreto',
  price_payment:'Preço ou pagamento',no_show:'Entrega não apareceu',
  delivery:'Problema na entrega',other:'Outro problema'
};
function customerSupportCaseDate(raw){
  if(typeof raw!=='string'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw))return '';
  const ms=Date.parse(raw);
  if(!Number.isFinite(ms)||ms<Date.UTC(2020,0,1)||ms>Date.now()+5*60000)return '';
  return new Date(ms).toLocaleString('pt-BR',{
    day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'
  });
}
function customerSupportCases(order){
  return Array.isArray(order?.supportCases)?order.supportCases.slice(0,10):[];
}
function customerSupportCaseAlreadyOpen(order,category){
  return Object.prototype.hasOwnProperty.call(customerSupportCategories,category)
    &&customerSupportCases(order).some(x=>x?.category===category&&
      ['open','in_review'].includes(x?.status));
}
function customerSupportCaseHistory(order,{evidence}={}){
  const cases=customerSupportCases(order);
  if(!cases.length)return '';
  const statuses={
    open:['Aberto','Sua solicitação foi registrada e ainda não consta como em análise.'],
    in_review:['Em análise','A análise foi registrada. Aguarde uma nova atualização confirmada.'],
    resolved:['Resolvido','O atendimento consta como resolvido. Se precisar, informe outro problema.'],
    closed:['Encerrado','O atendimento consta como encerrado.']
  };
  const items=cases.map(item=>{
    const status=Object.prototype.hasOwnProperty.call(statuses,item?.status)
      ?statuses[item.status]:['Status não confirmado','Atualize o pedido para verificar o atendimento.'];
    const category=Object.prototype.hasOwnProperty.call(customerSupportCategories,item?.category)
      ?customerSupportCategories[item.category]:'Assunto registrado';
    const opened=customerSupportCaseDate(item?.createdAt);
    const closed=['resolved','closed'].includes(item?.status)
      ?customerSupportCaseDate(item?.resolvedAt):'';
    return '<li class="customer-care-case">'+
      '<div><strong>'+esc(category)+'</strong><span class="customer-care-case-status">'+
      esc(status[0])+'</span></div>'+
      '<p>'+esc(status[1])+'</p>'+
      (opened?'<small>Registrado em '+esc(opened)+'</small>':'')+
      (closed?'<small>Encerramento registrado em '+esc(closed)+'</small>':'')+
      '</li>';
  }).join('');
  const stale=evidence&&evidence.kind!=='recent';
  return '<section class="customer-care-history" aria-label="Atendimentos deste pedido">'+
    '<h3>Atendimentos deste pedido</h3>'+
    '<p class="customer-care-history-context">'+
      (stale?'Estas são as informações da última consulta disponível. Atualize para ver mudanças.':
        'Situações registradas na última consulta deste pedido.')+'</p>'+
    '<ul>'+items+'</ul>'+
    (stale?'<button type="button" class="secondary small" onclick="liveGetOrder().catch(()=>{})" '+
      (globalThis.liveRuntime?.actionPending?'disabled':'')+'>Atualizar atendimentos</button>':'')+
    '</section>';
}
function customerSupportCategoryChanged(){
  const select=document.querySelector('#support-category');
  const button=document.querySelector('#support-submit');
  const feedback=document.querySelector('#support-inline-feedback');
  if(!select||!button)return;
  const category=String(select.value||'');
  const duplicate=customerSupportCaseAlreadyOpen(globalThis.liveRuntime?.order,category);
  button.disabled=duplicate||customerSupportSubmitting||globalThis.liveRuntime?.actionPending===true;
  if(feedback)feedback.textContent=duplicate
    ?'Já existe um atendimento deste tipo em acompanhamento. Escolha outro motivo ou atualize o pedido.'
    :'Descreva o que aconteceu. O registro ficará vinculado a este pedido.';
}
function liveCustomerCareBlock(o){
  const feedbackToken=globalThis.liveRuntime?.customerFeedbackToken;
  const feedbackPending=feedbackToken?.actor===globalThis.liveRuntime?.session?.user?.id&&
    feedbackToken?.orderId===o.orderId;
  const evidence=customerTrackingReadEvidence(o,{
    checkedAt:globalThis.liveRuntime?.orderCheckedAt,
    checkedId:globalThis.liveRuntime?.orderCheckedId,
    error:Boolean(globalThis.liveRuntime?.error)
  });
  const openLate=customerSupportCaseAlreadyOpen(o,'late');
  const existing=customerSupportCaseHistory(o,{evidence});
  const feedback=o.status==='SETTLED'
    ?o.feedback
      ?'<div class="notice success" style="margin-top:14px"><strong>Avaliação registrada '+
        (Number(o.feedback.rating)===5?'👍':'👎')+
        '</strong><br>Ela entra nos indicadores de qualidade do parceiro sem expor seus dados.</div>'
      :'<div class="card flat" style="margin-top:14px"><strong>Tudo certo com a entrega?</strong>'+
        '<p class="muted tiny">Uma resposta curta ajuda a melhorar a seleção de parceiros.</p>'+
        '<div class="order-actions">'+
        '<button class="secondary small" onclick="submitDeliveryFeedbackFromUi(5)" '+
          (feedbackPending?'disabled':'')+'>👍 Tudo certo</button>'+
        '<button class="ghost small" onclick="submitDeliveryFeedbackFromUi(1)" '+
          (feedbackPending?'disabled':'')+'>👎 Tive problema</button>'+
        '</div></div>'
    :'';
  return feedback+'<div class="card flat support-card customer-care-panel" id="customer-care" style="margin-top:14px">'+
    '<h2>Atendimento do seu pedido</h2>'+
    '<p class="muted tiny">Consulte os registros já existentes. Se precisar relatar outro problema, ele será vinculado a este pedido.</p>'+
    existing+
    '<div class="form-stack customer-care-form" style="margin-top:12px">'+
    '<div class="input-wrap"><label for="support-category">O que aconteceu?</label>'+
    '<select id="support-category" class="input" onchange="customerSupportCategoryChanged()" '+
      'aria-describedby="support-inline-feedback">'+
      '<option value="late">Atraso</option>'+
      '<option value="wrong_item">Produto incorreto</option>'+
      '<option value="price_payment">Preço ou pagamento</option>'+
      '<option value="no_show">Entrega não apareceu</option>'+
      '<option value="delivery">Problema na entrega</option>'+
      '<option value="other">Outro problema</option></select></div>'+
    '<div class="input-wrap"><label for="support-note-choice">Recado pronto (opcional)</label>'+
      '<select id="support-note-choice" class="input" onchange="document.getElementById(\'support-message\').value=this.value">'+
      '<option value="">Sem recado adicional</option>'+
      '<option value="Quero conferir o andamento deste pedido.">Conferir andamento</option>'+
      '<option value="Gostaria de confirmar as opções de solução para este problema.">Consultar soluções</option>'+
      '<option value="Preciso de orientação sobre este atendimento.">Pedir orientação</option></select></div>'+
    '<details><summary>Escrever recado diferente (opcional)</summary>'+
    '<div class="input-wrap"><label for="support-message">Conte em poucas palavras (opcional)</label>'+
      '<textarea id="support-message" class="input" maxlength="1000" rows="3" '+
        'placeholder="Conte somente o que você conhece sobre o ocorrido."></textarea></div></details>'+
    '<p id="support-inline-feedback" class="customer-care-form-feedback" role="status" aria-live="polite">'+
      (openLate?'Já existe um atendimento de atraso em acompanhamento. Escolha outro motivo ou atualize o pedido.':
        'Descreva o que aconteceu. O registro ficará vinculado a este pedido.')+'</p>'+
    '<button id="support-submit" type="button" class="secondary full" onclick="openSupportCaseFromUi()" '+
      (openLate||customerSupportSubmitting||globalThis.liveRuntime?.actionPending?'disabled':'')+
      '>Registrar problema</button>'+
    '</div></div>';
}

async function submitDeliveryFeedbackFromUi(rating){
  try{
    const confirmed=await liveSubmitFeedback(rating);
    if(confirmed===true)
      toast(rating===5?'Obrigado pela avaliação':'Avaliação registrada. Se precisar, abra um atendimento abaixo.');
  }catch(error){toast(String(error?.message||error))}
}
async function openSupportCaseFromUi(){
  if(customerSupportSubmitting||globalThis.liveRuntime?.actionPending)return;
  const category=String(document.querySelector('#support-category')?.value||'');
  const message=String(document.querySelector('#support-message')?.value||'').trim();
  if(!Object.prototype.hasOwnProperty.call(customerSupportCategories,category)){
    toast('Escolha um tipo de problema válido.');return;
  }
  if(customerSupportCaseAlreadyOpen(globalThis.liveRuntime?.order,category)){
    customerSupportCategoryChanged();
    toast('Esse tipo de problema já está em acompanhamento neste pedido.');
    return;
  }
  customerSupportSubmitting=true;
  customerSupportCategoryChanged();
  try{
    const result=await liveOpenSupportCase(category,message);
    // A response discarded after account/order changes is not confirmation.
    if(!result)return;
    toast(result?.alreadyOpen
      ?'Esse tipo de problema já estava em acompanhamento.'
      :result?.refreshPending
        ?'Problema registrado. Atualize o pedido para ver o andamento.'
        :'Problema registrado. Consulte o andamento nesta página.');
  }catch(error){toast(String(error?.message||error))}
  finally{
    customerSupportSubmitting=false;
    customerSupportCategoryChanged();
  }
}

async function customerRefreshOrders(){
  if(liveRuntime.ordersRefreshing)return;
  liveRuntime.ordersRefreshing=true;
  render();
  let userId;
  try{
    if(!liveReady())await backendInit();
    if(!liveReady())return;
    userId=liveRuntime.session?.user?.id;
    await liveSyncFinancialProfile({force:true});
    if(!liveReady()||userId!==liveRuntime.session?.user?.id)return;
    if(liveRuntime.orderId)await liveGetOrder(liveRuntime.orderId,{silent:true});
  }catch(error){
    if(liveReady()&&userId===liveRuntime.session?.user?.id){
      liveRuntime.error=String(error?.message||error);
      toast('Não foi possível atualizar o pedido agora. Tente novamente.');
    }
  }finally{
    liveRuntime.ordersRefreshing=false;
    render();
  }
}
function liveTracking(){
  const retry='<button type="button" class="primary" onclick="customerRefreshOrders()"'+
    (liveRuntime.ordersRefreshing?' disabled aria-busy="true">Consultando…':
      ' >'+(liveRuntime?.orderId?'Atualizar acompanhamento':'Atualizar meus pedidos'))+'</button>';
  if(!globalThis.liveReady?.()){
    const message=liveRuntime?.status==='loading'
      ? 'Preparando a consulta…'
      : liveRuntime?.status==='guest'?'Entre na conta usada na compra para consultar seus pedidos.':'Não foi possível abrir sua sessão de compra agora.';
    return shell(`<section class="page"><h1 class="page-title">Seus pedidos</h1><div class="notice ${liveRuntime?.status==='unavailable'?'danger':''}" role="status">${esc(message)}</div>${['loading','guest'].includes(liveRuntime?.status)?'':retry}</section>`);
  }

  const o=liveRuntime.order;
  if(!o){
    if(liveRuntime.orderId){
      return shell(`<section class="page"><h1 class="page-title">Acompanhar pedido</h1>
        <div class="notice" role="status"><strong>Ainda não conseguimos atualizar os detalhes.</strong>
        <p>Existe uma referência de pedido para consultar, mas o andamento atual não foi confirmado. Confira antes de fazer outra compra para evitar pedidos repetidos.</p>
        ${retry}
        </div></section>`);
    }
    if(liveRuntime.customerSummaryState!=='ready')return shell(`<section class="page tamao-tracking-empty"><span class="eyebrow">ACOMPANHAMENTO</span><h1 class="page-title">Seus pedidos</h1><div class="empty card" role="status"><strong>A consulta dos seus pedidos ainda não foi confirmada.</strong><p>Atualize para conferir se há um pedido em andamento nesta conta antes de fazer outra solicitação.</p>${retry}</div></section>`);
    return shell(`<section class="page tamao-tracking-empty"><span class="eyebrow">ACOMPANHAMENTO</span><h1 class="page-title">Seus pedidos</h1><div class="empty card" role="status"><strong>Nenhum pedido em andamento encontrado nesta consulta.</strong><p>Se você comprou com outra conta, entre pelo mesmo acesso usado no pedido. Para uma nova compra, escolha os produtos e consulte a entrega pelo CEP.</p><div class="order-actions"><button type="button" class="primary" onclick="tamaoOpenAvailability()">Escolher produtos →</button><button type="button" class="secondary" onclick="customerRefreshOrders()"${liveRuntime.ordersRefreshing?' disabled':''}>Atualizar consulta</button></div></div></section>`);
  }

  const copy=statusCopy[o.status]||[o.status,''];
  const guidance=customerOrderGuidance(o.status);
  const readEvidence=customerTrackingReadEvidence(o,{
    checkedAt:liveRuntime.orderCheckedAt,checkedId:liveRuntime.orderCheckedId,
    error:Boolean(liveRuntime.error)
  });
  const supplier=customerSupplierPresentation(o);
  const interrupted=['CANCELLED','REASSIGNING'].includes(o.status);
  const active=!['SETTLED','CANCELLED'].includes(o.status);
  const deadline=['OFFERED_TO_MERCHANT','REQUOTE_REQUIRED'].includes(o.status)
    ?customerTrackingRemainingSeconds(o.offerExpiresAt):null;
  const total=customerTrackingTotal(o);
  const totalLabel=total===null?'Valor ainda não confirmado':BRL.format(total);
  const cashbackReserved=Number(o.cashbackReservedCents||0)/100;
  const couponCents=Number(o.couponAppliedCents);
  const validCoupon=Number.isSafeInteger(couponCents)&&couponCents>0&&
    couponCents<=Number(o.cashbackReservedCents||0);
  const paidCoupon=validCoupon?couponCents/100:0;
  const otherBenefit=Math.max(0,cashbackReserved-paidCoupon);
  const paidCouponNotice=paidCoupon>0
    ?(o.status==='CANCELLED'?'O valor original incluía ':'Inclui ')+
      BRL.format(paidCoupon)+' de cupom do Clube TAMÃO'+
      (otherBenefit>0?' e '+BRL.format(otherBenefit)+' de outros benefícios':'')+'. '
    :'';
  const proposedCents=Number(o.proposedTotalCents);
  const proposed=o.proposedTotalCents!=null&&Number.isSafeInteger(proposedCents)
    &&proposedCents>0&&proposedCents<=1000000000?proposedCents/100:null;
  const trackingBadge=customerTrackingStatusPresentation(o.status,readEvidence);
  const quickAction=customerTrackingPrimaryAction(o,{
    evidence:readEvidence,pending:liveRuntime.actionPending===true,
    remainingSeconds:deadline
  });
  const items=(o.items||[]).map(i=>{
    const raw=i.line_total_cents??i.lineTotalCents;
    const cents=Number(raw);
    const valid=raw!=null&&Number.isSafeInteger(cents)&&cents>=0&&cents<=1000000000;
    const quantity=Number(i.quantity);
    return `<div class="list-row"><span>${Number.isSafeInteger(quantity)&&quantity>0?quantity+'× ':''}${esc(i.product_name||i.productName||i.product_code||'Item')}</span><strong>${valid?BRL.format(cents/100):'Valor não confirmado'}</strong></div>`;
  }).join('');
  const careBlock=liveCustomerCareBlock(o);
  const scheduleNotice=o.deliveryWindowStart
    ? `<div class="notice" style="margin-top:12px"><strong>Janela de entrega solicitada: ${esc(formatDeliveryWindow(o.deliveryWindowStart,o.deliveryWindowEnd))}</strong><br>${['PREPARING','OUT_FOR_DELIVERY','ARRIVING','DELIVERED','SETTLED'].includes(o.status)?'A revenda recebeu a janela. Confira as confirmações de andamento abaixo.':'Essa janela ainda depende da confirmação da revenda.'}</div>`
    : '';
  const comparisonNotice=Number(o.comparisonSavingsCents||0)>0
    ? `<div class="notice" style="margin-top:12px"><strong>Diferença entre ofertas consultadas: ${BRL.format(Number(o.comparisonSavingsCents)/100)}</strong><br>Comparação com a maior proposta daquela consulta, não um desconto garantido.</div>`
    : '';
  const deliveryDetailsNotice=o.deliveryDataRedacted
    ? '<div class="notice" style="margin-top:12px"><strong>Dados operacionais de entrega removidos.</strong><br>O histórico e os valores continuam disponíveis; dados pessoais de entrega foram removidos.</div>'
    : o.customerPhone
      ? `<div class="notice" style="margin-top:12px"><strong>Dados de entrega confirmados.</strong><br>Telefone: ${esc(formatDeliveryPhone(o.customerPhone))}${o.addressComplement?` • Complemento: ${esc(o.addressComplement)}`:''}${o.deliveryReference?`<br>Referência: ${esc(o.deliveryReference)}`:''}${o.deliveryNotes?`<br>Instruções: ${esc(o.deliveryNotes)}`:''}</div>`
      : '';
  const deliveryResponsibilityNotice=o.hasAssignedDelivery&&['PREPARING','AT_RISK'].includes(o.status)
    ? '<div class="notice success" style="margin-top:12px"><strong>Responsável pela entrega definido.</strong><br>A revenda já vinculou um membro da operação a este pedido. Seus dados pessoais não são expostos aqui.</div>'
    : '';
  const trackingSyncNotice=liveRuntime.error
    ? '<div class="notice danger" style="margin-top:12px"><strong>Acompanhamento temporariamente sem conexão.</strong><br>O último estado confirmado continua visível abaixo. Tente atualizar novamente antes de tomar uma decisão baseada no status.</div>'
    : '';
  const onlinePayment=o.onlinePayment||null;
  const directPaymentNotice=onlinePayment?.available===true||onlinePayment?.status==='approved'||onlinePayment?.status==='refunded'||onlinePayment?.status==='review_required'
    ? onlinePayment.status==='approved'
      ? '<div class="notice success" style="margin-top:14px"><strong>Pagamento confirmado pela revenda.</strong><br>O Mercado Pago confirmou a transação diretamente na conta do parceiro. O TAMÃO não recebeu nem repassou o valor desta venda.</div>'
      : onlinePayment.status==='refunded'
        ? '<div class="notice" style="margin-top:14px"><strong>Pagamento reembolsado.</strong><br>O provedor confirmou a reversão na conta da revenda.</div>'
        : onlinePayment.status==='review_required'
          ? '<div class="notice danger" style="margin-top:14px"><strong>Pagamento em revisão.</strong><br>O pedido fica protegido até o TAMÃO confirmar o estado diretamente no provedor.</div>'
          : o.paymentMethod==='pix'&&onlinePayment.pixPayable===true&&
             readEvidence.kind==='recent'&&o.paymentTiming==='prepaid'&&
             ['MERCHANT_ACCEPTED','PREPARING','AT_RISK','OUT_FOR_DELIVERY','ARRIVING'].includes(o.status)&&
             onlinePayment.available===true&&onlinePayment.provider==='mercadopago'&&
             onlinePayment.fundsOwner==='merchant'&&onlinePayment.tamaoReceivesSaleProceeds===false&&
             ['pending','checkout_ready'].includes(onlinePayment.status)&&
             Number(onlinePayment.amountCents)===Number(o.totalCents)&&
             Date.parse(String(onlinePayment.expiresAt||''))>Date.now()+60000&&
             typeof globalThis.tamaoPixCodeValid==='function'&&
             globalThis.tamaoPixCodeValid(onlinePayment.pixCode,Number(o.totalCents))
            ? '<section class="notice" aria-label="Pix do pedido"><h3>Pix para a revenda</h3>'+
              '<p>'+esc(BRL.format(Number(onlinePayment.amountCents)/100))+'</p>'+
              (globalThis.tamaoPixRecipientHtml?.({scope:'merchant',
                merchantName:o.merchantName||o.merchant_name||''})||'')+
              (globalThis.tamaoPixMarkup?.(onlinePayment.pixCode,{amountCents:Number(o.totalCents)})||'')+
              '<label>Pix copia e cola<textarea class="input" readonly rows="3">'+esc(onlinePayment.pixCode)+'</textarea></label>'+
              '<button type="button" class="primary" data-order-id="'+esc(o.orderId)+'" onclick="liveCopyOrderPix(this.dataset.orderId)">Copiar código Pix</button>'+
              '<p role="status">Conferimos o Pix com a revenda, sem gerar outra cobrança. A confirmação aparece aqui.</p></section>'
          : o.paymentMethod==='pix'&&onlinePayment.pixPayable===true
            ? '<div class="notice" role="status" style="margin-top:14px"><strong>Pix aguardando conferência.</strong><br>O código não está disponível para pagamento seguro nesta consulta. Atualize o acompanhamento para recuperar a cobrança original. Não gere outro pagamento.</div>'
          : onlinePayment.checkoutUrl
            ? `<div class="notice" style="margin-top:14px"><strong>Pagamento direto à revenda disponível.</strong><br>O valor vai direto para a conta Mercado Pago do parceiro; o TAMÃO apenas valida a transação.<div class="order-actions"><button class="primary small" data-order-id="${esc(o.orderId)}" onclick="liveStartMerchantPayment(this.dataset.orderId)" ${liveRuntime.actionPending?'disabled':''}>Continuar pagamento</button></div></div>`
            : onlinePayment.canStart===true
              ? `<div class="notice" style="margin-top:14px"><strong>Pague direto à revenda.</strong><br>${o.paymentMethod==='pix'?'O Pix será mostrado aqui no TAMÃO.':'Você será levado ao Mercado Pago da revenda.'} O TAMÃO não recebe nem repassa o valor do pedido.<div class="order-actions"><button class="primary small" data-order-id="${esc(o.orderId)}" onclick="liveStartMerchantPayment(this.dataset.orderId)" ${liveRuntime.actionPending?'disabled':''}>${o.paymentMethod==='pix'?'Gerar Pix do pedido':'Pagar com Mercado Pago'}</button></div></div>`
              : '<div class="notice" style="margin-top:14px"><strong>Aguardando confirmação do pagamento.</strong><br>Estamos acompanhando a cobrança original automaticamente. Você também pode atualizar o pedido para conferir o registro.</div>'
    : '';

  return shell(`<section class="page"><button class="back" onclick="go('home')">← Início</button>
<div class="status-bar"><div><div class="tiny muted">PEDIDO ${esc(o.publicCode||o.orderId)}</div><h1 class="page-title" style="margin-bottom:3px">${esc(copy[0])}</h1></div><span class="status-pill ${esc(trackingBadge.kind)}">${esc(trackingBadge.label)}</span></div>
<div class="customer-tracking-overview" role="status" aria-live="polite"><strong>${esc(guidance[0])}</strong><p>${esc(guidance[1])}</p><div class="customer-next-step"><span aria-hidden="true">→</span><span><strong>O que fazer agora</strong>${esc(customerNextAction(o.status))}</span></div>
  <div class="customer-tracking-actions">${quickAction}<small class="customer-tracking-evidence ${esc(readEvidence.kind)}">${esc(readEvidence.label)}</small></div></div>
${customerOrderProgress(o.status)}
${customerDeliveryStagePanel(o,{evidence:readEvidence,pending:liveRuntime.actionPending===true})}
${customerIncidentStatusView(o)}
${trackingSyncNotice}
${interrupted?customerInterruptedPaymentView(o):directPaymentNotice}

<div class="card flat customer-tracking-order-facts"><div class="price-lock"><span>🔒</span><div><strong>${total===null?'Valor do pedido ainda não confirmado':'Total protegido'}: ${totalLabel}</strong><br>${paidCouponNotice}${o.partnerFundedDiscountCents===100?`Inclui presente de R$ 1,00 oferecido pela revenda, sem cobrança adicional. `:cashbackReserved>0&&!paidCouponNotice?`Inclui ${BRL.format(cashbackReserved)} de benefício usado. `:''}Se for necessária uma opção mais cara, você precisa aprovar antes.</div></div>
<div class="divider"></div>
<div class="list-row"><div><strong>${esc(supplier.name)}</strong><br><small>${esc(supplier.detail)}</small></div><div style="text-align:right"><strong>${totalLabel}</strong><br><small>${o.postalCode?'CEP '+esc(String(o.postalCode).replace(/^(\d{5})(\d{3})$/,'$1-$2'))+' • ':''}${esc(o.address||'')}</small></div></div>
<div class="list-row"><span>Pagamento direto à revenda</span><strong>${esc(paymentLabel(o.paymentMethod))}${o.paymentTiming==="prepaid"?" • online":" • na entrega"}</strong></div>
${scheduleNotice}
${comparisonNotice}
${deliveryDetailsNotice}
${deliveryResponsibilityNotice}
${o.paymentMethod==='cash'&&o.cashTenderCents?`<div class="list-row"><span>Troco para</span><strong>${BRL.format(Number(o.cashTenderCents)/100)}</strong></div>`:''}
${items?'<div class="divider"></div>'+items:''}</div>

${o.status==='OFFERED_TO_MERCHANT'?`<div class="notice" style="margin-top:14px"><strong>Solicitação enviada à revenda.</strong><br>A entrega ainda depende de aceite. ${deadline!=null?`Prazo informado para resposta: aproximadamente ${deadline}s restantes.`:'Atualize para verificar a resposta.'}</div>`:''}
${customerRequoteDecision(o,total,proposed,deadline,{evidence:readEvidence})}
${customerClosedOrderChoices(o)}
${o.financialState==='reversed'?'<div class="notice danger" style="margin-top:14px"><strong>Liquidação financeira revertida.</strong><br>A entrega permanece no histórico, mas cashback, comissão de indicação e recebível da plataforma foram estornados.'+(o.financialReversalReason?' Motivo: '+esc(o.financialReversalReason)+'.':'')+'</div>':''}
${o.status==='AT_RISK'?'<div class="notice" style="margin-top:14px"><strong>Acompanhamento prioritário.</strong><br>Consulte o andamento confirmado e use o atendimento do pedido se precisar de ajuda.</div>':''}

<section class="section" id="customer-history"><div class="section-head"><div><h2>Acompanhe a entrega</h2><p>Cada etapa aparece somente depois da respectiva confirmação.</p></div><button class="ghost small" onclick="liveGetOrder().catch(()=>{})" ${liveRuntime.actionPending?'disabled':''}>Atualizar status</button></div><div class="card flat timeline">${liveEventTimeline(o)}</div></section>
${o.deliveryPin&&['OUT_FOR_DELIVERY','ARRIVING'].includes(o.status)?`<div class="notice success" id="customer-delivery-code"><strong>Código de recebimento: ${esc(o.deliveryPin)}</strong><br>Confira os itens e o valor combinado. Só compartilhe o código após receber e conferir a entrega.</div>`:''}
${active&&['OFFERED_TO_MERCHANT','REQUOTE_REQUIRED'].includes(o.status)?`<button class="ghost full" style="margin-top:10px" data-order-id="${esc(o.orderId)}" onclick="cancelPending(this.dataset.orderId)" ${liveRuntime.actionPending?'disabled':''}>Cancelar antes do aceite</button>`:''}
${active&&['PREPARING','AT_RISK'].includes(o.status)?`<button class="danger-btn full" style="margin-top:10px" data-order-id="${esc(o.orderId)}" onclick="cancelBeforeDispatch(this.dataset.orderId)" ${liveRuntime.actionPending?'disabled':''}>Cancelar antes da saída</button>`:''}
${careBlock}
</section>`);
}

function liveEventTimeline(o){
  const events=Array.isArray(o.events)?o.events:[];
  if(!events.length)return '<div class="muted tiny">Nenhum evento registrado.</div>';
  return events.map((e,i)=>'<div class="event '+(i<events.length-1?'done':'current')+'">'+
    '<div class="event-dot"><span class="dot"></span></div><div><div class="event-title">'+
    esc(customerPublicTimelineEvent(e))+'</div><div class="event-time">'+
    (e.createdAt&&Number.isFinite(Date.parse(String(e.createdAt)))?hhmm(new Date(e.createdAt)):'—')+
    '</div><div class="event-desc">Informação registrada no histórico do pedido.</div></div></div>').join('');
}

function tracking(){
  if(globalThis.liveRequested?.())return liveTracking();
  const o=activeOrder();
  if(!o)return shell(`<section class="page tamao-tracking-empty"><h1 class="page-title">Seus pedidos</h1><div class="empty card" role="status"><strong>Nenhum pedido em andamento.</strong><p>Você pode escolher gás, água ou outros produtos antes de consultar as ofertas.</p><div class="order-actions"><button type="button" class="primary" onclick="tamaoOpenAvailability()">Ver produtos →</button><button type="button" class="secondary" onclick="go('home')">Página inicial</button></div></div></section>`);
  const merchantVisible=Boolean(o.supplierSnapshot)&&['PREPARING','OUT_FOR_DELIVERY','ARRIVING','DELIVERED','SETTLED','AT_RISK'].includes(o.status);
  const copy=statusCopy[o.status]||[o.status,''];
  const live=isLiveOrder(o);
  const deadline=o.status==='OFFERED_TO_MERCHANT'?Math.max(0,Math.ceil((Date.parse(o.offerExpiresAt)-Date.now())/1000)):null;
  return shell(`<section class="page"><button class="back" onclick="go('home')">← Início</button><div class="status-bar"><div><div class="tiny muted">PEDIDO ${esc(o.id)}</div><h1 class="page-title" style="margin-bottom:3px">${esc(copy[0])}</h1></div><span class="status-pill ${['OUT_FOR_DELIVERY','ARRIVING','SETTLED','DELIVERED'].includes(o.status)?'online':o.status==='CANCELLED'?'offline':'risk'}">${['SETTLED','DELIVERED'].includes(o.status)?'CONCLUÍDO':o.status==='CANCELLED'?'ENCERRADO':'AO VIVO'}</span></div>
<div class="card flat"><div class="price-lock"><span>🔒</span><div><strong>Total protegido: ${BRL.format(o.lockedTotal)}</strong><br>${o.cashbackReserved>0?`Inclui ${BRL.format(o.cashbackReserved)} de cashback reservado. `:''}Se for necessária uma opção mais cara, você precisa aprovar antes.</div></div><div class="divider"></div><div class="list-row"><div><strong>${merchantVisible?esc(o.supplierSnapshot.name):'Parceiro em confirmação'}</strong><br><small>${merchantVisible?'Parceiro confirmado':'O nome aparece depois que o pedido for aceito'}</small></div><div style="text-align:right"><strong>${BRL.format(o.total)}</strong><br><small>${esc(o.address)}</small></div></div><div class="list-row"><span>Pagamento</span><strong>${paymentLabel(o.paymentMethod)}</strong></div></div>

${o.status==='OFFERED_TO_MERCHANT'?`<div class="notice" style="margin-top:14px"><strong>Aguardando o parceiro confirmar.</strong><br>Se não houver resposta dentro da janela do pedido, o TAMÃO procura outra opção automaticamente. ${deadline!=null?`Tempo aproximado restante: ${deadline}s.`:''}</div>`:''}
${o.status==='REQUOTE_REQUIRED'?`<div class="notice" style="margin-top:14px"><strong>Encontramos outra opção.</strong><br>Novo total: ${BRL.format(o.proposedTotal)}. Nada muda sem sua autorização.<div class="order-actions"><button class="primary small" onclick="confirmRequote('${o.id}')">Aceitar novo total</button><button class="secondary small" onclick="cancelPending('${o.id}')">Cancelar pedido</button></div></div>`:''}
${o.status==='CANCELLED'?`<div class="notice danger" style="margin-top:14px">Este pedido foi encerrado. Cashback reservado, se houver, foi devolvido.</div>`:''}
${o.riskReason&&o.status!=='CANCELLED'?`<div class="notice danger" style="margin-top:14px"><strong>Estamos acompanhando este pedido.</strong><br>${esc(o.riskReason)}. O status só muda quando houver uma nova confirmação.</div>`:''}

<section class="section"><div class="section-head"><div><h2>Acompanhe a entrega</h2><p>Cada etapa aparece somente depois da respectiva confirmação.</p></div></div><div class="card flat timeline">${eventTimeline(o)}</div></section>
${['OUT_FOR_DELIVERY','ARRIVING'].includes(o.status)?`<div class="notice success"><strong>Código de recebimento: ${esc(o.pin)}</strong><br>Informe este código somente quando o pedido estiver na sua frente.</div>`:''}
${o.status==='SETTLED'&&o.cashbackEarned?`<div class="notice success" style="margin-top:14px"><strong>+${BRL.format(o.cashbackEarned)} de cashback</strong><br>Crédito já disponível para uma próxima compra.</div>`:''}
${live&&['OFFERED_TO_MERCHANT','REQUOTE_REQUIRED'].includes(o.status)?`<button class="ghost full" style="margin-top:10px" onclick="cancelPending('${o.id}')">Cancelar antes do aceite</button>`:''}
${live&&['PREPARING','AT_RISK'].includes(o.status)?`<button class="danger-btn full" style="margin-top:10px" onclick="cancelBeforeDispatch('${o.id}')">Cancelar antes da saída</button>`:''}
<div class="card flat support-card" style="margin-top:14px"><strong>Precisa de ajuda?</strong><p class="muted tiny">Atraso, diferença de preço, problema com o produto ou entrega contestada podem ser tratados a partir deste pedido.</p><button class="secondary full" onclick="toast('Canal de suporte aberto para este pedido')">Pedir ajuda</button></div>
</section>`)
}
function eventTimeline(o){
  const events=(o.events||[]).filter((e,i,arr)=>i===0||e.status!==arr[i-1].status||e.title!==arr[i-1].title);
  return events.map((e,i)=>`<div class="event ${i<events.length-1?'done':'current'}"><div class="event-dot"><span class="dot"></span></div><div><div class="event-title">${esc(e.title||statusCopy[e.status]?.[0]||e.status)}</div><div class="event-time">${hhmm(new Date(e.time))}</div><div class="event-desc">${esc(e.desc||'')}</div></div></div>`).join('');
}
function paymentLabel(v){return v==='card'?'Cartão':v==='cash'?'Dinheiro':'Pix'}
async function confirmRequote(id){
  if(globalThis.liveRequested?.())return liveCustomerAction('accept-requote',id);
  const r=acceptRequote(id);toast(r.ok?'Nova cotação enviada à revenda':r.error);render();
}
async function cancelBeforeDispatch(id){
  if(globalThis.liveRequested?.())return liveCustomerAction('cancel-before-dispatch',id);
  const r=customerCancel(id);
  toast(r.ok?'Pedido cancelado antes da saída':r.error);
  render();
}
async function cancelPending(id){
  if(globalThis.liveRequested?.())return liveCustomerAction('cancel-before-accept',id);
  const r=customerCancel(id);toast(r.ok?'Pedido cancelado':r.error);render();
}
