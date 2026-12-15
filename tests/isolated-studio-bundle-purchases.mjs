// Full grouped purchase proof: real PostgreSQL functions, real package
// generator/worker, synthetic PSP/Auth transport only. No remote network.
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {runStudioBundleCron,runStudioBundleCronBatch} from '../supabase/functions/_shared/studio-bundle-cron-v1.mjs';
import {wakeStudioBundlePayment} from '../supabase/functions/_shared/studio-bundle-payment-webhook-v3.mjs';
import {inspectStudioBundle} from '../supabase/functions/_shared/studio-bundle-quote-candidate-v1.mjs';
import {prepareStudioBundlePackages} from '../scripts/studio-bundle-package-preparation-candidate-v1.mjs';
import {decodeStudioSectorRecovery} from '../scripts/studio-sector-package-decode-v1.mjs';
import {costsFromFields} from '../scripts/studio-money-v1.mjs';
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_BUNDLE_E2E,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
globalThis.fetch=async()=>{throw Error('NETWORK_FORBIDDEN_IN_BUNDLE_PROOF');};
const db='studio_bundle_ci_'+randomUUID().replaceAll('-','');
const params=(database=db)=>['--host=127.0.0.1','--port=54322','--username=postgres','--dbname='+database,'--no-psqlrc','-v','ON_ERROR_STOP=1','-qAt'];
const env={...process.env,PGPASSWORD:'postgres',PGOPTIONS:'-c statement_timeout=15000 -c lock_timeout=10000'};
const run=(sql,database=db)=>execFileSync('psql',[...params(database),'-c',sql],{env,encoding:'utf8',timeout:20000}).trim();
const asyncExec=promisify(execFile);
const q=v=>v===null?'null':typeof v==='number'||typeof v==='boolean'?String(v):"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replaceAll("'","''")+"'"+(typeof v==='object'?'::jsonb':'');
const allow=new Set(['studio_bundle_reserve_candidate_v1','studio_bundle_accept_candidate_v1','studio_bundle_claim_pix_candidate_v1','studio_bundle_prepare_candidate_v1','studio_bundle_pix_context_candidate_v1','studio_bundle_webhook_wake_v3','studio_bundle_webhook_claim_v3','studio_bundle_delivery_claim_v2','studio_bundle_cron_claim_v1','studio_bundle_bind_payment_candidate_v1','studio_bundle_hold_payment_candidate_v1','studio_bundle_deliver_prepared_candidate_v1','studio_bundle_delivery_candidate_recover_v1','studio_bundle_history_candidate_v1']);
async function rpc(name,args={}){
 assert.ok(allow.has(name),name);
 const sql='set role service_role; select coalesce(to_jsonb(public.'+name+'('+Object.entries(args).map(([k,v])=>{assert.match(k,/^p_[a-z_]+$/);return k+'=>'+q(v);}).join(',')+")),'null'::jsonb)::text;";
 try{const {stdout}=await asyncExec('psql',[...params(),'-c',sql],{env,encoding:'utf8',timeout:20000,maxBuffer:16*1024*1024});return {data:JSON.parse(stdout.trim())};}
 catch(e){return {error:{message:String(e.stderr||e.message)}};}
}
async function call(name,args){const r=await rpc(name,args);assert.ok(!r.error,JSON.stringify(r.error));return r.data;}
const keys=['studio_planner_barbearia','studio_planner_comercio','studio_planner_padaria'];
const catalog=new Map(keys.map(key=>[key,{offer:{id:randomUUID(),productKey:key,grossCents:290,currency:'BRL',durationDays:30,policyVersion:'fixture',termsVersion:'fixture'},terms:{version:'fixture',sha256:'a'.repeat(64)}}]));
const costs=costsFromFields({providerBps:'0,99',fixed:'0,01',taxBps:'3,45',refundBps:'1,50',inviterBps:'2,50',minimum:'0,01',extra:'0,03',planner:'0,06',suite:'0,12'});
const policy={version:'fixture',costs,overrides:{},tiers:[]};
const seller='123456',token='APP_USR-'+'x'.repeat(30);
const getEnv=k=>({STUDIO_BUNDLE_CRON_ENABLED:'true',MERCADOPAGO_PLATFORM_SELLER_ID:seller,MERCADOPAGO_ACCESS_TOKEN:token})[k];
const fetchImpl=async(url,opts)=>{assert.equal(url,'https://api.mercadolibre.com/users/me');assert.equal(opts.method,'GET');return Response.json({id:seller,site_id:'MLB',tags:[]});};
const payments=new Map(),owners=new Map();
let created=false,peak=0,active=0,reads=0;
const read=async(path,accessToken)=>{
 assert.equal(accessToken,token);reads++;active++;peak=Math.max(peak,active);
 try{
  await new Promise(r=>setTimeout(r,15));
  if(path.startsWith('/v1/payments/search?')){
   const ref=new URL('https://fixture.invalid'+path).searchParams.get('external_reference');
   const found=[...payments.values()].filter(p=>p.external_reference===ref);
   return Response.json({paging:{total:found.length,offset:0},results:found.map(p=>({id:p.id,external_reference:p.external_reference}))});
  }
  assert.match(path,/^\/v1\/payments\/[0-9]+$/);
  const p=payments.get(path.split('/').pop());return p?Response.json(p):new Response('',{status:404});
 }finally{active--;}
};
const client={rpc,auth:{admin:{getUserById:async id=>({data:{user:owners.get(id)}})}}};
const runOne=(targetReservation)=>runStudioBundleCron({getEnv,client,read,fetchImpl,deliveryOnly:true,targetReservation});
const wake=paymentId=>wakeStudioBundlePayment({paymentId,getEnv,rpc,providerGet:(path,opts)=>{assert.equal(opts.method,'GET');return read(path,opts.accessToken);},verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:seller,token}})});
const ownerArgs=f=>({p_reservation:f.id,p_owner:f.owner});
const history=(f,owner=f.owner)=>call('studio_bundle_history_candidate_v1',{p_owner:owner,p_reservation:f.id,p_before:null,p_before_id:null});
const bindArgs=f=>({...ownerArgs(f),p_payment:f.pid,p_reference:f.reference,p_seller:seller,p_gross:f.quote.total,p_paid:payments.get(f.pid).date_approved,p_observed:new Date().toISOString()});
async function fixture(n){
 const owner=randomUUID(),request=randomUUID(),chosen=n%2?keys.slice(0,2):keys;
 run('insert into auth.users(id,is_anonymous,email_confirmed_at) values('+q(owner)+',false,clock_timestamp())');
 owners.set(owner,{id:owner,is_anonymous:false,email_confirmed_at:new Date().toISOString(),email:owner+'@example.invalid'});
 const quote=await inspectStudioBundle({productKeys:chosen},{catalog:{loadApprovedPresentation:async key=>catalog.get(key)},ready:async()=>true,policy});
 assert.equal(quote.passes,true);
 const reserve=()=>call('studio_bundle_reserve_candidate_v1',{p_owner:owner,p_request:request,p_snapshot:quote});
 const ids=await Promise.all([reserve(),reserve()]);assert.equal(ids[0],ids[1]);const id=ids[0];
 const f={id,owner,quote,pid:String(100000000+n),reference:'tamao-studio-bundle-'+id.replaceAll('-','')};
 await call('studio_bundle_accept_candidate_v1',{...ownerArgs(f),p_snapshot:quote,p_accepted:true});
 const inputs=chosen.map(productKey=>({productKey,input:{id:productKey.replace('studio_planner_',''),rows:[{label:'Operacao '+n,values:[2,3,2]}],brand:{name:'Fixture '+n,initials:'FX',tagline:'Isolado',primary:'#124a37',accent:'#e9b65a',contact:''}}}));
 const pkg=await prepareStudioBundlePackages({enabled:true,reservationId:id,quote,inputs});
 assert.equal(await call('studio_bundle_prepare_candidate_v1',{...ownerArgs(f),p_consent:true,p_index:pkg.index,p_sha:pkg.indexSha256,p_packages:pkg.packages}),'prepared');
 const issue=()=>call('studio_bundle_claim_pix_candidate_v1',{...ownerArgs(f),p_seller:seller,p_snapshot:quote});
 const claims=await Promise.all(Array.from({length:4},issue));assert.deepEqual(claims.map(x=>x.kind).sort(),['claimed','recover','recover','recover']);
 const ctx=await call('studio_bundle_pix_context_candidate_v1',ownerArgs(f));
 await new Promise(r=>setTimeout(r,10));
 const paid=new Date().toISOString();
 payments.set(f.pid,{id:f.pid,collector_id:seller,external_reference:f.reference,transaction_amount:quote.total/100,currency_id:'BRL',payment_method_id:'pix',payment_type_id:'bank_transfer',live_mode:true,date_created:paid,date_approved:paid,status:'approved',status_detail:'accredited',transaction_amount_refunded:0,refunds:[],chargebacks:[],transaction_details:{total_paid_amount:quote.total/100}});
 assert.equal(ctx.reference,f.reference);
 return {...f,pkg};
}
try{
 run('create database '+db,'postgres');created=true;
 // Minimal surrounding platform/Auth fixtures. The bundle SQL itself is unmodified.
 run(`create schema auth; create table auth.users(id uuid primary key,is_anonymous boolean not null,email_confirmed_at timestamptz,phone_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
 create table public.platform_admins(user_id uuid,active boolean);
 create table public.referrals(referred_user_id uuid,referrer_user_id uuid,created_at timestamptz);
 create table public.network_module_invite_bindings_v1_1041(referred_user_id uuid,inviter_user_id uuid,bound_at timestamptz);
 create table public.studio_premium_controls_candidate_v1(singleton boolean,checkout_enabled boolean,delivery_enabled boolean,net_enabled boolean,realization_enabled boolean,pool_enabled boolean,pool_maturity_days integer);
 insert into public.studio_premium_controls_candidate_v1 values(true,true,true,true,true,true,7);
 create table public.studio_premium_direct_policy_candidate_v1(singleton boolean,enabled boolean,inviter_bps integer,maturity_days integer);
 insert into public.studio_premium_direct_policy_candidate_v1 values(true,true,200,7);
 create table public.studio_sector_intent_control_candidate_v1(singleton boolean,enabled boolean,checkout_ready boolean,delivery_ready boolean,recovery_ready boolean);
 insert into public.studio_sector_intent_control_candidate_v1 values(true,true,true,true,true);
 create table public.clube_coupon_net_auto_config_v1_931(id boolean,enabled boolean);
 insert into public.clube_coupon_net_auto_config_v1_931 values(true,true);
 create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text);
 insert into vault.decrypted_secrets values('tamao_coupon_net_auto_cron_token_v1_931',repeat('a',64));
 create schema net; create table net.fixture_requests(id bigint generated always as identity,headers jsonb);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$ insert into net.fixture_requests(headers) values(headers) returning id $$;`);
 for(const script of ['intent-candidate','acceptance-candidate','pix-claim-candidate','payment-binding-candidate','delivery-candidate','settlement-candidate','cron-bridge-v1','fast-delivery-v2','payment-webhook-v3']){
  if(script==='cron-bridge-v1')run('alter table public.studio_bundle_finance_control_candidate_v1 add column benefits_enabled boolean not null default true; alter table public.studio_bundle_realization_candidate_v1 add column benefit_snapshot jsonb; update public.studio_bundle_finance_control_candidate_v1 set net_enabled=true,realization_enabled=true; update public.studio_bundle_delivery_control_candidate_v1 set enabled=true;');
  execFileSync('psql',[...params(),'-f',fileURLToPath(new URL('../scripts/studio-bundle-'+script+'.sql',import.meta.url))],{env,timeout:20000,stdio:'pipe'});
 }
 assert.equal(run('select public.studio_bundle_operational_ready_v1()'),'t');
 const fs=[];for(let n=1;n<=8;n++)fs.push(await fixture(n));
 assert.equal(run('select count(*) from public.studio_bundle_pix_claim_candidate_v1'),'8');
 assert.equal(run('select count(distinct idempotency_key) from public.studio_bundle_pix_claim_candidate_v1'),'8');
 // Simultaneous duplicate notifications; only one targeted request persists.
 const notified=await Promise.all([wake(fs[0].pid),wake(fs[0].pid)]);
 assert.deepEqual(notified.sort(),['ignored','queued']);
 assert.equal(run('select count(*) from net.fixture_requests'),'1');
 assert.equal(run("select headers->>'X-Tamao-Studio-Reservation' from net.fixture_requests"),fs[0].id);
 const target=await Promise.all([runOne(fs[0].id),runOne(fs[0].id)]);
 assert.deepEqual(target.map(x=>x.state).sort(),['delivered','idle']);
 // No webhook for five paid buyers. Pending and mismatched amounts must not deliver.
 payments.set(fs[6].pid,{...payments.get(fs[6].pid),status:'pending',status_detail:'pending_waiting_transfer',date_approved:null});
 payments.set(fs[7].pid,{...payments.get(fs[7].pid),transaction_amount:0.01});
 assert.equal(await wake(fs[6].pid),'ignored');
 assert.equal(await wake(fs[7].pid),'ignored');
 const batches=[];
 for(let i=0;i<2;i++)batches.push(await runStudioBundleCronBatch({runOne:()=>runOne(),maxOrders:6}));
 assert.equal(batches.reduce((a,b)=>a+b.checked,0),7);
 assert.equal(batches.reduce((a,b)=>a+(b.states.delivered??0),0),5);
 assert.ok(peak>=2,'Expected simultaneous provider reads');
 assert.equal(run('select count(*) from public.studio_bundle_delivery_candidate_v1'),'6');
 assert.equal(run('select count(*) from public.studio_bundle_payment_binding_candidate_v1'),'6');
 // Exact bytes and owner boundaries for every delivered product.
 let recovered=0;
 for(const f of fs.slice(0,6)){
  const h=await history(f);assert.equal(h.length,1);assert.equal(h[0].status,'delivered');assert.equal(h[0].products.length,f.pkg.packages.length);
  assert.deepEqual(await history(f,fs.find(x=>x.owner!==f.owner).owner),[]);
  for(const p of f.pkg.packages){
   const args={...ownerArgs(f),p_payment:f.pid,p_observed:new Date().toISOString(),p_product:p.productKey};
   const original=await call('studio_bundle_delivery_candidate_recover_v1',args);
   assert.equal(original.sha256,p.sha256);assert.deepEqual(original.payload,p.payload);
   const bytes=await decodeStudioSectorRecovery(p.productKey,original.sha256,original.payload);
   assert.equal(bytes.files.length,p.fileCount);recovered++;
   assert.equal(await call('studio_bundle_delivery_candidate_recover_v1',{...args,p_owner:fs.find(x=>x.owner!==f.owner).owner}),null);
  }
 }
 assert.equal(await call('studio_bundle_bind_payment_candidate_v1',{...bindArgs(fs[7]),p_payment:fs[0].pid}),'review');
 assert.equal(await wake(fs[0].pid),'ignored');
 assert.equal(run('select count(*) from net.fixture_requests'),'1');
 assert.equal((await runOne(fs[0].id)).state,'idle');
 assert.equal(run('select count(*) from public.studio_bundle_net_proof_candidate_v1'),'0');
 console.log(JSON.stringify({proof:'STUDIO_BUNDLE_PURCHASES_E2E_OK',database:'disposable PostgreSQL',buyers:8,confirmedDeliveries:6,blocked:2,recoveredProducts:recovered,peakConcurrentProviderReads:peak,providerReads:reads,duplicateWebhookRequests:1,realCharges:0,realNetworkCalls:0}));
}finally{if(created)run('drop database '+db+' with (force)','postgres');}
