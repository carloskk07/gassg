-- Disposable release package only. No hosted installation or activation.
-- Preserve the invoker candidate for isolated regression suites; seal the
-- generated package by moving the guarded writer behind a private boundary.
create schema studio_premium_intent_private;
revoke all on schema studio_premium_intent_private from public,anon,authenticated,service_role;
grant usage on schema studio_premium_intent_private to service_role;
alter function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) set schema studio_premium_intent_private;
alter function studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) security definer;
revoke all on function studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) to service_role;
-- The only public API entry is an invoker wrapper; the private writer retains
-- the exact advisory lock, replay, offer and gate validation from #1397.
-- Server adapter must still verify the permanent Auth identity independently.
create function public.studio_premium_guarded_intent_candidate_v1(p_owner uuid,p_key uuid,p_offer uuid,p_terms text)
returns uuid language sql volatile security invoker set search_path=pg_catalog as $$
 select studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(p_owner,p_key,p_offer,p_terms)
$$;
revoke all on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) to service_role;
revoke all on function public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
revoke insert,update,delete,truncate on public.studio_premium_orders_candidate_v1 from public,anon,authenticated,service_role;
do $readers$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on schema studio_premium_intent_private from %I',r);
   -- Catalog backup requires USAGE, never CREATE or function execution.
   execute format('grant usage on schema studio_premium_intent_private to %I',r);
   execute format('revoke all on function studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from %I',r);
   execute format('revoke all on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from %I',r);
   execute format('revoke all on function public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text) from %I',r);
  end if;
 end loop;
end $readers$;
