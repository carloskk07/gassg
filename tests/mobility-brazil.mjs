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
 const events=[],api={ads:{},async list(uf){return catalog[uf]},listed:()=>false};
 const client={auth:{async signInWithOtp(x){api.redirect=x.options.emailRedirectTo;return {error:null}}},
  async rpc(name,args){
   events.push([name,structuredClone(args)]);
   if(name==='mobility_public_coverage_v1'){
    if(api.legacy)return {error:{code:'PGRST202'}};
    return {data:{uf:args.p_uf,rows:await api.list(args.p_uf),ads:api.ads[args.p_uf]||{}}};
   }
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
 assert.deepEqual(events,[['mobility_public_coverage_v1',{p_uf:'BA'}]]);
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
 assert.deepEqual(events,[['mobility_public_coverage_v1',{p_uf:'SP'}]]);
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

// Follow each public invitation to the driver's search shortcut and back.
// The invite carries only the mode and the municipality, never the trip.
{
 const q=vm.createContext({URL,URLSearchParams,location:{origin:'https://tamao.com.br',pathname:'/'},
  route:()=>'advertise',render(){},shell:x=>x,esc:String,homeMarketRegion:()=>({origin:'chosen',city:'Salvador',state:'BA'})});
 vm.runInContext(source('js/discovery-owner.js'),q);
 const search=vm.createContext({URLSearchParams,location:{},route:()=>'professionals'});
 vm.runInContext(source('js/discovery.js'),search);
 const state=vm.runInContext('discoveryOwner',q),calls=[];
 let note,link,redirect,resolveCity,fail=false;
 const fresh=()=>{
  note={isConnected:true};link={isConnected:true};
  q.document={getElementById:id=>id==='owner-local-area'?note:id==='owner-local-search'?link:null};
 };
 fresh();
 state.phase='ready';
 state.client={rpc(name,args){
  assert.equal(name,'mobility_brazil_v1');
  calls.push(args.p_uf);
  if(fail)return {error:{message:'offline'}};
  if(calls.length===1)return new Promise(resolve=>{resolveCity=resolve});
  return {data:catalog[args.p_uf]};
 },auth:{signInWithOtp:async x=>{redirect=x.options.emailRedirectTo;return {error:null}}}};
 q.location.search='?anunciar=moto&uf=RS&municipio=sao-gabriel';
 state.serviceIntent='moto';
 const pending=q.discoveryOwnerLocalIntro();
 q.location.search='?anunciar=moto&uf=BA&municipio=sao-gabriel';
 await q.discoveryOwnerLocalIntro();
 resolveCity({data:catalog.RS});await pending;
 assert.ok(link.href.includes('uf=BA')&&note.textContent.includes('São Gabriel/BA'));
 fail=true;
 q.location.search='?anunciar=moto&uf=SP&municipio=sao-paulo';
 await q.discoveryOwnerLocalIntro();
 assert.equal(link.href,'/?servico=moto#professionals');
 assert.match(note.textContent,/Não foi possível/);
 fail=false;
 q.location.search='?anunciar=moto&uf=RS&municipio=salvador&cidade=Salvador';
 await q.discoveryOwnerLocalIntro();
 assert.equal(link.href,'/?servico=moto#professionals');
 assert.doesNotMatch(note.textContent,/Salvador/);
 q.location.search='?anunciar=moto&uf=XX&municipio=sao-gabriel';
 assert.equal(q.discoveryOwnerDriverArea(),null,'malformed links must not choose an unrelated home city');
 for(const mode of ['moto','carro']){
  state.serviceIntent=mode;
  for(const [uf,rows] of Object.entries(catalog))for(const [,name,key] of rows){
   fresh();
   const params='anunciar='+mode+'&uf='+uf+'&municipio='+key;
   q.location.search='?'+params+'&cidade=Errada&origin=private&email=private&token=private';
   await q.discoveryOwnerLocalIntro();
   assert.equal(link.href,'/?servico='+mode+'&uf='+uf+'&municipio='+key+'&cidade='+encodeURIComponent(name)+'#professionals');
   assert.ok(note.textContent.includes(name+'/'+uf));
   search.location.search=new URL(link.href,q.location.origin).search;
   const area=search.discoveryMobilityRegion();
   assert.equal(area.state,uf);assert.equal(area.city,name);
   if(key==='sao-gabriel'){
    assert.match(q.discoveryOwnerPage(),/id="owner-local-area"/);
    await q.discoveryOwnerLogin({target:{elements:{email:{value:'driver@example.invalid'}}}});
    assert.equal(redirect,'https://tamao.com.br/?advertise=1&'+params);
   }
  }
 }
 assert.equal(calls.length,28,'one directory read per UF plus a failed lookup');
 state.serviceIntent='fretes';q.location.search='?anunciar=fretes&uf=BA&municipio=salvador';
 assert.doesNotMatch(q.discoveryOwnerPage(),/id="owner-local-/);
 assert.match(q.discoveryOwnerPage(),/href="\/\?servico=fretes#professionals"/);
}
console.log('PASS: 11,142 regional driver invitation returns, stale UF, fallback, cache and isolated OTP');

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

// Public supply is an advertisement, never evidence of a live shift.
for(const mode of ['moto','carro']){
 const other=mode==='moto'?'carro':'moto';
 const {ctx,s,d,pick,api,events}=fixture('?pedir='+mode+'&uf=BA&municipio=sao-gabriel&unrelated=private');
 api.ads.BA={'sao-gabriel':{[mode]:false,[other]:true},salvador:{moto:true,carro:true}};
 await ctx.mobilityPublicAvailability();
 assert.equal(d.publicStatus,'empty');
 assert.match(ctx.mobilityGuestEntry(),/Com anúncios em BA/);
 assert.match(ctx.mobilityGuestEntry(),/Salvador · Moto e carro/);
 assert.ok(ctx.mobilityGuestEntry().includes('?servico='+other+'&uf=BA&municipio=sao-gabriel'));
 assert.doesNotMatch(ctx.mobilityGuestEntry(),/motorista online|mototaxista online|Ver opção online/);
 assert.equal(ctx.mobilityInviteURL(other),'');
 d.guestTrip={origin:'Praça',destination:'Rodoviária',distance:'8,2'};
 const url=ctx.mobilityInviteURL(mode);
 assert.equal(url,'https://tamao.com.br/?anunciar='+mode+'&uf=BA&municipio=sao-gabriel#advertise');
 assert.equal(ctx.mobilityInviteURL('moto&extra=1'),'');
 const writes=[],note={},field={value:url,focus(){},select(){this.selected=true}};
 const box={isConnected:true,querySelector:key=>key==='input'?field:note};
 const copy={closest:()=>box};
 ctx.navigator={clipboard:{writeText:async text=>writes.push(text)}};
 await ctx.mobilityCopyInvite(copy);
 assert.deepEqual(writes,[url]);assert.match(note.textContent,/copiado/);
 ctx.navigator.clipboard.writeText=async()=>{throw Error('unavailable')};
 await ctx.mobilityCopyInvite(copy);
 assert.ok(field.selected);assert.match(note.textContent,/selecionado/);
 await ctx.mobilityGuestSwitch(other);
 assert.equal(d.rider.mode,other);assert.equal(d.guestTrip.origin,'Praça');assert.equal(d.guestTrip.distance,'');
 assert.equal(d.publicStatus,'published');assert.doesNotMatch(ctx.mobilityGuestEntry(),/data-invite/);
 await ctx.mobilityLogin({target:{},preventDefault(){}});
 const after=new URL(api.redirect);
 assert.deepEqual(Object.fromEntries(after.searchParams),{mobility:'1',pedir:other,uf:'BA',municipio:'sao-gabriel'});
 await pick('city','BA/salvador');
 assert.equal(d.publicStatus,'published');assert.equal(d.guestTrip,null);
 assert.deepEqual(events,[['mobility_public_coverage_v1',{p_uf:'BA'}]],'one lookup covers both services and another city');
 api.ads.BA={};d.region.coverage.at-=121000;
 await pick('city','BA/sao-gabriel');assert.equal(events.length,2);
 assert.equal(d.publicStatus,'empty');assert.doesNotMatch(ctx.mobilityGuestEntry(),/Com anúncio/);
 api.ads.BA={'sao-gabriel':{moto:true,carro:true}};
 await ctx.mobilityCoverageReload();assert.equal(d.publicStatus,'published');
 await pick('uf','RS');await pick('city','RS/sao-gabriel');
 assert.equal(d.publicStatus,'empty');assert.equal(ctx.mobilityRoadMode(),other);
 await ctx.mobilityRoadService(mode);
 assert.equal(d.rider.mode,mode);assert.equal(ctx.mobilityRoadMode(),mode);
 assert.equal(ctx.mobilityInviteURL(mode),'https://tamao.com.br/?anunciar='+mode+'&uf=RS&municipio=sao-gabriel#advertise');
 assert.equal(events.length,4);assert.ok(events.every(([n])=>n==='mobility_public_coverage_v1'));
}
{
 const {ctx,d,events,api}=fixture('?pedir=carro&uf=BA&municipio=sao-gabriel');
 api.legacy=true;api.listed=a=>a.p_mode==='carro';
 await ctx.mobilityPublicAvailability();
 assert.equal(d.publicStatus,'published');
 assert.deepEqual(events.map(([name])=>name),['mobility_public_coverage_v1','mobility_brazil_v1','mobility_listed_v1']);
 await ctx.mobilityGuestSwitch('moto');
 assert.deepEqual(events.at(-1)[1],{p_uf:'BA',p_city:'sao-gabriel',p_mode:'moto'});
 assert.equal(d.publicStatus,'empty');
}
{
 const {ctx,d,api,pick,events}=fixture('?pedir=carro&uf=BA&municipio=sao-gabriel');
 api.ads.BA={'unknown':{moto:true,carro:true}};
 await ctx.mobilityPublicAvailability();assert.equal(d.publicStatus,'error');
 assert.doesNotMatch(ctx.mobilityGuestEntry(),/Nenhum|data-invite/);
 api.ads.BA={'sao-gabriel':{moto:true,carro:false,extra:'private'}};
 await ctx.mobilityCoverageReload();assert.equal(d.publicStatus,'error');
 api.ads.BA={};await ctx.mobilityCoverageReload();assert.equal(d.publicStatus,'empty');
 api.list=()=>{throw Error('offline')};await ctx.mobilityCoverageReload();
 assert.equal(d.publicStatus,'error');assert.equal(d.region.coverage,null);
 assert.doesNotMatch(ctx.mobilityGuestEntry(),/data-invite|Nenhum/);
 api.list=uf=>catalog[uf];await ctx.mobilityCoverageReload();
 assert.equal(d.rider.city,'BA/sao-gabriel');
 let release;
 api.list=uf=>uf==='BA'?new Promise(resolve=>release=resolve):catalog[uf];
 const pending=ctx.mobilityCoverageReload();
 await pick('uf','RS');await pick('city','RS/sao-gabriel');
 release(catalog.BA);await pending;
 assert.equal(d.rider.city,'RS/sao-gabriel');assert.equal(d.region.coverage.uf,'RS');
 assert.ok(events.every(([name])=>name==='mobility_public_coverage_v1'));
}
{
 const q=vm.createContext({URL,URLSearchParams,location:{search:'?servico=moto',origin:'https://example.invalid'},
   document:{getElementById:()=>null},route:()=>'professionals',shell:x=>x,esc:String});
 vm.runInContext(source('js/discovery.js'),q);
 const state=q.discoveryState('professionals');
 for(const mode of ['moto','carro']){
  Object.assign(state,{state:'BA',city:'São Gabriel',service:mode,status:'ready',
   items:[{vertical:'professionals',id:crypto.randomUUID(),title:'Anúncio',state_code:'BA',city_name:'São Gabriel',
    occupation:mode==='moto'?'Mototaxista':'Taxista'}]});
  const page=q.discoveryPage();
  assert.ok(page.includes('/?pedir='+mode+'&uf=BA&municipio=sao-gabriel&cidade=S%C3%A3o%20Gabriel#mobility'));
 }
 for(const [uf,rows] of Object.entries(catalog))for(const [,name,key] of rows){
  Object.assign(state,{state:uf,city:name});
  const suffix=q.discoveryTransportSuffix('carro');
  assert.equal(suffix,'&uf='+uf+'&municipio='+key+'&cidade='+encodeURIComponent(name),name);
 }
}
console.log('PASS: guest public coverage, private signup URLs, invitations, regional returns, OTP, timeout, refresh and fallback');
