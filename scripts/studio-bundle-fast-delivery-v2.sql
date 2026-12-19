-- Fast delivery lane. Install before server V4; schedule only after verification.
-- Same payment proofs, owner scopes, and atomic row leases as the original worker.
-- Expired unbound claims retain the original 15-minute late-payment recovery lane.
create or replace function public.studio_bundle_delivery_claim_v2()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $claim$
declare chosen record; stamp timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from public.studio_bundle_finance_control_candidate_v1 where singleton and net_enabled) then return jsonb_build_object('state','disabled');end if;
 if not exists(select 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled) then return jsonb_build_object('state','disabled');end if;
 select c.reservation_id,i.owner_id,b.provider_payment_id is not null as bound,
 d.reservation_id is not null as delivered,n.reservation_id is not null as net_recorded,
 z.reservation_id is not null as realized, z.benefit_snapshot is not null as allocated,
 f.realization_enabled and f.benefits_enabled as allocate,
 f.realization_enabled and b.paid_at+interval '30 days'<=stamp and d.reservation_id is not null as realize
 into chosen from public.studio_bundle_pix_claim_candidate_v1 c
 join public.studio_bundle_intents_candidate_v1 i on i.id=c.reservation_id
 cross join public.studio_bundle_finance_control_candidate_v1 f
 left join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=c.reservation_id
 left join public.studio_bundle_payment_hold_candidate_v1 h on h.reservation_id=c.reservation_id
 left join public.studio_bundle_delivery_candidate_v1 d on d.reservation_id=c.reservation_id
 left join public.studio_bundle_net_proof_candidate_v1 n on n.reservation_id=c.reservation_id
 left join public.studio_bundle_realization_candidate_v1 z on z.reservation_id=c.reservation_id
 where f.singleton and f.net_enabled and h.reservation_id is null
 and (b.reservation_id is not null or c.expires_at>stamp)
 and d.reservation_id is null
 and (c.reconcile_checked_at is null or c.reconcile_checked_at<=stamp-interval '1 minute')
 order by c.reconcile_checked_at nulls first,c.reservation_id
 limit 1 for update of c skip locked;
 if not found then return jsonb_build_object('state','idle');end if;
 update public.studio_bundle_pix_claim_candidate_v1 set reconcile_checked_at=stamp where reservation_id=chosen.reservation_id;
 return jsonb_build_object('state','claimed','reservationId',chosen.reservation_id,'ownerId',chosen.owner_id,
 'bound',chosen.bound,'delivered',chosen.delivered,'netRecorded',chosen.net_recorded,'realized',chosen.realized,'allocated',chosen.allocated,
 'realize',coalesce(chosen.realize,false),'allocate',chosen.allocate);
end $claim$;
revoke all on function public.studio_bundle_delivery_claim_v2() from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_delivery_claim_v2() to service_role;

create or replace function public.studio_bundle_delivery_tick_v2()
returns boolean language plpgsql security definer set search_path=pg_catalog as $tick$
declare v_token text;
begin
 if not exists(select 1 from public.clube_coupon_net_auto_config_v1_931 where id=true and enabled)
 or not public.studio_bundle_operational_ready_v1() then return false;end if;
 -- Never enqueue a request when no delivery is eligible.
 if not exists(select 1 from public.studio_bundle_pix_claim_candidate_v1 c
 left join public.studio_bundle_delivery_candidate_v1 d using(reservation_id)
 left join public.studio_bundle_payment_hold_candidate_v1 h using(reservation_id)
 left join public.studio_bundle_payment_binding_candidate_v1 b using(reservation_id)
 where d.reservation_id is null and h.reservation_id is null
 and (b.reservation_id is not null or c.expires_at>clock_timestamp())
 and (c.reconcile_checked_at is null or c.reconcile_checked_at<=clock_timestamp()-interval '1 minute'))
 then return false;end if;
 select decrypted_secret into v_token from vault.decrypted_secrets where name='tamao_coupon_net_auto_cron_token_v1_931';
 if v_token is null or v_token !~ '^[0-9a-f]{64}$' then raise exception 'STUDIO_DELIVERY_SECRET_UNAVAILABLE';end if;
 perform net.http_post(url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/coupon-net-auto',
 headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Coupon-Cron-Token',v_token,'X-Tamao-Studio-Delivery','true'),
 body:='{"source":"studio_bundle_delivery_v2"}'::jsonb,timeout_milliseconds:=45000);
 return true;
end $tick$;
revoke all on function public.studio_bundle_delivery_tick_v2() from public,anon,authenticated,service_role;
do $acl$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
 if exists(select 1 from pg_roles where rolname=r) then
 execute format('revoke all on function public.studio_bundle_delivery_claim_v2() from %I',r);
 execute format('revoke all on function public.studio_bundle_delivery_tick_v2() from %I',r);
 end if;
 end loop;
end $acl$;
-- Activation after deployment: select cron.schedule('tamao-studio-bundle-delivery-v2','* * * * *','select public.studio_bundle_delivery_tick_v2()');
