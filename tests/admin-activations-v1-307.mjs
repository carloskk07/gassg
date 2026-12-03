import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('js/admin-activations.js'),admin=read('js/admin.js');
const html=read('index.html'),styles=read('css/components.css');
new vm.Script(src,{filename:'admin-activations.js'});
assert.ok(html.includes('js/admin-activations.js'));
assert.ok(admin.includes("activations:new Set(['superadmin','operations'])"));
assert.ok(admin.includes("typeof adminActivationDeskView==='function'?adminActivationDeskView(d):adminActivationsFallbackView()"));
assert.ok(admin.includes("adminMenuButton('activations','Ativações'"));
assert.ok(admin.includes("if(next==='activations')adminActivationLoadOnDemand()"));
assert.ok(styles.includes('.admin-activation-grid'));
assert.ok(!src.includes('adminPerform(\'ads-publish'), 'read-only modules never publish Ads');

let role='superadmin',user='owner',calls=[],scrolls=[],show=true,focuses=[],journeyPresent=true;
let delayedRead=null;
const governance={source:'admin_governance_gates_v1_304',readOnly:true,
  runtime:{merchantDirectPaymentsEnabled:false},
  cities:[{city:'São Gabriel',commerceEnabled:false}]};
const providers={
  'clube-coupon-commercial-status':{ok:true,source:'clube_commercial_release_status_v1_819',
    commercialEnabled:true,privateEmergencyStop:false},
  'ads-independent-read':{source:'admin_ads_independent_read_v1_884',
    billingEnabled:false,revenueCents:0,independentlyAuditedImpressions:0,
    fixedFeeSalesEnabled:false,deliveryEnabled:false,rows:[]},
  'ads-placement-readiness':{source:'admin_ads_placement_readiness_v1_236',readOnly:true,publicEnabled:false,billingEnabled:false,readyToSell:false,approvedCreatives:0},
  'ads-campaign-queue':{source:'admin_ads_campaign_queue_v1_233',noCharge:true,adsLive:false,submittedCount:0},
  'clube-campaign-queue':{source:'admin_clube_campaign_queue_v1_241',readOnly:true,couponSalesEnabled:false,campaignsActive:0,activeInterests:0},
  'clube-terms-queue':{source:'admin_clube_terms_queue_v1_242',readOnly:true,couponSalesEnabled:false,noContractsSigned:true,totalReviews:0},
  'commercial-intake-read':{source:'admin_marketing_intake_v1_308',readOnly:true,adsPublicationEnabled:false,couponSalesEnabled:false,noMoneyMovement:true,
    controls:[{moduleKey:'ads_proposals',enabled:true,version:1,reason:'Preserved'},{moduleKey:'clube_proposals',enabled:true,version:1,reason:'Preserved'}]},
  'ads-sales-plans':{source:'admin_ads_sales_plans_v1_309',readOnly:true,noCharge:true,adsLive:false,
    revenueCents:0,contractsSigned:0,totalPlans:0,approvedCreatives:0,rows:[]},
  'ads-offers-read':{source:'admin_ads_offers_v1_310',readOnly:true,noCharge:true,adsLive:false,
    contractsSigned:0,revenueCents:0,notifiedExternally:false,totalOffers:0,interestedResponses:0,rows:[]},
  'ads-dossiers-read':{source:'admin_ads_dossiers_v1_311',readOnly:true,noCharge:true,adsLive:false,
    contractsSigned:0,revenueCents:0,paymentRequestsCreated:0,totalDossiers:0,rows:[]},
  'ads-instruments-read':{source:'admin_ads_instruments_v1_312',readOnly:true,noCharge:true,adsLive:false,
    paymentRequestsCreated:0,deliveryVerified:false,notIcpCertified:true,totalInstruments:0,rows:[]},
  'ads-receivables-read':{source:'admin_ads_receivables_v1_313',readOnly:true,
    verifiedPayments:0,collectedRevenueCents:0,pspChargeCreated:false,adsLive:false,
    merchantBillingSeparate:true,totalReceivables:0,issuedReceivables:0,unverifiedReports:0,rows:[]},
  'ads-psp-read':{source:'admin_ads_psp_v1_314',readOnly:true,adsLive:false,
    merchantBillingSeparate:true,refundReviewRequired:true,platformPspConfigured:false,
    totalCheckouts:0,providerApprovedCount:0,providerApprovedGrossCents:0,rows:[]},
  'ads-mp-triage-read':{source:'admin_ads_mp_triage_v1_317',readOnly:true,adsLive:false,
    automaticReconciliation:false,providerSnapshotOnly:true,paymentStateChanged:false,
    refundsAlwaysRequireProviderCheck:true,totalUniquePaymentObservations:0,
    actionableObservations:0,priorityOneObservations:0,rows:[]},
  'ads-psp-freshness-read':{source:'admin_ads_psp_freshness_v1_318',readOnly:true,snapshotOnly:true,
    automaticReconciliation:false,paymentStateChanged:false,adsLive:false,merchantBillingSeparate:true,
    totalCheckouts:0,needsReview:0,urgentCount:0,staleApprovals:0,overdueUnconfirmed:0,
    stalledReservations:0,rows:[]},
  'ads-psp-merchant-reviews':{source:'admin_ads_psp_review_requests_v1_319',
    readOnly:true,paymentStateChanged:false,automaticReconciliation:false,adsLive:false,
    merchantBillingSeparate:true,totalRequests:0,pendingRequests:0,rows:[]},
  'ads-launch-readiness':{source:'admin_ads_launch_readiness_v1_320',readOnly:true,
    snapshotAt:new Date().toISOString(),merchantBillingSeparate:true,noAutomaticActivation:true,
    providerLookupPerformed:false,verifiedRevenueCents:null,publicAdsVerified:false,
    creativesApproved:0,plansContactReady:0,merchantInterests:0,dossiersReviewed:0,
    bilateralAcceptances:0,statementsIssued:0,checkoutsReady:0,lastKnownApprovedPayments:0,
    staleApprovals24h:0,reversalsRecorded:0,publicEnabled:false,billingEnabled:false,
    verifiedDeliveryEnabled:false,platformPspConfig:{
      explicitlyEnabled:false,providerTokenConfigured:false,providerSellerConfigured:false,
      canAttemptAuthenticatedLookup:false,liveAccountVerified:false,providerCharged:false}},
  'ads-assistance-read':{source:'admin_ads_assistance_v1_323',readOnly:true,
    totalRequests:0,openRequests:0,rows:[],messagesSent:0,contactPerformed:false,
    adsLive:false,paymentCreated:false,noAutomaticOutreach:true},
  'ads-contact-reports-read':{source:'admin_ads_contacts_v1_324',readOnly:true,
    totalManualReports:0,followupsDue:0,rows:[],automatedMessagesSent:0,
    deliveryIndependentlyVerified:false,noAutomaticOutreach:true,
    adsLive:false,paymentCreated:false},
  'ads-contact-feedback-read':{source:'admin_ads_contact_feedback_v1_325',readOnly:true,
    totalMerchantFeedback:0,awaitingMerchantFeedback:0,rows:[],messagesSent:0,
    deliveryProven:false,adsLive:false,paymentCreated:false},
  'ads-feedback-returns-read':{source:'admin_ads_feedback_returns_v1_326',readOnly:true,
    totalPlans:0,followupsDue:0,rows:[],messagesSent:0,contactPerformed:false,
    deliveryProven:false,adsLive:false,paymentCreated:false},
  'ads-return-execution-read':{source:'admin_ads_return_execution_v1_327',readOnly:true,
    totalPlans:0,scheduledPlans:0,attemptsDeclared:0,followupsDue:0,rows:[],
    automaticMessagesSent:0,independentDeliveryProof:false,adsLive:false,paymentCreated:false},
  'ads-return-closeout-read':{source:'admin_ads_return_feedback_closeout_v1_328',readOnly:true,
    totalAttemptsDeclared:0,awaitingMerchantFeedback:0,confirmedByMerchant:0,
    disputedOrFollowupRequested:0,rows:[],messagesSent:0,
    independentDeliveryProof:false,adsLive:false,paymentCreated:false},
  'ads-leads-read':{source:'admin_ads_leads_v1_322',readOnly:true,
    snapshotAt:new Date().toISOString(),totalOptedIn:0,creativeApproved:0,preparingCreative:0,
    rows:[],contactPerformed:false,notificationSent:false,paymentCreated:false,
    adsLive:false,noAutomaticOutreach:true},
  'ads-mp-inbox-read':{source:'admin_ads_mp_inbox_v1_316',readOnly:true,
    automaticReconciliation:false,webhookCannotMarkPaid:true,adsLive:false,
    totalEvents:0,rows:[]}
};
const runtime={
 section:'activations',session:{user:{id:user}},governance:{loadedFor:user,role},
 pushReliability:{loadedFor:user,checkedAt:new Date().toISOString(),
   data:{source:'admin_push_reliability_v1_294',readOnly:true,
     gates:{automaticDeliveryVerified:false,senderEnabled:false,cronEnabled:false},
     summary:{registeredDevices:0,reportedWarning7d:0}}}
};
const env=vm.createContext({
  adminRuntime:runtime,adminCurrentRole:()=>role,adminReady:()=>show,
  adminRoleCanSection:s=>['superadmin','operations'].includes(role)&&
    (role==='superadmin'||s!=='finance'),adminInvoke:async({action})=>{
      calls.push(action);if(action==='ads-placement-readiness'&&delayedRead)return delayedRead;return providers[action];
  },adminLoadGovernanceGates:async()=>{runtime.governance.loadedFor=user;runtime.governance.role=role;return governance},
  adminPushReliabilityLoadFromUi:async()=>null,adminSetSection:s=>calls.push('go:'+s),
  adminOpenTask:id=>{calls.push('task:'+id);return true;},
  requestAnimationFrame:fn=>fn(),document:{querySelector:s=>({scrollIntoView:()=>scrolls.push(s)}),getElementById:id=>journeyPresent?{focus:()=>focuses.push(id),scrollIntoView:()=>scrolls.push(id)}:null},
  esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
  formatDateTime:s=>String(s),render:()=>{},Number,String,Date,Promise
});
vm.runInContext(src+'\nthis.load=adminActivationLoad;this.view=adminActivationDeskView;this.go=adminActivationGo;this.jump=adminActivationJump;this.forget=adminActivationForget;this.desk=adminActivationDesk;this.settle=adminActivationSettleReads;',env);
// The queue is lazy, bounded, order-preserving and stops after invalidation.
let active=0,peak=0,started=0,allow=true;
const releases=[];
const queued=Array.from({length:12},(_,index)=>async()=>{
  started++;active++;peak=Math.max(peak,active);
  await new Promise(resolve=>releases.push(resolve));
  active--;
  if(index===2)throw Error('isolated read failed');
  return index;
});
const queuedResult=env.settle(queued,()=>allow);
assert.equal(started,6,'Only six tasks may start immediately');
for(const release of releases.splice(0))release();
while(started<12)await Promise.resolve();
assert.equal(peak,6);
for(const release of releases.splice(0))release();
const outcomes=await queuedResult;
assert.equal(outcomes[0].value,0);
assert.equal(outcomes[2].status,'rejected');
assert.equal(outcomes[11].value,11);
started=0;active=0;peak=0;
const revoked=env.settle(queued,()=>allow);
assert.equal(started,6);
allow=false;
for(const release of releases.splice(0))release();
await revoked;
assert.equal(started,6,'Revoked queue must not start remaining reads');
assert.equal(await env.load({force:true})!=null,true);
assert.equal(calls.filter(x=>typeof x==='string').length,25);
let view=env.view({commercialPolicy:{policy_version:4}});
assert.match(view,/Central de consulta e acesso aos controles reais/);
assert.match(view,/Finalizações comerciais por módulo/);
assert.match(view,/Atalhos da Central de Ativações/);
const journeyKeys=['modules','governance','opportunities','proposals','payments'];
const initialCalls=calls.length;
for(const key of journeyKeys){
  assert.equal(view.split('id="activation-journey-'+key+'"').length-1,1);
  assert.ok(view.includes("adminActivationJump('"+key+"')"));
  assert.equal(env.jump(key),true);
  assert.equal(focuses.at(-1),'activation-journey-'+key);
  assert.equal(scrolls.at(-1),'activation-journey-'+key);
}
assert.equal(calls.length,initialCalls,'Journey jump is local navigation, no reads or writes');
assert.equal(env.jump('arbitrary'),false);
journeyPresent=false;
assert.equal(env.jump('payments'),false);
journeyPresent=true;
runtime.section='overview';
assert.equal(env.jump('modules'),false);
runtime.section='activations';
assert.match(view,/Clube — cupons pagos/);
assert.match(view,/Autorizado/);
assert.match(view,/Publicidade independente — período fixo/);
assert.match(view,/Publicidade por créditos/);
assert.match(view,/Consultar painel de créditos/);
assert.match(view,/Esta Central não consulta o saldo nem a abertura dos créditos/);
assert.match(view,/O que falta para faturar com propostas legadas de revendas/);
assert.match(view,/Não é o diagnóstico de abertura dos créditos por visualização/);
assert.match(view,/Recargas por visualização têm controles próprios no painel de créditos/);
assert.match(view,/Contratação desabilitada/);
assert.match(view,/Propostas legadas e governança/);
assert.doesNotMatch(view,/Vendas bloqueadas/,'a legacy Club proposal is not a paid-coupon sale gate');
assert.match(view,/Modo global desligado/);
assert.match(view,/Consultas confirmadas: 27 de 27\./);
assert.match(view,/Duração da última consulta:/);
assert.ok(Number.isFinite(env.desk.durationMs)&&env.desk.durationMs>=0);
assert.doesNotMatch(view,/Quais consultas precisam de conferência/);
const savedDate=env.desk.checkedAt;
env.desk.checkedAt=new Date(Date.now()-121000).toISOString();
const expiredView=env.view({});
assert.match(expiredView,/Consulta expirada/);
assert.doesNotMatch(expiredView,/Duração da última consulta:|Quais consultas precisam de conferência/);
assert.doesNotMatch(expiredView,/Modo global desligado/);
assert.doesNotMatch(expiredView,/Contratação desabilitada/);
env.desk.checkedAt=savedDate;
env.desk.loading=true;
assert.match(env.view({}),/Consulta em andamento/);
env.desk.loading=false;
assert.match(view,/Nenhum controle desta página/i);
assert.doesNotMatch(view,/onclick="adminPerform/);
env.go('ads');assert.ok(calls.includes('go:partners'));assert.ok(scrolls.includes('.admin-ads-campaigns'));
const beforeAdsNav=calls.length;
env.go('creditAds');env.go('independentAds');
assert.deepEqual(calls.slice(beforeAdsNav),['task:ads-credit','task:ads-finance']);
assert.ok(scrolls.includes('.admin-ads-workspace'));
assert.match(admin,/id:'ads-credit',section:'ads',tab:'campaigns',pane:'credit'/);
assert.match(admin,/id:'ads-finance',section:'ads',tab:'campaigns',pane:'finance'/);
providers['ads-placement-readiness']={source:'unknown',publicEnabled:true};
await env.load({force:true});view=env.view({});
assert.match(view,/Publicidade para revendas \(legada\)/);
assert.match(view,/Consultas parcialmente confirmadas: 26 de 27\./);
assert.match(view,/Quais consultas precisam de conferência \(1\)/);
assert.match(view,/<li>Publicidade para revendas<\/li>/);
assert.doesNotMatch(view,/<li>Cupons pagos<\/li>/);
assert.match(view,/Não confirmado/);
assert.doesNotMatch(view,/Exibição bloqueada/);
// A logout/relogin of the same actor must not admit an older privileged result.
let finishOld;
delayedRead=new Promise(resolve=>{finishOld=resolve;});
const oldLoad=env.load({force:true});
assert.equal(env.desk.loading,true);
env.forget();
assert.equal(env.desk.data,null);
assert.equal(env.desk.loading,false);
assert.equal(env.desk.checkedAt,null);
assert.equal(env.desk.durationMs,null);
delayedRead=null;
const replacement=await env.load({force:true});
assert.ok(replacement);
finishOld(providers['ads-placement-readiness']);
assert.equal(await oldLoad,null,'Revoked read must not publish evidence after same-account login');
assert.equal(env.desk.data,replacement);
assert.equal(env.desk.loading,false);
let finishPrevious;
delayedRead=new Promise(resolve=>{finishPrevious=resolve;});
const previous=env.load({force:true});
user='other';runtime.session={user:{id:user}};
delayedRead=null;
const otherEvidence=await env.load({force:true});
assert.ok(otherEvidence);
finishPrevious(providers['ads-placement-readiness']);
assert.equal(await previous,null);
assert.equal(env.desk.actor,'other');
assert.equal(env.desk.data,otherEvidence);
assert.equal(env.desk.loading,false);
assert.match(admin,/function adminPurgeSensitiveReads\(\)\{\s*if\(typeof adminActivationForget==='function'\)adminActivationForget\(\)/);
assert.match(admin,/async function adminSignOut\(\)\{\s*if\(typeof adminActivationForget==='function'\)adminActivationForget\(\)/);
role='operations';
// The previous actor's push evidence must not count for the new actor.
// The UI loader is a no-op in this VM, so the stale cache remains intentional.
const operations=await env.load({force:true});
assert.ok(operations);
assert.equal(operations.push,null,'Reject cached push evidence from another actor');
assert.equal(runtime.pushReliability.loadedFor,'owner');
const operationsView=env.view({});
assert.match(operationsView,/Consultas parcialmente confirmadas: 23 de 25\./);
assert.match(operationsView,/<li>Publicidade para revendas<\/li>/);
assert.match(operationsView,/<li>Avisos às revendas<\/li>/);
assert.doesNotMatch(operationsView,/<li>(Cupons pagos|Publicidade independente)<\/li>/);
// Model a successful fresh push read for the current actor separately.
runtime.pushReliability={...runtime.pushReliability,loadedFor:user,checkedAt:new Date().toISOString()};
const refreshedOperations=await env.load({force:true});
assert.ok(refreshedOperations.push);
const refreshedOperationsView=env.view({});
assert.match(refreshedOperationsView,/Consultas parcialmente confirmadas: 24 de 25\./);
assert.match(refreshedOperationsView,/<li>Publicidade para revendas<\/li>/);
assert.doesNotMatch(refreshedOperationsView,/<li>(Avisos às revendas|Cupons pagos|Publicidade independente)<\/li>/);
role='readonly';runtime.governance.role=role;
view=env.view({});assert.equal(view,'','readonly cannot see the restricted activation desk');
assert.equal(env.jump('payments'),false,'readonly cannot jump within forbidden section');
const beforeDeniedAds=calls.length;
env.go('creditAds');env.go('independentAds');
assert.equal(calls.length,beforeDeniedAds,'readonly cannot navigate to advertising tasks from restricted desk');
const requestsBeforeReadonly=calls.length;
assert.equal(await env.load({force:true}),null,'readonly cannot fetch forbidden activation sources');
assert.equal(calls.length,requestsBeforeReadonly,'readonly cannot issue the 25 protected reads');
view=env.view({});
assert.ok(!view.includes("adminActivationGo('payments')"),'readonly must not navigate into finance');
role='support';assert.equal(await env.load({force:true}),null);
assert.equal(env.view({}),'');
console.log('V1.307 PASS — role gates, source checks, read-only desk, fail-closed display and official navigation.');
