import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
const MAX_BYTES=1_048_576;
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const fileName=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(x);
function encode(bytes){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);}

export async function decodeStudioSectorRecovery(productKey,sha,payload){
 const spec=studioSectorDeliverySpec(productKey);
 if(!spec||spec.kind==='campaign'||!hex(sha)||!exact(payload,['manifest','files'])||typeof payload.manifest!=='string'||payload.manifest.length>8192||!Array.isArray(payload.files)||payload.files.length!==(spec.kind==='suite'?5:1))throw Error('SECTOR_RECOVERY_INVALID');
 if(await digest(new Blob([payload.manifest]))!==sha)throw Error('SECTOR_RECOVERY_HASH');
 const m=JSON.parse(payload.manifest);
 if(!exact(m,['schema','productKey','version','files'])||m.schema!=='studio_sector_server_package_v1'||m.productKey!==productKey||m.version!==spec.version||!Array.isArray(m.files)||m.files.length!==payload.files.length)throw Error('SECTOR_RECOVERY_INVALID');
 const audiences=spec.kind==='suite'?['marketing','customer','internal','operations','guide']:['operations'],files=[],seen=new Set();let total=0;
 for(let i=0;i<m.files.length;i++){
  const f=m.files[i],encoded=payload.files[i],mime=audiences[i]==='guide'?'text/html;charset=utf-8':'application/zip';
  if(!exact(f,['name','audience','bytes','mime','sha256'])||!fileName(f.name)||seen.has(f.name.toLowerCase())||f.audience!==audiences[i]||f.mime!==mime||!hex(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<1||typeof encoded!=='string'||encoded.length!==4*Math.ceil(f.bytes/3)||encoded.length>4*Math.ceil(MAX_BYTES/3))throw Error('SECTOR_RECOVERY_INVALID');
  total+=f.bytes;if(total>MAX_BYTES)throw Error('SECTOR_RECOVERY_SIZE_LIMIT');
  const raw=atob(encoded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if(bytes.length!==f.bytes||encode(bytes)!==encoded)throw Error('SECTOR_RECOVERY_INVALID');
  const blob=new Blob([bytes],{type:mime});if(await digest(blob)!==f.sha256)throw Error('SECTOR_RECOVERY_HASH');
  seen.add(f.name.toLowerCase());files.push(Object.freeze({name:f.name,audience:f.audience,blob}));
 }
 return Object.freeze({productKey,version:spec.version,sha256:sha,files:Object.freeze(files)});
}
