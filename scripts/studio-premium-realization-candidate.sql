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
