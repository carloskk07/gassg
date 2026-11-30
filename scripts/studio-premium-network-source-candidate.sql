-- Disposable candidate: read-only bridge to the existing Rede, not an award.
-- Preserve historical realization, validate current eligibility and distinguish
-- the 10% collective reserve from a direct commission policy not yet activated.
create function public.studio_premium_network_source_candidate_v1(p_order uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $source$
 with source as (
 select o.id,o.owner_id,o.created_at,f.price_cents,n.net_cents,n.evidence_reference,
 z.service_completed_at,z.realized_at,
 ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' as closed_at,
 case when r.referrer_user_id is not null and b.inviter_user_id is not null
 and r.referrer_user_id<>b.inviter_user_id then null
 else coalesce(case when r.created_at<=o.created_at then r.referrer_user_id end,
 case when b.bound_at<=o.created_at then b.inviter_user_id end) end as inviter
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id and z.realized_net_cents=n.net_cents
 join auth.users u on u.id=o.owner_id and u.is_anonymous=false and u.deleted_at is null and u.email_confirmed_at is not null
 left join public.referrals r on r.referred_user_id=o.owner_id
 left join public.network_module_invite_bindings_v1_1041 b on b.referred_user_id=o.owner_id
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
