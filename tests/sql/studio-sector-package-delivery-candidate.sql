\set ON_ERROR_STOP on
-- Only disposable CI. The existing ledger/receipt bridge and private writer are real candidate SQL.
begin;
\ir ../../scripts/studio-premium-ledger-candidate.sql
\ir ../../scripts/studio-premium-guarded-intent-candidate.sql
\ir ../../scripts/studio-premium-receipt-bridge-candidate.sql
\ir ../../scripts/studio-premium-release-intent-fence-candidate.sql
\ir ../../scripts/studio-sector-commercial-intent-candidate.sql
\ir ../../scripts/studio-sector-pix-claim-candidate.sql
\ir ../../scripts/studio-sector-package-delivery-candidate.sql
do $proof$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); o uuid; ref text; product text:='studio_suite_restaurante';
begin
 if has_function_privilege('authenticated','public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)','EXECUTE') or has_table_privilege('service_role','public.studio_sector_offer_approval_candidate_v1','INSERT,UPDATE,DELETE') or has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT') then raise exception 'SECTOR_ACL';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',a||'@example.org',now(),false,now(),now()),(b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',b||'@example.org',null,false,now(),now());
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values(f,product,'p1','t1',990,30);
 begin insert into public.studio_premium_offers_candidate_v1(product_key,policy_version,terms_version,price_cents,duration_days) values('studio_suite_unknown','p1','t1',990,30);raise exception 'UNKNOWN_ACCEPTED';exception when check_violation then null;end;
 insert into public.studio_sector_offer_approval_candidate_v1 values(f,product,'p1','t1',990,30,repeat('a',64),now(),null);
 execute 'set local role service_role';
 if exists(select 1 from public.studio_sector_approved_offer_candidate_v1(product)) then raise exception 'GATE_OPEN';end if;
 begin perform public.studio_sector_intent_candidate_v1(a,k,f,product,'p1','t1');raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true;
 update public.studio_sector_intent_control_candidate_v1 set enabled=true;
 execute 'set local role service_role';
 if (select count(*) from public.studio_sector_approved_offer_candidate_v1(product))<>1 then raise exception 'APPROVED_MISSING';end if;
 begin perform public.studio_sector_intent_candidate_v1(b,k,f,product,'p1','t1');raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_IDENTITY' then raise;end if;end;
 begin perform public.studio_sector_intent_candidate_v1(a,k,f,product,'p1','wrong');raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
 o:=public.studio_sector_intent_candidate_v1(a,k,f,product,'p1','t1');
 if public.studio_sector_intent_candidate_v1(a,k,f,product,'p1','t1')<>o then raise exception 'REPLAY';end if;
 begin perform public.studio_sector_intent_candidate_v1(a,gen_random_uuid(),f,product,'p1','t1');raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_ORDER_EXISTS' then raise;end if;end;
 if (select count(*) from public.studio_premium_orders_candidate_v1 where id=o and owner_id=a and offer_id=f)<>1 then raise exception 'CANONICAL_ORDER_MISSING';end if;
 if public.studio_premium_active_candidate_v1(a,product) then raise exception 'UNPAID_ACTIVE';end if;
 ref:=public.studio_premium_anchor_candidate_v1(o,a,'123456789');
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'disabled' then raise exception 'SECTOR_PIX_DEFAULT_GATE';end if;
 execute 'reset role';
 update public.studio_sector_intent_control_candidate_v1 set checkout_ready=true;
 execute 'set local role service_role';
 if public.studio_premium_claim_issuance_candidate_v1(o,b,'123456789')<>'unavailable' then raise exception 'SECTOR_PIX_OWNER';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'987654321')<>'unavailable' then raise exception 'SECTOR_PIX_SELLER';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'acquired' then raise exception 'SECTOR_PIX_CLAIM';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'existing' then raise exception 'SECTOR_PIX_REPLAY';end if;
 if (select count(*) from public.studio_premium_issuance_claims_candidate_v1 where order_id=o)<>1 then raise exception 'SECTOR_PIX_DUPLICATE';end if;
 -- Synthetic canonical receipt only. No PSP request or real payment.
 begin perform public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('b',64),'BRL',989,'confirmed',0,false,clock_timestamp());raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'PREMIUM_RECEIPT_BINDING' then raise;end if;end;
 perform public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('c',64),'BRL',990,'confirmed',0,false,clock_timestamp());
 if (select count(*) from public.studio_premium_receipts_candidate_v1 where order_id=o and state='confirmed')<>1 then raise exception 'CANONICAL_RECEIPT_MISSING';end if;
 begin perform public.studio_premium_apply_candidate_v1(o,a,'1234567890','sector-fixture-delivery','deliver',990);raise exception 'UNEXPECTED';exception when raise_exception then if sqlerrm<>'SECTOR_DELIVERY_NOT_IMPLEMENTED' then raise;end if;end;
 if public.studio_premium_active_candidate_v1(a,product) or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=o) then raise exception 'PREMATURE_GRANT';end if;
 if has_table_privilege('service_role','public.studio_sector_package_delivery_candidate_v1','INSERT,UPDATE,DELETE') or has_function_privilege('authenticated','public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','EXECUTE') then raise exception 'PACKAGE_ACL';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('a',64),5)<>'disabled' then raise exception 'PACKAGE_GATE';end if;
 execute 'reset role';
 update public.studio_sector_intent_control_candidate_v1 set delivery_ready=true;
 execute 'set local role service_role';
 if public.studio_sector_package_commit_candidate_v1(o,b,product,repeat('a',64),5)<>'unavailable' then raise exception 'PACKAGE_OWNER';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,'studio_campaign_restaurante',repeat('a',64),5)<>'unavailable' then raise exception 'PACKAGE_CAMPAIGN';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('a',64),1)<>'unavailable' then raise exception 'PACKAGE_FILES';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('a',64),5)<>'delivered' then raise exception 'PACKAGE_DELIVERY';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('a',64),5)<>'replayed' then raise exception 'PACKAGE_REPLAY';end if;
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('b',64),5)<>'conflict' then raise exception 'PACKAGE_CHANGED';end if;
 if not public.studio_premium_active_candidate_v1(a,product) or (select count(*) from public.studio_sector_package_delivery_candidate_v1 where order_id=o)<>1 then raise exception 'PACKAGE_CANONICAL_GRANT';end if;
 perform public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('d',64),'BRL',990,'refunded',990,false,null);
 if public.studio_sector_package_commit_candidate_v1(o,a,product,repeat('a',64),5)<>'blocked' then raise exception 'PACKAGE_REFUND';end if;
 execute 'reset role';
 update public.studio_sector_offer_approval_candidate_v1 set revoked_at=clock_timestamp() where offer_id=f;
 execute 'set local role service_role';
 if exists(select 1 from public.studio_sector_approved_offer_candidate_v1(product)) then raise exception 'REVOKED_OFFER';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'unavailable' then raise exception 'SECTOR_PIX_REVOKED_OFFER';end if;
 execute 'reset role';
 raise notice 'STUDIO_SECTOR_COMMERCIAL_INTENT_OK: same order and receipt ledger, exact approval, verified owner, replay, no premature grant';
end $proof$;
rollback;
