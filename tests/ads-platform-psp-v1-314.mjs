import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261016080000_ads_platform_psp_v1_314.sql');
const hardening=read('supabase/migrations/20261016090000_ads_psp_hardening_v1_314_1.sql');
const expiryGuard=read('supabase/migrations/20261016093000_ads_psp_expiry_guard_v1_314_2.sql');
const a=read('supabase/functions/admin-ops/index.ts');
const m=read('supabase/functions/merchant-ops/index.ts');
const admin=read('js/admin-activations.js');
const merchant=read('js/merchant.js');
new vm.Script(admin,{filename:'admin-activations.js'});
new vm.Script(merchant,{filename:'merchant.js'});

for(const token of [
 'create trigger ads_psp_checkout_immutable_v1_314_before_update',
 'ADS_PSP_CHECKOUT_IDENTITY_IMMUTABLE',
 "p_payment_data->>'external_reference' is distinct from v_reference",
 "p_payment_data->>'currency_id' is distinct from 'BRL'",
 "p_payment_data->>'collector_id' is distinct from v_c.collector_id",
 "p_payment_data->>'amount_cents' is distinct from v_c.amount_cents::text",
 "coalesce(v_payment_status,'') not in ('approved','refunded','charged_back')",
 "v_detail is distinct from 'accredited'",
 "v_payment_status='approved' and v_detail='partially_refunded'",
 "v_c.status<>'payment_approved'"
])assert.ok(hardening.includes(token),'Missing V1.314.1 PSP fail-closed invariant: '+token);
for(const token of [
 'ads_receivable_external_checkout_guard_v1_314',
 "old.status='issued'","new.status='canceled'",
 "'reserved','checkout_ready','payment_approved'",
 'ADS_RECEIVABLE_EXTERNAL_CHECKOUT_REQUIRES_PROVIDER_REVIEW',
 'before update on public.platform_ads_receivables_v1_313'
])assert.ok(expiryGuard.includes(token),'External cancellation lock: '+token);
for(const token of [
 'const expiresAt=new Date(',
 'expiration_date_from:new Date().toISOString()',
 'expiration_date_to:expiresAt.toISOString()',
 'expires:true'
])assert.ok(a.includes(token),'Checkout expiry protection: '+token);
assert.ok(a.indexOf('const expiresAt=new Date(')<a.indexOf('p_operation:"reserve"'),
 'Due date must be validated before reserving an external PSP payment');
for(const token of [
 'String(preference?.collector_id??"")!==sellerId',
 'preference.items.length!==1',
 'moneyToCents(preference.items[0]?.unit_price)!==item.amountCents',
 'moneyToCents(payment?.transaction_amount)',
 'status==="approved"&&detail==="partially_refunded"',
 'idempotencyKey:"ads-"+reserved.data.externalReference'
])assert.ok(a.includes(token),'Missing V1.314.1 provider verification: '+token);

for(const t of [
 'platform_ads_psp_checkouts_v1_314','platform_ads_psp_events_v1_314',
 'enable row level security','revoke all on public.platform_ads_psp_checkouts_v1_314',
 'revoke all on public.platform_ads_psp_events_v1_314',
 "a.admin_role='superadmin'","mm.member_role in ('owner','manager')",
 "status='bilateral_accepted'","v_r.status not in ('issued','canceled')",
 'ADS_PSP_DOCUMENT_HASH_MISMATCH','ADS_PSP_CHECKOUT_VERSION_CONFLICT',
 'ADS_PSP_REQUEST_REUSE','ADS_PSP_APPROVAL_NOT_PROVEN',
 "'approved'","'accredited'","'refunded'","'charged_back'",
 'ADS_PSP_DIFFERENT_PAYMENT_ID','p_payment_data','external_reference',
 "v_c.amount_cents::text","v_c.collector_id",
 "status in ('reserved','checkout_ready','payment_approved','payment_reversed')",
 "'adsLive',false","'merchantBillingSeparate',true",
 "v_r.due_date>=(clock_timestamp() at time zone 'America/Sao_Paulo')::date",
 'platform_admin_audit'
]){
 const must=t==='ADS_PSP_DOCUMENT_HASH_MISMATCH'?'ADS_PSP_INSTRUMENT_OR_STATEMENT_INVALID':t;
 assert.ok(sql.includes(must),'SQL invariant '+must);
}
assert.ok(!/insert into public\.(merchant_billing_payment_requests|merchant_billing_payment_events|merchant_billing_provider_charges)/.test(sql));
assert.ok(!/update public\.(ads_placement_controls|merchant_ads_campaigns|merchant_billing)/.test(sql));
for(const t of [
 '"ads-psp-read"','if(action==="ads-psp-read")',
 'if(action==="ads-psp-action")','admin_ads_psp_read_v1_314',
 'admin_ads_psp_action_v1_314','String(adminAccess.admin_role||"")!=="superadmin"',
 'ADS_MP_CHECKOUT_ENABLED','ADS_MP_ACCESS_TOKEN','ADS_MP_SELLER_ID',
 'https://api.mercadolibre.com/users/me',
 'identity?.id','mercadoPagoFetch("/checkout/preferences"',
 'mercadoPagoFetch("/v1/payments/"+paymentId',
 'safeMercadoPagoUrl','moneyToCents','external_reference',
 'ADS_PSP_ALREADY_RESERVED','ADS_PSP_PREFERENCE_UNCONFIRMED',
 'status==="approved"&&detail==="accredited"',
 '["refunded","charged_back"]','adsLive:false'
])assert.ok(a.includes(t),'Admin PSP invariant '+t);
for(const t of [
 '"ads-psp"','if(action==="ads-psp")',
 'merchant_ads_psp_view_v1_314','data.adsLive!==false',
 'data.merchantBillingSeparate!==true'
])assert.ok(m.includes(t),'Merchant PSP invariant '+t);
assert.ok(admin.includes('adminAdsPspView()'));
assert.ok(admin.includes("['adsPsp','ads-psp-read','admin_ads_psp_v1_314']"));
assert.ok(merchant.includes('merchantAdsPspSection(m)'));
const merchantId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const checkout={
 status:'checkout_ready',amountCents:15900,currency:'BRL',externalReference:'tamao-ads-'+merchantId.replaceAll('-','')+'-v2',
 checkoutUrl:'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=official',
 paymentApproved:false,providerStatus:null,verifiedAt:null
};
let role='owner',phase=0;const rt={merchant:{merchantId,memberRole:role}};
const tail=merchant.slice(merchant.indexOf('// V1.314 — merchant can open'));
const ctx=vm.createContext({
 merchantRuntime:rt,merchantInvoke:async()=>({
  source:'merchant_ads_psp_view_v1_314',merchantId,readOnly:true,adsLive:false,
  merchantBillingSeparate:true,checkout:phase===0?null:checkout
 }),toast:()=>{},render:()=>{},esc:s=>String(s),Number,String,Promise
});
vm.runInContext(tail+'\nthis.readCheckout=merchantAdsPspLoad;this.showCheckout=merchantAdsPspSection;',ctx);
assert.equal((await ctx.readCheckout()).checkout,null);
phase=1;assert.equal((await ctx.readCheckout()).checkout?.status,'checkout_ready');
const section=ctx.showCheckout(rt.merchant);
assert.match(section,/159,00/);
assert.match(section,/mercadopago.com.br/);
assert.match(section,/rel="noopener noreferrer"/);
assert.match(section,/não prova o recebimento/);
rt.merchant.memberRole='support';assert.equal(ctx.showCheckout(rt.merchant),'');
console.log('V1.314 PASS — platform-only provider checkout; account/amount checks, founder gate, no callback-based paid state.');


const legacyAction=a.slice(a.indexOf('if(action==="ads-psp-action")'),a.indexOf('if(action==="ads-psp-action")')+22000);
const creation=legacyAction.slice(legacyAction.indexOf('if(operation==="create")'),legacyAction.indexOf('const paymentId=String(body.paymentId||"").trim();'));
assert.match(creation,/await assertAdsIssuanceReceiver\(\(key:string\)=>Deno.env.get\(key\),\{token,sellerId\}\)/);
assert(creation.indexOf('await assertAdsIssuanceReceiver')<creation.indexOf('p_operation:"reserve"'));
assert(creation.indexOf('p_operation:"reserve"')<creation.indexOf('mercadoPagoFetch("/checkout/preferences"'));
const historical=legacyAction.slice(legacyAction.indexOf('const paymentId=String(body.paymentId||"").trim();'));
assert(!historical.slice(0,historical.indexOf('mercadoPagoFetch("/v1/payments/"+paymentId')).includes('assertAdsIssuanceReceiver'));
const preflight=a.slice(a.indexOf('if(action==="ads-independent-psp-preflight")'),a.indexOf('if(action==="ads-independent-refund-provider")'));
assert.match(preflight,/inspectAdsReceiverAlignment/);
assert.match(preflight,/canonicalReceiverState:receiverAlignment.state/);
assert.match(preflight,/readyForFinancialHomologation:receiverAlignment.state==="same_receiver"/);
const independentUi=read('js/admin-ads-independent.js');
assert.doesNotThrow(()=>new vm.Script(independentUi));
assert.match(independentUi,/Recebedor único TAMÃO/);
assert.match(independentUi,/canonicalReceiverState==='same_receiver'/);
console.log('PASS: legacy issuance guarded before reservation; read-only alignment and historical reconciliation separated.');
