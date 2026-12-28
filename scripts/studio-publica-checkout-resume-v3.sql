-- Publica only. A cancelled, never-paid Pix is kept permanently closed.
-- Reopening the page does not reset the old order, its hold or its claim.
select pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
set local lock_timeout='5s';

create function public.studio_publica_unpaid_cancelled_v3(p_order uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists (
  select 1 from public.studio_publica_bindings_v1 b
  join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
  join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
  join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
  join public.studio_premium_grants_candidate_v1 g on g.order_id=b.order_id and g.provider_payment_id=r.provider_payment_id
  join public.studio_premium_receipt_events_candidate_v1 e on e.order_id=r.order_id and e.provider_payment_id=r.provider_payment_id
  join public.studio_premium_events_candidate_v1 h on h.order_id=e.order_id and h.event_id=e.event_id and h.provider_payment_id=e.provider_payment_id
  where b.order_id=p_order and b.terms_version='publica-20261228-v2' and b.decision_id is null and b.refund_state is null
   and public.studio_publica_finance_binding_v1(b.order_id,o.owner_id)
   and r.state='held' and r.confirmed_at is null and r.reversed_cents=0
   and g.state='held' and g.delivered_at is null and g.expires_at is null and g.reversed_cents=0
   and e.status='cancelled' and e.confirmed_at is null and e.reversed_cents=0 and not e.disputed
   and h.action='hold' and h.amount_cents=0
   and not exists (select 1 from public.studio_premium_receipt_events_candidate_v1 x where x.order_id=r.order_id
    and (x.provider_payment_id<>r.provider_payment_id or x.status not in ('pending','cancelled')
     or x.disputed or x.confirmed_at is not null or x.reversed_cents<>0))
   and not exists (select 1 from public.studio_premium_events_candidate_v1 x where x.order_id=r.order_id and x.event_id<>e.event_id)
   and not exists (select 1 from public.studio_publica_terms_v1 where order_id=b.order_id)
   and not exists (select 1 from public.studio_premium_net_review_candidate_v1 where order_id=b.order_id)
   and not exists (select 1 from public.studio_premium_net_candidate_v1 where order_id=b.order_id)
   and not exists (select 1 from public.studio_premium_realization_candidate_v1 where order_id=b.order_id)
 )
$$;
revoke all on function public.studio_publica_unpaid_cancelled_v3(uuid) from public,anon,authenticated,service_role;

-- Only change the two pending gates, the issuance guard and owner history.
-- Keep the same offer validation, page lock, explicit consent and idempotency.
do $patch$
declare r record; src text;
begin
 for r in select * from (values
 ('studio_publica_open_order_v2',$a$and b.refund_state is null and coalesce(r.state,'absent')<>'revoked'$a$,
  $a$and b.refund_state is null and coalesce(r.state,'absent')<>'revoked'
   and not public.studio_publica_unpaid_cancelled_v3(b.order_id)$a$),
 ('studio_publica_write_intent_v2',$a$where b.page_id=p_page and t.order_id is null and coalesce(r.state,'absent')<>'revoked'$a$,
  $a$where b.page_id=p_page and t.order_id is null and coalesce(r.state,'absent')<>'revoked'
     and not public.studio_publica_unpaid_cancelled_v3(b.order_id)$a$),
 ('studio_publica_issuable_v2',$a$d.id=b.page_id and d.status='active' and b.refund_state is null$a$,
  $a$d.id=b.page_id and d.status='active' and b.refund_state is null and not public.studio_publica_unpaid_cancelled_v3(b.order_id)$a$),
 ('studio_publica_orders_v1',$a$b.order_id as "orderId",b.refund_state as "refundState",$a$,
  $a$b.order_id as "orderId",b.refund_state as "refundState",public.studio_publica_unpaid_cancelled_v3(b.order_id) as "cancelledUnpaid",$a$)
 ) v(fn,old_code,new_code) loop
  select pg_get_functiondef(p.oid) into strict src from pg_proc p where p.pronamespace='public'::regnamespace and proname=r.fn;
  if array_length(string_to_array(src,r.old_code),1) is distinct from 2 then raise exception 'PUBLICA_RESUME_DRIFT %',r.fn;end if;
  execute replace(src,r.old_code,r.new_code);
 end loop;
end $patch$;
notify pgrst,'reload schema';
