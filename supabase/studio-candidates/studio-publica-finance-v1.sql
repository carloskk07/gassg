-- CANDIDATE ONLY: install after Publica storage and journey, in isolation first.
-- Existing orders, cash, sales controls and approvals are not changed.
begin;
set local lock_timeout='5s';
-- Canonical orders use clock_timestamp() in production. Match the binding
-- creation clock so it cannot precede the order inserted in the same RPC.
alter table public.studio_publica_bindings_v1 alter column created_at set default clock_timestamp();
-- Never widen the legacy package allowlist; recognize only these hosting SKUs.
create function public.studio_publica_finance_product_v1(p_product text)
returns boolean language sql immutable set search_path=pg_catalog as $$
 select coalesce(p_product in ('studio_publica_30','studio_publica_90','studio_publica_365'),false)
$$;

-- Append exact tuples to the *existing* price allowlists, retaining every legacy predicate.
do $$
declare q record; old_check text;
begin
 for q in select * from (values
 ('studio_premium_offers_candidate_v1','studio_premium_offers_candidate_v1_product_key_check'),
 ('studio_sector_offer_approval_candidate_v1','studio_sector_offer_approval_candidate_v1_product_key_check')
 ) v(tab,con) loop
  select pg_get_expr(c.conbin,c.conrelid) into strict old_check
  from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace
  where n.nspname='public' and t.relname=q.tab and c.conname=q.con and c.contype='c' and c.convalidated;
  if strpos(old_check,'studio_publica_')>0 or strpos(old_check,'studio_suite_restaurante')=0
     or strpos(old_check,'studio_micro_')=0 or strpos(old_check,'price_cents')=0 then
   raise exception 'PUBLICA_FINANCE_CONSTRAINT_DRIFT';
  end if;
  execute format('alter table public.%I drop constraint %I, add constraint %I check ((%s) or ((product_key,price_cents,duration_days) in ((''studio_publica_30'',290,30),(''studio_publica_90'',690,90),(''studio_publica_365'',2490,365))))',q.tab,q.con,q.con,old_check);
 end loop;
end $$;

-- Historical approved consent: revoking a future offer never invalidates a
-- previously consented order. Old bindings without the exact snapshot fail closed.
create function public.studio_publica_finance_binding_v1(p_order uuid,p_owner uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(
 select 1 from public.studio_publica_bindings_v1 b
 join public.studio_publica_pages_v1 d on d.id=b.page_id
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id and o.owner_id=d.owner_id
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_sector_offer_approval_candidate_v1 a on a.offer_id=f.id
 where b.order_id=p_order and o.owner_id=p_owner
 and (f.product_key,f.price_cents,f.duration_days) in (('studio_publica_30',290,30),('studio_publica_90',690,90),('studio_publica_365',2490,365))
 and (b.product_key,b.price_cents,b.duration_days,b.policy_version,b.terms_version)=(f.product_key,f.price_cents,f.duration_days,f.policy_version,f.terms_version)
 and (a.product_key,a.price_cents,a.duration_days,a.policy_version,a.terms_version)=(f.product_key,f.price_cents,f.duration_days,f.policy_version,f.terms_version)
 and o.terms_version=b.terms_version and b.approval_sha256=a.approval_sha256 and b.terms_body=a.terms_body
 and b.approval_sha256=encode(sha256(convert_to(b.terms_body,'UTF8')),'hex')
 and a.approved_at<=o.created_at and (a.revoked_at is null or a.revoked_at>b.created_at)
 and o.created_at<=b.created_at and b.created_at<=clock_timestamp()
 and d.approved_revision>=b.approved_revision)
$$;

-- No fake package grant. A paid renewal can start in the future and cannot
-- realize until its own exact term has fully elapsed; holds and reviews deny it.
create function public.studio_publica_finance_completion_v1(p_order uuid,p_owner uuid)
returns timestamptz language sql stable security definer set search_path=pg_catalog as $$
 select t.expires_at from public.studio_publica_terms_v1 t
 join public.studio_publica_bindings_v1 b on b.order_id=t.order_id
 join public.studio_publica_pages_v1 d on d.id=b.page_id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=t.order_id
 where t.order_id=p_order and public.studio_publica_finance_binding_v1(p_order,p_owner)
 and d.status<>'blocked' and r.state='confirmed' and r.reversed_cents=0
 and r.provider_payment_id=t.provider_payment_id and public.studio_publica_payment_clear_v1(p_order,t.provider_payment_id)
 and not exists(select 1 from public.studio_premium_net_review_candidate_v1 v where v.order_id=p_order)
 and r.confirmed_at>=b.created_at and r.confirmed_at<=t.delivered_at
 and t.delivered_at<=clock_timestamp() and t.starts_at>=t.delivered_at
 and isfinite(t.starts_at) and isfinite(t.expires_at) and t.expires_at=t.starts_at+make_interval(secs=>b.duration_days*86400)
$$;

create function public.studio_publica_finance_status_v1(p_order uuid,p_owner uuid)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select case
 when r.state in ('held','revoked') or r.reversed_cents>0 or not public.studio_publica_payment_clear_v1(o.id,r.provider_payment_id) then 'blocked'
 when v.order_id is not null or not public.studio_publica_finance_binding_v1(o.id,o.owner_id) then 'review'
 when z.order_id is not null then case when r.state='confirmed' and n.net_cents=z.realized_net_cents
  and n.provider_payment_id=r.provider_payment_id and n.seller_id=a.seller_id and n.external_reference=a.external_reference
  and n.gross_cents=f.price_cents and n.release_at>=r.confirmed_at and z.realized_at>=n.release_at
  and x.completed=z.service_completed_at and z.realized_at>=x.completed and z.realized_at<=clock_timestamp()
  then 'realized' else 'review' end
 when r.state is distinct from 'confirmed' or n.order_id is null then 'awaiting_release'
 when t.order_id is null then 'awaiting_delivery'
 when x.completed is null or n.provider_payment_id is distinct from r.provider_payment_id
  or n.seller_id is distinct from a.seller_id or n.external_reference is distinct from a.external_reference
  or n.gross_cents is distinct from f.price_cents or n.release_at<r.confirmed_at or n.release_at>clock_timestamp() then 'review'
 when x.completed>clock_timestamp() then 'awaiting_completion'
 else 'awaiting_recheck' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 left join public.studio_publica_terms_v1 t on t.order_id=o.id
 cross join lateral (select public.studio_publica_finance_completion_v1(o.id,o.owner_id) as completed) x
 where o.id=p_order and o.owner_id=p_owner and public.studio_publica_finance_product_v1(f.product_key)
$$;

revoke all on function public.studio_publica_finance_product_v1(text),public.studio_publica_finance_binding_v1(uuid,uuid),public.studio_publica_finance_completion_v1(uuid,uuid),public.studio_publica_finance_status_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_finance_product_v1(text),public.studio_publica_finance_binding_v1(uuid,uuid),public.studio_publica_finance_completion_v1(uuid,uuid),public.studio_publica_finance_status_v1(uuid,uuid) to service_role;

-- Refuse installation if the inspected central definitions have changed since review.
do $$
declare q record; actual text;
begin
 for q in select * from (values
 ('public','studio_premium_admin_summary_candidate_v1','736247b21976ba65b9037db119af1251'),
 ('public','studio_premium_net_context_candidate_v1','149dab640cbf9c08f96e866a111765a1'),
 ('public','studio_premium_net_status_candidate_v1','e1fedc6e75743c227bbdaffc3d6f913c'),
 ('public','studio_premium_network_source_candidate_v1','1079a252edbdaa0f212ecc1e4dc31624'),
 ('public','studio_premium_realization_status_candidate_v1','8f69cd10190a6cb0923353cc4e0ac6cf'),
 ('public','studio_premium_realize_candidate_v1','84ddf2db1114609f20b5fe1aeb648fd7'),
 ('public','studio_premium_reconcile_page_candidate_v1','852baa707ff7c27bcf6fda8f2e62a11f'),
 ('public','studio_premium_record_net_candidate_v1','2f734832e390afa3faff70a1805cda48'),
 ('public','studio_sector_finance_product_candidate_v1','f2a0736c8c26f53060e5781a9180b9d2'),
 ('public','studio_premium_anchor_candidate_v1','f3c4f0ab853a101db3dc02e40b6832be'),
 ('public','studio_premium_claim_issuance_candidate_v1','31e20b5f29c4b1ede901448a646f53b2'),
 ('public','studio_premium_intent_candidate_v1','4c85e94fb950d0bf337786448061587f'),
 ('studio_premium_intent_private','studio_sector_intent_candidate_v1','0d1058355fb48feb20f71747937b8932')
 ) v(ns,fn,expected) loop
  select md5(p.prosrc) into strict actual from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=q.ns and p.proname=q.fn;
  if actual<>q.expected then raise exception 'PUBLICA_FINANCE_FUNCTION_DRIFT: %',q.fn;end if;
 end loop;
end $$;
CREATE OR REPLACE FUNCTION public.studio_premium_net_context_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key)) and (not public.studio_publica_finance_product_v1(f.product_key) or public.studio_publica_finance_binding_v1(o.id,o.owner_id))
 and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at is not null
 and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
 and v.order_id is null
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled)
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_net_status_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when r.state in ('held','revoked') or r.reversed_cents>0 or g.state in ('held','revoked') or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null or (public.studio_publica_finance_product_v1(f.product_key) and not public.studio_publica_finance_binding_v1(o.id,o.owner_id)) then 'review'
 when r.state is distinct from 'confirmed' then 'awaiting_confirmation'
 when n.order_id is null then 'awaiting_release'
 else 'net_verified' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key))
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_record_net_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key)) and (not public.studio_publica_finance_product_v1(f.product_key) or public.studio_publica_finance_binding_v1(o.id,o.owner_id));
 if not found or x.seller_id<>p_seller or x.external_reference<>p_reference or x.provider_payment_id<>p_payment or x.price_cents<>p_gross then raise exception 'PREMIUM_NET_BINDING';end if;
 if x.state<>'confirmed' or x.reversed_cents<>0 or x.grant_state in ('held','revoked') or (exists(select 1 from public.studio_publica_bindings_v1 where order_id=p_order) and not public.studio_publica_payment_clear_v1(p_order,p_payment)) then return 'blocked';end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_network_source_candidate_v1(p_order uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
 where o.id=p_order and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key)) and (not public.studio_publica_finance_product_v1(f.product_key) or public.studio_publica_finance_binding_v1(o.id,o.owner_id))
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
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_admin_summary_candidate_v1(p_actor uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
 where (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key)) and o.created_at>=v_start and o.created_at<=v_now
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
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_reconcile_page_candidate_v1(p_phase text, p_after uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 2)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key)) and (not public.studio_publica_finance_product_v1(f.product_key) or public.studio_publica_finance_binding_v1(o.id,o.owner_id))
  join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id and r.state='confirmed' and r.reversed_cents=0
  left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
  left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
  left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
  left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
  where (p_after is null or o.id>p_after) and v.order_id is null
   and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
   and ((p_phase='net' and n.order_id is null)
    or (p_phase='realization' and n.order_id is not null and z.order_id is null and ((not public.studio_publica_finance_product_v1(f.product_key) and g.state='active' and g.expires_at<=statement_timestamp()) or (public.studio_publica_finance_product_v1(f.product_key) and public.studio_publica_finance_status_v1(o.id,o.owner_id)='awaiting_recheck')))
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
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_realization_status_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when public.studio_publica_finance_product_v1(f.product_key) then public.studio_publica_finance_status_v1(o.id,o.owner_id)
 when r.state in ('held','revoked') or g.state in ('held','revoked') or r.reversed_cents>0 or g.reversed_cents>0 then 'blocked'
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
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key) or public.studio_publica_finance_product_v1(f.product_key))
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_realize_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare x record; v_now timestamptz; v_net text; v_status text; v_completed timestamptz;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 if exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
           where o.id=p_order and o.owner_id=p_owner and public.studio_publica_finance_product_v1(f.product_key)) then
  v_status:=public.studio_publica_finance_status_v1(p_order,p_owner);
  if v_status is null or v_status not in ('awaiting_recheck','realized') then return coalesce(v_status,'unavailable');end if;
  v_completed:=public.studio_publica_finance_completion_v1(p_order,p_owner);
  if v_completed is null or v_completed>v_now then return 'review';end if;
  v_net:=public.studio_premium_record_net_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
  if v_net<>'replayed' then return case when v_net in ('review','blocked','disabled') then v_net else 'review' end;end if;
  insert into public.studio_premium_realization_candidate_v1(order_id,realized_net_cents,service_completed_at)
   values(p_order,p_net,v_completed) on conflict(order_id) do nothing;
  if found then return 'realized';end if;
  if not exists(select 1 from public.studio_premium_realization_candidate_v1 z where z.order_id=p_order and z.realized_net_cents=p_net and z.service_completed_at=v_completed) then return 'review';end if;
  return 'replayed';
 end if;
 select o.id,f.price_cents,f.duration_days,r.provider_payment_id,r.state as receipt_state,
 r.confirmed_at,r.reversed_cents as receipt_reversed,g.state as grant_state,g.reversed_cents as grant_reversed,
 g.provider_payment_id as grant_payment,g.delivered_at,g.expires_at,n.net_cents,n.release_at,n.report_sha256,
 e.event_id,e.amount_cents,e.provider_payment_id as delivery_payment,e.created_at as delivery_recorded_at
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key));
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
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_anchor_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare a public.studio_premium_receipt_anchors_candidate_v1%rowtype; v_reference text;
begin
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[0-9]{4,20}$' then raise exception 'PREMIUM_INVALID_ANCHOR';end if;
 if not exists(select 1 from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner) then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 if exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 where o.id=p_order and public.studio_publica_finance_product_v1(f.product_key)) and not public.studio_publica_finance_binding_v1(p_order,p_owner) then raise exception 'PUBLICA_BINDING_REQUIRED';end if;
 v_reference:='tamao-studio-premium-'||replace(p_order::text,'-','');
 insert into public.studio_premium_receipt_anchors_candidate_v1(order_id,external_reference,seller_id) values(p_order,v_reference,p_seller) on conflict(order_id) do nothing;
 select * into strict a from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order;
 if a.seller_id<>p_seller or a.external_reference<>v_reference then raise exception 'PREMIUM_ANCHOR_CONFLICT';end if;
 return a.external_reference;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_claim_issuance_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_order is null or p_owner is null or p_seller is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select x.* into o from public.studio_premium_orders_candidate_v1 x
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=x.id
 where x.id=p_order and x.owner_id=p_owner and a.seller_id=p_seller;
 if not found then return 'unavailable';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 if not found then return 'unavailable';end if;
 if public.studio_publica_finance_product_v1(f.product_key) and not public.studio_publica_finance_binding_v1(p_order,p_owner) then return 'unavailable';end if;
 if public.studio_publica_finance_product_v1(f.product_key) then
  perform 1 from public.studio_publica_control_v1 where singleton for share;
  if not public.studio_publica_sale_ready_v1(f.product_key) or not exists(
   select 1 from public.studio_publica_bindings_v1 b join public.studio_publica_pages_v1 d on d.id=b.page_id
   where b.order_id=p_order and d.status='active' and d.owner_id=p_owner and d.approved_revision>=b.approved_revision
  ) then return 'disabled';end if;
 end if;
 if f.product_key<>'studio_extra_projects' then
  -- Same approval/cardinality checks as the guarded writer. No legacy
  -- advanced design/page insights or arbitrary product key accepted.
  lock table public.studio_premium_offers_candidate_v1 in share mode;
  lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
  perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
  if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready) then return 'disabled';end if;
  if not exists(select 1 from public.studio_sector_approved_offer_candidate_v1(f.product_key) a where a.id=f.id and a.policy_version=f.policy_version and a.terms_version=o.terms_version and a.price_cents=f.price_cents) then return 'unavailable';end if;
 end if;
 if exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=p_order) then return 'existing';end if;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then return 'disabled';end if;
 if o.created_at>clock_timestamp() or o.created_at+interval '24 hours'<=clock_timestamp()+interval '31 minutes' then return 'expired';end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order)
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order) then return 'existing';end if;
 insert into public.studio_premium_issuance_claims_candidate_v1(order_id) values(p_order) on conflict do nothing;
 if not found then return 'existing';end if;
 return 'acquired';
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_intent_candidate_v1(p_owner uuid, p_key uuid, p_offer uuid, p_terms text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED'; end if;
 if p_owner is null or p_key is null or p_offer is null or p_terms is null then raise exception 'PREMIUM_INVALID_INTENT';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=p_offer;
 if not found or public.studio_publica_finance_product_v1(f.product_key) or p_terms<>f.terms_version then raise exception 'PREMIUM_OFFER_MISMATCH';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version)
 values(p_owner,p_key,p_offer,p_terms) on conflict(owner_id,request_key) do nothing;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if not found or o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'PREMIUM_REPLAY_CONFLICT';end if;
 return o.id;
end $function$;

CREATE OR REPLACE FUNCTION studio_premium_intent_private.studio_sector_intent_candidate_v1(p_owner uuid, p_key uuid, p_offer uuid, p_product text, p_policy text, p_terms text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare f record;o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if public.studio_publica_finance_product_v1(p_product) then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 if current_setting('transaction_isolation')<>'read committed' or p_owner is null or p_key is null or p_offer is null or p_product is null or p_policy is null or p_terms is null then raise exception 'SECTOR_INVALID_INTENT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 if not exists(select 1 from auth.users u where u.id=p_owner and u.is_anonymous=false and u.email_confirmed_at is not null and u.email_confirmed_at<=clock_timestamp() and nullif(u.email,'') is not null) then raise exception 'SECTOR_IDENTITY';end if;
 -- Serialize operator changes to gates/approvals with order creation.
 -- Protect the approved-offer cardinality against concurrent insertion/revocation.
 lock table public.studio_premium_offers_candidate_v1 in share mode;
 lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 perform 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=p_offer for share;
 select * into f from public.studio_sector_approved_offer_candidate_v1(p_product);
 if not found or f.id<>p_offer or f.policy_version<>p_policy or f.terms_version<>p_terms then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'SECTOR_REPLAY_CONFLICT';end if;
  return o.id;
 end if;
 -- Conservative: only one order per exact product until repeat-purchase/
 -- abandonment rules are approved. Do not charge for an unimplemented renewal.
 if exists(select 1 from public.studio_premium_orders_candidate_v1 prior join public.studio_premium_offers_candidate_v1 pf on pf.id=prior.offer_id where prior.owner_id=p_owner and pf.product_key=p_product) then raise exception 'SECTOR_ORDER_EXISTS';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version) values(p_owner,p_key,p_offer,p_terms) returning id into o.id;
 return o.id;
end $function$;

-- Receipt delivery uses the same clock and exact historical consent.
create or replace function public.studio_publica_deliver_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; b public.studio_publica_bindings_v1%rowtype; r public.studio_premium_receipts_candidate_v1%rowtype; t public.studio_publica_terms_v1%rowtype; start_at timestamptz; delivery_at timestamptz;
begin
 select * into b from public.studio_publica_bindings_v1 where order_id=p_order;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
 select * into d from public.studio_publica_pages_v1 where id=b.page_id for update;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 delivery_at:=clock_timestamp();
 select x.* into r from public.studio_premium_receipts_candidate_v1 x join public.studio_premium_orders_candidate_v1 o on o.id=x.order_id join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 where x.order_id=p_order and o.owner_id=d.owner_id and f.product_key=b.product_key and f.price_cents=b.price_cents and f.duration_days=b.duration_days
 and x.state='confirmed' and x.reversed_cents=0 and x.confirmed_at>=b.created_at and x.confirmed_at<=delivery_at and public.studio_publica_payment_clear_v1(x.order_id,x.provider_payment_id) for share of x;
 if not found or not public.studio_publica_finance_binding_v1(p_order,d.owner_id) then raise exception 'UNVERIFIED_PAYMENT' using errcode='42501'; end if;
 select * into t from public.studio_publica_terms_v1 where order_id=p_order;
 if found then
  if t.provider_payment_id<>r.provider_payment_id then raise exception 'PAYMENT_CONFLICT' using errcode='22023'; end if;
  return jsonb_build_object('orderId',t.order_id,'startsAt',t.starts_at,'expiresAt',t.expires_at);
 end if;
 if d.status<>'active' or d.approved_revision is null or d.approved_revision<b.approved_revision then raise exception 'PAGE_UNAVAILABLE' using errcode='42501'; end if;
 select greatest(delivery_at,coalesce(max(t2.expires_at),delivery_at)) into start_at
 from public.studio_publica_terms_v1 t2 join public.studio_publica_bindings_v1 b2 on b2.order_id=t2.order_id join public.studio_premium_receipts_candidate_v1 r2 on r2.order_id=t2.order_id
 where b2.page_id=d.id and r2.provider_payment_id=t2.provider_payment_id and r2.state='confirmed' and r2.reversed_cents=0 and public.studio_publica_payment_clear_v1(r2.order_id,r2.provider_payment_id);
 insert into public.studio_publica_terms_v1(order_id,provider_payment_id,starts_at,expires_at,delivered_at) values(p_order,r.provider_payment_id,start_at,start_at+make_interval(secs=>b.duration_days*86400),delivery_at) returning * into t;
 return jsonb_build_object('orderId',t.order_id,'startsAt',t.starts_at,'expiresAt',t.expires_at);
end $$;

-- Only Publica consent can open a hosting order, and only with all gates on.
create or replace function public.studio_publica_sale_ready_v1(p_product text)
returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(public.studio_publica_finance_product_v1(p_product)
 and exists(select 1 from public.studio_publica_control_v1 where singleton and workspace_enabled and sales_enabled and finance_ready)
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready and delivery_ready and recovery_ready)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled and net_enabled and realization_enabled and pool_enabled and pool_maturity_days=7)
 and exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and enabled and inviter_bps=200 and maturity_days=7),false)
$$;
commit;
