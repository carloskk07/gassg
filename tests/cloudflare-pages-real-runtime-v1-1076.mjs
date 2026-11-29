import assert from 'node:assert/strict';

// Wrangler Pages DEV: real Cloudflare routes, no orders or database writes.
const origin='http://127.0.0.1:4187';
const tests=[
 {path:'/p/sem-cadastro-de-teste-1076/?ref=ABCDE1',marker:'ESPAÇO DO PARTICIPANTE',kind:'participant'},
 {path:'/p/revenda-da-rua-123456789abc/?ref=ABCDE1',marker:'ESPAÇO DO PARTICIPANTE',kind:'participant'},
 {path:'/agenda/profissional-inexistente-1076/?ref=ABCDE1',marker:'TAMÃO Agenda',kind:'agenda'},
 {path:'/agenda/barbearia-do-joao/',marker:'TAMÃO Agenda',kind:'agenda'}
];
for(const t of tests){
 const response=await fetch(origin+t.path,{
  redirect:'manual',headers:{Accept:'text/html','Cache-Control':'no-cache'},
  signal:AbortSignal.timeout(9000)
 });
 const body=(await response.text()).slice(0,120000);
 assert.equal(response.status,200,t.path+' must load without a 301/302 redirect');
 assert.ok((response.headers.get('content-type')||'').includes('text/html'),'Must return native HTML');
 assert.ok(body.includes(t.marker),'Wrong HTML shell for '+t.kind);
 assert.ok(!/Pediu\? Tá na mão|id="tamao-initial-splash"/i.test(body),
  'Native link cannot render root TAMÃO storefront: '+t.path);
 assert.match(response.headers.get('content-security-policy')||'',/frame-ancestors 'none'/,
  'Cloudflare Function security policy must survive HTML serving');
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 assert.equal(response.headers.get('x-frame-options'),'DENY');
 console.log('Native Pages Function OK '+t.path);
}
for(const t of [
 {path:'/p/',type:'text/html',marker:'id="page-title"'},
 {path:'/p/page.js',type:'javascript',marker:'participant_native_page_v1_1072'},
 {path:'/p/style.css',type:'text/css',marker:'.hero'},
 {path:'/agenda/exemplo/',type:'text/html',marker:'Barbearia'},
 {path:'/js/agenda.js',type:'javascript',marker:'agenda'},
 {path:'/',type:'text/html',marker:'TAMÃO'}
]){
 const response=await fetch(origin+t.path,{redirect:'manual',signal:AbortSignal.timeout(9000)});
 const body=(await response.text()).slice(0,300000);
 assert.equal(response.status,200,'Static asset or root changed: '+t.path);
 const contentType=response.headers.get('content-type')||'';
 assert.ok(contentType.includes(t.type),'Wrong static content type '+t.path+': '+contentType);
 assert.ok(body.includes(t.marker),'Wrong unchanged static asset at '+t.path);
 console.log('Static still works '+t.path);
}
// Exercise the actual Workers runtime against the official Edge using the
// existing production route adapter. The temporary fixture synthesizes only
// the official host for a random non-existent slug; no production data write.
const comparison=await fetch(origin+'/__studio_runtime_probe?compare=1',{redirect:'manual',signal:AbortSignal.timeout(25000)});
assert.equal(comparison.status,200);
const variants=await comparison.json();
console.log('STUDIO_WRANGLER_TRANSPORT_COMPARISON: '+JSON.stringify(variants));
assert.equal(variants[0].label,'minimal');
assert.equal(variants[0].canonicalMissing,true,'Minimal POST must work in the real runtime');
for(const label of ['manual','manual-signal']){
 const variant=variants.find(x=>x.label===label);
 assert.equal(variant?.canonicalMissing,true,label+' must return canonical 404');
 assert.equal(variant?.noStore,true,label+' must preserve no-store');
}
const studio=await fetch(origin+'/__studio_runtime_probe',{redirect:'manual',signal:AbortSignal.timeout(15000)});
console.log('STUDIO_WRANGLER_PROBE: status='+studio.status+' diagnostic='+(studio.headers.get('x-tamao-studio-diagnostic')||'none'));
assert.equal(studio.status,404,'Real Workers transport must receive canonical missing response');
assert.match(studio.headers.get('cache-control')||'',/no-store/);
assert.match(studio.headers.get('x-robots-tag')||'',/noindex/);
assert.match(await studio.text(),/Página indisponível/);
console.log('STUDIO_WRANGLER_UPSTREAM_OK: actual legacy Pages runtime, official Edge, canonical 404');
console.log('V1.1076 Wrangler PASS — permanent participant and Agenda pages preserve path/ref without redirects; assets and root unaffected.');
