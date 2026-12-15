import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
assert.equal(process.env.CI,'true');
for(const k of ['SUPABASE_ACCESS_TOKEN','SUPABASE_DB_PASSWORD','SUPABASE_SERVICE_ROLE_KEY',
 'ADS_MP_ACCESS_TOKEN','MERCADOPAGO_ACCESS_TOKEN'])assert.equal(process.env[k]||'','');
const sql=q=>execFileSync('psql',['--host=127.0.0.1','--port=54322',
 '--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1',
 '--tuples-only','--no-align','--quiet','--command='+q],{
 encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},timeout:120000}).trim();
assert.equal(sql('select current_database()'),'postgres');
assert.equal(sql('select count(*) from public.ads_institutional_campaigns_v1_916'),'0');
sql("BEGIN;\nDO $test$\nDECLARE\n actor uuid;campaign uuid;v_token uuid;replayed jsonb;d jsonb;\n request uuid:=gen_random_uuid();stranger uuid:=gen_random_uuid();bad boolean;\n before_invoices integer;before_commercial integer;\nBEGIN\n SELECT user_id INTO actor FROM public.platform_admins WHERE active AND admin_role='superadmin' LIMIT 1;\n IF actor IS NULL THEN RAISE EXCEPTION 'V916_SUPERADMIN_REQUIRED';END IF;\n SELECT count(*) INTO before_invoices FROM public.ads_independent_checkouts_v1_886;\n SELECT count(*) INTO before_commercial FROM public.ads_independent_campaigns_v1_884;\n IF EXISTS(SELECT 1 FROM public.ads_independent_sales_controls_v1_886 WHERE sales_enabled)\n THEN RAISE EXCEPTION 'V916_PAID_SALES_STARTED_ENABLED';END IF;\n bad:=false;\n BEGIN\n  PERFORM public.admin_ads_institutional_manage_v1_916(\n   stranger,'create',null,null,gen_random_uuid(),'home',7,100,\n   'Tentativa sem privilégio para publicar institucional.');\n EXCEPTION WHEN SQLSTATE '42501' THEN bad:=true;END;\n IF NOT bad THEN RAISE EXCEPTION 'V916_UNAUTHORIZED_CREATE';END IF;\n d:=public.admin_ads_institutional_manage_v1_916(actor,'create',null,null,request,\n  'home',7,100,'Preparar comunicação institucional gratuita em banco descartável.');\n campaign:=(d->>'campaignId')::uuid;\n IF campaign IS NULL OR d->>'status'<>'approved' OR d->>'paymentCreated'<>'false'\n THEN RAISE EXCEPTION 'V916_CREATE_INCORRECT'; END IF;\n replayed:=public.admin_ads_institutional_manage_v1_916(actor,'create',null,null,request,\n  'home',7,100,'Preparar comunicação institucional gratuita em banco descartável.');\n IF replayed->>'replayed'<>'true' OR (replayed->>'campaignId')::uuid<>campaign\n THEN RAISE EXCEPTION 'V916_REPLAY_DUPLICATED';END IF;\n bad:=false;\n BEGIN\n  PERFORM public.admin_ads_institutional_manage_v1_916(actor,'create',null,null,request,\n   'services',7,100,'Alteração inválida de campanha usando o mesmo identificador.');\n EXCEPTION WHEN SQLSTATE '40001' THEN bad:=true;END;\n IF NOT bad THEN RAISE EXCEPTION 'V916_IDEMPOTENCY_CONFLICT_MISSING';END IF;\n d:=public.ads_institutional_issue_v1_916('São Gabriel','RS',repeat('a',64));\n IF d->'slot'<>'null'::jsonb THEN RAISE EXCEPTION 'V916_DRAFT_VISIBLE';END IF;\n d:=public.admin_ads_institutional_manage_v1_916(actor,'publish',campaign,1,null,\n  null,null,null,'Publicar material institucional sem cobrança depois de conferência.');\n IF d->>'status'<>'active' OR d->>'version'<>'2'\n THEN RAISE EXCEPTION 'V916_PUBLISH_FAILED'; END IF;\n d:=public.ads_institutional_issue_v1_916('Outra Cidade','RS',repeat('a',64));\n IF d->'slot'<>'null'::jsonb THEN RAISE EXCEPTION 'V916_WRONG_CITY_LEAK';END IF;\n d:=public.ads_institutional_issue_v1_916('São Gabriel','RS',repeat('a',64));\n v_token:=(d->'slot'->>'challenge')::uuid;\n IF v_token IS NULL OR d->'slot'->>'label'<>'Institucional'\n  OR d->>'billingEnabled'<>'false' OR d->>'noCharge'<>'true'\n THEN RAISE EXCEPTION 'V916_FREE_SLOT_INVALID';END IF;\n d:=public.ads_institutional_confirm_v1_916(v_token,repeat('a',64),1400,60);\n IF d->>'countedForDiagnostics'<>'false' THEN RAISE EXCEPTION 'V916_EARLY_VIEW';END IF;\n UPDATE public.ads_institutional_challenges_v1_916\n SET issued_at=clock_timestamp()-interval '2 seconds' WHERE token=v_token;\n d:=public.ads_institutional_confirm_v1_916(v_token,repeat('a',64),1400,60);\n IF d->>'recognized'<>'true' OR d->>'countedForDiagnostics'<>'true'\n  OR d->>'billable'<>'false'\n THEN RAISE EXCEPTION 'V916_VIEW_CONFIRMED_INCORRECTLY';END IF;\n d:=public.ads_institutional_confirm_v1_916(v_token,repeat('a',64),1400,60);\n IF d->>'countedForDiagnostics'<>'false' OR d->>'reason'<>'replay'\n THEN RAISE EXCEPTION 'V916_VIEW_REPLAY';END IF;\n d:=public.admin_ads_institutional_read_v1_916(actor);\n IF d->>'readOnly'<>'true' OR d->>'billingEnabled'<>'false'\n  OR jsonb_array_length(d->'rows')<>1\n THEN RAISE EXCEPTION 'V916_ADMIN_READ_INVALID';END IF;\n bad:=false;\n BEGIN\n  PERFORM public.admin_ads_institutional_read_v1_916(stranger);\n EXCEPTION WHEN SQLSTATE '42501' THEN bad:=true;END;\n IF NOT bad THEN RAISE EXCEPTION 'V916_FOREIGN_READ';END IF;\n d:=public.admin_ads_institutional_manage_v1_916(actor,'pause',campaign,2,null,\n  null,null,null,'Interromper a publicidade institucional para teste reversível.');\n IF d->>'status'<>'paused' THEN RAISE EXCEPTION 'V916_PAUSE_FAILED';END IF;\n d:=public.ads_institutional_issue_v1_916('São Gabriel','RS',repeat('b',64));\n IF d->'slot'<>'null'::jsonb THEN RAISE EXCEPTION 'V916_PAUSED_DELIVERY';END IF;\n d:=public.admin_ads_institutional_manage_v1_916(actor,'resume',campaign,3,null,\n  null,null,null,'Retomar a publicidade gratuita dentro do prazo já contratado.');\n IF d->>'status'<>'active' THEN RAISE EXCEPTION 'V916_RESUME_FAILED'; END IF;\n -- Force a cap with verified diagnostic signals, never a charge.\n INSERT INTO public.ads_institutional_challenges_v1_916(token,campaign_id,viewer_hash,\n  issued_at,expires_at)\n SELECT gen_random_uuid(),campaign,lpad(to_hex(n),64,'0'),\n  clock_timestamp()-interval '2 seconds',clock_timestamp()+interval '1 minute'\n FROM generate_series(1,99)n;\n INSERT INTO public.ads_institutional_signals_v1_916(token,campaign_id,viewer_hash,\n  visible_ms,visible_percent)\n SELECT t.token,t.campaign_id,t.viewer_hash,1400,60 FROM public.ads_institutional_challenges_v1_916 t\n WHERE t.campaign_id=campaign AND t.token<>v_token;\n IF (SELECT count(*) FROM public.ads_institutional_signals_v1_916\n  WHERE campaign_id=campaign)<>100 THEN RAISE EXCEPTION 'V916_VIEW_CAP_SETUP';END IF;\n d:=public.ads_institutional_issue_v1_916('São Gabriel','RS',repeat('f',64));\n IF d->'slot'<>'null'::jsonb THEN RAISE EXCEPTION 'V916_VIEW_CAP_IGNORED';END IF;\n IF (SELECT count(*) FROM public.ads_independent_checkouts_v1_886)<>before_invoices\n  OR (SELECT count(*) FROM public.ads_independent_campaigns_v1_884)<>before_commercial\n  OR EXISTS(SELECT 1 FROM public.ads_independent_sales_controls_v1_886 WHERE sales_enabled)\n THEN RAISE EXCEPTION 'V916_CROSSED_PAID_SALES';END IF;\n IF has_table_privilege('anon','public.ads_institutional_campaigns_v1_916','SELECT')\n  OR has_table_privilege('authenticated','public.ads_institutional_signals_v1_916','SELECT')\n  OR has_function_privilege('authenticated',\n   'public.admin_ads_institutional_manage_v1_916(uuid,text,uuid,integer,uuid,text,integer,integer,text)','EXECUTE')\n  OR NOT has_function_privilege('service_role',\n   'public.ads_institutional_issue_v1_916(text,text,text)','EXECUTE')\n THEN RAISE EXCEPTION 'V916_PRIVILEGE_LEAK';END IF;\nEND;\n$test$;\nROLLBACK;");
assert.equal(sql('select count(*) from public.ads_institutional_campaigns_v1_916'),'0');
assert.equal(sql('select count(*) from public.ads_institutional_signals_v1_916'),'0');
console.log('V1.916 PASS: superadmin-only institutional Ads, no paid ledgers, view limits, pause/resume, no payment, rollback.');


// Independent PostgreSQL connections: force contention at the final hourly
// slot. Use the exact existing migration and incremental patch in a fresh DB.
{
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const {randomUUID}=await import('node:crypto');
 const {fileURLToPath}=await import('node:url');
 const db='ads_institutional_ci_'+randomUUID().replaceAll('-','');
 const env={...process.env,PGPASSWORD:'postgres',PGOPTIONS:'-c statement_timeout=15000 -c lock_timeout=10000'};
 const params=(database=db)=>['--host=127.0.0.1','--port=54322','--username=postgres','--dbname='+database,'--no-psqlrc','-v','ON_ERROR_STOP=1','-qAt'];
 const run=(q,database=db)=>execFileSync('psql',[...params(database),'-c',q],{env,encoding:'utf8',timeout:20000}).trim();
 const execAsync=promisify(execFile);
 const owner=randomUUID(),campaign=randomUUID(),h='a'.repeat(64),other='b'.repeat(64);
 let created=false;
 try{
  run('create database '+db,'postgres');created=true;
  run('create schema auth; create table auth.users(id uuid primary key); create table public.platform_admins(user_id uuid,active boolean,admin_role text);');
  for(const path of ['../supabase/migrations/20261109190000_ads_institutional_owner_v1_916.sql','../scripts/ads-institutional-issuance-concurrency-v1.sql']){
   execFileSync('psql',[...params(),'-f',fileURLToPath(new URL(path,import.meta.url))],{env,timeout:20000,stdio:'pipe'});
  }
  run("insert into auth.users values('"+owner+"'); insert into public.ads_institutional_campaigns_v1_916(id,request_id,created_by,template_key,title,description,destination_url,duration_days,view_limit,status,run_started_at,run_ends_at) values('"+campaign+"',gen_random_uuid(),'"+owner+"','home','Disposable campaign','Disposable institution campaign fixture','https://tamao.com.br/',7,100,'active',now()-interval '1 day',now()+interval '1 day'); insert into public.ads_institutional_challenges_v1_916(campaign_id,viewer_hash) select '"+campaign+"','"+h+"' from generate_series(1,59);");
  assert.equal(run("select has_function_privilege('anon','public.ads_institutional_issue_v1_916(text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.ads_institutional_issue_v1_916(text,text,text)','EXECUTE')"),'f');
  const invoke=hash=>"select public.ads_institutional_issue_v1_916('São Gabriel','RS','"+hash+"')";
  const nullState=JSON.parse(run("set role service_role; select public.ads_institutional_issue_v1_916('São Gabriel',null,'"+h+"')"));
  assert.equal(nullState.slot,null);
  const nullHash=JSON.parse(run("set role service_role; select public.ads_institutional_issue_v1_916('São Gabriel','RS',null)"));
  assert.equal(nullHash.slot,null);
  // One holder explicitly keeps its transaction open. Start competing
  // independent connections while the holder retains the per-viewer lock.
  const holder=execAsync('psql',[...params(),'-c','begin; set local role service_role; '+invoke(h)+'; select pg_sleep(2); commit;'],{env:{...env,PGAPPNAME:'ads_issue_holder'},encoding:'utf8',timeout:20000});
  let observed=false;
  for(let i=0;i<50;i++){
   if(run("select count(*) from pg_stat_activity where application_name='ads_issue_holder' and wait_event='PgSleep'")==='1'){observed=true;break;}
   await new Promise(r=>setTimeout(r,40));
  }
  assert.ok(observed,'Expected holder to retain the transaction lock');
  const retries=Array.from({length:7},()=>execAsync('psql',[...params(),'-c','set role service_role; '+invoke(h)],{env,encoding:'utf8',timeout:20000}));
  // The unrelated viewer must complete even while the holder is sleeping.
  const independent=await execAsync('psql',[...params(),'-c','set role service_role; '+invoke(other)],{env,encoding:'utf8',timeout:20000});
  assert.ok(JSON.parse(independent.stdout.trim()).slot?.challenge);
  const outcomes=await Promise.all(retries);
  assert.ok(outcomes.every(x=>JSON.parse(x.stdout.trim()).slot===null));
  const first=await holder;assert.ok(JSON.parse(first.stdout.trim()).slot?.challenge);
  assert.equal(run("select count(*) from public.ads_institutional_challenges_v1_916 where viewer_hash='"+h+"'"),'60');
  assert.equal(run("select count(*) from public.ads_institutional_challenges_v1_916 where viewer_hash='"+other+"'"),'1');
  assert.equal(run('select count(*) from public.ads_institutional_signals_v1_916'),'0');
  console.log('ADS_INSTITUTIONAL_CONCURRENCY_OK: 8 independent requests for final hourly slot, one issued, seven blocked, distinct viewer independent, no billable signals.');
 }finally{if(created)run('drop database '+db+' with (force)','postgres');}
}
