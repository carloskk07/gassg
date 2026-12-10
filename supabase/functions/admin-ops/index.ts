import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import {
  DomainError,
  readJsonBody,
  enforceApiQuota,
  requestFingerprint,
  sha256Hex
} from "../_shared/domain.js";
import { cancelProviderChargesForPaymentRequest } from "../_shared/provider-charge-cancel.js";
import { paymentEncryptionConfigured } from "../_shared/payment-secrets.js";
import { mercadoPagoConfigured,mercadoPagoFetch,readMercadoPagoJson,safeMercadoPagoUrl,moneyToCents,mercadoPagoPixDeadline,platformMercadoPagoIssuanceAllowed,verifyPlatformMercadoPagoReceiver } from "../_shared/mercadopago.js";
import { validatePixBrCode } from "../_shared/pix-brcode.js";
import {refreshAnpProspects,cityKey as marketCityKey} from "../_shared/anp-prospects.js";
import {publicationSummary,publicationAlertInsight} from "./publication-health.js";
import {couponReleasedNetEvidence} from "./coupon-release-evidence.js";
import {couponMerchantPayoutEvidence,couponMerchantRecipientReadiness} from "./coupon-merchant-payout-evidence.js";
import {couponProviderRefundEvidence} from "./coupon-refund-provider-evidence.js";
import {couponRefundMerchantHistorySummary} from "./coupon-refund-merchant-history.js";
import {summarizeIndependentAdsPspEvidence} from "../_shared/ads-independent-psp-evidence.mjs";
import {evaluateFinanceHomologationEvidence} from "./finance-homologation-evidence.js";
import {readFinanceReceiptProgress,applyFinanceReceiptProgress} from "./finance-receipt-progress.js";
import {ownedBillingSnapshot} from "./finance-owned-billing.js";
import {independentAdsCredentialConfig,verifyIndependentAdsSeller,independentAdsProviderReadiness,inspectAdsReceiverAlignment,assertAdsIssuanceReceiver,inspectHistoricalAdsReceiver}
 from "../_shared/ads-platform-credentials.mjs";

const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"";
const publishableKeys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")??"{}");
const secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
const PUBLISHABLE_KEY=publishableKeys.default??Deno.env.get("SUPABASE_ANON_KEY")??"";
const SECRET_KEY=secretKeys.default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const LEGACY_ADMIN_ALLOWED_ORIGIN=(Deno.env.get("ADMIN_ALLOWED_ORIGIN")??"https://chama-sg-admin.netlify.app").trim();
const LEGACY_CUSTOMER_ALLOWED_ORIGIN=(Deno.env.get("CUSTOMER_ALLOWED_ORIGIN")??"https://chama-sg-cliente.netlify.app").trim();
const LEGACY_MERCHANT_ALLOWED_ORIGIN=(Deno.env.get("MERCHANT_ALLOWED_ORIGIN")??"https://chama-sg-revenda.netlify.app").trim();
const ADMIN_LIVE_ORIGIN="https://admin.tamao.com.br";
const CUSTOMER_LIVE_ORIGIN="https://tamao.com.br";
const MERCHANT_LIVE_ORIGIN="https://parceiro.tamao.com.br";
const ADMIN_PAGES_ORIGIN="https://tamao-sg-admin.pages.dev";
const ADMIN_PRIMARY_ORIGINS=new Set([
  ADMIN_LIVE_ORIGIN,
  ADMIN_PAGES_ORIGIN,
  LEGACY_ADMIN_ALLOWED_ORIGIN
].filter(Boolean));
const TEST_TURNSTILE_KEYS=new Set([
  "1x00000000000000000000AA",
  "2x00000000000000000000AB",
  "3x00000000000000000000FF",
  "0x4AAAAAAAAAA-demo-site-key"
]);
const PORTAL_PROBE_TIMEOUT_MS=5000;
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENT_INGRESS_CONTRACT="tamao_normalized_hmac_v1";
const LIVE_PAYMENT_PROVIDER_ADAPTERS=new Set<string>(["mercadopago","woovi"]);
const BILLING_PIX_PROVIDER=String(Deno.env.get("BILLING_PIX_PROVIDER")??"mercadopago").trim().toLowerCase();

function originAllowed(origin:string|null){
  if(!origin)return true;
  if(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))return true;
  return ADMIN_PRIMARY_ORIGINS.has(origin);
}
function cors(origin:string|null){
  const allowed=origin&&originAllowed(origin)?origin:ADMIN_LIVE_ORIGIN;
  return {
    "Access-Control-Allow-Origin":allowed,
    "Access-Control-Allow-Headers":"authorization, apikey, content-type, idempotency-key",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Vary":"Origin"
  };
}
function json(body:unknown,status=200,origin:string|null=null){
  return new Response(JSON.stringify(body),{
    status,
    headers:{...cors(origin),"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
  });
}
async function authenticatedUser(req:Request){
  const authHeader=req.headers.get("Authorization");
  if(!authHeader?.startsWith("Bearer ")){
    throw new DomainError("UNAUTHORIZED","Autenticação obrigatória.",401);
  }
  const token=authHeader.slice("Bearer ".length);
  const client=createClient(SUPABASE_URL,PUBLISHABLE_KEY,{
    auth:{persistSession:false,autoRefreshToken:false}
  });
  const {data,error}=await client.auth.getUser(token);
  if(error||!data.user){
    throw new DomainError("UNAUTHORIZED","Sessão inválida ou expirada.",401);
  }
  if(data.user.is_anonymous===true){
    throw new DomainError("PERMANENT_IDENTITY_REQUIRED","Admin exige conta permanente.",403);
  }
  return data.user;
}
function uuid(value:unknown,name:string){
  const v=String(value??"");
  if(!UUID_RE.test(v))throw new DomainError("INVALID_"+name.toUpperCase(),name+" inválido.",400);
  return v;
}
function cleanText(value:unknown,{min=0,max=240,name="texto"}={}){
  const v=String(value??"").trim().replace(/\s+/g," ");
  if(v.length<min||v.length>max)throw new DomainError("INVALID_TEXT",name+" inválido.",400);
  return v;
}
async function requireAdmin(admin:any,userId:string){
  const {data,error}=await admin
    .from("platform_admins")
    .select("user_id,active,admin_role")
    .eq("user_id",userId)
    .eq("active",true)
    .maybeSingle();
  if(error)throw error;
  if(!data)throw new DomainError("ADMIN_ACCESS_DENIED","Esta conta não possui acesso administrativo.",403);
  return data;
}
// Recheck immutable sponsor commitment in SQL, never a caller's flag.
async function couponOwnerSponsorVerified(admin:any,invoice:any){
  const face=Number(invoice?.coupon_face_cents)*Number(invoice?.coupons_per_pack);
  if(!invoice||invoice.status!=="paid"||
     !Number.isSafeInteger(face)||face<1||face>10000||
     Number(invoice.sponsor_covered_cents)!==face)return false;
  const {data,error}=await admin.rpc("clube_coupon_sponsor_covered_v1_807",{
    p_invoice:invoice.id,p_required:face
  });
  if(error)throw error;
  return data===true;
}
// Validating check digits avoids storing obvious fictitious CPF/CNPJ as
// the public seller identity. This does NOT replace registry verification.
function couponSellerTaxDocumentValid(value:unknown){
 const digits=String(value??"");
 if(!/^\d{11}$|^\d{14}$/.test(digits)||/^(\d)\1+$/.test(digits))return false;
 const v=[...digits].map(Number);
 if(v.length===11){
  let sum=0;for(let i=0;i<9;i++)sum+=v[i]*(10-i);
  const first=((sum*10)%11)%10;
  sum=0;for(let i=0;i<10;i++)sum+=v[i]*(11-i);
  return v[9]===first&&v[10]===((sum*10)%11)%10;
 }
 const weights1=[5,4,3,2,9,8,7,6,5,4,3,2];
 const weights2=[6,...weights1];
 let sum=v.slice(0,12).reduce((n,x,i)=>n+x*weights1[i],0);
 const first=sum%11<2?0:11-sum%11;
 sum=v.slice(0,13).reduce((n,x,i)=>n+x*weights2[i],0);
 return v[12]===first&&v[13]===(sum%11<2?0:11-sum%11);
}
const ADMIN_READ_ACTIONS=new Set(["governance-gates","ads-institutional-read","commercial-intake-read","ads-independent-read","ads-independent-psp-preflight","ads-independent-refunds-read","ads-sales-plans","ads-offers-read","ads-dossiers-read","ads-instruments-read","ads-receivables-read","ads-psp-read","ads-mp-inbox-read","ads-mp-triage-read","ads-psp-freshness-read","ads-psp-merchant-reviews","ads-launch-readiness","ads-leads-read","ads-assistance-read","ads-contact-reports-read","ads-contact-feedback-read","ads-feedback-returns-read","ads-return-execution-read","ads-return-closeout-read","summary","support-reports-page","support-cases-page","search","entity-detail","system-health","billing-provider-health","audit-search","incident-list","merchant-payment-preflight","prospect-intelligence","expansion-notifications","expansion-radar","merchant-enablement","sale-payment-history","finance-receipts-history","finance-merchant-performance","commercial-history-list","operational-alerts","ads-demand","clube-interest-queue","clube-campaign-queue","clube-terms-queue","owner-funding-read","owner-funding-pulse","clube-sponsor-status","owner-evidence-queue","owner-budget-queue","welcome-campaign-read","owner-finance-history","owner-campaign-signals","owner-campaign-orders","owner-campaign-fee-receipts","owner-campaign-batch-ledger","owner-campaign-financial-summary","owner-campaign-benefit-costs","owner-wallet-reconciliation","owner-cashback-source-lots","owner-referral-lifecycle","owner-benefit-payout-read","owner-benefit-proofs-read","owner-benefit-proof-view","owner-benefit-proof-verify","owner-payout-provider-read","owner-payout-provider-page","owner-payout-followup-read","owner-payout-global-followup-read","owner-payout-global-followup-page","owner-payout-archived-critical-read","owner-payout-review-read","owner-recipient-proof-readiness","owner-multi-psp-hub","owner-campaign-orphan-audit","owner-orphan-cleanup-candidates","owner-campaign-cost-read","owner-campaign-receipts-read","owner-campaign-receipt-view","ads-audience-readiness","ads-preview-summary","ads-placement-readiness","ads-pilot-preflight","commercial-activation","ads-campaign-queue","growth-referral-review-queue","clube-coupon-auto-status"]);
ADMIN_READ_ACTIONS.add("finance-owned-billing-read");
ADMIN_READ_ACTIONS.add("network-fee-package-status");
ADMIN_READ_ACTIONS.add("operating-expense-report");
ADMIN_READ_ACTIONS.add("operating-expense-payments");
const ADMIN_ROLE_ACTIONS:Record<string,Set<string>>={
  superadmin:new Set(["*"]),
  operations:new Set([
    "approve-application","reject-application","verify-merchant","activate-merchant","suspend-merchant",
    "set-delivery-capability","merchant-representation-review","order-control","support-case-status","lead-status","public-request-status",
    "pilot-invite","assisted-merchant-onboarding","product-registry","verify-launch-portals","incident-action","market-city-pause","city-notification-status","prospect-crm","prospect-invite","commercial-history-capture","operational-alert-ack","clube-campaign-review"
  ]),
  finance:new Set([
    "financial-action","review-referral","retry-reward","retry-accounting","reverse-order",
    "growth-benefit-preview","commercial-policy","clube-coupon-preview","clube-coupon-finance-status","clube-coupon-mp-release-reports","clube-coupon-mp-release-inspect","clube-coupon-mp-payout-inspect",
    "clube-campaign-review","clube-terms-save","owner-evidence-submit","owner-evidence-review","merchant-billing-plan","merchant-billing-action","merchant-billing-payment-request","merchant-billing-payment-event","merchant-billing-refund","merchant-billing-provider-cancel-retry","merchant-payment-capability","create-billing-webhook-probe","incident-action","operational-alert-ack"
  ]),
  support:new Set(["order-control","support-case-status","public-request-status","incident-action","operational-alert-ack"]),
  compliance:new Set(["clube-campaign-review",
    "growth-referral-review","ads-campaign-review","ads-preview-issue","ads-preview-confirm","approve-application","reject-application","verify-merchant","activate-merchant","suspend-merchant",
    "set-delivery-capability","merchant-representation-review","incident-action","prospect-crm","prospect-invite"
  ]),
  readonly:new Set()
};
const READONLY_ALLOWED_READS=new Set([
  "summary","search","system-health","audit-search","incident-list",
  "governance-gates","operational-alerts",
  "expansion-notifications","expansion-radar",
  "commercial-history-list","commercial-activation"
]);
function requireAdminAction(role:string,action:string){
  // Read-only means least-privilege, NOT arbitrary access to 100+ financial,
  // payout, owner-wallet or personally identifiable read endpoints.
  if(role==="readonly"&&!READONLY_ALLOWED_READS.has(action))
    throw new DomainError("ADMIN_PERMISSION_DENIED",
      "Este perfil não pode consultar os detalhes solicitados.",403);
  if(ADMIN_READ_ACTIONS.has(action))return;
  const allowed=ADMIN_ROLE_ACTIONS[role]??new Set<string>();
  if(allowed.has("*")||allowed.has(action))return;
  throw new DomainError("ADMIN_PERMISSION_DENIED","Seu perfil administrativo não possui permissão para esta ação.",403);
}

/* V1.184 — finance-only read pagination beyond the 500-attempt summary.
   A validated keyset avoids offset drift when new payments are created. */
/* V1.304: A governance dossier from the actual server state, not client-side
   assumptions. This is read-only. No key values or contact details are returned. */
async function adminGovernanceGates(admin:any,role:string){
  if(!["superadmin","operations","readonly"].includes(role)){
    throw new DomainError("ADMIN_PERMISSION_DENIED",
      "Perfil sem autorização para consultar liberações da plataforma.",403);
  }
  const [cities,merchants,applications]=await Promise.all([
    admin.from("market_cities").select(
      "state,city_name,city_key,commerce_enabled,admin_paused,activated_at,updated_at"
    ).order("updated_at",{ascending:false}).limit(201),
    admin.from("merchants").select("status").limit(501),
    admin.from("merchant_applications").select("status").limit(501)
  ]);
  if(cities.error||merchants.error||applications.error){
    throw new DomainError("GOVERNANCE_EVIDENCE_UNAVAILABLE",
      "Não foi possível confirmar o estado das liberações no banco.",503);
  }
  const cityRows=(cities.data||[]).slice(0,200);
  const merchantRows=(merchants.data||[]).slice(0,500);
  const applicationRows=(applications.data||[]).slice(0,500);
  const tally=(rows:any[])=>rows.reduce((out:Record<string,number>,row:any)=>{
    const status=String(row?.status||"unknown");
    out[status]=(out[status]||0)+1;
    return out;
  },{} as Record<string,number>);
  return {
    source:"admin_governance_gates_v1_304",
    readOnly:true,
    checkedAt:new Date().toISOString(),
    cities:cityRows.map((c:any)=>({
      city:String(c.city_name||""),
      state:String(c.state||""),
      cityKey:String(c.city_key||""),
      commerceEnabled:c.commerce_enabled===true,
      adminPaused:c.admin_paused===true,
      activatedAt:c.activated_at||null,
      updatedAt:c.updated_at||null
    })),
    counts:{
      citiesChecked:cityRows.length,merchantsByStatus:tally(merchantRows),
      applicationsByStatus:tally(applicationRows)
    },
    truncated:{
      cities:(cities.data||[]).length>200,
      merchants:(merchants.data||[]).length>500,
      applications:(applications.data||[]).length>500
    },
    runtime:{merchantDirectPaymentsEnabled:
      String(Deno.env.get("MERCHANT_DIRECT_PAYMENTS_ENABLED")??"").trim()==="1"},
    controls:{
      cityPause:["superadmin","operations"].includes(role),
      cityCommerce:role==="superadmin",
      merchantAuthorization:["superadmin","operations"].includes(role),
      commerceMode:role==="superadmin",
      financialPolicies:role==="superadmin"
    },
    noAutomaticActivation:true
  };
}

async function financeSalePaymentHistory(admin:any,body:any){
  const cursor=body?.cursor;
  const createdAt=String(cursor?.createdAt||"");
  const cursorId=String(cursor?.id||"");
  if(!/^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(createdAt)
    ||!Number.isFinite(Date.parse(createdAt))
    ||Date.parse(createdAt)>Date.now()+5*60*1000
    ||!UUID_RE.test(cursorId)){
    throw new DomainError("INVALID_FINANCE_CURSOR","Atualize os dados financeiros antes de consultar o histórico.",400);
  }
  const pageSize=200;
  const {data:attempts,error}=await admin.from("merchant_sale_payment_attempts")
    .select("id,order_id,merchant_id,provider,amount_cents,status,approved_at,refunded_at,last_error_at,created_at,updated_at")
    .or("created_at.lt."+createdAt+",and(created_at.eq."+createdAt+",id.lt."+cursorId+")")
    .order("created_at",{ascending:false})
    .order("id",{ascending:false})
    .limit(pageSize);
  if(error)throw error;
  const found=attempts||[];
  const ids=[...new Set(found.map((r:any)=>String(r.order_id||"")).filter((id:string)=>UUID_RE.test(id)))];
  const orders=ids.length?await admin.from("orders")
    .select("id,public_code,status,financial_state,financial_reversed_at,updated_at")
    .in("id",ids).in("status",["CANCELLED","REASSIGNING"]).limit(pageSize)
    :{data:[],error:null};
  if(orders.error)throw orders.error;
  const last=found[found.length-1];
  const eligible=new Set((orders.data||[]).map((o:any)=>String(o.id)));
  return {
    attempts:found.filter((a:any)=>eligible.has(String(a.order_id||""))),
    interruptedOrders:orders.data||[],
    nextCursor:last&&found.length===pageSize
      ?{createdAt:last.created_at,id:last.id}:null,
    hasMore:found.length===pageSize,
    batchSize:found.length,
    readOnly:true,
    source:"historic_sale_attempts_keyset"
  };
}

async function fetchTextWithTimeout(url:string){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),PORTAL_PROBE_TIMEOUT_MS);
  try{
    const response=await fetch(url,{
      method:"GET",
      headers:{"Accept":"application/json,text/plain,*/*","Cache-Control":"no-cache"},
      signal:controller.signal
    });
    if(!response.ok)throw new Error("PORTAL_HTTP_"+response.status);
    return await response.text();
  }finally{
    clearTimeout(timer);
  }
}
function merchantPaymentRuntimeReadiness(provider:string){
  const key=String(provider||"").trim().toLowerCase();
  const globalDirectPaymentsEnabled=
    String(Deno.env.get("MERCHANT_DIRECT_PAYMENTS_ENABLED")??"").trim()==="1";
  if(key!=="mercadopago"){
    return {
      ok:false,
      provider:key,
      globalDirectPaymentsEnabled,
      gates:[{
        key:"runtime-adapter",
        ok:false,
        label:"Adaptador runtime publicado",
        detail:"Checkout automático ainda não publicado para este PSP."
      }]
    };
  }
  const oauthClientId=String(Deno.env.get("MERCADOPAGO_CLIENT_ID")??"").trim();
  const oauthClientSecret=String(Deno.env.get("MERCADOPAGO_CLIENT_SECRET")??"").trim();
  const oauthRedirect=String(Deno.env.get("MERCADOPAGO_OAUTH_REDIRECT_URI")??"").trim();
  const webhookSecret=String(Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET")??"").trim();
  const encryptionKey=String(Deno.env.get("MERCHANT_PAYMENT_TOKEN_ENCRYPTION_KEY")??"").trim();
  let redirectValid=false;
  try{
    const parsed=new URL(oauthRedirect);
    redirectValid=parsed.protocol==="https:"&&!parsed.username&&!parsed.password;
  }catch{}
  const gates=[
    {key:"runtime-client-id",ok:oauthClientId.length>=5,label:"OAuth Client ID",detail:oauthClientId.length>=5?"configurado":"ausente"},
    {key:"runtime-client-secret",ok:oauthClientSecret.length>=10,label:"OAuth Client Secret",detail:oauthClientSecret.length>=10?"configurado":"ausente"},
    {key:"runtime-oauth-redirect",ok:redirectValid,label:"OAuth redirect HTTPS",detail:redirectValid?"válido":"inválido ou ausente"},
    {key:"runtime-webhook-secret",ok:webhookSecret.length>=16,label:"Webhook HMAC",detail:webhookSecret.length>=16?"configurado":"ausente"},
    {key:"runtime-encryption",ok:paymentEncryptionConfigured(encryptionKey),label:"Criptografia de credenciais",detail:paymentEncryptionConfigured(encryptionKey)?"configurada":"ausente"},
    {key:"global-kill-switch",ok:globalDirectPaymentsEnabled,label:"Controle global de pagamentos",detail:globalDirectPaymentsEnabled?"tráfego automático permitido":"tráfego automático bloqueado"}
  ];
  return {
    ok:gates.every(g=>g.ok),
    provider:key,
    globalDirectPaymentsEnabled,
    gates
  };
}
async function merchantPaymentPreflight(admin:any,actorUserId:string,merchantId:string,provider:string){
  const {data,error}=await admin.rpc("admin_merchant_provider_payment_preflight",{
    p_actor_user_id:actorUserId,
    p_merchant_id:merchantId,
    p_provider:provider
  });
  if(error)throw error;
  const runtime=merchantPaymentRuntimeReadiness(provider);
  const dbGates=Array.isArray(data?.gates)?data.gates:[];
  const gates=[...dbGates,...runtime.gates];
  return {
    ...data,
    runtimeReady:runtime.ok,
    globalDirectPaymentsEnabled:runtime.globalDirectPaymentsEnabled,
    readyForActivation:data?.readyForCapabilityActivation===true&&runtime.ok,
    readyForTraffic:data?.readyForCapabilityActivation===true&&runtime.ok,
    gates,
    blockingGates:gates.filter((g:any)=>g?.ok!==true).map((g:any)=>String(g?.key||"unknown"))
  };
}

function runtimeAssignment(source:string,key:string){
  const pattern=new RegExp("globalThis\\."+key+"=([^;]+);");
  const match=pattern.exec(source);
  if(!match)return null;
  try{return JSON.parse(match[1])}catch{return null}
}
async function probePortal(role:"customer"|"merchant"|"admin",origin:string){
  try{
    const [buildText,runtimeText]=await Promise.all([
      fetchTextWithTimeout(origin+"/portal-build.json"),
      fetchTextWithTimeout(origin+"/js/runtime-config.js")
    ]);
    const build=JSON.parse(buildText);
    const roleInRuntime=runtimeAssignment(runtimeText,"CHAMA_PORTAL_ROLE");
    const turnstileKey=String(runtimeAssignment(runtimeText,"CHAMA_TURNSTILE_SITE_KEY")??"").trim();
    const customerOrigin=String(runtimeAssignment(runtimeText,"CHAMA_CUSTOMER_ORIGIN")??"").trim();
    const merchantOrigin=String(runtimeAssignment(runtimeText,"CHAMA_MERCHANT_ORIGIN")??"").trim();
    const adminOrigin=String(runtimeAssignment(runtimeText,"CHAMA_ADMIN_ORIGIN")??"").trim();
    const sourceSha=String(build?.sourceSha??"").trim().toLowerCase();
    const ok=
      build?.schemaVersion===1
      &&build?.portalRole===role
      &&roleInRuntime===role
      &&/^[0-9a-f]{40}$/.test(sourceSha)
      &&turnstileKey.length>0
      &&!TEST_TURNSTILE_KEYS.has(turnstileKey)
      &&customerOrigin===CUSTOMER_LIVE_ORIGIN
      &&merchantOrigin===MERCHANT_LIVE_ORIGIN
      &&adminOrigin===ADMIN_LIVE_ORIGIN
      &&build?.customerOrigin===CUSTOMER_LIVE_ORIGIN
      &&build?.merchantOrigin===MERCHANT_LIVE_ORIGIN
      &&build?.adminOrigin===ADMIN_LIVE_ORIGIN;
    return {role,origin,ok,sourceSha:ok?sourceSha:null};
  }catch(error){
    return {
      role,
      origin,
      ok:false,
      sourceSha:null,
      error:error instanceof Error?error.message:String(error)
    };
  }
}
async function verifyLivePortals(){
  const probes=await Promise.all([
    probePortal("customer",CUSTOMER_LIVE_ORIGIN),
    probePortal("merchant",MERCHANT_LIVE_ORIGIN),
    probePortal("admin",ADMIN_LIVE_ORIGIN)
  ]);
  const shas=new Set(probes.filter(x=>x.ok&&x.sourceSha).map(x=>x.sourceSha));
  const allOk=probes.every(x=>x.ok)&&shas.size===1;
  return {
    ok:allOk,
    sourceSha:allOk?[...shas][0]:null,
    probes
  };
}

function billingPaymentIngressReadiness(){
  const providers=new Set<string>();
  let configValid=true;
  const providerRe=/^[a-z0-9][a-z0-9._-]{1,39}$/;
  const rawMap=String(Deno.env.get("BILLING_PAYMENT_WEBHOOK_SECRETS")??"").trim();

  if(rawMap){
    try{
      const parsed=JSON.parse(rawMap);
      if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)){
        configValid=false;
      }else{
        for(const [provider,value] of Object.entries(parsed)){
          const name=String(provider||"").trim().toLowerCase();
          const secret=String(value??"");
          if(providerRe.test(name)&&secret.length>=24)providers.add(name);
        }
      }
    }catch{
      configValid=false;
    }
  }

  const genericSecret=String(Deno.env.get("BILLING_PAYMENT_WEBHOOK_SECRET")??"");
  if(genericSecret.length>=24)providers.add("generic");

  const configuredProviders=[...providers].sort();
  const normalizedIngressConfigured=configValid&&configuredProviders.length>0;

  const mercadoPagoAccessToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
  const mercadoPagoWebhookSecret=String(Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET")??"");
  const mercadoPagoChargeReady=
    LIVE_PAYMENT_PROVIDER_ADAPTERS.has("mercadopago")
    &&mercadoPagoAccessToken.length>=20
    &&!/[\u0000-\u001f\u007f\s]/.test(mercadoPagoAccessToken);
  const mercadoPagoWebhookReady=
    LIVE_PAYMENT_PROVIDER_ADAPTERS.has("mercadopago")
    &&mercadoPagoWebhookSecret.length>=16;
  const mercadoPagoReady=mercadoPagoChargeReady&&mercadoPagoWebhookReady;

  const wooviAuthorization=String(Deno.env.get("WOOVI_WEBHOOK_AUTHORIZATION")??"");
  const wooviCompanyId=String(Deno.env.get("WOOVI_COMPANY_ID")??"").trim();
  const wooviAppId=String(Deno.env.get("WOOVI_APP_ID")??"").trim();
  const wooviApiBase=String(
    Deno.env.get("WOOVI_API_BASE_URL")??"https://api.woovi.com"
  ).trim().replace(/\/$/,"");
  const wooviApiBaseValid=[
    "https://api.woovi.com",
    "https://api.woovi-sandbox.com"
  ].includes(wooviApiBase);
  const wooviWebhookReady=
    LIVE_PAYMENT_PROVIDER_ADAPTERS.has("woovi")
    &&wooviAuthorization.length>=24
    &&wooviCompanyId.length>=6
    &&wooviCompanyId.length<=160;
  const wooviChargeReady=
    LIVE_PAYMENT_PROVIDER_ADAPTERS.has("woovi")
    &&wooviAppId.length>=12
    &&wooviApiBaseValid;
  const wooviReady=wooviWebhookReady&&wooviChargeReady;

  const liveProviders=[
    ...(mercadoPagoReady?["mercadopago"]:[]),
    ...(wooviReady?["woovi"]:[])
  ].sort();
  const activeProviderReady=
    BILLING_PIX_PROVIDER==="mercadopago"
      ?mercadoPagoReady
      :BILLING_PIX_PROVIDER==="woovi"
        ?wooviReady
        :false;

  return {
    configured:normalizedIngressConfigured,
    normalizedIngressConfigured,
    livePspReady:configValid&&activeProviderReady,
    activeBillingProvider:BILLING_PIX_PROVIDER,
    configValid,
    contract:PAYMENT_INGRESS_CONTRACT,
    providerCount:configuredProviders.length,
    providers:configuredProviders,
    liveProviderCount:liveProviders.length,
    liveProviders,
    adapterReadiness:{
      mercadopago:{
        implemented:LIVE_PAYMENT_PROVIDER_ADAPTERS.has("mercadopago"),
        accessTokenConfigured:mercadoPagoChargeReady,
        webhookSecretConfigured:mercadoPagoWebhookReady,
        receiveReady:mercadoPagoWebhookReady,
        chargeReady:mercadoPagoChargeReady,
        ready:mercadoPagoReady,
        events:["order"],
        signature:"HMAC-SHA256",
        authoritativeLookup:"GET /v1/orders/{id}"
      },
      woovi:{
        implemented:LIVE_PAYMENT_PROVIDER_ADAPTERS.has("woovi"),
        webhookAuthorizationConfigured:wooviAuthorization.length>=24,
        companyBound:wooviCompanyId.length>=6&&wooviCompanyId.length<=160,
        appIdConfigured:wooviAppId.length>=12,
        apiBaseValid:wooviApiBaseValid,
        environment:wooviApiBase==="https://api.woovi-sandbox.com"?"sandbox":"production",
        receiveReady:wooviWebhookReady,
        chargeReady:wooviChargeReady,
        ready:wooviReady,
        events:["OPENPIX:TRANSACTION_RECEIVED","OPENPIX:CHARGE_COMPLETED","OPENPIX:CHARGE_EXPIRED","PIX_TRANSACTION_REFUND_SENT_CONFIRMED"],
        signature:"RSA-SHA256"
      }
    },
    endpoint:SUPABASE_URL
      ?SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/billing-payment-webhook"
      :null,
    liveEndpoints:{
      mercadopago:SUPABASE_URL
        ?SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/billing-payment-webhook-mercadopago"
        :null,
      woovi:SUPABASE_URL
        ?SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/billing-payment-webhook-woovi"
        :null,
      merchantPix:SUPABASE_URL
        ?SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/merchant-billing-pix"
        :null
    }
  };
}

async function latestVerifiedWebhookProbe(admin:any,provider:string){
  const freshSince=new Date(Date.now()-24*60*60*1000).toISOString();
  const {data,error}=await admin
    .from("payment_webhook_probes")
    .select("id,provider,status,verified_at,expires_at,requested_at")
    .eq("provider",provider)
    .eq("status","verified")
    .gte("verified_at",freshSince)
    .order("verified_at",{ascending:false})
    .limit(1)
    .maybeSingle();
  if(error)throw error;
  return data??null;
}

async function mercadoPagoBillingProviderHealth(admin:any){
  const readiness=billingPaymentIngressReadiness();
  const endpoint=String(readiness?.liveEndpoints?.mercadopago??"").trim();
  const accessToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
  const webhookSecret=String(Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET")??"");
  const checkedAt=new Date().toISOString();
  const tokenShapeValid=
    accessToken.length>=20&&!/[\u0000-\u001f\u007f\s]/.test(accessToken);
  const webhookSecretConfigured=webhookSecret.length>=16;

  if(!tokenShapeValid||!webhookSecretConfigured||!endpoint){
    return {
      ok:false,
      provider:"mercadopago",
      status:"not_configured",
      checkedAt,
      credentialValid:false,
      chargeReady:tokenShapeValid,
      receiveReady:webhookSecretConfigured,
      webhookSecretConfigured,
      endpoint,
      reason:
        !tokenShapeValid?"MERCADOPAGO_ACCESS_TOKEN_MISSING":
        !webhookSecretConfigured?"MERCADOPAGO_WEBHOOK_SECRET_MISSING":
        "MERCADOPAGO_WEBHOOK_ENDPOINT_MISSING"
    };
  }

  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7000);
  try{
    const response=await fetch("https://api.mercadolibre.com/users/me",{
      method:"GET",
      headers:{
        "Accept":"application/json",
        "Authorization":"Bearer "+accessToken
      },
      signal:controller.signal
    });
    const raw=await response.text();
    if(raw.length>200000){
      return {
        ok:false,provider:"mercadopago",status:"provider_invalid_response",
        checkedAt,credentialValid:response.status!==401,
        chargeReady:false,receiveReady:webhookSecretConfigured,
        webhookSecretConfigured,endpoint,apiStatus:response.status,
        reason:"MERCADOPAGO_RESPONSE_TOO_LARGE"
      };
    }
    if(response.status===401){
      return {
        ok:false,provider:"mercadopago",status:"invalid_credentials",
        checkedAt,credentialValid:false,chargeReady:false,
        receiveReady:webhookSecretConfigured,webhookSecretConfigured,
        endpoint,apiStatus:401,reason:"MERCADOPAGO_ACCESS_TOKEN_REJECTED"
      };
    }
    if(!response.ok){
      return {
        ok:false,provider:"mercadopago",
        status:response.status===429?"rate_limited":"provider_unavailable",
        checkedAt,credentialValid:null,chargeReady:false,
        receiveReady:webhookSecretConfigured,webhookSecretConfigured,
        endpoint,apiStatus:response.status,
        reason:"MERCADOPAGO_CREDENTIAL_HEALTH_HTTP_"+response.status
      };
    }
    let accountId:null|string=null;
    try{
      const payload=raw?JSON.parse(raw):{};
      const id=String(payload?.id??"").trim();
      accountId=id||null;
    }catch{
      return {
        ok:false,provider:"mercadopago",status:"provider_invalid_response",
        checkedAt,credentialValid:true,chargeReady:false,
        receiveReady:webhookSecretConfigured,webhookSecretConfigured,
        endpoint,apiStatus:response.status,reason:"MERCADOPAGO_INVALID_JSON"
      };
    }
    const remoteWebhookProof=await latestVerifiedWebhookProbe(admin,"mercadopago");
    return {
      ok:true,
      provider:"mercadopago",
      status:"healthy",
      checkedAt,
      credentialValid:true,
      chargeReady:true,
      receiveReady:true,
      webhookSecretConfigured:true,
      endpoint,
      endpointConfiguredLocally:true,
      remoteWebhookRegistrationVerified:Boolean(remoteWebhookProof),
      remoteWebhookVerifiedAt:remoteWebhookProof?.verified_at??null,
      remoteWebhookProofFreshHours:24,
      accountBound:accountId!=null,
      apiStatus:response.status,
      reason:null
    };
  }catch(error){
    return {
      ok:false,provider:"mercadopago",status:"provider_unavailable",
      checkedAt,credentialValid:null,chargeReady:false,
      receiveReady:webhookSecretConfigured,webhookSecretConfigured,
      endpoint,
      reason:error instanceof DOMException&&error.name==="AbortError"
        ?"MERCADOPAGO_HEALTH_TIMEOUT"
        :"MERCADOPAGO_HEALTH_FETCH_FAILED"
    };
  }finally{
    clearTimeout(timer);
  }
}


// The financial lab only exercises the provider's TEST credentials. It never
// touches billing requests, receipts, credit ledgers or live merchant orders.

const FINANCE_LAB_PIX_TEST_AMOUNT_CENTS=5000; // Mercado Pago's official test scenario: R$ 50.
function adminFinanceLabConfig(){
  const enabled=String(Deno.env.get("FINANCE_LAB_SANDBOX_ENABLED")??"").trim()==="true";
  const token=String(Deno.env.get("MERCADOPAGO_TEST_ACCESS_TOKEN")??"").trim();
  const payerEmail=String(Deno.env.get("FINANCE_LAB_TEST_PAYER_EMAIL")??"").trim();
  const productionToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
  const tokenConfigured=token.length>=20&&!/[\s\u0000-\u001f\u007f]/.test(token);
  const payerConfigured=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail);
  const distinctToken=tokenConfigured&&(!productionToken||token!==productionToken);
  return {enabled,tokenConfigured,payerConfigured,distinctToken,
    ready:enabled&&tokenConfigured&&payerConfigured&&distinctToken,
    token,payerEmail};
}
// Only vetted status/code pairs may reach the superadmin or structured logs.
// Never return raw Mercado Pago messages: they can contain personal data,
// external references, request payloads or credential-like values.
function adminFinanceLabProviderRejection(order:any,status:number){
  const apiStatus=Number.isInteger(status)&&status>=400&&status<=599?status:502;
  const allowed=new Set([
    "invalid_credentials","forbidden","property_value","invalid_email_for_sandbox","required_properties",
    "unsupported_properties","minimum_properties","json_syntax_error",
    "invalid_order_type","order_builder_without_transactions",
    "invalid_header_value","invalid_header","failed",
    "idempotency_key_already_used","resource_locked","usage_quota_exceeded",
    "idempotency_validation_failed","internal_error",
    "PA_UNAUTHORIZED_RESULT_FROM_POLICIES"
  ]);
  const codes=[
    order?.code,
    typeof order?.error==="object"?order.error?.code:order?.error,
    ...(Array.isArray(order?.errors)?order.errors.slice(0,5).map((item:any)=>item?.code):[]),
    ...(Array.isArray(order?.cause)?order.cause.slice(0,5).map((item:any)=>item?.code):[])
  ];
  const providerCode=codes.find(code=>typeof code==="string"&&allowed.has(code))??null;
  // Examine only provider error DESCRIPTIONS for a small set of known field
  // names. Never return arbitrary descriptions or submitted values: they may
  // include buyer e-mail, external reference or other sensitive information.
  const descriptions=[
    order?.message,order?.error_description,
    typeof order?.error==="object"?order.error?.message:null,
    ...(Array.isArray(order?.errors)?order.errors.slice(0,5).map((item:any)=>item?.message):[]),
    ...(Array.isArray(order?.cause)?order.cause.slice(0,5).map((item:any)=>item?.description??item?.message):[])
  ].filter(value=>typeof value==="string");
  const description=descriptions.join(" ").slice(0,2500);
  const providerField=/(?:\b|[^\w.])payer\.email\b/i.test(description)
    ||/\b(?:payer|buyer)\b.{0,40}\bemail\b/i.test(description)
    ||/\bemail\b.{0,40}\b(?:payer|buyer)\b/i.test(description)
    ?"payer.email"
    :/\bpayer\.first_name\b/i.test(description)?"payer.first_name"
    :/\bconfig\.location\.state_id\b/i.test(description)?"config.location.state_id"
    :/\bexpiration_time\b/i.test(description)?"expiration_time"
    :/\bprocessing_mode\b/i.test(description)?"processing_mode"
    :/\bexternal_reference\b/i.test(description)?"external_reference"
    :null;
  const guidance=apiStatus===400
    ?providerField==="payer.email"||providerCode==="invalid_email_for_sandbox"
      ?"O Mercado Pago rejeitou payer.email. Confira o e-mail da conta compradora de TESTE, as restrições do domínio e se ele é aceito nesta aplicação."
      :providerField
        ?"O Mercado Pago rejeitou o campo "+providerField+". Verifique o valor enviado e os valores permitidos pela Orders API."
        :"A API rejeitou um valor da ordem, mas não identificou publicamente qual campo. Confira o e-mail pagador de TESTE e as propriedades exigidas."
    :apiStatus===401
      ?"A API não aceitou o Access Token de TESTE; confirme a credencial da aplicação usada no Checkout Transparente via Orders."
    :apiStatus===403
      ?"A aplicação não tem autorização para esta operação ou a conta tem restrições; confira as permissões da integração."
    :apiStatus===402
      ?"Uma transação da ordem foi rejeitada; confira o código do provedor antes de tentar novamente."
    :apiStatus===409||apiStatus===423
      ?"A requisição foi bloqueada por idempotência/conflito. Confira no Mercado Pago antes de iniciar outra tentativa."
    :apiStatus===429
      ?"Limite de requisições atingido; aguarde antes de repetir o teste."
    :apiStatus>=500
      ?"O Mercado Pago apresentou uma falha temporária. Confira o histórico antes de iniciar uma nova ordem."
      :"A operação foi recusada pelo provedor; consulte a autorização, o cenário de teste e o código retornado.";
  return {
    apiStatus,providerCode,providerField,
    message:"Mercado Pago: HTTP "+apiStatus+(providerCode?" ("+providerCode+")":"")+". "+guidance
  };
}
// Historical Pix diagnosis: read-only; never expose BR Code or payer data.
// This cannot prove that a PSP/bank will accept a charge. It diagnoses local
// format, value, expiration and mismatched bookkeeping evidence only.
async function adminFinanceLabChargeDiagnostics(admin:any){
  const {data:rows,error}=await admin.from("merchant_billing_provider_charges")
    .select("id,payment_request_id,provider,status,amount_cents,currency,br_code,expires_at,expired_at,created_at,completed_at,last_error_code")
    .order("created_at",{ascending:false}).limit(20);
  if(error)throw new DomainError("FINANCE_LAB_CHARGES_UNAVAILABLE",
    "Não foi possível conferir os registros de cobranças.",503);
  const charges=rows||[];
  const ids=[...new Set(charges.map((row:any)=>String(row.payment_request_id||"")).filter(Boolean))];
  let requests:any[]=[];
  if(ids.length){
    const lookup=await admin.from("merchant_billing_payment_requests")
      .select("id,status,expected_amount_cents,request_kind")
      .in("id",ids).limit(20);
    if(lookup.error)throw new DomainError("FINANCE_LAB_REQUESTS_UNAVAILABLE",
      "Não foi possível conciliar as cobranças com suas solicitações.",503);
    requests=lookup.data||[];
  }
  // Correlate verified charge records with received payment/webhook events.
  // Read only: never replay a webhook or treat its receipt as a settlement.
  let paymentEvents:any[]=[];
  if(ids.length){
    const evidence=await admin.from("merchant_billing_payment_events")
      .select("payment_request_id,provider,status,amount_cents,received_at,applied_at,ignored_at")
      .in("payment_request_id",ids)
      .order("received_at",{ascending:false}).limit(100);
    if(evidence.error)throw new DomainError("FINANCE_LAB_WEBHOOK_EVIDENCE_UNAVAILABLE",
      "Não foi possível consultar os eventos de pagamento para conciliação.",503);
    paymentEvents=evidence.data||[];
  }
  const byRequest=new Map(requests.map((row:any)=>[String(row.id),row]));
  const byEvidence=new Map();
  for(const event of paymentEvents){
    const key=String(event.payment_request_id||"")+"|"+String(event.provider||"");
    if(!byEvidence.has(key))byEvidence.set(key,[]);
    byEvidence.get(key).push(event);
  }
  const now=Date.now();
  const result=charges.map((charge:any)=>{
    const amount=Number(charge.amount_cents);
    const request=byRequest.get(String(charge.payment_request_id||""));
    const requestedAmount=request?Number(request.expected_amount_cents):null;
    const expected=Number.isSafeInteger(amount)&&amount>0?amount:null;
    const raw=String(charge.br_code??"");
    const proof=raw?validatePixBrCode(raw,{expectedAmountCents:expected}):
      {valid:false,reason:"PIX_BR_CODE_MISSING"};
    const timestamp=Date.parse(String(charge.expires_at||""));
    const hasExpiry=Number.isFinite(timestamp);
    const expired=hasExpiry&&timestamp<=now;
    const amountMatches=requestedAmount!=null&&Number.isSafeInteger(requestedAmount)
      &&expected===requestedAmount;
    const status=String(charge.status||"unknown").slice(0,60);
    const issues:string[]=[];
    if(!proof.valid)issues.push(String(proof.reason||"PIX_BR_CODE_INVALID"));
    if(!hasExpiry)issues.push("EXPIRATION_UNKNOWN");
    else if(expired)issues.push("PIX_EXPIRED");
    if(!request)issues.push("REQUEST_MISSING");
    else if(!amountMatches)issues.push("REQUEST_AMOUNT_MISMATCH");
    if(status==="active"&&(expired||!hasExpiry))issues.push("ACTIVE_CHARGE_NOT_PAYABLE");
    const events=byEvidence.get(String(charge.payment_request_id||"")+"|"+String(charge.provider||""))||[];
    const appliedCount=events.filter((event:any)=>Boolean(event.applied_at)).length;
    const ignoredCount=events.filter((event:any)=>Boolean(event.ignored_at)).length;
    const pendingCount=events.length-appliedCount-ignoredCount;
    const webhookAmountMismatch=events.some((event:any)=>{
      const cents=Number(event.amount_cents);
      return Number.isSafeInteger(cents)&&requestedAmount!=null&&cents!==requestedAmount;
    });
    if(webhookAmountMismatch)issues.push("WEBHOOK_AMOUNT_MISMATCH");
    if(status==="completed"&&appliedCount===0)issues.push("SETTLEMENT_EVENT_NOT_FOUND");
    const codeValid=proof.valid===true;
    return {
      chargeId:String(charge.id||""),provider:String(charge.provider||"unknown").slice(0,40),
      status,requestStatus:request?String(request.status||"unknown").slice(0,60):"not_found",
      amountCents:expected,requestedAmountCents:requestedAmount,
      createdAt:charge.created_at,expiresAt:charge.expires_at,completedAt:charge.completed_at,
      codeValid,codeReason:proof.reason??null,expired,hasExpiry,
      amountMatches:request?amountMatches:null,issues,
      webhook:{
        receivedCount:events.length,appliedCount,ignoredCount,
        pendingCount:Math.max(0,pendingCount),
        lastReceivedAt:events[0]?.received_at??null,
        status:appliedCount>0?"applied":ignoredCount>0?"ignored":
          events.length?"received":"none",
        amountMismatch:webhookAmountMismatch
      },
      displayableInPortal:status==="active"&&codeValid&&hasExpiry&&!expired&&amountMatches,
      lastErrorCode:String(charge.last_error_code||"").slice(0,80)||null
    };
  });
  return {ok:true,readOnly:true,scope:"last_20_provider_charges",
    checkedAt:new Date().toISOString(),count:result.length,
    charges:result,
    evidenceLimit:100,
    note:"Webhook recebido não comprova pagamento. Conciliação depende de evento aplicado e prova do PSP."};
}

// Finance Lab: read-only check of ONE locally recorded Pix against the PSP.
// Never credit, approve, reconcile or mutate records from a GET result.
async function adminFinanceLabVerifyProviderCharge(admin:any,actorId:string,body:any){
  const chargeId=String(body?.chargeId??"").trim();
  if(!UUID_RE.test(chargeId)){
    throw new DomainError("FINANCE_LAB_CHARGE_ID_INVALID",
      "Selecione uma cobrança válida do diagnóstico financeiro.",400);
  }
  await enforceApiQuota(admin,{
    userId:actorId,actionName:"admin-finance-provider-verify",
    limit:6,windowSeconds:60
  });
  const {data:charge,error:chargeError}=await admin
    .from("merchant_billing_provider_charges")
    .select("id,payment_request_id,provider,provider_charge_id,provider_transaction_id,correlation_id,amount_cents,status")
    .eq("id",chargeId).maybeSingle();
  if(chargeError)throw new DomainError("FINANCE_LAB_CHARGE_UNAVAILABLE",
    "Não foi possível consultar a cobrança registrada.",503);
  if(!charge)throw new DomainError("FINANCE_LAB_CHARGE_NOT_FOUND",
    "Cobrança não encontrada.",404);
  if(charge.provider!=="mercadopago"){
    throw new DomainError("FINANCE_LAB_PROVIDER_NOT_SUPPORTED",
      "A conferência direta disponível é exclusiva do Mercado Pago.",409);
  }
  const orderId=String(charge.provider_charge_id??"").trim();
  if(!/^[A-Za-z0-9_-]{6,160}$/.test(orderId)){
    throw new DomainError("FINANCE_LAB_PROVIDER_ORDER_MISSING",
      "A cobrança não tem identificação de ordem validável no provedor.",409);
  }
  const {data:request,error:requestError}=await admin
    .from("merchant_billing_payment_requests")
    .select("id,status,expected_amount_cents")
    .eq("id",charge.payment_request_id).maybeSingle();
  if(requestError||!request){
    throw new DomainError("FINANCE_LAB_REQUEST_UNAVAILABLE",
      "A solicitação financeira não pôde ser conferida.",503);
  }
  const amount=Number(charge.amount_cents);
  if(!Number.isSafeInteger(amount)||amount<=0
    ||amount!==Number(request.expected_amount_cents)){
    throw new DomainError("FINANCE_LAB_LOCAL_AMOUNT_MISMATCH",
      "O valor da cobrança diverge da solicitação; requer revisão humana.",409);
  }
  const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
  if(!mercadoPagoConfigured(token)){
    throw new DomainError("FINANCE_LAB_PROVIDER_NOT_CONFIGURED",
      "A consulta ao provedor não está configurada.",503);
  }
  const response=await mercadoPagoFetch(
    "/v1/orders/"+encodeURIComponent(orderId),
    {accessToken:token,method:"GET",timeoutMs:8000}
  );
  if(!response.ok)throw new DomainError("FINANCE_LAB_PROVIDER_LOOKUP_FAILED",
    "O Mercado Pago não confirmou o estado da ordem nesta consulta.",503);
  const order=await readMercadoPagoJson(response);
  const payment=Array.isArray(order?.transactions?.payments)
    ?order.transactions.payments.find((p:any)=>
      String(p?.payment_method?.id??"").toLowerCase()==="pix"
      &&String(p?.payment_method?.type??"").toLowerCase()==="bank_transfer")
    :null;
  // Reconcile identity, amount and transaction before reporting ANY provider
  // state. A returned order ID alone is not enough for financial evidence.
  if(String(order?.id??"")!==orderId
    ||String(order?.external_reference??"")!==String(charge.correlation_id??"")
    ||moneyToCents(order?.total_amount)!==amount
    ||(order?.currency_id&&String(order.currency_id).toUpperCase()!=="BRL")
    ||!payment
    ||!String(payment.id??"").trim()
    ||(payment.amount!=null&&moneyToCents(payment.amount)!==amount)
    ||(charge.provider_transaction_id!=null
      &&String(payment.id??"")!==String(charge.provider_transaction_id))){
    throw new DomainError("FINANCE_LAB_PROVIDER_IDENTITY_MISMATCH",
      "Os identificadores ou valores do provedor divergem da cobrança registrada.",409);
  }
  const providerOrderStatus=String(order.status??"unknown").slice(0,60);
  const providerPaymentStatus=String(payment.status??"unknown").slice(0,60);
  const providerOrderStatusDetail=String(order.status_detail??"").slice(0,80);
  const providerPaymentStatusDetail=String(payment.status_detail??"").slice(0,80);
  // An order and its Pix transaction must agree. A refunded/charged-back or
  // partially-refunded order must never be described as fully processed simply
  // because one nested transaction retains its old "processed" status.
  // A status-only snapshot is never a settlement proof. A sandbox order,
  // unquantified Pix payment, or refund/chargeback evidence must not be
  // presented as a clean processed payment in the superadmin laboratory.
  const providerSandbox=order?.live_mode===false;
  const refundPresent=Array.isArray(order?.transactions?.refunds)
    &&order.transactions.refunds.length>0;
  const paymentAmountMatched=payment.amount!=null
    &&moneyToCents(payment.amount)===amount;
  const adverseStates=new Set(["refunded","partially_refunded","charged_back",
    "chargeback","disputed","in_mediation","reimbursed",
    "canceled","cancelled","failed","expired"]);
  const providerAdverseState=refundPresent||[
    providerOrderStatus,providerPaymentStatus,
    providerOrderStatusDetail,providerPaymentStatusDetail
  ].some(value=>adverseStates.has(value.toLowerCase().trim()));
  const detailsAccredited=[providerOrderStatusDetail,providerPaymentStatusDetail]
    .every(value=>!value||value.toLowerCase().trim()==="accredited");
  const processed=!providerSandbox&&!providerAdverseState
    &&paymentAmountMatched&&detailsAccredited
    &&providerOrderStatus.toLowerCase()==="processed"
    &&providerPaymentStatus.toLowerCase()==="processed";
  return {
    ok:true,source:"mercadopago_order_lookup_v1",readOnly:true,
    chargeId,provider:"mercadopago",checkedAt:new Date().toISOString(),
    localChargeStatus:String(charge.status??"unknown").slice(0,40),
    localRequestStatus:String(request.status??"unknown").slice(0,40),
    providerOrderStatus,providerPaymentStatus,
    providerOrderStatusDetail,providerPaymentStatusDetail,
    providerProcessed:processed,providerAdverseState,
    providerSandbox,refundPresent,paymentAmountMatched,
    identifiersAndAmountMatched:true,
    // Provider state alone is NOT an account statement, webhook or payout.
    settlementVerified:false,creditIssued:false,financialActionTaken:false,
    nextStep:providerSandbox
      ?"Ordem de TESTE: não comprova recebimento nem autoriza crédito real."
      :providerAdverseState
        ?"Há falha, cancelamento, devolução ou contestação no PSP. Investigar antes de qualquer crédito."
        :processed
          ?"Conferir webhook, recebimento e conciliação antes de qualquer crédito."
          :"Aguardar confirmação consistente da ordem e do Pix; não antecipar crédito."
  };
}

async function adminFinanceLabReadiness(admin:any,actorId:string){
  const config=adminFinanceLabConfig();
  const {data,error}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_sandbox_pix_created")
    .order("created_at",{ascending:false}).limit(12);
  if(error)throw error;
  return {ok:true,mode:"sandbox",provider:"mercadopago",
    configured:config.ready,
    prerequisites:{
      enabled:config.enabled,tokenConfigured:config.tokenConfigured,
      payerConfigured:config.payerConfigured,distinctToken:config.distinctToken
    },
    officialTestAmountCents:FINANCE_LAB_PIX_TEST_AMOUNT_CENTS,
    recentTests:(data||[]).filter((row:any)=>
      /^[A-Za-z0-9_-]{10,120}$/.test(String(row.target_id||""))
    ).map((row:any)=>({
      orderId:String(row.target_id||""),
      amountCents:Number(row.metadata?.amountCents||0),
      createdAt:row.created_at,
      providerStatus:String(row.metadata?.providerStatus||"unknown")
    })),
    checkedAt:new Date().toISOString()
  };
}
async function adminFinanceLabCheckSandboxOrder(admin:any,actorId:string,body:any){
  const orderId=String(body?.orderId||"").trim();
  if(!/^[A-Za-z0-9_-]{10,120}$/.test(orderId)){
    throw new DomainError("FINANCE_LAB_INVALID_ORDER_ID","Identificador de ordem de teste inválido.",400);
  }
  const {data:proof,error}=await admin.from("platform_admin_audit")
    .select("target_id,metadata").eq("actor_user_id",actorId)
    .eq("action","finance_lab_sandbox_pix_created").eq("target_id",orderId)
    // A retried idempotent order can create repeated audit evidence. Choose
    // one recent record instead of failing a maybeSingle cardinality check.
    .order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error)throw error;
  if(!proof||proof.metadata?.mode!=="sandbox"||Number(proof.metadata?.amountCents)!==FINANCE_LAB_PIX_TEST_AMOUNT_CENTS){
    throw new DomainError("FINANCE_LAB_ORDER_NOT_OWNED","Ordem não pertence aos testes deste administrador.",403);
  }
  const config=adminFinanceLabConfig();
  if(!config.ready)throw new DomainError("FINANCE_LAB_TEST_CREDENTIALS_REQUIRED",
    "Credenciais próprias de TESTE ainda indisponíveis.",409);
  const response=await mercadoPagoFetch("/v1/orders/"+encodeURIComponent(orderId),{
    accessToken:config.token,method:"GET"
  });
  const order=await readMercadoPagoJson(response);
  if(!response.ok)throw new DomainError("FINANCE_LAB_ORDER_STATUS_FAILED",
    "O provedor não confirmou o estado desta ordem de teste.",502);
  if(String(order?.id||"")!==orderId
    ||moneyToCents(order?.total_amount)!==FINANCE_LAB_PIX_TEST_AMOUNT_CENTS
    ||String(order?.external_reference||"")!==String(proof.metadata?.externalReference||"")){
    throw new DomainError("FINANCE_LAB_ORDER_MISMATCH",
      "Os dados retornados pelo provedor não correspondem à ordem auditada.",409);
  }
  const payments=Array.isArray(order?.transactions?.payments)?order.transactions.payments:[];
  const payment=payments.find((x:any)=>
    String(x?.payment_method?.id??"").toLowerCase()==="pix"
    &&(!x?.payment_method?.type
      ||String(x.payment_method.type).toLowerCase()==="bank_transfer"));
  // The Orders API may omit live_mode and the ticket_url from a later GET,
  // even though both parties were already verified at order creation.
  // This audit is issued ONLY after a non-live flag or actual /sandbox/
  // ticket, valid Pix BR code (or approved APRO), amount and reference.
  // Never reclassify an arbitrary order as sandbox based on ID/token name.
  const trustedCreation=proof?.metadata?.provider==="mercadopago"
    &&proof?.metadata?.mode==="sandbox"
    &&(proof?.metadata?.pixCodeAvailable===true||proof?.metadata?.testApproved===true)
    &&/^tamao-finlab-[a-f0-9]{40}$/.test(String(proof?.metadata?.externalReference??""));
  const ticket=String(payment?.payment_method?.ticket_url??"").trim();
  const sandboxUrl=safeMercadoPagoUrl(ticket);
  const ticketProvesSandbox=Boolean(sandboxUrl
    &&new URL(sandboxUrl).pathname.toLowerCase().includes("/sandbox/"));
  const getterExplicitlyLive=order?.live_mode===true;
  const ticketExplicitlyNotSandbox=Boolean(ticket&&!ticketProvesSandbox);
  if(!trustedCreation||!payment||getterExplicitlyLive
    ||(ticketExplicitlyNotSandbox&&order?.live_mode!==false)){
    throw new DomainError("FINANCE_LAB_NOT_VERIFIED_SANDBOX",
      "A consulta não comprovou a identidade e o ambiente de teste da ordem.",409);
  }
  return {ok:true,mode:"sandbox",orderId,
    amountCents:FINANCE_LAB_PIX_TEST_AMOUNT_CENTS,
    orderStatus:String(order?.status||"unknown").slice(0,80),
    paymentStatus:String(payment?.status||"unknown").slice(0,80),
    paymentStatusDetail:String(payment?.status_detail||"").slice(0,100),
    // The test provenance is the authenticated, identity-matched server-side
    // creation audit. A simulated PSP approval is not settlement or receipt.
    environmentProof:order?.live_mode===false?"provider_non_live"
      :ticketProvesSandbox?"provider_sandbox_ticket":"audited_sandbox_creation",
    paymentSimulated:true,settlementVerified:false,
    checkedAt:new Date().toISOString(),
    credited:false
  };
}

async function adminFinanceLabSandboxPix(admin:any,actorId:string,body:any,req:Request){
  const config=adminFinanceLabConfig();
  if(!config.ready){
    throw new DomainError("FINANCE_LAB_TEST_CREDENTIALS_REQUIRED",
      "Configure credenciais e conta pagadora de TESTE específicas para ativar o laboratório Pix.",409);
  }
  const amount=body?.amountCents;
  if(amount!==FINANCE_LAB_PIX_TEST_AMOUNT_CENTS){
    throw new DomainError("FINANCE_LAB_TEST_AMOUNT_FIXED",
      "O teste oficial Pix do Mercado Pago usa R$ 50,00. Valores livres estão disponíveis somente na simulação.",400);
  }
  const key=String(req.headers.get("Idempotency-Key")??"").trim();
  if(key.length<12||key.length>100||!/^[a-zA-Z0-9._:-]+$/.test(key)){
    throw new DomainError("INVALID_IDEMPOTENCY_KEY","Informe uma chave de operação válida.",400);
  }
  // Orders API external_reference: 1-64 chars; letters, digits, "_" and "-" only.
  // Hash the full idempotency key: stable on retry, no lossy punctuation rewrite.
  const externalReference="tamao-finlab-"+(await sha256Hex(key)).slice(0,40);
  const formatted=(amount/100).toFixed(2);
  const response=await mercadoPagoFetch("/v1/orders",{
    accessToken:config.token,method:"POST",idempotencyKey:key,
    body:{
      type:"online",total_amount:formatted,external_reference:externalReference,
      processing_mode:"automatic",
      transactions:{payments:[{
        amount:formatted,payment_method:{id:"pix",type:"bank_transfer"}
      }]},
      payer:{email:config.payerEmail,first_name:"APRO"}
    }
  });
  const order=await readMercadoPagoJson(response);
  if(!response.ok){
    const diagnosis=adminFinanceLabProviderRejection(order,response.status);
    // Safe operational evidence only: never log token, payer, body or response.
    console.warn("FINANCE_LAB_SANDBOX_PROVIDER_REJECTED",diagnosis.apiStatus,diagnosis.providerCode??"unknown",diagnosis.providerField??"unspecified");
    return {ok:false,mode:"sandbox",provider:"mercadopago",
      error:"FINANCE_LAB_SANDBOX_PROVIDER_REJECTED",
      ...diagnosis};
  }
  const payment=Array.isArray(order?.transactions?.payments)
    ?order.transactions.payments.find((x:any)=>String(x?.payment_method?.id??"").toLowerCase()==="pix")
    :null;
  const method=payment?.payment_method??{};
  const brCode=String(method?.qr_code??"");
  const sandboxUrl=safeMercadoPagoUrl(method?.ticket_url);
  // Never infer sandbox from a test-named token alone: require non-live
  // metadata or an actual /sandbox/ URL from Mercado Pago.
  const verifiedSandbox=order?.live_mode===false
    ||Boolean(sandboxUrl&&new URL(sandboxUrl).pathname.toLowerCase().includes("/sandbox/"));
  const valid=brCode?validatePixBrCode(brCode,{expectedAmountCents:amount})
    :{valid:false,reason:"PIX_BR_CODE_MISSING"};
  const returnedAmount=moneyToCents(order?.total_amount);
  const orderStatus=String(order?.status??"").toLowerCase();
  const paymentStatus=String(payment?.status??"").toLowerCase();
  const providerTestApproved=orderStatus==="processed"
    &&["approved","processed"].includes(paymentStatus);
  const pixMethod=method?.id==="pix"&&method?.type==="bank_transfer";
  // The provider's documented APRO test can be auto-approved before its
  // response reaches us. That response can have no QR code. Accept a
  // NON-PAYABLE result only with explicit sandbox proof and BOTH final states.
  // Incomplete orders still need a valid, amount-bound Pix BR Code.
  if(!verifiedSandbox||!pixMethod||returnedAmount!==amount
    ||String(order?.external_reference??"")!==externalReference
    ||!/^[A-Za-z0-9_-]{10,120}$/.test(String(order?.id??""))
    ||!(valid.valid||(!brCode&&providerTestApproved))){
    throw new DomainError("FINANCE_LAB_NOT_VERIFIED_SANDBOX",
      "O provedor não confirmou ambiente de TESTE, referência, pagamento ou valor. Nenhum Pix será exibido.",409);
  }
  const {error:auditError}=await admin.from("platform_admin_audit").insert({
    actor_user_id:actorId,action:"finance_lab_sandbox_pix_created",
    target_type:"financial_lab_sandbox",target_id:String(order.id).slice(0,240),
    metadata:{provider:"mercadopago",amountCents:amount,mode:"sandbox",
      externalReference,providerStatus:String(order?.status??"unknown").slice(0,80),
      testApproved:providerTestApproved,pixCodeAvailable:valid.valid===true}
  });
  if(auditError)throw auditError;
  return {ok:true,mode:"sandbox",provider:"mercadopago",amountCents:amount,
    orderId:String(order.id),
    reference:externalReference,orderStatus:String(order?.status??"unknown"),
    paymentStatus:String(payment?.status??"unknown"),providerTestApproved,
    pixCodeAvailable:valid.valid===true,credited:false,
    brCode:valid.valid===true?brCode:"",expiresAt:null,paymentLinkUrl:sandboxUrl,
    message:providerTestApproved
      ?"Mercado Pago aprovou o cenário APRO de TESTE. Resultado NÃO PAGÁVEL e sem crédito TAMÃO."
      :"Pix exclusivamente de TESTE; não pagável por bancos reais e sem créditos TAMÃO."};
}

// ADMIN FINANCIAL LAB — a real Pix for manual, supervised validation only.
// This is NOT a sale, package payment, receipt, wallet credit or settlement.
// A deterministic primary key in the EXISTING admin audit provides durable
// idempotency across HTTP retries, even when the Mercado Pago reply is lost.
const FINANCE_LAB_LIVE_MIN_CENTS=100;
const FINANCE_LAB_LIVE_MAX_CENTS=500;
const FINANCE_LAB_LIVE_REFERENCE_PREFIX="tamao-finlab-live-";
function adminFinanceLabLiveAuditId(digest:string){
  return digest.slice(0,8)+"-"+digest.slice(8,12)+"-4"+
    digest.slice(13,16)+"-8"+digest.slice(17,20)+"-"+digest.slice(20,32);
}
// V1.919 — module-specific financial evidence inventory, read-only.
// Counts are operational signals, NOT bank settlement or a module homologation.
// No merchant, buyer, driver or real product needs to be created for this check.
async function adminFinanceHomologationModules(admin:any,actorId:string){
  const tables={
    couponInvoices:"clube_coupon_paid_invoices",
    couponIssuances:"clube_coupon_paid_issuances",
    couponRefundRequests:"clube_coupon_refund_requests_v1_814",
    mobilityInvoices:"mobility_fee_pix_invoices_v1_837",
    mobilityProviderEvidence:"mobility_fee_pix_evidence_v1_837",
    mobilityPrepaidLots:"mobility_fee_prepaid_lots_v1_838",
    merchantCharges:"merchant_billing_provider_charges",
    merchantBillingEvents:"merchant_billing_payment_events",
    orderPaymentAttempts:"merchant_sale_payment_attempts",
    orderPaymentVerifications:"merchant_sale_payment_verifications",
    adsCheckouts:"ads_independent_checkouts_v1_886",
    adsPaymentEvents:"ads_independent_payment_events_v1_886",
    adsRefundExecutions:"ads_independent_refund_executions_v1_888",
    welcomeMobilityUses:"mobility_welcome_uses_v1_833",
    professionalAdsLedger:"discovery_advertising_daily_ledger"
  };
  const entries=await Promise.all(Object.entries(tables).map(async ([key,table])=>{
    const {count,error}=await admin.from(table).select("*",{count:"exact",head:true});
    if(error||!Number.isSafeInteger(count)||count<0)
      throw new DomainError("FINANCE_HOMOLOGATION_EVIDENCE_UNAVAILABLE",
        "Não foi possível conferir as evidências financeiras de todos os módulos.",503);
    return [key,count];
  }));
  const counts=Object.fromEntries(entries);
  // V1.921: immutable referral payout tables deliberately deny direct
  // SELECT to service_role. Use a role-checked aggregate in a private schema,
  // never weaken their grants or expose payment/beneficiary records.
  const {data:referralStats,error:referralError}=await admin.rpc(
    "admin_finance_referral_counts_v1_921",{p_actor:actorId});
  if(referralError||referralStats?.source!=="admin_finance_referral_counts_v1_921"||
     referralStats?.readOnly!==true||
     !["claims","observations","bankEvidence"].every(k=>
       Number.isSafeInteger(referralStats?.[k])&&referralStats[k]>=0)||
     referralStats.bankEvidence>referralStats.observations)
    throw new DomainError("FINANCE_HOMOLOGATION_REFERRAL_UNAVAILABLE",
      "Não foi possível conferir as evidências protegidas de benefícios e comissões.",503);
  // Read-only, exact status filters. A completed/provider event alone is NOT
  // proof of bank settlement, nor evidence that a related entitlement was issued.
  const indicators=[
    ["couponPaid","clube_coupon_paid_invoices","status","paid"],
    ["couponRefunded","clube_coupon_paid_invoices","status","refunded"],
    ["couponNetVerified","clube_coupon_paid_invoices","net_proceeds_verified_at",null],
    ["mobilityPaid","mobility_fee_pix_invoices_v1_837","status","paid"],
    ["merchantCompleted","merchant_billing_provider_charges","status","completed"],
    ["orderApproved","merchant_sale_payment_attempts","status","approved"],
    ["adsApproved","ads_independent_checkouts_v1_886","status","payment_approved"],
    ["adsPaymentApproved","ads_independent_payment_events_v1_886","provider_status","approved"],
    ["professionalBilledDays","discovery_advertising_daily_ledger",null,null],
    ["professionalActiveTerms","discovery_advertising_terms","enabled",true],
    ["merchantCredits","merchant_billing_auto_applications","request_kind","package_purchase"]
  ];
  const verifiedIndicators=await Promise.all(indicators.map(async ([key,table,field,value])=>{
    let query=admin.from(table).select("*",{count:"exact",head:true});
    query=field==="net_proceeds_verified_at"?query.not(field,"is",null).eq("status","paid"):
      field?query.eq(field,value):query;
    if(key==='professionalActiveTerms')query=query.eq('vertical','professionals');
    const {count,error}=await query;
    if(error||!Number.isSafeInteger(count)||count<0)
      throw new DomainError("FINANCE_HOMOLOGATION_STATUS_UNAVAILABLE",
        "Não foi possível conferir os status financeiros dos módulos.",503);
    return [key,count];
  }));
  const indicatorsCount={...Object.fromEntries(verifiedIndicators),referralBankEvidence:referralStats.bankEvidence};
  const labHistory=await adminFinanceLabLiveHistory(admin,actorId);
  const [coupon,mobility,ads]=await Promise.all([
    admin.from("clube_coupon_paid_packages").select(
      "package_key,sale_enabled,funding_verified,legal_terms_verified,redeem_settlement_verified"
    ).eq("package_key","all_products_3x5_sponsor").maybeSingle(),
    admin.from("mobility_billing_plans_v1_826").select(
      "plan_key,purchase_enabled"
    ).eq("billing_mode","prepaid").limit(10),
    admin.from("ads_independent_sales_controls_v1_886")
      .select("sales_enabled").eq("singleton",true).maybeSingle()
  ]);
  if(coupon.error||mobility.error||ads.error||!Array.isArray(mobility.data))
    throw new DomainError("FINANCE_HOMOLOGATION_CONFIG_UNAVAILABLE",
      "As configurações comerciais não puderam ser verificadas.",503);
  const couponConfigured=coupon.data?.sale_enabled===true
    &&coupon.data?.funding_verified===true
    &&coupon.data?.legal_terms_verified===true
    &&coupon.data?.redeem_settlement_verified===true;
  const prepaidPlans=mobility.data.filter((p:any)=>p.purchase_enabled===true).length;
  const list=[
    {key:"coupons",configured:couponConfigured,counts:{
      invoices:counts.couponInvoices,issuances:counts.couponIssuances,
      refunds:counts.couponRefundRequests}},
    {key:"mobility",configured:prepaidPlans>0,counts:{
      plans:prepaidPlans,invoices:counts.mobilityInvoices,
      providerEvidence:counts.mobilityProviderEvidence,lots:counts.mobilityPrepaidLots}},
    {key:"merchants",configured:false,counts:{
      charges:counts.merchantCharges,events:counts.merchantBillingEvents,
      appliedCredits:indicatorsCount.merchantCredits}},
    {key:"orders",configured:false,counts:{
      attempts:counts.orderPaymentAttempts,verifications:counts.orderPaymentVerifications}},
    {key:"advertising",configured:ads.data?.sales_enabled===true,counts:{
      checkouts:counts.adsCheckouts,paymentEvents:counts.adsPaymentEvents,
      refunds:counts.adsRefundExecutions}},
    {key:"benefits",configured:false,counts:{
      payoutClaims:referralStats.claims,
      providerObservations:referralStats.observations,
      mobilityWelcomeUses:counts.welcomeMobilityUses}},
    {key:"professional_ads",configured:false,counts:{
      billedDays:counts.professionalAdsLedger,activeTerms:indicatorsCount.professionalActiveTerms}}
  ];
  let assessed;
  try{
    assessed=evaluateFinanceHomologationEvidence(list,indicatorsCount,labHistory);
    assessed=applyFinanceReceiptProgress(assessed,await readFinanceReceiptProgress(admin,actorId));
  }catch{
    throw new DomainError("FINANCE_HOMOLOGATION_ASSESSMENT_INVALID",
      "Não foi possível validar as evidências dos módulos.",503);
  }
  // The full Pix history, including payable QR codes, remains only in the
  // existing protected Lab. Return bounded module diagnostics without IDs.
  return {source:"admin_finance_homologation_modules_v1_919",readOnly:true,
    paymentsCreated:0,moneyMoved:false,merchantRequiredForLab:false,
    proofScope:"counts_and_configuration_only",assessmentVersion:"v1.920",
    receiptProofScope:"same_receipt_entitlement_and_net",
    labRecentCount:labHistory.length,
    checkedAt:new Date().toISOString(),modules:assessed};
}
async function adminFinanceLabLiveHistory(admin:any,actorId:string){
  const {data,error}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_created")
    .order("created_at",{ascending:false}).limit(6);
  if(error)throw error;
  const recent=(data||[]).filter((row:any)=>
    /^[A-Za-z0-9_-]{10,120}$/.test(String(row.target_id||""))
    &&row.metadata?.mode==="live"
    &&row.metadata?.liveModeConfirmed===true
    &&Number.isSafeInteger(Number(row.metadata?.amountCents))
  ).map((row:any)=>({
    orderId:String(row.target_id),amountCents:Number(row.metadata.amountCents),
    testPurpose:String(row.metadata.testPurpose||"gateway"),
    createdAt:row.created_at
  }));
  if(!recent.length)return recent;
  // Reuse signed, server-side Mercado Pago callbacks in the EXISTING audit.
  // Never call the PSP or create/settle financial entries while listing orders.
  const {data:events,error:eventError}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_webhook")
    .in("target_id",recent.map((row:any)=>row.orderId))
    .order("created_at",{ascending:false}).limit(120);
  if(eventError)return recent.map((row:any)=>({
    ...row,webhookEvidence:"unavailable",webhookObservedAt:null,
    settlementVerified:false
  }));
  const latest=new Map();
  // Descending time: the newest recorded callback wins over an older paid
  // state, including a later refund/chargeback. Invalid latest proof may NOT
  // be skipped to display a stale paid event.
  for(const event of events||[]){
    const id=String(event.target_id||"");
    if(!latest.has(id))latest.set(id,event);
  }
  return recent.map((row:any)=>{
    const event=latest.get(row.orderId);
    const proof=event?.metadata;
    let webhookEvidence="none";
    if(event){
      const verified=proof?.signed===true&&proof?.mode==="live"
        &&proof?.provider==="mercadopago"
        &&Number(proof?.amountCents)===row.amountCents
        &&Number.isFinite(Date.parse(String(event.created_at||"")))
        &&Date.parse(String(event.created_at))>=Date.parse(String(row.createdAt||""));
      webhookEvidence=!verified?"unverified":
        proof.reversal===true?"reversal":
        proof.reversal===false&&proof.providerProcessed===true
          &&proof.orderStatus==="processed"&&proof.paymentStatus==="processed"
          ?"psp_processed":"pending";
    }
    return {...row,webhookEvidence,
      webhookObservedAt:event?.created_at??null,settlementVerified:false};
  });
}
async function adminFinanceLabLiveReadiness(admin:any,actorId:string){
  // Audit history must not disappear when the PSP health check is unavailable.
  const recent=await adminFinanceLabLiveHistory(admin,actorId);
  let provider=null;
  let providerCheckFailed=false;
  try{provider=await mercadoPagoBillingProviderHealth(admin);}
  catch{providerCheckFailed=true;}
  return {ok:true,mode:"live",provider:"mercadopago",readOnly:true,
    providerCheckFailed,
    accountBound:provider?.accountBound===true,
    providerReady:provider?.ok===true&&provider?.chargeReady===true,
    webhookConfigured:provider?.receiveReady===true,
    remoteWebhookVerified:provider?.remoteWebhookRegistrationVerified===true,
    recent,allowedAmountMinCents:FINANCE_LAB_LIVE_MIN_CENTS,
    allowedAmountMaxCents:FINANCE_LAB_LIVE_MAX_CENTS,
    noCommercialActivation:true,checkedAt:new Date().toISOString()};
}
// V1.924 — one outstanding real Pix per superadmin. Previous attempts may
// release the gate only after their signed callback AND a fresh, exact PSP GET.
// Incomplete/recovered/ambiguous intents still fail closed. No money is moved.
async function adminFinanceLabLivePriorCompleted(admin:any,actorId:string,prior:any[]){
  if(!prior.length)return true;
  const block=()=>new DomainError("FINANCE_LAB_LIVE_ALREADY_ISSUED",
    "O Pix anterior ainda não foi comprovado como processado. Consulte a ordem existente antes de emitir outro.",409);
  const since=new Date(Date.now()-25*60*60*1000).toISOString();
  const {data:created,error:createdError}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_created")
    .gte("created_at",since)
    .order("created_at",{ascending:false}).limit(20);
  if(createdError)throw createdError;
  const ids=[];
  for(const item of prior){
    const matches=(created||[]).filter((row:any)=>
      row.metadata?.mode==="live"&&row.metadata?.liveModeConfirmed===true
      &&row.metadata?.externalReference===item.target_id
      &&Number(row.metadata?.amountCents)===Number(item.metadata?.amountCents)
      &&String(row.metadata?.testPurpose||"gateway")===
        String(item.metadata?.testPurpose||"gateway")
      &&/^[A-Za-z0-9_-]{10,120}$/.test(String(row.target_id||"")));
    if(matches.length!==1)throw block();
    ids.push({orderId:String(matches[0].target_id),amount:Number(item.metadata?.amountCents),
      createdAt:matches[0].created_at});
  }
  if(ids.length>11||new Set(ids.map(x=>x.orderId)).size!==ids.length)throw block();
  const {data:events,error:eventError}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_webhook")
    .in("target_id",ids.map(x=>x.orderId))
    .order("created_at",{ascending:false}).limit(120);
  if(eventError)throw eventError;
  for(const item of ids){
    // Only the NEWEST signed/unsigned callback for this order may decide;
    // never skip a newer reversal or invalid signature.
    const last=(events||[]).find((evt:any)=>evt.target_id===item.orderId);
    const proof=last?.metadata||{};
    if(!last||proof.signed!==true||proof.mode!=="live"||
      proof.provider!=="mercadopago"||
      Number(proof.amountCents)!==item.amount||
      proof.providerProcessed!==true||proof.reversal!==false||
      proof.orderStatus!=="processed"||proof.paymentStatus!=="processed"||
      Date.parse(String(last.created_at||""))<Date.parse(String(item.createdAt||"")))
      throw block();
    // PSP identity, exact payment ID/amount, and reversal are revalidated
    // against the original audited order. This is a GET, never a POST.
    const verified=await adminFinanceLabLiveCheck(admin,actorId,{orderId:item.orderId});
    if(verified?.providerProcessed!==true||verified.paymentAmountMatched!==true||
      verified.webhookProcessed!==true||verified.reversalObserved!==false||
      verified.credited!==false||verified.settlementVerified!==false)
      throw block();
  }
  return true;
}
async function adminFinanceLabLivePix(admin:any,actorId:string,email:string,body:any,req:Request){
  const amount=body?.amountCents;
  const testPurpose=String(body?.testPurpose??"gateway").trim();
  if(!["gateway","coupons","mobility","merchants","orders","advertising",
       "benefits","professional_ads"].includes(testPurpose))
    throw new DomainError("FINANCE_LAB_TEST_PURPOSE_INVALID",
      "Selecione um módulo válido para o ensaio Pix.",400);
  if(!Number.isSafeInteger(amount)
    ||amount<FINANCE_LAB_LIVE_MIN_CENTS||amount>FINANCE_LAB_LIVE_MAX_CENTS
    ||body?.authorization!=="GERAR_PIX_REAL"){
    throw new DomainError("FINANCE_LAB_LIVE_CONSENT_REQUIRED",
      "Confirme expressamente um Pix real entre R$ 1,00 e R$ 5,00.",400);
  }
  const payerEmail=String(email||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)){
    throw new DomainError("FINANCE_LAB_LIVE_PAYER_REQUIRED",
      "A conta de administrador precisa de e-mail válido.",409);
  }
  const key=String(req.headers.get("Idempotency-Key")||"").trim();
  if(key.length<12||key.length>100||!/^[a-zA-Z0-9._:-]+$/.test(key)){
    throw new DomainError("INVALID_IDEMPOTENCY_KEY",
      "Chave de emissão de Pix ausente ou inválida.",400);
  }
  await enforceApiQuota(admin,{userId:actorId,
    actionName:"admin-finance-live-pix-create",limit:3,windowSeconds:3600});
  const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")||"").trim();
  if(!mercadoPagoConfigured(token)
    ||String(Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET")||"").trim().length<16){
    throw new DomainError("FINANCE_LAB_LIVE_NOT_CONFIGURED",
      "As credenciais de produção e o webhook devem estar configurados.",503);
  }
  const digest=await sha256Hex(actorId+"|"+key);
  const intentId=adminFinanceLabLiveAuditId(digest);
  const reference=FINANCE_LAB_LIVE_REFERENCE_PREFIX+digest.slice(0,40);
  const since=new Date(Date.now()-25*60*60*1000).toISOString();
  // Never create a second operational Pix while another operator-issued
  // intent is inside its 24-hour payment window. Ambiguous PSP responses
  // must be retried with the SAME key, not replaced with a new order.
  const {data:intents,error:intentsError}=await admin.from("platform_admin_audit")
    .select("id,target_id,metadata,created_at")
    .eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_intent")
    .gte("created_at",since)
    .order("created_at",{ascending:false}).limit(12);
  if(intentsError)throw intentsError;
  // A bounded audit window protects against uncontrolled live billing even
  // when all previous tests were processed. Never truncate an unknown intent.
  if((intents||[]).length>=12)
    throw new DomainError("FINANCE_LAB_LIVE_LIMIT_REACHED",
      "Limite de ensaios reais recentes alcançado. Não gere outro Pix agora.",429);
  await adminFinanceLabLivePriorCompleted(admin,actorId,
    (intents||[]).filter((item:any)=>item.id!==intentId));
  const intent=(intents||[]).find((item:any)=>item.id===intentId);
  if(intent&&(intent.target_id!==reference
    ||Number(intent.metadata?.amountCents)!==amount
    ||String(intent.metadata?.testPurpose||"gateway")!==testPurpose)){
    throw new DomainError("FINANCE_LAB_LIVE_IDEMPOTENCY_CONFLICT",
      "Esta tentativa já foi usada com outro valor.",409);
  }
  const readiness=await mercadoPagoBillingProviderHealth(admin);
  if(readiness?.ok!==true||readiness.accountBound!==true
    ||readiness.remoteWebhookRegistrationVerified!==true){
    throw new DomainError("FINANCE_LAB_LIVE_PROVIDER_NOT_READY",
      "Conta de produção ou prova recente do webhook não foram confirmadas.",409);
  }
  // The real laboratory uses the same authorized receiver as every own-revenue module.
  // A failed identity check must never leave a new audit intent or emit a Pix.
  if(!await platformMercadoPagoIssuanceAllowed((key:string)=>Deno.env.get(key),token))
    throw new DomainError("PLATFORM_RECEIVER_UNVERIFIED",
      "A conta recebedora central do TAMÃO não foi confirmada. Nenhum novo Pix foi emitido.",503);
  if(!intent){
    const {error:audited}=await admin.from("platform_admin_audit").insert({
      id:intentId,actor_user_id:actorId,action:"finance_lab_live_pix_intent",
      target_type:"financial_lab_live",target_id:reference,
      metadata:{provider:"mercadopago",mode:"live",amountCents:amount,
        testPurpose,commercialPurchase:false}
    });
    if(audited&&audited.code!=="23505")throw audited;
  }
  const formatted=(amount/100).toFixed(2);
  const response=await mercadoPagoFetch("/v1/orders",{
    accessToken:token,method:"POST",idempotencyKey:"tamao-live-"+digest.slice(0,48),
    body:{type:"online",total_amount:formatted,external_reference:reference,
      processing_mode:"automatic",
      transactions:{payments:[{amount:formatted,
        payment_method:{id:"pix",type:"bank_transfer"}}]},
      payer:{email:payerEmail}}
  });
  const order=await readMercadoPagoJson(response);
  if(!response.ok){
    const diagnosis=adminFinanceLabProviderRejection(order,response.status);
    return {ok:false,mode:"live",provider:"mercadopago",
      error:"FINANCE_LAB_LIVE_PROVIDER_REJECTED",...diagnosis};
  }
  const payment=Array.isArray(order?.transactions?.payments)
    ?order.transactions.payments.find((p:any)=>
      p?.payment_method?.id==="pix"&&p?.payment_method?.type==="bank_transfer"):null;
  const brCode=String(payment?.payment_method?.qr_code||"");
  const ticket=safeMercadoPagoUrl(payment?.payment_method?.ticket_url);
  const expiresAt=mercadoPagoPixDeadline(order,payment,new Date().toISOString());
  const valid=brCode?validatePixBrCode(brCode,{expectedAmountCents:amount}):
    {valid:false};
  if(order?.live_mode===false
    ||String(order?.id||"").length<10||!/^[A-Za-z0-9_-]{10,120}$/.test(String(order.id))
    ||String(order.external_reference||"")!==reference
    ||moneyToCents(order.total_amount)!==amount
    ||(order.currency_id&&order.currency_id!=="BRL")
    ||!String(payment?.id||"").trim()
    ||(payment?.amount!=null&&moneyToCents(payment.amount)!==amount)
    ||String(order?.status||"").toLowerCase()!=="action_required"
    ||String(payment?.status||"").toLowerCase()!=="action_required"
    ||!valid.valid||!expiresAt
    ||(ticket&&new URL(ticket).pathname.toLowerCase().includes("/sandbox/"))){
    throw new DomainError("FINANCE_LAB_LIVE_RESPONSE_UNVERIFIED",
      "O provedor não comprovou Pix REAL pendente, identidade, valor e validade. Nada será exibido.",409);
  }
  const createdId=adminFinanceLabLiveAuditId(
    await sha256Hex("tamao-live-created|"+String(order.id)));
  const {error:createdError}=await admin.from("platform_admin_audit").insert({
    id:createdId,actor_user_id:actorId,action:"finance_lab_live_pix_created",
    target_type:"financial_lab_live",target_id:String(order.id),
    metadata:{provider:"mercadopago",mode:"live",amountCents:amount,
      testPurpose,commercialPurchase:false,
      externalReference:reference,paymentId:String(payment.id),
      expiresAt,liveModeConfirmed:true}
  });
  if(createdError&&createdError.code!=="23505")throw createdError;
  return {ok:true,mode:"live",provider:"mercadopago",amountCents:amount,
    testPurpose,commercialPurchase:false,
    orderId:String(order.id),paymentId:String(payment.id),expiresAt,
    brCode, paymentLinkUrl:ticket,providerStatus:"action_required",
    settlementVerified:false,webhookVerified:false,credited:false,
    warning:"PIX REAL. Confira nome e conta beneficiária no aplicativo do banco antes de pagar."};
}
// Recovery is a GET-only Mercado Pago lookup of a SINGLE previously audited
// operator intent. It NEVER calls POST /v1/orders or creates a second charge.
// The matching order must be independently checked by ID and Pix BR payload.
async function adminFinanceLabRecoverLivePix(admin:any,actorId:string,body:any={}){
  const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
  if(!mercadoPagoConfigured(token)){
    throw new DomainError("FINANCE_LAB_LIVE_NOT_CONFIGURED",
      "Credencial de produção indisponível.",503);
  }
  const since=new Date(Date.now()-25*3600_000).toISOString();
  const {data:intents,error:intentsError}=await admin.from("platform_admin_audit")
    .select("id,target_id,metadata,created_at")
    .eq("actor_user_id",actorId).eq("action","finance_lab_live_pix_intent")
    .gte("created_at",since).order("created_at",{ascending:false}).limit(12);
  if(intentsError)throw intentsError;
  if(!Array.isArray(intents)||intents.length!==1){
    return {ok:true,mode:"live",found:false,readOnlyProvider:true,
      reason:"NO_SINGLE_RECOVERABLE_INTENT",credited:false};
  }
  const intent=intents[0];
  const reference=String(intent.target_id??"");
  const amount=Number(intent.metadata?.amountCents);
  if(!/^tamao-finlab-live-[0-9a-f]{40}$/.test(reference)
    ||intent.metadata?.mode!=="live"||intent.metadata?.provider!=="mercadopago"
    ||!Number.isSafeInteger(amount)||amount<100||amount>500){
    throw new DomainError("FINANCE_LAB_LIVE_INTENT_INVALID",
      "Identidade ou valor da emissão original não foram comprovados.",409);
  }
  // An already bound order is never searched/duplicated. Ordinary status
  // checks remain available through the existing finance-lab-live-check.
  const {data:previous,error:previousError}=await admin.from("platform_admin_audit")
    .select("target_id,metadata").eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_created")
    .order("created_at",{ascending:false}).limit(8);
  if(previousError)throw previousError;
  const bound=(previous||[]).find((row:any)=>
    row.metadata?.externalReference===reference);
  if(bound){
    // Re-open the SAME audited order with a fresh read-only provider GET.
    // Reuse the existing strict payment/expiry checks; never re-issue a Pix.
    // A paid, refunded or expired order returns status only, no BR Code.
    const checked=await adminFinanceLabLiveCheck(admin,actorId,{
      orderId:String(bound.target_id)
    });
    return {...checked,found:true,alreadyBound:true,recovered:true,
      readOnlyProvider:true,providerStatus:checked.paymentStatus,
      nextStep:checked.brCode
        ?"Cobrança original reaberta por consulta ao Mercado Pago. Confira o beneficiário no banco antes de pagar."
        :checked.nextStep};
  }
  const requestedId=String(body?.orderId??"").trim();
  if(requestedId&&!/^[A-Za-z0-9_-]{10,120}$/.test(requestedId)){
    throw new DomainError("FINANCE_LAB_LIVE_ORDER_INVALID",
      "O ID da ordem do Mercado Pago é inválido.",400);
  }
  let id=requestedId;
  if(!id){
    const begin=new Date(Date.parse(intent.created_at)-120_000).toISOString();
    const end=new Date(Date.now()+120_000).toISOString();
    // Official Orders search uses page/page_size, not legacy offset/limit.
    const query="/v1/orders?begin_date="+encodeURIComponent(begin)
      +"&end_date="+encodeURIComponent(end)
      +"&external_reference="+encodeURIComponent(reference)
      +"&page=1&page_size=20";
    const foundResponse=await mercadoPagoFetch(query,{accessToken:token,method:"GET"});
    if(!foundResponse.ok){
      throw new DomainError("FINANCE_LAB_LIVE_SEARCH_UNAVAILABLE",
        "O Mercado Pago não concluiu a busca da cobrança. Tente a recuperação pelo ID, sem emitir novo Pix.",503);
    }
    const result=await readMercadoPagoJson(foundResponse);
    if(!Array.isArray(result?.data)){
      throw new DomainError("FINANCE_LAB_LIVE_SEARCH_INVALID",
        "A lista de ordens não veio no formato esperado. Recupere pelo ID sem gerar outro Pix.",502);
    }
    const matching=result.data.filter((row:any)=>
      String(row?.external_reference??"")===reference
      &&/^[A-Za-z0-9_-]{10,120}$/.test(String(row?.id??"")));
    if(matching.length!==1){
      return {ok:true,mode:"live",found:false,readOnlyProvider:true,
        reason:matching.length>1?"AMBIGUOUS_ORDER_SEARCH":"EXACT_ORDER_NOT_FOUND",
        canRecoverById:true,credited:false};
    }
    id=String(matching[0].id);
  }
  // An ID is only a locator, NEVER proof of ownership. The next GET must
  // match the one audit-bound external_reference and exact amount/method.

  if(!/^[A-Za-z0-9_-]{10,120}$/.test(id)){
    throw new DomainError("FINANCE_LAB_LIVE_ID_INVALID",
      "O provedor não informou um ID de ordem válido.",409);
  }
  const response=await mercadoPagoFetch("/v1/orders/"+encodeURIComponent(id),
    {accessToken:token,method:"GET"});
  if(!response.ok)throw new DomainError("FINANCE_LAB_LIVE_ORDER_LOOKUP_FAILED",
    "O Mercado Pago não confirmou a ordem encontrada.",503);
  const order=await readMercadoPagoJson(response);
  const payments=Array.isArray(order?.transactions?.payments)
    ?order.transactions.payments:[];
  const payment=payments.find((p:any)=>
    p?.payment_method?.id==="pix"&&p?.payment_method?.type==="bank_transfer");
  const brCode=String(payment?.payment_method?.qr_code??"");
  const ticket=safeMercadoPagoUrl(payment?.payment_method?.ticket_url);
  const valid=brCode?validatePixBrCode(brCode,{expectedAmountCents:amount})
    :{valid:false};
  const expiresAt=mercadoPagoPixDeadline(order,payment,intent.created_at);
  // The Orders API omits live_mode for automatic Pix. Explicit false is a
  // veto; production token, original audit, provider lookup and non-sandbox
  // ticket supply the independent evidence. Unknown/paid/expired are blocked.
  if(order?.live_mode===false||String(order?.id??"")!==id
    ||String(order?.external_reference??"")!==reference
    ||moneyToCents(order?.total_amount)!==amount
    ||(order?.currency_id&&order.currency_id!=="BRL")
    ||(order?.currency&&order.currency!=="BRL")
    ||!payment||!String(payment.id??"").trim()
    ||(payment.amount!=null&&moneyToCents(payment.amount)!==amount)
    ||String(order?.status??"").toLowerCase()!=="action_required"
    ||String(payment?.status??"").toLowerCase()!=="action_required"
    ||!valid.valid||!expiresAt
    ||(ticket&&new URL(ticket).pathname.toLowerCase().includes("/sandbox/"))){
    throw new DomainError("FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED",
      "Ordem localizada, mas o Pix atual não passou na validação. Não efetue pagamento.",409);
  }
  const createdId=adminFinanceLabLiveAuditId(
    await sha256Hex("tamao-live-created|"+id));
  const {error:recordError}=await admin.from("platform_admin_audit").insert({
    id:createdId,actor_user_id:actorId,action:"finance_lab_live_pix_created",
    target_type:"financial_lab_live",target_id:id,
    metadata:{provider:"mercadopago",mode:"live",amountCents:amount,
      externalReference:reference,paymentId:String(payment.id),
      expiresAt,liveModeConfirmed:true,recoveredByProviderLookup:true}
  });
  if(recordError&&recordError.code!=="23505")throw recordError;
  return {ok:true,mode:"live",found:true,recovered:true,orderId:id,
    amountCents:amount,expiresAt,brCode,providerStatus:"action_required",
    credited:false,settlementVerified:false,webhookVerified:false,
    nextStep:"Cobrança original recuperada por consulta GET ao Mercado Pago. Confira o beneficiário no banco; nenhum pagamento foi feito."};
}

async function adminFinanceLabLiveCheck(admin:any,actorId:string,body:any){
  const orderId=String(body?.orderId||"").trim();
  if(!/^[A-Za-z0-9_-]{10,120}$/.test(orderId)){
    throw new DomainError("FINANCE_LAB_LIVE_ORDER_INVALID","ID da ordem inválido.",400);
  }
  const {data:proof,error}=await admin.from("platform_admin_audit")
    .select("target_id,metadata,created_at").eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_created").eq("target_id",orderId)
    .limit(1).maybeSingle();
  if(error)throw error;
  if(!proof||proof.metadata?.mode!=="live"||
    proof.metadata?.liveModeConfirmed!==true){
    throw new DomainError("FINANCE_LAB_LIVE_ORDER_NOT_OWNED",
      "Esta ordem não pertence à homologação real deste administrador.",403);
  }
  const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")||"").trim();
  if(!mercadoPagoConfigured(token)){
    throw new DomainError("FINANCE_LAB_LIVE_NOT_CONFIGURED",
      "Credencial de produção indisponível.",503);
  }
  const response=await mercadoPagoFetch(
    "/v1/orders/"+encodeURIComponent(orderId),{accessToken:token,method:"GET"});
  if(!response.ok)throw new DomainError("FINANCE_LAB_LIVE_LOOKUP_FAILED",
    "O provedor não respondeu à consulta da cobrança real.",503);
  const order=await readMercadoPagoJson(response);
  const payments=Array.isArray(order?.transactions?.payments)?order.transactions.payments:[];
  const payment=payments.find((p:any)=>String(p?.id||"")===String(proof.metadata.paymentId)
    &&p?.payment_method?.id==="pix"&&p?.payment_method?.type==="bank_transfer");
  const amount=Number(proof.metadata.amountCents);
  if(order?.live_mode===false||String(order?.id||"")!==orderId
    ||String(order?.external_reference||"")!==String(proof.metadata.externalReference)
    ||moneyToCents(order?.total_amount)!==amount||!payment
    ||(order?.currency_id&&order.currency_id!=="BRL")
    ||(payment.amount!=null&&moneyToCents(payment.amount)!==amount)){
    throw new DomainError("FINANCE_LAB_LIVE_IDENTITY_MISMATCH",
      "Ordem, ambiente, Pix ou valor divergem da emissão auditada.",409);
  }
  const orderStatus=String(order?.status||"unknown").toLowerCase();
  const paymentStatus=String(payment?.status||"unknown").toLowerCase();
  const details=[order?.status_detail,payment?.status_detail]
    .map(x=>String(x||"").toLowerCase());
  const adverse=new Set(["refunded","partially_refunded","charged_back",
    "chargeback","disputed","in_mediation","reimbursed","canceled","failed","expired"]);
  const reversal=Array.isArray(order?.transactions?.refunds)
    &&order.transactions.refunds.length>0
    ||[orderStatus,paymentStatus,...details].some(x=>adverse.has(x));
  const paymentAmountMatched=payment.amount!=null
    &&moneyToCents(payment.amount)===amount;
  const processed=!reversal&&paymentAmountMatched
    &&orderStatus==="processed"&&paymentStatus==="processed"
    &&details.every(x=>!x||x==="accredited");
  const {data:events,error:eventError}=await admin.from("platform_admin_audit")
    .select("metadata,created_at").eq("actor_user_id",actorId)
    .eq("action","finance_lab_live_pix_webhook")
    .eq("target_id",orderId).order("created_at",{ascending:false}).limit(10);
  if(eventError)throw eventError;
  // V1.926: the latest event for THIS owner and original order is authoritative.
  // A missing/unsigned/foreign/mismatched or older callback cannot be
  // promoted to "webhook signed" just because the independent PSP GET is paid.
  const latest=(events||[])[0]??null;
  const webhook=latest?.metadata;
  const webhookTime=Date.parse(String(latest?.created_at||""));
  const createdTime=Date.parse(String(proof.created_at||""));
  const witnessed=webhook?.signed===true&&webhook?.mode==="live"
    &&webhook?.provider==="mercadopago"
    &&Number(webhook?.amountCents)===amount
    &&Number.isFinite(createdTime)&&Number.isFinite(webhookTime)
    &&webhookTime>=createdTime;
  const webhookProcessed=witnessed
    &&webhook.providerProcessed===true&&webhook.reversal===false
    &&webhook.orderStatus==="processed"&&webhook.paymentStatus==="processed";
  const brCode=String(payment?.payment_method?.qr_code||"");
  const expiry=Date.parse(String(proof.metadata.expiresAt||""));
  const validBr=brCode?validatePixBrCode(brCode,{expectedAmountCents:amount}):{valid:false};
  // The PSP's official ticket can display its ORIGINAL payment QR when GET
  // omits qr_code. Never manufacture a BR Code or create a replacement order.
  // An explicitly sandbox/foreign ticket invalidates any payment display.
  const ticketRaw=String(payment?.payment_method?.ticket_url||"").trim();
  const ticket=safeMercadoPagoUrl(ticketRaw);
  const ticketPath=ticket?new URL(ticket).pathname.toLowerCase():"";
  const ticketContradicts=!!ticketRaw&&(!ticket||ticketPath.includes("/sandbox/"));
  const pending=!processed&&!reversal&&!ticketContradicts&&paymentAmountMatched
    &&orderStatus==="action_required"&&paymentStatus==="action_required"
    &&Number.isFinite(expiry)&&expiry>Date.now()+60_000;
  const payable=pending&&validBr.valid;
  const paymentLinkUrl=pending&&ticket?ticket:null;
  return {ok:true,mode:"live",orderId,amountCents:amount,
    orderStatus,paymentStatus,providerProcessed:processed,
    paymentAmountMatched,webhookSeen:witnessed,webhookProcessed,
    reversalObserved:reversal,
    brCode:payable?brCode:"",paymentLinkUrl,expiresAt:proof.metadata.expiresAt,
    checkedAt:new Date().toISOString(),
    // A paid PSP status and an authenticated callback are not a bank statement.
    settlementVerified:false,credited:false,
    nextStep:reversal?"Revisar estorno, cancelamento ou contestação.":
      processed&&webhookProcessed?"Conferir o extrato de recebimento e conciliar; não creditar automaticamente.":
      processed?"Aguardar notificação assinada e conciliar, sem crédito.": 
      payable?"Confira o beneficiário no aplicativo bancário antes de pagar.":
      paymentLinkUrl?"Abra o Pix original no Mercado Pago para ver o QR Code oficial. Confira beneficiário e valor no banco antes de pagar.":
      "Não há QR Code ou link de pagamento validado para esta ordem. Não reutilize Pix antigo nem emita cobrança duplicada."};
}

async function billingProviderHealth(admin:any){
  if(BILLING_PIX_PROVIDER==="mercadopago"){
    return await mercadoPagoBillingProviderHealth(admin);
  }
  if(BILLING_PIX_PROVIDER==="woovi"){
    return await wooviBillingProviderHealth();
  }
  return {
    ok:false,
    provider:BILLING_PIX_PROVIDER,
    status:"invalid_config",
    checkedAt:new Date().toISOString(),
    reason:"BILLING_PIX_PROVIDER_INVALID"
  };
}

async function wooviBillingProviderHealth(){
  const readiness=billingPaymentIngressReadiness();
  const woovi=readiness?.adapterReadiness?.woovi??{};
  const endpoint=String(readiness?.liveEndpoints?.woovi??"").trim();
  const appId=String(Deno.env.get("WOOVI_APP_ID")??"").trim();
  const expectedAuthorization=String(Deno.env.get("WOOVI_WEBHOOK_AUTHORIZATION")??"");
  const companyId=String(Deno.env.get("WOOVI_COMPANY_ID")??"").trim();
  const base=String(
    Deno.env.get("WOOVI_API_BASE_URL")??"https://api.woovi.com"
  ).trim().replace(/\/$/,"");
  const allowedBases=new Set([
    "https://api.woovi.com",
    "https://api.woovi-sandbox.com"
  ]);
  const checkedAt=new Date().toISOString();
  const environment=base==="https://api.woovi-sandbox.com"?"sandbox":"production";

  if(!allowedBases.has(base)){
    return {
      ok:false,status:"invalid_config",checkedAt,environment,
      credentialValid:false,chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,
      transactionWebhookActive:false,companyBound:companyId.length>=6,
      reason:"WOOVI_API_BASE_INVALID"
    };
  }
  if(appId.length<12){
    return {
      ok:false,status:"not_configured",checkedAt,environment,
      credentialValid:false,chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,
      transactionWebhookActive:false,companyBound:companyId.length>=6,
      reason:"WOOVI_APP_ID_MISSING"
    };
  }
  if(!endpoint){
    return {
      ok:false,status:"invalid_config",checkedAt,environment,
      credentialValid:false,chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,
      transactionWebhookActive:false,companyBound:companyId.length>=6,
      reason:"WOOVI_WEBHOOK_ENDPOINT_MISSING"
    };
  }

  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7000);
  try{
    const url=base+"/api/v1/webhook?url="+encodeURIComponent(endpoint);
    const response=await fetch(url,{
      method:"GET",
      headers:{
        "Accept":"application/json",
        "Authorization":appId
      },
      signal:controller.signal
    });
    const raw=await response.text();
    if(raw.length>300000){
      return {
        ok:false,status:"provider_invalid_response",checkedAt,environment,
        credentialValid:response.status!==401,
        chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,transactionWebhookActive:false,
        companyBound:companyId.length>=6,
        apiStatus:response.status,
        reason:"WOOVI_RESPONSE_TOO_LARGE"
      };
    }

    if(response.status===401){
      return {
        ok:false,status:"invalid_credentials",checkedAt,environment,
        credentialValid:false,chargeWebhookReady:false,
        transactionWebhookActive:false,companyBound:companyId.length>=6,
        apiStatus:401,reason:"WOOVI_APP_ID_REJECTED"
      };
    }
    if(!response.ok){
      return {
        ok:false,
        status:
          response.status===403?"permission_denied":
          response.status===429?"rate_limited":
          "provider_unavailable",
        checkedAt,environment,
        credentialValid:response.status!==401,
        chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,transactionWebhookActive:false,
        companyBound:companyId.length>=6,
        apiStatus:response.status,
        reason:
          response.status===403
            ?"WOOVI_APP_ID_PERMISSION_DENIED"
            :"WOOVI_WEBHOOK_LIST_HTTP_"+response.status
      };
    }

    let payload:any={};
    try{payload=raw?JSON.parse(raw):{}}
    catch{
      return {
        ok:false,status:"provider_invalid_response",checkedAt,environment,
        credentialValid:true,chargeWebhookReady:false,
        transactionWebhookActive:false,companyBound:companyId.length>=6,
        apiStatus:response.status,reason:"WOOVI_INVALID_JSON"
      };
    }
    const webhooks=Array.isArray(payload?.webhooks)?payload.webhooks:[];
    const matching=webhooks.filter((item:any)=>
      String(item?.url??"").trim()===endpoint
    );
    const webhookState=(event:string)=>{
      const candidates=matching.filter((item:any)=>
        String(item?.event??"").trim()===event
      );
      const active=candidates.filter((item:any)=>item?.isActive===true);
      const authorizationMatch=active.some((item:any)=>
        expectedAuthorization.length>=24
        &&String(item?.authorization??"")===expectedAuthorization
      );
      return {
        registered:candidates.length>0,
        active:active.length>0,
        authorizationMatch
      };
    };
    const chargeCompleted=webhookState("OPENPIX:CHARGE_COMPLETED");
    const chargeExpired=webhookState("OPENPIX:CHARGE_EXPIRED");
    const refundSent=webhookState("PIX_TRANSACTION_REFUND_SENT_CONFIRMED");
    const transactionReceived=webhookState("OPENPIX:TRANSACTION_RECEIVED");
    const companyBound=companyId.length>=6&&companyId.length<=160;
    const chargeWebhookReady=
      chargeCompleted.active&&chargeCompleted.authorizationMatch;
    const chargeExpiredWebhookReady=
      chargeExpired.active&&chargeExpired.authorizationMatch;
    const refundWebhookReady=
      refundSent.active&&refundSent.authorizationMatch;
    const ok=chargeWebhookReady
      &&chargeExpiredWebhookReady
      &&refundWebhookReady
      &&companyBound;

    return {
      ok,
      status:ok?"healthy":"misconfigured",
      checkedAt,
      environment,
      apiStatus:response.status,
      credentialValid:true,
      companyBound,
      endpointRegistered:matching.length>0,
      chargeWebhookReady,
      chargeExpiredWebhookReady,
      refundWebhookReady,
      transactionWebhookActive:
        transactionReceived.active&&transactionReceived.authorizationMatch,
      webhooks:{
        chargeCompleted,
        chargeExpired,
        refundSent,
        transactionReceived
      },
      reason:ok?null:
        !companyBound?"WOOVI_COMPANY_ID_MISSING":
        !chargeCompleted.registered?"WOOVI_CHARGE_WEBHOOK_MISSING":
        !chargeCompleted.active?"WOOVI_CHARGE_WEBHOOK_INACTIVE":
        !chargeCompleted.authorizationMatch?"WOOVI_CHARGE_WEBHOOK_AUTH_MISMATCH":
        !chargeExpired.registered?"WOOVI_CHARGE_EXPIRED_WEBHOOK_MISSING":
        !chargeExpired.active?"WOOVI_CHARGE_EXPIRED_WEBHOOK_INACTIVE":
        !chargeExpired.authorizationMatch?"WOOVI_CHARGE_EXPIRED_WEBHOOK_AUTH_MISMATCH":
        !refundSent.registered?"WOOVI_REFUND_WEBHOOK_MISSING":
        !refundSent.active?"WOOVI_REFUND_WEBHOOK_INACTIVE":
        !refundSent.authorizationMatch?"WOOVI_REFUND_WEBHOOK_AUTH_MISMATCH":
        "WOOVI_HEALTH_UNKNOWN"
    };
  }catch(error){
    return {
      ok:false,status:"provider_unavailable",checkedAt,environment,
      credentialValid:null,chargeWebhookReady:false,chargeExpiredWebhookReady:false,refundWebhookReady:false,
      transactionWebhookActive:false,companyBound:companyId.length>=6,
      reason:error instanceof DOMException&&error.name==="AbortError"
        ?"WOOVI_HEALTH_TIMEOUT"
        :"WOOVI_HEALTH_FETCH_FAILED"
    };
  }finally{
    clearTimeout(timer);
  }
}

function adminRoleCanViewEntity(role:string,type:string){
  if(["superadmin","operations","finance","support"].includes(role)){
    return ["order","merchant","customer"].includes(type);
  }
  if(role==="compliance")return type==="merchant";
  return false;
}
function redactOrderForFinance(order:any){
  if(!order||typeof order!=="object")return order;
  const copy={...order};
  for(const key of ["customer_phone_digits","postal_code","address_text","delivery_reference"]){
    if(key in copy)copy[key]=null;
  }
  return copy;
}
function scopeEntityDetail(role:string,result:any){
  if(role==="superadmin")return result;
  if(role==="readonly")return null;
  if(result?.type==="order"){
    if(role==="finance"){
      return {...result,order:redactOrderForFinance(result.order),support:[],audit:[]};
    }
    if(role==="support"){
      return {...result,finance:{receivable:null,reimbursement:null,adjustments:[]},audit:[]};
    }
    if(role==="operations"){
      return {...result,finance:{receivable:null,reimbursement:null,adjustments:[]}};
    }
  }
  if(result?.type==="merchant"){
    if(role==="finance"){
      return {...result,business:null,compliance:null,capabilities:[],payments:[],members:[],catalog:[],support:[],audit:[]};
    }
    if(role==="support"){
      return {...result,business:null,compliance:null,payments:[],members:[],finance:{receivables:[],reimbursements:[],adjustments:[]},audit:[]};
    }
    if(role==="compliance"){
      return {...result,orders:[],support:[],finance:{receivables:[],reimbursements:[],adjustments:[]}};
    }
    if(role==="operations"){
      return {...result,finance:{receivables:[],reimbursements:[],adjustments:[]}};
    }
  }
  if(result?.type==="customer"&&role==="finance"){
    return {...result,orders:(result.orders??[]).map(redactOrderForFinance),support:[],feedback:[]};
  }
  return result;
}
function scopeAdminSummary(role:string,data:any){
  if(role==="superadmin")return data;
  const current=data.currentAdmin??null;
  const adminSelf=current?[current]:[];
  if(role==="readonly"){
    // Allowlisted response: no raw orders, addresses, customer contacts,
    // payment IDs, merchant credentials, private reports or audit metadata.
    // Preserve only high-level operational indicators and authorized identity.
    const metricFields=(raw:any)=>{
      if(!raw||typeof raw!=="object"||Array.isArray(raw))return {};
      return Object.fromEntries(Object.entries(raw).filter(([key,value])=>
        /^[a-zA-Z][a-zA-Z0-9_]{0,60}$/.test(key)&&
        (typeof value==="boolean"||
          typeof value==="number"&&Number.isFinite(value))
      ));
    };
    const safeAudit=(data.recentAudit??[]).map((a:any)=>({
      id:a.id,action:a.action,target_type:a.target_type,created_at:a.created_at
    }));
    return {
      currentAdmin:current?{user_id:current.user_id,active:current.active,
        admin_role:current.admin_role}:null,
      platformAdmins:current?[{
        user_id:current.user_id,active:current.active,
        admin_role:current.admin_role
      }]:[],
      applications:[],pilotPartners:[],merchantReadiness:[],
      merchants:(data.merchants??[]).map((m:any)=>({
        id:m.id,name:m.name,status:m.status,online:m.online,
        last_seen_at:m.last_seen_at
      })),
      businessMetrics:metricFields(data.businessMetrics),
      launchReadiness:metricFields(data.launchReadiness),
      acquisitionMetrics:metricFields(data.acquisitionMetrics),
      marketCityInterests:(data.marketCityInterests??[]).map((x:any)=>({
        city:x.city,state:x.state,last_seen_at:x.last_seen_at
      })),
      growthNetwork:{available:false,valid:false},
      growthApplicationFunnel:{available:false,valid:false},
      merchantPayments:{globalDirectPaymentsEnabled:false,providerCatalog:[],
        routes:[],verifications:[],attempts:[],interruptedOrders:[]},
      merchantBilling:{plans:[],accounts:[],statements:[],paymentRequests:[],
        paymentEvents:[],refunds:[],refundRecoveries:[],providerCharges:[],
        webhookProbes:[],paymentAccounts:[],paymentIngress:null,
        metrics:null,reconciliation:null},
      productRegistry:{categories:[],products:[]},
      commercialPolicy:null,supportCases:[],controlOrders:[],
      finance:{receivables:[],cashbackReimbursements:[],adjustments:[]},
      prelaunchLeads:[],publicRequests:[],pendingHelpReportTotal:0,
      pendingHelpReportSampleLimited:false,
      rewardFailures:[],accountingFailures:[],referralReviews:[],
      incidents:(data.incidents??[]).map((x:any)=>({
        id:x.id,severity:x.severity,status:x.status,source:x.source,
        created_at:x.created_at,updated_at:x.updated_at
      })),
      recentAudit:safeAudit
    };
  }
  if(role==="operations"){
    return {
      ...data,
      merchants:(data.merchants??[]).map((m:any)=>({...m,paymentAccount:null,paymentAccounts:[],paymentRoutes:[]})),
      merchantPayments:{
        globalDirectPaymentsEnabled:data.merchantPayments?.globalDirectPaymentsEnabled===true,
        fundsOwner:"merchant",tamaoReceivesSaleProceeds:false,
        providerCatalog:[],routes:[],verifications:[],attempts:[],interruptedOrders:[],reviewSampleLimited:false
      },
      finance:{receivables:[],cashbackReimbursements:[],adjustments:[]},
      merchantBilling:{
        plans:[],
        accounts:(data.merchantBilling?.accounts??[]).map((x:any)=>({
          merchant_id:x.merchant_id,sales_hold:x.sales_hold,sales_hold_reason:x.sales_hold_reason,sales_hold_at:x.sales_hold_at
        })),
        statements:[],
        paymentRequests:[],
        paymentEvents:[],
        refunds:[],
        refundRecoveries:[],
        providerCharges:[],
        webhookProbes:[],
        paymentIngress:null,
        metrics:null,
        reconciliation:null
      },
      rewardFailures:[],accountingFailures:[],referralReviews:[],
      platformAdmins:adminSelf,
      recentAudit:(data.recentAudit??[]).filter((x:any)=>!String(x.action||"").match(/financial|reward|referral|admin_access|platform_admin/))
    };
  }
  if(role==="finance"){
    return {
      ...data,
      applications:[],pilotPartners:[],
      merchants:(data.merchants??[]).map((m:any)=>({
        id:m.id,name:m.name,cnpj:m.cnpj,status:m.status,online:m.online,trust_score:m.trust_score,
        delivery_fee_cents:m.delivery_fee_cents,price_confirmed_at:m.price_confirmed_at,last_seen_at:m.last_seen_at,
        paymentAccount:m.paymentAccount??null,
        paymentAccounts:m.paymentAccounts??[],
        paymentRoutes:m.paymentRoutes??[]
      })),
      productRegistry:{categories:[],products:[]},
      supportCases:[],
      controlOrders:(data.controlOrders??[]).map(redactOrderForFinance),
      platformAdmins:adminSelf,
      prelaunchLeads:[],acquisitionMetrics:{},growthNetwork:{available:false,valid:false},growthApplicationFunnel:{available:false,valid:false},publicRequests:[],
      recentAudit:(data.recentAudit??[]).filter((x:any)=>String(x.action||"").match(/financial|billing|reward|referral|reverse|settlement|commercial/))
    };
  }
  if(role==="support"){
    return {
      ...data,
      applications:[],pilotPartners:[],
      merchants:(data.merchants??[]).map((m:any)=>({
        id:m.id,name:m.name,status:m.status,online:m.online,trust_score:m.trust_score,
        delivery_fee_cents:m.delivery_fee_cents,base_eta_minutes:m.base_eta_minutes,
        price_confirmed_at:m.price_confirmed_at,last_seen_at:m.last_seen_at,
        paymentAccounts:[],paymentRoutes:[]
      })),
      merchantPayments:{globalDirectPaymentsEnabled:false,fundsOwner:"merchant",tamaoReceivesSaleProceeds:false,providerCatalog:[],routes:[],verifications:[],attempts:[],interruptedOrders:[],reviewSampleLimited:false},
      commercialPolicy:null,
      merchantBilling:{plans:[],accounts:[],statements:[],paymentRequests:[],paymentEvents:[],refunds:[],refundRecoveries:[],providerCharges:[],webhookProbes:[],paymentAccounts:[],paymentIngress:null,metrics:null,reconciliation:null},
      productRegistry:{categories:[],products:[]},
      finance:{receivables:[],cashbackReimbursements:[],adjustments:[]},
      rewardFailures:[],accountingFailures:[],referralReviews:[],
      platformAdmins:adminSelf,
      prelaunchLeads:[],acquisitionMetrics:{},growthNetwork:{available:false,valid:false},growthApplicationFunnel:{available:false,valid:false},
      publicRequests:(data.publicRequests??[]).filter((x:any)=>x.request_kind==="support"),
      recentAudit:[]
    };
  }
  if(role==="compliance"){
    return {
      ...data,
      merchants:(data.merchants??[]).map((m:any)=>({...m,paymentAccount:null,paymentAccounts:[],paymentRoutes:[]})),
      merchantPayments:{globalDirectPaymentsEnabled:false,fundsOwner:"merchant",tamaoReceivesSaleProceeds:false,providerCatalog:[],routes:[],verifications:[],attempts:[],interruptedOrders:[],reviewSampleLimited:false},
      businessMetrics:{},commercialPolicy:null,
      merchantBilling:{plans:[],accounts:[],statements:[],paymentRequests:[],paymentEvents:[],refunds:[],refundRecoveries:[],providerCharges:[],webhookProbes:[],paymentAccounts:[],paymentIngress:null,metrics:null,reconciliation:null},
      productRegistry:{categories:[],products:[]},
      supportCases:[],controlOrders:[],
      finance:{receivables:[],cashbackReimbursements:[],adjustments:[]},
      rewardFailures:[],accountingFailures:[],referralReviews:[],
      platformAdmins:adminSelf,publicRequests:[],
      recentAudit:(data.recentAudit??[]).filter((x:any)=>String(x.action||"").match(/merchant|application|compliance|delivery_capability|pilot/))
    };
  }
  return {...data,platformAdmins:adminSelf};
}

function lookupText(value:unknown){
  const raw=String(value??"").trim().replace(/\s+/g," ");
  if(raw.length<2||raw.length>120){
    throw new DomainError("INVALID_ADMIN_SEARCH","Digite ao menos 2 caracteres para pesquisar.",400);
  }
  return raw.replace(/[,%()]/g," ").replace(/\s+/g," ").trim();
}
function pushUniqueResult(target:any[],seen:Set<string>,item:any){
  const key=String(item.type)+":"+String(item.id);
  if(seen.has(key))return;
  seen.add(key);
  target.push(item);
}
async function adminSearch(admin:any,rawQuery:unknown,role:string){
  const query=lookupText(rawQuery);
  const like="%"+query+"%";
  const digits=query.replace(/\D/g,"");
  const isUuid=UUID_RE.test(query);
  const tasks:any[]=[
    admin.from("orders").select("id,public_code,status,customer_id,merchant_id,total_cents,customer_phone_digits,updated_at").ilike("public_code",like).order("updated_at",{ascending:false}).limit(12),
    admin.from("merchants").select("id,name,cnpj,status,online,trust_score,last_seen_at").ilike("name",like).order("updated_at",{ascending:false}).limit(12),
    admin.from("merchants").select("id,name,cnpj,status,online,trust_score,last_seen_at").ilike("cnpj",like).order("updated_at",{ascending:false}).limit(12),
    admin.from("merchant_applications").select("id,company_name,cnpj,responsible_name,phone,status,updated_at").ilike("company_name",like).order("updated_at",{ascending:false}).limit(10),
    admin.from("merchant_applications").select("id,company_name,cnpj,responsible_name,phone,status,updated_at").ilike("responsible_name",like).order("updated_at",{ascending:false}).limit(10),
    admin.from("prelaunch_leads").select("id,lead_type,contact_name,business_name,phone,status,updated_at").ilike("contact_name",like).order("updated_at",{ascending:false}).limit(10),
    admin.from("prelaunch_leads").select("id,lead_type,contact_name,business_name,phone,status,updated_at").ilike("business_name",like).order("updated_at",{ascending:false}).limit(10),
    admin.from("public_requests").select("id,request_kind,contact_name,contact_channel,contact_value,status,updated_at").ilike("contact_name",like).order("updated_at",{ascending:false}).limit(10)
  ];
  if(digits.length>=4){
    const phoneLike="%"+digits+"%";
    tasks.push(
      admin.from("orders").select("id,public_code,status,customer_id,merchant_id,total_cents,customer_phone_digits,updated_at").ilike("customer_phone_digits",phoneLike).order("updated_at",{ascending:false}).limit(15),
      admin.from("merchant_applications").select("id,company_name,cnpj,responsible_name,phone,status,updated_at").ilike("phone",phoneLike).order("updated_at",{ascending:false}).limit(10),
      admin.from("prelaunch_leads").select("id,lead_type,contact_name,business_name,phone,status,updated_at").ilike("phone",phoneLike).order("updated_at",{ascending:false}).limit(10),
      admin.from("public_requests").select("id,request_kind,contact_name,contact_channel,contact_value,status,updated_at").ilike("contact_value",phoneLike).order("updated_at",{ascending:false}).limit(10)
    );
  }
  if(isUuid){
    tasks.push(
      admin.from("orders").select("id,public_code,status,customer_id,merchant_id,total_cents,customer_phone_digits,updated_at").eq("id",query).limit(1),
      admin.from("orders").select("id,public_code,status,customer_id,merchant_id,total_cents,customer_phone_digits,updated_at").eq("customer_id",query).order("updated_at",{ascending:false}).limit(12),
      admin.from("merchants").select("id,name,cnpj,status,online,trust_score,last_seen_at").eq("id",query).limit(1)
    );
  }

  const responses=await Promise.all(tasks);
  for(const response of responses){
    if(response.error)throw response.error;
  }

  const results:any[]=[];
  const seen=new Set<string>();
  const customerSeen=new Set<string>();
  for(const response of responses){
    for(const row of response.data??[]){
      if(row.public_code){
        pushUniqueResult(results,seen,{
          type:"order",id:row.id,title:row.public_code,
          subtitle:"Pedido • "+String(row.status||"—")+" • "+String(row.customer_phone_digits||"sem telefone"),
          status:row.status,updatedAt:row.updated_at
        });
        if(row.customer_id&&!customerSeen.has(row.customer_id)){
          customerSeen.add(row.customer_id);
          pushUniqueResult(results,seen,{
            type:"customer",id:row.customer_id,title:row.customer_phone_digits||"Cliente",
            subtitle:"Cliente • pedido recente "+row.public_code,
            status:"customer",updatedAt:row.updated_at
          });
        }
      }else if(row.name&&row.cnpj){
        pushUniqueResult(results,seen,{
          type:"merchant",id:row.id,title:row.name,
          subtitle:"Revenda • "+row.cnpj+" • "+String(row.status||"—"),
          status:row.status,updatedAt:row.last_seen_at
        });
      }else if(row.company_name){
        pushUniqueResult(results,seen,{
          type:"application",id:row.id,title:row.company_name,
          subtitle:"Cadastro de parceiro • "+String(row.responsible_name||"—")+" • "+String(row.phone||""),
          status:row.status,updatedAt:row.updated_at
        });
      }else if(row.lead_type){
        pushUniqueResult(results,seen,{
          type:"lead",id:row.id,title:row.business_name||row.contact_name||"Lead",
          subtitle:"Lead • "+String(row.contact_name||"")+" • "+String(row.phone||""),
          status:row.status,updatedAt:row.updated_at
        });
      }else if(row.request_kind){
        pushUniqueResult(results,seen,{
          type:"request",id:row.id,title:row.contact_name||"Solicitação pública",
          subtitle:String(row.request_kind||"Solicitação")+" • "+String(row.contact_value||""),
          status:row.status,updatedAt:row.updated_at
        });
      }
    }
  }
  const allowedTypes=role==="compliance"
    ? new Set(["merchant","application","lead"])
    : role==="readonly"
      ? new Set(["merchant"])
      : ["finance","support"].includes(role)
        ? new Set(["order","merchant","customer"])
        : new Set(["order","merchant","customer","application","lead","request"]);
  const visible=results.filter((x:any)=>allowedTypes.has(x.type)).slice(0,40);
  return {query,results:role==="readonly"?visible.map((x:any)=>({
    type:x.type,id:x.id,title:x.title,status:x.status,updatedAt:x.updatedAt,
    subtitle:"Revenda • "+String(x.status||"—")
  })):visible};
}
async function adminEntityDetail(admin:any,entityType:unknown,rawId:unknown,role:string){
  const type=String(entityType??"").trim().toLowerCase();
  if(!["order","merchant","customer"].includes(type)){
    throw new DomainError("INVALID_ADMIN_ENTITY","Tipo de detalhe administrativo inválido.",400);
  }
  if(!adminRoleCanViewEntity(role,type)){
    throw new DomainError("ADMIN_PERMISSION_DENIED","Seu perfil administrativo não possui acesso a este tipo de detalhe.",403);
  }
  const id=String(rawId??"").trim();
  if(type!=="order")uuid(id,type);

  if(type==="order"){
    let orderQuery=admin.from("orders").select("id,public_code,status,customer_id,merchant_id,proposed_merchant_id,supplier_name_snapshot,payment_method,gross_total_cents,total_cents,cashback_reserved_cents,financial_state,financial_reversed_at,offer_expires_at,accepted_at,dispatch_due_at,dispatched_at,arriving_at,promised_by,delivered_at,settled_at,address_text,postal_code,address_number,address_complement,delivery_reference,customer_phone_digits,delivery_pii_redacted_at,created_at,updated_at,version");
    orderQuery=UUID_RE.test(id)?orderQuery.eq("id",id):orderQuery.eq("public_code",cleanText(id,{min:6,max:32,name:"pedido"}));
    const orderResult=await orderQuery.maybeSingle();
    if(orderResult.error)throw orderResult.error;
    if(!orderResult.data)throw new DomainError("ORDER_NOT_FOUND","Pedido não encontrado.",404);
    const order=orderResult.data;
    const [items,support,feedback,receivable,reimbursement,adjustments,audit,merchant]=await Promise.all([
      admin.from("order_items").select("product_code,product_name,quantity,unit_price_cents,line_total_cents").eq("order_id",order.id).order("product_code"),
      admin.from("support_cases").select("id,category,status,message,resolution_note,resolved_at,created_at,updated_at").eq("order_id",order.id).order("created_at",{ascending:false}).limit(50),
      admin.from("order_feedback").select("rating,tags,note,created_at,updated_at").eq("order_id",order.id).maybeSingle(),
      admin.from("platform_receivables").select("*").eq("order_id",order.id).maybeSingle(),
      admin.from("merchant_cashback_reimbursements").select("*").eq("order_id",order.id).maybeSingle(),
      admin.from("platform_settlement_adjustments").select("*").eq("order_id",order.id).order("created_at",{ascending:false}).limit(50),
      admin.from("platform_admin_audit").select("actor_user_id,action,target_type,target_id,metadata,created_at").eq("target_id",order.id).order("created_at",{ascending:false}).limit(50),
      order.merchant_id?admin.from("merchants").select("id,name,cnpj,status,online,trust_score,last_seen_at").eq("id",order.merchant_id).maybeSingle():Promise.resolve({data:null,error:null})
    ]);
    for(const result of [items,support,feedback,receivable,reimbursement,adjustments,audit,merchant])if(result.error)throw result.error;
    return scopeEntityDetail(role,{type,id:order.id,order,items:items.data??[],support:support.data??[],feedback:feedback.data??null,merchant:merchant.data??null,finance:{receivable:receivable.data??null,reimbursement:reimbursement.data??null,adjustments:adjustments.data??[]},audit:audit.data??[]});
  }

  if(type==="merchant"){
    const merchantResult=await admin.from("merchants").select("*").eq("id",id).maybeSingle();
    if(merchantResult.error)throw merchantResult.error;
    if(!merchantResult.data)throw new DomainError("MERCHANT_NOT_FOUND","Revenda não encontrada.",404);
    const [business,compliance,capabilities,payments,members,catalog,orders,support,receivables,reimbursements,adjustments,audit]=await Promise.all([
      admin.from("merchant_business_details").select("*").eq("merchant_id",id).maybeSingle(),
      admin.from("merchant_compliance").select("*").eq("merchant_id",id).maybeSingle(),
      admin.from("merchant_delivery_capabilities").select("*").eq("merchant_id",id).order("capability_code"),
      admin.from("merchant_payment_methods").select("*").eq("merchant_id",id).order("payment_method"),
      admin.from("merchant_members").select("user_id,member_role,active,display_name,created_at").eq("merchant_id",id).order("created_at"),
      admin.from("catalog_items").select("product_code,product_name,price_cents,min_price_cents,max_price_cents,pricing_mode,pricing_strategy,available_stock,active,price_confirmed_at,updated_at").eq("merchant_id",id).order("product_name"),
      admin.from("orders").select("id,public_code,status,customer_id,total_cents,payment_method,created_at,updated_at,accepted_at,dispatched_at,delivered_at,settled_at").eq("merchant_id",id).order("created_at",{ascending:false}).limit(80),
      admin.from("support_cases").select("id,order_id,category,status,message,resolution_note,created_at,updated_at").eq("merchant_id",id).order("created_at",{ascending:false}).limit(50),
      admin.from("platform_receivables").select("*").eq("merchant_id",id).order("created_at",{ascending:false}).limit(100),
      admin.from("merchant_cashback_reimbursements").select("*").eq("merchant_id",id).order("created_at",{ascending:false}).limit(100),
      admin.from("platform_settlement_adjustments").select("*").eq("merchant_id",id).order("created_at",{ascending:false}).limit(100),
      admin.from("platform_admin_audit").select("actor_user_id,action,target_type,target_id,metadata,created_at").eq("target_id",id).order("created_at",{ascending:false}).limit(50)
    ]);
    for(const result of [business,compliance,capabilities,payments,members,catalog,orders,support,receivables,reimbursements,adjustments,audit])if(result.error)throw result.error;
    const history=orders.data??[];
    const terminal=history.filter((x:any)=>["SETTLED","CANCELLED"].includes(x.status));
    const settled=terminal.filter((x:any)=>x.status==="SETTLED");
    const cancelled=terminal.filter((x:any)=>x.status==="CANCELLED");
    const delivered=history.filter((x:any)=>x.delivered_at);
    const onTime=delivered.filter((x:any)=>x.delivered_at&&x.updated_at&&new Date(x.delivered_at).getTime()<=new Date(x.updated_at).getTime());
    return scopeEntityDetail(role,{
      type,id,merchant:merchantResult.data,business:business.data??null,compliance:compliance.data??null,
      capabilities:capabilities.data??[],payments:payments.data??[],members:members.data??[],catalog:catalog.data??[],
      orders:history,support:support.data??[],finance:{receivables:receivables.data??[],reimbursements:reimbursements.data??[],adjustments:adjustments.data??[]},
      metrics:{orders:history.length,settled:settled.length,cancelled:cancelled.length,cancellationRate:terminal.length?cancelled.length/terminal.length:null,onTimeKnown:delivered.length,onTimeCount:onTime.length},
      audit:audit.data??[]
    });
  }

  const customerId=uuid(id,"customer");
  const [profile,orders,support,feedback]=await Promise.all([
    admin.from("profiles").select("user_id,referral_code,created_at,updated_at").eq("user_id",customerId).maybeSingle(),
    admin.from("orders").select("id,public_code,status,merchant_id,supplier_name_snapshot,total_cents,gross_total_cents,cashback_reserved_cents,payment_method,customer_phone_digits,postal_code,created_at,updated_at,delivered_at,settled_at,financial_state").eq("customer_id",customerId).order("created_at",{ascending:false}).limit(100),
    admin.from("support_cases").select("id,order_id,merchant_id,category,status,message,resolution_note,created_at,updated_at").eq("customer_id",customerId).order("created_at",{ascending:false}).limit(80),
    admin.from("order_feedback").select("order_id,merchant_id,rating,tags,note,created_at").eq("customer_id",customerId).order("created_at",{ascending:false}).limit(80)
  ]);
  for(const result of [profile,orders,support,feedback])if(result.error)throw result.error;
  const history=orders.data??[];
  const settled=history.filter((x:any)=>x.status==="SETTLED");
  const cancelled=history.filter((x:any)=>x.status==="CANCELLED");
  const spend=settled.reduce((sum:number,x:any)=>sum+Number(x.total_cents||0),0);
  const cashback=settled.reduce((sum:number,x:any)=>sum+Number(x.cashback_reserved_cents||0),0);
  return scopeEntityDetail(role,{type,id:customerId,profile:profile.data??null,orders:history,support:support.data??[],feedback:feedback.data??[],metrics:{orders:history.length,settled:settled.length,cancelled:cancelled.length,spendCents:spend,cashbackCents:cashback}});
}
function adminRoleAuditMatch(role:string,row:any){
  if(["superadmin","readonly"].includes(role))return true;
  const action=String(row?.action||"").toLowerCase();
  if(role==="finance")return /financial|reward|referral|reverse|settlement|commercial|incident/.test(action);
  if(role==="support")return /order|support|incident/.test(action);
  if(role==="compliance")return /merchant|application|compliance|delivery_capability|pilot|incident/.test(action);
  if(role==="operations")return !/financial|reward|referral|platform_admin|admin_access/.test(action);
  return false;
}
async function adminAuditSearch(admin:any,body:any,role:string){
  const limit=Math.min(200,Math.max(1,Number(body.limit||100)));
  let query=admin.from("platform_admin_audit")
    .select("id,actor_user_id,action,target_type,target_id,metadata,created_at")
    .order("created_at",{ascending:false})
    .limit(limit);
  if(body.actorUserId&&role==="readonly")
    throw new DomainError("ADMIN_PERMISSION_DENIED",
      "Este perfil não consulta registros por identidade administrativa.",403);
  if(body.actorUserId)query=query.eq("actor_user_id",uuid(body.actorUserId,"actor"));
  // body.action routes the endpoint; auditAction alone filters audit rows.
  if(body.auditAction)query=query.eq("action",cleanText(body.auditAction,{min:2,max:80,name:"ação"}));
  if(body.targetType)query=query.eq("target_type",cleanText(body.targetType,{min:2,max:80,name:"tipo de alvo"}));
  if(body.from){
    const from=new Date(String(body.from));
    if(!Number.isFinite(from.getTime()))throw new DomainError("INVALID_AUDIT_RANGE","Data inicial inválida.",400);
    query=query.gte("created_at",from.toISOString());
  }
  if(body.to){
    const to=new Date(String(body.to));
    if(!Number.isFinite(to.getTime()))throw new DomainError("INVALID_AUDIT_RANGE","Data final inválida.",400);
    query=query.lte("created_at",to.toISOString());
  }
  const result=await query;
  if(result.error)throw result.error;
  const q=String(body.query||"").trim().toLowerCase();
  const rows=(result.data??[]).filter((row:any)=>{
    if(!adminRoleAuditMatch(role,row))return false;
    if(!q)return true;
    const fields=role==="readonly"
      ?[row.action,row.target_type]
      :[row.action,row.target_type,row.target_id,row.actor_user_id,JSON.stringify(row.metadata||{})];
    return fields.some(v=>String(v||"").toLowerCase().includes(q));
  });
  return {results:role==="readonly"?rows.map((r:any)=>({
    id:r.id,action:r.action,target_type:r.target_type,created_at:r.created_at
  })):rows,limit};
}
/* V1.208 — all groups are checked from the service-role database per request.
   No incident text, identifiers or customer data leave this diagnostic endpoint. */
async function adminOperationalAlerts(admin:any,role:string,actorId:string){
  const checkedAt=new Date().toISOString();
  const fetchCount=async(makeQuery:()=>any)=>{
    try{
      const result=await makeQuery();
      if(result.error||!Number.isSafeInteger(result.count)||result.count<0)
        return {valid:false,count:null};
      return {valid:true,count:result.count};
    }catch{return {valid:false,count:null};}
  };
  const [all,critical,high]=await Promise.all([
    fetchCount(()=>admin.from("platform_incidents").select("id",{count:"exact",head:true}).neq("status","resolved")),
    fetchCount(()=>admin.from("platform_incidents").select("id",{count:"exact",head:true}).neq("status","resolved").eq("severity","critical")),
    fetchCount(()=>admin.from("platform_incidents").select("id",{count:"exact",head:true}).neq("status","resolved").eq("severity","high"))
  ]);
  const incidents=all.valid&&critical.valid&&high.valid&&
    all.count>=critical.count+high.count
      ?{valid:true,open:all.count,critical:critical.count,high:high.count}
      :{valid:false,open:null,critical:null,high:null};
  const operationalRole=["superadmin","operations","support"].includes(role);
  const financeRole=["superadmin","finance"].includes(role);
  const captureRole=["superadmin","operations","compliance","readonly"].includes(role);
  const portalRole=["superadmin","operations","readonly"].includes(role);
  let support:{available:boolean;valid:boolean;open:number|null;cases:number|null;reports:number|null}={available:operationalRole,valid:false,open:null,cases:null,reports:null};
  let finance={available:financeRole,valid:false,rewardFailures:null,accountingFailures:null};
  let capture={available:captureRole,valid:false,health:null};
  let portals={available:portalRole,valid:false,verified:false};
  let publication:any={available:portalRole,valid:false};
  const tasks=[];
  if(operationalRole)tasks.push((async()=>{
    // Combine existing order tickets and the new public Help/Reportar erro
    // inbox; one alert, two independently validated counts, no PII.
    const [cases,reports]=await Promise.all([
      fetchCount(()=>admin.from("support_cases").select("id",{count:"exact",head:true}).in("status",["open","in_review"])),
      fetchCount(()=>admin.from("public_requests").select("id",{count:"exact",head:true})
        .eq("request_kind","support").in("status",["new","in_review"]))
    ]);
    const valid=cases.valid&&reports.valid;
    support={available:true,valid,
      open:valid?cases.count+reports.count:null,
      cases:cases.valid?cases.count:null,
      reports:reports.valid?reports.count:null};
  })());
  if(financeRole)tasks.push((async()=>{
    const [rewards,accounting]=await Promise.all([
      fetchCount(()=>admin.from("reward_processing_failures").select("order_id",{count:"exact",head:true}).is("resolved_at",null)),
      fetchCount(()=>admin.from("settlement_accounting_failures").select("order_id",{count:"exact",head:true}).is("resolved_at",null))
    ]);
    finance={available:true,valid:rewards.valid&&accounting.valid,
      rewardFailures:rewards.valid?rewards.count:null,
      accountingFailures:accounting.valid?accounting.count:null};
  })());
  if(captureRole)tasks.push((async()=>{
    try{
      const {data,error}=await admin.rpc("admin_list_city_commercial_history_v1_205",{
        p_actor_user_id:actorId
      });
      if(!error&&data?.source==="database_authoritative"&&data?.health&&
        typeof data.health.status==="string"){
        capture={available:true,valid:true,health:data.health};
      }
    }catch{}
  })());
  if(portalRole)tasks.push((async()=>{
    try{
      // Share the same live portal probe with the legacy gate. No second
      // counter/alert is created if detailed publication evidence is present.
      const [verification,github,readiness,lastAttestation]=await Promise.all([
        verifyLivePortals(),
        publicationGithubEvidence(),
        admin.rpc("platform_launch_readiness"),
        admin.from("platform_portal_attestations")
          .select("source_sha,attestation_source,run_id,run_attempt,verified_at")
          .order("verified_at",{ascending:false}).limit(1).maybeSingle()
      ]);
      if(typeof verification?.ok==="boolean")
        portals={available:true,valid:true,verified:verification.ok===true};
      const current=publicationSummary({
        headSha:github.headSha,runs:github.runs,portals:verification,
        readiness:readiness.error?null:readiness.data,
        attestation:lastAttestation.error?null:lastAttestation.data,
        githubError:github.error,checkedAt
      });
      const history=publicationAlertInsight(current,github.runs,checkedAt);
      // System health remains the detailed drill-down. The alert only exposes
      // an allowlisted summary, not the underlying private attestation row.
      publication={available:true,valid:true,status:current.status,
        checkedAt,sourceSha:current.headSha,
        recurrence:history,
        guidance:current.guidance.slice(0,8).map((g:any)=>({
          code:g.code,level:g.level,problem:g.problem,impact:g.impact,
          action:g.action,recoveryCriteria:g.recoveryCriteria
        })),
        recovery:{verified:current.recovery.verified===true,
          historicalRestorationProven:false}};
    }catch{
      // An unavailable source must never silently clear a current warning.
      publication={available:true,valid:false};
    }
  })());
  await Promise.all(tasks);
  // V1.223: separate hourly historical evidence. Never infer an outage from a
  // missed OIDC proof or a healthy browser probe from an old SQL episode.
  let publicationHistory:any={available:false,valid:false};
  if(portalRole){
    try{
      const {data,error}=await admin.rpc("admin_portal_attestation_history_v1_223",{
        p_actor_user_id:actorId
      });
      const allowed=['current','stale','awaiting_first','job_missing',
        'job_disabled','job_changed','unverified'];
      if(!error&&data?.source==='postgres_authoritative_v1_223'&&
        data?.readOnly===true&&data?.noOutageClaim===true&&
        data?.noPersonalData===true&&
        Array.isArray(data?.episodes)&&data.episodes.length<=12&&
        allowed.includes(data?.monitor?.status)){
        publicationHistory={available:true,valid:true,monitor:data.monitor,
          state:data.state,episodes:data.episodes,
          recurrenceScope:data.recurrenceScope,noOutageClaim:true};
      }else{
        publicationHistory={available:true,valid:false};
      }
    }catch{
      publicationHistory={available:true,valid:false};
    }
  }
  // V1.224: independent cron proof + conservative trends; unavailable SQL
  // must never be interpreted as zero failures or healthy scheduling.
  let publicationTrends:any={available:false,valid:false};
  if(portalRole){
    try{
      const {data,error}=await admin.rpc("admin_portal_attestation_trends_v1_224",{
        p_actor_user_id:actorId
      });
      const monitorStates=['current','stale','awaiting_first','job_missing',
        'job_disabled','job_changed','unverified','run_failed'];
      const trendStates=['monitor_unverified','insufficient_evidence',
        'persistent_attestation_issue','recurrent_attestation_issue',
        'attestation_attention','no_recent_attestation_issue_observed'];
      const validCount=(n:any)=>Number.isSafeInteger(n)&&n>=0;
      if(!error&&data?.source==='postgres_authoritative_trends_v1_224'&&
        data?.readOnly===true&&data?.noOutageClaim===true&&
        data?.noPersonalData===true&&
        monitorStates.includes(data?.monitor?.status)&&
        trendStates.includes(data?.trend?.status)&&
        data?.trend?.scope==='OIDC_evidence_only_not_portal_uptime'&&
        data?.trend?.coveragePercentage===null&&
        validCount(data?.last24h?.scheduledSuccesses)&&
        validCount(data?.last24h?.scheduledFailures)&&
        validCount(data?.last24h?.observedSlots)&&
        validCount(data?.last24h?.clearObservations)&&
        validCount(data?.last24h?.activeObservations)&&
        validCount(data?.last24h?.unknownObservations)&&
        validCount(data?.last30d?.episodes)&&
        validCount(data?.last30d?.resolved)&&
        validCount(data?.last30d?.open)&&
        validCount(data?.last30d?.persistentOpen)){
        publicationTrends={available:true,valid:true,
          monitor:data.monitor,trend:data.trend,
          last24h:data.last24h,last30d:data.last30d,asOf:data.asOf,
          noOutageClaim:true};
      }else publicationTrends={available:true,valid:false};
    }catch{publicationTrends={available:true,valid:false};}
  }
  // V1.225: evaluate pg_cron's expected :53 UTC slot with a five-minute grace.
  // Returned guidance is strictly read-only and restricted to portal admin roles.
  let publicationMonitor:any={available:false,valid:false};
  if(portalRole){
    try{
      const {data,error}=await admin.rpc("admin_portal_attestation_monitor_v1_225",{
        p_actor_user_id:actorId
      });
      const statuses=['healthy','job_missing','job_disabled','job_changed',
        'awaiting_first','missed_run','interrupted','run_failed','run_stalled',
        'run_processing','missing_observation','evidence_unverified','unverified'];
      const severities=['none','info','warning','high'];
      const validTime=(value:any)=>value===null||typeof value==='string'&&
        Number.isFinite(Date.parse(value));
      if(!error&&data?.source==='postgres_cron_monitor_v1_225'&&
        data?.readOnly===true&&data?.noPersonalData===true&&
        data?.noOutageClaim===true&&data?.automaticRemediation===false&&
        data?.scope==='postgres_oidc_monitor_not_portal_uptime'&&
        statuses.includes(data?.status)&&severities.includes(data?.severity)&&
        Number.isSafeInteger(data?.missingSlots)&&data.missingSlots>=0&&
        data.missingSlots<=168&&
        ['cause','impact','action','recoveryCriteria'].every(key=>
          typeof data[key]==='string'&&data[key].length>=20&&
          data[key].length<=550)&&
        validTime(data?.checkedAt)&&data?.checkedAt!==null&&
        validTime(data?.expectedSlotAt)&&data?.expectedSlotAt!==null&&
        validTime(data?.graceUntil)&&data?.graceUntil!==null&&
        validTime(data?.nextDueAt)&&data?.nextDueAt!==null&&
        validTime(data?.lastRunAt)&&validTime(data?.lastSuccessAt)){
        publicationMonitor={available:true,valid:true,
          status:data.status,severity:data.severity,checkedAt:data.checkedAt,
          expectedSlotAt:data.expectedSlotAt,graceUntil:data.graceUntil,
          nextDueAt:data.nextDueAt,lastRunAt:data.lastRunAt,
          lastRunStatus:data.lastRunStatus,lastSuccessAt:data.lastSuccessAt,
          missingSlots:data.missingSlots,cause:data.cause,
          impact:data.impact,action:data.action,
          recoveryCriteria:data.recoveryCriteria,noOutageClaim:true};
      }else publicationMonitor={available:true,valid:false};
    }catch{publicationMonitor={available:true,valid:false};}
  }
  // V1.211: durable human follow-ups are returned only after PostgreSQL role scoping.
  // An unavailable RPC is explicitly marked unverified, never an empty task list.
  let followups={available:false,checkedAt:null,items:[],owners:[],events:[]};
  try{
    const {data,error}=await admin.rpc("admin_list_alert_followups_v1_211",{
      p_actor_id:actorId
    });
    if(!error&&data?.source==="database_authoritative"&&data?.readOnly===true&&
      Array.isArray(data?.followups)&&Array.isArray(data?.owners)&&
      Array.isArray(data?.events)&&typeof data?.checkedAt==="string"){
      followups={available:true,checkedAt:data.checkedAt,
        items:data.followups,owners:data.owners,events:data.events};
    }
  }catch{}
  // V1.209: hourly database provenance; unknown on any RPC error (never fake a cleared alert).
  let lifecycle={available:false,monitor:null,states:[],events:[]};
  try{
    const {data,error}=await admin.rpc("admin_operational_alert_lifecycle_v1_209",{
      p_actor_user_id:actorId
    });
    if(!error&&data?.source==="database_authoritative"&&data?.readOnly===true&&
      Array.isArray(data?.states)&&Array.isArray(data?.events)&&data?.monitor){
      lifecycle={available:true,monitor:data.monitor,
        states:data.states,events:data.events};
    }
  }catch{}
  return {source:"operational_alerts_v1_208",checkedAt,
    groups:{incidents,support,finance,capture,portals,publication,publicationHistory,publicationTrends,publicationMonitor},lifecycle,followups,readOnly:true,
    noExternalNotifications:true};
}

async function adminIncidentList(admin:any){
  const result=await admin.from("platform_incidents")
    .select("id,title,description,severity,status,source,entity_type,entity_id,assigned_admin_id,created_by,acknowledged_at,acknowledged_by,resolved_at,resolved_by,resolution_note,created_at,updated_at")
    .order("updated_at",{ascending:false})
    .limit(200);
  if(result.error)throw result.error;
  return {incidents:result.data??[]};
}

// GitHub is a public, read-only source of deployment evidence. No token is
// needed; a rate limit or outage is reported as unknown, never as healthy.
async function publicationGithubEvidence(){
  const read=async(path:string)=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch("https://api.github.com/repos/carloskk07/gassg"+path,{
        headers:{"Accept":"application/vnd.github+json","User-Agent":"TAMAO-Admin-Health/1.0"},
        signal:controller.signal
      });
      if(!response.ok)throw new Error("GITHUB_HTTP_"+response.status);
      return await response.json();
    }finally{clearTimeout(timer);}
  };
  try{
    const [main,runs]=await Promise.all([
      read("/git/ref/heads/main"),
      read("/actions/runs?branch=main&per_page=60")
    ]);
    const headSha=String(main?.object?.sha||"").toLowerCase();
    if(main?.ref!=="refs/heads/main"||main?.object?.type!=="commit"||
      !/^[a-f0-9]{40}$/.test(headSha)||!Array.isArray(runs?.workflow_runs))
      throw new Error("GITHUB_EVIDENCE_INVALID");
    return {headSha,runs:runs.workflow_runs.slice(0,60),error:null};
  }catch{
    return {headSha:null,runs:[],error:"GITHUB_EVIDENCE_UNAVAILABLE"};
  }
}

async function adminSystemHealth(admin:any){
  const started=Date.now();
  const now=new Date();
  const heartbeatCutoff=now.getTime()-15*60*1000;
  const priceCutoff=now.getTime()-24*60*60*1000;
  const [portals,readiness,paymentProvider,openSupport,openHelpReports,rewardDebt,accountingDebt,overdueReceivables,overdueCashback,activeMerchants,githubPublication,latestPortalAttestation]=await Promise.all([
    verifyLivePortals(),
    admin.rpc("platform_launch_readiness"),
    billingProviderHealth(admin),
    admin.from("support_cases").select("id",{count:"exact",head:true}).in("status",["open","in_review"]),
    admin.from("public_requests").select("id",{count:"exact",head:true})
      .eq("request_kind","support").in("status",["new","in_review"]),
    admin.from("reward_processing_failures").select("order_id",{count:"exact",head:true}).is("resolved_at",null),
    admin.from("settlement_accounting_failures").select("order_id",{count:"exact",head:true}).is("resolved_at",null),
    admin.from("platform_receivables").select("order_id",{count:"exact",head:true}).eq("status","open").lt("due_at",now.toISOString()),
    admin.from("merchant_cashback_reimbursements").select("order_id",{count:"exact",head:true}).eq("status","open").lt("due_at",now.toISOString()),
    admin.from("merchants").select("id,last_seen_at,price_confirmed_at").eq("status","active").limit(1000),
    publicationGithubEvidence(),
    admin.from("platform_portal_attestations")
      .select("source_sha,attestation_source,run_id,run_attempt,verified_at")
      .order("verified_at",{ascending:false}).limit(1).maybeSingle()
  ]);
  for(const result of [readiness,openSupport,openHelpReports,rewardDebt,accountingDebt,overdueReceivables,overdueCashback,activeMerchants]){
    if(result.error)throw result.error;
  }
  const publication=publicationSummary({
    headSha:githubPublication.headSha,runs:githubPublication.runs,
    githubError:githubPublication.error,portals,readiness:readiness.data,
    attestation:latestPortalAttestation.error?null:latestPortalAttestation.data,
    checkedAt:now.toISOString()
  });
  const activeMerchantRows=activeMerchants.data??[];
  const staleMerchantHeartbeat=activeMerchantRows.filter((m:any)=>{
    const ts=Date.parse(String(m.last_seen_at??""));
    return !Number.isFinite(ts)||ts<heartbeatCutoff;
  }).length;
  const staleMerchantPrice=activeMerchantRows.filter((m:any)=>{
    const ts=Date.parse(String(m.price_confirmed_at??""));
    return !Number.isFinite(ts)||ts<priceCutoff;
  }).length;
  if(!Number.isSafeInteger(openHelpReports.count)||openHelpReports.count<0)
    throw new DomainError("HELP_REPORT_HEALTH_UNAVAILABLE","Não foi possível contar relatos pendentes com segurança.",503);
  const queues={
    openSupport:Number(openSupport.count||0),
    pendingHelpReports:openHelpReports.count,
    rewardFailures:Number(rewardDebt.count||0),
    accountingFailures:Number(accountingDebt.count||0),
    overdueReceivables:Number(overdueReceivables.count||0),
    overdueCashback:Number(overdueCashback.count||0),
    staleMerchantHeartbeat,
    staleMerchantPrice
  };
  const critical=
    (!portals.ok)
    ||(Array.isArray(readiness.data?.securityBlockers)&&readiness.data.securityBlockers.length>0);
  const operationalQueueDegraded=
    Object.values(queues).some((x:any)=>Number(x)>0);
  // The marketplace remains operable through the manual Finance fallback if
  // the PSP is unavailable, so provider health degrades the control plane but
  // never silently disables commerce or promotes itself to a security blocker.
  const paymentProviderDegraded=paymentProvider?.ok!==true;
  const degraded=operationalQueueDegraded||paymentProviderDegraded;
  return {
    checkedAt:now.toISOString(),
    latencyMs:Date.now()-started,
    status:critical?"critical":degraded?"degraded":"healthy",
    edge:{ok:true,service:"admin-ops"},
    database:{ok:true,operationMode:readiness.data?.operationMode??null,commerceEnabled:readiness.data?.commerceEnabled===true},
    portals,
    publication,
    paymentProvider,
    queues,
    readiness:readiness.data??{}
  };
}


async function prospectIntelligence(admin:any,cityInput:unknown,stateInput:unknown,force=false){
  const city=cleanText(cityInput,{min:2,max:120,name:"município"});
  const state=String(stateInput||"").trim().toUpperCase();
  const validUF=new Set(["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"]);
  const cityKey=marketCityKey(city);
  if(!validUF.has(state)||!(/^[A-Z0-9 ]{2,120}$/.test(cityKey))){
    throw new DomainError("INVALID_PROSPECT_CITY","Informe cidade e UF válidas.",400);
  }
  const sync=await refreshAnpProspects(admin,city,state,{force});
  const warning=sync.status==="unavailable"?"Não foi possível atualizar a ANP. Último resultado conhecido preservado.":null;
  const updated=sync.updated===true;
  const [{data:prospects,error:prospectError},{data:refresh,error:refreshError},{count:interestCount,error:interestError}]=await Promise.all([
    admin.from("anp_glp_prospects")
      .select("cnpj,legal_name,address_text,distributor,anp_authorization,sigaf_status,prospect_status,notes,follow_up_at,last_contacted_at,contact_attempts,crm_version,source_checked_at")
      .eq("state",state).eq("city_key",cityKey).order("legal_name",{ascending:true}).limit(200),
    admin.from("anp_prospect_refreshes").select("last_checked_at,last_count,status").eq("state",state).eq("city_key",cityKey).maybeSingle(),
    admin.from("market_city_interests").select("lead_id",{count:"exact",head:true}).eq("state",state).ilike("city",city)
  ]);
  if(prospectError||refreshError||interestError)throw prospectError||refreshError||interestError;
  const prospectCnpjs=(prospects||[]).map((p:any)=>String(p.cnpj)).filter((x:string)=>/^[0-9]{14}$/.test(x));
  const [invites,applications]=prospectCnpjs.length?await Promise.all([
    admin.from("anp_prospect_invites")
      .select("id,cnpj,expires_at,claimed_at,application_id,revoked_at,created_at")
      .in("cnpj",prospectCnpjs).order("created_at",{ascending:false}).limit(500),
    admin.from("merchant_applications")
      .select("id,cnpj,status,created_at")
      .in("cnpj",prospectCnpjs).order("created_at",{ascending:false}).limit(500)
  ]):[{data:[],error:null},{data:[],error:null}];
  if(invites.error||applications.error)throw invites.error||applications.error;
  const latestInvites=new Map<string,any>();
  for(const item of invites.data||[])if(!latestInvites.has(item.cnpj))latestInvites.set(item.cnpj,item);
  const latestApps=new Map<string,any>();
  for(const item of applications.data||[])if(!latestApps.has(item.cnpj))latestApps.set(item.cnpj,item);
  // A merchant must match BOTH the prospect CNPJ and the registered municipality.
  // Company registration in another city must not be reported as local supply.
  const {data:merchantRows,error:merchantLookupError}=prospectCnpjs.length
    ?await admin.from("merchants")
      .select("id,cnpj,status,online")
      .in("cnpj",prospectCnpjs).limit(300)
    :{data:[],error:null};
  if(merchantLookupError)throw merchantLookupError;
  const merchantIds=(merchantRows||[]).map((m:any)=>m.id);
  const {data:merchantCities,error:merchantCityError}=merchantIds.length
    ?await admin.from("merchant_business_details").select("merchant_id,city,state")
      .in("merchant_id",merchantIds).limit(300)
    :{data:[],error:null};
  if(merchantCityError)throw merchantCityError;
  const cityByMerchant=new Map<string,any>();
  for(const cityRow of merchantCities||[])cityByMerchant.set(String(cityRow.merchant_id),cityRow);
  const localMerchantByCnpj=new Map<string,any>();
  for(const m of merchantRows||[]){
    const companyCnpj=String(m.cnpj||"").replace(/\D/g,"");
    const location=cityByMerchant.get(String(m.id));
    if(!location||String(location.state||"").toUpperCase()!==state
      ||marketCityKey(location.city)!==cityKey)continue;
    const existing=localMerchantByCnpj.get(companyCnpj);
    if(!existing||String(existing.status)!=="active")localMerchantByCnpj.set(companyCnpj,m);
  }
  const enrichedProspects=(prospects||[]).map((p:any)=>{
    const invite=latestInvites.get(p.cnpj)||null;
    const app=latestApps.get(p.cnpj)||null;
    let inviteStatus="none";
    if(invite?.claimed_at)inviteStatus="claimed";
    else if(invite?.revoked_at)inviteStatus="revoked";
    else if(invite?.expires_at&&Date.parse(invite.expires_at)<=Date.now())inviteStatus="expired";
    else if(invite)inviteStatus="active";
    const merchant=localMerchantByCnpj.get(String(p.cnpj))||null;
    return {...p,merchant:merchant?{id:merchant.id,status:merchant.status,online:merchant.online}:null,invitation:invite?{
      status:inviteStatus,expiresAt:invite.expires_at,claimedAt:invite.claimed_at,createdAt:invite.created_at
    }:{status:"none"},application:app?{id:app.id,status:app.status}:null};
  });
  const [{data:merchantScope,error:scopeError},{data:citySetting,error:citySettingError}]=await Promise.all([
    admin.rpc("market_city_offer_scope",{p_city:city,p_state:state}),
    admin.from("market_cities").select("admin_paused").eq("state",state).eq("city_key",cityKey).maybeSingle()
  ]);
  if(scopeError||citySettingError)throw scopeError||citySettingError;
  const eligibleIds=new Set(Array.isArray(merchantScope)?merchantScope.map((id:any)=>String(id)):[]);
  const commercialProspects=enrichedProspects.map((p:any)=>{
    const app=String(p.application?.status||"");
    const inv=String(p.invitation?.status||"none");
    const merchant=String(p.merchant?.status||"");
    const ready=Boolean(p.merchant?.id&&eligibleIds.has(String(p.merchant.id)));
    const dormantInvite=inv==="active"
      &&Date.now()-Date.parse(String(p.invitation?.createdAt||""))>3*24*60*60*1000;
    let nextStep=ready?"Revenda disponível para receber cotações":
      merchant==="active"?"Revisar requisitos operacionais de venda e cobertura":
      merchant?"Concluir habilitação operacional da revenda":
      app==="approved"?"Vincular empresa aprovada a uma revenda operacional":
      app==="pending"?"Analisar cadastro enviado pela empresa":
      app==="rejected"?"Solicitar correção do cadastro ao responsável":
      inv==="claimed"?"Conferir vínculo do convite com o cadastro":
      inv==="active"?(dormantInvite?"Acompanhar convite enviado sem cadastro concluído":"Aguardar cadastro do responsável"):
      "Qualificar empresa e gerar convite";
    return {...p,onboarding:{
      step:ready?"ready":merchant?"merchant":app?"application":inv==="active"?"invited":"prospect",
      hasContact:Boolean(p.last_contacted_at),inviteState:inv,applicationState:app||null,
      merchantState:merchant||null,ready,reminderRecommended:dormantInvite,
      nextStep
    }};
  });
  return {city,state,cityKey,interestCount:interestCount||0,prospects:commercialProspects,
    eligibleMerchantCount:Array.isArray(merchantScope)?merchantScope.length:0,
    cityPaused:citySetting?.admin_paused===true,
    availableCount:Number(refresh?.last_count||0),updated,checkedAt:refresh?.last_checked_at||null,
    sourceStatus:refresh?.status||"unavailable",warning,source:"ANP API Revendedores GLP",
    commerceAutomaticallyActivated:false};
}

// Never let unrelated newer marketing/privacy enquiries push an unresolved
// customer or merchant incident out of the bounded operational snapshot.
function mergePriorityHelpRequests(recent:any[],pending:any[]){
  const ids=new Set<string>();
  return [...pending,...recent].filter((x:any)=>{
    if(!x?.id||ids.has(String(x.id)))return false;
    ids.add(String(x.id));
    return true;
  });
}

async function summary(admin:any,actorUserId:string){
  const marketCityInterestsPromise=admin.from("market_city_interests")
    .select("city,state,last_seen_at")
    .not("city","is",null).order("last_seen_at",{ascending:false}).limit(1000);
  // Keep the existing 200-row general inbox, but query unresolved help
  // independently (and count ALL pending cases) so they stay actionable.
  const pendingSupportPromise=admin.from("public_requests")
    .select("id,request_kind,privacy_action,contact_name,contact_channel,contact_value,message,status,resolution_note,resolved_at,source,medium,campaign,referrer,landing_path,created_at,updated_at",{count:"exact"})
    .eq("request_kind","support")
    .in("status",["new","in_review"])
    .order("created_at",{ascending:false})
    .limit(30);
  const [apps,merchants,compliance,capabilities,referralReviews,rewardFailures,accountingFailures,receivables,reimbursements,adjustments,platformAdmins,prelaunchLeads,publicRequests,audit,incidents]=await Promise.all([
    admin.from("merchant_applications")
      .select("id,applicant_user_id,pilot_partner_draft_id,cnpj,company_name,responsible_name,phone,address_text,status,created_at,updated_at")
      .order("created_at",{ascending:false})
      .limit(50),
    admin.from("merchants")
      .select("id,name,cnpj,status,online,trust_score,address_text,delivery_fee_cents,base_eta_minutes,accepts_citywide,price_confirmed_at,last_seen_at,created_at")
      .order("created_at",{ascending:false})
      .limit(100),
    admin.from("merchant_compliance")
      .select("merchant_id,cnpj_status,anp_status,anp_reference,notes,verified_at,cnpj_verified_at,anp_verified_at,verified_by,updated_at")
      .limit(100),
    admin.from("merchant_delivery_capabilities")
      .select("merchant_id,capability_code,active,verified_at,verified_by,notes,updated_at")
      .limit(200),
    admin.from("referral_reward_reviews")
      .select("order_id,referrer_user_id,referred_user_id,risk_status,risk_reasons,reviewed_at,reviewed_by,review_notes,created_at,updated_at")
      .in("risk_status",["review_required","approved","rejected"])
      .order("created_at",{ascending:false})
      .limit(100),
    admin.from("reward_processing_failures")
      .select("order_id,attempts,last_sqlstate,last_error,next_retry_at,last_attempt_at,dead_lettered_at,resolved_at,created_at,updated_at")
      .is("resolved_at",null)
      .order("updated_at",{ascending:false})
      .limit(100),
    admin.from("settlement_accounting_failures")
      .select("order_id,attempts,last_sqlstate,last_error,next_retry_at,last_attempt_at,dead_lettered_at,resolved_at,created_at,updated_at")
      .is("resolved_at",null)
      .order("updated_at",{ascending:false})
      .limit(100),
    admin.from("platform_receivables")
      .select("order_id,merchant_id,gross_total_cents,platform_fee_bps,platform_fee_cents,status,due_at,paid_at,waived_at,reversed_at,created_at")
      .eq("status","open")
      .order("due_at",{ascending:true})
      .limit(100),
    admin.from("merchant_cashback_reimbursements")
      .select("order_id,merchant_id,cashback_cents,status,due_at,paid_at,offset_at,reversed_at,created_at")
      .eq("status","open")
      .order("due_at",{ascending:true})
      .limit(100),
    admin.from("platform_settlement_adjustments")
      .select("id,order_id,merchant_id,adjustment_type,direction,amount_cents,status,reason,reference,settled_at,created_at")
      .eq("status","open")
      .order("created_at",{ascending:true})
      .limit(100),
    admin.from("platform_admins")
      .select("user_id,active,admin_role,created_by,created_at")
      .order("created_at",{ascending:true})
      .limit(100),
    admin.from("prelaunch_leads")
      .select("id,lead_type,contact_name,business_name,phone,postal_code,city,state,city_ibge_code,interests,note,admin_note,status,submission_count,source,medium,campaign,content,term,referrer,landing_path,contacted_at,qualified_at,converted_at,closed_at,created_at,updated_at")
      .order("created_at",{ascending:false})
      .limit(200),
    admin.from("public_requests")
      .select("id,request_kind,privacy_action,contact_name,contact_channel,contact_value,message,status,resolution_note,resolved_at,source,medium,campaign,referrer,landing_path,created_at,updated_at")
      .order("created_at",{ascending:false})
      .limit(200),
    admin.from("platform_admin_audit")
      .select("id,actor_user_id,action,target_type,target_id,metadata,created_at")
      .order("created_at",{ascending:false})
      .limit(50),
    admin.from("platform_incidents")
      .select("id,title,description,severity,status,source,entity_type,entity_id,assigned_admin_id,created_by,acknowledged_at,acknowledged_by,resolved_at,resolved_by,resolution_note,created_at,updated_at")
      .order("updated_at",{ascending:false})
      .limit(100)
  ]);
  for(const result of [apps,merchants,compliance,capabilities,referralReviews,rewardFailures,accountingFailures,receivables,reimbursements,adjustments,platformAdmins,prelaunchLeads,publicRequests,audit,incidents]){
    if(result.error)throw result.error;
  }
  const {data:marketCityInterests,error:marketCityInterestError}=await marketCityInterestsPromise;
  if(marketCityInterestError)throw marketCityInterestError;
  const pendingSupport=await pendingSupportPromise;
  if(pendingSupport.error)throw pendingSupport.error;
  // A finance row must never offer a manual paid action for an existing
  // funded coupon. Resolve only the bounded open-order IDs already displayed.
  // If lookup fails, fail closed rather than label an unknown order payable.
  const openReimbursementOrderIds=(reimbursements.data??[])
    .map((row:any)=>String(row.order_id));
  const couponOrigin=openReimbursementOrderIds.length
    ?await admin.from("clube_coupon_paid_order_applications")
      .select("order_id").in("order_id",openReimbursementOrderIds)
    :{data:[],error:null};
  if(couponOrigin.error)
    throw new DomainError("COUPON_REIMBURSEMENT_CLASSIFICATION_UNAVAILABLE",
      "Não foi possível verificar o vínculo de cupons com as obrigações financeiras.",503);
  const couponReimbursementOrders=new Set(
    (couponOrigin.data??[]).map((row:any)=>String(row.order_id))
  );
  const currentAdmin=(platformAdmins.data??[]).find((x:any)=>x.user_id===actorUserId)??null;
  const actorRole=String(currentAdmin?.admin_role||"superadmin");
  const pilotPartnerInvitesPromise=admin.from("pilot_partner_invites")
    .select("id,draft_id,expires_at,claimed_at,claimed_user_id,application_id,revoked_at,created_at")
    .order("created_at",{ascending:false}).limit(200);
  const merchantBusinessDetailsPromise=admin.from("merchant_business_details")
    .select("merchant_id,legal_name,trade_name,responsible_name,phone,whatsapp,postal_code,city,state,address_text,admin_notes,updated_at")
    .limit(100);
  const pilotPartners=await admin
    .from("pilot_partner_drafts")
    .select("id,display_name,proposed_product_code,proposed_delivered_price_cents,delivery_included,price_status,onboarding_status,merchant_id,pricing_mode,min_delivered_price_cents,preferred_delivered_price_cents,max_delivered_price_cents,pricing_strategy,notes,created_at,updated_at")
    .order("created_at",{ascending:true})
    .limit(50);
  if(pilotPartners.error)throw pilotPartners.error;
  const pilotPartnerInvites=await pilotPartnerInvitesPromise;
  if(pilotPartnerInvites.error)throw pilotPartnerInvites.error;
  const invitesByDraft=new Map<string,any[]>();
  for(const invite of pilotPartnerInvites.data??[]){
    if(!invitesByDraft.has(invite.draft_id))invitesByDraft.set(invite.draft_id,[]);
    invitesByDraft.get(invite.draft_id)!.push(invite);
  }
  const applicationByDraft=new Map<string,any>();
  for(const application of apps.data??[]){
    if(!application.pilot_partner_draft_id||applicationByDraft.has(application.pilot_partner_draft_id))continue;
    applicationByDraft.set(application.pilot_partner_draft_id,application);
  }
  const merchantBusinessDetails=await merchantBusinessDetailsPromise;
  if(merchantBusinessDetails.error)throw merchantBusinessDetails.error;
  const [ownerMembers,representationReviews]=await Promise.all([
    admin.from("merchant_members")
      .select("merchant_id,user_id,member_role,active")
      .eq("member_role","owner").eq("active",true)
      .in("merchant_id",(merchants.data??[]).map((m:any)=>m.id))
      .limit(400),
    admin.from("merchant_representation_reviews")
      .select("merchant_id,owner_user_id,authority_kind,merchant_cnpj,verified_at,expires_at,revoked_at")
      .in("merchant_id",(merchants.data??[]).map((m:any)=>m.id))
      .limit(150)
  ]);
  if(ownerMembers.error||representationReviews.error)throw ownerMembers.error||representationReviews.error;

  const productCategoriesPromise=admin.from("product_categories")
    .select("category_key,category_name,active,sort_order,updated_at,updated_by")
    .order("sort_order",{ascending:true}).order("category_name",{ascending:true});
  const productProfilesPromise=admin.from("product_delivery_profiles")
    .select("product_code,product_name,category_key,delivery_class,requires_isolated_delivery,customer_visible,merchant_add_allowed,active,sort_order,updated_at,updated_by")
    .order("sort_order",{ascending:true}).order("product_name",{ascending:true}).limit(500);
  const commercialPolicy=await admin
    .from("reward_policy")
    .select("policy_key,active,platform_fee_bps,variable_cost_bps,minimum_contribution_bps,cashback_bps,direct_referral_bps,commission_hold_hours,policy_version,updated_at,updated_by,last_change_reason")
    .eq("policy_key","default")
    .single();
  if(commercialPolicy.error)throw commercialPolicy.error;
  const [productCategories,productProfiles]=await Promise.all([productCategoriesPromise,productProfilesPromise]);
  if(productCategories.error)throw productCategories.error;
  if(productProfiles.error)throw productProfiles.error;

  const billingMetricsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.rpc("admin_merchant_billing_metrics",{p_actor_user_id:actorUserId})
    : Promise.resolve({data:null,error:null});
  const billingReconciliationPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.rpc("admin_merchant_billing_reconciliation",{p_actor_user_id:actorUserId})
    : Promise.resolve({data:null,error:null});
  // #836: server-side only, requires Admin Finance role inside the SQL RPC.
  // Never expose driver's raw rows directly to browser Data API.
  const mobilityFeeReviewPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.rpc("admin_mobility_fee_review_v1_836",{p_actor_user_id:actorUserId})
    : Promise.resolve({data:null,error:null});
  const billingPaymentEventsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_billing_payment_events")
        .select("id,provider,provider_event_id,reconciliation_key,provider_correlation_id,payment_method,amount_cents,currency,occurred_at,received_at,payer_reference,status,payment_request_id,merchant_id,match_reason,applied_at,applied_by,ignored_at,ignored_by,ignore_reason,updated_at")
        .order("received_at",{ascending:false})
        .limit(200)
    : Promise.resolve({data:[],error:null});
  const billingProviderChargesPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_billing_provider_charges")
        .select("id,payment_request_id,merchant_id,provider,correlation_id,amount_cents,currency,status,provider_charge_id,provider_transaction_id,expires_at,expired_at,completed_at,paid_amount_cents,end_to_end_id,last_error_code,last_error_at,created_at,updated_at")
        .order("created_at",{ascending:false})
        .limit(200)
    : Promise.resolve({data:[],error:null});
  const billingWebhookProbesPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("payment_webhook_probes")
        .select("id,provider,resource_id,status,requested_at,expires_at,verified_at")
        .order("requested_at",{ascending:false})
        .limit(20)
    : Promise.resolve({data:[],error:null});
  const merchantPaymentAccountsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_payment_provider_accounts")
        .select("id,merchant_id,provider,provider_account_id,status,connection_mode,verification_level,credential_kind,capabilities,metadata,token_expires_at,connected_at,refreshed_at,revoked_at,last_error_code,last_error_at,updated_at")
        .order("updated_at",{ascending:false})
        .limit(1000)
    : Promise.resolve({data:[],error:null});
  const merchantPaymentProvidersPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("payment_provider_catalog")
        .select("provider_key,display_name,connection_mode,verification_level,adapter_status,supported_methods,supports_webhook,supports_lookup,requires_platform_credentials,funds_flow,sort_order,notes")
        .order("sort_order",{ascending:true})
    : Promise.resolve({data:[],error:null});
  const merchantPaymentRoutesPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_payment_routes")
        .select("id,merchant_id,payment_method,provider,connection_id,channel,verification_mode,active,priority,customer_label,confirmed_at,updated_at")
        .order("merchant_id",{ascending:true})
        .order("priority",{ascending:true})
        .limit(2000)
    : Promise.resolve({data:[],error:null});
  const merchantSaleVerificationsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_sale_payment_verifications")
        .select("id,order_id,payment_attempt_id,merchant_id,provider,verification_level,evidence_type,provider_transaction_id,amount_cents,currency,status,funds_owner,occurred_at,verified_at,created_at")
        .order("created_at",{ascending:false})
        .limit(500)
    : Promise.resolve({data:[],error:null});
  const merchantSaleAttemptsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_sale_payment_attempts")
        .select("id,order_id,merchant_id,provider,checkout_mode,amount_cents,currency,status,payment_route_id,payment_method_snapshot,verification_level,funds_owner,provider_order_id,provider_payment_id,provider_status,expires_at,approved_at,rejected_at,cancelled_at,refunded_at,last_error_code,last_error_at,pilot_guard,created_at,updated_at")
        .order("created_at",{ascending:false})
        .order("id",{ascending:false})
        .limit(500)
    : Promise.resolve({data:[],error:null});
  const billingRefundsPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_billing_payment_refunds")
        .select("id,provider,provider_event_id,original_reconciliation_key,refund_reconciliation_key,amount_cents,recoverable_amount_cents,excess_amount_cents,currency,occurred_at,received_at,status,payment_event_id,payment_request_id,merchant_id,original_payment_amount_cents,cumulative_refunded_cents,match_reason,reopened_refund_recovery_id,resolved_by,resolved_at,resolution_reference,created_at,updated_at")
        .order("occurred_at",{ascending:false})
        .limit(200)
    : Promise.resolve({data:[],error:null});
  const billingRefundRecoveriesPromise=["superadmin","finance","readonly"].includes(actorRole)
    ? admin.from("merchant_billing_refund_recoveries")
        .select("id,refund_id,merchant_id,original_payment_request_id,amount_cents,outstanding_cents,currency,status,recovery_payment_request_id,recovered_by,recovered_at,created_at,updated_at")
        .order("created_at",{ascending:false})
        .limit(200)
    : Promise.resolve({data:[],error:null});
  const [billingPlans,billingAccounts,dailyStatements,billingPaymentRequests,billingMetrics,billingReconciliation,billingPaymentEvents,billingProviderCharges,billingWebhookProbes,merchantPaymentAccounts,merchantPaymentProviders,merchantPaymentRoutes,merchantSaleVerifications,merchantSaleAttempts,billingRefunds,billingRefundRecoveries,mobilityFeeReview]=await Promise.all([
    admin.from("merchant_billing_plans")
      .select("plan_key,display_name,billing_mode,platform_fee_bps,purchase_amount_cents,credit_grant_cents,active,sort_order,policy_version,updated_by,last_change_reason,updated_at")
      .order("sort_order",{ascending:true}),
    admin.from("merchant_billing_accounts")
      .select("merchant_id,plan_key,credit_balance_cents,credit_reserved_cents,sales_hold,sales_hold_reason,sales_hold_at,last_daily_close_date,updated_at")
      .order("updated_at",{ascending:false})
      .limit(200),
    admin.from("merchant_daily_statements")
      .select("id,merchant_id,business_date,gross_sales_cents,gross_fee_cents,prepaid_credit_applied_cents,amount_due_cents,status,due_at,closed_at,paid_at,waived_at,resolution_reference,created_at,updated_at")
      .order("business_date",{ascending:false})
      .limit(300),
    admin.from("merchant_billing_payment_requests")
      .select("id,merchant_id,request_kind,plan_key,statement_id,refund_recovery_id,expected_amount_cents,platform_fee_bps_snapshot,credit_grant_cents_snapshot,merchant_reference,status,requested_by,requested_at,resolved_by,resolved_at,admin_reference,received_amount_cents,payment_method,reconciliation_key,approval_source,provider_payment_event_id,updated_at")
      .order("requested_at",{ascending:false})
      .limit(300),
    billingMetricsPromise,
    billingReconciliationPromise,
    billingPaymentEventsPromise,
    billingProviderChargesPromise,
    billingWebhookProbesPromise,
    merchantPaymentAccountsPromise,
    merchantPaymentProvidersPromise,
    merchantPaymentRoutesPromise,
    merchantSaleVerificationsPromise,
    merchantSaleAttemptsPromise,
    billingRefundsPromise,
    billingRefundRecoveriesPromise,
    mobilityFeeReviewPromise
  ]);
  for(const result of [billingPlans,billingAccounts,dailyStatements,billingPaymentRequests,billingMetrics,billingReconciliation,billingPaymentEvents,billingProviderCharges,billingWebhookProbes,merchantPaymentAccounts,merchantPaymentProviders,merchantPaymentRoutes,merchantSaleVerifications,merchantSaleAttempts,billingRefunds,billingRefundRecoveries,mobilityFeeReview]){
    if(result.error)throw result.error;
  }

  // #841: finance-only queue of contested MP invoices. Read-only, exact count,
  // oldest first so a backlog cannot hide behind the last 50 payments.
  // Never convert this queue into a payment, charge or wallet adjustment.
  const mobilityDisputeAccess=Boolean(currentAdmin?.active)&&
    ["superadmin","finance","readonly"].includes(actorRole);
  const mobilityDisputeCases=mobilityDisputeAccess
    ?await admin.from("mobility_fee_pix_invoices_v1_837")
      .select("id,driver_id,invoice_kind,plan_key,amount_cents,external_reference,provider_order_id,provider_payment_id,review_at,paid_at,created_at",{count:"exact"})
      .eq("status","review_required")
      .order("review_at",{ascending:true}).order("id",{ascending:true})
      .limit(50)
    :{data:[],error:null,count:0};
  if(mobilityDisputeCases.error||!Number.isSafeInteger(mobilityDisputeCases.count)
     ||mobilityDisputeCases.count<0
     ||!Array.isArray(mobilityDisputeCases.data))
    throw new DomainError("MOBILITY_DISPUTE_REVIEW_UNAVAILABLE",
      "A fila de contestações da mobilidade não pôde ser conferida.",503);

  const supportMetricsPromise=Promise.all([
    // The oldest unresolved cases must not disappear behind recent resolved
    // tickets. Count the entire live backlog and page beyond this sample.
    admin.from("support_cases")
      .select("id,order_id,customer_id,merchant_id,category,status,message,resolution_note,resolved_at,created_at,updated_at",{count:"exact"})
      .in("status",["open","in_review"])
      .order("created_at",{ascending:true}).order("id",{ascending:true})
      .limit(100),
    admin.from("support_cases")
      .select("id,order_id,customer_id,merchant_id,category,status,message,resolution_note,resolved_at,created_at,updated_at")
      .eq("status","resolved").order("updated_at",{ascending:false}).limit(30),
    admin.rpc("platform_business_metrics"),
    admin.rpc("platform_launch_readiness"),
    admin.rpc("admin_prelaunch_acquisition_metrics",{p_actor_user_id:actorUserId}),
    admin.rpc("admin_merchant_readiness_snapshot",{p_actor_user_id:actorUserId})
  ]);

  // V1.182: bounded, read-only financial review for interrupted buyer payments.
  // Access is inherited from the privileged summary; never expose to operational roles.
  const saleAttemptIds=[...new Set((merchantSaleAttempts.data??[])
    .map((a:any)=>String(a.order_id||""))
    .filter((id:string)=>UUID_RE.test(id)))];
  const interruptedSaleOrders=saleAttemptIds.length
    ? await admin.from("orders")
        .select("id,public_code,status,financial_state,financial_reversed_at,updated_at")
        .in("id",saleAttemptIds)
        .in("status",["CANCELLED","REASSIGNING"])
        .limit(500)
    : {data:[],error:null};
  if(interruptedSaleOrders.error)throw interruptedSaleOrders.error;

  const controlOrders=await admin
    .from("orders")
    .select("id,public_code,status,customer_id,merchant_id,proposed_merchant_id,supplier_name_snapshot,payment_method,gross_total_cents,total_cents,risk_reason,offer_expires_at,accepted_at,dispatch_due_at,dispatched_at,arriving_at,promised_by,version,address_text,postal_code,address_complement,delivery_reference,customer_phone_digits,created_at,updated_at")
    .order("updated_at",{ascending:false})
    .limit(120);
  if(controlOrders.error)throw controlOrders.error;
  const controlOrderIds=(controlOrders.data??[]).map((x:any)=>x.id).filter(Boolean);
  const controlItems=controlOrderIds.length
    ? await admin.from("order_items")
        .select("order_id,product_code,product_name,quantity,unit_price_cents,line_total_cents")
        .in("order_id",controlOrderIds)
        .order("product_code")
    : {data:[],error:null};
  if(controlItems.error)throw controlItems.error;
  const controlItemsByOrder=new Map<string,any[]>();
  for(const item of controlItems.data??[]){
    if(!controlItemsByOrder.has(item.order_id))controlItemsByOrder.set(item.order_id,[]);
    controlItemsByOrder.get(item.order_id)!.push(item);
  }

  const [supportPending,supportResolved,businessMetrics,launchReadiness,acquisitionMetrics,merchantReadiness]=await supportMetricsPromise;
  if(supportPending.error)throw supportPending.error;
  if(supportResolved.error)throw supportResolved.error;
  if(businessMetrics.error)throw businessMetrics.error;
  if(launchReadiness.error)throw launchReadiness.error;
  if(acquisitionMetrics.error)throw acquisitionMetrics.error;
  if(merchantReadiness.error)throw merchantReadiness.error;

  const referralOrderIds=(referralReviews.data??[]).map((x:any)=>x.order_id).filter(Boolean);
  const referralOrderStates=referralOrderIds.length
    ? await admin.from("orders")
        .select("id,financial_state,financial_reversed_at")
        .in("id",referralOrderIds)
    : {data:[],error:null};
  if(referralOrderStates.error)throw referralOrderStates.error;
  const referralStateByOrder=new Map((referralOrderStates.data??[]).map((x:any)=>[x.id,x]));

  const byMerchant=new Map((compliance.data??[]).map((x:any)=>[x.merchant_id,x]));
  const businessByMerchant=new Map((merchantBusinessDetails.data??[]).map((x:any)=>[x.merchant_id,x]));
  const activeOwnerByMerchant=new Map((ownerMembers.data??[]).map((x:any)=>[x.merchant_id,x.user_id]));
  const representationByMerchant=new Map((representationReviews.data??[]).map((x:any)=>[x.merchant_id,x]));
  const merchantReadinessById=new Map<string,any>(
    (merchantReadiness.data??[]).map((x:any)=>[String(x.merchantId),x] as [string,any])
  );
  const paymentAccountsByMerchant=new Map<string,any[]>();
  for(const account of merchantPaymentAccounts.data??[]){
    const key=String(account.merchant_id);
    if(!paymentAccountsByMerchant.has(key))paymentAccountsByMerchant.set(key,[]);
    paymentAccountsByMerchant.get(key)!.push(account);
  }
  const paymentRoutesByMerchant=new Map<string,any[]>();
  for(const route of merchantPaymentRoutes.data??[]){
    const key=String(route.merchant_id);
    if(!paymentRoutesByMerchant.has(key))paymentRoutesByMerchant.set(key,[]);
    paymentRoutesByMerchant.get(key)!.push(route);
  }
  const capabilitiesByMerchant=new Map<string,any[]>();
  for(const cap of capabilities.data??[]){
    if(!capabilitiesByMerchant.has(cap.merchant_id))capabilitiesByMerchant.set(cap.merchant_id,[]);
    capabilitiesByMerchant.get(cap.merchant_id)!.push(cap);
  }
  const growthApplicationFunnelPromise=
    ['superadmin','operations','readonly','compliance'].includes(actorRole)
      ?admin.rpc("admin_growth_application_funnel_v1_229",{p_actor_user_id:actorUserId})
      :Promise.resolve({data:null,error:null});
  // V1.227: aggregate only; a CRM stage is not a verified paid order.
  // Missing proof stays unavailable, never as an invented zero-count result.
  let growthNetwork:any={available:false,valid:false};
  if(['superadmin','operations','readonly','compliance'].includes(actorRole)){
    try{
      const {data,error}=await admin.rpc("admin_growth_network_overview_v1_227",{
        p_actor_user_id:actorUserId
      });
      const fields=['attributedLeads','customerInvitedLeads','merchantInvitedLeads',
        'customerInterests','merchantInterests','crmConvertedLeads','last30d',
        'merchantsWithInviteCode'];
      if(!error&&data?.source==='growth_network_server_v1_227'&&
        data?.readOnly===true&&data?.noPayout===true&&
        data?.noPersonalData===true&&
        data?.crmConversionIsNotOrderSettlement===true&&
        data?.leadScope==='consented_prelaunch_leads_only'&&
        fields.every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)&&
        Array.isArray(data?.merchantBreakdown)&&data.merchantBreakdown.length<=12){
        growthNetwork={available:true,valid:true,...data};
      }else growthNetwork={available:true,valid:false};
    }catch{growthNetwork={available:true,valid:false};}
  }
  // V1.229: a merchant's CNPJ and authentic applicant are linked to a
  // first-touch invite only after the application is submitted. Approval
  // remains separate, and no lead contact match is financial evidence.
  let growthApplicationFunnel:any={available:false,valid:false};
  if(['superadmin','operations','readonly','compliance'].includes(actorRole)){
    try{
      const {data,error}=await growthApplicationFunnelPromise;
      const counters=['applicationsAttributed','contactCandidatesUnverified',
        'applicationsApproved','approvedCnpjOwnerMatches','activeMatchedMerchants',
        'invitedByMerchants','invitedByCustomers'];
      const validRows=Array.isArray(data?.rows)&&data.rows.length<=12&&
        data.rows.every((r:any)=>r&&
          /^[0-9a-f-]{36}$/i.test(String(r.applicationId||''))&&
          typeof r.companyName==='string'&&r.companyName.length>=2&&
          r.companyName.length<=120&&
          /^[0-9A-Z]{4}$/.test(String(r.cnpjSuffix||''))&&
          ['customer','merchant'].includes(r.inviterKind)&&
          ['pending','approved','rejected'].includes(r.applicationStatus)&&
          typeof r.merchantLinked==='boolean'&&
          typeof r.activeMerchant==='boolean'&&
          typeof r.leadCandidate==='boolean'&&
          r.verified===false&&r.rewardEligible===false);
      if(!error&&data?.source==='growth_cnpj_application_funnel_v1_229'&&
        data?.readOnly===true&&data?.noPayout===true&&
        data?.noPersonalContactData===true&&
        data?.attributionNeverFinancialProof===true&&
        data?.firstLevelOnly===true&&
        counters.every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)&&
        data.invitedByMerchants+data.invitedByCustomers===data.applicationsAttributed&&
        data.activeMatchedMerchants<=data.approvedCnpjOwnerMatches&&
        data.approvedCnpjOwnerMatches<=data.applicationsApproved&&
        data.contactCandidatesUnverified<=data.applicationsAttributed&&
        validRows){
        growthApplicationFunnel={available:true,valid:true,...data};
      }else growthApplicationFunnel={available:true,valid:false};
    }catch{growthApplicationFunnel={available:true,valid:false};}
  }
  const summaryResult={
    applications:apps.data??[],
    pilotPartners:(pilotPartners.data??[]).map((p:any)=>{
      const inviteHistory=invitesByDraft.get(p.id)??[];
      const now=Date.now();
      const activeInvite=inviteHistory.find((invite:any)=>
        !invite.claimed_at&&!invite.revoked_at&&Date.parse(invite.expires_at)>now
      )??null;
      const latestInvite=inviteHistory[0]??null;
      const application=applicationByDraft.get(p.id)??null;
      // A submitted application alone is NOT evidence that the invite was
      // claimed. Require the same permanent account and application as the
      // claimed invitation; the transactional RPC checks auth.users as well.
      const claimedInvite=application?inviteHistory.find((invite:any)=>
        Boolean(invite.claimed_at)&&Boolean(invite.claimed_user_id)&&
        invite.application_id===application.id&&
        invite.claimed_user_id===application.applicant_user_id
      )??null:null;
      const converted=p.onboarding_status==="converted"||Boolean(p.merchant_id);
      const readiness:any=p.merchant_id?merchantReadinessById.get(String(p.merchant_id))??null:null;
      const cancelled=p.onboarding_status==="cancelled";
      let inviteStatus="none";
      if(claimedInvite)inviteStatus="claimed";
      else if(activeInvite)inviteStatus="active";
      else if(latestInvite?.revoked_at)inviteStatus="revoked";
      else if(latestInvite&&Date.parse(latestInvite.expires_at)<=now)inviteStatus="expired";
      let nextAction="issue_invite";
      if(cancelled)nextAction="none";
      else if(converted)nextAction=String(readiness?.nextAction||"merchant_setup_review");
      else if(application?.status==="rejected")nextAction="partner_resubmit";
      else if(claimedInvite)nextAction="review_and_convert";
      else if(activeInvite)nextAction="partner_claim_invite";
      else if(latestInvite)nextAction="issue_new_invite";
      return {
        ...p,
        activeInvite:activeInvite?{
          id:activeInvite.id,
          expiresAt:activeInvite.expires_at,
          createdAt:activeInvite.created_at
        }:null,
        onboarding:{
          inviteStatus,
          inviteExpiresAt:activeInvite?.expires_at??latestInvite?.expires_at??null,
          inviteClaimedAt:claimedInvite?.claimed_at??null,
          ownerClaimed:Boolean(claimedInvite),
          application:application?{
            id:application.id,
            status:application.status,
            companyName:application.company_name,
            cnpj:application.cnpj,
            responsibleName:application.responsible_name,
            phone:application.phone,
            addressText:application.address_text,
            updatedAt:application.updated_at
          }:null,
          merchantCreated:converted,
          readiness,
          nextAction,
          steps:[
            {key:"invite",done:Boolean(activeInvite||claimedInvite||converted),status:inviteStatus},
            {key:"claim",done:Boolean(claimedInvite),status:claimedInvite?"done":"pending"},
            {key:"application",done:Boolean((application&&["pending","approved"].includes(application.status))||converted),status:application?.status??(converted?"converted":"pending")},
            {key:"merchant",done:converted,status:converted?"done":"pending"},
            {key:"owner",done:Boolean(readiness?.ownerReady),status:readiness?.ownerReady?"done":"pending"},
            {key:"compliance",done:Boolean(readiness?.complianceReady),status:readiness?.complianceReady?"done":"pending"},
            {key:"payment",done:Boolean(readiness?.paymentReady),status:readiness?.paymentReady?"done":"pending"},
            {key:"offer",done:Boolean(readiness?.commercialReady),status:readiness?.commercialReady?"done":"pending"},
            {key:"online",done:Boolean(readiness?.offerReady),status:readiness?.offerReady?"done":"pending"}
          ]
        }
      };
    }),
    merchants:(merchants.data??[]).map((m:any)=>({
      ...m,
      compliance:byMerchant.get(m.id)??null,
      activeOwnerUserId:activeOwnerByMerchant.get(m.id)??null,
      representationReview:representationByMerchant.get(m.id)??null,
      businessDetails:businessByMerchant.get(m.id)??null,
      deliveryCapabilities:capabilitiesByMerchant.get(m.id)??[],
      readiness:merchantReadinessById.get(m.id)??null,
      paymentAccounts:paymentAccountsByMerchant.get(String(m.id))??[],
      paymentAccount:(paymentAccountsByMerchant.get(String(m.id))??[]).find((x:any)=>x.provider==="mercadopago")??null,
      paymentRoutes:paymentRoutesByMerchant.get(String(m.id))??[]
    })),
    merchantReadiness:merchantReadiness.data??[],
    businessMetrics:businessMetrics.data??{},
    launchReadiness:launchReadiness.data??{},
    commercialPolicy:commercialPolicy.data??null,
    merchantPayments:{
      globalDirectPaymentsEnabled:
        String(Deno.env.get("MERCHANT_DIRECT_PAYMENTS_ENABLED")??"").trim()==="1",
      fundsOwner:"merchant",
      tamaoReceivesSaleProceeds:false,
      providerCatalog:merchantPaymentProviders.data??[],
      routes:merchantPaymentRoutes.data??[],
      verifications:merchantSaleVerifications.data??[],
      attempts:merchantSaleAttempts.data??[],
      interruptedOrders:interruptedSaleOrders.data??[],
      reviewSampleLimited:(merchantSaleAttempts.data??[]).length>=500
    },
    mobilityBilling:mobilityFeeReview.data??null,
    mobilityDisputes:mobilityDisputeAccess
      ?{source:"psp_review_queue",total:mobilityDisputeCases.count,
        cases:mobilityDisputeCases.data,truncated:mobilityDisputeCases.count>50}
      :null,
    merchantBilling:{
      plans:billingPlans.data??[],
      accounts:billingAccounts.data??[],
      statements:dailyStatements.data??[],
      paymentRequests:billingPaymentRequests.data??[],
      paymentEvents:billingPaymentEvents.data??[],
      refunds:billingRefunds.data??[],
      refundRecoveries:billingRefundRecoveries.data??[],
      providerCharges:billingProviderCharges.data??[],
      webhookProbes:billingWebhookProbes.data??[],
      paymentAccounts:merchantPaymentAccounts.data??[],
      paymentIngress:billingPaymentIngressReadiness(),
      metrics:billingMetrics.data??null,
      reconciliation:billingReconciliation.data??null
    },
    productRegistry:{
      categories:productCategories.data??[],
      products:productProfiles.data??[]
    },
    supportCases:[...(supportPending.data??[]),...(supportResolved.data??[])],
    supportCasesPendingTotal:supportPending.count??(supportPending.data??[]).length,
    controlOrders:(controlOrders.data??[]).map((o:any)=>({
      ...o,
      items:controlItemsByOrder.get(o.id)??[]
    })),
    finance:{
      receivables:receivables.data??[],
      cashbackReimbursements:(reimbursements.data??[]).map((row:any)=>({
        ...row,couponBacked:couponReimbursementOrders.has(String(row.order_id))
      })),
      adjustments:adjustments.data??[]
    },
    currentAdmin,
    platformAdmins:platformAdmins.data??[],
    prelaunchLeads:prelaunchLeads.data??[],
    marketCityInterests:marketCityInterests??[],
    acquisitionMetrics:acquisitionMetrics.data??{},
    growthNetwork,
    growthApplicationFunnel,
    publicRequests:mergePriorityHelpRequests(publicRequests.data??[],pendingSupport.data??[]),
    pendingHelpReportTotal:pendingSupport.count??(pendingSupport.data??[]).length,
    pendingHelpReportSampleLimited:Number(pendingSupport.count??0)>(pendingSupport.data??[]).length,
    rewardFailures:rewardFailures.data??[],
    accountingFailures:accountingFailures.data??[],
    referralReviews:(referralReviews.data??[]).map((x:any)=>{
      const state:any=referralStateByOrder.get(x.order_id);
      return {
        ...x,
        financialState:state?.financial_state??null,
        financialReversedAt:state?.financial_reversed_at??null
      };
    }),
    incidents:incidents.data??[],
    recentAudit:audit.data??[]
  };
  return scopeAdminSummary(actorRole,summaryResult);
}

Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("Origin");
  if(!originAllowed(origin))return json({error:"ORIGIN_NOT_ALLOWED"},403,origin);
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});
  if(req.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405,origin);

  try{
    const user=await authenticatedUser(req);
    const body=await readJsonBody(req);
    const action=String(body.action??"summary");

    const admin=createClient(SUPABASE_URL,SECRET_KEY,{
      auth:{persistSession:false,autoRefreshToken:false}
    });

    await enforceApiQuota(admin,{
      userId:user.id,
      actionName:"admin-ops",
      limit:120,
      windowSeconds:60
    });
    const adminAccess=await requireAdmin(admin,user.id);
    requireAdminAction(String(adminAccess.admin_role||"superadmin"),action);

    if(action==="network-fee-package-status"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente Financeiro ou Superadmin consulta o fundo da Rede.",403);
      }
      const [summary,conservation,payouts,direct,celebra,adsPool]=await Promise.all([
        admin.rpc("network_fee_package_admin_summary_v1_1030",{p_actor:user.id}),
        admin.rpc("network_fee_package_conservation_v1_1030",{p_actor:user.id}),
        admin.rpc("network_fee_payout_program_overview_v1_1031",{p_actor:user.id}),
        admin.rpc("network_direct_module_admin_v1_1044",{p_actor:user.id}),
        admin.rpc("network_celebra_admin_v1_1046",{p_actor:user.id}),
        admin.rpc("network_ads_pool_admin_summary_v1_1154",{p_actor:user.id})
      ]);
      if(summary.error||conservation.error||payouts.error||direct.error||celebra.error||adsPool.error)
        throw summary.error||conservation.error||payouts.error||direct.error||celebra.error||adsPool.error;
      if(adsPool.data?.source!=="network_ads_pool_admin_v1_1154"||
        adsPool.data?.readOnly!==true||adsPool.data?.payoutsEnabled!==false||
        adsPool.data?.poolBps!==1000||
        typeof adsPool.data?.accrualEnabled!=="boolean"||
        typeof adsPool.data?.redemptionTermsApproved!=="boolean"||
        !Array.isArray(adsPool.data?.sources)||
        !adsPool.data.sources.every((item:Record<string,unknown>)=>
          ["ads_verified_view","ads_fixed_campaign"].includes(String(item.kind))&&
          ["receipts","poolMicrocents","pendingMicrocents","validatedMicrocents",
            "reversedMicrocents","unallocatedMicrocents"].every(k=>Number.isSafeInteger(Number(item[k]))&&Number(item[k])>=0)))
        throw new DomainError("NETWORK_ADS_POOL_STATUS_UNVERIFIED",
          "O fundo da publicidade não passou na conferência.",503);
      if(celebra.data?.source!=="network_celebra_admin_v1_1046"||
         celebra.data.readOnly!==true||celebra.data.moneyMoved!==false||
         celebra.data.cashPayoutsEnabled!==false||
         !Array.isArray(celebra.data.items)||celebra.data.items.length!==2||
         !celebra.data.items.every((c:Record<string,unknown>)=>
           typeof c.key==="string"&&typeof c.enabled==="boolean"&&
           ["budgetLimitCents","spentCents","memberLimitCents","extraBps",
             "validatedAwards","reversedAwards"].every(k=>Number.isSafeInteger(c[k]))))
        throw new DomainError("NETWORK_CELEBRA_STATUS_UNVERIFIED",
          "Não foi possível conferir as campanhas especiais.",503);
      if(direct.data?.source!=="network_direct_admin_v1_1044"||
        direct.data.readOnly!==true||direct.data.cashPayoutsEnabled!==false||
        direct.data.moneyMoved!==false||
        !["mobility","club"].every(m=>
          typeof direct.data.modules?.[m]?.enabled==="boolean"&&
          Number.isSafeInteger(direct.data.modules[m].inviterBps)&&
          Number.isSafeInteger(direct.data.modules[m].validatedAwards)&&
          Number.isSafeInteger(direct.data.modules[m].reversedAwards)&&
          Number.isSafeInteger(direct.data.modules[m].validatedCents)))
        throw new DomainError("NETWORK_DIRECT_STATUS_UNVERIFIED",
          "O resumo de bonificações diretas não foi confirmado.",503);
      if(summary.data?.source!=="network_fee_package_admin_v1_1030"||
        summary.data.readOnly!==true||summary.data.payoutsEnabled!==false||
        conservation.data?.source!=="network_conservation_v1_1030"||
        conservation.data.readOnly!==true||
        conservation.data.payoutsEnabled!==false||
        !Number.isSafeInteger(Number(conservation.data.violations))||
        payouts.data?.source!=="network_payout_overview_v1_1031"||
        payouts.data.readOnly!==true||payouts.data.payoutsEnabled!==false||
        payouts.data.moneyMoved!==false||
        !Number.isSafeInteger(Number(payouts.data.activeReservations))||
        !Number.isSafeInteger(Number(payouts.data.reversalReviews))||
        !Number.isSafeInteger(Number(payouts.data.reservedCents))){
        throw new DomainError("NETWORK_FINANCE_REPORT_UNVERIFIED",
          "Não foi possível conferir a contabilidade da Rede.",503);
      }
      const [adsPolicy,adsValidated,adsReversed]=await Promise.all([
        admin.from("network_module_ads_bonus_policy_v1_1041")
          .select("enabled,inviter_bps,maturation_days,terms_approved_at")
          .eq("singleton",true).single(),
        admin.from("network_module_ads_bonus_awards_v1_1041")
          .select("campaign_id",{count:"exact",head:true}).eq("status","validated"),
        admin.from("network_module_ads_bonus_awards_v1_1041")
          .select("campaign_id",{count:"exact",head:true}).eq("status","reversed")
      ]);
      if(adsPolicy.error||adsValidated.error||adsReversed.error||
         typeof adsPolicy.data?.enabled!=="boolean"||
         !Number.isSafeInteger(adsPolicy.data.inviter_bps)||
         !Number.isSafeInteger(adsPolicy.data.maturation_days)||
         !Number.isSafeInteger(adsValidated.count)||
         !Number.isSafeInteger(adsReversed.count))
        throw new DomainError("NETWORK_MODULE_ADS_STATUS_UNVERIFIED",
          "O resumo de benefícios de publicidade não foi confirmado.",503);
      const moduleAds={
        source:"network_module_ads_admin_v1_1042",readOnly:true,
        enabled:adsPolicy.data.enabled,
        inviterBps:adsPolicy.data.inviter_bps,
        maturityDays:adsPolicy.data.maturation_days,
        termsApproved:!!adsPolicy.data.terms_approved_at,
        validatedAwards:adsValidated.count,
        reversedAwards:adsReversed.count,
        cashPayoutsEnabled:false
      };
      return json({...summary.data,conservation:conservation.data,
        payouts:payouts.data,moduleAds,moduleDirect:direct.data,
        adsPool:adsPool.data,celebra:celebra.data},200,origin);
    }
    if(action==="network-ads-pool-terms-set"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A aprovação de termos da Rede exige Superadmin.",403);
      const ref=String(body.termsReference||"").trim();
      if(typeof body.approved!=="boolean"||
         (body.approved&&!/^[^<>]{12,160}$/.test(ref)))
        throw new DomainError("NETWORK_ADS_TERMS_NOT_PUBLISHED",
          "Informe a referência de termos efetivamente publicados e aprovados.",400);
      const {data,error}=await admin.rpc("network_ads_pool_terms_set_v1_1155",{
        p_actor:user.id,p_approved:body.approved,
        p_reference:body.approved?ref:null
      });
      if(error)throw error;
      if(data?.source!=="network_ads_pool_terms_v1_1155"||
          data.termsApproved!==body.approved||
          data.moneyMoved!==false||data.automaticPayouts!==false)
        throw new DomainError("NETWORK_ADS_TERMS_UPDATE_UNVERIFIED",
          "A decisão de resgate publicitário não foi confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="network-fee-package-set-enabled"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o Superadmin altera a distribuição.",403);
      if(typeof body.enabled!=="boolean"||
        body.enabled===true&&(
          typeof body.termsReference!=="string"||
          body.termsReference.trim().length<12||
          body.termsReference.trim().length>160)){
        throw new DomainError("NETWORK_POLICY_TERMS_REQUIRED",
          "Antes de ativar, identifique a versão aprovada dos termos.",400);
      }
      const {data,error}=await admin.rpc("network_fee_package_set_enabled_v1_1030",{
        p_actor:user.id,p_enabled:body.enabled,
        p_terms_reference:String(body.termsReference||"").trim()
      });
      if(error)throw error;
      if(data?.source!=="network_policy_v1_1030"||
        data.accrualEnabled!==body.enabled||data.payoutsEnabled!==false||
        data.moneyMoved!==false)
        throw new DomainError("NETWORK_POLICY_UPDATE_UNVERIFIED",
          "Não foi possível confirmar a regra da Rede.",503);
      return json(data,200,origin);
    }

    if(action==="network-celebra-set-enabled"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A campanha especial só pode ser autorizada pelo Superadmin.",403);
      const campaign=String(body.campaign||"");
      const budget=Number(body.budgetCents);
      const terms=String(body.termsReference||"").trim();
      if(!["natal_2026","ano_novo_2027"].includes(campaign)||
         typeof body.enabled!=="boolean"||
         (body.enabled&&(!Number.isSafeInteger(budget)||
           ![2000,5000,10000].includes(budget)||
           !/^[^<>]{12,160}$/.test(terms))))
        throw new DomainError("NETWORK_CELEBRA_POLICY_INVALID",
          "Selecione a campanha, um orçamento máximo e os termos aprovados.",400);
      const {data,error}=await admin.rpc("network_celebra_set_enabled_v1_1046",{
        p_actor:user.id,p_key:campaign,p_enabled:body.enabled,
        p_budget_cents:body.enabled?budget:null,
        p_terms_reference:body.enabled?terms:null
      });
      if(error)throw error;
      if(data?.source!=="network_celebra_policy_v1_1046"||
         data.campaignKey!==campaign||data.enabled!==body.enabled||
         data.cashPayoutsEnabled!==false||data.moneyMoved!==false)
        throw new DomainError("NETWORK_CELEBRA_POLICY_UNVERIFIED",
          "O estado da campanha não foi confirmado.",503);
      return json(data,200,origin);
    }

    if(action==="network-direct-module-set-enabled"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o Superadmin pode alterar bonificações diretas.",403);
      const kind=String(body.module||"");
      if(!["mobility","club"].includes(kind)||typeof body.enabled!=="boolean"||
        (body.enabled&&(
          typeof body.termsReference!=="string"||
          !/^[^<>]{12,160}$/.test(body.termsReference.trim()))))
        throw new DomainError("NETWORK_DIRECT_POLICY_INVALID",
          "Módulo ou referência real de termos aprovados inválidos.",400);
      const {data,error}=await admin.rpc("network_direct_module_set_enabled_v1_1044",{
        p_actor:user.id,p_module:kind,p_enabled:body.enabled,
        p_terms_reference:body.enabled?body.termsReference.trim():null
      });
      if(error)throw error;
      if(data?.source!=="network_direct_policy_v1_1044"||
        data.module!==kind||data.enabled!==body.enabled||
        data.cashPayoutsEnabled!==false||data.moneyMoved!==false)
        throw new DomainError("NETWORK_DIRECT_POLICY_UNVERIFIED",
          "A política não foi confirmada no banco.",503);
      return json(data,200,origin);
    }

    if(action==="network-module-ads-set-enabled"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o Superadmin altera os benefícios da Rede.",403);
      if(typeof body.enabled!=="boolean"||
          (body.enabled===true&&
          (typeof body.termsReference!=="string"||
            !/^[^<>]{12,160}$/.test(body.termsReference.trim()))))
        throw new DomainError("NETWORK_ADS_BENEFITS_TERMS_REQUIRED",
          "Apresente a referência real dos termos aprovados.",400);
      const {data,error}=await admin.rpc("network_module_ads_bonus_set_enabled_v1_1041",{
        p_actor:user.id,p_enabled:body.enabled,
        p_terms_reference:body.enabled?body.termsReference.trim():null
      });
      if(error)throw error;
      if(data?.source!=="network_ads_bonus_policy_v1_1041"||
        data.enabled!==body.enabled||data.cashPayoutsEnabled!==false)
        throw new DomainError("NETWORK_ADS_BENEFITS_UNVERIFIED",
          "A política de benefícios não foi confirmada no banco.",503);
      return json({...data,moneyMoved:false},200,origin);
    }

    if(action==="support-cases-page"){
      if(!["superadmin","operations","support"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Seu perfil não pode consultar atendimentos de clientes.",403);
      const page=Number(body.page);
      if(!Number.isSafeInteger(page)||page<1||page>10000)
        throw new DomainError("INVALID_SUPPORT_PAGE","Página de atendimento inválida.",400);
      const {data,count,error}=await admin.from("support_cases")
        .select("id,order_id,customer_id,merchant_id,category,status,message,resolution_note,resolved_at,created_at,updated_at",{count:"exact"})
        .in("status",["open","in_review"])
        .order("created_at",{ascending:true}).order("id",{ascending:true})
        .range(page*100,page*100+99);
      if(error)throw new DomainError("SUPPORT_PAGE_UNAVAILABLE",
        "Não foi possível carregar mais atendimentos.",503);
      return json({source:"admin_support_cases_page_v1_493",readOnly:true,
        page,pageSize:100,total:count??0,items:data??[]},200,origin);
    }

    if(action==="support-reports-page"){
      // The first 30 pending reports are in the summary; pages after that
      // remain available on demand. Never expose privacy/general requests.
      if(!["superadmin","operations","support"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Seu perfil não pode consultar relatos de suporte.",403);
      const page=Number(body.page);
      if(!Number.isSafeInteger(page)||page<0||page>10000)
        throw new DomainError("INVALID_SUPPORT_PAGE","Página de suporte inválida.",400);
      const {data,count,error}=await admin.from("public_requests")
        .select("id,request_kind,privacy_action,contact_name,contact_channel,contact_value,message,status,resolution_note,resolved_at,source,medium,campaign,referrer,landing_path,created_at,updated_at",{count:"exact"})
        .eq("request_kind","support")
        .in("status",["new","in_review"])
        .order("created_at",{ascending:false})
        .order("id",{ascending:true})
        .range(page*30,page*30+29);
      if(error)throw new DomainError("SUPPORT_PAGE_UNAVAILABLE",
        "Não foi possível consultar os relatos de suporte.",503);
      return json({source:"admin_support_reports_page_v1",readOnly:true,
        page,pageSize:30,total:count??0,items:data??[]},200,origin);
    }

    if(action==="clube-coupon-mp-payout-inspect"){
      // Mercado Pago Payouts READ ONLY. No POST /v1/payouts, no refund,
      // no transfer and no privileged finance RPC. Strictly separate the
      // provider's "success/accredited" from proof of the merchant payee.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A conferência de repasses exige perfil financeiro.",403);
      const orderId=String(body.orderId??"").trim();
      const payoutId=String(body.payoutId??"").trim();
      const transactionId=String(body.transactionId??"").trim();
      if(!UUID_RE.test(orderId)||
         !/^POP[A-Za-z0-9]{12,60}$/.test(payoutId)||
         !/^TOP[A-Za-z0-9]{12,60}$/.test(transactionId))
        throw new DomainError("COUPON_PAYOUT_INPUT_INVALID",
          "Informe pedido, lote e transação Mercado Pago válidos.",400);
      await enforceApiQuota(admin,{
        userId:user.id,actionName:"admin-coupon-mp-payout-inspect",
        limit:5,windowSeconds:600
      });
      const [orderResult,applicationResult,reimbursementResult]=await Promise.all([
        admin.from("orders").select("id,status,financial_state,financial_reversed_at,merchant_id,customer_id,gross_total_cents,total_cents,cashback_reserved_cents").eq("id",orderId).maybeSingle(),
        admin.from("clube_coupon_paid_order_applications").select("order_id,invoice_id,voucher_id,customer_user_id,quoted_merchant_id,face_cents,net_proceeds_reference,original_order_cashback_cents,original_order_total_cents").eq("order_id",orderId).maybeSingle(),
        admin.from("merchant_cashback_reimbursements").select("order_id,merchant_id,cashback_cents,status").eq("order_id",orderId).maybeSingle()
      ]);
      for(const result of [orderResult,applicationResult,reimbursementResult])
        if(result.error)throw result.error;
      const order=orderResult.data,application=applicationResult.data;
      const reimbursement=reimbursementResult.data;
      if(!order||!application||!reimbursement)
        return json({
          source:"coupon_merchant_payout_inspection_v1",
          readOnly:true,moneyMoved:false,available:false,
          providerTransactionAccredited:false,merchantBeneficiaryVerified:false,
          merchantExternalSettlementVerified:false,eligibleForFinancialWrite:false,
          reason:"COUPON_PAYOUT_ACCOUNTING_NOT_ELIGIBLE"
        },200,origin);
      // Derive merchant readiness from the existing records ONLY, never
      // from user-supplied CNPJ or PSP JSON. A verified checkout connection
      // is not evidence of Pix payout recipient ownership.
      const [invoiceResult,voucherResult,merchantResult,merchantAccountResult]=await Promise.all([
        admin.from("clube_coupon_paid_invoices")
          .select("id,status,paid_at,provider_order_id,provider_payment_id,customer_user_id,sale_price_cents,coupon_face_cents,coupons_per_pack,net_proceeds_cents,net_proceeds_reference,net_proceeds_verified_at,sponsor_covered_cents")
          .eq("id",application.invoice_id).maybeSingle(),
        admin.from("clube_coupon_paid_issuances")
          .select("id,invoice_id,customer_user_id,face_cents,status,redeemed_order_id")
          .eq("id",application.voucher_id).maybeSingle(),
        admin.from("merchants").select("id,cnpj")
          .eq("id",order.merchant_id).maybeSingle(),
        admin.from("merchant_payment_provider_accounts")
          .select("merchant_id,provider,provider_account_id,status,connection_mode,verification_level,connected_at,revoked_at")
          .eq("merchant_id",order.merchant_id)
          .eq("provider","mercadopago").maybeSingle()
      ]);
      for(const result of [invoiceResult,voucherResult,merchantResult,merchantAccountResult])
        if(result.error)throw result.error;
      const invoice=invoiceResult.data;
      const recipientReadiness=couponMerchantRecipientReadiness({
        merchant:merchantResult.data,
        account:merchantAccountResult.data
      });
      const sponsorVerified=await couponOwnerSponsorVerified(admin,invoice);
      const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
      if(!mercadoPagoConfigured(token))
        return json({
          source:"coupon_merchant_payout_inspection_v1",
          readOnly:true,available:false,moneyMoved:false,
          providerTransactionAccredited:false,merchantBeneficiaryVerified:false,
          merchantExternalSettlementVerified:false,eligibleForFinancialWrite:false,
          reason:"MERCADOPAGO_NOT_CONFIGURED",recipientReadiness
        },200,origin);
      const response=await mercadoPagoFetch(
        "/v1/payouts/"+payoutId+"/transactions/"+transactionId,{
          accessToken:token,method:"GET",timeoutMs:8000
        });
      if(!response.ok)throw new DomainError("COUPON_PAYOUT_PROVIDER_UNAVAILABLE",
        "A transação de repasse não pôde ser consultada no Mercado Pago.",503);
      const transaction=await readMercadoPagoJson(response);
      if(transaction?.payout_id&&String(transaction.payout_id)!==payoutId)
        throw new DomainError("COUPON_PAYOUT_BATCH_MISMATCH",
          "A transação retornada pertence a outro lote.",409);
      return json({
        ...couponMerchantPayoutEvidence({
          payoutId,transactionId,transaction,reimbursement,application,order,invoice,
          sponsorVerified,voucher:voucherResult.data
        }),
        available:true,providerCheckedAt:new Date().toISOString(),
        recipientReadiness
      },200,origin);
    }

    if(action==="clube-coupon-mp-release-inspect"||
       action==="clube-coupon-mp-funding-finalize"){
      // One fresh, authenticated PSP/CSV verification for both paths.
      // Inspection stays read-only. Only superadmin may explicitly persist
      // the proof via the ALREADY installed, idempotent finance RPC.
      const finalize=action==="clube-coupon-mp-funding-finalize";
      if(finalize&&String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o superadministrador pode registrar o dinheiro líquido.",403);
      if(!finalize&&
         !["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A conferência do dinheiro líquido exige perfil financeiro.",403);
      if(finalize){
        if(body.confirmation!=="CONFIRMAR_LIQUIDO"||
           !Number.isSafeInteger(body.expectedNetCents)||
           body.expectedNetCents<=0||
           typeof body.expectedEvidenceReference!=="string"||
           body.expectedEvidenceReference.length<8||
           body.expectedEvidenceReference.length>240)
          throw new DomainError("COUPON_NET_CONFIRMATION_REQUIRED",
            "Conferência prévia e confirmação explícita são obrigatórias.",400);
      }
      const invoiceId=String(body.invoiceId??"").trim();
      const fileName=String(body.reportFileName??"").trim();
      if(!UUID_RE.test(invoiceId)||
         !/^[A-Za-z0-9][A-Za-z0-9._-]{7,140}\.csv$/.test(fileName))
        throw new DomainError("COUPON_RELEASE_INPUT_INVALID",
          "Informe uma fatura e um relatório CSV válidos.",400);
      await enforceApiQuota(admin,{
        userId:user.id,actionName:finalize
          ?"admin-mp-coupon-funding-finalize"
          :"admin-mp-coupon-release-inspect",
        limit:3,windowSeconds:600
      });
      const {data:invoice,error:invoiceError}=await admin
        .from("clube_coupon_paid_invoices")
        .select("id,status,paid_at,provider_order_id,provider_payment_id,sale_price_cents,coupon_face_cents,coupons_per_pack,sponsor_covered_cents")
        .eq("id",invoiceId).maybeSingle();
      if(invoiceError&&["42P01","PGRST205"].includes(String(invoiceError.code??"")))
        return json({source:"coupon_mp_released_net_evidence_v1",
          readOnly:true,eligible:false,moneyMoved:false,
          merchantPayoutVerified:false,couponFundingApplied:false,
          available:false,reason:"COUPON_FINANCE_SCHEMA_NOT_INSTALLED"},200,origin);
      if(invoiceError)throw invoiceError;
      if(!invoice||invoice.status!=="paid"||!invoice.paid_at||
         !invoice.provider_order_id||!invoice.provider_payment_id)
        return json({source:"coupon_mp_released_net_evidence_v1",
          readOnly:true,eligible:false,moneyMoved:false,
          merchantPayoutVerified:false,couponFundingApplied:false,
          available:false,reason:"COUPON_PAID_PROOF_NOT_FOUND"},200,origin);
      const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
      if(!mercadoPagoConfigured(token))
        throw new DomainError("MERCADOPAGO_NOT_CONFIGURED",
          "A conta recebedora TAMÃO não está configurada.",503);
      // Only download an exact CSV returned by the authenticated account
      // itself, never arbitrary user-selected paths or remote URLs.
      const listResponse=await mercadoPagoFetch("/v1/account/release_report/list",{
        accessToken:token,method:"GET",timeoutMs:8000
      });
      if(!listResponse.ok)throw new DomainError("MP_RELEASE_LIST_UNAVAILABLE",
        "Não foi possível consultar os relatórios na conta TAMÃO.",503);
      const listing=await readMercadoPagoJson(listResponse);
      if(!Array.isArray(listing)||listing.length>50)
        throw new DomainError("MP_RELEASE_LIST_INCOMPLETE",
          "A listagem é parcial. Não é possível conferir este documento com segurança.",409);
      const matching=listing.filter((item:any)=>String(item?.file_name??"")===fileName);
      if(matching.length!==1||
         String(matching[0]?.status??"").toLowerCase()!=="processed"||
         (finalize?matching[0]?.is_test!==false:matching[0]?.is_test===true)||
         String(matching[0]?.currency_id??"")!=="BRL")
        throw new DomainError("MP_RELEASE_FILE_UNVERIFIED",
          "O relatório não está validado na conta TAMÃO.",409);
      const [providerResponse,reportResponse]=await Promise.all([
        mercadoPagoFetch("/v1/orders/"+encodeURIComponent(invoice.provider_order_id),{
          accessToken:token,method:"GET",timeoutMs:8000
        }),
        mercadoPagoFetch("/v1/account/release_report/"+encodeURIComponent(fileName),{
          accessToken:token,method:"GET",timeoutMs:10000
        })
      ]);
      if(!providerResponse.ok||!reportResponse.ok)
        throw new DomainError("MP_RELEASE_PROVIDER_UNAVAILABLE",
          "Ordem ou extrato oficial indisponíveis para conferência.",503);
      const order=await readMercadoPagoJson(providerResponse);
      const contentType=String(reportResponse.headers.get("content-type")??"");
      if(contentType.includes("spreadsheet")||contentType.includes("excel")||
         contentType.includes("application/json"))
        throw new DomainError("MP_RELEASE_EXPECTED_CSV",
          "O relatório não retornou um CSV de liberação verificável.",409);
      const length=Number(reportResponse.headers.get("content-length")??0);
      if(length>1000000||!reportResponse.body)
        throw new DomainError("MP_RELEASE_CSV_TOO_LARGE",
          "O relatório excede o limite de conferência segura.",409);
      const reader=reportResponse.body.getReader();
      let received=0;
      const chunks:Uint8Array[]=[];
      try{
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          received+=value.byteLength;
          if(received>1000000)
            throw new DomainError("MP_RELEASE_CSV_TOO_LARGE",
              "O relatório excede o limite de conferência segura.",409);
          chunks.push(value);
        }
      }finally{reader.releaseLock();}
      const bytes=new Uint8Array(received);
      let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
      const csv=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
      const sponsorVerified=await couponOwnerSponsorVerified(admin,invoice);
      const inspection=couponReleasedNetEvidence(csv,{
        invoice,order,reportFileName:fileName,sponsorVerified
      });
      if(finalize){
        // No client-supplied amount/reference may authorize receipt. They
        // only detect changes from the previous read-only inspection.
        // Refetching BOTH the live order and the official CSV prevents
        // acceptance of a stale preview after an intervening refund.
        if(!inspection.eligible||
           inspection.netCents!==body.expectedNetCents||
           inspection.evidenceReference!==body.expectedEvidenceReference)
          throw new DomainError("COUPON_NET_EVIDENCE_CHANGED",
            "O extrato ou a situação do Pix mudou. Faça nova conferência.",409);
        const {data:registered,error:registerError}=await admin
          .rpc("clube_coupon_paid_net_proceeds_verify_audited",{
            p_invoice_id:invoice.id,
            p_provider_order_id:invoice.provider_order_id,
            p_net_cents:inspection.netCents,
            p_reference:inspection.evidenceReference,
            p_actor_user_id:user.id
          });
        if(registerError)throw registerError;
        if(registered?.ok!==true||
           registered?.auditRecorded!==true||
           !UUID_RE.test(String(registered?.auditId??""))||
           String(registered?.invoiceId)!==invoice.id)
          throw new DomainError("COUPON_NET_RPC_UNCONFIRMED",
            "Registro do líquido não confirmado no banco.",503);
        return json({
          source:"coupon_mp_released_net_registration_v1",
          ok:true,invoiceId:invoice.id,netCents:inspection.netCents,
          evidenceReference:inspection.evidenceReference,
          replayed:registered.replayed===true,
          auditRecorded:true,auditId:registered.auditId,
          netEvidenceRegistered:true,
          readOnly:false,moneyMoved:false,
          couponFundingApplied:false,merchantPayoutVerified:false,
          couponsAvailableForCheckout:false,
          checkedAt:new Date().toISOString()
        },200,origin);
      }
      return json({...inspection,available:true,
        // A line in a released-money report is independent PSP evidence of
        // net receipt, never bank transfer to the merchant or redemption.
        providerReportChecked:true,checkedAt:new Date().toISOString()
      },200,origin);
    }

    if(action==="clube-coupon-auto-status"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Conciliação automática disponível somente ao superadmin.",403);
      const invoiceId=String(body.invoiceId??"").trim();
      if(!UUID_RE.test(invoiceId))
        throw new DomainError("COUPON_AUTO_INVOICE_INVALID","Fatura inválida.",400);
      const [config,observation]=await Promise.all([
        admin.from("clube_coupon_net_auto_config_v1_931")
          .select("enabled,last_enqueued_at").eq("id",true).maybeSingle(),
        admin.from("clube_coupon_net_auto_observations_v1_931")
          .select("status,reason,last_checked_at").eq("invoice_id",invoiceId).maybeSingle()
      ]);
      const missing=[config.error,observation.error].some((e:any)=>
        ["42P01","PGRST205"].includes(String(e?.code??"")));
      if(missing)return json({source:"coupon_auto_net_status_v1_931",
        readOnly:true,available:false,enabled:false,invoiceId,status:"not_installed"},200,origin);
      if(config.error||observation.error)
        throw new DomainError("COUPON_AUTO_STATUS_UNAVAILABLE",
          "Não foi possível consultar a conciliação automática.",503);
      return json({source:"coupon_auto_net_status_v1_931",
        readOnly:true,available:true,enabled:config.data?.enabled===true,
        invoiceId,status:String(observation.data?.status??"not_checked"),
        reason:observation.data?.reason??null,
        lastCheckedAt:observation.data?.last_checked_at??null},200,origin);
    }

    if(action==="clube-coupon-mp-release-reports"){
      // Read-only on the existing TAMÃO Mercado Pago receiving account:
      // GET /v1/account/release_report/list. No creation, downloads,
      // money movement, or coupon activation from this endpoint.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Relatórios financeiros exigem perfil financeiro.",403);
      }
      const mpToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
      if(!mercadoPagoConfigured(mpToken)){
        return json({
          source:"mercadopago_release_reports_list_v1",
          readOnly:true,available:false,coverage:"unavailable",
          reason:"MERCADOPAGO_NOT_CONFIGURED",reports:[],
          moneyVerified:false,checkedAt:new Date().toISOString()
        },200,origin);
      }
      await enforceApiQuota(admin,{
        userId:user.id,actionName:"admin-mp-release-reports",
        limit:5,windowSeconds:600
      });
      const response=await mercadoPagoFetch("/v1/account/release_report/list",{
        accessToken:mpToken,method:"GET",timeoutMs:8000
      });
      if(!response.ok)throw new DomainError(
        "MERCADOPAGO_REPORT_LIST_UNAVAILABLE",
        "Não foi possível consultar os extratos do Mercado Pago.",503);
      const raw=await readMercadoPagoJson(response);
      if(!Array.isArray(raw))throw new DomainError(
        "MERCADOPAGO_REPORT_FORMAT_UNEXPECTED",
        "O Mercado Pago retornou uma lista de relatórios em formato inesperado.",503);
      const complete=raw.length<=50;
      const reports=raw.slice(0,50).map((item:any)=>{
        const currency=String(item?.currency_id??"");
        const status=String(item?.status??"").trim().toLowerCase();
        const started=String(item?.begin_date??"");
        const ended=String(item?.end_date??"");
        const generated=String(item?.generation_date??"");
        return {
          status:["processed","pending","processing","failed"].includes(status)
            ?status:"unknown",
          currency:currency==="BRL"?"BRL":null,
          test:item?.is_test===true,
          fileName:typeof item?.file_name==="string"&&
            /^[A-Za-z0-9][A-Za-z0-9._-]{7,140}\.csv$/.test(item.file_name)
            ?item.file_name:null,
          generatedAt:Number.isFinite(Date.parse(generated))
            ?new Date(generated).toISOString():null,
          periodStart:Number.isFinite(Date.parse(started))
            ?new Date(started).toISOString():null,
          periodEnd:Number.isFinite(Date.parse(ended))
            ?new Date(ended).toISOString():null
        };
      });
      return json({
        source:"mercadopago_release_reports_list_v1",
        readOnly:true,available:true,
        coverage:complete?"list_only":"partial",
        reports,listedCount:reports.length,
        moneyVerified:false,
        // This returns ONLY report metadata. It never asserts that a
        // specific coupon Pix or seller reimbursement has been reconciled.
        checkedAt:new Date().toISOString()
      },200,origin);
    }

    if(["clube-coupon-commercial-status","clube-coupon-commercial-release",
        "clube-coupon-commercial-suspend"].includes(action)){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A ativação comercial de cupons é exclusiva do superadministrador.",403);
      const key="all_products_3x5_sponsor";
      if(action==="clube-coupon-commercial-status"){
        const [release,packageResult,pool]=await Promise.all([
          admin.from("clube_coupon_commercial_release_v1_819")
            .select("enabled,seller_name,seller_tax_document,seller_address,seller_support_email,signed_terms_version,signed_at")
            .eq("package_key",key).maybeSingle(),
          admin.from("clube_coupon_paid_packages")
            .select("sale_enabled,funding_verified,legal_terms_verified,redeem_settlement_verified")
            .eq("package_key",key).maybeSingle(),
          admin.from("platform_clube_sponsor_pool_v1_807")
            .select("authorized_cents,owner_guaranteed_cents,encumbered_cents")
            .eq("benefit_key","clube_coupons").maybeSingle()
        ]);
        if(release.error||packageResult.error||pool.error)
          throw release.error||packageResult.error||pool.error;
        // Reuse identity from the *live payment recipient*, never invent it.
        // The profile is visible only to the authenticated superadmin.
        let providerSeller:null|{name:string,taxDocument:string,supportEmail:string,address:string}=null;
        const mpToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
        if(mercadoPagoConfigured(mpToken)&&mpToken.startsWith("APP_USR-")){
          try{
            const probe=await mercadoPagoFetch("/users/me",{
              accessToken:mpToken,method:"GET",timeoutMs:8000
            });
            if(probe.ok){
              const mp=await readMercadoPagoJson(probe);
              if(String(mp?.id??"").trim()&&mp?.site_id==="MLB"&&mp?.test_user!==true){
                const candidateName=[mp?.first_name,mp?.last_name]
                  .map(x=>String(x??"").trim()).filter(Boolean).join(" ").slice(0,150);
                const candidateTax=String(mp?.identification?.number??"").replace(/\D/g,"");
                const candidateEmail=String(mp?.email??"").trim().toLowerCase();
                // Address is a separate merchant disclosure; a Pix profile
                // does not prove that the home address is a business address.
                providerSeller={
                  name:candidateName.length>=5?candidateName:"",
                  taxDocument:couponSellerTaxDocumentValid(candidateTax)?candidateTax:"",
                  supportEmail:/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(candidateEmail)
                    ?candidateEmail.slice(0,180):"",
                  address:""
                };
              }
            }
          }catch(_err){/* A temporary PSP outage cannot expose unverified data. */}
        }
        return json({ok:true,source:"clube_commercial_release_status_v1_819",
          packageKey:key,enabled:release.data?.enabled===true,
          providerSeller,profileFromMercadoPago:providerSeller!==null,
          seller:release.data?{
            name:release.data.seller_name,
            taxDocument:release.data.seller_tax_document,
            address:release.data.seller_address,
            supportEmail:release.data.seller_support_email
          }:null,
          package:packageResult.data,
          guaranteeCents:pool.data?.owner_guaranteed_cents??0,
          reservedCents:pool.data?.encumbered_cents??0,
          providerConfigured:mercadoPagoConfigured(
            Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"")&&
            String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").startsWith("APP_USR-"),
          privateEmergencyStop:Deno.env.get("CLUBE_COUPON_SALES_EMERGENCY_STOP")==="true",
          commercialEnabled:release.data?.enabled===true&&
            packageResult.data?.sale_enabled===true&&
            Deno.env.get("CLUBE_COUPON_SALES_EMERGENCY_STOP")!=="true"
        },200,origin);
      }
      const requestId=uuid(body.requestId,"requestId");
      await enforceApiQuota(admin,{
        userId:user.id,actionName:"clube-commercial-release",
        limit:4,windowSeconds:3600
      });
      if(action==="clube-coupon-commercial-suspend"){
        const {data,error}=await admin.rpc("admin_clube_coupon_commercial_suspend_v1_819",{
          p_actor:user.id,p_request_id:requestId
        });
        if(error)throw error;
        if(data?.ok!==true||data?.salesEnabled!==false)
          throw new DomainError("COUPON_SUSPEND_UNCONFIRMED",
           "Não foi possível confirmar a suspensão das vendas.",503);
        return json({ok:true,source:"clube_commercial_release_v1_819",
          commercialEnabled:false,moneyMoved:false},200,origin);
      }
      const name=cleanText(body.sellerName,{min:5,max:150,name:"titular"});
      const taxDocument=String(body.sellerTaxDocument??"").replace(/[.\/\-\s]/g,"");
      const address=cleanText(body.sellerAddress,{min:20,max:260,name:"endereço"});
      const supportEmail=cleanText(body.sellerSupportEmail,
        {min:6,max:180,name:"email de suporte"}).toLowerCase();
      if(!couponSellerTaxDocumentValid(taxDocument)||
         !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(supportEmail)||
         body.acceptRefund!==true||body.acceptMerchantReimbursement!==true||
         body.acceptNoMerchantYet!==true||
         body.acceptPublicSellerDisclosure!==true||
         body.termsVersion!=="clube_coupon_terms_v1_813"){
        throw new DomainError("COUPON_RELEASE_OWNER_ATTESTATION_REQUIRED",
         "Informe CPF/CNPJ válido, contatos e aceite as obrigações do fornecedor.",400);
      }
      const accessToken=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
      if(!mercadoPagoConfigured(accessToken)||!accessToken.startsWith("APP_USR-"))
        throw new DomainError("COUPON_LIVE_PIX_NOT_CONFIGURED",
          "Configure o token de produção Mercado Pago antes de ativar.",503);
      // A read-only provider profile check is not a charge or settlement
      // proof, but stops obvious sandbox/unusable credentials on release.
      const probe=await mercadoPagoFetch("/users/me",{
        accessToken,method:"GET",timeoutMs:8000
      });
      if(!probe.ok)throw new DomainError("COUPON_PROVIDER_PROFILE_NOT_VERIFIED",
          "O Mercado Pago não confirmou a conta de cobrança.",503);
      const ownerProfile=await readMercadoPagoJson(probe);
      if(!String(ownerProfile?.id??"").trim()||
         ownerProfile?.site_id!=="MLB"||ownerProfile?.test_user===true)
        throw new DomainError("COUPON_PROVIDER_NOT_BRAZIL_LIVE",
          "A conta de cobrança não foi identificada como operação brasileira real.",503);
      // Where MP supplies a validated CPF/CNPJ, the contract must refer to
      // this very account, rather than to an unrelated person.
      const mpTaxDocument=String(ownerProfile?.identification?.number??"")
        .replace(/\D/g,"");
      if(couponSellerTaxDocumentValid(mpTaxDocument)&&
         mpTaxDocument!==taxDocument)
        throw new DomainError("COUPON_SELLER_DOCUMENT_MISMATCH",
          "O CPF/CNPJ informado não corresponde ao titular da conta Mercado Pago.",400);
      const {data,error}=await admin.rpc(
        "admin_clube_coupon_commercial_release_v1_819",{
        p_actor:user.id,p_seller_name:name,
        p_seller_tax_document:taxDocument,p_seller_address:address,
        p_seller_support_email:supportEmail,
        p_accept_refund:true,p_accept_merchant_reimbursement:true,
        p_accept_no_merchant_yet:true,p_request_id:requestId
      });
      if(error)throw error;
      if(data?.ok!==true||data?.packageKey!==key||
         data?.salesEnabled!==true||
         data?.sellerDisclosureRecorded!==true||
         data?.moneyMoved!==false)
        throw new DomainError("COUPON_RELEASE_UNCONFIRMED",
          "A autorização não foi confirmada no banco.",503);
      return json({ok:true,source:"clube_commercial_release_v1_819",
        commercialEnabled:true,packageKey:key,
        merchantNeededToSell:false,
        moneyMoved:false,merchantPayoutMade:false},200,origin);
    }

    if(action==="clube-coupon-package-draft-create"){
      // INTERNAL PRELAUNCH DRAFT ONLY. No checkout, provider call, flags,
      // vouchers or merchant transfer. DB atomically audits the actor.
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o superadministrador prepara pacotes de cupons.",403);
      const key=String(body.packageKey??"").trim();
      const title=String(body.title??"").trim();
      const fields=["salePriceCents","couponFaceCents","couponsPerPack","validDays"];
      if(!/^[a-z][a-z0-9_]{2,39}$/.test(key)||
         title.length<6||title.length>120||
         fields.some(field=>!Number.isSafeInteger(body[field]))||
         body.salePriceCents<100||body.salePriceCents>1000000||
         body.couponFaceCents<100||body.couponFaceCents>1000000||
         body.couponsPerPack<1||body.couponsPerPack>15||
         body.validDays<1||body.validDays>365||
         body.salePriceCents<body.couponFaceCents*body.couponsPerPack)
        throw new DomainError("COUPON_DRAFT_INVALID",
          "O pacote precisa cobrir integralmente os cupons, antes das taxas.",400);
      await enforceApiQuota(admin,{userId:user.id,
        actionName:"admin-coupon-draft-create",limit:3,windowSeconds:3600});
      const {data,error}=await admin.rpc("clube_coupon_paid_package_draft_create",{
        p_actor_user_id:user.id,p_package_key:key,p_title:title,
        p_sale_price_cents:body.salePriceCents,
        p_coupon_face_cents:body.couponFaceCents,
        p_coupons_per_pack:body.couponsPerPack,
        p_valid_days:body.validDays
      });
      if(error)throw error;
      if(data?.ok!==true||data?.source!=="clube_coupon_paid_package_draft_v1"||
         data?.packageKey!==key||data?.saleEnabled!==false||
         data?.fundingVerified!==false||data?.costCoverageVerified!==false||
         data?.moneyMoved!==false||!UUID_RE.test(String(data?.auditId??"")))
        throw new DomainError("COUPON_DRAFT_NOT_CONFIRMED",
          "O pacote interno não teve confirmação de auditoria.",503);
      return json({...data,readOnly:false,checkoutEnabled:false,
        requiresIndependentNetAndMerchantProof:true},200,origin);
    }

    if(action==="clube-coupon-finance-status"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A conciliação de cupons exige perfil financeiro.",403);
      }
      const {data:release,error:releaseError}=await admin
        .from("clube_coupon_commercial_release_v1_819")
        .select("enabled").eq("package_key","all_products_3x5_sponsor")
        .maybeSingle();
      if(releaseError)throw releaseError;
      const couponSalesEnabled=release?.enabled===true&&
        Deno.env.get("CLUBE_COUPON_SALES_EMERGENCY_STOP")!=="true";
      // Read only. Empty is NOT a green light to enable coupon sales.
      const missingTable=(error:any)=>["PGRST205","42P01"].includes(
        String(error?.code||""));
      const packageResult=await admin.from("clube_coupon_paid_packages")
        .select("package_key,sale_enabled,funding_verified,legal_terms_verified,redeem_settlement_verified,sponsored_by_owner,sale_price_cents,coupon_face_cents,coupons_per_pack")
        .limit(101);
      if(packageResult.error){
        if(missingTable(packageResult.error)){
          return json({source:"clube_coupon_finance_status_v1",readOnly:true,
            schemaInstalled:false,coverage:"unavailable",
            salesEnabled:couponSalesEnabled,
            checkoutEnabled:Deno.env.get("CLUBE_COUPON_CHECKOUT_ENABLED")==="true",
            packageCount:null,invoiceCount:null,voucherCount:null,
            pendingNetCount:null,unavailableVoucherCount:null,
            unbackedConsumptionCount:null,financialIntegrityRisk:null,
            refundReviewCount:null,
            refundRequestPendingCount:null,refundWorkQueue:[],
            refundWorkQueueCoverage:"unavailable",
            merchantSettlementPendingCount:null,unfundedOfferCount:null,
            paymentsChecked:false,reason:"COUPON_FINANCE_SCHEMA_NOT_INSTALLED"
          },200,origin);
        }
        throw packageResult.error;
      }
      const [invoiceResult,voucherResult,applicationResult,refundResult]=await Promise.all([
        admin.from("clube_coupon_paid_invoices")
           .select("id,created_at,status,paid_at,provider_order_id,provider_payment_id,net_proceeds_cents,net_proceeds_reference,net_proceeds_verified_at,sale_price_cents,coupon_face_cents,coupons_per_pack,sponsor_covered_cents,coupon_settlement_hold_reason_v1_853")
          .order("created_at",{ascending:false})
          .limit(101),
        admin.from("clube_coupon_paid_issuances")
           .select("invoice_id,status").limit(101),
        admin.from("clube_coupon_paid_order_applications")
          .select("order_id").limit(26),
        // A customer refund request may remain 'requested' even when the
        // invoice is fully funded and its voucher was reissued after a
        // cancelled order. The old invoice-only queue cannot surface it.
        admin.from("clube_coupon_refund_requests_v1_814")
          .select("invoice_id,request_id,status,received_at",{count:"exact"})
          .in("status",["requested","in_review"])
          .order("received_at",{ascending:false})
          .limit(13)
      ]);
      const queries=[invoiceResult,voucherResult,applicationResult,refundResult];
      const stageUnavailable=queries.find(result=>result.error&&
        (missingTable(result.error)||["42703","PGRST204"].includes(
          String(result.error.code||""))));
      if(stageUnavailable){
        return json({source:"clube_coupon_finance_status_v1",readOnly:true,
          schemaInstalled:false,coverage:"unavailable",
          salesEnabled:couponSalesEnabled,
            checkoutEnabled:Deno.env.get("CLUBE_COUPON_CHECKOUT_ENABLED")==="true",
          packageCount:null,invoiceCount:null,voucherCount:null,
          pendingNetCount:null,unavailableVoucherCount:null,
            unbackedConsumptionCount:null,financialIntegrityRisk:null,
            refundReviewCount:null,
          refundRequestPendingCount:null,refundWorkQueue:[],
          refundWorkQueueCoverage:"unavailable",
          merchantSettlementPendingCount:null,unfundedOfferCount:null,
          paymentsChecked:false,reason:"COUPON_CHECKOUT_SCHEMA_INCOMPLETE"
        },200,origin);
      }
      if(invoiceResult.error||voucherResult.error||applicationResult.error||refundResult.error){
        throw invoiceResult.error||voucherResult.error||applicationResult.error||refundResult.error;
      }
      const activeRefundRows=refundResult.data||[];
      const refundPendingCount=refundResult.count;
      // Exact count is mandatory. Never interpret a null count or malformed
      // record as zero refund requests waiting for human attention.
      if(!Array.isArray(refundResult.data)||
         typeof refundPendingCount!=="number"||
         !Number.isSafeInteger(refundPendingCount)||refundPendingCount<0||
         refundPendingCount<activeRefundRows.length||
         activeRefundRows.some((row:any)=>
           !UUID_RE.test(String(row.invoice_id??""))||
           !UUID_RE.test(String(row.request_id??""))||
           !["requested","in_review"].includes(String(row.status))||
           !Number.isFinite(Date.parse(String(row.received_at??""))))){
        throw new DomainError("COUPON_REFUND_QUEUE_INCOMPLETE",
          "Não foi possível conferir todos os protocolos de reembolso.",503);
      }
      // One independent, EXACT count per displayed invoice avoids inferring
      // 'never used' from a voucher that #847 returned to issued.
      const refundWorkQueue=await Promise.all(
        activeRefundRows.slice(0,12).map(async(row:any)=>{
          const {count,error}=await admin.from("clube_coupon_paid_order_applications")
            .select("order_id",{count:"exact",head:true})
            .eq("invoice_id",row.invoice_id);
          if(error)throw error;
          if(typeof count!=="number"||!Number.isSafeInteger(count)||count<0)
            throw new DomainError("COUPON_REFUND_HISTORY_INCOMPLETE",
              "Histórico de cupons incompleto para análise.",503);
          return {invoiceId:String(row.invoice_id),
            requestId:String(row.request_id),status:String(row.status),
            receivedAt:String(row.received_at),
            historicalOrderCount:count,requiresHistoryReview:count>0};
        })
      );
      const refundQueueTruncated=refundPendingCount>refundWorkQueue.length;
      // A bounded list is never allowed to report all-clear when truncated.
      const bounded=packageResult.data?.length===101||
        invoiceResult.data?.length===101||
        voucherResult.data?.length===101||
        applicationResult.data?.length===26||
        refundQueueTruncated;
      const invoiceRows=invoiceResult.data||[];
      const voucherRows=voucherResult.data||[];
      const packages=packageResult.data||[];
      // Keep financial indicators consistent with coupon-credit-pix:
      // a gross approved Pix is never proof of net proceeds after fees.
      // Every sponsored invoice must be proven against the immutable escrow
      // reservation in PostgreSQL, never inferred from the invoice's number.
      // Bounded scans fail closed when a sponsor proof cannot be fetched.
      const verifiedSponsorIds=new Set<string>();
      await Promise.all(invoiceRows.filter((row:any)=>
        row.status==="paid"&&Number(row.sponsor_covered_cents)>0
      ).map(async(row:any)=>{
        if(await couponOwnerSponsorVerified(admin,row))
          verifiedSponsorIds.add(String(row.id));
      }));
      const couponNetCovered=(row:any)=>{
        const face=row?.coupon_face_cents;
        const count=row?.coupons_per_pack;
        const net=row?.net_proceeds_cents;
        const faceTotal=Number(face)*Number(count);
        const backed=verifiedSponsorIds.has(String(row?.id))&&
          Number(row?.sponsor_covered_cents)===faceTotal;
        const ref=String(row?.net_proceeds_reference??"").trim();
        return row?.status==="paid"&&Boolean(row?.paid_at)&&
          Boolean(row?.provider_order_id)&&Boolean(row?.provider_payment_id)&&
          Number.isSafeInteger(face)&&face>0&&
          Number.isSafeInteger(count)&&count>0&&
          Number.isSafeInteger(net)&&net>0&&
          (net>=faceTotal||backed)&&
          net<=row.sale_price_cents&&
          Number.isFinite(Date.parse(String(row?.net_proceeds_verified_at??"")))&&
          ref.length>=8;
      };
      const invoiceById=new Map(invoiceRows.map((row:any)=>[String(row.id),row]));
      const pendingNet=invoiceRows.filter((row:any)=>
        row.status==="paid"&&!couponNetCovered(row)).length;
      // Finance-only work queue: the existing invoice scan returns only
      // IDs, status, and amount; no customer PII, payment IDs, PSP secrets
      // or authority to issue vouchers. The list is explicitly bounded and
      // never treated as proof that a payment was settled.
      const invoiceWorkQueue=invoiceRows
        .filter((row:any)=>row.status==="review_required"||
          (row.status==="paid"&&!couponNetCovered(row)))
        .sort((a:any,b:any)=>
          (a.status==="review_required"?0:1)-
          (b.status==="review_required"?0:1)||
          String(b.created_at??"").localeCompare(String(a.created_at??"")))
        .slice(0,12).map((row:any)=>({
          invoiceId:String(row.id),
          status:row.status,
          needsNetProof:row.status==="paid",
          settlementReviewReason:row.status==="review_required"?row.coupon_settlement_hold_reason_v1_853:null,
          salePriceCents:row.sale_price_cents,
          createdAt:row.created_at
        }));
      // Gross-paid invoices can produce issuance records before settlement:
      // unbacked 'issued' is expected, but MUST NOT be reported as spendable.
      const unavailableVouchers=voucherRows.filter((row:any)=>
        row.status==="issued"&&
        !couponNetCovered(invoiceById.get(String(row.invoice_id)))).length;
      // A reserved or spent voucher without evidence is a real accounting
      // anomaly. This panel is read-only; it cannot silently repair balances.
      const unbackedConsumption=voucherRows.filter((row:any)=>
        ["reserved","redeemed"].includes(row.status)&&
        !couponNetCovered(invoiceById.get(String(row.invoice_id)))).length;
      const financialReviews=invoiceRows.filter((row:any)=>
        row.status==="review_required").length+
        voucherRows.filter((row:any)=>row.status==="review_required").length;
      const unfunded=packages.filter((pkg:any)=>
        pkg.sale_enabled===true&&(
          pkg.funding_verified!==true||pkg.legal_terms_verified!==true||
          pkg.redeem_settlement_verified!==true||
          (pkg.sponsored_by_owner!==true&&
            pkg.sale_price_cents<pkg.coupon_face_cents*pkg.coupons_per_pack))
      ).length;
      // A separate query reuses the existing immutable accounting report.
      let pendingSettlement=0;
      let failedSettlement=0;
      for(const item of applicationResult.data||[]){
        const {data,error}=await admin.rpc("clube_coupon_paid_order_reconciliation",{
          p_order_id:item.order_id
        });
        if(error||data?.source!=="clube_coupon_paid_order_reconciliation_v1"){
          failedSettlement++;continue;
        }
        if(["MERCHANT_REIMBURSEMENT_MISSING","MERCHANT_REIMBURSEMENT_MISMATCH",
          "MERCHANT_REIMBURSEMENT_DUE","MERCHANT_PAYOUT_UNVERIFIED",
          "CANCELLATION_REVIEW","REVERSAL_REVIEW",
          "FINANCIAL_REVIEW","PARTNER_COUPON_RETURN_REVIEW",
          "PARTNER_COUPON_REFUND_REVIEW",
          "PARTNER_COUPON_REIMBURSEMENT_ANOMALY"].includes(data.status))pendingSettlement++;
      }
      return json({
        source:"clube_coupon_finance_status_v1",
        readOnly:true,schemaInstalled:true,
        coverage:bounded||failedSettlement>0||unbackedConsumption>0
          ?"partial":"bounded_under_limits",
        salesEnabled:couponSalesEnabled,
        checkoutEnabled:Deno.env.get("CLUBE_COUPON_CHECKOUT_ENABLED")==="true",
        packageCount:packages.length,invoiceCount:invoiceRows.length,
        invoiceWorkQueue,invoiceWorkQueueCoverage:bounded?"partial":"bounded_complete",
        refundRequestPendingCount:refundPendingCount,
        refundWorkQueue,refundWorkQueueCoverage:
          refundQueueTruncated?"partial":"bounded_complete",
        voucherCount:voucherRows.length,
        issuedCount:voucherRows.filter((v:any)=>v.status==="issued").length,
        redeemedCount:voucherRows.filter((v:any)=>v.status==="redeemed").length,
        pendingNetCount:bounded?null:pendingNet,
        unavailableVoucherCount:bounded?null:unavailableVouchers,
        unbackedConsumptionCount:bounded?null:unbackedConsumption,
        financialIntegrityRisk:bounded?null:unbackedConsumption>0,
        refundReviewCount:bounded?null:financialReviews,
        unfundedOfferCount:unfunded,
        merchantSettlementPendingCount:failedSettlement?null:pendingSettlement,
        missingSettlementEvidenceCount:failedSettlement,
        paymentsChecked:false,
        reportType:"MP_RELEASES_REQUIRES_OPERATOR_RECONCILIATION",
        refreshedAt:new Date().toISOString()
      },200,origin);
    }

    if(action==="clube-coupon-refund-review-start"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente a Controladoria pode assumir um reembolso.",403);
      const invoiceId=String(body.invoiceId??"");
      const requestId=String(body.requestId??"");
      const attemptId=String(body.attemptId??"");
      if(!UUID_RE.test(invoiceId)||!UUID_RE.test(requestId)||
         !UUID_RE.test(attemptId))
        throw new DomainError("COUPON_REVIEW_INVALID_INPUT",
          "Identificação da solicitação ou da tentativa inválida.",400);
      await enforceApiQuota(admin,{userId:user.id,
        actionName:"admin-coupon-refund-review-start",limit:10,windowSeconds:3600});
      const {data,error}=await admin.rpc("admin_clube_coupon_refund_review_start_v1_865",{
        p_actor:user.id,p_invoice:invoiceId,p_request:requestId,p_attempt:attemptId
      });
      if(error)throw error;
      if(data?.ok!==true||data?.source!=="clube_coupon_review_start_v1_865"||
         data?.invoiceId!==invoiceId||data?.requestId!==requestId||
         data?.auditId!==attemptId||data?.status!=="in_review"||
         !Number.isFinite(Date.parse(String(data.reviewStartedAt??"")))||
         typeof data.replayed!=="boolean"||data.moneyMoved!==false||
         data.refundConfirmed!==false||data.caseClosed!==false)
        throw new DomainError("COUPON_REVIEW_UNVERIFIED",
          "O banco não confirmou a revisão da solicitação.",503);
      // Independent readback prevents a lost or forged acknowledgement from
      // being displayed as a completed review assignment.
      const [caseCheck,auditCheck]=await Promise.all([
        admin.from("clube_coupon_refund_requests_v1_814")
          .select("request_id,status").eq("invoice_id",invoiceId)
          .eq("request_id",requestId).maybeSingle(),
        admin.from("platform_admin_audit")
          .select("id,actor_user_id,action,target_type,target_id,metadata")
          .eq("id",attemptId).maybeSingle()
      ]);
      if(caseCheck.error||auditCheck.error||
         caseCheck.data?.status!=="in_review"||
         caseCheck.data?.request_id!==requestId||
         auditCheck.data?.id!==attemptId||
         auditCheck.data?.actor_user_id!==user.id||
         auditCheck.data?.action!=="clube_coupon_review_started_v1_865"||
         auditCheck.data?.target_type!=="clube_coupon_refund_request"||
         auditCheck.data?.target_id!==requestId||
         auditCheck.data?.metadata?.invoiceId!==invoiceId)
        throw new DomainError("COUPON_REVIEW_READBACK_UNVERIFIED",
          "A confirmação ainda não apareceu no histórico. Consulte novamente.",503);
      return json({ok:true,source:"clube_coupon_review_start_v1_865",
        invoiceId,requestId,auditId:attemptId,status:"in_review",
        reviewStartedAt:data.reviewStartedAt,replayed:data.replayed,
        moneyMoved:false,refundConfirmed:false,caseClosed:false,
        readbackVerified:true},200,origin);
    }

    if(action==="clube-coupon-refund-triage-record"){
      // Human triage is a classification, NOT refund approval or settlement.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente a Controladoria pode classificar reembolsos.",403);
      const invoiceId=String(body.invoiceId??"");
      const requestId=String(body.requestId??"");
      const attemptId=String(body.attemptId??"");
      const decision=String(body.decision??"");
      const allowed=["provider_refund_proof_pending",
        "merchant_history_review","financial_anomaly_escalation"];
      if(!UUID_RE.test(invoiceId)||!UUID_RE.test(requestId)||
         !UUID_RE.test(attemptId)||!allowed.includes(decision))
        throw new DomainError("COUPON_TRIAGE_INVALID_INPUT",
          "Protocolo, tentativa ou motivo de triagem inválido.",400);
      await enforceApiQuota(admin,{userId:user.id,
        actionName:"admin-coupon-refund-triage-record",limit:8,windowSeconds:3600});
      const {data,error}=await admin.rpc("admin_clube_coupon_refund_triage_v1_866",{
        p_actor:user.id,p_invoice:invoiceId,p_request:requestId,
        p_attempt:attemptId,p_decision:decision
      });
      if(error)throw error;
      if(data?.ok!==true||data?.source!=="clube_coupon_refund_triage_v1_866"||
         data?.invoiceId!==invoiceId||data?.requestId!==requestId||
         data?.auditId!==attemptId||data?.decision!==decision||
         typeof data.replayed!=="boolean"||
         !Number.isSafeInteger(data.historicalOrderCount)||
         data.historicalOrderCount<0||
         !Number.isFinite(Date.parse(String(data.recordedAt??"")))||
         data.moneyMoved!==false||data.providerRefundVerified!==false||
         data.caseClosed!==false)
        throw new DomainError("COUPON_TRIAGE_UNVERIFIED",
          "A decisão não foi comprovada pelo banco financeiro.",503);
      const [caseCheck,auditCheck]=await Promise.all([
        admin.from("clube_coupon_refund_requests_v1_814")
          .select("request_id,status").eq("invoice_id",invoiceId)
          .eq("request_id",requestId).maybeSingle(),
        admin.from("platform_admin_audit")
          .select("id,actor_user_id,action,target_type,target_id,metadata")
          .eq("id",attemptId).maybeSingle()
      ]);
      if(caseCheck.error||auditCheck.error||
         caseCheck.data?.status!=="in_review"||
         caseCheck.data?.request_id!==requestId||
         auditCheck.data?.id!==attemptId||
         auditCheck.data?.actor_user_id!==user.id||
         auditCheck.data?.action!=="clube_coupon_refund_triage_v1_866"||
         auditCheck.data?.target_type!=="clube_coupon_refund_request"||
         auditCheck.data?.target_id!==requestId||
         auditCheck.data?.metadata?.invoiceId!==invoiceId||
         auditCheck.data?.metadata?.decision!==decision||
         auditCheck.data?.metadata?.historicalOrderCount!==data.historicalOrderCount||
         auditCheck.data?.metadata?.refundVerified!==false||
         auditCheck.data?.metadata?.merchantPaid!==false||
         auditCheck.data?.metadata?.moneyMoved!==false)
        throw new DomainError("COUPON_TRIAGE_READBACK_UNVERIFIED",
          "A decisão não apareceu corretamente na auditoria. Atualize a consulta.",503);
      return json({ok:true,source:"clube_coupon_refund_triage_v1_866",
        invoiceId,requestId,auditId:attemptId,decision,
        historicalOrderCount:data.historicalOrderCount,
        recordedAt:data.recordedAt,replayed:data.replayed,
        moneyMoved:false,providerRefundVerified:false,caseClosed:false,
        readbackVerified:true},200,origin);
    }

    if(action==="clube-coupon-refund-provider-inspect"){
      // Independent GET-only PSP inspection. This does not initiate or book
      // a refund and is never authority to close a pending customer case.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente a Controladoria pode conferir reembolsos.",403);
      const invoiceId=String(body.invoiceId??"");
      const requestId=String(body.requestId??"");
      if(!UUID_RE.test(invoiceId)||!UUID_RE.test(requestId))
        throw new DomainError("COUPON_REFUND_PROVIDER_INVALID_INPUT",
          "Identificadores da fatura ou protocolo inválidos.",400);
      await enforceApiQuota(admin,{userId:user.id,
        actionName:"admin-coupon-refund-provider-read",limit:12,windowSeconds:3600});
      const [caseResult,invoiceResult,historyResult]=await Promise.all([
        admin.from("clube_coupon_refund_requests_v1_814")
          .select("invoice_id,request_id,status,customer_user_id")
          .eq("invoice_id",invoiceId).eq("request_id",requestId).maybeSingle(),
        admin.from("clube_coupon_paid_invoices")
          .select("id,customer_user_id,status,sale_price_cents,paid_at,provider_order_id,provider_payment_id,provider")
          .eq("id",invoiceId).maybeSingle(),
        admin.from("clube_coupon_paid_order_applications")
          .select("order_id",{count:"exact",head:true}).eq("invoice_id",invoiceId)
      ]);
      if(caseResult.error||invoiceResult.error||historyResult.error)
        throw caseResult.error||invoiceResult.error||historyResult.error;
      const request=caseResult.data,invoice=invoiceResult.data;
      const lifetimeUses=historyResult.count;
      if(!request||!invoice||request.invoice_id!==invoiceId||
         request.request_id!==requestId||
         !["requested","in_review"].includes(request.status)||
         request.customer_user_id!==invoice.customer_user_id||
         !["paid","review_required"].includes(invoice.status)||
         invoice.provider!=="mercadopago"||
         !invoice.paid_at||
         !Number.isSafeInteger(invoice.sale_price_cents)||
         invoice.sale_price_cents<=0||
         !/^[A-Za-z0-9_-]{6,120}$/.test(String(invoice.provider_order_id??""))||
         !/^[A-Za-z0-9_-]{3,120}$/.test(String(invoice.provider_payment_id??""))||
         typeof lifetimeUses!=="number"||
         !Number.isSafeInteger(lifetimeUses)||lifetimeUses<0)
        throw new DomainError("COUPON_REFUND_PROVIDER_CASE_INCOMPLETE",
          "O protocolo ou a comprovação da cobrança estão incompletos.",409);
      const token=String(Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")??"").trim();
      if(!mercadoPagoConfigured(token))
        throw new DomainError("COUPON_REFUND_PROVIDER_NOT_CONFIGURED",
          "A conferência do Mercado Pago não está configurada.",503);
      const psp=await mercadoPagoFetch("/v1/orders/"+encodeURIComponent(invoice.provider_order_id),{
        accessToken:token,method:"GET",timeoutMs:8000
      });
      if(!psp.ok)
        throw new DomainError("COUPON_REFUND_PROVIDER_UNAVAILABLE",
          "O Mercado Pago não respondeu com evidência suficiente.",503);
      const order=await readMercadoPagoJson(psp);
      const evidence=couponProviderRefundEvidence(order,invoice,moneyToCents);
      if(evidence.orderBound!==true)
        throw new DomainError("COUPON_REFUND_PROVIDER_BINDING_MISMATCH",
          "A ordem do provedor não corresponde à fatura e ao Pix.",409);
      // Fresh readback prevents a successful GET for a stale/reassigned case
      // from being presented as evidence for a different current request.
      const [freshCase,freshInvoice,freshHistory]=await Promise.all([
        admin.from("clube_coupon_refund_requests_v1_814")
          .select("invoice_id,request_id,status,customer_user_id")
          .eq("invoice_id",invoiceId).eq("request_id",requestId).maybeSingle(),
        admin.from("clube_coupon_paid_invoices")
          .select("id,customer_user_id,status,sale_price_cents,paid_at,provider_order_id,provider_payment_id,provider")
          .eq("id",invoiceId).maybeSingle(),
        admin.from("clube_coupon_paid_order_applications")
          .select("order_id",{count:"exact",head:true}).eq("invoice_id",invoiceId)
      ]);
      if(freshCase.error||freshInvoice.error||freshHistory.error||
         JSON.stringify(freshCase.data)!==JSON.stringify(request)||
         JSON.stringify(freshInvoice.data)!==JSON.stringify(invoice)||
         freshHistory.count!==lifetimeUses)
        throw new DomainError("COUPON_REFUND_PROVIDER_CASE_CHANGED",
          "Os dados do caso mudaram durante a conferência. Atualize a consulta.",409);
      return json({
        ok:true,source:"clube_coupon_refund_provider_get_v1_867",
        invoiceId,requestId,caseStatus:String(request.status),
        invoiceStatus:String(invoice.status),
        readOnly:true,providerQuerySucceeded:true,
        providerOrderBound:true,providerRefundVerified:evidence.providerRefundVerified,
        providerRefundReason:evidence.reason,
        refundAmountCents:evidence.refundAmountCents,
        refundTransactionCount:evidence.refundTransactionCount,
        historicalOrderCount:lifetimeUses,
        merchantHistoryRequiresReview:lifetimeUses>0,
        merchantSettlementVerified:false,
        refundClosureAuthorized:false,caseClosed:false,moneyMoved:false,
        providerMutationPerformed:false,checkedAt:new Date().toISOString()
      },200,origin);
    }

    if(action==="clube-coupon-refund-merchant-history-inspect"){
      // Finance-only reconciliation of immutable discount use snapshots.
      // Monetary sums are nominal discounts, NOT a payable debt or bank receipt.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente a Controladoria pode conferir os descontos.",403);
      const invoiceId=String(body.invoiceId??"");
      const requestId=String(body.requestId??"");
      if(!UUID_RE.test(invoiceId)||!UUID_RE.test(requestId))
        throw new DomainError("COUPON_MERCHANT_HISTORY_INVALID",
          "Identificadores inválidos para conciliação.",400);
      await enforceApiQuota(admin,{userId:user.id,
        actionName:"admin-coupon-refund-merchant-history",limit:8,windowSeconds:3600});
      const snapshot=async()=>{
        const [requestResult,invoiceResult,applicationsResult,partnerResult,returnsResult,issuancesResult]=await Promise.all([
          admin.from("clube_coupon_refund_requests_v1_814")
            .select("invoice_id,request_id,customer_user_id,status")
            .eq("invoice_id",invoiceId).eq("request_id",requestId).maybeSingle(),
          admin.from("clube_coupon_paid_invoices")
            .select("id,customer_user_id,status,funding_mode_v1_846,coupon_face_cents,coupons_per_pack,provider_order_id,provider_payment_id,paid_at,net_proceeds_reference,net_proceeds_verified_at")
            .eq("id",invoiceId).maybeSingle(),
          admin.from("clube_coupon_paid_order_applications")
            .select("invoice_id,customer_user_id,order_id,voucher_id,quoted_merchant_id,face_cents,original_order_total_cents,original_order_cashback_cents,applied_at,seed_wallet_entry_id_v1_847,net_proceeds_reference",
              {count:"exact"}).eq("invoice_id",invoiceId)
            .order("order_id",{ascending:true}).limit(26),
          admin.from("clube_partner_coupon_order_uses_v1_846")
            .select("invoice_id,customer_id,order_id,voucher_id,merchant_id,face_cents,gross_cents,net_cents,fee_bps_snapshot,created_at",
              {count:"exact"}).eq("invoice_id",invoiceId)
            .order("order_id",{ascending:true}).limit(26),
          admin.from("clube_partner_coupon_returns_v1_847")
            .select("invoice_id,customer_id,order_id,voucher_id,amount_cents,disposition,cause,recorded_at,wallet_release_entry_id,wallet_hold_entry_id",
              {count:"exact"}).eq("invoice_id",invoiceId)
            .order("order_id",{ascending:true}).limit(26),
          admin.from("clube_coupon_paid_issuances")
            .select("id,invoice_id,customer_user_id,face_cents,ordinal",
              {count:"exact"}).eq("invoice_id",invoiceId)
            .order("ordinal",{ascending:true}).limit(16)
        ]);
        const error=requestResult.error||invoiceResult.error||
          applicationsResult.error||partnerResult.error||returnsResult.error||issuancesResult.error;
        if(error)throw error;
        const request=requestResult.data,invoice=invoiceResult.data;
        const count=applicationsResult.count,
          pCount=partnerResult.count,rCount=returnsResult.count,
          iCount=issuancesResult.count;
        const arrays=[applicationsResult.data,partnerResult.data,returnsResult.data,issuancesResult.data];
        if(!request||!invoice||request.invoice_id!==invoiceId||
           request.request_id!==requestId||
           request.customer_user_id!==invoice.customer_user_id||
           invoice.id!==invoiceId||
           !["requested","in_review"].includes(request.status)||
           !["paid","review_required"].includes(invoice.status)||
           [count,pCount,rCount,iCount].some(n=>n===null||!Number.isSafeInteger(n)||n<0||n>25)||
           arrays.some((x,i)=>!Array.isArray(x)||x.length!==[count,pCount,rCount,iCount][i])||
           !Number.isSafeInteger(invoice.coupon_face_cents)||
           invoice.coupon_face_cents<=0||
           !Number.isSafeInteger(invoice.coupons_per_pack)||
           invoice.coupons_per_pack<1||invoice.coupons_per_pack>15||
           typeof iCount!=="number"||!Number.isSafeInteger(iCount)||
           iCount>invoice.coupons_per_pack)
          throw new DomainError("COUPON_MERCHANT_HISTORY_EVIDENCE_INCOMPLETE",
            "Protocolo, histórico ou natureza da cobrança não verificáveis.",409);
        const orderIds=applicationsResult.data.map((x:any)=>String(x.order_id??""));
        let orders:any[]=[];
        if(orderIds.length){
          const orderResult=await admin.from("orders")
            .select("id,customer_id,merchant_id,status,financial_state,financial_reversed_at,risk_reason")
            .in("id",orderIds).order("id",{ascending:true}).limit(26);
          if(orderResult.error)throw orderResult.error;
          if(!Array.isArray(orderResult.data))
            throw new DomainError("COUPON_MERCHANT_HISTORY_ORDERS_MISSING",
              "Não foi possível reconciliar os pedidos.",503);
          orders=orderResult.data;
        }
        // Inspect only the two ledger facts referenced by each immutable
        // coupon return. Exact count and a second identical snapshot are
        // required, so partial wallet reads never count as neutralization.
        const walletIds=returnsResult.data.flatMap((r:any)=>[
          String(r.wallet_release_entry_id??""),
          String(r.wallet_hold_entry_id??"")
        ]);
        let walletEntries:any[]=[];
        let walletEntryCount=0;
        if(walletIds.length){
          if(walletIds.length!==returnsResult.data.length*2||
             walletIds.some(id=>!UUID_RE.test(id))||
             new Set(walletIds).size!==walletIds.length)
            throw new DomainError("COUPON_MERCHANT_HISTORY_WALLET_REFS_INVALID",
              "Os lançamentos vinculados às devoluções são inconsistentes.",409);
          const walletResult=await admin.from("wallet_entries")
            .select("id,user_id,order_id,bucket,entry_type,amount_cents,idempotency_key,metadata,created_at",
              {count:"exact"}).in("id",walletIds)
            .order("id",{ascending:true}).limit(51);
          if(walletResult.error)throw walletResult.error;
          if(!Array.isArray(walletResult.data)||
             typeof walletResult.count!=="number"||
             !Number.isSafeInteger(walletResult.count)||
             walletResult.count!==walletIds.length||
             walletResult.data.length!==walletIds.length)
            throw new DomainError("COUPON_MERCHANT_HISTORY_WALLET_INCOMPLETE",
              "Não foi possível confirmar as duas contrapartidas por devolução.",409);
          walletEntries=walletResult.data;
          walletEntryCount=walletResult.count;
        }
        // #873 This is intentionally broader than referenced return IDs:
        // include ALL cashback releases on ALL paid partner-coupon orders,
        // even an unreferenced credit on an order with no return record.
        // Query uses existing wallet_entries(order_id) index. Reject partial
        // or additional results, never certify a merely sampled history.
        let releaseEntries:any[]=[];
        let releaseEntryCount=0;
        if(invoice.funding_mode_v1_846==="partner_funded"&&orderIds.length){
          const releaseResult=await admin.from("wallet_entries")
            .select("id,user_id,order_id,bucket,entry_type,amount_cents,idempotency_key,metadata,created_at",
              {count:"exact"})
            .in("order_id",orderIds)
            .eq("bucket","cashback")
            .eq("entry_type","cashback_release")
            .order("id",{ascending:true}).limit(26);
          if(releaseResult.error)throw releaseResult.error;
          if(!Array.isArray(releaseResult.data)||
             typeof releaseResult.count!=="number"||
             !Number.isSafeInteger(releaseResult.count)||
             releaseResult.count<0||releaseResult.count>25||
             releaseResult.count!==returnsResult.data.length||
             releaseResult.data.length!==releaseResult.count)
            throw new DomainError("COUPON_MERCHANT_HISTORY_RELEASES_INCOMPLETE",
              "Há créditos de cashback não conciliados com as devoluções do cupom.",409);
          releaseEntries=releaseResult.data;
          releaseEntryCount=releaseResult.count;
        }
        // #875 Verify the COMPLETE population of reserves on coupon orders.
        // Normal cashback checkout reserves are allowed; only quarantine
        // reserves must match the immutable coupon return references. A
        // bounded exact count rejects hidden/partial debits or pagination.
        let reserveEntries:any[]=[];
        let reserveEntryCount=0;
        if(invoice.funding_mode_v1_846==="partner_funded"&&orderIds.length){
          const reserveResult=await admin.from("wallet_entries")
            .select("id,user_id,order_id,bucket,entry_type,amount_cents,idempotency_key,metadata,created_at",
              {count:"exact"})
            .in("order_id",orderIds)
            .eq("bucket","cashback")
            .eq("entry_type","cashback_reserve")
            .order("id",{ascending:true}).limit(101);
          if(reserveResult.error)throw reserveResult.error;
          if(!Array.isArray(reserveResult.data)||
             typeof reserveResult.count!=="number"||
             !Number.isSafeInteger(reserveResult.count)||
             reserveResult.count<0||reserveResult.count>100||
             reserveResult.data.length!==reserveResult.count)
            throw new DomainError("COUPON_MERCHANT_HISTORY_RESERVES_INCOMPLETE",
              "Há reservas de cashback sem histórico completo para conciliação.",409);
          reserveEntries=reserveResult.data;
          reserveEntryCount=reserveResult.count;
        }
        // #876 Coupon seed credits have order_id=NULL; scanning by order IDs
        // cannot find them. Capture the bounded, invoice-tagged buyer seed
        // population, including any extras not referenced by an application.
        // This is an internal receipt scan, never PSP settlement evidence.
        let seedEntries:any[]=[];
        let seedEntryCount=0;
        if(invoice.funding_mode_v1_846==="partner_funded"){
          const seedResult=await admin.from("wallet_entries")
            .select("id,user_id,order_id,bucket,entry_type,amount_cents,idempotency_key,metadata,created_at",
              {count:"exact"})
            .eq("user_id",invoice.customer_user_id)
            .eq("bucket","cashback")
            .eq("entry_type","cashback_seed")
            .contains("metadata",{invoiceId})
            .order("id",{ascending:true}).limit(26);
          if(seedResult.error)throw seedResult.error;
          if(!Array.isArray(seedResult.data)||
             typeof seedResult.count!=="number"||
             !Number.isSafeInteger(seedResult.count)||
             seedResult.count<0||seedResult.count>25||
             seedResult.count!==applicationsResult.data.length||
             seedResult.data.length!==seedResult.count)
            throw new DomainError("COUPON_MERCHANT_HISTORY_SEEDS_INCOMPLETE",
              "Os créditos originais dos cupons não foram conciliados.",409);
          seedEntries=seedResult.data;
          seedEntryCount=seedResult.count;
        }
        // #877 Verify canonical seed keys for every voucher in the invoice,
        // regardless of wallet owner. The unique idempotency_key index makes
        // this bounded query exact and avoids an unindexed global JSON scan.
        // Include each reissue index, even when it has not been spent again,
        // to detect premature or foreign-wallet credits.
        let canonicalSeedEntries:any[]=[];
        let canonicalSeedEntryCount=0;
        if(invoice.funding_mode_v1_846==="partner_funded"){
          const reissuedCountByVoucher=new Map<string,number>();
          for(const returned of returnsResult.data){
            if(returned.disposition!=="reissued")continue;
            const voucherId=String(returned.voucher_id??"");
            reissuedCountByVoucher.set(voucherId,
              (reissuedCountByVoucher.get(voucherId)??0)+1);
          }
          const canonicalKeys:string[]=[];
          for(const issued of issuancesResult.data){
            const voucherId=String(issued.id??"");
            if(!UUID_RE.test(voucherId))
              throw new DomainError("COUPON_MERCHANT_HISTORY_SEED_KEYS_INVALID",
                "Identificador de cupom incompatível com a conciliação.",409);
            canonicalKeys.push("clube-paid-coupon:"+voucherId);
            const reissued=reissuedCountByVoucher.get(voucherId)??0;
            for(let n=1;n<=reissued;n++)
              canonicalKeys.push("clube-paid-coupon:"+voucherId+":return:"+n);
          }
          if(canonicalKeys.length>40||
             new Set(canonicalKeys).size!==canonicalKeys.length)
            throw new DomainError("COUPON_MERCHANT_HISTORY_SEED_KEYS_INVALID",
              "Não foi possível conciliar as origens de todos os cupons.",409);
          if(canonicalKeys.length){
            const canonicalResult=await admin.from("wallet_entries")
              .select("id,user_id,order_id,bucket,entry_type,amount_cents,idempotency_key,metadata,created_at",
                {count:"exact"})
              .in("idempotency_key",canonicalKeys)
              .order("id",{ascending:true}).limit(41);
            if(canonicalResult.error)throw canonicalResult.error;
            if(!Array.isArray(canonicalResult.data)||
               typeof canonicalResult.count!=="number"||
               !Number.isSafeInteger(canonicalResult.count)||
               canonicalResult.count<0||canonicalResult.count>25||
               canonicalResult.count!==applicationsResult.data.length||
               canonicalResult.data.length!==canonicalResult.count)
              throw new DomainError("COUPON_MERCHANT_HISTORY_CANONICAL_SEEDS_INCOMPLETE",
                "Existem créditos canônicos de cupons sem conciliação.",409);
            canonicalSeedEntries=canonicalResult.data;
            canonicalSeedEntryCount=canonicalResult.count;
          }
        }
        return {request,invoice,applications:applicationsResult.data,
          partnerUses:partnerResult.data,returns:returnsResult.data,
          issuances:issuancesResult.data,
          orders,applicationCount:count,partnerUseCount:pCount,returnCount:rCount,
          issuanceCount:iCount,walletEntries,walletEntryCount,
          releaseEntries,releaseEntryCount,reserveEntries,reserveEntryCount,
          seedEntries,seedEntryCount,canonicalSeedEntries,canonicalSeedEntryCount};
      };
      const first=await snapshot();
      let report;
      try{
        report=couponRefundMerchantHistorySummary({
          invoiceId,customerId:first.invoice.customer_user_id,
          fundingMode:first.invoice.funding_mode_v1_846??"platform_reimbursed",
          applications:first.applications,applicationCount:first.applicationCount,
          partnerUses:first.partnerUses,partnerUseCount:first.partnerUseCount,
          returns:first.returns,returnCount:first.returnCount,orders:first.orders,
          issuances:first.issuances,issuanceCount:first.issuanceCount,
          couponFaceCents:first.invoice.coupon_face_cents,
          couponsPerPack:first.invoice.coupons_per_pack,
          walletEntries:first.walletEntries,walletEntryCount:first.walletEntryCount,
          releaseEntries:first.releaseEntries,releaseEntryCount:first.releaseEntryCount,
          reserveEntries:first.reserveEntries,reserveEntryCount:first.reserveEntryCount,
          seedEntries:first.seedEntries,seedEntryCount:first.seedEntryCount,
          canonicalSeedEntries:first.canonicalSeedEntries,
          canonicalSeedEntryCount:first.canonicalSeedEntryCount,
          invoicePayment:{
            providerOrderId:first.invoice.provider_order_id,
            providerPaymentId:first.invoice.provider_payment_id,
            netProceedsReference:first.invoice.net_proceeds_reference,
            paidAt:first.invoice.paid_at,
            netProceedsVerifiedAt:first.invoice.net_proceeds_verified_at
          }
        });
      }catch(error){
        console.warn("coupon merchant exposure evidence invalid",
          String(error instanceof Error?error.message:error));
        throw new DomainError("COUPON_MERCHANT_HISTORY_UNRECONCILED",
          "Os registros não são suficientes para conciliar esta fatura.",409);
      }
      // A count-only recheck cannot detect an order state transition.
      // Re-read all bounded evidence to reject concurrent changes.
      const second=await snapshot();
      if(JSON.stringify(first)!==JSON.stringify(second))
        throw new DomainError("COUPON_MERCHANT_HISTORY_CHANGED",
          "Os dados mudaram durante a consulta. Atualize o protocolo.",409);
      return json({ok:true,...report,invoiceId,requestId,
        caseStatus:first.request.status,invoiceStatus:first.invoice.status,
        historyCoverage:"bounded_complete",
        checkedAt:new Date().toISOString()},200,origin);
    }

    if(action==="clube-coupon-refund-review-inspect"){
      // Finance-only investigation. No provider call, refund, write or closure.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso financeiro obrigatório.",403);
      const invoiceId=String(body.invoiceId??"");
      const requestId=String(body.requestId??"");
      if(!UUID_RE.test(invoiceId)||!UUID_RE.test(requestId))
        throw new DomainError("COUPON_REFUND_CASE_INVALID","Protocolo inválido.",400);
      const {data:request,error:requestError}=await admin
        .from("clube_coupon_refund_requests_v1_814")
        .select("invoice_id,request_id,status,received_at")
        .eq("invoice_id",invoiceId).eq("request_id",requestId).maybeSingle();
      if(requestError)throw requestError;
      if(!request||!["requested","in_review"].includes(request.status))
        throw new DomainError("COUPON_REFUND_CASE_NOT_PENDING",
          "Solicitação fora da fila; atualize a consulta.",409);
      const [invoiceResult,voucherResult,historyResult,claimResult,triageResult]=await Promise.all([
        admin.from("clube_coupon_paid_invoices")
          .select("id,status,sale_price_cents,paid_at,provider_order_id,provider_payment_id")
          .eq("id",invoiceId).maybeSingle(),
        admin.from("clube_coupon_paid_issuances")
          .select("id,status",{count:"exact"}).eq("invoice_id",invoiceId).limit(16),
        admin.from("clube_coupon_paid_order_applications")
          .select("order_id",{count:"exact"}).eq("invoice_id",invoiceId).limit(26),
        admin.from("platform_admin_audit")
          .select("id,actor_user_id,created_at,metadata")
          .eq("action","clube_coupon_review_started_v1_865")
          .eq("target_type","clube_coupon_refund_request")
          .eq("target_id",requestId).maybeSingle(),
        admin.from("platform_admin_audit")
          .select("id,actor_user_id,created_at,metadata")
          .eq("action","clube_coupon_refund_triage_v1_866")
          .eq("target_type","clube_coupon_refund_request")
          .eq("target_id",requestId).maybeSingle()
      ]);
      if(invoiceResult.error||voucherResult.error||historyResult.error||
         claimResult.error||triageResult.error)
        throw invoiceResult.error||voucherResult.error||historyResult.error||
          claimResult.error||triageResult.error;
      const inv=invoiceResult.data;
      const vouchers=voucherResult.data;
      const uses=historyResult.data;
      const voucherCount=voucherResult.count;
      const historyCount=historyResult.count;
      const voucherStates=["issued","reserved","redeemed","void","review_required"];
      if(!inv||inv.id!==invoiceId||
         !["paid","review_required","refunded","cancelled","expired","prepared","awaiting_payment"].includes(inv.status)||
         !Number.isSafeInteger(inv.sale_price_cents)||inv.sale_price_cents<0||
         !Array.isArray(vouchers)||!Array.isArray(uses)||
         typeof voucherCount!=="number"||!Number.isSafeInteger(voucherCount)||voucherCount<0||
         voucherCount!==vouchers.length||voucherCount>15||
         typeof historyCount!=="number"||!Number.isSafeInteger(historyCount)||historyCount<0||
         historyCount<uses.length||
         vouchers.some((v:any)=>!UUID_RE.test(String(v.id??""))||
           !voucherStates.includes(String(v.status??"")))||
         uses.some((u:any)=>!UUID_RE.test(String(u.order_id??""))))
        throw new DomainError("COUPON_REFUND_CASE_EVIDENCE_INCOMPLETE",
          "A evidência financeira está incompleta.",503);
      const claim=claimResult.data;
      const triage=triageResult.data;
      if((claim&&(claim.metadata?.invoiceId!==invoiceId||
           !UUID_RE.test(String(claim.id??""))||
           !UUID_RE.test(String(claim.actor_user_id??""))||
           !Number.isFinite(Date.parse(String(claim.created_at??"")))))||
         (triage&&(!claim||
           triage.metadata?.invoiceId!==invoiceId||
           !["provider_refund_proof_pending","merchant_history_review",
             "financial_anomaly_escalation"].includes(String(triage.metadata?.decision??""))||
           !UUID_RE.test(String(triage.id??""))||
           !Number.isSafeInteger(triage.metadata?.historicalOrderCount)||
           triage.metadata.historicalOrderCount!==historyCount||
           !Number.isFinite(Date.parse(String(triage.created_at??"")))||
           triage.metadata?.moneyMoved!==false||
           triage.metadata?.refundVerified!==false||
           triage.metadata?.merchantPaid!==false)))
        throw new DomainError("COUPON_REFUND_CASE_TRIAGE_EVIDENCE_INCOMPLETE",
          "Responsável ou classificação financeira não comprovados.",503);
      const reviewClaimed=Boolean(claim);
      const reviewerCanTriage=reviewClaimed&&
        (String(claim?.actor_user_id??'')===user.id||
         String(adminAccess.admin_role)==="superadmin");
      const triageDecision=triage?String(triage.metadata.decision):null;
      const historyCoverage=historyCount>25?"partial":"bounded_complete";
      const orderIds=[...new Set(uses.slice(0,25).map((u:any)=>String(u.order_id)))];
      const orderReconciliations=await Promise.all(orderIds.map(async(orderId)=>{
        const {data,error}=await admin.rpc("clube_coupon_paid_order_reconciliation",{
          p_order_id:orderId
        });
        if(error||data?.source!=="clube_coupon_paid_order_reconciliation_v1"||
           !/^[A-Z][A-Z0-9_]{2,79}$/.test(String(data.status??"")))
          throw new DomainError("COUPON_REFUND_CASE_RECONCILIATION_INCOMPLETE",
            "Conciliação individual indisponível.",503);
        return {orderId,status:String(data.status)};
      }));
      const voucherStatuses=Object.fromEntries(voucherStates.map(status=>[
        status,vouchers.filter((v:any)=>v.status===status).length
      ]));
      return json({
        ok:true,source:"clube_coupon_refund_case_inspection_v1",
        readOnly:true,moneyMoved:false,writeAuthorized:false,
        refundClosureAuthorized:false,providerRefundVerified:false,
        invoiceId,requestId,requestStatus:String(request.status),
        invoiceStatus:String(inv.status),salePriceCents:inv.sale_price_cents,
        paymentReferencePresent:Boolean(inv.paid_at&&inv.provider_order_id&&inv.provider_payment_id),
        voucherCount,voucherStatuses,historicalOrderCount:historyCount,
        historyCoverage,orderReconciliations,
        reviewClaimed,reviewerCanTriage,
        reviewAssignedAt:claim?.created_at??null,
        triageDecision,triageAt:triage?.created_at??null,
        triageAuditId:triage?.id??null,
        closureBlockers:[
          "PROVIDER_REFUND_PROOF_REQUIRED",
          ...(historyCount>0?["HISTORICAL_DISCOUNTS_REQUIRE_REVIEW"]:[]),
          ...(historyCoverage==="partial"?["INCOMPLETE_ORDER_HISTORY"]:[])
        ]
      },200,origin);
    }

    if(action==="clube-coupon-preview"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","A simulação exige perfil financeiro.",403);
      }
      const keys=["orderValueCents","feeBps","merchantSponsorBps","brandSponsorBps",
        "paymentCostCents","variableCostCents","cashbackCostCents","referralCostCents",
        "minimumContributionCents"] as const;
      const values=keys.map(key=>body[key]);
      if(!["gas_3x5","water_5x2"].includes(String(body.packageKey||""))||
        values.some((value:any)=>!Number.isSafeInteger(value)||value<0||value>100000000)||
        values[1]>1500||values[2]>10000||values[3]>10000||
        values[2]+values[3]>10000){
        throw new DomainError("CLUBE_PREVIEW_INVALID_INPUT",
          "Revise as premissas do cenário do Clube TAMÃO.",400);
      }
      const {data,error}=await admin.rpc("admin_clube_coupon_preview_v1_239",{
        p_actor:user.id,p_package_key:body.packageKey,
        p_order_value_cents:values[0],p_fee_bps:values[1],
        p_merchant_sponsor_bps:values[2],p_brand_sponsor_bps:values[3],
        p_payment_cost_cents:values[4],p_variable_cost_cents:values[5],
        p_cashback_cost_cents:values[6],p_referral_cost_cents:values[7],
        p_minimum_contribution_cents:values[8]
      });
      if(error)throw error;
      if(data?.source!=="clube_coupon_finance_preview_v1_239"||
        data?.readOnly!==true||data?.salesEnabled!==false||
        data?.redemptionEnabled!==false||data?.noCharge!==true||
        data?.noCouponIssued!==true||data?.noMerchantSaleProceeds!==true||
        data?.sponsorVerified!==false||data?.scenariosAreNotForecasts!==true||
        data?.isScenarioNotRealPayment!==true||
        data?.packageKey!==body.packageKey||
        !Number.isSafeInteger(data?.scenarioZeroIncrementalAfterMinCents)||
        !Number.isSafeInteger(data?.scenarioAllIncrementalAfterMinCents)||
        !Number.isSafeInteger(data?.totalTamaoSubsidyCents)||
        !Array.isArray(data?.activationRequirements)||
        data.activationRequirements.length<5){
        throw new DomainError("CLUBE_PREVIEW_UNVERIFIED",
          "Não foi possível verificar as premissas financeiras do Clube.",503);
      }
      return json(data,200,origin);
    }
    // V1.948 — protected, independent source-of-truth for owner-funded
    // welcome promotion. No request may create bank revenue or Pix.
    if(action==="welcome-campaign-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso financeiro não autorizado.",403);
      const {data,error}=await admin.rpc("admin_welcome_campaign_read_v1_948",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_welcome_campaign_read_v1_948"||
         data.readOnly!==true||data.noCharge!==true||
         data.pspCashVerified!==false||
         data.funding!=="owner_promotional_commitment_not_bank_receipt"||
         data.campaignKey!=="welcome_2026_815"||
         !Number.isSafeInteger(data.awardCents)||data.awardCents!==100||
         !Number.isSafeInteger(data.budgetCents)||data.budgetCents!==10000||
         !Number.isSafeInteger(data.maxAwards)||data.maxAwards!==100||
         !Number.isSafeInteger(data.awardedCount)||data.awardedCount<0||
         data.awardedCount>100||data.awardedCents!==data.awardedCount*100||
         !Number.isSafeInteger(data.remainingAwards)||
         data.remainingAwards!==100-data.awardedCount||
         !Number.isSafeInteger(data.lotRemainingCents)||
         data.lotRemainingCents<0||data.lotRemainingCents>data.awardedCents||
         !Number.isSafeInteger(data.notAvailableCents)||
         data.notAvailableCents!==data.awardedCents-data.lotRemainingCents||
         typeof data.enabled!=="boolean"||typeof data.ended!=="boolean"||
         !Array.isArray(data.history)||data.history.length>20)
        throw new DomainError("WELCOME_LEDGER_UNVERIFIED",
         "Não foi possível conferir o orçamento e as concessões.",503);
      return json(data,200,origin);
    }
    if(action==="welcome-campaign-manage"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
         "Somente o administrador principal altera a campanha.",403);
      const operation=String(body.operation||"");
      if(!["pause","resume","end"].includes(operation)||
         !Number.isSafeInteger(body.expectedAwarded)||body.expectedAwarded<0||
         body.expectedAwarded>100||typeof body.expectedEnabled!=="boolean")
        throw new DomainError("WELCOME_ACTION_INVALID",
         "Recarregue a campanha antes de confirmar.",400);
      const {data,error}=await admin.rpc("admin_welcome_campaign_manage_v1_948",{
        p_actor:user.id,p_operation:operation,
        p_expected_awarded:body.expectedAwarded,
        p_expected_enabled:body.expectedEnabled,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_welcome_campaign_manage_v1_948"||
         data.noCharge!==true||typeof data.replayed!=="boolean"||
         typeof data.changed!=="boolean"||
         typeof data.enabled!=="boolean"||typeof data.ended!=="boolean"||
         !Number.isSafeInteger(data.awardedCount)||
         data.awardedCount<0||data.awardedCount>100)
        throw new DomainError("WELCOME_ACTION_UNVERIFIED",
         "A alteração não foi confirmada pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="growth-benefit-preview"){
      // The financial role (or superadmin) explicitly authorizes this action.
      // All values are *illustrative inputs*, never accounting authority.
      const names=["receivedFeeCents","existingRewardsCents","variableCostCents",
        "minimumContributionCents","priorCreditsCents"];
      const scenario=names.map(key=>body[key]);
      if(scenario.some((value:any)=>!Number.isSafeInteger(value)||
         value<0||value>100000000)){
        throw new DomainError("INVALID_GROWTH_FINANCE_SCENARIO",
          "Informe valores inteiros válidos em centavos.",400);
      }
      const {data,error}=await admin.rpc("admin_growth_merchant_benefit_preview_v1_228",{
        p_actor_user_id:user.id,
        p_received_fee_cents:scenario[0],
        p_existing_rewards_cents:scenario[1],
        p_variable_cost_cents:scenario[2],
        p_minimum_contribution_cents:scenario[3],
        p_prior_merchant_referral_credits_cents:scenario[4]
      });
      if(error)throw error;
      const good=data?.source==="merchant_referral_finance_preview_v1_228"&&
        data?.readOnly===true&&data?.rewardEnabled===false&&
        data?.grantableCents===0&&data?.noPayout===true&&
        data?.noMerchantSaleProceeds===true&&data?.singleLevel===true&&
        data?.isScenarioNotRealPayment===true&&
        data?.feeBasis==="actual_tamao_fee_received_only"&&
        Number.isSafeInteger(data?.illustrativeBenefitCents)&&
        data.illustrativeBenefitCents>=0&&
        data.illustrativeBenefitCents<=scenario[0]&&
        data?.shareBps>=0&&data?.shareBps<=500&&
        data?.days>=1&&data?.days<=90&&
        Array.isArray(data?.activationRequirements)&&
        data.activationRequirements.length>=5;
      if(!good)throw new DomainError("GROWTH_PREVIEW_UNVERIFIED",
        "Não foi possível validar a simulação financeira.",503);
      return json(data,200,origin);
    }
    if(action==="merchant-enablement"){
      // Includes CNPJ and internal compliance checks; never serve readonly roles.
      if(!["superadmin","operations","compliance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem autorização para consultar habilitação.",403);
      }
      // Admin-only diagnostic, never a mutation or an alternate authority for checkout.
      const {data,error}=await admin.rpc("admin_merchant_enablement_v1_157",{p_limit:80});
      if(error)throw error;
      return json({merchants:data||[],asOf:new Date().toISOString(),
        source:"market_city_offer_scope",readOnly:true},200,origin);
    }
    if(action==="operational-alerts"){
      const role=String(adminAccess.admin_role||"");
      if(!["superadmin","operations","finance","support","compliance","readonly"].includes(role)){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso à central de alertas.",403);
      }
      return json(await adminOperationalAlerts(admin,role,user.id),200,origin);
    }
    if(action==="commercial-history-list"){
      if(!["superadmin","operations","compliance","readonly"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso ao histórico comercial.",403);
      }
      const {data,error}=await admin.rpc("admin_list_city_commercial_history_v1_205",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      if(data?.source!=="database_authoritative"||!Array.isArray(data?.snapshots)){
        throw new DomainError("COMMERCIAL_HISTORY_NOT_READY","Histórico comercial ainda não está disponível.",503);
      }
      return json(data,200,origin);
    }
    if(action==="expansion-radar"){
      if(!["superadmin","operations","compliance","readonly"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Seu perfil não pode consultar cidades.",403);
      }
      const {data,error}=await admin.rpc("admin_expansion_radar",{p_limit:60});
      if(error)throw error;
      return json({cities:data||[],criterion:"operational_priority_v1",automatedMarketActivation:false},200,origin);
    }
    if(action==="prospect-intelligence"){
      // Includes private CRM notes and may refresh prospect records on force=true.
      if(!["superadmin","operations","compliance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Seu perfil não pode consultar prospectos.",403);
      }
      return json(await prospectIntelligence(admin,body.city,body.state,body.force===true),200,origin);
    }
    if(action==="expansion-notifications"){
      if(!["superadmin","operations"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Seu perfil não pode consultar avisos.",403);
      }
      const city=cleanText(body.city,{min:2,max:120,name:"cidade"});
      const state=String(body.state||"").trim().toUpperCase();
      const key=marketCityKey(city);
      if(!/^[A-Z]{2}$/.test(state)||!key)throw new DomainError("INVALID_PROSPECT_CITY","Região inválida.",400);
      const {data:coverageReady,error:coverageError}=await admin.rpc("market_city_ready",{
        p_city:city,p_state:state
      });
      if(coverageError)throw coverageError;
      if(coverageReady!==true)return json({notifications:[],coverageReady:false},200,origin);
      const {data,error}=await admin.from("city_opening_notifications")
        .select("id,lead_id,postal_code,city,state,status,queued_at,handled_at,prelaunch_leads(contact_name,phone,status,consent_at)")
        .eq("state",state).eq("status","queued").order("queued_at",{ascending:true}).limit(100);
      if(error)throw error;
      return json({notifications:(data||[]).filter((n:any)=>marketCityKey(n.city)===key
        &&n.prelaunch_leads?.consent_at&&n.prelaunch_leads?.status!=="closed")},200,origin);
    }
    if(action==="commercial-activation"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso à ativação comercial.",403);
      const {data,error}=await admin.rpc("admin_commercial_activation_v1_238",{
        p_actor:user.id
      });
      if(error)throw error;
      const counts=data?.counts;
      const keys=[
        "anpProspects","anpUncontacted","anpContacted","anpInterested",
        "anpOnboarding","invitationsPending","invitationsClaimed",
        "merchantLeads","merchantNewLeads","merchantApplications",
        "merchantPendingApplications","merchantsRegistered","merchantsActive",
        "merchantsActiveOnline","adsOptedIn","adsCreativesReviewed"
      ];
      const actions=[
        "review_applications","respond_merchant_leads","contact_anp_prospects",
        "followup_prospects","acquire_first_merchant","enable_partner_operation",
        "collect_voluntary_ads_interest","review_creative","validate_first_campaign"
      ];
      const valid=data?.source==="admin_commercial_activation_v1_238"
        &&data?.readOnly===true
        &&data?.stage==="commercial_merchant_activation"
        &&data?.dataMeaning==="independent_operational_populations"
        &&data?.noContactsExposed===true&&data?.noMessagesSent===true
        &&data?.noSyntheticMerchants===true
        &&data?.adsLive===false&&data?.adsRevenueCents===0
        &&data?.noCharge===true
        &&Number.isFinite(Date.parse(String(data?.generatedAt||"")))
        &&counts&&keys.every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0)
        &&counts.anpUncontacted+counts.anpContacted+
            counts.anpInterested+counts.anpOnboarding<=counts.anpProspects
        &&counts.merchantNewLeads<=counts.merchantLeads
        &&counts.merchantPendingApplications<=counts.merchantApplications
        &&counts.merchantsActive<=counts.merchantsRegistered
        &&counts.merchantsActiveOnline<=counts.merchantsActive
        &&actions.includes(data?.nextAction)
        &&Array.isArray(data?.prospectCities)&&data.prospectCities.length<=20
        &&data.prospectCities.every((c:any)=>c&&typeof c.city==="string"
          &&c.city.length>=2&&c.city.length<=100
          &&/^[A-Z]{2}$/.test(String(c.state))
          &&["prospects","uncontacted","interested","onboarding"]
            .every(k=>Number.isSafeInteger(c[k])&&c[k]>=0)
          &&c.uncontacted+c.interested+c.onboarding<=c.prospects);
      if(!valid)throw new DomainError("COMMERCIAL_ACTIVATION_INVALID",
        "A ativação comercial não pôde ser verificada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-pilot-preflight"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso ao diagnóstico do piloto.",403);
      }
      const merchantId=uuid(body.merchantId,"merchantId");
      const {data,error}=await admin.rpc("admin_ads_pilot_preflight_v1_237",{
        p_actor:user.id,p_merchant:merchantId
      });
      if(error)throw error;
      const checks=data?.checks;
      const evidence=data?.evidence;
      const commercial=data?.commercial;
      const checkNames=[
        "creativeExists","creativeReviewed","advertiserOptedIn","merchantActiveOnline",
        "campaignCityMatchesMerchant","merchantEligibleForRealOffers",
        "eligibleCategoryProductExists","internalPreviewClientReported",
        "publicPlacementLocked","billingLocked","verifiedDeliveryLocked"
      ];
      const evidenceNames=[
        "visitorCityVerified","clientPreviewIndependentlyVerified",
        "endToEndCustomerAdDeliveryVerified","adFraudDefenseVerified",
        "customerBasketAvailabilityProven"
      ];
      const valid=data?.source==="admin_ads_pilot_preflight_v1_237"
        &&data?.merchantId===merchantId
        &&data?.readOnly===true
        &&Number.isFinite(Date.parse(String(data?.checkedAt||"")))
        &&checks&&checkNames.every(k=>typeof checks[k]==="boolean")
        &&data.internalPrerequisitesMet===checkNames.every(k=>checks[k]===true)
        &&evidence&&evidenceNames.every(k=>evidence[k]===false)
        &&commercial?.publicAdsLive===false
        &&commercial?.readyToSell===false
        &&commercial?.noCharge===true
        &&commercial?.billableImpressions===0
        &&commercial?.verifiedAdImpressions===0
        &&commercial?.adsRevenueCents===0
        &&(data.campaignVersion===null||
           (Number.isSafeInteger(data.campaignVersion)&&data.campaignVersion>=1))
        &&(data.campaignStatus===null||
           ["draft","submitted","approved_creative","needs_changes","withdrawn"].includes(data.campaignStatus))
        &&(data.city===null||(typeof data.city==="string"&&data.city.length<=100))
        &&(data.state===null||/^[A-Z]{2}$/.test(String(data.state)));
      if(!valid)throw new DomainError("ADS_PILOT_PREFLIGHT_UNVERIFIED",
        "Requisitos do piloto não puderam ser confirmados.",503);
      return json(data,200,origin);
    }
    if(action==="ads-placement-readiness"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta de publicidade não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_placement_readiness_v1_236",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_placement_readiness_v1_236"
         ||data?.publicEnabled!==false
         ||data?.billingEnabled!==false
         ||data?.verifiedDeliveryEnabled!==false
         ||data?.organicRankingUnaffected!==true
         ||data?.readOnly!==true||data?.noCharge!==true
         ||data?.readyToSell!==false
         ||data?.verifiedAdImpressions!==0
         ||data?.billableImpressions!==0
         ||data?.adsRevenueCents!==0
         ||!Number.isSafeInteger(data.approvedCreatives)||data.approvedCreatives<0
         ||!Number.isSafeInteger(data.potentialMerchantCreatives)
         ||data.potentialMerchantCreatives<0
         ||data.potentialMerchantCreatives>data.approvedCreatives)
        throw new DomainError("ADS_PLACEMENT_STATE_INVALID",
          "Controle de publicidade não confirmado pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-preview-summary"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso ao diagnóstico de publicidade.",403);
      const {data,error}=await admin.rpc("admin_ads_preview_summary_v1_235",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_preview_summary_v1_235"
        ||data?.windowDays!==30
        ||!Number.isSafeInteger(data.previewChallenges)||data.previewChallenges<0
        ||!Number.isSafeInteger(data.clientReportedPreviews)||data.clientReportedPreviews<0
        ||data.clientReportedPreviews>data.previewChallenges
        ||data.previewOnly!==true||data.independentlyVerified!==false
        ||data.verifiedAdImpressions!==0||data.billableImpressions!==0
        ||data.adsRevenueCents!==0||data.adsLive!==false
        ||data.noCharge!==true||data.readyToSell!==false){
        throw new DomainError("ADS_PREVIEW_SUMMARY_INVALID","Diagnóstico da publicidade inválido.",503);
      }
      return json(data,200,origin);
    }
    if(action==="ads-preview-issue"||action==="ads-preview-confirm"){
      if(!["superadmin","compliance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente conformidade pode testar peças publicitárias.",403);
      const merchantId=uuid(body.merchantId,"merchantId");
      const operation=action==="ads-preview-issue"?"issue":"confirm";
      let requestId:null|string=null;
      let challengeId:null|string=null;
      let visibleMs:null|number=null;
      let visiblePercent:null|number=null;
      if(operation==="issue")requestId=uuid(body.requestId,"requestId");
      else {
        challengeId=uuid(body.challengeId,"challengeId");
        visibleMs=Number(body.visibleMs);
        visiblePercent=Number(body.visiblePercent);
        if(!Number.isSafeInteger(visibleMs)||visibleMs<1500||visibleMs>15000
          ||!Number.isSafeInteger(visiblePercent)||visiblePercent<50||visiblePercent>100)
          throw new DomainError("ADS_PREVIEW_METRIC_INVALID","Tempo ou visibilidade fora dos limites.",400);
      }
      const {data,error}=await admin.rpc("admin_ads_preview_proof_v1_235",{
        p_actor:user.id,p_merchant:merchantId,p_operation:operation,
        p_request:requestId,p_challenge:challengeId,
        p_visible_ms:visibleMs,p_visible_percent:visiblePercent
      });
      if(error)throw error;
      const common=data?.source==="ads_preview_proof_v1_235"
        &&data?.operation===operation&&data?.previewOnly===true
        &&data?.clientReported===true&&data?.independentlyVerified===false
        &&data?.billable===false&&data?.adsLive===false&&data?.noCharge===true;
      if(!common||(operation==="issue"&&(
        !UUID_RE.test(String(data?.challengeId||""))
        ||data?.merchantId!==merchantId
        ||!Number.isSafeInteger(data.creativeVersion)||data.creativeVersion<1
        ||typeof data.title!=="string"||data.title.length>80
        ||typeof data.description!=="string"||data.description.length>240
        ||!Number.isFinite(Date.parse(String(data.expiresAt||"")))))
       ||(operation==="confirm"&&(data.recorded!==true||typeof data.idempotent!=="boolean")))
        throw new DomainError("ADS_PREVIEW_UNVERIFIED","Registro experimental não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-audience-readiness"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso aos indicadores de audiência.",403);
      }
      const {data,error}=await admin.rpc("admin_ads_audience_readiness_v1_234",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      const ints=["landingCustomerEvents","landingMerchantEvents","customerFormEvents",
        "merchantFormEvents","last7dEvents","activeDays"];
      const quality=data?.evidence;
      const commercial=data?.commercial;
      const valid=data?.source==="admin_ads_audience_readiness_v1_234"
        &&data?.readOnly===true&&data?.periodDays===30&&data?.timezone==="UTC"
        &&data?.metricType==="unverified_anonymous_site_events"
        &&data?.marketingEventSource==="prelaunch_marketing_event_daily"
        &&Number.isFinite(Date.parse(String(data?.generatedAt||"")))
        &&ints.every(k=>Number.isSafeInteger(data?.[k])&&data[k]>=0)
        &&data.activeDays<=30
        &&(data.lastEventDate===null||
          /^20\d{2}-\d{2}-\d{2}$/.test(String(data.lastEventDate)))
        &&quality&&
          ["uniqueVisitorsVerified","cityOfVisitorVerified","invalidTrafficFiltered",
           "actualAdDeliveryImplemented","trackingConsentVerifiedForAds",
           "eventDedupAcrossClientsVerified"].every(k=>quality[k]===false)
        &&quality.sourceCanBeSpoofed===true
        &&commercial?.adsLive===false&&commercial?.noCharge===true
        &&commercial?.readyToSell===false
        &&commercial?.verifiedAdImpressions===0
        &&commercial?.billableImpressions===0
        &&commercial?.verifiedAdClicks===0
        &&commercial?.adsRevenueCents===0
        &&Array.isArray(data?.daily)&&data.daily.length===14
        &&data.daily.every((d:any)=>/^20\d{2}-\d{2}-\d{2}$/.test(String(d.date))
          &&Number.isSafeInteger(d.landingEvents)&&d.landingEvents>=0
          &&Number.isSafeInteger(d.formEvents)&&d.formEvents>=0)
        &&Array.isArray(data?.cityDemand)&&data.cityDemand.length<=20
        &&data.cityDemand.every((c:any)=>c&&typeof c.city==="string"
          &&c.city.length>=2&&c.city.length<=100
          &&/^[A-Z]{2}$/.test(String(c.state))
          &&["interestedMerchants","submittedCreatives","approvedCreatives"]
            .every(k=>Number.isSafeInteger(c[k])&&c[k]>=0));
      if(!valid)throw new DomainError("ADS_AUDIENCE_EVIDENCE_INVALID",
        "Não foi possível validar a origem e os limites da audiência.",503);
      return json(data,200,origin);
    }
    if(action==="ads-campaign-queue"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil sem acesso às propostas de anúncios.",403);
      const {data,error}=await admin.rpc("admin_ads_campaign_queue_v1_233",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_campaign_queue_v1_233"
        ||data.noCharge!==true||data.adsLive!==false
        ||!Number.isSafeInteger(data.submittedCount)||data.submittedCount<0
        ||!Array.isArray(data.rows)||data.rows.length>50
        ||data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))
          ||!Number.isSafeInteger(r.version)||r.version<1
          ||!["draft","submitted","approved_creative","needs_changes","withdrawn"].includes(r.status)
          ||typeof r.title!=="string"||r.title.length>80
          ||typeof r.description!=="string"||r.description.length>240)){
        throw new DomainError("ADS_CAMPAIGN_QUEUE_INVALID","Fila de campanhas não validada.",503);
      }
      return json(data,200,origin);
    }
    if(action==="ads-campaign-review"){
      if(!["superadmin","compliance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas conformidade pode revisar peças.",403);
      const decision=String(body.decision??"");
      const note=String(body.note??"").trim();
      const version=Number(body.version);
      if(!["approved_creative","needs_changes"].includes(decision)
        ||note.length<12||note.length>500
        ||!Number.isSafeInteger(version)||version<1)
        throw new DomainError("ADS_CAMPAIGN_REVIEW_INVALID","Justificativa, decisão ou versão inválida.",400);
      const {data,error}=await admin.rpc("admin_ads_campaign_review_v1_233",{
        p_actor:user.id,p_merchant:uuid(body.merchantId,"merchantId"),
        p_request:uuid(body.requestId,"requestId"),p_version:version,
        p_decision:decision,p_note:note
      });
      if(error)throw error;
      if(data?.recorded!==true||data.noCharge!==true||data.adsLive!==false)
        throw new DomainError("ADS_CAMPAIGN_REVIEW_UNVERIFIED","Revisão não confirmada.",503);
      return json(data,200,origin);
    }
    // V1.250 — paginated, read-only founder financing decision history.
    // V1.251 — first-party UTM signals, not financial return or paid orders.
    // V1.252 — bound real orders: settled/reversed and merchant order values, not TAMÃO receipts.
    // V1.253 — PSP-confirmed platform fee evidence for single-order daily statements.
    // No prorating, pooled credits, manual-only approvals, bank balance or ROI.
    // V1.254 — read-only, exact statement-balanced per-order fee evidence for batches.
    // V1.255 — marketing expense statements are founder attested, NOT bank-verified.
    // The marketing cost ledger is separate from incentive funding budgets.
    // V1.256 — documentary receipts. Storage bucket is PRIVATE.
    // Signed upload tokens are scoped to a random single-use object path;
    // no service-role key reaches the browser.
    if(action==="owner-campaign-receipt-prepare"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal envia comprovantes.",403);
      const expense=String(body.expenseId??"");
      const mime=String(body.mimeType??"");
      const size=body.sizeBytes;
      const allowed:{[key:string]:string}={
        "application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"
      };
      if(!UUID_RE.test(expense)||!allowed[mime]||
        !Number.isSafeInteger(size)||size<64||size>3145728)
        throw new DomainError("OWNER_RECEIPT_INVALID","Use PDF, PNG ou JPEG de até 3 MB.",400);
      const {data:eligible,error:eligibleError}=await admin.rpc(
        "admin_owner_campaign_receipt_eligible_v1_256",{
          p_actor:user.id,p_expense:expense
        });
      if(eligibleError)throw eligibleError;
      if(eligible?.source!=="admin_owner_campaign_receipt_eligible_v1_256"||
         eligible?.eligible!==true||eligible?.alreadyAttached!==false||
         eligible?.bankVerified!==false||eligible?.cashMoved!==false)
        throw new DomainError("OWNER_RECEIPT_ALREADY_ATTACHED","O gasto já possui comprovante.",409);
      const path=expense+"/"+crypto.randomUUID()+"."+allowed[mime];
      const {data:token,error:signError}=await admin.storage
        .from("tamao-owner-campaign-receipts-v1-256")
        .createSignedUploadUrl(path,{upsert:false});
      if(signError||!token?.token||token.path!==path)
        throw new DomainError("OWNER_RECEIPT_SIGN_FAILED","Não foi possível preparar envio privado.",503);
      return json({source:"admin_owner_campaign_receipt_prepare_v1_256",
        bucket:"tamao-owner-campaign-receipts-v1-256",
        path,token:token.token,mimeType:mime,maxBytes:3145728,
        privateBucket:true,bankVerified:false},200,origin);
    }
    if(action==="owner-campaign-receipt-finalize"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal finaliza comprovantes.",403);
      const expense=String(body.expenseId??"");
      const path=String(body.path??"");
      const mime=String(body.mimeType??"");
      const hash=String(body.sha256??"");
      const match={
        "application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"
      } as Record<string,string>;
      if(!UUID_RE.test(expense)||!match[mime]||
         !(path.startsWith(expense+"/")&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|png|jpg)$/i.test(path.slice(37))&&path.endsWith("."+match[mime]))||
         !/^[0-9a-f]{64}$/.test(hash))
        throw new DomainError("OWNER_RECEIPT_FINALIZE_INVALID","Metadados do comprovante inválidos.",400);
      const {data:eligibility,error:eligibilityError}=await admin.rpc(
        "admin_owner_campaign_receipt_eligible_v1_256",{
          p_actor:user.id,p_expense:expense
        });
      if(eligibilityError)throw eligibilityError;
      if(eligibility?.source!=="admin_owner_campaign_receipt_eligible_v1_256"||
         eligibility?.bankVerified!==false||eligibility?.cashMoved!==false)
        throw new DomainError("OWNER_RECEIPT_NOT_ELIGIBLE","Despesa indisponível.",403);
      if(eligibility.alreadyAttached===true){
        const {data:existing,error:existingError}=await admin.rpc(
          "admin_owner_campaign_receipt_path_v1_256",{
            p_actor:user.id,p_expense:expense
          });
        if(existingError||existing?.objectPath!==path||existing?.sha256!==hash||
           existing?.mimeType!==mime)
          throw new DomainError("OWNER_RECEIPT_ALREADY_ATTACHED","Já existe outro comprovante.",409);
        return json({source:"admin_owner_campaign_receipt_attach_v1_256",
          attached:true,replayed:true,bankVerified:false,
          cashMoved:false,newBenefitsEnabled:false},200,origin);
      }
      const {data:blob,error:downloadError}=await admin.storage
        .from("tamao-owner-campaign-receipts-v1-256").download(path);
      if(downloadError||!blob)
        throw new DomainError("OWNER_RECEIPT_FILE_MISSING","Envio não encontrado no armazenamento.",409);
      const bytes=new Uint8Array(await blob.arrayBuffer());
      if(bytes.length<64||bytes.length>3145728)
        throw new DomainError("OWNER_RECEIPT_FILE_SIZE","Tamanho do arquivo incompatível.",400);
      const pdf=mime==="application/pdf"&&
        bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
      const png=mime==="image/png"&&
        [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
      const jpeg=mime==="image/jpeg"&&
        bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
      if(!pdf&&!png&&!jpeg)
        throw new DomainError("OWNER_RECEIPT_FILE_TYPE","Conteúdo não corresponde ao formato informado.",400);
      const actualHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)))
        .map(x=>x.toString(16).padStart(2,"0")).join("");
      if(actualHash!==hash)
        throw new DomainError("OWNER_RECEIPT_HASH_MISMATCH","Arquivo enviado não corresponde ao escolhido.",409);
      const {data:attached,error:attachedError}=await admin.rpc(
        "admin_owner_campaign_receipt_attach_v1_256",{
          p_actor:user.id,p_expense:expense,p_path:path,p_mime:mime,
          p_size:bytes.length,p_sha:actualHash
        });
      if(attachedError)throw attachedError;
      if(attached?.source!=="admin_owner_campaign_receipt_attach_v1_256"||
         attached?.attached!==true||typeof attached.replayed!=="boolean"||
         attached?.bankVerified!==false||attached?.cashMoved!==false||
         attached?.newBenefitsEnabled!==false)
        throw new DomainError("OWNER_RECEIPT_ATTACH_UNVERIFIED","Vínculo documental não confirmado.",503);
      return json(attached,200,origin);
    }
    if(action==="owner-campaign-receipts-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta documental restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("OWNER_RECEIPT_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_receipts_read_v1_256",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_campaign_receipts_read_v1_256"||
         data?.readOnly!==true||data?.privateBucket!==true||
         data?.bankVerified!==false||data?.noPublicUrls!==true||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.total)||data.total<0||
         data.limit!==100||data.truncated!==(data.total>100)||
         !Array.isArray(data.rows)||data.rows.length>100||
         data.rows.length>data.total||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.expenseId||""))||
           !Number.isSafeInteger(x.sizeBytes)||x.sizeBytes<64||x.sizeBytes>3145728||
           !["application/pdf","image/png","image/jpeg"].includes(x.mimeType)||
           !/^[0-9a-f]{64}$/.test(String(x.sha256||""))||
           !Number.isFinite(Date.parse(String(x.uploadedAt||"")))||
           typeof x.voided!=="boolean"))
        throw new DomainError("OWNER_RECEIPTS_UNVERIFIED","Metadados documentais não verificados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-receipt-view"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta documental restrita.",403);
      const expense=String(body.expenseId??"");
      if(!UUID_RE.test(expense))
        throw new DomainError("OWNER_RECEIPT_INVALID_EXPENSE","Despesa inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_receipt_path_v1_256",{
        p_actor:user.id,p_expense:expense
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_campaign_receipt_path_v1_256"||
         typeof data?.objectPath!=="string"||
         !data.objectPath.startsWith(expense+"/")||
         !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|png|jpg)$/i.test(data.objectPath)||
         !/^[0-9a-f]{64}$/.test(String(data.sha256||""))||
         !Number.isSafeInteger(data.sizeBytes)||data.sizeBytes<64||data.sizeBytes>3145728||
         !["application/pdf","image/png","image/jpeg"].includes(data.mimeType))
        throw new DomainError("OWNER_RECEIPT_PATH_UNVERIFIED","Arquivo não verificado.",503);
      const {data:signed,error:signedError}=await admin.storage
        .from("tamao-owner-campaign-receipts-v1-256")
        .createSignedUrl(data.objectPath,60,{download:true});
      if(signedError||typeof signed?.signedUrl!=="string"||
         !signed.signedUrl.startsWith(SUPABASE_URL+"/storage/v1/object/sign/"))
        throw new DomainError("OWNER_RECEIPT_SIGN_FAILED","Não foi possível gerar acesso temporário.",503);
      return json({source:"admin_owner_campaign_receipt_view_v1_256",
        url:signed.signedUrl,expiresInSeconds:60,
        temporaryDownload:true,bankVerified:false},200,origin);
    }


    // V1.267 — segregated multi-PSP hub: merchant receipts != founder benefits.
    if(action==="owner-multi-psp-hub"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Central financeira restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("MULTI_PSP_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_multi_psp_hub_v1_267",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const integer=(x:any)=>Number.isSafeInteger(x)&&x>=0;
      const merchantCounters=["paymentAttempts","evidenceRecords","providerVerifiedOrders"];
      const outgoingCounters=["claims","activeClaims","voidedClaims",
        "withDocument","officiallyQueried","officialStatusMatched",
        "ownerDeclaredActiveCents","verifiedBeneficiaryClaims","bankVerifiedClaims"];
      const outgoingKeys=["mercado_pago","pix","bank_transfer","other"];
      if(data?.source!=="admin_owner_multi_psp_hub_v1_267"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.providerCatalogIsRuntimeVerification!==false||
        data?.merchantReceiptsProvePlatformPayouts!==false||
        data?.merchantAndPlatformFundsNettingAllowed!==false||
        data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
        data?.externalPaidBenefitsCents!==null||
        data?.noTransfers!==true||data?.noIdentityCollection!==true||
        data?.newBenefitsEnabled!==false||data?.readOnly!==true||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        !integer(data.merchantCatalogProviders)||
        !integer(data.merchantEvidenceRecords)||
        !integer(data.merchantProviderVerifiedOrders)||
        !integer(data.outgoingClaims)||!integer(data.outgoingClaimsQueried)||
        data.outgoingProviderCategories!==4||
        !Array.isArray(data.merchantProviders)||
        data.merchantProviders.length!==data.merchantCatalogProviders||
        data.merchantProviders.length>50||
        !Array.isArray(data.outgoingProviders)||
        data.outgoingProviders.length!==4||
        data.merchantProviders.some((x:any)=>!x||
          !/^[a-z][a-z0-9_]{1,31}$/.test(String(x.providerKey||""))||
          typeof x.displayName!=="string"||x.displayName.length<2||
          x.displayName.length>120||
          typeof x.catalogAdapterStatus!=="string"||
          typeof x.catalogConnectionMode!=="string"||
          typeof x.catalogVerificationLevel!=="string"||
          x.catalogFundsFlow!=="merchant_direct"||
          typeof x.catalogSupportsLookup!=="boolean"||
          typeof x.catalogSupportsWebhook!=="boolean"||
          x.ownerOfFunds!=="merchant"||x.outgoingPayoutVerified!==false||
          !merchantCounters.every(k=>integer(x[k]))||
          x.providerVerifiedOrders>x.evidenceRecords)||
        new Set(data.merchantProviders.map((x:any)=>x.providerKey)).size!==
          data.merchantProviders.length||
        data.outgoingProviders.some((x:any)=>!x||
          !outgoingKeys.includes(x.providerKey)||
          typeof x.displayName!=="string"||x.displayName.length>120||
          typeof x.officialOutgoingLookupImplemented!=="boolean"||
          x.officialOutgoingLookupImplemented!==(x.providerKey==="mercado_pago")||
          x.ownerOfFunds!=="platform_owner_reported"||
          x.realTransferProven!==false||
          !outgoingCounters.every(k=>integer(x[k]))||
          x.claims!==x.activeClaims+x.voidedClaims||
          x.officialStatusMatched>x.officiallyQueried||
          x.officiallyQueried>x.claims||
          x.withDocument>x.claims||
          x.verifiedBeneficiaryClaims!==0||x.bankVerifiedClaims!==0)||
        new Set(data.outgoingProviders.map((x:any)=>x.providerKey)).size!==4||
        data.outgoingProviders.reduce((s:number,x:any)=>s+x.claims,0)!==
          data.outgoingClaims||
        data.outgoingProviders.reduce((s:number,x:any)=>s+x.officiallyQueried,0)!==
          data.outgoingClaimsQueried||
        data.merchantProviders.reduce((s:number,x:any)=>s+x.evidenceRecords,0)!==
          data.merchantEvidenceRecords||
        data.merchantProviders.reduce((s:number,x:any)=>s+x.providerVerifiedOrders,0)<
          data.merchantProviderVerifiedOrders)
        throw new DomainError("MULTI_PSP_HUB_UNVERIFIED",
          "Central multibanco sem conciliação validada.",503);
      const token=(Deno.env.get("MERCADOPAGO_PAYOUTS_READ_ACCESS_TOKEN")||"").trim();
      return json({...data,
        outgoingPayoutsCredentialConfigured:token.length>=20,
        outgoingPayoutsCredentialScope:"dedicated_mp_payouts_read_only",
        outgoingPayoutsCredentialProvesApiAuthorization:false,
        incomingMerchantCredentialsReused:false
      },200,origin);
    }
    // V1.266 — privacy-preserving, read-only beneficiary evidence gaps.
    if(action==="owner-recipient-proof-readiness"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Fila de beneficiários restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("RECIPIENT_EVIDENCE_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_recipient_evidence_gaps_v1_266",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const countFields=["totalClaims","activeClaims","voidedClaims",
        "eligibleClaims","walletReconciledClaims","internalIdentityMatches",
        "documentedClaims","providerObservedClaims","providerReconciledClaims",
        "readyForRecipientProof","beneficiaryVerifiedClaims",
        "bankSettlementVerifiedClaims"];
      const allowedReasons=new Set([
        "claim_voided","recipient_grant_identity_mismatch",
        "commission_not_currently_eligible","commission_wallet_not_reconciled",
        "outgoing_provider_not_supported","official_outgoing_transaction_not_queried",
        "outgoing_transaction_status_or_reference_mismatch","payout_document_missing",
        "recipient_destination_not_independently_verified"
      ]);
      const t=data?.totals;
      if(data?.source!=="admin_owner_recipient_evidence_gaps_v1_266"||
         data?.scope!=="owner_reported_referral_outgoing_claims"||
         data?.timezone!=="America/Sao_Paulo"||
         data?.destinationIdentityAvailableFromProvider!==false||
         data?.recipientVerified!==false||data?.bankSettlementVerified!==false||
         data?.externalPaidBenefitsCents!==null||data?.noIdentityCollection!==true||
         data?.readOnly!==true||data?.noTransfers!==true||
         data?.newBenefitsEnabled!==false||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !t||countFields.some(k=>!Number.isSafeInteger(t[k])||t[k]<0)||
         t.totalClaims!==t.activeClaims+t.voidedClaims||
         t.beneficiaryVerifiedClaims!==0||t.bankSettlementVerifiedClaims!==0||
         t.readyForRecipientProof>t.providerReconciledClaims||
         t.readyForRecipientProof>t.documentedClaims||
         t.providerReconciledClaims>t.providerObservedClaims||
         t.providerObservedClaims>t.totalClaims||
         t.walletReconciledClaims>t.totalClaims||
         t.internalIdentityMatches>t.totalClaims||
         t.eligibleClaims>t.activeClaims||
         data.limit!==50||data.truncated!==(t.totalClaims>50)||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.length>t.totalClaims||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
           !Number.isSafeInteger(x.amountCents)||x.amountCents<1||
           !["pix","bank_transfer","mercado_pago","other"].includes(x.provider)||
           !/^\d{4}-\d{2}-\d{2}$/.test(String(x.paidOn||""))||
           !["voided","grantEligibleNow","internalRecipientMatchesGrant",
             "walletVerified","proofAttached","providerObserved",
             "providerMatchedNow","readyForRecipientProof",
             "beneficiaryVerified","bankSettlementVerified"].every(k=>
               typeof x[k]==="boolean")||
           x.beneficiaryVerified!==false||x.bankSettlementVerified!==false||
           (x.readyForRecipientProof&&(
             x.voided||!x.grantEligibleNow||!x.walletVerified||
             !x.proofAttached||!x.providerMatchedNow||
             x.provider!=="mercado_pago"))||
           x.providerMatchedNow&&!x.providerObserved||
           (x.lastProviderCheckAt!==null&&
             !Number.isFinite(Date.parse(String(x.lastProviderCheckAt))))||
           !Array.isArray(x.missingEvidence)||
           !x.missingEvidence.includes("recipient_destination_not_independently_verified")||
           x.missingEvidence.some((reason:any)=>
             typeof reason!=="string"||!allowedReasons.has(reason))))
        throw new DomainError("RECIPIENT_EVIDENCE_UNVERIFIED",
          "Fila de conferência de beneficiários não validada.",503);
      return json(data,200,origin);
    }
    // V1.265 — read-only lookup of *outgoing* MP Payouts. Never use incoming
    // Payments API tokens as evidence of outgoing referral transfers.
    if(action==="owner-payout-provider-check"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta externa reservada ao fundador.",403);
      const claimId=String(body.claimId||"");
      const payoutId=String(body.payoutId||"").trim();
      const transactionId=String(body.transactionId||"").trim();
      if(!UUID_RE.test(claimId)||
        !/^POP[0-9A-Z]{10,45}$/.test(payoutId)||
        !/^TOP[0-9A-Z]{10,45}$/.test(transactionId))
        throw new DomainError("PAYOUT_PROVIDER_IDS_INVALID","IDs oficiais de lote e transação inválidos.",400);
      const {data:target,error:targetErr}=await admin.rpc(
        "admin_owner_payout_provider_target_v1_265",{p_actor:user.id,p_claim:claimId});
      if(targetErr)throw targetErr;
      if(target?.source!=="owner_payout_provider_target_v1_265"||
         target.claimId!==claimId||target.bankVerified!==false||
         target.recipientVerified!==false||
         !Number.isSafeInteger(target.amountCents)||target.amountCents<1||
         typeof target.reference!=="string"||target.reference.length<8||
         typeof target.active!=="boolean"||typeof target.eligible!=="boolean")
        throw new DomainError("PAYOUT_PROVIDER_TARGET_INVALID","Declaração inválida.",503);
      if(target.provider!=="mercado_pago"||!target.active||!target.eligible)
        throw new DomainError("PAYOUT_PROVIDER_NOT_ELIGIBLE","Somente declarações ativas e elegíveis do Mercado Pago.",409);
      // Dedicated outgoing Payouts token; intentionally NEVER fall back to
      // merchant billing / online payment credentials or an anon key.
      const token=(Deno.env.get("MERCADOPAGO_PAYOUTS_READ_ACCESS_TOKEN")||"").trim();
      if(!token)
        return json({source:"owner_payout_provider_check_v1_265",
          configured:false,checked:false,reason:"outgoing_payouts_credentials_missing",
          bankSettlementVerified:false,recipientVerified:false,
          transferExecuted:false},200,origin);
      if(token.length<20)
        throw new DomainError("PAYOUT_PROVIDER_CONFIG_INVALID","Credencial da API Payouts inválida.",503);
      const endpoint="https://api.mercadopago.com/v1/payouts/"+
        payoutId+"/transactions/"+transactionId;
      let response:Response;
      try{
        response=await fetch(endpoint,{
          method:"GET",redirect:"error",
          headers:{Authorization:"Bearer "+token,Accept:"application/json"},
          signal:AbortSignal.timeout(9000)
        });
      }catch{
        throw new DomainError("PAYOUT_PROVIDER_NETWORK_ERROR","Consulta ao provedor indisponível.",503);
      }
      if(!response.ok)
        throw new DomainError("PAYOUT_PROVIDER_HTTP_ERROR",
          response.status===403||response.status===401
            ?"Credencial sem acesso à API de repasses."
            :"Transação não consultável no provedor.",503);
      if((Number(response.headers.get("content-length"))||0)>65536)
        throw new DomainError("PAYOUT_PROVIDER_RESPONSE_TOO_LARGE","Resposta inesperada.",503);
      const raw=await response.text();
      if(raw.length>65536)
        throw new DomainError("PAYOUT_PROVIDER_RESPONSE_TOO_LARGE","Resposta inesperada.",503);
      let v:any;
      try{v=JSON.parse(raw);}catch{
        throw new DomainError("PAYOUT_PROVIDER_INVALID_JSON","Resposta do provedor inválida.",503);
      }
      const amountValue=v?.amount?.value;
      const amountText=typeof amountValue==="string"?amountValue:
        (typeof amountValue==="number"&&Number.isFinite(amountValue)?String(amountValue):"");
      const amountMatch=amountText.match(/^(\d{1,8})(?:\.(\d{1,2}))?$/);
      const amountCents=amountMatch?
        Number(amountMatch[1])*100+Number((amountMatch[2]||"").padEnd(2,"0")):NaN;
      const timestamp=String(v?.last_update_date||v?.created_date||"");
      const status=String(v?.status||"");
      const detail=String(v?.status_detail??"");
      const allowedStatuses=["created","approved","pending","in_process",
        "success","error","canceled"];
      if(v?.id!==transactionId||v?.amount?.currency!=="BRL"||
        !Number.isSafeInteger(amountCents)||amountCents<0||
        typeof v?.external_reference!=="string"||
        v.external_reference.length<8||v.external_reference.length>120||
        !Number.isFinite(Date.parse(timestamp))||
        Date.parse(timestamp)>Date.now()+300000||
        typeof detail!=="string"||detail.length>100)
        throw new DomainError("PAYOUT_PROVIDER_RESPONSE_INVALID","Identidade ou valor inválido no retorno.",503);
      const mappedStatus=allowedStatuses.includes(status)?status:"unknown";
      const digest=await sha256Hex(raw);
      const {data:observation,error:writeErr}=await admin.rpc(
        "admin_owner_payout_provider_record_v1_265",{
        p_actor:user.id,p_claim:claimId,p_payout:payoutId,
        p_transaction:transactionId,p_reference:v.external_reference,
        p_amount:amountCents,p_status:mappedStatus,p_detail:detail,
        p_updated:timestamp,p_digest:digest
      });
      if(writeErr)throw writeErr;
      if(observation?.source!=="owner_payout_provider_observation_v1_265"||
        observation.claimId!==claimId||
        !UUID_RE.test(String(observation.observationId||""))||
        observation.status!==mappedStatus||observation.statusDetail!==detail||
        typeof observation.referenceMatches!=="boolean"||
        typeof observation.amountMatches!=="boolean"||
        typeof observation.eligibleNow!=="boolean"||
        typeof observation.providerTransactionSuccess!=="boolean"||
        observation.recipientVerified!==false||
        observation.bankSettlementVerified!==false||
        observation.transferExecuted!==false||
        observation.referenceMatches!==(v.external_reference===target.reference)||
        observation.amountMatches!==(amountCents===target.amountCents))
        throw new DomainError("PAYOUT_PROVIDER_OBSERVATION_INVALID","Resposta não validada.",503);
      return json({...observation,
        configured:true,checked:true,
        provider:"mercado_pago_payouts_get",
        amountCents,reportedAmountCents:target.amountCents,
        settlementBankConfirmed:false},200,origin);
    }
    if(action==="owner-payout-provider-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Histórico externo restrito.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("PAYOUT_PROVIDER_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_provider_read_v1_265",{
        p_actor:user.id,p_month:month||null});
      if(error)throw error;
      const counters=["totalClaims","checkedClaims","providerSuccessClaims",
        "checkedUnmatchedClaims","unqueriedClaims"];
      if(data?.source!=="owner_payout_provider_reconciliation_v1_265"||
        data?.provider!=="mercado_pago_payouts_get"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
        data?.providerTransactionIsBeneficiaryProof!==false||
        data?.externalPaidBenefitsCents!==null||data?.readOnly!==true||
        data?.noTransfers!==true||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        counters.some(k=>!Number.isSafeInteger(data?.[k])||data[k]<0)||
        data.totalClaims!==data.checkedClaims+data.unqueriedClaims||
        data.checkedClaims!==data.providerSuccessClaims+data.checkedUnmatchedClaims||
        data.limit!==30||data.truncated!==(data.totalClaims>30)||
        !Array.isArray(data.rows)||data.rows.length>30||
        data.rows.length>data.totalClaims||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
          typeof x.successNow!=="boolean"||typeof x.proofPresent!=="boolean"||
          typeof x.voided!=="boolean"||
          (x.checkedAt!==null&&(
            !Number.isFinite(Date.parse(x.checkedAt))||
            typeof x.referenceMatches!=="boolean"||
            typeof x.amountMatches!=="boolean"||
            typeof x.providerTransactionSuccess!=="boolean"||
            typeof x.status!=="string"||typeof x.detail!=="string"||
            !/^POP[0-9A-Z]{10,45}$/.test(String(x.payoutId||""))||
            !/^TOP[0-9A-Z]{10,45}$/.test(String(x.transactionId||""))))||
          (x.checkedAt===null&&(
            x.status!==null||x.detail!==null||
            x.payoutId!==null||x.transactionId!==null||
            x.referenceMatches!==null||x.amountMatches!==null||
            x.providerTransactionSuccess!==null))))
        throw new DomainError("PAYOUT_PROVIDER_HISTORY_INVALID","Histórico externo não validado.",503);
      return json(data,200,origin);
    }
    // V1.336 — read-only, bounded, risk-prioritized paging for owner reconciliation.
    if(action==="owner-payout-provider-page"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Histórico externo restrito.",403);
      const month=String(body.month??""),offset=body.offset;
      if(month!==""&&!/^\\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("PAYOUT_PROVIDER_MONTH_INVALID","Competência inválida.",400);
      if(!Number.isSafeInteger(offset)||offset<0||offset>999990||offset%30!==0)
        throw new DomainError("PAYOUT_PAGE_INVALID","Página de conciliação inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_provider_page_v1_336",{
        p_actor:user.id,p_month:month||null,p_offset:offset
      });
      if(error)throw error;
      const counters=["totalClaims","checkedClaims","providerSuccessClaims",
        "checkedUnmatchedClaims","unqueriedClaims","activeReversedClaims",
        "activeReversedReportedCents","reversedWithHistoricalProviderSuccessClaims",
        "activeReversedWithHistoricalProviderSuccessClaims"];
      if(data?.source!=="owner_payout_provider_reconciliation_v1_265"||
         data?.provider!=="mercado_pago_payouts_get"||
         data?.timezone!=="America/Sao_Paulo"||
         data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
         data?.providerTransactionIsBeneficiaryProof!==false||
         data?.externalPaidBenefitsCents!==null||data?.readOnly!==true||
         data?.noTransfers!==true||data?.historicalProviderSuccessIsBankProof!==false||
         data?.automaticRecoveryExecuted!==false||
         data?.triageV1335!==true||data?.triageV1336!==true||
         data?.queueOrder!=="priority_then_reported_at"||
         data?.queueCoverage!=="paginated_30_prioritized"||
         data?.pageOffset!==offset||data?.pageLimit!==30||
         data?.hasPrevious!==(offset>0)||
         !/^\\d{4}-\\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         counters.some(k=>!Number.isSafeInteger(data?.[k])||data[k]<0)||
         data.totalClaims!==data.checkedClaims+data.unqueriedClaims||
         data.checkedClaims!==data.providerSuccessClaims+data.checkedUnmatchedClaims||
         data.activeReversedClaims>data.totalClaims||
         data.activeReversedWithHistoricalProviderSuccessClaims>data.activeReversedClaims||
         data.activeReversedWithHistoricalProviderSuccessClaims>data.reversedWithHistoricalProviderSuccessClaims||
         data.limit!==30||data.truncated!==(data.totalClaims>30)||
         !Array.isArray(data.rows)||data.rows.length>30||
         data.rows.length>Math.max(0,data.totalClaims-offset)||
         data.hasMore!==(offset+data.rows.length<data.totalClaims)||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
           !UUID_RE.test(String(x.orderId||""))||
           !Number.isSafeInteger(x.reportedAmountCents)||x.reportedAmountCents<0||
           !/^\\d{4}-\\d{2}-\\d{2}$/.test(String(x.paidOn||""))||
           !Number.isFinite(Date.parse(String(x.reportedAt||"")))||
           !Number.isSafeInteger(x.priority)||x.priority<0||x.priority>5||
           typeof x.successNow!=="boolean"||typeof x.proofPresent!=="boolean"||
           typeof x.voided!=="boolean"||
           !["grantReversedNow","historicalProviderSuccessObserved",
              "requiresReversalReview"].every(k=>typeof x[k]==="boolean")||
           x.requiresReversalReview!==(
             x.grantReversedNow&&x.historicalProviderSuccessObserved&&!x.voided)||
           (x.requiresReversalReview&&x.priority!==0)||
           (x.voided&&x.priority!==5)||
           (x.priority===0&&!x.requiresReversalReview)||
           (x.checkedAt!==null&&(
             !Number.isFinite(Date.parse(String(x.checkedAt)))||
             typeof x.referenceMatches!=="boolean"||typeof x.amountMatches!=="boolean"||
             typeof x.providerTransactionSuccess!=="boolean"||
             typeof x.status!=="string"||typeof x.detail!=="string"||
             !/^POP[0-9A-Z]{10,45}$/.test(String(x.payoutId||""))||
             !/^TOP[0-9A-Z]{10,45}$/.test(String(x.transactionId||""))))||
           (x.checkedAt===null&&(
             x.status!==null||x.detail!==null||
             x.payoutId!==null||x.transactionId!==null||
             x.referenceMatches!==null||x.amountMatches!==null||
             x.providerTransactionSuccess!==null)))||
         data.rows.some((x:any,i:number)=>i>0&&data.rows[i-1].priority>x.priority)
      )throw new DomainError("PAYOUT_PAGE_HISTORY_INVALID","Página de conciliação não validada.",503);
      return json(data,200,origin);
    }
    // V1.341 — read-only global backlog continuation; never changes money.
    if(action==="owner-payout-global-followup-page"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acompanhamento financeiro restrito.",403);
      const offset=body.offset;
      if(!Number.isSafeInteger(offset)||offset<0||offset>999990||offset%30!==0)
        throw new DomainError("PAYOUT_GLOBAL_PAGE_INVALID","Página global inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_global_followup_page_v1_341",{
        p_actor:user.id,p_offset:offset
      });
      if(error)throw error;
      const keys=["activeClaims","activeOlderMonths","overdueClaims",
        "criticalReversalClaims","unreviewedClaims","awaitingEvidenceClaims","distinctMonths"];
      const states=["not_started","in_review","awaiting_evidence","reviewed_no_bank_proof"];
      if(data?.source!=="admin_payout_global_followup_v1_340"||
        data?.pagedV1341!==true||data?.pageOffset!==offset||
        data?.pageLimit!==30||data?.queueCoverage!=="global_pages_30"||
        data?.hasPrevious!==(offset>0)||
        data?.hasMore!==(offset+30<data.activeClaims)||
        data?.scope!=="all_months"||data?.timezone!=="America/Sao_Paulo"||
        data?.readOnly!==true||data?.administrativeOnly!==true||
        data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
        data?.moneyMoved!==false||
        data?.duePolicy!=="internal_guidance_not_external_SLA"||
        keys.some(k=>!Number.isSafeInteger(data?.[k])||data[k]<0)||
        data.activeOlderMonths>data.activeClaims||
        data.overdueClaims>data.activeClaims||
        data.criticalReversalClaims>data.activeClaims||
        data.unreviewedClaims+data.awaitingEvidenceClaims>data.activeClaims||
        data.distinctMonths>data.activeClaims||
        data?.limit!==30||data?.truncated!==(data.activeClaims>30)||
        !Array.isArray(data?.rows)||data.rows.length!==Math.min(30,Math.max(0,data.activeClaims-offset))||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
          !UUID_RE.test(String(x.orderId||""))||
          !/^[0-9]{4}-(0[1-9]|1[0-2])-01$/.test(String(x.claimMonth||""))||
          !/^[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}$/.test(String(x.paidOn||""))||
          x.claimMonth!==x.paidOn.slice(0,7)+"-01"||
          !Number.isSafeInteger(x.reportedAmountCents)||x.reportedAmountCents<0||
          !states.includes(x.reviewState)||
          !Number.isFinite(Date.parse(String(x.followupDueAt||"")))||
          typeof x.overdue!=="boolean"||
          typeof x.criticalReversalObserved!=="boolean"||
          !Number.isSafeInteger(x.priority)||x.priority<0||x.priority>2||
          x.priority!==(x.criticalReversalObserved?0:x.overdue?1:2))||
        data.rows.some((x:any,i:number)=>i>0&&(
          data.rows[i-1].priority>x.priority||
          (data.rows[i-1].priority===x.priority&&
            Date.parse(data.rows[i-1].followupDueAt)>Date.parse(x.followupDueAt)))))
        throw new DomainError("PAYOUT_GLOBAL_PAGE_HISTORY_INVALID","Página global não validada.",503);
      return json(data,200,origin);
    }
    // V1.340 — unresolved cases across all months, never changes payments.
    if(action==="owner-payout-global-followup-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acompanhamento financeiro restrito.",403);
      const {data,error}=await admin.rpc("admin_owner_payout_global_followup_v1_340",{
        p_actor:user.id
      });
      if(error)throw error;
      const keys=["activeClaims","activeOlderMonths","overdueClaims",
        "criticalReversalClaims","unreviewedClaims","awaitingEvidenceClaims","distinctMonths"];
      const states=["not_started","in_review","awaiting_evidence","reviewed_no_bank_proof"];
      if(data?.source!=="admin_payout_global_followup_v1_340"||
        data?.scope!=="all_months"||data?.timezone!=="America/Sao_Paulo"||
        data?.readOnly!==true||data?.administrativeOnly!==true||
        data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
        data?.moneyMoved!==false||
        data?.duePolicy!=="internal_guidance_not_external_SLA"||
        keys.some(k=>!Number.isSafeInteger(data?.[k])||data[k]<0)||
        data.activeOlderMonths>data.activeClaims||
        data.overdueClaims>data.activeClaims||
        data.criticalReversalClaims>data.activeClaims||
        data.unreviewedClaims+data.awaitingEvidenceClaims>data.activeClaims||
        data.distinctMonths>data.activeClaims||
        data?.limit!==30||data?.truncated!==(data.activeClaims>30)||
        !Array.isArray(data?.rows)||data.rows.length!==Math.min(30,data.activeClaims)||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
          !UUID_RE.test(String(x.orderId||""))||
          !/^[0-9]{4}-(0[1-9]|1[0-2])-01$/.test(String(x.claimMonth||""))||
          !/^[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}$/.test(String(x.paidOn||""))||
          x.claimMonth!==x.paidOn.slice(0,7)+"-01"||
          !Number.isSafeInteger(x.reportedAmountCents)||x.reportedAmountCents<0||
          !states.includes(x.reviewState)||
          !Number.isFinite(Date.parse(String(x.followupDueAt||"")))||
          typeof x.overdue!=="boolean"||
          typeof x.criticalReversalObserved!=="boolean"||
          !Number.isSafeInteger(x.priority)||x.priority<0||x.priority>2||
          x.priority!==(x.criticalReversalObserved?0:x.overdue?1:2))||
        data.rows.some((x:any,i:number)=>i>0&&(
          data.rows[i-1].priority>x.priority||
          (data.rows[i-1].priority===x.priority&&
            Date.parse(data.rows[i-1].followupDueAt)>Date.parse(x.followupDueAt)))))
        throw new DomainError("PAYOUT_GLOBAL_HISTORY_INVALID","Visão geral não validada.",503);
      return json(data,200,origin);
    }
    // V1.338 — read-only follow-up priority across the full payout month.
    if(action==="owner-payout-followup-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Acompanhamento financeiro restrito.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("PAYOUT_FOLLOWUP_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_followup_read_v1_338",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const fields=["totalClaims","voidedClaims","closedAdministrativeClaims",
        "activeClaims","unreviewedClaims","awaitingEvidenceClaims",
        "inReviewClaims","noBankProofClaims","overdueClaims",
        "criticalReversalClaims"];
      const states=["not_started","in_review","awaiting_evidence",
        "reviewed_no_bank_proof"];
      if(data?.source!=="admin_payout_followup_queue_v1_338"||
         data?.timezone!=="America/Sao_Paulo"||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         data?.readOnly!==true||data?.administrativeOnly!==true||
         data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
         data?.moneyMoved!==false||
         data?.duePolicy!=="internal_guidance_not_external_SLA"||
         data?.firstReviewHours!==24||data?.inReviewHours!==48||
         data?.awaitingEvidenceHours!==72||data?.noBankProofRecheckHours!==168||
         fields.some(k=>!Number.isSafeInteger(data?.[k])||data[k]<0)||
         data.totalClaims!==data.voidedClaims+data.closedAdministrativeClaims+data.activeClaims||
         data.activeClaims!==data.unreviewedClaims+data.awaitingEvidenceClaims+
           data.inReviewClaims+data.noBankProofClaims||
         data.overdueClaims>data.activeClaims||
         data.criticalReversalClaims>data.activeClaims||
         data?.limit!==30||data?.truncated!==(data.activeClaims>30)||
         !Array.isArray(data?.rows)||data.rows.length>30||
         data.rows.length!==Math.min(30,data.activeClaims)||
         data.rows.some((x:any)=>!x||
           !UUID_RE.test(String(x.claimId||""))||
           !UUID_RE.test(String(x.orderId||""))||
           !Number.isSafeInteger(x.reportedAmountCents)||x.reportedAmountCents<0||
           !Number.isFinite(Date.parse(String(x.reportedAt||"")))||
           !Number.isFinite(Date.parse(String(x.followupDueAt||"")))||
           !states.includes(x.reviewState)||
           !(x.lastReviewAt===null||
             Number.isFinite(Date.parse(String(x.lastReviewAt||""))))||
           (x.reviewState==="not_started")!==(x.lastReviewAt===null)||
           typeof x.overdue!=="boolean"||
           typeof x.criticalReversalObserved!=="boolean"||
           !Number.isSafeInteger(x.priority)||x.priority<0||x.priority>2||
           x.priority!==(x.criticalReversalObserved?0:x.overdue?1:2))||
         data.rows.some((x:any,i:number)=>i>0&&(
           data.rows[i-1].priority>x.priority||
           (data.rows[i-1].priority===x.priority&&
             Date.parse(data.rows[i-1].followupDueAt)>Date.parse(x.followupDueAt)))))
        throw new DomainError("PAYOUT_FOLLOWUP_HISTORY_INVALID",
          "Fila de acompanhamento não validada.",503);
      return json(data,200,origin);
    }
    // V1.344 — closed/voided reversal exceptions remain visible historically.
    if(action==="owner-payout-archived-critical-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Arquivo financeiro restrito.",403);
      const offset=body.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0||offset>999990||offset%30!==0)
        throw new DomainError("ARCHIVED_PAYOUT_PAGE_INVALID","Página inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_archived_critical_v1_344",{
        p_actor:user.id,p_offset:offset
      });
      if(error)throw error;
      if(data?.source!=="admin_payout_archived_critical_v1_344"||
         data?.scope!=="historical_exceptions_all_months"||
         data?.readOnly!==true||data?.administrativeOnly!==true||
         data?.bankSettlementVerified!==false||data?.recipientVerified!==false||
         data?.moneyMoved!==false||data?.providerObservationIsBankProof!==false||
         !["totalClaims","closedUnvoidedClaims","voidedClaims","reportedAmountCents"]
          .every(k=>Number.isSafeInteger(data?.[k])&&data[k]>=0)||
         data.totalClaims!==data.closedUnvoidedClaims+data.voidedClaims||
         data?.observationChronologyV1345!==true||
         !Number.isSafeInteger(data?.firstSuccessObservedBeforeOrAtReversalClaims)||
         !Number.isSafeInteger(data?.firstSuccessObservedAfterReversalClaims)||
         data.firstSuccessObservedBeforeOrAtReversalClaims<0||
         data.firstSuccessObservedAfterReversalClaims<0||
         data.totalClaims!==(data.firstSuccessObservedBeforeOrAtReversalClaims+
           data.firstSuccessObservedAfterReversalClaims)||
         data.limit!==30||data.pageLimit!==30||data.pageOffset!==offset||
         data.hasPrevious!==(offset>0)||
         data.hasMore!==(offset+30<data.totalClaims)||
         !Array.isArray(data.rows)||
         data.rows.length!==Math.min(30,Math.max(0,data.totalClaims-offset))||
         data.rows.some((r:any)=>!r||
           !UUID_RE.test(String(r.claimId||""))||
           !UUID_RE.test(String(r.orderId||""))||
           !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(String(r.claimMonth||""))||
           !/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(String(r.paidOn||""))||
           r.claimMonth!==r.paidOn.slice(0,7)+"-01"||
           !Number.isSafeInteger(r.reportedAmountCents)||r.reportedAmountCents<0||
           !Number.isFinite(Date.parse(String(r.reportedAt||"")))||
           !Number.isFinite(Date.parse(String(r.rewardReversedAt||"")))||
           !Number.isFinite(Date.parse(String(r.firstProviderSuccessObservedAt||"")))||
           typeof r.successObservedBeforeOrAtReversal!=="boolean"||
           r.successObservedBeforeOrAtReversal!==(
             Date.parse(r.firstProviderSuccessObservedAt)<=
             Date.parse(r.rewardReversedAt))||
           !(r.lastReviewAt===null||Number.isFinite(Date.parse(String(r.lastReviewAt||""))))||
           typeof r.voided!=="boolean"||
           r.historicalProviderSuccessObserved!==true||
           !["voided","closed_administrative"].includes(r.archiveReason)||
           (r.archiveReason==="voided")!==r.voided||
           !["not_started","in_review","awaiting_evidence",
             "reviewed_no_bank_proof","closed_administrative"].includes(r.reviewState)||
           (!r.voided&&r.reviewState!=="closed_administrative"))||
         data.rows.some((r:any,i:number)=>i>0&&(
           (data.rows[i-1].voided===true&&r.voided===false)||
           (data.rows[i-1].voided===r.voided&&
            Date.parse(data.rows[i-1].rewardReversedAt)<
            Date.parse(r.rewardReversedAt)))))
        throw new DomainError("ARCHIVED_PAYOUT_HISTORY_INVALID",
          "Exceções financeiras não validadas.",503);
      return json(data,200,origin);
    }
    // V1.337 — administrative journal only; never signifies a bank transfer.
    if(action==="owner-payout-review-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Histórico restrito à gestão financeira.",403);
      const claimId=String(body.claimId||"");
      if(!UUID_RE.test(claimId))
        throw new DomainError("PAYOUT_REVIEW_CLAIM_INVALID","Declaração inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_review_read_v1_337",{
        p_actor:user.id,p_claim:claimId
      });
      if(error)throw error;
      const states=["not_started","in_review","awaiting_evidence",
        "reviewed_no_bank_proof","closed_administrative"];
      if(data?.source!=="admin_payout_review_history_v1_337"||
        data?.claimId!==claimId||data?.readOnly!==true||
        data?.administrativeOnly!==true||data?.bankSettlementVerified!==false||
        data?.recipientVerified!==false||data?.moneyMoved!==false||
        !states.includes(data?.currentAdministrativeState)||
        !Number.isSafeInteger(data?.totalEvents)||data.totalEvents<0||
        data?.limit!==100||data?.truncated!==(data.totalEvents>100)||
        !Array.isArray(data?.events)||data.events.length>100||
        data.events.length>data.totalEvents||
        data.events.some((e:any)=>!e||!/^[1-9][0-9]*$/.test(String(e.eventId||""))||
          !UUID_RE.test(String(e.actorId||""))||
          !states.slice(1).includes(e.reviewState)||
          typeof e.justification!=="string"||
          e.justification.trim().length<20||e.justification.length>1000||
          !Number.isFinite(Date.parse(String(e.recordedAt||""))))||
        data.events.some((e:any,i:number)=>i>0&&
          BigInt(data.events[i-1].eventId)<=BigInt(e.eventId))||
        ((data.totalEvents===0)!==(data.currentAdministrativeState==="not_started"))||
        (data.events.length>0&&data.events[0].reviewState!==data.currentAdministrativeState))
        throw new DomainError("PAYOUT_REVIEW_HISTORY_INVALID","Histórico administrativo não validado.",503);
      return json(data,200,origin);
    }
    if(action==="owner-payout-review-record"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Registro reservado ao administrador principal.",403);
      const claimId=String(body.claimId||"");
      const requestId=String(body.requestId||"");
      const reviewState=String(body.reviewState||"");
      const justification=String(body.justification??"").trim();
      const states=["in_review","awaiting_evidence","reviewed_no_bank_proof",
        "closed_administrative"];
      if(!UUID_RE.test(claimId)||!UUID_RE.test(requestId)||
         !states.includes(reviewState)||justification.length<20||justification.length>1000)
        throw new DomainError("PAYOUT_REVIEW_INPUT_INVALID","Informe situação e justificativa de 20 a 1000 caracteres.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_review_record_v1_337",{
        p_actor:user.id,p_claim:claimId,p_request:requestId,
        p_state:reviewState,p_justification:justification
      });
      if(error)throw error;
      if(data?.source!=="admin_payout_review_record_v1_337"||
         data?.claimId!==claimId||data?.requestId!==requestId||
         data?.reviewState!==reviewState||data?.justification!==justification||
         !/^[1-9][0-9]*$/.test(String(data?.eventId||""))||
         !Number.isFinite(Date.parse(String(data?.recordedAt||"")))||
         data?.administrativeOnly!==true||data?.moneyMoved!==false||
         data?.bankSettlementVerified!==false||data?.recipientVerified!==false)
        throw new DomainError("PAYOUT_REVIEW_RECORD_INVALID","Registro administrativo não validado.",503);
      return json(data,200,origin);
    }
    // V1.264 — owner-authenticated private proof upload, byte-checked on server.
    if(action==="owner-benefit-proof-prepare"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Envio restrito ao administrador principal.",403);
      const claim=String(body.claimId??""),mime=String(body.mimeType??""),size=body.sizeBytes;
      const types:Record<string,string>={"application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"};
      if(!UUID_RE.test(claim)||!types[mime]||!Number.isSafeInteger(size)||
         size<64||size>3145728)
        throw new DomainError("PAYOUT_PROOF_INVALID","Use PDF, PNG ou JPEG de até 3 MB.",400);
      const {data:elig,error:eligErr}=await admin.rpc(
        "admin_owner_payout_proof_eligible_v1_264",{p_actor:user.id,p_claim:claim});
      if(eligErr)throw eligErr;
      if(elig?.source!=="admin_owner_payout_proof_eligible_v1_264"||
         elig.eligible!==true||elig.alreadyAttached!==false||
         elig.bankVerified!==false||elig.cashMoved!==false||
         (elig.expectedHash!==null&&!/^[0-9a-f]{64}$/.test(String(elig.expectedHash))))
        throw new DomainError("PAYOUT_PROOF_NOT_ELIGIBLE","Declaração indisponível para anexo.",409);
      const path=claim+"/"+crypto.randomUUID()+"."+types[mime];
      const {data:token,error:signError}=await admin.storage
        .from("tamao-owner-referral-payout-proofs-v1-264")
        .createSignedUploadUrl(path,{upsert:false});
      if(signError||typeof token?.token!=="string"||token.path!==path)
        throw new DomainError("PAYOUT_PROOF_SIGN_FAILED","Não foi possível preparar envio privado.",503);
      return json({source:"admin_owner_payout_proof_prepare_v1_264",
        bucket:"tamao-owner-referral-payout-proofs-v1-264",
        path,token:token.token,mimeType:mime,maxBytes:3145728,
        expectedHash:elig.expectedHash,privateBucket:true,bankVerified:false},200,origin);
    }
    if(action==="owner-benefit-proof-finalize"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Vínculo restrito ao administrador principal.",403);
      const claim=String(body.claimId??""),path=String(body.path??"");
      const mime=String(body.mimeType??""),sha=String(body.sha256??"");
      const types:Record<string,string>={"application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"};
      if(!UUID_RE.test(claim)||!types[mime]||
        !new RegExp("^"+claim+"/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\."+types[mime]+"$","i").test(path)||
        !/^[0-9a-f]{64}$/.test(sha))
        throw new DomainError("PAYOUT_PROOF_FINALIZE_INVALID","Dados do arquivo inválidos.",400);
      const {data:elig,error:eligError}=await admin.rpc(
        "admin_owner_payout_proof_eligible_v1_264",{p_actor:user.id,p_claim:claim});
      if(eligError)throw eligError;
      if(elig?.source!=="admin_owner_payout_proof_eligible_v1_264"||
         elig.bankVerified!==false||elig.cashMoved!==false||
         (elig.eligible!==true&&elig.alreadyAttached!==true)||
         (elig.expectedHash!==null&&elig.expectedHash!==sha))
        throw new DomainError("PAYOUT_PROOF_NOT_ELIGIBLE","Declaração não elegível.",409);
      const {data:blob,error:downError}=await admin.storage
        .from("tamao-owner-referral-payout-proofs-v1-264").download(path);
      if(downError||!blob)
        throw new DomainError("PAYOUT_PROOF_MISSING","Comprovante não encontrado.",409);
      const bytes=new Uint8Array(await blob.arrayBuffer());
      if(bytes.length<64||bytes.length>3145728)
        throw new DomainError("PAYOUT_PROOF_SIZE","Arquivo fora do limite.",400);
      const validMime=
        (mime==="application/pdf"&&[37,80,68,70,45].every((v,i)=>bytes[i]===v))||
        (mime==="image/png"&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))||
        (mime==="image/jpeg"&&[255,216,255].every((v,i)=>bytes[i]===v));
      if(!validMime)throw new DomainError("PAYOUT_PROOF_TYPE","Formato incompatível.",400);
      const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)))
        .map(x=>x.toString(16).padStart(2,"0")).join("");
      if(actual!==sha)
        throw new DomainError("PAYOUT_PROOF_HASH","Arquivo diferente do escolhido.",409);
      const {data:attached,error:attachErr}=await admin.rpc(
        "admin_owner_payout_proof_attach_v1_264",{
          p_actor:user.id,p_claim:claim,p_path:path,p_mime:mime,
          p_size:bytes.length,p_sha:actual});
      if(attachErr)throw attachErr;
      if(attached?.source!=="admin_owner_payout_proof_attach_v1_264"||
        attached.attached!==true||typeof attached.replayed!=="boolean"||
        attached.bankVerified!==false||attached.cashMoved!==false)
        throw new DomainError("PAYOUT_PROOF_ATTACH_UNVERIFIED","Vínculo não confirmado.",503);
      return json(attached,200,origin);
    }
    if(action==="owner-benefit-proofs-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Documentos restritos.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("PAYOUT_PROOF_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_payout_proofs_read_v1_264",{
        p_actor:user.id,p_month:month||null});
      if(error)throw error;
      if(data?.source!=="admin_owner_payout_proofs_read_v1_264"||
         data?.timezone!=="America/Sao_Paulo"||data.privateBucket!==true||
         data.readOnly!==true||data.verifiedBytesAtUpload!==true||
         data.bankVerified!==false||data.providerConfirmed!==false||
         data.paidBenefitsCents!==null||data.transferExecuted!==false||
         !/^\d{4}-\d{2}-01$/.test(String(data.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.totalClaims)||data.totalClaims<0||
         !Number.isSafeInteger(data.withProof)||data.withProof<0||
         !Number.isSafeInteger(data.withoutProof)||data.withoutProof<0||
         data.totalClaims!==data.withProof+data.withoutProof||
         data.limit!==30||data.truncated!==(data.totalClaims>30)||
         !Array.isArray(data.rows)||data.rows.length>30||
         data.rows.length>data.totalClaims||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
           typeof x.attached!=="boolean"||typeof x.voided!=="boolean"||
           (x.attached&&(
             !["application/pdf","image/png","image/jpeg"].includes(x.mimeType)||
             !Number.isSafeInteger(x.sizeBytes)||x.sizeBytes<64||x.sizeBytes>3145728||
             !/^[0-9a-f]{64}$/.test(String(x.sha256||""))||
             !Number.isFinite(Date.parse(String(x.uploadedAt||"")))))||
           (!x.attached&&(x.mimeType!==null||x.sizeBytes!==null||
              x.sha256!==null||x.uploadedAt!==null))))
        throw new DomainError("PAYOUT_PROOFS_READ_UNVERIFIED","Documentos não validados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-benefit-proof-verify"||action==="owner-benefit-proof-view"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Documento restrito.",403);
      const claim=String(body.claimId??"");
      if(!UUID_RE.test(claim))
        throw new DomainError("PAYOUT_PROOF_INVALID_CLAIM","Identificador inválido.",400);
      const {data:proof,error:proofErr}=await admin.rpc(
        "admin_owner_payout_proof_path_v1_264",{p_actor:user.id,p_claim:claim});
      if(proofErr)throw proofErr;
      const mime=String(proof?.mimeType||""),path=String(proof?.objectPath||"");
      const types:Record<string,string>={"application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"};
      if(proof?.source!=="admin_owner_payout_proof_path_v1_264"||
         proof.claimId!==claim||!types[mime]||
         !new RegExp("^"+claim+"/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\."+types[mime]+"$","i").test(path)||
         !Number.isSafeInteger(proof.sizeBytes)||proof.sizeBytes<64||proof.sizeBytes>3145728||
         !/^[0-9a-f]{64}$/.test(String(proof.sha256||""))||
         proof.bankVerified!==false)
        throw new DomainError("PAYOUT_PROOF_PATH_UNVERIFIED","Metadados inválidos.",503);
      const {data:blob,error:downloadErr}=await admin.storage
        .from("tamao-owner-referral-payout-proofs-v1-264").download(path);
      if(downloadErr||!blob)throw new DomainError("PAYOUT_PROOF_FILE_MISSING","Arquivo não encontrado.",409);
      const bytes=new Uint8Array(await blob.arrayBuffer());
      const magic=(mime==="application/pdf"&&[37,80,68,70,45].every((v,i)=>bytes[i]===v))||
        (mime==="image/png"&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))||
        (mime==="image/jpeg"&&[255,216,255].every((v,i)=>bytes[i]===v));
      const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)))
        .map(x=>x.toString(16).padStart(2,"0")).join("");
      if(bytes.length!==proof.sizeBytes||!magic||actual!==proof.sha256)
        throw new DomainError("PAYOUT_PROOF_INTEGRITY_MISMATCH",
          "Integridade do documento divergente.",409);
      if(action==="owner-benefit-proof-verify")
        return json({source:"admin_owner_payout_proof_verify_v1_264",
          claimId:claim,integrityVerified:true,bankVerified:false,
          providerConfirmed:false,transferExecuted:false},200,origin);
      const {data:signed,error:signErr}=await admin.storage
        .from("tamao-owner-referral-payout-proofs-v1-264")
        .createSignedUrl(path,60,{download:true});
      if(signErr||typeof signed?.signedUrl!=="string"||
         !signed.signedUrl.startsWith(SUPABASE_URL+"/storage/v1/object/sign/"))
        throw new DomainError("PAYOUT_PROOF_VIEW_FAILED","Não foi possível abrir documento.",503);
      return json({source:"admin_owner_payout_proof_view_v1_264",
        url:signed.signedUrl,expiresInSeconds:60,integrityVerified:true,
        temporaryDownload:true,bankVerified:false,providerConfirmed:false},200,origin);
    }
    // V1.263 — owner-reported external payout evidence, never bank confirmation.
    if(action==="owner-benefit-payout-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta financeira restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("PAYOUT_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_referral_payout_claims_v1_263",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const m=data?.metrics;
      const fields=["totalClaims","activeClaims","voidedClaims","reportedActiveCents",
       "reportedEligibleNowCents","reportedNowIneligibleCents","reportedVoidedCents",
       "activeWithoutProofFingerprint"];
      const providers=["pix","bank_transfer","mercado_pago","other"];
      if(data?.source!=="admin_owner_referral_payout_claims_v1_263"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.reportedByOwnerOnly!==true||data?.providerSettlementConfirmed!==false||
        data?.reportMetricMeaning!=="owner_reported_external_claims_not_bank_verified"||
        data?.externalPaidBenefitsCents!==null||data?.externalPayoutMeasured!==false||
        data?.bankSettlementVerified!==false||data?.profitMeasured!==false||
        data?.roiMeasured!==false||data?.readOnly!==true||
        data?.noTransfers!==true||data?.newBenefitsEnabled!==false||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        !m||fields.some(k=>!Number.isSafeInteger(m[k])||m[k]<0)||
        m.totalClaims!==m.activeClaims+m.voidedClaims||
        m.reportedActiveCents!==m.reportedEligibleNowCents+m.reportedNowIneligibleCents||
        m.activeWithoutProofFingerprint>m.activeClaims||
        !Number.isSafeInteger(data.totalRecords)||data.totalRecords<0||
        data.totalRecords!==m.totalClaims||data.limit!==30||
        data.truncated!==(data.totalRecords>30)||
        !Array.isArray(data.rows)||data.rows.length>30||
        data.rows.length>data.totalRecords||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.claimId||""))||
          !UUID_RE.test(String(x.orderId||""))||
          !Number.isSafeInteger(x.amountCents)||x.amountCents<1||
          !providers.includes(x.provider)||typeof x.referenceMasked!=="string"||
          !/^[A-Za-z0-9._:/-]{4}…[A-Za-z0-9._:/-]{4}$/.test(x.referenceMasked)||
          !/^\d{4}-\d{2}-\d{2}$/.test(String(x.paidOn||""))||
          x.proofFingerprintPresent!==true&&x.proofFingerprintPresent!==false||
          typeof x.voided!=="boolean"||typeof x.eligibleNow!=="boolean"))
        throw new DomainError("PAYOUT_REPORT_UNVERIFIED","Conciliação de repasses não validada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-benefit-payout-record"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Registro reservado ao administrador principal.",403);
      const provider=String(body.provider||"");
      const reference=String(body.reference||"").trim();
      const paidOn=String(body.paidOn||"");
      const proof=String(body.proofSha256||"").toLowerCase().trim();
      const amount=body.amountCents;
      if(!UUID_RE.test(String(body.orderId||""))||
        !Number.isSafeInteger(amount)||amount<1||amount>100000000||
        !["pix","bank_transfer","mercado_pago","other"].includes(provider)||
        !/^[A-Za-z0-9][A-Za-z0-9._:/-]{7,119}$/.test(reference)||
        !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)||
        (proof!==""&&!/^[0-9a-f]{64}$/.test(proof)))
        throw new DomainError("PAYOUT_CLAIM_INVALID","Confira pedido, valor e evidência.",400);
      const {data,error}=await admin.rpc("admin_owner_referral_payout_record_v1_263",{
        p_actor:user.id,p_order_id:body.orderId,p_amount_cents:amount,
        p_provider:provider,p_reference:reference,p_paid_on:paidOn,
        p_proof_sha256:proof||null
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_referral_payout_claim_v1_263"||
        !UUID_RE.test(String(data?.claimId||""))||
        typeof data.alreadyRecorded!=="boolean"||
        data.bankVerified!==false||data.transferExecuted!==false)
        throw new DomainError("PAYOUT_CLAIM_UNVERIFIED","Registro não validado.",503);
      return json(data,200,origin);
    }
    if(action==="owner-benefit-payout-void"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Retificação reservada ao administrador principal.",403);
      const reason=String(body.reason||"").trim();
      if(!UUID_RE.test(String(body.claimId||""))||reason.length<12||reason.length>300)
        throw new DomainError("PAYOUT_VOID_INVALID","Informe uma justificativa de 12 a 300 caracteres.",400);
      const {data,error}=await admin.rpc("admin_owner_referral_payout_void_v1_263",{
        p_actor:user.id,p_claim_id:body.claimId,p_reason:reason
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_referral_payout_void_v1_263"||
        !UUID_RE.test(String(data.claimId||""))||data.claimId!==body.claimId||
        typeof data.alreadyVoided!=="boolean"||data.transferExecuted!==false)
        throw new DomainError("PAYOUT_VOID_UNVERIFIED","Retificação não validada.",503);
      return json(data,200,origin);
    }
    // V1.262 — referral grant lifecycle, not an external commission payout.
    if(action==="owner-referral-lifecycle"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Conciliação de indicações restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("REFERRAL_TRACE_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_referral_lifecycle_v1_262",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const nonneg=(x:any,fields:string[])=>x&&fields.every(
        k=>Number.isSafeInteger(x[k])&&x[k]>=0);
      const co=data?.cohort,flow=data?.walletEventFlows;
      const states=["grantOrders","issuedCents","verifiedLifecycleCents",
        "unverifiedLifecycleCents","verifiedOrders","unverifiedOrders",
        "pendingCents","availableCents","verifiedAvailableCents",
        "reversedBeforeMaturityCents","reversedAfterMaturityCents",
        "pendingOrders","availableOrders","reversedBeforeMaturityOrders",
        "reversedAfterMaturityOrders"];
      const events=["totalEvents","pendingCreatedCents","pendingReleasedCents",
        "availableCreatedCents","availableReversedCents","eventsWithoutValidGrant"];
      const campaigns=["customer_cashback","customer_referral",
        "merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_referral_lifecycle_v1_262"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.issuerOrderTraceAvailable!==true||
        data?.pendingReleaseIsAmbiguousWithoutGrantState!==true||
        data?.cohortStagesCurrentNotHistorical!==true||
        data?.walletFlowsAreCashPayments!==false||
        data?.externalPaidReferralCents!==null||data?.externalPayoutMeasured!==false||
        data?.campaignAttributionIsCausal!==false||data?.bankSettlementVerified!==false||
        data?.profitMeasured!==false||data?.roiMeasured!==false||
        data?.readOnly!==true||data?.noTransfers!==true||data?.newBenefitsEnabled!==false||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        !nonneg(co,states)||!nonneg(flow,events)||
        co.issuedCents!==co.verifiedLifecycleCents+co.unverifiedLifecycleCents||
        co.grantOrders!==co.verifiedOrders+co.unverifiedOrders||
        co.issuedCents!==co.pendingCents+co.availableCents+
          co.reversedBeforeMaturityCents+co.reversedAfterMaturityCents||
        co.grantOrders!==co.pendingOrders+co.availableOrders+
          co.reversedBeforeMaturityOrders+co.reversedAfterMaturityOrders||
        co.verifiedAvailableCents>co.availableCents||
        flow.eventsWithoutValidGrant>flow.totalEvents||
        !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
        data.limit!==50||data.truncated!==(data.totalCampaigns>50)||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.length>data.totalCampaigns||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.allocationId||""))||
          typeof x.campaignTag!=="string"||
          !campaigns.some(k=>x.campaignTag.startsWith(
            "tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
          typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
          !nonneg(x,["referralGrantOrders","referralIssuedCents",
            "referralPendingCents","referralAvailableCents","referralReversedCents"])||
          x.referralIssuedCents!==x.referralPendingCents+
            x.referralAvailableCents+x.referralReversedCents))
        throw new DomainError("REFERRAL_TRACE_UNVERIFIED",
          "Conciliação de indicações não validada.",503);
      return json(data,200,origin);
    }
    // V1.261 — private, forward-only source-lot attribution summary.
    if(action==="owner-cashback-source-lots"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Origem de créditos restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("SOURCE_LOTS_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_cashback_source_lots_v1_261",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const nonneg=(x:any,fields:string[])=>x&&fields.every(
        k=>Number.isSafeInteger(x[k])&&x[k]>=0);
      const ev=data?.events,issuance=data?.issuance,use=data?.settledUse;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_cashback_source_lots_v1_261"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.captureMode!=="forward_only_after_wallet_insert"||
        data?.lotAllocationMethod!=="fifo_bookkeeping_convention"||
        data?.walletIsAuthoritative!==true||data?.legacyBackfillPerformed!==false||
        data?.readOnly!==true||data?.noTransfers!==true||data?.newBenefitsEnabled!==false||
        data?.externalPaidBenefitsCents!==null||data?.externalPayoutMeasured!==false||
        data?.bankSettlementVerified!==false||data?.profitMeasured!==false||
        data?.roiMeasured!==false||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        !nonneg(ev,["walletEntries","capturedEntries","untrackedEntries",
          "partialEntries","matchedCents","unmatchedCents"])||
        ev.walletEntries!==ev.capturedEntries+ev.untrackedEntries||
        ev.partialEntries>ev.capturedEntries||
        !nonneg(issuance,["newLots","issuedCents","remainingCents",
          "seedIssuedCents","earnedIssuedCents"])||
        issuance.issuedCents!==issuance.seedIssuedCents+issuance.earnedIssuedCents||
        issuance.remainingCents>issuance.issuedCents||
        !nonneg(use,["settledAssignedCents","settledPartiallyAssignedCents",
          "settledUnassignedCents","fullyAssignedOrders","partiallyAssignedOrders"])||
        !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
        data.limit!==50||data.truncated!==(data.totalCampaigns>50)||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.length>data.totalCampaigns||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.allocationId||""))||
          typeof x.campaignTag!=="string"||
          !keys.some(k=>x.campaignTag.startsWith(
            "tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
          typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
          !nonneg(x,["earnedIssuedCents","earnedRemainingCents"])||
          x.earnedRemainingCents>x.earnedIssuedCents))
        throw new DomainError("SOURCE_LOTS_UNVERIFIED","Origem de créditos não validada.",503);
      return json(data,200,origin);
    }
    // V1.260 — source-of-truth reconciliation of wallet events vs rewards/orders.
    if(action==="owner-wallet-reconciliation"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Conciliação de recompensas restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("WALLET_RECON_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_wallet_reconciliation_v1_260",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const grant=data?.grantCohort,use=data?.settledUse,flows=data?.walletEventFlows;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      const nonnegative=(x:any,fields:string[])=>x&&fields.every(k=>Number.isSafeInteger(x[k])&&x[k]>=0);
      const grantKeys=["grantOrders","cashbackExpectedCents","cashbackMatchedCents",
        "cashbackUnmatchedCents","referralExpectedCents","referralMatchedCents",
        "referralUnmatchedCents","cashbackMismatchOrders","referralMismatchOrders"];
      const useKeys=["settledOrdersWithCashback","reservedInSettledOrdersCents",
        "verifiedUseCents","unverifiedUseCents","verifiedOrders","unverifiedOrders"];
      const flowKeys=["seedIssuedCents","cashbackEarnedEntriesCents",
        "cashbackReservedEntriesCents","cashbackReleasedEntriesCents",
        "cashbackReversedEntriesCents","referralPendingEntriesCents",
        "referralPendingReleasedEntriesCents","referralAvailableEntriesCents",
        "referralReversedEntriesCents"];
      if(data?.source!=="admin_owner_wallet_reconciliation_v1_260"||
         data?.timezone!=="America/Sao_Paulo"||data?.readOnly!==true||
         data?.noTransfers!==true||data?.newBenefitsEnabled!==false||
         data?.spentCreditLotAttribution!=="unavailable_fungible_wallet"||
         data?.settledOrderMatchBasis!=="wallet_reservation_and_unreversed_settlement"||
         data?.walletFlowsAreCashPayments!==false||
         data?.externalPaidBenefitsCents!==null||data?.externalPayoutMeasured!==false||
         data?.campaignAttributionIsCausal!==false||data?.bankSettlementVerified!==false||
         data?.profitMeasured!==false||data?.roiMeasured!==false||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
         data.limit!==50||data.truncated!==(data.totalCampaigns>50)||
         !Array.isArray(data.rows)||data.rows.length>50||data.rows.length>data.totalCampaigns||
         !nonnegative(grant,grantKeys)||!nonnegative(use,useKeys)||
         !nonnegative(flows,flowKeys)||
         grant.cashbackExpectedCents!==grant.cashbackMatchedCents+grant.cashbackUnmatchedCents||
         grant.referralExpectedCents!==grant.referralMatchedCents+grant.referralUnmatchedCents||
         grant.cashbackMismatchOrders>grant.grantOrders||
         grant.referralMismatchOrders>grant.grantOrders||
         use.reservedInSettledOrdersCents!==use.verifiedUseCents+use.unverifiedUseCents||
         use.settledOrdersWithCashback!==use.verifiedOrders+use.unverifiedOrders||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.allocationId||""))||
           typeof x.campaignTag!=="string"||!keys.some(k=>x.campaignTag.startsWith(
             "tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
           typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
           !nonnegative(x,["tracedGrantOrders","matchedCashbackIssueCents",
             "unmatchedCashbackIssueCents","matchedReferralIssueCents",
             "unmatchedReferralIssueCents","mismatchOrders"])||
           x.mismatchOrders>x.tracedGrantOrders))
        throw new DomainError("WALLET_RECON_UNVERIFIED",
          "Conciliação de carteira não validada.",503);
      return json(data,200,origin);
    }
    // V1.259 — read-only issued reward cohort and independently measured usage.
    if(action==="owner-campaign-benefit-costs"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Custos de benefícios restritos.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("BENEFIT_COSTS_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_benefit_costs_v1_259",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const cents=["cashbackGrantedCents","cashbackReversedCents","cashbackNetGrantedCents",
        "referralGrantedCents","referralReversedCents","referralNetGrantedCents",
        "cashbackUsedInSettledOrdersCents","referralMovedToAvailableCents",
        "referralAvailableReversedCents"];
      const moneyValid=(x:any)=>cents.every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)&&
        x.cashbackGrantedCents===x.cashbackReversedCents+x.cashbackNetGrantedCents&&
        x.referralGrantedCents===x.referralReversedCents+x.referralNetGrantedCents;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_benefit_costs_v1_259"||
         data?.readOnly!==true||data?.noTransfers!==true||
         data?.newBenefitsEnabled!==false||data?.timezone!=="America/Sao_Paulo"||
         data?.metricMeaning!=="grant_cohort_vs_settlement_activity_non_causal"||
         data?.benefitsUsedAreIssuanceCohort!==false||
         data?.campaignAttributionIsCausal!==false||data?.externalPayoutMeasured!==false||
         data?.externalPaidBenefitsCents!==null||data?.merchantReferralPaidCents!==null||
         data?.clubeCouponPaidCents!==null||data?.bankSettlementVerified!==false||
         data?.profitMeasured!==false||data?.roiMeasured!==false||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
         data.limit!==50||data.truncated!==(data.totalCampaigns>50)||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.length>data.totalCampaigns||!moneyValid(data)||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.allocationId||""))||
           !keys.includes(x.benefitKey)||
           typeof x.campaignTag!=="string"||
           !x.campaignTag.startsWith("tam-"+x.benefitKey+"-"+
             data.month.slice(0,4)+data.month.slice(5,7)+"-")||
           typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
           !Number.isSafeInteger(x.plannedIncentiveBudgetCents)||
           x.plannedIncentiveBudgetCents<0||
           !Number.isSafeInteger(x.attributedGrantOrders)||x.attributedGrantOrders<0||
           !["cashbackGrantedCents","cashbackReversedCents","cashbackNetGrantedCents",
             "referralGrantedCents","referralReversedCents","referralNetGrantedCents"]
             .every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
           x.cashbackGrantedCents!==x.cashbackNetGrantedCents+x.cashbackReversedCents||
           x.referralGrantedCents!==x.referralNetGrantedCents+x.referralReversedCents))
        throw new DomainError("BENEFIT_COSTS_UNVERIFIED",
          "Valores de benefícios não verificados.",503);
      return json(data,200,origin);
    }
    // V1.257: conservative financial evidence bridge, not net profit or ROI.
    if(action==="owner-campaign-financial-summary"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta financeira restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("CAMPAIGN_BRIDGE_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_financial_bridge_v1_257",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const benefits=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_financial_bridge_v1_257"||
         data?.readOnly!==true||data?.noTransfers!==true||
         data?.newBenefitsEnabled!==false||data?.cashAvailableCents!==0||
         data?.bankSettlementVerified!==false||data?.profitMeasured!==false||
         data?.roiMeasured!==false||data?.revenueAttributionIsCausal!==false||
         data?.comparisonMeaning!=="partial_difference_not_profit_not_roi"||
         data?.expenseSource!=="v1_255_owner_attested_with_v1_256_optional_document"||
         !Array.isArray(data.receiptSources)||
         data.receiptSources.length!==2||
         data.receiptSources[0]!=="v1_253_single_order_psp"||
         data.receiptSources[1]!=="v1_254_batch_order_psp"||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
         data.limit!==50||data.truncated!==(data.totalCampaigns>50)||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.length>data.totalCampaigns||
         data.rows.some((x:any)=>!x||
           !UUID_RE.test(String(x.allocationId||""))||
           !benefits.some(k=>typeof x.campaignTag==="string"&&
             x.campaignTag.startsWith("tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
           typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
           !["plannedIncentiveBudgetCents","soloProviderFeeCents","batchProviderFeeCents",
             "providerFeeEvidenceCents","providerFeeEvidenceOrders",
             "ownerReportedMarketingSpendCents","marketingSpendWithStoredReceiptCents",
             "marketingSpendWithoutStoredReceiptCents","activeExpenseCount","storedReceiptCount"]
              .every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
           x.providerFeeEvidenceCents!==x.soloProviderFeeCents+x.batchProviderFeeCents||
           x.marketingSpendWithStoredReceiptCents+
             x.marketingSpendWithoutStoredReceiptCents!==x.ownerReportedMarketingSpendCents||
           x.storedReceiptCount>x.activeExpenseCount||
           (x.partialEvidenceDifferenceCents===null?(
             x.providerFeeEvidenceCents>0&&x.ownerReportedMarketingSpendCents>0
           ):(
             !Number.isSafeInteger(x.partialEvidenceDifferenceCents)||
             x.partialEvidenceDifferenceCents!==
               x.providerFeeEvidenceCents-x.ownerReportedMarketingSpendCents||
             x.providerFeeEvidenceCents===0||x.ownerReportedMarketingSpendCents===0
           ))||
           x.profitMeasured!==false||x.roiMeasured!==false||
           x.bankSettlementVerified!==false))
        throw new DomainError("CAMPAIGN_BRIDGE_UNVERIFIED",
          "Resumo financeiro não verificado.",503);
      return json(data,200,origin);
    }
    // V1.258 — one-object-at-a-time, founder-confirmed cleanup, append-only audit.
    if(action==="owner-orphan-cleanup-candidates"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Auditoria documental restrita.",403);
      const {data,error}=await admin.rpc("admin_owner_cleanup_candidates_v1_258",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_cleanup_candidates_v1_258"||
         data?.readOnly!==true||data?.privateBucket!==true||
         data?.noObjectPaths!==true||data?.deletionPerformed!==false||
         data?.automaticDeletionEnabled!==false||data?.minAgeHours!==24||
         !Number.isSafeInteger(data.totalCandidates)||data.totalCandidates<0||
         data.limit!==20||data.truncated!==(data.totalCandidates>20)||
         !Array.isArray(data.rows)||data.rows.length>20||
         data.rows.length>data.totalCandidates||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.objectId||""))||
            !Number.isFinite(Date.parse(String(x.createdAt||"")))))
        throw new DomainError("ORPHAN_CANDIDATES_UNVERIFIED",
          "Candidatos não validados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-orphan-cleanup-delete"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal remove órfãos.",403);
      const objectId=String(body.objectId??"");
      const requestId=String(body.requestId??"");
      if(!UUID_RE.test(objectId)||!UUID_RE.test(requestId)||
        body.confirm!=="EXCLUIR"){
        throw new DomainError("ORPHAN_CLEANUP_CONFIRM_REQUIRED",
          "Confirme a exclusão individual do comprovante órfão.",400);
      }
      const {data:reserved,error:reserveError}=await admin.rpc(
        "admin_owner_cleanup_reserve_v1_258",{
          p_actor:user.id,p_object:objectId,p_request:requestId
        });
      if(reserveError)throw reserveError;
      if(reserved?.source!=="admin_owner_cleanup_reserved_v1_258"||
         reserved?.reserved!==true||typeof reserved?.replayed!=="boolean"||
         reserved?.requestId!==requestId||
         typeof reserved?.objectPath!=="string"||
         !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|png|jpg)$/.test(reserved.objectPath))
        throw new DomainError("ORPHAN_CLEANUP_RESERVATION_INVALID",
          "Reserva de limpeza inválida.",503);
      // ONLY the Storage API removes the bytes; never delete storage.objects with SQL.
      const {error:storageError}=await admin.storage
        .from("tamao-owner-campaign-receipts-v1-256")
        .remove([reserved.objectPath]);
      if(storageError){
        // A failed removal gets a permanent outcome record. The original remains.
        try{await admin.rpc("admin_owner_cleanup_finish_v1_258",{
          p_actor:user.id,p_request:requestId,p_outcome:"failed"
        });}catch{ /* The reservation remains in audit for reconciliation. */ }
        throw new DomainError("ORPHAN_CLEANUP_STORAGE_FAILED",
          "Storage não confirmou a remoção. Arquivo preservado para conferência.",503);
      }
      const {data:finished,error:finishedError}=await admin.rpc(
        "admin_owner_cleanup_finish_v1_258",{
          p_actor:user.id,p_request:requestId,p_outcome:"absent_confirmed"
        });
      if(finishedError)throw finishedError;
      if(finished?.source!=="admin_owner_cleanup_finished_v1_258"||
         finished?.outcome!=="absent_confirmed"||
         finished?.recorded!==true||typeof finished?.replayed!=="boolean")
        throw new DomainError("ORPHAN_CLEANUP_AUDIT_UNVERIFIED",
          "A remoção não foi comprovada no registro de auditoria.",503);
      return json({
        source:"admin_owner_cleanup_deleted_v1_258",
        objectAbsentConfirmed:true,oneObjectOnly:true,
        automaticDeletionEnabled:false,auditRecorded:true,
        linkedReceiptDeleted:false,objectPathsExposed:false
      },200,origin);
    }
    if(action==="owner-campaign-orphan-audit"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Auditoria de documentos restrita.",403);
      const {data,error}=await admin.rpc("admin_owner_campaign_receipt_orphans_v1_257",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_campaign_receipt_orphans_v1_257"||
         data?.readOnly!==true||data?.deletionPerformed!==false||
         data?.automaticDeletionEnabled!==false||data?.privateBucket!==true||
         data?.bankVerified!==false||data?.noObjectPaths!==true||
         data?.minAgeHours!==24||
         !["bucketObjects","linkedObjects","recentUnlinkedObjects",
           "reviewCandidatesAfter24h","unexpectedPathObjects"]
           .every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)||
         data.linkedObjects+data.recentUnlinkedObjects+
           data.reviewCandidatesAfter24h!==data.bucketObjects||
         data.unexpectedPathObjects>data.bucketObjects)
        throw new DomainError("RECEIPT_ORPHAN_AUDIT_UNVERIFIED",
          "Auditoria privada não validada.",503);
      return json(data,200,origin);
    }
    // ERP expense declarations: authenticated actor only, no PSP or money movement.
    if(["operating-expense-report","operating-expense-payments","operating-expense-event"].includes(action)){
      const role=String(adminAccess.admin_role);
      const mutate=action==="operating-expense-event";
      if(mutate?role!=="superadmin":!["superadmin","finance"].includes(role))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso restrito à controladoria.",403);
      const validDate=(v:unknown):v is string=>{
        if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
        const d=new Date(v+"T00:00:00Z");
        return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
      };
      const amount=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
      const categories=["infrastructure","software","communications","professional_services","taxes","office","bank_fees","other"];
      const methods=["pix","bank_transfer","card","cash","other"];
      const fail=()=>new DomainError("OPERATING_EXPENSE_INVALID","Revise os dados do lançamento.",400);
      const unverified=()=>new DomainError("OPERATING_EXPENSE_UNVERIFIED","O banco não confirmou a operação. Consulte novamente.",503);
      if(mutate){
        const p=body.payload;
        const requestId=String(body.requestId??"");
        if(!p||typeof p!=="object"||Array.isArray(p)||!UUID_RE.test(requestId)||
           typeof p.expenseId!=="string"||!UUID_RE.test(p.expenseId))throw fail();
        const allowed:Record<string,string[]>={
          record:["kind","expenseId","amountCents","category","competenceOn","dueOn","description"],
          payment_declared:["kind","expenseId","paymentId","amountCents","paidOn","method","proofReference"],
          payment_voided:["kind","expenseId","paymentId","reason"],
          expense_voided:["kind","expenseId","reason"]
        };
        const fields=Object.hasOwn(allowed,p.kind)?allowed[p.kind]:null;
        if(!fields||Object.keys(p).length!==fields.length||!fields.every(k=>Object.hasOwn(p,k)))throw fail();
        const textOk=(v:unknown,min:number,max:number)=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
        if(p.kind==="record"){
          if(!amount(p.amountCents)||p.amountCents<1||p.amountCents>100000000||
             !categories.includes(p.category)||!validDate(p.competenceOn)||!validDate(p.dueOn)||
             !textOk(p.description,3,240))throw fail();
        }else if(p.kind==="payment_declared"){
          if(!amount(p.amountCents)||p.amountCents<1||p.amountCents>100000000||
            !UUID_RE.test(String(p.paymentId??""))||!validDate(p.paidOn)||!methods.includes(p.method)||
            typeof p.proofReference!=="string"||!/^[A-Za-z0-9 .:/_-]{12,120}$/.test(p.proofReference)||p.proofReference!==p.proofReference.trim())throw fail();
        }else if(!textOk(p.reason,12,240)||(p.kind==="payment_voided"&&!UUID_RE.test(String(p.paymentId??""))))throw fail();
        const {data,error}=await admin.rpc("admin_operating_expense_event_v1",{p_actor:user.id,p_request:requestId,p_payload:p});
        if(error){
          if(["22023","22007","22008","22P02","23502","23503","23505","23514"].includes(String(error.code)))
            throw new DomainError("OPERATING_EXPENSE_REJECTED","O lançamento foi rejeitado pelo banco. Revise os dados, o saldo e possíveis duplicidades.",409);
          throw error;
        }
        if(data?.source!=="operating_expense_event_v1"||data.recorded!==true||typeof data.replayed!=="boolean"||
           data.bankVerified!==false||data.cashMoved!==false)throw unverified();
        return json(data,200,origin);
      }
      const offset=body.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)throw fail();
      const report=action==="operating-expense-report";
      const month=String(body.month??"");
      const expenseId=String(body.expenseId??"");
      const category=body.category??null;
      if(report&&category!==null&&!categories.includes(category))throw fail();
      if(report?(!validDate(month)||!month.endsWith("-01")):!UUID_RE.test(expenseId))throw fail();
      const {data,error}=report?
        await admin.rpc("admin_operating_expense_report_v1",{p_actor:user.id,p_month:month,p_offset:offset,p_category:category}):
        await admin.rpc("admin_operating_expense_payments_v1",{p_actor:user.id,p_expense:expenseId,p_offset:offset});
      if(error)throw error;
      const rowLimit=report?100:50;
      if(data?.source!==(report?"operating_expense_report_v1":"operating_expense_payment_history_v1")||
         data.readOnly!==true||data.bankVerified!==false||data.cashMoved!==false||
         data.offset!==offset||data.rowLimit!==rowLimit||!amount(data.totalCount)||
         data.truncated!==(data.totalCount>offset+rowLimit)||!Array.isArray(data.rows)||
         data.rows.length!==Math.min(rowLimit,Math.max(0,data.totalCount-offset)))throw unverified();
      if(report){
        if(data.month!==month||data.category!==category||!validDate(data.asOf)||
          !["committedCents","declaredPaidCents","openCents","overdueCents"].every(k=>amount(data[k]))||
          data.committedCents-data.declaredPaidCents!==data.openCents||data.overdueCents>data.openCents||
          data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.expenseId??""))||!categories.includes(r.category)||(category!==null&&r.category!==category)||
            !validDate(r.competenceOn)||!r.competenceOn.startsWith(month.slice(0,7))||!validDate(r.dueOn)||
            typeof r.description!=="string"||r.description.length>240||typeof r.voided!=="boolean"||
            !["amountCents","declaredPaidCents","outstandingCents"].every(k=>amount(r[k]))||
            r.amountCents<1||r.declaredPaidCents>r.amountCents||
            r.outstandingCents!==(r.voided?0:r.amountCents-r.declaredPaidCents)))throw unverified();
      }else if(data.expenseId!==expenseId||data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.paymentId??""))||
        !amount(r.amountCents)||r.amountCents<1||!validDate(r.paidOn)||!methods.includes(r.method)||
        !Number.isFinite(Date.parse(r.recordedAt))||typeof r.voided!=="boolean"||
        (r.voided?typeof r.voidReason!=="string"||r.voidReason.length<12:r.voidReason!==null)))throw unverified();
      return json(data,200,origin);
    }
    if(action==="owner-campaign-cost-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta financeira restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("OWNER_COST_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_cost_read_v1_255",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_cost_read_v1_255"||
         data?.evidenceLevel!=="owner_attested_proof_reference_not_bank_verified"||
         data?.readOnly!==true||data?.bankVerified!==false||
         data?.receiptFileUploaded!==false||data?.roiMeasured!==false||
         data?.cashMoved!==false||data?.incentiveBudgetDebited!==false||
         data?.newBenefitsEnabled!==false||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&month!==data.month)||
         !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
         data.campaignLimit!==50||typeof data.campaignTruncated!=="boolean"||
         data.campaignTruncated!==(data.totalCampaigns>50)||
         !Array.isArray(data.campaigns)||data.campaigns.length>50||
         data.campaigns.length>data.totalCampaigns||
         !Number.isSafeInteger(data.totalExpenses)||data.totalExpenses<0||
         data.expenseLimit!==100||typeof data.expenseTruncated!=="boolean"||
         data.expenseTruncated!==(data.totalExpenses>100)||
         !Array.isArray(data.expenses)||data.expenses.length>100||
         data.expenses.length>data.totalExpenses||
         data.campaigns.some((c:any)=>!c||!UUID_RE.test(String(c.allocationId||""))||
           !keys.some(k=>typeof c.campaignTag==="string"&&c.campaignTag.startsWith(
             "tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
           typeof c.campaignLabel!=="string"||c.campaignLabel.length>180||
           !["allocated","released"].includes(c.status)||
           !["incentivePlannedCents","ownerReportedPaidMarketingCents","activeExpenses","voidedExpenses"]
             .every(k=>Number.isSafeInteger(c[k])&&c[k]>=0))||
         data.expenses.some((x:any)=>!x||!UUID_RE.test(String(x.expenseId||""))||
           !UUID_RE.test(String(x.allocationId||""))||
           !Number.isSafeInteger(x.amountCents)||x.amountCents<100||x.amountCents>5000000||
           !/^\d{4}-\d{2}-\d{2}$/.test(String(x.paidOn||""))||
           !["pix","bank_transfer","card","cash","other"].includes(x.paymentMethod)||
           typeof x.proofReference!=="string"||x.proofReference.length>120||
           typeof x.description!=="string"||x.description.length>240||
           !Number.isFinite(Date.parse(String(x.recordedAt||"")))||
           !["owner_attested","voided"].includes(x.status)||
           (x.status==="voided"&&(!Number.isFinite(Date.parse(String(x.voidedAt||"")))||
             typeof x.voidReason!=="string"||x.voidReason.length<12))))
        throw new DomainError("OWNER_COST_READ_UNVERIFIED","Gastos de campanha não verificados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-cost-record"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal registra gastos.",403);
      const expenseId=String(body.expenseId??"");
      const allocationId=String(body.allocationId??"");
      const requestId=String(body.requestId??"");
      const amountCents=body.amountCents;
      const paidOn=String(body.paidOn??"");
      const method=String(body.paymentMethod??"");
      const reference=String(body.proofReference??"").trim();
      const description=String(body.description??"").trim();
      if(![expenseId,allocationId,requestId].every(id=>UUID_RE.test(id))||
         !Number.isSafeInteger(amountCents)||amountCents<100||amountCents>5000000||
         !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)||
         !["pix","bank_transfer","card","cash","other"].includes(method)||
         !/^[A-Za-z0-9 .:/_-]{12,120}$/.test(reference)||
         description.length<12||description.length>240)
        throw new DomainError("OWNER_COST_RECORD_INVALID","Revise os dados do gasto e o comprovante.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_cost_record_v1_255",{
        p_actor:user.id,p_expense:expenseId,p_allocation:allocationId,
        p_amount:amountCents,p_paid_on:paidOn,p_method:method,
        p_reference:reference,p_description:description,p_request:requestId
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_campaign_cost_record_v1_255"||
         data?.recorded!==true||typeof data?.replayed!=="boolean"||
         data?.status!=="owner_attested"||data?.bankVerified!==false||
         data?.receiptFileUploaded!==false||data?.cashMoved!==false||
         data?.incentiveBudgetDebited!==false||data?.newBenefitsEnabled!==false)
        throw new DomainError("OWNER_COST_RECORD_UNVERIFIED","Registro não confirmado pelo banco.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-cost-void"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal corrige lançamentos.",403);
      const expenseId=String(body.expenseId??"");
      const requestId=String(body.requestId??"");
      const reason=String(body.reason??"").trim();
      if(!UUID_RE.test(expenseId)||!UUID_RE.test(requestId)||
         reason.length<12||reason.length>240)
        throw new DomainError("OWNER_COST_VOID_INVALID","Motivo de correção inválido.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_cost_void_v1_255",{
        p_actor:user.id,p_expense:expenseId,p_reason:reason,p_request:requestId
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_campaign_cost_void_v1_255"||
         data?.recorded!==true||typeof data?.replayed!=="boolean"||
         data?.status!=="voided"||data?.cashMoved!==false||
         data?.bankVerified!==false||data?.incentiveBudgetDebited!==false||
         data?.newBenefitsEnabled!==false)
        throw new DomainError("OWNER_COST_VOID_UNVERIFIED","Correção não confirmada pelo banco.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-batch-ledger"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta financeira restrita.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("OWNER_BATCH_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_batch_ledger_v1_254",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_batch_ledger_v1_254"||
        data?.evidenceLevel!=="psp_paid_statement_balances_exact_all_lines_no_refunds"||
        data?.readOnly!==true||data?.noTransfers!==true||
        data?.batchOnly!==true||data?.noDoubleCountingWithV253!==true||
        data?.cashAvailableCents!==0||data?.newBenefitsEnabled!==false||
        data?.bankSettlementVerified!==false||data?.roiMeasured!==false||
        data?.paidMarketingCostCents!==null||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&month!==data.month)||
        !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
        data.limit!==50||typeof data.truncated!=="boolean"||
        data.truncated!==(data.totalCampaigns>50)||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.length>data.totalCampaigns||
        data.rows.some((x:any)=>!x||
          !UUID_RE.test(String(x.allocationId||""))||
          !keys.some(k=>typeof x.campaignTag==="string"&&
            x.campaignTag.startsWith("tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
          !["verifiedBatchOrders","verifiedBatchStatements","providerSupportedNetFeeCents"]
            .every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
          x.verifiedBatchStatements>x.verifiedBatchOrders||
          (x.verifiedBatchOrders===0&&x.providerSupportedNetFeeCents!==0)||
          x.entrySource!=="receivable_net_fee_statement_exact_payment_event"||
          x.bankSettlementVerified!==false||x.roiMeasured!==false||
          x.cashAvailableCents!==0||x.paidMarketingCostCents!==null))
        throw new DomainError("OWNER_BATCH_LEDGER_UNVERIFIED","Conciliação por pedido não verificada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-fee-receipts"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta restrita ao financeiro.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("OWNER_FEE_RECEIPTS_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_fee_receipts_v1_253",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_fee_receipts_v1_253"||
         data?.evidenceLevel!=="provider_event_applied_single_order_statement_no_refund"||
         data?.readOnly!==true||data?.noTransfers!==true||
         data?.spendableCents!==0||data?.newBenefitsEnabled!==false||
         data?.bankSettlementVerified!==false||data?.roiMeasured!==false||
         data?.marketingSpendPaidCents!==null||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&data.month!==month)||
         !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
         data.limit!==50||typeof data.truncated!=="boolean"||
         data.truncated!==(data.totalCampaigns>50)||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.length>data.totalCampaigns||
         data.rows.some((x:any)=>!x||
           !UUID_RE.test(String(x.allocationId||""))||
           !keys.some(k=>typeof x.campaignTag==="string"&&
             x.campaignTag.startsWith("tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
           !["attributedOrders","providerConfirmedOrders","providerConfirmedFeeCents","notIndividuallyProvenOrders"]
             .every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
           x.providerConfirmedOrders+x.notIndividuallyProvenOrders!==x.attributedOrders||
           (x.providerConfirmedOrders===0&&x.providerConfirmedFeeCents!==0)||
           x.bankSettlementVerified!==false||x.roiMeasured!==false||
           x.marketingSpendPaidCents!==null))
        throw new DomainError("OWNER_FEE_RECEIPTS_UNVERIFIED","Conciliação de taxas não verificada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-orders"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso financeiro restrito.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("CAMPAIGN_ORDER_MONTH_INVALID","Competência inválida.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_orders_v1_252",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const keys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_orders_v1_252"||
        data?.metricMeaning!=="first_party_checkout_utm_non_causal_attribution"||
        data?.readOnly!==true||data?.plannedOnly!==true||data?.noCharge!==true||
        data?.spendableCents!==0||data?.newBenefitsEnabled!==false||
        data?.platformReceivedRevenueCents!==null||data?.financialReturnMeasured!==false||
        !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
        (month!==""&&data.month!==month)||
        !Number.isSafeInteger(data.totalCampaigns)||data.totalCampaigns<0||
        data.limit!==50||typeof data.truncated!=="boolean"||
        data.truncated!==(data.totalCampaigns>50)||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.length>data.totalCampaigns||
        data.rows.some((x:any)=>!x||
          !UUID_RE.test(String(x.allocationId||""))||
          !keys.some(k=>typeof x.campaignTag==="string"&&
            x.campaignTag.startsWith("tam-"+k+"-"+data.month.slice(0,4)+data.month.slice(5,7)+"-"))||
          !["createdOrders","settledOrders","reversedOrders","settledMerchantOrderValueCents"]
            .every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
          x.settledOrders+x.reversedOrders>x.createdOrders||
          x.platformReceivedRevenueCents!==null||x.financialReturnMeasured!==false))
        throw new DomainError("CAMPAIGN_ORDERS_UNVERIFIED","Indicadores de pedidos não verificados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-campaign-signals"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Sinais restritos à gestão financeira.",403);
      const month=String(body.month??"");
      if(month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))
        throw new DomainError("OWNER_CAMPAIGN_MONTH_INVALID","Mês da campanha inválido.",400);
      const {data,error}=await admin.rpc("admin_owner_campaign_signals_v1_251",{
        p_actor:user.id,p_month:month||null
      });
      if(error)throw error;
      const validKeys=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_campaign_signals_v1_251"||
         data?.readOnly!==true||data?.plannedOnly!==true||
         data?.noCharge!==true||data?.bankApiConfirmed!==false||
         data?.spendableCents!==0||data?.newBenefitsEnabled!==false||
         data?.revenueAttributedCents!==null||data?.returnOnInvestmentMeasured!==false||
         data?.measurementUnit!=="first_party_event_counts_not_unique_people"||
         data?.limit!==50||!Number.isSafeInteger(data?.totalCampaigns)||data.totalCampaigns<0||
         typeof data?.truncated!=="boolean"||
         data.truncated!==(data.totalCampaigns>50)||
         !/^\d{4}-\d{2}-01$/.test(String(data?.month||""))||
         (month!==""&&month!==data.month)||
         !Number.isSafeInteger(data?.unattributedLandingViews)||data.unattributedLandingViews<0||
         !Number.isSafeInteger(data?.unattributedFormViews)||data.unattributedFormViews<0||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.length>data.totalCampaigns||
         data.rows.some((x:any)=>!x||
           !UUID_RE.test(String(x.allocationId||""))||
           !validKeys.includes(x.benefitKey)||
           x.month!==data.month||
           !/^[a-z0-9_-]{8,80}$/.test(String(x.campaignReference||""))||
           x.campaignTag!==("tam-"+x.benefitKey+"-"+x.month.slice(0,4)+x.month.slice(5,7)+"-"+x.campaignReference)||
           typeof x.campaignLabel!=="string"||x.campaignLabel.length<12||x.campaignLabel.length>180||
           !["allocated","released"].includes(x.status)||
           !Number.isSafeInteger(x.plannedAllocationCents)||x.plannedAllocationCents<100||
           x.plannedAllocationCents>50000000||
           !Number.isFinite(Date.parse(String(x.createdAt||"")))||
           (x.releasedAt!==null&&!Number.isFinite(Date.parse(String(x.releasedAt))))||
           !["landingViews","formViews","leads","customerLeads","merchantLeads",
             "qualifiedLeads","crmConvertedLeads"].every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)||
           x.customerLeads+x.merchantLeads!==x.leads||
           x.qualifiedLeads>x.leads||x.crmConvertedLeads>x.leads||
           x.attributionScope!=="first_party_utm_tag_within_month_and_allocation_window"||
           x.returnOnInvestmentMeasured!==false||x.revenueAttributedCents!==null))
        throw new DomainError("OWNER_CAMPAIGN_SIGNALS_UNVERIFIED","Sinais de campanha não validados.",503);
      return json(data,200,origin);
    }
    if(action==="owner-finance-history"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Histórico restrito ao financeiro.",403);
      const month=String(body.month??"");
      const benefit=String(body.benefitKey??"");
      const kind=String(body.kind??"all");
      const event=String(body.eventType??"all");
      const offset=body.offset??0;
      const benefits=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      const types=["all","contribution_submitted","contribution_manual_reconciled",
       "contribution_rejected","contribution_disputed","campaign_allocated","campaign_released"];
      if((month!==""&&!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month))||
         (benefit!==""&&!benefits.includes(benefit))||
         !["all","contribution","campaign"].includes(kind)||
         !types.includes(event)||!Number.isSafeInteger(offset)||
         offset<0||offset>10000||offset%20!==0)
        throw new DomainError("OWNER_HISTORY_FILTER_INVALID","Confira os filtros do histórico.",400);
      const {data,error}=await admin.rpc("admin_owner_finance_history_v1_250",{
        p_actor:user.id,p_month:month||null,p_benefit:benefit||null,
        p_kind:kind,p_event:event,p_offset:offset
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_finance_history_v1_250"||
         data?.readOnly!==true||data?.bankApiConfirmed!==false||
         data?.fundsSpendable!==false||data?.spendableCents!==0||
         data?.newBenefitsEnabled!==false||data?.cashMoved!==false||
         data?.month!==(month||null)||data?.benefitKey!==(benefit||null)||
         data?.kind!==kind||data?.eventType!==event||data?.offset!==offset||
         data?.pageSize!==20||!Number.isSafeInteger(data?.total)||data.total<0||
         !Array.isArray(data.rows)||data.rows.length>20||
         data.rows.length>Math.max(0,data.total-offset)||
         data.rows.some((x:any)=>!x||
          !UUID_RE.test(String(x.eventId||""))||
          !UUID_RE.test(String(x.actorId||""))||
          !benefits.includes(x.benefitKey)||
          !["contribution","campaign"].includes(x.kind)||
          !types.slice(1).includes(x.eventType)||
          !Number.isSafeInteger(x.amountCents)||x.amountCents<100||
          !Number.isSafeInteger(x.fromVersion)||x.fromVersion<0||
          !Number.isSafeInteger(x.toVersion)||x.toVersion<=x.fromVersion||
          !Number.isFinite(Date.parse(String(x.createdAt||"")))||
          typeof x.note!=="string"||x.note.length>300||
          (x.campaignLabel!==null&&(typeof x.campaignLabel!=="string"||
             x.campaignLabel.length>180))||
          (x.campaignMonth!==null&&!/^\d{4}-\d{2}-01$/.test(x.campaignMonth))))
        throw new DomainError("OWNER_HISTORY_UNVERIFIED","Histórico financeiro não verificado.",503);
      return json(data,200,origin);
    }
    if(action==="owner-budget-queue"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso apenas ao planejamento financeiro.",403);
      const {data,error}=await admin.rpc("admin_owner_budget_queue_v1_247",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_owner_budget_queue_v1_247"||
        data?.readOnly!==true||data?.plannedOnly!==true||
        data?.verifiedCashCents!==0||data?.spendableCents!==0||
        data?.newBenefitsEnabled!==false||data?.noCharge!==true||
        !Array.isArray(data?.rows)||data.rows.length!==12||
        !Array.isArray(data?.allocations)||data.allocations.length>50||
        !Number.isSafeInteger(data?.totalAllocations)||data.totalAllocations<0||
        data.allocations.length>data.totalAllocations||
        new Set(data.rows.map((x:any)=>x.benefitKey+":"+x.month)).size!==12||
        data.rows.some((x:any)=>!x||
          !["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(x.benefitKey)||
          !/^\d{4}-\d{2}-01$/.test(String(x.month||""))||
          !Number.isSafeInteger(x.planVersion)||x.planVersion<0||
          !["planning","internally_committed"].includes(x.planStatus)||
          !Number.isSafeInteger(x.plannedCents)||x.plannedCents<0||x.plannedCents>50000000||
          !Number.isSafeInteger(x.allocatedCents)||x.allocatedCents<0||
          !Number.isSafeInteger(x.unallocatedCents)||x.unallocatedCents<0||
          x.unallocatedCents!==Math.max(0,x.plannedCents-x.allocatedCents)||
          typeof x.coverageExceeded!=="boolean")||
        data.allocations.some((x:any)=>!x||
          !UUID_RE.test(String(x.allocationId||""))||
          !["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(x.benefitKey)||
          !/^\d{4}-\d{2}-01$/.test(String(x.month||""))||
          !/^[a-z0-9_-]{8,80}$/.test(String(x.campaignReference||""))||
          typeof x.campaignLabel!=="string"||x.campaignLabel.length>180||
          !["allocated","released"].includes(x.status)||
          !Number.isSafeInteger(x.amountCents)||x.amountCents<100||x.amountCents>50000000||
          !Number.isSafeInteger(x.planVersion)||x.planVersion<1||
          ![1,2].includes(x.version)||
          !Number.isFinite(Date.parse(x.createdAt||""))))
        throw new DomainError("OWNER_BUDGET_QUEUE_UNVERIFIED","Planejamento não confirmado pelo banco.",503);
      return json(data,200,origin);
    }
    if(action==="owner-budget-allocate"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal distribui os orçamentos.",403);
      const key=String(body.benefitKey??"");
      const month=String(body.month??"");
      const reference=String(body.campaignReference??"").trim();
      const label=String(body.campaignLabel??"").trim();
      if(!["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(key)||
        !/^\d{4}-\d{2}-01$/.test(month)||
        !/^[a-z0-9_-]{8,80}$/.test(reference)||
        label.length<12||label.length>180||
        !Number.isSafeInteger(body.amountCents)||body.amountCents<100||body.amountCents>50000000||
        !Number.isSafeInteger(body.planVersion)||body.planVersion<1)
        throw new DomainError("OWNER_BUDGET_ALLOCATION_INVALID","Confira valor, mês, campanha e orçamento.",400);
      const {data,error}=await admin.rpc("admin_owner_budget_allocate_v1_247",{
        p_actor:user.id,p_allocation:uuid(body.allocationId,"allocationId"),
        p_benefit:key,p_month:month,p_reference:reference,
        p_label:label,p_amount:body.amountCents,
        p_plan_version:body.planVersion,p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_budget_allocate_v1_247"||
        data?.recorded!==true||typeof data.replayed!=="boolean"||
        data?.plannedOnly!==true||data?.noCharge!==true||
        data?.fundsVerified!==false||data?.spendableCents!==0||
        data?.newBenefitsEnabled!==false)
        throw new DomainError("OWNER_BUDGET_ALLOCATION_UNVERIFIED","Alocação não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-budget-release"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal libera orçamentos.",403);
      const reason=String(body.reason??"").trim();
      if(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion!==1||
        reason.length<12||reason.length>240)
        throw new DomainError("OWNER_BUDGET_RELEASE_INVALID","Informe a justificativa e a versão atual.",400);
      const {data,error}=await admin.rpc("admin_owner_budget_release_v1_247",{
        p_actor:user.id,p_allocation:uuid(body.allocationId,"allocationId"),
        p_version:body.expectedVersion,p_reason:reason,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_budget_release_v1_247"||
        data?.recorded!==true||typeof data.replayed!=="boolean"||
        data?.plannedOnly!==true||data?.noCharge!==true||
        data?.fundsVerified!==false||data?.spendableCents!==0||
        data?.newBenefitsEnabled!==false)
        throw new DomainError("OWNER_BUDGET_RELEASE_UNVERIFIED","Liberação não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-evidence-queue"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente finanças pode consultar os comprovantes.",403);
      const {data,error}=await admin.rpc("admin_owner_evidence_queue_v1_246",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_owner_evidence_queue_v1_246"||
        data?.bankApiConfirmed!==false||data?.fundsSpendable!==false||
        data?.spendableCents!==0||data?.newBenefitsEnabled!==false||
        data?.cashMoved!==false||data?.readOnly!==true||
        !Number.isSafeInteger(data?.total)||data.total<0||
        !Number.isSafeInteger(data?.pendingCount)||data.pendingCount<0||
        !Number.isSafeInteger(data?.manualReconciledCents)||data.manualReconciledCents<0||
        !Number.isSafeInteger(data?.disputedCents)||data.disputedCents<0||
        !Array.isArray(data?.rows)||data.rows.length>50||data.rows.length>data.total||
        data.rows.some((x:any)=>!x||
         !UUID_RE.test(String(x.contributionId||""))||
         !UUID_RE.test(String(x.submittedBy||""))||
         !["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(x.benefitKey)||
         !["pending_review","manual_reconciled","rejected","disputed"].includes(x.status)||
         !Number.isSafeInteger(x.planVersion)||x.planVersion<1||
         !Number.isSafeInteger(x.amountCents)||x.amountCents<100||
         x.amountCents>50000000||
         !Number.isSafeInteger(x.version)||x.version<1||
         typeof x.transferReference!=="string"||x.transferReference.length>100||
         typeof x.note!=="string"||x.note.length>300||
         (x.reviewNote!==null&&(typeof x.reviewNote!=="string"||x.reviewNote.length>300))||
         (x.statementReference!==null&&(typeof x.statementReference!=="string"||x.statementReference.length>100))||
         x.fundsSpendable!==false||x.bankApiConfirmed!==false||
         !Number.isFinite(Date.parse(x.submittedAt||""))||
         (x.reviewedAt!==null&&!Number.isFinite(Date.parse(x.reviewedAt)))))
        throw new DomainError("OWNER_EVIDENCE_QUEUE_INVALID","Conferência de aportes não validada.",503);
      return json(data,200,origin);
    }
    if(action==="owner-evidence-submit"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso reservado a finanças.",403);
      const key=String(body.benefitKey??"");
      const reference=String(body.transferReference??"").trim();
      const note=String(body.note??"").trim();
      const date=String(body.transferDate??"");
      if(!["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(key)||
         !Number.isSafeInteger(body.planVersion)||body.planVersion<1||
         !Number.isSafeInteger(body.amountCents)||body.amountCents<100||
         body.amountCents>50000000||
         !/^\d{4}-\d{2}-\d{2}$/.test(date)||
         !/^[a-zA-Z0-9 .:_-]{12,100}$/.test(reference)||
         note.length<12||note.length>300)
         throw new DomainError("OWNER_EVIDENCE_SUBMIT_INVALID","Revise data, valor, referência e justificativa.",400);
      const {data,error}=await admin.rpc("admin_owner_evidence_submit_v1_246",{
        p_actor:user.id,p_contribution:uuid(body.contributionId,"contributionId"),
        p_benefit:key,p_plan_version:body.planVersion,
        p_amount:body.amountCents,p_date:date,
        p_reference:reference,p_note:note,p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_evidence_submit_v1_246"||data.recorded!==true||
         data.status!=="pending_review"||data.bankApiConfirmed!==false||
         data.fundsSpendable!==false||data.newBenefitsEnabled!==false||
         data.cashMoved!==false||typeof data.replayed!=="boolean")
         throw new DomainError("OWNER_EVIDENCE_SUBMIT_UNVERIFIED","Registro não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="owner-evidence-review"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","A revisão requer perfil financeiro.",403);
      const status=String(body.reviewStatus??"");
      const note=String(body.note??"").trim();
      const ref=String(body.statementReference??"").trim();
      if(!["manual_reconciled","rejected","disputed"].includes(status)||
         !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1||
         note.length<12||note.length>300||
         (status==="manual_reconciled"&&!/^[a-zA-Z0-9 .:_-]{12,100}$/.test(ref))||
         (status!=="manual_reconciled"&&ref.length>0))
        throw new DomainError("OWNER_EVIDENCE_REVIEW_INVALID","Revise a conferência e sua referência.",400);
      const {data,error}=await admin.rpc("admin_owner_evidence_review_v1_246",{
        p_actor:user.id,p_contribution:uuid(body.contributionId,"contributionId"),
        p_action:status,p_expected_version:body.expectedVersion,
        p_note:note,p_statement_reference:ref||null,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_evidence_review_v1_246"||data.recorded!==true||
         data.reviewStatus!==status||data.bankApiConfirmed!==false||
         data.fundsSpendable!==false||data.newBenefitsEnabled!==false||
         data.cashMoved!==false||typeof data.replayed!=="boolean")
         throw new DomainError("OWNER_EVIDENCE_REVIEW_UNVERIFIED","Revisão não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="clube-sponsor-status"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas finanças pode consultar o custeio.",403);
      const {data,error}=await admin.from("platform_clube_sponsor_pool_v1_807")
        .select("benefit_key,authorized_cents,reconciled_cents,owner_guaranteed_cents,owner_guarantee_source,encumbered_cents,version,updated_at")
        .eq("benefit_key","clube_coupons").maybeSingle();
      if(error)throw error;
      if(!data||data.benefit_key!=="clube_coupons"||
         !Number.isSafeInteger(data.authorized_cents)||
         data.authorized_cents<10000||data.authorized_cents>10000000||
         !Number.isSafeInteger(data.reconciled_cents)||
         !Number.isSafeInteger(data.owner_guaranteed_cents)||
         !Number.isSafeInteger(data.encumbered_cents)||
         data.reconciled_cents<0||data.reconciled_cents>10000||
         data.owner_guaranteed_cents<0||
         data.owner_guaranteed_cents>10000000||
         data.reconciled_cents+data.owner_guaranteed_cents>data.authorized_cents||
         data.encumbered_cents<0||
         data.encumbered_cents>data.reconciled_cents+data.owner_guaranteed_cents)
        throw new DomainError("COUPON_SPONSOR_POOL_UNVERIFIED","Saldo de patrocínio não validado.",503);
      const {data:general,error:generalError}=await admin
         .from("clube_coupon_paid_packages")
         .select("package_key,min_order_cents,sale_enabled")
         .eq("package_key","all_products_3x5_sponsor").maybeSingle();
       // The pre-migration Financeiro MUST still allow owner budget reads/topups.
       // An absent general package or missing column is NOT a reason to hide
       // already-confirmed sponsorship balances from the superadmin.
       if(generalError&&String(generalError.code)!=="42703")throw generalError;
       const generalReady=!generalError&&!!general&&
         Number.isSafeInteger(general.min_order_cents)&&
         general.min_order_cents>=1000&&general.min_order_cents<=1000000;
       return json({ok:true,source:"clube_coupon_owner_sponsor_v1_807",
         generalCouponConfigured:generalReady,
         generalCouponMinOrderCents:generalReady?general.min_order_cents:null,
         generalCouponSaleEnabled:generalReady&&general.sale_enabled===true,
         potentialGeneralPacks:generalReady?
           Math.floor((data.reconciled_cents+data.owner_guaranteed_cents-data.encumbered_cents)/1500):0,
         authorizedCents:data.authorized_cents,
        reconciledCents:data.reconciled_cents,
        ownerGuaranteedCents:data.owner_guaranteed_cents,
        ownerGuaranteeSource:data.owner_guarantee_source,
        encumberedCents:data.encumbered_cents,
        remainingCents:data.reconciled_cents+data.owner_guaranteed_cents-data.encumbered_cents,
        capacityOnly:true,
        potentialGasPacks:Math.floor((data.reconciled_cents+data.owner_guaranteed_cents-data.encumbered_cents)/1500),
        potentialWaterPacks:Math.floor((data.reconciled_cents+data.owner_guaranteed_cents-data.encumbered_cents)/1000),
        version:data.version,updatedAt:data.updated_at,
        bankApiConfirmed:false,readOnly:true,noCharge:true},200,origin);
    }
    if(action==="clube-general-minimum-set"){
       if(String(adminAccess.admin_role)!=="superadmin")
         throw new DomainError("ADMIN_PERMISSION_DENIED",
           "Somente o administrador principal altera a compra mínima.",403);
       const cents=body.minimumCents;
       if(!Number.isSafeInteger(cents)||cents<1000||cents>1000000)
         throw new DomainError("COUPON_MINIMUM_INVALID",
           "Informe um pedido mínimo entre R$ 10 e R$ 10.000.",400);
       const {data,error}=await admin.rpc("admin_clube_coupon_general_minimum_set_v1_810",{
         p_actor:user.id,p_min_order_cents:cents
       });
       if(error)throw error;
       if(data?.ok!==true||data.minimumCents!==cents||
          data.saleEnabled!==false||typeof data.replayed!=="boolean")
         throw new DomainError("COUPON_MINIMUM_UNVERIFIED",
           "Não foi possível confirmar a nova regra.",503);
       return json({...data,source:"clube_coupon_general_minimum_v1_810"},200,origin);
     }
     if(action==="clube-sponsor-topup"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o administrador principal pode reforçar o orçamento de cupons.",403);
      // Exact BRL cents only; never accept a freeform JSON amount, negative
      // credits, or a string coerced into an integer.
      const cents=body.amountCents;
      const expected=body.expectedVersion;
      if(!Number.isSafeInteger(cents)||cents<100||cents>1000000||
         !Number.isSafeInteger(expected)||expected<0)
        throw new DomainError("COUPON_OWNER_TOPUP_INVALID",
          "Informe um valor entre R$ 1 e R$ 10.000 e atualize o saldo.",400);
      const {data,error}=await admin.rpc("admin_clube_sponsor_topup_v1_809",{
        p_actor:user.id,p_amount_cents:cents,
        p_request:uuid(body.requestId,"requestId"),
        p_expected_version:expected
      });
      if(error)throw error;
      if(data?.ok!==true||typeof data.replayed!=="boolean"||
         data.creditedCents!==cents||data.bankDeposit!==false||
         data.vouchersIssued!==0||
         !Number.isSafeInteger(data.authorizedCents)||
         data.authorizedCents<10000||data.authorizedCents>10000000||
         !Number.isSafeInteger(data.ownerGuaranteedCents)||
         data.ownerGuaranteedCents<0||data.ownerGuaranteedCents>data.authorizedCents||
         !Number.isSafeInteger(data.remainingCents)||data.remainingCents<0||
         !Number.isSafeInteger(data.version))
        throw new DomainError("COUPON_OWNER_TOPUP_NOT_VERIFIED",
           "Não foi possível confirmar o reforço do orçamento.",503);
      return json({...data,source:"clube_coupon_owner_topup_v1_809",
        commitmentType:"owner_personal_guarantee",noCharge:true,
        couponCapacityIncreased:true},200,origin);
    }
    if(action==="clube-sponsor-reconcile"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode conciliar o patrocínio.",403);
      const {data,error}=await admin.rpc("admin_clube_sponsor_reconcile_owner_v1_807",{
        p_actor:user.id,p_contribution:uuid(body.contributionId,"contributionId"),
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.ok!==true||typeof data.replayed!=="boolean"||
         !Number.isSafeInteger(data.creditedCents)||data.creditedCents<1||
         data.creditedCents>10000||!Number.isSafeInteger(data.poolVersion))
        throw new DomainError("COUPON_SPONSOR_RECONCILIATION_UNVERIFIED","Conciliação do patrocínio não verificada.",503);
      return json({...data,source:"clube_coupon_owner_sponsor_reconcile_v1_807",
        noCharge:true,bankApiConfirmed:false},200,origin);
    }
    if(action==="owner-funding-pulse"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso restrito às finanças.",403);
      const {data,error}=await admin.rpc("admin_owner_funding_pulse_v1_245",{p_actor:user.id});
      if(error)throw error;
      const expected=["customer_cashback","customer_referral","merchant_referral","clube_coupons"];
      if(data?.source!=="admin_owner_funding_pulse_v1_245"||
        data?.timezone!=="America/Sao_Paulo"||
        data?.metricMeaning!=="grants_created_this_month_not_bank_spending"||
        data?.budgetMeaning!=="owner_plan_not_funds_deposited"||
        data?.readOnly!==true||data?.noCharge!==true||
        data?.moneyReservedCents!==0||data?.verifiedDepositCents!==0||
        data?.payoutsMeasured!==false||data?.newBenefitsActivated!==false||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(data?.monthStart||""))||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(data?.periodEndExclusive||""))||
        !Number.isSafeInteger(data?.grantsCount)||data.grantsCount<0||
        !Number.isSafeInteger(data?.reversedGrantsCount)||
        data.reversedGrantsCount<0||data.reversedGrantsCount>data.grantsCount||
        !Array.isArray(data?.rows)||data.rows.length!==4||
        new Set(data.rows.map((x:any)=>x.benefitKey)).size!==4||
        data.rows.some((x:any)=>!x||!expected.includes(x.benefitKey)||
          !Number.isSafeInteger(x.planVersion)||x.planVersion<0||
          !["planning","internally_committed"].includes(x.planStatus)||
          !Number.isSafeInteger(x.plannedBudgetCents)||x.plannedBudgetCents<0||
          !Number.isSafeInteger(x.perPersonCapCents)||x.perPersonCapCents<0||
          x.perPersonCapCents>x.plannedBudgetCents||
          !Number.isSafeInteger(x.grossGrantedCents)||x.grossGrantedCents<0||
          !Number.isSafeInteger(x.reversedGrantedCents)||x.reversedGrantedCents<0||
          x.reversedGrantedCents>x.grossGrantedCents||
          !Number.isSafeInteger(x.netGrantedCents)||
          x.netGrantedCents!==x.grossGrantedCents-x.reversedGrantedCents||
          typeof x.policyEnabled!=="boolean"||
          !["budget_not_defined","gross_exceeds_plan","near_planned_limit","within_planned_limit"].includes(x.planningSignal)||
          (x.grossVsPlannedPct!==null&&(!Number.isFinite(x.grossVsPlannedPct)||x.grossVsPlannedPct<0))||
          (["merchant_referral","clube_coupons"].includes(x.benefitKey)&&
           (x.grossGrantedCents!==0||x.reversedGrantedCents!==0))))
        throw new DomainError("OWNER_PULSE_UNVERIFIED",
          "Indicadores de incentivos não confirmados pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="owner-funding-read"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso limitado ao financeiro.",403);
      const {data,error}=await admin.rpc("admin_owner_funding_read_v1_244",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_owner_funding_read_v1_244"||
         data?.fundingSource!=="platform_owner"||data?.scope!=="monthly"||
         data?.newBenefitsEnabled!==false||data?.noCharge!==true||
         data?.readOnly!==true||data?.verifiedDepositCents!==0||
         data?.moneyReservedCents!==0||data?.moneyPaidCents!==0||
         !Array.isArray(data?.rows)||data.rows.length!==4||
         new Set(data.rows.map((x:any)=>x.benefitKey)).size!==4||
         data.rows.some((x:any)=>!x||
           !["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(x.benefitKey)||
           !Number.isSafeInteger(x.budgetCents)||x.budgetCents<0||x.budgetCents>50000000||
           !Number.isSafeInteger(x.capCents)||x.capCents<0||x.capCents>x.budgetCents||
           !["planning","internally_committed"].includes(x.status)||
           !Number.isSafeInteger(x.version)||x.version<0||
           typeof x.note!=="string"||x.note.length>400))
        throw new DomainError("OWNER_FUNDING_UNVERIFIED","Planejamento financeiro não validado.",503);
      return json(data,200,origin);
    }
    if(action==="owner-funding-save"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode assumir o orçamento.",403);
      const key=String(body.benefitKey??"");
      const status=String(body.status??"");
      const note=String(body.note??"").trim();
      if(!["customer_cashback","customer_referral","merchant_referral","clube_coupons"].includes(key)||
         !["planning","internally_committed"].includes(status)||
         !Number.isSafeInteger(body.budgetCents)||body.budgetCents<0||body.budgetCents>50000000||
         !Number.isSafeInteger(body.capCents)||body.capCents<0||body.capCents>10000000||
         body.capCents>body.budgetCents||
         (status==="internally_committed"&&(body.budgetCents===0||body.capCents===0))||
         note.length<12||note.length>400||
         !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||
         body.expectedVersion>2147483645)
         throw new DomainError("OWNER_FUNDING_INVALID","Revise os valores e a justificativa.",400);
      const {data,error}=await admin.rpc("admin_owner_funding_save_v1_244",{
         p_actor:user.id,p_benefit:key,p_budget:body.budgetCents,p_cap:body.capCents,
         p_status:status,p_note:note,p_expected_version:body.expectedVersion,
         p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_owner_funding_save_v1_244"||
         data?.recorded!==true||data?.noExternalCommitment!==true||
         data?.newBenefitsEnabled!==false||
         data?.verifiedDepositCents!==0||data?.moneyReservedCents!==0||
         data?.moneyPaidCents!==0||typeof data.changed!=="boolean"||
         typeof data.replayed!=="boolean")
        throw new DomainError("OWNER_FUNDING_SAVE_UNVERIFIED","A reserva planejada não foi registrada.",503);
      return json(data,200,origin);
    }
    if(action==="clube-terms-queue"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Sem acesso às condições do Clube.",403);
      const {data,error}=await admin.rpc("admin_clube_terms_queue_v1_242",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_clube_terms_queue_v1_242"||
         data?.readOnly!==true||data?.noContractsSigned!==true||
         data?.fundingVerifiedCents!==0||data?.couponSalesEnabled!==false||
         data?.noCharge!==true||data?.moneyReservedCents!==0||
         !Number.isSafeInteger(data?.totalReviews)||data.totalReviews<0||
         !Array.isArray(data?.rows)||data.rows.length>50||data.rows.length>data.totalReviews||
         data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.merchantId||""))||
           !["gas_3x5","water_5x2"].includes(x.packageKey)||
           typeof x.companyName!=="string"||x.companyName.length>120||
           typeof x.city!=="string"||x.city.length>100||
           !/^[A-Z]{2}$/.test(String(x.state||""))||
           !Number.isSafeInteger(x.interestVersion)||x.interestVersion<1||
           !Number.isSafeInteger(x.reviewVersion)||x.reviewVersion<1||
           !Number.isSafeInteger(x.termsVersion)||x.termsVersion<0||
           !Number.isSafeInteger(x.merchantShareBps)||x.merchantShareBps<0||
           !Number.isSafeInteger(x.merchantBudgetCents)||x.merchantBudgetCents<0||
           !Number.isSafeInteger(x.brandShareBps)||x.brandShareBps<0||
           (x.currentTerms&&x.brandShareBps+x.merchantShareBps>10000)||
           !Number.isSafeInteger(x.brandBudgetCents)||x.brandBudgetCents<0||
           !Number.isSafeInteger(x.platformBudgetCents)||x.platformBudgetCents<0||
           (x.termsStatus!==null&&!["draft","shared_for_discussion","withdrawn"].includes(x.termsStatus))||
           !["not_requested","requested","supplied_unverified"].includes(x.identityDocumentStatus)||
           !["not_requested","requested","supplied_unverified"].includes(x.agreementDocumentStatus)||
           !["not_requested","requested","supplied_unverified"].includes(x.fundingDocumentStatus)||
           (x.notes!==null&&(typeof x.notes!=="string"||x.notes.length>500))||
           !["none","read_for_discussion","not_interested"].includes(x.merchantResponse)||
           !Number.isSafeInteger(x.merchantResponseVersion)||x.merchantResponseVersion<0||
           typeof x.currentInterest!=="boolean"||typeof x.currentReview!=="boolean"||
           typeof x.currentTerms!=="boolean"||
           (x.capacity!==null&&(!Number.isSafeInteger(x.capacity.maxPackagesIllustrative)||
             x.capacity.maxPackagesIllustrative<0||
             x.capacity.fundingVerified!==false||x.capacity.financiallyReady!==false))))
        throw new DomainError("CLUBE_TERMS_QUEUE_UNVERIFIED","Não foi possível verificar as propostas.",503);
      return json(data,200,origin);
    }
    if(action==="clube-terms-save"){
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas finanças pode preparar as condições.",403);
      const documents=["identityDocumentStatus","agreementDocumentStatus","fundingDocumentStatus"] as const;
      const allowedDocs=["not_requested","requested","supplied_unverified"];
      const packageKey=String(body.packageKey??"");
      const status=String(body.status??"");
      const note=String(body.note??"").trim();
      if(!["gas_3x5","water_5x2"].includes(packageKey)||
        !["draft","shared_for_discussion","withdrawn"].includes(status)||
        documents.some(k=>!allowedDocs.includes(body[k]))||
        note.length<12||note.length>500||
        ![body.brandShareBps,body.brandBudgetCents,body.platformBudgetCents,
          body.expectedVersion,body.expectedInterestVersion,body.expectedReviewVersion]
          .every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)||
        body.brandShareBps>10000||body.expectedVersion>2147483645||
        body.expectedInterestVersion<1||body.expectedReviewVersion<1)
        throw new DomainError("CLUBE_TERMS_INVALID","Revise condições, documentos e versões.",400);
      const {data,error}=await admin.rpc("admin_clube_terms_save_v1_242",{
        p_actor:user.id,p_merchant:uuid(body.merchantId,"merchantId"),
        p_package:packageKey,p_status:status,
        p_brand_bps:body.brandShareBps,p_brand_budget:body.brandBudgetCents,
        p_platform_budget:body.platformBudgetCents,
        p_identity:body.identityDocumentStatus,p_agreement:body.agreementDocumentStatus,
        p_funding:body.fundingDocumentStatus,p_notes:note,
        p_expected_version:body.expectedVersion,
        p_expected_interest_version:body.expectedInterestVersion,
        p_expected_review_version:body.expectedReviewVersion,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_clube_terms_save_v1_242"||data?.recorded!==true||
        data?.noContract!==true||data?.noCharge!==true||
        data?.fundingVerified!==false||data?.couponSalesEnabled!==false||
        data?.budgetReservedCents!==0||typeof data?.changed!=="boolean"||
        typeof data?.replayed!=="boolean")
        throw new DomainError("CLUBE_TERMS_SAVE_UNVERIFIED","Condições não confirmadas.",503);
      return json(data,200,origin);
    }
    if(action==="clube-campaign-queue"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Sem acesso às negociações.",403);
      const {data,error}=await admin.rpc("admin_clube_campaign_queue_v1_241",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_clube_campaign_queue_v1_241"||
        data?.readOnly!==true||data?.noContractsApproved!==true||
        data?.sponsorFundingConfirmedCents!==0||
        data?.couponSalesEnabled!==false||data?.noCharge!==true||
        data?.campaignsActive!==0||data?.noMerchantSaleProceeds!==true||
        !Number.isSafeInteger(data?.totalProposals)||data.totalProposals<0||
        !Number.isSafeInteger(data?.activeInterests)||data.activeInterests<0||
        data.activeInterests>data.totalProposals||
        !Array.isArray(data?.rows)||data.rows.length>50||
        data.rows.length>data.totalProposals||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          !["gas_3x5","water_5x2"].includes(r.packageKey)||
          typeof r.companyName!=="string"||r.companyName.length>120||
          typeof r.city!=="string"||r.city.length>100||
          !/^[A-Z]{2}$/.test(String(r.state||""))||
          typeof r.interestActive!=="boolean"||
          !Number.isSafeInteger(r.interestVersion)||r.interestVersion<1||
          !Number.isSafeInteger(r.reviewVersion)||r.reviewVersion<0||
          (r.reviewStatus!==null&&!["under_review","request_documents","economic_prechecked","declined"].includes(r.reviewStatus))||
          typeof r.reviewCurrent!=="boolean"||
          !Number.isSafeInteger(r.shareBps)||r.shareBps<0||r.shareBps>10000||
          !Number.isSafeInteger(r.budgetCents)||r.budgetCents<0||r.budgetCents>1000000||
          !Number.isSafeInteger(r.sponsoredPerCouponCents)||r.sponsoredPerCouponCents<0||
          !Number.isSafeInteger(r.maxCouponUsesIllustrative)||r.maxCouponUsesIllustrative<0||
          !Number.isSafeInteger(r.maxPackagesIllustrative)||r.maxPackagesIllustrative<0||
          (r.reviewNote!==null&&(typeof r.reviewNote!=="string"||r.reviewNote.length>500))||
          !Number.isFinite(Date.parse(r.updatedAt||""))))
        throw new DomainError("CLUBE_CAMPAIGN_QUEUE_UNVERIFIED",
          "Negociações não validadas pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="clube-campaign-review"){
      if(!["superadmin","operations","compliance","finance"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","A revisão exige perfil autorizado.",403);
      const status=String(body.status??"");
      const note=String(body.note??"").trim();
      const packageKey=String(body.packageKey??"");
      if(!["gas_3x5","water_5x2"].includes(packageKey)||
        !["under_review","request_documents","economic_prechecked","declined"].includes(status)||
        (status==="economic_prechecked"&&!["superadmin","finance"].includes(String(adminAccess.admin_role)))||
        note.length<12||note.length>500||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||
        body.expectedVersion>2147483645||
        !Number.isSafeInteger(body.expectedInterestVersion)||
        body.expectedInterestVersion<1){
        throw new DomainError("CLUBE_REVIEW_INVALID","Confira etapa, justificativa e versão.",400);
      }
      const {data,error}=await admin.rpc("admin_clube_campaign_review_v1_241",{
        p_actor:user.id,p_merchant:uuid(body.merchantId,"merchantId"),
        p_package_key:packageKey,p_status:status,p_note:note,
        p_expected_version:body.expectedVersion,
        p_expected_interest_version:body.expectedInterestVersion,
        p_request_id:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_clube_campaign_review_v1_241"||
        data?.recorded!==true||data?.noCharge!==true||
        data?.noContract!==true||data?.fundingVerified!==false||
        data?.campaignEnabled!==false||data?.couponSalesEnabled!==false||
        typeof data?.replayed!=="boolean"||typeof data?.changed!=="boolean")
        throw new DomainError("CLUBE_REVIEW_UNVERIFIED","Revisão não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="clube-interest-queue"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Acesso à fila do Clube não autorizado.",403);
      }
      const {data,error}=await admin.rpc("admin_clube_interest_queue_v1_240",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_clube_interest_queue_v1_240"||
        data?.readOnly!==true||data?.noContactsExposed!==true||
        data?.sponsorFundingConfirmedCents!==0||
        data?.couponSalesEnabled!==false||data?.noCharge!==true||
        data?.noContractsApproved!==true||
        !Number.isSafeInteger(data?.totalProposals)||data.totalProposals<0||
        !Array.isArray(data?.rows)||data.rows.length>50||
        data.rows.length>data.totalProposals||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          !["gas_3x5","water_5x2"].includes(r.packageKey)||
          !["gas","water"].includes(r.category)||
          typeof r.companyName!=="string"||r.companyName.length>120||
          typeof r.city!=="string"||r.city.length>100||
          !/^[A-Z]{2}$/.test(String(r.state||""))||
          !Number.isSafeInteger(r.shareBps)||r.shareBps<100||r.shareBps>10000||
          !Number.isSafeInteger(r.budgetCents)||r.budgetCents<500||r.budgetCents>1000000||
          r.fundingVerified!==false||r.contractApproved!==false||
          !Number.isFinite(Date.parse(r.updatedAt||"")))){
        throw new DomainError("CLUBE_QUEUE_UNVERIFIED",
          "A fila de propostas do Clube não pôde ser confirmada.",503);
      }
      return json(data,200,origin);
    }
    if(action==="ads-demand"){
      if(!["superadmin","operations","compliance","finance","readonly"].includes(String(adminAccess.admin_role)))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Sem autorização para consultar demanda de anúncios.",403);
      const {data,error}=await admin.rpc("admin_ads_demand_v1_232",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      const safe=data?.source==="admin_ads_demand_v1_232"
        &&data?.adsLive===false&&data?.noRevenue===true&&data?.noCharge===true
        &&Number.isSafeInteger(data?.totalInterested)&&data.totalInterested>=0
        &&Number.isSafeInteger(data?.recent30d)&&data.recent30d>=0
        &&data.recent30d<=data.totalInterested
        &&Array.isArray(data?.rows)&&data.rows.length<=50
        &&data.rows.length<=data.totalInterested
        &&data.rows.every((r:any)=>r&&UUID_RE.test(String(r.merchantId||""))
          &&typeof r.companyName==="string"&&r.companyName.length<=120
          &&typeof r.city==="string"&&r.city.length<=100
          &&typeof r.state==="string"&&r.state.length<=2
          &&["new_customers","local_visibility","new_area","unsure"].includes(r.goal)
          &&["unsure","upto_99","100_299","300_999","1000_plus"].includes(r.budgetBand)
          &&Number.isFinite(Date.parse(r.updatedAt||"")));
      if(!safe)throw new DomainError("ADS_DEMAND_INVALID",
        "A demanda de publicidade não pôde ser confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="growth-referral-review-queue"){
      const {data,error}=await admin.rpc("admin_growth_referral_review_queue_v1_230",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      if(data?.source!=="growth_referral_review_queue_v1_230"
        ||data.readOnly!==true||data.noPayout!==true
        ||data.rewardEligible!==false||!Array.isArray(data.rows)
        ||data.rows.length>50){
        throw new DomainError("GROWTH_REFERRAL_QUEUE_INVALID","Fila indisponível.",503);
      }
      return json(data,200,origin);
    }
    if(action==="growth-referral-review"){
      if(!["superadmin","compliance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente conformidade pode revisar indicações.",403);
      }
      const decision=String(body.decision??"");
      const reason=cleanText(body.reason,{min:12,max:800,name:"justificativa"});
      const evidenceReference=cleanText(body.evidenceReference,{max:160,name:"referência"});
      if(!["verified_identity","rejected","needs_evidence"].includes(decision)
        ||(decision==="verified_identity"&&evidenceReference.length<8)){
        throw new DomainError("INVALID_REFERRAL_REVIEW","Decisão ou comprovação inválida.",400);
      }
      // No identity/evidence booleans from the browser. SQL recomputes every
      // company, owner, code and inviter check from canonical database records.
      const {data,error}=await admin.rpc("admin_review_growth_referral_v1_230",{
        p_actor_user_id:user.id,
        p_application_id:uuid(body.applicationId,"application_id"),
        p_request_id:uuid(body.reviewRequestId,"review_request_id"),
        p_decision:decision,
        p_reason:reason,
        p_evidence_reference:evidenceReference||null
      });
      if(error)throw error;
      if(data?.recorded!==true||data.noPayout!==true||data.rewardEligible!==false){
        throw new DomainError("GROWTH_REFERRAL_REVIEW_INVALID","Resultado de revisão inválido.",503);
      }
      return json(data,200,origin);
    }
    if(action==="summary"){
      return json(await summary(admin,user.id),200,origin);
    }
    if(action==="finance-merchant-performance"){
      // Read only. The actor comes from the verified JWT, never from the POST body.
      // The RPC is already installed in the production database (V1.190),
      // and EXECUTE is restricted to service_role.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role||""))){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Este perfil não pode consultar o desempenho financeiro por revenda.",403);
      }
      const {data,error}=await admin.rpc("admin_finance_merchant_performance_v1_190",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      if(data?.source!=="database_complete_per_merchant"
        ||data?.rowLimit!==200||!Number.isSafeInteger(data?.totalMerchants)
        ||data.totalMerchants<0||!Array.isArray(data.rows)
        ||data.rows.length>200||data.rows.length>data.totalMerchants){
        throw new DomainError("MERCHANT_FINANCE_REPORT_UNVERIFIED",
          "A posição financeira por revenda não pôde ser verificada.",503);
      }
      return json(data,200,origin);
    }
    if(action==="finance-receipts-history"){
      // The RPC is service-role only; the authenticated actor comes from the JWT.
      // Finance-only allowlist is checked again inside PostgreSQL.
      if(!["superadmin","finance"].includes(String(adminAccess.admin_role||""))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Este perfil não pode consultar o histórico consolidado.",403);
      }
      const {data,error}=await admin.rpc("admin_finance_receipts_history_v1_188",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      if(data?.source!=="database_complete"||!Array.isArray(data?.monthly)||!data?.kindTotals){
        throw new DomainError("FINANCE_HISTORY_NOT_READY","Histórico financeiro não disponível. Atualize e confira a migração.",503);
      }
      const {data:platformReceipts,error:netError}=await admin.rpc("admin_platform_receipt_net_summary",{
        p_actor_user_id:user.id
      });
      if(netError||platformReceipts?.source!=="platform_receipt_net_summary"||
        platformReceipts.readOnly!==true||platformReceipts.merchantFundsIncluded!==false||
        platformReceipts.accountBalanceVerified!==false||!Array.isArray(platformReceipts.rows))
        throw new DomainError("PLATFORM_NET_HISTORY_UNAVAILABLE","A conciliação dos recebimentos não pôde ser conferida. Atualize novamente.",503);
      return json({...data,platformReceipts},200,origin);
    }
    if(action==="sale-payment-history"){
      if(!["superadmin","finance","readonly"].includes(String(adminAccess.admin_role||""))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Este perfil não pode consultar pagamentos de vendas.",403);
      }
      return json(await financeSalePaymentHistory(admin,body),200,origin);
    }
    if(action==="search"){
      return json(await adminSearch(admin,body.query,String(adminAccess.admin_role||"superadmin")),200,origin);
    }
    if(action==="entity-detail"){
      return json(await adminEntityDetail(admin,body.entityType,body.entityId,String(adminAccess.admin_role||"superadmin")),200,origin);
    }
    if(action==="ads-return-closeout-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_RETURN_CLOSEOUT_ACCESS_DENIED","Acesso restrito à administração.",403);
      const {data,error}=await admin.rpc("admin_ads_return_feedback_closeout_v1_328",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_return_feedback_closeout_v1_328"||data.readOnly!==true||
        data.messagesSent!==0||data.independentDeliveryProof!==false||
        data.adsLive!==false||data.paymentCreated!==false||
        !Number.isSafeInteger(data.totalAttemptsDeclared)||data.totalAttemptsDeclared<0||
        !Number.isSafeInteger(data.awaitingMerchantFeedback)||data.awaitingMerchantFeedback<0||
        !Number.isSafeInteger(data.confirmedByMerchant)||data.confirmedByMerchant<0||
        !Number.isSafeInteger(data.disputedOrFollowupRequested)||data.disputedOrFollowupRequested<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!UUID_RE.test(String(r.merchantId||""))||
          !UUID_RE.test(String(r.originalContactId||""))||
          !UUID_RE.test(String(r.attemptContactId||""))||
          !["not_reached","conversation","followup_requested","not_interested"].includes(r.attemptOutcome)||
          !["outdated","merchant_confirmed","merchant_disputed","merchant_requested_followup","awaiting_merchant_feedback"].includes(r.state)||
          typeof r.currentConsentAndLatestAttempt!=="boolean"||
          typeof r.attentionRequired!=="boolean"||r.independentlyVerified!==false||
          (r.feedbackResponse!==null&&!["contact_confirmed","contact_not_received","followup_needed"].includes(r.feedbackResponse))||
          (r.state==="merchant_confirmed"&&r.feedbackResponse!=="contact_confirmed")||
          (r.state==="outdated"&&r.currentConsentAndLatestAttempt!==false)))
        throw new DomainError("ADS_RETURN_CLOSEOUT_EVIDENCE_INVALID","Avaliações dos retornos não confirmadas.",503);
      return json(data,200,origin);
    }
    if(action==="ads-return-execution-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_RETURN_EXECUTION_READ_DENIED","Acesso restrito à administração.",403);
      const {data,error}=await admin.rpc("admin_ads_return_execution_read_v1_327",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_return_execution_v1_327"||data.readOnly!==true||
        data.automaticMessagesSent!==0||data.independentDeliveryProof!==false||
        data.adsLive!==false||data.paymentCreated!==false||
        !Number.isSafeInteger(data.totalPlans)||data.totalPlans<0||
        !Number.isSafeInteger(data.scheduledPlans)||data.scheduledPlans<0||
        !Number.isSafeInteger(data.attemptsDeclared)||data.attemptsDeclared<0||
        !Number.isSafeInteger(data.followupsDue)||data.followupsDue<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!UUID_RE.test(String(r.merchantId||""))||
          !UUID_RE.test(String(r.contactRequestId||""))||
          !["scheduled","canceled","attempt_recorded"].includes(r.status)||
          typeof r.consentCurrent!=="boolean"||
          r.attemptIndependentlyVerified!==false||
          !Number.isSafeInteger(r.version)||r.version<1||
          typeof r.internalNote!=="string"||r.internalNote.length<20||r.internalNote.length>240||
          (r.status==="attempt_recorded"&&(
            !UUID_RE.test(String(r.attemptRequestId||""))||
            !["not_reached","conversation","followup_requested","not_interested"].includes(r.attemptOutcome)||
            typeof r.attemptReportedAt!=="string"))))
        throw new DomainError("ADS_RETURN_EXECUTION_UNVERIFIED","Histórico de tentativas não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-feedback-returns-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_RETURN_READ_DENIED","Acompanhamento restrito à administração.",403);
      const {data,error}=await admin.rpc("admin_ads_feedback_returns_read_v1_326",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_feedback_returns_v1_326"||data.readOnly!==true||
        data.messagesSent!==0||data.contactPerformed!==false||data.deliveryProven!==false||
        data.adsLive!==false||data.paymentCreated!==false||
        !Number.isSafeInteger(data.totalPlans)||data.totalPlans<0||
        !Number.isSafeInteger(data.followupsDue)||data.followupsDue<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
         !UUID_RE.test(String(r.contactRequestId||""))||
         !["contact_not_received","followup_needed"].includes(r.feedbackResponse)||
         typeof r.consentCurrent!=="boolean"||
         !Number.isSafeInteger(r.assistanceVersion)||r.assistanceVersion<1||
         (r.returnPlan!==null&&(!["scheduled","canceled"].includes(r.returnPlan?.status)||
           !Number.isSafeInteger(r.returnPlan.version)||r.returnPlan.version<1||
           typeof r.returnPlan.internalNote!=="string"||
           r.returnPlan.internalNote.length<20||r.returnPlan.internalNote.length>240))))
         throw new DomainError("ADS_RETURN_READ_UNVERIFIED","Retornos não confirmados pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-contact-feedback-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_FEEDBACK_ADMIN_DENIED","Respostas comerciais restritas à administração.",403);
      const {data,error}=await admin.rpc("admin_ads_contact_feedback_read_v1_325",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_contact_feedback_v1_325"||data.readOnly!==true||
        data.messagesSent!==0||data.deliveryProven!==false||
        data.adsLive!==false||data.paymentCreated!==false||
        !Number.isSafeInteger(data.totalMerchantFeedback)||data.totalMerchantFeedback<0||
        !Number.isSafeInteger(data.awaitingMerchantFeedback)||data.awaitingMerchantFeedback<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>{
          if(!UUID_RE.test(String(x?.merchantId||""))||
             !Number.isSafeInteger(x.assistanceVersion)||x.assistanceVersion<1||
             typeof x.currentConsent!=="boolean")return true;
          const c=x.lastContact;
          if(c===null)return false;
          if(!c||!UUID_RE.test(String(c.contactRequestId||""))||
            !["not_reached","conversation","followup_requested","not_interested"].includes(c.reportedOutcome))
            return true;
          const feedback=c.merchantFeedback;
          return feedback!==null&&(!feedback||feedback.merchantDeclared!==true||
            !["contact_confirmed","contact_not_received","followup_needed"].includes(feedback.response));
        }))
        throw new DomainError("ADS_FEEDBACK_ADMIN_UNVERIFIED","Respostas das revendas não confirmadas.",503);
      return json(data,200,origin);
    }
    if(action==="ads-contact-reports-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_CONTACTS_ADMIN_DENIED","Acompanhamentos restritos aos administradores.",403);
      const {data,error}=await admin.rpc("admin_ads_contacts_read_v1_324",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_contacts_v1_324"||data.readOnly!==true||
        data.automatedMessagesSent!==0||data.deliveryIndependentlyVerified!==false||
        data.noAutomaticOutreach!==true||data.adsLive!==false||data.paymentCreated!==false||
        !Number.isSafeInteger(data.totalManualReports)||data.totalManualReports<0||
        !Number.isSafeInteger(data.followupsDue)||data.followupsDue<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!UUID_RE.test(String(x.merchantId||""))||
         !Number.isSafeInteger(x.assistanceVersion)||x.assistanceVersion<1||
         !["requested","triaged","closed","withdrawn"].includes(x.status)||
         !["whatsapp","phone","email"].includes(x.preferredChannel)||
         typeof x.consentCurrent!=="boolean"||
         !Number.isSafeInteger(x.attemptsCount)||x.attemptsCount<0||
         (x.lastAttempt!==null&&(!["not_reached","conversation","followup_requested","not_interested"].includes(x.lastAttempt?.outcome)||
           !["whatsapp","phone","email"].includes(x.lastAttempt.channel)||
           typeof x.lastAttempt.note!=="string"||x.lastAttempt.note.length<20||
           x.lastAttempt.note.length>240||x.lastAttempt.independentlyVerified!==false))))
        throw new DomainError("ADS_CONTACTS_READ_INVALID","Histórico de contatos não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-assistance-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADS_ASSISTANCE_ADMIN_DENIED","Solicitações comerciais restritas aos administradores.",403);
      const {data,error}=await admin.rpc("admin_ads_assistance_read_v1_323",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_assistance_v1_323"||data.readOnly!==true||
        data.messagesSent!==0||data.contactPerformed!==false||
        data.adsLive!==false||data.paymentCreated!==false||data.noAutomaticOutreach!==true||
        !Number.isSafeInteger(data.totalRequests)||data.totalRequests<0||
        !Number.isSafeInteger(data.openRequests)||data.openRequests<0||
        data.openRequests>data.totalRequests||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!UUID_RE.test(String(x.merchantId||""))||
          typeof x.merchantName!=="string"||x.merchantName.length>120||
          !["whatsapp","phone","email"].includes(x.channel)||
          typeof x.note!=="string"||x.note.length<20||x.note.length>240||
          !["requested","triaged","closed","withdrawn"].includes(x.status)||
          !Number.isSafeInteger(x.version)||x.version<1||
          typeof x.consentCurrent!=="boolean"||x.contactPerformed!==false||
          x.contactVerified!==false))
        throw new DomainError("ADS_ASSISTANCE_READ_UNVERIFIED","Fila comercial não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-leads-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Prospecção comercial restrita ao administrador autorizado.",403);
      const {data,error}=await admin.rpc("admin_ads_leads_v1_322",{p_actor:user.id});
      if(error)throw error;
      const states=new Set(["approved_for_planning","awaiting_review","merchant_inactive",
        "location_incomplete","city_changed","catalog_not_ready","draft_ready_to_submit",
        "needs_creative_changes","needs_creative"]);
      if(data?.source!=="admin_ads_leads_v1_322"||data.readOnly!==true||
        data.contactPerformed!==false||data.notificationSent!==false||
        data.paymentCreated!==false||data.adsLive!==false||data.noAutomaticOutreach!==true||
        !Number.isSafeInteger(data.totalOptedIn)||data.totalOptedIn<0||
        !Number.isSafeInteger(data.creativeApproved)||data.creativeApproved<0||
        !Number.isSafeInteger(data.preparingCreative)||data.preparingCreative<0||
        data.creativeApproved>data.totalOptedIn||data.preparingCreative>data.totalOptedIn||
        !Number.isFinite(Date.parse(String(data.snapshotAt||"")))||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!UUID_RE.test(String(x.merchantId||""))||
          typeof x.merchantName!=="string"||x.merchantName.length>120||
          !states.has(x.stage)||typeof x.city!=="string"||typeof x.state!=="string"||
          !Number.isSafeInteger(x.matchingActiveCatalogCount)||
          x.matchingActiveCatalogCount<0||x.marketingConsentInferred!==false||
          x.contactPerformed!==false))
        throw new DomainError("ADS_LEADS_EVIDENCE_UNVERIFIED",
          "Funil de revendas interessadas não confirmado pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-launch-readiness"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Diagnóstico comercial restrito aos administradores autorizados.",403);
      const {data,error}=await admin.rpc("admin_ads_launch_readiness_v1_320",{p_actor:user.id});
      if(error)throw error;
      const metricNames=[
        "creativesApproved","plansContactReady","merchantInterests","dossiersReviewed",
        "bilateralAcceptances","statementsIssued","checkoutsReady",
        "lastKnownApprovedPayments","staleApprovals24h","reversalsRecorded"
      ];
      if(data?.source!=="admin_ads_launch_readiness_v1_320"||
        data.readOnly!==true||data.noAutomaticActivation!==true||
        data.merchantBillingSeparate!==true||data.providerLookupPerformed!==false||
        data.publicAdsVerified!==false||data.verifiedRevenueCents!==null||
        data.staleApprovals24h>data.lastKnownApprovedPayments||
        !Number.isFinite(Date.parse(String(data.snapshotAt||"")))||
        ![data.publicEnabled,data.billingEnabled,data.verifiedDeliveryEnabled].every(v=>typeof v==="boolean")||
        metricNames.some(k=>!Number.isSafeInteger(data[k])||data[k]<0))
        throw new DomainError("ADS_LAUNCH_READINESS_UNVERIFIED",
          "Etapas e bloqueios comerciais não puderam ser confirmados no banco.",503);
      // A configured token is not an attestation of the account, payment, or live delivery.
      const token=String(Deno.env.get("ADS_MP_ACCESS_TOKEN")||"").trim();
      const seller=String(Deno.env.get("ADS_MP_SELLER_ID")||"").trim();
      const providerTokenConfigured=/^APP_USR-\S{20,}$/.test(token);
      const providerSellerConfigured=/^[0-9]{4,20}$/.test(seller);
      const explicitlyEnabled=Deno.env.get("ADS_MP_CHECKOUT_ENABLED")==="true";
      return json({...data,
        platformPspConfig:{explicitlyEnabled,providerTokenConfigured,
          providerSellerConfigured,canAttemptAuthenticatedLookup:
            explicitlyEnabled&&providerTokenConfigured&&providerSellerConfigured,
          liveAccountVerified:false,providerCharged:false}
      },200,origin);
    }
    if(action==="ads-psp-merchant-reviews"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso à revisão dos pagamentos Ads não autorizado.",403);
      const {data,error}=await admin.rpc("admin_ads_psp_review_requests_v1_319",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_psp_review_requests_v1_319"||data.readOnly!==true||
        data.paymentStateChanged!==false||data.automaticReconciliation!==false||
        data.adsLive!==false||data.merchantBillingSeparate!==true||
        !Number.isSafeInteger(data.totalRequests)||data.totalRequests<0||
        !Number.isSafeInteger(data.pendingRequests)||data.pendingRequests<0||
        data.pendingRequests>data.totalRequests||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!UUID_RE.test(String(x.merchantId||""))||
          !Number.isSafeInteger(x.checkoutVersion)||x.checkoutVersion<1||
          !Number.isSafeInteger(x.currentVersion)||x.currentVersion<1||
          typeof x.pending!=="boolean"||
          !["stale_approval","possible_reversal","refresh_due"].includes(x.reason)))
        throw new DomainError("ADS_EVIDENCE_ADMIN_INVALID","Fila de solicitações não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-psp-freshness-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Riscos de conciliação não autorizados.",403);
      const {data,error}=await admin.rpc("admin_ads_psp_freshness_v1_318",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_psp_freshness_v1_318"||
        data.readOnly!==true||data.snapshotOnly!==true||
        data.automaticReconciliation!==false||data.paymentStateChanged!==false||
        data.adsLive!==false||data.merchantBillingSeparate!==true||
        !Number.isSafeInteger(data.totalCheckouts)||data.totalCheckouts<0||
        !Number.isSafeInteger(data.needsReview)||data.needsReview<0||
        !Number.isSafeInteger(data.urgentCount)||data.urgentCount<0||
        !Number.isSafeInteger(data.staleApprovals)||data.staleApprovals<0||
        !Number.isSafeInteger(data.overdueUnconfirmed)||data.overdueUnconfirmed<0||
        !Number.isSafeInteger(data.stalledReservations)||data.stalledReservations<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.merchantId||""))||
          !Number.isSafeInteger(x.checkoutVersion)||x.checkoutVersion<1||
          !Number.isSafeInteger(x.amountCents)||x.amountCents<1000||
          ![1,2,3].includes(x.priority)||
          !["possible_reversal","activity_after_reversal",
            "stale_approved_verification","stalled_reservation",
            "overdue_unconfirmed_checkout","observed_approval_not_reconciled",
            "approval_due_for_refresh","informational"].includes(x.reason)||
          !["reserved","checkout_ready","payment_approved","payment_reversed"].includes(x.checkoutStatus)||
          typeof x.canRequestProviderCheck!=="boolean"||
          (x.paymentId!==null&&!/^[0-9]{5,30}$/.test(String(x.paymentId)))||
          (x.inboxPaymentId!==null&&!/^[0-9]{5,30}$/.test(String(x.inboxPaymentId)))||
          (x.hoursSinceVerified!==null&&
            (!Number.isSafeInteger(x.hoursSinceVerified)||x.hoursSinceVerified<0))))
        throw new DomainError("ADS_PSP_FRESHNESS_UNVERIFIED",
          "Evidências de revisão não confirmadas.",503);
      return json(data,200,origin);
    }
    if(action==="ads-mp-triage-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Priorização financeira não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_mp_triage_v1_317",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_mp_triage_v1_317"||data.readOnly!==true||
        data.adsLive!==false||data.automaticReconciliation!==false||
        data.providerSnapshotOnly!==true||data.paymentStateChanged!==false||
        data.refundsAlwaysRequireProviderCheck!==true||
        !Number.isSafeInteger(data.totalUniquePaymentObservations)||
        !Number.isSafeInteger(data.actionableObservations)||
        !Number.isSafeInteger(data.priorityOneObservations)||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.merchantId||""))||
         !/^[0-9]{5,30}$/.test(String(x.paymentId||""))||
         !/^[a-f0-9]{64}$/.test(String(x.eventKey||""))||
         !["possible_reversal","post_reversal_activity","approval_to_verify",
           "aligned_observation","check_latest_provider_state","informational"].includes(x.triage)||
         ![1,2,3].includes(x.priority)||typeof x.canRequestReconciliation!=="boolean"||
         !Number.isSafeInteger(x.amountCents)||x.amountCents<1000))
        throw new DomainError("ADS_MP_TRIAGE_UNVERIFIED",
          "Priorização de eventos não confirmada pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-mp-inbox-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta de eventos financeiros não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_mp_inbox_read_v1_316",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_mp_inbox_v1_316"||data.readOnly!==true||
        data.adsLive!==false||data.automaticReconciliation!==false||
        data.webhookCannotMarkPaid!==true||
        !Number.isSafeInteger(data.totalEvents)||data.totalEvents<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!x||!UUID_RE.test(String(x.merchantId||""))||
          !/^[0-9]{5,30}$/.test(String(x.paymentId||""))||
          !Number.isSafeInteger(x.amountCents)||x.amountCents<1000||
          !["reserved","checkout_ready","payment_approved","payment_reversed"].includes(x.checkoutStatus)||
          typeof x.providerStatus!=="string"||x.providerStatus.length<3))
        throw new DomainError("ADS_MP_INBOX_UNVERIFIED","Eventos de pagamento não confirmados no servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-psp-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso ao financeiro Ads negado.",403);
      const {data,error}=await admin.rpc("admin_ads_psp_read_v1_314",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_psp_v1_314"||data.readOnly!==true||
        data.adsLive!==false||data.merchantBillingSeparate!==true||
        data.refundReviewRequired!==true||
        !Number.isSafeInteger(data.totalCheckouts)||data.totalCheckouts<0||
        !Number.isSafeInteger(data.providerApprovedCount)||data.providerApprovedCount<0||
        !Number.isSafeInteger(data.providerApprovedGrossCents)||data.providerApprovedGrossCents<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((x:any)=>!UUID_RE.test(String(x.merchantId||""))||
          !/^[a-f0-9]{64}$/.test(String(x.documentSha256||""))||
          (x.checkout!==null&&(!["reserved","checkout_ready","payment_approved","payment_reversed"].includes(x.checkout?.status)||
          !Number.isSafeInteger(x.checkout.version)||x.checkout.version<1||
          !Number.isSafeInteger(x.checkout.amountCents)||x.checkout.amountCents<1000))))
        throw new DomainError("ADS_PSP_EVIDENCE_UNVERIFIED","Livro do provedor não confirmado.",503);
      return json({...data,platformPspConfigured:
        Deno.env.get("ADS_MP_CHECKOUT_ENABLED")==="true"&&
        /^APP_USR-\S{20,}$/.test(String(Deno.env.get("ADS_MP_ACCESS_TOKEN")||"").trim())&&
        /^[0-9]{4,20}$/.test(String(Deno.env.get("ADS_MP_SELLER_ID")||""))
      },200,origin);
    }
    if(action==="ads-receivables-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Leitura de cobranças Ads não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_receivables_read_v1_313",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_receivables_v1_313"||data.readOnly!==true||
        data.verifiedPayments!==0||data.collectedRevenueCents!==0||
        data.pspChargeCreated!==false||data.adsLive!==false||
        data.merchantBillingSeparate!==true||
        !Number.isSafeInteger(data.totalReceivables)||data.totalReceivables<0||
        !Number.isSafeInteger(data.issuedReceivables)||data.issuedReceivables<0||
        !Number.isSafeInteger(data.unverifiedReports)||data.unverifiedReports<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
         r.instrumentStatus!=="bilateral_accepted"||
         !/^[a-f0-9]{64}$/.test(String(r.sha256||""))||
         !Number.isSafeInteger(r.instrumentVersion)||r.instrumentVersion<3||
         !Number.isSafeInteger(r.amountCents)||r.amountCents<1000||
         !Number.isSafeInteger(r.dueDays)||r.dueDays<1||r.dueDays>30||
         !Number.isSafeInteger(r.paymentReportsUnverified)||r.paymentReportsUnverified<0||
         (r.receivable!==null&&(!["draft","issued","canceled"].includes(r.receivable?.status)||
           !Number.isSafeInteger(r.receivable.version)||r.receivable.version<1||
           !Number.isSafeInteger(r.receivable.amountCents)||
           r.receivable.currency!=="BRL"))))
        throw new DomainError("ADS_RECEIVABLE_EVIDENCE_INVALID","Cobranças não confirmadas no servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-instruments-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta de instrumentos não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_instruments_read_v1_312",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_instruments_v1_312"||data.readOnly!==true||
        data.noCharge!==true||data.adsLive!==false||data.paymentRequestsCreated!==0||
        data.deliveryVerified!==false||data.notIcpCertified!==true||
        !Number.isSafeInteger(data.totalInstruments)||data.totalInstruments<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          !Number.isSafeInteger(r.version)||r.version<1||
          typeof r.sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.sha256)||
          !["offered","merchant_accepted","bilateral_accepted"].includes(r.status)||
          r.document?.schema!=="ads-electronic-instrument-v1.312"||
          typeof r.document?.platformLegalName!=="string"||
          typeof r.document?.merchantLegalName!=="string"||
          !Number.isSafeInteger(r.document?.priceCents)))
        throw new DomainError("ADS_INSTRUMENT_EVIDENCE_INVALID","Instrumentos não confirmados pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-dossiers-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso ao dossiê comercial não autorizado.",403);
      const {data,error}=await admin.rpc("admin_ads_dossiers_read_v1_311",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_dossiers_v1_311"||data.readOnly!==true||
         data.noCharge!==true||data.adsLive!==false||data.contractsSigned!==0||
         data.revenueCents!==0||data.paymentRequestsCreated!==0||
         !Number.isSafeInteger(data.totalDossiers)||data.totalDossiers<0||
         !Array.isArray(data.rows)||data.rows.length>50||
         data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          !Number.isSafeInteger(r.version)||r.version<1||
          !Number.isSafeInteger(r.offerVersion)||r.offerVersion<1||
          !Number.isSafeInteger(r.priceCents)||r.priceCents<1000||r.priceCents>5000000||
          !Number.isSafeInteger(r.durationDays)||r.durationDays<7||r.durationDays>90||
          !Number.isSafeInteger(r.dueDays)||r.dueDays<1||r.dueDays>30||
          typeof r.serviceScope!=="string"||r.serviceScope.length<60||r.serviceScope.length>700||
          typeof r.cancellationTerms!=="string"||r.cancellationTerms.length<40||r.cancellationTerms.length>700||
          !["draft","shared_for_review","changes_requested","reviewed","withdrawn"].includes(r.status)))
        throw new DomainError("ADS_DOSSIER_READ_UNVERIFIED","Dossiês comerciais não confirmados.",503);
      return json(data,200,origin);
    }
    if(action==="ads-offers-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Leitura comercial não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_offers_read_v1_310",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_offers_v1_310"||data.readOnly!==true||
        data.noCharge!==true||data.adsLive!==false||data.contractsSigned!==0||
        data.revenueCents!==0||data.notifiedExternally!==false||
        !Number.isSafeInteger(data.totalOffers)||data.totalOffers<0||
        !Number.isSafeInteger(data.interestedResponses)||data.interestedResponses<0||
        data.interestedResponses>data.totalOffers||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          !["shared","interested","declined","withdrawn"].includes(r.status)||
          !Number.isSafeInteger(r.version)||r.version<1||
          !Number.isSafeInteger(r.planVersion)||r.planVersion<1||
          !Number.isSafeInteger(r.priceCents)||r.priceCents<1000||r.priceCents>5000000||
          !Number.isSafeInteger(r.durationDays)||r.durationDays<7||r.durationDays>90||
          typeof r.expired!=="boolean"))
        throw new DomainError("ADS_OFFERS_UNVERIFIED","Ofertas não confirmadas.",503);
      return json(data,200,origin);
    }
    // V1.916: institutional campaigns are a founder-only, no-money channel.
    if(action==="ads-institutional-read"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Campanhas institucionais são exclusivas do administrador principal.",403);
      const {data,error}=await admin.rpc("admin_ads_institutional_read_v1_916",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_institutional_read_v1_916"||
        data?.readOnly!==true||data?.billingEnabled!==false||
        data?.paymentCreated!==false||!Array.isArray(data?.rows)||
        data.rows.length>30||data.rows.some((x:any)=>!x||
          !UUID_RE.test(String(x.id||""))||
          !["approved","active","paused","ended"].includes(x.status)||
          !Number.isSafeInteger(x.version)||x.version<1||
          ![7,15,30].includes(x.durationDays)||
          ![100,500,1000].includes(x.viewLimit)||
          !Number.isSafeInteger(x.viewSignals)||x.viewSignals<0))
        throw new DomainError("ADS_INSTITUTIONAL_READ_INVALID",
          "Não foi possível confirmar as campanhas institucionais.",503);
      return json(data,200,origin);
    }
    if(action==="ads-institutional-manage"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o administrador principal pode alterar campanhas institucionais.",403);
      const decision=String(body.decision||"");
      const create=decision==="create";
      const campaignId=String(body.campaignId||"");
      const requestId=String(body.requestId||"");
      const reason=String(body.reason||"").trim();
      const template=String(body.template||"");
      const version=body.expectedVersion;
      const duration=body.durationDays,limit=body.viewLimit;
      if(!["create","publish","pause","resume","end"].includes(decision)||
        reason.length<12||reason.length>500||
        (create&&(!UUID_RE.test(requestId)||campaignId||
          !["home","benefits","services"].includes(template)||
          ![7,15,30].includes(duration)||![100,500,1000].includes(limit)))||
        (!create&&(!UUID_RE.test(campaignId)||requestId||template||
          !Number.isSafeInteger(version)||version<1||
          duration!=null||limit!=null)))
        throw new DomainError("ADS_INSTITUTIONAL_ACTION_INVALID",
          "Escolha uma modalidade e confirme a decisão.",400);
      const {data,error}=await admin.rpc("admin_ads_institutional_manage_v1_916",{
        p_actor:user.id,p_action:decision,p_campaign:create?null:campaignId,
        p_expected_version:create?null:version,
        p_request:create?requestId:null,p_template:create?template:null,
        p_duration_days:create?duration:null,p_view_limit:create?limit:null,
        p_reason:reason
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_institutional_manage_v1_916"||
        data?.billingEnabled!==false||data?.paymentCreated!==false||
        !UUID_RE.test(String(data.campaignId||""))||
        !["approved","active","paused","ended"].includes(data.status)||
        !Number.isSafeInteger(data.version)||data.version<1)
        throw new DomainError("ADS_INSTITUTIONAL_ACTION_UNVERIFIED",
          "Não foi possível confirmar a decisão institucional.",503);
      return json(data,200,origin);
    }
    if(action==="ads-independent-read"){
      if(!["superadmin","operations","compliance","finance"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso a campanhas independentes não autorizado.",403);
      const {data,error}=await admin.rpc("admin_ads_independent_read_v1_884",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_read_v1_884"||
         data?.billingEnabled!==false||data?.revenueCents!==0||
         data?.independentlyAuditedImpressions!==0||data?.readOnly!==true||
         typeof data?.deliveryEnabled!=="boolean"||
         !Array.isArray(data?.rows)||data.rows.length>50||
         data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.id||""))||
           !Number.isSafeInteger(r.version)||r.version<1||
           !Number.isSafeInteger(r.budgetCents)||
           ![1990,4990,9990,19990].includes(r.budgetCents)||
           !Number.isSafeInteger(r.reportedViewSignals)||r.reportedViewSignals<0||
           !["submitted","approved","active","paused","rejected","ended"].includes(r.status)))
        throw new DomainError("ADS_INDEPENDENT_READ_UNVERIFIED","Estado da publicidade não verificado.",503);
      const {data:gate,error:gateErr}=await admin.from("ads_independent_sales_controls_v1_886")
        .select("homologation_campaign_id,homologation_expires_at,version")
        .eq("singleton",true).maybeSingle();
      if(gateErr||!gate||gate.version!==data.fixedFeeSalesVersion)
        throw new DomainError("ADS_HOMOLOGATION_READ_UNVERIFIED",
          "Controle de homologação mudou. Atualize a área de campanhas.",503);
      if(body.ownedOnly===true){
        const own=await admin.from('ads_independent_campaigns_v1_884')
          .select('id,advertiser_name,title,description,destination_url,city,state,status,version,budget_cents,duration_days')
          .eq('owner_user_id',user.id).order('created_at',{ascending:false}).limit(30);
        if(own.error||!Array.isArray(own.data))
          throw new DomainError('ADS_OWNED_REVIEW_UNAVAILABLE','Não foi possível consultar os anúncios desta conta.',503);
        data.rows=own.data.map((row:any)=>({id:row.id,advertiser:row.advertiser_name,
          title:row.title,description:row.description,destination:row.destination_url,
          city:row.city,state:row.state,status:row.status,version:row.version,
          budgetCents:row.budget_cents,durationDays:row.duration_days}));
      }
      return json({...data,
        ownedOnly:body.ownedOnly===true,
        homologationCampaignId:gate.homologation_campaign_id,
        homologationExpiresAt:gate.homologation_expires_at},200,origin);
    }
    // V1.888: explicit superadmin, one-shot provider refund. An ambiguous POST
    // is NEVER repeated. Later calls are read-only provider reconciliation.
    if(action==="ads-independent-psp-preflight"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o administrador principal pode conferir a conta recebedora.",403);
      const [readiness,receiverAlignment,historicalCredit]=await Promise.all([
        independentAdsProviderReadiness((key:string)=>Deno.env.get(key)),
        inspectAdsReceiverAlignment((key:string)=>Deno.env.get(key)),
        admin.from("ads_credit_topups_v1_1097").select("status,collector_id,provider_payment_id,external_reference,amount_cents")
          .eq("status","approved").order("created_at",{ascending:false}).limit(1).maybeSingle()
      ]);
      const historicalReceiver=historicalCredit.error?{state:"unavailable"}:
        await inspectHistoricalAdsReceiver((key:string)=>Deno.env.get(key),historicalCredit.data);
      const {tokenConfigured,sellerConfigured,sellerVerified,checkoutConfigured,
        webhookConfigured,signedWebhookConfigured}=readiness;
      const {data:controls,error:controlsError}=await admin
        .from("ads_independent_sales_controls_v1_886")
        .select("sales_enabled,version").eq("singleton",true).maybeSingle();
      if(controlsError||!controls)
        throw new DomainError("ADS_PSP_CONTROLS_UNVERIFIED",
          "Não foi possível conferir as permissões de venda no banco.",503);
      // Reuse already-verified historical webhook facts; NEVER mistake Order
      // events for independent Ads payment webhooks or bank settlement.
      const [historic,approved,reversed]=await Promise.all([
        admin.from("payment_webhook_probes")
          .select("provider,status,verified_at,metadata,evidence_sha256,provider_request_id")
          .eq("provider","mercadopago").eq("status","verified")
          .contains("metadata",{topic:"order",action:"order.processed",
            signatureVerified:true,liveMode:true})
          .not("verified_at","is",null)
          .order("verified_at",{ascending:false}).limit(20),
        admin.from("ads_independent_payment_events_v1_886")
          .select("event_key",{count:"exact",head:true}).eq("provider_status","approved"),
        admin.from("ads_independent_payment_events_v1_886")
          .select("event_key",{count:"exact",head:true})
          .in("provider_status",["refunded","charged_back"])
      ]);
      if(historic.error||approved.error||reversed.error)
        throw new DomainError("ADS_PSP_EVIDENCE_READ_FAILED",
          "Não foi possível consultar o histórico financeiro verificado.",503);
      let existingEvidence;
      try{
        existingEvidence=summarizeIndependentAdsPspEvidence({
          historicalOrderRows:historic.data??[],
          approvedEventCount:approved.count??-1,
          reversalEventCount:reversed.count??-1
        });
      }catch{
        throw new DomainError("ADS_PSP_EVIDENCE_INVALID",
          "Os registros financeiros não passaram pela conferência de integridade.",503);
      }
      return json({
        source:"ads_independent_psp_preflight_v1_890",
        credentialMode:readiness.credentialMode,
        readOnly:true,tokenConfigured,sellerConfigured,
        sellerVerified,checkoutConfigured,webhookConfigured,
        signedWebhookConfigured,
        canonicalReceiverState:receiverAlignment.state,
        historicalReceiverState:historicalReceiver.state,
        readyForFinancialHomologation:receiverAlignment.state==="same_receiver"&&tokenConfigured&&sellerVerified&&
          checkoutConfigured&&webhookConfigured&&signedWebhookConfigured,
        liveWebhookDeliveryVerified:false,realPaymentHomologated:false,
        realRefundHomologated:false,
        ...existingEvidence,
        salesEnabled:controls.sales_enabled===true,
        salesVersion:controls.version,
        verifiedAt:new Date().toISOString(),
        paymentsCreated:0
      },200,origin);
    }
    if(action==="ads-independent-refund-provider"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Reembolso pelo provedor restrito ao administrador principal.",403);
      const operation=String(body.operation||"");
      const caseId=String(body.caseId||"");
      const version=body.expectedVersion;
      const reason=String(body.reason||"").trim();
      const confirmation=String(body.confirmation||"");
      if(!["execute","verify"].includes(operation)||!UUID_RE.test(caseId)||
        !Number.isSafeInteger(version)||version<1||
        reason.length<12||reason.length>500||
        (operation==="execute"&&confirmation!=="DEVOLVER"))
        throw new DomainError("ADS_REFUND_CONFIRMATION_REQUIRED",
          "Confirme DEVOLVER, o caso, a versão e a justificativa.",400);
      // Refunds remain available even when new paid campaigns are disabled.
      let credentials;
      try{
        credentials=await verifyIndependentAdsSeller(
          independentAdsCredentialConfig((key:string)=>Deno.env.get(key)));
      }catch{
        throw new DomainError("ADS_REFUND_SELLER_UNVERIFIED",
          "Não foi possível confirmar a conta recebedora. Nenhum reembolso foi enviado.",503);
      }
      const {token,sellerId}=credentials;
      const {data:reserved,error:reserveError}=await admin.rpc(
        "admin_ads_independent_refund_execution_v1_888",{
          p_actor:user.id,p_case:caseId,p_expected_version:version,
          p_operation:operation,p_reason:reason
        });
      if(reserveError)throw reserveError;
      if(reserved?.source!=="admin_ads_independent_refund_execution_v1_888"||
        reserved.caseId!==caseId||
        !Number.isSafeInteger(reserved.amountCents)||
        ![1990,4990,9990,19990].includes(reserved.amountCents)||
        !/^[0-9]{5,30}$/.test(String(reserved.paymentId||""))||
        !/^tamao-ads-ind-[0-9a-f]{32}$/.test(String(reserved.externalReference||""))||
        String(reserved.collectorId||"")!==sellerId)
        throw new DomainError("ADS_REFUND_CASE_PROOF_MISMATCH",
          "Pagamento original não corresponde à conta recebedora.",403);
      const paymentId=String(reserved.paymentId);
      const reference=String(reserved.externalReference);
      const fetchPayment=async()=>{
        const response=await mercadoPagoFetch("/v1/payments/"+paymentId,
          {accessToken:token,timeoutMs:8000});
        if(!response.ok)throw new DomainError("ADS_REFUND_PROVIDER_LOOKUP_FAILED",
          "Não foi possível confirmar o pagamento diretamente no Mercado Pago.",503);
        const p:any=await readMercadoPagoJson(response);
        if(String(p?.id??"")!==paymentId||
          String(p?.external_reference??"")!==reference||
          String(p?.collector_id??p?.collector?.id??"")!==sellerId||
          p?.live_mode!==true||String(p?.currency_id??"")!=="BRL"||
          moneyToCents(p?.transaction_amount)!==reserved.amountCents)
          throw new DomainError("ADS_REFUND_PROVIDER_MISMATCH",
            "Identificador, recebedor, moeda, valor ou ambiente do pagamento divergem.",403);
        return p;
      };
      let payment=await fetchPayment();
      let providerStatus=String(payment?.status||"");
      let providerDetail=String(payment?.status_detail||"");
      let sentToProvider=false;
      // Even with an idempotency key, forbid a second POST if the first
      // provider response was lost. Operators may only VERIFY afterwards.
      if(operation==="execute"&&reserved.created===true&&providerStatus==="approved"&&
         providerDetail==="accredited"&&
         (!Array.isArray(payment?.refunds)||payment.refunds.length===0)){
        const approvedAt=Date.parse(String(payment?.date_approved||""));
        if(!Number.isFinite(approvedAt)||approvedAt>Date.now()||
           Date.now()-approvedAt>179*24*60*60*1000)
          throw new DomainError("ADS_REFUND_OUTSIDE_AUTOMATION_WINDOW",
            "O pagamento precisa de revisão manual do prazo para devolução.",409);
        const refundIdempotency=String(reserved.idempotencyKey||"");
        if(!/^tamao-ads-ind-refund-[0-9a-f]{32}$/.test(refundIdempotency))
          throw new DomainError("ADS_REFUND_IDEMPOTENCY_MISSING",
            "Reserva do reembolso não possui chave segura.",503);
        try{
          const response=await mercadoPagoFetch("/v1/payments/"+paymentId+"/refunds",{
            accessToken:token,method:"POST",idempotencyKey:refundIdempotency,body:{},timeoutMs:8000
          });
          sentToProvider=true;
          // HTTP success is NOT money proof; query original payment again.
          // HTTP failure/timeout is ambiguous and MUST NOT trigger another POST.
          if(!response.ok){
            return json({source:"admin_ads_independent_refund_provider_v1_888",
              reviewRequired:true,attemptReserved:true,
              providerRefundVerified:false,postRepeated:false,
              message:"Provedor não confirmou a devolução. Use Verificar, sem repetir o envio."},202,origin);
          }
        }catch{
          return json({source:"admin_ads_independent_refund_provider_v1_888",
            reviewRequired:true,attemptReserved:true,
            providerRefundVerified:false,postRepeated:false,
            message:"Resultado da devolução ambíguo. Use Verificar no provedor, sem reenviar."},202,origin);
        }
        payment=await fetchPayment();
        providerStatus=String(payment?.status||"");
        providerDetail=String(payment?.status_detail||"");
      }
      if(providerStatus!=="refunded"){
        return json({source:"admin_ads_independent_refund_provider_v1_888",
          reviewRequired:true,attemptReserved:reserved.attemptExists===true,
          providerRefundVerified:false,postRepeated:false,
          providerStatus:providerStatus.slice(0,48),
          message:operation==="verify"?
            "Reembolso integral ainda não confirmado pelo provedor.":
            "Reembolso não comprovado; somente a verificação poderá concluir o protocolo."},200,origin);
      }
      if(providerDetail.length>120)throw new DomainError("ADS_REFUND_DETAIL_INVALID",
        "O provedor retornou detalhe de pagamento inválido.",503);
      // A fresh GET in the official provider, not a browser claim, verifies refund.
      const eventKey=await sha256Hex("ads888-refund|"+caseId+"|"+paymentId+"|"+
        providerStatus+"|"+providerDetail);
      const {data:fact,error:factError}=await admin.rpc(
        "ads_independent_payment_fact_v1_886",{
          p_event_key:eventKey,p_external_reference:reference,p_payment_id:paymentId,
          p_collector_id:sellerId,p_amount_cents:reserved.amountCents,
          p_currency:"BRL",p_provider_status:providerStatus,
          p_status_detail:providerDetail,p_live_mode:true
        });
      if(factError)throw factError;
      if(fact?.source!=="ads_independent_payment_fact_v1_886"||
         fact?.status!=="payment_reversed"||fact?.autoPublished!==false)
        throw new DomainError("ADS_REFUND_LEDGER_UNCONFIRMED",
          "Provedor confirmou a devolução, mas a conciliação interna não foi confirmada.",503);
      const {data:review,error:reviewError}=await admin.rpc(
        "admin_ads_independent_refund_action_v1_887",{
          p_actor:user.id,p_case:caseId,p_expected_version:version,
          p_operation:"record_provider_reversal",p_reason:reason
        });
      if(reviewError)throw reviewError;
      if(review?.source!=="admin_ads_independent_refund_action_v1_887"||
         review?.status!=="provider_reversed"||review?.moneyMoved!==false||
         review?.caseId!==caseId)
        throw new DomainError("ADS_REFUND_CASE_UNCONFIRMED",
          "Estorno verificado, mas conclusão do caso não confirmada.",503);
      const {data:done,error:doneError}=await admin.rpc(
        "admin_ads_independent_refund_execution_complete_v1_888",{
          p_actor:user.id,p_case:caseId,p_expected_version:review.version
        });
      if(doneError)throw doneError;
      if(done?.source!=="admin_ads_independent_refund_execution_complete_v1_888"||
         done?.moneyMoved!==false)
        throw new DomainError("ADS_REFUND_RECORD_INVALID",
          "Registro interno da conclusão ainda não foi confirmado.",503);
      return json({source:"admin_ads_independent_refund_provider_v1_888",
        caseId,providerRefundVerified:true,providerStatus:"refunded",
        reviewRequired:false,postRepeated:false,sentToProvider,
        bankCreditVerified:false,caseStatus:"provider_reversed"},200,origin);
    }
    if(action==="ads-independent-refunds-read"){
      if(!["superadmin","operations","finance","compliance"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Solicitações de reembolso não autorizadas.",403);
      const {data,error}=await admin.rpc("admin_ads_independent_refunds_read_v1_887",{
        p_actor:user.id
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_refunds_read_v1_887"||
        data?.readOnly!==true||data?.refundMoneyMoved!==false||
        !Array.isArray(data.rows)||data.rows.length>50)
        throw new DomainError("ADS_REFUNDS_READ_UNVERIFIED","Reembolsos não confirmados.",503);
      return json(data,200,origin);
    }
    if(action==="ads-independent-refunds-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode revisar pedidos.",403);
      const caseId=String(body.caseId||"");
      const operation=String(body.operation||"");
      const version=body.expectedVersion;
      const reason=String(body.reason||"").trim();
      if(!UUID_RE.test(caseId)||!["review","record_provider_reversal"].includes(operation)||
        !Number.isSafeInteger(version)||version<1||reason.length<12||reason.length>500)
        throw new DomainError("ADS_REFUND_ACTION_INVALID","Revisão ou justificativa inválida.",400);
      const {data,error}=await admin.rpc("admin_ads_independent_refund_action_v1_887",{
        p_actor:user.id,p_case:caseId,p_expected_version:version,
        p_operation:operation,p_reason:reason
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_refund_action_v1_887"||
        data?.moneyMoved!==false||data?.caseId!==caseId)
        throw new DomainError("ADS_REFUND_ACTION_UNVERIFIED","A decisão não foi confirmada.",503);
      return json(data,200,origin);
    }
    // V1.892: one named, approved REAL test at R$19.90, without public sales.
    if(action==="ads-independent-homologation-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Apenas o administrador principal pode autorizar testes financeiros.",403);
      const enabled=body.enabled;
      const campaign=String(body.campaignId||"");
      const version=body.expectedVersion;
      const reason=String(body.reason||"").trim();
      const confirmation=String(body.confirmation||"").trim();
      if(typeof enabled!=="boolean"||!Number.isSafeInteger(version)||version<1||
         reason.length<12||reason.length>500||
         (enabled&&(!UUID_RE.test(campaign)||confirmation!=="HOMOLOGAR"))||
         (!enabled&&(campaign||confirmation!=="CANCELAR")))
        throw new DomainError("ADS_HOMOLOGATION_INVALID",
          "Confira campanha, versão, justificativa e confirmação.",400);
      if(enabled){
        const config=independentAdsCredentialConfig((key:string)=>Deno.env.get(key));
        if(!config.checkoutConfigured||!config.webhookConfigured||!config.tokenConfigured||
          !config.sellerConfigured||!config.signedWebhookConfigured)
          throw new DomainError("ADS_HOMOLOGATION_PSP_NOT_CONFIGURED",
            "A conexão de produção do Mercado Pago e o webhook assinado precisam estar disponíveis.",503);
        try{await verifyIndependentAdsSeller(config)}catch{
          throw new DomainError("ADS_HOMOLOGATION_SELLER_UNVERIFIED",
            "O Mercado Pago não confirmou a conta recebedora. Nenhuma cobrança autorizada.",503);
        }
      }
      const {data,error}=await admin.rpc("admin_ads_independent_homologation_v1_892",{
        p_actor:user.id,p_campaign:enabled?campaign:null,p_enabled:enabled,
        p_expected_version:version,p_reason:reason,p_confirmation:confirmation
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_homologation_v1_892"||
         data?.salesEnabled!==false||data?.billingEnabled!==false||
         data?.newChargesCreated!==false||
         data?.homologationAuthorized!==enabled)
        throw new DomainError("ADS_HOMOLOGATION_READBACK_INVALID",
          "Não foi possível conferir a autorização do teste.",503);
      return json(data,200,origin);
    }
    if(action==="ads-independent-sales-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode alterar vendas de publicidade.",403);
      const enabled=body.enabled;
      const version=body.expectedVersion;
      const reason=String(body.reason||"").trim();
      if(typeof enabled!=="boolean"||!Number.isSafeInteger(version)||version<1||
        reason.length<12||reason.length>500)
        throw new DomainError("ADS_SALES_INVALID_ACTION","Atualize a versão e informe justificativa.",400);
      if(enabled){
        const config=independentAdsCredentialConfig((key:string)=>Deno.env.get(key));
        if(!config.checkoutConfigured||!config.webhookConfigured||!config.tokenConfigured||
          !config.sellerConfigured||!config.signedWebhookConfigured)
          throw new DomainError("ADS_SALES_PSP_NOT_CONFIGURED",
            "A conexão de produção do Mercado Pago e o webhook assinado precisam estar disponíveis.",503);
        try{await verifyIndependentAdsSeller(config)}catch{
          throw new DomainError("ADS_SALES_SELLER_UNVERIFIED",
            "O Mercado Pago não confirmou a conta recebedora. Nenhuma cobrança autorizada.",503);
        }
      }
      const {data,error}=await admin.rpc("admin_ads_independent_sales_toggle_v1_886",{
        p_actor:user.id,p_enabled:enabled,p_expected_version:version,p_reason:reason
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_sales_toggle_v1_886"||
        data?.salesEnabled!==enabled||data?.newChargesCreated!==false)
        throw new DomainError("ADS_SALES_CONTROL_UNVERIFIED","Controle comercial não confirmado pelo servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-independent-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode autorizar anúncios.",403);
      const decision=String(body.decision||"");
      if(!["approve","publish","pause","resume","end","reject","enable_delivery","disable_delivery"].includes(decision))
        throw new DomainError("ADS_INVALID_ACTION","Ação de campanha não permitida.",400);
      const campaign=String(body.campaignId||"");
      const controlAction=decision==="enable_delivery"||decision==="disable_delivery";
      if((!controlAction&&!UUID_RE.test(campaign))||(controlAction&&campaign))
        throw new DomainError("ADS_INVALID_CAMPAIGN","Identificador de campanha inválido.",400);
      if(!controlAction&&(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1))
        throw new DomainError("ADS_VERSION_REQUIRED","Atualize a versão da campanha.",400);
      const reason=String(body.reason||"").trim();
      if(reason.length<12||reason.length>500)
        throw new DomainError("ADS_REASON_REQUIRED","Informe um motivo de 12 a 500 caracteres.",400);
      const {data,error}=await admin.rpc("admin_ads_independent_action_v1_884",{
        p_actor:user.id,p_action:decision,p_campaign:controlAction?null:campaign,
        p_expected_version:controlAction?null:body.expectedVersion,p_reason:reason
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_independent_action_v1_884"||
         data?.billingEnabled!==false||data?.paymentCreated!==false)
        throw new DomainError("ADS_ADMIN_ACTION_UNVERIFIED","A ação não foi confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-sales-plans"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta de planos comerciais não autorizada.",403);
      const {data,error}=await admin.rpc("admin_ads_sales_plans_read_v1_309",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_ads_sales_plans_v1_309"||data.readOnly!==true||
        data.noCharge!==true||data.adsLive!==false||data.revenueCents!==0||
        data.contractsSigned!==0||data.independentlyMeasuredImpressions!==0||
        !Number.isSafeInteger(data.totalPlans)||data.totalPlans<0||
        !Number.isSafeInteger(data.approvedCreatives)||data.approvedCreatives<0||
        !Array.isArray(data.rows)||data.rows.length>50||
        data.rows.some((r:any)=>!r||!UUID_RE.test(String(r.merchantId||""))||
          typeof r.companyName!=="string"||r.companyName.length>120||
          typeof r.title!=="string"||r.title.length>80||
          typeof r.creativeEligible!=="boolean"||
          (r.creativeVersion!==null&&(!Number.isSafeInteger(r.creativeVersion)||r.creativeVersion<1))||
          !Number.isSafeInteger(r.version)||r.version<0||
          (r.stage!==null&&!["draft","ready_for_contact","paused","closed_lost"].includes(r.stage))||
          (r.priceCents!==null&&(!Number.isSafeInteger(r.priceCents)||r.priceCents<1000||r.priceCents>5000000))||
          (r.durationDays!==null&&(!Number.isSafeInteger(r.durationDays)||r.durationDays<7||r.durationDays>90))))
        throw new DomainError("ADS_SALES_PLANS_UNVERIFIED","Planos comerciais não confirmados.",503);
      return json(data,200,origin);
    }
    if(action==="commercial-intake-read"){
      if(!["superadmin","operations","readonly"].includes(String(adminAccess.admin_role||"")))
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta comercial não autorizada.",403);
      const {data,error}=await admin.rpc("admin_marketing_intake_read_v1_308",{p_actor:user.id});
      if(error)throw error;
      if(data?.source!=="admin_marketing_intake_v1_308"||data.readOnly!==true||
        data.adsPublicationEnabled!==false||data.couponSalesEnabled!==false||
        data.noMoneyMovement!==true||!Array.isArray(data.controls)||data.controls.length!==2||
        data.controls.some((r:any)=>!["ads_proposals","clube_proposals"].includes(r?.moduleKey)||
          typeof r.enabled!=="boolean"||!Number.isSafeInteger(r.version)||r.version<1))
        throw new DomainError("MARKETING_INTAKE_UNVERIFIED","Controle comercial não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="governance-gates"){
      // Explicit role guard even though the action is in the read-only allowlist.
      return json(await adminGovernanceGates(admin,String(adminAccess.admin_role||"")),200,origin);
    }
    if(action==="system-health"){
      return json(await adminSystemHealth(admin),200,origin);
    }
    if(action==="billing-provider-health"){
      // Studio has the same canonical receiver as all TAMÃO-owned revenue.
      // Keep the legacy billing-health response unchanged for other callers.
      if(body?.scope==="studio-central-receiver"){
        if(!["superadmin","finance"].includes(String(adminAccess.admin_role)))
          throw new DomainError("ADMIN_PERMISSION_DENIED","Acesso restrito à administração financeira.",403);
        if(Object.keys(body).length!==2)
          throw new DomainError("INVALID_REQUEST","Consulta financeira inválida.",400);
        const proof=await verifyPlatformMercadoPagoReceiver((key:string)=>Deno.env.get(key));
        return json({source:"studio_canonical_receiver_read_v1",provider:"mercadopago",
          state:proof.kind==="verified"?"verified":"review",checkedAt:new Date().toISOString(),
          readOnly:true,moneyMoved:false,commercialRelease:false},200,origin);
      }
      return json(await billingProviderHealth(admin),200,origin);
    }
    if(action==="finance-lab-live-readiness"||action==="finance-lab-live-check"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente superadmin pode consultar o Pix real controlado.",403);
      const result=action==="finance-lab-live-readiness"
        ?await adminFinanceLabLiveReadiness(admin,user.id)
        :await adminFinanceLabLiveCheck(admin,user.id,body);
      return json(result,200,origin);
    }
    if(action==="finance-lab-live-recover"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o superadmin pode recuperar um Pix do laboratório.",403);
      return json(await adminFinanceLabRecoverLivePix(admin,user.id,body),200,origin);
    }
    if(action==="finance-lab-live-pix"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente superadmin pode emitir Pix real controlado.",403);
      const result=await adminFinanceLabLivePix(admin,user.id,String(user.email||""),body,req);
      return json(result,result.ok===true?200:502,origin);
    }
    if(action==="finance-owned-billing-read"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Homologação financeira exclusiva do superadmin.",403);
      return json(await ownedBillingSnapshot(admin,user.id,String(body.merchantId||'')),200,origin);
    }
    if(action==="finance-homologation-modules"){
      if(String(adminAccess.admin_role)!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Homologação financeira exclusiva do superadmin.",403);
      return json(await adminFinanceHomologationModules(admin,user.id),200,origin);
    }
    if(action==="finance-lab-charge-diagnostics"){
      if(String(adminAccess.admin_role)!=="superadmin"){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas o superadmin pode diagnosticar cobranças.",403);
      }
      return json(await adminFinanceLabChargeDiagnostics(admin),200,origin);
    }
    if(action==="finance-lab-provider-verify"){
      if(String(adminAccess.admin_role)!=="superadmin"){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "Somente o superadmin pode consultar esta cobrança no provedor.",403);
      }
      return json(await adminFinanceLabVerifyProviderCharge(admin,user.id,body),200,origin);
    }
    if(action==="finance-lab-readiness"||action==="finance-lab-sandbox-check"){
      if(String(adminAccess.admin_role)!=="superadmin"){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas o superadmin pode consultar o laboratório.",403);
      }
      const result=action==="finance-lab-readiness"
        ?await adminFinanceLabReadiness(admin,user.id)
        :await adminFinanceLabCheckSandboxOrder(admin,user.id,body);
      return json(result,200,origin);
    }
    if(action==="finance-lab-sandbox-pix"){
      if(String(adminAccess.admin_role)!=="superadmin"){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Apenas o superadmin pode solicitar testes ao provedor.",403);
      }
      const result=await adminFinanceLabSandboxPix(admin,user.id,body,req);
      return json(result,result.ok?200:502,origin);
    }
    if(action==="audit-search"){
      return json(await adminAuditSearch(admin,body,String(adminAccess.admin_role||"superadmin")),200,origin);
    }
    if(action==="incident-list"){
      const data=await adminIncidentList(admin);
      if(adminAccess.admin_role==="readonly")
        return json({...data,incidents:(data.incidents??[]).map((x:any)=>({
          id:x.id,severity:x.severity,status:x.status,source:x.source,
          created_at:x.created_at,updated_at:x.updated_at
        }))},200,origin);
      return json(data,200,origin);
    }
    if(action==="merchant-payment-preflight"){
      const merchantId=uuid(body.merchantId,"merchant");
      const provider=String(body.provider??"mercadopago").trim().toLowerCase();
      if(!/^[a-z][a-z0-9_]{1,39}$/.test(provider)||provider==="manual"){
        throw new DomainError("PAYMENT_PROVIDER_INVALID","Provedor de pagamento inválido.",400);
      }
      return json(
        await merchantPaymentPreflight(admin,user.id,merchantId,provider),
        200,
        origin
      );
    }

    const idempotencyKey=String(req.headers.get("Idempotency-Key")??"").trim();
    if(idempotencyKey.length<12||idempotencyKey.length>120){
      throw new DomainError("INVALID_IDEMPOTENCY_KEY","Chave de idempotência obrigatória para mutações administrativas.",400);
    }

    if(action==="operational-alert-ack"){
      const source=String(body.source||"");
      const revision=Number(body.expectedRevision);
      if(!["incidents","support","finance","capture"].includes(source)||
         !Number.isSafeInteger(revision)||revision<1||revision>100000){
        throw new DomainError("INVALID_ALERT_ACK","Atribuição ou revisão inválida.",400);
      }
      // Postgres revalidates active admin, current revision, source role and ownership.
      const {data,error}=await admin.rpc("admin_ack_alert_followup_v1_214",{
        p_actor_id:user.id,p_source:source,p_expected_revision:revision
      });
      if(error)throw error;
      if(data?.source!=="server_authoritative"||
         !Number.isSafeInteger(data?.revision)||
         !Number.isFinite(Date.parse(String(data?.acknowledgedAt||"")))){
        throw new DomainError("ALERT_ACK_WRITE_FAILED","Ciência da atribuição não confirmada.",503);
      }
      return json(data,200,origin);
    }
    if(action==="operational-alert-followup"){
      const source=String(body.source||"");
      if(!["incidents","support","finance","capture"].includes(source)){
        throw new DomainError("INVALID_ALERT_SOURCE","Grupo operacional inválido.",400);
      }
      const ownerId=uuid(body.ownerId,"administrador responsável");
      const dueAt=new Date(String(body.dueAt||""));
      const status=String(body.followupStatus||"");
      const note=String(body.note||"").trim();
      const revision=Number(body.expectedRevision);
      if(!Number.isFinite(dueAt.getTime())||!["open","monitoring","closed"].includes(status)||
         note.length<6||note.length>240||!Number.isSafeInteger(revision)||
         revision<0||revision>100000){
        throw new DomainError("INVALID_ALERT_FOLLOWUP","Informe responsável, prazo e justificativa válidos.",400);
      }
      const {data,error}=await admin.rpc("admin_set_alert_followup_v1_211",{
        p_actor_id:user.id,p_source:source,p_owner_id:ownerId,
        p_due_at:dueAt.toISOString(),p_status:status,
        p_note:note,p_expected_revision:revision
      });
      if(error)throw error;
      if(data?.source!=="server_authoritative"||!Number.isSafeInteger(data?.revision)){
        throw new DomainError("ALERT_FOLLOWUP_WRITE_FAILED","Acompanhamento não confirmado.",503);
      }
      return json(data,200,origin);
    }
    if(action==="commercial-history-capture"){
      if(!["superadmin","operations"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente a administração comercial pode registrar o histórico.",403);
      }
      // One immutable server-computed snapshot per UTC hour across admins.
      // The idempotency header and DB uniqueness protect repeated taps.
      const {data,error}=await admin.rpc("admin_capture_city_commercial_history_v1_205",{
        p_actor_user_id:user.id
      });
      if(error)throw error;
      if(!data?.id||data?.source!=="server_authoritative"){
        throw new DomainError("COMMERCIAL_HISTORY_WRITE_FAILED","Histórico comercial não confirmado.",503);
      }
      return json(data,200,origin);
    }
    if(action==="prospect-crm"){
      const cnpj=String(body.cnpj||"").replace(/\D/g,"");
      if(!/^[0-9]{14}$/.test(cnpj))throw new DomainError("INVALID_PROSPECT_CNPJ","CNPJ inválido.",400);
      const version=Number(body.expectedVersion);
      if(!Number.isSafeInteger(version)||version<0)throw new DomainError("INVALID_PROSPECT_VERSION","Atualize a lista antes de salvar.",400);
      const status=String(body.status||"");
      if(!["uncontacted","contacted","interested","onboarding","partner","dismissed"].includes(status))
        throw new DomainError("INVALID_PROSPECT_STATUS","Etapa inválida.",400);
      const note=cleanText(body.note,{min:5,max:1000,name:"histórico da negociação"});
      const channel=String(body.contactChannel||"");
      if(channel&&!["phone","whatsapp","email","in_person"].includes(channel))
        throw new DomainError("INVALID_CONTACT_CHANNEL","Canal inválido.",400);
      let followUpDate:string|null=null;
      if(body.followUpDate!=null&&String(body.followUpDate).trim()){
        const day=String(body.followUpDate).trim();
        if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+"T15:00:00Z")))
          throw new DomainError("INVALID_FOLLOW_UP_DATE","Data inválida.",400);
        followUpDate=day+"T15:00:00Z";
      }
      const {data,error}=await admin.rpc("admin_update_anp_prospect",{
        p_actor_user_id:user.id,p_cnpj:cnpj,p_expected_version:version,
        p_next_status:status,p_note:note,p_follow_up_at:followUpDate,
        p_contact_channel:channel||null
      });
      if(error)throw error;
      return json(data,200,origin);
    }
    if(action==="prospect-invite"){
      if(!["superadmin","operations","compliance"].includes(String(adminAccess.admin_role))){
        throw new DomainError("ADMIN_PERMISSION_DENIED","Perfil não autorizado a convidar revendas.",403);
      }
      const cnpj=String(body.cnpj||"").replace(/\D/g,"");
      const inviteAction=String(body.inviteAction||"");
      if(!/^[0-9]{14}$/.test(cnpj)||!["issue","revoke"].includes(inviteAction)){
        throw new DomainError("INVALID_PROSPECT_INVITE_ACTION","Convite inválido.",400);
      }
      let tokenHash:string|null=null;
      let expiresAt:string|null=null;
      if(inviteAction==="issue"){
        const token=String(body.token||"").trim();
        if(!/^[A-Za-z0-9_-]{32,128}$/.test(token)){
          throw new DomainError("INVALID_PROSPECT_INVITE_TOKEN","Token inválido.",400);
        }
        tokenHash=await sha256Hex(token);
        const expiration=new Date(String(body.expiresAt||""));
        if(!Number.isFinite(expiration.getTime())||expiration.getTime()<=Date.now()+5*60*1000
           ||expiration.getTime()>Date.now()+30*24*60*60*1000){
          throw new DomainError("INVALID_PROSPECT_INVITE_EXPIRY","Validade inválida.",400);
        }
        expiresAt=expiration.toISOString();
      }
      const {data,error}=await admin.rpc("admin_anp_prospect_invite_action",{
        p_actor_user_id:user.id,p_cnpj:cnpj,p_action:inviteAction,
        p_token_hash:tokenHash,p_expires_at:expiresAt,p_rotate:body.rotate===true
      });
      if(error)throw error;
      return json(data,200,origin);
    }
    if(action==="city-notification-status"){
      const status=String(body.status||"");
      if(!["sent","skipped"].includes(status))throw new DomainError("INVALID_NOTIFICATION_ACTION","Status inválido.",400);
      const {data,error}=await admin.rpc("admin_handle_city_notification",{
        p_actor_user_id:user.id,
        p_notification_id:uuid(body.notificationId,"notification"),
        p_status:status,
        p_note:cleanText(body.note,{min:5,max:240,name:"justificativa"})
      });
      if(error)throw error;
      return json(data,200,origin);
    }
    // V1.315 — discover a payment from a platform-only external reference.
    // This action NEVER changes a payment state: reconciliation still calls
    // the provider's canonical GET /v1/payments/{id} and the V1.314 SQL gate.
    if(action==="ads-psp-discover"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Consulta automática de Ads restrita ao administrador principal.",403);
      const merchantId=uuid(body.merchantId,"merchantId");
      const token=String(Deno.env.get("ADS_MP_ACCESS_TOKEN")||"").trim();
      const sellerId=String(Deno.env.get("ADS_MP_SELLER_ID")||"").trim();
      if(Deno.env.get("ADS_MP_CHECKOUT_ENABLED")!=="true"||
        !/^APP_USR-\S{20,}$/.test(token)||!/^[0-9]{4,20}$/.test(sellerId))
        throw new DomainError("ADS_PSP_NOT_CONFIGURED",
          "A conta própria de TAMÃO Ads não está habilitada para consultas financeiras.",503);
      let identity:any;
      try{
        const response=await fetch("https://api.mercadolibre.com/users/me",{
          headers:{"Accept":"application/json","Authorization":"Bearer "+token},
          signal:AbortSignal.timeout(7000)
        });
        if(!response.ok)throw new Error("ADS_PSP_IDENTITY_HTTP");
        const raw=await response.text();
        if(raw.length>20000)throw new Error("ADS_PSP_IDENTITY_OVERSIZE");
        identity=JSON.parse(raw);
      }catch{
        throw new DomainError("ADS_PSP_SELLER_UNVERIFIED",
          "Não foi possível confirmar a identidade da conta recebedora.",503);
      }
      if(String(identity?.id||"")!==sellerId)
        throw new DomainError("ADS_PSP_SELLER_MISMATCH",
          "A conta Mercado Pago não é a conta TAMÃO Ads autorizada.",403);
      const found=await admin.rpc("admin_ads_psp_read_v1_314",{p_actor:user.id});
      if(found.error)throw found.error;
      if(found.data?.source!=="admin_ads_psp_v1_314"||
        found.data.adsLive!==false||found.data.merchantBillingSeparate!==true||
        !Array.isArray(found.data.rows))
        throw new DomainError("ADS_PSP_READBACK_INVALID","Livro de cobranças não confirmado.",503);
      const row=found.data.rows.find((x:any)=>x.merchantId===merchantId);
      const checkout=row?.checkout;
      if(!checkout||!["checkout_ready","payment_approved"].includes(checkout.status)||
        !/^tamao-ads-[0-9a-f]{32}-v[0-9]+$/.test(String(checkout.externalReference||""))||
        !Number.isSafeInteger(checkout.amountCents)||checkout.amountCents<1000||
        (checkout.status==="payment_approved"&&
          !/^[0-9]{5,30}$/.test(String(checkout.paymentId||""))))
        throw new DomainError("ADS_PSP_NO_VERIFIABLE_CHECKOUT",
          "Não existe checkout adequado à consulta automática.",409);
      const reference=String(checkout.externalReference);
      const base={source:"admin_ads_psp_discovery_v1_315",merchantId,
        externalReference:reference,adsLive:false,
        merchantBillingSeparate:true,providerEvidenceRecorded:false,
        checkedAt:new Date().toISOString()};
      let paymentId=String(checkout.paymentId||"");
      if(checkout.status==="checkout_ready"){
        let search:any;
        try{
          const path="/v1/payments/search?external_reference="+encodeURIComponent(reference)+
            "&limit=50&offset=0&sort=date_last_updated&criteria=desc";
          const response=await mercadoPagoFetch(path,{accessToken:token});
          search=await readMercadoPagoJson(response);
          if(!response.ok)throw new Error("ADS_PSP_SEARCH_HTTP");
        }catch{
          throw new DomainError("ADS_PSP_SEARCH_UNAVAILABLE",
            "Busca no Mercado Pago indisponível; nenhuma conclusão financeira foi registrada.",503);
        }
        const total=search?.paging?.total;
        if(!Number.isSafeInteger(total)||total<0||!Array.isArray(search?.results)||
          search.results.length>50)
          throw new DomainError("ADS_PSP_SEARCH_UNTRUSTED",
            "Resposta de busca incompleta ou inválida; é necessária conferência manual.",503);
        if(total===0&&search.results.length===0)
          return json({...base,status:"not_found",candidateCount:0,paymentId:null},200,origin);
        if(total!==1||search.results.length!==1)
          return json({...base,status:"manual_review",candidateCount:total,paymentId:null},200,origin);
        const candidate=search.results[0];
        paymentId=String(candidate?.id||"");
        if(!/^[0-9]{5,30}$/.test(paymentId)||
          candidate?.external_reference!==reference)
          throw new DomainError("ADS_PSP_SEARCH_REFERENCE_MISMATCH",
            "A referência encontrada não corresponde ao checkout. Nenhuma alteração foi feita.",409);
      }
      // Payment Search only finds candidates. Always refetch an exact payment ID.
      let payment:any;
      try{
        const response=await mercadoPagoFetch("/v1/payments/"+paymentId,{accessToken:token});
        payment=await readMercadoPagoJson(response);
        if(!response.ok)throw new Error("ADS_PSP_PAYMENT_HTTP");
      }catch{
        throw new DomainError("ADS_PSP_PAYMENT_LOOKUP_FAILED",
          "Não foi possível validar o pagamento individual no provedor.",503);
      }
      const status=String(payment?.status||"");
      const detail=String(payment?.status_detail||"");
      if(String(payment?.id||"")!==paymentId||
        String(payment?.collector_id??payment?.collector?.id??"")!==sellerId||
        payment?.external_reference!==reference||
        payment?.currency_id!=="BRL"||
        moneyToCents(payment?.transaction_amount)!==checkout.amountCents)
        throw new DomainError("ADS_PSP_DISCOVERY_MISMATCH",
          "ID, favorecido, moeda, referência ou valor divergem do contrato TAMÃO Ads.",403);
      const nextStatus=checkout.status==="checkout_ready"&&
          status==="approved"&&detail==="accredited"?"approval_candidate":
        checkout.status==="payment_approved"&&(
          ["refunded","charged_back"].includes(status)||
          (status==="approved"&&detail==="partially_refunded"))?"reversal_candidate":
        status==="approved"&&detail==="accredited"?"unchanged":"pending_or_review";
      return json({...base,status:nextStatus,paymentId:
        ["approval_candidate","reversal_candidate"].includes(nextStatus)?paymentId:null,
        candidateCount:1,providerStatus:status,providerDetail:detail},200,origin);
    }
    if(action==="ads-psp-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal pode gerar ou conferir checkout Ads.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),operation=String(body.operation||"");
      if(!["create","reconcile"].includes(operation))
        throw new DomainError("ADS_PSP_OPERATION_INVALID","Operação PSP não autorizada.",400);
      const token=String(Deno.env.get("ADS_MP_ACCESS_TOKEN")||"").trim();
      const sellerId=String(Deno.env.get("ADS_MP_SELLER_ID")||"").trim();
      if(Deno.env.get("ADS_MP_CHECKOUT_ENABLED")!=="true"||
        !/^APP_USR-\S{20,}$/.test(token)||!/^[0-9]{4,20}$/.test(sellerId))
        throw new DomainError("ADS_PSP_NOT_CONFIGURED",
          "A conta recebedora TAMÃO Ads não foi habilitada ou homologada. Nenhuma cobrança foi iniciada.",503);
      // Confirm that the platform account owns the credentials, never merchant OAuth tokens.
      let identity:any;
      try{
        const account=await fetch("https://api.mercadolibre.com/users/me",{
          headers:{"Accept":"application/json","Authorization":"Bearer "+token},
          signal:AbortSignal.timeout(7000)
        });
        if(!account.ok)throw new Error("ACCOUNT_CHECK_FAILED");
        const raw=await account.text();
        if(raw.length>20000)throw new Error("ACCOUNT_RESPONSE_OVERSIZE");
        identity=JSON.parse(raw);
      }catch{
        throw new DomainError("ADS_PSP_ACCOUNT_UNVERIFIED","Conta recebedora indisponível para validação.",503);
      }
      if(String(identity?.id||"")!==sellerId)
        throw new DomainError("ADS_PSP_SELLER_MISMATCH","A conta recebedora não corresponde à conta TAMÃO Ads autorizada.",403);
      if(operation==="create"){
        const read=await admin.rpc("admin_ads_psp_read_v1_314",{p_actor:user.id});
        if(read.error)throw read.error;
        const item=read.data?.rows?.find((x:any)=>x.merchantId===merchantId);
        if(item?.checkout){
          throw new DomainError("ADS_PSP_ALREADY_RESERVED",
           "Esta cobrança possui uma tentativa existente. Verifique o estado antes de prosseguir.",409);
        }
        if(item?.receivable?.status!=="issued"||
          !Number.isSafeInteger(item.receivable.version)||!Number.isSafeInteger(item.amountCents)||
          item.amountCents<1000)
          throw new DomainError("ADS_PSP_STATEMENT_NOT_ISSUED","Emita primeiro o demonstrativo comercial.",409);
        // An external preference must not outlive its signed commercial due date.
        const expiresAt=new Date(String(item.receivable.dueDate||"")+"T23:59:59-03:00");
        if(!Number.isFinite(expiresAt.getTime())||expiresAt.getTime()<=Date.now()){
          throw new DomainError("ADS_PSP_DUE_DATE_INVALID",
            "Vencimento do demonstrativo incompatível com a criação do checkout.",409);
        }
        // New own-revenue checkout only: retain historical reconciliation below.
        try{await assertAdsIssuanceReceiver((key:string)=>Deno.env.get(key),{token,sellerId});}
        catch{throw new DomainError("ADS_CANONICAL_RECEIVER_UNVERIFIED",
          "Confirme a conta recebedora central do TAMÃO. Nenhuma nova cobrança foi iniciada.",503);}
        const requestId=uuid(body.requestId,"requestId");
        const reserved=await admin.rpc("admin_ads_psp_action_v1_314",{
          p_actor:user.id,p_merchant:merchantId,p_operation:"reserve",
          p_expected_version:0,p_preference_id:null,p_checkout_url:null,
          p_collector_id:null,p_payment_data:null,p_request:requestId
        });
        if(reserved.error)throw reserved.error;
        if(reserved.data?.source!=="admin_ads_psp_action_v1_314"||
          reserved.data.status!=="reserved"||reserved.data.version!==1||
          !/^tamao-ads-[0-9a-f]{32}-v[0-9]+$/.test(reserved.data.externalReference))
          throw new DomainError("ADS_PSP_RESERVATION_UNVERIFIED","Reserva não confirmada.",503);
        // Persist reservation BEFORE calling PSP to prevent concurrent duplicate preferences.
        const next=await admin.rpc("admin_ads_psp_read_v1_314",{p_actor:user.id});
        const snapshot=next.data?.rows?.find((x:any)=>x.merchantId===merchantId);
        if(next.error||snapshot?.checkout?.status!=="reserved"||
          snapshot.checkout.externalReference!==reserved.data.externalReference||
          snapshot.checkout.amountCents!==item.amountCents)
          throw new DomainError("ADS_PSP_RESERVATION_READBACK_FAILED","Reserva gravada, sem autorização para envio ao provedor.",503);
        let preference:any;
        try{
          const response=await mercadoPagoFetch("/checkout/preferences",{
            accessToken:token,method:"POST",
            idempotencyKey:"ads-"+reserved.data.externalReference,
            body:{
              items:[{id:"tamao-ads-"+merchantId,title:"Publicidade TAMÃO Ads",
                quantity:1,currency_id:"BRL",unit_price:item.amountCents/100}],
              external_reference:reserved.data.externalReference,
              expires:true,
              expiration_date_from:new Date().toISOString(),
              expiration_date_to:expiresAt.toISOString(),
              back_urls:{success:"https://parceiro.tamao.com.br/",
                failure:"https://parceiro.tamao.com.br/",pending:"https://parceiro.tamao.com.br/"},
              auto_return:"approved"
            }
          });
          preference=await readMercadoPagoJson(response);
          if(!response.ok)throw new Error("PREFERENCE_HTTP_"+response.status);
        }catch{
          throw new DomainError("ADS_PSP_PREFERENCE_UNCONFIRMED",
            "Reserva mantida. O provedor não confirmou o checkout; a operação não será repetida automaticamente.",503);
        }
        const checkoutUrl=safeMercadoPagoUrl(preference?.init_point);
        const preferenceId=String(preference?.id||"");
        if(!checkoutUrl||!/^[A-Za-z0-9_-]{6,150}$/.test(preferenceId)||
          preference.external_reference!==reserved.data.externalReference||
          String(preference?.collector_id??"")!==sellerId||
          !Array.isArray(preference.items)||preference.items.length!==1||
          preference.items[0]?.currency_id!=="BRL"||
          preference.items[0]?.quantity!==1||
          moneyToCents(preference.items[0]?.unit_price)!==item.amountCents)
          throw new DomainError("ADS_PSP_PREFERENCE_EVIDENCE_INVALID",
            "Resposta do provedor não coincide com a reserva, que permanece bloqueada.",503);
        const saved=await admin.rpc("admin_ads_psp_action_v1_314",{
          p_actor:user.id,p_merchant:merchantId,p_operation:"attach",p_expected_version:1,
          p_preference_id:preferenceId,p_checkout_url:checkoutUrl,
          p_collector_id:sellerId,p_payment_data:null,p_request:crypto.randomUUID()
        });
        if(saved.error)throw saved.error;
        if(saved.data?.status!=="checkout_ready"||saved.data.version!==2)
          throw new DomainError("ADS_PSP_CHECKOUT_NOT_PERSISTED","Checkout criado, mas não confirmado no banco.",503);
        return json({source:"admin_ads_psp_create_v1_314",merchantId,status:"checkout_ready",
          externalReference:reserved.data.externalReference,noAdsPublication:true,
          paymentVerified:false,provider:"mercadopago"},200,origin);
      }
      const paymentId=String(body.paymentId||"").trim();
      if(!/^[0-9]{5,30}$/.test(paymentId))
        throw new DomainError("ADS_PSP_PAYMENT_ID_INVALID","Informe um identificador de pagamento válido.",400);
      const read=await admin.rpc("admin_ads_psp_read_v1_314",{p_actor:user.id});
      if(read.error)throw read.error;
      const entry=read.data?.rows?.find((x:any)=>x.merchantId===merchantId);
      const checkout=entry?.checkout;
      if(!checkout||!["checkout_ready","payment_approved","payment_reversed"].includes(checkout.status))
        throw new DomainError("ADS_PSP_CHECKOUT_NOT_READY","Checkout ainda não existe.",409);
      let payment:any;
      try{
        const response=await mercadoPagoFetch("/v1/payments/"+paymentId,{accessToken:token});
        payment=await readMercadoPagoJson(response);
        if(!response.ok)throw new Error("PAYMENT_LOOKUP_"+response.status);
      }catch{throw new DomainError("ADS_PSP_PROVIDER_LOOKUP_FAILED","Não foi possível confirmar o pagamento diretamente no provedor.",503);}
      const status=String(payment?.status||"");
      const detail=String(payment?.status_detail||"");
      const cents=moneyToCents(payment?.transaction_amount);
      if(String(payment?.id||"")!==paymentId||
        String(payment?.collector_id??payment?.collector?.id??"")!==sellerId||
        payment?.external_reference!==checkout.externalReference||
        payment?.currency_id!=="BRL"||cents!==checkout.amountCents)
        throw new DomainError("ADS_PSP_PAYMENT_MISMATCH","O pagamento não pertence a este checkout de publicidade.",403);
      const operationDb=status==="approved"&&detail==="accredited"&&checkout.status==="checkout_ready"
        ?"verify":status==="approved"&&detail==="accredited"&&checkout.status==="payment_approved"
        ?"refresh":((["refunded","charged_back"].includes(status)||
            (status==="approved"&&detail==="partially_refunded"))&&
            checkout.status==="payment_approved"?"reverse":null);
      if(!operationDb)throw new DomainError("ADS_PSP_PAYMENT_NOT_CONFIRMABLE",
        "O provedor não confirmou um novo pagamento integral aprovado ou um estorno correspondente.",409);
      const payload={payment_id:paymentId,status,status_detail:detail,
        external_reference:checkout.externalReference,
        collector_id:sellerId,currency_id:"BRL",amount_cents:String(cents)};
      const saved=operationDb==="refresh"
        ?await admin.rpc("admin_ads_psp_refresh_v1_318",{
          p_actor:user.id,p_merchant:merchantId,p_expected_version:checkout.version,
          p_payment_data:payload,p_request:uuid(body.requestId,"requestId")
        })
        :await admin.rpc("admin_ads_psp_action_v1_314",{
          p_actor:user.id,p_merchant:merchantId,p_operation:operationDb,
          p_expected_version:checkout.version,
          p_preference_id:null,p_checkout_url:null,p_collector_id:null,
          p_payment_data:payload,p_request:uuid(body.requestId,"requestId")
        });
      if(saved.error)throw saved.error;
      const nextState=operationDb==="reverse"?"payment_reversed":"payment_approved";
      if(saved.data?.source!==(operationDb==="refresh"
          ?"admin_ads_psp_refresh_v1_318":"admin_ads_psp_action_v1_314")||
        saved.data.status!==nextState||
        !Number.isSafeInteger(saved.data.version)||saved.data.version!==checkout.version+1||
        (operationDb==="refresh"&&(saved.data.providerRechecked!==true||
          saved.data.noNewCharge!==true||saved.data.adsLive!==false)))
        throw new DomainError("ADS_PSP_PAYMENT_NOT_PERSISTED","Prova do pagamento não foi persistida.",503);
      return json({source:"admin_ads_psp_reconcile_v1_314",merchantId,
        status:saved.data.status,paymentId,verifiedFromProvider:true,
        providerSnapshotRefreshed:operationDb==="refresh",adsLive:false,
        refundReviewRequired:true},200,origin);
    }
    if(action==="ads-contact-report"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADS_CONTACT_FOUNDER_ONLY","Somente o administrador principal registra contatos.",403);
      const merchantId=uuid(body.merchantId,"merchantId");
      const version=body.expectedVersion,channel=String(body.channel||""),
        outcome=String(body.outcome||"");
      if(!Number.isSafeInteger(version)||version<1||
        !["whatsapp","phone","email"].includes(channel)||
        !["not_reached","conversation","followup_requested","not_interested"].includes(outcome))
        throw new DomainError("ADS_CONTACT_INVALID","Pedido, canal ou resultado inválido.",400);
      const note=cleanText(body.note,{min:20,max:240,name:"nota de acompanhamento"});
      const next=body.nextFollowupOn==null?null:String(body.nextFollowupOn);
      if((outcome==="followup_requested"&&!/^\\d{4}-\\d{2}-\\d{2}$/.test(next||""))||
        (outcome!=="followup_requested"&&next!==null))
        throw new DomainError("ADS_CONTACT_FOLLOWUP_INVALID","Data de retorno inválida.",400);
      const {data,error}=await admin.rpc("admin_ads_contact_record_v1_324",{
        p_actor:user.id,p_merchant:merchantId,p_expected_assistance_version:version,
        p_channel:channel,p_outcome:outcome,p_note:note,
        p_next_followup_on:next,p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_contact_record_v1_324"||data.merchantId!==merchantId||
        data.outcome!==outcome||data.assistanceVersion!==version||
        data.recorded!==true||data.automatedMessageSent!==false||
        data.independentlyVerified!==false||data.adsLive!==false||data.paymentCreated!==false)
        throw new DomainError("ADS_CONTACT_RECORD_UNVERIFIED","Relato não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-feedback-return-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADS_RETURN_FOUNDER_ONLY","Somente o administrador principal organiza retornos.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),contactId=uuid(body.contactRequestId,"contactRequestId");
      const operation=String(body.operation||"");
      if(!["schedule","cancel"].includes(operation)||
        !Number.isSafeInteger(body.assistanceVersion)||body.assistanceVersion<1||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0)
        throw new DomainError("ADS_RETURN_ACTION_INVALID","Versão ou operação inválida.",400);
      const note=cleanText(body.note,{min:20,max:240,name:"nota de acompanhamento"});
      const dueOn=operation==="schedule"?String(body.dueOn||""):null;
      if(operation==="schedule"&&!/^\d{4}-\d{2}-\d{2}$/.test(dueOn||""))
        throw new DomainError("ADS_RETURN_DATE_INVALID","Escolha uma data de retorno válida.",400);
      const {data,error}=await admin.rpc("admin_ads_feedback_return_action_v1_326",{
        p_actor:user.id,p_merchant:merchantId,p_contact:contactId,
        p_assistance_version:body.assistanceVersion,p_operation:operation,
        p_expected_version:body.expectedVersion,p_due_on:dueOn,p_note:note,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_feedback_return_action_v1_326"||
        data.merchantId!==merchantId||data.contactRequestId!==contactId||
        data.status!==(operation==="schedule"?"scheduled":"canceled")||
        data.recorded!==true||!Number.isSafeInteger(data.version)||data.version<1||
        data.messageSent!==false||data.contactPerformed!==false||
        data.deliveryProven!==false||data.adsLive!==false||data.paymentCreated!==false)
        throw new DomainError("ADS_RETURN_ACTION_UNVERIFIED","Registro de retorno não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-assistance-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADS_ASSISTANCE_FOUNDER_ONLY","Somente o administrador principal altera a fila.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),operation=String(body.operation||"");
      if(!["triage","close"].includes(operation)||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1)
        throw new DomainError("ADS_ASSISTANCE_ACTION_INVALID","Ação ou versão inválida.",400);
      const reason=cleanText(body.reason,{min:12,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_ads_assistance_action_v1_323",{
        p_actor:user.id,p_merchant:merchantId,p_operation:operation,
        p_expected_version:body.expectedVersion,p_reason:reason,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_assistance_action_v1_323"||
        data.merchantId!==merchantId||
        data.status!==(operation==="triage"?"triaged":"closed")||
        !Number.isSafeInteger(data.version)||data.version<2||
        data.recorded!==true||data.messageSent!==false||
        data.contactPerformed!==false||data.adsLive!==false||
        data.paymentCreated!==false)
        throw new DomainError("ADS_ASSISTANCE_ACTION_UNVERIFIED","Etapa da fila não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-receivable-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal emite cobranças Ads.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),operation=String(body.operation||"");
      if(!["prepare","issue","cancel"].includes(operation)||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||
        !/^[a-f0-9]{64}$/.test(String(body.documentSha256||"")))
        throw new DomainError("ADS_RECEIVABLE_ACTION_INVALID","Versão ou identificador do contrato inválido.",400);
      const reason=cleanText(body.reason,{min:12,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_ads_receivable_action_v1_313",{
        p_actor:user.id,p_merchant:merchantId,p_operation:operation,
        p_instrument_sha256:body.documentSha256,p_expected_version:body.expectedVersion,
        p_reason:reason,p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      const expected=operation==="prepare"?"draft":operation==="issue"?"issued":"canceled";
      if(data?.source!=="admin_ads_receivable_action_v1_313"||
        data.merchantId!==merchantId||data.status!==expected||
        !Number.isSafeInteger(data.version)||data.version<1||
        data.recorded!==true||data.verifiedPaid!==false||
        data.pspChargeCreated!==false||data.adsLive!==false||
        data.merchantBillingSeparate!==true)
        throw new DomainError("ADS_RECEIVABLE_WRITE_UNVERIFIED","Cobrança não confirmada no servidor.",503);
      return json(data,200,origin);
    }
    if(action==="ads-instrument-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal emite e confirma instrumentos.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),operation=String(body.operation||"");
      if(!["issue","founder_accept"].includes(operation)||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0)
        throw new DomainError("ADS_INSTRUMENT_ACTION_INVALID","Versão ou ação inválida.",400);
      const platformLegalName=operation==="issue"
        ?cleanText(body.platformLegalName,{min:5,max:160,name:"razão social do TAMÃO"}):null;
      const platformCnpj=operation==="issue"?String(body.platformCnpj||""):null;
      const sha256=operation==="founder_accept"?String(body.sha256||""):null;
      if(operation==="issue"&&!/^[0-9]{14}$/.test(platformCnpj||"")||
        operation==="founder_accept"&&!/^[a-f0-9]{64}$/.test(sha256||""))
        throw new DomainError("ADS_INSTRUMENT_IDENTITY_OR_HASH_INVALID","Identidade jurídica ou hash inválido.",400);
      const {data,error}=await admin.rpc("admin_ads_instrument_action_v1_312",{
        p_actor:user.id,p_merchant:merchantId,p_operation:operation,
        p_expected_version:body.expectedVersion,p_platform_legal_name:platformLegalName,
        p_platform_cnpj:platformCnpj,p_document_sha256:sha256,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_instrument_action_v1_312"||
        data.merchantId!==merchantId||
        data.status!==(operation==="issue"?"offered":"bilateral_accepted")||
        !Number.isSafeInteger(data.version)||data.version<1||
        !/^[a-f0-9]{64}$/.test(String(data.sha256||""))||
        data.recorded!==true||data.noCharge!==true||data.adsLive!==false||
        data.paymentRequestCreated!==false||data.notIcpCertified!==true)
        throw new DomainError("ADS_INSTRUMENT_RECORD_UNVERIFIED","Instrumento não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-dossier-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal gerencia dossiês.",403);
      const merchantId=uuid(body.merchantId,"merchantId"),operation=String(body.operation||"");
      if(!["save","share","withdraw"].includes(operation)||
        !Number.isSafeInteger(body.offerVersion)||body.offerVersion<1||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0)
        throw new DomainError("ADS_DOSSIER_ACTION_INVALID","Atualize a versão do dossiê.",400);
      const serviceScope=operation==="save"?cleanText(body.serviceScope,{min:60,max:700,name:"escopo do serviço"}):null;
      const cancellationTerms=operation==="save"?cleanText(body.cancellationTerms,{min:40,max:700,name:"condições de cancelamento"}):null;
      const dueDays=operation==="save"?body.dueDays:null;
      if(operation==="save"&&(!Number.isSafeInteger(dueDays)||dueDays<1||dueDays>30))
        throw new DomainError("ADS_DOSSIER_DUE_DAYS_INVALID","Prazo de pagamento proposto inválido.",400);
      const {data,error}=await admin.rpc("admin_ads_dossier_action_v1_311",{
        p_actor:user.id,p_merchant:merchantId,p_action:operation,p_offer_version:body.offerVersion,
        p_expected_version:body.expectedVersion,p_service_scope:serviceScope,
        p_cancellation_terms:cancellationTerms,p_due_days:dueDays,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      const status=operation==="save"?"draft":operation==="share"?"shared_for_review":"withdrawn";
      if(data?.source!=="admin_ads_dossier_action_v1_311"||data.merchantId!==merchantId||
        data.status!==status||!Number.isSafeInteger(data.version)||data.version<1||
        data.recorded!==true||data.noCharge!==true||data.adsLive!==false||
        data.contractSigned!==false||data.paymentRequestCreated!==false)
        throw new DomainError("ADS_DOSSIER_WRITE_UNVERIFIED","Registro comercial não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="ads-offer-action"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal apresenta ofertas.",403);
      const merchantId=uuid(body.merchantId,"merchantId");
      const operation=String(body.operation||"");
      if(!["share","withdraw"].includes(operation)||
        !Number.isSafeInteger(body.planVersion)||body.planVersion<1||
        !Number.isSafeInteger(body.expectedOfferVersion)||body.expectedOfferVersion<0)
        throw new DomainError("ADS_OFFER_ACTION_INVALID","Atualize a proposta antes de agir.",400);
      const reason=cleanText(body.reason,{min:12,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_ads_offer_action_v1_310",{
        p_actor:user.id,p_merchant:merchantId,p_action:operation,
        p_plan_version:body.planVersion,p_expected_offer_version:body.expectedOfferVersion,
        p_reason:reason,p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_offer_action_v1_310"||
        data.merchantId!==merchantId||data.operation!==operation||
        data.status!==(operation==="share"?"shared":"withdrawn")||
        !Number.isSafeInteger(data.version)||data.version<1||
        data.noCharge!==true||data.adsLive!==false||data.contractSigned!==false||
        data.merchantNotified!==false)
        throw new DomainError("ADS_OFFER_UNVERIFIED","Oferta não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="ads-sales-plan-save"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal define planos comerciais.",403);
      const merchantId=uuid(body.merchantId,"merchantId");
      const creativeVersion=body.creativeVersion,expectedVersion=body.expectedVersion;
      const priceCents=body.priceCents,durationDays=body.durationDays;
      const stage=String(body.stage||"");
      if(!Number.isSafeInteger(creativeVersion)||creativeVersion<1||
        !Number.isSafeInteger(expectedVersion)||expectedVersion<0||
        !Number.isSafeInteger(priceCents)||priceCents<1000||priceCents>5000000||
        !Number.isSafeInteger(durationDays)||durationDays<7||durationDays>90||
        !["draft","ready_for_contact","paused","closed_lost"].includes(stage))
        throw new DomainError("ADS_SALES_PLAN_INVALID","Revise o valor, prazo ou versão da proposta.",400);
      const note=cleanText(body.note,{min:12,max:500,name:"observação"});
      const {data,error}=await admin.rpc("admin_ads_sales_plan_save_v1_309",{
        p_actor:user.id,p_merchant:merchantId,p_creative_version:creativeVersion,
        p_expected_version:expectedVersion,p_price_cents:priceCents,
        p_duration_days:durationDays,p_stage:stage,p_note:note,
        p_request:uuid(body.requestId,"requestId")
      });
      if(error)throw error;
      if(data?.source!=="admin_ads_sales_plan_save_v1_309"||
        data.merchantId!==merchantId||data.creativeVersion!==creativeVersion||
        !Number.isSafeInteger(data.version)||data.version<1||
        typeof data.changed!=="boolean"||typeof data.replayed!=="boolean"||
        data.stage!==stage||data.priceCents!==priceCents||
        data.durationDays!==durationDays||data.noCharge!==true||
        data.adsLive!==false||data.contractSigned!==false||
        data.merchantNotified!==false||data.paymentCreated!==false)
        throw new DomainError("ADS_SALES_PLAN_COMMIT_UNVERIFIED","Plano comercial não confirmado.",503);
      return json(data,200,origin);
    }
    if(action==="commercial-intake-set"){
      if(String(adminAccess.admin_role||"")!=="superadmin")
        throw new DomainError("ADMIN_PERMISSION_DENIED","Somente o administrador principal altera propostas comerciais.",403);
      const moduleKey=String(body.moduleKey||"");
      if(!["ads_proposals","clube_proposals"].includes(moduleKey)||typeof body.enabled!=="boolean"||
        !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1)
        throw new DomainError("MARKETING_INTAKE_ACTION_INVALID","Atualize o estado comercial.",400);
      const reason=cleanText(body.reason,{min:8,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_marketing_intake_set_v1_308",{
        p_actor:user.id,p_module:moduleKey,p_enabled:body.enabled,
        p_reason:reason,p_expected_version:body.expectedVersion
      });
      if(error)throw error;
      if(data?.source!=="admin_marketing_intake_set_v1_308"||
        data.moduleKey!==moduleKey||data.enabled!==body.enabled||
        !Number.isSafeInteger(data.version)||data.version<1||
        typeof data.changed!=="boolean"||data.adsPublicationEnabled!==false||
        data.couponSalesEnabled!==false||data.noMoneyMovement!==true)
        throw new DomainError("MARKETING_INTAKE_COMMIT_UNVERIFIED","Decisão comercial não confirmada.",503);
      return json(data,200,origin);
    }
    if(action==="market-city-commerce"){
      // Only superadmin can authorize city commerce. requireAdminAction already
      // excludes all other roles, and PostgreSQL enforces the role again.
      if(String(adminAccess.admin_role)!=="superadmin"){
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "A liberação comercial da cidade exige o administrador principal.",403);
      }
      const city=cleanText(body.city,{min:2,max:120,name:"cidade"});
      const state=String(body.state||"").trim().toUpperCase();
      const enabled=body.enabled;
      if(!/^[A-Z]{2}$/.test(state)||typeof enabled!=="boolean"){
        throw new DomainError("INVALID_CITY_COMMERCE","Liberação de cidade inválida.",400);
      }
      const reason=cleanText(body.reason,{min:5,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_set_market_city_commerce",{
        p_actor_user_id:user.id,p_city:city,p_state:state,
        p_enabled:enabled,p_reason:reason
      });
      if(error)throw error;
      if(data?.globalModeUnchanged!==true||data?.noMerchantActivation!==true){
        throw new DomainError("CITY_COMMERCE_CONFIRMATION_INVALID",
          "Não foi possível confirmar a decisão comercial no banco.",503);
      }
      return json(data,200,origin);
    }
    if(action==="market-city-pause"){
      const city=cleanText(body.city,{min:2,max:120,name:"cidade"});
      const state=String(body.state||"").trim().toUpperCase();
      const paused=body.paused;
      if(typeof paused!=="boolean")throw new DomainError("INVALID_CITY_PAUSE","Estado da cidade inválido.",400);
      const reason=cleanText(body.reason,{min:5,max:240,name:"justificativa"});
      const {data,error}=await admin.rpc("admin_set_market_city_pause",{
        p_actor_user_id:user.id,p_city:city,p_state:state,p_paused:paused,p_reason:reason
      });
      if(error)throw error;
      return json(data,200,origin);
    }

    let payload:Record<string,unknown>;

    if(action==="approve-application"){
      payload={applicationId:uuid(body.applicationId,"application")};
    }else if(action==="reject-application"){
      payload={
        applicationId:uuid(body.applicationId,"application"),
        reason:cleanText(body.reason,{min:3,max:240,name:"motivo"})
      };
    }else if(action==="verify-merchant"){
      const cnpjStatus=String(body.cnpjStatus??"");
      const anpStatus=String(body.anpStatus??"");
      if(!["pending","verified","rejected"].includes(cnpjStatus)){
        throw new DomainError("INVALID_CNPJ_STATUS","Status de CNPJ inválido.",400);
      }
      if(!["pending","verified","not_required","rejected"].includes(anpStatus)){
        throw new DomainError("INVALID_ANP_STATUS","Status ANP inválido.",400);
      }
      const anpReference=body.anpReference==null?null:(cleanText(body.anpReference,{min:0,max:240,name:"referência ANP"})||null);
      const notes=body.notes==null?null:(cleanText(body.notes,{min:0,max:1000,name:"evidência de compliance"})||null);
      if(cnpjStatus==="verified"&&(!notes||notes.length<5)){
        throw new DomainError("CNPJ_EVIDENCE_REQUIRED","Registre a fonte/evidência usada para verificar o CNPJ.",400);
      }
      if(anpStatus==="verified"&&(!anpReference||anpReference.length<3)){
        throw new DomainError("ANP_REFERENCE_REQUIRED","Informe a referência da consulta ANP.",400);
      }
      if((cnpjStatus==="rejected"||anpStatus==="rejected")&&(!notes||notes.length<5)){
        throw new DomainError("COMPLIANCE_REJECTION_EVIDENCE_REQUIRED","Documente a evidência da rejeição de compliance.",400);
      }
      payload={
        merchantId:uuid(body.merchantId,"merchant"),
        cnpjStatus,
        anpStatus,
        anpReference,
        notes
      };
    }else if(action==="merchant-representation-review"){
      const decision=String(body.decision??"");
      if(!["verify","revoke"].includes(decision)){
        throw new DomainError("INVALID_REPRESENTATION_DECISION","Ação de representação inválida.",400);
      }
      payload={
        merchantId:uuid(body.merchantId,"merchant"),
        ownerUserId:decision==="verify"?uuid(body.ownerUserId,"owner"):null,
        decision,
        authorityKind:decision==="verify"?String(body.authorityKind??""):null,
        evidenceReference:cleanText(body.evidenceReference,{min:8,max:240,name:"referência documental"})
      };
      if(decision==="verify"&&!["legal_representative","authorized_delegate"].includes(String(payload.authorityKind))){
        throw new DomainError("INVALID_REPRESENTATION_AUTHORITY","Tipo de representação inválido.",400);
      }
    }else if(action==="activate-merchant"||action==="suspend-merchant"){
      payload={merchantId:uuid(body.merchantId,"merchant")};
    }else if(action==="set-delivery-capability"){
      payload={
        merchantId:uuid(body.merchantId,"merchant"),
        active:body.active===true,
        notes:body.notes==null?null:(cleanText(body.notes,{min:0,max:1000,name:"observações"})||null)
      };
    }else if(action==="review-referral"){
      const decision=String(body.decision??"");
      if(!["approved","rejected"].includes(decision)){
        throw new DomainError("INVALID_REFERRAL_REVIEW_DECISION","Decisão de revisão inválida.",400);
      }
      payload={
        orderId:uuid(body.orderId,"order"),
        decision,
        notes:body.notes==null?null:(cleanText(body.notes,{min:0,max:1000,name:"observações"})||null)
      };
    }else if(action==="retry-reward"){
      payload={orderId:uuid(body.orderId,"order")};
    }else if(action==="retry-accounting"){
      payload={orderId:uuid(body.orderId,"order")};
    }else if(action==="reverse-order"){
      payload={
        orderId:uuid(body.orderId,"order"),
        reason:cleanText(body.reason,{min:3,max:240,name:"motivo"}),
        reference:body.reference==null?null:(cleanText(body.reference,{min:0,max:120,name:"referência"})||null)
      };
    }else if(action==="set-platform-admin"){
      let targetUserId=body.targetUserId==null||String(body.targetUserId).trim()===""?null:uuid(body.targetUserId,"targetUser");
      if(targetUserId==null){
        const targetEmail=String(body.targetEmail??"").trim().toLowerCase();
        if(targetEmail.length<3||targetEmail.length>160||!/^\\S+@\\S+\\.\\S+$/.test(targetEmail)){
          throw new DomainError("INVALID_ADMIN_EMAIL","Informe um e-mail válido de conta permanente.",400);
        }
        let targetUser:any=null;
        for(let page=1;page<=10&&!targetUser;page++){
          const {data:listData,error:listError}=await admin.auth.admin.listUsers({page,perPage:1000});
          if(listError)throw listError;
          targetUser=(listData?.users??[]).find((candidate:any)=>
            candidate?.is_anonymous!==true
            &&String(candidate?.email??"").trim().toLowerCase()===targetEmail
          )??null;
          if((listData?.users??[]).length<1000)break;
        }
        if(!targetUser?.id){
          throw new DomainError(
            "ADMIN_USER_NOT_FOUND",
            "Esta conta permanente ainda não existe. Peça para a pessoa acessar o TAMÃO com esse e-mail antes de conceder acesso administrativo.",
            404
          );
        }
        targetUserId=uuid(targetUser.id,"targetUser");
      }
      const existingAccess=await admin
        .from("platform_admins")
        .select("admin_role")
        .eq("user_id",targetUserId)
        .maybeSingle();
      if(existingAccess.error)throw existingAccess.error;
      const adminRole=String(body.adminRole??existingAccess.data?.admin_role??"readonly").trim().toLowerCase();
      if(!["superadmin","operations","finance","support","compliance","readonly"].includes(adminRole)){
        throw new DomainError("INVALID_ADMIN_ROLE","Perfil administrativo inválido.",400);
      }
      payload={
        targetUserId,
        active:body.active===true,
        adminRole
      };
    }else if(action==="product-registry"){
      const registryAction=String(body.registryAction??"").trim().toLowerCase();
      if(!["upsert-category","upsert-product","set-product-active"].includes(registryAction)){
        throw new DomainError("INVALID_PRODUCT_REGISTRY_ACTION","Ação do catálogo administrativo inválida.",400);
      }
      const sortOrderRaw=Number(body.sortOrder??100);
      if(!Number.isSafeInteger(sortOrderRaw)||sortOrderRaw<0||sortOrderRaw>10000){
        throw new DomainError("INVALID_PRODUCT_SORT_ORDER","Ordem do produto/categoria inválida.",400);
      }
      const categoryKey=String(body.categoryKey??"").trim().toLowerCase();
      const productCode=String(body.productCode??"").trim().toUpperCase();
      const common={
        registryAction,
        categoryKey:categoryKey||null,
        categoryName:body.categoryName==null?null:(cleanText(body.categoryName,{min:2,max:80,name:"nome da categoria"})||null),
        productCode:productCode||null,
        productName:body.productName==null?null:(cleanText(body.productName,{min:2,max:120,name:"nome do produto"})||null),
        deliveryClass:body.deliveryClass==null?null:String(body.deliveryClass).trim().toLowerCase(),
        requiresIsolatedDelivery:body.requiresIsolatedDelivery===true,
        customerVisible:body.customerVisible!==false,
        merchantAddAllowed:body.merchantAddAllowed!==false,
        active:body.active!==false,
        sortOrder:sortOrderRaw,
        reason:cleanText(body.reason,{min:3,max:1000,name:"motivo da alteração"})
      };
      if(registryAction==="upsert-category"){
        if(!/^[a-z][a-z0-9_]{1,39}$/.test(categoryKey)){
          throw new DomainError("INVALID_PRODUCT_CATEGORY","Chave da categoria inválida.",400);
        }
      }else{
        if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(productCode)){
          throw new DomainError("INVALID_PRODUCT_PROFILE","Código do produto inválido.",400);
        }
        if(registryAction==="upsert-product"&&!["regulated_glp","household_general"].includes(String(common.deliveryClass||""))){
          throw new DomainError("INVALID_PRODUCT_PROFILE","Classe logística inválida.",400);
        }
      }
      payload=common;
    }else if(action==="merchant-billing-plan"){
      const planKey=String(body.planKey??"").trim().toLowerCase();
      const expectedVersion=Number(body.expectedVersion);
      const platformFeeBps=Number(body.platformFeeBps);
      if(!/^[a-z][a-z0-9_]{1,63}$/.test(planKey)){
        throw new DomainError("INVALID_BILLING_PLAN_KEY","Plano de cobrança inválido.",400);
      }
      if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1){
        throw new DomainError("INVALID_BILLING_PLAN_VERSION","Versão do plano inválida.",400);
      }
      if(!Number.isSafeInteger(platformFeeBps)||platformFeeBps<1||platformFeeBps>10000){
        throw new DomainError("INVALID_BILLING_PLAN_FEE","Taxa do plano inválida.",400);
      }
      payload={
        planKey,
        expectedVersion,
        platformFeeBps,
        active:body.active===true,
        reason:cleanText(body.reason,{min:3,max:1000,name:"motivo da alteração do plano"})
      };
    }else if(action==="commercial-policy"){
      const expectedVersion=Number(body.expectedVersion);
      const asBps=(value:unknown,name:string)=>{
        const n=Number(value);
        if(!Number.isSafeInteger(n)||n<0||n>5000){
          throw new DomainError("INVALID_COMMERCIAL_POLICY_BPS",name+" inválido.",400);
        }
        return n;
      };
      const commissionHoldHours=Number(body.commissionHoldHours);
      if(!Number.isSafeInteger(commissionHoldHours)||commissionHoldHours<0||commissionHoldHours>2160){
        throw new DomainError("INVALID_COMMISSION_HOLD","Carência de comissão inválida.",400);
      }
      if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1){
        throw new DomainError("INVALID_POLICY_VERSION","Versão da política inválida.",400);
      }
      payload={
        expectedVersion,
        active:body.active===true,
        platformFeeBps:asBps(body.platformFeeBps,"taxa da plataforma"),
        variableCostBps:asBps(body.variableCostBps,"reserva de custo"),
        minimumContributionBps:asBps(body.minimumContributionBps,"contribuição mínima"),
        cashbackBps:asBps(body.cashbackBps,"cashback"),
        directReferralBps:asBps(body.directReferralBps,"indicação"),
        commissionHoldHours,
        reason:cleanText(body.reason,{min:3,max:1000,name:"motivo da política"})
      };
    }else if(action==="order-control"){
      const controlAction=String(body.controlAction??"").trim().toLowerCase();
      if(!["note","rescue","cancel","cancel-after-dispatch"].includes(controlAction)){
        throw new DomainError("INVALID_ADMIN_ORDER_ACTION","Ação da Torre de Controle inválida.",400);
      }
      const expectedVersion=Number(body.expectedVersion);
      if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1){
        throw new DomainError("INVALID_VERSION","Versão do pedido inválida.",400);
      }
      payload={
        orderId:uuid(body.orderId,"order"),
        controlAction,
        expectedVersion,
        reason:cleanText(body.reason,{min:3,max:1000,name:"motivo da intervenção"})
      };
    }else if(action==="pilot-invite"){
      const inviteAction=String(body.inviteAction??"").trim().toLowerCase();
      if(!["issue","revoke"].includes(inviteAction)){
        throw new DomainError("INVALID_PILOT_INVITE_ACTION","Ação de convite de parceiro inválida.",400);
      }
      const draftId=uuid(body.pilotPartnerId,"pilotPartner");
      let tokenHash:null|string=null;
      let expiresAt:null|string=null;
      if(inviteAction==="issue"){
        const token=String(body.token??"").trim();
        if(token.length<20||token.length>240||!/^[A-Za-z0-9_-]+$/.test(token)){
          throw new DomainError("INVALID_PILOT_INVITE","Token de convite inválido.",400);
        }
        tokenHash=await sha256Hex(token);
        const parsed=new Date(String(body.expiresAt??""));
        const now=Date.now();
        if(!Number.isFinite(parsed.getTime())
           ||parsed.getTime()<=now+5*60*1000
           ||parsed.getTime()>now+90*24*60*60*1000){
          throw new DomainError("INVALID_PILOT_INVITE_EXPIRY","Validade do convite precisa ficar entre 5 minutos e 90 dias.",400);
        }
        expiresAt=parsed.toISOString();
      }
      payload={draftId,inviteAction,tokenHash,expiresAt};
    }else if(action==="assisted-merchant-onboarding"){
      const draftId=body.draftId==null||String(body.draftId).trim()===""?null:uuid(body.draftId,"draft");
      const productCode=String(body.productCode??"").trim().toUpperCase();
      if(!/^[A-Z][A-Z0-9_]{1,31}$/.test(productCode)){
        throw new DomainError("INVALID_PRODUCT_CODE","Código do produto inicial inválido.",400);
      }
      const pricingMode=String(body.pricingMode??"").trim().toLowerCase();
      const pricingStrategy=String(body.pricingStrategy??"balanced").trim().toLowerCase();
      if(!["fixed","range"].includes(pricingMode)||!["volume","balanced","margin"].includes(pricingStrategy)){
        throw new DomainError("INVALID_PRICING_POLICY","Política de preço inválida.",400);
      }
      const minPriceCents=Number(body.minPriceCents);
      const preferredPriceCents=Number(body.preferredPriceCents);
      const maxPriceCents=Number(body.maxPriceCents);
      const availableStock=Number(body.availableStock??0);
      const deliveryFeeCents=Number(body.deliveryFeeCents??0);
      const baseEtaMinutes=Number(body.baseEtaMinutes??30);
      for(const [name,value,min,max] of [
        ["preço mínimo",minPriceCents,1,1000000],
        ["preço normal",preferredPriceCents,1,1000000],
        ["preço máximo",maxPriceCents,1,1000000],
        ["estoque",availableStock,0,1000000],
        ["taxa de entrega",deliveryFeeCents,0,100000],
        ["ETA",baseEtaMinutes,5,180]
      ] as const){
        if(!Number.isSafeInteger(value)||value<min||value>max){
          throw new DomainError("INVALID_ASSISTED_ONBOARDING_NUMBER",name+" inválido.",400);
        }
      }
      if(minPriceCents>preferredPriceCents||preferredPriceCents>maxPriceCents||
         (pricingMode==="fixed"&&(minPriceCents!==preferredPriceCents||preferredPriceCents!==maxPriceCents))){
        throw new DomainError("INVALID_PRICE_RANGE","Faixa de preço inválida.",400);
      }
      const rawPayments:string[]=Array.isArray(body.paymentMethods)?body.paymentMethods.map((x:any)=>String(x)):[];
      const paymentMethods:string[]=[...new Set<string>(rawPayments)];
      if(paymentMethods.length>3||paymentMethods.some(x=>!["pix","card","cash"].includes(x))){
        throw new DomainError("INVALID_PAYMENT_METHOD","Forma de pagamento inválida.",400);
      }
      let ownerUserId=body.ownerUserId==null||String(body.ownerUserId).trim()===""?null:uuid(body.ownerUserId,"owner");
      if(draftId&&ownerUserId==null){
        const {data:claimedApplication,error:claimedApplicationError}=await admin
          .from("merchant_applications")
          .select("applicant_user_id,status")
          .eq("pilot_partner_draft_id",draftId)
          .in("status",["pending","approved"])
          .order("updated_at",{ascending:false})
          .limit(1)
          .maybeSingle();
        if(claimedApplicationError)throw claimedApplicationError;
        if(!claimedApplication?.applicant_user_id){
          throw new DomainError(
            "PILOT_OWNER_REQUIRED",
            "O parceiro precisa reivindicar o convite e concluir o cadastro antes da conversão.",
            409
          );
        }
        ownerUserId=uuid(claimedApplication.applicant_user_id,"owner");
      }
      const serviceRadiusKm=body.serviceRadiusKm==null||String(body.serviceRadiusKm).trim()===""?null:Number(body.serviceRadiusKm);
      if(serviceRadiusKm!=null&&(!Number.isFinite(serviceRadiusKm)||serviceRadiusKm<0||serviceRadiusKm>100)){
        throw new DomainError("INVALID_SERVICE_RADIUS","Raio de atendimento inválido.",400);
      }
      payload={
        draftId,
        tradeName:cleanText(body.tradeName,{min:2,max:120,name:"nome fantasia"}),
        legalName:cleanText(body.legalName,{min:2,max:180,name:"razão social"}),
        cnpj:cleanText(body.cnpj,{min:14,max:24,name:"CNPJ"}),
        responsibleName:cleanText(body.responsibleName,{min:2,max:120,name:"responsável"}),
        phone:cleanText(body.phone,{min:10,max:24,name:"telefone"}),
        whatsapp:cleanText(body.whatsapp,{min:10,max:24,name:"WhatsApp"}),
        postalCode:cleanText(body.postalCode,{min:8,max:12,name:"CEP"}),
        city:cleanText(body.city,{min:2,max:120,name:"cidade"}),
        state:cleanText(body.state??"RS",{min:2,max:2,name:"UF"}).toUpperCase(),
        addressText:cleanText(body.addressText,{min:5,max:240,name:"endereço"}),
        ownerUserId,
        ownerDisplayName:body.ownerDisplayName==null?null:(cleanText(body.ownerDisplayName,{min:0,max:60,name:"nome do owner"})||null),
        productCode,
        productName:cleanText(body.productName,{min:2,max:120,name:"produto"}),
        pricingMode,minPriceCents,preferredPriceCents,maxPriceCents,pricingStrategy,
        availableStock,paymentMethods,deliveryFeeCents,baseEtaMinutes,
        acceptsCitywide:body.acceptsCitywide===true,
        serviceRadiusKm,
        adminNotes:body.adminNotes==null?null:(cleanText(body.adminNotes,{min:0,max:2000,name:"observações"})||null)
      };
    }else if(action==="confirm-launch-requirement"){
      const requirementKey=String(body.requirementKey??"").trim();
      const status=String(body.status??"confirmed").trim();
      if(!/^[a-z0-9][a-z0-9_:-]{1,119}$/.test(requirementKey)){
        throw new DomainError("INVALID_LAUNCH_REQUIREMENT_KEY","Requisito de produção inválido.",400);
      }
      if(!["confirmed","revoked"].includes(status)){
        throw new DomainError("INVALID_LAUNCH_CONFIRMATION_STATUS","Status de confirmação inválido.",400);
      }
      const reason=cleanText(body.reason,{min:3,max:1000,name:"motivo da confirmação"});
      const evidence=body.evidence==null?"":cleanText(body.evidence,{min:0,max:2000,name:"evidência"});
      const source=body.source==null?"admin-panel":cleanText(body.source,{min:2,max:80,name:"origem"});
      let expiresAt:null|string=null;
      if(body.expiresAt!=null&&String(body.expiresAt).trim()!==""){
        const parsed=new Date(String(body.expiresAt));
        if(!Number.isFinite(parsed.getTime())||parsed.getTime()<=Date.now()){
          throw new DomainError("LAUNCH_CONFIRMATION_EXPIRY_INVALID","A validade da confirmação precisa estar no futuro.",400);
        }
        expiresAt=parsed.toISOString();
      }
      payload={requirementKey,status,reason,evidence,expiresAt,source};
    }else if(action==="set-operation-mode"){
      const mode=String(body.mode??"").trim().toUpperCase();
      if(!["PRELAUNCH","PILOT","LIVE","PAUSED"].includes(mode)){
        throw new DomainError("INVALID_OPERATION_MODE","Modo operacional inválido.",400);
      }
      let sourceSha=body.sourceSha==null?null:String(body.sourceSha).trim().toLowerCase()||null;
      if(["PILOT","LIVE"].includes(mode)){
        const verification=await verifyLivePortals();
        if(!verification.ok||!verification.sourceSha){
          return json({
            error:"LIVE_PORTALS_NOT_READY",
            message:"Os três portais oficiais precisam passar na verificação imediatamente antes de ativar PILOT/LIVE.",
            verification
          },409,origin);
        }
        sourceSha=verification.sourceSha;
      }
      payload={
        mode,
        reason:cleanText(body.reason,{min:3,max:1000,name:"motivo da mudança de modo"}),
        sourceSha
      };
      if(payload.sourceSha&&!/^[0-9a-f]{40}$/.test(String(payload.sourceSha))){
        throw new DomainError("INVALID_OPERATION_SOURCE_SHA","Versão de origem inválida.",400);
      }
    }else if(action==="verify-launch-portals"){
      const verification=await verifyLivePortals();
      if(!verification.ok){
        return json({
          error:"LIVE_PORTALS_NOT_READY",
          message:"Os três portais live ainda não passaram na verificação de origem, bundle e Turnstile.",
          verification
        },409,origin);
      }
      payload={
        sourceSha:verification.sourceSha,
        customerOk:true,
        merchantOk:true,
        adminOk:true
      };
    }else if(action==="enable-commerce"){
      const verification=await verifyLivePortals();
      if(!verification.ok||!verification.sourceSha){
        return json({
          error:"LIVE_PORTALS_NOT_READY",
          message:"Os três portais oficiais precisam passar na verificação imediatamente antes de ativar PILOT.",
          verification
        },409,origin);
      }
      payload={
        mode:"PILOT",
        reason:"Abertura pelo fluxo legado redirecionada para a autoridade moderna em modo PILOT.",
        sourceSha:verification.sourceSha
      };
    }else if(action==="disable-commerce"){
      payload={};
    }else if(action==="support-case-status"){
      const status=String(body.status??"");
      if(!["in_review","resolved","closed"].includes(status)){
        throw new DomainError("INVALID_SUPPORT_STATUS","Status de atendimento inválido.",400);
      }
      payload={
        caseId:uuid(body.caseId,"case"),
        status,
        resolutionNote:body.resolutionNote==null?null:(cleanText(body.resolutionNote,{min:0,max:1000,name:"resolução"})||null)
      };
      if(["resolved","closed"].includes(status)&&!payload.resolutionNote){
        throw new DomainError("SUPPORT_RESOLUTION_NOTE_REQUIRED","Informe como o atendimento foi resolvido.",400);
      }
    }else if(action==="financial-action"){
      const kind=String(body.kind??"");
      const financialAction=String(body.financialAction??"");
      const allowed:Record<string,string[]>={
        platform_receivable:["paid","waived"],
        cashback_reimbursement:["paid"],
        settlement_adjustment:["paid","waived"]
      };
      if(!allowed[kind]?.includes(financialAction)){
        throw new DomainError("INVALID_FINANCIAL_ACTION","Ação financeira inválida.",400);
      }
      // A manually supplied reference is NOT an external payment proof.
      // The DB RPC independently enforces the same coupon-specific gate.
      if(kind==="cashback_reimbursement"&&financialAction==="paid"){
        const targetId=uuid(body.targetId,"target");
        const {data:couponApplication,error:couponGuardError}=await admin
          .from("clube_coupon_paid_order_applications")
          .select("order_id")
          .eq("order_id",targetId).maybeSingle();
        if(couponGuardError)throw couponGuardError;
        if(couponApplication)
          throw new DomainError("COUPON_REIMBURSEMENT_EXTERNAL_PROOF_REQUIRED",
            "Reembolso de cupom exige beneficiário verificado e prova externa de crédito. A referência manual não quita a revenda.",409);
      }
      payload={
        kind,
        targetId:uuid(body.targetId,"target"),
        financialAction,
        reference:cleanText(body.reference,{min:3,max:240,name:"referência de conciliação"})
      };
    }else if(action==="merchant-billing-action"){
      const billingAction=String(body.billingAction??"").trim().toLowerCase();
      if(billingAction==="confirm-package"){
        throw new DomainError(
          "PACKAGE_PAYMENT_REQUEST_REQUIRED",
          "Pacotes só podem ser creditados a partir de uma solicitação financeira da revenda.",
          409
        );
      }
      if(billingAction==="mark-statement-paid"){
        throw new DomainError(
          "STATEMENT_PAYMENT_REQUEST_REQUIRED",
          "A quitação de D+1 só pode ocorrer pela solicitação de pagamento informada pela revenda e conciliada pelo Financeiro.",
          409
        );
      }
      if(!["set-flex","waive-statement"].includes(billingAction)){
        throw new DomainError("INVALID_BILLING_ACTION","Ação de cobrança da revenda inválida.",400);
      }
      const statementId=body.statementId==null||String(body.statementId).trim()===""?null:uuid(body.statementId,"statement");
      payload={
        merchantId:uuid(body.merchantId,"merchant"),
        billingAction,
        planKey:null,
        statementId,
        reference:cleanText(body.reference,{min:3,max:240,name:"referência financeira"})
      };
    }else if(action==="merchant-payment-capability"){
      const enabled=body.enabled===true;
      const provider=String(body.provider??"mercadopago").trim().toLowerCase();
      if(!/^[a-z][a-z0-9_]{1,39}$/.test(provider)||provider==="manual"){
        throw new DomainError("PAYMENT_PROVIDER_INVALID","Provedor de pagamento inválido.",400);
      }
      const merchantId=uuid(body.merchantId,"merchant");
      const reference=cleanText(body.reference,{
        min:3,max:240,name:"referência de ativação ou suspensão de pagamento"
      });
      if(enabled){
        const preflight=await merchantPaymentPreflight(admin,user.id,merchantId,provider);
        if(preflight.readyForActivation!==true){
          throw new DomainError(
            "MERCHANT_PAYMENT_PREFLIGHT_FAILED",
            "A confirmação automática não pode ser ativada enquanto a verificação obrigatória possuir bloqueios.",
            409
          );
        }
      }
      payload={
        merchantId,
        provider,
        enabled,
        reference
      };
    }else if(action==="merchant-billing-payment-request"){
      const requestAction=String(body.requestAction??"").trim().toLowerCase();
      if(!["approve","reject"].includes(requestAction)){
        throw new DomainError("INVALID_PAYMENT_REQUEST_ACTION","Ação de solicitação financeira inválida.",400);
      }
      const receivedAmountCents=requestAction==="approve"?Number(body.receivedAmountCents):null;
      if(requestAction==="approve"&&(!Number.isSafeInteger(receivedAmountCents)||Number(receivedAmountCents)<=0)){
        throw new DomainError("RECEIVED_AMOUNT_REQUIRED","Informe o valor efetivamente recebido em centavos.",400);
      }
      const paymentMethod=requestAction==="approve"
        ?String(body.paymentMethod??"").trim().toLowerCase()
        :null;
      if(paymentMethod!=null&&!["pix","bank_transfer","cash","card","other"].includes(paymentMethod)){
        throw new DomainError("INVALID_PAYMENT_METHOD","Forma de pagamento confirmada inválida.",400);
      }
      const reconciliationKey=requestAction==="approve"
        ?cleanText(body.reconciliationKey,{min:6,max:160,name:"identificador único da transação"})
        :null;
      const paymentEventId=requestAction==="approve"
        &&body.paymentEventId!=null
        &&String(body.paymentEventId).trim()!==""
          ?uuid(body.paymentEventId,"payment event")
          :null;
      payload={
        paymentRequestId:uuid(body.paymentRequestId,"payment request"),
        requestAction,
        reference:cleanText(body.reference,{min:3,max:240,name:"referência financeira"}),
        receivedAmountCents,
        paymentMethod,
        reconciliationKey,
        paymentEventId
      };
    }else if(action==="merchant-billing-provider-cancel-retry"){
      payload={
        paymentRequestId:uuid(body.paymentRequestId,"payment request")
      };
    }else if(action==="create-billing-webhook-probe"){
      const provider=String(body.provider??"mercadopago").trim().toLowerCase();
      if(provider!=="mercadopago"){
        throw new DomainError(
          "WEBHOOK_PROBE_PROVIDER_UNSUPPORTED",
          "A prova automática de webhook está disponível apenas para Mercado Pago nesta versão.",
          400
        );
      }
      payload={provider};
    }else if(action==="merchant-billing-refund"){
      const refundAction=String(body.refundAction??"").trim().toLowerCase();
      if(!["mark-recovered","dismiss-unrelated","dismiss-excess"].includes(refundAction)){
        throw new DomainError("INVALID_PAYMENT_REFUND_ACTION","Ação de reembolso financeiro inválida.",400);
      }
      payload={
        refundId:uuid(body.refundId,"refund"),
        refundAction,
        reference:cleanText(body.reference,{min:3,max:240,name:"referência da resolução"})
      };
    }else if(action==="merchant-billing-payment-event"){
      const eventAction=String(body.eventAction??"").trim().toLowerCase();
      if(!["recheck","ignore"].includes(eventAction)){
        throw new DomainError("INVALID_PAYMENT_EVENT_ACTION","Ação de evento financeiro inválida.",400);
      }
      const reason=eventAction==="ignore"
        ?cleanText(body.reason,{min:3,max:240,name:"motivo para ignorar o evento"})
        :null;
      payload={
        paymentEventId:uuid(body.paymentEventId,"payment event"),
        eventAction,
        reason
      };
    }else if(action==="lead-status"){
      const status=String(body.status??"");
      if(!["contacted","qualified","converted","closed"].includes(status)){
        throw new DomainError("INVALID_LEAD_STATUS","Status de lead inválido.",400);
      }
      payload={
        leadId:uuid(body.leadId,"lead"),
        status,
        note:body.note==null?null:(cleanText(body.note,{min:0,max:1000,name:"observação do lead"})||null)
      };
      if(status==="closed"&&!payload.note){
        throw new DomainError("PRELAUNCH_LEAD_CLOSE_NOTE_REQUIRED","Informe o motivo do encerramento.",400);
      }
    }else if(action==="incident-action"){
      const incidentAction=String(body.incidentAction??"").trim().toLowerCase();
      if(!["create","acknowledge","assign","set-status","resolve","reopen"].includes(incidentAction)){
        throw new DomainError("INVALID_INCIDENT_ACTION","Ação de incidente inválida.",400);
      }
      const incidentId=body.incidentId==null||String(body.incidentId).trim()===""?null:uuid(body.incidentId,"incident");
      const severity=body.severity==null?null:String(body.severity).trim().toLowerCase();
      if(severity!=null&&!["critical","high","medium","low"].includes(severity)){
        throw new DomainError("INVALID_INCIDENT_SEVERITY","Severidade de incidente inválida.",400);
      }
      const incidentStatus=body.incidentStatus==null?null:String(body.incidentStatus).trim().toLowerCase();
      if(incidentStatus!=null&&!["open","investigating","monitoring"].includes(incidentStatus)){
        throw new DomainError("INVALID_INCIDENT_STATUS","Status de incidente inválido.",400);
      }
      payload={
        incidentAction,
        incidentId,
        title:body.title==null?null:(cleanText(body.title,{min:3,max:160,name:"título do incidente"})||null),
        description:body.description==null?null:(cleanText(body.description,{min:0,max:4000,name:"descrição"})||null),
        severity,
        source:body.source==null?"admin":cleanText(body.source,{min:2,max:80,name:"origem"}),
        entityType:body.entityType==null?null:(cleanText(body.entityType,{min:0,max:80,name:"tipo de entidade"})||null),
        entityId:body.entityId==null?null:(cleanText(body.entityId,{min:0,max:160,name:"entidade"})||null),
        assignedAdminId:body.assignedAdminId==null||String(body.assignedAdminId).trim()===""?null:uuid(body.assignedAdminId,"assignedAdmin"),
        incidentStatus,
        resolutionNote:body.resolutionNote==null?null:(cleanText(body.resolutionNote,{min:0,max:4000,name:"resolução"})||null)
      };
    }else if(action==="public-request-status"){
      const status=String(body.status??"");
      if(!["in_review","resolved","closed"].includes(status)){
        throw new DomainError("INVALID_PUBLIC_REQUEST_STATUS","Status da solicitação inválido.",400);
      }
      payload={
        requestId:uuid(body.requestId,"request"),
        status,
        resolutionNote:body.resolutionNote==null?null:(cleanText(body.resolutionNote,{min:0,max:2000,name:"resolução"})||null)
      };
      if(["resolved","closed"].includes(status)&&!payload.resolutionNote){
        throw new DomainError("PUBLIC_REQUEST_RESOLUTION_REQUIRED","Informe como a solicitação foi tratada.",400);
      }
    }else{
      throw new DomainError("INVALID_ACTION","Ação administrativa inválida.",400);
    }

    // Support operators may resolve ONLY help reports. Privacy requests
    // contain sensitive rights/identity information and remain restricted.
    if(action==="public-request-status"&&adminAccess.admin_role==="support"){
      const check=await admin.from("public_requests")
        .select("request_kind").eq("id",payload.requestId).maybeSingle();
      if(check.error)throw new DomainError("SUPPORT_REQUEST_SCOPE_UNAVAILABLE",
        "Não foi possível conferir o tipo da solicitação.",503);
      if(check.data?.request_kind!=="support")
        throw new DomainError("ADMIN_PERMISSION_DENIED",
          "O perfil de suporte só pode alterar chamados de ajuda.",403);
    }
    const requestHash=await requestFingerprint("admin-ops:"+action,payload);

    if(action==="merchant-billing-provider-cancel-retry"){
      const providerCancellation=await cancelProviderChargesForPaymentRequest(
        admin,String(payload.paymentRequestId)
      );
      return json({
        ok:providerCancellation.failed===0,
        paymentRequestId:payload.paymentRequestId,
        providerCancellation
      },200,origin);
    }

    let rpcName="admin_execute_action";
    let rpcArgs:any={
      p_actor_user_id:user.id,
      p_action_name:action,
      p_payload:payload,
      p_idempotency_key:idempotencyKey,
      p_request_hash:requestHash
    };
    if(action==="merchant-representation-review"){
      rpcName="admin_merchant_representation_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_merchant_id:payload.merchantId,
        p_owner_user_id:payload.ownerUserId,
        p_decision:payload.decision,
        p_authority_kind:payload.authorityKind,
        p_evidence_reference:payload.evidenceReference,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="set-delivery-capability"){
      rpcName="admin_delivery_capability_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_merchant_id:payload.merchantId,
        p_active:payload.active,
        p_notes:payload.notes,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="review-referral"){
      rpcName="admin_referral_review_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_order_id:payload.orderId,
        p_decision:payload.decision,
        p_notes:payload.notes,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="retry-reward"){
      rpcName="admin_reward_retry_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_order_id:payload.orderId,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="support-case-status"){
      rpcName="admin_support_case_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_case_id:payload.caseId,
        p_status:payload.status,
        p_resolution_note:payload.resolutionNote,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="retry-accounting"){
      rpcName="admin_settlement_accounting_retry_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_order_id:payload.orderId,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="merchant-billing-action"){
      rpcName="admin_merchant_billing_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_merchant_id:payload.merchantId,
        p_action:payload.billingAction,
        p_plan_key:payload.planKey,
        p_statement_id:payload.statementId,
        p_reference:payload.reference,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="merchant-payment-capability"){
      rpcName="admin_merchant_provider_payment_capability_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_merchant_id:payload.merchantId,
        p_provider:payload.provider,
        p_enabled:payload.enabled,
        p_reference:payload.reference,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="create-billing-webhook-probe"){
      rpcName="admin_create_payment_webhook_probe";
      rpcArgs={
        p_actor_user_id:user.id,
        p_provider:payload.provider,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="merchant-billing-payment-request"){
      rpcName="admin_merchant_billing_payment_request_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_payment_request_id:payload.paymentRequestId,
        p_action:payload.requestAction,
        p_reference:payload.reference,
        p_received_amount_cents:payload.receivedAmountCents,
        p_payment_method:payload.paymentMethod,
        p_reconciliation_key:payload.reconciliationKey,
        p_payment_event_id:payload.paymentEventId,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="merchant-billing-payment-event"){
      rpcName="admin_merchant_billing_payment_event_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_event_id:payload.paymentEventId,
        p_action:payload.eventAction,
        p_reason:payload.reason,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="merchant-billing-refund"){
      rpcName="admin_merchant_billing_refund_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_refund_id:payload.refundId,
        p_action:payload.refundAction,
        p_reference:payload.reference,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="lead-status"){
      rpcName="admin_prelaunch_lead_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_lead_id:payload.leadId,
        p_status:payload.status,
        p_note:payload.note,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }else if(action==="public-request-status"){
      rpcName="admin_public_request_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_request_id:payload.requestId,
        p_status:payload.status,
        p_resolution_note:payload.resolutionNote,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="product-registry"){
      rpcName="admin_product_registry_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_action:payload.registryAction,
        p_category_key:payload.categoryKey,
        p_category_name:payload.categoryName,
        p_product_code:payload.productCode,
        p_product_name:payload.productName,
        p_delivery_class:payload.deliveryClass,
        p_requires_isolated_delivery:payload.requiresIsolatedDelivery,
        p_customer_visible:payload.customerVisible,
        p_merchant_add_allowed:payload.merchantAddAllowed,
        p_active:payload.active,
        p_sort_order:payload.sortOrder,
        p_reason:payload.reason,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="merchant-billing-plan"){
      rpcName="admin_merchant_billing_plan_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_plan_key:payload.planKey,
        p_expected_version:payload.expectedVersion,
        p_platform_fee_bps:payload.platformFeeBps,
        p_active:payload.active,
        p_reason:payload.reason,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="commercial-policy"){
      rpcName="admin_commercial_policy_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_expected_version:payload.expectedVersion,
        p_active:payload.active,
        p_platform_fee_bps:payload.platformFeeBps,
        p_variable_cost_bps:payload.variableCostBps,
        p_minimum_contribution_bps:payload.minimumContributionBps,
        p_cashback_bps:payload.cashbackBps,
        p_direct_referral_bps:payload.directReferralBps,
        p_commission_hold_hours:payload.commissionHoldHours,
        p_reason:payload.reason,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="order-control"){
      if(payload.controlAction==="cancel-after-dispatch"){
        rpcName="admin_cancel_dispatched_order";
        rpcArgs={
          p_actor_user_id:user.id,
          p_order_id:payload.orderId,
          p_expected_version:payload.expectedVersion,
          p_reason:payload.reason,
          p_idempotency_key:idempotencyKey,
          p_request_hash:requestHash
        };
      }else{
        rpcName="admin_order_control_action";
        rpcArgs={
          p_actor_user_id:user.id,
          p_order_id:payload.orderId,
          p_action:payload.controlAction,
          p_expected_version:payload.expectedVersion,
          p_reason:payload.reason,
          p_idempotency_key:idempotencyKey,
          p_request_hash:requestHash
        };
      }
    }
    else if(action==="pilot-invite"){
      rpcName="admin_pilot_partner_invite_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_draft_id:payload.draftId,
        p_action:payload.inviteAction,
        p_token_hash:payload.tokenHash,
        p_expires_at:payload.expiresAt,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="assisted-merchant-onboarding"){
      rpcName="admin_assisted_merchant_onboarding_v2";
      rpcArgs={
        p_actor_user_id:user.id,
        p_draft_id:payload.draftId,
        p_trade_name:payload.tradeName,
        p_legal_name:payload.legalName,
        p_cnpj:payload.cnpj,
        p_responsible_name:payload.responsibleName,
        p_phone:payload.phone,
        p_whatsapp:payload.whatsapp,
        p_postal_code:payload.postalCode,
        p_city:payload.city,
        p_state:payload.state,
        p_address_text:payload.addressText,
        p_owner_user_id:payload.ownerUserId,
        p_owner_display_name:payload.ownerDisplayName,
        p_product_code:payload.productCode,
        p_product_name:payload.productName,
        p_pricing_mode:payload.pricingMode,
        p_min_price_cents:payload.minPriceCents,
        p_preferred_price_cents:payload.preferredPriceCents,
        p_max_price_cents:payload.maxPriceCents,
        p_pricing_strategy:payload.pricingStrategy,
        p_available_stock:payload.availableStock,
        p_payment_methods:payload.paymentMethods,
        p_delivery_fee_cents:payload.deliveryFeeCents,
        p_base_eta_minutes:payload.baseEtaMinutes,
        p_accepts_citywide:payload.acceptsCitywide,
        p_service_radius_km:payload.serviceRadiusKm,
        p_admin_notes:payload.adminNotes,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="confirm-launch-requirement"){
      rpcName="admin_confirm_launch_requirement";
      rpcArgs={
        p_actor_user_id:user.id,
        p_requirement_key:payload.requirementKey,
        p_status:payload.status,
        p_reason:payload.reason,
        p_evidence:payload.evidence?{note:payload.evidence}:{},
        p_expires_at:payload.expiresAt,
        p_metadata:{},
        p_source:payload.source,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="set-operation-mode"){
      rpcName="admin_operation_mode_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_mode:payload.mode,
        p_reason:payload.reason,
        p_source_sha:payload.sourceSha,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="set-platform-admin"){
      rpcName="admin_platform_admin_access_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_target_user_id:payload.targetUserId,
        p_active:payload.active,
        p_admin_role:payload.adminRole,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="incident-action"){
      rpcName="admin_incident_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_action:payload.incidentAction,
        p_incident_id:payload.incidentId,
        p_title:payload.title,
        p_description:payload.description,
        p_severity:payload.severity,
        p_source:payload.source,
        p_entity_type:payload.entityType,
        p_entity_id:payload.entityId,
        p_assigned_admin_id:payload.assignedAdminId,
        p_status:payload.incidentStatus,
        p_resolution_note:payload.resolutionNote,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(action==="enable-commerce"){
      rpcName="admin_operation_mode_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_mode:"PILOT",
        p_reason:payload.reason,
        p_source_sha:payload.sourceSha,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    else if(["verify-launch-portals","disable-commerce"].includes(action)){
      rpcName="admin_launch_control_action";
      rpcArgs={
        p_actor_user_id:user.id,
        p_action:action==="verify-launch-portals"?"record-portals":"disable-commerce",
        p_source_sha:action==="verify-launch-portals"?payload.sourceSha:null,
        p_customer_ok:action==="verify-launch-portals"?true:false,
        p_merchant_ok:action==="verify-launch-portals"?true:false,
        p_admin_ok:action==="verify-launch-portals"?true:false,
        p_idempotency_key:idempotencyKey,
        p_request_hash:requestHash
      };
    }
    const {data,error}=await admin.rpc(rpcName,rpcArgs);
    if(error)throw error;

    if(action==="merchant-billing-payment-request"
       &&payload.requestAction==="reject"
       &&payload.paymentRequestId){
      let providerCancellation={attempted:0,cancelled:0,failed:0,deferred:false};
      try{
        providerCancellation={
          ...(await cancelProviderChargesForPaymentRequest(
            admin,payload.paymentRequestId
          )),
          deferred:false
        };
      }catch(cancelError){
        console.error("provider cancellation handoff failed",String(cancelError));
        providerCancellation={attempted:0,cancelled:0,failed:1,deferred:true};
      }
      return json({...data,providerCancellation},200,origin);
    }

    if(action==="merchant-payment-capability"){
      return json({
        ...data,
        directPaymentsGlobalEnabled:
          String(Deno.env.get("MERCHANT_DIRECT_PAYMENTS_ENABLED")??"").trim()==="1"
      },200,origin);
    }

    return json(data,200,origin);


  }catch(error){
    if(error instanceof DomainError){
      return json({error:error.code,message:error.message},error.status,origin);
    }

    const message=error instanceof Error?error.message:String(error);
    if(message.includes("ADMIN_ACCESS_DENIED")){
      return json({error:"ADMIN_ACCESS_DENIED",message:"Esta conta não possui acesso administrativo."},403,origin);
    }
    if(message.includes("ADMIN_PERMISSION_DENIED")){
      return json({error:"ADMIN_PERMISSION_DENIED",message:"Seu perfil administrativo não possui permissão para esta ação."},403,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_ACCOUNT_NOT_CONNECTED")){
      return json({error:"MERCHANT_PAYMENT_ACCOUNT_NOT_CONNECTED",message:"A revenda precisa conectar a própria conta deste provedor antes de ativar a confirmação automática."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_ACCOUNT_NOT_READY")){
      return json({error:"MERCHANT_PAYMENT_ACCOUNT_NOT_READY",message:"A conexão da revenda com este provedor ainda não está pronta para confirmação automática."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_PREFLIGHT_FAILED")){
      return json({error:"MERCHANT_PAYMENT_PREFLIGHT_FAILED",message:"A verificação de ativação ainda possui bloqueios. Resolva os requisitos antes de ativar a confirmação automática."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_MERCHANT_NOT_ACTIVE")){
      return json({error:"MERCHANT_PAYMENT_MERCHANT_NOT_ACTIVE",message:"A revenda precisa estar operacionalmente ativa antes de habilitar pagamentos automáticos."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_AUTOMATED_ROUTE_REQUIRED")){
      return json({error:"MERCHANT_PAYMENT_AUTOMATED_ROUTE_REQUIRED",message:"A conta PSP ainda não possui uma rota automática ativa e vinculada para esta configuração."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_PILOT_IN_FLIGHT")){
      return json({error:"MERCHANT_PAYMENT_PILOT_IN_FLIGHT",message:"Já existe uma transação automática em validação para esta revenda e PSP."},409,origin);
    }
    if(message.includes("INVALID_MERCHANT_PAYMENT_CAPABILITY")){
      return json({error:"INVALID_MERCHANT_PAYMENT_CAPABILITY",message:"A confirmação automática ainda não está disponível para este provedor no TAMÃO."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_REVIEW_REQUIRED")){
      return json({error:"MERCHANT_PAYMENT_REVIEW_REQUIRED",message:"Existe uma transação da revenda em revisão; resolva-a antes de reativar pagamentos diretos."},409,origin);
    }
    if(message.includes("MERCHANT_PAYMENT_CAPABILITY_REFERENCE_REQUIRED")){
      return json({error:"MERCHANT_PAYMENT_CAPABILITY_REFERENCE_REQUIRED",message:"Informe a referência da ativação, reativação ou suspensão."},400,origin);
    }
    if(message.includes("LAST_SUPERADMIN_CANNOT_BE_REMOVED")){
      return json({error:"LAST_SUPERADMIN_CANNOT_BE_REMOVED",message:"O último Superadmin ativo não pode ser removido nem rebaixado."},409,origin);
    }
    if(message.includes("INVALID_ADMIN_ROLE")){
      return json({error:"INVALID_ADMIN_ROLE",message:"Perfil administrativo inválido."},400,origin);
    }
    if(message.includes("BILLING_PLAN_VERSION_CONFLICT")){
      return json({error:"BILLING_PLAN_VERSION_CONFLICT",message:"Este plano de cobrança mudou em outra sessão. Atualize o painel antes de salvar novamente."},409,origin);
    }
    if(message.includes("BILLING_PLAN_BELOW_ECONOMIC_FLOOR")){
      return json({error:"BILLING_PLAN_BELOW_ECONOMIC_FLOOR",message:"A taxa do plano não cobre o piso econômico atual de custos, contribuição e incentivos."},409,origin);
    }
    if(message.includes("FLEX_BILLING_PLAN_MUST_REMAIN_ACTIVE")){
      return json({error:"FLEX_BILLING_PLAN_MUST_REMAIN_ACTIVE",message:"O Flex Diário é o fallback financeiro obrigatório e não pode ser desativado."},409,origin);
    }
    if(message.includes("INCIDENT_NOT_FOUND")){
      return json({error:"INCIDENT_NOT_FOUND",message:"Incidente não encontrado."},404,origin);
    }
    if(message.includes("INVALID_INCIDENT_")||message.includes("INCIDENT_RESOLUTION_REQUIRED")||message.includes("INCIDENT_ASSIGNEE_NOT_ACTIVE_ADMIN")){
      return json({error:"INVALID_INCIDENT",message:"Revise os dados, responsável, status e resolução do incidente."},400,origin);
    }
    if(message.includes("ADMIN_USER_NOT_FOUND")){
      return json({error:"ADMIN_USER_NOT_FOUND",message:"Usuário permanente não encontrado."},404,origin);
    }
    if(message.includes("PERMANENT_IDENTITY_REQUIRED")){
      return json({error:"PERMANENT_IDENTITY_REQUIRED",message:"Administrador precisa usar uma conta permanente."},409,origin);
    }
    if(message.includes("LAST_ADMIN_CANNOT_BE_REMOVED")){
      return json({error:"LAST_ADMIN_CANNOT_BE_REMOVED",message:"O último administrador ativo não pode ser removido."},409,origin);
    }
    if(message.includes("LAUNCH_NOT_READY")){
      return json({error:"LAUNCH_NOT_READY",message:"A operação ainda possui pendências não resolvidas. Revise a Central de Produção."},409,origin);
    }
    if(message.includes("PRODUCT_CATEGORY_NOT_FOUND")){
      return json({error:"PRODUCT_CATEGORY_NOT_FOUND",message:"A categoria informada não existe."},404,origin);
    }
    if(message.includes("PRODUCT_PROFILE_NOT_FOUND")){
      return json({error:"PRODUCT_PROFILE_NOT_FOUND",message:"O produto informado não existe no registro."},404,origin);
    }
    if(message.includes("GLP_PRODUCT_CANONICAL_POLICY")){
      return json({error:"GLP_PRODUCT_CANONICAL_POLICY",message:"Produtos GLP possuem nome, classe, visibilidade e logística canônicos e não podem ser reclassificados."},409,origin);
    }
    if(message.includes("GENERAL_PRODUCT_CLASS_POLICY")){
      return json({error:"GENERAL_PRODUCT_CLASS_POLICY",message:"Produtos gerais precisam usar a classe logística doméstica e não podem imitar códigos reservados de GLP."},409,origin);
    }
    if(message.includes("INVALID_PRODUCT_CATEGORY")||message.includes("INVALID_PRODUCT_PROFILE")){
      return json({error:"INVALID_PRODUCT_REGISTRY",message:"Revise código, categoria, nome e regras do produto."},400,origin);
    }
    if(message.includes("COMMERCIAL_POLICY_CONTRIBUTION_UNFUNDED")){
      return json({error:"COMMERCIAL_POLICY_CONTRIBUTION_UNFUNDED",message:"A taxa da plataforma não cobre a reserva de custo e a contribuição mínima."},409,origin);
    }
    if(message.includes("COMMERCIAL_POLICY_REWARDS_UNFUNDED")){
      return json({error:"COMMERCIAL_POLICY_REWARDS_UNFUNDED",message:"Cashback e indicação excedem o orçamento disponível depois de custos e contribuição mínima."},409,origin);
    }
    if(message.includes("COMMERCIAL_POLICY_DISABLE_REQUIRES_PAUSE")){
      return json({error:"COMMERCIAL_POLICY_DISABLE_REQUIRES_PAUSE",message:"Pause a operação antes de desativar a política financeira."},409,origin);
    }
    if(message.includes("POLICY_VERSION_CONFLICT")){
      return json({error:"POLICY_VERSION_CONFLICT",message:"A política mudou desde que o painel foi carregado. Atualize antes de salvar."},409,origin);
    }
    if(message.includes("PAYMENT_REFUND_REVIEW_REQUIRED")){
      return json({error:"PAYMENT_REFUND_REVIEW_REQUIRED",message:"Existe um reembolso confirmado ligado a esta cobrança. Resolva a revisão antes de aprovar."},409,origin);
    }
    if(message.includes("PAYMENT_REFUND_ALREADY_RESOLVED")){
      return json({error:"PAYMENT_REFUND_ALREADY_RESOLVED",message:"Este reembolso já foi resolvido no Financeiro."},409,origin);
    }
    if(message.includes("PAYMENT_REFUND_NOT_LINKED")){
      return json({error:"PAYMENT_REFUND_NOT_LINKED",message:"Este reembolso não está ligado a uma cobrança TAMÃO; use a resolução de item não relacionado."},409,origin);
    }
    if(message.includes("PAYMENT_REFUND_LINKED_CANNOT_DISMISS")){
      return json({error:"PAYMENT_REFUND_LINKED_CANNOT_DISMISS",message:"Este reembolso pertence a uma cobrança TAMÃO e não pode ser descartado como não relacionado."},409,origin);
    }
    if(message.includes("PAYMENT_REFUND_NOT_FOUND")){
      return json({error:"PAYMENT_REFUND_NOT_FOUND",message:"Reembolso financeiro não encontrado."},404,origin);
    }
    if(message.includes("PAYMENT_EVENT_MATCHED_CANNOT_IGNORE")){
      return json({error:"PAYMENT_EVENT_MATCHED_CANNOT_IGNORE",message:"Este evento já corresponde exatamente a uma cobrança pendente. Resolva ou rejeite a cobrança antes de ignorar o evento."},409,origin);
    }
    if(message.includes("PAYMENT_EVENT_NOT_REVIEWABLE")){
      return json({error:"PAYMENT_EVENT_NOT_REVIEWABLE",message:"Este evento já foi encerrado ou não está mais em revisão."},409,origin);
    }
    if(message.includes("PAYMENT_EVENT_IGNORE_REASON_REQUIRED")){
      return json({error:"PAYMENT_EVENT_IGNORE_REASON_REQUIRED",message:"Informe por que este evento financeiro deve ser ignorado."},400,origin);
    }
    if(message.includes("PAYMENT_EVENT_MATCHED_REQUIRES_PROVIDER_APPROVAL")){
      return json({error:"PAYMENT_EVENT_MATCHED_REQUIRES_PROVIDER_APPROVAL",message:"Existe uma confirmação exata do PSP para esta cobrança. Use “Confirmar evento conciliado” para preservar a prova do provedor."},409,origin);
    }
    if(message.includes("PAYMENT_EVENT_NOT_MATCHED_TO_REQUEST")||message.includes("PAYMENT_EVENT_APPROVAL_MISMATCH")||message.includes("PROVIDER_PAYMENT_EVENT_APPROVAL_INCONSISTENT")){
      return json({error:"PAYMENT_EVENT_APPROVAL_MISMATCH",message:"O evento do provedor não corresponde mais exatamente a esta cobrança. Atualize a fila financeira antes de aprovar."},409,origin);
    }
    if(message.includes("PAYMENT_RECONCILIATION_KEY_ALREADY_USED")){
      return json({error:"PAYMENT_RECONCILIATION_KEY_ALREADY_USED",message:"Este identificador de pagamento já foi usado em outra cobrança. Confira a transação antes de aprovar."},409,origin);
    }
    if(message.includes("INVALID_RECONCILIATION_KEY")){
      return json({error:"INVALID_RECONCILIATION_KEY",message:"Informe um identificador único válido da transação ou recibo."},400,origin);
    }
    if(message.includes("FINANCIAL_POLICY_MISSING")){
      return json({error:"FINANCIAL_POLICY_MISSING",message:"A política financeira padrão não está disponível."},503,origin);
    }
    if(message.includes("ORDER_NOT_DISPATCHED_INCIDENT")){
      return json({error:"ORDER_NOT_DISPATCHED_INCIDENT",message:"Esta resolução é exclusiva para pedidos que já saíram e ainda não foram concluídos."},409,origin);
    }
    if(message.includes("ORDER_FINANCIAL_STATE_NOT_CANCELLABLE")){
      return json({error:"ORDER_FINANCIAL_STATE_NOT_CANCELLABLE",message:"O pedido já possui confirmação financeira ou entrega concluída e precisa ser tratado pelo fluxo de reversão."},409,origin);
    }
    if(message.includes("ORDER_ALREADY_DISPATCHED")){
      return json({error:"ORDER_ALREADY_DISPATCHED",message:"O pedido já saiu para entrega. Use a resolução de incidente pós-saída se a entrega falhou definitivamente."},409,origin);
    }
    if(message.includes("ORDER_NOT_RESCUABLE")){
      return json({error:"ORDER_NOT_RESCUABLE",message:"Este estado do pedido não permite reatribuição automática segura."},409,origin);
    }
    if(message.includes("ORDER_NOT_CANCELLABLE")||message.includes("ORDER_TERMINAL")){
      return json({error:"ORDER_NOT_CANCELLABLE",message:"Este pedido não pode ser cancelado por esta ação administrativa."},409,origin);
    }
    if(message.includes("ADMIN_ORDER_REASON_REQUIRED")){
      return json({error:"ADMIN_ORDER_REASON_REQUIRED",message:"Informe o motivo da intervenção administrativa."},400,origin);
    }
    if(message.includes("PILOT_PARTNER_NOT_FOUND")){
      return json({error:"PILOT_PARTNER_NOT_FOUND",message:"Parceiro não encontrado."},404,origin);
    }
    if(message.includes("PILOT_PARTNER_CANCELLED")){
      return json({error:"PILOT_PARTNER_CANCELLED",message:"Este cadastro de parceiro foi cancelado."},409,origin);
    }
    if(message.includes("PILOT_PARTNER_INVITE_NOT_ALLOWED")){
      return json({error:"PILOT_PARTNER_INVITE_NOT_ALLOWED",message:"Este parceiro já foi convertido ou cancelado e não pode receber novo convite."},409,origin);
    }
    if(message.includes("INVALID_PILOT_INVITE_EXPIRY")){
      return json({error:"INVALID_PILOT_INVITE_EXPIRY",message:"Validade do convite inválida."},400,origin);
    }
    if(message.includes("INVALID_PILOT_INVITE_ACTION")||message.includes("INVALID_PILOT_INVITE_TOKEN_HASH")){
      return json({error:"INVALID_PILOT_INVITE_ACTION",message:"Não foi possível validar a operação de convite de parceiro."},400,origin);
    }
    if(message.includes("OWNER_USER_NOT_FOUND")){
      return json({error:"OWNER_USER_NOT_FOUND",message:"A conta owner informada não existe ou ainda é anônima."},404,origin);
    }
    if(message.includes("PILOT_OWNER_MISMATCH")){
      return json({error:"PILOT_OWNER_MISMATCH",message:"O owner precisa ser a mesma conta permanente que reivindicou o convite deste parceiro."},409,origin);
    }
    if(message.includes("PILOT_OWNER_REQUIRED")){
      return json({error:"PILOT_OWNER_REQUIRED",message:"O parceiro precisa reivindicar o convite e concluir o cadastro antes da conversão."},409,origin);
    }
    if(message.includes("PILOT_PRODUCT_MISMATCH")){
      return json({error:"PILOT_PRODUCT_MISMATCH",message:"O produto não corresponde ao rascunho comercial do parceiro."},409,origin);
    }
    if(message.includes("INVALID_MERCHANT_IDENTITY")||message.includes("INVALID_MERCHANT_PHONE")||message.includes("INVALID_MERCHANT_ADDRESS")||message.includes("INVALID_PRICE_RANGE")){
      return json({error:"INVALID_ASSISTED_ONBOARDING",message:"Revise os dados cadastrais, endereço e faixa comercial informados."},400,origin);
    }
    if(message.includes("LAUNCH_BLOCKED_SECURITY")){
      return json({error:"LAUNCH_BLOCKED_SECURITY",message:"Existe um bloqueio técnico de segurança ou integridade que não pode ser ignorado."},409,origin);
    }
    if(message.includes("LAUNCH_WARNINGS_UNCONFIRMED")){
      return json({error:"LAUNCH_WARNINGS_UNCONFIRMED",message:"Existem alertas operacionais ainda não confirmados pelo administrador."},409,origin);
    }
    if(message.includes("LAUNCH_REQUIREMENT_NOT_ACTIVE")){
      return json({error:"LAUNCH_REQUIREMENT_NOT_ACTIVE",message:"Esta pendência já não está ativa. Atualize a Central de Produção."},409,origin);
    }
    if(message.includes("LAUNCH_CONFIRMATION_REASON_REQUIRED")){
      return json({error:"LAUNCH_CONFIRMATION_REASON_REQUIRED",message:"Informe o motivo da decisão administrativa."},400,origin);
    }
    if(message.includes("OPERATION_MODE_REASON_REQUIRED")){
      return json({error:"OPERATION_MODE_REASON_REQUIRED",message:"Informe o motivo da mudança do modo operacional."},400,origin);
    }
    if(message.includes("INVALID_OPERATION_MODE")){
      return json({error:"INVALID_OPERATION_MODE",message:"Modo operacional inválido."},400,origin);
    }
    if(message.includes("INVALID_OPERATION_MODE_TRANSITION")){
      return json({error:"INVALID_OPERATION_MODE_TRANSITION",message:"A mudança de modo não é válida para o estado operacional atual. Atualize a Central de Produção."},409,origin);
    }
    if(message.includes("platform_launch_control_mode_source_consistency")){
      return json({error:"PORTAL_SOURCE_SHA_MISMATCH",message:"Os portais mudaram depois da última verificação. Verifique os três portais novamente antes de ativar PILOT/LIVE."},409,origin);
    }
    if(message.includes("PORTAL_ATTESTATION_INVALID")){
      return json({error:"PORTAL_ATTESTATION_INVALID",message:"A verificação dos portais live não é válida."},409,origin);
    }
    if(message.includes("LAUNCH_CONTROL_MISSING")){
      return json({error:"LAUNCH_CONTROL_MISSING",message:"A autoridade de lançamento não está disponível."},503,origin);
    }
    if(message.includes("CNPJ_VERIFICATION_REQUIRED")){
      return json({error:"CNPJ_VERIFICATION_REQUIRED",message:"Valide o CNPJ antes de ativar a revenda."},409,origin);
    }
    if(message.includes("CNPJ_REVERIFICATION_REQUIRED")){
      return json({error:"CNPJ_REVERIFICATION_REQUIRED",message:"A verificação de CNPJ está ausente ou venceu e precisa ser refeita."},409,origin);
    }
    if(message.includes("ANP_REVERIFICATION_REQUIRED")){
      return json({error:"ANP_REVERIFICATION_REQUIRED",message:"A verificação ANP do GLP está ausente ou venceu e precisa ser refeita."},409,origin);
    }
    if(
      message.includes("ANP_VERIFICATION_REQUIRED")
      || message.includes("GLP_REGULATORY_VERIFICATION_REQUIRED")
      || message.includes("P13_REGULATORY_VERIFICATION_REQUIRED")
    ){
      return json({error:"ANP_VERIFICATION_REQUIRED",message:"Revenda com produto GLP ativo exige validação ANP antes da operação."},409,origin);
    }
    if(message.includes("PRELAUNCH_LEAD_NOT_FOUND")){
      return json({error:"PRELAUNCH_LEAD_NOT_FOUND",message:"Lead não encontrado."},404,origin);
    }
    if(message.includes("PRELAUNCH_LEAD_CLOSE_NOTE_REQUIRED")){
      return json({error:"PRELAUNCH_LEAD_CLOSE_NOTE_REQUIRED",message:"Informe o motivo do encerramento."},400,origin);
    }
    if(message.includes("PRELAUNCH_LEAD_FINAL")||message.includes("INVALID_LEAD_TRANSITION")){
      return json({error:"PRELAUNCH_LEAD_STATE_CONFLICT",message:"Este lead já mudou de etapa. Atualize o painel."},409,origin);
    }
    if(message.includes("PUBLIC_REQUEST_NOT_FOUND")){
      return json({error:"PUBLIC_REQUEST_NOT_FOUND",message:"Solicitação não encontrada."},404,origin);
    }
    if(message.includes("PUBLIC_REQUEST_ALREADY_CLOSED")||message.includes("INVALID_PUBLIC_REQUEST_TRANSITION")){
      return json({error:"PUBLIC_REQUEST_STATE_CONFLICT",message:"Esta solicitação já mudou de estado. Atualize o painel."},409,origin);
    }
    if(message.includes("PUBLIC_REQUEST_RESOLUTION_REQUIRED")){
      return json({error:"PUBLIC_REQUEST_RESOLUTION_REQUIRED",message:"Informe como a solicitação foi tratada."},400,origin);
    }
    if(message.includes("SUPPORT_CASE_NOT_FOUND")){
      return json({error:"SUPPORT_CASE_NOT_FOUND",message:"Atendimento não encontrado."},404,origin);
    }
    if(message.includes("SUPPORT_CASE_ALREADY_CLOSED")||message.includes("INVALID_SUPPORT_TRANSITION")){
      return json({error:"SUPPORT_CASE_STATE_CONFLICT",message:"O atendimento já mudou de estado. Atualize o painel."},409,origin);
    }
    if(message.includes("SUPPORT_RESOLUTION_NOTE_REQUIRED")){
      return json({error:"SUPPORT_RESOLUTION_NOTE_REQUIRED",message:"Informe como o atendimento foi resolvido."},400,origin);
    }
    if(message.includes("FINANCIAL_ITEM_NOT_OPEN")){
      return json({error:"FINANCIAL_ITEM_NOT_OPEN",message:"Este item financeiro já foi processado."},409,origin);
    }
    if(message.includes("FINANCIAL_REFERENCE_REQUIRED")){
      return json({error:"FINANCIAL_REFERENCE_REQUIRED",message:"Informe uma referência de conciliação para concluir a operação financeira."},400,origin);
    }

    if(message.includes("REFERRAL_REVIEW_NOT_FOUND")){
      return json({error:"REFERRAL_REVIEW_NOT_FOUND",message:"A revisão de indicação não foi encontrada."},404,origin);
    }
    if(message.includes("REFERRAL_REVIEW_ALREADY_FINAL")){
      return json({error:"REFERRAL_REVIEW_ALREADY_FINAL",message:"Esta revisão de indicação já possui decisão final."},409,origin);
    }
    if(message.includes("REFERRAL_REWARD_ALREADY_REVERSED")){
      return json({error:"REFERRAL_REWARD_ALREADY_REVERSED",message:"A liquidação financeira deste pedido já foi revertida; a comissão não pode ser aprovada."},409,origin);
    }
    if(message.includes("PILOT_MERCHANT_NOT_PENDING")){
      return json({error:"PILOT_MERCHANT_NOT_PENDING",
        message:"O cadastro piloto só pode ser vinculado a uma revenda pendente e offline. Atualize a empresa antes de aprovar."},409,origin);
    }
    if(message.includes("PILOT_CATALOG_CONFLICT")){
      return json({error:"PILOT_CATALOG_CONFLICT",
        message:"Esse produto já possui preço ou estoque operacional. O cadastro piloto não pode sobrescrever o catálogo existente."},409,origin);
    }
    if(message.includes("MERCHANT_OWNERSHIP_CONFLICT")){
      return json({error:"MERCHANT_OWNERSHIP_CONFLICT",message:"Este CNPJ já possui outro owner ativo. Use um fluxo explícito de transferência de propriedade."},409,origin);
    }
    if(message.includes("MERCHANT_REJECTED_EXISTS")){
      return json({error:"MERCHANT_REJECTED_EXISTS",message:"Já existe uma revenda rejeitada com este CNPJ. Revise o histórico antes de aprovar."},409,origin);
    }
    if(message.includes("INVALID_MERCHANT_STATUS_TRANSITION")){
      return json({error:"INVALID_MERCHANT_STATUS_TRANSITION",message:"A mudança de status solicitada não é válida para o estado atual da revenda."},409,origin);
    }
    if(message.includes("APPLICATION_ALREADY_APPROVED")){
      return json({error:"APPLICATION_ALREADY_APPROVED",message:"Esta aplicação já foi aprovada e não pode ser rejeitada."},409,origin);
    }

    if(message.includes("IDEMPOTENCY_CONFLICT")){
      return json({error:"IDEMPOTENCY_CONFLICT",message:"A chave desta operação já foi usada com outro conteúdo."},409,origin);
    }
    if(message.includes("IDEMPOTENCY_STATE_INVALID")){
      return json({error:"IDEMPOTENCY_STATE_INVALID",message:"Não foi possível confirmar o estado idempotente da operação."},409,origin);
    }

    console.error("admin-ops failed",message);
    return json({error:"INTERNAL_ERROR",message:"Não foi possível executar a operação administrativa."},500,origin);
  }
});
