-- Run only in disposable CI Postgres. No driver messages.
BEGIN;
INSERT INTO auth.users (id,instance_id,aud,role,is_sso_user,is_anonymous)
VALUES
 ('bbbbbbbb-0000-4000-8000-000000000551','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false),
 ('bbbbbbbb-0000-4000-8000-000000000552','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false);
INSERT INTO auth.sessions(id,user_id) values
 ('cccccccc-0000-4000-8000-000000000551','bbbbbbbb-0000-4000-8000-000000000551');
INSERT INTO public.discovery_vertical_cities(vertical,state_code,city_key,city_name,enabled)
values('professionals','RS','sao-gabriel','São Gabriel',true)
on conflict(vertical,state_code,city_key) do update set enabled=true;
INSERT INTO public.discovery_listings(id,owner_id,vertical,status,title,description,
 state_code,city_key,city_name,whatsapp_e164)
values('dddddddd-0000-4000-8000-000000000551',
 'bbbbbbbb-0000-4000-8000-000000000551','professionals','published',
 'Motorista de teste descartável','Atendimento para regressão isolada',
 'RS','sao-gabriel','São Gabriel','+5555999999999');
INSERT INTO public.discovery_professional_details(listing_id,occupation,service_area)
values('dddddddd-0000-4000-8000-000000000551','Mototáxi','São Gabriel');
INSERT INTO public.mobility_push_subscriptions(driver_id,auth_session_id,
 endpoint_hash,endpoint_url,p256dh,auth_secret,registered_at)
values('bbbbbbbb-0000-4000-8000-000000000551',
 'cccccccc-0000-4000-8000-000000000551',repeat('f',64),
 'https://fcm.googleapis.com/fcm/send/isolated-device-only',
 repeat('A',87),repeat('A',22),clock_timestamp()-interval '2 minutes');
-- Local CI only, in a transaction. No external endpoint or user account.
DO $checks$
declare
 driver uuid:='bbbbbbbb-0000-4000-8000-000000000551';
 sid uuid:='cccccccc-0000-4000-8000-000000000551';
 other uuid:='bbbbbbbb-0000-4000-8000-000000000552';
 ep text:=repeat('f',64);
 proof text:=repeat('a',64);
 result jsonb;
 priv text;
 sig text;
begin
 foreach priv in array array['anon','authenticated'] loop
  foreach sig in array array['public.mobility_push_probe(text,uuid,uuid,text,text,text)',
   'public.mobility_push_driver_eligible(uuid)','public.mobility_push_reset_probe()'] loop
   if has_function_privilege(priv,sig,'execute') then raise exception 'probe exposed to %',priv; end if;
  end loop;
  if has_column_privilege(priv,'public.mobility_push_subscriptions','probe_hash','select')
  then raise exception 'browser can read proof'; end if;
 end loop;
 set local role service_role;
 if public.mobility_push_probe('reserve',driver,other,ep,proof)<>'{}'::jsonb
    or public.mobility_push_probe('reserve',other,sid,ep,proof)<>'{}'::jsonb
    or public.mobility_push_probe('reserve',driver,sid,proof,proof)<>'{}'::jsonb
    or public.mobility_push_probe('reserve',driver,sid,ep,null)<>'{}'::jsonb
 then raise exception 'invalid owner/session/endpoint/nonce'; end if;
 result:=public.mobility_push_probe('reserve',driver,sid,ep,proof);
 if result->>'state' is distinct from 'waiting' or result ? 'endpoint'
    or public.mobility_push_probe('reserve',driver,sid,ep,proof)->>'rateLimited' is distinct from 'true'
    or public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb
    or public.mobility_push_probe('receipt',driver,sid,ep,proof,'hidden')<>'{}'::jsonb
 then raise exception 'reservation/delay/throttle failed %',result->>'state'; end if;
 if public.mobility_push_probe('cancel',driver,sid,ep)->>'state' is distinct from 'cancelled'
 then raise exception 'cancel failed'; end if;
 update public.mobility_push_subscriptions set probe_started_at=clock_timestamp()-interval '25 seconds' where driver_id=driver;
 if public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb
 then raise exception 'cancelled test escaped'; end if;
 update public.mobility_push_subscriptions set probe_started_at=clock_timestamp()-interval '4 minutes' where driver_id=driver;
 perform public.mobility_push_probe('reserve',driver,sid,ep,proof);
 update public.mobility_push_subscriptions set probe_started_at=clock_timestamp()-interval '25 seconds' where driver_id=driver;
 reset role;
 update public.discovery_professional_details set occupation='Eletricista' where listing_id='dddddddd-0000-4000-8000-000000000551';
 set local role service_role;
 if public.mobility_push_driver_eligible(driver) or public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb
 then raise exception 'non-driver accepted'; end if;
 reset role;
 update public.discovery_professional_details set occupation='Motorista de carro' where listing_id='dddddddd-0000-4000-8000-000000000551';
 set local role service_role;
 result:=public.mobility_push_probe('claim',driver,sid,ep,proof);
 if result->>'endpoint' is distinct from 'https://fcm.googleapis.com/fcm/send/isolated-device-only'
    or public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb
 then raise exception 'claim missing or duplicate'; end if;
 perform public.mobility_push_probe('accepted',driver,sid,ep,proof);
 result:=public.mobility_push_probe('result',driver,sid,ep);
 if result->>'state' is distinct from 'accepted' or result->>'receivedAt' is not null
    or result ?| array['endpoint','auth','p256dh','probe_hash']
    or public.mobility_push_probe('receipt',driver,sid,ep,repeat('b',64),'no_window')<>'{}'::jsonb
    or public.mobility_push_probe('receipt',driver,sid,ep,proof,'arbitrary')<>'{}'::jsonb
 then raise exception 'provider versus device'; end if;
 result:=public.mobility_push_probe('receipt',driver,sid,ep,proof,'no_window');
 perform public.mobility_push_probe('failed',driver,sid,ep,proof);
 if result->>'state' is distinct from 'received' or result->>'context' is distinct from 'no_window'
    or public.mobility_push_probe('receipt',driver,sid,ep,proof,'visible')<>'{}'::jsonb
    or public.mobility_push_probe('result',driver,sid,ep)->>'context' is distinct from 'no_window'
 then raise exception 'receipt replay/overwrite'; end if;
 update public.mobility_push_subscriptions set registered_at=clock_timestamp(),probe_started_at=clock_timestamp()-interval '4 minutes' where driver_id=driver;
 if public.mobility_push_probe('result',driver,sid,ep)->>'state' is distinct from 'none'
 then raise exception 'new enrollment inherited old test'; end if;
 perform public.mobility_push_probe('reserve',driver,sid,ep,proof);
 update public.mobility_push_subscriptions set probe_started_at=clock_timestamp()-interval '11 minutes' where driver_id=driver;
 if public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb
    or public.mobility_push_probe('result',driver,sid,ep)->>'state' is distinct from 'expired'
 then raise exception 'expiration'; end if;
 perform public.mobility_push_probe('reserve',driver,sid,ep,proof);
 update public.mobility_push_subscriptions set probe_started_at=clock_timestamp()-interval '25 seconds' where driver_id=driver;
 reset role;
 delete from auth.sessions where id=sid;
 set local role service_role;
 if public.mobility_push_probe('claim',driver,sid,ep,proof)<>'{}'::jsonb then raise exception 'revoked session'; end if;
 update public.mobility_push_subscriptions set active=false,revoked_at=clock_timestamp() where driver_id=driver;
 if exists(select 1 from public.mobility_push_subscriptions where driver_id=driver and (probe_hash is not null or probe_state is not null))
 then raise exception 'revocation retained test'; end if;
 if exists(select 1 from public.mobility_push_rollout where enabled)
    or exists(select 1 from public.mobility_push_outbox)
 then raise exception 'test affected real deliveries'; end if;
 reset role;
end $checks$;
ROLLBACK;
