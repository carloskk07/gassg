-- Freeze attribution in the same transaction as the first order insertion.
-- Existing orders without a snapshot cannot earn direct commissions; no backfill.
create table public.studio_premium_attribution_candidate_v1(
 order_id uuid primary key references public.studio_premium_orders_candidate_v1(id) on delete restrict,
 buyer_id uuid not null references auth.users(id) on delete restrict,
 inviter_id uuid references auth.users(id) on delete restrict,
 state text not null check(state in ('bound','unattributed','conflict','ineligible')),
 captured_at timestamptz not null default clock_timestamp(),
 check((state='bound')=(inviter_id is not null)),
 check(inviter_id is null or inviter_id<>buyer_id)
);
alter table public.studio_premium_attribution_candidate_v1 enable row level security;
revoke all on public.studio_premium_attribution_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_attribution_candidate_v1 to service_role;
create function public.studio_premium_capture_attribution_candidate_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $capture$
declare r uuid;b uuid;v_inviter uuid;v_state text;v_now timestamptz:=clock_timestamp();
begin
 -- Do not trust a caller-supplied timestamp as the upper attribution bound.
 -- Read both attribution systems in one MVCC snapshot.
 select (select referrer_user_id from public.referrals where referred_user_id=new.owner_id and created_at<=least(new.created_at,v_now)),
        (select inviter_user_id from public.network_module_invite_bindings_v1_1041 where referred_user_id=new.owner_id and bound_at<=least(new.created_at,v_now))
 into r,b;
 v_inviter:=coalesce(r,b);
 if r is not null and b is not null and r<>b then v_state:='conflict';v_inviter:=null;
 elsif v_inviter is null then v_state:='unattributed';
 elsif v_inviter=new.owner_id or not exists(select 1 from auth.users u where u.id=v_inviter and not u.is_anonymous and u.deleted_at is null
 and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
 and (u.banned_until is null or u.banned_until<=v_now))
 or exists(select 1 from public.platform_admins a where a.user_id=v_inviter and a.active) then v_state:='ineligible';v_inviter:=null;
 else v_state:='bound';end if;
 insert into public.studio_premium_attribution_candidate_v1(order_id,buyer_id,inviter_id,state,captured_at)
 values(new.id,new.owner_id,v_inviter,v_state,v_now);
 return new;
end $capture$;
revoke all on function public.studio_premium_capture_attribution_candidate_v1() from public,anon,authenticated,service_role;
create trigger studio_premium_capture_attribution_candidate
 after insert on public.studio_premium_orders_candidate_v1
 for each row execute function public.studio_premium_capture_attribution_candidate_v1();

-- Disposable candidate: read-only bridge to the existing Rede, not an award.
-- Preserve historical realization, validate current eligibility and distinguish
-- the 10% collective reserve from a direct commission policy not yet activated.
create function public.studio_premium_network_source_candidate_v1(p_order uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $source$
 with source as (
 select o.id,o.owner_id,o.created_at,f.price_cents,n.net_cents,n.evidence_reference,
 z.service_completed_at,z.realized_at,
 ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' as closed_at,
 case when a.state='bound' then a.inviter_id end as inviter
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id and z.realized_net_cents=n.net_cents
 join auth.users u on u.id=o.owner_id and u.is_anonymous=false and u.deleted_at is null and u.email_confirmed_at is not null
 left join public.studio_premium_attribution_candidate_v1 a on a.order_id=o.id and a.buyer_id=o.owner_id
 where o.id=p_order and f.product_key='studio_extra_projects'
 and n.net_cents>0 and n.net_cents<=f.price_cents and n.gross_cents=f.price_cents
 and z.realized_at<=clock_timestamp()
 and public.studio_premium_realization_status_candidate_v1(o.id,o.owner_id)='realized'
 and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=o.owner_id and a.active)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 c where c.singleton and c.net_enabled and c.realization_enabled)
 )
 select jsonb_build_object('source','studio_premium_network_candidate_v1','readOnly',true,'moneyMoved',false,
 'orderId',s.id,'buyerId',s.owner_id,'grossCents',s.price_cents,'realizedNetCents',s.net_cents,
 'poolBps',1000,'poolBasis','realized_net_candidate','poolMicrocents',s.net_cents::bigint*100000,
 'earnedAt',s.realized_at,'closedAt',s.closed_at,'windowClosed',s.closed_at<=clock_timestamp(),
 'receiptReference',s.evidence_reference,
 'inviterId',case when s.inviter<>s.owner_id and exists(select 1 from auth.users i
 where i.id=s.inviter and i.is_anonymous=false and i.deleted_at is null
 and (i.email_confirmed_at is not null or i.phone_confirmed_at is not null)
 and (i.banned_until is null or i.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=i.id and a.active)) then s.inviter end,
 'directCommissionAuthorized',false,'allocationAuthorized',false)
 from source s
$source$;
revoke all on function public.studio_premium_network_source_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_network_source_candidate_v1(uuid) to service_role;
