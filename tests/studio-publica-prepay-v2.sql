-- Disposable PostgreSQL, only mocked pg_net. Never executed on production.
do $test$
declare buyer uuid:=gen_random_uuid(); moderator uuid; page uuid; o jsonb; ord uuid; ref text; payment text;
 key_id uuid; decision uuid; state jsonb; order_state jsonb; doc jsonb; job jsonb; token text; receipt text;
begin
 if current_database()<>'publica_prepay' or to_regclass('public.publica_fixture_finance') is null or to_regclass('net.fixture_requests') is null then raise exception 'WRONG_DB';end if;
 if exists(select 1 from pg_proc p where pronamespace='public'::regnamespace and proname like 'studio_publica_%'
  and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute')))
  or has_function_privilege('service_role','public.studio_publica_refund_tick_v2(uuid)','execute')
  or has_function_privilege('service_role','public.studio_publica_moderate_v2(uuid,uuid,uuid,bigint,text,bigint,text)','execute')
 then raise exception 'unexpected privilege';end if;
 insert into auth.users(id,email_confirmed_at) values(buyer,statement_timestamp());
 select user_id into strict moderator from public.platform_admins where active and admin_role='superadmin';
 for i in 1..3 loop
  page:=gen_random_uuid();key_id:=gen_random_uuid();decision:=gen_random_uuid();payment:=(992300000+i)::text;
  doc:='{"kind":"tamao.publica","version":1,"content":{"title":"Projeto isolado","subtitle":"","version":1,"theme":"forest","blocks":[]}}';
  perform public.studio_publica_create_bounded_v1(buyer,page,'teste-pago-'||i);
  perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),1,'submit',doc,null,true);
  if public.studio_publica_queue_v1(moderator) @> jsonb_build_array(jsonb_build_object('id',page)) then raise exception 'unpaid moderation';end if;
  begin perform public.studio_publica_review_v1(moderator,page,decision,2,'approve',2,null);raise exception 'unpaid approval';
   exception when serialization_failure then null;end;
  o:=public.studio_publica_offer_v1((array['studio_publica_30','studio_publica_90','studio_publica_365'])[i]);
  if o->>'termsVersion' is distinct from 'publica-20261228-v2' or strpos(o->>'terms','devolução integral')=0 then raise exception 'terms';end if;
  begin perform public.studio_publica_intent_v2(buyer,page,key_id,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',1);
   raise exception 'stale intent';exception when serialization_failure then null;end;
  begin
   update public.studio_publica_pages_v1 set pending_document=jsonb_set(doc,'{content,blocks}',
    '[{"type":"link","label":"Exemplo","url":"https://example.org/contato"}]') where id=page;
   perform public.studio_publica_intent_v2(buyer,page,key_id,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',2);
   raise exception 'example links accepted';
  exception when invalid_parameter_value then if sqlerrm<>'INVALID_DOCUMENT' then raise;end if;end;
  for u in 1..2 loop
   state:=public.studio_publica_intent_v2(buyer,page,key_id,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',(o->>'grossCents')::int,(o->>'durationDays')::int,o->>'approvalSha256',2);
   if u=2 and ord is distinct from (state->>'orderId')::uuid then raise exception 'duplicate order';end if;
   ord:=(state->>'orderId')::uuid;
  end loop;
  begin perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),2,'submit',doc,null,true);raise exception 'swapped content';
   exception when invalid_parameter_value then null;end;
  ref:=public.studio_publica_issue_v1(buyer,page,ord,'123456789','anchor');
  if public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim') is distinct from 'acquired' then raise exception 'claim';end if;
  if public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim')='acquired' then raise exception 'double issue';end if;
  receipt:=public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,repeat(i::text,64),'BRL',(o->>'grossCents')::int,'confirmed',0,false,clock_timestamp());
  if receipt<>'confirmed' or public.studio_publica_paid_review_v2(page,2) is distinct from ord then raise exception 'receipt';end if;
  if not public.studio_publica_queue_v1(moderator) @> jsonb_build_array(jsonb_build_object('id',page,'reviewPaid',true)) then raise exception 'paid queue';end if;
  if public.studio_publica_view_v1('teste-pago-'||i) is not null or public.studio_publica_finance_completion_v1(ord,buyer) is not null
    or public.studio_premium_network_source_candidate_v1(ord) is not null then raise exception 'early approval or benefits';end if;
  begin perform public.studio_publica_deliver_v1(ord);raise exception 'delivery before approval';exception when insufficient_privilege then null;end;
  if i=1 then
   for u in 1..2 loop perform public.studio_publica_review_v1(moderator,page,decision,2,'approve',2,null); end loop;
   if not exists(select 1 from public.studio_publica_terms_v1 where order_id=ord and expires_at-starts_at=interval '720 hours'
     and public.studio_publica_finance_completion_v1(ord,buyer)=starts_at) then raise exception 'approval term and accrual';end if;
   update public.studio_publica_reviews_v1 set reviewed_at=clock_timestamp()-interval '11 minutes' where request_id=decision;
   if not public.studio_publica_sale_ready_v1('studio_publica_90') then raise exception 'approved page blocked sales';end if;
   perform public.studio_publica_change_v1(buyer,page,gen_random_uuid(),3,'submit',doc,null,true);
   perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),4,'reject',4,null);
   if exists(select 1 from public.studio_publica_bindings_v1 where order_id=ord and refund_state is not null)
    or not exists(select 1 from public.studio_publica_pages_v1 where id=page and approved_revision=2)
    then raise exception 'paid update reversal';end if;
  else
   delete from net.fixture_requests;
   for u in 1..2 loop
    perform public.studio_publica_review_v1(moderator,page,decision,2,case when i=2 then 'reject' else 'block' end,case when i=2 then 2 end,null);
   end loop;
   if (select count(*) from net.fixture_requests)<>1 or exists(select 1 from public.studio_publica_terms_v1 where order_id=ord)
     or public.studio_publica_finance_completion_v1(ord,buyer) is not null then raise exception 'refusal not atomic';end if;
   select headers->>'X-Tamao-Refund-Ticket' into strict token from net.fixture_requests where body='{}'::jsonb;
   token:=encode(sha256(convert_to(token,'UTF8')),'hex');
   job:=public.studio_publica_refund_claim_v2(token);
   if job->>'payment' is distinct from payment or job->>'send' is distinct from 'true' or public.studio_publica_refund_claim_v2(token) is not null then raise exception 'invalid ticket';end if;
   if not public.studio_publica_refund_finish_v2(ord,(job->>'lease')::uuid,'confirmed','123456') then raise exception 'finish';end if;
   order_state:=public.studio_publica_orders_v1(buyer,page)->0;
   if order_state->>'refundState' is distinct from 'requested' then raise exception 'false confirmation';end if;
   update public.studio_publica_reviews_v1 set reviewed_at=clock_timestamp()-interval '11 minutes' where request_id=decision;
   if public.studio_publica_sale_ready_v1('studio_publica_365') then raise exception 'overdue refund did not block sales';end if;
   update public.studio_publica_bindings_v1 set refund_next=clock_timestamp() where order_id=ord;
   perform public.studio_publica_refund_tick_v2(ord);
   select headers->>'X-Tamao-Refund-Ticket' into token from net.fixture_requests order by id desc limit 1;
   state:=public.studio_publica_refund_claim_v2(encode(sha256(convert_to(token,'UTF8')),'hex'));
   if state->>'send' is distinct from 'false' or state->>'key' is distinct from job->>'key' then raise exception 'unsafe replay'; end if;
   select confirmed_at::text into receipt from public.studio_premium_receipts_candidate_v1 where order_id=ord;
   perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,repeat((i+3)::text,64),
    'BRL',(o->>'grossCents')::int,'refunded',(o->>'grossCents')::int,false,receipt::timestamptz);
   perform public.studio_publica_refund_finish_v2(ord,(state->>'lease')::uuid,'confirmed','123456');
   if public.studio_publica_orders_v1(buyer,page)#>>'{0,refundState}' is distinct from 'confirmed'
    or public.studio_publica_refund_tick_v2(ord) or not public.studio_publica_sale_ready_v1('studio_publica_365') then raise exception 'no terminal refund or sales did not resume';end if;
  end if;
 end loop;
 update public.studio_publica_control_v1 set refund_checked_at=clock_timestamp()-interval '11 minutes';
 if public.studio_publica_sale_ready_v1('studio_publica_30') then raise exception 'unavailable worker';end if;
end $test$;
