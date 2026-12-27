-- CANDIDATE: after storage, journey and finance. No cron or sales are enabled.
-- An operational lease, not a new receipt table, wallet or source of payment truth.
begin;
alter table public.studio_publica_control_v1 add column recovery_enabled boolean not null default false,add column recovery_checked_at timestamptz;
create table public.studio_publica_recovery_v1(
 order_id uuid primary key references public.studio_publica_bindings_v1(order_id) on delete restrict,
 next_at timestamptz not null default statement_timestamp(),
 lease_token uuid,
 lease_until timestamptz,
 last_result text not null default 'new' check(last_result in ('new','recorded','delivered','pending','held','reversed','review','retry','payment_confirmed')),
 last_checked_at timestamptz,
 check((lease_token is null)=(lease_until is null))
);
create index studio_publica_recovery_due_v1 on public.studio_publica_recovery_v1(next_at,order_id);
alter table public.studio_publica_recovery_v1 enable row level security;
revoke all on public.studio_publica_recovery_v1 from public,anon,authenticated,service_role;

-- Bounded discovery and lease. Repeated/parallel jobs do not select the same
-- order, and an interrupted job becomes eligible again on lease expiry.
-- Recovery is independent from checkout: paid users must not be stranded when
-- new sales are paused. Only persisted, anchored, historically consented orders.
create function public.studio_publica_recovery_claim_v1(p_limit integer default 2)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare v_now timestamptz:=clock_timestamp(); v_jobs jsonb;
begin
 if p_limit is null or p_limit not between 1 and 2 then raise exception 'PUBLICA_RECOVERY_LIMIT' using errcode='22023';end if;
 perform 1 from public.studio_publica_control_v1 where singleton and recovery_enabled for share;
 if not found then return jsonb_build_object('enabled',false,'items','[]'::jsonb);end if;
 insert into public.studio_publica_recovery_v1(order_id,next_at)
 select b.order_id,v_now from public.studio_publica_bindings_v1 b
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=b.order_id
 join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
 left join public.studio_publica_recovery_v1 q on q.order_id=b.order_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
 where q.order_id is null and coalesce(r.state,'absent')<>'revoked'
 and public.studio_publica_finance_binding_v1(o.id,o.owner_id)
 order by o.created_at,o.id limit 20 on conflict(order_id) do nothing;
 with due as (
  select q.order_id from public.studio_publica_recovery_v1 q
  join public.studio_premium_orders_candidate_v1 o on o.id=q.order_id
  join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=q.order_id
  left join public.studio_premium_receipts_candidate_v1 r on r.order_id=q.order_id
  where q.next_at<=v_now and (q.lease_until is null or q.lease_until<=v_now)
   and coalesce(r.state,'absent')<>'revoked'
   and public.studio_publica_finance_binding_v1(o.id,o.owner_id)
   order by q.next_at,q.order_id limit p_limit for update of q skip locked
 ), claimed as (
  update public.studio_publica_recovery_v1 q set lease_token=gen_random_uuid(),lease_until=v_now+interval '3 minutes'
  from due where q.order_id=due.order_id returning q.order_id,q.lease_token
 )
 select coalesce(jsonb_agg(jsonb_build_object('orderId',c.order_id,'ownerId',o.owner_id,'productKey',b.product_key,'grossCents',b.price_cents,'durationDays',b.duration_days,'leaseToken',c.lease_token) order by c.order_id),'[]'::jsonb)
 into v_jobs from claimed c join public.studio_premium_orders_candidate_v1 o on o.id=c.order_id join public.studio_publica_bindings_v1 b on b.order_id=c.order_id;
 return jsonb_build_object('enabled',true,'items',v_jobs);
end $$;

-- Completion never trusts a worker result as payment evidence. State used for
-- intervals comes from canonical receipt/grant and the actual delivered term.
create function public.studio_publica_recovery_finish_v1(p_order uuid,p_token uuid,p_result text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare v_now timestamptz:=clock_timestamp(); v_result text; x record; v_next interval;
begin
 if p_order is null or p_token is null or p_result is null or p_result not in ('recorded','delivered','pending','held','reversed','review','retry','payment_confirmed') then raise exception 'PUBLICA_RECOVERY_RESULT' using errcode='22023';end if;
 select q.order_id,o.created_at,r.state as receipt_state, r.reversed_cents, g.state as grant_state,t.expires_at
 into x from public.studio_publica_recovery_v1 q
 join public.studio_premium_orders_candidate_v1 o on o.id=q.order_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=q.order_id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=q.order_id
 left join public.studio_publica_terms_v1 t on t.order_id=q.order_id
 where q.order_id=p_order and q.lease_token=p_token and q.lease_until>v_now for update of q;
 if not found then return false;end if;
 if x.receipt_state='revoked' or x.grant_state='revoked' then v_result:='reversed';v_next:=interval '1 day';
 elsif x.receipt_state='held' or x.grant_state='held' or x.reversed_cents>0 then v_result:='held';v_next:=interval '6 hours';
 elsif p_result in ('review','retry') then v_result:=p_result;v_next:=interval '15 minutes';
 elsif x.receipt_state='confirmed' and x.expires_at is not null then
  v_result:='delivered';v_next:=case when x.expires_at>v_now then interval '6 hours' else interval '1 day' end;
 elsif x.receipt_state='confirmed' then v_result:='payment_confirmed';v_next:=interval '5 minutes';
 else v_result:='pending';v_next:=case when x.created_at+interval '24 hours'>v_now then interval '5 minutes' else interval '6 hours' end;
 end if;
 update public.studio_publica_recovery_v1 set lease_token=null,lease_until=null,last_result=v_result,last_checked_at=v_now,next_at=v_now+v_next where order_id=p_order;
 return true;
end $$;
-- The authenticated, verified worker records only liveness, never a receipt.
-- New sales fail closed if the background recovery loop is stale.
create function public.studio_publica_recovery_heartbeat_v1()
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 update public.studio_publica_control_v1 set recovery_checked_at=clock_timestamp() where singleton and recovery_enabled;
 return found;
end $$;
create or replace function public.studio_publica_sale_ready_v1(p_product text)
returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(public.studio_publica_finance_product_v1(p_product)
 and exists(select 1 from public.studio_publica_control_v1 where singleton and workspace_enabled and sales_enabled and finance_ready and recovery_enabled
 and recovery_checked_at>clock_timestamp()-interval '10 minutes' and recovery_checked_at<=clock_timestamp())
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready and delivery_ready and recovery_ready)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled and net_enabled and realization_enabled and pool_enabled and pool_maturity_days=7)
 and exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and enabled and inviter_bps=200 and maturity_days=7),false)
$$;
revoke all on function public.studio_publica_recovery_claim_v1(integer),public.studio_publica_recovery_finish_v1(uuid,uuid,text),public.studio_publica_recovery_heartbeat_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_recovery_claim_v1(integer),public.studio_publica_recovery_finish_v1(uuid,uuid,text),public.studio_publica_recovery_heartbeat_v1() to service_role;
commit;
