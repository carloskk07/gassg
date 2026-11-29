-- STUDIO CANDIDATE ONLY: run inside a disposable transaction, not production.
-- One private document per existing Auth identity for the first release.
-- Only a trusted server may invoke these routines; it must verify the JWT
-- with Auth and pass the derived owner UUID, never an owner supplied by HTTP.
create table public.studio_personal_drafts_v1 (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null unique references auth.users(id) on delete cascade,
 slug text not null unique check (length(slug) between 4 and 48 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar')),
 revision bigint not null default 1 check (revision between 1 and 9007199254740991),
 draft jsonb not null check (jsonb_typeof(draft)='object' and octet_length(draft::text)<=50000),
 published_document jsonb check (published_document is null or (jsonb_typeof(published_document)='object' and octet_length(published_document::text)<=50000)),
 published_revision bigint,
 last_key uuid not null,
 last_request jsonb not null check (octet_length(last_request::text)<=51000),
 updated_at timestamptz not null default now(),
 constraint studio_draft_snapshot_pair check ((published_document is null)=(published_revision is null)),
 constraint studio_draft_snapshot_revision check (published_revision is null or (published_revision>=1 and published_revision<revision))
);
alter table public.studio_personal_drafts_v1 enable row level security;
revoke all on public.studio_personal_drafts_v1 from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.studio_personal_drafts_v1 to service_role;

create function public.studio_draft_owner_v1(p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('id',d.id,'slug',d.slug,'revision',d.revision,'draft',d.draft,
 'isPublished',d.published_document is not null,'publishedRevision',d.published_revision)
 from public.studio_personal_drafts_v1 d where d.owner_id=p_owner
$$;
revoke all on function public.studio_draft_owner_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_draft_owner_v1(uuid) to service_role;

create function public.studio_draft_write_v1(
 p_owner uuid,p_action text,p_key uuid,p_expected bigint,p_slug text,p_document jsonb,p_confirm boolean
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
 v_row public.studio_personal_drafts_v1%rowtype;
 v_request jsonb;
begin
 if p_owner is null or p_key is null or p_action is null or p_action not in ('create','save','publish','unpublish') then
  raise exception 'INVALID_REQUEST' using errcode='22023';
 end if;
 if p_action in ('create','save') then
  -- Full per-field validation must also run at the trusted Edge boundary.
  if p_document is null or jsonb_typeof(p_document)<>'object' or octet_length(p_document::text)>50000
   or p_document->'version' is distinct from '1'::jsonb
   or not coalesce(p_document->>'theme' in ('forest','midnight','sand','ocean'),false)
   or jsonb_typeof(p_document->'title') is distinct from 'string'
   or length(btrim(p_document->>'title')) not between 1 and 90
   or jsonb_typeof(p_document->'subtitle') is distinct from 'string'
   or length(p_document->>'subtitle')>180
   or jsonb_typeof(p_document->'blocks') is distinct from 'array'
  then raise exception 'INVALID_DOCUMENT' using errcode='22023';end if;
  if jsonb_array_length(p_document->'blocks')>8 then raise exception 'INVALID_DOCUMENT' using errcode='22023';end if;
 elsif p_document is not null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if p_action='create' then
  if p_expected is not null or p_slug is null or length(p_slug) not between 4 and 48 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
   or p_slug in ('admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar')
  then raise exception 'INVALID_SLUG' using errcode='22023';end if;
 elsif p_slug is not null or p_expected is null or p_expected not between 1 and 9007199254740990 then
  raise exception 'INVALID_REVISION' using errcode='22023';
 end if;
 if p_action='publish' and p_confirm is distinct from true then raise exception 'PUBLIC_CONFIRMATION_REQUIRED' using errcode='22023';end if;
 v_request:=jsonb_build_object('action',p_action,'expected',p_expected,'slug',p_slug,'document',p_document,'confirm',p_confirm);
 if p_action='create' then
  insert into public.studio_personal_drafts_v1(owner_id,slug,draft,last_key,last_request)
   values(p_owner,p_slug,p_document,p_key,v_request) on conflict do nothing;
 end if;
 select * into v_row from public.studio_personal_drafts_v1 where owner_id=p_owner for update;
 if not found then
  if p_action='create' then raise exception 'SLUG_UNAVAILABLE' using errcode='23505';end if;
  raise exception 'NOT_FOUND' using errcode='P0002';
 end if;
 if v_row.last_key=p_key then
  if v_row.last_request is distinct from v_request then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='22023';end if;
  return public.studio_draft_owner_v1(p_owner);
 end if;
 if p_action='create' then raise exception 'DRAFT_ALREADY_EXISTS' using errcode='23505';end if;
 if v_row.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 update public.studio_personal_drafts_v1 set
  revision=revision+1,
  draft=case when p_action='save' then p_document else draft end,
  published_document=case when p_action='publish' then draft when p_action='unpublish' then null else published_document end,
  published_revision=case when p_action='publish' then revision when p_action='unpublish' then null else published_revision end,
  last_key=p_key,last_request=v_request,updated_at=clock_timestamp()
 where owner_id=p_owner and revision=p_expected;
 if not found then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 return public.studio_draft_owner_v1(p_owner);
end
$$;
revoke all on function public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean) to service_role;
-- No anonymous read or public route in this candidate. Publication is only
-- a snapshot operation; rendering/moderation/withdrawal must pass later gates.

-- Private release: a stale request must never mutate a replacement document.
create function public.studio_draft_change_v1(p_owner uuid,p_id uuid,p_action text,p_key uuid,p_expected bigint,p_document jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare v_row public.studio_personal_drafts_v1%rowtype;
begin
 if p_owner is null or p_id is null or p_key is null or p_expected is null
 or p_expected not between 1 and 9007199254740990 or p_action is null or p_action not in ('save','delete')
 then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 select * into v_row from public.studio_personal_drafts_v1 where owner_id=p_owner for update;
 if not found then
  if p_action='delete' and p_document is null then return null;end if;
  raise exception 'NOT_FOUND' using errcode='P0002';
 end if;
 if v_row.id<>p_id then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 if p_action='save' then
  return public.studio_draft_write_v1(p_owner,'save',p_key,p_expected,null,p_document,null);
 end if;
 if p_document is not null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 if v_row.revision<>p_expected then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 if v_row.published_document is not null then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 delete from public.studio_personal_drafts_v1 where owner_id=p_owner and id=p_id and revision=p_expected;
 if not found then raise exception 'REVISION_CONFLICT' using errcode='40001';end if;
 return null;
end
$$;
revoke all on function public.studio_draft_change_v1(uuid,uuid,text,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_draft_change_v1(uuid,uuid,text,uuid,bigint,jsonb) to service_role;
-- Both deployed backup readers already have BYPASSRLS. Do not create
-- roles, policies referencing environment-specific roles, or new BYPASSRLS.
-- Role-independent policies/catalog remain restorable with --no-owner --no-acl.
do $backup$
declare reader text;
begin
 foreach reader in array array['tamao_backup','supabase_read_only_user'] loop
  if exists(select 1 from pg_catalog.pg_roles where rolname=reader) then
   execute format('grant select on public.studio_personal_drafts_v1 to %I',reader);
   execute format('revoke insert,update,delete,truncate,references,trigger on public.studio_personal_drafts_v1 from %I',reader);
   execute format('revoke execute on function public.studio_draft_owner_v1(uuid) from %I',reader);
   execute format('revoke execute on function public.studio_draft_write_v1(uuid,text,uuid,bigint,text,jsonb,boolean) from %I',reader);
   execute format('revoke execute on function public.studio_draft_change_v1(uuid,uuid,text,uuid,bigint,jsonb) from %I',reader);
  end if;
 end loop;
end
$backup$;
