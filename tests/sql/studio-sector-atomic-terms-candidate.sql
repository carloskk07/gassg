\set ON_ERROR_STOP on
begin;
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='tamao_backup') then create role tamao_backup nologin;end if;
 if not exists(select 1 from pg_roles where rolname='supabase_read_only_user') then create role supabase_read_only_user nologin;end if;
end $roles$;
\ir ../../scripts/releases/20261130151110_studio_premium_release_v1.sql
\ir ../../scripts/releases/20261204121906_studio_premium_intent_upgrade_v1.sql
\ir ../../scripts/studio-sector-install-preflight-candidate.sql
\ir ../../scripts/studio-sector-commercial-intent-candidate.sql
\ir ../../scripts/studio-sector-install-postcheck-candidate.sql
\ir ../../scripts/studio-sector-delivery-install-preflight-candidate.sql
\ir ../../scripts/studio-sector-pix-claim-candidate.sql
\ir ../../scripts/studio-sector-package-delivery-candidate.sql
\ir ../../scripts/studio-sector-delivery-install-postcheck-candidate.sql
\ir ../../scripts/studio-sector-package-recovery-candidate.sql
\ir ../../scripts/studio-sector-finance-candidate.sql
\ir ../../scripts/studio-sector-atomic-terms-candidate.sql
do $test$
declare a uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); o uuid; product text:='studio_suite_restaurante'; digest text:=repeat('a',64);
begin
 if has_function_privilege('anon','public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text)','EXECUTE') or has_function_privilege('authenticated','public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text)','EXECUTE') or has_function_privilege('service_role','public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)','EXECUTE') or has_function_privilege('service_role','studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)','EXECUTE') then raise exception 'SECTOR_TERMS_ACL';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',a||'@example.org',now(),false,now(),now());
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values(f,product,'p1','t1',590,30);
 insert into public.studio_sector_offer_approval_candidate_v1 values(f,product,'p1','t1',590,30,digest,now(),null);
 execute 'set local role service_role';
 begin perform public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,30,digest);raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true;
 update public.studio_sector_intent_control_candidate_v1 set enabled=true;
 execute 'set local role service_role';
 begin perform public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',591,30,digest);raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 begin perform public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,31,digest);raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 begin perform public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,30,repeat('b',64));raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 if exists(select 1 from public.studio_premium_orders_candidate_v1) then raise exception 'SECTOR_TERMS_PREMATURE_ORDER';end if;
 o:=public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,30,digest);
 if public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,30,digest)<>o or (select count(*) from public.studio_premium_orders_candidate_v1 where id=o and owner_id=a)<>1 then raise exception 'SECTOR_TERMS_REPLAY';end if;
 execute 'reset role';
 update public.studio_sector_offer_approval_candidate_v1 set approval_sha256=repeat('b',64) where offer_id=f;
 execute 'set local role service_role';
 begin perform public.studio_sector_intent_with_terms_candidate_v1(a,k,f,product,'p1','t1',590,30,digest);raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 execute 'reset role';
 raise notice 'STUDIO_SECTOR_ATOMIC_TERMS_OK';
end $test$;
rollback;
