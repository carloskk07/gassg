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
\ir ../../scripts/studio-sector-finance-visibility-candidate.sql
do $proof$
declare release_at timestamptz; report_ref text:='mp-release:tamao-fixture.csv:1234567890'; payload jsonb; manifest text; sha text; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); finance_admin uuid:=gen_random_uuid(); inviter uuid:=gen_random_uuid(); member uuid:=gen_random_uuid(); v_close timestamptz; f uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); o uuid; ref text; product text:='studio_suite_restaurante';
begin
 if has_function_privilege('authenticated','public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text)','EXECUTE') or has_table_privilege('service_role','public.studio_sector_offer_approval_candidate_v1','INSERT,UPDATE,DELETE') or has_table_privilege('service_role','public.studio_premium_orders_candidate_v1','INSERT') then raise exception 'SECTOR_ACL';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',a||'@example.org',now(),false,now(),now()),(b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',b||'@example.org',null,false,now(),now());
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values(finance_admin,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',finance_admin||'@example.org',now(),false,now(),now());
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now() from unnest(array[inviter,member]) uid;
 insert into public.network_module_invite_bindings_v1_1041(referred_user_id,inviter_user_id,inviter_kind,referral_code,bound_at)
 values(a,inviter,'customer','FIXTURE123',clock_timestamp()-interval '40 days');
 insert into public.platform_admins(user_id,admin_role,active) values(finance_admin,'finance',true);
 if public.studio_premium_reconcile_page_candidate_v1('net',null,2)->>'enabled' is distinct from 'false' then raise exception 'SECTOR_VISIBILITY_CLOSED';end if;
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
 if has_table_privilege('service_role','public.studio_sector_package_delivery_candidate_v1','INSERT,UPDATE,DELETE') or has_function_privilege('authenticated','public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)','EXECUTE') or has_function_privilege('service_role','public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','EXECUTE') or has_function_privilege('service_role','studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','EXECUTE') then raise exception 'RECOVERY_ACL';end if;
 -- SQL fixture proves exact persisted bytes and hashes; actual ZIP generation is tested separately.
 select jsonb_build_object('schema','studio_sector_server_package_v1','productKey',product,'version','v1','files',jsonb_agg(jsonb_build_object('name','file-'||i||case when i=5 then '.html' else '.zip' end,'audience',(array['marketing','customer','internal','operations','guide'])[i],'bytes',octet_length(convert_to('fixture-'||i,'UTF8')),'mime',case when i=5 then 'text/html;charset=utf-8' else 'application/zip' end,'sha256',encode(sha256(convert_to('fixture-'||i,'UTF8')),'hex')) order by i))::text into manifest from generate_series(1,5) i;
 sha:=encode(sha256(convert_to(manifest,'UTF8')),'hex');
 select jsonb_build_object('manifest',manifest,'files',jsonb_agg(encode(convert_to('fixture-'||i,'UTF8'),'base64') order by i)) into payload from generate_series(1,5) i;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,sha,5,payload)<>'disabled' then raise exception 'RECOVERY_GATE';end if;
 execute 'reset role';
 update public.studio_sector_intent_control_candidate_v1 set delivery_ready=true,recovery_ready=true;
 execute 'set local role service_role';
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,b,product,sha,5,payload)<>'unavailable' then raise exception 'RECOVERY_OWNER';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,sha,5,jsonb_set(payload,'{files,0}','"AAAA"'::jsonb))<>'conflict' then raise exception 'RECOVERY_CORRUPT_BYTES';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,repeat('b',64),5,payload)<>'conflict' then raise exception 'RECOVERY_CORRUPT_MANIFEST';end if;
 if public.studio_sector_package_recover_candidate_v1(o,a,product) is not null then raise exception 'RECOVERY_PREMATURE';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,sha,5,payload)<>'delivered' then raise exception 'RECOVERY_DELIVERY';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,sha,5,payload)<>'replayed' then raise exception 'RECOVERY_REPLAY';end if;
 if public.studio_sector_package_recover_candidate_v1(o,a,product) is distinct from jsonb_build_object('sha256',sha,'payload',payload) then raise exception 'RECOVERY_BYTES';end if;
 if public.studio_sector_package_recover_candidate_v1(o,b,product) is not null or public.studio_sector_package_recover_candidate_v1(o,a,'studio_suite_padaria') is not null then raise exception 'RECOVERY_SCOPE';end if;
 if not public.studio_premium_active_candidate_v1(a,product) or (select count(*) from public.studio_sector_package_delivery_candidate_v1 where order_id=o and recovery_payload=payload)<>1 then raise exception 'RECOVERY_CANONICAL_GRANT';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set net_enabled=true,realization_enabled=true;
 -- The entire DO block shares statement_timestamp(); place this synthetic order inside the Admin cohort before querying.
 update public.studio_premium_orders_candidate_v1 set created_at=statement_timestamp()-interval '1 second' where id=o;
 release_at:=clock_timestamp();
 execute 'set local role service_role';
 if not exists(select 1 from jsonb_array_elements(public.studio_premium_reconcile_page_candidate_v1('net',null,2)->'items') i where i->>'orderId'=o::text and i->>'ownerId'=a::text) then raise exception 'SECTOR_VISIBILITY_NET_PAGE';end if;
 begin perform public.studio_premium_admin_summary_candidate_v1(b,90);raise exception 'SECTOR_VISIBILITY_ADMIN_UNAUTHORIZED';exception when insufficient_privilege then null;end;
 if public.studio_premium_admin_summary_candidate_v1(finance_admin,90)#>>'{orders,confirmedGrossCents}' is distinct from '990' or public.studio_premium_admin_summary_candidate_v1(finance_admin,90)#>>'{controls,redemption}' is distinct from 'false' then raise exception 'SECTOR_VISIBILITY_ADMIN_GROSS';end if;
 if not public.studio_sector_finance_product_candidate_v1(product) or public.studio_sector_finance_product_candidate_v1('studio_campaign_restaurante') or public.studio_sector_finance_product_candidate_v1('studio_suite_unknown') then raise exception 'SECTOR_FINANCE_ALLOWLIST';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,990,970,release_at,repeat('e',64),report_ref)<>'recorded' then raise exception 'SECTOR_FINANCE_NET';end if;
 if public.studio_premium_net_status_candidate_v1(o,a)<>'net_verified' or public.studio_premium_net_context_candidate_v1(o,b) is not null or public.studio_premium_net_context_candidate_v1(o,a) is null then raise exception 'SECTOR_FINANCE_SCOPE';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,990,970,release_at,repeat('e',64),report_ref)<>'awaiting_completion' or public.studio_premium_network_source_candidate_v1(o) is not null then raise exception 'SECTOR_FINANCE_PREMATURE';end if;
 -- Synthetic elapsed term only, never a hosted operation.
 execute 'reset role';
 update public.studio_premium_orders_candidate_v1 set created_at=clock_timestamp()-interval '35 days' where id=o;
 update public.studio_premium_receipts_candidate_v1 set confirmed_at=clock_timestamp()-interval '34 days' where order_id=o;
 update public.studio_sector_package_delivery_candidate_v1 set completed_at=clock_timestamp()-interval '33 days' where order_id=o;
 update public.studio_premium_grants_candidate_v1 set delivered_at=release_at-interval '32 days',expires_at=release_at-interval '32 days'+interval '30 days' where order_id=o;
 update public.studio_premium_events_candidate_v1 set created_at=clock_timestamp()-interval '31 days' where order_id=o and action='deliver';
 execute 'set local role service_role';
 if not exists(select 1 from jsonb_array_elements(public.studio_premium_reconcile_page_candidate_v1('realization',null,2)->'items') i where i->>'orderId'=o::text) then raise exception 'SECTOR_VISIBILITY_REALIZATION_PAGE';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,990,970,release_at,repeat('e',64),report_ref)<>'realized' then raise exception 'SECTOR_FINANCE_REALIZE';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,990,970,release_at,repeat('e',64),report_ref)<>'replayed' then raise exception 'SECTOR_FINANCE_REPLAY';end if;
 if public.studio_premium_admin_summary_candidate_v1(finance_admin,90)#>>'{orders,currentlyRealizedNetCents}' is distinct from '970' then raise exception 'SECTOR_VISIBILITY_ADMIN_REALIZED';end if;
 if public.studio_premium_network_source_candidate_v1(o)->>'poolMicrocents' is distinct from '97000000' then raise exception 'SECTOR_FINANCE_POOL';end if;
 -- An active administrator is intentionally excluded from network benefits.
 execute 'reset role';
 insert into public.platform_admins(user_id,admin_role,active) values(a,'finance',true);
 execute 'set local role service_role';
 if public.studio_premium_network_source_candidate_v1(o) is not null then raise exception 'SECTOR_VISIBILITY_ADMIN_BUYER_EXCLUSION';end if;
 execute 'reset role';
 delete from public.platform_admins where user_id=a;
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'disabled' or public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'disabled' then raise exception 'SECTOR_FINANCE_POLICY';end if;
 -- Explicit synthetic policy only, inside rollback; does not approve live rates.
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set pool_enabled=true,pool_effective_after=statement_timestamp()-interval '40 days',pool_terms_approved_at=statement_timestamp()-interval '40 days',pool_terms_reference='sector-fixture-pool';
 update public.studio_premium_direct_policy_candidate_v1 set enabled=true,inviter_bps=200,terms_reference='sector-fixture-direct',terms_approved_at=statement_timestamp()-interval '40 days',effective_after=statement_timestamp()-interval '40 days';
 execute 'set local role service_role';
 if public.studio_premium_network_source_candidate_v1(o)->>'inviterId' is distinct from inviter::text then raise exception 'SECTOR_NETWORK_ATTRIBUTION';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'awaiting_close' then raise exception 'SECTOR_NETWORK_WINDOW';end if;
 execute 'reset role';
 update public.studio_premium_realization_candidate_v1 set realized_at=service_completed_at where order_id=o;
 v_close:=(public.studio_premium_network_source_candidate_v1(o)->>'closedAt')::timestamptz;
 insert into public.network_member_visits_v1_1030(user_id,visit_hour,last_visit_at,portal)
 select uid,date_trunc('hour',v_close-interval '2 hours'),v_close-interval '2 hours','customer' from unnest(array[a,inviter,member,finance_admin,b]) uid;
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'pending' or public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'pending' then raise exception 'SECTOR_NETWORK_ALLOCATION';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'replayed' or public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'replayed' then raise exception 'SECTOR_NETWORK_REPLAY';end if;
 if public.network_source_redeemable_v1_1155('studio_premium') then raise exception 'SECTOR_NETWORK_REDEMPTION';end if;
 execute 'reset role';
 if (select count(*) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o)<>2 or (select sum(equal_microcents) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o)<>97000000 or exists(select 1 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o and (user_id not in(inviter,member) or equal_microcents<>48500000 or inviter_microcents<>0)) then raise exception 'SECTOR_NETWORK_CONSERVATION';end if;
 if not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 where order_id=o and inviter_id=inviter and realized_net_cents=970 and bonus_cents=19 and state='pending') then raise exception 'SECTOR_NETWORK_DIRECT';end if;
 execute 'set local role service_role';
 perform public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('d',64),'BRL',990,'refunded',990,false,null);
 if public.studio_premium_realization_status_candidate_v1(o,a)<>'blocked' or public.studio_premium_network_source_candidate_v1(o) is not null then raise exception 'SECTOR_FINANCE_REFUND';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'reversed' or public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'reversed' then raise exception 'SECTOR_NETWORK_REVERSAL';end if;
 execute 'reset role';
 if not exists(select 1 from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=o and state='reversed' and matured_at is null) or not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 where order_id=o and state='reversed' and reversed_at is not null) then raise exception 'SECTOR_NETWORK_REVERSAL_PERSISTED';end if;
 execute 'set local role service_role';
 if public.studio_premium_admin_summary_candidate_v1(finance_admin,90)#>>'{orders,blockedRealizedNetCents}' is distinct from '970' or public.studio_premium_admin_summary_candidate_v1(finance_admin,90)#>>'{orders,currentlyRealizedNetCents}' is distinct from '0' then raise exception 'SECTOR_VISIBILITY_ADMIN_REFUND';end if;
 if public.studio_sector_package_recoverable_commit_candidate_v1(o,a,product,sha,5,payload)<>'blocked' or public.studio_sector_package_recover_candidate_v1(o,a,product) is not null then raise exception 'RECOVERY_REFUND';end if;
 execute 'reset role';
 update public.studio_sector_offer_approval_candidate_v1 set revoked_at=clock_timestamp() where offer_id=f;
 execute 'set local role service_role';
 if exists(select 1 from public.studio_sector_approved_offer_candidate_v1(product)) then raise exception 'REVOKED_OFFER';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'unavailable' then raise exception 'SECTOR_PIX_REVOKED_OFFER';end if;
 execute 'reset role';
 raise notice 'STUDIO_SECTOR_COMMERCIAL_INTENT_OK: same order and receipt ledger, exact approval, verified owner, replay, no premature grant';
end $proof$;
rollback;
