import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {createStudioSectorTermsResolver} from '../scripts/studio-sector-terms-resolver-candidate-v1.mjs';
import {STUDIO_SECTOR_DELIVERY_SPECS} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const fixtures=STUDIO_SECTOR_DELIVERY_SPECS.filter(s=>s.kind!=='campaign').map((s,i)=>{
 const text='Synthetic test only: '+s.productKey;
 return {offer:{id:'11111111-1111-4111-8111-'+String(i+1).padStart(12,'0'),productKey:s.productKey,policyVersion:'p1',termsVersion:'t1',grossCents:290,durationDays:30,currency:'BRL'},text,sha256:createHash('sha256').update(text).digest('hex')};
});
assert.equal(fixtures.length,100);
const resolve=createStudioSectorTermsResolver({approvals:fixtures});
const closed=createStudioSectorTermsResolver();
for(const a of fixtures){
 const o=a.offer;
 assert.equal(await closed('t1',o),null);
 assert.deepEqual(await resolve('t1',o),{version:'t1',text:a.text});
 for(const patch of [{grossCents:291},{durationDays:31},{policyVersion:'p2'},{termsVersion:'t2'},{currency:'USD'},{id:'22222222-2222-4222-8222-222222222222'},{productKey:'studio_campaign_restaurante'},{ownerId:o.id}])assert.equal(await resolve('t1',{...o,...patch}),null);
 assert.equal(await resolve('t2',o),null);
}
const a=fixtures[0];
assert.equal(await createStudioSectorTermsResolver({approvals:[{...a,text:a.text+' altered'}]})('t1',a.offer),null);
assert.throws(()=>createStudioSectorTermsResolver({approvals:[a,a]}));
assert.throws(()=>createStudioSectorTermsResolver({approvals:[{...a,offer:{...a.offer,productKey:'studio_campaign_restaurante'}}]}));
assert.throws(()=>createStudioSectorTermsResolver({approvals:[{...a,sha256:'invalid'}]}));
const mutable=structuredClone(a),stable=createStudioSectorTermsResolver({approvals:[mutable]});mutable.text='changed';mutable.offer.grossCents=999;assert.deepEqual(await stable('t1',a.offer),{version:'t1',text:a.text});
console.log('STUDIO_SECTOR_TERMS_OK: 100 products, exact offer binding, immutable approval and default closed');
