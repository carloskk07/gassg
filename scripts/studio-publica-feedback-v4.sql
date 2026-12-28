-- Optional correction copy. This migration neither creates a payment nor
-- replaces the V2 moderator transaction that queues the original Pix refund.
select pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
set local lock_timeout='5s';

alter table public.studio_publica_reviews_v1
 add column fix_reason text check (fix_reason is null or (action='reject' and fix_reason in
  ('text','link','contact','photo','price','event','privacy','rights','policy'))),
 add column fix_item integer check (fix_item is null or (fix_reason is not null and fix_item between 1 and 12));
alter table public.studio_publica_pages_v1
 add column keep_for_fix boolean not null default false,
 add column fix_key uuid,
 add column fix_document jsonb,
 add column fix_until timestamptz,
 add column declined_hash bytea,
 add constraint studio_publica_private_fix_v4 check (
  (not keep_for_fix or pending_revision is not null) and
  (fix_key is null or (status<>'blocked' and pending_revision is null)) and
  (fix_key is null)=(declined_hash is null) and
  (fix_document is null)=(fix_until is null) and
  (fix_document is null or (fix_key is not null and isfinite(fix_until) and octet_length(fix_document::text)<=6291456))
 );
create index studio_publica_fix_expiry_v4 on public.studio_publica_pages_v1(fix_until) where fix_until is not null;

-- The choice is scoped to the exact submission. Neither a new session nor a
-- retry with a different consent value may enable retention after the fact.
create function public.studio_publica_submit_v4(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_document jsonb,p_confirm boolean,p_keep boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; answer jsonb;
begin
 if p_keep is null or p_confirm is distinct from true or not public.studio_publica_owner_allowed_v1(p_actor)
  then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 if d.last_key=p_key and d.keep_for_fix<>p_keep then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023';end if;
 answer:=public.studio_publica_change_v1(p_actor,p_id,p_key,p_expected,'submit',p_document,null,true);
 if d.last_key is distinct from p_key and p_keep then
  update public.studio_publica_pages_v1 set keep_for_fix=true where id=p_id and last_key=p_key and pending_revision=revision;
  if not found then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 end if;
 return answer;
end $$;

create function public.studio_publica_reject_v4(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_snapshot bigint,p_reason text,p_item integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; prior public.studio_publica_reviews_v1%rowtype;
 content jsonb; items jsonb; target jsonb; answer jsonb; keep boolean;
begin
 if not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_reason is null or p_reason not in ('text','link','contact','photo','price','event','privacy','rights','policy')
  or (p_item is not null and (p_item not between 1 and 12 or p_reason not in ('text','link','photo','price','event')))
  then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id<>p_actor for update;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into prior from public.studio_publica_reviews_v1 where request_id=p_key;
 if found then
  if (prior.fix_reason,prior.fix_item) is distinct from (p_reason,p_item) then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023';end if;
  return public.studio_publica_review_v1(p_actor,p_id,p_key,p_expected,'reject',p_snapshot,null);
 end if;
 if d.status='blocked' or d.pending_document is null or d.revision is distinct from p_expected or d.pending_revision is distinct from p_snapshot
  then raise exception 'REVIEW_STALE' using errcode='40001';end if;
 content:=d.pending_document->'content';
 items:=coalesce(content->'items',content->'blocks','[]'::jsonb);
 if p_item is not null then
  target:=items->(p_item-1);
  if target is null or (p_reason='link' and coalesce(target->>'link',target->>'url','')='')
   or (p_reason='photo' and coalesce(target->>'picture','')='')
   or (p_reason='price' and not target?'price') or (p_reason='event' and not target?'hour')
   then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 end if;
 if (p_reason in ('link','photo','price') and p_item is null)
  or (p_reason='contact' and coalesce(content#>>'{page,contact}','')='')
  or (p_reason='event' and content->>'slug' is distinct from 'criar-pagina-evento')
  then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 keep:=d.keep_for_fix and p_reason in ('text','link','contact','photo','price','event')
  and not exists(select 1 from public.studio_publica_reports_v1 where page_id=p_id and reviewed<reports);
 answer:=public.studio_publica_review_v1(p_actor,p_id,p_key,p_expected,'reject',p_snapshot,null);
 update public.studio_publica_reviews_v1 set fix_reason=p_reason,fix_item=p_item
  where request_id=p_key and action='reject' and page_id=p_id and moderator_id=p_actor and snapshot_revision=p_snapshot;
 if not found then raise exception 'REVIEW_STALE' using errcode='40001';end if;
 update public.studio_publica_pages_v1 set fix_key=p_key,
  declined_hash=sha256(convert_to(d.pending_document::text,'UTF8')),
  fix_document=case when keep then d.pending_document end,
  fix_until=case when keep then clock_timestamp()+interval '168 hours' end
  where id=p_id and revision=p_expected+1 and pending_revision is null;
 if not found then raise exception 'REVIEW_STALE' using errcode='40001';end if;
 return answer;
end $$;

-- Owner-only removal. Stale tabs must not remove a newer copy.
create function public.studio_publica_discard_fix_v4(p_actor uuid,p_id uuid,p_expected bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 update public.studio_publica_pages_v1 set fix_document=null,fix_until=null
  where id=p_id and owner_id=p_actor and revision=p_expected and fix_key is not null;
 if not found then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 return jsonb_build_object('removed',true);
end $$;

-- Access expires on the read path even if a maintenance run is delayed.
create function public.studio_publica_expire_fixes_v4()
returns void language sql set search_path=pg_catalog as $$
 with due as (
  select id from public.studio_publica_pages_v1 where fix_until<=statement_timestamp()
  order by fix_until limit 50 for update skip locked
 )
 update public.studio_publica_pages_v1 p set fix_document=null,fix_until=null from due where p.id=due.id
$$;

revoke all on function public.studio_publica_expire_fixes_v4() from public,anon,authenticated,service_role;
revoke all on function public.studio_publica_submit_v4(uuid,uuid,uuid,bigint,jsonb,boolean,boolean),
 public.studio_publica_reject_v4(uuid,uuid,uuid,bigint,bigint,text,integer),
 public.studio_publica_discard_fix_v4(uuid,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_submit_v4(uuid,uuid,uuid,bigint,jsonb,boolean,boolean),
 public.studio_publica_reject_v4(uuid,uuid,uuid,bigint,bigint,text,integer),
 public.studio_publica_discard_fix_v4(uuid,uuid,bigint) to service_role;

-- The same decision drives the account summary and the new-order gate.
-- A reversed receipt alone is not confirmation of the provider refund.
create function public.studio_publica_refund_pending_v4(p_page uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from public.studio_publica_bindings_v1 b
  where b.page_id=p_page and b.refund_state in ('queued','requested','review'))
$$;
revoke all on function public.studio_publica_refund_pending_v4(uuid) from public,anon,authenticated,service_role;

-- Apply the same lifecycle rules to old clients. Public projection, moderation
-- queue, receipt, issuance, delivery and network logic stay untouched.
do $patch$
declare r record; src text;
begin
 for r in select * from (values
 ('studio_publica_intent_v2',$a$  if d.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;$a$,
 $a$  if d.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
  if public.studio_publica_refund_pending_v4(p_page)
   then raise exception 'PENDING_ORDER' using errcode='22023';end if;$a$),
 ('studio_publica_apply_change_v1',$a$ update public.studio_publica_pages_v1 set
  revision=d.revision+1,$a$,
 $a$ if p_action='submit' and d.declined_hash=sha256(convert_to(p_document::text,'UTF8'))
  then raise exception 'CORRECTION_REQUIRED' using errcode='22023';end if;
 update public.studio_publica_pages_v1 set
  keep_for_fix=case when p_action in ('withdraw','resume') then d.keep_for_fix else false end,
  fix_key=case when p_action in ('withdraw','resume') then d.fix_key end,
  fix_document=case when p_action in ('withdraw','resume') then d.fix_document end,
  fix_until=case when p_action in ('withdraw','resume') then d.fix_until end,
  declined_hash=case when p_action in ('withdraw','resume') then d.declined_hash end,
  revision=d.revision+1,$a$),
 ('studio_publica_summary_v1',$a$'paymentFirst',(select prepay_enabled$a$,
  $a$'needsCorrection',p.fix_key is not null,'refundPending',public.studio_publica_refund_pending_v4(p.id),
  'paymentFirst',(select prepay_enabled$a$),
 ('studio_publica_detail_v1',$a$'approved',d.approved_document);$a$,
  $a$'approved',d.approved_document)||
   case when p_moderator is false and d.owner_id=p_actor and d.status<>'blocked' and d.fix_key is not null then
    jsonb_build_object('feedback',(select jsonb_build_object('reason',r.fix_reason,'item',r.fix_item,
      'reviewedAt',r.reviewed_at,'revision',r.snapshot_revision,'until',d.fix_until,
      'copy',case when d.fix_until>clock_timestamp() then d.fix_document end)
     from public.studio_publica_reviews_v1 r where r.request_id=d.fix_key and r.page_id=d.id and r.action='reject'))
   else '{}'::jsonb end;$a$),
 ('studio_publica_dispatch_tick_v1',$a$ return sent or recovered;$a$,$a$ begin perform public.studio_publica_expire_fixes_v4();exception when others then raise warning 'PUBLICA_FIX_CLEANUP';end;
 return sent or recovered;$a$)
 ) v(fn,old_code,new_code) loop
  select pg_get_functiondef(p.oid) into strict src from pg_proc p where p.pronamespace='public'::regnamespace and proname=r.fn;
  if array_length(string_to_array(src,r.old_code),1) is distinct from 2 then raise exception 'PUBLICA_FIX_DRIFT %',r.fn;end if;
  execute replace(src,r.old_code,r.new_code);
 end loop;
end $patch$;
notify pgrst,'reload schema';
