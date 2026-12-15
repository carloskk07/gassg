// Internal candidate: prepare ALL original packages before a future atomic
// delivery transaction. Never mount this in a public asset or return these
// payloads to the browser before a paid entitlement is durably committed.
import {prepareStudioOfflinePackage} from './studio-offline-package-v1.mjs';
import {prepareStudioSectorPackage} from './studio-sector-server-delivery-candidate-v1.mjs';
import {decodeStudioSectorRecovery} from './studio-sector-package-decode-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const MAX_PACKAGE=1048576,MAX_BATCH=8388608;
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
function encode(bytes){let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw);}
export async function prepareStudioBundlePackages({enabled=false,reservationId,quote,inputs}={}){
 if(enabled!==true)throw Error('BUNDLE_PACKAGE_DISABLED');
 if(!uuid(reservationId)||!quote||quote.passes!==true||quote.currency!=='BRL'||quote.chargeAllowed!==false||quote.activationAuthorized!==false||!integer(quote.total)||quote.total<1||quote.total>11800||!Array.isArray(quote.lines)||quote.lines.length<2||quote.lines.length>20||!Array.isArray(inputs)||inputs.length!==quote.lines.length)throw Error('BUNDLE_PACKAGE_INVALID');
 const q=structuredClone(quote),data=structuredClone(inputs);
 const lines=[...q.lines].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 if(new Set(lines.map(l=>l.key)).size!==lines.length||lines.some(l=>{const spec=studioSectorDeliverySpec(l.key);return !spec||spec.kind==='campaign'||l.passes!==true||!integer(l.grossCents)||l.grossCents<1||!integer(l.listCents)||!integer(l.discountCents)||l.listCents-l.discountCents!==l.grossCents||!uuid(l.offerId)||!hex(l.approvalSha256)||l.durationDays!==30;})||lines.reduce((s,l)=>s+l.grossCents,0)!==q.total)throw Error('BUNDLE_PACKAGE_INVALID');
 const byKey=new Map();
 for(const item of data){
  if(!exact(item,['productKey','input'])||!lines.some(l=>l.key===item.productKey)||byKey.has(item.productKey))throw Error('BUNDLE_PACKAGE_SELECTION');
  byKey.set(item.productKey,item.input);
 }
 const packages=[];let bytes=0;
 for(const l of lines){
  const spec=studioSectorDeliverySpec(l.key),prepare=spec.kind==='extra'?prepareStudioOfflinePackage:prepareStudioSectorPackage;
  const p=await prepare(l.key,byKey.get(l.key));
  if(p.productKey!==l.key||!hex(p.sha256)||p.version!==spec.version)throw Error('BUNDLE_PACKAGE_INVALID');
  const manifest=JSON.stringify({schema:'studio_sector_server_package_v1',productKey:p.productKey,version:p.version,files:p.manifest});
  const files=[];let packageBytes=0;
  for(const f of p.files){
   packageBytes+=f.blob.size;bytes+=f.blob.size;
   if(packageBytes>MAX_PACKAGE||bytes>MAX_BATCH)throw Error('BUNDLE_PACKAGE_SIZE_LIMIT');
   files.push(encode(new Uint8Array(await f.blob.arrayBuffer())));
  }
  const payload=Object.freeze({manifest,files:Object.freeze(files)});
  // Decode the original bytes with the existing strict canonical validator.
  await decodeStudioSectorRecovery(l.key,p.sha256,payload);
  packages.push(Object.freeze({productKey:l.key,offerId:l.offerId,approvalSha256:l.approvalSha256,grossCents:l.grossCents,sha256:p.sha256,fileCount:files.length,bytes:packageBytes,payload}));
 }
 const index=JSON.stringify({schema:'studio_bundle_package_index_v1',reservationId,totalCents:q.total,packages:packages.map(({payload,...meta})=>meta)});
 return Object.freeze({kind:'prepared_internal',reservationId,totalCents:q.total,bytes,index,indexSha256:await digest(index),packages:Object.freeze(packages),deliveryAuthorized:false,activationAuthorized:false,moneyMoved:false});
}
