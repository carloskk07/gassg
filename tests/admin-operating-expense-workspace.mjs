import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('js/admin.js');
new vm.Script(source,{filename:'js/admin.js'});
const from=source.indexOf('const adminExpenseLabels=');
const to=source.indexOf('function adminFinanceRenderPart(',from);
assert.ok(from>=0&&to>from);
const expenseId='22222222-2222-4222-8222-000000000001';
const paymentId='33333333-3333-4333-8333-000000000001';
const requestId='44444444-4444-4444-8444-000000000001';
const rt={section:'finance',financeWorkspace:'expenses',session:{user:{id:'11111111-1111-4111-8111-000000000001'}},operatingExpenses:null};
let role='superadmin',ready=true,mode='success',calls=[],renders=0;
const row={expenseId,category:'software',description:'<unsafe> Software',competenceOn:'2026-11-01',dueOn:'2026-11-20',amountCents:10000,declaredPaidCents:4000,outstandingCents:6000,voided:false};
const report={source:'operating_expense_report_v1',month:'2026-11-01',asOf:'2026-11-28',readOnly:true,bankVerified:false,cashMoved:false,totalCount:1,rowLimit:100,offset:0,truncated:false,committedCents:10000,declaredPaidCents:4000,openCents:6000,overdueCents:6000,rows:[row]};
const history={source:'operating_expense_payment_history_v1',expenseId,readOnly:true,bankVerified:false,cashMoved:false,totalCount:1,rowLimit:50,offset:0,truncated:false,rows:[{paymentId,amountCents:4000,paidOn:'2026-11-28',method:'pix',recordedAt:'2026-11-28T12:00:00Z',voided:false,voidReason:null}]};
let deferred;
const c=vm.createContext({
 adminRuntime:rt,adminReady:()=>ready,adminCurrentRole:()=>role,
 adminRoleCanSection:()=>['superadmin','finance'].includes(role),adminFinanceWorkspaceCurrent:()=>rt.financeWorkspace,
 render:()=>renders++,toast:()=>{},confirm:()=>true,
 esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),
 adminMoney:n=>'R$ '+(n/100).toFixed(2),adminFinanceLabCents:()=>100,
 crypto:{randomUUID:()=>requestId},
 adminInvoke:async body=>{
  calls.push(structuredClone(body));
  if(mode==='deferred')return new Promise(resolve=>{deferred=resolve;});
  if(body.action==='operating-expense-report')return report;
  if(body.action==='operating-expense-payments')return history;
  if(mode==='timeout')throw Error('timeout');
  if(mode==='rejected')throw Object.assign(Error('invalid'),{status:409,code:'OPERATING_EXPENSE_REJECTED'});
  return {source:'operating_expense_event_v1',recorded:true,bankVerified:false,cashMoved:false,replayed:false};
 }
});
vm.runInContext(source.slice(from,to)+'\nthis.view=adminExpenseWorkspaceView;this.state=adminExpenseState;this.load=adminExpenseLoad;this.history=adminExpenseHistory;this.retry=adminExpenseRetry;',c);
const state=c.state();state.month='2026-11';
await c.load();
assert.match(c.view(),/Registrar obrigação/);
assert.match(c.view(),/&lt;unsafe>/);
assert.doesNotMatch(c.view(),/<unsafe>/);
assert.match(c.view(),/R\$ 60\.00/);
await c.history(expenseId);
assert.match(c.view(),/Declarar pagamento externo/);
assert.match(c.view(),/Corrigir pagamento/);
assert.doesNotMatch(c.view(),/Corrigir despesa<\/button>/);
const pending={requestId,payload:{kind:'payment_declared',expenseId,paymentId,amountCents:1000,paidOn:'2026-11-28',method:'pix',proofReference:'synthetic-reference'}};
state.pending=pending;
mode='timeout';await c.retry();
assert.equal(state.pending,pending);
assert.match(c.view(),/Repetir a mesma solicitação/);
mode='rejected';await c.retry();
assert.equal(state.pending,null);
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
assert.match(edge,/p_actor:user\.id,p_month:month,p_offset:offset/);
assert.match(edge,/p_actor:user\.id,p_expense:expenseId,p_offset:offset/);
assert.match(edge,/data\.bankVerified!==false\|\|data\.cashMoved!==false/);
assert.ok(source.includes("financeSelection==='expenses'?adminFinanceRenderPart"));
assert.ok(source.includes('adminRuntime.operatingExpenses=null;'));
console.log('ERP expense workspace: real data, role scope, request recovery, session isolation, no bank claims passed.');
