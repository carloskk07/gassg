import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src=fs.readFileSync(new URL('../js/admin.js',import.meta.url),'utf8');
new vm.Script(src,{filename:'js/admin.js'});
const begin=src.indexOf('// Browser-only, superadmin-accessible presentation of the order lifecycle.');
const end=src.indexOf('function adminControlTower(d){',begin);
assert.ok(begin>=0&&end>begin,'demo must stay within existing Admin Orders section');
const demo=src.slice(begin,end);
assert.doesNotMatch(demo,/adminInvoke\s*\(|\.rpc\s*\(|\bfetch\s*\(|localStorage|\.from\s*\(|create-order|merchant_action|complete-delivery/,
 'visual simulator must make ZERO actual order, payment or backend requests');
assert.match(src,/if\(adminOrdersWorkspaceTab==='support'\)return d=>adminSupportQueueView\(d.supportCases\|\|\[\]\)\+adminProblemReportsSection\(d\);\s*return d=>adminControlTower\(d\)\+\(adminOrderDemoAllowed\(\)\?/,
 'simulation must remain in the existing Orders workspace, never in Support');
assert.match(src,/adminOrderDemoForget\(\); \/\/ also purge the only in-tab synthetic order state/,
 'logout must erase synthetic state');
assert.match(demo,/sessionStorage\.setItem\(ADMIN_ORDER_DEMO_KEY/);
assert.match(demo,/sessionStorage\.removeItem\(ADMIN_ORDER_DEMO_KEY/);
const stored=new Map();
const sessionStorage={
 getItem:key=>stored.get(key)||null,
 setItem:(key,val)=>stored.set(key,String(val)),
 removeItem:key=>stored.delete(key)
};
const state={section:'orders',session:{user:{id:'11111111-1111-4111-8111-111111111111'}}};
let ready=true,role='superadmin',draws=0;
const input=new Map(),checked=new Map();
function create(){
 const ctx=vm.createContext({
  adminRuntime:state,adminReady:()=>ready,adminCurrentRole:()=>role,
  adminOrderStatusLabel:status=>({
   OFFERED_TO_MERCHANT:'AGUARDANDO PARCEIRO',PREPARING:'PREPARANDO',
   OUT_FOR_DELIVERY:'A CAMINHO',ARRIVING:'CHEGANDO',SETTLED:'CONCLUÍDO'
  })[status]||status,
  adminMoney:c=>'R$ '+(c/100).toFixed(2),
  esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),
  sessionStorage,
  document:{getElementById:id=>{
    if(id.startsWith('admin-order-demo-pin-'))return {value:input.get(id)||''};
    return {checked:checked.get(id)===true};
  }},
  Date,Number,JSON,render:()=>{draws++}
 });
 vm.runInContext(demo+';this.demo={create:adminOrderDemoCreate,advance:adminOrderDemoAdvance,'+
 'act:adminOrderDemoAction,role:adminOrderDemoSelectRole,clear:adminOrderDemoClear,'+
 'forget:adminOrderDemoForget,view:adminOrderDemoView};',ctx);
 return ctx.demo;
}
let lab=create();
assert.match(lab.view(),/Pedidos de teste — sem revendas reais/);
assert.match(lab.view(),/NÃO SÃO PEDIDOS REAIS/);
assert.doesNotMatch(lab.view(),/data-demo-only="true"/);
lab.create();
assert.equal((lab.view().match(/data-demo-only="true"/g)||[]).length,3);
assert.match(lab.view(),/Gás P13/);
assert.match(lab.view(),/Água 20 L/);
assert.match(lab.view(),/Carvão 4 kg/);
assert.match(lab.view(),/R\$ 115\.90/);
assert.match(lab.view(),/R\$ 119\.90/);
assert.match(lab.view(),/nenhuma revenda foi notificada/);
lab.advance('DEMO-001');
assert.match(lab.view(),/PREPARANDO/);
assert.ok(stored.has('tamao-admin-orders-demo-v2'),'the demo must persist in-tab');
lab=create(); // browser refresh: same sessionStorage, NEW script context
assert.match(lab.view(),/PREPARANDO/,'refresh must preserve the correct demo state');
lab.role('merchant');
assert.match(lab.view(),/Aceitar pedido/);
lab.act('DEMO-002','accept');
assert.match(lab.view(),/PREPARANDO/);
lab.act('DEMO-002','dispatch');
lab.act('DEMO-002','arriving');
assert.match(lab.view(),/PIN do cliente/);
lab.act('DEMO-002','complete'); // no PIN / no attestation
assert.match(lab.view(),/PIN fictício incorreto/);
input.set('admin-order-demo-pin-DEMO-002','0000');
checked.set('admin-order-demo-paid-DEMO-002',true);
lab.act('DEMO-002','complete');
assert.match(lab.view(),/PIN fictício incorreto/);
input.set('admin-order-demo-pin-DEMO-002','5937');
lab.act('DEMO-002','complete');
assert.match(lab.view(),/Demonstração concluída/);
const completedView=lab.view();
lab.act('DEMO-002','complete');
assert.equal(lab.view(),completedView,'settled demo may never settle twice');
lab.role('customer');
assert.match(lab.view(),/Cancelar pedido fictício/);
lab.act('DEMO-003','cancel');
assert.match(lab.view(),/Demonstração cancelada/);
lab.role('merchant');
lab.act('DEMO-003','accept'); // cannot accept a cancelled order
assert.match(lab.view(),/Demonstração cancelada/);
lab.role('customer');
lab.act('DEMO-001','dispatch'); // customer cannot dispatch
lab.role('admin');
lab.advance('DEMO-001');
for(let i=0;i<3;i++)lab.advance('DEMO-001');
assert.equal((lab.view().match(/Demonstração concluída/g)||[]).length,2);
lab=create();
assert.equal((lab.view().match(/data-demo-only="true"/g)||[]).length,3,
 'same fictitious orders survive another reload');
lab.role('customer');lab.role('merchant');
assert.doesNotMatch(lab.view(),/Código de entrega fictício \(só na visão Cliente\)/);
const storageSnapshot=stored.get('tamao-admin-orders-demo-v2');
const parsedSnapshot=JSON.parse(storageSnapshot);
assert.deepEqual(Object.keys(parsedSnapshot).sort(),
 ['v','actorId','expiresAt','viewRole','steps','cancelled'].sort(),
 'the only persisted fields are version, actor, expiry and generic demo progression');
assert.equal(parsedSnapshot.v,2);
assert.equal(parsedSnapshot.actorId,state.session.user.id);
assert.ok(Number.isFinite(parsedSnapshot.expiresAt)&&parsedSnapshot.expiresAt>Date.now(),
 'expiry is a timestamp, not a sensitive PIN or product price');
assert.ok(['admin','customer','merchant'].includes(parsedSnapshot.viewRole));
assert.deepEqual(parsedSnapshot.steps.map(x=>Number.isSafeInteger(x)&&x>=0&&x<=4),
 [true,true,true],'persist only bounded step indices');
assert.deepEqual(parsedSnapshot.cancelled.map(x=>typeof x==='boolean'),
 [true,true,true],'persist only cancellation flags');
// A PIN or catalog field is forbidden regardless of its digits: a timestamp
// may coincidentally contain a four-digit substring matching a synthetic PIN.
for(const forbiddenField of ['pin','product','quantity','amountCents','customer','payment','orders','items']){
 assert.equal(Object.hasOwn(parsedSnapshot,forbiddenField),false,
   'forbidden persisted demo data: '+forbiddenField);
}
state.session.user.id='22222222-2222-4222-8222-222222222222';
assert.doesNotMatch(lab.view(),/DEMO-002/,'new account must not inherit past account demo');
lab.create();
assert.match(lab.view(),/DEMO-002/,'new superadmin may create a separate local demo');
role='viewer';
assert.equal(lab.view(),'','non-superadmin cannot view demo');
lab.clear();
role='superadmin';
assert.match(lab.view(),/DEMO-002/,'unauthorized clearing cannot mutate saved state');
ready=false;
assert.equal(lab.view(),'','logged-out account cannot open demo');
ready=true;
state.section='finance';
assert.equal(lab.view(),'','demo is scoped to Admin Orders');
state.section='orders';
lab.clear();
assert.doesNotMatch(lab.view(),/DEMO-002/);
assert.equal(stored.has('tamao-admin-orders-demo-v2'),false);
lab.create();lab.forget();
assert.equal(stored.size,0,'signout must purge the in-tab synthetic store');
assert.ok(draws>8);
console.log('PASS: 3 shared synthetic orders, 3 perspectives, PIN+cash simulation, cancellations, in-tab reload, identity isolation and ZERO backend/PSP operations.');

const towerStart=src.indexOf('function adminControlTower(d){');
const towerEnd=src.indexOf('\nfunction adminBpsPct(',towerStart);
assert.ok(towerStart>=0&&towerEnd>towerStart);
let permitted=true;
const rendered=[];
const tower=vm.createContext({
 adminRoleCanSection:section=>section==='orders'&&permitted,
 adminOrderIsLate:o=>o.late===true,
 adminControlOrderCard:o=>{rendered.push(o.id);return '<article>'+o.id+'</article>'}
});
vm.runInContext(src.slice(towerStart,towerEnd)+'\nthis.tower=adminControlTower;',tower);
assert.match(tower.tower({}),/Consulta de pedidos indisponível/);
assert.match(tower.tower({controlOrders:[]}),/Nenhum pedido ativo nos registros carregados/);
const rows=[
 {id:'terminal',status:'DELIVERED'},
 {id:'regular',status:'PREPARING'},
 {id:'delivery',status:'OUT_FOR_DELIVERY'},
 {id:'risk-later',status:'AT_RISK',promised_by:'2026-12-01T12:00:00Z'},
 {id:'waiting',status:'OFFERED_TO_MERCHANT'},
 {id:'late',status:'PREPARING',late:true,promised_by:'2026-11-30T12:00:00Z'}
];
const snapshot=JSON.stringify(rows);
const html=tower.tower({controlOrders:rows});
assert.deepEqual(rendered,['late','risk-later','waiting','delivery','regular','terminal']);
assert.equal(JSON.stringify(rows),snapshot,'priority sorting must not mutate source');
assert.match(html,/<details id="admin-operations-recent"/);
assert.match(html,/não some os cartões/);
assert.ok(html.indexOf('Fila de pedidos ativos')<html.indexOf('Histórico recente'));
permitted=false;
assert.equal(tower.tower({controlOrders:rows}),'');
assert.match(src,/id="admin-operations-qa"/);
console.log('Admin Business: risk priority, missing data, role scope, actual orders first and historical disclosure passed.');
