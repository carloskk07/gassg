-- Disposable extension of the earlier storage fixture. No production financial
-- classification or activation is implied by these test-only stubs.
alter table auth.users add column email text not null default 'fixture@example.invalid',add column deleted_at timestamptz,add column banned_until timestamptz;
alter table public.studio_premium_orders_candidate_v1 alter column id set default gen_random_uuid(),add unique(owner_id,request_key);
alter table public.studio_sector_offer_approval_candidate_v1 add column terms_body text not null default 'Fixture terms — not released',add column approval_sha256 text,add column approved_at timestamptz not null default statement_timestamp();
update public.studio_sector_offer_approval_candidate_v1 set approval_sha256=encode(sha256(convert_to(terms_body,'UTF8')),'hex');
alter table public.studio_premium_receipt_anchors_candidate_v1 add column external_reference text,add column seller_id text;
create table public.studio_premium_issuance_claims_candidate_v1(order_id uuid primary key references public.studio_premium_orders_candidate_v1);
create table public.studio_premium_grants_candidate_v1(order_id uuid primary key);
create table public.studio_sector_intent_control_candidate_v1(singleton boolean primary key,enabled boolean,checkout_ready boolean,delivery_ready boolean,recovery_ready boolean);
insert into public.studio_sector_intent_control_candidate_v1 values(true,true,true,true,true);
create table public.studio_premium_controls_candidate_v1(singleton boolean primary key,checkout_enabled boolean,delivery_enabled boolean,net_enabled boolean,realization_enabled boolean,pool_enabled boolean,pool_maturity_days integer);
insert into public.studio_premium_controls_candidate_v1 values(true,true,true,true,true,true,7);
create table public.studio_premium_direct_policy_candidate_v1(singleton boolean primary key,enabled boolean,inviter_bps integer,maturity_days integer);
insert into public.studio_premium_direct_policy_candidate_v1 values(true,true,200,7);
create table public.publica_fixture_finance(enabled boolean);
insert into public.publica_fixture_finance values(false);
create function public.studio_sector_finance_product_candidate_v1(p_product text) returns boolean language sql stable as $$
 select p_product in ('studio_publica_30','studio_publica_90','studio_publica_365') and (select enabled from public.publica_fixture_finance)
$$;
-- Exact existing central approval, anchor and issuance functions audited from
-- the authoritative schema, executed only in this fixture database.
CREATE OR REPLACE FUNCTION public.studio_sector_approved_offer_candidate_v1(p_product text)
 RETURNS TABLE(id uuid, product_key text, policy_version text, terms_version text, price_cents integer, duration_days integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_anchor_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare a public.studio_premium_receipt_anchors_candidate_v1%rowtype; v_reference text;
begin
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[0-9]{4,20}$' then raise exception 'PREMIUM_INVALID_ANCHOR';end if;
 if not exists(select 1 from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner) then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 v_reference:='tamao-studio-premium-'||replace(p_order::text,'-','');
 insert into public.studio_premium_receipt_anchors_candidate_v1(order_id,external_reference,seller_id) values(p_order,v_reference,p_seller) on conflict(order_id) do nothing;
 select * into strict a from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order;
 if a.seller_id<>p_seller or a.external_reference<>v_reference then raise exception 'PREMIUM_ANCHOR_CONFLICT';end if;
 return a.external_reference;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_claim_issuance_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_order is null or p_owner is null or p_seller is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select x.* into o from public.studio_premium_orders_candidate_v1 x
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=x.id
 where x.id=p_order and x.owner_id=p_owner and a.seller_id=p_seller;
 if not found then return 'unavailable';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 if not found then return 'unavailable';end if;
 if f.product_key<>'studio_extra_projects' then
  -- Same approval/cardinality checks as the guarded writer. No legacy
  -- advanced design/page insights or arbitrary product key accepted.
  lock table public.studio_premium_offers_candidate_v1 in share mode;
  lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
  perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
  if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready) then return 'disabled';end if;
  if not exists(select 1 from public.studio_sector_approved_offer_candidate_v1(f.product_key) a where a.id=f.id and a.policy_version=f.policy_version and a.terms_version=o.terms_version and a.price_cents=f.price_cents) then return 'unavailable';end if;
 end if;
 if exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=p_order) then return 'existing';end if;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then return 'disabled';end if;
 if o.created_at>clock_timestamp() or o.created_at+interval '24 hours'<=clock_timestamp()+interval '31 minutes' then return 'expired';end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order)
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order) then return 'existing';end if;
 insert into public.studio_premium_issuance_claims_candidate_v1(order_id) values(p_order) on conflict do nothing;
 if not found then return 'existing';end if;
 return 'acquired';
end $function$;
