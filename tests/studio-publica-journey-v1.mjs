import './studio-publica-refund-v2.mjs';
import assert from 'node:assert/strict';
import {createStudioPublicaCommerce,validPublicaIntent} from '../supabase/functions/_shared/studio-publica-commerce-v1.mjs';
import {createStudioPublicaHandler} from '../supabase/functions/_shared/studio-publica-api-v1.mjs';
import {PUBLICA_PLANS} from '../supabase/functions/_shared/studio-publica-plans-v1.mjs';
import {normalizePremiumPayment} from '../supabase/functions/_shared/studio-premium-provider-proof-v1.mjs';
const owner='a0000000-0000-4000-8000-000000000001',page='b0000000-0000-4000-8000-000000000001',order='c0000000-0000-4000-8000-000000000001',offerId='d0000000-0000-4000-8000-000000000001',requestId='e0000000-0000-4000-8000-000000000001',sellerId='123456789',paymentId='123456789012',reference='tamao-studio-premium-'+order.replaceAll('-','');
const actor={id:owner,email:'fixture@example.invalid',email_confirmed_at:'2020-01-01T00:00:00Z',is_anonymous:false};
const account={verifiedPlatform:true,sellerId,token:'APP_USR-fixture-not-real-credential'};
const terms='Fixture terms — not for real sale',approvalSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(terms))),x=>x.toString(16).padStart(2,'0')).join('');
const doc={version:1,theme:'midnight',title:'Teste',subtitle:'',blocks:[{type:'text',heading:'Sobre',body:'Descrição'}]};
const canonical={kind:'tamao.publica',version:1,content:doc};
for(const plan of PUBLICA_PLANS){
 const productKey=plan.key,grossCents=plan.cents,durationDays=plan.days;
 const offer={id:offerId,productKey,grossCents,durationDays,policyVersion:'p1',termsVersion:'t1',currency:'BRL',approvalSha256,terms};
 const intent={pageId:page,productKey,grossCents,durationDays,policyVersion:'p1',termsVersion:'t1',requestId,offerId,approvalSha256,termsAccepted:true};
 assert.equal(validPublicaIntent(intent),true);assert.equal(validPublicaIntent({...intent,grossCents:plan.cents+1}),false);
 const createdAt=new Date(Date.now()-300000).toISOString(),confirmedAt=new Date(Date.now()-1000).toISOString();
 let anchored=false,claimed=false,issuable=true,receiptState='absent',reversedCents=0,posts=0,deliveries=0,providerBody=null,seen=[];
 const term={orderId:order,startsAt:confirmedAt,expiresAt:new Date(Date.parse(confirmedAt)+durationDays*86400000).toISOString()};
 const rpc=async(name,args)=>{
  seen.push([name,args]);let data=null;
  if(name==='studio_publica_offer_v1')data=offer;
  else if(name==='studio_publica_intent_v1'){assert.equal(args.p_actor,owner);assert.equal(args.p_page,page);assert.equal(args.p_gross,grossCents);data={orderId:order,pageId:page};}
  else if(name==='studio_publica_scope_v1'){if(args.p_actor===owner&&args.p_page===page&&args.p_order===order)data={orderId:order,pageId:page,productKey,grossCents,durationDays,anchored,issuable};}
  else if(name==='studio_publica_issue_v1'){assert.equal(args.p_seller,sellerId);if(args.p_step==='anchor'){anchored=true;data=reference;}else if(!claimed){claimed=true;data='acquired';}else data='existing';}
  else if(name==='studio_premium_context_candidate_v1'){assert.ok(anchored);data={expected:{id:order,ownerId:owner,productKey,policyVersion:'p1',reference,currency:'BRL',grossCents,sellerId,createdAt,providerPaymentId:receiptState==='absent'?null:paymentId},receiptState,grantState:'absent',reversedCents};}
  else if(name==='studio_premium_record_receipt_candidate_v1'){assert.equal(args.p_amount,grossCents);assert.equal(args.p_payment,paymentId);receiptState=args.p_status==='refunded'?'revoked':args.p_status;reversedCents=args.p_reversed;data=receiptState;}
  else if(name==='studio_premium_apply_candidate_v1'){receiptState='held';data='applied';}
  else if(name==='studio_publica_deliver_v1'){assert.equal(receiptState,'confirmed');deliveries++;data=term;}
  else throw Error('Unexpected RPC '+name);
  return {data,error:null};
 };
 const provider={fetchPayment:async(path,opts)=>{
  assert.equal(opts.method,'GET');
  if(path.startsWith('/v1/payments/search?'))return {ok:true,body:{paging:{total:providerBody?1:0,offset:0},results:providerBody?[{id:paymentId,external_reference:reference}]:[]}};
  assert.equal(path,'/v1/payments/'+paymentId);return {ok:true,body:providerBody};
 },readJson:async r=>r.body};
 const deps={rpc,provider,verifyAccount:async()=>({kind:'verified',account}),fetchImpl:async(url,opt)=>{
  posts++;assert.equal(url,'https://api.mercadopago.com/v1/payments');assert.equal(opt.headers['X-Idempotency-Key'],'studio-premium-v1-'+order);
  const payload=JSON.parse(opt.body);assert.equal(payload.transaction_amount,grossCents/100);assert.equal(payload.description,'TAMÃO Studio — hospedagem de página');
  return new Response('{"untrusted":"not evidence"}');
 }};
 const closed=createStudioPublicaCommerce(deps),commerce=createStudioPublicaCommerce({...deps,salesEnabled:true});
 assert.equal(await closed.catalog(productKey),null);assert.deepEqual(await closed.intent(actor,intent),{state:'disabled'});assert.equal(seen.length,0);
 assert.deepEqual(await commerce.catalog(productKey),offer);
 assert.deepEqual(await commerce.intent(actor,intent),{state:'intent_created',orderId:order,pageId:page});
 assert.deepEqual(await commerce.payment({...actor,id:page},page,order,'request'),{state:'review'});assert.equal(posts,0);
 assert.deepEqual(await commerce.payment(actor,page,order,'recover'),{state:'not_issued'});
 assert.deepEqual(await commerce.payment(actor,page,order,'request'),{state:'recover'});
 assert.deepEqual(await commerce.payment(actor,page,order,'request'),{state:'recover'});assert.equal(posts,1);
 assert.deepEqual(await commerce.payment(actor,page,order,'recover'),{state:'recover'});
 providerBody={id:paymentId,collector_id:sellerId,external_reference:reference,currency_id:'BRL',payment_method_id:'pix',live_mode:true,transaction_amount:grossCents/100,transaction_amount_refunded:0,status:'approved',status_detail:'accredited',date_created:createdAt,date_approved:confirmedAt};
 const expected={id:order,ownerId:owner,productKey,policyVersion:'p1',reference,currency:'BRL',grossCents,sellerId,createdAt,providerPaymentId:null};
 assert.deepEqual(await normalizePremiumPayment(providerBody,expected,paymentId,new Date().toISOString()),{kind:'review'});
 providerBody.transaction_amount=(grossCents+1)/100;
 assert.deepEqual(await commerce.payment(actor,page,order,'recover'),{state:'review'});assert.equal(deliveries,0);
 providerBody.transaction_amount=grossCents/100;issuable=false;
 assert.deepEqual(await closed.payment(actor,page,order,'request'),{state:'disabled'});
 assert.deepEqual(await closed.payment(actor,page,order,'recover'),{state:'delivered',term});assert.equal(posts,1);assert.equal(deliveries,1);
 providerBody={...providerBody,status:'refunded',status_detail:'refunded',transaction_amount_refunded:grossCents/100};
 assert.deepEqual(await closed.payment(actor,page,order,'recover'),{state:'reversed'});assert.equal(deliveries,1);
}
let calls=[],ready=true;
const apiDeps={enabled:true,authenticate:async token=>token==='owner-token'?actor:null,validPublicKey:key=>key==='public-key',
 ownerQuota:async id=>assert.equal(id,owner),publicQuota:async()=>{},reportQuota:async()=>{},
 rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='studio_publica_ready_v1'?ready:name==='studio_publica_view_v1'?{source:'tamao_publica_v1',slug:'publica-teste',revision:2,document:canonical}:name==='studio_publica_visit_v1'?true:name==='studio_publica_mine_v1'?[]:{id:page},error:null};},
 commerce:{catalog:async()=>null},decodeJpeg:async()=>false};
const api=createStudioPublicaHandler(apiDeps);
async function invoke(body,origin='https://tamao.com.br',token='owner-token',handler=api){
 const headers={'content-type':'application/json','authorization':'Bearer '+token};if(origin)headers.origin=origin;else headers.apikey=token;
 const response=await handler(new Request('https://edge.invalid/studio-publica',{method:'POST',headers,body:JSON.stringify(body)}));
 assert.equal(response.headers.get('cache-control'),'no-store');return {status:response.status,body:await response.json()};
}
assert.deepEqual(await invoke({action:'mine'}),{status:200,body:{pages:[]}});
assert.equal((await invoke({action:'mine',actor:page})).status,400);
assert.equal((await invoke({action:'queue'})).status,403);
assert.equal((await invoke({action:'mine'},'https://untrusted.invalid')).status,403);
assert.equal((await invoke({action:'mine'},'https://tamao.com.br','public-key')).status,401);
assert.equal((await invoke({action:'view',slug:'publica-teste'},'','public-key')).status,200);
assert.equal((await invoke({action:'visit',slug:'publica-teste',revision:2},'','public-key')).status,200);
assert.equal((await invoke({action:'mine'},'','public-key')).status,403);
assert.equal((await invoke({action:'submit',pageId:page,requestId,expectedRevision:1,document:doc,confirmPublic:false})).status,400);
assert.equal((await invoke({action:'submit',pageId:page,requestId,expectedRevision:1,document:doc,confirmPublic:true})).status,200);
assert.deepEqual(calls.at(-1)[1].p_document,canonical);
assert.equal(calls.at(-1)[0],'studio_publica_submit_v4');
assert.equal(calls.at(-1)[1].p_keep,false);
const save={action:'submit',pageId:page,requestId,expectedRevision:1,document:doc,confirmPublic:true,keepForFix:true};
assert.equal((await invoke({...save,keepForFix:'true'})).status,400);
assert.equal((await invoke(save)).status,200);
assert.equal(calls.at(-1)[1].p_keep,true);
const discard={action:'discard-fix',pageId:page,expectedRevision:4};
assert.equal((await invoke(discard)).status,200);
assert.deepEqual(calls.at(-1),['studio_publica_discard_fix_v4',{p_actor:owner,p_id:page,p_expected:4}]);
assert.equal((await invoke({...discard,owner:page})).status,400);
assert.equal((await invoke(discard,'https://admin.tamao.com.br')).status,403);
assert.equal((await invoke({action:'catalog'})).body.offers.length,0);
{
 const admin='https://admin.tamao.com.br',approval={action:'approve',pageId:page,requestId,expectedRevision:4,snapshotRevision:4};
 assert.equal((await invoke(approval)).status,403);
 assert.equal((await invoke({...approval,actor:page},admin)).status,400);
 assert.equal((await invoke(approval,admin)).status,200);
 assert.deepEqual(calls.at(-1),['studio_publica_review_v1',{p_actor:owner,p_id:page,p_action:'approve',p_key:requestId,p_expected:4,p_snapshot:4,p_report_key:null}]);
 const refusal={...approval,action:'reject',reason:'link',item:1};
 assert.equal((await invoke(refusal)).status,403);
 for(const extra of [{reason:'other'},{reason:'privacy'},{item:0},{item:13},{item:null},{note:'private'},{reason:'text',item:1.1}]){
  assert.equal((await invoke({...refusal,...extra},admin)).status,400);
 }
 assert.equal((await invoke(refusal,admin)).status,200);
 assert.deepEqual(calls.at(-1),['studio_publica_reject_v4',{p_actor:owner,p_id:page,p_key:requestId,p_expected:4,p_snapshot:4,p_reason:'link',p_item:1}]);
 assert.equal((await invoke({...refusal,reason:'privacy',item:null},admin)).status,200);
 console.log('PUBLICA_FEEDBACK_API_OK: moderator only, required reason and valid target, owner opt-in and removal');
 const resolve={...approval,action:'resolve',snapshotRevision:2,reportKey:'a'.repeat(64)};
 assert.equal((await invoke({...resolve,reportKey:'not-valid'},admin)).status,400);
 assert.equal((await invoke(resolve,admin)).status,200);
 assert.deepEqual(calls.at(-1),['studio_publica_review_v1',{p_actor:owner,p_id:page,p_action:'resolve',p_key:requestId,p_expected:4,p_snapshot:2,p_report_key:resolve.reportKey}]);
}
ready=false;assert.equal((await invoke({action:'mine'})).status,503);
const contract={action:'contract',pageId:page,orderId:order};
assert.equal((await invoke(contract)).status,200);
assert.deepEqual(calls.at(-1),['studio_publica_contract_v1',{p_actor:owner,p_page:page,p_order:order}]);
assert.equal((await invoke({...contract,ownerId:owner})).status,400);
assert.equal((await invoke(contract,'','public-key')).status,403);
assert.equal((await invoke(contract,'https://admin.tamao.com.br')).status,403);
assert.equal((await invoke({action:'mine'},'https://tamao.com.br','owner-token',createStudioPublicaHandler({...apiDeps,enabled:false}))).status,503);
console.log('STUDIO_PUBLICA_JOURNEY_OK: all 3 plans, one-shot central Pix, verified recovery, price mismatch, closure, reversal, confirmed Auth, public/report/owner permission and canonical submission; fixtures only.');

import {createPublicaHostedRoute,PUBLICA_ENDPOINT} from '../scripts/studio-publica-route-v1.mjs';
let routed=[],available=true,unsafeCache=false,redirect=false;
const hosted=createPublicaHostedRoute({publicKey:'sb_publishable_fixture_only_123456789',fetcher:async(url,opts)=>{
 assert.equal(url,PUBLICA_ENDPOINT);assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');assert.equal(opts.headers.authorization,undefined);
 const payload=JSON.parse(opts.body);routed.push(payload);
 const data=!available?{error:'NOT_FOUND'}:payload.action==='view'?{source:'tamao_publica_v1',slug:payload.slug,revision:2,document:canonical}:{accepted:true};
 return new Response(JSON.stringify(data),{status:redirect?302:available?200:404,headers:{'content-type':'application/json','cache-control':unsafeCache?'public,max-age=3600':'no-store'}});
}});
const url='https://tamao.com.br/publica/publica-teste/';
let result=await hosted(new Request(url));assert.equal(result.status,200);assert.match(await result.text(),/Denunciar conteúdo/);assert.equal(routed.filter(x=>x.action==='visit').length,1);
result=await hosted(new Request(url,{method:'HEAD'}));assert.equal(result.status,200);assert.equal(routed.filter(x=>x.action==='visit').length,1);
result=await hosted(new Request(url+'denunciar/'));assert.equal(result.status,200);assert.match(await result.text(),/name="revision" value="2"/);
const report=new Request(url+'denunciar/',{method:'POST',headers:{origin:'https://tamao.com.br','content-type':'application/x-www-form-urlencoded'},body:'revision=2&reason=fraud'});
result=await hosted(report);assert.equal(result.status,200);assert.match(await result.text(),/Denúncia recebida/);assert.deepEqual(routed.at(-1),{action:'report',slug:'publica-teste',revision:2,reason:'fraud'});
result=await hosted(new Request(url+'denunciar/',{method:'POST',headers:{origin:'https://evil.invalid','content-type':'application/x-www-form-urlencoded'},body:'revision=2&reason=fraud'}));assert.equal(result.status,403);
assert.equal((await hosted(new Request('https://evil.invalid/publica/publica-teste/'))).status,404);
available=false;assert.equal((await hosted(new Request(url))).status,404);
available=true;unsafeCache=true;assert.equal((await hosted(new Request(url))).status,503);
unsafeCache=false;redirect=true;assert.equal((await hosted(new Request(url))).status,503);
console.log('STUDIO_PUBLICA_ROUTE_OK: fixed endpoint, current public projection, no forwarding, no cache, no redirect, visits, reporting, withdrawal.');

import {studioPublicaEnabled,tamaoPagesFunctionsRouting} from '../scripts/cloudflare-functions-routes-v1-1074.mjs';
assert.equal(studioPublicaEnabled({}),true);
assert.equal(studioPublicaEnabled({TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'0'}),false);
assert.equal(studioPublicaEnabled({TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'1'}),true);
assert.throws(()=>studioPublicaEnabled({TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED:'maybe'}));
for(const role of ['customer','partner','admin']){
 const normal=JSON.parse(tamaoPagesFunctionsRouting(role,{studioPublic:true}));
 assert.ok(!normal.include.includes('/publica/*'));
 const enabled=JSON.parse(tamaoPagesFunctionsRouting(role,{studioPublic:true,studioPublica:true}));
 assert.equal(enabled.include.includes('/publica/*'),role==='customer');
 assert.equal(enabled.include.includes('/criacao/*'),role==='customer');
}
console.log('STUDIO_PUBLICA_ROUTING_GATE_OK: official release, explicit rollback, customer only, free routes preserved.');
