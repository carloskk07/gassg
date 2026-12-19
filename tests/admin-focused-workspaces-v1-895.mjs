import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const admin=read('js/admin.js');
const acquisition=read('js/admin-acquisition.js');
const ads=read('js/admin-ads-independent.js');
const css=read('css/components.css');
for(const [name,source] of Object.entries({admin,acquisition,ads}))
  assert.doesNotThrow(()=>new vm.Script(source,{filename:name+'.js'}));

const roles=admin.slice(admin.indexOf('const ADMIN_SECTION_ROLES='),admin.indexOf('function adminRelativeTime('));
const rc=vm.createContext({adminCurrentRole:()=> 'superadmin',adminRuntime:{section:'growth'}});
vm.runInContext(roles+'\nthis.can=adminRoleCanSection;this.meta=adminSectionMeta;',rc);
for(const role of ['superadmin','operations','compliance']){
 assert.equal(rc.can('growth',role),true);
 assert.equal(rc.can('partners',role),true);
}
for(const role of ['finance','support','readonly','anonymous'])
 assert.equal(rc.can('growth',role),false);
assert.equal(rc.meta('growth').title,'Crescimento');
assert.match(rc.meta('partners').description,/Veja cadastros, documentos e o que falta/);
assert.match(admin,/adminPanel\('growth',growthContent\)/);
assert.match(admin,/const growthContent=\(sectionActive\('growth'\)\)\?adminPrelaunchLeadsSection\(d\)/);
const partners=admin.slice(admin.indexOf('const partnersContent='),admin.indexOf('const catalogContent='));
assert.doesNotMatch(partners,/adminPrelaunchLeadsSection|adminAdsIndependentSection|adminClubeCampaignSection/);
assert.match(partners,/adminMerchantNetworkView/);
assert.match(partners,/adminMerchantOperationsQueueView/);
assert.match(admin,/adminMenuButton\('ads','Publicidade'/);
assert.match(admin,/adminMenuButton\('growth','Crescimento'/);
assert.match(admin,/adminMenuButton\('partners','Revendas'/);
assert.match(admin,/adminBusinessNavToggle/);
assert.match(admin,/adminQuickGo/);
assert.match(admin,/admin-quick-grid/);
assert.match(admin,/adminBusinessNavGroupView\('settings','Configurações'/);
assert.match(admin,/adminAdsWorkspaceTab==='campaigns'/);
assert.match(admin,/adminAdsWorkspaceTab==='diagnostics'/);
assert.match(admin,/adminAdsIndependentLoad\(\)/);
assert.match(admin,/adminAdsCampaignSection\(\)/);
assert.match(admin,/adminAdsAudienceSection\(\)/);
assert.match(admin,/adminAdsPlacementSection\(\)/);
assert.match(css,/admin-quick-grid/);
assert.match(css,/admin-business-group-panel\[hidden\]/);
assert.match(css,/admin-task-tabs/);

// The Growth workspace renders one task at a time, without revenda/Ads blending.
const g0=acquisition.indexOf('function adminPrelaunchLeadsSection(data){');
const g1=acquisition.indexOf('\n\nfunction adminPublicRequestKindLabel(value)',g0);
assert.ok(g0>=0&&g1>g0);
const growth=acquisition.slice(g0,g1);
assert.doesNotMatch(growth,/adminAdsCampaignSection|adminAdsIndependentSection|adminAdsPlacementSection/);
const calls=[];
const items=[
 'adminAcquisitionEvidenceView','adminAcquisitionCampaigns',
 'adminGrowthNetworkOverviewView','adminGrowthApplicationFunnelView',
 'adminClubeLaunchReadinessSection','adminClubeInterestSection',
 'adminClubeCampaignSection','adminClubeTermsSection',
 'adminGrowthReferralReviewSection','adminCommercialActivationSection',
 'adminOwnerFinanceWorkspaceSection','adminOwnerFinanceFallbackView'
];
const gx={
 adminGrowthWorkspaceTab:'acquisition',
 adminCurrentRole:()=> 'superadmin',
 adminAcquisitionMetrics:()=>({total:0,new:0,staleNew24h:0}),
 adminAcquisitionAggregateVerified:()=>true,
 adminLeadPriority:()=>0,
 adminPrelaunchLeadCard:()=>'<span>LEAD</span>'
};
for(const name of items)gx[name]=()=>{calls.push(name);return '<div>'+name+'</div>'};
vm.runInNewContext(growth+'\nthis.view=adminPrelaunchLeadsSection;',gx);
let html=gx.view({prelaunchLeads:[]});assert.match(html,/Contatos recentes/);
assert.ok(calls.includes('adminAcquisitionEvidenceView'));
assert.ok(!calls.includes('adminClubeCampaignSection'));
calls.length=0;gx.adminGrowthWorkspaceTab='benefits';
html=gx.view({prelaunchLeads:[]});assert.match(html,/Benefícios e indicações/);
assert.ok(calls.includes('adminClubeCampaignSection'));
assert.ok(!calls.includes('adminAcquisitionEvidenceView'));
calls.length=0;gx.adminGrowthWorkspaceTab='budget';
html=gx.view({prelaunchLeads:[]});assert.ok(calls.includes('adminOwnerFinanceWorkspaceSection'));
assert.ok(!calls.includes('adminClubeCampaignSection'));
gx.adminGrowthWorkspaceTab='acquisition';
gx.adminLeadPriority=status=>({new:0,contacted:1,qualified:2,converted:3,closed:4})[status]??9;
gx.adminPrelaunchLeadCard=x=>'<article>'+x.id+'</article>';
const leads=[{id:'CLOSED',status:'closed',created_at:'2026-11-29T10:00:00Z'},{id:'QUALIFIED',status:'qualified',created_at:'2026-11-29T09:00:00Z'},{id:'NEW',status:'new',created_at:'2026-11-30T09:00:00Z'},{id:'CONVERTED',status:'converted',created_at:'2026-11-29T08:00:00Z'}];
html=gx.view({prelaunchLeads:leads});
assert.ok(html.indexOf('<article>NEW</article>')<html.indexOf('<article>QUALIFIED</article>'));
assert.ok(html.indexOf('<article>QUALIFIED</article>')<html.indexOf('id="admin-growth-contact-history"'));
assert.ok(html.indexOf('id="admin-growth-contact-history"')<html.indexOf('<article>CONVERTED</article>'));
assert.ok(html.indexOf('Contatos recentes')<html.indexOf('id="admin-growth-acquisition-evidence"'));
assert.match(html,/não é o total do CRM/);
assert.match(gx.view({}),/Os contatos não chegaram nesta consulta/);
gx.adminAcquisitionAggregateVerified=()=>false;
assert.match(gx.view({prelaunchLeads:leads}),/2 em acompanhamento na amostra/);
gx.adminCurrentRole=()=> 'operations';
gx.adminGrowthWorkspaceTab='budget';calls.length=0;
assert.match(gx.view({prelaunchLeads:[]}),/Contatos recentes/);
assert.ok(!calls.includes('adminOwnerFinanceWorkspaceSection'));
console.log('Admin Business: growth queue ordering, history, evidence scope and restricted budget fallback passed.');

// An explicit selected review reason avoids mandatory typing, but wrong
// decisions and money-changing actions retain all existing server gates.
const a0=ads.indexOf('function adminIndependentAdsMarked(group){');
const a1=ads.indexOf('\nfunction adminIndependentAdsProviderScope()',a0);
assert.ok(a0>=0&&a1>a0);
const action=ads.slice(a0,a1);
const events=[];
const row={id:'11111111-2222-4333-8444-555555555555',version:3,status:'submitted'};
let selectedDecision='approve',chosenReason='Criativo revisado e aprovado pelo administrador.';
const ax={
 adminRuntime:{session:{user:{id:'owner'}}},
 adminCurrentRole:()=> 'superadmin',
 adminIndependentAdsBusy:false,
 adminIndependentAdsState:{loadedFor:'owner',rows:[row]},
 document:{
  getElementById:id=>id.startsWith('independent-ads-reason-')?{value:''}:null,
  querySelector:selector=>selector==='input[name="independent-ads-choice-'+row.id+'"]:checked'?
   {value:selectedDecision}:null
 },
 toast:v=>events.push(['toast',v]),
 adminPerform:async(action,args)=>{
  events.push(['write',action,args]);
  return {source:'admin_ads_independent_action_v1_884',
   billingEnabled:false,paymentCreated:false};
 },
 adminIndependentAdsRefresh:async()=>{events.push(['refresh'])}
};
vm.runInNewContext(action+'\nthis.run=adminIndependentAdsAction;',ax);
await ax.run('approve',row.id,3);
assert.equal(events.filter(x=>x[0]==='write').length,1);
assert.equal(events.find(x=>x[0]==='write')[2].reason,chosenReason);
assert.equal(events.find(x=>x[0]==='write')[2].decision,'approve');
events.length=0;selectedDecision='reject';
await ax.run('approve',row.id,3);
assert.equal(events.filter(x=>x[0]==='write').length,0);
assert.match(events.find(x=>x[0]==='toast')[1],/ação marcada mudou/);
assert.match(ads,/HOMOLOGAR/);
assert.match(ads,/DEVOLVER/);
assert.match(ads,/if\(r\?\.source!=='admin_ads_independent_action_v1_884'\|\|/);
console.log('V1.895 PASS: simpler admin grouping, scoped Growth tabs, Ads separation, role checks and one-selection reason with financial protections.');

assert.ok(partners.indexOf('adminMerchantOperationsQueueView')<partners.indexOf('adminMerchantNetworkView'),'operational exceptions precede the network overview');
const customerStart=admin.indexOf('function adminRecentCustomers(d){');
const customerEnd=admin.indexOf('function adminGlobalSearchView(){',customerStart);
const intStart=admin.indexOf('function adminOverviewMetricInt(value){');
const intEnd=admin.indexOf('\n}',intStart)+2;
assert.ok(customerStart>=0&&customerEnd>customerStart&&intStart>=0&&intEnd>intStart);
let customerAllowed=true;
const customerContext=vm.createContext({adminRoleCanSection:s=>s==='customers'&&customerAllowed,esc:s=>String(s).replaceAll('<','&lt;'),adminMoney:n=>'R$ '+(n/100).toFixed(2)});
vm.runInContext(admin.slice(intStart,intEnd)+'\n'+admin.slice(customerStart,customerEnd)+'\nthis.list=adminRecentCustomers;this.view=adminCustomersSection;',customerContext);
const uid='11111111-1111-4111-8111-111111111111';
const a={id:'order-a',customer_id:uid,total_cents:500,public_code:'A',updated_at:'2026-11-29T12:00:00Z'};
const b={id:'order-b',customer_id:uid,total_cents:700,public_code:'B',updated_at:'2026-11-30T12:00:00Z'};
const data={controlOrders:[a,b,a]};
assert.equal(customerContext.list(data)[0].orders,2);
assert.equal(customerContext.list(data)[0].totalCents,1200);
assert.equal(customerContext.list(data)[0].lastOrder,'B');
assert.equal(customerContext.list({controlOrders:[a,{...b,total_cents:null}]})[0].totalCents,null);
assert.equal(customerContext.list({controlOrders:[{...a,customer_id:"unsafe'"}]}).length,0);
assert.match(customerContext.view({}),/Consulta indisponível/);
assert.match(customerContext.view({controlOrders:[]}),/Nenhum cliente identificado nos pedidos carregados/);
assert.match(customerContext.view(data),/não pagamento/);
assert.match(customerContext.view(data),/adminFocusSearch/);
assert.match(customerContext.view(data),/adminOpenEntity\('customer'/);
customerAllowed=false;assert.equal(customerContext.view(data),'');
console.log('Admin Business: customer sample truthfulness, deduplication, unknown amounts, safe identifiers and role scope passed.');


// Independent Ads: a bounded read is not an aggregate, and no response is not zero.
const adsStart=ads.indexOf('function adminIndependentAdsQueue(');
const adsEnd=ads.indexOf('// V1.916',adsStart);
assert.ok(adsStart>=0&&adsEnd>adsStart);
let adsRole='operations';
const adsState={loadedFor:'owner',rows:[],refundCases:[],deliveryEnabled:false,fixedFeeSalesEnabled:false};
const adsContext=vm.createContext({
 adminCurrentRole:()=>adsRole,adminRuntime:{session:{user:{id:'owner'}}},
 adminIndependentAdsState:adsState,adminIndependentAdsProviderPreflight:null,
 adminIndependentAdsPane:'campaigns',adminIndependentAdsBusy:false,
 adminInstitutionalAdsState:{rows:[]},adminInstitutionalAdsPanel:()=>'<p>INSTITUTIONAL</p>',
 esc:s=>String(s).replaceAll('<','&lt;'),adminMoney:n=>String(n)
});
vm.runInContext(ads.slice(adsStart,adsEnd)+'\nthis.queue=adminIndependentAdsQueue;this.view=adminAdsIndependentSection;',adsContext);
const adRows=[{status:'ended',title:'HISTORY'},{status:'active',title:'LIVE'},{status:'submitted',title:'REVIEW'},{status:'paused',title:'PAUSED'},{status:'approved',title:'APPROVED'}];
assert.equal(Array.from(adsContext.queue(adRows,'campaigns'),r=>r.status).join(','),'submitted,active,paused,approved,ended');
assert.equal(adRows[0].status,'ended');
assert.equal(Array.from(adsContext.queue([{status:'closed'},{status:'reviewing'},{status:'submitted'}],'refunds'),r=>r.status).join(','),'submitted,reviewing,closed');
assert.equal(adsContext.queue(null,'campaigns').length,0);
adsState.rows=adRows;
let adsHtml=adsContext.view();
assert.ok(adsHtml.indexOf('REVIEW')<adsHtml.indexOf('LIVE'));
assert.ok(adsHtml.indexOf('LIVE')<adsHtml.indexOf('HISTORY'));
assert.match(adsHtml,/Até 50 registros da consulta/);
assert.doesNotMatch(adsHtml,/Confirmar decisão marcada/);
adsState.loadedFor='another';
adsHtml=adsContext.view();
assert.match(adsHtml,/Não conferida/);
assert.match(adsHtml,/Não conferidas/);
assert.match(adsHtml,/Campanhas consultadas<\/span><strong>—/);
assert.doesNotMatch(adsHtml,/REVIEW/);
adsContext.adminIndependentAdsPane='refunds';
assert.match(adsContext.view(),/Fila de reembolsos indisponível/);
adsState.loadedFor='owner';
adsState.refundCases=null;
assert.match(adsContext.view(),/Fila de reembolsos indisponível/);
adsState.refundCases=[];
assert.match(adsContext.view(),/Nenhum reembolso nos registros consultados/);
adsContext.adminIndependentAdsPane='institutional';
assert.doesNotMatch(adsContext.view(),/INSTITUTIONAL/);
assert.match(adsContext.view(),/REVIEW/);
adsRole='readonly';assert.equal(adsContext.view(),'');
console.log('Admin Business: Ads priority, immutable ordering, read scope, refund availability and role fallback passed.');


// System workspace: health and actual governance precede technical publication.
const sys0=admin.indexOf('  const adminAccessContent=');
const sys1=admin.indexOf('  const sectionMeta=',sys0);
assert.ok(sys0>=0&&sys1>sys0);
const systemSource=admin.slice(sys0,sys1);
const sc=vm.createContext({
 sectionActive:s=>s==='system',currentRole:'superadmin',d:{},platformAdmins:[],
 adminRuntime:{section:'system'},adminReady:()=>true,adminRoleCanSection:k=>k==='system',queueMicrotask:()=>{},
 esc:s=>String(s),adminRoleLabel:s=>s,adminRoleOptions:()=>'<option>Perfil</option>',
 adminSystemHealthView:()=>'<p>HEALTH</p>',adminGovernanceView:()=>'<p>GOVERNANCE</p>',
 adminReleaseHub:()=>'<p>RELEASE</p>',adminLaunchWorklist:()=>'<p>LAUNCH</p>',
 adminPushReliabilityView:()=>'<p>PUSH</p>'
});
const loader0=admin.indexOf('let adminAdvancedViewsLoading=null'),loader1=admin.indexOf('// The protected financial test views',loader0);
assert.ok(loader0>=0&&loader1>loader0);
vm.runInContext(admin.slice(loader0,loader1)+'\nthis.view=()=>{'+systemSource+'return systemContent;}',sc);
let systemHtml=sc.view();
assert.ok(systemHtml.indexOf('HEALTH')<systemHtml.indexOf('GOVERNANCE'));
assert.ok(systemHtml.indexOf('GOVERNANCE')<systemHtml.indexOf('Consulta de administradores indisponível'));
assert.ok(systemHtml.indexOf('Consulta de administradores indisponível')<systemHtml.indexOf('RELEASE'));
assert.doesNotMatch(systemHtml,/adminAddPlatformAdmin/);
sc.d.platformAdmins=[];
systemHtml=sc.view();
assert.match(systemHtml,/Nenhum administrador nos registros consultados/);
assert.match(systemHtml,/<summary>Adicionar administrador<\/summary>/);
sc.currentRole='readonly';assert.doesNotMatch(sc.view(),/adminAddPlatformAdmin/);
sc.currentRole='operations';assert.doesNotMatch(sc.view(),/Administradores da plataforma/);
assert.doesNotMatch(sc.view(),/admin-system-area-access|Acessos administrativos/);
sc.currentRole='readonly';
assert.match(sc.view(),/admin-system-area-access/);
assert.doesNotMatch(sc.view(),/adminAddPlatformAdmin/);
sc.currentRole='superadmin';systemHtml=sc.view();
for(const area of ['health','governance','access','publication','notifications']){
 assert.match(systemHtml,new RegExp('admin-system-area-'+area));
 assert.ok(systemHtml.includes("adminSystemFocusArea('"+area+"')"));
}
assert.match(systemHtml,/aria-label="Acesso rápido às configurações"/);
const healthRenderer=sc.adminSystemHealthView;sc.adminSystemHealthView=undefined;
const loadingHtml=sc.view();assert.match(loadingHtml,/Carregando área administrativa/);
assert.match(loadingHtml,/GOVERNANCE/);assert.match(loadingHtml,/admin-system-area-health/);
assert.match(loadingHtml,/admin-system-area-notifications/);assert.doesNotMatch(loadingHtml,/<p>PUSH<\/p>/);
sc.adminSystemHealthView=healthRenderer;
assert.match(css,/\.admin-page \.admin-system-shortcuts\{display:grid/);
assert.match(css,/\.admin-page \.admin-system-area:focus/);
const focusStart=admin.indexOf('function adminSystemFocusArea(');
const focusEnd=admin.indexOf('function adminSystemHealthView(){',focusStart);
assert.ok(focusStart>=0&&focusEnd>focusStart);
let focusRole='superadmin',focusAllowed=true,focusEvents=[];
const focusContext=vm.createContext({
 adminReady:()=>true,adminRuntime:{section:'system'},
 adminRoleCanSection:()=>focusAllowed,adminCurrentRole:()=>focusRole,
 document:{getElementById:id=>id==='admin-system-area-access'||id==='admin-system-area-health'?{
   focus:opts=>focusEvents.push(['focus',id,opts.preventScroll]),
   scrollIntoView:opts=>focusEvents.push(['scroll',id,opts.block])
 }:null}
});
vm.runInContext(admin.slice(focusStart,focusEnd)+'\nthis.go=adminSystemFocusArea;',focusContext);
focusContext.go('health');
assert.deepEqual(focusEvents,[['focus','admin-system-area-health',true],['scroll','admin-system-area-health','start']]);
focusEvents=[];focusRole='operations';focusContext.go('access');
focusContext.go('invalid');focusContext.go('notifications');
assert.equal(focusEvents.length,0);
focusRole='readonly';focusContext.go('access');
assert.equal(focusEvents.length,2);
focusEvents=[];focusAllowed=false;focusContext.go('health');
assert.equal(focusEvents.length,0);
focusAllowed=true;focusContext.adminRuntime.section='overview';focusContext.go('health');
assert.equal(focusEvents.length,0);
console.log('Admin Business: accessible settings shortcuts, role restrictions, focus and no rerender passed.');
const healthStart=admin.indexOf('function adminSystemHealthView(){');
const healthEnd=admin.indexOf('function adminRoleLabel(',healthStart);
assert.ok(healthStart>=0&&healthEnd>healthStart);
const hc=vm.createContext({
 adminRuntime:{health:{status:'healthy',queues:{openSupport:0,rewardFailures:null,accountingFailures:3,staleMerchantHeartbeat:-1},portals:{probes:[]}}},
 esc:s=>String(s),formatDateTime:s=>String(s),adminPublicationHealthView:()=> '',
 adminBillingProviderName:()=> 'PSP',adminBillingProviderCredentialLabel:()=> 'Credencial',
 adminBillingE2EState:()=>({validated:false})
});
vm.runInContext(admin.slice(healthStart,healthEnd)+'\nthis.view=adminSystemHealthView;',hc);
const healthHtml=hc.view();
assert.match(healthHtml,/Suporte aberto<\/span><strong>0/);
assert.match(healthHtml,/Falhas de benefícios<\/span><strong>—/);
assert.match(healthHtml,/Falhas contábeis<\/span><strong>3/);
assert.match(healthHtml,/Sinal de atividade vencido<\/span><strong>—/);
assert.match(healthHtml,/Preço vencido<\/span><strong>—/);
console.log('Admin Business: system hierarchy, missing access inventory, role controls and truthful health counts passed.');
