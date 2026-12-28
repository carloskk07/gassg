-- Disposable database with a mocked HTTP queue, never real accounts.
begin;
do $test$
declare buyer uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid(); moderator uuid; page uuid; o jsonb;
 ord uuid; replacement uuid; ref text; payment text; idempotency uuid; decision uuid; before_doc jsonb; doc jsonb; fixed jsonb;
 detail jsonb; answer jsonb; job jsonb; chosen boolean; choice text; item int; ver int; free_update boolean;
begin
 if current_database()<>'publica_prepay' or to_regclass('public.publica_fixture_finance') is null or to_regclass('net.fixture_requests') is null then raise exception 'WRONG_DB';end if;
 if has_function_privilege('service_role','public.studio_publica_expire_fixes_v4()','execute')
 or has_function_privilege('service_role','public.studio_publica_refund_pending_v4(uuid)','execute') then raise exception 'grants';end if;
 insert into auth.users(id,email_confirmed_at) values(buyer,statement_timestamp()),(other_user,statement_timestamp());
 select user_id into strict moderator from public.platform_admins where active and admin_role='superadmin';
 before_doc:='{"kind":"tamao.publica","version":1,"content":{"title":"Versão ativa","subtitle":"","version":1,"theme":"forest","blocks":[]}}';
 doc:='{"kind":"tamao.publica","version":1,"content":{"title":"Revisar","subtitle":"","version":1,"theme":"forest","blocks":[{"type":"link","label":"Site","url":"https://tamao.com.br/"}]}}';
 fixed:=jsonb_set(doc,'{content,blocks,0,url}','"https://tamao.com.br/ferramentas/"');
 for i in 1..9 loop
  page:=gen_random_uuid();decision:=gen_random_uuid();payment:=(996000000+i)::text;
  chosen:=i<>3;free_update:=i in (2,9);choice:=case i when 4 then 'privacy' when 5 then 'rights' when 6 then 'policy' else 'link' end;
  item:=case when choice='link' then 1 end;
  perform public.studio_publica_create_bounded_v1(buyer,page,'correcao-'||i);
  idempotency:=gen_random_uuid();
  perform public.studio_publica_submit_v4(buyer,page,idempotency,1,case when free_update then before_doc else doc end,true,chosen);
  begin perform public.studio_publica_submit_v4(buyer,page,idempotency,1,case when free_update then before_doc else doc end,true,not chosen);
   raise exception 'changed consent';exception when invalid_parameter_value then if sqlerrm<>'IDEMPOTENCY_CONFLICT' then raise;end if; end;
  begin perform public.studio_publica_reject_v4(moderator,page,decision,2,2,'text',null);raise exception 'unpaid';exception when serialization_failure then null;end;
  o:=public.studio_publica_offer_v1('studio_publica_30');
  ord:=(public.studio_publica_intent_v2(buyer,page,gen_random_uuid(),o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',290,30,o->>'approvalSha256',2)->>'orderId')::uuid;
  ref:=public.studio_publica_issue_v1(buyer,page,ord,'123456789','anchor');
  if public.studio_publica_issue_v1(buyer,page,ord,'123456789','claim') is distinct from 'acquired' then raise exception 'claim';end if;
  perform public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,lpad(i::text,64,'a'),'BRL',290,'confirmed',0,false,clock_timestamp());
  ver:=2;
  if free_update then
   perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),2,'approve',2,null);
   perform public.studio_publica_submit_v4(buyer,page,gen_random_uuid(),3,doc,true,chosen);
   if i=9 then
    insert into public.studio_publica_reports_v1(page_id,revision,reason,reports) values(page,2,'privacy',1);
   end if;
   ver:=4;
  end if;
  delete from net.fixture_requests;
  begin perform public.studio_publica_reject_v4(buyer,page,decision,ver,ver,choice,item);raise exception 'self review';exception when insufficient_privilege then null;end;
  begin perform public.studio_publica_reject_v4(moderator,page,decision,ver,ver,'link',2);raise exception 'missing item';exception when invalid_parameter_value then null;end;
  begin perform public.studio_publica_reject_v4(moderator,page,decision,ver,ver,'price',1);raise exception 'wrong field';exception when invalid_parameter_value then null;end;
  if exists(select 1 from net.fixture_requests) then raise exception 'invalid review refunded';end if;
  for j in 1..2 loop
   answer:=public.studio_publica_reject_v4(moderator,page,decision,ver,ver,choice,item);
   if (answer->>'revision')::int is distinct from ver+1 then raise exception 'replay';end if;
  end loop;
  begin perform public.studio_publica_reject_v4(moderator,page,decision,ver,ver,'text',null);raise exception 'modified replay';exception when invalid_parameter_value then if sqlerrm<>'IDEMPOTENCY_CONFLICT' then raise;end if;end;
  if (select count(*) from net.fixture_requests)<>(case when free_update then 0 else 1 end) then raise exception 'refund mismatch';end if;
  if free_update then
   if public.studio_publica_detail_v1(buyer,page,false)->'approved' is distinct from before_doc then raise exception 'previous version lost';end if;
  elsif public.studio_publica_project_v1('correcao-'||i) is not null or public.studio_publica_finance_completion_v1(ord,buyer) is not null
   or public.studio_premium_network_source_candidate_v1(ord) is not null then raise exception 'unapproved page';end if;
  begin perform public.studio_publica_detail_v1(other_user,page,false);raise exception 'foreign read';exception when no_data_found then null;end;
  if public.studio_publica_detail_v1(moderator,page,true)?'feedback' or public.studio_publica_mine_v1(buyer)::text like '%"copy"%' then raise exception 'copy leaked';end if;
  detail:=public.studio_publica_detail_v1(buyer,page,false);
  if detail#>>'{page,needsCorrection}' is distinct from 'true' or detail#>>'{feedback,reason}' is distinct from choice
   or (detail#>>'{feedback,item}')::int is distinct from item then raise exception 'missing reason';end if;
  if chosen and choice='link' and i<>9 then
   if detail#>'{feedback,copy}' is distinct from doc or (detail#>>'{feedback,until}')::timestamptz>clock_timestamp()+interval '168 hours' then raise exception 'copy missing';end if;
  elsif detail#>>'{feedback,copy}' is not null or detail#>>'{feedback,until}' is not null then raise exception 'retained without permission';end if;
  begin perform public.studio_publica_submit_v4(buyer,page,gen_random_uuid(),ver+1,doc,true,true);raise exception 'unchanged';
   exception when invalid_parameter_value then if sqlerrm<>'CORRECTION_REQUIRED' then raise;end if;end;
  if i=7 then
   update public.studio_publica_pages_v1 set fix_until=statement_timestamp()-interval '1 minute' where id=page;
   if public.studio_publica_detail_v1(buyer,page,false)#>>'{feedback,copy}' is not null then raise exception 'expired copy';end if;
   perform public.studio_publica_dispatch_tick_v1();
   if exists(select 1 from public.studio_publica_pages_v1 where id=page and fix_document is not null) then raise exception 'expired bytes';end if;
  elsif i=8 then
   begin perform public.studio_publica_discard_fix_v4(other_user,page,ver+1);raise exception 'other removal';exception when serialization_failure then null;end;
   begin perform public.studio_publica_discard_fix_v4(buyer,page,ver);raise exception 'stale removal';exception when serialization_failure then null;end;
   perform public.studio_publica_discard_fix_v4(buyer,page,ver+1);
   if public.studio_publica_detail_v1(buyer,page,false)#>>'{feedback,copy}' is not null then raise exception 'not removed';end if;
  end if;
  perform public.studio_publica_submit_v4(buyer,page,gen_random_uuid(),ver+1,fixed,true,false);
  detail:=public.studio_publica_detail_v1(buyer,page,false);
  if (detail#>>'{page,refundPending}')::boolean is distinct from (not free_update)
   or not exists(select 1 from jsonb_array_elements(public.studio_publica_mine_v1(buyer)) p
    where p->>'id'=page::text and (p->>'refundPending')::boolean=(not free_update))
   then raise exception 'incorrect refund summary';end if;
  if detail?'feedback' or detail->'pending' is distinct from fixed or
   exists(select 1 from public.studio_publica_pages_v1 where id=page and (fix_key is not null or keep_for_fix or fix_document is not null or declined_hash is not null))
   or (select count(*) from public.studio_publica_bindings_v1 where page_id=page)<>1 then raise exception 'replacement';end if;
  if not free_update then
   if i=1 then
    select public.studio_publica_refund_claim_v2(encode(sha256(convert_to(headers->>'X-Tamao-Refund-Ticket','UTF8')),'hex'))
     into strict job from net.fixture_requests where body='{}'::jsonb;
    if public.studio_premium_record_receipt_candidate_v1(ord,buyer,ref,'123456789',payment,repeat('b',64),'BRL',290,'refunded',290,false,
     (select confirmed_at from public.studio_premium_receipts_candidate_v1 where order_id=ord)) is distinct from 'revoked' then raise exception 'receipt not reversed';end if;
   end if;
   begin perform public.studio_publica_intent_v2(buyer,page,gen_random_uuid(),o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',290,30,o->>'approvalSha256',ver+2);
    raise exception 'charged before refund';exception when invalid_parameter_value then if sqlerrm<>'PENDING_ORDER' then raise;end if;end;
   if i=1 then
    if public.studio_publica_refund_finish_v2(ord,(job->>'lease')::uuid,'confirmed','123456') is distinct from true then raise exception 'refund failed';end if;
    if public.studio_publica_detail_v1(buyer,page,false)#>>'{page,refundPending}' is distinct from 'false'
     then raise exception 'refund summary not released';end if;
    -- Read the new rows in a separate statement.
    -- A subquery sharing the call's snapshot cannot observe its writes.
    idempotency:=gen_random_uuid();
    replacement:=(public.studio_publica_intent_v2(buyer,page,idempotency,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',290,30,o->>'approvalSha256',ver+2)->>'orderId')::uuid;
    if replacement is null or replacement=ord then raise exception 'replacement order missing';end if;
    if (public.studio_publica_intent_v2(buyer,page,idempotency,o->>'productKey',(o->>'id')::uuid,o->>'policyVersion',o->>'termsVersion',290,30,o->>'approvalSha256',ver+2)->>'orderId')::uuid is distinct from replacement
     then raise exception 'duplicate corrected order';end if;
    if (select count(*) from public.studio_publica_bindings_v1 where page_id=page)<>2
     or not exists(select 1 from public.studio_publica_bindings_v1 where page_id=page and order_id=ord and refund_state='confirmed')
     or not exists(select 1 from public.studio_publica_bindings_v1 where page_id=page and order_id=replacement and submitted_revision=ver+2 and refund_state is null)
     then raise exception 'incorrect corrected order history';end if;
   end if;
  end if;
 end loop;
end $test$;
do $$ declare published jsonb:=public.studio_publica_project_v1('correcao-2');
begin
 if published#>>'{document,content,title}' is distinct from 'Versão ativa' or published?'feedback' or published?'copy'
 then raise exception 'incorrect public projection';end if;
end $$;
rollback;
