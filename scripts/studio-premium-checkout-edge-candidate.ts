// Disposable CI only. Never deploy this fixture or connect it to Mercado Pago.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioPremiumCheckoutHandler} from "../_shared/studio-premium-checkout-api-candidate-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!/^http:\/\/(?:kong|supabase_kong_[a-zA-Z0-9_-]+|localhost|127\.0\.0\.1):(?:8000|54321)$/.test(url)||!pub||!secret)throw Error("Disposable checkout configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)throw Error("DISPOSABLE_CHECKOUT_RPC_FAILED");
 return data;
}
// Fixture transport is explicitly incapable of reaching a live PSP.
// A successful claim may be observed in PostgreSQL; no actual POST occurs.
const reconcileFixture=false; // Separate disposable reconciliation endpoint enables this at staging only.
const fixtureToken="APP_USR-disposable-local-fixture-only";
Deno.serve(createStudioPremiumCheckoutHandler({
 enabled:true,readEnabled:true,checkoutEnabled:true,reconcileEnabled:reconcileFixture,deliveryEnabled:reconcileFixture,
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-premium-checkout-ci",limit:30,windowSeconds:60});},
 adapters:{
  loadStatus:(args:Record<string,unknown>)=>rpc("studio_premium_checkout_status_candidate_v1",args),
  loadContext:(args:Record<string,unknown>)=>rpc("studio_premium_context_candidate_v1",args),
  verifyAccount:async()=>({kind:"verified",account:{verifiedPlatform:true,sellerId:"123456789",token:fixtureToken}}),
  record:(args:Record<string,unknown>)=>rpc("studio_premium_record_receipt_candidate_v1",args),
  hold:(args:Record<string,unknown>)=>rpc("studio_premium_apply_candidate_v1",args),
  deliver:(args:Record<string,unknown>)=>rpc("studio_extra_deliver_candidate_v1",args),
  claim:(args:Record<string,unknown>)=>rpc("studio_premium_claim_issuance_candidate_v1",args),
  post:async()=>{throw Error("DISPOSABLE_FIXTURE_NO_NETWORK");},
  provider:{
   fetchPayment:async(path:string,options:{method:string;accessToken:string})=>{
    if(options.method!=="GET"||options.accessToken!==fixtureToken)throw Error("DISPOSABLE_FIXTURE_NO_NETWORK");
    const parsed=new URL(path,"https://fixture.invalid");
    if(parsed.origin!=="https://fixture.invalid")throw Error("DISPOSABLE_FIXTURE_NO_NETWORK");
    if(!reconcileFixture){
     if(parsed.pathname!=="/v1/payments/search")throw Error("DISPOSABLE_FIXTURE_NO_NETWORK");
     return new Response(JSON.stringify({paging:{total:0,offset:0},results:[]}),{status:200});
    }
    const search=parsed.pathname==="/v1/payments/search";
    const match=parsed.pathname.match(/^\/v1\/payments\/([0-9]{5,30})$/);
    const reference=parsed.searchParams.get("external_reference");
    if(search?!reference||!/^tamao-studio-premium-[a-f0-9]{32}$/.test(reference):!match)throw Error("DISPOSABLE_FIXTURE_NO_NETWORK");
    const query=admin.from("studio_premium_ci_provider_fixture").select("payload");
    const {data,error}=await (search?query.eq("reference",reference).limit(2):query.eq("payment_id",match![1]).limit(2));
    if(error||!data)throw Error("DISPOSABLE_PROVIDER_FIXTURE_UNAVAILABLE");
    if(search)return new Response(JSON.stringify({paging:{total:data.length,offset:0},results:data.map(row=>row.payload)}),{status:200});
    return new Response(JSON.stringify(data[0]?.payload||{}),{status:data.length===1?200:404});
   },
   readJson:async(response:Response)=>response.json()
  }
 }
}));
