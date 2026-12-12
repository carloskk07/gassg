-- Keep backup access read-only; do not grant execution of transactional writers.
do $acl$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on function public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text) from %I',r);
  end if;
 end loop;
end $acl$;
do $verify$
declare f regprocedure; r text; intended boolean;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready) then raise exception 'SECTOR_FINAL_POST_GATE';end if;
 if exists(select 1 from public.studio_premium_orders_candidate_v1) or exists(select 1 from public.studio_premium_receipts_candidate_v1) or exists(select 1 from public.studio_sector_offer_approval_candidate_v1) or exists(select 1 from public.studio_premium_grants_candidate_v1) or exists(select 1 from public.studio_sector_package_delivery_candidate_v1) then raise exception 'SECTOR_FINAL_POST_NONEMPTY';end if;
 foreach f in array array['public.studio_premium_reconcile_page_candidate_v1(text,uuid,integer)'::regprocedure,'public.studio_premium_admin_summary_candidate_v1(uuid,integer)'::regprocedure] loop
  if position('studio_sector_finance_product_candidate_v1(f.product_key)' in pg_get_functiondef(f))=0 then raise exception 'SECTOR_FINAL_POST_FILTER %',f;end if;
 end loop;
 foreach f in array array['public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text)'::regprocedure,'public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure,'studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure] loop
  foreach r in array array['anon','authenticated','service_role','tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=r) then
    intended:=r='service_role' and f='public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text)'::regprocedure;
    if has_function_privilege(r,f,'EXECUTE')<>intended then raise exception 'SECTOR_FINAL_POST_ACL % %',r,f;end if;
   end if;
  end loop;
 end loop;
 if public.studio_premium_reconcile_page_candidate_v1('net',null,2)->>'enabled' is distinct from 'false' then raise exception 'SECTOR_FINAL_POST_WORKER';end if;
 raise notice 'STUDIO_SECTOR_FINAL_INSTALL_POST_OK';
end $verify$;
