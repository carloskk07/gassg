-- Start the owner workspace, moderation and receiver checks. No sale yet.
-- Single statement. No new customer, order, test payment or production secret.
do $start$
declare job_id bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
 perform 1 from public.studio_publica_control_v1 where singleton and not workspace_enabled and not sales_enabled
 and not finance_ready and not recovery_enabled and recovery_checked_at is null for update;
 if not found or exists(select 1 from pg_constraint where conrelid='public.studio_publica_control_v1'::regclass
  and conname='studio_publica_staged_v1') or exists(select 1 from public.studio_publica_bindings_v1)
  or exists(select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r'
    and starts_with(relname,'studio_publica_') and not relrowsecurity)
  or exists(select 1 from cron.job where jobname='tamao-studio-publica-recovery-v1' or command ilike '%studio_publica_dispatch_tick_v1%')
  or not has_function_privilege('service_role','public.studio_publica_contract_v1(uuid,uuid,uuid)','execute')
  or not exists(select 1 from public.platform_admins a where public.studio_publica_moderator_allowed_v1(a.user_id))
  then raise exception 'PUBLICA_NOT_READY_TO_START';end if;
 update public.studio_publica_control_v1 set workspace_enabled=true,finance_ready=true,recovery_enabled=true where singleton;
 job_id:=cron.schedule('tamao-studio-publica-recovery-v1','* * * * *','select public.studio_publica_dispatch_tick_v1()');
 if job_id is null or not public.studio_publica_ready_v1() or public.studio_publica_sale_ready_v1('studio_publica_30')
 then raise exception 'PUBLICA_UNEXPECTED_STATE';end if;
end $start$;
