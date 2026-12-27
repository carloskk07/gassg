-- A separate reviewed installation is required for the shared finance bridge.
alter table public.studio_publica_control_v1 add constraint studio_publica_staged_v1
 check(not sales_enabled and not finance_ready and not recovery_enabled and recovery_checked_at is null);
create index studio_publica_review_actor_v1 on public.studio_publica_reviews_v1(moderator_id,reviewed_at desc);
create index studio_publica_reports_open_v1 on public.studio_publica_reports_v1(page_id,revision) where reports>reviewed;
-- Enforce the public read switch even for a direct service RPC. Keep the
-- underlying projector private and reuse all its receipt and expiry checks.
alter function public.studio_publica_view_v1(text) rename to studio_publica_project_v1;
revoke all on function public.studio_publica_project_v1(text) from public,anon,authenticated,service_role;
create function public.studio_publica_view_v1(p_slug text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select case when public.studio_publica_ready_v1() then public.studio_publica_project_v1(p_slug) end
$$;
revoke all on function public.studio_publica_view_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_view_v1(text) to service_role;
-- Restore is performed separately by the database owner. A backup reader
-- may read these nine tables but cannot issue RPCs, update data or schedule.
do $permissions$
declare obj record; reader text; n integer:=0; f integer:=0;
begin
 for obj in select c.oid,c.relname,c.relrowsecurity from pg_class c where c.relnamespace='public'::regnamespace
  and c.relkind='r' and starts_with(c.relname,'studio_publica_') loop
  n:=n+1;
  if not obj.relrowsecurity then raise exception 'PUBLICA_RLS %',obj.relname;end if;
  foreach reader in array array['anon','authenticated','service_role'] loop
   if has_table_privilege(reader,obj.oid,'select,insert,update,delete,truncate,references,trigger,maintain')
   then raise exception 'PUBLICA_TABLE_EXPOSED % %',obj.relname,reader;end if;
  end loop;
  foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
   if to_regrole(reader) is not null then
    if not has_table_privilege(reader,'public.studio_premium_orders_candidate_v1','select') then raise exception 'PUBLICA_UNKNOWN_READER %',reader;end if;
    execute format('revoke all privileges on table public.%I from %I',obj.relname,reader);
    execute format('grant select on table public.%I to %I',obj.relname,reader);
    if has_table_privilege(reader,obj.oid,'insert,update,delete,truncate,references,trigger,maintain')
     or not has_table_privilege(reader,obj.oid,'select') then raise exception 'PUBLICA_READER_ACL % %',obj.relname,reader;end if;
   end if;
  end loop;
 end loop;
 for obj in select p.oid,p.proname,p.proconfig from pg_proc p where p.pronamespace='public'::regnamespace
  and starts_with(p.proname,'studio_publica_') loop
  f:=f+1;
  if not coalesce('search_path=pg_catalog'=any(obj.proconfig),false) then raise exception 'PUBLICA_PATH %',obj.proname;end if;
  foreach reader in array array['anon','authenticated','tamao_backup','supabase_read_only_user'] loop
   if to_regrole(reader) is not null then
    if has_function_privilege(reader,obj.oid,'execute') then raise exception 'PUBLICA_FUNCTION_EXPOSED % %',obj.proname,reader;end if;
   end if;
  end loop;
 end loop;
 if n<>9 or f<>36 then raise exception 'PUBLICA_OBJECT_COUNT % %',n,f;end if;
 if not exists(select 1 from public.studio_publica_control_v1 where singleton and not workspace_enabled and not sales_enabled and not finance_ready and not recovery_enabled)
 or public.studio_publica_ready_v1() or public.studio_publica_dispatch_tick_v1()
 or has_function_privilege('service_role','public.studio_publica_dispatch_tick_v1()','execute')
 or has_function_privilege('service_role','public.studio_publica_project_v1(text)','execute')
 or has_function_privilege('service_role','public.studio_publica_apply_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean)','execute')
 or not has_function_privilege('service_role','public.studio_publica_review_v1(uuid,uuid,uuid,bigint,text,bigint,text)','execute')
 then raise exception 'PUBLICA_CLOSED_INSTALL_FAILED';end if;
end $permissions$;
