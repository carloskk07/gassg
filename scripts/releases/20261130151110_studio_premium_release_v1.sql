-- PREPARATION ONLY: not approved for hosted installation or activation.
-- S4 isolated candidate, NOT a migration. Never install in hosted production
-- before PSP integration, delivery proof, security review and recovery gate.
create table public.studio_premium_controls_candidate_v1(
 singleton boolean primary key default true check(singleton),
 checkout_enabled boolean not null default false,
 delivery_enabled boolean not null default false
);
insert into public.studio_premium_controls_candidate_v1 default values;
create table public.studio_premium_offers_candidate_v1(
 id uuid primary key default gen_random_uuid(),
 product_key text not null check(product_key in ('studio_extra_projects','studio_advanced_design','studio_page_insights')),
 policy_version text not null check(length(policy_version) between 1 and 80),
 terms_version text not null check(length(terms_version) between 1 and 80),
 price_cents integer not null check(price_cents between 1 and 1000000000),
 duration_days integer not null check(duration_days between 1 and 366),
 unique(product_key,policy_version)
);
create table public.studio_premium_orders_candidate_v1(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete restrict,
 request_key uuid not null,
 offer_id uuid not null references public.studio_premium_offers_candidate_v1(id) on delete restrict,
 terms_version text not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(owner_id,request_key)
);
create index studio_premium_candidate_offer_idx on public.studio_premium_orders_candidate_v1(offer_id);
create table public.studio_premium_grants_candidate_v1(
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 provider_payment_id text not null unique check(length(provider_payment_id) between 1 and 160),
 delivered_at timestamptz,
 expires_at timestamptz,
 check((delivered_at is null and expires_at is null) or (delivered_at is not null and expires_at is not null and expires_at>delivered_at)),
 check(state<>'active' or delivered_at is not null),
 state text not null check(state in ('active','held','revoked')),
 reversed_cents integer not null default 0 check(reversed_cents>=0)
);
create table public.studio_premium_events_candidate_v1(
 event_id text primary key check(length(event_id) between 1 and 160),
 order_id uuid not null references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 action text not null check(action in ('deliver','hold','reverse')),
 provider_payment_id text not null,
 amount_cents integer not null check(amount_cents>=0),
 created_at timestamptz not null default clock_timestamp()
);
create index studio_premium_candidate_event_order_idx on public.studio_premium_events_candidate_v1(order_id);
do $acl$
declare t text;
begin
 foreach t in array array['studio_premium_controls_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_events_candidate_v1'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to service_role',t);
 end loop;
 -- Trusted server role only. Controls/offers cannot be edited by service_role.
 grant insert on public.studio_premium_orders_candidate_v1,public.studio_premium_events_candidate_v1 to service_role;
 grant insert,update on public.studio_premium_grants_candidate_v1 to service_role;
end $acl$;
-- Candidate only: caller must independently verify a permanent Auth identity
-- and terms consent, NOT trust a body-supplied owner or PSP status.
create function public.studio_premium_intent_candidate_v1(p_owner uuid,p_key uuid,p_offer uuid,p_terms text)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED'; end if;
 if p_owner is null or p_key is null or p_offer is null or p_terms is null then raise exception 'PREMIUM_INVALID_INTENT';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=p_offer;
 if not found or p_terms<>f.terms_version then raise exception 'PREMIUM_OFFER_MISMATCH';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version)
 values(p_owner,p_key,p_offer,p_terms) on conflict(owner_id,request_key) do nothing;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if not found or o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'PREMIUM_REPLAY_CONFLICT';end if;
 return o.id;
end $$;
-- Serialized per order; exact replay is inert. The trusted provider adapter
-- and actual feature delivery proof are NOT implemented by this candidate.
-- No refund clearing / automatic reactivation; holds are conservative.
create function public.studio_premium_apply_candidate_v1(p_order uuid,p_owner uuid,p_payment text,p_event text,p_action text,p_amount integer)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
 g public.studio_premium_grants_candidate_v1%rowtype; e public.studio_premium_events_candidate_v1%rowtype; v_now timestamptz;
begin
 if p_order is null or p_owner is null or p_payment is null or length(p_payment) not between 1 and 160 or p_event is null or length(p_event) not between 1 and 160 or p_action is null or p_action not in ('deliver','hold','reverse') or p_amount is null or p_amount<0 then raise exception 'PREMIUM_INVALID_EVENT';end if;
 -- Advisory lock avoids granting UPDATE on immutable orders; the function is
 -- the only candidate mutation path; unique payment/event keys fence replay.
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 select * into strict f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 select * into e from public.studio_premium_events_candidate_v1 where event_id=p_event;
 if found then
  if e.order_id<>p_order or e.provider_payment_id<>p_payment or e.action<>p_action or e.amount_cents<>p_amount then raise exception 'PREMIUM_EVENT_CONFLICT';end if;
  return 'replayed';
 end if;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if p_action='deliver' then
  if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled) then raise exception 'PREMIUM_DISABLED';end if;
  if p_amount<>f.price_cents then raise exception 'PREMIUM_AMOUNT_MISMATCH';end if;
  if g.order_id is not null then raise exception 'PREMIUM_ALREADY_DELIVERED';end if;
  insert into public.studio_premium_grants_candidate_v1(order_id,provider_payment_id,delivered_at,expires_at,state)
  values(p_order,p_payment,v_now,v_now+make_interval(days=>f.duration_days),'active');
 else
  -- A reversal before delivery creates a durable denial rather than allowing
  -- a late success notification to grant access. Full refund is terminal.
  if p_amount>f.price_cents or (p_action='reverse' and p_amount=0) or (p_action='hold' and p_amount<>0) then raise exception 'PREMIUM_AMOUNT_MISMATCH';end if;
  if g.order_id is null then
   insert into public.studio_premium_grants_candidate_v1(order_id,provider_payment_id,delivered_at,expires_at,state,reversed_cents)
   values(p_order,p_payment,null,null,case when p_amount=f.price_cents then 'revoked' else 'held' end,p_amount);
  else
   if g.provider_payment_id<>p_payment or (p_action='reverse' and p_amount<g.reversed_cents) then raise exception 'PREMIUM_REVERSAL_MISMATCH';end if;
   update public.studio_premium_grants_candidate_v1 set state=case when g.state='revoked' or p_amount=f.price_cents then 'revoked' else 'held' end,
    reversed_cents=greatest(g.reversed_cents,p_amount) where order_id=p_order;
  end if;
 end if;
 insert into public.studio_premium_events_candidate_v1(event_id,order_id,action,provider_payment_id,amount_cents) values(p_event,p_order,p_action,p_payment,p_amount);
 return 'applied';
end $$;
create function public.studio_premium_active_candidate_v1(p_owner uuid,p_product text)
returns boolean language sql volatile security invoker set search_path=pg_catalog as $$
 -- A statement can encompass delivery and read (e.g. a DO block). Use a
 -- single actual wall-clock instant, not the enclosing statement start.
 with instant as materialized (select clock_timestamp() as observed_at)
 select exists(select 1 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 cross join instant i
 where o.owner_id=p_owner and f.product_key=p_product and g.state='active'
 and g.reversed_cents=0 and g.delivered_at<=i.observed_at and g.expires_at>i.observed_at)
$$;
revoke all on function public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text),public.studio_premium_apply_candidate_v1(uuid,uuid,text,text,text,integer),public.studio_premium_active_candidate_v1(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_intent_candidate_v1(uuid,uuid,uuid,text),public.studio_premium_apply_candidate_v1(uuid,uuid,text,text,text,integer),public.studio_premium_active_candidate_v1(uuid,text) to service_role;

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

-- S4 feature candidate: actual persistence of additional PRIVATE projects.
-- Disposable DB only. No existing free project, publication, or payment
-- schema is changed. No public route. Load after the candidate ledger.
-- Four extra active projects is a technical test limit, not a commercial offer.
create table public.studio_extra_projects_candidate_v1(
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 draft jsonb,
 deleted boolean not null default false,
 last_key uuid not null,
 updated_at timestamptz not null default clock_timestamp(),
 check((deleted and draft is null) or (not deleted and draft is not null and jsonb_typeof(draft)='object' and octet_length(draft::text)<=50000))
);
create index studio_extra_candidate_owner_idx on public.studio_extra_projects_candidate_v1(owner_id,id) where not deleted;
alter table public.studio_extra_projects_candidate_v1 enable row level security;
revoke all on public.studio_extra_projects_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert,update on public.studio_extra_projects_candidate_v1 to service_role;
-- Like the existing private Studio, the trusted Edge must validate the full
-- document via validateDocument and derive the owner from verified Auth.
-- SQL independently validates structural and size bounds.
create function public.studio_extra_validate_candidate_v1(d jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $$
begin
 if d is null or jsonb_typeof(d)<>'object' or octet_length(d::text)>50000
 or d->'version' is distinct from '1'::jsonb
 or not coalesce(d->>'theme' in ('forest','midnight','sand','ocean'),false)
 or jsonb_typeof(d->'title') is distinct from 'string'
 or length(btrim(d->>'title')) not between 1 and 90
 or jsonb_typeof(d->'subtitle') is distinct from 'string' or length(d->>'subtitle')>180
 or jsonb_typeof(d->'blocks') is distinct from 'array'
 then return false;end if;
 return jsonb_array_length(d->'blocks')<=8;
end $$;
-- Lock candidate grants before the access decision. Refund/hold updates
-- the same rows; a writer that observes revocation cannot edit or create.
-- Existing saved documents stay readable, exportable and deletable even
-- when access expires or is revoked. No auto-deletion of user content.
create function public.studio_extra_write_candidate_v1(p_owner uuid,p_id uuid,p_action text,p_key uuid,p_expected bigint,p_document jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r public.studio_extra_projects_candidate_v1%rowtype;
begin
 if p_owner is null or p_id is null or p_key is null or p_action is null or p_action not in ('create','save','delete')
 or (p_action='create' and p_expected is not null)
 or (p_action<>'create' and (p_expected is null or p_expected not between 1 and 9007199254740990))
 or (p_action='delete' and p_document is not null)
 then raise exception 'STUDIO_EXTRA_INVALID_REQUEST';end if;
 if p_action<>'delete' and not public.studio_extra_validate_candidate_v1(p_document) then raise exception 'STUDIO_EXTRA_INVALID_DOCUMENT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-extra-owner:'||p_owner::text,0));
 select * into r from public.studio_extra_projects_candidate_v1 where id=p_id and owner_id=p_owner for update;
 if found and r.last_key=p_key then
  if p_action='create' and r.revision=1 and not r.deleted and r.draft=p_document
  or p_action='save' and not r.deleted and r.revision=p_expected+1 and r.draft=p_document
  or p_action='delete' and r.deleted and r.revision=p_expected+1
  then return case when r.deleted then null else jsonb_build_object('id',r.id,'revision',r.revision,'draft',r.draft) end;end if;
  raise exception 'STUDIO_EXTRA_REPLAY_CONFLICT';
 end if;
 if p_action='create' and r.id is not null then raise exception 'STUDIO_EXTRA_EXISTS';end if;
 if p_action<>'create' and (r.id is null or r.deleted) then raise exception 'STUDIO_EXTRA_NOT_FOUND';end if;
 if p_action<>'create' and r.revision<>p_expected then raise exception 'STUDIO_EXTRA_REVISION_CONFLICT';end if;
 if p_action<>'delete' then
  perform g.order_id from public.studio_premium_grants_candidate_v1 g
   join public.studio_premium_orders_candidate_v1 o on o.id=g.order_id
   join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
   where o.owner_id=p_owner and f.product_key='studio_extra_projects' order by g.order_id for update of g;
  if not public.studio_premium_active_candidate_v1(p_owner,'studio_extra_projects') then raise exception 'STUDIO_EXTRA_ACCESS_REQUIRED';end if;
 end if;
 if p_action='create' then
  if (select count(*) from public.studio_extra_projects_candidate_v1 where owner_id=p_owner and not deleted)>=4 then raise exception 'STUDIO_EXTRA_CAPACITY';end if;
  -- Bound retained replay tombstones as well as live data in the candidate.
  -- The future production policy must define retention and safe cleanup.
  if (select count(*) from public.studio_extra_projects_candidate_v1 where owner_id=p_owner)>=1000 then raise exception 'STUDIO_EXTRA_REVIEW_REQUIRED';end if;
  insert into public.studio_extra_projects_candidate_v1(id,owner_id,draft,last_key) values(p_id,p_owner,p_document,p_key) returning * into r;
 elsif p_action='save' then
  update public.studio_extra_projects_candidate_v1 set draft=p_document,revision=revision+1,last_key=p_key,updated_at=clock_timestamp()
   where id=p_id and owner_id=p_owner and revision=p_expected returning * into r;
 else
  -- Retain only minimal replay metadata; remove the actual private content.
  update public.studio_extra_projects_candidate_v1 set draft=null,deleted=true,revision=revision+1,last_key=p_key,updated_at=clock_timestamp()
   where id=p_id and owner_id=p_owner and revision=p_expected returning * into r;
 end if;
 return case when r.deleted then null else jsonb_build_object('id',r.id,'revision',r.revision,'draft',r.draft) end;
end $$;
create function public.studio_extra_read_candidate_v1(p_owner uuid,p_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('id',id,'revision',revision,'draft',draft) from public.studio_extra_projects_candidate_v1 where id=p_id and owner_id=p_owner and not deleted
$$;
create function public.studio_extra_list_candidate_v1(p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'revision',revision,'title',draft->>'title','updatedAt',updated_at) order by updated_at desc,id),'[]'::jsonb)
 from public.studio_extra_projects_candidate_v1 where owner_id=p_owner and not deleted
$$;
revoke all on function public.studio_extra_validate_candidate_v1(jsonb),public.studio_extra_write_candidate_v1(uuid,uuid,text,uuid,bigint,jsonb),public.studio_extra_read_candidate_v1(uuid,uuid),public.studio_extra_list_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_extra_validate_candidate_v1(jsonb),public.studio_extra_write_candidate_v1(uuid,uuid,text,uuid,bigint,jsonb),public.studio_extra_read_candidate_v1(uuid,uuid),public.studio_extra_list_candidate_v1(uuid) to service_role;

-- Product-specific provisioning candidate. Only the implemented extra-project
-- capability is eligible. Browser cannot call; no caller-supplied payment,
-- amount, duration, event or status. Receipt is not a delivery by itself.
-- The grant is the actual authorization used by the private workspace.
create function public.studio_extra_deliver_candidate_v1(p_order uuid,p_owner uuid)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype;
 f public.studio_premium_offers_candidate_v1%rowtype;
 r public.studio_premium_receipts_candidate_v1%rowtype;
 g public.studio_premium_grants_candidate_v1%rowtype;
 v_now timestamptz;
begin
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then return 'unavailable';end if;
 select * into strict f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 if f.product_key<>'studio_extra_projects' then return 'unavailable';end if;
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=p_order;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if g.order_id is not null then
  if g.state<>'active' or g.reversed_cents<>0 then return 'blocked';end if;
  if r.order_id is null or r.state<>'confirmed' or r.reversed_cents<>0 or r.provider_payment_id<>g.provider_payment_id then return 'blocked';end if;
  v_now:=clock_timestamp();
  if g.expires_at<=v_now then return 'expired';end if;
  if g.delivered_at>v_now then return 'blocked';end if;
  return 'already_delivered';
 end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled) then return 'disabled';end if;
 if r.order_id is null or r.state='pending' then return 'awaiting_confirmation';end if;
 if r.state<>'confirmed' or r.reversed_cents<>0 or r.confirmed_at is null then return 'blocked';end if;
 if public.studio_premium_apply_candidate_v1(p_order,p_owner,r.provider_payment_id,'studio-extra-delivery-v1:'||p_order::text,'deliver',f.price_cents)<>'applied' then
  raise exception 'STUDIO_EXTRA_DELIVERY_UNCONFIRMED';
 end if;
 if not exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and state='active' and provider_payment_id=r.provider_payment_id and reversed_cents=0)
 or not public.studio_premium_active_candidate_v1(p_owner,'studio_extra_projects') then
  raise exception 'STUDIO_EXTRA_DELIVERY_UNCONFIRMED';
 end if;
 return 'delivered';
end $$;
revoke all on function public.studio_extra_deliver_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_extra_deliver_candidate_v1(uuid,uuid) to service_role;

-- S4 disposable release evidence, not revenue realization or wallet credit.
-- The writer receives evidence only from the verified server report adapter.
alter table public.studio_premium_controls_candidate_v1 add column net_enabled boolean not null default false;
create table public.studio_premium_net_candidate_v1(
 order_id uuid primary key references public.studio_premium_receipts_candidate_v1(order_id) on delete restrict,
 seller_id text not null check(seller_id ~ '^[1-9][0-9]{3,19}$'),
 provider_payment_id text not null unique check(provider_payment_id ~ '^[1-9][0-9]{4,19}$'),
 external_reference text not null check(external_reference='tamao-studio-premium-'||replace(order_id::text,'-','')),
 gross_cents integer not null check(gross_cents>0),
 net_cents integer not null check(net_cents>0 and net_cents<=gross_cents),
 release_at timestamptz not null,
 report_sha256 text not null check(report_sha256 ~ '^[a-f0-9]{64}$'),
 evidence_reference text not null check(length(evidence_reference)<=240),
 recorded_at timestamptz not null default clock_timestamp(),
 check(release_at<=recorded_at)
);
create table public.studio_premium_net_review_candidate_v1(
 order_id uuid primary key references public.studio_premium_net_candidate_v1(order_id) on delete restrict,
 recorded_at timestamptz not null default clock_timestamp()
);
alter table public.studio_premium_net_candidate_v1 enable row level security;
alter table public.studio_premium_net_review_candidate_v1 enable row level security;
revoke all on public.studio_premium_net_candidate_v1,public.studio_premium_net_review_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_net_candidate_v1,public.studio_premium_net_review_candidate_v1 to service_role;

-- Immutable exact proof. A contradictory re-observation preserves the original
-- financial fact and durably blocks eligibility; no automatic clearing.
create function public.studio_premium_record_net_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,
 p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns text language plpgsql security definer set search_path=pg_catalog as $net$
declare v_now timestamptz; x record; old public.studio_premium_net_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[1-9][0-9]{3,19}$'
 or p_payment is null or p_payment !~ '^[1-9][0-9]{4,19}$'
 or p_reference is distinct from ('tamao-studio-premium-'||replace(p_order::text,'-',''))
 or p_gross is null or p_gross<=0 or p_net is null or p_net<=0 or p_net>p_gross
 or p_release is null or not isfinite(p_release)
 or p_report_sha is null or p_report_sha !~ '^[a-f0-9]{64}$'
 or p_evidence_reference is null or length(p_evidence_reference)>240
 or p_evidence_reference !~ ('^mp-release:[A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv:'||p_payment||'$')
 then raise exception 'PREMIUM_NET_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,o.owner_id,f.price_cents,a.seller_id,a.external_reference,r.provider_payment_id,r.state,r.confirmed_at,
 greatest(r.reversed_cents,coalesce(g.reversed_cents,0)) as reversed_cents,g.state as grant_state
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects';
 if not found or x.seller_id<>p_seller or x.external_reference<>p_reference or x.provider_payment_id<>p_payment or x.price_cents<>p_gross then raise exception 'PREMIUM_NET_BINDING';end if;
 if x.state<>'confirmed' or x.reversed_cents<>0 or x.grant_state in ('held','revoked') then return 'blocked';end if;
 if x.confirmed_at is null or p_release<x.confirmed_at or p_release>v_now then raise exception 'PREMIUM_NET_CHRONOLOGY';end if;
 select * into old from public.studio_premium_net_candidate_v1 where order_id=p_order;
 if found then
  if old.seller_id<>p_seller or old.provider_payment_id<>p_payment or old.external_reference<>p_reference
  or old.gross_cents<>p_gross or old.net_cents<>p_net or old.release_at<>p_release
  or old.report_sha256<>p_report_sha or old.evidence_reference<>p_evidence_reference then
   insert into public.studio_premium_net_review_candidate_v1(order_id) values(p_order) on conflict do nothing;
  end if;
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
  return 'replayed';
 end if;
 insert into public.studio_premium_net_candidate_v1(order_id,seller_id,provider_payment_id,external_reference,gross_cents,net_cents,release_at,report_sha256,evidence_reference)
 values(p_order,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 return 'recorded';
end $net$;
revoke all on function public.studio_premium_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) to service_role;

-- Server-only current projection. A released amount is not a realized revenue
-- or an account balance. Historic proof survives refund; never exposes raw CSV.
create function public.studio_premium_net_status_candidate_v1(p_order uuid,p_owner uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $net$
 select case when r.state in ('held','revoked') or r.reversed_cents>0 or g.state in ('held','revoked') or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' then 'awaiting_confirmation'
 when n.order_id is null then 'awaiting_release'
 else 'net_verified' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects'
$net$;
revoke all on function public.studio_premium_net_status_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_net_status_candidate_v1(uuid,uuid) to service_role;

-- Context bound to persisted owner, canonical payment and immutable report.
-- Read gate is independent of checkout/delivery; no client-supplied amount.
create function public.studio_premium_net_context_candidate_v1(p_order uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $ctx$
 select jsonb_build_object('sellerId',a.seller_id,
 'receipt',jsonb_build_object('kind','studio_premium','resource_id',o.id,'business_status','confirmed',
 'gross_cents',f.price_cents,'external_reference',a.external_reference,'provider_order_id',null,
 'provider_payment_id',r.provider_payment_id,'paid_at',to_char(r.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'reversed',false,'recorded_evidence_reference',n.evidence_reference,'recorded_report_sha256',n.report_sha256))
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects'
 and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at is not null
 and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
 and v.order_id is null
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled)
$ctx$;
revoke all on function public.studio_premium_net_context_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_net_context_candidate_v1(uuid,uuid) to service_role;
-- Only a trusted observation of contradictory evidence can set this durable
-- marker. No deletion or auto-clearing; a transient transport failure must
-- never call this writer. Use the same order lock as all financial writes.
create function public.studio_premium_flag_net_review_candidate_v1(p_order uuid,p_owner uuid,p_payment text,p_report_sha text)
returns text language plpgsql security definer set search_path=pg_catalog as $review$
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null or p_payment is null or p_report_sha is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 if not exists(select 1 from public.studio_premium_net_candidate_v1 n join public.studio_premium_orders_candidate_v1 o on o.id=n.order_id
 where n.order_id=p_order and o.owner_id=p_owner and n.provider_payment_id=p_payment and n.report_sha256=p_report_sha) then return 'unavailable';end if;
 insert into public.studio_premium_net_review_candidate_v1(order_id) values(p_order) on conflict do nothing;
 return 'review';
end $review$;
revoke all on function public.studio_premium_flag_net_review_candidate_v1(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_flag_net_review_candidate_v1(uuid,uuid,text,text) to service_role;

-- Disposable S4 candidate. Full-period realization is conservative and
-- separate from PSP receipt, release, entitlement, allocation and payout.
alter table public.studio_premium_controls_candidate_v1 add column realization_enabled boolean not null default false;
create table public.studio_premium_realization_candidate_v1(
 order_id uuid primary key references public.studio_premium_net_candidate_v1(order_id) on delete restrict,
 realized_net_cents integer not null check(realized_net_cents>0),
 service_completed_at timestamptz not null,
 realized_at timestamptz not null default clock_timestamp(),
 check(service_completed_at<=realized_at)
);
alter table public.studio_premium_realization_candidate_v1 enable row level security;
revoke all on public.studio_premium_realization_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_realization_candidate_v1 to service_role;

-- Trusted server must freshly re-read PSP and report before invoking. The
-- transaction revalidates the exact immutable net proof under the order lock.
-- No supplied owner, amount, expiration or event from a browser is trusted.
create function public.studio_premium_realize_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,
 p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns text language plpgsql security definer set search_path=pg_catalog as $realize$
declare x record; v_now timestamptz; v_net text;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,f.price_cents,f.duration_days,r.provider_payment_id,r.state as receipt_state,
 r.confirmed_at,r.reversed_cents as receipt_reversed,g.state as grant_state,g.reversed_cents as grant_reversed,
 g.provider_payment_id as grant_payment,g.delivered_at,g.expires_at,n.net_cents,n.release_at,n.report_sha256,
 e.event_id,e.amount_cents,e.provider_payment_id as delivery_payment,e.created_at as delivery_recorded_at
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id='studio-extra-delivery-v1:'||o.id::text and e.action='deliver'
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects';
 if not found then return 'unavailable';end if;
 if x.receipt_state in ('held','revoked') or x.grant_state in ('held','revoked') or x.receipt_reversed>0 or x.grant_reversed>0 then return 'blocked';end if;
 if x.receipt_state is distinct from 'confirmed' or x.net_cents is null then return 'awaiting_release';end if;
 if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
 if x.grant_state is distinct from 'active' or x.event_id is null then return 'awaiting_delivery';end if;
 if x.provider_payment_id is distinct from x.grant_payment or x.provider_payment_id is distinct from x.delivery_payment
 or x.amount_cents is distinct from x.price_cents or x.confirmed_at is null
 or x.delivered_at is null or x.expires_at is null or x.delivered_at<x.confirmed_at
 or x.expires_at is distinct from x.delivered_at+make_interval(days=>x.duration_days)
 or x.delivery_recorded_at is null or x.delivery_recorded_at<x.delivered_at or x.delivery_recorded_at>=x.expires_at
 or x.delivered_at>v_now then return 'review';end if;
 if x.expires_at>v_now then return 'awaiting_completion';end if;
 v_net:=public.studio_premium_record_net_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 if v_net<>'replayed' then return case when v_net in ('review','blocked','disabled') then v_net else 'review' end;end if;
 insert into public.studio_premium_realization_candidate_v1(order_id,realized_net_cents,service_completed_at)
 values(p_order,x.net_cents,x.expires_at) on conflict(order_id) do nothing;
 if found then return 'realized';end if;
 if not exists(select 1 from public.studio_premium_realization_candidate_v1 z where z.order_id=p_order and z.realized_net_cents=x.net_cents and z.service_completed_at=x.expires_at) then return 'review';end if;
 return 'replayed';
end $realize$;
revoke all on function public.studio_premium_realize_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_realize_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text) to service_role;

-- Current eligibility projection; historic realized proof is retained, but
-- never presented as eligible after a refund, hold or contradictory report.
create function public.studio_premium_realization_status_candidate_v1(p_order uuid,p_owner uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $realize$
 select case when r.state in ('held','revoked') or g.state in ('held','revoked') or r.reversed_cents>0 or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when z.order_id is not null and r.state='confirmed' and g.state='active' and n.net_cents=z.realized_net_cents and g.expires_at=z.service_completed_at and g.provider_payment_id=r.provider_payment_id and n.provider_payment_id=r.provider_payment_id and e.event_id is not null
 and e.provider_payment_id=r.provider_payment_id and e.amount_cents=f.price_cents
 and g.delivered_at>=r.confirmed_at and g.expires_at=g.delivered_at+make_interval(days=>f.duration_days)
 and e.created_at>=g.delivered_at and e.created_at<g.expires_at and g.expires_at<=z.realized_at then 'realized'
 when z.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' or n.order_id is null then 'awaiting_release'
 when g.state is distinct from 'active' or e.event_id is null then 'awaiting_delivery'
 when g.expires_at>clock_timestamp() then 'awaiting_completion'
 else 'awaiting_recheck' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id='studio-extra-delivery-v1:'||o.id::text and e.action='deliver'
 where o.id=p_order and o.owner_id=p_owner and f.product_key='studio_extra_projects'
$realize$;
revoke all on function public.studio_premium_realization_status_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_realization_status_candidate_v1(uuid,uuid) to service_role;

-- Freeze attribution in the same transaction as the first order insertion.
-- Existing orders without a snapshot cannot earn direct commissions; no backfill.
create table public.studio_premium_attribution_candidate_v1(
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 buyer_id uuid not null references auth.users(id) on delete restrict,
 inviter_id uuid references auth.users(id) on delete restrict,
 state text not null check(state in ('bound','unattributed','conflict','ineligible')),
 captured_at timestamptz not null default clock_timestamp(),
 check((state='bound')=(inviter_id is not null)),
 check(inviter_id is null or inviter_id<>buyer_id)
);
alter table public.studio_premium_attribution_candidate_v1 enable row level security;
revoke all on public.studio_premium_attribution_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_attribution_candidate_v1 to service_role;
create function public.studio_premium_capture_attribution_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $capture$
declare r uuid;b uuid;v_inviter uuid;v_state text;v_now timestamptz:=clock_timestamp();
begin
 -- Do not trust a caller-supplied timestamp as the upper attribution bound.
 -- Read both attribution systems in one MVCC snapshot.
 select (select referrer_user_id from public.referrals where referred_user_id=new.owner_id and created_at<=least(new.created_at,v_now)),
        (select inviter_user_id from public.network_module_invite_bindings_v1_1041 where referred_user_id=new.owner_id and bound_at<=least(new.created_at,v_now))
 into r,b;
 v_inviter:=coalesce(r,b);
 if r is not null and b is not null and r<>b then v_state:='conflict';v_inviter:=null;
 elsif v_inviter is null then v_state:='unattributed';
 elsif v_inviter=new.owner_id or not exists(select 1 from auth.users u where u.id=v_inviter and not u.is_anonymous and u.deleted_at is null
 and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
 and (u.banned_until is null or u.banned_until<=v_now))
 or exists(select 1 from public.platform_admins a where a.user_id=v_inviter and a.active) then v_state:='ineligible';v_inviter:=null;
 else v_state:='bound';end if;
 insert into public.studio_premium_attribution_candidate_v1(order_id,buyer_id,inviter_id,state,captured_at)
 values(new.id,new.owner_id,v_inviter,v_state,v_now);
 return new;
end $capture$;
revoke all on function public.studio_premium_capture_attribution_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_capture_attribution_candidate
 after insert on public.studio_premium_orders_candidate_v1
 for each row execute function public.studio_premium_capture_attribution_candidate_v1();

-- Disposable candidate: read-only bridge to the existing Rede, not an award.
-- Preserve historical realization, validate current eligibility and distinguish
-- the 10% collective reserve from a direct commission policy not yet activated.
create function public.studio_premium_network_source_candidate_v1(p_order uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $source$
 with source as (
 select o.id,o.owner_id,o.created_at,f.price_cents,n.net_cents,n.evidence_reference,
 z.service_completed_at,z.realized_at,
 ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' as closed_at,
 case when a.state='bound' then a.inviter_id end as inviter
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id and z.realized_net_cents=n.net_cents
 join auth.users u on u.id=o.owner_id and u.is_anonymous=false and u.deleted_at is null and u.email_confirmed_at is not null
 left join public.studio_premium_attribution_candidate_v1 a on a.order_id=o.id and a.buyer_id=o.owner_id
 where o.id=p_order and f.product_key='studio_extra_projects'
 and n.net_cents>0 and n.net_cents<=f.price_cents and n.gross_cents=f.price_cents
 and z.realized_at<=clock_timestamp()
 and public.studio_premium_realization_status_candidate_v1(o.id,o.owner_id)='realized'
 and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=o.owner_id and a.active)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 c where c.singleton and c.net_enabled and c.realization_enabled)
 )
 select jsonb_build_object('source','studio_premium_network_candidate_v1','readOnly',true,'moneyMoved',false,
 'orderId',s.id,'buyerId',s.owner_id,'grossCents',s.price_cents,'realizedNetCents',s.net_cents,
 'poolBps',1000,'poolBasis','realized_net_candidate','poolMicrocents',s.net_cents::bigint*100000,
 'earnedAt',s.realized_at,'closedAt',s.closed_at,'windowClosed',s.closed_at<=clock_timestamp(),
 'receiptReference',s.evidence_reference,
 'inviterId',case when s.inviter<>s.owner_id and exists(select 1 from auth.users i
 where i.id=s.inviter and i.is_anonymous=false and i.deleted_at is null
 and (i.email_confirmed_at is not null or i.phone_confirmed_at is not null)
 and (i.banned_until is null or i.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=i.id and a.active)) then s.inviter end,
 'directCommissionAuthorized',false,'allocationAuthorized',false)
 from source s
$source$;
revoke all on function public.studio_premium_network_source_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_network_source_candidate_v1(uuid) to service_role;

-- Disposable Studio candidate only. Reuse the existing collective fund ledger,
-- not a second wallet. Studio entries are pending/unallocated/reversed ONLY.
-- Maturity, terms, redemption and public statement labeling are separate gates.
alter table public.studio_premium_controls_candidate_v1 add column pool_enabled boolean not null default false,
 add column pool_maturity_days integer not null default 7 check(pool_maturity_days between 7 and 60),
 add column pool_effective_after timestamptz,
 add column pool_terms_approved_at timestamptz,
 add column pool_terms_reference text check(pool_terms_reference is null or (length(pool_terms_reference) between 12 and 160 and pool_terms_reference !~ '[<>]')),
 add constraint studio_pool_prospective_policy_candidate check(not pool_enabled or (pool_effective_after is not null and pool_terms_approved_at is not null and pool_terms_reference is not null and pool_effective_after>=pool_terms_approved_at));
alter table public.network_fee_package_sources_v1_1030
 drop constraint network_fee_package_sources_v1_1030_kind_check,
 drop constraint network_fee_package_sources_v1_1030_check1;
alter table public.network_fee_package_sources_v1_1030
 add constraint network_fee_package_sources_v1_1030_kind_check
 check(kind in ('merchant_prepaid_fee','mobility_prepaid_fee','ads_verified_view','ads_fixed_campaign','studio_premium')),
 add constraint network_fee_package_sources_v1_1030_check1
 check((kind='merchant_prepaid_fee' and merchant_id is not null and credit_entry_id is not null)
 or (kind='mobility_prepaid_fee' and merchant_id is null and credit_entry_id is null)
 or (kind in ('ads_verified_view','ads_fixed_campaign','studio_premium')
 and buyer_user_id is not null and merchant_id is null and credit_entry_id is null and referrer_user_id is null)),
 add constraint studio_premium_pool_no_redemption_candidate
 check(kind<>'studio_premium' or (state in ('pending','unallocated','reversed') and matured_at is null));

-- Keep immutable commercial conditions for each allocated Studio source.
create table public.studio_premium_pool_policy_snapshot_candidate_v1(
 order_id uuid primary key references public.studio_premium_realization_candidate_v1(order_id) on delete restrict,
 terms_reference text not null check(length(terms_reference) between 12 and 160),
 effective_after timestamptz not null,
 terms_approved_at timestamptz not null,
 maturity_days integer not null check(maturity_days between 7 and 60),
 closed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 maturity_at timestamptz not null,
 check(effective_after>=terms_approved_at),
 check(maturity_at>=recorded_at+make_interval(days=>maturity_days)),
 check(maturity_at>=closed_at+make_interval(days=>maturity_days))
);
alter table public.studio_premium_pool_policy_snapshot_candidate_v1 enable row level security;
revoke all on public.studio_premium_pool_policy_snapshot_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_pool_policy_snapshot_candidate_v1 to service_role;

create function public.studio_premium_pool_allocate_candidate_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $pool$
declare s jsonb; previous public.network_fee_package_sources_v1_1030%rowtype;
 v_members uuid[]; v_count integer; v_pool bigint; v_written integer:=0; v_allocated numeric;
 v_buyer uuid; v_close timestamptz; v_earned timestamptz; v_order_at timestamptz;
 v_policy public.studio_premium_controls_candidate_v1%rowtype;v_recorded timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into previous from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=p_order for update;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if previous.source_id is not null then
  if previous.state='reversed' then return jsonb_build_object('state','reversed','moneyMoved',false);end if;
  -- Review/adverse evidence is terminal for this candidate allocation.
  -- A disabled gate alone is not evidence of a refund.
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order)
   or exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
   or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0)) then
   update public.network_fee_package_sources_v1_1030 set state='reversed',reversed_at=clock_timestamp()
    where kind='studio_premium' and source_id=p_order;
   return jsonb_build_object('state','reversed','moneyMoved',false);
  end if;
  return jsonb_build_object('state','replayed','moneyMoved',false);
 end if;
 select * into strict v_policy from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not (v_policy.pool_enabled and v_policy.realization_enabled and v_policy.net_enabled) then
  return jsonb_build_object('state','disabled','moneyMoved',false);
 end if;
 if s is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select created_at into strict v_order_at from public.studio_premium_orders_candidate_v1 where id=p_order;
 if v_order_at<v_policy.pool_effective_after or v_order_at<v_policy.pool_terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 if s->>'windowClosed' is distinct from 'true' then return jsonb_build_object('state','awaiting_close','moneyMoved',false);end if;
 v_pool:=(s->>'poolMicrocents')::bigint;v_buyer:=(s->>'buyerId')::uuid;
 v_close:=(s->>'closedAt')::timestamptz;v_earned:=(s->>'earnedAt')::timestamptz;
 if v_pool<=0 or v_pool<>(s->>'realizedNetCents')::bigint*100000 then raise exception 'STUDIO_POOL_ECONOMICS';end if;
 select array_agg(user_id order by user_id) into v_members from (
  select distinct v.user_id from public.network_member_visits_v1_1030 v
  join auth.users u on u.id=v.user_id and not u.is_anonymous and u.deleted_at is null
  and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  and (u.banned_until is null or u.banned_until<clock_timestamp())
  where v.last_visit_at>v_close-interval '24 hours' and v.last_visit_at<=v_close
  and v.user_id<>v_buyer and not exists(select 1 from public.platform_admins a where a.user_id=v.user_id and a.active)
 ) members;
 v_count:=coalesce(array_length(v_members,1),0);
 insert into public.network_fee_package_sources_v1_1030(kind,source_id,buyer_user_id,merchant_id,credit_entry_id,gross_cents,net_cents,fee_credit_cents,pool_microcents,attributed_at,closed_at,receipt_reference,state,referrer_user_id)
 values('studio_premium',p_order,v_buyer,null,null,(s->>'grossCents')::bigint,(s->>'realizedNetCents')::bigint,(s->>'grossCents')::bigint,v_pool,v_earned,v_close,s->>'receiptReference',case when v_count>0 then 'pending' else 'unallocated' end,null);
 v_recorded:=clock_timestamp();
 insert into public.studio_premium_pool_policy_snapshot_candidate_v1(order_id,terms_reference,effective_after,terms_approved_at,maturity_days,closed_at,recorded_at,maturity_at)
 values(p_order,v_policy.pool_terms_reference,v_policy.pool_effective_after,v_policy.pool_terms_approved_at,v_policy.pool_maturity_days,v_close,v_recorded,greatest(v_recorded,v_close)+make_interval(days=>v_policy.pool_maturity_days));
 -- A single set-based insert conserves integer microcents, including
 -- cases where a very small pool cannot grant a positive share to everyone.
 if v_count>0 then
  insert into public.network_fee_package_awards_v1_1030(kind,source_id,user_id,equal_microcents,inviter_microcents)
  select 'studio_premium',p_order,q.user_id,q.share,0
  from (select m.user_id,v_pool/v_count+case when m.ordinal<=mod(v_pool,v_count) then 1 else 0 end as share
        from unnest(v_members) with ordinality as m(user_id,ordinal)) q
  where q.share>0;
  get diagnostics v_written=row_count;
 end if;
 select coalesce(sum(equal_microcents+inviter_microcents),0) into v_allocated
 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=p_order;
 if v_allocated<>(case when v_count>0 then v_pool else 0 end) or v_written<>least(v_count::bigint,v_pool) then
  raise exception 'STUDIO_POOL_CONSERVATION';
 end if;
 return jsonb_build_object('state',case when v_count>0 then 'pending' else 'unallocated' end,'awards',v_written,'moneyMoved',false,'redemptionAuthorized',false);
end $pool$;
revoke all on function public.studio_premium_pool_allocate_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_pool_allocate_candidate_v1(uuid) to service_role;

-- Any adverse receipt/grant update or immutable net-review insertion reverses
-- an already allocated Studio source in the SAME transaction. This runs even
-- with all commercial gates closed. No worker polling gap, no new award.
create function public.studio_premium_pool_adverse_guard_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.network_fee_package_sources_v1_1030
 set state='reversed',reversed_at=clock_timestamp(),matured_at=null
 where kind='studio_premium' and source_id=new.order_id and state<>'reversed';
 return new;
end $guard$;
revoke all on function public.studio_premium_pool_adverse_guard_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_pool_receipt_adverse_candidate
 after insert or update of state,reversed_cents on public.studio_premium_receipts_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();
create trigger studio_premium_pool_grant_adverse_candidate
 after insert or update of state,reversed_cents on public.studio_premium_grants_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();
create trigger studio_premium_pool_net_review_candidate
 after insert on public.studio_premium_net_review_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();

-- Disposable only. Recurring direct award per realized Studio order, never
-- a new wallet or a claim to cash. Existing modules remain untouched.
create table public.studio_premium_direct_policy_candidate_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 inviter_bps integer check(inviter_bps between 1 and 500),
 effective_after timestamptz,
 terms_reference text check(terms_reference is null or (length(terms_reference) between 12 and 160 and terms_reference !~ '[<>]')),
 terms_approved_at timestamptz,
 maturity_days integer not null default 7 check(maturity_days between 7 and 60),
 check(not enabled or (inviter_bps is not null and effective_after is not null and terms_reference is not null and terms_approved_at is not null and effective_after>=terms_approved_at))
);
insert into public.studio_premium_direct_policy_candidate_v1 default values;
create table public.studio_premium_direct_awards_candidate_v1(
 order_id uuid primary key references public.studio_premium_realization_candidate_v1(order_id) on delete restrict,
 buyer_id uuid not null references auth.users(id) on delete restrict,
 inviter_id uuid not null references auth.users(id) on delete restrict,
 realized_net_cents integer not null check(realized_net_cents>0),
 inviter_bps integer not null check(inviter_bps between 1 and 500),
 bonus_cents integer not null check(bonus_cents>0),
 proof_reference text not null check(length(proof_reference) between 8 and 240),
 terms_reference text not null,
 recorded_at timestamptz not null default clock_timestamp(),
 maturity_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','reversed')),
 reversed_at timestamptz,
 check(buyer_id<>inviter_id),
 check(bonus_cents=floor(realized_net_cents::numeric*inviter_bps/10000)),
 check((state='reversed')=(reversed_at is not null))
);
create index studio_premium_direct_award_inviter_candidate_idx on public.studio_premium_direct_awards_candidate_v1(inviter_id,recorded_at desc);
alter table public.studio_premium_direct_policy_candidate_v1 enable row level security;
alter table public.studio_premium_direct_awards_candidate_v1 enable row level security;
revoke all on public.studio_premium_direct_policy_candidate_v1,public.studio_premium_direct_awards_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_direct_policy_candidate_v1,public.studio_premium_direct_awards_candidate_v1 to service_role;
create function public.studio_premium_direct_allocate_candidate_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $direct$
declare s jsonb; p public.studio_premium_direct_policy_candidate_v1%rowtype;
 a public.studio_premium_direct_awards_candidate_v1%rowtype; v_inviter uuid; v_net integer; v_bonus integer; v_order_at timestamptz; v_realized_at timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into a from public.studio_premium_direct_awards_candidate_v1 where order_id=p_order;
 if found then return jsonb_build_object('state',case when a.state='reversed' then 'reversed' else 'replayed' end,'moneyMoved',false);end if;
 select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton;
 if not p.enabled then return jsonb_build_object('state','disabled','moneyMoved',false);end if;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if s is null or s->>'inviterId' is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select o.created_at,r.realized_at into strict v_order_at,v_realized_at from public.studio_premium_orders_candidate_v1 o join public.studio_premium_realization_candidate_v1 r on r.order_id=o.id where o.id=p_order;
 if v_order_at<p.effective_after or v_order_at<p.terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 v_inviter:=(s->>'inviterId')::uuid;v_net:=(s->>'realizedNetCents')::integer;
 v_bonus:=floor(v_net::numeric*p.inviter_bps/10000)::integer;
 if v_bonus<=0 then return jsonb_build_object('state','below_cent','moneyMoved',false);end if;
 insert into public.studio_premium_direct_awards_candidate_v1(order_id,buyer_id,inviter_id,realized_net_cents,inviter_bps,bonus_cents,proof_reference,terms_reference,maturity_at)
 values(p_order,(s->>'buyerId')::uuid,v_inviter,v_net,p.inviter_bps,v_bonus,s->>'receiptReference',p.terms_reference,v_realized_at+make_interval(days=>p.maturity_days));
 return jsonb_build_object('state','pending','moneyMoved',false,'redemptionAuthorized',false);
end $direct$;
revoke all on function public.studio_premium_direct_allocate_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_direct_allocate_candidate_v1(uuid) to service_role;

-- Reuse the same financial events and transaction lock as collective reversal.
create function public.studio_premium_direct_adverse_guard_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.studio_premium_direct_awards_candidate_v1 set state='reversed',reversed_at=clock_timestamp()
 where order_id=new.order_id and state='pending';
 return new;
end $guard$;
revoke all on function public.studio_premium_direct_adverse_guard_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_direct_receipt_adverse_candidate after insert or update of state,reversed_cents on public.studio_premium_receipts_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();
create trigger studio_premium_direct_grant_adverse_candidate after insert or update of state,reversed_cents on public.studio_premium_grants_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();
create trigger studio_premium_direct_net_review_candidate after insert on public.studio_premium_net_review_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();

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

-- Candidate only: patch the CURRENT statement, preserving later unrelated
-- changes and its exact ordering/pagination. Abort on incompatible baseline.
do $studio_statement$
declare v_definition text;
 v_old_label text:=$label$when 'ads_fixed_campaign' then 'Publicidade por período'
     else 'Pacotes de revendas' end,$label$;
 v_new_label text:=$label$when 'ads_fixed_campaign' then 'Publicidade por período'
     when 'studio_premium' then 'Studio Premium · fundo coletivo'
     else 'Pacotes de revendas' end,$label$;
 v_anchor text:=$anchor$  union all
  -- Seasonal commission$anchor$;
 v_extra text:=$extra$  union all
  select 'studio-direct:'||a.order_id::text,'rede','network',
   'Comissão recorrente Studio Premium','Studio Premium · indicação direta',
   'Benefício de compra elegível individual, separado do fundo coletivo. Ainda sem resgate.',
   case a.state when 'reversed' then 'reversed' else 'pending' end,
   a.bonus_cents::bigint,a.bonus_cents::bigint*1000000,a.recorded_at,'BRL'
  from public.studio_premium_direct_awards_candidate_v1 a
  where a.inviter_id=p_user

$extra$;
begin
 select pg_get_functiondef('public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer)'::regprocedure) into strict v_definition;
 if (length(v_definition)-length(replace(v_definition,v_old_label,'')))/length(v_old_label)<>1
 or (length(v_definition)-length(replace(v_definition,v_anchor,'')))/length(v_anchor)<>1
 then raise exception 'STUDIO_STATEMENT_BASELINE_CHANGED';end if;
 execute replace(replace(v_definition,v_old_label,v_new_label),v_anchor,v_extra||v_anchor);
end $studio_statement$;
revoke all on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) to service_role;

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

-- Disposable candidate only. Persist per-phase progress without a new cron or PSP call.
-- Lease fencing prevents a slow/restarted worker from committing stale progress.
create table public.studio_premium_reconcile_cursor_candidate_v1(
 phase text primary key check(phase in ('net','realization','allocation','benefits')),
 after_order_id uuid,
 lease_token uuid,
 lease_until timestamptz,
 last_completed_at timestamptz,
 completed_cycles bigint not null default 0 check(completed_cycles>=0),
 check((lease_token is null)=(lease_until is null))
);
insert into public.studio_premium_reconcile_cursor_candidate_v1(phase) values('net'),('realization'),('allocation'),('benefits');
alter table public.studio_premium_reconcile_cursor_candidate_v1 enable row level security;
revoke all on public.studio_premium_reconcile_cursor_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_reconcile_cursor_candidate_v1 to service_role;
create function public.studio_premium_reconcile_claim_candidate_v1(p_phase text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $claim$
declare c public.studio_premium_reconcile_cursor_candidate_v1%rowtype;v_now timestamptz;v_token uuid;v_controls public.studio_premium_controls_candidate_v1%rowtype;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') then raise exception 'STUDIO_CURSOR_PHASE' using errcode='22023';end if;
 select * into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not v_controls.net_enabled or (p_phase<>'net' and not v_controls.realization_enabled) then return jsonb_build_object('state','disabled');end if;
 select * into strict c from public.studio_premium_reconcile_cursor_candidate_v1 where phase=p_phase for update;
 v_now:=clock_timestamp();
 if c.lease_until>v_now then return jsonb_build_object('state','busy');end if;
 v_token:=gen_random_uuid();
 update public.studio_premium_reconcile_cursor_candidate_v1 set lease_token=v_token,lease_until=v_now+interval '2 minutes' where phase=p_phase;
 return jsonb_build_object('state','claimed','phase',p_phase,'token',v_token,'after',c.after_order_id);
end $claim$;
revoke all on function public.studio_premium_reconcile_claim_candidate_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_reconcile_claim_candidate_v1(text) to service_role;
create function public.studio_premium_reconcile_finish_candidate_v1(p_phase text,p_token uuid,p_after uuid,p_next uuid,p_more boolean)
returns text language plpgsql security definer set search_path=pg_catalog as $finish$
declare c public.studio_premium_reconcile_cursor_candidate_v1%rowtype;v_now timestamptz;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') or p_token is null or p_more is null or (p_more and (p_next is null or (p_after is not null and p_next<=p_after))) or (not p_more and p_next is not null) then raise exception 'STUDIO_CURSOR_FINISH_INPUT' using errcode='22023';end if;
 select * into strict c from public.studio_premium_reconcile_cursor_candidate_v1 where phase=p_phase for update;
 v_now:=clock_timestamp();
 if c.lease_token is distinct from p_token or c.lease_until is null or c.lease_until<=v_now or c.after_order_id is distinct from p_after then return 'stale';end if;
 update public.studio_premium_reconcile_cursor_candidate_v1 set after_order_id=p_next,lease_token=null,lease_until=null,last_completed_at=v_now,completed_cycles=completed_cycles+case when p_more then 0 else 1 end where phase=p_phase;
 return 'saved';
end $finish$;
revoke all on function public.studio_premium_reconcile_finish_candidate_v1(text,uuid,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_reconcile_finish_candidate_v1(text,uuid,uuid,uuid,boolean) to service_role;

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
