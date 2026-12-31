-- Install atomically. No change to bookings, waiting rows, table grants or RLS.
set local lock_timeout='5s';
create schema if not exists tamao_internal;

-- Only this private projection may read the related owner tables. The actor
-- comes from the verified session, never from a parameter. A hidden page or
-- inactive option cannot expose its current private title through an old request.
create function tamao_internal.agenda_my_waitlist_v1()
returns table (
 id uuid, customer_id uuid, page_id uuid, service_id uuid, staff_id uuid,
 day date, created_at timestamptz, status text, page_title text, city text,
 service_title text, staff_title text, slug text, can_book boolean
)
language sql stable security definer set search_path = pg_catalog
as $projection$
 select w.id, w.customer_id, w.page_id, w.service_id, w.staff_id,
        w.day, w.created_at, w.status, p.title, p.city, s.title, t.name, p.slug,
        p.id is not null and s.id is not null and
        (case when w.staff_id is not null then t.id is not null
              else not exists (
               select 1 from public.agenda_staff a where a.page_id=p.id and a.active
              ) end)
 from public.agenda_waitlist w
 left join public.agenda_pages p on p.id=w.page_id and p.owner_id=w.owner_id and p.published
 left join public.agenda_services s on s.page_id=p.id and s.id=w.service_id
      and s.owner_id=w.owner_id and s.active
 left join public.agenda_staff t on t.page_id=p.id and t.id=w.staff_id
      and t.owner_id=w.owner_id and t.active
 where w.customer_id=(select auth.uid())
   and (select public.discovery_verified_account())
   and w.status='waiting' and w.day >= (now() at time zone 'America/Sao_Paulo')::date
 order by w.day, w.created_at, w.id
 limit 12
$projection$;
revoke all on function tamao_internal.agenda_my_waitlist_v1() from public, anon, authenticated, service_role;
grant execute on function tamao_internal.agenda_my_waitlist_v1() to authenticated;

-- Bind the private helper at definition time. No USAGE grant on the internal
-- schema, no owner rights on the public API and no arbitrary account selector.
create function public.agenda_my_waitlist()
returns table (
 id uuid, customer_id uuid, page_id uuid, service_id uuid, staff_id uuid,
 day date, created_at timestamptz, status text, page_title text, city text,
 service_title text, staff_title text, slug text, can_book boolean
)
language sql stable security invoker set search_path = pg_catalog
begin atomic
 select q.* from tamao_internal.agenda_my_waitlist_v1() q
 where q.customer_id=(select auth.uid())
 order by q.day, q.created_at, q.id;
end;
revoke all on function public.agenda_my_waitlist() from public, anon, authenticated, service_role;
grant execute on function public.agenda_my_waitlist() to authenticated;

notify pgrst,'reload schema';
