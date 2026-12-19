-- Install once, atomically, only on the original, never-enabled dispatcher.
-- No change to the sender, device consent, job command, period or credentials.
-- Bind the existing scheduler to the same operator-controlled switch as the
-- worker. An inactive worker must not generate a job history row every 15 s.
set local lock_timeout = '3s';
lock table public.merchant_push_cron_config in share row exclusive mode;

-- The configuration writer does not have cron access. This trigger is private,
-- accepts no caller-controlled job id or command, and has no client RPC.
create function tamao_internal.merchant_push_sync_job_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $sync$
declare
 target bigint;
begin
 if tg_relid<>'public.merchant_push_cron_config'::regclass or tg_op<>'UPDATE'
    or tg_when<>'AFTER' or tg_level<>'ROW' or new.id is not true then
   raise exception 'PUSH_SCHEDULER_CONTEXT';
 end if;
 if old.enabled is not distinct from new.enabled then return new;end if;
 select jobid into target from cron.job
 where jobname='tamao-merchant-push-v1-288' and username=current_user
   and database=current_database() and schedule='15 seconds'
   and command='select public.merchant_push_cron_tick()';
 if target is null then
   if new.enabled then raise exception 'PUSH_SCHEDULER_CHANGED';end if;
   return new;
 end if;
 if new.enabled then
   perform cron.alter_job(target,active:=true);
 else
   -- An operator must still be able to stop dispatch if pg_cron is down.
   begin
     perform cron.alter_job(target,active:=false);
   exception when others then
     raise warning 'PUSH_IDLE_SCHEDULE_SYNC_FAILED';
   end;
 end if;
 return new;
end
$sync$;
revoke all on function tamao_internal.merchant_push_sync_job_v1() from public,anon,authenticated,service_role;
create trigger merchant_push_sync_job_v1 after update of enabled on public.merchant_push_cron_config
 for each row when (old.enabled is distinct from new.enabled)
 execute function tamao_internal.merchant_push_sync_job_v1();

do $install$
declare
 target bigint;
begin
 if not exists(select from public.merchant_push_cron_config c
     where c.id and not c.enabled and c.enabled_at is null and c.last_enqueued_at is null)
   or not exists(select from public.merchant_push_keyring where id and not sender_enabled)
   or exists(select from pg_roles r where r.rolname in ('anon','authenticated','service_role','tamao_backup','supabase_read_only_user')
     and has_function_privilege(r.oid,'tamao_internal.merchant_push_sync_job_v1()'::regprocedure,'EXECUTE'))
 then raise exception 'PUSH_SCHEDULER_INSTALL_BLOCKED';end if;
 select jobid into strict target from cron.job
 where jobname='tamao-merchant-push-v1-288' and username=current_user
   and database=current_database() and schedule='15 seconds' and active
   and command='select public.merchant_push_cron_tick()';
 perform cron.alter_job(target,active:=false);
 if not exists(select from cron.job where jobid=target and not active)
 then raise exception 'PUSH_IDLE_SCHEDULE_POSTCHECK';end if;
end
$install$;
