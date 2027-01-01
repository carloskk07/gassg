-- Voluntary shifts. No automatic location permission, tariff, ride acceptance or payment.
create schema mobility_dispatch;
revoke all on schema mobility_dispatch from public,anon,authenticated,service_role;
grant usage on schema mobility_dispatch to authenticated;

create table mobility_dispatch.shifts (
 driver_id uuid primary key references auth.users(id) on delete cascade,
 listing_id uuid not null unique references public.discovery_listings(id) on delete cascade,
 service text not null check (service in ('moto','carro')),
 revision uuid not null default gen_random_uuid(),
 started_at timestamptz not null,
 until_at timestamptz not null,
 last_offer timestamptz,
 lat numeric(6,3), lon numeric(7,3),
 base_cents integer, km_cents integer, speed integer not null,
 check (until_at>started_at and until_at<=started_at+interval '15 minutes'),
 check ((lat is null)=(lon is null) and lat between -90 and 90 and lon between -180 and 180),
 check ((base_cents is null)=(km_cents is null) and base_cents between 0 and 100000 and km_cents between 0 and 100000 and base_cents+km_cents>0),
 check (speed between 5 and 100)
);
create index shifts_cleanup_idx on mobility_dispatch.shifts(until_at);
create table mobility_dispatch.matches (
 request_id uuid primary key references public.mobility_requests(id) on delete cascade,
 rider_id uuid not null references auth.users(id) on delete cascade,
 ticket uuid not null, speed integer not null,
 unique(rider_id,ticket)
);
create table mobility_dispatch.ratings (
 request_id uuid not null references public.mobility_requests(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 subject_id uuid not null references auth.users(id) on delete cascade,
 subject_role text not null check (subject_role in ('driver','rider')),
 stars smallint not null check(stars between 1 and 5),
 primary key(request_id,author_id), check(author_id<>subject_id)
);
create index ratings_subject_idx on mobility_dispatch.ratings(subject_id,subject_role);
alter table mobility_dispatch.shifts enable row level security;
alter table mobility_dispatch.matches enable row level security;
alter table mobility_dispatch.ratings enable row level security;
revoke all on all tables in schema mobility_dispatch from public,anon,authenticated,service_role;

-- Private, owner-executed only. Never expose a driver's coordinates or individual ratings.
create function mobility_dispatch.score(p_subject uuid,p_role text) returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$
 select case when count(distinct author_id)>=3 then
  jsonb_build_object('average',round(avg(stars),1),'count',count(*)) end
 from mobility_dispatch.ratings where subject_id=p_subject and subject_role=p_role
$$;
revoke all on function mobility_dispatch.score(uuid,text) from public,anon,authenticated,service_role;

create function mobility_dispatch.run(p_action text,p_args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $dispatch$
declare
 uid uuid:=auth.uid(); stamp timestamptz:=clock_timestamp();
 listing uuid; ride uuid; req public.mobility_requests%rowtype; shift_row mobility_dispatch.shifts%rowtype;
 mode text; city text; uf text; stars_in int; given int; subject uuid; subject_role_in text;
 lat_in numeric; lon_in numeric; base_in int; km_in int; speed_in int;
 title_in text; ticket_in uuid; rev uuid; response jsonb; info jsonb;
begin
 if uid is null or not public.discovery_verified_account() then
  raise exception 'MOBILITY_AUTH_REQUIRED' using errcode='42501';
 end if;
 if p_args is null or jsonb_typeof(p_args)<>'object' or octet_length(p_args::text)>4096 then
  raise exception 'MOBILITY_INVALID_FIELDS' using errcode='22023';
 end if;

 if p_action='state' then
  select jsonb_build_object(
   'cities',coalesce((select jsonb_agg(jsonb_build_object('city',city_key,'name',city_name,'uf',state_code)
    order by city_name,state_code) from public.discovery_vertical_cities where vertical='professionals' and enabled),'[]'::jsonb),
   'listings',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'mode',m.kind,'city',l.city_name,'uf',l.state_code)
    order by l.title,l.id) from public.discovery_listings l cross join (values('moto'),('carro')) m(kind)
    where l.owner_id=uid and l.vertical='professionals' and l.status='published'
      and public.mobility_driver_category_current(l.id,uid,m.kind)),'[]'::jsonb),
   'shift',(select jsonb_build_object('listing',s.listing_id,'mode',s.service,'until',s.until_at,
     'located',s.lat is not null,'base',s.base_cents,'km',s.km_cents,'speed',s.speed)
    from mobility_dispatch.shifts s where s.driver_id=uid and s.until_at>stamp
     and public.mobility_driver_category_current(s.listing_id,uid,s.service)),
   'push',exists(select 1 from public.mobility_push_rollout r where r.enabled)
    and exists(select 1 from public.merchant_push_keyring k where k.sender_enabled)
    and exists(select 1 from public.merchant_push_cron_config c where c.enabled)
  ) into response;
  if p_args->>'request' is not null then
   select * into req from public.mobility_requests r where r.id=(p_args->>'request')::uuid and uid in(r.rider_id,r.driver_id);
   if found then
    info:=jsonb_build_object('id',req.id,'given',(select a.stars from mobility_dispatch.ratings a
       where a.request_id=req.id and a.author_id=uid),
     'other',case when req.driver_id=uid then mobility_dispatch.score(req.rider_id,'rider')
      else mobility_dispatch.score(req.driver_id,'driver') end,
     'speed',(select m.speed from mobility_dispatch.matches m where m.request_id=req.id));
    response:=response||jsonb_build_object('trip',info);
   end if;
  end if;
  return response;
 end if;

 if p_action='rate' then
  stars_in:=(p_args->>'stars')::int;
  select * into req from public.mobility_requests r where r.id=(p_args->>'request')::uuid and r.status='completed'
    and uid in (r.driver_id,r.rider_id);
  if not found or stars_in is null or stars_in not between 1 and 5 then
   raise exception 'MOBILITY_RATING_UNAVAILABLE' using errcode='42501';
  end if;
  subject:=case when uid=req.driver_id then req.rider_id else req.driver_id end;
  subject_role_in:=case when uid=req.driver_id then 'rider' else 'driver' end;
  insert into mobility_dispatch.ratings(request_id,author_id,subject_id,subject_role,stars)
    values(req.id,uid,subject,subject_role_in,stars_in) on conflict do nothing;
  select a.stars into given from mobility_dispatch.ratings a where a.request_id=req.id and a.author_id=uid;
  return jsonb_build_object('given',given,'id',req.id);
 end if;

 if p_action='offline' then
  delete from mobility_dispatch.shifts where driver_id=uid;
  return jsonb_build_object('online',false);
 end if;
 if p_action is null or p_action not in ('online','preview','call') then
  raise exception 'MOBILITY_INVALID_ACTION' using errcode='22023';
 end if;
 mode:=p_args->>'mode';
 if mode is null or mode not in ('moto','carro') then raise exception 'MOBILITY_INVALID_MODE' using errcode='22023';end if;
 listing:=(p_args->>'listing')::uuid;
 lat_in:=round((p_args->>'lat')::numeric,3);
 lon_in:=round((p_args->>'lon')::numeric,3);
 if (lat_in is null)<>(lon_in is null) or lat_in not between -90 and 90 or lon_in not between -180 and 180 then
  raise exception 'MOBILITY_INVALID_POINT' using errcode='22023';
 end if;
 if p_action='online' then
  if listing is null or not public.mobility_driver_category_current(listing,uid,mode) then
   raise exception 'MOBILITY_INVALID_LISTING' using errcode='42501';
  end if;
  base_in:=(p_args->>'base')::int;km_in:=(p_args->>'km')::int;speed_in:=(p_args->>'speed')::int;
  insert into mobility_dispatch.shifts as s(driver_id,listing_id,service,started_at,until_at,lat,lon,base_cents,km_cents,speed)
   values(uid,listing,mode,stamp,stamp+interval '15 minutes',lat_in,lon_in,base_in,km_in,speed_in)
   on conflict(driver_id) do update set listing_id=excluded.listing_id,service=excluded.service,
    revision=excluded.revision,started_at=excluded.started_at,until_at=excluded.until_at,
    lat=excluded.lat,lon=excluded.lon,base_cents=excluded.base_cents,km_cents=excluded.km_cents,speed=excluded.speed;
  return jsonb_build_object('online',true,'until',stamp+interval '15 minutes');
 end if;

 uf:=p_args->>'uf';city:=p_args->>'city';
 if p_action='call' then
  ticket_in:=(p_args->>'ticket')::uuid;rev:=(p_args->>'revision')::uuid;
  if ticket_in is null or rev is null or listing is null then raise exception 'MOBILITY_INVALID_OFFER' using errcode='22023';end if;
  -- Use the same rider lock and ride engine as a direct request, including rate limits and push outbox.
  perform 1 from auth.users u where u.id=uid for update;
  select m.request_id into ride from mobility_dispatch.matches m where m.rider_id=uid and m.ticket=ticket_in;
  if found then return jsonb_build_object('id',ride,'repeat',true);end if;
  select * into shift_row from mobility_dispatch.shifts s where s.listing_id=listing and s.revision=rev
    and s.service=mode and s.driver_id<>uid for update skip locked;
  if not found then return jsonb_build_object('available',false);end if;
  stamp:=clock_timestamp();
  if shift_row.until_at<=stamp or not public.mobility_driver_category_current(listing,shift_row.driver_id,mode)
    or not exists(select 1 from public.discovery_listings l where l.id=listing and l.state_code=uf and l.city_key=city)
    or exists(select 1 from public.mobility_requests r where r.driver_id=shift_row.driver_id
      and r.status in('requested','accepted','en_route','arrived') and r.expires_at>stamp)
  then return jsonb_build_object('available',false);end if;
  ride:=public.mobility_create_request(listing,mode,p_args->>'origin',p_args->>'destination');
  insert into mobility_dispatch.matches(request_id,rider_id,ticket,speed) values(ride,uid,ticket_in,shift_row.speed);
  update mobility_dispatch.shifts set last_offer=stamp,revision=gen_random_uuid() where driver_id=shift_row.driver_id;
  return jsonb_build_object('id',ride,'repeat',false);
 end if;

 -- Ignore an old location after five minutes. Never return a location or exact distance.
 select s.* into shift_row from mobility_dispatch.shifts s
 join public.discovery_listings l on l.id=s.listing_id and l.owner_id=s.driver_id
 where s.service=mode and s.driver_id<>uid and s.until_at>stamp and l.state_code=uf and l.city_key=city
  and public.mobility_driver_category_current(s.listing_id,s.driver_id,mode)
  and not exists(select 1 from public.mobility_requests r where r.driver_id=s.driver_id
    and r.status in ('requested','accepted','en_route','arrived') and r.expires_at>stamp)
 order by case when lat_in is not null and s.lat is not null and s.started_at>stamp-interval '5 minutes'
    then power(s.lat-lat_in,2)+power((s.lon-lon_in)*cos(radians(lat_in::float8)),2) end asc nulls last,
    coalesce(s.last_offer,s.started_at),s.driver_id limit 1;
 if not found then return jsonb_build_object('available',false);end if;
 select l.title into title_in from public.discovery_listings l where l.id=shift_row.listing_id;
 return jsonb_build_object('available',true,'listing',shift_row.listing_id,'title',title_in,
  'revision',shift_row.revision,'until',least(shift_row.until_at,stamp+interval '1 minute'),
  'near',lat_in is not null and shift_row.lat is not null and shift_row.started_at>stamp-interval '5 minutes',
  'base',shift_row.base_cents,'km',shift_row.km_cents,'speed',shift_row.speed,
  'score',mobility_dispatch.score(shift_row.driver_id,'driver'));
end $dispatch$;
revoke all on function mobility_dispatch.run(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.run(text,jsonb) to authenticated;
create function public.mobility_dispatch_v1(p_action text,p_args jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog as $$
 select mobility_dispatch.run(p_action,p_args)
$$;
revoke all on function public.mobility_dispatch_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mobility_dispatch_v1(text,jsonb) to authenticated;
-- Cleanup is independent of tracking. Eligibility always checks the deadline, even if cron is delayed.
do $job$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('tamao-mobility-shift-expiry','*/5 * * * *',
    'delete from mobility_dispatch.shifts where until_at <= now(); update mobility_dispatch.shifts set lat=null,lon=null where lat is not null and started_at<=now()-interval ''5 minutes'';');
 end if;
end $job$;
