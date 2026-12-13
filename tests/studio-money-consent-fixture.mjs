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
