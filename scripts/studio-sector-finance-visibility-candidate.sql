-- Incremental candidate only. Preserve deployed worker and aggregate contracts,
-- widen only the reviewed product filter. No scheduler or policy activation.
do $sector_visibility$
declare f regprocedure; old_anchor text; new_anchor text; definition text;
begin
 if to_regprocedure('public.studio_sector_finance_product_candidate_v1(text)') is null then raise exception 'SECTOR_VISIBILITY_FINANCE_MISSING';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready) then raise exception 'SECTOR_VISIBILITY_GATE_OPEN';end if;
 foreach f in array array['public.studio_premium_reconcile_page_candidate_v1(text,uuid,integer)'::regprocedure,'public.studio_premium_admin_summary_candidate_v1(uuid,integer)'::regprocedure] loop
  old_anchor:=$old$f.product_key='studio_extra_projects'$old$;
  new_anchor:=$new$(f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))$new$;
  select pg_get_functiondef(f) into strict definition;
  if (length(definition)-length(replace(definition,old_anchor,'')))/length(old_anchor)<>1 or position(new_anchor in definition)>0 then raise exception 'SECTOR_VISIBILITY_BASELINE_CHANGED %',f;end if;
  if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'SECTOR_VISIBILITY_ACL %',f;end if;
  execute replace(definition,old_anchor,new_anchor);
  if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'SECTOR_VISIBILITY_POST_ACL %',f;end if;
 end loop;
end $sector_visibility$;
