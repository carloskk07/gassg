// Only an authenticated, fresh server query tied to this exact checkout draft
// may be summarized on the home page. It does not authorize an order.
function homeQuoteVerifiedOffers(){
 const rt=globalThis.liveRuntime;
 if(globalThis.liveReady?.()!==true||!rt||rt.postalValidated!==true||
    rt.commerceLaunchBlocked===true||rt.loadingOffers===true||
    typeof liveOfferRequestFingerprint!=='function')return [];
 const zip=String(state?.postalCode||'').replace(/\D/g,'');
 const number=String(state?.addressNumber||'').trim().toUpperCase();
 if(!/^[0-9]{8}$/.test(zip)||!/^[0-9]{1,6}[A-Za-z]?$/.test(number)||
    !String(state?.address||'').trim()||rt.lastCityCheck?.postalCode!==zip||
    rt.lastCityCheck?.regionAvailable!==true)return [];
 const fingerprint=liveOfferRequestFingerprint();
 if(!fingerprint||rt.lastOfferFingerprint!==fingerprint||
    !Number.isFinite(Number(rt.lastOfferCheckedAt))||
    Date.now()-Number(rt.lastOfferCheckedAt)>60000||
    Date.now()<Number(rt.lastOfferCheckedAt)-1000)return [];
 return (Array.isArray(rt.offers)?rt.offers:[]).filter(offer=>
   offer?.live===true&&
   typeof offer.id==='string'&&/^[A-Za-z0-9-]{1,70}$/.test(offer.id)&&
   offer.total!=null&&Number.isFinite(Number(offer.total))&&
   Number(offer.total)>0&&Number(offer.total)<=1000000&&
   Number.isFinite(Date.parse(String(offer.expiresAt||'')))&&
   Date.parse(String(offer.expiresAt))>Date.now()+1000
 ).slice().sort((a,b)=>Number(a.total)-Number(b.total)).slice(0,3);
}
function homeQuoteVerifiedComparison(){
 const matches=homeQuoteVerifiedOffers();
 if(!matches.length)return '';
 const rows=matches.map((offer,index)=>{
  const total=Number(offer.total),fee=Number(offer.deliveryFee);
  const delivery=offer.deliveryFee!=null&&Number.isFinite(fee)&&fee>=0&&fee<=total
    ?'<span>Entrega: '+BRL.format(fee)+'</span>'
    :'<span>Entrega incluída no total</span>';
  const eta=Number(offer.etaMax??offer.eta);
  const deadline=(offer.etaMax??offer.eta)!=null&&Number.isFinite(eta)&&eta>0&&eta<=1440
    ?'<span>Até '+Math.round(eta)+' min (estimativa)</span>':'';
  return '<div class="city-price-verified-option"><span>'+(index===0?'Menor total consultado':'Outra opção')+'</span>'+
    '<strong>'+BRL.format(total)+'</strong><small>Total com entrega</small>'+
    delivery+deadline+'</div>';
 }).join('');
 return '<section class="city-price-verified-list" aria-label="Comparativo das últimas ofertas confirmadas">'+
  '<strong>Ofertas consultadas para esta cesta e endereço</strong>'+
  '<p>Valores e entrega da última consulta válida. Confira novamente antes de solicitar.</p>'+
  '<div class="city-price-verified-options">'+rows+'</div>'+
  '<p>Cupons e cashback são calculados conforme a elegibilidade no pedido.</p></section>';
}

// A live basket counts quantities, not imaginary savings from reference research.
function homeQuoteBasketMarkup(cart){
 const selected=Object.entries(cart||{}).filter(([code,qty])=>
  /^[A-Z][A-Z0-9_]{1,31}$/.test(code)&&Number.isInteger(Number(qty))&&
  Number(qty)>0&&products[code]&&!products[code].hidden);
 const units=selected.reduce((total,[,qty])=>total+Number(qty),0);
 const items=selected.slice(0,4).map(([code,qty])=>
  '<span class="city-price-basket-chip">'+Number(qty)+'× '+esc(customerProductName(code,products[code]))+'</span>').join('');
 return '<div class="city-price-basket-copy"><span class="city-price-basket-label">SUA CESTA</span>'+
  '<strong>'+(units?units+' '+(units===1?'unidade selecionada':'unidades selecionadas'):'Escolha um produto para começar')+'</strong>'+
  '<span>'+(units?'Consulte o total com entrega e descontos aplicáveis no próximo passo.':'Selecione os itens acima para começar.')+'</span>'+
  (items?'<div class="city-price-basket-items">'+items+'</div>':'')+'</div>'+
  (units?homeQuoteVerifiedComparison():'')+
  '<button type="button" class="primary" onclick="homeQuoteGoToOrder()"'+(units?'':' disabled')+'>Ver cesta e consultar →</button>';
}

function homeCompactProductName(label){
 return label.replace('Botijão de cozinha 13 kg','Gás 13 kg').replace('Carvão — saco ','Carvão ');
}
// Expand a product directly below its price; never use research prices as checkout offers.
function homeQuoteProductPicker(item){
 const code=String(item?.code||'').trim().toUpperCase();
 if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(code))return '';
 const label=String(item?.label||code),price=String(item?.price||'');
 const previousPostal=typeof state==='object'?String(state?.postalCode||''):'';
 const zipId='city-price-postal-'+code,qtyId='city-price-qty-'+code;
 return '<details name="tamao-city-quote" class="city-price-product-pick" data-city-quote-code="'+code+'">'+
  '<summary aria-label="Selecionar '+esc(label)+(item.compact?', '+esc(price)+', '+esc(item.caption)+',':'')+' e consultar pelo CEP">'+
   '<span class="city-price-product-heading"><span class="city-price-product-icon" aria-hidden="true">'+esc(products[code]?.icon||'🛒')+'</span><span class="city-price-caption">'+esc(item.compact?homeCompactProductName(label):label)+'</span></span>'+
   (item.caption?'<small>'+esc(item.caption)+'</small>':'')+
   '<strong class="city-price-amount">'+esc(price)+'</strong>'+
   '<span class="city-price-product-hint">'+(item.compact?'Consultar por CEP':'Selecionar e consultar')+' <span aria-hidden="true">↘</span></span>'+
  '</summary>'+
  '<div class="city-price-product-form">'+
   '<div class="city-price-product-fields">'+
    '<label for="'+zipId+'">CEP de entrega<input id="'+zipId+'" class="city-price-product-postal" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" oninput="homeQuoteSyncPostal(this)" value="'+esc(previousPostal)+'"></label>'+
    '<label for="'+qtyId+'">Quantidade<span class="city-price-product-qty-control"><button type="button" aria-label="Diminuir quantidade de '+esc(label)+'" onclick="homeQuoteAdjustQuantity(\''+code+'\',-1)">−</button><input id="'+qtyId+'" class="city-price-product-qty" type="number" min="1" max="20" step="1" value="1"><button type="button" aria-label="Aumentar quantidade de '+esc(label)+'" onclick="homeQuoteAdjustQuantity(\''+code+'\',1)">+</button></span></label>'+
   '</div>'+
   '<p class="city-price-product-note">'+(item.reference
     ?'Valor de pesquisa, não é oferta. Preço, estoque e entrega só serão confirmados na consulta.'
     :'Preço inicial informativo. Confirme o total com entrega e a disponibilidade no seu CEP.')+'</p>'+
   '<div class="city-price-product-actions">'+
    '<button type="button" class="secondary small" onclick="homeQuoteSelectProduct(\''+code+'\',false)">Adicionar à cesta</button>'+
    '<button type="button" class="primary small" onclick="homeQuoteSelectProduct(\''+code+'\',true)">Consultar e comprar →</button>'+
   '</div>'+
   '<p class="city-price-product-feedback" role="status" aria-live="polite"></p>'+
  '</div></details>'+
 '<button type="button" class="secondary small city-price-quick-add" '+
 'onclick="homeQuoteQuickAdd(\''+code+'\')" '+
 'aria-label="Adicionar uma unidade de '+esc(label)+' à cesta">'+
 (item.compact?'＋ Adicionar':'＋ Adicionar à cesta')+'</button>';
}

// TAMÃO V1.341 — trustworthy city-first pricing presentation.
// Real prices only originate in the read-only, commercially gated city RPC.
function homeRegionalPriceBoard(region){
 const city=String(region?.city||''),uf=String(region?.state||'');
 const snapshot=globalThis.liveRuntime?.cityPriceSnapshot;
 const verified=snapshot?.source==='public_city_price_board_v1_341'&&
  snapshot.city===city&&snapshot.state===uf&&snapshot.real===true&&
  snapshot.notAQuote===true&&Array.isArray(snapshot.products);
 const real=verified?snapshot.products:[];
 const place=city+'/'+uf;
 const checkedAt=verified?Date.parse(String(snapshot.checkedAt||'')):NaN;
 const checkedLabel=Number.isFinite(checkedAt)&&checkedAt<=Date.now()+60000
   ?new Date(checkedAt).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
 // A range across merchants is informational, not a discount or a total
 // basket saving. Display only for independently eligible merchants.
 const spread=real.filter(p=>p.merchantCount>1&&p.toCents>p.fromCents)
   .sort((a,b)=>(b.toCents-b.fromCents)-(a.toCents-a.fromCents))[0]||null;
 const spreadValue=spread?BRL.format((spread.toCents-spread.fromCents)/100):'';
 const spreadName=spread?customerProductName(spread.code,products[spread.code]||{name:spread.code}):'';
 const guided=Boolean(globalThis.document?.getElementById?.('home-finder-template'));
 const liveCards=real.slice(0,6).map(p=>{
  const label=customerProductName(p.code,products[p.code]||{name:p.code});
  const price=BRL.format(p.fromCents/100);
  const origin=Number(p.merchantCount)+(p.merchantCount===1?' revenda elegível':' revendas elegíveis');
  if(guided){
   const range=p.toCents>p.fromCents?price+' a '+BRL.format(p.toCents/100):price;
   return '<article class="city-price-card verified">'+
    homeQuoteProductPicker({code:p.code,label,price:range,caption:origin,compact:true})+'</article>';
  }
  const band=p.toCents>p.fromCents?'até '+BRL.format(p.toCents/100)+' em outras revendas':'preço informado pela revenda';
  return '<article class="city-price-card verified">'+
   '<span class="city-price-kind"><i class="city-price-dot"></i> PREÇO DE REVENDA</span>'+
   homeQuoteProductPicker({code:p.code,label,price,
    caption:p.toCents>p.fromCents?'A partir de':'Preço informado'})+
   '<small>'+esc(band)+'</small><span class="city-price-origin">'+origin+'</span></article>';
 }).join('');
 // No indicative prices without verified supply.
 const message='<strong>Sem ofertas confirmadas em '+esc(place)+'</strong><p>O pedido só avança com uma revenda e um preço confirmados.</p>';
 const cards=real.length?liveCards:
   guided?'<div class="th-coverage" data-coverage="'+(verified?'empty':'pending')+'">'+
    '<div class="th-availability" role="status">'+(verified?message:
     '<strong>Preços da cidade</strong><p>Consulte a disponibilidade de entrega pelo CEP.</p>')+'</div>'+
    '<button type="button" class="th-coverage-action" hidden></button></div>':
   '<div class="city-price-empty" role="status">'+message+'</div>';
 const quickPostal=guided?
   '<form class="th-postal" onsubmit="event.preventDefault();startHomeBrowse()">'+
    '<label for="home-address">CEP de entrega <span>(opcional)</span></label>'+
    '<div><input class="city-price-product-postal" type="text" id="home-address" inputmode="numeric" maxlength="9" placeholder="00000-000" aria-label="CEP de entrega opcional" autocomplete="postal-code" oninput="homeQuoteSyncPostal(this)" pattern="[0-9]{5}-?[0-9]{3}" title="Digite os 8 números do CEP ou deixe em branco.">'+
    '<button type="submit">Montar cesta <span aria-hidden="true">→</span></button></div></form>':'';
 const controls='<div class="city-price-controls">'+
   '<span class="tamao-storefront-location"><small>'+(region?.origin==='showcase'?'CIDADE DE REFERÊNCIA':region?.origin==='chosen'?'CIDADE ESCOLHIDA':'CIDADE DO CEP')+'</small><strong>'+esc(place)+'</strong></span>'+
   '<details class="city-price-chooser"><summary>Alterar cidade</summary>'+
    '<div class="city-price-chooser-fields">'+
     '<label>Cidade<input id="home-city-name" maxlength="80" autocomplete="address-level2" value="'+esc(city)+'"></label>'+
     '<label>UF<input id="home-city-uf" maxlength="2" autocomplete="address-level1" value="'+esc(uf)+'"></label>'+
     '<button type="button" class="secondary" onclick="homeChooseMarketCity()">Atualizar vitrine</button>'+
    '</div></details></div>';
 return '<section class="city-price-board tamao-quote-first'+(real.length?'':' tamao-quote-no-offer')+'" aria-label="Produtos e disponibilidade em '+esc(place)+'">'+
  '<div class="city-price-heading"><div><span class="section-kicker">O ESSENCIAL, PERTO DE VOCÊ</span>'+
   '<h1>Faltou em casa? <span>Tá na mão.</span></h1><p>Escolha os produtos. Confira preço e entrega pelo seu CEP.</p>'+quickPostal+'</div>'+controls+'</div>'+
  (real.length?'<details class="tamao-city-market" open><summary>Preços informados na cidade'+(checkedLabel?' <small>Atualizado '+esc(checkedLabel)+'</small>':'')+'</summary><div class="city-price-grid'+(guided?' th-prices':'')+'">'+cards+'</div>'+
   (globalThis.liveReady?.()===true?'<button type="button" class="secondary small" onclick="homeRefreshQuotePrices()">Atualizar preços informados</button>':'')+
   '<p class="city-price-disclaimer">Preço final, descontos e entrega são confirmados na consulta por CEP.</p></details>':
   '<div class="tamao-storefront-availability">'+cards+'</div>')+
  '<aside id="city-price-basket" class="city-price-basket" aria-label="Cesta de produtos selecionados">'+
   homeQuoteBasketMarkup(typeof state==='object'?state.cart:{})+'</aside>'+

  (spread?'<div class="tamao-quote-spread"><span aria-hidden="true">↔</span><div><strong>Diferença de '+esc(spreadValue)+' entre os valores estimados para '+esc(spreadName)+'</strong>'+
   '<p>Compare as ofertas com entrega para seu endereço.</p></div></div>':'')+
  '</section>';
}

// Count only fresh, user-scoped issued coupons. This is never a basket discount.
function homeQuoteCouponRail(){
 const signedIn=globalThis.liveReady?.()===true&&Boolean(globalThis.liveRuntime?.session?.user?.id);
 const vouchers=signedIn&&typeof clubePaidCouponOptions==='function'?clubePaidCouponOptions():[];
 const count=Array.isArray(vouchers)?vouchers.length:0;
 const title=count?count+' '+(count===1?'cupom emitido na sua conta':'cupons emitidos na sua conta'):
  'Cupons, descontos e Clube';
 const message=count?'Confira as condições. A aplicação é confirmada no pedido.':
  'Consulte cupons e cashback da sua conta. Os valores dependem da compra.';
 return '<div class="tamao-home-coupon-rail" aria-label="Cupons e descontos TAMÃO">'+
  '<span class="tamao-home-coupon-icon" aria-hidden="true">🎟️</span>'+
  '<div><strong>'+title+'</strong><p>'+message+'</p></div>'+
  '<button type="button" onclick="go(\'club\')">Ver cupons e Clube →</button></div>';
}

// TAMAO_GUEST_PRICE_LOADER_START
// Deferred public pricing: no Auth SDK on the first home render.
function loadGuestPriceBoard(){
 if(!globalThis.liveRequested?.()||globalThis.tamaoGuestCityPriceBoard)return;
 const el=document.createElement('script');
 const tag=document.querySelector('script[src*="home-showcase.js"]')?.src||'';
 const v=tag?new URL(tag).searchParams.get('v'):'';
 el.src='./js/guest-price-board.js'+(v?'?v='+encodeURIComponent(v):'');
 el.onerror=()=>{if(!globalThis.liveReady?.())globalThis.tamaoCityLookupFailed?.(homeMarketRegion())};
 el.async=true;document.head.appendChild(el);
}
globalThis.addEventListener?.('load',loadGuestPriceBoard);
// TAMAO_GUEST_PRICE_LOADER_END
