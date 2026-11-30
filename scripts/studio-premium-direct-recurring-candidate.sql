-- Disposable only. Recurring direct award per realized Studio order, never
-- a new wallet or a claim to cash. Existing modules remain untouched.
create table public.studio_premium_direct_policy_candidate_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 inviter_bps integer check(inviter_bps between 1 and 500),
 effective_after timestamptz,
 terms_reference text check(terms_reference is null or (length(terms_reference) between 12 and 160 and terms_reference !~ '[<>]')),
 terms_approved_at timestamptz,
 maturity_days integer not null default 7 check(maturity_days between 7 and 60),
 check(not enabled or (inviter_bps is not null and effective_after is not null and terms_reference is not null and terms_approved_at is not null and effective_after>=terms_approved_at))
);
insert into public.studio_premium_direct_policy_candidate_v1 default values;
create table public.studio_premium_direct_awards_candidate_v1(
 order_id uuid primary key references public.studio_premium_realization_candidate_v1(order_id) on delete restrict,
 buyer_id uuid not null references auth.users(id) on delete restrict,
 inviter_id uuid not null references auth.users(id) on delete restrict,
 realized_net_cents integer not null check(realized_net_cents>0),
 inviter_bps integer not null check(inviter_bps between 1 and 500),
 bonus_cents integer not null check(bonus_cents>0),
 proof_reference text not null check(length(proof_reference) between 8 and 240),
 terms_reference text not null,
 recorded_at timestamptz not null default clock_timestamp(),
 maturity_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','reversed')),
 reversed_at timestamptz,
 check(buyer_id<>inviter_id),
 check(bonus_cents=floor(realized_net_cents::numeric*inviter_bps/10000)),
 check((state='reversed')=(reversed_at is not null))
);
create index studio_premium_direct_award_inviter_candidate_idx on public.studio_premium_direct_awards_candidate_v1(inviter_id,recorded_at desc);
alter table public.studio_premium_direct_policy_candidate_v1 enable row level security;
alter table public.studio_premium_direct_awards_candidate_v1 enable row level security;
revoke all on public.studio_premium_direct_policy_candidate_v1,public.studio_premium_direct_awards_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_direct_policy_candidate_v1,public.studio_premium_direct_awards_candidate_v1 to service_role;
create function public.studio_premium_direct_allocate_candidate_v1(p_order uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $direct$
declare s jsonb; p public.studio_premium_direct_policy_candidate_v1%rowtype;
 a public.studio_premium_direct_awards_candidate_v1%rowtype; v_inviter uuid; v_net integer; v_bonus integer; v_order_at timestamptz; v_realized_at timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into a from public.studio_premium_direct_awards_candidate_v1 where order_id=p_order;
 if found then return jsonb_build_object('state',case when a.state='reversed' then 'reversed' else 'replayed' end,'moneyMoved',false);end if;
 select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton;
 if not p.enabled then return jsonb_build_object('state','disabled','moneyMoved',false);end if;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if s is null or s->>'inviterId' is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select o.created_at,r.realized_at into strict v_order_at,v_realized_at from public.studio_premium_orders_candidate_v1 o join public.studio_premium_realization_candidate_v1 r on r.order_id=o.id where o.id=p_order;
 if v_order_at<p.effective_after or v_order_at<p.terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 v_inviter:=(s->>'inviterId')::uuid;v_net:=(s->>'realizedNetCents')::integer;
 v_bonus:=floor(v_net::numeric*p.inviter_bps/10000)::integer;
 if v_bonus<=0 then return jsonb_build_object('state','below_cent','moneyMoved',false);end if;
 insert into public.studio_premium_direct_awards_candidate_v1(order_id,buyer_id,inviter_id,realized_net_cents,inviter_bps,bonus_cents,proof_reference,terms_reference,maturity_at)
 values(p_order,(s->>'buyerId')::uuid,v_inviter,v_net,p.inviter_bps,v_bonus,s->>'receiptReference',p.terms_reference,v_realized_at+make_interval(days=>p.maturity_days));
 return jsonb_build_object('state','pending','moneyMoved',false,'redemptionAuthorized',false);
end $direct$;
revoke all on function public.studio_premium_direct_allocate_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_direct_allocate_candidate_v1(uuid) to service_role;

-- Reuse the same financial events and transaction lock as collective reversal.
create function public.studio_premium_direct_adverse_guard_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.studio_premium_direct_awards_candidate_v1 set state='reversed',reversed_at=clock_timestamp()
 where order_id=new.order_id and state='pending';
 return new;
end $guard$;
revoke all on function public.studio_premium_direct_adverse_guard_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_direct_receipt_adverse_candidate after insert or update of state,reversed_cents on public.studio_premium_receipts_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();
create trigger studio_premium_direct_grant_adverse_candidate after insert or update of state,reversed_cents on public.studio_premium_grants_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();
create trigger studio_premium_direct_net_review_candidate after insert on public.studio_premium_net_review_candidate_v1 for each row execute function public.studio_premium_direct_adverse_guard_candidate_v1();
