-- Closed release only: do not modify a partially installed or active database.
do $install$
declare f regprocedure; r text;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready) then raise exception 'SECTOR_FINAL_GATE_OPEN';end if;
 if exists(select 1 from public.studio_premium_orders_candidate_v1) or exists(select 1 from public.studio_premium_receipts_candidate_v1) or exists(select 1 from public.studio_sector_offer_approval_candidate_v1) or exists(select 1 from public.studio_premium_grants_candidate_v1) or exists(select 1 from public.studio_sector_package_delivery_candidate_v1) then raise exception 'SECTOR_FINAL_NONEMPTY';end if;
 if to_regprocedure('public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text)') is not null then raise exception 'SECTOR_FINAL_PARTIAL';end if;
 if not public.studio_sector_finance_product_candidate_v1('studio_suite_restaurante') or not public.studio_sector_finance_product_candidate_v1('studio_planner_laboratorio_protese') or public.studio_sector_finance_product_candidate_v1('studio_campaign_restaurante') then raise exception 'SECTOR_FINAL_BASELINE';end if;
 foreach f in array array['public.studio_premium_reconcile_page_candidate_v1(text,uuid,integer)'::regprocedure,'public.studio_premium_admin_summary_candidate_v1(uuid,integer)'::regprocedure,'public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure,'studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure] loop
  if not has_function_privilege('service_role',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') then raise exception 'SECTOR_FINAL_BASELINE_ACL %',f;end if;
 end loop;
end $install$;
