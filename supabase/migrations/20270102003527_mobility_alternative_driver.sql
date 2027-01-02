-- A rider can ask for another professional after a rejection or expiry.
-- The original trip supplies the route and category. No location is reused.
-- The first action only reads availability. Only a separate confirmation
-- enters the existing serialized, rate-limited and idempotent request path.
create function mobility_dispatch.alternative(p_action text,p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog as $alternative$
declare
 actor uuid:=auth.uid(); prior public.mobility_requests%rowtype;
 candidate mobility_dispatch.shifts%rowtype; area text; uf text; city_label text;
 request_key uuid; target uuid; revision_in uuid; ticket_in uuid; existing uuid;
 stamp timestamptz:=clock_timestamp(); label text;
begin
 if actor is null or not public.discovery_verified_account() then
  raise exception 'MOBILITY_AUTH_REQUIRED' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('next_preview','next_call') or
    p_args is null or jsonb_typeof(p_args)<>'object' or octet_length(p_args::text)>1024 or
    (p_action='next_preview' and p_args-'request'<>'{}'::jsonb) or
    p_args-array['request','listing','revision','ticket','mode','city','uf']<>'{}'::jsonb then
  raise exception 'MOBILITY_INVALID_FIELDS' using errcode='22023';
 end if;
 request_key:=(p_args->>'request')::uuid;
 select * into prior from public.mobility_requests r
 where r.id=request_key and r.rider_id=actor and r.created_at>stamp-interval '7 days'
  and (r.status in ('rejected','expired') or
       (r.status='requested' and r.expires_at<=stamp));
 if not found then raise exception 'MOBILITY_ALTERNATIVE_UNAVAILABLE' using errcode='42501';end if;

 if p_action='next_call' then
  target:=(p_args->>'listing')::uuid;revision_in:=(p_args->>'revision')::uuid;
  ticket_in:=(p_args->>'ticket')::uuid;
  if target is null or revision_in is null or ticket_in is null or
    p_args->>'mode' is distinct from prior.service or p_args->>'city' is null or p_args->>'uf' is null then
   raise exception 'MOBILITY_INVALID_OFFER' using errcode='22023';
  end if;
  perform 1 from auth.users where id=actor for update;
  stamp:=clock_timestamp();
  -- Recover this same confirmation even if the new driver is now busy.
  select m.request_id into existing from mobility_dispatch.matches m where m.rider_id=actor and m.ticket=ticket_in;
  if found then
   if not exists(select from public.mobility_requests r where r.id=existing and r.rider_id=actor
     and r.listing_id=target and r.driver_id<>prior.driver_id and r.service=prior.service
     and r.origin_area=prior.origin_area and r.destination_area=prior.destination_area)
   then raise exception 'MOBILITY_INVALID_OFFER' using errcode='22023';end if;
   return jsonb_build_object('id',existing,'repeat',true);
  end if;
 end if;
 if exists(select from public.mobility_requests r where r.rider_id=actor
   and r.status in ('requested','accepted','en_route','arrived') and r.expires_at>stamp)
 then raise exception 'MOBILITY_ACTIVE_REQUEST_EXISTS' using errcode='23505';end if;
 select l.city_key,l.state_code,c.city_name into area,uf,city_label
 from public.discovery_listings l join public.discovery_vertical_cities c
  on c.vertical='professionals' and c.state_code=l.state_code and c.city_key=l.city_key and c.enabled
 where l.id=prior.listing_id and l.owner_id=prior.driver_id and l.vertical='professionals';
 if not found or (p_action='next_call' and
   (p_args->>'city' is distinct from area or p_args->>'uf' is distinct from uf))
 then return jsonb_build_object('available',false);end if;

 -- Compare owner IDs, not listing IDs. Switching listings cannot qualify
 -- the same driver again. No GPS or previous fare affects a new preview.
 select s.* into candidate from mobility_dispatch.shifts s
 join public.discovery_listings l on l.id=s.listing_id and l.owner_id=s.driver_id
 where s.service=prior.service and s.driver_id not in (actor,prior.driver_id)
  and s.until_at>stamp and l.state_code=uf and l.city_key=area
  and (p_action='next_preview' or (s.listing_id=target and s.revision=revision_in))
  and public.mobility_driver_category_current(s.listing_id,s.driver_id,s.service)
  and not exists(select from public.mobility_requests r where r.driver_id=s.driver_id
    and r.status in ('requested','accepted','en_route','arrived') and r.expires_at>stamp)
 order by coalesce(s.last_offer,s.started_at),s.driver_id limit 1;
 if not found then return jsonb_build_object('available',false);end if;
 if p_action='next_call' then
  return mobility_dispatch.run('call',jsonb_build_object('listing',target,'revision',revision_in,
   'ticket',ticket_in,'mode',prior.service,'city',area,'uf',uf,
   'origin',prior.origin_area,'destination',prior.destination_area));
 end if;
 select l.title into label from public.discovery_listings l where l.id=candidate.listing_id;
 return jsonb_build_object('available',true,'listing',candidate.listing_id,
  'revision',candidate.revision,'until',least(candidate.until_at,stamp+interval '1 minute'),
  'mode',prior.service,'city',area,'uf',uf,'cityName',city_label,
  'title',label,'base',candidate.base_cents,'km',candidate.km_cents,
  'score',mobility_dispatch.score(candidate.driver_id,'driver'));
end $alternative$;
revoke all on function mobility_dispatch.alternative(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.alternative(text,jsonb) to authenticated;

create or replace function public.mobility_dispatch_v1(p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$
 select case when p_action='lookup' then mobility_dispatch.find_call(p_args)
 when p_action in ('next_preview','next_call') then mobility_dispatch.alternative(p_action,p_args)
 else mobility_dispatch.presence(p_action,p_args) ||
  case when p_action='state' and mobility_dispatch.push_ready()
   then '{"push":true}'::jsonb else '{}'::jsonb end
 end
$$;
revoke all on function public.mobility_dispatch_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mobility_dispatch_v1(text,jsonb) to authenticated;
