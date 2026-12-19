// Browser-only rasterization of internally generated SVG. No external images, network or uploads.
import {renderStudioCampaign} from './studio-campaign-factory-candidate-v1.mjs';
import {packageStudioVerifiedLocalFiles} from './studio-local-integrity-candidate-v1.mjs';
const sizes=Object.freeze([[1080,1080],[1080,1920],[1600,900]]);
async function rasterize(asset,w,h){
 const url=URL.createObjectURL(new Blob([asset.content],{type:'image/svg+xml'})),img=new Image(),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 try{img.src=url;await img.decode();if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('PNG_DIMENSIONS');const ctx=canvas.getContext('2d');if(!ctx)throw Error('CANVAS_UNAVAILABLE');ctx.drawImage(img,0,0,w,h);const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG_ENCODING')),'image/png'));if(blob.type!=='image/png'||!blob.size)throw Error('PNG_ENCODING');return {name:asset.name.replace(/\.svg$/,'.png'),blob};}
 finally{URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
}
export async function renderStudioCampaignBrowserFiles(input,{includePng=true}={}){
 if(typeof includePng!=='boolean')throw Error('INVALID_PNG_OPTION');const rendered=renderStudioCampaign(input);
 const assets=rendered.assets.map(a=>({name:a.name,blob:new Blob([a.content],{type:a.mime})}));
 if(includePng)for(const [i,[w,h]] of sizes.entries())assets.push(await rasterize(rendered.assets[i],w,h));
 return Object.freeze({assets:Object.freeze(assets.map(Object.freeze)),profile:rendered.profile,copy:rendered.copy});
}
export async function packageStudioCampaignBrowser(input,options){
 const rendered=await renderStudioCampaignBrowserFiles(input,options);
 const result=await packageStudioVerifiedLocalFiles(rendered.assets);
 return Object.freeze({...result,name:'tamao-campanha-'+rendered.profile.id+'.zip',profile:rendered.profile,copy:rendered.copy});
}
