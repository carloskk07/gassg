-- Candidate installation guard for the already-installed sector commercial intent release.
do $preflight$
declare t text; n bigint;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'SECTOR_DELIVERY_INSTALL_ISOLATION';end if;
 if to_regclass('public.studio_sector_package_delivery_candidate_v1') is not null or to_regprocedure('public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)') is not null or exists(select 1 from pg_attribute where attrelid='public.studio_sector_intent_control_candidate_v1'::regclass and attname in ('checkout_ready','delivery_ready') and not attisdropped) then raise exception 'SECTOR_DELIVERY_INSTALL_PARTIAL';end if;
 if to_regprocedure('studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)') is null or to_regprocedure('public.studio_sector_approved_offer_candidate_v1(text)') is null then raise exception 'SECTOR_DELIVERY_INSTALL_BASELINE';end if;
 for t in select unnest(array['studio_extra_projects_candidate_v1','studio_premium_attribution_candidate_v1','studio_premium_controls_candidate_v1','studio_premium_direct_awards_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_events_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_issuance_claims_candidate_v1','studio_premium_net_candidate_v1','studio_premium_net_review_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_pool_policy_snapshot_candidate_v1','studio_premium_realization_candidate_v1','studio_premium_receipt_anchors_candidate_v1','studio_premium_receipt_events_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_reconcile_cursor_candidate_v1','studio_sector_intent_control_candidate_v1','studio_sector_offer_approval_candidate_v1']) order by 1 loop
  if not exists(select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relname=t and c.relkind='r' and c.relrowsecurity) then raise exception 'SECTOR_DELIVERY_INSTALL_RLS %',t;end if;
  execute format('lock table public.%I in access exclusive mode nowait',t);
  if t not in ('studio_premium_controls_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_reconcile_cursor_candidate_v1','studio_sector_intent_control_candidate_v1') then
   execute format('select count(*) from public.%I',t) into n;
   if n<>0 then raise exception 'SECTOR_DELIVERY_INSTALL_NONEMPTY %',t;end if;
  end if;
 end loop;
 if (select count(*) from public.studio_premium_controls_candidate_v1)<>1 or not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled) or (select count(*) from public.studio_sector_intent_control_candidate_v1)<>1 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled) then raise exception 'SECTOR_DELIVERY_INSTALL_GATE_OPEN';end if;
 if (select count(*) from public.studio_premium_direct_policy_candidate_v1)<>1 or not exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and not enabled and inviter_bps is null and terms_approved_at is null) then raise exception 'SECTOR_DELIVERY_INSTALL_DIRECT_POLICY';end if;
 if has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT') or has_function_privilege('authenticated','public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)','EXECUTE') then raise exception 'SECTOR_DELIVERY_INSTALL_ACL';end if;
 raise notice 'SECTOR_DELIVERY_INSTALL_PREFLIGHT_OK';
end $preflight$;
