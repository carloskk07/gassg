-- Included inside the disposable bundle transaction. Strip the outbound
-- portion before compiling an invoker-only probe against temporary data.
\ir ../../scripts/studio-bundle-delivery-idle-v1.sql
\ir ../../scripts/studio-bundle-delivery-idle-v1.sql
savepoint studio_idle_proofs;
create temp table clube_coupon_net_auto_config_v1_931(id boolean, enabled boolean);
create temp table studio_bundle_pix_claim_candidate_v1(reservation_id int, expires_at timestamptz, reconcile_checked_at timestamptz);
create temp table studio_bundle_delivery_candidate_v1(reservation_id int);
create temp table studio_bundle_payment_binding_candidate_v1(reservation_id int);
create temp table studio_bundle_payment_hold_candidate_v1(reservation_id int);
create temp table release_probe(ready boolean, hits integer);
insert into pg_temp.release_probe values(false,0);
create function pg_temp.studio_bundle_operational_ready_v1() returns boolean language sql as
 $$update pg_temp.release_probe set hits=hits+1 returning ready$$;
do $clone$
declare prefix text;
begin
 select split_part(prosrc,' select decrypted_secret into v_token',1) into prefix
 from pg_proc where oid='public.studio_bundle_delivery_tick_v2()'::regprocedure;
 if prefix is null or prefix ~* '(vault[.]|net[.]|http_post)' or
   strpos(prefix,'public.studio_bundle_operational_ready_v1()')=0 then raise exception 'DELIVERY_PROBE_INVALID';end if;
 execute format('create function pg_temp.delivery_gate() returns boolean language plpgsql set search_path=pg_catalog as %L',
   replace(prefix,'public.','pg_temp.')||' return true; end');
end
$clone$;
do $proof$
declare result boolean;
begin
 insert into pg_temp.clube_coupon_net_auto_config_v1_931 values(true,true);
 if pg_temp.delivery_gate() is distinct from false then raise exception 'EMPTY';end if;
 insert into pg_temp.studio_bundle_pix_claim_candidate_v1 values
  (1,now()+interval '1 hour',null),(2,now()+interval '1 hour',null),
  (3,now()+interval '1 hour',now()),(4,now()-interval '1 hour',null);
 insert into pg_temp.studio_bundle_delivery_candidate_v1 values(1);
 insert into pg_temp.studio_bundle_payment_hold_candidate_v1 values(2);
 result:=pg_temp.delivery_gate();
 if result is distinct from false or (select hits from pg_temp.release_probe)<>0 then
  raise exception 'HELD_DELIVERED_RECENT_EXPIRED';
 end if;
 insert into pg_temp.studio_bundle_payment_binding_candidate_v1 values(4);
 result:=pg_temp.delivery_gate();
 if result is distinct from false or (select hits from pg_temp.release_probe)<>1 then raise exception 'NOT_READY';end if;
 update pg_temp.release_probe set ready=true;
 if pg_temp.delivery_gate() is distinct from true then raise exception 'BOUND_AFTER_EXPIRY';end if;
 delete from pg_temp.studio_bundle_payment_binding_candidate_v1;
 update pg_temp.studio_bundle_pix_claim_candidate_v1 set reconcile_checked_at=now()-interval '2 minutes' where reservation_id=3;
 if pg_temp.delivery_gate() is distinct from true then raise exception 'DUE';end if;
 update pg_temp.clube_coupon_net_auto_config_v1_931 set enabled=false;
 result:=pg_temp.delivery_gate();
 if result is distinct from false or (select hits from pg_temp.release_probe)<>3 then raise exception 'SWITCH';end if;
 raise notice 'BUNDLE_IDLE_OK: no readiness work for empty, delivered, held, recent or expired unbound claims. Due, bound, disabled and release gates preserved. No outbound requests.';
end
$proof$;
rollback to savepoint studio_idle_proofs;
release savepoint studio_idle_proofs;
