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
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)throw Error("STUDIO_CHECKOUT_RPC_FAILED");
 return data;
}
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
