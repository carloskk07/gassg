-- The reserved namespace must be empty. Never patch a partial deployment.
do $preflight$
declare dep text;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'PUBLICA_ISOLATION';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
 if exists(select 1 from pg_class where relnamespace='public'::regnamespace and starts_with(relname,'studio_publica_'))
 or exists(select 1 from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'studio_publica_'))
 then raise exception 'PUBLICA_ALREADY_INSTALLED';end if;
 foreach dep in array array['auth.users','public.platform_admins','public.studio_premium_offers_candidate_v1',
  'public.studio_premium_orders_candidate_v1','public.studio_premium_grants_candidate_v1',
  'public.studio_premium_receipts_candidate_v1','public.studio_premium_receipt_anchors_candidate_v1',
  'public.studio_premium_issuance_claims_candidate_v1','public.studio_premium_net_candidate_v1',
  'public.studio_premium_net_review_candidate_v1','public.studio_premium_realization_candidate_v1',
  'public.studio_sector_offer_approval_candidate_v1','public.studio_premium_controls_candidate_v1',
  'public.studio_premium_direct_policy_candidate_v1','public.studio_sector_intent_control_candidate_v1'] loop
  if to_regclass(dep) is null then raise exception 'PUBLICA_DEPENDENCY: %',dep;end if;
 end loop;
 if exists(select 1 from public.studio_premium_offers_candidate_v1 where starts_with(product_key,'studio_publica_'))
 or exists(select 1 from public.studio_sector_offer_approval_candidate_v1 where starts_with(product_key,'studio_publica_'))
 then raise exception 'PUBLICA_UNEXPECTED_OFFER';end if;
end $preflight$;
