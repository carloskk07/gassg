-- Exact central context and receipt writers for disposable PostgreSQL only.
alter table public.studio_premium_receipts_candidate_v1 add column updated_at timestamptz not null default clock_timestamp();
alter table public.studio_premium_issuance_claims_candidate_v1 add column claimed_at timestamptz not null default clock_timestamp();
create table public.studio_premium_receipt_events_candidate_v1(
 event_id text primary key,order_id uuid not null references public.studio_premium_orders_candidate_v1,
 provider_payment_id text not null,status text not null,reversed_cents integer not null,
 disputed boolean not null,confirmed_at timestamptz,created_at timestamptz not null default clock_timestamp()
);
CREATE OR REPLACE FUNCTION public.studio_premium_context_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select jsonb_build_object(
  'expected',jsonb_build_object('id',o.id,'ownerId',o.owner_id,'productKey',f.product_key,
    'policyVersion',f.policy_version,'reference',a.external_reference,'currency','BRL',
    'grossCents',f.price_cents,'sellerId',a.seller_id,
    'createdAt',to_char(o.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'providerPaymentId',r.provider_payment_id),
  'receiptState',coalesce(r.state,'absent'),
  'grantState',coalesce(g.state,'absent'),
  'reversedCents',greatest(coalesce(r.reversed_cents,0),coalesce(g.reversed_cents,0)))
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner
 and (g.order_id is null or (r.order_id is not null and r.provider_payment_id=g.provider_payment_id));
$function$;
CREATE OR REPLACE FUNCTION public.studio_premium_record_receipt_candidate_v1(p_order uuid, p_owner uuid, p_reference text, p_seller text, p_payment text, p_event text, p_currency text, p_amount integer, p_status text, p_reversed integer, p_disputed boolean, p_confirmed timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
 a public.studio_premium_receipt_anchors_candidate_v1%rowtype; r public.studio_premium_receipts_candidate_v1%rowtype;
 e public.studio_premium_receipt_events_candidate_v1%rowtype; g public.studio_premium_grants_candidate_v1%rowtype;
 v_state text; v_reversed integer; v_confirmed timestamptz; v_now timestamptz;
begin
 if p_order is null or p_owner is null or p_payment is null or p_payment !~ '^[0-9]{5,30}$' or p_event is null or p_event !~ '^[a-f0-9]{64}$'
 or p_reference is null or p_seller is null or p_currency is distinct from 'BRL' or p_amount is null or p_amount<=0
 or p_status is null or p_status not in ('pending','confirmed','cancelled','rejected','review_required','refunded','charged_back')
 or p_reversed is null or p_reversed<0 or p_reversed>p_amount or p_disputed is null
 or (p_status='refunded' and p_reversed<>p_amount)
 or (p_status='confirmed' and (p_confirmed is null or p_reversed<>0 or p_disputed))
 then raise exception 'PREMIUM_INVALID_RECEIPT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 select * into strict f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 select * into a from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order;
 if not found or a.external_reference<>p_reference or a.seller_id<>p_seller or f.price_cents<>p_amount
 or (p_confirmed is not null and (p_confirmed<o.created_at or p_confirmed>v_now))
 then raise exception 'PREMIUM_RECEIPT_BINDING';end if;
 select * into e from public.studio_premium_receipt_events_candidate_v1 where event_id=p_event;
 if found then
  if e.order_id<>p_order or e.provider_payment_id<>p_payment or e.status<>p_status or e.reversed_cents<>p_reversed or e.disputed<>p_disputed
  or e.confirmed_at is distinct from p_confirmed then raise exception 'PREMIUM_RECEIPT_EVENT_CONFLICT';end if;
  return 'replayed';
 end if;
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=p_order;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if (r.order_id is not null and r.provider_payment_id<>p_payment) or (g.order_id is not null and g.provider_payment_id<>p_payment) then raise exception 'PREMIUM_RECEIPT_PAYMENT_CONFLICT';end if;
 v_reversed:=greatest(p_reversed,coalesce(r.reversed_cents,0),coalesce(g.reversed_cents,0));
 v_confirmed:=coalesce(r.confirmed_at,p_confirmed);
 if r.confirmed_at is not null and p_confirmed is not null and r.confirmed_at<>p_confirmed then raise exception 'PREMIUM_RECEIPT_DATE_CONFLICT';end if;
 v_state:=case
  when v_reversed=p_amount or r.state='revoked' or g.state='revoked' then 'revoked'
  when v_reversed>0 or p_disputed or p_status in ('review_required','charged_back','cancelled','rejected') or r.state='held' or g.state='held' or (p_status='pending' and r.state='confirmed') then 'held'
  when p_status='confirmed' or r.state='confirmed' then 'confirmed'
  else 'pending' end;
 insert into public.studio_premium_receipts_candidate_v1(order_id,provider_payment_id,state,reversed_cents,confirmed_at,updated_at)
 values(p_order,p_payment,v_state,v_reversed,v_confirmed,v_now)
 on conflict(order_id) do update set state=excluded.state,reversed_cents=excluded.reversed_cents,confirmed_at=excluded.confirmed_at,updated_at=excluded.updated_at;
 insert into public.studio_premium_receipt_events_candidate_v1(event_id,order_id,provider_payment_id,status,reversed_cents,disputed,confirmed_at)
 values(p_event,p_order,p_payment,p_status,p_reversed,p_disputed,p_confirmed);
 -- Do not call deliver here. A financial receipt cannot prove delivery.
 if v_state in ('held','revoked') and (g.order_id is null or g.state not in ('held','revoked') or v_reversed>g.reversed_cents) then
  perform public.studio_premium_apply_candidate_v1(p_order,p_owner,p_payment,p_event,
   case when v_reversed>0 then 'reverse' else 'hold' end,v_reversed);
 end if;
 return v_state;
end $function$;
revoke execute on function public.studio_premium_context_candidate_v1(uuid,uuid),public.studio_premium_record_receipt_candidate_v1(uuid,uuid,text,text,text,text,text,integer,text,integer,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.studio_premium_context_candidate_v1(uuid,uuid),public.studio_premium_record_receipt_candidate_v1(uuid,uuid,text,text,text,text,text,integer,text,integer,boolean,timestamptz) to service_role;
