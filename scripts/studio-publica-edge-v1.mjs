// Build a self-contained Supabase deployment payload. Never read environment
// variables, call the network, or publish anything from this command.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const name=process.argv[2];
assert.ok(['studio-publica','studio-publica-recovery'].includes(name));
const root=new URL('../',import.meta.url);
const source='supabase/functions/'+name+'/index.ts';
const external=new Set(['jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts',
 'npm:@supabase/supabase-js@2.117.2','npm:jpeg-js@0.4.4']);
const files=[],sources=new Map();
function collect(rel){
 const basename=path.posix.basename(rel);
 if(sources.has(basename)){
  assert.equal(sources.get(basename),rel,'duplicate module name');
  return './'+basename;
 }
 assert.ok(rel===source||/^(?:supabase\/functions\/_shared|scripts)\/[\w.-]+\.m?js$/.test(rel),rel);
 sources.set(basename,rel);
 const raw=fs.readFileSync(new URL(rel,root),'utf8');
 assert.doesNotMatch(raw,/\b(?:import|require)\s*\(/,'dynamic dependency');
 const content=raw.replace(/^((?:import|export)\s+(?:[^;'"]*?\s+from\s+)?)(['"])([^'"]+)\2/gm,
  (all,head,quote,spec)=>{
   if(external.has(spec))return all;
   assert.match(spec,/^\.{1,2}\//);
   return head+quote+collect(path.posix.join(path.posix.dirname(rel),spec))+quote;
  });
 assert.doesNotMatch(content,/['"]\.\.\//,'unresolved parent dependency');
 files.push({name:basename,content});
 return './'+basename;
}
collect(source);
files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
assert.ok(files.some(f=>f.name==='domain.js'));
if(process.argv[3]==='--sources')process.stdout.write(JSON.stringify([...sources.values()].sort())+'\n');
else {
 assert.equal(process.argv.length,3);
 // The API verifies Auth.getUser or a public key. Cron consumes one-use tickets.
 process.stdout.write(JSON.stringify({name,entrypoint_path:'index.ts',verify_jwt:false,files})+'\n');
}
