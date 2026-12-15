// Group checkout uses the SAME platform account and authenticated customer runtime.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {reviewedTerms,studioReleaseDigest} from "../_shared/studio-reviewed-terms-v1.mjs";
import {buildStudioBundlePolicy} from '../_shared/studio-bundle-commercial-policy-v1.mjs';
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioBundleCommerceHandler} from "../_shared/studio-bundle-commerce-api-candidate-v1.mjs";
import {createStudioSectorCommercialAdapter} from "../_shared/studio-sector-commercial-adapter-candidate-v1.mjs";
import {createStudioSectorApprovedCatalog} from "../_shared/studio-sector-approved-catalog-candidate-v1.mjs";
import {verifyPlatformMercadoPagoReceiver,readMercadoPagoJson} from "../_shared/mercadopago.js";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}"),secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"",secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
const releaseBytes=new TextEncoder().encode(JSON.stringify(reviewedTerms.map(({offer:o,sha256})=>[o.productKey,o.id,o.grossCents,sha256])));
const releaseHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",releaseBytes)),b=>b.toString(16).padStart(2,"0")).join("");
const releaseApproved=reviewedTerms.length===218&&releaseHash===studioReleaseDigest;
const rpc=async(name:string,args:Record<string,unknown>)=>await admin.rpc(name,args);
const adapter=createStudioSectorCommercialAdapter({readEnabled:releaseApproved,intentEnabled:false,rpc});
const catalog=createStudioSectorApprovedCatalog({adapter,loadApproval:async(id:string)=>{
 const {data,error}=await admin.from("studio_sector_offer_approval_candidate_v1").select("offer_id,product_key,policy_version,terms_version,price_cents,duration_days,approval_sha256,approved_at,revoked_at,terms_body").eq("offer_id",id).maybeSingle();
 if(error)throw Error("STUDIO_APPROVAL_UNAVAILABLE");return data;
}});
const getEnv=(name:string)=>Deno.env.get(name);
const verifyAccount=()=>verifyPlatformMercadoPagoReceiver(getEnv);
// Reads stay available for historical orders when new sales are paused.
const readReady=async()=>releaseApproved&&getEnv("STUDIO_BUNDLE_READ_ENABLED")!=="false";
const commercialReady=async()=>{
 if(!await readReady()||getEnv("STUDIO_BUNDLE_SALES_ENABLED")==="false"||getEnv("STUDIO_BUNDLE_CRON_ENABLED")==="false")return false;
 const state=await rpc("studio_bundle_operational_ready_v1",{});
 if(state.error||state.data!==true)return false;
 const receiver=await verifyAccount();
 return receiver.kind==="verified";
};
const loadPolicy=async()=>{
 const {data,error}=await admin.from("reward_policy").select("policy_key,active,policy_version,variable_cost_bps,minimum_contribution_bps,direct_referral_bps").eq("policy_key","default").eq("active",true).maybeSingle();
 return error?null:buildStudioBundlePolicy(data);
};
const ready=async(product:string)=>{
 const eligible=await rpc("studio_sector_finance_product_candidate_v1",{p_product:product});
 return !eligible.error&&eligible.data===true;
};
// Strict provider GET adapter. The only POST transport is injected below and
// rechecks the central account and the operational gate immediately before use.
const fetchPayment=async(path:string,opts:{method:string;accessToken:string})=>{
 if(opts.method!=="GET"||!/^APP_USR-\S{20,}$/.test(opts.accessToken))throw Error("STUDIO_BUNDLE_PROVIDER_READ_ONLY");
 if(!/^\/v1\/payments\/[0-9]{5,30}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-bundle-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error("STUDIO_BUNDLE_PROVIDER_PATH");
 return fetch("https://api.mercadopago.com"+path,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+opts.accessToken,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
};
Deno.serve(createStudioBundleCommerceHandler({
 enabled:releaseApproved,
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-bundle-commerce-v1",limit:30,windowSeconds:60});},
 rpc,catalog,ready,commercialReady,readReady,loadPolicy,
 loadReservation:async({ownerId,reservationId}:{ownerId:string;reservationId:string})=>{
  const {data,error}=await admin.from("studio_bundle_intents_candidate_v1").select("id,owner_id,snapshot,created_at").eq("id",reservationId).eq("owner_id",ownerId).maybeSingle();
  if(error)throw Error("STUDIO_BUNDLE_RESERVATION_UNAVAILABLE");
  return data?{id:data.id,ownerId:data.owner_id,snapshot:data.snapshot,createdAt:data.created_at}:null;
 },
 provider:{getEnv,verifyAccount,fetchPayment,readJson:readMercadoPagoJson,fetchImpl:async(input:string,init:RequestInit)=>{
  if(input!=="https://api.mercadopago.com/v1/payments"||init.method!=="POST"||init.redirect!=="error"||!await commercialReady())throw Error("STUDIO_BUNDLE_ISSUANCE_DISABLED");
  const h=new Headers(init.headers),account=await verifyAccount();
  if(account.kind!=="verified"||!("token" in account.account)||typeof account.account.token!=="string"||h.get("Authorization")!=="Bearer "+account.account.token||!/^studio-bundle-v1-[a-f0-9-]{36}$/.test(h.get("X-Idempotency-Key")||""))throw Error("STUDIO_BUNDLE_ISSUANCE_ACCOUNT");
  const body=JSON.parse(String(init.body||""));
  if(body.payment_method_id!=="pix"||!/^tamao-studio-bundle-[a-f0-9]{32}$/.test(body.external_reference)||typeof body.transaction_amount!=="number"||body.transaction_amount<=0||body.transaction_amount>118||body.external_reference!=="tamao-studio-bundle-"+String(h.get("X-Idempotency-Key")).slice(17).replaceAll("-",""))throw Error("STUDIO_BUNDLE_ISSUANCE_BODY");
  return fetch(input,init);
 },readPayment:async(path:string,opts:{method:string;accessToken:string})=>{
  const response=await fetchPayment(path,opts);return response.ok?await readMercadoPagoJson(response):null;
 }}
}));
