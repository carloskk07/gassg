-- Closed installation proof. No fixtures in this package.
do $postcheck$
declare r text; f regprocedure;
begin
 if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready) or (select count(*) from public.studio_sector_intent_control_candidate_v1)<>1 then raise exception 'SECTOR_FINANCE_POST_GATE';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled) then raise exception 'SECTOR_FINANCE_POST_FINANCIAL_GATE';end if;
 if exists(select 1 from public.studio_sector_package_delivery_candidate_v1) or exists(select 1 from public.studio_premium_orders_candidate_v1) or exists(select 1 from public.studio_premium_receipts_candidate_v1) or exists(select 1 from public.studio_premium_grants_candidate_v1) or exists(select 1 from public.studio_premium_issuance_claims_candidate_v1) or exists(select 1 from public.studio_sector_offer_approval_candidate_v1) then raise exception 'SECTOR_FINANCE_POST_NONEMPTY';end if;
 if not (select relrowsecurity from pg_class where oid='public.studio_sector_package_delivery_candidate_v1'::regclass) then raise exception 'SECTOR_FINANCE_POST_RLS';end if;
 foreach r in array array['anon','authenticated','service_role','tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   if has_table_privilege(r,'public.studio_sector_package_delivery_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'SECTOR_FINANCE_POST_WRITE %',r;end if;
   if has_table_privilege(r,'public.studio_sector_package_delivery_candidate_v1','SELECT')<>(r in ('service_role','tamao_backup','supabase_read_only_user')) then raise exception 'SECTOR_FINANCE_POST_READ %',r;end if;
   if has_function_privilege(r,'public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','EXECUTE') or has_function_privilege(r,'studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','EXECUTE') then raise exception 'SECTOR_FINANCE_POST_LEGACY_WRITER %',r;end if;
   foreach f in array array['public.studio_sector_finance_product_candidate_v1(text)'::regprocedure,'public.studio_premium_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text)'::regprocedure,'public.studio_premium_net_status_candidate_v1(uuid,uuid)'::regprocedure,'public.studio_premium_net_context_candidate_v1(uuid,uuid)'::regprocedure,'public.studio_premium_realize_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text)'::regprocedure,'public.studio_premium_realization_status_candidate_v1(uuid,uuid)'::regprocedure,'public.studio_premium_network_source_candidate_v1(uuid)'::regprocedure,'public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)'::regprocedure,'studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)'::regprocedure,'public.studio_sector_package_recover_candidate_v1(uuid,uuid,text)'::regprocedure,'public.studio_premium_claim_issuance_candidate_v1(uuid,uuid,text)'::regprocedure] loop
    if has_function_privilege(r,f,'EXECUTE')<>(r='service_role') then raise exception 'SECTOR_FINANCE_POST_RPC % %',r,f;end if;
   end loop;
  end if;
 end loop;
 if not exists(select 1 from pg_trigger where tgrelid='public.studio_premium_grants_candidate_v1'::regclass and tgname='studio_sector_block_unimplemented_grant' and tgenabled='O') then raise exception 'SECTOR_FINANCE_POST_FENCE';end if;
 if not exists(select 1 from pg_attribute where attrelid='public.studio_sector_package_delivery_candidate_v1'::regclass and attname='recovery_payload' and atttypid='jsonb'::regtype and not attisdropped) then raise exception 'SECTOR_FINANCE_POST_PAYLOAD';end if;
 if not public.studio_sector_finance_product_candidate_v1('studio_suite_restaurante') or not public.studio_sector_finance_product_candidate_v1('studio_planner_laboratorio_protese') or public.studio_sector_finance_product_candidate_v1('studio_campaign_restaurante') or public.studio_sector_finance_product_candidate_v1('studio_extra_projects') or public.studio_sector_finance_product_candidate_v1(null) then raise exception 'SECTOR_FINANCE_POST_ALLOWLIST';end if;
 if position('recovery_payload' in pg_get_functiondef('public.studio_premium_realize_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,text,text)'::regprocedure))=0 then raise exception 'SECTOR_FINANCE_POST_REALIZATION';end if;
 raise notice 'SECTOR_FINANCE_INSTALL_POST_OK';
end $postcheck$;
