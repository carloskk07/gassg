import assert from 'node:assert/strict';
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';

// This test is the final disposable-stack step. Fixtures never leave localhost.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_MOBILITY_NETWORK_RACE,'1');
for(const k of ['SUPABASE_ACCESS_TOKEN','SUPABASE_DB_PASSWORD','SUPABASE_SERVICE_ROLE_KEY','MERCADOPAGO_ACCESS_TOKEN','ADS_MP_ACCESS_TOKEN'])assert.equal(process.env[k]||'','');
const env={...process.env,PGPASSWORD:'postgres',PGHOSTADDR:'127.0.0.1',PGCONNECT_TIMEOUT:'10',PGSSLMODE:'disable',PGOPTIONS:'-c statement_timeout=20000 -c lock_timeout=15000'};
delete env.PGSERVICE;delete env.PGSERVICEFILE;
const args=q=>['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','-v','ON_ERROR_STOP=1','-qAt','-c',q];
const sql=q=>execFileSync('psql',args(q),{encoding:'utf8',env,timeout:30000,stdio:['ignore','pipe','pipe']}).trim();
const exec=promisify(execFile);
const asyncSql=q=>exec('psql',args(q),{encoding:'utf8',env,timeout:30000});
assert.equal(sql('select current_database()'),'postgres');
assert.equal(sql('select inet_server_port()'),'5432');
const driver=randomUUID(),listing=randomUUID(),riders=Array.from({length:8},()=>randomUUID());
const admin=randomUUID(),beneficiary=randomUUID(),source=randomUUID();
const users=[driver,...riders,admin,beneficiary];
const rows=users.map(id=>"('"+id+"','00000000-0000-0000-0000-000000000000','authenticated','authenticated','"+id+"@example.invalid',false,false,clock_timestamp(),clock_timestamp(),clock_timestamp())").join(',');
sql(`begin;
insert into auth.users(id,instance_id,aud,role,email,is_sso_user,is_anonymous,email_confirmed_at,created_at,updated_at) values ${rows};
insert into public.discovery_vertical_cities(vertical,state_code,city_key,city_name,enabled) values('professionals','RS','sao-gabriel','São Gabriel',true) on conflict(vertical,state_code,city_key) do update set enabled=true;
insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164)
values('${listing}','${driver}','professionals','published','Mototáxi concorrência CI','Atendimento sintético em área restrita para prova de concorrência em banco descartável.','RS','sao-gabriel','São Gabriel','+5555999999999');
insert into public.discovery_professional_details(listing_id,occupation,service_area) values('${listing}','Mototáxi','Centro');
commit;`);
const auth=(id,statement)=>`begin;set local role authenticated;set local "request.jwt.claim.sub"='${id}';${statement};commit;`;
// A confirmed online choice is a single-driver offer. Eight independent riders
// may preview the same shift but must not send eight automatic requests.
const dispatch=(id,action,parameters)=>auth(id,"select public.mobility_dispatch_v1('"+action+"','"+JSON.stringify(parameters)+"'::jsonb)");
const selected={mode:'moto',uf:'RS',city:'sao-gabriel'};
const opened=JSON.parse(sql(dispatch(driver,'online',{mode:'moto',listing,speed:25})));
assert.ok(opened.online&&opened.seenUntil);
const preview=JSON.parse(sql(dispatch(riders[0],'preview',selected)));
assert.equal(preview.listing,listing);
assert.ok(preview.available);
const tickets=riders.map(()=>randomUUID());
const calls=riders.map((id,i)=>dispatch(id,'call',{...selected,listing,revision:preview.revision,ticket:tickets[i],origin:'Centro',destination:'Sul'}));
const dispatched=await Promise.all(calls.map(async q=>JSON.parse((await asyncSql(q)).stdout)));
const winner=dispatched.findIndex(x=>x.id);
assert.ok(winner>=0);
assert.equal(dispatched.filter(x=>x.available===false).length,7);
const rideId=dispatched[winner].id;
assert.match(rideId,/^[0-9a-f-]{36}$/);
// Recover the same committed call from simultaneous lost acknowledgements.
// Even knowing the ticket, the seven other accounts must see no receipt.
const find=(id)=>dispatch(id,'lookup',{mode:'moto',listing,ticket:tickets[winner]});
const results=await Promise.all(riders.map(async id=>JSON.parse((await asyncSql(find(id))).stdout)));
for(const [i,result] of results.entries())assert.deepEqual(result,i===winner?{found:true,id:rideId}:{found:false});
assert.equal(sql("select count(*) from mobility_dispatch.matches where request_id='"+rideId+"'"),'1');
console.log('RIDE_LOOKUP_OK — 8 independent sessions, 1 private receipt, no extra calls.');
const repeated=await Promise.all(Array.from({length:4},async()=>JSON.parse((await asyncSql(calls[winner])).stdout)));
assert.ok(repeated.every(x=>x.repeat&&x.id===rideId));
assert.equal(sql("select count(*) from public.mobility_push_outbox where request_id='"+rideId+"'"),'1');
assert.equal(sql(auth(driver,"select public.mobility_transition('"+rideId+"','reject')")),'rejected');
assert.equal(JSON.parse(sql(dispatch(driver,'offline',{}))).online,false);
assert.equal(JSON.parse(sql(dispatch(riders[0],'preview',selected))).available,false);
console.log('MOBILITY_DISPATCH_OK — 8 riders, 1 matching request, 1 queued notification, 4 safe retries and driver withdrawal.');

// Eight confirmations of the same alternative from independent sessions
// must reuse one request and one transactional outbox record.
const otherListing=randomUUID(),otherDriver=riders[(winner+1)%riders.length],passenger=riders[winner];
sql(`begin;
insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164)
select '${otherListing}','${otherDriver}',vertical,status,'Segundo mototáxi CI',description,state_code,city_key,city_name,'+5555999999998'
 from public.discovery_listings where id='${listing}';
insert into public.discovery_professional_details(listing_id,occupation,service_area) values('${otherListing}','Mototáxi','Centro');
commit;`);
assert.equal(JSON.parse(sql(dispatch(otherDriver,'online',{mode:'moto',listing:otherListing,speed:25}))).online,true);
const alternative=JSON.parse(sql(dispatch(passenger,'next_preview',{request:rideId})));
assert.equal(alternative.listing,otherListing);
const resubmit=dispatch(passenger,'next_call',{...selected,request:rideId,listing:otherListing,revision:alternative.revision,ticket:randomUUID()});
const alternatives=await Promise.all(Array.from({length:8},async()=>JSON.parse((await asyncSql(resubmit)).stdout)));
assert.equal(alternatives.filter(x=>x.repeat===false).length,1);
assert.equal(alternatives.filter(x=>x.repeat===true).length,7);
const freshId=alternatives[0].id;
assert.ok(freshId&&freshId!==rideId&&alternatives.every(x=>x.id===freshId));
assert.equal(sql("select count(*) from public.mobility_push_outbox where request_id='"+freshId+"'"),'1');
assert.equal(sql(auth(passenger,"select public.mobility_transition('"+freshId+"','cancel')")),'cancelled');
assert.equal(JSON.parse(sql(dispatch(otherDriver,'offline',{}))).online,false);
console.log('MOBILITY_ALTERNATIVE_OK — 8 concurrent confirmations, one replacement ride, one notification and seven safe replays.');

const create=id=>auth(id,`select public.mobility_create_request('${listing}','moto','Centro','Vila Sul')`);
const repeat=await Promise.allSettled(Array.from({length:8},()=>asyncSql(create(riders[0]))));
const one=repeat.filter(x=>x.status==='fulfilled');
assert.equal(one.length,1,'one rider may create only one active request');
for(const x of repeat.filter(x=>x.status==='rejected'))assert.match(String(x.reason.stderr||x.reason.message),/MOBILITY_ACTIVE_REQUEST_EXISTS/);
const requests=[one[0].value.stdout.trim(),...await Promise.all(riders.slice(1).map(async id=>(await asyncSql(create(id))).stdout.trim()))];
assert.equal(new Set(requests).size,8);
assert.ok(requests.every(x=>/^[0-9a-f-]{36}$/.test(x)));
const attempts=await Promise.allSettled(requests.map(id=>asyncSql(auth(driver,`select public.mobility_transition('${id}','accept')`))));
assert.equal(attempts.filter(x=>x.status==='fulfilled'&&x.value.stdout.trim()==='accepted').length,1);
assert.equal(attempts.filter(x=>x.status==='rejected').length,7);
for(const x of attempts.filter(x=>x.status==='rejected'))assert.match(String(x.reason.stderr||x.reason.message),/mobility_one_active_driver|MOBILITY_ACTIVE_DRIVER|MOBILITY_DRIVER_BUSY/i);
assert.equal(sql(`select count(*) from public.mobility_requests where driver_id='${driver}' and status='accepted'`),'1');
assert.equal(sql(`select count(*) from public.mobility_requests where driver_id='${driver}' and status='requested'`),'7');
assert.equal(sql(`select count(*) from public.mobility_live_positions p join public.mobility_requests r on r.id=p.request_id where r.driver_id='${driver}'`),'0');
console.log('MOBILITY_CONCURRENCY_OK: eight duplicate rider requests, one created; eight competing trips, one accepted and seven blocked; no GPS published.');

// Source-backed withdrawal in a disposable database, not a real payout.
const terms='https://tamao.com.br/rede-regulamento-2026-11-22.html';
sql(`begin;
insert into public.platform_admins(user_id,active,admin_role) values('${admin}',true,'superadmin');
select public.network_manual_payout_policy_set_v1_1034('${admin}',500,'DEFINIR LIMITE');
update public.network_fee_package_policy_v1_1030 set accrual_enabled=true,terms_approved_at=clock_timestamp(),terms_reference='${terms}',payouts_enabled=false where singleton;
insert into public.network_fee_package_sources_v1_1030(kind,source_id,gross_cents,net_cents,fee_credit_cents,pool_microcents,attributed_at,closed_at,receipt_reference,state,matured_at)
values('mobility_prepaid_fee','${source}',5000,5000,5000,500000000,clock_timestamp()-interval '10 days',clock_timestamp()-interval '9 days','CI-RACE-${source}','eligible',clock_timestamp()-interval '1 day');
insert into public.network_fee_package_awards_v1_1030(kind,source_id,user_id,equal_microcents,inviter_microcents) values('mobility_prepaid_fee','${source}','${beneficiary}',500000000,0);
commit;`);
const withdraw=key=>`select public.network_manual_payout_request_with_terms_v1_1158('${beneficiary}','${key}','${terms}',true)`;
const keys=Array.from({length:8},()=>randomUUID());
const payouts=await Promise.allSettled(keys.map(k=>asyncSql(withdraw(k))));
const winners=payouts.flatMap((x,i)=>x.status==='fulfilled'?[{key:keys[i],result:JSON.parse(x.value.stdout.trim())}]:[]);
assert.equal(winners.length,1);
assert.equal(winners[0].result.amountCents,500);
assert.equal(winners[0].result.moneyMoved,false);
for(const x of payouts.filter(x=>x.status==='rejected'))assert.match(String(x.reason.stderr||x.reason.message),/MANUAL_PAYOUT_ALREADY_REQUESTED/);
const replays=await Promise.all(Array.from({length:4},()=>asyncSql(withdraw(winners[0].key))));
for(const x of replays){const v=JSON.parse(x.stdout.trim());assert.equal(v.requestId,winners[0].result.requestId);assert.equal(v.alreadyRecorded,true);assert.equal(v.moneyMoved,false);}
assert.equal(sql(`select count(*) from public.network_manual_payout_requests_v1_1034 where user_id='${beneficiary}'`),'1');
assert.equal(sql(`select count(*) from public.network_fee_payout_reservations_v1_1031 where user_id='${beneficiary}'`),'1');
assert.equal(sql(`select coalesce(sum(amount_microcents),0) from public.network_fee_payout_allocations_v1_1031 where user_id='${beneficiary}'`),'500000000');
assert.equal(sql(`select count(*) from public.network_manual_terms_acceptances_v1_1158 where user_id='${beneficiary}'`),'1');
assert.equal(JSON.parse(sql(`select public.network_manual_payout_status_v1_1034('${beneficiary}')`)).availableCents,0);
console.log('NETWORK_PAYOUT_CONCURRENCY_OK: eight withdrawals, one source-backed reservation, four idempotent replays, exact balance, one terms acceptance, no money moved.');
