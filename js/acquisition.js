
function rememberedMarketRegion(postal=state.postalCode){
  try{
    const cached=JSON.parse(localStorage.getItem('tamao-market-region-v1')||'null');
    if(cached?.postalCode!==String(postal||'').replace(/\D/g,''))return null;
    if(!/^[A-Z]{2}$/.test(String(cached.state||'')))return null;
    const city=String(cached.city||'').trim().slice(0,120);
    return city.length>=2?{city,state:cached.state}:null;
  }catch{return null}
}
function rememberMarketRegion(region,postalCode){
  const postal=String(postalCode||'').replace(/\D/g,'');
  const city=String(region?.city||'').trim().slice(0,120);
  const state=String(region?.state||'').trim().toUpperCase();
  if(!/^[0-9]{8}$/.test(postal)||city.length<2||!/^[A-Z]{2}$/.test(state))return;
  try{
    localStorage.setItem('tamao-market-region-v1',JSON.stringify({postalCode:postal,city,state}));
    localStorage.removeItem?.(TAMAO_HOME_REGION_KEY);
  }catch{}
}


const TAMAO_HOME_REGION_KEY='tamao-home-region-v1-341';
function homeMarketRegion(){
  try{
    const saved=JSON.parse(localStorage.getItem(TAMAO_HOME_REGION_KEY)||'null');
    if(/^[A-Z]{2}$/.test(String(saved?.state||''))&&
      /^[\p{L}\p{M} .'-]{2,80}$/u.test(String(saved?.city||'')))
      return {city:saved.city,state:saved.state,origin:'chosen'};
  }catch{}
  const confirmed=rememberedMarketRegion();
  if(confirmed)return {...confirmed,origin:'confirmed'};
  // São Gabriel is the launch *showcase*, not a geolocation assertion.
  return {city:'São Gabriel',state:'RS',origin:'showcase'};
}
function homeChooseMarketCity(){
  const name=String(document.getElementById('home-city-name')?.value||'').trim();
  const uf=String(document.getElementById('home-city-uf')?.value||'').trim().toUpperCase();
  if(!/^[\p{L}\p{M} .'-]{2,80}$/u.test(name)||!/^[A-Z]{2}$/.test(uf))
    return toast('Informe o nome da cidade e a sigla do estado.');
  try{localStorage.setItem(TAMAO_HOME_REGION_KEY,JSON.stringify({city:name,state:uf}))}catch{}
  if(globalThis.liveRuntime){
    globalThis.liveRuntime.cityPriceSnapshot=null;
    globalThis.liveRuntime.cityPriceProblem=null;
  }
  render();
  const pending=!globalThis.liveReady?.()&&globalThis.tamaoGuestCityPriceBoard
    ?globalThis.tamaoGuestCityPriceBoard()
    :globalThis.liveRefreshCityPriceBoard?.({force:true});
  pending?.then?.(()=>render()).catch?.(()=>{});
}

let homeQuoteRefreshInFlight=false;
async function homeRefreshQuotePrices(){
  if(homeQuoteRefreshInFlight)return false;
  if(globalThis.liveReady?.()!==true||typeof globalThis.liveRefreshCityPriceBoard!=='function'){
    toast('A consulta de cotações está indisponível agora. Tente novamente.');
    return false;
  }
  const selected=homeMarketRegion();
  homeQuoteRefreshInFlight=true;
  try{
    const latest=await globalThis.liveRefreshCityPriceBoard({force:true});
    const current=homeMarketRegion();
    if(!latest||current.city!==selected.city||current.state!==selected.state||
       latest.city!==selected.city||latest.state!==selected.state)return false;
    render();
    toast(Array.isArray(latest.products)&&latest.products.length
      ?'Preços consultados agora. Confirme valor e entrega para seu CEP.'
      :'Consulta atualizada. Ainda não há preços de revendas elegíveis nesta cidade.');
    return true;
  }catch{
    toast('Não foi possível atualizar os preços agora. Consulte seu CEP para confirmar ofertas.');
    return false;
  }finally{
    homeQuoteRefreshInFlight=false;
  }
}

function prelaunchLeadSent(type){
  try{
    const saved=localStorage.getItem('tamao-prelaunch-'+type+'-sent-v1');
    if(type!=='customer')return saved==='1';
    const postal=leadPostalDigits(state.postalCode||'');
    return postal.length===8&&saved===postal;
  }catch{return false}
}
function markPrelaunchLeadSent(type,submittedPostal){
  try{
    const value=type==='customer'?leadPostalDigits(submittedPostal):'1';
    localStorage.setItem('tamao-prelaunch-'+type+'-sent-v1',value);
  }catch{}
}
function reopenPrelaunchLead(type){
  if(!['customer','merchant'].includes(type))return;
  try{localStorage.removeItem('tamao-prelaunch-'+type+'-sent-v1')}catch{}
  const section=type==='customer'&&globalThis.document?.getElementById('early-access');
  if(section)section.dataset.renew='1';
  render();
  if(type==='merchant'&&typeof openPrelaunchMerchantLead==='function')openPrelaunchMerchantLead();
}
function leadCheckedValues(name){
  return [...document.querySelectorAll('input[name="'+name+'"]:checked')].map(el=>String(el.value||''));
}
function leadPhoneDigits(value){
  return String(value||'').replace(/\D/g,'');
}
function leadPostalDigits(value){
  return String(value||'').replace(/\D/g,'');
}
function openPrelaunchCustomerLead(){
  const postalSource=document.querySelector('#home-address')||document.querySelector('#postal-code');
  const typed=String(postalSource?.value||'').trim();
  const enteredPostal=leadPostalDigits(typed);
  if(typed&&enteredPostal.length!==8){
    postalSource?.focus();
    return toast('Informe um CEP válido com 8 dígitos');
  }
  const reveal=()=>{
    const section=document.getElementById('early-access');
    if(!section)return;
    const wrapper=section.closest?.('.th-notice');
    if(wrapper?.hidden&&document.querySelector('.th-coverage-action[aria-expanded="false"]')){
      document.querySelector('.th-coverage-action').click();
    }else if(wrapper)wrapper.open=true;
    prepareLeadPostal(section,enteredPostal);
    section.scrollIntoView({behavior:'smooth',block:'start'});
    setTimeout(()=>section.querySelector('#prelaunch-phone')?.focus(),250);
  };
  if(document.getElementById('early-access'))return reveal();
  if(route()!=='home')go('home');
  setTimeout(()=>{if(route()==='home')reveal()},120);
}
// Notification preferences must never edit the delivery address or empty a basket.
function prepareLeadPostal(section,enteredPostal){
  if(!section||section.querySelector('#prelaunch-submit:disabled'))return;
  const changed=enteredPostal.length===8&&enteredPostal!==leadPostalDigits(state.postalCode||'');
  if(enteredPostal.length!==8)return;
  const different=section.dataset.noticePostal?enteredPostal!==section.dataset.noticePostal:changed;
  if(different&&section.querySelector('.lead-success-card')){
    delete section.dataset.noticePostal;
    section.innerHTML=customerLeadFields(enteredPostal);
  }
  const field=section.querySelector('#prelaunch-postal');
  if(!field||leadPostalDigits(field.value)===enteredPostal)return;
  field.value=enteredPostal.replace(/^(\d{5})(\d{3})$/,'$1-$2');
  section.querySelector('#prelaunch-consent').checked=false;
}
function prelaunchTransparencyBand(){
  return [
    '<section class="section prelaunch-transparency" aria-label="Atendimento TAMÃO">',
      '<div class="section-head"><div><span class="section-kicker">ATENDIMENTO POR REGIÃO</span><h2>Veja se já há entrega para o seu CEP.</h2><p>Informe seu CEP para conferir se alguma revenda atende o seu endereço.</p></div></div>',
      '<div class="prelaunch-transparency-grid">',
        '<article><span class="prelaunch-step">1</span><div><strong>Atendimento na sua região</strong><p>Você consulta o endereço e vê se há uma revenda disponível para entregar.</p></div></article>',
        '<article><span class="prelaunch-step">2</span><div><strong>Revendas cadastradas</strong><p>Antes de aparecer nas ofertas, a empresa precisa concluir o cadastro e as verificações necessárias.</p></div></article>',
        '<article><span class="prelaunch-step">3</span><div><strong>Ainda não há entrega?</strong><p>Você pode deixar seu WhatsApp para pedir um aviso quando houver atendimento no seu CEP.</p></div></article>',
      '</div>',
    '</section>'
  ].join('');
}

function customerLeadInterestSelection(cart=state.cart){
  const codes=Object.entries(cart||{}).filter(([,qty])=>Number(qty)>0)
    .map(([code])=>String(code||'').trim().toUpperCase())
    .filter(code=>!code.endsWith('_CONTAINER'));
  if(!codes.length)return new Set(['gas']);
  const interests=new Set();
  for(const code of codes){
    const category=String(products[code]?.categoryKey||'').toLowerCase();
    if(/^P[0-9]+$/.test(code)||category==='glp')interests.add('gas');
    else if(/^WATER/.test(code)||category==='water')interests.add('water');
    else if(/^CHARCOAL/.test(code))interests.add('charcoal');
    else if(/^WOOD/.test(code))interests.add('firewood');
    else if(/^ICE/.test(code)||category==='ice')interests.add('ice');
    else interests.add('other');
  }
  return interests;
}
function prelaunchCustomerLeadSection(){
  const verifiedRegion=rememberedMarketRegion();
  const friendlyCity=verifiedRegion?esc(verifiedRegion.city):'sua região';
  const chosen=typeof homeMarketRegion==='function'&&homeMarketRegion().origin==='chosen';
  if(!chosen&&prelaunchLeadSent('customer')){
    return '<section class="section lead-section" id="early-access"><div class="lead-success-card"><span class="lead-success-icon">✓</span><div><span class="section-kicker">AVISO DE DISPONIBILIDADE</span><h2>Seu pedido de aviso para '+friendlyCity+' foi recebido.</h2><p>Seu WhatsApp já está cadastrado para este CEP. Quando houver atendimento, poderemos avisar você por lá.</p></div><button class="secondary" onclick="reopenPrelaunchLead(\'customer\')">Atualizar meus interesses</button></div></section>';
  }
  return '<section class="section lead-section" id="early-access">'+customerLeadFields(chosen?'':state.postalCode)+'</section>';
}
function customerLeadFields(postalCode){
  const selectedInterests=customerLeadInterestSelection();
  const checkedInterest=key=>selectedInterests.has(key)?' checked':'';
  const rawPostal=leadPostalDigits(postalCode||'');
  const postal=rawPostal.length===8?rawPostal.replace(/^(\d{5})(\d{3})$/,'$1-$2'):rawPostal;
  return [
    '<div class="lead-shell">',
      '<div class="lead-copy"><span class="section-kicker">CONSULTAR DISPONIBILIDADE</span><h2>Aviso grátis pelo WhatsApp</h2>',
      '<p>Informe onde deseja receber os produtos. Você pode pedir um aviso quando uma revenda passar a atender esse CEP.</p>',
      '<div class="lead-proof"><span>✓ Sem custo para pedir aviso</span><span>✓ Sem compromisso de compra</span></div></div>',
      '<div class="lead-form card flat customer-lead-form">',
        '<div class="input-wrap"><label for="prelaunch-phone">Seu WhatsApp</label><input id="prelaunch-phone" class="input" maxlength="20" inputmode="tel" autocomplete="tel" placeholder="(55) 99999-9999" required aria-required="true" aria-describedby="customer-phone-hint"><small class="field-hint" id="customer-phone-hint">Usaremos este número para avisar quando houver atendimento no seu CEP.</small></div>',
        '<div class="input-wrap"><label for="prelaunch-name">Seu nome <small>(opcional)</small></label><input id="prelaunch-name" class="input" maxlength="120" autocomplete="name" placeholder="Como podemos chamar você?"></div>',
        '<div class="input-wrap"><label for="prelaunch-postal">CEP para o aviso</label><input id="prelaunch-postal" class="input" maxlength="9" inputmode="numeric" autocomplete="postal-code" value="'+esc(postal)+'" placeholder="97300-000"></div>',
        '<fieldset class="lead-interests"><legend>O que você gostaria de pedir?</legend>',
          '<label><input type="checkbox" name="prelaunch-interest" value="gas"'+checkedInterest('gas')+'><span>Gás</span></label>',
          '<label><input type="checkbox" name="prelaunch-interest" value="water"'+checkedInterest('water')+'><span>Água</span></label>',
          '<label><input type="checkbox" name="prelaunch-interest" value="charcoal"'+checkedInterest('charcoal')+'><span>Carvão</span></label>',
          '<label><input type="checkbox" name="prelaunch-interest" value="firewood"'+checkedInterest('firewood')+'><span>Lenha</span></label>',
          '<label><input type="checkbox" name="prelaunch-interest" value="ice"'+checkedInterest('ice')+'><span>Gelo</span></label>',
          '<label><input type="checkbox" name="prelaunch-interest" value="other"'+checkedInterest('other')+'><span>Outros</span></label>',
        '</fieldset>',
        '<input id="prelaunch-website" class="lead-trap" tabindex="-1" autocomplete="off" aria-hidden="true" aria-label="Não preencher este campo" name="website" value="">',
        '<label class="check-row lead-consent"><input id="prelaunch-consent" type="checkbox"><span><strong>Autorizo o aviso pelo WhatsApp.</strong><small>Usaremos seus dados só para avisar sobre o atendimento no CEP informado. Nenhuma compra é criada por este cadastro.</small></span></label><div class="lead-privacy-note"><button class="text-link" onclick="go(\'privacy\')">Aviso de Privacidade</button></div>',
        '<button id="prelaunch-submit" class="primary full" onclick="submitPrelaunchCustomerLead()">Me avise quando puder pedir →</button>',
        '<div id="prelaunch-result" class="lead-result" role="status" aria-live="polite"></div>',
      '</div></div>',
      '<div class="lead-partner-link"><span>Tem uma revenda ou comércio local?</span><button class="ghost small" onclick="go(\'merchants\')">Quero vender no TAMÃO →</button></div>',
  ].join('');
}
async function submitPrelaunchCustomerLead(){
  const button=document.querySelector('#prelaunch-submit');
  const result=document.querySelector('#prelaunch-result');
  if(button?.disabled)return;
  const phone=leadPhoneDigits(document.querySelector('#prelaunch-phone')?.value);
  const typedPostal=String(document.querySelector('#prelaunch-postal')?.value||'').trim();
  const postalCode=/^\d{5}-?\d{3}$/.test(typedPostal)?leadPostalDigits(typedPostal):'';
  const contactName=String(document.querySelector('#prelaunch-name')?.value||'').trim();
  const interests=leadCheckedValues('prelaunch-interest');
  const consent=document.querySelector('#prelaunch-consent')?.checked===true;
  const website=String(document.querySelector('#prelaunch-website')?.value||'');
  if(phone.length<10||phone.length>13)return toast('Informe um WhatsApp válido com DDD');
  if(postalCode.length!==8)return toast('Informe um CEP válido');
  if(!interests.length)return toast('Marque pelo menos um produto de interesse');
  if(!consent)return toast('Confirme que podemos avisar você pelo WhatsApp');
  if(!globalThis.prelaunchLeadSubmit)return toast('Cadastro temporariamente indisponível');
  const oldText=button?.textContent||'Quero receber aviso de disponibilidade';
  const fields=button?.closest?.('.customer-lead-form')?.querySelectorAll('input')||[];
  for(const field of fields)field.disabled=true;
  if(button){button.disabled=true;button.textContent='Salvando…'}
  if(result){result.textContent='';result.className='lead-result'}
  try{
    const data=await globalThis.prelaunchLeadSubmit({leadType:'customer',contactName,phone,postalCode,interests,consent,website});
    if(button?.isConnected===false)return;
    markPrelaunchLeadSent('customer',postalCode);
    // Only enrich the current delivery CEP, keeping any explicit city selection.
    if(data?.region&&postalCode===leadPostalDigits(state.postalCode)&&homeMarketRegion().origin!=='chosen')
      rememberMarketRegion(data.region,postalCode);
    if(result){result.textContent=String(data?.message||'Cadastro recebido.');result.className='lead-result success'}
    if(button)button.textContent='Cadastro recebido ✓';
    const section=button?.closest?.('#early-access');
    if(section){
      section.dataset.edited='1';
      section.dataset.noticePostal=postalCode;
      const card=document.createElement('div');
      card.className='lead-success-card';
      card.append(result);
      const update=document.createElement('button');
      update.type='button';update.className='secondary full';
      update.textContent='Atualizar meus interesses';
      update.onclick=()=>reopenPrelaunchLead('customer');
      card.append(update);
      section.replaceChildren(card);
      result.tabIndex=-1;
      if(section.classList.contains('th-open'))result.focus({preventScroll:true});
    }
  }catch(error){
    for(const field of fields)field.disabled=false;
    if(result){result.textContent=String(error?.message||'Não foi possível salvar agora.');result.className='lead-result error'}
    if(button){button.disabled=false;button.textContent=oldText}
  }
}
function prelaunchMerchantLeadSection(){
  if(prelaunchLeadSent('merchant'))return merchantAdvertisingReceipt();
  return [
    '<section class="section" id="partner-interest"><div class="partner-lead-shell">',
      '<div class="lead-copy"><span class="section-kicker">CONTATO COMERCIAL</span><h2>Quer anunciar sua empresa?</h2>',
      '<p>Anunciar é diferente de receber pedidos pela plataforma. Para conhecer formatos e preços, <button type="button" class="text-link" onclick="go(\'sponsors\')">acesse a publicidade</button>.</p></div>',
      '<div class="lead-form card flat partner-lead-form">',
        '<div class="merchant-lead-form-head"><strong>Quero conversar sobre parceria publicitária</strong><small>Informe o nome da empresa e o WhatsApp com DDD.</small></div>',
        '<div class="input-wrap"><label for="partner-business">Nome da empresa</label><input id="partner-business" class="input" maxlength="120" autocomplete="organization" placeholder="Nome da revenda ou comércio"></div>',
        '<div class="input-wrap"><label for="partner-phone">WhatsApp</label><input id="partner-phone" class="input" maxlength="20" inputmode="tel" autocomplete="tel" placeholder="(55) 99999-9999"></div>',

        '<details class="merchant-lead-options"><summary>Seu nome e produtos <span>(opcional)</span></summary><div class="merchant-lead-options-fields">',
        '<div class="input-wrap"><label for="partner-name">Seu nome <small>(opcional)</small></label><input id="partner-name" class="input" maxlength="120" autocomplete="name" placeholder="Como prefere ser chamado"></div>',
        '<fieldset id="partner-interest-categories" class="lead-interests" tabindex="-1"><legend>O que sua empresa vende? <small>(opcional)</small></legend>',
          '<label><input type="checkbox" name="partner-interest" value="gas"><span>Gás</span></label>',
          '<label><input type="checkbox" name="partner-interest" value="water"><span>Água</span></label>',
          '<label><input type="checkbox" name="partner-interest" value="charcoal"><span>Carvão</span></label>',
          '<label><input type="checkbox" name="partner-interest" value="firewood"><span>Lenha</span></label>',
          '<label><input type="checkbox" name="partner-interest" value="ice"><span>Gelo</span></label>',
          '<label><input type="checkbox" name="partner-interest" value="other"><span>Outros</span></label>',
        '</fieldset>',
        '</div></details>',
        '<details class="merchant-lead-options"><summary>Adicionar CEP ou detalhes da operação <span>(opcional)</span></summary><div class="merchant-lead-options-fields">',
'<div class="input-wrap"><label for="partner-postal">CEP da empresa <small>(opcional)</small></label><input id="partner-postal" class="input" maxlength="9" inputmode="numeric" autocomplete="postal-code" placeholder="97300-000"></div>',
'<div class="input-wrap"><label for="partner-note">Algo que devemos saber? <small>(opcional)</small></label><textarea id="partner-note" class="input" rows="2" maxlength="500" placeholder="Ex.: atendemos vários bairros da nossa cidade; temos frota própria."></textarea></div>',
        '</div></details>',
        '<input id="partner-website" class="lead-trap" tabindex="-1" autocomplete="off" aria-hidden="true" aria-label="Não preencher este campo" name="website" value="">',
        '<label class="check-row lead-consent"><input id="partner-consent" type="checkbox"><span><strong>Autorizo o TAMÃO a entrar em contato pelo WhatsApp.</strong><small>Usaremos seu WhatsApp para apresentar opções de publicidade. Este contato não cadastra a revenda.</small></span></label><div class="lead-privacy-note">O uso destes dados está explicado no <button class="text-link" onclick="go(\'privacy\')">Aviso de Privacidade</button>.</div>',
        '<button id="partner-submit" class="primary full" onclick="submitPrelaunchMerchantLead()">Solicitar contato →</button>',
        '<div id="partner-result" class="lead-result" role="status" aria-live="polite"></div>',
      '</div>',
    '</div></section>'
  ].join('');
}
function merchantAdvertisingReceipt(){
  return '<section class="section" id="partner-interest" tabindex="-1" role="status"><div class="lead-success-card partner"><span class="lead-success-icon" aria-hidden="true">✓</span><div><span class="section-kicker">PUBLICIDADE LOCAL</span><h2>Recebemos seu pedido de contato.</h2><p>Podemos falar sobre publicidade pelo WhatsApp informado. A solicitação não cria anúncios nem cadastra uma revenda.</p></div><button class="primary" onclick="go(\'sponsors\')">Criar anúncio agora</button><button class="secondary" onclick="reopenPrelaunchLead(\'merchant\')">Outro contato</button></div></section>';
}
function openPrelaunchMerchantLead(){
  const focusMerchantLead=()=>{
    if(route()!=='merchants')return;
    const section=document.getElementById('partner-interest');
    if(!section)return;
    const panel=section.closest?.('details');
    if(panel)panel.open=true;
    const field=document.querySelector('#partner-business')||section;
    section.scrollIntoView({behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'auto':'smooth',block:'start'});
    field.focus({preventScroll:true});
  };
  if(route()!=='merchants'){
    go('merchants');
    setTimeout(focusMerchantLead,160);
    return;
  }
  focusMerchantLead();
}
// V1.379 — Field-local feedback and accessible focus for merchant leads.
function prelaunchMerchantFieldError(fieldId,message){
  clearMerchantLeadErrors();
  const field=document.getElementById(fieldId);
  const details=field?.closest?.('details');
  if(details)details.open=true;
  field?.setAttribute('aria-invalid','true');
  field?.setAttribute('aria-describedby','partner-inline-feedback');
  const parent=field?.closest?.('.input-wrap,.lead-interests,.lead-consent');
  if(parent){
    const inline=document.createElement('small');
    inline.id='partner-inline-feedback';
    inline.className='partner-inline-error';
    inline.setAttribute('role','alert');
    inline.textContent=message;
    parent.insertAdjacentElement('afterend',inline);
  }
  const result=document.querySelector('#partner-result');
  if(result){result.textContent=message;result.className='lead-result error'}
  field?.focus();
  return false;
}
function clearMerchantLeadErrors(){
  for(const node of document.querySelectorAll('.partner-inline-error'))node.remove();
  for(const id of ['partner-business','partner-name','partner-phone','partner-postal',
    'partner-interest-categories','partner-consent']){
    const field=document.getElementById(id);
    field?.removeAttribute('aria-invalid');
    if(field?.getAttribute('aria-describedby')==='partner-inline-feedback')
      field.removeAttribute('aria-describedby');
  }
}
async function submitPrelaunchMerchantLead(){
  const button=document.querySelector('#partner-submit');
  const result=document.querySelector('#partner-result');
  if(button?.disabled)return;
  const businessName=String(document.querySelector('#partner-business')?.value||'').trim();
  const contactName=String(document.querySelector('#partner-name')?.value||'').trim();
  const phone=leadPhoneDigits(document.querySelector('#partner-phone')?.value);
  const postalCode=leadPostalDigits(document.querySelector('#partner-postal')?.value);
  const interests=leadCheckedValues('partner-interest');
  const note=String(document.querySelector('#partner-note')?.value||'').trim();
  const consent=document.querySelector('#partner-consent')?.checked===true;
  const website=String(document.querySelector('#partner-website')?.value||'');
  if(businessName.length<2)return prelaunchMerchantFieldError('partner-business','Informe o nome da empresa.');
  if(phone.length<10||phone.length>13)return prelaunchMerchantFieldError('partner-phone','Informe um WhatsApp válido com DDD.');
  if(postalCode&&postalCode.length!==8)return prelaunchMerchantFieldError('partner-postal','Revise o CEP informado.');
  if(!consent)return prelaunchMerchantFieldError('partner-consent','Confirme que podemos entrar em contato pelo WhatsApp.');
  if(!globalThis.prelaunchLeadSubmit)return toast('Cadastro temporariamente indisponível');
  if(document.querySelector('.partner-inline-error'))clearMerchantLeadErrors();
  const oldText=button?.textContent||'Solicitar contato →';
  if(button){button.disabled=true;button.textContent='Enviando…'}
  if(result){result.textContent='';result.className='lead-result'}
  try{
    const data=await globalThis.prelaunchLeadSubmit({leadType:'merchant',businessName,contactName,phone,postalCode:postalCode||null,interests,note,consent,website});
    markPrelaunchLeadSent('merchant');
    if(result){result.textContent=String(data?.message||'Interesse recebido.');result.className='lead-result success'}
    if(button)button.textContent='Interesse registrado ✓';
    const submitted=button?.closest?.('#partner-interest');
    if(submitted?.isConnected){
      const panel=submitted.parentElement;
      submitted.outerHTML=merchantAdvertisingReceipt();
      panel.querySelector('#partner-interest')?.focus();
    }
  }catch(error){
    if(result){result.textContent=String(error?.message||'Não foi possível enviar agora.');result.className='lead-result error'}
    if(button){button.disabled=false;button.textContent=oldText}
  }
}
