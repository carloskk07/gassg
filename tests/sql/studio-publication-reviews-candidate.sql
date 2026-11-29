\set ON_ERROR_STOP on
-- The entire fixture is disposable; never run against hosted production.
begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); m uuid:=gen_random_uuid();
 docid uuid; new_id uuid; key1 uuid:=gen_random_uuid();
 doc jsonb:='{"version":1,"theme":"forest","title":"Publicação CI","subtitle":"","blocks":[]}'::jsonb;
 newer jsonb:='{"version":1,"theme":"sand","title":"Rascunho privado CI","subtitle":"","blocks":[]}'::jsonb;
 slug text:='studio-review-ci-'||substr(gen_random_uuid()::text,1,8);
 result jsonb; reader text; fn regprocedure;
begin
 if not (select relrowsecurity from pg_class where oid='public.studio_publication_reviews_v1'::regclass)
 or has_table_privilege('anon','public.studio_publication_reviews_v1','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.studio_publication_reviews_v1','SELECT,INSERT,UPDATE,DELETE')
 then raise exception 'REVIEW_RLS_ACL_INVALID';end if;
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
 ('studio_publication_owner_v1','studio_publication_change_v1','studio_publication_view_v1','studio_publication_queue_v1','studio_publication_report_v1','studio_publication_reports_queue_v1')
 loop
  if has_function_privilege('anon',fn::oid,'EXECUTE') or has_function_privilege('authenticated',fn::oid,'EXECUTE')
   or not has_function_privilege('service_role',fn::oid,'EXECUTE') then raise exception 'REVIEW_RPC_ACL_INVALID';end if;
  foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
   if exists(select 1 from pg_roles where rolname=reader) then
    if not has_table_privilege(reader,'public.studio_publication_reviews_v1','SELECT')
     or has_table_privilege(reader,'public.studio_publication_reviews_v1','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or has_function_privilege(reader,fn::oid,'EXECUTE') then raise exception 'REVIEW_BACKUP_ACL_INVALID';end if;
   end if;
  end loop;
 end loop;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now()
 from unnest(array[a,b,m]) uid;
 insert into public.platform_admins(user_id,active,admin_role) values(m,true,'superadmin');
 execute 'set local role service_role';
 result:=public.studio_draft_write_v1(a,'create',gen_random_uuid(),null,slug,doc,null);
 docid:=(result->>'id')::uuid;
 if public.studio_publication_view_v1(slug) is not null or public.studio_publication_owner_v1(b) is not null
 then raise exception 'PRIVATE_VISIBLE';end if;
 begin
  perform public.studio_publication_change_v1(a,docid,'submit',gen_random_uuid(),1,null,false);
  raise exception 'CONSENT_BYPASSED';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.studio_publication_change_v1(b,docid,'submit',gen_random_uuid(),1,null,true);
  raise exception 'CROSS_OWNER_SUBMIT';
 exception when no_data_found then null;end;
 result:=public.studio_publication_change_v1(a,docid,'submit',key1,1,null,true);
 if result->>'status' is distinct from 'pending' or result->>'revision' is distinct from '2'
 or public.studio_publication_view_v1(slug) is not null then raise exception 'PENDING_VISIBLE';end if;
 if public.studio_publication_change_v1(a,docid,'submit',key1,1,null,true) is distinct from result
 then raise exception 'REPLAY_FAILED';end if;
 begin
  perform public.studio_publication_change_v1(a,docid,'approve',gen_random_uuid(),2,1,null);
  raise exception 'UNAUTHORIZED_APPROVAL';
 exception when insufficient_privilege then null;end;
 begin
  perform public.studio_publication_queue_v1(b);
  raise exception 'UNAUTHORIZED_QUEUE';
 exception when insufficient_privilege then null;end;
 if not exists(select 1 from jsonb_array_elements(public.studio_publication_queue_v1(m)) x
  where x->>'documentId'=docid::text and x->'document'=doc and not x?'owner_id')
 then raise exception 'QUEUE_PROJECTION_FAILED';end if;
 begin
  perform public.studio_publication_change_v1(m,docid,'approve',gen_random_uuid(),2,2,null);
  raise exception 'WRONG_SNAPSHOT_APPROVED';
 exception when serialization_failure then null;end;
 result:=public.studio_publication_change_v1(m,docid,'approve',gen_random_uuid(),2,1,null);
 if result->>'status' is distinct from 'approved' or public.studio_publication_view_v1(slug)->'document' is distinct from doc
 then raise exception 'APPROVAL_FAILED';end if;
 -- Public reports attach only to the current approved revision and deduplicate.
 if public.studio_publication_report_v1(slug,1,'fraud') is distinct from '{"source":"studio_report_v1","accepted":true}'::jsonb
 then raise exception 'REPORT_FAILED';end if;
 perform public.studio_publication_report_v1(slug,1,'fraud');
 perform public.studio_publication_report_v1(slug,1,'privacy');
 if (select count(*) from public.studio_publication_reports_v1 where document_id=docid)<>2 then raise exception 'REPORT_DUPLICATED';end if;
 if not exists(select 1 from jsonb_array_elements(public.studio_publication_reports_queue_v1(m)) x where x->>'documentId'=docid::text and x->'reasons'='["fraud","privacy"]'::jsonb and x->'document'=doc and not x?'owner_id')
 then raise exception 'REPORT_QUEUE_INVALID';end if;
 begin
  perform public.studio_publication_reports_queue_v1(b);raise exception 'REPORT_QUEUE_UNAUTHORIZED';
 exception when insufficient_privilege then null;end;
 begin
  perform public.studio_publication_report_v1(slug,2,'fraud');raise exception 'REPORT_WRONG_SNAPSHOT';
 exception when no_data_found then null;end;
 begin
  perform public.studio_publication_change_v1(b,docid,'dismiss_reports',gen_random_uuid(),3,1,null);raise exception 'REPORT_DISMISS_UNAUTHORIZED';
 exception when insufficient_privilege then null;end;
 -- Roll back this independent report dismissal scenario; keep the original
 -- fixture's shared revision unchanged for existing publication regression.
 begin
  result:=public.studio_publication_change_v1(m,docid,'dismiss_reports',gen_random_uuid(),3,1,null);
  if result->>'status' is distinct from 'approved' or public.studio_publication_reports_queue_v1(m)<>'[]'::jsonb or public.studio_publication_view_v1(slug)->'document' is distinct from doc then raise exception 'REPORT_DISMISS_FAILED';end if;
  perform public.studio_publication_report_v1(slug,1,'fraud');
  if public.studio_publication_reports_queue_v1(m)<>'[]'::jsonb then raise exception 'REPORT_REOPENED_BY_DUPLICATE';end if;
  raise exception 'TEST_ROLLBACK' using errcode='P0099';
 exception when sqlstate 'P0099' then null;end;
 result:=public.studio_draft_change_v1(a,docid,'save',gen_random_uuid(),3,newer);
 if result->>'revision' is distinct from '4' or public.studio_publication_view_v1(slug)->'document' is distinct from doc
 or public.studio_publication_view_v1(slug)?'owner_id' then raise exception 'DRAFT_LEAKED';end if;
 result:=public.studio_publication_change_v1(a,docid,'submit',gen_random_uuid(),4,null,true);
 if public.studio_publication_view_v1(slug) is not null then raise exception 'UNREVIEWED_REPLACEMENT_VISIBLE';end if;
 if exists(select 1 from public.studio_publication_reports_v1 where document_id=docid) then raise exception 'OLD_REPORTS_RETAINED';end if;
 result:=public.studio_publication_change_v1(m,docid,'reject',gen_random_uuid(),5,4,null);
 if result->>'status' is distinct from 'rejected' or public.studio_publication_view_v1(slug) is not null
 or (select snapshot from public.studio_publication_reviews_v1 where owner_id=a) is not null
 then raise exception 'REJECTION_FAILED';end if;
 result:=public.studio_publication_change_v1(a,docid,'submit',gen_random_uuid(),6,null,true);
 result:=public.studio_publication_change_v1(m,docid,'approve',gen_random_uuid(),7,6,null);
 result:=public.studio_publication_change_v1(a,docid,'withdraw',gen_random_uuid(),8,null,null);
 if public.studio_publication_view_v1(slug) is not null or result->>'status' is distinct from 'withdrawn'
 then raise exception 'WITHDRAW_FAILED';end if;
 result:=public.studio_publication_change_v1(m,docid,'block',gen_random_uuid(),9,null,null);
 if result->>'status' is distinct from 'blocked' then raise exception 'BLOCK_FAILED';end if;
 perform public.studio_draft_change_v1(a,docid,'delete',gen_random_uuid(),10,null);
 if public.studio_publication_view_v1(slug) is not null then raise exception 'DELETED_VISIBLE';end if;
 result:=public.studio_draft_write_v1(a,'create',gen_random_uuid(),null,slug,newer,null);
 new_id:=(result->>'id')::uuid;
 if new_id=docid or public.studio_publication_owner_v1(a)->>'status' is distinct from 'blocked'
 then raise exception 'BLOCK_BYPASSED_BY_RECREATE';end if;
 begin
  perform public.studio_publication_change_v1(a,new_id,'submit',gen_random_uuid(),1,null,true);
  raise exception 'BLOCKED_SUBMIT';
 exception when insufficient_privilege then null;end;
 execute 'reset role';
 delete from auth.users where id in(a,b,m);
 if exists(select 1 from public.studio_publication_reviews_v1 where owner_id=a)
 then raise exception 'ACCOUNT_DELETE_ORPHAN';end if;
 raise notice 'STUDIO_PUBLICATION_SQL_OK: ACL, consent, replay, moderation, immutable snapshot, withdrawal, block survives recreate, account deletion';
end $test$;
rollback;
