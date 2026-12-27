-- Only for disposable PostgreSQL. Minimal shape of existing authoritative
-- production relations (columns and states inspected in Supabase). No secret,
-- real customer, provider call or actual payment.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean not null default false);
create table public.platform_admins(user_id uuid primary key,active boolean not null,admin_role text not null);
create table public.studio_premium_offers_candidate_v1(id uuid primary key,product_key text not null,policy_version text not null,terms_version text not null,price_cents integer not null,duration_days integer not null);
create table public.studio_premium_orders_candidate_v1(id uuid primary key,owner_id uuid not null references auth.users,request_key uuid not null,offer_id uuid not null references public.studio_premium_offers_candidate_v1,terms_version text not null,created_at timestamptz not null default statement_timestamp());
create table public.studio_premium_receipt_anchors_candidate_v1(order_id uuid primary key references public.studio_premium_orders_candidate_v1);
create table public.studio_premium_receipts_candidate_v1(order_id uuid primary key references public.studio_premium_receipt_anchors_candidate_v1,provider_payment_id text not null unique,state text not null,reversed_cents integer not null,confirmed_at timestamptz);
create table public.studio_sector_offer_approval_candidate_v1(offer_id uuid primary key references public.studio_premium_offers_candidate_v1,product_key text not null,policy_version text not null,terms_version text not null,price_cents integer not null,duration_days integer not null,revoked_at timestamptz);
create table public.studio_premium_grants_candidate_v1(order_id uuid primary key references public.studio_premium_orders_candidate_v1,provider_payment_id text not null,state text not null,reversed_cents integer not null default 0);
