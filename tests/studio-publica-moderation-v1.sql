begin;
do $$
declare owner_id uuid:=gen_random_uuid(); moderator uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 page uuid:=gen_random_uuid(); key1 uuid:=gen_random_uuid(); ack uuid:=gen_random_uuid();
 doc jsonb:='{"kind":"tamao.publica","version":1,"content":{"title":"Teste"}}'; reply jsonb; snapshot text;
begin
 insert into auth.users(id,email_confirmed_at) values(owner_id,statement_timestamp()),(moderator,statement_timestamp()),(other,statement_timestamp());
 insert into public.platform_admins values(moderator,true,'superadmin'),(owner_id,true,'superadmin'),(other,true,'finance');
 update public.studio_publica_control_v1 set workspace_enabled=true;
 perform public.studio_publica_create_bounded_v1(owner_id,page,'moderation-test');
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),1,'submit',doc,null,true);
 if public.studio_publica_queue_v1(owner_id)<>'[]'::jsonb then raise exception 'self listed';end if;
 begin
  perform public.studio_publica_review_v1(owner_id,page,key1,2,'approve',2,null);raise exception 'self approved';
 exception when insufficient_privilege then null;end;
 begin
  perform public.studio_publica_review_v1(other,page,key1,2,'approve',2,null);raise exception 'non-moderator approved';
 exception when insufficient_privilege then null;end;
 if has_function_privilege('service_role','public.studio_publica_apply_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean)','execute') then raise exception 'internal mutation exposed';end if;
 begin
  perform public.studio_publica_change_v1(moderator,page,key1,2,'approve',null,2,null);raise exception 'unlogged decision';
 exception when insufficient_privilege then null;end;
 reply:=public.studio_publica_review_v1(moderator,page,key1,2,'approve',2,null);
 if reply->>'approvedRevision' is distinct from '2' then raise exception 'not approved';end if;
 if public.studio_publica_review_v1(moderator,page,key1,2,'approve',2,null) is distinct from reply then raise exception 'non-idempotent approval';end if;
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),3,'submit',doc,null,true);
 insert into public.studio_publica_reports_v1(page_id,revision,reason,reports) values(page,2,'privacy',2);
 snapshot:=public.studio_publica_queue_v1(moderator)#>>'{0,reportKey}';
 if snapshot is null then raise exception 'missing report summary';end if;
 begin
  perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),4,'approve',4,null);raise exception 'unreviewed reports hidden';
 exception when serialization_failure then null;end;
 update public.studio_publica_reports_v1 set reports=reports+1 where page_id=page;
 begin
  perform public.studio_publica_review_v1(moderator,page,ack,4,'resolve',2,snapshot);raise exception 'new reports lost';
 exception when serialization_failure then null;end;
 snapshot:=public.studio_publica_queue_v1(moderator)#>>'{0,reportKey}';
 perform public.studio_publica_review_v1(moderator,page,ack,4,'resolve',2,snapshot);
 perform public.studio_publica_review_v1(moderator,page,ack,4,'resolve',2,snapshot);
 if public.studio_publica_queue_v1(moderator)#>'{0,reports}' is distinct from '[]'::jsonb then raise exception 'resolved reports still shown';end if;
 perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),4,'reject',4,null);
 if public.studio_publica_queue_v1(moderator)<>'[]'::jsonb then raise exception 'queue not cleared';end if;
 update public.studio_publica_reports_v1 set reports=reports+1 where page_id=page;
 if public.studio_publica_queue_v1(moderator)#>>'{0,reports,0,count}' is distinct from '1' then raise exception 'new report missing';end if;
 perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),5,'block',null,null);
 if (select count(*) from public.studio_publica_reviews_v1 where page_id=page)<>4 or public.studio_publica_queue_v1(moderator)<>'[]'::jsonb then raise exception 'audit or blocked queue';end if;
 if has_table_privilege('authenticated','public.studio_publica_reviews_v1','select') or has_function_privilege('anon','public.studio_publica_review_v1(uuid,uuid,uuid,bigint,text,bigint,text)','execute') then raise exception 'privilege leak';end if;
 raise notice 'PUBLICA_MODERATION_OK: exact review, actor separation, report races, repeat decisions and audit trail';
end $$;
rollback;
