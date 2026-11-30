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
import {createStudioExtraHandler,studioExtraRpcError} from "../_shared/studio-extra-api-candidate-v1.mjs";
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)studioExtraRpcError(error);
 return data;
}
Deno.serve(createStudioExtraHandler({
 enabled:enabled("STUDIO_EXTRA_ENABLED"),authenticate,
 quota:async(owner:string)=>{await enforceApiQuota(admin,{userId:owner,actionName:"studio-extra-v1",limit:60,windowSeconds:60});},
 list:(owner:string)=>rpc("studio_extra_list_candidate_v1",{p_owner:owner}),
 read:(owner:string,id:string)=>rpc("studio_extra_read_candidate_v1",{p_owner:owner,p_id:id}),
 write:(args:Record<string,unknown>)=>rpc("studio_extra_write_candidate_v1",args)
}));
