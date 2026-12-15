import assert from 'node:assert/strict';
import {runStudioBundleCron} from '../supabase/functions/_shared/studio-bundle-cron-v1.mjs';
let calls=0;const client={rpc:async name=>{calls++;assert.equal(name,'studio_bundle_cron_claim_v1');return {data:{state:'idle'}};}};
assert.equal((await runStudioBundleCron({client})).state,'disabled');assert.equal(calls,0);
const getEnv=k=>k==='STUDIO_BUNDLE_CRON_ENABLED'?'true':undefined;
assert.equal((await runStudioBundleCron({client,getEnv,inspect:true})).state,'disabled');assert.equal(calls,0);
assert.equal((await runStudioBundleCron({client,getEnv})).state,'idle');assert.equal(calls,1);
assert.equal((await runStudioBundleCron({client:{rpc:async()=>({data:{state:'claimed',ownerId:'invalid'}})},getEnv})).state,'review');
console.log('STUDIO_BUNDLE_CRON_BOUNDARIES_OK');
