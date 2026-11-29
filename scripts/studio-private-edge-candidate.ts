// Candidate staged exclusively by the disposable integration workflow.
// No production deployment or browser service credential.
import "jsr:@supabase/functions-js@2.117.2/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.117.2";
import {enforceApiQuota} from "../_shared/domain.js";
import {createStudioPrivateHandler,studioRpcError} from "../_shared/studio-private-api-v1.mjs";

const url=Deno.env.get("SUPABASE_URL")||"";
const keys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const pub=keys.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
if(!url||!pub||!secret)throw Error("Studio configuration unavailable");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=createClient(url,pub,options);
const admin=createClient(url,secret,options);
async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await admin.rpc(name,args);
 if(error)studioRpcError(error);
 return data;
}
Deno.serve(createStudioPrivateHandler({
 authenticate:async(token:string)=>{
  const {data,error}=await auth.auth.getUser(token);
  return error?null:data.user;
 },
 quota:async(owner:string)=>{
  await enforceApiQuota(admin,{userId:owner,actionName:"studio-private-v1",limit:30,windowSeconds:60});
 },
 read:(owner:string)=>rpc("studio_draft_owner_v1",{p_owner:owner}),
 write:(args:Record<string,unknown>)=>rpc(args.p_action==="create"?"studio_draft_write_v1":"studio_draft_change_v1",args)
}));
