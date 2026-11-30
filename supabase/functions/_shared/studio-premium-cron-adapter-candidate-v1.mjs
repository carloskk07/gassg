// Candidate hook for the existing authenticated coupon-net-auto machine worker.
// No new HTTP endpoint, provider POST, scheduler, or account fallback.
import {runStudioReconcileCycleCandidate} from './studio-premium-reconcile-page-candidate-v1.mjs';
import {verifyPremiumPlatformAccount} from './studio-premium-platform-account-candidate-v1.mjs';
const phases=['net','realization','allocation','benefits'];
const unavailable=()=>({source:'studio_premium_reconcile_candidate',state:'unavailable',checked:0,moneyMoved:false,redemptionAuthorized:false});
/**
 * @param {{getEnv?:(key:string)=>string|undefined,client?:any,providerGet?:(path:string,token:string)=>Promise<any>,getReports?:(query:any,token:string)=>Promise<any>,getCsv?:(name:string,token:string)=>Promise<string>,inspect?:boolean,nowMs?:number,fetchImpl?:typeof fetch}} options
 */
export async function runStudioCronCandidate({getEnv,client,providerGet,getReports,getCsv,inspect=false,nowMs=Date.now(),fetchImpl}={}){
 const base={source:'studio_premium_reconcile_candidate',state:'disabled',checked:0,moneyMoved:false,redemptionAuthorized:false};
 if(inspect!==false||typeof getEnv!=='function'||getEnv('STUDIO_PREMIUM_CRON_ENABLED')!=='true'||getEnv('STUDIO_PREMIUM_PROVIDER_READ_ENABLED')!=='true')return base;
 if(!Number.isSafeInteger(nowMs)||nowMs<0)return unavailable();
 try{
  // Oldest eligible completed phase wins. Disabled or leased phases are
  // skipped; at most one bounded page is processed per cron invocation.
  const {data:controls,error:ce}=await client.from('studio_premium_controls_candidate_v1').select('net_enabled,realization_enabled').eq('singleton',true).single();
  if(ce||typeof controls?.net_enabled!=='boolean'||typeof controls?.realization_enabled!=='boolean')return unavailable();
  if(!controls.net_enabled)return base;
  const {data:rows,error:re}=await client.from('studio_premium_reconcile_cursor_candidate_v1').select('phase,lease_until,last_completed_at').limit(5);
  if(re||!Array.isArray(rows)||rows.length!==4||new Set(rows.map(r=>r.phase)).size!==4||rows.some(r=>!phases.includes(r.phase)||[r.lease_until,r.last_completed_at].some(x=>x!==null&&(typeof x!=='string'||!Number.isFinite(Date.parse(x))))))return unavailable();
  const eligible=rows.filter(r=>(controls.realization_enabled||r.phase==='net')&&(r.lease_until===null||Date.parse(r.lease_until)<=nowMs));
  eligible.sort((a,b)=>(a.last_completed_at===null?-1:Date.parse(a.last_completed_at))-(b.last_completed_at===null?-1:Date.parse(b.last_completed_at))||phases.indexOf(a.phase)-phases.indexOf(b.phase));
  if(!eligible.length)return {...base,state:'busy'};
  const rpc=async(name,args)=>{const {data,error}=await client.rpc(name,args);if(error)throw Error('STUDIO_CRON_RPC');return data;};
  // Fresh account proof once per invocation, no token in diagnostics.
  let verified;
  // Bound extra provider pressure even when discovery nominates ten reports.
  // A later cursor cycle can retry incomplete evidence, never mark it settled.
  let providerCalls=0;
  const budget=()=>{if(++providerCalls>12)throw Error('STUDIO_CRON_PROVIDER_BUDGET');};
  const account=async()=>verified??=await verifyPremiumPlatformAccount(getEnv,{fetchImpl});
  const same=a=>a?.verifiedPlatform===true&&a===verified?.account;
  const cycle=await runStudioReconcileCycleCandidate({enabled:true,phase:eligible[0].phase},{
   claim:a=>rpc('studio_premium_reconcile_claim_candidate_v1',a),
   finish:a=>rpc('studio_premium_reconcile_finish_candidate_v1',a),
   loadPage:a=>rpc('studio_premium_reconcile_page_candidate_v1',a),
   loadContext:a=>rpc('studio_premium_net_context_candidate_v1',a),
   record:a=>rpc('studio_premium_record_net_candidate_v1',a),
   realize:a=>rpc('studio_premium_realize_candidate_v1',a),
   recheckBenefits:a=>rpc('studio_premium_benefit_recheck_candidate_v1',a),
   allocateBenefits:a=>rpc('studio_premium_allocate_rechecked_candidate_v1',a),
   flagReview:a=>rpc('studio_premium_flag_net_review_candidate_v1',a),
   verifyAccount:account,
   providerGet:(path,a)=>{if(!same(a)||!/^\/v1\/payments\/[1-9][0-9]{4,19}$/.test(path))throw Error('STUDIO_CRON_PAYMENT');budget();return providerGet(path,a.token);},
   getReports:(query,a)=>{if(!same(a))throw Error('STUDIO_CRON_ACCOUNT');budget();return getReports(query,a.token);},
   getCsv:(name,a)=>{if(!same(a)||!(/^[A-Za-z0-9][A-Za-z0-9._-]{7,140}\.csv$/).test(name))throw Error('STUDIO_CRON_CSV');budget();return getCsv(name,a.token);}
  });
  return {source:base.source,...cycle};
 }catch{return unavailable();}
}
