import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {splitAdminOperationalViews,splitAdminFinanceTestViews,splitAdminBillingClubViews} from '../scripts/build-live-portals.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const canonical=read('js/admin.js');
// Use exactly the production split sequence, without loading deferred Lab views.
const operational=splitAdminOperationalViews(canonical);
const financeSplit=splitAdminFinanceTestViews(operational.startup);
const source=splitAdminBillingClubViews(financeSplit.startup).startup;
new vm.Script(source,{filename:'admin.js (production startup)'});
for(const name of ['adminExpenseAllowed','adminExpenseState','adminExpenseLoad','adminExpenseWorkspaceView','adminExpenseRetry','adminExpenseExport']){
 assert.ok(source.includes('function '+name+'('),'production startup must retain '+name);
 assert.ok(!financeSplit.deferred.includes('function '+name+'('),'ERP must not depend on Lab: '+name);
}
const from=source.indexOf('const adminExpenseLabels=');
const to=source.indexOf('function adminFinanceRenderPart(',from);
assert.ok(from>=0&&to>from);
const expenseId='22222222-2222-4222-8222-000000000001';
const paymentId='33333333-3333-4333-8333-000000000001';
const requestId='44444444-4444-4444-8444-000000000001';
const rt={section:'finance',financeWorkspace:'expenses',session:{user:{id:'11111111-1111-4111-8111-000000000001'}},operatingExpenses:null};
let role='superadmin',ready=true,mode='success',calls=[],renders=0;
const row={expenseId,category:'software',description:'<unsafe> Software',competenceOn:'2026-11-01',dueOn:'2026-11-20',amountCents:10000,declaredPaidCents:4000,outstandingCents:6000,voided:false};
const report={source:'operating_expense_report_v1',month:'2026-11-01',category:null,asOf:'2026-11-28',readOnly:true,bankVerified:false,cashMoved:false,totalCount:1,rowLimit:100,offset:0,truncated:false,committedCents:10000,declaredPaidCents:4000,openCents:6000,overdueCents:6000,rows:[row]};
const history={source:'operating_expense_payment_history_v1',expenseId,readOnly:true,bankVerified:false,cashMoved:false,totalCount:1,rowLimit:50,offset:0,truncated:false,rows:[{paymentId,amountCents:4000,paidOn:'2026-11-28',method:'pix',recordedAt:'2026-11-28T12:00:00Z',voided:false,voidReason:null}]};
let deferred;
const tabStorage=new Map();
const c=vm.createContext({
 sessionStorage:{getItem:k=>tabStorage.get(k)??null,setItem:(k,v)=>tabStorage.set(k,v),removeItem:k=>tabStorage.delete(k)},
 adminRuntime:rt,adminReady:()=>ready,adminCurrentRole:()=>role,
 adminRoleCanSection:()=>['superadmin','finance'].includes(role),adminFinanceWorkspaceCurrent:()=>rt.financeWorkspace,
 render:()=>renders++,toast:()=>{},confirm:()=>true,
 esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),
 adminMoney:n=>'R$ '+(n/100).toFixed(2),adminFinanceLabCents:()=>100,
 crypto:{randomUUID:()=>requestId},
 adminInvoke:async body=>{
  calls.push(structuredClone(body));
  if(mode==='deferred')return new Promise(resolve=>{deferred=resolve;});
  if(body.action==='operating-expense-report')return {...report,category:body.category??null};
  if(body.action==='operating-expense-payments')return history;
  if(mode==='timeout')throw Error('timeout');
  if(mode==='rejected')throw Object.assign(Error('invalid'),{status:409,code:'OPERATING_EXPENSE_REJECTED'});
  return {source:'operating_expense_event_v1',recorded:true,bankVerified:false,cashMoved:false,replayed:false};
 }
});
vm.runInContext(source.slice(from,to)+'\nthis.view=adminExpenseWorkspaceView;this.state=adminExpenseState;this.load=adminExpenseLoad;this.history=adminExpenseHistory;this.retry=adminExpenseRetry;this.save=adminExpensePendingSave;this.csv=adminExpenseReportCsv;this.exportAvailable=adminExpenseExportAvailable;',c);
const state=c.state();state.month='2026-11';
assert.match(c.view(),/Consulte a competência antes de registrar despesas/);
await c.load();
assert.match(c.view(),/Registrar obrigação/);
assert.match(c.view(),/&lt;unsafe>/);
assert.doesNotMatch(c.view(),/<unsafe>/);
assert.match(c.view(),/R\$ 60\.00/);
assert.match(c.view(),/Categoria do relatório/);
assert.match(c.view(),/Exportar resumo CSV/);
assert.equal(c.exportAvailable(state),true);
const csv=c.csv(report);
assert.match(csv,/operating_expense_report_v1;2026-11-01;2026-11-28;todas;1;10000;4000;6000;6000;nao/);
assert.doesNotMatch(csv,/unsafe|22222222/);
assert.equal(c.csv({...report,openCents:6001}),null);
assert.equal(c.csv({...report,bankVerified:true}),null);
state.category='software';await c.load();
assert.equal(calls.at(-1).category,'software');
assert.match(c.csv(state.data),/;Software;/);
state.category='';await c.load();
await c.history(expenseId);
assert.match(c.view(),/Declarar pagamento externo/);
assert.match(c.view(),/Corrigir pagamento/);
assert.doesNotMatch(c.view(),/Corrigir despesa<\/button>/);
const pending={requestId,payload:{kind:'payment_declared',expenseId,paymentId,amountCents:1000,paidOn:'2026-11-28',method:'pix',proofReference:'synthetic-reference'}};
assert.equal(c.save(state,pending),true);
state.pending=pending;
mode='timeout';await c.retry();
assert.equal(state.pending,pending);
assert.match(c.view(),/Repetir a mesma solicitação/);
rt.operatingExpenses=null;
const recovered=c.state();
assert.deepEqual(JSON.parse(JSON.stringify(recovered.pending)),pending,'same-tab reload preserves exact request');
assert.equal(recovered.month,'2026-11');
assert.equal(c.exportAvailable(recovered),false);
mode='rejected';await c.retry();
assert.equal(recovered.pending,null);
assert.equal(tabStorage.size,0);
assert.match(c.view(),/Lançamento rejeitado/);
assert.deepEqual(calls.filter(x=>x.action==='operating-expense-event').map(x=>x.requestId),[requestId,requestId]);
role='finance';const finance=c.state();finance.month='2026-11';mode='success';
await c.load();await c.history(expenseId);
assert.doesNotMatch(c.view(),/Registrar obrigação|Declarar pagamento externo|Corrigir pagamento/);
finance.pending=pending;const count=calls.length;await c.retry();assert.equal(calls.length,count);
role='operations';assert.equal(c.view(),'');await c.load();assert.equal(calls.length,count);
role='superadmin';const next=c.state();next.month='2026-11';mode='deferred';const inflight=c.load();
rt.session={user:{id:'11111111-1111-4111-8111-000000000002'}};const switched=c.state();
deferred(report);await inflight;assert.equal(switched.data,null);
const edge=read('supabase/functions/admin-ops/index.ts');
assert.match(edge,/mutate\?role!=="superadmin":!\["superadmin","finance"\]\.includes\(role\)/);
assert.match(edge,/p_actor:user\.id,p_request:requestId,p_payload:p/);
assert.match(edge,/p_actor:user\.id,p_month:month,p_offset:offset,p_category:category/);
assert.match(edge,/p_actor:user\.id,p_expense:expenseId,p_offset:offset/);
assert.match(edge,/data\.bankVerified!==false\|\|data\.cashMoved!==false/);
assert.ok(source.includes("financeSelection==='expenses'?adminFinanceRenderPart"));
assert.ok(source.includes('adminRuntime.operatingExpenses=null;'));
console.log('ERP expense workspace: real data, role scope, request recovery, session isolation, no bank claims passed.');
