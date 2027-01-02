-- Ephemeral CI database only. No calls to a real device, no permanent orders.
begin;
do $guard$
begin
 if exists(select from public.mobility_requests) or exists(select from public.mobility_push_rollout where enabled or direct_enabled)
   then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;
 if has_function_privilege('anon','mobility_dispatch.alternative(text,jsonb)','execute')
   or has_function_privilege('service_role','mobility_dispatch.alternative(text,jsonb)','execute')
   or not has_function_privilege('authenticated','mobility_dispatch.alternative(text,jsonb)','execute')
   or has_table_privilege('authenticated','mobility_dispatch.shifts','SELECT')
 then raise exception 'alternate driver ACL';end if;
end $guard$;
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

insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164)
select 'dddddddd-1000-4000-8000-000000000903','aaaaaaaa-1000-4000-8000-000000000903',vertical,status,
 'Segundo mototáxi',description,state_code,city_key,city_name,'+5555999999998'
from public.discovery_listings where id='dddddddd-1000-4000-8000-000000000901';
insert into public.discovery_professional_details(listing_id,occupation,service_area) values
 ('dddddddd-1000-4000-8000-000000000903','Mototáxi','Centro');

-- A second listing for the same original owner and a second car provider.
insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164)
select 'dddddddd-1000-4000-8000-000000000904'::uuid,owner_id,vertical,status,'Mototáxi secundário',description,state_code,city_key,city_name,whatsapp_e164
 from public.discovery_listings where id='dddddddd-1000-4000-8000-000000000901'
union all
select 'dddddddd-1000-4000-8000-000000000905'::uuid,owner_id,vertical,status,'Segundo carro',description,state_code,city_key,city_name,whatsapp_e164
 from public.discovery_listings where id='dddddddd-1000-4000-8000-000000000903';
insert into public.discovery_professional_details(listing_id,occupation,service_area) values
 ('dddddddd-1000-4000-8000-000000000904','Mototáxi','Centro'),
 ('dddddddd-1000-4000-8000-000000000905','Motorista de carro / táxi','Centro');
do $flow$
declare
 rider text:='aaaaaaaa-1000-4000-8000-000000000902';
 first_driver text:='aaaaaaaa-1000-4000-8000-000000000901';
 second_driver text:='aaaaaaaa-1000-4000-8000-000000000903';
 first_listing text; next_listing text; variant text; kind text; ride uuid; replacement uuid;
 source_args jsonb; options jsonb; next_offer jsonb; confirmation jsonb; answer jsonb;
begin
 foreach kind in array array['moto','carro'] loop
  first_listing:='dddddddd-1000-4000-8000-00000000090'||case when kind='moto' then '1' else '2' end;
  next_listing:='dddddddd-1000-4000-8000-00000000090'||case when kind='moto' then '3' else '5' end;
  variant:=case when kind='moto' then 'dddddddd-1000-4000-8000-000000000904' else first_listing end;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',rider,true);
  ride:=public.mobility_create_request(first_listing::uuid,kind,'Centro','Vila Sul');
  source_args:=jsonb_build_object('request',ride);
  begin
   perform public.mobility_dispatch_v1('next_preview',source_args);
   raise exception 'active trip reused';
  exception when insufficient_privilege then null;end;
  if kind='moto' then
   perform set_config('request.jwt.claim.sub',first_driver,true);
   perform public.mobility_transition(ride,'reject');
  else
   reset role;
   update public.mobility_requests set expires_at=clock_timestamp()-interval '5 seconds' where id=ride;
   set local role authenticated;
  end if;
  perform set_config('request.jwt.claim.sub',first_driver,true);
  perform public.mobility_dispatch_v1('online',jsonb_build_object('listing',variant,'mode',kind,'speed',25));
  begin
   perform public.mobility_dispatch_v1('next_preview',source_args);
   raise exception 'driver could reuse rider request';
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',second_driver,true);
  begin
   perform public.mobility_dispatch_v1('next_preview',source_args);
   raise exception 'other account could reuse request';
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',rider,true);
  if public.mobility_dispatch_v1('next_preview',source_args) is distinct from '{"available":false}'::jsonb
   then raise exception 'previous driver returned under a different listing';end if;
  perform set_config('request.jwt.claim.sub',second_driver,true);
  options:=jsonb_build_object('mode',kind,'listing',next_listing,'speed',31,'base',700,'km',175);
  perform public.mobility_dispatch_v1('online',options);
  perform set_config('request.jwt.claim.sub',rider,true);
  next_offer:=public.mobility_dispatch_v1('next_preview',source_args);
  if next_offer->>'listing' is distinct from next_listing or next_offer->>'mode' is distinct from kind
    or next_offer->>'city' is distinct from 'sao-gabriel' or next_offer->>'base' is distinct from '700'
    or next_offer ?| array['driver_id','origin','destination','rider_id','phone','lat','lon','ticket','request']
   then raise exception 'invalid offer or private data';end if;
  confirmation:=source_args||jsonb_build_object('mode',kind,'city','sao-gabriel','uf','RS','listing',next_listing,
   'revision',next_offer->>'revision','ticket',gen_random_uuid());
  begin
   perform public.mobility_dispatch_v1('next_call',confirmation||jsonb_build_object('destination','Override'));
   raise exception 'route could be changed';
  exception when invalid_parameter_value then null;end;
  if public.mobility_dispatch_v1('next_call',confirmation||'{"city":"outra"}'::jsonb) is distinct from '{"available":false}'::jsonb
    then raise exception 'wrong city';end if;
  perform set_config('request.jwt.claim.sub',second_driver,true);
  perform public.mobility_dispatch_v1('online',options||'{"base":800}'::jsonb);
  perform set_config('request.jwt.claim.sub',rider,true);
  if public.mobility_dispatch_v1('next_call',confirmation) is distinct from '{"available":false}'::jsonb
    then raise exception 'stale price';end if;
  next_offer:=public.mobility_dispatch_v1('next_preview',source_args);
  if next_offer->>'base' is distinct from '800' then raise exception 'price unchanged';end if;
  confirmation:=confirmation||jsonb_build_object('revision',next_offer->>'revision');
  reset role;
  if exists(select 1 from public.mobility_requests where driver_id=second_driver::uuid and service=kind)
    then raise exception 'preview created a ride';end if;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',rider,true);
  answer:=public.mobility_dispatch_v1('next_call',confirmation);
  replacement:=(answer->>'id')::uuid;
  if replacement is null or replacement=ride or answer->>'repeat' is distinct from 'false' then raise exception 'missing new ride';end if;
  if public.mobility_dispatch_v1('next_call',confirmation) is distinct from jsonb_build_object('repeat',true,'id',replacement)
   then raise exception 'unsafe replay';end if;
  if public.mobility_dispatch_v1('lookup',confirmation-array['request','revision','city','uf']) is distinct from jsonb_build_object('found',true,'id',replacement)
   then raise exception 'lost acknowledgement';end if;
  answer:=public.mobility_snapshot(replacement);
  if answer->>'origin' is distinct from 'Centro' or answer->>'destination' is distinct from 'Vila Sul'
   or answer->>'service' is distinct from kind or answer->>'status' is distinct from 'requested'
   or (answer->>'fare_accepted')::boolean is true or answer->>'position' is not null
   then raise exception 'route, vehicle or fresh approval';end if;
  begin
   perform public.mobility_dispatch_v1('next_preview',source_args);
   raise exception 'parallel replacement allowed';
  exception when unique_violation then null;end;
  perform public.mobility_transition(replacement,'cancel');
  begin
   perform public.mobility_dispatch_v1('next_preview',jsonb_build_object('request',replacement));
   raise exception 'cancelled trip offered';
  exception when insufficient_privilege then null;end;
  reset role;
 end loop;
 if (select count(*) from public.mobility_requests)<>4 or (select count(*) from public.mobility_push_outbox)<>4
   or (select count(*) from mobility_dispatch.matches)<>2
   or exists(select from public.mobility_push_deliveries)
  then raise exception 'unexpected records';end if;
end $flow$;
rollback;
