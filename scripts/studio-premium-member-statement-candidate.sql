-- Candidate only: patch the CURRENT statement, preserving later unrelated
-- changes and its exact ordering/pagination. Abort on incompatible baseline.
do $studio_statement$
declare v_definition text;
 v_old_label text:=$label$when 'ads_fixed_campaign' then 'Publicidade por período'
     else 'Pacotes de revendas' end,$label$;
 v_new_label text:=$label$when 'ads_fixed_campaign' then 'Publicidade por período'
     when 'studio_premium' then 'Studio Premium · fundo coletivo'
     else 'Pacotes de revendas' end,$label$;
 v_anchor text:=$anchor$  union all
  -- Seasonal commission$anchor$;
 v_extra text:=$extra$  union all
  select 'studio-direct:'||a.order_id::text,'rede','network',
   'Comissão recorrente Studio Premium','Studio Premium · indicação direta',
   'Benefício de compra elegível individual, separado do fundo coletivo. Ainda sem resgate.',
   case a.state when 'reversed' then 'reversed' else 'pending' end,
   a.bonus_cents::bigint,a.bonus_cents::bigint*1000000,a.recorded_at,'BRL'
  from public.studio_premium_direct_awards_candidate_v1 a
  where a.inviter_id=p_user

$extra$;
begin
 select pg_get_functiondef('public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer)'::regprocedure) into strict v_definition;
 if (length(v_definition)-length(replace(v_definition,v_old_label,'')))/length(v_old_label)<>1
 or (length(v_definition)-length(replace(v_definition,v_anchor,'')))/length(v_anchor)<>1
 then raise exception 'STUDIO_STATEMENT_BASELINE_CHANGED';end if;
 execute replace(replace(v_definition,v_old_label,v_new_label),v_anchor,v_extra||v_anchor);
end $studio_statement$;
revoke all on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.network_member_benefit_statement_v1_1045(uuid,text,integer,integer) to service_role;
