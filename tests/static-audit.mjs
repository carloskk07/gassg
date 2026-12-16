import {readMercadoPagoWebhookSource} from './helpers/mercadopago-webhook-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

await import('./inline-handler-safety.mjs');

const root=path.resolve(new URL('..',import.meta.url).pathname);
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const exists=p=>fs.existsSync(path.join(root,p));

for(const name of fs.readdirSync(path.join(root,'supabase','migrations'))){
  if(!name.endsWith('.sql'))continue;
  const sql=read(path.join('supabase','migrations',name));
  assert.ok(!/^\\s*\\$function\\$\\s*$/m.test(sql),`migration ${name} possui terminador $function$ sem ponto e vírgula`);
}

const html=read('index.html');
const refs=[...html.matchAll(/(?:src|href)="(\.\/[^"#?]+)"/g)].map(m=>m[1].replace(/^\.\//,''));
for(const ref of refs) assert.ok(exists(ref),`asset ausente no index: ${ref}`);

const manifest=JSON.parse(read('manifest.webmanifest'));
for(const icon of manifest.icons||[]) assert.ok(exists(icon.src.replace(/^\.\//,'')),`ícone do manifest ausente: ${icon.src}`);
assert.equal(manifest.short_name,'TAMÃO','PWA deve expor a nova marca pública');
assert.equal(manifest.theme_color,'#0d6b4b','manifest deve usar o verde institucional TAMÃO');
assert.match(html,/TAMÃO — Pediu\? Tá na mão\./,'title deve carregar marca e assinatura');

const sw=read('sw.js');
const swAssets=[...sw.matchAll(/'\.\/([^']*)'/g)].map(m=>m[1]).filter(Boolean);
for(const asset of swAssets){
  if(asset.includes('#')) continue;
  assert.ok(exists(asset),`asset do service worker ausente: ${asset}`);
}

const customer=read('js/customer.js');
const merchant=read('js/merchant.js');
const driverOffline=read('js/merchant-offline-delivery.js');
assert.ok(merchant.includes("replace('/js/merchant.js','/js/merchant-offline-delivery.js')"),'driver offline helper must load from the same pinned version as the merchant portal');
assert.ok(sw.includes("'./js/merchant-offline-delivery.js'"),'encrypted driver helper must be cached by official PWA');
assert.ok(driverOffline.includes("name:'AES-GCM'")&&driverOffline.includes("extractable===false")===false,'driver receipts must use authenticated encryption with a non-extractable key');
assert.ok(driverOffline.includes('merchantCompleteDeliveryLive')&&driverOffline.includes('authorizedOrder(id,{fresh:true})'),'offline replay must return to canonical server action and reread assignment/version');
const growth=read('js/growth.js');
const bootstrap=read('js/bootstrap.js');
const core=read('js/core.js');
const backend=read('js/backend.js');
const merchantBillingFlow=read('js/merchant-billing-flow.js');
const merchantMutations=read('js/merchant-mutations.js');
const pinnedSdk=backend.match(/const SUPABASE_BROWSER_URL='([^']+)'/)?.[1];
const cachedSdk=sw.match(/const AUTH_SDK_URL='([^']+)'/)?.[1];
assert.ok(pinnedSdk&&pinnedSdk===cachedSdk,'offline PWA may cache only the exact SRI-pinned public Auth SDK');
assert.ok(sw.includes("url.href===AUTH_SDK_URL?networkFirst(req):fetch(req)"),'only pinned public SDK is cached cross-origin');
const analytics=read('js/analytics.js');
const acquisition=read('js/acquisition.js');
const adminAcquisition=read('js/admin-acquisition.js');
const legal=read('js/legal.js');
const publicRequest=read('supabase/functions/submit-public-request/index.ts');
const publicRequestMigration=read('supabase/migrations/20261003194135_public_trust_channel_v1_50.sql');
const publicRetryIdempotency=read('supabase/migrations/20261005231500_public_retry_idempotency_v1_70_15.sql');
const leadRetryOrdering=read('supabase/migrations/20261006153000_lead_retry_ordering_v1_70_26.sql');
const leadCapture=read('supabase/functions/capture-prelaunch-lead/index.ts');
const leadMigration=read('supabase/migrations/20261003182954_prelaunch_acquisition_v1_49.sql');
const marketingCapture=read('supabase/functions/capture-marketing-event/index.ts');
const marketingMigration=read('supabase/migrations/20261003205752_first_party_prelaunch_analytics_v1_56.sql');
const admin=read('js/admin.js');
const financePolicy=read('supabase/migrations/20261001105000_financial_unit_economics_v1_6.sql');
const publicBuild=read('scripts/build-public-site.mjs');
const functionConfig=read('supabase/config.toml');
const livePortalWorkflow=read('.github/workflows/build-live-portals.yml');
const launchReadinessWorkflow=read('.github/workflows/launch-readiness.yml');
const remoteAdminTurnstile=read('tests/remote-admin-turnstile.mjs');
const remoteFinancePspReadiness=read('tests/remote-finance-psp-readiness.mjs');
const remoteDirectPaymentKillSwitch=read('tests/remote-direct-payment-kill-switch.mjs');
const auditWorkflow=read('.github/workflows/audit.yml');
const pagesWorkflow=read('.github/workflows/pages.yml');
const edgeFunctionAudit=read('scripts/audit-edge-functions.sh');
const netlifyConfig=read('netlify.toml');
const netlifyBuilder=read('scripts/build-netlify-portal.mjs');
const cloudflarePortalBuilder=read('scripts/build-cloudflare-portal.mjs');
const pilotBoundaryMigration=read('supabase/migrations/20261005071000_pilot_operation_boundary_v1_70_5.sql');
const orderLaunchRetryHardening=read('supabase/migrations/20261005105517_order_launch_mode_retry_hardening_v1_70_2.sql');
const orderReplayAuthority=read('supabase/migrations/20261005105701_order_idempotent_replay_authority_v1_70_2_1.sql');
const orderReplayReassert=read('supabase/migrations/20261005130000_reassert_order_idempotent_replay_v1_70_11.sql');
const firstRealPspPilotPreflight=read('supabase/migrations/20261010014500_first_real_psp_pilot_preflight_v1_146.sql');

assert.ok(!customer.includes('desktop-only" style="display:block"'),'desktop-only não pode ser forçado a display:block no mobile');
assert.ok(customer.includes('esc(o.address)'),'endereço do pedido deve ser escapado antes de entrar no HTML');
assert.ok(merchant.includes('esc(o.address)'),'endereço no painel da revenda deve ser escapado');
assert.ok(customer.includes('esc(o.supplierSnapshot.name)'),'nome do fornecedor deve ser escapado');
assert.ok(merchant.includes('esc(m.name)'),'nome da revenda deve ser escapado');
assert.ok(core.includes("const STORAGE='chama-sg-state-v2'"),'versão nova do storage deve estar ativa');
assert.ok(core.includes("return isLiveStateScope()?sessionStorage:localStorage"),'endereço/carrinho live devem permanecer tab-scoped em sessionStorage');
assert.ok(core.includes('freshLiveSeed'),'modo live não pode herdar carteira/endereço demonstrativo do localStorage');
assert.ok(backend.includes("storage:localStorage")&&backend.includes("storageKey:'chama-sg-customer-auth-v2'"),'cliente live deve persistir identidade anônima somente na origem dedicada');
assert.ok(backend.includes("localStorage.getItem(CHAMA_BACKEND.orderStorageKey)"),'pedido live precisa ser recuperável depois de fechar e reabrir o navegador');
assert.ok(!backend.includes("storageKey:'chama-sg-auth-v1'"),'chave legada compartilhada do cliente não pode voltar');
assert.ok(auditWorkflow.includes('run: bash scripts/audit-edge-functions.sh')&&pagesWorkflow.includes('run: bash scripts/audit-edge-functions.sh'),'Audit e GitHub Pages precisam compartilhar a mesma autoridade de auditoria das Edge Functions');
assert.ok(edgeFunctionAudit.includes('set -euo pipefail')&&edgeFunctionAudit.includes('deno check'),'autoridade compartilhada de Edge precisa falhar fechado e type-checkar todas as funções');
assert.ok(edgeFunctionAudit.includes('supabase/functions/billing-payment-webhook/index.ts)')&&edgeFunctionAudit.includes('x-tamao-signature')&&edgeFunctionAudit.includes('MAX_SKEW_SECONDS=300'),'auditoria compartilhada precisa reconhecer webhook HMAC público pelo contrato criptográfico, não por JWT de usuário');
assert.ok(edgeFunctionAudit.includes('supabase/functions/billing-payment-webhook-woovi/index.ts)')&&edgeFunctionAudit.includes('x-webhook-signature')&&edgeFunctionAudit.includes('RSASSA-PKCS1-v1_5')&&edgeFunctionAudit.includes('OPENPIX:CHARGE_COMPLETED'),'auditoria compartilhada precisa preservar o adapter Woovi para migração futura');
assert.ok(
  edgeFunctionAudit.includes('supabase/functions/billing-payment-webhook-mercadopago/index.ts')
  &&edgeFunctionAudit.includes('verifyMercadoPagoWebhook')
  &&edgeFunctionAudit.includes('merchant_sale_payment_attempts')
  &&edgeFunctionAudit.includes('route:"platform_billing"'),
  'auditoria compartilhada precisa reconhecer o único webhook Mercado Pago e seus dois domínios financeiros'
);
assert.ok(edgeFunctionAudit.includes('supabase/functions/merchant-billing-pix/index.ts)')&&edgeFunctionAudit.includes('merchant_billing_pix_charge_prepare_provider')&&edgeFunctionAudit.includes('BILLING_PIX_PROVIDER'),'auditoria compartilhada precisa manter criação Pix autenticada e neutra por PSP');
assert.ok(edgeFunctionAudit.includes('ADMIN_LIVE_ORIGIN="https://admin.tamao.com.br"')&&edgeFunctionAudit.includes('ADMIN_PAGES_ORIGIN="https://tamao-sg-admin.pages.dev"'),'autoridade compartilhada precisa preservar isolamento estrito do admin');
assert.ok(!pagesWorkflow.includes("grep -q 'auth.getUser' \"$f\""),'GitHub Pages não pode voltar a manter uma cópia divergente da regra genérica de autenticação Edge');
assert.ok(pagesWorkflow.includes('workflow_dispatch:'),'fallback GitHub Pages precisa continuar disponível por disparo manual');
assert.ok(!/^\s*push:/m.test(pagesWorkflow),'GitHub Pages legado não pode publicar automaticamente em push da main');
assert.ok(pagesWorkflow.includes('Legacy GitHub Pages fallback (manual)'),'workflow legado precisa declarar explicitamente sua função de fallback manual');

assert.ok(core.includes('ALLOWED='),'máquina de estados deve possuir autoridade explícita');
assert.ok(core.includes('MAX_PIN_FAILURES'),'PIN precisa de limite de tentativas');
assert.ok(core.includes('PRICE_FRESH_MS'),'preço precisa de validade explícita');
assert.ok(core.includes('scheduleStart>=scheduleNow+30*60*1000')&&core.includes('scheduleStart<=scheduleNow+72*60*60*1000'),'janela agendada persistida precisa expirar no browser antes de nova cotação');
assert.ok(core.includes('glpContainerKgForProductCode')&&core.includes('synchronizeGlpContainerCart'),'carrinho precisa sincronizar vasilhame com a quantidade de GLP');
assert.ok((customer.includes("p.hidden!==true")||customer.includes("p?.hidden!==true"))&&customer.includes('Vasilhame incluído na consulta'),'vasilhame deve ser SKU real mas não um contador manual no carrinho');
assert.ok(merchant.includes('merchantLiveAddContainer')&&merchant.includes('Formas de pagamento'),'painel da revenda precisa governar vasilhames e pagamentos');
assert.ok(backend.includes('paymentMethodUnavailable')&&backend.includes('paymentMethod:paymentMethodSnapshot'),'runtime cliente precisa recotar por forma de pagamento');
assert.ok(read('supabase/migrations/20261004161000_dynamic_product_registry_v1_66.sql').includes("'P'||g::text||'_CONTAINER'")&&read('supabase/functions/_shared/domain.js').includes("/^[A-Z][A-Z0-9_]{1,31}$/"),'SKU de vasilhame precisa existir no registro canônico e passar pela validação segura de formato');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('PAYMENT_METHOD_REQUIRED'),'revenda não pode ficar online sem forma de pagamento ativa');
assert.ok(core.includes('if(globalThis.__CHAMA_TEST__)'),'API de testes precisa estar protegida no site público');
assert.ok(core.includes('isValidCnpjShape'),'core precisa suportar validação estrutural do CNPJ atual');
assert.ok(!merchant.includes('.stock'),'UI da revenda não deve depender do campo legado stock');
assert.ok(growth.includes('referralCode'),'link de indicação deve usar código pessoal');
assert.ok(bootstrap.includes('home,learn,earn'),'router público precisa expor jornadas de descoberta e renda');
assert.ok((customer.includes('Consultar meu CEP')||customer.includes('Escolher produtos →'))&&customer.includes('Entender como funciona')&&customer.includes('Conhecer os benefícios')&&customer.includes('Cadastrar minha empresa')&&customer.includes('Tenho uma empresa'),'home precisa separar compra, entendimento, benefícios e parceria comercial nas duas condições de disponibilidade');
assert.ok(html.includes('./js/analytics.js'),'runtime de analytics first-party precisa ser carregado pelo site');
assert.ok(html.indexOf('./js/core.js')<html.indexOf('./js/analytics.js')&&html.indexOf('./js/analytics.js')<html.indexOf('./js/acquisition.js'),'analytics precisa carregar depois do core e antes das jornadas de aquisição');
assert.ok(html.includes('./js/acquisition.js'),'runtime de aquisição precisa ser carregado pelo site');
assert.ok(html.includes('./js/legal.js'),'camada de privacidade, termos e contato precisa ser carregada');
assert.ok(bootstrap.includes('privacy:privacyPage')&&bootstrap.includes('terms:termsPage')&&bootstrap.includes('contact:contactPage'),'router público precisa expor páginas de confiança');
assert.ok(core.includes('function siteFooter')&&core.includes('Privacidade</button>')&&core.includes('Termos</button>')&&core.includes('Contato</button>'),'shell público precisa manter acesso persistente a privacidade, termos e contato');
assert.ok(legal.includes('Aviso de Privacidade')&&legal.includes('Seus direitos')&&legal.includes('Exercer um direito de privacidade'),'aviso de privacidade precisa explicar direitos e oferecer canal acionável');
assert.ok(legal.includes('Termos de Uso')&&legal.includes('Disponibilidade do serviço')&&legal.includes('Empresas parceiras'),'termos públicos precisam distinguir disponibilidade, cliente e empresa parceira sem linguagem experimental');
assert.ok(legal.includes('Fale com o TAMÃO')&&legal.includes('Privacidade / LGPD')&&legal.includes('submitPublicRequest'),'canal oficial precisa aceitar contato e solicitações de privacidade');
assert.ok(backend.includes('submit-public-request')&&backend.includes('publicRequestSubmit'),'frontend precisa enviar o canal público ao endpoint dedicado');
assert.ok(publicRequest.includes('ALLOWED_ORIGINS')&&publicRequest.includes('consume_prelaunch_lead_quota'),'canal público precisa de allowlist de origem e rate limit server-side');
assert.ok(publicRequest.includes('body.acknowledged!==true')&&publicRequest.includes('body.website')&&publicRequest.includes('raw.length>16000'),'canal público precisa de confirmação, honeypot e limite de payload');
assert.ok(publicRequest.includes('SECRET_KEY.slice')&&publicRequest.includes('ip_hash'),'canal público deve usar hash técnico sem persistir IP bruto');
assert.ok(backend.includes("liveIdempotency('public-request')")&&backend.includes("'Idempotency-Key':idempotencyKey"),'retry de contato/LGPD precisa reutilizar chave idempotente');
assert.ok(publicRequest.includes('request_idempotency_key')&&publicRequest.includes('request_hash')&&publicRequest.includes('IDEMPOTENCY_CONFLICT'),'endpoint público precisa replayar ACK perdido sem duplicar solicitação');
assert.ok(publicRequestMigration.includes('revoke all on table public.public_requests from public, anon, authenticated'),'solicitações públicas não podem ser expostas pelo Data API');
assert.ok(adminAcquisition.includes('adminPublicRequestsSection')&&admin.includes('adminPublicRequestsSection(d)'),'admin deve exibir inbox de contato e privacidade');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('public_requests')&&read('supabase/functions/admin-ops/index.ts').includes('publicRequests'),'summary protegido deve transportar solicitações públicas');
assert.ok(html.includes('./js/admin-acquisition.js'),'inbox administrativo de aquisição precisa ser carregado');
assert.ok(adminAcquisition.includes('adminPrelaunchLeadsSection')&&admin.includes('adminPrelaunchLeadsSection(d)'),'admin deve exibir leads captados');
assert.ok(adminAcquisition.includes('adminSetPrelaunchLeadStatus')&&adminAcquisition.includes('QUALIFICADO')&&adminAcquisition.includes('CONVERTIDO'),'admin precisa operar pipeline de leads');
assert.ok(adminAcquisition.includes('adminLeadWhatsAppText')&&adminAcquisition.includes('Abrir WhatsApp com mensagem'),'follow-up comercial precisa abrir com texto contextualizado');
assert.ok(adminAcquisition.includes('adminAcquisitionMetrics')&&adminAcquisition.includes('Clientes e interessados'),'admin precisa exibir funil de aquisição sobre métricas agregadas');
assert.ok(adminAcquisition.includes('Fontes comerciais, sem taxas artificiais')&&
  adminAcquisition.includes('adminAcquisitionAggregateVerified')&&
  adminAcquisition.includes('adminAcquisitionEvidenceView')&&
  adminAcquisition.includes('Qualificados')&&
  adminAcquisition.includes('Convertidos no CRM')&&
  adminAcquisition.includes('Funil agregado não confirmado'),
  'admin precisa comparar campanhas por evidências reais sem inventar taxas ponta a ponta');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('admin_prelaunch_acquisition_metrics')&&read('supabase/functions/admin-ops/index.ts').includes('acquisitionMetrics'),'summary admin precisa transportar métricas server-wide');
const acquisitionMetricsMigration=read('supabase/migrations/20261003204319_prelaunch_acquisition_metrics_v1_55.sql');
const publicHashedQuotaMigration=read('supabase/migrations/20261003221546_public_hashed_api_quota_v1_59.sql');
assert.ok(acquisitionMetricsMigration.includes('perform public.require_platform_admin')&&acquisitionMetricsMigration.includes("grant execute on function public.admin_prelaunch_acquisition_metrics(uuid)\nto service_role"),'métrica agregada precisa exigir admin e executar apenas via service_role');
assert.ok(acquisitionMetricsMigration.includes("'medianFirstContactMinutes'")&&acquisitionMetricsMigration.includes("'campaigns'"),'métrica precisa incluir velocidade de contato e atribuição por campanha');
assert.ok(adminAcquisition.includes('adminPublicRequestWhatsAppText'),'contato público por WhatsApp precisa carregar protocolo/contexto sem copiar mensagem sensível');
assert.ok(adminAcquisition.includes('adminLeadPriority')&&adminAcquisition.includes('Novos há mais de 24 horas'),'admin precisa priorizar pipeline e destacar leads novos envelhecidos');
assert.ok(adminAcquisition.includes("Date.parse(a.created_at||'')-Date.parse(b.created_at||'')"),'pipeline aberto precisa ordenar os leads mais antigos primeiro dentro do estágio');
assert.ok(adminAcquisition.includes('adminSetPublicRequestStatus')&&adminAcquisition.includes('EM ANÁLISE')&&adminAcquisition.includes('RESOLVIDA'),'admin precisa operar fila de contato/LGPD');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('admin_prelaunch_lead_action')&&read('supabase/functions/admin-ops/index.ts').includes('admin_public_request_action'),'admin API precisa usar autoridades transacionais de aquisição');
assert.ok(read('supabase/migrations/20261003202000_launch_ops_v1_51.sql').includes('PRELAUNCH_LEAD_FINAL')&&read('supabase/migrations/20261003202000_launch_ops_v1_51.sql').includes('PUBLIC_REQUEST_ALREADY_CLOSED'),'pipeline precisa falhar fechado em estados finais');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('prelaunch_leads')&&read('supabase/functions/admin-ops/index.ts').includes('prelaunchLeads'),'summary protegido deve transportar leads para o admin');
assert.ok(customer.includes('acquisitionOpen')&&customer.includes('prelaunchCustomerLeadSection'),'ausência de oferta precisa converter tráfego em aviso de disponibilidade');
assert.ok(customer.includes('conciseHome=acquisitionOpen&&!testDemo')&&(customer.includes('Consultar meu CEP')||customer.includes('Escolher produtos →'))&&customer.includes('first-visit-intent-grid')&&customer.includes('prelaunchCustomerLeadSection()')&&(customer.includes('discoveryEntries=homeProductEntries')||customer.includes('discoveryEntries=homeBalancedHighlights(homeProductEntries'))&&customer.includes('discoveryTiles=discoveryEntries.map'),'home sem supply precisa distinguir descoberta de produtos, consulta de CEP, aviso e convite sem simular ofertas');
assert.ok(acquisition.includes('ATENDIMENTO POR REGIÃO')&&acquisition.includes('Revendas cadastradas')&&acquisition.includes('Nenhuma compra é criada por este cadastro'),'aquisição precisa comunicar disponibilidade real sem fabricar prova social');
assert.ok(core.includes('const merchantAction=merchantPortal?"go(\'merchant\')":testDemo?"setMode(\'merchant\')":"go(\'merchants\')"'),'switcher público deve apresentar a página comercial antes de permitir acesso ao portal; não pode redirecionar visitantes ao painel');
assert.ok(core.includes("['availability','🧺','Comprar','market']")&&core.includes("['tracking','📦','Pedidos','go']")&&core.includes("tamaoOpenAvailability()"),'menu mobile único precisa consultar disponibilidade no clique, sem trocar estrutura após bootstrap');
assert.ok(acquisition.includes("if(!section)")&&acquisition.includes("if(route()!=='home')go('home')"),'CTA da lista deve funcionar mesmo quando acionado fora da home');
assert.ok(analytics.includes("['tamao.com.br','www.tamao.com.br'].includes(host)"),'analytics não pode medir laboratório, localhost ou preview');
assert.ok(analytics.includes("globalThis.__CHAMA_TEST__!==true")&&analytics.includes("globalThis.CHAMA_INTERNAL_PILOT!==true")&&analytics.includes("adminPortalRequested?.()!==true")&&analytics.includes("merchantPortalRequested?.()!==true"),'analytics de primeira parte na operação real deve excluir testes, pilotos internos e portais privados');
assert.ok(analytics.includes("sessionStorage")&&!analytics.includes("localStorage"),'deduplicação analítica deve ser transitória por sessão, sem identificador persistente');
assert.ok(analytics.includes("location.pathname")&&analytics.includes("referrerHost:marketingAnalyticsReferrerHost()"),'analytics deve enviar rota sem query e somente host de referência');
assert.ok(!analytics.includes("utm_term"),'analytics agregado não precisa transportar termo de busca/campanha mais granular');
assert.ok(analytics.includes("capture-marketing-event")&&analytics.includes("landing_view")&&analytics.includes("lead_form_view"),'runtime precisa medir entrada e visualização de formulário');
assert.ok(marketingCapture.includes('ALLOWED_ORIGINS')&&marketingCapture.includes('consume_prelaunch_lead_quota'),'endpoint analítico público precisa de allowlist e rate limit');
assert.ok(marketingCapture.includes('raw.length>6000')&&marketingCapture.includes('record_prelaunch_marketing_event'),'endpoint analítico precisa limitar payload e gravar somente via RPC agregado');
assert.ok(marketingCapture.includes('SECRET_KEY.slice')&&!marketingCapture.includes('.from("prelaunch_marketing_event_daily")'),'IP deve servir somente ao antiabuso; Edge não deve escrever tabela diretamente');
assert.ok(marketingMigration.includes('revoke all on table public.prelaunch_marketing_event_daily from public, anon, authenticated'),'tabela analítica agregada não pode ser exposta ao navegador');
assert.ok(marketingMigration.includes('security invoker')&&marketingMigration.includes('to service_role'),'gravação analítica deve usar invoker e execução exclusiva service_role');
assert.ok(marketingMigration.includes("'landingViews'")&&marketingMigration.includes("'formViews'")&&marketingMigration.includes("'landingToLeadPct'"),'métrica administrativa precisa unir denominadores de campanha ao funil comercial');
assert.ok(publicHashedQuotaMigration.includes('create table if not exists public.public_hashed_rate_limits'),'quota pré-auth precisa de tabela sem FK de usuário');
assert.ok(publicHashedQuotaMigration.includes('consume_hashed_api_quota')&&publicHashedQuotaMigration.includes("grant execute on function public.consume_hashed_api_quota(text,text,integer,integer)\nto service_role"),'quota por hash precisa ser autoridade server-only');
assert.ok(publicHashedQuotaMigration.includes('revoke all on table public.public_hashed_rate_limits from public, anon, authenticated'),'browser não pode acessar contadores técnicos de quota');
assert.ok(adminAcquisition.includes('ETAPA 1 • INTERESSE ANÔNIMO')&&
  adminAcquisition.includes('ETAPA 2 • CADASTROS NO CRM')&&
  adminAcquisition.includes('ETAPA 3 • EVOLUÇÃO DO CRM')&&
  adminAcquisition.includes('landingViews')&&adminAcquisition.includes('formViews'),
  'admin precisa mostrar evidências de entrada e cadastro sem alegar correspondência individual');
assert.ok(legal.includes('Medição agregada de uso')&&legal.includes('sessionStorage')&&legal.includes('tecnologia que altere materialmente o tratamento de dados'),'privacidade precisa explicar medição agregada e governança de novas tecnologias');
assert.ok(acquisition.includes('Quero receber aviso de disponibilidade')&&acquisition.includes('Quero conversar sobre parceria'),'aquisição precisa ter CTAs próprios para cliente e parceiro');
assert.ok(acquisition.includes("utm_source")||backend.includes("utm_source"),'captação precisa preservar atribuição de campanha');
assert.ok(backend.includes("capture-prelaunch-lead")&&backend.includes("prelaunchAttribution"),'frontend precisa enviar leads ao endpoint dedicado');
assert.ok(leadCapture.includes('ALLOWED_ORIGINS')&&leadCapture.includes('capture_prelaunch_lead_idempotent'),'lead público precisa de allowlist de origem e autoridade transacional server-side');
assert.ok(leadRetryOrdering.includes('consume_prelaunch_lead_quota')&&leadRetryOrdering.includes("hashtextextended('prelaunch-lead:'"),'autoridade de lead precisa aplicar quota e serializar por lead lógico');
assert.ok(leadCapture.includes('ip_hash')&&leadCapture.includes('SECRET_KEY.slice'),'antiabuso não pode persistir IP bruto');
assert.ok(leadMigration.includes('revoke all on table public.prelaunch_leads from public, anon, authenticated'),'leads não podem ser expostos pelo Data API');
assert.ok(leadMigration.includes('unique index if not exists prelaunch_leads_type_phone_uidx'),'reenvio do mesmo WhatsApp precisa ser deduplicável');
assert.ok(backend.includes("liveIdempotency('prelaunch-lead')"),'retry de lead precisa reutilizar chave idempotente');
assert.ok(leadCapture.includes('IDEMPOTENCY_CONFLICT')&&leadRetryOrdering.includes('prelaunch_lead_submissions')&&leadRetryOrdering.includes("'replayed',true"),'lead precisa preservar cada tentativa idempotente para ACK perdido e retry fora de ordem');
assert.ok(leadRetryOrdering.includes('for update')&&leadRetryOrdering.includes('pg_advisory_xact_lock'),'lead precisa serializar chaves idempotentes e atualizações concorrentes');
assert.ok(leadRetryOrdering.includes('revoke all on table public.prelaunch_lead_submissions from public, anon, authenticated'),'histórico idempotente de lead deve permanecer server-only');
assert.ok(publicRetryIdempotency.includes('public_requests_idempotency_key_uidx')&&publicRetryIdempotency.includes('prelaunch_leads_last_submission_idempotency_uidx'),'banco precisa impor unicidade das chaves públicas de retry');
assert.ok(customer.includes('Botijão de cozinha 13 kg')&&customer.includes('startHomeOrder'),'home precisa iniciar a compra em linguagem humana sem depender de P13 como rótulo principal');
assert.ok(core.includes('brand-name">TAMÃO')&&core.includes('Pediu? Tá na mão.'),'shell deve carregar a identidade TAMÃO');
assert.ok(customer.includes('Faltou em casa?')&&customer.includes('Tá na mão.')&&customer.includes('Compare preços e conheça as vantagens do TAMÃO.')&&customer.includes('Gás, água e o essencial do dia a dia'),'hero deve apresentar o problema do cliente, a marca e as categorias sem promessas fictícias');
assert.ok(!/\bChama\b/.test([customer,merchant,growth,admin,backend].join('\n')),'copy pública não pode regredir para a marca anterior');
assert.ok(core.includes("const STORAGE='chama-sg-state-v2'")&&backend.includes('CHAMA_CUSTOMER_ORIGIN'),'rebrand não pode quebrar identificadores técnicos legados nesta versão');
assert.ok(customer.includes('SEU PEDIDO, SEM FICAR NA DÚVIDA.')&&customer.includes('Se a nova opção custar mais, você decide se aceita'),'home precisa explicar rescue e requote como proteção compreensível ao cliente');
assert.ok(!customer.includes('PRIMEIRO PARCEIRO PILOTO')&&!customer.includes('Gas e Lenheira do JR está em preparação'),'site público sem supply não deve fabricar parceiro, prova social ou operação ativa');
assert.ok(customer.includes('AMBIENTE INTERNO — SEM PEDIDOS')&&customer.includes('R$ 115,90 mínimo')&&customer.includes('R$ 120,00 normal')&&customer.includes('R$ 125,00 máximo'),'GitHub Pages deve manter a faixa comercial interna do JR restrita ao ambiente de validação');
assert.ok(customer.includes('🧪 Simulação operacional')&&customer.includes('Sem validação jurídica nesta tela'),'oferta do ambiente interno não pode fingir verificação regulatória');
assert.ok(merchant.includes('PAINEL DA REVENDA — AMBIENTE INTERNO')&&merchant.includes('As ações desta tela não alteram a operação pública.'),'painel interno da revenda deve ser inequivocamente separado da operação pública');
assert.ok(customer.includes('Há uma revenda para este pedido.')&&customer.includes('Confira o preço e o prazo antes de decidir.'),'modo single-supplier deve explicar ao cliente que existe apenas uma opção real');
assert.ok(backend.includes("available:'Disponível agora'")&&backend.includes("marketMode"),'runtime cliente precisa transportar e rotular mercado de fornecedor único');
assert.ok(customer.includes("go('learn')")&&customer.includes("go('earn')"),'home precisa possuir CTAs claros para descoberta e renda');
assert.ok(growth.includes('function learn()'),'jornada Saiba mais precisa existir');
assert.ok(growth.includes('function earn()'),'hub Ganhe com o TAMÃO precisa existir');
assert.ok(growth.includes('DEFAULT_REFERRAL_PILOT_RATE=0.02')&&growth.includes("currentCommercialRate('directReferralBps'"),'indicação deve possuir fallback de laboratório, mas preferir a política comercial live');
assert.ok(growth.includes('DEFAULT_MERCHANT_PILOT_FEE_RATE=0.075')&&growth.includes("currentCommercialRate('platformFeeBps'"),'simulador comercial deve possuir fallback de laboratório, mas preferir a política comercial live');
assert.ok(growth.includes('merchantMarginExample'),'simulador comercial avançado precisa centralizar cálculo de margem');
assert.ok(growth.includes('gross-chamaFee-knownCosts'),'margem estimada precisa descontar taxa TAMÃO e custos informados');
assert.ok(financePolicy.includes('platform_fee_bps=750'),'migração financeira inicial precisa manter 7,5% como baseline histórico');
assert.ok(financePolicy.includes('direct_referral_bps=200'),'migração financeira inicial precisa manter 2% como baseline histórico');
assert.ok(financePolicy.includes('cashback_bps=100'),'migração financeira inicial precisa manter 1% como baseline histórico');
assert.ok(!growth.includes('Taxa TAMÃO: 7,5% por pedido concluído')&&!growth.includes('× 2%'),'landing live não pode congelar percentuais comerciais que o admin consegue alterar');
assert.ok(growth.includes('FAÇA AS CONTAS DO SEU JEITO')&&growth.includes('merchant-sim-fee'),'revenda precisa visualizar taxa e margem incremental em uma jornada amigável');
assert.ok(growth.includes('merchant-sim-product-cost')&&growth.includes('merchant-sim-delivery-cost')&&growth.includes('merchant-sim-payment-cost')&&growth.includes('merchant-sim-tax-rate'),'simulador da revenda precisa aceitar custos próprios antes de estimar margem');
assert.ok(growth.includes('O cálculo completo fica disponível')&&growth.includes('não para prometer lucro'),'landing da revenda não pode confundir receita com lucro');
assert.ok(growth.includes("productCostRaw!==''")&&growth.includes("contribution.textContent='—'"),'simulador não pode exibir margem antes de o parceiro informar o custo do produto');
assert.ok(growth.includes('Obrigatório para estimar contribuição e margem.'),'UI deve explicar por que o custo do produto é necessário');
assert.ok(growth.includes('Sem exclusividade')&&growth.includes('canal adicional'),'parceria precisa deixar claro que não substitui telefone/WhatsApp/canais próprios');
assert.ok(growth.includes('CRITÉRIOS DE OFERTA')&&growth.includes('Pedidos bem distribuídos'),'landing precisa explicar distribuição sem prometer rodízio cego');
assert.ok(growth.includes('CATÁLOGO MAIS COMPLETO')&&growth.includes('Uma entrega. Mais possibilidades.'),'multiproduto deve ser vendido como oportunidade de cesta compatível');
assert.ok(growth.includes('Venda, recebimento e taxa TAMÃO são separados.')&&growth.includes('O TAMÃO não recebe a venda para depois repassar.'),'parceiro precisa entender que venda da revenda e cobranças TAMÃO são fluxos separados');
assert.ok(growth.includes('SUA REVENDA TEM ESPAÇO AQUI')&&growth.includes('Sem promessa de pedidos ou exclusividade'),'parceria deve funcionar para várias cidades sem prometer demanda');
assert.ok(growth.includes("internalPilot?'Abrir ambiente interno'"),'ambiente interno deve permanecer separado do portal de parceiros');
assert.ok(customer.includes('✓ Revenda apta a atender'),'oferta real deve comunicar elegibilidade operacional sem expor a revenda antes do aceite');
assert.ok(growth.includes('Simulação de uma compra elegível e validada, inclusive recorrente, conforme a política comercial.'),'marketing de indicação precisa explicar que simulação não é renda garantida');
assert.ok(growth.includes('A comissão de ${referralRateLabel} pode se repetir a cada compra válida do mesmo cliente indicado'),'marketing deve explicar comissão recorrente para novas compras válidas');
assert.ok(growth.includes('Compras posteriores também podem gerar comissão'),'marketing deve confirmar direito a comissões em recompras elegíveis');
assert.ok(growth.includes('validação das contas envolvidas'),'marketing deve expor o gate real de identidade para maturação');
assert.ok(!growth.includes('disabled>Saque Pix ainda não disponível')&&growth.includes('Os meios de recebimento são informados na conta conforme a disponibilidade.'),'UI não pode fingir saque ainda inexistente');
assert.ok(growth.includes('Você controla preços, estoque, pagamentos e entregas.')||growth.includes('Você decide preços, estoque, formas de pagamento, disponibilidade e entrega.')||growth.includes('continua no comando')&&growth.includes('Você decide'),'landing de revenda deve enfatizar autonomia operacional');
assert.ok(core.includes("['earn','🤝','Indicar','go']"),'navegação móvel precisa dar acesso direto à rede de indicações');
assert.ok(!growth.includes('inputmode="numeric" maxlength="18"'),'campo CNPJ não pode forçar teclado somente numérico após adoção do CNPJ alfanumérico');
assert.ok(Number(/\bconst CACHE='tamao-sg-v1\.(\d+)'/.exec(sw)?.[1]||0)>=1123&&sw.includes("'./css/marketing-premium.css'")&&sw.includes("'./js/home-showcase.js'"),'cache do service worker precisa refletir a geração PWA e os novos assets públicos');
assert.ok(sw.includes("fetch(req,{cache:'no-store'})")&&sw.includes("contentType.includes('text/html')"),'service worker deve renovar rede sem cache HTTP e separar navegação HTML de recursos não-HTML');
assert.ok(!sw.includes("req.mode==='navigate'?'./index.html':req"),'navegação não-HTML não pode envenenar a chave do app shell');
assert.ok(admin.includes('offerable_supply_required')&&admin.includes('offerReadyMerchantCount'),'painel admin precisa expor oferta real como gate de lançamento');
assert.ok(admin.includes('Capacidade de atender agora')&&admin.includes('nenhuma oferta real possível'),'copy de go-live precisa distinguir cadastro de capacidade operacional real');
assert.ok(sw.includes("./js/backend.js"),'runtime live precisa estar no cache da PWA');
assert.ok(sw.includes("./js/legal.js"),'páginas de confiança precisam estar no cache da PWA');
assert.ok(sw.includes("./js/runtime-config.js"),'configuração pública de origins precisa estar no cache da PWA');
assert.ok(sw.includes("./js/turnstile.js"),'helper local do Turnstile precisa estar no cache da PWA');
assert.ok(sw.includes('async function networkFirst')&&sw.includes("return (await cache.match(cacheKey))||res"),'PWA deve usar cache também quando servidor same-origin responde erro');
assert.ok(sw.includes("return (await cache.match(cacheKey))||Response.error()"),'PWA precisa responder de forma definida quando rede e cache falham');
assert.ok(growth.includes('https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js'),'QR de indicação precisa usar versão externa fixada');
assert.ok(growth.includes('ensureReferralQrLibrary')&&growth.includes('8000'),'QR não pode bloquear bootstrap e precisa de timeout próprio');
assert.ok(html.indexOf('./js/turnstile.js')<html.indexOf('./js/backend.js'),'helper Turnstile deve carregar antes do backend');
assert.ok(html.indexOf('./js/runtime-config.js')<html.indexOf('./js/backend.js'),'runtime-config.js deve carregar antes do backend');
assert.ok(html.includes('http-equiv="Content-Security-Policy"'),'PWA precisa declarar CSP explícita');
assert.ok(html.includes("script-src-elem 'self' https://cdn.jsdelivr.net https://challenges.cloudflare.com"),'CSP deve bloquear script element inline e limitar origens');
assert.ok(html.includes("script-src-attr 'unsafe-inline'"),'CSP precisa preservar handlers legados até a refatoração');
assert.ok(html.includes("connect-src 'self' https://lgugwujpunhslavewffd.supabase.co"),'CSP deve limitar conexão ao backend Supabase conhecido');
assert.ok(html.includes("frame-src https://challenges.cloudflare.com"),'CSP deve permitir somente iframe Turnstile');
assert.ok(html.includes("object-src 'none'"),'CSP deve bloquear plugins/objetos');
assert.ok(html.includes("base-uri 'self'"),'CSP deve impedir base URL externa');
assert.ok(html.includes('name="referrer" content="strict-origin-when-cross-origin"'),'PWA precisa de política de referrer explícita');
assert.ok(publicBuild.includes("TAMAO_DEPLOY_TARGET")&&publicBuild.includes("TAMAO_PUBLIC_INDEXING")&&publicBuild.includes("TAMAO_LIVE_RUNTIME"),'build público precisa ter modos explícitos de Cloudflare, indexação e runtime');
assert.ok(publicBuild.includes("Content-Security-Policy:")&&publicBuild.includes("X-Frame-Options: DENY")&&publicBuild.includes("Permissions-Policy:"),'Cloudflare build precisa gerar headers de segurança');
assert.ok(publicBuild.includes("X-Robots-Tag: noindex")&&publicBuild.includes("sitemap.xml"),'build precisa governar noindex e sitemap sem edição manual');
assert.ok(publicBuild.includes("CHAMA_CUSTOMER_ORIGIN precisa coincidir")&&publicBuild.includes("Turnstile de teste é proibido"),'runtime real precisa falhar fechado para origem/chave incorretas');
assert.ok(html.includes('name="robots" content="index,follow,max-image-preview:large"'),'domínio oficial deve permitir indexação pública');
assert.ok(exists('robots.txt')&&read('robots.txt').includes('Allow: /')&&read('robots.txt').includes('https://tamao.com.br/sitemap.xml'),'robots público deve permitir crawling e apontar para o sitemap oficial');
assert.ok(sw.includes("./robots.txt"),'PWA precisa conservar a política de robots offline');
const runtimeConfig=read('js/runtime-config.js');
assert.ok(runtimeConfig.includes("CHAMA_CUSTOMER_ORIGIN=''")&&runtimeConfig.includes("CHAMA_MERCHANT_ORIGIN=''")&&runtimeConfig.includes("CHAMA_ADMIN_ORIGIN=''"),'GitHub Pages deve falhar fechado sem origins privilegiadas');
assert.ok(runtimeConfig.includes("CHAMA_TURNSTILE_SITE_KEY=''"),'GitHub Pages não pode embutir site key de Turnstile do portal real');
assert.ok(runtimeConfig.includes("CHAMA_INTERNAL_PILOT")&&runtimeConfig.includes("chamaHost==='carloskk07.github.io'"),'GitHub Pages deve ativar somente a simulação interna, nunca os portais live');
assert.ok(!runtimeConfig.includes("CHAMA_CUSTOMER_ORIGIN='https://carloskk07.github.io'")&&!runtimeConfig.includes("CHAMA_MERCHANT_ORIGIN='https://carloskk07.github.io'")&&!runtimeConfig.includes("CHAMA_ADMIN_ORIGIN='https://carloskk07.github.io'"),'GitHub Pages jamais pode virar origem live/privilegiada');
assert.ok(backend.includes("sb_publishable_"),'frontend live deve usar publishable key explícita');
assert.ok(!backend.includes("sb_secret_"),'frontend jamais pode conter secret key');
assert.ok(!backend.includes("service_role"),'frontend jamais pode depender de service_role');
assert.ok(!backend.includes('signInAnonymously')&&backend.includes("liveRuntime.status='guest'"),
  'visitor may browse without minting an anonymous Auth user');
assert.ok(backend.includes("customerPortalParams.get('merchant')!=='1'&&customerPortalParams.get('admin')!=='1'"),'cliente real deve ser o modo padrão fora dos portais privilegiados');
assert.ok(backend.includes('prelaunchExamplesEnabled'),'compatibilidade técnica de supply inicial precisa permanecer explicitamente governada');
assert.ok(backend.includes("liveInvoke('market-status'"),'frontend deve consultar autoridade server-side antes de decidir exemplos');
assert.ok(customer.includes('EXEMPLO — NÃO COMPRÁVEL'),'fixture visual interno precisa continuar claramente não comprável');
assert.ok(customer.includes('disabled>Disponível quando houver parceiro real'),'fixture visual interno jamais pode acionar checkout');
assert.ok(customer.includes('prelaunchExamplesEnabled')&&!customer.includes("${preview?prelaunchExampleSection({P13:1}):''}"),'cliente pode manter fixture interna, mas nunca deve renderizá-la como oferta pública');
assert.ok(customer.includes('ready&&!market')&&customer.includes('Não foi possível confirmar o panorama geral agora'),'falha de market-status não pode ser apresentada como ausência de parceiros');
assert.ok(core.includes('merchants:testDemo')&&core.includes("freshMerchant('JR-PILOT','Gas e Lenheira do JR — SIMULAÇÃO',120.00")&&core.includes("min:115.90,preferred:120.00,max:125.00,strategy:'balanced'"),'revendas sintéticas devem existir somente no runtime de teste e o piloto interno deve usar a faixa comercial JR confirmada');
assert.ok(core.includes("eligible[0].roles=['Disponível agora']"),'piloto interno com fornecedor único não pode criar concorrência fictícia');
assert.ok(core.includes('Never hydrate those fields from browser storage'),'produção não pode restaurar autoridade financeira/merchant de storage');
assert.ok(merchant.includes('Entre ou cadastre sua empresa para configurar produtos, entregas e recebimentos.'),'rota merchant sem portal real deve falhar fechado');
assert.ok(!growth.includes('Lista de interesse Plus registrada — demonstração'),'produção não pode fingir registro de benefício futuro');
const deferredRegister=read('js/customer-registration-deferred.js');
assert.ok(deferredRegister.includes("chamaTurnstile.challenge('customer_login')"),
  'identified signup must require Turnstile');
assert.ok(deferredRegister.includes('captchaToken,data:profile'),
  'verified signup forwards captcha and full contact profile');
const turnstile=read('js/turnstile.js');
assert.ok(turnstile.includes('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'),'Turnstile deve carregar a API oficial em modo explícito');
assert.ok(turnstile.includes('action:safeAction'),'helper Turnstile deve validar e encaminhar action específica');
assert.ok(turnstile.includes('CHAMA_TURNSTILE_SITE_KEY'),'helper deve depender da site key pública de runtime');
assert.ok(turnstile.includes("value==='110200'")&&turnstile.includes("value==='200500'"),'Turnstile deve distinguir domínio não autorizado de iframe bloqueado');
assert.ok(turnstile.includes("'error-callback':(code)")&&turnstile.includes("'unsupported-callback'"),'Turnstile deve expor erro real e incompatibilidade ao usuário');
assert.ok(turnstile.includes("retry:'auto'")&&turnstile.includes("'retry-interval':8000"),'Turnstile deve recuperar falhas transitórias automaticamente');

assert.ok(backend.includes("get-offers")&&backend.includes("create-order")&&backend.includes("get-order"),'runtime live precisa usar Edge Functions seguras');
assert.ok(backend.includes('CHAMA_NETWORK_TIMEOUT_MS=15000')&&backend.includes("timeoutError.code='NETWORK_TIMEOUT'"),'requisições do frontend precisam de deadline explícito');
assert.ok(backend.includes('global:{fetch:chamaFetch}')&&admin.includes('global:{fetch:globalThis.chamaFetch}'),'Supabase Auth/SDK também precisa respeitar o fetch com timeout');
assert.ok(backend.includes('supabaseLoadPromise=null')&&backend.includes("Tempo limite ao carregar Supabase JS"),'loader do SDK precisa poder se recuperar de falha e timeout');
assert.ok(turnstile.includes('scriptPromise=null')&&turnstile.includes("Tempo limite ao carregar a verificação anti-bot"),'loader Turnstile não pode ficar permanentemente rejeitado após falha');
assert.ok(backend.includes("const pathname=local?")&&backend.includes(":'/'"),'navegação cross-origin deve começar na raiz da origem dedicada, sem herdar path do site atual');
assert.ok(read('supabase/functions/create-order/index.ts').includes('create_order_from_quote_v8'),'create-order real deve usar autoridade V8, que preserva o endereço canônico V7 e adiciona o kill switch');
assert.ok(read('supabase/migrations/20261003051000_postal_service_area_v1_42.sql').includes('v_result:=public.create_order_from_quote_v5('),'V6 precisa preservar a autoridade V5 de contato de entrega atômico');
assert.ok(read('supabase/functions/create-order/index.ts').includes('customerPhoneDigits')&&read('supabase/functions/create-order/index.ts').includes('deliveryNotes'),'fingerprint e RPC precisam incluir dados de entrega normalizados');
assert.ok(backend.includes('customerPhone:state.checkout.customerPhoneDigits')&&backend.includes('deliveryReference:state.checkout.deliveryReference'),'runtime precisa enviar detalhes de entrega no mesmo create-order');
assert.ok(customer.includes('A revenda recebe o contato apenas depois de aceitar.')&&customer.includes('requirePhone:true'),'checkout real precisa exigir telefone e explicar a fronteira de privacidade');
assert.ok(backend.includes("const idempotencyKey=liveIdempotency('create-order')"),'criação de pedido precisa fixar a chave idempotente antes da primeira tentativa');
assert.ok(backend.includes("liveInvoke('create-order',payload,{idempotencyKey})"),'retry de create-order precisa reutilizar a mesma chave idempotente');
assert.ok(backend.includes('confirmedOrderId=receivedOrderId')&&backend.includes('trackedOrderBeforeCheckout')&&backend.includes('newlyDiscoveredActiveOrder'),'checkout deve distinguir confirmação do servidor, pedido anterior e pedido ativo descoberto após falha');
assert.ok(backend.includes("Number.isFinite(Number(error?.status))&&Number(error.status)>=500"),'retry idempotente deve cobrir também erro transitório 5xx');
assert.ok(!backend.includes('}else if(liveRuntime.order&&["SETTLED","CANCELLED"].includes(liveRuntime.order.status)){'),'sincronização financeira não pode apagar o último pedido terminal necessário para reload/suporte');
assert.ok(backend.includes("SUPABASE_BROWSER_URL='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js'"),'browser deve fixar arquivo exato do supabase-js');
assert.ok(backend.includes("SUPABASE_BROWSER_SRI='sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok'"),'browser deve fixar integridade SHA384 do SDK');
assert.ok(backend.includes('script.integrity=SUPABASE_BROWSER_SRI'),'loader dinâmico precisa aplicar SRI antes de anexar o script');
assert.ok(!backend.includes('@supabase/supabase-js@2\''),'browser não pode usar major flutuante do supabase-js');
assert.ok(backend.includes('offerRequestSeq')&&backend.includes('orderRequestSeq'),'runtime live precisa bloquear respostas assíncronas obsoletas');
assert.ok(backend.includes('financialSyncSeq')&&backend.includes('marketStatusSeq'),'resumos financeiros e estado do mercado também precisam descartar respostas obsoletas');
assert.ok(backend.includes('liveRuntime.pollPending')&&backend.includes('merchantRuntime.pollPending'),'polling cliente/revenda deve ser single-flight em rede lenta');
assert.ok(backend.includes('refreshSeq:0')&&backend.includes('seq!==merchantRuntime.refreshSeq'),'refresh da revenda não pode aceitar resposta antiga sobre uma mais nova');
assert.ok(admin.includes('pollPending:false')&&admin.includes('refreshSeq:0')&&admin.includes('pollIntervalMs')&&admin.includes('fastSections')&&admin.includes('15000')&&admin.includes('60000'),'admin deve serializar refresh e usar polling adaptativo sem repetir summary completo a cada 5 segundos');
assert.ok(admin.includes("adminMenuButton('overview','Central de comando'")&&
 admin.includes("adminMenuTaskButton('orders','Pedidos'")&&
 admin.includes("adminMenuTaskButton('support','Atendimento'")&&
 admin.includes("adminMenuButton('customers','Clientes'")&&
 admin.includes("adminMenuButton('partners','Revendas'")&&
 admin.includes("adminMenuButton('growth','Crescimento'")&&
 admin.includes("adminMenuButton('ads','Publicidade'")&&
 admin.includes("adminMenuButton('finance','Financeiro'")&&
 admin.includes("adminMenuButton('alerts','Alertas'")&&
 admin.includes("adminMenuButton('catalog','Catálogo'")&&
 admin.includes("adminMenuButton('incidents','Incidentes'")&&
 admin.includes("adminMenuButton('audit','Auditoria'")&&
 admin.includes("adminMenuButton('system','Segurança e sistema'")&&
 admin.includes('adminBusinessNavToggle')&&admin.includes('admin-business-group-panel')&&
 admin.includes("adminMenuButton('testcenter','Áreas oficiais'")&&
 admin.includes("adminMenuButton('prospects','Cidades e prospectos'")&&
 admin.includes("adminMenuButton('enablement','Habilitação'")&&
 admin.includes("adminMenuButton('activations','Ativações'")&&
 admin.includes("adminMenuButton('discovery','Moderação de anúncios'")&&
 ['operations','people','growth','products','settings'].every(group=>admin.includes("adminBusinessNavGroupView('"+group+"'")),
 'o menu deve conservar todas as áreas protegidas enquanto destaca as tarefas do dia a dia');
assert.ok(admin.includes("sessionStorage.setItem('tamao-admin-section',next)")&&admin.includes('function adminPanel(id,content)'),'menu admin precisa preservar a área selecionada e renderizar somente o painel ativo');
assert.ok(admin.includes("adminPanel('overview',overviewContent)")&&admin.includes("adminPanel('orders',ordersContent)")&&admin.includes("adminPanel('customers',customersContent)")&&admin.includes("adminPanel('partners',partnersContent)")&&admin.includes("adminPanel('catalog',catalogContent)")&&admin.includes("adminPanel('finance',financeContent)")&&admin.includes("adminPanel('incidents',incidentsContent)")&&admin.includes("adminPanel('audit',auditContent)")&&admin.includes("adminPanel('system',systemContent)"),'todas as áreas administrativas precisam estar ligadas ao menu');
assert.ok(admin.includes('function adminAttentionCenter(d)')&&admin.includes('ATENÇÃO AGORA')&&admin.includes('adminAttentionItems(d)'),'home administrativa precisa priorizar eventos que exigem ação');
assert.ok(admin.includes("adminInvoke({action:'search',query:value})")&&admin.includes('adminGlobalSearchView()'),'busca global precisa consultar a autoridade administrativa server-side');
assert.ok(admin.includes("adminInvoke({action:'entity-detail',entityType:type,entityId:id})")&&admin.includes('adminRuntime.detailRequest===ticket')&&admin.includes('PEDIDO 360°')&&admin.includes('REVENDA 360°')&&admin.includes('CLIENTE 360°'),'admin precisa expor visões 360 server-side');
assert.ok(admin.includes("adminInvoke({action:'system-health'})")&&admin.includes('SAÚDE DO SISTEMA'),'diagnóstico de produção precisa estar disponível dentro do painel');
assert.ok(admin.includes('function adminIncidentCenter(d)')&&admin.includes("adminPerform('incident-action'")&&admin.includes('Central de Incidentes'),'admin precisa operar incidentes com severidade, responsável e resolução');
assert.ok(admin.includes("adminInvoke({action:'audit-search'")&&admin.includes('Investigação administrativa'),'auditoria precisa ser pesquisável sem SQL');
assert.ok(admin.includes('adminRoleOptions')&&admin.includes('Superadmin')&&admin.includes('Somente leitura'),'painel precisa expor RBAC administrativo explícito');
assert.ok(admin.includes('function adminMerchantBillingSection(d)')&&admin.includes('Fechamento diário + pacotes'),'Financeiro precisa mostrar o motor D+1 e os pacotes de revenda');
assert.ok(admin.includes("adminPerform('merchant-billing-payment-request'")&&admin.includes('adminResolveBillingPaymentRequest')&&admin.includes('adminResolveDailyStatement'),'pagamentos de pacote e fechamento devem passar pelo admin-ops, nunca por tabela direta');
assert.ok(!admin.includes('adminConfirmBillingPackage'),'admin não pode manter botão de crédito direto fora de solicitação financeira');
assert.ok(admin.includes('const ADMIN_SECTION_ROLES=')&&admin.includes('adminRoleCanSection')&&admin.includes("if(!adminRoleCanSection(id))return ''"),'menu e painéis administrativos precisam respeitar o escopo visual do perfil');
assert.ok(admin.includes("currentRole==='superadmin'?adminLaunchControl")
  &&admin.includes("const adminAccessContent=(sectionActive('system'))?(currentRole==='superadmin'")
  &&admin.includes("const sectionActive=id=>adminRuntime.section===id&&adminRoleCanSection(id,currentRole)"),
  'controles de launch e gestão de admins só podem ser renderizados no painel autorizado e para Superadmin');
assert.ok(admin.includes("const readOnly=adminCurrentRole()==='readonly'")&&admin.includes('Perfil Somente leitura: incidentes podem ser consultados, mas não alterados.'),'perfil readonly não pode receber controles mutáveis de incidentes');
assert.ok(/async function adminSignOut\(\)\{[\s\S]*?adminRuntime\.searchResults=\[\][\s\S]*?adminRuntime\.detail=null[\s\S]*?adminRuntime\.health=null/.test(admin),'logout administrativo precisa limpar busca, detalhe 360 e diagnóstico privilegiado da memória da página');
assert.ok(/if\(error\?\.status===401\)\{[\s\S]*?adminRuntime\.searchResults=\[\][\s\S]*?adminRuntime\.detail=null[\s\S]*?adminRuntime\.health=null/.test(admin),'expiração da sessão também precisa limpar estado administrativo privilegiado');
assert.ok(admin.includes("/functions/v1/admin-auth")&&admin.includes("action:'request-link'")&&admin.includes("action:'claim'"),'login administrativo precisa passar pela autoridade server-side de bootstrap');
assert.ok(admin.includes("chamaTurnstile.challenge('admin_login')")&&!admin.includes("auth.signInWithOtp({\n    email:value"),'browser não pode decidir diretamente se cria a primeira conta administrativa');
assert.ok(!/async function adminSendLogin\(email\)\{[\s\S]*?await adminBackendInit\(\)/.test(admin),'pedido de magic link não deve depender do carregamento prévio do SDK Supabase');
assert.ok(admin.includes("adminRuntime.notice='Abrindo a verificação de segurança…'")&&admin.includes("adminRuntime.notice='Verificação concluída. Solicitando o link de acesso…'"),'login admin deve mostrar progresso persistente antes do envio');
assert.ok(admin.includes("redirect.searchParams.set('admin','1')")&&admin.includes("redirect.hash=''"),'magic link admin deve reservar o fragmento para os tokens do Supabase');
assert.ok(!admin.includes("redirect.hash='admin'"),'login admin não pode competir com o fragmento de autenticação implícita');
assert.ok(backend.includes('function captureSupabaseImplicitSessionFromUrl()')&&backend.includes("params.get('access_token')")&&backend.includes("params.get('refresh_token')"),'runtime precisa capturar explicitamente o callback implícito antes do roteamento');
assert.ok(backend.includes("function clearSupabaseAuthFragment(routeName='')")&&backend.includes("history.replaceState(null,'',url.pathname+url.search+url.hash)"),'tokens de callback precisam ser removidos imediatamente da barra de endereço');
assert.ok(admin.includes('const callbackSession=globalThis.captureSupabaseImplicitSessionFromUrl?.()??null')&&admin.includes('await client.auth.setSession({'),'admin precisa restaurar explicitamente a sessão quando detectSessionInUrl não a materializar');
assert.ok(backend.includes('const callbackSession=captureSupabaseImplicitSessionFromUrl();')&&backend.includes("clearSupabaseAuthFragment('merchant')"),'revenda precisa ter o mesmo fallback explícito de sessão');
const bootAdminStartup=bootstrap.slice(bootstrap.indexOf("window.addEventListener('DOMContentLoaded',()=>{"),bootstrap.indexOf("window.addEventListener('load',async()=>{"));
assert.ok(bootAdminStartup.includes('const init=adminBackendInit()')
  &&bootAdminStartup.indexOf('const init=adminBackendInit()')<bootAdminStartup.indexOf("go('admin')")
  &&bootAdminStartup.indexOf('const init=adminBackendInit()')<bootAdminStartup.indexOf('render();')
  &&bootAdminStartup.includes('init.then(render)'),
  'Admin deve iniciar captura do callback antes da rota e pintar sem esperar a rede');
const adminAuthSource=read('supabase/functions/admin-auth/index.ts');
assert.ok(adminAuthSource.includes('admin_login_mode')&&adminAuthSource.includes('claim_reserved_platform_admin'),'Edge de admin precisa consultar elegibilidade por hash e claim server-side');
assert.ok(adminAuthSource.includes('shouldCreateUser:mode==="bootstrap_reserved"'),'criação da primeira identidade só pode ocorrer no modo reservado');
assert.ok(adminAuthSource.includes('function unverifiedLoginResponse(origin:string)')&&adminAuthSource.includes('deliveryConfirmed:false')&&adminAuthSource.includes('Por segurança, não confirmamos autorização nem entrega do e-mail.')&&(adminAuthSource.match(/return unverifiedLoginResponse\(origin\);/g)||[]).length===3&&!adminAuthSource.includes('o link de acesso será enviado.'),'request de login deve responder uniformemente, sem fingir entrega nem enumerar contas');
assert.ok(adminAuthSource.includes('captchaToken')&&adminAuthSource.includes('CAPTCHA_REQUIRED'),'bootstrap sem identidade precisa continuar protegido por anti-bot');
assert.ok(adminAuthSource.includes('clientIp(req)')&&adminAuthSource.includes('admin-auth-request-ip'),'request-link admin precisa limitar a origem de rede antes de avaliar o e-mail');
assert.ok(adminAuthSource.includes('consume_hashed_api_quota')&&adminAuthSource.includes('enforceHashedQuota'),'quota pré-auth não pode depender de user_id/auth.users');
assert.ok(!adminAuthSource.includes('quotaUuidFromHash'),'hash de rede/e-mail não pode ser convertido em identidade fictícia');
assert.ok(adminAuthSource.includes('quotaSalt+":ip:"')&&adminAuthSource.includes('quotaSalt+":email:"'),'hashes de quota de IP e e-mail precisam ser separados e salgados');
assert.ok(adminAuthSource.indexOf('admin-auth-request-ip')<adminAuthSource.indexOf('captchaToken.length<20'),'quota por IP precisa ocorrer antes da recusa de CAPTCHA');
assert.ok(adminAuthSource.indexOf('captchaToken.length<20')<adminAuthSource.indexOf('const redirectTo=safeRedirect'),'CAPTCHA precisa ser validado antes de resolver redirect do magic link');
assert.ok(adminAuthSource.includes('captchaToken.length<20')&&adminAuthSource.includes('shouldCreateUser:mode==="bootstrap_reserved"'),'CAPTCHA deve ser obrigatório no handler e criação de usuário restrita à reserva');
assert.ok(adminAuthSource.includes('url.origin!==origin'),'redirect de magic link precisa permanecer preso à origem administrativa');
assert.ok(adminAuthSource.includes('url.hash=""'),'Edge admin deve manter o fragmento livre para os tokens do Supabase');
assert.ok(!adminAuthSource.includes('url.hash="admin"'),'servidor admin não pode roubar o fragmento da autenticação implícita');
assert.ok(adminAuthSource.includes('ADMIN_BOOTSTRAP_RETRY')&&adminAuthSource.includes('ADMIN_BOOTSTRAP_FAILED'),'claim administrativo não pode engolir falhas de concorrência ou backend');
assert.ok(adminAuthSource.includes('safeStatus')&&adminAuthSource.includes('["claimed","existing_admin","bootstrap_closed","not_reserved"]'),'browser só pode receber estados de bootstrap explicitamente permitidos');
assert.ok(adminAuthSource.includes('return json({ok:true,status:safeStatus},200,origin)'),'claim deve devolver apenas estado seguro, sem payload interno da autoridade SQL');
assert.ok(functionConfig.includes('[functions.admin-auth]')&&functionConfig.includes('verify_jwt = false'),'admin-auth precisa permanecer alcançável antes de existir JWT');
assert.ok(livePortalWorkflow.includes('Build disposable test bundles')&&livePortalWorkflow.includes("CHAMA_ALLOW_TEST_TURNSTILE: '1'"),'CI comum precisa validar o builder com chave oficial de teste sem publicar artefato');
assert.ok(livePortalWorkflow.includes("if: github.event_name == 'workflow_dispatch' || github.event_name == 'push'")&&livePortalWorkflow.includes('Require real Turnstile configuration'),'bundle de produção precisa nascer automaticamente na main e também permitir disparo manual');
assert.ok(livePortalWorkflow.includes('CHAMA_TURNSTILE_SITE_KEY: 0x4AAAAAAFNKDvnzxtYQ9WM2')&&!livePortalWorkflow.includes('inputs.turnstile_site_key'),'site key pública live deve ser canônica e não exigir entrada manual repetitiva');
assert.ok(livePortalWorkflow.includes('https://tamao.com.br')&&livePortalWorkflow.includes('https://parceiro.tamao.com.br')&&livePortalWorkflow.includes('https://admin.tamao.com.br'),'workflow live precisa gerar runtime apontando aos três domínios oficiais');
assert.ok(!livePortalWorkflow.includes('chama-sg-cliente.netlify.app')&&!livePortalWorkflow.includes('chama-sg-revenda.netlify.app')&&!livePortalWorkflow.includes('chama-sg-admin.netlify.app'),'workflow de produção não pode regredir para origins Netlify');
assert.ok(livePortalWorkflow.includes('tamao-live-admin')&&!livePortalWorkflow.includes('name: chama-live-admin'),'artefato publicável precisa ter nome de produção atual e não ser emitido pelo job de teste');
assert.ok(livePortalWorkflow.includes('Turnstile test/demo key cannot produce production portal artifacts.'),'produção precisa bloquear explicitamente chaves Turnstile de teste/demo');
assert.ok(launchReadinessWorkflow.includes("TAMAO_REQUIRE_LIVE_PORTALS: '1'")&&launchReadinessWorkflow.includes('remote-admin-readiness.mjs'),'gate manual de lançamento precisa exigir os três portais live reais');
assert.ok(launchReadinessWorkflow.includes('TAMAO_EXPECTED_SOURCE_SHA: ${{ github.sha }}'),'gate de lançamento precisa amarrar produção ao commit exato que está sendo certificado');

assert.ok(launchReadinessWorkflow.includes('node tests/remote-admin-turnstile.mjs'),'gate de lançamento precisa continuar executando o smoke real do Turnstile');

assert.ok(launchReadinessWorkflow.includes('node tests/remote-direct-payment-kill-switch.mjs'),'gate de lançamento precisa provar que venda direta da revenda continua desligada durante homologação');
assert.ok(
  launchReadinessWorkflow.indexOf('node tests/remote-direct-payment-kill-switch.mjs')
  <launchReadinessWorkflow.indexOf('node tests/remote-finance-psp-readiness.mjs'),
  'kill switch de venda direta precisa ser provado antes do gate de PSP'
);
assert.ok(
  remoteDirectPaymentKillSwitch.includes('MERCHANT_DIRECT_PAYMENTS_NOT_LAUNCHED')
  &&remoteDirectPaymentKillSwitch.includes("response.status===401&&body?.error==='UNAUTHORIZED'")
  &&remoteDirectPaymentKillSwitch.includes('financialMutationAttempted:false'),
  'probe de kill switch precisa distinguir feature OFF de autenticação alcançada sem iniciar checkout'
);
assert.ok(
  remoteDirectPaymentKillSwitch.includes("assert.equal(\n    report.globalDirectPaymentsEnabled,\n    false")
  &&remoteDirectPaymentKillSwitch.includes("assert.equal(\n    report.failClosed,\n    true"),
  'launch readiness precisa falhar se venda direta for habilitada prematuramente ou deixar de falhar fechado'
);
assert.ok(launchReadinessWorkflow.includes('node tests/remote-finance-psp-readiness.mjs'),'gate de lançamento precisa provar configuração runtime do PSP antes de aprovar produção');
assert.ok(
  remoteFinancePspReadiness.includes('PIX_PROVIDER_NOT_CONFIGURED')
  &&remoteFinancePspReadiness.includes("pix.body?.error")
  &&remoteFinancePspReadiness.includes("'UNAUTHORIZED'"),
  'probe Pix precisa distinguir credencial Mercado Pago ausente de autenticação de usuário ausente'
);
assert.ok(
  remoteFinancePspReadiness.includes('MERCADOPAGO_WEBHOOK_NOT_CONFIGURED')
  &&remoteFinancePspReadiness.includes('INVALID_MERCADOPAGO_SIGNATURE')
  &&remoteFinancePspReadiness.includes("id:'readiness-probe-order'"),
  'probe webhook precisa provar o segredo HMAC sem conhecer seu valor nem consultar uma order real'
);
assert.ok(remoteFinancePspReadiness.includes('secretsExposed:false'),'gate PSP precisa afirmar explicitamente que nenhum valor secreto é emitido');
assert.ok(
  remoteFinancePspReadiness.includes('const problems=[]')
  &&remoteFinancePspReadiness.includes("problems.push('MERCADOPAGO_ACCESS_TOKEN ausente/inválido')"),
  'gate PSP precisa acumular diagnóstico do Access Token sem abortar antes do webhook'
);
assert.ok(
  remoteFinancePspReadiness.includes("problems.push('MERCADOPAGO_WEBHOOK_SECRET ausente/inválido')"),
  'gate PSP precisa diagnosticar Access Token e segredo de webhook separadamente'
);
assert.ok(
  remoteFinancePspReadiness.includes("'Mercado Pago PSP runtime incompleto: '+problems.join('; ')"),
  'gate PSP precisa falhar uma única vez com diagnóstico consolidado'
);
assert.ok(
  !remoteFinancePspReadiness.includes('MERCADOPAGO_ACCESS_TOKEN=')
  &&!remoteFinancePspReadiness.includes('MERCADOPAGO_WEBHOOK_SECRET='),
  'probe PSP não pode versionar valores de secrets'
);

assert.ok(remoteAdminTurnstile.includes('CHROME_START_ATTEMPTS=3')&&remoteAdminTurnstile.includes('CHROME_START_POLLS=80'),'sonda Turnstile precisa tolerar startup lento do Chrome sem remover fail-closed');
assert.ok(remoteAdminTurnstile.includes('--disable-dev-shm-usage')&&remoteAdminTurnstile.includes('--remote-debugging-address=127.0.0.1'),'Chrome do runner precisa usar configuração headless resiliente e debug apenas local');
assert.ok(remoteAdminTurnstile.includes("stdio:['ignore','ignore','pipe']")&&remoteAdminTurnstile.includes('compactDiagnostics'),'falha de startup do Chrome precisa preservar diagnóstico em vez de descartar stderr');
assert.ok(remoteAdminTurnstile.includes("initial.host,'admin.tamao.com.br'")&&remoteAdminTurnstile.includes('hardConfigError')&&remoteAdminTurnstile.includes("assert.notEqual(state.status,'unsupported'"),'retry de infraestrutura não pode afrouxar hostname/sitekey/API/erros duros do Turnstile');

const remotePortalReadiness=read('tests/remote-admin-readiness.mjs');
assert.ok(remotePortalReadiness.includes("customer:{origin:'https://tamao.com.br'")&&remotePortalReadiness.includes("merchant:{origin:'https://parceiro.tamao.com.br'")&&remotePortalReadiness.includes("admin:{origin:'https://admin.tamao.com.br'"),'sonda remota precisa verificar cliente, parceiro e admin nos domínios oficiais');
assert.ok(remotePortalReadiness.includes('sourceShas.size===1')&&remotePortalReadiness.includes('commonSourceSha'),'sonda remota precisa exigir o mesmo SHA fonte entre os três portais');
assert.ok(remotePortalReadiness.includes('TAMAO_EXPECTED_SOURCE_SHA')&&remotePortalReadiness.includes('expectedSourceMatches'),'sonda estrita precisa reprovar portais uniformemente atrasados em relação ao SHA esperado');
assert.ok(remotePortalReadiness.includes('TEST_TURNSTILE_KEYS')&&remotePortalReadiness.includes('runtime remoto usa chave Turnstile de teste/demo'),'sonda remota precisa reprovar chave Turnstile de teste/demo');
const portalIntegrityGate=read('supabase/migrations/20261005114500_live_portal_integrity_gate_v1_70_7.sql');
assert.ok(portalIntegrityGate.includes("v_security:=array_append(v_security,'live_portals_verification_required')"),'atestado live vencido/ausente precisa ser bloqueio técnico não confirmável');
assert.ok(!portalIntegrityGate.includes("v_warnings:=array_append(v_warnings,'live_portals_verification_required')"),'integridade de deploy não pode voltar a ser warning confirmável pelo admin');
assert.ok(admin.includes('Portais oficiais sem verificação técnica recente e consistente.'),'Central de Produção precisa explicar o bloqueio técnico de atestado live');

for(const publicFn of ['capture-prelaunch-lead','submit-public-request','capture-marketing-event']){
  assert.ok(
    functionConfig.includes('[functions.'+publicFn+']')&&functionConfig.split('[functions.'+publicFn+']')[1]?.split('[functions.')[0].includes('verify_jwt = false'),
    publicFn+' precisa persistir verify_jwt=false no config.toml'
  );
}
assert.ok(admin.includes('bootstrapStatus:null')&&admin.includes('bootstrapError:null'),'runtime admin precisa distinguir autorização de falha de bootstrap');
assert.ok(admin.includes("adminRuntime.status='bootstrap-error'")&&admin.includes('Nenhuma permissão foi concedida por fallback'),'falha do bootstrap precisa fechar acesso e explicar ausência de fallback');
assert.ok(admin.includes('adminRetryBootstrapFromUi')&&admin.includes('Validar acesso novamente'),'admin precisa permitir repetir a validação sem criar permissão no browser');
assert.ok(admin.includes('reserva criptográfica server-side'),'UI deve explicar que o primeiro admin não nasce por autoelevação');
assert.ok(admin.includes('seq!==adminRuntime.refreshSeq'),'resposta administrativa obsoleta não pode sobrescrever estado mais novo');
assert.ok(backend.includes('liveRuntime.actionPending'),'polling precisa respeitar ação em andamento');
assert.ok(backend.includes('merchantProcessOrderAlerts')&&backend.includes("OFFERED_TO_MERCHANT"),'polling da revenda precisa detectar pedido novo aguardando aceite');
assert.ok(backend.includes("String(merchant?.memberRole||'')==='driver'")&&backend.includes("'PREPARING','AT_RISK','OUT_FOR_DELIVERY','ARRIVING'"),'motorista precisa detectar nova entrega atribuída sem receber ofertas de outros pedidos');
assert.ok(backend.includes('navigator.vibrate?.([180,80,180,80,260])')&&backend.includes('merchantPlayAlertTone'),'alerta opt-in precisa combinar vibração e sinal sonoro quando suportado');
assert.ok(backend.includes("Um pedido aguarda seu aceite.")&&backend.includes("Uma entrega foi atribuída a você."),'notificação deve usar copy operacional genérica sem PII');
assert.ok(!backend.includes("body:o.address")&&!backend.includes("body:o.customerPhone"),'notificação nunca pode incluir endereço ou telefone');
assert.ok(merchant.includes('O navegador pode suspender essas consultas em segundo plano')&&merchant.includes('Com o navegador fechado, não há garantia de alertas'),'UI não pode vender polling local como push fechado');
assert.ok(sw.includes("self.addEventListener('notificationclick'")&&sw.includes("?merchant=1#merchant"),'clique na notificação precisa voltar ao painel operacional');
assert.ok(bootstrap.includes('merchantEnableAlertsFromUi')&&bootstrap.includes('merchantDisableAlertsFromUi'),'ações de opt-in de alerta precisam estar acessíveis pela UI');
assert.ok(read('supabase/functions/get-offers/index.ts').includes('create_quote_snapshot'),'ofertas devem persistir snapshot por RPC atômica');
assert.ok(!read('supabase/functions/get-offers/index.ts').includes('.from("quotes")\n        .insert'),'Edge não deve montar quote em duas gravações separadas');
assert.ok(read('supabase/functions/get-offers/index.ts').includes('get-offers-hour'),'consulta de oferta precisa também de quota horária');

assert.ok(backend.includes("customer-summary"),'frontend live deve usar projeção financeira mínima');
assert.ok(backend.includes('lastFinancialSyncAttemptAt')&&backend.includes('now-liveRuntime.lastFinancialSyncAttemptAt<CUSTOMER_FINANCIAL_REFRESH_MS')&&backend.includes('const CUSTOMER_FINANCIAL_REFRESH_MS=5*60*1000;'),'resumo financeiro deve ter refresh passivo limitado, mantendo force após conclusão');
assert.ok(backend.includes('changed=(await liveSyncFinancialProfile())||changed'),'polling deve atualizar cashback/comissão mesmo sem pedido ativo');
assert.ok(!backend.includes(".from('wallet_entries')"),'frontend não pode ler ledger financeiro bruto');
assert.ok(!backend.includes(".from('profiles')"),'frontend não pode ler tabela de perfis diretamente');
assert.ok(merchant.includes('Pagamento recebido'),'painel precisa exigir confirmação explícita de pagamento');
assert.ok(core.includes('paymentConfirmed!==true'),'autoridade demo deve bloquear settlement sem pagamento');
assert.ok(backend.includes("storageKey:'chama-sg-merchant-auth-v1'"),'sessão da revenda deve usar storage separado do cliente');
assert.ok(backend.includes('signInWithOtp'),'revenda deve usar login permanente por e-mail');
assert.ok(backend.includes("merchant-orders")&&backend.includes("merchant-action")&&backend.includes("merchant-ops"),'portal real deve operar somente pelas Edge Functions');
assert.ok(merchant.includes('merchantLivePage'),'UI deve possuir painel real da revenda');
assert.ok(merchant.includes('Endereço protegido até o aceite'),'painel real não pode expor endereço antes do aceite');
assert.ok(merchant.includes('Pagamento recebido'),'painel real deve exigir confirmação de pagamento');
assert.ok(core.includes('grossCents*100'),'demo deve calcular cashback proporcional ao pedido');
assert.ok(read('js/welcome-bonus.js').includes('async function liveUpgradeAccount(')&&
  deferredRegister.includes('tamaoRegisterIdentifiedAccount'),
  'guest identity can be upgraded by a deferred, recoverable account flow');
assert.ok(growth.includes('Vincule um e-mail à sua conta')&&growth.includes('Conta habilitada para comissão.'),'UI deve explicar o gate de identidade para comissão disponível');
assert.ok(read('supabase/functions/customer-summary/index.ts').includes('cashEarningEligible'),'resumo financeiro precisa expor elegibilidade de comissão');
assert.ok(read('supabase/functions/customer-summary/index.ts').includes('ACTIVE_ORDER_STATUSES'),'customer-summary precisa recuperar pedido ativo server-side');
assert.ok(read('supabase/functions/customer-summary/index.ts').includes('activeOrderId'),'projeção mínima precisa devolver o pedido ativo para recuperação após ACK perdido');
assert.ok(backend.includes('summary?.activeOrderId')&&backend.includes('localStorage.setItem(CHAMA_BACKEND.orderStorageKey,liveRuntime.orderId)'),'cliente deve persistir pedido ativo recuperado pelo servidor');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('Seu papel não pode manter a operação ativa.'),'heartbeat não pode ser mantido por papel não operacional');
assert.ok(backend.includes('merchantRuntime.heartbeatError')&&backend.includes('if(merchantRuntime.merchant?.online===true||activeOrders)await merchantHeartbeat();')&&backend.indexOf('await merchantHeartbeat();',backend.indexOf('async function merchantPoll('))<backend.indexOf('await merchantRefresh({silent:true});',backend.indexOf('async function merchantPoll(')),'polling da revenda deve confirmar presença antes de projetar o estado atualizado');
assert.ok(backend.includes("liveRuntime.error=String(error?.message||error||'Não foi possível atualizar o pedido.')")&&customer.includes('Acompanhamento temporariamente sem conexão.'),'tracking cliente precisa tornar falha de polling visível sem fingir status ao vivo');
assert.ok(backend.includes('await merchantRefresh({silent:true});')&&backend.includes('merchantRuntime.nextRecoveryAt=Date.now()+merchantRecoveryDelayMs(failures)')&&backend.includes('}catch{\n    if(merchantCanRecover()){'),'polling da revenda precisa renderizar imediatamente o estado indisponível');
assert.ok(admin.includes("await adminRefresh({silent:true});\n    render();\n  }catch{\n    render();"),'polling admin precisa renderizar imediatamente o estado indisponível');
assert.ok(merchant.includes('heartbeatFresh')&&merchant.includes('SEM CONEXÃO'),'painel não pode exibir ONLINE quando heartbeat já ficou velho');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('selected.member_role==="driver"')&&read('supabase/functions/merchant-orders/index.ts').includes('.eq("assigned_delivery_user_id",user.id)'),'driver deve abrir somente a fila atribuída à própria identidade');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('selectMerchantMembership'),'seleção default de revenda deve preferir membership operacional');
assert.ok(backend.includes("localStorage.removeItem('chama-merchant-selected-v1')"),'logout/fallback deve limpar seleção de revenda persistida');
assert.ok(backend.includes('recoverSelection=true')&&backend.includes('staleSelected&&recoverSelection'),'frontend deve recuperar seleção antiga pertencente a outra conta');
assert.ok(merchant.includes("MERCHANT_ROLE_NOT_ENABLED"),'UI deve distinguir papel ainda não habilitado de ausência de vínculo');
const merchantOpsRegistrySource=read('supabase/functions/merchant-ops/index.ts');
assert.ok(merchantOpsRegistrySource.includes('.from("product_delivery_profiles")')&&merchantOpsRegistrySource.includes('.eq("merchant_add_allowed",true)'),'merchant API deve consultar o registro server-side antes de incluir SKU');
assert.ok(merchantOpsRegistrySource.includes('const productName=String(productProfile.product_name)'),'nome de produto da revenda deve vir do registro canônico, não de allowlist local');
assert.ok(core.includes("P20:{name:'Gás P20'")&&core.includes("P45:{name:'Gás P45'"),'cliente pode manter defaults de demonstração sem transformá-los em oferta real');
assert.ok(core.includes('function ensureProductDefinition(value,meta=null)')&&core.includes("meta?.productName"),'cliente precisa materializar dinamicamente metadados sanitizados do registro');
assert.ok(core.includes("categoryKey:categoryKey||'other'")&&core.includes("registry:true"),'produto geral recebido do servidor precisa virar definição real no frontend');
assert.ok(backend.includes('ensureProductDefinition?.(code,definition)'),'market-status deve hidratar no cliente os produtos configurados com seus metadados');
assert.ok(merchant.includes('merchantLiveAddGlp')&&merchant.includes('merchantLiveAddRegisteredProduct'),'painel real deve preservar fluxo GLP e permitir produto geral liberado pelo admin');
const sharedDomain=read('supabase/functions/_shared/domain.js');
assert.ok(sharedDomain.includes('isSupportedProductCode')&&sharedDomain.includes("/^[A-Z][A-Z0-9_]{1,31}$/"),'domínio compartilhado deve validar somente a forma segura do código');
assert.ok(sharedDomain.includes('product_delivery_profiles antes de qualquer oferta ou escrita'),'domínio compartilhado deve declarar que o registro server-side é a autoridade de existência');
assert.ok(sharedDomain.includes("invariant(isSupportedProductCode(code),'INVALID_PRODUCT'"),'normalização de itens deve rejeitar formato de SKU inválido antes de consultar o registro');
const getOffersRegistrySource=read('supabase/functions/get-offers/index.ts');
assert.ok(getOffersRegistrySource.includes('.from("product_delivery_profiles")')&&getOffersRegistrySource.includes('.from("product_categories")'),'get-offers precisa validar produto e categoria ativos no registro server-side');
assert.ok(getOffersRegistrySource.includes('requestedProductCodes.some')&&getOffersRegistrySource.includes('INVALID_PRODUCT'),'oferta não pode prosseguir com SKU ausente ou pausado');
const generalizedProducts=read('supabase/migrations/20261001162000_generalized_product_code_contract.sql');
for(const table of ['catalog_items','quote_items','order_items','order_requote_items']){
  assert.ok(generalizedProducts.includes('alter table public.'+table),table+' precisa receber contrato generalizado de product_code');
}
assert.ok(generalizedProducts.includes("^P([1-9]|[1-8][0-9]|90)$"),'constraint deve aceitar exatamente GLP P1..P90');
assert.ok(merchant.includes('serverOnly'),'catálogo real deve renderizar SKUs vindos do servidor além do mapa local');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('cnpj_verified_at')&&read('supabase/functions/admin-ops/index.ts').includes('anp_verified_at'),'admin deve projetar relógios independentes de compliance');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('CNPJ_REVERIFICATION_REQUIRED'),'merchant ops deve traduzir CNPJ vencido');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('ANP_REVERIFICATION_REQUIRED'),'merchant ops deve traduzir ANP vencida');
assert.ok(admin.includes('Última verificação:'),'admin UI deve exibir idade das evidências');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('merchant_cnpj_compliance_current'),'painel da revenda deve receber compliance CNPJ vigente');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('merchant_anp_compliance_current'),'painel da revenda deve receber compliance ANP vigente');
assert.ok(merchant.includes('Compliance vigente.'),'painel deve mostrar compliance vigente');
assert.ok(merchant.includes('Revalidação necessária antes de operar.'),'painel deve explicar compliance vencido');
assert.ok(merchant.includes('canGoOnline'),'botão online deve considerar compliance e confirmação comercial');
assert.match(merchant,/const commercialReady=freshness\.allFresh&&m\.acceptsCitywide===true&&paymentReady/,'UI só pode permitir ONLINE com cobertura da cidade explicitamente ativa');
assert.match(merchant,/id="live-citywide" type="checkbox" \$\{m\.acceptsCitywide===true\?/,'Formulário não pode presumir cobertura desconhecida');
assert.ok(merchant.includes('atendimento na cidade desativado'),'painel deve explicar bloqueio por cobertura local em qualquer cidade');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('DELIVERY_AREA_REQUIRED'),'backend deve bloquear ONLINE sem cobertura da cidade da revenda');
const merchantConfigConcurrency=read('supabase/migrations/20261006101500_merchant_config_concurrency_v1_70_24.sql');
const catalogRetryAuthority=read('supabase/migrations/20261006160000_catalog_retry_authority_v1_70_27.sql');
assert.ok(merchantConfigConcurrency.includes('online=case when v_citywide then online else false end'),'desativar a área do piloto deve pausar novos pedidos na mesma transação da configuração');



assert.ok(backend.includes('merchantOriginSafe'),'frontend da revenda precisa bloquear origem compartilhada');
assert.ok(backend.includes('CHAMA_MERCHANT_ORIGIN'),'origem dedicada da revenda precisa ser configurável');
assert.ok(backend.includes('function buildPortalHref'),'navegação entre portais precisa de autoridade explícita de origem');
assert.ok(backend.includes("buildPortalHref(globalThis.CHAMA_MERCHANT_ORIGIN,'merchant')"),'CTA de revenda precisa navegar para a origem dedicada configurada');
assert.ok(backend.includes("configuredPortalRole==='customer'")&&backend.includes("configuredPortalRole==='merchant'"),'bundle live precisa ligar somente o runtime correspondente ao papel configurado');
assert.ok(admin.includes("CHAMA_PORTAL_ROLE")&&admin.includes("==='admin'"),'bundle admin precisa depender do papel isolado quando configurado');
assert.ok(read('scripts/generate-runtime-config.mjs').includes('CHAMA_PORTAL_ROLE')&&read('scripts/generate-runtime-config.mjs').includes('requirePortalRole'),'gerador live precisa exigir papel explícito');
assert.ok(read('scripts/build-live-portals.mjs').includes('buildLivePortals')&&read('scripts/build-live-portals.mjs').includes('forbidden live portal path'),'build live precisa separar artefatos e bloquear diretórios internos');
assert.ok(read('scripts/build-live-portals.mjs').includes('Cloudflare Turnstile test/demo key is forbidden'),'build live precisa bloquear chave de teste do Turnstile');
assert.ok(netlifyConfig.includes('command = "node scripts/build-netlify-portal.mjs"')&&netlifyConfig.includes('publish = "dist/netlify"'),'Netlify precisa usar build zero-config versionado');
assert.ok(
  netlifyConfig.includes('ignore = "if [ \\"$CONTEXT\\" = \\"production\\" ]; then exit 1; else exit 0; fi"'),
  'fallback Netlify precisa cancelar deploy-preview/branch-deploy e construir somente production'
);
assert.ok(netlifyBuilder.includes('SITE_ROLE_BY_NAME')&&netlifyBuilder.includes("'chama-sg-admin':'admin'")&&netlifyBuilder.includes('COMMIT_REF')&&netlifyBuilder.includes('portal-build.json'),'builder Netlify precisa inferir role pelo projeto, preservar SHA e validar metadata');
assert.ok(netlifyBuilder.includes('buildLivePortals')&&netlifyBuilder.includes("fs.cpSync(source,publish"),'Netlify deve publicar somente o bundle isolado da role configurada');
assert.ok(netlifyBuilder.includes("'https://chama-sg-cliente.netlify.app'")&&netlifyBuilder.includes("'https://chama-sg-revenda.netlify.app'")&&netlifyBuilder.includes("'https://chama-sg-admin.netlify.app'"),'origens Netlify atuais precisam ter defaults versionados para reduzir configuração manual');
assert.ok(cloudflarePortalBuilder.includes("'tamao-sg-cliente'")&&cloudflarePortalBuilder.includes("'tamao-sg-revenda'")&&cloudflarePortalBuilder.includes("'tamao-sg-admin'"),'builder Cloudflare precisa mapear os três projetos isolados');
assert.ok(cloudflarePortalBuilder.includes('CF_PAGES_URL')&&cloudflarePortalBuilder.includes('CF_PAGES_COMMIT_SHA'),'builder Cloudflare precisa inferir projeto/SHA do ambiente Pages');
assert.ok(cloudflarePortalBuilder.includes("'https://tamao-sg-cliente.pages.dev'")&&cloudflarePortalBuilder.includes("'https://tamao-sg-revenda.pages.dev'")&&cloudflarePortalBuilder.includes("'https://tamao-sg-admin.pages.dev'"),'origens Cloudflare Pages precisam ficar versionadas');
assert.ok(cloudflarePortalBuilder.includes("PUBLIC_TURNSTILE_SITE_KEY='0x4AAAAAAFNKDvnzxtYQ9WM2'"),'site key pública Turnstile pode ser versionada para reduzir configuração manual');
assert.ok(read('.github/workflows/build-live-portals.yml').includes('CHAMA_TURNSTILE_SITE_KEY: 0x4AAAAAAFNKDvnzxtYQ9WM2')&&!read('.github/workflows/build-live-portals.yml').includes('turnstile_site_key:'),'workflow live deve consumir a site key pública canônica sem exigir digitação manual');
assert.ok(!read('.github/workflows/build-live-portals.yml').includes('secrets.CHAMA_TURNSTILE_SITE_KEY'),'site key pública não deve exigir GitHub Secret');
assert.ok(read('.github/workflows/build-live-portals.yml').includes('Create immutable handoff checksums')&&read('.github/workflows/build-live-portals.yml').includes('SHA256SUMS.txt'),'artefatos live precisam levar checksums de handoff');
assert.ok(read('.github/workflows/build-live-portals.yml').match(/retention-days:\s*3/g)?.length===3,'os três artefatos live devem expirar em três dias');
assert.ok(read('.github/workflows/build-live-portals.yml').includes('tamao-live-customer')&&read('.github/workflows/build-live-portals.yml').includes('tamao-live-merchant')&&read('.github/workflows/build-live-portals.yml').includes('tamao-live-admin'),'job de produção precisa produzir três artefatos independentes');
assert.ok(backend.includes("buildPortalHref(globalThis.CHAMA_CUSTOMER_ORIGIN,'customer')"),'retorno ao cliente precisa navegar para a origem dedicada configurada');
assert.ok(admin.includes("buildPortalHref?.(globalThis.CHAMA_ADMIN_ORIGIN,'admin')"),'entrada administrativa precisa navegar para a origem dedicada configurada');
assert.ok(!backend.includes("const url=new URL(location.href);\n  url.search='';\n  url.searchParams.set('merchant','1')"),'portal merchant não pode reutilizar cegamente a origem atual');
for(const fn of ['merchant-orders','merchant-action','merchant-ops','merchant-team','complete-delivery','submit-merchant-application','merchant-billing-pix','get-order']){
  const source=read('supabase/functions/'+fn+'/index.ts');
  assert.ok(source.includes('MERCHANT_ALLOWED_ORIGIN'),fn+' precisa exigir origem dedicada');
  assert.ok(source.includes('(Deno.env.get("MERCHANT_ALLOWED_ORIGIN")??"").trim()'),fn+' não pode reautorizar Netlify por fallback implícito');
  assert.ok(source.includes('https://parceiro.tamao.com.br')&&source.includes('https://tamao-sg-revenda.pages.dev'),fn+' precisa manter apenas origens canônicas da revenda mais override explícito');
  assert.ok(!source.includes('chama-sg-revenda.netlify.app'),fn+' não pode manter origem Netlify legada no backend privilegiado');
  assert.ok(!source.includes('const PROD_ORIGIN="https://carloskk07.github.io"'),fn+' não pode confiar no GitHub Pages compartilhado');
}
assert.ok(read('supabase/functions/submit-merchant-application/index.ts').includes('MERCHANT_ALLOWED_ORIGIN'),'cadastro de empresa deve aceitar a origem dedicada da revenda, não a origem do cliente');
assert.ok(!read('supabase/functions/submit-merchant-application/index.ts').includes('CUSTOMER_ALLOWED_ORIGIN'),'cadastro de empresa não pode ficar preso à origem do cliente');
assert.ok(read('supabase/functions/get-order/index.ts').includes('MERCHANT_ORIGIN_REQUIRED'),'leitura individual da revenda deve exigir origem dedicada');
assert.ok(read('supabase/functions/get-order/index.ts').includes('merchantOriginAllowed'),'get-order precisa distinguir origem cliente de origem merchant');
assert.ok(merchant.includes('Este endereço não permite operar a revenda')&&merchant.includes('origem compartilhada'),'UI deve explicar o bloqueio de origem da revenda');
assert.ok(backend.includes('customerOriginSafe'),'frontend cliente live precisa bloquear origem compartilhada');
assert.ok(backend.includes('CHAMA_CUSTOMER_ORIGIN'),'origem dedicada do cliente precisa ser configurável');
for(const fn of ['get-offers','create-order','customer-action','customer-summary','market-status']){
  const source=read('supabase/functions/'+fn+'/index.ts');
  assert.ok(source.includes('CUSTOMER_ALLOWED_ORIGIN'),fn+' precisa exigir origem dedicada do cliente');
  assert.ok(!source.includes('carloskk07.github.io'),fn+' não pode confiar na origem compartilhada do GitHub Pages');
}
assert.ok(read('supabase/functions/get-order/index.ts').includes('CUSTOMER_ORIGIN_REQUIRED'),'get-order precisa exigir origem dedicada para papel customer');
assert.ok(read('supabase/functions/get-order/index.ts').includes('CUSTOMER_ALLOWED_ORIGIN'),'get-order precisa separar origem customer de merchant');
assert.ok(core.includes('ATENDIMENTO INDISPONÍVEL NESTA ORIGEM')&&core.includes('use o endereço oficial do TAMÃO'),'origens não oficiais devem falhar fechado sem linguagem de lançamento');
assert.ok(sw.includes("./js/admin.js"),'runtime admin precisa estar no cache da PWA');
assert.ok(admin.includes("storageKey:'chama-sg-admin-auth-v1'"),'sessão admin deve ser isolada das sessões cliente/revenda');
assert.ok(backend.includes("storage:sessionStorage")&&backend.includes("storageKey:'chama-sg-merchant-auth-v1'"),'sessão da revenda deve ser tab-scoped em sessionStorage');
assert.ok(admin.includes("storage:sessionStorage")&&admin.includes("storageKey:'chama-sg-admin-auth-v1'"),'sessão admin privilegiada deve ser tab-scoped em sessionStorage');
assert.ok(!admin.includes("auth.signInWithOtp"),'browser admin não deve chamar Auth OTP diretamente nem decidir criação de conta');
assert.ok(backend.includes("challenge('merchant_login')"),'login da revenda deve resolver Turnstile antes do magic link');
assert.ok(backend.includes("redirect.searchParams.set('merchant','1')")&&backend.includes("merchantPilotInviteToken();\n  redirect.hash=''"),'magic link da revenda deve reservar o fragmento para os tokens do Supabase');
assert.ok(!backend.includes("redirect.hash=pilotInviteToken?'merchant-join':'merchant'"),'login da revenda não pode competir com o fragmento de autenticação implícita');
assert.ok(backend.includes('shouldCreateUser:true,captchaToken'),'magic link da revenda deve enviar captchaToken ao Supabase');
assert.ok(admin.includes("challenge('admin_login')"),'login admin deve resolver Turnstile antes do magic link');
assert.ok(read('supabase/functions/admin-auth/index.ts').includes('shouldCreateUser:mode==="bootstrap_reserved"')&&read('supabase/functions/admin-auth/index.ts').includes('captchaToken'),'Edge admin deve enviar captcha e só criar conta para a reserva inicial');

assert.ok(admin.includes("/functions/v1/admin-ops"),'admin deve operar somente pela Edge Function protegida');
assert.ok(!admin.includes("service_role")&&!admin.includes("sb_secret_"),'frontend admin jamais pode conter autoridade server-side');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('platform_admins'),'Edge admin deve exigir allowlist server-side');
assert.ok(read('supabase/functions/admin-ops/index.ts').includes('ADMIN_ACCESS_DENIED'),'Edge admin deve negar conta fora da allowlist');
const adminOpsSource=read('supabase/functions/admin-ops/index.ts');
const adminRbacIncidentMigration=read('supabase/migrations/20261007160000_admin_rbac_incidents_v1_71.sql');
const merchantBillingMigration=read('supabase/migrations/20261007173000_merchant_billing_engine_v1_72.sql');
const merchantBillingIndexes=read('supabase/migrations/20261007174500_merchant_billing_fk_indexes_v1_72_1.sql');
const merchantBillingPaymentRequests=read('supabase/migrations/20261007200000_merchant_billing_payment_requests_v1_73.sql');
const merchantBillingPaymentRequestIndexes=read('supabase/migrations/20261007202000_merchant_billing_payment_request_fk_indexes_v1_73_1.sql');
const prepaidCreditExhaustion=read('supabase/migrations/20261007203500_prepaid_credit_exhaustion_v1_74.sql');
const prepaidPlanTransition=read('supabase/migrations/20261007210000_prepaid_plan_transition_policy_v1_75.sql');
const adminBillingMetricsMigration=read('supabase/migrations/20261007213000_admin_merchant_billing_metrics_v1_76.sql');
const merchantBillingReconciliation=read('supabase/migrations/20261007220000_merchant_billing_reconciliation_v1_77.sql');
const exactPaymentConfirmation=read('supabase/migrations/20261007223000_exact_payment_confirmation_v1_78.sql');
const singleD1PaymentAuthority=read('supabase/migrations/20261007230000_single_d1_payment_authority_v1_79.sql');
const uniquePaymentReconciliation=read('supabase/migrations/20261007233000_unique_payment_reconciliation_v1_80.sql');
const paymentEventReconciliation=read('supabase/migrations/20261008001500_payment_event_reconciliation_v1_81.sql');
const paymentEventFkIndexes=read('supabase/migrations/20261008004000_payment_event_fk_indexes_v1_81_1.sql');
const reactivePaymentReconciliation=read('supabase/migrations/20261008010000_reactive_payment_reconciliation_v1_82.sql');
const paymentApprovalProvenance=read('supabase/migrations/20261008013000_payment_approval_provenance_v1_83.sql');
const paymentEventReviewLifecycle=read('supabase/migrations/20261008020000_payment_event_review_lifecycle_v1_84.sql');
const financeQueueSla=read('supabase/migrations/20261008023000_finance_queue_sla_v1_85.sql');
const canonicalPaymentEvent=read('supabase/migrations/20261008030000_canonical_payment_event_v1_86.sql');
const generatedPixBilling=read('supabase/migrations/20261008043000_generated_pix_billing_v1_90.sql');
const pspHealthEventDedup=read('supabase/migrations/20261008060000_psp_health_event_dedup_v1_91.sql');
const pixChargeExpiration=read('supabase/migrations/20261008070000_pix_charge_expiration_v1_94.sql');
const providerCancelCoupling=read('supabase/migrations/20261008074500_provider_charge_cancel_coupling_v1_95.sql');
const providerRefundQuarantine=read('supabase/migrations/20261008083000_provider_refund_quarantine_v1_96.sql');
const refundRecoveryObligation=read('supabase/migrations/20261008093000_refund_recovery_obligation_v1_97.sql');
const refundPaymentEventFkIndex=read('supabase/migrations/20261008094500_refund_payment_event_fk_index_v1_97_1.sql');
const refundRecoveryReconciliation=read('supabase/migrations/20261008100000_refund_recovery_reconciliation_v1_98.sql');
const refundRecoveryExposureCap=read('supabase/migrations/20261008113000_refund_recovery_exposure_cap_v1_99.sql');
const refundRecoveryExactAllocation=read('supabase/migrations/20261008120000_refund_recovery_exact_allocation_v1_100.sql');
const refundAllocationSplit=read('supabase/migrations/20261008124500_refund_allocation_split_v1_101.sql');
const preapprovalRefundNeutrality=read('supabase/migrations/20261008133000_preapproval_refund_neutrality_v1_102.sql');
const providerRefundLockOrder=read('supabase/migrations/20261008140000_provider_refund_lock_order_v1_103.sql');
const providerEvidencePrecedence=read('supabase/migrations/20261008143000_provider_evidence_precedence_v1_104.sql');
const manualPaymentRefundAnchor=read('supabase/migrations/20261008150000_manual_payment_refund_anchor_v1_105.sql');
const reopenRefundRecovery=read('supabase/migrations/20261008163000_reopen_refund_recovery_v1_106.sql');
const refundRecoveryBalanceEquation=read('supabase/migrations/20261008213000_refund_recovery_balance_equation_v1_109.sql');
const orderBillingRebind=read('supabase/migrations/20261008180000_order_billing_rebind_v1_107.sql');
const prepaidReversalD1Netting=read('supabase/migrations/20261008190000_prepaid_reversal_d1_netting_v1_108.sql');
const prepaidSourcePlanFkIndex=read('supabase/migrations/20261008214500_prepaid_source_plan_fk_index_v1_110.sql');
const merchantCreditBalanceEquation=read('supabase/migrations/20261008220000_merchant_credit_balance_equation_v1_111.sql');
const feeCreditLedgerImmutability=read('supabase/migrations/20261008223000_fee_credit_ledger_immutability_v1_112.sql');
const dailyStatementReceivableEquation=read('supabase/migrations/20261008230000_daily_statement_receivable_equation_v1_113.sql');
const dailyStatementResolutionLifecycle=read('supabase/migrations/20261008231500_daily_statement_resolution_lifecycle_v1_114.sql');
const dailyStatementResolutionProvenance=read('supabase/migrations/20261008233000_daily_statement_resolution_provenance_v1_115.sql');
const providerChargeCancelSource=read('supabase/functions/_shared/provider-charge-cancel.js');
const providerCancelMerchantOps=read('supabase/functions/merchant-ops/index.ts');
const billingPaymentWebhookSource=read('supabase/functions/billing-payment-webhook/index.ts');
const wooviPaymentWebhookSource=read('supabase/functions/billing-payment-webhook-woovi/index.ts');
const mercadoPagoPaymentWebhookSource=readMercadoPagoWebhookSource();
const mercadoPagoSharedSource=read('supabase/functions/_shared/mercadopago.js');
const paymentSecretsSource=read('supabase/functions/_shared/payment-secrets.js');
const merchantSalePaymentControlSource=read('supabase/functions/_shared/merchant-sale-payment-control.js');
const merchantPaymentConnectSource=read('supabase/functions/merchant-payment-connect/index.ts');
const merchantPaymentOauthCallbackSource=read('supabase/functions/merchant-payment-oauth-callback/index.ts');
const orderPaymentCheckoutSource=read('supabase/functions/order-payment-checkout/index.ts');
const completeDeliveryPaymentSource=read('supabase/functions/complete-delivery/index.ts');
const customerActionPaymentSource=read('supabase/functions/customer-action/index.ts');
const merchantActionPaymentSource=read('supabase/functions/merchant-action/index.ts');
const getOrderPaymentSource=read('supabase/functions/get-order/index.ts');
const merchantBillingPixSource=read('supabase/functions/merchant-billing-pix/index.ts');
const mercadoPagoPaymentBoundaryMigration=read('supabase/migrations/20261009003357_mercadopago_payment_boundary_v1_121.sql');
const merchantPaymentOauthMigration=read('supabase/migrations/20261009004250_merchant_payment_oauth_authority_v1_122.sql');
const merchantSalePaymentAuthorityMigration=read('supabase/migrations/20261009004636_merchant_sale_payment_authority_v1_123.sql');
const merchantSalePaymentOrderGuardMigration=read('supabase/migrations/20261009005043_merchant_sale_payment_order_guard_v1_125.sql');
const merchantSalePaymentReleaseMigration=read('supabase/migrations/20261009005411_merchant_sale_payment_release_serialization_v1_127.sql');
const merchantPaymentCapabilityMigration=read('supabase/migrations/20261009005938_admin_merchant_payment_capability_v1_129.sql');
const lateProviderIdentityCancelMigration=read('supabase/migrations/20261009024100_late_provider_identity_cancel_v1_131.sql');
const multiPspPaymentCapabilityMigration=read('supabase/migrations/20261009200000_multi_psp_payment_capability_v1_135.sql');
const mercadoPagoWebhookProofMigration=read('supabase/migrations/20261009213000_mp_webhook_remote_proof_v1_137.sql');
assert.ok(merchantBillingIndexes.includes('merchant_billing_accounts_plan_key_idx')&&merchantBillingIndexes.includes('merchant_daily_statements_resolved_by_idx')&&merchantBillingIndexes.includes('merchant_fee_credit_ledger_created_by_idx')&&merchantBillingIndexes.includes('merchant_fee_credit_ledger_order_id_idx')&&merchantBillingIndexes.includes('merchant_fee_credit_ledger_plan_key_idx'),'billing v1.72 precisa cobrir as FKs apontadas pelo advisor do banco');
assert.ok(merchantBillingMigration.includes("'flex_daily','Flex Diário','postpaid_daily',850")&&merchantBillingMigration.includes("'credit_3000','Crédito 3.000','prepaid_credit',650"),'billing v1.72 precisa manter Flex premium e pacotes pré-pagos com desconto progressivo');
assert.ok(merchantBillingMigration.includes('BILLING_PLAN_BELOW_ECONOMIC_FLOOR')&&merchantBillingMigration.includes('variable_cost_bps')&&merchantBillingMigration.includes('minimum_contribution_bps'),'pacotes não podem cair abaixo do piso econômico completo');
assert.ok(merchantBillingMigration.includes("at time zone 'America/Sao_Paulo'")&&merchantBillingMigration.includes("'5 3 * * *'"),'fechamento diário precisa usar o dia comercial de São Gabriel e executar após meia-noite local');
assert.ok(merchantBillingMigration.includes('close_merchant_daily_finance')&&merchantBillingMigration.includes('process_merchant_billing_enforcement'),'motor financeiro precisa fechar D+1 e aplicar enforcement automático');
assert.ok(merchantBillingMigration.includes("sales_hold_reason='daily_statement_overdue'")&&merchantBillingMigration.includes('MERCHANT_FINANCIAL_SALES_HOLD'),'inadimplência precisa bloquear novas vendas sem apagar a revenda');
assert.ok(merchantBillingMigration.includes('before insert or update of merchant_id,proposed_merchant_id on public.orders'),'hold financeiro precisa impedir também reassign/rescue para revenda inadimplente');
assert.ok(merchantBillingMigration.includes('prepaid_fee_reserved_cents_snapshot')&&merchantBillingMigration.includes('credit_reserved_cents'),'crédito de pacote precisa ser reservado por pedido antes do settlement');
assert.ok(merchantBillingMigration.includes('admin_merchant_billing_action')&&merchantBillingMigration.includes("'confirm-package'")&&merchantBillingMigration.includes("'mark-statement-paid'"),'pacotes e quitação diária precisam usar autoridade financeira server-side idempotente');
assert.ok(merchantBillingMigration.includes("revoke all on table public.merchant_daily_statements from public, anon, authenticated")&&merchantBillingMigration.includes("revoke all on table public.merchant_fee_credit_ledger from public, anon, authenticated"),'razão financeira das revendas precisa permanecer server-only');
assert.ok(merchantBillingPaymentRequests.includes('create table if not exists public.merchant_billing_payment_requests')&&merchantBillingPaymentRequests.includes("request_kind in ('package_purchase','statement_payment')"),'v1.73 precisa persistir solicitações financeiras explícitas da revenda');
assert.ok(merchantBillingPaymentRequests.includes('merchant_billing_one_pending_package_uq')&&merchantBillingPaymentRequests.includes('merchant_billing_one_pending_statement_uq'),'v1.73 precisa impedir solicitações pendentes conflitantes para pacote e fechamento');
assert.ok(merchantBillingPaymentRequests.includes('payment_request_id uuid')&&merchantBillingPaymentRequests.includes('PACKAGE_PAYMENT_REQUEST_REQUIRED'),'crédito de pacote precisa estar estruturalmente ligado a uma solicitação financeira');
assert.ok(merchantBillingPaymentRequests.includes('merchant_billing_request_action')&&merchantBillingPaymentRequests.includes('admin_merchant_billing_payment_request_action'),'revenda e admin precisam usar autoridades idempotentes separadas para solicitar e confirmar');
assert.ok(merchantBillingPaymentRequests.includes("v_role not in ('owner','manager')")&&merchantBillingPaymentRequests.includes("v_role not in ('superadmin','finance')"),'solicitação e aprovação financeira precisam respeitar papéis server-side');
assert.ok(merchantBillingPaymentRequests.includes("request_kind='package_purchase'")&&merchantBillingPaymentRequests.includes("entry_type,amount_cents,plan_key,reference,created_by,payment_request_id"),'aprovação de pacote precisa gerar ledger vinculado à solicitação');
assert.ok(merchantBillingPaymentRequests.includes("request_kind='statement_payment'")&&merchantBillingPaymentRequests.includes("set status='paid'"),'aprovação de pagamento diário precisa quitar o fechamento pelo backend');
assert.ok(merchantBillingPaymentRequests.includes("revoke all on table public.merchant_billing_payment_requests from public, anon, authenticated"),'solicitações financeiras precisam permanecer server-only');
assert.ok(merchantBillingPaymentRequestIndexes.includes('merchant_billing_payment_requests_plan_key_idx'),'v1.73.1 precisa cobrir a FK plan_key apontada pelo advisor de produção');
assert.ok(prepaidCreditExhaustion.includes('v_available>=v_package_fee')&&prepaidCreditExhaustion.includes('v_reservation:=least(v_flex_fee,v_available)::integer'),'v1.74 precisa exigir cobertura total para o desconto e usar saldo residual apenas contra a taxa Flex');
assert.ok(prepaidCreditExhaustion.includes("then 'flex_daily'")&&prepaidCreditExhaustion.includes('credit_balance_cents-v_order.prepaid_fee_reserved_cents_snapshot=0'),'conta precisa voltar ao Flex automaticamente somente quando saldo e reservas zerarem');
assert.ok(prepaidCreditExhaustion.includes("'postpaidDueCents',greatest(v_platform_fee-v_credit_applied,0)"),'diferença não coberta pelo último crédito precisa continuar no D+1');
assert.ok(merchant.includes('saldo é usado até o último centavo')&&merchant.includes('abatido da taxa Flex daquela venda')&&merchant.includes('plano volta ao Flex automaticamente'),'portal da revenda precisa explicar exaustão sem saldo preso nem desconto residual abusável');
assert.ok(prepaidPlanTransition.includes('PREPAID_PLAN_DOWNGRADE_WITH_ACTIVE_CREDIT'),'v1.75 precisa bloquear downgrade de pacote com crédito ativo');
assert.ok(prepaidPlanTransition.includes('validate_billing_package_request_transition_trg'),'solicitação de pacote precisa ser validada antes de ficar pendente');
assert.ok(prepaidPlanTransition.includes('enforce_billing_account_plan_transition_trg'),'mudança da conta precisa ter proteção estrutural independente da UI');
assert.ok(prepaidPlanTransition.includes("v_target.billing_mode='postpaid_daily'")&&prepaidPlanTransition.includes('new.credit_balance_cents'),'Flex não pode herdar saldo pré-pago remanescente');
assert.ok(merchant.includes('Proteção do saldo atual.')&&merchant.includes('upgrade')&&merchant.includes('downgrade'),'portal precisa explicar recarga, upgrade e downgrade de pacote');
assert.ok(adminRbacIncidentMigration.includes("admin_role in ('superadmin','operations','finance','support','compliance','readonly')"),'migration RBAC precisa declarar papéis administrativos canônicos');
assert.ok(adminRbacIncidentMigration.includes('LAST_SUPERADMIN_CANNOT_BE_REMOVED')&&adminRbacIncidentMigration.includes('enforce_platform_superadmin_continuity'),'último Superadmin ativo precisa ser protegido estruturalmente');
assert.ok(adminRbacIncidentMigration.includes('create table if not exists public.platform_incidents')&&adminRbacIncidentMigration.includes('alter table public.platform_incidents enable row level security'),'incidentes precisam ser persistentes, server-only e protegidos por RLS');
assert.ok(adminRbacIncidentMigration.includes('admin_platform_admin_access_action')&&adminRbacIncidentMigration.includes('admin_incident_action'),'RBAC e incidentes precisam ter autoridades idempotentes próprias');
const incidentFkIndexes=read('supabase/migrations/20261007183000_platform_incident_fk_indexes_v1_73_1.sql');
assert.ok(incidentFkIndexes.includes('platform_incidents_created_by_idx')&&incidentFkIndexes.includes('platform_incidents_acknowledged_by_idx')&&incidentFkIndexes.includes('platform_incidents_resolved_by_idx'),'FKs administrativos de incidentes precisam de índices de cobertura');
assert.ok(adminOpsSource.includes('async function adminSearch(')&&adminOpsSource.includes('async function adminEntityDetail(')&&adminOpsSource.includes('async function adminSystemHealth('),'admin-ops precisa concentrar busca, detalhe e saúde no backend');
assert.ok(adminOpsSource.includes('ADMIN_ROLE_ACTIONS')&&adminOpsSource.includes('requireAdminAction'),'admin-ops precisa autorizar mutações por perfil, não apenas por admin ativo');
assert.ok(adminOpsSource.includes('function scopeAdminSummary(')&&adminOpsSource.includes('function scopeEntityDetail('),'leituras administrativas também precisam aplicar least privilege server-side');
assert.ok(adminOpsSource.includes('function redactOrderForFinance(')&&adminOpsSource.includes('customer_phone_digits')&&adminOpsSource.includes('address_text'),'perfil financeiro precisa receber pedidos sem PII operacional de entrega');
assert.ok(adminOpsSource.includes('function adminRoleAuditMatch(')&&adminOpsSource.includes('adminAuditSearch(admin:any,body:any,role:string)'),'auditoria pesquisável precisa ser filtrada pelo perfil administrativo');
assert.ok(adminOpsSource.includes('adminSearch(admin:any,rawQuery:unknown,role:string)')&&adminOpsSource.includes('adminEntityDetail(admin:any,entityType:unknown,rawId:unknown,role:string)'),'busca e visões 360 precisam receber o papel administrativo explicitamente');
assert.ok(adminOpsSource.includes('results.filter((x:any)=>allowedTypes.has(x.type))'),'busca global precisa filtrar tipos de resultado conforme o papel');
assert.ok(adminOpsSource.includes('async function adminAuditSearch(')&&adminOpsSource.includes('async function adminIncidentList('),'admin-ops precisa expor auditoria pesquisável e fila de incidentes');
assert.ok(adminOpsSource.includes('admin_platform_admin_access_action')&&adminOpsSource.includes('admin_incident_action'),'mutações de RBAC e incidentes precisam usar RPCs server-side idempotentes');
assert.ok(adminOpsSource.includes('"merchant-billing-action"')&&adminOpsSource.includes('admin_merchant_billing_action'),'admin-ops precisa expor cobrança diária somente pela autoridade financeira dedicada');
assert.ok(adminOpsSource.includes('"merchant-billing-payment-request"')&&adminOpsSource.includes('admin_merchant_billing_payment_request_action'),'admin-ops precisa aprovar/rejeitar solicitações financeiras pela autoridade dedicada');
assert.ok(adminOpsSource.includes('PACKAGE_PAYMENT_REQUEST_REQUIRED'),'admin-ops precisa recusar a antiga confirmação direta de pacote');
assert.ok(adminOpsSource.includes('merchant_billing_payment_requests')&&adminOpsSource.includes('paymentRequests:billingPaymentRequests.data??[]'),'summary financeiro precisa trazer a fila de solicitações pendentes');
assert.ok(adminOpsSource.includes('merchant_billing_plans')&&adminOpsSource.includes('merchant_daily_statements')&&adminOpsSource.includes('merchant_billing_accounts'),'summary financeiro precisa trazer planos, contas e fechamentos diários');
assert.ok(adminOpsSource.includes('if(action==="search")')&&adminOpsSource.includes('if(action==="entity-detail")')&&adminOpsSource.includes('if(action==="system-health")'),'ações administrativas somente leitura precisam ser roteadas antes da exigência de idempotência de mutações');
assert.ok(adminOpsSource.indexOf('if(action==="system-health")')<adminOpsSource.indexOf('const idempotencyKey='),'health/search/detail não podem ser tratados como mutações');
assert.ok(adminOpsSource.includes('verifyLivePortals()')&&adminOpsSource.includes('staleMerchantHeartbeat')&&adminOpsSource.includes('overdueReceivables'),'saúde do sistema precisa cobrir portais, heartbeat e dívida operacional');
assert.ok(!adminOpsSource.includes('admin.from("orders").select("*")'),'Order 360 administrativo não pode projetar credenciais/campos internos por wildcard');
assert.ok(adminOpsSource.includes('delivery_pii_redacted_at')&&!adminOpsSource.includes('pin_hash'),'Order 360 deve projetar minimização de PII sem expor hash do PIN de entrega');
assert.ok(adminOpsSource.includes('requestFingerprint'),'mutações admin devem possuir fingerprint canônico');
assert.ok(adminOpsSource.includes('Idempotency-Key'),'Edge admin deve exigir chave idempotente');
assert.ok(adminOpsSource.includes('admin_execute_action'),'Edge admin deve usar autoridade idempotente única');
assert.ok(adminOpsSource.includes('idempotency-key'),'CORS admin precisa aceitar o header idempotente');
const merchantOpsBillingSource=read('supabase/functions/merchant-ops/index.ts');
const merchantOrdersBillingSource=read('supabase/functions/merchant-orders/index.ts');
assert.ok(merchantOpsBillingSource.includes('PREPAID_PLAN_DOWNGRADE_WITH_ACTIVE_CREDIT'),'merchant-ops precisa traduzir downgrade protegido em conflito legível');
assert.ok(adminBillingMetricsMigration.includes('admin_merchant_billing_metrics')&&adminBillingMetricsMigration.includes("v_role not in ('superadmin','finance','readonly')"),'cockpit financeiro precisa usar RPC server-side com RBAC');
assert.ok(adminBillingMetricsMigration.includes('prepaidCreditBalanceCents')&&adminBillingMetricsMigration.includes('overdueStatementCents')&&adminBillingMetricsMigration.includes('pendingPaymentCents'),'cockpit precisa agregar crédito, D+1 vencido e pagamentos pendentes sobre a base inteira');
assert.ok(adminBillingMetricsMigration.includes("revoke all on function public.admin_merchant_billing_metrics(uuid)")&&adminBillingMetricsMigration.includes('to service_role, postgres'),'métricas financeiras não podem ser executadas diretamente pelo browser');
assert.ok(adminOpsSource.includes('admin_merchant_billing_metrics')&&adminOpsSource.includes('metrics:billingMetrics.data??null'),'admin-ops precisa incorporar os agregados exatos no summary');
assert.ok(admin.includes('function adminBillingMetricsView(metrics)')&&admin.includes('Cockpit financeiro')&&admin.includes('Crédito em circulação')&&admin.includes('Aguardando conferência'),'painel financeiro precisa exibir os agregados server-side com semântica contábil explícita');
assert.ok(merchantBillingReconciliation.includes('admin_merchant_billing_reconciliation')&&merchantBillingReconciliation.includes("v_role not in ('superadmin','finance','readonly')"),'reconciliação financeira precisa ser server-side e restrita a perfis financeiros');
assert.ok(merchantBillingReconciliation.includes('account_ledger_balance_mismatch')&&merchantBillingReconciliation.includes('account_reserved_order_mismatch'),'reconciliador precisa comparar conta com ledger e reservas de pedidos');
assert.ok(merchantBillingReconciliation.includes('approved_package_without_ledger_credit')&&merchantBillingReconciliation.includes('approved_statement_not_paid'),'reconciliador precisa provar os efeitos de aprovações financeiras');
assert.ok(merchantBillingReconciliation.includes('pending_statement_terms_changed')&&merchantBillingReconciliation.includes('pending_payment_review_over_24h'),'reconciliador precisa detectar termos alterados e pagamentos pendentes envelhecidos');
assert.ok(merchantBillingReconciliation.includes('orders_prepaid_fee_open_reservation_idx'),'reconciliação de reservas precisa ter índice parcial dedicado');
assert.ok(merchantBillingReconciliation.includes("revoke all on function public.admin_merchant_billing_reconciliation(uuid)")&&merchantBillingReconciliation.includes('to service_role, postgres'),'RPC de reconciliação não pode ser executado diretamente pelo browser');
assert.ok(adminOpsSource.includes('admin_merchant_billing_reconciliation')&&adminOpsSource.includes('reconciliation:billingReconciliation.data??null'),'admin-ops precisa incorporar a reconciliação independente no summary');
assert.ok(admin.includes('function adminBillingReconciliationView(reconciliation)')&&admin.includes('Reconciliação financeira')&&admin.includes('Conciliação fechada.'),'Financeiro precisa expor estado reconciliado e divergências de forma operacional');
assert.ok(exactPaymentConfirmation.includes('received_amount_cents')&&exactPaymentConfirmation.includes('payment_method'),'v1.78 precisa persistir valor efetivamente recebido e meio de pagamento');
assert.ok(exactPaymentConfirmation.includes('merchant_billing_payment_requests_approved_exact_payment')&&exactPaymentConfirmation.includes('received_amount_cents=expected_amount_cents'),'aprovação financeira precisa exigir valor recebido exatamente igual ao esperado');
assert.ok(exactPaymentConfirmation.includes('PAYMENT_AMOUNT_MISMATCH')&&exactPaymentConfirmation.includes("v_method not in ('pix','bank_transfer','cash','card','other')"),'autoridade financeira precisa rejeitar divergência de valor e meio inválido');
assert.ok(exactPaymentConfirmation.includes('audit_exact_billing_payment_confirmation_trg')&&exactPaymentConfirmation.includes('merchant_billing_payment_exact_confirmed'),'confirmação exata precisa gerar trilha de auditoria estrutural');
assert.ok(exactPaymentConfirmation.includes('admin_merchant_billing_payment_request_action')&&exactPaymentConfirmation.includes('p_received_amount_cents bigint'),'v1.78 precisa expor overload protegido para confirmação exata');
assert.ok(exactPaymentConfirmation.includes("revoke all on function public.admin_merchant_billing_payment_request_action(\n  uuid,uuid,text,text,bigint,text,text,text\n)")&&exactPaymentConfirmation.includes('to service_role, postgres'),'overload financeiro não pode ser executado diretamente pelo browser');
assert.ok(adminOpsSource.includes('receivedAmountCents')&&adminOpsSource.includes('paymentMethod')&&adminOpsSource.includes('p_received_amount_cents')&&adminOpsSource.includes('p_payment_method'),'admin-ops precisa transportar valor e meio confirmados até a autoridade SQL');
assert.ok(admin.includes('adminParseMoneyToCents')&&admin.includes('adminNormalizePaymentMethod')&&admin.includes('Valor efetivamente recebido (R$):'),'UI do admin precisa coletar valor e meio antes da aprovação');
assert.ok(admin.includes('Valor recebido diferente do esperado. Não é possível aprovar esta solicitação.'),'UI deve bloquear divergência de valor antes mesmo do backend');
assert.ok(merchantOrdersBillingSource.includes('received_amount_cents')&&merchantOrdersBillingSource.includes('payment_method'),'snapshot financeiro da revenda precisa expor metadados da confirmação');
assert.ok(merchant.includes('confirmado:')&&merchant.includes('receivedAmountCents')&&merchant.includes('paymentMethod'),'revenda precisa enxergar valor e meio efetivamente confirmados');
assert.ok(singleD1PaymentAuthority.includes('create constraint trigger require_approved_payment_request_for_paid_statement_trg')&&singleD1PaymentAuthority.includes('deferrable initially deferred'),'v1.79 precisa validar a autoridade D+1 no COMMIT para compatibilizar a ordem transacional do fluxo');
assert.ok(singleD1PaymentAuthority.includes("r.status='approved'")&&singleD1PaymentAuthority.includes('r.received_amount_cents=new.amount_due_cents')&&singleD1PaymentAuthority.includes('r.payment_method is not null'),'fechamento positivo pago precisa possuir solicitação aprovada e conciliada exatamente');
assert.ok(singleD1PaymentAuthority.includes('STATEMENT_APPROVED_PAYMENT_REQUEST_REQUIRED'),'bypass server-side de quitação D+1 precisa falhar com erro explícito');
assert.ok(singleD1PaymentAuthority.includes("revoke all on function public.require_approved_payment_request_for_paid_statement()"),'trigger financeiro não pode virar RPC público');
assert.ok(adminOpsSource.includes('STATEMENT_PAYMENT_REQUEST_REQUIRED')&&!adminOpsSource.includes('["set-flex","mark-statement-paid","waive-statement"]'),'admin-ops não pode manter a antiga ação direta de pagamento D+1');
assert.ok(!admin.includes("onclick=\"adminResolveDailyStatement('")||!admin.includes("mark-statement-paid"),'painel admin não pode renderizar botão direto de quitação D+1');
assert.ok(admin.includes('Quitação somente pela fila de pagamentos informados.')&&admin.includes("billingAction!=='waive-statement'"),'UI deve explicar a autoridade única e reservar a ação direta somente ao abono');
assert.ok(uniquePaymentReconciliation.includes('reconciliation_key text')&&uniquePaymentReconciliation.includes('merchant_billing_payment_requests_approved_reconciliation_key_uq'),'v1.80 precisa persistir e impor unicidade global da chave de conciliação aprovada');
assert.ok(uniquePaymentReconciliation.includes("lower(trim(reconciliation_key))")&&uniquePaymentReconciliation.includes("where status='approved'"),'unicidade precisa ser case-insensitive e valer para pagamentos efetivamente aprovados');
assert.ok(uniquePaymentReconciliation.includes('PAYMENT_RECONCILIATION_KEY_ALREADY_USED')&&uniquePaymentReconciliation.includes('get stacked diagnostics v_constraint=constraint_name'),'concorrência na reutilização da mesma transação precisa falhar com erro financeiro explícito');
assert.ok(uniquePaymentReconciliation.includes("'reconciliationKey',new.reconciliation_key"),'auditoria da aprovação precisa carregar o identificador reconciliado');
assert.ok(uniquePaymentReconciliation.includes('p_reconciliation_key text')&&uniquePaymentReconciliation.includes("revoke all on function public.admin_merchant_billing_payment_request_action(\n  uuid,uuid,text,text,bigint,text,text,text,text\n)"),'nova autoridade precisa exigir a chave sem expor execução direta ao browser');
assert.ok(adminOpsSource.includes('reconciliationKey')&&adminOpsSource.includes('p_reconciliation_key')&&adminOpsSource.includes('PAYMENT_RECONCILIATION_KEY_ALREADY_USED'),'admin-ops precisa transportar e traduzir a chave única de conciliação');
assert.ok(admin.includes('EndToEndId do Pix')&&admin.includes('Identificador único da transação/recibo')&&admin.includes('reconciliationKey'),'admin deve coletar uma referência única real antes de aprovar');
assert.ok(merchantOrdersBillingSource.includes('reconciliation_key')&&merchant.includes('r.reconciliationKey'),'histórico da revenda precisa receber o identificador reconciliado confirmado');
assert.ok(paymentEventReconciliation.includes('create table if not exists public.merchant_billing_payment_events')&&paymentEventReconciliation.includes("status in ('received','matched_exact','review_required','already_applied','ignored','applied')"),'v1.81 precisa persistir uma inbox server-only para eventos de pagamento');
assert.ok(paymentEventReconciliation.includes('merchant_billing_payment_events_provider_event_uq')&&paymentEventReconciliation.includes('PAYMENT_EVENT_IDEMPOTENCY_CONFLICT'),'evento de provedor precisa ser idempotente e detectar replay conflitante');
assert.ok(paymentEventReconciliation.includes('merchant_billing_pending_reference_amount_idx')&&paymentEventReconciliation.includes('exact_reference_and_amount'),'matcher precisa usar referência normalizada + valor exato sem adivinhação por valor');
assert.ok(paymentEventReconciliation.includes('multiple_exact_candidates')&&paymentEventReconciliation.includes('reference_found_but_amount_differs')&&paymentEventReconciliation.includes('no_exact_pending_request'),'ambiguidades de conciliação precisam ir para revisão, nunca movimentar saldo');
assert.ok(paymentEventReconciliation.includes('mark_reconciled_payment_event_applied_trg')&&paymentEventReconciliation.includes("status='applied'"),'evento conciliado precisa ser fechado automaticamente quando a solicitação for aprovada');
assert.ok(paymentEventReconciliation.includes("revoke all on table public.merchant_billing_payment_events from public, anon, authenticated")&&paymentEventReconciliation.includes('to service_role, postgres'),'inbox financeira e RPC de ingestão precisam permanecer server-only');
assert.ok(paymentEventFkIndexes.includes('merchant_billing_payment_events_payment_request_idx')&&paymentEventFkIndexes.includes('merchant_billing_payment_events_merchant_idx')&&paymentEventFkIndexes.includes('merchant_billing_payment_events_applied_by_idx'),'v1.81.1 precisa cobrir todas as FKs novas apontadas pelo advisor');
assert.ok(reactivePaymentReconciliation.includes('reconcile_merchant_billing_payment_event')&&reactivePaymentReconciliation.includes('refresh_payment_event_matches_for_request'),'v1.82 precisa centralizar matching e reagir ao ciclo de vida da solicitação');
assert.ok(reactivePaymentReconciliation.includes("after insert or update of status,merchant_reference,expected_amount_cents")&&reactivePaymentReconciliation.includes("new.status='pending'"),'solicitação criada ou alterada deve reavaliar eventos que chegaram antes');
assert.ok(reactivePaymentReconciliation.includes("old.status='pending' and new.status is distinct from 'pending'")&&reactivePaymentReconciliation.includes('e.payment_request_id=old.id')&&reactivePaymentReconciliation.includes('old.merchant_reference'),'cancelamento/rejeição deve liberar e rematchear eventos antes vinculados ou ambíguos');
assert.ok(reactivePaymentReconciliation.includes("new.status='approved' and old.status is distinct from new.status")&&reactivePaymentReconciliation.includes('mark_reconciled_payment_event_applied_trg'),'aprovação deve preservar o trigger de fechamento aplicado sem corrida de rematch');
assert.ok(reactivePaymentReconciliation.includes('payment_request_id=null')&&reactivePaymentReconciliation.includes('merchant_id=null')&&reactivePaymentReconciliation.includes('multiple_exact_candidates'),'ambiguidade precisa limpar vínculos antigos antes de exigir revisão');
assert.ok(reactivePaymentReconciliation.includes("revoke all on function public.reconcile_merchant_billing_payment_event(uuid)")&&reactivePaymentReconciliation.includes('to service_role, postgres'),'matcher reativo não pode ser executável pelo browser');
assert.ok(reactivePaymentReconciliation.includes("v_result:=public.reconcile_merchant_billing_payment_event(v_event.id)"),'ingestão e lifecycle precisam compartilhar a mesma autoridade de matching');
assert.ok(paymentApprovalProvenance.includes('approval_source text')&&paymentApprovalProvenance.includes('provider_payment_event_id uuid'),'v1.83 precisa persistir a proveniência da aprovação financeira');
assert.ok(paymentApprovalProvenance.includes("approval_source in ('manual','provider_event')")&&paymentApprovalProvenance.includes('merchant_billing_payment_requests_approved_source_required'),'toda aprovação precisa declarar origem válida');
assert.ok(paymentApprovalProvenance.includes('merchant_billing_payment_requests_provider_event_uq'),'um evento de provedor não pode comprovar duas solicitações');
assert.ok(paymentApprovalProvenance.includes('PAYMENT_EVENT_NOT_MATCHED_TO_REQUEST')&&paymentApprovalProvenance.includes('PAYMENT_EVENT_APPROVAL_MISMATCH'),'aprovação por evento precisa rejeitar vínculo ou conteúdo divergente');
assert.ok(paymentApprovalProvenance.includes('require_provider_event_approval_consistency_trg')&&paymentApprovalProvenance.includes('deferrable initially deferred'),'proveniência por evento precisa ser revalidada estruturalmente no COMMIT');
assert.ok(paymentApprovalProvenance.includes("v_event.status<>'applied'")&&paymentApprovalProvenance.includes('v_event.payment_request_id is distinct from new.id'),'constraint final precisa provar que o evento foi aplicado à mesma solicitação');
assert.ok(paymentApprovalProvenance.includes("'approvalSource',new.approval_source")&&paymentApprovalProvenance.includes("'providerPaymentEventId',new.provider_payment_event_id"),'auditoria precisa registrar a origem concreta da aprovação');
assert.ok(paymentApprovalProvenance.includes("revoke all on function public.admin_merchant_billing_payment_request_action(\n  uuid,uuid,text,text,bigint,text,text,uuid,text,text\n)"),'nova autoridade de proveniência não pode ser chamada diretamente pelo browser');
assert.ok(adminOpsSource.includes('paymentEventId')&&adminOpsSource.includes('p_payment_event_id')&&adminOpsSource.includes('PAYMENT_EVENT_APPROVAL_MISMATCH'),'admin-ops precisa transportar e tratar o vínculo do evento');
assert.ok(admin.includes('paymentEventId:reconciledEvent?.id??null')&&admin.includes("request.approval_source==='provider_event'"),'admin precisa enviar o evento selecionado e exibir a origem persistida');
assert.ok(merchantOrdersBillingSource.includes('approval_source')&&merchant.includes("r.approvalSource==='provider_event'"),'revenda precisa receber e visualizar a proveniência da confirmação');
assert.ok(paymentEventReviewLifecycle.includes('ignored_at timestamptz')&&paymentEventReviewLifecycle.includes('ignored_by uuid')&&paymentEventReviewLifecycle.includes('ignore_reason text'),'v1.84 precisa preservar quem, quando e por que um evento foi ignorado');
assert.ok(paymentEventReviewLifecycle.includes('merchant_billing_payment_events_ignored_by_idx'),'FK de ignored_by precisa nascer coberta por índice');
assert.ok(paymentEventReviewLifecycle.includes('admin_merchant_billing_payment_event_action')&&paymentEventReviewLifecycle.includes("v_kind not in ('recheck','ignore')"),'lifecycle de eventos precisa usar autoridade financeira dedicada');
assert.ok(paymentEventReviewLifecycle.includes("v_role not in ('superadmin','finance')"),'somente Finance/Superadmin pode decidir eventos de pagamento');
assert.ok(paymentEventReviewLifecycle.includes('PAYMENT_EVENT_MATCHED_CANNOT_IGNORE')&&paymentEventReviewLifecycle.includes("v_event.status<>'review_required'"),'evento exato ou terminal não pode ser ignorado silenciosamente');
assert.ok(paymentEventReviewLifecycle.includes('merchant_billing_payment_event_ignored')&&paymentEventReviewLifecycle.includes('merchant_billing_payment_event_rechecked'),'reprocessamento e descarte precisam deixar trilha no audit log');
assert.ok(paymentEventReviewLifecycle.includes("revoke all on function public.admin_merchant_billing_payment_event_action(")&&paymentEventReviewLifecycle.includes('to service_role, postgres'),'autoridade de lifecycle não pode ser RPC de browser');
assert.ok(adminOpsSource.includes('"merchant-billing-payment-event"')&&adminOpsSource.includes('admin_merchant_billing_payment_event_action'),'admin-ops precisa rotear lifecycle pelo backend idempotente');
assert.ok(admin.includes('adminBillingPaymentEventAction')&&admin.includes('Reprocessar conciliação')&&admin.includes('Ignorar evento'),'Financeiro precisa conseguir reavaliar e encerrar eventos de revisão sem apagá-los');
assert.ok(financeQueueSla.includes("'matchedApprovalTargetHours',2")&&financeQueueSla.includes("'eventReviewTargetHours',4")&&financeQueueSla.includes("'pendingEscalationHours',24"),'v1.85 precisa declarar SLAs financeiros explícitos de 2h/4h/24h');
assert.ok(financeQueueSla.includes('pendingAgeBuckets')&&financeQueueSla.includes('queueSla'),'cockpit server-side precisa devolver idade da fila e estado de SLA sem depender da paginação');
assert.ok(financeQueueSla.includes('matched_payment_approval_sla_over_2h')&&financeQueueSla.includes('payment_event_review_sla_over_4h'),'reconciliador precisa escalar conciliados e eventos em revisão envelhecidos');
assert.ok(financeQueueSla.includes("not exists(\n        select 1\n        from public.merchant_billing_payment_events e")&&financeQueueSla.includes("e.status='matched_exact'"),'alerta genérico >24h não deve duplicar solicitações já conciliadas exatamente');
assert.ok(financeQueueSla.includes('financeQueueSlaBreachCount')&&financeQueueSla.includes('oldestFinanceSlaBreachAt'),'reconciliação precisa resumir violações e a mais antiga');
assert.ok(financeQueueSla.includes("revoke all on function public.admin_merchant_billing_metrics(uuid)")&&financeQueueSla.includes("revoke all on function public.admin_merchant_billing_reconciliation(uuid)"),'métricas e SLA continuam server-only');
assert.ok(admin.includes('SLA financeiro')&&admin.includes('Conciliados prontos')&&admin.includes('Eventos em revisão'),'admin precisa transformar SLA em fila operacional visível');
assert.ok(admin.includes('Nenhum item é cancelado automaticamente.'),'UI precisa deixar explícito que SLA não executa decisão financeira automática');
assert.ok(admin.includes("priority=(x)=>x.status==='matched_exact'?0:1")&&admin.includes("Date.parse(a.requested_at||0)-Date.parse(b.requested_at||0)"),'fila financeira deve ordenar conciliados e solicitações pela urgência/idade');
assert.ok(canonicalPaymentEvent.includes('pg_advisory_xact_lock')&&canonicalPaymentEvent.includes("merchant-billing-payment:"),'v1.86 precisa serializar matching por transação real antes de escolher o evento canônico');
assert.ok(canonicalPaymentEvent.includes('merchant_billing_payment_events_one_matched_transaction_uq')&&canonicalPaymentEvent.includes("where status='matched_exact'"),'índice parcial precisa impedir dois eventos exatos ativos para o mesmo ID');
assert.ok(canonicalPaymentEvent.includes('duplicate_transaction_event')&&canonicalPaymentEvent.includes('canonicalEventId'),'segundo webhook da mesma transação deve ir para revisão com referência ao evento canônico');
assert.ok(canonicalPaymentEvent.includes("new.approval_source='provider_event'")&&canonicalPaymentEvent.includes('e.id=new.provider_payment_event_id'),'aprovação por provedor deve aplicar somente o evento escolhido como prova');
assert.ok(canonicalPaymentEvent.includes("new.approval_source='manual'")&&canonicalPaymentEvent.includes("status='already_applied'")&&canonicalPaymentEvent.includes('manual_approval_payment_already_confirmed'),'aprovação manual deve encerrar evento coincidente sem fingir que ele foi a prova da aprovação');
assert.ok(canonicalPaymentEvent.includes("revoke all on function public.reconcile_merchant_billing_payment_event(uuid)")&&canonicalPaymentEvent.includes("revoke all on function public.mark_reconciled_payment_event_applied()"),'guards canônicos precisam continuar server-only');
assert.ok(admin.includes('adminBillingPaymentMatchReasonLabel')&&admin.includes('outro evento conflitante já é o registro canônico desta transação'),'Financeiro precisa distinguir conflito real de notificação irmã benigna em linguagem operacional');
assert.ok(adminOpsSource.includes('function billingPaymentIngressReadiness()')&&adminOpsSource.includes('BILLING_PAYMENT_WEBHOOK_SECRETS')&&adminOpsSource.includes('BILLING_PAYMENT_WEBHOOK_SECRET'),'v1.87 precisa calcular prontidão do webhook somente no Edge server-side');
assert.ok(adminOpsSource.includes('secret.length>=24')&&adminOpsSource.includes('providerRe.test(name)'),'prontidão só pode contar provedores com nome válido e segredo mínimo configurado');
assert.ok(adminOpsSource.includes('providers:configuredProviders')&&adminOpsSource.includes('providerCount:configuredProviders.length'),'summary pode expor apenas nomes/count dos provedores, nunca seus segredos');
assert.ok(adminOpsSource.includes('paymentIngress:billingPaymentIngressReadiness()'),'summary financeiro precisa carregar a prontidão real do ingress');
assert.ok(adminOpsSource.includes('paymentIngress:null'),'perfis não financeiros precisam receber prontidão de webhook redigida');
assert.ok(admin.includes('Entrada Pix / PSP')&&admin.includes('PSP/Pix ainda não conectado.')&&admin.includes('segredos nunca saem do ambiente server-side'),'Financeiro precisa enxergar claramente se o PSP está realmente conectado sem exposição de segredo');
assert.ok(adminOpsSource.includes('PAYMENT_INGRESS_CONTRACT="tamao_normalized_hmac_v1"'),'contrato normalizado genérico precisa continuar explícito e separado dos adaptadores nativos');
assert.ok(adminOpsSource.includes('normalizedIngressConfigured')&&adminOpsSource.includes('livePspReady')&&adminOpsSource.includes('liveProviderCount'),'readiness precisa separar secret técnico de PSP realmente suportado');
assert.ok(admin.includes('INGRESS PRONTO')&&admin.includes('PSP CONFIGURADO')&&admin.includes('API VALIDADA')&&admin.includes('INTEGRAÇÃO VERIFICADA')&&admin.includes('Canal técnico pronto; PSP automático não configurado.'),'UI precisa distinguir canal técnico, PSP configurado, API autenticada e integração transacional verificada');
assert.ok(admin.includes('PSP configurado; validação transacional pendente.')&&admin.includes('configuração por si só não comprova credencial, webhook e conciliação do PSP')&&admin.includes('API do PSP validada; integração transacional ainda pendente.')&&admin.includes('Testar PSP ativo'),'painel não pode promover configuração ou API válida a integração financeira verificada');
assert.ok(adminOpsSource.includes('LIVE_PAYMENT_PROVIDER_ADAPTERS=new Set<string>(["mercadopago","woovi"])'),'readiness só pode declarar Mercado Pago e Woovi implementados quando ambos os adaptadores nativos estiverem no código');
assert.ok(adminOpsSource.includes('WOOVI_WEBHOOK_AUTHORIZATION')&&adminOpsSource.includes('WOOVI_COMPANY_ID')&&adminOpsSource.includes('wooviReady'),'Woovi só pode ficar live com token privado forte e vínculo da empresa');
assert.ok(adminOpsSource.includes('webhookAuthorizationConfigured')&&adminOpsSource.includes('companyBound')&&adminOpsSource.includes('billing-payment-webhook-woovi'),'readiness do admin precisa explicar exatamente o que falta no adaptador Woovi');
assert.ok(wooviPaymentWebhookSource.includes('WOOVI_PUBLIC_KEYS_URL="https://api.woovi.com/api/v1/webhook/public-keys"'),'adaptador Woovi precisa acompanhar rotação pela fonte oficial de chaves públicas');
assert.ok(wooviPaymentWebhookSource.includes('x-webhook-signature')&&wooviPaymentWebhookSource.includes('RSASSA-PKCS1-v1_5')&&wooviPaymentWebhookSource.includes('SHA-256'),'webhook Woovi precisa validar assinatura RSA-SHA256 recomendada');
assert.ok(wooviPaymentWebhookSource.includes('WOOVI_WEBHOOK_AUTHORIZATION')&&wooviPaymentWebhookSource.includes('constantTimeEqual(authorization,expectedAuthorization)'),'webhook Woovi precisa exigir token privado da configuração em comparação constante');
assert.ok(wooviPaymentWebhookSource.includes('WOOVI_COMPANY_ID')&&wooviPaymentWebhookSource.includes('WOOVI_COMPANY_MISMATCH'),'webhook Woovi precisa rejeitar evento assinado pertencente a outra empresa');
assert.ok(wooviPaymentWebhookSource.indexOf('verifyWooviSignature(rawBody,signature)')<wooviPaymentWebhookSource.indexOf('JSON.parse(rawBody)'),'assinatura Woovi precisa ser validada sobre corpo bruto antes do parse JSON');
assert.ok(wooviPaymentWebhookSource.includes('"OPENPIX:TRANSACTION_RECEIVED"')&&wooviPaymentWebhookSource.includes('"OPENPIX:CHARGE_COMPLETED"')&&wooviPaymentWebhookSource.includes('pix.endToEndId')&&wooviPaymentWebhookSource.includes('charge.correlationID'),'adaptador Woovi precisa cobrir Pix recebido e cobrança concluída preservando EndToEndId + correlação TAMÃO');
assert.ok(wooviPaymentWebhookSource.includes('p_provider:"woovi"')&&wooviPaymentWebhookSource.includes('p_reconciliation_key:endToEndId')&&wooviPaymentWebhookSource.includes('p_payment_method:"pix"'),'evento Woovi precisa desembocar na autoridade provider-agnostic existente');
assert.ok(wooviPaymentWebhookSource.includes('raw_payload_sha256')||wooviPaymentWebhookSource.includes('p_raw_payload_sha256:payloadHash'),'adaptador Woovi precisa preservar hash do payload bruto para auditoria');
assert.ok(admin.includes('Mercado Pago: adaptador')&&admin.includes('Webhook Mercado Pago único (Order):')&&admin.includes('Woovi/OpenPix: adaptador')&&admin.includes('Pix de cobrança TAMÃO → revenda:'),'Financeiro precisa enxergar Mercado Pago ativo e Woovi fallback nos dois sentidos sem segredos e com direção da cobrança explícita');
assert.ok(billingPaymentWebhookSource.includes('x-tamao-signature')&&billingPaymentWebhookSource.includes('hmacSha256Hex')&&billingPaymentWebhookSource.includes('constantTimeEqualHex'),'webhook de pagamentos precisa verificar HMAC antes de tocar o banco');
assert.ok(billingPaymentWebhookSource.includes('MAX_SKEW_SECONDS=300')&&billingPaymentWebhookSource.includes('STALE_WEBHOOK'),'webhook precisa limitar replay temporal a cinco minutos');
assert.ok(billingPaymentWebhookSource.includes('BILLING_PAYMENT_WEBHOOK_SECRETS')&&billingPaymentWebhookSource.includes('WEBHOOK_PROVIDER_NOT_CONFIGURED'),'provedor sem segredo configurado precisa falhar fechado');
assert.ok(billingPaymentWebhookSource.includes('ingest_merchant_billing_payment_event')&&billingPaymentWebhookSource.includes('raw_payload_sha256'),'webhook autenticado precisa delegar matching ao RPC e preservar hash do payload bruto');
assert.ok(adminOpsSource.includes('merchant_billing_payment_events')&&adminOpsSource.includes('paymentEvents:billingPaymentEvents.data??[]'),'admin-ops precisa levar eventos financeiros reconciliáveis apenas para perfis financeiros');
assert.ok(admin.includes('Conciliação pronta para revisão.')&&admin.includes('Revisar solicitação conciliada')&&admin.includes("status==='matched_exact'")&&admin.includes('adminBillingGuidedReview(request,matchedEvent,hasConflict)'),'admin precisa diferenciar prova PSP exata da revisão manual com confirmação individual');
assert.ok(merchant.includes('EndToEndId')&&merchant.includes('EndToEndId bancário volta pelo provedor sem digitação manual'),'revenda precisa enxergar que o fluxo Pix principal não exige digitação manual da chave bancária');
assert.ok(merchantOpsBillingSource.includes('request-billing-package')&&merchantOpsBillingSource.includes('notify-billing-payment')&&merchantOpsBillingSource.includes('merchant_billing_request_action'),'portal da revenda precisa criar avisos financeiros pela autoridade idempotente');
assert.ok(merchantOpsBillingSource.includes('MERCHANT_FINANCE_PERMISSION_DENIED')&&merchantOpsBillingSource.includes('canManage(role)'),'somente owner/manager pode solicitar pacote ou informar pagamento');
assert.ok(merchantOrdersBillingSource.includes('merchant_billing_payment_requests')&&merchantOrdersBillingSource.includes('paymentRequests:'),'snapshot financeiro da revenda precisa expor suas solicitações recentes');
assert.ok(backend.includes('merchantRequestBillingPackageLive')&&backend.includes('merchantNotifyBillingPaymentLive')&&merchantBillingFlow.includes("liveIdempotency('merchant-billing')"),'cliente da revenda precisa enviar solicitações financeiras com retry idempotente');
assert.ok(merchant.includes('Informar pagamento e solicitar ativação')&&merchant.includes('merchantRequestBillingPackageFromUi'),'UI da revenda precisa permitir solicitar pacote sem criar crédito');
assert.ok(merchant.includes('Informar pagamento')&&merchant.includes('merchantNotifyStatementPaidFromUi'),'UI da revenda precisa permitir informar pagamento de fechamento');
assert.ok(merchant.includes('Pix com conciliação automática.')&&merchant.includes('crédito ou quitação só acontecem após a confirmação financeira'),'UI precisa deixar claro que gerar/receber Pix não movimenta crédito sem confirmação financeira');
assert.ok(admin.includes('Pagamentos aguardando conferência')&&admin.includes('adminBillingPaymentRequestCard'),'Financeiro admin precisa priorizar a fila de pagamentos pendentes');
assert.ok(generatedPixBilling.includes('create table if not exists public.merchant_billing_provider_charges')&&generatedPixBilling.includes('alter table public.merchant_billing_provider_charges enable row level security')&&generatedPixBilling.includes('revoke all on table public.merchant_billing_provider_charges'),'v1.90 precisa persistir cobranças do PSP em tabela server-only com RLS');
assert.ok(generatedPixBilling.includes('provider_correlation_id text')&&generatedPixBilling.includes('merchant_billing_payment_events_provider_correlation_idx'),'evento de pagamento precisa carregar a correlação do PSP separada do EndToEndId');
assert.ok(generatedPixBilling.includes('merchant_billing_pix_charge_prepare')&&generatedPixBilling.includes("'merchant-billing-pix-charge:prepare'")&&generatedPixBilling.includes("v_role not in ('owner','manager')"),'geração Pix precisa ser preparada por autoridade idempotente restrita a owner/manager');
assert.ok(generatedPixBilling.includes("'merchant-billing-pix:'||p_merchant_id::text")&&generatedPixBilling.includes('pg_advisory_xact_lock'),'duas abas/dispositivos precisam serializar preparação Pix por revenda');
assert.ok(generatedPixBilling.includes("if v_charge.status='completed' then")&&generatedPixBilling.includes('coalesce(provider_charge_id,v_provider_charge_id)')&&generatedPixBilling.includes('PIX_CHARGE_COMMIT_CONFLICT'),'resposta HTTP tardia deve enriquecer webhook vencedor sem sobrescrever evidência conflitante');
assert.ok(generatedPixBilling.includes("'pix-auto:'||v_correlation")&&generatedPixBilling.includes('correlation_id')&&generatedPixBilling.includes('expected_amount_cents'),'solicitação automática precisa nascer vinculada a correlação TAMÃO e valor exato');
assert.ok(generatedPixBilling.includes("match_reason='provider_charge_correlation_and_amount'")&&generatedPixBilling.includes('v_request.expected_amount_cents=v_event.amount_cents'),'matcher precisa usar correlação do PSP + valor exato, nunca apenas correlação');
assert.ok(generatedPixBilling.includes('end_to_end_id=v_event.reconciliation_key')&&generatedPixBilling.includes('p_provider_correlation_id text'),'EndToEndId precisa continuar sendo a prova bancária final, separada da correlação da cobrança');
assert.ok(generatedPixBilling.includes("revoke all on function public.merchant_billing_pix_charge_prepare(")&&generatedPixBilling.includes("revoke all on function public.merchant_billing_provider_charge_commit("),'autoridades de geração/commit Pix não podem ser executadas pelo browser');
assert.ok(
  merchantBillingPixSource.includes('BILLING_PIX_PROVIDER')
  &&merchantBillingPixSource.includes('MERCADOPAGO_ACCESS_TOKEN')
  &&merchantBillingPixSource.includes('PIX_PROVIDER_NOT_CONFIGURED'),
  'Edge de cobrança precisa usar Mercado Pago por padrão e falhar fechado sem credencial'
);
assert.ok(
  merchantBillingPixSource.includes('"/v1/orders"')
  &&merchantBillingPixSource.includes('external_reference:correlationId')
  &&merchantBillingPixSource.includes('idempotencyKey:correlationId'),
  'Pix Mercado Pago precisa usar Orders API, correlação TAMÃO e idempotência do provedor'
);
assert.ok(
  merchantBillingPixSource.includes('MERCADOPAGO_CORRELATION_MISMATCH')
  &&merchantBillingPixSource.includes('MERCADOPAGO_AMOUNT_MISMATCH')
  &&merchantBillingPixSource.includes('MERCADOPAGO_PAYMENT_METHOD_MISMATCH'),
  'resposta Mercado Pago precisa provar correlação, valor e método antes de persistir QR'
);
assert.ok(
  mercadoPagoSharedSource.includes('https://api.mercadopago.com')
  &&mercadoPagoSharedSource.includes('host.endsWith(".mercadopago.com.br")')
  &&mercadoPagoSharedSource.includes('constantTimeEqualHex'),
  'adapter Mercado Pago precisa fixar API oficial, URLs de checkout Brasil e comparação constante'
);
assert.ok(
  mercadoPagoPaymentWebhookSource.includes('verifyMercadoPagoWebhook')
  &&mercadoPagoPaymentWebhookSource.includes('merchant_sale_payment_attempts')
  &&mercadoPagoPaymentWebhookSource.includes('decryptPaymentSecret')
  &&mercadoPagoPaymentWebhookSource.includes('apply_merchant_sale_payment_event')
  &&mercadoPagoPaymentWebhookSource.includes('ingest_merchant_billing_payment_event')
  &&mercadoPagoPaymentWebhookSource.includes('ingest_merchant_billing_payment_refund')
  &&mercadoPagoPaymentWebhookSource.includes('route:"merchant_sale"')
  &&mercadoPagoPaymentWebhookSource.includes('route:"platform_billing"')
  &&mercadoPagoPaymentWebhookSource.includes('route:"webhook_probe"'),
  'um único webhook Mercado Pago precisa autenticar e rotear separadamente venda da revenda, receita TAMÃO e prova não financeira'
);
assert.ok(mercadoPagoPaymentWebhookSource.includes('tamaoReceivesPlatformBilling:true')&&mercadoPagoPaymentWebhookSource.includes('tamaoReceivesSaleProceeds:false'),'webhook unificado precisa distinguir semanticamente receita do TAMÃO de venda pertencente à revenda');
assert.ok(
  mercadoPagoPaymentWebhookSource.indexOf('verifyMercadoPagoWebhook(req,webhookSecret,dataId)')
    <mercadoPagoPaymentWebhookSource.indexOf('WEBHOOK_PROBE_RE.test(dataId)')
  &&mercadoPagoPaymentWebhookSource.includes('consume_payment_webhook_probe')
  &&mercadoPagoPaymentWebhookSource.includes('financialMutationAttempted:false'),
  'prova remota Mercado Pago só pode existir depois do HMAC oficial e nunca pode mutar financeiro'
);
assert.ok(
  mercadoPagoWebhookProofMigration.includes('payment_webhook_probes')
  &&mercadoPagoWebhookProofMigration.includes("v_role not in ('superadmin','finance')")
  &&mercadoPagoWebhookProofMigration.includes("interval '15 minutes'")
  &&mercadoPagoWebhookProofMigration.includes("'signatureVerified',true")
  &&mercadoPagoWebhookProofMigration.includes("'financialMutationAttempted',false"),
  'autoridade de prova remota precisa ser curta, server-only, auditável e não financeira'
);
assert.ok(
  admin.includes('Recebimento direto multi-PSP')
  &&admin.includes("adminPerform('merchant-payment-capability'")
  &&admin.includes('Ativar confirmação automática')
  &&admin.includes("const typed=activationKind==='pilot'?'ATIVAR PAGAMENTOS':'REATIVAR'")
  &&admin.includes('Verificar ativação')
  &&admin.includes('controle global')
  &&admin.includes('Mercado Pago não é obrigatório'),
  'Financeiro precisa ativar/reativar cada PSP de forma independente sem confundir conexão, validação transacional, automação e controle global'
);
assert.ok(
  mercadoPagoPaymentWebhookSource.includes('providerUserId!==providerAccountId')
  &&mercadoPagoPaymentWebhookSource.includes('MERCADOPAGO_ORDER_ROUTE_NOT_READY')
  &&!functionConfig.includes('[functions.merchant-sale-payment-webhook-mercadopago]'),
  'ingresso Mercado Pago precisa vincular seller exato, preservar retry na corrida e manter uma única URL Order'
);
assert.ok(
  merchantPaymentConnectSource.includes('merchant_payment_oauth_states')
  &&merchantPaymentConnectSource.includes('code_challenge_method","S256"')
  &&merchantPaymentConnectSource.includes('encryptPaymentSecret')
  &&merchantPaymentConnectSource.includes('https://auth.mercadopago.com/authorization'),
  'OAuth de revenda precisa usar state de uso único, PKCE S256 e verifier criptografado'
);
assert.ok(
  merchantPaymentOauthCallbackSource.includes('consume_merchant_payment_oauth_state')
  &&merchantPaymentOauthCallbackSource.includes('https://api.mercadopago.com/oauth/token')
  &&merchantPaymentOauthCallbackSource.includes('https://api.mercadolibre.com/users/me')
  &&merchantPaymentOauthCallbackSource.includes('directSalePaymentsEnabled:false'),
  'callback OAuth precisa consumir state uma vez, validar seller e nascer com pagamento direto desativado'
);
assert.ok(
  paymentSecretsSource.includes('AES-GCM')
  &&paymentSecretsSource.includes('bytes.length!==32')
  &&paymentSecretsSource.includes('additionalData'),
  'tokens de sellers precisam permanecer criptografados com chave de 256 bits e AAD contextual'
);
assert.ok(
  orderPaymentCheckoutSource.includes('MERCHANT_DIRECT_PAYMENTS_ENABLED')
  &&orderPaymentCheckoutSource.includes('directSalePaymentsEnabled')
  &&orderPaymentCheckoutSource.includes('prepare_merchant_sale_payment_attempt_v2')
  &&orderPaymentCheckoutSource.includes('merchant_payment_routes')
  &&orderPaymentCheckoutSource.includes('PAYMENT_ADAPTER_NOT_IMPLEMENTED')
  &&orderPaymentCheckoutSource.includes('processing_mode:salePix?"automatic":"manual"')
  &&orderPaymentCheckoutSource.includes('verifiedOrderPix')
  &&orderPaymentCheckoutSource.includes('merchant_sale_pix_attach')
  &&orderPaymentCheckoutSource.includes('providerUserId!==seller.providerAccountId')
  &&!orderPaymentCheckoutSource.includes('marketplace_fee')
  &&orderPaymentCheckoutSource.includes('fundsOwner:"merchant"')
  &&orderPaymentCheckoutSource.includes('tamaoReceivesSaleProceeds:false'),
  'checkout direto precisa resolver rota multi-PSP, falhar fechado em adaptador incompleto, provar seller/valor e nunca criar split'
);
assert.ok(
  merchantSalePaymentControlSource.includes('"/refund"')
  &&merchantSalePaymentControlSource.includes('"/cancel"')
  &&merchantSalePaymentControlSource.includes('released_for_order_change_at')
  &&customerActionPaymentSource.includes('releaseMerchantSalePaymentBeforeOrderChange')
  &&merchantActionPaymentSource.includes('releaseMerchantSalePaymentBeforeOrderChange'),
  'cancelamento/rematching só pode ocorrer depois de cancelar ou reembolsar a order no PSP'
);
assert.ok(
  completeDeliveryPaymentSource.includes('p_payment_confirmed_by_merchant')
  &&completeDeliveryPaymentSource.includes('SALE_PAYMENT_STILL_PENDING')
  &&merchantSalePaymentOrderGuardMigration.includes('SALE_PAYMENT_CANCEL_OR_REFUND_REQUIRED')
  &&merchantSalePaymentReleaseMigration.includes('SALE_PAYMENT_ORDER_CHANGE_PENDING'),
  'entrega e mutações do pedido precisam respeitar evidência PSP e barreira de serialização financeira'
);
assert.ok(
  getOrderPaymentSource.includes('MERCHANT_DIRECT_PAYMENTS_ENABLED')
  &&getOrderPaymentSource.includes('merchant_payment_routes')
  &&getOrderPaymentSource.includes('fundsOwner:"merchant"')
  &&getOrderPaymentSource.includes('tamaoReceivesSaleProceeds:false')
  &&backend.includes('liveStartMerchantPayment')
  &&merchant.includes('Seu banco ou maquininha')
  &&merchant.includes('Escolher outro banco ou maquininha (opcional)')
  &&merchant.includes('Eu uso este PSP')
  &&merchant.includes('merchantDeclaredProvider:true')
  &&merchant.includes('O TAMÃO não recebe nem repassa o dinheiro da venda.'),
  'portais precisam resolver pagamento por capacidade, manter fallback manual e deixar explícito que a venda não passa pelo TAMÃO'
);
assert.ok(
  mercadoPagoPaymentBoundaryMigration.includes('merchant_payment_provider_accounts')
  &&mercadoPagoPaymentBoundaryMigration.includes('merchant_sale_payment_attempts')
  &&merchantPaymentOauthMigration.includes('consume_merchant_payment_oauth_state')
  &&merchantSalePaymentAuthorityMigration.includes('apply_merchant_sale_payment_event')
  &&merchantPaymentCapabilityMigration.includes('admin_merchant_payment_capability_action'),
  'migrations versionadas precisam reconstruir conexão OAuth, venda direta e homologação administrativa'
);
assert.ok(
  adminOpsSource.includes('"merchant-payment-capability"')
  &&adminOpsSource.includes('admin_merchant_provider_payment_capability_action')
  &&adminOpsSource.includes('merchantPaymentRuntimeReadiness')
  &&adminOpsSource.includes('"global-kill-switch"')
  &&adminOpsSource.includes('MERCHANT_PAYMENT_PREFLIGHT_FAILED')
  &&firstRealPspPilotPreflight.includes("v_role not in ('superadmin','finance')")
  &&firstRealPspPilotPreflight.includes("v_definition.adapter_status<>'implemented'")
  &&firstRealPspPilotPreflight.includes("v_definition.funds_flow<>'merchant_direct'"),
  'somente Financeiro/Superadmin pode ativar um provider e apenas com preflight, adaptador implementado, funds-flow direto e runtime seguro'
);

assert.ok(
  merchantBillingPixSource.includes('WOOVI_APP_ID')
  &&merchantBillingPixSource.includes('getWooviCharge(')
  &&wooviPaymentWebhookSource.includes('p_provider_correlation_id:providerCorrelationId'),
  'adapter Woovi precisa permanecer preservado como rota de migração futura'
);
assert.ok(adminOpsSource.includes('WOOVI_APP_ID')&&adminOpsSource.includes('chargeReady')&&adminOpsSource.includes('receiveReady'),'PSP LIVE precisa exigir tanto criação de cobrança quanto webhook de recebimento');
assert.ok(adminOpsSource.includes('providerCharges:billingProviderCharges.data??[]')&&adminOpsSource.includes('provider_correlation_id'),'Financeiro precisa receber cobranças geradas e correlação de eventos');
assert.ok(merchantOrdersBillingSource.includes('merchant_billing_provider_charges')&&merchantOrdersBillingSource.includes('pixProviderReady')&&merchantOrdersBillingSource.includes('pixCharge:'),'snapshot da revenda precisa entregar QR/charge somente a owner/manager');
assert.ok(backend.includes('merchantCreateBillingPixLive')&&merchantBillingFlow.includes("liveIdempotency('merchant-billing-pix')")&&merchantBillingFlow.includes("'merchant-billing-pix'"),'cliente da revenda precisa gerar cobrança por Edge idempotente dedicada');
assert.ok(merchant.includes('Gerar Pix e solicitar ativação')&&merchant.includes('Pagar com Pix')&&merchant.includes('Pix copia e cola')&&merchant.includes('merchantCopyBillingPixCode'),'portal deve tornar o Pix gerado o caminho principal sem remover fallback manual');
assert.ok(admin.includes('Cobranças Pix geradas pelo TAMÃO')&&admin.includes('provider_charge_correlation_and_amount'),'Financeiro precisa distinguir cobrança correlacionada do fallback manual');
assert.ok(pspHealthEventDedup.includes("'superseded'")&&pspHealthEventDedup.includes('sibling_provider_event_same_transaction'),'v1.91 precisa ter estado terminal explícito para notificação irmã benigna do PSP');
assert.ok(pspHealthEventDedup.includes('v_event.provider_correlation_id is null')&&pspHealthEventDedup.includes('v_other_matched.provider=v_event.provider')&&pspHealthEventDedup.includes('v_other_matched.amount_cents=v_event.amount_cents')&&pspHealthEventDedup.includes('v_other_matched.payment_method=v_event.payment_method'),'deduplicação benigna só pode ocorrer para evento genérico do mesmo PSP, mesma transação, valor e meio');
assert.ok(pspHealthEventDedup.includes("e.match_reason='no_exact_pending_request'")&&pspHealthEventDedup.includes('sibling_provider_event_resolved_by_charge'),'evento genérico em revisão só pode ser aposentado automaticamente quando a cobrança correlacionada posterior resolve exatamente o mesmo Pix');
assert.ok(pspHealthEventDedup.includes("status='review_required'")&&pspHealthEventDedup.includes("match_reason='duplicate_transaction_event'"),'evidência conflitante precisa continuar em revisão, nunca ser ocultada como duplicata benigna');
assert.ok(pspHealthEventDedup.includes("('applied','already_applied','ignored','superseded')")&&pspHealthEventDedup.includes('admin_merchant_billing_payment_event_action'),'reprocessar evento superseded precisa ser terminal/replay-safe e não reabrir conciliação');
assert.ok(adminOpsSource.includes('billing-provider-health')&&adminOpsSource.includes('billingProviderHealth')&&adminOpsSource.includes('mercadoPagoBillingProviderHealth')&&adminOpsSource.includes('wooviBillingProviderHealth'),'admin precisa oferecer health-check real provider-aware do PSP como ação de leitura autenticada');
assert.ok(adminOpsSource.includes('latestVerifiedWebhookProbe')&&adminOpsSource.includes('remoteWebhookRegistrationVerified')&&adminOpsSource.includes('remoteWebhookProofFreshHours:24'),'health-check Mercado Pago precisa elevar registro remoto apenas após prova assinada recente');
assert.ok(adminOpsSource.includes('"create-billing-webhook-probe"')&&adminOpsSource.includes('admin_create_payment_webhook_probe')&&adminOpsSource.includes('webhookProbes:billingWebhookProbes.data??[]'),'Financeiro precisa criar e acompanhar prova remota sem gerar cobrança');
assert.ok(adminOpsSource.includes('/api/v1/webhook?url=')&&adminOpsSource.includes('"Authorization":appId'),'health-check Woovi precisa validar o AppID pela API oficial sem criar cobrança');
assert.ok(adminOpsSource.includes('WOOVI_CHARGE_WEBHOOK_MISSING')&&adminOpsSource.includes('WOOVI_CHARGE_WEBHOOK_AUTH_MISMATCH')&&adminOpsSource.includes('chargeWebhookReady'),'health-check precisa provar webhook CHARGE_COMPLETED ativo e com autorização exata');
assert.ok(adminOpsSource.includes('transactionWebhookActive')&&adminOpsSource.includes('OPENPIX:TRANSACTION_RECEIVED'),'health-check precisa tornar visível se o evento genérico irmão também está ativo');
assert.ok(admin.includes('Testar PSP ativo')&&admin.includes('adminCheckBillingProviderHealth'),'Financeiro precisa conseguir executar a prova real do PSP ativo sem sair do painel');
assert.ok(admin.includes('Gerar prova Webhook')&&admin.includes('adminGenerateBillingWebhookProbe')&&admin.includes('Order (Mercado Pago)')&&admin.includes('Data ID')&&admin.includes('Webhook remoto comprovado criptograficamente.'),'Financeiro precisa comprovar webhook remoto pelo simulador oficial sem confundir com pagamento');
assert.ok(admin.includes("pspApiValidated=providerHealth?.ok===true")&&admin.includes("pspE2E=adminBillingE2EState(d)")&&admin.includes("pspFailed=Boolean(providerHealth)&&providerHealth?.ok===false")&&admin.includes("pspConfigured=paymentIngress?.livePspReady===true"),'v1.133 precisa separar PSP configurado, API autenticada, E2E e falha');
assert.ok(admin.includes("pspBadgeLabel=pspE2E.validated?'INTEGRAÇÃO VERIFICADA':pspApiValidated?'API VALIDADA':pspFailed?'PSP FALHANDO':pspConfigured?'PSP CONFIGURADO'"),'badge financeiro só pode dizer integração verificada após evidência financeira reconciliada');
assert.ok(admin.includes('API do PSP validada; integração transacional ainda pendente.')&&admin.includes('PSP configurado; validação transacional pendente.')&&admin.includes('Integração financeira verificada.'),'copy do Financeiro precisa distinguir configuração, API autenticada e evidência financeira reconciliada');
assert.ok(!admin.includes('PSP real conectado.'),'v1.92 não pode manter linguagem que confunde secret presente com conexão provada');
assert.ok(adminOpsSource.includes('paymentProviderDegraded=paymentProvider?.ok!==true')&&adminOpsSource.includes('operationalQueueDegraded||paymentProviderDegraded'),'system-health precisa degradar quando o PSP não está realmente saudável');
assert.ok(adminOpsSource.includes('nunca silenciosamente desliga commerce')||adminOpsSource.includes('never silently disables commerce')||adminOpsSource.includes('never silently disables commerce'),'contrato do health-check deve preservar fallback manual sem bloquear comércio');
assert.ok(admin.includes('Cobrança automática degradada.')&&admin.includes('não bloqueia vendas automaticamente')&&admin.includes('conferência manual como contingência'),'painel deve explicar que falha do PSP degrada saúde, mas não dispara hold automático');
assert.ok(adminOpsSource.includes('"permission_denied"')&&adminOpsSource.includes('WOOVI_APP_ID_PERMISSION_DENIED'),'403 da Woovi precisa ser distinguido de indisponibilidade genérica');
assert.ok(admin.includes('adminBillingProviderHealthNotice')&&admin.includes("h.provider==='mercadopago'")&&admin.includes('h.chargeWebhookReady'),'UI deve mostrar resultado sanitizado tanto de Mercado Pago quanto de Woovi, sem depender só de secret presente');
assert.ok(admin.includes("superseded:'SUBSTITUÍDO'")&&admin.includes('sibling_provider_event_resolved_by_charge'),'UI precisa explicar eventos irmãos aposentados sem colocá-los na fila de revisão');
assert.ok(pixChargeExpiration.includes('add column if not exists expired_at timestamptz')&&pixChargeExpiration.includes('merchant_billing_provider_charges_expired_shape'),'v1.94 precisa persistir expiração explícita da cobrança Pix');
assert.ok(pixChargeExpiration.includes("v_charge.status='active'")&&pixChargeExpiration.includes('v_charge.expires_at<=clock_timestamp()')&&pixChargeExpiration.includes("set status='expired'"),'prepare Pix precisa aposentar QR vencido antes de regenerar');
assert.ok(pixChargeExpiration.includes("if v_charge.status in ('completed','expired') then")&&pixChargeExpiration.includes('Never revive an expired charge'),'resposta HTTP tardia não pode reativar uma cobrança expirada');
assert.ok(pixChargeExpiration.includes('merchant_billing_provider_charge_expire')&&pixChargeExpiration.includes('PROVIDER_EXPIRY_AMOUNT_MISMATCH'),'webhook de expiração precisa usar autoridade server-only e preservar divergência de valor');
assert.ok(pixChargeExpiration.includes('expire_due_merchant_billing_provider_charges')&&pixChargeExpiration.includes("'tamao-pix-charge-expiration'")&&pixChargeExpiration.includes("'*/5 * * * *'"),'cobranças vencidas precisam ser varridas automaticamente a cada cinco minutos');
assert.ok(pixChargeExpiration.includes('retire_sibling_provider_charges_after_payment')&&pixChargeExpiration.includes("'PROVIDER_CANCEL_REQUIRED'"),'pagamento tardio de um QR antigo precisa aposentar cobranças irmãs regeneradas');
assert.ok(wooviPaymentWebhookSource.includes('"OPENPIX:CHARGE_EXPIRED"')&&wooviPaymentWebhookSource.includes('merchant_billing_provider_charge_expire'),'adaptador Woovi precisa consumir expiração assinada do provedor');
assert.ok(wooviPaymentWebhookSource.includes('retireWooviSiblingCharges')&&wooviPaymentWebhookSource.includes('method:"DELETE"')&&wooviPaymentWebhookSource.includes('PROVIDER_CANCEL_FAILED'),'webhook pago precisa tentar cancelar no PSP os QRs irmãos regenerados sem ocultar falha');
assert.ok(adminOpsSource.includes('chargeExpiredWebhookReady')&&adminOpsSource.includes('"OPENPIX:CHARGE_EXPIRED"')&&adminOpsSource.includes('WOOVI_CHARGE_EXPIRED_WEBHOOK_MISSING'),'health-check real precisa exigir o webhook de expiração além do webhook de pagamento');
assert.ok(adminOpsSource.includes('expired_at,completed_at')||adminOpsSource.includes('expires_at,expired_at,completed_at'),'Financeiro precisa receber timestamp de expiração das cobranças Pix');
assert.ok(merchantOrdersBillingSource.includes('expired_at')&&merchantOrdersBillingSource.includes('expiredAt:charge.expired_at'),'snapshot da revenda precisa transportar expiração real da cobrança');
assert.ok(merchant.includes('function merchantBillingPixChargeExpired(')&&merchant.includes('Pix expirado.')&&merchant.includes('Gerar novo Pix'),'portal da revenda precisa ocultar QR vencido e oferecer regeneração mantendo a solicitação');
assert.ok(admin.includes('h.chargeExpiredWebhookReady')&&admin.includes('expiração')&&admin.includes('expirou'),'Financeiro precisa preservar saúde de expiração quando Woovi estiver ativo e histórico de QR vencido em qualquer PSP');
assert.ok(providerCancelCoupling.includes('guard_merchant_payment_request_cancel_after_provider_payment')&&providerCancelCoupling.includes('PAYMENT_REQUEST_PAYMENT_ALREADY_RECEIVED'),'v1.95 precisa bloquear cancelamento da revenda depois de evidência de pagamento');
assert.ok(providerCancelCoupling.includes("new.admin_reference='cancelled-by-merchant'")&&providerCancelCoupling.includes("c.status='completed'")&&providerCancelCoupling.includes("e.status in ('matched_exact','applied','already_applied')"),'guard de cancelamento deve ser específico da revenda e reconhecer pagamento no charge/evento');
assert.ok(providerCancelCoupling.includes('retire_provider_charges_after_payment_request_resolution')&&providerCancelCoupling.includes("new.status in ('cancelled','rejected')")&&providerCancelCoupling.includes("'PROVIDER_CANCEL_REQUIRED'"),'cancelamento/rejeição financeira precisa aposentar QRs locais e criar handoff de cancelamento PSP');
assert.ok(providerCancelCoupling.includes('guard_provider_charge_terminal_reopen')&&providerCancelCoupling.includes("old.status='cancelled'")&&providerCancelCoupling.includes("new.status in ('preparing','active')"),'resposta tardia da criação do Pix não pode reativar cobrança cancelada');
assert.ok(providerCancelCoupling.includes('merchant_billing_provider_charges_cancel_retry_idx'),'fila de cancelamento externo precisa ter índice parcial próprio');
assert.ok(providerChargeCancelSource.includes('method:"DELETE"')&&providerChargeCancelSource.includes('PROVIDER_CANCEL_REQUIRED')&&providerChargeCancelSource.includes('PROVIDER_CANCEL_FAILED'),'helper server-side precisa excluir a cobrança no PSP e preservar falha retryável');
assert.ok(providerChargeCancelSource.includes('https://api.woovi.com')&&providerChargeCancelSource.includes('https://api.woovi-sandbox.com'),'cancelamento externo precisa restringir SSRF aos hosts oficiais da Woovi');
assert.ok(providerChargeCancelSource.includes('cancelMercadoPagoCharge')&&providerChargeCancelSource.includes('MERCADOPAGO_CANCEL_BINDING_MISMATCH')&&providerChargeCancelSource.includes('MERCADOPAGO_PAYMENT_ALREADY_RECEIVED')&&providerChargeCancelSource.includes('"/cancel"'),'cancelamento externo Mercado Pago precisa reconsultar a Order, provar referência/valor e recusar cancelamento depois de pagamento');
assert.ok(providerChargeCancelSource.includes('provider_charge_id,amount_cents')&&providerChargeCancelSource.includes('charge.provider==="mercadopago"'),'fila de cancelamento precisa transportar a identidade e o valor da Order Mercado Pago');
assert.ok(lateProviderIdentityCancelMigration.includes("v_charge.status in ('cancelled','expired')")&&lateProviderIdentityCancelMigration.includes('provider_charge_id=coalesce(provider_charge_id,v_provider_charge_id)')&&lateProviderIdentityCancelMigration.includes("coalesce(last_error_code,'PROVIDER_CANCEL_REQUIRED')"),'resposta tardia do PSP precisa persistir a identidade externa sem reabrir QR cancelado e manter retry de cancelamento');
assert.ok(providerCancelMerchantOps.includes('cancelProviderChargesForPaymentRequest')&&providerCancelMerchantOps.includes('PAYMENT_REQUEST_PAYMENT_ALREADY_RECEIVED'),'merchant-ops precisa executar cancelamento PSP e traduzir pagamento já recebido');
assert.ok(adminOpsSource.includes('merchant-billing-provider-cancel-retry')&&adminOpsSource.includes('cancelProviderChargesForPaymentRequest'),'Financeiro precisa ter retry explícito para cancelamento externo');
assert.ok(merchantBillingPixSource.includes('committed?.status==="cancelled"')&&merchantBillingPixSource.includes('PIX_REQUEST_CANCELLED'),'Edge de criação Pix precisa detectar cancelamento que venceu a corrida e não devolver QR utilizável');
assert.ok(merchant.includes('cancelamento do QR no PSP ficou pendente para o Financeiro')&&merchant.includes('pagamento já tiver sido recebido, o cancelamento será bloqueado'),'revenda precisa receber estado honesto do cancelamento acoplado');
assert.ok(admin.includes('Repetir cancelamento no PSP')&&admin.includes('adminRetryBillingProviderCancel'),'Financeiro precisa conseguir repetir cancelamento externo sem reabrir solicitação');
assert.ok(providerRefundQuarantine.includes('create table if not exists public.merchant_billing_payment_refunds')&&providerRefundQuarantine.includes('alter table public.merchant_billing_payment_refunds enable row level security')&&providerRefundQuarantine.includes('revoke all on table public.merchant_billing_payment_refunds'),'v1.96 precisa persistir refunds confirmados em inbox server-only com RLS');
assert.ok(providerRefundQuarantine.includes('guard_provider_refund_fact_immutable')&&providerRefundQuarantine.includes('PROVIDER_REFUND_FACT_IMMUTABLE'),'refund confirmado precisa virar fato imutável após o vínculo autoritativo');
assert.ok(providerRefundQuarantine.includes('ingest_merchant_billing_payment_refund')&&providerRefundQuarantine.includes("'merchant-billing-refund:'||v_provider")&&providerRefundQuarantine.includes('refund_total_exceeds_original'),'ingestão de refund precisa ser idempotente, serializada pela transação original e validar soma acumulada');
assert.ok(providerRefundQuarantine.includes('reconcile_merchant_billing_payment_refund')&&providerRefundQuarantine.includes('refresh_provider_refunds_after_payment_event_trg'),'refund que chegar antes do payment event precisa ser reconciliado reativamente depois');
assert.ok(providerRefundQuarantine.includes("sales_hold_reason='provider_payment_refund_review'")&&providerRefundQuarantine.includes("r.status='review_required'"),'refund ligado precisa colocar a revenda em hold sem reverter contabilidade silenciosamente');
assert.ok(providerRefundQuarantine.includes('block_approval_with_unresolved_provider_refund')&&providerRefundQuarantine.includes('PAYMENT_REFUND_REVIEW_REQUIRED'),'aprovação financeira precisa falhar fechado quando já existe refund confirmado em revisão');
assert.ok(providerRefundQuarantine.includes('block_new_payment_request_during_provider_refund_review')&&providerRefundQuarantine.includes('PAYMENT_REFUND_REVIEW_BLOCKS_NEW_REQUEST'),'revenda em revisão de refund não pode abrir nova solicitação financeira');
assert.ok(providerRefundQuarantine.includes('admin_merchant_billing_refund_action')&&providerRefundQuarantine.includes("'mark-recovered'")&&providerRefundQuarantine.includes("'dismiss-unrelated'"),'Financeiro precisa ter somente resoluções auditáveis e semanticamente distintas para refund ligado ou não relacionado');
assert.ok(providerRefundQuarantine.includes('platform_admin_audit')&&providerRefundQuarantine.includes('merchant_billing_refund_'),'resolução de refund precisa deixar trilha administrativa');
assert.ok(providerRefundQuarantine.includes('revoke all on function public.ingest_merchant_billing_payment_refund')&&providerRefundQuarantine.includes('revoke all on function public.admin_merchant_billing_refund_action'),'autoridades de refund não podem ser RPCs de browser');
assert.ok(wooviPaymentWebhookSource.includes('"PIX_TRANSACTION_REFUND_SENT_CONFIRMED"')&&wooviPaymentWebhookSource.includes('refundTransaction')&&wooviPaymentWebhookSource.includes('originalTransaction'),'adaptador Woovi precisa reconhecer somente refund enviado e confirmado com transação original explícita');
assert.ok(wooviPaymentWebhookSource.includes('p_original_reconciliation_key:originalEndToEndId')&&wooviPaymentWebhookSource.includes('p_refund_reconciliation_key:refundEndToEndId')&&wooviPaymentWebhookSource.includes('ingest_merchant_billing_payment_refund'),'webhook de refund precisa preservar EndToEndId original + refund e delegar à autoridade server-only');
assert.ok(adminOpsSource.includes('merchant-billing-refund')&&adminOpsSource.includes('admin_merchant_billing_refund_action')&&adminOpsSource.includes('billingRefundsPromise'),'admin-ops precisa carregar e resolver refunds pelo backend idempotente');
assert.ok(adminOpsSource.includes('refundWebhookReady')&&adminOpsSource.includes('"PIX_TRANSACTION_REFUND_SENT_CONFIRMED"')&&adminOpsSource.includes('WOOVI_REFUND_WEBHOOK_MISSING'),'PSP só pode ficar saudável quando o webhook de refund confirmado também estiver ativo');
assert.ok(admin.includes('Reembolsos do PSP exigem decisão')&&admin.includes('adminResolveBillingRefund')&&admin.includes('Hold financeiro ativo.'),'Financeiro precisa priorizar refunds ligados e oferecer resolução explícita');
assert.ok(merchant.includes('Refund/estorno em revisão.')&&merchant.includes("holdReason==='provider_payment_refund_review'"),'portal da revenda precisa explicar o hold de refund sem fingir inadimplência D+1');
assert.ok(refundRecoveryObligation.includes('create table if not exists public.merchant_billing_refund_recoveries')&&refundRecoveryObligation.includes('alter table public.merchant_billing_refund_recoveries enable row level security')&&refundRecoveryObligation.includes('revoke all on table public.merchant_billing_refund_recoveries'),'v1.97 precisa persistir obrigação de recuperação em tabela server-only com RLS');
assert.ok(refundRecoveryObligation.includes("'refund_recovery'")&&refundRecoveryObligation.includes('refund_recovery_id uuid')&&refundRecoveryObligation.includes('merchant_billing_payment_requests_refund_recovery_live_uq'),'recuperação precisa ser um terceiro tipo de solicitação financeira estruturalmente ligado à obrigação');
assert.ok(refundRecoveryObligation.includes('ensure_provider_refund_recovery_obligation')&&refundRecoveryObligation.includes('REFUND_RECOVERY_OBLIGATION_MISMATCH'),'refund ligado em revisão precisa criar/verificar obrigação econômica exata e imutável por vínculo');
assert.ok(refundRecoveryObligation.includes("new.request_kind='refund_recovery'")&&refundRecoveryObligation.includes('INVALID_REFUND_RECOVERY_REQUEST')&&refundRecoveryObligation.includes('PAYMENT_REFUND_REVIEW_BLOCKS_NEW_REQUEST'),'hold de refund deve permitir somente sua própria recuperação e continuar bloqueando novos benefícios financeiros');
assert.ok(refundRecoveryObligation.includes("'submit-refund-recovery'")&&refundRecoveryObligation.includes('recovery_payment_request_id'),'revenda precisa abrir pagamento de recuperação pela autoridade financeira idempotente existente');
assert.ok(refundRecoveryObligation.includes('p_refund_recovery_id uuid')&&refundRecoveryObligation.includes('merchant_billing_pix_charge_prepare'),'Pix gerado precisa aceitar recuperação como alvo sem criar motor paralelo');
assert.ok(refundRecoveryObligation.includes("v_request.request_kind='refund_recovery'")&&refundRecoveryObligation.includes("set status='recovered'")&&refundRecoveryObligation.includes("'recovery-payment-request:'||v_request.id::text"),'somente aprovação da solicitação de recuperação deve encerrar refund ligado e registrar prova do pagamento');
assert.ok(refundRecoveryObligation.includes("raise exception 'PAYMENT_REFUND_RECOVERY_PAYMENT_REQUIRED'"),'botão administrativo antigo mark-recovered precisa falhar fechado depois da V1.97');
assert.ok(refundRecoveryObligation.includes('sync_refund_recovery_after_payment_request')&&refundRecoveryObligation.includes("new.status in ('cancelled','rejected')"),'cancelamento/rejeição da tentativa precisa reabrir a obrigação sem encerrar o refund');
assert.ok(refundRecoveryObligation.includes('revoke all on function public.merchant_billing_request_action')&&refundRecoveryObligation.includes('revoke all on function public.merchant_billing_pix_charge_prepare'),'novas autoridades de recuperação precisam permanecer server-only');
assert.ok(refundPaymentEventFkIndex.includes('merchant_billing_payment_refunds_payment_event_idx')&&refundPaymentEventFkIndex.includes('payment_event_id'),'v1.97.1 precisa cobrir a FK payment_event_id apontada pelo advisor de produção');
assert.ok(refundRecoveryReconciliation.includes("'pendingRefundRecoveryCount'")&&refundRecoveryReconciliation.includes("'refundRecoveryOutstandingCents'")&&refundRecoveryReconciliation.includes("'refundRecoveryOpenBreachCount'"),'v1.98 precisa medir solicitações, obrigações e SLA de recuperação separadamente');
assert.ok(refundRecoveryReconciliation.includes("'refund_review_recovery_mismatch'")&&refundRecoveryReconciliation.includes("'refund_recovery_request_mismatch'"),'reconciliação precisa provar vínculo refund → obrigação → solicitação');
assert.ok(refundRecoveryReconciliation.includes("'resolved_refund_without_recovered_obligation'")&&refundRecoveryReconciliation.includes("'recovered_obligation_refund_not_resolved'"),'estados finais de refund e obrigação precisam ser bidirecionalmente coerentes');
assert.ok(refundRecoveryReconciliation.includes("'refund_review_without_sales_hold'")&&refundRecoveryReconciliation.includes("'refund_hold_without_review'"),'hold de refund precisa ser reconciliado nos dois sentidos');
assert.ok(refundRecoveryReconciliation.includes("'refund_recovery_open_over_24h'")&&refundRecoveryReconciliation.includes("'refundRecoveryOpenSlaBreachCount'")&&refundRecoveryReconciliation.includes("'refundRecoveryOpenHours',24"),'obrigação sem tentativa de pagamento por 24h precisa entrar no SLA financeiro');
assert.ok(refundRecoveryReconciliation.includes("revoke all on function public.admin_merchant_billing_metrics(uuid)")&&refundRecoveryReconciliation.includes("revoke all on function public.admin_merchant_billing_reconciliation(uuid)"),'métricas/reconciliação v1.98 precisam permanecer server-only');
assert.ok(refundRecoveryExposureCap.includes('guard_refund_recovery_exposure_cap')&&refundRecoveryExposureCap.includes('REFUND_RECOVERY_EXPOSURE_CAP_EXCEEDED'),'v1.99 precisa impor teto estrutural à soma das recuperações por pagamento original');
assert.ok(refundRecoveryExposureCap.includes("'refund-recovery-exposure:'||new.original_payment_request_id::text")&&refundRecoveryExposureCap.includes('pg_advisory_xact_lock'),'alocação concorrente de refund precisa ser serializada por pagamento original');
assert.ok(refundRecoveryExposureCap.includes('v_remaining:=greatest(new.original_payment_amount_cents-v_allocated,0)')&&refundRecoveryExposureCap.includes('v_recoverable:=least(new.amount_cents,v_remaining)'),'obrigação precisa ser limitada à exposição econômica remanescente');
assert.ok(refundRecoveryExposureCap.includes("status in (\n      'review_required','resolved_recovered',\n      'ignored_unrelated','resolved_excess'")&&refundRecoveryExposureCap.includes("'dismiss-excess'"),'excesso sem exposição precisa ter estado/resolução auditável própria');
assert.ok(refundRecoveryExposureCap.includes("'refund_recovery_exposure_cap_exceeded'")&&refundRecoveryExposureCap.includes("'resolved_excess_with_recovery_obligation'"),'reconciliador precisa denunciar tanto over-recovery quanto falso resolved_excess');
assert.ok(refundRecoveryExposureCap.includes('refund_recovery_expected')&&refundRecoveryExposureCap.includes('expected_recovery_cents'),'reconciliação precisa provar obrigação esperada já considerando o teto');
assert.ok(refundRecoveryExposureCap.includes("revoke all on function public.guard_refund_recovery_exposure_cap()")&&refundRecoveryExposureCap.includes("revoke all on function public.admin_merchant_billing_refund_action("),'novas autoridades v1.99 precisam permanecer server-only');
assert.ok(adminOpsSource.includes('"mark-recovered","dismiss-unrelated","dismiss-excess"'),'admin-ops precisa rotear reconhecimento de excesso pelo backend idempotente');
assert.ok(admin.includes('Reconhecer excesso do PSP')&&admin.includes('Exposição original já totalmente coberta.')&&admin.includes('Excesso do PSP não convertido em dívida'),'Financeiro precisa enxergar o cap e encerrar somente excesso sem obrigação');
assert.ok(merchant.includes('Não existe cobrança automática de recuperação em aberto neste momento.')&&merchant.includes('não cria dívida acima do valor originalmente recebido'),'revenda não pode receber mensagem de dívida fantasma quando a exposição já está totalmente coberta');
assert.ok(refundRecoveryExactAllocation.includes('REFUND_RECOVERY_EXACT_ALLOCATION_REQUIRED')&&refundRecoveryExactAllocation.includes('v_expected:=least(v_refund.amount_cents,v_remaining)'),'v1.100 precisa exigir a obrigação exatamente igual à exposição recuperável restante');
assert.ok(refundRecoveryExactAllocation.includes('REFUND_RECOVERY_FACT_IMMUTABLE')&&refundRecoveryExactAllocation.includes("tg_op='UPDATE'"),'campos econômicos da obrigação não podem ser reescritos depois da criação');
assert.ok(refundRecoveryExactAllocation.includes('block_refund_recovery_delete')&&refundRecoveryExactAllocation.includes('before delete on public.merchant_billing_refund_recoveries'),'obrigação econômica não pode ser apagada para esconder dívida');
assert.ok(refundRecoveryExactAllocation.includes('V1100_EXISTING_REFUND_RECOVERY_ALLOCATION_INVALID')&&refundRecoveryExactAllocation.includes('rows between unbounded preceding and 1 preceding'),'migration precisa rejeitar qualquer rateio legado que já viole a alocação determinística');
assert.ok(refundRecoveryExactAllocation.includes("'refund-recovery-exposure:'||new.original_payment_request_id::text")&&refundRecoveryExactAllocation.includes('pg_advisory_xact_lock'),'alocação exata precisa continuar serializada por pagamento original');
assert.ok(refundRecoveryExactAllocation.includes("revoke all on function public.guard_refund_recovery_exposure_cap()")&&refundRecoveryExactAllocation.includes("revoke all on function public.block_refund_recovery_delete()"),'guards v1.100 precisam permanecer server-only');
assert.ok(refundAllocationSplit.includes('recoverable_amount_cents bigint')&&refundAllocationSplit.includes('excess_amount_cents bigint'),'v1.101 precisa persistir a decomposição recuperável/excedente no próprio fato do refund');
assert.ok(refundAllocationSplit.includes('recoverable_amount_cents+excess_amount_cents=amount_cents'),'todo refund ligado precisa provar refund = recuperável + excedente');
assert.ok(refundAllocationSplit.includes('derive_provider_refund_allocation_split')&&refundAllocationSplit.includes("'refund-recovery-exposure:'||new.payment_request_id::text")&&refundAllocationSplit.includes('pg_advisory_xact_lock'),'split precisa ser derivado sob a mesma serialização da exposição original');
assert.ok(refundAllocationSplit.includes('rr.refund_id is distinct from new.id')&&refundAllocationSplit.includes('v_recoverable:=least(new.amount_cents,v_remaining)'),'cálculo precisa excluir a própria obrigação e usar somente exposição remanescente');
assert.ok(refundAllocationSplit.includes('require_refund_recovery_allocation_consistency')&&refundAllocationSplit.includes('deferrable initially deferred'),'COMMIT precisa provar coerência entre split persistido e obrigação de recuperação');
assert.ok(preapprovalRefundNeutrality.includes("'resolved_preapproval'")&&preapprovalRefundNeutrality.includes("'refunded'"),'v1.102 precisa de estados terminais explícitos para refund antes da aprovação');
assert.ok(preapprovalRefundNeutrality.includes("new.match_reason='refund_before_finance_approval'")&&preapprovalRefundNeutrality.includes('new.recoverable_amount_cents:=0')&&preapprovalRefundNeutrality.includes('new.excess_amount_cents:=new.amount_cents'),'refund antes da aprovação precisa persistir exposição recuperável zero');
assert.ok(preapprovalRefundNeutrality.includes('zz_resolve_preapproval_provider_refund_trg')&&preapprovalRefundNeutrality.includes("admin_reference='provider-refund-before-approval'")&&preapprovalRefundNeutrality.includes("status='refunded'"),'trigger v1.102 precisa cancelar a solicitação e terminalizar o evento sem criar dívida');
assert.ok(preapprovalRefundNeutrality.includes('PREAPPROVAL_REFUND_MUST_NOT_HAVE_RECOVERY')&&preapprovalRefundNeutrality.includes('PREAPPROVAL_REFUND_CREATED_RECOVERY'),'v1.102 precisa bloquear qualquer obrigação de recuperação para benefício nunca concedido');
assert.ok(preapprovalRefundNeutrality.includes('require_preapproval_refund_neutrality_trg')&&preapprovalRefundNeutrality.includes('deferrable initially deferred'),'neutralidade pré-aprovação precisa ser provada estruturalmente no COMMIT');
assert.ok(preapprovalRefundNeutrality.includes("v_event.status in ('applied','already_applied','ignored','superseded','refunded')"),'replay/recheck de evento já reembolsado precisa permanecer terminal');
assert.ok(preapprovalRefundNeutrality.includes("v_request.status<>'cancelled'")&&preapprovalRefundNeutrality.includes("v_event.status<>'refunded'"),'constraint final precisa provar request cancelada e evento reembolsado');
assert.ok(admin.includes("refunded:'REEMBOLSADO'")&&admin.includes("resolved_preapproval:'DEVOLVIDO ANTES DA APROVAÇÃO'"),'Financeiro precisa enxergar estados de neutralização em linguagem operacional');
assert.ok(admin.includes('Sem exposição da revenda.')&&admin.includes('nenhum crédito, quitação ou obrigação de recuperação foi criado'),'admin precisa explicar por que o refund pré-aprovação não vira dívida');
assert.ok(merchant.includes("r.adminReference==='provider-refund-before-approval'")&&merchant.includes('Nenhum crédito, quitação ou nova dívida foi aplicado'),'revenda precisa entender o cancelamento automático por devolução do PSP');
assert.ok(providerRefundLockOrder.includes('Canonical provider-backed order: event first, request second'),'v1.103 precisa documentar a autoridade canônica de locks para aprovação por PSP');
assert.ok(providerRefundLockOrder.indexOf('from public.merchant_billing_payment_events')<providerRefundLockOrder.indexOf('from public.merchant_billing_payment_requests'),'aprovação por evento precisa travar payment_event antes de payment_request, igual ao ingest de refund');
assert.ok(providerRefundLockOrder.includes("v_event.status<>'matched_exact'")&&providerRefundLockOrder.includes('v_event.payment_request_id is distinct from v_request.id'),'mudança de lock não pode afrouxar a prova de vínculo exato do evento');
assert.ok(providerRefundLockOrder.includes('p_received_amount_cents<>v_request.expected_amount_cents')&&providerRefundLockOrder.includes('PAYMENT_EVENT_APPROVAL_MISMATCH'),'mudança de lock precisa preservar valor exato, meio e transaction ID');
assert.ok(providerRefundLockOrder.includes("revoke all on function public.admin_merchant_billing_payment_request_action(")&&providerRefundLockOrder.includes('to service_role,postgres'),'overload forte com nova ordem de locks precisa permanecer server-only');
assert.ok(providerEvidencePrecedence.includes('block_manual_approval_when_provider_event_matched')&&providerEvidencePrecedence.includes("new.approval_source='manual'"),'v1.104 precisa bloquear aprovação manual somente quando a transição tenta usar origem manual');
assert.ok(providerEvidencePrecedence.includes("e.status='matched_exact'")&&providerEvidencePrecedence.includes('e.payment_request_id=new.id')&&providerEvidencePrecedence.includes('e.merchant_id=new.merchant_id'),'guard precisa exigir prova PSP exata ligada à mesma solicitação e revenda');
assert.ok(providerEvidencePrecedence.includes('PAYMENT_EVENT_MATCHED_REQUIRES_PROVIDER_APPROVAL'),'v1.104 precisa falhar com erro específico quando prova PSP exata for ignorada');
assert.ok(providerEvidencePrecedence.includes('before update of status,approval_source'),'precedência de evidência precisa ser estrutural no banco e não depender da UI');
assert.ok(providerEvidencePrecedence.includes('revoke all on function public.block_manual_approval_when_provider_event_matched()')&&providerEvidencePrecedence.includes('to postgres,service_role'),'guard v1.104 precisa permanecer server-only');
assert.ok(adminOpsSource.includes('PAYMENT_EVENT_MATCHED_REQUIRES_PROVIDER_APPROVAL')&&adminOpsSource.includes('Confirmar evento conciliado'),'admin-ops precisa traduzir a precedência de evidência de forma operacional');
assert.ok(admin.includes('Os dados da transação são obtidos do evento; não podem ser alterados neste formulário.')&&admin.includes('adminBillingGuidedReview(request,matchedEvent,hasConflict)')&&admin.includes("const matches=events.filter(e=>e.status==='matched_exact'")&&admin.includes('if(events.length>1)return toast('),'UI deve usar prova PSP exata somente leitura, bloquear ambiguidades e não permitir bypass manual da solicitação');
assert.ok(manualPaymentRefundAnchor.includes("r.approval_source='manual'")&&manualPaymentRefundAnchor.includes("r.payment_method='pix'")&&manualPaymentRefundAnchor.includes('r.provider_payment_event_id is null'),'v1.105 só pode ancorar refund sem evento em aprovação manual Pix real');
assert.ok(manualPaymentRefundAnchor.includes('r.received_amount_cents is not null')&&manualPaymentRefundAnchor.includes('lower(trim(r.reconciliation_key))'),'âncora manual precisa exigir valor recebido persistido e EndToEndId exato');
assert.ok(manualPaymentRefundAnchor.includes("match_reason='refund_before_finance_approval_manual_reference'")&&manualPaymentRefundAnchor.includes('v_pending_count=1'),'referência pendente só pode neutralizar quando existe exatamente um candidato');
assert.ok(manualPaymentRefundAnchor.includes("'multiple_manual_payment_candidates'"),'ambiguidade de referência manual precisa permanecer fail-closed e sem vínculo econômico');
assert.ok(manualPaymentRefundAnchor.includes('require_manual_payment_refund_anchor_trg')&&manualPaymentRefundAnchor.includes('deferrable initially deferred'),'refund sem payment_event precisa ser provado estruturalmente no COMMIT');
assert.ok(manualPaymentRefundAnchor.includes('block_manual_approval_with_unlinked_provider_refund_trg')&&manualPaymentRefundAnchor.includes('PAYMENT_REFUND_REVIEW_REQUIRED'),'refund assinado ainda não vinculado precisa bloquear aprovação manual posterior com a mesma chave');
assert.ok(manualPaymentRefundAnchor.includes('v_result:=public.reconcile_merchant_billing_payment_refund(v_refund.id)'),'ingest e replay precisam compartilhar a mesma autoridade de matching de refund');
assert.ok(manualPaymentRefundAnchor.includes("'merchant-billing-refund:'||v_refund.provider")&&manualPaymentRefundAnchor.includes('pg_advisory_xact_lock'),'reconcile de refund precisa serializar a chave original antes de calcular acumulado');
assert.ok(admin.includes('Âncora financeira: confirmação Pix manual exata')&&admin.includes('multiple_manual_payment_candidates'),'Financeiro precisa enxergar âncora manual e ambiguidade sem linguagem técnica crua');
assert.ok(reopenRefundRecovery.includes('outstanding_cents bigint')&&reopenRefundRecovery.includes('outstanding_cents>=0 and outstanding_cents<=amount_cents'),'v1.106 precisa separar valor histórico da obrigação do saldo ainda pendente');
assert.ok(reopenRefundRecovery.includes("status='pending'")&&reopenRefundRecovery.includes('merchant_billing_payment_requests_refund_recovery_live_uq'),'v1.106 precisa permitir múltiplas aprovações históricas mantendo só uma recuperação pendente por vez');
assert.ok(reopenRefundRecovery.includes('normalize_refund_recovery_payment_request_amount')&&reopenRefundRecovery.includes('new.expected_amount_cents:=v_recovery.outstanding_cents'),'nova tentativa de recuperação precisa nascer pelo saldo corrente, não pelo valor histórico');
assert.ok(reopenRefundRecovery.includes("v_request.request_kind='refund_recovery'")&&reopenRefundRecovery.includes('sum(r.recoverable_amount_cents)'),'refund de pagamento de recuperação precisa ter teto próprio por payment request sem criar obrigação aninhada');
assert.ok(reopenRefundRecovery.includes("new.status:='resolved_recovery_reopened'")&&reopenRefundRecovery.includes("new.match_reason:='refund_of_recovery_payment'"),'refund da recuperação precisa terminar automaticamente como reabertura auditável');
assert.ok(reopenRefundRecovery.includes('v_recovery.outstanding_cents+new.recoverable_amount_cents')&&reopenRefundRecovery.includes('least('),'saldo reaberto precisa somar apenas a parcela recuperável e nunca exceder a obrigação original');
assert.ok(reopenRefundRecovery.includes('REFUND_RECOVERY_REOPEN_CREATED_NESTED_OBLIGATION')&&reopenRefundRecovery.includes('where nested.refund_id=new.id'),'constraint diferido precisa proibir recuperação-da-recuperação');
assert.ok(reopenRefundRecovery.includes('v_request.expected_amount_cents>v_recovery.outstanding_cents')&&reopenRefundRecovery.includes('outstanding_cents=outstanding_cents-v_request.expected_amount_cents'),'aprovação de recuperação precisa aceitar pagamento parcial válido e descontar exatamente o valor aprovado');
assert.ok(reopenRefundRecovery.includes("when outstanding_cents-v_request.expected_amount_cents=0")&&reopenRefundRecovery.includes("else 'open'"),'obrigação só pode ficar recovered quando o saldo chegar exatamente a zero');
assert.ok(reopenRefundRecovery.includes("'refund_of_recovery_payment'")&&reopenRefundRecovery.includes('require_manual_payment_refund_anchor'),'prova manual exata da v1.105 precisa continuar válida no refund de uma recuperação');
assert.ok(adminOpsSource.includes('outstanding_cents')&&merchantOrdersBillingSource.includes('outstanding_cents'),'admin e revenda precisam receber o saldo atual da recuperação');
assert.ok(admin.includes('saldo ${adminMoney(recovery.outstanding_cents)} / alocado')&&admin.includes('RECUPERAÇÃO REABERTA'),'Financeiro precisa distinguir saldo atual de valor histórico e explicar a reabertura');
assert.ok(merchant.includes('recovery.outstandingCents')&&merchant.includes('saldo atual'),'revenda precisa pagar/exibir somente o saldo de recuperação corrente');
assert.ok(refundRecoveryBalanceEquation.includes('refund_recovery_expected_outstanding')&&refundRecoveryBalanceEquation.includes('v_recovery.amount_cents-v_approved+v_reopened'),'v1.109 precisa derivar saldo corrente de alocação histórica - pagamentos aprovados + refunds reabertos');
assert.ok(refundRecoveryBalanceEquation.includes("r.status='approved'")&&refundRecoveryBalanceEquation.includes("f.status='resolved_recovery_reopened'"),'equação só pode contar pagamentos definitivamente aprovados e reaberturas definitivamente resolvidas');
assert.ok(refundRecoveryBalanceEquation.includes('REFUND_RECOVERY_BALANCE_EQUATION_RANGE')&&refundRecoveryBalanceEquation.includes('REFUND_RECOVERY_BALANCE_EQUATION_MISMATCH'),'prova estrutural precisa bloquear overpayment, over-reopen e drift do saldo');
assert.ok(refundRecoveryBalanceEquation.includes('deferrable initially deferred')&&refundRecoveryBalanceEquation.includes('require_refund_recovery_balance_on_request_trg')&&refundRecoveryBalanceEquation.includes('require_refund_recovery_balance_on_refund_trg'),'equação precisa ser provada no COMMIT a partir de recovery, payment request e refund');
assert.ok(refundRecoveryBalanceEquation.includes('REFUND_RECOVERY_EXISTING_BALANCE_DRIFT'),'migration precisa falhar fechado se qualquer recuperação histórica já estiver divergente');
assert.ok(refundRecoveryBalanceEquation.includes('revoke all on function public.refund_recovery_expected_outstanding(uuid)')&&refundRecoveryBalanceEquation.includes('revoke all on function public.require_refund_recovery_balance_equation()'),'autoridades da equação precisam permanecer server-only');
assert.ok(orderBillingRebind.includes('create or replace function public.rebind_order_billing_snapshot()')&&orderBillingRebind.includes('before update of\n  merchant_id,gross_total_cents'),'v1.107 precisa rebindar a cobrança quando a revenda ou o valor bruto muda');
assert.ok(orderBillingRebind.includes('ORDER_BILLING_SNAPSHOT_IMMUTABLE')&&orderBillingRebind.includes('v_snapshot_changed'),'snapshot de taxa/plano/reserva não pode ser editado isoladamente');
assert.ok(orderBillingRebind.includes('ORDER_BILLING_REBIND_TOO_LATE')&&orderBillingRebind.includes("old.dispatched_at is not null")&&orderBillingRebind.includes("old.prepaid_fee_credit_consumed_at is not null"),'rebind precisa ser proibido depois da saída ou da movimentação financeira');
assert.ok(orderBillingRebind.includes("'merchant-fee-credit:'||old.merchant_id::text")&&orderBillingRebind.includes("'merchant-fee-credit:'||new.merchant_id::text")&&orderBillingRebind.includes('old.merchant_id::text<new.merchant_id::text'),'transferência entre revendas precisa usar o mesmo lock de settlement em ordem determinística');
assert.ok(orderBillingRebind.includes('credit_reserved_cents-old.prepaid_fee_reserved_cents_snapshot')&&orderBillingRebind.includes('where merchant_id=old.merchant_id'),'reserva antiga precisa ser liberada da revenda que realmente a possui');
assert.ok(orderBillingRebind.includes('v_account.credit_balance_cents-v_account.credit_reserved_cents')&&orderBillingRebind.includes('v_package_fee>0 and v_available>=v_package_fee'),'nova reserva precisa recalcular disponibilidade após liberar a antiga');
assert.ok(orderBillingRebind.includes('v_flex_fee:=floor(')&&orderBillingRebind.includes('v_reservation:=least(v_flex_fee,v_available)'),'saldo residual deve continuar usando a regra v1.74: taxa Flex com abatimento até o último centavo');
assert.ok(orderBillingRebind.includes('credit_reserved_cents=credit_reserved_cents+v_reservation')&&orderBillingRebind.includes('where merchant_id=new.merchant_id'),'nova reserva precisa pertencer exclusivamente à nova revenda');
assert.ok(orderBillingRebind.includes("event_type,title,detail,metadata")&&orderBillingRebind.includes("'BILLING_SNAPSHOT_REBOUND'"),'mudança de responsabilidade financeira precisa deixar trilha no histórico do pedido');
assert.ok(orderBillingRebind.includes('revoke all on function public.rebind_order_billing_snapshot()')&&orderBillingRebind.includes('to postgres,service_role'),'autoridade de rebind financeiro precisa permanecer server-only');
assert.ok(prepaidReversalD1Netting.includes('prepaid_fee_credit_source_plan_key_snapshot text')&&prepaidReversalD1Netting.includes('orders_prepaid_fee_credit_source_plan_shape'),'v1.108 precisa persistir qual pacote originou cada centavo pré-pago reservado');
assert.ok(prepaidReversalD1Netting.includes('new.prepaid_fee_credit_source_plan_key_snapshot:=v_plan.plan_key')&&prepaidReversalD1Netting.includes('v_order.prepaid_fee_credit_source_plan_key_snapshot'),'snapshot/settlement precisam preservar a origem mesmo quando a taxa final cai para Flex');
assert.ok(prepaidReversalD1Netting.includes("'fee_reversal_credit'")&&prepaidReversalD1Netting.includes('merchant_fee_credit_ledger_order_reversal_uq'),'devolução de crédito por estorno precisa ter lançamento semântico e idempotente por pedido');
assert.ok(prepaidReversalD1Netting.includes("'merchant-fee-credit:'||v_order.merchant_id::text")&&prepaidReversalD1Netting.includes('credit_balance_cents+v_order.prepaid_fee_credit_applied_cents'),'restauração precisa usar o lock canônico e devolver exatamente o crédito consumido');
assert.ok(prepaidReversalD1Netting.includes('v_current_plan.platform_fee_bps<=v_source_plan.platform_fee_bps')&&prepaidReversalD1Netting.includes('v_target_plan_key:=v_source_plan.plan_key'),'crédito restaurado nunca pode piorar um plano pré-pago atual nem ficar preso no Flex');
assert.ok(prepaidReversalD1Netting.includes("pr.status<>'reversed'")&&prepaidReversalD1Netting.includes("when pr.status='open' then greatest("),'fechamento D+1 precisa excluir recebíveis revertidos e cobrar somente obrigações open');
assert.ok(prepaidReversalD1Netting.includes("v_statement.status in ('open','overdue')")&&prepaidReversalD1Netting.includes('amount_due_cents=amount_due_cents-v_cash_refund_due'),'estorno com D+1 aberto precisa reduzir o fechamento em vez de criar reembolso de caixa');
assert.ok(prepaidReversalD1Netting.includes("admin_reference='statement-adjusted-by-order-reversal'")&&prepaidReversalD1Netting.includes("request_kind='statement_payment'"),'mudança do valor D+1 precisa cancelar solicitação pendente obsoleta e acionar retirement do PSP');
assert.ok(prepaidReversalD1Netting.includes("v_statement.status='paid'")&&prepaidReversalD1Netting.includes("'platform_fee_refund_due'")&&prepaidReversalD1Netting.includes('v_cash_refund_due'),'D+1 já pago deve gerar ajuste em dinheiro somente pela parcela pós-paga');
assert.ok(prepaidReversalD1Netting.includes('v_receivable.platform_fee_cents\n              -v_receivable.prepaid_credit_applied_cents'),'validador do ajuste precisa provar caixa líquido de crédito pré-pago');
assert.ok(prepaidReversalD1Netting.includes('prepaid_fee_credit_reversed_at=case')&&prepaidReversalD1Netting.includes("'prepaidCreditRestoredCents',v_credit_restored"),'pedido e evento precisam registrar explicitamente quanto crédito foi devolvido');
assert.ok(prepaidReversalD1Netting.includes("entry_type in ('package_credit','fee_consumption','fee_reversal_credit','admin_adjustment')"),'reconciliador precisa contar fee_reversal_credit no saldo canônico do ledger');
assert.ok(prepaidReversalD1Netting.includes('revoke all on function public.admin_merchant_billing_reconciliation(uuid)')&&prepaidReversalD1Netting.includes('to service_role,postgres'),'reconciliador atualizado precisa continuar server-only');
assert.ok(prepaidSourcePlanFkIndex.includes('orders_prepaid_fee_credit_source_plan_key_idx')&&prepaidSourcePlanFkIndex.includes('prepaid_fee_credit_source_plan_key_snapshot is not null'),'v1.110 precisa cobrir a FK de proveniência do pacote pré-pago sem indexar linhas nulas');
assert.ok(merchantCreditBalanceEquation.includes('merchant_fee_credit_expected_balance')&&merchantCreditBalanceEquation.includes("'package_credit'")&&merchantCreditBalanceEquation.includes("'fee_consumption'")&&merchantCreditBalanceEquation.includes("'fee_reversal_credit'")&&merchantCreditBalanceEquation.includes("'admin_adjustment'"),'v1.111 precisa derivar saldo exatamente dos quatro lançamentos contábeis canônicos');
assert.ok(merchantCreditBalanceEquation.includes("else 0")&&merchantCreditBalanceEquation.includes("'reservation_release' is intentionally excluded")||merchantCreditBalanceEquation.includes('reservation_release is intentionally excluded'),'v1.111 precisa excluir reservation_release da equação de saldo, igual ao reconciliador');
assert.ok(merchantCreditBalanceEquation.includes('merchant_fee_credit_expected_reserved')&&merchantCreditBalanceEquation.includes('prepaid_fee_reserved_cents_snapshot>0')&&merchantCreditBalanceEquation.includes('prepaid_fee_credit_consumed_at is null')&&merchantCreditBalanceEquation.includes('prepaid_fee_credit_released_at is null')&&merchantCreditBalanceEquation.includes("status<>'CANCELLED'"),'v1.111 precisa derivar reserva somente de pedidos vivos ainda não consumidos/liberados');
assert.ok(merchantCreditBalanceEquation.includes('MERCHANT_FEE_CREDIT_EQUATION_RANGE')&&merchantCreditBalanceEquation.includes('MERCHANT_FEE_CREDIT_EQUATION_MISMATCH')&&merchantCreditBalanceEquation.includes('MERCHANT_FEE_CREDIT_ACCOUNT_MISSING'),'equação precisa bloquear saldo negativo, reserva impossível, drift e ausência da conta canônica');
assert.ok(merchantCreditBalanceEquation.includes('require_merchant_fee_credit_equation_on_account_trg')&&merchantCreditBalanceEquation.includes('require_merchant_fee_credit_equation_on_ledger_trg')&&merchantCreditBalanceEquation.includes('require_merchant_fee_credit_equation_on_order_trg')&&merchantCreditBalanceEquation.includes('deferrable initially deferred'),'prova precisa ser DEFERRABLE no COMMIT e observar conta, ledger e pedidos');
assert.ok(merchantCreditBalanceEquation.includes('MERCHANT_FEE_CREDIT_EXISTING_DRIFT'),'migration precisa falhar fechado se o estado histórico divergir');
assert.ok(merchantCreditBalanceEquation.includes('merchant_fee_credit_ledger_merchant_idx')===false&&merchantCreditBalanceEquation.includes('create index')===false,'v1.111 não deve criar índices redundantes: os índices canônicos já existem');
assert.ok(merchantCreditBalanceEquation.includes('revoke all on function public.merchant_fee_credit_expected_balance(uuid)')&&merchantCreditBalanceEquation.includes('revoke all on function public.merchant_fee_credit_expected_reserved(uuid)')&&merchantCreditBalanceEquation.includes('revoke all on function public.assert_merchant_fee_credit_account_equation(uuid)')&&merchantCreditBalanceEquation.includes('revoke all on function public.require_merchant_fee_credit_account_equation()'),'todas as autoridades da equação precisam permanecer server-only');
assert.ok(feeCreditLedgerImmutability.includes('guard_merchant_fee_credit_ledger_immutable')&&feeCreditLedgerImmutability.includes('before update or delete')&&feeCreditLedgerImmutability.includes('before truncate'),'v1.112 precisa proteger UPDATE, DELETE e TRUNCATE do ledger');
assert.ok(feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_FACT_IMMUTABLE')&&feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_DELETE_FORBIDDEN')&&feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_TRUNCATE_FORBIDDEN'),'ledger append-only precisa falhar com erros estruturais explícitos');
assert.ok(feeCreditLedgerImmutability.includes('old.order_id is not null and new.order_id is null')&&feeCreditLedgerImmutability.includes('old.created_by is not null and new.created_by is null'),'v1.112 deve permitir somente redaction técnica para NULL em order_id/created_by');
assert.ok(feeCreditLedgerImmutability.includes("revoke all on table public.merchant_fee_credit_ledger")&&feeCreditLedgerImmutability.includes("grant select,insert on table public.merchant_fee_credit_ledger")&&feeCreditLedgerImmutability.includes("'service_role','public.merchant_fee_credit_ledger','TRUNCATE'"),'service_role precisa ficar somente com SELECT/INSERT, sem UPDATE/DELETE/TRUNCATE');
assert.ok(feeCreditLedgerImmutability.includes("if tg_op='DELETE' then")&&feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_DELETE_FORBIDDEN')&&!feeCreditLedgerImmutability.includes('pg_trigger_depth()>1'),'v1.112 precisa proibir qualquer remoção de fato financeiro, inclusive cascatas destrutivas');
assert.ok(feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_BROWSER_GRANT_DRIFT')&&feeCreditLedgerImmutability.includes('MERCHANT_FEE_CREDIT_LEDGER_SERVICE_ROLE_ACL_DRIFT'),'migration precisa validar ACL final fail-closed');
assert.ok(dailyStatementReceivableEquation.includes("resolution_reference='prepaid-credit'")&&dailyStatementReceivableEquation.includes('prepaid_credit_applied_cents>=platform_fee_cents')&&dailyStatementReceivableEquation.includes('resolved_by is null'),'v1.113 precisa permitir quitação automática sem ator somente quando crédito pré-pago cobre 100% da taxa');
assert.ok(dailyStatementReceivableEquation.includes('merchant_daily_statement_expected_open_totals')&&dailyStatementReceivableEquation.includes("pr.status<>'reversed'")&&dailyStatementReceivableEquation.includes("when pr.status='open'"),'v1.113 precisa derivar totais do fechamento de todos os recebíveis vinculados não revertidos e dívida somente dos abertos');
assert.ok(dailyStatementReceivableEquation.includes('DAILY_STATEMENT_RECEIVABLE_EQUATION_MISMATCH')&&dailyStatementReceivableEquation.includes('DAILY_STATEMENT_RESOLVED_WITH_OPEN_RECEIVABLE')&&dailyStatementReceivableEquation.includes('DAILY_STATEMENT_COMPONENT_LIFECYCLE_INVALID')&&dailyStatementReceivableEquation.includes('DAILY_STATEMENT_DUE_AT_MISMATCH'),'equação D+1 precisa falhar explicitamente para totals, lifecycle e vencimento divergentes');
assert.ok(dailyStatementReceivableEquation.includes('require_daily_statement_equation_on_statement_trg')&&dailyStatementReceivableEquation.includes('require_daily_statement_equation_on_receivable_trg')&&dailyStatementReceivableEquation.includes('deferrable initially deferred'),'prova D+1 precisa observar statement e receivables no COMMIT');
assert.ok(dailyStatementReceivableEquation.includes('DAILY_STATEMENT_LATE_RECEIVABLE_AFTER_RESOLUTION'),'recebível tardio não pode reabrir ou sobrescrever fechamento já pago/abonado');
assert.ok(!dailyStatementReceivableEquation.includes('on conflict(merchant_id,business_date) do update'),'fechamento incremental não pode sobrescrever o statement existente com apenas o lote tardio');
assert.ok(dailyStatementReceivableEquation.includes('merchant_daily_statement_expected_open_totals(\n      v_statement_id')&&dailyStatementReceivableEquation.includes('gross_sales_cents=v_totals.gross_sales_cents'),'fechamento precisa recalcular pelos recebíveis já vinculados + lote novo');
assert.ok(dailyStatementReceivableEquation.includes("when v_previous_status='overdue' then 'overdue'"),'reprocessamento incremental não pode transformar overdue em open');
assert.ok(dailyStatementReceivableEquation.includes("'statement-recalculated-by-daily-close'")&&dailyStatementReceivableEquation.includes('expected_amount_cents is distinct from v_totals.amount_due_cents'),'mudança de valor do fechamento precisa invalidar aviso de pagamento pendente com valor antigo');
assert.ok(dailyStatementReceivableEquation.includes('DAILY_STATEMENT_EXISTING_DRIFT'),'migration deve falhar fechado se já houver fechamento histórico divergente');
assert.ok(dailyStatementReceivableEquation.includes('revoke all on function public.close_merchant_daily_finance(date)')&&dailyStatementReceivableEquation.includes('to postgres,service_role'),'autoridade de fechamento diário precisa continuar server-only');

assert.ok(dailyStatementResolutionLifecycle.includes('merchant_daily_statements_resolution_timestamp_shape')&&dailyStatementResolutionLifecycle.includes("status='paid'")&&dailyStatementResolutionLifecycle.includes("status='waived'"),'v1.114 precisa tornar paid_at/waived_at parte do shape contábil do statement');
assert.ok(dailyStatementResolutionLifecycle.includes('enforce_merchant_daily_statement_resolution_lifecycle')&&dailyStatementResolutionLifecycle.includes('before insert or update of status,paid_at,waived_at'),'v1.114 precisa governar toda transição de resolução antes da escrita');
assert.ok(dailyStatementResolutionLifecycle.includes('new.paid_at:=clock_timestamp()')&&dailyStatementResolutionLifecycle.includes('new.waived_at:=clock_timestamp()'),'banco, não o caller, precisa carimbar o instante autoritativo de pagamento/waiver');
assert.ok(dailyStatementResolutionLifecycle.includes('DAILY_STATEMENT_RESOLUTION_IMMUTABLE')&&dailyStatementResolutionLifecycle.includes("old.status in ('paid','waived')"),'statement resolvido não pode ser reaberto, relabelado ou ter seu timestamp reescrito');
assert.ok(dailyStatementResolutionLifecycle.includes('DAILY_STATEMENT_UNRESOLVED_TIMESTAMP_FORBIDDEN'),'open/overdue não pode carregar timestamp de resolução fantasma');
assert.ok(dailyStatementResolutionLifecycle.includes('coalesce(paid_at,updated_at,closed_at,created_at,clock_timestamp())')&&dailyStatementResolutionLifecycle.includes('coalesce(waived_at,updated_at,closed_at,created_at,clock_timestamp())'),'v1.114 precisa possuir backfill determinístico para histórico legado');
assert.ok(dailyStatementResolutionLifecycle.includes('DAILY_STATEMENT_RESOLUTION_LIFECYCLE_PROOF_FAILED'),'migration precisa terminar com prova fail-closed do lifecycle');
assert.ok(dailyStatementResolutionLifecycle.includes('revoke all on function public.enforce_merchant_daily_statement_resolution_lifecycle()')&&dailyStatementResolutionLifecycle.includes('to postgres,service_role'),'autoridade de lifecycle precisa permanecer server-only');

assert.ok(dailyStatementResolutionProvenance.includes('resolution_kind text')&&dailyStatementResolutionProvenance.includes('resolution_cause_order_id uuid'),'v1.115 precisa persistir a proveniência e a causa exata da resolução');
assert.ok(dailyStatementResolutionProvenance.includes("resolution_kind='net_zero_reversal'")&&dailyStatementResolutionProvenance.includes("'net-zero-order-reversal:'||o.public_code"),'net-zero precisa ser ligado ao order canônico, não inferido só pelo relógio');
assert.ok(dailyStatementResolutionProvenance.includes('merchant_daily_statements_resolution_cause_order_fkey')&&dailyStatementResolutionProvenance.includes('merchant_daily_statements_resolution_cause_order_idx'),'causa da resolução precisa ter FK RESTRICT e índice de cobertura');
assert.ok(dailyStatementResolutionProvenance.includes("resolution_kind='payment'")&&dailyStatementResolutionProvenance.includes("resolution_kind='prepaid_credit'")&&dailyStatementResolutionProvenance.includes("resolution_kind='waiver'"),'v1.115 precisa distinguir pagamento, crédito pré-pago, waiver e net-zero');
assert.ok(dailyStatementResolutionProvenance.includes('update of\n  status,paid_at,waived_at,resolution_kind,resolution_cause_order_id'),'proveniência resolvida precisa entrar na mesma autoridade de imutabilidade do lifecycle');
assert.ok(dailyStatementResolutionProvenance.includes("pr.reversed_at>coalesce(s.paid_at,s.waived_at)")&&dailyStatementResolutionProvenance.includes('pr.order_id is distinct from s.resolution_cause_order_id'),'snapshot histórico deve incluir estorno posterior e excluir estorno anterior/causal');
assert.ok(dailyStatementResolutionProvenance.includes('DAILY_STATEMENT_NET_ZERO_CAUSE_MISMATCH')&&dailyStatementResolutionProvenance.includes('DAILY_STATEMENT_RESOLVED_SNAPSHOT_MISMATCH'),'prova resolvida precisa falhar explicitamente para causa ou totais divergentes');
assert.ok(dailyStatementResolutionProvenance.includes('DAILY_STATEMENT_WITHOUT_RECEIVABLES'),'statement resolvido ou aberto sem componentes não pode existir');
assert.ok(dailyStatementResolutionProvenance.includes('DAILY_STATEMENT_EXISTING_DRIFT_V1_115'),'migration precisa revalidar o histórico inteiro fail-closed');
assert.ok(dailyStatementResolutionProvenance.includes('revoke all on function public.merchant_daily_statement_expected_resolved_totals(uuid)')&&dailyStatementResolutionProvenance.includes('to postgres,service_role'),'helper de snapshot resolvido precisa permanecer server-only');



assert.ok(refundAllocationSplit.includes("to_jsonb(new)->>'id'")&&refundAllocationSplit.includes("to_jsonb(new)->>'refund_id'"),'constraint trigger compartilhado entre refund/recovery precisa extrair IDs sem assumir o record shape da tabela chamadora');
assert.ok(refundAllocationSplit.includes('REFUND_ALLOCATION_ZERO_EXPOSURE_HAS_RECOVERY')&&refundAllocationSplit.includes('REFUND_ALLOCATION_RECOVERY_MISMATCH'),'zero exposição não pode gerar dívida e obrigação positiva precisa bater exatamente com o recoverable');
assert.ok(refundAllocationSplit.includes('new.recoverable_amount_cents is distinct from old.recoverable_amount_cents')&&refundAllocationSplit.includes('new.excess_amount_cents is distinct from old.excess_amount_cents'),'decomposição econômica precisa ficar imutável depois do primeiro vínculo autoritativo');
assert.ok(refundAllocationSplit.includes("status<>'resolved_recovered' or recoverable_amount_cents>0")&&refundAllocationSplit.includes("status<>'resolved_excess'"),'estado resolvido precisa ser semanticamente compatível com a alocação persistida');
assert.ok(adminOpsSource.includes('recoverable_amount_cents,excess_amount_cents'),'admin-ops precisa carregar a decomposição provada pelo banco');
assert.ok(admin.includes('Alocação econômica: recuperável')&&admin.includes('excedente não cobrável')&&admin.includes('EXPOSIÇÃO RECUPERADA'),'Financeiro precisa distinguir valor recuperado de excesso fora da dívida');
assert.ok(admin.includes('Recuperações de refund')&&admin.includes('recuperação informada:')&&admin.includes('refundRecoveryOpenBreachCount'),'cockpit admin precisa mostrar exposição e SLA de recuperação');
assert.ok(admin.includes('Refund ligado não possui obrigação de recuperação exata e coerente.')&&admin.includes('Obrigação de recuperação está aberta há mais de 24 horas'),'UI precisa traduzir divergência estrutural e envelhecimento da recuperação');
assert.ok(merchantBillingPixSource.includes('refundRecoveryId')&&merchantBillingPixSource.includes('REFUND_RECOVERY_NOT_PAYABLE'),'Edge Pix precisa aceitar e traduzir obrigação de recuperação');
assert.ok(providerCancelMerchantOps.includes('notify-refund-recovery-payment')&&providerCancelMerchantOps.includes('submit-refund-recovery'),'fallback manual da recuperação precisa usar merchant-ops e a mesma autoridade financeira');
assert.ok(merchantOrdersBillingSource.includes('merchant_billing_refund_recoveries')&&merchantOrdersBillingSource.includes('refundRecoveries:'),'snapshot financeiro da revenda precisa carregar suas obrigações sem expor tabela ao browser');
assert.ok(backend.includes('merchantNotifyRefundRecoveryPaidLive')&&merchantBillingFlow.includes('refundRecoveryId:recovery'),'cliente precisa suportar Pix e fallback manual para recuperação');
assert.ok(merchant.includes('Pagar recuperação com Pix')&&merchant.includes('referência administrativa sozinha não encerra o caso')&&merchant.includes('merchantCreateRefundRecoveryPixFromUi'),'portal da revenda precisa apresentar a obrigação como pagamento real, não anotação');
assert.ok(adminOpsSource.includes('billingRefundRecoveriesPromise')&&adminOpsSource.includes('refund_recovery_id'),'Financeiro precisa receber obrigação + vínculo da solicitação');
assert.ok(admin.includes('Obrigação de recuperação')&&admin.includes('Refund ligado só pode ser recuperado por pagamento aprovado')&&admin.includes('Reconhecer excesso do PSP'),'admin precisa exigir pagamento para exposição real e permitir apenas reconhecimento explícito do excesso sem dívida');
assert.ok(!admin.includes('>Valor recuperado</button>'),'UI admin não pode manter botão direto que encerra refund ligado sem pagamento comprovado');
assert.ok(admin.includes("request.request_kind==='refund_recovery'")&&admin.includes('comprovará a recuperação do refund'),'aprovação financeira precisa explicar o efeito econômico específico da recuperação');
assert.ok(!adminOpsSource.includes('.rpc("admin_financial_action"'),'Edge admin não pode contornar a autoridade idempotente financeira');
assert.ok(!adminOpsSource.includes('.rpc("admin_reverse_settled_order"'),'Edge admin não pode contornar a autoridade idempotente de reversão');
const reversalReplayMigration=read('supabase/migrations/20261005235900_reversal_replay_timestamp_consistency_v1_70_16.sql');
assert.ok(reversalReplayMigration.includes("'reversedAt',coalesce(v_order.financial_reversed_at,v_existing.created_at)"),'replay da reversão financeira deve devolver o mesmo timestamp da primeira resposta');
const checkoutSerializationMigration=read('supabase/migrations/20261006001000_customer_checkout_serialization_v1_70_17.sql');
assert.ok(checkoutSerializationMigration.includes("pg_advisory_xact_lock")&&checkoutSerializationMigration.includes("'cashback-user:'||p_user_id::text"),'checkout concorrente do mesmo cliente precisa ser serializado antes das verificações inferiores');
assert.ok(checkoutSerializationMigration.indexOf('pg_advisory_xact_lock')<checkoutSerializationMigration.indexOf('select commerce_enabled,operation_mode'),'lock por cliente precisa ocorrer antes da leitura de modo e da descida para v7');
assert.ok(read('supabase/functions/create-order/index.ts').includes('create_order_from_quote_v8'),'Edge de checkout precisa usar somente a autoridade V8 endurecida');
assert.ok(!adminOpsSource.includes('.rpc("admin_approve_merchant_application"'),'Edge admin não pode aprovar parceiro fora da autoridade idempotente');
assert.ok(admin.includes("headers['Idempotency-Key']"),'frontend admin precisa enviar chave idempotente');
assert.ok(admin.includes("adminIdempotency('admin-'+action)"),'cada mutação admin precisa criar uma chave própria');
assert.ok(admin.includes('adminOriginSafe'),'frontend admin precisa validar isolamento de origem');
assert.ok(admin.includes("status='unsafe-origin'")||admin.includes("status='unsafe-origin';"),'frontend admin precisa bloquear origem compartilhada');
assert.ok(adminOpsSource.includes('ADMIN_ALLOWED_ORIGIN'),'Edge admin precisa depender de origem dedicada configurável');
const pilotInviteAdminMigration=read('supabase/migrations/20261006233000_admin_pilot_invite_authority_v1_70_28.sql');
const pilotInviteCreatedByFix=read('supabase/migrations/20261007001500_pilot_invite_created_by_fix_v1_70_33.sql');
assert.ok(admin.includes('adminIssuePilotInvite')&&admin.includes('adminRevokePilotInvite')&&admin.includes('adminGeneratePilotInviteToken'),'admin precisa emitir, rotacionar e revogar convite piloto sem SQL');
assert.ok(admin.includes('não é armazenado em claro e não pode ser recuperado depois')&&admin.includes('Copie este link agora e envie ao parceiro'),'painel deve explicar que o link piloto é one-time e precisa ser rotacionado se perdido');
assert.ok(admin.includes('crypto.getRandomValues')&&admin.includes("searchParams.set('pilot',token)"),'convite piloto deve usar Web Crypto e montar o link oficial somente no navegador admin');
assert.ok(adminOpsSource.includes('action==="pilot-invite"')&&adminOpsSource.includes('sha256Hex(token)')&&adminOpsSource.includes('admin_pilot_partner_invite_action'),'Edge admin precisa hashear o convite antes da autoridade transacional');
assert.ok(adminOpsSource.includes('payload={draftId,inviteAction,tokenHash,expiresAt}'),'payload idempotente do convite não pode carregar token em claro depois da validação');
assert.ok(pilotInviteAdminMigration.includes('perform public.require_platform_admin')&&pilotInviteAdminMigration.includes('platform_admin_audit')&&pilotInviteAdminMigration.includes('action_requests'),'convite piloto admin precisa exigir admin, audit log e idempotência');
assert.ok(pilotInviteAdminMigration.includes('revoke all on function public.admin_pilot_partner_invite_action')&&pilotInviteAdminMigration.includes('to service_role'),'autoridade de convite piloto não pode ser executável pelo browser');
assert.ok(pilotInviteCreatedByFix.includes('add column if not exists created_by uuid')&&pilotInviteCreatedByFix.includes('pilot_partner_invites_created_by_idx'),'schema do convite piloto precisa registrar o admin emissor sem quebrar a autoridade de emissão');
assert.ok(adminOpsSource.includes('const CUSTOMER_LIVE_ORIGIN="https://tamao.com.br"')&&adminOpsSource.includes('const MERCHANT_LIVE_ORIGIN="https://parceiro.tamao.com.br"')&&adminOpsSource.includes('const ADMIN_LIVE_ORIGIN="https://admin.tamao.com.br"'),'verificador administrativo precisa provar os três domínios oficiais, não os hosts técnicos pages.dev');
assert.ok(adminOpsSource.includes('ADMIN_PAGES_ORIGIN="https://tamao-sg-admin.pages.dev"'),'portal técnico admin pode permanecer somente como fallback CORS, não como origem canônica');
assert.ok(read('supabase/functions/get-offers/index.ts').includes('commerce_launch_status')&&read('supabase/functions/get-offers/index.ts').includes('commerceLaunchBlocked:true'),'matching live precisa falhar fechado antes da abertura oficial');
assert.ok(read('supabase/functions/get-offers/index.ts').includes('operationMode==="PILOT"')&&read('supabase/functions/get-offers/index.ts').includes('pilot_partner_drafts'),'PILOT precisa filtrar ofertas para parceiros piloto no servidor');
assert.ok(pilotBoundaryMigration.includes('merchant_allowed_in_operation_mode')&&pilotBoundaryMigration.includes('public.system_rescue_order')&&pilotBoundaryMigration.includes('PILOT_MERCHANT_NOT_ALLOWED'),'PILOT precisa governar criação e rescue no PostgreSQL, não apenas na UI');
assert.ok(read('supabase/functions/create-order/index.ts').includes('PILOT_MERCHANT_NOT_ALLOWED'),'checkout precisa traduzir conflito de fronteira PILOT sem erro 500');
assert.ok(orderLaunchRetryHardening.includes('for share')&&orderLaunchRetryHardening.includes("q.customer_id=p_user_id")&&orderLaunchRetryHardening.includes("onboarding_status='converted'"),'checkout precisa serializar com mudança de modo e revalidar ownership/merchant piloto na criação');
assert.ok(orderReplayAuthority.indexOf('v_action.completed_at is not null')<orderReplayAuthority.indexOf('select commerce_enabled,operation_mode'),'replay concluído precisa vencer kill switch e mudança de modo');
assert.ok(orderReplayAuthority.includes("v_action.user_id<>p_user_id")&&orderReplayAuthority.includes("v_action.request_hash<>p_request_hash")&&orderReplayAuthority.includes("'ORDER_NOT_FOUND'"),'replay precisa validar identidade/hash e depender do pedido persistido');
assert.ok(orderReplayAuthority.includes("'canonicalAddress',v_order.address_text")&&orderReplayAuthority.includes("'postalCode',v_order.postal_code"),'replay final precisa reconstruir a resposta pelo snapshot persistido do pedido, não pela quote');
assert.ok(orderReplayReassert.includes('v_action.completed_at is not null')&&orderReplayReassert.indexOf('v_action.completed_at is not null')<orderReplayReassert.indexOf('select commerce_enabled,operation_mode'),'migration final precisa reassertar replay concluído antes do kill switch depois de reparos fora de ordem');
assert.ok(orderReplayReassert.includes("'canonicalAddress',v_order.address_text")&&orderReplayReassert.includes("'PILOT_MERCHANT_NOT_ALLOWED'"),'reassert final precisa preservar simultaneamente replay idempotente e limite de PILOT');
assert.ok(read('supabase/functions/create-order/index.ts').includes('create_order_from_quote_v8')&&read('supabase/functions/create-order/index.ts').includes('COMMERCE_NOT_ENABLED'),'checkout deve usar autoridade V8 e traduzir kill switch');
assert.ok(read('supabase/functions/market-status/index.ts').includes('commerce_launch_status')&&read('supabase/functions/market-status/index.ts').includes('operationMode')&&read('supabase/functions/market-status/index.ts').includes('launchMode:operationMode.toLowerCase()'),'market status precisa propagar PRELAUNCH/PILOT/LIVE/PAUSED sem inferir modo apenas por booleano');
assert.ok(backend.includes('commerceLaunchBlocked')&&backend.includes('commerceEnabled:data?.commerceEnabled===true'),'runtime cliente precisa carregar o estado de lançamento');
assert.ok(customer.includes('Pedidos temporariamente indisponíveis.')&&customer.includes('Novas compras estão pausadas no momento.'),'cliente precisa distinguir operação pausada de ausência de parceiro');
const effectiveAclReadiness=read('supabase/migrations/20261006030000_effective_browser_acl_readiness_v1_70_20.sql');
assert.ok(effectiveAclReadiness.includes("has_table_privilege('anon',c.oid,'SELECT')")&&effectiveAclReadiness.includes("has_table_privilege('authenticated',c.oid,'SELECT')"),'readiness precisa medir privilégios efetivos de tabela, inclusive herdados de PUBLIC');
assert.ok(effectiveAclReadiness.includes("p.prosecdef")&&effectiveAclReadiness.includes("has_function_privilege('anon',p.oid,'EXECUTE')")&&effectiveAclReadiness.includes("has_function_privilege('authenticated',p.oid,'EXECUTE')"),'readiness precisa detectar SECURITY DEFINER efetivamente exposto ao browser');
assert.ok(effectiveAclReadiness.includes("p.oid<>'public.claim_my_pilot_partner_invite(uuid,text)'::pg_catalog.regprocedure"),'exceção de RPC browser precisa ser exata por assinatura, não por prefixo/nome amplo');
assert.ok(effectiveAclReadiness.includes("and not c.relrowsecurity")&&!effectiveAclReadiness.includes("c.relname in (\n        'orders'"),'RLS readiness deve cobrir futuras tabelas public sem depender de allowlist histórica');
assert.ok(adminOpsSource.includes('verifyLivePortals')&&adminOpsSource.includes('portal-build.json')&&adminOpsSource.includes('CHAMA_TURNSTILE_SITE_KEY'),'admin deve atestar bundles e Turnstile antes do go-live');
assert.ok(adminOpsSource.includes('TEST_TURNSTILE_KEYS')&&adminOpsSource.includes('sourceSha'),'atestado não pode aceitar chave Turnstile de teste nem versões divergentes');
assert.ok(adminOpsSource.includes('admin_launch_control_action')&&adminOpsSource.includes('admin_confirm_launch_requirement')&&adminOpsSource.includes('admin_operation_mode_action'),'go-live precisa usar autoridade idempotente server-side, confirmação administrativa e modos explícitos');
const operationModeIntegrity=read('supabase/migrations/20261005034500_operation_mode_integrity_v1_70_2.sql');
const activationPortalConsistency=read('supabase/migrations/20261005211000_activation_portal_sha_consistency_v1_70_13.sql');
const legacyLaunchPathClosure=read('supabase/migrations/20261006110000_legacy_launch_path_closure_v1_70_25.sql');
assert.ok(operationModeIntegrity.includes("commerce_enabled = (operation_mode in ('PILOT','LIVE'))"),'modo operacional e kill switch precisam ser inseparáveis por constraint');
assert.ok(operationModeIntegrity.includes("v_previous_mode='PRELAUNCH' and p_mode='PILOT'")&&operationModeIntegrity.includes("v_previous_mode='LIVE' and p_mode='PAUSED'")&&operationModeIntegrity.includes('INVALID_OPERATION_MODE_TRANSITION'),'servidor precisa impor grafo de transição operacional, não confiar na UI');
assert.ok(adminOpsSource.includes('if(["PILOT","LIVE"].includes(mode))')&&adminOpsSource.includes('sourceSha=verification.sourceSha'),'ativação PILOT/LIVE precisa reprovar os três portais no Edge imediatamente antes da mutação');
assert.ok(adminOpsSource.includes('}else if(action==="enable-commerce"){')&&adminOpsSource.includes('Abertura pelo fluxo legado redirecionada para a autoridade moderna em modo PILOT.'),'enable legado precisa passar pela mesma re-prova de portais do modo moderno');
assert.ok(!adminOpsSource.includes('["verify-launch-portals","enable-commerce","disable-commerce"].includes(action)'),'enable legado não pode voltar para a autoridade de lançamento antiga');
assert.ok(legacyLaunchPathClosure.includes("raise exception 'LEGACY_ENABLE_COMMERCE_DISABLED'"),'RPC legado não pode ativar comércio diretamente mesmo via service_role');
assert.ok(activationPortalConsistency.includes('mode_source_sha = portals_source_sha')&&activationPortalConsistency.includes('not commerce_enabled'),'banco precisa rejeitar ativação cujo SHA vivo diverge do último atestado registrado');
assert.ok(adminOpsSource.includes('PORTAL_SOURCE_SHA_MISMATCH')&&adminOpsSource.includes('INVALID_OPERATION_MODE_TRANSITION'),'Edge admin precisa traduzir drift de portal e conflito de transição sem mascarar como erro 500');
assert.ok(admin.includes('CENTRAL DE PRODUÇÃO')&&admin.includes('adminVerifyLaunchPortals')&&admin.includes('adminConfirmLaunchRequirement')&&admin.includes('adminSetOperationMode'),'control plane precisa separar bloqueios críticos, alertas confirmáveis, modos e kill switch');
const postDispatchIncidentMigration=read('supabase/migrations/20261006040500_post_dispatch_incident_resolution_v1_70_23.sql');
assert.ok(admin.includes("'cancel-after-dispatch'")&&admin.includes('Encerrar entrega com falha')&&admin.includes('estoque NÃO será restaurado automaticamente'),'torre de controle precisa encerrar falha definitiva pós-saída sem fingir devolução de estoque');
assert.ok(adminOpsSource.includes('"cancel-after-dispatch"')&&adminOpsSource.includes('admin_cancel_dispatched_order'),'Edge admin precisa rotear resolução pós-despacho pela autoridade dedicada');
assert.ok(postDispatchIncidentMigration.includes("status in ('OUT_FOR_DELIVERY','ARRIVING','DELIVERED','SETTLED','CANCELLED')")&&postDispatchIncidentMigration.includes("status in ('ARRIVING','DELIVERED','SETTLED','CANCELLED')"),'constraints devem preservar timestamps reais de saída/chegada em cancelamento pós-despacho');
assert.ok(postDispatchIncidentMigration.includes("v_order.status not in ('OUT_FOR_DELIVERY','ARRIVING')")&&postDispatchIncidentMigration.includes("v_order.financial_state<>'pending'"),'resolução pós-despacho só pode atuar antes de entrega/pagamento/liquidação');
assert.ok(postDispatchIncidentMigration.includes("'cashback_release'")&&postDispatchIncidentMigration.includes("'stockRestored',false")&&!postDispatchIncidentMigration.includes('available_stock=available_stock+'),'resolução pós-despacho deve liberar cashback sem fabricar retorno de estoque');
assert.ok(postDispatchIncidentMigration.includes('revoke all on function public.admin_cancel_dispatched_order')&&postDispatchIncidentMigration.includes('to service_role'),'autoridade pós-despacho não pode ser executável pelo browser');
const operationalAuthorityMigration=read('supabase/migrations/20261004141330_admin_operational_authority_v1_62.sql');
const launchNullFixMigration=read('supabase/migrations/20261004142430_launch_confirmation_null_fix_v1_62_1.sql');
assert.ok(operationalAuthorityMigration.includes("operation_mode in ('PRELAUNCH','PILOT','LIVE','PAUSED')"),'banco precisa governar modos operacionais explícitos');
assert.ok(operationalAuthorityMigration.includes("'BLOCKED_SECURITY'")&&operationalAuthorityMigration.includes("'READY_WITH_WARNINGS'")&&operationalAuthorityMigration.includes("'READY'"),'readiness precisa separar segurança de alertas operacionais');
assert.ok(operationalAuthorityMigration.includes('platform_launch_confirmations')&&operationalAuthorityMigration.includes('expires_at')&&operationalAuthorityMigration.includes('platform_admin_audit'),'override operacional precisa ser persistido, expirar opcionalmente e ser auditado');
assert.ok(operationalAuthorityMigration.includes('revoke all on table public.platform_launch_confirmations from public, anon, authenticated'),'confirmações administrativas não podem ficar acessíveis ao browser');
assert.ok(launchNullFixMigration.includes('v_confirmed:=coalesce(')&&launchNullFixMigration.includes('false'),'ausência de confirmação nunca pode virar readiness positivo por NULL SQL');


assert.ok(adminOpsSource.includes('MERCHANT_OWNERSHIP_CONFLICT'),'Edge admin precisa expor conflito de ownership sem erro genérico');
assert.ok(adminOpsSource.includes('INVALID_MERCHANT_STATUS_TRANSITION'),'Edge admin precisa expor transição administrativa inválida');
assert.ok(adminOpsSource.includes('GLP_REGULATORY_VERIFICATION_REQUIRED'),'Edge admin precisa reconhecer gate regulatório genérico de GLP');
assert.ok(adminOpsSource.includes('produto GLP ativo exige validação ANP'),'mensagem administrativa deve cobrir todos os produtos GLP');
assert.ok(admin.includes('Qualquer produto GLP ativo exige também validação ANP.'),'UI admin deve explicar gate ANP genérico');
assert.ok(adminOpsSource.includes('pilot_partner_drafts'),'admin precisa projetar parceiros piloto ainda sem cadastro jurídico');
assert.ok(adminOpsSource.includes('min_delivered_price_cents')&&adminOpsSource.includes('preferred_delivered_price_cents')&&adminOpsSource.includes('max_delivered_price_cents'),'admin precisa projetar mínimo/normal/máximo do parceiro piloto');
assert.ok(admin.includes('Faixa comercial confirmada')&&admin.includes('Estratégia inicial'),'admin deve mostrar a faixa comercial confirmada sem confundir com preço único');
assert.ok(admin.includes('AGUARDANDO DADOS REAIS')&&admin.includes('Converter em revenda pendente')&&admin.includes('Compliance permanece')&&admin.includes('adminConvertPilotPartner'),'admin deve concluir cadastro assistido sem fabricar verificação ou ativação');
const assistedOnboardingSchema=read('supabase/migrations/20261004143500_assisted_merchant_onboarding_v1_63.sql');
const assistedOnboardingAuthority=read('supabase/migrations/20261004143600_assisted_merchant_onboarding_authority_v1_63_1.sql');
assert.ok(assistedOnboardingSchema.includes('merchant_business_details')&&assistedOnboardingSchema.includes('enable row level security')&&assistedOnboardingSchema.includes('revoke all on table public.merchant_business_details from public, anon, authenticated'),'dados cadastrais assistidos precisam permanecer server-only');
assert.ok(assistedOnboardingAuthority.includes('admin_assisted_merchant_onboarding')&&assistedOnboardingAuthority.includes("'pending'")&&assistedOnboardingAuthority.includes("'compliancePending',true"),'conversão assistida deve nascer pendente e declarar compliance pendente');
assert.ok(assistedOnboardingAuthority.includes('action_requests')&&assistedOnboardingAuthority.includes('platform_admin_audit'),'onboarding assistido precisa ser idempotente e auditado');
const pilotOwnerAuthority=read('supabase/migrations/20261007171000_pilot_owner_claim_authority_v1_72.sql');
assert.ok(adminOpsSource.includes('assisted-merchant-onboarding')&&adminOpsSource.includes('merchant_business_details')&&adminOpsSource.includes('admin_assisted_merchant_onboarding_v2'),'admin API precisa transportar dados comerciais e executar a autoridade V2 vinculada ao claim');
assert.ok(adminOpsSource.includes('.eq("pilot_partner_draft_id",draftId)')&&adminOpsSource.includes('.in("status",["pending","approved"])')&&adminOpsSource.includes('PILOT_OWNER_REQUIRED'),'conversão do parceiro piloto precisa aceitar revisão pending/approved sem perder o owner reivindicado');
assert.ok(pilotOwnerAuthority.includes('admin_assisted_merchant_onboarding_v2')&&pilotOwnerAuthority.includes("a.status in ('pending','approved')")&&pilotOwnerAuthority.includes('i.claimed_user_id'),'autoridade V2 precisa derivar owner da reivindicação real e ser independente da ordem de aprovação');
assert.ok(pilotOwnerAuthority.includes('PILOT_OWNER_MISMATCH')&&pilotOwnerAuthority.includes("u.email_confirmed_at is not null"),'owner do piloto deve permanecer preso à identidade permanente confirmada que reivindicou o convite');
assert.ok(pilotOwnerAuthority.includes('revoke all on function public.admin_assisted_merchant_onboarding_v2')&&pilotOwnerAuthority.includes('to service_role'),'autoridade V2 de onboarding deve permanecer server-only');
assert.ok(!admin.includes('UUID da conta owner')&&admin.includes('Owner automático pelo convite.'),'admin não pode exigir UUID cru para vincular owner no fluxo piloto normal');
assert.ok(adminOpsSource.includes('inviteStatus')&&adminOpsSource.includes('ownerClaimed')&&adminOpsSource.includes('nextAction')&&adminOpsSource.includes('partner_claim_invite'),'summary admin precisa projetar progresso real do onboarding piloto');
assert.ok(admin.includes('Onboarding real')&&admin.includes('pilot-step-grid')&&admin.includes('adminPilotNextActionCopy'),'painel admin precisa mostrar onboarding guiado e próxima ação');
assert.ok(admin.includes('Aguarde o parceiro reivindicar o convite e concluir um cadastro válido'),'conversão no admin deve permanecer visualmente bloqueada antes do claim válido');
const pilotClaimOrdering=read('supabase/migrations/20261007172500_pilot_invite_claim_ordering_v1_72_1.sql');
assert.ok(pilotClaimOrdering.includes('claim_pilot_partner_invite_v2')&&pilotClaimOrdering.includes("v_app.status not in ('pending','approved')"),'claim V2 precisa aceitar pending/approved e permanecer fechado para outros estados');
assert.ok(pilotClaimOrdering.includes("v_app.status='rejected'")&&pilotClaimOrdering.includes('APPLICATION_REJECTED'),'aplicação rejeitada não pode reivindicar convite sem reenvio');
assert.ok(pilotClaimOrdering.includes('claim_my_pilot_partner_invite')&&pilotClaimOrdering.includes('claim_pilot_partner_invite_v2'),'wrapper autenticado precisa usar a autoridade de claim V2');
assert.ok(pilotClaimOrdering.includes('revoke all on function public.claim_pilot_partner_invite_v2')&&pilotClaimOrdering.includes('to service_role'),'autoridade interna de claim V2 precisa permanecer server-only');
const pilotDigestRepair=read('supabase/migrations/20261007173500_pilot_invite_digest_schema_v1_72_2.sql');
assert.ok(pilotDigestRepair.includes("extensions.digest(p_token,'sha256')"),'claim piloto precisa usar o schema real do pgcrypto');
assert.ok(!pilotDigestRepair.includes("public.digest(p_token,'sha256')"),'repair não pode depender do schema public para pgcrypto');
assert.ok(pilotDigestRepair.includes('create or replace function public.claim_pilot_partner_invite(')&&pilotDigestRepair.includes('claim_pilot_partner_invite_v2'),'autoridade legada de claim deve delegar para V2');
assert.ok(pilotDigestRepair.includes('revoke all on function public.claim_pilot_partner_invite(uuid,uuid,text)')&&pilotDigestRepair.includes('to service_role'),'claim legado deve permanecer fechado ao browser');
const merchantUiSource=read('js/merchant.js');
const bootstrapSource=read('js/bootstrap.js');
assert.ok(merchantUiSource.includes('Convite reconhecido.')&&merchantUiSource.includes('Continue seu cadastro'),'login da revenda precisa reconhecer visualmente o convite sem expor token');
assert.ok(bootstrapSource.includes("const invitedPartner=Boolean(globalThis.merchantPilotInviteToken?.()||globalThis.merchantProspectInviteToken?.())")&&
 bootstrapSource.includes("const returningToSignup=new URLSearchParams(location.search).get('signup')==='1'")&&
 bootstrapSource.includes("(invitedPartner||returningToSignup)&&globalThis.merchantRuntime?.status==='no-access'")&&
 bootstrapSource.includes("go('merchant-join')"),
 'retorno do magic link de parceiro convidado OU cadastro sem convite precisa ir direto ao formulário, sem conceder permissão');
assert.ok(admin.includes('application?.companyName')&&admin.includes('application?.cnpj')&&admin.includes('application?.responsibleName'),'dados enviados pelo parceiro devem pré-preencher a conversão assistida');
const merchantReadinessAuthority=read('supabase/migrations/20261007181500_admin_merchant_readiness_v1_73.sql');
assert.ok(merchantReadinessAuthority.includes('admin_merchant_readiness_snapshot')&&merchantReadinessAuthority.includes('merchant_operational_compliance_current'),'readiness da revenda precisa ter autoridade server-side única e reutilizar compliance real');
assert.ok(merchantReadinessAuthority.includes("member_role='owner'")&&merchantReadinessAuthority.includes('merchant_payment_methods')&&merchantReadinessAuthority.includes('catalog_items'),'readiness precisa medir owner, pagamento e oferta reais');
assert.ok(merchantReadinessAuthority.includes("interval '24 hours'")&&merchantReadinessAuthority.includes("interval '10 minutes'")&&merchantReadinessAuthority.includes("'offerReady'"),'readiness precisa exigir frescor de preço/logística e heartbeat para declarar oferta pronta');
assert.ok(merchantReadinessAuthority.includes('revoke all on function public.admin_merchant_readiness_snapshot(uuid)')&&merchantReadinessAuthority.includes('to service_role'),'snapshot de readiness administrativo deve permanecer server-only');
assert.ok(adminOpsSource.includes('admin_merchant_readiness_snapshot')&&adminOpsSource.includes('merchantReadinessById')&&adminOpsSource.includes('commercialReady'),'admin-ops precisa ligar readiness real ao parceiro e à revenda');
assert.ok(adminOpsSource.includes('{key:"owner"')&&adminOpsSource.includes('{key:"compliance"')&&adminOpsSource.includes('{key:"payment"')&&adminOpsSource.includes('{key:"offer"')&&adminOpsSource.includes('{key:"online"'),'timeline do onboarding precisa continuar depois da criação da revenda');
assert.ok(admin.includes("owner:'Owner'")&&admin.includes("compliance:'Compliance'")&&admin.includes("payment:'Pagamento'")&&admin.includes("offer:'Oferta'")&&admin.includes("online:'Online'"),'admin precisa exibir os marcos operacionais completos');
assert.ok(admin.includes("verify_compliance:'Valide CNPJ e, quando aplicável, ANP")&&admin.includes("ready:'Revenda pronta e ofertável agora.'"),'admin precisa indicar a próxima ação operacional até o estado ofertável');
const orderControlAuthority=read('supabase/migrations/20261004145100_admin_order_control_tower_v1_64.sql');
const orderControlPrivacy=read('supabase/migrations/20261005220000_admin_order_event_privacy_v1_70_14.sql');
assert.ok(orderControlAuthority.includes('admin_order_control_action')&&orderControlAuthority.includes("p_action not in ('note','rescue','cancel')"),'Torre de Controle precisa de autoridade administrativa fechada e limitada');
assert.ok(orderControlAuthority.includes('rescue_offered_order_now')&&orderControlAuthority.includes('system_release_and_rescue_accepted_order')&&orderControlAuthority.includes('system_rescue_order'),'reatribuição admin deve reutilizar rescue transacional existente');
assert.ok(orderControlAuthority.includes('ORDER_ALREADY_DISPATCHED')&&orderControlAuthority.includes("v_order.status in ('OUT_FOR_DELIVERY','ARRIVING')"),'admin não pode cancelar/reatribuir automaticamente após a saída');
assert.ok(orderControlAuthority.includes("actor_type,event_type")&&orderControlAuthority.includes("'admin','ADMIN_NOTE'")&&orderControlAuthority.includes('platform_admin_audit'),'intervenções da Torre precisam produzir trilha operacional e auditoria administrativa');
assert.ok(orderControlAuthority.includes('cashback_release')&&orderControlAuthority.includes('available_stock=available_stock+v_item.quantity'),'cancelamento administrativo antes da saída precisa restaurar cashback e estoque quando aplicável');
assert.ok(orderControlAuthority.includes('revoke all on function public.admin_order_control_action')&&orderControlAuthority.includes('from public, anon, authenticated'),'autoridade da Torre não pode ser executável diretamente pelo browser');
assert.ok(orderControlPrivacy.includes("risk_reason='admin_rescue'")&&orderControlPrivacy.includes("risk_reason='admin_cancelled'"),'motivos administrativos não podem ser copiados para risk_reason público');
assert.ok(!orderControlPrivacy.includes("left(p_reason,1000)")&&!orderControlPrivacy.includes("admin_rescue: '||p_reason")&&!orderControlPrivacy.includes("admin_cancelled: '||p_reason"),'timeline pública não pode receber o motivo administrativo bruto');
assert.ok(orderControlPrivacy.includes("'reason',p_reason")&&orderControlPrivacy.includes('platform_admin_audit'),'motivo completo precisa permanecer disponível somente na auditoria administrativa server-side');
assert.ok(adminOpsSource.includes('controlOrders')&&adminOpsSource.includes('admin_order_control_action')&&adminOpsSource.includes('order-control'),'admin API precisa projetar pedidos e transportar intervenções idempotentes');
assert.ok(admin.includes('TORRE DE CONTROLE')&&admin.includes('Buscar outra revenda')&&admin.includes('Cancelar antes da saída')&&admin.includes('adminOrderControl'),'painel admin precisa oferecer Torre de Controle operacional sem UPDATE livre');
const commercialPolicyAuthority=read('supabase/migrations/20261004153000_commercial_policy_control_v1_65.sql');
const marketStatusSource=read('supabase/functions/market-status/index.ts');
assert.ok(commercialPolicyAuthority.includes('admin_commercial_policy_action')&&commercialPolicyAuthority.includes('POLICY_VERSION_CONFLICT'),'política comercial precisa de autoridade administrativa e concorrência otimista');
assert.ok(commercialPolicyAuthority.includes('COMMERCIAL_POLICY_CONTRIBUTION_UNFUNDED')&&commercialPolicyAuthority.includes('COMMERCIAL_POLICY_REWARDS_UNFUNDED'),'backend precisa rejeitar política economicamente não financiada');
assert.ok(commercialPolicyAuthority.includes('COMMERCIAL_POLICY_DISABLE_REQUIRES_PAUSE'),'política financeira não pode ser desligada durante PILOT/LIVE');
assert.ok(commercialPolicyAuthority.includes('financial_policy_history')&&commercialPolicyAuthority.includes('platform_admin_audit'),'mudança comercial precisa manter histórico dedicado e auditoria administrativa');
assert.ok(commercialPolicyAuthority.includes('revoke all on table public.financial_policy_history from public, anon, authenticated')&&commercialPolicyAuthority.includes('revoke all on function public.admin_commercial_policy_action'),'histórico e autoridade comercial devem permanecer server-only');
assert.ok(adminOpsSource.includes('commercialPolicy')&&adminOpsSource.includes('admin_commercial_policy_action')&&adminOpsSource.includes('commercial-policy'),'admin API precisa projetar e alterar a política comercial pela autoridade dedicada');
assert.ok(admin.includes('ECONOMIA GLOBAL E INCENTIVOS')&&admin.includes('adminSaveCommercialPolicy')&&admin.includes('POLÍTICA NÃO FINANCIADA')&&admin.includes('Taxa global de fallback'),'painel admin precisa separar política econômica global da taxa efetiva dos planos e impedir configuração inviável');
assert.ok(marketStatusSource.includes('commercialPolicy')&&marketStatusSource.includes('platform_fee_bps')&&marketStatusSource.includes('direct_referral_bps'),'market-status precisa publicar somente a política comercial sanitizada necessária à UX');
assert.ok(backend.includes('commercialPolicy:data?.commercialPolicy')&&growth.includes('currentCommercialRate'),'runtime cliente precisa transportar a política e a UX precisa consumi-la dinamicamente');
const dynamicProductRegistry=read('supabase/migrations/20261004161000_dynamic_product_registry_v1_66.sql');
const categoryPauseFix=read('supabase/migrations/20261004162200_category_pause_catalog_fix_v1_66_1.sql');
const glpCategoryReservation=read('supabase/migrations/20261004162600_glp_category_reservation_v1_66_2.sql');
const dynamicProductTransactions=read('supabase/migrations/20261004163100_dynamic_product_transaction_fks_v1_66_4.sql');
const assistedOnboardingProductRegistry=read('supabase/migrations/20261004163700_assisted_onboarding_product_registry_v1_66_5.sql');
const productNameCatalogSync=read('supabase/migrations/20261004164200_product_name_catalog_sync_v1_66_6.sql');
const productRegistryFkIndexes=read('supabase/migrations/20261004164800_product_registry_fk_indexes_v1_66_8.sql');
const merchantOrdersRegistrySource=read('supabase/functions/merchant-orders/index.ts');
assert.ok(dynamicProductRegistry.includes('create table if not exists public.product_categories')&&dynamicProductRegistry.includes('alter table public.product_delivery_profiles'),'V1.66 precisa transformar perfis logísticos no registro canônico de categorias/produtos');
assert.ok(dynamicProductRegistry.includes("from generate_series(1,90)")&&dynamicProductRegistry.includes("'P'||g::text||'_CONTAINER'"),'registro precisa pré-cadastrar P1–P90 e vasilhames canônicos');
assert.ok(dynamicProductRegistry.includes('drop constraint if exists catalog_items_product_code_check')&&dynamicProductRegistry.includes('catalog_items_product_code_registry_fkey'),'catalog_items deve trocar allowlist fixa por FK ao registro');
assert.ok(dynamicProductRegistry.includes('admin_product_registry_action')&&dynamicProductRegistry.includes('GLP_PRODUCT_CANONICAL_POLICY'),'gestão administrativa deve existir sem permitir reclassificar GLP');
assert.ok(dynamicProductRegistry.includes('revoke all on table public.product_categories from public, anon, authenticated')&&dynamicProductRegistry.includes('revoke all on function public.admin_product_registry_action'),'registro e mutação administrativa devem permanecer server-only');
assert.ok(categoryPauseFix.includes('catalogItemsPaused')&&categoryPauseFix.includes('update public.catalog_items ci'),'pausar categoria precisa pausar SKUs ativos das revendas');
assert.ok(glpCategoryReservation.includes("p_category_key='glp'"),'categoria GLP deve ser exclusiva da família canônica');
for(const table of ['quote_items','order_items','order_requote_items']){
  assert.ok(dynamicProductTransactions.includes('alter table public.'+table)&&dynamicProductTransactions.includes(table+'_product_code_registry_fkey'),table+' precisa referenciar o registro canônico em vez de allowlist');
}
assert.ok(assistedOnboardingProductRegistry.includes('product_delivery_profiles')&&assistedOnboardingProductRegistry.includes('product_categories'),'onboarding assistido precisa validar o SKU no mesmo registro server-side');
assert.ok(assistedOnboardingProductRegistry.includes('v_product_profile.product_name'),'onboarding não pode confiar no nome de produto enviado pela UI');
assert.ok(assistedOnboardingProductRegistry.includes('public.is_glp_product_code(p_product_code)'),'gate ANP do onboarding deve depender da semântica canônica de GLP, não de prefixo solto');
assert.ok(!adminOpsSource.includes('["WATER20","CHARCOAL4","WOOD","ICE5"].includes(productCode)'),'admin-ops não pode manter allowlist residual no onboarding');
assert.ok(productNameCatalogSync.includes('product_name=p_product_name')&&productNameCatalogSync.includes('catalogItemsRenamed'),'renomear produto precisa sincronizar catálogos atuais sem tocar snapshots históricos');
for(const table of ['catalog_items','quote_items','order_items','order_requote_items']){
  assert.ok(productRegistryFkIndexes.includes('create index if not exists '+table+'_product_code_idx')&&productRegistryFkIndexes.includes('on public.'+table+'(product_code)'),table+' precisa indexar a FK product_code para joins e integridade eficientes');
}
assert.ok(merchantOrdersRegistrySource.includes('availableProducts')&&merchantOrdersRegistrySource.includes('.eq("delivery_class","household_general")'),'portal da revenda deve receber produtos gerais liberados sem carregar toda a família GLP no seletor');
assert.ok(marketStatusSource.includes('productDefinitions')&&marketStatusSource.includes('customer_visible'),'cliente deve receber apenas definições sanitizadas e visíveis de produtos configurados');
assert.ok(backend.includes('productDefinitions:Array.isArray')&&backend.includes('definitionByCode'),'runtime cliente precisa transportar metadados por código');
assert.ok(customer.includes('homeProductEntries')&&customer.includes('liveProductCodes.has(code)'),'vitrine live deve mostrar somente produtos realmente configurados');
assert.ok(!customer.includes('<span class="merchant-home-rate">7,5%</span>'),'home não pode congelar taxa comercial antiga');
assert.ok(adminOpsSource.includes('productRegistry')&&adminOpsSource.includes('admin_product_registry_action'),'admin API precisa projetar e alterar o registro por autoridade dedicada');
assert.ok(admin.includes('CATÁLOGO DA PLATAFORMA')&&admin.includes('adminCreateRegistryProduct')&&admin.includes('Produtos gerais podem ser criados sem novo deploy'),'painel admin precisa cadastrar categoria/produto sem SQL ou novo bundle');




const offerSource=read('supabase/functions/get-offers/index.ts');
const merchantOpsSource=read('supabase/functions/merchant-ops/index.ts');
const merchantOrdersSource=read('supabase/functions/merchant-orders/index.ts');
assert.ok(offerSource.includes('.gte("delivery_fee_confirmed_at", priceCutoff)'),'matching deve exigir taxa de entrega fresca');
assert.ok(offerSource.includes('merchant_billing_accounts')&&offerSource.includes('.eq("sales_hold",true)')&&offerSource.includes('financiallyHeld'),'matching deve excluir revendas em hold financeiro antes de montar ofertas');
assert.ok(offerSource.includes('.gte("price_confirmed_at", priceCutoff)'),'matching deve exigir preço fresco por SKU');
assert.ok(!offerSource.includes('.gte("price_confirmed_at", priceCutoff)\n      .gte("last_seen_at"'),'merchant global price clock não pode voltar a governar matching');
assert.ok(catalogRetryAuthority.includes('price_confirmed_at=v_now'),'edição de produto deve confirmar somente o SKU alterado dentro da autoridade transacional');
assert.ok(merchantConfigConcurrency.includes('delivery_fee_confirmed_at=v_now'),'edição logística deve confirmar a taxa separadamente dentro da autoridade transacional');
assert.ok(!merchantOpsSource.includes('.update({price_confirmed_at:now,last_seen_at:now})'),'SKU não pode renovar relógio global da revenda');
assert.ok(merchantOrdersSource.includes('priceConfirmedAt:item.price_confirmed_at'),'painel precisa receber freshness por SKU');
assert.ok(merchantOrdersSource.includes('deliveryFeeConfirmedAt:merchant.delivery_fee_confirmed_at'),'painel precisa receber freshness da taxa');
assert.ok(merchantOpsSource.includes('p_expected_updated_at:expectedUpdatedAt')&&catalogRetryAuthority.includes('v_catalog.updated_at is distinct from p_expected_updated_at'),'edição de catálogo existente precisa usar controle otimista pelo updated_at visto pela revenda');
assert.ok(merchantOpsSource.includes('.eq("status","active")')&&merchantOpsSource.includes('.eq("accepts_citywide",true)')&&merchantOpsSource.includes('.gte("delivery_fee_confirmed_at",feeCutoff)'),'ficar online precisa revalidar status ativo, area e taxa de entrega no UPDATE contra corrida entre abas');
const onlineAreaInvariant=read('supabase/migrations/20261006024500_online_delivery_area_invariant_v1_70_19.sql');
assert.ok(onlineAreaInvariant.includes('check (not online or accepts_citywide is true)'),'banco precisa proibir estado online sem cobertura aceita pelo matching atual');
assert.ok(merchantOpsSource.includes('CATALOG_VERSION_CONFLICT')&&merchantOpsSource.includes('merchant_catalog_action'),'conflito de catálogo precisa falhar 409 pela autoridade server-side');
assert.ok(catalogRetryAuthority.includes('from public.action_requests')&&catalogRetryAuthority.includes('v_action.completed_at is not null'),'ACK perdido de criação/edição de SKU precisa replayar resultado já commitado');
assert.ok(catalogRetryAuthority.includes('from public.catalog_items')&&catalogRetryAuthority.includes('for update'),'duas abas precisam serializar alteração do mesmo SKU');
assert.ok(catalogRetryAuthority.includes('revoke all on function public.merchant_catalog_action')&&catalogRetryAuthority.includes('from public, anon, authenticated'),'autoridade de catálogo não pode ser executável pelo browser');
assert.ok(merchantMutations.includes('if(current?.updatedAt)body.expectedUpdatedAt=String(current.updatedAt)'),'portal da revenda precisa enviar a versão do SKU que está editando');
assert.ok(merchantMutations.includes("const idempotencyKey=liveIdempotency('merchant-catalog')")&&merchantMutations.includes("merchantInvoke('merchant-ops',body,{idempotencyKey})"),'criação/edição de SKU precisa reutilizar a mesma chave após timeout/ACK perdido');
assert.ok(merchantMutations.includes("['CATALOG_VERSION_CONFLICT','CATALOG_VERSION_REQUIRED']")&&merchantMutations.includes('await merchantRefresh({silent:true})'),'conflito de estoque/preço precisa recarregar o estado real antes de nova tentativa');
assert.ok(merchantOrdersSource.includes('configUpdatedAt:merchant.updated_at'),'snapshot da revenda precisa expor a versão canônica da configuração');
assert.ok(merchantOpsSource.includes('requestFingerprint')&&merchantOpsSource.includes('Idempotency-Key')&&merchantOpsSource.includes('merchant_config_action'),'configuração da revenda precisa usar fingerprint e RPC idempotente');
assert.ok(merchantOpsSource.includes('CONFIG_VERSION_CONFLICT')&&merchantOpsSource.includes('CONFIG_VERSION_REQUIRED'),'Edge deve expor conflito de configuração sem erro genérico');
assert.ok(merchantOrdersSource.includes('merchant_billing_accounts')&&merchantOrdersSource.includes('merchant_daily_statements')&&merchantOrdersSource.includes('merchant_billing_plans'),'portal da revenda precisa receber posição financeira server-side, sem acesso direto às tabelas');
assert.ok(merchantOrdersSource.includes('["owner","manager"].includes(selected.member_role)')&&merchantOrdersSource.includes('openStatements'),'detalhes de cobrança devem ficar limitados a owner/manager');
assert.ok(merchantOpsSource.includes('merchant_financial_sales_allowed')&&merchantOpsSource.includes('MERCHANT_FINANCIAL_SALES_HOLD'),'revenda em hold financeiro não pode voltar online');
assert.ok(backend.includes('merchantRuntime.billing=data.billing??null')&&backend.includes('merchantRuntime.billing=null'),'runtime precisa carregar e limpar estado financeiro da revenda');
assert.ok(merchant.includes('function merchantBillingLiveView(rt)')&&merchant.includes('Taxas e fechamento diário')&&merchant.includes('Pix com conciliação automática.')&&merchant.includes('crédito ou quitação só acontecem após a confirmação financeira'),'painel da revenda precisa explicar taxa, D+1, saldo, hold, Pix e ausência de auto-crédito');
assert.ok(merchant.includes("const financialHold=billing?.account?.salesHold===true")&&merchant.includes("commercialReady&&!financialHold"),'hold financeiro precisa desabilitar novas vendas também na experiência da revenda');
assert.ok(backend.includes("liveIdempotency('merchant-config')")&&backend.includes('expectedUpdatedAt'),'frontend precisa reutilizar chave idempotente e versão da configuração no retry');
assert.ok(merchantConfigConcurrency.includes('from public.action_requests')&&merchantConfigConcurrency.includes('for update'),'autoridade de configuração precisa serializar replay idempotente');
assert.ok(merchantConfigConcurrency.includes('from public.merchants')&&merchantConfigConcurrency.includes('for update'),'autoridade de configuração precisa serializar duas abas pela linha da revenda');
assert.ok(merchantConfigConcurrency.includes('v_merchant.updated_at is distinct from p_expected_updated_at'),'gravação stale deve falhar antes de sobrescrever configuração nova');
assert.ok(merchantConfigConcurrency.includes("'merchant-config:'||p_action")&&merchantConfigConcurrency.includes('v_action.completed_at is not null'),'ACK perdido deve retornar o resultado já commitado');
assert.ok(merchantConfigConcurrency.includes('revoke all on function public.merchant_config_action')&&merchantConfigConcurrency.includes('from public, anon, authenticated'),'autoridade de configuração não pode ser executável pelo browser');
assert.ok(merchant.includes('merchantLiveSaveProduct'),'painel live precisa editar/reconfirmar múltiplos SKUs');
assert.ok(merchant.includes('Cada SKU possui sua própria confirmação de preço'),'UI precisa explicar freshness independente');
assert.ok(backend.includes('return result;'),'runtime da revenda precisa devolver o resultado real da ação');
assert.ok(backend.includes('function retryAmbiguousOnce(operation)'),'runtime precisa centralizar retry de falhas de transporte ambíguas');
assert.ok(backend.includes('lastPollAt:0'),'polling da revenda precisa manter relógio próprio');
assert.ok(backend.includes("merchantRuntime.merchant?.online===true||activeOrders"),'polling da revenda precisa distinguir operação urgente de painel ocioso');
assert.ok(backend.includes('merchantPollingIntervalMs(merchantRuntime.orders,merchantRuntime.merchant?.online===true)')&&backend.includes("'OFFERED_TO_MERCHANT'))return 5000")&&backend.includes('return online===true?15000:60000;'),'revenda com aceite pendente mantém 5s; outras situações usam intervalo adaptativo');
assert.ok(backend.includes('if(merchantRuntime.merchant?.online===true||activeOrders)await merchantHeartbeat()'),'heartbeat não deve rodar em painel offline ocioso');
assert.ok(backend.includes("MERCHANT_PILOT_INVITE_STORAGE='tamao-pilot-invite-v1'")&&backend.includes('MERCHANT_PILOT_INVITE_TTL_MS'),'convite piloto deve sair da URL e permanecer apenas em armazenamento transitório com expiração');
assert.ok(backend.includes('merchantPilotInviteFromUrl')&&backend.includes("history.replaceState(null,'',url.pathname+url.search+url.hash)"),'token piloto legado em query/hash deve ser capturado e removido imediatamente da barra de endereço');
assert.ok(backend.includes("const hashToken=String(hashParams.get('pilot')")&&backend.includes("const queryToken=String(url.searchParams.get('pilot')"),'migração deve aceitar link novo em fragmento e link legado em query sem perder o parceiro');
assert.ok(!backend.includes("redirect.searchParams.set('pilot'"),'magic link da revenda jamais pode propagar o segredo do convite em query string');
assert.ok(backend.includes("merchantPilotInviteToken();\n  redirect.hash=''"),'magic link da revenda deve persistir o convite fora da URL e reservar o fragmento para a sessão Supabase');
assert.ok(backend.includes('clearMerchantPilotInviteToken();')&&backend.includes("raw.includes('PILOT_INVITE_EXPIRED')"),'claim concluído ou convite terminal inválido deve apagar o segredo transitório');
assert.ok(!growth.includes("new URLSearchParams(location.search).get('pilot')"),'UI de parceria não pode reler token piloto da query string');
assert.ok(growth.includes('globalThis.merchantPilotInviteToken?.()')&&growth.includes('globalThis.clearMerchantPilotInviteToken?.()'),'UI deve consumir a autoridade sanitizada de convite do runtime');
const customerDecision=read('js/customer-order-action.js');
assert.ok(backend.includes("liveCustomerScript('customer-order-action')")&&
  customerDecision.includes("const idempotencyKey=liveIdempotency('customer-action')")&&
  customerDecision.includes("()=>liveInvoke('customer-action'")&&
  customerDecision.includes('},{idempotencyKey}));'),
  'ação do cliente precisa reutilizar a mesma chave idempotente no retry, inclusive no módulo adiado');
assert.ok(backend.includes("idempotencyKey=liveIdempotency('merchant-action')")&&backend.includes("()=>merchantInvoke('merchant-action'"),'ação operacional da revenda precisa reutilizar a mesma chave idempotente no retry');
assert.ok(backend.includes("idempotencyKey=liveIdempotency('complete-delivery')")&&backend.includes('merchantScopedOrderMutation(scope,'),'conclusão de entrega precisa fixar a chave antes do retry');
assert.ok(admin.includes("const idempotencyKey=adminIdempotency('admin-'+action)")&&admin.includes('globalThis.retryAmbiguousOnce'),'mutações administrativas precisam reaproveitar a mesma chave no retry');
assert.ok(backend.includes("response=await merchantInvoke('submit-merchant-application',payload,")&&
  backend.includes('{expectedUserId:actor,expectedEpoch:epoch}')&&
  backend.includes('const list=await merchantLoadOwnApplications()')&&
  backend.includes('reconciledAfterNetworkError:true')&&
  !backend.includes("retryAmbiguousOnce(()=>merchantInvoke('submit-merchant-application'"),
  'cadastro de parceiro recupera ACK perdido só por leitura autenticada, sem duplicar POST nem inventar solicitação');
assert.ok(merchantMutations.includes("retryAmbiguousOnce(()=>merchantInvoke('merchant-ops',{")&&merchantMutations.includes("action:'set-online',online:desired"),'toggle online deve repetir uma vez falha de transporte ambígua');
assert.ok(merchant.includes('result?.autoRescued'),'UI da revenda precisa distinguir aceite real de rescue automático');
assert.ok(merchant.includes('stock_changed_before_accept'),'UI deve explicar corrida de estoque sem falso aceite');

assert.ok(offerSource.includes('filter_delivery_compatible_merchants'),'matching live deve filtrar revendas por compatibilidade logística');
assert.ok(offerSource.includes('deliveryCompatibilityBlocked:true'),'matching deve distinguir bloqueio logístico de indisponibilidade comum');
assert.ok(offerSource.includes('merchant_offer_load'),'matching deve considerar carga operacional recente sem expor isso ao cliente');
assert.ok(!offerSource.includes('.limit(40)'),'matching não pode eliminar revendas arbitrariamente antes de calcular elegibilidade e ranking');
const pricingPolicy=read('supabase/functions/_shared/pricing-policy.js');
const authorizedPricingMigration=read('supabase/migrations/20261002214500_authorized_price_ranges.sql');
const jrCommercialRange=read('supabase/migrations/20261002235614_jr_confirmed_commercial_price_range.sql');
const authorizedPricingFreshness=read('supabase/migrations/20261002215500_authorized_price_range_quote_freshness_fix.sql');
assert.ok(offerSource.includes('effectiveUnitPrice')&&offerSource.includes('pricing_mode')&&offerSource.includes('pricing_strategy'),'matching deve calcular preço efetivo a partir da política autorizada');
assert.ok(pricingPolicy.includes("pricingStrategy==='volume'")&&pricingPolicy.includes("pricingStrategy==='margin'"),'autoridade de preço deve distinguir volume/equilibrado/margem');
assert.ok(pricingPolicy.includes('activeOrders')&&pricingPolicy.includes('availableStock')&&pricingPolicy.includes('recentOrders7d'),'preço automático deve usar sinais da própria operação');
assert.ok(!pricingPolicy.includes('competitor')&&!pricingPolicy.includes('cheapest')&&!pricingPolicy.includes('otherMerchant'),'política de preço de uma revenda não pode depender do preço de concorrentes');
assert.ok(authorizedPricingMigration.includes("pricing_mode in ('fixed','range')"),'banco deve restringir modos de preço');
assert.ok(jrCommercialRange.includes('min_delivered_price_cents=11590')&&jrCommercialRange.includes('preferred_delivered_price_cents=12000')&&jrCommercialRange.includes('max_delivered_price_cents=12500'),'staging JR deve registrar a faixa comercial 115,90/120/125');
assert.ok(jrCommercialRange.includes("price_status='confirmed'")&&jrCommercialRange.includes("pricing_mode='range'"),'faixa JR deve estar confirmada em staging sem virar merchant real');
assert.ok(authorizedPricingMigration.includes("pricing_strategy in ('volume','balanced','margin')"),'banco deve restringir estratégias de preço');
assert.ok(authorizedPricingMigration.includes('r.unit_price_cents between ci.min_price_cents and ci.max_price_cents'),'quote RPC deve validar faixa autorizada');
assert.ok(authorizedPricingFreshness.includes('ci.price_confirmed_at is not null')&&authorizedPricingFreshness.includes("clock_timestamp()-interval '24 hours'"),'quote ranged não pode perder freshness por SKU');
assert.ok(authorizedPricingFreshness.includes('for share of ci'),'quote ranged precisa manter lock dos SKUs durante o snapshot');
assert.ok(authorizedPricingFreshness.includes('delivery_fee_confirmed_at'),'quote ranged precisa preservar confirmação de taxa de entrega');
assert.ok(merchant.includes('Faixa automática')&&merchant.includes('Mínimo autorizado')&&merchant.includes('Máximo autorizado'),'painel da revenda deve permitir configurar a faixa');
assert.ok(merchant.includes('O preço de concorrentes não define o seu valor.'),'painel deve explicar independência de preços concorrentes');
const moneySafetyMigration=read('supabase/migrations/20261002202113_int4_cart_money_safety.sql').toLowerCase();
assert.ok(moneySafetyMigration.includes('price_cents between 1 and 1000000'),'catálogo precisa limitar preço unitário ao teto int4 seguro');
assert.ok(moneySafetyMigration.includes('unit_price_cents between 1 and 1000000'),'snapshots de cotação/pedido precisam preservar o mesmo teto monetário');
const aggregateMoneyIntegrity=read('supabase/migrations/20261007013000_order_money_integrity_v1_70_34.sql');
assert.ok(aggregateMoneyIntegrity.includes('delivery_fee_cents_snapshot')&&aggregateMoneyIntegrity.includes('QUOTE_TOTAL_INTEGRITY_MISMATCH')&&aggregateMoneyIntegrity.includes('ORDER_TOTAL_INTEGRITY_MISMATCH'),'quote e pedido precisam provar soma de linhas + entrega no banco');
assert.ok(aggregateMoneyIntegrity.includes('create constraint trigger quote_money_integrity_header_guard')&&aggregateMoneyIntegrity.includes('create constraint trigger order_money_integrity_item_guard'),'integridade agregada precisa ser diferida e cobrir cabeçalho e itens');
assert.ok(aggregateMoneyIntegrity.includes('delivery_fee_cents_snapshot=v_candidate_fee')&&aggregateMoneyIntegrity.includes('delivery_fee_cents_snapshot=v_order.proposed_delivery_fee_cents'),'rescue e requote precisam atualizar o snapshot da taxa junto com o total');
assert.ok(read('supabase/functions/merchant-ops/index.ts').includes('{min:1,max:1000000}'),'API de catálogo deve rejeitar preço acima do teto seguro antes do banco');
assert.ok(merchant.includes('max="10000"')&&merchant.includes('price>10000'),'UI da revenda deve refletir e validar o teto seguro de R$ 10 mil por unidade');
assert.ok(offerSource.includes('marketMode:candidates.length===1?"single_supplier":"marketplace"'),'Edge deve declarar explicitamente fornecedor único vs marketplace');
assert.ok(offerSource.includes('distributionPolicy:candidates.length===1?"single_supplier":"quality_first_balanced"'),'resposta deve declarar política de distribuição aplicada');
const offerRanking=read('supabase/functions/_shared/offer-ranking.js');
assert.ok(offerRanking.includes("label:'available'"),'ranking com um fornecedor deve gerar somente opção disponível');
assert.ok(offerRanking.includes('bestBase+0.10'),'balanceamento só pode operar dentro de faixa de qualidade próxima');
assert.ok(offerRanking.includes('priceMeaningfulDelta')&&offerRanking.includes('etaMeaningfulDelta'),'ranking não pode transformar diferença mínima entre dois parceiros em extremos artificiais');
assert.ok(read('supabase/functions/merchant-action/index.ts').includes('DELIVERY_INCOMPATIBLE'),'revenda deve receber conflito logístico sem erro genérico');
assert.ok(read('supabase/functions/customer-action/index.ts').includes('DELIVERY_INCOMPATIBLE'),'cliente deve receber conflito logístico sem erro genérico');
assert.ok(read('supabase/functions/customer-action/index.ts').includes('cancel-before-dispatch'),'Edge cliente precisa expor cancelamento antes da saída');
assert.ok(read('supabase/functions/customer-action/index.ts').includes('TOO_LATE_TO_CANCEL'),'Edge cliente precisa traduzir corrida perdida para o despacho');
assert.ok(read('supabase/functions/customer-action/index.ts').includes('STOCK_RESTORE_FAILED'),'Edge cliente precisa falhar fechado se a recomposição do estoque falhar');
assert.ok(customer.includes('Cancelar antes da saída'),'acompanhamento precisa oferecer cancelamento apenas antes do despacho');
assert.ok(customer.includes('cancelBeforeDispatch'),'UI precisa usar ação específica de cancelamento pré-saída');
assert.ok(backend.includes('deliveryCompatibilityBlocked'),'runtime cliente precisa transportar o motivo de bloqueio');
assert.ok(customer.includes('combinação de itens'),'UI cliente deve explicar alternativa de entrega separada em linguagem humana');
assert.ok(adminOpsSource.includes('merchant_delivery_capabilities'),'resumo admin precisa expor capabilities logísticas');
assert.ok(adminOpsSource.includes('admin_delivery_capability_action'),'Edge admin deve usar autoridade idempotente de capability');
assert.ok(admin.includes('Capacidade logística verificada para cesta mista com GLP'),'painel admin precisa mostrar capability GLP mista');
assert.ok(adminOpsSource.includes('referral_reward_reviews'),'resumo admin precisa carregar fila de risco de indicação');
assert.ok(adminOpsSource.includes('admin_referral_review_action'),'review de referral deve usar autoridade idempotente dedicada');
assert.ok(admin.includes('Revisão de indicações'),'painel admin precisa mostrar fila de indicações suspeitas');
assert.ok(admin.includes('adminReviewReferral'),'painel admin precisa permitir decisão auditada sobre referral');
assert.ok(adminOpsSource.includes('financial_state'),'resumo admin de referral precisa carregar estado financeiro do pedido');
assert.ok(admin.includes('Pedido financeiramente revertido.'),'painel admin deve sinalizar referral já revertido');
assert.ok(admin.includes("x.financialState!=='reversed'"),'fila pendente não pode oferecer ação financeira em reward revertido');
assert.ok(adminOpsSource.includes('REFERRAL_REWARD_ALREADY_REVERSED'),'Edge admin deve traduzir aprovação tardia de reward revertido');
assert.ok(adminOpsSource.includes('reward_processing_failures'),'admin deve carregar dívida operacional de rewards');
assert.ok(adminOpsSource.includes('admin_reward_retry_action'),'retry de reward deve usar autoridade idempotente');
assert.ok(admin.includes('Fila de benefícios'),'painel admin precisa mostrar dívida de reward');
assert.ok(admin.includes('DEAD LETTER'),'painel admin precisa distinguir retry interrompido');
assert.ok(admin.includes('adminRetryReward'),'painel admin precisa permitir recuperação auditada');
assert.ok(adminOpsSource.includes('settlement_accounting_failures'),'admin precisa carregar dívida contábil de settlement');
assert.ok(adminOpsSource.includes('admin_settlement_accounting_retry_action'),'retry contábil deve usar autoridade idempotente');
assert.ok(!adminOpsSource.includes('cashback_reimbursement:["paid","offset"]'),'Edge admin não pode permitir offset sem autoridade de netting');
assert.ok(!admin.includes('>Compensado</button>'),'UI admin não pode oferecer compensação opaca de cashback');
assert.ok(admin.includes('Fila contábil de settlement'),'painel admin precisa exibir falhas contábeis');
assert.ok(admin.includes('adminRetryAccounting'),'painel admin precisa permitir retry contábil auditado');
assert.ok(adminOpsSource.includes('platform_admins'),'resumo admin precisa listar continuidade administrativa');
assert.ok(adminOpsSource.includes('admin_platform_admin_access_action'),'gestão de admin deve usar autoridade RBAC idempotente dedicada');
assert.ok(adminOpsSource.includes('LAST_ADMIN_CANNOT_BE_REMOVED')&&adminOpsSource.includes('LAST_SUPERADMIN_CANNOT_BE_REMOVED'),'Edge deve traduzir proteção do último admin e do último Superadmin');
assert.ok(admin.includes('Administradores da plataforma'),'painel admin precisa mostrar administradores');
assert.ok(admin.includes('adminSetPlatformAdmin'),'painel admin precisa permitir gestão protegida de admins');
assert.ok(admin.includes('admin-new-user-email')&&!admin.includes('admin-new-user-id'),'continuidade administrativa não pode exigir UUID cru descoberto fora do painel');
assert.ok(adminOpsSource.includes('admin.auth.admin.listUsers')&&adminOpsSource.includes('INVALID_ADMIN_EMAIL')&&adminOpsSource.includes('ADMIN_USER_NOT_FOUND'),'Edge admin precisa resolver novo administrador por e-mail somente entre contas permanentes existentes');





assert.ok(!adminOpsSource.includes('const PROD_ORIGIN="https://carloskk07.github.io"'),'Edge admin não pode confiar no origin compartilhado do GitHub Pages');



const getOrderSource=read('supabase/functions/get-order/index.ts');
assert.ok(getOrderSource.includes('membership.member_role==="driver"')&&getOrderSource.includes('order.assigned_delivery_user_id===user.id'),'driver só pode ler pedido individual quando for o responsável atribuído');
assert.ok(backend.includes('merchantAssignDeliveryLive')&&backend.includes("merchantRuntime.merchant.memberRole==='driver'"),'runtime precisa suportar atribuição e impedir heartbeat comercial do motorista');
assert.ok(merchant.includes('merchantDriverLivePage')&&merchant.includes('Minhas entregas')&&merchant.includes('merchantOrderListEvidence(rt)')&&merchant.includes('merchantOrderListRecovery(rt)')&&merchant.includes('merchantLiveAssignDelivery'),'UI precisa ter workspace mínimo do motorista e controle de atribuição');
assert.ok(customer.includes('Responsável pela entrega definido.')&&!customer.includes('assignedDeliveryUserId'),'cliente deve ver responsabilidade operacional sem receber identidade do membro');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('catalog:[]')&&read('supabase/functions/merchant-orders/index.ts').includes('deliveryTeam:[]'),'driver não pode receber catálogo nem equipe completa');
assert.ok(read('supabase/functions/merchant-orders/index.ts').includes('claim_merchant_team_invites'),'primeiro login precisa reivindicar convite de equipe antes de decidir NO_MERCHANT_ACCESS');
assert.ok(backend.includes('merchantTeamInviteLive')&&backend.includes('merchantTeamRevokeMemberLive')&&backend.includes('merchantTeamRevokeInviteLive'),'runtime precisa governar convites e revogações pela Edge Function');
assert.ok(merchant.includes('merchantTeamPage')&&merchant.includes('Sem senha compartilhada.')&&merchant.includes('merchantOpenTeam'),'painel precisa expor gestão de equipe sem credencial compartilhada');
assert.ok(bootstrap.includes("'merchant-team':merchantTeamPage")&&bootstrap.includes("'merchant-team'"),'router merchant precisa reconhecer workspace de equipe');
assert.ok(core.includes("memberRole==='driver'")&&core.includes("['merchant','🚚','Entregas','go']"),'motorista não deve receber atalhos de catálogo/equipe na navegação');

assert.ok(getOrderSource.includes('deliveryDetailsVisible=role==="customer"||order.status!=="OFFERED_TO_MERCHANT"'),'pedido individual deve esconder detalhes de entrega da revenda antes do aceite');
assert.ok(getOrderSource.includes('if(!role)return json({error:"ORDER_NOT_FOUND"')&&!getOrderSource.includes('if(!role)return json({error:"ACCESS_DENIED"'),'get-order não pode confirmar a existência de pedido para usuário sem ownership/membership');
assert.ok(getOrderSource.includes('financialReversalReason:role==="customer"&&order.financial_reversal_reason?"Reversão financeira confirmada pela administração.":null')&&!getOrderSource.includes('financialReversalReason:role==="customer"?order.financial_reversal_reason:null'),'motivo financeiro administrativo bruto não pode ser projetado ao cliente');
assert.ok(merchantOrdersSource.includes('customerPhone:o.status==="OFFERED_TO_MERCHANT"?null:o.customer_phone_digits'),'feed da revenda deve ocultar telefone antes do aceite');
assert.ok(merchant.includes('Dados para entrega')&&merchant.includes('href="tel:'),'painel operacional deve exibir contato acionável somente quando projetado pelo backend');
assert.ok(getOrderSource.includes('delivery_pii_redacted_at')&&getOrderSource.includes('deliveryDataRedacted'),'projeção do pedido precisa informar minimização de dados sem expor política interna');
assert.ok(customer.includes('Dados operacionais de entrega removidos.')&&customer.includes('O histórico e os valores continuam disponíveis; dados pessoais de entrega foram removidos.'),'cliente precisa entender o que foi removido e o que foi preservado');
assert.ok(core.includes("postalCode:''")&&core.includes("merged.postalCode=String(raw.postalCode||'').replace(/\\D/g,'').slice(0,8)"),'estado do cliente precisa persistir CEP normalizado');
assert.ok(customer.includes('O servidor confirma rua, bairro e atendimento para o CEP informado.')&&customer.includes("Informe um CEP válido com 8 dígitos"),'checkout precisa coletar CEP e explicar validação server-side do endereço');
assert.ok(backend.includes('postalCode:postalCodeSnapshot')&&backend.includes('postalValidated=data?.postalValidated===true'),'runtime deve vincular a consulta ao snapshot do CEP');
const postalResolver=read('supabase/functions/_shared/postal-code.js');
assert.ok(postalResolver.includes('brasilapi.com.br/api/cep/v1/')&&postalResolver.includes('viacep.com.br/ws/'),'CEP deve ter provedor primário e fallback explícito');
assert.ok(postalResolver.includes('POSTAL_CODE_VALIDATION_UNAVAILABLE')&&postalResolver.includes('POSTAL_CODE_OUTSIDE_SERVICE_AREA'),'validação de CEP deve falhar fechada em indisponibilidade ou município fora da área');
assert.ok(read('supabase/functions/get-offers/index.ts').includes('validateServicePostalCode')&&read('supabase/functions/get-offers/index.ts').includes('create_quote_snapshot_v3'),'matching precisa resolver rua por CEP e criar quote canônica');
assert.ok(read('supabase/functions/create-order/index.ts').includes('create_order_from_quote_v8')&&read('supabase/migrations/20261003114500_launch_readiness_v1_46.sql').includes('return public.create_order_from_quote_v7'),'pedido real precisa herdar CEP e número da quote canônica através da cadeia V8→V7');
assert.ok(getOrderSource.includes('postalCode:deliveryDetailsVisible?order.postal_code:null'),'CEP deve seguir a mesma fronteira de privacidade dos detalhes de entrega');
assert.ok(merchantOrdersSource.includes('postalCode:o.status==="OFFERED_TO_MERCHANT"?null:o.postal_code'),'feed da revenda não pode expor CEP antes do aceite');
assert.ok(core.includes("addressNumber:''")&&core.includes("merged.addressNumber=String(raw.addressNumber||'').trim().toUpperCase()"),'estado do cliente precisa separar número do endereço canônico');
assert.ok(backend.includes('addressNumber:addressNumberSnapshot')&&!backend.includes('address:addressSnapshot'),'consulta real não pode confiar em rua digitada pelo browser');
assert.ok(customer.includes('A rua não é digitada manualmente: ela vem do CEP validado.')&&customer.includes('deliveryAddressDraftChanged()'),'UI real deve usar CEP + número e invalidar ofertas após edição');
assert.ok(postalResolver.includes('normalizeAddressNumber')&&postalResolver.includes('canonicalAddress'),'resolvedor precisa governar número e endereço canônico');
assert.ok(postalResolver.includes('street:street||null')&&postalResolver.includes('neighborhood'),'provedores de CEP precisam enriquecer logradouro e bairro');
assert.ok(postalResolver.includes('POSTAL_CODE_NOT_STREET_LEVEL'),'CEP genérico sem logradouro deve falhar fechado');
assert.ok(read('supabase/migrations/20261003054000_canonical_address_v1_43.sql').includes('create_quote_snapshot_v3'),'quote V3 deve construir endereço no banco');
assert.ok(read('supabase/migrations/20261003054500_canonical_address_guard_v1_43_1.sql').includes('require_order_canonical_address'),'pedido precisa de gate deferido de CEP + número');
assert.ok(getOrderSource.includes('financial_state'),'projeção do pedido precisa expor estado financeiro seguro');
assert.ok(customer.includes('Liquidação financeira revertida'),'cliente precisa ver quando benefícios de pedido entregue foram revertidos');
assert.ok(read('supabase/functions/customer-summary/index.ts').includes('reversedOrders'),'resumo do cliente precisa conhecer settlements revertidos');





const functionRoot=path.join(root,'supabase/functions');
for(const entry of fs.readdirSync(functionRoot,{withFileTypes:true})){
  if(!entry.isDirectory()||entry.name==='_shared')continue;
  const file=path.join(functionRoot,entry.name,'index.ts');
  if(!fs.existsSync(file))continue;
  let source=fs.readFileSync(file,'utf8');
  assert.ok(source.includes('jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts'),entry.name+' precisa fixar functions-js');
  assert.ok(source.includes('npm:@supabase/supabase-js@2.117.2'),entry.name+' precisa fixar supabase-js');
  if(entry.name==='capture-prelaunch-lead'){
    assert.ok(source.includes('raw.length>16000'),entry.name+' precisa limitar JSON');
    assert.ok(source.includes('capture_prelaunch_lead_idempotent'),entry.name+' precisa usar autoridade transacional de retry');
    assert.ok(leadRetryOrdering.includes('consume_prelaunch_lead_quota'),entry.name+' precisa manter quota dentro da autoridade server-side');
    assert.ok(source.includes('ALLOWED_ORIGINS')&&source.includes('originAllowed'),entry.name+' precisa restringir origem explicitamente');
    assert.ok(source.includes('body.website'),entry.name+' precisa manter honeypot');
  }else if(entry.name==='submit-public-request'){
    assert.ok(source.includes('raw.length>16000'),entry.name+' precisa limitar JSON');
    assert.ok(source.includes('consume_prelaunch_lead_quota'),entry.name+' precisa aplicar quota server-side');
    assert.ok(source.includes('ALLOWED_ORIGINS')&&source.includes('originAllowed'),entry.name+' precisa restringir origem explicitamente');
    assert.ok(source.includes('body.website'),entry.name+' precisa manter honeypot');
  }else if(entry.name==='capture-marketing-event'){
    assert.ok(source.includes('raw.length>6000'),entry.name+' precisa limitar JSON com teto reduzido');
    assert.ok(source.includes('consume_prelaunch_lead_quota'),entry.name+' precisa aplicar quota server-side');
    assert.ok(source.includes('ALLOWED_ORIGINS')&&source.includes('originAllowed'),entry.name+' precisa restringir origem explicitamente');
    assert.ok(source.includes('EVENT_TYPES')&&source.includes('AUDIENCES'),entry.name+' precisa manter allowlists de evento e público');
    assert.ok(source.includes('record_prelaunch_marketing_event'),entry.name+' precisa gravar somente pelo RPC agregado');
  }else if(entry.name==='billing-payment-webhook'){
    assert.ok(source.includes('MAX_BODY_BYTES=16384')&&source.includes('TextEncoder().encode(rawBody).byteLength>MAX_BODY_BYTES'),entry.name+' precisa limitar o corpo bruto antes do parse');
    assert.ok(source.includes('x-tamao-signature')&&source.includes('hmacSha256Hex')&&source.includes('constantTimeEqualHex'),entry.name+' precisa autenticar o payload bruto por HMAC');
    assert.ok(source.includes('MAX_SKEW_SECONDS=300')&&source.includes('STALE_WEBHOOK'),entry.name+' precisa bloquear replay temporal');
    assert.ok(source.includes('ingest_merchant_billing_payment_event'),entry.name+' precisa usar autoridade transacional server-only');
  }else if(entry.name==='billing-payment-webhook-woovi'){
    assert.ok(source.includes('MAX_BODY_BYTES=65536')&&source.includes('TextEncoder().encode(rawBody).byteLength>MAX_BODY_BYTES'),entry.name+' precisa limitar o corpo bruto antes do parse');
    assert.ok(source.includes('x-webhook-signature')&&source.includes('verifyWooviSignature(rawBody,signature)')&&source.includes('RSASSA-PKCS1-v1_5'),entry.name+' precisa autenticar o payload bruto com RSA-SHA256');
    assert.ok(source.includes('WOOVI_WEBHOOK_AUTHORIZATION')&&source.includes('constantTimeEqual(authorization,expectedAuthorization)'),entry.name+' precisa exigir token privado do webhook');
    assert.ok(source.includes('WOOVI_COMPANY_ID')&&source.includes('WOOVI_COMPANY_MISMATCH'),entry.name+' precisa vincular a entrega à empresa configurada');
    assert.ok(source.includes('OPENPIX:TRANSACTION_RECEIVED')&&source.includes('ingest_merchant_billing_payment_event'),entry.name+' precisa aceitar apenas Pix recebido e delegar ao matcher server-only');
  }else if(entry.name==='ads-payment-webhook-mercadopago'){
    assert.ok(source.includes('req.method!=="POST"')&&source.includes('MAX_BODY=16384')
      &&source.includes('new TextEncoder().encode(raw).byteLength>MAX_BODY'),
      entry.name+' precisa limitar método, JSON e bytes do webhook');
    assert.ok(source.includes('independentAdsCredentialConfig')&&source.includes('config.webhookConfigured')
      &&source.includes('config.signedWebhookConfigured')
      &&source.includes('recentTimestamp(ts)')&&
      source.includes('verifyMercadoPagoWebhook(req,signatureSecret,paymentId)'),
      entry.name+' exige conexão da plataforma habilitada, segredo de assinatura, HMAC e janela temporal');
    assert.ok(source.includes('mercadoPagoFetch("/v1/payments/"+paymentId')
      &&source.includes('collectorId!==sellerId')
      &&source.includes('amount<1000||amount>5000000')
      &&!source.includes('auth.getUser'),
      entry.name+' exige consulta do pagamento e identidade da conta TAMÃO sem usar admin de usuário');
    assert.ok(source.includes('client.rpc("ads_mp_inbox_record_v1_316"')
      &&!source.includes('admin_ads_psp_action_v1_314')
      &&!source.includes('checkout/preferences'),
      entry.name+' apenas registra eventos privados, nunca confirma pagamento ou cria cobrança');
  }else if(entry.name==='billing-payment-webhook-mercadopago'){
    source=readMercadoPagoWebhookSource();
    assert.ok(source.includes('MAX_BODY_BYTES=65536')&&source.includes('TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES'),entry.name+' precisa limitar o corpo bruto antes do parse');
    assert.ok(source.includes('verifyMercadoPagoWebhook(req,webhookSecret,dataId)')&&source.includes('INVALID_MERCADOPAGO_SIGNATURE'),entry.name+' precisa autenticar o ingresso por HMAC antes do roteamento financeiro');
    assert.ok(source.includes('merchant_sale_payment_attempts')&&source.includes('handlePlatformBillingOrder')&&source.includes('handleMerchantSaleOrder'),entry.name+' precisa rotear venda da revenda e cobrança do TAMÃO por vínculo exato');
    assert.ok(source.includes('WEBHOOK_PROBE_RE')&&source.includes('handleWebhookProbe')&&source.includes('consume_payment_webhook_probe'),entry.name+' precisa reconhecer prova assinada reservada sem consulta financeira');
    assert.ok(source.indexOf('verifyMercadoPagoWebhook(req,webhookSecret,dataId)')<source.indexOf('WEBHOOK_PROBE_RE.test(dataId)'),entry.name+' precisa validar HMAC antes de consumir prova remota');
  }else if(entry.name==='merchant-payment-oauth-callback'){
    assert.ok(source.includes('req.method!=="GET"')&&source.includes('consume_merchant_payment_oauth_state'),entry.name+' precisa ser callback GET com state de uso único');
    assert.ok(source.includes('decryptPaymentSecret')&&source.includes('code_verifier')&&source.includes('verifyMercadoPagoSellerToken')&&source.includes('verifyPagBankSellerToken'),entry.name+' precisa provar state/PKCE quando aplicável e identidade da conta antes de persistir tokens');
  }else if(entry.name==='expansion-worker'){
    assert.ok(source.includes('req.method!=="POST"')&&source.includes('readJsonBody(req,{maxBytes:4096})'),'expansion-worker precisa limitar método/corpo');
    assert.ok(source.includes('tamao-expansion-worker')&&source.includes('RSASSA-PKCS1-v1_5')&&source.includes('crypto.subtle.verify'),'expansion-worker exige GitHub OIDC assinado');
    assert.ok(source.includes('repository_id')&&source.includes('repository_owner_id')&&source.includes('workflow_ref'),'expansion-worker precisa validar repositório e workflow');
    assert.ok(source.includes('githubMainSha()')&&source.includes('queue_ready_city_notifications'),'expansion-worker precisa vincular execução ao main e fila consentida');
    assert.ok(source.includes('automaticallySent:0')&&!source.includes('admin_operation_mode_action'),'expansion-worker não envia mensagens nem ativa cidades por conta própria');
  }else if(entry.name==='merchant-push-vapid-setup'){
    assert.ok(source.includes('merchant_push_bootstrap_authorize')
      &&source.includes('merchant_push_install_vapid')
      &&source.includes('crypto.subtle.generateKey')
      &&source.includes('req.headers.has("Authorization")'),
      'VAPID bootstrap requires secret Vault bearer, key generation and privileged storage');
    assert.ok(source.includes('raw.length>100')
      &&!source.includes('console.log('),
      'VAPID setup must limit input and avoid logging private keys');
  }else if(entry.name==='merchant-push-self-test'){
    assert.ok(source.includes('auth.getUser')&&source.includes('merchant_push_test_reserve')
      &&source.includes('merchant_push_test_finish'),
      'manual push test must verify JWT and use device-scoped audit');
    assert.ok(source.includes('merchant_push_test_credentials')
      &&source.includes('sendPushNotification')&&source.includes('providerAccepted'),
      'test push must sign with Vault key and report provider-only outcome');
    assert.ok(source.includes('p_user_id:user.id')
      &&source.includes('p_endpoint_hash:await sha256(body.endpoint)'),
      'test push must limit the target to a signed-in user device');
    assert.ok(!source.includes('merchant_push_claim_due')
      &&!source.includes('merchantPerformAction'),
      'test push cannot process orders or start the automatic outbox');
  }else if(entry.name==='merchant-push-delivery'){
    assert.ok(source.includes('req.method!=="POST"')&&source.includes('readJsonBody(req,{maxBytes:4096})'),
      'remetente push precisa limitar método e corpo');
    assert.ok(source.includes('tamao-merchant-push-delivery')
      &&source.includes('crypto.subtle.verify')&&source.includes('RSASSA-PKCS1-v1_5')
      &&source.includes('repository_id')&&source.includes('repository_owner_id')
      &&source.includes('workflow_ref')&&source.includes('githubMainSha()'),
      'remetente push precisa provar OIDC do GitHub e SHA main');
    assert.ok(source.includes('merchant_push_sender_credentials')
      &&source.includes('if(!credentials)')
      &&source.includes('merchant_push_claim_due')
      &&source.includes('merchant_push_resolve_delivery'),
      'push deve falhar fechado e usar o ledger transacional');
    assert.ok(source.includes('sendPushNotification')&&source.includes('timeoutMs:8000')
      &&source.includes('validPushEndpoint(row.endpoint_url)')
      &&source.includes('provider_accepted')&&source.includes('lease_token'),
      'push exige criptografia autenticada, endpoint autorizado, tentativa limitada e lease');
    assert.ok(!source.includes('console.log(row)')&&!source.includes('console.log(error)'),
      'nenhum endpoint/chave de navegador pode ir para log');
  }else if(entry.name==='portal-readiness-attestor'){
    assert.ok(source.includes('req.method!=="POST"')&&source.includes('readJsonBody(req,{maxBytes:4096})'),entry.name+' precisa aceitar somente POST com corpo mínimo');
    assert.ok(source.includes('https://token.actions.githubusercontent.com/.well-known/jwks')&&source.includes('tamao-portal-attestor')&&source.includes('RSASSA-PKCS1-v1_5')&&source.includes('crypto.subtle.verify'),entry.name+' precisa autenticar GitHub OIDC criptograficamente');
    assert.ok(source.includes('repository!==REPOSITORY')&&source.includes('repository_id')&&source.includes('repository_owner_id')&&source.includes('workflow_ref')&&source.includes('refs/heads/main'),entry.name+' precisa vincular OIDC ao repositório/workflow/main exatos');
    assert.ok(
      source.includes('https://api.github.com/repos/carloskk07/gassg/git/ref/heads/main')
      &&source.includes('canonicalSha!==expectedSourceSha')
      &&source.includes('data?.object?.sha')
      &&source.includes('data?.ref!=="refs/heads/main"')
      &&!source.includes('github.com/repos/carloskk07/gassg/commits/main'),
      entry.name+' precisa provar o SHA canônico pelo Git ref autenticado sem payload gigante'
    );
    assert.ok(source.includes('https://tamao.com.br')&&source.includes('https://parceiro.tamao.com.br')&&source.includes('https://admin.tamao.com.br'),entry.name+' precisa provar os três portais oficiais');
    assert.ok(source.includes('record_automated_portal_attestation')&&!source.includes('admin_operation_mode_action')&&!source.includes('platform_launch_confirmations'),entry.name+' só pode atualizar evidência factual de portais');
  }else if(entry.name==='payment-reconcile'){
    assert.ok(source.includes('X-Tamao-Payment-Cron-Token')&&source.includes('platform_payment_reconciliation_authorize')&&source.includes('platform_payment_reconciliation_claim'),entry.name+' exige segredo privado e fila com lease');
    assert.ok(source.indexOf('auth.data!==true')<source.indexOf('platform_payment_reconciliation_claim'),entry.name+' deve autorizar antes de reclamar pagamentos');
    assert.ok(source.includes('platform_payment_reconciliation_finish')&&source.includes('newChargesCreated:0'),entry.name+' registra o resultado sem criar cobranças');
  }else if(entry.name==='coupon-net-auto'){
    assert.ok(source.includes('req.method!=="POST"')&&
      source.includes('X-Tamao-Coupon-Cron-Token')&&
      source.includes('clube_coupon_net_auto_authorize_v1_931'),
      'A conciliação automática exige bearer de máquina validado no banco');
    assert.ok(source.includes('MAX_CSV_BYTES=1_000_000')&&
      source.includes('limitedCsv(response)')&&
      source.includes('readMercadoPagoJson')&&
      source.includes('MAX_INVOICES=2')&&
      source.includes('MAX_REPORTS=10'),
      'A conciliação automática limita entradas, JSON do provedor e extratos CSV');
    assert.ok(source.includes('couponReleasedNetEvidence')&&
      source.includes('clube_coupon_net_auto_register_v1_931')&&
      source.includes('clube_coupon_sponsor_covered_v1_807')&&
      !source.includes('action:"purchase"')&&
      source.includes('MP_REPORT_CONFIG_CREATE_UNCONFIRMED')&&
      source.includes('MP_REPORT_SCHEDULE_UNCONFIRMED')&&
      source.includes('verifiedAbsent===true')&&
      !source.includes('mercadoPagoFetch("/v1/orders",{method:"POST"')&&
      !source.includes('mercadoPagoFetch("/v1/payments",{method:"POST"'),
      'A conciliação só registra líquido comprovado, sem criar pedidos ou Pix');
  }else if(entry.name==='admin-push-reliability'){
    assert.ok(source.includes('raw.length>512'),entry.name+' precisa limitar JSON');
    assert.ok(source.includes('auth.getUser')&&source.includes('user.is_anonymous===true'),
      entry.name+' precisa validar identidade permanente');
    assert.ok(source.includes('platform_admins')&&source.includes('ADMIN_ACCESS_DENIED'),
      entry.name+' precisa restringir administradores');
    assert.ok(source.includes('admin_merchant_push_reliability_v1_294')&&
      source.includes('ALLOWED_ORIGINS'),entry.name+' precisa consulta protegida');
    assert.ok(!source.includes('sendPushNotification')&&!source.includes('merchant_push_cron_tick'),
      entry.name+' só pode ler dados');
  }else if(entry.name==='public-city-prices'){
    assert.ok(source.includes('boundedJson(req,512)')&&
      source.includes('getReader()')&&source.includes('total>maxBytes'),
      'Preço regional público precisa leitura incremental de JSON com limite');
    assert.ok(source.includes('consume_hashed_api_quota')&&
      source.includes('p_limit:60,p_window_seconds:3600')&&
      source.includes('req.headers.get("apikey")!==PUB')&&
      source.includes('const ORIGINS=new Set'),
      'Preço regional público exige quota por hash, chave e origem');
    assert.ok(source.includes('public_city_price_board_v1_341')&&
      source.includes('data.products.map')&&
      !source.includes('admin.from(')&&!source.includes('auth.getUser'),
      'Preço regional público só pode projetar dados agregados sem identidade');
  }else if(entry.name==='operator-public-identity'){
    // Deliberate GET-only public endpoint: no JSON request body, no Auth
    // account creation, and no direct privileged browser RPCs.
    assert.ok(source.includes('req.method!=="GET"')&&
      source.includes('req.headers.get("apikey")!==PUB')&&
      source.includes('const allowed=new Set')&&
      source.includes('consume_hashed_api_quota')&&
      source.includes('p_limit:120,p_window_seconds:3600'),
      'Identidade pública da PJ exige GET, origem, chave e quota');
    assert.ok(source.includes('admin.rpc("platform_operator_public_identity_v1_1159")')&&
      source.includes('data.entityType==="individual"||data.public!==true')&&
      !source.includes('admin.from(')&&!source.includes('auth.getUser')&&
      !source.includes('candidate_cnpj'),
      'Dados da futura empresa somente após ativação, sem cadastro preparatório');
  }else if(entry.name==='merchant-public-plans'){
    assert.ok(source.includes('boundedEmptyObject(req)')&&source.includes('getReader()')&&source.includes('total>64'),
      'Catálogo comercial público precisa leitura incremental limitada');
    assert.ok(source.includes('req.headers.get("apikey")!==PUB')&&
      source.includes('consume_hashed_api_quota')&&source.includes('const ORIGINS=new Set'),
      'Catálogo comercial público precisa origem, chave e quota');
    assert.ok(source.includes('.from("merchant_billing_plans")')&&
      source.includes('.eq("active",true)')&&source.includes('data.map(p=>')&&
      !source.includes('auth.getUser'),
      'Catálogo comercial deve revelar somente taxas e planos ativos, sem identidade');
  }else if(entry.name==='studio-publication'){
    // The adapter delegates body parsing, identity and action authorization
    // to a shared module. Verify the production files against the tested
    // candidate and check both public and authenticated request paths.
    const handler=read('supabase/functions/_shared/studio-publication-api-v1.mjs');
    assert.equal(handler,read('scripts/studio-publication-api-v1.mjs').replace('../supabase/functions/_shared/domain.js','./domain.js'));
    assert.equal(source,read('scripts/studio-publication-edge-candidate.ts'));
    assert.equal(read('supabase/functions/_shared/studio-hosted-public-v1.mjs'),read('scripts/studio-hosted-public-v1.mjs'));
    assert.ok(source.includes('Deno.serve(createStudioPublicationHandler({')&&
      source.includes('auth.auth.getUser(token)')&&source.includes('enforceApiQuota(admin')&&
      source.includes('consume_hashed_api_quota')&&source.includes('reportQuota:async')&&
      source.includes('studio_publication_report_v1')&&source.includes('studio_publication_reports_queue_v1'),
      'Studio publication exige Auth real, quotas distintas e RPCs restritas');
    assert.ok(handler.includes("import {readJsonBody,DomainError} from './domain.js'")&&
      handler.includes('await readJsonBody(req,{maxBytes:1024})')&&
      handler.includes('await readJsonBody(req,{maxBytes:4096})')&&
      handler.indexOf('await publicQuota(req)')<handler.indexOf('await readJsonBody(req,{maxBytes:1024})')&&
      handler.indexOf('await quota(actor)')<handler.indexOf('await readJsonBody(req,{maxBytes:4096})')&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(handler),
      'Studio publication exige leitura limitada e quotas antes de processar os dados');
    assert.ok(handler.includes('await reportQuota(req)')&&handler.includes('validPublicKey(key)')&&
      handler.includes('user.is_anonymous!==false')&&handler.includes('user.email_confirmed_at')&&
      handler.includes('if(admin&&origin!==adminOrigin)')&&
      handler.includes('validatePublicProjection(row,body.slug)')&&
      handler.includes("'Cache-Control':'private, no-store'")&&handler.includes("'X-Robots-Tag':'noindex, nofollow'"),
      'Studio publication exige origem, identidade confirmada, projeção pública e no-store');
    const sql=read('supabase/migrations/20261129202710_studio_publication_v1.sql');
    assert.equal(sql,read('scripts/studio-publication-reviews-candidate.sql'));
    for(const table of ['studio_publication_reviews_v1','studio_publication_reports_v1']){
      assert.ok(sql.includes('alter table public.'+table+' enable row level security')&&
        sql.includes('revoke all on public.'+table+' from public,anon,authenticated,service_role'),
        table+' exige RLS e ACL restritas');
    }
    assert.ok(sql.includes("a.admin_role='superadmin'")&&sql.includes('SELF_APPROVAL_DENIED')&&
      sql.includes('security invoker set search_path=pg_catalog'),
      'Studio publication exige autorização transacional e funções invoker');
  }else if(['studio-extra','studio-premium-admin','studio-premium-checkout','studio-premium-catalog'].includes(entry.name)){
    // Official Studio adapters delegate parsing to versioned shared handlers.
    // Audit the actual imported module and the identity-bound quota before parsing.
    const contracts={
      'studio-extra':{module:'studio-extra-api-candidate-v1.mjs',factory:'createStudioExtraHandler',actor:'owner',limit:60,bytes:50000,quotaCall:'await quota(owner)',gate:'enabled:enabled("STUDIO_EXTRA_ENABLED")'},
      'studio-premium-admin':{module:'studio-premium-admin-api-candidate-v1.mjs',factory:'createStudioPremiumAdminHandler',actor:'actor',limit:30,bytes:1024,quotaCall:'await quota(user.id)',gate:'enabled:enabled("STUDIO_PREMIUM_ADMIN_ENABLED")'},
      'studio-premium-catalog':{module:'studio-premium-catalog-api-candidate-v1.mjs',factory:'createStudioPremiumCatalogHandler',actor:'owner',limit:30,bytes:2048,quotaCall:'await quota(u.id)',gate:'enabled:enabled("STUDIO_PREMIUM_CATALOG_ROUTE_ENABLED")',identity:'u.is_anonymous!==false'},
      'studio-premium-checkout':{module:'studio-premium-checkout-api-candidate-v1.mjs',factory:'createStudioPremiumCheckoutHandler',actor:'owner',limit:30,bytes:2048,quotaCall:'await quota(ownerId)',gate:'enabled:enabled("STUDIO_PREMIUM_CHECKOUT_ROUTE_ENABLED")'}
    };
    const c=contracts[entry.name];
    const handler=read('supabase/functions/_shared/'+c.module);
    const bounded='await readJsonBody(req,{maxBytes:'+c.bytes+'})';
    const quota='enforceApiQuota(admin,{userId:'+c.actor+',actionName:"'+entry.name+'-v1",limit:'+c.limit+',windowSeconds:60})';
    assert.ok(source.includes('from "../_shared/'+c.module+'"')&&
      source.includes('Deno.serve('+c.factory+'({')&&source.includes('auth.auth.getUser(token)')&&
      source.includes(quota)&&source.includes(c.gate)&&
      source.includes('Deno.env.get(key)==="true"'),
      entry.name+' exige handler real, identidade verificada, quota e gate fechado por padrão');
    assert.ok(handler.includes("import {readJsonBody,DomainError} from './domain.js'")&&
      handler.includes(bounded)&&handler.includes(c.quotaCall)&&
      handler.indexOf(c.quotaCall)<handler.indexOf(bounded)&&
      handler.includes(c.identity||'user.is_anonymous!==false')&&handler.includes('email_confirmed_at')&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(handler)&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(source),
      entry.name+' exige autenticação, quota e leitura limitada no módulo efetivamente chamado');
    assert.ok(handler.includes("'Cache-Control':'private, no-store'")&&
      handler.includes("'X-Robots-Tag':'noindex, nofollow'")&&
      handler.includes("req.method!=='POST'")&&handler.includes("error:'ORIGIN_NOT_ALLOWED'"),
      entry.name+' exige privacidade, origem e método restritos');
    if(entry.name==='studio-premium-catalog'){
      assert.ok(source.includes('historyEnabled:enabled("STUDIO_PREMIUM_HISTORY_ENABLED")')&&source.includes('intentEnabled:false')&&
        source.includes('loadApprovedOffer:async()=>null')&&source.includes('createIntent:async()=>{throw Error("STUDIO_INTENT_DISABLED");}')&&
        source.includes('.eq("owner_id",owner)')&&source.includes('.limit(limit)')&&
        !/\.(?:insert|update|upsert|delete)\s*\(/.test(source)&&!source.includes('studio_premium_guarded_intent_candidate_v1')&&!/\bfetch\s*\(/.test(source),
        'Studio catalog oficial inicial deve ser somente leitura, sem oferta, emissão ou escrita financeira');
    }
    if(entry.name==='studio-premium-checkout'){
      assert.ok(source.includes('checkoutEnabled:false,reconcileEnabled:false,deliveryEnabled:false')&&
        source.includes('readEnabled:enabled("STUDIO_PREMIUM_PROVIDER_READ_ENABLED")')&&
        source.includes('throw Error("STUDIO_ISSUANCE_DISABLED")')&&
        source.includes('options.method!=="GET"')&&source.includes('redirect:"error"')&&
        source.includes('fetch("https://api.mercadopago.com"+path'),
        'Studio checkout oficial inicial deve manter emissão, conciliação e entrega bloqueadas');
    }
  }else if(entry.name==='studio-sector-commerce'){
    const handler=read('supabase/functions/_shared/studio-sector-commerce-api-candidate-v1.mjs');
    assert.ok(source.includes('import {createStudioSectorCommerceHandler} from "../_shared/studio-sector-commerce-api-candidate-v1.mjs"')&&
      source.includes('Deno.serve(createStudioSectorCommerceHandler({')&&source.includes('auth.auth.getUser(token)')&&
      source.includes('enforceApiQuota(admin,{userId:owner,actionName:"studio-sector-commerce-v1",limit:30,windowSeconds:60})')&&
      source.includes('const releaseApproved=reviewedTerms.length===218&&releaseHash===studioReleaseDigest;')&&
      source.includes('enabled:releaseApproved&&enabled("STUDIO_SECTOR_COMMERCE_ROUTE_ENABLED")')&&
      source.includes('!enabled("STUDIO_SECTOR_SALES_ENABLED")||!await fulfillmentAvailable()')&&
      source.includes('!enabled("STUDIO_SECTOR_FULFILLMENT_ENABLED")')&&
      source.includes('eligible.data!==true')&&source.includes('f.data?.checkout_enabled!==true')&&
      source.includes('f.data?.delivery_enabled!==true')&&source.includes('s.data?.checkout_ready!==true')&&
      source.includes('d.data.inviter_bps!==200')&&source.includes('f.data.pool_maturity_days!==7')&&
      source.includes('return receiver.kind==="verified";'),
      'Studio exige titular autenticado, quota, manifesto aprovado, entrega, controles financeiros e recebedor verificado');
    const {reviewedTerms,studioReleaseDigest}=await import('../supabase/functions/_shared/studio-reviewed-terms-v1.mjs');
    const {createHash}=await import('node:crypto');
    assert.equal(reviewedTerms.length,218);
    const entries=reviewedTerms.map(({offer,sha256,...extra})=>{
      assert.deepEqual(extra,{});
      assert.equal(offer.durationDays,30);
      assert.equal(offer.currency,'BRL');
      assert.match(sha256,/^[a-f0-9]{64}$/);
      return [offer.productKey,offer.id,offer.grossCents,sha256];
    });
    assert.equal(createHash('sha256').update(JSON.stringify(entries)).digest('hex'),studioReleaseDigest);
    assert.equal(new Set(entries.map(row=>row[0])).size,218);
    assert.equal(new Set(entries.map(row=>row[1])).size,218);
    assert.ok(handler.includes("import {readJsonBody,DomainError} from './domain.js'")&&
      handler.includes('await readJsonBody(req,{maxBytes:262144})')&&handler.includes('await quota(u.id)')&&
      handler.indexOf('await quota(u.id)')<handler.indexOf('await readJsonBody(req,{maxBytes:262144})')&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(handler)&&handler.includes("'Cache-Control':'private, no-store'")&&
      handler.includes("const orderId=b.orderId,ownerId=u.id")&&handler.includes("order.ownerId!==ownerId")&&
      handler.includes("studio_sector_package_recoverable_commit_candidate_v1")&&handler.includes("studio_sector_package_recover_candidate_v1"),
      'Studio sector commerce exige leitura limitada, quota prévia, titular autenticado e recuperação privada');
  }else if(entry.name==='studio-bundle-commerce'){
    const handler=read('supabase/functions/_shared/studio-bundle-commerce-api-candidate-v1.mjs');
    assert.ok(source.includes('Deno.serve(createStudioBundleCommerceHandler({')&&source.includes('auth.auth.getUser(token)')&&
      source.includes('enforceApiQuota(admin,{userId:owner,actionName:"studio-bundle-commerce-v1",limit:30,windowSeconds:60})')&&
      source.includes('const releaseApproved=reviewedTerms.length===218&&releaseHash===studioReleaseDigest;')&&
      source.includes('.eq("id",reservationId).eq("owner_id",ownerId)')&&
      source.includes('studio_bundle_operational_ready_v1')&&source.includes('STUDIO_BUNDLE_READ_ENABLED')&&
      source.includes('STUDIO_BUNDLE_SALES_ENABLED')&&source.includes('STUDIO_BUNDLE_CRON_ENABLED')&&
      source.includes('verifyPlatformMercadoPagoReceiver(getEnv)')&&source.includes('opts.method!=="GET"')&&
      source.includes('input!=="https://api.mercadopago.com/v1/payments"')&&source.includes('!await commercialReady()')&&
      source.includes('h.get("Authorization")!=="Bearer "+account.account.token')&&source.includes('X-Idempotency-Key')&&
      source.includes('redirect:"error"'),
      'Studio grouped: real Auth, owner-bound context, quota, pinned release, DB gate and exact canonical receiver');
    assert.ok(handler.includes('await readJsonBody(req,{maxBytes:262144})')&&
      handler.indexOf('await quota(owner)')<handler.indexOf('await readJsonBody(req,{maxBytes:262144})')&&
      handler.includes('u.is_anonymous!==false')&&handler.includes('email_confirmed_at')&&
      handler.includes("'Cache-Control':'private, no-store'")&&handler.includes("'X-Robots-Tag':'noindex, nofollow'")&&
      handler.includes("req.method!=='POST'")&&handler.includes("error:'ORIGIN_NOT_ALLOWED'")&&
      handler.includes('args.p_owner!==owner')&&handler.includes('args.p_reservation!==reservationId')&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(handler),
      'Studio grouped: bounded body after Auth and quota, scoped RPCs, no public cache');
  }else if(entry.name==='studio-private'){
    // The Edge adapter delegates bounded parsing to a versioned shared handler.
    // Validate the actual imported module and its canonical source, not a comment
    // or a permissive exception to the generic JSON/quota requirements.
    const handler=read('supabase/functions/_shared/studio-private-api-v1.mjs');
    const canonical=read('scripts/studio-private-api-v1.mjs');
    assert.equal(handler,canonical.replace('../supabase/functions/_shared/domain.js','./domain.js'));
    assert.ok(source.includes('import {createStudioPrivateHandler,studioRpcError} from "../_shared/studio-private-api-v1.mjs"')&&
      source.includes('Deno.serve(createStudioPrivateHandler({')&&
      source.includes('auth.auth.getUser(token)')&&
      source.includes('enforceApiQuota(admin,{userId:owner,actionName:"studio-private-v1",limit:30,windowSeconds:60})'),
      'Studio exige handler compartilhado, identidade verificada e quota server-side');
    assert.ok(handler.includes("import {readJsonBody,DomainError} from './domain.js'")&&
      handler.includes('await readJsonBody(req,{maxBytes:50000})')&&
      handler.includes('await quota(owner)')&&handler.includes('const owner=user.id.toLowerCase()')&&
      handler.indexOf('await quota(owner)')<handler.indexOf('await readJsonBody(req,{maxBytes:50000})')&&
      !/\breq\.(?:json|text|arrayBuffer)\s*\(/.test(handler),
      'Studio exige leitura limitada antes de interpretar documento e quota por identidade');
    assert.ok(handler.includes("'Cache-Control':'private, no-store'")&&
      handler.includes("'X-Robots-Tag':'noindex, nofollow'")&&
      handler.includes("else fail('INVALID_ACTION',400)")&&
      !handler.includes("body.action==='publish'")&&!handler.includes("body.action==='view'"),
      'Studio deve preservar privacidade e bloquear publicação nesta fase');
  }else{
    assert.ok(source.includes('readJsonBody(req'),entry.name+' precisa usar leitura de JSON com limite');
    if(entry.name==='coupon-credit-pix')assert.ok(source.includes('readJsonBody(req,{maxBytes:4096})')&&
      !source.includes('const raw=await req.text()'),entry.name+' precisa limitar a leitura ANTES de alocar o corpo todo');
    assert.ok(source.includes('enforceApiQuota(admin'),entry.name+' precisa aplicar quota server-side');
  }
  if(entry.name==='complete-delivery'){
    assert.ok(source.includes('paymentConfirmedByMerchant=body.paymentConfirmed===true')&&source.includes('p_payment_confirmed_by_merchant:paymentConfirmedByMerchant'),'complete-delivery deve transportar atestação manual sem sobrepor evidência PSP');
    assert.ok(source.includes('paymentConfirmedByMerchant')&&source.includes('requestFingerprint("complete-delivery"'),'fingerprint idempotente deve incluir a origem da confirmação manual');
  }

}


console.log(`${refs.length} assets do index validados.`);
console.log(`${swAssets.length} assets do service worker validados.`);
console.log('Auditoria estática passou.');


const adminFinanceSource=read('supabase/functions/admin-ops/index.ts');
const adminFinancialStart=adminFinanceSource.indexOf('}else if(action==="financial-action"){');
const adminFinancialEnd=adminFinanceSource.indexOf('}else{',adminFinancialStart+1);
assert.ok(adminFinancialStart>=0&&adminFinancialEnd>adminFinancialStart,'bloco financial-action precisa existir');
const adminFinancialBlock=adminFinanceSource.slice(adminFinancialStart,adminFinancialEnd);
assert.ok(adminFinancialBlock.includes('referência de conciliação'),'ação financeira admin deve exigir referência de conciliação no boundary HTTP');
assert.ok(adminFinanceSource.includes('FINANCIAL_REFERENCE_REQUIRED'),'admin-ops deve mapear falta de referência sem erro 500');
assert.ok(!adminFinancialBlock.includes('reference:body.reference==null?null'),'financial-action não pode aceitar baixa sem evidência');

console.log('Admin financial reconciliation boundary passou.');


const forbiddenWalletTypes=['manual_adjustment','commission_withdrawal'];
for(const forbidden of forbiddenWalletTypes){
  for(const file of fs.readdirSync(path.join(root,'supabase/functions'),{withFileTypes:true})){
    if(!file.isDirectory()||file.name==='_shared')continue;
    const p=path.join(root,'supabase/functions',file.name,'index.ts');
    if(fs.existsSync(p)){
      assert.ok(!fs.readFileSync(p,'utf8').includes(forbidden),file.name+' não pode usar '+forbidden+' sem autoridade dedicada');
    }
  }
}

console.log('Wallet runtime surface audit passou.');


const customerSummarySource=read('supabase/functions/customer-summary/index.ts');
assert.ok(customerSummarySource.includes('cashbackDebtCents'),'Edge summary deve expor dívida agregada de cashback');
assert.ok(backend.includes('state.user.cashbackDebt='),'frontend deve persistir compensação separada do saldo gastável');
assert.ok(growth.includes('em compensação.'),'Clube deve explicar cashback revertido em compensação');
assert.ok(growth.includes('Novos créditos reduzem essa compensação'),'UI deve explicar amortização futura sem esconder o passivo');

console.log('Cashback compensation projection audit passou.');

const sequenceHardening=read('supabase/migrations/20261002200242_server_only_sequence_and_pilot_fk_hardening.sql').toLowerCase();
assert.ok(sequenceHardening.includes('revoke all on all sequences in schema public from anon, authenticated'),'sequências existentes devem ser fechadas para browser');
assert.ok(sequenceHardening.includes('pilot_partner_drafts_merchant_idx'),'FK do staging para merchant precisa de índice de cobertura');
assert.ok(read('supabase/schema.sql').includes('revoke all on all sequences in schema public from anon, authenticated'),'baseline deve fechar sequências legadas além dos defaults futuros');

const pilotMigration=read('supabase/migrations/20261002183357_first_real_merchant_pilot.sql');
assert.ok(pilotMigration.includes('create table if not exists public.pilot_partner_drafts'),'piloto precisa de staging server-only antes do cadastro real');
assert.ok(pilotMigration.includes("'Gas e Lenheira do JR','P13',11590"),'rascunho do primeiro parceiro precisa registrar somente os dados comerciais informados');
assert.ok(pilotMigration.includes("'proposed','awaiting_legal_data'"),'preço informado não pode nascer como confirmado nem como operação ativa');
assert.ok(!pilotMigration.includes('insert into public.merchants('),'migration de staging não pode fabricar merchant/CNPJ');
assert.ok(pilotMigration.includes('revoke all on table public.pilot_partner_drafts from public, anon, authenticated'),'rascunho comercial não pode ficar acessível no browser');
assert.ok(pilotMigration.includes('revoke all on function public.merchant_offer_load(uuid[]) from public, anon, authenticated'),'sinal de distribuição deve permanecer server-only');
const merchantApplicationSource=read('supabase/functions/submit-merchant-application/index.ts');
assert.ok(merchantApplicationSource.includes('existing?.status==="approved"'),'cadastro aprovado não pode ser reaberto silenciosamente');
assert.ok(merchantApplicationSource.includes('resubmitted:existing.status==="rejected"'),'cadastro rejeitado deve poder ser corrigido e reenviado');
assert.ok(merchantApplicationSource.includes('.in("status",["pending","rejected"])'),'reenvio não pode reabrir cadastro aprovado por corrida TOCTOU');
assert.ok(merchantApplicationSource.includes('APPLICATION_STATE_CHANGED'),'mudança concorrente de estado precisa falhar de forma explícita');
assert.ok(merchantApplicationSource.includes('retryExisting?.status==="pending"'),'retry após ACK perdido deve recuperar cadastro pendente do mesmo solicitante');
assert.ok(merchant.includes('Cadastro recebido.')&&merchant.includes("applicationStatus==='pending'?'Revisar cadastro'"),'feedback de onboarding deve persistir após o toast');
const pilotInviteAuthority=read('supabase/migrations/20261004185000_pilot_partner_invite_v1_69.sql');
assert.ok(pilotInviteAuthority.includes('pilot_partner_drafts_product_registry_fkey')&&pilotInviteAuthority.includes('references public.product_delivery_profiles(product_code)'),'rascunho piloto deve usar o mesmo registro canônico de produto do restante da plataforma');
assert.ok(pilotInviteAuthority.includes('create table if not exists public.pilot_partner_invites')&&pilotInviteAuthority.includes('token_hash text not null unique')&&pilotInviteAuthority.includes("digest(p_token,'sha256')"),'convite piloto precisa armazenar somente hash SHA-256, nunca token em claro');
assert.ok(pilotInviteAuthority.includes('revoke all on table public.pilot_partner_invites from public, anon, authenticated')&&pilotInviteAuthority.includes('revoke all on function public.claim_pilot_partner_invite'),'convite e autoridade de claim precisam permanecer server-only');
assert.ok(pilotInviteAuthority.includes('u.is_anonymous is false')&&pilotInviteAuthority.includes('u.email_confirmed_at is not null'),'convite piloto só pode ser reivindicado por identidade permanente confirmada');
assert.ok(pilotInviteAuthority.includes('PILOT_INVITE_ALREADY_CLAIMED')&&pilotInviteAuthority.includes('PILOT_INVITE_EXPIRED')&&pilotInviteAuthority.includes('PILOT_INVITE_REVOKED'),'convite precisa ser uso único, expirar e poder ser revogado');
assert.ok(pilotInviteAuthority.includes('pilot_partner_draft_id')&&pilotInviteAuthority.includes('merchant_applications_pilot_partner_draft_uidx'),'uma aplicação piloto deve possuir vínculo explícito e exclusivo com o rascunho');
assert.ok(pilotInviteAuthority.includes('available_stock=0')&&pilotInviteAuthority.includes('active=false'),'aprovação piloto precisa pré-carregar termos sem criar oferta ativa ou estoque fictício');
assert.ok(pilotInviteAuthority.includes("'pilotTermsSeeded',v_pilot_terms_seeded")&&pilotInviteAuthority.includes("onboarding_status='converted'"),'aprovação deve registrar que os termos foram aproveitados e converter o staging');
assert.ok(merchantApplicationSource.includes('claim_pilot_partner_invite')&&merchantApplicationSource.includes('body.pilotInviteToken'),'endpoint de cadastro precisa vincular o convite apenas no backend autenticado');
assert.ok(backend.includes('merchantPilotInviteToken();')&&backend.includes("redirect.hash=''")&&!backend.includes("redirect.searchParams.set('pilot'"),'magic link da revenda precisa preservar a jornada piloto em armazenamento transitório e reservar o fragmento para a autenticação');
assert.ok(backend.includes('function validMerchantPilotInviteToken')&&backend.includes('function clearMerchantPilotInviteToken')&&growth.includes('currentMerchantPilotInviteToken()')&&growth.includes('clearCurrentMerchantPilotInviteToken()'),'frontend precisa validar, consumir e apagar o convite pela autoridade sanitizada do runtime');
assert.ok(growth.includes('Convite de parceiro reconhecido.')&&growth.includes('A operação continuará offline'),'UI do convite não pode prometer ativação automática');
const pilotInviteIndexes=read('supabase/migrations/20261004185800_pilot_partner_invite_fk_indexes_v1_69_1.sql');
assert.ok(pilotInviteIndexes.includes('pilot_partner_invites_claimed_user_idx')&&pilotInviteIndexes.includes('pilot_partner_invites_application_idx'),'FKs de claim/application do convite piloto precisam de índices de cobertura');
const pilotClaimFallback=read('supabase/migrations/20261004193000_pilot_partner_claim_fallback_v1_69_3.sql');
assert.ok(pilotClaimFallback.includes('auth.uid()')&&pilotClaimFallback.includes('claim_pilot_partner_invite'),'fallback autenticado precisa derivar a identidade do JWT e reutilizar a autoridade interna');
assert.ok(pilotClaimFallback.includes('revoke all on function public.claim_my_pilot_partner_invite(uuid,text)')&&pilotClaimFallback.includes('grant execute on function public.claim_my_pilot_partner_invite(uuid,text)')&&pilotClaimFallback.includes('to authenticated'),'somente authenticated pode executar o wrapper estreito de claim');
assert.ok(backend.includes("merchantRuntime.client.rpc('claim_my_pilot_partner_invite'")&&backend.includes('pilotInviteToken&&!response.pilotPartner&&response.applicationId'),'frontend precisa usar o wrapper somente como fallback quando a Edge ainda não retornou o vínculo');


console.log('First merchant pilot safety audit passou.');

const defaultPrivilegeLock=read('supabase/migrations/20261002173404_lock_default_data_api_privileges.sql').toLowerCase();
const maintainLock=read('supabase/migrations/20261002173435_revoke_default_maintain_privilege.sql').toLowerCase();
assert.ok(defaultPrivilegeLock.includes('alter default privileges for role postgres in schema public'),'migration precisa governar privilégios padrão do owner real');
assert.ok(defaultPrivilegeLock.includes('revoke execute on functions from public, anon, authenticated'),'funções futuras devem nascer server-only');
assert.ok(defaultPrivilegeLock.includes('to service_role'),'service_role precisa manter autoridade explícita');
assert.ok(maintainLock.includes('revoke maintain on tables from anon, authenticated'),'PostgreSQL 17 MAINTAIN precisa ser removido dos defaults do browser');
console.log('Default Data API privilege audit passou.');

