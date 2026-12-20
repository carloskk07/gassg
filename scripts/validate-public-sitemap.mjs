import fs from 'node:fs';
import path from 'node:path';
import {publicPageIdentity,checkDistinctPages} from './public-page-identity.mjs';
import {validateSearchPaths} from './public-search-paths-v1.mjs';
// Validate the generated artifact, not only the list of intended routes.
// Fail the release before publication if a sitemap advertises a missing,
// duplicate, private, noncanonical or nonindexable static page.
export function validatePublicSitemap(root,origin,slugs){
 if(!Array.isArray(slugs)||!slugs.length||new Set(slugs).size!==slugs.length||slugs.some(s=>typeof s!=='string'||(s!==''&&!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(s))))throw Error('SEO_ROUTE_INVENTORY_INVALID');
 const xml=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
 const locs=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 const expected=slugs.map(s=>origin+'/'+(s?s+'/':''));
 if(locs.length!==expected.length||new Set(locs).size!==locs.length||expected.some(u=>!locs.includes(u)))throw Error('SEO_SITEMAP_INVENTORY_MISMATCH');
 const pages=new Map();
 for(const slug of slugs){
  const url=origin+'/'+(slug?slug+'/':'');
  const file=path.join(root,slug,'index.html');
  if(!fs.existsSync(file))throw Error('SEO_MISSING_PAGE '+slug);
  const html=fs.readFileSync(file,'utf8');
  pages.set(url.slice(origin.length),html);
  const head=html.match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0];
  if(!head)throw Error('SEO_MISSING_HEAD '+slug);
  const canonicals=[...head.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/gi)].map(m=>m[1]);
  if(canonicals.length!==1||canonicals[0]!==url)throw Error('SEO_CANONICAL_MISMATCH '+slug);
  const robots=[...head.matchAll(/<meta\s+name="robots"\s+content="([^"]+)"\s*\/?\s*>/gi)].map(m=>m[1]);
  if(robots.length!==1||!robots[0].split(/\s*,\s*/).includes('index')||robots[0].split(/\s*,\s*/).some(v=>['noindex','none','nofollow'].includes(v)))throw Error('SEO_NONINDEXABLE_PAGE '+slug);
  if(!/<title>[^<]+<\/title>/i.test(head)||!/<meta\s+name="description"\s+content="[^"]+">?/i.test(head))throw Error('SEO_MISSING_METADATA '+slug);
 }
 if(origin==='https://tamao.com.br'&&pages.has('/')&&pages.has('/ferramentas/')){
  checkDistinctPages([...pages].map(([route,html])=>[origin+route,publicPageIdentity(html,origin+route)]));
  console.log('PUBLIC_SEARCH_PATHS_OK '+JSON.stringify(validateSearchPaths(pages,origin)));
 }
 return {pages:locs.length,origin};
}
