-- Disposable PostgreSQL only, using the central receipt and grant writers.
begin;
do $test$
declare buyer uuid; page uuid; req uuid; ord uuid; fresh uuid; ref text; payment text; o jsonb; doc jsonb;
 history jsonb; scenario text; i int:=0; ok boolean; event_id text;
begin
 if current_database()<>'publica_prepay' or to_regclass('public.publica_fixture_finance') is null or to_regclass('net.fixture_requests') is null then raise exception 'WRONG_DB';end if;
 if has_function_privilege('service_role','public.studio_publica_unpaid_cancelled_v3(uuid)','execute') then raise exception 'exposed helper';end if;
 foreach scenario in array array['pending_cancelled','cancelled','absent','pending','rejected','disputed','confirmed','late_confirmation','review','partial','manual_hold'] loop
  i:=i+1;buyer:=gen_random_uuid();page:=gen_random_uuid();req:=gen_random_uuid();
  insert into auth.users(id,email_confirmed_at) values(buyer,statement_timestamp());
  doc:='{"kind":"tamao.publica","version":1,"content":{"title":"Projeto isolado","subtitle":"","version":1,"theme":"forest","blocks":[]}}';
  perform public.studio_publica_create_bounded_v1(buyer,page,'retomar-pix-'||i);
  perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),1,'submit',doc,null,true);
  o:=public.studio_publica_offer_v1((array['studio_publica_30','studio_publica_90','studio_publica_365'])[i%3+1]);
  ord:=(public.studio_publica_intent_v2(buyer,page,req,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',2)->>'orderId')::uuid;
  ref:=public.studio_publica_issue_v1(buyer,page,ord,'123456789','anchor');
  if public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim') is distinct from 'acquired' then raise exception 'claim';end if;
  payment:=(993300000+i)::text;event_id:=lpad(i::text,62,'0');
  if scenario in ('pending_cancelled','pending') then
   perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,event_id||'01','BRL',(o->>'grossCents')::int,'pending',0,false,null);
  elsif scenario='review' then
   perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,event_id||'02','BRL',(o->>'grossCents')::int,'review_required',0,false,null);
  elsif scenario='manual_hold' then
   perform public.studio_premium_apply_candidate_v1(ord,buyer,payment,event_id||'05','hold',0);
  end if;
  if scenario not in ('pending','absent') then
   perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,event_id||'03','BRL',(o->>'grossCents')::int,
    case when scenario='rejected' then 'rejected' else 'cancelled' end,case when scenario='partial' then 1 else 0 end,
    scenario='disputed',case when scenario='confirmed' then clock_timestamp() end);
  end if;
  if scenario='late_confirmation' then
   perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,event_id||'04','BRL',(o->>'grossCents')::int,'confirmed',0,false,clock_timestamp());
  end if;
  ok:=scenario in ('pending_cancelled','cancelled');
  history:=public.studio_publica_orders_v1(buyer,page)->0;
  if public.studio_publica_unpaid_cancelled_v3(ord) is distinct from ok or public.studio_publica_open_order_v2(page) is not distinct from ok or
   (history->>'cancelledUnpaid')::boolean is distinct from ok or history->>'canRequest' is distinct from 'false'
   then raise exception 'incorrect release % %',scenario,history;end if;
  if not ok then
   begin
    perform public.studio_publica_intent_v2(buyer,page,gen_random_uuid(),o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',2);
    raise exception 'duplicate %',scenario;
   exception when invalid_parameter_value then if sqlerrm<>'PENDING_ORDER' then raise;end if;end;
  else
   if history->>'receiptState' is distinct from 'held' or public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim') is distinct from 'disabled'
    or (public.studio_publica_intent_v2(buyer,page,req,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',2)->>'orderId')::uuid is distinct from ord
    or public.studio_publica_finance_completion_v1(ord,buyer) is not null or public.studio_publica_paid_review_v2(page,2) is not null
    then raise exception 'old order became usable';end if;
   perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),2,'submit',jsonb_set(doc,'{content,title}','"Corrigida"'),null,true);
   fresh:=(public.studio_publica_intent_v2(buyer,page,gen_random_uuid(),o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',3)->>'orderId')::uuid;
   if fresh is null or fresh=ord or not public.studio_publica_open_order_v2(page)
    or (select count(*) from public.studio_publica_bindings_v1 where page_id=page)<>2
    or exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=fresh)
    or not exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=ord)
    or exists(select 1 from public.studio_publica_bindings_v1 where page_id=page and refund_state is not null)
    then raise exception 'unsafe restart';end if;
  end if;
 end loop;
end $test$;
rollback;
