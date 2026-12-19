-- Candidate financial integration. Exact allowlist of 100 recoverable products.
-- No new ledger, receiver, payout or gate activation. Apply after recovery upgrade.
create function public.studio_sector_finance_product_candidate_v1(p_product text)
returns boolean language sql immutable security invoker set search_path=pg_catalog as $$
 select coalesce(p_product=any(array['studio_suite_restaurante','studio_planner_restaurante','studio_suite_confeitaria','studio_planner_confeitaria','studio_suite_barbearia','studio_planner_barbearia','studio_suite_laboratorio_protese','studio_planner_laboratorio_protese','studio_suite_oficina','studio_planner_oficina','studio_suite_comercio','studio_planner_comercio','studio_suite_eventos','studio_planner_eventos','studio_suite_fotografia','studio_planner_fotografia','studio_suite_artesanato','studio_planner_artesanato','studio_suite_jardinagem','studio_planner_jardinagem','studio_suite_limpeza','studio_planner_limpeza','studio_suite_reforma','studio_planner_reforma','studio_suite_educacao','studio_planner_educacao','studio_suite_rural','studio_planner_rural','studio_suite_loja_online','studio_planner_loja_online','studio_suite_assistencia','studio_planner_assistencia','studio_suite_grafica','studio_planner_grafica','studio_suite_estetica_auto','studio_planner_estetica_auto','studio_suite_entregas','studio_planner_entregas','studio_suite_freelancer','studio_planner_freelancer','studio_suite_padaria','studio_planner_padaria','studio_suite_pizzaria','studio_planner_pizzaria','studio_suite_lancheria','studio_planner_lancheria','studio_suite_sorveteria','studio_planner_sorveteria','studio_suite_floricultura','studio_planner_floricultura','studio_suite_petshop','studio_planner_petshop','studio_suite_banho_tosa','studio_planner_banho_tosa','studio_suite_salao_beleza','studio_planner_salao_beleza','studio_suite_manicure','studio_planner_manicure','studio_suite_costura','studio_planner_costura','studio_suite_marcenaria','studio_planner_marcenaria','studio_suite_serralheria','studio_planner_serralheria','studio_suite_eletricista','studio_planner_eletricista','studio_suite_encanador','studio_planner_encanador','studio_suite_pintor','studio_planner_pintor','studio_suite_vidracaria','studio_planner_vidracaria','studio_suite_hotelaria','studio_planner_hotelaria','studio_suite_turismo','studio_planner_turismo','studio_suite_locacao','studio_planner_locacao','studio_suite_transportadora','studio_planner_transportadora','studio_suite_mudancas','studio_planner_mudancas','studio_suite_estacionamento','studio_planner_estacionamento','studio_suite_lavanderia','studio_planner_lavanderia','studio_suite_papelaria','studio_planner_papelaria','studio_suite_produtor_conteudo','studio_planner_produtor_conteudo','studio_suite_marketing','studio_planner_marketing','studio_suite_associacao','studio_planner_associacao','studio_suite_feirante','studio_planner_feirante','studio_suite_reparos_celular','studio_planner_reparos_celular','studio_suite_personalizados','studio_planner_personalizados']),false)
$$;
revoke all on function public.studio_sector_finance_product_candidate_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_finance_product_candidate_v1(text) to service_role;


create or replace function public.studio_premium_record_net_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,
 p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns text language plpgsql security definer set search_path=pg_catalog as $net$
declare v_now timestamptz; x record; old public.studio_premium_net_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[1-9][0-9]{3,19}$'
 or p_payment is null or p_payment !~ '^[1-9][0-9]{4,19}$'
 or p_reference is distinct from ('tamao-studio-premium-'||replace(p_order::text,'-',''))
 or p_gross is null or p_gross<=0 or p_net is null or p_net<=0 or p_net>p_gross
 or p_release is null or not isfinite(p_release)
 or p_report_sha is null or p_report_sha !~ '^[a-f0-9]{64}$'
 or p_evidence_reference is null or length(p_evidence_reference)>240
 or p_evidence_reference !~ ('^mp-release:[A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv:'||p_payment||'$')
 then raise exception 'PREMIUM_NET_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,o.owner_id,f.price_cents,a.seller_id,a.external_reference,r.provider_payment_id,r.state,r.confirmed_at,
 greatest(r.reversed_cents,coalesce(g.reversed_cents,0)) as reversed_cents,g.state as grant_state
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key));
 if not found or x.seller_id<>p_seller or x.external_reference<>p_reference or x.provider_payment_id<>p_payment or x.price_cents<>p_gross then raise exception 'PREMIUM_NET_BINDING';end if;
 if x.state<>'confirmed' or x.reversed_cents<>0 or x.grant_state in ('held','revoked') then return 'blocked';end if;
 if x.confirmed_at is null or p_release<x.confirmed_at or p_release>v_now then raise exception 'PREMIUM_NET_CHRONOLOGY';end if;
 select * into old from public.studio_premium_net_candidate_v1 where order_id=p_order;
 if found then
  if old.seller_id<>p_seller or old.provider_payment_id<>p_payment or old.external_reference<>p_reference
  or old.gross_cents<>p_gross or old.net_cents<>p_net or old.release_at<>p_release
  or old.report_sha256<>p_report_sha or old.evidence_reference<>p_evidence_reference then
   insert into public.studio_premium_net_review_candidate_v1(order_id) values(p_order) on conflict do nothing;
  end if;
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
  return 'replayed';
 end if;
 insert into public.studio_premium_net_candidate_v1(order_id,seller_id,provider_payment_id,external_reference,gross_cents,net_cents,release_at,report_sha256,evidence_reference)
 values(p_order,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 return 'recorded';
end $net$;

create or replace function public.studio_premium_net_status_candidate_v1(p_order uuid,p_owner uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $net$
 select case when r.state in ('held','revoked') or r.reversed_cents>0 or g.state in ('held','revoked') or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' then 'awaiting_confirmation'
 when n.order_id is null then 'awaiting_release'
 else 'net_verified' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
$net$;

create or replace function public.studio_premium_net_context_candidate_v1(p_order uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $ctx$
 select jsonb_build_object('sellerId',a.seller_id,
 'receipt',jsonb_build_object('kind','studio_premium','resource_id',o.id,'business_status','confirmed',
 'gross_cents',f.price_cents,'external_reference',a.external_reference,'provider_order_id',null,
 'provider_payment_id',r.provider_payment_id,'paid_at',to_char(r.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'reversed',false,'recorded_evidence_reference',n.evidence_reference,'recorded_report_sha256',n.report_sha256))
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
 and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at is not null
 and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
 and v.order_id is null
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled)
$ctx$;

create or replace function public.studio_premium_realize_candidate_v1(
 p_order uuid,p_owner uuid,p_seller text,p_payment text,p_reference text,
 p_gross integer,p_net integer,p_release timestamptz,p_report_sha text,p_evidence_reference text)
returns text language plpgsql security definer set search_path=pg_catalog as $realize$
declare x record; v_now timestamptz; v_net text;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,f.price_cents,f.duration_days,r.provider_payment_id,r.state as receipt_state,
 r.confirmed_at,r.reversed_cents as receipt_reversed,g.state as grant_state,g.reversed_cents as grant_reversed,
 g.provider_payment_id as grant_payment,g.delivered_at,g.expires_at,n.net_cents,n.release_at,n.report_sha256,
 e.event_id,e.amount_cents,e.provider_payment_id as delivery_payment,e.created_at as delivery_recorded_at
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key));
 if not found then return 'unavailable';end if;
 if x.receipt_state in ('held','revoked') or x.grant_state in ('held','revoked') or x.receipt_reversed>0 or x.grant_reversed>0 then return 'blocked';end if;
 if x.receipt_state is distinct from 'confirmed' or x.net_cents is null then return 'awaiting_release';end if;
 if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
 if x.grant_state is distinct from 'active' or x.event_id is null then return 'awaiting_delivery';end if;
 if x.provider_payment_id is distinct from x.grant_payment or x.provider_payment_id is distinct from x.delivery_payment
 or x.amount_cents is distinct from x.price_cents or x.confirmed_at is null
 or x.delivered_at is null or x.expires_at is null or x.delivered_at<x.confirmed_at
 or x.expires_at is distinct from x.delivered_at+make_interval(days=>x.duration_days)
 or x.delivery_recorded_at is null or x.delivery_recorded_at<x.delivered_at or x.delivery_recorded_at>=x.expires_at
 or x.delivered_at>v_now then return 'review';end if;
 if x.expires_at>v_now then return 'awaiting_completion';end if;
 v_net:=public.studio_premium_record_net_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 if v_net<>'replayed' then return case when v_net in ('review','blocked','disabled') then v_net else 'review' end;end if;
 insert into public.studio_premium_realization_candidate_v1(order_id,realized_net_cents,service_completed_at)
 values(p_order,x.net_cents,x.expires_at) on conflict(order_id) do nothing;
 if found then return 'realized';end if;
 if not exists(select 1 from public.studio_premium_realization_candidate_v1 z where z.order_id=p_order and z.realized_net_cents=x.net_cents and z.service_completed_at=x.expires_at) then return 'review';end if;
 return 'replayed';
end $realize$;

create or replace function public.studio_premium_realization_status_candidate_v1(p_order uuid,p_owner uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $realize$
 select case when r.state in ('held','revoked') or g.state in ('held','revoked') or r.reversed_cents>0 or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when z.order_id is not null and r.state='confirmed' and g.state='active' and n.net_cents=z.realized_net_cents and g.expires_at=z.service_completed_at and g.provider_payment_id=r.provider_payment_id and n.provider_payment_id=r.provider_payment_id and e.event_id is not null
 and e.provider_payment_id=r.provider_payment_id and e.amount_cents=f.price_cents
 and g.delivered_at>=r.confirmed_at and g.expires_at=g.delivered_at+make_interval(days=>f.duration_days)
 and e.created_at>=g.delivered_at and e.created_at<g.expires_at and g.expires_at<=z.realized_at then 'realized'
 when z.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' or n.order_id is null then 'awaiting_release'
 when g.state is distinct from 'active' or e.event_id is null then 'awaiting_delivery'
 when g.expires_at>clock_timestamp() then 'awaiting_completion'
 else 'awaiting_recheck' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
$realize$;

create or replace function public.studio_premium_network_source_candidate_v1(p_order uuid)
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
 where o.id=p_order and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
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
