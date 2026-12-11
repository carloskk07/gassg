-- Candidate extension of existing Studio order/receipt ledger. NOT a production migration.
-- Apply only in a disposable transaction. Do not enable real sales: checkout/fulfillment
-- and financial realization for sector products are not wired yet.
alter table public.studio_premium_offers_candidate_v1
 drop constraint studio_premium_offers_candidate_v1_product_key_check;
alter table public.studio_premium_offers_candidate_v1
 add constraint studio_premium_offers_candidate_v1_product_key_check
 check(product_key in ('studio_extra_projects','studio_advanced_design','studio_page_insights',
 'studio_suite_restaurante',
 'studio_planner_restaurante',
 'studio_campaign_restaurante',
 'studio_suite_confeitaria',
 'studio_planner_confeitaria',
 'studio_campaign_confeitaria',
 'studio_suite_barbearia',
 'studio_planner_barbearia',
 'studio_campaign_barbearia',
 'studio_suite_laboratorio_protese',
 'studio_planner_laboratorio_protese',
 'studio_campaign_laboratorio_protese',
 'studio_suite_oficina',
 'studio_planner_oficina',
 'studio_campaign_oficina',
 'studio_suite_comercio',
 'studio_planner_comercio',
 'studio_campaign_comercio',
 'studio_suite_eventos',
 'studio_planner_eventos',
 'studio_campaign_eventos',
 'studio_suite_fotografia',
 'studio_planner_fotografia',
 'studio_campaign_fotografia',
 'studio_suite_artesanato',
 'studio_planner_artesanato',
 'studio_campaign_artesanato',
 'studio_suite_jardinagem',
 'studio_planner_jardinagem',
 'studio_campaign_jardinagem',
 'studio_suite_limpeza',
 'studio_planner_limpeza',
 'studio_campaign_limpeza',
 'studio_suite_reforma',
 'studio_planner_reforma',
 'studio_campaign_reforma',
 'studio_suite_educacao',
 'studio_planner_educacao',
 'studio_campaign_educacao',
 'studio_suite_rural',
 'studio_planner_rural',
 'studio_campaign_rural',
 'studio_suite_loja_online',
 'studio_planner_loja_online',
 'studio_campaign_loja_online',
 'studio_suite_assistencia',
 'studio_planner_assistencia',
 'studio_campaign_assistencia',
 'studio_suite_grafica',
 'studio_planner_grafica',
 'studio_campaign_grafica',
 'studio_suite_estetica_auto',
 'studio_planner_estetica_auto',
 'studio_campaign_estetica_auto',
 'studio_suite_entregas',
 'studio_planner_entregas',
 'studio_campaign_entregas',
 'studio_suite_freelancer',
 'studio_planner_freelancer',
 'studio_campaign_freelancer',
 'studio_suite_padaria',
 'studio_planner_padaria',
 'studio_campaign_padaria',
 'studio_suite_pizzaria',
 'studio_planner_pizzaria',
 'studio_campaign_pizzaria',
 'studio_suite_lancheria',
 'studio_planner_lancheria',
 'studio_campaign_lancheria',
 'studio_suite_sorveteria',
 'studio_planner_sorveteria',
 'studio_campaign_sorveteria',
 'studio_suite_floricultura',
 'studio_planner_floricultura',
 'studio_campaign_floricultura',
 'studio_suite_petshop',
 'studio_planner_petshop',
 'studio_campaign_petshop',
 'studio_suite_banho_tosa',
 'studio_planner_banho_tosa',
 'studio_campaign_banho_tosa',
 'studio_suite_salao_beleza',
 'studio_planner_salao_beleza',
 'studio_campaign_salao_beleza',
 'studio_suite_manicure',
 'studio_planner_manicure',
 'studio_campaign_manicure',
 'studio_suite_costura',
 'studio_planner_costura',
 'studio_campaign_costura',
 'studio_suite_marcenaria',
 'studio_planner_marcenaria',
 'studio_campaign_marcenaria',
 'studio_suite_serralheria',
 'studio_planner_serralheria',
 'studio_campaign_serralheria',
 'studio_suite_eletricista',
 'studio_planner_eletricista',
 'studio_campaign_eletricista',
 'studio_suite_encanador',
 'studio_planner_encanador',
 'studio_campaign_encanador',
 'studio_suite_pintor',
 'studio_planner_pintor',
 'studio_campaign_pintor',
 'studio_suite_vidracaria',
 'studio_planner_vidracaria',
 'studio_campaign_vidracaria',
 'studio_suite_hotelaria',
 'studio_planner_hotelaria',
 'studio_campaign_hotelaria',
 'studio_suite_turismo',
 'studio_planner_turismo',
 'studio_campaign_turismo',
 'studio_suite_locacao',
 'studio_planner_locacao',
 'studio_campaign_locacao',
 'studio_suite_transportadora',
 'studio_planner_transportadora',
 'studio_campaign_transportadora',
 'studio_suite_mudancas',
 'studio_planner_mudancas',
 'studio_campaign_mudancas',
 'studio_suite_estacionamento',
 'studio_planner_estacionamento',
 'studio_campaign_estacionamento',
 'studio_suite_lavanderia',
 'studio_planner_lavanderia',
 'studio_campaign_lavanderia',
 'studio_suite_papelaria',
 'studio_planner_papelaria',
 'studio_campaign_papelaria',
 'studio_suite_produtor_conteudo',
 'studio_planner_produtor_conteudo',
 'studio_campaign_produtor_conteudo',
 'studio_suite_marketing',
 'studio_planner_marketing',
 'studio_campaign_marketing',
 'studio_suite_associacao',
 'studio_planner_associacao',
 'studio_campaign_associacao',
 'studio_suite_feirante',
 'studio_planner_feirante',
 'studio_campaign_feirante',
 'studio_suite_reparos_celular',
 'studio_planner_reparos_celular',
 'studio_campaign_reparos_celular',
 'studio_suite_personalizados',
 'studio_planner_personalizados',
 'studio_campaign_personalizados'));
create table public.studio_sector_offer_approval_candidate_v1(
 offer_id uuid primary key references public.studio_premium_offers_candidate_v1(id) on delete restrict,
 product_key text not null check(product_key in ('studio_suite_restaurante',
 'studio_planner_restaurante',
 'studio_campaign_restaurante',
 'studio_suite_confeitaria',
 'studio_planner_confeitaria',
 'studio_campaign_confeitaria',
 'studio_suite_barbearia',
 'studio_planner_barbearia',
 'studio_campaign_barbearia',
 'studio_suite_laboratorio_protese',
 'studio_planner_laboratorio_protese',
 'studio_campaign_laboratorio_protese',
 'studio_suite_oficina',
 'studio_planner_oficina',
 'studio_campaign_oficina',
 'studio_suite_comercio',
 'studio_planner_comercio',
 'studio_campaign_comercio',
 'studio_suite_eventos',
 'studio_planner_eventos',
 'studio_campaign_eventos',
 'studio_suite_fotografia',
 'studio_planner_fotografia',
 'studio_campaign_fotografia',
 'studio_suite_artesanato',
 'studio_planner_artesanato',
 'studio_campaign_artesanato',
 'studio_suite_jardinagem',
 'studio_planner_jardinagem',
 'studio_campaign_jardinagem',
 'studio_suite_limpeza',
 'studio_planner_limpeza',
 'studio_campaign_limpeza',
 'studio_suite_reforma',
 'studio_planner_reforma',
 'studio_campaign_reforma',
 'studio_suite_educacao',
 'studio_planner_educacao',
 'studio_campaign_educacao',
 'studio_suite_rural',
 'studio_planner_rural',
 'studio_campaign_rural',
 'studio_suite_loja_online',
 'studio_planner_loja_online',
 'studio_campaign_loja_online',
 'studio_suite_assistencia',
 'studio_planner_assistencia',
 'studio_campaign_assistencia',
 'studio_suite_grafica',
 'studio_planner_grafica',
 'studio_campaign_grafica',
 'studio_suite_estetica_auto',
 'studio_planner_estetica_auto',
 'studio_campaign_estetica_auto',
 'studio_suite_entregas',
 'studio_planner_entregas',
 'studio_campaign_entregas',
 'studio_suite_freelancer',
 'studio_planner_freelancer',
 'studio_campaign_freelancer',
 'studio_suite_padaria',
 'studio_planner_padaria',
 'studio_campaign_padaria',
 'studio_suite_pizzaria',
 'studio_planner_pizzaria',
 'studio_campaign_pizzaria',
 'studio_suite_lancheria',
 'studio_planner_lancheria',
 'studio_campaign_lancheria',
 'studio_suite_sorveteria',
 'studio_planner_sorveteria',
 'studio_campaign_sorveteria',
 'studio_suite_floricultura',
 'studio_planner_floricultura',
 'studio_campaign_floricultura',
 'studio_suite_petshop',
 'studio_planner_petshop',
 'studio_campaign_petshop',
 'studio_suite_banho_tosa',
 'studio_planner_banho_tosa',
 'studio_campaign_banho_tosa',
 'studio_suite_salao_beleza',
 'studio_planner_salao_beleza',
 'studio_campaign_salao_beleza',
 'studio_suite_manicure',
 'studio_planner_manicure',
 'studio_campaign_manicure',
 'studio_suite_costura',
 'studio_planner_costura',
 'studio_campaign_costura',
 'studio_suite_marcenaria',
 'studio_planner_marcenaria',
 'studio_campaign_marcenaria',
 'studio_suite_serralheria',
 'studio_planner_serralheria',
 'studio_campaign_serralheria',
 'studio_suite_eletricista',
 'studio_planner_eletricista',
 'studio_campaign_eletricista',
 'studio_suite_encanador',
 'studio_planner_encanador',
 'studio_campaign_encanador',
 'studio_suite_pintor',
 'studio_planner_pintor',
 'studio_campaign_pintor',
 'studio_suite_vidracaria',
 'studio_planner_vidracaria',
 'studio_campaign_vidracaria',
 'studio_suite_hotelaria',
 'studio_planner_hotelaria',
 'studio_campaign_hotelaria',
 'studio_suite_turismo',
 'studio_planner_turismo',
 'studio_campaign_turismo',
 'studio_suite_locacao',
 'studio_planner_locacao',
 'studio_campaign_locacao',
 'studio_suite_transportadora',
 'studio_planner_transportadora',
 'studio_campaign_transportadora',
 'studio_suite_mudancas',
 'studio_planner_mudancas',
 'studio_campaign_mudancas',
 'studio_suite_estacionamento',
 'studio_planner_estacionamento',
 'studio_campaign_estacionamento',
 'studio_suite_lavanderia',
 'studio_planner_lavanderia',
 'studio_campaign_lavanderia',
 'studio_suite_papelaria',
 'studio_planner_papelaria',
 'studio_campaign_papelaria',
 'studio_suite_produtor_conteudo',
 'studio_planner_produtor_conteudo',
 'studio_campaign_produtor_conteudo',
 'studio_suite_marketing',
 'studio_planner_marketing',
 'studio_campaign_marketing',
 'studio_suite_associacao',
 'studio_planner_associacao',
 'studio_campaign_associacao',
 'studio_suite_feirante',
 'studio_planner_feirante',
 'studio_campaign_feirante',
 'studio_suite_reparos_celular',
 'studio_planner_reparos_celular',
 'studio_campaign_reparos_celular',
 'studio_suite_personalizados',
 'studio_planner_personalizados',
 'studio_campaign_personalizados')),
 policy_version text not null, terms_version text not null,
 price_cents integer not null check(price_cents between 1 and 1000000000),
 duration_days integer not null check(duration_days between 1 and 366),
 approval_sha256 text not null check(approval_sha256 ~ '^[a-f0-9]{64}$'),
 approved_at timestamptz not null,
 revoked_at timestamptz check(revoked_at is null or revoked_at>=approved_at)
);
create table public.studio_sector_intent_control_candidate_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into public.studio_sector_intent_control_candidate_v1 default values;
alter table public.studio_sector_offer_approval_candidate_v1 enable row level security;
alter table public.studio_sector_intent_control_candidate_v1 enable row level security;
revoke all on public.studio_sector_offer_approval_candidate_v1,public.studio_sector_intent_control_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_sector_offer_approval_candidate_v1,public.studio_sector_intent_control_candidate_v1 to service_role;
do $acl$ declare r text;begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on public.studio_sector_offer_approval_candidate_v1,public.studio_sector_intent_control_candidate_v1 from %I',r);
   execute format('grant select on public.studio_sector_offer_approval_candidate_v1,public.studio_sector_intent_control_candidate_v1 to %I',r);
  end if;
 end loop;
end $acl$;
-- Server-only, approved immutable snapshot. No suggested price fallback.
create function public.studio_sector_approved_offer_candidate_v1(p_product text)
returns table(id uuid,product_key text,policy_version text,terms_version text,price_cents integer,duration_days integer)
language sql stable security invoker set search_path=pg_catalog as $$
 select f.id,f.product_key,f.policy_version,f.terms_version,f.price_cents,f.duration_days
 from public.studio_premium_offers_candidate_v1 f
 join public.studio_sector_offer_approval_candidate_v1 a on a.offer_id=f.id
 where f.product_key=p_product and a.product_key=f.product_key
 and a.policy_version=f.policy_version and a.terms_version=f.terms_version
 and a.price_cents=f.price_cents and a.duration_days=f.duration_days
 and a.approved_at<=statement_timestamp() and a.revoked_at is null
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled)
 -- Ambiguous approvals fail closed rather than silently selecting a price.
 and 1=(select count(*) from public.studio_sector_offer_approval_candidate_v1 x where x.product_key=p_product and x.revoked_at is null and x.approved_at<=statement_timestamp())
$$;
revoke all on function public.studio_sector_approved_offer_candidate_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_approved_offer_candidate_v1(text) to service_role;
-- Same existing order table and owner advisory lock. No separate payment ledger.
-- Private writer requires actual verified auth.users identity and exact server
-- approval. Browser cannot execute it or directly mutate order records.
create function studio_premium_intent_private.studio_sector_intent_candidate_v1(
 p_owner uuid,p_key uuid,p_offer uuid,p_product text,p_policy text,p_terms text
) returns uuid language plpgsql volatile security definer set search_path=pg_catalog as $$
declare f record;o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_owner is null or p_key is null or p_offer is null or p_product is null or p_policy is null or p_terms is null then raise exception 'SECTOR_INVALID_INTENT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 if not exists(select 1 from auth.users u where u.id=p_owner and u.is_anonymous=false and u.email_confirmed_at is not null and u.email_confirmed_at<=clock_timestamp() and nullif(u.email,'') is not null) then raise exception 'SECTOR_IDENTITY';end if;
 -- Serialize operator changes to gates/approvals with order creation.
 -- Protect the approved-offer cardinality against concurrent insertion/revocation.
 lock table public.studio_premium_offers_candidate_v1 in share mode;
 lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 perform 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=p_offer for share;
 select * into f from public.studio_sector_approved_offer_candidate_v1(p_product);
 if not found or f.id<>p_offer or f.policy_version<>p_policy or f.terms_version<>p_terms then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'SECTOR_REPLAY_CONFLICT';end if;
  return o.id;
 end if;
 -- Conservative: only one order per exact product until repeat-purchase/
 -- abandonment rules are approved. Do not charge for an unimplemented renewal.
 if exists(select 1 from public.studio_premium_orders_candidate_v1 prior join public.studio_premium_offers_candidate_v1 pf on pf.id=prior.offer_id where prior.owner_id=p_owner and pf.product_key=p_product) then raise exception 'SECTOR_ORDER_EXISTS';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version) values(p_owner,p_key,p_offer,p_terms) returning id into o.id;
 return o.id;
end $$;
revoke all on function studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) to service_role;
create function public.studio_sector_intent_candidate_v1(p_owner uuid,p_key uuid,p_offer uuid,p_product text,p_policy text,p_terms text)
returns uuid language sql volatile security invoker set search_path=pg_catalog as $$
 select studio_premium_intent_private.studio_sector_intent_candidate_v1(p_owner,p_key,p_offer,p_product,p_policy,p_terms)
$$;
revoke all on function public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) to service_role;
-- Explicit fence: the old generic apply RPC must never grant a sector product
-- until a real delivery-specific implementation is independently homologated.
create function public.studio_sector_block_unimplemented_grant_candidate_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if new.state='active' and exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id where o.id=new.order_id and f.product_key not in ('studio_extra_projects','studio_advanced_design','studio_page_insights')) then
  raise exception 'SECTOR_DELIVERY_NOT_IMPLEMENTED';
 end if;
 return new;
end $$;
revoke all on function public.studio_sector_block_unimplemented_grant_candidate_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_block_unimplemented_grant_candidate_v1() to service_role;
create trigger studio_sector_block_unimplemented_grant before insert or update on public.studio_premium_grants_candidate_v1 for each row execute function public.studio_sector_block_unimplemented_grant_candidate_v1();
