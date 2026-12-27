-- The live opener must work once. An offer is not a purchase.
do $$
declare plan record; o jsonb; owner_id uuid:=gen_random_uuid(); moderator uuid;
 page uuid:=gen_random_uuid(); ord uuid; contract jsonb;
begin
 if current_database()<>'publica_release' or to_regclass('public.publica_fixture_finance') is null then raise exception 'WRONG_DB';end if;
 if exists(select 1 from public.studio_premium_orders_candidate_v1)
 or exists(select 1 from public.studio_publica_bindings_v1)
 or (select count(*) from public.studio_premium_offers_candidate_v1)<>4
 or not exists(select 1 from public.studio_sector_approved_offer_candidate_v1('studio_micro_criar_cardapio') where price_cents=390)
 then raise exception 'legacy catalog or orders changed';end if;
 if has_function_privilege('anon','public.studio_publica_contract_v1(uuid,uuid,uuid)','execute')
 or has_function_privilege('authenticated','public.studio_publica_contract_v1(uuid,uuid,uuid)','execute')
 then raise exception 'contract published';end if;
 for plan in select * from (values ('studio_publica_30',30,290,'2,90'),('studio_publica_90',90,690,'6,90'),('studio_publica_365',365,2490,'24,90')) v(product,days,cents,formatted) loop
  o:=public.studio_publica_offer_v1(plan.product);
  if (o->>'grossCents')::integer is distinct from plan.cents or (o->>'durationDays')::integer is distinct from plan.days
   or strpos(o->>'terms','R$ '||plan.formatted)=0 or strpos(o->>'terms','Loja de exemplo')=0
   or strpos(o->>'terms','Texto específico de outro produto')<>0
   or strpos(o->>'terms','Atendimento de teste')=0 or strpos(o->>'terms','Sem renovação automática')=0
   or encode(sha256(convert_to(o->>'terms','UTF8')),'hex') is distinct from o->>'approvalSha256'
  then raise exception 'release offer %',plan.product; end if;
 end loop;
 select user_id into strict moderator from public.platform_admins where admin_role='superadmin';
 insert into auth.users(id,email_confirmed_at) values(owner_id,statement_timestamp());
 perform public.studio_publica_create_bounded_v1(owner_id,page,'contrato-teste');
 perform public.studio_publica_change_v1(owner_id,page,gen_random_uuid(),1,'submit','{"kind":"tamao.publica","version":1,"content":{"title":"Teste"}}',null,true);
 perform public.studio_publica_review_v1(moderator,page,gen_random_uuid(),2,'approve',2,null);
 o:=public.studio_publica_offer_v1('studio_publica_365');
 ord:=(public.studio_publica_intent_v1(owner_id,page,gen_random_uuid(),o->>'productKey',(o->>'id')::uuid,
   o->>'policyVersion',o->>'termsVersion',2490,365,o->>'approvalSha256')->>'orderId')::uuid;
 update public.studio_publica_control_v1 set sales_enabled=false;
 contract:=public.studio_publica_contract_v1(owner_id,page,ord);
 if contract->>'terms' is distinct from o->>'terms' or contract->>'orderId' is distinct from ord::text
 or public.studio_publica_offer_v1('studio_publica_365') is not null then raise exception 'snapshot unavailable during sales pause';end if;
 begin perform public.studio_publica_contract_v1(moderator,page,ord); raise exception 'foreign owner';exception when no_data_found then null;end;
 begin perform public.studio_publica_contract_v1(owner_id,gen_random_uuid(),ord);raise exception 'foreign page';exception when no_data_found then null;end;
 raise notice 'PUBLICA_RELEASE_OK 3 offers, exact terms, no automatic charge, preserved legacy offer, owner-only contract during sales pause';
end $$;
