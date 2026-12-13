import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {createStudioSectorApprovedCatalog} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
let n=0;
for(const spec of STUDIO_SECTOR_DELIVERY_SPECS.filter(s=>s.kind!=='campaign')){
 const offer={id:'11111111-1111-4111-8111-'+String(++n).padStart(12,'0'),productKey:spec.productKey,policyVersion:'p1',termsVersion:'t1',grossCents:290,durationDays:30,currency:'BRL'},text='Synthetic only '+spec.productKey,sha256=createHash('sha256').update(text).digest('hex');
 const approval={offer,text,sha256};let row={offer_id:offer.id,product_key:offer.productKey,policy_version:'p1',terms_version:'t1',price_cents:290,duration_days:30,approval_sha256:sha256,approved_at:'2020-01-01T00:00:00Z',revoked_at:null};
 let writes=0,reads=0;const adapter={loadApprovedOffer:async()=>offer,createIntent:async()=>{writes++;return 'fixture';}},loadApproval=async()=>{reads++;return row;};
 const body={productKey:offer.productKey,offerId:offer.id,policyVersion:'p1',termsVersion:'t1',grossCents:290,durationDays:30,approvalSha256:sha256};
 const closed=createStudioSectorApprovedCatalog({adapter,loadApproval});assert.equal(await closed.loadApprovedPresentation(offer.productKey),null);assert.equal(reads,0);
 const c=createStudioSectorApprovedCatalog({adapter,approvals:[approval],loadApproval});assert.deepEqual(await c.loadApprovedPresentation(offer.productKey),{offer,terms:{version:'t1',text,sha256}});
 const good=row;
 for(const patch of [{approval_sha256:'f'.repeat(64)},{price_cents:291},{duration_days:31},{revoked_at:'2020-02-01T00:00:00Z'},{approved_at:'2999-01-01T00:00:00Z'},{product_key:'studio_campaign_restaurante'}]){
  row={...good,...patch};assert.equal(await c.loadApprovedPresentation(offer.productKey),null);await assert.rejects(c.createIntent('fixture',body),{code:'SECTOR_OFFER_CHANGED'});
 }
 row=good;await assert.rejects(c.createIntent('fixture',{...body,approvalSha256:'e'.repeat(64)}),{code:'SECTOR_OFFER_CHANGED'});assert.equal(writes,0);assert.equal(await c.createIntent('fixture',body),'fixture');assert.equal(writes,1);
}
assert.equal(n,100);console.log('STUDIO_SECTOR_APPROVED_CATALOG_OK: 100 products, exact manifest and database approval, revocation, default closed');
