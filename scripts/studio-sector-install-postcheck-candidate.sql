-- Read-only post-install assertions. No fixture data in the generated package.
do $verify$
declare t text;r text;f regprocedure;
begin
 if (select count(*) from public.studio_sector_intent_control_candidate_v1)<>1 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled) then raise exception 'SECTOR_POST_GATE';end if;
 if exists(select 1 from public.studio_sector_offer_approval_candidate_v1) or exists(select 1 from public.studio_premium_offers_candidate_v1) or exists(select 1 from public.studio_premium_orders_candidate_v1) or exists(select 1 from public.studio_premium_receipts_candidate_v1) or exists(select 1 from public.studio_premium_grants_candidate_v1) then raise exception 'SECTOR_POST_NONEMPTY';end if;
 foreach t in array array['studio_sector_offer_approval_candidate_v1','studio_sector_intent_control_candidate_v1'] loop
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then raise exception 'SECTOR_POST_RLS';end if;
  foreach r in array array['anon','authenticated'] loop
   if has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'SECTOR_POST_BROWSER_TABLE % %',r,t;end if;
  end loop;
  foreach r in array array['service_role','tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=r) and (not has_table_privilege(r,'public.'||t,'SELECT') or has_table_privilege(r,'public.'||t,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) then raise exception 'SECTOR_POST_TABLE_ACL % %',r,t;end if;
  end loop;
 end loop;
 foreach f in array array['public.studio_sector_approved_offer_candidate_v1(text)'::regprocedure,'public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure,'studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)'::regprocedure,'public.studio_sector_block_unimplemented_grant_candidate_v1()'::regprocedure] loop
  if not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'SECTOR_POST_RPC_SERVICE';end if;
  foreach r in array array['anon','authenticated','tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=r) and has_function_privilege(r,f,'EXECUTE') then raise exception 'SECTOR_POST_RPC_ACL % %',r,f;end if;
  end loop;
 end loop;
 if not exists(select 1 from pg_trigger where tgrelid='public.studio_premium_grants_candidate_v1'::regclass and tgname='studio_sector_block_unimplemented_grant' and tgenabled='O') then raise exception 'SECTOR_POST_TRIGGER';end if;
 if exists(select 1 from public.studio_sector_approved_offer_candidate_v1('studio_suite_restaurante')) then raise exception 'SECTOR_POST_OFFER';end if;
 raise notice 'STUDIO_SECTOR_INSTALL_POST_OK: closed gate, empty ledger, RLS and ACL, grant fence';
end $verify$;
