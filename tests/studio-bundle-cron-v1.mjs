import assert from 'node:assert/strict';
import {runStudioBundleCron,runStudioBundleCronBatch} from '../supabase/functions/_shared/studio-bundle-cron-v1.mjs';
let calls=0;const client={rpc:async name=>{calls++;assert.equal(name,'studio_bundle_cron_claim_v1');return {data:{state:'idle'}};}};
assert.equal((await runStudioBundleCron({client})).state,'disabled');assert.equal(calls,0);
const getEnv=k=>k==='STUDIO_BUNDLE_CRON_ENABLED'?'true':undefined;
assert.equal((await runStudioBundleCron({client,getEnv,inspect:true})).state,'disabled');assert.equal(calls,0);
assert.equal((await runStudioBundleCron({client,getEnv})).state,'idle');assert.equal(calls,1);
assert.equal((await runStudioBundleCron({client:{rpc:async()=>({data:{state:'claimed',ownerId:'invalid'}})},getEnv})).state,'review');
console.log('STUDIO_BUNDLE_CRON_BOUNDARIES_OK');

let fastCalls=0;
assert.equal((await runStudioBundleCron({getEnv,deliveryOnly:true,client:{rpc:async name=>{assert.equal(name,'studio_bundle_delivery_claim_v2');fastCalls++;return {data:{state:'idle'}};}}})).state,'idle');
assert.equal(fastCalls,1);
let remaining=5,active=0,peak=0;
const batch=await runStudioBundleCronBatch({runOne:async()=>{active++;peak=Math.max(peak,active);const n=remaining--;await Promise.resolve();active--;return n>0?{state:n===3?'blocked':'delivered',checked:1}:{state:'idle',checked:0};}});
assert.equal(batch.checked,5);assert.equal(batch.states.delivered,4);assert.equal(batch.states.blocked,1);assert.equal(peak,2);assert.equal(batch.newChargesCreated,0);
let limited=0;const capped=await runStudioBundleCronBatch({maxOrders:3,runOne:async()=>{limited++;return {state:'delivered',checked:1};}});assert.equal(limited,3);assert.equal(capped.checked,3);
assert.equal((await runStudioBundleCronBatch({deadline:Date.now()-1,runOne:async()=>{throw Error('unexpected');}})).attempts,0);
console.log('STUDIO_BUNDLE_FAST_BATCH_OK');

const flags={bound:false,delivered:false,netRecorded:false,realized:false,allocated:false,realize:false,allocate:false};
const ownerId='00000000-0000-4000-8000-000000000101',reservationId='00000000-0000-4000-8000-000000000201';
const ownerFailure=await runStudioBundleCron({getEnv,client:{rpc:async()=>({data:{state:'claimed',ownerId,reservationId,...flags}}),auth:{admin:{getUserById:async()=>{throw Error('temporary auth error');}}}}});
assert.equal(ownerFailure.state,'review');assert.equal(ownerFailure.checked,1);

const target='00000000-0000-4000-8000-000000000999';
assert.equal((await runStudioBundleCron({getEnv,deliveryOnly:true,targetReservation:target,client:{rpc:async(name,args)=>{assert.equal(name,'studio_bundle_webhook_claim_v3');assert.deepEqual(args,{p_reservation:target});return {data:{state:'idle'}};}}})).state,'idle');
assert.equal((await runStudioBundleCron({getEnv,deliveryOnly:false,targetReservation:target,client:{rpc:async()=>{throw Error('must not call');}}})).state,'review');
