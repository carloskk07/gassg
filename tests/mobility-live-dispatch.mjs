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
 if(name==='discovery_public_search'){assert.equal(args.p_occupation_query,'Motorista');return {data:[]}}
 assert.equal(name,'mobility_dispatch_v1');
 const action=args.p_action;
 calls.push([action,args.p_args]);
 if(action==='state')return {data:structuredClone(info)};
 if(action==='preview')return {data:{...offer}};
 if(action==='call')return new Promise(done=>complete=()=>done({data:{id:request}}));
 if(action==='rate')return {data:{id:request,given:4}};
 if(action==='online'||action==='offline')return {data:{online:action==='online'}};
 throw Error(action);
}};
state.client=client;state.phase='ready';
await ctx.mobilityPublicAvailability();
assert.match(ctx.mobilityGuestEntry(),/Nenhum motorista de carro/);
assert.match(ctx.mobilityGuestEntry(),/anunciar=carro/);
state.user={id:'owner'};
await ctx.mobilityLoadDispatch();
assert.equal(gps,0);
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
 state.detail={id:request,role:'rider',service:mode,origin:'Centro',destination:'Rodoviária',status:'requested'};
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
client.rpc=async()=>new Promise(done=>complete=()=>done({data:offer}));
const pending=ctx.mobilityDispatchAction('preview',form);
ctx.mobilityClearSession();complete();await pending;
assert.equal(desk().offer,null);
assert.equal(desk().arrival,null);
assert.equal(desk().rider.origin,undefined);
console.log('Mobilidade online OK · entrada pela Home, GPS opcional, precisão limitada, preço, confirmação, expiração, avaliação e troca de conta');
