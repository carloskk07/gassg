-- Release package only: backup readers must not mutate private or financial data.
do $backup$
declare reader text; t text; f regprocedure;
begin
 foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=reader) then
   foreach t in array array['studio_premium_controls_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_events_candidate_v1','studio_premium_receipt_anchors_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_receipt_events_candidate_v1','studio_extra_projects_candidate_v1','studio_premium_issuance_claims_candidate_v1','studio_premium_net_candidate_v1','studio_premium_net_review_candidate_v1','studio_premium_realization_candidate_v1','studio_premium_direct_policy_candidate_v1','studio_premium_direct_awards_candidate_v1','studio_premium_pool_policy_snapshot_candidate_v1','studio_premium_reconcile_cursor_candidate_v1','studio_premium_attribution_candidate_v1'] loop
    execute format('grant select on public.%I to %I',t,reader);
    execute format('revoke insert,update,delete,truncate,references,trigger on public.%I from %I',t,reader);
   end loop;
   for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
    ('studio_premium_intent_candidate_v1','studio_premium_apply_candidate_v1','studio_premium_active_candidate_v1','studio_premium_require_receipt_candidate_v1','studio_premium_anchor_candidate_v1','studio_premium_record_receipt_candidate_v1','studio_extra_validate_candidate_v1','studio_extra_write_candidate_v1','studio_extra_read_candidate_v1','studio_extra_list_candidate_v1','studio_premium_context_candidate_v1','studio_premium_claim_issuance_candidate_v1','studio_extra_deliver_candidate_v1','studio_premium_checkout_status_candidate_v1','studio_premium_record_net_candidate_v1','studio_premium_net_status_candidate_v1','studio_premium_net_context_candidate_v1','studio_premium_flag_net_review_candidate_v1','studio_premium_realize_candidate_v1','studio_premium_realization_status_candidate_v1','studio_premium_network_source_candidate_v1','studio_premium_pool_allocate_candidate_v1','studio_premium_pool_adverse_guard_candidate_v1','studio_premium_admin_summary_candidate_v1','studio_premium_direct_allocate_candidate_v1','studio_premium_direct_adverse_guard_candidate_v1','studio_premium_benefit_recheck_candidate_v1','studio_premium_reconcile_page_candidate_v1','studio_premium_reconcile_claim_candidate_v1','studio_premium_reconcile_finish_candidate_v1','studio_premium_allocate_rechecked_candidate_v1','studio_premium_capture_attribution_candidate_v1')
   loop execute format('revoke all on function %s from %I',f,reader);end loop;
  end if;
 end loop;
end $backup$;
