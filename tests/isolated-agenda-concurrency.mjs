import assert from 'node:assert/strict';
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
// Dedicated last step of disposable integration only. No provider calls or hosted DB.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_CONCURRENCY,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const env={...process.env,PGPASSWORD:'postgres',PGHOSTADDR:'127.0.0.1',PGCONNECT_TIMEOUT:'10',PGSSLMODE:'disable'};
// libpq treats even an empty PGSERVICEFILE as an explicit path.
delete env.PGSERVICE;
delete env.PGSERVICEFILE;
const args=q=>['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--tuples-only','--no-align','--quiet','--command='+q];
const sql=q=>execFileSync('psql',args(q),{env,encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}).trim();
const run=promisify(execFile);
const asyncSql=q=>run('psql',args(q),{env,encoding:'utf8',timeout:30000});
const owner=randomUUID(),page=randomUUID(),service=randomUUID();
const buyers=Array.from({length:8},()=>({id:randomUUID(),request:randomUUID()}));
const ids=[owner,...buyers.map(b=>b.id)];
sql(`begin;
insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',id::text||'@example.org',now(),false,now(),now()
from unnest(array[${ids.map(id=>"'"+id+"'::uuid").join(',')}]) as t(id);
-- Use the same verified owner context required by the existing Agenda SQL tests.
set local "request.jwt.claim.sub"='${owner}';
do $owner_check$ begin if not public.discovery_verified_account() then raise exception 'AGENDA_CI_OWNER_NOT_VERIFIED'; end if; end $owner_check$;
insert into public.agenda_pages(id,owner_id,slug,title,about,city,published)
values('${page}','${owner}','ci-race-${page}','Agenda concorrência CI','Fixture descartável','São Gabriel',true);
insert into public.agenda_services(id,page_id,owner_id,title,duration_min,price_cents)
values('${service}','${page}','${owner}','Corte CI',45,6000);
insert into public.agenda_hours(page_id,owner_id,weekday,opens_min,closes_min)
values('${page}','${owner}',extract(dow from ((now() at time zone 'America/Sao_Paulo')::date+2))::int,540,1080);
commit;`);
const slot=sql(`select starts_at from public.agenda_available_slots('${service}',(now() at time zone 'America/Sao_Paulo')::date+2) where label='10:00' limit 1;`);
assert.ok(/^\d{4}-\d{2}-\d{2} /.test(slot),'fixture slot must be offered');
const booking=b=>`begin; set local statement_timeout='15s'; set local role authenticated;
set local "request.jwt.claim.sub"='${b.id}';
select public.agenda_book_slot('${service}','${slot}'::timestamptz,'Cliente CI','+5555999999999','${b.request}')::text;
commit;`;
const outcomes=await Promise.allSettled(buyers.map(b=>asyncSql(booking(b))));
const winners=outcomes.flatMap((o,i)=>o.status==='fulfilled'?[{buyer:buyers[i],value:JSON.parse(o.value.stdout.trim())}]:[]);
assert.equal(winners.length,1,'exactly one of eight independent database sessions must win');
assert.equal(winners[0].value.status,'confirmed');
for(const o of outcomes.filter(o=>o.status==='rejected')) assert.match(String(o.reason.stderr||o.reason.message),/AGENDA_SLOT_ALREADY_TAKEN/,'only an expected slot conflict is allowed');
const count=()=>sql(`select count(*) from public.agenda_appointments where page_id='${page}';`);
assert.equal(count(),'1','no duplicate or orphan appointments');
const repeats=await Promise.all(Array.from({length:4},()=>asyncSql(booking(winners[0].buyer))));
for(const r of repeats) assert.equal(JSON.parse(r.stdout.trim()).id,winners[0].value.id,'same request must return original booking');
assert.equal(count(),'1','parallel retries must not create duplicates');
console.log('PASS: 8 concurrent sessions, one booking, 7 slot conflicts, 4 safe replays. No live users or payments.');

 
// Canonical RPC installed by the disposable migration chain. Synthetic
// fixtures are confined to the guarded localhost stack destroyed by CI.
const atomicOwner=randomUUID(),atomicSlug='ci-atomic-'+randomUUID();
{
 sql(`insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values('${atomicOwner}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','${atomicOwner}@example.org',now(),false,now(),now());`);
 const create=i=>`begin; set local statement_timeout='15s'; set local role authenticated;
 set local "request.jwt.claim.sub"='${atomicOwner}';
 select public.agenda_create_atomic('${atomicSlug}','Agenda CI ${i}','São Gabriel','Corte CI',45,6000,'week_sat')::text;
 commit;`;
 const results=await Promise.all(Array.from({length:8},(_,i)=>asyncSql(create(i))));
 const rows=results.map(r=>JSON.parse(r.stdout.trim()));
 const created=rows.filter(r=>r.created===true);
 assert.equal(created.length,1,'exactly one initial creation');
 const id=created[0].id;
 assert.ok(/^[0-9a-f-]{36}$/.test(id));
 assert.ok(rows.every(r=>r.id===id&&r.published===true&&r.slug===atomicSlug),'all sessions return same published page');
 assert.equal(sql(`select count(*) from public.agenda_pages where owner_id='${atomicOwner}';`),'1');
 assert.equal(sql(`select count(*) from public.agenda_services where page_id='${id}' and owner_id='${atomicOwner}';`),'1');
 assert.equal(sql(`select count(*) from public.agenda_hours where page_id='${id}' and owner_id='${atomicOwner}';`),'6');
 console.log('PASS: eight independent atomic onboarding sessions; one creation, seven safe replays, one service and six days.');
}

 // Global cap across unrelated establishments; alternate both public RPCs.
 // Independent sessions use the guarded, disposable PostgreSQL CI stack.
{
 const buyer=randomUUID(),replayBuyer=randomUUID();
 const places=Array.from({length:9},()=>({owner:randomUUID(),page:randomUUID(),service:randomUUID(),request:randomUUID()}));
 const users=[buyer,replayBuyer,...places.map(x=>x.owner)];
 const userRows=users.map(id=>"('"+id+"','00000000-0000-0000-0000-000000000000','authenticated','authenticated','"+id+"@example.org',now(),false,now(),now())").join(',');
 const setup=places.map(x=>`set local "request.jwt.claim.sub"='${x.owner}';
 insert into public.agenda_pages(id,owner_id,slug,title,about,city,published)
 values('${x.page}','${x.owner}','ci-cap-${x.page}','Agenda limite CI','Fixture descartável','São Gabriel',true);
 insert into public.agenda_services(id,page_id,owner_id,title,duration_min,price_cents)
 values('${x.service}','${x.page}','${x.owner}','Corte CI',45,6000);
 insert into public.agenda_hours(page_id,owner_id,weekday,opens_min,closes_min)
 values('${x.page}','${x.owner}',extract(dow from ((now() at time zone 'America/Sao_Paulo')::date+2))::int,540,1080);`).join('\n');
 sql(`begin; insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at) values ${userRows}; ${setup} commit;`);
 const time=sql(`select starts_at from public.agenda_available_slots('${places[0].service}',(now() at time zone 'America/Sao_Paulo')::date+2) where label='10:00' limit 1;`);
 assert.ok(time,'cap fixture has valid slot');
 const req=(x,index,id,request,when)=>`begin;set local statement_timeout='15s';set local role authenticated;set local "request.jwt.claim.sub"='${id}';
 select public.${index%2?'agenda_book_staff_slot':'agenda_book_slot'}('${x.service}','${when}'::timestamptz,'Cliente CI','+5555999999999','${request}'${index%2?',null':''})::text;commit;`;
 const results=await Promise.allSettled(places.map((x,i)=>asyncSql(req(x,i,buyer,x.request,time))));
 const accepted=results.filter(x=>x.status==='fulfilled');
 assert.equal(accepted.length,8,'global cap is exactly 8 across different page locks');
 assert.ok(accepted.every(x=>JSON.parse(x.value.stdout.trim()).status==='confirmed'));
 const denied=results.filter(x=>x.status==='rejected');
 assert.equal(denied.length,1);assert.match(String(denied[0].reason.stderr||denied[0].reason.message),/AGENDA_BOOKING_LIMIT/);
 assert.equal(sql(`select count(*) from public.agenda_appointments where customer_id='${buyer}' and status='confirmed';`),'8');
 // Same idempotency key simultaneously on different pages: recover the original.
 const secondTime=sql(`select starts_at from public.agenda_available_slots('${places[0].service}',(now() at time zone 'America/Sao_Paulo')::date+2) where label='15:00' limit 1;`);
 assert.ok(secondTime);
 const shared=randomUUID();
 const duplicates=await Promise.all(places.slice(0,2).map((x,i)=>asyncSql(req(x,i,replayBuyer,shared,secondTime))));
 const returned=duplicates.map(x=>JSON.parse(x.stdout.trim()));
 assert.ok(returned[0].id&&returned[0].id===returned[1].id);
 assert.equal(sql(`select count(*) from public.agenda_appointments where customer_id='${replayBuyer}';`),'1');
 console.log('AGENDA_GLOBAL_CAP_OK: nine sessions across nine establishments, eight bookings, one cap rejection, cross-page replay recovered, no live payments.');
}

// Review the exact delta in the disposable stack only. The baseline migration
// test ran before applying the booking guard, whose new bodies require review.
{
 const {readFileSync}=await import('node:fs');
 const review=readFileSync(new URL('../scripts/agenda-booking-readiness-v1.sql',import.meta.url),'utf8');
 const read=()=>JSON.parse(sql('select public.platform_launch_readiness()'));
 const before=read();
 assert.ok(before.securityBlockers.includes('admin_rpc_browser_exposure'));
 const control=()=>sql('select to_jsonb(c) from public.platform_launch_control c where singleton');
 const original=control();
 const guardPrivileges=()=>sql("select proacl from pg_proc where oid='public.platform_launch_readiness()'::regprocedure");
 const unchanged=guardPrivileges();
 const inventory=()=>sql("select public.tamao_launch_acl_posture_v1()");
 const reviewed=inventory();
 sql(review);
 const after=read();
 assert.deepEqual(after.securityBlockers,before.securityBlockers.filter(c=>c!=='admin_rpc_browser_exposure'));
 assert.deepEqual(after.warnings,before.warnings);
 assert.equal(after.commerceEnabled,before.commerceEnabled);
 assert.equal(after.operationMode,before.operationMode);
 assert.equal(control(),original);
 assert.equal(guardPrivileges(),unchanged);
 assert.equal(inventory(),reviewed);
 sql(review);
 assert.equal(control(),original);
 const drift="REVOKE EXECUTE ON FUNCTION public.agenda_book_slot(uuid,timestamptz,text,text,uuid) FROM authenticated;";
 assert.equal(sql("begin; "+drift+" select (public.platform_launch_readiness()->'securityBlockers') ? 'admin_rpc_browser_exposure'; rollback;"),'t');
 assert.throws(()=>sql("begin; "+drift+review+" rollback;"),e=>String(e.stderr).includes('AGENDA_REVIEW_UNEXPECTED_INVENTORY'));
 assert.equal(inventory(),reviewed);
 assert.equal(control(),original);
 console.log('AGENDA_REVIEW_OK: only booking source delta accepted, replay safe, unrelated drift refused, no grant or commerce change.');
}

// Keep the same release criteria. A single catalog read must see every
// change on the next invocation, including changes in the same transaction.
{
 const {readFileSync}=await import('node:fs');
 const install=readFileSync(new URL('../scripts/launch-readiness-single-inspection-v1.sql',import.meta.url),'utf8');
 const read=()=>sql("select public.platform_launch_readiness()");
 const before=read();
 const inspectorCount=()=>sql("select regexp_count(prosrc,'public.tamao_launch_acl_posture_v1') from pg_proc where oid='public.platform_launch_readiness()'::regprocedure");
 assert.equal(inspectorCount(),'2');
 sql(install);
 assert.equal(inspectorCount(),'1');
 assert.equal(read(),before);
 sql(install);
 assert.equal(read(),before);
 const probe=(change,code)=>assert.equal(sql("begin; "+change+
   " select (public.platform_launch_readiness()->'securityBlockers') ? '"+code+"'; rollback;"),'t');
 probe('revoke execute on function public.agenda_book_slot(uuid,timestamptz,text,text,uuid) from authenticated;', 'admin_rpc_browser_exposure');
 probe('create table public.inspection_fixture(id int); alter table public.inspection_fixture enable row level security; grant select on public.inspection_fixture to authenticated;', 'browser_sensitive_table_acl');
 probe('create table public.inspection_fixture(id int);', 'sensitive_table_rls_disabled');
 assert.equal(read(),before);
 console.log('SINGLE_INSPECTION_OK: identical full response, one local inspection, privilege, table and RLS drift still blocked, replay safe.');
}
