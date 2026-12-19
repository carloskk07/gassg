-- Stable, per-statement results only. No stored cache, extra RPC, grants or
-- changes to merchant approval, financial or order/quote authorization.
do $install$
declare
 snap constant oid:='public.admin_merchant_readiness_snapshot(uuid)'::regprocedure;
 supply constant oid:='public.market_supply_status()'::regprocedure;
 item oid; src text; dst text; ddl text; acl aclitem[]; base text; revised text;
 before_supply jsonb:=public.market_supply_status();
begin
 foreach item in array array[snap,supply] loop
   select prosrc,pg_catalog.pg_get_functiondef(oid),proacl into src,ddl,acl
   from pg_catalog.pg_proc where oid=item and prosecdef and provolatile='s'
     and proconfig=array['search_path=pg_catalog'] and prorettype='jsonb'::regtype
     and prolang=(select oid from pg_catalog.pg_language where lanname='plpgsql');
   if item=snap then
     base:='79fa899663b4c903955649391cab8f50'; revised:='d3147acefb4a639baa5114aab804d77c';
     -- Prevent the planner inlining the same catalog and payment checks
     -- into individual output fields, offer readiness and next action.
     dst:=replace(src,'with readiness as (','with readiness as materialized (');
   else
     base:='9208ee91c7a9c70fa5ef2dcc7d268a08'; revised:='7431cbb3d0e558cb20072e290f644793';
     dst:=$body$
declare
  v_configured integer:=0;
  v_available integer:=0;
  v_products jsonb:='[]'::jsonb;
begin
  -- Evaluate the same eligible merchants once. Availability additionally
  -- requires a fresh, stocked price on the SAME compliant product.
  with candidates as materialized (
    select m.id,
      (m.online and m.accepts_citywide
       and m.last_seen_at>=statement_timestamp()-interval '10 minutes'
       and m.delivery_fee_confirmed_at>=statement_timestamp()-interval '24 hours') as ready
    from public.merchants m
    where m.status='active'
      and public.merchant_allowed_in_operation_mode(m.id)
      and public.merchant_has_compliant_catalog_item(m.id)
  )
  select count(distinct m.id),
    count(distinct m.id) filter(where m.ready and ci.available_stock>0
        and ci.price_confirmed_at>=statement_timestamp()-interval '24 hours'),
    coalesce(jsonb_agg(distinct ci.product_code order by ci.product_code),'[]'::jsonb)
  into v_configured,v_available,v_products
  from candidates m
  join public.catalog_items ci on ci.merchant_id=m.id
  where ci.active and ci.price_cents>0
    and public.merchant_basket_compliance_current(m.id,array[ci.product_code]);

  return jsonb_build_object(
    'realSupplyConfigured',v_configured>0,
    'configuredMerchantCount',v_configured,
    'availableNow',v_available>0,
    'availableMerchantCount',v_available,
    'productCodes',v_products
  );
end;
$body$;
   end if;
   if src is null or md5(src) not in (base,revised)
     or has_function_privilege('anon',item,'EXECUTE')
     or has_function_privilege('authenticated',item,'EXECUTE')
     or not has_function_privilege('service_role',item,'EXECUTE') then
     raise exception 'CATALOG_REUSE_UNKNOWN_VERSION';
   end if;
   if md5(src)=revised then continue;end if;
   if md5(dst)<>revised or strpos(ddl,src)=0 then raise exception 'CATALOG_REUSE_BAD_DELTA';end if;
   execute replace(ddl,src,dst);
   if not exists(select from pg_catalog.pg_proc where oid=item and prosecdef
      and proconfig=array['search_path=pg_catalog'] and provolatile='s'
      and proacl is not distinct from acl and md5(prosrc)=revised)
   then raise exception 'CATALOG_REUSE_CHANGED_CONTRACT';end if;
 end loop;
 if before_supply is distinct from public.market_supply_status()
 then raise exception 'CATALOG_REUSE_CHANGED_SUPPLY';end if;
end
$install$;
