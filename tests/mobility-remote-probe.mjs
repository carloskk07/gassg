import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';

// Exercise the actual Edge handler. The only mocked boundaries are Auth,
// PostgREST, the provider and the timer. No tokens or packets leave this VM.
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const edge=read('supabase/functions/mobility-push-registration/index.ts');
const domain=read('supabase/functions/_shared/domain.js');
const user='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';
const token='local.'+Buffer.from(JSON.stringify({sub:user,session_id:session})).toString('base64url')+'.test';
const endpoint='https://fcm.googleapis.com/fcm/send/only-this-synthetic-browser';
const digest=async value=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');
const endpointHash=await digest(endpoint);
let handler,task,wake,row,record,eligible=true,active=true,authorized=true,delayed,accepted=true,vanished=false;
let calls=0;
const sends=[],issues=[];
const response=data=>({data,error:null});
const admin={
 async rpc(name,args={}){
  try{
   if(name==='consume_api_quota')return response({allowed:true});
   if(name==='mobility_push_driver_eligible')return response(eligible);
   if(name==='merchant_push_test_credentials')return response({subject:'https://tamao.com.br',publicKey:'B'.repeat(87),privateKey:'S'.repeat(43)});
   assert.equal(args.p_driver,user);assert.equal(args.p_session,session);assert.equal(args.p_endpoint_hash,endpointHash);
   if(name==='mobility_push_device_is_active')return response(active);
   assert.equal(name,'mobility_push_probe');
   calls++;
   if(!eligible||!active)return response({});
   switch(args.p_action){
    case 'reserve':{
     if(row)return response({rateLimited:true});
     record=args.p_proof_hash;row={state:'waiting',requestedAt:new Date().toISOString()};
     return response({...row,endpoint,auth:'sensitive',probe_hash:record});
    }
    case 'claim':
     assert.equal(args.p_proof_hash,record);
     if(row.state!=='waiting')return response({});
     row.state='sending';
     return response({endpoint:vanished?endpoint+'-changed':endpoint,p256dh:'Q'.repeat(87),auth:'A'.repeat(22)});
    case 'accepted':case 'failed':
     if(row.state==='sending')row.state=args.p_action;
     return response({});
    case 'receipt':
     if(args.p_proof_hash!==record||row.state!=='accepted')return response({});
     row={...row,state:'received',context:args.p_context,receivedAt:new Date().toISOString()};
     return response(row);
    case 'result':return response({...row,endpoint,auth:'sensitive',proof_hash:record});
    case 'cancel':row.state='cancelled';return response(row);
    default:throw Error('unexpected operation');
   }
  }catch(e){issues.push(e);throw e;}
 }
};
const env={SUPABASE_URL:'https://unused.invalid',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test'};
const ctx=vm.createContext({
 Deno:{env:{get:key=>env[key]},serve:fn=>{handler=fn}},
 EdgeRuntime:{waitUntil:p=>{task=p}},
 createClient:(_,key)=>key===env.SUPABASE_ANON_KEY?{auth:{getUser:async t=>response({user:authorized&&t===token?
  {id:user,is_anonymous:false,email_confirmed_at:'2027-01-01'}:null})}}:admin,
 setTimeout:(fn,ms)=>{wake=fn;delayed=ms;},
 sendPushNotification:async(sub,notice,creds,opts)=>{sends.push({sub,notice,opts});return accepted;},
 URL,atob,TextDecoder,TextEncoder,crypto,Response,Request
});
vm.runInContext(domain.replace(/^export /gm,'')+'\n'+stripTypeScriptTypes(edge.replace(/^import .*;$/gm,'')),ctx);
async function run(action,extra={},expected=200,origin='https://tamao.com.br'){
 const req=new Request('https://unused.invalid/functions/v1/mobility-push-registration',{
  method:'POST',headers:{Authorization:'Bearer '+token,Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({action,endpoint,...extra})
 });
 const result=await handler(req);
 const text=await result.text();
 assert.equal(result.status,expected,action+' '+text.slice(0,90));
 assert.equal(result.headers.get('Cache-Control'),'no-store');
 assert.doesNotMatch(text,/sensitive|fcm\.googleapis|proof_hash|probe_hash|SSSSSSSS|QQQQQQQQ/);
 return JSON.parse(text);
}
await run('schedule-test',{},400);
await run('schedule-test',{confirm:true,userId:user},400);
await run('schedule-test',{confirm:true},403,'https://other.invalid');
authorized=false;await run('schedule-test',{confirm:true},401);authorized=true;
await run('schedule-test',{confirm:true,endpoint:'https://example.invalid/fcm/send/invalid-endpoint'},400);
assert.equal(calls,0);
eligible=false;
await run('subscribe',{keys:{p256dh:'Q'.repeat(87),auth:'A'.repeat(22)}},403);
await run('schedule-test',{confirm:true},409);eligible=true;
const schedule=()=>run('schedule-test',{confirm:true},202);
assert.equal((await schedule()).probe.state,'waiting');
assert.ok(delayed>=20000&&delayed<30000);assert.equal(sends.length,0);
await run('schedule-test',{confirm:true},429);
assert.equal((await run('cancel-test')).probe.state,'cancelled');
wake();await task;assert.equal(sends.length,0);
for(const change of ['revoked','eligibility','endpoint']){
 row=null;await schedule();
 active=change!=='revoked';eligible=change!=='eligibility';vanished=change==='endpoint';
 wake();await task;
 assert.equal(sends.length,0,change);
 active=eligible=true;vanished=false;
}
row=null;await schedule();wake();await task;
assert.equal(sends.length,1);
const {notice,sub,opts}=sends[0];
assert.equal(notice.kind,'mobility_probe');assert.equal(sub.endpoint,endpoint);
assert.equal(opts.ttl,60);assert.equal(await digest(notice.proof),record);
assert.deepEqual(Object.keys(notice).sort(),['body','kind','proof','tag','title','url']);
assert.doesNotMatch(JSON.stringify(notice),/11111111|22222222|gps|p256dh|@|request_id|endpoint/i);
assert.equal((await run('status')).probe.state,'accepted');
assert.equal((await run('status',{proof:crypto.randomUUID(),context:'no_window'})).received,false);
const report=await run('status',{proof:notice.proof,context:'no_window'});
assert.equal(report.received,true);assert.equal(report.probe.context,'no_window');
assert.equal(report.probe.state,'received');assert.ok(!JSON.stringify(report).includes(notice.proof));
assert.equal((await run('status',{proof:notice.proof,context:'visible'})).received,false);
row=null;accepted=false;await schedule();wake();await task;
assert.equal((await run('status')).probe.state,'failed');
assert.deepEqual(issues,[]);
console.log('PASS: opt-in probe handler, access, timing, cooldown, cancellation, revocation, no secret in response, one-time receipts and provider rejection');
