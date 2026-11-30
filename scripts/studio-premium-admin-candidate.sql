-- Disposable S4 candidate: read-only, role-scoped financial operations dashboard.
-- No owner identities, payment references, PSP report bytes or wallet mutations.
create function public.studio_premium_admin_summary_candidate_v1(p_actor uuid,p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $admin$
declare v_controls jsonb;v_orders jsonb;v_pool jsonb;v_direct jsonb;v_policy jsonb;v_start timestamptz;v_now timestamptz:=statement_timestamp();
begin
 if not exists(select 1 from public.platform_admins where user_id=p_actor and active and admin_role in ('superadmin','finance')) then
  raise exception 'STUDIO_PREMIUM_ADMIN_DENIED' using errcode='42501';
 end if;
 if p_days is null or p_days not between 1 and 90 then raise exception 'STUDIO_PREMIUM_ADMIN_RANGE' using errcode='22023';end if;
 v_start:=v_now-make_interval(days=>p_days);
 select jsonb_build_object('checkout',checkout_enabled,'delivery',delivery_enabled,'net',net_enabled,
 'realization',realization_enabled,'pool',pool_enabled,'redemption',false,'directCommission',false)
 into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton;
 with cohort as (
 select o.id,f.price_cents,r.state as receipt_state,r.reversed_cents,n.net_cents,z.realized_net_cents,
 public.studio_premium_realization_status_candidate_v1(o.id,o.owner_id) as current_status
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 where f.product_key='studio_extra_projects' and o.created_at>=v_start and o.created_at<=v_now
 )
 select jsonb_build_object('orders',count(*),'orderedGrossCents',coalesce(sum(price_cents),0),
 'confirmedOrders',count(*) filter(where receipt_state='confirmed'),
 'confirmedGrossCents',coalesce(sum(price_cents) filter(where receipt_state='confirmed'),0),
 'historicalVerifiedNetCents',coalesce(sum(net_cents),0),
 'historicalRealizedNetCents',coalesce(sum(realized_net_cents),0),
 'currentlyRealizedNetCents',coalesce(sum(realized_net_cents) filter(where current_status='realized'),0),
 'blockedRealizedNetCents',coalesce(sum(realized_net_cents) filter(where current_status is distinct from 'realized'),0),
 'reversedGrossCents',coalesce(sum(reversed_cents),0),
 'awaitingRelease',count(*) filter(where current_status='awaiting_release'),
 'awaitingDelivery',count(*) filter(where current_status='awaiting_delivery'),
 'awaitingCompletion',count(*) filter(where current_status='awaiting_completion'),
 'awaitingRecheck',count(*) filter(where current_status='awaiting_recheck'),
 'reviewOrBlocked',count(*) filter(where current_status in ('review','blocked')))
 into v_orders from cohort;
 select jsonb_build_object('sources',count(*),'historicalMicrocents',coalesce(sum(s.pool_microcents),0),
 'pendingMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='pending'),0),
 'unallocatedMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='unallocated'),0),
 'reversedMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='reversed'),0),
 'redeemableMicrocents',0,'availableCents',0)
 into v_pool from public.network_fee_package_sources_v1_1030 s
 join public.studio_premium_orders_candidate_v1 o on o.id=s.source_id
 where s.kind='studio_premium' and o.created_at>=v_start and o.created_at<=v_now;
 -- Direct commission records are never part of the collective fund or cash balance.
 select jsonb_build_object('configured',inviter_bps is not null,'accrualEnabled',enabled,
 'inviterBps',inviter_bps,'maturityDays',maturity_days,'termsApproved',terms_approved_at is not null and terms_reference is not null)
 into strict v_policy from public.studio_premium_direct_policy_candidate_v1 where singleton;
 select jsonb_build_object('awards',count(*),'historicalCents',coalesce(sum(a.bonus_cents),0),
 'pendingCents',coalesce(sum(a.bonus_cents) filter(where a.state='pending'),0),
 'reversedCents',coalesce(sum(a.bonus_cents) filter(where a.state='reversed'),0),
 'availableCents',0,'policy',v_policy)
 into v_direct from public.studio_premium_direct_awards_candidate_v1 a
 join public.studio_premium_orders_candidate_v1 o on o.id=a.order_id
 where o.created_at>=v_start and o.created_at<=v_now;
 return jsonb_build_object('source','studio_premium_admin_candidate_v1','readOnly',true,'moneyMoved',false,
 'periodBasis','order_created_at','from',v_start,'to',v_now,'controls',v_controls,'orders',v_orders,'pool',v_pool,'direct',v_direct,
 'currency','BRL','microcentsPerCent',1000000,'notBankBalance',true);
end $admin$;
revoke all on function public.studio_premium_admin_summary_candidate_v1(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_admin_summary_candidate_v1(uuid,integer) to service_role;
