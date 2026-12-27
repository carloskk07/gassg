-- All identifiers, receipts, release reports and policies below are synthetic.
-- Tests run in disposable PostgreSQL, not against the live PSP or customers.
begin;
do $$
declare
 buyer uuid:=gen_random_uuid(); inviter uuid:=gen_random_uuid(); member uuid:=gen_random_uuid(); admin uuid:=gen_random_uuid();
 page uuid:=gen_random_uuid(); page2 uuid:=gen_random_uuid(); offer uuid; ord uuid; fake uuid; future uuid;
 orders uuid[]:=array[]::uuid[]; offers uuid[]:=array[]::uuid[]; products text[]:=array['studio_publica_30','studio_publica_90','studio_publica_365'];
 prices integer[]:=array[290,690,2490]; durations integer[]:=array[30,90,365]; nets integer[]:=array[250,600,2200];
 seller text:='123456789'; payment text; ref text; report text:=repeat('a',64); proof text; terms text:='Fixture hosting consent, no real sale';
 sha text:=encode(sha256(convert_to(terms,'UTF8')),'hex'); v_now timestamptz:=statement_timestamp(); release_at timestamptz:=v_now-interval '499 days';
 prior_end timestamptz; future_release timestamptz; t record; result jsonb; src jsonb; closed timestamptz; i integer; s text;
begin
 if exists(select 1 from public.studio_publica_control_v1 where workspace_enabled or sales_enabled or finance_ready) then raise exception 'candidate opened commercial gates';end if;
 if has_function_privilege('anon','public.studio_publica_finance_binding_v1(uuid,uuid)','execute')
 or has_function_privilege('authenticated','public.studio_publica_finance_completion_v1(uuid,uuid)','execute')
 or not has_function_privilege('service_role','public.studio_publica_finance_status_v1(uuid,uuid)','execute') then raise exception 'private helper ACL';end if;
 if public.studio_publica_finance_product_v1('studio_publica_wrong') or public.studio_sector_finance_product_candidate_v1('studio_publica_30')
 or not public.studio_sector_finance_product_candidate_v1('studio_suite_restaurante') then raise exception 'legacy classifier altered';end if;
 insert into auth.users(id,email_confirmed_at,email) values(buyer,v_now-interval '550 days','buyer@fixture.invalid'),(inviter,v_now-interval '550 days','inviter@fixture.invalid'),(member,v_now-interval '550 days','member@fixture.invalid'),(admin,v_now-interval '550 days','admin@fixture.invalid');
 insert into public.referrals(referred_user_id,referrer_user_id,referral_code,created_at) values(buyer,inviter,'fixture',v_now-interval '550 days');
 insert into public.platform_admins values(admin,true,'finance');
 insert into public.studio_publica_pages_v1(id,owner_id,slug,revision,approved_revision,approved_document,approved_at)
 values(page,buyer,'finance-fixture',2,2,'{}',v_now-interval '550 days'),(page2,buyer,'finance-future',2,2,'{}',v_now-interval '550 days');
 -- Exact old constraint still rejects unknown and wrong hosting tuple.
 begin
  insert into public.studio_premium_offers_candidate_v1 values(gen_random_uuid(),'studio_publica_30','p','t',291,30);
  raise exception 'incorrect hosting price accepted';
 exception when check_violation then null;end;
 begin
  insert into public.studio_premium_offers_candidate_v1 values(gen_random_uuid(),'studio_publica_90','p','t',690,30);
  raise exception 'incorrect term accepted';
 exception when check_violation then null;end;
 begin
  insert into public.studio_premium_offers_candidate_v1 values(gen_random_uuid(),'studio_publica_unknown','p','t',290,30);
  raise exception 'unknown product accepted';
 exception when check_violation then null;end;
 update public.studio_publica_control_v1 set workspace_enabled=true,sales_enabled=true,finance_ready=true;
 for i in 1..3 loop
  offer:=gen_random_uuid();offers:=array_append(offers,offer);
  insert into public.studio_premium_offers_candidate_v1 values(offer,products[i],'p','t',prices[i],durations[i]);
  insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,terms_body,approval_sha256,approved_at)
  values(offer,products[i],'p','t',prices[i],durations[i],terms,sha,v_now-interval '550 days');
  if public.studio_sector_finance_product_candidate_v1(products[i]) or not public.studio_publica_sale_ready_v1(products[i]) then raise exception 'incorrect independent classification';end if;
  begin
   perform public.studio_premium_intent_candidate_v1(buyer,gen_random_uuid(),offer,'t');
   raise exception 'legacy writer accepted hosting';
  exception when raise_exception then if sqlerrm<>'PREMIUM_OFFER_MISMATCH' then raise;end if;end;
  begin
   perform studio_premium_intent_private.studio_sector_intent_candidate_v1(buyer,gen_random_uuid(),offer,products[i],'p','t');
   raise exception 'legacy sector writer accepted hosting';
  exception when raise_exception then if sqlerrm<>'SECTOR_OFFER_UNAVAILABLE' then raise;end if;end;
  result:=public.studio_publica_intent_v1(buyer,page,gen_random_uuid(),products[i],offer,'p','t',prices[i],durations[i],sha);
  ord:=(result->>'orderId')::uuid;orders:=array_append(orders,ord);payment:=(812340000+i)::text;
  if not public.studio_publica_finance_binding_v1(ord,buyer) or public.studio_publica_finance_binding_v1(ord,member) then raise exception 'wrong consent scope';end if;
  if not exists(select 1 from public.studio_premium_attribution_candidate_v1 a where a.order_id=ord and a.inviter_id=inviter and a.state='bound') then raise exception 'central attribution missing';end if;
  ref:=public.studio_premium_anchor_candidate_v1(ord,buyer,seller);
  if public.studio_premium_claim_issuance_candidate_v1(ord,buyer,seller)<>'acquired' then raise exception 'no canonical claim';end if;
  insert into public.studio_premium_receipts_candidate_v1 values(ord,payment,'confirmed',0,clock_timestamp());
  perform public.studio_publica_deliver_v1(ord);
  select * into strict t from public.studio_publica_terms_v1 where order_id=ord;
  if (prior_end is not null and t.starts_at<>prior_end) or extract(epoch from t.expires_at-t.starts_at)<>durations[i]*86400 then raise exception 'renewal chronology';end if;
  prior_end:=t.expires_at;
  if public.studio_publica_finance_completion_v1(ord,buyer)<>t.expires_at then raise exception 'term proof missing';end if;
  if public.studio_premium_realization_status_candidate_v1(ord,buyer)<>'awaiting_release' then raise exception 'premature realization';end if;
  begin
   perform public.studio_premium_apply_candidate_v1(ord,buyer,payment,'fake-package:'||ord,'deliver',prices[i]);
   raise exception 'hosting package grant accepted';
  exception when raise_exception then if sqlerrm<>'SECTOR_DELIVERY_NOT_IMPLEMENTED' then raise;end if;end;
 end loop;
 -- Another actual order remains genuinely in the future even with net proof.
 result:=public.studio_publica_intent_v1(buyer,page2,gen_random_uuid(),products[1],offers[1],'p','t',290,30,sha);
 future:=(result->>'orderId')::uuid;
 ref:=public.studio_premium_anchor_candidate_v1(future,buyer,seller); payment:='812349990';
 insert into public.studio_premium_receipts_candidate_v1 values(future,payment,'confirmed',0,clock_timestamp());
 perform public.studio_publica_deliver_v1(future);
 proof:='mp-release:fixture-report.csv:'||payment;
 future_release:=clock_timestamp();
 if public.studio_premium_record_net_candidate_v1(future,buyer,seller,payment,ref,290,250,future_release,report,proof)<>'recorded'
 or public.studio_premium_realize_candidate_v1(future,buyer,seller,payment,ref,290,250,future_release,report,proof)<>'awaiting_completion' then raise exception 'future term recognized as earned';end if;
 -- Backdate only synthetic fixture orders to model three fully consumed terms.
 update public.studio_premium_orders_candidate_v1 set created_at=created_at-interval '500 days' where id=any(orders);
 update public.studio_publica_bindings_v1 set created_at=created_at-interval '500 days' where order_id=any(orders);
 update public.studio_premium_receipts_candidate_v1 set confirmed_at=confirmed_at-interval '500 days' where order_id=any(orders);
 update public.studio_publica_terms_v1 set delivered_at=delivered_at-interval '500 days',starts_at=starts_at-interval '500 days',expires_at=expires_at-interval '500 days' where order_id=any(orders);
 -- Historical approved contract survives withdrawal of the offer.
 update public.studio_sector_offer_approval_candidate_v1 set revoked_at=clock_timestamp() where offer_id=offers[3];
 -- Unbound order cannot anchor, claim, enter the central financial ledger.
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version) values(buyer,gen_random_uuid(),offers[1],'t') returning id into fake;
 begin
  perform public.studio_premium_anchor_candidate_v1(fake,buyer,seller);
  raise exception 'unbound anchor accepted';
 exception when raise_exception then if sqlerrm<>'PUBLICA_BINDING_REQUIRED' then raise;end if;end;
 if public.studio_premium_net_context_candidate_v1(fake,buyer) is not null then raise exception 'unbound net proof exposed';end if;
 -- Insert authentic-shaped fixture anchors to simulate internal corruption.
 ref:='tamao-studio-premium-'||replace(fake::text,'-','');payment:='812349991';
 insert into public.studio_premium_receipt_anchors_candidate_v1 values(fake,ref,seller);
 insert into public.studio_premium_receipts_candidate_v1 values(fake,payment,'confirmed',0,v_now);
 if public.studio_premium_claim_issuance_candidate_v1(fake,buyer,seller)<>'unavailable' then raise exception 'unbound claim accepted';end if;
 begin
  perform public.studio_premium_record_net_candidate_v1(fake,buyer,seller,payment,ref,290,250,v_now,report,'mp-release:fixture-report.csv:'||payment);
  raise exception 'unbound net recorded';
 exception when raise_exception then if sqlerrm<>'PREMIUM_NET_BINDING' then raise;end if;end;
 update public.studio_publica_control_v1 set workspace_enabled=false,sales_enabled=false,finance_ready=false;
 for i in 1..3 loop
  ord:=orders[i];payment:=(812340000+i)::text;ref:='tamao-studio-premium-'||replace(ord::text,'-','');proof:='mp-release:fixture-report.csv:'||payment;
  if public.studio_premium_net_context_candidate_v1(ord,buyer)#>>'{receipt,provider_payment_id}' is distinct from payment then raise exception 'canonical net context missing';end if;
  begin
   perform public.studio_premium_record_net_candidate_v1(ord,buyer,seller,payment,ref,prices[i]+1,nets[i],release_at,report,proof);
   raise exception 'wrong gross accepted';
  exception when raise_exception then if sqlerrm<>'PREMIUM_NET_BINDING' then raise;end if;end;
  if public.studio_premium_record_net_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof)<>'recorded' then raise exception 'net not recorded';end if;
  if public.studio_premium_realization_status_candidate_v1(ord,buyer)<>'awaiting_recheck' then raise exception 'not ready for realization';end if;
  if not exists(select 1 from jsonb_array_elements(public.studio_premium_reconcile_page_candidate_v1('realization',null,2)->'items') x where x->>'orderId'=ord::text) then raise exception 'worker missed eligible term';end if;
  s:=public.studio_premium_realize_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof);
  if s<>'realized' then raise exception 'first realization: %',s;end if;
  s:=public.studio_premium_realize_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof);
  if s<>'replayed' then raise exception 'realization replay: %',s;end if;
  if public.studio_premium_realization_status_candidate_v1(ord,buyer)<>'realized' then raise exception 'realization status mismatch';end if;
  -- Model the collective fund's completed daily window without changing real dates.
  update public.studio_premium_realization_candidate_v1 set realized_at=v_now-interval '2 days' where order_id=ord;
  src:=public.studio_premium_network_source_candidate_v1(ord);closed:=(src->>'closedAt')::timestamptz;
  if src->>'inviterId' is distinct from inviter::text or (src->>'poolMicrocents')::bigint<>nets[i]::bigint*100000 then raise exception 'network economics';end if;
  insert into public.network_member_visits_v1_1030(user_id,visit_hour,last_visit_at,portal)
  values(inviter,date_trunc('hour',closed)-interval '1 hour',closed-interval '1 hour','fixture'),(member,date_trunc('hour',closed)-interval '1 hour',closed-interval '1 hour','fixture'),(buyer,date_trunc('hour',closed)-interval '1 hour',closed-interval '1 hour','fixture'),(admin,date_trunc('hour',closed)-interval '1 hour',closed-interval '1 hour','fixture') on conflict do nothing;
  result:=public.studio_premium_allocate_rechecked_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof);
  if result->>'direct'<>'pending' or result->>'pool'<>'pending' or result->>'moneyMoved'<>'false' then raise exception 'central allocation failed %',result;end if;
  if (select bonus_cents from public.studio_premium_direct_awards_candidate_v1 a where a.order_id=ord)<>floor(nets[i]*0.02)
  or (select sum(equal_microcents+inviter_microcents) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=ord)<>nets[i]::bigint*100000
  or (select count(*) from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=ord)<>2 then raise exception 'commission/fund conservation or eligibility';end if;
  result:=public.studio_premium_allocate_rechecked_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof);
  if result->>'direct'<>'replayed' or result->>'pool'<>'replayed' then raise exception 'duplicate benefits';end if;
  result:=public.studio_premium_benefit_recheck_candidate_v1(ord,buyer,seller,payment,ref,prices[i],nets[i],release_at,report,proof);
  if result->>'direct'<>'awaiting_maturity' or result->>'pool'<>'awaiting_maturity' or result->>'redemptionAuthorized'<>'false' then raise exception 'maturity bypass %',result;end if;
 end loop;
 -- Existing adverse triggers reverse the exact central benefits, no new ledger.
 update public.studio_premium_receipts_candidate_v1 set state='revoked',reversed_cents=290 where order_id=orders[1];
 ord:=orders[2];payment:='812340002';ref:='tamao-studio-premium-'||replace(ord::text,'-','');proof:='mp-release:fixture-report.csv:'||payment;
 if public.studio_premium_record_net_candidate_v1(ord,buyer,seller,payment,ref,690,599,release_at,report,proof)<>'review' then raise exception 'changed proof accepted';end if;
 insert into public.studio_premium_grants_candidate_v1(order_id,provider_payment_id,state,reversed_cents) values(orders[3],'812340003','held',0);
 if (select count(*) from public.studio_premium_direct_awards_candidate_v1 where order_id=any(orders) and state='reversed')<>3
 or (select count(*) from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=any(orders) and state='reversed')<>3 then raise exception 'adverse accounting not reversed';end if;
 if public.studio_premium_realization_status_candidate_v1(orders[1],buyer)<>'blocked' or public.studio_premium_realization_status_candidate_v1(orders[2],buyer)<>'review' or public.studio_premium_realization_status_candidate_v1(orders[3],buyer)<>'blocked' then raise exception 'adverse realization status';end if;
 if exists(select 1 from public.studio_publica_control_v1 where workspace_enabled or sales_enabled or finance_ready) then raise exception 'test left gates active';end if;
 raise notice 'PUBLICA_FINANCE_OK: exact 3 terms, preserved renewal, consent scope, canonical net, realization, central 2%% and 10%% microcents, maturity, replays, refunds, holds and proof review';
end $$;
rollback;
