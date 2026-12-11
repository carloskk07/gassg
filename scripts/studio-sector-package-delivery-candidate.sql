-- Candidate only. Actual server-generated suite/planner package digest.
-- Apply only in isolated CI after sector intent + Pix claim. No hosted migration.
alter table public.studio_sector_intent_control_candidate_v1 add column delivery_ready boolean not null default false;
create table public.studio_sector_package_delivery_candidate_v1(
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 product_key text not null, provider_payment_id text not null unique,
 manifest_sha256 text not null check(manifest_sha256 ~ '^[a-f0-9]{64}$'),
 file_count integer not null check(file_count in (1,5)),
 completed_at timestamptz not null default clock_timestamp()
);
alter table public.studio_sector_package_delivery_candidate_v1 enable row level security;
revoke all on public.studio_sector_package_delivery_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_sector_package_delivery_candidate_v1 to service_role;
do $acl$ declare r text;begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on public.studio_sector_package_delivery_candidate_v1 from %I',r);
   execute format('grant select on public.studio_sector_package_delivery_candidate_v1 to %I',r);
  end if;
 end loop;
end $acl$;
-- Preserve original fence for campaigns and every unimplemented product.
-- Only a private, exact immutable package proof can permit the existing grant.
create or replace function public.studio_sector_block_unimplemented_grant_candidate_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if new.state='active' and exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id where o.id=new.order_id and f.product_key not in ('studio_extra_projects','studio_advanced_design','studio_page_insights')) and not exists(
  select 1 from public.studio_sector_package_delivery_candidate_v1 d
  join public.studio_premium_orders_candidate_v1 o on o.id=d.order_id
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
  where d.order_id=new.order_id and d.product_key=f.product_key and d.provider_payment_id=new.provider_payment_id
 ) then raise exception 'SECTOR_DELIVERY_NOT_IMPLEMENTED';end if;
 return new;
end $$;
-- Server-only immutable commit. Caller must be a trusted package generator,
-- not an HTTP-supplied digest. Same advisory lock as receipt reversal.
create function studio_premium_intent_private.studio_sector_package_commit_candidate_v1(
 p_order uuid,p_owner uuid,p_product text,p_sha text,p_files integer
) returns text language plpgsql volatile security definer set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
 r public.studio_premium_receipts_candidate_v1%rowtype; g public.studio_premium_grants_candidate_v1%rowtype;
 d public.studio_sector_package_delivery_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_order is null or p_owner is null or p_product is null or p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or p_files is null then return 'unavailable';end if;
 if not ((p_product ~ '^studio_suite_[a-z0-9_]+$' and p_files=5) or (p_product ~ '^studio_planner_[a-z0-9_]+$' and p_files=1)) then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then return 'unavailable';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=o.offer_id and product_key=p_product;
 if not found or o.terms_version<>f.terms_version then return 'unavailable';end if;
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=p_order;
 if not found or r.state<>'confirmed' or r.reversed_cents<>0 or r.confirmed_at is null then return 'blocked';end if;
 if not exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=p_order) then return 'blocked';end if;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and delivery_ready) or not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and delivery_enabled) then return 'disabled';end if;
 select * into d from public.studio_sector_package_delivery_candidate_v1 where order_id=p_order;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if d.order_id is not null then
  if d.product_key<>p_product or d.provider_payment_id<>r.provider_payment_id or d.manifest_sha256<>p_sha or d.file_count<>p_files then return 'conflict';end if;
  if g.order_id is null or g.state<>'active' or g.provider_payment_id<>r.provider_payment_id or g.reversed_cents<>0 then return 'blocked';end if;
  if g.expires_at<=clock_timestamp() then return 'expired';end if;
  return 'replayed';
 end if;
 if g.order_id is not null then return 'blocked';end if;
 -- Paid orders remain deliverable if an offer was later revoked; approval
 -- must have existed when the order was created. No current price fallback.
 if not exists(select 1 from public.studio_sector_offer_approval_candidate_v1 a where a.offer_id=f.id and a.product_key=f.product_key and a.policy_version=f.policy_version and a.terms_version=f.terms_version and a.price_cents=f.price_cents and a.duration_days=f.duration_days and a.approved_at<=o.created_at and (a.revoked_at is null or a.revoked_at>=o.created_at)) then return 'blocked';end if;
 insert into public.studio_sector_package_delivery_candidate_v1(order_id,product_key,provider_payment_id,manifest_sha256,file_count) values(p_order,p_product,r.provider_payment_id,p_sha,p_files);
 if public.studio_premium_apply_candidate_v1(p_order,p_owner,r.provider_payment_id,'studio-sector-package-v1:'||p_order::text,'deliver',f.price_cents)<>'applied' then raise exception 'SECTOR_PACKAGE_GRANT_FAILED';end if;
 if not exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and state='active' and provider_payment_id=r.provider_payment_id and reversed_cents=0) then raise exception 'SECTOR_PACKAGE_GRANT_FAILED';end if;
 return 'delivered';
end $$;
revoke all on function studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) to service_role;
create function public.studio_sector_package_commit_candidate_v1(p_order uuid,p_owner uuid,p_product text,p_sha text,p_files integer)
returns text language sql volatile security invoker set search_path=pg_catalog as $$
 select studio_premium_intent_private.studio_sector_package_commit_candidate_v1(p_order,p_owner,p_product,p_sha,p_files)
$$;
revoke all on function public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) to service_role;
