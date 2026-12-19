-- Reduce idle Edge calls without altering the two-minute schedule, queue
-- ownership, lease expiry, source triggers, credentials, or settlement code.
-- Only the audited dispatcher and its matching claim contract are accepted.
do $migration$
declare
 target constant oid:='public.platform_payment_reconciliation_tick()'::regprocedure;
 anchor constant text:=$anchor$ select decrypted_secret into v_token from vault.decrypted_secrets where name='tamao_payment_reconciliation_token_v1';$anchor$;
 guard constant text:=$guard$ -- Avoid an HTTP dispatch with nothing to claim. A small margin covers
 -- handoff latency. The Edge worker still enforces the actual due time.
 if not exists(
  select 1 from public.platform_payment_reconciliation_queue q
  where q.next_check_at <= statement_timestamp()+interval '15 seconds'
    and (q.lease_until is null or q.lease_until <= statement_timestamp()+interval '15 seconds')
 ) then return false; end if;
$guard$;
 before_src text; ddl text; grants aclitem[];
begin
 if not exists(select from pg_catalog.pg_proc
    where oid='public.platform_payment_reconciliation_claim(integer)'::regprocedure
      and md5(prosrc)='a043b58a4aaa9cf5230f46c3300b2aa3') then
   raise exception 'RECONCILE_UNREVIEWED_CLAIM';
 end if;
 select prosrc,pg_catalog.pg_get_functiondef(oid),proacl into before_src,ddl,grants
 from pg_catalog.pg_proc where oid=target and prosecdef and provolatile='v'
   and proconfig=array['search_path=pg_catalog'] and prorettype='boolean'::regtype
   and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
 if before_src is null or md5(before_src) not in ('e04c59eca60bfb96a4eafc0ff34d59b0','21db60913a1af086fe97906a28da6032')
   or has_function_privilege('anon',target,'execute')
   or has_function_privilege('authenticated',target,'execute')
   or has_function_privilege('service_role',target,'execute') then
   raise exception 'RECONCILE_UNREVIEWED_DISPATCHER';
 end if;
 if md5(before_src)='21db60913a1af086fe97906a28da6032' then return;end if;
 if md5(replace(before_src,anchor,guard||anchor))<>'21db60913a1af086fe97906a28da6032'
     or strpos(ddl,before_src)=0 then raise exception 'RECONCILE_IDLE_ANCHOR';end if;
 execute replace(ddl,anchor,guard||anchor);
 if not exists(select from pg_catalog.pg_proc where oid=target
   and md5(prosrc)='21db60913a1af086fe97906a28da6032' and prosecdef and provolatile='v'
   and proconfig=array['search_path=pg_catalog'] and proacl is not distinct from grants)
 then raise exception 'RECONCILE_IDLE_POSTCHECK';end if;
end
$migration$;
