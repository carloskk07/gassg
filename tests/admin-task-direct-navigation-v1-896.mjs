import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const admin=fs.readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../css/components.css',import.meta.url),'utf8');
assert.doesNotThrow(()=>new vm.Script(admin,{filename:'admin.js'}));
assert.match(css,/admin-task-navigator/);
assert.match(admin,/\$\{adminTaskNavView\(\)\}/);
assert.match(admin,/let adminBusinessNavOpenGroup='';/);
assert.match(admin,/adminBusinessNavOpenGroup=adminBusinessGroupForSection\(next\)/);
assert.match(css,/\.admin-business-group-panel\[hidden\]/);
const navStart=admin.indexOf('const ADMIN_BUSINESS_NAV_GROUPS=');
const navEnd=admin.indexOf('function adminAdsSetWorkspaceTab(',navStart);
assert.ok(navStart>=0&&navEnd>navStart);
const model={adminRuntime:{section:'overview'},esc:s=>String(s).replaceAll('&','&amp;'),document:{querySelector:()=>null}};
vm.createContext(model);
vm.runInContext("let adminBusinessNavOpenGroup='';\n"+admin.slice(navStart,navEnd)+
 "\nthis.groups=ADMIN_BUSINESS_NAV_GROUPS;this.group=adminBusinessGroupForSection;this.toggle=adminBusinessNavToggle;this.view=adminBusinessNavGroupView;this.open=()=>adminBusinessNavOpenGroup;",model);
const sections=Object.values(model.groups).flat();
assert.equal(Object.keys(model.groups).length,7);
assert.equal(new Set(sections).size,17);
assert.equal(sections.length,17,'each canonical section has exactly one home');
for(const section of sections)assert.ok(model.groups[model.group(section)].includes(section));
assert.equal(model.view('people','Pessoas e empresas',['','']),'','hide groups with no authorized actions');
model.adminRuntime.section='partners';
assert.match(model.view('people','Pessoas e empresas',['<button>Revendas</button>']),/aria-expanded="true"/);
assert.match(model.view('growth','Crescimento',['<button>Campanhas</button>']),/aria-expanded="false"/);
assert.match(model.view('growth','Crescimento',['<button><span class="admin-nav-badge">2</span>Campanhas</button>']),/aria-label="Há itens que exigem atenção"/);
assert.doesNotMatch(model.view('growth','Crescimento',['<button>Campanhas</button>']),/admin-business-attention/);
assert.match(admin,/if\(adminBusinessNavLastSection!==adminRuntime\.section\)\{/);
assert.match(admin,/adminBusinessNavLastSection=adminRuntime\.section/);
assert.match(css,/\.admin-business-attention\{/);

const panels={},triggers={};
for(const key of ['people','growth']){
 panels[key]={hidden:key!=='people'};
 const attrs={'data-admin-group-toggle':key,'aria-expanded':String(key==='people')};
 triggers[key]={getAttribute:name=>attrs[name],setAttribute:(name,value)=>attrs[name]=value};
}
model.document.querySelector=()=>({
 querySelector:s=>Object.keys(triggers).map(k=>s==='[data-admin-group-toggle="'+k+'"]'?triggers[k]:s==='[data-admin-group-panel="'+k+'"]'?panels[k]:null).find(Boolean),
 querySelectorAll:()=>Object.values(triggers)
});
model.toggle('growth');
assert.equal(model.open(),'growth');
assert.equal(panels.people.hidden,true);
assert.equal(panels.growth.hidden,false);
assert.equal(triggers.growth.getAttribute('aria-expanded'),'true');
model.toggle('growth');assert.equal(model.open(),'closed');
assert.equal(panels.growth.hidden,true);
model.toggle('settings');assert.equal(model.open(),'closed','absent groups must not open');


const start=admin.indexOf('// This selector navigates only to known read/workspaces.');
const end=admin.indexOf('function adminQuickGo(',start);
assert.ok(start>=0&&end>start,'task navigator must remain explicit and audited');
const taskSource=admin.slice(start,end);
const ctx={
 role:'superadmin',allowed:new Set(['orders','partners','ads','growth','finance','alerts','customers','catalog','system']),
 chosen:'',called:[],adminPartnersWorkspaceTab:'queue',
 adminAdsWorkspaceTab:'campaigns',adminGrowthWorkspaceTab:'acquisition',
 adminRuntime:{section:'overview',financeWorkspace:'summary'},
 adminSectionMeta:s=>({title:s}),
 adminReady:()=>true,
 adminCurrentRole(){return ctx.role},
 adminRoleCanSection(s){return ctx.allowed.has(s)},
 document:{getElementById(){return {value:ctx.chosen}}},
 adminSetSection(s){ctx.called.push(s)},
 esc:s=>String(s).replaceAll('&','&amp;')
};
vm.createContext(ctx);
vm.runInContext(taskSource+'\nthis.choices=adminTaskNavChoices;this.open=adminSelectTaskFromUi;this.view=adminTaskNavView;',ctx);
assert.match(ctx.view(),/Ir direto para uma tarefa/);
assert.match(ctx.view(),/Publicidade — revisar campanhas/);
assert.match(ctx.view(),/Publicidade — configuração de vendas/);
assert.match(ctx.view(),/Publicidade — reembolsos/);
ctx.chosen='partners-verification';ctx.open();
assert.equal(ctx.adminPartnersWorkspaceTab,'verification');
assert.equal(ctx.called.at(-1),'partners');
ctx.chosen='ads-diagnostics';ctx.open();
assert.equal(ctx.adminAdsWorkspaceTab,'diagnostics');
assert.equal(ctx.called.at(-1),'ads');
ctx.chosen='growth-benefits';ctx.open();
assert.equal(ctx.adminGrowthWorkspaceTab,'benefits');
assert.equal(ctx.called.at(-1),'growth');
ctx.chosen='finance-billing';ctx.open();
assert.equal(ctx.adminRuntime.financeWorkspace,'billing');
assert.equal(ctx.called.at(-1),'finance');
const n=ctx.called.length;
ctx.chosen='not-a-task';ctx.open();assert.equal(ctx.called.length,n);
ctx.role='operations';
assert.ok(!ctx.choices().some(x=>x.id==='growth-budget'),'investment only for superadmin');
ctx.chosen='growth-budget';ctx.open();assert.equal(ctx.called.length,n);
ctx.role='support';ctx.allowed=new Set(['orders','customers','alerts']);
assert.ok(!ctx.choices().some(x=>x.section==='finance'||x.section==='partners'));
assert.doesNotMatch(ctx.view(),/Publicidade — campanhas/);
ctx.chosen='ads-campaigns';ctx.open();assert.equal(ctx.called.length,n);

// Each canonical section must have an authorized shortcut; no role grants are added.
const rolesStart=admin.indexOf('const ADMIN_SECTION_ROLES=');
const rolesEnd=admin.indexOf('function adminFirstSectionForRole(',rolesStart);
assert.ok(rolesStart>=0&&rolesEnd>rolesStart);
let parityRole='superadmin',parityReady=true,opened=[];
const parity={
 adminRuntime:{section:'overview',financeWorkspace:'summary',taskLinkConsumed:false},
 adminOrdersWorkspaceTab:'orders',adminPartnersWorkspaceTab:'queue',
 adminGrowthWorkspaceTab:'acquisition',adminAdsWorkspaceTab:'campaigns',adminIndependentAdsPane:'campaigns',
 adminCurrentRole:()=>parityRole,adminReady:()=>parityReady,
 adminSectionMeta:s=>({title:s}),esc:s=>String(s).replaceAll('&','&amp;'),
 adminSetSection:s=>{opened.push(s);parity.adminRuntime.section=s},
 URL,location:{href:'https://admin.example.test/?admin=1#admin'},
 history:{state:null,replaceState(_state,_title,href){parity.location.href=href}}
};
vm.createContext(parity);
vm.runInContext(admin.slice(rolesStart,rolesEnd)+'\n'+taskSource+
 '\nthis.roles=ADMIN_SECTION_ROLES;this.choices=adminTaskNavChoices;this.open=adminOpenTask;this.current=adminCurrentTaskFromState;this.consume=adminConsumeTaskLink;this.view=adminTaskNavView;',parity);
const added=['overview','incidents','enablement','prospects','discovery','activations','audit'];
for(const role of ['superadmin','readonly','operations','finance','support','compliance','anonymous']){
 parityRole=role;
 const choices=Array.from(parity.choices());
 assert.equal(new Set(choices.map(t=>t.id)).size,choices.length,'unique task ids');
 assert.deepEqual([...new Set(choices.map(t=>t.section))].sort(),
  Object.entries(parity.roles).filter(([,roles])=>roles.has(role)).map(([section])=>section).sort(),
  'authorized section parity for '+role);
 for(const id of added){
  const allowed=parity.roles[id].has(role);
  const before=opened.length;
  assert.equal(parity.open(id),allowed,'role-specific navigation '+role+' '+id);
  assert.equal(opened.length,before+(allowed?1:0));
  if(allowed)assert.equal(parity.current(),id,'current task reflects actual section');
 }
}
parityRole='superadmin';
assert.equal(parity.choices().length,34);
const financeStart=admin.indexOf('const ADMIN_FINANCE_WORKSPACES=');
const financeEnd=admin.indexOf('/* Finance Lab:',financeStart);
assert.ok(financeStart>=0&&financeEnd>financeStart);
vm.runInContext(admin.slice(financeStart,financeEnd)+'\nthis.financeAreas=ADMIN_FINANCE_WORKSPACES;',parity);
for(const role of ['superadmin','finance']){
 parityRole=role;
 const allowedFinance=parity.choices().filter(t=>t.section==='finance').map(t=>t.tab);
 assert.equal(Array.from(allowedFinance).sort().join(','),Array.from(parity.financeAreas)
  .map(x=>x.id).filter(id=>role==='superadmin'||!['lab','homologation','operator'].includes(id)).sort().join(','));
 for(const [task,tab] of [['finance-expenses','expenses'],['finance-policy','policy'],['finance-operator','operator'],['finance-lab','lab']]){
  const permitted=role==='superadmin'||!['operator','lab'].includes(tab);
  const before=opened.length;
  assert.equal(parity.open(task),permitted);
  assert.equal(opened.length,before+(permitted?1:0));
  if(permitted){assert.equal(parity.adminRuntime.financeWorkspace,tab);assert.equal(parity.current(),task);}
 }
}
let creditLoads=0;
for(const role of ['superadmin','operations','compliance','finance','readonly','support','anonymous']){
 parityRole=role;
 const allowed=parity.roles.ads.has(role);
 const before=opened.length;
 // A cold lazy module may not exist yet.
 delete parity.adminCreditAdsLoad;
 assert.equal(parity.open('ads-credit'),allowed);
 if(allowed)assert.equal(parity.current(),'ads-credit');
 parity.adminCreditAdsLoad=()=>{creditLoads++};
 const reads=creditLoads;
 assert.equal(parity.open('ads-credit'),allowed);
 assert.equal(creditLoads,reads+(allowed?1:0));
 assert.equal(parity.open('ads-institutional'),role==='superadmin');
 if(role==='superadmin')assert.equal(parity.current(),'ads-institutional');
 assert.equal(opened.length,before+(allowed?2:0)+(role==='superadmin'?1:0));
}
parityRole='superadmin';
for(const id of added){
 parity.adminRuntime.taskLinkConsumed=false;
 parity.location.href='https://admin.example.test/?admin=1&adminTask='+id+'#admin';
 assert.equal(parity.consume(),true,'authorized deep link '+id);
 assert.equal(parity.adminRuntime.section,id);
 assert.equal(parity.location.href,'https://admin.example.test/?admin=1#admin');
 assert.equal(parity.consume(),false,'links consumed only once');
}
parityRole='readonly';
parity.adminRuntime.taskLinkConsumed=false;
parity.location.href='https://admin.example.test/?admin=1&adminTask=discovery#admin';
const blockedBefore=opened.length;
assert.equal(parity.consume(),false,'unauthorized moderation link rejected');
assert.equal(opened.length,blockedBefore);
parityReady=false;
assert.equal(parity.open('overview'),false,'unready session cannot navigate');
console.log('Admin task parity: all 17 sections, 34 shortcuts, real RBAC, deep links and denied session checks.');

const tabStart=admin.indexOf('function adminPartnersSetWorkspaceTab(');
const tabEnd=admin.indexOf('// This selector navigates only',tabStart);
assert.ok(tabStart>=0&&tabEnd>tabStart);
const tabs={ready:true,section:'partners',tab:'queue',role:true,renders:0,
 adminReady:()=>tabs.ready,
 adminRuntime:{section:'partners'},
 adminRoleCanSection(){return tabs.role},
 render(){tabs.renders++},
 adminPartnersWorkspaceTab:'queue'};
vm.createContext(tabs);
vm.runInContext(admin.slice(tabStart,tabEnd)+'\nthis.change=adminPartnersSetWorkspaceTab;',tabs);
tabs.change('verification');
assert.equal(tabs.adminPartnersWorkspaceTab,'verification');
tabs.change('billing');
assert.equal(tabs.adminPartnersWorkspaceTab,'verification','unknown tab must not be opened');
tabs.role=false;tabs.change('queue');
assert.equal(tabs.adminPartnersWorkspaceTab,'verification','unauthorized role must not switch tabs');

const p0=admin.indexOf('const partnerTab=');
const p1=admin.indexOf('const catalogContent=',p0);
assert.ok(p0>=0&&p1>p0);
const partnerRender=admin.slice(p0,p1);
function rendered(tab){
 const calls=[],cx={
   adminPartnersWorkspaceTab:tab,sectionActive:()=>true,
   adminMerchantNetworkView(){calls.push('network');return 'NETWORK'},
   adminMerchantOperationsQueueView(){calls.push('queue');return 'QUEUE'},
   adminPublicRequestsSection(){calls.push('requests');return 'REQUESTS'},
   adminPilotPartnerCard(){calls.push('pilot');return 'PILOT'},
   adminApplicationCard(){calls.push('application');return 'APPLICATION'},
   adminMerchantCard(){calls.push('validation');return 'VALIDATION'},
   adminVerificationMerchantView(){calls.push('validation');return 'VALIDATION'},
   pilotPartners:[{id:'p1'}],
   d:{pilotPartners:[{id:'p1'}],applications:[{id:'a1'}],merchants:[{id:'m1'}]}
 };
 vm.createContext(cx);
 const loaderStart=admin.indexOf('let adminAdvancedViewsLoading=null');
 const loaderEnd=admin.indexOf('// The protected financial test views',loaderStart);
 const applicationsStart=admin.indexOf('function adminPartnerApplicationsView(');
 const applicationsEnd=admin.indexOf('function adminVerificationMerchantView(',applicationsStart);
 Object.assign(cx,{adminRuntime:{section:'partners'},adminReady:()=>true,adminRoleCanSection:()=>true,adminCurrentRole:()=> 'superadmin',
   adminIncidentCenter:()=>'',adminAuditView:()=>'',adminProductRegistrySection:()=>'',adminDiscoveryView:()=>'',adminOperationalAlertsView:()=>''});
 vm.runInContext(admin.slice(loaderStart,loaderEnd)+admin.slice(applicationsStart,applicationsEnd),cx);
 vm.runInContext(partnerRender+'\nthis.html=partnersContent;',cx);
 return {html:cx.html,calls};
}
const queue=rendered('queue');
assert.match(queue.html,/Fila e situação/);
assert.deepEqual(queue.calls,['queue','network','requests']);
const applications=rendered('applications');
assert.deepEqual(applications.calls,['pilot','application']);
assert.doesNotMatch(applications.html,/VALIDATION/);
const verification=rendered('verification');
assert.deepEqual(verification.calls,['validation']);
assert.doesNotMatch(verification.html,/APPLICATION/);
assert.match(verification.html,/adminPartnersSetWorkspaceTab\('verification'\)/);

// Every deep link that previously targeted a merchant/application card must
// select the right workspace before render; no approval is inferred from this.
const focus=admin.slice(admin.indexOf('function adminFocusMerchantOperationsRecord('),
  admin.indexOf('function adminPilotApplicationReview(',admin.indexOf('function adminFocusMerchantOperationsRecord(')));
assert.match(focus,/adminPartnersWorkspaceTab=type==='merchant'\?'verification':'applications'/);
const network=admin.slice(admin.indexOf('function adminOpenMerchantNetworkRecord('),
  admin.indexOf('function adminMerchantMissingProfileNotice(',admin.indexOf('function adminOpenMerchantNetworkRecord(')));
assert.match(network,/adminPartnersWorkspaceTab='verification'/);
const controls=admin.slice(admin.indexOf('function adminMerchantReturnToControls('),
  admin.indexOf('function adminCloseDetail(',admin.indexOf('function adminMerchantReturnToControls(')));
assert.match(controls,/adminPartnersWorkspaceTab='verification'/);
assert.match(admin,/adminPanel\('partners',partnersContent\)/);
console.log('V1.896 PASS: task shortcuts are role-scoped, partner tabs render separately, deep links preserve destinations and business navigation remains scoped, contextual and collapsible.');
