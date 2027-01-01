-- Dedicated ride notifications. The legacy 'enabled' column belongs to the
-- merchant worker and remains OFF. No permanent wake-up secret or idle polling.
alter table public.mobility_push_rollout
 add column direct_enabled boolean not null default false,
 add column wake_digest text,
 add column wake_until timestamptz,
 add column wake_check boolean not null default false,
 add column wake_request bigint,
 add column last_wake_at timestamptz,
 add constraint mobility_one_push_channel check (not (enabled and direct_enabled));
create index mobility_push_outbox_pending on public.mobility_push_outbox(expires_at)
 where state='pending';
grant usage on schema mobility_dispatch to service_role;

-- The only new information available to a signed-in driver is a boolean.
create function mobility_dispatch.push_ready() returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from public.mobility_push_rollout r
  join public.merchant_push_keyring k on k.id=r.id
  where r.id and r.direct_enabled and r.reviewed_at is not null and not r.enabled
   and k.enrollment_enabled and k.subject='https://tamao.com.br'
   and k.public_key ~ '^[A-Za-z0-9_-]{87}$')
$$;
revoke all on function mobility_dispatch.push_ready() from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.push_ready() to authenticated,service_role;

create or replace function public.mobility_dispatch_v1(p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$
 select mobility_dispatch.presence(p_action,p_args) ||
  case when p_action='state' and mobility_dispatch.push_ready()
   then '{"push":true}'::jsonb else '{}'::jsonb end
$$;
revoke all on function public.mobility_dispatch_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.mobility_dispatch_v1(text,jsonb) to authenticated;

create function public.mobility_push_channel() returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('enabled',mobility_dispatch.push_ready())
$$;
revoke all on function public.mobility_push_channel() from public,anon,authenticated,service_role;
grant execute on function public.mobility_push_channel() to service_role;

-- Re-check the dedicated switch in the same RPC that checks the lease, category,
-- city, session, ride status and the device's registration time before each send.
create function public.mobility_push_direct_allowed(p_delivery_id bigint,p_lease_token uuid)
returns boolean language sql volatile security invoker set search_path=pg_catalog as $$
 select mobility_dispatch.push_ready() and public.mobility_push_delivery_allowed(p_delivery_id,p_lease_token)
$$;
revoke all on function public.mobility_push_direct_allowed(bigint,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mobility_push_direct_allowed(bigint,uuid) to service_role;

-- Only wake for a live request and at least one consented device. Check both
-- waiting retries and abandoned leases. Terminal deliveries never restart.
create function mobility_dispatch.push_work(due_only boolean) returns boolean
language sql volatile security invoker set search_path=pg_catalog as $$
 select exists(
  select 1 from public.mobility_push_outbox o
  join public.mobility_requests r on r.id=o.request_id and r.driver_id=o.driver_id
  join public.mobility_push_subscriptions s on s.driver_id=o.driver_id and s.active
   and s.revoked_at is null and s.registered_at<=o.created_at
  join auth.sessions a on a.id=s.auth_session_id and a.user_id=s.driver_id
   and (a.not_after is null or a.not_after>statement_timestamp())
  left join public.mobility_push_deliveries d on d.outbox_id=o.id and d.subscription_id=s.id
  where o.state='pending' and o.expires_at>statement_timestamp() and r.status='requested'
   and r.expires_at>statement_timestamp()
   and public.mobility_driver_category_current(r.listing_id,r.driver_id,r.service)
   and (d.id is null or (d.attempts<5 and (
     (d.state in ('pending','retry') and (not due_only or d.next_attempt_at<=statement_timestamp()))
     or (d.state='leased' and (not due_only or d.leased_until<=statement_timestamp())))))
 )
$$;
revoke all on function mobility_dispatch.push_work(boolean) from public,anon,authenticated,service_role;

-- The network request contains only a single-use random challenge. The action
-- (readiness check or actual work) is chosen inside Postgres, never by HTTP.
create function mobility_dispatch.post_wake(nonce text) returns bigint
language sql volatile security invoker set search_path=pg_catalog as $$
 select net.http_post(
  url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/mobility-push-registration',
  headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Mobility-Wake',nonce),
  body:='{}'::jsonb,timeout_milliseconds:=30000)
$$;
revoke all on function mobility_dispatch.post_wake(text) from public,anon,authenticated,service_role;

-- A transaction lock on the single rollout row coalesces simultaneous calls.
-- pg_net starts sending only after commit. Backoff is in the existing queue.
create function mobility_dispatch.wake_push(check_only boolean default false) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $$
declare gate public.mobility_push_rollout%rowtype; nonce text; req bigint; job bigint;
begin
 select * into strict gate from public.mobility_push_rollout where id for update;
 if check_only is null then return false;end if;
 if not check_only then
  select jobid into job from cron.job where jobname='tamao-mobility-push-retry'
   and username=current_user and database=current_database()
   and command='select mobility_dispatch.wake_push(false)';
  if not mobility_dispatch.push_ready() or not mobility_dispatch.push_work(false) then
   if job is not null then perform cron.unschedule(job);end if;
   return false;
  end if;
  if job is null then
   perform cron.schedule('tamao-mobility-push-retry','15 seconds','select mobility_dispatch.wake_push(false)');
  end if;
  if not mobility_dispatch.push_work(true) then return false;end if;
 end if;
 if gate.wake_digest is not null and gate.wake_until>clock_timestamp() then return false;end if;
 nonce:=gen_random_uuid()::text;
 begin
  req:=mobility_dispatch.post_wake(nonce);
  update public.mobility_push_rollout set wake_request=req,wake_check=check_only,
   wake_digest=encode(sha256(convert_to(nonce,'UTF8')),'hex'),
   wake_until=clock_timestamp()+interval '25 seconds' where id;
 exception when others then
  -- Keep the retry job alive even if pg_net is temporarily unavailable.
  raise warning 'MOBILITY_PUSH_WAKE_UNAVAILABLE';
  return false;
 end;
 return true;
end $$;
revoke all on function mobility_dispatch.wake_push(boolean) from public,anon,authenticated,service_role;

create function mobility_dispatch.push_insert() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_relid='public.mobility_push_outbox'::regclass and tg_op='INSERT' and
    mobility_dispatch.push_ready() and exists(
     select 1 from public.mobility_push_subscriptions s where s.driver_id=new.driver_id
     and s.active and s.revoked_at is null and s.registered_at<=new.created_at) then
  perform mobility_dispatch.wake_push(false);
 end if;
 return new;
exception when others then
 -- Background notifications must not roll back the customer's request.
 raise warning 'MOBILITY_PUSH_WAKE_DEFERRED';
 return new;
end $$;
revoke all on function mobility_dispatch.push_insert() from public,anon,authenticated,service_role;
create trigger mobility_direct_push after insert on public.mobility_push_outbox
 for each row execute function mobility_dispatch.push_insert();

create function mobility_dispatch.consume_wake(p_digest text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare check_only boolean; credentials jsonb;
begin
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return '{}'::jsonb;end if;
 update public.mobility_push_rollout set wake_digest=null,wake_until=null,last_wake_at=clock_timestamp()
  where id and wake_digest=p_digest and wake_until>clock_timestamp()
   and (wake_check or (direct_enabled and not enabled and reviewed_at is not null))
  returning wake_check into check_only;
 if not found then return '{}'::jsonb;end if;
 select jsonb_build_object('publicKey',k.public_key,'privateKey',v.decrypted_secret,
   'subject',k.subject,'checkOnly',check_only) into credentials
 from public.merchant_push_keyring k join vault.decrypted_secrets v
  on v.name='tamao_merchant_vapid_private_v1_289'
 where k.id and k.enrollment_enabled and k.subject='https://tamao.com.br'
  and k.public_key ~ '^[A-Za-z0-9_-]{87}$' and v.decrypted_secret ~ '^[A-Za-z0-9_-]{43}$';
 return coalesce(credentials,'{"unavailable":true}'::jsonb);
end $$;
revoke all on function mobility_dispatch.consume_wake(text) from public,anon,authenticated,service_role;
grant execute on function mobility_dispatch.consume_wake(text) to service_role;
create function public.mobility_push_consume_wake(p_digest text) returns jsonb
language sql volatile security invoker set search_path=pg_catalog as $$
 select mobility_dispatch.consume_wake(p_digest)
$$;
revoke all on function public.mobility_push_consume_wake(text) from public,anon,authenticated,service_role;
grant execute on function public.mobility_push_consume_wake(text) to service_role;

-- Owner-only. Require a successful, recent no-delivery round trip before opening.
-- To close immediately use select mobility_dispatch.switch_push(false).
create function mobility_dispatch.switch_push(turn_on boolean) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from public.mobility_push_rollout where id for update;
 if turn_on and not exists(
  select 1 from public.mobility_push_rollout r join net._http_response h on h.id=r.wake_request
  where r.id and not r.enabled and r.wake_check and r.wake_digest is null
   and r.last_wake_at>clock_timestamp()-interval '10 minutes' and h.status_code=200
   and h.content::jsonb='{"ok":true,"check":true}'::jsonb
 ) then raise exception 'MOBILITY_PUSH_CHECK_REQUIRED';end if;
 update public.mobility_push_rollout set direct_enabled=turn_on,reviewed_at=clock_timestamp(),
  wake_digest=null,wake_until=null,wake_check=false where id;
 if not turn_on then perform mobility_dispatch.wake_push(false);end if;
 return mobility_dispatch.push_ready();
end $$;
revoke all on function mobility_dispatch.switch_push(boolean) from public,anon,authenticated,service_role;
