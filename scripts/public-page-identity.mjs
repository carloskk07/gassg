// Read only the initial HTML response, without executing templates or user code.
// The same checks run against the generated directory and the HTTPS responses.
import assert from 'node:assert/strict';
const visible=html=>html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
const normalize=s=>s.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('pt-BR');
export function publicPageIdentity(html,url){
 const page=visible(html);
 const head=page.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1]||'';
 const lang=new URL(url).pathname.startsWith('/ar/')?'es-AR':'pt-BR';
 assert.equal(page.match(/<html\b[^>]*\slang="([^"]+)"/i)?.[1],lang,'SEO_LANGUAGE '+url);
 function one(source,re,key){
  const matches=[...source.matchAll(re)];
  assert.ok(matches.length===1&&matches[0][1].trim(),'SEO_FIELD '+key+' '+url);
  return matches[0][1].trim();
 }
 const title=one(head,/<title>([^<]*)<\/title>/gi,'title');
 const description=one(head,/<meta\s+name="description"\s+content="([^"]*)"/gi,'description');
 const heading=one(page,/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi,'heading').replace(/<[^>]+>/g,'').trim();
 assert.ok(heading,'SEO_EMPTY_H1 '+url);
 const metadata=new Map();
 for(const [,key,value] of head.matchAll(/<meta\s+(?:property|name)="((?:og|twitter):[^"]+)"\s+content="([^"]*)"/gi)){
  assert.ok(!metadata.has(key),'SEO_DUPLICATE_META '+key+' '+url);
  metadata.set(key,value);
 }
 for(const [name,expected] of Object.entries({'og:url':url,'og:title':title,'og:locale':lang.replace('-','_'),'twitter:title':title})){
  assert.equal(metadata.get(name),expected,'SEO_META_MISMATCH '+name+' '+url);
 }
 for(const key of ['og:description','twitter:description']){
  assert.ok(metadata.get(key)?.trim(),'SEO_EMPTY_META '+key+' '+url);
  if(!url.endsWith('/agenda/'))assert.equal(metadata.get(key),description,'SEO_DESCRIPTION_MISMATCH '+key+' '+url);
 }
 return {title,description,heading};
}
export function checkDistinctPages(entries){
 for(const key of ['title','description','heading']){
  const seen=new Map();
  for(const [url,meta] of entries){
   const value=normalize(meta[key]);
   assert.ok(!seen.has(value),'SEO_DUPLICATE_'+key+' '+url+' '+seen.get(value));
   seen.set(value,url);
  }
 }
}
