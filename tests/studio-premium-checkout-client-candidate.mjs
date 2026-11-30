import assert from 'node:assert/strict';
import {createPremiumCheckoutClient} from '../scripts/studio-premium-checkout-client-candidate.mjs';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',orderId='10000000-0000-4000-8000-000000000003';
let account={id:a,verified:true},clock=Date.now(),calls=[],mode='normal',release;
const pix={copyPaste:'0002010102122600000000000000000053039865802BR6304ABCD',grossCents:1990,expiresAt:new Date(clock+60000).toISOString()};
const reply=(state,extra={})=>({source:'studio_premium_checkout_candidate_v1',state,...extra});
const deps={currentAccount:()=>account,orderId,now:()=>clock,invoke:async(body,owner)=>{
 calls.push([body,owner]);
 if(mode==='delay')await new Promise(ok=>release=ok);
 if(mode==='lost')throw Error('timeout');
 if(mode==='invalid')return reply('payable',{pix:{...pix,grossCents:-1}});
 if(mode==='paid')return reply('not_payable');
 if(['payment_confirmed','access_active','access_expired','held','reversed'].includes(mode))return reply(mode);
 return body.action==='request'?reply('recover'):reply('payable',{pix});
}};
const disabled=createPremiumCheckoutClient(deps);await assert.rejects(disabled.recover(),{code:'LOGIN_REQUIRED'});assert.equal(calls.length,0);
const c=createPremiumCheckoutClient({...deps,enabled:true});
await assert.rejects(c.request(),{code:'CONFIRM_REQUIRED'});assert.equal(calls.length,0);
await c.request({confirmed:true});assert.deepEqual(calls,[[{action:'request',orderId},a],[{action:'recover',orderId},a]]);
assert.deepEqual(c.getState().pix,pix);assert.equal(c.getState().attempted,true);
await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
clock+=60001;assert.equal(c.getState().pix,null);assert.equal(c.getState().state,'expired');
clock-=60001;mode='paid';await c.recover();assert.equal(c.getState().state,'not_payable');assert.equal(c.getState().pix,null);
for(const next of ['payment_confirmed','access_active','access_expired','held','reversed']){
 mode=next;await c.recover();assert.equal(c.getState().state,next);assert.equal(c.getState().pix,null);await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
}
mode='invalid';await assert.rejects(c.recover(),{code:'UNAVAILABLE'});assert.equal(c.getState().pix,null);
mode='delay';const inFlight=c.recover();account={id:b,verified:true};c.getState();release();await assert.rejects(inFlight,{code:'ACCOUNT_CHANGED'});assert.equal(c.getState().actor,b);assert.equal(c.getState().pix,null);
mode='lost';await assert.rejects(c.request({confirmed:true}));assert.equal(c.getState().attempted,true);await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
mode='normal';await c.recover();assert.ok(c.getState().pix);c.dispose();assert.equal(c.getState().pix,null);await assert.rejects(c.recover(),{code:'LOGIN_REQUIRED'});
console.log('STUDIO_PREMIUM_CHECKOUT_CLIENT_OK: explicit confirmation, single issuance attempt, recovery only, expiry, session fence, invalid DTO and disposal');
