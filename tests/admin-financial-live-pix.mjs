import {readMercadoPagoWebhookSource} from './helpers/mercadopago-webhook-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {safeMercadoPagoUrl} from '../supabase/functions/_shared/mercadopago.js';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const edge=read('supabase/functions/admin-ops/index.ts');
const hook=readMercadoPagoWebhookSource();
const ui=read('js/admin.js'),workflow=read('.github/workflows/audit.yml');
const start=edge.indexOf('const FINANCE_LAB_LIVE_MIN_CENTS=100;');
const end=edge.indexOf('async function billingProviderHealth(',start);
assert.ok(start>0&&end>start);
const source=edge.slice(start,end)
  .replaceAll('admin:any','admin').replaceAll('actorId:string','actorId')
  .replaceAll('email:string','email').replaceAll('body:any','body')
  .replaceAll('digest:string','digest').replaceAll('prior:any[]','prior')
  .replaceAll('req:Request','req').replaceAll('(key:string)=>','(key)=>')
  .replaceAll('(item:any)=>','(item)=>').replaceAll('(row:any)=>','(row)=>')
  .replaceAll('(p:any)=>','(p)=>').replaceAll('(event:any)=>','(event)=>')
  .replaceAll('(evt:any)=>','(evt)=>');
const eventStart=hook.indexOf('async function handleFinancialLabLiveOrder(');
const eventEnd=hook.indexOf('Deno.serve(',eventStart);
assert.ok(eventStart>0&&eventEnd>eventStart);
const hookSource=hook.slice(eventStart,eventEnd)
  .replaceAll('admin:any','admin').replaceAll('orderId:string','orderId')
  .replaceAll('proof:any','proof').replaceAll('(p:any)=>','(p)=>');
assert.match(edge,/action==="finance-lab-live-pix"/);
assert.match(edge,/adminAccess.admin_role\)!=="superadmin"/);
assert.match(edge,/authorization!=="GERAR_PIX_REAL"/);
assert.match(edge,/FINANCE_LAB_LIVE_MAX_CENTS=500/);
assert.match(edge,/finance_lab_live_pix_intent/);
assert.match(hook,/verifyMercadoPagoWebhook\(req,webhookSecret,dataId\)/);
assert.ok(hook.indexOf('if(!signed)')<hook.indexOf('await handleFinancialLabLiveOrder('));
assert.match(hook,/route:"finance_lab_live_pix"/);
assert.doesNotMatch(hookSource,/ingestPlatformPayment|wallet_entries|merchant_billing_payment_events|rpc\(/);
assert.match(ui,/adminFinanceLabLiveCreateFromUi/);
assert.match(ui,/confirm\?\.\(/);
assert.match(ui,/Copiar Pix REAL/);
assert.match(workflow,/node tests\/admin-financial-live-pix.mjs/);
const hash=s=>createHash('sha256').update(s).digest('hex');
class DomainError extends Error{
  constructor(code,message,status){super(message);this.code=code;this.status=status}
}
const actorId='11111111-1111-4111-8111-111111111111';
const amount=200;
const key='test-live-pix-idempotency-12345678';
let rows=[],operations=[],responses=[],providerCalls=[];
const orderId='ORD01LIVEFINLAB00000012';
const paymentId='PAY01LIVEFINLAB00012';
let currentOrder=null,searchItems=[];
function getOrder(reference){
  return {id:orderId,live_mode:true,external_reference:reference,
    total_amount:'2.00',currency_id:'BRL',status:'action_required',
    transactions:{payments:[{id:paymentId,status:'action_required',amount:'2.00',
      payment_method:{id:'pix',type:'bank_transfer',qr_code:'VALID_DUMMY_QR',
        ticket_url:'https://www.mercadopago.com.br/payments/ticket'}}]}};
}
function matches(row,filters){
  return filters.every(([field,value,op])=>op==='gte'
    ?String(row[field]||'')>=value:op==='in'
      ?value.includes(row[field]):row[field]===value);
}
const db={from(table){
  assert.equal(table,'platform_admin_audit','lab must not reach any financial ledger');
  const filters=[];let count=100;
  const query={
    select(){return this},
    eq(field,value){filters.push([field,value]);return this},
    in(field,values){filters.push([field,values,'in']);return this},
    gte(field,value){filters.push([field,value,'gte']);return this},
    order(_field,opts){this.desc=opts?.ascending===false;return this},
    limit(n){count=n;return this},
    async maybeSingle(){const found=rows.filter(r=>matches(r,filters));
      return {data:found[0]??null,error:null};},
    then(resolve,reject){
      const found=rows.filter(r=>matches(r,filters));
      return Promise.resolve({data:(this.desc?found.reverse():found).slice(0,count),
        error:null}).then(resolve,reject);
    },
    async insert(row){operations.push({action:row.action,id:row.id});
      if(rows.some(x=>x.id===row.id))return {error:{code:'23505'}};
      rows.push({...row,created_at:new Date().toISOString()});
      return {error:null};}
  };
  return query;
}};
let actorEmail='admin@example.com';
let receiverApproved=true,receiverChecks=0;
let liveHealth={ok:true,chargeReady:true,accountBound:true,
  remoteWebhookRegistrationVerified:true,receiveReady:true};
const ctx=vm.createContext({
  Date,URL,Number,Math,Array,String,Set,Boolean,
  DomainError,sha256Hex:async s=>hash(s),
  enforceApiQuota:async()=>{},
  mercadoPagoBillingProviderHealth:async()=>{
    if(liveHealth==='offline')throw new Error('provider offline');
    return liveHealth;
  },
  mercadoPagoConfigured:s=>s==='mock_production_access_token',
  platformMercadoPagoIssuanceAllowed:async(getEnv,token)=>{receiverChecks++;assert.equal(getEnv('MERCADOPAGO_ACCESS_TOKEN'),token);return receiverApproved;},
  Deno:{env:{get:name=>({
    MERCADOPAGO_ACCESS_TOKEN:'mock_production_access_token',
    MERCADOPAGO_WEBHOOK_SECRET:'mock_webhook_secret_very_long'
  })[name]}},
  mercadoPagoFetch:async(path,opts)=>{
    providerCalls.push({path,method:opts.method,key:opts.idempotencyKey});
    if(opts.method==='POST'){
      const order=getOrder(opts.body.external_reference);
      currentOrder=order;
      return {ok:true,order};
    }
    if(path.startsWith('/v1/orders?')){
      return {ok:true,order:{data:searchItems}};
    }
    return {ok:true,order:currentOrder};
  },
  readMercadoPagoJson:async response=>response.order,
  moneyToCents:v=>Math.round(Number(v)*100),
  safeMercadoPagoUrl,
  validatePixBrCode:s=>({valid:s==='VALID_DUMMY_QR'}),
  mercadoPagoPixDeadline:()=>new Date(Date.now()+23*3600_000).toISOString()
});
vm.runInContext(source+';this.live={ready:adminFinanceLabLiveReadiness,create:adminFinanceLabLivePix,check:adminFinanceLabLiveCheck,recover:adminFinanceLabRecoverLivePix};',ctx);
const req={headers:{get:k=>k==='Idempotency-Key'?key:null}};
const consent={amountCents:amount,authorization:'GERAR_PIX_REAL'};
const snapshot=await ctx.live.ready(db,actorId);
assert.equal(snapshot.readOnly,true);
assert.equal(snapshot.providerReady,true);
assert.equal(snapshot.recent.length,0);
receiverApproved=false;
await assert.rejects(()=>ctx.live.create(db,actorId,actorEmail,consent,req),e=>e.code==='PLATFORM_RECEIVER_UNVERIFIED');
assert.equal(receiverChecks,1);
assert.equal(rows.length,0,'unconfirmed receiver must not leave a new intent');
assert.equal(providerCalls.length,0,'unconfirmed receiver must not POST');
receiverApproved=true;
const created=await ctx.live.create(db,actorId,actorEmail,consent,req);
assert.equal(created.ok,true);
assert.equal(created.mode,'live');
assert.equal(created.settlementVerified,false);
assert.equal(created.credited,false);
assert.equal(created.brCode,'VALID_DUMMY_QR');
assert.equal(created.amountCents,200);
const recentWithHealthyProvider=await ctx.live.ready(db,actorId);
assert.equal(recentWithHealthyProvider.recent.length,1);
assert.equal(recentWithHealthyProvider.recent[0].orderId,orderId);
assert.equal(recentWithHealthyProvider.recent[0].webhookEvidence,'none');
assert.equal(recentWithHealthyProvider.recent[0].settlementVerified,false);
liveHealth='offline';
const recentWithProviderDown=await ctx.live.ready(db,actorId);
assert.equal(recentWithProviderDown.recent.length,1,
  'existing issued Pix must remain visible when provider health is offline');
assert.equal(recentWithProviderDown.providerCheckFailed,true);
assert.equal(recentWithProviderDown.providerReady,false);
assert.equal(recentWithProviderDown.accountBound,false);
assert.equal(providerCalls.length,1,'reading history must not generate payment');
liveHealth={ok:true,chargeReady:true,accountBound:true,
  remoteWebhookRegistrationVerified:true,receiveReady:true};
assert.deepEqual(operations.map(x=>x.action),[
  'finance_lab_live_pix_intent','finance_lab_live_pix_created']);
const replay=await ctx.live.create(db,actorId,actorEmail,consent,req);
assert.equal(replay.orderId,created.orderId);
assert.equal(providerCalls[0].key,providerCalls[1].key,
  'same user retry must never use another PSP idempotency key');
assert.equal(rows.length,2,'replays cannot duplicate audit evidence');
await assert.rejects(()=>ctx.live.create(db,actorId,actorEmail,
  {amountCents:200,authorization:'GERAR_PIX_REAL'},
  {headers:{get:()=> 'another-idempotency-key-1234567890'}}),
  e=>e.code==='FINANCE_LAB_LIVE_ALREADY_ISSUED');
assert.equal(providerCalls.length,2,'different keys blocked BEFORE PSP call');
for(const invalid of [
  {amountCents:500,authorization:'NOT_AUTHORIZED'},
  {amountCents:501,authorization:'GERAR_PIX_REAL'},
  {amountCents:1,authorization:'GERAR_PIX_REAL'}
]){
  await assert.rejects(()=>ctx.live.create(db,actorId,actorEmail,invalid,req),
    e=>e.code==='FINANCE_LAB_LIVE_CONSENT_REQUIRED');
}
receiverApproved=false;
const checksBeforeRead=receiverChecks;
let checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(receiverChecks,checksBeforeRead,'historical status must not depend on issuance authorization');
receiverApproved=true;
assert.equal(checked.providerProcessed,false);
assert.equal(checked.webhookSeen,false);
assert.equal(checked.settlementVerified,false);
assert.equal(checked.credited,false);
assert.equal(checked.paymentLinkUrl,'https://www.mercadopago.com.br/payments/ticket',
  'the audit-bound provider GET exposes the SAME official ticket');
const pendingBeforeTicketTest=currentOrder;
currentOrder={...pendingBeforeTicketTest,transactions:{payments:[
  {...pendingBeforeTicketTest.transactions.payments[0],payment_method:{
    ...pendingBeforeTicketTest.transactions.payments[0].payment_method,qr_code:''}}]}};
const ticketOnly=await ctx.live.check(db,actorId,{orderId});
assert.equal(ticketOnly.brCode,'','never fabricate a lost Pix payload');
assert.equal(ticketOnly.paymentLinkUrl,'https://www.mercadopago.com.br/payments/ticket',
  'original PSP payment page remains usable without locally stored BR code');
assert.equal(ticketOnly.providerProcessed,false);
assert.equal(ticketOnly.credited,false);
assert.equal(providerCalls.every(x=>x.method==='POST'||x.method==='GET'),true);
currentOrder={...pendingBeforeTicketTest,transactions:{payments:[
  {...pendingBeforeTicketTest.transactions.payments[0],payment_method:{
    ...pendingBeforeTicketTest.transactions.payments[0].payment_method,
    ticket_url:'https://www.mercadopago.com.br/sandbox/payments/one'}}]}};
const sandboxTicket=await ctx.live.check(db,actorId,{orderId});
assert.equal(sandboxTicket.paymentLinkUrl,null);
assert.equal(sandboxTicket.brCode,'','sandbox ticket must veto even a valid BR Code');
currentOrder={...pendingBeforeTicketTest,transactions:{payments:[
  {...pendingBeforeTicketTest.transactions.payments[0],payment_method:{
    ...pendingBeforeTicketTest.transactions.payments[0].payment_method,
    ticket_url:'https://example.invalid/redirect'}}]}};
const foreignTicket=await ctx.live.check(db,actorId,{orderId});
assert.equal(foreignTicket.paymentLinkUrl,null);
assert.equal(foreignTicket.brCode,'','foreign ticket must veto payment display');
currentOrder=pendingBeforeTicketTest;
await assert.rejects(()=>ctx.live.check(db,'22222222-2222-4222-8222-222222222222',{orderId}),
  e=>e.code==='FINANCE_LAB_LIVE_ORDER_NOT_OWNED');
let proof=rows.find(x=>x.action==='finance_lab_live_pix_created');
let auditCalls=0;
const hookCtx=vm.createContext({
  Deno:ctx.Deno,Date,Number,Boolean,String,Array,Set,
  mercadoPagoConfigured:ctx.mercadoPagoConfigured,
  moneyToCents:ctx.moneyToCents,
  billingEvidenceHash:async s=>hash(s),
  fetchProviderOrder:async()=>({response:{ok:true},data:currentOrder}),
  json:(v,s)=>({status:s,body:v})
});
vm.runInContext(hookSource+';this.ingestLab=handleFinancialLabLiveOrder;',hookCtx);
const handled=await hookCtx.ingestLab(db,orderId,proof);
assert.equal(handled.status,200);
assert.equal(handled.body.signatureVerified,true);
assert.equal(handled.body.providerProcessed,false);
assert.equal(handled.body.financialMutationAttempted,false);
assert.equal(rows.length,3);
let evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'pending',
  'signed pending webhook is not a paid receipt');
await hookCtx.ingestLab(db,orderId,proof);
assert.equal(rows.length,3,'signed webhook retry must be idempotent');
currentOrder={...currentOrder,status:'processed',status_detail:'accredited',
  transactions:{payments:[{...currentOrder.transactions.payments[0],
    status:'processed',status_detail:'accredited'}]}};
const approved=await hookCtx.ingestLab(db,orderId,proof);
assert.equal(approved.body.providerProcessed,true);
assert.equal(rows.length,4);
evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'psp_processed',
  'same actor and exact original amount show signed PSP-paid evidence');
assert.equal(evidenceView.recent[0].settlementVerified,false,
  'PSP processing alone cannot attest bank settlement');
assert.ok(evidenceView.recent[0].webhookObservedAt);
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.providerProcessed,true);
assert.equal(checked.webhookProcessed,true);
assert.equal(checked.webhookSeen,true);
assert.equal(checked.settlementVerified,false);
assert.equal(checked.credited,false);
// V1.926: an unrelated administrator's later callback must not override
// this owner's authenticated event, nor may an invalid local callback prove pay.
const fakeCallback={id:'890ad11e-1d6d-4fc9-8f2e-111122223333',
  actor_user_id:'22222222-2222-4222-8222-222222222222',
  action:'finance_lab_live_pix_webhook',target_id:orderId,
  created_at:new Date(Date.now()+3000).toISOString(),
  metadata:{signed:true,mode:'live',provider:'mercadopago',amountCents:200,
    providerProcessed:true,reversal:false,
    orderStatus:'processed',paymentStatus:'processed'}};
rows.push(fakeCallback);
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,true,'other actors cannot supersede own signed proof');
rows.pop();
fakeCallback.actor_user_id=actorId;
fakeCallback.metadata.signed=false;
rows.push(fakeCallback);
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,false,'unsigned newest callback cannot claim signed payment');
assert.equal(checked.webhookSeen,false,'unverified callbacks are not authenticated evidence');
fakeCallback.metadata.signed=true;
fakeCallback.metadata.amountCents=300;
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,false,'different amount cannot prove original Pix');
fakeCallback.metadata.amountCents=200;
fakeCallback.metadata.provider='another_provider';
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,false,'foreign provider cannot prove Mercado Pago Pix');
fakeCallback.metadata.provider='mercadopago';
fakeCallback.metadata.orderStatus='action_required';
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,false,'pending webhook cannot prove paid Pix');
fakeCallback.metadata.orderStatus='processed';
fakeCallback.created_at=new Date(Date.now()-300000).toISOString();
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,false,'callback predating Pix creation is invalid');
rows.pop();
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.webhookProcessed,true,'the original valid signed event remains verifiable');
currentOrder={...currentOrder,transactions:{...currentOrder.transactions,
  refunds:[{id:'RF-1',amount:'1.00',status:'processed'}]}};
const reversed=await hookCtx.ingestLab(db,orderId,proof);
assert.equal(reversed.body.reversalObserved,true);
assert.equal(reversed.body.providerProcessed,false);
evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'reversal',
  'later signed reversal supersedes earlier paid webhook');
checked=await ctx.live.check(db,actorId,{orderId});
assert.equal(checked.brCode,'','reversed Pix must not expose a payable code');
assert.equal(checked.reversalObserved,true);
assert.equal(checked.providerProcessed,false);
assert.equal(checked.webhookProcessed,false,'newest refund evidence outranks prior signed paid webhook');
assert.equal(checked.settlementVerified,false);
assert.equal(checked.credited,false);
currentOrder={...currentOrder,external_reference:'OTHER'};
const mismatch=await hookCtx.ingestLab(db,orderId,proof);
assert.equal(mismatch.status,409);
assert.equal(rows.length,5);
assert.equal(providerCalls.filter(x=>x.method==='POST').length,2);
const webhookEvidenceBefore=rows.length;
rows.push({id:'9f98a4ce-8e77-4b33-a357-112233445566',
  actor_user_id:actorId,action:'finance_lab_live_pix_webhook',
  target_id:orderId,created_at:new Date(Date.now()+3000).toISOString(),
  metadata:{signed:false,mode:'live',provider:'mercadopago',
    amountCents:200,providerProcessed:true,reversal:false,
    orderStatus:'processed',paymentStatus:'processed'}});
evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'unverified',
  'newer unsigned snapshot cannot be ignored to show stale paid evidence');
rows[rows.length-1].metadata.signed=true;
rows[rows.length-1].metadata.amountCents=999;
evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'unverified',
  'signed audit with different amount cannot prove a payment');
rows[rows.length-1].actor_user_id='22222222-2222-4222-8222-222222222222';
evidenceView=await ctx.live.ready(db,actorId);
assert.equal(evidenceView.recent[0].webhookEvidence,'reversal',
  'cross-admin webhook must not contaminate this history');
assert.equal(rows.length,webhookEvidenceBefore+1);
assert.equal(providerCalls.filter(x=>x.method==='POST').length,2,
  'history reconciliation remains read-only and never creates Pix');

// Production Orders may omit live_mode; explicit false still blocks.
rows=[];operations=[];providerCalls=[];
const recoveryReference='tamao-finlab-live-'+hash('unpaid-existing-order').slice(0,40);
await db.from('platform_admin_audit').insert({
  id:'11111111-1111-4111-8111-111111111111',
  actor_user_id:actorId,action:'finance_lab_live_pix_intent',
  target_type:'financial_lab_live',target_id:recoveryReference,
  metadata:{provider:'mercadopago',mode:'live',amountCents:200}
});
currentOrder=getOrder(recoveryReference);
delete currentOrder.live_mode; // official automatic Orders responses may omit
searchItems=[{id:orderId,external_reference:recoveryReference}];
assert.equal((await ctx.live.recover(db,'22222222-2222-4222-8222-222222222222')).found,false,
  'another admin must not recover this payment');
let recovered=await ctx.live.recover(db,actorId);
assert.equal(recovered.ok,true);
assert.equal(recovered.found,true);
assert.equal(recovered.recovered,true);
assert.equal(recovered.orderId,orderId);
assert.equal(recovered.brCode,'VALID_DUMMY_QR');
assert.equal(recovered.settlementVerified,false);
assert.equal(recovered.credited,false);
assert.equal(providerCalls.every(x=>x.method==='GET'),true,
  'recovery must never POST a new payment order');
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,1);
recovered=await ctx.live.recover(db,actorId);
assert.equal(recovered.alreadyBound,true,'recovery must not duplicate PSP audit');
assert.equal(recovered.brCode,'VALID_DUMMY_QR',
  'a previously recovered pending Pix must reopen with its same validated BR Code');
assert.equal(recovered.orderStatus,'action_required');
assert.equal(recovered.paymentStatus,'action_required');
assert.equal(recovered.readOnlyProvider,true);
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,1);
// Clear only the created proof to simulate an interrupted first issuance.
rows=rows.filter(x=>x.action!=='finance_lab_live_pix_created');
currentOrder={...getOrder(recoveryReference),live_mode:false};
await assert.rejects(()=>ctx.live.recover(db,actorId),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED',
  'explicit sandbox must fail closed');
currentOrder=getOrder(recoveryReference);
delete currentOrder.live_mode;
currentOrder.transactions.payments[0].payment_method.ticket_url=
  'https://www.mercadopago.com.br/sandbox/payments/123/ticket';
await assert.rejects(()=>ctx.live.recover(db,actorId),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED',
  'sandbox ticket must never be emitted as live Pix');
currentOrder=getOrder(recoveryReference);
delete currentOrder.live_mode;
currentOrder.transactions.payments[0].amount='3.00';
await assert.rejects(()=>ctx.live.recover(db,actorId),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED');
currentOrder=getOrder(recoveryReference);
searchItems=[{id:orderId,external_reference:recoveryReference},
  {id:'ORD02ANOTHERORDERID',external_reference:recoveryReference}];
assert.equal((await ctx.live.recover(db,actorId)).found,false,
  'multiple orders with the same reference must not be ambiguously selected');
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,0);
assert.equal(providerCalls.every(x=>x.method==='GET'),true);
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,0);
const callsBefore=providerCalls.length;
const byId=await ctx.live.recover(db,actorId,{orderId});
assert.equal(byId.recovered,true);
assert.equal(byId.orderId,orderId);
assert.equal(byId.amountCents,200);
assert.equal(byId.credited,false);
assert.equal(providerCalls.length,callsBefore+1,'known order ID performs only one direct GET');
assert.equal(providerCalls.at(-1).path,'/v1/orders/'+orderId);
assert.equal(providerCalls.at(-1).method,'GET');
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,1);
rows=rows.filter(x=>x.action!=='finance_lab_live_pix_created');
currentOrder={...getOrder('different-reference')};
await assert.rejects(()=>ctx.live.recover(db,actorId,{orderId}),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED',
  'arbitrary order ID with another reference is not ownership proof');
currentOrder=getOrder(recoveryReference);
currentOrder.total_amount='3.00';
await assert.rejects(()=>ctx.live.recover(db,actorId,{orderId}),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED',
  'same reference with wrong value must be rejected');
currentOrder=getOrder(recoveryReference);
currentOrder.live_mode=false;
await assert.rejects(()=>ctx.live.recover(db,actorId,{orderId}),
  e=>e.code==='FINANCE_LAB_LIVE_RECOVERY_NOT_VERIFIED',
  'explicit sandbox response must be refused for direct order ID');
assert.equal(rows.filter(x=>x.action==='finance_lab_live_pix_created').length,0);
assert.equal(providerCalls.every(x=>x.method==='GET'),true);
assert.match(ui,/adminFinanceLabLiveRecoverByIdFromUi/);
assert.match(ui,/Consultar Pix existente pelo ID/);

assert.match(ui,/adminFinanceLabLiveRecoverFromUi/);
assert.match(ui,/Recuperar Pix real já emitido/);
assert.match(edge,/action==="finance-lab-live-recover"/);

// QR artwork is computed LOCALLY from exactly the same BR Code that a bank
// receives in copy/paste. No remote image endpoint and no third-party script.
const qrVendor=read('js/qr-generator.js');
assert.match(qrVendor,/Copyright \(c\) 2009 Kazuhiko Arase/);
assert.match(qrVendor,/MIT License/);
const qrContext=vm.createContext({URL});
vm.runInContext(qrVendor,qrContext);
assert.equal(typeof qrContext.qrcode,'function');
const samplePix='00020101021226840014br.gov.bcb.pix2562pix.example.invalid/id/12345678901052040000530398654042.005802BR5920TAMAO HOMOLOGACAO6009SAO GABRIEL62070503***6304ABCD';
const img=qrContext.qrcode(0,'M');
img.addData(samplePix,'Byte');img.make();
const svg=img.createSvgTag({cellSize:4,margin:16,scalable:true});
assert.match(svg,/^<svg\b/);
assert.match(svg,/<path\b/);
assert.ok(img.getModuleCount()>20,'QR encodes complete payment payload');
assert.ok(img.isDark(0,0)===true,'QR matrix includes finder patterns');
const qrHelperStart=ui.indexOf('let adminFinanceLabQrLoader=null;');
const qrHelperEnd=ui.indexOf('// REAL Pix is operator-initiated only.',qrHelperStart);
assert.ok(qrHelperStart>0&&qrHelperEnd>qrHelperStart);
vm.runInContext(ui.slice(qrHelperStart,qrHelperEnd)+
  ';this.renderCode=adminFinanceLabLiveQrBlock;this.isPayable=adminFinanceLabLiveIsPayable;this.originalTicket=adminFinanceLabLiveOriginalTicketUrl;',qrContext);
const generated=qrContext.renderCode({brCode:samplePix});
assert.match(generated,/<svg\b/);
assert.match(generated,/QR Code Pix REAL/);
assert.doesNotMatch(generated,/<script|<img\\b|<iframe\\b|<object\\b/i);
assert.ok(generated.includes('xmlns="http://www.w3.org/2000/svg"'));
assert.equal(qrContext.renderCode({brCode:''}),'',
  'a nonpayable/empty Pix has no QR');

const fixedNow=Date.parse('2026-10-27T12:00:00Z');
const validOrder={mode:'live',orderId:'ORD01LIVEFINLAB00000012',
  brCode:samplePix,expiresAt:'2026-10-27T12:03:00Z'};
assert.equal(qrContext.isPayable(validOrder,null,fixedNow),true,
  'original verified Pix is displayable while valid');
assert.equal(qrContext.isPayable({...validOrder,expiresAt:'2026-10-27T12:00:45Z'},null,fixedNow),false,
  'hide QR and copy/paste inside the last 60 seconds');
assert.equal(qrContext.isPayable({...validOrder,expiresAt:''},null,fixedNow),false,
  'never display an undated payment QR');
assert.equal(qrContext.isPayable(validOrder,{orderId:validOrder.orderId,
  orderStatus:'processed',paymentStatus:'processed'},fixedNow),false,
  'a completed order must not retain a payment QR');
assert.equal(qrContext.isPayable(validOrder,{orderId:validOrder.orderId,
  orderStatus:'action_required',paymentStatus:'action_required',
  reversalObserved:true},fixedNow),false,
  'a reversed order must never show a QR');
assert.match(ui,/adminFinanceLabLiveScheduleExpiry\(lab\.live\)/,
  'schedule hide even without manual refresh');
assert.match(ui,/state\.live&&adminFinanceLabLiveIsPayable\(state\.live,state\.liveStatus\)/);
assert.match(ui,/adminFinanceLabLoadQrEncoder\(\)/);
assert.match(ui,/Abrir Pix \/ consultar ordem/);
const linkOrder={mode:'live',orderId:'ORD01LIVEFINLAB00000012',
  expiresAt:'2026-10-27T12:03:00Z',
  paymentLinkUrl:'https://www.mercadopago.com.br/payments/ticket'};
assert.equal(qrContext.originalTicket(linkOrder,null,fixedNow),linkOrder.paymentLinkUrl);
assert.equal(qrContext.originalTicket({...linkOrder,
  paymentLinkUrl:'https://mercadopago.com.br.evil.invalid/unsafe'},null,fixedNow),'');
assert.equal(qrContext.originalTicket({...linkOrder,
  paymentLinkUrl:'https://www.mercadopago.com.br/sandbox/payments/ticket'},null,fixedNow),'');
assert.equal(qrContext.originalTicket(linkOrder,{...linkOrder,
  orderStatus:'processed',paymentStatus:'processed'},fixedNow),'');
assert.equal(qrContext.originalTicket({...linkOrder,expiresAt:'2026-10-27T12:00:20Z'},
  null,fixedNow),'');
assert.match(ui,/Abrir QR Code oficial no Mercado Pago/);
assert.match(ui,/Tentar desenhar QR novamente/);
assert.match(ui,/Emissões reais auditadas<\/h4>/);
assert.match(ui,/adminFinanceLabLiveHistoryLabel/);
assert.match(ui,/Último webhook assinado: pagamento processado no PSP/);
assert.match(ui,/reversão ou estorno observado no webhook/);
assert.match(ui,/Consultar situação atual/);
assert.match(ui,/Atualizar emissões/);
assert.match(ui,/adminFinanceLabLiveReadinessFromUi\(\)\.catch\(\(\)=>\{\}\)/,
  'open lab should fetch original issued orders without POST');
const portalBuild=read('scripts/build-live-portals.mjs');
assert.doesNotMatch(portalBuild,/if\(role!=='admin'\)fs\.rmSync\(path\.join\(target,'js','qr-generator\.js'\)/,'every portal ships the local QR encoder');
assert.match(ui,/adminFinanceLabLiveCheckFromUi/);

console.log('PASS Admin REAL Pix laboratory: explicit superadmin consent, 1-5 BRL, locked creation, deterministic idempotency, signed callback audit, order readback, reversal quarantine, zero credits, lost-response recovery, no duplicate PSP charge.');
