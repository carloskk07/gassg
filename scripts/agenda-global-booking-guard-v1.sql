-- Serialize global customer booking count and idempotent request across all pages.
-- Existing page/day lock remains; acquire customer lock first in both entrypoints.
BEGIN;
CREATE OR REPLACE FUNCTION public.agenda_book_slot(p_service_id uuid, p_starts_at timestamp with time zone, p_name text, p_phone text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
 v_user uuid:=(select auth.uid());
 v_page public.agenda_pages%rowtype;
 v_service public.agenda_services%rowtype;
 v_hours public.agenda_hours%rowtype;
 v_local timestamp;
 v_day date;
 v_end timestamptz;
 v_existing public.agenda_appointments%rowtype;
 v_id uuid;
begin
 if v_user is null or not public.discovery_verified_account()
    or p_request_id is null then
   raise exception 'AGENDA_VERIFIED_LOGIN_REQUIRED' using errcode='42501';
 end if;
 if length(btrim(coalesce(p_name,''))) not between 2 and 90
   or (nullif(btrim(coalesce(p_phone,'')),'') is not null
       and p_phone !~ '^\+?[0-9 ()-]{8,25}$') then
   raise exception 'AGENDA_CONTACT_INVALID' using errcode='22023';
 end if;
 -- Same user may book multiple establishments concurrently; enforce one global cap.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('agenda-customer-booking:'||v_user::text,0));
 select * into v_existing from public.agenda_appointments
  where customer_id=v_user and request_id=p_request_id;
 if found then
   return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
    'starts_at',v_existing.starts_at);
 end if;
 select * into v_service from public.agenda_services
  where id=p_service_id and active for share;
 if not found then raise exception 'AGENDA_SERVICE_UNAVAILABLE' using errcode='22023';end if;
 select * into v_page from public.agenda_pages
  where id=v_service.page_id and published for share;
 if not found or v_page.owner_id=v_user then
   raise exception 'AGENDA_PAGE_UNAVAILABLE' using errcode='22023';
 end if;
 v_local:=p_starts_at at time zone 'America/Sao_Paulo';
 v_day:=v_local::date;
 if p_starts_at<=now()+interval '60 minutes'
   or v_day>((now() at time zone 'America/Sao_Paulo')::date+30)
   or extract(minute from v_local)::int%30<>0
   or extract(second from v_local)<>0 then
   raise exception 'AGENDA_INVALID_TIME' using errcode='22023';
 end if;
 -- Both selected slots and actual writes use the same lock namespace.
 perform pg_advisory_xact_lock(hashtext(v_page.id::text||':'||v_day::text));
 select * into v_existing from public.agenda_appointments
   where customer_id=v_user and request_id=p_request_id;
 if found then
   return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
      'starts_at',v_existing.starts_at);
 end if;
 select * into v_hours from public.agenda_hours
  where page_id=v_page.id and weekday=extract(dow from v_local)::int;
 if not found or extract(hour from v_local)::int*60+extract(minute from v_local)::int<v_hours.opens_min
  or extract(hour from v_local)::int*60+extract(minute from v_local)::int+v_service.duration_min>v_hours.closes_min
 then raise exception 'AGENDA_OUTSIDE_WORKING_HOURS' using errcode='22023';end if;
 v_end:=p_starts_at+make_interval(mins=>v_service.duration_min);
 if exists(select 1 from public.agenda_appointments a
   where a.page_id=v_page.id and a.status='confirmed'
     and a.starts_at<v_end and a.ends_at>p_starts_at) then
   raise exception 'AGENDA_SLOT_ALREADY_TAKEN' using errcode='23505';
 end if;
 if (select count(*) from public.agenda_appointments a
   where a.customer_id=v_user and a.status='confirmed' and a.starts_at>now())>=8
 then raise exception 'AGENDA_BOOKING_LIMIT' using errcode='22023';end if;
 insert into public.agenda_appointments
  (page_id,service_id,owner_id,customer_id,request_id,customer_name,customer_phone,starts_at,ends_at)
 values(v_page.id,v_service.id,v_page.owner_id,v_user,p_request_id,btrim(p_name),
   nullif(btrim(coalesce(p_phone,'')),''),p_starts_at,v_end)
 returning id into v_id;
 return jsonb_build_object('id',v_id,'status','confirmed','starts_at',p_starts_at);
end $function$;
REVOKE ALL ON FUNCTION public.agenda_book_slot(uuid,timestamp with time zone,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.agenda_book_slot(uuid,timestamp with time zone,text,text,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.agenda_book_staff_slot(p_service_id uuid, p_starts_at timestamp with time zone, p_name text, p_phone text, p_request_id uuid, p_staff_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
 v_user uuid:=(select auth.uid());
 v_page public.agenda_pages%rowtype;
 v_service public.agenda_services%rowtype;
 v_hours public.agenda_hours%rowtype;
 v_local timestamp;v_day date;v_end timestamptz;
 v_existing public.agenda_appointments%rowtype;v_id uuid;
begin
 if v_user is null or not public.discovery_verified_account() or p_request_id is null
 then raise exception 'AGENDA_VERIFIED_LOGIN_REQUIRED' using errcode='42501';end if;
 if length(btrim(coalesce(p_name,''))) not between 2 and 90
 or (nullif(btrim(coalesce(p_phone,'')),'') is not null
  and p_phone !~ '^\+?[0-9 ()-]{8,25}$')
 then raise exception 'AGENDA_CONTACT_INVALID' using errcode='22023';end if;
 -- Same user may book multiple establishments concurrently; enforce one global cap.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('agenda-customer-booking:'||v_user::text,0));
 select * into v_existing from public.agenda_appointments
 where customer_id=v_user and request_id=p_request_id;
 if found then return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
  'starts_at',v_existing.starts_at);end if;
 select * into v_service from public.agenda_services where id=p_service_id and active for share;
 if not found then raise exception 'AGENDA_SERVICE_UNAVAILABLE' using errcode='22023';end if;
 select * into v_page from public.agenda_pages where id=v_service.page_id and published for share;
 if not found or v_page.owner_id=v_user
 then raise exception 'AGENDA_PAGE_UNAVAILABLE' using errcode='22023';end if;
 v_local:=p_starts_at at time zone 'America/Sao_Paulo';v_day:=v_local::date;
 if p_starts_at<=now()+interval '60 minutes'
  or v_day>((now() at time zone 'America/Sao_Paulo')::date+30)
  or extract(minute from v_local)::integer%30<>0
  or extract(second from v_local)<>0
 then raise exception 'AGENDA_INVALID_TIME' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtext(v_page.id::text||':'||v_day::text));
 select * into v_existing from public.agenda_appointments
 where customer_id=v_user and request_id=p_request_id;
 if found then return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
  'starts_at',v_existing.starts_at);end if;
 if p_staff_id is null and exists(
  select 1 from public.agenda_staff where page_id=v_page.id and active)
 then raise exception 'AGENDA_STAFF_SELECTION_REQUIRED' using errcode='22023';end if;
 if p_staff_id is not null and not exists(
  select 1 from public.agenda_staff where id=p_staff_id and page_id=v_page.id and active)
 then raise exception 'AGENDA_STAFF_UNAVAILABLE' using errcode='22023';end if;
 select * into v_hours from public.agenda_hours
 where page_id=v_page.id and weekday=extract(dow from v_local)::int;
 if not found
 or extract(hour from v_local)::int*60+extract(minute from v_local)::int<v_hours.opens_min
 or extract(hour from v_local)::int*60+extract(minute from v_local)::int+
  v_service.duration_min>v_hours.closes_min
 then raise exception 'AGENDA_OUTSIDE_WORKING_HOURS' using errcode='22023';end if;
 if exists(select 1 from public.agenda_closed_days where page_id=v_page.id and day=v_day)
 then raise exception 'AGENDA_DAY_CLOSED' using errcode='22023';end if;
 v_end:=p_starts_at+make_interval(mins=>v_service.duration_min);
 if exists(select 1 from public.agenda_appointments a
  where a.page_id=v_page.id and a.status='confirmed'
   and (a.staff_id IS NULL or p_staff_id IS NULL or a.staff_id=p_staff_id)
   and a.starts_at<v_end and a.ends_at>p_starts_at)
 then raise exception 'AGENDA_SLOT_ALREADY_TAKEN' using errcode='23505';end if;
 if (select count(*) from public.agenda_appointments a
  where a.customer_id=v_user and a.status='confirmed' and a.starts_at>now())>=8
 then raise exception 'AGENDA_BOOKING_LIMIT' using errcode='22023';end if;
 insert into public.agenda_appointments(
  page_id,service_id,owner_id,customer_id,request_id,
  customer_name,customer_phone,starts_at,ends_at,staff_id
 ) values(v_page.id,v_service.id,v_page.owner_id,v_user,p_request_id,
  btrim(p_name),nullif(btrim(coalesce(p_phone,'')),''),p_starts_at,v_end,p_staff_id)
 returning id into v_id;
 return jsonb_build_object('id',v_id,'status','confirmed','starts_at',p_starts_at);
end $function$;
REVOKE ALL ON FUNCTION public.agenda_book_staff_slot(uuid,timestamp with time zone,text,text,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.agenda_book_staff_slot(uuid,timestamp with time zone,text,text,uuid,uuid) TO authenticated,service_role;
COMMIT;
