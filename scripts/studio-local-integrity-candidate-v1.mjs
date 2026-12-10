// Local integrity list, not a signature, receipt, entitlement or proof of delivery.
import {archive} from './studio-collection/zip.js';
const nameOk=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(v)&&v.toLowerCase()!=='integridade.json';
const mimeOk=v=>['image/svg+xml','image/png','image/jpeg','image/webp','text/html;charset=utf-8','text/csv;charset=utf-8','application/json','application/pdf'].includes(v);
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const maxBytes=32_000_000;
function validate(files){
 if(!Array.isArray(files)||files.length<1||files.length>110)throw Error('INVALID_DELIVERY_FILES');
 const seen=new Set();let total=0;
 return files.map(f=>{
  if(!exact(f,['name','blob'])||!nameOk(f.name)||seen.has(f.name.toLowerCase())||!(f.blob instanceof Blob)||f.blob.size<1||!mimeOk(f.blob.type))throw Error('INVALID_DELIVERY_FILE');
  seen.add(f.name.toLowerCase());total+=f.blob.size;if(total>maxBytes)throw Error('DELIVERY_SIZE_LIMIT');
  return Object.freeze({name:f.name,blob:f.blob});
 });
}
async function digest(blob){
 if(!globalThis.crypto?.subtle)throw Error('INTEGRITY_UNAVAILABLE');
 return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function createStudioIntegrityManifest(files){
 const selected=validate(files),entries=[];
 for(const f of selected)entries.push(Object.freeze({name:f.name,bytes:f.blob.size,mime:f.blob.type,sha256:await digest(f.blob)}));
 return Object.freeze({schema:'studio_local_integrity_v1',algorithm:'SHA-256',files:Object.freeze(entries)});
}
export async function verifyStudioIntegrityManifest(files,manifest){
 const selected=validate(files);
 if(!exact(manifest,['schema','algorithm','files'])||manifest.schema!=='studio_local_integrity_v1'||manifest.algorithm!=='SHA-256'||!Array.isArray(manifest.files)||manifest.files.length!==selected.length)return false;
 const entries=new Map();let total=0;
 for(const e of manifest.files){
  if(!exact(e,['name','bytes','mime','sha256'])||!nameOk(e.name)||entries.has(e.name.toLowerCase())||!Number.isSafeInteger(e.bytes)||e.bytes<1||!mimeOk(e.mime)||!hex(e.sha256))return false;
  total+=e.bytes;if(total>maxBytes)return false;
  entries.set(e.name.toLowerCase(),Object.freeze({...e}));
 }
 for(const f of selected){
  const e=entries.get(f.name.toLowerCase());
  if(!e||e.name!==f.name||e.bytes!==f.blob.size||e.mime!==f.blob.type||e.sha256!==await digest(f.blob))return false;
 }
 return true;
}
export async function packageStudioVerifiedLocalFiles(files){
 const selected=validate(files),manifest=await createStudioIntegrityManifest(selected);
 const manifestBlob=new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'});
 const zip=await archive([...selected,{name:'integridade.json',blob:manifestBlob}]);
 return Object.freeze({zip,manifest,files:Object.freeze([...selected.map(f=>f.name),'integridade.json'])});
}
