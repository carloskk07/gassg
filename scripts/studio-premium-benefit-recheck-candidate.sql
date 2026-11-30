-- Disposable only. A fresh financial recheck is a prerequisite, not a
-- maturity transition, withdrawal authorization or wallet credit.
create function public.studio_premium_benefit_recheck_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,
 p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $recheck$
declare v_source jsonb; v_realization text; v_direct text:='not_allocated';v_pool text:='not_allocated';
 a public.studio_premium_direct_awards_candidate_v1%rowtype;
 s public.network_fee_package_sources_v1_1030%rowtype;
 p public.studio_premium_direct_policy_candidate_v1%rowtype;
 c public.studio_premium_controls_candidate_v1%rowtype;
 h public.studio_premium_pool_policy_snapshot_candidate_v1%rowtype;
 v_now timestamptz;v_awards numeric;v_order_created timestamptz;
begin
 if p_order is null or p_owner is null then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select created_at into v_order_created from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 select * into a from public.studio_premium_direct_awards_candidate_v1 where order_id=p_order;
 select * into s from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=p_order;
 if a.order_id is null and s.source_id is null then return jsonb_build_object('state','not_allocated','moneyMoved',false,'redemptionAuthorized',false);end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
 or exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order)
 then return jsonb_build_object('state','blocked','moneyMoved',false,'redemptionAuthorized',false);end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled)
 then return jsonb_build_object('state','disabled','moneyMoved',false,'redemptionAuthorized',false);end if;
 -- Existing realized source only: never use this endpoint to realize a new order.
 if public.studio_premium_realization_status_candidate_v1(p_order,p_owner) is distinct from 'realized'
 then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_realization:=public.studio_premium_realize_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 if v_realization is distinct from 'replayed'
 then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_source:=public.studio_premium_network_source_candidate_v1(p_order);
 if v_source is null then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_now:=clock_timestamp();
 if a.order_id is not null then
  select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton;
  v_direct:=case when a.state='reversed' then 'reversed'
    when a.buyer_id is distinct from p_owner or a.inviter_id::text is distinct from v_source->>'inviterId'
      or a.realized_net_cents is distinct from (v_source->>'realizedNetCents')::integer
      or a.proof_reference is distinct from v_source->>'receiptReference' then 'review'
    when not p.enabled then 'policy_paused'
    when p.terms_reference is distinct from a.terms_reference or p.inviter_bps is distinct from a.inviter_bps or p.effective_after is null or p.terms_approved_at is null or v_order_created<p.effective_after or v_order_created<p.terms_approved_at then 'policy_review'
    when a.maturity_at>v_now then 'awaiting_maturity'
    else 'ready_for_release_review' end;
 end if;
 if s.source_id is not null then
  select * into strict c from public.studio_premium_controls_candidate_v1 where singleton for share;
  select * into h from public.studio_premium_pool_policy_snapshot_candidate_v1 where order_id=p_order;
  select coalesce(sum(equal_microcents+inviter_microcents),0) into v_awards from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=p_order;
  v_pool:=case when s.state='reversed' then 'reversed'
    when s.buyer_user_id is distinct from p_owner or s.net_cents is distinct from (v_source->>'realizedNetCents')::bigint
      or s.receipt_reference is distinct from v_source->>'receiptReference'
      or s.pool_microcents is distinct from (v_source->>'poolMicrocents')::bigint
      or v_awards<>(case when s.state='unallocated' then 0 else s.pool_microcents end) then 'review'
    when h.order_id is null or h.closed_at is distinct from s.closed_at then 'review'
    when s.state='unallocated' then 'unallocated'
    when not c.pool_enabled then 'policy_paused'
    when c.pool_terms_reference is distinct from h.terms_reference or c.pool_effective_after is distinct from h.effective_after or c.pool_terms_approved_at is distinct from h.terms_approved_at or c.pool_maturity_days is distinct from h.maturity_days or v_order_created<h.effective_after then 'policy_review'
    when h.maturity_at>v_now then 'awaiting_maturity'
    else 'ready_for_release_review' end;
 end if;
 return jsonb_build_object('state','proof_rechecked','direct',v_direct,'pool',v_pool,'moneyMoved',false,'redemptionAuthorized',false);
end $recheck$;
revoke all on function public.studio_premium_benefit_recheck_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_benefit_recheck_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) to service_role;
