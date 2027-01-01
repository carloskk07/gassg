BEGIN;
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

do $acl$
begin
 if has_function_privilege('anon','mobility_dispatch.find_call(jsonb)','EXECUTE')
    or has_function_privilege('service_role','mobility_dispatch.find_call(jsonb)','EXECUTE')
    or not has_function_privilege('authenticated','mobility_dispatch.find_call(jsonb)','EXECUTE')
    or has_function_privilege('authenticated','mobility_dispatch.run(text,jsonb)','EXECUTE')
    or has_function_privilege('anon','mobility_dispatch.presence(text,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.mobility_dispatch_v1(text,jsonb)','EXECUTE')
    or has_function_privilege('anon','mobility_dispatch.run(text,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','mobility_dispatch.score(uuid,text)','EXECUTE')
    or has_table_privilege('authenticated','mobility_dispatch.shifts','SELECT')
    or has_table_privilege('authenticated','mobility_dispatch.ratings','INSERT')
    or has_table_privilege('authenticated','mobility_dispatch.matches','SELECT')
 then raise exception 'dispatch ACL';end if;
end $acl$;
set local role authenticated;
do $checks$
declare
 drv text:='aaaaaaaa-1000-4000-8000-000000000901';
 rider text:='aaaaaaaa-1000-4000-8000-000000000902';
 other_id text:='aaaaaaaa-1000-4000-8000-000000000903';
 moto text:='dddddddd-1000-4000-8000-000000000901';
 car text:='dddddddd-1000-4000-8000-000000000902';
 far_id text:='dddddddd-1000-4000-8000-000000000903';
 filter jsonb:='{"mode":"moto","city":"sao-gabriel","uf":"RS","lat":-30.33,"lon":-54.32}';
 opts jsonb:='{"base":300,"km":150,"speed":25,"lat":-30.33123,"lon":-54.32028}';
 args jsonb; lookup_args jsonb; offer jsonb; receipt jsonb; ride uuid; kind text; chosen text;
begin
 perform set_config('request.jwt.claim.sub',rider,true);
 if public.mobility_dispatch_v1('preview',filter)->>'available'<>'false' then raise exception 'empty';end if;
 begin
  perform public.mobility_dispatch_v1('online',opts||jsonb_build_object('listing',moto,'mode','moto'));
  raise exception 'wrong driver';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',other_id,true);
 perform public.mobility_dispatch_v1('online',opts||jsonb_build_object('listing',far_id,'mode','moto','lat',-30.50));
 perform set_config('request.jwt.claim.sub',drv,true);
 begin
  perform public.mobility_dispatch_v1('online',opts||jsonb_build_object('listing',moto,'mode','carro'));
  raise exception 'moto used for car';
 exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.mobility_dispatch_v1('state')->'listings')<>2 then raise exception 'owned listings';end if;
 foreach kind in array array['moto','carro'] loop
  chosen:=case when kind='moto' then moto else car end;
  filter:=filter||jsonb_build_object('mode',kind);
  perform set_config('request.jwt.claim.sub',drv,true);
  args:=opts||jsonb_build_object('listing',chosen,'mode',kind);
  perform public.mobility_dispatch_v1('online',args);
  if public.mobility_dispatch_v1('state')->'shift'->>'listing' is distinct from chosen then raise exception 'wrong shift';end if;
  receipt:=public.mobility_dispatch_v1('state')->'shift';
  if (receipt->>'seenUntil')::timestamptz>clock_timestamp()+interval '90 seconds'
    or (receipt->>'until')::timestamptz<clock_timestamp()+interval '14 minutes'
    or public.mobility_dispatch_v1('pulse',jsonb_build_object('listing',chosen))->>'seenUntil' is null
   then raise exception 'presence window';end if;
  perform set_config('request.jwt.claim.sub',rider,true);
  if public.mobility_dispatch_v1('pulse',jsonb_build_object('listing',chosen))->>'seenUntil' is not null
    or not ((public.mobility_dispatch_v1('state')->'available') @> jsonb_build_array(filter-'lat'-'lon'))
   then raise exception 'invalid availability or foreign pulse';end if;
  if public.mobility_dispatch_v1('preview',filter||'{"city":"outra"}'::jsonb)->>'available'<>'false' then raise exception 'wrong city';end if;
  offer:=public.mobility_dispatch_v1('preview',filter);
  if offer->>'listing' is distinct from chosen or offer->>'near'<>'true' or offer ?| array['driver_id','lat','lon','distance','phone']
    then raise exception 'nearest eligible or privacy %',offer;end if;
  if kind='moto' then
   if public.mobility_dispatch_v1('preview',filter-'lat'-'lon')->>'listing' is distinct from far_id then raise exception 'waiting order';end if;
   perform set_config('request.jwt.claim.sub',other_id,true);
   perform public.mobility_dispatch_v1('offline');
   perform set_config('request.jwt.claim.sub',drv,true);
   perform public.mobility_dispatch_v1('online',args);
   perform set_config('request.jwt.claim.sub',rider,true);
   if public.mobility_dispatch_v1('call',offer||filter||jsonb_build_object('ticket',gen_random_uuid()))->>'available'<>'false' then raise exception 'old revision';end if;
   offer:=public.mobility_dispatch_v1('preview',filter);
  end if;
  args:=filter||offer||jsonb_build_object('ticket',gen_random_uuid(),'origin','Centro','destination','Vila Sul');
  lookup_args:=jsonb_build_object('ticket',args->>'ticket','mode',kind,'listing',chosen);
  if public.mobility_dispatch_v1('lookup',lookup_args) is distinct from '{"found":false}'::jsonb
   then raise exception 'unknown ticket';end if;
  begin
   perform public.mobility_dispatch_v1('lookup',lookup_args||jsonb_build_object('rider',rider));
   raise exception 'caller-supplied rider accepted';
  exception when invalid_parameter_value then null;end;
  receipt:=public.mobility_dispatch_v1('call',args);
  ride:=(receipt->>'id')::uuid;
  if ride is null or public.mobility_snapshot(ride)->>'service' is distinct from kind then raise exception 'unconfirmed';end if;
  if public.mobility_dispatch_v1('lookup',lookup_args) is distinct from jsonb_build_object('found',true,'id',ride)
   then raise exception 'exact rider receipt';end if;
  if public.mobility_dispatch_v1('lookup',lookup_args||jsonb_build_object('listing',far_id)) is distinct from '{"found":false}'::jsonb
   or public.mobility_dispatch_v1('lookup',lookup_args||jsonb_build_object('mode',case when kind='moto' then 'carro' else 'moto' end)) is distinct from '{"found":false}'::jsonb
   then raise exception 'wrong listing or vehicle type';end if;
  perform set_config('request.jwt.claim.sub',drv,true);
  if public.mobility_dispatch_v1('lookup',lookup_args) is distinct from '{"found":false}'::jsonb
   then raise exception 'driver saw rider receipt';end if;
  perform set_config('request.jwt.claim.sub',other_id,true);
  if public.mobility_dispatch_v1('lookup',lookup_args) is distinct from '{"found":false}'::jsonb
   then raise exception 'foreign receipt';end if;
  perform set_config('request.jwt.claim.sub',rider,true);
  if public.mobility_dispatch_v1('call',args)->>'id' is distinct from ride::text then raise exception 'replay';end if;
  if public.mobility_dispatch_v1('preview',filter)->>'available'<>'false' then raise exception 'busy offered';end if;
  begin
   perform public.mobility_dispatch_v1('rate',jsonb_build_object('request',ride,'stars',5));
   raise exception 'premature rating';
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',drv,true);
  perform public.mobility_transition(ride,'accept');
  perform public.mobility_fare_propose_v1_826(ride,1490);
  perform set_config('request.jwt.claim.sub',rider,true);
  perform public.mobility_fare_accept_v1_826(ride,1);
  perform set_config('request.jwt.claim.sub',drv,true);
  perform public.mobility_transition(ride,'depart');
  perform public.mobility_transition(ride,'arrive');
  perform public.mobility_transition(ride,'finish');
  if public.mobility_dispatch_v1('rate',jsonb_build_object('request',ride,'stars',4))->>'given' is distinct from '4' then raise exception 'driver rating';end if;
  perform set_config('request.jwt.claim.sub',rider,true);
  perform public.mobility_dispatch_v1('rate',jsonb_build_object('request',ride,'stars',5));
  if public.mobility_dispatch_v1('rate',jsonb_build_object('request',ride,'stars',1))->>'given' is distinct from '5' then raise exception 'rating overwritten';end if;
  if public.mobility_dispatch_v1('lookup',lookup_args) is distinct from jsonb_build_object('found',true,'id',ride)
   then raise exception 'receipt missing after finish';end if;
  receipt:=public.mobility_dispatch_v1('state',jsonb_build_object('request',ride))->'trip';
  if receipt->>'given' is distinct from '5' or receipt->>'other' is not null then raise exception 'rating threshold';end if;
  perform set_config('request.jwt.claim.sub',other_id,true);
  if public.mobility_dispatch_v1('state',jsonb_build_object('request',ride)) ? 'trip' then raise exception 'outsider read';end if;
  begin
   perform public.mobility_dispatch_v1('rate',jsonb_build_object('request',ride,'stars',5));
   raise exception 'outsider vote';
  exception when insufficient_privilege then null;end;
 end loop;
end $checks$;
reset role;
update mobility_dispatch.shifts set started_at=now()-interval '14 minutes 55 seconds',until_at=now()+interval '5 seconds';
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-1000-4000-8000-000000000901';
do $cap$
declare until_next timestamptz;
begin
 until_next:=(public.mobility_dispatch_v1('pulse','{"listing":"dddddddd-1000-4000-8000-000000000902"}')->>'seenUntil')::timestamptz;
 if until_next is null or until_next>now()+interval '5 seconds' then raise exception 'pulse prolonged shift';end if;
end $cap$;
reset role;
update mobility_dispatch.shifts set started_at=now()-interval '3 minutes',until_at=now()-interval '1 minute';
set local role authenticated;
do $silent$
begin
 if public.mobility_dispatch_v1('pulse','{"listing":"dddddddd-1000-4000-8000-000000000902"}')->>'seenUntil' is not null
 then raise exception 'stale tab resurrected after loss of connectivity';end if;
end $silent$;
reset role;
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-1000-4000-8000-000000000902';
do $expired$
begin
 if public.mobility_dispatch_v1('preview','{"mode":"carro","city":"sao-gabriel","uf":"RS"}')->>'available'<>'false'
 then raise exception 'expired shift';end if;
end $expired$;
reset role;
do $totals$
begin
 if (select count(*) from mobility_dispatch.matches)<>2 or (select count(*) from mobility_dispatch.ratings)<>4 or
 (select count(*) from public.mobility_push_outbox o join mobility_dispatch.matches m on m.request_id=o.request_id)<>2
 then raise exception 'dispatch duplicate or missing records';end if;
end $totals$;
rollback;
