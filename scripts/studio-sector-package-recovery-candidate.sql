-- Future candidate only. Apply in disposable CI AFTER the closed delivery package.
-- Keep actual bytes in the existing proof row, no external storage or new ledger.
-- This initial scope is capped at 1 MiB/order; retention and deletion policy
-- must be approved before any paid use. No new gate is opened by this script.
alter table public.studio_sector_package_delivery_candidate_v1 add column recovery_payload jsonb check(recovery_payload is null or octet_length(recovery_payload::text)<=1420000);
alter table public.studio_sector_intent_control_candidate_v1 add column recovery_ready boolean not null default false;
-- Old digest-only public/private call paths are no longer executable by the service.
revoke execute on function public.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) from service_role;
revoke execute on function studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer) from service_role;
create function studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(
 p_order uuid,p_owner uuid,p_product text,p_sha text,p_files integer,p_payload jsonb
) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare m jsonb; f jsonb; encoded text; raw bytea; total integer:=0; i integer; expected_audience text; expected_mime text; result text; prior jsonb;
begin
 if p_order is null or p_owner is null or p_product is null or p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or p_files is null or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1420000 then return 'unavailable';end if;
 if not (p_payload ?& array['manifest','files']) or (select count(*) from jsonb_object_keys(p_payload))<>2 or jsonb_typeof(p_payload->'manifest')<>'string' or jsonb_typeof(p_payload->'files')<>'array' or length(p_payload->>'manifest')>8192 then return 'unavailable';end if;
 if not ((p_product ~ '^studio_suite_[a-z0-9_]+$' and p_files=5) or (p_product ~ '^studio_planner_[a-z0-9_]+$' and p_files=1)) or jsonb_array_length(p_payload->'files')<>p_files then return 'unavailable';end if;
 if encode(sha256(convert_to(p_payload->>'manifest','UTF8')),'hex')<>p_sha then return 'conflict';end if;
 begin m:=(p_payload->>'manifest')::jsonb;exception when invalid_text_representation then return 'unavailable';end;
 if jsonb_typeof(m)<>'object' or not (m ?& array['schema','productKey','version','files']) or (select count(*) from jsonb_object_keys(m))<>4 or m->>'schema' is distinct from 'studio_sector_server_package_v1' or m->>'productKey' is distinct from p_product or m->>'version' is distinct from 'v1' or jsonb_typeof(m->'files')<>'array' then return 'unavailable';end if;
 if jsonb_array_length(m->'files')<>p_files then return 'unavailable';end if;
 if (select count(distinct lower(x->>'name')) from jsonb_array_elements(m->'files') x)<>p_files then return 'unavailable';end if;
 for i in 0..p_files-1 loop
  f:=m->'files'->i;encoded:=p_payload->'files'->>i;
  expected_audience:=case when p_files=1 then 'operations' else (array['marketing','customer','internal','operations','guide'])[i+1] end;
  expected_mime:=case when expected_audience='guide' then 'text/html;charset=utf-8' else 'application/zip' end;
  if jsonb_typeof(f)<>'object' or not (f ?& array['name','audience','bytes','mime','sha256']) or (select count(*) from jsonb_object_keys(f))<>5 or coalesce(f->>'name','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$' or f->>'audience' is distinct from expected_audience or f->>'mime' is distinct from expected_mime or coalesce(f->>'sha256','') !~ '^[a-f0-9]{64}$' or coalesce(f->>'bytes','') !~ '^[1-9][0-9]{0,6}$' or jsonb_typeof(f->'bytes')<>'number' or jsonb_typeof(p_payload->'files'->i)<>'string' or encoded is null or length(encoded)>1398104 or encoded !~ '^[A-Za-z0-9+/]+={0,2}$' then return 'unavailable';end if;
  begin raw:=decode(encoded,'base64');exception when others then return 'unavailable';end;
  if octet_length(raw)<>(f->>'bytes')::integer or replace(encode(raw,'base64'),E'\n','')<>encoded or encode(sha256(raw),'hex')<>f->>'sha256' then return 'conflict';end if;
  total:=total+octet_length(raw);if total>1048576 then return 'unavailable';end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and recovery_ready) then return 'disabled';end if;
 -- Existing private writer checks owner, receipt, approval, grant and replay.
 -- Both proof and bytes commit or roll back together.
 result:=studio_premium_intent_private.studio_sector_package_commit_candidate_v1(p_order,p_owner,p_product,p_sha,p_files);
 if result not in ('delivered','replayed') then return result;end if;
 select recovery_payload into prior from public.studio_sector_package_delivery_candidate_v1 where order_id=p_order;
 if result='replayed' and prior is distinct from p_payload then return 'conflict';end if;
 if result='delivered' then
  update public.studio_sector_package_delivery_candidate_v1 set recovery_payload=p_payload where order_id=p_order and recovery_payload is null;
  if not found then raise exception 'SECTOR_RECOVERY_COMMIT_FAILED';end if;
 end if;
 return result;
end $$;
revoke all on function studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb) to service_role;
create function public.studio_sector_package_recoverable_commit_candidate_v1(p_order uuid,p_owner uuid,p_product text,p_sha text,p_files integer,p_payload jsonb)
returns text language sql volatile security invoker set search_path=pg_catalog as $$
 select studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(p_order,p_owner,p_product,p_sha,p_files,p_payload)
$$;
revoke all on function public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb) to service_role;
-- Read exact original files while the paid entitlement is valid. No payment
-- creation, price selection, new grant or mutable browser metadata.
create function public.studio_sector_package_recover_candidate_v1(p_order uuid,p_owner uuid,p_product text)
returns jsonb language sql volatile security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('sha256',d.manifest_sha256,'payload',d.recovery_payload)
 from public.studio_sector_package_delivery_candidate_v1 d
 join public.studio_premium_orders_candidate_v1 o on o.id=d.order_id
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id and r.provider_payment_id=d.provider_payment_id
 join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id and g.provider_payment_id=d.provider_payment_id
 where o.id=p_order and o.owner_id=p_owner and f.product_key=p_product and d.product_key=p_product and d.recovery_payload is not null
 and r.state='confirmed' and r.reversed_cents=0 and g.state='active' and g.reversed_cents=0 and g.delivered_at<=clock_timestamp() and g.expires_at>clock_timestamp()
 and exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and recovery_ready)
$$;
revoke all on function public.studio_sector_package_recover_candidate_v1(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.studio_sector_package_recover_candidate_v1(uuid,uuid,text) to service_role;
