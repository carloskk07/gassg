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
\ir ../../scripts/studio-money-consent-v1.sql
\ir ../../scripts/studio-money-extras-v1.sql
\ir ../../scripts/studio-money-editions-v1.sql
set local tamao.money_disposable='rollback';
\i :seed_file
drop table pg_temp.studio_release_input;
\i :seed_file
do $test$
declare
 owner_id_v uuid:=gen_random_uuid(); offer_v record; request_id_v uuid:=gen_random_uuid(); order_id_v uuid;
 proof record; sample_v record; pay_v text; ref_v text;
begin
 if (select count(*) from public.studio_sector_offer_approval_candidate_v1)<>218 then raise exception 'BAD_CATALOG_SIZE';end if;
 if has_function_privilege('anon','public.studio_sector_order_terms_v1(uuid,uuid)','execute')
 or has_function_privilege('authenticated','public.studio_sector_order_terms_v1(uuid,uuid)','execute')
 or has_table_privilege('authenticated','public.studio_sector_offer_approval_candidate_v1','select')
 then raise exception 'BAD_TERMS_ACL';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(owner_id_v,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',owner_id_v||'@example.invalid',now(),false,now(),now());
 select * into strict offer_v from public.studio_sector_offer_approval_candidate_v1 where product_key='studio_suite_restaurante';
 if offer_v.price_cents<>590 or offer_v.terms_body not like '%d''Exemplo%' then raise exception 'TERMS_ENCODING';end if;
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true;
 update public.studio_sector_intent_control_candidate_v1 set enabled=true;
 execute 'set local role service_role';
 order_id_v:=public.studio_sector_intent_with_terms_candidate_v1(owner_id_v,request_id_v,offer_v.offer_id,offer_v.product_key,
   offer_v.policy_version,offer_v.terms_version,590,30,offer_v.approval_sha256);
 if order_id_v is null or exists(select 1 from public.studio_sector_order_terms_v1(order_id_v,gen_random_uuid()))
 then raise exception 'TERMS_WRONG_OWNER';end if;
 execute 'reset role';
 begin
  update public.studio_sector_offer_approval_candidate_v1 set terms_body='Editado' where offer_id=offer_v.offer_id;
  raise exception 'UNEXPECTED';
 exception when raise_exception then if sqlerrm<>'STUDIO_APPROVAL_IMMUTABLE' then raise;end if;end;
 begin
  delete from public.studio_sector_offer_approval_candidate_v1 where offer_id=offer_v.offer_id;
  raise exception 'UNEXPECTED';
 exception when raise_exception then if sqlerrm<>'STUDIO_APPROVAL_IMMUTABLE' then raise;end if;end;
 begin
  update public.studio_premium_offers_candidate_v1 set price_cents=1 where id=offer_v.offer_id;
  raise exception 'UNEXPECTED';
 exception when raise_exception then if sqlerrm<>'STUDIO_APPROVED_PRICE_IMMUTABLE' then raise;end if;end;
 begin
  update public.studio_premium_orders_candidate_v1 set terms_version='t2' where id=order_id_v;
  raise exception 'UNEXPECTED';
 exception when raise_exception then if sqlerrm<>'STUDIO_CONSENT_IMMUTABLE' then raise;end if;end;
 update public.studio_sector_offer_approval_candidate_v1 set revoked_at=now() where offer_id=offer_v.offer_id;
 execute 'set local role service_role';
 select * into strict proof from public.studio_sector_order_terms_v1(order_id_v,owner_id_v);
 if proof.terms_body<>offer_v.terms_body or proof.approval_sha256<>offer_v.approval_sha256
 or proof.price_cents<>590 or proof.registered_at is null then raise exception 'TERMS_AFTER_REVOCATION';end if;
 if exists(select 1 from public.studio_sector_approved_offer_candidate_v1(offer_v.product_key)) then raise exception 'REVOKED_PRODUCT_ON_SALE';end if;
 execute 'reset role';
 if exists(select 1 from public.studio_premium_receipts_candidate_v1) or exists(select 1 from public.studio_premium_grants_candidate_v1) then raise exception 'UNEXPECTED_PAYMENT';end if;
 -- Exercise the same ledger from an actual offline tool through reversal.
 if (select count(*) from public.studio_sector_offer_approval_candidate_v1 where product_key like 'studio\_micro\_%' escape '\')<>118 then raise exception 'BAD_OFFLINE_SIZE';end if;
 if (select count(*) from pg_temp.offline_sample)<>2 then raise exception 'MISSING_SAMPLES';end if;
 for sample_v in select * from pg_temp.offline_sample loop
 select * into strict offer_v from public.studio_sector_offer_approval_candidate_v1 where product_key=sample_v.sku;
 pay_v:=case when sample_v.sku='studio_micro_dividir_conta' then '1234567890' else '1234567891' end;
 if offer_v.price_cents<>290 or offer_v.duration_days<>30 then raise exception 'EXTRA_PRICE';end if;
 update public.studio_premium_controls_candidate_v1 set delivery_enabled=true;
 update public.studio_sector_intent_control_candidate_v1 set checkout_ready=true,delivery_ready=true,recovery_ready=true;
 execute 'set local role service_role';
 order_id_v:=public.studio_sector_intent_with_terms_candidate_v1(owner_id_v,gen_random_uuid(),offer_v.offer_id,offer_v.product_key,
   offer_v.policy_version,offer_v.terms_version,290,30,offer_v.approval_sha256);
 ref_v:=public.studio_premium_anchor_candidate_v1(order_id_v,owner_id_v,'123456789');
 if public.studio_premium_claim_issuance_candidate_v1(order_id_v,owner_id_v,'123456789')<>'acquired' then raise exception 'EXTRA_ISSUANCE';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(order_id_v,owner_id_v,offer_v.product_key,sample_v.sha,1,sample_v.payload)<>'blocked'
 then raise exception 'EXTRA_UNPAID';end if;
 perform public.studio_premium_record_receipt_candidate_v1(order_id_v,owner_id_v,ref_v,'123456789',pay_v,repeat(case when pay_v='1234567890' then 'c' else 'a' end,64),'BRL',290,'confirmed',0,false,clock_timestamp());
 if public.studio_sector_package_recoverable_commit_candidate_v1(order_id_v,gen_random_uuid(),offer_v.product_key,sample_v.sha,1,sample_v.payload)<>'unavailable'
 then raise exception 'EXTRA_OWNER';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(order_id_v,owner_id_v,offer_v.product_key,sample_v.sha,1,sample_v.payload)<>'delivered'
 then raise exception 'EXTRA_DELIVERY';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(order_id_v,owner_id_v,offer_v.product_key,sample_v.sha,1,sample_v.payload)<>'replayed'
 then raise exception 'EXTRA_REPLAY';end if;
 if public.studio_sector_package_recover_candidate_v1(order_id_v,owner_id_v,offer_v.product_key) is distinct from jsonb_build_object('sha256',sample_v.sha,'payload',sample_v.payload)
 or public.studio_sector_package_recover_candidate_v1(order_id_v,gen_random_uuid(),offer_v.product_key) is not null
 or public.studio_sector_package_recover_candidate_v1(order_id_v,owner_id_v,'studio_micro_ajustar_receita') is not null
 then raise exception 'EXTRA_BYTES';end if;
 perform public.studio_premium_record_receipt_candidate_v1(order_id_v,owner_id_v,ref_v,'123456789',pay_v,repeat(case when pay_v='1234567890' then 'd' else 'b' end,64),'BRL',290,'refunded',290,false,null);
 if public.studio_sector_package_recover_candidate_v1(order_id_v,owner_id_v,offer_v.product_key) is not null then raise exception 'EXTRA_REFUND';end if;
 execute 'reset role';
 end loop;
 raise notice 'STUDIO_OFFLINE_ZIP_LEDGER_OK';
 raise notice 'STUDIO_MONEY_CONSENT_OK';
end $test$;
rollback;
