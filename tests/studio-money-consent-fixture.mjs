// Emits DML only for the disposable, rolled-back SQL test. Never applies it.
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {reviewStudioOfferBatch,exportReviewedStudioBatch} from '../scripts/studio-money-release-v1.mjs';
const plan={schema:'studio_prices_v1',reference:'synthetic-test',selected:MONEY_PRODUCTS.filter(p=>p.delivery==='server').map(p=>p.key),overrides:{},tiers:[],
 costs:{providerBps:99,fixed:0,taxBps:150,refundBps:100,inviterBps:200,minimum:1,extra:5,planner:5,suite:10}};
const details={seller:"Teste d'Exemplo",support:'teste@example.invalid',delivery:'Teste de entrega.',privacy:'Teste de guarda.',cancellation:'Teste de cancelamento.',policyVersion:'p1',termsVersion:'t1'};
const {digest}=await reviewStudioOfferBatch(plan,details);
const {sql}=await exportReviewedStudioBatch(plan,details,digest);
if(!sql.includes('\nbegin;\n')||!sql.endsWith('commit;\n'))throw Error('TRANSACTION_BOUNDARY');
const body=sql.split('\nbegin;\n')[1].slice(0,-8);
process.stdout.write("do $$ begin if current_setting('tamao.money_disposable',true) is distinct from 'rollback' then raise exception 'DISPOSABLE_ONLY'; end if; end $$;\n"+body);
 // Two genuine ZIPs from the same generator used by the commercial server.
 for(const key of ['studio_micro_dividir_conta','studio_micro_comprimir_pdf']){
 const {prepareStudioOfflinePackage}=await import('../scripts/studio-offline-package-v1.mjs');
 const p=await prepareStudioOfflinePackage(key,{tool:key.slice('studio_micro_'.length).replaceAll('_','-')});
 const manifest=JSON.stringify({schema:'studio_sector_server_package_v1',productKey:key,version:'v1',files:p.manifest});
 const bytes=Buffer.from(await p.files[0].blob.arrayBuffer()).toString('base64');
 const payload=Buffer.from(JSON.stringify({manifest,files:[bytes]})).toString('hex');
 process.stdout.write("create temporary table if not exists offline_sample(sha text primary key, payload jsonb,sku text unique) on commit drop;\n"+
   "insert into pg_temp.offline_sample values ('"+p.sha256+"',convert_from(decode('"+payload+"','hex'),'UTF8')::jsonb,'"+key+"') on conflict do nothing;\n");
 }
