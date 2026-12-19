-- Candidate only, apply AFTER atomic grouped delivery. No payout, wallet or
-- new revenue entry: one immutable proof and one service-completion fact per Pix.
create table public.studio_bundle_finance_control_candidate_v1(
 singleton boolean primary key default true check(singleton),
 net_enabled boolean not null default false,
 realization_enabled boolean not null default false,
 check(not realization_enabled or net_enabled)
);
insert into public.studio_bundle_finance_control_candidate_v1(singleton) values(true);
create table public.studio_bundle_net_proof_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_payment_binding_candidate_v1(reservation_id) on delete restrict,
 provider_payment_id text not null unique,
 seller_id text not null,
 external_reference text not null unique,
 gross_cents integer not null check(gross_cents between 1 and 11800),
 net_cents integer not null check(net_cents between 1 and gross_cents),
 release_at timestamptz not null,
 report_sha256 text not null check(report_sha256 ~ '^[a-f0-9]{64}$'),
 evidence_reference text not null,
 lines jsonb not null check(jsonb_typeof(lines)='array'),
 recorded_at timestamptz not null default clock_timestamp()
);
create table public.studio_bundle_realization_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_net_proof_candidate_v1(reservation_id) on delete restrict,
 realized_net_cents integer not null check(realized_net_cents>0),
 service_completed_at timestamptz not null,
 realized_at timestamptz not null default clock_timestamp()
);
alter table public.studio_bundle_finance_control_candidate_v1 enable row level security;
alter table public.studio_bundle_net_proof_candidate_v1 enable row level security;
alter table public.studio_bundle_realization_candidate_v1 enable row level security;
revoke all on public.studio_bundle_finance_control_candidate_v1,public.studio_bundle_net_proof_candidate_v1,public.studio_bundle_realization_candidate_v1 from public,anon,authenticated,service_role;
create schema studio_bundle_finance_private_candidate_v1;
revoke all on schema studio_bundle_finance_private_candidate_v1 from public,anon,authenticated,service_role;
grant usage on schema studio_bundle_finance_private_candidate_v1 to service_role;
-- Trusted machine only. Exact owner and payment binding, conservative current
-- hold check, independent integer allocation, no amount chosen by the browser.
create function studio_bundle_finance_private_candidate_v1.record_net(p_reservation uuid,p_owner uuid,p_payment text,p_seller text,p_reference text,p_gross integer,p_net integer,p_release timestamptz,p_observed timestamptz,p_sha text,p_evidence text,p_lines jsonb,p_realize boolean)
returns text language plpgsql security definer set search_path=pg_catalog as $net$
declare x record; prior record; actual jsonb; finished timestamptz; old_realization record;
begin
 if p_reservation is null or p_owner is null or p_payment is null or p_payment !~ '^[1-9][0-9]{4,19}$'
 or p_seller is null or p_seller !~ '^[1-9][0-9]{3,19}$' or p_reference is distinct from 'tamao-studio-bundle-'||replace(p_reservation::text,'-','')
 or p_gross is null or p_gross not between 1 and 11800 or p_net is null or p_net not between 1 and p_gross
 or p_release is null or not isfinite(p_release) or p_observed is null or not isfinite(p_observed) or p_release>p_observed
 or p_observed>clock_timestamp() or p_observed<clock_timestamp()-interval '2 minutes'
 or p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or p_evidence is null or length(p_evidence)>240
 or p_evidence !~ ('^mp-release:[A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv:'||p_payment||'$')
 or p_realize is null or p_lines is null or jsonb_typeof(p_lines)<>'array' or octet_length(p_lines::text)>65536 then return 'review';end if;
 perform 1 from public.studio_bundle_finance_control_candidate_v1 where singleton and net_enabled and (not p_realize or realization_enabled) for share;
 if not found then return 'disabled';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||p_reservation::text,0));
 select i.snapshot,b.paid_at,c.gross_cents,c.seller_id,c.reference,d.delivered_at into x
 from public.studio_bundle_intents_candidate_v1 i
 join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=i.id and a.snapshot=i.snapshot
 join public.studio_bundle_pix_claim_candidate_v1 c on c.reservation_id=i.id
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=i.id
 left join public.studio_bundle_delivery_candidate_v1 d on d.reservation_id=i.id
 where i.id=p_reservation and i.owner_id=p_owner and b.provider_payment_id=p_payment;
 if not found or x.gross_cents is distinct from p_gross or x.seller_id is distinct from p_seller or x.reference is distinct from p_reference or p_release<x.paid_at then return 'review';end if;
 if exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 where reservation_id=p_reservation) then return 'blocked';end if;
 -- Compute the largest remainder allocation again in SQL; tie by ASCII key,
 -- never rely on the incoming allocation or an estimated provider fee.
 with weights as (
  select v->>'key' as key,(v->>'grossCents')::bigint as gross from jsonb_array_elements(x.snapshot->'lines') v
 ), shares as (
  select key,gross,(p_net::bigint*gross)/p_gross as base,mod(p_net::bigint*gross,p_gross::bigint) as rem from weights
 ), ranked as (
  select *,row_number() over(order by rem desc,key collate "C") as ordinal,p_net-sum(base) over() as rest from shares
 ), allocated as (
  select key,gross,base+case when ordinal<=rest then 1 else 0 end as net from ranked
 )
 select jsonb_agg(jsonb_build_object('key',key,'grossCents',gross,'netCents',net,'actualProviderCents',gross-net) order by key collate "C") into actual from allocated;
 if actual is distinct from p_lines or jsonb_array_length(actual) not between 2 and 20
 or (select sum((v->>'grossCents')::bigint) from jsonb_array_elements(actual) v)<>p_gross
 or (select sum((v->>'netCents')::bigint) from jsonb_array_elements(actual) v)<>p_net then return 'review';end if;
 select * into prior from public.studio_bundle_net_proof_candidate_v1 where reservation_id=p_reservation;
 if found then
  if prior.provider_payment_id<>p_payment or prior.seller_id<>p_seller or prior.external_reference<>p_reference or prior.gross_cents<>p_gross
   or prior.net_cents<>p_net or prior.release_at<>p_release or prior.report_sha256<>p_sha or prior.evidence_reference<>p_evidence or prior.lines<>actual then
   -- A conflicting second proof cannot overwrite history or generate benefits.
   insert into public.studio_bundle_payment_hold_candidate_v1(reservation_id,reason,observed_at)
   values(p_reservation,'provider_adverse',p_observed) on conflict(reservation_id) do nothing;
   return 'review';
  end if;
 else
  if p_realize then return 'awaiting_release';end if;
  insert into public.studio_bundle_net_proof_candidate_v1(reservation_id,provider_payment_id,seller_id,external_reference,gross_cents,net_cents,release_at,report_sha256,evidence_reference,lines)
  values(p_reservation,p_payment,p_seller,p_reference,p_gross,p_net,p_release,p_sha,p_evidence,actual);
  return 'recorded';
 end if;
 if not p_realize then return 'replayed';end if;
 if x.delivered_at is null then return 'awaiting_delivery';end if;
 -- Recovery expires at paid_at+30 days; do not realize before that horizon
 -- OR before actual delivery. This is not the seven-day benefit maturity.
 finished:=greatest(x.paid_at+interval '30 days',x.delivered_at);
 if finished>clock_timestamp() then return 'awaiting_completion';end if;
 insert into public.studio_bundle_realization_candidate_v1(reservation_id,realized_net_cents,service_completed_at)
 values(p_reservation,p_net,finished) on conflict(reservation_id) do nothing;
 if found then return 'realized';end if;
 select * into old_realization from public.studio_bundle_realization_candidate_v1 where reservation_id=p_reservation;
 if old_realization.realized_net_cents=p_net and old_realization.service_completed_at=finished then return 'replayed';end if;
 return 'review';
end $net$;
revoke all on function studio_bundle_finance_private_candidate_v1.record_net(uuid,uuid,text,text,text,integer,integer,timestamptz,timestamptz,text,text,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.record_net(uuid,uuid,text,text,text,integer,integer,timestamptz,timestamptz,text,text,jsonb,boolean) to service_role;
create function public.studio_bundle_record_net_candidate_v1(p_reservation uuid,p_owner uuid,p_payment text,p_seller text,p_reference text,p_gross integer,p_net integer,p_release timestamptz,p_observed timestamptz,p_sha text,p_evidence text,p_lines jsonb,p_realize boolean)
returns text language sql security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.record_net(p_reservation,p_owner,p_payment,p_seller,p_reference,p_gross,p_net,p_release,p_observed,p_sha,p_evidence,p_lines,p_realize)
$wrapper$;
revoke all on function public.studio_bundle_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,timestamptz,text,text,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_record_net_candidate_v1(uuid,uuid,text,text,text,integer,integer,timestamptz,timestamptz,text,text,jsonb,boolean) to service_role;
-- No payload or personal data from generated packages in the finance context.
create function studio_bundle_finance_private_candidate_v1.context(p_reservation uuid,p_owner uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $ctx$
 select jsonb_build_object('context',public.studio_bundle_pix_context_candidate_v1(i.id,i.owner_id),
 'receipt',public.studio_bundle_receipt_context_candidate_v1(i.id,i.owner_id)||jsonb_build_object('reversed',false),
 'snapshot',i.snapshot,'recordedEvidenceReference',n.evidence_reference,'recordedReportSha256',n.report_sha256)
 from public.studio_bundle_intents_candidate_v1 i
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=i.id
 left join public.studio_bundle_net_proof_candidate_v1 n on n.reservation_id=i.id
 where i.id=p_reservation and i.owner_id=p_owner
 and not exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=i.id)
 and exists(select 1 from public.studio_bundle_finance_control_candidate_v1 c where singleton and net_enabled)
$ctx$;
revoke all on function studio_bundle_finance_private_candidate_v1.context(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.context(uuid,uuid) to service_role;
create function public.studio_bundle_finance_context_candidate_v1(p_reservation uuid,p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.context(p_reservation,p_owner)
$wrapper$;
revoke all on function public.studio_bundle_finance_context_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_finance_context_candidate_v1(uuid,uuid) to service_role;

-- Freeze the existing Rede attribution at the first reservation. No
-- retroactive commission, no second referral system, no awards or payouts.
create table public.studio_bundle_attribution_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_intents_candidate_v1(id) on delete restrict,
 buyer_id uuid not null,
 inviter_id uuid references auth.users(id) on delete restrict,
 state text not null check(state in ('bound','unattributed','conflict','ineligible')),
 captured_at timestamptz not null default clock_timestamp(),
 check((state='bound')=(inviter_id is not null)),
 check(inviter_id is null or inviter_id<>buyer_id)
);
alter table public.studio_bundle_attribution_candidate_v1 enable row level security;
revoke all on public.studio_bundle_attribution_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_bundle_attribution_candidate_v1 to service_role;
create function studio_bundle_finance_private_candidate_v1.capture_attribution()
returns trigger language plpgsql security definer set search_path=pg_catalog as $capture$
declare r uuid; b uuid; v_inviter uuid; v_state text; v_now timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from auth.users u where u.id=new.owner_id and not u.is_anonymous and u.deleted_at is null and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=v_now))
 or exists(select 1 from public.platform_admins a where a.user_id=new.owner_id and a.active) then
  v_state:='ineligible';
 else
  select (select referrer_user_id from public.referrals where referred_user_id=new.owner_id and created_at<=least(new.created_at,v_now)),
         (select inviter_user_id from public.network_module_invite_bindings_v1_1041 where referred_user_id=new.owner_id and bound_at<=least(new.created_at,v_now)) into r,b;
  v_inviter:=coalesce(r,b);
  if r is not null and b is not null and r<>b then v_state:='conflict';v_inviter:=null;
  elsif v_inviter is null then v_state:='unattributed';
  elsif v_inviter=new.owner_id or not exists(select 1 from auth.users u where u.id=v_inviter and not u.is_anonymous and u.deleted_at is null
   and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
   and (u.banned_until is null or u.banned_until<=v_now))
   or exists(select 1 from public.platform_admins a where a.user_id=v_inviter and a.active) then v_state:='ineligible';v_inviter:=null;
  else v_state:='bound';end if;
 end if;
 insert into public.studio_bundle_attribution_candidate_v1(reservation_id,buyer_id,inviter_id,state,captured_at)
 values(new.id,new.owner_id,v_inviter,v_state,v_now);
 return new;
end $capture$;
revoke all on function studio_bundle_finance_private_candidate_v1.capture_attribution() from public,anon,authenticated,service_role;
create trigger studio_bundle_capture_attribution_candidate
 after insert on public.studio_bundle_intents_candidate_v1 for each row
 execute function studio_bundle_finance_private_candidate_v1.capture_attribution();
-- One candidate origin for the existing Rede per realized payment. The
-- 10% collective calculation is on the whole net, not one award per item.
-- Actual allocation must use the existing ledger and prospective policies.
create function studio_bundle_finance_private_candidate_v1.network_source(p_reservation uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $source$
 with source as (
 select i.id,i.owner_id,i.created_at,n.gross_cents,n.net_cents,n.evidence_reference,n.provider_payment_id,
 z.realized_at,z.service_completed_at,
 ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' as closed_at,
 case when a.state='bound' then a.inviter_id end as inviter
 from public.studio_bundle_intents_candidate_v1 i
 join public.studio_bundle_acceptance_candidate_v1 ac on ac.reservation_id=i.id and ac.snapshot=i.snapshot
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=i.id
 join public.studio_bundle_delivery_candidate_v1 d on d.reservation_id=i.id
 join public.studio_bundle_net_proof_candidate_v1 n on n.reservation_id=i.id and n.provider_payment_id=b.provider_payment_id
 join public.studio_bundle_realization_candidate_v1 z on z.reservation_id=i.id and z.realized_net_cents=n.net_cents
 join auth.users u on u.id=i.owner_id and not u.is_anonymous and u.deleted_at is null and u.email_confirmed_at is not null
 left join public.studio_bundle_attribution_candidate_v1 a on a.reservation_id=i.id and a.buyer_id=i.owner_id
 where i.id=p_reservation and z.service_completed_at=greatest(b.paid_at+interval '30 days',d.delivered_at)
 and z.service_completed_at<=z.realized_at and z.realized_at<=clock_timestamp()
 and n.gross_cents=(i.snapshot->>'total')::integer
 and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins p where p.user_id=i.owner_id and p.active)
 and not exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=i.id)
 and exists(select 1 from public.studio_bundle_finance_control_candidate_v1 c where c.singleton and c.net_enabled and c.realization_enabled)
 )
 select jsonb_build_object('source','studio_bundle_network_candidate_v1','reservationId',s.id,'buyerId',s.owner_id,
 'grossCents',s.gross_cents,'realizedNetCents',s.net_cents,'providerPaymentId',s.provider_payment_id,
 'poolBps',1000,'poolMicrocents',s.net_cents::bigint*100000,'earnedAt',s.realized_at,'closedAt',s.closed_at,
 'windowClosed',s.closed_at<=clock_timestamp(),'receiptReference',s.evidence_reference,
 'inviterId',case when s.inviter<>s.owner_id and exists(select 1 from auth.users i where i.id=s.inviter and not i.is_anonymous and i.deleted_at is null
 and (i.email_confirmed_at is not null or i.phone_confirmed_at is not null) and (i.banned_until is null or i.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins p where p.user_id=i.id and p.active)) then s.inviter end,
 'readOnly',true,'moneyMoved',false,'directCommissionAuthorized',false,'allocationAuthorized',false)
 from source s
$source$;
revoke all on function studio_bundle_finance_private_candidate_v1.network_source(uuid) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.network_source(uuid) to service_role;
create function public.studio_bundle_network_source_candidate_v1(p_reservation uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.network_source(p_reservation)
$wrapper$;
revoke all on function public.studio_bundle_network_source_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_network_source_candidate_v1(uuid) to service_role;


-- Authenticated server read boundary. Do not select payloads, provider IDs,
-- private quotes, input fields, attribution or financial costs.
create function studio_bundle_finance_private_candidate_v1.history(p_owner uuid,p_reservation uuid,p_before timestamptz,p_before_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $history$
 with rows as (
  select i.id,i.created_at,(i.snapshot->>'total')::integer as gross_cents,
   (select jsonb_agg(x->>'key' order by (x->>'key') collate "C") from jsonb_array_elements(i.snapshot->'lines') x) as keys,
   case when h.reservation_id is not null then 'held'
    when d.reservation_id is not null and b.paid_at+interval '30 days'<=clock_timestamp() then 'expired'
    when d.reservation_id is not null then 'delivered'
    when b.reservation_id is not null and b.paid_at+interval '30 days'<=clock_timestamp() then 'expired'
    when b.reservation_id is not null then 'observed'
    when c.reservation_id is not null then 'awaiting_payment'
    when i.created_at+interval '24 hours'<=clock_timestamp() then 'expired'
    when a.reservation_id is not null then 'accepted'
    else 'reserved' end as status,
   case when h.reservation_id is null and d.reservation_id is not null and b.paid_at+interval '30 days'>clock_timestamp()
   then (select jsonb_agg(jsonb_build_object('productKey',x->>'productKey','sha256',x->>'sha256') order by (x->>'productKey') collate "C") from jsonb_array_elements((d.index_text::jsonb)->'packages') x)
   else '[]'::jsonb end as products
  from public.studio_bundle_intents_candidate_v1 i
  left join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=i.id and a.snapshot=i.snapshot
  left join public.studio_bundle_pix_claim_candidate_v1 c on c.reservation_id=i.id
  left join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=i.id
  left join public.studio_bundle_payment_hold_candidate_v1 h on h.reservation_id=i.id
  left join public.studio_bundle_delivery_candidate_v1 d on d.reservation_id=i.id
  where p_owner is not null and i.owner_id=p_owner
  and (p_reservation is null or i.id=p_reservation)
  and ((p_before is null and p_before_id is null) or (p_before is not null and p_before_id is not null and (i.created_at,i.id)<(p_before,p_before_id)))
  order by i.created_at desc,i.id desc limit 11
 )
 select coalesce(jsonb_agg(jsonb_build_object('reservationId',id,'createdAt',to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
 'grossCents',gross_cents,'productKeys',keys,'status',status,'products',products) order by created_at desc,id desc),'[]'::jsonb) from rows
$history$;
revoke all on function studio_bundle_finance_private_candidate_v1.history(uuid,uuid,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.history(uuid,uuid,timestamptz,uuid) to service_role;
create function public.studio_bundle_history_candidate_v1(p_owner uuid,p_reservation uuid,p_before timestamptz,p_before_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.history(p_owner,p_reservation,p_before,p_before_id)
$wrapper$;
revoke all on function public.studio_bundle_history_candidate_v1(uuid,uuid,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_history_candidate_v1(uuid,uuid,timestamptz,uuid) to service_role;
create index studio_bundle_history_owner_candidate_idx on public.studio_bundle_intents_candidate_v1(owner_id,created_at desc,id desc);


-- Store exact original files before payment; trusted server checks canonical
-- generator and decoder before calling. Never return the staged bytes publicly.
create table public.studio_bundle_prepared_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_acceptance_candidate_v1(reservation_id) on delete restrict,
 index_text text not null check(octet_length(index_text)<=65536),
 index_sha256 text not null check(index_sha256 ~ '^[a-f0-9]{64}$'),
 packages jsonb not null check(jsonb_typeof(packages)='array' and octet_length(packages::text)<=12000000),
 prepared_at timestamptz not null default clock_timestamp()
);
alter table public.studio_bundle_prepared_candidate_v1 enable row level security;
revoke all on public.studio_bundle_prepared_candidate_v1 from public,anon,authenticated,service_role;
create function studio_bundle_finance_private_candidate_v1.prepare(p_reservation uuid,p_owner uuid,p_consent boolean,p_index text,p_sha text,p_packages jsonb)
returns text language plpgsql security definer set search_path=pg_catalog as $prep$
declare q jsonb; ix jsonb; old record; n integer;
begin
 if p_reservation is null or p_owner is null or p_consent is distinct from true or p_index is null or octet_length(p_index)>65536
 or p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or p_packages is null or jsonb_typeof(p_packages)<>'array'
 or octet_length(p_packages::text)>12000000 then return 'review';end if;
 perform 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled for share;
 if not found then return 'disabled';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||p_reservation::text,0));
 select i.snapshot into q from public.studio_bundle_intents_candidate_v1 i
 join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=i.id and a.snapshot=i.snapshot
 where i.id=p_reservation and i.owner_id=p_owner and i.created_at+interval '24 hours'>clock_timestamp()+interval '31 minutes';
 if not found or exists(select 1 from public.studio_bundle_pix_claim_candidate_v1 where reservation_id=p_reservation) then return 'blocked';end if;
 if encode(sha256(convert_to(p_index,'UTF8')),'hex')<>p_sha then return 'conflict';end if;
 begin ix:=p_index::jsonb;exception when others then return 'review';end;
 n:=jsonb_array_length(p_packages);
 if n not between 2 and 20 or n<>jsonb_array_length(q->'lines')
 or ix->>'schema' is distinct from 'studio_bundle_package_index_v1'
 or ix->>'reservationId' is distinct from p_reservation::text or ix->'totalCents' is distinct from q->'total'
 or ix->'packages' is distinct from (select jsonb_agg(x-'payload' order by ord) from jsonb_array_elements(p_packages) with ordinality e(x,ord))
 or (select count(distinct x->>'productKey') from jsonb_array_elements(p_packages) x)<>n
 or exists(select 1 from jsonb_array_elements(p_packages) x where not exists(
 select 1 from jsonb_array_elements(q->'lines') l where l->>'key'=x->>'productKey' and l->'offerId'=x->'offerId'
 and l->'grossCents'=x->'grossCents' and l->'approvalSha256'=x->'approvalSha256'))
 then return 'review';end if;
 select * into old from public.studio_bundle_prepared_candidate_v1 where reservation_id=p_reservation;
 if found then
  if old.index_sha256=p_sha and old.index_text=p_index and old.packages=p_packages then return 'replayed';end if;
  return 'conflict';
 end if;
 insert into public.studio_bundle_prepared_candidate_v1(reservation_id,index_text,index_sha256,packages)
 values(p_reservation,p_index,p_sha,p_packages);
 return 'prepared';
end $prep$;
revoke all on function studio_bundle_finance_private_candidate_v1.prepare(uuid,uuid,boolean,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.prepare(uuid,uuid,boolean,text,text,jsonb) to service_role;
create function public.studio_bundle_prepare_candidate_v1(p_reservation uuid,p_owner uuid,p_consent boolean,p_index text,p_sha text,p_packages jsonb)
returns text language sql security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.prepare(p_reservation,p_owner,p_consent,p_index,p_sha,p_packages)
$wrapper$;
revoke all on function public.studio_bundle_prepare_candidate_v1(uuid,uuid,boolean,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_prepare_candidate_v1(uuid,uuid,boolean,text,text,jsonb) to service_role;
create function studio_bundle_finance_private_candidate_v1.prepared_status(p_reservation uuid,p_owner uuid)
returns text language sql stable security definer set search_path=pg_catalog as $status$
 select p.index_sha256 from public.studio_bundle_prepared_candidate_v1 p
 join public.studio_bundle_intents_candidate_v1 i on i.id=p.reservation_id
 where i.id=p_reservation and i.owner_id=p_owner
 and not exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=i.id)
$status$;
revoke all on function studio_bundle_finance_private_candidate_v1.prepared_status(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.prepared_status(uuid,uuid) to service_role;
create function public.studio_bundle_prepared_status_candidate_v1(p_reservation uuid,p_owner uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.prepared_status(p_reservation,p_owner)
$wrapper$;
revoke all on function public.studio_bundle_prepared_status_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_prepared_status_candidate_v1(uuid,uuid) to service_role;
-- Atomic move into delivery; no fresh input from the customer after payment.
create function studio_bundle_finance_private_candidate_v1.deliver_prepared(p_reservation uuid,p_owner uuid,p_payment text,p_observed timestamptz)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $deliver$
declare p record; outcome text; items jsonb;
begin
 perform 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled for share;
 if not found then return jsonb_build_object('state','disabled');end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||p_reservation::text,0));
 if not exists(select 1 from public.studio_bundle_intents_candidate_v1 i where i.id=p_reservation and i.owner_id=p_owner) then return jsonb_build_object('state','blocked');end if;
 select index_text,index_sha256,packages into p from public.studio_bundle_prepared_candidate_v1 where reservation_id=p_reservation;
 if not found then
  select index_text,index_sha256,packages into p from public.studio_bundle_delivery_candidate_v1 where reservation_id=p_reservation;
  if not found then return jsonb_build_object('state','unavailable');end if;
 end if;
 outcome:=public.studio_bundle_delivery_candidate_commit_v1(p_reservation,p_owner,p_payment,p_observed,true,p.index_text,p.index_sha256,p.packages);
 if outcome not in ('delivered','replayed') then return jsonb_build_object('state',outcome);end if;
 delete from public.studio_bundle_prepared_candidate_v1 where reservation_id=p_reservation;
 select jsonb_agg(jsonb_build_object('productKey',x->>'productKey','sha256',x->>'sha256') order by (x->>'productKey') collate "C") into items
 from jsonb_array_elements((p.index_text::jsonb)->'packages') x;
 return jsonb_build_object('state',outcome,'products',items);
end $deliver$;
revoke all on function studio_bundle_finance_private_candidate_v1.deliver_prepared(uuid,uuid,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function studio_bundle_finance_private_candidate_v1.deliver_prepared(uuid,uuid,text,timestamptz) to service_role;
create function public.studio_bundle_deliver_prepared_candidate_v1(p_reservation uuid,p_owner uuid,p_payment text,p_observed timestamptz)
returns jsonb language sql security invoker set search_path=pg_catalog as $wrapper$
 select studio_bundle_finance_private_candidate_v1.deliver_prepared(p_reservation,p_owner,p_payment,p_observed)
$wrapper$;
revoke all on function public.studio_bundle_deliver_prepared_candidate_v1(uuid,uuid,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_deliver_prepared_candidate_v1(uuid,uuid,text,timestamptz) to service_role;
