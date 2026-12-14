import fs from 'node:fs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';

import {studioStoreIndex} from './build-studio-store-index-v1.mjs';
import {STUDIO_SECTOR_APPROVED_TERMS} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';

// Only the Admin build calls this. Do not expose generator code or credentials.
export function writeStudioMoneyAssets(dir,terms=STUDIO_SECTOR_APPROVED_TERMS){
  const release=Array.isArray(terms)&&terms.length===0?[]:studioStoreIndex(terms);
  const target=path.join(dir,'studio-money');
  fs.mkdirSync(target,{recursive:true});
  const read=name=>fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
  for(const name of ['studio-money-v1','studio-premium-pilot-economics-v1','studio-money-review-v1','studio-money-check-v1','studio-money-admin-v1']){
    const content=read(name+'.mjs').replaceAll(".mjs'",".js'");
    fs.writeFileSync(path.join(target,name+'.js'),content,'utf8');
  }
  fs.writeFileSync(path.join(target,'index.js'),
    "import {mountMoneyAdmin} from './studio-money-admin-v1.js';\n"+
    'const catalog='+JSON.stringify(MONEY_PRODUCTS)+';\n'+
    'const release='+JSON.stringify(release)+';\n'+
    'export const mount=(root,current,references,loadSeller,checkServer)=>mountMoneyAdmin(root,{catalog,release,current,references,loadSeller,checkServer});\n','utf8');
  return read('studio-money-portal-v1.js');
}
