-- Candidate only; execute with reservation/claim schemas in disposable CI.
-- Accept the exact quote shown to an authenticated customer. No authority to charge.
create table public.studio_bundle_acceptance_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_intents_candidate_v1(id) on delete restrict,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 accepted_at timestamptz not null default clock_timestamp()
);
alter table public.studio_bundle_acceptance_candidate_v1 enable row level security;
revoke all on public.studio_bundle_acceptance_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert on public.studio_bundle_acceptance_candidate_v1 to service_role;
create function public.studio_bundle_accept_candidate_v1(p_reservation uuid,p_owner uuid,p_snapshot jsonb,p_accepted boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r record; a record;
begin
 if p_reservation is null or p_owner is null or p_accepted is distinct from true or p_snapshot is null then raise exception 'BUNDLE_ACCEPTANCE_INVALID'; end if;
 select id,owner_id,snapshot,created_at into r from public.studio_bundle_intents_candidate_v1 where id=p_reservation and owner_id=p_owner;
 if not found then raise exception 'BUNDLE_ACCEPTANCE_UNAVAILABLE'; end if;
 if r.snapshot is distinct from p_snapshot then raise exception 'BUNDLE_QUOTE_CHANGED'; end if;
 if r.snapshot->'passes' is distinct from 'true'::jsonb or r.snapshot->'chargeAllowed' is distinct from 'false'::jsonb or r.snapshot->'activationAuthorized' is distinct from 'false'::jsonb then raise exception 'BUNDLE_ACCEPTANCE_INVALID'; end if;
 select snapshot,accepted_at into a from public.studio_bundle_acceptance_candidate_v1 where reservation_id=p_reservation;
 if not found then
  if r.created_at+interval '24 hours'<=clock_timestamp()+interval '31 minutes' then raise exception 'BUNDLE_ACCEPTANCE_EXPIRED'; end if;
  insert into public.studio_bundle_acceptance_candidate_v1(reservation_id,snapshot) values(r.id,r.snapshot) on conflict(reservation_id) do nothing;
  select snapshot,accepted_at into a from public.studio_bundle_acceptance_candidate_v1 where reservation_id=p_reservation;
 end if;
 if not found or a.snapshot is distinct from r.snapshot then raise exception 'BUNDLE_ACCEPTANCE_INVALID'; end if;
 return jsonb_build_object('reservationId',r.id,'ownerId',r.owner_id,'accepted',true,'acceptedAt',a.accepted_at,'snapshot',a.snapshot);
end $$;
revoke all on function public.studio_bundle_accept_candidate_v1(uuid,uuid,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_accept_candidate_v1(uuid,uuid,jsonb,boolean) to service_role;
create function public.studio_bundle_acceptance_context_candidate_v1(p_reservation uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('reservationId',r.id,'ownerId',r.owner_id,'accepted',true,'acceptedAt',a.accepted_at,'snapshot',a.snapshot)
 from public.studio_bundle_intents_candidate_v1 r join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=r.id
 where r.id=p_reservation and r.owner_id=p_owner and r.snapshot=a.snapshot;
$$;
revoke all on function public.studio_bundle_acceptance_context_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_acceptance_context_candidate_v1(uuid,uuid) to service_role;
