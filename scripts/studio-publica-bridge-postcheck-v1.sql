do $closed$
declare plan text;
begin
 if public.studio_publica_ready_v1() or public.studio_publica_dispatch_tick_v1()
 or exists(select 1 from public.studio_publica_control_v1 where sales_enabled or recovery_enabled or finance_ready)
 then raise exception 'PUBLICA_BRIDGE_ENABLED';end if;
 foreach plan in array array['studio_publica_30','studio_publica_90','studio_publica_365'] loop
  if public.studio_publica_sale_ready_v1(plan) or public.studio_publica_offer_v1(plan) is not null
  or public.studio_sector_finance_product_candidate_v1(plan) then raise exception 'PUBLICA_UNEXPECTED_SALE';end if;
 end loop;
end $closed$;
