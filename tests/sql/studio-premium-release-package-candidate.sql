-- Run after assembling and applying the proposed package inside a transaction.
do $proof$
declare t text; r text; f regprocedure; n int:=0; funcs int:=0;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled and pool_effective_after is null and pool_terms_approved_at is null and pool_terms_reference is null) or (select count(*) from public.studio_premium_controls_candidate_v1)<>1 then raise exception 'PREMIUM_RELEASE_GATE_OPEN';end if;
 foreach t in array array['studio_premium_controls_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_events_candidate_v1','studio_premium_receipt_anchors_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_receipt_events_candidate_v1','studio_extra_projects_candidate_v1','studio_premium_issuance_claims_candidate_v1','studio_premium_net_candidate_v1','studio_premium_net_review_candidate_v1','studio_premium_realization_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_direct_awards_candidate_v1','studio_premium_pool_policy_snapshot_candidate_v1','studio_premium_reconcile_cursor_candidate_v1','studio_premium_attribution_candidate_v1'] loop
  if not exists(select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'PREMIUM_RLS_MISSING %',t;end if;
  foreach r in array array['anon','authenticated'] loop
   if has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'PREMIUM_BROWSER_TABLE_ACCESS % %',r,t;end if;
  end loop;
  foreach r in array array['tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=r) then
    if not has_table_privilege(r,'public.'||t,'SELECT') or has_table_privilege(r,'public.'||t,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'PREMIUM_BACKUP_ACL % %',r,t;end if;
   end if;
  end loop;
  if t not in ('studio_premium_controls_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_reconcile_cursor_candidate_v1') then execute format('select count(*) from public.%I',t) into n;if n<>0 then raise exception 'PREMIUM_RELEASE_NOT_EMPTY %',t;end if;end if;
 end loop;
 for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
 ('studio_premium_guarded_intent_candidate_v1','studio_premium_apply_candidate_v1','studio_premium_active_candidate_v1','studio_premium_require_receipt_candidate_v1','studio_premium_anchor_candidate_v1','studio_premium_record_receipt_candidate_v1','studio_extra_validate_candidate_v1','studio_extra_write_candidate_v1','studio_extra_read_candidate_v1','studio_extra_list_candidate_v1','studio_premium_context_candidate_v1','studio_extra_deliver_candidate_v1','studio_premium_claim_issuance_candidate_v1','studio_premium_checkout_status_candidate_v1','studio_premium_record_net_candidate_v1','studio_premium_net_status_candidate_v1','studio_premium_net_context_candidate_v1','studio_premium_flag_net_review_candidate_v1','studio_premium_realize_candidate_v1','studio_premium_realization_status_candidate_v1','studio_premium_network_source_candidate_v1','studio_premium_pool_allocate_candidate_v1','studio_premium_admin_summary_candidate_v1','studio_premium_direct_allocate_candidate_v1','studio_premium_benefit_recheck_candidate_v1','studio_premium_reconcile_page_candidate_v1','studio_premium_reconcile_claim_candidate_v1','studio_premium_reconcile_finish_candidate_v1','studio_premium_allocate_rechecked_candidate_v1')
 loop
  funcs:=funcs+1;
  if not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'PREMIUM_SERVICE_RPC_MISSING %',f;end if;
  foreach r in array array['anon','authenticated','tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=r) then
    if has_function_privilege(r,f,'EXECUTE') then raise exception 'PREMIUM_RPC_ACCESS % %',r,f;end if;
   end if;
  end loop;
 end loop;
 if funcs<>29 then raise exception 'PREMIUM_RPC_COUNT %',funcs;end if;
 if has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'STUDIO_ORDER_DIRECT_MUTATION';end if;
 foreach r in array array['anon','authenticated','service_role','tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   if has_function_privilege(r,'public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text)','EXECUTE') then raise exception 'STUDIO_LEGACY_INTENT_ACCESS %',r;end if;
   if r<>'service_role' and (has_schema_privilege(r,'studio_premium_intent_private','CREATE') or has_function_privilege(r,'studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)','EXECUTE')) then raise exception 'STUDIO_PRIVATE_INTENT_ACCESS %',r;end if;
   if r in ('anon','authenticated') and has_schema_privilege(r,'studio_premium_intent_private','USAGE') then raise exception 'STUDIO_PRIVATE_BROWSER_USAGE %',r;end if;
   if r in ('tamao_backup','supabase_read_only_user') and not has_schema_privilege(r,'studio_premium_intent_private','USAGE') then raise exception 'STUDIO_PRIVATE_BACKUP_USAGE %',r;end if;
  end if;
 end loop;
 if not has_schema_privilege('service_role','studio_premium_intent_private','USAGE') or has_schema_privilege('service_role','studio_premium_intent_private','CREATE') or not has_function_privilege('service_role','studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)','EXECUTE') then raise exception 'STUDIO_PRIVATE_INTENT_ACL';end if;
 if not exists(select 1 from pg_proc where oid='studio_premium_intent_private.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)'::regprocedure and prosecdef and proconfig @> array['search_path=pg_catalog']) or exists(select 1 from pg_proc where oid='public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)'::regprocedure and prosecdef) then raise exception 'STUDIO_INTENT_PRIVILEGE_BOUNDARY';end if;
 if to_regprocedure('public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)') is null then raise exception 'PREMIUM_GUARDED_INTENT_MISSING';end if;
 execute 'set local role service_role';
 begin
  perform public.studio_premium_guarded_intent_candidate_v1('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','closed-package-test');
  raise exception 'PREMIUM_GUARDED_INTENT_GATE_BYPASS';
 exception when raise_exception then
  if sqlerrm<>'PREMIUM_DISABLED' then raise;end if;
 end;
 execute 'reset role';
 if has_table_privilege('service_role','public.studio_premium_controls_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('service_role','public.studio_premium_offers_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'PREMIUM_GATE_OR_OFFER_MUTABLE';end if;
 if has_table_privilege('service_role','public.studio_premium_issuance_claims_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'PREMIUM_CLAIM_DIRECT_MUTATION';end if;
 if has_table_privilege('service_role','public.studio_premium_net_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('service_role','public.studio_premium_net_review_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'PREMIUM_NET_DIRECT_MUTATION';end if;
 if has_table_privilege('service_role','public.studio_premium_realization_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'PREMIUM_REALIZATION_DIRECT_MUTATION';end if;
 foreach r in array array['anon','authenticated','service_role','tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   if has_function_privilege(r,'public.studio_premium_pool_adverse_guard_candidate_v1()','EXECUTE') or has_function_privilege(r,'public.studio_premium_direct_adverse_guard_candidate_v1()','EXECUTE') then raise exception 'STUDIO_POOL_TRIGGER_EXECUTE_LEAK %',r;end if;
  end if;
 end loop;
 if (select count(*) from pg_trigger where not tgisinternal and tgfoid='public.studio_premium_pool_adverse_guard_candidate_v1()'::regprocedure)<>3 then raise exception 'STUDIO_POOL_TRIGGER_COUNT';end if;
 if not exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and not enabled and inviter_bps is null and terms_approved_at is null) then raise exception 'STUDIO_DIRECT_POLICY_OPEN';end if;
 if has_table_privilege('service_role','public.studio_premium_direct_policy_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('service_role','public.studio_premium_direct_awards_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'STUDIO_DIRECT_DIRECT_MUTATION';end if;
 if (select count(*) from pg_trigger where not tgisinternal and tgfoid='public.studio_premium_direct_adverse_guard_candidate_v1()'::regprocedure)<>3 then raise exception 'STUDIO_DIRECT_TRIGGER_COUNT';end if;
 if has_table_privilege('service_role','public.studio_premium_pool_policy_snapshot_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'STUDIO_POOL_SNAPSHOT_MUTATION';end if;
 if (select count(*) from public.studio_premium_reconcile_cursor_candidate_v1 where after_order_id is null and lease_token is null and lease_until is null and completed_cycles=0 and last_completed_at is null)<>4 or has_table_privilege('service_role','public.studio_premium_reconcile_cursor_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'STUDIO_CURSOR_INITIAL_STATE';end if;
 if has_table_privilege('service_role','public.studio_premium_attribution_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'STUDIO_ATTRIBUTION_MUTATION';end if;
 foreach r in array array['anon','authenticated','service_role','tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) and has_function_privilege(r,'public.studio_premium_capture_attribution_candidate_v1()','EXECUTE') then raise exception 'STUDIO_ATTRIBUTION_TRIGGER_ACCESS %',r;end if;
 end loop;
 if (select count(*) from pg_trigger where not tgisinternal and tgfoid='public.studio_premium_capture_attribution_candidate_v1()'::regprocedure)<>1 then raise exception 'STUDIO_ATTRIBUTION_TRIGGER_COUNT';end if;
 raise notice 'STUDIO_PREMIUM_RELEASE_PACKAGE_OK: 18 RLS tables, 29 service-only public RPCs; legacy writer fenced, all six gates closed, zero offers or customer records, backup ACL';
end $proof$;
