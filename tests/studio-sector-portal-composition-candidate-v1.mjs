import assert from 'node:assert/strict';
import {isStudioSectorPreviewRead} from '../scripts/studio-sector-portal-composition-candidate-v1.mjs';
import {studioSectorPreviewEnabled} from '../scripts/build-studio-account-assets.mjs';
import {sectorHistoryKeys} from '../supabase/functions/_shared/studio-sector-history-candidate-v1.mjs';
const id='11111111-1111-4111-8111-111111111111';
assert.equal(studioSectorPreviewEnabled({}),false);
assert.throws(()=>studioSectorPreviewEnabled({TAMAO_STUDIO_SECTOR_PREVIEW:'1'}));
assert.equal(studioSectorPreviewEnabled({TAMAO_STUDIO_PRO_PREVIEW:'1',TAMAO_STUDIO_SECTOR_PREVIEW:'1'}),true);
for(const productKey of sectorHistoryKeys)assert.equal(isStudioSectorPreviewRead({action:'catalog',productKey}),true);
for(const action of ['intent','request','deliver','refund','unknown'])assert.equal(isStudioSectorPreviewRead({action,orderId:id}),false);
assert.equal(isStudioSectorPreviewRead({action:'catalog',productKey:'studio_campaign_restaurante'}),false);
assert.equal(isStudioSectorPreviewRead({action:'history',cursor:null}),true);
assert.equal(isStudioSectorPreviewRead({action:'history',cursor:{id,createdAt:'2026-12-11T12:00:00Z'}}),true);
assert.equal(isStudioSectorPreviewRead({action:'history',cursor:{id,createdAt:'2026-12-11T12:00:00Z',ownerId:id}}),false);
for(const action of ['recover','download']){assert.equal(isStudioSectorPreviewRead({action,orderId:id}),true);assert.equal(isStudioSectorPreviewRead({action,orderId:id,ownerId:id}),false);}
console.log('STUDIO_SECTOR_PORTAL_READ_ONLY_OK: 100 products and exact request boundaries');
