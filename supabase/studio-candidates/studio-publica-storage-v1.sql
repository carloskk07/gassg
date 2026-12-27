-- CANDIDATE ONLY: explicit isolated installation; not a production migration.
-- No change to provider, existing orders, offer allowlists, grants or balances.
-- Canonical rich document must pass the Studio Publica server validator and
-- actual JPEG decode before submit. The SQL boundary is service-role only.
begin;
create table public.studio_publica_pages_v1 (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete restrict,
 slug text not null unique check(length(slug) between 4 and 48 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar','publica','pagamento','checkout')),
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 status text not null default 'active' check(status in ('active','withdrawn','blocked')),
 pending_revision bigint,
 pending_document jsonb,
 approved_revision bigint,
 approved_document jsonb,
 approved_at timestamptz,
 last_key uuid,
 last_hash bytea,
 updated_at timestamptz not null default statement_timestamp(),
 check((pending_revision is null)=(pending_document is null)),
 check((approved_revision is null)=(approved_document is null) and (approved_revision is null)=(approved_at is null)),
 check(pending_revision is null or (pending_revision between 2 and revision and (approved_revision is null or pending_revision>approved_revision))),
 check(approved_revision is null or approved_revision between 2 and revision),
 check(pending_document is null or octet_length(pending_document::text)<=6291456),
 check(approved_document is null or octet_length(approved_document::text)<=6291456),
 check((last_key is null)=(last_hash is null))
);
create index studio_publica_owner_v1 on public.studio_publica_pages_v1(owner_id,updated_at desc);
create index studio_publica_review_v1 on public.studio_publica_pages_v1(updated_at,id) where pending_revision is not null and status<>'blocked';
create table public.studio_publica_bindings_v1 (
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 page_id uuid not null references public.studio_publica_pages_v1(id) on delete restrict,
 approved_revision bigint not null check(approved_revision>=2),
 product_key text not null,
 price_cents integer not null,
 duration_days integer not null,
 created_at timestamptz not null default statement_timestamp(),
 check((product_key,price_cents,duration_days) in (('studio_publica_30',290,30),('studio_publica_90',690,90),('studio_publica_365',2490,365)))
);
create index studio_publica_bindings_page_v1 on public.studio_publica_bindings_v1(page_id);
create table public.studio_publica_terms_v1 (
 order_id uuid primary key references public.studio_publica_bindings_v1(order_id) on delete restrict,
 provider_payment_id text not null unique check(provider_payment_id ~ '^[0-9]{5,30}$'),
 starts_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>starts_at),
 delivered_at timestamptz not null default statement_timestamp()
);
alter table public.studio_publica_pages_v1 enable row level security;
alter table public.studio_publica_bindings_v1 enable row level security;
alter table public.studio_publica_terms_v1 enable row level security;
revoke all on public.studio_publica_pages_v1, public.studio_publica_bindings_v1, public.studio_publica_terms_v1 from public,anon,authenticated,service_role;
-- Explicit server-facing RPCs; no client role can access raw tables/functions.
create function public.studio_publica_page_dto_v1(p public.studio_publica_pages_v1)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',p.id,'slug',p.slug,'revision',p.revision,'status',p.status,
 'pendingRevision',p.pending_revision,'approvedRevision',p.approved_revision)
$$;
create function public.studio_publica_create_v1(p_actor uuid,p_id uuid,p_slug text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype;
begin
 perform 1 from auth.users where id=p_actor and email_confirmed_at is not null and is_anonymous=false for share;
 if not found then raise exception 'LOGIN_REQUIRED' using errcode='42501'; end if;
 if p_id is null or p_slug is null then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 insert into public.studio_publica_pages_v1(id,owner_id,slug) values(p_id,p_actor,p_slug) on conflict(id) do nothing;
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id=p_actor;
 if not found or d.slug<>p_slug then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023'; end if;
 return public.studio_publica_page_dto_v1(d);
end $$;
create function public.studio_publica_change_v1(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_action text,p_document jsonb,p_snapshot bigint,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; h bytea; admin_action boolean;
begin
 if p_actor is null or p_id is null or p_key is null or p_expected is null or p_expected not between 1 and 9007199254740990 or
  p_action is null or p_action not in ('submit','approve','reject','withdraw','resume','block') then raise exception 'INVALID_REQUEST' using errcode='22023'; end if;
 admin_action:=p_action in ('approve','reject','block');
 if admin_action then
  perform 1 from public.platform_admins where user_id=p_actor and active=true and admin_role='superadmin' for share;
 else
  perform 1 from auth.users where id=p_actor and email_confirmed_at is not null and is_anonymous=false for share;
 end if;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_action='submit' then
  if p_confirm is distinct from true or p_snapshot is not null or p_document is null or jsonb_typeof(p_document) is distinct from 'object' or
   octet_length(p_document::text)>6291456 or p_document->>'kind' is distinct from 'tamao.publica' or p_document->'version' is distinct from '1'::jsonb or
   jsonb_typeof(p_document->'content') is distinct from 'object' or (p_document-'kind'-'version'-'content')<>'{}'::jsonb
  then raise exception 'INVALID_DOCUMENT' using errcode='22023'; end if;
 elsif p_document is not null or p_confirm is not null or (p_action in ('approve','reject'))<>(p_snapshot is not null) then
  raise exception 'INVALID_REQUEST' using errcode='22023';
 end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id for update;
 if not found or (not admin_action and d.owner_id<>p_actor) then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 if admin_action and d.owner_id=p_actor then raise exception 'SELF_APPROVAL_DENIED' using errcode='42501'; end if;
 h:=sha256(convert_to(jsonb_build_array(p_actor,p_id,p_expected,p_action,p_document,p_snapshot,p_confirm)::text,'UTF8'));
 if d.last_key=p_key then
  if d.last_hash<>h then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023'; end if;
  return public.studio_publica_page_dto_v1(d);
 end if;
 if p_expected<>d.revision then raise exception 'REVISION_CONFLICT' using errcode='40001'; end if;
 if d.status='blocked' then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_action in ('approve','reject') and d.pending_revision is distinct from p_snapshot then raise exception 'REVIEW_STALE' using errcode='40001'; end if;
 update public.studio_publica_pages_v1 set
  revision=d.revision+1,
  status=case p_action when 'block' then 'blocked' when 'withdraw' then 'withdrawn' when 'resume' then 'active' else d.status end,
  pending_revision=case when p_action='submit' then d.revision+1 when p_action in ('approve','reject','block') then null else d.pending_revision end,
  pending_document=case when p_action='submit' then p_document when p_action in ('approve','reject','block') then null else d.pending_document end,
  approved_revision=case when p_action='approve' then d.pending_revision else d.approved_revision end,
  approved_document=case when p_action='approve' then d.pending_document else d.approved_document end,
  approved_at=case when p_action='approve' then statement_timestamp() else d.approved_at end,
  last_key=p_key,last_hash=h,updated_at=statement_timestamp() where id=p_id returning * into d;
 return public.studio_publica_page_dto_v1(d);
end $$;
-- Bind a reviewed page to an already-created existing Studio order, BEFORE
-- the provider anchor is issued. Only exact approved hosting offers qualify.
-- Future checkout integration must enforce this binding before PIX creation.
create function public.studio_publica_bind_v1(p_actor uuid,p_page uuid,p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype; b public.studio_publica_bindings_v1%rowtype;
begin
 select * into d from public.studio_publica_pages_v1 where id=p_page and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 select * into b from public.studio_publica_bindings_v1 where order_id=p_order;
 if found then
  if b.page_id<>p_page then raise exception 'PAYMENT_CONFLICT' using errcode='22023'; end if;
  return jsonb_build_object('orderId',b.order_id,'pageId',b.page_id,'revision',b.approved_revision);
 end if;
 if d.status<>'active' or d.approved_revision is null or o.created_at<d.approved_at or exists(select 1 from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order) then
  raise exception 'PAGE_OR_ORDER_UNAVAILABLE' using errcode='42501';
 end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=o.offer_id for share;
 if not found or o.terms_version<>f.terms_version or
  (f.product_key,f.price_cents,f.duration_days) not in (('studio_publica_30',290,30),('studio_publica_90',690,90),('studio_publica_365',2490,365)) then raise exception 'OFFER_UNAVAILABLE' using errcode='42501'; end if;
 perform 1 from public.studio_sector_offer_approval_candidate_v1 a where a.offer_id=f.id and a.product_key=f.product_key and a.policy_version=f.policy_version and a.terms_version=f.terms_version and a.price_cents=f.price_cents and a.duration_days=f.duration_days and a.revoked_at is null for share;
 if not found then raise exception 'OFFER_UNAVAILABLE' using errcode='42501'; end if;
 insert into public.studio_publica_bindings_v1(order_id,page_id,approved_revision,product_key,price_cents,duration_days)
 values(o.id,d.id,d.approved_revision,f.product_key,f.price_cents,f.duration_days) returning * into b;
 return jsonb_build_object('orderId',b.order_id,'pageId',b.page_id,'revision',b.approved_revision);
end $$;
-- Once the central receipt transaction commits, call this idempotent delivery
-- in a separate transaction. Lock the page first so concurrent renewals cannot
-- overlap. No new payment or financial balance is created here.
-- A canonical local review may block the central grant while the provider
-- receipt remains confirmed. Never expose a held/reversed/inconsistent order
-- merely because the receipt itself still has state confirmed.
create function public.studio_publica_payment_clear_v1(p_order uuid,p_payment text)
returns boolean language sql stable set search_path=pg_catalog as $$
 select not exists(select 1 from public.studio_premium_grants_candidate_v1 g
  where g.order_id=p_order and (g.state is distinct from 'active' or g.reversed_cents is distinct from 0 or g.provider_payment_id is distinct from p_payment))
$$;
create function public.studio_publica_deliver_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; b public.studio_publica_bindings_v1%rowtype; r public.studio_premium_receipts_candidate_v1%rowtype; t public.studio_publica_terms_v1%rowtype; start_at timestamptz;
begin
 select * into b from public.studio_publica_bindings_v1 where order_id=p_order;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 select * into d from public.studio_publica_pages_v1 where id=b.page_id for update;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select x.* into r from public.studio_premium_receipts_candidate_v1 x join public.studio_premium_orders_candidate_v1 o on o.id=x.order_id join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 where x.order_id=p_order and o.owner_id=d.owner_id and f.product_key=b.product_key and f.price_cents=b.price_cents and f.duration_days=b.duration_days
 and x.state='confirmed' and x.reversed_cents=0 and x.confirmed_at>=b.created_at and x.confirmed_at<=statement_timestamp() and public.studio_publica_payment_clear_v1(x.order_id,x.provider_payment_id) for share of x;
 if not found then raise exception 'UNVERIFIED_PAYMENT' using errcode='42501'; end if;
 select * into t from public.studio_publica_terms_v1 where order_id=p_order;
 if found then
  if t.provider_payment_id<>r.provider_payment_id then raise exception 'PAYMENT_CONFLICT' using errcode='22023'; end if;
  return jsonb_build_object('orderId',t.order_id,'startsAt',t.starts_at,'expiresAt',t.expires_at);
 end if;
 if d.status<>'active' or d.approved_revision is null or d.approved_revision<b.approved_revision then raise exception 'PAGE_UNAVAILABLE' using errcode='42501'; end if;
 select greatest(statement_timestamp(),coalesce(max(t2.expires_at),statement_timestamp())) into start_at
 from public.studio_publica_terms_v1 t2 join public.studio_publica_bindings_v1 b2 on b2.order_id=t2.order_id join public.studio_premium_receipts_candidate_v1 r2 on r2.order_id=t2.order_id
 where b2.page_id=d.id and r2.provider_payment_id=t2.provider_payment_id and r2.state='confirmed' and r2.reversed_cents=0 and public.studio_publica_payment_clear_v1(r2.order_id,r2.provider_payment_id);
 insert into public.studio_publica_terms_v1(order_id,provider_payment_id,starts_at,expires_at) values(p_order,r.provider_payment_id,start_at,start_at+make_interval(secs=>b.duration_days*86400)) returning * into t;
 return jsonb_build_object('orderId',t.order_id,'startsAt',t.starts_at,'expiresAt',t.expires_at);
end $$;
-- The only public-facing projection (Edge must apply rate limits, render and
-- validate it; never cache a successful response). Expiry and reversal are
-- checked synchronously; no cron delay or stale active flag.
create function public.studio_publica_view_v1(p_slug text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('source','tamao_publica_v1','slug',d.slug,'revision',d.approved_revision,'document',d.approved_document)
 from public.studio_publica_pages_v1 d where d.slug=p_slug and d.status='active' and d.approved_revision is not null
 and exists(select 1 from public.studio_publica_bindings_v1 b
 join public.studio_publica_terms_v1 t on t.order_id=b.order_id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 where b.page_id=d.id and b.approved_revision<=d.approved_revision and o.owner_id=d.owner_id and f.product_key=b.product_key and f.price_cents=b.price_cents and f.duration_days=b.duration_days
 and r.provider_payment_id=t.provider_payment_id and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at>=b.created_at
 and public.studio_publica_payment_clear_v1(r.order_id,r.provider_payment_id)
 and t.starts_at<=statement_timestamp() and statement_timestamp()<t.expires_at)
$$;
revoke all on function public.studio_publica_payment_clear_v1(uuid,text),public.studio_publica_page_dto_v1(public.studio_publica_pages_v1),public.studio_publica_create_v1(uuid,uuid,text),public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean),public.studio_publica_bind_v1(uuid,uuid,uuid),public.studio_publica_deliver_v1(uuid),public.studio_publica_view_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_create_v1(uuid,uuid,text),public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean),public.studio_publica_bind_v1(uuid,uuid,uuid),public.studio_publica_deliver_v1(uuid),public.studio_publica_view_v1(text) to service_role;
commit;
