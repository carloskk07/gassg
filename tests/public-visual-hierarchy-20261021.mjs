import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const core=read('js/core.js'),discovery=read('js/discovery.js');
const premium=read('css/marketing-premium.css'),styles=read('css/discovery.css');
for(const source of [core,discovery])new vm.Script(source);
assert.match(core,/tamao-public-header/);
assert.match(core,/tamao-public-nav/);
assert.match(core,/tamao-nav-more-panel/);
assert.match(core,/tamao-public-header-groups/);
assert.doesNotMatch(core,/Montar cesta/);
assert.match(core,/Comprar <span aria-hidden/);
assert.match(core,/Moto e carro/);
assert.match(core,/\['merchants','Para revendas'\]/);
assert.match(premium,/\.tamao-public-nav\.tamao-public-nav|\.tamao-public-header \.desktop-nav\.tamao-public-nav/);
assert.match(premium,/@media\(min-width:760px\) and \(max-width:1099px\)/);
assert.match(premium,/\.tamao-nav-more-panel>button/);
assert.match(read('css/public-ux.css'),/\.tamao-nav-more-panel>button\[aria-current="page"\]/);
assert.match(premium,/@media\(max-width:759px\)/);
// Exercise the visible hierarchy. Checking old variable names missed a hidden
// lodging action and a professional signup link that discarded its service.
let current='professionals';
const view={
 route:()=>current,shell:body=>body,esc:value=>String(value??''),
 location:{origin:'https://tamao.com.br',search:''},URLSearchParams,
 BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
};
vm.runInNewContext(discovery,view,{filename:'js/discovery.js'});
const professional=view.discoveryState(current);
professional.status='ready';
const initial=view.discoveryPage();
assert.match(initial,/<h1>Encontre profissionais<\/h1>/);
assert.match(initial,/href="\/#advertise">Anunciar no TAMÃO/);
assert.equal((initial.match(/#advertise"/g)||[]).length,1);
assert.match(initial,/Nenhum anúncio por enquanto/);
assert.doesNotMatch(initial,/class="discovery-tools"/);
assert.match(initial,/class="discovery-search pros-form"/);
assert(initial.indexOf('class="discovery-search pros-form"')<initial.indexOf('class="discovery-results"'));
assert(initial.indexOf('class="discovery-results"')<initial.indexOf('class="pros-agenda"'));
professional.service='fretes';professional.occupation='Frete';
const freight=view.discoveryPage();
assert.match(freight,/<h1>Pedir um frete<\/h1>/);
assert.match(freight,/href="\/\?anunciar=fretes#advertise">Quero anunciar meu serviço/);
assert.match(freight,/<details class="pros-choices" id="pros-choices">/);
professional.items=[{id:'1',vertical:current,title:'Frete A',occupation:'Frete'}];
assert.doesNotMatch(view.discoveryPage(),/class="discovery-tools"/);
professional.items.push({id:'2',vertical:current,title:'Frete B',occupation:'Frete'});
const multiple=view.discoveryPage();
assert.match(multiple,/<details id="pros-tools-menu"><summary>Ordenar e ver salvos<\/summary><div class="discovery-tools"/);
assert.match(multiple,/Exibindo 2 anúncios publicados/);
current='rides';
view.discoveryState(current).status='ready';
const rides=view.discoveryPage();
assert.match(rides,/Oferecer uma carona/);
assert.match(rides,/Ainda não há anúncios publicados para esta busca/);
current='stays';
const paused=view.discoveryPage();
assert.match(paused,/Hospedagens temporariamente indisponíveis/);
assert.doesNotMatch(paused,/Anunciar hospedagem|#advertise|class="discovery-search/);
assert.match(styles,/@media\(max-width:600px\)/);
assert.match(styles,/\.pros-advertise[^{}]*:focus-visible/);
assert.doesNotMatch(core,/: '<button onclick="go\(\\'home\\'\)">Início<\/button><button onclick="tamaoOpenAvailability\(\)">Consultar/);
console.log('PASS: public menu, professional search and signup, results, carpool, suspended lodging and responsive controls');
