// Private worker. The database consumes a 45-second single-use ticket before
// every batch. No payment cron secret, browser-supplied order or Pix issuance.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/studio-publica-quota-v1.mjs";
import {sha256Hex,readJsonBody,DomainError} from "../_shared/domain.js";
import {readMercadoPagoJson} from "../_shared/mercadopago.js";
import {verifyPremiumPlatformAccount} from "../_shared/studio-premium-platform-account-candidate-v1.mjs";
import {runPublicaRecoveryBatch} from "../_shared/studio-publica-recovery-v1.mjs";
import {publicaRuntime} from "../_shared/studio-publica-runtime-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const {official,receiverEnv}=publicaRuntime((key:string)=>Deno.env.get(key));
const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json({ok:false},405);
 if(req.headers.has("origin")||req.headers.has("authorization"))return json({ok:false},403);
 const token=req.headers.get("X-Tamao-Publica-Ticket")||"";
 if(!/^[0-9a-f]{64}$/.test(token)||!url||!secret)return json({ok:false},403);
 // The official release delegates activation to the database operator.
 // An explicit override takes priority, even for the official project.
 const useDatabaseOptIn=official&&Deno.env.get("STUDIO_PUBLICA_RECOVERY_ENABLED")===undefined;
 const enabled=useDatabaseOptIn||Deno.env.get("STUDIO_PUBLICA_RECOVERY_ENABLED")==="true";
 if(!enabled)return json({ok:false,newChargesCreated:0},503);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 try{
  const auth=await admin.rpc("studio_publica_dispatch_consume_v1",{p_ticket_sha:await sha256Hex(token)});
  if(auth.error||auth.data!==true)return json({ok:false},403);
  await enforceApiQuota(admin,{secret,key:"dispatch",actionName:"studio-publica-recovery-v1",limit:2});
  const payload=await readJsonBody(req,{maxBytes:64});
  if(Object.keys(payload).length!==0)return json({ok:false},400);
  // Only the authenticated scheduler sees a bounded stage label. Never
  // disclose the provider body, exception text, credentials or identifiers.
  let stage="queue";
  const verifyAccount=async()=>{
   stage="receiver_config";
   const result=await verifyPremiumPlatformAccount(receiverEnv,{
    fetchImpl:async(input:RequestInfo|URL,init?:RequestInit)=>{
     stage="receiver_network";
     const response=await fetch(input,init);
     stage=response.ok?"receiver_identity":"receiver_http_"+response.status;
     return response;
    }
   });
   if(result.kind==="disabled")stage="reader_disabled";
   if(result.kind==="verified")stage="settlement";
   return result;
  };
  const result=await runPublicaRecoveryBatch({
   enabled,
   rpc:async(name:string,args:Record<string,unknown>)=>admin.rpc(name,args),
   verifyAccount,
   provider:{
    fetchPayment:async(path:string,opts:{method:string;accessToken:string})=>{
     if(opts.method!=="GET"||!/^APP_USR-\S{20,}$/.test(opts.accessToken))throw Error("PUBLICA_PROVIDER_READ_ONLY");
     if(!/^\/v1\/payments\/[0-9]{5,30}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-premium-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error("PUBLICA_PROVIDER_PATH");
     return fetch("https://api.mercadopago.com"+path,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+opts.accessToken,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
    },
    readJson:readMercadoPagoJson
   }
  });
  const ok=["completed","disabled"].includes(result.state);
  return json({ok,newChargesCreated:0,...(ok?{}:{stage})},ok?200:503);
 }catch(e){
  if(e instanceof DomainError&&[400,413,429].includes(e.status))return json({ok:false},e.status);
  return json({ok:false,error:"PUBLICA_RECOVERY_UNAVAILABLE",newChargesCreated:0},503);}
});
