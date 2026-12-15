-- Preserve the established backup readers, with no execution or write grants.
-- Existing individual Studio controls are deliberately untouched.
do $postcheck$
declare t text; reader text; p regprocedure; has_rows boolean;
 tables text[]:=array[
 'studio_bundle_intents_candidate_v1','studio_bundle_acceptance_candidate_v1',
 'studio_bundle_pix_claim_candidate_v1','studio_bundle_payment_binding_candidate_v1',
 'studio_bundle_payment_hold_candidate_v1','studio_bundle_delivery_control_candidate_v1',
 'studio_bundle_delivery_candidate_v1','studio_bundle_finance_control_candidate_v1',
 'studio_bundle_net_proof_candidate_v1','studio_bundle_realization_candidate_v1',
 'studio_bundle_attribution_candidate_v1','studio_bundle_prepared_candidate_v1'];
begin
 foreach t in array tables loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relkind='r' and c.relrowsecurity)
  then raise exception 'BUNDLE_INSTALL_RLS: %',t;end if;
  foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=reader) then
    execute format('revoke all on public.%I from %I',t,reader);
    execute format('grant select on public.%I to %I',t,reader);
    if not has_table_privilege(reader,'public.'||t,'SELECT') or has_table_privilege(reader,'public.'||t,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
    then raise exception 'BUNDLE_INSTALL_BACKUP_ACL: % %',reader,t;end if;
   end if;
  end loop;
  if has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
  or has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
  then raise exception 'BUNDLE_INSTALL_PUBLIC_ACL: %',t;end if;
  if t not in ('studio_bundle_delivery_control_candidate_v1','studio_bundle_finance_control_candidate_v1') then
   execute format('select exists(select 1 from public.%I)',t) into has_rows;
   if has_rows then raise exception 'BUNDLE_INSTALL_NONEMPTY: %',t;end if;
  end if;
 end loop;
 for p in select f.oid::regprocedure from pg_proc f join pg_namespace n on n.oid=f.pronamespace
 where (n.nspname='public' and left(f.proname,14)='studio_bundle_') or n.nspname='studio_bundle_finance_private_candidate_v1'
 loop
  foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=reader) then
    execute format('revoke all on function %s from %I',p,reader);
    if has_function_privilege(reader,p::oid,'EXECUTE') then raise exception 'BUNDLE_INSTALL_BACKUP_EXECUTE: %',p;end if;
   end if;
  end loop;
  if has_function_privilege('anon',p::oid,'EXECUTE') or has_function_privilege('authenticated',p::oid,'EXECUTE')
  then raise exception 'BUNDLE_INSTALL_PUBLIC_EXECUTE: %',p;end if;
 end loop;
 if (select count(*) from public.studio_bundle_delivery_control_candidate_v1 where singleton and not enabled)<>1
 or (select count(*) from public.studio_bundle_finance_control_candidate_v1 where singleton and not net_enabled and not realization_enabled)<>1
 then raise exception 'BUNDLE_INSTALL_GATE_OPEN';end if;
end $postcheck$;
