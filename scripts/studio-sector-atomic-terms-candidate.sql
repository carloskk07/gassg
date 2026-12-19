-- Closed candidate. Coordinate with the server adapter before installing:
-- the previous six-argument writer is intentionally no longer callable by service_role.
do $pre$
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready)
 or exists(select 1 from public.studio_premium_orders_candidate_v1) then raise exception 'SECTOR_TERMS_INSTALL_NOT_CLOSED';end if;
end $pre$;
create function public.studio_sector_intent_with_terms_candidate_v1(
 p_owner uuid,p_key uuid,p_offer uuid,p_product text,p_policy text,p_terms text,p_gross integer,p_days integer,p_sha text
) returns uuid language plpgsql volatile security definer set search_path=pg_catalog as $bound$
declare f record; a record;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_owner is null or p_key is null or p_offer is null or p_product is null or p_policy is null or p_terms is null or p_gross is null or p_gross<1 or p_days is null or p_days not between 1 and 366 or p_sha is null or p_sha !~ '^[a-f0-9]{64}$' then raise exception 'SECTOR_INVALID_INTENT';end if;
 if not public.studio_sector_finance_product_candidate_v1(p_product) then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 -- Same lock order as the canonical writer. Protect approved row and cardinality.
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 lock table public.studio_premium_offers_candidate_v1 in share mode;
 lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 select * into a from public.studio_sector_offer_approval_candidate_v1 where offer_id=p_offer for share;
 if not found or a.approval_sha256 is distinct from p_sha or a.revoked_at is not null then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 select * into f from public.studio_sector_approved_offer_candidate_v1(p_product);
 if not found or f.id is distinct from p_offer or f.policy_version is distinct from p_policy or f.terms_version is distinct from p_terms or f.price_cents is distinct from p_gross or f.duration_days is distinct from p_days then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 return studio_premium_intent_private.studio_sector_intent_candidate_v1(p_owner,p_key,p_offer,p_product,p_policy,p_terms);
end $bound$;
revoke all on function public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_intent_with_terms_candidate_v1(uuid,uuid,uuid,text,text,text,integer,integer,text) to service_role;
revoke all on function public.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
revoke all on function studio_premium_intent_private.studio_sector_intent_candidate_v1(uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
