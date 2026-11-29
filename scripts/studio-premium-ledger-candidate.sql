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
