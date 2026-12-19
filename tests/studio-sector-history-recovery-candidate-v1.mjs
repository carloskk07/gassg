import assert from 'node:assert/strict';
import {sectorRecoveryOrder,isSectorHistoryRequest} from '../scripts/studio-sector-history-recovery-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const id='11111111-1111-4111-8111-111111111111',foreign='22222222-2222-4222-8222-222222222222';
let n=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS.filter(x=>x.kind!=='campaign')){
 const order=sectorRecoveryOrder(id,{productKey:spec.productKey,grossCents:290});assert.ok(Object.isFrozen(order));
 assert.equal(isSectorHistoryRequest({action:'recover',orderId:id},order),true);assert.equal(isSectorHistoryRequest({action:'download',orderId:id},order),true);
 for(const action of ['request','intent','deliver','catalog'])assert.equal(isSectorHistoryRequest({action,orderId:id},order),false);
 assert.equal(isSectorHistoryRequest({action:'download',orderId:foreign},order),false);
 assert.equal(isSectorHistoryRequest({action:'download',orderId:id,ownerId:foreign},order),false);
 n++;
}
assert.equal(n,100);assert.throws(()=>sectorRecoveryOrder(id,{productKey:'studio_campaign_restaurante',grossCents:290}));assert.throws(()=>sectorRecoveryOrder(id,{productKey:'studio_suite_restaurante',grossCents:0}));
assert.equal(isSectorHistoryRequest({action:'history',cursor:null},null),true);
assert.equal(isSectorHistoryRequest({action:'download',orderId:id},null),false);
assert.equal(isSectorHistoryRequest({action:'history',cursor:{createdAt:'2026-12-11T12:00:00.123456Z',id}},null),true);
assert.equal(isSectorHistoryRequest({action:'history',cursor:{createdAt:'2026-12-11T12:00:00Z',id,ownerId:foreign}},null),false);
console.log('STUDIO_SECTOR_HISTORY_RECOVERY_OK: 100 products; exact read-only request scope, no new charge or regeneration');
