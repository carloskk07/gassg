-- Incremental operational bridge. No new tables or scheduler. Closed on install.
alter table public.studio_bundle_pix_claim_candidate_v1 add column reconcile_checked_at timestamptz;
create index studio_bundle_reconcile_due_v1 on public.studio_bundle_pix_claim_candidate_v1(reconcile_checked_at nulls first,reservation_id);
-- One leased row per existing 15-minute invocation. Keep old bound payments
-- eligible for adverse rechecks; never reissue a missing or expired Pix.
create function public.studio_bundle_cron_claim_v1()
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
 and (b.reservation_id is not null or c.expires_at+interval '7 days'>stamp)
 and (c.reconcile_checked_at is null or c.reconcile_checked_at<=stamp-interval '15 minutes')
 order by c.reconcile_checked_at nulls first,c.reservation_id
 limit 1 for update of c skip locked;
 if not found then return jsonb_build_object('state','idle');end if;
 update public.studio_bundle_pix_claim_candidate_v1 set reconcile_checked_at=stamp where reservation_id=chosen.reservation_id;
 return jsonb_build_object('state','claimed','reservationId',chosen.reservation_id,'ownerId',chosen.owner_id,
 'bound',chosen.bound,'delivered',chosen.delivered,'netRecorded',chosen.net_recorded,'realized',chosen.realized,'allocated',chosen.allocated,
 'realize',coalesce(chosen.realize,false),'allocate',chosen.allocate);
end $claim$;
revoke all on function public.studio_bundle_cron_claim_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_cron_claim_v1() to service_role;
-- Only expose the boolean control state, never customer data or credentials.
create function public.studio_bundle_operational_ready_v1()
returns boolean language plpgsql stable security definer set search_path=pg_catalog as $ready$
begin
 return exists(select 1 from public.studio_bundle_finance_control_candidate_v1 where singleton and net_enabled and realization_enabled and benefits_enabled)
 and exists(select 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled and net_enabled and realization_enabled and pool_enabled and pool_maturity_days=7)
 and exists(select 1 from public.studio_premium_direct_policy_candidate_v1 where singleton and enabled and inviter_bps=200 and maturity_days=7)
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready and delivery_ready and recovery_ready);
end $ready$;
revoke all on function public.studio_bundle_operational_ready_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_operational_ready_v1() to service_role;
do $acl$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
 if exists(select 1 from pg_roles where rolname=r) then
 execute format('revoke all on function public.studio_bundle_cron_claim_v1() from %I',r);
 execute format('revoke all on function public.studio_bundle_operational_ready_v1() from %I',r);
 end if;
 end loop;
end $acl$;
