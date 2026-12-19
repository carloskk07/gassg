import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_EXTRA_EDGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const vars=Object.fromEntries(execFileSync('supabase',['status','-o','env'],{encoding:'utf8',timeout:30000}).split('\n').map(l=>{const m=l.match(/^([A-Z_]+)=(.*)$/);return m?[m[1],m[2].replace(/^["']|["']$/g,'')]:null}).filter(Boolean));
const base=(vars.API_URL||vars.SUPABASE_URL||'').replace(/\/$/,'');
const anon=vars.ANON_KEY||vars.SUPABASE_ANON_KEY||'',service=vars.SERVICE_ROLE_KEY||vars.SUPABASE_SERVICE_ROLE_KEY||'';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):54321$/);assert.ok(anon.length>25&&service.length>25);
const psql=args=>execFileSync('psql',['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--tuples-only','--no-align','--quiet',...args],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},timeout:45000}).trim();
const sql=s=>psql(['--command='+s]);
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
async function http(path,{key=anon,token,body,method='POST',origin}={}){
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;if(origin)headers.Origin=origin;
 const res=await fetch(base+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
 return {status:res.status,data:await res.json().catch(()=>null),cache:res.headers.get('cache-control')};
}
async function rpc(name,args){const r=await http('/rest/v1/rpc/'+name,{key:service,token:service,body:args});assert.equal(r.status,200,'local RPC '+name);return r.data;}
async function actor(){
 const email='studio-extra-ci-'+randomUUID()+'@example.org',password='Local!'+randomUUID();
 const created=await http('/auth/v1/admin/users',{key:service,token:service,body:{email,password,email_confirm:true}});
 assert.ok([200,201].includes(created.status),'create disposable identity');
 const login=await http('/auth/v1/token?grant_type=password',{body:{email,password}});assert.equal(login.status,200);
 return {id:created.data.id,token:login.data.access_token,relogin:async()=>{const fresh=await http('/auth/v1/token?grant_type=password',{body:{email,password}});assert.equal(fresh.status,200);assert.equal(fresh.data.user.id,created.data.id);assert.notEqual(fresh.data.access_token,login.data.access_token);return {id:created.data.id,token:fresh.data.access_token};}};
}
// Exercise the actual hosted entrypoints in the disposable gateway BEFORE
// installing any candidate tables. Defaults must not depend on database state.
for(const [slug,origin,body] of [
 ['studio-premium-admin','https://admin.tamao.com.br',{days:30}],
 ['studio-premium-catalog','https://tamao.com.br',{action:'catalog'}],
 ['studio-extra','https://tamao.com.br',{action:'list'}],
 ['studio-premium-checkout','https://tamao.com.br',{action:'request',orderId:randomUUID()}]
]){
 const path='/functions/v1/'+slug;
 const missing=await http(path,{origin,body});
 const privateEndpoint=slug!=='studio-premium-catalog';
 if(privateEndpoint){
  assert.equal(missing.status,401,slug+' missing session');
  assert.deepEqual(missing.data,{error:'LOGIN_REQUIRED'});
  assert.equal(missing.cache,'private, no-store');
 }
 // A syntactically present test header must still stop at the disabled
 // switch. It must not reach Auth or require any commercial tables.
 const closed=privateEndpoint?await http(path,{origin,body,token:'local-gate-fixture'}):missing;
 assert.equal(closed.status,503,slug+' default closed');
 assert.deepEqual(closed.data,{error:'UNAVAILABLE'});
 assert.equal(closed.cache,'private, no-store');
 assert.equal((await http(path,{origin:'https://evil.example',body})).status,403);
 assert.equal((await http(path,{origin,method:'GET'})).status,405);
 assert.equal((await http(path,{origin,method:'OPTIONS'})).status,204);
}
console.log('STUDIO_SESSION_GATE_OK: 401 for missing sessions on three private routes, disabled gate 503 preserved, origin 403, method 405, OPTIONS 204.');
console.log('STUDIO_OFFICIAL_EDGE_CLOSED_OK: actual hosted entrypoints, no schema/provider access, origin and method checks');
const doc={version:1,theme:'forest',title:'Projeto privado CI',subtitle:'',blocks:[]};
const edge=(actor,body,origin='https://tamao.com.br')=>http('/functions/v1/studio-extra-candidate',{token:actor?.token,body,origin});
assert.equal(sql("select to_regclass('public.studio_extra_projects_candidate_v1') is null"),'t');
psql(['--single-transaction','-f','scripts/studio-premium-ledger-candidate.sql','-f','scripts/studio-premium-guarded-intent-candidate.sql','-f','scripts/studio-premium-receipt-bridge-candidate.sql','-f','scripts/studio-extra-projects-candidate.sql']);
sql("notify pgrst, 'reload schema'");
const a=await actor(),b=await actor();
let ready=false;
for(let i=0;i<30;i++){
 const r=await http('/rest/v1/rpc/studio_extra_list_candidate_v1',{key:service,token:service,body:{p_owner:a.id}});
 if(r.status===200){ready=true;break;}await new Promise(ok=>setTimeout(ok,500));
}
assert.ok(ready,'disposable PostgREST schema not ready');
assert.equal((await edge(null,{action:'list'})).status,401);
assert.equal((await edge({token:'invalid-token'},{action:'list'})).status,401);
assert.equal((await edge(a,{action:'list'},'https://evil.example')).status,403);
const empty=await edge(a,{action:'list'});assert.equal(empty.status,200);assert.equal(empty.cache,'private, no-store');assert.deepEqual(empty.data.projects,[]);
// Exercise the already deployed free Studio contract through the local Edge
// before and after the Premium fixture; the candidate must not affect it.
const freeEdge=(actor,body)=>http('/functions/v1/studio-private',{token:actor?.token,body,origin:'https://tamao.com.br'});
const free=await freeEdge(a,{action:'create',requestId:randomUUID(),slug:'extra-free-ci-'+randomUUID().slice(0,12),document:doc});
assert.equal(free.status,200);assert.equal(free.data.page.revision,1);
const id=randomUUID(),create={action:'create',projectId:id,requestId:randomUUID(),document:doc};
assert.equal((await edge(a,create)).status,403);
const catalog=(identity,body,origin='https://tamao.com.br')=>http('/functions/v1/studio-premium-catalog-candidate',{token:identity?.token,body,origin});
const emptyCatalog=await catalog(a,{action:'catalog'});
assert.equal(emptyCatalog.status,200);assert.equal(emptyCatalog.cache,'private, no-store');
assert.deepEqual(emptyCatalog.data,{source:'studio_premium_catalog_candidate_v1',offer:null,intentAvailable:false});
const offer=randomUUID();
sql("insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values("+q(offer)+",'studio_extra_projects','fixture-edge','fixture-terms',1990,30); update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true");

 // Real gateway and Auth, but deliberately no real provider POST. The
 // request claims once, even with simultaneous authenticated requests.
 const offerResponse=await catalog(a,{action:'catalog'});
 assert.equal(offerResponse.status,200);
 assert.deepEqual(offerResponse.data,{source:'studio_premium_catalog_candidate_v1',offer:{id:offer,productKey:'studio_extra_projects',policyVersion:'fixture-edge',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'},intentAvailable:true});
 const intent={action:'intent',offerId:offer,policyVersion:'fixture-edge',termsVersion:'fixture-terms',requestId:randomUUID(),termsAccepted:true};
 assert.equal((await catalog(null,intent)).status,401);
 assert.equal((await catalog({token:'invalid-token'},intent)).status,401);
 assert.equal((await catalog(a,intent,'https://evil.example')).status,403);
 assert.equal((await catalog(a,{...intent,ownerId:b.id})).status,400);
 assert.equal((await catalog(a,{...intent,priceCents:1})).status,400);
 assert.equal((await catalog(a,{...intent,termsAccepted:false})).status,400);
 assert.equal((await catalog(a,{...intent,termsVersion:'old'})).status,409);
 const unauthorizedIntent=await http('/rest/v1/rpc/studio_premium_intent_candidate_v1',{token:b.token,body:{p_owner:a.id,p_key:intent.requestId,p_offer:offer,p_terms:'fixture-terms'}});
 assert.ok([401,403,404].includes(unauthorizedIntent.status));
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=false");
 assert.equal((await catalog(a,intent)).status,503);
 assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1"),'0');
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=true");
 const aFresh=await a.relogin();
 const alternate={...intent,requestId:randomUUID()};
 const raceIntent=await Promise.all([catalog(a,intent),catalog(aFresh,alternate)]);
 assert.deepEqual(raceIntent.map(r=>r.status).sort((x,y)=>x-y),[200,409]);
 const rejected=raceIntent.find(r=>r.status===409);assert.deepEqual(rejected.data,{error:'ORDER_EXISTS'});
 if(raceIntent[1].status===200)intent.requestId=alternate.requestId;
 const concurrent=await Promise.all([catalog(a,intent),catalog(aFresh,intent)]);
 assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1"),'1');
 assert.deepEqual((await catalog(aFresh,{...intent,requestId:randomUUID()})).data,{error:'ORDER_EXISTS'});
 console.log('STUDIO_PREMIUM_CROSS_DEVICE_INTENT_OK: distinct real sessions and keys, one order, exact replay and explicit history recovery');
 for(const r of concurrent){assert.equal(r.status,200);assert.equal(r.data.state,'intent_created');assert.equal(r.cache,'private, no-store');}
 assert.deepEqual(concurrent[0].data,concurrent[1].data);
 const checkoutOrder=concurrent[0].data.orderId;
 const historyBody={action:'history',cursor:null};
 const ownHistory=await catalog(a,historyBody);
 assert.equal(ownHistory.status,200);assert.equal(ownHistory.cache,'private, no-store');
 assert.equal(ownHistory.data.orders.length,1);assert.equal(ownHistory.data.nextCursor,null);
 const own=ownHistory.data.orders[0];
 assert.deepEqual(own,{id:checkoutOrder,createdAt:own.createdAt,productKey:'studio_extra_projects',grossCents:1990,durationDays:30,currency:'BRL',state:'awaiting_payment'});
 assert.deepEqual((await catalog(b,historyBody)).data.orders,[]);
 assert.equal((await catalog(null,historyBody)).status,401);
 assert.equal((await catalog(a,{...historyBody,ownerId:b.id})).status,400);
 assert.equal((await catalog(a,{action:'history',cursor:{createdAt:'invalid',id:checkoutOrder}})).status,400);
 assert.deepEqual((await catalog(a,{action:'history',cursor:{createdAt:own.createdAt,id:own.id}})).data.orders,[]);
 // History remains readable with purchasing disabled.
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=false");
 assert.deepEqual((await catalog(a,historyBody)).data,ownHistory.data);
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=true");
 assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1 where id="+q(checkoutOrder)+" and owner_id="+q(a.id)+" and request_key="+q(intent.requestId)+" and offer_id="+q(offer)),'1');
 assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1"),'1');
 assert.equal(sql("select count(*) from public.studio_premium_receipts_candidate_v1"),'0');
 assert.equal(sql("select count(*) from public.studio_premium_grants_candidate_v1"),'0');
 assert.deepEqual((await catalog(a,intent)).data,concurrent[0].data);
 console.log('STUDIO_PREMIUM_REAL_AUTH_CATALOG_OK: real Auth, gateway, explicit offer, versioned consent, DB gate, concurrent exact replay and no receipts or grants');
 await rpc('studio_premium_anchor_candidate_v1',{p_order:checkoutOrder,p_owner:a.id,p_seller:'123456789'});
 const checkoutBody={action:'request',orderId:checkoutOrder};
 const checkoutEdge=(actor,body,origin='https://tamao.com.br')=>http('/functions/v1/studio-premium-checkout-candidate',{token:actor?.token,body,origin});
 assert.equal((await checkoutEdge(null,checkoutBody)).status,401);
 assert.equal((await checkoutEdge({token:'invalid-token'},checkoutBody)).status,401);
 assert.equal((await checkoutEdge(a,checkoutBody,'https://evil.example')).status,403);
 assert.equal((await checkoutEdge(a,{...checkoutBody,ownerId:b.id})).status,400);
 const foreign=await checkoutEdge(b,checkoutBody);
 assert.equal(foreign.status,200);assert.equal(foreign.data.state,'review');
 assert.equal(sql("select count(*) from public.studio_premium_issuance_claims_candidate_v1 where order_id="+q(checkoutOrder)),'0');
 const forbidden=await http('/rest/v1/rpc/studio_premium_claim_issuance_candidate_v1',{token:b.token,body:{p_order:checkoutOrder,p_owner:a.id,p_seller:'123456789'}});
 assert.ok([401,403,404].includes(forbidden.status));
 const attempt=await Promise.all([checkoutEdge(a,checkoutBody),checkoutEdge(a,checkoutBody)]);
 for(const r of attempt){assert.equal(r.status,200);assert.equal(r.data.state,'recover');assert.equal(r.cache,'private, no-store');}
 assert.equal(sql("select count(*) from public.studio_premium_issuance_claims_candidate_v1 where order_id="+q(checkoutOrder)),'1');
 assert.equal((await checkoutEdge(a,checkoutBody)).data.state,'recover');
 const recoveredCheckout=await checkoutEdge(a,{action:'recover',orderId:checkoutOrder});
 assert.equal(recoveredCheckout.status,200);assert.equal(recoveredCheckout.data.state,'recover');
 assert.equal(sql("select count(*) from public.studio_premium_receipts_candidate_v1 where order_id="+q(checkoutOrder)),'0');
 assert.equal(sql("select count(*) from public.studio_premium_grants_candidate_v1 where order_id="+q(checkoutOrder)),'0');
 console.log('STUDIO_PREMIUM_REAL_AUTH_CHECKOUT_OK: real Auth, gateway, quota, owner isolation, atomic one-shot claim, no real PSP network or fabricated receipt');


 // Separate local-only provider fixtures, never in candidate migrations.
 // PostgreSQL supplies immutable order binding, and the Edge invokes
 // canonical verification, receipt recording and product delivery itself.
 sql("create table public.studio_premium_ci_provider_fixture(payment_id text primary key,reference text not null,payload jsonb not null); alter table public.studio_premium_ci_provider_fixture enable row level security; revoke all on public.studio_premium_ci_provider_fixture from public,anon,authenticated,service_role; grant select on public.studio_premium_ci_provider_fixture to service_role; notify pgrst, 'reload schema'");
 const liveOrder=await rpc('studio_premium_intent_candidate_v1',{p_owner:b.id,p_key:randomUUID(),p_offer:offer,p_terms:'fixture-terms'});
 const liveRef=await rpc('studio_premium_anchor_candidate_v1',{p_order:liveOrder,p_owner:b.id,p_seller:'123456789'});
 const liveBody={action:'recover',orderId:liveOrder};
 const liveEdge=(actor,body)=>http('/functions/v1/studio-premium-reconcile-candidate',{token:actor?.token,body,origin:'https://tamao.com.br'});
 const created=new Date().toISOString();
 const remote={id:'1234567898',external_reference:liveRef,collector_id:123456789,transaction_amount:19.90,currency_id:'BRL',payment_method_id:'pix',live_mode:true,date_created:created,date_approved:created,status:'approved',status_detail:'accredited',transaction_amount_refunded:0};
 sql("insert into public.studio_premium_ci_provider_fixture(payment_id,reference,payload) values("+q(remote.id)+","+q(liveRef)+","+q(JSON.stringify(remote))+"::jsonb)");
 let fixtureReady=false;
 for(let i=0;i<30;i++){
  const r=await http('/rest/v1/studio_premium_ci_provider_fixture?select=payment_id',{key:service,token:service,method:'GET'});
  if(r.status===200){fixtureReady=true;break;}await new Promise(ok=>setTimeout(ok,500));
 }
 assert.ok(fixtureReady,'disposable provider fixture schema ready');
 assert.equal((await liveEdge(a,liveBody)).data.state,'review');
 assert.equal(sql("select count(*) from public.studio_premium_receipts_candidate_v1 where order_id="+q(liveOrder)),'0');
 const reconciled=await liveEdge(b,liveBody);
 assert.equal(reconciled.status,200);assert.deepEqual(reconciled.data,{source:'studio_premium_checkout_candidate_v1',state:'access_active'});
 assert.equal((await liveEdge(b,liveBody)).data.state,'access_active');
 assert.equal(sql("select count(*) from public.studio_premium_grants_candidate_v1 where order_id="+q(liveOrder)+" and state='active'"),'1');
 assert.equal(sql("select count(*) from public.studio_premium_receipt_events_candidate_v1 where order_id="+q(liveOrder)),'1');
 sql("update public.studio_premium_ci_provider_fixture set payload="+q(JSON.stringify({...remote,status:'refunded',status_detail:'refunded',transaction_amount_refunded:19.9}))+"::jsonb where payment_id="+q(remote.id));
 assert.equal((await liveEdge(b,liveBody)).data.state,'reversed');
 assert.equal(sql("select count(*) from public.studio_premium_grants_candidate_v1 where order_id="+q(liveOrder)+" and state='revoked' and reversed_cents=1990"),'1');
 sql("update public.studio_premium_ci_provider_fixture set payload="+q(JSON.stringify(remote))+"::jsonb where payment_id="+q(remote.id));
 assert.equal((await liveEdge(b,liveBody)).data.state,'reversed');
 console.log('STUDIO_PREMIUM_REAL_AUTH_RECONCILIATION_OK: local PSP fixture, real JWT and gateway, receipt, product-specific grant, exact replay and terminal refund');

const order=await rpc('studio_premium_intent_candidate_v1',{p_owner:a.id,p_key:randomUUID(),p_offer:offer,p_terms:'fixture-terms'});
const ref=await rpc('studio_premium_anchor_candidate_v1',{p_order:order,p_owner:a.id,p_seller:'123456789'});
const paidAt=sql("select clock_timestamp()");
const evidence={p_order:order,p_owner:a.id,p_reference:ref,p_seller:'123456789',p_payment:'1234567890',p_event:'a'.repeat(64),p_currency:'BRL',p_amount:1990,p_status:'confirmed',p_reversed:0,p_disputed:false,p_confirmed:paidAt};
assert.equal(await rpc('studio_premium_record_receipt_candidate_v1',evidence),'confirmed');
const confirmedStatus=await checkoutEdge(a,{action:'recover',orderId:order});assert.equal(confirmedStatus.status,200);assert.deepEqual(confirmedStatus.data,{source:'studio_premium_checkout_candidate_v1',state:'payment_confirmed'});
assert.equal((await checkoutEdge(b,{action:'recover',orderId:order})).data.state,'review');
assert.equal((await edge(a,create)).status,403,'receipt alone must not grant access');
// Synthetic independently delivered grant only, not a real payment.
assert.equal(await rpc('studio_premium_apply_candidate_v1',{p_order:order,p_owner:a.id,p_payment:'1234567890',p_event:'fixture-edge-delivery',p_action:'deliver',p_amount:1990}),'applied');
const activeStatus=await checkoutEdge(a,{action:'recover',orderId:order});assert.deepEqual(activeStatus.data,{source:'studio_premium_checkout_candidate_v1',state:'access_active'});
const first=await edge(a,create);assert.equal(first.status,200);assert.equal(first.data.project.revision,1);assert.deepEqual(await edge(a,create),first);
assert.deepEqual((await edge(b,{action:'list'})).data.projects,[]);
assert.equal((await edge(b,{action:'read',projectId:id})).status,404);
assert.equal((await edge(a,{action:'list',ownerId:b.id})).status,400);
const save=title=>({action:'save',projectId:id,requestId:randomUUID(),expectedRevision:1,document:{...doc,title}});
assert.equal((await edge(b,save('Outro titular'))).status,404);
const race=await Promise.all([edge(a,save('A')),edge(a,save('B'))]);assert.deepEqual(race.map(x=>x.status).sort((x,y)=>x-y),[200,409]);
const saved=await edge(a,{action:'read',projectId:id});assert.equal(saved.status,200);assert.equal(saved.data.project.revision,2);
assert.equal(Object.hasOwn(saved.data.project,'owner_id'),false);
const unauthorized=await http('/rest/v1/rpc/studio_extra_list_candidate_v1',{token:b.token,body:{p_owner:a.id}});
assert.ok([401,403,404].includes(unauthorized.status),'direct browser RPC denied');
const unauthorizedWrite=await http('/rest/v1/rpc/studio_extra_write_candidate_v1',{token:b.token,body:{p_owner:a.id,p_id:id,p_action:'delete',p_key:randomUUID(),p_expected:2,p_document:null}});
assert.ok([401,403,404].includes(unauthorizedWrite.status),'direct browser write RPC denied');
assert.deepEqual(await edge(a,{action:'read',projectId:id}),saved);
const {testExtraRealBrowser}=await import('./isolated-studio-extra-workspace-real-browser.mjs');
await testExtraRealBrowser({base,anon,a,b,aFresh,id,order,checkoutOrder,liveOrder,revoke:async()=>{assert.equal(await rpc('studio_premium_record_receipt_candidate_v1',{...evidence,p_event:'b'.repeat(64),p_status:'refunded',p_reversed:1990}),'revoked');}});
assert.equal(await rpc('studio_premium_record_receipt_candidate_v1',{...evidence,p_event:'c'.repeat(64)}),'revoked');
const reversedStatus=await checkoutEdge(a,{action:'recover',orderId:order});assert.deepEqual(reversedStatus.data,{source:'studio_premium_checkout_candidate_v1',state:'reversed'});
const historyAfter=await catalog(a,{action:'history',cursor:null});
assert.equal(historyAfter.status,200);
assert.deepEqual(historyAfter.data.orders.map(r=>[r.id,r.state]),[[order,'reversed'],[checkoutOrder,'awaiting_payment']]);
const otherHistory=await catalog(b,{action:'history',cursor:null});
assert.equal(otherHistory.status,200);assert.deepEqual(otherHistory.data.orders.map(r=>[r.id,r.state]),[[liveOrder,'reversed']]);
assert.ok(!JSON.stringify(historyAfter.data).includes(a.id)&&!JSON.stringify(historyAfter.data).includes(b.id)&&!JSON.stringify(historyAfter.data).includes('1234567890'));
console.log('STUDIO_PREMIUM_REAL_AUTH_HISTORY_OK: scoped read, cursor, disabled purchase, canonical status and no provider identifiers');
assert.deepEqual(await edge(a,{action:'read',projectId:id}),saved);
const preserved=await edge(a,{action:'list'});
assert.equal(preserved.status,200);assert.equal(preserved.data.projects.length,1);
assert.equal(preserved.data.projects[0].id,id);
const freeAfter=await freeEdge(a,{action:'mine'});
assert.deepEqual(freeAfter.data.page,free.data.page);
const freeSave=await freeEdge(a,{action:'save',documentId:free.data.page.id,requestId:randomUUID(),expectedRevision:1,document:{...doc,title:'Projeto gratuito preservado'}});
assert.equal(freeSave.status,200);assert.equal(freeSave.data.page.revision,2);
assert.equal((await edge(a,{...save('Bloqueado'),expectedRevision:2})).status,403);
assert.equal((await edge(a,{...create,projectId:randomUUID(),requestId:randomUUID()})).status,403);
const del={action:'delete',projectId:id,requestId:randomUUID(),expectedRevision:2,confirmDelete:true};
assert.equal((await edge(a,{...del,confirmDelete:false})).status,400);
assert.equal((await edge(b,del)).status,404);
assert.deepEqual((await edge(a,del)).data.project,null);
assert.deepEqual((await edge(a,del)).data.project,null);
assert.equal((await edge(a,{action:'read',projectId:id})).status,404);
assert.deepEqual((await edge(a,{action:'list'})).data.projects,[]);
assert.equal(sql("select count(*) from public.studio_extra_projects_candidate_v1 where id="+q(id)+" and deleted and draft is null"),'1');
console.log('STUDIO_EXTRA_REAL_EDGE_CANDIDATE_OK: real local Auth and gateway, private RPC ACL, receipt gate, concurrent revision, refund read-only, stale approval denied, free project remains editable, direct write denied, delete replay');
// Entire stack is destroyed by the always-run CI teardown. Financial test
// records have restrictive FKs, so no production-style user cleanup here.

 // Last disposable test: use the identical previously rollback-tested S4
 // candidate modules, real JWTs and role changes. No hosted installation.
 psql(['--single-transaction','-f','scripts/studio-premium-net-candidate.sql','-f','scripts/studio-premium-realization-candidate.sql','-f','scripts/studio-premium-network-source-candidate.sql','-f','scripts/studio-premium-network-pool-candidate.sql','-f','scripts/studio-premium-direct-recurring-candidate.sql','-f','scripts/studio-premium-admin-candidate.sql','-f','scripts/studio-premium-member-statement-candidate.sql','-f','scripts/studio-premium-benefit-recheck-candidate.sql','-f','scripts/studio-premium-reconcile-page-candidate.sql','-f','scripts/studio-premium-reconcile-cursor-candidate.sql','-f','scripts/studio-premium-release-backup-candidate.sql']);
 const finance=await actor();
 sql("insert into public.platform_admins(user_id,admin_role,active) values("+q(finance.id)+",'finance',true); notify pgrst, 'reload schema'");
 const adminEdge=(identity,body={days:30},origin='https://admin.tamao.com.br')=>http('/functions/v1/studio-premium-admin-candidate',{token:identity?.token,body,origin});
 let adminReady=false;
 for(let i=0;i<30;i++){
  const r=await http('/rest/v1/rpc/studio_premium_admin_summary_candidate_v1',{key:service,token:service,body:{p_actor:finance.id,p_days:30}});
  if(r.status===200){adminReady=true;break;}await new Promise(ok=>setTimeout(ok,500));
 }
 assert.ok(adminReady,'disposable Admin schema ready');
 assert.equal((await adminEdge(null)).status,401);
 assert.equal((await adminEdge({token:'invalid-token'})).status,401);
 assert.equal((await adminEdge(finance,{days:30},'https://evil.example')).status,403);
 assert.equal((await adminEdge(a)).status,403);
 assert.equal((await adminEdge(a,{days:30,p_actor:finance.id})).status,400);
 assert.equal((await adminEdge(finance,{days:91})).status,400);
 const report=await adminEdge(finance);
 assert.equal(report.status,200);assert.equal(report.cache,'private, no-store');
 assert.equal(report.data.readOnly,true);assert.equal(report.data.moneyMoved,false);
 assert.equal(report.data.orders.orders,3);
 assert.equal(report.data.orders.orderedGrossCents,5970);
 assert.equal(report.data.orders.reversedGrossCents,3980);
 assert.equal(report.data.orders.confirmedOrders,0);
 assert.equal(report.data.orders.currentlyRealizedNetCents,0);
 assert.equal(report.data.pool.availableCents,0);
 assert.equal(report.data.controls.redemption,false);
 assert.equal(report.data.controls.directCommission,false);
 assert.deepEqual(report.data.direct,{awards:0,historicalCents:0,pendingCents:0,reversedCents:0,availableCents:0,policy:{configured:false,accrualEnabled:false,inviterBps:null,maturityDays:7,termsApproved:false}});
 assert.ok(!JSON.stringify(report.data).includes(a.id)&&!JSON.stringify(report.data).includes(b.id)&&!JSON.stringify(report.data).includes('1234567890'));
 const directAdmin=await http('/rest/v1/rpc/studio_premium_admin_summary_candidate_v1',{token:finance.token,body:{p_actor:finance.id,p_days:30}});
 assert.ok([401,403,404].includes(directAdmin.status),'direct finance browser RPC denied');
 sql("update public.platform_admins set active=false where user_id="+q(finance.id));
 assert.equal((await adminEdge(finance)).status,403,'same JWT after role revocation denied');
 console.log('STUDIO_PREMIUM_ADMIN_REAL_EDGE_OK: real JWT, gateway, quota, finance role, no direct RPC, immediate role revocation and verified aggregate readback');

// Final disposable test: all candidate modules are now present. Install the
// identical release-package fence after the earlier historical fixtures.
// Do not use the legacy RPC or table owner to create the new test orders.
psql(['--single-transaction','-f','scripts/studio-premium-release-intent-fence-candidate.sql']);
sql("notify pgrst, 'reload schema'");
const fenced=await actor(),fencedFresh=await fenced.relogin(),independent=await actor();
const fencedIntent={...intent,requestId:randomUUID()},fencedAlternate={...intent,requestId:randomUUID()};
const rpcArgs={p_owner:fenced.id,p_key:randomUUID(),p_offer:offer,p_terms:'fixture-terms'};
const serviceOptions={key:service,token:service,body:rpcArgs};
let fencedReady=false;
for(let i=0;i<30;i++){
 const denied=await http('/rest/v1/rpc/studio_premium_intent_candidate_v1',serviceOptions);
 if([401,403,404].includes(denied.status)){fencedReady=true;break;}
 // Never retry a successful write; that would conceal a privilege regression.
 assert.notEqual(denied.status,200,'legacy writer still executable');
 await new Promise(ok=>setTimeout(ok,500));
}
assert.ok(fencedReady,'legacy writer denied after fence');
assert.equal(sql("select has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE')"),'f');
const directWrite=await http('/rest/v1/studio_premium_orders_candidate_v1',{key:service,token:service,body:{owner_id:fenced.id,request_key:randomUUID(),offer_id:offer,terms_version:'fixture-terms'}});
assert.ok([401,403,404].includes(directWrite.status),'direct service write denied');
const browserWrite=await http('/rest/v1/rpc/studio_premium_guarded_intent_candidate_v1',{token:fenced.token,body:rpcArgs});
assert.ok([401,403,404].includes(browserWrite.status),'direct browser RPC denied');
assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1 where owner_id="+q(fenced.id)),'0');
sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=true");
const fencedRace=await Promise.all([catalog(fenced,fencedIntent),catalog(fencedFresh,fencedAlternate)]);
assert.deepEqual(fencedRace.map(x=>x.status).sort((x,y)=>x-y),[200,409]);
assert.deepEqual(fencedRace.find(x=>x.status===409).data,{error:'ORDER_EXISTS'});
const winningIntent=fencedRace[0].status===200?fencedIntent:fencedAlternate;
const winningOrder=fencedRace.find(x=>x.status===200).data.orderId;
const exactReplay=await Promise.all([catalog(fenced,winningIntent),catalog(fencedFresh,winningIntent)]);
assert.ok(exactReplay.every(x=>x.status===200&&x.data.orderId===winningOrder));
assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1 where owner_id="+q(fenced.id)),'1');
// Different verified owners may legitimately buy the same product.
const independentResult=await catalog(independent,{...intent,requestId:randomUUID()});
assert.equal(independentResult.status,200);
assert.notEqual(independentResult.data.orderId,winningOrder);
const fencedHistory=await catalog(fenced,historyBody);
assert.equal(fencedHistory.status,200);
assert.deepEqual(fencedHistory.data.orders.map(x=>x.id),[winningOrder]);
assert.equal(sql("select count(*) from public.studio_premium_receipts_candidate_v1 where order_id="+q(winningOrder)),'0');
assert.equal(sql("select count(*) from public.studio_premium_grants_candidate_v1 where order_id="+q(winningOrder)),'0');
sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=false,delivery_enabled=false");
assert.deepEqual((await catalog(fenced,historyBody)).data,fencedHistory.data);
assert.equal((await catalog(fenced,winningIntent)).status,503);
console.log('STUDIO_FENCED_REAL_AUTH_CONCURRENCY_OK: real JWTs, legacy and direct writers denied, one order per owner, replay and history, no receipt or grant');
// The local stack is destroyed by the existing always-run teardown.

 // Real Auth and real database, official adapter with ONLY read flags
 // enabled in the disposable mirror; intent stays hard-disabled.
 const readonly=(identity,body,origin='https://tamao.com.br')=>http('/functions/v1/studio-premium-catalog-readonly-ci',{token:identity?.token,body,origin});
 assert.equal((await readonly(null,historyBody)).status,401);
 assert.equal((await readonly(fenced,historyBody,'https://evil.example')).status,403);
 assert.deepEqual((await readonly(fenced,{action:'catalog'})).data,{source:'studio_premium_catalog_candidate_v1',offer:null,intentAvailable:false});
 assert.deepEqual((await readonly(fenced,historyBody)).data,fencedHistory.data);
 assert.deepEqual((await readonly(independent,historyBody)).data.orders.map(x=>x.id),[independentResult.data.orderId]);
 assert.equal((await readonly(fenced,{action:'history',cursor:null,ownerId:independent.id})).status,400);
 // Even if the database purchase switch is accidentally opened, this adapter
 // cannot create a new order, disclose an offer or issue payment.
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=true");
 const countBefore=sql("select count(*) from public.studio_premium_orders_candidate_v1");
 assert.equal((await readonly(fenced,winningIntent)).status,503);
 assert.equal((await readonly(independent,{...winningIntent,requestId:randomUUID()})).status,503);
 assert.equal(sql("select count(*) from public.studio_premium_orders_candidate_v1"),countBefore);
 sql("update public.studio_premium_controls_candidate_v1 set checkout_enabled=false");
 console.log('STUDIO_OFFICIAL_READONLY_CATALOG_OK: closed default, isolated history, no approved offer or order writer');
