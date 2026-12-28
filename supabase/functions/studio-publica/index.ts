// Official release. Other projects require explicit opt-in. Existing
// environment overrides and the independent database gates take precedence.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import jpeg from "npm:jpeg-js@0.4.4";
import {enforceApiQuota as enforceHashedQuota} from "../_shared/studio-publica-quota-v1.mjs";
import {enforceApiQuota,readJsonBody} from "../_shared/domain.js";
import {verifyPremiumPlatformAccount} from "../_shared/studio-premium-platform-account-candidate-v1.mjs";
import {readMercadoPagoJson} from "../_shared/mercadopago.js";
import {createStudioPublicaCommerce} from "../_shared/studio-publica-commerce-v1.mjs";
import {createStudioPublicaHandler} from "../_shared/studio-publica-api-v1.mjs";
import {handlePublicaRefund} from "../_shared/studio-publica-refund-v2.mjs";
import {publicaRuntime} from "../_shared/studio-publica-runtime-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}"),secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"",secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio Publica configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
const rpc=async(name:string,args:Record<string,unknown>)=>await admin.rpc(name,args);
const {enabled,receiverEnv}=publicaRuntime((key:string)=>Deno.env.get(key));
const verifyAccount=()=>verifyPremiumPlatformAccount(receiverEnv);
const provider={
 fetchPayment:async(path:string,opts:{method:string;accessToken:string})=>{
  if(opts.method!=="GET"||!/^APP_USR-\S{20,}$/.test(opts.accessToken))throw Error("STUDIO_PROVIDER_READ_ONLY");
  if(!/^\/v1\/payments\/[0-9]{5,30}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-premium-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error("STUDIO_PROVIDER_PATH");
  return fetch("https://api.mercadopago.com"+path,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+opts.accessToken,Accept:"application/json"},signal:AbortSignal.timeout(8000)});
 },
 readJson:readMercadoPagoJson
};
const commerce=createStudioPublicaCommerce({salesEnabled:enabled("STUDIO_PUBLICA_SALES_ENABLED"),rpc,verifyAccount,provider});
async function hashedQuota(key:string,limit:number,action:string){
 await enforceHashedQuota(admin,{secret,key,limit,actionName:action});
}
const handler=createStudioPublicaHandler({
 enabled:enabled("STUDIO_PUBLICA_ROUTE_ENABLED"),
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 validPublicKey:(key:string)=>key.length>0&&(key===pub||key===Deno.env.get("SUPABASE_ANON_KEY")),
 ownerQuota:async(actor:string)=>{await enforceApiQuota(admin,{userId:actor,actionName:"studio-publica-v1",limit:30,windowSeconds:60});},
 publicQuota:async(req:Request)=>{
  await hashedQuota("global",600,"studio-publica-public-v1");
  const network=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);
  await hashedQuota("network:"+network,120,"studio-publica-public-v1");
 },
 reportQuota:async()=>{await hashedQuota("global",30,"studio-publica-report-v1");},
 // The handler invokes bounded parsing only after verified identity/quota.
 parseBody:(req:Request,maxBytes:number)=>readJsonBody(req,{maxBytes}),
 rpc,commerce,
 decodeJpeg:(source:string)=>{
  const bytes=Uint8Array.from(atob(source.slice("data:image/jpeg;base64,".length)),b=>b.charCodeAt(0));
  const image=jpeg.decode(bytes,{useTArray:true,formatAsRGBA:false,maxResolutionInMP:1,maxMemoryUsageInMB:32,tolerantDecoding:false});
  return image.width>0&&image.width<=900&&image.height>0&&image.height<=800&&image.data.length===image.width*image.height*3;
 }
});
Deno.serve((req:Request)=>req.headers.has("X-Tamao-Refund-Ticket")
 ? handlePublicaRefund(req,{rpc,verifyAccount,enabled:enabled("STUDIO_PUBLICA_REFUND_ENABLED")})
 : handler(req));
