/* TAMÃO Discovery: consulta pública, sem pedidos nem cobranças. */
const discoveryVerticals={
  professionals:['Profissionais','Encontre prestadores de serviços na sua região','🛠️'],
  rides:['Caronas','Pesquise trajetos e vagas de caronas anunciadas','🚙'],
  stays:['Hospedagens','Explore hospedagens publicadas em destinos brasileiros','🏡']
};
// Allowlisted search intents only. No vehicle dispatch, price or availability promise.
const discoveryServiceShortcuts=Object.freeze({
 moto:{title:'Pedir uma moto',occupation:'Mototáxi',
  summary:'Consulte anúncios de mototaxistas e combine o atendimento diretamente.'},
 carro:{title:'Pedir um carro',occupation:'Motorista',
  summary:'Encontre motoristas e táxis anunciados; confirme valores e disponibilidade.'},
 fretes:{title:'Pedir um frete',occupation:'Frete',
  summary:'Consulte fretes, carretos e mudanças e solicite orçamento.'},
 entregas:{title:'Pedir uma entrega',occupation:'Entregador',
  summary:'Consulte entregadores e motoboys anunciados para combinar sua entrega.'}
});
function discoveryServiceFromUrl(){
 if(discoveryKind()!=='professionals'||discoverySharedListingId())return '';
 try{
  const key=new URLSearchParams(String(globalThis.location?.search||'').slice(0,1500)).get('servico')||'';
  return Object.hasOwn(discoveryServiceShortcuts,key)?key:'';
 }catch{return '';}
}
function discoveryTrade(key){
 return globalThis.tamaoLocalTrades?.find(item=>item.key===key);
}
function discoveryTradeForName(value){
 return value?globalThis.tamaoTradeForTerm?.(value):null;
}
function discoveryTradeFromUrl(){
 if(discoveryKind()!=='professionals'||discoverySharedListingId())return;
 try{
  return discoveryTrade(new URLSearchParams(String(globalThis.location?.search||'').slice(0,1500)).get('servico'));
 }catch{return;}
}
function discoveryTransportSuffix(service){
 if(!['moto','carro'].includes(service))return '';
 const s=discoveryState('professionals'),city=String(s.city||'');
 if(!DISCOVERY_UFS.includes(s.state)||!(/^[\p{L}\p{M} .'-]{2,80}$/u).test(city))return '';
 const key=discoveryCityKey(city);
 return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)?'&uf='+s.state+'&municipio='+key+'&cidade='+encodeURIComponent(city):'';
}
function discoveryOwnerSignupLink(service){
 return Object.hasOwn(discoveryServiceShortcuts,service)||discoveryTrade(service)
  ?'/?anunciar='+service+discoveryTransportSuffix(service)+'#advertise':'/#advertise';
}
function discoveryServiceLinks(active){
 return '<nav class="discovery-service-links" aria-label="Moto, carro e entregas">'+
  Object.entries(discoveryServiceShortcuts).map(([key,item])=>
   '<a href="/?servico='+key+discoveryTransportSuffix(key)+'#professionals"'+
   (active===key?' aria-current="page"':'')+'>'+item.title+'</a>').join('')+
  '<a href="/#rides">Encontrar carona</a></nav>';
}
function discoveryForgetServiceUrl(){
 try{
  const url=new URL(globalThis.location?.href||'');
  if(!url.searchParams.has('servico')&&!url.searchParams.has('listing'))return;
  url.searchParams.delete('servico');
  url.searchParams.delete('listing');
  globalThis.history?.replaceState?.(globalThis.history.state,'',url.pathname+url.search+url.hash);
 }catch{/* A blocked history API never blocks the local search reset. */}
}
const discoveryRuntime=Object.create(null);

const discoverySavedMemory=Object.create(null);
const discoveryListingIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function discoverySavedIds(kind){
 if(!Object.hasOwn(discoveryVerticals,kind))return [];
 const key='tamao-discovery-saved-v1-'+kind;
 let raw=discoverySavedMemory[kind]||[];
 try{
  const stored=globalThis.localStorage?.getItem(key);
  if(stored!==null&&stored!==undefined)raw=JSON.parse(stored);
 }catch(_){/* Storage may be disabled; keep a session-only shortlist. */}
 if(!Array.isArray(raw))return [];
 return [...new Set(raw.filter(id=>typeof id==='string'&&discoveryListingIdPattern.test(id))
  .map(id=>id.toLowerCase()))].slice(0,30);
}
function discoverySaveIds(kind,ids){
 const clean=[...new Set(ids.filter(id=>discoveryListingIdPattern.test(id)))].slice(0,30);
 discoverySavedMemory[kind]=clean;
 try{globalThis.localStorage?.setItem('tamao-discovery-saved-v1-'+kind,JSON.stringify(clean))}
 catch(_){/* A private browser can still use its in-session shortlist. */}
}
function discoveryToggleSaved(id){
 const kind=discoveryKind(),s=kind?discoveryState(kind):null;
 const normalized=String(id||'').toLowerCase();
 if(!s||!['ready','loading-more'].includes(s.status)||!discoveryListingIdPattern.test(normalized)||
    !s.items.some(item=>item?.id===normalized&&item.vertical===kind))return false;
 const saved=discoverySavedIds(kind),already=saved.includes(normalized);
 if(!already&&saved.length>=30){s.savedNotice='Limite de 30 anúncios salvos nesta categoria.';render();return false}
 discoverySaveIds(kind,already?saved.filter(value=>value!==normalized):[...saved,normalized]);
 if(already)s.compareIds=(s.compareIds||[]).filter(id=>id!==normalized);
 s.savedNotice=already?'Anúncio retirado dos salvos.':'Anúncio salvo para consultar nesta busca.';
 render();return true;
}
function discoveryToggleSavedFilter(){
 const kind=discoveryKind();
 if(!kind)return false;
 const s=discoveryState(kind);
 s.savedOnly=!s.savedOnly;
 s.savedNotice='';
 render();return true;
}
function discoveryToggleComparison(){
 const kind=discoveryKind();
 if(!kind)return false;
 const s=discoveryState(kind);
 s.compareOpen=!s.compareOpen;
 render();return true;
}
// Manual shortlist comparison never revives announcements absent from public search.
function discoveryPickForComparison(id){
 const kind=discoveryKind();
 if(!kind)return false;
 const s=discoveryState(kind),value=String(id||'').toLowerCase();
 if(!['ready','loading-more'].includes(s.status)||
    !discoveryListingIdPattern.test(value)||
    !discoverySavedIds(kind).includes(value)||
    !s.items.some(item=>item?.id===value&&item.vertical===kind))return false;
 const chosen=Array.isArray(s.compareIds)?s.compareIds:[];
 if(chosen.includes(value)){
  s.compareIds=chosen.filter(id=>id!==value);
  s.savedNotice='Anúncio retirado da comparação.';
 }else{
  if(chosen.length>=3){
   s.savedNotice='É possível comparar até três anúncios.';
   render();return false;
  }
  s.compareIds=[...chosen,value];
  s.savedNotice='Anúncio selecionado para comparar.';
 }
 s.compareOpen=true;
 render();return true;
}
function discoveryClearComparisonSelection(){
 const kind=discoveryKind();
 if(!kind)return false;
 const s=discoveryState(kind);
 s.compareIds=[];s.compareOpen=false;
 s.savedNotice='Seleção de comparação limpa.';
 render();return true;
}
function discoverySavedComparison(kind,items){
 const saved=new Set(discoverySavedIds(kind));
 const chosen=(discoveryState(kind).compareIds||[]).filter(id=>saved.has(id));
 const wanted=chosen.length?new Set(chosen):saved;
 const selected=(Array.isArray(items)?items:[]).filter(item=>
  item?.vertical===kind&&wanted.has(item.id)&&discoveryListingIdPattern.test(item.id)).slice(0,3);
 if(!selected.length)return '';
 const safeAmount=cents=>cents!==null&&cents!==undefined&&String(cents).trim()!==''&&
   Number.isSafeInteger(Number(cents))&&Number(cents)>=0&&
   Number(cents)<=50000000?BRL.format(Number(cents)/100):'';
 const entries=selected.map(item=>{
  const parts=[item.city_name,item.state_code].filter(x=>typeof x==='string'&&x.length<=120).map(esc);
  let fact='';
  if(kind==='professionals')fact=item.occupation?'Profissão: '+esc(String(item.occupation).slice(0,120)):'';
  if(kind==='rides'){
   const seats=Number(item.seats_available);
   const departure=Date.parse(String(item.departure_at||''));
   fact=(Number.isInteger(seats)&&seats>=1&&seats<=8?seats+' vagas anunciadas':'')+
    (Number.isFinite(departure)?' · Saída declarada: '+
      esc(new Date(departure).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})):'');
  }
  if(kind==='stays'){
   const guests=Number(item.guests),price=safeAmount(item.price_from_brl_cents);
   fact=(Number.isInteger(guests)&&guests>0&&guests<=80?'Até '+guests+' hóspedes':'')+
    (price&&['night','stay','week'].includes(item.price_unit)?' · Desde '+esc(price)+
      ' por '+({night:'noite',stay:'estadia',week:'semana'})[item.price_unit]:'');
  }
  if(kind==='professionals'){
   const experience=discoveryExperience(item);
   if(experience)fact+='<br>'+experience;
   if(item.service_area)fact+='<br>Atende: '+esc(String(item.service_area).slice(0,200));
  }
  const share=discoveryShareLink(item,kind);
  return '<article class="discovery-shortlist-card"><strong>'+esc(String(item.title||'').slice(0,120))+'</strong>'+
   '<span>'+parts.join(' / ')+'</span>'+(fact?'<p>'+fact+'</p>':'')+
   (share?kind==='professionals'?discoveryProfessionalLink(item.id,share,'Abrir anúncio'):
     '<a href="'+esc(share)+'">Abrir anúncio ↗</a>':'')+'</article>';
 }).join('');
 return '<section class="discovery-shortlist" aria-label="Comparação de anúncios salvos">'+
  '<h2>Compare os salvos desta busca</h2>'+
  '<p>Dados declarados nos anúncios carregados. Confirme preços, vagas e disponibilidade diretamente com o anunciante.</p>'+
  '<div class="discovery-shortlist-grid">'+entries+'</div></section>';
}

// Local ordering never changes the server query, authority, or publication state.
const discoverySortOptions={
 professionals:[['recent','Mais recentes'],['experience','Mais experiência declarada']],
 rides:[['recent','Mais recentes'],['departure','Próximas saídas'],['seats','Mais vagas anunciadas']],
 stays:[['recent','Mais recentes'],['price','Menor preço anunciado'],['capacity','Maior capacidade declarada']]
};
function discoverySortLoaded(kind,items,mode){
 const rows=Array.isArray(items)?items.slice():[];
 const options=discoverySortOptions[kind]||[];
 if(!options.some(([key])=>key===mode)||mode==='recent')return rows;
 const numeric=(value,max)=>value!==null&&value!==undefined&&
   String(value).trim()!==''&&Number.isSafeInteger(Number(value))&&
   Number(value)>=0&&Number(value)<=max?Number(value):null;
 const stamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&
   Number.isFinite(Date.parse(value))?Date.parse(value):null;
 const value=item=>{
  if(kind==='professionals'&&mode==='experience')return numeric(item?.years_experience,80);
  if(kind==='rides'&&mode==='departure')return stamp(item?.departure_at);
  if(kind==='rides'&&mode==='seats')return numeric(item?.seats_available,8);
  if(kind==='stays'&&mode==='price')return numeric(item?.price_from_brl_cents,50000000);
  if(kind==='stays'&&mode==='capacity')return numeric(item?.guests,80);
  return null;
 };
 const ascending=mode==='price'||mode==='departure';
 return rows.map((item,index)=>({item,index,rank:value(item)}))
  .sort((a,b)=>a.rank===null&&b.rank===null?a.index-b.index:
   a.rank===null?1:b.rank===null?-1:
   a.rank===b.rank?a.index-b.index:
   ascending?a.rank-b.rank:b.rank-a.rank)
  .map(entry=>entry.item);
}
function discoverySetSort(value){
 const kind=discoveryKind();
 if(!kind)return false;
 const mode=String(value||'');
 if(!(discoverySortOptions[kind]||[]).some(([key])=>key===mode))return false;
 const s=discoveryState(kind);
 s.sortMode=mode;
 render();return true;
}
function discoveryKind(){
  const r=route();
  return !globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.()
    &&Object.hasOwn(discoveryVerticals,r)?r:'';
}
function discoveryState(kind){
  return discoveryRuntime[kind]??=( {status:'idle',items:[],service:'',city:'',state:'',origin:'',destination:'',departureAfter:'',guests:'',occupation:'',minSeats:'',propertyType:'',maxPrice:'',sharedId:'',error:'',seq:0,offset:0,hasMore:false,savedOnly:false,compareOpen:false,savedNotice:'',sortMode:'recent',compareIds:[]} );
}
function discoveryCityKey(raw){
  return String(raw||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9 -]/g,'').trim().replace(/\s+/g,'-').slice(0,110);
}
function discoveryExploreCards(){
  return '<section class="section discovery-entrances"><h2>Explore mais no TAMÃO</h2>'+
  '<div class="discovery-entry-grid">'+Object.entries(discoveryVerticals).filter(([key])=>key!=='stays').map(([key,v])=>
    '<button type="button" onclick="go(\''+key+'\')">'+v[2]+' <strong>'+v[0]+'</strong><span>Ver anúncios e oportunidades →</span></button>'
  ).join('')+'</div></section>';
}
// The word "táxi" also appears in "mototáxi": never route a motorbike
// listing to the car-trip flow or prepare a mismatched service inquiry.
function discoveryProfessionalTransportKind(occupation){
 const label=String(occupation||'').normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/moto[\s-]*taxi/.test(label))return 'moto';
 if(/motorista|taxista|(?:^|[^a-z])taxi(?:$|[^a-z])/.test(label))return 'carro';
 return '';
}
function discoveryTodayLocal(){
 const today=new Date();
 return String(today.getFullYear()).padStart(4,'0')+'-'+
  String(today.getMonth()+1).padStart(2,'0')+'-'+
  String(today.getDate()).padStart(2,'0');
}
function discoveryValidCalendarDate(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&
  new Date(value).toISOString().slice(0,10)===value;
}
function discoveryRideAvailable(item){
 const departure=Date.parse(String(item?.departure_at||''));
 const seats=Number(item?.seats_available);
 return Number.isFinite(departure)&&departure>Date.now()&&
  Number.isInteger(seats)&&seats>=1&&seats<=8;
}
function discoveryWhatsApp(item){
  const phone=String(item.whatsapp_e164||'');
  if(!/^\+[1-9][0-9]{7,14}$/.test(phone))return '';
  const title=String(item.title||'').trim().slice(0,80);
  const kind=String(item.vertical||'');
  if(kind==='rides'&&!discoveryRideAvailable(item))return '';
  const opening=kind==='rides'?'Olá! Vi sua carona anunciada no TAMÃO: ':
    kind==='stays'?'Olá! Vi sua hospedagem anunciada no TAMÃO: ':
    'Olá! Vi seu serviço anunciado no TAMÃO: ';
  const question=kind==='rides'?' Há vagas disponíveis? Podemos conversar sobre o trajeto e as condições?':
    kind==='stays'?' Gostaria de consultar datas, preços e condições diretamente com você.':
    ' Gostaria de solicitar um orçamento e confirmar a disponibilidade.';
  return 'https://wa.me/'+phone.slice(1)+'?text='+encodeURIComponent(opening+title+'.'+question);
}
// Verify ride availability and contact again at click time.
function discoveryConfirmRideContact(anchor){
  const id=String(anchor?.dataset?.listingId||'').toLowerCase();
  const state=discoveryState('rides');
  const current=(state.status==='ready'||state.status==='loading-more')&&
    state.items.find(row=>row?.id===id&&row.vertical==='rides');
  if(discoveryKind()==='rides'&&discoveryListingIdPattern.test(id)&&
     current&&discoveryRideAvailable(current)&&
     discoveryWhatsApp(current)===String(anchor?.href||''))return true;
  if(anchor?.removeAttribute)anchor.removeAttribute('href');
  state.savedNotice='Esta carona pode ter saído ou mudado. Atualize a busca para consultar vagas.';
  if(discoveryKind()==='rides')render();
  return false;
}
// Verify direct contacts again at click time; never create a booking.
function discoveryConfirmDirectContact(anchor){
  const kind=discoveryKind(),id=String(anchor?.dataset?.listingId||'').toLowerCase();
  if(kind==='rides')return discoveryConfirmRideContact(anchor);
  if(!['professionals','stays'].includes(kind))return false;
  const state=discoveryState(kind);
  const current=(state.status==='ready'||state.status==='loading-more')&&
    discoveryListingIdPattern.test(id)&&state.items.find(row=>
      String(row?.id||'').toLowerCase()===id&&row.vertical===kind);
  if(current&&discoveryWhatsApp(current)===String(anchor?.href||''))return true;
  anchor?.removeAttribute?.('href');
  state.savedNotice='Este anúncio ou contato mudou. Atualize a busca antes de conversar.';
  if(discoveryKind()===kind)render();
  return false;
}
function discoverySharedListingId(){
 const search=String(globalThis.location?.search||'').slice(0,700);
 const match=search.match(/(?:^\?|&)listing=([0-9a-f-]{36})(?:&|$)/i);
 const id=match?.[1]||'';
 return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)?id.toLowerCase():'';
}
function discoveryShareLink(item,kind){
 const id=String(item?.id||'').toLowerCase(),origin=String(globalThis.location?.origin||'');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||
    !/^https:\/\/(?:www\.)?tamao\.com\.br$/.test(origin)||
    !Object.hasOwn(discoveryVerticals,kind))return '';
 return origin+'/?listing='+id+'#'+kind;
}
function discoveryPublicPhotoUrl(raw){
  const key=String(raw||'');
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(key))return '';
  const base=String(CHAMA_BACKEND.url||'').replace(/\/+$/,'');
  if(!/^https:\/\//.test(base))return '';
  return base+'/storage/v1/object/public/tamao-discovery-photos/'+
    key.split('/').map(encodeURIComponent).join('/');
}
// Only moderated public marketing images are eligible for the visitor gallery.
function discoveryPublicGallery(item){
 const keys=Array.isArray(item?.photo_urls)?item.photo_urls:[];
 const photos=[...new Set(keys.filter(key=>typeof key==='string').map(discoveryPublicPhotoUrl).filter(Boolean))].slice(0,8);
 if(!photos.length)return '';
 const title=String(item?.title||'Anúncio').slice(0,100);
 const isPassengerDriver=item?.vertical==='rides'||(item?.vertical==='professionals'&&
   /(motot[aá]xi|moto.?taxi|motorista|t[aá]xi|taxista)/i.test(String(item?.occupation||'')));
 const main='<img class="discovery-photo" src="'+esc(photos[0])+'" alt="'+
   esc(isPassengerDriver?'Foto do motorista informada no anúncio: '+title:'Foto principal de '+title)+
   '" loading="lazy" decoding="async">';
 const portraitNote=isPassengerDriver?
   '<p class="tiny muted">Foto do motorista fornecida pelo anunciante. Compare o rosto da pessoa que chegar com esta imagem. A foto, sozinha, não comprova a identidade nem a habilitação profissional.</p>':'';
 if(photos.length===1)return '<div class="discovery-gallery">'+main+portraitNote+'</div>';
 const extra=photos.slice(1).map((url,i)=>
  '<img src="'+esc(url)+'" alt="'+esc('Foto '+(i+2)+' de '+title)+
  '" loading="lazy" decoding="async">').join('');
 return '<div class="discovery-gallery">'+main+portraitNote+
  '<details class="discovery-gallery-more"><summary>Ver mais '+(photos.length-1)+
  (photos.length===2?' foto':' fotos')+'</summary>'+
  '<div class="discovery-gallery-grid">'+extra+'</div></details></div>';
}
// Consultation shortcuts only fill editable drafts.
const DISCOVERY_SERVICE_INQUIRY_CHOICES=Object.freeze({
  quote:'Gostaria de solicitar um orçamento para o serviço anunciado na minha região e consultar disponibilidade.',
  scope:'Gostaria de saber quais serviços você oferece e se atende a minha localização.',
  schedule:'Gostaria de consultar horários disponíveis e condições para contratar o serviço anunciado.'
});
function discoveryInquiryPresetChanged(select){
  const box=select?.closest?.('.discovery-inquiry');
  if(box?.dataset?.kind!=='professionals'||box?.dataset?.service)return false;
  const editor=box.querySelector('[name="service"]');
  const drawer=box.querySelector('.discovery-inquiry-manual');
  if(!editor||!drawer)return false;
  const key=String(select.value||'');
  if(key==='custom'){drawer.open=true;editor.focus?.();return true;}
  if(!Object.prototype.hasOwnProperty.call(DISCOVERY_SERVICE_INQUIRY_CHOICES,key))return false;
  if(editor.value?.trim()&&!Object.values(DISCOVERY_SERVICE_INQUIRY_CHOICES).includes(editor.value)&&
     typeof globalThis.confirm==='function'&&!globalThis.confirm('Substituir o texto que você escreveu pela mensagem pronta?')){
   select.value='custom';drawer.open=true;return false;
  }
  editor.value=DISCOVERY_SERVICE_INQUIRY_CHOICES[key];drawer.open=false;
  return true;
}
const DISCOVERY_REPORT_DETAIL_CHOICES=Object.freeze({
  information:'Solicito a revisão das informações apresentadas neste anúncio, que precisam de conferência.',
  contact:'Solicito verificar os dados de contato informados neste anúncio.',
  content:'Solicito revisar o conteúdo deste anúncio e verificar sua adequação às regras.'
});
function discoveryReportPresetChanged(select){
  const box=select?.closest?.('.discovery-report');
  const editor=box?.querySelector?.('[name="details"]');
  const drawer=box?.querySelector?.('.discovery-report-manual');
  if(!editor||!drawer)return false;
  const key=String(select.value||'');
  if(key==='custom'){drawer.open=true;editor.focus?.();return true;}
  if(!Object.prototype.hasOwnProperty.call(DISCOVERY_REPORT_DETAIL_CHOICES,key))return false;
  editor.value=DISCOVERY_REPORT_DETAIL_CHOICES[key];drawer.open=false;
  return true;
}
// V1.913 — selectable profession filter stays a local draft until Pesquisar.
const DISCOVERY_PROFESSIONS_QUICK=['Eletricista','Encanador','Pedreiro','Pintor','Diarista','Jardineiro'];
function discoveryOccupationQuick(select){
 const input=document.getElementById('discovery-occupation');
 if(!input||input.disabled)return false;
 const value=String(select?.value||'');
 if(value==='custom'){input.focus?.();return true;}
 if(!DISCOVERY_PROFESSIONS_QUICK.includes(value))return false;
 if(input.value&&input.value!==input.defaultValue&&input.value!==value&&!confirm('Substituir a profissão que você digitou?'))return false;
 input.value=value;return true;
}
function discoveryOccupationQuickOptions(){
 const choices=globalThis.tamaoLocalTrades?.map(item=>item.name)||DISCOVERY_PROFESSIONS_QUICK;
 return '<datalist id="pros-trades">'+choices.map(name=>'<option value="'+name+'"></option>').join('')+'</datalist>'+
  '<span class="pros-hint" id="pros-hint">Informar outra profissão também é possível. Digite o nome no campo de busca.</span>';
}
// V1.912 — purely local draft shortcuts, no provider contact or reservation.
function discoveryInquiryDayQuickChoice(select){
 const box=select?.closest?.('.discovery-inquiry');
 if(box?.dataset?.kind!=='professionals')return false;
 const dateInput=box.querySelector('input[name="preferred_day"]');
 if(!dateInput||dateInput.disabled)return false;
 const days=Number(select.value);
 if(![1,3,7].includes(days))return false;
 const day=new Date();day.setHours(12,0,0,0);day.setDate(day.getDate()+days);
 const pad=x=>String(x).padStart(2,'0');
 const next=day.getFullYear()+'-'+pad(day.getMonth()+1)+'-'+pad(day.getDate());
 if(dateInput.value&&dateInput.value!==next&&!confirm('Substituir a data já escolhida?'))return false;
 dateInput.value=next;return true;
}
function discoveryInquiryDayChoices(){
 return '<label>Dia rápido (opcional)<select data-day-preset onchange="if(!discoveryInquiryDayQuickChoice(this))this.selectedIndex=0">'+
  '<option value="">Escolher dia</option>'+
  '<option value="1">Amanhã</option><option value="3">Daqui a 3 dias</option>'+
  '<option value="7">Daqui a 7 dias</option></select></label>';
}
function discoveryQuickPriceCap(select){
 const input=document.getElementById('discovery-max-price');
 if(!input||input.disabled)return false;
 const value=String(select?.value||'');
 if(!['','100','200','300','500','1000'].includes(value))return false;
 input.value=value;return true;
}
// Optional inquiry details: never a reservation, payment or availability promise.
function discoveryInquiryForm(item,kind){
 if(!Object.hasOwn(discoveryVerticals,kind))return '';
 const phone=String(item?.whatsapp_e164||'');
 if(!/^\+[1-9][0-9]{7,14}$/.test(phone))return '';
 const title=esc(String(item?.title||'').slice(0,80));
 const mode=kind==='professionals'?discoveryState('professionals').service:'';
 const requested=Object.hasOwn(discoveryServiceShortcuts,mode)?mode:'';
 const mobility=['moto','carro'].includes(requested)&&
  discoveryProfessionalTransportKind(item?.occupation)!==requested?'':requested;
 const count=kind==='professionals'?0:Number(kind==='rides'?item.seats_available:item.guests);
 if(kind!=='professionals'&&(!Number.isInteger(count)||count<1||count>(kind==='rides'?8:80)))return '';
 if(kind==='rides'&&!discoveryRideAvailable(item))return '';
 const mobilityInputs=
  '<label>Origem aproximada<input name="origin" required minlength="3" maxlength="120" placeholder="Bairro ou ponto de referência"></label>'+
  '<label>Destino aproximado<input name="destination" required minlength="3" maxlength="120" placeholder="Bairro ou região de destino"></label>'+
  '<label>Detalhes adicionais (opcional)<textarea name="service" maxlength="350" rows="2" placeholder="Quantidade de pessoas, tipo de carga ou observações, sem dados pessoais"></textarea></label>'+
  discoveryInquiryDayChoices()+
  '<label>Dia desejado (opcional)<input name="preferred_day" type="date" min="'+discoveryTodayLocal()+'"></label>';
 const inputs=kind==='professionals'?(mobility?mobilityInputs:
  '<label>O que deseja saber?<select data-service-preset onchange="discoveryInquiryPresetChanged(this)">'+
   '<option value="">Escolha uma opção</option>'+
   '<option value="quote">Orçamento</option><option value="scope">Área de atendimento</option><option value="schedule">Horários disponíveis</option>'+
   '<option value="custom">Descrever outro serviço</option></select></label>'+
  '<details class="discovery-inquiry-manual"><summary>Personalizar serviço solicitado</summary>'+
  '<label>Qual serviço você precisa?<textarea name="service" required minlength="10" maxlength="500" rows="3" placeholder="Descreva o serviço e a região aproximada, sem informar dados pessoais."></textarea></label></details>'+
  discoveryInquiryDayChoices()+
  '<label>Dia desejado (opcional)<input name="preferred_day" type="date" min="'+discoveryTodayLocal()+'"></label>'):
  kind==='rides'?
  '<label>Quantas vagas deseja consultar?<select name="seats" required>'+
   Array.from({length:count},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+(i?' vagas':' vaga')+'</option>').join('')+
  '</select></label>':
  '<label>Entrada desejada<input name="checkin" type="date" required></label>'+
  '<label>Saída desejada<input name="checkout" type="date" required></label>'+
  '<label>Hóspedes<select name="guests" required>'+Array.from({length:count},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'</option>').join('')+'</select></label>';
 return '<details class="discovery-inquiry" data-listing-id="'+esc(String(item?.id||'').toLowerCase())+
  '" data-phone="'+esc(phone)+
  '" data-kind="'+kind+'" data-service="'+mobility+'" data-title="'+title+
  '" data-departure="'+(kind==='rides'?esc(String(item.departure_at||'').slice(0,45)):'')+
  '" data-max="'+count+'"'+(kind==='professionals'?' oninput="discoveryEditInquiry(this,event)" onchange="discoveryEditInquiry(this,event)"':'')+'>'+
  '<summary>'+(kind==='professionals'?(mobility?
     (mobility==='moto'||mobility==='carro'?'Consultar trajeto e corrida':
      mobility==='fretes'?'Consultar frete':'Consultar entrega'):'Pedir orçamento com detalhes'):
    kind==='rides'?'Consultar quantidade de vagas':'Consultar datas e hóspedes')+'</summary>'+
  '<div class="discovery-inquiry-fields">'+inputs+'</div>'+
  (kind==='professionals'?'<div class="pros-message"></div>':'')+
  '<p class="tiny muted">É apenas uma consulta direta. Orçamento, disponibilidade e condições dependem do anunciante. O TAMÃO não recebe pagamentos nesta etapa.</p>'+
  '<p class="discovery-inquiry-feedback" role="alert"></p>'+
  '<a href="#" target="_blank" rel="noopener noreferrer" onclick="return discoveryPrepareInquiry(this)">Preparar consulta no WhatsApp<span aria-hidden="true">&nbsp;↗</span></a>'+
  '</details>';
}
// The full WhatsApp text stays in this card. Only the explicit contact link opens it.
function discoveryEditInquiry(box,event){
 if(!box)return;
 box.dataset.edited='1';
 const anchor=box.querySelector('a');
 if(!anchor)return;
 anchor.setAttribute('href','#');
 const feedback=box.querySelector('.discovery-inquiry-feedback');
 if(feedback)feedback.textContent='';
 if(event?.target?.name==='service'){
  const select=box.querySelector('[data-service-preset]');
  if(select)select.value='custom';
 }
 if(event?.target?.name==='preferred_day'){
  const quick=box.querySelector('[data-day-preset]');
  if(quick)quick.value='';
 }
 const preview=box.querySelector('.pros-message');
 if(preview){
  preview.textContent='';
  discoveryPrepareInquiry(anchor,true);
 }
}
function discoveryPrepareInquiry(anchor,previewOnly=false){
 const box=anchor?.closest?.('.discovery-inquiry');
 const kind=String(box?.dataset?.kind||''),phone=String(box?.dataset?.phone||'');
 const title=String(box?.dataset?.title||'').slice(0,80);
 const limit=Number(box?.dataset?.max);
 const feedback=box?.querySelector?.('.discovery-inquiry-feedback');
 const invalid=(message,field)=>{
   if(previewOnly)return false;
   anchor?.removeAttribute?.('href');
   if(feedback)feedback.textContent=message;
   if(field&&kind==='professionals'){
    const input=box.querySelector('[name="'+field+'"]');
    const section=input?.closest?.('details');
    if(section)section.open=true;
    input?.focus?.();
   }
   return false;
 };
 if(!/^\+[1-9][0-9]{7,14}$/.test(phone)||!title||
    !Number.isInteger(limit)||limit<0||limit>80||
    (kind!=='professionals'&&limit<1))return false;
 const number=name=>Number(box?.querySelector?.('[name="'+name+'"]')?.value);
 let message='';
 if(kind==='rides'){
  const departure=Date.parse(String(box?.dataset?.departure||''));
  if(!Number.isFinite(departure)||departure<=Date.now())
   return invalid('A saída desta carona já passou. Atualize a busca para consultar outras vagas.');
 }
 // The form may have remained open while another search or a seat/photo/
 // contact edit changed the listing. A stale form must never launch the old
 // phone, title, seat count, or a different driver's service.
 const listingId=String(box?.dataset?.listingId||'').toLowerCase();
 const state=['professionals','rides','stays'].includes(kind)?discoveryState(kind):null;
 const current=state&&discoveryKind()===kind&&
   ['ready','loading-more'].includes(state.status)&&
   discoveryListingIdPattern.test(listingId)
     ?state.items.find(row=>String(row?.id||'').toLowerCase()===listingId&&row.vertical===kind)
     :null;
 const currentMax=kind==='rides'?Number(current?.seats_available):
   kind==='stays'?Number(current?.guests):0;
 if(!current||String(current.whatsapp_e164||'')!==phone||
    String(current.title||'').slice(0,80)!==title||
    (kind!=='professionals'&&(!Number.isInteger(currentMax)||currentMax!==limit))||
    (kind==='rides'&&(!discoveryRideAvailable(current)||
      String(current.departure_at||'').slice(0,45)!==String(box?.dataset?.departure||'')))||
    (kind==='professionals'&&['moto','carro'].includes(String(box?.dataset?.service||''))&&
      discoveryProfessionalTransportKind(current.occupation)!==box.dataset.service))
   return invalid('Este anúncio, contato ou disponibilidade mudou. Atualize a busca antes de consultar.');
 if(kind==='professionals'){
  const raw=String(box?.querySelector?.('[name="service"]')?.value||'');
  const service=raw.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
  const day=String(box?.querySelector?.('[name="preferred_day"]')?.value||'').trim();
  const validDay=discoveryValidCalendarDate;
  const dateLine=day?'\nDia desejado: '+day.split('-').reverse().join('/'):'';
  const mode=String(box?.dataset?.service||'');
  const mobility=Object.hasOwn(discoveryServiceShortcuts,mode)?mode:'';
  if(mobility){
    const cleanRoute=name=>String(box?.querySelector?.('[name="'+name+'"]')?.value||'')
      .replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
    const origin=cleanRoute('origin'),destination=cleanRoute('destination');
    if(origin.length<3||origin.length>120||destination.length<3||destination.length>120)
      return invalid('Informe origem e destino aproximados, de 3 a 120 caracteres.',origin.length<3||origin.length>120?'origin':'destination');
    if(service.length>350)return invalid('Detalhes excedem 350 caracteres.');
    if(day&&(!validDay(day)||day<discoveryTodayLocal()))
      return invalid('Informe uma data válida, a partir de hoje.','preferred_day');
    const request={moto:'uma corrida de moto',carro:'uma corrida de carro',
      fretes:'um frete',entregas:'uma entrega'}[mobility];
    message='Olá! Vi seu anúncio no TAMÃO — '+title+'\nGostaria de consultar '+request+'.'+
      '\nOrigem aproximada: '+origin+'\nDestino aproximado: '+destination+
      (service?'\nDetalhes: '+service:'')+dateLine+
      '\nPodemos confirmar valores e disponibilidade?';
  }else{
    if(service.length<10||service.length>500)
      return invalid('Descreva o serviço em 10 a 500 caracteres.','service');
    if(day&&(!validDay(day)||day<discoveryTodayLocal()))
      return invalid('Informe uma data válida, a partir de hoje.','preferred_day');
    const preset=Object.values(DISCOVERY_SERVICE_INQUIRY_CHOICES).includes(service);
    message='Olá! Vi seu anúncio no TAMÃO — '+title+'\n'+
      (preset?'':'Gostaria de solicitar um orçamento.\n')+service+dateLine;
  }
 }else if(kind==='rides'){
  const seats=number('seats');
  if(limit>8||!Number.isInteger(seats)||seats<1||seats>limit)
    return invalid('Informe uma quantidade de vagas válida.');
  message='Olá! Vi sua carona no TAMÃO: '+title+
    '. Gostaria de consultar '+seats+(seats===1?' vaga':' vagas')+
    '. Podemos confirmar disponibilidade, trajeto e condições?';
 }else if(kind==='stays'){
  const checkin=String(box?.querySelector?.('[name="checkin"]')?.value||'');
  const checkout=String(box?.querySelector?.('[name="checkout"]')?.value||'');
  const guests=number('guests');
  const validDate=discoveryValidCalendarDate;
  if(!validDate(checkin)||!validDate(checkout)||checkout<=checkin||
     checkin<discoveryTodayLocal())
    return invalid('Informe entrada e saída válidas, com saída após a entrada.');
  if(!Number.isInteger(guests)||guests<1||guests>limit)
    return invalid('Informe uma quantidade de hóspedes válida.');
  message='Olá! Vi sua hospedagem no TAMÃO: '+title+
    '. Gostaria de consultar de '+checkin+' a '+checkout+' para '+
    guests+(guests===1?' hóspede':' hóspedes')+
    '. Pode confirmar disponibilidade e condições?';
 }else return false;
 if(previewOnly){
  const preview=box.querySelector('.pros-message');
  if(preview)preview.textContent=message;
  return true;
 }
 if(feedback)feedback.textContent='';
 anchor.href='https://wa.me/'+phone.slice(1)+'?text='+encodeURIComponent(message);
 return true;
}
// Only a confirmed session can create a report; anonymous traffic is not
// silently forwarded to the privileged database API. The listing is rechecked
// by the server (published + enabled city) at submission time.
function discoveryReportForm(item,kind){
 const id=String(item?.id||'').toLowerCase();
 if(!discoveryListingIdPattern.test(id)||item?.vertical!==kind)return '';
 return '<details class="discovery-report"><summary>Informar problema com este anúncio</summary>'+
  '<form data-listing-id="'+id+'" onsubmit="discoverySubmitReport(event);return false;">'+
  '<label>Motivo<select name="reason" required>'+
   '<option value="">Selecione</option>'+
   '<option value="incorrect_information">Informação incorreta</option>'+
   '<option value="suspected_fraud">Possível fraude</option>'+
   '<option value="unsafe_content">Conteúdo perigoso</option>'+
   '<option value="other">Outro problema</option></select></label>'+
  '<label>Detalhes que deseja revisar<select required onchange="discoveryReportPresetChanged(this)">'+
   '<option value="">Escolha uma descrição</option>'+
   Object.entries(DISCOVERY_REPORT_DETAIL_CHOICES).map(([key,text])=>
    '<option value="'+key+'">'+esc(text)+'</option>').join('')+
   '<option value="custom">Descrever outro problema</option></select></label>'+
  '<details class="discovery-report-manual"><summary>Personalizar descrição</summary>'+
  '<label>Descreva o problema<textarea name="details" required minlength="12" maxlength="600" rows="3" '+
   'placeholder="Explique o ocorrido, sem incluir documentos ou dados pessoais."></textarea></label></details>'+
  '<p class="tiny muted">Exige uma conta TAMÃO verificada para prevenir abusos. A denúncia fica privada e é analisada pelo TAMÃO. <a href="#advertise">Entrar na minha conta TAMÃO</a></p>'+
  '<p class="discovery-report-feedback" role="status" aria-live="polite"></p>'+
  '<button type="submit">Enviar denúncia</button></form></details>';
}
async function discoverySubmitReport(event){
 event?.preventDefault?.();
 const form=event?.currentTarget,listingId=String(form?.dataset?.listingId||'');
 const reason=String(form?.querySelector?.('[name="reason"]')?.value||'');
 const details=String(form?.querySelector?.('[name="details"]')?.value||'').trim();
 const feedback=form?.querySelector?.('.discovery-report-feedback');
 const button=form?.querySelector?.('button[type="submit"]');
 const show=message=>{if(feedback)feedback.textContent=message;};
 const kind=discoveryKind(),state=kind?discoveryState(kind):null;
 if(!discoveryListingIdPattern.test(listingId)||
    !state?.items.some(x=>x.id===listingId&&x.vertical===kind)||
    !['incorrect_information','suspected_fraud','unsafe_content','other'].includes(reason)||
    details.length<12||details.length>600){
    show('Revise o motivo, a descrição e o anúncio publicado.');return false;
 }
 if(button?.disabled)return false;
 if(button)button.disabled=true;
 show('Conferindo sua conta e enviando denúncia…');
 try{
   const sdk=await loadSupabaseBrowser();
   const client=sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
     auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,
       storageKey:'tamao-discovery-auth'},
     global:{fetch:chamaFetch}
   });
   const user=await client.auth.getUser();
   if(user.error||!user.data?.user){
      show('Entre em sua conta TAMÃO pelo link acima e depois volte a este anúncio para enviar a denúncia.');
      return false;
   }
   const sent=await client.rpc('discovery_submit_report',{
     p_listing_id:listingId,p_reason:reason,p_details:details
   });
   if(sent.error||!Number.isSafeInteger(Number(sent.data))||Number(sent.data)<=0)
      throw Error('REPORT_NOT_CONFIRMED');
   show('Denúncia registrada com protocolo '+String(sent.data)+'. A equipe poderá analisá-la no painel TAMÃO.');
   if(form.querySelector?.('[name="details"]'))form.querySelector('[name="details"]').value='';
 }catch(_){
   show('Não foi possível registrar a denúncia. Verifique a conexão ou a verificação da conta e tente novamente.');
 }finally{
   if(button)button.disabled=false;
 }
 return false;
}
function discoveryExperience(item){
 const value=item?.years_experience,years=Number(value);
 return value!=null&&String(value).trim()!==''&&Number.isSafeInteger(years)&&years>=0&&years<=80?
  years+' '+(years===1?'ano':'anos')+' de experiência declarada':'';
}
function discoveryProfessionalSummary(item,full){
 const value=String(item.description||'').trim();
 if(full||value.length<=176)return '<p class="pros-description">'+esc(value)+'</p>';
 const short=Array.from(value).slice(0,160).join('');
 const lead=short.replace(/\s+\S*$/,'')||short;
 return '<div class="pros-overview"><p class="pros-description">'+esc(lead)+'…</p>'+
  '<details class="pros-full-text"><summary>Descrição completa</summary><p class="pros-description">'+esc(value)+'</p></details></div>';
}
function discoveryProfessionalLink(id,share,label){
 return `<a href="${esc(share)}" class="discovery-direct-link" data-open-professional="${id}" onclick="return discoveryOpenProfessional(event,this)">${label}</a>`;
}
function discoveryProfessionalCard(item,loc,facts,trackingLink){
 const s=discoveryState('professionals'),id=String(item.id||'').toLowerCase();
 const canSave=discoveryListingIdPattern.test(id),full=Boolean(s.sharedId||s.profile);
 const saved=canSave&&discoverySavedIds('professionals').includes(id);
 const compared=s.compareIds.includes(id);
 const share=discoveryShareLink(item,'professionals'),contact=discoveryWhatsApp(item);
 const title=esc(item.title),job=esc(item.occupation||'Serviço');
 const gallery=discoveryPublicGallery(item);
 const track=trackingLink?`<a class="discovery-ride-track" href="${trackingLink}">Solicitar e acompanhar no mapa ↗</a>`:'';
 const direct=contact?`<a class="pros-contact" href="${esc(contact)}" rel="noopener noreferrer" target="_blank"${canSave?` data-listing-id="${id}" onclick="return discoveryConfirmDirectContact(this)"`:''}>Pedir orçamento pelo WhatsApp ↗</a>`:'';
 const bookmark=canSave?`<button type="button" class="discovery-save" aria-pressed="${saved}" onclick="discoveryToggleSaved('${id}')">${saved?'★ Salvo':'☆ Salvar anúncio'}</button>`:'';
 const detail=share&&!full?discoveryProfessionalLink(id,share,'Abrir anúncio'):'';
 const pick=saved&&!full?`<button type="button" class="discovery-pick" data-id="${id}" aria-pressed="${compared}" onclick="discoveryPickForComparison(this.dataset.id)">${compared?'✓ Comparando':'Comparar'}</button>`:'';
 const forward=share?`<a class="pros-share" href="${esc('https://wa.me/?text='+encodeURIComponent('Veja este anúncio publicado no TAMÃO: '+share))}" rel="noopener noreferrer" target="_blank">Compartilhar anúncio ↗</a>`:'';
 return `<article class="discovery-result"${canSave?` data-professional="${id}" data-search="${s.searchId||0}"`:''}>
  ${gallery}<div class="pros-meta"><span>${job}</span><small>${loc}</small></div>
  <h2>${title}</h2>
  ${facts.length?`<ul class="discovery-facts">${facts.map(x=>'<li>'+x+'</li>').join('')}</ul>`:''}
  ${discoveryProfessionalSummary(item,full)}
  ${track||direct?`<div class="discovery-actions pros-primary">${track}${direct}</div>`:''}
  ${discoveryInquiryForm(item,'professionals')}
  <div class="discovery-actions pros-options">${detail}${bookmark}${pick}${forward}</div>
  ${discoveryReportForm(item,'professionals')}</article>`;
}
function discoveryCard(item,kind){
  if(item?.vertical!==kind)return '';
  if(kind==='rides')return discoveryRidesCard(item);
  const loc=esc([item.city_name,item.state_code].filter(Boolean).join(' / '));
  const facts=[];
  const safeInt=(v,max)=>v!==null&&v!==undefined&&String(v).trim()!==''&&
    Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
  const price=cents=>BRL.format(cents/100);
  if(kind==='professionals'){
    if(item.service_area)facts.push('Atende: '+esc(String(item.service_area).slice(0,200)));
    const experience=discoveryExperience(item);
    if(experience)facts.push(experience);
  }else if(kind==='rides'){
    const places=[item.departure_city,item.destination_city].map(x=>esc(String(x||'').slice(0,120)));
    facts.push(places.join(' → '));
    const seats=safeInt(item.seats_available,8);
    if(seats!==null)facts.push(seats+' '+(seats===1?'vaga anunciada':'vagas anunciadas'));
    const departure=Date.parse(String(item.departure_at||''));
    if(Number.isFinite(departure))facts.push('Saída declarada: '+
      esc(new Date(departure).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})));
    const contribution=safeInt(item.proposed_cost_share_cents,500000);
    if(contribution!==null)facts.push('Contribuição sugerida por vaga: '+esc(price(contribution)));
  }else{
    const types={hotel:'Hotel',inn:'Pousada',holiday_house:'Casa de temporada',
      beach_house:'Casa de praia',apartment:'Apartamento',cabin:'Cabana',
      country_house:'Casa de campo',other:'Hospedagem'};
    if(Object.hasOwn(types,item.property_type))facts.push(types[item.property_type]);
    const guests=safeInt(item.guests,80),rooms=safeInt(item.bedrooms,60);
    if(guests!==null)facts.push('Até '+guests+' hóspedes');
    if(rooms!==null)facts.push(rooms+' '+(rooms===1?'quarto':'quartos'));
    const cents=safeInt(item.price_from_brl_cents,50000000);
    const units={night:'noite',stay:'estadia',week:'semana'};
    if(cents!==null&&Object.hasOwn(units,item.price_unit))
      facts.push('Preço anunciado desde '+esc(price(cents))+' por '+units[item.price_unit]);
    const amenities=Array.isArray(item.amenities)?item.amenities.filter(x=>
      typeof x==='string'&&x.trim()&&x.length<=60).slice(0,5):[];
    if(amenities.length)facts.push('Comodidades: '+amenities.map(x=>esc(x)).join(', '));
  }
  const actionText=kind==='rides'?'Consultar vagas pelo WhatsApp ↗':
    kind==='stays'?'Consultar datas pelo WhatsApp ↗':
    'Pedir orçamento pelo WhatsApp ↗';
  if(typeof item.public_area==='string'&&item.public_area.trim().length>=2&&
     item.public_area.length<=140)facts.unshift('Região: '+esc(item.public_area));
  const contact=discoveryWhatsApp(item),share=discoveryShareLink(item,kind);
  const id=String(item.id||'').toLowerCase();
  const canSave=discoveryListingIdPattern.test(id);
  const saved=canSave&&discoverySavedIds(kind).includes(id);
  const compared=saved&&(discoveryState(kind).compareIds||[]).includes(id);
  const gallery=discoveryPublicGallery(item);
  const intent=kind==='professionals'?discoveryState('professionals').service:'';
  const trackedService=['moto','carro'].includes(intent)?intent:'';
  const trackingLink=trackedService&&discoveryListingIdPattern.test(id)&&
   discoveryProfessionalTransportKind(item.occupation)===trackedService
   ?'/?corrida='+id+'&modalidade='+trackedService+'#mobility':'';
  if(kind==='professionals')return discoveryProfessionalCard(item,loc,facts,trackingLink);
  return '<article class="discovery-result">'+
    gallery+
    '<small>'+loc+'</small><h2>'+esc(item.title)+'</h2>'+
    (facts.length?'<ul class="discovery-facts">'+facts.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'')+
    '<p>'+esc(item.description)+'</p>'+
    '<div class="discovery-actions">'+
    (contact?'<a href="'+esc(contact)+'" rel="noopener noreferrer" target="_blank"'+
      (canSave?' data-listing-id="'+esc(id)+'" onclick="return '+(kind==='rides'?'discoveryConfirmRideContact':'discoveryConfirmDirectContact')+'(this)"':'')+
      '>'+actionText+'</a>':'')+
    (kind==='rides'&&!discoveryRideAvailable(item)?
      '<p class="tiny muted" role="status">Saída encerrada ou sem vagas atuais. Atualize a busca para consultar caronas disponíveis.</p>':'')+
    (share?'<a href="'+esc(share)+'" class="discovery-direct-link" aria-label="Abrir link direto deste anúncio">Abrir anúncio ↗</a>':'')+
    (canSave?'<button type="button" class="discovery-save" aria-pressed="'+saved+'" onclick="discoveryToggleSaved(\''+id+'\')">'+(saved?'★ Salvo':'☆ Salvar anúncio')+'</button>':'')+
    (saved?'<button type="button" class="discovery-pick" data-id="'+id+'" aria-pressed="'+compared+'" onclick="discoveryPickForComparison(this.dataset.id)">'+(compared?'✓ Comparando':'⇄ Selecionar comparação')+'</button>':'')+
    (share?'<a href="'+esc('https://wa.me/?text='+encodeURIComponent('Veja este anúncio publicado no TAMÃO: '+share))+'" target="_blank" rel="noopener noreferrer">Compartilhar anúncio ↗</a>':'')+
    '</div>'+discoveryInquiryForm(item,kind)+discoveryReportForm(item,kind)+'</article>';
}

// Local professional search. The occupation and the registered city are filters,
// never an assurance that a listing, price or appointment is available.
const DISCOVERY_UFS='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
function discoveryMobilityRegion(){
 if(!['moto','carro'].includes(discoveryServiceFromUrl()))return null;
 try{
  const p=new URLSearchParams(location.search),state=p.get('uf'),city=p.get('cidade')||'';
  if(DISCOVERY_UFS.includes(state)&&/^[\p{L}\p{M} .'-]{2,80}$/u.test(city)&&
    discoveryCityKey(city)===p.get('municipio'))return {city,state};
 }catch{}
 return null;
}
function discoveryHomeRegion(){
 const region=globalThis.homeMarketRegion?.();
 if(!region||!['chosen','confirmed'].includes(region.origin)||
    !DISCOVERY_UFS.includes(region.state)||!discoveryCityKey(region.city))return null;
 return {city:String(region.city).slice(0,120),state:region.state};
}
// A response or a local sort can redraw the page while the next search is
// being typed. Restore only unsent edits for this exact search, never a new one.
function discoveryCaptureFilters(s){
 const field=id=>globalThis.document?.getElementById?.(id);
 const ride=discoveryKind()==='rides';
 const form=field(ride?'rides-search-form':'pros-search');
 if(!form)return;
 s.draft=null;
 if(form.dataset?.query!==String(s.searchId||0))return;
 const active=document.activeElement;
 const names=ride?['origin','destination','city','uf','departure-after','min-seats']:['occupation','city','uf'];
 s.draft={fields:names.map(name=>'discovery-'+name).map(id=>[id,field(id)?.value]),
   refine:field('rides-filters')?.open,
   choices:field('pros-choices')?.open,tools:field(ride?'rides-tools-menu':'pros-tools-menu')?.open,
   focus:form.contains(active)||active?.id==='discovery-sort'?active?.id:'',
   start:active?.selectionStart,end:active?.selectionEnd};
}
function discoveryRestoreFilters(s){
 const d=s.draft;
 if(!d)return;
 s.draft=null;
 const field=id=>document.getElementById(id);
 for(const [id,value] of d.fields){
  const input=field(id);
  if(input&&value!=null&&input.value!==value)input.value=value;
 }
 if(d.refine!=null&&field('rides-filters'))field('rides-filters').open=d.refine;
 if(d.choices&&field('pros-choices'))field('pros-choices').open=true;
 const tools=field(discoveryKind()==='rides'?'rides-tools-menu':'pros-tools-menu');
 if(d.tools&&tools)tools.open=true;
 if(!d.focus)return;
 const active=field(d.focus);
 active?.focus?.({preventScroll:true});
 if(d.start!=null)active?.setSelectionRange?.(d.start,d.end);
}
function discoveryProfessionalsHero(s,shortcut){
 const trade=discoveryTradeForName(s.occupation);
 const invite=discoveryOwnerSignupLink(s.service||trade?.key);
 const label=shortcut?'Quero anunciar meu serviço':trade?'Anunciar como '+trade.name.toLowerCase():'Anunciar no TAMÃO';
 const heading=s.sharedId?'Anúncio compartilhado':shortcut?shortcut.title:trade?trade.name:'Encontre profissionais';
 return '<header class="pros-head"><div><span class="pros-kicker">TAMÃO PROFISSIONAIS</span>'+
   '<h1>'+esc(heading)+'</h1></div>'+
   '<a class="pros-advertise" href="'+invite+'">'+esc(label)+' <span aria-hidden="true">↗</span></a></header>';
}
function discoveryProfessionalsForm(s){
 return '<form id="pros-search" data-query="'+(s.searchId||0)+'" class="discovery-search pros-form" onsubmit="return discoverySearchFromUi(event)" aria-label="Buscar anúncios publicados">'+
  discoveryOccupationQuickOptions()+'<label>Profissão ou especialidade<input id="discovery-occupation" aria-describedby="pros-hint" list="pros-trades" type="search" autocomplete="off" maxlength="100" placeholder="Ex.: eletricista" value="'+esc(s.occupation)+'"></label>'+
  '<label class="pros-town">Cidade<input id="discovery-city" autocomplete="address-level2" maxlength="120" placeholder="Qualquer cidade" value="'+esc(s.city)+'"></label>'+
  '<label class="pros-state">UF<select id="discovery-uf"><option value="">Todas</option>'+
  DISCOVERY_UFS.map(uf=>'<option value="'+uf+'"'+(s.state===uf?' selected':'')+'>'+uf+'</option>').join('')+'</select></label>'+
  '<button type="submit" class="primary">Pesquisar</button>'+
  '<button type="button" class="pros-clear" onclick="discoveryClearFilters()">Limpar filtros</button>'+
  '</form>';
}
function discoveryProfessionalsPickSpecialty(value){
 if(discoveryKind()!=='professionals'||!DISCOVERY_PROFESSIONS_QUICK.includes(value)||!discoveryOccupationQuick({value}))return false;
 const s=discoveryState('professionals');
 const uf=document.getElementById('discovery-uf'),city=document.getElementById('discovery-city');
 if(uf)s.state=String(uf.value||'').slice(0,2);
 if(city)s.city=String(city.value||'').trim().slice(0,120);
 s.sharedId='';s.occupation=value;s.service='';s.savedOnly=false;
 discoveryForgetServiceUrl();
 discoveryFetch();
 document.getElementById('pros-search')?.scrollIntoView?.({block:'start'});
 document.getElementById('discovery-occupation')?.focus?.({preventScroll:true});
 return false;
}
function discoveryProfessionalsCategories(active,occupation){
 return '<details class="pros-choices" id="pros-choices"><summary>Especialidades e transporte</summary>'+
  '<div class="pros-specialty-grid">'+DISCOVERY_PROFESSIONS_QUICK.map(value=>
   '<button type="button" class="pros-specialty" aria-pressed="'+(occupation===value)+'"'+
    ' onclick="discoveryProfessionalsPickSpecialty(this.value)" value="'+value+'">'+
    '<span class="pros-specialty-icon" aria-hidden="true"></span>'+value+'</button>').join('')+'</div>'+
    discoveryServiceLinks(active)+'</details>';
}
function discoveryProfessionalsNearby(){
 if(discoveryKind()!=='professionals')return;
 const s=discoveryState('professionals');
 if(s.sharedId||s.status!=='ready'||s.savedOnly||s.items.length)return;
 if(!s.city)s.state='';
 s.city='';
 discoveryFetch();
}
function discoveryProfessionalsEmpty(s){
 const where=s.city?[s.city,s.state].filter(Boolean).join(' / '):s.state;
 const job=s.occupation?' de '+s.occupation.toLowerCase():'';
 if(!s.sharedId&&['moto','carro'].includes(s.service)){
  const label=s.service==='moto'?'mototaxista':'motorista de carro';
  return '<div class="discovery-empty pros-empty" role="status"><strong>'+esc('Nenhum '+label+' anunciado'+(where?' em '+where:'')+' por enquanto.')+'</strong>'+
   '<p>Não há um profissional nesta busca para receber seu pedido. Nenhuma corrida foi solicitada.</p>'+
   '<button type="button" onclick="discoveryFetch()">Conferir novamente</button>'+
   '<a class="pros-advertise" href="'+discoveryOwnerSignupLink(s.service)+'">Sou '+label+' e quero anunciar</a></div>';
 }
 const title=s.sharedId?'Este anúncio não está disponível.':'Nenhum anúncio'+job+(where?' em '+where:'')+' por enquanto.';
 const expand=s.city&&s.state?'Buscar em todo o estado ('+s.state+')':'Buscar em todo o Brasil';
 const action=where?'<button type="button" onclick="discoveryProfessionalsNearby()">'+esc(expand)+'</button>':
   s.sharedId||s.occupation?'<button type="button" onclick="discoveryClearFilters()">Ver todos os anúncios</button>':
   '<button type="button" onclick="discoveryFetch()">Atualizar anúncios</button>';
 return '<div class="discovery-empty pros-empty"><strong>'+esc(title)+'</strong>'+
  '<p>'+(s.sharedId?'Consulte outros profissionais ou confira o link recebido.':where?'Você pode ampliar a região sem mudar o serviço.':'Experimente outra especialidade ou confira as agendas disponíveis.')+'</p>'+
  action+'</div>';
}
function discoveryPlanAgenda(event){
 const s=discoveryState('professionals');
 globalThis.tamaoPlanAgenda?.(event,s.sharedId?null:s,s.sharedId?null:discoveryTradeForName(s.occupation));
}
function discoveryAgendaRegion(){
 try{
  const key='tamao-professionals-search-v1';
  const raw=sessionStorage.getItem(key);
  if(!raw)return;
  sessionStorage.removeItem(key);
  const {at,city,state,service}=JSON.parse(raw);
  if(!Number.isFinite(at)||at>Date.now()||Date.now()-at>60000||
   service!==(discoveryTradeFromUrl()?.key||discoveryServiceFromUrl()||'')||
   typeof city!=='string'||city&&!/^[\p{L}\p{M} .'-]{2,50}$/u.test(city)||
   state!==''&&!DISCOVERY_UFS.includes(state))return;
  return {city,state};
 }catch{}
}
function discoveryProfessionalsAfterSearch(){
 return '<aside class="pros-agenda"><div class="pros-agenda-icon" aria-hidden="true"></div>'+
  '<div><strong>Quer reservar um horário?</strong><p>Consulte as agendas dos profissionais que aceitam reservas.</p></div>'+
  '<a href="/agenda/" onclick="discoveryPlanAgenda(event)">Ver agendas disponíveis <span aria-hidden="true">→</span></a></aside>';
}

// Retain the paused category's editable controls separately from the live forms.
function discoveryStayFilters(s){
 return '<label>Hóspedes<select id="discovery-guests"><option value="">Qualquer quantidade</option>'+Array.from({length:80},(_,i)=>'<option value="'+(i+1)+'"'+(String(s.guests)===String(i+1)?' selected':'')+'>'+(i+1)+' hóspede(s)</option>').join('')+'</select></label>'+
       '<label>Tipo de hospedagem<select id="discovery-property-type"><option value="">Todos os tipos</option>'+
       [['hotel','Hotel'],['inn','Pousada'],['holiday_house','Casa de temporada'],['beach_house','Casa de praia'],['apartment','Apartamento'],['cabin','Cabana'],['country_house','Casa de campo'],['other','Outro']].map(([code,label])=>
        '<option value="'+code+'"'+(s.propertyType===code?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
       '<label>Teto de preço (opcional)<select onchange="discoveryQuickPriceCap(this)">'+
        '<option value="">Marcar teto ou informar outro</option>'+
        [100,200,300,500,1000].map(v=>'<option value="'+v+'">Até R$ '+v+'</option>').join('')+
        '</select></label>'+
       '<label>Preço anunciado até (R$)<input id="discovery-max-price" type="number" min="0" max="500000" step="1" placeholder="Opcional" value="'+esc(s.maxPrice)+'"></label>';
}

function discoveryRidesHero(){
 return `<header class="rides-hero rides-signature-hero rides-atelier-hero" aria-labelledby="rides-hero-heading">
  <div class="rides-hero-copy">
    <div class="rides-hero-eyebrow"><span class="rides-eyebrow-mark" aria-hidden="true"></span>TAMÃO CARONAS</div>
    <h1 id="rides-hero-heading">Para onde você vai?</h1>
    <div class="rides-hero-actions">
      <button type="button" class="rides-hero-primary" onclick="document.getElementById('discovery-origin')?.focus()">Buscar carona</button>
      <button class="rides-hero-secondary" type="button" onclick="location.assign('/?anunciar=carona#advertise')">Oferecer uma carona</button>
    </div>
  </div>
  <div class="rides-hero-visual">
    <img src="https://images.unsplash.com/photo-1673528218483-cc37fb93b2fe?auto=format&amp;fit=crop&amp;w=1400&amp;q=82" alt="Rodovia entre campos em Arroio Grande, Rio Grande do Sul; fotografia ilustrativa da região" width="1400" height="940" decoding="async" fetchpriority="high" onerror="this.parentElement.classList.add('is-offline')">
    <div class="rides-photo-shade" aria-hidden="true"></div>
    <a class="rides-photo-credit" href="https://unsplash.com/photos/a-highway-with-a-car-driving-down-the-middle-of-it-J5HTafFYXL8" target="_blank" rel="noopener noreferrer" aria-label="Fotografia ilustrativa em Arroio Grande, RS, por Pedro Fritsch no Unsplash; abrir crédito original">Foto: Pedro Fritsch · Arroio Grande/RS · Unsplash</a>
  </div>
</header>`;
}

function discoveryRidesTrustBar(){
 return `<section class="rides-assurance" aria-label="Como funcionam as caronas no TAMÃO">
 <div class="rides-assurance-item"><span class="rides-assurance-symbol" aria-hidden="true"></span><div><strong>Anúncios revisados</strong><p>Antes de entrar na busca pública</p></div></div>
 <div class="rides-assurance-item"><span class="rides-assurance-symbol" aria-hidden="true"></span><div><strong>Contato direto</strong><p>Você conversa com quem anunciou</p></div></div>
 <div class="rides-assurance-item"><span class="rides-assurance-symbol" aria-hidden="true"></span><div><strong>Você decide</strong><p>Confirme o trajeto e as condições</p></div></div>
 </section>`;
}

function discoveryRidesSearch(s){
 const states=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
 const advanced=s.advancedOpen===undefined?Boolean(s.city||s.state||s.departureAfter&&!s.quickDate||s.minSeats):Boolean(s.advancedOpen);
 const options=states.map(uf=>`<option value="${uf}"${s.state===uf?' selected':''}>${uf}</option>`).join('');
 const seats=Array.from({length:8},(_,i)=>`<option value="${i+1}"${String(s.minSeats)===String(i+1)?' selected':''}>${i+1} ${i?'vagas':'vaga'}</option>`).join('');
 return `<form id="rides-search-form" data-query="${s.searchId||0}" class="discovery-search rides-search-form" onsubmit="return discoverySearchFromUi(event)" aria-label="Buscar caronas anunciadas">
    <div class="rides-search-primary">
      <label class="rides-search-place"><span class="rides-place-icon" aria-hidden="true">○</span><span class="rides-field-label">Origem</span><input id="discovery-origin" maxlength="120" autocomplete="off" placeholder="Cidade de partida" value="${esc(s.origin)}"></label>
      <button class="rides-swap" id="rides-swap" type="button" aria-label="Inverter origem e destino" title="Inverter origem e destino" onclick="discoveryRidesSwap()">⇄</button>
      <label class="rides-search-place"><span class="rides-place-icon rides-place-icon-end" aria-hidden="true">⌖</span><span class="rides-field-label">Destino</span><input id="discovery-destination" maxlength="120" autocomplete="off" placeholder="Cidade de destino" value="${esc(s.destination)}"></label>
      <button type="submit" class="primary rides-search-submit" id="rides-submit">Ver caronas <span aria-hidden="true">→</span></button>
    </div>
    <div class="rides-search-toolbar">
      <div class="rides-search-quick" role="group" aria-label="Data da saída"><span class="rides-search-quick-label">Quando?</span>
        <button type="button" id="rides-today" onclick="discoveryRidesQuickDate('today')"${s.quickDate==='today'?' aria-pressed="true"':' aria-pressed="false"'}>Hoje</button>
        <button type="button" id="rides-tomorrow" onclick="discoveryRidesQuickDate('tomorrow')"${s.quickDate==='tomorrow'?' aria-pressed="true"':' aria-pressed="false"'}>Amanhã</button>
        <button type="button" id="rides-any" onclick="discoveryRidesQuickDate('any')"${!s.departureAfter?' aria-pressed="true"':' aria-pressed="false"'}>Qualquer dia</button>
      </div>
      <button class="rides-clear" type="button" onclick="discoveryClearFilters()">Limpar</button>
    </div>
    <details id="rides-filters" class="rides-refine"${advanced?' open':''} ontoggle="if(this.isConnected)discoveryRidesRefineChanged(this.open)">
      <summary id="rides-more-filters">Mais filtros <span class="rides-refine-supplement">Horário, vagas e região</span><span class="rides-refine-chevron" aria-hidden="true">⌄</span></summary>
      <div class="rides-refine-grid">
        <label>UF<select id="discovery-uf"><option value="">Todo o Brasil</option>${options}</select></label>
        <label>Cidade do anúncio<input id="discovery-city" autocomplete="address-level2" maxlength="120" placeholder="Opcional" value="${esc(s.city)}"></label>
        <label>Saída a partir de<input id="discovery-departure-after" type="datetime-local" value="${esc(s.departureAfter)}"></label>
        <label>Vagas mínimas<select id="discovery-min-seats"><option value="">Qualquer quantidade</option>${seats}</select></label>
      </div>
      <button class="rides-apply" type="submit">Aplicar filtros</button>
    </details>
  </form>`;
}

function discoveryRidesSwap(){
 const origin=document.getElementById('discovery-origin'),destination=document.getElementById('discovery-destination');
 if(!origin||!destination)return false;
 const old=origin.value;
 origin.value=destination.value;
 destination.value=old;
 origin.focus?.();
 return false;
}

function discoveryRidesRefineChanged(open){
 const state=discoveryState('rides');
 if(discoveryKind()!=='rides')return false;
 state.advancedOpen=Boolean(open);
 return false;
}

function discoveryRidesMidnight(mode){
 if(mode!=='today'&&mode!=='tomorrow')return '';
 const date=new Date();
 if(mode==='tomorrow')date.setDate(date.getDate()+1);
 const two=n=>String(n).padStart(2,'0');
 return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}T00:00`;
}

function discoveryRidesQuickDate(mode){
 if(discoveryKind()!=='rides'||!['today','tomorrow','any'].includes(mode))return false;
 const input=document.getElementById('discovery-departure-after');
 if(!input)return false;
 const focused=document.activeElement?.id==='rides-'+mode;
 input.value=discoveryRidesMidnight(mode);
 discoveryState('rides').quickDate=input.value?mode:'';
 discoverySearchFromUi();
 if(focused)document.getElementById('rides-'+mode)?.focus?.({preventScroll:true});
 return false;
}

function discoveryRidesResultsHeading(s){
 const route=s.origin&&s.destination?s.origin+' → '+s.destination:
   s.origin?'Saindo de '+s.origin:s.destination?'Para '+s.destination:'';
 const day=s.quickDate==='today'?'Hoje':s.quickDate==='tomorrow'?'Amanhã':'';
 const date=s.departureAfter&&Number.isFinite(Date.parse(s.departureAfter))?new Date(s.departureAfter):null;
 const when=date?day?day+', '+date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):
   'A partir de '+date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
 const seats=s.minSeats?s.minSeats+(s.minSeats==='1'?' vaga ou mais':' vagas ou mais'):'';
 const summary=[route,when,seats,[s.city,s.state].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
 return `<div class="rides-results-heading" id="rides-results">
  <h2>${s.sharedId?'Carona compartilhada':s.savedOnly?'Caronas salvas':'Caronas anunciadas'}</h2>
  ${!s.sharedId&&summary?`<p>${esc(summary)}</p>`:''}
 </div>`;
}

function discoveryRidesEmpty(s){
 const filtered=s.origin||s.destination||s.city||s.state||s.minSeats||s.departureAfter||s.sharedId;
 let message='Ainda não há anúncios publicados para esta busca.';
 if(s.sharedId)message='Esta carona não está mais disponível.';
 else if(s.savedOnly)message='Nenhum anúncio salvo entre os resultados carregados desta busca.';
 else if(s.dayLimited)message='Nenhuma saída nesse dia entre os anúncios consultados.';
 else if(s.departureAfter)message='Nenhuma carona encontrada nesse período.';
 return `<section class="discovery-empty rides-no-results" aria-label="Resultado da busca" role="status">
  <h3>${message}</h3>
  ${s.savedOnly?'<button type="button" onclick="discoveryToggleSavedFilter()">Mostrar todos desta busca</button>':
    filtered?`<div class="rides-empty-actions">
     ${s.departureAfter&&!s.sharedId?`<button type="button" onclick="discoveryRidesQuickDate('any')">Buscar em qualquer dia</button>`:''}
     <button type="button" onclick="discoveryClearFilters()">Ver todos os anúncios</button>
    </div>`:'<button type="button" onclick="discoveryFetch()">Atualizar anúncios</button>'}
 </section>`;
}

function discoveryRidesAfterSearch(){
 return discoveryRidesTrustBar()+`<section class="rides-safety" aria-label="Orientações para caronas">
   <p><strong>O TAMÃO é um espaço de anúncios.</strong> Não realiza a viagem, não confirma reservas e não processa pagamentos por caronas.</p>
   <details><summary>O que confirmar antes de viajar</summary>
    <ul><li>Confira a identidade de quem dirige e os dados do veículo.</li>
     <li>Combine o horário, os pontos de encontro e de chegada.</li>
     <li>Confirme as vagas e eventuais valores diretamente com o anunciante. Tire suas dúvidas antes de aceitar.</li></ul>
   </details>
  </section>`;
}

function discoveryRidesCard(item){
 const id=String(item?.id||'').toLowerCase();
 const canSave=discoveryListingIdPattern.test(id);
 const saved=canSave&&discoverySavedIds('rides').includes(id);
 const compared=saved&&(discoveryState('rides').compareIds||[]).includes(id);
 const share=discoveryShareLink(item,'rides'),contact=discoveryWhatsApp(item);
 const available=discoveryRideAvailable(item);
 const departure=Date.parse(String(item?.departure_at||''));
 const time=Number.isFinite(departure)?new Date(departure).toLocaleString('pt-BR',{dateStyle:'medium',timeStyle:'short'}):'A combinar';
 const seats=Number(item?.seats_available);
 const seatsText=Number.isInteger(seats)&&seats>=1&&seats<=8?seats+(seats===1?' vaga anunciada':' vagas anunciadas'):'A confirmar';
 const cents=Number(item?.proposed_cost_share_cents);
 const hasCost=item?.proposed_cost_share_cents!==null&&item?.proposed_cost_share_cents!==undefined&&String(item.proposed_cost_share_cents).trim()!==''&&Number.isSafeInteger(cents)&&cents>=0&&cents<=500000;
 const cost=hasCost?BRL.format(cents/100):'A combinar';
 const origin=esc(String(item?.departure_city||'Não informada').slice(0,120));
 const destination=esc(String(item?.destination_city||'Não informado').slice(0,120));
 const description=esc(String(item?.description||'').slice(0,1500));
 const title=esc(String(item?.title||'Carona anunciada').slice(0,150));
 const locality=esc([item?.city_name,item?.state_code].filter(Boolean).join(' / '));
 return '<article class="discovery-result rides-result">'+
  '<div class="rides-card-top"><span class="rides-card-tag">CARONA ANUNCIADA</span><span class="rides-card-status'+(available?' is-available':'')+'">'+(available?'Saída futura':'Saída indisponível')+'</span></div>'+
  discoveryPublicGallery(item)+
  '<div class="rides-card-copy"><small class="rides-card-locality">'+(locality||'Trajeto informado pelo anunciante')+'</small><h2>'+title+'</h2>'+
  '<div class="rides-card-route" aria-label="Trajeto informado"><div><small>SAÍDA DE</small><strong>'+origin+'</strong></div><span class="rides-route-arrow" aria-hidden="true">→</span><div><small>DESTINO</small><strong>'+destination+'</strong></div></div>'+
  '<dl class="rides-card-details"><div><dt>Data e horário declarados</dt><dd>'+esc(time)+'</dd></div><div><dt>Vagas informadas</dt><dd>'+esc(seatsText)+'</dd></div><div><dt>Contribuição sugerida por vaga: '+esc(cost)+'</dt><dd>Confirme as condições antes de combinar</dd></div></dl>'+
  (typeof item.public_area==='string'&&item.public_area.trim()?'<p class="rides-card-area">Região: '+esc(item.public_area.slice(0,140))+'</p>':'')+
  (description?'<p class="rides-card-description">'+description+'</p>':'')+
  '</div>'+
  '<div class="discovery-actions rides-card-actions">'+
   '<p class="rides-action-explain">'+(available?'Confirme o encontro e as vagas com o anunciante.':'Procure outra data ou pesquise um novo trajeto.')+'</p>'+
   (contact&&available?'<a class="rides-card-contact" href="'+esc(contact)+'" target="_blank" rel="noopener noreferrer"'+(canSave?' data-listing-id="'+esc(id)+'" onclick="return discoveryConfirmRideContact(this)"':'')+'>Consultar vagas pelo WhatsApp <span aria-hidden="true">↗</span></a>':'<p class="rides-card-unavailable" role="status">Saída encerrada ou sem vagas disponíveis para consulta.</p>')+
   (canSave?'<button type="button" class="discovery-save" aria-pressed="'+saved+'" onclick="discoveryToggleSaved(\''+id+'\')">'+(saved?'★ Salvo':'☆ Salvar anúncio')+'</button>':'')+
   (saved?'<button type="button" class="discovery-pick" data-id="'+esc(id)+'" aria-pressed="'+compared+'" onclick="discoveryPickForComparison(this.dataset.id)">'+(compared?'✓ Comparando':'⇄ Comparar')+'</button>':'')+
   (share?'<a class="discovery-direct-link" href="'+esc(share)+'" aria-label="Abrir link direto deste anúncio">Ver link do anúncio ↗</a>':'')+
   (share?'<a class="rides-share" href="'+esc('https://wa.me/?text='+encodeURIComponent('Veja esta carona anunciada no TAMÃO: '+share))+'" target="_blank" rel="noopener noreferrer">Compartilhar anúncio ↗</a>':'')+
  '</div>'+discoveryInquiryForm(item,'rides')+discoveryReportForm(item,'rides')+'</article>';
}

// Keep an in-progress request only for this search, listing and contact.
// Reinsert the same controls so pending report feedback and caret positions survive.
function discoveryCaptureProfessionals(s){
 const doc=globalThis.document;
 const memory=s.cardMemory??=new Map();
 for(const card of doc?.querySelectorAll?.('.discovery-result[data-professional]')||[]){
  const id=card.dataset.professional;
  if(card.dataset.search!==String(s.searchId||0))continue;
  const active=doc.activeElement;
  const panels=[];
  for(const node of card.querySelectorAll('.discovery-inquiry,.discovery-report')){
   if(node.open||node.dataset.edited||node.querySelector('[disabled]')||node.querySelector('textarea')?.value)
    panels.push(node);
  }
  const expanded=['.discovery-gallery-more','.pros-full-text'].filter(sel=>card.querySelector(sel)?.open);
  const focus=card.contains(active)?active:null;
  if(panels.length||expanded.length||focus){
   memory.set(id,{panels,expanded,focus,phone:card.querySelector('.discovery-inquiry')?.dataset.phone,
    title:card.querySelector('h2')?.textContent});
  }else memory.delete(id);
 }
}
function discoveryRestoreProfessionals(s){
 const doc=globalThis.document;
 if(!doc?.querySelectorAll)return;
 for(const card of doc.querySelectorAll('.discovery-result[data-professional]')){
  const id=card.dataset.professional,held=s.cardMemory?.get(id);
  if(!held)continue;
  s.cardMemory.delete(id);
  const box=card.querySelector('.discovery-inquiry');
  if(held.phone!==box?.dataset.phone||held.title!==card.querySelector('h2')?.textContent)continue;
  for(const selector of held.expanded){
   const next=card.querySelector(selector);
   if(next)next.open=true;
  }
  for(const old of held.panels){
   const inquiry=old.classList.contains('discovery-inquiry');
   const next=inquiry?box:card.querySelector('.discovery-report');
   if(!next||inquiry&&old.dataset.service!==next.dataset.service)continue;
   if(inquiry)old.querySelector('a')?.setAttribute('href','#');
   next.replaceWith(old);
  }
  if(held.focus&&!s.profileFocus&&!s.returnTo){
   const active=held.focus;
   const button=['discovery-save','discovery-pick'].find(c=>active.classList.contains(c));
   const target=button?card.querySelector('.'+button):card.contains(active)?active:null;
   target?.focus?.({preventScroll:true});
  }
 }
 if(s.profileFocus){
  s.profileFocus=false;
  const back=doc.getElementById('pros-return');
  back?.focus?.({preventScroll:true});
  back?.scrollIntoView?.({block:'start'});
 }
 if(s.returnTo){
  const {id,scroll,comparison}=s.returnTo;
  s.returnTo=null;
  const link=doc.querySelector((comparison?'.discovery-shortlist ':'.discovery-results ')+'[data-open-professional="'+id+'"]');
  (link||doc.getElementById('discovery-occupation'))?.focus?.({preventScroll:true});
  globalThis.scrollTo?.(0,scroll);
 }
}
function discoveryOpenProfessional(event,anchor){
 const s=discoveryState('professionals'),id=anchor?.dataset?.openProfessional;
 if(event?.ctrlKey||event?.metaKey||event?.altKey||event?.shiftKey||event?.button>0||
    discoveryKind()!=='professionals'||s.status!=='ready'||s.sharedId||s.profile||
    !discoveryListingIdPattern.test(id)||!s.items.some(item=>item.id===id))return true;
 const url=discoveryShareLink({id},'professionals');
 if(!url||anchor.href!==url)return true;
 const view={id,scroll:globalThis.scrollY||0,comparison:!!anchor.closest('.discovery-shortlist'),
  list:location.href,searchId:s.searchId};
 try{
  const next=new URL(url),ref=new URL(location.href).searchParams.get('ref');
  if(/^[A-Z0-9]{5,40}$/.test(ref||''))next.searchParams.set('ref',ref);
  history.pushState({tamaoProfessional:id},'',next.href);
 }catch{return true;}
 s.navigation=view;
 discoveryReadProfessional(id);
 return false;
}
async function discoveryReadProfessional(id){
 const s=discoveryState('professionals');
 if(discoveryKind()!=='professionals'||s.navigation?.id!==id||discoverySharedListingId()!==id)return;
 const profile={id,status:'loading'};
 const active=()=>s.profile===profile&&discoveryKind()==='professionals'&&discoverySharedListingId()===id;
 s.profile=profile;s.profileFocus=true;s.savedNotice='';render();
 try{
  const sdk=await loadSupabaseBrowser();
  if(!active())return;
  const client=discoveryPublicClient(sdk);
  const {data,error}=await client.rpc('discovery_public_search',{
   p_vertical:'professionals',p_listing_id:id,p_limit:1,p_offset:0
  });
  if(!active())return;
  if(error||!Array.isArray(data)||data.length>1||
     data.length&&(data[0]?.id!==id||data[0]?.vertical!=='professionals'))throw Error('Invalid listing response');
  const item=data[0];
  if(item){
   const previous=s.items.find(x=>x.id===id);
   if(previous&&(previous.whatsapp_e164!==item.whatsapp_e164||previous.title!==item.title)){
    s.savedNotice='Os dados do anúncio mudaram. Confira o contato antes de escrever.';
    s.cardMemory?.delete(id);
   }
   profile.status='ready';profile.item=item;
   s.items=previous?s.items.map(x=>x.id===id?item:x):[...s.items,item];
  }else{
   profile.status='gone';
   s.items=s.items.filter(x=>x.id!==id);
   s.cardMemory?.delete(id);
   s.compareIds=s.compareIds.filter(value=>value!==id);
  }
 }catch{
  if(!active())return;
  profile.status='error';
 }
 render();
}
function discoveryProfessionalDetail(s){
 const {status,item,id}=s.profile;
 const body=status==='loading'?'<p role="status">Conferindo o anúncio…</p>':
  status==='error'?`<div class="discovery-empty" role="alert"><p>Não foi possível conferir este anúncio.</p>
    <button type="button" onclick="discoveryReadProfessional('${id}')">Tentar novamente</button></div>`:
  status==='gone'?'<div class="discovery-empty" role="status">Este anúncio não está mais disponível.</div>':
  discoveryCard(item,'professionals');
 return shell(`<section class="section discovery-page discovery-professionals pros-detail">
  <button type="button" class="secondary" id="pros-return" onclick="history.back()">← Voltar aos resultados</button>
  <h1 class="pros-kicker">TAMÃO PROFISSIONAIS</h1>
  ${s.savedNotice?`<p class="discovery-saved-feedback" role="status">${esc(s.savedNotice)}</p>`:''}
  <div class="discovery-results" aria-live="polite">${body}</div>
  ${item?discoveryProfessionalDisclaimer():''}</section>`);
}
function discoveryProfessionalDisclaimer(){
 return '<p class="tiny muted discovery-disclaimer">A contratação e os detalhes do atendimento são combinados diretamente com o anunciante. O TAMÃO não processa pagamentos dessas contratações.</p>';
}
globalThis.addEventListener?.('popstate',event=>{
 const s=discoveryRuntime.professionals,view=s?.navigation;
 if(!view||discoveryKind()!=='professionals'||view.searchId!==s.searchId)return;
 if(s.profile&&location.href===view.list){
  s.profile=null;s.returnTo=view;s.profileFocus=false;s.savedNotice='';render();
 }else if(event.state?.tamaoProfessional===view.id&&discoverySharedListingId()===view.id){
  discoveryReadProfessional(view.id);
 }
});
function discoveryPage(){
  const kind=discoveryKind();
  if(!kind)return shell('<section><h1>Não encontrado</h1></section>');
  if(kind==='stays')return shell('<section class="section discovery-page tamao-paused-page" role="status">'+
    '<div class="tamao-paused-inner"><span class="eyebrow">MODALIDADE SUSPENSA</span>'+
    '<h1>Hospedagens temporariamente indisponíveis</h1>'+
    '<p>Esta modalidade está suspensa. Não estamos aceitando anúncios nem reservas de hospedagem.</p>'+
    '<button type="button" class="primary" onclick="go(\'home\')">Ver produtos TAMÃO →</button></div></section>');
  const s=discoveryState(kind),shortcut=kind==='professionals'?discoveryServiceShortcuts[s.service]:null;
  discoveryCaptureFilters(s);
  if(kind==='professionals'){
   discoveryCaptureProfessionals(s);
   if(s.profile)return discoveryProfessionalDetail(s);
  }
  const savedIds=discoverySavedIds(kind);
  const savedSet=new Set(savedIds);
  const eligible=(s.status==='ready'||s.status==='loading-more')?s.items:[];
  const visible=s.savedOnly?eligible.filter(item=>savedSet.has(item?.id)):eligible;
  const visibleCount=visible.length;
  const displayItems=discoverySortLoaded(kind,visible,s.sortMode);
  const loadedSaved=eligible.filter(item=>savedSet.has(item?.id)).length;
  const content=s.status==='loading'?'<p role="status">Buscando anúncios publicados…</p>':
    s.status==='error'?'<div class="discovery-empty" role="alert"><p>Consulta indisponível no momento. Verifique a conexão e tente novamente.</p><button type="button" onclick="discoveryFetch()">Tentar novamente</button></div>':
    s.status==='ready'&&!visible.length?(kind==='rides'?discoveryRidesEmpty(s):s.savedOnly?
     '<div class="discovery-empty"><p>Nenhum anúncio salvo entre os resultados carregados desta busca.</p><button type="button" onclick="discoveryToggleSavedFilter()">Mostrar todos desta busca</button></div>':
     discoveryProfessionalsEmpty(s)):
    displayItems.map(item=>discoveryCard(item,kind)).join('');
  const pros=kind==='professionals';
  const tools=eligible.length>1||savedIds.length>0||s.savedOnly;
  const count=visibleCount?'<p class="discovery-count" role="status">Exibindo '+visibleCount+
    (s.savedOnly?(visibleCount===1?' anúncio salvo':' anúncios salvos'):(visibleCount===1?' anúncio publicado':' anúncios publicados'))+
    (s.hasMore?' nesta busca.':'.')+'</p>':'';
  return shell('<section class="section discovery-page discovery-'+kind+'">'+
    (pros?'<div class="pros-finder">'+discoveryProfessionalsHero(s,shortcut)+
      (s.sharedId?'':discoveryProfessionalsForm(s)+discoveryProfessionalsCategories(s.service,s.occupation))+'</div>':
      discoveryRidesHero()+'<div class="rides-search-panel" id="rides-search">'+discoveryRidesSearch(s)+'</div>'+discoveryRidesResultsHeading(s))+
    (pros&&!s.sharedId&&s.status==='ready'&&['moto','carro'].includes(s.service)&&
     displayItems.some(x=>discoveryProfessionalTransportKind(x.occupation)===s.service)?
      '<div class="pros-tools"><a class="pros-advertise" href="/?pedir='+s.service+discoveryTransportSuffix(s.service)+'#mobility">Consultar quem está online ↗</a></div>':'')+
    '<div class="'+(pros?'pros':'rides')+'-tools">'+count+
    (tools?'<details id="'+(pros?'pros':'rides')+'-tools-menu"><summary>Ordenar e ver salvos</summary>':'')+
    (tools?'<div class="discovery-tools" aria-label="Ferramentas para anúncios publicados">'+
    '<div class="discovery-sort-bar"><label for="discovery-sort">Ordenar resultados</label>'+
     '<select id="discovery-sort" onchange="discoverySetSort(this.value)">'+
     discoverySortOptions[kind].map(([key,label])=>'<option value="'+key+'"'+(s.sortMode===key?' selected':'')+'>'+label+'</option>').join('')+
     '</select><span>Ordem local: não inclui anúncios ainda não carregados.</span></div>'+
    '<div class="discovery-saved-bar" aria-label="Anúncios salvos">'+
     '<span>★ '+savedIds.length+' salvo'+(savedIds.length===1?'':'s')+' neste navegador</span>'+
     '<button type="button" aria-pressed="'+Boolean(s.savedOnly)+'" onclick="discoveryToggleSavedFilter()">'+
      (s.savedOnly?'Ver todos os anúncios':'Mostrar salvos desta busca')+'</button>'+
     '<button type="button" aria-expanded="'+Boolean(s.compareOpen)+'" onclick="discoveryToggleComparison()"'+
      (loadedSaved?'':' disabled')+'>Comparar salvos ('+loadedSaved+')</button>'+
     (s.compareIds.length?'<button type="button" onclick="discoveryClearComparisonSelection()">Limpar seleção ('+s.compareIds.length+')</button>':'')+'</div>'+
    '<p class="discovery-saved-note">Os anúncios salvos só aparecem quando ainda estão publicados nesta busca.</p></div>':'')+
    (tools?'</details>':'')+'</div>'+
    (s.savedNotice?'<p class="discovery-saved-feedback" role="status">'+esc(s.savedNotice)+'</p>':'')+
    (s.compareOpen?discoverySavedComparison(kind,eligible):'')+
    (s.dayLimited?'<p class="discovery-count" role="status">A consulta atingiu o limite de 500 anúncios. Informe a origem ou o destino para restringir a busca.</p>':'')+
    '<div class="discovery-results" aria-live="polite">'+content+'</div>'+
    (s.hasMore?'<button type="button" class="secondary discovery-more" onclick="discoveryLoadMore()"'+(s.status==='loading-more'?' disabled':'')+'>'+(s.status==='loading-more'?'Carregando anúncios…':'Carregar mais anúncios')+'</button>':'')+
    (s.status==='ready'&&s.error?'<p role="alert">Não foi possível trazer mais anúncios. Tente novamente.</p>':'')+
    (pros&&eligible.length?discoveryProfessionalDisclaimer():'')+
    (pros&&s.sharedId&&eligible.length?'<button type="button" class="secondary" onclick="discoveryClearFilters()">Ver outros profissionais</button>':'')+
    (pros?discoveryProfessionalsAfterSearch():discoveryRidesAfterSearch())+
    '</section>');
}
function discoverySearchFromUi(event){
  event?.preventDefault?.();
  const kind=discoveryKind();
  if(!kind)return false;
  const s=discoveryState(kind);
  s.sharedId=''; // Submitting filters leaves any incoming shared-detail link.
  s.state=String(document.getElementById('discovery-uf')?.value||'').slice(0,2);
  s.city=String(document.getElementById('discovery-city')?.value||'').trim().slice(0,120);
  s.origin=String(document.getElementById('discovery-origin')?.value||'').trim().slice(0,120);
  s.destination=String(document.getElementById('discovery-destination')?.value||'').trim().slice(0,120);
  const selectedDay=s.departureAfter;
  s.departureAfter=kind==='rides'?String(document.getElementById('discovery-departure-after')?.value||'').trim().slice(0,16):'';
  if(kind==='rides'){
    const midnight=discoveryRidesMidnight(s.quickDate);
    if(midnight&&s.departureAfter===selectedDay)s.departureAfter=midnight;
    else if(s.departureAfter!==midnight)s.quickDate='';
    s.advancedOpen=Boolean(document.getElementById('rides-filters')?.open);
    s.savedOnly=false;
    discoveryForgetServiceUrl();
  }
  s.guests=String(document.getElementById('discovery-guests')?.value||'').trim().slice(0,3);
  s.occupation=kind==='professionals'?String(document.getElementById('discovery-occupation')?.value||'').trim().slice(0,100):'';
  if(kind==='professionals'){
    if(s.occupation!==discoveryServiceShortcuts[s.service]?.occupation)s.service='';
    const trade=discoveryTradeForName(s.occupation);
    if(trade)s.occupation=trade.name;
    if(!s.service&&(!trade||trade.key!==discoveryTradeFromUrl()?.key))discoveryForgetServiceUrl();
    s.savedOnly=false;
  }
  s.minSeats=kind==='rides'?String(document.getElementById('discovery-min-seats')?.value||'').trim().slice(0,2):'';
  s.propertyType=kind==='stays'?String(document.getElementById('discovery-property-type')?.value||'').trim().slice(0,20):'';
  s.maxPrice=kind==='stays'?String(document.getElementById('discovery-max-price')?.value||'').trim().slice(0,12):'';
  discoveryFetch();
  return false;
}
function discoveryClearFilters(){
 const kind=discoveryKind();
 if(!kind)return;
 const s=discoveryState(kind);
 for(const field of ['city','state','origin','destination','departureAfter','quickDate','guests',
   'occupation','service','minSeats','propertyType','maxPrice','sharedId'])s[field]='';
 discoveryForgetServiceUrl();
 s.offset=0;s.hasMore=false;
 s.savedOnly=false;
 if(kind==='rides')s.advancedOpen=false;
 discoveryFetch();
}
function discoveryLoadMore(){
 const kind=discoveryKind();
 if(kind&&discoveryState(kind).status==='ready'&&discoveryState(kind).hasMore)discoveryFetch(true);
}
function discoveryPublicClient(sdk){
 return sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:chamaFetch}
});
}
async function discoveryFetch(more=false){
  const kind=discoveryKind();
  if(!kind)return;
  const s=discoveryState(kind);
  if(more&&(!s.hasMore||s.status!=='ready'))return;
  const seq=++s.seq,previous=more?s.items.slice():[],offset=more?s.offset:0;
  s.status=more?'loading-more':'loading';
  if(!more){
    s.items=[];s.offset=0;s.hasMore=false;s.dayLimited=false;
    s.searchId=seq;s.draft=null;
    if(kind==='professionals'){
     s.cardMemory=null;s.profile=null;s.returnTo=null;s.navigation=null;s.profileFocus=false;s.savedNotice='';
     s.compareOpen=false;s.compareIds=[];
    }
  }
  s.error='';render();
  try{
    const sdk=await loadSupabaseBrowser();
    if(seq!==s.seq)return;
    const client=discoveryPublicClient(sdk);
    const shared=Boolean(s.sharedId); // A verified listing link must not inherit past search filters.
    const params={
      p_vertical:kind,p_state_code:shared?null:s.state||null,p_city_key:shared?null:discoveryCityKey(s.city)||null,
      p_departure_city:!shared&&kind==='rides'?s.origin||null:null,
      p_destination_city:!shared&&kind==='rides'?s.destination||null:null,
      // datetime-local is in the visitor's timezone; convert to UTC before RPC.
      p_departure_after:!shared&&kind==='rides'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s.departureAfter)&&
        Number.isFinite(Date.parse(s.departureAfter))?new Date(s.departureAfter).toISOString():null,
      p_min_guests:!shared&&kind==='stays'&&/^[1-9][0-9]?$/.test(s.guests)&&Number(s.guests)<=80?Number(s.guests):null,
      p_occupation_query:!shared&&kind==='professionals'&&s.occupation?(discoveryTradeForName(s.occupation)?.query||s.occupation):null,
      p_min_seats:!shared&&kind==='rides'&&/^[1-8]$/.test(s.minSeats)?Number(s.minSeats):null,
      p_property_type:!shared&&kind==='stays'&&['hotel','inn','holiday_house','beach_house','apartment','cabin','country_house','other'].includes(s.propertyType)?s.propertyType:null,
      p_max_price_cents:!shared&&kind==='stays'&&/^(?:0|[1-9][0-9]{0,5})(?:[.][0-9]{1,2})?$/.test(s.maxPrice)&&Number(s.maxPrice)<=500000?Math.round(Number(s.maxPrice)*100):null,
      p_listing_id:s.sharedId||null
    };
    // The RPC applies only a lower bound, and is ordered by publication.
    // Advance by unfiltered rows until this local day has matches or is exhausted.
    const exact=kind==='rides'&&params.p_departure_after&&['today','tomorrow'].includes(s.quickDate);
    const start=exact?Date.parse(params.p_departure_after):0;
    const end=new Date(start);
    if(exact)end.setDate(end.getDate()+1);
    const limit=exact?50:24,seen=new Set(previous.map(item=>item.id)),rows=[];
    let cursor=offset,full;
    do{
      const {data,error}=await client.rpc('discovery_public_search',{...params,p_limit:limit,p_offset:cursor});
      if(seq!==s.seq)return;
      if(error)throw error;
      if(!Array.isArray(data))throw new Error('Resposta inválida');
      for(const item of data){
        if(item?.vertical!==kind||seen.has(item.id)||shared&&item.id!==s.sharedId)continue;
        if(exact){
          const time=Date.parse(item.departure_at);
          if(!(time>=start&&time<end.getTime()))continue;
        }
        seen.add(item.id);
        rows.push(item);
      }
      cursor+=data.length;
      full=data.length===limit;
    }while(exact&&!rows.length&&full&&cursor<500);
    s.items=previous.concat(rows);
    s.offset=cursor;
    s.hasMore=!shared&&full&&cursor<500;
    s.dayLimited=Boolean(exact&&full&&cursor>=500);
    s.status='ready';
  }catch(e){
    if(seq!==s.seq)return;
    s.status=more?'ready':'error';
    if(more)s.items=previous;
    s.error=String(e?.message||'Falha na consulta.');
  }
  if(discoveryKind()===kind)render();
}
let discoveryLastView='';
function discoveryAfterRender(){
  const kind=discoveryKind();
  const entering=kind!==discoveryLastView,fromHome=discoveryLastView==='home';
  if(kind!=='professionals'&&discoveryRuntime.professionals){
    const s=discoveryRuntime.professionals;
    s.cardMemory=null;s.profile=null;s.navigation=null;s.draft=null;s.profileFocus=false;s.returnTo=null;
  }
  discoveryLastView=kind||route();
  if(kind==='professionals'){
    const s=discoveryState(kind);
    if(entering&&!s.sharedId){
      const region=discoveryHomeRegion(),scope=JSON.stringify(region);
      if(s.status==='idle'||fromHome||s.homeScope!==scope){
        s.homeScope=scope;
        const area=discoveryMobilityRegion()||discoveryAgendaRegion()||region;
        s.city=area?.city||'';s.state=area?.state||'';
        s.status='idle';
      }
    }
    if(!s.profile)discoveryRestoreFilters(s);
    discoveryRestoreProfessionals(s);
  }
  if(kind==='rides'){
    const s=discoveryState(kind),plan=globalThis.tamaoRideSearch;
    delete globalThis.tamaoRideSearch;
    if(plan&&Date.now()-plan.at<60000){
      discoveryForgetServiceUrl();
      Object.assign(s,{status:'idle',sharedId:'',origin:plan.origin,destination:plan.destination,
        city:'',state:'',minSeats:'',quickDate:plan.day,departureAfter:discoveryRidesMidnight(plan.day),
        savedOnly:false,advancedOpen:false,compareOpen:false,draft:null});
    }else discoveryRestoreFilters(s);
  }
  if(kind==='stays')return;
  if(kind&&discoveryState(kind).status==='idle'){
    const s=discoveryState(kind);
    s.sharedId=discoverySharedListingId();
    if(kind==='rides'&&s.sharedId)Object.assign(s,{origin:'',destination:'',city:'',state:'',
      departureAfter:'',quickDate:'',minSeats:'',savedOnly:false,advancedOpen:false,compareOpen:false});
    if(kind==='professionals'){
     if(s.sharedId){
      s.city='';s.state='';s.service='';s.occupation='';s.savedOnly=false;
     }else{
      s.service=discoveryServiceFromUrl();
      const trade=discoveryTradeFromUrl();
      if(s.service)s.occupation=discoveryServiceShortcuts[s.service].occupation;
      else if(trade)s.occupation=trade.name;
     }
    }
    discoveryFetch();
  }
}
