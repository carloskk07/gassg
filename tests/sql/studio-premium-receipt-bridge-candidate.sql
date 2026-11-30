\set ON_ERROR_STOP on
begin;
\ir ../../scripts/studio-premium-ledger-candidate.sql
\ir ../../scripts/studio-premium-receipt-bridge-candidate.sql
\ir ../../scripts/studio-premium-net-candidate.sql
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); o uuid; o2 uuid; ref text; ref2 text; t text; fn regprocedure; paid_at timestamptz;
begin
 foreach t in array array['studio_premium_receipt_anchors_candidate_v1','studio_premium_receipts_candidate_v1','studio_premium_receipt_events_candidate_v1','studio_premium_issuance_claims_candidate_v1'] loop
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) or has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'PREMIUM_RECEIPT_ACL';end if;
 end loop;
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('studio_premium_anchor_candidate_v1','studio_premium_record_receipt_candidate_v1','studio_premium_context_candidate_v1','studio_premium_claim_issuance_candidate_v1','studio_premium_checkout_status_candidate_v1') loop
  if has_function_privilege('anon',fn::oid,'EXECUTE') or has_function_privilege('authenticated',fn::oid,'EXECUTE') or not has_function_privilege('service_role',fn::oid,'EXECUTE') then raise exception 'PREMIUM_RECEIPT_RPC_ACL';end if;
 end loop;
 if has_table_privilege('service_role','public.studio_premium_receipt_anchors_candidate_v1','UPDATE') or has_table_privilege('service_role','public.studio_premium_receipt_events_candidate_v1','UPDATE,DELETE') then raise exception 'PREMIUM_RECEIPT_IMMUTABILITY';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now() from unnest(array[a,b]) uid;
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values(f,'studio_extra_projects','fixture-v1','fixture-terms',1990,30);
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true;
 execute 'set local role service_role';
 o:=public.studio_premium_intent_candidate_v1(a,gen_random_uuid(),f,'fixture-terms');
 o2:=public.studio_premium_intent_candidate_v1(b,gen_random_uuid(),f,'fixture-terms');
 ref:=public.studio_premium_anchor_candidate_v1(o,a,'123456789');
 ref2:=public.studio_premium_anchor_candidate_v1(o2,b,'123456789');
 if ref<>'tamao-studio-premium-'||replace(o::text,'-','') or public.studio_premium_anchor_candidate_v1(o,a,'123456789')<>ref then raise exception 'PREMIUM_REFERENCE';end if;
 begin perform public.studio_premium_anchor_candidate_v1(o,a,'123456788');raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_ANCHOR_CONFLICT' then raise;end if;end;
 if public.studio_premium_context_candidate_v1(o,b) is not null or public.studio_premium_context_candidate_v1(gen_random_uuid(),a) is not null then raise exception 'PREMIUM_CONTEXT_OWNER';end if;
 if public.studio_premium_context_candidate_v1(o,a)#>>'{expected,reference}' is distinct from ref
 or public.studio_premium_context_candidate_v1(o,a)#>>'{expected,ownerId}' is distinct from a::text
 or public.studio_premium_context_candidate_v1(o,a)#>>'{expected,grossCents}' is distinct from '1990'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{receiptState}' is distinct from 'absent'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{expected,providerPaymentId}' is not null
 then raise exception 'PREMIUM_CONTEXT_INTENT';end if;
 if has_table_privilege('service_role','public.studio_premium_issuance_claims_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'PREMIUM_CLAIM_DIRECT_MUTATION';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,b,'123456789')<>'unavailable' or public.studio_premium_claim_issuance_candidate_v1(o,a,'123456788')<>'unavailable' then raise exception 'PREMIUM_CLAIM_BINDING';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'acquired' then raise exception 'PREMIUM_CLAIM_FIRST';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'existing' or (select count(*) from public.studio_premium_issuance_claims_candidate_v1 where order_id=o)<>1 then raise exception 'PREMIUM_CLAIM_REPLAY';end if;
 if public.studio_premium_checkout_status_candidate_v1(o,b) is not null or public.studio_premium_checkout_status_candidate_v1(o,a) is distinct from 'awaiting_payment' then raise exception 'PREMIUM_STATUS_OWNER';end if;
 paid_at:=clock_timestamp();
 if public.studio_premium_net_status_candidate_v1(o,a) is distinct from 'awaiting_confirmation' or public.studio_premium_net_status_candidate_v1(o,b) is not null then raise exception 'PREMIUM_NET_STATUS_OWNER';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'disabled' then raise exception 'PREMIUM_NET_GATE';end if;
 -- No receipt, no active entitlement, even through the existing candidate RPC.
 begin perform public.studio_premium_apply_candidate_v1(o,a,'1234567890','fixture-no-receipt','deliver',1990);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_CONFIRMED_RECEIPT_REQUIRED' then raise;end if;end;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('9',64),'BRL',1990,'pending',0,false,null)<>'pending' then raise exception 'PREMIUM_PENDING_RECEIPT';end if;
 begin perform public.studio_premium_apply_candidate_v1(o,a,'1234567890','fixture-pending-receipt','deliver',1990);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_CONFIRMED_RECEIPT_REQUIRED' then raise;end if;end;
 begin perform public.studio_premium_record_receipt_candidate_v1(o,b,ref,'123456789','1234567890',repeat('a',64),'BRL',1990,'confirmed',0,false,paid_at);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_ORDER_MISMATCH' then raise;end if;end;
 begin perform public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456788','1234567890',repeat('a',64),'BRL',1990,'confirmed',0,false,paid_at);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_RECEIPT_BINDING' then raise;end if;end;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('a',64),'BRL',1990,'confirmed',0,false,paid_at)<>'confirmed' then raise exception 'PREMIUM_RECEIPT_CONFIRMATION';end if;
 if public.studio_premium_context_candidate_v1(o,a)#>>'{receiptState}' is distinct from 'confirmed'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{grantState}' is distinct from 'absent'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{expected,providerPaymentId}' is distinct from '1234567890' then raise exception 'PREMIUM_CONTEXT_RECEIPT';end if;
 if public.studio_premium_checkout_status_candidate_v1(o,a) is distinct from 'payment_confirmed' then raise exception 'PREMIUM_STATUS_CONFIRMATION';end if;
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=o) then raise exception 'PREMIUM_RECEIPT_FALSE_DELIVERY';end if;
 if public.studio_premium_net_context_candidate_v1(o,a) is not null then raise exception 'PREMIUM_NET_CONTEXT_GATE';end if;
 if public.studio_premium_net_status_candidate_v1(o,a) is distinct from 'awaiting_release' then raise exception 'PREMIUM_NET_CONFIRMATION_NOT_RELEASE';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set net_enabled=true;
 execute 'set local role service_role';
 if public.studio_premium_net_context_candidate_v1(o,b) is not null or public.studio_premium_net_context_candidate_v1(o,a)#>>'{receipt,external_reference}' is distinct from ref then raise exception 'PREMIUM_NET_CONTEXT_BINDING';end if;
 begin perform public.studio_premium_record_net_candidate_v1(o,b,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_NET_BINDING' then raise;end if;end;
 begin perform public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at-interval '1 second',repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_NET_CHRONOLOGY' then raise;end if;end;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'recorded' then raise exception 'PREMIUM_NET_RECORD';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'replayed' then raise exception 'PREMIUM_NET_REPLAY';end if;
 if public.studio_premium_net_status_candidate_v1(o,a) is distinct from 'net_verified' or public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_NET_NOT_DELIVERY';end if;
 if public.studio_premium_net_context_candidate_v1(o,a)#>>'{receipt,recorded_report_sha256}' is distinct from repeat('a',64) then raise exception 'PREMIUM_NET_CONTEXT_HASH';end if;
 if public.studio_premium_flag_net_review_candidate_v1(o,b,'1234567890',repeat('a',64)) is distinct from 'unavailable' or public.studio_premium_flag_net_review_candidate_v1(o,a,'1234567890',repeat('b',64)) is distinct from 'unavailable' then raise exception 'PREMIUM_NET_REVIEW_BINDING';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1969,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'review' then raise exception 'PREMIUM_NET_CONFLICT';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'review' or public.studio_premium_net_status_candidate_v1(o,a) is distinct from 'review' or (select net_cents from public.studio_premium_net_candidate_v1 where order_id=o)<>1970 then raise exception 'PREMIUM_NET_IMMUTABLE_REVIEW';end if;
 if public.studio_premium_flag_net_review_candidate_v1(o,a,'1234567890',repeat('a',64)) is distinct from 'review' or public.studio_premium_net_context_candidate_v1(o,a) is not null then raise exception 'PREMIUM_NET_REVIEW_DURABLE';end if;
 if has_table_privilege('service_role','public.studio_premium_net_candidate_v1','INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('authenticated','public.studio_premium_net_candidate_v1','SELECT') then raise exception 'PREMIUM_NET_ACL';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('a',64),'BRL',1990,'confirmed',0,false,paid_at)<>'replayed' then raise exception 'PREMIUM_RECEIPT_REPLAY';end if;
 begin perform public.studio_premium_record_receipt_candidate_v1(o2,b,ref2,'123456789','1234567890',repeat('b',64),'BRL',1990,'confirmed',0,false,paid_at);raise exception 'UNEXPECTED_SUCCESS';exception when unique_violation then null;end;
 begin perform public.studio_premium_apply_candidate_v1(o,a,'1234567899','fixture-wrong-payment','deliver',1990);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_CONFIRMED_RECEIPT_REQUIRED' then raise;end if;end;
 -- Simulate independently delivered access in disposable fixture; not proof
 -- that the actual product is delivered in production.
 perform public.studio_premium_apply_candidate_v1(o,a,'1234567890','fixture-independent-delivery','deliver',1990);
 if not public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_TEST_DELIVERY';end if;
 if public.studio_premium_checkout_status_candidate_v1(o,a) is distinct from 'access_active' then raise exception 'PREMIUM_STATUS_DELIVERED';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=false,delivery_enabled=false;
 execute 'set local role service_role';
 if public.studio_premium_claim_issuance_candidate_v1(o2,b,'123456789')<>'disabled' then raise exception 'PREMIUM_CLAIM_GATE';end if;
 if public.studio_premium_claim_issuance_candidate_v1(o,a,'123456789')<>'existing' then raise exception 'PREMIUM_CLAIM_DURABLE';end if;
 -- A distinct contradictory observation after confirmation is a hold, not
 -- a refund. Exact old event replay is inert; the reconciliation adapter
 -- separately handles a newly observed pending state with a bound receipt.
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('9',64),'BRL',1990,'pending',0,false,null)<>'replayed' then raise exception 'PREMIUM_OLD_PENDING_REPLAY';end if;
 if not public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_OLD_PENDING_MUTATED';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('8',64),'BRL',1990,'pending',0,false,null)<>'held' then raise exception 'PREMIUM_CONTRADICTORY_PENDING';end if;
 if public.studio_premium_checkout_status_candidate_v1(o,a) is distinct from 'held' then raise exception 'PREMIUM_STATUS_HELD';end if;
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') or (select reversed_cents from public.studio_premium_receipts_candidate_v1 where order_id=o)<>0 then raise exception 'PREMIUM_CONTRADICTION_NOT_REFUND';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('c',64),'BRL',1990,'review_required',100,false,paid_at)<>'held' then raise exception 'PREMIUM_RECEIPT_HOLD';end if;
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_HOLD_ACCESS';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('d',64),'BRL',1990,'confirmed',0,false,paid_at)<>'held' then raise exception 'PREMIUM_STALE_CONFIRMATION';end if;
 if (select reversed_cents from public.studio_premium_receipts_candidate_v1 where order_id=o)<>100 then raise exception 'PREMIUM_STALE_REFUND';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('e',64),'BRL',1990,'refunded',1990,false,paid_at)<>'revoked' then raise exception 'PREMIUM_FULL_REVERSAL';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('f',64),'BRL',1990,'review_required',100,false,paid_at)<>'revoked' then raise exception 'PREMIUM_STALE_PARTIAL';end if;
 if public.studio_premium_record_receipt_candidate_v1(o2,b,ref2,'123456789','1234567891',repeat('1',64),'BRL',1990,'refunded',1990,false,null)<>'revoked' then raise exception 'PREMIUM_EARLY_REFUND';end if;
 if public.studio_premium_record_receipt_candidate_v1(o2,b,ref2,'123456789','1234567891',repeat('2',64),'BRL',1990,'confirmed',0,false,paid_at)<>'revoked' then raise exception 'PREMIUM_EARLY_REFUND_LATE_CONFIRM';end if;
 if public.studio_premium_context_candidate_v1(o,a)#>>'{receiptState}' is distinct from 'revoked'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{grantState}' is distinct from 'revoked'
 or public.studio_premium_context_candidate_v1(o,a)#>>'{reversedCents}' is distinct from '1990' then raise exception 'PREMIUM_CONTEXT_REVERSED';end if;
 if public.studio_premium_checkout_status_candidate_v1(o,a) is distinct from 'reversed' or public.studio_premium_checkout_status_candidate_v1(o2,b) is distinct from 'reversed' then raise exception 'PREMIUM_STATUS_REVERSED';end if;
 if public.studio_premium_net_status_candidate_v1(o,a) is distinct from 'blocked' or (select net_cents from public.studio_premium_net_candidate_v1 where order_id=o)<>1970 then raise exception 'PREMIUM_NET_REVERSED_HISTORY';end if;
 if (select delivered_at from public.studio_premium_grants_candidate_v1 where order_id=o2) is not null or public.studio_premium_active_candidate_v1(b,'studio_extra_projects') then raise exception 'PREMIUM_EARLY_FALSE_DELIVERY';end if;
 execute 'reset role';
 raise notice 'STUDIO_PREMIUM_RECEIPT_BRIDGE_OK: immutable seller and reference, unique payment, exact replay, no grant without exact confirmed receipt, confirmation separate from delivery, hold with gates closed, cumulative terminal reversal, stale evidence denied';
end $test$;
rollback;
