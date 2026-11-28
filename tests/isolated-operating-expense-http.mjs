import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';

// Full schema, real Auth, real Edge, synthetic obligations, disposable CI ONLY.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_EXPENSE_CANDIDATE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const env=execFileSync('supabase',['status','-o','env'],{encoding:'utf8',timeout:30000});
const vars=Object.fromEntries(env.split('\n').map(line=>{const m=line.match(/^([A-Z_]+)=(.*)$/);return m?[m[1],m[2].replace(/^["']|["']$/g,'')]:null}).filter(Boolean));
const base=(vars.API_URL||vars.SUPABASE_URL||'').replace(/\/$/,'');
const anon=vars.ANON_KEY||vars.SUPABASE_ANON_KEY||'';
const service=vars.SERVICE_ROLE_KEY||vars.SUPABASE_SERVICE_ROLE_KEY||'';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):54321$/);
assert.ok(anon.length>25&&service.length>25);
const psql=args=>execFileSync('psql',['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--tuples-only','--no-align','--quiet',...args],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},timeout:45000}).trim();
const sql=s=>psql(['--command='+s]);
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
assert.equal(sql("select to_regnamespace('platform_operating_expense_private') is not null"),'t','canonical migration must have installed the expense schema');
assert.equal(sql("select count(*) from platform_operating_expense_private.expenses"),'0');
const financialCounts=()=>sql("select (select count(*) from public.wallet_entries)::text||':'||(select count(*) from public.merchant_billing_payment_events)::text||':'||(select count(*) from public.platform_receivables)::text||':'||(select count(*) from public.platform_campaign_marketing_costs_v1_255)::text");
const before=financialCounts();
// The schema now comes from the canonical migration chain, not a test-only install.
for(const role of ['anon','authenticated']){
 for(const signature of ['admin_operating_expense_event_v1(uuid,uuid,jsonb)','admin_operating_expense_report_v1(uuid,date,integer,text)','admin_operating_expense_payments_v1(uuid,uuid,integer)']){
  assert.equal(sql("select has_function_privilege("+q(role)+","+q('public.'+signature)+",'EXECUTE')"),'f');
 }
}
async function actor(kind,role){
 const email='tamao-expense-ci-'+kind+'-'+randomUUID()+'@example.com';
 const password='Local!'+randomUUID();
 const created=await fetch(base+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true}),signal:AbortSignal.timeout(30000)});
 assert.ok([200,201].includes(created.status),'create synthetic local actor');
 const user=await created.json();
 if(role)sql("insert into public.platform_admins(user_id,admin_role,active) values("+q(user.id)+"::uuid,"+q(role)+",true)");
 const login=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(30000)});
 assert.equal(login.status,200);
 return {id:user.id,token:(await login.json()).access_token};
}
const owner=await actor('owner','superadmin'),finance=await actor('finance','finance'),outsider=await actor('outsider',null);
const post=async(a,body)=>{
 const headers={apikey:anon,'Content-Type':'application/json',Origin:'https://admin.tamao.com.br'};
 if(a)headers.Authorization='Bearer '+a.token;
 const response=await fetch(base+'/functions/v1/admin-ops',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 return {status:response.status,data:await response.json()};
};
const today=sql("select (clock_timestamp() at time zone 'America/Sao_Paulo')::date");
const month=today.slice(0,7)+'-01';
const report={action:'operating-expense-report',month,category:null,offset:0};
const expenseId=randomUUID();
const event=(payload,requestId=randomUUID())=>({action:'operating-expense-event',requestId,payload});
const obligation=event({kind:'record',expenseId,amountCents:10000,category:'software',competenceOn:month,dueOn:today,description:'Synthetic CI obligation, no real payment'});
assert.equal((await post(outsider,report)).status,403);
assert.equal((await post(finance,obligation)).status,403);
let r=await post(owner,obligation);
assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.recorded,true);assert.equal(r.data.cashMoved,false);
r=await post(owner,obligation);assert.equal(r.status,200);assert.equal(r.data.replayed,true);
r=await post(owner,{...obligation,payload:{...obligation.payload,amountCents:10001}});assert.equal(r.status,409);
const pay=()=>event({kind:'payment_declared',expenseId,paymentId:randomUUID(),amountCents:6000,paidOn:today,method:'pix',proofReference:'CI-expense-'+randomUUID()});
const first=pay(),second=pay();
const race=await Promise.all([post(owner,first),post(owner,second)]);
assert.deepEqual(race.map(x=>x.status).sort((a,b)=>a-b),[200,409],'concurrent declarations must not exceed obligation');
const winner=race[0].status===200?first:second;
r=await post(owner,winner);assert.equal(r.status,200);assert.equal(r.data.replayed,true);
r=await post(finance,{...report,category:'software'});
assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.totalCount,1);assert.equal(r.data.committedCents,10000);assert.equal(r.data.declaredPaidCents,6000);assert.equal(r.data.openCents,4000);assert.equal(r.data.bankVerified,false);
r=await post(finance,{...report,category:'taxes'});assert.equal(r.status,200);assert.equal(r.data.totalCount,0);
const history={action:'operating-expense-payments',expenseId,offset:0};
r=await post(finance,history);assert.equal(r.status,200);assert.equal(r.data.totalCount,1);assert.equal(r.data.rows[0].paymentId,winner.payload.paymentId);
const correct=event({kind:'payment_voided',expenseId,paymentId:winner.payload.paymentId,reason:'Synthetic correction, no bank transfer'});
assert.equal((await post(finance,correct)).status,403);
r=await post(owner,correct);assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.cashMoved,false);
r=await post(finance,history);assert.equal(r.status,200);assert.equal(r.data.rows[0].voided,true);
r=await post(owner,event({kind:'expense_voided',expenseId,reason:'Synthetic obligation corrected for CI'}));assert.equal(r.status,200);
r=await post(finance,report);assert.equal(r.status,200);assert.equal(r.data.committedCents,0);assert.equal(r.data.openCents,0);assert.equal(r.data.rows[0].voided,true);
assert.equal(financialCounts(),before,'expense declarations cannot change existing ledgers');
assert.equal(sql("select count(*) from platform_operating_expense_private.expenses"),'1');
assert.equal(sql("select count(*) from platform_operating_expense_private.payments"),'1');
assert.equal(sql("select count(*) from platform_operating_expense_private.corrections"),'2');
console.log('PASS: real disposable Auth/Edge/RPC, finance ACL, exact replay, concurrent partial payments, filtered totals, correction history and existing financial isolation.');
