-- Commercial release, separate from route installation. Use only after a
-- successful receiver check, verified public route and approved price schedule.
-- This single statement never creates or submits a payment.
do $release$
declare ref text; seller text; cancellation text; plan record; offer uuid; body text; digest text;
 version_id constant text:='publica-20261227-v1';
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
 perform 1 from public.studio_publica_control_v1 where singleton and workspace_enabled and not sales_enabled
 and finance_ready and recovery_enabled and recovery_checked_at>clock_timestamp()-interval '10 minutes'
 and recovery_checked_at<=clock_timestamp() for update;
 if not found or not exists(select 1 from cron.job where jobname='tamao-studio-publica-recovery-v1' and active
    and command='select public.studio_publica_dispatch_tick_v1()' and schedule='* * * * *')
 or not exists(select 1 from public.platform_admins a where public.studio_publica_moderator_allowed_v1(a.user_id))
 or exists(select 1 from public.studio_premium_offers_candidate_v1 where starts_with(product_key,'studio_publica_'))
 or exists(select 1 from public.studio_sector_offer_approval_candidate_v1 where starts_with(product_key,'studio_publica_'))
 then raise exception 'PUBLICA_RELEASE_NOT_READY';end if;
 -- Use the same previously approved Studio seller, support and refund policy
 -- without duplicating personal details or customer identifiers in Git.
 select terms_body into strict ref from public.studio_sector_offer_approval_candidate_v1
 where product_key='studio_micro_criar_cardapio' and policy_version='studio-20261214-v1'
 and terms_version='studio-20261214-v1' and approved_at<=statement_timestamp() and revoked_at is null
 and approval_sha256=encode(sha256(convert_to(terms_body,'UTF8')),'hex') for share;
 seller:=split_part(split_part(ref,E'\n\nVendedor\n',2),E'\n\nEntrega\n',1);
 cancellation:=split_part(split_part(ref,E'\n\nCancelamento e reembolso\n',2),E'\n\nVersão dos termos',1);
 if length(btrim(seller))<10 or strpos(seller,E'\n\nAtendimento\n')=0 or strpos(seller,'contato@tamao.com.br')=0
 or strpos(seller,'https://tamao.com.br/#contact')=0 or strpos(ref,E'\n\nEntrega\n')=0
 or length(btrim(cancellation))<50 or strpos(ref,E'\n\nVersão dos termos')=0 then raise exception 'PUBLICA_TERMS_SOURCE';end if;
 for plan in select * from (values ('studio_publica_30',30,290),('studio_publica_90',90,690),('studio_publica_365',365,2490)) v(product,days,cents)
 loop
  body:=format($terms$TAMÃO Publica · Hospedagem de uma página por %s dias

Valor total de R$ %s em um único Pix. Sem renovação automática. As ferramentas gratuitas, o arquivo HTML e o projeto editável continuam disponíveis sem contratar hospedagem.

Vendedor
%s

Entrega e prazo
O plano vale para uma página aprovada, no endereço indicado antes da compra. Após a confirmação do Pix, consulte Minhas páginas na mesma conta. O prazo começa quando o serviço é liberado. Se houver dias contratados, a renovação começa ao final do período atual e mantém o endereço. Ao vencer, a página deixa de ser exibida até nova contratação.

Conteúdo e privacidade
O endereço pode ser acessado por quem tiver o link. Envie apenas conteúdo, imagens e contatos que você possa divulgar. A página admite até 6 MiB e os editores com itens aceitam até 12. As atualizações passam por revisão. A última versão aprovada continua disponível durante a análise se a vigência estiver ativa. Você pode retirar e retomar a página. A retirada voluntária não suspende o prazo.

O TAMÃO associa à sua conta as versões enviadas, a revisão, os registros do pedido, o aceite e a vigência. Registra contagens de carregamentos e denúncias. Guarde uma cópia do projeto no aparelho. Podemos bloquear páginas com fraude, abuso, violação de direitos ou de privacidade. Estorno ou contestação pode suspender o acesso. Para pedir revisão, use o atendimento.

Cancelamento e reembolso
%s

Versão dos termos · %s · Política · %s$terms$,plan.days,(plan.cents/100)::text||','||lpad((plan.cents%100)::text,2,'0'),seller,cancellation,version_id,version_id);
  digest:=encode(sha256(convert_to(body,'UTF8')),'hex');
  offer:=gen_random_uuid();
  insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days)
   values(offer,plan.product,version_id,version_id,plan.cents,plan.days);
  insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,approval_sha256,approved_at,terms_body)
   values(offer,plan.product,version_id,version_id,plan.cents,plan.days,digest,statement_timestamp(),body);
 end loop;
 update public.studio_publica_control_v1 set sales_enabled=true where singleton;
 for plan in select * from public.studio_sector_offer_approval_candidate_v1 where starts_with(product_key,'studio_publica_') loop
  if public.studio_publica_offer_v1(plan.product_key)->>'id' is distinct from plan.offer_id::text
  or public.studio_sector_finance_product_candidate_v1(plan.product_key)
  then raise exception 'PUBLICA_CATALOG_UNAVAILABLE';end if;
 end loop;
end $release$;
