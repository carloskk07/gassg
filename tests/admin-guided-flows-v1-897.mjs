import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const admin=fs.readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
new vm.Script(admin,{filename:'js/admin.js'});
const uid=n=>String(n).padStart(8,'0')+'-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const safe=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
 .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const take=(start,end)=>{const i=admin.indexOf(start),j=admin.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i,'Missing source range '+start);return admin.slice(i,j);};

const merchantView=take('function adminVerificationMerchantView(d){',
 'function adminPartnersSetWorkspaceTab(tab){');
const merchants=[
 {id:uid(2),name:'Segunda <revenda>',status:'pending'},
 {id:uid(1),name:'Primeira',status:'active'}
];
const calls=[],ctx={adminVerificationMerchantId:'',esc:safe,
 adminMerchantCard:m=>{calls.push(m.id);return '<article id="merchant-view">'+safe(m.name)+'</article>'}};
vm.createContext(ctx);
vm.runInContext(merchantView+'\nthis.view=adminVerificationMerchantView;',ctx);
let html=ctx.view({merchants});
assert.match(html,/Escolha a revenda para conferir/);
assert.match(html,/Selecione uma revenda para abrir suas verificações/);
assert.ok(html.includes('Segunda &lt;revenda&gt;'));
assert.ok(!html.includes('Segunda <revenda>'));
assert.equal(calls.length,0,'Do not mount every long compliance form');
ctx.adminVerificationMerchantId=uid(1);
html=ctx.view({merchants});
assert.equal(calls.length,1);
assert.equal(calls[0],uid(1),'Only requested merchant form is mounted');
assert.ok(html.includes('merchant-view'));
assert.ok(!html.includes('Segunda <revenda>'));
ctx.adminVerificationMerchantId=uid(999);
html=ctx.view({merchants});
assert.equal(calls.length,1,'Stale selection must not open wrong account');
assert.match(html,/Selecione uma revenda para abrir suas verificações/);
ctx.adminVerificationMerchantId=uid(999);
html=ctx.view({merchants:[merchants[0]]});
assert.equal(calls.length,1,'A removed selection cannot silently switch to a different merchant');
assert.match(html,/Selecione uma revenda para abrir suas verificações/);
ctx.adminVerificationMerchantId='';
html=ctx.view({merchants:[merchants[0]]});
assert.equal(calls.length,2,'Single merchant automatically opens');
assert.equal(calls[1],uid(2));
assert.match(ctx.view({merchants:[]}),/Nenhuma revenda criada/);
assert.match(ctx.view({}),/Consulta de revendas indisponível/);
assert.doesNotMatch(ctx.view({}),/Nenhuma revenda criada/);
assert.match(ctx.view({merchants:null}),/Consulta de revendas indisponível/);

const beforeAmbiguous=calls.length;
for(const entries of [[null],[{}],[{id:'invalid'}],[merchants[0],null],
 [merchants[0],{...merchants[0],name:'Duplicate'}],
 [merchants[0],{...merchants[0],id:merchants[0].id.toUpperCase()}]]){
 for(const selected of ['',merchants[0].id]){
  ctx.adminVerificationMerchantId=selected;
  const invalid=ctx.view({merchants:entries});
  assert.match(invalid,/sem identificação confiável ou duplicada/);
  assert.match(invalid,/adminRefresh\(\)/);
  assert.doesNotMatch(invalid,/merchant-view|Nenhuma revenda criada/);
 }
}
assert.equal(calls.length,beforeAmbiguous,'Ambiguous summaries must not mount an editable merchant form');
ctx.adminVerificationMerchantId=uid(999);
const staleMerchant=ctx.view({merchants:[merchants[0]]});
assert.match(staleMerchant,/revenda anteriormente selecionada não está nesta consulta/);
assert.match(staleMerchant,/Selecione uma revenda para abrir suas verificações/);
assert.equal(calls.length,beforeAmbiguous,'Stale identity cannot silently select a different merchant');


const merchantSelect=take('function adminVerificationSelectMerchant(value){',
 'function adminVerificationMerchantView(d){');
const ui={ready:true,role:true,merchants:[...merchants],tab:'verification',section:'partners',
 adminVerificationMerchantId:'',renders:0,focus:0,
 adminReady:()=>ui.ready,adminRoleCanSection:s=>ui.role&&s==='partners',
 adminRuntime:{section:'partners',data:{merchants}},
 adminPartnersWorkspaceTab:'verification',render:()=>ui.renders++,
 requestAnimationFrame:fn=>fn(),
 document:{getElementById:id=>id==='admin-verification-merchant'?{focus:()=>ui.focus++}:null}};
vm.createContext(ui);
vm.runInContext(merchantSelect+'\nthis.select=adminVerificationSelectMerchant;',ui);
ui.select(uid(2));assert.equal(ui.adminVerificationMerchantId,uid(2));
assert.equal(ui.renders,1);assert.equal(ui.focus,1);
ui.select('../wrong');assert.equal(ui.renders,1);
ui.select(uid(999));assert.equal(ui.renders,1);
ui.role=false;ui.select(uid(1));assert.equal(ui.renders,1);
ui.role=true;ui.adminPartnersWorkspaceTab='queue';ui.select(uid(1));assert.equal(ui.renders,1);
ui.adminPartnersWorkspaceTab='verification';ui.adminRuntime.data={merchants:[merchants[0]]};
ui.select(uid(1));assert.equal(ui.renders,1);
ui.select('');assert.equal(ui.adminVerificationMerchantId,'');assert.equal(ui.renders,2);

// Two distinct parts of the Orders page must never mount at the same time.
const orders=take('const ordersContent=(sectionActive(\'orders\'))?(',
 'const customersContent=');
function orderPart(tab,owner=true,permitted=true,moduleReady=true){
 const emitted=[],ctx={
  adminOrdersWorkspaceTab:tab,sectionActive:()=>true,d:{},controlOrders:[],supportCases:[],
  adminRuntime:{section:'orders'},adminReady:()=>true,adminRoleCanSection:k=>permitted&&k==='orders',
  queueMicrotask:()=>emitted.push('defer'),
  adminOrderDemoAllowed:()=>owner,
  adminOrderDemoView:moduleReady?()=>{emitted.push('demo');return 'DEMO'}:undefined,
  adminControlTower:moduleReady?()=>{emitted.push('orders');return 'ORDERS'}:undefined,
  adminSupportQueueView:moduleReady?()=>{emitted.push('support');return 'SUPPORT'}:undefined,
  adminProblemReportsSection:()=>{emitted.push('reports');return 'REPORTS'}
 };
 vm.createContext(ctx);
 vm.runInContext(take('let adminAdvancedViewsLoading=null','// The protected financial test views')+orders+'\nthis.html=ordersContent;',ctx);
 return {html:ctx.html,emitted};
}
let operation=orderPart('orders'),support=orderPart('support');
assert.deepEqual(operation.emitted,['orders','demo']);
assert.match(operation.html,/<details id="admin-operations-qa"/);
assert.deepEqual(orderPart('orders',false).emitted,['orders']);
assert.doesNotMatch(orderPart('orders',false).html,/admin-operations-qa|DEMO/);
assert.deepEqual(support.emitted,['support','reports']);
assert.doesNotMatch(operation.html,/SUPPORT|REPORTS/);
assert.doesNotMatch(support.html,/DEMO|ORDERS/);
assert.match(support.html,/Atendimento e relatos/);
assert.deepEqual(orderPart('support',true,false).emitted,[],'Unauthorized support cannot render');
const deferred=orderPart('support',true,true,false);
assert.deepEqual(deferred.emitted,['defer'],'Missing module schedules only deferred load');
assert.match(deferred.html,/Carregando área administrativa/);
assert.deepEqual(orderPart('orders',false,true,false).emitted,['defer'],'Deliveries request the shared presentation module only when needed');
assert.deepEqual(orderPart('orders',true,false).emitted,[],'Unauthorized deliveries cannot render');

const ordersSetter=take('function adminOrdersSetWorkspaceTab(tab){',
 'function adminVerificationSelectMerchant(value){');
const x={adminOrdersWorkspaceTab:'orders',adminRuntime:{section:'orders'},role:true,
 adminReady:()=>true,adminRoleCanSection:k=>x.role&&k==='orders',
 adminCurrentRole:()=> 'support',render:()=>x.rendered++,
 adminHelpReportsPage:async()=>{x.loaded++},rendered:0,loaded:0};
vm.createContext(x);
vm.runInContext(ordersSetter+'\nthis.open=adminOrdersSetWorkspaceTab;',x);
x.open('support');assert.equal(x.adminOrdersWorkspaceTab,'support');
assert.equal(x.rendered,1);
x.open('not-real');assert.equal(x.rendered,1);
x.role=false;x.open('orders');assert.equal(x.rendered,1);

// Task picker "Suporte" must actually select the support sub-workspace.
const nav=take('function adminOpenTask(taskId){','function adminTaskNavView(){');
const sel={adminOrdersWorkspaceTab:'orders',adminPartnersWorkspaceTab:'queue',
 adminRuntime:{financeWorkspace:'summary'},chosen:'support',section:'',
 adminReady:()=>true,
 document:{getElementById:()=>({value:sel.chosen})},
 adminTaskNavChoices:()=>[{id:'support',section:'orders',tab:'support'},
  {id:'orders',section:'orders'}],
 adminSetSection:s=>{sel.section=s}};
vm.createContext(sel);
vm.runInContext(nav+'\nthis.go=adminSelectTaskFromUi;',sel);
sel.go();assert.equal(sel.section,'orders');
assert.equal(sel.adminOrdersWorkspaceTab,'support');
sel.chosen='orders';sel.go();assert.equal(sel.adminOrdersWorkspaceTab,'orders');
assert.match(admin,/adminVerificationMerchantId=id;/);
assert.match(admin,/adminVerificationMerchantId='';\n}\nfunction adminSensitiveReadCurrent/);
assert.match(admin,/adminPanel\('orders',ordersContent\)/);
assert.match(admin,/adminPanel\('partners',partnersContent\)/);
assert.doesNotMatch(merchantSelect,/adminPerform|adminInvoke|confirm\(/);
console.log('V1.897 PASS: a single merchant form is mounted, deep links stay scoped, Orders/Support tabs are isolated, shortcuts work and no writes are added.');


// A representation decision must belong to the currently selected merchant,
// the existing linked owner and the current administrative session.
const review=take('async function adminReviewMerchantRepresentation(', 'function adminMerchantActivationGate(');
const target={id:uid(1),activeOwnerUserId:uid(5)};
const rep={adminVerificationMerchantId:uid(1),adminRuntime:{data:{merchants:[target]},session:{user:{id:uid(9)}}},
 adminPartnerVerificationMutationTarget:id=>id===target.id&&rep.allowed?target:null,
 allowed:true,notices:[],writes:[],confirmed:true,result:{representationCurrent:true},
 document:{getElementById:id=>({value:id.startsWith('rep-kind-')?'legal_representative':'documento confirmado'})},
 confirm:()=>rep.confirmed,toast:msg=>rep.notices.push(msg),
 adminPerform:async(action,payload)=>{rep.writes.push({action,payload});return rep.result;}
};
vm.createContext(rep);
vm.runInContext(review+'\nthis.review=adminReviewMerchantRepresentation;',rep);
await rep.review(uid(1),'verify',uid(6));assert.equal(rep.writes.length,0);
rep.adminVerificationMerchantId=uid(2);
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,0);
rep.adminVerificationMerchantId=uid(1);
await rep.review(uid(1),'invalid',uid(5));assert.equal(rep.writes.length,0);
rep.allowed=false;
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,0);
rep.allowed=true;rep.confirmed=false;
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,0);
rep.confirmed=true;rep.result=null;
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,1);
assert.match(rep.notices.at(-1),/Resultado da revisão não confirmado/);
rep.result={representationCurrent:true};
await rep.review(uid(1),'verify',uid(5));assert.match(rep.notices.at(-1),/Representante validado/);
rep.result={representationCurrent:false};
await rep.review(uid(1),'revoke',null);assert.match(rep.notices.at(-1),/Representação revogada/);
rep.adminVerificationMerchantId='';
rep.adminRuntime.data.merchants=[target,{id:uid(2)}];
const before=rep.writes.length;
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,before);
rep.adminRuntime.data.merchants=[target];
rep.result={representationCurrent:true};
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.writes.length,before+1);
rep.adminPerform=async()=>{rep.adminRuntime.session={user:{id:uid(10)}};return {representationCurrent:true}};
const notices=rep.notices.length;
await rep.review(uid(1),'verify',uid(5));assert.equal(rep.notices.length,notices);
console.log('Representation review: scoped target, owner, session, explicit server outcome and missing records validated.');


// Explicit task URLs are navigation-only, consumed after authenticated RBAC.
const linkSource=take('function adminConsumeTaskLink(){','function adminOpenTask(taskId){');
const links={URL,adminRuntime:{taskLinkConsumed:false,actionPending:false},
 location:{href:'https://admin.tamao.com.br/?admin=1&adminTask=partners-verification#admin'},
 history:{state:{keep:true},replaceState:(state,unused,href)=>{links.cleaned=href;links.historyState=state;}},
 ready:false,chosen:[],adminReady:()=>links.ready,
 adminOpenTask:id=>{links.chosen.push(id);return id==='partners-verification';}};
vm.createContext(links);
vm.runInContext(linkSource+'\nthis.consume=adminConsumeTaskLink;',links);
assert.equal(links.consume(),false);
assert.equal(links.adminRuntime.taskLinkConsumed,false);
assert.equal(links.chosen.length,0);
links.ready=true;links.adminRuntime.actionPending=true;
assert.equal(links.consume(),false);assert.equal(links.chosen.length,0);
links.adminRuntime.actionPending=false;
assert.equal(links.consume(),true);
assert.equal(links.chosen[0],'partners-verification');
assert.equal(links.cleaned,'https://admin.tamao.com.br/?admin=1#admin');
assert.equal(links.historyState.keep,true);
assert.equal(links.consume(),false);assert.equal(links.chosen.length,1);
for(const query of ['adminTask=partners-verification&adminTask=finance-summary','adminTask=%3Cscript%3E','adminTask=','adminTask=finance-summary']){
 links.adminRuntime.taskLinkConsumed=false;
 links.location.href='https://admin.tamao.com.br/?admin=1&'+query+'#admin';
 const count=links.chosen.length;
 assert.equal(links.consume(),false);
 if(query==='adminTask=finance-summary')assert.equal(links.chosen.length,count+1,'valid syntax still requires role allowlist');
 else assert.equal(links.chosen.length,count,'invalid or ambiguous links must never navigate');
 assert.equal(links.cleaned,'https://admin.tamao.com.br/?admin=1#admin');
}
assert.doesNotMatch(linkSource,/adminPerform|adminInvoke|fetch\(|confirm\(/);
const summary=take('async function adminRefresh({silent=false}={}){','async function adminPerform(');
assert.ok(summary.indexOf('adminRuntime.status=\'ready\'')<summary.indexOf('adminConsumeTaskLink()'));
assert.ok(summary.indexOf('adminRuntime.lastSyncAt=new Date().toISOString()')<summary.indexOf('adminConsumeTaskLink()'));
console.log('Admin task links: auth, RBAC, duplicate parameters, one-time navigation and URL cleanup verified.');
