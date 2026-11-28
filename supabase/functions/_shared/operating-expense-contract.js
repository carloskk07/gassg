// Pure domain contract for future TAMÃO operating-expense persistence.
// No network, database, browser storage, payment or accounting side effect.
export const OPERATING_EXPENSE_CATEGORIES=Object.freeze(['infrastructure','software','communications','professional_services','taxes','office','bank_fees','other']);
const methods=new Set(['pix','bank_transfer','card','cash','other']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const safeId=x=>typeof x==='string'&&uuid.test(x)&&x===x.toLowerCase();
const cents=x=>Number.isSafeInteger(x)&&x>0;
const shortText=(x,min,max)=>typeof x==='string'&&x===x.trim()&&x.length>=min&&x.length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const date=x=>{
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const d=new Date(x+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===x;
};
const fail=reason=>({ok:false,reason});
export function operatingExpenseProjection(events,asOf){
 if(!date(asOf)||!Array.isArray(events))return fail('INVALID_INPUT');
 const expenses=new Map(),payments=new Map(),requests=new Set(),proofs=new Set();
 let declaredPaid=0,open=0,overdue=0,committed=0;
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('UNSAFE_TOTAL');return n};
 try{
 for(const e of events){
  if(!e||!safeId(e.requestId)||requests.has(e.requestId)||!safeId(e.actorId)||!date(e.recordedOn)||e.recordedOn>asOf||!safeId(e.expenseId))return fail('INVALID_EVENT');
  requests.add(e.requestId);
  const x=expenses.get(e.expenseId);
  if(e.kind==='record'){
   if(x||!OPERATING_EXPENSE_CATEGORIES.includes(e.category)||!cents(e.amountCents)||
      !date(e.competenceOn)||!date(e.dueOn)||!shortText(e.description,3,240))return fail('INVALID_EXPENSE');
   expenses.set(e.expenseId,{category:e.category,competenceOn:e.competenceOn,dueOn:e.dueOn,amountCents:e.amountCents,paidCents:0,voided:false,recordedOn:e.recordedOn});
  }else{
   if(!x||x.voided||e.recordedOn<x.recordedOn)return fail('EXPENSE_NOT_ACTIVE');
   if(e.kind==='payment_declared'){
    if(!safeId(e.paymentId)||payments.has(e.paymentId)||!cents(e.amountCents)||!date(e.paidOn)||e.paidOn>e.recordedOn||
       !methods.has(e.method)||!shortText(e.proofReference,12,120)||!/^[A-Za-z0-9 .:/_-]+$/.test(e.proofReference)||proofs.has(e.proofReference.toLowerCase())||
       e.amountCents>x.amountCents-x.paidCents)return fail('INVALID_PAYMENT');
    x.paidCents=add(x.paidCents,e.amountCents);
    proofs.add(e.proofReference.toLowerCase());
    payments.set(e.paymentId,{expenseId:e.expenseId,amountCents:e.amountCents,recordedOn:e.recordedOn,voided:false});
   }else if(e.kind==='payment_voided'){
    const p=payments.get(e.paymentId);
    if(!p||p.voided||p.expenseId!==e.expenseId||e.recordedOn<p.recordedOn||!shortText(e.reason,12,240))return fail('INVALID_PAYMENT_CORRECTION');
    p.voided=true;x.paidCents-=p.amountCents;
   }else if(e.kind==='expense_voided'){
    if(x.paidCents!==0||!shortText(e.reason,12,240))return fail('INVALID_EXPENSE_CORRECTION');
    x.voided=true;
   }else return fail('UNKNOWN_EVENT');
  }
 }
 const rows=[];
 for(const [expenseId,x] of expenses){
  const outstanding=x.voided?0:x.amountCents-x.paidCents;
  if(!x.voided){committed=add(committed,x.amountCents);declaredPaid=add(declaredPaid,x.paidCents);open=add(open,outstanding);if(x.dueOn<asOf)overdue=add(overdue,outstanding);}
  rows.push({expenseId,...x,outstandingCents:outstanding,status:x.voided?'voided':outstanding===0?'declared_paid':x.dueOn<asOf?'overdue':x.paidCents?'partially_declared_paid':'open'});
 }
 return {ok:true,source:'operating_expense_event_projection',asOf,committedCents:committed,declaredPaidCents:declaredPaid,openCents:open,overdueCents:overdue,bankVerified:false,cashMoved:false,rows};
 }catch{return fail('UNSAFE_TOTAL')}
}
