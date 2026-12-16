import assert from 'node:assert/strict';
import {prepareStudioBundlePackages} from '../scripts/studio-bundle-package-preparation-candidate-v1.mjs';
import {decodeStudioSectorRecovery} from '../scripts/studio-sector-package-decode-v1.mjs';
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const reservationId=uid(1000);
const brand={name:'Marca Comum 451',initials:'MC',tagline:'Texto público',primary:'#124a37',accent:'#e9b65a',contact:''};
const suite={brand,quote:{reference:'ORC-1',customer:'CLIENTE EXCLUSIVO 772',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:1000}]},sales:{unitCostCents:5000,scenarios:[{id:'s',label:'CUSTO INTERNO 883',listCents:10000,discountBps:0,feeBps:500,fixedFeeCents:0}]},style:'editorial'};
function fixture(products){
 const lines=products.map((p,i)=>({key:p.key,offerId:uid(i+1),approvalSha256:'a'.repeat(64),durationDays:30,grossCents:p.cents,listCents:p.cents,discountCents:0,passes:true}));
 const inputs=products.map(p=>{const s=studioSectorDeliverySpec(p.key),planning={id:s.sector,rows:[{label:'Operação',values:[2,3,2]}]};return {productKey:p.key,input:s.kind==='extra'?{tool:s.sector}:s.kind==='suite'?{...suite,planning}:{...planning,brand}};});
 return {enabled:true,reservationId,quote:{passes:true,currency:'BRL',chargeAllowed:false,activationAuthorized:false,total:lines.reduce((n,l)=>n+l.grossCents,0),lines},inputs};
}
const selected=['extra','planner','suite'].map(kind=>MONEY_PRODUCTS.find(p=>p.kind===kind));
const f=fixture(selected);
const first=await prepareStudioBundlePackages(f);
assert.equal(first.kind,'prepared_internal');assert.equal(first.packages.length,3);assert.equal(first.deliveryAuthorized,false);assert.equal(first.activationAuthorized,false);assert.equal(first.moneyMoved,false);
assert.equal(first.bytes,first.packages.reduce((n,p)=>n+p.bytes,0));
assert.equal(JSON.parse(first.index).packages.length,3);assert.match(first.indexSha256,/^[a-f0-9]{64}$/);
assert.ok(!first.index.includes('payload'));assert.equal(first.packages.reduce((n,p)=>n+p.grossCents,0),f.quote.total);
const second=await prepareStudioBundlePackages({...f,quote:{...f.quote,lines:[...f.quote.lines].reverse()},inputs:[...f.inputs].reverse()});
assert.deepEqual(second,first);
for(const p of first.packages){const recovered=await decodeStudioSectorRecovery(p.productKey,p.sha256,p.payload);assert.equal(recovered.files.length,p.fileCount);}
for(const patch of [{enabled:false},{reservationId:'wrong'},{quote:{...f.quote,total:1}},{quote:{...f.quote,chargeAllowed:true}},{quote:{...f.quote,lines:[f.quote.lines[0],f.quote.lines[0],f.quote.lines[2]]}},{inputs:f.inputs.slice(1)},{inputs:[f.inputs[0],f.inputs[0],f.inputs[2]]},{inputs:f.inputs.map((p,i)=>i===1?{...p,input:{id:'wrong'}}:p)}])await assert.rejects(()=>prepareStudioBundlePackages({...f,...patch}));
const seen=new Set();
for(let i=0;i<MONEY_PRODUCTS.length;i+=10){
 const batch=MONEY_PRODUCTS.slice(i,i+10),result=await prepareStudioBundlePackages(fixture(batch));
 for(const item of result.packages){assert.ok(!seen.has(item.productKey));seen.add(item.productKey);assert.ok(item.bytes>0);assert.equal(item.fileCount,studioSectorDeliverySpec(item.productKey).kind==='suite'?5:1);}
 assert.equal(result.deliveryAuthorized,false);
}
assert.equal(seen.size,218);
console.log('STUDIO_BUNDLE_PACKAGES_CANDIDATE_OK: 218 products, exact original files, all-or-nothing preparation, no grants');


// Compose the actual generator and fresh canonical provider verification.
// All provider responses and database RPCs are synthetic; no HTTP is sent.
{
 const {deliverStudioBundleCandidate,recoverStudioBundleProductCandidate}=await import('../scripts/studio-bundle-delivery-candidate-v1.mjs');
 const owner=uid(1001),id=reservationId,ref='tamao-studio-bundle-'+id.replaceAll('-',''),pid='123456789';
 const total=f.quote.total;
 const context={reservationId:id,ownerId:owner,reference:ref,currency:'BRL',grossCents:total,sellerId:'123456',providerPaymentId:pid,createdAt:'2026-12-15T10:00:00Z',claimedAt:'2026-12-15T10:01:00Z',expiresAt:'2026-12-16T10:00:00Z'};
 const payment={id:pid,collector_id:'123456',external_reference:ref,transaction_amount:total/100,currency_id:'BRL',payment_method_id:'pix',payment_type_id:'bank_transfer',live_mode:true,date_created:'2026-12-15T10:02:00Z',date_approved:'2026-12-15T10:03:00Z',status:'approved',status_detail:'accredited',transaction_amount_refunded:0,refunds:[],chargebacks:[],transaction_details:{total_paid_amount:total/100}};
 const listing={paging:{total:1,offset:0},results:[{id:pid,external_reference:ref}]};
 let saved=null,commits=0,binds=0,reads=0,holds=0,held=false;
 const deps={loadAcceptance:async()=>({ownerId:owner,reservationId:id,accepted:true,snapshot:f.quote}),loadIdentity:async()=>({id:owner,confirmed:true,anonymous:false}),loadContext:async()=>context,getEnv:()=>undefined,verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:true,sellerId:'123456',token:'APP_USR-'+'x'.repeat(24)}}),now:()=>Date.parse('2026-12-15T10:05:00Z'),readJson:async r=>r.data,
 fetchPayment:async(path,opts)=>{assert.equal(opts.method,'GET');return {ok:true,data:path.includes('/search?')?listing:payment};},
 rpc:async(name,args)=>{
  if(name==='studio_bundle_bind_payment_candidate_v1'){binds++;assert.equal(args.p_payment,pid);return {data:held?'held':'replayed'};}
  if(name==='studio_bundle_hold_payment_candidate_v1'){holds++;assert.equal(args.p_payment,pid);assert.equal(args.p_reference,ref);assert.equal(args.p_gross,total);held=true;return {data:'held'};}
  assert.equal(args.p_reservation,id);assert.equal(args.p_owner,owner);assert.equal(args.p_payment,pid);
  if(name==='studio_bundle_delivery_candidate_commit_v1'){commits++;assert.equal(args.p_consent,true);saved=structuredClone(args.p_packages);return {data:'delivered'};}
  if(name==='studio_bundle_delivery_candidate_recover_v1'){reads++;const p=saved?.find(x=>x.productKey===args.p_product);return {data:p?{sha256:p.sha256,payload:p.payload}:null};}
  throw Error('UNEXPECTED');
 }};
 const req={enabled:true,consent:true,ownerId:owner,reservationId:id,inputs:f.inputs};
 assert.equal((await deliverStudioBundleCandidate({...req,consent:false},deps)).kind,'consent_required');
 assert.equal((await deliverStudioBundleCandidate({...req,enabled:false},deps)).kind,'disabled');
 assert.equal((await deliverStudioBundleCandidate({...req,ownerId:id},deps)).kind,'blocked');
 assert.equal((await deliverStudioBundleCandidate(req,{...deps,fetchPayment:async(path)=>({ok:true,data:path.includes('/search?')?listing:{...payment,transaction_amount_refunded:0.01}})})).kind,'blocked');
 assert.equal(commits,0);assert.equal(holds,1);held=false; // Independent fixture for successful delivery.
 const delivered=await deliverStudioBundleCandidate(req,deps);
 assert.equal(delivered.kind,'delivered');assert.equal(delivered.packages.length,3);assert.equal(commits,1);assert.equal(delivered.moneyMoved,false);
 const recovered=await recoverStudioBundleProductCandidate({...req,productKey:selected[0].key},deps);
 assert.equal(recovered.kind,'recovered');assert.equal(recovered.package.sha256,saved.find(x=>x.productKey===selected[0].key).sha256);assert.equal(reads,1);
 const uncertain=await deliverStudioBundleCandidate(req,{...deps,rpc:async(name,args)=>name==='studio_bundle_delivery_candidate_commit_v1'?{error:{message:'uncertain'}}:deps.rpc(name,args)});
 assert.equal(uncertain.kind,'review');assert.ok(!Object.hasOwn(uncertain,'packages'));
 assert.equal((await recoverStudioBundleProductCandidate({...req,productKey:selected[0].key},{...deps,fetchPayment:async(path)=>({ok:true,data:path.includes('/search?')?listing:{...payment,status:'charged_back'}})})).kind,'blocked');assert.equal(reads,1);
 assert.equal(held,true);assert.equal(holds,2);
 assert.equal((await recoverStudioBundleProductCandidate({...req,productKey:selected[0].key},deps)).kind,'blocked');
 assert.equal((await deliverStudioBundleCandidate(req,deps)).kind,'blocked');assert.equal(reads,1);

}
console.log('STUDIO_BUNDLE_DELIVERY_CANDIDATE_OK: atomic commit contract, exact recovery, fresh paid proof, no real charges');

 // The HTTP boundary must reject held tools even if every commercial gate is on.
{
 const {createStudioBundleCommerceHandler}=await import('../supabase/functions/_shared/studio-bundle-commerce-api-candidate-v1.mjs');
 const {STUDIO_SUSPENDED_SLUGS}=await import('../supabase/functions/_shared/studio-quality-hold-v1.mjs');
 const owner=uid(1001),id=reservationId;
 const active=MONEY_PRODUCTS.find(p=>p.kind==='suite');
 let writes=0,readHistory=0,readReadyCalls=0;
 const unexpected=async()=>{writes++;throw Error('SALE_SIDE_EFFECT');};
 for(const slug of STUDIO_SUSPENDED_SLUGS){
  const held='studio_micro_'+slug.replaceAll('-','_');
  const productKeys=[active.key,held];
  const snapshot={lines:productKeys.map(key=>({key}))};
  const handler=createStudioBundleCommerceHandler({
   enabled:true,authenticate:async()=>({id:owner,is_anonymous:false,email:'owner@example.invalid',email_confirmed_at:'2020-01-01T00:00:00Z'}),
   quota:async()=>{},commercialReady:unexpected,readReady:async()=>{readReadyCalls++;return true;},ready:unexpected,
   catalog:{loadApprovedPresentation:unexpected},loadPolicy:unexpected,
   loadReservation:async args=>{assert.deepEqual(args,{ownerId:owner,reservationId:id});return {id,ownerId:owner,snapshot};},
   rpc:async(name,args)=>{if(name==='studio_bundle_history_candidate_v1'){assert.equal(args.p_owner,owner);readHistory++;return {data:args.p_reservation?[{reservationId:id}]:[]};}return unexpected();},
   provider:{fetchImpl:unexpected}
  });
  const invoke=async body=>{const r=await handler(new Request('https://fixture.invalid',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify(body)}));assert.equal(r.status,200);return r.json();};
  assert.equal((await invoke({action:'quote',productKeys})).state,'unavailable');
  assert.equal((await invoke({action:'reserve',requestId:id,productKeys})).state,'unavailable');
  assert.equal((await invoke({action:'accept',reservationId:id,quoteSha256:'a'.repeat(64),accepted:true})).state,'disabled');
  assert.equal((await invoke({action:'prepare',reservationId:id,inputs:[],consent:true})).state,'disabled');
  assert.equal((await invoke({action:'request',reservationId:id})).state,'disabled');
  assert.equal((await invoke({action:'history',cursor:null})).state,'history');
  assert.equal((await invoke({action:'resume',reservationId:id})).state,'resumed');
 }
 assert.equal(writes,0);assert.equal(readHistory,22);assert.equal(readReadyCalls,33);
 console.log('STUDIO_BUNDLE_QUALITY_HOLD_OK: 11 held products, quote/reserve/accept/prepare/issuance blocked; history and resume preserved');
}
