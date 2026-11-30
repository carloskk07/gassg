-- Disposable S4 candidate. Server-selected bounded work, never browser input.
-- The caller persists independent cursors between cycles and wraps at the end.
-- No lease implies no exclusivity: existing order-level idempotency is authoritative.
create function public.studio_premium_reconcile_page_candidate_v1(p_phase text,p_after uuid default null,p_limit integer default 2)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $page$
declare v_items jsonb;v_more boolean;v_cursor uuid;v_controls public.studio_premium_controls_candidate_v1%rowtype;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') or p_limit is null or p_limit not between 1 and 2 then
  raise exception 'STUDIO_RECONCILE_PAGE_INVALID' using errcode='22023';
 end if;
 select * into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton;
 if not v_controls.net_enabled or (p_phase<>'net' and not v_controls.realization_enabled) then
  return jsonb_build_object('phase',p_phase,'items','[]'::jsonb,'hasMore',false,'nextCursor',null,'enabled',false);
 end if;
 with candidates as materialized (
  select o.id,o.owner_id
  from public.studio_premium_orders_candidate_v1 o
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id and f.product_key='studio_extra_projects'
  join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id and r.state='confirmed' and r.reversed_cents=0
  left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
  left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
  left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
  left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
  where (p_after is null or o.id>p_after) and v.order_id is null
   and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
   and ((p_phase='net' and n.order_id is null)
    or (p_phase='realization' and n.order_id is not null and z.order_id is null and g.state='active' and g.expires_at<=statement_timestamp())
    or (p_phase='allocation' and z.order_id is not null and (
      (v_controls.pool_enabled and o.created_at>=v_controls.pool_effective_after
       and ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo'<=statement_timestamp()
       and not exists(select 1 from public.network_fee_package_sources_v1_1030 s where s.kind='studio_premium' and s.source_id=o.id))
      or (exists(select 1 from public.studio_premium_direct_policy_candidate_v1 p where p.singleton and p.enabled and o.created_at>=p.effective_after)
       and not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 a where a.order_id=o.id)
       and public.studio_premium_network_source_candidate_v1(o.id)->>'inviterId' is not null)))
    or (p_phase='benefits' and z.order_id is not null and (
      exists(select 1 from public.studio_premium_direct_awards_candidate_v1 a where a.order_id=o.id and a.state='pending')
      or exists(select 1 from public.network_fee_package_sources_v1_1030 s where s.kind='studio_premium' and s.source_id=o.id and s.state='pending'))))
  order by o.id limit p_limit+1
 ), numbered as (select *,row_number() over(order by id) rn from candidates)
 select coalesce(jsonb_agg(jsonb_build_object('orderId',id,'ownerId',owner_id) order by id) filter(where rn<=p_limit),'[]'::jsonb),
 count(*)>p_limit,(array_agg(id order by id desc) filter(where rn<=p_limit))[1]
 into v_items,v_more,v_cursor from numbered;
 return jsonb_build_object('phase',p_phase,'items',v_items,'hasMore',v_more,'nextCursor',case when v_more then v_cursor else null end,'enabled',true);
end $page$;
revoke all on function public.studio_premium_reconcile_page_candidate_v1(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_reconcile_page_candidate_v1(text,uuid,integer) to service_role;

-- Allocation is a separate server-only step after fresh, exact realized proof.
create function public.studio_premium_allocate_rechecked_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $allocate$
declare v_direct jsonb;v_pool jsonb;
begin
 if p_order is null or p_owner is null then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 if public.studio_premium_realization_status_candidate_v1(p_order,p_owner) is distinct from 'realized' then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 if public.studio_premium_realize_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference) is distinct from 'replayed' then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_pool:=public.studio_premium_pool_allocate_candidate_v1(p_order);
 v_direct:=public.studio_premium_direct_allocate_candidate_v1(p_order);
 return jsonb_build_object('state','allocation_checked','pool',v_pool->>'state','direct',v_direct->>'state','moneyMoved',false,'redemptionAuthorized',false);
end $allocate$;
revoke all on function public.studio_premium_allocate_rechecked_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_allocate_rechecked_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) to service_role;
