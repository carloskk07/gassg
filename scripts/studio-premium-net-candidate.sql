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
