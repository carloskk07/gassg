import assert from 'node:assert/strict';
import {requestStudioBundlePixCandidate} from '../supabase/functions/_shared/studio-bundle-pix-issuance-candidate-v1.mjs';
import {inspectStudioBundle} from '../supabase/functions/_shared/studio-bundle-quote-candidate-v1.mjs';
import {MONEY_PRODUCTS as products} from '../scripts/studio-money-catalog-v1.mjs';
import {costsFromFields} from '../scripts/studio-money-v1.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const id=uid(501),owner=uid(502),reference='tamao-studio-bundle-'+id.replaceAll('-','');
const items=products.filter(p=>p.kind==='planner').slice(0,2);
const table=new Map(items.map((p,i)=>[p.key,{offer:{id:uid(i+1),productKey:p.key,policyVersion:'fixture-policy',termsVersion:'fixture-terms',grossCents:p.cents,currency:'BRL',durationDays:30},terms:{version:'fixture-terms',sha256:'a'.repeat(64)}}]));
const catalog={loadApprovedPresentation:async k=>table.get(k)},ready=async()=>true;
const costs=costsFromFields({providerBps:'0,99',fixed:'0,01',taxBps:'3,45',refundBps:'1,50',inviterBps:'2,50',minimum:'0,01',extra:'0,03',planner:'0,06',suite:'0,12'});
const policy={version:'fixture',costs,overrides:{},tiers:[]};
const snapshot=await inspectStudioBundle({productKeys:items.map(p=>p.key)},{catalog,ready,policy});
const createdAt='2026-12-15T10:00:00Z',claimedAt='2026-12-15T10:05:00Z',expiresAt='2026-12-16T10:00:00Z';
const stored={id,ownerId:owner,createdAt,snapshot};
const consent={ownerId:owner,reservationId:id,accepted:true,acceptedAt:'2026-12-15T10:02:00Z',snapshot};
const identity={id:owner,confirmed:true,anonymous:false,email:'fixture@example.invalid'};
const account={kind:'verified',account:{verifiedPlatform:true,sellerId:'123456',token:'APP_USR-'+'x'.repeat(24)}};
const ctx={reservationId:id,ownerId:owner,reference,sellerId:'123456',currency:'BRL',grossCents:580,providerPaymentId:null,createdAt,claimedAt,expiresAt};
const none={paging:{total:0,offset:0},results:[]};
function fixture(){
 let claimed=false,posts=0,rpcs=0,reads=0;
 const deps={enabled:true,readEnabled:true,catalog,ready,policy,getEnv:()=>undefined,now:()=>Date.parse(claimedAt),
 loadReservation:async()=>stored,loadAcceptance:async()=>consent,loadIdentity:async()=>identity,
 verifyAccount:async()=>account,loadContext:async()=>claimed?ctx:null,
 readPayment:async(path,opts)=>{reads++;assert.equal(opts.method,'GET');assert.equal(new URL('https://example.invalid'+path).searchParams.get('external_reference'),reference);return none;},
 rpc:async(name,args)=>{rpcs++;assert.equal(name,'studio_bundle_claim_pix_candidate_v1');assert.equal(args.p_owner,owner);assert.equal(args.p_reservation,id);assert.equal(args.p_seller,'123456');assert.deepEqual(args.p_snapshot,snapshot);if(claimed)return {data:{kind:'recover'}};claimed=true;return {data:{kind:'claimed',reference,grossCents:580,expiresAt}};},
 fetchImpl:async(url,opts)=>{posts++;assert.equal(url,'https://api.mercadopago.com/v1/payments');assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.headers['X-Idempotency-Key'],'studio-bundle-v1-'+id);assert.equal(opts.headers.Authorization,'Bearer '+account.account.token);assert.deepEqual(JSON.parse(opts.body),{transaction_amount:5.8,description:'TAMÃO Studio — compra agrupada',payment_method_id:'pix',external_reference:reference,date_of_expiration:'2026-12-16T10:00:00.000Z',payer:{email:identity.email}});return {ok:true,body:{cancel:async()=>{}}};}};
 return {deps,counts:()=>({posts,rpcs,reads})};
}
for(const patch of [{enabled:false},{readEnabled:false},{fetchImpl:undefined},{loadAcceptance:async()=>({...consent,accepted:false})},{loadAcceptance:async()=>({...consent,snapshot:{...snapshot,total:1}})},{loadIdentity:async()=>({...identity,confirmed:false})},{verifyAccount:async()=>({kind:'review'})},{loadReservation:async()=>({...stored,ownerId:id})},{now:()=>Date.parse('2026-12-16T09:45:00Z')}]){const f=fixture(),r=await requestStudioBundlePixCandidate(owner,id,{...f.deps,...patch});assert.equal(r.chargeAllowed,false);assert.equal(r.activationAuthorized,false);assert.deepEqual(f.counts(),{posts:0,rpcs:0,reads:0});}
for(const listing of [{paging:{total:1,offset:0},results:[{id:1}]},{paging:{total:0,offset:1},results:[]},null]){const f=fixture(),r=await requestStudioBundlePixCandidate(owner,id,{...f.deps,readPayment:async()=>listing});assert.equal(r.kind,'recover');assert.equal(f.counts().rpcs,0);assert.equal(f.counts().posts,0);}
{
 const f=fixture(),rs=await Promise.all([requestStudioBundlePixCandidate(owner,id,f.deps),requestStudioBundlePixCandidate(owner,id,f.deps)]);
 assert.deepEqual(rs.map(r=>r.kind),['recover','recover']);assert.equal(f.counts().posts,1);assert.equal(f.counts().rpcs,2);
 assert.ok(rs.every(r=>!r.chargeAllowed&&!r.activationAuthorized&&!Object.hasOwn(r,'token')));
}
{
 const f=fixture();let checks=0;
 const r=await requestStudioBundlePixCandidate(owner,id,{...f.deps,verifyAccount:async()=>++checks===1?account:{...account,account:{...account.account,sellerId:'999999'}}});
 assert.equal(r.kind,'recover');assert.equal(f.counts().rpcs,1);assert.equal(f.counts().posts,0);
}
{
 const f=fixture();const r=await requestStudioBundlePixCandidate(owner,id,{...f.deps,loadContext:async()=>({...ctx,grossCents:1})});assert.equal(r.kind,'recover');assert.equal(f.counts().posts,0);
}
{
 const f=fixture();let attempts=0;
 const deps={...f.deps,fetchImpl:async()=>{attempts++;throw Error('fixture timeout');}};
 assert.equal((await requestStudioBundlePixCandidate(owner,id,deps)).kind,'recover');
 assert.equal((await requestStudioBundlePixCandidate(owner,id,deps)).kind,'recover');assert.equal(attempts,1);
}
console.log('STUDIO_BUNDLE_ISSUANCE_CANDIDATE_OK — synthetic transport only');

{
 const {acceptStudioBundleCandidate,studioBundleAcceptanceLoader}=await import('../supabase/functions/_shared/studio-bundle-acceptance-candidate-v1.mjs');
 let writes=0;
 const deps={enabled:true,loadIdentity:async()=>identity,rpc:async(name,args)=>{
  if(name==='studio_bundle_acceptance_context_candidate_v1'){assert.deepEqual(args,{p_owner:owner,p_reservation:id});return {data:consent};}
  writes++;assert.equal(name,'studio_bundle_accept_candidate_v1');assert.deepEqual(args,{p_reservation:id,p_owner:owner,p_snapshot:snapshot,p_accepted:true});return {data:consent};
 }};
 const request={reservationId:id,snapshot,accepted:true};
 await assert.rejects(()=>acceptStudioBundleCandidate(owner,request,{...deps,enabled:false}),/DISABLED/);
 await assert.rejects(()=>acceptStudioBundleCandidate(owner,{...request,accepted:false},deps),/INVALID/);
 await assert.rejects(()=>acceptStudioBundleCandidate(owner,{...request,ownerId:id},deps),/INVALID/);
 await assert.rejects(()=>acceptStudioBundleCandidate(owner,request,{...deps,loadIdentity:async()=>({...identity,confirmed:false})}),/IDENTITY/);
 assert.equal(writes,0);
 const result=await acceptStudioBundleCandidate(owner,request,deps);
 assert.equal(result.accepted,true);assert.equal(result.chargeAllowed,false);assert.equal(writes,1);
 assert.deepEqual(await studioBundleAcceptanceLoader(deps.rpc)({ownerId:owner,reservationId:id}),consent);
 await assert.rejects(()=>acceptStudioBundleCandidate(owner,request,{...deps,rpc:async()=>({data:{...consent,snapshot:{...snapshot,total:1}}})}),/UNAVAILABLE/);
}
