// Release-only customer assets. Keep canonical shared modules under scripts/
// and do not add startup payload or ship these assets to Partner/Admin.
import fs from 'node:fs';
import {tools as fiscalTools} from './fiscal/catalog.mjs';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {previewFor} from './studio-showcase-preview-v1.mjs';
import {publicStudioStoreIndex} from './build-studio-store-index-v1.mjs';
// Versioned release decision; a build environment may explicitly turn the
// feature off without dropping saved data or changing the Edge function.
// Never merge the enablement commit before post-migration recovery is verified.
export function studioPrivateEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PRIVATE_ENABLED;
 if(flag===undefined||flag==='1')return true;
 if(flag==='0')return false;
 throw Error('TAMAO_STUDIO_PRIVATE_ENABLED must be 0 or 1');
}
// Separate, closed-by-default candidate UI gate. This never grants access.
export function studioExtraUiEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_EXTRA_UI_ENABLED;
 if(flag===undefined||flag==='0')return false;
 if(flag==='1')return true;
 throw Error('TAMAO_STUDIO_EXTRA_UI_ENABLED must be 0 or 1');
}
// Internal preview only; disabled in normal builds, not a paid entitlement.
export function studioProPreviewEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PRO_PREVIEW;
 if(flag===undefined||flag==='0')return false;
 if(flag==='1')return true;
 throw Error('TAMAO_STUDIO_PRO_PREVIEW must be 0 or 1');
}
export function studioSectorPreviewEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_SECTOR_PREVIEW;
 if(flag===undefined||flag==='0')return false;
 if(flag==='1'&&studioProPreviewEnabled(env))return true;
 throw Error('Studio sector preview requires TAMAO_STUDIO_PRO_PREVIEW=1 and explicit sector opt-in');
}
// Publica release. Explicit rollback may hide management without taking
// existing hosted pages offline. Disabling private Studio also hides the UI.
export function studioPublicaUiEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PUBLICA_UI;
 if(flag==='0')return false;
 const route=env.TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED;
 const eligible=studioPrivateEnabled(env)&&(route===undefined||route==='1');
 if(flag===undefined)return eligible;
 if(flag==='1'&&eligible)return true;
 throw Error('TAMAO_STUDIO_PUBLICA_UI requires 0 or 1 with the Studio account and hosting route enabled');
}
export function writeStudioAccountAssets(target,{publicaEnabled=false,publicationEnabled=false,extraEnabled=false,proPreviewEnabled=false,sectorPreviewEnabled=false,approvedPackages=null,bundlePreviewEnabled=false}={}){
 const store=approvedPackages===null?null:publicStudioStoreIndex(approvedPackages);
 if(bundlePreviewEnabled===true&&!store)throw Error('STUDIO_BUNDLE_PREVIEW_REQUIRES_STORE');
 if(store&&(proPreviewEnabled||sectorPreviewEnabled))throw Error('STUDIO_STORE_PREVIEW_CONFLICT');
 if(sectorPreviewEnabled===true&&proPreviewEnabled!==true)throw Error('Studio sector preview requires Pro assets');
 const dir=path.join(target,'js');
 for(const name of ['studio-document-v1','studio-account-controller-v1','studio-account-workspace-v1']){
  const src=new URL('./'+name+'.mjs',import.meta.url);
  const output=fs.readFileSync(src,'utf8').replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'").replaceAll("'./studio-account-controller-v1.mjs'","'./studio-account-controller-v1.js'");
  fs.writeFileSync(path.join(dir,name+'.js'),output,'utf8');
 }
 for(const name of ['studio-account-portal-candidate.js','studio-account-route-v1.js']){
  fs.copyFileSync(new URL('./'+name,import.meta.url),path.join(dir,name));
 }
 if(publicaEnabled===true){
  for(const name of ['studio-publica-workspace-v1.js','studio-publica-workspace-v1.css','studio-publica-workspace-v1.edit.js'])fs.copyFileSync(new URL('./'+name,import.meta.url),path.join(dir,name));
  const portal=path.join(dir,'studio-account-portal-candidate.js'),source=fs.readFileSync(portal,'utf8'),anchor='const publicaEnabled=false;';
  if(source.split(anchor).length!==2)throw Error('STUDIO_PUBLICA_UI_GATE');
  fs.writeFileSync(portal,source.replace(anchor,'const publicaEnabled=true;'),'utf8');
  const route=path.join(dir,'studio-account-route-v1.js'),landing=fs.readFileSync(route,'utf8');
  if(landing.split(anchor).length!==2)throw Error('STUDIO_PUBLICA_ROUTE_ANCHOR');
  fs.writeFileSync(route,landing.replace(anchor,'const publicaEnabled=true;'),'utf8');
 }
 if(extraEnabled===true){
  const names=['studio-extra-workspace-candidate','studio-extra-workspace-ui-candidate','studio-extra-customer-transport-v1','studio-extra-customer-mount-v1'];
  for(const name of names){
   let output=fs.readFileSync(new URL('./'+name+'.mjs',import.meta.url),'utf8');
   for(const dep of [...names,'studio-document-v1'])output=output.replaceAll("'./"+dep+".mjs'","'./"+dep+".js'");
   fs.writeFileSync(path.join(dir,name+'.js'),output,'utf8');
  }
  const portal=path.join(dir,'studio-account-portal-candidate.js'),source=fs.readFileSync(portal,'utf8'),anchor='const extraEnabled=false;';
  if(source.split(anchor).length!==2)throw Error('Studio extra UI gate changed');
  fs.writeFileSync(portal,source.replace(anchor,'const extraEnabled=true;'),'utf8');
  const route=path.join(dir,'studio-account-route-v1.js'),text=fs.readFileSync(route,'utf8'),copy='uma página por conta';
  if(text.split(copy).length!==2)throw Error('Studio free capacity copy changed');
  fs.writeFileSync(route,text.replace(copy,'uma página gratuita por conta'),'utf8');
 }
 if(proPreviewEnabled===true||store){
  const proDir=path.join(dir,'studio-pro');fs.mkdirSync(path.join(proDir,'studio-collection'),{recursive:true});
  const names=['studio-pro-workbench-candidate-v1.mjs','studio-business-kit-workspace-candidate-v1.mjs','studio-business-kit-candidate-v1.mjs','studio-premium-suites-candidate-v1.mjs','studio-specialized-kits-candidate-v1.mjs','studio-specialized-kits-workspace-candidate-v1.mjs','studio-suite-discovery-candidate-v1.mjs','studio-suite-portable-project-candidate-v1.mjs','studio-brand-kit-candidate-v1.mjs','studio-portable-brand-candidate-v1.mjs','studio-branded-quote-candidate-v1.mjs','studio-sale-scenarios-candidate-v1.mjs','studio-discount-batch-candidate-v1.mjs','studio-local-integrity-candidate-v1.mjs','studio-campaign-factory-candidate-v1.mjs','studio-campaign-factory-workspace-candidate-v1.mjs','studio-campaign-png-browser-candidate-v1.mjs','studio-editorial-production-candidate-v1.mjs','studio-editorial-workspace-candidate-v1.mjs','studio-business-kit-workspace-candidate.css','studio-collection/zip.js'];
  const commercialNames=['studio-sector-purchase-snapshot-candidate-v1.mjs','studio-sector-server-delivery-candidate-v1.mjs','studio-sector-purchase-journey-candidate-v1.mjs','studio-sector-delivery-ui-candidate-v1.mjs','studio-sector-package-decode-v1.mjs','studio-premium-catalog-ui-v1.mjs','studio-premium-catalog-client-v1.mjs','studio-premium-checkout-ui-candidate.mjs','studio-premium-checkout-client-candidate.mjs'];
  const storeExcludes=/studio-(pro-workbench|campaign-|editorial-)/;
  for(const name of [...names,...commercialNames]){
   if(store&&storeExcludes.test(name))continue;
   const source=fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
   fs.writeFileSync(path.join(proDir,name),source.replaceAll('../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs','./studio-sector-delivery-registry-candidate-v1.mjs'),'utf8');
  }
  fs.copyFileSync(new URL('../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs',import.meta.url),path.join(proDir,'studio-sector-delivery-registry-candidate-v1.mjs'));
  if(sectorPreviewEnabled===true||store){
   for(const name of ['studio-premium-history-ui-v1.mjs','studio-sector-history-recovery-candidate-v1.mjs',store?'studio-money-store-v1.mjs':'studio-sector-portal-composition-candidate-v1.mjs']){
    const source=fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
    fs.writeFileSync(path.join(proDir,name),source.replaceAll('../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs','./studio-sector-delivery-registry-candidate-v1.mjs'),'utf8');
   }
   const portal=path.join(dir,'studio-account-portal-candidate.js'),source=fs.readFileSync(portal,'utf8'),anchor='const sectorPreviewEnabled=false;';
   if(source.split(anchor).length!==2)throw Error('Studio sector preview gate changed');
   if(store){
    fs.copyFileSync(new URL('./studio-order-help-v1.mjs',import.meta.url),path.join(proDir,'studio-order-help-v1.mjs'));
    // Public copy only. Price and eligibility are still checked at checkout.
    const selections=store.map(({key,cents})=>{
     const p=MONEY_PRODUCTS.find(item=>item.key===key);
     const fiscal=fiscalTools.find(t=>t.extra===p.slug);
     return [key,{kind:p.kind,title:p.title,cents,slug:p.slug||null,sector:p.sector||null,
      benefit:p.kind==='extra'?previewFor(p.slug).benefit+(fiscal?' Inclui o módulo fiscal “'+fiscal.bonus+'” no mesmo arquivo.':''):p.description}];
    });
    const landing=path.join(dir,'studio-account-route-v1.js');
    const template=fs.readFileSync(landing,'utf8'),slot='const loadSelection=null;';
    if(template.split(slot).length!==2)throw Error('STUDIO_SELECTION_ANCHOR');
    fs.writeFileSync(path.join(dir,'studio-selection-v1.mjs'),'const options=new Map('+JSON.stringify(selections)+');\nexport const selectionFor=key=>options.get(key);\n','utf8');
    fs.copyFileSync(new URL('./studio-selection-v1.css',import.meta.url),path.join(dir,'studio-selection-v1.css'));
    fs.writeFileSync(landing,template.replace(slot,"const loadSelection=()=>import('./studio-selection-v1.mjs');"),'utf8');
    if(bundlePreviewEnabled===true)for(const name of ['studio-bundle-customer-candidate-v1.mjs','studio-bundle-panel-candidate-v1.mjs'])fs.copyFileSync(new URL('./'+name,import.meta.url),path.join(proDir,name));
    const bundleImport=bundlePreviewEnabled===true?"import {mountStudioBundlePanel} from './studio-bundle-panel-candidate-v1.mjs';\n":'';
    const storefront=bundleImport+"import {mountStudioMoneyStore} from './studio-money-store-v1.mjs';\n"+
      'const index='+JSON.stringify(store)+';\nexport const mountStudioSectorPortal=(root,opts)=>mountStudioMoneyStore(root,{...opts,index,'+(bundlePreviewEnabled===true?'mountBundle:mountStudioBundlePanel,':'')+'submitSupport:(payload,scope)=>publicRequestSubmit(payload,scope)});\n';
    fs.writeFileSync(path.join(proDir,'studio-money-entry-v1.mjs'),storefront,'utf8');
    const customer=source.replace(anchor,'const sectorPreviewEnabled=true;')
      .replace('const storeEnabled=false;', 'const storeEnabled=true;')
      .replace('./studio-pro/studio-sector-portal-composition-candidate-v1.mjs','./studio-pro/studio-money-entry-v1.mjs')
      .replace('Central Pro — validação interna','TAMÃO Studio Pro')
      .replace('Ferramentas locais em avaliação. Nenhum pedido ou benefício comercial é liberado aqui.','Pacotes profissionais avulsos e histórico de compras. Consulte os preços e confira sua prévia antes de pagar.');
    if(!customer.includes('const storeEnabled=true;')||!customer.includes('studio-money-entry-v1.mjs')||customer.includes('validação interna'))throw Error('STUDIO_STORE_ANCHOR');
    fs.writeFileSync(portal,customer,'utf8');
   }else{
   fs.writeFileSync(portal,source.replace(anchor,'const sectorPreviewEnabled=true;'),'utf8');
   }
  }
  const portal=path.join(dir,'studio-account-portal-candidate.js'),source=fs.readFileSync(portal,'utf8'),anchor='const proPreviewEnabled=false;';
  if(source.split(anchor).length!==2)throw Error('Studio Pro preview gate changed');
  fs.writeFileSync(portal,source.replace(anchor,'const proPreviewEnabled=true;'),'utf8');
 }
 if(publicationEnabled){
  const portal=path.join(dir,'studio-account-portal-candidate.js');
  const source=fs.readFileSync(portal,'utf8'),anchor='const publicationEnabled=false;';
  if(source.split(anchor).length!==2)throw Error('Studio publication gate changed');
  fs.writeFileSync(portal,source.replace(anchor,'const publicationEnabled=true;'),'utf8');
  const route=path.join(dir,'studio-account-route-v1.js');
  const text=fs.readFileSync(route,'utf8'),privateCopy='Nesta etapa, nenhuma criação é publicada na internet.';
  if(text.split(privateCopy).length!==2)throw Error('Studio private copy changed');
  fs.writeFileSync(route,text.replace(privateCopy,'Você pode solicitar a publicação voluntária de uma versão salva, sujeita à análise.'),'utf8');
 }
 const bootstrap=path.join(dir,'bootstrap.js');
 let original=fs.readFileSync(bootstrap,'utf8');
 if(publicaEnabled===true){
  // Email confirmation can open a fresh tab. Wait for Auth to clear its fragment.
  const entry='  const intent=tamaoPublicEntryIntent();';
  if(original.split(entry).length!==2)throw Error('Studio login entry hook changed');
  original=original.replace(entry,"  if(location.search==='?publica=1'){go('studio');return true;}\n"+entry);
 }
 if(store){
  const marker='  const intent=tamaoPublicEntryIntent();';
  if(original.split(marker).length!==2)throw Error('Studio product entry hook changed');
  original=original.replace(marker,"  if(/^\\?pacote=studio_(micro|suite|planner)_[a-z0-9_]{1,90}$/.test(location.search)){go('studio');return true;}\n"+marker);
 }
 const anchor="    tamaoEnsurePublicExperienceStyles(r);";
 if(original.split(anchor).length!==2)throw Error('Studio route hook changed');
 // Route asset is loaded only when a participant opens the private workspace.
 const hook="    if((r==='studio'&&globalThis.CHAMA_PORTAL_ROLE==='customer')||globalThis.tamaoStudioPrivateRender){\n"+
 "      if(typeof globalThis.tamaoStudioPrivateRender==='function'){if(globalThis.tamaoStudioPrivateRender(document.querySelector('#app'),r))return;}\n"+
 "      else if(r==='studio'){const app=document.querySelector('#app');if(app&&!app.querySelector('[data-studio-opening]')){app.innerHTML=shell('<section class=\"page\" data-studio-opening><h1>Abrindo o Studio</h1><p role=\"status\">Consultando sua conta…</p><a href=\"/#club\">Minha conta</a></section>');import('./studio-account-route-v1.js').then(()=>render()).catch(()=>{const box=document.querySelector('[data-studio-opening]');if(box)box.querySelector('p').textContent='Não foi possível abrir o Studio. Recarregue a página para tentar novamente.';});}return;}\n"+
 "    }\n";
 fs.writeFileSync(bootstrap,original.replace(anchor,anchor+'\n'+hook),'utf8');
 const backend=path.join(dir,'backend.js'),source=fs.readFileSync(backend,'utf8');
 const forget='function liveForgetAccount(){';
 if(source.split(forget).length!==2)throw Error('Studio account reset hook changed');
 fs.writeFileSync(backend,source.replace(forget,forget+'\n  globalThis.tamaoStudioAccountCandidateClose?.();'),'utf8');
 const index=path.join(target,'index.html'),html=fs.readFileSync(index,'utf8');
 const menu='          <a class="tamao-account-entry" href="#tracking">';
 if(html.split(menu).length!==2)throw Error('Studio account menu hook changed');
 const entry='          <a class="tamao-account-entry" href="#studio"><span class="tamao-account-entry-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m14 6 4 4M4 20l4-1 12-12a1.5 1.5 0 0 0 0-2l-1-1a1.5 1.5 0 0 0-2 0L5 16zM13 20h7"/></svg></span><span class="tamao-account-entry-copy"><strong>Minhas criações</strong><small>Editor e projetos privados</small></span><span class="tamao-account-arrow" aria-hidden="true">›</span></a>\n';
 const hosting=publicaEnabled===true?'          <a class="tamao-account-entry" href="/?publica=1#studio"><span class="tamao-account-entry-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.1M6.5 13h5v4h-5zM15 13h2.5M15 16.5h2.5"/></svg></span><span class="tamao-account-entry-copy"><strong>Minhas páginas</strong><small>Hospedagem, correções e Pix</small></span><span class="tamao-account-arrow" aria-hidden="true">›</span></a>\n':'';
 fs.writeFileSync(index,html.replace(menu,entry+hosting+menu),'utf8');
}
