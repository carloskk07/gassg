import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../js/mobility.js',import.meta.url),'utf8');
const uuid=()=>crypto.randomUUID();
const until=()=>new Date(Date.now()+60000).toISOString();
function fixture(mode='moto',status='rejected',direct=false){
 const prev={id:uuid(),role:'rider',service:mode,origin:'Centro <norte>',destination:'Vila Sul',status,expires_at:until()};
 const fresh={...prev,id:uuid(),status:'requested'};
 const offer={mode,listing:uuid(),revision:uuid(),city:'sao-gabriel',cityName:'São Gabriel',uf:'RS',
  title:'Profissional <seguro>',until:until(),available:true,base:800,km:175,score:{count:3,average:4.8}};
 const doc={visibilityState:'visible',querySelector:()=>null,getElementById:()=>null,
  createElement:()=>({}),head:{appendChild(){}},addEventListener(){}};
 const ctx=vm.createContext({document:doc,URL,URLSearchParams,Date,crypto,render(){},shell:x=>x,
  esc:x=>String(x??'').replaceAll('<','&lt;'),BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}),
  route:()=>'mobility',location:{search:'?modalidade='+mode+(direct?'&corrida='+uuid():''),hash:'#mobility',origin:'https://test.invalid',pathname:'/'}});
 vm.runInContext(source,ctx);
 const desk=()=>vm.runInContext('mobilityDesk',ctx);
 const s=vm.runInContext('mobilityRuntime',ctx),d=desk(),log=[];
 const api={next_preview:()=>offer,next_call:()=>({id:fresh.id}),lookup:()=>({found:true,id:fresh.id}),
  snapshot:()=>fresh,list:()=>[fresh,prev]};
 const client={async rpc(name,params){
  if(name==='mobility_my_requests')return {data:await api.list()};
  if(name==='mobility_snapshot')return {data:await api.snapshot()};
  const {p_action:action,p_args:args}=params;
  log.push([name==='mobility_dispatch_v1'?action:name,structuredClone(args)]);
  return {data:await api[action](args)};
 }};
 Object.assign(s,{user:{id:uuid()},client,phase:'ready',id:prev.id,detail:prev,items:[prev]});
 Object.assign(d,{phase:'ready',loaded:ctx.mobilityDeskKey(),info:{cities:[],listings:[],available:[]},
  pickup:{lat:-30,lon:-54,time:Date.now()}});
 return {prev,fresh,offer,ctx,s,desk,d,api,log,act:a=>ctx.mobilityAlternativeAction(a),
  panel:()=>ctx.mobilityAlternativePanel(s.detail),page:()=>ctx.mobilityPage()};
}
for(const mode of ['moto','carro'])for(const status of ['rejected','expired'])for(const direct of [true,false]){
 const {act,d,ctx,s,panel,page,prev,fresh,offer,log}=fixture(mode,status,direct);
 assert.match(page(),/data-alternative-preview/);
 assert.match(panel(),status==='expired'?/EXPIRADO/:/RECUSADO/);
 await Promise.all([act('preview'),act('preview')]);
 assert.equal(d.pickup,null);
 assert.deepEqual(log,[['next_preview',{request:prev.id}]]);
 const html=panel(),ticket=d.alternative.offer.ticket;
 for(const visible of ['Centro &lt;norte>','Vila Sul','Profissional &lt;seguro>','São Gabriel / RS','8,00','1,75','4,8','Enviar pedido de '+mode])assert.ok(html.includes(visible),visible);
 for(const secret of [prev.id,offer.listing,offer.revision,ticket,'<seguro>','<norte>'])assert.ok(!html.includes(secret));
 assert.doesNotMatch(page(),/data-direct-ride|data-dispatch="rider"/);
 await ctx.mobilityDispatchAction('preview');
 await Promise.all([act('confirm'),act('confirm')]);
 assert.deepEqual(log[1],['next_call',{request:prev.id,listing:offer.listing,revision:offer.revision,
  ticket,mode,city:offer.city,uf:offer.uf}]);
 assert.equal(log.length,2);assert.equal(d.pendingCall,null);assert.equal(s.detail.id,fresh.id);
 assert.equal(d.arrival,null);assert.equal(panel(),'');assert.match(d.message,/localizada/);
}
for(const change of [{role:'driver'},{status:'accepted'},{status:'completed'},{status:'cancelled'},
 {status:'requested'},{origin:'  '},{destination:'Centro <norte>'},{service:'outra'}]){
 const {prev,panel,act,log}=fixture();
 Object.assign(prev,change);assert.equal(panel(),'');await act('preview');assert.deepEqual(log,[]);
}
for(const kind of ['stale','sync','wrong','unsigned','busy','hidden','parallel']){
 const {panel,s,act,log,ctx,fresh}=fixture();
 if(kind==='stale')s.items=[];
 if(kind==='sync')s.syncUnavailable=true;
 if(kind==='wrong')s.id=uuid();
 if(kind==='unsigned')s.user=null;
 if(kind==='busy')s.busy=true;
 if(kind==='hidden')ctx.document.visibilityState='hidden';
 if(kind==='parallel')s.items.push(fresh);
 if(!['hidden','busy'].includes(kind))assert.equal(panel(),'');
 await act('preview');assert.deepEqual(log,[]);
}
{
 const {api,act,d,panel,log,offer,ctx}=fixture();
 api.next_preview=()=>({available:false});await act('preview');
 assert.match(panel(),/Nenhum outro mototaxista/);assert.doesNotMatch(panel(),/data-alternative-confirm/);
 api.next_preview=()=>({...offer,base:null,km:null,score:{average:5,count:2}});
 await act('preview');assert.match(panel(),/Valor a combinar/);assert.doesNotMatch(panel(),/avaliações/);
 const original=d.alternative.offer.ticket;
 await act('close');assert.equal(d.alternative,null);
 await act('preview');assert.notEqual(d.alternative.offer.ticket,original);
 d.alternative.offer.until=new Date(0).toISOString();ctx.mobilityDeskTick();
 assert.match(panel(),/venceu/);assert.doesNotMatch(panel(),/data-alternative-confirm/);
 await act('confirm');assert.deepEqual(log.map(x=>x[0]),['next_preview','next_preview','next_preview']);
}
for(const invalid of [{mode:'carro'},{listing:'?'},{uf:''},{revision:null},{base:-5},{km:null},
 {title:''},{city:''},{until:new Date(0).toISOString()}]){
 const {api,act,offer,panel,log}=fixture();
 api.next_preview=()=>({...offer,...invalid});await act('preview');
 assert.doesNotMatch(panel(),/data-alternative-confirm/);assert.equal(log.length,1);
}
{
 const {act,api,log,d,panel}=fixture();
 api.next_call=()=>({available:false});await act('preview');await act('confirm');
 assert.equal(d.alternative.offer,null);assert.match(panel(),/preço mudou/);
 assert.equal(d.pendingCall,null);assert.deepEqual(log.map(x=>x[0]),['next_preview','next_call']);
}
{
 const {act,api,log,d,ctx,s,fresh,offer,panel}=fixture('carro','expired',true);
 api.next_call=()=>{throw Error('response lost')};
 api.lookup=()=>{throw Error('offline')};
 await act('preview');const ticket=d.alternative.offer.ticket;
 await act('confirm');await act('confirm');await act('preview');
 assert.ok(d.pendingCall);assert.equal(panel(),'');assert.doesNotMatch(ctx.mobilityPage(),/data-direct-ride/);
 d.pickup={lat:-30,lon:-54,time:Date.now()};
 api.lookup=()=>({found:true,id:fresh.id});await ctx.mobilityCheckCall();
 assert.equal(s.detail.id,fresh.id);assert.equal(d.arrival,null);assert.equal(d.pendingCall,null);
 assert.deepEqual(log.map(x=>x[0]),['next_preview','next_call','lookup','lookup']);
 for(const [,args] of log.slice(2))assert.deepEqual(args,{listing:offer.listing,mode:'carro',ticket});
}
for(const reason of ['switch','hide','focus','active']){
 const {s,act,api,offer,ctx,desk,log,fresh}=fixture();
 let finish;
 api.next_preview=()=>new Promise(resolve=>{finish=resolve});
 const waiting=act('preview');
 if(reason==='switch'){ctx.mobilityClearSession();s.user={id:uuid()};}
 if(reason==='hide')ctx.document.visibilityState='hidden';
 if(reason==='focus')s.id=uuid();
 if(reason==='active')s.items.push(fresh);
 finish(offer);await waiting;
 assert.equal(desk().alternative,null);assert.equal(log.length,1);
}
console.log('PASS: another driver for both modes, direct links, expiry, refusal, visibility, route privacy, fresh consent and lost responses');
