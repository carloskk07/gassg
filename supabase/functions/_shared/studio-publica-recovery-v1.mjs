// Private, provider-GET-only recovery batch. No identity/lease comes from a browser.
import {publicaPlan} from './studio-publica-plans-v1.mjs';
import {observePublicaReceipt} from './studio-publica-observe-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const jobKeys=['orderId','ownerId','productKey','grossCents','durationDays','leaseToken'];
function validJob(j){
 const p=publicaPlan(j?.productKey);
 return !!p&&exact(j,jobKeys)&&uuid(j.orderId)&&uuid(j.ownerId)&&uuid(j.leaseToken)&&j.grossCents===p.cents&&j.durationDays===p.days;
}
/** @param {{enabled?:boolean,rpc?:Function,verifyAccount?:Function,provider?:object}} [options] */
export async function runPublicaRecoveryBatch({enabled=false,rpc,verifyAccount,provider}={}){
 const summary={state:'disabled',checked:0,saved:0,counts:{},moneyMoved:false};
 if(enabled!==true)return summary;
 if(typeof rpc!=='function'||typeof verifyAccount!=='function')return {...summary,state:'unavailable'};
 const call=async(name,args)=>{
  const r=await rpc(name,args);
  if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('PUBLICA_RECOVERY_RPC');
  return r.data;
 };
 let batch;
 try{batch=await call('studio_publica_recovery_claim_v1',{p_limit:2});}catch{return {...summary,state:'unavailable'};}
 if(!exact(batch,['enabled','items'])||typeof batch.enabled!=='boolean'||!Array.isArray(batch.items)||batch.items.length>2||!batch.items.every(validJob)||new Set(batch.items.map(j=>j.orderId)).size!==batch.items.length)return {...summary,state:'review'};
 if(!batch.enabled)return summary;
 let verified;
 try{verified=await verifyAccount();}catch{/* fail closed */}
 const accountReady=verified?.kind==='verified'&&verified.account?.verifiedPlatform===true;
 summary.state=accountReady?'completed':'unavailable';
 for(const job of batch.items){
  const {orderId,ownerId,productKey:sectorProductKey,leaseToken}=job,ids={p_order:orderId,p_owner:ownerId};
  const loadContext=async args=>{
   if(args.p_order!==orderId||args.p_owner!==ownerId)throw Error('PUBLICA_RECOVERY_SCOPE');
   const c=await call('studio_premium_context_candidate_v1',ids);
   return c?.expected?.id===orderId&&c.expected.ownerId===ownerId&&c.expected.productKey===sectorProductKey&&c.expected.grossCents===job.grossCents?c:null;
  };
  let result='retry';
  try{
   if(!accountReady)throw Error('PUBLICA_RECOVERY_ACCOUNT');
   const observed=await observePublicaReceipt({orderId,ownerId,sectorProductKey,loadContext,verifyAccount:async()=>verified,provider,rpc});
   if(observed?.kind==='retry')result='retry';
   else if(observed?.kind==='held_for_review')result='held';
   else if(observed?.kind==='none')result='pending';
   else if(observed?.kind!=='recorded')result='review';
   else{
    const current=await loadContext(ids);
    if(!current)result='review';
    else if(current.receiptState==='revoked'||current.grantState==='revoked')result='reversed';
    else if(current.receiptState==='held'||current.grantState==='held'||current.reversedCents>0)result='held';
    else if(current.receiptState==='confirmed'&&current.reversedCents===0){
     result='payment_confirmed';
     try{
      const term=await call('studio_publica_deliver_v1',{p_order:orderId});
      const start=Date.parse(term?.startsAt),end=Date.parse(term?.expiresAt);
      if(exact(term,['orderId','startsAt','expiresAt'])&&term.orderId===orderId&&Number.isFinite(start)&&Number.isFinite(end)&&end-start===job.durationDays*86400000)result='delivered';
     }catch{/* Keep paid receipt; the next lease retries delivery. */}
    }else result='pending';
   }
  }catch{/* Network or DB failure is not payment failure. */}
  if(result==='retry'&&summary.state==='completed')summary.state='incomplete';
  summary.checked++;
  summary.counts[result]=(summary.counts[result]||0)+1;
  try{
   if(await call('studio_publica_recovery_finish_v1',{p_order:orderId,p_token:leaseToken,p_result:result})===true)summary.saved++;
   else summary.state='incomplete';
  }catch{summary.state='incomplete';}
 }
 if(summary.state==='completed'){
  try{if(await call('studio_publica_recovery_heartbeat_v1',{})!==true)summary.state='incomplete';}
  catch{summary.state='incomplete';}
 }
 return summary;
}
