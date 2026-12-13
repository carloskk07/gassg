-- Companion to studio-money-consent-v1.sql. Owner transaction, sales closed.
-- Extend only exact SKUs in the existing ledger. No new account or payment route.
lock table public.studio_sector_intent_control_candidate_v1, public.studio_premium_controls_candidate_v1 in share mode;
lock table public.studio_premium_offers_candidate_v1, public.studio_sector_offer_approval_candidate_v1 in share row exclusive mode;
do $upgrade$
declare
 prices constant jsonb:='{
  "studio_micro_dividir_conta":290,
  "studio_micro_comparar_embalagens":290,
  "studio_micro_ajustar_receita":290,
  "studio_micro_regra_de_tres":290,
  "studio_micro_calcular_valor_hora":290,
  "studio_micro_calcular_ponto_equilibrio":290,
  "studio_micro_ratear_desconto":290,
  "studio_micro_contar_dias":290,
  "studio_micro_calcular_prazo":290,
  "studio_micro_somar_horas":290,
  "studio_micro_calcular_idade":290,
  "studio_micro_criar_contato_vcf":290,
  "studio_micro_criar_evento_ics":290,
  "studio_micro_extrair_paleta":290,
  "studio_micro_verificar_contraste":290,
  "studio_micro_gerar_link_utm":290,
  "studio_micro_remover_duplicados":290,
  "studio_micro_comparar_listas":290,
  "studio_micro_calcular_margem_lucro":290,
  "studio_micro_calcular_porcentagem":190,
  "studio_micro_calcular_quantidade_revestimento":290,
  "studio_micro_gerar_link_whatsapp":190,
  "studio_micro_organizar_lista_de_compras":190,
  "studio_micro_organizar_tarefas":290,
  "studio_micro_planejar_estudos":290,
  "studio_micro_gerenciar_despesas":290,
  "studio_micro_controlar_receitas":290,
  "studio_micro_registrar_vendas":390,
  "studio_micro_controlar_estoque":390,
  "studio_micro_controlar_contas":290,
  "studio_micro_calcular_churrasco":190,
  "studio_micro_calcular_combustivel":190,
  "studio_micro_calcular_consumo_energia_eletrica":290,
  "studio_micro_calcular_consumo_gas":190,
  "studio_micro_calcular_custo_por_quilometro":290,
  "studio_micro_contar_palavras":190,
  "studio_micro_converter_unidades":190,
  "studio_micro_gerar_listas":190,
  "studio_micro_organizar_texto":190,
  "studio_micro_gerenciar_clientes":390,
  "studio_micro_gerenciar_entregas":290,
  "studio_micro_planejar_orcamento_familiar":290,
  "studio_micro_registrar_despesas_veiculo":290,
  "studio_micro_planejar_viagem":290,
  "studio_micro_organizar_evento":390,
  "studio_micro_controlar_metas":190,
  "studio_micro_traduzir_texto":290,
  "studio_micro_trabalhos_pontuais":190,
  "studio_micro_contribuicoes_remuneradas":190,
  "studio_micro_prosperidade_coletiva":190
 }'::jsonb;
 products text;
 relation regclass;
 proc regprocedure;
 name_v text;
 expression_v text;
 source_v text;
 anchor_v text;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled and not delivery_enabled and not net_enabled and not realization_enabled and not pool_enabled)
 or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready and not delivery_ready and not recovery_ready)
 or not exists(select 1 from pg_constraint where conrelid='public.studio_sector_offer_approval_candidate_v1'::regclass and conname='studio_offer_terms_digest_matches' and convalidated)
 or exists(select 1 from public.studio_premium_offers_candidate_v1 where product_key like 'studio\_micro\_%' escape '\')
 then raise exception 'STUDIO_OFFLINE_NOT_CLOSED'; end if;
 select string_agg(quote_literal(key),',' order by key) into products from jsonb_each_text(prices);
 if (select count(*) from jsonb_each(prices))<>50 or
    exists(select 1 from jsonb_each_text(prices) p where p.key !~ '^studio_micro_[a-z0-9_]+$' or p.value not in ('190','290','390','490')
      or public.studio_sector_finance_product_candidate_v1(p.key))
 then raise exception 'STUDIO_OFFLINE_MAP_CONFLICT';end if;

 -- Preserve every original check. An offline product also has a fixed price and term.
 foreach relation in array array['public.studio_premium_offers_candidate_v1'::regclass,'public.studio_sector_offer_approval_candidate_v1'::regclass] loop
  select c.conname, pg_get_expr(c.conbin,c.conrelid) into strict name_v,expression_v
  from pg_constraint c join pg_class t on t.oid=c.conrelid
  where c.conrelid=relation and c.contype='c' and c.convalidated and c.conname=t.relname||'_product_key_check';
  if position('studio_planner_restaurante' in expression_v)=0 or position('studio_micro_' in expression_v)>0
  then raise exception 'STUDIO_OFFLINE_CONSTRAINT_CONFLICT';end if;
  execute format('alter table %s drop constraint %I, add constraint %I check ((%s) or (product_key in (%s) and duration_days=30 and price_cents=(%L::jsonb->>product_key)::integer))',
    relation,name_v,name_v,expression_v,products,prices::text);
 end loop;

 -- Keep the owner, ACLs, guards and all receipt/reversal logic of the installed functions.
 proc:='public.studio_sector_finance_product_candidate_v1(text)'::regprocedure;
 source_v:=pg_get_functiondef(proc);
 anchor_v:=$find$'studio_planner_personalizados']),false)$find$;
 if array_length(string_to_array(source_v,anchor_v),1) is distinct from 2 then raise exception 'STUDIO_OFFLINE_FINANCE_CONFLICT';end if;
 execute replace(source_v,anchor_v,$new$'studio_planner_personalizados',$new$||products||']),false)');
 anchor_v:=$find$(p_product ~ '^studio_planner_[a-z0-9_]+$' and p_files=1)$find$;
 foreach proc in array array[
  'studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)'::regprocedure,
  'studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)'::regprocedure
 ] loop
  source_v:=pg_get_functiondef(proc);
  if array_length(string_to_array(source_v,anchor_v),1) is distinct from 2 or position('studio_micro_' in source_v)>0
  then raise exception 'STUDIO_OFFLINE_COMMIT_CONFLICT';end if;
  execute replace(source_v,anchor_v,'('||anchor_v||' or (p_product in ('||products||') and p_files=1))');
 end loop;
 if exists(select 1 from jsonb_each_text(prices) p where not public.studio_sector_finance_product_candidate_v1(p.key))
 or public.studio_sector_finance_product_candidate_v1('studio_micro_unknown')
 or public.studio_sector_finance_product_candidate_v1('studio_campaign_restaurante')
 or has_function_privilege('authenticated','public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)','execute')
 or has_function_privilege('service_role','studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','execute')
 then raise exception 'STUDIO_OFFLINE_POSTCHECK';end if;
end $upgrade$;
