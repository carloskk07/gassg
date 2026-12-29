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
function discoveryOwnerSignupLink(service){
 return Object.hasOwn(discoveryServiceShortcuts,service)
  ?'/?anunciar='+service+'#advertise':'/#advertise';
}
function discoveryServiceLinks(active){
 return '<nav class="discovery-service-links" aria-label="Moto, carro e entregas">'+
  Object.entries(discoveryServiceShortcuts).map(([key,item])=>
   '<a href="/?servico='+key+'#professionals"'+
   (active===key?' aria-current="page"':'')+'>'+item.title+'</a>').join('')+
  '<a href="/#rides">Encontrar carona</a></nav>';
}
function discoveryForgetServiceUrl(){
 try{
  const url=new URL(globalThis.location?.href||'');
  if(!url.searchParams.has('servico'))return;
  url.searchParams.delete('servico');
  globalThis.history?.replaceState?.(null,'',url.pathname+url.search+url.hash);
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
 if(!s||s.status!=='ready'||!discoveryListingIdPattern.test(normalized)||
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
  const share=discoveryShareLink(item,kind);
  return '<article class="discovery-shortlist-card"><strong>'+esc(String(item.title||'').slice(0,120))+'</strong>'+
   '<span>'+parts.join(' / ')+'</span>'+(fact?'<p>'+fact+'</p>':'')+
   (share?'<a href="'+esc(share)+'">Abrir anúncio ↗</a>':'')+'</article>';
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
 if(input.value&&input.value!==value&&!confirm('Substituir a profissão que você digitou?'))return false;
 input.value=value;return true;
}
function discoveryOccupationQuickOptions(){
 return '<label>Profissão rápida (opcional)<select onchange="discoveryOccupationQuick(this)">'+
 '<option value="">Selecione se corresponder à sua busca</option>'+
 DISCOVERY_PROFESSIONS_QUICK.map(v=>'<option value="'+v+'">'+v+'</option>').join('')+
 '<option value="custom">Informar outra profissão</option></select></label>';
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
 return '<label>Dia rápido (opcional)<select onchange="discoveryInquiryDayQuickChoice(this)">'+
  '<option value="">Selecionar dia, sem enviar consulta</option>'+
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
  '<label>Dia desejado (opcional)<input name="preferred_day" type="date"></label>';
 const inputs=kind==='professionals'?(mobility?mobilityInputs:
  '<label>O que deseja saber?<select onchange="discoveryInquiryPresetChanged(this)">'+
   '<option value="">Marque uma consulta pronta</option>'+
   Object.entries(DISCOVERY_SERVICE_INQUIRY_CHOICES).map(([key,text])=>
    '<option value="'+key+'">'+esc(text)+'</option>').join('')+
   '<option value="custom">Descrever outro serviço</option></select></label>'+
  '<details class="discovery-inquiry-manual"><summary>Personalizar serviço solicitado</summary>'+
  '<label>Qual serviço você precisa?<textarea name="service" required minlength="10" maxlength="500" rows="3" placeholder="Descreva o serviço e a região aproximada, sem informar dados pessoais."></textarea></label></details>'+
  discoveryInquiryDayChoices()+
  '<label>Dia desejado (opcional)<input name="preferred_day" type="date"></label>'):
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
  '" data-max="'+count+'">'+
  '<summary>'+(kind==='professionals'?(mobility?
     (mobility==='moto'||mobility==='carro'?'Consultar trajeto e corrida':
      mobility==='fretes'?'Consultar frete':'Consultar entrega'):'Pedir orçamento com detalhes'):
    kind==='rides'?'Consultar quantidade de vagas':'Consultar datas e hóspedes')+'</summary>'+
  '<div class="discovery-inquiry-fields">'+inputs+'</div>'+
  '<p class="tiny muted">É apenas uma consulta direta. Orçamento, disponibilidade e condições dependem do anunciante. O TAMÃO não recebe pagamentos nesta etapa.</p>'+
  '<p class="discovery-inquiry-feedback" role="alert"></p>'+
  '<a href="#" target="_blank" rel="noopener noreferrer" onclick="return discoveryPrepareInquiry(this)">Preparar consulta no WhatsApp ↗</a>'+
  '</details>';
}
function discoveryPrepareInquiry(anchor){
 const box=anchor?.closest?.('.discovery-inquiry');
 const kind=String(box?.dataset?.kind||''),phone=String(box?.dataset?.phone||'');
 const title=String(box?.dataset?.title||'').slice(0,80);
 const limit=Number(box?.dataset?.max);
 const feedback=box?.querySelector?.('.discovery-inquiry-feedback');
 const invalid=message=>{
   anchor?.removeAttribute?.('href');
   if(feedback)feedback.textContent=message;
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
  const mode=String(box?.dataset?.service||'');
  const mobility=Object.hasOwn(discoveryServiceShortcuts,mode)?mode:'';
  if(mobility){
    const cleanRoute=name=>String(box?.querySelector?.('[name="'+name+'"]')?.value||'')
      .replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
    const origin=cleanRoute('origin'),destination=cleanRoute('destination');
    if(origin.length<3||origin.length>120||destination.length<3||destination.length>120)
      return invalid('Informe origem e destino aproximados, de 3 a 120 caracteres.');
    if(service.length>350)return invalid('Detalhes excedem 350 caracteres.');
    if(day&&(!validDay(day)||day<discoveryTodayLocal()))
      return invalid('Informe uma data válida, a partir de hoje.');
    const request={moto:'uma corrida de moto',carro:'uma corrida de carro',
      fretes:'um frete',entregas:'uma entrega'}[mobility];
    message='Olá! Encontrei seu anúncio no TAMÃO: '+title+
      '. Gostaria de consultar '+request+'. Origem aproximada: '+origin+
      '. Destino aproximado: '+destination+
      (service?'. Detalhes: '+service:'')+
      (day?'. Dia desejado: '+day:'')+
      '. Podemos confirmar valores e disponibilidade diretamente?';
  }else{
    if(service.length<10||service.length>500)
      return invalid('Descreva o serviço em 10 a 500 caracteres.');
    if(day&&(!validDay(day)||day<discoveryTodayLocal()))
      return invalid('Informe uma data válida, a partir de hoje.');
    message='Olá! Encontrei seu anúncio de serviço no TAMÃO: '+title+
      '. Gostaria de solicitar um orçamento. Serviço: '+service+
      (day?'. Dia desejado: '+day:'')+
      '. Podemos conversar sobre valores, região atendida e disponibilidade?';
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
function discoveryCard(item,kind){
  if(item?.vertical!==kind)return '';
  if(kind==='rides')return discoveryRidesCard(item);
  const loc=esc([item.city_name,item.state_code].filter(Boolean).join(' / '));
  const facts=[];
  const safeInt=(v,max)=>v!==null&&v!==undefined&&String(v).trim()!==''&&
    Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
  const price=cents=>BRL.format(cents/100);
  if(kind==='professionals'){
    if(item.occupation)facts.push(esc(item.occupation));
    if(item.service_area)facts.push('Atende: '+esc(String(item.service_area).slice(0,200)));
    const years=safeInt(item.years_experience,80);
    if(years!==null)facts.push(years+' '+(years===1?'ano':'anos')+' de experiência declarada');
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
  return '<article class="discovery-result">'+
    gallery+
    '<small>'+loc+'</small><h2>'+esc(item.title)+'</h2>'+
    (facts.length?'<ul class="discovery-facts">'+facts.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'')+
    '<p>'+esc(item.description)+'</p>'+
    '<div class="discovery-actions">'+
    (trackingLink?'<a href="'+trackingLink+'" class="discovery-ride-track">Solicitar e acompanhar no mapa ↗</a>':'')+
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

/* Premium editorial layer for professionals — real listings and existing search only. */
function discoveryProfessionalsHero(shortcut){
 const special=Boolean(shortcut);
 const heading=special?shortcut.title:'Encontre profissionais.';
 const lead=special?shortcut.summary:'Encontre profissionais e serviços anunciados na sua região. Conheça o trabalho, tire dúvidas e combine diretamente com quem atende.';
 return '<header class="pros-hero">'+
  '<div class="pros-hero-copy">'+
    '<span class="pros-eyebrow"><span class="pros-eyebrow-dot" aria-hidden="true"></span> TAMÃO PROFISSIONAIS <span class="pros-eyebrow-sep">/</span> SUA REGIÃO</span>'+
    '<h1>'+esc(heading)+(special?' <em>Do seu jeito.</em>':' <em>Na sua região.</em>')+'</h1>'+
    '<p class="pros-hero-lead">'+esc(lead)+'</p>'+
    '<div class="pros-hero-actions">'+
      '<button type="button" class="pros-hero-primary" onclick="document.getElementById(\'pros-search\')?.scrollIntoView({behavior:\'smooth\',block:\'start\'})">Encontrar um profissional <span aria-hidden="true">↗</span></button>'+
      '<button type="button" class="pros-hero-secondary" onclick="go(\'advertise\')">Anunciar meus serviços <span aria-hidden="true">→</span></button>'+
    '</div>'+
    '<div class="pros-hero-assurances"><span>Busca por cidade</span><span>Contato direto</span><span>Você escolhe</span></div>'+
  '</div>'+
  '<div class="pros-hero-visual" aria-label="Fotografias ilustrativas de profissionais em atividade">'+
   '<figure class="pros-photo pros-photo-main">'+
    '<img src="https://images.unsplash.com/photo-1756736668275-ac5d9171763b?auto=format&amp;fit=crop&amp;w=900&amp;q=82" width="900" height="1100" decoding="async" fetchpriority="high" alt="Profissional trabalhando com madeira em uma oficina; imagem ilustrativa">'+
    '<figcaption><span>O talento transforma</span><strong>o dia a dia.</strong></figcaption></figure>'+
   '<figure class="pros-photo pros-photo-barber">'+
    '<img src="https://images.unsplash.com/photo-1768363646793-d58847947aec?auto=format&amp;fit=crop&amp;w=560&amp;q=80" width="560" height="650" decoding="async" loading="lazy" alt="Barbeiro atendendo um cliente; imagem ilustrativa"></figure>'+
   '<figure class="pros-photo pros-photo-electric">'+
    '<img src="https://images.unsplash.com/photo-1741388222137-c0d3007ec173?auto=format&amp;fit=crop&amp;w=560&amp;q=80" width="560" height="650" decoding="async" loading="lazy" alt="Eletricista realizando um serviço; imagem ilustrativa"></figure>'+
   '<span class="pros-photo-note">Fotografias ilustrativas · Unsplash</span>'+
  '</div></header>';
}
const DISCOVERY_PRO_SPECIALTIES=Object.freeze([
 ['Eletricista','Elétrica','⚡'],['Encanador','Hidráulica','◈'],
 ['Pedreiro','Obras & reparos','▤'],['Pintor','Pintura','◒'],
 ['Diarista','Limpeza','✧'],['Jardineiro','Jardins','✿']
]);
function discoveryProfessionalsPickSpecialty(value){
 if(discoveryKind()!=='professionals')return false;
 if(!DISCOVERY_PRO_SPECIALTIES.some(item=>item[0]===value))return false;
 const s=discoveryState('professionals');
 const uf=document.getElementById('discovery-uf');
 const city=document.getElementById('discovery-city');
 if(uf)s.state=String(uf.value||'').slice(0,2);
 if(city)s.city=String(city.value||'').trim().slice(0,120);
 s.sharedId='';s.occupation=value;s.service='';
 discoveryForgetServiceUrl();
 s.savedOnly=false;
 discoveryFetch();
 document.getElementById('pros-search')?.scrollIntoView?.({behavior:'smooth',block:'start'});
 return false;
}
function discoveryProfessionalsCategories(active,occupation){
 return '<section class="pros-categories" aria-labelledby="pros-categories-heading">'+
  '<div class="pros-categories-top"><div><span class="pros-overline">EXPLORE POR ESPECIALIDADE</span>'+
  '<h2 id="pros-categories-heading">Precisa de ajuda com o quê?</h2></div>'+
  '<p>Escolha um tipo de serviço ou faça sua própria pesquisa.</p></div>'+
  '<div class="pros-specialty-grid">'+
   DISCOVERY_PRO_SPECIALTIES.map(([value,label,symbol])=>'<button type="button" class="pros-specialty"'+
     (occupation===value?' aria-pressed="true"':' aria-pressed="false"')+
     ' onclick="discoveryProfessionalsPickSpecialty(\''+value+'\')">'+
     '<span class="pros-specialty-icon" aria-hidden="true"></span>'+
     '<span class="pros-specialty-name">'+value+'<small>'+label+'</small></span>'+
     '<span class="pros-specialty-arrow" aria-hidden="true">↗</span></button>').join('')+
  '</div>'+
  '<div class="pros-mobility"><div class="pros-mobility-head"><span class="pros-overline">TAMBÉM NO TAMÃO</span><strong>Transporte e serviços de mobilidade</strong></div>'+
  discoveryServiceLinks(active)+'</div></section>';
}
function discoveryProfessionalsAfterSearch(){
 return '<div class="pros-below-search">'+
  '<section class="pros-how" aria-labelledby="pros-how-heading">'+
   '<div class="pros-how-lead"><span class="pros-overline">SEM COMPLICAÇÃO</span><h2 id="pros-how-heading">Encontre. Converse. Combine.</h2>'+
   '<p>Escolha com informação e tranquilidade. A contratação e os detalhes do atendimento são combinados diretamente com o anunciante.</p></div>'+
   '<ol class="pros-how-steps">'+
    '<li><span>01</span><strong>Busque</strong><p>Pesquise pela região e especialidade.</p></li>'+
    '<li><span>02</span><strong>Conheça</strong><p>Veja os detalhes que o profissional publicou.</p></li>'+
    '<li><span>03</span><strong>Combine</strong><p>Converse e confirme orçamento e horários.</p></li>'+
   '</ol></section>'+
  '<aside class="pros-agenda"><div class="pros-agenda-icon" aria-hidden="true"></div>'+
   '<div><span class="pros-overline">TAMÃO AGENDA</span><strong>Prefere marcar um horário?</strong>'+
    '<p>Encontre páginas profissionais que oferecem agenda e reservas.</p></div>'+
   '<a href="/agenda/">Ver agendas disponíveis <span aria-hidden="true">↗</span></a></aside>'+
 '</div>';
}
function discoveryProfessionalsFooter(){
 return '<section class="pros-partner" aria-labelledby="pros-partner-title">'+
  '<div class="pros-partner-copy"><span class="pros-overline">PARA QUEM FAZ ACONTECER</span>'+
    '<h2 id="pros-partner-title">Seu trabalho merece ser encontrado.</h2>'+
    '<p>Apresente seus serviços, compartilhe suas especialidades e facilite o contato com novos interessados na sua região.</p>'+
    '<div class="pros-partner-actions"><button type="button" onclick="go(\'advertise\')">Quero anunciar meus serviços <span aria-hidden="true">↗</span></button>'+
    '<a href="/agenda/">Conhecer a TAMÃO Agenda</a></div></div>'+
  '<div class="pros-partner-symbol" aria-hidden="true"><span>O próximo contato pode começar aqui.</span><b></b></div></section>';
}

function discoveryRidesHero(){
 return `<header class="rides-hero rides-signature-hero rides-atelier-hero" aria-labelledby="rides-hero-heading">
  <div class="rides-hero-copy">
    <div class="rides-hero-eyebrow"><span class="rides-eyebrow-mark" aria-hidden="true"></span>TAMÃO CARONAS <span class="rides-eyebrow-divider">/</span> CAMINHOS COMPARTILHADOS</div>
    <h1 id="rides-hero-heading">Seu destino.<br><em>Sua carona.</em></h1>
    <p>Encontre viagens anunciadas para o seu trajeto. Veja a saída, confira as vagas e converse com quem vai dirigir antes de combinar.</p>
    <div class="rides-hero-actions">
      <button type="button" class="rides-hero-primary" onclick="document.getElementById('discovery-origin')?.focus()">Pesquisar caronas <span aria-hidden="true">↗</span></button>
      <button class="rides-hero-secondary" type="button" onclick="location.assign('/?anunciar=carona#advertise')">Oferecer uma carona <span aria-hidden="true">→</span></button>
    </div>
  </div>
  <div class="rides-hero-visual">
    <img src="https://images.unsplash.com/photo-1673528218483-cc37fb93b2fe?auto=format&amp;fit=crop&amp;w=1400&amp;q=82" alt="Rodovia entre campos em Arroio Grande, Rio Grande do Sul; fotografia ilustrativa da região" width="1400" height="940" decoding="async" fetchpriority="high">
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
 const advanced=s.advancedOpen===undefined?Boolean(s.city||s.state||s.departureAfter||s.minSeats):Boolean(s.advancedOpen);
 const options=states.map(uf=>`<option value="${uf}"${s.state===uf?' selected':''}>${uf}</option>`).join('');
 const seats=Array.from({length:8},(_,i)=>`<option value="${i+1}"${String(s.minSeats)===String(i+1)?' selected':''}>${i+1} vaga(s)</option>`).join('');
 return `<form class="discovery-search rides-search-form" onsubmit="return discoverySearchFromUi(event)" aria-label="Buscar caronas anunciadas">
    <div class="rides-search-primary">
      <label class="rides-search-place"><span class="rides-place-icon" aria-hidden="true">○</span><span class="rides-field-label">De onde você sai?</span><input id="discovery-origin" maxlength="120" autocomplete="off" placeholder="Cidade de partida" value="${esc(s.origin)}"></label>
      <button class="rides-swap" type="button" aria-label="Inverter origem e destino" title="Inverter origem e destino" onclick="discoveryRidesSwap()">⇄</button>
      <label class="rides-search-place"><span class="rides-place-icon rides-place-icon-end" aria-hidden="true">⌖</span><span class="rides-field-label">Para onde você vai?</span><input id="discovery-destination" maxlength="120" autocomplete="off" placeholder="Cidade de destino" value="${esc(s.destination)}"></label>
      <button type="submit" class="primary rides-search-submit">Encontrar caronas <span aria-hidden="true">↗</span></button>
    </div>
    <div class="rides-search-toolbar">
      <div class="rides-search-quick" aria-label="Data da saída"><span class="rides-search-quick-label">Quando?</span>
        <button type="button" onclick="discoveryRidesQuickDate('today')"${s.quickDate==='today'?' aria-pressed="true"':' aria-pressed="false"'}>Hoje</button>
        <button type="button" onclick="discoveryRidesQuickDate('tomorrow')"${s.quickDate==='tomorrow'?' aria-pressed="true"':' aria-pressed="false"'}>Amanhã</button>
        <button type="button" onclick="discoveryRidesQuickDate('any')"${!s.departureAfter?' aria-pressed="true"':' aria-pressed="false"'}>Qualquer dia</button>
      </div>
      <button class="rides-clear" type="button" onclick="discoveryClearFilters()">Limpar pesquisa</button>
    </div>
    <details class="rides-refine"${advanced?' open':''} ontoggle="discoveryRidesRefineChanged(this.open)">
      <summary>Personalizar a busca <span class="rides-refine-supplement">Estado, cidade, saída e quantidade de vagas</span><span class="rides-refine-chevron" aria-hidden="true">⌄</span></summary>
      <div class="rides-refine-grid">
        <label>UF<select id="discovery-uf"><option value="">Todo o Brasil</option>${options}</select></label>
        <label>Cidade ou região<input id="discovery-city" autocomplete="address-level2" maxlength="120" placeholder="Opcional" value="${esc(s.city)}"></label>
        <label>Saída a partir de<input id="discovery-departure-after" type="datetime-local" value="${esc(s.departureAfter)}"></label>
        <label>Vagas mínimas<select id="discovery-min-seats"><option value="">Qualquer quantidade</option>${seats}</select></label>
      </div>
    </details>
    <p class="rides-search-hint">Encontre viagens publicadas. Os detalhes e a disponibilidade são confirmados na conversa.</p>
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

function discoveryRidesQuickDate(mode){
 if(discoveryKind()!=='rides'||!['today','tomorrow','any'].includes(mode))return false;
 const dateInput=document.getElementById('discovery-departure-after');
 if(!dateInput)return false;
 if(mode==='any')dateInput.value='';
 else{
  const date=new Date();
  date.setHours(0,0,0,0);
  if(mode==='tomorrow')date.setDate(date.getDate()+1);
  const two=n=>String(n).padStart(2,'0');
  dateInput.value=`${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}T00:00`;
 }
 const state=discoveryState('rides');
 state.quickDate=mode;
 return discoverySearchFromUi({preventDefault(){}});
}

function discoveryRidesResultsHeading(s){
 const a=String(s.origin||'').trim(),b=String(s.destination||'').trim();
 const route=a&&b?`<span class="rides-results-route">${esc(a)} <i aria-hidden="true">→</i> ${esc(b)}</span>`:'';
 return `<div class="rides-results-heading" id="rides-results">
  <div><span class="rides-overline">ROTAS PUBLICADAS NO TAMÃO</span><h2>${a&&b?'Veja os trajetos encontrados':'Explore as caronas anunciadas'}</h2>${route}</div>
  <p>As vagas e condições são informadas por cada anunciante. Escolha uma viagem para consultar os detalhes.</p>
 </div>`;
}

function discoveryRidesEmpty(s){
 const saved=Boolean(s.savedOnly);
 const hasOrigin=Boolean(String(s.origin||'').trim()),hasDestination=Boolean(String(s.destination||'').trim());
 const origin=esc(String(s.origin||'').slice(0,120))||'A definir';
 const destination=esc(String(s.destination||'').slice(0,120))||'A definir';
 return `<section class="discovery-empty rides-empty rides-atelier-empty" aria-label="Resultado da busca" role="status">
  <div class="rides-empty-copy"><span class="rides-overline">A BUSCA CONTINUA</span><h3>${saved?'Seus anúncios salvos não aparecem aqui.':'Seu caminho pode começar por outra busca.'}</h3>
   <p>${saved?'Nenhum anúncio salvo entre os resultados carregados desta busca.':'Ainda não há anúncios publicados para esta busca.'} Experimente retirar a data, ampliar a região ou pesquisar novamente em outro momento.</p>
   <div class="rides-empty-actions"><button type="button" onclick="${saved?'discoveryToggleSavedFilter()':'discoveryClearFilters()'}">${saved?'Mostrar todos desta busca':'Ver todos os anúncios'}</button>
   <button type="button" onclick="document.getElementById('discovery-origin')?.focus()">Alterar meu trajeto ↗</button></div>
  </div>
  <div class="rides-empty-journey" aria-label="Trajeto da pesquisa, sem anúncio correspondente">
   <span class="rides-empty-journey-kicker">ROTA PESQUISADA · NÃO É UM ANÚNCIO</span>
   <div class="rides-empty-journey-stop"><i aria-hidden="true"></i><div><small>PARTIDA</small><strong>${hasOrigin?origin:'A definir'}</strong></div></div>
   <span class="rides-empty-journey-line" aria-hidden="true"></span>
   <div class="rides-empty-journey-stop"><i aria-hidden="true"></i><div><small>DESTINO</small><strong>${hasDestination?destination:'A definir'}</strong></div></div>
   <span class="rides-empty-journey-note">Sem vagas ou viagens garantidas nesta consulta.</span>
  </div>
 </section>`;
}

function discoveryRidesResultsHeading(s){
 const a=String(s.origin||'').trim(),b=String(s.destination||'').trim();
 const route=a&&b?`<span class="rides-results-route">${esc(a)} <i aria-hidden="true">→</i> ${esc(b)}</span>`:'';
 return `<div class="rides-results-heading" id="rides-results">
  <div><span class="rides-overline">VIAGENS ANUNCIADAS</span><h2>${a&&b?'Um caminho para explorar.':'Encontre a próxima viagem.'}</h2>${route}</div>
  <p>Compare o trajeto, a saída e as vagas publicadas. Depois, confirme os detalhes diretamente com o anunciante.</p>
 </div>`;
}

function discoveryRidesAfterSearch(){
 return `<section class="rides-guide" aria-labelledby="rides-guide-title">
  <div class="rides-guide-heading"><div><span class="rides-overline">UMA BOA VIAGEM COMEÇA ANTES DA PARTIDA</span><h2 id="rides-guide-title">Combine com clareza.<br><em>Viaje com mais tranquilidade.</em></h2></div>
   <p>O TAMÃO aproxima pessoas que anunciaram caminhos em comum. Você continua no controle da conversa e da decisão.</p></div>
  <div class="rides-guide-grid">
   <article class="rides-guide-item"><span class="rides-guide-number">01</span><span class="rides-guide-glyph" aria-hidden="true">⌖</span><h3>Confira o caminho</h3><p>Combine a origem, o destino, os pontos de encontro e o horário de saída.</p></article>
   <article class="rides-guide-item"><span class="rides-guide-number">02</span><span class="rides-guide-glyph" aria-hidden="true">◎</span><h3>Converse antes</h3><p>Confirme a identidade de quem dirige, o veículo, as vagas e eventuais valores.</p></article>
   <article class="rides-guide-item"><span class="rides-guide-number">03</span><span class="rides-guide-glyph" aria-hidden="true">✓</span><h3>Decida com atenção</h3><p>Se algo não estiver claro, tire suas dúvidas antes de combinar a viagem.</p></article>
  </div>
  <div class="rides-guide-foot"><span aria-hidden="true">✳</span><p><strong>O TAMÃO é um espaço de anúncios.</strong> Não realiza a viagem, não confirma reservas e não processa pagamentos por caronas. Os detalhes são acertados diretamente entre os participantes.</p></div>
 </section>`;
}

function discoveryRidesFooter(){
 return `<section class="rides-partner rides-atelier-partner" aria-labelledby="rides-partner-heading">
  <div class="rides-partner-copy"><span class="rides-overline">PARA QUEM JÁ VAI PEGAR A ESTRADA</span><h2 id="rides-partner-heading">Já tem um destino?<br><em>Divida o caminho.</em></h2><p>Apresente a rota que pretende fazer, informe as vagas e facilite o encontro com quem procura uma carona. Sua publicação passa por revisão antes de aparecer na busca.</p>
   <div class="rides-partner-actions"><button type="button" onclick="location.assign('/?anunciar=carona#advertise')">Anunciar minha carona <span aria-hidden="true">↗</span></button><button type="button" class="rides-partner-search" onclick="document.getElementById('discovery-origin')?.focus()">Procurar uma carona</button></div>
  </div><div class="rides-atelier-art" aria-hidden="true"><span class="rides-atelier-art-kicker">O PRÓXIMO CAMINHO</span><span class="rides-atelier-art-route"><span class="rides-atelier-art-dot"></span><span class="rides-atelier-art-stem"></span><span class="rides-atelier-art-dot"></span></span><span class="rides-atelier-art-label">Pode começar com uma conversa.</span></div>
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
  '<p class="rides-card-declared">Informações fornecidas pelo anunciante; confirme antes de combinar.</p></div>'+
  '<div class="discovery-actions rides-card-actions">'+
   '<span class="rides-action-overline">PRÓXIMO PASSO</span><h3 class="rides-action-heading">'+(available?'Gostou deste trajeto?':'Esta saída não está disponível')+'</h3>'+
   '<p class="rides-action-explain">'+(available?'Converse com o anunciante e confirme o encontro, as condições e as vagas.':'Procure outra data ou pesquise um novo trajeto.')+'</p>'+
   (contact&&available?'<a class="rides-card-contact" href="'+esc(contact)+'" target="_blank" rel="noopener noreferrer"'+(canSave?' data-listing-id="'+esc(id)+'" onclick="return discoveryConfirmRideContact(this)"':'')+'>Consultar vagas pelo WhatsApp <span aria-hidden="true">↗</span></a>':'<p class="rides-card-unavailable" role="status">Saída encerrada ou sem vagas disponíveis para consulta.</p>')+
   (canSave?'<button type="button" class="discovery-save" aria-pressed="'+saved+'" onclick="discoveryToggleSaved(\''+id+'\')">'+(saved?'★ Salvo':'☆ Salvar anúncio')+'</button>':'')+
   (saved?'<button type="button" class="discovery-pick" data-id="'+esc(id)+'" aria-pressed="'+compared+'" onclick="discoveryPickForComparison(this.dataset.id)">'+(compared?'✓ Comparando':'⇄ Comparar')+'</button>':'')+
   (share?'<a class="discovery-direct-link" href="'+esc(share)+'" aria-label="Abrir link direto deste anúncio">Ver link do anúncio ↗</a>':'')+
   (share?'<a class="rides-share" href="'+esc('https://wa.me/?text='+encodeURIComponent('Veja esta carona anunciada no TAMÃO: '+share))+'" target="_blank" rel="noopener noreferrer">Compartilhar anúncio ↗</a>':'')+
  '</div>'+discoveryInquiryForm(item,'rides')+discoveryReportForm(item,'rides')+'</article>';
}

function discoveryPage(){
  const kind=discoveryKind();
  if(!kind)return shell('<section><h1>Não encontrado</h1></section>');
  if(kind==='stays')return shell('<section class="section discovery-page tamao-paused-page" role="status">'+
    '<div class="tamao-paused-inner"><span class="eyebrow">MODALIDADE SUSPENSA</span>'+
    '<h1>Hospedagens temporariamente indisponíveis</h1>'+
    '<p>Esta modalidade está suspensa. Não estamos aceitando anúncios nem reservas de hospedagem.</p>'+
    '<button type="button" class="primary" onclick="go(\'home\')">Ver produtos TAMÃO →</button></div></section>');
  const s=discoveryState(kind),v=discoveryVerticals[kind],shortcut=kind==='professionals'?discoveryServiceShortcuts[s.service]:null;
  const savedIds=discoverySavedIds(kind);
  const savedSet=new Set(savedIds);
  const eligible=(s.status==='ready'||s.status==='loading-more')?s.items:[];
  const visible=s.savedOnly?eligible.filter(item=>savedSet.has(item?.id)):eligible;
  const visibleCount=visible.length;
  const displayItems=discoverySortLoaded(kind,visible,s.sortMode);
  const loadedSaved=eligible.filter(item=>savedSet.has(item?.id)).length;
  const content=s.status==='loading'?'<p role="status">Buscando anúncios publicados…</p>':
    s.status==='error'?'<div class="discovery-empty" role="alert"><p>Consulta indisponível no momento. Verifique a conexão e tente novamente.</p><button type="button" onclick="discoveryFetch()">Tentar novamente</button></div>':
    s.status==='ready'&&!visible.length?(kind==='rides'?discoveryRidesEmpty(s):'<div class="discovery-empty"><p>'+(s.savedOnly?'Nenhum anúncio salvo entre os resultados carregados desta busca.':'Ainda não há anúncios publicados para esta busca.')+'</p>'+(s.savedOnly?'<button type="button" onclick="discoveryToggleSavedFilter()">Mostrar todos desta busca</button>':
    '<button type="button" onclick="discoveryClearFilters()">Ver todos os anúncios</button>'+
    (shortcut?'<a class="discovery-owner-cta" href="'+discoveryOwnerSignupLink(s.service)+'">Trabalha com esse serviço? Anuncie no TAMÃO →</a>':
      '<button type="button" onclick="go(\'advertise\')">Anunciar no TAMÃO →</button>'))+'</div>'):
    displayItems.map(item=>discoveryCard(item,kind)).join('');
  const titles={professionals:'Encontre profissionais para o que você precisa',
    rides:'Encontre caronas para sua próxima viagem',
    stays:'Encontre hospedagens para sua próxima viagem'};
  const summaries={professionals:'Descubra quem pode ajudar na sua região. Compare especialidades e converse diretamente com profissionais anunciados.',
    rides:'Compartilhe caminhos e descubra viagens anunciadas. Veja origens, destinos e vagas e converse diretamente com quem oferece a carona.',
    stays:'Explore opções por destino, perfil da hospedagem e número de hóspedes.'};
  const advertiseLabels={professionals:'Anunciar meus serviços',rides:'Oferecer uma carona',
    stays:'Anunciar hospedagem'};
  return shell('<section class="section discovery-page discovery-'+kind+'">'+
    (kind==='professionals'?discoveryProfessionalsHero(shortcut):kind==='rides'?discoveryRidesHero():'<header class="discovery-intro">'+
    '<div class="discovery-intro-copy"><span class="section-kicker">TAMÃO '+v[0].toUpperCase()+'</span>'+
    '<h1>'+esc(shortcut?.title||titles[kind])+'</h1>'+
    '<p>'+esc(shortcut?.summary||summaries[kind])+'</p></div>'+
    (!shortcut?'<button type="button" class="discovery-hero-advertise" onclick="go(\'advertise\')">'+advertiseLabels[kind]+' <span aria-hidden="true">→</span></button>':'')+
    '</header>')+
    (shortcut?'<div class="discovery-onboard-strip"><div><strong>Você trabalha com '+esc(
       s.service==='moto'?'mototáxi':s.service==='carro'?'carro ou táxi':
       s.service==='fretes'?'fretes ou mudanças':'entregas')+'?</strong>'+
       '<span>Mostre seu trabalho para quem precisa desse serviço. Seu anúncio passa por revisão antes da publicação.</span></div>'+
       '<a href="'+discoveryOwnerSignupLink(s.service)+'">Quero anunciar meu serviço →</a></div>':'')+
    (kind==='professionals'?'<div class="pros-search-heading" id="pros-search"><span class="pros-overline">ENCONTRE NA SUA REGIÃO</span><h2>O que você precisa resolver hoje?</h2><p>Busque pela cidade e pela especialidade desejada.</p></div>':kind==='rides'?'<div class="rides-search-panel" id="rides-search"><div class="rides-search-heading"><div><span class="rides-overline">PESQUISE UMA CARONA</span><h2>Encontre um caminho em comum.</h2></div><p>Escolha a partida e o destino. Os demais filtros são opcionais.</p></div>':'')+
    (kind==='rides'?discoveryRidesSearch(s):'<form class="discovery-search" onsubmit="return discoverySearchFromUi(event)" aria-label="Buscar anúncios publicados">'+
    '<label>UF<select id="discovery-uf"><option value="">Todo o Brasil</option>'+
    ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].map(uf=>
    '<option value="'+uf+'"'+(s.state===uf?' selected':'')+'>'+uf+'</option>').join('')+'</select></label>'+
    '<label>Cidade<input id="discovery-city" autocomplete="address-level2" placeholder="Digite a cidade" maxlength="120" value="'+esc(s.city)+'"></label>'+
    (kind==='professionals'?discoveryOccupationQuickOptions()+'<label>Profissão ou especialidade<input id="discovery-occupation" maxlength="100" placeholder="Ex.: eletricista" value="'+esc(s.occupation)+'"></label>':'')+
    (kind==='rides'
      ?'<label>Origem<input id="discovery-origin" maxlength="120" value="'+esc(s.origin)+'" placeholder="Saindo de"></label>'+
       '<label>Destino<input id="discovery-destination" maxlength="120" value="'+esc(s.destination)+'" placeholder="Indo para"></label>'+ 
       '<label>Saída a partir de<input id="discovery-departure-after" type="datetime-local" value="'+esc(s.departureAfter)+'"></label>'+
       '<label>Vagas mínimas<select id="discovery-min-seats"><option value="">Qualquer quantidade</option>'+Array.from({length:8},(_,i)=>'<option value="'+(i+1)+'"'+(String(s.minSeats)===String(i+1)?' selected':'')+'>'+(i+1)+' vaga(s)</option>').join('')+'</select></label>'
      :kind==='stays'?'<label>Hóspedes<select id="discovery-guests"><option value="">Qualquer quantidade</option>'+Array.from({length:80},(_,i)=>'<option value="'+(i+1)+'"'+(String(s.guests)===String(i+1)?' selected':'')+'>'+(i+1)+' hóspede(s)</option>').join('')+'</select></label>'+
       '<label>Tipo de hospedagem<select id="discovery-property-type"><option value="">Todos os tipos</option>'+
       [['hotel','Hotel'],['inn','Pousada'],['holiday_house','Casa de temporada'],['beach_house','Casa de praia'],['apartment','Apartamento'],['cabin','Cabana'],['country_house','Casa de campo'],['other','Outro']].map(([code,label])=>
        '<option value="'+code+'"'+(s.propertyType===code?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
       '<label>Teto de preço (opcional)<select onchange="discoveryQuickPriceCap(this)">'+
        '<option value="">Marcar teto ou informar outro</option>'+
        [100,200,300,500,1000].map(v=>'<option value="'+v+'">Até R$ '+v+'</option>').join('')+
        '</select></label>'+
       '<label>Preço anunciado até (R$)<input id="discovery-max-price" type="number" min="0" max="500000" step="1" placeholder="Opcional" value="'+esc(s.maxPrice)+'"></label>':'')+
    '<button type="submit" class="primary">Pesquisar</button>'+
    '<button type="button" class="secondary" onclick="discoveryClearFilters()">Limpar filtros</button></form>')+
    (kind==='rides'?'</div>'+discoveryRidesTrustBar():'')+
    
    (kind==='professionals'?discoveryProfessionalsCategories(s.service,s.occupation):'')+
    (kind==='professionals'?discoveryProfessionalsAfterSearch():'')+
    (kind==='rides'?discoveryRidesResultsHeading(s):'')+
    (eligible.length||savedIds.length?'<div class="discovery-tools" aria-label="Ferramentas para anúncios publicados">'+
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
    (s.savedNotice?'<p class="discovery-saved-feedback" role="status">'+esc(s.savedNotice)+'</p>':'')+
    (s.compareOpen?discoverySavedComparison(kind,eligible):'')+
    '<p class="tiny muted discovery-disclaimer">Disponibilidade e condições são confirmadas com o anunciante. O TAMÃO não processa pagamentos dessas contratações.</p>'+
    (visibleCount?'<p class="discovery-count" role="status">Exibindo '+visibleCount+
      (s.savedOnly?(visibleCount===1?' anúncio salvo':' anúncios salvos'):(visibleCount===1?' anúncio publicado':' anúncios publicados'))+
      (s.hasMore?' nesta busca. Há mais resultados para carregar.':'.')+'</p>':'')+
    '<div class="discovery-results" aria-live="polite">'+content+'</div>'+
    (s.hasMore?'<button type="button" class="secondary discovery-more" onclick="discoveryLoadMore()"'+(s.status==='loading-more'?' disabled':'')+'>'+(s.status==='loading-more'?'Carregando anúncios…':'Carregar mais anúncios')+'</button>':'')+
    (s.status==='ready'&&s.error?'<p role="alert">Não foi possível trazer mais anúncios. Tente novamente.</p>':'')+
    (kind==='rides'?discoveryRidesAfterSearch():'')+
    (kind==='professionals'?discoveryProfessionalsFooter():kind==='rides'?discoveryRidesFooter():'')+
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
  s.departureAfter=kind==='rides'?String(document.getElementById('discovery-departure-after')?.value||'').trim().slice(0,16):'';
  if(kind==='rides'&&['today','tomorrow'].includes(s.quickDate)){
    const date=new Date();date.setHours(0,0,0,0);if(s.quickDate==='tomorrow')date.setDate(date.getDate()+1);
    const two=n=>String(n).padStart(2,'0');const expected=`${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}T00:00`;
    if(s.departureAfter!==expected)s.quickDate='';
  }
  s.guests=String(document.getElementById('discovery-guests')?.value||'').trim().slice(0,3);
  s.occupation=kind==='professionals'?String(document.getElementById('discovery-occupation')?.value||'').trim().slice(0,100):'';
  if(s.service&&s.occupation!==discoveryServiceShortcuts[s.service]?.occupation){s.service='';discoveryForgetServiceUrl();}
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
 if(kind==='rides')s.advancedOpen=false;
 discoveryFetch();
}
function discoveryLoadMore(){
 const kind=discoveryKind();
 if(kind&&discoveryState(kind).status==='ready'&&discoveryState(kind).hasMore)discoveryFetch(true);
}
async function discoveryFetch(more=false){
  const kind=discoveryKind();
  if(!kind)return;
  const s=discoveryState(kind);
  if(more&&(!s.hasMore||s.status!=='ready'))return;
  const seq=++s.seq,previous=more?s.items.slice():[],offset=more?s.offset:0;
  s.status=more?'loading-more':'loading';
  if(!more){s.items=[];s.offset=0;s.hasMore=false}
  s.error='';render();
  try{
    const sdk=await loadSupabaseBrowser();
    const client=sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      global:{fetch:chamaFetch}
    });
    const shared=Boolean(s.sharedId); // A verified listing link must not inherit past search filters.
    const {data,error}=await client.rpc('discovery_public_search',{
      p_vertical:kind,p_state_code:shared?null:s.state||null,p_city_key:shared?null:discoveryCityKey(s.city)||null,
      p_departure_city:!shared&&kind==='rides'?s.origin||null:null,
      p_destination_city:!shared&&kind==='rides'?s.destination||null:null,
      // datetime-local is in the visitor's timezone; convert to UTC before RPC.
      p_departure_after:!shared&&kind==='rides'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s.departureAfter)&&
        Number.isFinite(Date.parse(s.departureAfter))?new Date(s.departureAfter).toISOString():null,
      p_min_guests:!shared&&kind==='stays'&&/^[1-9][0-9]?$/.test(s.guests)&&Number(s.guests)<=80?Number(s.guests):null,
      p_occupation_query:!shared&&kind==='professionals'&&s.occupation?s.occupation:null,
      p_min_seats:!shared&&kind==='rides'&&/^[1-8]$/.test(s.minSeats)?Number(s.minSeats):null,
      p_property_type:!shared&&kind==='stays'&&['hotel','inn','holiday_house','beach_house','apartment','cabin','country_house','other'].includes(s.propertyType)?s.propertyType:null,
      p_max_price_cents:!shared&&kind==='stays'&&/^(?:0|[1-9][0-9]{0,5})(?:[.][0-9]{1,2})?$/.test(s.maxPrice)&&Number(s.maxPrice)<=500000?Math.round(Number(s.maxPrice)*100):null,
      p_listing_id:s.sharedId||null,
      p_limit:24,p_offset:offset
    });
    if(error)throw error;
    if(seq!==s.seq)return;
    if(!Array.isArray(data))throw new Error('Resposta inválida');
    const rows=data.filter(item=>item&&item.vertical===kind);
    if(more){
      const seen=new Set(previous.map(item=>item.id));
      s.items=[...previous,...rows.filter(item=>!seen.has(item.id))];
    }else s.items=rows;
    s.offset=offset+data.length;
    s.hasMore=data.length===24&&s.offset<500;
    s.status='ready';
  }catch(e){
    if(seq!==s.seq)return;
    s.status=more?'ready':'error';
    if(more)s.items=previous;
    s.error=String(e?.message||'Falha na consulta.');
  }
  if(discoveryKind()===kind)render();
}
function discoveryAfterRender(){
  const kind=discoveryKind();
  if(kind==='stays')return;
  if(kind&&discoveryState(kind).status==='idle'){
    const s=discoveryState(kind);
    s.sharedId=discoverySharedListingId();
    if(kind==='professionals'&&!s.sharedId){
     s.service=discoveryServiceFromUrl();
     if(s.service)s.occupation=discoveryServiceShortcuts[s.service].occupation;
    }
    discoveryFetch();
  }
}
