-- Isolated candidate only. NOT a hosted migration or renewal policy.
-- Use after the ledger and before commercial activation. Existing fixtures
-- may still call the original RPC; no claim of global enforcement until
-- every official intent writer is switched and the old path is fenced.
-- This deliberately denies a second purchase of the same product, even
-- after expiry/refund, until a commercial renewal/abandonment policy exists.
create function public.studio_premium_guarded_intent_candidate_v1(p_owner uuid,p_key uuid,p_offer uuid,p_terms text)
returns uuid language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare f public.studio_premium_offers_candidate_v1%rowtype;
 o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'PREMIUM_ISOLATION_REQUIRED';end if;
 if p_owner is null or p_key is null or p_offer is null or p_terms is null then raise exception 'PREMIUM_INVALID_INTENT';end if;
 -- Serialize different request keys from the same verified owner. Subsequent
 -- reads in this volatile function see the committed winning intent.
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=p_offer;
 if not found or f.product_key<>'studio_extra_projects' or p_terms<>f.terms_version then raise exception 'PREMIUM_OFFER_MISMATCH';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'PREMIUM_REPLAY_CONFLICT';end if;
  return o.id;
 end if;
 -- Never substitute a different key for a previously consented intent.
 -- A new key is rejected, not silently aliased or created as a new order.
 -- Existing orders remain accessible through owner-authenticated history.
 if exists(select 1 from public.studio_premium_orders_candidate_v1 prior
  join public.studio_premium_offers_candidate_v1 prior_offer on prior_offer.id=prior.offer_id
  where prior.owner_id=p_owner and prior_offer.product_key=f.product_key) then
  raise exception 'PREMIUM_ORDER_EXISTS';
 end if;
 return public.studio_premium_intent_candidate_v1(p_owner,p_key,p_offer,p_terms);
end $$;
revoke all on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_guarded_intent_candidate_v1(uuid,uuid,uuid,text) to service_role;
