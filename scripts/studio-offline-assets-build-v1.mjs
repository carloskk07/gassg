// Deno bundles only module dependencies. Keep the same reviewed, pinned browser
// code as the free pages, including notices. No CDN or runtime network access.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const assets={
 zip:read('./studio-collection/zip.js').replace('export async function archive','async function archive'),
 qr:read('../js/qr-generator.js'),
 pdf:'/*\n'+read('./studio-collection/vendor/LICENSE.md').trim()+'\n*/\n'+
    read('./studio-collection/vendor/pdf-lib-1.17.1.min.js').replace(/\/\/# sourceMappingURL=.*$/m,'')
};
const output=new URL('./studio-offline-assets-v1.mjs',import.meta.url);
if(process.argv.includes('--write')){
 const compressed=Object.entries(assets).map(([k,v])=>[k,gzipSync(v,{level:9}).toString('base64')]);
 fs.writeFileSync(output,'// Generated with node scripts/studio-offline-assets-build-v1.mjs --write. Server only.\nexport const resources='+JSON.stringify(Object.fromEntries(compressed),null,2)+';\n');
}else{
 const {resources}=await import(output);
 for(const [k,v] of Object.entries(assets)){
  if(gunzipSync(Buffer.from(resources[k],'base64')).toString()!==v)throw Error('STUDIO_ASSET_MISMATCH '+k);
 }
}
