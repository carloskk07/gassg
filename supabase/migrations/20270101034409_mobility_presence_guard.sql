-- Only a visible, connected driver can keep a shift alive. A pulse is not a new shift.
create index ratings_author_idx on mobility_dispatch.ratings(author_id);
revoke all on function mobility_dispatch.run(text,jsonb) from authenticated;
create function mobility_dispatch.presence(p_action text,p_args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $api$
declare
 actor uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); answer jsonb;
 deadline timestamptz; lease timestamptz; available jsonb;
begin
 if actor is null or not public.discovery_verified_account() then
  raise exception 'MOBILITY_AUTH_REQUIRED' using errcode='42501';
 end if;
 if p_action='pulse' then
  update mobility_dispatch.shifts s
   set until_at=least(s.started_at+interval '15 minutes',stamp+interval '90 seconds')
   where s.driver_id=actor and s.listing_id=(p_args->>'listing')::uuid and s.until_at>stamp
     and public.mobility_driver_category_current(s.listing_id,actor,s.service)
   returning s.until_at into lease;
  return jsonb_build_object('seenUntil',lease);
 end if;
 answer:=mobility_dispatch.run(p_action,p_args);
 if p_action='online' then
  update mobility_dispatch.shifts s set until_at=s.started_at+interval '90 seconds'
   where s.driver_id=actor returning s.until_at into lease;
  return answer||jsonb_build_object('seenUntil',lease);
 end if;
 if p_action='state' then
  if answer->'shift'->>'listing' is not null then
   select s.started_at+interval '15 minutes',s.until_at into deadline,lease
   from mobility_dispatch.shifts s where s.driver_id=actor and s.until_at>stamp
    and s.listing_id=(answer->'shift'->>'listing')::uuid;
   answer:=answer||jsonb_build_object('shift',case when lease is not null then
    (answer->'shift')||jsonb_build_object('until',deadline,'seenUntil',lease) end);
  end if;
  select coalesce(jsonb_agg(distinct jsonb_build_object('city',l.city_key,'uf',l.state_code,'mode',s.service)),'[]'::jsonb)
  into available from mobility_dispatch.shifts s join public.discovery_listings l on l.id=s.listing_id
  where s.driver_id<>actor and s.until_at>stamp
   and public.mobility_driver_category_current(s.listing_id,s.driver_id,s.service)
   and not exists(select 1 from public.mobility_requests r where r.driver_id=s.driver_id
    and r.status in ('requested','accepted','en_route','arrived') and r.expires_at>stamp);
  answer:=answer||jsonb_build_object('available',available);
 end if;
 return answer;
end $api$;
revoke all on function mobility_dispatch.presence(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.presence(text,jsonb) to authenticated;
create or replace function public.mobility_dispatch_v1(p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog as $$
 select mobility_dispatch.presence(p_action,p_args)
$$;
revoke all on function public.mobility_dispatch_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mobility_dispatch_v1(text,jsonb) to authenticated;
