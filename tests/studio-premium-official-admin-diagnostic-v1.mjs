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
const good={provider:'mercadopago',ok:true,status:'healthy',credentialValid:true,accountBound:true,apiStatus:200,checkedAt:new Date().toISOString()};
assert.match(view(),/Verificar integração existente/);assert.equal(calls.length,0);
let p=check();await waitForCall(1);await check();assert.equal(calls.length,1);assert.deepEqual(JSON.parse(calls[0].options.body),{action:'billing-provider-health'});assert.equal(calls[0].options.method,'POST');assert.equal(calls[0].url,'https://fixture.invalid/functions/v1/admin-ops');
resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Integração Mercado Pago da plataforma confirmada/);assert.match(view(),/vínculo do recebedor e a liberação comercial do Studio ainda precisam ser confirmados/);
state().provider.checkedAt-=301000;assert.match(view(),/Consulta anterior expirada/);
p=check();await waitForCall(2);runtime.refreshSeq++;runtime.session={...runtime.session};resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Integração ainda não consultada/);
p=check();await waitForCall(3);runtime.session={...runtime.session};resolve({status:200,ok:true,json:async()=>good});await p;assert.match(view(),/Integração ainda não consultada/);assert.equal(state().providerPending,false);
mode='immediate';payload={...good,secret:'fixture'};await check();assert.match(view(),/Integração Mercado Pago da plataforma confirmada/);assert.doesNotMatch(view(),/secret|fixture/);assert.deepEqual(Object.keys(state().provider).sort(),['checkedAt','state']);
payload={...good,provider:'woovi'};await check();assert.match(view(),/provedor ativo não foi identificado como Mercado Pago/);
for(const invalid of [{accountBound:false},{credentialValid:false},{ok:false},{status:'unavailable'},{apiStatus:401},{accountBound:undefined}]){payload={...good,...invalid};await check();assert.match(view(),/consulta central exige revisão/);assert.doesNotMatch(view(),/plataforma confirmada/);}
for(const checkedAt of [null,'invalid',new Date(Date.now()-301000).toISOString(),new Date(Date.now()+60000).toISOString()]){payload={...good,checkedAt};await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);}
code=503;await check();assert.match(view(),/Diagnóstico financeiro central indisponível/);
code=403;await check();assert.match(view(),/sessão não autorizou/);
const count=calls.length;runtime.data.currentAdmin.admin_role='support';assert.equal(view(),'');await check();assert.equal(calls.length,count);
runtime.data.currentAdmin.admin_role='finance';workspace='billing';await check();assert.equal(calls.length,count);
console.log('STUDIO_PREMIUM_OFFICIAL_ADMIN_DIAGNOSTIC_OK');
