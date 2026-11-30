import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
const src=read('js/admin.js');
new vm.Script(src,{filename:'js/admin.js'});
const extract=name=>{
  const i=src.indexOf('function '+name+'(');
  assert.ok(i>0,'Missing function '+name);
  const j=src.indexOf('\n}',i);
  assert.ok(j>i,'Missing end '+name);
  return src.slice(i,j+2);
};
const providerUuid=src.split('\n').find(line=>line.startsWith('const ADMIN_FINANCE_CHARGE_UUID='));
assert.ok(providerUuid,'Finance charge identity helper required');
const declaration=src.match(/const ADMIN_FINANCE_WORKSPACES=([\s\S]*?);\n/);
assert.ok(declaration,'Finance workspace allowlist required');
const sandbox=vm.createContext({});
vm.runInContext(declaration[0]+'this.items=ADMIN_FINANCE_WORKSPACES;',sandbox);
const keys=Array.from(sandbox.items,x=>x.id);
assert.equal(keys.join('|'),'expenses|summary|homologation|billing|reconciliation|operator|policy|lab');
let role='finance',repaints=0,focuses=[],scrolls=[],liveLoads=0,couponLoads=0,companyLoads=0,expenseLoads=0;
const rt={financeWorkspace:'summary'};
const document={
  getElementById:id=>{
    if(id==='admin-finance-workspace-panel')
      return {scrollIntoView:args=>scrolls.push(args)};
    if(id.startsWith('admin-finance-switch-'))
      return {focus:args=>focuses.push({id,args})};
    return null;
  }
};
const ctx=vm.createContext({
  adminRuntime:rt,
  adminCurrentRole:()=>role,
  adminRoleCanSection:key=>key==='finance'&&['superadmin','finance'].includes(role),
  render:()=>repaints++,
  esc:value=>String(value),
  adminCouponCommercialRefresh:async()=>{couponLoads++;},
  adminOperatorFinanceLoadOnDemand:()=>{companyLoads++;},
  adminExpenseAllowed:()=>['superadmin','finance'].includes(role),
  adminExpenseState:()=>({data:null,pending:null}),
  adminExpenseLoad:async()=>{expenseLoads++;},
  adminFinanceLabReadinessFromUi:async()=>{},
  adminFinanceLabLiveReadinessFromUi:async()=>{liveLoads++;},
  adminFinanceLabLiveCancelAutoCheck:()=>{},
  adminFinanceLabLiveVisible:()=>false,
  requestAnimationFrame:fn=>fn(),document
});
vm.runInContext('const ADMIN_FINANCE_WORKSPACES='+declaration[1]+';\n'
  +['adminFinanceWorkspaceCurrent','adminFinanceWorkspaceNav','adminSetFinanceWorkspace']
    .map(extract).join('\n')
  +'\nthis.current=adminFinanceWorkspaceCurrent;this.nav=adminFinanceWorkspaceNav;this.select=adminSetFinanceWorkspace;',ctx);
let html=ctx.nav();
assert.ok(html.includes('CENTRAL FINANCEIRA'));
for(const label of ['Início','Cobranças','Conciliação','Regras e cupons','Despesas'])
  assert.ok(html.includes(label),'Missing finance work area '+label);
assert.equal((html.match(/aria-pressed=/g)||[]).length,5);
assert.ok(html.includes("aria-pressed='true'"));
assert.ok(html.includes("adminSetFinanceWorkspace('summary')"));
assert.ok(!html.includes('adminPerform('),'Navigation must not trigger financial writes');
ctx.select('billing');
assert.equal(rt.financeWorkspace,'billing');
assert.equal(repaints,1);
assert.equal(focuses.at(-1).id,'admin-finance-switch-billing');
assert.equal(scrolls.length,1);
assert.ok(ctx.nav().includes("id='admin-finance-switch-billing'"));
assert.ok(ctx.nav().includes("class='admin-finance-area active'"));
ctx.select('expenses');
assert.equal(rt.financeWorkspace,'expenses');
assert.equal(expenseLoads,1,'Finance can read expenses on demand');
ctx.select('reconciliation');
ctx.select('policy');
assert.equal(rt.financeWorkspace,'policy');
ctx.select('summary');
assert.equal(rt.financeWorkspace,'summary');
const before=repaints;
for(const invalid of ['',null,'something-else','__proto__','<script>'])
  ctx.select(invalid);
assert.equal(repaints,before,'Unknown workspaces must not be selectable');
rt.financeWorkspace='unexpected';
assert.equal(ctx.current(),'summary','Unknown state reverts to summary');
role='operations';
assert.equal(ctx.nav(),'','No finance tab visible without finance access');
ctx.select('policy');
assert.equal(repaints,before,'Non-finance role cannot navigate');
role='readonly';
assert.equal(ctx.nav(),'');
role='superadmin';
ctx.select('policy');
assert.equal(couponLoads,1,'opening coupon rules should fetch the MP seller automatically');
assert.ok(ctx.nav().includes('CENTRAL FINANCEIRA'));
assert.ok(ctx.nav().includes('Laboratório'));
assert.ok(ctx.nav().includes('Testes e Pix'));
assert.equal((ctx.nav().match(/aria-pressed=/g)||[]).length,8);
assert.ok(ctx.nav().includes('Empresa / CNPJ'));
ctx.select('operator');
assert.equal(rt.financeWorkspace,'operator');
assert.equal(companyLoads,1,'A tela PJ abre sem executar nenhum Pix');
ctx.select('homologation');
assert.equal(rt.financeWorkspace,'homologation');
assert.equal(liveLoads,0,'Navigating into homologation must not open Pix or call provider');
ctx.select('lab');
assert.equal(rt.financeWorkspace,'lab');
assert.equal(liveLoads,1,'entering the authorized lab fetches audited Pix history once');
role='finance';
assert.equal(ctx.current(),'summary','Non-superadmin must not stay inside financial lab');
const beforeLab=repaints;
ctx.select('lab');
assert.equal(repaints,beforeLab,'Only superadmin can enter the financial lab');
assert.equal(liveLoads,1,'non-superadmin never loads private real Pix history');
ctx.select('homologation');
assert.equal(repaints,beforeLab,'Only superadmin can enter homologation');
ctx.select('operator');
assert.equal(repaints,beforeLab,'Only superadmin can enter Empresa / CNPJ');
assert.equal(companyLoads,1,'Perfil financeiro não recebe dados da futura PJ');
role='superadmin';
const from=src.indexOf('  const financeSummaryContent=');
const until=src.indexOf('  const incidentsContent=',from);
assert.ok(from>0&&until>from);
const segment=src.slice(from,until);
const overview=segment.slice(segment.indexOf('  const financeSummaryContent='),segment.indexOf('  const financeBillingContent='));
const billing=segment.slice(segment.indexOf('  const financeBillingContent='),segment.indexOf('  const financeReconciliationContent='));
const reconcile=segment.slice(segment.indexOf('  const financeReconciliationContent='),segment.indexOf('  const financePolicyContent='));
const policy=segment.slice(segment.indexOf('  const financePolicyContent='),segment.indexOf('  const financeAreas='));
for(const needle of ['adminFinanceOverview(d)','adminFinanceManagementView(d)','adminFinanceHistoryView()'])
  assert.ok(overview.includes(needle),'Important summary lost: '+needle);
for(const needle of ['adminInterruptedSalePaymentWatch(d)','adminMerchantBillingSection(d)'])
  assert.ok(billing.includes(needle),'Billing guard lost '+needle);
for(const needle of ['Revisão de indicações','Fila de benefícios','Fila contábil de settlement','Conciliação financeira',
    'adminReceivableRow','adminReimbursementRow','adminAdjustmentRow'])
  assert.ok(reconcile.includes(needle),'Reconciliation guard lost '+needle);
for(const needle of ['adminCommercialPolicySection(d)','Reversão financeira auditada','adminReverseOrder()'])
  assert.ok(policy.includes(needle),'Critical policy operation lost '+needle);
assert.ok(src.slice(from-280,from).includes("const financeSelection=sectionActive('finance')?adminFinanceWorkspaceCurrent():'summary';"),
  'Selecting finance workspace must occur only for the authorized active finance tab');
assert.ok(segment.includes('financeAreas[financeSelection]'));
assert.ok(segment.includes("id='admin-finance-workspace-panel'"));
assert.ok(src.includes('globalThis.adminSetFinanceWorkspace=adminSetFinanceWorkspace;'));
assert.ok(!src.includes("body?.action==='finance-merchant-performance'"),'No dependency on un-deployed V1.190 endpoint');
const css=read('css/components.css');
assert.ok(css.includes('.admin-finance-areas'));
assert.ok(css.includes('.admin-finance-area:focus-visible'));
assert.ok(css.includes('@media(max-width:340px)'));
assert.ok(read('.github/workflows/audit.yml').includes('node tests/admin-finance-workspace-v1-191.mjs'));
// One renderer must never blank all authenticated Admin navigation.
const errors=[],diagnostics={};
const partContext=vm.createContext({
  console:{error:(...args)=>errors.push(args)},
  globalThis:diagnostics,
  esc:s=>String(s).replaceAll('<','&lt;')
});
vm.runInContext(extract('adminFinanceRenderPart')+
  '\nthis.part=adminFinanceRenderPart;',partContext);
assert.equal(partContext.part('Resumo financeiro',()=>'<section>R$ 0,00</section>'),
  '<section>R$ 0,00</section>');
const fallback=partContext.part('Laboratório',()=>{throw new TypeError('Falha local')});
assert.ok(fallback.includes('Laboratório indisponível'));
assert.ok(fallback.includes('demais áreas continuam acessíveis'));
assert.equal(diagnostics.__lastFinanceRenderError.area,'Laboratório');
assert.equal(diagnostics.__lastFinanceRenderError.type,'TypeError');
assert.equal(errors.length,1);
for(const [name,call] of [
  ['Resumo financeiro','adminFinanceOverview(d)'],
  ['Controle gerencial','adminFinanceManagementView(d)'],
  ['Despesas operacionais','adminExpenseWorkspaceView()'],
  ['Histórico financeiro','adminFinanceHistoryView()'],
  ['Financeiro por revenda','adminMerchantFinanceView()'],
  ['Pagamentos interrompidos','adminInterruptedSalePaymentWatch(d)'],
  ['Cobranças','adminMerchantBillingSection(d)'],
  ['Laboratório','adminFinanceLabView(d)'],
  ['Política comercial','adminCommercialPolicySection(d)'],
  ['Benefícios da Rede','adminGrowthBenefitPreviewView()'],
  ['Prévia de cupons','adminClubeCouponPreviewView()'],
  ['Clube financeiro','adminClubeFinanceView()'],
  ['Navegação financeira','adminFinanceWorkspaceNav()'],
  ['Prioridades financeiras','adminFinanceDailyPrioritiesView(d)'],
  ['Fila financeira','adminFinanceTriageView(d)']
]){
  assert.ok(src.includes("adminFinanceRenderPart('"+name+"',()=>"+call+")"),
    'The finance renderer must be isolated: '+name);
}
assert.ok(!src.includes('adminFinanceRenderPart('+"\x27"+'Cobranças'+"\x27"+',()=>adminPerform('),
  'Panel rendering must not create a financial transaction');
// Browser regression: the Admin portal deliberately does not load merchant.js.
// The shared formatter must exist in core.js and BOTH failing Finance panels
// must render from real functions without merchant-only globals.
const coreScript=read('js/core.js');
const merchantScript=read('js/merchant.js');
const coreFormatter=coreScript.match(/function formatDateTime\(v\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(coreFormatter,'shared core.js must declare the classic-script date formatter');
assert.doesNotMatch(merchantScript,/function formatDateTime\(/,
  'merchant.js must reuse core.js and not shadow the formatter');
const rootHtml=read('index.html');
assert.ok(rootHtml.indexOf('js/core.js')>0
  &&rootHtml.indexOf('js/core.js')<rootHtml.indexOf('js/admin.js')
  &&rootHtml.indexOf('js/core.js')<rootHtml.indexOf('js/merchant.js'),
  'shared date helper must load before each portal module');
const dNow=new Date().toISOString();
const financeFixture={
  merchantBilling:{
    paymentRequests:[{id:'12345678-1234-4123-8123-123456789012',status:'pending',
      merchant_id:'b',expected_amount_cents:300,requested_at:dNow}],
    paymentEvents:[],refunds:[],statements:[],
    providerCharges:[],paymentIngress:{activeBillingProvider:'mercadopago'}
  }
};
const financeRuntime={
  lastSyncAt:dNow,status:'ready',data:{merchants:[]},providerHealth:null,
  financeLab:{readiness:{configured:true,recentTests:[{orderId:'TEST_ORDER_123456',
    providerStatus:'action_required',createdAt:dNow}],
    prerequisites:{enabled:true,tokenConfigured:true,payerConfigured:true,distinctToken:true}}}
};
const financeContext=vm.createContext({
  Date,Number,String,Object,Set,Map,
  adminRuntime:financeRuntime,adminRoleCanSection:()=>true,
  adminCurrentRole:()=> 'superadmin',adminMerchantName:()=> 'Revenda de teste',
  adminFinanceLabLivePaymentBanner:()=>'',
  adminMoney:amount=>'R$ '+(Number(amount)/100).toFixed(2),
  esc:value=>String(value??'').replace(/[&<>"]/g,''),
});
vm.runInContext(coreFormatter+'\n'+providerUuid+'\n'+[
 'adminFinanceDailyPriorities','adminFinanceTriageRecords','adminFinanceTriageView',
 'adminFinanceLabPrerequisiteChecks','adminFinanceProviderReviewCandidates','adminFinanceLabView'
].map(extract).join('\n')+
 '\nthis.runFinanceViews=(d)=>[adminFinanceTriageView(d),adminFinanceLabView(d)];',financeContext);
const [renderedTriage,renderedLab]=financeContext.runFinanceViews(financeFixture);
assert.match(renderedTriage,/Conferência sem procurar registros/);
assert.match(renderedLab,/Testar sem entrar em uma revenda/);
assert.match(renderedLab,/TEST_ORDER_123456/);
assert.doesNotMatch(renderedTriage+renderedLab,/indisponível.*diagnóstico no console/);

// Studio summary uses the exact server DTO validator; no blind zero balances.
const studioServer=read('supabase/functions/_shared/studio-premium-admin-api-candidate-v1.mjs');
const validatorSource=studioServer.slice(studioServer.indexOf('const integer='),studioServer.indexOf('/** @param')).trim()
 .replace('export function validateStudioPremiumAdminSummary(x,days){','function validateStudioPremiumAdminSummary(x,days){');
assert.ok(src.includes(validatorSource.split('\n').map(l=>' '+l).join('\n')),'Studio browser and server DTO validation must stay aligned');
assert.ok(src.includes("adminFinanceRenderPart('Studio Premium',()=>adminStudioPremiumView())"));
assert.ok(extract('adminPurgeSensitiveReads').includes('adminRuntime.studioPremiumSummary=null'));
assert.ok(extract('adminSignOut').includes('adminRuntime.studioPremiumSummary=null'));
const studioId='12345678-1234-4123-8123-123456789012';
const studioRt={section:'finance',session:{user:{id:studioId}},data:{currentAdmin:{admin_role:'finance'}}};
const requestLog=[];
let workspace='summary',mode='closed',pendingResolve;
const studioContext=vm.createContext({
 adminRuntime:studioRt,adminReady:()=>true,adminRoleCanSection:(_,role)=>['finance','superadmin'].includes(role),
 adminFinanceWorkspaceCurrent:()=>workspace,adminAccessToken:async()=> 'test-token',render:()=>{},
 CHAMA_BACKEND:{url:'https://example.invalid',publishableKey:'public-test'},
 chamaFetch:async(url,init)=>{requestLog.push({url,init});if(mode==='pending')return new Promise(resolve=>{pendingResolve=resolve;});return {status:503,ok:false};},
 esc:s=>String(s).replaceAll('<','&lt;'),adminMoney:n=>'R$ '+(n/100).toFixed(2),formatDateTime:v=>v
});
vm.runInContext(['adminStudioPremiumValidate','adminStudioPremiumActor','adminStudioPremiumClear','adminStudioPremiumState','adminStudioPremiumLoad','adminStudioPremiumView'].map(name=>{
 const f=extract(name);return name==='adminStudioPremiumLoad'?'async '+f:f;
}).join('\n')+'\nthis.view=adminStudioPremiumView;this.load=adminStudioPremiumLoad;this.clear=adminStudioPremiumClear;',studioContext);
assert.match(studioContext.view(),/Receitas e benefícios do Studio/);
assert.doesNotMatch(studioContext.view(),/R\$ 0,00/);
assert.equal(requestLog.length,0);
await studioContext.load(30);
assert.match(studioContext.view(),/Nenhum valor foi confirmado/);
assert.equal(requestLog.length,1);
assert.equal(requestLog[0].url,'https://example.invalid/functions/v1/studio-premium-admin');
assert.deepEqual(JSON.parse(requestLog[0].init.body),{days:30});
assert.equal(requestLog[0].init.cache,'no-store');
await studioContext.load(6);assert.equal(requestLog.length,1);
studioRt.data.currentAdmin.admin_role='operations';
assert.equal(studioContext.view(),'');
await studioContext.load(30);assert.equal(requestLog.length,1);
studioRt.data.currentAdmin.admin_role='superadmin';mode='pending';
const inflight=studioContext.load(90);
await new Promise(setImmediate);
assert.equal(requestLog.length,2);
studioRt.session={user:{id:'22345678-1234-4123-8123-123456789012'}};
studioContext.clear();pendingResolve({status:503,ok:false});
await inflight;
assert.doesNotMatch(studioContext.view(),/Nenhum valor foi confirmado/);
workspace='billing';assert.equal(studioContext.view(),'');
workspace='summary';studioRt.data.currentAdmin.admin_role='finance';mode='pending';
const positive=studioContext.load(7);
await new Promise(setImmediate);
assert.equal(requestLog.length,3,'Positive request must reach the transport before resolving');
const studioTo=new Date(),studioFrom=new Date(studioTo.getTime()-7*86400000);
const orders=Object.fromEntries(['orders','orderedGrossCents','confirmedOrders','confirmedGrossCents','historicalVerifiedNetCents','historicalRealizedNetCents','currentlyRealizedNetCents','blockedRealizedNetCents','reversedGrossCents','awaitingRelease','awaitingDelivery','awaitingCompletion','awaitingRecheck','reviewOrBlocked'].map(k=>[k,0]));
const pool=Object.fromEntries(['sources','historicalMicrocents','pendingMicrocents','unallocatedMicrocents','reversedMicrocents','redeemableMicrocents','availableCents'].map(k=>[k,0]));
const direct={awards:0,historicalCents:0,pendingCents:0,reversedCents:0,availableCents:0,policy:{configured:false,accrualEnabled:false,inviterBps:null,maturityDays:7,termsApproved:false}};
const controls=Object.fromEntries(['checkout','delivery','net','realization','pool','redemption','directCommission'].map(k=>[k,false]));
const dto={source:'studio_premium_admin_candidate_v1',readOnly:true,moneyMoved:false,periodBasis:'order_created_at',from:studioFrom.toISOString(),to:studioTo.toISOString(),controls,orders,pool,direct,currency:'BRL',microcentsPerCent:1000000,notBankBalance:true};
pendingResolve({status:200,ok:true,json:async()=>dto});
await positive;
assert.match(studioContext.view(),/Consulta confirmada pelo serviço oficial/);
assert.match(studioContext.view(),/Receita realizada vigente/);
assert.match(studioContext.view(),/Fundo coletivo pendente/);
const invalid=studioContext.load(7);
await new Promise(setImmediate);
assert.equal(requestLog.length,4,'Invalid-response request must reach the transport before resolving');
pendingResolve({status:200,ok:true,json:async()=>({...dto,moneyMoved:true})});
await invalid;
assert.doesNotMatch(studioContext.view(),/Receita realizada vigente/);
assert.match(studioContext.view(),/Não foi possível confirmar os indicadores/);


console.log('V1.191+918 passed: Finance workspaces, protected homologation, RBAC, focus, no payments on navigation, mobile layout.');
