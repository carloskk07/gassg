-- Isolated CI only. Run the migrated body with all table and action
-- references bound to transaction-local fixtures, without definer rights.
begin;
\ir ../../scripts/order-timeouts-idle-v1.sql
\ir ../../scripts/order-timeouts-idle-v1.sql

create temp table orders(id uuid default gen_random_uuid(), status text, merchant_id uuid,
  offer_expires_at timestamptz, dispatch_due_at timestamptz, dispatched_at timestamptz,
  promised_by timestamptz, updated_at timestamptz default now(), risk_reason text, version int default 1);
create temp table order_items(order_id uuid, product_code text);
create temp table merchants(id uuid, status text, last_seen_at timestamptz);
create temp table order_events(order_id uuid, actor_user_id uuid, actor_type text, event_type text, title text, detail text);
create temp table invoked(kind text);
create function pg_temp.system_reassign_expired_order(uuid) returns void language sql as
 $$insert into pg_temp.invoked values('offer')$$;
create function pg_temp.system_expire_requote(uuid) returns void language sql as
 $$insert into pg_temp.invoked values('requote')$$;
create function pg_temp.merchant_basket_compliance_current(uuid,text[]) returns boolean language sql as
 $$select true$$;
create function pg_temp.merchant_cart_delivery_compatible(uuid,text[]) returns boolean language sql as
 $$select true$$;
create function pg_temp.system_release_and_rescue_accepted_order(uuid,text,uuid,text,text)
returns jsonb language plpgsql as $$
begin
 insert into pg_temp.invoked values($2);
 return '{"ok":true}'::jsonb;
end$$;
create function pg_temp.watch_updates() returns trigger language plpgsql as $$
begin insert into pg_temp.invoked values('update');return null;end$$;
create trigger watch_updates after update on pg_temp.orders for each statement execute function pg_temp.watch_updates();
do $clone$
begin
 execute format('create function pg_temp.watch() returns jsonb language plpgsql set search_path=pg_catalog as %L',
   (select replace(prosrc,'public.','pg_temp.') from pg_proc
     where oid='public.process_order_timeouts()'::regprocedure));
end
$clone$;
do $cases$
declare
 zero constant jsonb:='{"expiredOffersProcessed":0,"expiredRequotesProcessed":0,"acceptedOrdersRescued":0,"preparingRisked":0,"etaRisked":0}';
 r jsonb; shop uuid:=gen_random_uuid(); phase text;
begin
 if pg_temp.watch() is distinct from zero then raise exception 'IDLE_EMPTY';end if;
 insert into pg_temp.orders(status) values('CANCELLED'),('SETTLED');
 r:=pg_temp.watch();
 if r is distinct from zero or exists(select from pg_temp.invoked) then raise exception 'IDLE_HISTORY';end if;
 -- Each status must independently wake the entire original path.
 foreach phase in array array['OFFERED_TO_MERCHANT','REQUOTE_REQUIRED','PREPARING','AT_RISK','ARRIVING','OUT_FOR_DELIVERY'] loop
  insert into pg_temp.orders(status) values(phase);
  perform pg_temp.watch();
  if (select count(*) from pg_temp.invoked where kind='update')<>2 then raise exception 'WATCH_MISSED %',phase;end if;
  delete from pg_temp.orders where status=phase;
  delete from pg_temp.invoked;
 end loop;
 insert into pg_temp.merchants values(shop,'active',now());
 insert into pg_temp.orders(status,offer_expires_at) values
  ('OFFERED_TO_MERCHANT',now()-interval '1 minute'),('OFFERED_TO_MERCHANT',now()+interval '1 hour'),
  ('REQUOTE_REQUIRED',now()-interval '1 minute');
 insert into pg_temp.orders(status,merchant_id,dispatch_due_at) values ('PREPARING',shop,now()-interval '1 minute');
 insert into pg_temp.orders(status,promised_by) values
  ('OUT_FOR_DELIVERY',now()-interval '1 minute'),('ARRIVING',now()-interval '1 minute');
 r:=pg_temp.watch();
 if r is distinct from '{"expiredOffersProcessed":1,"expiredRequotesProcessed":1,"acceptedOrdersRescued":0,"preparingRisked":1,"etaRisked":2}'::jsonb
    or (select count(*) from pg_temp.order_events)<>3
    or (select count(*) from pg_temp.invoked where kind in ('offer','requote'))<>2
 then raise exception 'WATCH_DUE %',r;end if;
 update pg_temp.merchants set last_seen_at=null;
 delete from pg_temp.orders where status in ('OFFERED_TO_MERCHANT','REQUOTE_REQUIRED');
 r:=pg_temp.watch();
 if r is distinct from jsonb_set(zero,'{acceptedOrdersRescued}','1')
   or not exists(select from pg_temp.invoked where kind='merchant_offline_before_dispatch')
   or (select count(*) from pg_temp.order_events)<>3
 then raise exception 'WATCH_RESCUE_OR_DUPLICATE %',r;end if;
 raise notice 'ORDER_IDLE_OK: no update statements while idle, six statuses wake, due vs future, risk, ETA, offline rescue, no duplicate events, replay safe.';
end
$cases$;
rollback;
