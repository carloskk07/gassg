import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const migration=fs.readdirSync(new URL('../supabase/migrations/',import.meta.url)).filter(f=>f.endsWith('_mobility_brazil_by_city.sql'));
assert.equal(migration.length,1);
const sql=source('supabase/migrations/'+migration[0]);
const catalog=Object.fromEntries([...sql.matchAll(/when '([A-Z]{2})' then return \$cities\$(\[[\s\S]+?\])\$cities\$::jsonb;/g)].map(m=>[m[1],JSON.parse(m[2])]));
const ufs='RO AC AM RR PA AP TO MA PI CE RN PB PE AL SE BA MG ES RJ SP PR SC RS MS MT GO DF'.split(' ');
const codes='11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53'.split(' ');
const expected=[52,22,62,15,144,16,139,217,224,184,167,223,185,102,75,417,853,78,92,645,399,295,497,79,142,246,1];
const ids=new Set(),areas=new Set();
function fixture(search='?modalidade=moto',home={origin:'showcase',state:'RS',city:'São Gabriel'}){
 const document={visibilityState:'visible',querySelector:()=>null,getElementById:()=>null,
  createElement:()=>({}),head:{appendChild(){}},addEventListener(){}};
 const ctx=vm.createContext({URL,URLSearchParams,Date,crypto,document,render(){},shell:x=>x,esc:x=>String(x),
  homeMarketRegion:()=>home,route:()=>'mobility',FormData:class {get(){return 'rider@example.invalid'}},
  location:{search,origin:'https://example.invalid',pathname:'/',hash:'#mobility'}});
 vm.runInContext(source('js/mobility.js'),ctx);
 const d=vm.runInContext('mobilityDesk',ctx),s=vm.runInContext('mobilityRuntime',ctx);
 const events=[],api={async list(uf){return catalog[uf]},listed:()=>false};
 const client={auth:{async signInWithOtp(x){api.redirect=x.options.emailRedirectTo;return {error:null}}},
  async rpc(name,args){
   events.push([name,structuredClone(args)]);
   if(name==='mobility_brazil_v1')return {data:await api.list(args.p_uf)};
   if(name==='mobility_listed_v1')return {data:await api.listed(args)};
   if(name==='mobility_dispatch_v1'&&args.p_action==='state'){
    const [uf,city]=args.p_args.area.split('/');
    return {data:{national:true,listings:[],cities:city?[{name:'São Gabriel',uf,city}]:[],
     available:[{city:'sao-gabriel',uf:'RS',mode:'moto'}]}};
   }
   throw Error(name);
  }};
 Object.assign(s,{client,phase:'ready'});
 return {ctx,s,d,api,events,pick:(name,value)=>ctx.mobilityPickRegion({name,value})};
}
const {ctx:country}=fixture();
const owner=vm.createContext({URL,URLSearchParams,location:{search:'?anunciar=moto&uf=BA&municipio=sao-gabriel'},esc:x=>String(x)});
vm.runInContext(source('js/discovery-owner.js'),owner);
assert.deepEqual(Object.keys(catalog).sort(),[...ufs].sort());
for(const [i,uf] of ufs.entries()){
 assert.equal(catalog[uf].length,expected[i],uf);
 for(const [code,label,key] of catalog[uf]){
  assert.equal(code.slice(0,2),codes[i]);assert.match(code,/^\d{7}$/);
  assert.equal(key,country.mobilityCitySlug(label));assert.equal(key,owner.discoveryOwnerCitySlug(label));
  assert.match(key,/^[a-z0-9]+(-[a-z0-9]+)*$/);
  ids.add(code);areas.add(uf+'/'+key);
 }
}
assert.equal(ids.size,5571);assert.equal(areas.size,5571);
assert.equal(owner.discoveryOwnerDriverArea().uf,'BA');
assert.ok(areas.has('MT/boa-esperanca-do-norte')&&areas.has('DF/brasilia'));
{
 const {ctx,events,d,s,pick,api}=fixture();
 await ctx.mobilityPublicAvailability();
 assert.equal(events.length,0,'the launch showcase cannot select a city');
 assert.match(ctx.mobilityGuestEntry(),/Escolha a UF/);
 await pick('uf','BA');await pick('city','RS/sao-gabriel');
 assert.equal(d.rider.city,'');assert.equal(events.length,1);
 await pick('city','BA/sao-gabriel');
 assert.deepEqual(events.at(-1),['mobility_listed_v1',{p_uf:'BA',p_city:'sao-gabriel',p_mode:'moto'}]);
 assert.match(ctx.mobilityGuestEntry(),/anunciar=moto&uf=BA&municipio=sao-gabriel/);
 await ctx.mobilityLogin({target:{},preventDefault(){}});
 const url=new URL(api.redirect);
 assert.equal(url.searchParams.get('uf'),'BA');assert.equal(url.searchParams.get('municipio'),'sao-gabriel');
 assert.equal(url.searchParams.get('pedir'),'moto');
 const returned=fixture(url.search);
 returned.s.user={id:crypto.randomUUID()};await returned.ctx.mobilityLoadDispatch();
 assert.equal(returned.d.rider.city,'BA/sao-gabriel');
 s.user={id:crypto.randomUUID()};await ctx.mobilityLoadDispatch();
 assert.equal(ctx.mobilityCanFindDriver(),false);
 assert.match(ctx.mobilityPage(),/data-dispatch-route disabled hidden/);
 Object.assign(d,{offer:{title:'Old'},pickup:{lat:-30},road:{},plan:{}});
 d.rider.origin='Private';
 await pick('uf','RS');
 for(const k of ['offer','pickup','road','plan'])assert.equal(d[k],null);
 assert.equal(d.rider.origin,undefined);assert.equal(d.rider.city,'');
 await pick('city','RS/sao-gabriel');
 assert.equal(ctx.mobilityCanFindDriver(),true);
 assert.equal(events.at(-1)[1].p_args.area,'RS/sao-gabriel');
 assert.ok(events.every(([n,a])=>n!=='mobility_dispatch_v1'||a.p_action==='state'));
}
{
 const {ctx,events,d,pick,api}=fixture('?modalidade=carro',{origin:'confirmed',state:'SP',city:'Sao Paulo'});
 await ctx.mobilityPublicAvailability();assert.equal(d.rider.city,'SP/sao-paulo');
 assert.deepEqual(events.at(-1)[1],{p_city:'sao-paulo',p_uf:'SP',p_mode:'carro'});
 let release;
 api.list=uf=>uf==='BA'?new Promise(resolve=>{release=resolve}):catalog[uf];
 const waiting=pick('uf','BA');await pick('uf','DF');await pick('city','DF/brasilia');
 release(catalog.BA);await waiting;
 assert.equal(d.rider.city,'DF/brasilia');assert.equal(d.region.rows.length,1);
 api.list=()=>{throw Error('offline')};await pick('uf','MG');
 assert.equal(d.rider.city,'');assert.match(ctx.mobilityGuestEntry(),/Tentar de novo/);
 api.list=uf=>catalog[uf];await pick('','');assert.equal(d.region.rows.length,853);
}
{
 const {ctx,d,events}=fixture('?modalidade=carro&uf=SP&municipio=sao-gabriel');
 await ctx.mobilityPublicAvailability();
 assert.equal(d.rider.city,'');assert.equal(events.length,1,'no global fallback for an invalid municipality');
}
console.log('PASS: 5571 unique IBGE entries, all 27 UFs, same-name cities, local visibility, OTP, stale replies and no automatic dispatch');
{
 // The same locality survives switching between the two services and jumping
 // from an empty city into the advertiser workspace. No private trip fields.
 const {ctx,pick}=fixture();
 await ctx.mobilityPublicAvailability();
 await pick('uf','BA');await pick('city','BA/sao-gabriel');
 const suffix=ctx.mobilityRegionSuffix();
 const whole=ctx.mobilityPage();
 for(const mode of ['moto','carro']){
  assert.ok(whole.includes('/?servico='+mode+suffix+'#professionals'));
  assert.ok(whole.includes('/?anunciar='+mode+suffix+'#advertise'));
 }
 const publicCtx=vm.createContext({URLSearchParams,location:{search:'?servico=moto'+suffix},
  route:()=>'professionals',esc:String});
 vm.runInContext(source('js/discovery.js'),publicCtx);
 const area=publicCtx.discoveryMobilityRegion();
 assert.equal(area.city,'São Gabriel');assert.equal(area.state,'BA');
 Object.assign(publicCtx.discoveryState('professionals'),area);
 assert.equal(publicCtx.discoveryOwnerSignupLink('moto'),'/?anunciar=moto'+suffix+'#advertise');
 assert.ok(publicCtx.discoveryServiceLinks('moto').includes('/?servico=carro'+suffix+'#professionals'));
 publicCtx.location.search='?servico=moto&uf=RS&municipio=outra&cidade=Porto%20Alegre';
 assert.equal(publicCtx.discoveryMobilityRegion(),null);
}
{
 const s=vm.runInContext('discoveryOwner',owner),calls=[];
 s.client={async rpc(name,args){
  calls.push([name,args.p_uf]);return {data:catalog[args.p_uf]};
 }};
 const list={dataset:{}},note={},input={value:''};
 const form={isConnected:true,dataset:{},elements:{namedItem:()=>input},
  querySelector:selector=>selector==='[data-owner-cities]'?list:selector==='[data-owner-area-note]'?note:null};
 owner.discoveryOwnerPreview=()=>{};
 await owner.discoveryOwnerCityHints(form,'BA',true);
 assert.equal(input.value,'São Gabriel');assert.equal(note.hidden,false);
 assert.ok(list.innerHTML.includes('Salvador'));
 await owner.discoveryOwnerCityHints(form,'BA',true);
 assert.deepEqual(calls,[['mobility_brazil_v1','BA']]);
 input.value='Bagé';await owner.discoveryOwnerCityHints(form,'RS',true);
 assert.equal(input.value,'Bagé');assert.ok(list.innerHTML.includes('Bagé'));
 assert.ok(!list.innerHTML.includes('Salvador"'));
}
console.log('PASS: shared locality, transport listing links and advertiser autofill with UF-scoped municipality data');

// Exercise URLs in memory. No directions service or real rider is contacted.
{
 const {ctx,s,d,events}=fixture('?modalidade=moto&cidade=Incorreta');
 s.user={id:crypto.randomUUID(),email:'private@example.invalid'};
 d.pickup={lat:-20.345,lon:-34.321,time:Date.now()};
 d.rider.pin='-1.234, -4.321';
 let links=0;
 assert.equal(ctx.mobilityTripURL('Praça','Estação'),'');
 for(const [uf,rows] of Object.entries(catalog)){
  for(const [id,label,key] of rows){
   d.region={phase:'ready',rows,key,uf};d.rider.city=uf+'/'+key;
   for(const mode of ['moto','carro']){
    d.rider.mode=mode;
    const href=ctx.mobilityTripURL('Praça & Jardim','Estação #2');
    if(id==='4318309'){assert.equal(href,'');continue;} // Local OSM engine.
    const url=new URL(href);
    assert.equal(url.origin+url.pathname,'https://www.google.com/maps/dir/');
    assert.deepEqual(Object.fromEntries(url.searchParams),{api:'1',
     origin:'Praça & Jardim, '+label+' - '+uf+', Brasil',destination:'Estação #2, '+label+' - '+uf+', Brasil',
     travelmode:mode==='moto'?'two-wheeler':'driving'});
    assert.equal(url.hash,'');assert.ok(url.href.length<=2048);
    links++;
   }
  }
 }
 assert.equal(links,11140);assert.equal(events.length,0);
 for(const bad of ['Rua','rua  ','a','12.345, -56.789','GPS -12.45, -56.7','x@example.invalid',
    'Celular 51 90000-0000','https://example.invalid/','a'.repeat(121),'📍'.repeat(60)]){
  assert.equal(ctx.mobilityTripURL('Rua',bad),'',bad);
 }
 d.region.key='invalid';assert.equal(ctx.mobilityTripURL('Praça','Estação'),'');
}
for(const [distance,km,minutes] of [
 ['850 m',.85],['1,25',1.25],['3.4 KM',3.4],['300 km',300],['10m',.01],
 ['12 min (4,2 km)',4.2,12],['1h 12min (30 km)',30,72],['45 km · 1 h',45,60],['600 m (3 min)',.6,3]
]){
 const journey=country.mobilityJourneyDistance({distance},null);
 assert.equal(journey?.km,km);assert.equal(journey?.minutes,minutes);
}
for(const distance of ['9m','0','-5','300,01km','4 km 5 km','5 min','23 min (4)','12 min (3 mi)','12 min (0 km)',
 '12 km · 0 min','1 h 62 min (50 km)','45 h (2 km)','3 km (1 km)','12km - 3.5 km','https://example.invalid/34km','0.1234']){
 assert.equal(country.mobilityTripReading(distance),null,distance);
}
{
 const {ctx,s,d,pick,events,api}=fixture();
 await ctx.mobilityPublicAvailability();
 await pick('uf','BA');await pick('city','BA/sao-gabriel');
 d.guestTrip={origin:'Praça',destination:'Estação',distance:'12 min (4,2 km)'};
 const guest=ctx.mobilityGuestEntry();
 assert.match(guest,/Planejar meu trajeto/);assert.match(guest,/12 min informados/);
 assert.doesNotMatch(guest,/www\.google|href=.*Pra%C3|<iframe|data-other-mode/);
 await ctx.mobilityLogin({target:{},preventDefault(){}});
 assert.deepEqual([...new URL(api.redirect).searchParams.keys()],['mobility','pedir','uf','municipio']);
 s.user={id:crypto.randomUUID()};
 await ctx.mobilityLoadDispatch();
 assert.equal(d.guestTrip,null);
 assert.ok(!d.rider.origin);
 const local={uf:'BA',city:'sao-gabriel',mode:'carro'};
 assert.equal(ctx.mobilityOtherMode(),'','an RS shift cannot enable BA');
 d.info.available=[{...local,uf:'RS'},{...local,city:'salvador'}];
 assert.equal(ctx.mobilityOtherMode(),'');
 d.info.available.push(local);
 assert.equal(ctx.mobilityOtherMode(),'carro');
 const ttl=d.otherUntil;
 d.otherUntil=Date.now()-1;
 assert.equal(ctx.mobilityOtherMode(),'','a stale shift must not be offered');
 d.otherUntil=ttl;s.syncUnavailable=true;
 assert.equal(ctx.mobilityOtherMode(),'','a disconnected rider cannot be offered a switch');
 s.syncUnavailable=false;
 assert.match(ctx.mobilityTripSummary('5 km',{speed:20}),/15 min a 20 km/);
 const enabled=d.info.cities;d.info.cities=[];
 assert.equal(ctx.mobilityOtherMode(),'','a paused city cannot offer a switch');
 d.info.cities=enabled;d.info.available.push({...local,mode:'moto'});
 assert.equal(ctx.mobilityOtherMode(),'','stay with the selected service');
 assert.equal(d.rider.mode,'moto');
 assert.ok(events.every(([n,a])=>n!=='mobility_dispatch_v1'||a.p_action==='state'));
 // Only the price quote RPC can look up a driver. No public stop names,
 // kilometres, pasted text or duration in that RPC or the eventual call metadata.
 ctx.BRL=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
 const reads=[];
 s.client.rpc=async(name,args)=>{
  reads.push([name,structuredClone(args)]);
  return {data:{listing:crypto.randomUUID(),revision:crypto.randomUUID(),title:'Condutor local',available:true,
   speed:20,base:400,km:200,until:new Date(Date.now()+60000).toISOString()}};
 };
 Object.assign(d.rider,{origin:'Praça',destination:'Estação',distance:'12 min (4,2 km)'});
 await ctx.mobilityDispatchAction('preview');
 assert.deepEqual(reads,[['mobility_dispatch_v1',{p_action:'preview',p_args:{mode:'moto',city:'sao-gabriel',uf:'BA'}}]]);
 assert.match(ctx.mobilityDispatchOffer(),/12 min informados.*12,40/);
 assert.deepEqual(Object.keys(d.offer.args).sort(),['city','destination','listing','mode','origin','revision','ticket','uf']);
 const id=crypto.randomUUID();
 d.arrival={id,lat:-11.25,lon:-41.91};
 s.detail={id,role:'rider',status:'en_route',service:'moto',expires_at:new Date(Date.now()+60000).toISOString(),
  position:{lat:-11.26,lon:-41.92,updated_at:new Date().toISOString()}};
 let loads=0;
 ctx.mobilityStreetLoad=async()=>{loads++};
 assert.match(ctx.mobilityArrivalText(s.detail),/linha reta/);
 ctx.mobilityRoadETA();assert.equal(loads,0,'no irrelevant map download in Bahia');
 await pick('uf','RS');
 assert.equal(d.rider.distance,undefined);assert.equal(d.offer,null);
}
console.log('PASS: 11,140 scoped route URLs offline, private previews, explicit modes, distances, ETA and OTP isolation');
