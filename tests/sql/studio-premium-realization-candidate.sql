-- Called only in the release-package disposable transaction, after empty ACL proof.
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); excluded_admin uuid:=gen_random_uuid(); outside_member uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); o uuid; o_key uuid:=gen_random_uuid(); ref text; paid_at timestamptz; completed timestamptz; v_close timestamptz; v_admin_summary jsonb; v_full_statement jsonb; v_page_statement jsonb; v_page integer; v_lease jsonb; v_old_token uuid; v_new_token uuid; o2 uuid; ref2 text; paid2 timestamptz; o_late uuid; o_late_key uuid:=gen_random_uuid(); o_after_binding uuid; o_ineligible uuid; o_future uuid;
begin
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now() from unnest(array[a,b,c,d,excluded_admin,outside_member]) uid;
 insert into public.network_module_invite_bindings_v1_1041(referred_user_id,inviter_user_id,inviter_kind,referral_code,bound_at)
 values(a,b,'customer','FIXTURE123',clock_timestamp()-interval '35 days');
 insert into public.platform_admins(user_id,admin_role,active) values(excluded_admin,'finance',true);
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days)
 values(f,'studio_extra_projects','realization-fixture','fixture-terms',1990,30);
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true,net_enabled=true;
 execute 'set local role service_role';
 o:=public.studio_premium_guarded_intent_candidate_v1(a,o_key,f,'fixture-terms');
 if public.studio_premium_guarded_intent_candidate_v1(a,o_key,f,'fixture-terms') is distinct from o then raise exception 'STUDIO_GUARDED_REPLAY';end if;
 begin
  perform public.studio_premium_guarded_intent_candidate_v1(a,gen_random_uuid(),f,'fixture-terms');
  raise exception 'STUDIO_GUARDED_DUPLICATE_ALLOWED';
 exception when raise_exception then
  if sqlerrm<>'PREMIUM_ORDER_EXISTS' then raise;end if;
 end;
 begin
  perform public.studio_premium_intent_candidate_v1(a,gen_random_uuid(),f,'fixture-terms');
  raise exception 'STUDIO_LEGACY_INTENT_ALLOWED';
 exception when insufficient_privilege then null;
 end;
 begin
  insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version) values(a,gen_random_uuid(),f,'fixture-terms');
  raise exception 'STUDIO_DIRECT_INSERT_ALLOWED';
 exception when insufficient_privilege then null;
 end;
 ref:=public.studio_premium_anchor_candidate_v1(o,a,'123456789');
 paid_at:=clock_timestamp();
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'disabled' then raise exception 'PREMIUM_REALIZATION_GATE';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set realization_enabled=true;
 -- Only a disposable fixture may simulate elapsed time. Backdate order before
 -- recording confirmation; the actual writer never accepts caller time.
 -- Allow a full additional day for the second order's +2h offset and the
 -- next midnight in America/Sao_Paulo, even near the local date boundary.
 update public.studio_premium_orders_candidate_v1 set created_at=clock_timestamp()-interval '33 days' where id=o;
 paid_at:=clock_timestamp()-interval '32 days';
 execute 'set local role service_role';
 if public.studio_premium_realize_candidate_v1(o,b,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'unavailable' then raise exception 'PREMIUM_REALIZATION_OWNER';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'awaiting_release' then raise exception 'PREMIUM_REALIZATION_NO_RELEASE';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('1',64),'BRL',1990,'confirmed',0,false,paid_at) is distinct from 'confirmed' then raise exception 'PREMIUM_REALIZATION_RECEIPT';end if;
 if public.studio_premium_record_net_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'recorded' then raise exception 'PREMIUM_REALIZATION_NET';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'awaiting_delivery' then raise exception 'PREMIUM_REALIZATION_NO_DELIVERY';end if;
 if public.studio_extra_deliver_candidate_v1(o,a) is distinct from 'delivered' then raise exception 'PREMIUM_REALIZATION_DELIVERY';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'awaiting_completion' then raise exception 'PREMIUM_REALIZATION_PREMATURE';end if;
 execute 'reset role';
 update public.studio_premium_grants_candidate_v1 set delivered_at=paid_at,expires_at=paid_at+interval '30 days' where order_id=o;
 completed:=paid_at+interval '30 days';
 execute 'set local role service_role';
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'review' then raise exception 'PREMIUM_REALIZATION_INCONSISTENT_DELIVERY_TIME';end if;
 execute 'reset role';
 -- Simulate the corresponding historical delivery event, only in rollback.
 update public.studio_premium_events_candidate_v1 set created_at=paid_at where order_id=o and action='deliver';
 execute 'set local role service_role';
 if public.studio_premium_network_source_candidate_v1(o) is not null then raise exception 'PREMIUM_NETWORK_PREMATURE';end if;
 if public.studio_premium_realization_status_candidate_v1(o,a) is distinct from 'awaiting_recheck' then raise exception 'PREMIUM_REALIZATION_NEEDS_RECHECK';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'realized' then raise exception 'PREMIUM_REALIZATION_RECORD';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'replayed' then raise exception 'PREMIUM_REALIZATION_REPLAY';end if;
 if public.studio_premium_realization_status_candidate_v1(o,a) is distinct from 'realized' or public.studio_premium_realization_status_candidate_v1(o,b) is not null or (select count(*) from public.studio_premium_realization_candidate_v1 where order_id=o and realized_net_cents=1970 and service_completed_at=completed)<>1 then raise exception 'PREMIUM_REALIZATION_PROJECTION';end if;
 if public.studio_premium_network_source_candidate_v1(o)#>>'{poolMicrocents}' is distinct from '197000000' or public.studio_premium_network_source_candidate_v1(o)#>>'{directCommissionAuthorized}' is distinct from 'false' or public.studio_premium_network_source_candidate_v1(o)#>>'{allocationAuthorized}' is distinct from 'false' then raise exception 'PREMIUM_NETWORK_SOURCE';end if;
 if public.studio_premium_network_source_candidate_v1(o)->>'inviterId' is distinct from b::text then raise exception 'PREMIUM_NETWORK_ORIGINAL_ATTRIBUTION';end if;
 execute 'reset role';
 if not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o and buyer_id=a and inviter_id=b and state='bound') then raise exception 'STUDIO_ATTRIBUTION_SNAPSHOT';end if;
 -- Fixture-only correction of upstream data cannot redirect an existing order.
 update public.network_module_invite_bindings_v1_1041 set inviter_user_id=c where referred_user_id=a;
 execute 'set local role service_role';
 if public.studio_premium_network_source_candidate_v1(o)->>'inviterId' is distinct from b::text then raise exception 'STUDIO_ATTRIBUTION_REDIRECT';end if;
 execute 'reset role';
 update public.network_module_invite_bindings_v1_1041 set inviter_user_id=b where referred_user_id=a;
 update auth.users set banned_until=clock_timestamp()+interval '1 day' where id=b;
 execute 'set local role service_role';
 if public.studio_premium_network_source_candidate_v1(o)->>'inviterId' is not null then raise exception 'PREMIUM_NETWORK_BANNED_INVITER';end if;
 execute 'reset role';
 update auth.users set banned_until=null where id=b;
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'disabled' then raise exception 'STUDIO_POOL_GATE';end if;
 execute 'reset role';
 begin
  update public.studio_premium_controls_candidate_v1 set pool_enabled=true;
  raise exception 'UNEXPECTED_SUCCESS';
 exception when check_violation then null;end;
 update public.studio_premium_controls_candidate_v1 set pool_enabled=true,pool_effective_after=clock_timestamp(),pool_terms_approved_at=clock_timestamp()-interval '1 second',pool_terms_reference='fixture-pool-terms';
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'outside_policy' then raise exception 'STUDIO_POOL_RETROACTIVE';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set pool_effective_after=paid_at-interval '3 days',pool_terms_approved_at=paid_at-interval '3 days';
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'awaiting_close' then raise exception 'STUDIO_POOL_WINDOW';end if;
 execute 'reset role';
 -- Historical realization and real-shaped visits exclusively in rollback.
 update public.studio_premium_realization_candidate_v1 set realized_at=completed where order_id=o;
 v_close:=(public.studio_premium_network_source_candidate_v1(o)->>'closedAt')::timestamptz;
 insert into public.network_member_visits_v1_1030(user_id,visit_hour,last_visit_at,portal)
 values(a,date_trunc('hour',v_close-interval '2 hours'),v_close-interval '2 hours','customer'),
 (b,date_trunc('hour',v_close-interval '1 hour'),v_close-interval '1 hour','customer'),
 (b,date_trunc('hour',v_close-interval '3 hours'),v_close-interval '3 hours','customer'),
 (c,date_trunc('hour',v_close-interval '1 hour'),v_close-interval '1 hour','customer'),
 (d,date_trunc('hour',v_close-interval '4 hours'),v_close-interval '4 hours','customer'),
 (excluded_admin,date_trunc('hour',v_close-interval '1 hour'),v_close-interval '1 hour','customer'),
 (outside_member,date_trunc('hour',v_close-interval '24 hours'),v_close-interval '24 hours','customer');
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'pending' then raise exception 'STUDIO_POOL_ALLOCATE';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'replayed' then raise exception 'STUDIO_POOL_REPLAY';end if;
 if public.network_source_redeemable_v1_1155('studio_premium') then raise exception 'STUDIO_POOL_REDEMPTION_GATE';end if;
 execute 'reset role';
 if (select count(*) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o)<>3
 or (select sum(equal_microcents) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o)<>197000000
 or exists(select 1 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o and (user_id not in (b,c,d) or inviter_microcents<>0 or equal_microcents not in (65666666,65666667)))
 or (select count(*) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o and equal_microcents=65666667)<>2
 then raise exception 'STUDIO_POOL_CONSERVATION';end if;
 if not exists(select 1 from public.studio_premium_pool_policy_snapshot_candidate_v1 where order_id=o and terms_reference='fixture-pool-terms' and maturity_days=7 and maturity_at>=recorded_at+interval '7 days') then raise exception 'STUDIO_POOL_POLICY_SNAPSHOT';end if;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');
 if v_admin_summary->>'pool' is distinct from 'awaiting_maturity' or v_admin_summary->>'redemptionAuthorized' is distinct from 'false' then raise exception 'STUDIO_POOL_PREMATURE';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set pool_enabled=false;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');
 if v_admin_summary->>'pool' is distinct from 'policy_paused' then raise exception 'STUDIO_POOL_PAUSED';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set pool_enabled=true,pool_terms_reference='fixture-pool-new-terms';
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');
 if v_admin_summary->>'pool' is distinct from 'policy_review' then raise exception 'STUDIO_POOL_CHANGED_TERMS';end if;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set pool_terms_reference='fixture-pool-terms';
 begin update public.network_fee_package_sources_v1_1030 set state='eligible',matured_at=clock_timestamp() where kind='studio_premium' and source_id=o;raise exception 'UNEXPECTED_SUCCESS';exception when check_violation then null;end;
 execute 'set local role service_role';
 begin perform public.studio_premium_admin_summary_candidate_v1(b,90);raise exception 'UNEXPECTED_SUCCESS';exception when insufficient_privilege then null;end;
 v_admin_summary:=public.studio_premium_admin_summary_candidate_v1(excluded_admin,90);
 if v_admin_summary#>>'{orders,currentlyRealizedNetCents}' is distinct from '1970' or v_admin_summary#>>'{pool,pendingMicrocents}' is distinct from '197000000' or v_admin_summary#>>'{pool,availableCents}' is distinct from '0' or v_admin_summary#>>'{controls,redemption}' is distinct from 'false' or v_admin_summary::text like '%'||a::text||'%' or v_admin_summary::text like '%1234567890%' then raise exception 'STUDIO_ADMIN_SUMMARY';end if;
 execute 'reset role';
 execute 'set local role service_role';
 if public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'disabled' then raise exception 'STUDIO_DIRECT_GATE';end if;
 execute 'reset role';
 -- Fixture-only rate: no production percentage chosen.
 update public.studio_premium_direct_policy_candidate_v1 set enabled=true,inviter_bps=200,terms_reference='fixture-direct-terms',terms_approved_at=paid_at-interval '3 days',effective_after=paid_at-interval '3 days';
 execute 'set local role service_role';
 if public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'pending' then raise exception 'STUDIO_DIRECT_ALLOCATE';end if;
 if public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'replayed' then raise exception 'STUDIO_DIRECT_REPLAY';end if;
 if (select count(*) from public.studio_premium_direct_awards_candidate_v1 where order_id=o and inviter_id=b and buyer_id=a and bonus_cents=39 and state='pending')<>1 then raise exception 'STUDIO_DIRECT_MATH';end if;
 execute 'reset role';
 update public.studio_premium_direct_policy_candidate_v1 set enabled=false;
 update public.studio_premium_controls_candidate_v1 set pool_enabled=false;
 execute 'set local role service_role';
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('2',64),'BRL',1990,'refunded',1990,false,paid_at) is distinct from 'revoked' then raise exception 'PREMIUM_REALIZATION_REFUND';end if;
 if public.studio_premium_realization_status_candidate_v1(o,a) is distinct from 'blocked' or (select count(*) from public.studio_premium_realization_candidate_v1 where order_id=o)<>1 then raise exception 'PREMIUM_REALIZATION_HISTORY';end if;
 if public.studio_premium_network_source_candidate_v1(o) is not null then raise exception 'PREMIUM_NETWORK_REVERSED_SOURCE';end if;
 execute 'reset role';
 if not exists(select 1 from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=o and state='reversed' and reversed_at is not null) or (select count(*) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o)<>3 then raise exception 'STUDIO_POOL_ATOMIC_REVERSAL';end if;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_admin_summary_candidate_v1(excluded_admin,90);
 if v_admin_summary#>>'{orders,currentlyRealizedNetCents}' is distinct from '0' or v_admin_summary#>>'{orders,blockedRealizedNetCents}' is distinct from '1970' or v_admin_summary#>>'{pool,reversedMicrocents}' is distinct from '197000000' or v_admin_summary#>>'{pool,availableCents}' is distinct from '0' then raise exception 'STUDIO_ADMIN_REVERSAL';end if;
 if public.studio_premium_direct_allocate_candidate_v1(o)->>'state' is distinct from 'reversed' or (select count(*) from public.studio_premium_direct_awards_candidate_v1 where order_id=o and state='reversed' and bonus_cents=39 and reversed_at is not null)<>1 then raise exception 'STUDIO_DIRECT_REVERSAL';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o)->>'state' is distinct from 'reversed' then raise exception 'STUDIO_POOL_REVERSE';end if;
 if public.studio_premium_realize_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890') is distinct from 'blocked' then raise exception 'PREMIUM_REALIZATION_TERMINAL';end if;
 execute 'reset role';
 -- A later, independent purchase by the SAME referred buyer must qualify,
 -- even when the original commission was reversed. Distinct PSP receipt,
 -- full delivery and immutable realization are required again.
 update public.studio_premium_direct_policy_candidate_v1 set enabled=true;
 -- Privileged fixture only: model a historical independent repeat purchase to
 -- prove downstream recurring benefits without approving a renewal policy.
 o2:=public.studio_premium_intent_candidate_v1(a,gen_random_uuid(),f,'fixture-terms');
 execute 'set local role service_role';
 ref2:=public.studio_premium_anchor_candidate_v1(o2,a,'123456789');
 execute 'reset role';
 paid2:=paid_at+interval '2 hours';
 update public.studio_premium_orders_candidate_v1 set created_at=paid2-interval '1 hour' where id=o2;
 execute 'set local role service_role';
 if o2=o or ref2=ref then raise exception 'STUDIO_DIRECT_SECOND_ORDER_ID';end if;
 if public.studio_premium_record_receipt_candidate_v1(o2,a,ref2,'123456789','1234567891',repeat('3',64),'BRL',1990,'confirmed',0,false,paid2) is distinct from 'confirmed' then raise exception 'STUDIO_DIRECT_SECOND_RECEIPT';end if;
 if public.studio_premium_record_net_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891') is distinct from 'recorded' then raise exception 'STUDIO_DIRECT_SECOND_NET';end if;
 if public.studio_premium_direct_allocate_candidate_v1(o2)->>'state' is distinct from 'unavailable' then raise exception 'STUDIO_DIRECT_PREMATURE';end if;
 if public.studio_extra_deliver_candidate_v1(o2,a) is distinct from 'delivered' then raise exception 'STUDIO_DIRECT_SECOND_DELIVERY';end if;
 execute 'reset role';
 update public.studio_premium_grants_candidate_v1 set delivered_at=paid2,expires_at=paid2+interval '30 days' where order_id=o2;
 update public.studio_premium_events_candidate_v1 set created_at=paid2 where order_id=o2 and action='deliver';
 execute 'set local role service_role';
 if public.studio_premium_realize_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891') is distinct from 'realized' then raise exception 'STUDIO_DIRECT_SECOND_REALIZATION';end if;
 if public.studio_premium_direct_allocate_candidate_v1(o2)->>'state' is distinct from 'pending' or public.studio_premium_direct_allocate_candidate_v1(o2)->>'state' is distinct from 'replayed' then raise exception 'STUDIO_DIRECT_SECOND_AWARD';end if;
 if (select count(*) from public.studio_premium_direct_awards_candidate_v1 where buyer_id=a and inviter_id=b and order_id in(o,o2))<>2 or not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 where order_id=o2 and state='pending' and realized_net_cents=1969 and bonus_cents=39) then raise exception 'STUDIO_DIRECT_RECURRING';end if;
 if not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 where order_id=o and state='reversed') then raise exception 'STUDIO_DIRECT_FIRST_STAYS_REVERSED';end if;
 execute 'reset role';
 update public.studio_premium_direct_policy_candidate_v1 set enabled=false;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_admin_summary_candidate_v1(excluded_admin,90);
 if v_admin_summary#>>'{direct,awards}' is distinct from '2' or v_admin_summary#>>'{direct,historicalCents}' is distinct from '78' or v_admin_summary#>>'{direct,pendingCents}' is distinct from '39' or v_admin_summary#>>'{direct,reversedCents}' is distinct from '39' or v_admin_summary#>>'{direct,availableCents}' is distinct from '0' or v_admin_summary#>>'{direct,policy,accrualEnabled}' is distinct from 'false' or v_admin_summary#>>'{direct,policy,inviterBps}' is distinct from '200' then raise exception 'STUDIO_DIRECT_ADMIN_TOTALS';end if;
 execute 'reset role';
 execute 'set local role service_role';
 v_admin_summary:=public.network_member_benefit_statement_v1_1045(b,'rede',1,25);
 if (select count(*) from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin'='Studio Premium · indicação direta')<>2
 or (select count(*) from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin'='Studio Premium · indicação direta' and i->>'status'='pending' and i->>'amountCents'='39')<>1
 or (select count(*) from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin'='Studio Premium · indicação direta' and i->>'status'='reversed' and i->>'amountCents'='39')<>1
 or (select count(*) from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin'='Studio Premium · fundo coletivo' and i->>'status'='reversed')<>1
 or v_admin_summary->>'moneyMoved' is distinct from 'false' then raise exception 'STUDIO_MEMBER_STATEMENT';end if;
 if jsonb_array_length(v_admin_summary->'items')<>3 then raise exception 'STUDIO_MEMBER_STATEMENT_DUPLICATE';end if;
 v_full_statement:=v_admin_summary;
 -- Page size one must preserve canonical ordering and expose no duplicate.
 for v_page in 1..3 loop
  v_page_statement:=public.network_member_benefit_statement_v1_1045(b,'rede',v_page,1);
  if jsonb_array_length(v_page_statement->'items')<>1
  or v_page_statement->'items'->0 is distinct from v_full_statement->'items'->(v_page-1)
  or (v_page_statement->>'hasMore')::boolean is distinct from (v_page<3)
  then raise exception 'STUDIO_MEMBER_STATEMENT_PAGINATION';end if;
 end loop;
 v_page_statement:=public.network_member_benefit_statement_v1_1045(b,'rede',4,1);
 if jsonb_array_length(v_page_statement->'items')<>0 or v_page_statement->>'hasMore' is distinct from 'false' then raise exception 'STUDIO_MEMBER_STATEMENT_END';end if;
 v_admin_summary:=public.network_member_benefit_statement_v1_1045(a,'rede',1,25);
 if exists(select 1 from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin' like 'Studio Premium%') then raise exception 'STUDIO_MEMBER_STATEMENT_OWNER_SCOPE';end if;
 v_admin_summary:=public.network_member_benefit_statement_v1_1045(b,'cashback',1,25);
 if exists(select 1 from jsonb_array_elements(v_admin_summary->'items') i where i->>'origin' like 'Studio Premium%') then raise exception 'STUDIO_MEMBER_STATEMENT_CATEGORY';end if;
 execute 'reset role';
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');
 if v_admin_summary->>'state' is distinct from 'blocked' or v_admin_summary->>'redemptionAuthorized' is distinct from 'false' then raise exception 'STUDIO_BENEFIT_RECHECK_REFUND';end if;
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891');
 if v_admin_summary->>'state' is distinct from 'proof_rechecked' or v_admin_summary->>'direct' is distinct from 'policy_paused' then raise exception 'STUDIO_BENEFIT_RECHECK_PAUSE';end if;
 execute 'reset role';
 update public.studio_premium_direct_policy_candidate_v1 set enabled=true;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891');
 if v_admin_summary->>'direct' is distinct from 'awaiting_maturity' then raise exception 'STUDIO_BENEFIT_RECHECK_PREMATURE';end if;
 execute 'reset role';
 -- A new effective date must not silently qualify an older purchase.
 update public.studio_premium_direct_policy_candidate_v1 set effective_after=clock_timestamp();
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891');
 if v_admin_summary->>'direct' is distinct from 'policy_review' then raise exception 'STUDIO_BENEFIT_RECHECK_RETROACTIVE';end if;
 execute 'reset role';
 update public.studio_premium_direct_policy_candidate_v1 set effective_after=paid_at-interval '3 days';
 -- Only the disposable fixture moves maturity into the past.
 update public.studio_premium_direct_awards_candidate_v1 set maturity_at=clock_timestamp()-interval '1 second' where order_id=o2;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_benefit_recheck_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891');
 if v_admin_summary->>'state' is distinct from 'proof_rechecked' or v_admin_summary->>'direct' is distinct from 'ready_for_release_review' or v_admin_summary->>'moneyMoved' is distinct from 'false' or v_admin_summary->>'redemptionAuthorized' is distinct from 'false' or not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 where order_id=o2 and state='pending') then raise exception 'STUDIO_BENEFIT_RECHECK_READY';end if;
 execute 'reset role';
 update public.studio_premium_direct_policy_candidate_v1 set enabled=false;
 -- A closed window without eligible members must be frozen as unallocated.
 -- Only disposable fixture visits are removed; never modify live history.
 delete from public.network_member_visits_v1_1030 where user_id in(a,b,c,d,excluded_admin,outside_member);
 update public.studio_premium_realization_candidate_v1 set realized_at=service_completed_at where order_id=o2;
 update public.studio_premium_controls_candidate_v1 set pool_enabled=true;
 v_close:=(public.studio_premium_network_source_candidate_v1(o2)->>'closedAt')::timestamptz;
 if v_close is null or v_close>clock_timestamp() then raise exception 'STUDIO_POOL_FIXTURE_WINDOW_NOT_CLOSED';end if;
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o2)->>'state' is distinct from 'unallocated' then raise exception 'STUDIO_POOL_EMPTY_WINDOW';end if;
 if public.studio_premium_pool_allocate_candidate_v1(o2)->>'state' is distinct from 'replayed' then raise exception 'STUDIO_POOL_EMPTY_REPLAY';end if;
 execute 'reset role';
 if not exists(select 1 from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=o2 and state='unallocated' and pool_microcents=196900000)
 or exists(select 1 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o2)
 or not exists(select 1 from public.studio_premium_pool_policy_snapshot_candidate_v1 where order_id=o2)
 then raise exception 'STUDIO_POOL_EMPTY_CONSERVATION';end if;
 -- Even a later-arriving historical visit cannot rewrite an allocated window.
 insert into public.network_member_visits_v1_1030(user_id,visit_hour,last_visit_at,portal)
 values(b,date_trunc('hour',v_close-interval '1 hour'),v_close-interval '1 hour','customer');
 execute 'set local role service_role';
 if public.studio_premium_pool_allocate_candidate_v1(o2)->>'state' is distinct from 'replayed' then raise exception 'STUDIO_POOL_LATE_VISIT_REPLAY';end if;
 execute 'reset role';
 if exists(select 1 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=o2) then raise exception 'STUDIO_POOL_LATE_VISIT_REWRITE';end if;
 update public.studio_premium_controls_candidate_v1 set pool_enabled=false;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_reconcile_page_candidate_v1('benefits',null,2);
 if v_admin_summary->>'enabled' is distinct from 'true' or jsonb_array_length(v_admin_summary->'items')<>1 or v_admin_summary#>>'{items,0,orderId}' is distinct from o2::text or v_admin_summary#>>'{items,0,ownerId}' is distinct from a::text or v_admin_summary->>'hasMore' is distinct from 'false' then raise exception 'STUDIO_WORKER_BENEFITS_SELECTION';end if;
 if jsonb_array_length(public.studio_premium_reconcile_page_candidate_v1('benefits',o2,2)->'items')<>0 or jsonb_array_length(public.studio_premium_reconcile_page_candidate_v1('net',null,2)->'items')<>0 or jsonb_array_length(public.studio_premium_reconcile_page_candidate_v1('realization',null,2)->'items')<>0 then raise exception 'STUDIO_WORKER_PHASE_SELECTION';end if;
 begin perform public.studio_premium_reconcile_page_candidate_v1('benefits',null,3);raise exception 'UNEXPECTED_SUCCESS';exception when invalid_parameter_value then null;end;
 execute 'reset role';
 execute 'set local role service_role';
 v_lease:=public.studio_premium_reconcile_claim_candidate_v1('benefits');
 if v_lease->>'state' is distinct from 'claimed' or v_lease->>'after' is not null then raise exception 'STUDIO_CURSOR_CLAIM';end if;
 v_old_token:=(v_lease->>'token')::uuid;
 if public.studio_premium_reconcile_claim_candidate_v1('benefits')->>'state' is distinct from 'busy' then raise exception 'STUDIO_CURSOR_DOUBLE_CLAIM';end if;
 if public.studio_premium_reconcile_finish_candidate_v1('benefits',gen_random_uuid(),null,o2,true) is distinct from 'stale' then raise exception 'STUDIO_CURSOR_WRONG_TOKEN';end if;
 execute 'reset role';
 update public.studio_premium_reconcile_cursor_candidate_v1 set lease_until=clock_timestamp()-interval '1 second' where phase='benefits';
 execute 'set local role service_role';
 v_lease:=public.studio_premium_reconcile_claim_candidate_v1('benefits');
 v_new_token:=(v_lease->>'token')::uuid;
 if v_lease->>'state' is distinct from 'claimed' or v_new_token=v_old_token then raise exception 'STUDIO_CURSOR_RECLAIM';end if;
 if public.studio_premium_reconcile_finish_candidate_v1('benefits',v_old_token,null,o2,true) is distinct from 'stale' then raise exception 'STUDIO_CURSOR_STALE_WORKER';end if;
 if public.studio_premium_reconcile_finish_candidate_v1('benefits',v_new_token,null,o2,true) is distinct from 'saved' then raise exception 'STUDIO_CURSOR_SAVE';end if;
 v_lease:=public.studio_premium_reconcile_claim_candidate_v1('benefits');
 if v_lease->>'after' is distinct from o2::text then raise exception 'STUDIO_CURSOR_RESTORE';end if;
 if public.studio_premium_reconcile_finish_candidate_v1('benefits',(v_lease->>'token')::uuid,o2,null,false) is distinct from 'saved' then raise exception 'STUDIO_CURSOR_WRAP';end if;
 execute 'reset role';
 if not exists(select 1 from public.studio_premium_reconcile_cursor_candidate_v1 where phase='benefits' and after_order_id is null and lease_token is null and completed_cycles=1) or exists(select 1 from public.studio_premium_reconcile_cursor_candidate_v1 where phase<>'benefits' and (completed_cycles<>0 or after_order_id is not null)) then raise exception 'STUDIO_CURSOR_PHASE_ISOLATION';end if;
 execute 'set local role service_role';
 v_admin_summary:=public.studio_premium_allocate_rechecked_candidate_v1(o2,a,'123456789','1234567891',ref2,1990,1969,paid2,repeat('b',64),'mp-release:tamao-fixture.csv:1234567891');
 if v_admin_summary->>'state' is distinct from 'allocation_checked' or v_admin_summary->>'direct' is distinct from 'replayed' or v_admin_summary->>'pool' is distinct from 'replayed' or v_admin_summary->>'redemptionAuthorized' is distinct from 'false' then raise exception 'STUDIO_ALLOCATION_RECHECK_REPLAY';end if;
 v_admin_summary:=public.studio_premium_allocate_rechecked_candidate_v1(o,a,'123456789','1234567890',ref,1990,1970,paid_at,repeat('a',64),'mp-release:tamao-fixture.csv:1234567890');
 if v_admin_summary->>'state' is distinct from 'unavailable' then raise exception 'STUDIO_ALLOCATION_RECHECK_REFUND';end if;
 if jsonb_array_length(public.studio_premium_reconcile_page_candidate_v1('allocation',null,2)->'items')<>0 then raise exception 'STUDIO_ALLOCATION_COMPLETED_SELECTION';end if;
 execute 'reset role';
 raise notice 'STUDIO_ALLOCATION_RECHECK_OK: replay safe, refund excluded, no redemption';
 -- New order without referral: late backdated binding must not change snapshot.
 execute 'set local role service_role';
 o_late:=public.studio_premium_guarded_intent_candidate_v1(outside_member,o_late_key,f,'fixture-terms');
 execute 'reset role';
 insert into public.network_module_invite_bindings_v1_1041(referred_user_id,inviter_user_id,inviter_kind,referral_code,bound_at)
 values(outside_member,b,'customer','FIXTURE456',clock_timestamp()-interval '35 days');
 if not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o_late and buyer_id=outside_member and state='unattributed' and inviter_id is null) then raise exception 'STUDIO_ATTRIBUTION_LATE_BACKDATE';end if;
 if not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o2 and buyer_id=a and inviter_id=b and state='bound') then raise exception 'STUDIO_ATTRIBUTION_RECURRING';end if;
 execute 'set local role service_role';
 if public.studio_premium_guarded_intent_candidate_v1(outside_member,o_late_key,f,'fixture-terms') is distinct from o_late then raise exception 'STUDIO_ATTRIBUTION_ORDER_REPLAY';end if;
 execute 'reset role';
 if (select count(*) from public.studio_premium_attribution_candidate_v1 where order_id=o_late and state='unattributed')<>1 then raise exception 'STUDIO_ATTRIBUTION_REPLAY_CHANGED';end if;
 -- A genuine later order may use the now-existing binding, never the old one.
 -- Privileged historical fixture only; the live guarded route denies repeats.
 o_after_binding:=public.studio_premium_intent_candidate_v1(outside_member,gen_random_uuid(),f,'fixture-terms');
 if o_after_binding=o_late or not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o_after_binding and buyer_id=outside_member and inviter_id=b and state='bound')
 or not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o_late and state='unattributed' and inviter_id is null) then raise exception 'STUDIO_ATTRIBUTION_NEW_ORDER_ONLY';end if;
 insert into public.network_module_invite_bindings_v1_1041(referred_user_id,inviter_user_id,inviter_kind,referral_code,bound_at)
 values(c,excluded_admin,'customer','FIXTURE789',clock_timestamp()-interval '1 day'),
 (d,b,'customer','FIXTURE890',clock_timestamp()+interval '1 day');
 execute 'set local role service_role';
 o_ineligible:=public.studio_premium_guarded_intent_candidate_v1(c,gen_random_uuid(),f,'fixture-terms');
 o_future:=public.studio_premium_guarded_intent_candidate_v1(d,gen_random_uuid(),f,'fixture-terms');
 execute 'reset role';
 if not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o_ineligible and state='ineligible' and inviter_id is null)
 or not exists(select 1 from public.studio_premium_attribution_candidate_v1 where order_id=o_future and state='unattributed' and inviter_id is null)
 then raise exception 'STUDIO_ATTRIBUTION_ELIGIBILITY';end if;
 raise notice 'STUDIO_PACKAGE_INTENT_FENCE_OK: protected replay, duplicate denial, legacy and direct write denied';
 raise notice 'STUDIO_ATTRIBUTION_OK: order snapshot, no redirection, no backdated eligibility, recurring purchase preserved';
 raise notice 'STUDIO_CURSOR_OK: claim, busy, expiration, stale fencing, durable progress and cycle reset';
 raise notice 'STUDIO_WORKER_PAGE_OK: bounded server selection, phase isolation, cursor, refund excluded';
 raise notice 'STUDIO_POOL_EMPTY_WINDOW_OK: unallocated reserve conserved, immutable snapshot, no duplicate or retroactive participant';
 raise notice 'STUDIO_BENEFIT_RECHECK_OK: terminal refund, paused policy, maturity deadline, fresh proof and no redemption';
 raise notice 'STUDIO_MEMBER_STATEMENT_OK: own recurring and collective entries, exact states, no cashback or payout';
 raise notice 'STUDIO_DIRECT_RECURRING_OK: same buyer, independent receipts, delivered service, no duplicate, first refund does not block later qualified purchase';
 raise notice 'STUDIO_PREMIUM_REALIZATION_CANDIDATE_OK: closed gate, exact owner, net, product delivery, full duration, fresh proof replay, immutable history after refund';
end $test$;
