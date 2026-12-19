-- Candidate only, not a hosted migration. Extends the existing durable issuance claim.
-- Separate closed gate. Do not open before product-specific delivery, terms,
-- settlement and recovery are homologated. No second table or receiving account.
alter table public.studio_sector_intent_control_candidate_v1 add column checkout_ready boolean not null default false;
create or replace function public.studio_premium_claim_issuance_candidate_v1(p_order uuid,p_owner uuid,p_seller text)
returns text language plpgsql security definer set search_path=pg_catalog as $$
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
end $$;
revoke all on function public.studio_premium_claim_issuance_candidate_v1(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_claim_issuance_candidate_v1(uuid,uuid,text) to service_role;
