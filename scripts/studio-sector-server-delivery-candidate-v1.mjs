// Server-side package preparation. Never trust a browser's manifest/hash.
// No storage, network or public endpoint. A trusted server must commit the
// generated digest in the canonical database before returning any files.
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {packageStudioPremiumSuite} from './studio-premium-suites-candidate-v1.mjs';
import {packageStudioSpecializedKit} from './studio-specialized-kits-candidate-v1.mjs';
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
const safeName=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(x);
const audiences=['marketing','customer','internal','operations'];
const state=kind=>Object.freeze({kind});
export async function prepareStudioSectorPackage(productKey,input){
 const spec=studioSectorDeliverySpec(productKey);
 if(!spec||spec.kind==='campaign')throw Error('SECTOR_SERVER_RENDER_UNAVAILABLE');
 let files;
 if(spec.kind==='suite'){
  if(!exact(input,['brand','quote','sales','style','planning'])||input.planning?.id!==spec.sector)throw Error('SECTOR_INPUT_MISMATCH');
  const result=await packageStudioPremiumSuite(input);
  if(result.profile.id!==spec.sector||result.packages.length!==4||result.packages.some((p,i)=>p.audience!==audiences[i]||p.files.length!==[8,2,4,3][i]))throw Error('SECTOR_PACKAGE_MISMATCH');
  files=[...result.packages.map(p=>({name:p.name,audience:p.audience,blob:p.zip})),{name:'tamao-guia.html',audience:'guide',blob:result.guide}];
 }else{
  if(!exact(input,['id','brand','rows'])||input.id!==spec.sector)throw Error('SECTOR_INPUT_MISMATCH');
  const result=await packageStudioSpecializedKit(input);
  if(result.profile.id!==spec.sector||result.files.length!==3)throw Error('SECTOR_PACKAGE_MISMATCH');
  files=[{name:result.name,audience:'operations',blob:result.zip}];
 }
 let total=0;const seen=new Set(),manifest=[];
 for(const f of files){
  if(!safeName(f.name)||seen.has(f.name.toLowerCase())||!(f.blob instanceof Blob)||f.blob.size<1||!['application/zip','text/html;charset=utf-8'].includes(f.blob.type))throw Error('SECTOR_INVALID_FILE');
  seen.add(f.name.toLowerCase());total+=f.blob.size;if(total>32_000_000)throw Error('SECTOR_SIZE_LIMIT');
  manifest.push(Object.freeze({name:f.name,audience:f.audience,bytes:f.blob.size,mime:f.blob.type,sha256:await digest(f.blob)}));
 }
 const manifestBlob=new Blob([JSON.stringify({schema:'studio_sector_server_package_v1',productKey,version:spec.version,files:manifest})],{type:'application/json'});
 return Object.freeze({productKey,version:spec.version,manifest:Object.freeze(manifest),sha256:await digest(manifestBlob),files:Object.freeze(files.map(Object.freeze))});
}
// Trusted server composition; commit must independently validate canonical
// order and receipt in one transaction. No browser-supplied digest accepted.
// Deterministic bytes permit an exact retry, not a new output after consumption.
export async function deliverStudioSectorPackage({enabled=false,orderId,ownerId,productKey,input}={},deps={}){
 if(enabled!==true)return state('disabled');
 if(!uuid(orderId)||!uuid(ownerId)||!studioSectorDeliverySpec(productKey)||studioSectorDeliverySpec(productKey).kind==='campaign')return state('unavailable');
 if(typeof deps.loadContext!=='function'||typeof deps.commit!=='function')throw Error('SECTOR_DELIVERY_ADAPTER_UNAVAILABLE');
 const ctx=await deps.loadContext({p_order:orderId,p_owner:ownerId});
 if(ctx?.expected?.id!==orderId||ctx.expected.ownerId!==ownerId||ctx.expected.productKey!==productKey)return state('unavailable');
 if(ctx.receiptState!=='confirmed'||ctx.reversedCents!==0||!['absent','active'].includes(ctx.grantState))return state('blocked');
 const prepared=await prepareStudioSectorPackage(productKey,input);
 let result;
 try{result=await deps.commit({p_order:orderId,p_owner:ownerId,p_product:productKey,p_sha:prepared.sha256,p_files:prepared.files.length});}catch{return state('review');}
 if(!['delivered','replayed'].includes(result))return state(['disabled','blocked','unavailable','conflict','expired'].includes(result)?result:'review');
 // Only return files after durable exact commit; do not return if uncertain.
 return Object.freeze({kind:result,package:prepared});
}
