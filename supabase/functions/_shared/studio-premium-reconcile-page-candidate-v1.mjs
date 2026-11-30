// Server-only disposable worker. One bounded page per phase per invocation.
// Cursor storage and production scheduler are separate deployment concerns.
import {reconcileStudioNetCandidate} from './studio-premium-net-reconcile-candidate-v1.mjs';
const phases=['net','realization','allocation','benefits'];
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const states=new Set(['disabled','review','unavailable','recorded','replayed','blocked','awaiting_release','awaiting_delivery','awaiting_completion','realized','provider_unavailable','awaiting_report','coverage_incomplete','requires_review','reversed','proof_rechecked','not_allocated','allocation_checked']);
export async function runStudioReconcilePageCandidate({enabled=false,phase,after=null}={},deps={}){
 const summary={phase:phases.includes(phase)?phase:null,enabled:enabled===true,checked:0,counts:{},nextCursor:after,hasMore:false,moneyMoved:false,redemptionAuthorized:false};
 if(enabled!==true)return {...summary,nextCursor:null};
 if(!phases.includes(phase)||(after!==null&&!uuid(after)))throw Error('STUDIO_WORKER_INPUT');
 const page=await deps.loadPage({p_phase:phase,p_after:after,p_limit:2});
 if(!page||page.phase!==phase||typeof page.enabled!=='boolean'||typeof page.hasMore!=='boolean'||!Array.isArray(page.items)||page.items.length>2||(!page.enabled&&(page.items.length||page.hasMore||page.nextCursor!==null)))throw Error('STUDIO_WORKER_PAGE');
 let previous=after;
 for(const item of page.items){
  if(!item||Object.keys(item).length!==2||!uuid(item.orderId)||!uuid(item.ownerId)||(previous!==null&&item.orderId<=previous))throw Error('STUDIO_WORKER_ORDER');
  previous=item.orderId;
 }
 if(page.hasMore?(page.items.length!==2||page.nextCursor!==previous):page.nextCursor!==null)throw Error('STUDIO_WORKER_CURSOR');
 if(!page.enabled)return {...summary,enabled:false,nextCursor:null};
 for(const item of page.items){
  const r=await reconcileStudioNetCandidate({enabled:true,realizationEnabled:phase==='realization',benefitRecheckEnabled:phase==='benefits',allocationEnabled:phase==='allocation',orderId:item.orderId,ownerId:item.ownerId},deps);
  const state=states.has(r?.state)?r.state:'review';
  summary.counts[state]=(summary.counts[state]||0)+1;
  summary.checked++;
 }
 return {...summary,nextCursor:page.nextCursor,hasMore:page.hasMore};
}

// Do not expose cursor or lease token in operational diagnostics.
export async function runStudioReconcileCycleCandidate({enabled=false,phase}={},deps={}){
 const report={phase:phases.includes(phase)?phase:null,state:'disabled',checked:0,counts:{},moneyMoved:false,redemptionAuthorized:false};
 if(enabled!==true)return report;
 if(!phases.includes(phase))throw Error('STUDIO_CYCLE_PHASE');
 const lease=await deps.claim({p_phase:phase});
 if(lease?.state==='disabled'||lease?.state==='busy')return {...report,state:lease.state};
 if(lease?.state!=='claimed'||lease.phase!==phase||!uuid(lease.token)||(lease.after!==null&&!uuid(lease.after)))throw Error('STUDIO_CYCLE_LEASE');
 // If the job crashes, let the lease expire; never advance incomplete work.
 const page=await runStudioReconcilePageCandidate({enabled:true,phase,after:lease.after},deps);
 if(!page.enabled)return report;
 const saved=await deps.finish({p_phase:phase,p_token:lease.token,p_after:lease.after,p_next:page.nextCursor,p_more:page.hasMore});
 return {...report,state:saved==='saved'?'completed':'stale',checked:page.checked,counts:page.counts};
}
