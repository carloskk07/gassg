\set ON_ERROR_STOP on
-- Run only in disposable CI; all DDL, rows and switches rolled back.
begin;
\ir ../../scripts/studio-premium-ledger-candidate.sql
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); o uuid; o2 uuid; t text; fn regprocedure;
begin
 foreach t in array array['studio_premium_controls_candidate_v1','studio_premium_offers_candidate_v1','studio_premium_orders_candidate_v1','studio_premium_grants_candidate_v1','studio_premium_events_candidate_v1'] loop
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) or has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'PREMIUM_ACL';end if;
 end loop;
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('studio_premium_intent_candidate_v1','studio_premium_apply_candidate_v1','studio_premium_active_candidate_v1') loop
  if has_function_privilege('anon',fn::oid,'EXECUTE') or has_function_privilege('authenticated',fn::oid,'EXECUTE') or not has_function_privilege('service_role',fn::oid,'EXECUTE') then raise exception 'PREMIUM_RPC_ACL';end if;
 end loop;
 if has_table_privilege('service_role','public.studio_premium_controls_candidate_v1','UPDATE') or has_table_privilege('service_role','public.studio_premium_offers_candidate_v1','UPDATE') then raise exception 'PREMIUM_GATE_ACL';end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,is_anonymous,created_at,updated_at)
 select uid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',uid||'@example.org',now(),false,now(),now() from unnest(array[a,b]) uid;
 insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days) values(f,'studio_extra_projects','fixture-v1','fixture-terms',1000,30);
 execute 'set local role service_role';
 begin perform public.studio_premium_intent_candidate_v1(a,k,f,'fixture-terms');raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_DISABLED' then raise;end if;end;
 execute 'reset role';
 update public.studio_premium_controls_candidate_v1 set checkout_enabled=true,delivery_enabled=true;
 execute 'set local role service_role';
 o:=public.studio_premium_intent_candidate_v1(a,k,f,'fixture-terms');
 if public.studio_premium_intent_candidate_v1(a,k,f,'fixture-terms')<>o then raise exception 'PREMIUM_INTENT_REPLAY';end if;
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_UNPAID_ACCESS';end if;
 begin perform public.studio_premium_apply_candidate_v1(o,b,'pay-1','event-bad','deliver',1000);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_ORDER_MISMATCH' then raise;end if;end;
 begin perform public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-bad','deliver',999);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_AMOUNT_MISMATCH' then raise;end if;end;
 if public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-1','deliver',1000)<>'applied' then raise exception 'PREMIUM_DELIVERY';end if;
 if public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-1','deliver',1000)<>'replayed' then raise exception 'PREMIUM_EVENT_REPLAY';end if;
 if not public.studio_premium_active_candidate_v1(a,'studio_extra_projects') or public.studio_premium_active_candidate_v1(b,'studio_extra_projects') then raise exception 'PREMIUM_OWNER_SCOPE';end if;
 -- Test expiry in the disposable fixture only. No production clock override.
 update public.studio_premium_grants_candidate_v1 set delivered_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day' where order_id=o;
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_EXPIRED_ACCESS';end if;
 o2:=public.studio_premium_intent_candidate_v1(b,gen_random_uuid(),f,'fixture-terms');
 begin perform public.studio_premium_apply_candidate_v1(o2,b,'pay-1','event-2','deliver',1000);raise exception 'UNEXPECTED_SUCCESS';exception when unique_violation then null;end;
 if public.studio_premium_active_candidate_v1(b,'studio_extra_projects') then raise exception 'PREMIUM_DUPLICATE_PAYMENT';end if;
 perform public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-hold','hold',0);
 if public.studio_premium_active_candidate_v1(a,'studio_extra_projects') then raise exception 'PREMIUM_HOLD_ACCESS';end if;
 perform public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-partial','reverse',100);
 perform public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-hold-after-partial','hold',0);
 if (select reversed_cents from public.studio_premium_grants_candidate_v1 where order_id=o)<>100 then raise exception 'PREMIUM_HOLD_ERASED_REFUND';end if;
 perform public.studio_premium_apply_candidate_v1(o,a,'pay-1','event-full','reverse',1000);
 if (select state from public.studio_premium_grants_candidate_v1 where order_id=o)<>'revoked' then raise exception 'PREMIUM_NOT_REVOKED';end if;
 perform public.studio_premium_apply_candidate_v1(o2,b,'pay-2','event-early','reverse',1000);
 begin perform public.studio_premium_apply_candidate_v1(o2,b,'pay-2','event-late','deliver',1000);raise exception 'UNEXPECTED_SUCCESS';exception when raise_exception then if sqlerrm<>'PREMIUM_ALREADY_DELIVERED' then raise;end if;end;
 if public.studio_premium_active_candidate_v1(b,'studio_extra_projects') then raise exception 'PREMIUM_LATE_PAYMENT_ACCESS';end if;
 if (select delivered_at from public.studio_premium_grants_candidate_v1 where order_id=o2) is not null then raise exception 'PREMIUM_FALSE_DELIVERY_EVIDENCE';end if;
 execute 'reset role';
 raise notice 'STUDIO_PREMIUM_LEDGER_CANDIDATE_OK: RLS ACL, closed gates, exact replay, binding, duplicate provider payment, hold, cumulative reversal, late approval denied';
end $test$;
rollback;
