-- Candidate, after recovery. This creates no schedule and enables no flag.
-- A dispatch ticket can only start one bounded batch. A queued HTTP request
-- never contains the financial cron password, a server key or an owner ID.
begin;
create table public.studio_publica_dispatch_v1(
 singleton boolean primary key default true check(singleton),
 ticket_sha text check(ticket_sha ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz,
 last_sent_at timestamptz,
 last_used_at timestamptz,
 check((ticket_sha is null)=(expires_at is null))
);
alter table public.studio_publica_dispatch_v1 enable row level security;
revoke all on public.studio_publica_dispatch_v1 from public,anon,authenticated,service_role;
insert into public.studio_publica_dispatch_v1 default values;

create function public.studio_publica_dispatch_tick_v1()
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare v_now timestamptz:=clock_timestamp(); v_ticket text; v_id bigint;
begin
 if not exists(select 1 from public.studio_publica_control_v1 where singleton and recovery_enabled) then return false;end if;
 -- With no claims due, probe only often enough to keep readiness up to date.
 if exists(select 1 from public.studio_publica_control_v1 where singleton and recovery_checked_at>v_now-interval '4 minutes')
 and not exists(select 1 from public.studio_publica_recovery_v1 q
  left join public.studio_premium_receipts_candidate_v1 r on r.order_id=q.order_id
  where q.next_at<=v_now and (q.lease_until is null or q.lease_until<=v_now) and coalesce(r.state,'absent')<>'revoked')
 and not exists(select 1 from public.studio_publica_bindings_v1 b
  join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
  left join public.studio_publica_recovery_v1 q on q.order_id=b.order_id
  left join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
  where q.order_id is null and coalesce(r.state,'absent')<>'revoked') then return false;end if;
 perform 1 from public.studio_publica_dispatch_v1 where singleton and (last_sent_at is null or last_sent_at<=v_now-interval '50 seconds')
 and (expires_at is null or expires_at<=v_now) for update skip locked;
 if not found then return false;end if;
 v_ticket:=encode(extensions.gen_random_bytes(32),'hex');
 update public.studio_publica_dispatch_v1 set ticket_sha=encode(sha256(convert_to(v_ticket,'UTF8')),'hex'),
  expires_at=v_now+interval '45 seconds', last_sent_at=v_now where singleton;
 v_id:=net.http_post(url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publica-recovery',
  headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Publica-Ticket',v_ticket),
  body:='{}'::jsonb,timeout_milliseconds:=75000);
 if v_id is null then raise exception 'PUBLICA_DISPATCH_FAILED';end if;
 return true;
end $$;

create function public.studio_publica_dispatch_consume_v1(p_ticket_sha text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 if p_ticket_sha is null or p_ticket_sha !~ '^[0-9a-f]{64}$' then return false;end if;
 update public.studio_publica_dispatch_v1 set ticket_sha=null,expires_at=null,last_used_at=clock_timestamp()
 where singleton and ticket_sha=p_ticket_sha and expires_at>clock_timestamp()
 and exists(select 1 from public.studio_publica_control_v1 where singleton and recovery_enabled);
 return found;
end $$;
revoke all on function public.studio_publica_dispatch_tick_v1(),public.studio_publica_dispatch_consume_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_dispatch_consume_v1(text) to service_role;
commit;
