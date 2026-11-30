-- S4 isolated candidate: immutable payment anchors, receipts separate from
-- delivery, monotonic adverse evidence. NOT a hosted migration or endpoint.
-- Load after studio-premium-ledger-candidate.sql in disposable tests only.
create table public.studio_premium_receipt_anchors_candidate_v1(
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 external_reference text not null unique check(external_reference='tamao-studio-premium-'||replace(order_id::text,'-','')),
 seller_id text not null check(seller_id ~ '^[0-9]{4,20}$'),
 created_at timestamptz not null default clock_timestamp()
);
create table public.studio_premium_receipts_candidate_v1(
 order_id uuid primary key references public.studio_premium_receipt_anchors_candidate_v1(order_id) on delete restrict,
 provider_payment_id text not null unique check(provider_payment_id ~ '^[0-9]{5,30}$'),
 state text not null check(state in ('pending','confirmed','held','revoked')),
 reversed_cents integer not null check(reversed_cents>=0),
 confirmed_at timestamptz,
 updated_at timestamptz not null default clock_timestamp(),
 check(state<>'confirmed' or (confirmed_at is not null and reversed_cents=0))
);
create table public.studio_premium_receipt_events_candidate_v1(
 event_id text primary key check(event_id ~ '^[a-f0-9]{64}$'),
 order_id uuid not null references public.studio_premium_receipts_candidate_v1(order_id) on delete restrict,
 provider_payment_id text not null,
 status text not null check(status in ('pending','confirmed','cancelled','rejected','review_required','refunded','charged_back')),
 reversed_cents integer not null check(reversed_cents>=0),
 disputed boolean not null,
 confirmed_at timestamptz,
 created_at timestamptz not null default clock_timestamp()
);
create index studio_premium_receipt_candidate_event_idx on public.studio_premium_receipt_events_candidate_v1(order_id);
do $acl$
declare t text;
begin
 foreach t in array array['studio_premium_receipt_anchors_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_receipt_events_candidate_v1'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on public.%I to service_role',t);
 end loop;
 grant update on public.studio_premium_receipts_candidate_v1 to service_role;
end $acl$;
-- Defense in depth in the bridge schema: an active entitlement must be
-- backed by an exact confirmed receipt. The existing candidate apply function
-- is still not an actual product-delivery implementation. A later gate will
-- require independently verified feature delivery before any commercial use.
create function public.studio_premium_require_receipt_candidate_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare r public.studio_premium_receipts_candidate_v1%rowtype;
begin
 if new.state<>'active' then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=new.order_id;
 if not found or r.state<>'confirmed' or r.provider_payment_id<>new.provider_payment_id
 or r.reversed_cents<>0 or new.reversed_cents<>0 or new.delivered_at is null
 or r.confirmed_at is null or new.delivered_at<r.confirmed_at
 then raise exception 'PREMIUM_CONFIRMED_RECEIPT_REQUIRED';end if;
 return new;
end $$;
revoke all on function public.studio_premium_require_receipt_candidate_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_require_receipt_candidate_v1() to service_role;
create trigger studio_premium_require_receipt_candidate
 before insert or update on public.studio_premium_grants_candidate_v1
 for each row execute function public.studio_premium_require_receipt_candidate_v1();

-- The future authenticated server must verify the platform seller against
-- its own account before calling. Never take seller/owner from client JSON.
create function public.studio_premium_anchor_candidate_v1(p_order uuid,p_owner uuid,p_seller text)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare a public.studio_premium_receipt_anchors_candidate_v1%rowtype; v_reference text;
begin
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[0-9]{4,20}$' then raise exception 'PREMIUM_INVALID_ANCHOR';end if;
 if not exists(select 1 from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner) then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 v_reference:='tamao-studio-premium-'||replace(p_order::text,'-','');
 insert into public.studio_premium_receipt_anchors_candidate_v1(order_id,external_reference,seller_id) values(p_order,v_reference,p_seller) on conflict(order_id) do nothing;
 select * into strict a from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order;
 if a.seller_id<>p_seller or a.external_reference<>v_reference then raise exception 'PREMIUM_ANCHOR_CONFLICT';end if;
 return a.external_reference;
end $$;
-- Inputs exclusively from server-side canonical provider GET normalization,
-- not a browser or webhook body. Confirmation only records a receipt. Adverse
-- events deny existing/future rights using the same order lock as the ledger.
-- No receipt can clear a hold or decrease cumulative reversals; review needed.
create function public.studio_premium_record_receipt_candidate_v1(
 p_order uuid,p_owner uuid,p_reference text,p_seller text,p_payment text,p_event text,p_currency text,p_amount integer,
 p_status text,p_reversed integer,p_disputed boolean,p_confirmed timestamptz)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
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
end $$;
revoke all on function public.studio_premium_anchor_candidate_v1(uuid,uuid,text),public.studio_premium_record_receipt_candidate_v1(uuid,uuid,text,text,text,text,text,integer,text,integer,boolean,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_anchor_candidate_v1(uuid,uuid,text),public.studio_premium_record_receipt_candidate_v1(uuid,uuid,text,text,text,text,text,integer,text,integer,boolean,timestamptz) to service_role;


-- Single MVCC snapshot from persisted intent, immutable offer, anchor and
-- receipt/grant. Trusted service role only; no browser authority or write.
-- Distinguish the provider's receipt state from an independent local hold.
-- A subsequent write must recheck bindings under its own order lock.
create function public.studio_premium_context_candidate_v1(p_order uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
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
$$;
revoke all on function public.studio_premium_context_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_context_candidate_v1(uuid,uuid) to service_role;

-- Durable one-shot Pix issuance claim. A committed claim is never reset or
-- renewed, even when the provider POST outcome is uncertain. No PII stored.
-- The server must first verify account and perform a unique provider search.
create table public.studio_premium_issuance_claims_candidate_v1(
 order_id uuid primary key references public.studio_premium_receipt_anchors_candidate_v1(order_id) on delete restrict,
 claimed_at timestamptz not null default clock_timestamp()
);
alter table public.studio_premium_issuance_claims_candidate_v1 enable row level security;
revoke all on public.studio_premium_issuance_claims_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_issuance_claims_candidate_v1 to service_role;
-- Deliberate SECURITY DEFINER: trusted service may invoke the narrow function
-- but cannot directly insert, alter or delete claims. All objects qualified.
create function public.studio_premium_claim_issuance_candidate_v1(p_order uuid,p_owner uuid,p_seller text)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if p_order is null or p_owner is null or p_seller is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select x.* into o from public.studio_premium_orders_candidate_v1 x
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=x.id
 join public.studio_premium_offers_candidate_v1 f on f.id=x.offer_id
 where x.id=p_order and x.owner_id=p_owner and a.seller_id=p_seller
 and f.product_key='studio_extra_projects';
 if not found then return 'unavailable';end if;
 if exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=p_order) then return 'existing';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then return 'disabled';end if;
 if o.created_at>clock_timestamp() or o.created_at+interval '24 hours'<=clock_timestamp()+interval '60 seconds' then return 'expired';end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order)
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order) then return 'existing';end if;
 insert into public.studio_premium_issuance_claims_candidate_v1(order_id) values(p_order) on conflict do nothing;
 if not found then return 'existing';end if;
 return 'acquired';
end $$;
revoke all on function public.studio_premium_claim_issuance_candidate_v1(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_claim_issuance_candidate_v1(uuid,uuid,text) to service_role;

-- Minimal owner-scoped status: no PSP identifiers, seller, email or raw receipt.
-- Financial confirmation and active access are independently evidenced.
create function public.studio_premium_checkout_status_candidate_v1(p_order uuid,p_owner uuid)
returns text language sql volatile security invoker set search_path=pg_catalog as $status$
 with instant as materialized (select clock_timestamp() as at)
 select case
  when r.state='revoked' or g.state='revoked' or greatest(coalesce(r.reversed_cents,0),coalesce(g.reversed_cents,0))=f.price_cents then 'reversed'
  when r.state='held' or g.state='held' or greatest(coalesce(r.reversed_cents,0),coalesce(g.reversed_cents,0))>0 then 'held'
  when g.order_id is not null and (r.order_id is null or r.state<>'confirmed' or r.provider_payment_id<>g.provider_payment_id or r.confirmed_at is null or g.delivered_at is null or g.expires_at is null or g.delivered_at<r.confirmed_at or g.delivered_at>i.at) then 'review'
  when r.state='confirmed' and g.state='active' and g.expires_at<=i.at then 'access_expired'
  when r.state='confirmed' and g.state='active' and g.expires_at>i.at then 'access_active'
  when r.state='confirmed' and g.order_id is null and r.confirmed_at is not null then 'payment_confirmed'
  when r.state='pending' and g.order_id is null then 'awaiting_payment'
  when r.order_id is null and g.order_id is null then 'awaiting_payment'
  else 'review' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 cross join instant i
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects'
$status$;
revoke all on function public.studio_premium_checkout_status_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_checkout_status_candidate_v1(uuid,uuid) to service_role;
