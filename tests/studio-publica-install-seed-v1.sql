-- Synthetic orders only. No network, customer data, credentials or real charges.
do $$
declare buyer uuid:=gen_random_uuid(); moderator uuid:=gen_random_uuid(); page uuid:=gen_random_uuid();
 offer uuid:=gen_random_uuid(); ord uuid; ref text; terms text:='Restore fixture only';
 sha text:=encode(sha256(convert_to(terms,'UTF8')),'hex'); q jsonb; job jsonb;
begin
 if current_database()<>'publica_stage' or to_regclass('public.publica_fixture_finance') is null then
  raise exception 'WRONG_DB';
 end if;
 insert into auth.users(id,email_confirmed_at,email)
 values(buyer,statement_timestamp(),'owner@restore.invalid'),(moderator,statement_timestamp(),'moderator@restore.invalid');
 insert into public.platform_admins values(moderator,true,'superadmin');
 update public.studio_publica_control_v1 set workspace_enabled=true;
 perform public.studio_publica_create_bounded_v1(buyer,page,'teste-restauracao');
 perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),1,'submit',
   '{"kind":"tamao.publica","version":1,"content":{"title":"Página de teste"}}',null,true);
 perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),2,'approve',2,null);
 insert into public.studio_premium_offers_candidate_v1 values(offer,'studio_publica_30','p','t',290,30);
 insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,terms_body,approval_sha256,approved_at)
 values(offer,'studio_publica_30','p','t',290,30,terms,sha,statement_timestamp());
 update public.studio_publica_control_v1 set sales_enabled=true,finance_ready=true,recovery_enabled=true;
 perform public.studio_publica_recovery_heartbeat_v1();
 for i in 1..2 loop
  q:=public.studio_publica_intent_v1(buyer,page,gen_random_uuid(),'studio_publica_30',offer,'p','t',290,30,sha);
  ord:=(q->>'orderId')::uuid;
  ref:=public.studio_publica_issue_v1(buyer,page,ord,'123456789','anchor');
  if public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim') is distinct from 'acquired' then raise exception 'issue';end if;
  if public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',(912345670+i)::text,repeat(i::text,64),
   'BRL',290,'confirmed',0,false,clock_timestamp()) is distinct from 'confirmed' then raise exception 'receipt';end if;
  perform public.studio_publica_deliver_v1(ord);
  perform public.studio_publica_deliver_v1(ord);
 end loop;
 q:=public.studio_publica_recovery_claim_v1(2);
 if jsonb_array_length(q->'items') is distinct from 2 then raise exception 'missing recovery history';end if;
 for job in select value from jsonb_array_elements(q->'items') loop
  if not public.studio_publica_recovery_finish_v1((job->>'orderId')::uuid,(job->>'leaseToken')::uuid,'delivered')
  then raise exception 'recovery';end if;
 end loop;
end $$;
-- New statement timestamp after delivery.
do $$ begin
 if not public.studio_publica_visit_v1('teste-restauracao',2)
 or not public.studio_publica_report_v1('teste-restauracao',2,'other') then raise exception 'public events';end if;
 update public.studio_publica_control_v1 set workspace_enabled=false,sales_enabled=false,
 finance_ready=false,recovery_enabled=false,recovery_checked_at=null;
end $$;
