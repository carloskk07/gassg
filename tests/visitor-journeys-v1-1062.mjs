import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=read('index.html'),customer=read('js/customer.js');
const template=page.match(/<template id="tamao-home-journeys-template">([\s\S]*?)<\/template>/);
assert.ok(template,'O painel de caminhos diretos deve existir no HTML público');
const html=template[1];
assert.match(html,/aria-labelledby="tamao-quick-paths-title"/);
assert.match(html,/<h2 id="tamao-quick-paths-title">Serviços e atalhos<\/h2>/);
for(const [link,label] of [
  ['href="/agenda/"','Agendar horário'],
  ['href="#professionals"','Encontrar profissionais'],
  ['href="#club"','Ver meus benefícios'],
  ['href="#merchants"','Tenho uma empresa'],
  ['href="#earn"','Quero indicar'],
  ['href="/ferramentas/"','TAMÃO Studio'],
  ['href="#advertise"','Anunciar']
]){
  assert.ok(html.includes(link),link+' ausente');
  assert.ok(html.includes(label),label+' ausente');
}
assert.match(html,/onclick="homeDiscoverFocus\(\)"/);
assert.equal((html.match(/class="tamao-quick-path(?: tamao-quick-path-primary)?"/g)||[]).length,6,
  'Seis caminhos diretos e compactos, incluindo Studio e Rede');
const icons=[...html.matchAll(/<span class="tamao-quick-path-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" focusable="false">([\s\S]*?)<\/svg><\/span>/g)];
assert.equal(icons.length,6,'Six inline icons, no emoji or external font dependency');
assert.equal(new Set(icons.map(m=>m[1])).size,6,'Each journey has its own silhouette');
assert.ok(icons.every(m=>/<path /.test(m[1])));
assert.match(page,/\.tamao-quick-path-icon svg\{width:22px;height:22px/);
assert.match(page,/\.tamao-quick-path strong\{font-size:14px\}\.tamao-quick-path small\{font-size:12px\}/);
assert.doesNotMatch(html,/admin\.tamao\.com\.br|https:\/\/.*github\.io|simula[cç][aã]o|pagamento garantido/i);
const live=customer.slice(customer.indexOf('if(!testDemo&&!internalPilot)return shell('),
  customer.indexOf('const heroVisualCodes=',customer.indexOf('if(!testDemo&&!internalPilot)return shell(')));
assert.equal((live.match(/tamao-home-journeys-template/g)||[]).length,1,
  'Somente um painel de caminhos, na página inicial oficial');
assert.ok(live.indexOf('regionalPriceSection')<live.indexOf('tamao-home-journeys-template'),
  'Oferta e disponibilidade confirmadas devem continuar antes dos atalhos');
assert.ok(live.indexOf('home-discover-grid')<live.indexOf('tamao-home-journeys-template'),
  'Produtos devem ficar primeiro, inclusive em telas de 320px');
for(const name of ['.tamao-quick-paths-grid','.tamao-quick-path:focus-visible',
  '@media(max-width:900px)','@media(max-width:520px)','@media(prefers-reduced-motion:reduce)']){
  assert.ok(page.includes(name),'Layout responsivo e acessível: '+name);
}
const benefits=page.match(/<template id="tamao-home-benefits-template">([\s\S]*?)<\/template>/)?.[1]||'';
assert.match(benefits,/<details class="tamao-benefits-expand"><summary>/);
assert.match(benefits,/<details class="tamao-benefits-expand">[\s\S]*?<div class="tamao-benefits-grid">/);
assert.match(page,/if\(details\)details\.open=true/);
assert.ok(html.includes('href="/ferramentas/"'));
assert.ok(html.includes("Ferramentas gratuitas para criar e trabalhar"));
assert.doesNotMatch(html,/href="#studio"/);
const shortcuts=html.match(/<div class="tamao-home-shortcuts">([\s\S]*?)<\/div>/)?.[1]||'';
for(const [href,label] of [
  ['/ferramentas/gerar-qr-code/','QR Code'],
  ['/ferramentas/unir-pdfs/','Unir PDFs'],
  ['/ferramentas/gerar-orcamento/','Criar orçamento'],
  ['/ferramentas/#ts-tool-search','Buscar ferramenta'],
  ['/ferramentas/#premium','Extras e kits'],
  ['/ferramentas/#ts-personal','Favoritos e recentes'],
  ['/ferramentas/#ts-gestao','Ferramentas de gestão'],
  ['#mobility','Moto e carro'],
  ['#rides','Caronas']
]){
  assert.ok(shortcuts.includes('href="'+href+'"'),href);
  assert.ok(shortcuts.includes(label),label);
}
assert.ok(!shortcuts.includes('/ferramentas/criar-post/'),'atalho suspenso não deve reaparecer');
assert.equal((shortcuts.match(/<nav /g)||[]).length,3);
assert.match(shortcuts,/<span>Seu Studio:<\/span>/);
assert.doesNotMatch(shortcuts,/<form|<input|\?pacote=|href="#studio"/i);
assert.match(shortcuts,/class="tamao-home-shortcut-search" href="\/ferramentas\/#ts-tool-search"/);
assert.match(page,/\.tamao-home-shortcut-row a\{[^}]*min-height:44px/);
assert.match(page,/\.tamao-home-shortcut-row a:focus-visible/);
const core=read('js/core.js');
assert.match(core,/\['mobility','Moto e carro'\]/);
assert.match(core,/\['rides','Caronas'\]/);
const access=page.match(/<template id="tamao-participant-access-template">([\s\S]*?)<\/template>/)?.[1]||'';
assert.match(access,/href="#tracking"/);
assert.match(access,/Meus pedidos/);
assert.doesNotMatch(access,/admin\.tamao\.com\.br|Superadmin|Administraç/i);
console.log('V1.1062 PASS: rotas oficiais, compra em primeiro lugar, Studio, Rede, benefícios recolhíveis, foco e mobile.');
