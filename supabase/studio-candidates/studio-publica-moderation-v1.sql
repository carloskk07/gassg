-- After journey. Exact-version review trail and non-destructive report handling.
begin;
alter table public.studio_publica_reports_v1 add column reviewed integer not null default 0
 check(reviewed between 0 and reports);
create table public.studio_publica_reviews_v1(
 request_id uuid primary key, page_id uuid not null references public.studio_publica_pages_v1(id),
 moderator_id uuid not null references auth.users(id), expected_revision bigint not null,
 action text not null check(action in ('approve','reject','block','resolve')),
 snapshot_revision bigint, report_key text, result jsonb not null,
 reviewed_at timestamptz not null default clock_timestamp()
);
create index studio_publica_reviews_page_v1 on public.studio_publica_reviews_v1(page_id,reviewed_at desc);
alter table public.studio_publica_reviews_v1 enable row level security;
revoke all on public.studio_publica_reviews_v1 from public,anon,authenticated,service_role;

-- Keep the previous mutation implementation private. The externally
-- callable owner RPC must never be able to bypass the moderator audit.
alter function public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) rename to studio_publica_apply_change_v1;
revoke all on function public.studio_publica_apply_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) from public,anon,authenticated,service_role;
create function public.studio_publica_change_v1(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_action text,p_document jsonb,p_snapshot bigint,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 if p_action is null or p_action not in ('submit','withdraw','resume') or not public.studio_publica_ready_v1()
 or not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 return public.studio_publica_apply_change_v1(p_actor,p_id,p_key,p_expected,p_action,p_document,p_snapshot,p_confirm);
end $$;
revoke all on function public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_change_v1(uuid,uuid,uuid,bigint,text,jsonb,bigint,boolean) to service_role;

create or replace function public.studio_publica_moderator_allowed_v1(p_actor uuid)
returns boolean language sql stable set search_path=pg_catalog as $$
 select public.studio_publica_owner_allowed_v1(p_actor) and exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active and a.admin_role='superadmin')
$$;
create function public.studio_publica_report_summary_v1(p_id uuid,p_version bigint)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object(
 'reports',coalesce(jsonb_agg(jsonb_build_object('reason',reason,'count',reports-reviewed) order by reason),'[]'::jsonb),
 'reportKey',encode(sha256(convert_to(jsonb_agg(jsonb_build_array(reason,reports,reviewed,extract(epoch from last_report_at)) order by reason)::text,'UTF8')),'hex'))
 from public.studio_publica_reports_v1 where page_id=p_id and revision=p_version and reports>reviewed
$$;
revoke all on function public.studio_publica_report_summary_v1(uuid,bigint) from public,anon,authenticated,service_role;

create or replace function public.studio_publica_queue_v1(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if not public.studio_publica_ready_v1() or not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(public.studio_publica_page_dto_v1(d)||public.studio_publica_report_summary_v1(d.id,d.approved_revision)
  order by d.updated_at,d.id),'[]'::jsonb) from public.studio_publica_pages_v1 d
  where d.id in (select p.id from public.studio_publica_pages_v1 p where p.owner_id<>p_actor and p.status<>'blocked' and
   (p.pending_revision is not null or exists(select 1 from public.studio_publica_reports_v1 r where r.page_id=p.id and r.revision=p.approved_revision and r.reports>r.reviewed))
  order by p.updated_at,p.id limit 25));
end $$;

-- Serialize report insertion with the decision on the same approved version.
create or replace function public.studio_publica_report_v1(p_slug text,p_revision bigint,p_reason text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare p uuid; v jsonb;
begin
 if p_reason is null or p_reason not in ('fraud','harassment','privacy','illegal','other') then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if not public.studio_publica_ready_v1() then return false;end if;
 select id into p from public.studio_publica_pages_v1 where slug=p_slug and approved_revision=p_revision for share;
 if not found then return false;end if;
 v:=public.studio_publica_view_v1(p_slug);
 if v is null or (v->>'revision')::bigint is distinct from p_revision then return false;end if;
 insert into public.studio_publica_reports_v1 as r(page_id,revision,reason,reports) values(p,p_revision,p_reason,1)
 on conflict(page_id,revision,reason) do update set
  reports=case when r.reports=1000000 and r.reviewed>0 then r.reports-r.reviewed+1 else least(1000000,r.reports+1) end,
  reviewed=case when r.reports=1000000 and r.reviewed>0 then 0 else r.reviewed end,last_report_at=clock_timestamp();
 return true;
end $$;

create function public.studio_publica_review_v1(p_actor uuid,p_id uuid,p_key uuid,p_expected bigint,p_action text,p_snapshot bigint,p_report_key text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d public.studio_publica_pages_v1%rowtype; prior public.studio_publica_reviews_v1%rowtype; summary jsonb; response jsonb;
begin
 if not public.studio_publica_ready_v1() or not public.studio_publica_moderator_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from public.platform_admins where user_id=p_actor and active and admin_role='superadmin' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_key is null or p_id is null or p_expected is null or p_expected<1 or p_action is null or p_action not in ('approve','reject','block','resolve')
 or (p_action='block')<>(p_snapshot is null) or (p_action='resolve')<>(p_report_key is not null) then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 select * into d from public.studio_publica_pages_v1 where id=p_id and owner_id<>p_actor for update;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into prior from public.studio_publica_reviews_v1 where request_id=p_key;
 if found then
  if (prior.page_id,prior.moderator_id,prior.expected_revision,prior.action,prior.snapshot_revision,prior.report_key)
   is distinct from (p_id,p_actor,p_expected,p_action,p_snapshot,p_report_key) then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023';end if;
  return prior.result;
 end if;
 if d.status='blocked' or d.revision<>p_expected then raise exception 'REVIEW_STALE' using errcode='40001';end if;
 summary:=public.studio_publica_report_summary_v1(d.id,d.approved_revision);
 if p_action='resolve' then
  if d.approved_revision is distinct from p_snapshot or summary->>'reportKey' is distinct from p_report_key then raise exception 'REVIEW_STALE' using errcode='40001';end if;
  update public.studio_publica_reports_v1 set reviewed=reports where page_id=d.id and revision=d.approved_revision and reviewed<reports;
  if not found then raise exception 'REVIEW_STALE' using errcode='40001';end if;
  response:=public.studio_publica_page_dto_v1(d);
 else
  if p_action='approve' and summary->>'reportKey' is not null then raise exception 'REVIEW_STALE' using errcode='40001';end if;
  response:=public.studio_publica_apply_change_v1(p_actor,p_id,p_key,p_expected,p_action,null,p_snapshot,null);
 end if;
 insert into public.studio_publica_reviews_v1(request_id,page_id,moderator_id,expected_revision,action,snapshot_revision,report_key,result)
 values(p_key,p_id,p_actor,p_expected,p_action,p_snapshot,p_report_key,response);
 return response;
end $$;
revoke all on function public.studio_publica_review_v1(uuid,uuid,uuid,bigint,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_review_v1(uuid,uuid,uuid,bigint,text,bigint,text) to service_role;
commit;
