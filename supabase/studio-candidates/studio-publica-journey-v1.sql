-- Explicit isolated installation AFTER studio-publica-storage-v1.sql.
-- No new offer, no provider credentials, no balance, no production activation.
begin;
create table public.studio_publica_control_v1(
 singleton boolean primary key default true check(singleton),
 workspace_enabled boolean not null default false,
 sales_enabled boolean not null default false,
 finance_ready boolean not null default false
);
insert into public.studio_publica_control_v1 default values;
-- Preserve the exact approved terms for the order, even if the offer is
-- later withdrawn. Existing test bindings from v1 may remain null.
alter table public.studio_publica_bindings_v1
 add column policy_version text,
 add column terms_version text,
 add column approval_sha256 text,
 add column terms_body text,
 add constraint studio_publica_terms_snapshot_v1 check(
  (policy_version is null and terms_version is null and approval_sha256 is null and terms_body is null)
  or (policy_version is not null and terms_version is not null and approval_sha256 is not null and approval_sha256 ~ '^[a-f0-9]{64}$' and terms_body is not null and length(terms_body) between 1 and 40000
      and approval_sha256=encode(sha256(convert_to(terms_body,'UTF8')),'hex')));
create table public.studio_publica_visits_v1(
 page_id uuid not null references public.studio_publica_pages_v1(id) on delete restrict,
 day date not null, views bigint not null check(views between 1 and 1000000000),
 primary key(page_id,day)
);
create table public.studio_publica_reports_v1(
 page_id uuid not null references public.studio_publica_pages_v1(id) on delete restrict,
 revision bigint not null check(revision>0),
 reason text not null check(reason in ('fraud','harassment','privacy','illegal','other')),
 reports integer not null check(reports between 1 and 1000000),
 last_report_at timestamptz not null default statement_timestamp(),
 primary key(page_id,revision,reason)
);
alter table public.studio_publica_control_v1 enable row level security;
alter table public.studio_publica_visits_v1 enable row level security;
alter table public.studio_publica_reports_v1 enable row level security;
revoke all on public.studio_publica_control_v1,public.studio_publica_visits_v1,public.studio_publica_reports_v1 from public,anon,authenticated,service_role;

create function public.studio_publica_ready_v1()
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select coalesce((select workspace_enabled from public.studio_publica_control_v1 where singleton),false)
$$;
create function public.studio_publica_owner_allowed_v1(p_actor uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from auth.users u where u.id=p_actor and not u.is_anonymous and u.email_confirmed_at is not null and u.email_confirmed_at<=statement_timestamp() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp()) and nullif(u.email,'') is not null)
$$;
create function public.studio_publica_moderator_allowed_v1(p_actor uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active and a.admin_role='superadmin')
$$;
-- Bounded metadata only. The actual document is retrieved individually.
create function public.studio_publica_summary_v1(p public.studio_publica_pages_v1)
returns jsonb language sql stable set search_path=pg_catalog as $$
 with terms as (
  select t.starts_at,t.expires_at from public.studio_publica_bindings_v1 b
  join public.studio_publica_terms_v1 t on t.order_id=b.order_id
  join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
  join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
  where b.page_id=p.id and b.approved_revision<=p.approved_revision and o.owner_id=p.owner_id
  and f.product_key=b.product_key and f.price_cents=b.price_cents and f.duration_days=b.duration_days
  and r.provider_payment_id=t.provider_payment_id and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at>=b.created_at
  and public.studio_publica_payment_clear_v1(r.order_id,r.provider_payment_id)
 )
 select public.studio_publica_page_dto_v1(p)||jsonb_build_object(
  'title',left(coalesce(p.pending_document#>>'{content,page,title}',p.pending_document#>>'{content,title}',p.approved_document#>>'{content,page,title}',p.approved_document#>>'{content,title}',p.slug),100),
  'live',p.status='active' and p.approved_revision is not null and exists(select 1 from terms where starts_at<=statement_timestamp() and expires_at>statement_timestamp()),
  'paidUntil',(select max(expires_at) from terms where expires_at>statement_timestamp()),
  'views30',coalesce((select sum(views) from public.studio_publica_visits_v1 where page_id=p.id and day>=(statement_timestamp() at time zone 'America/Sao_Paulo')::date-29),0))
$$;
create function public.studio_publica_create_bounded_v1(p_actor uuid,p_id uuid,p_slug text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_ready_v1() or not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-owner:'||p_actor::text,0));
 if not exists(select 1 from public.studio_publica_pages_v1 where id=p_id and owner_id=p_actor) and
 (select count(*) from public.studio_publica_pages_v1 where owner_id=p_actor)>=20 then raise exception 'PAGE_LIMIT' using errcode='22023';end if;
 return public.studio_publica_create_v1(p_actor,p_id,p_slug);
end $$;
create function public.studio_publica_mine_v1(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_ready_v1() or not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(public.studio_publica_summary_v1(d) order by d.updated_at desc,d.id),'[]') from
 public.studio_publica_pages_v1 d where d.id in (select id from public.studio_publica_pages_v1 where owner_id=p_actor order by updated_at desc,id limit 20));
end $$;
create function public.studio_publica_detail_v1(p_actor uuid,p_id uuid,p_moderator boolean)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype;
begin
 if not public.studio_publica_ready_v1() or not (case when p_moderator is true then public.studio_publica_moderator_allowed_v1(p_actor) else public.studio_publica_owner_allowed_v1(p_actor) end) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id and (case when p_moderator is true then owner_id<>p_actor else owner_id=p_actor end);
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 return jsonb_build_object('page',public.studio_publica_summary_v1(d),'pending',d.pending_document,'approved',d.approved_document);
end $$;
create function public.studio_publica_queue_v1(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_ready_v1() or not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(public.studio_publica_page_dto_v1(d)||jsonb_build_object('reports',coalesce((
  select jsonb_agg(jsonb_build_object('reason',r.reason,'count',r.reports) order by r.reason)
  from public.studio_publica_reports_v1 r where r.page_id=d.id and r.revision=d.approved_revision),'[]'))
  order by d.updated_at,d.id),'[]') from
  public.studio_publica_pages_v1 d where d.id in (select p.id from public.studio_publica_pages_v1 p where p.owner_id<>p_actor and p.status<>'blocked' and
  (p.pending_revision is not null or exists(select 1 from public.studio_publica_reports_v1 r where r.page_id=p.id and r.revision=p.approved_revision))
  order by updated_at,id limit 25));
end $$;
-- Aggregate page loads only (not unique visitors). No IP, device, cookie or
-- referrer stored. Only the exact currently deliverable approved revision.
create function public.studio_publica_visit_v1(p_slug text,p_revision bigint)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare v jsonb; p uuid;
begin
 if not public.studio_publica_ready_v1() then return false;end if;
 v:=public.studio_publica_view_v1(p_slug);
 if v is null or (v->>'revision')::bigint is distinct from p_revision then return false;end if;
 select id into p from public.studio_publica_pages_v1 where slug=p_slug;
 insert into public.studio_publica_visits_v1(page_id,day,views) values(p,(statement_timestamp() at time zone 'America/Sao_Paulo')::date,1)
 on conflict(page_id,day) do update set views=least(1000000000,studio_publica_visits_v1.views+1);
 return true;
end $$;
create function public.studio_publica_report_v1(p_slug text,p_revision bigint,p_reason text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare v jsonb; p uuid;
begin
 if p_reason is null or p_reason not in ('fraud','harassment','privacy','illegal','other') then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if not public.studio_publica_ready_v1() then return false;end if;
 v:=public.studio_publica_view_v1(p_slug);
 if v is null or (v->>'revision')::bigint is distinct from p_revision then return false;end if;
 select id into p from public.studio_publica_pages_v1 where slug=p_slug;
 insert into public.studio_publica_reports_v1(page_id,revision,reason,reports) values(p,p_revision,p_reason,1)
 on conflict(page_id,revision,reason) do update set reports=least(1000000,studio_publica_reports_v1.reports+1),last_report_at=statement_timestamp();
 return true;
end $$;

-- Explicit independent kill switch, exact central SKU classification, and
-- current platform commercial policy. Finance readiness is deliberately false
-- until the term-specific net/realization/attribution pipeline is homologated.
create function public.studio_publica_sale_ready_v1(p_product text)
returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(p_product in ('studio_publica_30','studio_publica_90','studio_publica_365')
 and public.studio_sector_finance_product_candidate_v1(p_product)
 and exists(select 1 from public.studio_publica_control_v1 where singleton and workspace_enabled and sales_enabled and finance_ready)
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready and delivery_ready and recovery_ready)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled and net_enabled and realization_enabled and pool_enabled and pool_maturity_days=7)
 and exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and enabled and inviter_bps=200 and maturity_days=7),false)
$$;
create function public.studio_publica_offer_v1(p_product text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('id',f.id,'productKey',f.product_key,'policyVersion',f.policy_version,'termsVersion',f.terms_version,
 'grossCents',f.price_cents,'durationDays',f.duration_days,'currency','BRL','approvalSha256',a.approval_sha256,'terms',a.terms_body)
 from public.studio_sector_approved_offer_candidate_v1(p_product) f
 join public.studio_sector_offer_approval_candidate_v1 a on a.offer_id=f.id
 where public.studio_publica_sale_ready_v1(p_product)
 and (f.product_key,f.price_cents,f.duration_days) in (('studio_publica_30',290,30),('studio_publica_90',690,90),('studio_publica_365',2490,365))
 and length(a.terms_body) between 1 and 40000 and a.approval_sha256=encode(sha256(convert_to(a.terms_body,'UTF8')),'hex')
$$;
-- Atomic order AND binding. Do not use the one-purchase-per-sector writer.
-- The receipt anchor cannot be created here. Same request/page is replayable.
create function public.studio_publica_intent_v1(p_actor uuid,p_page uuid,p_key uuid,p_product text,p_offer uuid,p_policy text,p_terms text,p_gross integer,p_days integer,p_sha text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; o public.studio_premium_orders_candidate_v1%rowtype; f jsonb; v_order uuid; binding jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_actor is null or p_key is null or p_page is null or p_offer is null or p_product is null or p_policy is null or p_terms is null or p_gross is null or p_days is null or p_sha is null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_actor::text,0));
 select * into d from public.studio_publica_pages_v1 where id=p_page and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_actor and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms or not exists(select 1 from public.studio_publica_bindings_v1 b where b.order_id=o.id and b.page_id=p_page and b.product_key=p_product and b.price_cents=p_gross and b.duration_days=p_days and b.policy_version=p_policy and b.terms_version=p_terms and b.approval_sha256=p_sha) then raise exception 'PAYMENT_CONFLICT' using errcode='22023';end if;
  return jsonb_build_object('orderId',o.id,'pageId',p_page);
 end if;
 if d.status<>'active' or d.approved_revision is null then raise exception 'PAGE_UNAVAILABLE' using errcode='42501';end if;
 lock table public.studio_premium_offers_candidate_v1 in share mode;
 lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
 perform 1 from public.studio_publica_control_v1 where singleton for share;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 f:=public.studio_publica_offer_v1(p_product);
 if f is null or f->>'id' is distinct from p_offer::text or f->>'policyVersion' is distinct from p_policy or f->>'termsVersion' is distinct from p_terms or (f->>'grossCents')::integer is distinct from p_gross or (f->>'durationDays')::integer is distinct from p_days or f->>'approvalSha256' is distinct from p_sha then raise exception 'OFFER_UNAVAILABLE' using errcode='42501';end if;
 -- Only an issuance claim can authorize the provider POST. A failed
 -- preflight may have created an anchor but no claim. After 24h no
 -- claim can be acquired for that order. Keep uncertain payments locked.
 if exists(select 1 from public.studio_publica_bindings_v1 b
   join public.studio_premium_orders_candidate_v1 prior on prior.id=b.order_id
   left join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
   left join public.studio_premium_grants_candidate_v1 g on g.order_id=b.order_id
   left join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
   left join public.studio_publica_terms_v1 t on t.order_id=b.order_id
   where b.page_id=p_page and t.order_id is null and coalesce(r.state,'absent')<>'revoked'
     and (c.order_id is not null or r.order_id is not null or g.order_id is not null or prior.created_at+interval '24 hours'>statement_timestamp())) then raise exception 'PENDING_ORDER' using errcode='22023';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version)
 values(p_actor,p_key,p_offer,p_terms) returning id into v_order;
 binding:=public.studio_publica_bind_v1(p_actor,p_page,v_order);
 if binding->>'orderId' is distinct from v_order::text or binding->>'pageId' is distinct from p_page::text then raise exception 'PAYMENT_CONFLICT';end if;
 update public.studio_publica_bindings_v1 set policy_version=p_policy,terms_version=p_terms,approval_sha256=p_sha,terms_body=f->>'terms' where order_id=v_order;
 return jsonb_build_object('orderId',v_order,'pageId',p_page);
end $$;
create function public.studio_publica_orders_v1(p_actor uuid,p_page uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_owner_allowed_v1(p_actor) or not exists(select 1 from public.studio_publica_pages_v1 p where p.id=p_page and p.owner_id=p_actor) then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q."createdAt" desc,q."orderId"),'[]') from (
  select b.order_id as "orderId",b.product_key as "productKey",b.price_cents as "grossCents",b.duration_days as "durationDays",o.created_at as "createdAt",
  case when r.state='revoked' or g.state='revoked' then 'revoked' when g.state='held' or g.reversed_cents>0 or (g.order_id is not null and g.provider_payment_id is distinct from r.provider_payment_id) then 'held' else coalesce(r.state,'absent') end as "receiptState",t.starts_at as "startsAt",t.expires_at as "expiresAt",
  (a.order_id is not null) as anchored,
  (c.order_id is null and r.order_id is null and g.order_id is null and t.order_id is null
   and o.created_at+interval '24 hours'<=statement_timestamp()) as "expiredUnissued",
  (c.order_id is null and r.order_id is null and g.order_id is null and t.order_id is null
   and o.created_at<=clock_timestamp() and o.created_at+interval '24 hours'>clock_timestamp()+interval '31 minutes'
   and public.studio_publica_offer_v1(b.product_key)->>'id'=o.offer_id::text) is true as "canRequest"
  from public.studio_publica_bindings_v1 b join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id and o.owner_id=p_actor
  left join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
  left join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=b.order_id
  left join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
  left join public.studio_premium_grants_candidate_v1 g on g.order_id=b.order_id
  left join public.studio_publica_terms_v1 t on t.order_id=b.order_id
  where b.page_id=p_page order by o.created_at desc,b.order_id limit 25) q);
end $$;
create function public.studio_publica_scope_v1(p_actor uuid,p_page uuid,p_order uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('orderId',b.order_id,'pageId',d.id,'productKey',b.product_key,'grossCents',b.price_cents,'durationDays',b.duration_days,
 'anchored',a.order_id is not null,'issuable',coalesce(d.status='active' and d.approved_revision>=b.approved_revision and q.offer->>'id'=o.offer_id::text and q.offer->>'approvalSha256'=b.approval_sha256 and q.offer->>'policyVersion'=b.policy_version and q.offer->>'termsVersion'=b.terms_version,false))
 from public.studio_publica_bindings_v1 b join public.studio_publica_pages_v1 d on d.id=b.page_id and d.owner_id=p_actor
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id and o.owner_id=p_actor
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id and f.product_key=b.product_key and f.price_cents=b.price_cents and f.duration_days=b.duration_days and f.terms_version=o.terms_version
 left join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=b.order_id
 cross join lateral (select public.studio_publica_offer_v1(b.product_key) as offer) q
 where public.studio_publica_owner_allowed_v1(p_actor) and b.page_id=p_page and b.order_id=p_order
$$;
-- Lock page until the central durable claim is acquired, then release BEFORE
-- the external POST. No lock held across network calls.
create function public.studio_publica_issue_v1(p_actor uuid,p_page uuid,p_order uuid,p_seller text,p_step text)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb;
begin
 if p_step is null or p_step not in ('anchor','claim') then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 perform 1 from public.studio_publica_pages_v1 where id=p_page and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 perform 1 from public.studio_publica_control_v1 where singleton for share;
 s:=public.studio_publica_scope_v1(p_actor,p_page,p_order);
 if s is null or s->>'issuable' is distinct from 'true' then return 'disabled';end if;
 if p_step='anchor' then return public.studio_premium_anchor_candidate_v1(p_order,p_actor,p_seller);end if;
 return public.studio_premium_claim_issuance_candidate_v1(p_order,p_actor,p_seller);
end $$;
revoke all on function public.studio_publica_ready_v1(),public.studio_publica_owner_allowed_v1(uuid),public.studio_publica_moderator_allowed_v1(uuid),
 public.studio_publica_summary_v1(public.studio_publica_pages_v1),public.studio_publica_create_bounded_v1(uuid,uuid,text),public.studio_publica_mine_v1(uuid),
 public.studio_publica_detail_v1(uuid,uuid,boolean),public.studio_publica_queue_v1(uuid),public.studio_publica_visit_v1(text,bigint),public.studio_publica_report_v1(text,bigint,text),
 public.studio_publica_sale_ready_v1(text),public.studio_publica_offer_v1(text),public.studio_publica_intent_v1(uuid,uuid,uuid,text,uuid,text,text,integer,integer,text),
 public.studio_publica_orders_v1(uuid,uuid),public.studio_publica_scope_v1(uuid,uuid,uuid),public.studio_publica_issue_v1(uuid,uuid,uuid,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_ready_v1(),public.studio_publica_create_bounded_v1(uuid,uuid,text),public.studio_publica_mine_v1(uuid),
 public.studio_publica_detail_v1(uuid,uuid,boolean),public.studio_publica_queue_v1(uuid),public.studio_publica_visit_v1(text,bigint),public.studio_publica_report_v1(text,bigint,text),
 public.studio_publica_offer_v1(text),public.studio_publica_intent_v1(uuid,uuid,uuid,text,uuid,text,text,integer,integer,text),
 public.studio_publica_orders_v1(uuid,uuid),public.studio_publica_scope_v1(uuid,uuid,uuid),public.studio_publica_issue_v1(uuid,uuid,uuid,text,text) to service_role;
-- Remove legacy direct creation/binding from service-facing API: only the new
-- bounded create and atomic intent wrapper may invoke these owner functions.
revoke execute on function public.studio_publica_create_v1(uuid,uuid,text),public.studio_publica_bind_v1(uuid,uuid,uuid) from service_role;
commit;
