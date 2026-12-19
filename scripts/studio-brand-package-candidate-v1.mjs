// Internal candidate: package the generated brand assets using the existing local ZIP engine.
import {renderStudioBrandKit} from './studio-brand-kit-candidate-v1.mjs';
import {archive} from './studio-collection/zip.js';
export async function packageStudioBrandKit(input){
 const assets=renderStudioBrandKit(input);
 const zip=await archive(assets.map(a=>({name:a.name,blob:new Blob([a.content],{type:a.mime})})));
 return Object.freeze({zip,files:Object.freeze(assets.map(a=>a.name))});
}
