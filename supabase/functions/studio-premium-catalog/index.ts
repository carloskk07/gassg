// Official read-only Studio catalog/history adapter. Closed by default.
// Prepared guarded intent adapter remains explicitly disabled; no PSP transport.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioPremiumCatalogHandler} from "../_shared/studio-premium-catalog-api-candidate-v1.mjs";
import {createApprovedStudioOfferAdapter} from "../_shared/studio-premium-approved-offer-candidate-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio catalog configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
const enabled=(key:string)=>Deno.env.get(key)==="true";
// No offer or intent is authorized by this release. Approval must be
// explicitly bound in a later reviewed commercial release.
const commercial=createApprovedStudioOfferAdapter({
 approval:null,intentEnabled:false,
 loadOffer:async(id:string)=>{
  const {data,error}=await admin.from("studio_premium_offers_candidate_v1")
   .select("id,product_key,policy_version,terms_version,price_cents,duration_days").eq("id",id).maybeSingle();
  if(error)throw Error("STUDIO_OFFER_UNAVAILABLE");
  return data;
 },
 writeIntent:async(args)=>await admin.rpc("studio_premium_guarded_intent_candidate_v1",args)
});
Deno.serve(createStudioPremiumCatalogHandler({
 enabled:enabled("STUDIO_PREMIUM_CATALOG_ROUTE_ENABLED"),
 historyEnabled:enabled("STUDIO_PREMIUM_HISTORY_ENABLED"),
 intentEnabled:false,
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-premium-catalog-v1",limit:30,windowSeconds:60});},
 loadApprovedOffer:commercial.loadApprovedOffer,
 // Private, bounded read of canonical orders. No PSP call or transition.
 loadHistory:async(owner:string,cursor:{createdAt:string;id:string}|null,limit:number)=>{
  let query=admin.from("studio_premium_orders_candidate_v1")
   .select("id,created_at,studio_premium_offers_candidate_v1!inner(product_key,price_cents,duration_days)")
   .eq("owner_id",owner).eq("studio_premium_offers_candidate_v1.product_key","studio_extra_projects")
   .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(limit);
  if(cursor)query=query.or("created_at.lt."+cursor.createdAt+",and(created_at.eq."+cursor.createdAt+",id.lt."+cursor.id+")");
  const {data,error}=await query;
  if(error||!Array.isArray(data))throw Error("STUDIO_HISTORY_UNAVAILABLE");
  const result=[];
  // Each status is derived from the existing conservative owner-scoped RPC.
  for(const row of data){
   const offer:unknown=row.studio_premium_offers_candidate_v1;
   const {data:state,error:statusError}=await admin.rpc("studio_premium_checkout_status_candidate_v1",{p_order:row.id,p_owner:owner});
   if(statusError||!offer||typeof offer!=="object"||Array.isArray(offer)||!("product_key" in offer)||!("price_cents" in offer)||!("duration_days" in offer)||offer.product_key!=="studio_extra_projects"||typeof offer.price_cents!=="number"||typeof offer.duration_days!=="number")throw Error("STUDIO_HISTORY_UNAVAILABLE");
   let historyState=state;
   // The checkout-status RPC intentionally joins an existing payment anchor.
   // An intent can exist before that anchor. Do not change checkout guards:
   // classify an unanchored order only after checking both canonical records.
   if(state===null){
    const [anchor,grant]=await Promise.all([
     admin.from("studio_premium_receipt_anchors_candidate_v1").select("order_id").eq("order_id",row.id).maybeSingle(),
     admin.from("studio_premium_grants_candidate_v1").select("order_id").eq("order_id",row.id).maybeSingle()
    ]);
    if(anchor.error||grant.error)throw Error("STUDIO_HISTORY_UNAVAILABLE");
    historyState=anchor.data===null&&grant.data===null?"awaiting_payment":"review";
   }
   if(typeof historyState!=="string")throw Error("STUDIO_HISTORY_UNAVAILABLE");
   result.push({id:row.id,createdAt:String(row.created_at).replace(/\+00:00$/,"Z"),productKey:offer.product_key,grossCents:offer.price_cents,durationDays:offer.duration_days,state:historyState});
  }
  return result;
 },
 createIntent:commercial.createIntent
}));
