// Disposable integration adapter only. No production offer approval, network
// payment provider, or hosted deployment. The policy below is a CI fixture.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioPremiumCatalogHandler} from "../_shared/studio-premium-catalog-api-candidate-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!/^http:\/\/(?:kong|supabase_kong_[a-zA-Z0-9_-]+|localhost|127\.0\.0\.1):(?:8000|54321)$/.test(url)||!pub||!secret)throw Error("Disposable catalog configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
Deno.serve(createStudioPremiumCatalogHandler({
 enabled:true,intentEnabled:true,
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-premium-catalog-ci",limit:30,windowSeconds:60});},
 loadApprovedOffer:async()=>{
  const {data,error}=await admin.from("studio_premium_offers_candidate_v1").select("id,product_key,policy_version,terms_version,price_cents,duration_days").eq("product_key","studio_extra_projects").eq("policy_version","fixture-edge").eq("terms_version","fixture-terms").maybeSingle();
  if(error)throw Error("DISPOSABLE_CATALOG_UNAVAILABLE");
  return data;
 },
 createIntent:async(args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc("studio_premium_intent_candidate_v1",args);
  if(error)throw Error("DISPOSABLE_INTENT_UNAVAILABLE");
  return data;
 }
}));
