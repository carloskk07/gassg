-- A missing HTTP response is not proof that a request failed. Resolve only
-- this rider's own random ticket. No address, GPS, endpoint or driver details.
create function mobility_dispatch.find_call(p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog as $lookup$
declare
 actor uuid:=auth.uid(); ride uuid; ticket_in uuid; listing_in uuid; mode_in text;
begin
 if actor is null or not public.discovery_verified_account() then
  raise exception 'MOBILITY_AUTH_REQUIRED' using errcode='42501';
 end if;
 if p_args is null or jsonb_typeof(p_args)<>'object' or octet_length(p_args::text)>512
    or p_args-array['ticket','listing','mode']<>'{}'::jsonb then
  raise exception 'MOBILITY_INVALID_FIELDS' using errcode='22023';
 end if;
 ticket_in:=(p_args->>'ticket')::uuid;
 listing_in:=(p_args->>'listing')::uuid;
 mode_in:=p_args->>'mode';
 if ticket_in is null or listing_in is null or mode_in is null or mode_in not in ('moto','carro') then
  raise exception 'MOBILITY_INVALID_FIELDS' using errcode='22023';
 end if;
 -- call takes FOR UPDATE on this same account before checking or storing the
 -- ticket. Wait for a concurrent submit, then read with a fresh snapshot.
 perform 1 from auth.users u where u.id=actor for key share;
 if not found then raise exception 'MOBILITY_AUTH_REQUIRED' using errcode='42501';end if;
 select r.id into ride from mobility_dispatch.matches m
 join public.mobility_requests r on r.id=m.request_id and r.rider_id=m.rider_id
 where m.rider_id=actor and m.ticket=ticket_in and r.listing_id=listing_in and r.service=mode_in;
 if not found then return '{"found":false}'::jsonb;end if;
 return jsonb_build_object('found',true,'id',ride);
end $lookup$;
revoke all on function mobility_dispatch.find_call(jsonb) from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.find_call(jsonb) to authenticated;

create or replace function public.mobility_dispatch_v1(p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$
 select case when p_action='lookup' then mobility_dispatch.find_call(p_args)
 else mobility_dispatch.presence(p_action,p_args) ||
  case when p_action='state' and mobility_dispatch.push_ready()
   then '{"push":true}'::jsonb else '{}'::jsonb end
 end
$$;
revoke all on function public.mobility_dispatch_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mobility_dispatch_v1(text,jsonb) to authenticated;
