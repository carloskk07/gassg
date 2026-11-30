-- Disposable Studio candidate only. Reuse the existing collective fund ledger,
-- not a second wallet. Studio entries are pending/unallocated/reversed ONLY.
-- Maturity, terms, redemption and public statement labeling are separate gates.
alter table public.studio_premium_controls_candidate_v1 add column pool_enabled boolean not null default false,
 add column pool_maturity_days integer not null default 7 check(pool_maturity_days between 7 and 60),
 add column pool_effective_after timestamptz,
 add column pool_terms_approved_at timestamptz,
 add column pool_terms_reference text check(pool_terms_reference is null or (length(pool_terms_reference) between 12 and 160 and pool_terms_reference !~ '[<>]')),
 add constraint studio_pool_prospective_policy_candidate check(not pool_enabled or (pool_effective_after is not null and pool_terms_approved_at is not null and pool_terms_reference is not null and pool_effective_after>=pool_terms_approved_at));
alter table public.network_fee_package_sources_v1_1030
 drop constraint network_fee_package_sources_v1_1030_kind_check,
 drop constraint network_fee_package_sources_v1_1030_check1;
alter table public.network_fee_package_sources_v1_1030
 add constraint network_fee_package_sources_v1_1030_kind_check
 check(kind in ('merchant_prepaid_fee','mobility_prepaid_fee','ads_verified_view','ads_fixed_campaign','studio_premium')),
 add constraint network_fee_package_sources_v1_1030_check1
 check((kind='merchant_prepaid_fee' and merchant_id is not null and credit_entry_id is not null)
 or (kind='mobility_prepaid_fee' and merchant_id is null and credit_entry_id is null)
 or (kind in ('ads_verified_view','ads_fixed_campaign','studio_premium')
 and buyer_user_id is not null and merchant_id is null and credit_entry_id is null and referrer_user_id is null)),
 add constraint studio_premium_pool_no_redemption_candidate
 check(kind<>'studio_premium' or (state in ('pending','unallocated','reversed') and matured_at is null));

-- Keep immutable commercial conditions for each allocated Studio source.
create table public.studio_premium_pool_policy_snapshot_candidate_v1(
 order_id uuid primary key references public.studio_premium_realization_candidate_v1(order_id) on delete restrict,
 terms_reference text not null check(length(terms_reference) between 12 and 160),
 effective_after timestamptz not null,
 terms_approved_at timestamptz not null,
 maturity_days integer not null check(maturity_days between 7 and 60),
 closed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 maturity_at timestamptz not null,
 check(effective_after>=terms_approved_at),
 check(maturity_at>=recorded_at+make_interval(days=>maturity_days)),
 check(maturity_at>=closed_at+make_interval(days=>maturity_days))
);
alter table public.studio_premium_pool_policy_snapshot_candidate_v1 enable row level security;
revoke all on public.studio_premium_pool_policy_snapshot_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_pool_policy_snapshot_candidate_v1 to service_role;

create function public.studio_premium_pool_allocate_candidate_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $pool$
declare s jsonb; previous public.network_fee_package_sources_v1_1030%rowtype;
 v_members uuid[]; v_count integer; v_pool bigint; v_written integer:=0; v_allocated numeric;
 v_buyer uuid; v_close timestamptz; v_earned timestamptz; v_order_at timestamptz;
 v_policy public.studio_premium_controls_candidate_v1%rowtype;v_recorded timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into previous from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=p_order for update;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if previous.source_id is not null then
  if previous.state='reversed' then return jsonb_build_object('state','reversed','moneyMoved',false);end if;
  -- Review/adverse evidence is terminal for this candidate allocation.
  -- A disabled gate alone is not evidence of a refund.
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order)
   or exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
   or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0)) then
   update public.network_fee_package_sources_v1_1030 set state='reversed',reversed_at=clock_timestamp()
    where kind='studio_premium' and source_id=p_order;
   return jsonb_build_object('state','reversed','moneyMoved',false);
  end if;
  return jsonb_build_object('state','replayed','moneyMoved',false);
 end if;
 select * into strict v_policy from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not (v_policy.pool_enabled and v_policy.realization_enabled and v_policy.net_enabled) then
  return jsonb_build_object('state','disabled','moneyMoved',false);
 end if;
 if s is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select created_at into strict v_order_at from public.studio_premium_orders_candidate_v1 where id=p_order;
 if v_order_at<v_policy.pool_effective_after or v_order_at<v_policy.pool_terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 if s->>'windowClosed' is distinct from 'true' then return jsonb_build_object('state','awaiting_close','moneyMoved',false);end if;
 v_pool:=(s->>'poolMicrocents')::bigint;v_buyer:=(s->>'buyerId')::uuid;
 v_close:=(s->>'closedAt')::timestamptz;v_earned:=(s->>'earnedAt')::timestamptz;
 if v_pool<=0 or v_pool<>(s->>'realizedNetCents')::bigint*100000 then raise exception 'STUDIO_POOL_ECONOMICS';end if;
 select array_agg(user_id order by user_id) into v_members from (
  select distinct v.user_id from public.network_member_visits_v1_1030 v
  join auth.users u on u.id=v.user_id and not u.is_anonymous and u.deleted_at is null
  and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  and (u.banned_until is null or u.banned_until<clock_timestamp())
  where v.last_visit_at>v_close-interval '24 hours' and v.last_visit_at<=v_close
  and v.user_id<>v_buyer and not exists(select 1 from public.platform_admins a where a.user_id=v.user_id and a.active)
 ) members;
 v_count:=coalesce(array_length(v_members,1),0);
 insert into public.network_fee_package_sources_v1_1030(kind,source_id,buyer_user_id,merchant_id,credit_entry_id,gross_cents,net_cents,fee_credit_cents,pool_microcents,attributed_at,closed_at,receipt_reference,state,referrer_user_id)
 values('studio_premium',p_order,v_buyer,null,null,(s->>'grossCents')::bigint,(s->>'realizedNetCents')::bigint,(s->>'grossCents')::bigint,v_pool,v_earned,v_close,s->>'receiptReference',case when v_count>0 then 'pending' else 'unallocated' end,null);
 v_recorded:=clock_timestamp();
 insert into public.studio_premium_pool_policy_snapshot_candidate_v1(order_id,terms_reference,effective_after,terms_approved_at,maturity_days,closed_at,recorded_at,maturity_at)
 values(p_order,v_policy.pool_terms_reference,v_policy.pool_effective_after,v_policy.pool_terms_approved_at,v_policy.pool_maturity_days,v_close,v_recorded,greatest(v_recorded,v_close)+make_interval(days=>v_policy.pool_maturity_days));
 -- A single set-based insert conserves integer microcents, including
 -- cases where a very small pool cannot grant a positive share to everyone.
 if v_count>0 then
  insert into public.network_fee_package_awards_v1_1030(kind,source_id,user_id,equal_microcents,inviter_microcents)
  select 'studio_premium',p_order,q.user_id,q.share,0
  from (select m.user_id,v_pool/v_count+case when m.ordinal<=mod(v_pool,v_count) then 1 else 0 end as share
        from unnest(v_members) with ordinality as m(user_id,ordinal)) q
  where q.share>0;
  get diagnostics v_written=row_count;
 end if;
 select coalesce(sum(equal_microcents+inviter_microcents),0) into v_allocated
 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=p_order;
 if v_allocated<>(case when v_count>0 then v_pool else 0 end) or v_written<>least(v_count::bigint,v_pool) then
  raise exception 'STUDIO_POOL_CONSERVATION';
 end if;
 return jsonb_build_object('state',case when v_count>0 then 'pending' else 'unallocated' end,'awards',v_written,'moneyMoved',false,'redemptionAuthorized',false);
end $pool$;
revoke all on function public.studio_premium_pool_allocate_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_pool_allocate_candidate_v1(uuid) to service_role;

-- Any adverse receipt/grant update or immutable net-review insertion reverses
-- an already allocated Studio source in the SAME transaction. This runs even
-- with all commercial gates closed. No worker polling gap, no new award.
create function public.studio_premium_pool_adverse_guard_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.network_fee_package_sources_v1_1030
 set state='reversed',reversed_at=clock_timestamp(),matured_at=null
 where kind='studio_premium' and source_id=new.order_id and state<>'reversed';
 return new;
end $guard$;
revoke all on function public.studio_premium_pool_adverse_guard_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_pool_receipt_adverse_candidate
 after insert or update of state,reversed_cents on public.studio_premium_receipts_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();
create trigger studio_premium_pool_grant_adverse_candidate
 after insert or update of state,reversed_cents on public.studio_premium_grants_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();
create trigger studio_premium_pool_net_review_candidate
 after insert on public.studio_premium_net_review_candidate_v1
 for each row execute function public.studio_premium_pool_adverse_guard_candidate_v1();
