// Static output from our own generators. Count only real HTML links in the
// initial document, not strings in scripts, inactive templates or fallbacks.
export function validateSearchPaths(pages,origin){
 const edges=new Map(),pairs=new Map();
 const localeFor=path=>path.startsWith('/ar/')?'es-AR':'pt-BR';
 for(const [path,html] of pages){
  const visible=html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const links=new Set();
  for(const [,tag] of visible.matchAll(/(<a\s[^>]*>)/gi)){
   if(/\srel="[^"]*\bnofollow\b/i.test(tag))continue;
   const href=tag.match(/\shref="([^"]+)"/i)?.[1];
   if(!href||href.startsWith('#'))continue;
   const u=new URL(href,origin+path);
   if(u.origin!==origin)continue;
   if(u.pathname.startsWith('/ferramentas/')&&!pages.has(u.pathname))throw Error('SEO_TOOL_LINK '+path+' -> '+u.pathname);
   if(!u.search&&!u.hash&&pages.has(u.pathname)&&u.pathname!==path)links.add(u.pathname);
  }
  edges.set(path,links);
  const alternates=[...visible.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  if(!alternates.length)continue;
  const group=new Map();
  for(const [,lang,href] of alternates){
   const url=new URL(href);
   if(!pages.has(url.pathname)||href!==origin+url.pathname||group.has(lang))throw Error('SEO_LANGUAGE_URL '+path);
   group.set(lang,url.pathname);
  }
  if(group.get(localeFor(path))!==path||group.get('x-default')!==group.get('pt-BR')||
   !group.has('pt-BR')||!group.has('es-AR')||group.get('pt-BR')===group.get('es-AR'))throw Error('SEO_LANGUAGE_SELF '+path);
  pairs.set(path,group);
 }
 for(const [path,group] of pairs){
  for(const target of group.values()){
   if(pairs.get(target)?.get(localeFor(path))!==path)throw Error('SEO_LANGUAGE_RETURN '+path);
  }
 }
 const depth=new Map([['/',0]]);
 for(const [path,d] of depth){
  for(const link of edges.get(path)||[])if(!depth.has(link))depth.set(link,d+1);
 }
 for(const path of pages.keys()){
  if(!depth.has(path))throw Error('SEO_UNREACHABLE '+path);
  if(depth.get(path)>2)throw Error('SEO_CLICK_DEPTH '+path);
 }
 return {pages:pages.size,links:[...edges.values()].reduce((n,s)=>n+s.size,0),languagePages:pairs.size,maxDepth:Math.max(...depth.values())};
}
