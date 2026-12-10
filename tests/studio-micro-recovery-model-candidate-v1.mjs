import assert from 'node:assert/strict';
import {assessMicroRecovery as assess} from '../scripts/studio-micro-recovery-model-candidate-v1.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at='2026-12-10T18:00:00.000Z';
const base={grantId:id(1),requestId:id(2),version:2,units:1,state:'reserved',leaseUntil:at,workerFence:3,receiptState:'eligible',delivery:{grantId:id(1),requestId:id(2),workerFence:3,status:'not_delivered',digest:null,verified:true,workerStopped:true}};
let checks=0;
for(const receiptState of ['eligible','held','reversed','unknown'])for(const status of ['not_delivered','delivered','unknown'])for(const verified of [true,false])for(const workerStopped of [true,false])for(const expired of [true,false])for(const matching of [true,false]){
 const s={...base,leaseUntil:expired?at:'2026-12-10T18:00:01.000Z',receiptState,delivery:{...base.delivery,workerFence:matching?3:2,status,digest:status==='delivered'?'a'.repeat(64):null,verified,workerStopped}};
 const expected=!expired?'lease_active':!verified||!workerStopped||!matching||status==='unknown'?'review_required':status==='not_delivered'?'release_candidate':receiptState==='eligible'?'completion_candidate':'review_required';
 const r=assess(s,at);assert.equal(r.state,expected);assert.equal(r.requiresAtomicRecheck,expected.endsWith('_candidate'));assert.equal(r.action,expected==='release_candidate'?'release':expected==='completion_candidate'?'complete':'none');checks++;
}
for(const s of [{...base,delivery:null},{...base,delivery:{...base.delivery,requestId:id(9)}},{...base,delivery:{...base.delivery,grantId:id(9)}},{...base,delivery:{...base.delivery,digest:'a'.repeat(64)}},{...base,delivery:{...base.delivery,status:'delivered'}},{...base,leaseUntil:'2026-02-30T00:00:00.000Z'},{...base,version:-1},{...base,workerFence:0}]){
 assert.equal(assess(s,at).state,'review_required');checks++;
}
for(const state of ['completed','released']){assert.equal(assess({...base,state,delivery:null},at).state,'terminal');checks++;}
assert.equal(assess(base,'invalid').state,'review_required');checks++;
assert.equal(assess(base,at).state,'release_candidate');checks++;
assert.ok(Object.isFrozen(assess(base,at)));checks++;
console.log('STUDIO_MICRO_RECOVERY_MODEL_OK: '+checks+' decisions; no real delivery, reservation or charge');
