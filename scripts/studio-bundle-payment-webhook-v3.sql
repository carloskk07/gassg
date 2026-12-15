-- Targeted webhook wake-up; no payment or entitlement is granted here.
-- Same atomic claim lease shared with minute and legacy workers.
alter table public.studio_bundle_pix_claim_candidate_v1 add column if not exists webhook_enqueued_at timestamptz;
create or replace function public.studio_bundle_webhook_claim_v3(p_reservation uuid)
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
 and c.reservation_id=p_reservation
 and (b.reservation_id is not null or c.expires_at+interval '7 days'>stamp)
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
revoke all on function public.studio_bundle_webhook_claim_v3(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_webhook_claim_v3(uuid) to service_role;


create or replace function public.studio_bundle_webhook_wake_v3(p_reference text,p_seller text,p_gross integer)
returns boolean language plpgsql security definer set search_path=pg_catalog as $wake$
declare chosen uuid; v_token text; stamp timestamptz:=clock_timestamp();
begin
 if p_reference is null or p_reference !~ '^tamao-studio-bundle-[a-f0-9]{32}$'
 or p_seller is null or p_seller !~ '^[1-9][0-9]{3,19}$'
 or p_gross is null or p_gross not between 1 and 11800
 then return false;end if;
 select c.reservation_id into chosen
 from public.studio_bundle_pix_claim_candidate_v1 c
 left join public.studio_bundle_delivery_candidate_v1 d using(reservation_id)
 left join public.studio_bundle_payment_hold_candidate_v1 h using(reservation_id)
 where c.reference=p_reference and c.seller_id=p_seller and c.gross_cents=p_gross
 and c.expires_at+interval '7 days'>stamp and d.reservation_id is null and h.reservation_id is null
 and (c.reconcile_checked_at is null or c.reconcile_checked_at<=stamp-interval '1 minute')
 and (c.webhook_enqueued_at is null or c.webhook_enqueued_at<=stamp-interval '1 minute')
 for update of c skip locked;
 if not found then return false;end if;
 -- Unknown/foreign references never reach operational or credential lookups.
 -- Partial installations are closed, not exceptions or implicit authorization.
 if to_regclass('public.studio_sector_intent_control_candidate_v1') is null then return false;end if;
 if not public.studio_bundle_operational_ready_v1()
 or not exists(select 1 from public.clube_coupon_net_auto_config_v1_931 where id=true and enabled)
 then return false;end if;
 select decrypted_secret into v_token from vault.decrypted_secrets where name='tamao_coupon_net_auto_cron_token_v1_931';
 if v_token is null or v_token !~ '^[0-9a-f]{64}$' then raise exception 'STUDIO_WEBHOOK_SECRET_UNAVAILABLE';end if;
 update public.studio_bundle_pix_claim_candidate_v1 set webhook_enqueued_at=stamp where reservation_id=chosen;
 perform net.http_post(url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/coupon-net-auto',
 headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Coupon-Cron-Token',v_token,'X-Tamao-Studio-Delivery','true','X-Tamao-Studio-Reservation',chosen::text),
 body:='{"source":"studio_bundle_webhook_v3"}'::jsonb,timeout_milliseconds:=45000);
 return true;
end $wake$;
revoke all on function public.studio_bundle_webhook_wake_v3(text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_webhook_wake_v3(text,text,integer) to service_role;
do $acl$
declare r text;
begin
 foreach r in array array['tamao_backup','supabase_read_only_user'] loop
 if exists(select 1 from pg_roles where rolname=r) then
 execute format('revoke all on function public.studio_bundle_webhook_claim_v3(uuid) from %I',r);
 execute format('revoke all on function public.studio_bundle_webhook_wake_v3(text,text,integer) from %I',r);
 end if;
 end loop;
end $acl$;
