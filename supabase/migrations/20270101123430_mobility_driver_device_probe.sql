-- One voluntary, short-lived Web Push test per registered device.
-- Reuse the service-only, session-bound subscription. No new queue, cron or grants to browsers.
alter table public.mobility_push_subscriptions
 add column probe_started_at timestamptz,
 add column probe_state text check (probe_state in ('waiting','sending','accepted','failed','received','cancelled')),
 add column probe_hash text check (probe_hash ~ '^[0-9a-f]{64}$'),
 add column probe_received_at timestamptz,
 add column probe_context text check (probe_context in ('no_window','hidden','visible','unknown'));

-- Keep the cooldown but invalidate the receipt if consent or subscription identity changes.
create function public.mobility_push_reset_probe() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $reset$
begin
 if not new.active or new.revoked_at is not null or
    (new.driver_id,new.auth_session_id,new.endpoint_hash,new.endpoint_url,new.p256dh,new.auth_secret,new.registered_at)
    is distinct from
    (old.driver_id,old.auth_session_id,old.endpoint_hash,old.endpoint_url,old.p256dh,old.auth_secret,old.registered_at)
 then
  new.probe_state:=null; new.probe_hash:=null;
  new.probe_received_at:=null; new.probe_context:=null;
 end if;
 return new;
end $reset$;
revoke all on function public.mobility_push_reset_probe() from public,anon,authenticated;
create trigger mobility_push_reset_probe before update on public.mobility_push_subscriptions
for each row execute function public.mobility_push_reset_probe();

create function public.mobility_push_driver_eligible(p_driver uuid) returns boolean
language sql stable security invoker set search_path=pg_catalog as $eligible$
 select exists (
  select 1 from public.discovery_listings l
  where l.owner_id=p_driver and l.vertical='professionals' and l.status='published'
   and (public.mobility_driver_category_current(l.id,p_driver,'moto')
     or public.mobility_driver_category_current(l.id,p_driver,'carro'))
 )
$eligible$;
revoke all on function public.mobility_push_driver_eligible(uuid) from public,anon,authenticated;
grant execute on function public.mobility_push_driver_eligible(uuid) to service_role;

-- No browser-supplied run, user, recipient or destination. The Edge Function
-- derives identity from verified Auth and reserves with a hash of its own random nonce.
create function public.mobility_push_probe(p_action text,p_driver uuid,p_session uuid,
 p_endpoint_hash text,p_proof_hash text default null,p_context text default null)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $probe$
declare
 device public.mobility_push_subscriptions%rowtype;
 stamp timestamptz;
 visible_state text;
begin
 if p_driver is null or p_session is null or p_endpoint_hash is null or p_endpoint_hash !~ '^[0-9a-f]{64}$'
  or p_action is null or p_action not in ('reserve','claim','accepted','failed','receipt','cancel','result')
  or (p_action not in ('result','cancel') and (p_proof_hash is null or p_proof_hash !~ '^[0-9a-f]{64}$'))
 then return '{}'::jsonb; end if;

 if p_action='reserve' then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_driver::text),1727);
 end if;
 select * into device from public.mobility_push_subscriptions s
 where s.driver_id=p_driver and s.auth_session_id=p_session and s.endpoint_hash=p_endpoint_hash
  and s.active and s.revoked_at is null for update;
 if not found or not public.mobility_push_device_is_active(p_driver,p_session,p_endpoint_hash)
  or not public.mobility_push_driver_eligible(p_driver)
 then return '{}'::jsonb; end if;
 stamp:=clock_timestamp();

 if p_action='reserve' then
  if exists(select 1 from public.mobility_push_subscriptions s
    where s.driver_id=p_driver and s.active and s.probe_started_at>stamp-interval '3 minutes')
  then return jsonb_build_object('rateLimited',true); end if;
  update public.mobility_push_subscriptions set probe_state='waiting',probe_hash=p_proof_hash,
    probe_started_at=stamp,probe_context=null,probe_received_at=null where id=device.id;
  return jsonb_build_object('state','waiting','requestedAt',stamp);
 elsif p_action='cancel' then
  if device.probe_state='waiting' then
   update public.mobility_push_subscriptions set probe_state='cancelled',probe_hash=null where id=device.id;
   return jsonb_build_object('state','cancelled','requestedAt',device.probe_started_at);
  end if;
 elsif p_action<>'result' then
  if device.probe_hash is null or device.probe_hash<>p_proof_hash or device.probe_started_at is null
     or device.probe_started_at<=stamp-interval '10 minutes'
  then return '{}'::jsonb; end if;
  if p_action='claim' then
   if device.probe_state is distinct from 'waiting'
      or stamp<device.probe_started_at+interval '20 seconds'
      or stamp>=device.probe_started_at+interval '75 seconds'
   then return '{}'::jsonb; end if;
   update public.mobility_push_subscriptions set probe_state='sending' where id=device.id;
   return jsonb_build_object('endpoint',device.endpoint_url,'p256dh',device.p256dh,'auth',device.auth_secret);
  elsif p_action='receipt' and device.probe_state in ('sending','accepted','failed')
     and p_context in ('no_window','hidden','visible','unknown')
  then
   update public.mobility_push_subscriptions set probe_state='received',probe_received_at=stamp,
    probe_context=p_context,probe_hash=null where id=device.id;
   return jsonb_build_object('state','received','context',p_context,'receivedAt',stamp,'requestedAt',device.probe_started_at);
  elsif (p_action in ('accepted','failed') and device.probe_state='sending')
      or (p_action='failed' and device.probe_state='waiting')
  then
   update public.mobility_push_subscriptions set probe_state=p_action where id=device.id;
   return jsonb_build_object('state',p_action);
  end if;
  return '{}'::jsonb;
 end if;
 if device.probe_state is null or device.probe_started_at<=stamp-interval '24 hours' then
  return jsonb_build_object('state','none');
 end if;
 visible_state:=device.probe_state;
 if (visible_state in ('waiting','sending') and device.probe_started_at<=stamp-interval '90 seconds')
    or (visible_state='accepted' and device.probe_started_at<=stamp-interval '10 minutes')
 then visible_state:='expired'; end if;
 return jsonb_build_object('state',visible_state,'context',device.probe_context,
  'requestedAt',device.probe_started_at,'receivedAt',device.probe_received_at);
end $probe$;
revoke all on function public.mobility_push_probe(text,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.mobility_push_probe(text,uuid,uuid,text,text,text) to service_role;

