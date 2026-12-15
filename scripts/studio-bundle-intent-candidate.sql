-- Candidate only. Apply in a disposable PostgreSQL database, not production.
-- A quote reservation is not an order, receipt, grant, or payment authorization.
begin;
create table public.studio_bundle_intents_candidate_v1(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 request_id uuid not null,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 created_at timestamptz not null default clock_timestamp(),
 unique(owner_id,request_id)
);
alter table public.studio_bundle_intents_candidate_v1 enable row level security;
revoke all on public.studio_bundle_intents_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert on public.studio_bundle_intents_candidate_v1 to service_role;

create function public.studio_bundle_reserve_candidate_v1(p_owner uuid,p_request uuid,p_snapshot jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare existing_id uuid; existing_snapshot jsonb; n integer; subtotal bigint; total bigint; discount bigint; provider bigint;
begin
 if p_owner is null or p_request is null or p_snapshot is null or
    jsonb_typeof(p_snapshot) is distinct from 'object' or
    p_snapshot->>'currency' is distinct from 'BRL' or
    p_snapshot->'chargeAllowed' is distinct from 'false'::jsonb or
    p_snapshot->'activationAuthorized' is distinct from 'false'::jsonb or
    p_snapshot->'passes' is distinct from 'true'::jsonb or
    jsonb_typeof(p_snapshot->'lines') is distinct from 'array' then
   raise exception 'BUNDLE_INVALID_SNAPSHOT';
 end if;
 n:=jsonb_array_length(p_snapshot->'lines');
 if n<2 or n>20 or octet_length(p_snapshot::text)>65536 then raise exception 'BUNDLE_INVALID_SNAPSHOT'; end if;
 if exists(select 1 from jsonb_array_elements(p_snapshot->'lines') as e(line)
   where coalesce(line->>'key','') !~ '^studio_(micro|planner|suite)_[a-z0-9_]+$'
      or line->'passes' is distinct from 'true'::jsonb
      or coalesce(line->>'approvalSha256','') !~ '^[a-f0-9]{64}$'
      or coalesce(line->>'listCents','') !~ '^[0-9]{1,5}$'
      or coalesce(line->>'grossCents','') !~ '^[0-9]{1,5}$'
      or coalesce(line->>'discountCents','') !~ '^[0-9]{1,5}$'
      or coalesce(line->>'providerCents','') !~ '^[0-9]{1,5}$')
 then raise exception 'BUNDLE_INVALID_SNAPSHOT'; end if;
 if exists(select 1 from jsonb_array_elements(p_snapshot->'lines') as e(line)
   where (line->>'grossCents')::int<1 or (line->>'grossCents')::int+(line->>'discountCents')::int<>(line->>'listCents')::int or (line->>'providerCents')::int>(line->>'grossCents')::int)
 or (select count(distinct line->>'key') from jsonb_array_elements(p_snapshot->'lines') as e(line))<>n
 then raise exception 'BUNDLE_INVALID_SNAPSHOT'; end if;
 select sum((line->>'listCents')::int),sum((line->>'grossCents')::int),sum((line->>'discountCents')::int),sum((line->>'providerCents')::int)
 into subtotal,total,discount,provider from jsonb_array_elements(p_snapshot->'lines') as e(line);
 if p_snapshot->'subtotal' is distinct from to_jsonb(subtotal) or p_snapshot->'total' is distinct from to_jsonb(total)
 or p_snapshot->'discount' is distinct from to_jsonb(discount) or p_snapshot->'provider' is distinct from to_jsonb(provider)
 then raise exception 'BUNDLE_INVALID_SNAPSHOT'; end if;
 insert into public.studio_bundle_intents_candidate_v1(owner_id,request_id,snapshot)
 values(p_owner,p_request,p_snapshot) on conflict(owner_id,request_id) do nothing returning id into existing_id;
 if existing_id is not null then return existing_id; end if;
 select id,snapshot into existing_id,existing_snapshot from public.studio_bundle_intents_candidate_v1
 where owner_id=p_owner and request_id=p_request;
 if existing_id is null or existing_snapshot is distinct from p_snapshot then raise exception 'BUNDLE_REPLAY_CONFLICT'; end if;
 return existing_id;
end;
$$;
revoke all on function public.studio_bundle_reserve_candidate_v1(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_reserve_candidate_v1(uuid,uuid,jsonb) to service_role;
commit;
