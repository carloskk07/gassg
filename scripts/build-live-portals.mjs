import {fiscalPaths} from './fiscal/catalog.mjs';
import {writeFiscal} from './fiscal/build.mjs';
import {publicStudioStoreIndex} from './build-studio-store-index-v1.mjs';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {validatePublicSitemap} from './validate-public-sitemap.mjs';
import {applyOfficialHomeSearch} from './official-home-search-v1.mjs';
import {tamaoPagesFunctionsRouting,studioPublicEnabled,studioPublicaEnabled} from './cloudflare-functions-routes-v1-1074.mjs';
import {TAMAO_CLOUDFLARE_NATIVE_ROUTES} from './cloudflare-native-routes-v1-1073.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import {buildRuntimeConfig,validatePortalRole} from './generate-runtime-config.mjs';
import {writeBackupBrandingPages} from './build-backup-branding-pages.mjs';
import {writePublicLandingPages,PUBLIC_LANDING_SLUGS} from './build-public-landing-pages.mjs';
import {writeDiscoveryLandingPages,DISCOVERY_LANDING_SLUGS} from './build-discovery-landings.mjs';
import {writeStudioToolPages,STUDIO_TOOL_SLUGS} from './build-studio-tool-pages.mjs';
import {writeStudioMoneyAssets} from './build-studio-money-v1.mjs';
import {releasedStudioTerms} from './build-studio-store-index-v1.mjs';
import {writeStudioShowcase} from './build-studio-showcase-v1.mjs';
import {studioPrivateEnabled,studioExtraUiEnabled,studioPublicaUiEnabled,studioProPreviewEnabled,studioSectorPreviewEnabled,writeStudioAccountAssets} from './build-studio-account-assets.mjs';
import {stripAdminOnlyCss,publicAdminClassReferences} from './strip-admin-css.mjs';

const ROOT=path.resolve(new URL('..',import.meta.url).pathname);
const STATIC_FILES=['index.html','manifest.webmanifest','sw.js','robots.txt'];
const STATIC_DIRS=['css','js','icons','assets'];
const PORTALS={
  customer:{name:'TAMÃO — Cliente',shortName:'TAMÃO',title:'TAMÃO — Pediu? Tá na mão.'},
  merchant:{name:'TAMÃO — Revenda',shortName:'TAMÃO Revenda',title:'TAMÃO Revenda — Operação'},
  admin:{name:'TAMÃO — Administração',shortName:'TAMÃO Admin',title:'TAMÃO Admin — Controle'}
};
const TEST_KEYS=new Set([
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '3x00000000000000000000FF',
  '0x4AAAAAAAAAA-demo-site-key'
]);

// Cloudflare may auto-deploy main; reject invalid public JavaScript BEFORE
// clearing the output directory or writing a publishable bundle.
export function validateClassicScriptSyntax(source,filename='public-script.js'){
  new vm.Script(source,{filename});
}
function validateAllPublicScripts(){
  const jsDir=path.join(ROOT,'js');
  for(const file of fs.readdirSync(jsDir)){
    if(!file.endsWith('.js'))continue;
    validateClassicScriptSyntax(fs.readFileSync(path.join(jsDir,file),'utf8'),'js/'+file);
  }
}
// Browser classic-script ABI is preserved: the two emitted files concatenate
// byte-for-byte to the canonical, single-source acquisition script. Only the
// expansion/prospect/enablement tail is deferred in the admin build.
export function splitAdminAcquisition(source){
  if(typeof source!=='string')throw new TypeError('Acquisition source must be a string');
  const sentinel='\nasync function adminLoadProspects(';
  const offset=source.indexOf(sentinel);
  if(offset<100000||source.indexOf(sentinel,offset+1)!==-1)
    throw new Error('Missing or duplicate acquisition expansion boundary');
  const cut=offset+1;
  const core=source.slice(0,cut),expansion=source.slice(cut);
  validateClassicScriptSyntax(core,'js/admin-acquisition.js (core)');
  validateClassicScriptSyntax(expansion,'js/admin-expansion.js (on demand)');
  if(core+expansion!==source)throw new Error('Acquisition source was not preserved');
  if(!expansion.includes('function adminProspectsSection(')
    ||!expansion.includes('function adminEnablementSection(')
    ||!expansion.includes('async function adminLoadEnablement('))
    throw new Error('Acquisition split moved critical workspace functions');
  return {core,expansion};
}

// Keep one canonical acquisition source. Preserve the exact byte sequence
// of all functions and lexical declarations, deferring owner-only financial
// tooling in the privileged partner work area.
// Strip comments and redundant leading indentation only from the emitted Admin startup
// copy. The canonical source and the deferred owner-finance slice are unchanged.
function compactReleasedAdminStartup(source){
 return source.replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
  .replace(/^ {2,}(?=(?:const|let|if|return|await|try|catch|finally|for|else|throw|while|switch|case|break|continue|function|async)\b)/gm,'')
  // Trim redundant indentation before JS identifiers and closing delimiters in the emitted startup only.
  // Canonical source, literal text, deferred owner finance and scope remain unchanged.
  .replace(/^ {2,}(?=(?:[A-Za-z_$][\w$]*(?:[.(?:=])|[}\]\)]))/gm,'')
  // Keep the admin startup under its hard 140 KB budget even as new guided forms ship.
  // Only generated startup whitespace is compacted; canonical and deferred scripts stay intact.
  .replace(/^ {2,}(?=\S)/gm,'');
}
export function splitAdminOwnerFinanceCore(core){
  if(typeof core!=='string')throw new TypeError('Admin core must be a string');
  const first='\nasync function adminOwnerFinanceLoadFromUi(';
  const last='\nfunction adminPrelaunchLeadsSection(';
  const beginning=core.indexOf(first),ending=core.indexOf(last);
  if(beginning<90000||ending<beginning+180000
    ||core.indexOf(first,beginning+1)!==-1||core.indexOf(last,ending+1)!==-1)
    throw new Error('Missing or ambiguous owner-finance boundary');
  const prefix=core.slice(0,beginning+1),ownerFinance=core.slice(beginning+1,ending+1),
    leads=core.slice(ending+1),startup=compactReleasedAdminStartup(prefix+leads);
  validateClassicScriptSyntax(startup,'js/admin-acquisition.js (startup)');
  validateClassicScriptSyntax(ownerFinance,'js/admin-owner-finance.js (deferred)');
  if(prefix+ownerFinance+leads!==core)throw new Error('Canonical owner finance split lost bytes');
  if(!ownerFinance.includes('function adminOwnerFinanceWorkspaceSection(')
    ||!ownerFinance.includes('async function adminOwnerFinanceLoadFromUi(')
    ||!leads.includes('function adminPrelaunchLeadsSection('))
    throw new Error('Missing owner finance or partner workspace contract');
  return {startup,ownerFinance,prefix,leads};
}

// Extract complete, side-effect-free view declarations only; action handlers,
 // authorization, and canonical source are preserved.
export function splitAdminOperationalViews(source){
 if(typeof source!=='string')throw new TypeError('Expected canonical admin source');
 const markers=[["function adminPushReliabilityView(","// In-page navigation only: no rerender, no form reset, no new request or write."],["function adminSystemHealthView(","function adminRoleLabel("],["function adminIncidentCard(","function adminAuditChoiceChanged("],["function adminAuditView(","/* V1.208 — one fresh, scoped, read-only diagnostic request per consultation. */"],["function adminOperationalAlertsView(","/* TAMÃO Discovery: one moderation workspace"],["function adminDiscoveryView(","async function adminDiscoveryChangeLive("],["function adminPartnerApplicationsView(","function adminPartnersSetWorkspaceTab("],["function adminApplicationCard(","function adminProductName("],["function adminPilotPartnerCard(","/* V1.196 — evidence-specific"],["function adminMerchantCard(","function adminReferralReasonLabel("],["function adminSupportCaseDate(","function adminProductionRequirementLabel("],["function adminControlOrderCard(","function adminOrderDemoAllowed("],["function adminOrderDemoView(","function adminBpsPct("],["function adminProductRegistrySection(","function adminCommercialPolicySection("]];
 let cursor=0,startup='',deferred='';
 for(const [start,end] of markers){
  const a=source.indexOf(start),b=source.indexOf(end,a);
  if(a<cursor||b<=a||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
   throw new Error('Missing or ambiguous Admin operational view boundary: '+start);
  startup+=source.slice(cursor,a);
  deferred+=source.slice(a,b);
  cursor=b;
 }
 startup+=source.slice(cursor);
 if(startup.length+deferred.length!==source.length||Buffer.byteLength(deferred)<10000)
  throw new Error('Admin operational view split contract changed');
 validateClassicScriptSyntax(startup,'admin.js (startup)');
 validateClassicScriptSyntax(deferred,'admin-operational-views.js (deferred)');
 return {startup,deferred};
}

export function splitAdminFinanceTestViews(source){
 if(typeof source!=='string')throw new TypeError('Expected canonical admin source');
 // ERP expenses are a separate authorized workspace, not a test view.
 const markers=[["function adminFinanceLabView(","// ERP: on-demand administrative expense workspace; no bank transfers or Pix."],["function adminFinanceRealPanel(","function adminFinanceHomologationToggleLab("]];
 let cursor=0,startup='',deferred='';
 for(const [start,end] of markers){
  const a=source.indexOf(start),b=source.indexOf(end,a);
  if(a<cursor||b<=a||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
   throw new Error('Missing or ambiguous financial view boundary: '+start);
  startup+=source.slice(cursor,a);deferred+=source.slice(a,b);cursor=b;
 }
 startup+=source.slice(cursor);
 if(startup.length+deferred.length!==source.length||Buffer.byteLength(deferred)<45000)
  throw new Error('Admin finance view split contract changed');
 validateClassicScriptSyntax(startup,'admin.js (startup)');
 validateClassicScriptSyntax(deferred,'admin-finance-test-views.js (deferred)');
 return {startup,deferred};
}

export function splitAdminBillingClubViews(source){
 if(typeof source!=='string')throw new TypeError('Expected canonical admin source');
 const markers=[["function adminBillingPlanCard(","/* V1.194 — guided financial evidence review"],["function adminBillingPaymentRequestCard(","function adminBillingPaymentEventLabel("],["function adminBillingPaymentEventCard(","/* V1.188 — database-wide historical numbers"],["function adminClubeReleaseReportsView(","/* A genuine one-time commercial release, approved by the signed-in founder."],["function adminBillingMetricsView(","function adminBillingReconciliationMessage("],["function adminBillingReconciliationView(","function adminBillingRefundReasonLabel("],["function adminBillingRefundCard(","function adminBillingProviderChargeRow("],["function adminMerchantPaymentPreflightView(","function adminMerchantPilotIssueLabel("],["function adminMerchantPspPilotCenter(","/* V1.183 — age is derived"],["function adminMerchantSaleVerificationSection(","function adminMobilityBillingSection("],["function adminMobilityBillingSection(","function adminReceivableRow("]];
 let cursor=0,startup='',deferred='';
 for(const [start,end] of markers){
  const a=source.indexOf(start),b=source.indexOf(end,a);
  if(a<cursor||b<=a||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
   throw new Error('Missing or ambiguous billing view boundary: '+start);
  startup+=source.slice(cursor,a);deferred+=source.slice(a,b);cursor=b;
 }
 startup+=source.slice(cursor);
 if(startup.length+deferred.length!==source.length||Buffer.byteLength(deferred)<110000)
  throw new Error('Admin billing view split contract changed');
 validateClassicScriptSyntax(startup,'admin.js (startup)');
 validateClassicScriptSyntax(deferred,'admin-billing-club-views.js (deferred)');
 return {startup,deferred};
}

function copyDir(src,dst){
  fs.mkdirSync(dst,{recursive:true});
  for(const entry of fs.readdirSync(src,{withFileTypes:true})){
    const from=path.join(src,entry.name);
    const to=path.join(dst,entry.name);
    if(entry.isDirectory())copyDir(from,to);
    else if(entry.isFile())fs.copyFileSync(from,to);
  }
}

export function assertProductionTurnstile(env=process.env){
  const key=String(env.CHAMA_TURNSTILE_SITE_KEY??'').trim();
  if(!key)throw new Error('CHAMA_TURNSTILE_SITE_KEY is required for live portal bundles');
  if(TEST_KEYS.has(key)&&env.CHAMA_ALLOW_TEST_TURNSTILE!=='1'){
    throw new Error('Cloudflare Turnstile test/demo key is forbidden in live portal bundles');
  }
  return key;
}

function headers(portal){
  const role=validatePortalRole(portal,{required:true});
  const lines=[
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation='+(
      role==='customer'?'(self)':'()'),
    '  Cross-Origin-Resource-Policy: same-origin',
    '',
    '/sw.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '',
    '/js/runtime-config.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    ''
  ];
  if(role==='admin'){
    lines.splice(7,0,'  X-Robots-Tag: noindex, nofollow, noarchive, nosnippet');
  }
  if(role==='customer')lines.push('/ferramentas/recursos/*','  Cache-Control: public, max-age=31536000, immutable','');
  return lines.join('\n');
}

function patchIndex(html,portal,sourceSha){
  const assetVersion=String(sourceSha||'').trim();
  if(!/^[A-Za-z0-9._-]{1,120}$/.test(assetVersion))throw new Error('Invalid version for portal asset URLs');
  const role=validatePortalRole(portal,{required:true});
  const meta=PORTALS[role];
  const robots=role!=='admin'
    ? 'index,follow,max-image-preview:large'
    : 'noindex,nofollow,noarchive,nosnippet';
  // Every portal has its own canonical/social identity. A partner sharing
  // parceiro.tamao.com.br must never produce a preview pointing at the shop.
  const identity={
    customer:{
      origin:'https://tamao.com.br',
      description:'Faltou em casa? Tá na mão. Consulte a disponibilidade de gás, água e essenciais no seu CEP e encontre as opções da sua região.',
      socialTitle:'TAMÃO — Pediu? Tá na mão.'
    },
    merchant:{
      origin:'https://parceiro.tamao.com.br',
      description:'Sua empresa pode alcançar mais clientes da região. Conheça o TAMÃO, cadastre sua revenda e configure sua operação para vender quando estiver habilitada.',
      socialTitle:'TAMÃO para Revendas — Sua empresa, mais oportunidades'
    },
    admin:{
      origin:'https://admin.tamao.com.br',
      description:'Acesso restrito à administração operacional do TAMÃO.',
      socialTitle:'TAMÃO — Administração'
    }
  }[role];
  const replaceMeta=(src,attr,key,value)=>{
    const rx=new RegExp('(<meta '+attr+'="'+key.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')+'" content=")[^"]*(" \\/>)');
    return src.replace(rx,(_all,a,b)=>a+value+b);
  };
  let patched=html
    .replace(/<title>[^<]*<\/title>/,`<title>${meta.title}</title>`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/,`<link rel="canonical" href="${identity.origin}/" />`)
    .replace('<body>',`<body data-chama-portal="${role}">`);
  patched=replaceMeta(patched,'name','robots',robots);
  patched=replaceMeta(patched,'name','description',identity.description);
  patched=replaceMeta(patched,'property','og:url',identity.origin+'/');
  patched=replaceMeta(patched,'property','og:title',identity.socialTitle);
  patched=replaceMeta(patched,'property','og:description',identity.description);
  patched=replaceMeta(patched,'name','twitter:title',identity.socialTitle);
  patched=replaceMeta(patched,'name','twitter:description',identity.description);
  // The static first paint must identify the real portal, before JS or
  // network authentication completes. Never imply an authenticated session.
  if(role!=='customer'){
    const copy=role==='admin'?[
      'Administração TAMÃO','AMBIENTE ADMINISTRATIVO','Preparando a administração',
      'Iniciando o ambiente protegido. Seu acesso será verificado.',
      'Ative o JavaScript para acessar a administração protegida do TAMÃO.'
    ]:[
      'TAMÃO Parceiro','GESTÃO DA SUA REVENDA','Preparando o painel da revenda',
      'Iniciando o painel de pedidos e produtos. Seu acesso será verificado.',
      'Ative o JavaScript para acessar o painel da revenda.'
    ];
    const start=patched.indexOf('<section class="tamao-preboot"'),end=patched.indexOf('</section>',start);
    if(start<0||end<=start)throw Error('Missing static portal startup screen');
    let screen=patched.slice(start,end);
    for(const [i,original] of ['Pediu? Tá na mão.','COTAÇÕES E SERVIÇOS DA SUA CIDADE','Preparando o TAMÃO','Carregando preços, serviços e vantagens disponíveis.','Ative o JavaScript no navegador para consultar produtos, fazer pedidos ou cadastrar sua empresa.'].entries()){
      if(screen.split(original).length!==2)throw Error('Static portal startup copy changed');
      screen=screen.replace(original,copy[i]);
    }
    patched=patched.slice(0,start)+screen+patched.slice(end);
  }
  // Each deployed portal runs only its own operations. The public landing
  // remains in growth.js, while merchant.js belongs to the merchant portal.
  if(role!=='merchant'){
    const merchantTag='<script defer src="./js/merchant.js"></script>';
    if(!patched.includes(merchantTag))throw new Error('Missing merchant operations script for isolation');
    patched=patched.replace(merchantTag,'');
  }
  if(role==='admin'){
    for(const module of ['admin-activations','admin-test-center']){
      const lazyTag='<script defer src="./js/'+module+'.js"></script>';
      if(!patched.includes(lazyTag))throw new Error('Missing lazy admin script tag: '+module);
      patched=patched.replace(lazyTag,'');
    }
    // The protected portal must not parse storefront, referral or editorial JS.
    // Their public APIs are only exported by bootstrap on non-admin origins.
    for(const module of ['analytics','acquisition','legal','home-showcase','customer','growth']){
      const tag='<script defer src="./js/'+module+'.js"></script>';
      if(!patched.includes(tag))throw new Error('Missing public-only script: '+module);
      patched=patched.replace(tag,'');
    }
  }
  if(role!=='admin'){
    for(const module of ['admin-acquisition','admin','admin-test-center','admin-activations']){
      const tag='<script defer src="./js/'+module+'.js"></script>';
      if(!patched.includes(tag))throw new Error('Missing expected admin script: '+module);
      patched=patched.replace(tag,'');
    }
  }
  // A single release identity for every script and stylesheet. This prevents
  // browser/CDN caches from mixing assets across successive deployments.
  // Only release bundles are rewritten; the source index remains convenient
  // for local development and static inspections.
  return patched.replace(/((?:src|href)=")(\.\/(?:js|css)\/[^"?#]+)(")/g,(_match,start,url,end)=>start+url+'?v='+encodeURIComponent(assetVersion)+end);
}

function writePortalRobots(target,role){
  if(role!=='admin'){
    const origin=role==='customer'?'https://tamao.com.br':'https://parceiro.tamao.com.br';
    fs.writeFileSync(
      path.join(target,'robots.txt'),
      'User-agent: *\nAllow: /\n\nSitemap: '+origin+'/sitemap.xml\n',
      'utf8'
    );
    const landingUrls=role==='customer'
      ?[...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS].concat(STUDIO_TOOL_SLUGS).concat(fiscalPaths).concat('agenda').map(slug=>'  <url><loc>'+origin+'/'+slug+'/</loc></url>\n').join('')
      :'';
    fs.writeFileSync(
      path.join(target,'sitemap.xml'),
      '<?xml version="1.0" encoding="UTF-8"?>\n'
        +'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        +'  <url><loc>'+origin+'/</loc></url>\n'
        +landingUrls
        +'</urlset>\n',
      'utf8'
    );
    return;
  }
  fs.writeFileSync(path.join(target,'robots.txt'),'User-agent: *\nDisallow: /\n','utf8');
}

function patchManifest(raw,portal){
  const role=validatePortalRole(portal,{required:true});
  const meta=PORTALS[role];
  const manifest=JSON.parse(raw);
  manifest.name=meta.name;
  manifest.short_name=meta.shortName;
  manifest.id='/';
  manifest.start_url='/';
  manifest.scope='/';
  return JSON.stringify(manifest,null,2)+'\n';
}

function patchServiceWorker(raw,sourceSha,role){
  const buildId=String(sourceSha||'unknown').trim()||'unknown';
  if(!/^[A-Za-z0-9._-]{1,120}$/.test(buildId))throw new Error('source SHA inválido para cache PWA');
  const next=raw.replace(
    /const CACHE=['"][^'"]+['"];/,
    'const CACHE='+JSON.stringify('tamao-sg-'+buildId)+';'
  );
  if(next===raw)throw new Error('constante CACHE do service worker não encontrada');
  if(!['customer','merchant','admin'].includes(role))throw new Error('Invalid portal cache role');
  let scoped=next;
  // Workspace-only stylesheet is PWA-cached for the authenticated portals,
  // but never downloaded or precached by the public storefront.
  if(role==='customer'){
    const workspaceCss=",'./css/workspace-experience.css'";
    if(!scoped.includes(workspaceCss))throw new Error('Missing workspace stylesheet PWA entry');
    scoped=scoped.replace(workspaceCss,'');
  }
  if(role!=='merchant'){
    const merchantEntry=",'./js/merchant.js'";
    const editorEntry=",'./js/merchant-ui-state.js'";
    if(!scoped.includes(merchantEntry)||!scoped.includes(editorEntry))
      throw new Error('Missing merchant operations/cache contract');
    scoped=scoped.replace(merchantEntry,'').replace(editorEntry,'');
  }
  if(role==='admin'){
    for(const module of ['admin-activations','admin-test-center']){
      const lazyEntry=",'./js/"+module+".js'";
      if(!scoped.includes(lazyEntry))throw new Error('Missing lazy admin precache entry: '+module);
      scoped=scoped.replace(lazyEntry,'');
    }
    for(const entry of [",'./js/learn-premium.js'",",'./css/learn-premium.css'"]){
      if(!scoped.includes(entry))throw new Error('Missing lazy buyer guide PWA entry');
      scoped=scoped.replace(entry,'');
    }
    for(const module of ['analytics','acquisition','legal','home-showcase','customer','growth']){
      const entry=",'./js/"+module+".js'";
      if(!scoped.includes(entry))throw new Error('Missing public-only PWA entry: '+module);
      scoped=scoped.replace(entry,'');
    }
  }
  if(role!=='admin'){
    // Only the administrative bundle may precache privileged UI modules.
    for(const module of ['admin-acquisition','admin','admin-test-center','admin-activations']){
      const entry=",'./js/"+module+".js'";
      if(!scoped.includes(entry))throw new Error('Missing expected admin cache entry: '+module);
      scoped=scoped.replace(entry,'');
    }
  }
  // The precache keys must be identical to the versioned URLs in index.html.
  // A release cannot accidentally serve old CSS with new JavaScript offline.
  const assets=/const ASSETS=\[([\s\S]*?)\];/;
  if(!assets.test(scoped))throw new Error('Missing PWA ASSETS array');
  return scoped.replace(assets,(_match,items)=>
    'const ASSETS=['+items.replace(/'(\.\/(?:js|css)\/[^'?#]+)'/g,
      (_item,url)=>"'"+url+'?v='+encodeURIComponent(buildId)+"'")+'];'
  );
}


// Production-only stylesheet compaction: comments remain in canonical source for
// historical audits; shipped CSS omits non-license comments without touching strings.
// Copy a bounded, canonical subset of late Home/header styles into the
// existing customer stylesheet. Retain deferred rules in original order:
// the final cascade is not changed and local source remains authoritative.
export function customerCriticalLayoutCss(source){
 const ranges=[["/* Storefront: one canvas, products within reach, regional facts kept explicit. */",".tamao-club-visitor-focus .tamao-club-visitor-hero>.eyebrow"],["@media(max-width:1099px){.tamao-storefront","/* V1.1065 — readable, read-only participant benefits statement. */"]];
 let previousEnd=0;
 const chunks=ranges.map(([start,end])=>{
  const a=source.indexOf(start),b=source.indexOf(end,a);
  if(a<previousEnd||b<=a||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
   throw Error('Missing or ambiguous critical layout CSS boundary: '+start);
  previousEnd=b;
  return source.slice(a,b);
 });
 const critical=chunks.join('\n');
 if(Buffer.byteLength(critical)>12000)throw Error('Customer critical CSS exceeds bounded size');
 return critical;
}
export function compactReleasedCssComments(css){
  if(typeof css!=='string')throw new TypeError('Expected CSS source');
  let out='',quote='',comment=false;
  for(let i=0;i<css.length;i++){
    const ch=css[i],next=css[i+1];
    if(comment){
      if(ch==='*'&&next==='/'){comment=false;i++;}
      continue;
    }
    if(quote){
      out+=ch;
      if(ch==='\\'&&i+1<css.length){out+=css[++i];continue;}
      if(ch===quote)quote='';
      continue;
    }
    if(ch==='"'||ch==="'"){quote=ch;out+=ch;continue;}
    if(ch==='/'&&next==='*'){
      const end=css.indexOf('*/',i+2);
      if(end<0)throw new Error('Unclosed stylesheet comment');
      if(css[i+2]==='!'){out+=css.slice(i,end+2);}
      i=end+1;
      continue;
    }
    out+=ch;
  }
  return out;
}

// V1.985: core navigation commentary stays in source, never in the initial release.
export function compactReleasedCoreComments(source){
  if(typeof source!=='string'||!source.includes('function shell(content)')||
    !source.includes('function bottomNav(r)'))throw new Error('Core bundle contract changed');
  const comments=[...source.matchAll(/^[ \t]*\/\/[^\n]*\n/gm)];
  if(comments.length<20)throw new Error('Core navigation comments contract changed');
  const released=source.replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
    // Generated bundle only; trim indentation, never strip data or statements.
    .replace(/^ {2,}(?=\S)/gm,'');
  validateClassicScriptSyntax(released,'emitted core.js');
  return released;
}

// Trim only the seven established standalone customer implementation comments in
// the emitted script. Canonical source remains intact for historical contract slices.
export function compactReleasedCustomerComments(source){
  if(typeof source!=='string')throw new TypeError('Expected customer source');
  const expected=[
    'Carry the postal code forward',
    'quotation certified for a different delivery address.',
    'Product-first entry:',
    'Hide a previous server quote',
    'The basket CTA must not discard',
    'Product-only one-tap addition:',
    'Only the currently displayed city quote'
  ];
  let n=0;
  let output=source.replace(/^[ \t]*\/\/[^\n]*\n/gm,line=>{
    if(n>=expected.length)return line;
    if(!line.includes(expected[n]))throw new Error('Customer compaction contract shifted at '+n);
    n++;
    return '';
  });
  if(n!==expected.length)throw new Error('Customer compaction marker count changed');
  // Retain documentation in the canonical source, omit comment-only lines from released JS.
  const remaining=[...output.matchAll(/^[ \t]*\/\/[^\n]*\n/gm)];
  if(remaining.length<18)throw new Error('Customer remaining-comment contract changed');
  // Public portals ship the current storefront only. The historical demonstration
  // home remains in canonical source and in the separate internal demo build.
  const publicHome='if(!testDemo&&!internalPilot)return shell(';
  const demoStart=output.indexOf('  const heroVisualCodes=');
  const nextSection=output.indexOf('\n// V1.302: explain the next buyer action',demoStart);
  const homeEnd=output.lastIndexOf('\n}',nextSection);
  if(demoStart<0||nextSection<demoStart||homeEnd<demoStart||
     output.indexOf(publicHome)<0||output.indexOf(publicHome)>demoStart)
    throw new Error('Production storefront boundary changed');
  output=output.slice(0,demoStart)+output.slice(homeEnd);
  output=output.replace(publicHome,'return shell(');
  // Compact only leading indentation of executable statement lines in the emitted copy;
  // never rewrite canonical documentation or arbitrary multiline HTML templates.
  const released=output.replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
    .replace(/^ {2,}(?=(?:const|let|var|return|if|for|while|switch|case|break|continue|function|async|try|catch|finally|throw|else|await)\b)/gm,'')
    .replace(/^ {2,}(?=[A-Za-z_$][\w$]*[.(=])/gm,'');
  validateClassicScriptSyntax(released,'emitted customer.js');
  return released;
}

// Production copy only: retain documented research/offer guard comments in
// canonical source, but do not ship prose with the initial customer JS.
export function compactReleasedHomeQuoteComments(source){
 if(typeof source!=='string')throw new TypeError('Expected home quote source');
 const comments=[...source.matchAll(/^[ \t]*\/\/[^\n]*\n/gm)];
 if(comments.length<10||!comments.some(x=>x[0].includes('TAMÃO V1.341')))
   throw new Error('Home quote source-comment contract changed');
 const emitted=source.replace(/^[ \t]*\/\/[^\n]*\n/gm,line=>
   line.includes('TAMÃO V1.341')?line:'');
 validateClassicScriptSyntax(emitted,'emitted home-showcase.js');
 return emitted;
}

// Release-only compaction keeps marketing and financial comments in source.
export function compactReleasedGrowthComments(source){
 if(typeof source!=='string')throw new TypeError('Expected growth script');
 if(!source.includes('function club(){')||
    !source.includes('function clubePaidCouponOptions(){'))
   throw new Error('Missing canonical growth contracts');
 const omitted=[...source.matchAll(/^[ \t]*\/\/[^\n]*\n/gm)];
 if(omitted.length<18)throw new Error('Growth comments compaction contract changed');
 // Release-only whitespace compaction. Do not change canonical source or HTML contents.
 // Strip indentation only when the next character is non-whitespace; scripts stay syntactically checked.
 const released=source.replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
  .replace(/^ {1,6}(?=\S)/gm,'');
 validateClassicScriptSyntax(released,'emitted growth.js');
 return released;
}

// Keep the audited merchant source readable. Its initial release-only bundle
// omits standalone implementation comments, just like the existing growth
// compactor; no source AST, string literal or executable statement is removed.
export function compactReleasedMerchantComments(source){
  if(typeof source!=='string')throw new TypeError('Expected merchant source');
  if(!source.includes('function merchantDriverLivePage(')
     ||!source.includes('async function merchantLiveDeliver(')
     ||!source.includes('async function merchantLiveLogout('))
    throw new Error('Missing canonical merchant delivery contracts');
  const comments=[...source.matchAll(/^[ \t]*\/\/[^\n]*\n/gm)];
  if(comments.length<60)throw new Error('Merchant comments compaction contract changed');
  // Remove only statement-leading indentation in the generated merchant asset.
  // The reviewed, canonical merchant source remains unchanged.
  const released=source.replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
    .replace(/^ {2,}(?=(?:const|let|var|return|if|for|while|switch|case|break|continue|function|async|try|catch|finally|throw|else|await)\b)/gm,'')
    .replace(/^ {2,}(?=[A-Za-z_$][\w$]*[.(=])/gm,'')
    // Keep the reviewed source intact; remove only nonsemantic HTML indentation in release.
    .replace(/^[ \t]{2,}(?=<[A-Za-z/]|\$\{)/gm,'')
    // Build artifact only: compact residual indentation; source and semantics remain unchanged.
    .replace(/^ {2,}(?=\S)/gm,'');
  if(Buffer.byteLength(source,'utf8')-Buffer.byteLength(released,'utf8')<3000)
    throw new Error('Merchant startup savings no longer validated');
  validateClassicScriptSyntax(released,'emitted merchant.js');
  return released;
}

// Released partner only: retain the canonical catalog implementation and
// action handlers, moving its presentation out of the login/startup bundle.
// Commercial prospect presentation is not required to open the storefront
// or to operate an existing revenda. Only its renderer is split.
export function splitGrowthMerchantLanding(source){
 const start='function merchantsLanding(){',end='function currentMerchantPilotInviteToken(';
 const a=source.indexOf(start),b=source.indexOf(end,a);
 if(a<0||b<=a||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
  throw Error('Missing or ambiguous commercial landing boundary');
 const original=source.slice(a,b);
 const deferred=original.replace(start,'function merchantsLandingDeferred(){');
 const wrapper=`
let merchantLandingModuleState='idle';
function retryMerchantLandingModule(){
 if(merchantLandingModuleState!=='error'||route()!=='merchants')return;
 merchantLandingModuleState='idle';render();
}
function merchantsLanding(){
 if(typeof globalThis.merchantsLandingDeferred==='function')return globalThis.merchantsLandingDeferred();
 if(merchantLandingModuleState==='idle'&&route()==='merchants'&&
    !globalThis.adminPortalRequested?.()){
  merchantLandingModuleState='loading';
  const script=document.createElement('script');
  const source=document.querySelector('script[src*="/js/growth.js"]')?.src||'';
  let version='';
  try{version=new URL(source,location.href).searchParams.get('v')||'';}catch{}
  script.src='./js/merchant-commercial-landing.js'+(/^[A-Za-z0-9._-]{1,120}$/.test(version)?'?v='+encodeURIComponent(version):'');
  script.onload=()=>{merchantLandingModuleState='ready';if(route()==='merchants')render();};
  script.onerror=()=>{merchantLandingModuleState='error';if(route()==='merchants')render();};
  tamaoAppendPublicRouteScript(script,()=>typeof globalThis.merchantsLandingDeferred==='function');
 }
 const error=merchantLandingModuleState==='error';
 const back=globalThis.merchantPortalRequested?.()?'merchant':'home';
 return shell('<section class="page tamao-module-state"><div class="empty card" '+(error?'role="alert"':'role="status"')+'><span class="eyebrow">TAMÃO PARA REVENDAS</span><h1 class="page-title">Sua empresa no TAMÃO</h1><p>'+
 (error?'Não foi possível abrir a apresentação. Nenhum cadastro ou cobrança foi criado.':'Preparando as condições e informações para sua empresa.')+'</p>'+
 (error?'<button type="button" class="primary" onclick="retryMerchantLandingModule()">Tentar novamente</button>':'')+
 '<button type="button" class="secondary" onclick="go(&quot;'+back+'&quot;)">Voltar</button></div></section>');
}
`;
 const startup=source.slice(0,a)+wrapper+source.slice(b);
 if(Buffer.byteLength(original)-Buffer.byteLength(wrapper)<20000)throw Error('Commercial landing savings below minimum');
 validateClassicScriptSyntax(startup,'growth startup');
 validateClassicScriptSyntax(deferred,'commercial landing deferred');
 return {startup,deferred};
}

export function splitMerchantCatalogView(source){
 const start='function merchantLiveCatalog(){',end='function merchantNewProductValues(';
 const a=source.indexOf(start),b=source.indexOf(end,a);
 const guardEnd=source.indexOf('const safeCatalogCode=',a);
 if(a<0||b<=a||guardEnd<=a||guardEnd>=b||source.indexOf(start,a+1)!==-1||source.indexOf(end,b+1)!==-1)
  throw Error('Missing or ambiguous partner catalog boundary');
 const original=source.slice(a,b);
 const deferred=original.replace(start,'function merchantLiveCatalogDeferred(){');
 const wrapper=source.slice(a,guardEnd)+`
 if(typeof globalThis.merchantLiveCatalogDeferred==='function')return globalThis.merchantLiveCatalogDeferred();
 const state=merchantDeferredBenefitModule('catalog');
 return shell('<section class="page"><button class="back" onclick="go(&quot;merchant&quot;)">← Operação</button><h1 class="page-title">Produtos da revenda</h1><div class="notice" role="status">'+
 (state==='error'?'Não foi possível carregar o catálogo. <button type="button" class="secondary small" onclick="merchantRetryBenefitModule(&quot;catalog&quot;)">Tentar novamente</button>':'Carregando catálogo…')+'</div></section>');
}
`;
 let startup=source.slice(0,a)+wrapper+source.slice(b);
 const spec="receipt:['merchant-order-benefits.js','merchantOrderBenefitDisclosureImpl']";
 const gate="const spec=Object.hasOwn(modules,key)?modules[key]:null;";
 for(const token of [spec,gate])if(startup.split(token).length!==2)throw Error('Partner deferred loader contract shifted');
 startup=startup.replace(spec,spec+",catalog:['merchant-catalog-view.js','merchantLiveCatalogDeferred']");
 startup=startup.replace(gate,`if(key==='catalog'&&(typeof route!=='function'||route()!=='catalog'||
  globalThis.merchantRuntime?.status!=='ready'||!['owner','manager'].includes(String(globalThis.merchantRuntime?.merchant?.memberRole||''))))return 'unavailable';
 `+gate);
 if(Buffer.byteLength(original)-Buffer.byteLength(wrapper)<15000)throw Error('Partner catalog savings below minimum');
 validateClassicScriptSyntax(startup,'emitted merchant startup');
 validateClassicScriptSyntax(deferred,'emitted merchant catalog view');
 return {startup,deferred};
}

export function buildLivePortals(env=process.env,{outputRoot=env.PORTAL_BUILD_OUTPUT||path.join(ROOT,'dist','live-portals')}={}){
  assertProductionTurnstile(env);
  validateAllPublicScripts();
  const out=path.resolve(outputRoot);
  fs.rmSync(out,{recursive:true,force:true});
  fs.mkdirSync(out,{recursive:true});

  const indexRaw=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  if(/<\/script>\\n\s*<script/.test(indexRaw))throw new Error('index.html contém \\n literal entre scripts; use quebra de linha real');
  const manifestRaw=fs.readFileSync(path.join(ROOT,'manifest.webmanifest'),'utf8');
  const serviceWorkerRaw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
  const sourceSha=String(env.CHAMA_SOURCE_SHA||'unknown').trim()||'unknown';
  const sharedAdminClasses=publicAdminClassReferences(path.join(ROOT,'js'));
  const built=[];

  for(const role of Object.keys(PORTALS)){
    const target=path.join(out,role);
    fs.mkdirSync(target,{recursive:true});
    for(const file of STATIC_FILES)fs.copyFileSync(path.join(ROOT,file),path.join(target,file));
    // Public legal document is a real static customer asset, not an SPA fallback.
    if(role==='customer')fs.copyFileSync(path.join(ROOT,'rede-regulamento-2026-11-22.html'),
      path.join(target,'rede-regulamento-2026-11-22.html'));
    for(const dir of STATIC_DIRS)copyDir(path.join(ROOT,dir),path.join(target,dir));
    if(role!=='customer'){
      for(const file of ['agenda.js','agenda-boot.js','agenda-callback.js'])
        fs.rmSync(path.join(target,'js',file),{force:true});
      fs.rmSync(path.join(target,'css','agenda.css'),{force:true});
    }
    // The Agenda is an independent customer-only page: zero startup JS on the storefront.
    if(role==='customer')copyDir(path.join(ROOT,'agenda'),path.join(target,'agenda'));
    if(role==='customer')copyDir(path.join(ROOT,'convite'),path.join(target,'convite'));
    if(role==='customer')copyDir(path.join(ROOT,'p'),path.join(target,'p'));
    // Heavy merchant operations and the optional price confirmation flow
    // are only shipped to the revenda portal, never customer or admin.
    if(role!=='merchant'){
      fs.rmSync(path.join(target,'js','merchant.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-ui-state.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-price-batch.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-billing-flow.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-benefits-contract.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-order-benefits.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-mutations.js'),{force:true});
      fs.rmSync(path.join(target,'js','merchant-push-diagnostics.js'),{force:true});
    }
    // Discovery is customer-only and fetched on navigation, never in privileged bundles.
    if(role!=='customer'){
      fs.rmSync(path.join(target,'js','discovery.js'),{force:true});
      fs.rmSync(path.join(target,'js','discovery-owner.js'),{force:true});
      fs.rmSync(path.join(target,'css','discovery.css'),{force:true});
    }
    // Buyer-only editorial assets must not be shipped to the admin portal.
    if(role==='admin'){
      fs.rmSync(path.join(target,'js','learn-premium.js'),{force:true});
      fs.rmSync(path.join(target,'css','learn-premium.css'),{force:true});
    }
    // Split only the released admin bundle; keep one canonical source file
    // for older static regressions and local development. No code is copied,
    // removed or re-implemented. On-demand expansion has the same source SHA.
    if(role==='admin'){
      const acquisitionFile=path.join(target,'js','admin-acquisition.js');
      const canonical=fs.readFileSync(acquisitionFile,'utf8');
      const parts=splitAdminAcquisition(canonical);
      const owner=splitAdminOwnerFinanceCore(parts.core);
      fs.writeFileSync(acquisitionFile,owner.startup,'utf8');
      fs.writeFileSync(path.join(target,'js','admin-owner-finance.js'),owner.ownerFinance,'utf8');
      fs.writeFileSync(path.join(target,'js','admin-expansion.js'),parts.expansion,'utf8');
      const adminFile=path.join(target,'js','admin.js');
      const operational=splitAdminOperationalViews(fs.readFileSync(adminFile,'utf8'));
      const financeViews=splitAdminFinanceTestViews(operational.startup);
      const billingViews=splitAdminBillingClubViews(financeViews.startup);
      fs.writeFileSync(adminFile,billingViews.startup,'utf8');
      fs.writeFileSync(path.join(target,'js','admin-billing-club-views.js'),billingViews.deferred,'utf8');
      fs.writeFileSync(path.join(target,'js','admin-finance-test-views.js'),financeViews.deferred,'utf8');
      fs.writeFileSync(path.join(target,'js','admin-operational-views.js'),operational.deferred,'utf8');
    }
    // All portals render genuine Pix locally. The encoder is loaded only
    // when a payable, owner-bound BR Code is displayed.
    // Admin implementation must not be distributed with customer/merchant
    // bundles. API authorization still remains strictly server-side.
    if(role!=='admin'){
      for(const module of ['admin-acquisition','admin','admin-test-center','admin-activations','admin-ads-independent','admin-ads-credit']){
        fs.rmSync(path.join(target,'js',module+'.js'));
      }
      // Legal migration tools are likewise Admin-only, but legacy smoke tests
      // intentionally pin the original admin bundle manifest above.
      fs.rmSync(path.join(target,'js','admin-operator-transition.js'),{force:true});
      // Deliver only CSS needed by the public portals. Keep every shared
      // admin-named class used by non-admin modules (the merchant reconciliation
      // panel currently uses .admin-entity-grid), and preserve admin CSS fully.
      const cssPath=path.join(target,'css','components.css');
      const original=fs.readFileSync(cssPath,'utf8');
      const optimized=stripAdminOnlyCss(original,{sharedAdminClasses});
      fs.writeFileSync(cssPath,optimized.css,'utf8');
    }

    if(role==='customer'){
      const critical=customerCriticalLayoutCss(fs.readFileSync(path.join(target,'css','public-ux.css'),'utf8'));
      fs.appendFileSync(path.join(target,'css','marketing-premium.css'),'\n'+critical,'utf8');
    }
    // Compact only the isolated release copy, preserving audit markers in source.
    for(const name of ['components.css','marketing-premium.css']){
      const filename=path.join(target,'css',name);
      if(fs.existsSync(filename)){
        const source=fs.readFileSync(filename,'utf8');
        fs.writeFileSync(filename,compactReleasedCssComments(source),'utf8');
      }
    }
    // Keep the immutable bootstrap source readable; remove comments that are
    // documentary only from the isolated portal release, not its behavior.
    const bootstrapEntry=path.join(target,'js','bootstrap.js');
    const releasedBootstrap=fs.readFileSync(bootstrapEntry,'utf8')
      .replace(/^[ \t]*\/\/[^\n]*\n/gm,'');
    validateClassicScriptSyntax(releasedBootstrap,'emitted bootstrap.js');
    fs.writeFileSync(bootstrapEntry,releasedBootstrap,'utf8');
    // V1.1072: reduce only release-side backend comments and indentation.
    // Canonical source and feature contracts are retained byte-for-byte.
    const backendEntry=path.join(target,'js','backend.js');
    const compactBackend=fs.readFileSync(backendEntry,'utf8')
      .replace(/^[ \t]*\/\/[^\n]*\n/gm,'')
      .replace(/^ {1,2}(?=\S)/gm,'');
    validateClassicScriptSyntax(compactBackend,'emitted backend.js');
    fs.writeFileSync(backendEntry,compactBackend,'utf8');
    // Shared core comments are documentation, not required initial JS bytes.
    const coreFile=path.join(target,'js','core.js');
    fs.writeFileSync(coreFile,compactReleasedCoreComments(fs.readFileSync(coreFile,'utf8')),'utf8');
    // Both Cliente and Revenda share customer.js at startup; compact only
    // their isolated release copies, retaining documentation in the source.
    if(role!=='admin'){
      const entry=path.join(target,'js','customer.js');
      fs.writeFileSync(entry,compactReleasedCustomerComments(fs.readFileSync(entry,'utf8')),'utf8');
    }
    if(role==='customer'){
      const homeQuote=path.join(target,'js','home-showcase.js');
      const finder=fs.readFileSync(new URL('./home-navigation.js',import.meta.url),'utf8');
      const storefront=compactReleasedHomeQuoteComments(fs.readFileSync(homeQuote,'utf8'))+'\n'+finder;
      validateClassicScriptSyntax(storefront,'customer home-showcase.js');
      fs.writeFileSync(homeQuote,storefront,'utf8');
    }
    if(role==='merchant'){
      // Public regional pricing loads on the customer portal only.
      const homeFile=path.join(target,'js','home-showcase.js');
      const homeSource=fs.readFileSync(homeFile,'utf8');
      const open='// TAMAO_GUEST_PRICE_LOADER_START';
      const close='// TAMAO_GUEST_PRICE_LOADER_END';
      const from=homeSource.indexOf(open),to=homeSource.indexOf(close,from);
      if(from<0||to<=from||homeSource.indexOf(open,from+1)>=0)
        throw new Error('Customer-only pricing loader boundary changed');
      const partnerHome=homeSource.slice(0,from)+homeSource.slice(to+close.length);
      fs.writeFileSync(homeFile,compactReleasedHomeQuoteComments(partnerHome),'utf8');
      fs.rmSync(path.join(target,'js','guest-price-board.js'),{force:true});
    }
    if(role==='merchant'){
      const merchantFile=path.join(target,'js','merchant.js');
      const parts=splitMerchantCatalogView(compactReleasedMerchantComments(fs.readFileSync(merchantFile,'utf8')));
      fs.writeFileSync(merchantFile,parts.startup,'utf8');
      fs.writeFileSync(path.join(target,'js','merchant-catalog-view.js'),parts.deferred,'utf8');
    }
    // All three portals ship the shared growth module; compact each identical
    // release copy so customer, merchant and admin budgets remain unchanged.
    const growthFile=path.join(target,'js','growth.js');
    let growthContent=compactReleasedGrowthComments(fs.readFileSync(growthFile,'utf8'));
    // Partner owns its own invite picker. Strip the customer-only rich
    // modules, preserving the strict initial JS budget without weakening it.
    if(role==='merchant'){
      for(const [startToken,endToken] of [
        ['function tamaoNetworkInvitePicker(){','function referralUrl(){'],
        ['function tamaoNetworkModuleBenefitsPanel(){','function refer(){']
      ]){
        const start=growthContent.indexOf(startToken);
        const end=growthContent.indexOf(endToken,start);
        if(start<0||end<=start)throw new Error('Missing customer-only Rede component in merchant build');
        growthContent=growthContent.slice(0,start)+growthContent.slice(end);
      }
    }
    if(role!=='admin'){
      const parts=splitGrowthMerchantLanding(growthContent);
      growthContent=parts.startup;
      fs.writeFileSync(path.join(target,'js','merchant-commercial-landing.js'),parts.deferred,'utf8');
    }
    fs.writeFileSync(growthFile,growthContent,'utf8');
    const runtimeEnv={...env,CHAMA_PORTAL_ROLE:role};
    fs.writeFileSync(
      path.join(target,'js','runtime-config.js'),
      buildRuntimeConfig(runtimeEnv,{requirePortalRole:true}),
      'utf8'
    );
    const portalIndex=patchIndex(indexRaw,role,sourceSha);
    fs.writeFileSync(path.join(target,'index.html'),role==='customer'?applyOfficialHomeSearch(portalIndex,'https://tamao.com.br'):portalIndex,'utf8');
    fs.writeFileSync(path.join(target,'manifest.webmanifest'),patchManifest(manifestRaw,role),'utf8');
    fs.writeFileSync(path.join(target,'sw.js'),patchServiceWorker(serviceWorkerRaw,sourceSha,role),'utf8');
    writePortalRobots(target,role);
    if(role==='customer')writeBackupBrandingPages(target);
    if(role==='customer')writePublicLandingPages(target,{origin:'https://tamao.com.br',indexing:true});
    if(role==='customer')writeDiscoveryLandingPages(target,{origin:'https://tamao.com.br',indexing:true});
    if(role==='customer')writeStudioToolPages(target,{origin:'https://tamao.com.br',indexing:true,publicaEnabled:studioPublicaUiEnabled(env)});
    if(role==='customer'){
      const account=studioPrivateEnabled(env);
      const approvedPackages=account?releasedStudioTerms(env):null;
      writeStudioShowcase(target,approvedPackages);
      const released=new Map(approvedPackages?publicStudioStoreIndex(approvedPackages).map(p=>[p.key,p]):[]);
      const products=MONEY_PRODUCTS.filter(p=>released.has(p.key)&&p.kind==='extra').map(p=>({...released.get(p.key),title:p.title}));
      writeFiscal(target,{origin:'https://tamao.com.br',indexing:true,products});
      if(account)writeStudioAccountAssets(target,{approvedPackages,publicaEnabled:studioPublicaUiEnabled(env),publicationEnabled:studioPublicEnabled(env),extraEnabled:studioExtraUiEnabled(env),proPreviewEnabled:studioProPreviewEnabled(env),sectorPreviewEnabled:studioSectorPreviewEnabled(env),bundlePreviewEnabled:approvedPackages!==null&&env.TAMAO_STUDIO_BUNDLE_UI!=='0'});
    }
    if(role==='customer')validatePublicSitemap(target,'https://tamao.com.br',['',...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS,...STUDIO_TOOL_SLUGS,...fiscalPaths,'agenda']);
    if(role==='merchant')validatePublicSitemap(target,'https://parceiro.tamao.com.br',['']);
    // Admin-only moderation assets are never shipped in customer/merchant or
    // default-disabled builds. Lazy import uses the existing Admin session.
    if(role==='admin'&&studioPublicEnabled(env)){
      const dir=path.join(target,'js');
      for(const name of ['studio-document-v1','studio-moderation-admin-v1']){
        const source=fs.readFileSync(path.join(ROOT,'scripts',name+'.mjs'),'utf8').replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'");
        fs.writeFileSync(path.join(dir,name+'.js'),source,'utf8');
      }
      const bootstrap=path.join(dir,'bootstrap.js'),source=fs.readFileSync(bootstrap,'utf8');
      const hook='      if(couponForm)adminCouponCommercialAfterRender(couponForm);';
      if(source.split(hook).length!==2)throw Error('Studio moderation Admin render hook changed');
      const adapter=fs.readFileSync(path.join(ROOT,'scripts','studio-moderation-admin-portal-v1.js'),'utf8');
      const moneyAdapter=writeStudioMoneyAssets(dir);
      fs.writeFileSync(bootstrap,source.replace(hook,hook+'\n      globalThis.tamaoStudioAdminSync?.(app);\n      globalThis.tamaoStudioMoneySync?.(app);')+'\n'+adapter+'\n'+moneyAdapter,'utf8');
    }
    // Independent of the free /criacao/ product. Keep the review client out
    // of customer, partner and closed Admin builds.
    if(role==='admin'&&studioPublicaUiEnabled(env)){
      const dir=path.join(target,'js');
      for(const name of ['studio-document-v1','studio-publica-document-v1','studio-publica-admin-v1']){
        const text=fs.readFileSync(path.join(ROOT,'scripts',name+'.mjs'),'utf8')
          .replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'")
          .replaceAll("'./studio-publica-document-v1.mjs'","'./studio-publica-document-v1.js'");
        fs.writeFileSync(path.join(dir,name+'.js'),text,'utf8');
      }
      const css='studio-publica-admin-v1.css';
      fs.copyFileSync(path.join(ROOT,'scripts',css),path.join(dir,css));
      const bootstrap=path.join(dir,'bootstrap.js'),source=fs.readFileSync(bootstrap,'utf8');
      const hook='      if(couponForm)adminCouponCommercialAfterRender(couponForm);';
      if(source.split(hook).length!==2)throw Error('Publica Admin render hook changed');
      const adapter=fs.readFileSync(path.join(ROOT,'scripts','studio-publica-admin-portal-v1.js'),'utf8');
      fs.writeFileSync(bootstrap,source.replace(hook,hook+'\n      globalThis.tamaoPublicaAdminSync?.(app);')+'\n'+adapter,'utf8');
    }
    fs.writeFileSync(path.join(target,'_headers'),headers(role),'utf8');
    fs.writeFileSync(path.join(target,'_redirects'),
      role==='customer'?TAMAO_CLOUDFLARE_NATIVE_ROUTES:role==='merchant'?'/agenda https://tamao.com.br/agenda/ 301\n/agenda/ https://tamao.com.br/agenda/ 301\n/* /index.html 200\n':'/* /index.html 200\n','utf8');
    fs.writeFileSync(path.join(target,'_routes.json'),tamaoPagesFunctionsRouting(role,{studioPublic:studioPublicEnabled(env),studioPublica:studioPublicaEnabled(env)}),'utf8');
    fs.writeFileSync(path.join(target,'portal-build.json'),JSON.stringify({
      schemaVersion:1,
      portalRole:role,
      sourceSha,
      customerOrigin:String(env.CHAMA_CUSTOMER_ORIGIN||''),
      merchantOrigin:String(env.CHAMA_MERCHANT_ORIGIN||''),
      adminOrigin:String(env.CHAMA_ADMIN_ORIGIN||'')
    },null,2)+'\n','utf8');

    for(const forbidden of ['supabase','tests','scripts','.github']){
      if(fs.existsSync(path.join(target,forbidden)))throw new Error('forbidden live portal path: '+forbidden);
    }
    built.push({role,path:target});
  }
  return built;
}

if(import.meta.url===new URL('file://'+process.argv[1]).href){
  const result=buildLivePortals(process.env);
  for(const portal of result)console.log(portal.role+': '+portal.path);
}
