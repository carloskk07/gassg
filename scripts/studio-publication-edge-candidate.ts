// Staged only in disposable CI until SQL and HTTP release gates pass.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota,DomainError,sha256Hex} from "../_shared/domain.js";
import {createStudioPublicationHandler,studioPublicationRpcError} from "../_shared/studio-publication-api-v1.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio publication configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options),admin=createClient(url,secret,options);
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)studioPublicationRpcError(error);
 return data;
}
async function hashedQuota(key:string,limit:number,action="studio-publication-view-v1"){
 const hash=await sha256Hex(secret+":studio-publication-v1:"+key);
 const {data,error}=await admin.rpc("consume_hashed_api_quota",{p_key_hash:hash,p_action_name:action,p_limit:limit,p_window_seconds:60});
 if(error||!data)throw new DomainError("UNAVAILABLE","UNAVAILABLE",503);
 if(data.allowed!==true)throw new DomainError("RATE_LIMITED","RATE_LIMITED",429);
}
Deno.serve(createStudioPublicationHandler({
 authenticate:async(token:string)=>{const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 quota:async(actor:string)=>{await enforceApiQuota(admin,{userId:actor,actionName:"studio-publication-v1",limit:30,windowSeconds:60});},
 // Accept only the configured publishable and legacy anon keys, never a service key.
 validPublicKey:(key:string)=>key.length>0&&(key===pub||key===Deno.env.get("SUPABASE_ANON_KEY")),
 // Global ceiling cannot be bypassed by spoofing network headers. No raw IP stored.
 publicQuota:async(req:Request)=>{
  await hashedQuota("global",600);
  const network=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);
  await hashedQuota("network:"+network,120);
 },
 // Separate global ceiling for write requests, in addition to view quota.
 reportQuota:async()=>{await hashedQuota("reports-global",30,"studio-publication-report-v1");},
 report:(slug:string,revision:number,reason:string)=>rpc("studio_publication_report_v1",{p_slug:slug,p_revision:revision,p_reason:reason}),
 readReports:(actor:string)=>rpc("studio_publication_reports_queue_v1",{p_actor:actor}),
 readOwner:(actor:string)=>rpc("studio_publication_owner_v1",{p_owner:actor}),
 change:(args:Record<string,unknown>)=>rpc("studio_publication_change_v1",args),
 readQueue:(actor:string)=>rpc("studio_publication_queue_v1",{p_actor:actor}),
 readPublic:(slug:string)=>rpc("studio_publication_view_v1",{p_slug:slug})
}));
