import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../js/mobility.js',import.meta.url),'utf8');
const listing=crypto.randomUUID(),revision=crypto.randomUUID(),ticket=crypto.randomUUID(),id=crypto.randomUUID();
const city={city:'sao-gabriel',uf:'RS',name:'São Gabriel'};
const base={mode:'moto',listing,revision,ticket,city:city.city,uf:city.uf,origin:'Centro',destination:'Vila Sul'};
const record={id,role:'rider',origin:base.origin,destination:base.destination,service:base.mode,status:'requested',
 expires_at:new Date(Date.now()+600000).toISOString()};
const receipt={found:true,id};
function fixture(){
 const doc={visibilityState:'visible',querySelector:()=>null,getElementById:()=>null,
  createElement:()=>({}),head:{appendChild(){}},addEventListener(){}};
 const ctx=vm.createContext({document:doc,URL,URLSearchParams,Date,crypto,render(){},esc:x=>String(x),
  route:()=>'mobility',location:{search:'?modalidade=moto',hash:'#mobility',origin:'https://test.invalid',pathname:'/'}});
 vm.runInContext(source,ctx);
 const desk=()=>vm.runInContext('mobilityDesk',ctx);
 const state=vm.runInContext('mobilityRuntime',ctx),d=desk();
 const log=[],unexpected=[];
 const api={lookup:()=>receipt,call:()=>{throw Error('transport failed after submit')},
  snapshot:()=>record,list:()=>[record]};
 const client={async rpc(name,params){
  if(name==='mobility_my_requests')return {data:await api.list()};
  if(name==='mobility_snapshot')return {data:await api.snapshot()};
  if(name!=='mobility_dispatch_v1')unexpected.push(name);
  const {p_action:action,p_args:args}=params;
  log.push(action);
  if(action==='lookup'){
   if(Object.keys(args).sort().join()!=='listing,mode,ticket'||args.listing!==listing||args.ticket!==ticket||args.mode!==base.mode)
    unexpected.push('non-exact lookup');
  }else if(action!=='call')unexpected.push(action);
  return {data:await api[action](args)};
 }};
 Object.assign(state,{user:{id:crypto.randomUUID()},client,phase:'ready'});
 Object.assign(d,{phase:'ready',loaded:'/',info:{cities:[city],listings:[],available:[{...city,mode:'moto'}]},
  rider:{mode:'moto',city:'RS/sao-gabriel',origin:base.origin,destination:base.destination},
  offer:{listing,revision,until:new Date(Date.now()+60000).toISOString(),args:{...base}}});
 return {ctx,state,desk,d,api,log,unexpected,send:()=>ctx.mobilityDispatchAction('call')};
}
{
 const {d,state,log,unexpected,send}=fixture();
 await send();
 assert.deepEqual(log,['call','lookup']);assert.deepEqual(unexpected,[]);
 assert.equal(d.pendingCall,null);assert.equal(state.detail.id,id);
 assert.match(d.message,/Solicitação localizada/);
}
{
 const {api,log,d,send}=fixture();
 let count=0;
 api.call=()=>({id});
 api.snapshot=()=>++count===1?null:record;
 await send();
 assert.equal(count,2);assert.deepEqual(log,['call','lookup']);
 assert.equal(d.pendingCall,null);assert.match(d.message,/Solicitação localizada/);
}
for(const invalid of [{role:'driver'},{service:'carro'},{origin:'Outra região'},{destination:'Centro'},{status:'unrecognized'},{id:crypto.randomUUID()}]){
 const {api,ctx,d,log,send}=fixture();
 api.snapshot=()=>({...record,...invalid});
 await send();
 assert.ok(d.pendingCall);assert.doesNotMatch(d.message,/localizada/);
 const panel=ctx.mobilityDispatchPanel(false,null);
 assert.match(panel,/Conferir meu pedido/);
 for(const hidden of [ticket,listing,id,'Vila Sul','Enviar pedido'])assert.ok(!panel.includes(hidden));
 await send();await ctx.mobilityDispatchAction('preview');
 assert.deepEqual(log,['call','lookup']);
}
{
 const {api,d,log,send}=fixture();
 api.lookup=()=>({found:false});api.list=()=>[];
 await send();
 assert.equal(d.pendingCall,null);assert.equal(d.offer,null);
 assert.equal(d.rider.destination,'Vila Sul');assert.match(d.message,/não apareceu/);
 assert.deepEqual(log,['call','lookup']);
}
{
 const {ctx,d,api,state,send,log,unexpected}=fixture();
 api.lookup=()=>{throw Error('offline')};
 await send();
 assert.equal(d.pendingCall.checks,1);
 ctx.document.visibilityState='hidden';d.pendingCall.next=0;
 ctx.mobilityDeskTick();await ctx.mobilityCheckCall();
 assert.deepEqual(log,['call','lookup']);
 ctx.document.visibilityState='visible';
 d.loaded=ctx.mobilityDeskKey();
 for(let i=0;i<5;i++){
  d.pendingCall.next=0;ctx.mobilityDeskTick();
  await new Promise(done=>setImmediate(done));
 }
 assert.deepEqual(log,['call','lookup','lookup','lookup'],'auto-checks must stop after three reads');
 api.lookup=()=>receipt;
 await Promise.all([ctx.mobilityCheckCall(),ctx.mobilityCheckCall()]);
 assert.equal(d.pendingCall,null);assert.equal(state.detail.id,id);
 assert.deepEqual(log,['call','lookup','lookup','lookup','lookup']);
 assert.deepEqual(unexpected,[]);
}
{
 const {api,ctx,desk,state,send,log}=fixture();
 let finish,started;
 const waiting=new Promise(resolve=>{started=resolve});
 api.lookup=()=>new Promise(resolve=>{finish=resolve;started()});
 const inFlight=send();await waiting;
 ctx.mobilityClearSession();state.user={id:crypto.randomUUID()};
 finish(receipt);await inFlight;
 assert.equal(desk().pendingCall,null);assert.equal(desk().rider.origin,undefined);
 assert.equal(state.id,'');assert.equal(state.detail,null);
 assert.deepEqual(log,['call','lookup']);
}
for(const [error,expected] of [['MOBILITY_ACTIVE_REQUEST_EXISTS',/em andamento/],['MOBILITY_RATE_LIMIT',/cinco pedidos/]]){
 const {api,log,send,d}=fixture();
 api.call=()=>{throw Error(error)};await send();
 assert.deepEqual(log,['call']);assert.match(d.message,expected);assert.equal(d.pendingCall,null);
}
console.log('PASS: lost call, delayed readback, exact receipt, mismatched snapshot, bounded recheck, no resubmit, account switch and definite errors');
