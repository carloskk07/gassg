-- Owner-only maintenance; no schedule is installed by this script.
-- 30 days of successful cron runs and rate buckets, 7 days of expired unused
-- institutional challenges. Never delete failed/active jobs, verified view
-- signals, commercial ads, receipts, financial ledger or customer records.
create or replace function tamao_internal.operational_retention_v1(p_apply boolean default false,p_limit integer default 5000)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $retention$
declare
 v_now timestamptz:=clock_timestamp();
 v_cron integer:=0; v_ads integer:=0; v_rate integer:=0;
begin
 if p_apply is null or p_limit is null or p_limit not between 1 and 5000 then
  raise exception 'OPERATIONAL_RETENTION_INVALID' using errcode='22023';
 end if;
 if p_apply and not pg_try_advisory_xact_lock(hashtextextended('tamao-operational-retention-v1',0)) then
  return jsonb_build_object('state','busy','applied',false);
 end if;
 if not p_apply then
  select count(*) into v_cron from (select runid from cron.job_run_details
   where status='succeeded' and start_time<v_now-interval '30 days' and end_time<v_now-interval '30 days'
   order by runid limit p_limit) x;
  select count(*) into v_ads from (select c.token from public.ads_institutional_challenges_v1_916 c
   where c.expires_at<v_now-interval '7 days' and c.issued_at<v_now-interval '7 days'
   and not exists(select 1 from public.ads_institutional_signals_v1_916 s where s.token=c.token)
   order by c.expires_at,c.token limit p_limit) x;
  select count(*) into v_rate from (select key_hash,action_name,window_started_at from public.public_hashed_rate_limits
   where updated_at<v_now-interval '30 days' and window_started_at<v_now-interval '30 days'
   order by updated_at,key_hash,action_name,window_started_at limit p_limit) x;
 else
  with candidates as (select runid from cron.job_run_details
   where status='succeeded' and start_time<v_now-interval '30 days' and end_time<v_now-interval '30 days'
   order by runid limit p_limit for update skip locked),
  deleted as (delete from cron.job_run_details r using candidates c where r.runid=c.runid returning 1)
  select count(*) into v_cron from deleted;
  with candidates as (select c.token from public.ads_institutional_challenges_v1_916 c
   where c.expires_at<v_now-interval '7 days' and c.issued_at<v_now-interval '7 days'
   and not exists(select 1 from public.ads_institutional_signals_v1_916 s where s.token=c.token)
   order by c.expires_at,c.token limit p_limit for update of c skip locked),
  deleted as (delete from public.ads_institutional_challenges_v1_916 c using candidates k where c.token=k.token
   and not exists(select 1 from public.ads_institutional_signals_v1_916 s where s.token=c.token) returning 1)
  select count(*) into v_ads from deleted;
  with candidates as (select key_hash,action_name,window_started_at from public.public_hashed_rate_limits
   where updated_at<v_now-interval '30 days' and window_started_at<v_now-interval '30 days'
   order by updated_at,key_hash,action_name,window_started_at limit p_limit for update skip locked),
  deleted as (delete from public.public_hashed_rate_limits r using candidates c
   where (r.key_hash,r.action_name,r.window_started_at)=(c.key_hash,c.action_name,c.window_started_at)
   and r.updated_at<v_now-interval '30 days' returning 1)
  select count(*) into v_rate from deleted;
 end if;
 return jsonb_build_object('state',case when p_apply then 'applied' else 'preview' end,'applied',p_apply,
  'limitPerTable',p_limit,'successfulCronRuns',v_cron,'unusedExpiredAdChallenges',v_ads,'expiredRateBuckets',v_rate,
  'financialRecordsTouched',false);
end $retention$;
revoke all on function tamao_internal.operational_retention_v1(boolean,integer) from public,anon,authenticated,service_role;
grant execute on function tamao_internal.operational_retention_v1(boolean,integer) to postgres;
-- Additional roles cannot invoke the owner-only maintenance function.
do $acl$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on function tamao_internal.operational_retention_v1(boolean,integer) from %I',r);
  end if;
 end loop;
end $acl$;
