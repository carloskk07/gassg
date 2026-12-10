// Internal candidate: local file processing, no public mount, checkout or entitlement.
import {planStudioBatchExports} from './studio-batch-export-plan-candidate-v1.mjs';
import {archive} from './studio-collection/zip.js';
const types=Object.freeze({png:'image/png',jpeg:'image/jpeg',webp:'image/webp'});
const allowed=new Set(Object.values(types));
const stop=signal=>{if(signal?.aborted)throw Error('BATCH_CANCELLED');};
export function browserStudioImageRuntime(){
 return {
  async decode(blob){
   const bitmap=await createImageBitmap(blob);
   return {width:bitmap.width,height:bitmap.height,source:bitmap,close:()=>bitmap.close()};
  },
  async encode(image,job){
   const canvas=document.createElement('canvas');canvas.width=job.width;canvas.height=job.height;
   try{
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('CANVAS_UNAVAILABLE');
    if(job.format==='jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);}
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(image.source,job.x,job.y,job.drawWidth,job.drawHeight);
    return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('ENCODE_FAILED')),types[job.format],.9));
   }finally{canvas.width=1;canvas.height=1;}
  }
 };
}
function validDecoded(d){return d&&typeof d.close==='function'&&Number.isSafeInteger(d.width)&&Number.isSafeInteger(d.height)&&d.width>=1&&d.height>=1&&d.width<=12000&&d.height<=12000&&d.width*d.height<=24000000;}
export async function executeStudioBatchExports(files,profiles,{runtime,signal,onProgress}={}){
 stop(signal);
 if(!Array.isArray(files)||files.length<1||files.length>24||!Array.isArray(profiles)||profiles.length<1||profiles.length>6||files.length*profiles.length>72)throw Error('INVALID_BATCH_LIMIT');
 if(!runtime||typeof runtime.decode!=='function'||typeof runtime.encode!=='function')throw Error('RUNTIME_REQUIRED');
 // Snapshot selection and profile inputs before async work.
 const input=files.map((blob,i)=>{
  if(!(blob instanceof Blob)||!allowed.has(blob.type)||blob.size<1||blob.size>16000000)throw Error('INVALID_IMAGE');
  return {id:'image-'+String(i+1).padStart(2,'0'),blob};
 });
 const rules=profiles.map(p=>({...p}));
 if(input.reduce((s,x)=>s+x.blob.size,0)>40000000)throw Error('INPUT_BUDGET');
 // Validate all profiles before decoding any input.
 planStudioBatchExports(rules,[{id:'probe',width:1,height:1,bytes:1}]);
 const metadata=[];
 for(const x of input){
  stop(signal);const d=await runtime.decode(x.blob);
  try{stop(signal);if(!validDecoded(d))throw Error('INVALID_DECODE');metadata.push({id:x.id,width:d.width,height:d.height,bytes:x.blob.size});}
  finally{d?.close?.();}
 }
 const plan=planStudioBatchExports(rules,metadata),output=[];let bytes=0;
 for(const x of input){
  stop(signal);const d=await runtime.decode(x.blob);
  try{
   stop(signal);const m=metadata.find(v=>v.id===x.id);
   if(!validDecoded(d)||d.width!==m.width||d.height!==m.height)throw Error('DECODE_CHANGED');
   for(const job of plan.jobs.filter(j=>j.inputId===x.id)){
    stop(signal);const blob=await runtime.encode(d,job);stop(signal);
    if(!(blob instanceof Blob)||blob.type!==types[job.format]||blob.size===0)throw Error('ENCODE_FORMAT_MISMATCH');
    bytes+=blob.size;if(bytes>32000000)throw Error('OUTPUT_BYTES_BUDGET');
    output.push({name:job.name,blob});
    onProgress?.(Object.freeze({completed:output.length,total:plan.jobs.length}));stop(signal);
   }
  }finally{d?.close?.();}
 }
 stop(signal);const zip=await archive(output);stop(signal);
 return Object.freeze({zip,count:output.length,bytes,files:Object.freeze(output.map(x=>Object.freeze({name:x.name,size:x.blob.size,type:x.blob.type})))});
}
