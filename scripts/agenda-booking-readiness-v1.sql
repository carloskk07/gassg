-- Apply immediately after agenda-global-booking-guard-v1.sql. This changes
-- only the reviewed RPC fingerprint, never grants, policies or launch flags.
-- The two booking bodies differ from their November migrations exclusively
-- by the customer-scoped transaction lock ahead of the existing page lock.
do $review$
declare
 old_rpc constant text := 'a2541222631102b9b6766d1f36784893';
 new_rpc constant text := '358cad6f5cf073d94b630948a7331371';
 expected constant jsonb := jsonb_build_object('rpcCount',56,'tableCount',18,
   'rpcDigest',new_rpc,'tableDigest','da666df0fb875fc8066c156483b5e9d8');
 gate constant oid := 'public.platform_launch_readiness()'::regprocedure;
 inspector constant oid := 'public.tamao_launch_acl_posture_v1()'::regprocedure;
 prior text; ddl text; current_acl aclitem[]; prior_control jsonb;
 report jsonb; original jsonb;
begin
 if not exists(select from pg_catalog.pg_proc where oid=inspector
    and not prosecdef and md5(prosrc)='5c43f1c010f95d17ac63d11f7a49834d'
    and proconfig=array['search_path=pg_catalog, public']) then
   raise exception 'AGENDA_REVIEW_INSPECTOR_MISMATCH';
 end if;
 select md5(prosrc),pg_catalog.pg_get_functiondef(oid),proacl into prior,ddl,current_acl
 from pg_catalog.pg_proc where oid=gate and prosecdef and provolatile='s'
   and proconfig=array['search_path=pg_catalog']
   and prorettype='jsonb'::regtype and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
 if prior is null or prior not in ('2698728d2c747bdc380dbd3abf375456','82f4e9b99207695ac2a235a5f33eefcc')
    or has_function_privilege('anon',gate,'EXECUTE')
    or has_function_privilege('authenticated',gate,'EXECUTE')
    or not has_function_privilege('service_role',gate,'EXECUTE') then
   raise exception 'AGENDA_REVIEW_UNKNOWN_GATE';
 end if;
 if public.tamao_launch_acl_posture_v1() is distinct from expected then
   raise exception 'AGENDA_REVIEW_UNEXPECTED_INVENTORY';
 end if;
 if (select count(*) from pg_catalog.pg_proc where pronamespace='public'::regnamespace
     and prosecdef and proconfig=array['search_path=pg_catalog']
     and not has_function_privilege('anon',oid,'EXECUTE')
     and has_function_privilege('authenticated',oid,'EXECUTE')
     and has_function_privilege('service_role',oid,'EXECUTE')
     and (proname,md5(prosrc)) in (
       ('agenda_book_slot','86a08d3577fc825cdb0cf6ccbda389cf'),
       ('agenda_book_staff_slot','7f5b7b333a11dcefe16c6e2831257d62')))<>2 then
   raise exception 'AGENDA_REVIEW_BOOKING_VERSION';
 end if;
 select to_jsonb(c) into prior_control from public.platform_launch_control c where singleton;
 original:=public.platform_launch_readiness();
 if prior='2698728d2c747bdc380dbd3abf375456' then
   if length(ddl)-length(replace(ddl,old_rpc,''))<>32
      or strpos(ddl,new_rpc)<>0
      or not coalesce((original->'securityBlockers') ? 'admin_rpc_browser_exposure',false) then
     raise exception 'AGENDA_REVIEW_MISSING_ANCHOR';
   end if;
   execute replace(ddl,old_rpc,new_rpc);
 end if;
 report:=public.platform_launch_readiness();
 if not exists(select from pg_catalog.pg_proc where oid=gate and prosecdef
    and md5(prosrc)='82f4e9b99207695ac2a235a5f33eefcc'
    and proacl is not distinct from current_acl and proconfig=array['search_path=pg_catalog'])
   or public.tamao_launch_acl_posture_v1() is distinct from expected
   or (report->'securityBlockers') is distinct from ((original->'securityBlockers')-'admin_rpc_browser_exposure')
   or report->'warnings' is distinct from original->'warnings'
   or prior_control is distinct from (select to_jsonb(c) from public.platform_launch_control c where singleton)
   or prior_control is null then
   raise exception 'AGENDA_REVIEW_POSTCONDITION';
 end if;
end
$review$;
