import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHmac} from 'node:crypto';
import {independentAdsCredentialConfig as config,verifyIndependentAdsSeller as verify,
 independentAdsProviderReadiness as readiness} from '../supabase/functions/_shared/ads-platform-credentials.mjs';
import {verifyMercadoPagoWebhook,moneyToCents} from '../supabase/functions/_shared/mercadopago.js';

const TOKEN='APP_USR-'+('p'.repeat(32)),SECRET='platform-webhook-secret-example';
const platform={MERCADOPAGO_ACCESS_TOKEN:TOKEN,MERCADOPAGO_WEBHOOK_SECRET:SECRET};
const env=values=>name=>values[name];
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
let requests=[];
const provider=async(url,options)=>{
 requests.push({url,options});
 assert.equal(url,'https://api.mercadolibre.com/users/me');
 assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
 assert.equal(options.method??'GET','GET');
 return response({id:123456789,tags:['normal']});
};
const resolved=await verify(config(env(platform)),{fetchImpl:provider});
assert.deepEqual(resolved,{token:TOKEN,sellerId:'123456789',credentialMode:'platform'});
assert.equal(requests.length,1);
const ready=await readiness(env(platform),{fetchImpl:provider});
assert.equal(ready.readyForFinancialHomologation,true);
assert.equal(ready.credentialMode,'platform');
assert(!JSON.stringify(ready).includes(TOKEN));assert(!JSON.stringify(ready).includes(SECRET));
assert(!JSON.stringify(ready).includes('123456789'),'readiness does not expose account identity');

for(const key of ['ADS_MP_CHECKOUT_ENABLED','ADS_MP_WEBHOOK_ENABLED']){
 for(const value of ['false','invalid']){
  const r=await readiness(env({...platform,[key]:value}),{fetchImpl:provider});
  assert.equal(r.readyForFinancialHomologation,false,'explicit disable/unknown value wins');
 }
}
for(const key of ['ADS_MP_ACCESS_TOKEN','ADS_MP_SELLER_ID','ADS_MP_WEBHOOK_SECRET']){
 const partial=config(env({...platform,[key]:key==='ADS_MP_SELLER_ID'?'123456789':'incomplete'}));
 assert.equal(partial.mode,'dedicated');
 assert.notEqual(partial.token,TOKEN,'partial dedicated credentials never use platform token');
 assert.equal((await readiness(env({...platform,[key]:'incomplete'}),{fetchImpl:provider}))
  .readyForFinancialHomologation,false);
}
const dedicated={...platform,ADS_MP_ACCESS_TOKEN:TOKEN,ADS_MP_SELLER_ID:'123456789',
 ADS_MP_WEBHOOK_SECRET:'dedicated-secret-example',ADS_MP_CHECKOUT_ENABLED:'true',ADS_MP_WEBHOOK_ENABLED:'true'};
assert.equal((await readiness(env(dedicated),{fetchImpl:provider})).readyForFinancialHomologation,true);
await assert.rejects(verify(config(env({...dedicated,ADS_MP_SELLER_ID:'987654321'})),{fetchImpl:provider}),/MISMATCH/);
for(const body of [{id:12},{id:123456789,tags:['test_user']},null])
 await assert.rejects(verify(config(env(platform)),{fetchImpl:async()=>response(body)}));
for(const fetchImpl of [async()=>response({},401),async()=>new Response('not json'),
 async()=>new Response('x'.repeat(20001)),async()=>{throw Error('network failed')}]){
 const r=await readiness(env(platform),{fetchImpl});assert.equal(r.sellerVerified,false);
 assert.equal(r.readyForFinancialHomologation,false);
}
const paused=config(env({...platform,ADS_MP_CHECKOUT_ENABLED:'false',ADS_MP_WEBHOOK_ENABLED:'false'}));
assert.equal((await verify(paused,{fetchImpl:provider})).sellerId,'123456789',
 'receipt reconciliation and refund identity checks remain possible while sales are paused');
assert.equal((await readiness(env({MERCADOPAGO_ACCESS_TOKEN:TOKEN}),{fetchImpl:provider}))
 .readyForFinancialHomologation,false,'missing signature secret blocks new checkout');

// Execute the actual signed webhook, not a parallel implementation of it.
const source=read('supabase/functions/ads-payment-webhook-mercadopago/index.ts')
 .replace(/^import[\s\S]*?;\n/gm,'').replace(/:(?:unknown|string|Request|any)\b/g,'');
async function webhookFixture(values=platform){
 const gets=[],writes=[];let handler;
 const payment={id:12345678901,collector_id:123456789,transaction_amount:19.9,currency_id:'BRL',
  external_reference:'tamao-ads-ind-'+('a'.repeat(32)),status:'approved',status_detail:'accredited',live_mode:true};
 const context=vm.createContext({URL,Response,TextEncoder,crypto,Date,JSON,Number,String,Array,
  Deno:{env:{get:env({...values,SUPABASE_URL:'https://project.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-key'})},
   serve:fn=>handler=fn},
  independentAdsCredentialConfig:config,
  verifyIndependentAdsSeller:c=>verify(c,{fetchImpl:async()=>{gets.push('seller');return response({id:123456789})}}),
  verifyMercadoPagoWebhook,moneyToCents,
  mercadoPagoFetch:async(path,options)=>{gets.push(path);assert.equal(options.accessToken,TOKEN);return response(payment)},
  readMercadoPagoJson:r=>r.json(),
  createClient:()=>({rpc:async(name,args)=>{
   writes.push({name,args});return {data:{source:'ads_independent_payment_fact_v1_886',recorded:true,
    autoPublished:false,netSettlementVerified:false,paymentApproved:true},error:null};
  }})});
 vm.runInContext(source,context);
 const request=(valid=true)=>{
  const ts=String(Math.floor(Date.now()/1000)),requestId='actual-signed-fixture';
  const signature=createHmac('sha256',values.MERCADOPAGO_WEBHOOK_SECRET??SECRET)
   .update('id:12345678901;request-id:'+requestId+';ts:'+ts+';').digest('hex');
  return new Request('https://project.invalid/functions/v1/ads-payment-webhook-mercadopago?data.id=12345678901',{
   method:'POST',headers:{'content-type':'application/json','x-request-id':requestId,
    'x-signature':'ts='+ts+',v1='+(valid?signature:'0'.repeat(64))},
   body:JSON.stringify({type:'payment',action:'payment.updated',data:{id:'12345678901'}})});
 };
 return {handler,request,gets,writes,payment};
}
{
 const f=await webhookFixture();assert.equal((await f.handler(f.request(false))).status,401);
 assert.equal(f.gets.length,0,'unauthenticated webhook must not query provider');assert.equal(f.writes.length,0);
 assert.equal((await f.handler(f.request())).status,200);assert.equal(f.writes.length,1);
 assert.deepEqual(f.gets,['seller','/v1/payments/12345678901']);
 assert.equal(f.writes[0].name,'ads_independent_payment_fact_v1_886');
 assert.equal(f.writes[0].args.p_collector_id,'123456789');assert.equal(f.writes[0].args.p_amount_cents,1990);
}
{
 const f=await webhookFixture();f.payment.collector_id=987654321;
 assert.equal((await f.handler(f.request())).status,403);assert.equal(f.writes.length,0);
}
{
 const f=await webhookFixture();f.payment.live_mode=false;
 assert.equal((await f.handler(f.request())).status,403);assert.equal(f.writes.length,0);
}
{
 const f=await webhookFixture();f.payment.external_reference='tamao-ads-'+('a'.repeat(32))+'-v1';
 const r=await f.handler(f.request());assert.equal(r.status,200);
 assert.equal((await r.json()).reason,'legacy_ads_disabled');assert.equal(f.writes.length,0);
}
{
 const f=await webhookFixture({...platform,ADS_MP_WEBHOOK_ENABLED:'false'});
 assert.equal((await f.handler(f.request())).status,503);assert.equal(f.gets.length,0);
}
const checkout=read('supabase/functions/ads-independent-checkout/index.ts');
assert(checkout.indexOf('await creds()')<checkout.indexOf('admin.rpc("ads_independent_checkout_reserve'));
const worker=read('supabase/functions/payment-reconcile/index.ts');
assert(worker.indexOf('auth.data!==true')<worker.indexOf("get('inspect')"));
assert(worker.indexOf("get('inspect')")<worker.indexOf("admin.rpc('platform_payment_reconciliation_claim'"));
assert.match(worker,/adsCredentials:async\(\)=>\{\s*return await verifyIndependentAdsSeller/);
console.log('PASS: existing platform account, dedicated account isolation, explicit disables, provider identity failures, signed real webhook and private read-only inspection.');


const {platformMercadoPagoReceiverConfig:central,verifyPlatformMercadoPagoReceiver}=await import('../supabase/functions/_shared/mercadopago.js');
const {inspectAdsReceiverAlignment:alignment}=await import('../supabase/functions/_shared/ads-platform-credentials.mjs');
const pinned={...platform,STUDIO_PREMIUM_MP_SELLER_ID:'123456789'};
const canonical={...platform,MERCADOPAGO_PLATFORM_SELLER_ID:'123456789'};
const strictProvider=async(url,init)=>{
 assert.equal(url,'https://api.mercadolibre.com/users/me');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
 return response({id:123456789,site_id:'MLB',tags:['normal']});
};
for(const values of [pinned,canonical,{...pinned,...canonical}]){
 const c=central(env(values));assert.equal(c.kind,'configured');assert.equal(c.expectedSellerId,'123456789');assert.equal(c.accessToken,TOKEN);
 assert(!JSON.stringify(c).includes(TOKEN));assert.equal((await verifyPlatformMercadoPagoReceiver(env(values),{fetchImpl:strictProvider})).kind,'verified');
 assert.deepEqual(await alignment(env(values),{fetchImpl:strictProvider}),{state:'same_receiver',credentialMode:'platform',readOnly:true});
}
for(const values of [platform,{...pinned,MERCADOPAGO_PLATFORM_SELLER_ID:'987654321'},{...canonical,STUDIO_PREMIUM_MP_SELLER_ID:'invalid'},{...platform,ADS_MP_SELLER_ID:'123456789'},{...canonical,MERCADOPAGO_ACCESS_TOKEN:''}]){
 assert.equal(central(env(values)).kind,'review');
 assert.equal((await alignment(env(values),{fetchImpl:async()=>{throw Error('must not query');}})).state,'platform_unverified');
}
const alternate='APP_USR-'+('a'.repeat(32));
const adsAligned={...canonical,...dedicated,ADS_MP_ACCESS_TOKEN:alternate};
let identityCalls=0;
const sameSeller=async(url,init)=>{identityCalls++;assert([TOKEN,alternate].some(t=>init.headers.Authorization==='Bearer '+t));return strictProvider(url,init);};
assert.deepEqual(await alignment(env(adsAligned),{fetchImpl:sameSeller}),{state:'same_receiver',credentialMode:'dedicated',readOnly:true});assert.equal(identityCalls,2);
assert.equal((await alignment(env({...adsAligned,ADS_MP_SELLER_ID:'987654321'}),{fetchImpl:strictProvider})).state,'configured_receiver_conflict');
assert.equal((await alignment(env({...canonical,ADS_MP_ACCESS_TOKEN:alternate}),{fetchImpl:strictProvider})).state,'ads_unverified');
const mismatch=async(url,init)=>init.headers.Authorization==='Bearer '+alternate?response({id:987654321,site_id:'MLB',tags:[]}):strictProvider(url,init);
assert.equal((await alignment(env(adsAligned),{fetchImpl:mismatch})).state,'ads_unverified');
assert.equal((await alignment(env(canonical),{fetchImpl:async()=>response({id:123456789,site_id:'MLB',tags:['test_user']})})).state,'platform_unverified');
assert(!JSON.stringify(await alignment(env(adsAligned),{fetchImpl:sameSeller})).includes('123456789'));
console.log('PASS: canonical receiver, safe legacy alias, conflicting pins rejected, Ads alignment read-only, no credentials exposed.');


const {assertAdsIssuanceReceiver}=await import('../supabase/functions/_shared/ads-platform-credentials.mjs');
const guard=(values,credentials,fetchImpl=strictProvider)=>assertAdsIssuanceReceiver(env(values),credentials,{fetchImpl});
await guard(canonical,{token:TOKEN,sellerId:'123456789'});
await guard(adsAligned,{token:alternate,sellerId:'123456789'},sameSeller);
await assert.rejects(guard(canonical,{token:TOKEN,sellerId:'987654321'}),/ADS_CANONICAL_RECEIVER_UNVERIFIED/);
await assert.rejects(guard(adsAligned,{token:alternate,sellerId:'123456789'},mismatch),/ADS_CANONICAL_RECEIVER_UNVERIFIED/);
await assert.rejects(guard(platform,{token:TOKEN,sellerId:'123456789'}),/ADS_CANONICAL_RECEIVER_UNVERIFIED/);
await assert.rejects(guard(canonical,{token:'fixture',sellerId:'123456789'}),/ADS_CANONICAL_RECEIVER_UNVERIFIED/);
await assert.rejects(guard(canonical,{token:TOKEN,sellerId:'123456789'},async()=>{throw Error('network');}),/ADS_CANONICAL_RECEIVER_UNVERIFIED/);
console.log('PASS: issuance guard verifies the actual token and receiver; invalid pin, mismatch and outage fail closed.');


const {inspectHistoricalAdsReceiver}=await import('../supabase/functions/_shared/ads-platform-credentials.mjs');
const historicRow={status:'approved',collector_id:'123456789',provider_payment_id:'12345678901',external_reference:'tamao-ads-credit-'+('a'.repeat(32)),amount_cents:1990};
const historicPayment={id:12345678901,collector_id:123456789,external_reference:historicRow.external_reference,transaction_amount:19.9,currency_id:'BRL',payment_method_id:'pix',live_mode:true,status:'approved',status_detail:'accredited',transaction_amount_refunded:0};
let historyCalls=[];
const historicalFetch=(patch={})=>async(url,options)=>{
 historyCalls.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
 if(url==='https://api.mercadolibre.com/users/me')return response({id:123456789,site_id:'MLB',tags:['normal']});
 assert.equal(url,'https://api.mercadopago.com/v1/payments/12345678901');
 return response({...historicPayment,...patch});
};
const checkHistory=(row=historicRow,fetchImpl=historicalFetch())=>inspectHistoricalAdsReceiver(env(platform),row,{fetchImpl});
const result=await checkHistory();
assert.deepEqual(result,{state:'historical_receiver_confirmed',readOnly:true,financialActionTaken:false});
assert.equal(historyCalls.length,2);
assert(!JSON.stringify(result).includes(TOKEN));assert(!JSON.stringify(result).includes('123456789'));
assert.equal(central(env(platform)).kind,'review','history is not a substitute for approved authorization pin');
for(const patch of [{id:12345678902},{collector_id:987654321},{external_reference:'foreign'},{transaction_amount:20},{currency_id:'USD'},{payment_method_id:'card'},{live_mode:false},{status:'refunded'},{status_detail:'partially_refunded'},{transaction_amount_refunded:1},{transaction_amount_refunded:null}]){
 assert.equal((await checkHistory(historicRow,historicalFetch(patch))).state,'payment_unverified');
}
historyCalls=[];assert.equal((await checkHistory(null)).state,'no_history');
assert.equal((await checkHistory({...historicRow,collector_id:'bad'})).state,'history_unverified');assert.equal(historyCalls.length,0);
assert.equal((await checkHistory(historicRow,async()=>response({id:987654321,site_id:'MLB',tags:[]}))).state,'current_identity_unverified');
const adminSource=read('supabase/functions/admin-ops/index.ts');
const start=adminSource.indexOf('if(action==="ads-independent-psp-preflight")');
const end=adminSource.indexOf('if(action==="ads-independent-refund-provider")',start);
const diagnostic=adminSource.slice(start,end);
assert.match(diagnostic,/inspectHistoricalAdsReceiver/);assert.match(diagnostic,/historicalReceiverState:historicalReceiver.state/);
assert.match(diagnostic,/readyForFinancialHomologation:receiverAlignment.state==="same_receiver"/);
assert(!diagnostic.includes('.insert(')&&!diagnostic.includes('.update('));
console.log('PASS: previous paid Pix rechecked by central token without issuance, historical proof separated from approval, mismatches fail closed.');
