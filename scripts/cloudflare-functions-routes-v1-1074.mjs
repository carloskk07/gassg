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
// The candidate remains unreachable by default, including native Pages builds.
// Enable only after the new Edge, moderation UI and no-cache PWA have passed.
export function studioPublicEnabled(env=process.env){
 const flag=env.TAMAO_STUDIO_PUBLIC_ENABLED;
 if(flag===undefined||flag==='0')return false;
 if(flag==='1')return true;
 throw Error('TAMAO_STUDIO_PUBLIC_ENABLED must be 0 or 1');
}
export function tamaoPagesFunctionsRouting(role,{studioPublic=false}={}){
 if(typeof studioPublic!=='boolean')throw Error('Invalid Studio public route gate');
 const base=role==='customer'?TAMAO_PAGES_FUNCTIONS_CUSTOMER:TAMAO_PAGES_FUNCTIONS_OTHER;
 const routes=role==='customer'&&studioPublic?{...base,include:[...base.include,'/criacao','/criacao/*']}:base;
 return JSON.stringify(routes,null,2)+'\n';
}
