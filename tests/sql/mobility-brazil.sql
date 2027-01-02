-- Disposable PostgreSQL only. No push worker, no real accounts or payments.
begin;
do $check$
declare uf text; total int:=0;
begin
 if exists(select from public.mobility_requests) or exists(select from public.mobility_push_rollout where enabled or direct_enabled)
 then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;
 if has_function_privilege('anon','mobility_dispatch.driver_city(text,text,text,text)','execute') or
    has_function_privilege('authenticated','mobility_dispatch.driver_city(text,text,text,text)','execute') or
    has_function_privilege('anon','public.mobility_dispatch_v1(text,jsonb)','execute') or
    has_function_privilege('anon','public.mobility_city_admin_v1(text,jsonb)','execute') or
    has_function_privilege('anon','mobility_dispatch.city_admin(text,jsonb)','execute') or
    has_table_privilege('authenticated','public.discovery_vertical_cities','update')
 then raise exception 'unsafe grants';end if;
 if has_function_privilege('service_role','public.mobility_public_coverage_v1(text)','execute') or
    not has_function_privilege('authenticated','public.mobility_public_coverage_v1(text)','execute') or
    (select prosecdef from pg_proc where oid='public.mobility_public_coverage_v1(text)'::regprocedure)
 then raise exception 'coverage grants';end if;
 set local role anon;
 if public.mobility_public_coverage_v1(null) is distinct from '{"uf":null,"rows":[],"ads":{}}'::jsonb or
    public.mobility_public_coverage_v1('XX') is distinct from '{"uf":null,"rows":[],"ads":{}}'::jsonb
 then raise exception 'invalid coverage region';end if;
 foreach uf in array string_to_array('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO',' ') loop
   if jsonb_array_length(public.mobility_brazil_v1(uf))<1 then raise exception 'empty state %',uf;end if;
   if public.mobility_public_coverage_v1(uf)->'rows' is distinct from public.mobility_brazil_v1(uf)
     or public.mobility_public_coverage_v1(uf)->>'uf' is distinct from uf then raise exception 'coverage catalog %',uf;end if;
   total:=total+jsonb_array_length(public.mobility_brazil_v1(uf));
 end loop;
 if total<>5571 or public.mobility_brazil_v1('XX')<>'[]' or public.mobility_brazil_v1(null)<>'[]' then raise exception 'IBGE catalog';end if;
 reset role;
 if mobility_dispatch.driver_city('BA','sao-gabriel','São Gabriel','Mototáxi') is distinct from 'São Gabriel' or
    mobility_dispatch.driver_city('RS','sao-gabriel','Sao Gabriel','Motorista de carro / táxi') is distinct from 'São Gabriel' or
    mobility_dispatch.driver_city('BA','sao-gabriel','Salvador','Mototáxi') is not null or
    mobility_dispatch.driver_city('SP','sao-gabriel','São Gabriel','Mototáxi') is not null or
    mobility_dispatch.driver_city('BA','sao-gabriel','São Gabriel','Motorista de caminhão') is not null
 then raise exception 'area validation';end if;
end $check$;
do $journey$
declare adm uuid:=gen_random_uuid();rider uuid:=gen_random_uuid();driver uuid;listing uuid;
 other_driver uuid:=gen_random_uuid();other_listing uuid:=gen_random_uuid();other_job uuid:=gen_random_uuid();
 photo text;market_count int;coverage jsonb;kind text;job text;state jsonb;candidate jsonb;ride uuid;
begin
 select count(*) into market_count from public.market_cities;
 insert into auth.users(id,instance_id,aud,role,is_sso_user,is_anonymous,email_confirmed_at)
 select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false,clock_timestamp()
 from unnest(array[adm,rider,other_driver]) id;
 insert into public.platform_admins(user_id,admin_role,active) values(adm,'superadmin',true);
 insert into public.discovery_vertical_cities(vertical,state_code,city_key,city_name,enabled)
 values('professionals','RS','sao-gabriel','São Gabriel',true)
 on conflict(vertical,state_code,city_key) do update set enabled=true;
 insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164)
 values(other_listing,other_driver,'professionals','published','Mototáxi do Sul','Apenas para verificar o isolamento entre duas cidades de mesmo nome no banco descartável.','RS','sao-gabriel','São Gabriel','+5555999999999');
 insert into public.discovery_professional_details(listing_id,occupation,service_area) values(other_listing,'Mototáxi','Centro');
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',other_driver::text,true);
 perform public.mobility_dispatch_v1('online',jsonb_build_object('mode','moto','listing',other_listing,'speed',25));
 reset role;
 foreach kind in array array['moto','carro'] loop
  driver:=gen_random_uuid();listing:=gen_random_uuid();photo:=driver||'/'||gen_random_uuid()||'.jpg';
  job:=case when kind='moto' then 'Mototaxista' else 'Taxista' end;
  insert into auth.users(id,instance_id,aud,role,is_sso_user,is_anonymous,email_confirmed_at)
   values(driver,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',false,false,clock_timestamp());
  insert into storage.objects(bucket_id,name,owner_id,metadata)
   values('tamao-discovery-photos',photo,driver::text,'{"mimetype":"image/jpeg"}');
  insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164,photo_urls)
   values(listing,driver,'professionals','draft','Transporte na Bahia','Anúncio apenas para teste no banco descartável, com aprovação pelo administrador.','BA','sao-gabriel','São Gabriel','+5574999999999',array[photo]);
  insert into public.discovery_professional_details(listing_id,occupation,service_area) values(listing,job,'Centro');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',driver::text,true);
  perform public.discovery_transition_listing(listing,'review');
  begin
   perform public.mobility_city_admin_v1('approve',jsonb_build_object('listing',listing,'reason','Não pode aprovar a si mesmo'));
   raise exception 'owner approved self';
  exception when insufficient_privilege then null;end;
  if public.mobility_listed_v1('BA','sao-gabriel',kind) then raise exception 'driver visible before approval';end if;
  perform set_config('request.jwt.claim.sub',adm::text,true);
  if not exists(select from jsonb_array_elements(public.mobility_city_admin_v1('view')->'review') q where q->>'id'=listing::text and (q->>'allowed')::boolean)
    then raise exception 'approval unavailable';end if;
  if coalesce((public.mobility_public_coverage_v1('BA')#>>array['ads','sao-gabriel',kind])::boolean,false)
    then raise exception 'unapproved local driver exposed';end if;
  if kind='moto' then
   if exists(select from public.discovery_admin_city_matrix() c where c.state_code='BA' and c.city_key='sao-gabriel')
    then raise exception 'opened without approval';end if;
   begin
    perform public.mobility_city_admin_v1('approve',jsonb_build_object('listing',listing,'reason','abc'));
    raise exception 'missing reason';
   exception when invalid_parameter_value then null;end;
   if public.mobility_city_admin_v1('view')->'areas' ? 'BA/sao-gabriel' then raise exception 'failed approval left an open city';end if;
  else
   perform public.mobility_city_admin_v1('set',jsonb_build_object('scope','mobility','uf','BA','city','sao-gabriel','enabled',false,'reason','Suspensão preventiva'));
   if exists(select from jsonb_array_elements(public.mobility_city_admin_v1('view')->'review') q where q->>'id'=listing::text and (q->>'allowed')::boolean)
    then raise exception 'paused scope ignored';end if;
   begin
    perform public.mobility_city_admin_v1('approve',jsonb_build_object('listing',listing,'reason','Uma revisão não pode desfazer suspensão'));
    raise exception 'reactivated a suspended city';
   exception when invalid_parameter_value then null;end;
   if public.mobility_public_coverage_v1('BA')->'ads' ? 'sao-gabriel' then raise exception 'paused coverage';end if;
   if public.mobility_listed_v1('BA','sao-gabriel','moto') then raise exception 'stale listing after pause';end if;
   perform public.mobility_city_admin_v1('set',jsonb_build_object('scope','mobility','uf','BA','city','sao-gabriel','enabled',true,'reason','Reativação controlada'));
  end if;
  perform public.mobility_city_admin_v1('approve',jsonb_build_object('listing',listing,'reason','Aprovação de motorista e cidade após conferência'));
  if not (public.mobility_city_admin_v1('view')->'areas' ? 'BA/sao-gabriel')
   then raise exception 'missing scoped city';end if;
  reset role;
  if kind='moto' then
   insert into public.discovery_listings(id,owner_id,vertical,status,title,description,state_code,city_key,city_name,whatsapp_e164,photo_urls)
    values(other_job,driver,'professionals','review','Serviço local de teste','Outra categoria não deve ser habilitada com a primeira corrida da cidade.','BA','sao-gabriel','São Gabriel','+5574999999999',array[photo]);
   insert into public.discovery_professional_details(listing_id,occupation,service_area) values(other_job,'Barbeiro','Centro');
   set local role authenticated;
   if exists(select from jsonb_array_elements(public.mobility_city_admin_v1('view')->'review') q where q->>'id'=other_job::text and (q->>'allowed')::boolean)
    then raise exception 'other occupation exposed';end if;
   begin
    perform public.discovery_transition_listing(other_job,'published','Sem abertura de outros profissionais');
    raise exception 'other professional published';
   exception when invalid_parameter_value then null;end;
   reset role;
  end if;
  set local role anon;
  perform set_config('request.jwt.claim.sub','',true);
  coverage:=public.mobility_public_coverage_v1('BA');
  if coverage is distinct from jsonb_build_object('uf','BA','rows',public.mobility_brazil_v1('BA'),
       'ads',jsonb_build_object('sao-gabriel',jsonb_build_object('moto',true,'carro',kind='carro'))) or
     public.mobility_public_coverage_v1('RS')#>'{ads,sao-gabriel}' is distinct from '{"moto":true,"carro":false}'::jsonb or
     public.mobility_public_coverage_v1('SP')->'ads' ? 'sao-gabriel'
  then raise exception 'advertisements crossed UF or exposed private data'; end if;
  if not public.mobility_listed_v1('BA','sao-gabriel',kind) or public.mobility_listed_v1('SP','sao-gabriel',kind)
   or public.mobility_listed_v1('BA','sao-gabriel','entregas')
   then raise exception 'public area mismatch';end if;
  if not exists(select from public.discovery_public_search(p_vertical=>'professionals',
     p_city_key=>'sao-gabriel',p_state_code=>'BA',p_occupation_query=>case when kind='moto' then 'Mototáxi' else 'Motorista' end
    ) d where d.id=listing) then raise exception 'missing local driver in professional results';end if;
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',rider::text,true);
  state:=public.mobility_dispatch_v1('state','{"area":"BA/sao-gabriel"}');
  if state->'available'<>'[]' or jsonb_array_length(state->'cities')<>1 or state->'cities'->0->>'uf'<>'BA'
    then raise exception 'other-state driver offered';end if;
  if public.mobility_dispatch_v1('state','{"area":""}')->'available'<>'[]' then raise exception 'unscoped default';end if;
  perform set_config('request.jwt.claim.sub',driver::text,true);
  perform public.mobility_dispatch_v1('online',jsonb_build_object('listing',listing,'mode',kind,'speed',25));
  perform set_config('request.jwt.claim.sub',rider::text,true);
  state:=public.mobility_dispatch_v1('state','{"area":"BA/sao-gabriel"}');
  if state->'available' is distinct from jsonb_build_array(jsonb_build_object('mode',kind,'uf','BA','city','sao-gabriel'))
    then raise exception 'wrong state supply';end if;
  if public.mobility_public_coverage_v1('BA') is distinct from coverage
   then raise exception 'driver presence changed a public response';end if;
  candidate:=public.mobility_dispatch_v1('preview',jsonb_build_object('mode',kind,'uf','BA','city','sao-gabriel'));
  if candidate->>'listing' is distinct from listing::text then raise exception 'preview crossed UF';end if;
  candidate:=jsonb_build_object('ticket',gen_random_uuid(),'listing',listing,'mode',kind,'city','sao-gabriel',
   'revision',candidate->>'revision','origin','Centro','destination','Rodoviária');
  if public.mobility_dispatch_v1('call',candidate||'{"uf":"RS"}') is distinct from '{"available":false}'::jsonb then raise exception 'forged state';end if;
  ride:=(public.mobility_dispatch_v1('call',candidate||'{"uf":"BA"}')->>'id')::uuid;
  if ride is null then raise exception 'missing ride';end if;
  perform public.mobility_transition(ride,'cancel');
  perform set_config('request.jwt.claim.sub',driver::text,true);
  perform public.mobility_dispatch_v1('offline','{}');
  reset role;
 end loop;
 if (select count(*) from public.market_cities)<>market_count or
  exists(select from public.discovery_vertical_cities where state_code='BA' and city_key='sao-gabriel' and (vertical<>'professionals' or not mobility_only or changed_by<>adm)) or
  (select count(*) from public.mobility_requests)<>2 or exists(select from public.mobility_push_deliveries)
 then raise exception 'unrelated effects';end if;
end $journey$;
rollback;
