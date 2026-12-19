-- Keep the global switch first, then the unchanged eligibility query.
-- Run the five Studio checks only before an actual delivery dispatch.
-- Does not change schedules, leases, delivery rules or payment state.
do $migration$
declare
 target constant oid:='public.studio_bundle_delivery_tick_v2()'::regprocedure;
 src text; ddl text; patched text; grants aclitem[]; owner_id oid;
begin
 if not exists(select from pg_catalog.pg_proc
   where oid='public.studio_bundle_operational_ready_v1()'::regprocedure
     and provolatile='s' and md5(prosrc)='5b70ecead29e82898d5ae5d42378e4e3')
 or not exists(select from pg_catalog.pg_proc
   where oid='public.studio_bundle_delivery_claim_v2()'::regprocedure
     and md5(prosrc)='3cffbb09055bfaa81188bab5f19ceb75') then
  raise exception 'STUDIO_DELIVERY_UNREVIEWED_DEPENDENCIES';
 end if;
 select prosrc,pg_catalog.pg_get_functiondef(oid),proacl,proowner
 into src,ddl,grants,owner_id from pg_catalog.pg_proc
 where oid=target and prosecdef and provolatile='v' and prorettype='boolean'::regtype
   and proconfig=array['search_path=pg_catalog']
   and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
 if src is null or md5(src) not in ('d6fdcbc8cc66e01dc8f8855be79269b0','084a2a8c25aab753b66159e5649ff5d1')
    or has_function_privilege('anon',target,'execute')
    or has_function_privilege('authenticated',target,'execute')
    or has_function_privilege('service_role',target,'execute') then
  raise exception 'STUDIO_DELIVERY_UNREVIEWED_DISPATCHER';
 end if;
 if md5(src)='084a2a8c25aab753b66159e5649ff5d1' then return;end if;
 patched:=replace(src,$a$
 or not public.studio_bundle_operational_ready_v1() then return false;end if;$a$,' then return false;end if;');
 patched:=replace(patched,' select decrypted_secret into v_token',$moved$ -- Only inspect the five release controls when a delivery is due.
 if not public.studio_bundle_operational_ready_v1() then return false;end if;
 select decrypted_secret into v_token$moved$);
 if md5(patched)<>'084a2a8c25aab753b66159e5649ff5d1' or strpos(ddl,src)=0 then
  raise exception 'STUDIO_DELIVERY_ANCHOR';
 end if;
 execute replace(ddl,src,patched);
 if not exists(select from pg_catalog.pg_proc where oid=target and md5(prosrc)='084a2a8c25aab753b66159e5649ff5d1'
     and proowner=owner_id and proacl is not distinct from grants and prosecdef and provolatile='v'
     and proconfig=array['search_path=pg_catalog']) then
  raise exception 'STUDIO_DELIVERY_POSTCHECK';
 end if;
end
$migration$;
