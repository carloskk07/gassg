-- A throwaway database representing the existing Studio account and seller.
do $$ begin
 if current_database()<>'publica_release' or to_regclass('public.publica_fixture_finance') is null
 then raise exception 'ISOLATED_PUBLICA_FIXTURE_REQUIRED';end if;
end $$;
create schema cron;
create table cron.job(jobname text primary key,schedule text,command text,active boolean default true);
create function cron.schedule(text,text,text) returns bigint language sql as $$
 insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning 1::bigint
$$;
do $$
declare moderator uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
body text:=E'Teste\n\nVendedor\nLoja de exemplo\n\nAtendimento\ncontato@tamao.com.br · https://tamao.com.br/#contact\n\nEntrega\nTexto específico de outro produto.\n\nCancelamento e reembolso\nAtendimento de teste para comprovar a manutenção desta seção do Studio.\n\nVersão dos termos · studio-20261214-v1';
begin
 insert into auth.users(id,email_confirmed_at) values(moderator,statement_timestamp());
 insert into public.platform_admins values(moderator,true,'superadmin');
 insert into public.studio_premium_offers_candidate_v1 values(f,'studio_micro_criar_cardapio','studio-20261214-v1','studio-20261214-v1',390,30);
 insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,approval_sha256,approved_at,terms_body)
 values(f,'studio_micro_criar_cardapio','studio-20261214-v1','studio-20261214-v1',390,30,encode(sha256(convert_to(body,'UTF8')),'hex'),statement_timestamp(),body);
end $$;
