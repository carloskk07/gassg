// Private authenticated Edge composition. No sale can be enabled solely
// through environment variables: the release approval remains hard false.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {STUDIO_OFFLINE_PACKAGES} from '../_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {sectorHistoryKeys} from '../_shared/studio-sector-history-candidate-v1.mjs';
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioSectorCommerceHandler} from "../_shared/studio-sector-commerce-api-candidate-v1.mjs";
import {createStudioSectorCommercialAdapter} from "../_shared/studio-sector-commercial-adapter-candidate-v1.mjs";
import {createStudioSectorApprovedCatalog} from "../_shared/studio-sector-approved-catalog-candidate-v1.mjs";
import {verifyPremiumPlatformAccount} from "../_shared/studio-premium-platform-account-candidate-v1.mjs";
import {readMercadoPagoJson} from "../_shared/mercadopago.js";
import {commitRecoverableStudioPackage,recoverStudioPackage,decodeStudioSectorRecovery} from "../../../scripts/studio-sector-package-recovery-candidate-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}"),secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"",secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
const enabled=(key:string)=>Deno.env.get(key)==="true";
const rpc=async(name:string,args:Record<string,unknown>)=>await admin.rpc(name,args);
const verifyAccount=()=>verifyPremiumPlatformAccount((key:string)=>Deno.env.get(key));
const releaseApproved=false;
const adapter=createStudioSectorCommercialAdapter({readEnabled:releaseApproved,intentEnabled:releaseApproved,rpc});
const catalog=createStudioSectorApprovedCatalog({adapter,loadApproval:async(id:string)=>{
 const {data,error}=await admin.from("studio_sector_offer_approval_candidate_v1").select("offer_id,product_key,policy_version,terms_version,price_cents,duration_days,approval_sha256,approved_at,revoked_at").eq("offer_id",id).maybeSingle();
 if(error)throw Error("STUDIO_APPROVAL_UNAVAILABLE");
 return data;
}});
async function fulfillmentAvailable(){
 if(!releaseApproved||!enabled("STUDIO_SECTOR_FULFILLMENT_ENABLED"))return false;
 const {data,error}=await admin.from("studio_sector_intent_control_candidate_v1").select("delivery_ready,recovery_ready").eq("singleton",true).single();
 return !error&&data?.delivery_ready===true&&data?.recovery_ready===true;
}
async function ready(product:string){
 if(!releaseApproved||!enabled("STUDIO_SECTOR_SALES_ENABLED")||!await fulfillmentAvailable())return false;
 const [s,f,d,eligible]=await Promise.all([
  admin.from("studio_sector_intent_control_candidate_v1").select("enabled,checkout_ready").eq("singleton",true).single(),
  admin.from("studio_premium_controls_candidate_v1").select("checkout_enabled,delivery_enabled,net_enabled,realization_enabled,pool_enabled").eq("singleton",true).single(),
  admin.from("studio_premium_direct_policy_candidate_v1").select("enabled").eq("singleton",true).single(),
  rpc("studio_sector_finance_product_candidate_v1",{p_product:product})
 ]);
 if(s.error||f.error||d.error||eligible.error||eligible.data!==true||s.data?.enabled!==true||s.data?.checkout_ready!==true||f.data?.checkout_enabled!==true||f.data?.delivery_enabled!==true||f.data?.net_enabled!==true||f.data?.realization_enabled!==true||f.data?.pool_enabled!==true||d.data?.enabled!==true)return false;
 const receiver=await verifyAccount();
 return receiver.kind==="verified";
}
Deno.serve(createStudioSectorCommerceHandler({
 enabled:releaseApproved&&enabled("STUDIO_SECTOR_COMMERCE_ROUTE_ENABLED"),
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-sector-commerce-v1",limit:30,windowSeconds:60});},
 ready,catalog,rpc,verifyAccount,
 loadHistory:async(owner:string,cursor:{createdAt:string;id:string}|null,limit:number)=>{
  let q=admin.from("studio_premium_orders_candidate_v1")
   .select("id,created_at,studio_premium_offers_candidate_v1!inner(product_key,price_cents,duration_days)")
   .eq("owner_id",owner).in("studio_premium_offers_candidate_v1.product_key",[...sectorHistoryKeys,...STUDIO_OFFLINE_PACKAGES.map(p=>p.productKey)])
   .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(limit);
  if(cursor)q=q.or("created_at.lt."+cursor.createdAt+",and(created_at.eq."+cursor.createdAt+",id.lt."+cursor.id+")");
  const {data,error}=await q;if(error||!Array.isArray(data))throw Error("STUDIO_HISTORY_UNAVAILABLE");
  const rows=[];
  for(const row of data){
   const f:unknown=row.studio_premium_offers_candidate_v1;
   if(!f||typeof f!=="object"||Array.isArray(f)||!("product_key" in f)||!("price_cents" in f)||!("duration_days" in f))throw Error("STUDIO_HISTORY_UNAVAILABLE");
   const {data:c,error:e}=await rpc("studio_premium_context_candidate_v1",{p_order:row.id,p_owner:owner});
   if(e)throw Error("STUDIO_HISTORY_UNAVAILABLE");
   let state="review";
   if(c?.expected?.id===row.id&&c.expected.ownerId===owner&&c.expected.productKey===f.product_key){
    if(c.receiptState==="revoked"||c.grantState==="revoked")state="reversed";
    else if(c.receiptState==="held"||c.grantState==="held"||c.reversedCents>0)state="held";
    else if(c.receiptState==="confirmed"&&c.reversedCents===0)state="payment_confirmed";
    else if(["absent","pending"].includes(c.receiptState)&&c.grantState==="absent")state="awaiting_payment";
   }else if(c===null){
    const [anchor,grant]=await Promise.all([admin.from("studio_premium_receipt_anchors_candidate_v1").select("order_id").eq("order_id",row.id).maybeSingle(),admin.from("studio_premium_grants_candidate_v1").select("order_id").eq("order_id",row.id).maybeSingle()]);
    if(anchor.error||grant.error)throw Error("STUDIO_HISTORY_UNAVAILABLE");
    if(anchor.data===null&&grant.data===null)state="awaiting_payment";
   }
   rows.push({id:row.id,createdAt:String(row.created_at).replace(/\+00:00$/,"Z"),productKey:f.product_key,grossCents:f.price_cents,durationDays:f.duration_days,state});
  }
  return rows;
 },
 loadOrder:async(args:{p_order:string,p_owner:string})=>{
  const {data,error}=await admin.from("studio_premium_orders_candidate_v1")
   .select("id,owner_id,studio_premium_offers_candidate_v1!inner(product_key)")
   .eq("id",args.p_order).eq("owner_id",args.p_owner).maybeSingle();
  if(error)throw Error("STUDIO_ORDER_UNAVAILABLE");
  const offer:unknown=data?.studio_premium_offers_candidate_v1;
  if(!data||!offer||typeof offer!=="object"||Array.isArray(offer)||!("product_key" in offer))return null;
  return {id:data.id,ownerId:data.owner_id,productKey:offer.product_key};
 },
 fulfillment:{available:fulfillmentAvailable,commit:commitRecoverableStudioPackage,recover:recoverStudioPackage,decode:decodeStudioSectorRecovery},
 provider:{
  fetchPayment:async(path:string,opts:{method:string;accessToken:string})=>{
   if(opts.method!=="GET"||!/^APP_USR-\S{20,}$/.test(opts.accessToken))throw Error("STUDIO_PROVIDER_READ_ONLY");
   if(!/^\/v1\/payments\/[0-9]{5,30}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-premium-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error("STUDIO_PROVIDER_PATH");
   return fetch("https://api.mercadopago.com"+path,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+opts.accessToken,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
  },
  readJson:readMercadoPagoJson
 }
}));
