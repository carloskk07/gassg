import assert from 'node:assert/strict';
import {SEARCH_INTENT_ROUTES} from '../scripts/studio-search-intent-v1.mjs';
import {PUBLIC_LANDING_SLUGS} from '../scripts/build-public-landing-pages.mjs';
import {DISCOVERY_LANDING_SLUGS} from '../scripts/build-discovery-landings.mjs';
import {STUDIO_TOOL_SLUGS} from '../scripts/build-studio-tool-pages.mjs';
const origin='https://tamao.com.br';
const required=['',...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS,...STUDIO_TOOL_SLUGS,'agenda'].map(s=>origin+'/'+(s?s+'/':''));
const agenda=origin+'/agenda/';
const samples=['','agenda/','ferramentas/','ferramentas/editar-fotografia/','ferramentas/criar-cartao-digital/','ferramentas/criar-pagina/','ferramentas/redimensionar-imagem/','ferramentas/calcular-consumo-energia-eletrica/','profissionais/',
 'ferramentas/criar-portfolio/','ferramentas/criar-cardapio/','ferramentas/criar-colagem/','ferramentas/gerar-codigo-de-barras/',
 'ferramentas/calcular-combustivel/','ferramentas/unir-pdfs/','caronas/','ar/viajes-compartidos/',
 'ferramentas/planejar-viagem/','ferramentas/criar-legenda/','ferramentas/criar-catalogo/','ferramentas/organizar-calendario-familiar/',
 'ferramentas/comprimir-pdf/','ferramentas/separar-pdf/','ferramentas/remover-fundo/','ferramentas/revisar-texto/'];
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
  if(SEARCH_INTENT_ROUTES.includes(route))assert.equal((html.match(/data-studio-search-intent="v1"/g)||[]).length,1,'SEO_HTTP_GUIDE '+url);
  if(route==='ferramentas/calcular-consumo-energia-eletrica')assert.ok(html.includes('id="kwh-workspace"'),'SEO_HTTP_ENERGY '+url);
  if(route==='ferramentas/redimensionar-imagem')assert.ok(html.includes('data-studio-calc="print"'),'SEO_HTTP_PRINT '+url);
  if(route==='ferramentas/planejar-viagem')assert.ok(html.includes('data-studio-calc="travel"'),'SEO_HTTP_TRAVEL '+url);
  if(route==='ferramentas/criar-pagina')assert.ok(html.includes('id="page-starter"'),'SEO_HTTP_TEMPLATES '+url);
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
 for(const sample of samples){
  const url=origin+'/'+sample,r=await get(url,/text\/html/i);
  verifyPage(await r.text(),url,r.headers);
 }
 console.log('OFFICIAL_SEO_HTTP_OK '+JSON.stringify({sitemapUrls:locs.length,agendaListed:locs.includes(agenda),sampledPages:samples.length,realNetwork:!synthetic,mode:'read-only'}));
}
export async function verifyOfficialSeoSelfTest(){
 const html=url=>'<html><head><title>TAMÃO</title><meta name="description" content="Página pública"><meta name="robots" content="index,follow"><link rel="canonical" href="'+url+'"><meta property="og:title" content="TAMÃO"><meta property="og:url" content="'+url+'"></head><body><nav itemscope itemtype="https://schema.org/BreadcrumbList"></nav><section data-studio-search-intent="v1"></section><div id="kwh-workspace"></div><div id="page-starter"></div><form data-studio-calc="print"></form><form data-studio-calc="travel"></form></body></html>';
 const urls=[...required];
 let fault='';
 const fake=async url=>{
  if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n'+(fault==='robots'?'Disallow: /\n':''),{headers:{'content-type':'text/plain'}});
  if(url.endsWith('/sitemap.xml')){
   const items=fault==='duplicate'?[...urls,urls[0]]:fault==='missing'?urls.slice(1):fault==='missing-agenda'?urls.filter(u=>u!==agenda):fault==='unexpected'?[...urls,origin+'/admin/']:urls;
   return new Response('<urlset>'+items.map(u=>'<url><loc>'+u+'</loc></url>').join('')+'</urlset>',{headers:{'content-type':'application/xml'}});
  }
  let content=html(fault==='canonical'?origin+'/wrong/':url);
  if(fault==='share-title')content=content.replace('property="og:title"','property="og:stale"');
  if(fault==='share-url')content=content.replace('property="og:url"','property="og:stale"');
  if(fault==='trail')content=content.replace('BreadcrumbList','Thing');
  if(fault==='guide')content=content.replace('data-studio-search-intent','data-old');
  if(fault==='print'||fault==='travel')content=content.replace('data-studio-calc="'+fault+'"','data-old');
  if(fault==='starter')content=content.replace('page-starter','old');
  if(fault==='pdf')content+='<script src="/vendor/pdf-lib-old.js"></script>';
  if(fault==='meter')content=content.replace('kwh-workspace','old');
  if(fault==='meta')content=content.replace('index,follow','noindex,nofollow');
  if(fault==='bot-meta')content=content.replace('</head>','<meta name="googlebot" content="noindex"></head>');
  return new Response(content,{status:fault==='status'?404:200,headers:{'content-type':'text/html',...(fault==='header'?{'x-robots-tag':'noindex,follow'}:fault==='header-none'?{'x-robots-tag':'none'}:fault==='header-bot'?{'x-robots-tag':'googlebot: nofollow'}:fault==='header-bot-compact'?{'x-robots-tag':'Googlebot:NOINDEX'}:{})}});
 };
 await verifyOfficialSeo(fake,{synthetic:true});
 for(const f of ['robots','duplicate','missing','missing-agenda','unexpected','canonical','meta','header','header-none','header-bot','header-bot-compact','bot-meta','status','share-title','share-url','trail','guide','meter','print','travel','starter','pdf']){
  fault=f;await assert.rejects(verifyOfficialSeo(fake,{synthetic:true}),assert.AssertionError);
 }
 console.log('OFFICIAL_SEO_HTTP_SELF_TEST_OK: successful inventory plus 22 failure cases without external requests');
}
