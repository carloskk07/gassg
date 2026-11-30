\set ON_ERROR_STOP on
begin;
\ir ../../scripts/studio-premium-ledger-candidate.sql
\ir ../../scripts/studio-premium-receipt-bridge-candidate.sql
\ir ../../scripts/studio-extra-projects-candidate.sql
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); o uuid; p uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); sk uuid:=gen_random_uuid(); dk uuid:=gen_random_uuid(); x uuid;
 doc jsonb:='{"version":1,"theme":"forest","title":"Projeto adicional CI","subtitle":"","blocks":[]}'::jsonb;
 newer jsonb:='{"version":1,"theme":"ocean","title":"Atualizado CI","subtitle":"","blocks":[]}'::jsonb;
 v jsonb; free_project jsonb; free_id uuid; ref text; paid_at timestamptz; fn regprocedure;
begin
 if not (select relrowsecurity from pg_class where oid='public.studio_extra_projects_candidate_v1'::regclass) or has_table_privilege('anon','public.studio_extra_projects_candidate_v1','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.studio_extra_projects_candidate_v1','SELECT,INSERT,UPDATE,DELETE') then raise exception 'EXTRA_RLS_ACL';end if;
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'studio_extra_%_candidate_v1' loop
  if has_function_privilege('anon',fn::oid,'EXECUTE') or has_function_privilege('authenticated',fn::oid,'EXECUTE') or not has_function_privilege('service_role',fn::oid,'EXECUTE') then raise exception 'EXTRA_RPC_ACL';end if;
 end loop;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now() from unnest(array[a,b]) uid;
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values(f,'studio_extra_projects','fixture-v1','fixture-terms',1990,30);
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true;
 execute 'set local role service_role';
 free_project:=public.studio_draft_write_v1(a,'create',gen_random_uuid(),null,'extra-free-ci-'||substr(a::text,1,8),doc,null);
 free_id:=(free_project->>'id')::uuid;
 begin perform public.studio_extra_write_candidate_v1(a,p,'create',k,null,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_ACCESS_REQUIRED' then raise;end if;end;
 o:=public.studio_premium_intent_candidate_v1(a,gen_random_uuid(),f,'fixture-terms');
 if public.studio_extra_deliver_candidate_v1(o,b)<>'unavailable' or public.studio_extra_deliver_candidate_v1(o,a)<>'awaiting_confirmation' then raise exception 'EXTRA_DELIVERY_BINDING';end if;
 ref:=public.studio_premium_anchor_candidate_v1(o,a,'123456789');
 paid_at:=clock_timestamp();
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('a',64),'BRL',1990,'confirmed',0,false,paid_at)<>'confirmed' then raise exception 'EXTRA_RECEIPT';end if;
 begin perform public.studio_extra_write_candidate_v1(a,p,'create',k,null,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_ACCESS_REQUIRED' then raise;end if;end;
 -- Product-specific delivery uses only the persisted canonical receipt.
 if public.studio_extra_deliver_candidate_v1(o,a)<>'delivered' then raise exception 'EXTRA_DELIVERY_FAILED';end if;
 if public.studio_extra_deliver_candidate_v1(o,a)<>'already_delivered' then raise exception 'EXTRA_DELIVERY_REPLAY';end if;
 if (select count(*) from public.studio_premium_events_candidate_v1 where order_id=o and action='deliver')<>1 then raise exception 'EXTRA_DELIVERY_DUPLICATE';end if;
 v:=public.studio_extra_write_candidate_v1(a,p,'create',k,null,doc);
 if v->'draft'<>doc or (v->>'revision')::bigint<>1 or public.studio_extra_write_candidate_v1(a,p,'create',k,null,doc)<>v then raise exception 'EXTRA_CREATE_REPLAY';end if;
 if public.studio_extra_read_candidate_v1(b,p) is not null or public.studio_extra_list_candidate_v1(b)<>'[]'::jsonb then raise exception 'EXTRA_OWNER_ISOLATION';end if;
 begin perform public.studio_extra_write_candidate_v1(b,p,'save',gen_random_uuid(),1,newer);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_NOT_FOUND' then raise;end if;end;
 v:=public.studio_extra_write_candidate_v1(a,p,'save',sk,1,newer);
 if v->'draft'<>newer or (v->>'revision')::bigint<>2 or public.studio_extra_write_candidate_v1(a,p,'save',sk,1,newer)<>v then raise exception 'EXTRA_SAVE_REPLAY';end if;
 begin perform public.studio_extra_write_candidate_v1(a,p,'save',gen_random_uuid(),1,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_REVISION_CONFLICT' then raise;end if;end;
 for i in 1..3 loop
  x:=gen_random_uuid();perform public.studio_extra_write_candidate_v1(a,x,'create',gen_random_uuid(),null,doc);
 end loop;
 if jsonb_array_length(public.studio_extra_list_candidate_v1(a))<>4 then raise exception 'EXTRA_CAP_COUNT';end if;
 begin perform public.studio_extra_write_candidate_v1(a,gen_random_uuid(),'create',gen_random_uuid(),null,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_CAPACITY' then raise;end if;end;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('b',64),'BRL',1990,'refunded',1990,false,paid_at)<>'revoked' then raise exception 'EXTRA_REFUND';end if;
 if public.studio_premium_record_receipt_candidate_v1(o,a,ref,'123456789','1234567890',repeat('c',64),'BRL',1990,'confirmed',0,false,paid_at)<>'revoked' then raise exception 'EXTRA_STALE_CONFIRMATION';end if;
 if public.studio_extra_deliver_candidate_v1(o,a)<>'blocked' then raise exception 'EXTRA_DELIVERY_AFTER_REFUND';end if;
 if public.studio_extra_read_candidate_v1(a,p)->'draft'<>newer then raise exception 'EXTRA_CONTENT_LOST';end if;
 begin perform public.studio_extra_write_candidate_v1(a,p,'save',gen_random_uuid(),2,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_ACCESS_REQUIRED' then raise;end if;end;
 -- A STABLE reader inside the same expression as VOLATILE writes can
 -- observe the statement's pre-write snapshot. Separate each command and
 -- assert both response and persisted state; no change to the production logic.
 v:=public.studio_extra_write_candidate_v1(a,p,'delete',dk,2,null);
 if v is not null then raise exception 'EXTRA_DELETE_RESPONSE';end if;
 if public.studio_extra_read_candidate_v1(a,p) is not null then raise exception 'EXTRA_DELETE_READBACK';end if;
 if not exists(select 1 from public.studio_extra_projects_candidate_v1 where id=p and owner_id=a and deleted and draft is null and revision=3 and last_key=dk) then raise exception 'EXTRA_DELETE_TOMBSTONE';end if;
 v:=public.studio_extra_write_candidate_v1(a,p,'delete',dk,2,null);
 if v is not null then raise exception 'EXTRA_DELETE_REPLAY_RESPONSE';end if;
 if public.studio_extra_read_candidate_v1(a,p) is not null or jsonb_array_length(public.studio_extra_list_candidate_v1(a))<>3 then raise exception 'EXTRA_DELETE_REPLAY_READBACK';end if;
 if not exists(select 1 from public.studio_extra_projects_candidate_v1 where id=p and owner_id=a and deleted and draft is null and revision=3 and last_key=dk) then raise exception 'EXTRA_DELETE_REPLAY_MUTATED';end if;
 begin perform public.studio_extra_write_candidate_v1(a,p,'delete',dk,1,null);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_REPLAY_CONFLICT' then raise;end if;end;
 if exists(select 1 from public.studio_extra_projects_candidate_v1 where id=p and draft is not null) then raise exception 'EXTRA_DELETED_CONTENT_RETAINED';end if;
 begin perform public.studio_extra_write_candidate_v1(a,p,'create',k,null,doc);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'STUDIO_EXTRA_EXISTS' then raise;end if;end;
 if public.studio_draft_owner_v1(a) is distinct from free_project or public.studio_draft_owner_v1(b) is not null then raise exception 'FREE_PROJECT_MUTATED';end if;
 v:=public.studio_draft_change_v1(a,free_id,'save',gen_random_uuid(),1,newer);
 if v->'draft' is distinct from newer or (v->>'revision')::bigint<>2 then raise exception 'FREE_PROJECT_BLOCKED_BY_REFUND';end if;
 execute 'reset role';
 raise notice 'STUDIO_EXTRA_PROJECTS_CANDIDATE_OK: real private persistence, receipt alone grants nothing, entitlement gate, owner scope, revision and replay, bounded capacity, refund blocks writes without content loss, stale approval denied, delete after refund, free project remains editable';
end $test$;
rollback;
