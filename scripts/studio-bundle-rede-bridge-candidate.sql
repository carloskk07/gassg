-- Incremental bridge over the installed grouped schema. No new wallet,
-- fake individual order, provider charge, redemption or payout.
alter table public.studio_bundle_finance_control_candidate_v1
 add column benefits_enabled boolean not null default false,
 add constraint studio_bundle_benefits_control check(not benefits_enabled or (net_enabled and realization_enabled));
alter table public.studio_bundle_realization_candidate_v1
 add column benefit_snapshot jsonb,
 add column benefits_reversed_at timestamptz,
 add constraint studio_bundle_benefits_snapshot_shape check(benefit_snapshot is null or jsonb_typeof(benefit_snapshot)='object'),
 add constraint studio_bundle_benefits_reversal_shape check(benefits_reversed_at is null or benefit_snapshot is not null);
-- Distinct origin in the SAME collective ledger: never represent a bundle
-- as a fictitious individual Studio order.
alter table public.network_fee_package_sources_v1_1030
 drop constraint network_fee_package_sources_v1_1030_kind_check,
 drop constraint network_fee_package_sources_v1_1030_check1;
alter table public.network_fee_package_sources_v1_1030
 add constraint network_fee_package_sources_v1_1030_kind_check
 check(kind in ('merchant_prepaid_fee','mobility_prepaid_fee','ads_verified_view','ads_fixed_campaign','studio_premium','studio_bundle')),
 add constraint network_fee_package_sources_v1_1030_check1
 check((kind='merchant_prepaid_fee' and merchant_id is not null and credit_entry_id is not null)
 or (kind='mobility_prepaid_fee' and merchant_id is null and credit_entry_id is null)
 or (kind in ('ads_verified_view','ads_fixed_campaign','studio_premium','studio_bundle')
 and buyer_user_id is not null and merchant_id is null and credit_entry_id is null and referrer_user_id is null)),
 add constraint studio_bundle_pool_no_redemption
 check(kind<>'studio_bundle' or (state in ('pending','unallocated','reversed') and matured_at is null));
-- Called only by the trusted reconciliation worker, following its fresh
-- provider GET and original release report. Recheck the immutable net proof.
create function public.studio_bundle_allocate_benefits_candidate_v1(
 p_reservation uuid,p_owner uuid,p_payment text,p_observed timestamptz,p_net integer,p_sha text,p_evidence text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $allocate$
declare s jsonb; prior public.network_fee_package_sources_v1_1030%rowtype;
 z public.studio_bundle_realization_candidate_v1%rowtype;
 p public.studio_premium_direct_policy_candidate_v1%rowtype;
 c public.studio_premium_controls_candidate_v1%rowtype;
 n public.studio_bundle_net_proof_candidate_v1%rowtype;
 order_at timestamptz; v_close timestamptz; v_earned timestamptz; v_recorded timestamptz;
 v_members uuid[]; v_count integer; v_pool bigint; v_written integer; v_allocated numeric;
 inviter uuid; direct_cents integer; direct_terms text; direct_maturity timestamptz;
begin
 if p_reservation is null or p_owner is null or p_payment is null or p_observed is null or not isfinite(p_observed)
 or p_observed>clock_timestamp() or p_observed<clock_timestamp()-interval '2 minutes'
 or p_net is null or p_net<=0 or p_sha is null or p_evidence is null
 then return jsonb_build_object('state','review','moneyMoved',false);end if;
 perform 1 from public.studio_bundle_finance_control_candidate_v1 where singleton and net_enabled and realization_enabled and benefits_enabled for share;
 if not found then return jsonb_build_object('state','disabled','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||p_reservation::text,0));
 select i.created_at into order_at from public.studio_bundle_intents_candidate_v1 i where i.id=p_reservation and i.owner_id=p_owner;
 if not found then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 if exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=p_reservation)
 then return jsonb_build_object('state','blocked','moneyMoved',false);end if;
 select * into n from public.studio_bundle_net_proof_candidate_v1 where reservation_id=p_reservation and provider_payment_id=p_payment and net_cents=p_net and report_sha256=p_sha and evidence_reference=p_evidence and release_at<=p_observed;
 if not found then return jsonb_build_object('state','review','moneyMoved',false);end if;
 select * into z from public.studio_bundle_realization_candidate_v1 where reservation_id=p_reservation and realized_net_cents=p_net;
 if not found then return jsonb_build_object('state','awaiting_realization','moneyMoved',false);end if;
 s:=public.studio_bundle_network_source_candidate_v1(p_reservation);
 if s is null or s->>'buyerId' is distinct from p_owner::text or s->>'receiptReference' is distinct from p_evidence
 or s->>'providerPaymentId' is distinct from p_payment then return jsonb_build_object('state','review','moneyMoved',false);end if;
 select * into prior from public.network_fee_package_sources_v1_1030 where kind='studio_bundle' and source_id=p_reservation for update;
 if z.benefit_snapshot is not null or prior.source_id is not null then
  if z.benefit_snapshot is null or prior.source_id is null or z.benefits_reversed_at is not null or prior.state='reversed'
  or prior.buyer_user_id is distinct from p_owner or prior.net_cents is distinct from p_net::bigint
  or prior.receipt_reference is distinct from p_evidence then return jsonb_build_object('state','review','moneyMoved',false);end if;
  return jsonb_build_object('state','replayed','moneyMoved',false,'redemptionAuthorized',false);
 end if;
 select * into strict c from public.studio_premium_controls_candidate_v1 where singleton for share;
 select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton for share;
 if not (c.pool_enabled and c.net_enabled and c.realization_enabled and p.enabled) or p.inviter_bps is distinct from 200
 or p.maturity_days is distinct from 7 or c.pool_maturity_days is distinct from 7
 then return jsonb_build_object('state','policy_paused','moneyMoved',false);end if;
 if order_at<c.pool_effective_after or order_at<c.pool_terms_approved_at or order_at<p.effective_after or order_at<p.terms_approved_at
 then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 if s->>'windowClosed' is distinct from 'true' then return jsonb_build_object('state','awaiting_close','moneyMoved',false);end if;
 v_pool:=(s->>'poolMicrocents')::bigint;
 if v_pool<>p_net::bigint*100000 then raise exception 'BUNDLE_POOL_ECONOMICS';end if;
 v_close:=(s->>'closedAt')::timestamptz;v_earned:=(s->>'earnedAt')::timestamptz;v_recorded:=clock_timestamp();
 select array_agg(user_id order by user_id) into v_members from (
  select distinct v.user_id from public.network_member_visits_v1_1030 v
  join auth.users u on u.id=v.user_id and not u.is_anonymous and u.deleted_at is null
  and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  and (u.banned_until is null or u.banned_until<clock_timestamp())
  where v.last_visit_at>v_close-interval '24 hours' and v.last_visit_at<=v_close
  and v.user_id<>p_owner and not exists(select 1 from public.platform_admins a where a.user_id=v.user_id and a.active)
 ) members;
 v_count:=coalesce(array_length(v_members,1),0);
 insert into public.network_fee_package_sources_v1_1030(kind,source_id,buyer_user_id,merchant_id,credit_entry_id,gross_cents,net_cents,fee_credit_cents,pool_microcents,attributed_at,closed_at,receipt_reference,state,referrer_user_id)
 values('studio_bundle',p_reservation,p_owner,null,null,n.gross_cents,p_net,n.gross_cents,v_pool,v_earned,v_close,p_evidence,case when v_count>0 then 'pending' else 'unallocated' end,null);
 v_written:=0;
 if v_count>0 then
  insert into public.network_fee_package_awards_v1_1030(kind,source_id,user_id,equal_microcents,inviter_microcents)
  select 'studio_bundle',p_reservation,q.user_id,q.share,0
  from (select m.user_id,v_pool/v_count+case when m.ordinal<=mod(v_pool,v_count) then 1 else 0 end as share
        from unnest(v_members) with ordinality as m(user_id,ordinal)) q where q.share>0;
  get diagnostics v_written=row_count;
 end if;
 select coalesce(sum(equal_microcents+inviter_microcents),0) into v_allocated
 from public.network_fee_package_awards_v1_1030 where kind='studio_bundle' and source_id=p_reservation;
 if v_allocated<>(case when v_count>0 then v_pool else 0 end) or v_written<>least(v_count::bigint,v_pool)
 then raise exception 'BUNDLE_POOL_CONSERVATION';end if;
 -- Store direct commission alongside the existing realization, not a second
 -- revenue source. No new balance. Rounding once on the complete net.
 inviter:=(s->>'inviterId')::uuid;
 direct_cents:=case when inviter is null then 0 else floor(p_net::numeric*p.inviter_bps/10000)::integer end;
 direct_terms:=p.terms_reference; direct_maturity:=greatest(v_recorded,v_earned)+make_interval(days=>p.maturity_days);
 update public.studio_bundle_realization_candidate_v1
 set benefit_snapshot=jsonb_build_object('poolMicrocents',v_pool,'poolTerms',c.pool_terms_reference,'poolEffectiveAfter',c.pool_effective_after,
 'poolApprovedAt',c.pool_terms_approved_at,'poolMaturityAt',greatest(v_recorded,v_close)+make_interval(days=>c.pool_maturity_days),
 'directInviterId',case when direct_cents>0 then inviter end,'directCents',direct_cents,'directBps',p.inviter_bps,'directTerms',direct_terms,
 'directEffectiveAfter',p.effective_after,'directApprovedAt',p.terms_approved_at,'directMaturityAt',direct_maturity,
 'recordedAt',v_recorded,'proofReference',p_evidence)
 where reservation_id=p_reservation and benefit_snapshot is null;
 if not found then raise exception 'BUNDLE_BENEFITS_CONFLICT';end if;
 return jsonb_build_object('state','pending','poolState',case when v_count>0 then 'pending' else 'unallocated' end,'awards',v_written,'directCents',direct_cents,'moneyMoved',false,'redemptionAuthorized',false);
end $allocate$;
revoke all on function public.studio_bundle_allocate_benefits_candidate_v1(uuid,uuid,text,timestamptz,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_allocate_benefits_candidate_v1(uuid,uuid,text,timestamptz,integer,text,text) to service_role;
-- Same transaction and reservation lock as every hold event.
create function public.studio_bundle_benefits_adverse_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||new.reservation_id::text,0));
 update public.network_fee_package_sources_v1_1030 set state='reversed',reversed_at=clock_timestamp(),matured_at=null
 where kind='studio_bundle' and source_id=new.reservation_id and state<>'reversed';
 update public.studio_bundle_realization_candidate_v1 set benefits_reversed_at=clock_timestamp()
 where reservation_id=new.reservation_id and benefit_snapshot is not null and benefits_reversed_at is null;
 return new;
end $guard$;
revoke all on function public.studio_bundle_benefits_adverse_guard_v1() from public,anon,authenticated,service_role;
create trigger studio_bundle_benefits_adverse after insert on public.studio_bundle_payment_hold_candidate_v1
 for each row execute function public.studio_bundle_benefits_adverse_guard_v1();
-- Preserve existing statement and labels; no additional cash eligibility.
do $statement$
declare d text;
 old_label text:=$label$when 'studio_premium' then 'Studio Premium · fundo coletivo'$label$;
 new_label text:=$label$when 'studio_premium' then 'Studio Premium · fundo coletivo'
     when 'studio_bundle' then 'Studio Premium · compra agrupada · fundo coletivo'$label$;
 anchor text:=$anchor$  union all
  -- Seasonal commission$anchor$;
 extra text:=$extra$  union all
  select 'studio-bundle-direct:'||z.reservation_id::text,'rede','network',
   'Comissão recorrente Studio Premium','Studio Premium · compra agrupada · indicação direta',
   'Benefício da compra agrupada, separado do fundo coletivo. Ainda sem resgate.',
   case when z.benefits_reversed_at is not null then 'reversed' else 'pending' end,
   (z.benefit_snapshot->>'directCents')::bigint,(z.benefit_snapshot->>'directCents')::bigint*1000000,
   (z.benefit_snapshot->>'recordedAt')::timestamptz,'BRL'
  from public.studio_bundle_realization_candidate_v1 z
  where z.benefit_snapshot->>'directInviterId'=p_user::text and (z.benefit_snapshot->>'directCents')::integer>0

$extra$;
begin
 select pg_get_functiondef('public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer)'::regprocedure) into strict d;
 if (length(d)-length(replace(d,old_label,'')))/length(old_label)<>1 or (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1
 then raise exception 'BUNDLE_STATEMENT_BASELINE_CHANGED';end if;
 execute replace(replace(d,old_label,new_label),anchor,extra||anchor);
end $statement$;
revoke all on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) to service_role;
-- Existing backup role reads the existing columns automatically; revoke
-- inherited default function grants explicitly if the roles are present.
do $acl$
declare reader text;
begin
 foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=reader) then
   execute format('revoke all on function public.studio_bundle_allocate_benefits_candidate_v1(uuid,uuid,text,timestamptz,integer,text,text) from %I',reader);
   execute format('revoke all on function public.studio_bundle_benefits_adverse_guard_v1() from %I',reader);
  end if;
 end loop;
end $acl$;
