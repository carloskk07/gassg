-- Incremental correction: serialize repeated issuance on the same reservation.
-- No new table, no payment calls, retain existing invoker and grants.
create or replace function public.studio_bundle_claim_pix_candidate_v1(p_reservation uuid,p_owner uuid,p_seller text,p_snapshot jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r record; claimed uuid; gross integer; expires timestamptz;
begin
 if p_reservation is null or p_owner is null or p_seller is null or p_seller !~ '^[0-9]{4,20}$'
 or p_snapshot is null then raise exception 'BUNDLE_CLAIM_INVALID'; end if;
 select id,snapshot,created_at into r from public.studio_bundle_intents_candidate_v1
 where id=p_reservation and owner_id=p_owner;
 if not found then raise exception 'BUNDLE_CLAIM_UNAVAILABLE'; end if;
 if r.snapshot is distinct from p_snapshot then raise exception 'BUNDLE_QUOTE_CHANGED'; end if;
 if r.snapshot->'passes' is distinct from 'true'::jsonb
 or r.snapshot->'chargeAllowed' is distinct from 'false'::jsonb
 or r.snapshot->'activationAuthorized' is distinct from 'false'::jsonb
 then raise exception 'BUNDLE_CLAIM_INVALID'; end if;
 if not exists(select 1 from public.studio_bundle_acceptance_candidate_v1 where reservation_id=p_reservation and snapshot=r.snapshot)
 then raise exception 'BUNDLE_ACCEPTANCE_REQUIRED'; end if;
 -- Serialize all issuance attempts for one reservation before reading the claim.
 -- Same transaction lock as binding, preparation, delivery and holds.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('studio-bundle:'||p_reservation::text,0));
 if exists(select 1 from public.studio_bundle_pix_claim_candidate_v1 where reservation_id=p_reservation)
 then return jsonb_build_object('kind','recover'); end if;
 expires:=r.created_at+interval '24 hours';
 if expires<=clock_timestamp()+interval '31 minutes' then return jsonb_build_object('kind','expired'); end if;
 gross:=(r.snapshot->>'total')::integer;
 insert into public.studio_bundle_pix_claim_candidate_v1(reservation_id,seller_id,gross_cents,reference,idempotency_key,expires_at)
 values(p_reservation,p_seller,gross,'tamao-studio-bundle-'||replace(p_reservation::text,'-',''),'studio-bundle-v1-'||p_reservation::text,expires)
 on conflict(reservation_id) do nothing returning reservation_id into claimed;
 if claimed is null then return jsonb_build_object('kind','recover'); end if;
 -- Deliberately no provider credentials, QR, or permission to POST.
 return jsonb_build_object('kind','claimed','reference','tamao-studio-bundle-'||replace(p_reservation::text,'-',''),'grossCents',gross,'expiresAt',expires);
end $$;
revoke all on function public.studio_bundle_claim_pix_candidate_v1(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.studio_bundle_claim_pix_candidate_v1(uuid,uuid,text,jsonb) to service_role;

