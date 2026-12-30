import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('js/discovery.js');
assert.doesNotThrow(()=>new vm.Script(source,{filename:'js/discovery.js'}));
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);
let current='professionals',results=[],calls=[],rendered=0;
let requestedDeparture='',profession='Eletricista',minSeats='2',propertyType='inn',maxPrice='300';
const sandbox={
 route:()=>current,shell:s=>s,esc,BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}),
 chamaFetch:async()=>({}),CHAMA_BACKEND:{url:'https://example.test',publishableKey:'test-publishable'},
 render:()=>{rendered++;},
 document:{getElementById:(id)=>({
   'discovery-uf':{value:'SC'},'discovery-city':{value:'Florianópolis'},
   'discovery-departure-after':{value:requestedDeparture},
   'discovery-occupation':{value:profession},
   'discovery-min-seats':{value:minSeats},
   'discovery-property-type':{value:propertyType},
   'discovery-max-price':{value:maxPrice}
 })[id]},
 loadSupabaseBrowser:async()=>({
   createClient:(_url,_key,opts)=>{
     assert.equal(opts.auth.persistSession,false);
     assert.equal(opts.auth.detectSessionInUrl,false);
     return {rpc:async(name,params)=>{calls.push([name,params]);return {data:results,error:null}}};
   }
 }),
 console
};
sandbox.globalThis=sandbox;
vm.runInNewContext(source,sandbox,{filename:'js/discovery.js'});
const title='<svg onload=alert(1)>';
results=[{
 id:'a',vertical:'professionals',title,description:'Trabalho realizado com cuidado',
 city_name:'São Gabriel',state_code:'RS',occupation:'Eletricista',whatsapp_e164:'+555599998888',
 photo_urls:['00000000-0000-0000-0000-000000000011/11111111-1111-1111-1111-111111111111.webp'],
 guests:null,seats_available:null
}];
const ownedPhoto='00000000-0000-0000-0000-000000000011/11111111-1111-1111-1111-111111111111.webp';
assert.match(sandbox.discoveryPublicPhotoUrl(ownedPhoto),
  /\/storage\/v1\/object\/public\/tamao-discovery-photos\//);
assert.equal(sandbox.discoveryPublicPhotoUrl('https://attacker.example/tracker.jpg'),'');
assert.equal(sandbox.discoveryPublicPhotoUrl('../private.pdf'),'');
assert.match(sandbox.discoveryExploreCards(),/onclick="go\('professionals'\)"/);
assert.match(sandbox.discoveryExploreCards(),/onclick="go\('rides'\)"/);
assert.doesNotMatch(sandbox.discoveryExploreCards(),/onclick="go\('stays'\)"/);
const initial=sandbox.discoveryPage();
assert.match(initial,/TAMÃO PROFISSIONAIS/);
assert.match(initial,/id="discovery-city"/);
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(rendered>0,true);
assert.equal(calls.length,1);
assert.equal(calls[0][0],'discovery_public_search');
assert.equal(calls[0][1].p_vertical,'professionals');
assert.equal(calls[0][1].p_limit,24);
const displayed=sandbox.discoveryPage();
assert.match(displayed,/Eletricista/);
assert.doesNotMatch(displayed,/<svg onload/);
assert.match(displayed,/&lt;svg onload=alert\(1\)&gt;/);
assert.match(displayed,/wa\.me\/555599998888/);
assert.doesNotMatch(displayed,/email|owner_id|user_id/i);
sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_state_code,'SC');
assert.equal(calls.at(-1)[1].p_city_key,'florianopolis');
assert.match(sandbox.discoveryPage(),/id="discovery-occupation"/);
assert.equal(calls.at(-1)[1].p_occupation_query,'Eletricista');
assert.equal(calls.at(-1)[1].p_min_seats,null);
assert.equal(calls.at(-1)[1].p_property_type,null);
assert.equal(calls.at(-1)[1].p_max_price_cents,null);
for(const [kind,term] of [['rides','CARONAS']]){
 current=kind;
 results=[];
 sandbox.discoveryAfterRender();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.at(-1)[1].p_vertical,kind);
 const page=sandbox.discoveryPage();
 assert.match(page,new RegExp('TAMÃO '+term));
 assert.match(page,/Ainda não há anúncios publicados para esta busca/);
}
current='stays';
const callsBeforePause=calls.length;
assert.match(sandbox.discoveryPage(),/Hospedagens temporariamente indisponíveis/);
assert.doesNotMatch(sandbox.discoveryPage(),/discovery-search/);
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.length,callsBeforePause,'Paused stays never trigger discovery fetch');
current='rides';
requestedDeparture='2030-03-10T09:30';
assert.match(sandbox.discoveryPage(),/id="discovery-departure-after"/);
sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_departure_after,new Date(requestedDeparture).toISOString(),
 'ride date filter must be sent in UTC, preserving local visitor intent');
assert.equal(calls.at(-1)[1].p_min_guests,null);
assert.match(sandbox.discoveryPage(),/id="discovery-min-seats"/);
assert.equal(calls.at(-1)[1].p_min_seats,2);
assert.equal(calls.at(-1)[1].p_occupation_query,null);
assert.equal(calls.at(-1)[1].p_max_price_cents,null);
current='stays';
requestedDeparture='';
sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_departure_after,null,
 'stays must not inherit ride date filters');
assert.doesNotMatch(sandbox.discoveryPage(),/id="discovery-property-type"/);
assert.doesNotMatch(sandbox.discoveryPage(),/id="discovery-max-price"/);
assert.equal(calls.at(-1)[1].p_property_type,'inn');
assert.equal(calls.at(-1)[1].p_max_price_cents,30000);
assert.equal(calls.at(-1)[1].p_min_seats,null);
assert.equal(calls.at(-1)[1].p_occupation_query,null);
// Invalid and deliberately oversized values never become broad, unintended RPC filters.
minSeats='9';propertyType='other<script>';maxPrice='600000';
current='rides';sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_min_seats,null);
current='stays';sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_property_type,null);
assert.equal(calls.at(-1)[1].p_max_price_cents,null);
// Truthful detail cards from moderated public attributes only.
const professionalCard=sandbox.discoveryCard({
 vertical:'professionals',title:'Eletricista regional',city_name:'São Gabriel',
 state_code:'RS',description:'Atendimento direto e orçamento com profissional.',
 occupation:'Eletricista',service_area:'São Gabriel e entorno',years_experience:12,
 whatsapp_e164:'+555599998888'
},'professionals');
assert.match(professionalCard,/Atende: São Gabriel e entorno/);
assert.match(professionalCard,/12 anos de experiência declarada/);
const rideCard=sandbox.discoveryCard({
 vertical:'rides',title:'Carona região',description:'Saída anunciada',
 departure_city:'São Gabriel',destination_city:'Bagé',seats_available:2,
 departure_at:'2030-07-05T12:00:00Z',proposed_cost_share_cents:3500
},'rides');
assert.match(rideCard,/2 vagas anunciadas/);
assert.match(rideCard,/Contribuição sugerida por vaga: R\$\s?35,00/);
assert.doesNotMatch(rideCard,/Pagamento realizado|Reserva confirmada/);
const stayCard=sandbox.discoveryCard({
 vertical:'stays',title:'Pousada teste',description:'Condições declaradas',
 property_type:'inn',guests:4,bedrooms:2,price_from_brl_cents:28900,
 price_unit:'night',amenities:['Wi-Fi','<img src=x onerror=alert(1)>']
},'stays');
assert.match(stayCard,/Pousada/);
assert.match(stayCard,/2 quartos/);
assert.match(stayCard,/Preço anunciado desde R\$\s?289,00 por noite/);
assert.doesNotMatch(stayCard,/<img src=x onerror/);
assert.match(stayCard,/&lt;img src=x onerror=alert\(1\)&gt;/);
assert.equal(sandbox.discoveryCard({...results[0],vertical:'stays'},'rides'),'');
const publicId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
sandbox.location={origin:'https://tamao.com.br',search:'?listing='+publicId};
const shared=sandbox.discoveryShareLink({id:publicId},'professionals');
assert.equal(shared,'https://tamao.com.br/?listing='+publicId+'#professionals');
assert.equal(sandbox.discoveryShareLink({id:'invalid'},'professionals'),'');
assert.equal(sandbox.discoveryShareLink({id:publicId},'unknown'),'');
assert.match(sandbox.discoveryCard({
 vertical:'professionals',id:publicId,title:'Eletricista publicado',
 description:'Visita comercial',city_name:'São Gabriel',state_code:'RS'
},'professionals'),/Compartilhar anúncio/);
current='rides';
Object.assign(sandbox.discoveryState('rides'),{
 status:'idle',state:'SC',city:'Florianópolis',origin:'Chapecó',
 destination:'Florianópolis',departureAfter:'2030-03-10T09:30',minSeats:'3'
});
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_listing_id,publicId,'deep link must be fetched from approved server search');
assert.equal(calls.at(-1)[1].p_vertical,'rides','shared links never mix modalities');
for(const key of ['p_state_code','p_city_key','p_departure_city','p_destination_city',
 'p_departure_after','p_min_guests','p_occupation_query','p_min_seats','p_property_type','p_max_price_cents']){
 assert.equal(calls.at(-1)[1][key],null,'shared listing cannot inherit unrelated filters: '+key);
}

sandbox.discoverySearchFromUi({preventDefault(){}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_listing_id,null,'manual search must leave shared detail mode');
sandbox.location.search='?listing=<script>'; 
assert.equal(sandbox.discoverySharedListingId(),'','invalid share ids rejected');
// Server pagination is bounded; a duplicate cannot make a second card.
sandbox.location.search='';
current='professionals';
sandbox.discoveryState('professionals').status='idle';
results=Array.from({length:24},(_,i)=>({
 id:'ad-'+i,vertical:'professionals',title:'Profissional publicado '+i,
 description:'Contato declarado',occupation:'Eletricista'
}));
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
assert.match(sandbox.discoveryPage(),/Carregar mais anúncios/);
assert.equal(calls.at(-1)[1].p_offset,0);
results=[
 {id:'ad-23',vertical:'professionals',title:'Anúncio repetido',description:'Mesmo anúncio'},
 {id:'ad-24',vertical:'professionals',title:'Anúncio adicional',description:'Novo resultado'}
];
sandbox.discoveryLoadMore();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(calls.at(-1)[1].p_offset,24);
assert.equal(sandbox.discoveryState('professionals').items.length,25);
assert.doesNotMatch(sandbox.discoveryPage(),/Carregar mais anúncios/);
sandbox.discoveryClearFilters();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(sandbox.discoveryState('professionals').city,'');
assert.equal(sandbox.discoveryState('professionals').occupation,'');
assert.equal(calls.at(-1)[1].p_city_key,null);
assert.equal(calls.at(-1)[1].p_occupation_query,null);
assert.match(sandbox.discoveryPage(),/Limpar filtros/);
results=[];
sandbox.discoveryClearFilters();
await new Promise(resolve=>setImmediate(resolve));
assert.match(sandbox.discoveryPage(),/Anunciar no TAMÃO/);

current='admin';
assert.equal(sandbox.discoveryKind(),'');
const html=read('index.html'),sw=read('sw.js'),boot=read('js/bootstrap.js'),
 home=read('js/customer.js'),css=read('css/discovery.css');
for(const file of ['js/discovery.js','css/discovery.css']){
 assert.ok(!html.includes('./'+file),'discovery must not load on startup');
 assert.ok(!sw.includes("'./"+file+"'"),'discovery must be lazy in PWA cache');
 assert.ok(boot.includes('./'+file),'the lazy loader must reference the asset');
}
for(const kind of ['professionals','rides','stays']){
 assert.ok(boot.includes(kind+":typeof discoveryPage==='function'"),kind+' lazy route missing');
}
assert.match(boot,/discoveryRequestModule/);
assert.match(home,/tamaoDiscoveryEntryHub/);
assert.match(css,/@media\(max-width:760px\)/);
// Responsive gallery uses approved public paths only, with no document identifiers or network extras.
const galleryId='11111111-1111-4111-8111-111111111111';
const imageKey=i=>galleryId+'/'+String(i).padStart(8,'0')+'-2222-4222-8222-222222222222.webp';
const galleryPhotos=Array.from({length:11},(_,i)=>imageKey(i));
const gallery=sandbox.discoveryPublicGallery({
 title:'Casa <b>com fotos</b>',photo_urls:[
  galleryPhotos[0],galleryPhotos[0],'../private-credential.pdf',
  'https://tracking.invalid/collect',...galleryPhotos.slice(1)
 ]
});
assert.match(gallery,/Foto principal de Casa &lt;b&gt;com fotos&lt;\/b&gt;/);
assert.match(gallery,/Ver mais 7 fotos/);
assert.equal((gallery.match(/<img /g)||[]).length,8,'bounded image gallery');
assert.doesNotMatch(gallery,/private-credential|tracking\.invalid|<b>com fotos/);
assert.equal(sandbox.discoveryPublicGallery({photo_urls:['../document.pdf']}),'');
assert.doesNotMatch(sandbox.discoveryPublicGallery({photo_urls:[galleryPhotos[0],galleryPhotos[0]]}),/Ver mais/);
const fullCard=sandbox.discoveryCard({
 vertical:'stays',id:publicId,title:'Pousada central',
 description:'Hospedagem anunciada',city_name:'São Gabriel',state_code:'RS',
 photo_urls:galleryPhotos.slice(0,3),whatsapp_e164:'+555599998888'
},'stays');
assert.match(fullCard,/Ver mais 2 fotos/);
assert.match(fullCard,/Abrir link direto deste anúncio/);
assert.match(fullCard,/https:\/\/tamao\.com\.br\/\?listing=/);
assert.doesNotMatch(fullCard,/owner_id|private\.pdf/);
current='professionals';
const sPublic=sandbox.discoveryState('professionals');
sPublic.status='ready';sPublic.items=[{id:publicId,vertical:'professionals',title:'Anúncio legítimo',description:'Descrição publicável'}];sPublic.hasMore=true;
assert.match(sandbox.discoveryPage(),/Exibindo 1 anúncio publicado nesta busca/);
sPublic.status='error';sPublic.items=[];
assert.match(sandbox.discoveryPage(),/Tentar novamente/);
assert.match(sandbox.discoveryPage(),/onclick="discoveryFetch\(\)"/);
sPublic.status='ready';
assert.match(sandbox.discoveryPage(),/Atualizar anúncios/);
sPublic.occupation='Pintor';
assert.match(sandbox.discoveryPage(),/Ver todos os anúncios/);
sPublic.occupation='';
assert.match(sandbox.discoveryPage(),/Anunciar no TAMÃO/);
for(const marker of ['.discovery-gallery-grid','.discovery-gallery-more','.discovery-direct-link','.discovery-count'])
 assert.ok(css.includes(marker),'Missing gallery/accessibility CSS: '+marker);

// Each vertical's contact message is an inquiry, not a booking or a platform charge.
for(const [kind,cta,keyword] of [
 ['professionals','Pedir orçamento pelo WhatsApp','solicitar um orçamento'],
 ['rides','Consultar vagas pelo WhatsApp','Há vagas disponíveis'],
 ['stays','Consultar datas pelo WhatsApp','consultar datas, preços']
]){
 const entry={vertical:kind,id:publicId,title:'Oferta <teste>',description:'Contato direto',
   city_name:'São Gabriel',state_code:'RS',public_area:'Centro <teste>',
   whatsapp_e164:'+555599998888',
   seats_available:3,departure_at:'2030-07-05T12:00:00Z'};
 const html=sandbox.discoveryCard(entry,kind);
 assert.match(html,new RegExp(cta));
 assert.match(html,/Região: Centro &lt;teste&gt;/);
 assert.doesNotMatch(html,/Região: Centro <teste>|Reserva confirmada|Compra garantida/);
 const href=sandbox.discoveryWhatsApp(entry);
 assert.ok(href.startsWith('https://wa.me/555599998888?text='));
 const message=decodeURIComponent(href.split('?text=')[1]);
 assert.ok(message.includes(keyword));
 assert.ok(!/pagamento confirmado|reserva realizada/i.test(message));
}
assert.equal(sandbox.discoveryWhatsApp({vertical:'stays',whatsapp_e164:'javascript:alert(1)'}),'');

// Contact requests contain only prospective intent, not reservations or billing.
const rideInquiry=sandbox.discoveryInquiryForm({
 title:'Carona São Gabriel',whatsapp_e164:'+555599998888',seats_available:3,
 departure_at:'2030-07-05T12:00:00Z'
},'rides');
const stayInquiry=sandbox.discoveryInquiryForm({
 title:'Casa para férias',whatsapp_e164:'+555599998888',guests:6
},'stays');
assert.match(rideInquiry,/Quantas vagas deseja consultar/);
assert.match(stayInquiry,/Entrada desejada/);
assert.match(stayInquiry,/Saída desejada/);
assert.match(stayInquiry,/Hóspedes/);
assert.doesNotMatch(rideInquiry+stayInquiry,/Reserva confirmada|Pagar no TAMÃO/);
assert.equal(sandbox.discoveryInquiryForm({whatsapp_e164:'bad',seats_available:1},'rides'),'');
assert.equal(sandbox.discoveryInquiryForm({whatsapp_e164:'+555599998888',seats_available:0},'rides'),'');
const professionalInquiry=sandbox.discoveryInquiryForm({
 title:'Eletricista regional',whatsapp_e164:'+555599998888'
},'professionals');
assert.match(professionalInquiry,/Pedir orçamento com detalhes/);
assert.match(professionalInquiry,/Qual serviço você precisa/);
assert.match(professionalInquiry,/Dia desejado \(opcional\)/);
assert.match(professionalInquiry,/name="service" required minlength="10" maxlength="500"/);
assert.doesNotMatch(professionalInquiry,/Reserva confirmada|Pagar no TAMÃO/);
assert.equal(sandbox.discoveryInquiryForm({whatsapp_e164:'not-phone'},'professionals'),'');
function makeInquiry(kind,values,max=3,mode=''){
 // The visitor can only submit a form tied to a listing returned by the
 // current public search. Build the complete verified result fixture.
 current=kind;
 const listing={id:publicId,vertical:kind,title:'Anúncio exemplo',
  whatsapp_e164:'+555599998888',seats_available:max,guests:max,
  departure_at:'2030-07-05T12:00:00Z',
  occupation:mode==='carro'?'Motorista de carro / táxi':'Mototáxi'};
 Object.assign(sandbox.discoveryState(kind),{status:'ready',items:[listing]});
 const feedback={textContent:''};
 const box={dataset:{listingId:publicId,phone:'+555599998888',kind,service:mode,title:'Anúncio exemplo',
 departure:'2030-07-05T12:00:00Z',max:String(max)},
 querySelector:sel=>sel==='.discovery-inquiry-feedback'?feedback:
  Object.hasOwn(values,(sel.match(/\[name="([^"]+)"\]/)||[])[1])?
    {value:values[(sel.match(/\[name="([^"]+)"\]/)||[])[1]]}:null};
 const anchor={href:'#',closest:sel=>sel==='.discovery-inquiry'?box:null};
 return {ok:sandbox.discoveryPrepareInquiry(anchor),link:anchor.href,feedback:feedback.textContent};
}
let inquiry=makeInquiry('professionals',{service:'Preciso instalar tomadas na sala',preferred_day:'2030-08-10'},0);
assert.equal(inquiry.ok,true);
assert.match(decodeURIComponent(inquiry.link),/solicitar um orçamento/);
assert.match(decodeURIComponent(inquiry.link),/instalar tomadas na sala/);
assert.match(decodeURIComponent(inquiry.link),/Dia desejado: 10\/08\/2030/);
assert.doesNotMatch(decodeURIComponent(inquiry.link),/Reserva confirmada|Pagamento efetuado/);
inquiry=makeInquiry('professionals',{service:'curto',preferred_day:''},0);
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/10 a 500 caracteres/);
assert.equal(inquiry.link,'#');
inquiry=makeInquiry('professionals',{service:'Descrição válida de reparos',preferred_day:'2030-02-30'},0);
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/data válida/);
inquiry=makeInquiry('professionals',{service:'A'.repeat(501),preferred_day:''},0);
assert.equal(inquiry.ok,false);
assert.equal(inquiry.link,'#');
inquiry=makeInquiry('professionals',{service:'Trocar chuveiro e revisar instalação',preferred_day:''},0);
assert.equal(inquiry.ok,true,'service inquiry must work without an optional date');
assert.doesNotMatch(decodeURIComponent(inquiry.link),/Dia desejado:/);
// Direct motorbike/car/freight/last-mile inquiries use approximate regions;
 // never create an order, claim confirmed availability or send a charge.
for(const [mode,description] of [
 ['moto','uma corrida de moto'],['carro','uma corrida de carro'],
 ['fretes','um frete'],['entregas','uma entrega']
]){
 const s=sandbox.discoveryState('professionals');
 s.service=mode;
 const html=sandbox.discoveryInquiryForm({
   title:'Prestador de mobilidade',whatsapp_e164:'+555599998888',
   occupation:mode==='moto'?'Mototáxi':mode==='carro'?'Motorista de carro / táxi':'Entregador'
 },'professionals');
 assert.match(html,/name="origin" required/);
 assert.match(html,/name="destination" required/);
 assert.match(html,new RegExp('data-service="'+mode+'"'));
 assert.doesNotMatch(html,/Reserva confirmada|Pagar no TAMÃO/);
 inquiry=makeInquiry('professionals',{
   origin:'Centro',destination:'Bairro São Jorge',
   service:'Vou com bagagem pequena',preferred_day:'2030-08-10'
 },0,mode);
 assert.equal(inquiry.ok,true);
 const query=decodeURIComponent(inquiry.link);
 assert.match(query,new RegExp(description));
 assert.match(query,/Origem aproximada: Centro/);
 assert.match(query,/Destino aproximado: Bairro São Jorge/, 'Portuguese accented area names must survive normalization');
 assert.match(query,/Destino aproximado: Bairro São Jorge/);
 assert.match(query,/Dia desejado: 10\/08\/2030/);
 assert.doesNotMatch(query,/Pagamento efetuado|Reserva confirmada/);
 inquiry=makeInquiry('professionals',{origin:'',destination:'Centro',service:''},0,mode);
 assert.equal(inquiry.ok,false);
 assert.match(inquiry.feedback,/origem e destino aproximados/);
 assert.equal(inquiry.link,'#');
}
sandbox.discoveryState('professionals').service='';
inquiry=makeInquiry('professionals',{
 origin:'Centro',destination:'Bairro <script>',service:'A'.repeat(351)
},0,'moto');
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/Detalhes excedem 350/);
inquiry=makeInquiry('professionals',{origin:'Centro',destination:'Bairro',service:'Pedido normal 1234'},0,'not-allowed');
assert.equal(inquiry.ok,true);
assert.doesNotMatch(decodeURIComponent(inquiry.link),/corrida de moto/);
inquiry=makeInquiry('rides',{seats:'2'},3);
assert.equal(inquiry.ok,true);
assert.match(decodeURIComponent(inquiry.link),/consultar 2 vagas/);
assert.doesNotMatch(decodeURIComponent(inquiry.link),/Reserva confirmada|Pagamento efetuado/);
inquiry=makeInquiry('rides',{seats:'4'},3);
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/quantidade de vagas válida/);
assert.equal(inquiry.link,'#');
inquiry=makeInquiry('stays',{checkin:'2030-08-10',checkout:'2030-08-14',guests:'3'},6);
assert.equal(inquiry.ok,true);
assert.match(decodeURIComponent(inquiry.link),/2030-08-10 a 2030-08-14 para 3 hóspedes/);
inquiry=makeInquiry('stays',{checkin:'2030-08-15',checkout:'2030-08-14',guests:'2'},6);
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/saída após a entrada/);
inquiry=makeInquiry('stays',{checkin:'2030-08-10',checkout:'2030-08-14',guests:'10'},6);
assert.equal(inquiry.ok,false);
assert.match(inquiry.feedback,/hóspedes válida/);
for(const rule of ['.discovery-inquiry-fields','.discovery-inquiry summary','.discovery-inquiry-fields textarea'])
 assert.ok(css.includes(rule),'Missing inquiry styles '+rule);

// Private report UX remains tied to a published result returned by the RPC.
current='professionals';
sandbox.discoveryState('professionals').status='ready';
sandbox.discoveryState('professionals').items=[
 {id:publicId,vertical:'professionals',title:'Profissional publicado',description:'Serviço local'}];
assert.match(sandbox.discoveryReportForm({id:publicId,vertical:'professionals'},'professionals'),/Enviar denúncia/);
assert.match(sandbox.discoveryReportForm({id:publicId,vertical:'professionals'},'professionals'),/href="#advertise"/);
assert.equal(sandbox.discoveryReportForm({id:'bad',vertical:'professionals'},'professionals'),'');
assert.match(sandbox.discoveryCard({
 id:publicId,vertical:'professionals',title:'Profissional publicado',
 description:'Informações públicas',city_name:'São Gabriel',state_code:'RS'
},'professionals'),/Informar problema com este anúncio/);
const fields={
 reason:{value:'incorrect_information'},
 details:{value:'O anúncio informa uma condição incorreta'},
 feedback:{textContent:''},button:{disabled:false}
};
const reportForm={
 dataset:{listingId:publicId},
 querySelector(selector){
   return selector==='[name="reason"]'?fields.reason:
     selector==='[name="details"]'?fields.details:
     selector==='.discovery-report-feedback'?fields.feedback:
     selector==='button[type="submit"]'?fields.button:null;
 }
};
let signedIn=true,reportError=false,reportCalls=[];
sandbox.loadSupabaseBrowser=async()=>({createClient:(_u,_k,opts)=>{
 assert.equal(opts.auth.persistSession,true);
 assert.equal(opts.auth.detectSessionInUrl,false);
 assert.equal(opts.auth.storageKey,'tamao-discovery-auth');
 return {
  auth:{getUser:async()=>({data:{user:signedIn?{id:'verified-actor'}:null},error:null})},
  rpc:async(name,args)=>{reportCalls.push([name,args]);return reportError?
   {data:null,error:{message:'DISCONNECTED'}}:{data:17,error:null};}
 };
}});
await sandbox.discoverySubmitReport({preventDefault(){},currentTarget:reportForm});
assert.equal(reportCalls.length,1);
assert.equal(reportCalls[0][0],'discovery_submit_report');
assert.equal(reportCalls[0][1].p_listing_id,publicId);
assert.match(fields.feedback.textContent,/protocolo 17/);
assert.equal(fields.button.disabled,false);
assert.equal(fields.details.value,'');
fields.details.value='Outro problema para acompanhamento';
signedIn=false;
await sandbox.discoverySubmitReport({preventDefault(){},currentTarget:reportForm});
assert.equal(reportCalls.length,1,'no auth means no report RPC');
assert.match(fields.feedback.textContent,/Entre em sua conta/);
signedIn=true;reportError=true;
await sandbox.discoverySubmitReport({preventDefault(){},currentTarget:reportForm});
assert.doesNotMatch(fields.feedback.textContent,/protocolo/);
assert.match(fields.feedback.textContent,/Não foi possível registrar/);
reportForm.dataset.listingId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
await sandbox.discoverySubmitReport({preventDefault(){},currentTarget:reportForm});
assert.equal(reportCalls.length,2,'unlisted UUID must not be reported by the client');
// Moto/carro open their own dashboard; dispatch still needs a verified listing.
// Fretes and entregas remain in moderated professional discovery.
const mobility=read('js/customer.js');
for(const key of ['moto','carro'])
 assert.ok(mobility.includes('/?modalidade='+key+'#mobility'));
for(const key of ['fretes','entregas'])
 assert.ok(mobility.includes('/?servico='+key+'#professionals'));
assert.ok(mobility.includes('/#rides'));
assert.ok(read('css/components.css').includes('.intent-grid'));
assert.ok(read('css/discovery.css').includes('.discovery-service-links'));
sandbox.URLSearchParams=URLSearchParams;
sandbox.URL=URL;
sandbox.loadSupabaseBrowser=async()=>({createClient:()=>({
 rpc:async(name,args)=>{calls.push([name,args]);return {data:[],error:null};}
})});
current='professionals';
for(const [service,occupation] of [
 ['moto','Mototáxi'],['carro','Motorista'],['fretes','Frete'],['entregas','Entregador']
]){
 const s=sandbox.discoveryState('professionals');
 s.status='idle';s.occupation='';s.service='';s.sharedId='';
 sandbox.location={search:'?servico='+service,hash:'#professionals',
  href:'https://tamao.com.br/?servico='+service+'#professionals'};
 sandbox.discoveryAfterRender();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.service,service);
 assert.equal(s.occupation,occupation);
 assert.equal(calls.at(-1)[0],'discovery_public_search');
 assert.equal(calls.at(-1)[1].p_occupation_query,occupation);
 assert.equal(calls.at(-1)[1].p_vertical,'professionals');
 assert.match(sandbox.discoveryPage(),/aria-current="page"/);
 assert.match(sandbox.discoveryPage(),new RegExp('/\\?anunciar='+service+'#advertise'));
 assert.match(sandbox.discoveryPage(),/Quero anunciar meu serviço/);
 assert.equal(sandbox.discoveryOwnerSignupLink(service),'/?anunciar='+service+'#advertise');
}
const serviceState=sandbox.discoveryState('professionals');
sandbox.location={search:'?servico=admin',hash:'#professionals',
 href:'https://tamao.com.br/?servico=admin#professionals'};
serviceState.status='idle';serviceState.service='';serviceState.occupation='';
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(serviceState.service,'');
assert.equal(sandbox.discoveryOwnerSignupLink('admin'),' /#advertise'.trim());
assert.equal(calls.at(-1)[1].p_occupation_query,null);
sandbox.location={search:'?servico=moto',hash:'#professionals',
 href:'https://tamao.com.br/?servico=moto#professionals'};
serviceState.status='idle';
sandbox.discoveryAfterRender();
await new Promise(resolve=>setImmediate(resolve));
sandbox.history={replaceState(_s,_t,url){
 sandbox.location.href='https://tamao.com.br'+url;
 sandbox.location.search=new URL(sandbox.location.href).search;
}};
sandbox.discoveryClearFilters();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(serviceState.service,'');
assert.equal(serviceState.occupation,'');
assert.equal(calls.at(-1)[1].p_occupation_query,null);
assert.equal(sandbox.location.search,'');
assert.equal(sandbox.discoveryServiceFromUrl(),'');
// The directory and both lazy modules must agree on public occupation keys.
vm.runInNewContext(read('scripts/home-navigation.js'),sandbox,{filename:'home-navigation.js'});
const trades=sandbox.tamaoLocalTrades;
assert(trades.length>=30);
assert.equal(new Set(trades.map(t=>t.key)).size,trades.length);
assert.equal(sandbox.tamaoTradeForTerm('instalacao eletrica').key,'eletricista');
assert.equal(sandbox.tamaoTradeForTerm('conserto de geladeira').key,'tecnico-em-refrigeracao');
for(const trade of trades){
 assert.match(trade.key,/^[a-z]+(?:-[a-z]+)*$/);
 for(const term of trade.terms)assert.equal(sandbox.tamaoTradeForTerm(term),trade);
 assert.equal(sandbox.discoveryOwnerSignupLink(trade.key),'/?anunciar='+trade.key+'#advertise');
 assert(trade.name.toLowerCase().includes(trade.query.toLowerCase()));
}
assert.equal(sandbox.discoveryOwnerSignupLink('constructor'),'/#advertise');
const startProfessionalSearch=async (search,origin)=>{
 current='home';sandbox.discoveryAfterRender();current='professionals';
 sandbox.homeMarketRegion=()=>({city:'São Gabriel',state:'RS',origin});
 sandbox.location={search,hash:'#professionals',href:'https://tamao.com.br/'+search+'#professionals'};
 Object.assign(serviceState,{status:'idle',service:'',sharedId:'',occupation:'',city:'',state:''});
 sandbox.discoveryAfterRender();await new Promise(resolve=>setImmediate(resolve));
 return calls.at(-1)[1];
};
for(const origin of ['chosen','confirmed','showcase']){
 const params=await startProfessionalSearch('?servico=eletricista',origin);
 assert.equal(params.p_occupation_query,'Eletricista');
 assert.equal(params.p_city_key,origin==='showcase'?null:'sao-gabriel');
 assert.equal(params.p_state_code,origin==='showcase'?null:'RS');
 assert.equal(serviceState.service,'','A trade is not a transport mode');
 const markup=sandbox.discoveryPage();
 assert.match(markup,/href="\/\?anunciar=eletricista#advertise"/);
 assert.equal((markup.match(/#advertise"/g)||[]).length,1);
 assert(markup.indexOf('id="pros-search"')<markup.indexOf('class="discovery-results"'));
 assert(markup.indexOf('class="discovery-results"')<markup.indexOf('class="pros-agenda"'));
 assert.doesNotMatch(markup,/images\.unsplash\.com|class="pros-how"/);
}
await startProfessionalSearch('?servico=eletricista&utm_source=test','chosen');
for(const uf of ['RS',null]){
 sandbox.discoveryProfessionalsNearby();await new Promise(resolve=>setImmediate(resolve));
 const params=calls.at(-1)[1];
 assert.equal(params.p_city_key,null);
 assert.equal(params.p_state_code,uf);
 assert.equal(params.p_occupation_query,'Eletricista');
}
const sharedProfession=await startProfessionalSearch('?servico=pintor&listing='+publicId+'&ref=abc','confirmed');
assert.equal(sharedProfession.p_listing_id,publicId);
assert.equal(sharedProfession.p_city_key,null);
assert.equal(sharedProfession.p_occupation_query,null);
sandbox.discoveryClearFilters();await new Promise(resolve=>setImmediate(resolve));
assert.equal(sandbox.location.search,'?ref=abc');
assert.equal(calls.at(-1)[1].p_listing_id,null);
assert.equal((await startProfessionalSearch('?servico=__proto__','showcase')).p_occupation_query,null);
for(const selector of ['.discovery-report','.discovery-report-feedback','.discovery-report button'])
 assert.ok(css.includes(selector),'Missing complaint UI CSS '+selector);

console.log('PASS: 3 browse routes, RLS query, safe HTML/WhatsApp, location filters and PWA assets.');

// Real bootstrap route loaders: isolated VM, deterministic timers and no network.
const routeBoot=read('js/bootstrap.js');
const routeLoaderStart=routeBoot.indexOf('function tamaoAppendPublicRouteScript(');
const routeLoaderEnd=routeBoot.indexOf('/* Page styles load on demand. */',routeLoaderStart);
assert.ok(routeLoaderStart>=0&&routeLoaderEnd>routeLoaderStart);
for(const [page,request,retry,loading,exportName,asset] of [
 ['professionals','discoveryRequestModule','retryDiscoveryModule','discoveryLoadingPage','discoveryPage','discovery.js'],
 ['rides','discoveryRequestModule','retryDiscoveryModule','discoveryLoadingPage','discoveryPage','discovery.js'],
 ['mobility','mobilityRequestModule','mobilityRetryModule','mobilityLoadingPage','mobilityPage','mobility.js'],
 ['advertise','discoveryOwnerRequestModule','retryDiscoveryOwnerModule','discoveryOwnerLoadingPage','discoveryOwnerPage','discovery-owner.js']
]){
 let sequence=0,paint=0,currentPage=page,admin=true,partner=false,throwInsert=false;
 const timers=new Map(),scripts=[],links=[];
 const ctx=vm.createContext({URL,URLSearchParams,location:{href:'https://tamao.com.br/#'+page,search:''},
  route:()=>currentPage,shell:s=>s,esc,render:()=>paint++,
  adminPortalRequested:()=>admin,merchantPortalRequested:()=>partner,
  setTimeout:(fn,ms)=>{assert.equal(ms,20000);timers.set(++sequence,fn);return sequence;},
  clearTimeout:id=>timers.delete(id),
  document:{querySelector:s=>s.startsWith('script')?{src:'https://tamao.com.br/js/bootstrap.js?v=abc123'}:links[0]||null,
   createElement:tag=>({tag,remove(){this.removed=true;}}),
   head:{appendChild:node=>{if(node.tag==='link'){links.push(node);return;}
    if(throwInsert)throw new Error('insertion failure');scripts.push(node);}}}});
 vm.runInContext('let discoveryModuleRequested=false,discoveryModuleError=false;\n'+routeBoot.slice(routeLoaderStart,routeLoaderEnd),ctx);
 ctx[request]();assert.equal(scripts.length,0,'admin must not fetch customer modules');
 admin=false;partner=true;ctx[request]();assert.equal(scripts.length,0,'partner must not fetch customer modules');
 partner=false;ctx[request]();ctx[request]();ctx[retry]();
 assert.equal(scripts.length,1,'duplicate request and retry while loading must do nothing');
 assert.equal(scripts[0].src,'./js/'+asset+'?v=abc123');
 assert.equal(timers.size,1);
 [...timers.values()][0]();
 assert.equal(timers.size,0);
 assert.equal(scripts[0].removed,true);
 assert.match(ctx[loading](),/Tentar novamente/);
 ctx[request]();assert.equal(scripts.length,1,'no automatic retry');
 ctx[retry]();ctx[retry]();assert.equal(scripts.length,2);
 const previousPaint=paint;
 scripts[0].onerror();scripts[0].onload();
 assert.equal(paint,previousPaint,'stale callbacks must not settle newer attempt');
 assert.equal(timers.size,1);
 scripts[1].onload();assert.match(ctx[loading](),/Tentar novamente/,'missing export must expose recovery');
 assert.equal(timers.size,0);
 throwInsert=true;ctx[retry]();assert.equal(timers.size,0);
 assert.match(ctx[loading](),/Tentar novamente/,'insertion failure must be recoverable');
 throwInsert=false;ctx[retry]();assert.equal(scripts.length,3);
 ctx[exportName]=()=>'<main>Loaded</main>';
 scripts[2].onload();assert.equal(timers.size,0);
 ctx[request]();assert.equal(scripts.length,3,'successful export is reused');
}
console.log('PASS: bounded public route downloads, exact asset version, stale callback isolation and retry recovery.');

// Editorial fallback must stay usable after a failed optional download.
const editorialFrom=routeBoot.indexOf('// Editorial upgrades are optional');
const editorialTo=routeBoot.indexOf('let renderLock=false;',editorialFrom);
const scriptHelperFrom=routeBoot.indexOf('function tamaoAppendPublicRouteScript(');
const scriptHelperTo=routeBoot.indexOf('// V1.971',scriptHelperFrom);
assert.ok(editorialFrom>0&&editorialTo>editorialFrom&&scriptHelperTo>scriptHelperFrom);
for(const page of ['learn','earn']){
 let active=page,admin=true,partner=false,seq=0,paints=0;
 const tags=[],links=[],queued=[],timers=new Map();
 const ctx=vm.createContext({route:()=>active,adminPortalRequested:()=>admin,merchantPortalRequested:()=>partner,
  render:()=>paints++,queueMicrotask:fn=>queued.push(fn),
  setTimeout:(fn,ms)=>{assert.equal(ms,20000);timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),
  document:{querySelector:s=>s.startsWith('script')?{src:'https://tamao.com.br/js/bootstrap.js?v=test-sha'}:links.find(x=>!x.removed)||null,
    createElement:type=>({type,setAttribute(){},remove(){this.removed=true}}),
    head:{appendChild:t=>(t.type==='link'?links:tags).push(t)}}});
 vm.runInContext(routeBoot.slice(scriptHelperFrom,scriptHelperTo)+routeBoot.slice(editorialFrom,editorialTo),ctx);
 ctx.tamaoEditorialRequest(page);assert.equal(tags.length,0);
 admin=false;partner=true;ctx.tamaoEditorialRequest(page);assert.equal(tags.length,0);
 partner=false;ctx.tamaoEditorialRequest(page);ctx.tamaoEditorialRequest(page);
 assert.equal(tags.length,1);assert.equal(tags[0].src,'./js/'+page+'-premium.js?v=test-sha');
 assert.equal(links.length,1);
 [...timers.values()][0]();assert.equal(timers.size,0);assert.equal(tags[0].removed,true);
 assert.match(ctx.tamaoEditorialRecovery(page),/Tentar novamente/);
 ctx.tamaoEditorialRequest(page);assert.equal(tags.length,1);
 queued.shift()();
 ctx.tamaoRetryEditorialPremium(page);ctx.tamaoRetryEditorialPremium(page);assert.equal(tags.length,2);
 tags[0].onload();tags[0].onerror();assert.equal(timers.size,1);
 tags[1].onload();assert.match(ctx.tamaoEditorialRecovery(page),/Tentar novamente/);
 ctx.tamaoRetryEditorialPremium(page);assert.equal(tags.length,3);
 ctx[page+'PremiumPage']=()=>'<main>Complete</main>';
 active='home';const before=paints;tags[2].onload();assert.equal(paints,before);
 active=page;ctx.tamaoEditorialRequest(page);assert.equal(tags.length,3);
 assert.equal(ctx.tamaoEditorialRecovery(page),'');
}
console.log('PASS: editorial premium download timeout, explicit retry, route and role isolation.');

// A passenger's calendar day ends at the next local midnight. The public
// service pages by publication, so an entire page can be outside the day.
{
 const inputs={'discovery-departure-after':{value:''}};
 const requests=[];
 let rows=[],blocked=false;
 const ctx=vm.createContext({...sandbox,location:{search:''},route:()=> 'rides',
   document:{getElementById:id=>inputs[id]},render:()=>{},
   loadSupabaseBrowser:async()=>({createClient:()=>({rpc:async(name,params)=>{
     assert.equal(name,'discovery_public_search');
     requests.push(params);
     if(blocked&&params.p_offset)return {error:new Error('test')};
     return {data:rows.slice(params.p_offset,params.p_offset+params.p_limit)};
   }})})
 });
 ctx.globalThis=ctx;
 vm.runInContext(source,ctx);
 const home=read('scripts/home-navigation.js');
 vm.runInContext(home.replace(/\}\)\(\);\s*$/, 'globalThis.lookup=q=>participation(q,destinations.map(d=>entry(...d)))?.[0];})();'),ctx);
 for(const [text,path] of [
   ['quero um táxi','/?servico=carro#professionals'],['contratar frete','/?servico=fretes#professionals'],
   ['procuro motoboy','/?servico=entregas#professionals'],['corrida de moto','/?servico=moto#professionals'],
   ['faço entregas','/?anunciar=entregas#advertise'],['ofereço carona','/?anunciar=carona#advertise'],
   ['meus anúncios','/?anunciar=meus-anuncios#advertise'],['status do meu anúncio','/?anunciar=meus-anuncios#advertise'],
   ['minhas caronas','/?anunciar=meus-anuncios#advertise'],['atualizar vagas da carona','/?anunciar=meus-anuncios#advertise'],
   ['minhas campanhas','/#sponsors'],['carona para o trabalho','/#rides'],['carona de Rua 123 para casa','/#rides']
 ])assert.equal(ctx.lookup(text).url,path,text);
 ctx.go=kind=>assert.equal(kind,'rides');
 ctx.lookup('carona de São Gabriel para Santa Maria amanhã').action();
 const start=new Date(ctx.discoveryRidesMidnight('tomorrow')),end=new Date(start);
 end.setDate(start.getDate()+1);
 const ride=(id,time)=>({vertical:'rides',id,departure_at:new Date(time).toISOString()});
 const other=Array.from({length:50},(_,i)=>ride('other'+i,end));
 rows=[...other,ride('early',+start-1),ride('first',start),ride('first',start),
   ride('last',+end-1),ride('later',end),{vertical:'rides',id:'bad',departure_at:'invalid'}];
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 ctx.discoveryAfterRender();await tick();
 const state=ctx.discoveryState('rides');
 assert.equal(ctx.tamaoRideSearch,undefined);
 assert.equal(requests[0].p_departure_city,'São Gabriel');
 assert.equal(requests[0].p_destination_city,'Santa Maria');
 assert.equal(requests[0].p_departure_after,start.toISOString());
 assert.deepEqual(requests.map(p=>p.p_offset),[0,50]);
 assert.deepEqual(Array.from(state.items,r=>r.id),['first','last']);
 assert.equal(state.offset,rows.length);
 assert.equal(state.hasMore,false);
 rows=[ride('1',start),...other.slice(1),...other,ride('1',start),ride('2',start)];
 await ctx.discoveryFetch();
 assert.equal(state.hasMore,true);
 blocked=true;await ctx.discoveryFetch(true);
 assert.equal(state.offset,50);
 assert.equal(state.hasMore,true);
 assert.equal(state.items.length,1);
 blocked=false;await ctx.discoveryFetch(true);
 assert.deepEqual(requests.slice(-2).map(p=>p.p_offset),[50,100]);
 assert.deepEqual(Array.from(state.items,r=>r.id),['1','2']);
 rows=Array(10).fill(other).flat();
 await ctx.discoveryFetch();
 assert.equal(state.offset,500);assert.equal(state.hasMore,false);
 assert.match(ctx.discoveryPage(),/limite de 500/);
 assert.doesNotMatch(ctx.discoveryPage(),/Ainda não há anúncios/);
 rows=[ride('next',end)];
 state.savedOnly=true;
 ctx.discoveryRidesQuickDate('any');await tick();
 assert.equal(requests.at(-1).p_departure_after,null);
 assert.equal(state.savedOnly,false);
 assert.equal(state.dayLimited,false);
 assert.equal(state.items.length,1);
 inputs['discovery-departure-after'].value=ctx.discoveryRidesMidnight('today').slice(0,11)+'09:30';
 ctx.discoverySearchFromUi();await tick();
 assert.equal(state.items.length,1,'a custom starting time stays open-ended');
 assert.equal(requests.at(-1).p_limit,24);
}
console.log('PASS: Home transport, calendar boundaries, raw pagination, retry, limits and reset.');

// A city entered in the Home search is a one-shot filter, not a change to the delivery area.
{
 const storage=new Map(),events={},requests=[];
 const goTo=url=>Object.assign(ctx.location,{href:url,search:new URL(url).search,hash:'#professionals'});
 const location={origin:'https://tamao.com.br'},phone='+5555999991111';
 const item={vertical:'professionals',id:publicId,title:'Atendimento residencial',occupation:'Eletricista',whatsapp_e164:phone};
 let response={data:[item]};
 const ctx=vm.createContext({
  console,URL,URLSearchParams,location,esc,shell:s=>s,render:()=>{},route:()=> 'professionals',
  history:{pushState(data,_,url){this.state=data;goTo(url)}},
  addEventListener:(type,handler)=>{events[type]=handler},
  sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  document:{getElementById:()=>null},CHAMA_BACKEND:sandbox.CHAMA_BACKEND,chamaFetch:sandbox.chamaFetch,
  loadSupabaseBrowser:async()=>({createClient:(_url,_key,options)=>{
   assert.equal(options.auth.persistSession,false);
   return {rpc:async(name,params)=>{
    assert.equal(name,'discovery_public_search');
    requests.push(params);return response;
   }};
  }})
 });
 vm.runInContext(source,ctx);
 vm.runInContext(read('scripts/home-navigation.js').replace(/\}\)\(\);\s*$/,
  'globalThis.lookup=q=>participation(q,destinations.map(d=>entry(...d)))?.[0];})();'),ctx);
 for(const trade of ctx.tamaoLocalTrades){
  const result=ctx.lookup(trade.name+' em São Gabriel/RS');
  assert.equal(result.url,'/?servico='+trade.key+'#professionals');
  result.action({ctrlKey:true});assert.equal(storage.size,0);
  result.action({});goTo(location.origin+result.url);
  assert.deepEqual({...ctx.discoveryAgendaRegion()},{city:'São Gabriel',state:'RS'});
  assert.equal(storage.size,0);
 }
 assert.equal(ctx.lookup('técnico em refrigeração').url,'/?servico=tecnico-em-refrigeracao#professionals');
 for(const term of ['eletricista em casa','eletricista em Rua Nova, 30','eletricista em 97300-000','eletricista em <teste>'])
  assert.equal(ctx.lookup(term)?.action||null,null);
 const result=ctx.lookup('procuro eletricista em Santa Maria - RS');
 result.action({});const url=location.origin+result.url.replace('?','?ref=LOCALTEST&');
 goTo(url);ctx.discoveryAfterRender();
 const tick=()=>new Promise(resolve=>setImmediate(resolve));await tick();
 assert.equal(requests[0].p_city_key,'santa-maria');assert.equal(requests[0].p_state_code,'RS');
 assert.equal(requests[0].p_occupation_query,'Eletricista');
 const s=ctx.discoveryState('professionals'),search=s.searchId;
 s.hasMore=true;response={data:[]};await ctx.discoveryFetch(true);
 assert.equal(s.searchId,search,'pagination retains the current input scope');
 assert.equal(s.items.length,1);
 // An open inquiry follows the listing, not its visual position, and cannot be reused for a new phone.
 const article={dataset:{search:String(search),professional:publicId},contains:()=>false};
 const old={open:true,dataset:{phone,service:''},classList:{contains:c=>c==='discovery-inquiry'},querySelector:()=>null};
 let restored=0,recipient=phone;
 const next={dataset:{get phone(){return recipient},service:''},replaceWith(node){assert.equal(node,old);restored++}};
 article.querySelectorAll=()=>[old];
 article.querySelector=selector=>selector==='h2'?{textContent:item.title}:selector==='.discovery-inquiry'?next:null;
 ctx.document.querySelectorAll=()=>[article];
 ctx.discoveryCaptureProfessionals(s);ctx.discoveryRestoreProfessionals(s);
 assert.equal(restored,1);
 ctx.discoveryCaptureProfessionals(s);recipient='+5555999992222';ctx.discoveryRestoreProfessionals(s);
 assert.equal(restored,1);
 ctx.document.querySelectorAll=()=>[];
 const feedback={textContent:''},preview={textContent:''};
 const input={value:'Gostaria de consertar uma tomada.'};
 const box={dataset:{phone,kind:'professionals',title:item.title,max:'0',listingId:publicId},
  querySelector:key=>({a:send,'.pros-message':preview,'.discovery-inquiry-feedback':feedback,
   '[name="service"]':input,'[name="preferred_day"]':{value:'2031-02-01'}}[key]||null)};
 const send={closest:()=>box,setAttribute(k,v){this[k]=v}};
 ctx.discoveryEditInquiry(box,{});assert.equal(send.href,'#');
 assert.match(preview.textContent,/01\/02\/2031/);
 assert.equal(ctx.discoveryPrepareInquiry(send),true);
 assert.equal(new URL(send.href).searchParams.get('text'),preview.textContent);
 input.value='curto';ctx.discoveryEditInquiry(box,{});
 assert.equal(send.href,'#');assert.equal(preview.textContent,'');
 const anchor={dataset:{openProfessional:publicId},href:ctx.discoveryShareLink(item,'professionals'),closest:()=>null};
 assert.equal(ctx.discoveryOpenProfessional({metaKey:true},anchor),true);
 assert.equal(s.profile,null);
 response={data:[{...item,whatsapp_e164:'+5555999992222'}]};
 assert.equal(ctx.discoveryOpenProfessional({},anchor),false);
 await tick();
 assert.equal(new URL(location.href).searchParams.get('ref'),'LOCALTEST');
 assert.equal(requests.at(-1).p_listing_id,publicId);
 assert.equal(requests.at(-1).p_limit,1);
 assert.equal(s.profile.status,'ready');
 assert.match(ctx.discoveryPage(),/Voltar aos resultados/);
 assert.doesNotMatch(ctx.discoveryPage(),/5555999991111/);
 const detail=location.href;
 const back=()=>{goTo(url);events.popstate({state:null});assert.equal(s.profile,null)};
 const forward=()=>{goTo(detail);events.popstate({state:{tamaoProfessional:publicId}})};
 back();assert.equal(s.city,'Santa Maria');assert.equal(s.items[0].whatsapp_e164,'+5555999992222');
 response={data:[{...item,id:'00000000-0000-4000-8000-000000000123'}]};
 forward();await tick();assert.equal(s.profile.status,'error');
 assert.doesNotMatch(ctx.discoveryPage(),/wa\.me/);back();
 let finish;response=new Promise(resolve=>{finish=resolve});
 forward();await tick();back();
 finish({data:[item]});await tick();
 assert.equal(s.profile,null);assert.equal(s.items[0].whatsapp_e164,'+5555999992222');
 response={data:[]};forward();await tick();
 assert.equal(s.profile.status,'gone');back();assert.equal(s.items.length,0);
 await ctx.discoveryFetch();assert.notEqual(s.searchId,search);
}
console.log('PASS: Home profession and city handoff, pagination, exact professional, history, revoked contact and stale requests.');
