-- The minute schedule, all five timeout paths, locks, time limits and
-- counters stay in place. Only skip when the existing active-order
-- predicate finds no candidates. No order, event, trigger or job is edited.
do $migration$
declare
 target constant oid:='public.process_order_timeouts()'::regprocedure;
 original constant text:='0c07b793fdfcfd56f456bffe29a0a071';
 revised constant text:='46ff93b3d437b6e47dbccfcd7323729a';
 src text; ddl text; patch text; grants aclitem[]; owner_id oid;
begin
 select prosrc,pg_catalog.pg_get_functiondef(oid),proacl,proowner
 into src,ddl,grants,owner_id from pg_catalog.pg_proc
 where oid=target and prosecdef and provolatile='v' and prorettype='jsonb'::regtype
    and proconfig=array['search_path=pg_catalog']
    and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
 if src is null or md5(src) not in (original,revised)
    or has_function_privilege('anon',target,'execute')
    or has_function_privilege('authenticated',target,'execute')
    or not has_function_privilege('service_role',target,'execute') then
  raise exception 'ORDER_WATCHDOG_UNREVIEWED';
 end if;
 if exists(select from pg_catalog.pg_trigger where tgrelid='public.orders'::regclass
     and not tgisinternal and tgenabled<>'D' and tgtype & 1=0 and tgtype & 16=16) then
  raise exception 'ORDER_WATCHDOG_STATEMENT_TRIGGER';
 end if;
 if md5(src)=revised then return;end if;
 patch:=replace(src,$a$begin
  for v_row in$a$,$b$begin
  -- Reuse orders_one_active_per_customer_idx. Every non-terminal
  -- status still enters all five checks, including risk and rescue.
  if exists(select 1 from public.orders where status not in ('SETTLED','CANCELLED')) then
  for v_row in$b$);
 patch:=replace(patch,$a$  return jsonb_build_object($a$,$b$  end if;

  return jsonb_build_object($b$);
 if md5(patch)<>revised or strpos(ddl,src)=0 then raise exception 'ORDER_WATCHDOG_ANCHOR';end if;
 execute replace(ddl,src,patch);
 if not exists(select from pg_catalog.pg_proc where oid=target and md5(prosrc)=revised
   and proowner=owner_id and proacl is not distinct from grants and prosecdef and provolatile='v'
   and proconfig=array['search_path=pg_catalog'])
 then raise exception 'ORDER_WATCHDOG_POSTCHECK';end if;
end
$migration$;
