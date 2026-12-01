import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=(path)=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const admin=read('js/admin.js');
const css=read('css/components.css');

const count=(hay,needle)=>hay.split(needle).length-1;

assert.equal(count(admin,'function adminPage()'),1,'adminPage precisa existir uma única vez');
assert.equal(count(admin,'function adminAttentionCenter(d)'),1,'attention center precisa existir uma única vez');
assert.equal(count(admin,'function adminFinanceOverview(d)'),1,'finance overview precisa existir uma única vez');

assert.ok(admin.includes('function adminSectionMeta(')
  &&admin.includes("overview:{kicker:'CENTRAL DE COMANDO'")
  &&admin.includes("finance:{kicker:'CONTROLADORIA'"),
  'cada aba precisa possuir título e descrição operacional próprios');

assert.ok(admin.includes('function adminOperationalStrip(d)')
  &&admin.includes('OPERAÇÃO')
  &&admin.includes('Prontidão')
  &&admin.includes('Última atualização'),
  'cabeçalho precisa expor modo, prontidão e frescor antes de detalhes');

assert.ok(admin.includes('function adminRelativeTime(')
  &&admin.includes('adminRelativeTime(adminRuntime.lastSyncAt)'),
  'painel precisa mostrar frescor relativo dos dados');

assert.ok(admin.includes('function adminNavIcon(id)')
  &&admin.includes('<svg viewBox="0 0 24 24"')
  &&admin.includes('adminNavIcon(id)'),
  'navegação precisa usar iconografia SVG consistente');

assert.ok(admin.includes("document.addEventListener('keydown'")
  &&admin.includes('event.ctrlKey||event.metaKey')
  &&admin.includes("String(event.key).toLowerCase()==='k'")
  &&admin.includes('adminFocusSearch()'),
  'Ctrl/Cmd+K precisa focar a busca global');

assert.ok(admin.includes('<kbd class="admin-search-shortcut">Ctrl K</kbd>')
  &&admin.includes('Buscar pedido, telefone, CNPJ, revenda ou cliente'),
  'busca precisa se comportar visualmente como command palette');

assert.ok(admin.includes('admin-exec-grid')
  &&admin.includes('Taxas TAMÃO geradas · 30 dias')
  &&admin.includes('Pedidos ativos')
  &&admin.includes('Revendas ativas')
  &&admin.includes("label:'Financeiro'")
  &&admin.includes("label:'Incidentes'"),
  'visão geral precisa privilegiar KPIs executivos e risco atual');

const adminPage=admin.slice(admin.indexOf('function adminPage()'),admin.indexOf('function adminFilterRegistry'));
const execIndex=adminPage.indexOf('admin-exec-grid');
const attentionIndex=adminPage.indexOf('adminAttentionCenter(d)');
assert.ok(execIndex>=0&&attentionIndex>=0&&attentionIndex<execIndex,
  'Decisões prioritárias devem aparecer antes dos KPIs de apoio');

assert.ok(admin.includes('Decisões prioritárias')
  &&admin.includes('admin-severity-summary')
  &&admin.includes('admin-attention-rank'),
  'Atenção Agora precisa ser uma fila de decisão com severidade e prioridade');

assert.ok(adminPage.includes('adminFinanceOverview(d)')
  &&admin.includes('POSIÇÃO FINANCEIRA')
  &&admin.includes('D+1 em aberto')
  &&admin.includes('Crédito pré-pago')
  &&admin.includes('Refunds em revisão'),
  'Financeiro precisa abrir com visão executiva antes da implementação detalhada');

assert.ok(admin.includes('admin-psp-status-grid')
  &&admin.includes('Validação transacional')
  &&admin.includes('API Mercado Pago'),
  'PSP deve mostrar configuração, API e validação transacional em um grid legível');

assert.ok(admin.includes('tamao-admin-provider-health-v1')
  &&admin.includes('ADMIN_PROVIDER_HEALTH_CACHE_MS=10*60*1000')
  &&admin.includes('adminEnsureProviderHealth()')
  &&admin.includes("queueMicrotask(()=>adminEnsureProviderHealth().catch(()=>{}))"),
  'saúde do PSP precisa sobreviver a reload curto e ser renovada sem polling externo agressivo');

assert.ok(admin.includes("adminCheckBillingProviderHealth({silent=false,force=true}={})")
  &&admin.includes("adminCheckBillingProviderHealth({silent:true,force:false})"),
  'health-check manual deve continuar explícito enquanto o refresh automático permanece silencioso');

assert.ok(admin.includes("sessionStorage.removeItem('tamao-admin-provider-health-v1')")
  &&admin.includes('adminProviderHealthFresh()'),
  'cache sanitizado do PSP precisa expirar e ser removido no logout');

assert.ok(admin.includes('<details class="admin-tech-details">')
  &&admin.includes('Detalhes técnicos da integração')
  &&admin.includes('Webhook Mercado Pago único (Order):')
  &&admin.includes('Pix de cobrança TAMÃO → revenda:'),
  'contratos e endpoints precisam permanecer disponíveis, porém recolhidos');

assert.ok(admin.includes("adminMenuButton('overview','Central de comando'") &&
  admin.includes("adminBusinessNavGroupView('operations','Operações'") &&
  admin.includes("adminBusinessNavGroupView('people','Pessoas e empresas'") &&
  admin.includes("adminMenuButton('finance','Financeiro'") &&
  admin.includes("adminBusinessNavGroupView('growth','Crescimento'") &&
  admin.includes("adminBusinessNavGroupView('products','Produtos e serviços'") &&
  admin.includes("adminBusinessNavGroupView('settings','Configurações'") &&
  admin.includes('adminBusinessNavToggle') &&
  admin.includes('admin-sidebar-foot'),
  'menu deve priorizar tarefas, preservar controles avançados e mostrar contexto da sessão');

assert.ok(css.includes('/* TAMÃO V1.134 — Admin Command Center */')
  &&css.includes('body:has(.admin-page) .shell')
  &&css.includes('.admin-ops-strip')
  &&css.includes('.admin-exec-grid')
  &&css.includes('.admin-command-card'),
  'CSS V1.134 precisa conter a linguagem visual do command center');

assert.ok(css.includes('.admin-nav-icon svg')
  &&css.includes('.admin-sidebar-brand')
  &&css.includes('.admin-sidebar-mode'),
  'sidebar premium precisa preservar ícones, marca e modo operacional');

assert.ok(css.includes('.admin-search-shortcut')
  &&css.includes('.admin-search-results')
  &&css.includes('position:absolute'),
  'resultados da busca precisam funcionar como camada compacta');

assert.ok(css.includes('.admin-psp-status-grid')
  &&css.includes('.admin-tech-details')
  &&css.includes('.admin-state-dot.ok'),
  'PSP precisa diferenciar estado e disclosure técnico visualmente');

assert.ok(css.includes('@media(max-width:820px)')
  &&css.includes('@media(max-width:560px)')
  &&css.includes('.admin-exec-grid.finance'),
  'command center precisa continuar responsivo');

console.log('Admin Command Center V1.134 passou: hierarquia, navegação, KPIs, busca, PSP e responsividade protegidos.');


// Mode and commercial authorization are independent; missing mode is never inferred.
const stripStart=admin.indexOf('function adminOperationalStrip(d){');
const stripEnd=admin.indexOf('function adminExecutiveKpi(',stripStart);
const modeStart=admin.indexOf('function adminOperationModeLabel(mode){');
const modeEnd=admin.indexOf('function adminReadinessStateLabel(',modeStart);
assert.ok(stripStart>=0&&stripEnd>stripStart&&modeStart>=0&&modeEnd>modeStart);
const stripCtx=vm.createContext({
 adminRuntime:{lastSyncAt:'verified',providerHealth:{}},
 adminBillingE2EState:()=>({validated:false}),adminBillingProviderName:()=> 'Mercado Pago',
 adminDataSyncState:()=>({fresh:true,label:'agora'}),esc:s=>String(s)
});
vm.runInContext(admin.slice(modeStart,modeEnd)+admin.slice(stripStart,stripEnd)+'\nthis.view=adminOperationalStrip;',stripCtx);
const state=(mode,enabled,blockers=[])=>({launchReadiness:{operationMode:mode,commerceEnabled:enabled,securityBlockers:blockers,unresolvedWarnings:[]},incidents:[]});
assert.match(stripCtx.view(state('LIVE',false)),/MODO GLOBAL: PLATAFORMA ATIVA/);
assert.match(stripCtx.view(state('LIVE',false)),/PEDIDOS NÃO HABILITADOS/);
assert.match(stripCtx.view(state('PRELAUNCH',false)),/MODO GLOBAL: CONFIGURAÇÃO/);
assert.match(stripCtx.view(state('PRELAUNCH',false)),/PEDIDOS NÃO HABILITADOS/);
assert.match(stripCtx.view(state('PAUSED',true)),/MODO GLOBAL: OPERAÇÃO PAUSADA/);
assert.match(stripCtx.view(state('PAUSED',true)),/CHAVE COMERCIAL HABILITADA/);
assert.match(stripCtx.view(state('PAUSED',true)),/admin-ops-strip warning/);
assert.match(stripCtx.view(state(undefined,true)),/MODO GLOBAL NÃO VERIFICADO/);
assert.doesNotMatch(stripCtx.view(state(undefined,true)),/PLATAFORMA ATIVA/);
assert.match(stripCtx.view(state('bogus',undefined)),/COMÉRCIO NÃO VERIFICADO/);
assert.match(stripCtx.view(state('LIVE',true)),/admin-ops-strip good/);
assert.match(stripCtx.view(state('LIVE',true,['blocked'])),/admin-ops-strip danger/);


// The compact surface is restricted to wide fine-pointer desktop layouts.
const compact=css.slice(css.indexOf('/* Admin Business #1335 — compact desktop command surface.'));
assert.ok(compact.startsWith('/* Admin Business #1335'));
assert.match(compact,/@media\(min-width:1100px\) and \(pointer:fine\)/);
for(const selector of ['.admin-page-header','.admin-ops-strip','.admin-global-search','.admin-workspace-tools','.admin-sidebar.admin-business-nav'])
 assert.ok(compact.includes(selector),'Missing compact surface control '+selector);
assert.doesNotMatch(compact,/display\s*:\s*none|visibility\s*:\s*hidden|overflow\s*:\s*hidden|text-overflow\s*:\s*ellipsis/,'Compact layout must not suppress critical information');
assert.match(compact,/overflow-wrap:anywhere/);
assert.match(compact,/minmax\(210px,1\.25fr\)/);
assert.match(compact,/body:has\(\.admin-page\) \.topbar-inner/);
console.log('Compact Admin desktop contract: scoped density, readable status, preserved controls and responsive boundaries.');
