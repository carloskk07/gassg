// Portable local brand profile. Never a payment receipt, entitlement or session credential.
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
const fields=Object.freeze(['name','initials','tagline','primary','accent','contact']);
const schema='studio_brand_v1';
const maxBytes=16384;
export function serializeStudioBrandProfile(input){
 const brand=studioBrandProfile(input);
 return JSON.stringify({schema,...Object.fromEntries(fields.map(k=>[k,brand[k]]))},null,2)+'\n';
}
export function parseStudioBrandProfile(text){
 if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)throw Error('BRAND_FILE_LIMIT');
 let data;try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('BRAND_FILE_JSON');}
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==fields.length+1||data.schema!==schema||!fields.every(k=>Object.hasOwn(data,k)))throw Error('BRAND_FILE_SCHEMA');
 const valid=studioBrandProfile(Object.fromEntries(fields.map(k=>[k,data[k]])));
 return Object.freeze(Object.fromEntries(fields.map(k=>[k,valid[k]])));
}
export async function readStudioBrandProfile(blob){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>maxBytes)throw Error('BRAND_FILE_LIMIT');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await blob.arrayBuffer());}catch{throw Error('BRAND_FILE_ENCODING');}
 return parseStudioBrandProfile(text);
}
