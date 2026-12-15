\set ON_ERROR_STOP on
-- Disposable CI: both schema and fixture rows are rolled back.
begin;
\ir ../../scripts/studio-bundle-intent-candidate.sql
\ir ../../scripts/studio-bundle-acceptance-candidate.sql
\ir ../../scripts/studio-bundle-pix-claim-candidate.sql
\ir ../../scripts/studio-bundle-payment-binding-candidate.sql
\ir ../../scripts/studio-bundle-delivery-candidate.sql
\ir ../../scripts/studio-bundle-settlement-candidate.sql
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
 or has_table_privilege('authenticated','public.studio_bundle_delivery_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_delivery_candidate_v1','INSERT')
 or has_table_privilege('service_role','public.studio_bundle_delivery_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_delivery_control_candidate_v1','UPDATE')
 or has_function_privilege('anon','public.studio_bundle_delivery_candidate_commit_v1(uuid,uuid,text,timestamptz,boolean,text,text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_delivery_candidate_recover_v1(uuid,uuid,text,timestamptz,text)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_payment_hold_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_payment_hold_candidate_v1','UPDATE')
 or has_table_privilege('service_role','public.studio_bundle_payment_hold_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_hold_payment_candidate_v1(uuid,uuid,text,text,text,integer,text,timestamptz)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_net_proof_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_net_proof_candidate_v1','INSERT')
 or has_table_privilege('service_role','public.studio_bundle_realization_candidate_v1','UPDATE')
 or has_function_privilege('anon','public.studio_bundle_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,timestamptz,text,text,jsonb,boolean)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_finance_context_candidate_v1(uuid,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_attribution_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_attribution_candidate_v1','INSERT')
 or has_table_privilege('service_role','public.studio_bundle_attribution_candidate_v1','UPDATE')
 or has_function_privilege('anon','public.studio_bundle_network_source_candidate_v1(uuid)','EXECUTE')
 or has_function_privilege('anon','public.studio_bundle_history_candidate_v1(uuid,uuid,timestamptz,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_bundle_history_candidate_v1(uuid,uuid,timestamptz,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.studio_bundle_prepared_candidate_v1','SELECT')
 or has_table_privilege('service_role','public.studio_bundle_prepared_candidate_v1','INSERT')
 or has_table_privilege('service_role','public.studio_bundle_prepared_candidate_v1','DELETE')
 or has_function_privilege('anon','public.studio_bundle_prepare_candidate_v1(uuid,uuid,boolean,text,text,jsonb)','EXECUTE')
 then raise exception 'BUNDLE_PRIVILEGE_LEAK'; end if;
end $$;
set local role service_role;
do $$ begin
 if public.studio_bundle_delivery_candidate_commit_v1('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102','123456789',clock_timestamp(),true,'{}',repeat('a',64),'[]'::jsonb)<>'disabled' then raise exception 'BUNDLE_DELIVERY_DEFAULT_OPEN';end if;
end $$;
reset role;
update public.studio_bundle_delivery_control_candidate_v1 set enabled=true where singleton;
update public.studio_bundle_finance_control_candidate_v1 set net_enabled=true,realization_enabled=true where singleton;
-- Only disposable fixtures create synthetic auth identities.
insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now()
from unnest(array['00000000-0000-4000-8000-000000000101'::uuid,'00000000-0000-4000-8000-000000000102'::uuid,'00000000-0000-4000-8000-000000000104'::uuid]) uid;
insert into public.network_module_invite_bindings_v1_1041(referred_user_id,inviter_user_id,inviter_kind,referral_code,bound_at)
values('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000104','customer','BUNDLEFIXTURE123',clock_timestamp()-interval '1 day');
set local role service_role;
do $$
declare
 owner_a uuid:='00000000-0000-4000-8000-000000000101';
 owner_b uuid:='00000000-0000-4000-8000-000000000102';
 req_id uuid:='00000000-0000-4000-8000-000000000103';
 a uuid; b uuid; result jsonb; paid timestamptz; ref_a text; ref_b text; packages jsonb; ix text; sha text; item jsonb; manifest text; ln jsonb; allocation jsonb; evidence text; release_time timestamptz;
 q jsonb:=jsonb_build_object('currency','BRL','chargeAllowed',false,'activationAuthorized',false,'passes',true,'subtotal',580,'total',580,'discount',0,'provider',6,'lines',jsonb_build_array(
 jsonb_build_object('key','studio_planner_barbearia','offerId','00000000-0000-4000-8000-000000000201','durationDays',30,'listCents',290,'grossCents',290,'discountCents',0,'providerCents',3,'passes',true,'approvalSha256',repeat('a',64)),
 jsonb_build_object('key','studio_planner_comercio','offerId','00000000-0000-4000-8000-000000000202','durationDays',30,'listCents',290,'grossCents',290,'discountCents',0,'providerCents',3,'passes',true,'approvalSha256',repeat('b',64))));
begin
 a:=public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q);
 if a is null or a is distinct from public.studio_bundle_reserve_candidate_v1(owner_a,req_id,q) then raise exception 'BUNDLE_REPLAY_FAILED'; end if;
 b:=public.studio_bundle_reserve_candidate_v1(owner_b,req_id,q);
 if a=b or b is null then raise exception 'BUNDLE_OWNER_ISOLATION_FAILED'; end if;
 if not exists(select 1 from public.studio_bundle_attribution_candidate_v1 where reservation_id=a and buyer_id=owner_a and state='bound' and inviter_id='00000000-0000-4000-8000-000000000104')
 or not exists(select 1 from public.studio_bundle_attribution_candidate_v1 where reservation_id=b and buyer_id=owner_b and state='unattributed' and inviter_id is null)
 or public.studio_bundle_network_source_candidate_v1(a) is not null then raise exception 'BUNDLE_ATTRIBUTION_INVALID';end if;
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
 -- Synthetic bytes only: verify atomic persistence and exact recovery.
 packages:='[]'::jsonb;
 for ln in select x from jsonb_array_elements(q->'lines') x loop
  manifest:=jsonb_build_object('schema','studio_sector_server_package_v1','productKey',ln->>'key','version','v1','files',jsonb_build_array(jsonb_build_object('name','fixture.zip','audience','operations','mime','application/zip','bytes',3,'sha256',encode(sha256(convert_to('abc','UTF8')),'hex'))))::text;
  item:=jsonb_build_object('productKey',ln->'key','offerId',ln->'offerId','approvalSha256',ln->'approvalSha256','grossCents',ln->'grossCents','sha256',encode(sha256(convert_to(manifest,'UTF8')),'hex'),'fileCount',1,'bytes',3,'payload',jsonb_build_object('manifest',manifest,'files',jsonb_build_array('YWJj')));
  packages:=packages||jsonb_build_array(item);
 end loop;
 ix:=jsonb_build_object('schema','studio_bundle_package_index_v1','reservationId',a,'totalCents',580,'packages',(select jsonb_agg(x-'payload' order by ord) from jsonb_array_elements(packages) with ordinality e(x,ord)))::text;
 sha:=encode(sha256(convert_to(ix,'UTF8')),'hex');

 if public.studio_bundle_prepare_candidate_v1(a,owner_b,true,ix,sha,packages)<>'blocked'
 or public.studio_bundle_prepare_candidate_v1(a,owner_a,false,ix,sha,packages)<>'review'
 or public.studio_bundle_prepared_status_candidate_v1(a,owner_a) is not null
 or public.studio_bundle_prepare_candidate_v1(a,owner_a,true,ix,sha,packages-1)<>'review'
 then raise exception 'BUNDLE_PREP_UNSAFE';end if;
 if public.studio_bundle_prepare_candidate_v1(a,owner_a,true,ix,sha,packages)<>'prepared' then raise exception 'BUNDLE_PREP_FAILED';end if;
 if public.studio_bundle_prepare_candidate_v1(a,owner_a,true,ix,sha,packages)<>'replayed'
 or public.studio_bundle_prepared_status_candidate_v1(a,owner_a) is distinct from sha
 or public.studio_bundle_prepared_status_candidate_v1(a,owner_b) is not null
 then raise exception 'BUNDLE_PREP_REPLAY';end if;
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
 if public.studio_bundle_delivery_candidate_commit_v1(a,owner_a,'123456789',clock_timestamp(),false,ix,sha,packages)<>'review'
 or public.studio_bundle_delivery_candidate_commit_v1(a,owner_b,'123456789',clock_timestamp(),true,ix,sha,packages)<>'blocked'
 or public.studio_bundle_delivery_candidate_commit_v1(b,owner_b,'123456789',clock_timestamp(),true,ix,sha,packages)<>'blocked'
 or public.studio_bundle_delivery_candidate_commit_v1(a,owner_a,'123456789',clock_timestamp(),true,ix,sha,packages-1)<>'review'
 or public.studio_bundle_delivery_candidate_commit_v1(a,owner_a,'123456789',clock_timestamp(),true,ix,sha,jsonb_set(packages,'{1,payload,files,0}','"AAAA"'::jsonb))<>'conflict'
 then raise exception 'BUNDLE_DELIVERY_UNSAFE';end if;
 if public.studio_bundle_delivery_candidate_recover_v1(a,owner_a,'123456789',clock_timestamp(),'studio_planner_barbearia') is not null then raise exception 'BUNDLE_PARTIAL_DELIVERY';end if;
 result:=public.studio_bundle_deliver_prepared_candidate_v1(a,owner_a,'123456789',clock_timestamp());
 if result->>'state' is distinct from 'delivered' or jsonb_array_length(result->'products')<>2
 or public.studio_bundle_prepared_status_candidate_v1(a,owner_a) is not null
 then raise exception 'BUNDLE_PREPARED_DELIVERY_FAILED';end if;
 if public.studio_bundle_deliver_prepared_candidate_v1(a,owner_a,'123456789',clock_timestamp())->>'state' is distinct from 'replayed' then raise exception 'BUNDLE_PREPARED_DELIVERY_REPLAY';end if;
 if public.studio_bundle_delivery_candidate_commit_v1(a,owner_a,'123456789',clock_timestamp(),true,ix,sha,packages)<>'replayed'
 then raise exception 'BUNDLE_DELIVERY_REPLAY_FAILED';end if;
 result:=public.studio_bundle_delivery_candidate_recover_v1(a,owner_a,'123456789',clock_timestamp(),'studio_planner_barbearia');
 if result->'payload' is distinct from packages->0->'payload' or result->>'sha256' is distinct from packages->0->>'sha256'
 or public.studio_bundle_delivery_candidate_recover_v1(a,owner_b,'123456789',clock_timestamp(),'studio_planner_barbearia') is not null
 or public.studio_bundle_delivery_candidate_recover_v1(a,owner_a,'999999999',clock_timestamp(),'studio_planner_barbearia') is not null
 or public.studio_bundle_delivery_candidate_recover_v1(a,owner_a,'123456789',clock_timestamp()-interval '3 minutes','studio_planner_barbearia') is not null
 then raise exception 'BUNDLE_RECOVERY_INVALID';end if;
 result:=public.studio_bundle_history_candidate_v1(owner_a,a,null,null);
 if jsonb_array_length(result)<>1 or result->0->>'status' is distinct from 'delivered'
 or result->0->>'reservationId' is distinct from a::text or result->0->'grossCents' is distinct from '580'::jsonb
 or jsonb_array_length(result->0->'products')<>2 or result::text like '%payload%' or result::text like '%providerPaymentId%'
 or public.studio_bundle_history_candidate_v1(owner_b,a,null,null) is distinct from '[]'::jsonb
 or public.studio_bundle_history_candidate_v1(owner_a,null,(result->0->>'createdAt')::timestamptz,a) is distinct from '[]'::jsonb
 then raise exception 'BUNDLE_HISTORY_SCOPE';end if;
 -- Exact released-net fixture; never allocate using forecasted provider fee.
 allocation:=jsonb_build_array(
 jsonb_build_object('key','studio_planner_barbearia','grossCents',290,'netCents',288,'actualProviderCents',2),
 jsonb_build_object('key','studio_planner_comercio','grossCents',290,'netCents',287,'actualProviderCents',3));
 evidence:='mp-release:tamao-bundle-release-test.csv:123456789';release_time:=paid;
 if public.studio_bundle_record_net_candidate_v1(a,owner_b,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,false)<>'review'
 or public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,jsonb_set(allocation,'{0,netCents}','287'::jsonb),false)<>'review'
 or public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,true)<>'awaiting_release'
 then raise exception 'BUNDLE_NET_UNSAFE';end if;
 if public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,false)<>'recorded'
 then raise exception 'BUNDLE_NET_RECORD_FAILED';end if;
 if public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,false)<>'replayed'
 or public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,true)<>'awaiting_completion'
 then raise exception 'BUNDLE_NET_REPLAY_FAILED';end if;
 result:=public.studio_bundle_finance_context_candidate_v1(a,owner_a);
 if result->>'recordedEvidenceReference' is distinct from evidence or result->>'recordedReportSha256' is distinct from repeat('a',64)
 or result->'receipt'->'reversed' is distinct from 'false'::jsonb or public.studio_bundle_finance_context_candidate_v1(a,owner_b) is not null
 then raise exception 'BUNDLE_FINANCE_CONTEXT_FAILED';end if;
 if public.studio_bundle_network_source_candidate_v1(a) is not null then raise exception 'BUNDLE_NETWORK_PREMATURE';end if;
 if public.studio_bundle_hold_payment_candidate_v1(a,owner_b,'123456789',ref_a,'123456',580,'refund',clock_timestamp())<>'review'
 or public.studio_bundle_hold_payment_candidate_v1(a,owner_a,'999999999',ref_a,'123456',580,'refund',clock_timestamp())<>'review'
 or public.studio_bundle_hold_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,'refund',clock_timestamp()-interval '3 minutes')<>'review'
 then raise exception 'BUNDLE_HOLD_UNSAFE';end if;
 if public.studio_bundle_hold_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,'refund',clock_timestamp())<>'held'
 or public.studio_bundle_hold_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,'dispute',clock_timestamp())<>'held'
 then raise exception 'BUNDLE_HOLD_FAILED';end if;
 if public.studio_bundle_bind_payment_candidate_v1(a,owner_a,'123456789',ref_a,'123456',580,paid,clock_timestamp())<>'held'
 or public.studio_bundle_delivery_candidate_commit_v1(a,owner_a,'123456789',clock_timestamp(),true,ix,sha,packages)<>'blocked'
 or public.studio_bundle_delivery_candidate_recover_v1(a,owner_a,'123456789',clock_timestamp(),'studio_planner_barbearia') is not null
 or public.studio_bundle_receipt_context_candidate_v1(a,owner_a)->'held' is distinct from 'true'::jsonb
 or (select count(*) from public.studio_bundle_payment_hold_candidate_v1 where reservation_id=a and reason='refund')<>1
 then raise exception 'BUNDLE_HOLD_BYPASS';end if;
 result:=public.studio_bundle_history_candidate_v1(owner_a,a,null,null);
 if result->0->>'status' is distinct from 'held' or result->0->'products' is distinct from '[]'::jsonb then raise exception 'BUNDLE_HISTORY_HOLD';end if;
 if public.studio_bundle_record_net_candidate_v1(a,owner_a,'123456789','123456',ref_a,580,575,release_time,clock_timestamp(),repeat('a',64),evidence,allocation,true)<>'blocked'
 or public.studio_bundle_finance_context_candidate_v1(a,owner_a) is not null then raise exception 'BUNDLE_FINANCE_HOLD_BYPASS';end if;
 if (select count(*) from public.studio_bundle_intents_candidate_v1 where owner_id in(owner_a,owner_b) and studio_bundle_intents_candidate_v1.request_id=req_id)<>2 then raise exception 'BUNDLE_DUPLICATE'; end if;
end $$;
rollback;
