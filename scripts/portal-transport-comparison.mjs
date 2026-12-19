import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=name=>JSON.parse(fs.readFileSync('dist/'+name+'.json','utf8'));
const base=read('portal-mobile-performance'),gzip=read('portal-mobile-performance-gzip');
assert.equal(base.transport,'identity');
assert.equal(gzip.transport,'gzip');
assert.equal(base.serviceWorkerRegistrationExcluded,true);
assert.equal(gzip.serviceWorkerRegistrationExcluded,true);
assert.deepEqual(base.viewport,gzip.viewport);
assert.deepEqual(base.network,gzip.network);
assert.equal(base.cpuSlowdown,gzip.cpuSlowdown);
const portals=['customer','merchant','admin'].map(role=>{
 const a=base.portals.find(p=>p.role===role),b=gzip.portals.find(p=>p.role===role);
 assert.ok(a&&b&&a.compressedResources===0&&b.compressedResources>0);
 for(const row of [a,b])for(const key of ['localEncodedBytes','localDecodedBytes','localResourceTransferBytes','lcpMs','fcpMs','cls','blockingMs'])
  assert.ok(Number.isFinite(row[key])&&row[key]>=0,role+' '+key);
 const x=a.coreAsset,z=b.coreAsset;
 assert.ok(x&&z&&x.decodedBytes===z.decodedBytes&&z.encodedBytes<x.encodedBytes,role+' exact core decoded size and compressed transfer');
 const pick=p=>({encodedBytes:p.localEncodedBytes,decodedBytes:p.localDecodedBytes,transferBytes:p.localResourceTransferBytes,
  lcpMs:p.lcpMs,fcpMs:p.fcpMs,cls:p.cls,blockingMs:p.blockingMs,compressedResources:p.compressedResources});
 return {role,identity:pick(a),gzip:pick(b),core:{decodedBytes:x.decodedBytes,identityEncodedBytes:x.encodedBytes,gzipEncodedBytes:z.encodedBytes}};
});
const result={schemaVersion:1,kind:'local-transport-comparison',limitations:['One cold sample per mode and portal; not field data','Same local build, gzip level 6 versus identity; no actual Cloudflare measurement','Order is identity then gzip; runner variability remains','External requests blocked; no authenticated operations','Both modes exclude service worker registration and precache; not comparable one-to-one with older cold tests'],portals};
fs.writeFileSync('dist/portal-transport-comparison.json',JSON.stringify(result,null,2)+'\n');
console.log('TAMAO_TRANSPORT_COMPARISON '+JSON.stringify(portals));
