-- Atomic consent rollover. Never edit an agreed price, body or stored order.
-- Run after the refund probe and Cloudflare release. No money movement.
do $release$
declare old record; body text; version_id constant text:='publica-20261228-v2'; k int:=0; new_id uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('studio-publica-install-v1',0));
 lock table public.studio_publica_pages_v1 in share mode nowait;
 lock table public.studio_premium_offers_candidate_v1 in share row exclusive mode nowait;
 lock table public.studio_sector_offer_approval_candidate_v1 in share row exclusive mode nowait;
 perform 1 from public.studio_publica_control_v1 where singleton and not prepay_enabled and sales_enabled and workspace_enabled
  and recovery_enabled and finance_ready and public.studio_publica_refunds_ready_v2() for update;
 if not found or not exists(select 1 from cron.job where jobname='tamao-studio-publica-recovery-v1' and active and schedule='* * * * *'
   and command='select public.studio_publica_dispatch_tick_v1()')
  or exists(select 1 from public.studio_publica_pages_v1 where approved_revision is null and pending_revision is not null)
  or exists(select 1 from public.studio_publica_bindings_v1 b where not exists(select 1 from public.studio_publica_terms_v1 t where t.order_id=b.order_id))
 then raise exception 'PUBLICA_PREPAY_NOT_READY';end if;
 for old in select * from public.studio_sector_offer_approval_candidate_v1
  where product_key in ('studio_publica_30','studio_publica_90','studio_publica_365') and revoked_at is null and terms_version='publica-20261227-v1' for update
 loop
  if public.studio_publica_offer_v1(old.product_key)->>'id' is distinct from old.offer_id::text
   or strpos(old.terms_body,E'\n\nEntrega e prazo\n')=0 or strpos(old.terms_body,E'\n\nConteúdo e privacidade\n')=0
   or strpos(old.terms_body,E'\n\nCancelamento e reembolso\n')=0 then raise exception 'PUBLICA_OLD_CONSENT_DRIFT';end if;
  body:=split_part(old.terms_body,E'\n\nEntrega e prazo\n',1)||$terms$

Pagamento, análise e prazo
Na primeira publicação, verifique o conteúdo e pague por Pix antes da análise humana. A verificação técnica do arquivo não garante aprovação. A análise começa com o pagamento confirmado. O conteúdo em análise fica reservado e não é exibido ao público.

Na aprovação, a hospedagem é liberada pelo prazo integral contratado. A espera pela análise não consome dias. Em caso de recusa da primeira publicação, solicitamos imediatamente a devolução integral para a conta de origem do Pix. A confirmação depende do processamento pelo Mercado Pago e pela instituição financeira. Acompanhe o pedido em Minhas páginas. Se houver falha, fale com o atendimento.

Quando a página já foi aprovada, renovar preserva o endereço e os dias restantes. A nova vigência começa no fim da atual ou na liberação do serviço, se estiver vencido. Ao vencer, a página deixa de ser exibida até nova contratação. Alterar o conteúdo não gera cobrança adicional. A recusa de uma alteração mantém a versão aprovada e a vigência em curso.

Conteúdo e privacidade
$terms$||replace(split_part(old.terms_body,E'\n\nConteúdo e privacidade\n',2),'publica-20261227-v1',version_id);
  new_id:=gen_random_uuid();
  update public.studio_sector_offer_approval_candidate_v1 set revoked_at=clock_timestamp() where offer_id=old.offer_id;
  insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days)
   values(new_id,old.product_key,version_id,version_id,old.price_cents,old.duration_days);
  insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,terms_body,approval_sha256,approved_at)
   values(new_id,old.product_key,version_id,version_id,old.price_cents,old.duration_days,body,encode(sha256(convert_to(body,'UTF8')),'hex'),statement_timestamp());
  k:=k+1;
 end loop;
 if k<>3 then raise exception 'PUBLICA_PREPAY_COUNT';end if;
 update public.studio_publica_control_v1 set prepay_enabled=true where singleton;
 for old in select unnest(array['studio_publica_30','studio_publica_90','studio_publica_365']) as product_key loop
  if public.studio_publica_offer_v1(old.product_key)->>'termsVersion' is distinct from version_id then raise exception 'PUBLICA_PREPAY_CLOSED';end if;
 end loop;
end $release$;
