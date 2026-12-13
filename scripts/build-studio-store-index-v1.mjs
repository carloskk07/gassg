import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {STUDIO_SECTOR_APPROVED_TERMS} from '../supabase/functions/_shared/studio-sector-approved-catalog-candidate-v1.mjs';
import {createStudioSectorTermsResolver} from './studio-sector-terms-resolver-candidate-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';

// A production build reads the same independently reviewed terms that the
// server checks. Never use proposed prices, a browser flag or arbitrary JSON.
export function releasedStudioTerms(env){
  const flag=env.TAMAO_STUDIO_PAID_PACKAGES;
  if(flag===undefined||flag==='0')return null;
  if(flag!=='1'||!STUDIO_SECTOR_APPROVED_TERMS.length)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  return STUDIO_SECTOR_APPROVED_TERMS;
}
export function studioStoreIndex(approvals){
  if(!Array.isArray(approvals)||approvals.length<1)throw Error('STUDIO_APPROVED_RELEASE_REQUIRED');
  createStudioSectorTermsResolver({approvals});
  return Object.freeze(approvals.map(({offer:o,text,sha256})=>{
    const spec=studioSectorDeliverySpec(o.productKey);
    if(createHash('sha256').update(text,'utf8').digest('hex')!==sha256||o.durationDays!==30||
       o.grossCents!==MONEY_PRODUCTS.find(p=>p.key===spec.productKey&&p.delivery==='server')?.cents)throw Error('STUDIO_RELEASE_CONFLICT');
    return Object.freeze({key:o.productKey,id:o.id,digest:sha256,cents:o.grossCents,days:o.durationDays});
  }));
}

const css=`.ts-offline{display:flex;flex-wrap:wrap;align-items:center;gap:18px;margin:28px auto;padding:clamp(18px,3vw,32px);border-radius:22px;background:#093f36;color:#fff;box-sizing:border-box;max-width:1120px}
.ts-offline>div{flex:1 1 280px;min-width:0}.ts-offline small{font:700 .76rem system-ui;letter-spacing:.09em;color:#94e6bd}
.ts-offline h2{font:750 clamp(1.25rem,3vw,1.65rem)/1.25 system-ui;color:white;margin:.5em 0}
.ts-offline p{font:400 1rem/1.5 system-ui;color:#e5f7ee;margin:.45em 0;max-width:68ch}
.ts-offline a{box-sizing:border-box;display:inline-flex;min-height:48px;align-items:center;border-radius:14px;padding:12px 16px;text-decoration:none;font:700 .98rem system-ui;background:#cafa9b;color:#123e2b;max-width:100%}
.ts-offline a:hover{background:#e0ffbd}.ts-offline a:focus-visible{outline:3px solid white;outline-offset:4px}@media print{.ts-offline{display:none}}`;
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

// Static, opt-in product links. No field access, identifiers, attribution,
// query forwarding or tracking. The account checks the offer again.
export function writeStudioOfflineLinks(target,approvals){
  if(approvals===null)return 0;
  const entries=studioStoreIndex(approvals);
  const anchor='<section class="ts-next" aria-labelledby="ts-next-title">';
  const pages=[];
  for(const item of entries){
    const spec=studioSectorDeliverySpec(item.key);
    if(spec?.kind!=='extra')continue;
    const file=path.join(target,'ferramentas',spec.sector,'index.html');
    const html=fs.readFileSync(file,'utf8');
    if(html.split(anchor).length!==2||html.split('</head>').length!==2||html.includes('id="ts-offline-title"'))throw Error('STUDIO_OFFLINE_LINK_TARGET');
    const price=(item.cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
    const card='<aside class="ts-offline" aria-labelledby="ts-offline-title"><div><small>EXTRA OPCIONAL · USO OFFLINE</small>'+
      '<h2 id="ts-offline-title">'+escape(spec.title)+'</h2><p>'+escape(spec.description)+'</p>'+
      '<p>A ferramenta acima continua gratuita. Compra única de um ZIP com ferramenta HTML. Entre na sua conta e abra a Central Pro para conferir a oferta.</p></div>'+
      '<a href="/?pacote='+item.key+'#studio" rel="nofollow noreferrer" referrerpolicy="no-referrer">Ver extra · '+price+'</a></aside>';
    pages.push([file,html.replace('</head>','<style>'+css+'</style></head>').replace(anchor,()=>card+anchor)]);
  }
  for(const [file,html] of pages)fs.writeFileSync(file,html,'utf8');
  return pages.length;
}
