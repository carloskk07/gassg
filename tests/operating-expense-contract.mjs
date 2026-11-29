import assert from 'node:assert/strict';
import {operatingExpenseProjection as project,OPERATING_EXPENSE_CATEGORIES} from '../supabase/functions/_shared/operating-expense-contract.js';
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
const today='2026-11-28';
const event=(n,expenseId,kind,extra={})=>({requestId:id(n),actorId:id(999),expenseId:id(expenseId),kind,recordedOn:today,...extra});
const record=(n,expenseId,amountCents,dueOn='2026-11-20',extra={})=>event(n,expenseId,'record',{category:'infrastructure',amountCents,competenceOn:'2026-11-01',dueOn,description:'Hospedagem e infraestrutura',...extra});
const pay=(n,expenseId,paymentId,amountCents,extra={})=>event(n,expenseId,'payment_declared',{paymentId:id(paymentId),amountCents,paidOn:today,method:'pix',proofReference:'reference-'+String(paymentId).padStart(6,'0'),...extra});
const voidPayment=(n,expenseId,paymentId)=>event(n,expenseId,'payment_voided',{paymentId:id(paymentId),reason:'Correção de lançamento incorreto'});
const voidExpense=(n,expenseId)=>event(n,expenseId,'expense_voided',{reason:'Correção de lançamento duplicado'});
const a=record(1,100,10000),b=record(2,101,5000,'2026-12-01'),p=pay(3,100,200,4000);
let x=project([a,b,p],today);
assert.equal(x.ok,true);assert.equal(x.committedCents,15000);assert.equal(x.declaredPaidCents,4000);assert.equal(x.openCents,11000);assert.equal(x.overdueCents,6000);
assert.equal(x.bankVerified,false);assert.equal(x.cashMoved,false);
assert.equal(x.rows[0].status,'overdue');assert.equal(x.rows[1].status,'open');
x=project([a,b,p,pay(4,100,201,6000)],today);assert.equal(x.rows[0].status,'declared_paid');assert.equal(x.overdueCents,0);
x=project([a,b,p,voidPayment(5,100,200),voidExpense(6,100)],today);assert.equal(x.committedCents,5000);assert.equal(x.declaredPaidCents,0);assert.equal(x.rows[0].status,'voided');
assert.equal(project([],today).openCents,0);
assert.equal(project([record(1,100,1,today)],today).overdueCents,0);
for(const bad of [
 [a,a],[a,record(2,100,200)],[p],[a,p,pay(4,100,201,6001)],[a,p,voidExpense(4,100)],
 [a,p,voidPayment(4,100,200),voidPayment(5,100,200)],[a,b,p,voidPayment(4,101,200)],
 [a,p,pay(4,100,201,100,{proofReference:p.proofReference.toUpperCase()})],
 [a,p,pay(4,100,201,100,{paidOn:'2026-11-29'})],
 [record(1,100,0)],[record(1,100,-1)],[record(1,100,1.5)],[record(1,100,100,today,{competenceOn:'2026-02-30'})],
 [record(1,100,100,today,{category:'participant_cashback'})],[record(1,100,100,today,{category:'campaign_marketing'})],
 [record(1,100,100,today,{actorId:'anonymous'})],[record(1,100,100,today,{recordedOn:'2026-11-29'})],
 [record(1,100,Number.MAX_SAFE_INTEGER),record(2,101,1)]
])assert.equal(project(bad,today).ok,false,JSON.stringify(bad));
assert(!OPERATING_EXPENSE_CATEGORIES.includes('campaign_marketing'));
assert(!OPERATING_EXPENSE_CATEGORIES.includes('participant_cashback'));
console.log('Operating expenses domain: immutable correction, declared partial payments, liability, due dates, duplicate protection, safe integer and independent funds passed.');
