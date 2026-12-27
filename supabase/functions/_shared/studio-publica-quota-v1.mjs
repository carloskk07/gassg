// Non-user operations share a server-selected scope, never an invented account.
import {DomainError,sha256Hex} from './domain.js';
export async function enforceApiQuota(admin,{secret,key,limit,actionName}){
 const hash=await sha256Hex(secret+':studio-publica-v1:'+key);
 const {data,error}=await admin.rpc('consume_hashed_api_quota',{p_key_hash:hash,p_action_name:actionName,p_limit:limit,p_window_seconds:60});
 if(error||!data)throw new DomainError('UNAVAILABLE','',503);
 if(data.allowed!==true)throw new DomainError('RATE_LIMITED','',429);
}
