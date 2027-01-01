-- Local ephemeral Postgres only. No pg_net calls. The transaction never commits,
-- so even an actual cron entry cannot run. Refuse a database with real keys.
BEGIN;
do $safety$
declare priv text; sig text;
begin
 if exists(select from vault.secrets where name='tamao_merchant_vapid_private_v1_289')
    or exists(select from public.mobility_push_rollout where enabled or direct_enabled)
    or exists(select from public.mobility_requests)
 then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;
 foreach priv in array array['anon','authenticated','service_role'] loop
  foreach sig in array array['mobility_dispatch.push_work(boolean)','mobility_dispatch.post_wake(text)',
   'mobility_dispatch.wake_push(boolean)','mobility_dispatch.switch_push(boolean)','mobility_dispatch.push_insert()'] loop
   if has_function_privilege(priv,sig,'execute') then raise exception 'owner only % %',priv,sig;end if;
  end loop;
  foreach sig in array array['public.mobility_push_consume_wake(text)','mobility_dispatch.consume_wake(text)',
   'public.mobility_push_direct_allowed(bigint,uuid)','public.mobility_push_channel()'] loop
   if has_function_privilege(priv,sig,'execute') is distinct from (priv='service_role')
    then raise exception 'service only % %',priv,sig;end if;
  end loop;
 end loop;
end $safety$;
create or replace function mobility_dispatch.post_wake(nonce text) returns bigint
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform set_config('tamao.local_challenge',encode(sha256(convert_to(nonce,'UTF8')),'hex'),true);
 return -1740;
end $$;
insert into public.merchant_push_keyring(id,public_key,subject) values(true,repeat('B',87),'https://tamao.com.br')
 on conflict(id) do update set public_key=excluded.public_key,subject=excluded.subject,enrollment_enabled=true;
do $gate$
declare grant_data jsonb;
begin
 perform vault.create_secret(repeat('S',43),'tamao_merchant_vapid_private_v1_289');
 begin
  perform mobility_dispatch.switch_push(true);
  raise exception 'missing health accepted';
 exception when raise_exception then if sqlerrm<>'MOBILITY_PUSH_CHECK_REQUIRED' then raise;end if;end;
 if mobility_dispatch.wake_push(false) or not mobility_dispatch.wake_push(true) then raise exception 'initial check';end if;
 set local role service_role;
 if public.mobility_push_channel() is distinct from '{"enabled":false}'::jsonb or
  public.mobility_push_consume_wake(repeat('0',64))<>'{}'::jsonb then raise exception 'closed check';end if;
 grant_data:=public.mobility_push_consume_wake(current_setting('tamao.local_challenge'));
 if grant_data->>'checkOnly' is distinct from 'true' or grant_data->>'privateKey' is distinct from repeat('S',43)
  or public.mobility_push_consume_wake(current_setting('tamao.local_challenge'))<>'{}'::jsonb
 then raise exception 'challenge mode or replay';end if;
 reset role;
 insert into net._http_response(id,status_code,content) values(-1740,200,'{"ok":true,"check":true}');
 if not mobility_dispatch.switch_push(true) then raise exception 'activation';end if;
 if mobility_dispatch.wake_push(false) then raise exception 'idle wake';end if;
 if exists(select from cron.job where jobname='tamao-mobility-push-retry')
 then raise exception 'no idle network or cron';end if;
end $gate$;
INSERT INTO auth.users(id,instance_id,aud,role,is_sso_user,is_anonymous,email_confirmed_at)
VALUES
 ('aaaaaaaa-1000-4000-8000-000000000901','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false,clock_timestamp()),
 ('aaaaaaaa-1000-4000-8000-000000000902','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false,clock_timestamp()),
 ('aaaaaaaa-1000-4000-8000-000000000903','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false,clock_timestamp());
INSERT INTO public.discovery_vertical_cities(vertical,state_code,city_key,city_name,enabled)
VALUES('professionals','RS','sao-gabriel','São Gabriel',true)
ON CONFLICT(vertical,state_code,city_key) DO UPDATE SET enabled=true;
INSERT INTO public.discovery_listings(id,owner_id,vertical,status,title,description,
 state_code,city_key,city_name,whatsapp_e164) VALUES
 ('dddddddd-1000-4000-8000-000000000901','aaaaaaaa-1000-4000-8000-000000000901',
 'professionals','published','Mototáxi isolado','Atendimento sintético em área restrita, exclusivo para verificar o funcionamento das solicitações de moto e carro em banco de dados descartável.',
 'RS','sao-gabriel','São Gabriel','+5555999999999'),
 ('dddddddd-1000-4000-8000-000000000902','aaaaaaaa-1000-4000-8000-000000000901',
 'professionals','published','Motorista de carro isolado','Atendimento sintético em área restrita, exclusivo para verificar o funcionamento das solicitações de moto e carro em banco de dados descartável.',
 'RS','sao-gabriel','São Gabriel','+5555999999999');
INSERT INTO public.discovery_professional_details(listing_id,occupation,service_area) VALUES
 ('dddddddd-1000-4000-8000-000000000901','Mototáxi','Centro'),
 ('dddddddd-1000-4000-8000-000000000902','Motorista de carro / táxi','Centro');
insert into auth.sessions(id,user_id) values
 ('cccccccc-1000-4000-8000-000000000901','aaaaaaaa-1000-4000-8000-000000000901');
insert into public.mobility_push_subscriptions(driver_id,auth_session_id,endpoint_hash,endpoint_url,p256dh,auth_secret)
values ('aaaaaaaa-1000-4000-8000-000000000901','cccccccc-1000-4000-8000-000000000901',
 repeat('1',64),'https://fcm.googleapis.com/fcm/send/disposable-never-connected',repeat('A',87),repeat('A',22));
do $calls$
declare
 kind text; listing uuid; ride uuid; delivery record; value jsonb; digest text; old_challenge text;
begin
 foreach kind in array array['moto','carro'] loop
  listing:=case when kind='moto' then 'dddddddd-1000-4000-8000-000000000901'::uuid
   else 'dddddddd-1000-4000-8000-000000000902'::uuid end;
  old_challenge:=current_setting('tamao.local_challenge');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub','aaaaaaaa-1000-4000-8000-000000000902',true);
  if public.mobility_dispatch_v1('state')->>'push' is distinct from 'true' then raise exception 'driver readiness';end if;
  ride:=public.mobility_create_request(listing,kind,'Centro','Vila Sul');
  reset role;
  digest:=current_setting('tamao.local_challenge');
  if digest=old_challenge or not exists(select from cron.job where active and jobname='tamao-mobility-push-retry')
   or mobility_dispatch.wake_push(false) then raise exception 'wake missing or duplicate %',kind;end if;
  set local role service_role;
  value:=public.mobility_push_consume_wake(digest);
  if value->>'checkOnly' is distinct from 'false' or public.mobility_push_consume_wake(digest)<>'{}'::jsonb
   or public.mobility_push_channel() is distinct from '{"enabled":true}'::jsonb
   then raise exception 'dispatch authority %',kind;end if;
  select * into strict delivery from public.mobility_push_claim_due(8);
  if not public.mobility_push_direct_allowed(delivery.delivery_id,delivery.lease_token)
    or exists(select from public.mobility_push_claim_due(8)) then raise exception 'lease %',kind;end if;
  if kind='moto' then
   perform public.mobility_push_resolve_delivery(delivery.delivery_id,delivery.lease_token,'retry',503,'TRANSIENT_ERROR');
   reset role;
   if mobility_dispatch.wake_push(false) or not mobility_dispatch.push_work(false)
    then raise exception 'retry backoff';end if;
   update public.mobility_push_deliveries set next_attempt_at=clock_timestamp()-interval '1 minute' where id=delivery.delivery_id;
   if not mobility_dispatch.wake_push(false) then raise exception 'due retry';end if;
   set local role service_role;
   perform public.mobility_push_consume_wake(current_setting('tamao.local_challenge'));
   select * into strict delivery from public.mobility_push_claim_due(8);
   if not public.mobility_push_resolve_delivery(delivery.delivery_id,delivery.lease_token,'provider_accepted',201)
    or public.mobility_push_resolve_delivery(delivery.delivery_id,delivery.lease_token,'provider_accepted',201)
    then raise exception 'provider result not single-use';end if;
  end if;
  reset role;
  set local role authenticated;
  if public.mobility_transition(ride,'cancel') is distinct from 'cancelled' then raise exception 'cancel %',kind;end if;
  reset role;
  if public.mobility_push_direct_allowed(delivery.delivery_id,delivery.lease_token)
    then raise exception 'send allowed after cancel %',kind;end if;
  if mobility_dispatch.push_work(false) then raise exception 'pending after cancel %',kind;end if;
  -- Each follow-up read needs a new statement snapshot after writing cron.job.
  if mobility_dispatch.wake_push(false) then raise exception 'network after cancel %',kind;end if;
  if exists(select from cron.job where jobname='tamao-mobility-push-retry')
   then raise exception 'idle retry still scheduled %',kind;end if;
 end loop;
 if not mobility_dispatch.wake_push(true) then raise exception 'health check';end if;
 update public.mobility_push_rollout set wake_until=clock_timestamp()-interval '1 minute';
 if public.mobility_push_consume_wake(current_setting('tamao.local_challenge'))<>'{}'::jsonb then raise exception 'expired challenge';end if;
 if mobility_dispatch.switch_push(false) then raise exception 'failed to close';end if;
 if exists(select from public.mobility_push_rollout where enabled or direct_enabled)
  or exists(select from public.merchant_push_keyring where sender_enabled)
  or exists(select from public.merchant_push_cron_config where enabled)
  then raise exception 'expiry or isolation';end if;
end $calls$;
ROLLBACK;
