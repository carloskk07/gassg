import assert from 'node:assert/strict';
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {requestPremiumPixCandidate,recoverPremiumPixCandidate} from '../supabase/functions/_shared/studio-premium-checkout-candidate-v1.mjs';
import {normalizePremiumPayment} from '../supabase/functions/_shared/studio-premium-provider-proof-v1.mjs';
import {createStudioPremiumPixPostCandidate} from '../supabase/functions/_shared/studio-premium-pix-post-candidate-v1.mjs';
const orderId='11111111-1111-4111-8111-111111111111',ownerId='22222222-2222-4222-8222-222222222222',sellerId='123456789',token='APP_USR-fixture-not-real-credential',reference='tamao-studio-premium-'+orderId.replaceAll('-','');
let checks=0;
// Retain the legacy campaign cases and use every listed price in the live catalog.
const prices=new Map(MONEY_PRODUCTS.map(p=>[p.key,p.cents]));
assert.equal(prices.size,218);
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS){
 if(spec.kind==='campaign')prices.set(spec.productKey,190);
 else assert.ok(prices.has(spec.productKey));
}
assert.equal(prices.size,268);
for(const [key,cents] of prices){
 const sectorProductKey=key,expected={id:orderId,ownerId,productKey:sectorProductKey,policyVersion:'p1',reference,currency:'BRL',grossCents:cents,sellerId,createdAt:new Date(Date.now()-60000).toISOString(),providerPaymentId:null};
 const args={orderId,ownerId,sectorProductKey,checkoutEnabled:true,readEnabled:true};
 let claims=0,posts=0,gets=0,claimResult='acquired',seen=null,verified=true;
 const deps={loadContext:async()=>({expected,receiptState:'absent',grantState:'absent',reversedCents:0}),verifyAccount:async()=>({kind:'verified',account:{verifiedPlatform:verified,sellerId,token}}),provider:{fetchPayment:async(path,opt)=>{gets++;assert.match(path,/^\/v1\/payments\/search\?/);assert.equal(opt.method,'GET');return {ok:true,body:{paging:{total:0,offset:0},results:[]}};},readJson:async r=>r.body},loadIdentity:async()=>({id:ownerId,confirmed:true,anonymous:false,email:'fixture@example.invalid'}),claim:async()=>{claims++;return claimResult;},post:async(path,opt)=>{posts++;seen=opt;assert.equal(path,'/v1/payments');}};
 assert.deepEqual(await requestPremiumPixCandidate({...args,checkoutEnabled:false},deps),{kind:'disabled'});assert.equal(gets,0);
 assert.deepEqual(await requestPremiumPixCandidate({...args,sectorProductKey:null},deps),{kind:'review'});
 assert.deepEqual(await requestPremiumPixCandidate({...args,sectorProductKey:'studio_suite_unknown'},deps),{kind:'review'});
 verified=false;assert.deepEqual(await requestPremiumPixCandidate(args,deps),{kind:'review'});verified=true;assert.equal(claims,0);
 assert.deepEqual(await requestPremiumPixCandidate(args,deps),{kind:'recover'});assert.equal(claims,1);assert.equal(posts,1);assert.equal(seen.body.description,'TAMÃO Studio — pacote profissional');assert.equal(seen.body.transaction_amount,cents/100);assert.equal(seen.idempotencyKey,'studio-premium-v1-'+orderId);
 claimResult='existing';assert.deepEqual(await requestPremiumPixCandidate(args,deps),{kind:'recover'});assert.equal(posts,1);
 let transports=0;const transport=createStudioPremiumPixPostCandidate({enabled:true,sectorProductKey,fetchImpl:async(url,opt)=>{transports++;assert.equal(url,'https://api.mercadopago.com/v1/payments');assert.equal(JSON.parse(opt.body).description,seen.body.description);return {body:{cancel:async()=>{}}};}});
 await transport('/v1/payments',seen);assert.equal(transports,1);
 await assert.rejects(transport('/v1/payments',{...seen,body:{...seen.body,description:'TAMÃO Studio — projetos adicionais'}}),/INVALID/);
 const legacy=createStudioPremiumPixPostCandidate({enabled:true,fetchImpl:async()=>{throw Error('unexpected transport');}});await assert.rejects(legacy('/v1/payments',seen),/INVALID/);
 const id='123456789012',at=new Date().toISOString(),payment={id,collector_id:sellerId,external_reference:reference,currency_id:'BRL',payment_method_id:'pix',live_mode:true,transaction_amount:cents/100,transaction_amount_refunded:0,status:'approved',status_detail:'accredited',date_created:expected.createdAt,date_approved:at};
 assert.deepEqual(await normalizePremiumPayment(payment,expected,id,at),{kind:'review'});
 const proof=await normalizePremiumPayment(payment,expected,id,at,sectorProductKey);assert.equal(proof.kind,'evidence');assert.equal(proof.receipt.productKey,sectorProductKey);
 assert.deepEqual(await normalizePremiumPayment({...payment,collector_id:'987654321'},expected,id,at,sectorProductKey),{kind:'review'});
 assert.deepEqual(await normalizePremiumPayment({...payment,transaction_amount:(cents+1)/100},expected,id,at,sectorProductKey),{kind:'review'});
 assert.deepEqual(await recoverPremiumPixCandidate({...args,sectorProductKey:null},deps),{kind:'review'});
 assert.deepEqual(await normalizePremiumPayment({...payment,transaction_amount:(cents-1)/100},expected,id,at,sectorProductKey),{kind:'review'});
 assert.deepEqual(await normalizePremiumPayment({...payment,currency_id:'USD'},expected,id,at,sectorProductKey),{kind:'review'});
 assert.equal(JSON.parse(JSON.stringify(seen.body)).transaction_amount,cents/100);
 assert.equal(posts,1);
 checks+=16;
}
console.log('STUDIO_SECTOR_PIX_CANDIDATE_OK: '+checks+' scoped decisions across 218 catalog products and 50 legacy campaign fixtures, simulated provider only');
