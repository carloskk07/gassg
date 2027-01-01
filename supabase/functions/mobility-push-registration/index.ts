import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {sendPushNotification,WebPushError} from "npm:@mmmike/web-push@1.0.1/send";
import {readJsonBody,enforceApiQuota,DomainError} from "../_shared/domain.js";

// Device enrollment, driver-requested self-test and one-time database wake-ups for rides only.
// All session and eligibility checks are server-side, using a real Auth user.
const URL_BASE=Deno.env.get("SUPABASE_URL")??"";
const pub=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")??"{}");
const sec=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
const PUBLIC_KEY=pub.default??Deno.env.get("SUPABASE_ANON_KEY")??"";
const SERVICE_KEY=sec.default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const ORIGINS=new Set(["https://tamao.com.br"]);
const B64=/^[A-Za-z0-9_-]+$/;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// getUser() already verifies the JWT. Decode only the session identity and
// never trust session_id from a browser-supplied JSON body.
function authenticatedSessionId(token:string,userId:string):string|null{
 try{
  const parts=token.split(".");
  if(parts.length!==3||!parts[1]||parts[1].length>8192)return null;
  const b64=parts[1].replace(/-/g,"+").replace(/_/g,"/");
  const claims=JSON.parse(atob(b64+"=".repeat((4-b64.length%4)%4)));
  return claims.sub===userId&&typeof claims.session_id==="string"&&
    UUID.test(claims.session_id)?claims.session_id:null;
 }catch{return null}
}
function allowed(origin:string|null){
 return !origin||ORIGINS.has(origin)||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
function respond(body:unknown,status:number,origin:string|null){
 return new Response(JSON.stringify(body),{status,headers:{
  "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",
  "Vary":"Origin","X-Content-Type-Options":"nosniff",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"authorization, apikey, content-type",
  ...(origin&&allowed(origin)?{"Access-Control-Allow-Origin":origin}:{})
 }});
}
function fail(error:string,status:number,origin:string|null){
 return respond({error},status,origin);
}
function endpointValid(value:unknown):value is string{
 if(typeof value!=="string"||value.length<40||value.length>2048)return false;
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.hash||u.port)return false;
  const host=u.hostname.toLowerCase();
  return (host==="fcm.googleapis.com"&&u.pathname.startsWith("/fcm/send/"))||
   host==="updates.push.services.mozilla.com"||
   host==="web.push.apple.com"||
   /^[-a-z0-9]+\.push\.apple\.com$/.test(host)||
   /^[-a-z0-9.]+\.notify\.windows\.com$/.test(host);
 }catch{return false}
}
function keyValid(value:unknown,minimum:number,maximum:number){
 return typeof value==="string"&&value.length>=minimum&&value.length<=maximum&&B64.test(value);
}
async function hash(endpoint:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
// One test, initiated on this device. A provider acknowledgement is not a receipt.
function adminClient(){
 return createClient(URL_BASE,SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
}
type Admin=ReturnType<typeof adminClient>;
type Device={p_driver:string;p_session:string;p_endpoint_hash:string};
type ProbeStatus={state?:string;context?:string;requestedAt?:string;receivedAt?:string};
function publicProbe(row:ProbeStatus|null){
 if(!row?.state||!["waiting","sending","cancelled","accepted","failed","expired","received"].includes(row.state))return null;
 return {state:row.state,requestedAt:row.requestedAt??null,
  receivedAt:row.receivedAt??null,context:row.context??null};
}
async function sendDeviceProbe(admin:Admin,device:Device,proof:string,digest:string){
 const args={...device,p_proof_hash:digest};
 let outcome="failed";
 try{
  // The driver can close the window, cancel the test, or sign out. Check the
  // live device, eligibility and consent again immediately before sending.
  await new Promise(resolve=>setTimeout(resolve,20200));
  const {data:creds,error:unavailable}=await admin.rpc("merchant_push_test_credentials");
  if(unavailable||!keyValid(creds?.publicKey,87,87)||!keyValid(creds?.privateKey,43,43)||
    creds?.subject!=="https://tamao.com.br")return;
  const {data:sub,error}=await admin.rpc("mobility_push_probe",{...args,p_action:"claim"});
  if(error||!endpointValid(sub?.endpoint)||!keyValid(sub?.p256dh,75,120)||!keyValid(sub?.auth,15,70)||
    await hash(sub.endpoint)!==device.p_endpoint_hash)return;
  const notice={kind:"mobility_probe",proof,title:"TAMÃO · Teste de mobilidade",
   body:"Teste de aviso solicitado neste aparelho.",tag:"tamao-mobility-probe",url:"/?mobility=1#mobility"};
  const accepted=await sendPushNotification({
   endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}
  },notice,{publicKey:creds.publicKey,privateKey:creds.privateKey,subject:creds.subject},
   {ttl:60,urgency:"normal",timeoutMs:8000});
  if(accepted)outcome="accepted";
 }catch{/* Never log a subscription or retry a single manual test. */}
 finally{
  try{await admin.rpc("mobility_push_probe",{...args,p_action:outcome});}
  catch{/* Unknown results expire. A retry requires another explicit request. */}
 }
}
async function probeAction(admin:Admin,device:Device,body:Record<string,unknown>,origin:string|null){
 if(body.action==="schedule-test"){
  if(body.confirm!==true||Object.keys(body).some(k=>!["action","endpoint","confirm"].includes(k)))
   return fail("INVALID_REQUEST",400,origin);
  const background=(globalThis as typeof globalThis & {
   EdgeRuntime?:{waitUntil(task:Promise<unknown>):void}
  }).EdgeRuntime;
  if(typeof background?.waitUntil!=="function")return fail("TEST_UNAVAILABLE",503,origin);
  const proof=crypto.randomUUID(),digest=await hash(proof);
  const {data,error}=await admin.rpc("mobility_push_probe",{...device,p_action:"reserve",p_proof_hash:digest});
  if(error)return fail("TEST_UNAVAILABLE",503,origin);
  if(data?.rateLimited)return fail("TEST_COOLDOWN",429,origin);
  if(data?.state!=="waiting")return fail("DEVICE_NOT_ELIGIBLE",409,origin);
  background.waitUntil(sendDeviceProbe(admin,device,proof,digest));
  return respond({ok:true,probe:publicProbe(data)},202,origin);
 }
 if(body.action==="cancel-test"){
  const {data,error}=await admin.rpc("mobility_push_probe",{...device,p_action:"cancel"});
  if(error)return fail("TEST_UNAVAILABLE",503,origin);
  if(!data?.state)return fail("DEVICE_NOT_ELIGIBLE",409,origin);
  return respond({ok:true,probe:publicProbe(data)},200,origin);
 }
 const {data:active,error}=await admin.rpc("mobility_push_device_is_active",device);
 if(error)return fail("UNAVAILABLE",503,origin);
 if(!active)return respond({active:false},200,origin);
 let received=false;
 if(typeof body.proof==="string"&&UUID.test(body.proof)&&typeof body.context==="string"&&
  ["no_window","hidden","visible","unknown"].includes(body.context)){
  const result=await admin.rpc("mobility_push_probe",{...device,p_action:"receipt",
   p_proof_hash:await hash(body.proof),p_context:body.context});
  if(result.error)return fail("TEST_UNAVAILABLE",503,origin);
  received=result.data?.state==="received";
 }
 const {data:probe,error:probeError}=await admin.rpc("mobility_push_probe",{...device,p_action:"result"});
 if(probeError)return fail("TEST_UNAVAILABLE",503,origin);
 return respond({active:true,received,probe:publicProbe(probe)},200,origin);
}


// This server-only wake-up cannot select a rider, destination, payload, or
// operation. Postgres issued the challenge and decides its mode atomically.
type RideKeys={publicKey:string;privateKey:string;subject:string};
type RideClaim={delivery_id:number;lease_token:string;endpoint_url:string;
 p256dh:string;auth_secret:string;expires_at:string};
async function driverSenderEnabled(admin:Admin){
 const {data:rollout,error}=await admin.rpc("mobility_push_channel");
 return !error&&rollout?.enabled===true;
}
async function verifyRideKeys(keys:RideKeys){
 // Check the actual VAPID pair entirely in memory, with no provider contact.
 const raw=atob(keys.publicKey.replace(/-/g,"+").replace(/_/g,"/")+"=");
 if(raw.length!==65||raw.charCodeAt(0)!==4)return false;
 const b64=(s:string)=>btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
 const point={kty:"EC",crv:"P-256",x:b64(raw.slice(1,33)),y:b64(raw.slice(33))};
 const algo={name:"ECDSA",namedCurve:"P-256"},sign={name:"ECDSA",hash:"SHA-256"};
 const pub=await crypto.subtle.importKey("jwk",point,algo,false,["verify"]);
 const priv=await crypto.subtle.importKey("jwk",{...point,d:keys.privateKey},algo,false,["sign"]);
 const sample=new TextEncoder().encode("tamao-mobility-readiness");
 const proof=await crypto.subtle.sign(sign,priv,sample);
 return crypto.subtle.verify(sign,pub,proof,sample);
}
async function sendRide(admin:Admin,row:RideClaim,keys:RideKeys){
 const lease={p_delivery_id:row.delivery_id,p_lease_token:row.lease_token};
 let outcome="retry",status:number|null=null,reason:string|null=null;
 if(!endpointValid(row.endpoint_url)||!keyValid(row.p256dh,75,120)||!keyValid(row.auth_secret,15,70)){
  outcome="failed";reason="INVALID_SUBSCRIPTION";
 }else{
  const {data:allowed,error}=await admin.rpc("mobility_push_direct_allowed",lease);
  const seconds=Math.floor((Date.parse(row.expires_at)-Date.now())/1000);
  if(error){reason="PRE_SEND_UNAVAILABLE";}
  else if(allowed!==true||!Number.isFinite(seconds)||seconds<=0){
   outcome="expired";reason="NO_LONGER_AUTHORIZED";
  }else try{
   const notice={kind:"mobility_request",title:"Nova solicitação no TAMÃO",
    body:"Abra seus atendimentos para consultar uma nova chamada.",
    tag:"tamao-mobility-pending",url:"/?mobility=1#mobility"};
   const accepted=await sendPushNotification({
    endpoint:row.endpoint_url,keys:{p256dh:row.p256dh,auth:row.auth_secret}
   },notice,keys,{ttl:Math.min(90,seconds),timeoutMs:8000,urgency:"high"});
   outcome=accepted?"provider_accepted":"gone";
   if(!accepted)reason="SUBSCRIPTION_GONE";
  }catch(error){
   const code=error instanceof WebPushError?Number(error.statusCode):0;
   status=Number.isInteger(code)&&code>=100&&code<=599?code:null;
   if(status===404||status===410){outcome="gone";reason="SUBSCRIPTION_GONE";}
   else if(status!==null&&status<500&&status!==408&&status!==429){
    outcome="failed";reason="PROVIDER_REJECTED";
   }else reason="TRANSIENT_ERROR";
  }
 }
 const {data,error}=await admin.rpc("mobility_push_resolve_delivery",{
  ...lease,p_outcome:outcome,p_status:status,p_error_code:reason
 });
 return !error&&data===true;
}
async function wakeDriverQueue(req:Request){
 const nonce=req.headers.get("X-Tamao-Mobility-Wake");
 if(req.headers.has("Origin")||req.headers.has("Authorization")||!nonce||!UUID.test(nonce))
  return fail("UNAUTHORIZED",401,null);
 try{
  const body=await readJsonBody(req,{maxBytes:64});
  if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length)
   return fail("INVALID_REQUEST",400,null);
  const admin=adminClient();
  const {data:grant,error}=await admin.rpc("mobility_push_consume_wake",{p_digest:await hash(nonce)});
  if(error||grant?.unavailable)return fail("UNAVAILABLE",503,null);
  if(typeof grant?.checkOnly!=="boolean")return fail("UNAUTHORIZED",401,null);
  if(!keyValid(grant.publicKey,87,87)||!keyValid(grant.privateKey,43,43)||grant.subject!=="https://tamao.com.br")
   return fail("UNAVAILABLE",503,null);
  const keys={publicKey:grant.publicKey,privateKey:grant.privateKey,subject:grant.subject};
  if(grant.checkOnly){
   if(!await verifyRideKeys(keys))return fail("UNAVAILABLE",503,null);
   return respond({ok:true,check:true},200,null);
  }
  const {data:rows,error:claimError}=await admin.rpc("mobility_push_claim_due",{p_limit:8});
  if(claimError||!Array.isArray(rows)||rows.length>8)return fail("UNAVAILABLE",503,null);
  const results=await Promise.allSettled(rows.map((row:RideClaim)=>sendRide(admin,row,keys)));
  if(results.some(r=>r.status!=="fulfilled"||!r.value))return fail("UNAVAILABLE",503,null);
  return respond({ok:true},200,null);
 }catch{return fail("UNAVAILABLE",503,null);}
}

Deno.serve(async req=>{
 const origin=req.headers.get("Origin");
 if(!allowed(origin))return fail("ORIGIN_NOT_ALLOWED",403,null);
 if(req.method==="OPTIONS")return respond({ok:true},200,origin);
 if(req.method!=="POST")return fail("METHOD_NOT_ALLOWED",405,origin);
 if(!URL_BASE||!PUBLIC_KEY||!SERVICE_KEY)return fail("UNAVAILABLE",503,origin);
 if(req.headers.has("X-Tamao-Mobility-Wake"))return wakeDriverQueue(req);
 const token=req.headers.get("Authorization");
 if(!token?.startsWith("Bearer ")||token.length>5000)return fail("UNAUTHORIZED",401,origin);
 try{
  const body=await readJsonBody(req,{maxBytes:4600});
  if(!body||typeof body!=="object"||Array.isArray(body)||
   !["config","subscribe","unsubscribe","status","schedule-test","cancel-test"].includes(body.action))return fail("INVALID_REQUEST",400,origin);
  const auth=createClient(URL_BASE,PUBLIC_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:userError}=await auth.auth.getUser(token.slice(7));
  if(userError||!user||user.is_anonymous)return fail("UNAUTHORIZED",401,origin);
  const sessionId=authenticatedSessionId(token.slice(7),user.id);
  if(!sessionId)return fail("SESSION_UNAVAILABLE",401,origin);
  const admin=adminClient();
  if(!user.email_confirmed_at&&!user.phone_confirmed_at&&body.action!=="unsubscribe")return fail("UNAUTHORIZED",401,origin);
  await enforceApiQuota(admin,{userId:user.id,
   actionName:"mobility-push-register",limit:20,windowSeconds:60});
  if(body.action==="config"){
   const {data:cfg,error}=await admin.rpc("merchant_push_public_config");
   if(error||!cfg)return fail("UNAVAILABLE",503,origin);
   const available=cfg.available===true&&keyValid(cfg.publicKey,87,87);
   const senderEnabled=available&&await driverSenderEnabled(admin);
   return respond({available,publicKey:available?cfg.publicKey:null,
    senderEnabled,testMode:!senderEnabled},200,origin);
  }
  if(!endpointValid(body.endpoint))return fail("INVALID_ENDPOINT",400,origin);
  const endpointHash=await hash(body.endpoint);
  if(["status","schedule-test","cancel-test"].includes(body.action)){
   return await probeAction(admin,{p_driver:user.id,p_session:sessionId,p_endpoint_hash:endpointHash},body,origin);
  }
  if(body.action==="unsubscribe"){
   const {error}=await admin.from("mobility_push_subscriptions")
    .update({active:false,revoked_at:new Date().toISOString()})
    .eq("driver_id",user.id).eq("auth_session_id",sessionId)
    .eq("endpoint_hash",endpointHash);
   return error?fail("UNAVAILABLE",503,origin):respond({ok:true,active:false},200,origin);
  }
  const keys=body.keys;
  if(!keys||typeof keys!=="object"||Array.isArray(keys)||
   !keyValid(keys.p256dh,75,120)||!keyValid(keys.auth,15,70))
    return fail("INVALID_KEYS",400,origin);
  const {data:eligible,error:eligibleError}=await admin.rpc("mobility_push_driver_eligible",{p_driver:user.id});
  if(eligibleError)return fail("UNAVAILABLE",503,origin);
  if(eligible!==true)return fail("DRIVER_NOT_PUBLISHED",403,origin);
  const {data:cfg,error:configError}=await admin.rpc("merchant_push_public_config");
  if(configError||cfg?.available!==true||!keyValid(cfg.publicKey,87,87))
   return fail("PUSH_NOT_READY",503,origin);
  const {data:active,error:activeError}=await admin.from("mobility_push_subscriptions")
   .select("endpoint_hash").eq("driver_id",user.id).eq("active",true).limit(5);
  if(activeError)return fail("UNAVAILABLE",503,origin);
  if(active.length>=4&&!active.some((s:{endpoint_hash:string})=>s.endpoint_hash===endpointHash))
   return fail("DEVICE_LIMIT",429,origin);
  const senderEnabled=await driverSenderEnabled(admin);
  const {error:writeError}=await admin.from("mobility_push_subscriptions").upsert({
   driver_id:user.id,auth_session_id:sessionId,
   endpoint_hash:endpointHash,endpoint_url:body.endpoint,
   p256dh:keys.p256dh,auth_secret:keys.auth,
   active:true,registered_at:new Date().toISOString(),revoked_at:null
  },{onConflict:"endpoint_hash"});
  if(writeError)return fail("UNAVAILABLE",503,origin);
  return respond({ok:true,active:true,
   senderEnabled,testMode:!senderEnabled},200,origin);
 }catch(error){
  if(error instanceof DomainError)return fail(error.code,error.status,origin);
  return fail("UNAVAILABLE",503,origin);
 }
});
