import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=read('js/admin.js');
const css=read('css/components.css');
const audit=read('.github/workflows/audit.yml');
new vm.Script(js,{filename:'admin.js'});
const core=read('js/core.js');
assert.match(core,/<main id="tamao-main" class="shell" tabindex="-1">\$\{content\}<\/main>/,'shell owns the main landmark');
assert.doesNotMatch(js,/<main\b[^>]*class="admin-main"/,'admin must not nest a second main landmark');
assert.match(js,/<section class="admin-main" aria-labelledby="admin-current-section-title">[\s\S]*?<\/section>\s*<\/div>\s*\$\{adminDetailView\(\)\}/,'admin workspace is a labelled content region');
assert.match(js,/<h1 tabindex="-1" id="admin-current-section-title">/,'workspace label resolves to the current title');


const begin=js.indexOf('function adminLaunchWorklistModel(');
const end=js.indexOf('\nfunction adminReleaseHub(',begin);
assert.ok(begin>=0&&end>begin,'worklist functions must exist');
const src=js.slice(begin,end);

let role='superadmin';
const ctx=vm.createContext({
 adminCurrentRole:()=>role,
 adminRoleCanSection:section=>role==='superadmin'||(role==='operations'&&section!=='finance')||section==='enablement',
 adminOperationModeLabel:mode=>({PRELAUNCH:'CONFIGURAÇÃO',PILOT:'OPERAÇÃO ATIVA',LIVE:'OPERAÇÃO NORMAL',PAUSED:'PAUSADA'})[mode]||mode,
 esc:value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
 String,Number,Array
});
const blockerStart=js.indexOf('function adminSecurityBlockerLabel(');
const blockerEnd=js.indexOf('function adminLaunchControl(',blockerStart);
assert.ok(blockerStart>=0&&blockerEnd>blockerStart);
vm.runInContext(js.slice(blockerStart,blockerEnd)+src+'\nthis.model=adminLaunchWorklistModel;this.view=adminLaunchWorklist;',ctx);

const empty=ctx.model(null);
assert.equal(empty.completed,0);
assert.equal(empty.next.key,'real_supply_required');
assert.equal(empty.readyForAdminReview,false);
assert.equal(empty.serverVerified,false);
assert.equal(empty.unknown,4);
assert.ok(empty.checks.every(step=>step.ready===null));
assert.equal(ctx.view({}).includes('Sem dados completos de prontidão'),true);

const waiting={
 operationMode:'PRELAUNCH',commerceEnabled:false,
 supply:{availableNow:false,realSupplyConfigured:false},
 configuredMerchantCount:0,ownerReadyMerchantCount:0,
 paymentReadyMerchantCount:0,offerReadyMerchantCount:0,
 canActivateOperation:false,readyToEnable:false,
 portalsFresh:true,adminPortalOk:true,customerPortalOk:true,merchantPortalOk:true,
 portalsSourceSha:'0123456789abcdef0123456789abcdef01234567',securityBlockers:[],portalsVerifiedAt:'2026-10-15T20:03:07Z'
};
const result=ctx.model(waiting);
assert.equal(result.completed,0);
assert.equal(result.serverVerified,true);
assert.equal(result.portalsVerified,true);
assert.equal(result.readyForAdminReview,false);
const view=ctx.view({launchReadiness:waiting});
assert.match(view,/0 de 4 requisitos comprovados/);
const pendingMerchantView=ctx.view({launchReadiness:waiting,merchants:[{status:'pending'}]});
assert.match(pendingMerchantView,/Já existe revenda cadastrada em análise/);
assert.match(pendingMerchantView,/antes de cadastrar outra/);
assert.match(pendingMerchantView,/adminOpenTask\('partners-verification'\)/);
assert.match(pendingMerchantView,/onclick="adminOpenTask\('partners-verification'\)">Resolver próxima etapa/);
assert.doesNotMatch(pendingMerchantView,/onclick="adminSetSection\('partners'\)"/);
assert.match(pendingMerchantView,/Confira o vínculo existente/);
assert.match(pendingMerchantView,/Confira os meios já cadastrados/);
assert.match(pendingMerchantView,/Não homologa Pix, cobranças, cupons, cashback, comissões, repasses ou estornos/);
assert.doesNotMatch(pendingMerchantView,/Cadastre uma revenda, valide seus produtos/);
assert.doesNotMatch(pendingMerchantView,/onclick="adminSetOperationMode/);
assert.equal(ctx.model(waiting,[{status:'pending'}]).completed,0,
  'pending merchant must not mark any commercial requirement as approved');
// Keep configured records separate from global launch authorization.
const onePending={id:'merchant-one',status:'pending',readiness:{
 merchantId:'merchant-one',merchantStatus:'pending',ownerReady:true,paymentReady:true,
 catalogConfigured:true,complianceReady:false,inventoryPriceReady:false,deliveryReady:false,
 merchantActive:false,online:false,heartbeatFresh:false
}};
const withEvidence=ctx.view({launchReadiness:waiting,merchants:[onePending]});
assert.match(withEvidence,/Revenda em análise: o que já está cadastrado/);
assert.match(withEvidence,/Comprovado nesta consulta.*Responsável vinculado.*Forma de pagamento cadastrada.*Catálogo com preço cadastrado/);
assert.match(withEvidence,/Ainda pendente.*Regularidade vigente.*Preço e estoque atualizados.*Entrega confirmada/);
assert.match(withEvidence,/0 de 4 requisitos comprovados/);
assert.match(withEvidence,/não representam uma oferta habilitada/);
assert.equal(ctx.model(waiting,[onePending]).completed,0);
assert.equal(ctx.model(waiting,[onePending]).readyForAdminReview,false);
const unknown={...onePending,readiness:{...onePending.readiness,ownerReady:undefined,paymentReady:'true'}};
assert.match(ctx.view({launchReadiness:waiting,merchants:[unknown]}),/Sem confirmação do servidor.*Responsável vinculado.*Forma de pagamento cadastrada/);
for(const merchants of [[onePending,{...onePending,id:'second'}],
 [{...onePending,readiness:{...onePending.readiness,merchantId:'other'}}],
 [{...onePending,readiness:{...onePending.readiness,merchantStatus:'active'}}],
 [{...onePending,readiness:null}]]){
 assert.equal(ctx.model(waiting,merchants).pendingEvidence,null);
 assert.doesNotMatch(ctx.view({launchReadiness:waiting,merchants}),/Revenda em análise: o que já está cadastrado/);
}
assert.doesNotMatch(ctx.view({launchReadiness:null,merchants:[onePending]}),/Revenda em análise: o que já está cadastrado/);
for(const status of ['active','suspended','rejected']){
 const merchants=[{status}];
 const existing=ctx.view({launchReadiness:waiting,merchants});
 assert.match(existing,/Já existe cadastro de revenda/);
 assert.match(existing,/antes de cadastrar outra/);
 assert.match(existing,/adminOpenTask\('partners-verification'\)/);
 assert.doesNotMatch(existing,/Cadastre uma revenda, valide seus produtos/);
 assert.equal(ctx.model(waiting,merchants).completed,0,'existing merchant is not proof of eligibility');
 assert.equal(ctx.model(waiting,merchants).readyForAdminReview,false);
 assert.equal(ctx.model(waiting,merchants).pendingEvidence,null);
}
assert.match(ctx.view({launchReadiness:waiting,merchants:[]}),/Cadastre uma revenda, valide seus produtos/);
for(const merchants of [undefined,null,{},[{status:'unknown'}]]){
 const unknownList=ctx.view({launchReadiness:waiting,merchants});
 assert.match(unknownList,/Confira os cadastros disponíveis antes de iniciar uma nova revenda/);
 assert.doesNotMatch(unknownList,/Cadastre uma revenda, valide seus produtos|Já existe cadastro de revenda/);
 assert.equal(ctx.model(waiting,merchants).readyForAdminReview,false);
}
assert.match(view,/Primeira revenda com oferta real/);
assert.match(view,/Responsável operacional/);
assert.match(view,/Recebimento da revenda/);
assert.match(view,/Preço, estoque e entrega confirmados/);
assert.match(view,/adminSetSection\('partners'\)/);
assert.match(view,/adminSetSection\('enablement'\)/);
assert.match(view,/role="meter"/);
assert.match(view,/aria-valuenow="0"/);
for(const title of ['Primeira revenda com oferta real','Responsável operacional','Recebimento da revenda','Preço, estoque e entrega confirmados']){
 assert.ok(view.includes('aria-label="Resolver: '+title+'"'),'each step has a distinct accessible name: '+title);
}
assert.match(view,/aria-label="Resolver próxima etapa: Primeira revenda com oferta real"/);

assert.match(view,/Ativação automática: não/);
assert.doesNotMatch(view,/onclick="adminSetOperationMode/);
assert.doesNotMatch(view,/Ativar todas as cidades/);
assert.doesNotMatch(view,/operação já liberada/);

const halfway={...waiting,
 supply:{availableNow:false,realSupplyConfigured:true},
 configuredMerchantCount:1,ownerReadyMerchantCount:1,
 paymentReadyMerchantCount:0,offerReadyMerchantCount:0
};
const m2=ctx.model(halfway);
assert.equal(m2.completed,2);
assert.equal(m2.next.key,'merchant_payment_required');
assert.match(ctx.view({launchReadiness:halfway}),/2 de 4 requisitos comprovados/);
assert.match(ctx.view({launchReadiness:halfway}),/aria-valuenow="2"/);
const allSignals={...halfway,
 supply:{availableNow:true,realSupplyConfigured:true},
 paymentReadyMerchantCount:1,offerReadyMerchantCount:1
};
assert.equal(ctx.model(allSignals).completed,4);
assert.equal(ctx.model(allSignals).readyForAdminReview,false,
  'supply signals alone never grant launch authority');
assert.equal(ctx.model({...allSignals,portalsFresh:false,readyToEnable:true,canActivateOperation:true}).readyForAdminReview,false,
  'portal publication is a separate gate');
assert.equal(ctx.model({...allSignals,securityBlockers:['unknown'],readyToEnable:true,canActivateOperation:true}).readyForAdminReview,false,
  'security blockers fail closed');
const eligible={...allSignals,readyToEnable:true,canActivateOperation:true};
assert.equal(ctx.model(eligible).readyForAdminReview,true);
assert.equal(ctx.model(eligible).finalReview.title,'Revisar decisão administrativa');
assert.match(ctx.view({launchReadiness:eligible}),/Revisar decisão administrativa/);
assert.equal(ctx.model(waiting).finalReview,null);
const finalNoPortal={...eligible,portalsFresh:false};
assert.equal(ctx.model(finalNoPortal).finalReview.title,'Verificar os três portais oficiais');
assert.match(ctx.view({launchReadiness:finalNoPortal}),/Os quatro requisitos comerciais estão comprovados, mas a publicação ainda exige confirmação técnica/);
assert.match(ctx.view({launchReadiness:finalNoPortal}),/Verificar os três portais oficiais →/);
const finalNoPermission={...eligible,canActivateOperation:false};
assert.equal(ctx.model(finalNoPermission).finalReview.title,'Revisar autorização operacional');
assert.match(ctx.view({launchReadiness:finalNoPermission}),/servidor ainda não confirmou a autorização de operação/);
assert.doesNotMatch(ctx.view({launchReadiness:finalNoPermission}),/onclick="adminSetOperationMode/);

for(const sha of [undefined,null,'abc1234','z'.repeat(40),'0'.repeat(39),'0'.repeat(41)]){
 const bad={...eligible,portalsSourceSha:sha};
 assert.equal(ctx.model(bad).portalsVerified,false);
 assert.equal(ctx.model(bad).readyForAdminReview,false);
}
for(const mode of ['live','UNKNOWN','unexpected','',null]){
 const bad={...eligible,operationMode:mode};
 assert.equal(ctx.model(bad).serverVerified,false);
 assert.equal(ctx.model(bad).readyForAdminReview,false);
 assert.match(ctx.view({launchReadiness:bad}),/Aguardando diagnóstico do servidor/);
}
for(const invalid of [undefined,null,'0',-1,1.5,NaN,Infinity]){
 const partial={...eligible,configuredMerchantCount:invalid,ownerReadyMerchantCount:invalid,paymentReadyMerchantCount:invalid,offerReadyMerchantCount:invalid};
 const result=ctx.model(partial);
 assert.equal(result.unknown,4);
 assert.equal(result.completed,0);
 assert.equal(result.readyForAdminReview,false);
 assert.ok(result.checks.every(step=>step.ready===null));
 const html=ctx.view({launchReadiness:partial});
 assert.match(html,/4 requisito\(s\) sem confirmação/);
 assert.match(html,/class="is-unknown"/);
 assert.match(html,/aria-label="Conferir: Primeira revenda com oferta real"/);
 assert.match(html,/onclick="adminRefresh\(\)">Atualizar informações/);
 assert.doesNotMatch(html,/Resolver próxima etapa|Requisitos comerciais comprovados/);
}
const knownFalse={...waiting,configuredMerchantCount:undefined,offerReadyMerchantCount:undefined};
assert.equal(ctx.model(knownFalse).unknown,0,'known false supply flags remain pending despite missing counts');
assert.equal(ctx.model({...eligible,supply:{availableNow:'true',realSupplyConfigured:true}}).checks[3].ready,null);
assert.equal(ctx.model(waiting).unknown,0);

for(const incomplete of [{...eligible,securityBlockers:undefined},{...eligible,securityBlockers:null},{...eligible,commerceEnabled:undefined},{...eligible,operationMode:undefined}]){
 assert.equal(ctx.model(incomplete).readyForAdminReview,false,'incomplete readiness must fail closed');
}
assert.match(ctx.view({launchReadiness:{...eligible,securityBlockers:undefined}}),/Bloqueios de segurança: não informado/);
const blockedView=ctx.view({launchReadiness:{...waiting,securityBlockers:['live_portals_verification_required','<script>'] }});
assert.match(blockedView,/Segurança primeiro: 2 bloqueio\(s\)/);
assert.match(blockedView,/Portais oficiais sem verificação técnica recente e consistente/);
assert.match(blockedView,/&lt;script&gt;/);
assert.doesNotMatch(blockedView,/<script>/);
assert.ok(blockedView.indexOf('Segurança primeiro')<blockedView.indexOf('admin-launch-worklist-steps'));
assert.match(blockedView,/Próximo passo: conferir os bloqueios de segurança/);
assert.match(blockedView,/Conferir segurança e sistema/);
assert.doesNotMatch(blockedView,/Resolver próxima etapa/);
assert.match(ctx.view({launchReadiness:{...waiting,securityBlockers:undefined}}),/Segurança ainda não confirmada/);
assert.doesNotMatch(view,/Segurança primeiro|Segurança ainda não confirmada/);
assert.doesNotMatch(blockedView,/onclick="adminSetOperationMode/);

assert.match(ctx.view({launchReadiness:eligible}),/Requisitos comerciais comprovados/);
assert.match(ctx.view({launchReadiness:eligible}),/aria-label="Revisar: Recebimento da revenda"/);
assert.match(ctx.view({launchReadiness:eligible}),/Isso ainda não ativa vendas/);
assert.doesNotMatch(ctx.view({launchReadiness:eligible}),/onclick="adminSetOperationMode/);

role='operations';
assert.match(ctx.view({launchReadiness:waiting}),/admin-launch-worklist/);
assert.doesNotMatch(ctx.view({launchReadiness:waiting}),/adminSetSection\('finance'\)/);
role='support';
assert.equal(ctx.view({launchReadiness:waiting}),'');
role='readonly';
assert.match(ctx.view({launchReadiness:waiting}),/admin-launch-worklist/);
assert.doesNotMatch(ctx.view({launchReadiness:waiting}),/adminSetSection\('partners'\)/);
assert.doesNotMatch(ctx.view({launchReadiness:waiting,merchants:[{status:'pending'}]}),/adminOpenTask\('partners-verification'\)/);

for(const mark of ['.admin-launch-worklist','.admin-launch-worklist-steps',
 '.admin-launch-meter','@media(max-width:570px)','prefers-reduced-motion:reduce'])
 assert.ok(css.includes(mark),'missing worklist presentation: '+mark);
assert.ok(js.includes('\${adminLaunchWorklist(d)}'));
assert.ok(audit.includes('node tests/admin-launch-worklist-v1-305.mjs'));
assert.ok(js.includes("adminLaunchControl(d.launchReadiness||{})"),
  'preserve separate permissioned launch control');
console.log('V1.305 PASS — server-derived launch checklist, 4 real constraints, readonly roles, activation fail-closed.');


 // Production control must not present missing evidence as a positive result.
const productionStart=js.indexOf('function adminLaunchControl(');
const productionEnd=js.indexOf('\n}',productionStart)+2;
assert.ok(productionStart>=0&&productionEnd>productionStart);
ctx.adminReadinessStateLabel=x=>x;
ctx.adminOperationModePicker=()=> '';
ctx.adminLaunchRequirementDecisionUI=()=> '';
vm.runInContext(js.slice(productionStart,productionEnd)+'\nthis.production=adminLaunchControl;',ctx);
const unavailable=ctx.production({});
assert.match(unavailable,/Segurança ainda não verificada/);
assert.match(unavailable,/Checklist operacional ainda não verificado/);
assert.match(unavailable,/Admins ativos<\/span><strong>—<\/strong>/);
assert.match(unavailable,/disponibilidade não verificada/);
assert.doesNotMatch(unavailable,/Segurança estrutural sem bloqueios detectados|ATIVAR PLATAFORMA|Autorizar pedidos físicos/);
const complete={...eligible,warningDetails:[],operationMode:'LIVE',activeAdminCount:1,availableNow:true};
assert.match(ctx.production(complete),/Autorizar pedidos físicos/);
assert.match(ctx.production(complete),/Segurança estrutural sem bloqueios detectados/);
const actualZero=ctx.production({...waiting,warningDetails:[],activeAdminCount:0,availableNow:false});
assert.match(actualZero,/Admins ativos<\/span><strong>0<\/strong>/);
assert.match(actualZero,/nenhuma oferta real possível/);
for(const incomplete of [{...complete,securityBlockers:undefined},{...complete,warningDetails:null},{...complete,securityBlockers:['unknown']},{...complete,commerceEnabled:undefined}]){
 assert.doesNotMatch(ctx.production(incomplete),/Autorizar pedidos físicos/);
 assert.match(ctx.production(incomplete),/Pausar a plataforma/);
}
assert.match(ctx.production({...complete,operationMode:'PRELAUNCH',securityBlockers:undefined}),/class="primary" disabled onclick="adminSetOperationMode/);
assert.match(ctx.production({...complete,operationMode:'PRELAUNCH'}),/class="primary"  onclick="adminSetOperationMode/);
console.log('Production control: unknown evidence, confirmed zero, server authority and pause path verified.');


// The release hub must distinguish unavailable evidence from a confirmed zero.
const hubStart=js.indexOf('function adminReleaseHub(');
const hubEnd=js.indexOf('// V1.349',hubStart);
assert.ok(hubStart>=0&&hubEnd>hubStart);
role='superadmin';
vm.runInContext(js.slice(hubStart,hubEnd)+'\nthis.hub=adminReleaseHub;',ctx);
for(const data of [undefined,null,{}, {applications:{},merchants:[null],incidents:[{}]},
 {applications:[{status:''}],merchants:[{status:1}],incidents:'unavailable'}]){
 const html=ctx.hub(data);
 assert.match(html,/Cadastros sem confirmação nesta consulta/);
 assert.match(html,/situação das revendas sem confirmação/);
 assert.match(html,/Incidentes sem confirmação nesta consulta/);
 assert.doesNotMatch(html,/0 cadastro\(s\)|0 revenda\(s\)|0 incidente\(s\)/);
}
const emptyHub=ctx.hub({applications:[],merchants:[],incidents:[]});
assert.match(emptyHub,/0 cadastro\(s\).*0 revenda\(s\)/);
assert.match(emptyHub,/0 incidente\(s\) não resolvido/);
const realHub=ctx.hub({applications:[{status:'pending'},{status:'approved'}],
 merchants:[{status:'active'},{status:'pending'},{status:'suspended'}],
 incidents:[{status:'open'},{status:'resolved'}]});
assert.match(realHub,/1 cadastro\(s\).*2 revenda\(s\)/);
assert.match(realHub,/1 incidente\(s\) não resolvido/);
assert.match(ctx.hub({applications:[],incidents:[]}),/0 cadastro\(s\).*situação das revendas sem confirmação/);
role='operations';
assert.doesNotMatch(ctx.hub({}),/Abrir financeiro/);
role='support';
assert.equal(ctx.hub({}),'');
role='superadmin';
console.log('Release hub: missing and malformed evidence, confirmed zero, actual counts and role gates verified.');


// Production warnings use the same operational destinations as the launch worklist.
ctx.adminProductionRequirementLabel=key=>key;
const commercialWarnings=['real_supply_required','merchant_owner_required','merchant_payment_required','offerable_supply_required'].map(key=>({
 key,confirmed:false,condition:'Condição real',risk:'Risco real',recommendation:'Orientação genérica do servidor'
}));
const commercialControl=ctx.production({...waiting,warningDetails:commercialWarnings});
assert.match(commercialControl,/Confira a revenda já cadastrada, se houver/);
assert.match(commercialControl,/Confira o responsável já vinculado/);
assert.match(commercialControl,/Confira os meios de recebimento existentes/);
assert.match(commercialControl,/Confirme preço, estoque, entrega e disponibilidade reais/);
assert.equal((commercialControl.match(/adminOpenTask\('partners-verification'\)/g)||[]).length,2);
assert.equal((commercialControl.match(/adminSetSection\('enablement'\)/g)||[]).length,2);
assert.match(commercialControl,/Risco real/);
assert.doesNotMatch(commercialControl,/Autorizar pedidos físicos/);
const confirmedControl=ctx.production({...waiting,warningDetails:[{...commercialWarnings[1],confirmed:true}]});
assert.doesNotMatch(confirmedControl,/Conferir responsável|adminOpenTask\('partners-verification'\)/);
const otherControl=ctx.production({...waiting,warningDetails:[{key:'admin_required',recommendation:'Orientação específica do servidor'}]});
assert.match(otherControl,/Orientação específica do servidor/);
role='support';
assert.doesNotMatch(ctx.production({...waiting,warningDetails:commercialWarnings}),/adminOpenTask\('partners-verification'\)/);
role='superadmin';
console.log('Production control: canonical resolution paths, existing records, confirmed decisions and permission boundaries passed.');
