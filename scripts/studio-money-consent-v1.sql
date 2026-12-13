-- Companion for a CLOSED installation. This does not create a new ledger,
-- activate a product, authorize a provider or issue a grant.
lock table public.studio_premium_offers_candidate_v1, public.studio_sector_offer_approval_candidate_v1,
 public.studio_premium_orders_candidate_v1 in share row exclusive mode;
do $check$
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready)
 or exists(select 1 from public.studio_sector_offer_approval_candidate_v1)
 or exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
   where public.studio_sector_finance_product_candidate_v1(f.product_key))
 then raise exception 'STUDIO_CONSENT_NOT_CLOSED';end if;
end $check$;

-- One copy of the exact public text per immutable offer rather than per buyer.
alter table public.studio_sector_offer_approval_candidate_v1
 add column terms_body text not null,
 add constraint studio_offer_terms_digest_matches check(
   length(btrim(terms_body)) between 1 and 40000 and
   encode(sha256(convert_to(terms_body,'UTF8')),'hex')=approval_sha256);

create function studio_premium_intent_private.studio_freeze_terms_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if tg_table_name='studio_sector_offer_approval_candidate_v1' then
  if tg_op='UPDATE' and old.revoked_at is null and new.revoked_at is not null
   and (to_jsonb(old)-'revoked_at')=(to_jsonb(new)-'revoked_at') then
   new.revoked_at:=clock_timestamp();
   return new;
  end if;
  raise exception 'STUDIO_APPROVAL_IMMUTABLE';
 elsif tg_table_name='studio_premium_offers_candidate_v1' then
  if exists(select 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=old.id)
  then raise exception 'STUDIO_APPROVED_PRICE_IMMUTABLE';end if;
 elsif tg_table_name='studio_premium_orders_candidate_v1' then
  if exists(select 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=old.offer_id)
  then raise exception 'STUDIO_CONSENT_IMMUTABLE';end if;
  if tg_op='UPDATE' and exists(select 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=new.offer_id)
  then raise exception 'STUDIO_CONSENT_IMMUTABLE';end if;
 else
  raise exception 'STUDIO_CONSENT_SCOPE';
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $f$;
revoke all on function studio_premium_intent_private.studio_freeze_terms_v1() from public,anon,authenticated,service_role;
create trigger studio_protect_offer_terms before update or delete on public.studio_sector_offer_approval_candidate_v1
 for each row execute function studio_premium_intent_private.studio_freeze_terms_v1();
create trigger studio_protect_offer_price before update or delete on public.studio_premium_offers_candidate_v1
 for each row execute function studio_premium_intent_private.studio_freeze_terms_v1();
create trigger studio_protect_order_consent before update or delete on public.studio_premium_orders_candidate_v1
 for each row execute function studio_premium_intent_private.studio_freeze_terms_v1();

-- The already installed service-only writer checks the digest under its own locks.
-- Existing order.created_at is the time of registration. Keep access server-only.
create function public.studio_sector_order_terms_v1(p_order uuid,p_owner uuid)
returns table(order_id uuid,registered_at timestamptz,product_key text,policy_version text,
 terms_version text,price_cents integer,duration_days integer,approval_sha256 text,terms_body text)
language sql stable security invoker set search_path=pg_catalog as $read$
 select o.id,o.created_at,a.product_key,a.policy_version,a.terms_version,a.price_cents,
        a.duration_days,a.approval_sha256,a.terms_body
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_sector_offer_approval_candidate_v1 a on a.offer_id=f.id
 where o.id=p_order and o.owner_id=p_owner and a.approved_at<=o.created_at
 and (a.revoked_at is null or o.created_at<=a.revoked_at)
 and a.terms_version=o.terms_version and a.product_key=f.product_key
 and a.policy_version=f.policy_version and a.terms_version=f.terms_version
 and a.price_cents=f.price_cents and a.duration_days=f.duration_days;
$read$;
revoke all on function public.studio_sector_order_terms_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_order_terms_v1(uuid,uuid) to service_role;
