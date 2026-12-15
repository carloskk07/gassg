\set ON_ERROR_STOP on
-- Disposable CI: both schema and fixture rows are rolled back.
begin;
\ir ../../scripts/studio-bundle-intent-candidate.sql
\ir ../../scripts/studio-bundle-acceptance-candidate.sql
\ir ../../scripts/studio-bundle-pix-claim-candidate.sql
\ir ../../scripts/studio-bundle-payment-binding-candidate.sql
do $$
begin
 if has_table_privilege('anon','public.studio_bundle_intents_candidate_v1','SELECT')
 or has_table_privilege('authenticated','public.studio_bundle_intents_candidate_v1','INSERT')
 or has_table_privilege('service_role','public.studio_bundle_intents_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_intents_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_reserve_candidate_v1(uuid,uuid,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_reserve_candidate_v1(uuid,uuid,jsonb)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_pix_claim_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_pix_claim_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_pix_claim_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_claim_pix_candidate_v1(uuid,uuid,text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_claim_pix_candidate_v1(uuid,uuid,text,jsonb)','EXECUTE')
 or has_function_privilege('anon','public.studio_bundle_pix_context_candidate_v1(uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_pix_context_candidate_v1(uuid,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_acceptance_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_acceptance_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_acceptance_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_accept_candidate_v1(uuid,uuid,jsonb,boolean)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_acceptance_context_candidate_v1(uuid,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_payment_binding_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_payment_binding_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_payment_binding_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_bind_payment_candidate_v1(uuid,uuid,text,text,text,integer,timestamptz,timestamptz)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_receipt_context_candidate_v1(uuid,uuid)','EXECUTE')
 then raise exception 'BUNDLE_PRIVILEGE_LEAK'; end if;
end $$;
set local role service_role;
do $$
declare
 owner_a uuid:='00000000-0000-4000-8000-000000000101';
 owner_b uuid:='00000000-0000-4000-8000-000000000102';
 req_id uuid:='00000000-0000-4000-8000-000000000103';
 a uuid; b uuid; result jsonb; paid timestamptz; ref_a text; ref_b text;
 q jsonb:=jsonb_build_object('currency','BRL','chargeAllowed',false,'activationAuthorized',false,'passes',true,'subtotal',580,'total',580,'discount',0,'provider',6,'lines',jsonb_build_array(
 jsonb_build_object('key','studio_planner_barbearia','listCents',290,'grossCents',290,'discountCents',0,'providerCents',3,'passes',true,'approvalSha256',repeat('a',64)),
 jsonb_build_object('key','studio_planner_comercio','listCents',290,'grossCents',290,'discountCents',0,'providerCents',3,'passes',true,'approvalSha256',repeat('b',64))));
begin
 a:=public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q);
 if a is null or a is distinct from public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q) then raise exception 'BUNDLE_REPLAY_FAILED'; end if;
 b:=public.studio_bundle_reserve_candidate_v1(owner_b,req_id,q);
 if a=b or b is null then raise exception 'BUNDLE_OWNER_ISOLATION_FAILED'; end if;
 begin
  perform public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q||'{"policyVersion":"changed"}'::jsonb);
  raise exception 'EXPECTED_CONFLICT';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_REPLAY_CONFLICT' then raise; end if;
 end;
 begin
  perform public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q||'{"total":1}'::jsonb);
  raise exception 'EXPECTED_INVALID_TOTAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_INVALID_SNAPSHOT' then raise; end if;
 end;
 begin
  perform public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q||'{"chargeAllowed":true}'::jsonb);
  raise exception 'EXPECTED_BLOCKED_CHARGE';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_INVALID_SNAPSHOT' then raise; end if;
 end;
 begin
  perform public.studio_bundle_claim_pix_candidate_v1(a,owner_b,'123456',q);
  raise exception 'EXPECTED_OWNER_DENIAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_CLAIM_UNAVAILABLE' then raise; end if;
 end;
 begin
  perform public.studio_bundle_claim_pix_candidate_v1(a,owner_a,'123456',q||'{"total":1}'::jsonb);
  raise exception 'EXPECTED_QUOTE_DENIAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_QUOTE_CHANGED' then raise; end if;
 end;
 begin
  perform public.studio_bundle_claim_pix_candidate_v1(a,owner_a,'123456',q);
  raise exception 'EXPECTED_ACCEPTANCE_REQUIRED';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_ACCEPTANCE_REQUIRED' then raise; end if;
 end;
 if public.studio_bundle_acceptance_context_candidate_v1(a,owner_a) is not null then raise exception 'BUNDLE_ACCEPTANCE_PREMATURE'; end if;
 begin
  perform public.studio_bundle_accept_candidate_v1(a,owner_a,q,false);
  raise exception 'EXPECTED_ACCEPTANCE_DENIAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_ACCEPTANCE_INVALID' then raise; end if;
 end;
 begin
  perform public.studio_bundle_accept_candidate_v1(a,owner_b,q,true);
  raise exception 'EXPECTED_OWNER_DENIAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_ACCEPTANCE_UNAVAILABLE' then raise; end if;
 end;
 begin
  perform public.studio_bundle_accept_candidate_v1(a,owner_a,q||'{"total":1}'::jsonb,true);
  raise exception 'EXPECTED_QUOTE_DENIAL';
 exception when raise_exception then
  if sqlerrm<>'BUNDLE_QUOTE_CHANGED' then raise; end if;
 end;
 result:=public.studio_bundle_accept_candidate_v1(a,owner_a,q,true);
 if result->'accepted' is distinct from 'true'::jsonb or result->'snapshot' is distinct from q or result is distinct from public.studio_bundle_accept_candidate_v1(a,owner_a,q,true) or result is distinct from public.studio_bundle_acceptance_context_candidate_v1(a,owner_a) then raise exception 'BUNDLE_ACCEPTANCE_INVALID'; end if;
 if public.studio_bundle_acceptance_context_candidate_v1(a,owner_b) is not null then raise exception 'BUNDLE_ACCEPTANCE_LEAK'; end if;
 result:=public.studio_bundle_claim_pix_candidate_v1(a,owner_a,'123456',q);
 if result->>'kind'<>'claimed' or (result->>'grossCents')::int<>580 or result->>'reference'<>'tamao-studio-bundle-'||replace(a::text,'-','') then raise exception 'BUNDLE_CLAIM_FAILED'; end if;
 if public.studio_bundle_claim_pix_candidate_v1(a,owner_a,'654321',q)->>'kind'<>'recover' then raise exception 'BUNDLE_CLAIM_DUPLICATE'; end if;
 if (select count(*) from public.studio_bundle_pix_claim_candidate_v1 where reservation_id=a and seller_id='123456' and gross_cents=580)<>1 then raise exception 'BUNDLE_CLAIM_MUTATED'; end if;
 result:=public.studio_bundle_pix_context_candidate_v1(a,owner_a);
 if result is null or result->>'ownerId'<>owner_a::text or result->>'sellerId'<>'123456' or (result->>'grossCents')::int<>580 or result->'providerPaymentId' is distinct from 'null'::jsonb then raise exception 'BUNDLE_CONTEXT_INVALID'; end if;
 if public.studio_bundle_pix_context_candidate_v1(a,owner_b) is not null or public.studio_bundle_pix_context_candidate_v1(b,owner_b) is not null then raise exception 'BUNDLE_CONTEXT_LEAK'; end if;
 paid:=clock_timestamp(); ref_a:='tamao-studio-bundle-'||replace(a::text,'-',''); ref_b:='tamao-studio-bundle-'||replace(b::text,'-','');
 if public.studio_bundle_bind_payment_candidate_v1(a,owner_b,'123456789',ref_a,'123456',580,paid,clock_timestamp())<>'review'
 or public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',1,paid,clock_timestamp())<>'review'
 or public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'654321',580,paid,clock_timestamp())<>'review'
 or public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,paid-interval '1 day',clock_timestamp())<>'review'
 then raise exception 'BUNDLE_BIND_UNSAFE'; end if;
 if public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,paid,clock_timestamp())<>'bound' then raise exception 'BUNDLE_BIND_FAILED';end if;
 if public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,paid,clock_timestamp())<>'replayed'
 or public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'999999999',ref_a,'123456',580,paid,clock_timestamp())<>'review' then raise exception 'BUNDLE_BIND_REPLAY_FAILED';end if;
 perform public.studio_bundle_accept_candidate_v1(b,owner_b,q,true);
 perform public.studio_bundle_claim_pix_candidate_v1(b,owner_b,'123456',q);
 if public.studio_bundle_bind_payment_candidate_v1(b,owner_b,'123456789',ref_b,'123456',580,clock_timestamp(),clock_timestamp())<>'review' then raise exception 'BUNDLE_DUPLICATE_PAYMENT';end if;
 result:=public.studio_bundle_receipt_context_candidate_v1(a,owner_a);
 if result->>'provider_payment_id' is distinct from '123456789' or result->'observation_only' is distinct from 'true'::jsonb or result ? 'reversed' or public.studio_bundle_receipt_context_candidate_v1(a,owner_b) is not null then raise exception 'BUNDLE_RECEIPT_INVALID';end if;
 if public.studio_bundle_pix_context_candidate_v1(a,owner_a)->>'providerPaymentId' is distinct from '123456789' then raise exception 'BUNDLE_CONTEXT_BINDING_FAILED';end if;
 if (select count(*) from public.studio_bundle_intents_candidate_v1 where owner_id in(owner_a,owner_b) and studio_bundle_intents_candidate_v1.request_id=req_id)<>2 then raise exception 'BUNDLE_DUPLICATE'; end if;
end $$;
rollback;
