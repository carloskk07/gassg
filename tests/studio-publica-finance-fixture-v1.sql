\set ON_ERROR_STOP on
-- Disposable databases only. The stage starts before the first Publica DDL.
-- Reset the synthetic rows before restoring the exact pre-extension allowlists.
do $$ begin
 if current_database() not in ('publica_ci','publica_stage') or to_regclass('public.publica_fixture_finance') is null then
  raise exception 'ISOLATED_PUBLICA_FIXTURE_REQUIRED';
 end if;
 if current_database()='publica_ci' then
  truncate public.studio_premium_orders_candidate_v1, public.studio_premium_offers_candidate_v1, public.studio_publica_pages_v1 cascade;
  update public.studio_publica_control_v1 set workspace_enabled=false,sales_enabled=false,finance_ready=false;
 elsif to_regclass('public.studio_publica_pages_v1') is not null then
  raise exception 'PUBLICA_STAGE_NOT_CLEAN';
 end if;
end $$;
alter table public.studio_premium_orders_candidate_v1 alter column created_at set default clock_timestamp();
alter table auth.users add column phone_confirmed_at timestamptz;
create table public.network_fee_package_awards_v1_1030(
 kind text not null,
 source_id uuid not null,
 user_id uuid not null,
 equal_microcents int8 not null,
 inviter_microcents int8 default 0 not null,
 created_at timestamptz default clock_timestamp() not null,
 primary key(kind,source_id,user_id)
);
create table public.network_fee_package_sources_v1_1030(
 kind text not null,
 source_id uuid not null,
 buyer_user_id uuid,
 merchant_id uuid,
 credit_entry_id uuid,
 gross_cents int8 not null,
 net_cents int8 not null,
 fee_credit_cents int8 not null,
 pool_microcents int8 not null,
 attributed_at timestamptz not null,
 closed_at timestamptz not null,
 receipt_reference text not null,
 state text default 'pending'::text not null,
 referrer_user_id uuid,
 recorded_at timestamptz default clock_timestamp() not null,
 matured_at timestamptz,
 reversed_at timestamptz,
 ads_reviewed_at timestamptz,
 ads_hold_reason text,
 primary key(kind,source_id)
);
create table public.network_member_visits_v1_1030(
 user_id uuid not null,
 visit_hour timestamptz not null,
 last_visit_at timestamptz not null,
 portal text not null,
 primary key(user_id,visit_hour,portal)
);
create table public.network_module_invite_bindings_v1_1041(
 referred_user_id uuid not null,
 inviter_user_id uuid not null,
 inviter_kind text not null,
 inviter_merchant_id uuid,
 referral_code text not null,
 bound_at timestamptz default clock_timestamp() not null,
 primary key(referred_user_id)
);
create table public.referrals(
 referred_user_id uuid not null,
 referrer_user_id uuid not null,
 referral_code text not null,
 qualified_order_id uuid,
 created_at timestamptz default now() not null,
 primary key(referred_user_id)
);
create table public.studio_premium_attribution_candidate_v1(
 order_id uuid not null,
 buyer_id uuid not null,
 inviter_id uuid,
 state text not null,
 captured_at timestamptz default clock_timestamp() not null,
 primary key(order_id)
);
create table public.studio_premium_direct_awards_candidate_v1(
 order_id uuid not null,
 buyer_id uuid not null,
 inviter_id uuid not null,
 realized_net_cents int4 not null,
 inviter_bps int4 not null,
 bonus_cents int4 not null,
 proof_reference text not null,
 terms_reference text not null,
 recorded_at timestamptz default clock_timestamp() not null,
 maturity_at timestamptz not null,
 state text default 'pending'::text not null,
 reversed_at timestamptz,
 primary key(order_id)
);
create table public.studio_premium_events_candidate_v1(
 event_id text not null,
 order_id uuid not null,
 action text not null,
 provider_payment_id text not null,
 amount_cents int4 not null,
 created_at timestamptz default clock_timestamp() not null,
 primary key(event_id)
);
create table public.studio_premium_net_candidate_v1(
 order_id uuid not null,
 seller_id text not null,
 provider_payment_id text not null,
 external_reference text not null,
 gross_cents int4 not null,
 net_cents int4 not null,
 release_at timestamptz not null,
 report_sha256 text not null,
 evidence_reference text not null,
 recorded_at timestamptz default clock_timestamp() not null,
 primary key(order_id)
);
create table public.studio_premium_net_review_candidate_v1(
 order_id uuid not null,
 recorded_at timestamptz default clock_timestamp() not null,
 primary key(order_id)
);
create table public.studio_premium_pool_policy_snapshot_candidate_v1(
 order_id uuid not null,
 terms_reference text not null,
 effective_after timestamptz not null,
 terms_approved_at timestamptz not null,
 maturity_days int4 not null,
 closed_at timestamptz not null,
 recorded_at timestamptz default clock_timestamp() not null,
 maturity_at timestamptz not null,
 primary key(order_id)
);
create table public.studio_premium_realization_candidate_v1(
 order_id uuid not null,
 realized_net_cents int4 not null,
 service_completed_at timestamptz not null,
 realized_at timestamptz default clock_timestamp() not null,
 primary key(order_id)
);
create table public.studio_sector_package_delivery_candidate_v1(
 order_id uuid not null,
 product_key text not null,
 provider_payment_id text not null,
 manifest_sha256 text not null,
 file_count int4 not null,
 completed_at timestamptz default clock_timestamp() not null,
 recovery_payload jsonb,
 primary key(order_id)
);
alter table public.studio_premium_controls_candidate_v1 add column pool_effective_after timestamptz,add column pool_terms_approved_at timestamptz,add column pool_terms_reference text;
alter table public.studio_premium_direct_policy_candidate_v1 add column effective_after timestamptz,add column terms_reference text,add column terms_approved_at timestamptz;
alter table public.studio_premium_grants_candidate_v1 add column delivered_at timestamptz,add column expires_at timestamptz;
alter table public.studio_premium_offers_candidate_v1 add constraint studio_premium_offers_candidate_v1_product_key_check CHECK (((product_key = ANY (ARRAY['studio_extra_projects'::text, 'studio_advanced_design'::text, 'studio_page_insights'::text, 'studio_suite_restaurante'::text, 'studio_planner_restaurante'::text, 'studio_campaign_restaurante'::text, 'studio_suite_confeitaria'::text, 'studio_planner_confeitaria'::text, 'studio_campaign_confeitaria'::text, 'studio_suite_barbearia'::text, 'studio_planner_barbearia'::text, 'studio_campaign_barbearia'::text, 'studio_suite_laboratorio_protese'::text, 'studio_planner_laboratorio_protese'::text, 'studio_campaign_laboratorio_protese'::text, 'studio_suite_oficina'::text, 'studio_planner_oficina'::text, 'studio_campaign_oficina'::text, 'studio_suite_comercio'::text, 'studio_planner_comercio'::text, 'studio_campaign_comercio'::text, 'studio_suite_eventos'::text, 'studio_planner_eventos'::text, 'studio_campaign_eventos'::text, 'studio_suite_fotografia'::text, 'studio_planner_fotografia'::text, 'studio_campaign_fotografia'::text, 'studio_suite_artesanato'::text, 'studio_planner_artesanato'::text, 'studio_campaign_artesanato'::text, 'studio_suite_jardinagem'::text, 'studio_planner_jardinagem'::text, 'studio_campaign_jardinagem'::text, 'studio_suite_limpeza'::text, 'studio_planner_limpeza'::text, 'studio_campaign_limpeza'::text, 'studio_suite_reforma'::text, 'studio_planner_reforma'::text, 'studio_campaign_reforma'::text, 'studio_suite_educacao'::text, 'studio_planner_educacao'::text, 'studio_campaign_educacao'::text, 'studio_suite_rural'::text, 'studio_planner_rural'::text, 'studio_campaign_rural'::text, 'studio_suite_loja_online'::text, 'studio_planner_loja_online'::text, 'studio_campaign_loja_online'::text, 'studio_suite_assistencia'::text, 'studio_planner_assistencia'::text, 'studio_campaign_assistencia'::text, 'studio_suite_grafica'::text, 'studio_planner_grafica'::text, 'studio_campaign_grafica'::text, 'studio_suite_estetica_auto'::text, 'studio_planner_estetica_auto'::text, 'studio_campaign_estetica_auto'::text, 'studio_suite_entregas'::text, 'studio_planner_entregas'::text, 'studio_campaign_entregas'::text, 'studio_suite_freelancer'::text, 'studio_planner_freelancer'::text, 'studio_campaign_freelancer'::text, 'studio_suite_padaria'::text, 'studio_planner_padaria'::text, 'studio_campaign_padaria'::text, 'studio_suite_pizzaria'::text, 'studio_planner_pizzaria'::text, 'studio_campaign_pizzaria'::text, 'studio_suite_lancheria'::text, 'studio_planner_lancheria'::text, 'studio_campaign_lancheria'::text, 'studio_suite_sorveteria'::text, 'studio_planner_sorveteria'::text, 'studio_campaign_sorveteria'::text, 'studio_suite_floricultura'::text, 'studio_planner_floricultura'::text, 'studio_campaign_floricultura'::text, 'studio_suite_petshop'::text, 'studio_planner_petshop'::text, 'studio_campaign_petshop'::text, 'studio_suite_banho_tosa'::text, 'studio_planner_banho_tosa'::text, 'studio_campaign_banho_tosa'::text, 'studio_suite_salao_beleza'::text, 'studio_planner_salao_beleza'::text, 'studio_campaign_salao_beleza'::text, 'studio_suite_manicure'::text, 'studio_planner_manicure'::text, 'studio_campaign_manicure'::text, 'studio_suite_costura'::text, 'studio_planner_costura'::text, 'studio_campaign_costura'::text, 'studio_suite_marcenaria'::text, 'studio_planner_marcenaria'::text, 'studio_campaign_marcenaria'::text, 'studio_suite_serralheria'::text, 'studio_planner_serralheria'::text, 'studio_campaign_serralheria'::text, 'studio_suite_eletricista'::text, 'studio_planner_eletricista'::text, 'studio_campaign_eletricista'::text, 'studio_suite_encanador'::text, 'studio_planner_encanador'::text, 'studio_campaign_encanador'::text, 'studio_suite_pintor'::text, 'studio_planner_pintor'::text, 'studio_campaign_pintor'::text, 'studio_suite_vidracaria'::text, 'studio_planner_vidracaria'::text, 'studio_campaign_vidracaria'::text, 'studio_suite_hotelaria'::text, 'studio_planner_hotelaria'::text, 'studio_campaign_hotelaria'::text, 'studio_suite_turismo'::text, 'studio_planner_turismo'::text, 'studio_campaign_turismo'::text, 'studio_suite_locacao'::text, 'studio_planner_locacao'::text, 'studio_campaign_locacao'::text, 'studio_suite_transportadora'::text, 'studio_planner_transportadora'::text, 'studio_campaign_transportadora'::text, 'studio_suite_mudancas'::text, 'studio_planner_mudancas'::text, 'studio_campaign_mudancas'::text, 'studio_suite_estacionamento'::text, 'studio_planner_estacionamento'::text, 'studio_campaign_estacionamento'::text, 'studio_suite_lavanderia'::text, 'studio_planner_lavanderia'::text, 'studio_campaign_lavanderia'::text, 'studio_suite_papelaria'::text, 'studio_planner_papelaria'::text, 'studio_campaign_papelaria'::text, 'studio_suite_produtor_conteudo'::text, 'studio_planner_produtor_conteudo'::text, 'studio_campaign_produtor_conteudo'::text, 'studio_suite_marketing'::text, 'studio_planner_marketing'::text, 'studio_campaign_marketing'::text, 'studio_suite_associacao'::text, 'studio_planner_associacao'::text, 'studio_campaign_associacao'::text, 'studio_suite_feirante'::text, 'studio_planner_feirante'::text, 'studio_campaign_feirante'::text, 'studio_suite_reparos_celular'::text, 'studio_planner_reparos_celular'::text, 'studio_campaign_reparos_celular'::text, 'studio_suite_personalizados'::text, 'studio_planner_personalizados'::text, 'studio_campaign_personalizados'::text])) OR ((product_key = ANY (ARRAY['studio_micro_ajustar_receita'::text, 'studio_micro_calcular_churrasco'::text, 'studio_micro_calcular_combustivel'::text, 'studio_micro_calcular_consumo_energia_eletrica'::text, 'studio_micro_calcular_consumo_gas'::text, 'studio_micro_calcular_custo_por_quilometro'::text, 'studio_micro_calcular_idade'::text, 'studio_micro_calcular_margem_lucro'::text, 'studio_micro_calcular_ponto_equilibrio'::text, 'studio_micro_calcular_porcentagem'::text, 'studio_micro_calcular_prazo'::text, 'studio_micro_calcular_quantidade_revestimento'::text, 'studio_micro_calcular_valor_hora'::text, 'studio_micro_comparar_embalagens'::text, 'studio_micro_comparar_listas'::text, 'studio_micro_contar_dias'::text, 'studio_micro_contar_palavras'::text, 'studio_micro_contribuicoes_remuneradas'::text, 'studio_micro_controlar_contas'::text, 'studio_micro_controlar_estoque'::text, 'studio_micro_controlar_metas'::text, 'studio_micro_controlar_receitas'::text, 'studio_micro_converter_unidades'::text, 'studio_micro_criar_contato_vcf'::text, 'studio_micro_criar_evento_ics'::text, 'studio_micro_dividir_conta'::text, 'studio_micro_extrair_paleta'::text, 'studio_micro_gerar_link_utm'::text, 'studio_micro_gerar_link_whatsapp'::text, 'studio_micro_gerar_listas'::text, 'studio_micro_gerenciar_clientes'::text, 'studio_micro_gerenciar_despesas'::text, 'studio_micro_gerenciar_entregas'::text, 'studio_micro_organizar_evento'::text, 'studio_micro_organizar_lista_de_compras'::text, 'studio_micro_organizar_tarefas'::text, 'studio_micro_organizar_texto'::text, 'studio_micro_planejar_estudos'::text, 'studio_micro_planejar_orcamento_familiar'::text, 'studio_micro_planejar_viagem'::text, 'studio_micro_prosperidade_coletiva'::text, 'studio_micro_ratear_desconto'::text, 'studio_micro_registrar_despesas_veiculo'::text, 'studio_micro_registrar_vendas'::text, 'studio_micro_regra_de_tres'::text, 'studio_micro_remover_duplicados'::text, 'studio_micro_somar_horas'::text, 'studio_micro_trabalhos_pontuais'::text, 'studio_micro_traduzir_texto'::text, 'studio_micro_verificar_contraste'::text])) AND (duration_days = 30) AND (price_cents = (('{"studio_micro_contar_dias": 290, "studio_micro_somar_horas": 290, "studio_micro_gerar_listas": 190, "studio_micro_dividir_conta": 290, "studio_micro_regra_de_tres": 290, "studio_micro_calcular_idade": 290, "studio_micro_calcular_prazo": 290, "studio_micro_extrair_paleta": 290, "studio_micro_gerar_link_utm": 290, "studio_micro_traduzir_texto": 290, "studio_micro_ajustar_receita": 290, "studio_micro_comparar_listas": 290, "studio_micro_contar_palavras": 190, "studio_micro_controlar_metas": 190, "studio_micro_organizar_texto": 190, "studio_micro_planejar_viagem": 290, "studio_micro_ratear_desconto": 290, "studio_micro_controlar_contas": 290, "studio_micro_criar_evento_ics": 290, "studio_micro_organizar_evento": 390, "studio_micro_planejar_estudos": 290, "studio_micro_registrar_vendas": 390, "studio_micro_controlar_estoque": 390, "studio_micro_criar_contato_vcf": 290, "studio_micro_organizar_tarefas": 290, "studio_micro_calcular_churrasco": 190, "studio_micro_controlar_receitas": 290, "studio_micro_converter_unidades": 190, "studio_micro_gerenciar_clientes": 390, "studio_micro_gerenciar_despesas": 290, "studio_micro_gerenciar_entregas": 290, "studio_micro_remover_duplicados": 290, "studio_micro_trabalhos_pontuais": 190, "studio_micro_calcular_valor_hora": 290, "studio_micro_comparar_embalagens": 290, "studio_micro_gerar_link_whatsapp": 190, "studio_micro_verificar_contraste": 290, "studio_micro_calcular_combustivel": 190, "studio_micro_calcular_consumo_gas": 190, "studio_micro_calcular_porcentagem": 190, "studio_micro_calcular_margem_lucro": 290, "studio_micro_prosperidade_coletiva": 190, "studio_micro_calcular_ponto_equilibrio": 290, "studio_micro_contribuicoes_remuneradas": 190, "studio_micro_organizar_lista_de_compras": 190, "studio_micro_registrar_despesas_veiculo": 290, "studio_micro_planejar_orcamento_familiar": 290, "studio_micro_calcular_custo_por_quilometro": 290, "studio_micro_calcular_quantidade_revestimento": 290, "studio_micro_calcular_consumo_energia_eletrica": 290}'::jsonb ->> product_key))::integer)) OR ((product_key = ANY (ARRAY['studio_micro_assistente_atendimento'::text, 'studio_micro_assistente_escrita'::text, 'studio_micro_assistente_planejamento'::text, 'studio_micro_assistente_produtividade'::text, 'studio_micro_baixar_artes_digitais'::text, 'studio_micro_baixar_modelos_documentos'::text, 'studio_micro_baixar_planilhas'::text, 'studio_micro_calcular_desconto'::text, 'studio_micro_calcular_preco_venda'::text, 'studio_micro_comprimir_imagem'::text, 'studio_micro_comprimir_pdf'::text, 'studio_micro_controlar_fidelidade'::text, 'studio_micro_converter_imagem'::text, 'studio_micro_converter_imagens_para_pdf'::text, 'studio_micro_cortar_imagem'::text, 'studio_micro_criar_anuncio'::text, 'studio_micro_criar_banner'::text, 'studio_micro_criar_calendario'::text, 'studio_micro_criar_cardapio'::text, 'studio_micro_criar_carta_apresentacao'::text, 'studio_micro_criar_cartao_de_visita'::text, 'studio_micro_criar_cartao_digital'::text, 'studio_micro_criar_catalogo'::text, 'studio_micro_criar_certificado'::text, 'studio_micro_criar_colagem'::text, 'studio_micro_criar_convite'::text, 'studio_micro_criar_curriculo'::text, 'studio_micro_criar_etiquetas'::text, 'studio_micro_criar_formulario'::text, 'studio_micro_criar_legenda'::text, 'studio_micro_criar_link_na_bio'::text, 'studio_micro_criar_logotipo'::text, 'studio_micro_criar_pagina'::text, 'studio_micro_criar_pagina_comercial'::text, 'studio_micro_criar_pagina_evento'::text, 'studio_micro_criar_pagina_recomendacoes'::text, 'studio_micro_criar_panfleto'::text, 'studio_micro_criar_pesquisa_satisfacao'::text, 'studio_micro_criar_portfolio'::text, 'studio_micro_criar_post'::text, 'studio_micro_criar_proposta_comercial'::text, 'studio_micro_criar_vitrine'::text, 'studio_micro_editar_documento'::text, 'studio_micro_editar_fotografia'::text, 'studio_micro_editar_imagens_em_lote'::text, 'studio_micro_emitir_ordem_servico'::text, 'studio_micro_explorar_produtos_digitais'::text, 'studio_micro_gerar_codigo_de_barras'::text, 'studio_micro_gerar_descricao_comercial'::text, 'studio_micro_gerar_imagem'::text, 'studio_micro_gerar_marca_dagua'::text, 'studio_micro_gerar_orcamento'::text, 'studio_micro_gerar_qr_code'::text, 'studio_micro_gerar_recibo'::text, 'studio_micro_gerar_senha'::text, 'studio_micro_indicacoes_comerciais'::text, 'studio_micro_materiais_educativos'::text, 'studio_micro_melhorar_resolucao'::text, 'studio_micro_organizar_agenda'::text, 'studio_micro_organizar_calendario_familiar'::text, 'studio_micro_planejar_conteudo'::text, 'studio_micro_redimensionar_imagem'::text, 'studio_micro_remover_fundo'::text, 'studio_micro_resumir_documento'::text, 'studio_micro_revisar_texto'::text, 'studio_micro_separar_pdf'::text, 'studio_micro_servicos_remotos'::text, 'studio_micro_unir_pdfs'::text])) AND (duration_days = 30) AND (price_cents = (('{"studio_micro_unir_pdfs": 290, "studio_micro_criar_post": 290, "studio_micro_gerar_senha": 190, "studio_micro_separar_pdf": 290, "studio_micro_criar_banner": 290, "studio_micro_criar_pagina": 390, "studio_micro_gerar_imagem": 390, "studio_micro_gerar_recibo": 290, "studio_micro_comprimir_pdf": 290, "studio_micro_cortar_imagem": 290, "studio_micro_criar_anuncio": 290, "studio_micro_criar_colagem": 290, "studio_micro_criar_convite": 390, "studio_micro_criar_legenda": 190, "studio_micro_criar_vitrine": 390, "studio_micro_gerar_qr_code": 190, "studio_micro_remover_fundo": 290, "studio_micro_revisar_texto": 190, "studio_micro_criar_cardapio": 390, "studio_micro_criar_catalogo": 390, "studio_micro_criar_logotipo": 390, "studio_micro_criar_panfleto": 390, "studio_micro_criar_curriculo": 390, "studio_micro_criar_etiquetas": 290, "studio_micro_criar_portfolio": 390, "studio_micro_gerar_orcamento": 390, "studio_micro_baixar_planilhas": 490, "studio_micro_comprimir_imagem": 290, "studio_micro_converter_imagem": 290, "studio_micro_criar_calendario": 290, "studio_micro_criar_formulario": 390, "studio_micro_editar_documento": 390, "studio_micro_organizar_agenda": 290, "studio_micro_servicos_remotos": 290, "studio_micro_calcular_desconto": 190, "studio_micro_criar_certificado": 390, "studio_micro_criar_link_na_bio": 290, "studio_micro_editar_fotografia": 290, "studio_micro_gerar_marca_dagua": 290, "studio_micro_planejar_conteudo": 390, "studio_micro_resumir_documento": 190, "studio_micro_assistente_escrita": 290, "studio_micro_melhorar_resolucao": 290, "studio_micro_criar_pagina_evento": 390, "studio_micro_calcular_preco_venda": 290, "studio_micro_controlar_fidelidade": 290, "studio_micro_criar_cartao_digital": 290, "studio_micro_emitir_ordem_servico": 390, "studio_micro_materiais_educativos": 390, "studio_micro_redimensionar_imagem": 290, "studio_micro_baixar_artes_digitais": 390, "studio_micro_indicacoes_comerciais": 290, "studio_micro_assistente_atendimento": 290, "studio_micro_criar_cartao_de_visita": 290, "studio_micro_criar_pagina_comercial": 390, "studio_micro_editar_imagens_em_lote": 390, "studio_micro_gerar_codigo_de_barras": 290, "studio_micro_assistente_planejamento": 290, "studio_micro_assistente_produtividade": 290, "studio_micro_criar_carta_apresentacao": 290, "studio_micro_criar_proposta_comercial": 390, "studio_micro_baixar_modelos_documentos": 390, "studio_micro_criar_pesquisa_satisfacao": 290, "studio_micro_gerar_descricao_comercial": 290, "studio_micro_converter_imagens_para_pdf": 290, "studio_micro_criar_pagina_recomendacoes": 290, "studio_micro_explorar_produtos_digitais": 390, "studio_micro_organizar_calendario_familiar": 290}'::jsonb ->> product_key))::integer))));
alter table public.studio_premium_realization_candidate_v1 add constraint studio_premium_realization_candidate_v1_check CHECK ((service_completed_at <= realized_at));
alter table public.studio_premium_realization_candidate_v1 add constraint studio_premium_realization_candidate_v_realized_net_cents_check CHECK ((realized_net_cents > 0));
alter table public.studio_sector_offer_approval_candidate_v1 add constraint studio_sector_offer_approval_candidate_v1_product_key_check CHECK (((product_key = ANY (ARRAY['studio_suite_restaurante'::text, 'studio_planner_restaurante'::text, 'studio_campaign_restaurante'::text, 'studio_suite_confeitaria'::text, 'studio_planner_confeitaria'::text, 'studio_campaign_confeitaria'::text, 'studio_suite_barbearia'::text, 'studio_planner_barbearia'::text, 'studio_campaign_barbearia'::text, 'studio_suite_laboratorio_protese'::text, 'studio_planner_laboratorio_protese'::text, 'studio_campaign_laboratorio_protese'::text, 'studio_suite_oficina'::text, 'studio_planner_oficina'::text, 'studio_campaign_oficina'::text, 'studio_suite_comercio'::text, 'studio_planner_comercio'::text, 'studio_campaign_comercio'::text, 'studio_suite_eventos'::text, 'studio_planner_eventos'::text, 'studio_campaign_eventos'::text, 'studio_suite_fotografia'::text, 'studio_planner_fotografia'::text, 'studio_campaign_fotografia'::text, 'studio_suite_artesanato'::text, 'studio_planner_artesanato'::text, 'studio_campaign_artesanato'::text, 'studio_suite_jardinagem'::text, 'studio_planner_jardinagem'::text, 'studio_campaign_jardinagem'::text, 'studio_suite_limpeza'::text, 'studio_planner_limpeza'::text, 'studio_campaign_limpeza'::text, 'studio_suite_reforma'::text, 'studio_planner_reforma'::text, 'studio_campaign_reforma'::text, 'studio_suite_educacao'::text, 'studio_planner_educacao'::text, 'studio_campaign_educacao'::text, 'studio_suite_rural'::text, 'studio_planner_rural'::text, 'studio_campaign_rural'::text, 'studio_suite_loja_online'::text, 'studio_planner_loja_online'::text, 'studio_campaign_loja_online'::text, 'studio_suite_assistencia'::text, 'studio_planner_assistencia'::text, 'studio_campaign_assistencia'::text, 'studio_suite_grafica'::text, 'studio_planner_grafica'::text, 'studio_campaign_grafica'::text, 'studio_suite_estetica_auto'::text, 'studio_planner_estetica_auto'::text, 'studio_campaign_estetica_auto'::text, 'studio_suite_entregas'::text, 'studio_planner_entregas'::text, 'studio_campaign_entregas'::text, 'studio_suite_freelancer'::text, 'studio_planner_freelancer'::text, 'studio_campaign_freelancer'::text, 'studio_suite_padaria'::text, 'studio_planner_padaria'::text, 'studio_campaign_padaria'::text, 'studio_suite_pizzaria'::text, 'studio_planner_pizzaria'::text, 'studio_campaign_pizzaria'::text, 'studio_suite_lancheria'::text, 'studio_planner_lancheria'::text, 'studio_campaign_lancheria'::text, 'studio_suite_sorveteria'::text, 'studio_planner_sorveteria'::text, 'studio_campaign_sorveteria'::text, 'studio_suite_floricultura'::text, 'studio_planner_floricultura'::text, 'studio_campaign_floricultura'::text, 'studio_suite_petshop'::text, 'studio_planner_petshop'::text, 'studio_campaign_petshop'::text, 'studio_suite_banho_tosa'::text, 'studio_planner_banho_tosa'::text, 'studio_campaign_banho_tosa'::text, 'studio_suite_salao_beleza'::text, 'studio_planner_salao_beleza'::text, 'studio_campaign_salao_beleza'::text, 'studio_suite_manicure'::text, 'studio_planner_manicure'::text, 'studio_campaign_manicure'::text, 'studio_suite_costura'::text, 'studio_planner_costura'::text, 'studio_campaign_costura'::text, 'studio_suite_marcenaria'::text, 'studio_planner_marcenaria'::text, 'studio_campaign_marcenaria'::text, 'studio_suite_serralheria'::text, 'studio_planner_serralheria'::text, 'studio_campaign_serralheria'::text, 'studio_suite_eletricista'::text, 'studio_planner_eletricista'::text, 'studio_campaign_eletricista'::text, 'studio_suite_encanador'::text, 'studio_planner_encanador'::text, 'studio_campaign_encanador'::text, 'studio_suite_pintor'::text, 'studio_planner_pintor'::text, 'studio_campaign_pintor'::text, 'studio_suite_vidracaria'::text, 'studio_planner_vidracaria'::text, 'studio_campaign_vidracaria'::text, 'studio_suite_hotelaria'::text, 'studio_planner_hotelaria'::text, 'studio_campaign_hotelaria'::text, 'studio_suite_turismo'::text, 'studio_planner_turismo'::text, 'studio_campaign_turismo'::text, 'studio_suite_locacao'::text, 'studio_planner_locacao'::text, 'studio_campaign_locacao'::text, 'studio_suite_transportadora'::text, 'studio_planner_transportadora'::text, 'studio_campaign_transportadora'::text, 'studio_suite_mudancas'::text, 'studio_planner_mudancas'::text, 'studio_campaign_mudancas'::text, 'studio_suite_estacionamento'::text, 'studio_planner_estacionamento'::text, 'studio_campaign_estacionamento'::text, 'studio_suite_lavanderia'::text, 'studio_planner_lavanderia'::text, 'studio_campaign_lavanderia'::text, 'studio_suite_papelaria'::text, 'studio_planner_papelaria'::text, 'studio_campaign_papelaria'::text, 'studio_suite_produtor_conteudo'::text, 'studio_planner_produtor_conteudo'::text, 'studio_campaign_produtor_conteudo'::text, 'studio_suite_marketing'::text, 'studio_planner_marketing'::text, 'studio_campaign_marketing'::text, 'studio_suite_associacao'::text, 'studio_planner_associacao'::text, 'studio_campaign_associacao'::text, 'studio_suite_feirante'::text, 'studio_planner_feirante'::text, 'studio_campaign_feirante'::text, 'studio_suite_reparos_celular'::text, 'studio_planner_reparos_celular'::text, 'studio_campaign_reparos_celular'::text, 'studio_suite_personalizados'::text, 'studio_planner_personalizados'::text, 'studio_campaign_personalizados'::text])) OR ((product_key = ANY (ARRAY['studio_micro_ajustar_receita'::text, 'studio_micro_calcular_churrasco'::text, 'studio_micro_calcular_combustivel'::text, 'studio_micro_calcular_consumo_energia_eletrica'::text, 'studio_micro_calcular_consumo_gas'::text, 'studio_micro_calcular_custo_por_quilometro'::text, 'studio_micro_calcular_idade'::text, 'studio_micro_calcular_margem_lucro'::text, 'studio_micro_calcular_ponto_equilibrio'::text, 'studio_micro_calcular_porcentagem'::text, 'studio_micro_calcular_prazo'::text, 'studio_micro_calcular_quantidade_revestimento'::text, 'studio_micro_calcular_valor_hora'::text, 'studio_micro_comparar_embalagens'::text, 'studio_micro_comparar_listas'::text, 'studio_micro_contar_dias'::text, 'studio_micro_contar_palavras'::text, 'studio_micro_contribuicoes_remuneradas'::text, 'studio_micro_controlar_contas'::text, 'studio_micro_controlar_estoque'::text, 'studio_micro_controlar_metas'::text, 'studio_micro_controlar_receitas'::text, 'studio_micro_converter_unidades'::text, 'studio_micro_criar_contato_vcf'::text, 'studio_micro_criar_evento_ics'::text, 'studio_micro_dividir_conta'::text, 'studio_micro_extrair_paleta'::text, 'studio_micro_gerar_link_utm'::text, 'studio_micro_gerar_link_whatsapp'::text, 'studio_micro_gerar_listas'::text, 'studio_micro_gerenciar_clientes'::text, 'studio_micro_gerenciar_despesas'::text, 'studio_micro_gerenciar_entregas'::text, 'studio_micro_organizar_evento'::text, 'studio_micro_organizar_lista_de_compras'::text, 'studio_micro_organizar_tarefas'::text, 'studio_micro_organizar_texto'::text, 'studio_micro_planejar_estudos'::text, 'studio_micro_planejar_orcamento_familiar'::text, 'studio_micro_planejar_viagem'::text, 'studio_micro_prosperidade_coletiva'::text, 'studio_micro_ratear_desconto'::text, 'studio_micro_registrar_despesas_veiculo'::text, 'studio_micro_registrar_vendas'::text, 'studio_micro_regra_de_tres'::text, 'studio_micro_remover_duplicados'::text, 'studio_micro_somar_horas'::text, 'studio_micro_trabalhos_pontuais'::text, 'studio_micro_traduzir_texto'::text, 'studio_micro_verificar_contraste'::text])) AND (duration_days = 30) AND (price_cents = (('{"studio_micro_contar_dias": 290, "studio_micro_somar_horas": 290, "studio_micro_gerar_listas": 190, "studio_micro_dividir_conta": 290, "studio_micro_regra_de_tres": 290, "studio_micro_calcular_idade": 290, "studio_micro_calcular_prazo": 290, "studio_micro_extrair_paleta": 290, "studio_micro_gerar_link_utm": 290, "studio_micro_traduzir_texto": 290, "studio_micro_ajustar_receita": 290, "studio_micro_comparar_listas": 290, "studio_micro_contar_palavras": 190, "studio_micro_controlar_metas": 190, "studio_micro_organizar_texto": 190, "studio_micro_planejar_viagem": 290, "studio_micro_ratear_desconto": 290, "studio_micro_controlar_contas": 290, "studio_micro_criar_evento_ics": 290, "studio_micro_organizar_evento": 390, "studio_micro_planejar_estudos": 290, "studio_micro_registrar_vendas": 390, "studio_micro_controlar_estoque": 390, "studio_micro_criar_contato_vcf": 290, "studio_micro_organizar_tarefas": 290, "studio_micro_calcular_churrasco": 190, "studio_micro_controlar_receitas": 290, "studio_micro_converter_unidades": 190, "studio_micro_gerenciar_clientes": 390, "studio_micro_gerenciar_despesas": 290, "studio_micro_gerenciar_entregas": 290, "studio_micro_remover_duplicados": 290, "studio_micro_trabalhos_pontuais": 190, "studio_micro_calcular_valor_hora": 290, "studio_micro_comparar_embalagens": 290, "studio_micro_gerar_link_whatsapp": 190, "studio_micro_verificar_contraste": 290, "studio_micro_calcular_combustivel": 190, "studio_micro_calcular_consumo_gas": 190, "studio_micro_calcular_porcentagem": 190, "studio_micro_calcular_margem_lucro": 290, "studio_micro_prosperidade_coletiva": 190, "studio_micro_calcular_ponto_equilibrio": 290, "studio_micro_contribuicoes_remuneradas": 190, "studio_micro_organizar_lista_de_compras": 190, "studio_micro_registrar_despesas_veiculo": 290, "studio_micro_planejar_orcamento_familiar": 290, "studio_micro_calcular_custo_por_quilometro": 290, "studio_micro_calcular_quantidade_revestimento": 290, "studio_micro_calcular_consumo_energia_eletrica": 290}'::jsonb ->> product_key))::integer)) OR ((product_key = ANY (ARRAY['studio_micro_assistente_atendimento'::text, 'studio_micro_assistente_escrita'::text, 'studio_micro_assistente_planejamento'::text, 'studio_micro_assistente_produtividade'::text, 'studio_micro_baixar_artes_digitais'::text, 'studio_micro_baixar_modelos_documentos'::text, 'studio_micro_baixar_planilhas'::text, 'studio_micro_calcular_desconto'::text, 'studio_micro_calcular_preco_venda'::text, 'studio_micro_comprimir_imagem'::text, 'studio_micro_comprimir_pdf'::text, 'studio_micro_controlar_fidelidade'::text, 'studio_micro_converter_imagem'::text, 'studio_micro_converter_imagens_para_pdf'::text, 'studio_micro_cortar_imagem'::text, 'studio_micro_criar_anuncio'::text, 'studio_micro_criar_banner'::text, 'studio_micro_criar_calendario'::text, 'studio_micro_criar_cardapio'::text, 'studio_micro_criar_carta_apresentacao'::text, 'studio_micro_criar_cartao_de_visita'::text, 'studio_micro_criar_cartao_digital'::text, 'studio_micro_criar_catalogo'::text, 'studio_micro_criar_certificado'::text, 'studio_micro_criar_colagem'::text, 'studio_micro_criar_convite'::text, 'studio_micro_criar_curriculo'::text, 'studio_micro_criar_etiquetas'::text, 'studio_micro_criar_formulario'::text, 'studio_micro_criar_legenda'::text, 'studio_micro_criar_link_na_bio'::text, 'studio_micro_criar_logotipo'::text, 'studio_micro_criar_pagina'::text, 'studio_micro_criar_pagina_comercial'::text, 'studio_micro_criar_pagina_evento'::text, 'studio_micro_criar_pagina_recomendacoes'::text, 'studio_micro_criar_panfleto'::text, 'studio_micro_criar_pesquisa_satisfacao'::text, 'studio_micro_criar_portfolio'::text, 'studio_micro_criar_post'::text, 'studio_micro_criar_proposta_comercial'::text, 'studio_micro_criar_vitrine'::text, 'studio_micro_editar_documento'::text, 'studio_micro_editar_fotografia'::text, 'studio_micro_editar_imagens_em_lote'::text, 'studio_micro_emitir_ordem_servico'::text, 'studio_micro_explorar_produtos_digitais'::text, 'studio_micro_gerar_codigo_de_barras'::text, 'studio_micro_gerar_descricao_comercial'::text, 'studio_micro_gerar_imagem'::text, 'studio_micro_gerar_marca_dagua'::text, 'studio_micro_gerar_orcamento'::text, 'studio_micro_gerar_qr_code'::text, 'studio_micro_gerar_recibo'::text, 'studio_micro_gerar_senha'::text, 'studio_micro_indicacoes_comerciais'::text, 'studio_micro_materiais_educativos'::text, 'studio_micro_melhorar_resolucao'::text, 'studio_micro_organizar_agenda'::text, 'studio_micro_organizar_calendario_familiar'::text, 'studio_micro_planejar_conteudo'::text, 'studio_micro_redimensionar_imagem'::text, 'studio_micro_remover_fundo'::text, 'studio_micro_resumir_documento'::text, 'studio_micro_revisar_texto'::text, 'studio_micro_separar_pdf'::text, 'studio_micro_servicos_remotos'::text, 'studio_micro_unir_pdfs'::text])) AND (duration_days = 30) AND (price_cents = (('{"studio_micro_unir_pdfs": 290, "studio_micro_criar_post": 290, "studio_micro_gerar_senha": 190, "studio_micro_separar_pdf": 290, "studio_micro_criar_banner": 290, "studio_micro_criar_pagina": 390, "studio_micro_gerar_imagem": 390, "studio_micro_gerar_recibo": 290, "studio_micro_comprimir_pdf": 290, "studio_micro_cortar_imagem": 290, "studio_micro_criar_anuncio": 290, "studio_micro_criar_colagem": 290, "studio_micro_criar_convite": 390, "studio_micro_criar_legenda": 190, "studio_micro_criar_vitrine": 390, "studio_micro_gerar_qr_code": 190, "studio_micro_remover_fundo": 290, "studio_micro_revisar_texto": 190, "studio_micro_criar_cardapio": 390, "studio_micro_criar_catalogo": 390, "studio_micro_criar_logotipo": 390, "studio_micro_criar_panfleto": 390, "studio_micro_criar_curriculo": 390, "studio_micro_criar_etiquetas": 290, "studio_micro_criar_portfolio": 390, "studio_micro_gerar_orcamento": 390, "studio_micro_baixar_planilhas": 490, "studio_micro_comprimir_imagem": 290, "studio_micro_converter_imagem": 290, "studio_micro_criar_calendario": 290, "studio_micro_criar_formulario": 390, "studio_micro_editar_documento": 390, "studio_micro_organizar_agenda": 290, "studio_micro_servicos_remotos": 290, "studio_micro_calcular_desconto": 190, "studio_micro_criar_certificado": 390, "studio_micro_criar_link_na_bio": 290, "studio_micro_editar_fotografia": 290, "studio_micro_gerar_marca_dagua": 290, "studio_micro_planejar_conteudo": 390, "studio_micro_resumir_documento": 190, "studio_micro_assistente_escrita": 290, "studio_micro_melhorar_resolucao": 290, "studio_micro_criar_pagina_evento": 390, "studio_micro_calcular_preco_venda": 290, "studio_micro_controlar_fidelidade": 290, "studio_micro_criar_cartao_digital": 290, "studio_micro_emitir_ordem_servico": 390, "studio_micro_materiais_educativos": 390, "studio_micro_redimensionar_imagem": 290, "studio_micro_baixar_artes_digitais": 390, "studio_micro_indicacoes_comerciais": 290, "studio_micro_assistente_atendimento": 290, "studio_micro_criar_cartao_de_visita": 290, "studio_micro_criar_pagina_comercial": 390, "studio_micro_editar_imagens_em_lote": 390, "studio_micro_gerar_codigo_de_barras": 290, "studio_micro_assistente_planejamento": 290, "studio_micro_assistente_produtividade": 290, "studio_micro_criar_carta_apresentacao": 290, "studio_micro_criar_proposta_comercial": 390, "studio_micro_baixar_modelos_documentos": 390, "studio_micro_criar_pesquisa_satisfacao": 290, "studio_micro_gerar_descricao_comercial": 290, "studio_micro_converter_imagens_para_pdf": 290, "studio_micro_criar_pagina_recomendacoes": 290, "studio_micro_explorar_produtos_digitais": 390, "studio_micro_organizar_calendario_familiar": 290}'::jsonb ->> product_key))::integer))));
alter table public.studio_premium_realization_candidate_v1 add foreign key(order_id) references public.studio_premium_net_candidate_v1(order_id);
create schema studio_premium_intent_private;
CREATE OR REPLACE FUNCTION public.studio_sector_finance_product_candidate_v1(p_product text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(p_product=any(array['studio_suite_restaurante','studio_planner_restaurante','studio_suite_confeitaria','studio_planner_confeitaria','studio_suite_barbearia','studio_planner_barbearia','studio_suite_laboratorio_protese','studio_planner_laboratorio_protese','studio_suite_oficina','studio_planner_oficina','studio_suite_comercio','studio_planner_comercio','studio_suite_eventos','studio_planner_eventos','studio_suite_fotografia','studio_planner_fotografia','studio_suite_artesanato','studio_planner_artesanato','studio_suite_jardinagem','studio_planner_jardinagem','studio_suite_limpeza','studio_planner_limpeza','studio_suite_reforma','studio_planner_reforma','studio_suite_educacao','studio_planner_educacao','studio_suite_rural','studio_planner_rural','studio_suite_loja_online','studio_planner_loja_online','studio_suite_assistencia','studio_planner_assistencia','studio_suite_grafica','studio_planner_grafica','studio_suite_estetica_auto','studio_planner_estetica_auto','studio_suite_entregas','studio_planner_entregas','studio_suite_freelancer','studio_planner_freelancer','studio_suite_padaria','studio_planner_padaria','studio_suite_pizzaria','studio_planner_pizzaria','studio_suite_lancheria','studio_planner_lancheria','studio_suite_sorveteria','studio_planner_sorveteria','studio_suite_floricultura','studio_planner_floricultura','studio_suite_petshop','studio_planner_petshop','studio_suite_banho_tosa','studio_planner_banho_tosa','studio_suite_salao_beleza','studio_planner_salao_beleza','studio_suite_manicure','studio_planner_manicure','studio_suite_costura','studio_planner_costura','studio_suite_marcenaria','studio_planner_marcenaria','studio_suite_serralheria','studio_planner_serralheria','studio_suite_eletricista','studio_planner_eletricista','studio_suite_encanador','studio_planner_encanador','studio_suite_pintor','studio_planner_pintor','studio_suite_vidracaria','studio_planner_vidracaria','studio_suite_hotelaria','studio_planner_hotelaria','studio_suite_turismo','studio_planner_turismo','studio_suite_locacao','studio_planner_locacao','studio_suite_transportadora','studio_planner_transportadora','studio_suite_mudancas','studio_planner_mudancas','studio_suite_estacionamento','studio_planner_estacionamento','studio_suite_lavanderia','studio_planner_lavanderia','studio_suite_papelaria','studio_planner_papelaria','studio_suite_produtor_conteudo','studio_planner_produtor_conteudo','studio_suite_marketing','studio_planner_marketing','studio_suite_associacao','studio_planner_associacao','studio_suite_feirante','studio_planner_feirante','studio_suite_reparos_celular','studio_planner_reparos_celular','studio_suite_personalizados','studio_planner_personalizados','studio_micro_ajustar_receita','studio_micro_calcular_churrasco','studio_micro_calcular_combustivel','studio_micro_calcular_consumo_energia_eletrica','studio_micro_calcular_consumo_gas','studio_micro_calcular_custo_por_quilometro','studio_micro_calcular_idade','studio_micro_calcular_margem_lucro','studio_micro_calcular_ponto_equilibrio','studio_micro_calcular_porcentagem','studio_micro_calcular_prazo','studio_micro_calcular_quantidade_revestimento','studio_micro_calcular_valor_hora','studio_micro_comparar_embalagens','studio_micro_comparar_listas','studio_micro_contar_dias','studio_micro_contar_palavras','studio_micro_contribuicoes_remuneradas','studio_micro_controlar_contas','studio_micro_controlar_estoque','studio_micro_controlar_metas','studio_micro_controlar_receitas','studio_micro_converter_unidades','studio_micro_criar_contato_vcf','studio_micro_criar_evento_ics','studio_micro_dividir_conta','studio_micro_assistente_atendimento','studio_micro_assistente_escrita','studio_micro_assistente_planejamento','studio_micro_assistente_produtividade','studio_micro_baixar_artes_digitais','studio_micro_baixar_modelos_documentos','studio_micro_baixar_planilhas','studio_micro_calcular_desconto','studio_micro_calcular_preco_venda','studio_micro_comprimir_imagem','studio_micro_comprimir_pdf','studio_micro_controlar_fidelidade','studio_micro_converter_imagem','studio_micro_converter_imagens_para_pdf','studio_micro_cortar_imagem','studio_micro_criar_anuncio','studio_micro_criar_banner','studio_micro_criar_calendario','studio_micro_criar_cardapio','studio_micro_criar_carta_apresentacao','studio_micro_criar_cartao_de_visita','studio_micro_criar_cartao_digital','studio_micro_criar_catalogo','studio_micro_criar_certificado','studio_micro_criar_colagem','studio_micro_criar_convite','studio_micro_criar_curriculo','studio_micro_criar_etiquetas','studio_micro_criar_formulario','studio_micro_criar_legenda','studio_micro_criar_link_na_bio','studio_micro_criar_logotipo','studio_micro_criar_pagina','studio_micro_criar_pagina_comercial','studio_micro_criar_pagina_evento','studio_micro_criar_pagina_recomendacoes','studio_micro_criar_panfleto','studio_micro_criar_pesquisa_satisfacao','studio_micro_criar_portfolio','studio_micro_criar_post','studio_micro_criar_proposta_comercial','studio_micro_criar_vitrine','studio_micro_editar_documento','studio_micro_editar_fotografia','studio_micro_editar_imagens_em_lote','studio_micro_emitir_ordem_servico','studio_micro_explorar_produtos_digitais','studio_micro_gerar_codigo_de_barras','studio_micro_gerar_descricao_comercial','studio_micro_gerar_imagem','studio_micro_gerar_marca_dagua','studio_micro_gerar_orcamento','studio_micro_gerar_qr_code','studio_micro_gerar_recibo','studio_micro_gerar_senha','studio_micro_indicacoes_comerciais','studio_micro_materiais_educativos','studio_micro_melhorar_resolucao','studio_micro_organizar_agenda','studio_micro_organizar_calendario_familiar','studio_micro_planejar_conteudo','studio_micro_redimensionar_imagem','studio_micro_remover_fundo','studio_micro_resumir_documento','studio_micro_revisar_texto','studio_micro_separar_pdf','studio_micro_servicos_remotos','studio_micro_unir_pdfs','studio_micro_extrair_paleta','studio_micro_gerar_link_utm','studio_micro_gerar_link_whatsapp','studio_micro_gerar_listas','studio_micro_gerenciar_clientes','studio_micro_gerenciar_despesas','studio_micro_gerenciar_entregas','studio_micro_organizar_evento','studio_micro_organizar_lista_de_compras','studio_micro_organizar_tarefas','studio_micro_organizar_texto','studio_micro_planejar_estudos','studio_micro_planejar_orcamento_familiar','studio_micro_planejar_viagem','studio_micro_prosperidade_coletiva','studio_micro_ratear_desconto','studio_micro_registrar_despesas_veiculo','studio_micro_registrar_vendas','studio_micro_regra_de_tres','studio_micro_remover_duplicados','studio_micro_somar_horas','studio_micro_trabalhos_pontuais','studio_micro_traduzir_texto','studio_micro_verificar_contraste']),false)
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_net_context_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select jsonb_build_object('sellerId',a.seller_id,
 'receipt',jsonb_build_object('kind','studio_premium','resource_id',o.id,'business_status','confirmed',
 'gross_cents',f.price_cents,'external_reference',a.external_reference,'provider_order_id',null,
 'provider_payment_id',r.provider_payment_id,'paid_at',to_char(r.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'reversed',false,'recorded_evidence_reference',n.evidence_reference,'recorded_report_sha256',n.report_sha256))
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
 and r.state='confirmed' and r.reversed_cents=0 and r.confirmed_at is not null
 and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
 and v.order_id is null
 and exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled)
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_net_status_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when r.state in ('held','revoked') or r.reversed_cents>0 or g.state in ('held','revoked') or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' then 'awaiting_confirmation'
 when n.order_id is null then 'awaiting_release'
 else 'net_verified' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_record_net_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare v_now timestamptz; x record; old public.studio_premium_net_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[1-9][0-9]{3,19}$'
 or p_payment is null or p_payment !~ '^[1-9][0-9]{4,19}$'
 or p_reference is distinct from ('tamao-studio-premium-'||replace(p_order::text,'-',''))
 or p_gross is null or p_gross<=0 or p_net is null or p_net<=0 or p_net>p_gross
 or p_release is null or not isfinite(p_release)
 or p_report_sha is null or p_report_sha !~ '^[a-f0-9]{64}$'
 or p_evidence_reference is null or length(p_evidence_reference)>240
 or p_evidence_reference !~ ('^mp-release:[A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv:'||p_payment||'$')
 then raise exception 'PREMIUM_NET_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,o.owner_id,f.price_cents,a.seller_id,a.external_reference,r.provider_payment_id,r.state,r.confirmed_at,
 greatest(r.reversed_cents,coalesce(g.reversed_cents,0)) as reversed_cents,g.state as grant_state
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=o.id
 join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key));
 if not found or x.seller_id<>p_seller or x.external_reference<>p_reference or x.provider_payment_id<>p_payment or x.price_cents<>p_gross then raise exception 'PREMIUM_NET_BINDING';end if;
 if x.state<>'confirmed' or x.reversed_cents<>0 or x.grant_state in ('held','revoked') then return 'blocked';end if;
 if x.confirmed_at is null or p_release<x.confirmed_at or p_release>v_now then raise exception 'PREMIUM_NET_CHRONOLOGY';end if;
 select * into old from public.studio_premium_net_candidate_v1 where order_id=p_order;
 if found then
  if old.seller_id<>p_seller or old.provider_payment_id<>p_payment or old.external_reference<>p_reference
  or old.gross_cents<>p_gross or old.net_cents<>p_net or old.release_at<>p_release
  or old.report_sha256<>p_report_sha or old.evidence_reference<>p_evidence_reference then
   insert into public.studio_premium_net_review_candidate_v1(order_id) values(p_order) on conflict do nothing;
  end if;
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
  return 'replayed';
 end if;
 insert into public.studio_premium_net_candidate_v1(order_id,seller_id,provider_payment_id,external_reference,gross_cents,net_cents,release_at,report_sha256,evidence_reference)
 values(p_order,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 return 'recorded';
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_realization_status_candidate_v1(p_order uuid, p_owner uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when r.state in ('held','revoked') or g.state in ('held','revoked') or r.reversed_cents>0 or g.reversed_cents>0 then 'blocked'
 when v.order_id is not null then 'review'
 when z.order_id is not null and r.state='confirmed' and g.state='active' and n.net_cents=z.realized_net_cents and g.expires_at=z.service_completed_at and g.provider_payment_id=r.provider_payment_id and n.provider_payment_id=r.provider_payment_id and e.event_id is not null
 and e.provider_payment_id=r.provider_payment_id and e.amount_cents=f.price_cents
 and g.delivered_at>=r.confirmed_at and g.expires_at=g.delivered_at+make_interval(days=>f.duration_days)
 and e.created_at>=g.delivered_at and e.created_at<g.expires_at and g.expires_at<=z.realized_at then 'realized'
 when z.order_id is not null then 'review'
 when r.state is distinct from 'confirmed' or n.order_id is null then 'awaiting_release'
 when g.state is distinct from 'active' or e.event_id is null then 'awaiting_delivery'
 when g.expires_at>clock_timestamp() then 'awaiting_completion'
 else 'awaiting_recheck' end
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_realize_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare x record; v_now timestamptz; v_net text;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled) then return 'disabled';end if;
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select o.id,f.price_cents,f.duration_days,r.provider_payment_id,r.state as receipt_state,
 r.confirmed_at,r.reversed_cents as receipt_reversed,g.state as grant_state,g.reversed_cents as grant_reversed,
 g.provider_payment_id as grant_payment,g.delivered_at,g.expires_at,n.net_cents,n.release_at,n.report_sha256,
 e.event_id,e.amount_cents,e.provider_payment_id as delivery_payment,e.created_at as delivery_recorded_at
 into x from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_events_candidate_v1 e on e.order_id=o.id and e.event_id=(case when f.product_key='studio_extra_projects' then 'studio-extra-delivery-v1:' else 'studio-sector-package-v1:' end)||o.id::text and e.action='deliver'
 and (f.product_key='studio_extra_projects' or exists(select 1 from public.studio_sector_package_delivery_candidate_v1 d where d.order_id=o.id and d.product_key=f.product_key and d.provider_payment_id=r.provider_payment_id and d.recovery_payload is not null and d.completed_at<=g.delivered_at))
 where o.id=p_order and o.owner_id=p_owner and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key));
 if not found then return 'unavailable';end if;
 if x.receipt_state in ('held','revoked') or x.grant_state in ('held','revoked') or x.receipt_reversed>0 or x.grant_reversed>0 then return 'blocked';end if;
 if x.receipt_state is distinct from 'confirmed' or x.net_cents is null then return 'awaiting_release';end if;
 if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order) then return 'review';end if;
 if x.grant_state is distinct from 'active' or x.event_id is null then return 'awaiting_delivery';end if;
 if x.provider_payment_id is distinct from x.grant_payment or x.provider_payment_id is distinct from x.delivery_payment
 or x.amount_cents is distinct from x.price_cents or x.confirmed_at is null
 or x.delivered_at is null or x.expires_at is null or x.delivered_at<x.confirmed_at
 or x.expires_at is distinct from x.delivered_at+make_interval(days=>x.duration_days)
 or x.delivery_recorded_at is null or x.delivery_recorded_at<x.delivered_at or x.delivery_recorded_at>=x.expires_at
 or x.delivered_at>v_now then return 'review';end if;
 if x.expires_at>v_now then return 'awaiting_completion';end if;
 v_net:=public.studio_premium_record_net_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 if v_net<>'replayed' then return case when v_net in ('review','blocked','disabled') then v_net else 'review' end;end if;
 insert into public.studio_premium_realization_candidate_v1(order_id,realized_net_cents,service_completed_at)
 values(p_order,x.net_cents,x.expires_at) on conflict(order_id) do nothing;
 if found then return 'realized';end if;
 if not exists(select 1 from public.studio_premium_realization_candidate_v1 z where z.order_id=p_order and z.realized_net_cents=x.net_cents and z.service_completed_at=x.expires_at) then return 'review';end if;
 return 'replayed';
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_reconcile_page_candidate_v1(p_phase text, p_after uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 2)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare v_items jsonb;v_more boolean;v_cursor uuid;v_controls public.studio_premium_controls_candidate_v1%rowtype;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') or p_limit is null or p_limit not between 1 and 2 then
  raise exception 'STUDIO_RECONCILE_PAGE_INVALID' using errcode='22023';
 end if;
 select * into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton;
 if not v_controls.net_enabled or (p_phase<>'net' and not v_controls.realization_enabled) then
  return jsonb_build_object('phase',p_phase,'items','[]'::jsonb,'hasMore',false,'nextCursor',null,'enabled',false);
 end if;
 with candidates as materialized (
  select o.id,o.owner_id
  from public.studio_premium_orders_candidate_v1 o
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
  join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id and r.state='confirmed' and r.reversed_cents=0
  left join public.studio_premium_grants_candidate_v1 g on g.order_id=o.id
  left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
  left join public.studio_premium_net_review_candidate_v1 v on v.order_id=o.id
  left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
  where (p_after is null or o.id>p_after) and v.order_id is null
   and (g.order_id is null or (g.state='active' and g.reversed_cents=0 and g.provider_payment_id=r.provider_payment_id))
   and ((p_phase='net' and n.order_id is null)
    or (p_phase='realization' and n.order_id is not null and z.order_id is null and g.state='active' and g.expires_at<=statement_timestamp())
    or (p_phase='allocation' and z.order_id is not null and (
      (v_controls.pool_enabled and o.created_at>=v_controls.pool_effective_after
       and ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo'<=statement_timestamp()
       and not exists(select 1 from public.network_fee_package_sources_v1_1030 s where s.kind='studio_premium' and s.source_id=o.id))
      or (exists(select 1 from public.studio_premium_direct_policy_candidate_v1 p where p.singleton and p.enabled and o.created_at>=p.effective_after)
       and not exists(select 1 from public.studio_premium_direct_awards_candidate_v1 a where a.order_id=o.id)
       and public.studio_premium_network_source_candidate_v1(o.id)->>'inviterId' is not null)))
    or (p_phase='benefits' and z.order_id is not null and (
      exists(select 1 from public.studio_premium_direct_awards_candidate_v1 a where a.order_id=o.id and a.state='pending')
      or exists(select 1 from public.network_fee_package_sources_v1_1030 s where s.kind='studio_premium' and s.source_id=o.id and s.state='pending'))))
  order by o.id limit p_limit+1
 ), numbered as (select *,row_number() over(order by id) rn from candidates)
 select coalesce(jsonb_agg(jsonb_build_object('orderId',id,'ownerId',owner_id) order by id) filter(where rn<=p_limit),'[]'::jsonb),
 count(*)>p_limit,(array_agg(id order by id desc) filter(where rn<=p_limit))[1]
 into v_items,v_more,v_cursor from numbered;
 return jsonb_build_object('phase',p_phase,'items',v_items,'hasMore',v_more,'nextCursor',case when v_more then v_cursor else null end,'enabled',true);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_network_source_candidate_v1(p_order uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 with source as (
 select o.id,o.owner_id,o.created_at,f.price_cents,n.net_cents,n.evidence_reference,
 z.service_completed_at,z.realized_at,
 ((z.realized_at at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' as closed_at,
 case when a.state='bound' then a.inviter_id end as inviter
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id and z.realized_net_cents=n.net_cents
 join auth.users u on u.id=o.owner_id and u.is_anonymous=false and u.deleted_at is null and u.email_confirmed_at is not null
 left join public.studio_premium_attribution_candidate_v1 a on a.order_id=o.id and a.buyer_id=o.owner_id
 where o.id=p_order and (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key))
 and n.net_cents>0 and n.net_cents<=f.price_cents and n.gross_cents=f.price_cents
 and z.realized_at<=clock_timestamp()
 and public.studio_premium_realization_status_candidate_v1(o.id,o.owner_id)='realized'
 and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=o.owner_id and a.active)
 and exists(select 1 from public.studio_premium_controls_candidate_v1 c where c.singleton and c.net_enabled and c.realization_enabled)
 )
 select jsonb_build_object('source','studio_premium_network_candidate_v1','readOnly',true,'moneyMoved',false,
 'orderId',s.id,'buyerId',s.owner_id,'grossCents',s.price_cents,'realizedNetCents',s.net_cents,
 'poolBps',1000,'poolBasis','realized_net_candidate','poolMicrocents',s.net_cents::bigint*100000,
 'earnedAt',s.realized_at,'closedAt',s.closed_at,'windowClosed',s.closed_at<=clock_timestamp(),
 'receiptReference',s.evidence_reference,
 'inviterId',case when s.inviter<>s.owner_id and exists(select 1 from auth.users i
 where i.id=s.inviter and i.is_anonymous=false and i.deleted_at is null
 and (i.email_confirmed_at is not null or i.phone_confirmed_at is not null)
 and (i.banned_until is null or i.banned_until<=clock_timestamp())
 and not exists(select 1 from public.platform_admins a where a.user_id=i.id and a.active)) then s.inviter end,
 'directCommissionAuthorized',false,'allocationAuthorized',false)
 from source s
$function$;

CREATE OR REPLACE FUNCTION public.studio_premium_admin_summary_candidate_v1(p_actor uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare v_controls jsonb;v_orders jsonb;v_pool jsonb;v_direct jsonb;v_policy jsonb;v_start timestamptz;v_now timestamptz:=statement_timestamp();
begin
 if not exists(select 1 from public.platform_admins where user_id=p_actor and active and admin_role in ('superadmin','finance')) then
  raise exception 'STUDIO_PREMIUM_ADMIN_DENIED' using errcode='42501';
 end if;
 if p_days is null or p_days not between 1 and 90 then raise exception 'STUDIO_PREMIUM_ADMIN_RANGE' using errcode='22023';end if;
 v_start:=v_now-make_interval(days=>p_days);
 select jsonb_build_object('checkout',checkout_enabled,'delivery',delivery_enabled,'net',net_enabled,
 'realization',realization_enabled,'pool',pool_enabled,'redemption',false,'directCommission',false)
 into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton;
 with cohort as (
 select o.id,f.price_cents,r.state as receipt_state,r.reversed_cents,n.net_cents,z.realized_net_cents,
 public.studio_premium_realization_status_candidate_v1(o.id,o.owner_id) as current_status
 from public.studio_premium_orders_candidate_v1 o
 join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
 left join public.studio_premium_receipts_candidate_v1 r on r.order_id=o.id
 left join public.studio_premium_net_candidate_v1 n on n.order_id=o.id
 left join public.studio_premium_realization_candidate_v1 z on z.order_id=o.id
 where (f.product_key='studio_extra_projects' or public.studio_sector_finance_product_candidate_v1(f.product_key)) and o.created_at>=v_start and o.created_at<=v_now
 )
 select jsonb_build_object('orders',count(*),'orderedGrossCents',coalesce(sum(price_cents),0),
 'confirmedOrders',count(*) filter(where receipt_state='confirmed'),
 'confirmedGrossCents',coalesce(sum(price_cents) filter(where receipt_state='confirmed'),0),
 'historicalVerifiedNetCents',coalesce(sum(net_cents),0),
 'historicalRealizedNetCents',coalesce(sum(realized_net_cents),0),
 'currentlyRealizedNetCents',coalesce(sum(realized_net_cents) filter(where current_status='realized'),0),
 'blockedRealizedNetCents',coalesce(sum(realized_net_cents) filter(where current_status is distinct from 'realized'),0),
 'reversedGrossCents',coalesce(sum(reversed_cents),0),
 'awaitingRelease',count(*) filter(where current_status='awaiting_release'),
 'awaitingDelivery',count(*) filter(where current_status='awaiting_delivery'),
 'awaitingCompletion',count(*) filter(where current_status='awaiting_completion'),
 'awaitingRecheck',count(*) filter(where current_status='awaiting_recheck'),
 'reviewOrBlocked',count(*) filter(where current_status in ('review','blocked')))
 into v_orders from cohort;
 select jsonb_build_object('sources',count(*),'historicalMicrocents',coalesce(sum(s.pool_microcents),0),
 'pendingMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='pending'),0),
 'unallocatedMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='unallocated'),0),
 'reversedMicrocents',coalesce(sum(s.pool_microcents) filter(where s.state='reversed'),0),
 'redeemableMicrocents',0,'availableCents',0)
 into v_pool from public.network_fee_package_sources_v1_1030 s
 join public.studio_premium_orders_candidate_v1 o on o.id=s.source_id
 where s.kind='studio_premium' and o.created_at>=v_start and o.created_at<=v_now;
 -- Direct commission records are never part of the collective fund or cash balance.
 select jsonb_build_object('configured',inviter_bps is not null,'accrualEnabled',enabled,
 'inviterBps',inviter_bps,'maturityDays',maturity_days,'termsApproved',terms_approved_at is not null and terms_reference is not null)
 into strict v_policy from public.studio_premium_direct_policy_candidate_v1 where singleton;
 select jsonb_build_object('awards',count(*),'historicalCents',coalesce(sum(a.bonus_cents),0),
 'pendingCents',coalesce(sum(a.bonus_cents) filter(where a.state='pending'),0),
 'reversedCents',coalesce(sum(a.bonus_cents) filter(where a.state='reversed'),0),
 'availableCents',0,'policy',v_policy)
 into v_direct from public.studio_premium_direct_awards_candidate_v1 a
 join public.studio_premium_orders_candidate_v1 o on o.id=a.order_id
 where o.created_at>=v_start and o.created_at<=v_now;
 return jsonb_build_object('source','studio_premium_admin_candidate_v1','readOnly',true,'moneyMoved',false,
 'periodBasis','order_created_at','from',v_start,'to',v_now,'controls',v_controls,'orders',v_orders,'pool',v_pool,'direct',v_direct,
 'currency','BRL','microcentsPerCent',1000000,'notBankBalance',true);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_capture_attribution_candidate_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare r uuid;b uuid;v_inviter uuid;v_state text;v_now timestamptz:=clock_timestamp();
begin
 -- Do not trust a caller-supplied timestamp as the upper attribution bound.
 -- Read both attribution systems in one MVCC snapshot.
 select (select referrer_user_id from public.referrals where referred_user_id=new.owner_id and created_at<=least(new.created_at,v_now)),
        (select inviter_user_id from public.network_module_invite_bindings_v1_1041 where referred_user_id=new.owner_id and bound_at<=least(new.created_at,v_now))
 into r,b;
 v_inviter:=coalesce(r,b);
 if r is not null and b is not null and r<>b then v_state:='conflict';v_inviter:=null;
 elsif v_inviter is null then v_state:='unattributed';
 elsif v_inviter=new.owner_id or not exists(select 1 from auth.users u where u.id=v_inviter and not u.is_anonymous and u.deleted_at is null
 and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
 and (u.banned_until is null or u.banned_until<=v_now))
 or exists(select 1 from public.platform_admins a where a.user_id=v_inviter and a.active) then v_state:='ineligible';v_inviter:=null;
 else v_state:='bound';end if;
 insert into public.studio_premium_attribution_candidate_v1(order_id,buyer_id,inviter_id,state,captured_at)
 values(new.id,new.owner_id,v_inviter,v_state,v_now);
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_direct_allocate_candidate_v1(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb; p public.studio_premium_direct_policy_candidate_v1%rowtype;
 a public.studio_premium_direct_awards_candidate_v1%rowtype; v_inviter uuid; v_net integer; v_bonus integer; v_order_at timestamptz; v_realized_at timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into a from public.studio_premium_direct_awards_candidate_v1 where order_id=p_order;
 if found then return jsonb_build_object('state',case when a.state='reversed' then 'reversed' else 'replayed' end,'moneyMoved',false);end if;
 select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton;
 if not p.enabled then return jsonb_build_object('state','disabled','moneyMoved',false);end if;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if s is null or s->>'inviterId' is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select o.created_at,r.realized_at into strict v_order_at,v_realized_at from public.studio_premium_orders_candidate_v1 o join public.studio_premium_realization_candidate_v1 r on r.order_id=o.id where o.id=p_order;
 if v_order_at<p.effective_after or v_order_at<p.terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 v_inviter:=(s->>'inviterId')::uuid;v_net:=(s->>'realizedNetCents')::integer;
 v_bonus:=floor(v_net::numeric*p.inviter_bps/10000)::integer;
 if v_bonus<=0 then return jsonb_build_object('state','below_cent','moneyMoved',false);end if;
 insert into public.studio_premium_direct_awards_candidate_v1(order_id,buyer_id,inviter_id,realized_net_cents,inviter_bps,bonus_cents,proof_reference,terms_reference,maturity_at)
 values(p_order,(s->>'buyerId')::uuid,v_inviter,v_net,p.inviter_bps,v_bonus,s->>'receiptReference',p.terms_reference,v_realized_at+make_interval(days=>p.maturity_days));
 return jsonb_build_object('state','pending','moneyMoved',false,'redemptionAuthorized',false);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_pool_allocate_candidate_v1(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb; previous public.network_fee_package_sources_v1_1030%rowtype;
 v_members uuid[]; v_count integer; v_pool bigint; v_written integer:=0; v_allocated numeric;
 v_buyer uuid; v_close timestamptz; v_earned timestamptz; v_order_at timestamptz;
 v_policy public.studio_premium_controls_candidate_v1%rowtype;v_recorded timestamptz;
begin
 if p_order is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into previous from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=p_order for update;
 s:=public.studio_premium_network_source_candidate_v1(p_order);
 if previous.source_id is not null then
  if previous.state='reversed' then return jsonb_build_object('state','reversed','moneyMoved',false);end if;
  -- Review/adverse evidence is terminal for this candidate allocation.
  -- A disabled gate alone is not evidence of a refund.
  if exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order)
   or exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
   or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0)) then
   update public.network_fee_package_sources_v1_1030 set state='reversed',reversed_at=clock_timestamp()
    where kind='studio_premium' and source_id=p_order;
   return jsonb_build_object('state','reversed','moneyMoved',false);
  end if;
  return jsonb_build_object('state','replayed','moneyMoved',false);
 end if;
 select * into strict v_policy from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not (v_policy.pool_enabled and v_policy.realization_enabled and v_policy.net_enabled) then
  return jsonb_build_object('state','disabled','moneyMoved',false);
 end if;
 if s is null then return jsonb_build_object('state','unavailable','moneyMoved',false);end if;
 select created_at into strict v_order_at from public.studio_premium_orders_candidate_v1 where id=p_order;
 if v_order_at<v_policy.pool_effective_after or v_order_at<v_policy.pool_terms_approved_at then return jsonb_build_object('state','outside_policy','moneyMoved',false);end if;
 if s->>'windowClosed' is distinct from 'true' then return jsonb_build_object('state','awaiting_close','moneyMoved',false);end if;
 v_pool:=(s->>'poolMicrocents')::bigint;v_buyer:=(s->>'buyerId')::uuid;
 v_close:=(s->>'closedAt')::timestamptz;v_earned:=(s->>'earnedAt')::timestamptz;
 if v_pool<=0 or v_pool<>(s->>'realizedNetCents')::bigint*100000 then raise exception 'STUDIO_POOL_ECONOMICS';end if;
 select array_agg(user_id order by user_id) into v_members from (
  select distinct v.user_id from public.network_member_visits_v1_1030 v
  join auth.users u on u.id=v.user_id and not u.is_anonymous and u.deleted_at is null
  and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  and (u.banned_until is null or u.banned_until<clock_timestamp())
  where v.last_visit_at>v_close-interval '24 hours' and v.last_visit_at<=v_close
  and v.user_id<>v_buyer and not exists(select 1 from public.platform_admins a where a.user_id=v.user_id and a.active)
 ) members;
 v_count:=coalesce(array_length(v_members,1),0);
 insert into public.network_fee_package_sources_v1_1030(kind,source_id,buyer_user_id,merchant_id,credit_entry_id,gross_cents,net_cents,fee_credit_cents,pool_microcents,attributed_at,closed_at,receipt_reference,state,referrer_user_id)
 values('studio_premium',p_order,v_buyer,null,null,(s->>'grossCents')::bigint,(s->>'realizedNetCents')::bigint,(s->>'grossCents')::bigint,v_pool,v_earned,v_close,s->>'receiptReference',case when v_count>0 then 'pending' else 'unallocated' end,null);
 v_recorded:=clock_timestamp();
 insert into public.studio_premium_pool_policy_snapshot_candidate_v1(order_id,terms_reference,effective_after,terms_approved_at,maturity_days,closed_at,recorded_at,maturity_at)
 values(p_order,v_policy.pool_terms_reference,v_policy.pool_effective_after,v_policy.pool_terms_approved_at,v_policy.pool_maturity_days,v_close,v_recorded,greatest(v_recorded,v_close)+make_interval(days=>v_policy.pool_maturity_days));
 -- A single set-based insert conserves integer microcents, including
 -- cases where a very small pool cannot grant a positive share to everyone.
 if v_count>0 then
  insert into public.network_fee_package_awards_v1_1030(kind,source_id,user_id,equal_microcents,inviter_microcents)
  select 'studio_premium',p_order,q.user_id,q.share,0
  from (select m.user_id,v_pool/v_count+case when m.ordinal<=mod(v_pool,v_count) then 1 else 0 end as share
        from unnest(v_members) with ordinality as m(user_id,ordinal)) q
  where q.share>0;
  get diagnostics v_written=row_count;
 end if;
 select coalesce(sum(equal_microcents+inviter_microcents),0) into v_allocated
 from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=p_order;
 if v_allocated<>(case when v_count>0 then v_pool else 0 end) or v_written<>least(v_count::bigint,v_pool) then
  raise exception 'STUDIO_POOL_CONSERVATION';
 end if;
 return jsonb_build_object('state',case when v_count>0 then 'pending' else 'unallocated' end,'awards',v_written,'moneyMoved',false,'redemptionAuthorized',false);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_direct_adverse_guard_candidate_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.studio_premium_direct_awards_candidate_v1 set state='reversed',reversed_at=clock_timestamp()
 where order_id=new.order_id and state='pending';
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_pool_adverse_guard_candidate_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if tg_table_name<>'studio_premium_net_review_candidate_v1' then
  if new.state not in ('held','revoked') and new.reversed_cents=0 then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 update public.network_fee_package_sources_v1_1030
 set state='reversed',reversed_at=clock_timestamp(),matured_at=null
 where kind='studio_premium' and source_id=new.order_id and state<>'reversed';
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_allocate_rechecked_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare v_direct jsonb;v_pool jsonb;
begin
 if p_order is null or p_owner is null then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 if public.studio_premium_realization_status_candidate_v1(p_order,p_owner) is distinct from 'realized' then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 if public.studio_premium_realize_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference) is distinct from 'replayed' then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_pool:=public.studio_premium_pool_allocate_candidate_v1(p_order);
 v_direct:=public.studio_premium_direct_allocate_candidate_v1(p_order);
 return jsonb_build_object('state','allocation_checked','pool',v_pool->>'state','direct',v_direct->>'state','moneyMoved',false,'redemptionAuthorized',false);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_benefit_recheck_candidate_v1(p_order uuid, p_owner uuid, p_seller text, p_payment text, p_reference text, p_gross integer, p_net integer, p_release timestamp with time zone, p_report_sha text, p_evidence_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare v_source jsonb; v_realization text; v_direct text:='not_allocated';v_pool text:='not_allocated';
 a public.studio_premium_direct_awards_candidate_v1%rowtype;
 s public.network_fee_package_sources_v1_1030%rowtype;
 p public.studio_premium_direct_policy_candidate_v1%rowtype;
 c public.studio_premium_controls_candidate_v1%rowtype;
 h public.studio_premium_pool_policy_snapshot_candidate_v1%rowtype;
 v_now timestamptz;v_awards numeric;v_order_created timestamptz;
begin
 if p_order is null or p_owner is null then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select created_at into v_order_created from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then return jsonb_build_object('state','unavailable','moneyMoved',false,'redemptionAuthorized',false);end if;
 select * into a from public.studio_premium_direct_awards_candidate_v1 where order_id=p_order;
 select * into s from public.network_fee_package_sources_v1_1030 where kind='studio_premium' and source_id=p_order;
 if a.order_id is null and s.source_id is null then return jsonb_build_object('state','not_allocated','moneyMoved',false,'redemptionAuthorized',false);end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and (state in ('held','revoked') or reversed_cents>0))
 or exists(select 1 from public.studio_premium_net_review_candidate_v1 where order_id=p_order)
 then return jsonb_build_object('state','blocked','moneyMoved',false,'redemptionAuthorized',false);end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and net_enabled and realization_enabled)
 then return jsonb_build_object('state','disabled','moneyMoved',false,'redemptionAuthorized',false);end if;
 -- Existing realized source only: never use this endpoint to realize a new order.
 if public.studio_premium_realization_status_candidate_v1(p_order,p_owner) is distinct from 'realized'
 then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_realization:=public.studio_premium_realize_candidate_v1(p_order,p_owner,p_seller,p_payment,p_reference,p_gross,p_net,p_release,p_report_sha,p_evidence_reference);
 if v_realization is distinct from 'replayed'
 then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_source:=public.studio_premium_network_source_candidate_v1(p_order);
 if v_source is null then return jsonb_build_object('state','review','moneyMoved',false,'redemptionAuthorized',false);end if;
 v_now:=clock_timestamp();
 if a.order_id is not null then
  select * into strict p from public.studio_premium_direct_policy_candidate_v1 where singleton;
  v_direct:=case when a.state='reversed' then 'reversed'
    when a.buyer_id is distinct from p_owner or a.inviter_id::text is distinct from v_source->>'inviterId'
      or a.realized_net_cents is distinct from (v_source->>'realizedNetCents')::integer
      or a.proof_reference is distinct from v_source->>'receiptReference' then 'review'
    when not p.enabled then 'policy_paused'
    when p.terms_reference is distinct from a.terms_reference or p.inviter_bps is distinct from a.inviter_bps or p.effective_after is null or p.terms_approved_at is null or v_order_created<p.effective_after or v_order_created<p.terms_approved_at then 'policy_review'
    when a.maturity_at>v_now then 'awaiting_maturity'
    else 'ready_for_release_review' end;
 end if;
 if s.source_id is not null then
  select * into strict c from public.studio_premium_controls_candidate_v1 where singleton for share;
  select * into h from public.studio_premium_pool_policy_snapshot_candidate_v1 where order_id=p_order;
  select coalesce(sum(equal_microcents+inviter_microcents),0) into v_awards from public.network_fee_package_awards_v1_1030 where kind='studio_premium' and source_id=p_order;
  v_pool:=case when s.state='reversed' then 'reversed'
    when s.buyer_user_id is distinct from p_owner or s.net_cents is distinct from (v_source->>'realizedNetCents')::bigint
      or s.receipt_reference is distinct from v_source->>'receiptReference'
      or s.pool_microcents is distinct from (v_source->>'poolMicrocents')::bigint
      or v_awards<>(case when s.state='unallocated' then 0 else s.pool_microcents end) then 'review'
    when h.order_id is null or h.closed_at is distinct from s.closed_at then 'review'
    when s.state='unallocated' then 'unallocated'
    when not c.pool_enabled then 'policy_paused'
    when c.pool_terms_reference is distinct from h.terms_reference or c.pool_effective_after is distinct from h.effective_after or c.pool_terms_approved_at is distinct from h.terms_approved_at or c.pool_maturity_days is distinct from h.maturity_days or v_order_created<h.effective_after then 'policy_review'
    when h.maturity_at>v_now then 'awaiting_maturity'
    else 'ready_for_release_review' end;
 end if;
 return jsonb_build_object('state','proof_rechecked','direct',v_direct,'pool',v_pool,'moneyMoved',false,'redemptionAuthorized',false);
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_anchor_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare a public.studio_premium_receipt_anchors_candidate_v1%rowtype; v_reference text;
begin
 if p_order is null or p_owner is null or p_seller is null or p_seller !~ '^[0-9]{4,20}$' then raise exception 'PREMIUM_INVALID_ANCHOR';end if;
 if not exists(select 1 from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner) then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED';end if;
 v_reference:='tamao-studio-premium-'||replace(p_order::text,'-','');
 insert into public.studio_premium_receipt_anchors_candidate_v1(order_id,external_reference,seller_id) values(p_order,v_reference,p_seller) on conflict(order_id) do nothing;
 select * into strict a from public.studio_premium_receipt_anchors_candidate_v1 where order_id=p_order;
 if a.seller_id<>p_seller or a.external_reference<>v_reference then raise exception 'PREMIUM_ANCHOR_CONFLICT';end if;
 return a.external_reference;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_claim_issuance_candidate_v1(p_order uuid, p_owner uuid, p_seller text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_order is null or p_owner is null or p_seller is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select x.* into o from public.studio_premium_orders_candidate_v1 x
 join public.studio_premium_receipt_anchors_candidate_v1 a on a.order_id=x.id
 where x.id=p_order and x.owner_id=p_owner and a.seller_id=p_seller;
 if not found then return 'unavailable';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 if not found then return 'unavailable';end if;
 if f.product_key<>'studio_extra_projects' then
  -- Same approval/cardinality checks as the guarded writer. No legacy
  -- advanced design/page insights or arbitrary product key accepted.
  lock table public.studio_premium_offers_candidate_v1 in share mode;
  lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
  perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
  if not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and enabled and checkout_ready) then return 'disabled';end if;
  if not exists(select 1 from public.studio_sector_approved_offer_candidate_v1(f.product_key) a where a.id=f.id and a.policy_version=f.policy_version and a.terms_version=o.terms_version and a.price_cents=f.price_cents) then return 'unavailable';end if;
 end if;
 if exists(select 1 from public.studio_premium_issuance_claims_candidate_v1 where order_id=p_order) then return 'existing';end if;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then return 'disabled';end if;
 if o.created_at>clock_timestamp() or o.created_at+interval '24 hours'<=clock_timestamp()+interval '31 minutes' then return 'expired';end if;
 if exists(select 1 from public.studio_premium_receipts_candidate_v1 where order_id=p_order)
 or exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order) then return 'existing';end if;
 insert into public.studio_premium_issuance_claims_candidate_v1(order_id) values(p_order) on conflict do nothing;
 if not found then return 'existing';end if;
 return 'acquired';
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_intent_candidate_v1(p_owner uuid, p_key uuid, p_offer uuid, p_terms text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
begin
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled) then raise exception 'PREMIUM_DISABLED'; end if;
 if p_owner is null or p_key is null or p_offer is null or p_terms is null then raise exception 'PREMIUM_INVALID_INTENT';end if;
 select * into f from public.studio_premium_offers_candidate_v1 where id=p_offer;
 if not found or p_terms<>f.terms_version then raise exception 'PREMIUM_OFFER_MISMATCH';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version)
 values(p_owner,p_key,p_offer,p_terms) on conflict(owner_id,request_key) do nothing;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if not found or o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'PREMIUM_REPLAY_CONFLICT';end if;
 return o.id;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_sector_block_unimplemented_grant_candidate_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if new.state='active' and exists(select 1 from public.studio_premium_orders_candidate_v1 o join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id where o.id=new.order_id and f.product_key not in ('studio_extra_projects','studio_advanced_design','studio_page_insights')) and not exists(
  select 1 from public.studio_sector_package_delivery_candidate_v1 d
  join public.studio_premium_orders_candidate_v1 o on o.id=d.order_id
  join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
  where d.order_id=new.order_id and d.product_key=f.product_key and d.provider_payment_id=new.provider_payment_id
 ) then raise exception 'SECTOR_DELIVERY_NOT_IMPLEMENTED';end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_require_receipt_candidate_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare r public.studio_premium_receipts_candidate_v1%rowtype;
begin
 if new.state<>'active' then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||new.order_id::text,0));
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=new.order_id;
 if not found or r.state<>'confirmed' or r.provider_payment_id<>new.provider_payment_id
 or r.reversed_cents<>0 or new.reversed_cents<>0 or new.delivered_at is null
 or r.confirmed_at is null or new.delivered_at<r.confirmed_at
 then raise exception 'PREMIUM_CONFIRMED_RECEIPT_REQUIRED';end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.studio_premium_apply_candidate_v1(p_order uuid, p_owner uuid, p_payment text, p_event text, p_action text, p_amount integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare o public.studio_premium_orders_candidate_v1%rowtype; f public.studio_premium_offers_candidate_v1%rowtype;
 g public.studio_premium_grants_candidate_v1%rowtype; e public.studio_premium_events_candidate_v1%rowtype; v_now timestamptz;
begin
 if p_order is null or p_owner is null or p_payment is null or length(p_payment) not between 1 and 160 or p_event is null or length(p_event) not between 1 and 160 or p_action is null or p_action not in ('deliver','hold','reverse') or p_amount is null or p_amount<0 then raise exception 'PREMIUM_INVALID_EVENT';end if;
 -- Advisory lock avoids granting UPDATE on immutable orders; the function is
 -- the only candidate mutation path; unique payment/event keys fence replay.
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 v_now:=clock_timestamp();
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then raise exception 'PREMIUM_ORDER_MISMATCH';end if;
 select * into strict f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 select * into e from public.studio_premium_events_candidate_v1 where event_id=p_event;
 if found then
  if e.order_id<>p_order or e.provider_payment_id<>p_payment or e.action<>p_action or e.amount_cents<>p_amount then raise exception 'PREMIUM_EVENT_CONFLICT';end if;
  return 'replayed';
 end if;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if p_action='deliver' then
  if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled) then raise exception 'PREMIUM_DISABLED';end if;
  if p_amount<>f.price_cents then raise exception 'PREMIUM_AMOUNT_MISMATCH';end if;
  if g.order_id is not null then raise exception 'PREMIUM_ALREADY_DELIVERED';end if;
  insert into public.studio_premium_grants_candidate_v1(order_id,provider_payment_id,delivered_at,expires_at,state)
  values(p_order,p_payment,v_now,v_now+make_interval(days=>f.duration_days),'active');
 else
  -- A reversal before delivery creates a durable denial rather than allowing
  -- a late success notification to grant access. Full refund is terminal.
  if p_amount>f.price_cents or (p_action='reverse' and p_amount=0) or (p_action='hold' and p_amount<>0) then raise exception 'PREMIUM_AMOUNT_MISMATCH';end if;
  if g.order_id is null then
   insert into public.studio_premium_grants_candidate_v1(order_id,provider_payment_id,delivered_at,expires_at,state,reversed_cents)
   values(p_order,p_payment,null,null,case when p_amount=f.price_cents then 'revoked' else 'held' end,p_amount);
  else
   if g.provider_payment_id<>p_payment or (p_action='reverse' and p_amount<g.reversed_cents) then raise exception 'PREMIUM_REVERSAL_MISMATCH';end if;
   update public.studio_premium_grants_candidate_v1 set state=case when g.state='revoked' or p_amount=f.price_cents then 'revoked' else 'held' end,
    reversed_cents=greatest(g.reversed_cents,p_amount) where order_id=p_order;
  end if;
 end if;
 insert into public.studio_premium_events_candidate_v1(event_id,order_id,action,provider_payment_id,amount_cents) values(p_event,p_order,p_action,p_payment,p_amount);
 return 'applied';
end $function$;

CREATE OR REPLACE FUNCTION studio_premium_intent_private.studio_sector_intent_candidate_v1(p_owner uuid, p_key uuid, p_offer uuid, p_product text, p_policy text, p_terms text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare f record;o public.studio_premium_orders_candidate_v1%rowtype;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_owner is null or p_key is null or p_offer is null or p_product is null or p_policy is null or p_terms is null then raise exception 'SECTOR_INVALID_INTENT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium-intent-owner:'||p_owner::text,0));
 if not exists(select 1 from auth.users u where u.id=p_owner and u.is_anonymous=false and u.email_confirmed_at is not null and u.email_confirmed_at<=clock_timestamp() and nullif(u.email,'') is not null) then raise exception 'SECTOR_IDENTITY';end if;
 -- Serialize operator changes to gates/approvals with order creation.
 -- Protect the approved-offer cardinality against concurrent insertion/revocation.
 lock table public.studio_premium_offers_candidate_v1 in share mode;
 lock table public.studio_sector_offer_approval_candidate_v1 in share mode;
 perform 1 from public.studio_sector_intent_control_candidate_v1 where singleton for share;
 perform 1 from public.studio_premium_controls_candidate_v1 where singleton for share;
 perform 1 from public.studio_sector_offer_approval_candidate_v1 where offer_id=p_offer for share;
 select * into f from public.studio_sector_approved_offer_candidate_v1(p_product);
 if not found or f.id<>p_offer or f.policy_version<>p_policy or f.terms_version<>p_terms then raise exception 'SECTOR_OFFER_UNAVAILABLE';end if;
 select * into o from public.studio_premium_orders_candidate_v1 where owner_id=p_owner and request_key=p_key;
 if found then
  if o.offer_id<>p_offer or o.terms_version<>p_terms then raise exception 'SECTOR_REPLAY_CONFLICT';end if;
  return o.id;
 end if;
 -- Conservative: only one order per exact product until repeat-purchase/
 -- abandonment rules are approved. Do not charge for an unimplemented renewal.
 if exists(select 1 from public.studio_premium_orders_candidate_v1 prior join public.studio_premium_offers_candidate_v1 pf on pf.id=prior.offer_id where prior.owner_id=p_owner and pf.product_key=p_product) then raise exception 'SECTOR_ORDER_EXISTS';end if;
 insert into public.studio_premium_orders_candidate_v1(owner_id,request_key,offer_id,terms_version) values(p_owner,p_key,p_offer,p_terms) returning id into o.id;
 return o.id;
end $function$;
CREATE TRIGGER studio_premium_direct_grant_adverse_candidate AFTER INSERT OR UPDATE OF state, reversed_cents ON public.studio_premium_grants_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_direct_adverse_guard_candidate_v1();
CREATE TRIGGER studio_premium_pool_grant_adverse_candidate AFTER INSERT OR UPDATE OF state, reversed_cents ON public.studio_premium_grants_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_pool_adverse_guard_candidate_v1();
CREATE TRIGGER studio_premium_require_receipt_candidate BEFORE INSERT OR UPDATE ON public.studio_premium_grants_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_require_receipt_candidate_v1();
CREATE TRIGGER studio_sector_block_unimplemented_grant BEFORE INSERT OR UPDATE ON public.studio_premium_grants_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_sector_block_unimplemented_grant_candidate_v1();
CREATE TRIGGER studio_premium_direct_net_review_candidate AFTER INSERT ON public.studio_premium_net_review_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_direct_adverse_guard_candidate_v1();
CREATE TRIGGER studio_premium_pool_net_review_candidate AFTER INSERT ON public.studio_premium_net_review_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_pool_adverse_guard_candidate_v1();
CREATE TRIGGER studio_premium_capture_attribution_candidate AFTER INSERT ON public.studio_premium_orders_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_capture_attribution_candidate_v1();
CREATE TRIGGER studio_premium_direct_receipt_adverse_candidate AFTER INSERT OR UPDATE OF state, reversed_cents ON public.studio_premium_receipts_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_direct_adverse_guard_candidate_v1();
CREATE TRIGGER studio_premium_pool_receipt_adverse_candidate AFTER INSERT OR UPDATE OF state, reversed_cents ON public.studio_premium_receipts_candidate_v1 FOR EACH ROW EXECUTE FUNCTION public.studio_premium_pool_adverse_guard_candidate_v1();
-- Match the production service-only RPC exposure in this fixture.
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.studio_premium_net_context_candidate_v1(uuid,uuid),public.studio_premium_net_status_candidate_v1(uuid,uuid),public.studio_premium_realization_status_candidate_v1(uuid,uuid) to service_role;
update public.studio_premium_controls_candidate_v1 set pool_effective_after='2000-01-01',pool_terms_approved_at='2000-01-01',pool_terms_reference='fixture-only';
update public.studio_premium_direct_policy_candidate_v1 set effective_after='2000-01-01',terms_approved_at='2000-01-01',terms_reference='fixture-only';
