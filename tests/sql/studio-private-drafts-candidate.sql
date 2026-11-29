\set ON_ERROR_STOP on
-- Local disposable integration only; canonical migration is already installed. Writes rolled back.
begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 k1 uuid:=gen_random_uuid(); k2 uuid:=gen_random_uuid(); k3 uuid:=gen_random_uuid(); k4 uuid:=gen_random_uuid();
 d jsonb:='{"version":1,"theme":"forest","title":"Privado CI","subtitle":"","blocks":[]}'::jsonb;
 d2 jsonb:='{"version":1,"theme":"sand","title":"Novo rascunho CI","subtitle":"","blocks":[]}'::jsonb;
 slug text:='studio-ci-'||substr(gen_random_uuid()::text,1,8);
 first_result jsonb; result jsonb;
 reader text;
begin
 if not (select relrowsecurity from pg_class where oid='public.studio_personal_drafts_v1'::regclass)
 then raise exception 'STUDIO_RLS_MISSING';end if;
 if has_table_privilege('anon','public.studio_personal_drafts_v1','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.studio_personal_drafts_v1','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.studio_draft_owner_v1(uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_draft_owner_v1(uuid)','EXECUTE')
 or has_function_privilege('anon','public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean)','EXECUTE')
 or has_function_privilege('authenticated','public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean)','EXECUTE')
 or not has_function_privilege('service_role','public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean)','EXECUTE')
 then raise exception 'STUDIO_ACL_INVALID';end if;
 -- The hosted readers have BYPASSRLS already; grants are SELECT only.
 -- A logical restore must not require a deployment-specific role in a policy.
 if exists(select 1 from pg_policy where polrelid='public.studio_personal_drafts_v1'::regclass)
 then raise exception 'STUDIO_ENVIRONMENT_DEPENDENT_POLICY';end if;
 foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=reader) then
   if not has_table_privilege(reader,'public.studio_personal_drafts_v1','SELECT')
   or has_table_privilege(reader,'public.studio_personal_drafts_v1','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   or has_function_privilege(reader,'public.studio_draft_owner_v1(uuid)','EXECUTE')
   or has_function_privilege(reader,'public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean)','EXECUTE')
   or has_function_privilege(reader,'public.studio_draft_change_v1(uuid,uuid,text,uuid,bigint,jsonb)','EXECUTE')
   then raise exception 'STUDIO_BACKUP_ACL_INVALID';end if;
  end if;
 end loop;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 values (a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',a||'@example.org',now(),false,now(),now()),
 (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',b||'@example.org',now(),false,now(),now());
 execute 'set local role service_role';
 first_result:=public.studio_draft_write_v1(a,'create',k1,null,slug,d,null);
 if first_result->>'revision' is distinct from '1' or first_result->>'isPublished' is distinct from 'false' then raise exception 'CREATE_FAILED';end if;
 result:=public.studio_draft_write_v1(a,'create',k1,null,slug,d,null);
 if result is distinct from first_result then raise exception 'CREATE_REPLAY_FAILED';end if;
 if public.studio_draft_owner_v1(b) is not null then raise exception 'CROSS_OWNER_READ';end if;
 begin
  perform public.studio_draft_write_v1(b,'create',gen_random_uuid(),null,slug,d,null);
  raise exception 'SLUG_COLLISION_ACCEPTED';
 exception when unique_violation then null;end;
 begin
  perform public.studio_draft_write_v1(a,'create',k1,null,slug,d2,null);
  raise exception 'IDEMPOTENCY_CONFLICT_ACCEPTED';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.studio_draft_write_v1(b,'save',gen_random_uuid(),1,null,d2,null);
  raise exception 'CROSS_OWNER_WRITE';
 exception when no_data_found then null;end;
 begin
  perform public.studio_draft_write_v1(a,'publish',k2,1,null,null,false);
  raise exception 'PUBLIC_WITHOUT_CONSENT';
 exception when invalid_parameter_value then null;end;
 result:=public.studio_draft_write_v1(a,'publish',k2,1,null,null,true);
 if result->>'revision' is distinct from '2' or result->>'publishedRevision' is distinct from '1' then raise exception 'PUBLISH_FAILED';end if;
 result:=public.studio_draft_write_v1(a,'save',k3,2,null,d2,null);
 if result->>'revision' is distinct from '3' or result->'draft' is distinct from d2 or result->>'publishedRevision' is distinct from '1'
 or (select published_document from public.studio_personal_drafts_v1 where owner_id=a) is distinct from d
 then raise exception 'DRAFT_LEAKED_INTO_SNAPSHOT';end if;
 if public.studio_draft_write_v1(a,'save',k3,2,null,d2,null) is distinct from result then raise exception 'SAVE_REPLAY_FAILED';end if;
 begin
  perform public.studio_draft_write_v1(a,'save',gen_random_uuid(),2,null,d,null);
  raise exception 'STALE_REVISION_ACCEPTED';
 exception when serialization_failure then null;end;
 result:=public.studio_draft_write_v1(a,'unpublish',k4,3,null,null,null);
 if result->>'revision' is distinct from '4' or result->>'isPublished' is distinct from 'false' or result->'draft' is distinct from d2
 or (select published_document from public.studio_personal_drafts_v1 where owner_id=a) is not null
 then raise exception 'UNPUBLISH_FAILED';end if;
 execute 'reset role';
 delete from auth.users where id=a;
 if exists(select 1 from public.studio_personal_drafts_v1 where owner_id=a) then raise exception 'ACCOUNT_DELETION_ORPHAN';end if;
 raise notice 'STUDIO_PRIVATE_DRAFT_SQL_OK: ACL, replay, collision, cross-owner, consent, snapshot, stale revision, unpublish, account deletion';
end $test$;
rollback;
