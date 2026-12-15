-- Candidate only: atomic private delivery; gates are closed by default.
-- Apply after reservation, acceptance, claim and payment binding in disposable CI.
create table public.studio_bundle_delivery_control_candidate_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into public.studio_bundle_delivery_control_candidate_v1(singleton) values(true);
create table public.studio_bundle_delivery_candidate_v1(
 reservation_id uuid primary key references public.studio_bundle_payment_binding_candidate_v1(reservation_id) on delete restrict,
 index_text text not null check(length(index_text)<=65536),
 index_sha256 text not null check(index_sha256 ~ '^[a-f0-9]{64}$'),
 packages jsonb not null check(jsonb_typeof(packages)='array' and octet_length(packages::text)<=12000000),
 delivered_at timestamptz not null default clock_timestamp()
);
alter table public.studio_bundle_delivery_control_candidate_v1 enable row level security;
alter table public.studio_bundle_delivery_candidate_v1 enable row level security;
revoke all on public.studio_bundle_delivery_control_candidate_v1,public.studio_bundle_delivery_candidate_v1 from public,anon,authenticated,service_role;
-- Only the trusted server can execute. No direct payload writes or browser reads.
create function public.studio_bundle_delivery_candidate_commit_v1(p_reservation uuid,p_owner uuid,p_payment text,p_observed timestamptz,p_consent boolean,p_index text,p_sha text,p_packages jsonb)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare r record; d record; ix jsonb; item jsonb; line jsonb; m jsonb; f jsonb; encoded text; raw bytea; n integer; j integer; package_bytes integer; total_bytes integer:=0; audience text; mime text;
begin
 if p_consent is distinct from true or p_reservation is null or p_owner is null or p_payment is null or p_observed is null
 or p_observed>clock_timestamp() or p_observed<clock_timestamp()-interval '2 minutes'
 or p_index is null or length(p_index)>65536 or p_sha is null or p_sha !~ '^[a-f0-9]{64}$'
 or p_packages is null or jsonb_typeof(p_packages)<>'array' or octet_length(p_packages::text)>12000000 then return 'review';end if;
 perform 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled for share;
 if not found then return 'disabled';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-bundle:'||p_reservation::text,0));
 select i.snapshot,b.paid_at into r from public.studio_bundle_intents_candidate_v1 i
 join public.studio_bundle_acceptance_candidate_v1 a on a.reservation_id=i.id and a.snapshot=i.snapshot
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=i.id
 where i.id=p_reservation and i.owner_id=p_owner and b.provider_payment_id=p_payment;
 if not found or p_observed<r.paid_at or exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 where reservation_id=p_reservation) then return 'blocked';end if;
 if clock_timestamp()>=r.paid_at+interval '30 days' then return 'expired';end if;
 if encode(sha256(convert_to(p_index,'UTF8')),'hex')<>p_sha then return 'conflict';end if;
 begin ix:=p_index::jsonb;exception when others then return 'review';end;
 n:=jsonb_array_length(p_packages);
 if n<2 or n>20 or n<>jsonb_array_length(r.snapshot->'lines') or ix->>'schema' is distinct from 'studio_bundle_package_index_v1'
 or ix->>'reservationId' is distinct from p_reservation::text or ix->'totalCents' is distinct from r.snapshot->'total'
 or jsonb_typeof(ix->'packages') is distinct from 'array' or jsonb_array_length(ix->'packages')<>n then return 'review';end if;
 if (select count(distinct x->>'productKey') from jsonb_array_elements(p_packages) x)<>n then return 'review';end if;
 for j in 0..n-1 loop
  item:=p_packages->j;
  select x into line from jsonb_array_elements(r.snapshot->'lines') x where x->>'key'=item->>'productKey';
  if not found or item-'payload' is distinct from ix->'packages'->j or item->'offerId' is distinct from line->'offerId'
  or coalesce(item->>'offerId','') !~ '^[a-f0-9-]{36}$' or item->'approvalSha256' is distinct from line->'approvalSha256'
  or item->'grossCents' is distinct from line->'grossCents' or line->'durationDays' is distinct from '30'::jsonb
  or coalesce(item->>'sha256','') !~ '^[a-f0-9]{64}$' or coalesce(item->>'bytes','') !~ '^[1-9][0-9]{0,6}$' then return 'review';end if;
  if jsonb_typeof(item->'payload'->'manifest') is distinct from 'string' or length(item->'payload'->>'manifest')>8192 or jsonb_typeof(item->'payload'->'files') is distinct from 'array' then return 'review';end if;
  if encode(sha256(convert_to(item->'payload'->>'manifest','UTF8')),'hex')<>item->>'sha256' then return 'conflict';end if;
  begin m:=(item->'payload'->>'manifest')::jsonb;exception when others then return 'review';end;
  if m->>'schema' is distinct from 'studio_sector_server_package_v1' or m->>'version' is distinct from 'v1' or m->>'productKey' is distinct from item->>'productKey' or jsonb_typeof(m->'files') is distinct from 'array'
  or jsonb_array_length(m->'files')<>(case when item->>'productKey' like 'studio_suite_%' then 5 else 1 end)
  or item->'fileCount' is distinct from to_jsonb(jsonb_array_length(m->'files')) or jsonb_array_length(item->'payload'->'files')<>jsonb_array_length(m->'files') then return 'review';end if;
  package_bytes:=0;
  for k in 0..jsonb_array_length(m->'files')-1 loop
   f:=m->'files'->k;encoded:=item->'payload'->'files'->>k;
   audience:=case when jsonb_array_length(m->'files')=1 then 'operations' else (array['marketing','customer','internal','operations','guide'])[k+1] end;
   mime:=case when audience='guide' then 'text/html;charset=utf-8' else 'application/zip' end;
   if coalesce(f->>'name','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$' or f->>'audience' is distinct from audience or f->>'mime' is distinct from mime
   or coalesce(f->>'sha256','') !~ '^[a-f0-9]{64}$' or coalesce(f->>'bytes','') !~ '^[1-9][0-9]{0,6}$'
   or jsonb_typeof(item->'payload'->'files'->k) is distinct from 'string' or length(encoded)>1398104 or encoded !~ '^[A-Za-z0-9+/]+={0,2}$' then return 'review';end if;
   begin raw:=decode(encoded,'base64');exception when others then return 'review';end;
   if octet_length(raw)<>(f->>'bytes')::int or replace(encode(raw,'base64'),E'\n','')<>encoded or encode(sha256(raw),'hex')<>f->>'sha256' then return 'conflict';end if;
   package_bytes:=package_bytes+octet_length(raw);
   if package_bytes>1048576 then return 'review';end if;
  end loop;
  if package_bytes<>(item->>'bytes')::integer then return 'review';end if;
  total_bytes:=total_bytes+package_bytes;if total_bytes>8388608 then return 'review';end if;
 end loop;
 select * into d from public.studio_bundle_delivery_candidate_v1 where reservation_id=p_reservation;
 if found then
  if d.index_sha256=p_sha and d.index_text=p_index and d.packages=p_packages then return 'replayed';else return 'conflict';end if;
 end if;
 insert into public.studio_bundle_delivery_candidate_v1(reservation_id,index_text,index_sha256,packages) values(p_reservation,p_index,p_sha,p_packages);
 return 'delivered';
end $$;
revoke all on function public.studio_bundle_delivery_candidate_commit_v1(uuid,uuid,text,timestamptz,boolean,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_delivery_candidate_commit_v1(uuid,uuid,text,timestamptz,boolean,text,text,jsonb) to service_role;
-- A fresh exact provider check is required on EVERY read by the server adapter.
create function public.studio_bundle_delivery_candidate_recover_v1(p_reservation uuid,p_owner uuid,p_payment text,p_observed timestamptz,p_product text)
returns jsonb language sql volatile security definer set search_path=pg_catalog as $$
 select jsonb_build_object('sha256',x->>'sha256','payload',x->'payload')
 from public.studio_bundle_delivery_candidate_v1 d
 join public.studio_bundle_payment_binding_candidate_v1 b on b.reservation_id=d.reservation_id
 join public.studio_bundle_intents_candidate_v1 i on i.id=d.reservation_id
 cross join lateral jsonb_array_elements(d.packages) x
 where d.reservation_id=p_reservation and i.owner_id=p_owner and b.provider_payment_id=p_payment and x->>'productKey'=p_product
 and p_observed>=b.paid_at and p_observed<=clock_timestamp() and p_observed>=clock_timestamp()-interval '2 minutes'
 and b.paid_at+interval '30 days'>clock_timestamp()
 and not exists(select 1 from public.studio_bundle_payment_hold_candidate_v1 h where h.reservation_id=d.reservation_id)
 and exists(select 1 from public.studio_bundle_delivery_control_candidate_v1 where singleton and enabled);
$$;
revoke all on function public.studio_bundle_delivery_candidate_recover_v1(uuid,uuid,text,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_delivery_candidate_recover_v1(uuid,uuid,text,timestamptz,text) to service_role;
