// Disposable database proof, never a production migration or PSP operation.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_SECTOR_RACE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const db='studio_sector_ci_'+randomUUID().replaceAll('-','');
const schema='studio_sector_ci', prefix=schema+'.studio_sector_proof_';
const params=database=>['--host=127.0.0.1','--port=54322','--username=postgres','--dbname='+database,'--no-psqlrc','-v','ON_ERROR_STOP=1','-qAt'];
const env={...process.env,PGPASSWORD:'postgres',PGOPTIONS:'-c statement_timeout=20000 -c lock_timeout=12000'};
const run=(sql,database=db)=>execFileSync('psql',[...params(database),'-c',sql],{env,encoding:'utf8',timeout:25000}).trim();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function concurrent(sql,app='studio_sector_race'){
 return new Promise((resolve,reject)=>{
  const child=spawn('psql',[...params(db),'-c',sql],{env:{...env,PGAPPNAME:app},stdio:['ignore','pipe','pipe']});
  let out='',err='';const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('psql race timeout'));},27000);
  child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);resolve({code,out:out.trim(),err:err.trim()});});
 });
}
const q=s=>"'"+s+"'",key='studio_suite_restaurante',resource='suite:restaurante',owner=randomUUID(),offer=randomUUID(),digest='a'.repeat(64);
const tx=(s,terminal='commit')=>'begin; '+s+'; select pg_sleep(0.25); '+terminal+';';
function fixture({payment=randomUUID(),ownerId=owner,withReceipt=true}={}){
 const id=randomUUID();run('insert into '+prefix+'orders values('+[id,ownerId,key,offer,'t1'].map(q).join(',')+',990)');
 if(withReceipt)run('insert into '+prefix+'receipts values('+[id,payment].map(q).join(',')+",true,true,'confirmed',990,0); insert into "+prefix+'grants values('+[id,payment,resource,'2099-01-01'].map(q).join(',')+',false)');
 return {id,ownerId,payment};
}
const use=(f,req,action,hash=null)=>'select '+prefix+'transition('+[f.id,f.ownerId,key,resource,req,action].map(q).join(',')+','+(hash===null?'null':q(hash))+')';
const successful=rs=>{assert.ok(rs.every(r=>r.code===0),JSON.stringify(rs));return rs.map(r=>r.out).sort();};
const count=(f,state)=>Number(run('select count(*) from '+prefix+'uses where order_id='+q(f.id)+' and state='+q(state)));
async function waitFor(app,condition){
 for(let i=0;i<50;i++){if(run('select count(*) from pg_stat_activity where application_name='+q(app)+' and '+condition)==='1')return;await sleep(40);}
 throw Error('Expected independent PostgreSQL wait state not observed: '+app);
}
let created=false;
try{
 run('create database '+db,'postgres');created=true;
 // Reuse the exact SQL function and constraints from the rollback proof.
 // Only table lifetime and namespace change, inside a dedicated disposable DB.
 const source=readFileSync(new URL('./sql/studio-sector-reservation-transaction-candidate.sql',import.meta.url),'utf8');
 const begin=source.indexOf('create temp table studio_sector_proof_orders('),end=source.indexOf('\ndo $proof$');
 assert.ok(begin>=0&&end>begin);
 const original=source.slice(begin,end);
 const ddl=original.replaceAll('create temp table studio_sector_proof_', 'create table '+prefix).replaceAll(' on commit drop','').replaceAll('pg_temp.',schema+'.');
 assert.equal((ddl.match(/create table studio_sector_ci\.studio_sector_proof_/g)||[]).length,4);
 assert.equal((ddl.match(/create function studio_sector_ci\.studio_sector_proof_transition/g)||[]).length,1);
 assert.doesNotMatch(ddl,/pg_temp\.|create temp table|on commit drop/i);
 run('create schema '+schema+'; '+ddl);
 // Concurrent replays of the same request must reserve once.
 const a=fixture(),r1=randomUUID();
 assert.deepEqual(successful(await Promise.all([concurrent(tx(use(a,r1,'reserve'))),concurrent(tx(use(a,r1,'reserve')))])),['already_reserved','reserved']);
 assert.equal(count(a,'reserved'),1);
 assert.deepEqual(successful(await Promise.all([concurrent(tx(use(a,r1,'complete',digest))),concurrent(tx(use(a,r1,'complete',digest)))])),['already_completed','completed']);
 assert.equal(count(a,'completed'),1);
 // Two different requests racing for one package.
 const b=fixture(),b1=randomUUID(),b2=randomUUID();
 assert.deepEqual(successful(await Promise.all([concurrent(tx(use(b,b1,'reserve'))),concurrent(tx(use(b,b2,'reserve')))])),['insufficient_units','reserved']);
 assert.equal(count(b,'reserved'),1);
 // A request identifier cannot be reused for a different order.
 const c=fixture(),d=fixture(),same=randomUUID();
 const crossed=successful(await Promise.all([concurrent(tx(use(c,same,'reserve'))),concurrent(tx(use(d,same,'reserve')))]));
 assert.ok(crossed.includes('reserved')&&(crossed.includes('conflict')||crossed.includes('idempotency_conflict')),JSON.stringify(crossed));
 assert.equal(count(c,'reserved')+count(d,'reserved'),1);
 // The same PSP payment cannot be assigned to two different orders.
 const e=fixture({withReceipt:false}),f=fixture({withReceipt:false}),payment=randomUUID();
 const receipt=o=>'insert into '+prefix+'receipts values('+[o.id,payment].map(q).join(',')+",true,true,'confirmed',990,0)";
 const duplicate=await Promise.all([concurrent(tx(receipt(e))),concurrent(tx(receipt(f)))]);
 assert.equal(duplicate.filter(r=>r.code===0).length,1);
 assert.match(duplicate.find(r=>r.code!==0).err,/duplicate key value violates unique constraint/);
 assert.equal(run('select count(*) from '+prefix+'receipts where provider_payment_id='+q(payment)),'1');
 // Observe actual lock contention, not just two promises scheduled together.
 // A rolled-back reservation cannot consume the package or persist its request.
 const g=fixture(),g1=randomUUID(),g2=randomUUID();
 const rollback=concurrent('begin; '+use(g,g1,'reserve')+'; select pg_sleep(3); rollback;','studio_sector_rollback_holder');
 await waitFor('studio_sector_rollback_holder',"wait_event='PgSleep'");
 const retry=concurrent(tx(use(g,g2,'reserve')),'studio_sector_rollback_waiter');
 await waitFor('studio_sector_rollback_waiter',"wait_event_type='Lock'");
 const [rolled,retried]=await Promise.all([rollback,retry]);
 assert.equal(rolled.code,0);assert.equal(retried.code,0);assert.equal(retried.out,'reserved');
 assert.equal(run('select count(*) from '+prefix+'uses where request_id='+q(g1)),'0');assert.equal(count(g,'reserved'),1);
 // Refund locks the same order before modifying the receipt. Completion waits,
 // re-reads the receipt after the refund commits, then refuses to consume.
 const h=fixture(),h1=randomUUID();assert.equal(run(use(h,h1,'reserve')),'reserved');
 const refund=concurrent('begin; select id from '+prefix+'orders where id='+q(h.id)+' for update; update '+prefix+"receipts set state='revoked',reversed_cents=990 where order_id="+q(h.id)+'; select pg_sleep(3); commit;','studio_sector_refund_holder');
 await waitFor('studio_sector_refund_holder',"wait_event='PgSleep'");
 const complete=concurrent(tx(use(h,h1,'complete',digest)),'studio_sector_refund_waiter');
 await waitFor('studio_sector_refund_waiter',"wait_event_type='Lock'");
 const [refunded,denied]=await Promise.all([refund,complete]);assert.equal(refunded.code,0);assert.equal(denied.code,0);assert.equal(denied.out,'reversed');assert.equal(count(h,'completed'),0);assert.equal(count(h,'reserved'),1);
 assert.equal(run(use(h,h1,'release')),'released');assert.equal(count(h,'released'),1);
 // Release and completion cannot both commit a terminal state.
 const i=fixture(),i1=randomUUID();assert.equal(run(use(i,i1,'reserve')),'reserved');
 const terminal=successful(await Promise.all([concurrent(tx(use(i,i1,'release'))),concurrent(tx(use(i,i1,'complete',digest)))]));
 assert.ok(JSON.stringify(terminal)===JSON.stringify(['completed','invalid_transition'])||JSON.stringify(terminal)===JSON.stringify(['invalid_transition','released']),JSON.stringify(terminal));
 assert.equal(count(i,'completed')+count(i,'released'),1);assert.equal(count(i,'reserved'),0);
 console.log('STUDIO_SECTOR_CONCURRENCY_OK: 7 independent-connection scenarios; observed PostgreSQL lock waits, rollback, refund and single-use invariants');
}finally{
 if(created)run('drop database '+db+' with (force)','postgres');
}
