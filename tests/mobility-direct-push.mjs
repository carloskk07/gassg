import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';

// Actual handler, fresh in-memory VAPID pair, isolated service and network.
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const edge=read('supabase/functions/mobility-push-registration/index.ts');
const domain=read('supabase/functions/_shared/domain.js');
const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const vapid={publicKey:Buffer.from(await crypto.subtle.exportKey('raw',keys.publicKey)).toString('base64url'),
 privateKey:(await crypto.subtle.exportKey('jwk',keys.privateKey)).d,subject:'https://tamao.com.br'};
const challenge=crypto.randomUUID();
const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(challenge))).toString('hex');
const fixture=id=>({delivery_id:id,lease_token:crypto.randomUUID(),p256dh:'Q'.repeat(87),auth_secret:'A'.repeat(22),
 endpoint_url:'https://fcm.googleapis.com/fcm/send/isolated-subscription-'+id,request_id:'PRIVATE',
 expires_at:new Date(Date.now()+200000).toISOString()});
let handler,grant,claims=[],enabled=true;
const sent=[],resolutions=[],calls=[],errors=[];
const data=value=>({data:value,error:null});
class WebPushError extends Error{constructor(code){super('provider');this.statusCode=code;}}
const admin={
 async rpc(name,args){
  try{
   calls.push(name);
   if(name==='mobility_push_channel')return data({enabled});
   if(name==='merchant_push_public_config')return data({publicKey:vapid.publicKey,available:true,testMode:true});
   if(name==='consume_api_quota')return data({allowed:true});
   if(name==='mobility_push_consume_wake'){
    if(args.p_digest!==digest)return data({});
    const current=grant;grant=null;return data(current||{});
   }
   if(name==='mobility_push_claim_due'){assert.equal(args.p_limit,8);return data(claims);}
   const id=args.p_delivery_id;
   assert.equal(args.p_lease_token,claims.find(r=>r.delivery_id===id)?.lease_token);
   if(name==='mobility_push_direct_allowed')return id===9?{error:true}:data(id!==2);
   assert.equal(name,'mobility_push_resolve_delivery');
   resolutions.push(args);return data(id!==10);
  }catch(e){errors.push(e);throw e;}
 }
};
const env={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'server'};
const user={id:crypto.randomUUID(),email_confirmed_at:'2027-01-01',is_anonymous:false};
const token='fixture.'+Buffer.from(JSON.stringify({sub:user.id,session_id:crypto.randomUUID()})).toString('base64url')+'.test';
const context=vm.createContext({
 Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},
 createClient:(_,key)=>key==='anon'?{auth:{getUser:async t=>data({user:t===token?user:null})}}:admin,
 URL,atob,btoa,TextEncoder,TextDecoder,Request,Response,crypto,WebPushError,
 sendPushNotification:async(sub,notice,creds,options)=>{
  sent.push({sub,notice,creds,options});
  const id=Number(sub.endpoint.split('-').at(-1));
  if(id===5)throw new WebPushError(410);
  if(id===6)throw new WebPushError(503);
  if(id===7)throw new WebPushError(403);
  return id!==8;
 }
});
vm.runInContext(domain.replace(/^export /gm,'')+'\n'+stripTypeScriptTypes(edge.replace(/^import .*;$/gm,'')),context);
const request=async(headers,payload,status)=>{
 const res=await handler(new Request('https://test.invalid/functions/v1/mobility-push-registration',{
  method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(payload)
 }));
 const body=await res.text();
 assert.equal(res.status,status,body.slice(0,75));assert.equal(res.headers.get('Cache-Control'),'no-store');
 for(const term of [challenge,digest,vapid.privateKey,'fcm.googleapis','PRIVATE','QQQQQQQ'])assert.ok(!body.includes(term));
 return JSON.parse(body);
};
const wake=(status,extra={},payload={})=>request({'X-Tamao-Mobility-Wake':challenge,...extra},payload,status);
grant={...vapid,checkOnly:true};
await wake(401,{Origin:'https://tamao.com.br'});
await wake(401,{Authorization:'Bearer '+token});
await wake(400,{},{checkOnly:false});
await wake(401,{'X-Tamao-Mobility-Wake':'no'});
assert.equal(calls.length,0);
await wake(401,{'X-Tamao-Mobility-Wake':crypto.randomUUID()});
assert.deepEqual(await wake(200),{ok:true,check:true});
await wake(401);
grant={...vapid,privateKey:'A'.repeat(43),checkOnly:true};
await wake(503);
assert.ok(calls.every(n=>n==='mobility_push_consume_wake'));
assert.equal(sent.length,0,'a check can neither lease nor dispatch');
claims=[1,2,3,4,5,6,7,8].map(fixture);
claims[2].expires_at=new Date(0).toISOString();
claims[3].endpoint_url='https://invalid.example/unapproved-recipient-test';
grant={...vapid,checkOnly:false};
assert.deepEqual(await wake(200),{ok:true});
assert.equal(sent.length,5);
for(const {sub,notice,creds,options} of sent){
 assert.equal(creds.privateKey,vapid.privateKey);
 assert.equal(options.urgency,'high');assert.equal(options.ttl,90);
 assert.ok(sub.endpoint.startsWith('https://fcm.googleapis.com/fcm/send/'));
 assert.deepEqual(Object.keys(notice).sort(),['body','kind','tag','title','url']);
 assert.equal(notice.kind,'mobility_request');assert.equal(notice.url,'/?mobility=1#mobility');
 assert.doesNotMatch(JSON.stringify(notice),/PRIVATE|driver_id|@|QQQQQQ|endpoint|gps|address|request_id/i);
}
const outcomes=()=>resolutions.sort((a,b)=>a.p_delivery_id-b.p_delivery_id).map(r=>r.p_outcome);
assert.deepEqual(outcomes(),['provider_accepted','expired','expired','failed','gone','retry','failed','gone']);
claims=[9,10].map(fixture);grant={...vapid,checkOnly:false};
await wake(503);
assert.equal(sent.length,6,'failed authorization RPC must not reach provider');
assert.equal(outcomes()[8],'retry');
assert.ok(!calls.some(n=>n.startsWith('merchant_')),'ride delivery did not invoke merchant RPCs');
for(enabled of [true,false]){
 const cfg=await request({Authorization:'Bearer '+token,Origin:'https://tamao.com.br'},{action:'config'},200);
 assert.equal(cfg.senderEnabled,enabled);
 assert.equal(cfg.testMode,!enabled,'merchant test mode is unrelated to driver delivery');
}
assert.deepEqual(errors,[]);
console.log('PASS: ride push, one-use check, real VAPID pair, authentication, opt-in, stale calls, retries, revocation and privacy');
