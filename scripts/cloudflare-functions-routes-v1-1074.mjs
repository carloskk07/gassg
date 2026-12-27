// V1.1074 — Scope the Cloudflare Pages Function budget to URLs which
// actually need server-side HTML routing. Product/order/admin assets stay
// entirely static; merchant and admin portals never invoke these Functions.
export const TAMAO_PAGES_FUNCTIONS_CUSTOMER=Object.freeze({
 version:1,
 include:['/p/*','/agenda/*'],
 exclude:['/p/index.html','/p/page.js','/p/style.css',
  '/agenda/index.html','/agenda/exemplo/*']
});
export const TAMAO_PAGES_FUNCTIONS_OTHER=Object.freeze({
 version:1,
 include:['/__customer_only_native_pages/*'],
 exclude:[]
});
// Release decision: canonical Edge, moderator/owner Chrome, official delivery
// and post-migration logical restore passed. Explicit 0 rolls back the frontend
// without deleting any approved snapshots or private drafts.
export function studioPublicEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PUBLIC_ENABLED;
 if(flag===undefined||flag==='1')return true;
 if(flag==='0')return false;
 throw Error('TAMAO_STUDIO_PUBLIC_ENABLED must be 0 or 1');
}
// Paid hosting is independent of the already-released free publication.
export function studioPublicaEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED;
 if(flag===undefined||flag==='0')return false;
 if(flag==='1')return true;
 throw Error('TAMAO_STUDIO_PUBLICA_ROUTE_ENABLED must be 0 or 1');
}
export function tamaoPagesFunctionsRouting(role,{studioPublic=false,studioPublica=false}={}){
 if(typeof studioPublic!=='boolean'||typeof studioPublica!=='boolean')throw Error('Invalid Studio public route gate');
 const base=role==='customer'?TAMAO_PAGES_FUNCTIONS_CUSTOMER:TAMAO_PAGES_FUNCTIONS_OTHER;
 const routes=role==='customer'&&(studioPublic||studioPublica)?{...base,include:[...base.include,...(studioPublic?['/criacao','/criacao/*']:[]),...(studioPublica?['/publica','/publica/*']:[])]}:base;
 return JSON.stringify(routes,null,2)+'\n';
}

