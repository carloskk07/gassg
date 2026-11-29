// Release-only customer assets. Keep canonical shared modules under scripts/
// and do not add startup payload or ship these assets to Partner/Admin.
import fs from 'node:fs';
import path from 'node:path';
// Versioned release decision; a build environment may explicitly turn the
// feature off without dropping saved data or changing the Edge function.
// Never merge the enablement commit before post-migration recovery is verified.
export function studioPrivateEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PRIVATE_ENABLED;
 if(flag===undefined||flag==='1')return true;
 if(flag==='0')return false;
 throw Error('TAMAO_STUDIO_PRIVATE_ENABLED must be 0 or 1');
}
export function writeStudioAccountAssets(target,{publicationEnabled=false}={}){
 const dir=path.join(target,'js');
 for(const name of ['studio-document-v1','studio-account-controller-v1','studio-account-workspace-v1']){
  const src=new URL('./'+name+'.mjs',import.meta.url);
  const output=fs.readFileSync(src,'utf8').replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'").replaceAll("'./studio-account-controller-v1.mjs'","'./studio-account-controller-v1.js'");
  fs.writeFileSync(path.join(dir,name+'.js'),output,'utf8');
 }
 for(const name of ['studio-account-portal-candidate.js','studio-account-route-v1.js']){
  fs.copyFileSync(new URL('./'+name,import.meta.url),path.join(dir,name));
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
 const original=fs.readFileSync(bootstrap,'utf8');
 const anchor="    tamaoEnsurePublicExperienceStyles(r);";
 if(original.split(anchor).length!==2)throw Error('Studio route hook changed');
 // Route asset is loaded only when a participant opens the private workspace.
 const hook="    if((r==='studio'&&globalThis.CHAMA_PORTAL_ROLE==='customer')||globalThis.tamaoStudioPrivateRender){\n"+
 "      if(typeof globalThis.tamaoStudioPrivateRender==='function'){if(globalThis.tamaoStudioPrivateRender(document.querySelector('#app'),r))return;}\n"+
 "      else if(r==='studio'){const app=document.querySelector('#app');if(app&&!app.querySelector('[data-studio-opening]')){app.innerHTML=shell('<section class=\"page\" data-studio-opening><h1>Minhas criações</h1><p role=\"status\">Abrindo TAMÃO Studio…</p><a href=\"/#club\">Minha conta</a></section>');import('./studio-account-route-v1.js').then(()=>render()).catch(()=>{const box=document.querySelector('[data-studio-opening]');if(box)box.querySelector('p').textContent='Não foi possível abrir o Studio. Recarregue a página para tentar novamente.';});}return;}\n"+
 "    }\n";
 fs.writeFileSync(bootstrap,original.replace(anchor,anchor+'\n'+hook),'utf8');
 const backend=path.join(dir,'backend.js'),source=fs.readFileSync(backend,'utf8');
 const forget='function liveForgetAccount(){';
 if(source.split(forget).length!==2)throw Error('Studio account reset hook changed');
 fs.writeFileSync(backend,source.replace(forget,forget+'\n  globalThis.tamaoStudioAccountCandidateClose?.();'),'utf8');
 const index=path.join(target,'index.html'),html=fs.readFileSync(index,'utf8');
 const menu='          <a class="tamao-account-entry" href="#tracking">';
 if(html.split(menu).length!==2)throw Error('Studio account menu hook changed');
 const entry='          <a class="tamao-account-entry" href="#studio"><span class="tamao-account-entry-copy"><strong>Minhas criações</strong><small>Editor e projetos privados</small></span><span class="tamao-account-arrow" aria-hidden="true">›</span></a>\n';
 fs.writeFileSync(index,html.replace(menu,entry+menu),'utf8');
}
