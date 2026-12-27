-- Run AFTER fixture and candidate schema, with ON_ERROR_STOP=1.
-- Everything here uses fictitious identifiers in a dedicated empty database.
do $$
declare
 owner_id uuid:='a0000000-0000-4000-8000-000000000001';
 outsider uuid:='a0000000-0000-4000-8000-000000000002';
 moderator uuid:='a0000000-0000-4000-8000-000000000003';
 page uuid:='b0000000-0000-4000-8000-000000000001';
 page2 uuid:='b0000000-0000-4000-8000-000000000002';
 offer1 uuid:='c0000000-0000-4000-8000-000000000001';
 offer2 uuid:='c0000000-0000-4000-8000-000000000002';
 order1 uuid:='d0000000-0000-4000-8000-000000000001';
 order2 uuid:='d0000000-0000-4000-8000-000000000002';
 doc jsonb:='{"kind":"tamao.publica","version":1,"content":{"version":1,"title":"Cardápio publicado","subtitle":"","theme":"forest","blocks":[]}}';
 doc2 jsonb:='{"kind":"tamao.publica","version":1,"content":{"version":1,"title":"Versão nova","subtitle":"","theme":"forest","blocks":[]}}';
 out1 jsonb; out2 jsonb; k uuid; payment_time timestamptz;
begin
 insert into auth.users values(owner_id,statement_timestamp(),false),(outsider,statement_timestamp(),false),(moderator,statement_timestamp(),false);
 insert into public.platform_admins values(moderator,true,'superadmin');
 perform public.studio_publica_create_v1(owner_id,page,'cardapio-teste');
 perform public.studio_publica_create_v1(owner_id,page2,'outra-pagina');
 begin perform public.studio_publica_create_v1(outsider,page,'cardapio-teste');raise exception 'unexpected replay';exception when sqlstate '22023' then null;end;
 begin perform public.studio_publica_change_v1(outsider,page,gen_random_uuid(),1,'submit',doc,null,true);raise exception 'owner isolation failed';exception when sqlstate 'P0002' then null;end;
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'private leaked';end if;
 k:=gen_random_uuid();
 out1:=public.studio_publica_change_v1(owner_id,page,k,1,'submit',doc,null,true);
 out2:=public.studio_publica_change_v1(owner_id,page,k,1,'submit',doc,null,true);
 if out1 is distinct from out2 then raise exception 'replay mismatch';end if;
 begin perform public.studio_publica_change_v1(owner_id,page,k,1,'submit',doc2,null,true);raise exception 'edited replay accepted';exception when sqlstate '22023' then null;end;
 begin perform public.studio_publica_change_v1(outsider,page,gen_random_uuid(),2,'approve',null,2,null);raise exception 'forged admin';exception when insufficient_privilege then null;end;
 begin perform public.studio_publica_change_v1(moderator,page,gen_random_uuid(),2,'approve',null,1,null);raise exception 'stale moderation';exception when serialization_failure then null;end;
 perform public.studio_publica_change_v1(moderator,page,gen_random_uuid(),2,'approve',null,2,null);
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'unpaid page leaked';end if;
 -- Fixture-only hypothetical reviewed products; production offer allowlist is
 -- intentionally untouched. Approval must match exact order and price.
 insert into public.studio_premium_offers_candidate_v1 values(offer1,'studio_publica_30','p1','t1',290,30),(offer2,'studio_publica_90','p1','t1',690,90);
 insert into public.studio_premium_orders_candidate_v1 values(order1,owner_id,gen_random_uuid(),offer1,'t1',statement_timestamp()),(order2,owner_id,gen_random_uuid(),offer2,'t1',statement_timestamp());
 begin perform public.studio_publica_bind_v1(owner_id,page,order1);raise exception 'unapproved offer accepted';exception when insufficient_privilege then null;end;
 insert into public.studio_sector_offer_approval_candidate_v1 values(offer1,'studio_publica_30','p1','t1',290,30,null),(offer2,'studio_publica_90','p1','t1',690,90,null);
 out1:=public.studio_publica_bind_v1(owner_id,page,order1);out2:=public.studio_publica_bind_v1(owner_id,page,order1);
 if out1 is distinct from out2 then raise exception 'binding replay mismatch';end if;
 begin perform public.studio_publica_bind_v1(owner_id,page2,order1);raise exception 'order reused across pages';exception when sqlstate '22023' then null;end;
 begin perform public.studio_publica_deliver_v1(order1);raise exception 'delivery without receipt';exception when insufficient_privilege then null;end;
 insert into public.studio_premium_receipt_anchors_candidate_v1 values(order1);
 insert into public.studio_premium_receipts_candidate_v1 values(order1,'123456789','pending',0,null);
 begin perform public.studio_publica_deliver_v1(order1);raise exception 'pending receipt delivered';exception when insufficient_privilege then null;end;
 update public.studio_premium_receipts_candidate_v1 set state='confirmed',confirmed_at=statement_timestamp() where order_id=order1;
 out1:=public.studio_publica_deliver_v1(order1);out2:=public.studio_publica_deliver_v1(order1);
 if out1 is distinct from out2 or (out1->>'expiresAt')::timestamptz-(out1->>'startsAt')::timestamptz<>interval '720 hours' then raise exception 'invalid delivery';end if;
 if public.studio_publica_view_v1('cardapio-teste')->'document' is distinct from doc then raise exception 'paid snapshot missing';end if;
 -- Central review holds the grant even when canonical receipt stays confirmed.
 insert into public.studio_premium_grants_candidate_v1 values(order1,'123456789','held',0);
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'central grant hold exposed';end if;
 begin perform public.studio_publica_deliver_v1(order1);raise exception 'central grant hold delivered';exception when insufficient_privilege then null;end;
 delete from public.studio_premium_grants_candidate_v1 where order_id=order1; -- fixture only; never auto-reactivate real holds

 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),3,'submit',doc2,null,true);
 if public.studio_publica_view_v1('cardapio-teste')->'document' is distinct from doc then raise exception 'pending replaced approved';end if;
 perform public.studio_publica_change_v1(moderator,page,gen_random_uuid(),4,'reject',null,4,null);
 if public.studio_publica_view_v1('cardapio-teste')->'document' is distinct from doc then raise exception 'rejected update removed page';end if;
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),5,'submit',doc2,null,true);
 perform public.studio_publica_change_v1(moderator,page,gen_random_uuid(),6,'approve',null,6,null);
 if public.studio_publica_view_v1('cardapio-teste')->'document' is distinct from doc2 then raise exception 'new snapshot missing';end if;
 perform public.studio_publica_bind_v1(owner_id,page,order2);
 insert into public.studio_premium_receipt_anchors_candidate_v1 values(order2);
 insert into public.studio_premium_receipts_candidate_v1 values(order2,'123456790','confirmed',0,statement_timestamp());
 out2:=public.studio_publica_deliver_v1(order2);
 if (out2->>'startsAt')::timestamptz<>(out1->>'expiresAt')::timestamptz or (out2->>'expiresAt')::timestamptz-(out2->>'startsAt')::timestamptz<>interval '2160 hours' then raise exception 'renewal lost period';end if;
 update public.studio_premium_receipts_candidate_v1 set state='held' where order_id=order1;
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'held payment exposed';end if;
 update public.studio_premium_receipts_candidate_v1 set state='revoked',reversed_cents=290 where order_id=order1;
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'reversed payment exposed';end if;
 update public.studio_premium_receipts_candidate_v1 set state='confirmed',reversed_cents=0 where order_id=order1;
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),7,'withdraw',null,null,null);
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'withdrawal exposed';end if;
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),8,'resume',null,null,null);
 if public.studio_publica_view_v1('cardapio-teste') is null then raise exception 'resume failed';end if;
 update public.studio_publica_terms_v1 set starts_at=statement_timestamp()-interval '30 days',expires_at=statement_timestamp() where order_id=order1;
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'expiry exposed';end if;
 perform public.studio_publica_change_v1(moderator,page,gen_random_uuid(),9,'block',null,null,null);
 begin perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),10,'resume',null,null,null);raise exception 'block bypass';exception when insufficient_privilege then null;end;
 if public.studio_publica_view_v1('cardapio-teste') is not null then raise exception 'blocked page leaked';end if;
 if has_table_privilege('anon','public.studio_publica_pages_v1','select') or has_table_privilege('authenticated','public.studio_publica_bindings_v1','insert') or has_table_privilege('service_role','public.studio_publica_terms_v1','update') then raise exception 'table privileges open';end if;
 if has_function_privilege('authenticated','public.studio_publica_view_v1(text)','execute') or has_function_privilege('anon','public.studio_publica_deliver_v1(uuid)','execute') or not has_function_privilege('service_role','public.studio_publica_view_v1(text)','execute') then raise exception 'RPC privileges open';end if;
 raise notice 'PUBLICA_STORAGE_OK: owner/admin/replay, paid visibility, pending review, renewal, hold, reversal, expiry, withdrawal, block and grants';
end $$;
