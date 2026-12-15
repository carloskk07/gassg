import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {platformReleasedNetEvidence,readPlatformNetEvidence} from '../supabase/functions/_shared/platform-net-evidence.js';
import {reconcilePlatformReceipts} from '../supabase/functions/coupon-net-auto/platform-receipts.js';
const copy=x=>structuredClone(x),nowMs=Date.parse('2026-11-15T14:00:00Z');
const receipt={kind:'billing',resource_id:'11111111-1111-4111-8111-111111111111',
 business_status:'completed',gross_cents:1990,external_reference:'billing-original-reference',
 provider_order_id:'ORD-original',provider_payment_id:'PAY-original',
 paid_at:'2026-11-14T22:25:00Z',reversed:false};
const payment={id:123456789,collector_id:98765432,live_mode:true,
 external_reference:receipt.external_reference,currency_id:'BRL',payment_method_id:'pix',
 payment_type_id:'bank_transfer',status:'approved',status_detail:'accredited',
 date_approved:'2026-11-13T10:00:00Z',money_release_status:'released',money_release_date:'2026-11-13T10:00:05Z',
 transaction_amount:19.90,transaction_amount_refunded:0,refunds:[],chargebacks:[],
 transaction_details:{net_received_amount:19.70,total_paid_amount:19.90},
 point_of_interaction:{references:[{id:receipt.provider_order_id}],transaction_data:{e2e_id:'original-e2e'}}};
const order={id:receipt.provider_order_id,user_id:98765432,live_mode:true,status:'processed',
 external_reference:receipt.external_reference,total_amount:'19.90',currency_id:'BRL',transactions:{
 payments:[{id:receipt.provider_payment_id,amount:'19.90',status:'approved',
  payment_method:{id:'pix',type:'bank_transfer',e2e_id:'original-e2e'}}],refunds:[],chargebacks:[]}};
const cols='DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,CURRENCY';
const line=(ref=receipt.external_reference)=>`2026-11-13T10:00:05Z,123456789,${ref},release,payment,19.70,0.00,19.90,BRL`;
const base={receipt,sellerId:'98765432',order,payments:[payment],reports:[{fileName:'tamao-release-test.csv',csv:cols+'\n'+line()}],nowMs};
assert.equal(platformReleasedNetEvidence(base).netCents,1970);
assert.equal(platformReleasedNetEvidence({...base,receipt:{...receipt,kind:'mobility'}}).eligible,true);
const ads=copy(base);ads.receipt.kind='advertising';ads.receipt.provider_order_id=null;ads.receipt.provider_payment_id=String(payment.id);ads.order=null;
assert.equal(platformReleasedNetEvidence(ads).eligible,true);
// A local acknowledgement may lag the real release by days. The authenticated
// approval is the chronology anchor; it is never derived from local ACK time.
for(const change of [
 x=>x.receipt.kind='merchant_sale',x=>x.receipt.reversed=true,x=>x.receipt.gross_cents++,
 x=>x.sellerId='77777777',x=>x.payments=[],x=>x.payments=null,
 x=>x.order.user_id=77777777,x=>x.order.id='different',x=>x.order.external_reference='different',
 x=>x.order.transactions.payments[0].amount='19.89',x=>x.order.transactions.payments[0].status_detail='partially_refunded',
 x=>x.order.transactions.refunds.push({id:'refund'}),x=>x.order.live_mode=false,
 x=>x.payments[0].live_mode=false,x=>x.payments[0].collector_id=77777777,
 x=>x.payments[0].external_reference='different',x=>x.payments[0].currency_id='USD',
 x=>x.payments[0].status='pending',x=>x.payments[0].money_release_status='pending',
 x=>x.payments[0].transaction_amount_refunded=0.01,x=>x.payments[0].refunds.push({id:1}),
 x=>x.payments[0].chargebacks.push({id:1}),x=>x.payments[0].transaction_details.net_received_amount=19.69,
 x=>x.payments[0].point_of_interaction.references=[],
 x=>x.payments[0].point_of_interaction.transaction_data.e2e_id='different',
 x=>x.payments[0].date_approved='2026-11-14T12:00:00Z',
 x=>x.reports[0].csv=x.reports[0].csv.replace('19.70','19.69'),
 x=>x.reports[0].csv=x.reports[0].csv.replace('0.00','0.01'),
 x=>x.reports[0].fileName='../unsafe.csv',x=>x.reports[0].csv+='\n'+line(),
 x=>x.reports.push({fileName:'other-release-test.csv',csv:cols+'\n'+line().replace('10:00:05','10:00:06')})
]){
 const changed=copy(base);change(changed);
 assert.equal(platformReleasedNetEvidence(changed).eligible,false,change.toString());
}
for(const type of ['refund','chargeback','mediation','new_provider_type']){
 const changed=copy(base);changed.reports[0].csv+=`\n2026-11-14T10:00:00Z,123456789,${receipt.external_reference},${type},debit,0.00,1.00,1.00,BRL`;
 assert.equal(platformReleasedNetEvidence(changed).eligible,false,type);
 const other=copy(base);other.reports.push({fileName:'second-release-test.csv',csv:cols+changed.reports[0].csv.slice(changed.reports[0].csv.lastIndexOf('\n'))});
 assert.equal(platformReleasedNetEvidence(other).eligible,false,'separate report '+type);
}
const wrongAd=copy(ads);wrongAd.receipt.provider_payment_id='555555555';
assert.equal(platformReleasedNetEvidence(wrongAd).eligible,false);
const calls=[];
const deps={sellerId:'98765432',providerGet:async path=>{calls.push(path);return path.includes('/orders/')?order:payment},
 getReports:async()=>({complete:true,files:['tamao-release-test.csv']}),getCsv:async()=>base.reports[0].csv};
assert.equal((await readPlatformNetEvidence(receipt,deps)).status,'net_verified');
assert(calls.every(p=>p.startsWith('/v1/orders/')||p.startsWith('/v1/payments/')));
assert.equal((await readPlatformNetEvidence({...receipt,reversed:true},{providerGet(){throw Error('no provider request')}})).status,'reversed');
assert.equal((await readPlatformNetEvidence(receipt,{...deps,getReports:async()=>({complete:false,reason:'INCOMPLETE'})})).status,'coverage_incomplete');
assert.equal((await readPlatformNetEvidence(receipt,{...deps,getReports:async()=>({complete:true,files:[]})})).status,'awaiting_report');
const historical={...receipt,recorded_evidence_reference:'mp-release:tamao-release-test.csv:123456789',recorded_report_sha256:'a'.repeat(64)};
const revisit={...deps,sha256:async()=> 'a'.repeat(64),getReports:async()=>{throw Error('must not scan growing account history')}};
assert.equal((await readPlatformNetEvidence(historical,revisit)).status,'net_verified');
assert.equal((await readPlatformNetEvidence(historical,{...revisit,sha256:async()=> 'b'.repeat(64)})).status,'requires_review');
assert.equal((await readPlatformNetEvidence({...historical,recorded_evidence_reference:'mp-release:../../unsafe.csv:123456789'},revisit)).status,'requires_review');

let writes=0;
const client={rpc:async(name,args)=>{
 if(name==='platform_receipt_net_pending')return {data:[receipt]};
 assert.equal(name,'platform_receipt_net_record');writes++;
 assert.equal(args.p_evidence.netCents,1970);assert.equal(args.p_evidence.externalReference,receipt.external_reference);
 return {data:{ok:true,source:'platform_receipt_net_evidence',status:'net_verified',moneyMoved:false,entitlementsChanged:false}};
}};
const machine={...deps,client,providerGet:async path=>path==='/users/me'?{id:98765432}:deps.providerGet(path),sha256:async()=> 'a'.repeat(64)};
let result=await reconcilePlatformReceipts({...machine,inspect:true});
assert.equal(writes,0);assert.equal(result.registered,1);assert.equal(result.readOnly,true);
result=await reconcilePlatformReceipts(machine);assert.equal(writes,1);assert.equal(result.moneyMoved,false);
assert(!JSON.stringify(result).includes(receipt.external_reference));assert(!JSON.stringify(result).includes('123456789'));
const admin=fs.readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
const cut=name=>{const start=admin.indexOf('function '+name+'(');return admin.slice(start,admin.indexOf('\n}',start)+2)};
const ctx=vm.createContext({adminMoney:v=>'R$ '+(v/100).toFixed(2),esc:v=>String(v??'').replaceAll('<','&lt;'),formatDateTime:v=>v});
vm.runInContext(cut('adminPlatformReceiptsValid')+'\n'+cut('adminPlatformReceiptsView')+'\nthis.valid=adminPlatformReceiptsValid;this.view=adminPlatformReceiptsView;',ctx);
const summary={source:'platform_receipt_net_summary',readOnly:true,moneyMoved:false,merchantFundsIncluded:false,
 accountBalanceVerified:false,generatedAt:new Date().toISOString(),totalCount:1,returnedCount:1,truncated:false,
 kindTotals:Object.fromEntries(['billing','coupon','mobility','advertising'].map(k=>[k,{count:k==='billing'?1:0,grossCents:k==='billing'?1990:0,
  verifiedCount:k==='billing'?1:0,verifiedNetCents:k==='billing'?1970:0,reversedCount:0,pendingCount:0}])),
 rows:[{kind:'billing',resourceId:receipt.resource_id,grossCents:1990,paidAt:receipt.paid_at,
  netStatus:'net_verified',netCents:1970,verifiedAt:receipt.paid_at,evidenceReference:'mp-release:<unsafe>.csv:123456789'}]};
assert.equal(ctx.valid(summary),true);assert(ctx.view(summary).includes('R$ 19.70'));
assert(!ctx.view(summary).includes('<unsafe>'));assert(ctx.view(summary).includes('Vendas recebidas diretamente pelas revendas'));
for(const mutate of [x=>x.merchantFundsIncluded=true,x=>x.accountBalanceVerified=true,x=>x.totalCount++,
 x=>x.rows[0].netCents=3000,x=>x.kindTotals.billing.verifiedNetCents=3000,x=>x.rows[0].evidenceReference=null]){
 const bad=copy(summary);mutate(bad);assert.equal(ctx.valid(bad),false);
}
const reversed=copy(summary);reversed.rows[0].netStatus='reversed';reversed.kindTotals.billing.verifiedCount=0;
reversed.kindTotals.billing.reversedCount=1;reversed.kindTotals.billing.verifiedNetCents=0;
assert(ctx.view(reversed).includes('Líquido anterior à revisão/estorno'));assert(ctx.valid(reversed));

// Consolidate all classified receipts, never just the visible sample or gross minus net.
const allKinds=copy(summary);
allKinds.totalCount=35;allKinds.returnedCount=30;allKinds.truncated=true;
allKinds.kindTotals.billing={count:10,grossCents:10000,verifiedCount:8,verifiedNetCents:7800,reversedCount:1,pendingCount:1};
allKinds.kindTotals.coupon={count:10,grossCents:20000,verifiedCount:7,verifiedNetCents:13000,reversedCount:1,pendingCount:2};
allKinds.kindTotals.mobility={count:5,grossCents:10000,verifiedCount:3,verifiedNetCents:5800,reversedCount:0,pendingCount:2};
allKinds.kindTotals.advertising={count:10,grossCents:30000,verifiedCount:7,verifiedNetCents:20000,reversedCount:2,pendingCount:1};
allKinds.rows=Array.from({length:30},(_,i)=>({...summary.rows[0],resourceId:'11111111-1111-4111-8111-'+String(i).padStart(12,'0')}));
assert.equal(ctx.valid(allKinds),true);
const consolidated=ctx.view(allKinds);
assert.match(consolidated,/Bruto histórico registrado<\/small><strong>R\$ 700\.00/);
assert.match(consolidated,/Líquido liberado e conferido<\/small><strong>R\$ 466\.00/);
assert.match(consolidated,/Aguardando comprovação<\/small><strong>6<\/strong>/);
assert.match(consolidated,/Estornados ou em revisão<\/small><strong>4<\/strong>/);
assert.match(consolidated,/71,4%/);
assert.match(consolidated,/Não some com o histórico de taxas e pacotes/);
const empty=copy(summary);empty.totalCount=0;empty.returnedCount=0;empty.rows=[];
for(const k of Object.keys(empty.kindTotals))empty.kindTotals[k]={count:0,grossCents:0,verifiedCount:0,verifiedNetCents:0,reversedCount:0,pendingCount:0};
assert.match(ctx.view(empty),/Sem recebimentos para medir/);
const overflow=copy(summary);
overflow.kindTotals.billing.grossCents=Number.MAX_SAFE_INTEGER;
overflow.kindTotals.coupon.grossCents=Number.MAX_SAFE_INTEGER;
assert.match(ctx.view(overflow),/limite de cálculo seguro excedido/);


let exportRole='finance',exportReady=true,downloads=0,revocations=0,createdBlobs=[],messages=[];
const exportRuntime={section:'finance',financeHistory:{data:{platformReceipts:allKinds},loading:false,error:null,checkedAt:new Date().toISOString()}};
const exportCtx=vm.createContext({
 adminReady:()=>exportReady,adminRuntime:exportRuntime,
 adminRoleCanSection:section=>section==='finance'&&['finance','superadmin'].includes(exportRole),
 adminCurrentRole:()=>exportRole,adminFinanceHistoryIsFresh:state=>Boolean(state?.data&&Date.now()-Date.parse(state.checkedAt)<600000),
 toast:s=>messages.push(s),Blob,
 URL:{createObjectURL:blob=>{createdBlobs.push(blob);return 'blob:test-report'},revokeObjectURL:url=>{assert.equal(url,'blob:test-report');revocations++}},
 document:{createElement:tag=>{assert.equal(tag,'a');return {click(){assert.equal(this.href,'blob:test-report');assert.match(this.download,/^tamao-recebimentos-\d{4}-\d{2}-\d{2}\.csv$/);downloads++},remove(){}}},body:{appendChild(){}}},
 setTimeout:fn=>fn()
});
vm.runInContext(['adminPlatformReceiptsValid','adminPlatformReceiptsCsv','adminDownloadPlatformReceiptsCsv'].map(cut).join('\n')+'\nthis.csv=adminPlatformReceiptsCsv;this.download=adminDownloadPlatformReceiptsCsv;',exportCtx);
const csv=exportCtx.csv(allKinds);
assert.ok(csv.startsWith('\uFEFFfonte;gerado_em_utc;modalidade;'));
assert.equal(csv.trim().split('\r\n').length,5);
assert.match(csv,/Planos e taxas de revendas;10;10000;8;7800;1;1;historico integral por modalidade;nao;nao/);
assert.match(csv,/Publicidade;10;30000;7;20000;1;2;historico integral por modalidade;nao;nao/);
assert.doesNotMatch(csv,/11111111|unsafe|mp-release:|original-reference/);
assert.equal(exportCtx.csv({...allKinds,merchantFundsIncluded:true}),null);
assert.match(ctx.view(summary,true),/onclick='adminDownloadPlatformReceiptsCsv\(\)' >Exportar CSV/);
assert.match(ctx.view(summary,false),/onclick='adminDownloadPlatformReceiptsCsv\(\)' disabled>Exportar CSV/);
assert.equal(exportCtx.download(),true);
assert.equal(downloads,1);assert.equal(revocations,1);
assert.equal(createdBlobs[0].type,'text/csv;charset=utf-8');
assert.equal(await createdBlobs[0].text(),csv.replace(/^\uFEFF/,''));
exportRuntime.financeHistory.error='falha de consulta';
assert.equal(exportCtx.download(),false);
exportRuntime.financeHistory.error=null;exportRuntime.financeHistory.checkedAt='2000-01-01T00:00:00Z';
assert.equal(exportCtx.download(),false);
exportRuntime.financeHistory.checkedAt=new Date().toISOString();
exportRole='operations';assert.equal(exportCtx.download(),false);
exportRole='finance';exportRuntime.section='growth';assert.equal(exportCtx.download(),false);
exportRuntime.section='finance';exportReady=false;assert.equal(exportCtx.download(),false);
assert.equal(downloads,1,'stale or unauthorized exports must not trigger browser download');

console.log('PASS: platform NET binds receiver, Orders, Pix, numeric Payments, report and real gross/net; reversals/conflicts fail closed; inspection writes nothing; scoped Admin readback.');

 // Studio is an independent direct Payments receipt, never an advertising
 // receipt or a merchant-owned order. It shares the existing CSV authority.
 const studio=copy(ads);
 studio.receipt={...studio.receipt,kind:'studio_premium',business_status:'confirmed',external_reference:'tamao-studio-premium-11111111111141118111111111111111',paid_at:payment.date_approved};
 studio.payments[0].external_reference=studio.receipt.external_reference;
 studio.reports[0].csv=cols+'\n'+line(studio.receipt.external_reference);
 assert.equal(platformReleasedNetEvidence(studio).netCents,1970);
 for(const change of [
  x=>x.receipt.provider_order_id='ORD-unrelated',x=>x.receipt.provider_payment_id='555555555',
  x=>x.receipt.external_reference='advertising-original',x=>x.receipt.paid_at='2026-11-13T10:00:01Z',
  x=>x.payments[0].money_release_date='2026-11-13T09:59:59Z',
  x=>x.payments[0].money_release_date='2026-11-15T14:00:01Z',
  x=>x.payments[0].transaction_amount_refunded=0.01,
  x=>x.reports[0].csv=x.reports[0].csv.replace('10:00:05','09:59:59'),
  x=>x.reports[0].csv=x.reports[0].csv.replace(/BRL$/,''),
  x=>x.reports[0].csv=x.reports[0].csv.replace('19.70','19.69'),
  x=>x.receipt.reversed=true
 ]){
  const bad=copy(studio);change(bad);assert.equal(platformReleasedNetEvidence(bad).eligible,false,change.toString());
 }
 const studioCalls=[];
 const studioDeps={sellerId:studio.sellerId,providerGet:async path=>{studioCalls.push(path);assert.equal(path,'/v1/payments/'+studio.receipt.provider_payment_id);return studio.payments[0];},getReports:async()=>({complete:true,files:[studio.reports[0].fileName]}),getCsv:async()=>studio.reports[0].csv};
 const studioProof=await readPlatformNetEvidence(studio.receipt,studioDeps);
 assert.equal(studioProof.status,'net_verified');assert.equal(studioProof.evidence.netCents,1970);assert.equal(studioCalls.length,1);
 assert.equal((await readPlatformNetEvidence({...studio.receipt,reversed:true},studioDeps)).status,'reversed');assert.equal(studioCalls.length,1);
 console.log('STUDIO_PREMIUM_NET_CANDIDATE_OK: canonical released report, exact approval, pinned payment and reference, BRL, no order alias or refunded funds');

import {reconcileStudioNetCandidate} from '../supabase/functions/_shared/studio-premium-net-reconcile-candidate-v1.mjs';
const netOwner='22222222-2222-4222-8222-222222222222';
const netArgs={enabled:true,orderId:studio.receipt.resource_id,ownerId:netOwner};
let netReads=0,netWrites=0,netFlags=0;
const netAccount={verifiedPlatform:true,sellerId:studio.sellerId,token:'fixture-only'};
const netContext={sellerId:studio.sellerId,receipt:studio.receipt};
const netDeps={
 loadContext:async args=>{assert.deepEqual(args,{p_order:netArgs.orderId,p_owner:netOwner});return netContext;},
 verifyAccount:async()=>({kind:'verified',account:netAccount}),
 providerGet:async(path,account)=>{assert.equal(account,netAccount);netReads++;return studioDeps.providerGet(path);},
 getReports:async(query,account)=>{assert.equal(account,netAccount);return studioDeps.getReports(query);},
 getCsv:async(name,account)=>{assert.equal(account,netAccount);return studioDeps.getCsv(name);},
 record:async args=>{netWrites++;assert.equal(args.p_order,netArgs.orderId);assert.equal(args.p_owner,netOwner);assert.equal(args.p_net,1970);assert.match(args.p_report_sha,/^[a-f0-9]{64}$/);return 'recorded';},
 flagReview:async()=>{netFlags++;return 'review';}
};
assert.deepEqual(await reconcileStudioNetCandidate({...netArgs,enabled:false}),{state:'disabled'});
assert.deepEqual(await reconcileStudioNetCandidate(netArgs,{...netDeps,loadContext:async()=>null}),{state:'unavailable'});
assert.deepEqual(await reconcileStudioNetCandidate(netArgs,{...netDeps,verifyAccount:async()=>({kind:'verified',account:{...netAccount,sellerId:'77777777'}})}),{state:'review'});
assert.equal(netReads,0);assert.equal(netWrites,0);
assert.deepEqual(await reconcileStudioNetCandidate(netArgs,netDeps),{state:'recorded'});
assert.equal(netReads,1);assert.equal(netWrites,1);
const netHistorical={...netContext,receipt:{...studio.receipt,recorded_evidence_reference:'mp-release:tamao-release-test.csv:123456789',recorded_report_sha256:'a'.repeat(64)}};
assert.deepEqual(await reconcileStudioNetCandidate(netArgs,{...netDeps,loadContext:async()=>netHistorical}),{state:'review'});
assert.equal(netFlags,1);assert.equal(netWrites,1);
assert.deepEqual(await reconcileStudioNetCandidate(netArgs,{...netDeps,loadContext:async()=>netHistorical,getCsv:async()=>{throw Error('transport');}}),{state:'provider_unavailable'});
assert.equal(netFlags,1);assert.equal(netWrites,1);
console.log('STUDIO_PREMIUM_NET_RECONCILIATION_OK: verified account, bound report, sanitized result, immutable hash conflict and retryable transport');

 // Previously verified reports can become unsafe even with the same CSV hash:
 // current PSP status, amount or identity may contradict the original evidence.
 const verifiedHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(studio.reports[0].csv))),x=>x.toString(16).padStart(2,'0')).join('');
 const validHistory={...netHistorical,receipt:{...netHistorical.receipt,recorded_report_sha256:verifiedHash}};
 for(const patch of [
  {transaction_amount_refunded:0.01},{collector_id:77777777},
  {status:'charged_back',status_detail:'reimbursed'},
  {transaction_details:{...studio.payments[0].transaction_details,net_received_amount:19.69}}
 ]){
  const before=netFlags;
  const r=await reconcileStudioNetCandidate(netArgs,{...netDeps,loadContext:async()=>validHistory,providerGet:async()=>({...studio.payments[0],...patch})});
  assert.deepEqual(r,{state:'review'});assert.equal(netFlags,before+1);assert.equal(netWrites,1);
 }
 const unrelated=studio.reports[0].csv.replace('123456789','555555555');
 let remoteQueries=0;
 const conflict=await readPlatformNetEvidence(studio.receipt,{...studioDeps,getCsv:async()=>unrelated,providerGet:async()=>{remoteQueries++;throw Error('unrelated payment read');}});
 assert.equal(conflict.status,'requires_review');assert.equal(conflict.reason,'MP_RELEASE_PAYMENT_IDS_AMBIGUOUS');assert.equal(remoteQueries,0);
 console.log('STUDIO_PREMIUM_NET_ADVERSE_RECHECK_OK: immutable report can coexist with adverse current payment, review stays durable, unrelated remote IDs never queried');

 // Realization is server gated and cannot use the initial receipt or a stale,
 // unverified historical status. The exact rechecked proof is passed to SQL.
 let realizationCalls=0,realizationRecords=0,lastProof=null;
 const realizationDeps={...netDeps,
  loadContext:async()=>validHistory,
  record:async proof=>{realizationRecords++;lastProof=proof;return 'replayed';},
  realize:async proof=>{assert.deepEqual(proof,lastProof);assert.equal(proof.p_report_sha,verifiedHash);realizationCalls++;return 'realized';}
 };
 assert.deepEqual(await reconcileStudioNetCandidate(netArgs,realizationDeps),{state:'replayed'});
 assert.equal(realizationCalls,0);
 const realizationArgs={...netArgs,realizationEnabled:true};
 assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,{...realizationDeps,loadContext:async()=>netContext,record:async()=> 'recorded'}),{state:'recorded'});
 assert.equal(realizationCalls,0);
 assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,realizationDeps),{state:'realized'});
 assert.equal(realizationCalls,1);assert.equal(realizationRecords,2);
 for(const state of ['awaiting_completion','awaiting_delivery','blocked','review','disabled']){
  assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,{...realizationDeps,realize:async()=>state}),{state});
 }
 assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,{...realizationDeps,record:async()=> 'review'}),{state:'review'});
 assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,{...realizationDeps,getCsv:async()=>{throw Error('transport');}}),{state:'provider_unavailable'});
 assert.equal(realizationCalls,1);
 assert.deepEqual(await reconcileStudioNetCandidate(realizationArgs,{...realizationDeps,providerGet:async()=>({...studio.payments[0],transaction_amount_refunded:0.01})}),{state:'review'});
 assert.equal(realizationCalls,1);
 console.log('STUDIO_PREMIUM_REALIZATION_RECHECK_OK: independent gates, exact fresh proof, no initial observation or adverse/transport result can realize');


 // A benefit recheck can only use fresh exact PSP and CSV proof of an
 // existing realized source. Never issue a new payment or authorize cash.
 let benefitCalls=0;
 const benefitArgs={...netArgs,benefitRecheckEnabled:true};
 const benefitDeps={...realizationDeps,recheckBenefits:async proof=>{
  assert.deepEqual(proof,lastProof);assert.equal(proof.p_report_sha,verifiedHash);
  benefitCalls++;
  return {state:'proof_rechecked',direct:'ready_for_release_review',pool:'terms_required',moneyMoved:false,redemptionAuthorized:false};
 }};
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,benefitDeps),{state:'proof_rechecked',direct:'ready_for_release_review',pool:'terms_required',moneyMoved:false,redemptionAuthorized:false});
 assert.equal(benefitCalls,1);
 assert.deepEqual(await reconcileStudioNetCandidate({...benefitArgs,realizationEnabled:true},benefitDeps),{state:'review'});
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,loadContext:async()=>netContext}),{state:'unavailable'});
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,record:async()=> 'recorded'}),{state:'review'});
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,getCsv:async()=>{throw Error('transport');}}),{state:'provider_unavailable'});
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,providerGet:async()=>({...studio.payments[0],transaction_amount_refunded:0.01})}),{state:'review'});
 assert.equal(benefitCalls,1);
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,recheckBenefits:async()=>({state:'proof_rechecked',direct:'ready_for_release_review',pool:'terms_required',moneyMoved:false,redemptionAuthorized:true})}),{state:'review'});
 assert.deepEqual(await reconcileStudioNetCandidate(benefitArgs,{...benefitDeps,recheckBenefits:async()=>({state:'proof_rechecked',direct:'paid',pool:'terms_required',moneyMoved:false,redemptionAuthorized:false})}),{state:'review'});
 console.log('STUDIO_PREMIUM_BENEFIT_PROVIDER_RECHECK_OK: exact replay, exclusive mode, adverse proof blocked, no release or fabricated state');


 // Allocation requires independent exact proof and cannot release funds.
 let allocationCalls=0;
 const allocationArgs={...netArgs,allocationEnabled:true};
 const allocationDeps={...realizationDeps,allocateBenefits:async proof=>{assert.deepEqual(proof,lastProof);allocationCalls++;return {state:'allocation_checked',pool:'pending',direct:'pending',moneyMoved:false,redemptionAuthorized:false};}};
 assert.deepEqual(await reconcileStudioNetCandidate(allocationArgs,allocationDeps),{state:'allocation_checked'});
 assert.deepEqual(await reconcileStudioNetCandidate({...allocationArgs,benefitRecheckEnabled:true},allocationDeps),{state:'review'});
 assert.deepEqual(await reconcileStudioNetCandidate(allocationArgs,{...allocationDeps,loadContext:async()=>netContext}),{state:'unavailable'});
 assert.deepEqual(await reconcileStudioNetCandidate(allocationArgs,{...allocationDeps,providerGet:async()=>({...studio.payments[0],transaction_amount_refunded:0.01})}),{state:'review'});
 assert.equal(allocationCalls,1);
 assert.deepEqual(await reconcileStudioNetCandidate(allocationArgs,{...allocationDeps,allocateBenefits:async()=>({state:'allocation_checked',pool:'pending',direct:'pending',moneyMoved:false,redemptionAuthorized:true})}),{state:'review'});
 console.log('STUDIO_WORKER_ALLOCATION_OK: fresh proof, exclusive phase, no redemption');
 // One server-selected page per invocation. Invalid or unordered pages fail
 // before the provider is contacted; no customer identifiers in diagnostics.
 const {runStudioReconcilePageCandidate,runStudioReconcileCycleCandidate}=await import('../supabase/functions/_shared/studio-premium-reconcile-page-candidate-v1.mjs');
 const workRow={orderId:netArgs.orderId,ownerId:netOwner};
 const workerDeps={...realizationDeps,loadPage:async p=>{assert.deepEqual(p,{p_phase:'net',p_after:null,p_limit:2});return {phase:'net',enabled:true,items:[workRow],hasMore:false,nextCursor:null};}};
 const workerResult=await runStudioReconcilePageCandidate({enabled:true,phase:'net'},workerDeps);
 assert.equal(workerResult.checked,1);assert.equal(workerResult.counts.replayed,1);assert.equal(workerResult.moneyMoved,false);
 assert.equal(JSON.stringify(workerResult).includes(netOwner),false);
 assert.equal((await runStudioReconcilePageCandidate({enabled:false,phase:'net'})).checked,0);
 const badPages=[
  {phase:'net',enabled:true,items:[workRow,workRow],hasMore:false,nextCursor:null},
  {phase:'net',enabled:true,items:[workRow],hasMore:true,nextCursor:workRow.orderId},
  {phase:'net',enabled:true,items:[workRow,workRow,workRow],hasMore:false,nextCursor:null}
 ];
 const beforeWork=netReads;
 for(const page of badPages)await assert.rejects(()=>runStudioReconcilePageCandidate({enabled:true,phase:'net'},{...workerDeps,loadPage:async()=>page}));
 assert.equal(netReads,beforeWork);
 const workRow2={orderId:'ffffffff-ffff-4fff-8fff-ffffffffffff',ownerId:netOwner};
 const secondPage=await runStudioReconcilePageCandidate({enabled:true,phase:'net'},{...workerDeps,loadPage:async()=>({phase:'net',enabled:true,items:[workRow,workRow2],hasMore:true,nextCursor:workRow2.orderId}),loadContext:async()=>null});
 assert.equal(secondPage.checked,2);assert.equal(secondPage.counts.unavailable,2);assert.equal(secondPage.nextCursor,workRow2.orderId);
 await assert.rejects(()=>runStudioReconcilePageCandidate({enabled:true,phase:'net',after:workRow.orderId},{...workerDeps,loadPage:async()=>({phase:'net',enabled:true,items:[workRow],hasMore:false,nextCursor:null})}));
 const leaseToken='44444444-4444-4444-8444-444444444444';
 let cycleSaves=0;
 const cycleDeps={...workerDeps,claim:async()=>({state:'claimed',phase:'net',token:leaseToken,after:null}),finish:async p=>{assert.deepEqual(p,{p_phase:'net',p_token:leaseToken,p_after:null,p_next:null,p_more:false});cycleSaves++;return 'saved';}};
 const cycle=await runStudioReconcileCycleCandidate({enabled:true,phase:'net'},cycleDeps);
 assert.equal(cycle.state,'completed');assert.equal(cycle.checked,1);assert.equal(JSON.stringify(cycle).includes(leaseToken),false);assert.equal(cycleSaves,1);
 assert.equal((await runStudioReconcileCycleCandidate({enabled:true,phase:'net'},{...cycleDeps,claim:async()=>({state:'busy'})})).state,'busy');
 await assert.rejects(()=>runStudioReconcileCycleCandidate({enabled:true,phase:'net'},{...cycleDeps,loadPage:async()=>{throw Error('interruption');}}));
 assert.equal(cycleSaves,1);
 assert.equal((await runStudioReconcileCycleCandidate({enabled:true,phase:'net'},{...cycleDeps,finish:async()=> 'stale'})).state,'stale');
 const allocationCycle=await runStudioReconcileCycleCandidate({enabled:true,phase:'allocation'},{...allocationDeps,claim:async()=>({state:'claimed',phase:'allocation',token:leaseToken,after:null}),loadPage:async p=>{assert.equal(p.p_phase,'allocation');return {phase:'allocation',enabled:true,items:[workRow],hasMore:false,nextCursor:null};},finish:async p=>{assert.equal(p.p_phase,'allocation');return 'saved';}});
 assert.equal(allocationCycle.state,'completed');assert.equal(allocationCycle.counts.allocation_checked,1);assert.equal(allocationCycle.redemptionAuthorized,false);
 const {runStudioCronCandidate}=await import('../supabase/functions/_shared/studio-premium-cron-adapter-candidate-v1.mjs');
 const cronEnv=k=>['STUDIO_PREMIUM_CRON_ENABLED','STUDIO_PREMIUM_PROVIDER_READ_ENABLED'].includes(k)?'true':undefined;
 const cronPhases=['net','realization','allocation','benefits'];
 let cronReads=0,cronRpc=[],cronPhase=null,cronNetOnly=false;
 let cronRows=cronPhases.map(phase=>({phase,lease_until:null,last_completed_at:null}));
 const cronClient={from(name){cronReads++;return {select(){return {eq(){return {single:async()=>({data:{net_enabled:true,realization_enabled:!cronNetOnly},error:null})};},limit:async()=>({data:cronRows,error:null})};}};},async rpc(name,p){cronRpc.push(name);if(name==='studio_premium_reconcile_claim_candidate_v1'){cronPhase=p.p_phase;return {data:{state:'claimed',phase:cronPhase,token:leaseToken,after:null}};}if(name==='studio_premium_reconcile_page_candidate_v1'){assert.equal(p.p_phase,cronPhase);assert.equal(p.p_limit,2);return {data:{phase:cronPhase,enabled:true,items:[],hasMore:false,nextCursor:null}};}if(name==='studio_premium_reconcile_finish_candidate_v1'){assert.equal(p.p_phase,cronPhase);return {data:'saved'};}throw Error('UNEXPECTED_RPC');}};
 const cronDeps={getEnv:cronEnv,client:cronClient,fetchImpl:async()=>{throw Error('EMPTY_PAGE_PROVIDER_ACCESS');}};
 assert.equal((await runStudioCronCandidate({...cronDeps,inspect:true})).state,'disabled');
 assert.equal((await runStudioCronCandidate({...cronDeps,getEnv:()=>undefined})).state,'disabled');
 assert.equal(cronReads,0);
 let cronResult=await runStudioCronCandidate(cronDeps);
 assert.equal(cronResult.state,'completed');assert.equal(cronPhase,'net');assert.equal(cronResult.checked,0);assert.equal(cronRpc.length,3);assert.equal(JSON.stringify(cronResult).includes(leaseToken),false);
 cronRows[0].last_completed_at=new Date().toISOString();cronRpc=[];
 cronResult=await runStudioCronCandidate(cronDeps);assert.equal(cronPhase,'realization');assert.equal(cronRpc.length,3);
 cronNetOnly=true;cronRpc=[];await runStudioCronCandidate(cronDeps);assert.equal(cronPhase,'net');assert.equal(cronRpc.length,3);
 cronRows[0].lease_until=new Date(Date.now()+60000).toISOString();cronRpc=[];assert.equal((await runStudioCronCandidate(cronDeps)).state,'busy');assert.equal(cronRpc.length,0);
 cronRows=[cronRows[0],cronRows[0]];assert.equal((await runStudioCronCandidate(cronDeps)).state,'unavailable');assert.equal(cronRpc.length,0);
 console.log('STUDIO_CRON_ADAPTER_OK: default closed, inspection isolated, one phase, fair rotation, lease and empty page');
 console.log('STUDIO_WORKER_BOUNDED_PAGE_OK: strict database page, no duplicate processing, aggregate-only diagnostics');

 // Studio Admin remains a default-disabled, strictly sanitized read-only route.
 {
 const {createStudioPremiumAdminHandler,validateStudioPremiumAdminSummary}=await import('../supabase/functions/_shared/studio-premium-admin-api-candidate-v1.mjs');
 const actor='33333333-3333-4333-8333-333333333333';
 const now=Date.now();
 const summary={source:'studio_premium_admin_candidate_v1',readOnly:true,moneyMoved:false,periodBasis:'order_created_at',
 from:new Date(now-30*86400000).toISOString(),to:new Date(now).toISOString(),currency:'BRL',microcentsPerCent:1000000,notBankBalance:true,
 controls:{checkout:false,delivery:false,net:false,realization:false,pool:false,redemption:false,directCommission:false},
 orders:{orders:1,orderedGrossCents:1990,confirmedOrders:1,confirmedGrossCents:1990,historicalVerifiedNetCents:1970,historicalRealizedNetCents:1970,currentlyRealizedNetCents:1970,blockedRealizedNetCents:0,reversedGrossCents:0,awaitingRelease:0,awaitingDelivery:0,awaitingCompletion:0,awaitingRecheck:0,reviewOrBlocked:0},
 pool:{sources:1,historicalMicrocents:197000000,pendingMicrocents:197000000,unallocatedMicrocents:0,reversedMicrocents:0,redeemableMicrocents:0,availableCents:0},direct:{awards:1,historicalCents:39,pendingCents:39,reversedCents:0,availableCents:0,policy:{configured:true,accrualEnabled:false,inviterBps:200,maturityDays:7,termsApproved:true}}};
 let reads=0,authCalls=0;
 const deps={enabled:true,authenticate:async()=>{authCalls++;return {id:actor,is_anonymous:false,email_confirmed_at:new Date(now-1000).toISOString()};},quota:async id=>assert.equal(id,actor),loadSummary:async args=>{reads++;assert.deepEqual(args,{p_actor:actor,p_days:30});return summary;}};
 const req=(body={days:30},origin='https://admin.tamao.com.br',token='Bearer fixture.token')=>new Request('https://example.invalid/admin',{method:'POST',headers:{Origin:origin,Authorization:token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await createStudioPremiumAdminHandler({...deps,enabled:false})(req())).status,503);
 assert.equal((await createStudioPremiumAdminHandler(deps)(req({days:30},'https://evil.example'))).status,403);
 assert.equal((await createStudioPremiumAdminHandler(deps)(req({days:30},'https://admin.tamao.com.br',''))).status,401);
 assert.equal(authCalls,0);
 assert.equal((await createStudioPremiumAdminHandler(deps)(req({days:30,actor}))).status,400);
 assert.equal(reads,0);
 assert.equal((await createStudioPremiumAdminHandler({...deps,loadSummary:async()=>{throw {code:'42501'};}})(req())).status,403);
 const response=await createStudioPremiumAdminHandler(deps)(req());
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(await response.json(),summary);assert.equal(reads,1);
 for(const bad of [
 {...summary,ownerId:actor},{...summary,orders:{...summary.orders,paymentId:'secret'}},
 {...summary,pool:{...summary.pool,availableCents:1}},
 {...summary,direct:{...summary.direct,availableCents:1}},
 {...summary,direct:{...summary.direct,pendingCents:40}},
 {...summary,direct:{...summary.direct,awards:0}},
 {...summary,direct:{...summary.direct,historicalCents:0,pendingCents:0}},
 {...summary,direct:{...summary.direct,policy:{...summary.direct.policy,inviterBps:501}}},
 {...summary,direct:{...summary.direct,policy:{...summary.direct.policy,accrualEnabled:true,termsApproved:false}}},
 {...summary,pool:{...summary.pool,pendingMicrocents:197000001}},
 {...summary,orders:{...summary.orders,currentlyRealizedNetCents:1971}},
 {...summary,controls:{...summary.controls,redemption:true}},
 {...summary,pool:{...summary.pool,pendingMicrocents:Number.MAX_SAFE_INTEGER+1}}
 ]){
 assert.equal(validateStudioPremiumAdminSummary(bad,30),null);
 const rejected=await createStudioPremiumAdminHandler({...deps,loadSummary:async()=>bad})(req());
 assert.equal(rejected.status,503);assert.deepEqual(await rejected.json(),{error:'UNAVAILABLE'});
 }
 console.log('STUDIO_PREMIUM_ADMIN_API_CANDIDATE_OK: auth, actor binding, no cache, strict totals, no PII or redemption');
 }

{
 const {studioBundleReleasedNetEvidence}=await import('../supabase/functions/_shared/platform-net-evidence.js');
 const {inspectStudioBundleReleasedNet}=await import('../supabase/functions/_shared/studio-bundle-net-candidate-v1.mjs');
 const id='00000000-0000-4000-8000-000000000601',owner='00000000-0000-4000-8000-000000000602',ref='tamao-studio-bundle-'+id.replaceAll('-',''),pid='123456789';
 const c={reservationId:id,ownerId:owner,reference:ref,currency:'BRL',grossCents:580,sellerId:'98765432',providerPaymentId:pid,claimedAt:'2026-11-13T09:59:00Z'};
 const r={kind:'studio_bundle',resource_id:id,owner_id:owner,gross_cents:580,provider_order_id:null,provider_payment_id:pid,external_reference:ref,paid_at:'2026-11-13T10:00:00Z',reversed:false};
 const p={...payment,external_reference:ref,transaction_amount:5.8,transaction_details:{net_received_amount:5.75,total_paid_amount:5.8}};
 const reports=[{fileName:'tamao-bundle-release-test.csv',csv:cols+'\n2026-11-13T10:00:05Z,123456789,'+ref+',release,payment,5.75,0.00,5.80,BRL'}];
 const s={passes:true,chargeAllowed:false,activationAuthorized:false,currency:'BRL',total:580,lines:['studio_planner_barbearia','studio_planner_comercio'].map(key=>({key,grossCents:290,listCents:290,discountCents:0,passes:true}))};
 const args={enabled:true,context:c,receipt:r,snapshot:s,account:{verifiedPlatform:true,sellerId:c.sellerId},payments:[p],reports,nowMs};
 assert.equal(platformReleasedNetEvidence({receipt:r,sellerId:c.sellerId,payments:[p],reports,nowMs}).eligible,false);
 assert.equal(studioBundleReleasedNetEvidence({receipt:r,sellerId:c.sellerId,payments:[p],reports,nowMs}).netCents,575);
 const result=await inspectStudioBundleReleasedNet(args);
 assert.equal(result.kind,'net_verified');assert.equal(result.netCents,575);assert.equal(result.actualProviderCents,5);
 assert.deepEqual(result.lines.map(l=>l.netCents),[288,287]);assert.deepEqual(result.lines.map(l=>l.actualProviderCents),[2,3]);
 assert.equal(result.moneyMoved,false);assert.equal(result.activationAuthorized,false);assert.match(result.reportSha256,/^[a-f0-9]{64}$/);
 assert.deepEqual(await inspectStudioBundleReleasedNet({...args,snapshot:{...s,lines:[...s.lines].reverse()}}),result);
 assert.equal((await inspectStudioBundleReleasedNet({...args,enabled:false})).kind,'disabled');
 for(const patch of [{context:{...c,ownerId:id}},{receipt:{...r,reversed:true}},{receipt:{...r,provider_payment_id:'999999999'}},{receipt:{...r,paid_at:'2026-11-13T09:58:00Z'}},{account:{...args.account,verifiedPlatform:false}},{snapshot:{...s,total:1}},{snapshot:{...s,lines:[s.lines[0],s.lines[0]]}},{payments:[{...p,collector_id:1}]},{payments:[{...p,transaction_amount_refunded:0.01}]},{payments:[{...p,money_release_status:'pending'}]},{payments:[p,p]},{reports:[{...reports[0],csv:reports[0].csv.replace('5.75','5.74')}]},{reports:[{...reports[0],csv:reports[0].csv+'\n2026-11-14T10:00:05Z,123456789,'+ref+',refund,debit,0.00,1.00,1.00,BRL'}]}]){
  const rejected=await inspectStudioBundleReleasedNet({...args,...patch});assert.equal(rejected.kind,'review',JSON.stringify(patch));assert.equal(rejected.moneyMoved,false);
 }
 console.log('STUDIO_BUNDLE_NET_CANDIDATE_OK: canonical released proof, exact allocation, no financial posting');
}

{
 const {reconcileStudioBundleNetCandidate}=await import('../supabase/functions/_shared/studio-bundle-reconcile-net-candidate-v1.mjs');
 const reservationId='00000000-0000-4000-8000-000000000601',ownerId='00000000-0000-4000-8000-000000000602';
 const pid='123456789',ref='tamao-studio-bundle-'+reservationId.replaceAll('-',''),fileName='tamao-bundle-release-test.csv';
 const c={reservationId,ownerId,reference:ref,currency:'BRL',grossCents:580,sellerId:'98765432',providerPaymentId:pid,createdAt:'2026-11-13T09:58:00Z',claimedAt:'2026-11-13T09:59:00Z',expiresAt:'2026-11-14T09:58:00Z'};
 const r={kind:'studio_bundle',resource_id:reservationId,owner_id:ownerId,gross_cents:580,provider_order_id:null,provider_payment_id:pid,external_reference:ref,paid_at:'2026-11-13T10:00:00Z',reversed:false,held:false};
 const p={...payment,id:pid,external_reference:ref,date_created:'2026-11-13T09:59:30Z',transaction_amount:5.8,transaction_details:{net_received_amount:5.75,total_paid_amount:5.8}};
 const csv=cols+'\n2026-11-13T10:00:05Z,123456789,'+ref+',release,payment,5.75,0.00,5.80,BRL';
 const snapshot={passes:true,chargeAllowed:false,activationAuthorized:false,currency:'BRL',total:580,lines:['studio_planner_barbearia','studio_planner_comercio'].map(key=>({key,grossCents:290,listCents:290,discountCents:0,passes:true}))};
 const data={context:c,receipt:r,snapshot,recordedEvidenceReference:null,recordedReportSha256:null};
 let writes=0,proof=null,reads=0,holds=0,discoveries=0;
 const deps={loadIdentity:async()=>({id:ownerId,confirmed:true,anonymous:false}),getEnv:()=>undefined,
 verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:c.sellerId,token:'APP_USR-'+'x'.repeat(24)}}),
 now:()=>nowMs,readJson:async x=>x.data,fetchPayment:async(path,opts)=>{assert.equal(opts.method,'GET');reads++;return {ok:true,data:path.includes('/search?')?{paging:{total:1,offset:0},results:[{id:pid,external_reference:ref}]}:p};},
 getReports:async()=>{discoveries++;return {complete:true,files:[fileName]};},getCsv:async name=>{assert.equal(name,fileName);return csv;},
 rpc:async(name,args)=>{
  assert.equal(args.p_owner,ownerId);assert.equal(args.p_reservation,reservationId);
  if(name==='studio_bundle_finance_context_candidate_v1')return {data:copy(data)};
  if(name==='studio_bundle_bind_payment_candidate_v1')return {data:'replayed'};
  if(name==='studio_bundle_hold_payment_candidate_v1'){holds++;return {data:'held'};}
  assert.equal(name,'studio_bundle_record_net_candidate_v1');writes++;proof=args;
  assert.equal(args.p_net,575);assert.equal(args.p_gross,580);assert.deepEqual(args.p_lines.map(l=>l.netCents),[288,287]);
  return {data:args.p_realize?'awaiting_completion':'recorded'};
 }};
 const req={enabled:true,ownerId,reservationId};
 assert.equal((await reconcileStudioBundleNetCandidate({...req,enabled:false},deps)).kind,'disabled');
 assert.equal((await reconcileStudioBundleNetCandidate({...req,realize:true},deps)).kind,'awaiting_release');assert.equal(writes,0);
 assert.equal((await reconcileStudioBundleNetCandidate(req,{...deps,getReports:async()=>({complete:false})})).kind,'coverage_incomplete');
 assert.equal((await reconcileStudioBundleNetCandidate(req,{...deps,getCsv:async()=>csv.replace('5.75','5.74')})).kind,'review');assert.equal(writes,0);
 assert.equal((await reconcileStudioBundleNetCandidate(req,deps)).kind,'recorded');assert.equal(writes,1);assert.equal(proof.p_realize,false);
 data.recordedEvidenceReference=proof.p_evidence;data.recordedReportSha256=proof.p_sha;
 const oldDiscoveries=discoveries;
 assert.equal((await reconcileStudioBundleNetCandidate({...req,realize:true},deps)).kind,'awaiting_completion');assert.equal(discoveries,oldDiscoveries);assert.equal(writes,2);
 assert.equal((await reconcileStudioBundleNetCandidate(req,{...deps,fetchPayment:async path=>({ok:true,data:path.includes('/search?')?{paging:{total:1,offset:0},results:[{id:pid,external_reference:ref}]}:{...p,transaction_amount_refunded:0.01}})})).kind,'blocked');assert.equal(holds,1);assert.equal(writes,2);
 console.log('STUDIO_BUNDLE_RECONCILE_NET_OK: exact report, fresh provider, bound payment, durable proof and realization gate');
}
