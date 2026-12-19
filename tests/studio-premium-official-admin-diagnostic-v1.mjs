import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
const start=source.indexOf('// Studio Premium: official read-only finance entry.');
const end=source.indexOf('/* V1.192',start);
assert.ok(start>=0&&end>start);
const runtime={session:{user:{id:'11111111-1111-4111-8111-111111111111'}},data:{currentAdmin:{admin_role:'finance'}},section:'finance',refreshSeq:1,status:'ready'};
let workspace='summary',calls=[],resolve,mode='deferred',payload,code=200;
const context=vm.createContext({adminRuntime:runtime,adminReady:()=>runtime.status==='ready',adminFinanceWorkspaceCurrent:()=>workspace,adminRoleCanSection:()=>true,adminSensitiveReadCurrent:(s,r)=>runtime.session===s&&runtime.data.currentAdmin.admin_role===r,adminAccessToken:async()=> 'fixture',CHAMA_BACKEND:{url:'https://fixture.invalid',publishableKey:'fixture'},chamaFetch:async(url,options)=>{calls.push({url,options});if(mode==='deferred')return new Promise(ok=>resolve=ok);return {status:code,ok:code===200,json:async()=>payload};},render:()=>{},esc:String,adminMoney:String,formatDateTime:String});
vm.runInContext(source.slice(start,end),context);
const check=()=>vm.runInContext('adminStudioPremiumCheckProvider()',context),view=()=>vm.runInContext('adminStudioPremiumView()',context),state=()=>vm.runInContext('adminStudioPremiumState()',context);
const waitForCall=async expected=>{for(let i=0;i<100&&calls.length<expected;i++)await new Promise(ok=>setImmediate(ok));assert.equal(calls.length,expected,'transport must start before resolving the fixture');};
const good={source:'studio_canonical_receiver_read_v1',provider:'mercadopago',state:'verified',readOnly:true,moneyMoved:false,commercialRelease:false,checkedAt:new Date().toISOString()};
assert.match(view(),/Verificar integração existente/);assert.equal(calls.length,0);
let p=check();await waitForCall(1);await check();assert.equal(calls.length,1);assert.deepEqual(JSON.parse(calls[0].options.body),{action:'billing-provider-health',scope:'studio-central-receiver'});assert.equal(calls[0].options.method,'POST');assert.equal(calls[0].url,'https://fixture.invalid/functions/v1/admin-ops');
resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Recebedor único TAMÃO confirmado para o Studio/);assert.match(view(),/liberação comercial continua independente desta consulta/);
state().provider.checkedAt-=301000;assert.match(view(),/Consulta anterior expirada/);
p=check();await waitForCall(2);runtime.refreshSeq++;runtime.session={...runtime.session};resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Integração ainda não consultada/);
p=check();await waitForCall(3);runtime.session={...runtime.session};resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Integração ainda não consultada/);assert.equal(state().providerPending,false);
mode='immediate';payload={...good,secret:'fixture'};await check();assert.match(view(),/Recebedor único TAMÃO confirmado para o Studio/);assert.doesNotMatch(view(),/secret|fixture/);assert.deepEqual(Object.keys(state().provider).sort(),['checkedAt','state']);
payload={...good,state:'review'};await check();assert.match(view(),/identidade central ainda não foi confirmada/);

// The server can be slightly ahead of the browser clock. Exercise the view
// at fixed times, including both boundaries, without depending on real delays.
const base=Date.parse(good.checkedAt);
context.Date=class extends Date{static now(){return base;}};
const timed=(offset,state='verified')=>({...good,state,checkedAt:new Date(base+offset).toISOString()});
for(const offset of [1,4000,10000]){
 payload=timed(offset);await check();assert.match(view(),/Recebedor único TAMÃO confirmado/);assert.equal(state().provider.checkedAt,base);
}
payload=timed(10001);await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);
payload=timed(-300000);await check();assert.match(view(),/Recebedor único TAMÃO confirmado/);assert.equal(state().provider.checkedAt,base-300000);
payload=timed(-300001);await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);
payload=timed(5000,'review');await check();assert.match(view(),/identidade central ainda não foi confirmada/);
runtime.pollPending=true;runtime.refreshSeq++;assert.match(view(),/identidade central ainda não foi confirmada/);
payload=timed(-4000);await check();
const beforePoll=calls.length;
state().data={private:true};runtime.refreshSeq++;
assert.match(view(),/Recebedor único TAMÃO confirmado/);assert.equal(state().data,null);
assert.equal(calls.length,beforePoll);assert.equal(state().provider.checkedAt,base-4000);
state().provider.checkedAt=base-300001;runtime.refreshSeq++;assert.match(view(),/Integração ainda não consultada/);
await check();runtime.refreshSeq++;runtime.data.currentAdmin.admin_role='superadmin';assert.match(view(),/Integração ainda não consultada/);
await check();runtime.refreshSeq++;const priorSession=runtime.session;
runtime.session={user:{id:'22222222-2222-4222-8222-222222222222'}};assert.match(view(),/Integração ainda não consultada/);
runtime.session=priorSession;runtime.data.currentAdmin.admin_role='finance';await check();runtime.pollPending=false;runtime.refreshSeq++;
assert.match(view(),/Integração ainda não consultada/);
delete context.Date;
for(const invalid of [{source:'old_health'},{provider:'woovi'},{moneyMoved:true},{commercialRelease:true},{readOnly:false},{state:'unknown'},{readOnly:undefined}]){payload={...good,...invalid};await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);assert.doesNotMatch(view(),/Recebedor único TAMÃO confirmado/);}
for(const checkedAt of [null,'invalid',new Date(Date.now()-301000).toISOString(),new Date(Date.now()+60000).toISOString()]){payload={...good,checkedAt};await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);}
code=503;await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);
code=403;await check();assert.match(view(),/sessão não autorizou/);
const count=calls.length;runtime.data.currentAdmin.admin_role='support';assert.equal(view(),'');await check();assert.equal(calls.length,count);
runtime.data.currentAdmin.admin_role='finance';workspace='billing';await check();assert.equal(calls.length,count);
console.log('STUDIO_PREMIUM_OFFICIAL_ADMIN_DIAGNOSTIC_OK');

const edge=readFileSync(new URL('../supabase/functions/admin-ops/index.ts',import.meta.url),'utf8');
const a=edge.indexOf('if(action==="billing-provider-health"){'),b=edge.indexOf('if(action==="finance-lab-live-readiness"',a);
assert.ok(a>=0&&b>a);
const block=edge.slice(a,b).replaceAll('(key:string)=>','(key)=>');
let proofKind='verified',role='finance',proofCalls=0,legacyCalls=0;
const server=vm.createContext({action:'billing-provider-health',adminAccess:{admin_role:role},body:{action:'billing-provider-health',scope:'studio-central-receiver'},Deno:{env:{get:()=>undefined}},verifyPlatformMercadoPagoReceiver:async()=>{proofCalls++;return {kind:proofKind,account:{token:'must not leak'}};},json:(data,status)=>({data,status}),origin:null,admin:{},billingProviderHealth:async()=>{legacyCalls++;return {legacy:true};},DomainError:class extends Error{constructor(code,message,status){super(message);this.code=code;this.status=status;}}});
vm.runInContext('this.run=async()=>{'+block+'}',server);
let reply=await server.run();assert.equal(reply.data.state,'verified');assert.equal(reply.data.moneyMoved,false);assert.equal(reply.data.commercialRelease,false);assert.equal(Object.hasOwn(reply.data,'account'),false);
proofKind='review';reply=await server.run();assert.equal(reply.data.state,'review');
server.adminAccess.admin_role='support';await assert.rejects(()=>server.run(),e=>e.code==='ADMIN_PERMISSION_DENIED');assert.equal(proofCalls,2);
server.adminAccess.admin_role='superadmin';server.body={action:'billing-provider-health',scope:'studio-central-receiver',extra:true};await assert.rejects(()=>server.run(),e=>e.code==='INVALID_REQUEST');assert.equal(proofCalls,2);
server.body={action:'billing-provider-health'};reply=await server.run();assert.equal(reply.data.legacy,true);assert.equal(legacyCalls,1);
console.log('PASS: canonical read-only receiver diagnostic; finance role, no identifier/token leak, legacy callers unchanged.');
