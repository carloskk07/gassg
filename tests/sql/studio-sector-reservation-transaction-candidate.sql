-- Disposable proof only. No public schema, production migration, receipt, grant or money.
-- Run exclusively in the isolated Supabase CI database. All fixtures roll back.
begin;
set local lock_timeout='5s';
set local statement_timeout='25s';
create temp table studio_sector_proof_orders(
 id uuid primary key, owner_id uuid not null, product_key text not null,
 offer_id uuid not null, terms_version text not null, gross_cents integer not null check(gross_cents>0)
) on commit drop;
create temp table studio_sector_proof_receipts(
 order_id uuid primary key references pg_temp.studio_sector_proof_orders(id),
 provider_payment_id text not null unique, verified_receiver boolean not null,
 verified_provider boolean not null, state text not null check(state in ('pending','confirmed','held','revoked')),
 gross_cents integer not null, reversed_cents integer not null check(reversed_cents>=0 and reversed_cents<=gross_cents),
 check(state<>'confirmed' or reversed_cents=0)
) on commit drop;
create temp table studio_sector_proof_grants(
 order_id uuid primary key references pg_temp.studio_sector_proof_receipts(order_id),
 provider_payment_id text not null unique, resource text not null,
 expires_at timestamptz not null, revoked boolean not null default false
) on commit drop;
create temp table studio_sector_proof_uses(
 request_id uuid primary key, order_id uuid not null references pg_temp.studio_sector_proof_grants(order_id),
 state text not null check(state in ('reserved','completed','released')),
 digest text, check((state='completed' and digest is not null and digest ~ '^[0-9a-f]{64}$') or (state<>'completed' and digest is null))
) on commit drop;
-- A package has one use. The partial unique index is a final invariant, even if
-- a future implementation accidentally omits the read under the row lock.
create unique index studio_sector_proof_one_live_use on pg_temp.studio_sector_proof_uses(order_id) where state in ('reserved','completed');

create function pg_temp.studio_sector_proof_transition(
 p_order uuid,p_owner uuid,p_product text,p_resource text,p_request uuid,p_action text,p_digest text default null
) returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare
 o pg_temp.studio_sector_proof_orders%rowtype;
 r pg_temp.studio_sector_proof_receipts%rowtype;
 g pg_temp.studio_sector_proof_grants%rowtype;
 u pg_temp.studio_sector_proof_uses%rowtype;
begin
 if p_order is null or p_owner is null or p_request is null or p_product is null or p_resource is null or p_action is null
 or p_action not in ('reserve','complete','release')
 or (p_action='complete' and (p_digest is null or p_digest !~ '^[0-9a-f]{64}$'))
 or (p_action<>'complete' and p_digest is not null) then return 'invalid'; end if;
 -- Lock order -> receipt -> grant consistently. Receipt reversal must use the
 -- same lock order in any real implementation. This is not a production RPC.
 select * into o from pg_temp.studio_sector_proof_orders where id=p_order and owner_id=p_owner and product_key=p_product for update;
 if not found then return 'unavailable'; end if;
 select * into r from pg_temp.studio_sector_proof_receipts where order_id=p_order for update;
 if not found then return 'awaiting_payment'; end if;
 select * into g from pg_temp.studio_sector_proof_grants where order_id=p_order for update;
 if not found then return 'awaiting_grant'; end if;
 if g.resource is distinct from p_resource or g.provider_payment_id is distinct from r.provider_payment_id then return 'unavailable'; end if;
 -- Release is internal cleanup only. No new entitlement is created by release.
 -- Re-read the receipt before any reserve or completion, including a retry.
 if p_action<>'release' then
  if not r.verified_receiver or not r.verified_provider or r.gross_cents<>o.gross_cents then return 'review_required';end if;
  if r.state='revoked' or r.reversed_cents=r.gross_cents then return 'reversed';end if;
  if r.state='held' or r.reversed_cents>0 then return 'hold';end if;
  if r.state<>'confirmed' then return 'awaiting_payment';end if;
  if g.revoked or g.expires_at<=clock_timestamp() then return 'unavailable';end if;
 end if;
 select * into u from pg_temp.studio_sector_proof_uses where request_id=p_request for update;
 if found then
  if u.order_id<>p_order then return 'idempotency_conflict';end if;
  if p_action='reserve' then return 'already_'||u.state;end if;
  if p_action='complete' and u.state='completed' then return case when u.digest=p_digest then 'already_completed' else 'idempotency_conflict' end;end if;
  if p_action='release' and u.state='released' then return 'already_released';end if;
  if u.state<>'reserved' then return 'invalid_transition';end if;
  update pg_temp.studio_sector_proof_uses set state=case when p_action='complete' then 'completed' else 'released' end,digest=p_digest where request_id=p_request;
  return case when p_action='complete' then 'completed' else 'released' end;
 end if;
 if p_action<>'reserve' then return 'invalid_transition';end if;
 if exists(select 1 from pg_temp.studio_sector_proof_uses where order_id=p_order and state in ('reserved','completed')) then return 'insufficient_units';end if;
 -- The uniqueness constraints also protect cross-order request races.
 begin
  insert into pg_temp.studio_sector_proof_uses(request_id,order_id,state) values(p_request,p_order,'reserved');
 exception when unique_violation then return 'conflict';end;
 return 'reserved';
end $$;

do $proof$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 owner_a uuid:='00000000-0000-4000-8000-000000000003';
 owner_b uuid:='00000000-0000-4000-8000-000000000004';
 offer uuid:='00000000-0000-4000-8000-000000000005';
 q1 uuid:='00000000-0000-4000-8000-000000000006';
 q2 uuid:='00000000-0000-4000-8000-000000000007';
 q3 uuid:='00000000-0000-4000-8000-000000000008';
 key text:='studio_suite_restaurante'; resource text:='suite:restaurante';
 digest text:=repeat('a',64);
begin
 insert into pg_temp.studio_sector_proof_orders values(a,owner_a,key,offer,'t1',990),(b,owner_b,'studio_campaign_restaurante',offer,'t1',290);
 insert into pg_temp.studio_sector_proof_receipts values(a,'fixture-1',true,true,'confirmed',990,0);
 begin
  insert into pg_temp.studio_sector_proof_receipts values(b,'fixture-1',true,true,'confirmed',290,0);
  raise exception 'DUPLICATE_PAYMENT_ACCEPTED';
 exception when unique_violation then null;end;
 insert into pg_temp.studio_sector_proof_receipts values(b,'fixture-2',true,true,'confirmed',290,0);
 insert into pg_temp.studio_sector_proof_grants values(a,'fixture-1',resource,'2099-01-01',false),(b,'fixture-2','campaign:restaurante','2099-01-01',false);
 if pg_temp.studio_sector_proof_transition(a,owner_b,key,resource,q1,'reserve')<>'unavailable' then raise exception 'FOREIGN_OWNER';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,'studio_campaign_restaurante',resource,q1,'reserve')<>'unavailable' then raise exception 'WRONG_PRODUCT';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,'suite:pizzaria',q1,'reserve')<>'unavailable' then raise exception 'WRONG_SECTOR';end if;
 update pg_temp.studio_sector_proof_receipts set verified_receiver=false where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'review_required' then raise exception 'WRONG_RECEIVER';end if;
 update pg_temp.studio_sector_proof_receipts set verified_receiver=true,gross_cents=989 where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'review_required' then raise exception 'WRONG_AMOUNT';end if;
 update pg_temp.studio_sector_proof_receipts set gross_cents=990,state='pending' where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'awaiting_payment' then raise exception 'UNCONFIRMED_PAYMENT';end if;
 update pg_temp.studio_sector_proof_receipts set state='confirmed' where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'reserved' then raise exception 'RESERVE_FAILED';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'already_reserved' then raise exception 'RESERVE_REPLAY';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'reserve')<>'insufficient_units' then raise exception 'DOUBLE_RESERVE';end if;
 if pg_temp.studio_sector_proof_transition(b,owner_b,'studio_campaign_restaurante','campaign:restaurante',q1,'reserve')<>'idempotency_conflict' then raise exception 'CROSS_ORDER_REQUEST';end if;
 update pg_temp.studio_sector_proof_receipts set state='held',reversed_cents=1 where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'complete',digest)<>'hold' then raise exception 'REVERSAL_RACE';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'hold' then raise exception 'REPLAY_AFTER_HOLD';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'release')<>'released' then raise exception 'RELEASE_FAILED';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'release')<>'already_released' then raise exception 'RELEASE_REPLAY';end if;
 -- Independent fixture resets the hold to exercise completion, not a real refund recovery policy.
 update pg_temp.studio_sector_proof_receipts set state='confirmed',reversed_cents=0 where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q1,'reserve')<>'already_released' then raise exception 'REUSE_RELEASED_ID';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'reserve')<>'reserved' then raise exception 'RESERVE_AFTER_RELEASE';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'complete',digest)<>'completed' then raise exception 'COMPLETE_FAILED';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'complete',digest)<>'already_completed' then raise exception 'COMPLETE_REPLAY';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'complete',repeat('b',64))<>'idempotency_conflict' then raise exception 'DIGEST_CHANGED';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'release')<>'invalid_transition' then raise exception 'RELEASE_COMPLETED';end if;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q3,'reserve')<>'insufficient_units' then raise exception 'DOUBLE_CONSUMPTION';end if;
 begin
  insert into pg_temp.studio_sector_proof_uses values(q3,a,'reserved',null);
  raise exception 'INDEX_DOUBLE_USE';
 exception when unique_violation then null;end;
 update pg_temp.studio_sector_proof_receipts set state='revoked',reversed_cents=990 where order_id=a;
 if pg_temp.studio_sector_proof_transition(a,owner_a,key,resource,q2,'complete',digest)<>'reversed' then raise exception 'REFUND_REPLAY';end if;
 if (select count(*) from pg_temp.studio_sector_proof_uses where order_id=a and state='completed')<>1 then raise exception 'FINAL_BALANCE';end if;
 raise notice 'STUDIO_SECTOR_TRANSACTION_PROOF_OK: one payment, one package, exact owner/product, immutable replay, hold and reversal';
end $proof$;
rollback;
