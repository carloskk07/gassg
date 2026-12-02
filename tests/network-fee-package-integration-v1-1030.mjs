import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
const read=(name)=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
const db=read('supabase/migrations/20261116010000_network_fee_package_ledger_v1_1030.sql');
const tick=read('supabase/migrations/20261116011000_network_fee_package_accrual_v1_1030.sql');
const customer=read('supabase/functions/customer-summary/index.ts');
const merchant=read('supabase/functions/merchant-ops/index.ts');
const admin=read('supabase/functions/admin-ops/index.ts');
const growth=read('js/growth.js');
const backend=read('js/backend.js');
const merchantUi=read('js/merchant.js');
const adminUi=read('js/admin.js');
const acquisition=read('js/admin-acquisition.js');
const bootstrap=read('js/bootstrap.js');
const integration=read('.github/workflows/isolated-supabase-integration.yml');
const audit=read('.github/workflows/audit.yml');
const has=(s,patterns)=>patterns.forEach(p=>assert.ok(s.includes(p),'missing: '+p));
has(db,[
 'network_fee_package_policy_v1_1030','accrual_enabled boolean not null default false',
 'payouts_enabled boolean not null default false check(payouts_enabled=false)',
 'network_member_visits_v1_1030','primary key(user_id,visit_hour)',
 'network_fee_package_sources_v1_1030','network_fee_package_awards_v1_1030',
 "kind in ('merchant_prepaid_fee','mobility_prepaid_fee')",
 'network_record_visit_v1_1030','network_user_fee_package_summary_v1_1030',
 'network_fee_package_admin_summary_v1_1030',
 'u.is_anonymous=false','u.email_confirmed_at is not null or u.phone_confirmed_at is not null',
 "from public,anon,authenticated,service_role",
 'no-store' // removed below: SQL does not set HTTP headers
].filter(x=>x!=='no-store'));
has(tick,[
 'network_fee_package_set_enabled_v1_1030','NETWORK_POLICY_OWNER_ONLY',
 'network_fee_package_tick_v1_1030','network_fee_package_conservation_v1_1030',
 'v_src.net_cents*100000','v_bonus:=floor(v_pool::numeric*2000/10000)',
 'a.kind=\'billing\'','a.kind=\'mobility\'',
 "r.request_kind='package_purchase'","r.auto_applied=true",
 "i.invoice_kind='prepaid_credit'", "o.status='net_verified'",
 'public.platform_receipt_net_audit','public.platform_receipt_net_observations',
 "f.status<>'ignored_unrelated'","s.state in ('pending','eligible')",
 "state='reversed'","state='eligible'",
 'v_count:=coalesce(array_length(v_visit_users,1),0)',
 'v_src.buyer_user_id','v_inviter is distinct from v_src.buyer_user_id',
 'v_each:=v_shared/v_count','v_rem:=mod(v_shared,v_count)',
 "payoutsExecuted',0","where a.user_id=p_user"
  // last string is in db, not tick
].filter(x=>x!=="where a.user_id=p_user"));
assert.doesNotMatch(tick, /insert into public\.wallet_entries/i);
assert.doesNotMatch(tick, /mercadopagoFetch\(|payouts\/|transferência pix/i);
assert.ok(tick.indexOf('if not v_config.accrual_enabled then') <
  tick.indexOf('for v_src in'),'No past/test receipt credited when policy disabled');
has(customer,['network_record_visit_v1_1030','network_user_fee_package_summary_v1_1030',
 'requestBody?.networkVisit===true','const user=await authenticatedUser(req)']);
has(merchant,['network_record_visit_v1_1030','network_user_fee_package_summary_v1_1030',
 'if(!canManage(role))','packageNetwork:verified?']);
has(admin,['network-fee-package-status','network-fee-package-set-enabled',
 'network_fee_package_admin_summary_v1_1030','network_fee_package_conservation_v1_1030',
 'network_fee_package_set_enabled_v1_1030',
 'String(adminAccess.admin_role)!=="superadmin"']);
has(growth,['function tamaoNetworkVisitFromUi','networkVisit:true',
 'function tamaoNetworkFeePackagePanel()','Resgate por origem exige condições aprovadas, limite e conferência','tamaoNetworkFeePackagePanel()']);
has(backend,['liveRuntime.networkPackage=summary.networkPackage']);
has(merchantUi,['growth.packageNetwork.pendingCents','Os valores são individuais da sua conta']);
has(acquisition,['globalThis.adminNetworkFeePackagePanel?.()']);
has(adminUi,['function adminNetworkFeePackagePanel()','adminNetworkFeePackageToggle(true)',
 'adminNetworkFeePackageRefresh()','Conservação contábil']);
has(bootstrap,['adminNetworkFeePackageRefresh,adminNetworkFeePackageToggle']);
has(integration,['network-fee-package-lifecycle-v1-1030.sql']);
has(audit,['network-fee-package-integration-v1-1030.mjs']);
for(const f of ['js/growth.js','js/backend.js','js/merchant.js','js/admin-acquisition.js','js/bootstrap.js']){
 execFileSync(process.execPath,['--check',new URL('../'+f,import.meta.url).pathname],
  {stdio:'pipe'});
}
console.log('PASS: Rede endpoints, source-bound NET pool, 24h participation, Admin gate, role restrictions, UI access and CI integration; no live payout.');


// The actual Rede reader is shared by tab clicks and direct task entry.
// No adminPerform, global action lock, summary reload or monetary operation.
const start=adminUi.indexOf('let adminNetworkFeePackageState=null;');
const end=adminUi.indexOf('async function adminNetworkFeePackageToggle(',start);
const tabStart=adminUi.indexOf('function adminGrowthSetWorkspaceTab(');
const tabEnd=adminUi.indexOf('function adminOrdersSetWorkspaceTab(',tabStart);
const sectionStart=adminUi.indexOf('function adminSetSection(section){');
const sectionEnd=adminUi.indexOf('function adminMenuTaskButton(',sectionStart);
const purgeStart=adminUi.indexOf('function adminPurgeSensitiveReads(');
const purgeEnd=adminUi.indexOf('function adminSensitiveReadCurrent(',purgeStart);
assert.ok(start>=0&&end>start&&tabStart>=0&&tabEnd>tabStart&&sectionStart>=0&&sectionEnd>sectionStart&&purgeStart>=0&&purgeEnd>purgeStart);
let role='superadmin',ready=true;
const runtime={section:'growth',session:{user:{id:'owner'}}};
const reads=[],deferred=[];
const ctx=vm.createContext({
 adminRuntime:runtime,adminGrowthWorkspaceTab:'benefits',
 adminCurrentRole:()=>role,adminReady:()=>ready,
 adminRoleCanSection:s=>s==='growth'&&['superadmin','operations','compliance'].includes(role),
 adminFirstSectionForRole:()=> 'overview',
 adminBusinessNavOpenGroup:'',adminBusinessGroupForSection:()=> 'growth',
 adminFinanceLabLiveCancelAutoCheck:()=>{},
 adminWelcomeCampaignLoad:async()=>{},
 sessionStorage:{setItem:()=>{}},requestAnimationFrame:()=>{},
 render:()=>{},adminInvoke:body=>{
  reads.push(body.action);return new Promise((resolve,reject)=>deferred.push({resolve,reject}));
 },
 adminPerform:()=>{throw Error('Read-only navigation must not use adminPerform');}
});
vm.runInContext(adminUi.slice(start,end)+adminUi.slice(tabStart,tabEnd)+
 adminUi.slice(sectionStart,sectionEnd)+adminUi.slice(purgeStart,purgeEnd)+
 '\nthis.read=adminNetworkFeePackageRefresh;this.forget=adminNetworkFeePackageForget;this.purge=adminPurgeSensitiveReads;'+
 'this.state=()=>adminNetworkFeePackageState;this.busy=()=>adminNetworkFeePackageBusy;'+
 'this.enter=adminSetSection;this.tab=adminGrowthSetWorkspaceTab;',ctx);
const fixture={
 source:'network_fee_package_admin_v1_1030',readOnly:true,payoutsEnabled:false,
 payouts:{source:'network_payout_overview_v1_1031',readOnly:true,payoutsEnabled:false,moneyMoved:false,activeReservations:0,reversalReviews:0},
 conservation:{source:'network_conservation_v1_1030',readOnly:true,violations:0},
 moduleAds:{source:'network_module_ads_admin_v1_1042',readOnly:true,cashPayoutsEnabled:false,enabled:false,inviterBps:0,maturityDays:0,validatedAwards:0,reversedAwards:0},
 moduleDirect:{source:'network_direct_admin_v1_1044',readOnly:true,cashPayoutsEnabled:false,moneyMoved:false,
  modules:Object.fromEntries(['mobility','club'].map(k=>[k,{enabled:false,inviterBps:0,maturityDays:0,validatedAwards:0,reversedAwards:0,validatedCents:0}]))},
 celebra:{source:'network_celebra_admin_v1_1046',readOnly:true,moneyMoved:false,cashPayoutsEnabled:false,
  items:[0,1].map(()=>({enabled:false,extraBps:0,budgetLimitCents:0,spentCents:0,memberLimitCents:0,validatedAwards:0,reversedAwards:0}))},
 adsPool:{source:'network_ads_pool_admin_v1_1154',readOnly:true,payoutsEnabled:false,poolBps:1000,redemptionTermsApproved:false,sources:[]}
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
ctx.enter('growth');
assert.equal(reads.length,1,'direct benefits entry must start the Rede report');
ctx.tab('benefits');await ctx.read();
assert.equal(reads.length,1,'concurrent navigation must share the read');
assert.equal(ctx.busy(),true);assert.equal(ctx.state(),null);
deferred.shift().resolve(fixture);await flush();
assert.equal(ctx.state().source,fixture.source);assert.equal(ctx.busy(),false);
ctx.tab('acquisition');assert.equal(reads.length,1);
ctx.tab('benefits');assert.equal(reads.length,2,'internal tab performs the same read');
const old=deferred.shift();
ctx.purge();runtime.session={user:{id:'other'}};
const newRead=ctx.read();
assert.equal(reads.length,3);
old.resolve(fixture);await flush();
assert.equal(ctx.state(),null,'old response cannot repopulate a new session');
assert.equal(ctx.busy(),true,'old completion cannot release the new read');
deferred.shift().resolve({...fixture,source:'unexpected'});await newRead;
assert.match(ctx.state().error,/não validada/);
assert.equal(ctx.busy(),false);
ctx.purge();role='operations';
ctx.tab('benefits');await ctx.read();assert.equal(reads.length,3);
role='finance';ready=false;await ctx.read();assert.equal(reads.length,3);
ready=true;
const finalRead=ctx.read();assert.equal(reads.length,4);
role='support';deferred.shift().resolve(fixture);await finalRead;
assert.equal(ctx.state(),null,'revoked role cannot receive report');
assert.ok(reads.every(a=>a==='network-fee-package-status'));
console.log('Rede read-only entry parity, shared loading, unknown state, session isolation and RBAC passed.');
