// Portable local project, not a receipt, authorization or hosted backup.
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
import {renderStudioBrandedQuote} from './studio-branded-quote-candidate-v1.mjs';
import {compareStudioSaleScenarios} from './studio-sale-scenarios-candidate-v1.mjs';
import {renderStudioSpecializedKit} from './studio-specialized-kits-candidate-v1.mjs';
const schema='studio_suite_project_v1',maxBytes=262144;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function freeze(o){if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;}
function validate(data){
 if(!exact(data,['brand','quote','sales','style','planning'])||!exact(data.quote,['reference','customer','issued','validUntil','conditions','items'])||!exact(data.planning,['id','rows'])||!Array.isArray(data.quote.items)||data.quote.items.length<1||data.quote.items.length>20||!Array.isArray(data.sales?.scenarios)||data.sales.scenarios.length<1||data.sales.scenarios.length>10||!['classic','editorial','minimal'].includes(data.style))throw Error('INVALID_PROJECT');
 if(data.quote.items.some((r,i)=>r?.id!=='item-'+i)||data.sales.scenarios.some((r,i)=>r?.id!=='cenario-'+i))throw Error('INVALID_PROJECT_IDS');
 studioBrandProfile(data.brand);
 renderStudioBrandedQuote({...data.quote,brand:data.brand},{style:data.style});
 compareStudioSaleScenarios(data.sales);
 renderStudioSpecializedKit({...data.planning,brand:data.brand});
 return data;
}
export function serializeStudioSuiteProject(input){
 const text=JSON.stringify({schema,project:validate(input)},null,2)+'\n';
 if(new TextEncoder().encode(text).length>maxBytes)throw Error('PROJECT_LIMIT');return text;
}
export function parseStudioSuiteProject(text){
 if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)throw Error('PROJECT_LIMIT');
 let data;try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('PROJECT_JSON');}
 if(!exact(data,['schema','project'])||data.schema!==schema)throw Error('PROJECT_SCHEMA');
 return freeze(validate(data.project));
}
export async function readStudioSuiteProject(blob){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>maxBytes)throw Error('PROJECT_LIMIT');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await blob.arrayBuffer());}catch{throw Error('PROJECT_ENCODING');}
 return parseStudioSuiteProject(text);
}
