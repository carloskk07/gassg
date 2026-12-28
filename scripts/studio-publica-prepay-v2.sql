-- Apply atomically after Publica V1. V1 consent, orders and the free service
-- remain unchanged. Sales move to the new terms in a separate transaction.
select pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
set local lock_timeout='5s';
alter table public.studio_publica_control_v1
 add column prepay_enabled boolean not null default false,
 add column refund_worker boolean not null default false,
 add column refund_checked_at timestamptz,
 add column refund_probe text, add column probe_expiry timestamptz;
alter table public.studio_publica_bindings_v1
 alter column approved_revision drop not null,
 add column submitted_revision bigint check(submitted_revision>=2),
 add column refund_state text check(refund_state in ('queued','requested','review','confirmed')),
 add column decision_id uuid unique references public.studio_publica_reviews_v1(request_id),
 add column refund_payment text unique check(refund_payment ~ '^[0-9]{5,30}$'),
 add column refund_key uuid unique,
 add column refund_next timestamptz,
 add column refund_ticket text unique,
 add column ticket_expiry timestamptz,
 add column refund_lease uuid, add column lease_end timestamptz,
 add column refund_tries int not null default 0,
 add column refund_id text check(refund_id ~ '^[0-9]{1,30}$'),
 add column refunded_at timestamptz,
 add constraint studio_publica_first_v2 check (
  (approved_revision is not null or submitted_revision is not null)
  and (submitted_revision is null or approved_revision is null or approved_revision=submitted_revision)
  and (refund_state is null or (submitted_revision is not null and approved_revision is null
    and decision_id is not null and refund_payment is not null and refund_key is not null))
  and (refunded_at is not null)=(refund_state is not distinct from 'confirmed'));
create index studio_publica_refund_next_v2 on public.studio_publica_bindings_v1(refund_next) where refund_state is not null and refunded_at is null;

-- Lock and issue only against the saved version, never a client-supplied price,
-- payment, status or recipient. A rejected order remains reconcilable but
-- cannot satisfy delivery even after a different version is approved.
create function public.studio_publica_issuable_v2(d public.studio_publica_pages_v1,b public.studio_publica_bindings_v1)
returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(d.id=b.page_id and d.status='active' and b.refund_state is null and (
   (b.submitted_revision is null and d.approved_revision>=b.approved_revision)
   or (d.approved_revision is null and d.pending_revision=b.submitted_revision and b.approved_revision is null)
 ),false)
$$;
create function public.studio_publica_open_order_v2(p_page uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from public.studio_publica_bindings_v1 b
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
 where b.page_id=p_page and b.submitted_revision is not null and b.approved_revision is null
 and b.refund_state is null and coalesce(r.state,'absent')<>'revoked'
 and (o.created_at+interval '24 hours'>statement_timestamp() or r.order_id is not null
 or exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=b.order_id)
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=b.order_id)))
$$;
create function public.studio_publica_paid_review_v2(p_page uuid,p_revision bigint)
returns uuid language sql stable set search_path=pg_catalog as $$
 select b.order_id from public.studio_publica_bindings_v1 b
 join public.studio_publica_pages_v1 d on d.id=b.page_id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=b.order_id
 join public.studio_premium_issuance_claims_candidate_v1 c on c.order_id=b.order_id
 where b.page_id=p_page and b.submitted_revision=p_revision and b.approved_revision is null
 and d.pending_revision=p_revision and d.status='active' and d.approved_revision is null
 and b.refund_state is null and b.terms_version='publica-20261228-v2'
 and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at between b.created_at and clock_timestamp()
 and a.external_reference='tamao-studio-premium-'||replace(b.order_id::text,'-','')
 and public.studio_publica_finance_binding_v1(b.order_id,d.owner_id)
 and public.studio_publica_payment_clear_v1(b.order_id,r.provider_payment_id)
 and not exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=b.order_id)
 and not exists(select 1 from public.studio_publica_terms_v1 where order_id=b.order_id)
$$;
create function public.studio_publica_refunds_ready_v2()
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from public.studio_publica_control_v1 where singleton and refund_worker
   and refund_checked_at between clock_timestamp()-interval '10 minutes' and clock_timestamp())
 and not exists(select 1 from public.studio_publica_bindings_v1 b join public.studio_publica_reviews_v1 x on x.request_id=b.decision_id
   where b.refund_state is not null and b.refunded_at is null and (b.refund_state='review' or x.reviewed_at<clock_timestamp()-interval '10 minutes'))
 and exists(select 1 from public.platform_admins a where public.studio_publica_moderator_allowed_v1(a.user_id))
$$;

-- Upgrade only reviewed predicates. Abort if any source fragment is absent or
-- duplicated. Preserve the canonical claim writer, ACLs and every other SKU.
do $patch$
declare r record; src text; n int;
begin
 for r in select * from (values
 ('studio_publica_sale_ready_v1','and sales_enabled and finance_ready','and sales_enabled and finance_ready and (not prepay_enabled or public.studio_publica_refunds_ready_v2())'),
 ('studio_publica_intent_v1',$a$if d.status<>'active' or d.approved_revision is null then$a$,$a$if d.status<>'active' or (d.approved_revision is null and (d.pending_revision is null or p_terms<>'publica-20261228-v2' or not exists(select 1 from public.studio_publica_control_v1 where singleton and prepay_enabled))) then$a$),
 ('studio_publica_bind_v1','d.approved_revision is null or o.created_at<d.approved_at', $a$(d.approved_revision is null and (d.pending_revision is null or o.terms_version<>'publica-20261228-v2' or not exists(select 1 from public.studio_publica_control_v1 where singleton and prepay_enabled))) or (d.approved_revision is not null and o.created_at<d.approved_at)$a$),
 ('studio_publica_bind_v1','page_id,approved_revision,product_key','page_id,approved_revision,submitted_revision,product_key'),
 ('studio_publica_bind_v1','o.id,d.id,d.approved_revision,f.product_key','o.id,d.id,d.approved_revision,case when d.approved_revision is null then d.pending_revision end,f.product_key'),
 ('studio_publica_finance_binding_v1','and d.approved_revision>=b.approved_revision)', 'and (d.approved_revision>=b.approved_revision or (b.submitted_revision is not null and b.approved_revision is null)))'),
 ('studio_publica_scope_v1','d.approved_revision>=b.approved_revision','public.studio_publica_issuable_v2(d,b)'),
 ('studio_premium_claim_issuance_candidate_v1','d.approved_revision>=b.approved_revision','public.studio_publica_issuable_v2(d,b)'),
 ('studio_publica_deliver_v1','if not found or not public.studio_publica_finance_binding_v1','if not found or b.approved_revision is null or b.refund_state is not null or not public.studio_publica_finance_binding_v1'),
 ('studio_publica_finance_completion_v1','select t.expires_at from',$a$select case when b.terms_version='publica-20261228-v2' then t.starts_at else t.expires_at end from$a$),
 ('studio_publica_finance_completion_v1','where t.order_id=p_order and public.studio_publica_finance_binding_v1','where t.order_id=p_order and b.approved_revision is not null and d.approved_revision>=b.approved_revision and b.refund_state is null and public.studio_publica_finance_binding_v1'),
 ('studio_publica_summary_v1',$a$'title',left$a$,$a$'paymentFirst',(select prepay_enabled from public.studio_publica_control_v1 where singleton),
 'checkoutLocked',public.studio_publica_open_order_v2(p.id),
 'reviewPaid',public.studio_publica_paid_review_v2(p.id,p.pending_revision) is not null,
 'title',left$a$),
 ('studio_publica_orders_v1',$a$b.order_id as "orderId",$a$,$a$b.order_id as "orderId",b.refund_state as "refundState",b.submitted_revision as "submittedRevision",$a$),
 ('studio_publica_queue_v1','p.pending_revision is not null or exists',$a$(p.pending_revision is not null and (p.approved_revision is not null or not (select prepay_enabled from public.studio_publica_control_v1 where singleton)
   or public.studio_publica_paid_review_v2(p.id,p.pending_revision) is not null)) or exists$a$),
 ('studio_publica_queue_v1','public.studio_publica_page_dto_v1(d)||',$a$public.studio_publica_page_dto_v1(d)||jsonb_build_object('reviewPaid',public.studio_publica_paid_review_v2(d.id,d.pending_revision) is not null)||$a$)
 ) v(fn,old_code,new_code) loop
  select pg_get_functiondef(p.oid) into strict src from pg_proc p where p.pronamespace='public'::regnamespace and proname=r.fn;
  n:=array_length(string_to_array(src,r.old_code),1);
  if n is distinct from 2 then raise exception 'PUBLICA_PREPAY_DRIFT % %',r.fn,r.old_code;end if;
  execute replace(src,r.old_code,r.new_code);
 end loop;
end $patch$;

-- V2 requires the version the buyer actually saw. A replay of an earlier
-- intent still uses the original order, including after a page update.
alter function public.studio_publica_intent_v1(uuid,uuid,uuid,text,uuid,text,text,integer,integer,text) rename to studio_publica_write_intent_v2;
revoke all on function public.studio_publica_write_intent_v2(uuid,uuid,uuid,text,uuid,text,text,integer,integer,text) from public,anon,authenticated,service_role;
create function public.studio_publica_intent_v2(p_actor uuid,p_page uuid,p_key uuid,p_product text,p_offer uuid,p_policy text,p_terms text,p_gross integer,p_days integer,p_sha text,p_expected bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_actor::text,0));
 select * into d from public.studio_publica_pages_v1 where id=p_page and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 if p_terms is distinct from 'publica-20261228-v2' or p_policy is distinct from p_terms or p_expected is null
 or not exists(select 1 from public.studio_publica_control_v1 where singleton and prepay_enabled)
 then raise exception 'OFFER_UNAVAILABLE' using errcode='42501';end if;
 if not exists(select 1 from public.studio_premium_orders_candidate_v1 where owner_id=p_actor and request_key=p_key) then
  if d.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
  if d.approved_revision is null and exists(
    select from (
     select d.pending_document#>>'{content,page,contact}' as url
     union all
     select coalesce(item->>'link',item->>'url') from jsonb_array_elements(
       coalesce(d.pending_document#>'{content,items}',d.pending_document#>'{content,blocks}','[]'::jsonb)) item
    ) links where url~*'^https://([a-z0-9-]+[.])*example[.](com|org|net)[.]?([:/?#]|$)'
  ) then raise exception 'INVALID_DOCUMENT' using errcode='22023';end if;
  if d.approved_revision is null and not exists(select 1 from public.platform_admins a where a.user_id<>p_actor and public.studio_publica_moderator_allowed_v1(a.user_id))
   then raise exception 'NO_REVIEWER' using errcode='42501';end if;
 end if;
 return public.studio_publica_write_intent_v2(p_actor,p_page,p_key,p_product,p_offer,p_policy,p_terms,p_gross,p_days,p_sha);
end $$;
create function public.studio_publica_intent_v1(p_actor uuid,p_page uuid,p_key uuid,p_product text,p_offer uuid,p_policy text,p_terms text,p_gross integer,p_days integer,p_sha text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 if p_terms='publica-20261228-v2' or exists(select 1 from public.studio_publica_control_v1 where singleton and prepay_enabled)
 then raise exception 'OFFER_UNAVAILABLE' using errcode='42501';end if;
 return public.studio_publica_write_intent_v2(p_actor,p_page,p_key,p_product,p_offer,p_policy,p_terms,p_gross,p_days,p_sha);
end $$;

-- Owner edits and withdrawal cannot swap out a paid, undecided version.
alter function public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) rename to studio_publica_owner_change_v2;
revoke all on function public.studio_publica_owner_change_v2(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) from public,anon,authenticated,service_role;
create function public.studio_publica_change_v1(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_action text,p_document jsonb,p_snapshot bigint,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype;
begin
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 if d.last_key is distinct from p_key and public.studio_publica_open_order_v2(p_id) then raise exception 'PENDING_ORDER' using errcode='22023';end if;
 return public.studio_publica_owner_change_v2(p_actor,p_id,p_key,p_expected,p_action,p_document,p_snapshot,p_confirm);
end $$;

-- A transactional outbox on the binding. pg_net sends only after commit.
-- A one-use ticket names exactly one verified decision. No customer data,
-- service key, payment ID or amount in the HTTP request.
create function public.studio_publica_refund_tick_v2(p_order uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare b record; now_at timestamptz:=clock_timestamp(); ticket text; sent boolean:=false;
begin
 if not exists(select 1 from public.studio_publica_control_v1 where singleton and refund_worker) then return false;end if;
 for b in select order_id from public.studio_publica_bindings_v1
  where (p_order is null or order_id=p_order) and refund_state in ('queued','requested','review')
   and refund_next<=now_at and coalesce(lease_end,ticket_expiry,now_at)<=now_at
  order by refund_next limit 4 for update skip locked
 loop
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  update public.studio_publica_bindings_v1 set refund_ticket=encode(sha256(convert_to(ticket,'UTF8')),'hex'),
   ticket_expiry=now_at+interval '45 seconds',refund_lease=null,lease_end=null where order_id=b.order_id;
  perform net.http_post(url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publica',
    headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Refund-Ticket',ticket),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
  sent:=true;
 end loop;
 if p_order is null then
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  update public.studio_publica_control_v1 set refund_probe=encode(sha256(convert_to(ticket,'UTF8')),'hex'),
   probe_expiry=now_at+interval '45 seconds' where singleton and refund_worker
   and (refund_checked_at is null or refund_checked_at<now_at-interval '4 minutes')
   and (probe_expiry is null or probe_expiry<=now_at);
  if found then
   perform net.http_post(url:='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publica',
    headers:=jsonb_build_object('Content-Type','application/json','X-Tamao-Refund-Ticket',ticket),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
   sent:=true;
  end if;
 end if;
 return sent;
end $$;
create function public.studio_publica_refund_claim_v2(p_sha text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare job jsonb; lease uuid:=gen_random_uuid(); ord uuid;
begin
 if p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or not exists(select 1 from public.studio_publica_control_v1 where singleton and refund_worker)
 then return null;end if;
 update public.studio_publica_control_v1 set refund_probe=null,probe_expiry=null
  where singleton and refund_worker and refund_probe=p_sha and probe_expiry>clock_timestamp();
 if found then return jsonb_build_object('probe',true);end if;
 update public.studio_publica_bindings_v1 set refund_ticket=null,ticket_expiry=null,refund_lease=lease,
  lease_end=clock_timestamp()+interval '2 minutes',refund_tries=refund_tries+1
  where refund_ticket=p_sha and ticket_expiry>clock_timestamp() and refund_state in ('queued','requested','review')
  and submitted_revision is not null and approved_revision is null and refunded_at is null
 returning order_id into ord;
 if not found then return null; end if;
 select jsonb_build_object('orderId',b.order_id,'owner',o.owner_id,'payment',b.refund_payment,'seller',a.seller_id,
  'reference',a.external_reference,'gross',b.price_cents,'product',b.product_key,'lease',lease,'key',b.refund_key,
  'send',b.refund_state='queued' and b.refund_tries<=5 and m.reviewed_at>clock_timestamp()-interval '1 hour'
   and r.state='confirmed' and r.reversed_cents=0 and public.studio_publica_payment_clear_v1(ord,b.refund_payment)
   and not exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=ord))
 into job from public.studio_publica_bindings_v1 b
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
 join public.studio_publica_pages_v1 d on d.id=b.page_id and d.owner_id=o.owner_id
 join public.studio_publica_reviews_v1 m on m.request_id=b.decision_id and m.page_id=d.id and m.moderator_id<>o.owner_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=b.order_id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=b.order_id and r.provider_payment_id=b.refund_payment
 where b.order_id=ord and b.terms_version='publica-20261228-v2' and public.studio_publica_finance_binding_v1(ord,o.owner_id)
 and ((m.action='reject' and m.snapshot_revision=b.submitted_revision) or (m.action='block' and m.expected_revision>=b.submitted_revision))
 and not exists(select 1 from public.studio_publica_terms_v1 where order_id=ord)
 and not exists(select 1 from public.studio_premium_realization_candidate_v1 where order_id=ord);
 return job;
end $$;
create function public.studio_publica_refund_finish_v2(p_order uuid,p_lease uuid,p_result text,p_refund text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare b public.studio_publica_bindings_v1%rowtype; now_at timestamptz:=clock_timestamp(); result text;
begin
 if p_result='probe' and p_order is null and p_lease is null and p_refund is null then
  update public.studio_publica_control_v1 set refund_checked_at=now_at where singleton and refund_worker;
  return found;
 end if;
 if p_result is null or p_result not in ('retry','requested','review','confirmed') or (p_refund is not null and p_refund !~ '^[0-9]{1,30}$') then return false;end if;
 select * into b from public.studio_publica_bindings_v1 where order_id=p_order and refund_lease=p_lease
  and lease_end>now_at and refund_state in ('queued','requested','review') for update;
 if not found then return false;end if;
 result:=case when p_result='confirmed' and exists(
  select 1 from public.studio_premium_receipts_candidate_v1 r where r.order_id=p_order and r.provider_payment_id=b.refund_payment
   and r.state='revoked' and r.reversed_cents=b.price_cents) then 'confirmed'
  when p_result='review' or b.refund_state='review' or b.refund_tries>=6 then 'review'
  when p_result in ('requested','confirmed') or b.refund_state='requested' then 'requested' else 'queued' end;
 update public.studio_publica_bindings_v1 set refund_state=result,refund_lease=null,lease_end=null,
  refund_id=coalesce(refund_id,p_refund),refunded_at=case when result='confirmed' then now_at end,
  refund_next=case result when 'confirmed' then null when 'review' then now_at+interval '15 minutes' else now_at+interval '45 seconds' end
 where order_id=p_order;
 return true;
end $$;

-- Keep report handling, authorization, version checks and idempotent audit
-- under one page lock. Only a first purchase can generate a refund here.
alter function public.studio_publica_review_v1(uuid,uuid,uuid,bigint,text,bigint,text) rename to studio_publica_moderate_v2;
revoke all on function public.studio_publica_moderate_v2(uuid,uuid,uuid,bigint,text,bigint,text) from public,anon,authenticated,service_role;
create function public.studio_publica_review_v1(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_action text,p_snapshot bigint,p_report_key text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; ord uuid; output jsonb; payment text;
begin
 if not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id<>p_actor for update;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if exists(select 1 from public.studio_publica_reviews_v1 where request_id=p_key) then
  return public.studio_publica_moderate_v2(p_actor,p_id,p_key,p_expected,p_action,p_snapshot,p_report_key);
 end if;
 if d.approved_revision is null and exists(select 1 from public.studio_publica_control_v1 where singleton and prepay_enabled) then
  ord:=public.studio_publica_paid_review_v2(p_id,d.pending_revision);
  if ord is null then raise exception 'REVIEW_STALE' using errcode='40001';end if;
  perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||ord::text,0));
  select provider_payment_id into payment from public.studio_premium_receipts_candidate_v1 where order_id=ord for share;
  if payment is null or public.studio_publica_paid_review_v2(p_id,d.pending_revision) is distinct from ord then raise exception 'REVIEW_STALE' using errcode='40001';end if;
 end if;
 output:=public.studio_publica_moderate_v2(p_actor,p_id,p_key,p_expected,p_action,p_snapshot,p_report_key);
 if ord is not null then
  if p_action='approve' then
   update public.studio_publica_bindings_v1 set approved_revision=d.pending_revision,decision_id=p_key
    where order_id=ord and submitted_revision=d.pending_revision and refund_state is null;
   if not found then raise exception 'REVIEW_STALE';end if;
   perform public.studio_publica_deliver_v1(ord);
  elsif p_action in ('reject','block') then
   update public.studio_publica_bindings_v1 set decision_id=p_key,refund_key=gen_random_uuid(),refund_payment=payment,
    refund_state='queued',refund_next=clock_timestamp() where order_id=ord;
   begin perform public.studio_publica_refund_tick_v2(ord);
   exception when others then null; -- durable job, independent retry on the next scheduled tick
   end;
  else raise exception 'REVIEW_STALE';end if;
 end if;
 return output;
end $$;

-- Superadmin only. No customer identity, Pix, financial token or document.
create function public.studio_publica_refund_attention_v2(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
  select b.order_id as "orderId",b.price_cents as "grossCents",b.refund_state as state,m.reviewed_at as "since"
  from public.studio_publica_bindings_v1 b join public.studio_publica_reviews_v1 m on m.request_id=b.decision_id
  where b.refund_state is not null and b.refunded_at is null
  order by (b.refund_state='review') desc,m.reviewed_at limit 25
 ) q);
end $$;

-- No new cron role or stored credential. The existing minute tick also
-- recovers a missed dispatch. Refunds survive a sales pause.
alter function public.studio_publica_dispatch_tick_v1() rename to studio_publica_recovery_tick_v2;
create function public.studio_publica_dispatch_tick_v1()
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare sent boolean:=false; recovered boolean:=false;
begin
 begin sent:=public.studio_publica_refund_tick_v2(null);exception when others then sent:=false;end;
 begin recovered:=public.studio_publica_recovery_tick_v2();exception when others then recovered:=false;end;
 return sent or recovered;
end $$;
do $acl$
declare fn record;
begin
 for fn in select oid,proname from pg_proc p where pronamespace='public'::regnamespace and
 (proname ~ '^studio_publica_.*_v2$' or proname in ('studio_publica_intent_v1','studio_publica_change_v1','studio_publica_review_v1','studio_publica_dispatch_tick_v1')) loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',fn.oid::regprocedure);
  if fn.proname in ('studio_publica_intent_v1','studio_publica_change_v1','studio_publica_review_v1','studio_publica_intent_v2','studio_publica_refund_claim_v2','studio_publica_refund_finish_v2','studio_publica_refund_attention_v2')
  then execute format('grant execute on function %s to service_role',fn.oid::regprocedure);end if;
 end loop;
end $acl$;
-- API schema reload is transactional.
notify pgrst,'reload schema';
