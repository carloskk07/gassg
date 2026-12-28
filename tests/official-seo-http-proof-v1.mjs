import {fiscalPaths} from '../scripts/fiscal/catalog.mjs';
import assert from 'node:assert/strict';
import {publicPageIdentity,checkDistinctPages} from '../scripts/public-page-identity.mjs';
import {STUDIO_SUSPENDED_SLUGS} from '../scripts/studio-collection/catalog.mjs';
import {SEARCH_INTENT_ROUTES,applyStudioSearchIntent} from '../scripts/studio-search-intent-v1.mjs';
import {guides} from '../scripts/studio-editorial-guides-v1.mjs';
import {PUBLIC_LANDING_SLUGS} from '../scripts/build-public-landing-pages.mjs';
import {DISCOVERY_LANDING_SLUGS} from '../scripts/build-discovery-landings.mjs';
import {STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
const origin='https://tamao.com.br';
const required=['',...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS,...STUDIO_TOOL_SLUGS,...fiscalPaths,'agenda'].map(s=>origin+'/'+(s?s+'/':''));
const agenda=origin+'/agenda/';
const withdrawn=STUDIO_SUSPENDED_SLUGS.map(slug=>origin+'/ferramentas/'+slug+'/');
const missing=origin+'/ferramentas/atalho-inexistente-tamao/';
// Read the fixed inventory only. Keep the check light on the CDN and stop scheduling work on a failure.
async function visit(urls,fn){
 let cursor=0,stop=false;
 async function worker(){
  while(!stop&&cursor<urls.length){
   const url=urls[cursor++];
   try{await fn(url);}catch(error){stop=true;throw error;}
  }
 }
 const settled=await Promise.allSettled(Array.from({length:3},worker));
 const failure=settled.find(r=>r.status==='rejected');
 if(failure)throw failure.reason;
}
function directives(value){return String(value||'').toLowerCase().split(/[\s,;:]+/);}
function verifyPage(html,url,headers){
 assert.ok(!directives(headers.get('x-robots-tag')).some(x=>['noindex','none','nofollow'].includes(x)),'SEO_HTTP_ROBOTS_HEADER '+url);
 assert.match(headers.get('content-type')||'',/text\/html/i,'SEO_HTTP_CONTENT_TYPE '+url);
 const head=html.match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0];assert.ok(head,'SEO_HTTP_HEAD '+url);
 const route=new URL(url).pathname.slice(1,-1);
 if(route==='ferramentas'||route.startsWith('ferramentas/')){
  const title=head.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title&&head.includes('<meta property="og:title" content="'+title+'">'),'SEO_HTTP_SHARE_TITLE '+url);
  assert.ok(head.includes('<meta property="og:url" content="'+url+'">'),'SEO_HTTP_SHARE_URL '+url);
  assert.equal((html.match(/itemtype="https:\/\/schema\.org\/BreadcrumbList"/g)||[]).length,1,'SEO_HTTP_BREADCRUMB '+url);
  if(route!=='ferramentas'){
   const guide=guides[route.split('/')[1]];
   assert.ok(guide&&SEARCH_INTENT_ROUTES.includes(route),'SEO_HTTP_UNCOVERED '+url);
   assert.equal(title,guide.title,'SEO_HTTP_GUIDE_TITLE '+url);
   assert.ok(head.includes('<meta name="description" content="'+guide.description+'"'),'SEO_HTTP_GUIDE_DESCRIPTION '+url);
   const sections=[...html.matchAll(/<section\b[^>]*data-studio-search-intent="v1"[^>]*>([\s\S]*?)<\/section>/g)];
   assert.equal(sections.length,1,'SEO_HTTP_GUIDE '+url);
   assert.equal(html.split('href="#ts-search-intent-title"').length,2,'SEO_HTTP_GUIDE_SHORTCUT '+url);
   const body=sections[0][1];
   assert.ok(body.includes('id="ts-search-intent-title"'),'SEO_HTTP_GUIDE_DESTINATION '+url);
   for(const part of ['heading','answer','example','tip'])assert.ok(body.includes(guide[part]),'SEO_HTTP_GUIDE_TEXT '+part+' '+url);
   const hrefs=[...body.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(m=>m[1]);
   assert.deepEqual(hrefs,guide.links.map(([slug])=>'/ferramentas/'+slug+'/'),'SEO_HTTP_GUIDE_LINKS '+url);
  }
  if(route==='ferramentas/calcular-consumo-energia-eletrica')assert.ok(html.includes('id="kwh-workspace"'),'SEO_HTTP_ENERGY '+url);
  if(route==='ferramentas')assert.ok(html.includes('id="ts-quick"'),'SEO_HTTP_QUICK '+url);
  if(route==='ferramentas/calcular-consumo-energia-eletrica')assert.ok(html.includes('data-studio-estimate="daily"')&&html.includes('id="ts-energy-examples"'),'SEO_HTTP_DAILY '+url);
  if(route==='ferramentas/calcular-churrasco')assert.ok(html.includes('data-studio-estimate="groups"'),'SEO_HTTP_GROUPS '+url);
  if(route==='ferramentas/redimensionar-imagem')assert.ok(html.includes('data-studio-calc="print"'),'SEO_HTTP_PRINT '+url);
  if(route==='ferramentas/planejar-viagem')assert.ok(html.includes('data-studio-calc="travel"'),'SEO_HTTP_TRAVEL '+url);
  if(route==='ferramentas/criar-pagina')assert.ok(html.includes('id="page-starter"'),'SEO_HTTP_TEMPLATES '+url);
  if(route==='ferramentas/criar-cartao-digital'){
   assert.ok(['card-canvas','card-mode','card-pdf','card-destination'].every(id=>html.includes('id="'+id+'"')),'SEO_HTTP_CARD '+url);
   assert.ok(!html.includes('/vendor/pdf-lib-'),'SEO_HTTP_EAGER_CARD_PDF '+url);
  }
  if(['ferramentas/unir-pdfs','ferramentas/separar-pdf','ferramentas/comprimir-pdf'].includes(route)){
   assert.ok(!html.includes('/vendor/pdf-lib-'),'SEO_HTTP_EAGER_PDF '+url);
  }
 }
 const canonical=[...head.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/gi)].map(m=>m[1]);
 assert.deepEqual(canonical,[url],'SEO_HTTP_CANONICAL '+url);
 const robots=[...head.matchAll(/<meta\s+name="robots"\s+content="([^"]+)"\s*\/?\s*>/gi)].map(m=>m[1]);
 assert.equal(robots.length,1,'SEO_HTTP_ROBOTS '+url);
 assert.ok(!directives(robots[0]).some(x=>x==='noindex'||x==='none'||x==='nofollow'),'SEO_HTTP_ROBOTS '+url);
 const botMeta=[...head.matchAll(/<meta\s+name="(?:googlebot|googlebot-news)"\s+content="([^"]+)"\s*\/?\s*>/gi)].map(m=>m[1]);
 assert.ok(botMeta.every(value=>!directives(value).some(x=>['noindex','none','nofollow'].includes(x))),'SEO_HTTP_BOT_META '+url);
 assert.match(head,/<title>[^<]+<\/title>/i);
 assert.match(head,/<meta\s+name="description"\s+content="[^"]+"/i);
}
export async function verifyOfficialSeo(request,{synthetic=false}={}){
 async function get(url,type){
  const r=await request(url);
  assert.equal(r.status,200,'SEO_HTTP_STATUS '+url);
  assert.match(r.headers.get('content-type')||'',type,'SEO_HTTP_CONTENT_TYPE '+url);
  return r;
 }
 const robot=await get(origin+'/robots.txt',/text\/plain/i);
 const rules=await robot.text();
 assert.match(rules,/^Allow:\s*\/\s*$/m);
 assert.ok(rules.split(/\r?\n/).some(line=>line.trim()==='Sitemap: '+origin+'/sitemap.xml'));
 assert.doesNotMatch(rules,/^Disallow:\s*\/\s*$/m);
 const sitemap=await get(origin+'/sitemap.xml',/(?:application|text)\/(?:xml|[^;]+\+xml)/i);
 const xml=await sitemap.text();assert.match(xml,/<urlset\b/);
 const locs=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 assert.equal(new Set(locs).size,locs.length,'SEO_HTTP_SITEMAP_DUPLICATE');
 // Agenda is mandatory after PR #1577; the full inventory must match.
 assert.ok(required.every(u=>locs.includes(u)),'SEO_HTTP_SITEMAP_MISSING');
 assert.ok(locs.every(u=>required.includes(u)),'SEO_HTTP_SITEMAP_UNEXPECTED');
 const identities=new Map();
 await visit(required,async url=>{
  const r=await get(url,/text\/html/i);
  const html=await r.text();
  verifyPage(html,url,r.headers);
  identities.set(url,publicPageIdentity(html,url));
 });
 assert.equal(identities.size,required.length,'SEO_HTTP_INCOMPLETE');
 checkDistinctPages(identities);
 await visit(withdrawn,async url=>{
  const r=await get(url,/text\/html/i);
  const html=await r.text();
  assert.match(html,/<meta name="robots" content="noindex(?:,|")/i,'SEO_HTTP_HOLD_ROBOTS '+url);
  assert.match(html,/data-studio-suspended="true"/,'SEO_HTTP_HOLD_PAGE '+url);
  assert.doesNotMatch(html,/<(?:form|canvas|script)\b/i,'SEO_HTTP_HOLD_INTERACTIVE '+url);
 });
 const absent=await request(missing);
 assert.equal(absent.status,404,'SEO_HTTP_SOFT_404 '+missing);
 const errorPage=await absent.text();
 assert.match(errorPage,/data-studio-missing="v1"/,'SEO_HTTP_STUDIO_404');
 assert.match(errorPage,/<meta name="robots" content="noindex,follow"/,'SEO_HTTP_MISSING_ROBOTS');
 console.log('OFFICIAL_SEO_HTTP_OK '+JSON.stringify({sitemapUrls:locs.length,agendaListed:locs.includes(agenda),sampledPages:identities.size,distinctIdentities:true,verifiedGuides:SEARCH_INTENT_ROUTES.length,guideLinks:Object.values(guides).reduce((sum,g)=>sum+g.links.length,0),excludedTools:withdrawn.length,missingStatus:absent.status,realNetwork:!synthetic,mode:'read-only'}));
}
export async function verifyOfficialSeoSelfTest(){
 const html=url=>{
  const lang=url.startsWith(origin+'/ar/')?'es-AR':'pt-BR';
  const current=guides[new URL(url).pathname.split('/')[2]];
  const title=current?.title??'TAMÃO '+url,desc=current?.description??'Página pública '+url;
  const shell='<html lang="'+lang+'"><head><title>'+title+'</title><meta name="description" content="'+desc+'"><meta name="robots" content="index,follow"><link rel="canonical" href="'+url+'">'+
   '<meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'"><meta property="og:locale" content="'+lang.replace('-','_')+'"><meta property="og:url" content="'+url+'">'+
   '<meta name="twitter:title" content="'+title+'"><meta name="twitter:description" content="'+desc+'"></head><body><section class="ts-hero"><h1>'+url+'</h1><nav itemscope itemtype="https://schema.org/BreadcrumbList"></nav>'+
   '<div id="ts-quick"></div><p data-studio-estimate="daily" id="ts-energy-examples"></p><p data-studio-estimate="groups"></p><div class="ts-trust"></div></section><section class="ts-next"></section><div id="kwh-workspace"></div><div id="page-starter"></div><canvas id="card-canvas"></canvas><select id="card-mode"></select><button id="card-pdf"></button><p id="card-destination"></p><form data-studio-calc="print"></form><form data-studio-calc="travel"></form></body></html>';
  const route=new URL(url).pathname.slice(1,-1);
  return applyStudioSearchIntent(shell,route,STUDIO_TOOL_SLUGS);
 };
 const urls=[...required];
 let fault='';
 const fake=async url=>{
  if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n'+(fault==='robots'?'Disallow: /\n':''),{headers:{'content-type':'text/plain'}});
  if(url.endsWith('/sitemap.xml')){
   const items=fault==='duplicate'?[...urls,urls[0]]:fault==='missing'?urls.slice(1):fault==='missing-agenda'?urls.filter(u=>u!==agenda):fault==='unexpected'?[...urls,origin+'/admin/']:urls;
   return new Response('<urlset>'+items.map(u=>'<url><loc>'+u+'</loc></url>').join('')+'</urlset>',{headers:{'content-type':'application/xml'}});
  }
  if(url===missing)return new Response('<meta name="robots" content="noindex,follow"><main data-studio-missing="v1"></main>',{status:fault==='soft404'?200:404});
  if(withdrawn.includes(url))return new Response('<meta name="robots" content="'+(fault==='hold'?'index':'noindex')+',nofollow"><section data-studio-suspended="true"></section>'+(fault==='interactive'?'<form></form>':''),{headers:{'content-type':'text/html'}});
  let content=html(fault==='canonical'?origin+'/wrong/':url);
  if(fault==='late-page'&&url===urls.at(-2))content=content.replace('<title>','<invalid>');
  if(fault==='h1')content=content.replace('</body>','<h1>Outro título</h1></body>');
  if(fault==='duplicate-h1')content=content.replace('<h1>'+url,'<h1>Igual');
  if(fault==='locale'&&url.startsWith(origin+'/ar/'))content=content.replace('es_AR','pt_BR');
  if(fault==='summary')content=content.replace('name="twitter:description"','name="stale"');
  if(fault==='share-title')content=content.replace('property="og:title"','property="og:stale"');
  if(fault==='share-url')content=content.replace('property="og:url"','property="og:stale"');
  if(fault==='trail')content=content.replace('BreadcrumbList','Thing');
  if(fault==='guide')content=content.replace('data-studio-search-intent','data-old');
  if(fault==='guide-jump')content=content.replace('href="#ts-search-intent-title"','href="#missing"');
  if(fault==='guide-body')content=content.replace(/<p class="ts-case">[\s\S]*?<\/p>/,'<p></p>');
  if(fault==='guide-link')content=content.replace('<a href="/ferramentas/','<a href="/old/');
  if(fault==='print'||fault==='travel')content=content.replace('data-studio-calc="'+fault+'"','data-old');
  if(fault==='starter')content=content.replace('page-starter','old');
  if(fault==='card')content=content.replace('card-pdf','old');
  if(fault==='pdf')content+='<script src="/vendor/pdf-lib-old.js"></script>';
  if(fault==='meter')content=content.replace('kwh-workspace','old');
  if(fault==='examples')content=content.replace('ts-energy-examples','old');
  if(fault==='quick')content=content.replace('ts-quick','old');
  if(fault==='daily'||fault==='groups')content=content.replace('data-studio-estimate="'+fault+'"','data-old');
  if(fault==='meta')content=content.replace('index,follow','noindex,nofollow');
  if(fault==='bot-meta')content=content.replace('</head>','<meta name="googlebot" content="noindex"></head>');
  return new Response(content,{status:fault==='status'?404:200,headers:{'content-type':'text/html',...(fault==='header'?{'x-robots-tag':'noindex,follow'}:fault==='header-none'?{'x-robots-tag':'none'}:fault==='header-bot'?{'x-robots-tag':'googlebot: nofollow'}:fault==='header-bot-compact'?{'x-robots-tag':'Googlebot:NOINDEX'}:{})}});
 };
 await verifyOfficialSeo(fake,{synthetic:true});
 for(const f of ['robots','duplicate','missing','missing-agenda','unexpected','canonical','meta','header','header-none','header-bot','header-bot-compact','bot-meta','status','share-title','share-url','trail','guide','guide-jump','guide-body','guide-link','meter','quick','daily','groups','examples','print','travel','starter','card','pdf','late-page','h1','duplicate-h1','locale','summary','hold','interactive','soft404']){
  fault=f;await assert.rejects(verifyOfficialSeo(fake,{synthetic:true}),assert.AssertionError);
 }
 console.log('OFFICIAL_SEO_HTTP_SELF_TEST_OK: successful inventory plus 38 failure cases without external requests');
}
