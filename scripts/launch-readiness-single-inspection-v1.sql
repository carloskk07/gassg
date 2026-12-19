-- Run after agenda-booking-readiness-v1.sql. The STABLE inspector already
-- returns both digests in a single JSON object. Use a function-local variable
-- for this invocation only. Do not persist results or skip any ACL checks.
do $once$
declare
 gate constant oid := 'public.platform_launch_readiness()'::regprocedure;
 inspected constant oid := 'public.tamao_launch_acl_posture_v1()'::regprocedure;
 previous constant text := '82f4e9b99207695ac2a235a5f33eefcc';
 revised constant text := 'fe70d300218beaa9d3baab61d9d99077';
 original text; ddl text; new_body text; privileges aclitem[]; analysis jsonb;
begin
 if not exists(select from pg_catalog.pg_proc where oid=inspected and provolatile='s'
   and not prosecdef and md5(prosrc)='5c43f1c010f95d17ac63d11f7a49834d'
   and proconfig=array['search_path=pg_catalog, public']) then
   raise exception 'INSPECTION_UNKNOWN_SOURCE';
 end if;
 select prosrc,pg_catalog.pg_get_functiondef(oid),proacl,
   replace(replace(replace(prosrc,
    '  v_supply jsonb;',E'  v_supply jsonb;\n  v_posture jsonb;'),
    '  if (public.tamao_launch_acl_posture_v1()->>''tableDigest'')',
    E'  v_posture:=public.tamao_launch_acl_posture_v1();\n  if (v_posture->>''tableDigest'')'),
    '  if (public.tamao_launch_acl_posture_v1()->>''rpcDigest'')',
    '  if (v_posture->>''rpcDigest'')')
 into original,ddl,privileges,new_body
 from pg_catalog.pg_proc where oid=gate and prosecdef and provolatile='s'
   and proconfig=array['search_path=pg_catalog'] and prorettype='jsonb'::regtype
   and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
 if original is null or md5(original) not in (previous,revised)
   or has_function_privilege('anon',gate,'EXECUTE')
   or has_function_privilege('authenticated',gate,'EXECUTE')
   or not has_function_privilege('service_role',gate,'EXECUTE') then
   raise exception 'INSPECTION_UNKNOWN_GATE';
 end if;
 if md5(original)=revised then return;end if;
 if md5(new_body)<>revised or strpos(ddl,original)=0 then
   raise exception 'INSPECTION_BODY_MISMATCH';
 end if;
 analysis:=public.platform_launch_readiness();
 -- Disposable databases have no portal attestation. Preserve that state.
 if ((analysis->'securityBlockers')-'live_portals_verification_required') is distinct from '[]'::jsonb then
   raise exception 'INSPECTION_CHECK_CURRENT_BLOCKERS';
 end if;
 execute replace(ddl,original,new_body);
 if not exists(select from pg_catalog.pg_proc where oid=gate and prosecdef
   and provolatile='s' and proconfig=array['search_path=pg_catalog']
   and proacl is not distinct from privileges and md5(prosrc)=revised)
   or analysis is distinct from public.platform_launch_readiness() then
   raise exception 'INSPECTION_REPORT_MISMATCH';
 end if;
end
$once$;
