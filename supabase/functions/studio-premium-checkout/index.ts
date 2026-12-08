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
import {createStudioPremiumCheckoutHandler} from "../_shared/studio-premium-checkout-api-candidate-v1.mjs";
import {verifyPremiumPlatformAccount} from "../_shared/studio-premium-platform-account-candidate-v1.mjs";
import {readMercadoPagoJson} from "../_shared/mercadopago.js";
import {createStudioPremiumAnchorAdapter} from "../_shared/studio-premium-anchor-adapter-candidate-v1.mjs";
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)throw Error("STUDIO_CHECKOUT_RPC_FAILED");
 return data;
}
const prepareAnchor=createStudioPremiumAnchorAdapter({
 enabled:false,
 loadOrder:async(args)=>{
  const {data,error}=await admin.from("studio_premium_orders_candidate_v1")
   .select("id,owner_id,created_at,studio_premium_offers_candidate_v1!inner(product_key)")
   .eq("id",args.p_order).eq("owner_id",args.p_owner)
   .eq("studio_premium_offers_candidate_v1.product_key","studio_extra_projects").maybeSingle();
  if(error)throw Error("STUDIO_ORDER_UNAVAILABLE");
  if(!data)return null;
  const offer:unknown=data.studio_premium_offers_candidate_v1;
  if(!offer||typeof offer!=="object"||Array.isArray(offer)||!("product_key" in offer))return null;
  return {id:data.id,ownerId:data.owner_id,createdAt:data.created_at,productKey:offer.product_key};
 },
 verifyAccount:()=>verifyPremiumPlatformAccount((key:string)=>Deno.env.get(key)),
 anchor:args=>rpc("studio_premium_anchor_candidate_v1",args),
 loadContext:args=>rpc("studio_premium_context_candidate_v1",args)
});
// Initial hosted release is read-only recovery; there is deliberately no
// PSP POST or receipt/grant transition even if an environment flag is set.
// A later reviewed intent + issuance release must explicitly replace this.
Deno.serve(createStudioPremiumCheckoutHandler({
 enabled:enabled("STUDIO_PREMIUM_CHECKOUT_ROUTE_ENABLED"),
 readEnabled:enabled("STUDIO_PREMIUM_PROVIDER_READ_ENABLED"),
 checkoutEnabled:false,reconcileEnabled:false,deliveryEnabled:false,
 authenticate,
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-premium-checkout-v1",limit:30,windowSeconds:60});},
 adapters:{
  prepareAnchor,
  claim:(args:Record<string,unknown>)=>rpc("studio_premium_claim_issuance_candidate_v1",args),
  loadStatus:(args:Record<string,unknown>)=>rpc("studio_premium_checkout_status_candidate_v1",args),
  loadContext:(args:Record<string,unknown>)=>rpc("studio_premium_context_candidate_v1",args),
  verifyAccount:()=>verifyPremiumPlatformAccount((key:string)=>Deno.env.get(key)),
  post:async()=>{throw Error("STUDIO_ISSUANCE_DISABLED");},
  provider:{
   fetchPayment:async(path:string,options:{method:string;accessToken:string})=>{
    if(options.method!=="GET"||!/^APP_USR-\S{20,}$/.test(options.accessToken))throw Error("STUDIO_PROVIDER_READ_ONLY");
    if(!/^\/v1\/payments\/[0-9]{5,30}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-premium-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error("STUDIO_PROVIDER_PATH");
    return fetch("https://api.mercadopago.com"+path,{
     method:"GET",redirect:"error",headers:{Authorization:"Bearer "+options.accessToken,Accept:"application/json"},
     signal:AbortSignal.timeout(8000)
    });
   },
   readJson:readMercadoPagoJson
  }
 }
}));
