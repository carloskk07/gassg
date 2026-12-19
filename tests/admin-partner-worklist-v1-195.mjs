import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('js/admin.js');
new vm.Script(source,{filename:'js/admin.js'});
const fn=name=>{
 const i=source.indexOf('function '+name+'(');
 assert.ok(i>=0,'Missing '+name);
 const j=source.indexOf('\n}',i);
 assert.ok(j>i,'Unterminated '+name);
 return source.slice(i,j+2);
};
const uid=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const data={
 applications:[
  {id:uid(1),status:'pending',company_name:'Revenda <teste>',created_at:'2026-10-10T13:00:00Z'},
  {id:uid(2),status:'approved',company_name:'Já analisado'},
  {id:'invalid" onclick="x',status:'pending',company_name:'Entrada não confiável'}
 ],
 pilotPartners:[
  {id:uid(10),onboarding_status:'ready_for_review',display_name:'Parceiro A',onboarding:{nextAction:'review_and_convert'}},
  {id:uid(11),onboarding_status:'awaiting_legal_data',display_name:'Parceiro B',onboarding:{nextAction:'partner_claim_invite'}},
  {id:uid(12),onboarding_status:'converted',display_name:'Já convertido'},
  {id:uid(13),onboarding_status:'cancelled',display_name:'Cancelado'}
 ],
 merchants:[
  {id:uid(20),status:'pending',name:'Revenda C',readiness:{merchantId:uid(20),merchantStatus:'pending',offerReady:false,nextAction:'verify_compliance'}},
  {id:uid(21),status:'active',name:'Revenda D',readiness:{merchantId:uid(21),merchantStatus:'active',offerReady:false,nextAction:'go_online'}},
  {id:uid(22),status:'active',name:'Revenda pronta',online:true,activeOwnerUserId:uid(50),cnpj:'12345678000199',
   compliance:{cnpj_status:'verified',anp_status:'verified'},
   representationReview:{owner_user_id:uid(50),merchant_cnpj:'12345678000199',expires_at:new Date(Date.now()+86400000).toISOString()},
   readiness:{merchantId:uid(22),merchantStatus:'active',offerReady:true,nextAction:'ready',cnpjVerificationCurrent:true,anpVerificationCurrent:true}},
  {id:uid(23),status:'suspended',name:'Revenda sob análise',readiness:null}
 ]
};
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const rt={status:'ready',session:{user:{id:'first'}},section:'overview',data,lastSyncAt:new Date().toISOString()};
let role='operations',repaints=0,focused=0,scrolled=0,messages=[],dom={};
const ctx=vm.createContext({
 adminReady:()=>rt.status==='ready',adminAdvancedViewsReady:()=>true,
 adminRuntime:rt,Date,Number,Object,esc:escape,adminCurrentRole:()=>role,adminPartnersWorkspaceTab:'queue',
 adminRoleCanSection:key=>key==='partners'&&['superadmin','operations','compliance'].includes(role),
 adminPilotNextActionCopy:p=>({review_and_convert:'Revisar dados reais e converter',partner_claim_invite:'Aguardar o parceiro',
 verify_compliance:'Validar CNPJ/ANP',go_online:'Colocar online'})[p?.onboarding?.nextAction]||'Conferir próximo passo',
 render:()=>{repaints++},
 requestAnimationFrame:fn=>fn(),
 document:{getElementById:id=>dom[id]||null},
 toast:x=>messages.push(x)
});
vm.runInContext(['adminMerchantProgressSnapshot','adminMerchantOperationsQueue','adminMerchantWorklistSelection','adminMerchantWorklistChoose','adminMerchantWorklistSearch','adminMerchantOperationsQueueView','adminPartnerReviewFocus','adminFocusMerchantOperationsRecord'].map(fn).join('\n')+
 '\nthis.queue=adminMerchantOperationsQueue;this.view=adminMerchantOperationsQueueView;this.focus=adminFocusMerchantOperationsRecord;this.choose=adminMerchantWorklistChoose;this.search=adminMerchantWorklistSearch;',ctx);
const result=ctx.queue(data);
assert.equal(result.valid,true);
assert.equal(result.total,6);
assert.equal(result.items[0].type,'application');
assert.equal(result.items[0].id,uid(1));
assert.ok(result.items.some(x=>x.type==='pilot'&&x.id===uid(10)));
assert.ok(result.items.some(x=>x.type==='merchant'&&x.id===uid(23)));
assert.ok(!result.items.some(x=>x.id===uid(22)));
const wrong={...data.merchants[2],readiness:{...data.merchants[2].readiness,merchantId:uid(20),nextAction:'go_online'}};
const review=ctx.queue({...data,merchants:[wrong]},'merchant');
assert.equal(review.filteredTotal,1,'foreign readiness must not hide an outstanding merchant');
assert.doesNotMatch(review.items[0].why,/Colocar online/);
assert.ok(!result.items.some(x=>x.id===uid(12)||x.id===uid(13)));
let html=ctx.view(data);
assert.ok(html.includes('Parceiros que precisam de atenção'));
assert.ok(html.includes('6 registro(s) com atenção na amostra'));
assert.ok(html.includes('Revenda &lt;teste&gt;'));
assert.ok(!html.includes('Revenda <teste>'));
assert.equal((html.match(/>Ver pendência<\/button>/g)||[]).length,6);
assert.ok(!html.includes('adminApproveApplication('));
assert.ok(!html.includes('adminSetMerchantStatus('));
assert.ok(!html.includes('adminPerform('));
assert.ok(html.includes('não aprova cadastro'));
assert.ok(html.includes("adminFocusMerchantOperationsRecord('pilot','"+uid(10)+"')"));
assert.equal(ctx.queue({applications:[],merchants:[]}).valid,false);
assert.ok(ctx.view({applications:[],merchants:[]}).includes('Fila de parceiros indisponível'));
const empty={applications:[],pilotPartners:[],merchants:[]};
assert.equal(ctx.queue(empty).total,0);
assert.ok(ctx.view(empty).includes('Isso não comprova que todas as revendas estejam habilitadas'));
const many={...data,pilotPartners:Array.from({length:300},(_,i)=>({
 id:uid(i+500),onboarding_status:'awaiting_legal_data',display_name:'Fila '+i,
 onboarding:{nextAction:'partner_claim_invite'}}))};
const limited=ctx.queue(many);
assert.equal(limited.items.length,8);
assert.equal(limited.sampled,true);
assert.ok(ctx.view(many).includes('Outros parceiros podem estar fora da amostra'));
assert.equal(limited.counts.pilot,300);
assert.equal(ctx.queue(many,'pilot',1).items.length,8);
assert.equal(ctx.queue(many,'pilot',1).items[0].id,uid(508));
assert.equal(ctx.queue(many,'pilot',999).page,37);
assert.equal(ctx.queue(many,'pilot',999).items.length,4);
assert.equal(ctx.queue(many,'__proto__',0).filter,'all');
assert.equal(ctx.queue(many,'merchant',0).filteredTotal,3);
assert.equal(ctx.queue(data,'all',0,'validar cnpj').filteredTotal,1);
assert.equal(ctx.queue(data,'all',0,'REVEnDA teste').items[0].id,uid(1));
assert.equal(ctx.queue(data,'pilot',0,'revenda teste').filteredTotal,0);
assert.equal(ctx.queue(many,'pilot',0,'Fila 299').items[0].id,uid(799));
assert.equal(ctx.queue(data,'all',0,'x'.repeat(120)).query.length,100);
assert.match(ctx.view(many),/Página 1 de 38/);
rt.lastSyncAt=new Date(Date.now()-12*60000).toISOString();
assert.ok(ctx.view(data).includes('Dados desatualizados'));
assert.doesNotMatch(ctx.view(data),/Validar CNPJ|Colocar online/);
assert.ok(ctx.queue(data).items.some(item=>item.id===uid(22)),'refresh stale readiness');
assert.ok(ctx.view(data).includes('Atualize os dados'));
rt.lastSyncAt=new Date().toISOString();
role='finance';assert.equal(ctx.view(data),'');
ctx.focus('application',uid(1));assert.equal(repaints,0);
role='readonly';assert.equal(ctx.view(data),'');
role='compliance';
dom['admin-partner-work-application-'+uid(1)]={
 focus:opts=>{focused++;assert.equal(opts.preventScroll,true)},
 scrollIntoView:opts=>{scrolled++;assert.equal(opts.block,'center')}
};
ctx.focus('application',uid(1));
assert.equal(repaints,1);assert.equal(focused,1);assert.equal(scrolled,1);
assert.equal(rt.section,'partners');
ctx.focus('application',uid(2));assert.equal(repaints,1);
assert.ok(messages.at(-1).includes('mudou ou saiu'));
ctx.focus('pilot','../logout');assert.equal(repaints,1);
ctx.focus('random',uid(1));assert.equal(repaints,1);
ctx.focus('merchant',uid(20));assert.equal(repaints,2);
assert.ok(messages.at(-1).includes('não está visível'));
rt.data={applications:[],pilotPartners:[],merchants:[]};
ctx.focus('application',uid(1));assert.equal(repaints,2);
rt.data=data;rt.status='unauthenticated';
ctx.focus('application',uid(1));assert.equal(repaints,2);
rt.status='ready';
role='superadmin';assert.ok(ctx.view(data).includes('Parceiros que precisam de atenção'));
rt.section='partners';ctx.adminPartnersWorkspaceTab='queue';rt.data=many;
ctx.choose('pilot',1);
assert.match(ctx.view(many),/Página 2 de 38/);
assert.match(ctx.view(many),/9–16 de 300 neste filtro/);
assert.match(ctx.view(many),/Fila 8</);
assert.doesNotMatch(ctx.view(many),/Fila 0</);
const previousRepaints=repaints;
ctx.focus('pilot',uid(500));assert.equal(repaints,previousRepaints,'hidden page must not act as visible shortcut');
dom['admin-partner-work-pilot-'+uid(508)]={focus(){},scrollIntoView(){}};
ctx.focus('pilot',uid(508));assert.equal(repaints,previousRepaints+1);
rt.session={user:{id:'second'}};
assert.match(ctx.view(many),/Página 1 de 38/,'new session resets filters');
ctx.adminPartnersWorkspaceTab='queue';ctx.choose('merchant',0);
assert.match(ctx.view(many),/1–3 de 3 neste filtro/);
assert.doesNotMatch(ctx.view(many),/Fila 8</);
role='operations';assert.match(ctx.view(many),/Página 1 de 38/,'role change resets filters');
ctx.adminPartnersWorkspaceTab='queue';dom['admin-partner-worklist-search']={value:'Fila 299'};
assert.equal(ctx.search(),false);
assert.match(ctx.view(many),/1–1 de 1 neste filtro/);
assert.match(ctx.view(many),/Fila 299</);
assert.doesNotMatch(ctx.view(many),/Fila 298</);
assert.match(ctx.view(many),/Limpar busca/);
ctx.choose('merchant',0);assert.match(ctx.view(many),/0 neste filtro/);
ctx.choose('all',0,'');assert.match(ctx.view(many),/Página 1 de 38/);
ctx.choose('all',0,'<script>');assert.doesNotMatch(ctx.view(many),/<script>/);
rt.session={user:{id:'third'}};assert.doesNotMatch(ctx.view(many),/Limpar busca/);
role='finance';const beforeDenied=repaints;ctx.choose('pilot',1);assert.equal(repaints,beforeDenied);
for(const [name,type,id] of [['adminApplicationCard','application','a.id'],['adminPilotPartnerCard','pilot','p.id'],['adminMerchantCard','merchant','m.id']]){
 const body=fn(name);
 assert.ok(body.includes('id="admin-partner-work-'+type+'-'));
 assert.ok(body.includes('tabindex="-1"'));
 assert.ok(body.includes('esc('+id+')'));
}
assert.ok(source.includes('adminMerchantOperationsQueueView(d)'));
assert.ok(source.includes('globalThis.adminFocusMerchantOperationsRecord=adminFocusMerchantOperationsRecord;'));
assert.ok(!source.includes('admin_finance_merchant_performance_v1_190'));
const css=read('css/components.css');
assert.ok(css.includes('.admin-partner-work-grid'));
assert.ok(css.includes('article[id^="admin-partner-work-"][tabindex="-1"]:focus'));
assert.ok(css.includes('@media(max-width:340px)'));
assert.ok(read('.github/workflows/audit.yml').includes('node tests/admin-partner-worklist-v1-195.mjs'));
console.log('V1.195 partner worklist passed: roles, sample caps, status, XSS, focus, stale data and no writes.');
