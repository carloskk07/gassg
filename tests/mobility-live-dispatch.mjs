import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const file=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const listing='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222';
const revision='33333333-3333-4333-8333-333333333333',ticket='44444444-4444-4444-8444-444444444444';
let gps=0,mode='carro',captured,complete,fail=false;
const ctx=vm.createContext({
 document:{visibilityState:'visible',querySelector:()=>null,createElement:()=>({}),head:{appendChild(){}},addEventListener(){},getElementById:()=>null},
 URL,URLSearchParams,location:{search:'?modalidade=carro',origin:'https://example.invalid',pathname:'/',hash:'#mobility'},
 render(){},route:()=>'mobility',shell:x=>x,esc:x=>String(x??'').replaceAll('<','&lt;').replaceAll('"','&quot;'),
 FormData:class{constructor(f){return Object.entries(f.data)}},
 BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}),crypto:{randomUUID:()=>ticket},
 isSecureContext:true,navigator:{geolocation:{getCurrentPosition(success,error){
  gps++;if(fail)error();else success({coords:{latitude:-30.333196,longitude:-54.312708,accuracy:15}});
 }}}
});
vm.runInContext(file('js/mobility.js'),ctx);
const state=vm.runInContext('mobilityRuntime',ctx),desk=()=>vm.runInContext('mobilityDesk',ctx);
assert.equal(desk().rider.mode,'carro','home car link must stay in the car flow');
ctx.location.search='?pedir=moto';
assert.equal(ctx.mobilityDispatchMode(),'moto');
ctx.location.search='?modalidade=carro';
const calls=[];
const city={city:'sao-gabriel',uf:'RS',name:'São Gabriel'};
const info={cities:[city],listings:[{id:listing,title:'Teste <seguro>',mode:'carro',city:'São Gabriel',uf:'RS'}],shift:null,push:false};
const offer={listing,revision,title:'<img onerror=fail>',speed:25,base:300,km:150,until:new Date(Date.now()+60000).toISOString(),available:true};
const client={rpc:async(name,args)=>{
 if(name==='mobility_public_coverage_v1')return {error:{code:'PGRST202'}};
 if(name==='mobility_brazil_v1'){assert.equal(args.p_uf,'RS');return {data:[['4318309','São Gabriel','sao-gabriel']]}}
 if(name==='mobility_listed_v1'){assert.equal(args.p_mode,'carro');assert.equal(args.p_uf,'RS');assert.equal(args.p_city,'sao-gabriel');return {data:false}}
 assert.equal(name,'mobility_dispatch_v1');
 const action=args.p_action;
 calls.push([action,args.p_args]);
 if(action==='state')return {data:structuredClone(info)};
 if(action==='pulse')return {data:{seenUntil:new Date(Date.now()+90000).toISOString()}};
 if(action==='preview')return {data:{...offer}};
 if(action==='call')return new Promise(done=>complete=()=>done({data:{id:request}}));
 if(action==='rate')return {data:{id:request,given:4}};
 if(action==='online'||action==='offline')return {data:{online:action==='online'}};
 throw Error(action);
}};
state.client=client;state.phase='ready';
await ctx.mobilityPublicAvailability();
assert.match(ctx.mobilityGuestEntry(),/Escolha a UF/);
await ctx.mobilityPickRegion({name:'uf',value:'RS'});
await ctx.mobilityPickRegion({name:'city',value:'RS/sao-gabriel'});
assert.match(ctx.mobilityGuestEntry(),/Nenhum motorista de carro/);
assert.match(ctx.mobilityGuestEntry(),/anunciar=carro/);
state.user={id:'owner'};
await ctx.mobilityLoadDispatch();
assert.equal(gps,0);
desk().info.available=[];
assert.equal(ctx.mobilityCanFindDriver(),false);
assert.match(ctx.mobilityDispatchPanel(false,null),/data-dispatch-route disabled hidden/);
desk().info.available=[{mode:'moto',city:city.city,uf:'RS'}];
assert.equal(ctx.mobilityCanFindDriver(),false);
desk().info.available.push({mode:'carro',city:city.city,uf:'RS'});
assert.equal(ctx.mobilityCanFindDriver(),true);
desk().info.shift={listing,mode:'carro',until:new Date(Date.now()+900000).toISOString(),seenUntil:new Date(Date.now()+60000).toISOString()};
ctx.document.visibilityState='hidden';
await ctx.mobilityDeskPulse();
assert.equal(calls.filter(x=>x[0]==='pulse').length,0);
ctx.document.visibilityState='visible';
await ctx.mobilityDeskPulse();await ctx.mobilityDeskPulse();
assert.equal(calls.filter(x=>x[0]==='pulse').length,1);
assert.equal(calls.at(-1)[1].listing,listing);
assert.deepEqual(Object.keys(calls.at(-1)[1]),['listing']);
desk().info.shift.seenUntil=new Date(0).toISOString();
ctx.mobilityDeskTick();
assert.equal(desk().info.shift,null);
assert.match(ctx.mobilityDispatchPanel(false,null),/carro" checked/);
assert.doesNotMatch(ctx.mobilityDispatchPanel(false,null),/Teste <seguro>/);
assert.match(ctx.mobilityDispatchPanel(false,null),/página fechada estão desligados/);
const parentElement={querySelector(){return null}};
const driver={dataset:{dispatch:'driver'},parentElement,data:{listing,base:'3,00',km:'1,50',speed:'25'}};
await ctx.mobilityDispatchAction('online',driver);
assert.equal(gps,0);
const sent=calls.find(([key])=>key==='online')[1];
assert.deepEqual([sent.base,sent.km,sent.mode,sent.lat],[300,150,'carro',undefined]);
await ctx.mobilityDispatchAction('offline');
fail=true;
await ctx.mobilityDispatchAction('online',{...driver,data:{...driver.data,locate:'on'}});
assert.equal(calls.filter(([key])=>key==='online').length,1);
assert.match(desk().message,/GPS/);
fail=false;
assert.equal(ctx.mobilityDistance({lat:0,lon:0},{lat:91,lon:0}),null);
assert.equal(ctx.mobilityJourneyDistance({distance:'-1'},null),null);
assert.equal(ctx.mobilityJourneyDistance({distance:'301'},null),null);
assert.equal(ctx.mobilityJourneyDistance({distance:'3,5'},null).km,3.5);
assert.equal(ctx.mobilityJourneyDistance({pin:'-30.3,-54.3'},null),null);
assert.ok(ctx.mobilityJourneyDistance({pin:'-30.3,-54.3'},{lat:-30.33,lon:-54.31}).line);
assert.equal(ctx.mobilityScoreText({count:2,average:5}),'');
assert.match(ctx.mobilityScoreText({count:3,average:4.5}),/4,5/);
assert.match(ctx.mobilityReference({km:3.5},offer),/8,25/);
assert.match(ctx.mobilityReference({km:3.5},{...offer,base:null,km:null}),/a combinar/);
await ctx.mobilityUsePickup();
assert.equal(desk().pickup.lat,-30.333);
const form={dataset:{dispatch:'rider'},parentElement,data:{mode,city:'RS/sao-gabriel',origin:'Centro',destination:'Rodoviária',distance:'3,5'}};
await ctx.mobilityDispatchAction('preview',form);
assert.equal(calls.filter(x=>x[0]==='call').length,0);
assert.equal(calls.at(-1)[1].lat,-30.333);
assert.equal(calls.at(-1)[1].origin,undefined);
assert.match(ctx.mobilityDispatchOffer(),/Enviar pedido de carro/);
assert.doesNotMatch(ctx.mobilityDispatchOffer(),/<img onerror/);
ctx.mobilityDeskEdit(form);
assert.equal(desk().offer,null);
offer.available=false;
await ctx.mobilityDispatchAction('preview',form);
assert.match(desk().message,/Nenhum profissional online/);
offer.available=true;
await ctx.mobilityDispatchAction('preview',form);
desk().offer.until=new Date(0).toISOString();
await ctx.mobilityDispatchAction('call');
assert.equal(calls.filter(x=>x[0]==='call').length,0);
await ctx.mobilityDispatchAction('preview',form);
ctx.mobilityRefresh=async()=>{
 state.detail={id:request,role:'rider',service:mode,origin:'Centro',destination:'Rodoviária',status:'requested',expires_at:new Date(Date.now()+600000).toISOString()};
 return true;
};
const sending=ctx.mobilityDispatchAction('call');
await ctx.mobilityDispatchAction('call');
assert.equal(calls.filter(x=>x[0]==='call').length,1);
captured=calls.at(-1)[1];
assert.equal(captured.ticket,ticket);
assert.equal(captured.revision,revision);
assert.equal(captured.origin,'Centro');
assert.equal(captured.lat,undefined);
complete();await sending;
assert.match(desk().message,/Solicitação localizada/);
assert.equal(desk().pickup,null);
assert.equal(desk().arrival.id,request);
const ride={id:request,role:'rider',status:'en_route',expires_at:new Date(Date.now()+100000).toISOString(),
 position:{lat:-30.35,lon:-54.3,updated_at:new Date().toISOString()}};
assert.match(ctx.mobilityArrivalText(ride),/linha reta/);
assert.equal(ctx.mobilityArrivalText({...ride,role:'driver'}),'');
assert.equal(ctx.mobilityArrivalText({...ride,position:{...ride.position,updated_at:new Date(0).toISOString()}}),'');
state.detail={...ride,status:'completed',position:null};
desk().info.trip={id:request,other:null};
assert.match(ctx.mobilityTripExtras(state.detail),/Confirmar nota/);
await ctx.mobilityDispatchAction('rate',{data:{stars:'4',request}});
assert.match(ctx.mobilityTripExtras(state.detail),/4 de 5/);
assert.doesNotMatch(ctx.mobilityTripExtras(state.detail),/Confirmar nota/);
state.detail=null;
// In-memory street estimate. A failed download must leave existing controls usable.
const urls=[];
Object.assign(ctx,{setTimeout,clearTimeout,AbortController,fetch:async(url,options)=>{
 assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
 urls.push(url);
 return {ok:urls.length>1,json:async()=>JSON.parse(file('assets/mobility/rs-sao-gabriel-v1.json'))};
}});
vm.runInContext(file('js/mobility-roads.js'),ctx);
await ctx.mobilityRoadToggle();
assert.match(ctx.mobilityRoadContent(),/Não foi possível abrir o mapa/);
await ctx.mobilityRoadToggle();
const graph=await ctx.mobilityStreetLoad(),plaza=graph.find('praca fernando')[0],station=graph.find('rodoviaria de sao')[0];
assert.deepEqual(urls,['./assets/mobility/rs-sao-gabriel-v1.json','./assets/mobility/rs-sao-gabriel-v1.json']);
const gpsBefore=gps,priorCalls=calls.length;
fail=true;await ctx.mobilityRoadNear();
assert.match(desk().road.note,/GPS indisponível/);
assert.equal(desk().road.near,null);
fail=false;await ctx.mobilityRoadNear();
assert.ok(desk().road.near.length>0&&desk().road.near.length<=5);
assert.equal(gps-gpsBefore,2);
assert.equal(calls.length,priorCalls);
assert.ok(!JSON.stringify(desk().road).includes('-30.333196'));
const originalGPS=ctx.navigator.geolocation.getCurrentPosition;
let gpsReturn;
ctx.navigator.geolocation.getCurrentPosition=resolve=>{gpsReturn=resolve};
const pendingGPS=ctx.mobilityRoadNear();await ctx.mobilityRoadToggle();
gpsReturn({coords:{latitude:-30.33,longitude:-54.31,accuracy:12}});await pendingGPS;
assert.equal(desk().road.near,null);assert.equal(desk().road.open,false);
ctx.navigator.geolocation.getCurrentPosition=originalGPS;
await ctx.mobilityRoadToggle();
assert.equal(urls.length,2);
assert.equal(calls.length,priorCalls);
const afterGPS=gps;
ctx.mobilityRoadInput('origin','praca');
ctx.mobilityRoadPick('origin',plaza.id);
ctx.mobilityRoadPick('destination',station.id);
assert.equal(gps,afterGPS);
assert.match(ctx.mobilityRoadContent(),/Usar este trajeto/);
assert.match(ctx.mobilityRoadContent(),/OpenStreetMap contributors/);
assert.match(ctx.mobilityRoadContent(),/class="mobility-road-map"/);
ctx.mobilityRoadApply();
const via={...form,data:{...desk().rider}};
assert.equal(calls.length,priorCalls);
assert.equal(via.data.origin,plaza.label);
assert.equal(via.data.destination,station.label);
assert.ok(ctx.mobilityRoadMatches(via.data).road);
const routeDistance=graph.route(plaza,station,mode).km;
desk().pickup=null;
await ctx.mobilityDispatchAction('preview',via);
assert.equal(desk().offer.journey.km,routeDistance);
assert.match(ctx.mobilityDispatchOffer(),/pelas ruas/);
assert.deepEqual(Object.keys(calls.at(-1)[1]).sort(),['city','mode','uf']);
ctx.mobilityDeskEdit({...via,data:{...via.data,mode:'moto'}});
assert.equal(desk().plan,null);assert.equal(desk().offer,null);
ctx.mobilityDeskEdit(via);
await ctx.mobilityRoadToggle();
ctx.mobilityRoadApply();
ctx.mobilityDeskEdit({...via,data:{...via.data,destination:'Outro ponto'}});
assert.equal(desk().plan,null);assert.equal(desk().offer,null);
desk().pickup={lat:plaza.lat,lon:plaza.lon,time:Date.now()};
const pin=station.lat+','+station.lon;
await ctx.mobilityDispatchAction('preview',{...via,data:{...via.data,pin}});
assert.equal(desk().offer.journey.km,routeDistance);
assert.ok(!JSON.stringify(calls.at(-1)[1]).includes(String(station.lat)));
await ctx.mobilityDispatchAction('preview',{...via,data:{...via.data,pin,distance:'1,90'}});
assert.equal(desk().offer.journey.km,1.9);
assert.match(ctx.mobilityDispatchOffer(),/informados/);
const fresh={...ride,service:'carro',position:{lat:plaza.lat,lon:plaza.lon,updated_at:new Date().toISOString()}};
desk().arrival={id:request,lat:station.lat,lon:station.lon};
assert.match(ctx.mobilityArrivalText(fresh),/pelas ruas/);
assert.equal(ctx.mobilityArrivalText({...fresh,position:null}),'');
assert.equal(urls.length,2);
assert.equal(calls.filter(x=>x[0]==='call').length,1);

// A direct listing may use only its verified city and vehicle. Applying the
// path fills references for review and must not contact the driver.
const priorRpc=client.rpc;
state.id='';state.detail=null;
const ad={id:listing,vertical:'professionals',occupation:'Motorista',state_code:'RS',city_name:'Outra cidade',photo_urls:[]};
client.rpc=async name=>{
 assert.equal(name,'discovery_public_search');
 return {data:[ad]};
};
ctx.location.search='?corrida='+listing+'&modalidade=carro';
await ctx.mobilityLoadIntentPortrait(ctx.mobilityIntent());
assert.doesNotMatch(ctx.mobilityPage(),/Calcular trajeto pelas ruas/);
ad.city_name='São Gabriel';
await ctx.mobilityLoadIntentPortrait(ctx.mobilityIntent());
assert.match(ctx.mobilityPage(),/Calcular trajeto pelas ruas/);
await ctx.mobilityRoadToggle();
ctx.mobilityRoadPick('origin',plaza.id);
ctx.mobilityRoadPick('destination',station.id);
assert.match(ctx.mobilityRoadContent(),/CARRO · PELAS RUAS/);
ctx.mobilityRoadApply();
assert.match(ctx.mobilityPage(),/value="Praça Fernando Abbott"/);
assert.match(ctx.mobilityPage(),/value="Rodoviária de São Gabriel"/);
ctx.location.search='?corrida='+listing+'&modalidade=moto';
await ctx.mobilityLoadIntentPortrait(ctx.mobilityIntent());
assert.doesNotMatch(ctx.mobilityPage(),/Calcular trajeto pelas ruas|value="Praça Fernando Abbott"/);
ad.occupation='Mototáxi';
await ctx.mobilityLoadIntentPortrait(ctx.mobilityIntent());
assert.match(ctx.mobilityPage(),/Calcular trajeto pelas ruas/);
await ctx.mobilityRoadToggle();
ctx.mobilityRoadPick('origin',station.id);
ctx.mobilityRoadPick('destination',plaza.id);
assert.match(ctx.mobilityRoadContent(),/MOTO · PELAS RUAS/);
ctx.mobilityRoadApply();
assert.match(ctx.mobilityPage(),/value="Rodoviária de São Gabriel"/);
ctx.location.search='?corrida='+revision+'&modalidade=moto';
assert.doesNotMatch(ctx.mobilityPage(),/Calcular trajeto pelas ruas|value="Rodoviária de São Gabriel"/);
ctx.location.search='?modalidade=carro';
client.rpc=priorRpc;
client.rpc=async()=>new Promise(done=>complete=()=>done({data:offer}));
const pending=ctx.mobilityDispatchAction('preview',form);
ctx.mobilityClearSession();complete();await pending;
assert.equal(desk().offer,null);
assert.equal(desk().arrival,null);
assert.equal(desk().road,null);
assert.equal(desk().plan,null);
assert.equal(desk().rider.origin,undefined);
console.log('Mobilidade online OK · entrada pela Home, GPS opcional, precisão limitada, preço, confirmação, expiração, avaliação e troca de conta');

// Dedicated driver view. A public listing ID selects only an eligible row
// owned by this account. No location, price, shift or trip is auto-submitted.
{
 const a={id:listing,title:'Carro RS',mode:'carro',city:'São Gabriel',uf:'RS'};
 const b={id:revision,title:'Moto BA',mode:'moto',city:'São Gabriel',uf:'BA'};
 const listings=[a,b],events=[];
 const loc={origin:'https://example.invalid',pathname:'/',search:'?atender='+b.id+'&uf=RS&municipio=sao-gabriel&email=private&token=private'};
 let reply,live=null,eligible=[],lose=false,readError=false,late;
 const driverCtx=vm.createContext({
  document:ctx.document,route:()=>'mobility',render(){},shell:x=>x,esc:ctx.esc,location:loc,
  URL,URLSearchParams,FormData:class {constructor(f){this.f=f}get(k){return this.f.data[k]}[Symbol.iterator](){return Object.entries(this.f.data)[Symbol.iterator]()}},
  homeMarketRegion:()=>({origin:'chosen',city:'São Gabriel',state:'RS'})
 });
 vm.runInContext(file('js/mobility.js'),driverCtx);
 const rt=vm.runInContext('mobilityRuntime',driverCtx),get=()=>vm.runInContext('mobilityDesk',driverCtx);
 const page=()=>driverCtx.mobilityPage();
 const client={auth:{async signInWithOtp(payload){reply=payload.options.emailRedirectTo;return {error:null}}},
  async rpc(name,args){
   if(name==='mobility_my_requests')return {data:[]};
   assert.equal(name,'mobility_dispatch_v1');
   const action=args.p_action;
   events.push([action,structuredClone(args.p_args)]);
   if(action==='state'){
    assert.equal(args.p_args.area,'');
    if(late)return new Promise(done=>{late=done});
    if(readError)throw Error('interrupted');
    return {data:{national:true,cities:[],listings:eligible,shift:live,push:true}};
   }
   if(action==='online'){
    if(!lose)live={...args.p_args,until:new Date(Date.now()+900000).toISOString(),seenUntil:new Date(Date.now()+90000).toISOString()};
    return {data:{online:true}};
   }
   if(action==='offline'){live=null;return {data:{online:false}}}
   throw Error('unexpected '+action);
  }};
 Object.assign(rt,{client,phase:'ready'});
 assert.match(page(),/Entrar para atender/);
 assert.doesNotMatch(page(),/Quem te leva|Quem pode me buscar|São Gabriel|data-dispatch="driver"/);
 await driverCtx.mobilityLogin({preventDefault(){},target:{data:{email:'driver@example.invalid'}}});
 assert.equal(reply,loc.origin+'/?mobility=1&atender='+b.id);
 assert.deepEqual(events,[]);
 rt.user={id:'driver'};rt.notice='';
 await driverCtx.mobilityLoadDispatch();
 assert.match(page(),/Nenhum anúncio apto/);
 assert.doesNotMatch(page(),/Entrar online por|Quem pode me buscar|Ativar avisos/);
 eligible=listings;
 await driverCtx.mobilityDriverRefresh();
 assert.equal(get().onlineOpen,true);
 assert.ok(page().includes('value="'+b.id+'" selected'));
 assert.match(page(),/Moto · São Gabriel \/ BA · Moto BA/);
 assert.doesNotMatch(page(),/data-dispatch="rider"|GPS aproximado[^<]*checked/);
 const driverForm=id=>({dataset:{dispatch:'driver'},data:{listing:id,base:'3,00',km:'1,90',speed:'30'}});
 await driverCtx.mobilityDispatchAction('online',driverForm(ticket));
 await driverCtx.mobilityDispatchAction('online',{...driverForm(b.id),isConnected:false});
 await driverCtx.mobilityDispatchAction('preview');
 assert.deepEqual(events.map(x=>x[0]),['state','state']);
 await driverCtx.mobilityDispatchAction('online',driverForm(b.id));
 assert.deepEqual(events.at(-2),['online',{listing:b.id,mode:'moto',base:300,km:190,speed:30}]);
 assert.match(page(),/Online até/);
 assert.ok(!page().includes('value="'+a.id+'"'));
 loc.search='?atender='+a.id;
 assert.match(page(),/fique offline primeiro/);
 await driverCtx.mobilityDispatchAction('online',driverForm(a.id));
 assert.equal(events.filter(x=>x[0]==='online').length,1);
 await driverCtx.mobilityDispatchAction('offline');
 assert.match(page(),/Offline para a busca/);
 assert.ok(page().includes('value="'+a.id+'" selected'));
 lose=true;
 await driverCtx.mobilityDispatchAction('online',driverForm(a.id));
 assert.match(page(),/disponibilidade mudou/);
 assert.doesNotMatch(page(),/Online até|Você está online/);
 readError=true;
 await driverCtx.mobilityDispatchAction('online',driverForm(a.id));
 assert.match(page(),/Não foi possível confirmar se você está online/);
 assert.doesNotMatch(page(),/Online até|Você está online|Entrar online por/);
 readError=false;lose=false;
 eligible=[b];
 await driverCtx.mobilityLoadDispatch();
 assert.match(page(),/anúncio do link não está disponível/);
 assert.match(page(),/option value="" selected disabled/);
 assert.doesNotMatch(page(),/Carro RS/);
 loc.search='?atender=1';
 eligible=listings;
 await driverCtx.mobilityLoadDispatch();
 assert.match(page(),/option value="" selected disabled/);
 assert.ok(!page().includes('value="'+a.id+'" selected'));
 live={listing:b.id,mode:'carro',until:new Date(Date.now()+900000).toISOString(),seenUntil:new Date(Date.now()+90000).toISOString()};
 await driverCtx.mobilityLoadDispatch();
 assert.match(page(),/Não foi possível confirmar se você está online/);
 live=null;
 await driverCtx.mobilityLoadDispatch();
 const incoming={id:request,role:'driver',service:'moto',status:'requested',origin:'Praça',destination:'Estação',
  expires_at:new Date(Date.now()+60000).toISOString()};
 rt.items=[{...incoming,id:ticket,role:'rider'},incoming];
 assert.match(page(),/Conferir pedido/);
 assert.ok(driverCtx.mobilityResumeRequest(rt.items));assert.equal(rt.id,request);
 rt.detail=incoming;
 assert.ok(page().indexOf('Aceitar atendimento')>0&&page().indexOf('Aceitar atendimento')<page().indexOf('Ficar online por'));
 for(const query of ['?atender=1&pedir=carro','?atender=1&modalidade=moto','?atender=1&corrida='+listing,
  '?atender=1&atender='+listing,'?atender=__proto__','?atender=moto']){
   loc.search=query;assert.equal(driverCtx.mobilityDriverEntry(),'');
 }
 loc.search='?atender='+a.id;
 late=true;
 const pendingRead=driverCtx.mobilityLoadDispatch();
 driverCtx.mobilityClearSession();
 late({data:{cities:[],listings,shift:null}});await pendingRead;
 assert.equal(get().info,null);
 assert.doesNotMatch(page(),/Carro RS|Moto BA|Estação|Praça|Entrar online por/);
 assert.ok(events.every(([action])=>['state','online','offline'].includes(action)));
}
console.log('PASS: authenticated driver entry, pending approval, same-name cities, multiple profiles, shift readback, incoming request and late logout');
