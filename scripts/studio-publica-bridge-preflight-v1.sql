-- Does not enable sales. Refuse to change shared code if the deployment is
-- incomplete, currently active or already has a hosting payment history.
do $bridge$
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
 perform 1 from public.studio_publica_control_v1 where singleton and not workspace_enabled and not sales_enabled
  and not finance_ready and not recovery_enabled and recovery_checked_at is null for update;
 if not found or not exists(select 1 from pg_constraint where conrelid='public.studio_publica_control_v1'::regclass
   and conname='studio_publica_staged_v1' and convalidated)
 or exists(select 1 from public.studio_publica_bindings_v1)
 or exists(select 1 from public.studio_premium_offers_candidate_v1 where starts_with(product_key,'studio_publica_'))
 then raise exception 'PUBLICA_BRIDGE_REQUIRES_CLOSED_BASE';end if;
end $bridge$;
