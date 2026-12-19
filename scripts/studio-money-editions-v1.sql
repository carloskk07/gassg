-- Incremental extension after studio-money-extras-v1.sql. Owner transaction, sales closed.
-- Extend only exact SKUs in the existing ledger. No new account or payment route.
lock table public.studio_sector_intent_control_candidate_v1, public.studio_premium_controls_candidate_v1 in share mode;
lock table public.studio_premium_offers_candidate_v1, public.studio_sector_offer_approval_candidate_v1 in share row exclusive mode;
do $upgrade$
declare
 prices constant jsonb:='{
  "studio_micro_gerar_qr_code":190,
  "studio_micro_criar_cartao_digital":290,
  "studio_micro_criar_pagina":390,
  "studio_micro_calcular_desconto":190,
  "studio_micro_calcular_preco_venda":290,
  "studio_micro_comprimir_imagem":290,
  "studio_micro_converter_imagem":290,
  "studio_micro_converter_imagens_para_pdf":290,
  "studio_micro_cortar_imagem":290,
  "studio_micro_criar_carta_apresentacao":290,
  "studio_micro_criar_curriculo":390,
  "studio_micro_criar_proposta_comercial":390,
  "studio_micro_gerar_marca_dagua":290,
  "studio_micro_gerar_orcamento":390,
  "studio_micro_gerar_recibo":290,
  "studio_micro_gerar_senha":190,
  "studio_micro_redimensionar_imagem":290,
  "studio_micro_gerar_codigo_de_barras":290,
  "studio_micro_criar_calendario":290,
  "studio_micro_criar_formulario":390,
  "studio_micro_remover_fundo":290,
  "studio_micro_editar_fotografia":290,
  "studio_micro_criar_colagem":290,
  "studio_micro_melhorar_resolucao":290,
  "studio_micro_editar_imagens_em_lote":390,
  "studio_micro_comprimir_pdf":290,
  "studio_micro_unir_pdfs":290,
  "studio_micro_separar_pdf":290,
  "studio_micro_editar_documento":390,
  "studio_micro_criar_post":290,
  "studio_micro_criar_panfleto":390,
  "studio_micro_criar_cartao_de_visita":290,
  "studio_micro_criar_banner":290,
  "studio_micro_criar_convite":390,
  "studio_micro_criar_logotipo":390,
  "studio_micro_criar_etiquetas":290,
  "studio_micro_criar_certificado":390,
  "studio_micro_criar_anuncio":290,
  "studio_micro_planejar_conteudo":390,
  "studio_micro_criar_link_na_bio":290,
  "studio_micro_criar_vitrine":390,
  "studio_micro_criar_catalogo":390,
  "studio_micro_criar_cardapio":390,
  "studio_micro_criar_portfolio":390,
  "studio_micro_criar_pagina_evento":390,
  "studio_micro_criar_pagina_comercial":390,
  "studio_micro_criar_pagina_recomendacoes":290,
  "studio_micro_organizar_agenda":290,
  "studio_micro_emitir_ordem_servico":390,
  "studio_micro_controlar_fidelidade":290,
  "studio_micro_criar_pesquisa_satisfacao":290,
  "studio_micro_organizar_calendario_familiar":290,
  "studio_micro_assistente_escrita":290,
  "studio_micro_revisar_texto":190,
  "studio_micro_resumir_documento":190,
  "studio_micro_gerar_descricao_comercial":290,
  "studio_micro_criar_legenda":190,
  "studio_micro_assistente_atendimento":290,
  "studio_micro_assistente_planejamento":290,
  "studio_micro_gerar_imagem":390,
  "studio_micro_assistente_produtividade":290,
  "studio_micro_explorar_produtos_digitais":390,
  "studio_micro_baixar_modelos_documentos":390,
  "studio_micro_baixar_artes_digitais":390,
  "studio_micro_baixar_planilhas":490,
  "studio_micro_materiais_educativos":390,
  "studio_micro_servicos_remotos":290,
  "studio_micro_indicacoes_comerciais":290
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
 if (select count(*) from jsonb_each(prices))<>68 or
    exists(select 1 from jsonb_each_text(prices) p where p.key !~ '^studio_micro_[a-z0-9_]+$' or p.value not in ('190','290','390','490')
      or public.studio_sector_finance_product_candidate_v1(p.key))
 then raise exception 'STUDIO_OFFLINE_MAP_CONFLICT';end if;

 -- Preserve every original check. An offline product also has a fixed price and term.
 foreach relation in array array['public.studio_premium_offers_candidate_v1'::regclass,'public.studio_sector_offer_approval_candidate_v1'::regclass] loop
  select c.conname, pg_get_expr(c.conbin,c.conrelid) into strict name_v,expression_v
  from pg_constraint c join pg_class t on t.oid=c.conrelid
  where c.conrelid=relation and c.contype='c' and c.convalidated and c.conname=t.relname||'_product_key_check';
  if position('studio_planner_restaurante' in expression_v)=0 or position('studio_micro_dividir_conta' in expression_v)=0 or position('studio_micro_gerar_qr_code' in expression_v)>0
  then raise exception 'STUDIO_OFFLINE_CONSTRAINT_CONFLICT';end if;
  execute format('alter table %s drop constraint %I, add constraint %I check ((%s) or (product_key in (%s) and duration_days=30 and price_cents=(%L::jsonb->>product_key)::integer))',
    relation,name_v,name_v,expression_v,products,prices::text);
 end loop;

 -- Keep the owner, ACLs, guards and all receipt/reversal logic of the installed functions.
 proc:='public.studio_sector_finance_product_candidate_v1(text)'::regprocedure;
 source_v:=pg_get_functiondef(proc);
 anchor_v:=$find$'studio_micro_dividir_conta'$find$;
 if array_length(string_to_array(source_v,anchor_v),1) is distinct from 2 then raise exception 'STUDIO_OFFLINE_FINANCE_CONFLICT';end if;
 execute replace(source_v,anchor_v,anchor_v||','||products);
 foreach proc in array array[
  'studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)'::regprocedure,
  'studio_premium_intent_private.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)'::regprocedure
 ] loop
  source_v:=pg_get_functiondef(proc);
  if array_length(string_to_array(source_v,anchor_v),1) is distinct from 2 or position('studio_micro_gerar_qr_code' in source_v)>0
  then raise exception 'STUDIO_OFFLINE_COMMIT_CONFLICT';end if;
  execute replace(source_v,anchor_v,anchor_v||','||products);
 end loop;
 if exists(select 1 from jsonb_each_text(prices) p where not public.studio_sector_finance_product_candidate_v1(p.key))
 or not public.studio_sector_finance_product_candidate_v1('studio_micro_dividir_conta')
 or public.studio_sector_finance_product_candidate_v1('studio_micro_unknown')
 or public.studio_sector_finance_product_candidate_v1('studio_campaign_restaurante')
 or has_function_privilege('authenticated','public.studio_sector_package_recoverable_commit_candidate_v1(uuid,uuid,text,text,integer,jsonb)','execute')
 or has_function_privilege('service_role','studio_premium_intent_private.studio_sector_package_commit_candidate_v1(uuid,uuid,text,text,integer)','execute')
 then raise exception 'STUDIO_OFFLINE_POSTCHECK';end if;
end $upgrade$;
