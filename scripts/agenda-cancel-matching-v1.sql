-- Additive deployment. Old clients keep their original endpoint.
set local lock_timeout='5s';
create schema if not exists tamao_internal;

-- Clients can read their appointments but cannot lock rows directly. Hold
-- this lock through the existing cancellation, including its terminal-state
-- checks. A move back to the same time still changes the revision.
create function tamao_internal.agenda_cancel_matching_booking_v1(
 p_appointment_id uuid, p_expected_starts_at timestamptz,
 p_expected_ends_at timestamptz, p_expected_reschedule_count integer
) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog
as $guard$
declare
 actor uuid:=(select auth.uid());
 slot record;
begin
 if actor is null or not coalesce(public.discovery_verified_account(),false)
 then raise exception 'AGENDA_NOT_ALLOWED' using errcode='42501';end if;
 select a.starts_at,a.ends_at,a.reschedule_count into slot
 from public.agenda_appointments a
 where a.id=p_appointment_id and (a.customer_id=actor or a.owner_id=actor)
 for update;
 if not found then raise exception 'AGENDA_NOT_ALLOWED' using errcode='42501';end if;
 if p_expected_reschedule_count is null
    or slot.starts_at is distinct from p_expected_starts_at
    or slot.ends_at is distinct from p_expected_ends_at
    or slot.reschedule_count is distinct from p_expected_reschedule_count
 then raise exception 'AGENDA_BOOKING_CHANGED' using errcode='22023';end if;
 return public.agenda_cancel_booking(p_appointment_id);
end;
$guard$;
revoke all on function tamao_internal.agenda_cancel_matching_booking_v1(uuid,timestamptz,timestamptz,integer) from public,anon,authenticated,service_role;
grant execute on function tamao_internal.agenda_cancel_matching_booking_v1(uuid,timestamptz,timestamptz,integer) to authenticated;

-- Bind the helper here, without opening the internal schema to the Data API.
create function public.agenda_cancel_matching_booking(
 p_appointment_id uuid, p_expected_starts_at timestamptz,
 p_expected_ends_at timestamptz, p_expected_reschedule_count integer
) returns boolean
language sql volatile security invoker set search_path=pg_catalog
begin atomic
 select tamao_internal.agenda_cancel_matching_booking_v1(
  p_appointment_id,p_expected_starts_at,p_expected_ends_at,p_expected_reschedule_count);
end;
revoke all on function public.agenda_cancel_matching_booking(uuid,timestamptz,timestamptz,integer) from public,anon,authenticated,service_role;
grant execute on function public.agenda_cancel_matching_booking(uuid,timestamptz,timestamptz,integer) to authenticated;
notify pgrst,'reload schema';
