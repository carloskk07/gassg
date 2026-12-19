-- Candidate installation: use one transaction. Never overwrite a partial install.
do $preflight$
declare dep text;
begin
 foreach dep in array array['auth.users','public.referrals','public.network_module_invite_bindings_v1_1041','public.platform_admins'] loop
  if to_regclass(dep) is null then raise exception 'BUNDLE_INSTALL_MISSING_DEPENDENCY: %',dep;end if;
 end loop;
 if to_regnamespace('studio_bundle_finance_private_candidate_v1') is not null
 or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and left(c.relname,14)='studio_bundle_')
 or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and left(p.proname,14)='studio_bundle_')
 then raise exception 'BUNDLE_INSTALL_ALREADY_PRESENT_OR_PARTIAL';end if;
end $preflight$;
