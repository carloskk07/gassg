\set ON_ERROR_STOP on
-- Run only on the disposable integration database. Every fixture is rolled back.
begin;
\ir ../../scripts/tamao-operational-retention-v1.sql
do $proof$
declare
 u uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); expired uuid:=gen_random_uuid();
 evidenced uuid:=gen_random_uuid(); fresh uuid:=gen_random_uuid();
 h text:=repeat('a',64); run_old bigint:=-900000000000000001;
 run_failed bigint:=-900000000000000002; run_fresh bigint:=-900000000000000003;
 run_active bigint:=-900000000000000004; v jsonb;
begin
 if has_function_privilege('anon','tamao_internal.operational_retention_v1(boolean,integer)','EXECUTE')
 or has_function_privilege('authenticated','tamao_internal.operational_retention_v1(boolean,integer)','EXECUTE')
 or has_function_privilege('service_role','tamao_internal.operational_retention_v1(boolean,integer)','EXECUTE') then
  raise exception 'RETENTION_ACL_LEAK';
 end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(u,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',u::text||'@example.invalid',now(),false,now(),now());
 insert into public.ads_institutional_campaigns_v1_916(id,request_id,created_by,template_key,title,description,destination_url,duration_days,view_limit)
 values(a,gen_random_uuid(),u,'home','Disposable campaign','Disposable nonmonetary retention fixture','https://tamao.com.br/',7,100);
 insert into public.ads_institutional_challenges_v1_916(token,campaign_id,viewer_hash,issued_at,expires_at) values
 (expired,a,h,now()-interval '40 days',now()-interval '39 days'),
 (evidenced,a,h,now()-interval '40 days',now()-interval '39 days'),
 (fresh,a,h,now(),now()+interval '90 seconds');
 insert into public.ads_institutional_signals_v1_916(token,campaign_id,viewer_hash,visible_ms,visible_percent,recorded_at)
 values(evidenced,a,h,1000,50,now()-interval '39 days');
 insert into public.public_hashed_rate_limits(key_hash,action_name,window_started_at,request_count,updated_at) values
 (h,'retention-fixture',now()-interval '40 days',1,now()-interval '40 days'),
 (h,'retention-fixture',now(),1,now()),
 (h,'retention-fixture-recent-update',now()-interval '40 days',1,now());
 insert into cron.job_run_details(runid,jobid,database,username,command,status,start_time,end_time) values
 (run_old,999999,current_database(),current_user,'select 1','succeeded',now()-interval '40 days',now()-interval '40 days'),
 (run_failed,999999,current_database(),current_user,'select 1','failed',now()-interval '40 days',now()-interval '40 days'),
 (run_fresh,999999,current_database(),current_user,'select 1','succeeded',now(),now()),
 (run_active,999999,current_database(),current_user,'select 1','running',now()-interval '40 days',null);
 v:=tamao_internal.operational_retention_v1();
 if v->>'state'<>'preview' or not exists(select 1 from cron.job_run_details where runid=run_old)
 or not exists(select 1 from public.ads_institutional_challenges_v1_916 where token=expired)
 then raise exception 'RETENTION_PREVIEW_MUTATED';end if;
 begin perform tamao_internal.operational_retention_v1(true,5001);raise exception 'LIMIT_NOT_ENFORCED';
 exception when invalid_parameter_value then null;end;
 v:=tamao_internal.operational_retention_v1(true,5000);
 if v->>'state'<>'applied' or v->>'financialRecordsTouched'<>'false'
 or exists(select 1 from cron.job_run_details where runid=run_old)
 or (select count(*) from cron.job_run_details where runid in(run_failed,run_fresh,run_active))<>3
 or exists(select 1 from public.ads_institutional_challenges_v1_916 where token=expired)
 or (select count(*) from public.ads_institutional_challenges_v1_916 where token in(evidenced,fresh))<>2
 or not exists(select 1 from public.ads_institutional_signals_v1_916 where token=evidenced)
 or (select count(*) from public.public_hashed_rate_limits where key_hash=h and action_name like 'retention-fixture%')<>2
 then raise exception 'RETENTION_PROTECTION_FAILED %',v;end if;
 v:=tamao_internal.operational_retention_v1(true,1);
 if (v->>'successfulCronRuns')::int>1 or (v->>'unusedExpiredAdChallenges')::int>1 or (v->>'expiredRateBuckets')::int>1 then
  raise exception 'RETENTION_BATCH_LIMIT_FAILED';end if;
 raise notice 'TAMAO_OPERATIONAL_RETENTION_OK: dry run, bounded cleanup, errors and active runs retained, verified advertising evidence preserved, live rate limits retained, private ACL';
end $proof$;
rollback;
