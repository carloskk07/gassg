import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

// Preserve execution order and error isolation of the five deferred classic scripts.
// The old paths still work for cached HTML. Only the catalog requests this bundle.
export function writeCatalogBundle(dir){
 const files=['catalog','personal','journey-progress','catalog-share','mission-search'];
 const code=files.map(name=>{
  const source=fs.readFileSync(path.join(dir,name+'.js'),'utf8').trim();
  if(!source.startsWith("(()=>{'use strict';")||!source.endsWith('})();'))throw Error('Unexpected catalog module '+name);
  return 'try{\n'+source+'\n}catch(error){if(typeof reportError==="function")reportError(error);else console.error(error);}';
 }).join('\n')+'\n';
 const filename='catalog-'+createHash('sha256').update(code).digest('hex')+'.js';
 fs.writeFileSync(path.join(dir,filename),code,'utf8');
 return filename;
}

// These archived HTML templates embed several independent tools in each runtime.
// Cut only at known module or declaration boundaries. Stop on template drift.
function cut(source,first,after,replacement=''){
 const start=source.indexOf(first),end=source.indexOf(after);
 if(start<0||end<=start||start!==source.lastIndexOf(first)||end!==source.lastIndexOf(after)){
  throw Error('Studio runtime boundary changed near '+first.slice(0,40));
 }
 return source.slice(0,start)+replacement+source.slice(end);
}
const basic=new Set(['whatsapp','words','percent']);
const organizers=new Set(['password','text','list','shopping','tasks','study']);
const calculators=new Set(['unit','discount','margin','price','fuel','energy','gas','kmcost','materials','barbecue']);
export function specializeRuntime(source,init){
 const kind=init.match(/const setup = \{"tool":"([a-zA-Z]+)"/)?.[1];
 if(!kind)throw Error('Missing Studio tool initializer');
 if(basic.has(kind))return source;
 if(source.includes('window.TAMAO_COLLECTION_UTILITIES =')){
  const registry='  window.TAMAO_COLLECTION_UTILITIES = Object.freeze({';
  if(calculators.has(kind)){
   source=cut(source,'  function password(target) {','  function discount(target) {');
   source=cut(source,'  const organizerSpecs = ',registry);
   source=cut(source,registry,'    fuel:target=>planningTool(',registry+'unit,discount,margin,price,\n');
  }else if(organizers.has(kind)){
   source=cut(source,'  const decimalInput = ','  function password(target) {');
   source=cut(source,'  function discount(target) {','  const organizerSpecs = ');
   source=cut(source,registry,'    shopping:target=>organizer(',registry+'password,text,list,\n');
   source=cut(source,'    fuel:target=>planningTool(','  });\n})();\n\n(() => {');
  }else throw Error('Unknown Studio utility '+kind);
 }
 // Documents, converters, images and planners use collection renderers, never the
 // embedded WhatsApp, word-count or percentage forms in the final dispatcher.
 const moduleStart="(() => {\n  'use strict';\n\n  function node(tag, className = '', content = '') {";
 const registry='  window.TAMAO_TOOL_WORKSPACE = Object.freeze({';
 if(!source.includes("const tools = new Map([['whatsapp',whatsAppTool],['words',wordTool],['percent',percentTool]]);")){
  throw Error('Unknown Studio renderer registry '+kind);
 }
 source=cut(source,moduleStart,registry,"(() => {\n  'use strict';\n");
 return cut(source,'const render = tools.get(kind) ?? ','[window.TAMAO_COLLECTION_UTILITIES,window.TAMAO_COLLECTION_IMAGES','const render = ');
}

// Only selectors rooted in a known unused component can be discarded. Keep a
// complete mixed rule if any branch may still apply, including print and mobile.
const retired=new Set((
 'header header-inner brand hero hero-label hero-main hero-actions hero-link quick quick-top quick-tools quick-tool '+
 'metrics catalog section-heading search search-icon catalog-layout families family-button toolbar segments sort mobile-family '+
 'results-count grid product product-top art status details more empty footer footer-inner dialog-content dialog-close dialog-head dialog-family '+
 'ts-hero ts-search ts-shortcuts ts-categories ts-group ts-card ts-card-top ts-empty-search ts-mission ts-missions ts-journey ts-journeys'
).split(' '));
export function compactToolStyles(html){
 const used=new Set([...html.matchAll(/\bclass="([^"]+)"/g)].flatMap(m=>m[1].split(/\s+/)));
 return html.replace(/<style>([\s\S]*?)<\/style>/g,(_,style)=>{
  const css=style.replace(/([^{}]+)\{([^{}]*)\}/g,(rule,selectors)=>{
   const unused=selectors.split(',').every(part=>{
    const name=part.trim().match(/^\.([a-z][a-z0-9_-]*)\b/i)?.[1];
    return name&&retired.has(name)&&!used.has(name);
   });
   return unused?'':rule;
  }).replace(/@media\s*\([^{}]*\)\s*\{\s*\}/g,'');
  return '<style>'+css+'</style>';
 });
}
