import assert from 'node:assert/strict';
import {tools as fiscalTools} from '../scripts/fiscal/catalog.mjs';
import {studioToolLabels} from '../scripts/studio-tool-journeys.mjs';
import {STUDIO_SUSPENDED_SLUGS} from '../supabase/functions/_shared/studio-quality-hold-v1.mjs';
import {validateSearchPaths} from '../scripts/public-search-paths-v1.mjs';
{
 const origin='https://tamao.com.br',link='<a href="/ferramentas/">Ferramentas</a>';
 const paths=new Map([['/',link],['/ferramentas/','<a href="/ferramentas/exemplo/">Exemplo</a>'],['/ferramentas/exemplo/','']]);
 assert.equal(validateSearchPaths(paths,origin).maxDepth,2);
 for(const fake of ['<template>'+link+'</template>','<script>'+link+'</script>','<noscript>'+link+'</noscript>','<!--'+link+'-->',link.replace('<a ','<a rel="nofollow" ')]){
  assert.throws(()=>validateSearchPaths(new Map(paths).set('/',fake),origin),/SEO_UNREACHABLE/);
 }
 assert.throws(()=>validateSearchPaths(new Map(paths).set('/','<a href="/ferramentas/retirada/">x</a>'),origin),/SEO_TOOL_LINK/);
 const deep=new Map(paths).set('/ferramentas/exemplo/','<a href="/outra/">Mais</a>').set('/outra/','');
 assert.throws(()=>validateSearchPaths(deep,origin),/SEO_CLICK_DEPTH/);
 const lang='<link rel="alternate" hreflang="pt-BR" href="'+origin+'/"><link rel="alternate" hreflang="es-AR" href="'+origin+'/ar/pagina/"><link rel="alternate" hreflang="x-default" href="'+origin+'/">';
 const pair=new Map([['/',lang+'<a href="/ar/pagina/">ES</a>'],['/ar/pagina/',lang]]);
 assert.equal(validateSearchPaths(pair,origin).languagePages,2);
 assert.throws(()=>validateSearchPaths(new Map(pair).set('/ar/pagina/',''),origin),/SEO_LANGUAGE_RETURN/);
}
import {validatePublicSitemap} from '../scripts/validate-public-sitemap.mjs';
import {applyOfficialHomeSearch,OFFICIAL_CUSTOMER_TITLE,hasExactPortalTitle} from '../scripts/official-home-search-v1.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {writePublicLandingPages,PUBLIC_LANDING_SLUGS} from '../scripts/build-public-landing-pages.mjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-editorial-'));
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
try{
 assert.deepEqual(Array.from(PUBLIC_LANDING_SLUGS),['como-funciona','para-revendas','para-marcas','indicacoes']);
 const urls=writePublicLandingPages(root,{origin:'https://tamao.com.br',indexing:true});
 assert.equal(urls.length,4);
 const headings=new Set();
 const descriptions=new Set();
 for(const slug of PUBLIC_LANDING_SLUGS){
  const file=path.join(root,slug,'index.html');
  assert.ok(fs.existsSync(file),'missing static page: '+slug);
  const html=fs.readFileSync(file,'utf8');
  assert.match(html,/<!doctype html>/i);
  assert.match(html,/lang="pt-BR"/);
  assert.match(html,/<main id="conteudo">/);
  assert.equal((html.match(/itemtype="https:\/\/schema\.org\/BreadcrumbList"/g)||[]).length,1);
  assert.deepEqual([...html.matchAll(/itemprop="position" content="([0-9]+)"/g)].map(m=>m[1]),['1','2']);
  assert.match(html,/<a itemprop="item" href="\/"><span itemprop="name">/);
  assert.match(html,/<span itemprop="name" aria-current="page">[^<]+<\/span>/);
  assert.match(html,/id="ed-tools-title"/);
  assert.match(html,/href="\/ferramentas\/[a-z0-9-]+\/" hreflang="pt-BR"/);
  assert.match(html,/Pular para o conteúdo/);
  assert.match(html,/name="robots" content="index,follow,max-image-preview:large"/);
  assert.match(html,new RegExp('rel="canonical" href="https://tamao\\.com\\.br/'+slug+'/"'));
  assert.match(html,new RegExp('property="og:url" content="https://tamao\\.com\\.br/'+slug+'/"'));
  assert.match(html,/name="description" content="[^"]{70,200}"/);
  assert.match(html,/\/css\/landing-editorial\.css/);
  assert.match(html,/<details><summary>/);
  assert.match(html,/href="\/#terms"/);
  assert.match(html,/<script src="\/js\/landing-handoff\.js" defer><\/script>/);
  assert.equal((html.match(/<script\b/g)||[]).length,1,'only first-party deferred handoff script');
  assert.doesNotMatch(html,/checkout\(|localStorage|supabase|oauth|password|access_token/i);
  assert.doesNotMatch(html,/resultados garantidos|vendas garantidas|preço mais baixo garantido|entrega garantida/i);
  const title=html.match(/<title>(.*?)<\/title>/)?.[1];
  const meta=html.match(/name="description" content="([^"]+)"/)?.[1];
  assert.ok(title&&meta); headings.add(title);descriptions.add(meta);
  assert.ok(!html.includes('href="https://parceiro.tamao.com.br"'),'do not jump directly to protected portal');
 }
 assert.equal(headings.size,4);assert.equal(descriptions.size,4);
 const merchant=fs.readFileSync(path.join(root,'para-revendas','index.html'),'utf8');
 assert.match(merchant,/Sem exclusividade/);
 assert.match(merchant,/não há mensalidade/);
 assert.match(merchant,/taxa do TAMÃO incide sobre pedidos concluídos/);
 assert.match(merchant,/href="\/\?entrada=cadastro-revenda"/);
 const sponsor=fs.readFileSync(path.join(root,'para-marcas','index.html'),'utf8');
 assert.match(sponsor,/Nenhuma campanha é ativada automaticamente/);
 assert.match(sponsor,/href="\/\?entrada=marca"/);
 assert.match(sponsor,/href="\/#sponsors"/);
 assert.match(sponsor,/Criar meu anúncio/);
 assert.match(sponsor,/visualizações elegíveis/);
 assert.match(sponsor,/não por pacotes de dias/);
 assert.match(sponsor,/recarga mínima vigentes no estúdio de anúncios/);
 assert.match(sponsor,/Conversar sobre parceria/);
 assert.doesNotMatch(sponsor,/Há campanhas prontas para compra automática/);

 const network=fs.readFileSync(path.join(root,'indicacoes','index.html'),'utf8');
 assert.match(network,/seguem as regras e a elegibilidade/);
 assert.match(network,/href="\/\?entrada=indicar"/);
 const buyer=fs.readFileSync(path.join(root,'como-funciona','index.html'),'utf8');
 assert.match(buyer,/A revenda precisa aceitar/);
 assert.match(buyer,/href="\/\#learn"/);
 const noindex=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-editorial-preview-'));
 try{
  writePublicLandingPages(noindex,{origin:'https://tamao.com.br',indexing:false});
  assert.match(fs.readFileSync(path.join(noindex,'para-marcas','index.html'),'utf8'),/noindex,nofollow,noarchive,nosnippet/);
 }finally{fs.rmSync(noindex,{recursive:true,force:true})}
 // Validate actual generated HTML and reject invalid sitemap entries.
 const sitemap=path.join(root,'sitemap.xml'),origin='https://tamao.com.br';
 const good='<?xml version="1.0"?><urlset>'+PUBLIC_LANDING_SLUGS.map(s=>'<url><loc>'+origin+'/'+s+'/</loc></url>').join('')+'</urlset>';
 fs.writeFileSync(sitemap,good);
 assert.equal(validatePublicSitemap(root,origin,[...PUBLIC_LANDING_SLUGS]).pages,4);
 fs.writeFileSync(sitemap,good.replace('</urlset>','<url><loc>'+origin+'/indicacoes/</loc></url></urlset>'));
 assert.throws(()=>validatePublicSitemap(root,origin,[...PUBLIC_LANDING_SLUGS]),/SEO_SITEMAP_INVENTORY_MISMATCH/);
 fs.writeFileSync(sitemap,good);
 const first=path.join(root,'como-funciona','index.html'),firstHtml=fs.readFileSync(first,'utf8');
 fs.writeFileSync(first,firstHtml.replace('index,follow,max-image-preview:large','noindex,nofollow'));
 assert.throws(()=>validatePublicSitemap(root,origin,[...PUBLIC_LANDING_SLUGS]),/SEO_NONINDEXABLE_PAGE/);
 fs.writeFileSync(first,firstHtml.replace('rel="canonical" href="'+origin+'/como-funciona/"','rel="canonical" href="'+origin+'/"'));
 assert.throws(()=>validatePublicSitemap(root,origin,[...PUBLIC_LANDING_SLUGS]),/SEO_CANONICAL_MISMATCH/);
 fs.rmSync(first);
 assert.throws(()=>validatePublicSitemap(root,origin,[...PUBLIC_LANDING_SLUGS]),/SEO_MISSING_PAGE/);
 fs.writeFileSync(first,firstHtml);
 const energy=read('scripts/studio-expanded-free-pages/calcular-consumo-energia-eletrica.html');
 assert.match(energy,/90 kWh; com tarifa ilustrativa de R\$ 0,95\/kWh, o custo variável estimado é R\$ 85,50/);
 assert.match(energy,/10 W, 5 horas por dia por 30 dias: 1,5 kWh/);
 assert.match(energy,/100 W, 8 horas por dia por 30 dias: 24 kWh/);
 // Site identity and a usable no-JavaScript fallback only on official customer home.
 const rawHome=read('index.html');
 const home=applyOfficialHomeSearch(rawHome,'https://tamao.com.br');
 assert.equal(applyOfficialHomeSearch(rawHome,'https://preview.example.com'),rawHome);
 const identity=JSON.parse(home.match(/<script type="application\/ld\+json" data-tamao-site-identity="v1">([^<]+)<\/script>/)[1]);
 assert.deepEqual(identity,{'@context':'https://schema.org','@type':'WebSite',name:'TAMÃO',alternateName:['Tamao','tamao.com.br'],url:'https://tamao.com.br/'});
 assert.match(home,/<title>TAMÃO \| Compras locais, serviços e ferramentas gratuitas<\/title>/);
 assert.match(home,/<h1>Compras, serviços e ferramentas do TAMÃO<\/h1>/);
 assert.ok(hasExactPortalTitle(home,OFFICIAL_CUSTOMER_TITLE));
 const oldTitle='TAMÃO — Pediu? Tá na mão.';
 assert.equal(hasExactPortalTitle(home,oldTitle),false);
 assert.equal(hasExactPortalTitle(home.replace('<title>'+OFFICIAL_CUSTOMER_TITLE+'</title>','<title>'+oldTitle+'</title>'),OFFICIAL_CUSTOMER_TITLE),false);
 assert.equal(hasExactPortalTitle(home.replace('</head>','<title>'+OFFICIAL_CUSTOMER_TITLE+'</title></head>'),OFFICIAL_CUSTOMER_TITLE),false);
 assert.equal(hasExactPortalTitle('<html><head><title>Errado</title></head><body>'+OFFICIAL_CUSTOMER_TITLE+'</body></html>',OFFICIAL_CUSTOMER_TITLE),false);
 for(const title of ['TAMÃO Revenda — Operação','TAMÃO Admin — Controle'])assert.ok(hasExactPortalTitle('<html><head><title>'+title+'</title></head></html>',title));
 const remoteGate=read('tests/remote-admin-readiness.mjs');
 assert.ok(remoteGate.includes('title:OFFICIAL_CUSTOMER_TITLE')&&remoteGate.includes('hasExactPortalTitle(html,cfg.title)'));
 const fallback=home.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
 const quick=home.match(/<nav aria-label="Acesso rápido"[^>]*>([\s\S]*?)<\/nav>/)[1];
 for(const route of ['como-funciona','profissionais','agenda','ferramentas','caronas']){
  assert.ok(quick.includes('href="/'+route+'/"'));
  assert.ok(home.indexOf(quick)<home.indexOf('<noscript>'));
 }
 for(const route of ['para-revendas','indicacoes'])assert.ok(fallback.includes('href="/'+route+'/"'));
 assert.match(home,/Carregando preços, serviços e vantagens disponíveis/);
 const data=home.match(/<template id="home-directory">([^<]*)<\/template>/)[1];
 const [catalog,taxes]=JSON.parse(data.replaceAll('&quot;','"').replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&'));
 assert.deepEqual(catalog,Object.entries(studioToolLabels));
 assert.deepEqual(taxes.map(([slug])=>slug),fiscalTools.map(t=>t.slug));
 for(const slug of STUDIO_SUSPENDED_SLUGS)assert(!data.includes('"'+slug+'"'));
 for(const slug of ['gerar-codigo-de-barras','calcular-combustivel','criar-pagina','criar-cartao-digital']){
  assert.ok(quick.includes('href="/ferramentas/'+slug+'/"'));
 }
 const account=home.match(/<template id="tamao-participant-access-template">([\s\S]*?)<\/template>/)[1];
 assert.match(account,/href="#refer"/);
 assert.match(home,/id="th-network-entry"/);
 const finder=home.match(/<template id="home-finder-template">([\s\S]*?)<\/template>/)[1];
 assert.match(finder,/role="combobox"/);
 assert(finder.includes('href="/ferramentas/"'));
 assert(finder.includes('aria-controls="th-services"'));
 assert.doesNotMatch(finder,/reforma-tributaria|th-tax/);
 const sections=home.match(/<template id="tamao-home-journeys-template">([\s\S]*?)<\/template>/)[1];
 const services=sections.match(/<section id="th-services"[\s\S]*?<\/section>/)[0];
 const studio=sections.match(/<nav class="th-tools"[\s\S]*?<\/nav>/)[0];
 const business=sections.match(/<section class="th-section th-business"[\s\S]*?<\/section>/)[0];
 assert.ok(sections.indexOf(services)<sections.indexOf(studio)&&sections.indexOf(studio)<sections.indexOf(business));
 const targets=[...sections.matchAll(/href="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(new Set(targets).size,targets.length,'a single visible route per destination');
 for(const dest of ['/#professionals','/agenda/','/?servico=moto#professionals','/?servico=carro#professionals','/?servico=fretes#professionals','/?servico=entregas#professionals','/#rides'])
  assert(services.includes('href="'+dest+'"'),dest);
 const work=services.match(/<details class="th-work"[\s\S]*?<\/details>/)[0];
 assert.equal((work.match(/<a /g)||[]).length,6);
 assert(work.includes('href="/#advertise"'));
 for(const activity of ['moto','carro','fretes','entregas','carona'])
  assert(work.includes('href="/?anunciar='+activity+'#advertise"'));
 for(const dest of ['/#merchants','/#sponsors'])assert(business.includes('href="'+dest+'"'));
 assert.equal((sections.match(/href="\/reforma-tributaria\//g)||[]).length,1);
 assert(studio.includes('href="/reforma-tributaria/"'));
 assert.equal((studio.match(/<a /g)||[]).length,8);
 const transit=services.match(/<nav class="th-transport"[\s\S]*?<\/nav>/)[0];
 const symbols=[...transit.matchAll(/<path d="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(symbols.length,5);
 assert.equal(new Set(symbols).size,5,'each transport option has its own symbol');
 assert.doesNotMatch(home,/<section class="tamao-quick-paths"|id="tamao-home-(?:benefits|strip)-template"|<section class="th-tax"/);
 const rewards=home.match(/<template id="tamao-coupon-home-template">([\s\S]*?)<\/template>/)[1];
 for(const control of ['tamao-coupon-price-board','data-coupon-price','tamao-welcome-signup','data-welcome-signup-status',"go('club')","go('refer')","go('earn')",'th-conditions'])
  assert.equal(rewards.split(control).length,2,'one preserved campaign control '+control);
 assert.doesNotMatch(rewards,/tamao-coupon-banner-tags|tamao-coupon-banner-scene/);
 assert(!applyOfficialHomeSearch(rawHome,'https://parceiro.tamao.com.br').includes('home-directory'));
 assert.throws(()=>applyOfficialHomeSearch(home,'https://tamao.com.br'),/SEO_HOME_CONTRACT_CHANGED/);
 const agenda=read('agenda/index.html');
 const agendaHead=agenda.match(/<head>([\s\S]*?)<\/head>/)[1];
 const agendaShell=agenda.match(/<div id="app">([\s\S]*?)<\/main><\/div>/)[1];
 assert.equal((agendaShell.match(/<h1\b/g)||[]).length,1);
 assert.match(agendaShell,/Agenda online para profissionais e clientes/);
 assert.match(agendaShell,/Como funciona o agendamento online/);
 assert.match(agendaShell,/As disponibilidades e condições de atendimento dependem de cada profissional/);
 assert.match(agendaShell,/href="\/profissionais\/"/);
 assert.match(agendaHead,/<link rel="canonical" href="https:\/\/tamao\.com\.br\/agenda\/">/);
 assert.match(agendaHead,/<meta property="og:url" content="https:\/\/tamao\.com\.br\/agenda\/">/);
 assert.match(agendaHead,/<meta name="robots" content="index,follow,max-image-preview:large">/);
 assert.match(agenda,/<noscript>[\s\S]*?href="\/ferramentas\/"[\s\S]*?<\/noscript>/);
 assert.match(read('js/agenda-boot.js'),/app\.innerHTML=agendaPage\(\);/);
 const live=read('scripts/build-live-portals.mjs');
 const publicBuild=read('scripts/build-public-site.mjs');
 assert.ok(publicBuild.includes(`'<meta property="og:url" content="'+publicOrigin+'/agenda/">'`),'Agenda social URL must follow configured canonical origin');
 const core=read('js/core.js');
 const css=read('css/landing-editorial.css');
 const marketing=read('css/marketing-premium.css');
 assert.match(live,/if\(role==='customer'\)writePublicLandingPages/);
 assert.ok(live.includes('[...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS]'),'live sitemap must retain editorial and add discovery URLs');
 assert.match(publicBuild,/writePublicLandingPages\(out,\{origin:publicOrigin,indexing:cloudflare&&indexing\}\)/);
 assert.ok(publicBuild.includes('[...PUBLIC_LANDING_SLUGS,...DISCOVERY_LANDING_SLUGS]'),'public build sitemap must retain editorial and add discovery URLs');
 assert.match(css,/\/assets\/tamao-products-sprite\.webp/);
 assert.match(core,/site-footer-editorial/);
 assert.match(core,/officialCustomerHost&&!globalThis\.merchantPortalRequested/);
 for(const token of ['.ed-hero-grid','.ed-product-gas','.ed-btn-primary','.ed-faq','@media(max-width:680px)','@media(prefers-reduced-motion:reduce)']){
  assert.ok(css.includes(token),'missing editorial CSS '+token);
 }
 for(const token of ['.marketing-hero .hero-grid','.home-discover-grid','.site-footer-editorial','@media(max-width:620px)']){
  assert.ok(marketing.includes(token),'missing SPA polish '+token);
 }
 console.log('TAMÃO V1.377 PASS — four independent SEO pages, trusted CTA handoff, mobile design, canonical/robots/OG and portal isolation.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
