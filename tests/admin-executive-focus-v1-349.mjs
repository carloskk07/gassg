import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const admin=read('js/admin.js'),css=read('css/components.css');
const audit=read('.github/workflows/audit.yml');
new vm.Script(admin,{filename:'js/admin.js'});
const cut=name=>{
  const i=admin.indexOf('function '+name+'(');
  const end=admin.indexOf('\n}',i);
  assert.ok(i>=0&&end>i,'function not found: '+name);
  return admin.slice(i,end+2);
};
const grants={
 superadmin:['overview','orders','partners','finance','incidents','system','alerts','enablement'],
 operations:['overview','orders','partners','incidents','system','alerts','enablement'],
 finance:['overview','orders','finance','incidents','alerts'],
 support:['overview','orders','incidents','alerts'],
 compliance:['overview','partners','incidents','alerts','enablement'],
 readonly:['overview','incidents','system','alerts','enablement']
};
const can=(section,role)=>grants[role]?.includes(section)===true;
const ctx=vm.createContext({
 adminRoleCanSection:can,
 adminOrderIsLate:()=>false,
 adminLaunchWorklistModel:(_readiness,merchants)=>_readiness.testFinal?{serverVerified:true,next:null,finalReview:{title:'Revisar decisão administrativa',detail:'Conferir autorização protegida'}}:({serverVerified:true,next:_readiness.testUnknown===true?{title:'Conferir evidência',section:'partners',ready:null}:merchants?.some(m=>m.status==='pending')?{title:'Verificar primeira revenda',section:'partners',task:'partners-verification'}:{title:'Confirmar recebimento',section:'enablement'}}),
 adminRelativeTime:()=> 'há 2 min',
 esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
 Date,Number,Array,String
});
vm.runInContext(cut('adminExecutiveNextDecision')+'\n'+cut('adminExecutiveNextDecisionView')+
 '\nthis.next=adminExecutiveNextDecision;this.view=adminExecutiveNextDecisionView;',ctx);
const date=Date.UTC(2026,9,16,12,0,0);
const fresh=new Date(date-2*60*1000).toISOString();
const data={
 launchReadiness:{commerceEnabled:true,securityBlockers:[],operationMode:'LIVE'},
 incidents:[],controlOrders:[],supportCases:[],applications:[],
 merchantBilling:{},rewardFailures:[],accountingFailures:[]
};
const choose=(patch,role='superadmin',sync=fresh)=>
 ctx.next({...data,...patch},role,date,sync);
assert.equal(choose({},'superadmin',null).tone,'stale','no sync cannot assert clean state');
assert.equal(choose({},'superadmin',new Date(date-16*60*1000).toISOString()).kind,'refresh');
assert.equal(choose({},'superadmin',new Date(date+2*60*1000).toISOString()).kind,'refresh');
assert.equal(choose({launchReadiness:{commerceEnabled:false,securityBlockers:['blocked']}}).section,'system');
assert.equal(choose({launchReadiness:{commerceEnabled:false,securityBlockers:['blocked']}},'finance').section,'alerts',
 'role without system access must not receive a system control link');
const incident={incidents:[{status:'open'}]};
assert.equal(choose(incident).section,'incidents');
assert.equal(choose({incidents:[{status:'resolved'}]}).tone,'calm');
const risky={controlOrders:[{status:'AT_RISK'}]};
assert.equal(choose(risky).section,'orders');
assert.equal(choose(risky,'compliance').section,'alerts');
const financial={merchantBilling:{paymentEvents:[{status:'review_required'}]}};
assert.equal(choose(financial,'finance').section,'finance');
assert.equal(choose(financial,'support').section,'alerts');
assert.equal(choose({supportCases:[{status:'in_review'}]},'support').section,'orders');
assert.equal(choose({applications:[{status:'pending'}]},'compliance').section,'partners');
const launch={launchReadiness:{commerceEnabled:false,securityBlockers:[],operationMode:'PRELAUNCH'}};
assert.equal(choose(launch,'operations').section,'enablement');
assert.equal(choose(launch,'support').section,'alerts');
const unknownLaunch={launchReadiness:{...launch.launchReadiness,testUnknown:true}};
for(const role of ['superadmin','operations','readonly']){
 assert.equal(choose(unknownLaunch,role).kind,'refresh');
 assert.match(ctx.view({...data,...unknownLaunch},role,date,fresh),/Confirme os requisitos comerciais/);
}
assert.equal(choose({...unknownLaunch,...incident},'operations').section,'incidents');
assert.equal(choose(unknownLaunch,'support').section,'alerts');

for(const readiness of [null,{}, {commerceEnabled:false}, {commerceEnabled:false,securityBlockers:null}, {securityBlockers:[]}, {commerceEnabled:'false',securityBlockers:[]}]){
 for(const role of ['superadmin','operations','readonly']){
  const patch={launchReadiness:readiness,merchants:[{status:'pending'}]};
  assert.equal(choose(patch,role).kind,'refresh');
  const incomplete=ctx.view({...data,...patch},role,date,fresh);
  assert.match(incomplete,/Confirme a prontidão operacional/);
  assert.match(incomplete,/adminRefresh\(\)/);
  assert.doesNotMatch(incomplete,/adminOpenTask\('partners-verification'\)|Acompanhe a operação/);
 }
 assert.equal(choose({launchReadiness:readiness,...incident},'operations').section,'incidents');
 assert.equal(choose({launchReadiness:readiness,...risky},'operations').section,'orders');
 assert.equal(choose({launchReadiness:readiness,...financial},'finance').section,'finance');
 assert.equal(choose({launchReadiness:readiness},'support').section,'alerts');
}
// Known actionable priorities must survive partial evidence; inaccessible queues
// must not disclose their contents or block a role's ordinary navigation.
for(const missing of [undefined,null,{},[null],[{}],[{status:''}]]){
 for(const key of ['incidents','controlOrders','supportCases','applications']){
  const patch={[key]:missing};
  assert.equal(choose(patch).kind,'refresh');
  assert.match(ctx.view({...data,...patch},'superadmin',date,fresh),/Confirme as filas operacionais/);
  assert.equal(choose({...launch,...patch},'operations').kind,'refresh');
 }
 assert.equal(choose({applications:missing},'support').tone,'calm');
 assert.equal(choose({controlOrders:missing},'readonly').tone,'calm');
}
assert.equal(choose({incidents:[null,{status:'open'}],controlOrders:null}).section,'incidents');
assert.equal(choose({incidents:null,controlOrders:[null,{status:'AT_RISK'}]}).section,'orders');
assert.equal(choose({incidents:null,...financial},'finance').section,'finance');
assert.equal(choose({applications:null,supportCases:[{status:'open'}]},'support').section,'orders');
assert.equal(choose({incidents:[{status:'resolved'}],controlOrders:[],supportCases:[],applications:[]}).tone,'calm');
assert.doesNotMatch(ctx.view({...data,incidents:null},'readonly',date,fresh),/adminSetOperationMode|adminOpenTask/);
const finalLaunch={launchReadiness:{...launch.launchReadiness,testFinal:true}};
for(const role of ['superadmin','operations','readonly']){
 assert.equal(choose(finalLaunch,role).section,'system');
 assert.match(ctx.view({...data,...finalLaunch},role,date,fresh),/Revisar decisão administrativa/);
 assert.match(ctx.view({...data,...finalLaunch},role,date,fresh),/adminSetSection\('system'\)/);
 assert.equal(choose({launchReadiness:{...launch.launchReadiness,operationMode:'INVALID'}},role).kind,'refresh');
}
assert.equal(choose(finalLaunch,'support').section,'alerts');
assert.equal(choose({...finalLaunch,...incident},'operations').section,'incidents');
const firstMerchant={...launch,merchants:[{status:'pending'}]};
assert.equal(choose(firstMerchant,'superadmin').task,'partners-verification');
assert.equal(choose(firstMerchant,'operations').task,'partners-verification');
assert.equal(choose(firstMerchant,'readonly').section,'alerts');
assert.match(ctx.view({...data,...firstMerchant},'superadmin',date,fresh),/adminOpenTask\('partners-verification'\)/);
assert.doesNotMatch(ctx.view({...data,...firstMerchant},'readonly',date,fresh),/adminOpenTask\('partners-verification'\)/);
assert.match(ctx.view({...data,...launch},'operations',date,fresh),/adminSetSection\('enablement'\)/);
const mixed={...financial,incidents:[{status:'open'}],controlOrders:[{status:'AT_RISK'}]};
assert.equal(choose(mixed,'superadmin').section,'incidents');
assert.equal(choose({...financial,controlOrders:[{status:'AT_RISK'}]},'finance').section,'orders');
const html=ctx.view({...data,applications:[{status:'pending'}]},'compliance',date,fresh);
assert.match(html,/admin-executive-focus/);
assert.match(html,/adminOpenTask\('partners-applications'\)/);
assert.equal(choose(risky).task,'orders');
assert.equal(choose(financial,'finance').task,'finance-summary');
assert.equal(choose({supportCases:[{status:'in_review'}]},'support').task,'support');
assert.match(ctx.view({...data,...risky},'superadmin',date,fresh),/adminOpenTask\('orders'\)/);
assert.match(ctx.view({...data,...financial},'finance',date,fresh),/adminOpenTask\('finance-summary'\)/);
assert.match(ctx.view({...data,supportCases:[{status:'open'}]},'support',date,fresh),/adminOpenTask\('support'\)/);
assert.doesNotMatch(ctx.view({...data,applications:[{status:'pending'}]},'support',date,fresh),/adminOpenTask\('partners-applications'\)/);
assert.doesNotMatch(html,/adminRefresh\(\)/);
assert.match(html,/Dados: há 2 min/);
const stale=ctx.view(data,'readonly',date,null);
assert.match(stale,/adminRefresh\(\)/);
assert.doesNotMatch(stale,/adminSetSection|adminOpenTask/);
assert.equal(ctx.view(data,'blocked-role',date,fresh),'');
const critical=ctx.view({...data,incidents:[{status:'open'}]},'superadmin',date,fresh);
assert.match(critical,/admin-executive-focus--critical/);
assert.doesNotMatch(critical,/adminPerform|adminSetOperationMode|adminGovernanceChangeCityCommerce/);
const panel=admin.slice(admin.indexOf('function adminPage(){'),
 admin.indexOf('\nfunction adminFilterRegistry(',admin.indexOf('function adminPage(){')));
assert.ok(panel.indexOf('adminExecutiveNextDecisionView(d,currentRole')<panel.indexOf('adminAttentionCenter(d)'));
assert.ok(panel.indexOf('adminAttentionCenter(d)')<panel.indexOf('adminReleaseHub(d)'));
assert.ok(panel.includes('tabindex="-1" id="admin-current-section-title"'));
const center=cut('adminAttentionCenter');
assert.match(center,/adminRoleCanSection\(target\)/);
const itemsCtx=vm.createContext({
 adminAttentionItems:()=>[
  {section:'finance',severity:'critical',title:'Finance',detail:'Private'},
  {section:'partners',severity:'medium',title:'Partners',detail:'Review'},
  {type:'order',id:'id',severity:'medium',title:'Order',detail:'Review'}
 ],
 adminRoleCanSection:section=>can(section,'compliance'),
 esc:x=>String(x),
 adminSeverityLabel:s=>s
});
vm.runInContext(center+'\nthis.center=adminAttentionCenter;',itemsCtx);
const filtered=itemsCtx.center({});
assert.match(filtered,/Partners/);
assert.doesNotMatch(filtered,/Finance|Order|Private/);
assert.match(filtered,/Nenhuma prioridade identificada|admin-attention-item/);
const priorityCtx=vm.createContext({
 adminAttentionItems:()=>[
  {section:'finance',severity:'high',title:'Billing',detail:'Review'},
  {section:'orders',task:'support',severity:'medium',title:'Support',detail:'Review'},
  {section:'partners',task:'partners-applications',severity:'medium',title:'Applications',detail:'Review'},
  {type:'order',id:'order-id',severity:'critical',title:'Order',detail:'Review'},
  {type:'merchant',id:'merchant-id',severity:'high',title:'Merchant',detail:'Review'},
  {section:'overview',severity:'medium',title:'Readiness',detail:'Review'}
 ],
 adminRoleCanSection:section=>can(section,'superadmin'),
 esc:x=>String(x),
 adminSeverityLabel:x=>x
});
vm.runInContext(center+'\nthis.center=adminAttentionCenter;',priorityCtx);
const priority=priorityCtx.center({});
for(const task of ['finance-summary','support','partners-applications'])
 assert.ok(priority.includes("adminOpenTask('"+task+"')"),'exact priority route: '+task);
assert.ok(priority.includes("adminOpenEntity('order','order-id')"));
assert.ok(priority.includes("adminOpenEntity('merchant','merchant-id')"));
assert.ok(priority.includes("adminSetSection('overview')"));
priorityCtx.adminRoleCanSection=section=>can(section,'support');
const supportPriority=priorityCtx.center({});
assert.ok(supportPriority.includes("adminOpenTask('support')"));
assert.ok(!supportPriority.includes("adminOpenTask('finance-summary')"));
assert.ok(!supportPriority.includes("adminOpenTask('partners-applications')"));
assert.ok(!supportPriority.includes("adminOpenEntity('merchant'"));
const priorityItems=cut('adminAttentionItems');
assert.ok(priorityItems.includes("{section:'orders',task:'support'}"));
assert.ok(priorityItems.includes("{section:'partners',task:'partners-applications'}"));

const adminNav=cut('adminSetSection');
assert.match(adminNav,/getElementById\('admin-current-section-title'\)\?\.focus/);
for(const token of ['.admin-executive-focus','.admin-executive-focus--stale',
 '.admin-executive-focus-action:focus-visible','@media(max-width:720px)'])
 assert.ok(css.includes(token),'missing mobile accessible decision style: '+token);
assert.ok(audit.includes('node tests/admin-executive-focus-v1-349.mjs'),
 'CI must execute executive priority regression');
console.log('TAMÃO V1.349 PASS — priority, stale evidence, role isolation, keyboard and navigation.');

const metricCtx=vm.createContext({adminMoney:n=>'R$ '+(n/100).toFixed(2)});
vm.runInContext(['adminOverviewMetricInt','adminOverviewMetricCount','adminOverviewMetricMoney','adminOverviewMetricRate'].map(cut).join('\n')+
 '\nthis.count=adminOverviewMetricCount;this.money=adminOverviewMetricMoney;this.rate=adminOverviewMetricRate;',metricCtx);
for(const invalid of [null,undefined,'',false,true,-1,1.2,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'unknown']){
 assert.equal(metricCtx.count(invalid),'—');
 assert.equal(metricCtx.money(invalid),'—');
}
assert.equal(metricCtx.count(0),'0');
assert.equal(metricCtx.money(0),'R$ 0.00');
assert.equal(metricCtx.money('1200'),'R$ 12.00');
for(const invalid of [null,undefined,'',false,-0.1,1.1,NaN,Infinity,'invalid'])assert.equal(metricCtx.rate(invalid),'—');
assert.equal(metricCtx.rate(0),'0%');
assert.equal(metricCtx.rate('0.75'),'75%');
assert.equal(metricCtx.rate(1),'100%');
const overview=panel.slice(panel.indexOf('const overviewContent='),panel.indexOf('const ordersContent='));
assert.ok(overview.indexOf('adminAttentionCenter(d)')<overview.indexOf('Resultados do negócio'));
assert.ok(overview.indexOf('Resultados do negócio')<overview.indexOf('Atalhos de trabalho'));
assert.ok(overview.includes('adminOverviewMetricMoney(metrics.gmvCents30d)'));
assert.ok(overview.includes('adminOverviewMetricMoney(metrics.platformFeeGeneratedCents30d)'));
assert.ok(overview.includes('não são recebimentos'));
assert.ok(overview.includes("Array.isArray(d.controlOrders)&&adminRoleCanSection('orders')"));
assert.ok(overview.includes("Array.isArray(d.merchants)&&adminRoleCanSection('partners')"));
assert.ok(overview.includes("Array.isArray(d.incidents)&&adminRoleCanSection('incidents')"));
assert.ok(overview.includes('adminLaunchWorklist(d)')&&overview.includes('adminGovernanceView()'));
console.log('Admin Business: executive evidence, missing values, true zero, role context and priority ordering passed.');


 // Limit the rendered list only after role filtering; exercise the real producer.
const scopedCtx=vm.createContext({
 adminRoleCanSection:section=>can(section,'compliance'),
 adminOrderIsLate:()=>false,
 adminOrderStatusLabel:x=>x,
 adminInterruptedSalePaymentRows:()=>[],
 adminSeverityLabel:x=>x,
 esc:x=>String(x)
});
vm.runInContext(cut('adminAttentionItems')+'\n'+center+'\nthis.items=adminAttentionItems;this.center=adminAttentionCenter;',scopedCtx);
const oldApplication={status:'pending',created_at:'2020-01-01T00:00:00Z',company_name:'Authorized partner'};
const crowded={controlOrders:Array.from({length:25},(_,i)=>({status:'AT_RISK',id:'hidden-order-'+i})),applications:[oldApplication]};
assert.equal(scopedCtx.items(crowded).length,26);
const scoped=scopedCtx.center(crowded);
assert.match(scoped,/Authorized partner/);
assert.doesNotMatch(scoped,/hidden-order|Nenhuma prioridade identificada/);
assert.equal((scoped.match(/class="admin-attention-item /g)||[]).length,1);
assert.doesNotMatch(scoped,/Exibindo 1 de 26/);
const manyPartners={...crowded,applications:Array.from({length:25},(_,i)=>({...oldApplication,company_name:'Partner '+i}))};
const limited=scopedCtx.center(manyPartners);
assert.equal((limited.match(/class="admin-attention-item /g)||[]).length,20);
assert.match(limited,/Exibindo 20 de 25 sinais/);
assert.match(limited,/<b>25<\/b> médio/);
assert.doesNotMatch(limited,/hidden-order|Exibindo 20 de 50/);
console.log('Admin Business: priority scope before display limit and transparent counts passed.');


// Real priority producer: malformed collections must not crash the overview.
const robustCtx=vm.createContext({
 adminRoleCanSection:section=>can(section,'superadmin'),
 adminOrderIsLate:()=>false,
 adminOrderStatusLabel:x=>x,
 adminSecurityBlockerLabel:x=>x,
 adminInterruptedSalePaymentRows:()=>[],
 adminSeverityLabel:x=>x,
 esc:x=>String(x)
});
vm.runInContext(cut('adminAttentionItems')+'\n'+center+'\nthis.items=adminAttentionItems;this.center=adminAttentionCenter;',robustCtx);
const verifiedQueues={controlOrders:[],supportCases:[],merchants:[],applications:[],
 launchReadiness:{securityBlockers:[],warningDetails:[]}};
assert.match(robustCtx.center(verifiedQueues),/Nenhuma prioridade identificada/);
for(const malformed of [null,undefined,{},'bad',[null],[{}]]){
 for(const key of ['controlOrders','supportCases','merchants','applications']){
  const payload={...verifiedQueues,[key]:malformed};
  assert.match(robustCtx.center(payload),/Cobertura parcial/);
  assert.match(robustCtx.center(payload),/Não é possível confirmar a ausência de prioridades/);
  assert.doesNotMatch(robustCtx.center(payload),/Nenhuma prioridade identificada/);
 }
}
const partialKnown={...verifiedQueues,merchants:null,controlOrders:[null,{id:'known-risk',status:'AT_RISK'}],
 merchantBilling:{refunds:{},paymentRequests:[null],paymentEvents:42},finance:{receivables:42},
 rewardFailures:[null],accountingFailures:{},merchantPayments:{attempts:42}};
assert.match(robustCtx.center(partialKnown),/Cobertura parcial/);
assert.match(robustCtx.center(partialKnown),/known-risk/);
assert.equal(robustCtx.items(partialKnown).length,1);
robustCtx.adminRoleCanSection=section=>can(section,'readonly');
assert.doesNotMatch(robustCtx.center({...verifiedQueues,controlOrders:null,merchants:null}),/Cobertura parcial/);
assert.doesNotMatch(robustCtx.center(partialKnown),/known-risk/);
assert.match(robustCtx.center({...verifiedQueues,launchReadiness:{}}),/Cobertura parcial/);
const saleCtx=vm.createContext({adminRuntime:{salePaymentHistory:{attempts:42,interruptedOrders:{}}},
 adminSalePaymentHistoryIsFresh:()=>true,adminInterruptedSalePaymentUrgency:()=>({rank:1,anchor:1})});
vm.runInContext(cut('adminInterruptedSalePaymentRows')+'\nthis.rows=adminInterruptedSalePaymentRows;',saleCtx);
assert.equal(saleCtx.rows({controlOrders:42,merchantPayments:{attempts:{},interruptedOrders:null}}).length,0);
assert.equal(saleCtx.rows({controlOrders:[null,{id:'order',status:'CANCELLED'}],
 merchantPayments:{attempts:[null,{id:'attempt',order_id:'order',status:'approved'}]}}).length,1);
console.log('Priority center: malformed queues, partial evidence, role scope and interrupted payments passed.');
