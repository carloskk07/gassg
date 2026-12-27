// Run the actual Edge handler with local test doubles. No live credentials,
// network calls or database writes. A valid client JWT cannot authorize cron.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {enforceApiQuota} from '../supabase/functions/_shared/studio-publica-quota-v1.mjs';
import {sha256Hex,readJsonBody,DomainError} from '../supabase/functions/_shared/domain.js';
import {verifyPremiumPlatformAccount} from '../supabase/functions/_shared/studio-premium-platform-account-candidate-v1.mjs';
import {publicaRuntime} from '../supabase/functions/_shared/studio-publica-runtime-v1.mjs';
const source=readFileSync(new URL('../supabase/functions/studio-publica-recovery/index.ts',import.meta.url),'utf8');
const entry=stripTypeScriptTypes(source.replace(/^import .+;$/gm,''));
let quota=true,quotas=0,handler,consumed=false,enabled=true,attempts=0,batches=0,dbFailure=false;
const token='a'.repeat(64),digest=await sha256Hex(token);
const env={SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture'};
const Deno={env:{get:key=>key==='STUDIO_PUBLICA_RECOVERY_ENABLED'?(enabled===undefined?undefined:String(enabled)):env[key]},serve:fn=>{handler=fn;}};
const createClient=()=>({rpc:async(name,args)=>{
 if(name==='consume_hashed_api_quota'){
  assert.ok(consumed);quotas++;
  assert.equal(args.p_key_hash,await sha256Hex('fixture:studio-publica-v1:dispatch'));
  assert.equal(args.p_action_name,'studio-publica-recovery-v1');
  assert.equal(args.p_limit,2);assert.equal(args.p_window_seconds,60);
  return {data:{allowed:quota},error:null};
 }
 attempts++;assert.equal(name,'studio_publica_dispatch_consume_v1');assert.deepEqual(Object.keys(args),['p_ticket_sha']);
 if(dbFailure)throw Error('private data');
 if(consumed||args.p_ticket_sha!==digest)return {data:false,error:null};
 consumed=true;return {data:true,error:null};
}});
const runPublicaRecoveryBatch=async options=>{
 assert.equal(consumed,true);assert.equal(options.enabled,true);
 if(!options.enabled)return {state:'disabled'};
 batches++;return {state:'completed',checked:2,secret:'private data'};
};
const blocked=()=>{throw Error('unexpected request');};
const instantiate=new Function('publicaRuntime','Deno','createClient','sha256Hex','enforceApiQuota','readJsonBody','DomainError','runPublicaRecoveryBatch','readMercadoPagoJson','verifyPremiumPlatformAccount','fetch',entry).bind(null,publicaRuntime);
instantiate(Deno,createClient,sha256Hex,enforceApiQuota,readJsonBody,DomainError,runPublicaRecoveryBatch,blocked,blocked,blocked);
async function check(headers,status,method='POST',body='{}'){
 const response=await handler(new Request('https://example.invalid/job',{method,headers,body:method==='POST'?body:undefined}));
 assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'no-store');
 const result=await response.text();
 for(const key of ['private data',token,digest,'checked','ownerId','orderId'])assert.ok(!result.includes(key));
 return JSON.parse(result);
}
const auth={'X-Tamao-Publica-Ticket':token};
await check(auth,405,'GET');await check({},403);await check({'X-Tamao-Publica-Ticket':'wrong'},403);
await check({...auth,Origin:'https://admin.tamao.com.br'},403);await check({...auth,Authorization:'Bearer arbitrary'},403);
assert.equal(attempts,0);assert.equal(batches,0);
await check({'X-Tamao-Publica-Ticket':'b'.repeat(64)},403);assert.equal(batches,0);
dbFailure=true;await check(auth,503);dbFailure=false;assert.equal(batches,0);
assert.equal(quotas,0);
for(const [body,status] of [['{"orderId":1}',400],['[]',400],['{',400],[' '.repeat(65)+'{}',413]]){
 consumed=false;await check(auth,status,'POST',body);assert.equal(batches,0);assert.ok(consumed);
}
consumed=false;quota=false;await check(auth,429);assert.equal(batches,0);quota=true;
consumed=false;await check(auth,200);await check(auth,403);assert.equal(batches,1);
const previousAttempts=attempts;
consumed=false;enabled=false;await check(auth,503);assert.equal(batches,1);
assert.equal(attempts,previousAttempts);assert.equal(consumed,false);
// Missing runtime setting delegates to the one-use database grant exclusively
// on the official deployment. Overrides and lookalike hosts must fail closed.
const boot=url=>{
 env.SUPABASE_URL=url;
 instantiate(Deno,createClient,sha256Hex,enforceApiQuota,readJsonBody,DomainError,runPublicaRecoveryBatch,blocked,blocked,blocked);
};
const official='https://lgugwujpunhslavewffd.supabase.co';
enabled=undefined;
await check(auth,503);
boot(official+'.example.invalid');await check(auth,503);
boot(official);
for(const flag of [false,'','1','TRUE']){enabled=flag;await check(auth,503);}
assert.equal(attempts,previousAttempts);assert.equal(consumed,false);
enabled=undefined;
await check({'X-Tamao-Publica-Ticket':'b'.repeat(64)},403);
assert.equal(batches,1);assert.equal(consumed,false);
await check(auth,200);await check(auth,403);assert.equal(batches,2);
// Only a valid ticket can see the failure category. Exercise the real
// receiver verification with fake settings and local responses.
const unavailable=async options=>{await options.verifyAccount();return {state:'unavailable'};};
let httpStatus=403;
const fakeFetch=async(input,init)=>{
 assert.equal(input,'https://api.mercadolibre.com/users/me');assert.equal(init.method,'GET');
 if(!httpStatus)throw Error('private data');
 return new Response('private data',{status:httpStatus});
};
instantiate(Deno,createClient,sha256Hex,enforceApiQuota,readJsonBody,DomainError,unavailable,blocked,verifyPremiumPlatformAccount,fakeFetch);
const diagnostic=async stage=>{
 consumed=false;
 assert.deepEqual(await check(auth,503),{ok:false,newChargesCreated:0,stage});
 assert.deepEqual(await check(auth,403),{ok:false});
};
for(const override of ['false','0','','TRUE']){
 env.STUDIO_PREMIUM_PROVIDER_READ_ENABLED=override;
 await diagnostic('reader_disabled');
}
delete env.STUDIO_PREMIUM_PROVIDER_READ_ENABLED;
await diagnostic('receiver_config');
for(const url of [undefined,'https://example.invalid',official+'.example.invalid']){
 const test=publicaRuntime(key=>key==='SUPABASE_URL'?url:env[key]);
 for(const key of ['STUDIO_PREMIUM_PROVIDER_READ_ENABLED','STUDIO_PUBLICA_ROUTE_ENABLED','STUDIO_PUBLICA_SALES_ENABLED'])assert.equal(test.enabled(key),false);
 assert.equal(test.receiverEnv('STUDIO_PREMIUM_PROVIDER_READ_ENABLED'),'false');
 assert.equal(test.receiverEnv('MERCADOPAGO_ACCESS_TOKEN'),undefined);
}
env.STUDIO_PREMIUM_PROVIDER_READ_ENABLED='true';
await diagnostic('receiver_config');
delete env.STUDIO_PREMIUM_PROVIDER_READ_ENABLED;
env.MERCADOPAGO_PLATFORM_SELLER_ID='12345';env.MERCADOPAGO_ACCESS_TOKEN='APP_USR-'+'x'.repeat(25);
await diagnostic('receiver_http_403');
httpStatus=0;await diagnostic('receiver_network');
httpStatus=200;await diagnostic('receiver_identity');
console.log('PUBLICA_PRIVATE_JOB_OK: scoped tickets, denied browser JWTs, one-use authorization, closed gate, no output leaks');
