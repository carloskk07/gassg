// Local preflight: ensure the purchased customization can actually be rendered
// within the same byte limits as the recoverable server package. No network or
// paid file output. Return only immutable input and metadata, never ZIP bytes.
import {prepareStudioSectorPackage} from './studio-sector-server-delivery-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const freeze=v=>{if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;};
export async function prepareStudioPurchaseSnapshot(kind,input){
 if(!['suite','planner'].includes(kind)||!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_INPUT');
 const clone=structuredClone(input),id=kind==='suite'?clone.planning?.id:clone.id;
 if(typeof id!=='string')throw Error('INVALID_SECTOR');
 const key='studio_'+kind+'_'+id.replaceAll('-','_'),spec=studioSectorDeliverySpec(key);
 if(!spec||spec.kind!==kind||spec.sector!==id)throw Error('INVALID_SECTOR');
 const inputBytes=new TextEncoder().encode(JSON.stringify(clone)).length;
 // Reserve room for the authenticated envelope and avoid preflight success
 // on projects that the 256 KiB server request cannot accept.
 if(inputBytes>190000)throw Error('PROJECT_TOO_LARGE');
 const pack=await prepareStudioSectorPackage(key,clone);
 const bytes=pack.files.reduce((n,f)=>n+f.blob.size,0);
 if(bytes>1048576)throw Error('PACKAGE_TOO_LARGE');
 return Object.freeze({productKey:key,input:freeze(clone),bytes,files:pack.files.length});
}
