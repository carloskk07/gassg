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
