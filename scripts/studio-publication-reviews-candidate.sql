-- Studio hosted publication v1 candidate. Never apply to hosted production
-- before transactional tests and review. Independent from legacy draft snapshots.
create table public.studio_publication_reviews_v1(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 document_id uuid references public.studio_personal_drafts_v1(id) on delete set null,
 status text not null check(status in ('pending','approved','rejected','withdrawn','blocked')),
 snapshot_revision bigint,
 approved_revision bigint,
 snapshot jsonb,
 updated_at timestamptz not null default clock_timestamp(),
 last_key uuid not null,
 last_request jsonb not null,
 constraint studio_review_snapshot check (
  (status in ('pending','approved') and document_id is not null and snapshot_revision is not null and snapshot_revision between 1 and 9007199254740990
   and snapshot is not null and jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=50000)
  or (status in ('rejected','withdrawn','blocked') and snapshot is null and snapshot_revision is null)),
 constraint studio_review_approval check ((status='approved' and approved_revision is not null and approved_revision=snapshot_revision)
  or (status<>'approved' and approved_revision is null)),
 constraint studio_review_key_size check(octet_length(last_request::text)<=4096)
);
alter table public.studio_publication_reviews_v1 enable row level security;
revoke all on public.studio_publication_reviews_v1 from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.studio_publication_reviews_v1 to service_role;
create index studio_publication_pending_idx on public.studio_publication_reviews_v1(updated_at,owner_id) where status='pending';

-- Once a URL has actually been approved, do not assign it to another
-- document, even after the account is removed. Store a digest of the URL
-- segment and no account identifier, and null the reference on deletion.
create table public.studio_public_slug_registry_v1(
 slug_digest bytea primary key check(octet_length(slug_digest)=32),
 document_id uuid references public.studio_personal_drafts_v1(id) on delete set null,
 first_published_at timestamptz not null default clock_timestamp()
);
alter table public.studio_public_slug_registry_v1 enable row level security;
revoke all on public.studio_public_slug_registry_v1 from public,anon,authenticated,service_role;
grant select,insert,update on public.studio_public_slug_registry_v1 to service_role;
create function public.studio_reject_retired_slug_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $
begin
 if exists(select 1 from public.studio_public_slug_registry_v1
  where slug_digest=sha256(convert_to(new.slug,'UTF8')) and document_id is distinct from new.id)
 then raise exception 'SLUG_UNAVAILABLE' using errcode='23505';end if;
 return new;
end $;
revoke all on function public.studio_reject_retired_slug_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_reject_retired_slug_v1() to service_role;
create trigger studio_public_slug_guard before insert or update of slug on public.studio_personal_drafts_v1
 for each row execute function public.studio_reject_retired_slug_v1();

-- Account-level blocks survive deletion/recreation of a draft; erase all
-- snapshots on deletion, including rejected/pending content.
create function public.studio_review_before_draft_delete_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 delete from public.studio_publication_reviews_v1 where owner_id=old.owner_id and status<>'blocked';
 -- An ordinary draft deletion retains the account-level block. During an
 -- Auth account cascade the parent may already be gone. Let its FK enforce
 -- that distinction without granting access to auth.users to the caller.
 begin
  update public.studio_publication_reviews_v1 set document_id=null,snapshot=null,snapshot_revision=null,approved_revision=null
  where owner_id=old.owner_id and status='blocked';
 exception when foreign_key_violation then
  delete from public.studio_publication_reviews_v1 where owner_id=old.owner_id;
 end;
 return old;
end $$;
revoke all on function public.studio_review_before_draft_delete_v1() from public,anon,authenticated,service_role;
grant execute on function public.studio_review_before_draft_delete_v1() to service_role;
create trigger studio_review_before_delete before delete on public.studio_personal_drafts_v1
 for each row execute function public.studio_review_before_draft_delete_v1();

create function public.studio_publication_owner_v1(p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('documentId',d.id,'slug',d.slug,'revision',d.revision,
 'status',coalesce(case when m.status='blocked' or m.document_id=d.id then m.status end,'private'),
 'snapshotRevision',case when m.document_id=d.id then m.snapshot_revision end)
 from public.studio_personal_drafts_v1 d
 left join public.studio_publication_reviews_v1 m on m.owner_id=d.owner_id
 where d.owner_id=p_owner
$$;
revoke all on function public.studio_publication_owner_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_publication_owner_v1(uuid) to service_role;

create function public.studio_publication_change_v1(p_actor uuid,p_id uuid,p_action text,p_key uuid,p_expected bigint,p_snapshot_revision bigint,p_confirm boolean)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare d public.studio_personal_drafts_v1%rowtype;
 m public.studio_publication_reviews_v1%rowtype;
 req jsonb;
 next_status text;
 next_snapshot jsonb;
 next_revision bigint;
 next_approved bigint;
begin
 if p_actor is null or p_id is null or p_key is null or p_expected is null
 or p_expected not between 1 and 9007199254740990 or p_action is null
 or p_action not in ('submit','withdraw','approve','reject','block')
 then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if p_action in ('approve','reject','block') then
  perform 1 from public.platform_admins a where a.user_id=p_actor and a.active is true and a.admin_role='superadmin' for share;
  if not found then raise exception 'ADMIN_ACCESS_DENIED' using errcode='42501';end if;
 end if;
 if p_action in ('submit','withdraw') and p_snapshot_revision is not null
 or p_action in ('approve','reject') and (p_snapshot_revision is null or p_snapshot_revision<1)
 or p_action='block' and p_snapshot_revision is not null
 or p_action='submit' and p_confirm is distinct from true
 or p_action<>'submit' and p_confirm is not null
 then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 select * into d from public.studio_personal_drafts_v1 where id=p_id for update;
 if not found or (p_action in ('submit','withdraw') and d.owner_id<>p_actor)
 then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 if p_action in ('approve','reject','block') and d.owner_id=p_actor
 then raise exception 'SELF_APPROVAL_DENIED' using errcode='42501';end if;
 select * into m from public.studio_publication_reviews_v1 where owner_id=d.owner_id for update;
 req:=jsonb_build_object('actor',p_actor,'id',p_id,'action',p_action,'expected',p_expected,'snapshotRevision',p_snapshot_revision,'confirm',p_confirm);
 if m.last_key=p_key then
  if m.last_request is distinct from req then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023';end if;
  if d.revision<>p_expected+1 then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
  return public.studio_publication_owner_v1(d.owner_id);
 end if;
 if d.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 if p_action='submit' then
  if m.status='blocked' then raise exception 'PUBLICATION_BLOCKED' using errcode='42501';end if;
  next_status:='pending';next_snapshot:=d.draft;next_revision:=d.revision;
 elsif p_action='withdraw' then
  next_status:=case when m.status='blocked' then 'blocked' else 'withdrawn' end;
 elsif p_action='block' then next_status:='blocked';
 else
  if m.document_id is distinct from p_id or m.status is distinct from 'pending' or m.snapshot_revision is distinct from p_snapshot_revision
  then raise exception 'REVIEW_STALE' using errcode='40001';end if;
  if p_action='approve' then
   insert into public.studio_public_slug_registry_v1(slug_digest,document_id)
   values(sha256(convert_to(d.slug,'UTF8')),d.id) on conflict(slug_digest) do nothing;
   if not exists(select 1 from public.studio_public_slug_registry_v1
    where slug_digest=sha256(convert_to(d.slug,'UTF8')) and document_id=d.id)
   then raise exception 'SLUG_UNAVAILABLE' using errcode='23505';end if;
   next_status:='approved';next_snapshot:=m.snapshot;next_revision:=m.snapshot_revision;next_approved:=m.snapshot_revision;
  else next_status:='rejected';end if;
 end if;
 insert into public.studio_publication_reviews_v1(owner_id,document_id,status,snapshot_revision,approved_revision,snapshot,last_key,last_request)
 values(d.owner_id,d.id,next_status,next_revision,next_approved,next_snapshot,p_key,req)
 on conflict(owner_id) do update set document_id=excluded.document_id,status=excluded.status,
 snapshot_revision=excluded.snapshot_revision,approved_revision=excluded.approved_revision,snapshot=excluded.snapshot,
 last_key=excluded.last_key,last_request=excluded.last_request,updated_at=clock_timestamp();
 -- Bump the shared revision so prior draft saves cannot overwrite a transition.
 update public.studio_personal_drafts_v1 set revision=revision+1,last_key=p_key,last_request=req,updated_at=clock_timestamp()
 where id=d.id and revision=p_expected;
 if not found then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 return public.studio_publication_owner_v1(d.owner_id);
end $$;
revoke all on function public.studio_publication_change_v1(uuid,uuid,text,uuid,bigint,bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_publication_change_v1(uuid,uuid,text,uuid,bigint,bigint,boolean) to service_role;

-- Narrow public DTO, only an approved snapshot still tied to the live draft.
create function public.studio_publication_view_v1(p_slug text)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('source','studio_public_v1','slug',d.slug,'revision',m.snapshot_revision,
 'document',m.snapshot,'indexable',false)
 from public.studio_personal_drafts_v1 d join public.studio_publication_reviews_v1 m
 on m.owner_id=d.owner_id and m.document_id=d.id
 join public.studio_public_slug_registry_v1 r on r.slug_digest=sha256(convert_to(d.slug,'UTF8')) and r.document_id=d.id
 where d.slug=p_slug and m.status='approved' and m.snapshot_revision=m.approved_revision and m.snapshot is not null
$$;
revoke all on function public.studio_publication_view_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_publication_view_v1(text) to service_role;

create function public.studio_publication_queue_v1(p_actor uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active is true and a.admin_role='superadmin')
 then raise exception 'ADMIN_ACCESS_DENIED' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(q.item order by q.updated_at,q.owner_id),'[]'::jsonb) from (
  select m.updated_at,m.owner_id,jsonb_build_object('documentId',d.id,'slug',d.slug,'revision',d.revision,
   'snapshotRevision',m.snapshot_revision,'document',m.snapshot,'submittedAt',m.updated_at) item
  from public.studio_publication_reviews_v1 m join public.studio_personal_drafts_v1 d
   on d.id=m.document_id and d.owner_id=m.owner_id
  where m.status='pending' order by m.updated_at,m.owner_id limit 25
 ) q);
end $$;
revoke all on function public.studio_publication_queue_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_publication_queue_v1(uuid) to service_role;

do $backup$
declare reader text; fn regprocedure;
begin
 foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_roles where rolname=reader) then
   execute format('grant select on public.studio_publication_reviews_v1,public.studio_public_slug_registry_v1 to %I',reader);
   execute format('revoke insert,update,delete,truncate,references,trigger on public.studio_publication_reviews_v1,public.studio_public_slug_registry_v1 from %I',reader);
   for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
    ('studio_reject_retired_slug_v1','studio_review_before_draft_delete_v1','studio_publication_owner_v1','studio_publication_change_v1','studio_publication_view_v1','studio_publication_queue_v1')
   loop execute format('revoke execute on function %s from %I',fn,reader);end loop;
  end if;
 end loop;
end $backup$;
