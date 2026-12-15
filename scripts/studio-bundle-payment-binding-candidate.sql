-- Candidate only; after reservation, acceptance and claim. No grant, posting or money movement.
-- A durable observation is not proof of released net; fresh adverse checks
-- remain mandatory for any future delivery or financial realization.
create table public.studio_bundle_payment_binding_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_pix_claim_candidate_v1(reservation_id) on delete restrict,
 provider_payment_id text not null unique check(provider_payment_id ~ '^[1-9][0-9]{4,19}$'),
 paid_at timestamptz not null,
 observed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 check(paid_at<=observed_at)
);
alter table public.studio_bundle_payment_binding_candidate_v1 enable row level security;
revoke all on public.studio_bundle_payment_binding_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert on public.studio_bundle_payment_binding_candidate_v1 to service_role;
-- Permanent conservative hold, never an automatic refund or release of money.
-- A subsequent approved response cannot silently erase a recorded adverse event.
create table public.studio_bundle_payment_hold_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_payment_binding_candidate_v1(reservation_id) on delete restrict,
 reason text not null check(reason in ('refund','dispute','provider_adverse')),
 observed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp()
);
alter table public.studio_bundle_payment_hold_candidate_v1 enable row level security;
revoke all on public.studio_bundle_payment_hold_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert on public.studio_bundle_payment_hold_candidate_v1 to service_role;
create function public.studio_bundle_hold_payment_candidate_v1(p_reservation uuid,p_owner uuid,p_payment text,p_reference text,p_seller text,p_gross integer,p_reason text,p_observed timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
begin
 if p_reservation is null or p_owner is null or p_payment is null or p_reason is null or p_reason not in ('refund','dispute','provider_adverse')
 or p_observed is null or p_observed>clock_timestamp() or p_observed<clock_timestamp()-interval '2 minutes' then return 'review';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('studio-bundle:'||p_reservation::text,0));
 if not exists(select 1 from public.studio_bundle_payment_binding_candidate_v1 b
 join public.studio_bundle_intents_candidate_v1 r on r.id=b.reservation_id
 join public.studio_bundle_pix_claim_candidate_v1 c on c.reservation_id=r.id
 where r.id=p_reservation and r.owner_id=p_owner and b.provider_payment_id=p_payment and c.reference=p_reference and c.seller_id=p_seller and c.gross_cents=p_gross and p_observed>=b.paid_at) then return 'review';end if;
 insert into public.studio_bundle_payment_hold_candidate_v1(reservation_id,reason,observed_at) values(p_reservation,p_reason,p_observed) on conflict(reservation_id) do nothing;
 return 'held';
end $$;
revoke all on function public.studio_bundle_hold_payment_candidate_v1(uuid,uuid,text,text,text,integer,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_hold_payment_candidate_v1(uuid,uuid,text,text,text,integer,text,timestamptz) to service_role;
create function public.studio_bundle_bind_payment_candidate_v1(p_reservation uuid,p_owner uuid,p_payment text,p_reference text,p_seller text,p_gross integer,p_paid timestamptz,p_observed timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
declare c record; b record; inserted uuid;
begin
 if p_reservation is null or p_owner is null or p_payment is null or p_payment !~ '^[1-9][0-9]{4,19}$' or p_paid is null or p_observed is null or p_paid>p_observed or p_observed>clock_timestamp() then return 'review';end if;
 select cl.*,r.owner_id into c from public.studio_bundle_pix_claim_candidate_v1 cl
 join public.studio_bundle_intents_candidate_v1 r on r.id=cl.reservation_id
 join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=r.id and a.snapshot=r.snapshot
 where cl.reservation_id=p_reservation and r.owner_id=p_owner;
 if not found or c.reference is distinct from p_reference or c.seller_id is distinct from p_seller or c.gross_cents is distinct from p_gross or p_paid<c.claimed_at then return 'review';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('studio-bundle:'||p_reservation::text,0));
 if exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 where reservation_id=p_reservation) then return 'held';end if;
 insert into public.studio_bundle_payment_binding_candidate_v1(reservation_id,provider_payment_id,paid_at,observed_at)
 values(p_reservation,p_payment,p_paid,p_observed) on conflict do nothing returning reservation_id into inserted;
 if inserted is not null then return 'bound';end if;
 select * into b from public.studio_bundle_payment_binding_candidate_v1 where reservation_id=p_reservation;
 if found and b.provider_payment_id=p_payment and b.paid_at=p_paid then return 'replayed';end if;
 return 'review';
end $$;
revoke all on function public.studio_bundle_bind_payment_candidate_v1(uuid,uuid,text,text,text,integer,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_bind_payment_candidate_v1(uuid,uuid,text,text,text,integer,timestamptz,timestamptz) to service_role;
-- Preserve existing owner-scoped context, now including the bound ID.
create or replace function public.studio_bundle_pix_context_candidate_v1(p_reservation uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('reservationId',r.id,'ownerId',r.owner_id,'reference',c.reference,
 'currency','BRL','grossCents',c.gross_cents,'sellerId',c.seller_id,
 'createdAt',r.created_at,'claimedAt',c.claimed_at,'expiresAt',c.expires_at,'providerPaymentId',b.provider_payment_id)
 from public.studio_bundle_intents_candidate_v1 r
 join public.studio_bundle_pix_claim_candidate_v1 c on c.reservation_id=r.id
 left join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=r.id
 where r.id=p_reservation and r.owner_id=p_owner;
$$;
-- Internal receipt for a future released-net check, never for the browser.
create function public.studio_bundle_receipt_context_candidate_v1(p_reservation uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('kind','studio_bundle','resource_id',r.id,'owner_id',r.owner_id,
 'gross_cents',c.gross_cents,'external_reference',c.reference,'provider_order_id',null,
 'provider_payment_id',b.provider_payment_id,'paid_at',b.paid_at,'observation_only',true,'held',exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=r.id))
 from public.studio_bundle_intents_candidate_v1 r
 join public.studio_bundle_pix_claim_candidate_v1 c on c.reservation_id=r.id
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=r.id
 where r.id=p_reservation and r.owner_id=p_owner;
$$;
revoke all on function public.studio_bundle_receipt_context_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_receipt_context_candidate_v1(uuid,uuid) to service_role;
