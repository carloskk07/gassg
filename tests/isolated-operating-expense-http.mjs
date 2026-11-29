import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startOwnerLocalDemo} from '../scripts/owner-local-demo-server.mjs';
import {randomUUID,createHash} from 'node:crypto';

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
 const session=await login.json();
 return {id:user.id,token:session.access_token,session};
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


// Authenticate using the existing local-only frontend rehearsal server.
// Actual Chrome DOM, local Auth, local Edge and actual canonical database.
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
// The real portal lazily loads its pinned SDK from jsDelivr. Browser egress
// remains blocked; fetch only this public immutable artifact in the runner,
// verify the same SRI as production, and fulfill the exact request locally.
const sdkUrl='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
const sdkSri='sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok';
const sdk=execFileSync('curl',['--fail','--silent','--show-error','--location','--retry','4','--retry-all-errors','--retry-delay','1','--connect-timeout','10','--max-time','60',sdkUrl],{maxBuffer:8*1024*1024,timeout:330000});
assert.equal('sha384-'+createHash('sha384').update(sdk).digest('base64'),sdkSri,'Pinned browser SDK integrity');
console.log('ERP browser: pinned Supabase SDK integrity verified; browser egress remains denied.');
const demo=await startOwnerLocalDemo({api:base,anon,customer:outsider,merchant:finance,admin:owner});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-expense-browser-'));
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking',
 '--disable-component-update','--no-first-run','--no-default-browser-check',
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
 '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
 '--window-size=1280,900','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
let ws;
try{
 let target;
 for(let i=0;i<100&&!target;i++){
  try{
   const port=fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];
   const list=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json());
   target=list.find(t=>t.type==='page');
  }catch{}
  if(!target)await sleep(200);
 }
 assert.ok(target,'Chrome unavailable');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('CDP connection timeout')),5000);
  ws.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});
  ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('CDP connection failed'))},{once:true});
 });
 let seq=0;const pending=new Map();
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},30000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
 ws.addEventListener('message',e=>{
  const msg=JSON.parse(String(e.data));
  if(msg.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});
  if(msg.method==='Fetch.requestPaused'){
   if(msg.params.request.url===sdkUrl&&msg.params.request.method==='GET'){
    void send('Fetch.fulfillRequest',{requestId:msg.params.requestId,responseCode:200,responseHeaders:[
     {name:'Content-Type',value:'application/javascript; charset=utf-8'},
     {name:'Access-Control-Allow-Origin',value:'*'},
     {name:'Cache-Control',value:'no-store'}
    ],body:sdk.toString('base64')}).catch(()=>{});
    return;
   }
   const u=new URL(msg.params.request.url);
   const allowed=u.protocol==='http:'&&u.hostname==='127.0.0.1'&&['4179','4180','4181','54321'].includes(u.port);
   void send(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId:msg.params.requestId}:{requestId:msg.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});
  }
  if(pending.has(msg.id)){
   const p=pending.get(msg.id);pending.delete(msg.id);clearTimeout(p.timer);
   if(msg.error)p.reject(Error('CDP error '+msg.error.message));else p.resolve(msg.result);
  }
 });
 const ev=async expression=>{
  const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(r.exceptionDetails)throw Error('Browser evaluation failed: '+r.exceptionDetails.text);
  return r.result?.value;
 };
 const wait=async(expression,label)=>{
  const end=Date.now()+60000;
  while(Date.now()<end){try{if(await ev(expression))return}catch{}await sleep(250)}
  // Disposable status only: never serialize sessions, tokens, storage or data.
  let diagnostic={};
  try{diagnostic=await ev("({readyState:document.readyState,route:location.pathname+location.hash,requested:typeof adminRuntime!=='undefined'&&adminRuntime.requested,status:typeof adminRuntime!=='undefined'?adminRuntime.status:null,sdk:typeof globalThis.supabase?.createClient==='function',app:!!document.querySelector('#app'),error:typeof adminRuntime!=='undefined'?String(adminRuntime.error||'').slice(0,180):null})")}catch{}
  throw Error('Admin browser timeout: '+label+' '+JSON.stringify(diagnostic));
 };
 const has=selector=>'!!document.querySelector('+JSON.stringify(selector)+')';
 const contains=value=>'document.body.innerText.includes('+JSON.stringify(value)+')';
 const section='section[aria-label="Despesas operacionais"]';
 const button=async label=>{
  const find='[...document.querySelectorAll('+JSON.stringify(section+' button')+')].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
  await wait('!!('+find+')&&!('+find+').disabled','button '+label);
  await ev('('+find+').click()');
 };
 const fill=async(id,value)=>{
  const selector='#expense-'+id;
  await wait(has(selector),'field '+id);
  await ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}));})()');
 };
 const open=async()=>{
  await wait('typeof adminReady==="function"&&adminReady()&&adminCurrentRole()==="superadmin"','real authenticated Admin');
  assert.equal(await ev('adminRuntime.session.user.id'),owner.id);
  await ev('adminSetSection("finance")');
  await wait(has('#admin-finance-switch-expenses'),'expense navigation');
  await ev('document.querySelector("#admin-finance-switch-expenses").click()');
  await wait(has(section),'expense workspace');
 };
 await send('Page.enable');await send('Runtime.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:'http*://*',requestStage:'Request'}]});
 await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
 await send('Page.navigate',{url:demo.roles.find(r=>r.role==='admin').url});
 await open();
 await wait(has('#expense-description'),'real owner report');
 for(const width of [360,390,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
  await wait('window.innerWidth==='+width,'viewport '+width);
  assert.equal(await ev('document.documentElement.scrollWidth<=window.innerWidth+1'),true,'horizontal overflow '+width);
 }
 const description='ERP browser CI '+randomUUID();
 await fill('category','software');await fill('amount','100,00');
 await fill('competence',month);await fill('due',today);await fill('description',description);
 // Let the real local server commit, then simulate the response being lost.
 await ev("(()=>{const original=globalThis.chamaFetch;globalThis.chamaFetch=async(input,init,...rest)=>{const r=await original(input,init,...rest);if(String(input).endsWith('/functions/v1/admin-ops')&&JSON.parse(init?.body||'{}').action==='operating-expense-event'){if(!r.ok)throw Error('Local write rejected');throw Error('Synthetic lost ACK after local commit')}return r;}})()");
 await button('Registrar obrigação');
 await wait(contains('Registro aguardando confirmação')+'&&'+contains('Sem confirmação'),'lost ACK');
 assert.equal(sql("select count(*) from platform_operating_expense_private.expenses where description="+q(description)),'1');
 await send('Page.reload',{ignoreCache:true});
 await wait('document.readyState==="complete"&&typeof adminReady==="function"&&adminReady()','reload');
 await open();
 await wait(contains('Solicitação anterior recuperada'),'same-tab pending recovery');
 await button('Repetir a mesma solicitação');
 await wait(contains(description)+'&&'+contains('Registro confirmado')+'&&'+has('#expense-description'),'replayed report');
 assert.equal(sql("select count(*) from platform_operating_expense_private.expenses where description="+q(description)),'1');
 const id=sql("select expense_id from platform_operating_expense_private.expenses where description="+q(description));
 const history=async()=>{
  const find='[...document.querySelectorAll(".admin-managerial-row")].find(r=>r.textContent.includes('+JSON.stringify(description)+'))?.querySelector("button")';
  await wait('!!('+find+')','history link');
  await ev('('+find+').click()');
 };
 await history();await wait(has('#expense-paymentAmount'),'payment form');
 await fill('paymentAmount','40,00');await fill('paidOn',today);
 await fill('method','pix');await fill('reference','CI-browser-'+randomUUID());
 await button('Declarar pagamento externo');
 await wait(has('#expense-description')+'&&'+contains('Registro confirmado'),'payment declaration');
 const payment=sql("select payment_id from platform_operating_expense_private.payments where expense_id="+q(id)+"::uuid");
 assert.match(payment,/^[0-9a-f-]{36}$/);
 await history();await wait(has('#expense-paymentId'),'payment correction form');
 await fill('paymentId',payment);await fill('reason','Synthetic browser payment correction');
 await button('Corrigir pagamento');
 await wait(has('#expense-description')+'&&'+contains('Registro confirmado'),'payment correction');
 await history();await wait(has('#expense-reason')+'&&'+contains('Corrigir despesa'),'expense correction form');
 await fill('reason','Synthetic browser expense correction');await button('Corrigir despesa');
 await wait(has('#expense-description')+'&&'+contains('Registro confirmado'),'expense correction');
 assert.equal(sql("select count(*) from platform_operating_expense_private.corrections where expense_id="+q(id)+"::uuid"),'2');
 await fill('category-filter','taxes');
 await wait(contains('Nenhuma despesa registrada nesta competência'),'empty category');
 await fill('category-filter','software');await wait(contains(description),'software category');
 await button('Exportar resumo CSV');
 const filename='tamao-despesas-'+month.slice(0,7)+'-software.csv';
 for(let i=0;i<40&&!fs.existsSync(path.join(dir,filename));i++)await sleep(250);
 const csv=fs.readFileSync(path.join(dir,filename),'utf8');
 assert.match(csv,/operating_expense_report_v1;/);
 assert.ok(!csv.includes(description),'summary excludes individual descriptions');
 assert.equal(financialCounts(),before,'browser changes must not touch existing ledgers');
 console.log('PASS: authenticated real Chrome Admin, responsive layout, lost ACK reload, exact replay, payments, corrections and CSV. No production data.');
}finally{
 ws?.close();child.kill('SIGTERM');
 await Promise.race([new Promise(resolve=>child.once('exit',resolve)),sleep(2000)]);
 if(child.exitCode===null)child.kill('SIGKILL');
 await demo.close();
 fs.rmSync(dir,{recursive:true,force:true});
}
