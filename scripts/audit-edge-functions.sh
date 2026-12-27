#!/usr/bin/env bash
set -euo pipefail

if find supabase/functions -type f -name '*.ts' | grep -q .; then
  deno check $(find supabase/functions -type f -name '*.ts' | sort)
fi

if grep -RInE 'sb_secret_[A-Za-z0-9_-]+|SUPABASE_SERVICE_ROLE_KEY[[:space:]]*=[[:space:]]*["'\'' ]*[A-Za-z0-9._-]+' supabase/functions --include='*.ts' --include='*.js' --include='*.mjs'; then
  echo "Secret-like value detected in Edge Function source"
  exit 1
fi

ADMIN_AUTH='supabase/functions/admin-auth/index.ts'
grep -q 'const ADMIN_LIVE_ORIGIN="https://admin.tamao.com.br"' "$ADMIN_AUTH" || { echo "admin-auth missing official origin"; exit 1; }
grep -q 'const ADMIN_PAGES_ORIGIN="https://tamao-sg-admin.pages.dev"' "$ADMIN_AUTH" || { echo "admin-auth missing Cloudflare Pages origin"; exit 1; }
if grep -qE 'localhost|127\\.0\\.0\\.1|ADMIN_ALLOWED_ORIGIN|chama-sg-admin\\.netlify\\.app' "$ADMIN_AUTH"; then
  echo "admin-auth contains non-production or legacy admin origin"
  exit 1
fi

for f in $(find supabase/functions -mindepth 2 -maxdepth 2 -name 'index.ts' | sort); do
  case "$f" in
    supabase/functions/merchant-public-plans/index.ts)
      grep -q 'const ORIGINS=new Set' "$f" || { echo "$f missing origin allowlist"; exit 1; }
      grep -q 'req.headers.get("apikey")!==PUB' "$f" || { echo "$f missing public-key gate"; exit 1; }
      grep -q 'getReader()' "$f" || { echo "$f missing streaming body limit"; exit 1; }
      grep -q 'consume_hashed_api_quota' "$f" || { echo "$f missing public rate quota"; exit 1; }
      grep -q 'merchant_billing_plans' "$f" || { echo "$f missing source-of-truth billing table"; exit 1; }
      grep -q '.eq("active",true)' "$f" || { echo "$f must return active plans only"; exit 1; }
      grep -q 'data.map(p=>' "$f" || { echo "$f missing bounded public field projection"; exit 1; }
      ! grep -q 'auth.getUser' "$f" || { echo "$f must not create an anonymous auth account"; exit 1; }
      grep -q '\[functions.merchant-public-plans\]' supabase/config.toml || { echo "$f missing explicit JWT opt-out"; exit 1; }
      ;;
    supabase/functions/public-city-prices/index.ts)
      # Narrow public information endpoint: no Auth identity, no buyer data, no SQL anon grants.
      grep -q 'const ORIGINS=new Set' "$f" || { echo "$f missing origin allowlist"; exit 1; }
      grep -q 'req.headers.get("apikey")!==PUB' "$f" || { echo "$f missing request key gate"; exit 1; }
      grep -q 'boundedJson(req,512)' "$f" || { echo "$f missing bounded JSON parser"; exit 1; }
      grep -q 'getReader()' "$f" || { echo "$f must limit request data while streaming"; exit 1; }
      grep -q 'total>maxBytes' "$f" || { echo "$f missing hard payload limit"; exit 1; }
      grep -q 'consume_hashed_api_quota' "$f" || { echo "$f missing quota RPC"; exit 1; }
      grep -q 'p_limit:60,p_window_seconds:3600' "$f" || { echo "$f missing bounded request rate"; exit 1; }
      grep -q 'public_city_price_board_v1_341' "$f" || { echo "$f missing read-only aggregated authority"; exit 1; }
      test "$(grep -c 'admin.rpc(' "$f")" -eq 2 || { echo "$f added an unexpected privileged RPC"; exit 1; }
      ! grep -q 'admin.from(' "$f" || { echo "$f cannot directly read tables"; exit 1; }
      grep -q 'data.products.map' "$f" || { echo "$f missing public projection"; exit 1; }
      grep -q 'notAQuote:true' "$f" || { echo "$f must deny checkout authority"; exit 1; }
      ! grep -q 'auth.getUser' "$f" || { echo "$f must not register or require Auth users"; exit 1; }
      grep -q '\[functions.public-city-prices\]' supabase/config.toml || { echo "$f missing intentional public endpoint config"; exit 1; }
      ;;
    supabase/functions/capture-prelaunch-lead/index.ts)
      grep -q 'ALLOWED_ORIGINS' "$f" || { echo "$f missing explicit origin allowlist"; exit 1; }
      grep -q 'capture_prelaunch_lead_idempotent' "$f" || { echo "$f missing transactional lead authority"; exit 1; }
      grep -q 'consume_prelaunch_lead_quota' supabase/migrations/20261006153000_lead_retry_ordering_v1_70_26.sql || { echo "$f transactional authority missing server-side rate limit"; exit 1; }
      grep -q 'body.consent!==true' "$f" || { echo "$f missing explicit consent gate"; exit 1; }
      grep -q 'body.website' "$f" || { echo "$f missing honeypot"; exit 1; }
      grep -q 'raw.length>16000' "$f" || { echo "$f missing payload cap"; exit 1; }
      ;;
    supabase/functions/submit-public-request/index.ts)
      grep -q 'ALLOWED_ORIGINS' "$f" || { echo "$f missing explicit origin allowlist"; exit 1; }
      grep -q 'consume_prelaunch_lead_quota' "$f" || { echo "$f missing server-side rate limit"; exit 1; }
      grep -q 'body.acknowledged!==true' "$f" || { echo "$f missing acknowledgement gate"; exit 1; }
      grep -q 'body.website' "$f" || { echo "$f missing honeypot"; exit 1; }
      grep -q 'raw.length>16000' "$f" || { echo "$f missing payload cap"; exit 1; }
      ;;
    supabase/functions/capture-marketing-event/index.ts)
      grep -q 'ALLOWED_ORIGINS' "$f" || { echo "$f missing explicit origin allowlist"; exit 1; }
      grep -q 'consume_prelaunch_lead_quota' "$f" || { echo "$f missing server-side rate limit"; exit 1; }
      grep -q 'EVENT_TYPES' "$f" || { echo "$f missing event allowlist"; exit 1; }
      grep -q 'raw.length>6000' "$f" || { echo "$f missing payload cap"; exit 1; }
      grep -q 'record_prelaunch_marketing_event' "$f" || { echo "$f missing aggregate RPC"; exit 1; }
      ;;
    supabase/functions/billing-payment-webhook/index.ts)
      grep -q 'x-tamao-signature' "$f" || { echo "$f missing webhook signature header"; exit 1; }
      grep -q 'hmacSha256Hex' "$f" || { echo "$f missing HMAC verification"; exit 1; }
      grep -q 'constantTimeEqualHex' "$f" || { echo "$f missing constant-time signature comparison"; exit 1; }
      grep -q 'MAX_SKEW_SECONDS=300' "$f" || { echo "$f missing anti-replay time window"; exit 1; }
      grep -q 'MAX_BODY_BYTES=16384' "$f" || { echo "$f missing payload cap"; exit 1; }
      grep -q 'BILLING_PAYMENT_WEBHOOK_SECRETS' "$f" || { echo "$f missing provider secret map"; exit 1; }
      grep -q 'ingest_merchant_billing_payment_event' "$f" || { echo "$f missing server-side payment event authority"; exit 1; }
      grep -q '\[functions.billing-payment-webhook\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/ads-payment-webhook-mercadopago/index.ts)
      grep -q 'independentAdsCredentialConfig' "$f" || { echo "$f missing shared platform credential selection"; exit 1; }
      grep -q 'config.signedWebhookConfigured' "$f" || { echo "$f missing configured HMAC secret gate"; exit 1; }
      grep -q 'config.webhookConfigured' "$f" || { echo "$f missing webhook activation gate"; exit 1; }
      grep -q 'verifyMercadoPagoWebhook(req,signatureSecret,paymentId)' "$f" || { echo "$f missing Mercado Pago cryptographic proof"; exit 1; }
      grep -q 'recentTimestamp(ts)' "$f" || { echo "$f missing anti-replay timestamp gate"; exit 1; }
      grep -q 'mercadoPagoFetch("/v1/payments/"+paymentId' "$f" || { echo "$f missing independent payment GET"; exit 1; }
      grep -q 'collectorId!==sellerId' "$f" || { echo "$f missing platform seller identity check"; exit 1; }
      grep -q 'client.rpc("ads_mp_inbox_record_v1_316"' "$f" || { echo "$f missing private append-only inbox authority"; exit 1; }
      ! grep -q 'admin_ads_psp_action_v1_314' "$f" || { echo "$f may not mark payment paid"; exit 1; }
      grep -q '\[functions.ads-payment-webhook-mercadopago\]' supabase/config.toml || { echo "$f missing webhook-specific JWT opt-out"; exit 1; }
      ;;
    supabase/functions/billing-payment-webhook-mercadopago/index.ts)
      grep -q 'MERCADOPAGO_WEBHOOK_SECRET' "$f" || { echo "$f missing Mercado Pago webhook secret gate"; exit 1; }
      grep -q 'verifyMercadoPagoWebhook' "$f" || { echo "$f missing Mercado Pago HMAC validation"; exit 1; }
      grep -q 'x-request-id' supabase/functions/_shared/mercadopago.js || { echo "$f missing signed request-id binding"; exit 1; }
      grep -q 'x-signature' supabase/functions/_shared/mercadopago.js || { echo "$f missing signature header parsing"; exit 1; }
      grep -q 'constantTimeEqualHex' supabase/functions/_shared/mercadopago.js || { echo "$f missing constant-time signature comparison"; exit 1; }
      grep -q 'merchant_sale_payment_attempts' "$f" || { echo "$f missing exact merchant-sale route authority"; exit 1; }
      grep -q 'decryptPaymentSecret' "$f" || { echo "$f missing seller-owned token decryption"; exit 1; }
      grep -q 'apply_merchant_sale_payment_event' "${f%index.ts}handlers.ts" || { echo "$f missing merchant-sale reconciliation authority"; exit 1; }
      grep -q 'ingest_merchant_billing_payment_event' "${f%index.ts}handlers.ts" || { echo "$f missing TAMÃO billing reconciliation authority"; exit 1; }
      grep -q 'ingest_merchant_billing_payment_refund' "${f%index.ts}handlers.ts" || { echo "$f missing TAMÃO billing refund authority"; exit 1; }
      grep -q 'route:"merchant_sale"' "${f%index.ts}handlers.ts" || { echo "$f missing explicit merchant-sale result route"; exit 1; }
      grep -q 'route:"platform_billing"' "${f%index.ts}handlers.ts" || { echo "$f missing explicit platform-billing result route"; exit 1; }
      grep -q 'WEBHOOK_PROBE_RE' "$f" || { echo "$f missing reserved non-financial webhook probe namespace"; exit 1; }
      grep -q 'handleWebhookProbe' "$f" || { echo "$f missing signed webhook proof handler"; exit 1; }
      grep -q 'consume_payment_webhook_probe' "${f%index.ts}handlers.ts" || { echo "$f missing server-only webhook proof authority"; exit 1; }
      grep -q 'route:"webhook_probe"' "${f%index.ts}handlers.ts" || { echo "$f missing explicit non-financial proof route"; exit 1; }
      grep -q 'financialMutationAttempted:false' "${f%index.ts}handlers.ts" || { echo "$f missing explicit zero-finance proof contract"; exit 1; }
      signature_line="$(grep -n 'verifyMercadoPagoWebhook(req,webhookSecret,dataId)' "$f" | head -1 | cut -d: -f1)"
      probe_line="$(grep -n 'WEBHOOK_PROBE_RE.test(dataId)' "$f" | head -1 | cut -d: -f1)"
      [[ -n "$signature_line" && -n "$probe_line" && "$signature_line" -lt "$probe_line" ]] || { echo "$f must verify provider HMAC before consuming webhook proof"; exit 1; }
      grep -q 'providerUserId!==providerAccountId' "${f%index.ts}handlers.ts" || { echo "$f missing exact seller-account binding"; exit 1; }
      grep -q 'MERCADOPAGO_ORDER_ROUTE_NOT_READY' "${f%index.ts}handlers.ts" || { echo "$f must fail retryable on early unknown seller order"; exit 1; }
      grep -q 'MAX_BODY_BYTES=65536' "$f" || { echo "$f missing payload cap"; exit 1; }
      grep -q '\[functions.billing-payment-webhook-mercadopago\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ! grep -q '\[functions.merchant-sale-payment-webhook-mercadopago\]' supabase/config.toml || { echo "Mercado Pago must use one production Order webhook ingress"; exit 1; }
      ;;
    supabase/functions/studio-publica-recovery/index.ts)
      # Private job. No browser JWT or incoming order, only one atomic dispatch.
      grep -Fq 'req.headers.get("X-Tamao-Publica-Ticket")' "$f" || { echo "$f missing scheduled ticket"; exit 1; }
      grep -Fq 'admin.rpc("studio_publica_dispatch_consume_v1",{p_ticket_sha:await sha256Hex(token)})' "$f" || { echo "$f missing database ticket verification"; exit 1; }
      grep -Fq 'if(auth.error||auth.data!==true)return json({ok:false},403);' "$f" || { echo "$f missing authorization gate"; exit 1; }
      grep -Fq 'Deno.env.get("STUDIO_PUBLICA_RECOVERY_ENABLED")==="true"' "$f" || { echo "$f missing runtime opt-in"; exit 1; }
      grep -Fq 'opts.method!=="GET"' "$f" || { echo "$f must enforce read-only provider calls"; exit 1; }
      grep -Fq 'verifyPremiumPlatformAccount' "$f" || { echo "$f missing receiver verification"; exit 1; }
      ! grep -Eq 'req\.(json|text|formData|url|body)|X-Tamao-Payment-Cron-Token|admin\.from\(' "$f" || { echo "$f unexpected input or authority"; exit 1; }
      grep -Fq '[functions.studio-publica-recovery]' supabase/config.toml || { echo "$f missing private worker config"; exit 1; }
      node tests/studio-publica-dispatch-auth-v1.mjs
      ;;
    supabase/functions/payment-reconcile/index.ts)
      grep -q 'X-Tamao-Payment-Cron-Token' "$f" || { echo "$f missing private cron token"; exit 1; }
      grep -q 'platform_payment_reconciliation_authorize' "$f" || { echo "$f missing database token verification"; exit 1; }
      grep -q 'platform_payment_reconciliation_claim' "$f" || { echo "$f missing bounded lease queue"; exit 1; }
      grep -q 'platform_payment_reconciliation_finish' "$f" || { echo "$f missing durable outcome"; exit 1; }
      grep -q 'reconcilePaymentJob' "$f" || { echo "$f missing shared business handler dispatch"; exit 1; }
      grep -q '\[functions.payment-reconcile\]' supabase/config.toml || { echo "$f missing config"; exit 1; }
      ;;
    supabase/functions/billing-payment-webhook-woovi/index.ts)
      grep -q 'x-webhook-signature' "$f" || { echo "$f missing Woovi RSA signature header"; exit 1; }
      grep -q 'WOOVI_WEBHOOK_AUTHORIZATION' "$f" || { echo "$f missing private webhook authorization binding"; exit 1; }
      grep -q 'WOOVI_COMPANY_ID' "$f" || { echo "$f missing company binding"; exit 1; }
      grep -q 'RSASSA-PKCS1-v1_5' "$f" || { echo "$f missing RSA-SHA256 verification"; exit 1; }
      grep -q 'webhook/public-keys' "$f" || { echo "$f missing Woovi public-key rotation endpoint"; exit 1; }
      grep -q 'OPENPIX:TRANSACTION_RECEIVED' "$f" || { echo "$f missing Pix-received event allowlist"; exit 1; }
      grep -q 'OPENPIX:CHARGE_COMPLETED' "$f" || { echo "$f missing completed-charge event allowlist"; exit 1; }
      grep -q 'OPENPIX:CHARGE_EXPIRED' "$f" || { echo "$f missing expired-charge event allowlist"; exit 1; }
      grep -q 'PIX_TRANSACTION_REFUND_SENT_CONFIRMED' "$f" || { echo "$f missing confirmed refund-sent event allowlist"; exit 1; }
      grep -q 'merchant_billing_provider_charge_expire' "$f" || { echo "$f missing server-side expiry authority"; exit 1; }
      grep -q 'ingest_merchant_billing_payment_refund' "$f" || { echo "$f missing server-side refund authority"; exit 1; }
      grep -q 'retireWooviSiblingCharges' "$f" || { echo "$f missing regenerated sibling cancellation"; exit 1; }
      grep -q 'method:"DELETE"' "$f" || { echo "$f missing provider-side sibling cancellation"; exit 1; }
      grep -q 'PROVIDER_CANCEL_FAILED' "$f" || { echo "$f missing cancellation failure evidence"; exit 1; }
      grep -q 'endToEndId' "$f" || { echo "$f missing Pix reconciliation identifier"; exit 1; }
      grep -q 'charge.correlationID' "$f" || { echo "$f missing TAMÃO/provider charge correlation"; exit 1; }
      grep -q 'p_provider_correlation_id' "$f" || { echo "$f missing provider correlation transport"; exit 1; }
      grep -q 'MAX_BODY_BYTES=65536' "$f" || { echo "$f missing raw payload cap"; exit 1; }
      grep -q 'ingest_merchant_billing_payment_event' "$f" || { echo "$f missing server-side payment event authority"; exit 1; }
      grep -q '\[functions.billing-payment-webhook-woovi\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/merchant-payment-connect/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing explicit merchant authentication"; exit 1; }
      grep -q 'merchant_payment_oauth_states' "$f" || { echo "$f missing one-time OAuth state persistence"; exit 1; }
      grep -q 'code_challenge_method","S256"' "$f" || { echo "$f missing OAuth PKCE S256"; exit 1; }
      grep -q 'encryptPaymentSecret' "$f" || { echo "$f missing encrypted PKCE verifier"; exit 1; }
      grep -q 'https://auth.mercadopago.com/authorization' "$f" || { echo "$f missing official Mercado Pago authorization endpoint"; exit 1; }
      grep -q '\[functions.merchant-payment-connect\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/merchant-payment-oauth-callback/index.ts)
      grep -q 'consume_merchant_payment_oauth_state' "$f" || { echo "$f missing one-time OAuth state consumption"; exit 1; }
      grep -q 'https://api.mercadopago.com/oauth/token' "$f" || { echo "$f missing server-side OAuth token exchange"; exit 1; }
      grep -q 'https://api.mercadolibre.com/users/me' "$f" || { echo "$f missing seller token/account verification"; exit 1; }
      grep -q 'encryptPaymentSecret' "$f" || { echo "$f missing encrypted seller token storage"; exit 1; }
      grep -q 'directSalePaymentsEnabled:false' "$f" || { echo "$f must connect sellers with direct payments disabled"; exit 1; }
      grep -q '\[functions.merchant-payment-oauth-callback\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/order-payment-checkout/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing customer authentication"; exit 1; }
      grep -q 'MERCHANT_DIRECT_PAYMENTS_ENABLED' "$f" || { echo "$f missing global direct-payment kill switch"; exit 1; }
      grep -q 'directSalePaymentsEnabled' "$f" || { echo "$f missing per-merchant direct-payment approval"; exit 1; }
      grep -q 'prepare_merchant_sale_payment_attempt' "$f" || { echo "$f missing exact order/merchant/amount DB authority"; exit 1; }
      grep -q 'decryptPaymentSecret' "$f" || { echo "$f missing merchant-owned provider credential use"; exit 1; }
      grep -q 'processing_mode:salePix?"automatic":"manual"' "$f" || { echo "$f missing native Pix / hosted-card processing boundary"; exit 1; }
      grep -q 'verifiedOrderPix' "$f" || { echo "$f missing native Pix provider proof"; exit 1; }
      grep -q 'merchant_sale_pix_attach' "$f" || { echo "$f missing owner-bound native Pix persistence"; exit 1; }
      grep -q 'providerUserId!==seller.providerAccountId' "$f" || { echo "$f missing exact seller binding"; exit 1; }
      ! grep -q 'marketplace_fee' "$f" || { echo "$f cannot collect/split merchant sale proceeds in PF phase"; exit 1; }
      grep -q 'tamaoReceivesSaleProceeds:false' "$f" || { echo "$f missing explicit no-repass contract"; exit 1; }
      grep -q '\[functions.order-payment-checkout\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/expansion-worker/index.ts)
      grep -q 'tamao-expansion-worker' "$f" || { echo "$f missing dedicated OIDC audience"; exit 1; }
      grep -q 'RSASSA-PKCS1-v1_5' "$f" || { echo "$f missing OIDC RSA signature check"; exit 1; }
      grep -q 'crypto.subtle.verify' "$f" || { echo "$f missing OIDC crypto verification"; exit 1; }
      grep -q 'repository_id' "$f" || { echo "$f missing immutable GitHub identity"; exit 1; }
      grep -q 'workflow_ref' "$f" || { echo "$f missing exact workflow binding"; exit 1; }
      grep -q 'githubMainSha()' "$f" || { echo "$f missing canonical main SHA proof"; exit 1; }
      grep -q 'queue_ready_city_notifications' "$f" || { echo "$f missing server queue operation"; exit 1; }
      grep -q 'readJsonBody(req,{maxBytes:4096})' "$f" || { echo "$f missing request cap"; exit 1; }
      ! grep -q 'auth.getUser' "$f" || { echo "$f should authorize GitHub OIDC, not user JWT"; exit 1; }
      grep -q '\[functions.expansion-worker\]' supabase/config.toml || { echo "$f missing config.toml OIDC auth opt-out"; exit 1; }
      ;;
    supabase/functions/merchant-push-vapid-setup/index.ts)
      grep -q 'merchant_push_bootstrap_authorize' "$f" || { echo "$f missing Vault bearer authority"; exit 1; }
      grep -q 'merchant_push_install_vapid' "$f" || { echo "$f missing privileged Vault key installation"; exit 1; }
      grep -q 'crypto.subtle.generateKey' "$f" || { echo "$f missing P-256 key generation"; exit 1; }
      grep -q 'X-Tamao-Cron-Token' "$f" || { echo "$f missing machine token"; exit 1; }
      grep -q 'req.headers.has("Authorization")' "$f" || { echo "$f must reject mixed auth"; exit 1; }
      grep -q 'raw.length>100' "$f" || { echo "$f missing tight body limit"; exit 1; }
      ! grep -q 'console.log' "$f" || { echo "$f must never log signing key"; exit 1; }
      grep -q '\[functions.merchant-push-vapid-setup\]' supabase/config.toml || { echo "$f missing Edge config"; exit 1; }
      ;;
    supabase/functions/admin-push-reliability/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing JWT validation"; exit 1; }
      grep -q 'platform_admins' "$f" || { echo "$f missing admin role check"; exit 1; }
      grep -q 'admin_merchant_push_reliability_v1_294' "$f" || { echo "$f missing private aggregate RPC"; exit 1; }
      grep -q 'raw.length>512' "$f" || { echo "$f missing body limit"; exit 1; }
      grep -q 'ALLOWED_ORIGINS' "$f" || { echo "$f missing origin allowlist"; exit 1; }
      ! grep -q 'console.log' "$f" || { echo "$f cannot log authentication"; exit 1; }
      grep -q '\[functions.admin-push-reliability\]' supabase/config.toml || { echo "$f missing config"; exit 1; }
      ;;
    supabase/functions/merchant-push-self-test/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing Supabase Auth"; exit 1; }
      grep -q 'merchant_push_test_reserve' "$f" || { echo "$f missing device-specific test reservation"; exit 1; }
      grep -q 'merchant_push_test_finish' "$f" || { echo "$f missing test result ledger"; exit 1; }
      grep -q 'merchant_push_test_diagnostics' "$f" || { echo "$f missing private operational diagnosis"; exit 1; }
      grep -q 'merchant_push_test_credentials' "$f" || { echo "$f missing Vault-backed test signing"; exit 1; }
      grep -q 'sendPushNotification' "$f" || { echo "$f missing encrypted push"; exit 1; }
      grep -q 'await sha256(body.endpoint)' "$f" || { echo "$f must hash caller subscription endpoint"; exit 1; }
      grep -q 'deviceDisplayConfirmed:false' "$f" || { echo "$f must not assert device receipt"; exit 1; }
      grep -q 'raw.length>2500' "$f" || { echo "$f missing small request limit"; exit 1; }
      ! grep -q 'console.log' "$f" || { echo "$f may not log device secrets"; exit 1; }
      grep -q '\[functions.merchant-push-self-test\]' supabase/config.toml || { echo "$f missing config entry"; exit 1; }
      ;;
    supabase/functions/merchant-push-delivery/index.ts)
      grep -q 'tamao-merchant-push-delivery' "$f" || { echo "$f missing dedicated OIDC audience"; exit 1; }
      grep -q 'RSASSA-PKCS1-v1_5' "$f" || { echo "$f missing RSA OIDC verification"; exit 1; }
      grep -q 'crypto.subtle.verify' "$f" || { echo "$f missing signed JWT verification"; exit 1; }
      grep -q 'repository_id' "$f" || { echo "$f missing stable GitHub repository identity"; exit 1; }
      grep -q 'repository_owner_id' "$f" || { echo "$f missing GitHub owner identity"; exit 1; }
      grep -q 'workflow_ref' "$f" || { echo "$f missing exact workflow identity"; exit 1; }
      grep -q 'githubMainSha()' "$f" || { echo "$f missing main SHA authority"; exit 1; }
      grep -q 'readJsonBody(req,{maxBytes:4096})' "$f" || { echo "$f missing bounded JSON request"; exit 1; }
      grep -q 'if(!credentials)' "$f" || { echo "$f missing fail-closed VAPID sender gate"; exit 1; }
      grep -q 'merchant_push_claim_due' "$f" || { echo "$f missing per-device leased claims"; exit 1; }
      grep -q 'merchant_push_resolve_delivery' "$f" || { echo "$f missing result ledger authority"; exit 1; }
      ! grep -q 'auth.getUser' "$f" || { echo "$f should use signed machine OIDC, not user JWT"; exit 1; }
      grep -q '\[functions.merchant-push-delivery\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/portal-readiness-attestor/index.ts)
      grep -q 'https://token.actions.githubusercontent.com/.well-known/jwks' "$f" || { echo "$f missing GitHub OIDC JWKS"; exit 1; }
      grep -q 'tamao-portal-attestor' "$f" || { echo "$f missing dedicated OIDC audience"; exit 1; }
      grep -q 'RSASSA-PKCS1-v1_5' "$f" || { echo "$f missing OIDC RSA verification"; exit 1; }
      grep -q 'crypto.subtle.verify' "$f" || { echo "$f missing OIDC signature verification"; exit 1; }
      grep -q 'repository!==REPOSITORY' "$f" || { echo "$f missing exact repository claim binding"; exit 1; }
      grep -q 'repository_id' "$f" || { echo "$f missing immutable repository id binding"; exit 1; }
      grep -q 'repository_owner_id' "$f" || { echo "$f missing immutable owner id binding"; exit 1; }
      grep -q 'workflow_ref' "$f" || { echo "$f missing exact workflow claim binding"; exit 1; }
      grep -Fq 'https://api.github.com/repos/carloskk07/gassg/git/ref/heads/main' "$f" || { echo "$f missing independent GitHub main ref proof"; exit 1; }
      grep -Fq 'data?.object?.sha' "$f" || { echo "$f missing immutable commit SHA extraction"; exit 1; }
      grep -Fq 'data?.ref!=="refs/heads/main"' "$f" || { echo "$f missing canonical ref identity check"; exit 1; }
      grep -Fq 'canonicalSha!==expectedSourceSha' "$f" || { echo "$f missing canonical SHA match"; exit 1; }
      ! grep -Fq 'github.com/repos/carloskk07/gassg/commits/main' "$f" || { echo "$f uses oversized commit endpoint"; exit 1; }
      grep -q 'record_automated_portal_attestation' "$f" || { echo "$f missing server-only portal attestation authority"; exit 1; }
      grep -q 'readJsonBody(req,{maxBytes:4096})' "$f" || { echo "$f missing small payload cap"; exit 1; }
      ! grep -q 'admin_operation_mode_action' "$f" || { echo "$f must not mutate operation mode"; exit 1; }
      ! grep -q 'platform_launch_confirmations' "$f" || { echo "$f must not confirm launch warnings"; exit 1; }
      grep -q '\[functions.portal-readiness-attestor\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/merchant-billing-pix/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing explicit JWT user validation"; exit 1; }
      grep -q 'BILLING_PIX_PROVIDER' "$f" || { echo "$f missing explicit PSP routing authority"; exit 1; }
      grep -q 'MERCADOPAGO_ACCESS_TOKEN' "$f" || { echo "$f missing Mercado Pago credential gate"; exit 1; }
      grep -q '"/v1/orders"' "$f" || { echo "$f missing Mercado Pago Orders API creation"; exit 1; }
      grep -q 'merchant_billing_pix_charge_prepare_provider' "$f" || { echo "$f missing provider-neutral transactional Pix prepare authority"; exit 1; }
      grep -q 'merchant_billing_provider_charge_commit' "$f" || { echo "$f missing Pix provider commit authority"; exit 1; }
      grep -q 'idempotencyKey:correlationId' "$f" || { echo "$f missing provider idempotency binding"; exit 1; }
      grep -q 'WOOVI_APP_ID' "$f" || { echo "$f must preserve Woovi migration fallback"; exit 1; }
      grep -q 'getWooviCharge' "$f" || { echo "$f must preserve Woovi recovery fallback"; exit 1; }
      grep -q 'enforceApiQuota' "$f" || { echo "$f missing server-side rate limit"; exit 1; }
      grep -q '\[functions.merchant-billing-pix\]' supabase/config.toml || { echo "$f missing config.toml entry"; exit 1; }
      ;;
    supabase/functions/coupon-net-auto/index.ts)
      grep -q 'X-Tamao-Coupon-Cron-Token' "$f" || { echo "$f missing private cron bearer"; exit 1; }
      grep -q 'clube_coupon_net_auto_authorize_v1_931' "$f" || { echo "$f missing server-side bearer verification"; exit 1; }
      grep -q 'clube_coupon_net_auto_register_v1_931' "$f" || { echo "$f missing audited net registration"; exit 1; }
      grep -q 'couponReleasedNetEvidence' "$f" || { echo "$f missing immutable PSP financial proofs"; exit 1; }
      grep -Fq '[functions.coupon-net-auto]' supabase/config.toml || { echo "$f missing explicit JWT-off cron config"; exit 1; }
      ! grep -q 'mercadoPagoFetch("/v1/orders",{.*method:"POST"' "$f" || { echo "$f must not create a payment"; exit 1; }
      ;;
    supabase/functions/ads-independent-checkout/index.ts)
      grep -q 'sessionUser(req)' "$f" || { echo "$f missing authenticated checkout entry"; exit 1; }
      grep -q 'auth.getUser' "${f%index.ts}handlers.ts" || { echo "$f missing explicit JWT user validation"; exit 1; }
      grep -q 'await creds()' "$f" || { echo "$f missing verified platform credentials"; exit 1; }
      grep -q 'await verifyIndependentAdsSeller(config)' "${f%index.ts}handlers.ts" || { echo "$f missing authenticated seller verification"; exit 1; }
      grep -q 'independentAdsCredentialConfig' "${f%index.ts}handlers.ts" || { echo "$f missing shared credential policy"; exit 1; }
      ;;
    supabase/functions/operator-public-identity/index.ts)
      # Public informational GET only: no anonymous privileged SQL permissions,
      # no private draft data, strict output projection, key and abuse quota.
      grep -q 'const allowed=new Set' "$f" || { echo "$f missing official origin allowlist"; exit 1; }
      grep -q 'req.headers.get("apikey")!==PUB' "$f" || { echo "$f missing publishable key validation"; exit 1; }
      grep -q 'req.method!=="GET"' "$f" || { echo "$f must allow GET only"; exit 1; }
      grep -q 'consume_hashed_api_quota' "$f" || { echo "$f missing server rate-limit"; exit 1; }
      grep -q 'platform_operator_public_identity_v1_1159' "$f" || { echo "$f missing private read-only identity RPC"; exit 1; }
      grep -q 'data.entityType==="individual"||data.public!==true' "$f" || { echo "$f could expose unverified candidate"; exit 1; }
      grep -q '\[functions.operator-public-identity\]' supabase/config.toml || { echo "$f missing public-edge JWT opt-out"; exit 1; }
      ! grep -q 'admin.from(' "$f" || { echo "$f must not directly query sensitive tables"; exit 1; }
      ! grep -q 'candidate_cnpj\|prepared_by\|activated_by' "$f" || { echo "$f includes private operator fields"; exit 1; }
      ! grep -q 'auth.getUser' "$f" || { echo "$f must not create guest Auth accounts"; exit 1; }
      ;;
    supabase/functions/operator-transition-ops/index.ts)
      grep -q 'auth.getUser' "$f" || { echo "$f missing JWT verification"; exit 1; }
      grep -q 'permission?.admin_role!=="superadmin"' "$f" || { echo "$f missing owner-only gate"; exit 1; }
      grep -q 'enforceApiQuota' "$f" || { echo "$f missing server rate limit"; exit 1; }
      grep -q '\[functions.operator-transition-ops\]' supabase/config.toml || { echo "$f missing explicit JWT verification mode"; exit 1; }
      ;;
    *)
      grep -q 'auth.getUser' "$f" || { echo "$f missing explicit JWT user validation"; exit 1; }
      ;;
  esac
  case "$f" in
    supabase/functions/merchant-ops/index.ts|supabase/functions/admin-ops/index.ts|supabase/functions/merchant-billing-pix/index.ts)
      grep -q 'provider-charge-cancel.js' "$f" || { echo "$f missing shared provider cancellation authority"; exit 1; }
      ;;
  esac
done


# Mercado Pago provider cancellation authority: local cancellation must not
# leave a remotely payable Order behind, including late-create races.
CANCEL_HELPER="supabase/functions/_shared/provider-charge-cancel.js"
grep -q 'cancelMercadoPagoCharge' "$CANCEL_HELPER" || { echo "Mercado Pago provider cancellation authority missing"; exit 1; }
grep -q 'MERCADOPAGO_CANCEL_BINDING_MISMATCH' "$CANCEL_HELPER" || { echo "Mercado Pago cancellation missing binding proof"; exit 1; }
grep -q 'MERCADOPAGO_PAYMENT_ALREADY_RECEIVED' "$CANCEL_HELPER" || { echo "Mercado Pago cancellation must refuse paid orders"; exit 1; }
grep -q '"/v1/orders/"' "$CANCEL_HELPER" || { echo "Mercado Pago cancellation missing authoritative Orders API lookup"; exit 1; }
grep -q 'charge.provider==="mercadopago"' "$CANCEL_HELPER" || { echo "Mercado Pago cancellation not wired into provider dispatcher"; exit 1; }
