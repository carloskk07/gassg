import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import vm from 'node:vm';
import path from 'node:path';
import {buildLivePortals,assertProductionTurnstile,validateClassicScriptSyntax,splitAdminAcquisition,splitAdminOwnerFinanceCore,splitAdminOperationalViews,splitAdminFinanceTestViews,splitAdminBillingClubViews,compactReleasedCssComments,compactReleasedGrowthComments,customerCriticalLayoutCss,compactReleasedMerchantComments,splitMerchantCatalogView,splitGrowthMerchantLanding} from '../scripts/build-live-portals.mjs';
import {buildCloudflarePortal,CLOUDFLARE_PROJECTS,PUBLIC_TURNSTILE_SITE_KEY} from '../scripts/build-cloudflare-portal.mjs';
import {TAMAO_CLOUDFLARE_NATIVE_ROUTES} from '../scripts/cloudflare-native-routes-v1-1073.mjs';
import {stripAdminOnlyCss,publicAdminClassReferences} from '../scripts/strip-admin-css.mjs';

const origins={
  CHAMA_CUSTOMER_ORIGIN:'https://tamao.com.br',
  CHAMA_MERCHANT_ORIGIN:'https://parceiro.tamao.com.br',
  CHAMA_ADMIN_ORIGIN:'https://admin.tamao.com.br'
};
const testKey='1x00000000000000000000AA';
const originalComponents=fs.readFileSync(new URL('../css/components.css',import.meta.url),'utf8');
const originalPublicUx=fs.readFileSync(new URL('../css/public-ux.css',import.meta.url),'utf8');
const originalMarketing=fs.readFileSync(new URL('../css/marketing-premium.css',import.meta.url),'utf8');
const criticalLayout=customerCriticalLayoutCss(originalPublicUx);
assert.ok(Buffer.byteLength(criticalLayout)>5000&&Buffer.byteLength(criticalLayout)<=12000);
assert.ok(criticalLayout.includes('.tamao-storefront .home-discover-grid'));
assert.ok(criticalLayout.includes('.tamao-account-access>summary'));
assert.ok(criticalLayout.includes('@media(max-width:390px)'));
assert.ok(!criticalLayout.includes('.tamao-member-benefit-statement'));
assert.throws(()=>customerCriticalLayoutCss(''),/boundary/);
const originalAcquisition=fs.readFileSync(new URL('../js/admin-acquisition.js',import.meta.url),'utf8');
const splitAcquisition=splitAdminAcquisition(originalAcquisition);
const splitOwnerFinance=splitAdminOwnerFinanceCore(splitAcquisition.core);
assert.equal(splitOwnerFinance.prefix+splitOwnerFinance.ownerFinance+splitOwnerFinance.leads,splitAcquisition.core);
assert.ok(splitAcquisition.expansion.length>90000,'Expansion chunk size unexpectedly small');
assert.equal(splitAcquisition.core+splitAcquisition.expansion,originalAcquisition,'Byte-for-byte source parity');
const canonicalAdmin=fs.readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
const operational=splitAdminOperationalViews(canonicalAdmin);
assert.ok(Buffer.byteLength(operational.deferred)>10000);
for(const name of ['adminIncidentCenter','adminAuditView','adminProductRegistrySection','adminDiscoveryView','adminOperationalAlertsView']){
 assert.ok(operational.deferred.includes('function '+name+'('));
 assert.ok(!operational.startup.includes('function '+name+'('));
}
for(const name of ['adminCreateIncident','adminIncidentAction','adminAuditSearch','adminCreateRegistryProduct','adminDiscoveryChangeLive'])
 assert.ok(operational.startup.includes('function '+name+'('));
assert.equal(operational.startup.length+operational.deferred.length,canonicalAdmin.length);
assert.ok(operational.startup.includes('const adminDiscoveryInitial='));
assert.ok(operational.startup.includes('let adminDiscoveryDesk='));
assert.ok(!operational.deferred.includes('const adminDiscoveryInitial='));
for(const name of ["adminApplicationCard","adminPilotPartnerCard","adminMerchantCard","adminVerificationMerchantView","adminPartnerApplicationsView"]){
 assert.ok(operational.deferred.includes('function '+name+'('),name+' deferred');
 assert.ok(!operational.startup.includes('function '+name+'('),name+' absent at startup');
}
for(const [start,end] of [["function adminApplicationCard(","function adminProductName("],["function adminPilotPartnerCard(","/* V1.196 — evidence-specific"],["function adminMerchantCard(","function adminReferralReasonLabel("],["function adminPartnerApplicationsView(","function adminPartnersSetWorkspaceTab("]]){
 const a=canonicalAdmin.indexOf(start),b=canonicalAdmin.indexOf(end,a);
 assert.ok(a>=0&&b>a);
 assert.ok(operational.deferred.includes(canonicalAdmin.slice(a,b)),'exact review renderer '+start);
}
for(const name of ['adminSupportCaseDate','adminSupportQueueSort','adminSupportCaseCard','adminSupportQueueApplyFilter','adminSupportQueueMatches','adminSupportQueueView']){
 assert.ok(operational.deferred.includes('function '+name+'('),name+' deferred');
 assert.ok(!operational.startup.includes('function '+name+'('),name+' absent at startup');
}
for(const name of ['adminSupportPagerState','adminSupportLoadMore','adminSetSupportStatus'])
 assert.ok(operational.startup.includes('function '+name+'('),name+' remains in startup');
const supportStart=canonicalAdmin.indexOf('function adminSupportCaseDate('),supportEnd=canonicalAdmin.indexOf('function adminProductionRequirementLabel(',supportStart);
assert.ok(operational.deferred.includes(canonicalAdmin.slice(supportStart,supportEnd)),'Exact support renderer source retained');
for(const name of ['adminControlOrderCard','adminOrderDemoView','adminControlTower']){
 assert.ok(operational.deferred.includes('function '+name+'('),name+' deferred');
 assert.ok(!operational.startup.includes('function '+name+'('),name+' absent at startup');
}
for(const name of ['adminOrderDemoAllowed','adminOrderDemoForget','adminOrderDemoAction'])
 assert.ok(operational.startup.includes('function '+name+'('),name+' remains in startup');
for(const [start,end] of [['function adminControlOrderCard(','function adminOrderDemoAllowed('],['function adminOrderDemoView(','function adminBpsPct(']]){
 const a=canonicalAdmin.indexOf(start),b=canonicalAdmin.indexOf(end,a);
 assert.ok(a>=0&&b>a&&operational.deferred.includes(canonicalAdmin.slice(a,b)),start+' exact source retained');
}
for(const name of ['adminPushReliabilityView','adminSystemHealthView']){
 assert.ok(operational.deferred.includes('function '+name+'('),name+' deferred');
 assert.ok(!operational.startup.includes('function '+name+'('),name+' absent at startup');
}
assert.ok(operational.startup.includes('function adminSystemFocusArea('));
assert.ok(operational.startup.includes('function adminGovernanceView('));
for(const [start,end] of [['function adminPushReliabilityView(','// In-page navigation only: no rerender, no form reset, no new request or write.'],['function adminSystemHealthView(','function adminRoleLabel(']]){
 const a=canonicalAdmin.indexOf(start),b=canonicalAdmin.indexOf(end,a);
 assert.ok(a>=0&&b>a&&operational.deferred.includes(canonicalAdmin.slice(a,b)),start+' exact source retained');
}
const advancedStart=canonicalAdmin.indexOf('let adminAdvancedViewsLoading=null');
const advancedEnd=canonicalAdmin.indexOf('let adminBusinessNavOpenGroup=',advancedStart);
const attempts=[],queued=[];
let section='overview',ready=true,permitted=true,redraws=0,advancedRole='readonly';
const advanced=vm.createContext({URL,adminActivationModuleUrl:'https://admin.tamao.com.br/js/admin-activations.js?v=test-sha',
 adminRuntime:{get section(){return section}},adminReady:()=>ready,adminRoleCanSection:()=>permitted,adminCurrentRole:()=>advancedRole,adminPartnersWorkspaceTab:'queue',adminOrdersWorkspaceTab:'orders',
 esc:String,queueMicrotask:fn=>queued.push(fn),render:()=>redraws++,
 document:{createElement:()=>({remove(){this.removed=true;}})},
 adminAppendDeferredModule:(tag,reject)=>attempts.push({tag,reject})});
vm.runInContext(canonicalAdmin.slice(advancedStart,advancedEnd),advanced);
assert.equal(await advanced.adminAdvancedViewsLoad(),false);
section='discovery';
assert.equal(await advanced.adminAdvancedViewsLoad(),false);
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
assert.equal(attempts.length,0);
section='audit';permitted=false;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
assert.equal(await advanced.adminAdvancedViewsLoad(),false);
assert.equal(attempts.length,0);
permitted=true;
assert.match(advanced.adminAdvancedViewsRender(section,{}),/Carregando/);
queued.shift()();
const first=advanced.adminAdvancedViewsLoad();
assert.equal(attempts.length,1);
assert.equal(attempts[0].tag.src,'https://admin.tamao.com.br/js/admin-operational-views.js?v=test-sha');
attempts[0].reject(Error('timeout'));
assert.equal(await first,false);
assert.match(advanced.adminAdvancedViewsRender(section,{}),/Tentar novamente/);
const retry=advanced.adminAdvancedViewsLoad();
assert.equal(attempts.length,2);
advanced.adminIncidentCenter=()=> 'incident';
advanced.adminAuditView=()=> 'audit';
advanced.adminProductRegistrySection=()=> 'catalog';
advanced.adminDiscoveryView=()=> 'discovery';
advanced.adminOperationalAlertsView=()=> 'alerts';
advanced.adminPartnerApplicationsView=()=> 'applications';
advanced.adminVerificationMerchantView=()=> 'verification';
advanced.adminSupportQueueView=cases=>'support:'+cases.length;
advanced.adminProblemReportsSection=()=>':reports';
advanced.adminControlTower=()=> 'deliveries';
advanced.adminOrderDemoView=()=> 'demo';
advanced.adminOrderDemoAllowed=()=>false;
advanced.adminSystemHealthView=()=> 'health';
advanced.adminPushReliabilityView=()=> 'notifications';
section='overview';const before=redraws;
attempts[1].tag.onload();
assert.equal(await retry,true);
assert.equal(redraws,before);
section='catalog';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'catalog');
section='discovery';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
advancedRole='superadmin';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'discovery');
section='alerts';permitted=false;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
permitted=true;advancedRole='readonly';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'alerts');
assert.equal(attempts.length,2);
section='partners';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'','queue never requests review renderer');
advanced.adminPartnersWorkspaceTab='applications';permitted=false;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
permitted=true;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'applications');
advanced.adminPartnersWorkspaceTab='verification';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'verification');
assert.equal(attempts.length,2);
section='orders';
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'deliveries','delivery tab does not render support');
advanced.adminOrdersWorkspaceTab='support';permitted=false;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
permitted=true;ready=false;
assert.equal(advanced.adminAdvancedViewsRender(section,{}),'');
ready=true;
assert.equal(advanced.adminAdvancedViewsRender(section,{supportCases:[{}]}),'support:1:reports');
assert.equal(attempts.length,2);
section='system';
assert.equal(advanced.adminAdvancedViewsRender('system','health'),'health');
assert.equal(advanced.adminAdvancedViewsRender('system','notifications'),'notifications');
assert.equal(advanced.adminAdvancedViewsRender('system','invalid'),'');
permitted=false;
assert.equal(advanced.adminAdvancedViewsRender('system','health'),'');
permitted=true;section='overview';
assert.equal(advanced.adminAdvancedViewsRender('system','notifications'),'');
assert.equal(attempts.length,2);
section='partners';
// Deep links must wait for the actual module and abandon stale session/tab focus.
const frames=[],session={};
advanced.adminRuntime.session=session;
advanced.requestAnimationFrame=fn=>frames.push(fn);
let focused=0;
advanced.adminPartnerReviewFocus(session,'verification',()=>focused++);
assert.equal(frames.length,1);
advanced.adminPartnersWorkspaceTab='applications';
frames.shift()();assert.equal(focused,0,'stale tab must not focus');
advanced.adminPartnersWorkspaceTab='verification';
advanced.adminPartnerReviewFocus(session,'verification',()=>focused++);
frames.shift()();assert.equal(focused,1);
delete advanced.adminVerificationMerchantView;
advanced.adminPartnerReviewFocus(session,'verification',()=>focused++);
assert.equal(attempts.length,3);
assert.equal(frames.length,0,'do not focus before module is loaded');
advanced.adminVerificationMerchantView=()=> 'verification';
const focusPending=advanced.adminAdvancedViewsLoad();
attempts[2].tag.onload();await focusPending;await new Promise(resolve=>setImmediate(resolve));
assert.equal(frames.length,1);
frames.shift()();assert.equal(focused,2);
const financeViews=splitAdminFinanceTestViews(operational.startup);
assert.ok(Buffer.byteLength(financeViews.deferred)>45000);
for(const name of ['adminFinanceLabView','adminFinanceRealPanel','adminFinanceHomologationView']){
 assert.ok(financeViews.deferred.includes('function '+name+'('));
 assert.ok(!financeViews.startup.includes('function '+name+'('));
}
for(const name of ['adminFinanceLabLiveCreateFromUi','adminFinanceRealAction','adminFinanceLabLiveCheckFromUi'])
 assert.ok(financeViews.startup.includes('function '+name+'('));
assert.equal(financeViews.startup.length+financeViews.deferred.length,operational.startup.length);
const financeStart=canonicalAdmin.indexOf('let adminFinanceViewsLoading=null');
const financeEnd=canonicalAdmin.indexOf('let adminBusinessNavOpenGroup=',financeStart);
const financialAttempts=[],financialQueue=[];
let financeRole='superadmin',financeSection='overview',workspace='summary',financialDraws=0;
const financial=vm.createContext({URL,adminActivationModuleUrl:'https://admin.tamao.com.br/js/admin-activations.js?v=test-sha',
 adminRuntime:{get section(){return financeSection}},adminReady:()=>true,adminCurrentRole:()=>financeRole,
 adminRoleCanSection:()=>true,adminFinanceWorkspaceCurrent:()=>workspace,esc:String,
 queueMicrotask:fn=>financialQueue.push(fn),render:()=>financialDraws++,
 document:{createElement:()=>({remove(){this.removed=true;}})},
 adminAppendDeferredModule:(tag,reject)=>financialAttempts.push({tag,reject})});
vm.runInContext(canonicalAdmin.slice(financeStart,financeEnd),financial);
assert.equal(await financial.adminFinanceViewsLoad(),false);
financeSection='finance';workspace='lab';financeRole='finance';
assert.equal(await financial.adminFinanceViewsLoad(),false);
financeRole='superadmin';
assert.match(financial.adminFinanceDeferredView(),/Carregando/);
financialQueue.shift()();
const financialFirst=financial.adminFinanceViewsLoad();
assert.equal(financialAttempts.length,1);
assert.equal(financialAttempts[0].tag.src,'https://admin.tamao.com.br/js/admin-finance-test-views.js?v=test-sha');
financialAttempts[0].reject(Error('timeout'));
assert.equal(await financialFirst,false);
assert.match(financial.adminFinanceDeferredView(),/Tentar novamente/);
const financialRetry=financial.adminFinanceViewsLoad();
assert.equal(financialAttempts.length,2);
financial.adminFinanceLabView=()=> 'lab';
financial.adminFinanceRealPanel=()=> 'panel';
financial.adminFinanceHomologationView=()=> 'homologation';
financeSection='overview';const financialBefore=financialDraws;
financialAttempts[1].tag.onload();
assert.equal(await financialRetry,true);
assert.equal(financialDraws,financialBefore);
financeSection='finance';workspace='homologation';
assert.equal(await financial.adminFinanceViewsLoad(),true);
assert.equal(financialAttempts.length,2);
const billingViews=splitAdminBillingClubViews(financeViews.startup);
assert.ok(Buffer.byteLength(billingViews.deferred)>110000);
for(const name of ['adminMerchantBillingSection','adminMobilityBillingSection','adminClubeFinanceView','adminClubeReleaseReportsView']){
 assert.ok(billingViews.deferred.includes('function '+name+'('));
 assert.ok(!billingViews.startup.includes('function '+name+'('));
}
for(const name of ["adminBillingPlanCard","adminBillingAccountCard","adminBillingStatementCard","adminBillingPaymentRequestCard","adminBillingPaymentEventCard","adminBillingMetricsView","adminBillingReconciliationView","adminBillingRefundCard"]){
 assert.ok(billingViews.deferred.includes('function '+name+'('),name+' preserved in deferred billing');
 assert.ok(!new RegExp('\\b'+name+'\\b').test(billingViews.startup),name+' not required on startup');
}
for(const [start,end] of [["function adminBillingPlanCard(","/* V1.194 — guided financial evidence review"],["function adminBillingPaymentRequestCard(","function adminBillingPaymentEventLabel("],["function adminBillingPaymentEventCard(","/* V1.188 — database-wide historical numbers"],["function adminBillingMetricsView(","function adminBillingReconciliationMessage("],["function adminBillingReconciliationView(","function adminBillingRefundReasonLabel("],["function adminBillingRefundCard(","function adminBillingProviderChargeRow("]]){
 const a=financeViews.startup.indexOf(start),b=financeViews.startup.indexOf(end,a);
 assert.ok(a>=0&&b>a);
 assert.ok(billingViews.deferred.includes(financeViews.startup.slice(a,b)),'exact original billing renderer '+start);
}
for(const name of ["adminMerchantPaymentPreflightView","adminMerchantPaymentAccountCard","adminMerchantPaymentProviderCatalog","adminMerchantDeclaredPspRadar","adminMerchantPspHomologationQueue","adminMerchantPspPilotCenter","adminMerchantSaleVerificationSection","adminMerchantPaymentAccountsSection"]){
 assert.ok(billingViews.deferred.includes('function '+name+'('),name+' preserved in deferred finance');
 assert.ok(!new RegExp('\\b'+name+'\\b').test(billingViews.startup),name+' absent from startup references');
}
for(const [start,end] of [["function adminMerchantPaymentPreflightView(","function adminMerchantPilotIssueLabel("],["function adminMerchantPspPilotCenter(","/* V1.183 — age is derived"],["function adminMerchantSaleVerificationSection(","function adminMobilityBillingSection("]]){
 const a=financeViews.startup.indexOf(start),b=financeViews.startup.indexOf(end,a);
 assert.ok(a>=0&&b>a);
 assert.ok(billingViews.deferred.includes(financeViews.startup.slice(a,b)),'exact payment presentation '+start);
}
assert.ok(billingViews.startup.includes("let adminLastRenderedEditorScope="));
assert.equal(billingViews.startup.length+billingViews.deferred.length,financeViews.startup.length);
const billingStart=canonicalAdmin.indexOf('let adminBillingViewsLoading=null');
const billingEnd=canonicalAdmin.indexOf('let adminBusinessNavOpenGroup=',billingStart);
const billingAttempts=[],billingQueue=[];
let billingRole='finance',billingSection='overview',billingWorkspace='summary',billingDraws=0,billingAllowed=true;
const billingContext=vm.createContext({URL,adminActivationModuleUrl:'https://admin.tamao.com.br/js/admin-activations.js?v=test-sha',
 adminRuntime:{get section(){return billingSection}},adminReady:()=>true,adminCurrentRole:()=>billingRole,
 adminRoleCanSection:()=>billingAllowed,adminFinanceWorkspaceCurrent:()=>billingWorkspace,esc:String,
 queueMicrotask:fn=>billingQueue.push(fn),render:()=>billingDraws++,
 document:{createElement:()=>({remove(){this.removed=true;}})},
 adminAppendDeferredModule:(tag,reject)=>billingAttempts.push({tag,reject})});
vm.runInContext(canonicalAdmin.slice(billingStart,billingEnd),billingContext);
assert.equal(await billingContext.adminBillingViewsLoad(),false);
billingSection='finance';billingWorkspace='billing';billingRole='readonly';
assert.equal(await billingContext.adminBillingViewsLoad(),false);
billingRole='finance';billingAllowed=false;
assert.equal(await billingContext.adminBillingViewsLoad(),false);
billingAllowed=true;
assert.match(billingContext.adminBillingViewsPlaceholder(),/Carregando/);
billingQueue.shift()();
const billingFirst=billingContext.adminBillingViewsLoad();
assert.equal(billingAttempts.length,1);
assert.equal(billingAttempts[0].tag.src,'https://admin.tamao.com.br/js/admin-billing-club-views.js?v=test-sha');
billingAttempts[0].reject(Error('timeout'));
assert.equal(await billingFirst,false);
assert.match(billingContext.adminBillingViewsPlaceholder(),/Tentar novamente/);
const billingRetry=billingContext.adminBillingViewsLoad();
assert.equal(billingAttempts.length,2);
for(const name of ['adminMerchantBillingSection','adminMobilityBillingSection','adminClubeFinanceView','adminClubeReleaseReportsView'])
 billingContext[name]=()=>name;
billingSection='overview';const billingBefore=billingDraws;
billingAttempts[1].tag.onload();
assert.equal(await billingRetry,true);
assert.equal(billingDraws,billingBefore);
billingSection='finance';billingWorkspace='policy';billingRole='superadmin';
assert.equal(await billingContext.adminBillingViewsLoad(),true);
assert.equal(billingAttempts.length,2);
const sharedAdminClasses=publicAdminClassReferences(new URL('../js',import.meta.url));
assert.ok(sharedAdminClasses.has('admin-entity-grid'),'Merchant shared class needs explicit preservation');
const optimizedComponents=stripAdminOnlyCss(originalComponents,{sharedAdminClasses});
assert.ok(optimizedComponents.removedRules>500,'Expected meaningful admin-only CSS isolation');
assert.ok(optimizedComponents.removedBytes>65000,'Expected at least 65KB of safe CSS removal');
assert.ok(optimizedComponents.css.includes('.admin-entity-grid{'),'Merchant shared admin component must survive');
assert.ok(!optimizedComponents.css.includes('.admin-sidebar{'),'Admin sidebar must be absent from public bundles');
assert.doesNotThrow(()=>validateClassicScriptSyntax('const valid = 1;','valid.js'));
assert.throws(()=>validateClassicScriptSyntax("const invalid = ;",'invalid.js'),SyntaxError,
  'Cloudflare bundle compilation must fail on an invalid public script');

assert.throws(
  ()=>assertProductionTurnstile({...origins,CHAMA_TURNSTILE_SITE_KEY:''}),
  /required/
);
assert.throws(
  ()=>assertProductionTurnstile({...origins,CHAMA_TURNSTILE_SITE_KEY:testKey}),
  /test\/demo key/
);

const root=fs.mkdtempSync(path.join(os.tmpdir(),'chama-live-portals-'));
const built=buildLivePortals({
  ...origins,
  CHAMA_TURNSTILE_SITE_KEY:testKey,
  CHAMA_ALLOW_TEST_TURNSTILE:'1',
  CHAMA_SOURCE_SHA:'test-sha'
},{outputRoot:root});

assert.deepEqual(built.map(x=>x.role),['customer','merchant','admin']);
for(const {role,path:dir} of built){
  assert.ok(fs.existsSync(path.join(dir,'index.html')));
  for(const page of ['','privacidade','termos']){
    const file=path.join(dir,'backup-seguro',page,'index.html');
    assert.equal(fs.existsSync(file),role==='customer','OAuth branding must be customer-only');
    if(role==='customer'){
      const doc=fs.readFileSync(file,'utf8');
      assert.match(doc,/TAMÃO Backup Seguro/);
      assert.ok(!/<script\b|<form\b/i.test(doc),'Public OAuth page must not require JavaScript or login');
      assert.ok(doc.includes('href="/backup-seguro/privacidade/"'));
      assert.ok(doc.includes('href="/backup-seguro/termos/"'));
      assert.ok(doc.includes('href="https://tamao.com.br/backup-seguro/'+(page?page+'/':'')+'"'));
      if(page==='')assert.ok(doc.includes('https://www.googleapis.com/auth/drive.file'));
      if(page==='privacidade')assert.ok(doc.includes('https://developers.google.com/terms/api-services-user-data-policy'));
    }
  }
  assert.ok(fs.existsSync(path.join(dir,'sw.js')));
  const editorExists=fs.existsSync(path.join(dir,'js','merchant-ui-state.js'));
  assert.equal(editorExists,role==='merchant','Deferred merchant editor must be partner-only');
  const cachedEditor=fs.readFileSync(path.join(dir,'sw.js'),'utf8')
    .includes("'./js/merchant-ui-state.js?v=test-sha'");
  assert.equal(cachedEditor,role==='merchant','Only partner PWA may precache scoped editor');
  const expansionPath=path.join(dir,'js','admin-expansion.js');
  const ownerPath=path.join(dir,'js','admin-owner-finance.js');
  assert.equal(fs.existsSync(ownerPath),role==='admin',role+' must isolate privileged owner finance');
  assert.equal(fs.existsSync(expansionPath),role==='admin',role+' should isolate expansion chunk');
  if(role==='admin'){
    assert.equal(fs.readFileSync(path.join(dir,'js','admin-acquisition.js'),'utf8'),splitOwnerFinance.startup,
      'The admin core must be exactly the original prefix');
    assert.equal(fs.readFileSync(expansionPath,'utf8'),splitAcquisition.expansion,
      'The deferred expansion must be exactly the original suffix');
    assert.equal(fs.readFileSync(ownerPath,'utf8'),splitOwnerFinance.ownerFinance,
      'Owner finance must be exactly the canonical section, without forks');
  }
  const shippedComponents=fs.readFileSync(path.join(dir,'css','components.css'),'utf8');
  assert.equal(shippedComponents,compactReleasedCssComments(role==='admin'?originalComponents:optimizedComponents.css),
    role+' stylesheet must match the canonical role-specific CSS after release-only compaction');
  assert.equal(shippedComponents.includes('.admin-sidebar{'),role==='admin',
    role+' must isolate admin-only styles');
  const sw=fs.readFileSync(path.join(dir,'sw.js'),'utf8');
  assert.ok(!sw.includes("'./js/admin-expansion.js?v=test-sha'"),
    'Expansion is loaded lazily, not at install-time');
  assert.ok(!sw.includes("'./js/admin-owner-finance.js?v=test-sha'"),
    'Owner finance must not be cached before superadmin requests partner tools');
  assert.ok(sw.includes('tamao-sg-test-sha'),'service worker precisa versionar cache pelo sourceSha do bundle');
  assert.ok(fs.existsSync(path.join(dir,'robots.txt')));
  const robots=fs.readFileSync(path.join(dir,'robots.txt'),'utf8');
  const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const headers=fs.readFileSync(path.join(dir,'_headers'),'utf8');
  const optionalBilling=path.join(dir,'js','admin-billing-club-views.js');
  assert.equal(fs.existsSync(optionalBilling),role==='admin');
  assert.ok(!html.includes('src="./js/admin-billing-club-views.js?v=test-sha"'));
  assert.ok(!sw.includes("'./js/admin-billing-club-views.js?v=test-sha'"));
  const optionalFinance=path.join(dir,'js','admin-finance-test-views.js');
  assert.equal(fs.existsSync(optionalFinance),role==='admin');
  assert.ok(!html.includes('src="./js/admin-finance-test-views.js?v=test-sha"'));
  assert.ok(!sw.includes("'./js/admin-finance-test-views.js?v=test-sha'"));
  const optionalOperational=path.join(dir,'js','admin-operational-views.js');
  assert.equal(fs.existsSync(optionalOperational),role==='admin');
  assert.ok(!html.includes('src="./js/admin-operational-views.js?v=test-sha"'));
  assert.ok(!sw.includes("'./js/admin-operational-views.js?v=test-sha'"));
  if(role==='admin'){
   assert.equal(fs.readFileSync(optionalOperational,'utf8'),operational.deferred);
   assert.equal(fs.readFileSync(path.join(dir,'js','admin.js'),'utf8'),billingViews.startup);
   assert.equal(fs.readFileSync(path.join(dir,'js','admin-billing-club-views.js'),'utf8'),billingViews.deferred);
   assert.equal(fs.readFileSync(path.join(dir,'js','admin-finance-test-views.js'),'utf8'),financeViews.deferred);
  }
  // A customer/merchant release must neither execute, precache nor ship
  // privileged administration UI modules. The admin release keeps them.
  // Only the revenda portal ships privileged merchant operations.
  // Admin and public visitors share the separate merchant acquisition landing.
  // Ordered deferred scripts allow parallel downloads without letting any
  // dependent script execute before the portal-specific configuration.
  const startupScripts=[...html.matchAll(/<script\b[^>]*src="\.\/js\/[^"]+"[^>]*>/g)].map(m=>m[0]);
  assert.ok(startupScripts.length>2,role+' startup scripts');
  assert.equal(startupScripts[0],'<script defer src="./js/runtime-config.js?v=test-sha">',role+' runtime first');
  assert.equal(startupScripts.at(-1),'<script defer src="./js/bootstrap.js?v=test-sha">',role+' bootstrap last');
  assert.ok(startupScripts.every(tag=>/\bdefer\b/.test(tag)&&!/\basync\b/.test(tag)),role+' ordered non-blocking startup');
  const merchantScript='<script defer src="./js/merchant.js?v=test-sha"></script>';
  const merchantCache="'./js/merchant.js?v=test-sha'";
  const hasPartnerOperations=role==='merchant';
  assert.equal(html.includes(merchantScript),hasPartnerOperations,role+' HTML: merchant.js');
  assert.equal(sw.includes(merchantCache),hasPartnerOperations,role+' PWA cache: merchant.js');
  assert.equal(fs.existsSync(path.join(dir,'js','merchant.js')),hasPartnerOperations,role+' shipped merchant.js');
  const catalogAsset=path.join(dir,'js','merchant-catalog-view.js');
  assert.equal(fs.existsSync(catalogAsset),hasPartnerOperations,role+' isolate deferred catalog');
  assert.ok(!html.includes('merchant-catalog-view.js')&&!sw.includes('merchant-catalog-view.js'),'Catalog must not be fetched at startup or precache');
  if(hasPartnerOperations){
    const canonical=compactReleasedMerchantComments(fs.readFileSync(new URL('../js/merchant.js',import.meta.url),'utf8'));
    const split=splitMerchantCatalogView(canonical);
    assert.equal(fs.readFileSync(path.join(dir,'js','merchant.js'),'utf8'),split.startup);
    assert.equal(fs.readFileSync(catalogAsset,'utf8'),split.deferred);
    assert.ok(Buffer.byteLength(canonical)-Buffer.byteLength(split.startup)>15000);
    const start=canonical.indexOf('function merchantLiveCatalog(){'),end=canonical.indexOf('function merchantNewProductValues(',start);
    assert.equal(split.deferred,canonical.slice(start,end).replace('function merchantLiveCatalog(){','function merchantLiveCatalogDeferred(){'));
    assert.ok(split.startup.includes('function merchantNewProductValues('));
    assert.ok(!split.startup.includes('const safeCatalogCode='));
    const viewStart=split.startup.indexOf('function merchantLiveCatalog(){');
    const viewEnd=split.startup.indexOf('function merchantNewProductValues(',viewStart);
    let requested=0;
    const runtime={status:'ready',merchant:{memberRole:'driver'}};
    const ctx=vm.createContext({merchantRuntime:runtime,shell:x=>x,merchantLivePage:()=> 'login',merchantDeferredBenefitModule:key=>{assert.equal(key,'catalog');requested++;return 'loading'}});
    vm.runInContext(split.startup.slice(viewStart,viewEnd),ctx);
    assert.match(ctx.merchantLiveCatalog(),/Somente o proprietário ou gerente/);
    assert.equal(requested,0);
    runtime.status='loading';assert.equal(ctx.merchantLiveCatalog(),'login');assert.equal(requested,0);
    runtime.status='ready';runtime.merchant.memberRole='owner';
    assert.match(ctx.merchantLiveCatalog(),/Carregando catálogo/);assert.equal(requested,1);
    ctx.merchantLiveCatalogDeferred=()=> 'catalog rendered';
    assert.equal(ctx.merchantLiveCatalog(),'catalog rendered');assert.equal(requested,1);
  }

  assert.equal(fs.existsSync(path.join(dir,'js','merchant-price-batch.js')),hasPartnerOperations,
    role+' must isolate deferred merchant price confirmation from other portals');
  assert.ok(!html.includes('src="./js/merchant-price-batch.js?v=test-sha"'),
    role+' must never load the optional batch confirmation on startup');
  assert.equal(html.includes('src="./js/growth.js?v=test-sha"'),role!=='admin',
     role+' must not load public referral JS on the protected Admin');
   for(const module of ['analytics','acquisition','legal','home-showcase','customer','growth']){
     const asset='./js/'+module+'.js?v=test-sha';
     assert.equal(html.includes('src="'+asset+'"'),role!=='admin',role+' public-only HTML '+module);
     assert.equal(sw.includes("'"+asset+"'"),role!=='admin',role+' public-only precache '+module);
   }
  let expectedGrowth=compactReleasedGrowthComments(
    fs.readFileSync(new URL('../js/growth.js',import.meta.url),'utf8'));
  if(role==='merchant'){
    for(const [a,b] of [
      ['function tamaoNetworkInvitePicker(){','function referralUrl(){'],
      ['function tamaoNetworkModuleBenefitsPanel(){','function refer(){']
    ]){
      const start=expectedGrowth.indexOf(a),end=expectedGrowth.indexOf(b,start);
      assert.ok(start>=0&&end>start,'customer-only component must be identifiable');
      expectedGrowth=expectedGrowth.slice(0,start)+expectedGrowth.slice(end);
    }
  }
  const commercialAsset=path.join(dir,'js','merchant-commercial-landing.js');
  assert.equal(fs.existsSync(commercialAsset),role!=='admin');
  assert.ok(!html.includes('merchant-commercial-landing.js')&&!sw.includes('merchant-commercial-landing.js'));
  if(role!=='admin'){
    const split=splitGrowthMerchantLanding(expectedGrowth);
    assert.equal(fs.readFileSync(commercialAsset,'utf8'),split.deferred);
    const a=expectedGrowth.indexOf('function merchantsLanding(){'),b=expectedGrowth.indexOf('function currentMerchantPilotInviteToken(',a);
    assert.equal(split.deferred,expectedGrowth.slice(a,b).replace('function merchantsLanding(){','function merchantsLandingDeferred(){'));
    assert.ok(Buffer.byteLength(expectedGrowth)-Buffer.byteLength(split.startup)>20000);
    const start=split.startup.indexOf("let merchantLandingModuleState='idle';"),end=split.startup.indexOf('function currentMerchantPilotInviteToken(',start);
    let routeValue='home',requests=0,renders=0,script;
    const ctx=vm.createContext({route:()=>routeValue,render:()=>{renders++},shell:x=>x,
      merchantPortalRequested:()=>role==='merchant',adminPortalRequested:()=>false,
      document:{createElement:()=>({}),querySelector:()=>({src:'https://example.invalid/js/growth.js?v=test-sha'})},
      location:{href:'https://example.invalid/'},URL,
      tamaoAppendPublicRouteScript:(tag,ready)=>{requests++;script=tag;assert.equal(ready(),false)}});
    vm.runInContext(split.startup.slice(start,end),ctx);
    ctx.merchantsLanding();assert.equal(requests,0);
    routeValue='merchants';assert.match(ctx.merchantsLanding(),/Preparando as condições/);
    ctx.merchantsLanding();assert.equal(requests,1);
    assert.equal(script.src,'./js/merchant-commercial-landing.js?v=test-sha');
    routeValue='home';script.onerror();assert.equal(renders,0,'stale error must not repaint other routes');
    routeValue='merchants';assert.match(ctx.merchantsLanding(),/Tentar novamente/);
    ctx.retryMerchantLandingModule();assert.equal(renders,1);ctx.merchantsLanding();assert.equal(requests,2);
    ctx.merchantsLandingDeferred=()=> 'original landing';script.onload();
    assert.equal(ctx.merchantsLanding(),'original landing');assert.equal(requests,2);
    expectedGrowth=split.startup;
  }
  assert.equal(fs.readFileSync(path.join(dir,'js','growth.js'),'utf8'),expectedGrowth,
    role+' must ship validated role-isolated growth source without unreviewed rewriting');
  if(role==='merchant')assert.doesNotMatch(expectedGrowth,/function tamaoNetworkModuleBenefitsPanel/,
    'partner must not ship customer-only benefits UI');

  for(const module of ['admin-acquisition','admin','admin-test-center','admin-activations']){
    const script='<script defer src="./js/'+module+'.js?v=test-sha"></script>';
    const cacheAsset="'./js/"+module+".js?v=test-sha'";
    const available=role==='admin';
    const eager=available&&!['admin-activations','admin-test-center'].includes(module);
    assert.equal(html.includes(script),eager,role+' HTML: admin script '+module);
    assert.equal(sw.includes(cacheAsset),eager,role+' PWA cache: admin script '+module);
    assert.equal(fs.existsSync(path.join(dir,'js',module+'.js')),available,role+' bundle: admin script '+module);
  }
  const publicStylePreload='<link rel="preload" as="style" href="./css/public-ux.css?v=test-sha" />';
  assert.equal(html.includes(publicStylePreload),role==='customer',role+' customer-only public style preload');
  assert.ok(!html.includes('<link rel="stylesheet" href="./css/public-ux.css?v=test-sha"'),role+' preserves original stylesheet application order');
  // Build-wide asset coherence: every CSS/JS reference carries the release
  // identity, and every versioned URL is precached under the exact same key.
  const shellAssets=[...html.matchAll(/(?:src|href)="(\.\/(?:js|css)\/[^"]+)"/g)].map(match=>match[1]);
  assert.ok(shellAssets.length>5,role+' requires explicit CSS/JS assets');
  assert.equal(new Set(shellAssets).size,shellAssets.length,role+' has duplicate entrypoints');
  for(const asset of shellAssets){
    assert.ok(asset.endsWith('?v=test-sha'),role+' asset missing release identity: '+asset);
    assert.ok(sw.includes("'"+asset+"'"),role+' PWA precache mismatch: '+asset);
  }
  assert.ok(!sw.includes("'./js/core.js'"),role+' must not cache unversioned core JS');
  assert.ok(!sw.includes("'./css/components.css'"),role+' must not cache unversioned CSS');
  // Preserve functional bootstrapping after excluding admin-only sources.
  const emittedMarketing=fs.readFileSync(path.join(dir,'css','marketing-premium.css'),'utf8');
  assert.equal(emittedMarketing,compactReleasedCssComments(originalMarketing+(role==='customer'?'\n'+criticalLayout:'')),role+' critical layout styles only in customer startup');
  assert.equal(fs.readFileSync(path.join(dir,'css','public-ux.css'),'utf8'),originalPublicUx,role+' preserve original deferred cascade');
  const bootstrap=fs.readFileSync(path.join(dir,'js','bootstrap.js'),'utf8');
  assert.ok(bootstrap.includes('link[rel="stylesheet"][href*="/css/public-ux.css"]'),role+' preload must not suppress actual stylesheet');
  assert.ok(bootstrap.includes("typeof adminPage==='function'"),'Bootstrap needs optional admin references');
  if(role==='admin'){
    // DOM readiness must paint the protected Admin immediately, without
    // waiting for a CDN SDK, auth network, images or the window load event.
    const startupCode=bootstrap.match(/window\.addEventListener\('DOMContentLoaded',\(\)=>\{[\s\S]*?\n\}\);/);
    assert.ok(startupCode,'Admin DOM startup hook must exist');
    let fireDomReady,renderCount=0,initCount=0,redirectedTo='';
    let completeAuth;
    const pendingAuth=new Promise(resolve=>{completeAuth=resolve});
    const startupContext={
      window:{addEventListener:(_type,callback)=>{fireDomReady=callback}},
      globalThis:{adminPortalRequested:()=>true},
      adminBackendInit:()=>{initCount++;return pendingAuth},
      route:()=> 'home',
      go:route=>{redirectedTo=route},
      render:()=>{renderCount++}
    };
    vm.runInNewContext(startupCode[0],startupContext,{timeout:1000});
    fireDomReady();
    assert.equal(initCount,1,'Admin auth must start once on DOM ready');
    assert.equal(redirectedTo,'admin','Admin route must be selected');
    assert.equal(renderCount,1,'Admin must paint before authentication settles');
    completeAuth(false);
    await pendingAuth;
    await Promise.resolve();
    assert.equal(renderCount,2,'Admin must paint the authenticated or error result');
    // An authenticated link opens only the credit workspace. It must never
    // prepare the payment or read the pane without the authorized role.
    for(const role of ['superadmin','finance']){
      let onReady;
      const navigation=[];
      const linked={window:{addEventListener:(_type,fn)=>{onReady=fn}},
        globalThis:{location:{search:'?publicidade=creditos'},adminPortalRequested:()=>true,adminCreditAdsLoad:()=>navigation.push('read')},
        URLSearchParams,location:{search:'?publicidade=creditos'},adminReady:()=>true,
        adminCurrentRole:()=>role,adminBackendInit:()=>Promise.resolve(true),
        adminSetSection:v=>navigation.push(v),adminAdsWorkspaceTab:'',adminIndependentAdsPane:'',
        route:()=> 'admin',render:()=>{}};
      vm.runInNewContext(startupCode[0],linked,{timeout:1000});onReady();
      await Promise.resolve();await Promise.resolve();
      assert.deepEqual(navigation,role==='superadmin'?['ads','read']:[]);
      if(role==='superadmin')assert.equal(linked.adminIndependentAdsPane,'credit');
    }
    assert.equal((bootstrap.match(/adminBackendInit\(\)/g)||[]).length,1,
      'Window load must not launch a second Admin authentication');
    // Execute the actual released bootstrap render against the dedicated
    // admin role. Missing customer-only route functions must never blank it.
    const publicExports=bootstrap.match(/if\(globalThis\.CHAMA_PORTAL_ROLE!=='admin'\)Object\.assign\(window,\{[\s\S]*?\n\}\);/);
    assert.ok(publicExports,'Public bootstrap exports must be origin-gated');
    const onlyAdmin={globalThis:{CHAMA_PORTAL_ROLE:'admin'},window:{}};
    vm.runInNewContext(publicExports[0],onlyAdmin,{timeout:1000});
    assert.deepEqual(Object.keys(onlyAdmin.window),[],
      'Protected Admin must boot without storefront or referral global functions');
    const renderCode=bootstrap.match(/let renderLock=false;[\s\S]*?(?=\nwindow\.addEventListener\('hashchange')/);
    assert.ok(renderCode,'Admin render function must exist in release');
    const app={innerHTML:''};
    const context={
      globalThis:{CHAMA_PORTAL_ROLE:'admin'},
      document:{querySelector(selector){assert.equal(selector,'#app');return app}},
      adminPage(){return '<section>Admin principal carregado</section>'},
      console:{error(error){throw new Error('Unexpected admin render error: '+error)}}
    };
    vm.runInNewContext(renderCode[0]+'\nrender();',context,{timeout:1000});
    assert.equal(app.innerHTML,'<section>Admin principal carregado</section>',
      'Admin must render even without customer, merchant or discovery functions');
    // Missing admin script is an explicit protected-module error, not a
    // fallback into an unrelated public page on the privileged hostname.
    const missingAdmin={...context,adminPage:undefined};
    vm.runInNewContext(renderCode[0]+'\nrender();',missingAdmin,{timeout:1000});
    assert.match(app.innerHTML,/Administração indisponível/);
    const adminSource=fs.readFileSync(path.join(dir,'js','admin.js'),'utf8');
    assert.match(adminSource,/adminActivationLoadOnDemand\(\)/);
    assert.match(adminSource,/adminActivationModuleUrl/);
  }
  if(role==='customer'){
    const renderCode=bootstrap.match(/let renderLock=false;[\s\S]*?(?=\nwindow\.addEventListener\('hashchange')/);
    assert.ok(renderCode,'Customer render function must exist in release');
    let markup='<main id="tamao-main">Oferta original</main>',writes=0,homeRoute='home',validMain=true;
    const app={value:'',get innerHTML(){return this.value},set innerHTML(v){writes++;this.value=v},querySelector(selector){return selector==='#tamao-main'&&validMain?{}:null}};
    const stub=()=>{};
    const ctx={globalThis:{CHAMA_PORTAL_ROLE:'customer'},document:{querySelector:()=>app},
      console:{error(...args){throw Error(String(args))}},housekeeping:stub,
      discoveryOwnerReturnPending:()=>false,mobilityReturnIntent:()=>false,route:()=>homeRoute,
      tamaoEnsurePublicExperienceStyles:stub,tamaoEnsureLearnPremium:stub,tamaoEnsureEarnPremium:stub,
      home:()=>markup,learn:()=>'<main>Aprenda</main>',earn:stub,orderPage:stub,tracking:stub,club:stub,
      refer:stub,merchantsLanding:stub,sponsorsLanding:stub,discoveryLoadingPage:stub,
      discoveryOwnerLoadingPage:stub,mobilityLoadingPage:stub,merchantJoin:stub,
      privacyPage:stub,termsPage:stub,contactPage:stub,updatePublicPageIdentity:stub,queueMicrotask:stub};
    vm.createContext(ctx);
    vm.runInContext(renderCode[0],ctx);
    ctx.render();assert.equal(writes,1);
    ctx.render(true);assert.equal(writes,1,'Identical load pass must retain existing Home DOM');
    markup='<main id="tamao-main">Nova oferta</main>';
    ctx.render(true);assert.equal(writes,2);assert.match(app.innerHTML,/Nova oferta/);
    ctx.render();assert.equal(writes,3,'Explicit normal refresh still renders');
    validMain=false;ctx.render(true);assert.equal(writes,4,'Missing main must recover');
    validMain=true;homeRoute='learn';ctx.render(true);assert.equal(writes,5);
    homeRoute='home';ctx.render(true);assert.equal(writes,6,'Navigation must render');
    assert.match(bootstrap,/tamaoPublicEntryRoute\(\);\s*render\(true\);/);
  }
  const preboot=html.match(/<section class="tamao-preboot"[\s\S]*?<\/section>/)?.[0]||'';
  assert.ok(preboot.includes(role==='admin'?'Preparando a administração':role==='merchant'?'Preparando o painel da revenda':'Compras, serviços e ferramentas do TAMÃO'));
  if(role!=='customer'){
    assert.ok(preboot.includes('Seu acesso será verificado.'));
    assert.ok(!preboot.includes('Carregando preços, serviços e vantagens'));
  }
  if(role==='merchant'){
    const startCode=bootstrap.match(/let merchantInitialStartup=null;[\s\S]*?(?=\nwindow\.addEventListener\('load',async)/);
    assert.ok(startCode,'Partner startup helper and DOM hook exist');
    let fireDomReady,initCount=0,renderCount=0;
    let finish;
    const pending=new Promise(resolve=>{finish=resolve});
    const ctx=vm.createContext({window:{addEventListener:(_type,fn)=>{fireDomReady=fn}},
      adminPortalRequested:()=>false,merchantPortalRequested:()=>true,
      merchantBackendInit:()=>{initCount++;return pending},render:()=>{renderCount++}});
    vm.runInContext(startCode[0],ctx);
    fireDomReady();
    assert.equal(initCount,1,'Partner starts auth before window load');
    assert.equal(ctx.merchantStartInitialSession(),pending,'load reuses pending authentication');
    assert.equal(initCount,1,'no duplicate auth');
    assert.equal(renderCount,0,'no render or route rewrite before callback capture');
    finish(false);await pending;
    assert.equal(ctx.merchantStartInitialSession(),pending,'reuse even after completed auth');
    assert.equal(initCount,1);
    assert.match(bootstrap,/await merchantStartInitialSession\(\);\s*const invitedPartner=/);
  }
  assert.ok(bootstrap.includes("typeof merchantPage==='function'"),'Bootstrap needs optional merchant references');
  if(role==='customer')assert.match(bootstrap,/if\(typeof merchantPage==='function'\)Object\.assign/);
  if(role!=='admin'){
    const canonical=role==='customer'?'https://tamao.com.br/':'https://parceiro.tamao.com.br/';
    assert.match(robots,/Allow:\s*\//);
    assert.ok(robots.includes('Sitemap: '+canonical+'sitemap.xml'),
      'Public portal should advertise its own sitemap: '+role);
    assert.ok(!robots.includes('Disallow: /'),'Public acquisition must be crawlable: '+role);
    assert.ok(fs.existsSync(path.join(dir,'sitemap.xml')));
    const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
    assert.ok(sitemap.includes('<loc>'+canonical+'</loc>'),'Sitemap must use the correct portal origin');
    const other=role==='customer'?'https://parceiro.tamao.com.br/':'https://tamao.com.br/';
    assert.ok(!sitemap.includes('<loc>'+other+'</loc>'),'Sitemap must not advertise the other portal');
    assert.ok(html.includes('name="robots" content="index,follow,max-image-preview:large"'));
    assert.ok(!headers.includes('X-Robots-Tag: noindex'),
      'Public lead acquisition cannot be blocked via HTTP headers');
  }else{
    assert.match(robots,/Disallow:\s*\//);
    assert.ok(!fs.existsSync(path.join(dir,'sitemap.xml')),
      'Administrative routes must never have a sitemap');
    assert.ok(html.includes('name="robots" content="noindex,nofollow,noarchive,nosnippet"'));
    assert.ok(headers.includes('X-Robots-Tag: noindex'));
  }
  assert.ok(fs.existsSync(path.join(dir,'_headers')));
  assert.ok(fs.existsSync(path.join(dir,'_redirects')));
  assert.ok(fs.existsSync(path.join(dir,'_routes.json')),'Pages Functions deployment allowlist missing');
  const pageRoutes=JSON.parse(fs.readFileSync(path.join(dir,'_routes.json'),'utf8'));
  assert.equal(pageRoutes.version,1,'Pages Functions route format');
  if(role==='customer'){
    assert.deepEqual(pageRoutes.include,['/p/*','/agenda/*','/criacao','/criacao/*']);
    assert.ok(pageRoutes.exclude.includes('/p/page.js'));
    assert.ok(pageRoutes.exclude.includes('/agenda/exemplo/*'));
    assert.ok(!pageRoutes.include.includes('/*'),'Never bill marketplace startup for native Pages Functions');
  }else{
    assert.ok(!pageRoutes.include.includes('/p/*'));
    assert.ok(!pageRoutes.include.includes('/agenda/*'));
    assert.ok(!pageRoutes.include.includes('/criacao'));
    assert.ok(!pageRoutes.include.includes('/criacao/*'));
  }
  const cloudflareRoutes=fs.readFileSync(path.join(dir,'_redirects'),'utf8');
  assert.equal(cloudflareRoutes,role==='customer'?TAMAO_CLOUDFLARE_NATIVE_ROUTES:role==='merchant'?'/agenda https://tamao.com.br/agenda/ 301\n/agenda/ https://tamao.com.br/agenda/ 301\n/* /index.html 200\n':'/* /index.html 200\n',
   'Official Cloudflare portal did not emit verified deep-link rules: '+role);
  if(role==='merchant'){
    assert.ok(!fs.existsSync(path.join(dir,'agenda')),'Agenda HTML remains exclusively on customer portal');
    assert.ok(cloudflareRoutes.indexOf('/agenda/ https://tamao.com.br/agenda/ 301')<cloudflareRoutes.indexOf('/* /index.html 200'));
    assert.ok(!cloudflareRoutes.includes('/agenda/*'),'Do not redirect unverified partner subpaths');
  }
  if(role==='admin')assert.ok(!cloudflareRoutes.includes('https://tamao.com.br/agenda/'));
  assert.ok(!fs.existsSync(path.join(dir,'supabase')));
  assert.ok(!fs.existsSync(path.join(dir,'tests')));
  assert.ok(!fs.existsSync(path.join(dir,'scripts')));

  const runtime=fs.readFileSync(path.join(dir,'js','runtime-config.js'),'utf8');
  assert.ok(runtime.includes('globalThis.CHAMA_PORTAL_ROLE='+JSON.stringify(role)+';'));
  for(const origin of Object.values(origins))assert.ok(runtime.includes(origin));

  assert.ok(html.includes('data-chama-portal="'+role+'"'));

  const portalOrigin={
    customer:'https://tamao.com.br',
    merchant:'https://parceiro.tamao.com.br',
    admin:'https://admin.tamao.com.br'
  }[role];
  assert.ok(html.includes('<link rel="canonical" href="'+portalOrigin+'/" />'),
    'Wrong canonical origin for '+role);
  assert.ok(html.includes('<meta property="og:url" content="'+portalOrigin+'/" />'),
    'Wrong share URL for '+role);
  assert.ok(html.includes('<meta name="description" content="'),
    'Missing search description for '+role);
  if(role==='merchant'){
    assert.match(html,/TAMÃO para Revendas — Sua empresa, mais oportunidades/);
    assert.match(html,/Sua empresa pode alcançar mais clientes da região/);
  }
  if(role==='admin'){
    assert.match(html,/Acesso restrito à administração operacional do TAMÃO/);
  }

  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest'),'utf8'));
  assert.equal(manifest.start_url,'/');
  assert.equal(manifest.scope,'/');

  const metadata=JSON.parse(fs.readFileSync(path.join(dir,'portal-build.json'),'utf8'));
  assert.equal(metadata.portalRole,role);
  assert.equal(metadata.sourceSha,'test-sha');
}

const cfRoot=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-cloudflare-portals-'));
assert.throws(
  ()=>buildCloudflarePortal({
    CHAMA_CLOUDFLARE_PROJECT:'tamao-sg-cliente',
    CHAMA_SOURCE_SHA:'1234567890123456789012345678901234567890',
    CHAMA_TURNSTILE_SITE_KEY:testKey,
    CHAMA_ALLOW_TEST_TURNSTILE:'1'
  },{outputRoot:path.join(cfRoot,'forbidden-test-key'),publishDir:path.join(cfRoot,'forbidden-publish')}),
  /test.*demo key/,
  'Production Cloudflare build cannot inherit a CI-only Turnstile exception'
);
for(const [projectName,cfg] of Object.entries(CLOUDFLARE_PROJECTS)){
  const outRoot=path.join(cfRoot,projectName,'build');
  const publishDir=path.join(cfRoot,projectName,'publish');
  const result=buildCloudflarePortal({
    CHAMA_CLOUDFLARE_PROJECT:projectName,
    CHAMA_SOURCE_SHA:'1234567890123456789012345678901234567890'
  },{outputRoot:outRoot,publishDir});
  assert.equal(result.role,cfg.role);
  assert.equal(result.projectName,projectName);
  const meta=JSON.parse(fs.readFileSync(path.join(publishDir,'portal-build.json'),'utf8'));
  assert.equal(meta.portalRole,cfg.role);
  assert.equal(meta.customerOrigin,CLOUDFLARE_PROJECTS['tamao-sg-cliente'].origin);
  assert.equal(meta.merchantOrigin,CLOUDFLARE_PROJECTS['tamao-sg-revenda'].origin);
  assert.equal(meta.adminOrigin,CLOUDFLARE_PROJECTS['tamao-sg-admin'].origin);
  const cfHtml=fs.readFileSync(path.join(publishDir,'index.html'),'utf8');
  const cfSw=fs.readFileSync(path.join(publishDir,'sw.js'),'utf8');
  const cfAsset='./js/core.js?v=1234567890123456789012345678901234567890';
  const lazyActivation='./js/admin-activations.js?v=1234567890123456789012345678901234567890';
  assert.equal(fs.existsSync(path.join(publishDir,'js','admin-expansion.js')),cfg.role==='admin');
  assert.equal(fs.existsSync(path.join(publishDir,'js','admin-owner-finance.js')),cfg.role==='admin');
  if(cfg.role==='admin')assert.equal(fs.readFileSync(path.join(publishDir,'js','admin-owner-finance.js'),'utf8'),splitOwnerFinance.ownerFinance);
  if(cfg.role==='admin'){
    assert.equal(fs.readFileSync(path.join(publishDir,'js','admin-expansion.js'),'utf8'),splitAcquisition.expansion);
    assert.ok(!cfSw.includes("'./js/admin-expansion.js?v=1234567890123456789012345678901234567890'"));
  }
  assert.ok(!cfHtml.includes('src="'+lazyActivation+'"'));
  assert.ok(!cfSw.includes("'"+lazyActivation+"'"));
  assert.equal(fs.existsSync(path.join(publishDir,'js','admin-activations.js')),cfg.role==='admin');
  assert.ok(cfHtml.includes('src="'+cfAsset+'"'),projectName+' must pin actual Cloudflare scripts');
  const includesMerchant=cfg.role==='merchant';
  assert.equal(cfHtml.includes('src="./js/merchant.js?v=1234567890123456789012345678901234567890"'),includesMerchant);
  assert.equal(fs.existsSync(path.join(publishDir,'js','merchant.js')),includesMerchant);
  assert.equal(fs.existsSync(path.join(publishDir,'js','merchant-price-batch.js')),includesMerchant);
  assert.equal(cfSw.includes("'./js/merchant.js?v=1234567890123456789012345678901234567890'"),includesMerchant);
  assert.ok(cfSw.includes("'"+cfAsset+"'"),projectName+' must precache the same scripts');
  const runtime=fs.readFileSync(path.join(publishDir,'js','runtime-config.js'),'utf8');
  assert.ok(runtime.includes(PUBLIC_TURNSTILE_SITE_KEY));
}
fs.rmSync(root,{recursive:true,force:true});
fs.rmSync(cfRoot,{recursive:true,force:true});
console.log('Live + Cloudflare portal bundles contract passou.');
