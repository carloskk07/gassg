// Official Studio adapter; authenticated inside each handler, no fixture transport.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
const enabled=(key:string)=>Deno.env.get(key)==="true";
const authenticate=async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;};
import {createStudioPremiumAdminHandler} from "../_shared/studio-premium-admin-api-candidate-v1.mjs";
import {verifyPremiumPlatformAccount} from "../_shared/studio-premium-platform-account-candidate-v1.mjs";
Deno.serve(createStudioPremiumAdminHandler({
 enabled:enabled("STUDIO_PREMIUM_ADMIN_ENABLED"),authenticate,
 providerDiagnosticEnabled:enabled("STUDIO_PREMIUM_PROVIDER_DIAGNOSTIC_ENABLED"),
 verifyAccount:()=>verifyPremiumPlatformAccount((key:string)=>Deno.env.get(key)),
 quota:async(actor:string)=>{await enforceApiQuota(admin,{userId:actor,actionName:"studio-premium-admin-v1",limit:30,windowSeconds:60});},
 loadSummary:async(args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc("studio_premium_admin_summary_candidate_v1",args);
  if(error){if(error.code==="42501")throw {code:"42501"};throw Error("STUDIO_ADMIN_RPC_FAILED");}
  return data;
 }
}));
