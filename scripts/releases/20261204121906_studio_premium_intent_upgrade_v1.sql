-- CANDIDATE ONLY: incremental upgrade of existing Studio baseline. Single transaction required. Not authorized for hosted installation.
-- Candidate for the already-installed 20261130152515 Studio baseline.
-- Requires a single transaction. No production execution is authorized.
-- Fail closed on an open or non-pristine commercial ledger, or partial upgrade.
do $preflight$
declare t text; n bigint;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'STUDIO_UPGRADE_ISOLATION';end if;
 if to_regnamespace('studio_premium_intent_private') is not null or to_regprocedure('public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text)') is not null then raise exception 'STUDIO_UPGRADE_ALREADY_OR_PARTIAL';end if;
 if to_regprocedure('public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text)') is null then raise exception 'STUDIO_UPGRADE_BASELINE_MISSING';end if;
 -- Lock in deterministic order, retaining locks through the ACL transition.
 -- NOWAIT refuses concurrent activity rather than blocking live operations.
 for t in select unnest(array['studio_extra_projects_candidate_v1','studio_premium_attribution_candidate_v1','studio_premium_controls_candidate_v1','studio_premium_direct_awards_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_events_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_issuance_claims_candidate_v1','studio_premium_net_candidate_v1','studio_premium_net_review_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_pool_policy_snapshot_candidate_v1','studio_premium_realization_candidate_v1','studio_premium_receipt_anchors_candidate_v1','studio_premium_receipt_events_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_reconcile_cursor_candidate_v1']) order by 1 loop
  if not exists(select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relname=t and c.relkind='r' and c.relrowsecurity) then raise exception 'STUDIO_UPGRADE_BASELINE_RLS %',t;end if;
  execute format('lock table public.%I in access exclusive mode nowait',t);
  if t not in ('studio_premium_controls_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_reconcile_cursor_candidate_v1') then
   execute format('select count(*) from public.%I',t) into n;
   if n<>0 then raise exception 'STUDIO_UPGRADE_NONEMPTY %',t;end if;
  end if;
 end loop;
 if (select count(*) from public.studio_premium_controls_candidate_v1)<>1 or not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled and pool_effective_after is null and pool_terms_approved_at is null and pool_terms_reference is null) then raise exception 'STUDIO_UPGRADE_GATE_OPEN';end if;
 if (select count(*) from public.studio_premium_direct_policy_candidate_v1)<>1 or not exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and not enabled and inviter_bps is null and terms_approved_at is null) then raise exception 'STUDIO_UPGRADE_DIRECT_POLICY';end if;
 if (select count(*) from public.studio_premium_reconcile_cursor_candidate_v1)<>4 or (select count(*) from public.studio_premium_reconcile_cursor_candidate_v1 where after_order_id is null and lease_token is null and lease_until is null and completed_cycles=0 and last_completed_at is null)<>4 then raise exception 'STUDIO_UPGRADE_CURSOR_ACTIVE';end if;
 if not has_function_privilege('service_role','public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text)','EXECUTE') or not has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT') then raise exception 'STUDIO_UPGRADE_BASELINE_ACL_DRIFT';end if;
 raise notice 'STUDIO_UPGRADE_PREFLIGHT_OK: closed empty baseline, 18 RLS tables, exclusive transaction locks';
end $preflight$;

-- Isolated candidate only. NOT a hosted migration or renewal policy.
-- Use after the ledger and before commercial activation. Existing fixtures
-- may still call the original RPC; no claim of global enforcement until
-- every official intent writer is switched and the old path is fenced.
-- This deliberately denies a second purchase of the same product, even
-- after expiry/refund, until a commercial renewal/abandonment policy exists.
create function public.studio_premium_guarded_intent_candidate_v1(p_owner uuid,p_key uuid,p_offer uuid,p_terms text)
returns uuid language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare f public.studio_premium_offers_candidate_v1%rowtype;
 o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'PREMIUM_ISOLATION_REQUIRED';end if;
 if p_owner is null or p_key is null or p_offer is null or p_terms is null then raise exception 'PREMIUM_INVALID_INTENT';end if;
 -- Serialize different request keys from the same verified owner. Subsequent
 -- reads in this volatile function see the committed winning intent.
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=p_offer;
 if not found or f.product_key<>'studio_extra_projects' or p_terms<>f.terms_version then raise exception 'PREMIUM_OFFER_MISMATCH';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'PREMIUM_REPLAY_CONFLICT';end if;
  return o.id;
 end if;
 -- Never substitute a different key for a previously consented intent.
 -- A new key is rejected, not silently aliased or created as a new order.
 -- Existing orders remain accessible through owner-authenticated history.
 if exists(select 1 from public.studio_premium_orders_candidate_v1 prior
  join public.studio_premium_offers_candidate_v1 prior_offer on prior_offer.id=prior.offer_id
  where prior.owner_id=p_owner and prior_offer.product_key=f.product_key) then
  raise exception 'PREMIUM_ORDER_EXISTS';
 end if;
 return public.studio_premium_intent_candidate_v1(p_owner,p_key,p_offer,p_terms);
end $$;
revoke all on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) to service_role;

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

