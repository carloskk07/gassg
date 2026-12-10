// Internal geometry and resource budget planner. No image execution, payment or delivery.
export function planStudioBatchExports(profiles,inputs){
 if(!Array.isArray(profiles)||!Array.isArray(inputs)||profiles.length<1||profiles.length>6||inputs.length<1||inputs.length>24||profiles.length*inputs.length>72)throw Error('INVALID_BATCH_LIMIT');
 const pSeen=new Set(),iSeen=new Set(),id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,40}$/.test(v),integer=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 for(const p of profiles){
  if(!p||Array.isArray(p)||Object.keys(p).length!==5||!['id','width','height','mode','format'].every(k=>Object.hasOwn(p,k))||!id(p.id)||pSeen.has(p.id)||!integer(p.width,32,4096)||!integer(p.height,32,4096)||p.width*p.height>12000000||!['contain','cover'].includes(p.mode)||!['png','jpeg','webp'].includes(p.format))throw Error('INVALID_PROFILE');
  pSeen.add(p.id);
 }
 for(const i of inputs){
  if(!i||Array.isArray(i)||Object.keys(i).length!==4||!['id','width','height','bytes'].every(k=>Object.hasOwn(i,k))||!id(i.id)||iSeen.has(i.id)||!integer(i.width,1,12000)||!integer(i.height,1,12000)||i.width*i.height>24000000||!integer(i.bytes,1,16000000))throw Error('INVALID_IMAGE');
  iSeen.add(i.id);
 }
 if(inputs.reduce((s,i)=>s+i.bytes,0)>40000000)throw Error('INPUT_BUDGET');
 const jobs=[];let totalPixels=0;
 for(const i of inputs)for(const p of profiles){
  const scale=(p.mode==='contain'?Math.min:Math.max)(p.width/i.width,p.height/i.height),drawWidth=i.width*scale,drawHeight=i.height*scale;
  totalPixels+=p.width*p.height;if(totalPixels>100000000)throw Error('OUTPUT_BUDGET');
  jobs.push(Object.freeze({inputId:i.id,profileId:p.id,width:p.width,height:p.height,drawWidth,drawHeight,x:(p.width-drawWidth)/2,y:(p.height-drawHeight)/2,mode:p.mode,format:p.format,name:String(jobs.length+1).padStart(3,'0')+'-'+i.id+'-'+p.id+'.'+(p.format==='jpeg'?'jpg':p.format)}));
 }
 return Object.freeze({jobs:Object.freeze(jobs),totalPixels,execution:'sequential',estimatedRawOutputBytes:totalPixels*4});
}
