-- One public lookup per UF. Only public advertisements, never shifts,
-- counts, identifiers, contact details, precise locations or bookings.
-- Keep the original catalog and single-mode RPCs available to older clients.
create function public.mobility_public_coverage_v1(p_uf text) returns jsonb
language sql stable security invoker set search_path=pg_catalog as $coverage$
 with places as materialized (
  select public.mobility_brazil_v1(p_uf) as rows
 ), transport as (
  select l.city_key,
   case when d.occupation ~* '(motot[aá]xi|moto.?taxi)' then 'moto'
        when d.occupation ~* '(motorista|t[aá]xi|taxista)' then 'carro' end as service
  from public.discovery_listings l
  join public.discovery_professional_details d on d.listing_id=l.id
  join public.discovery_vertical_cities c on c.vertical=l.vertical and c.state_code=l.state_code
    and c.city_key=l.city_key and c.enabled
  where l.vertical='professionals' and l.status='published' and l.state_code=p_uf
   and l.city_key in (select item->>2 from places, jsonb_array_elements(places.rows) item)
 ), flags as (
  select city_key, jsonb_build_object('moto',bool_or(service='moto'),'carro',bool_or(service='carro')) as modes
  from transport where service is not null group by city_key
 )
 select jsonb_build_object('uf',case when jsonb_array_length(places.rows)>0 then p_uf end,'rows',places.rows,
  'ads',coalesce((select jsonb_object_agg(city_key,modes) from flags),'{}'::jsonb))
 from places
$coverage$;
revoke all on function public.mobility_public_coverage_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.mobility_public_coverage_v1(text) to anon,authenticated;
