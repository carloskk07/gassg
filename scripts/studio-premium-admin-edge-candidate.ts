// Disposable CI only. Never deploy this fixture or connect it to Mercado Pago.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioPremiumAdminHandler} from "../_shared/studio-premium-admin-api-candidate-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!/^http:\/\/(?:kong|supabase_kong_[a-zA-Z0-9_-]+|localhost|127\.0\.0\.1):(?:8000|54321)$/.test(url)||!pub||!secret)throw Error("Disposable Admin configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
Deno.serve(createStudioPremiumAdminHandler({
 enabled:true,
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(actor:string)=>{await enforceApiQuota(admin,{userId:actor,actionName:"studio-premium-admin-ci",limit:30,windowSeconds:60});},
 loadSummary:async(args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc("studio_premium_admin_summary_candidate_v1",args);
  if(error){if(error.code==="42501")throw {code:"42501"};throw Error("DISPOSABLE_ADMIN_RPC_FAILED");}
  return data;
 }
}));
