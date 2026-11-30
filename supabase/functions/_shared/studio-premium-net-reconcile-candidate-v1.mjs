// Server-only candidate. No live endpoint, report generation, wallet, or payouts.
import {readPlatformNetEvidence} from './platform-net-evidence.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const result=state=>Object.freeze({state});
async function digest(s){
 if(typeof s!=='string'||s.length>8000000)throw Error('REPORT_INVALID');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function reconcileStudioNetCandidate({enabled,realizationEnabled=false,benefitRecheckEnabled=false,allocationEnabled=false,orderId,ownerId}={},deps={}){
 if(enabled!==true)return result('disabled');
 if([benefitRecheckEnabled,realizationEnabled,allocationEnabled].filter(x=>x===true).length>1)return result('review');
 if(!uuid(orderId)||!uuid(ownerId))return result('review');
 const args={p_order:orderId,p_owner:ownerId};
 try{
  const context=await deps.loadContext(args),r=context?.receipt;
  if(!r||r.kind!=='studio_premium'||r.resource_id!==orderId||r.business_status!=='confirmed'||r.reversed!==false||r.external_reference!=='tamao-studio-premium-'+orderId.replaceAll('-','')||r.provider_order_id!==null||!Number.isSafeInteger(r.gross_cents)||r.gross_cents<1||!(/^[1-9][0-9]{4,19}$/).test(r.provider_payment_id||'')||!(/^[1-9][0-9]{3,19}$/).test(context.sellerId||''))return result('unavailable');
  if((benefitRecheckEnabled===true||allocationEnabled===true)&&(!/^[a-f0-9]{64}$/.test(r.recorded_report_sha256||'')||typeof r.recorded_evidence_reference!=='string'||!r.recorded_evidence_reference))return result('unavailable');
  const verified=await deps.verifyAccount();
  if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true||verified.account.sellerId!==context.sellerId)return result('review');
  const account=verified.account;
  const read=await readPlatformNetEvidence(r,{
   sellerId:account.sellerId,
   providerGet:async path=>{if(path!=='/v1/payments/'+r.provider_payment_id)throw Error('PAYMENT_BINDING');return deps.providerGet(path,account);},
   getReports:query=>deps.getReports(query,account),
   getCsv:async name=>{const csv=await deps.getCsv(name,account);if(typeof csv!=='string'||csv.length>8000000)throw Error('REPORT_INVALID');return csv;},
   sha256:digest
  });
  if(read.status==='net_verified'){
   const e=read.evidence;
   const proof={...args,p_seller:account.sellerId,p_payment:e.providerPaymentId,p_reference:r.external_reference,p_gross:r.gross_cents,p_net:e.netCents,p_release:e.releaseDate,p_report_sha:await digest(e.reportCsv),p_evidence_reference:e.evidenceReference};
   const recorded=await deps.record(proof);
   if(allocationEnabled===true){
    if(recorded!=='replayed'||r.recorded_report_sha256!==proof.p_report_sha||r.recorded_evidence_reference!==proof.p_evidence_reference||typeof deps.allocateBenefits!=='function')return result(recorded==='blocked'?'blocked':'review');
    const checked=await deps.allocateBenefits(proof);
    if(!checked||checked.moneyMoved!==false||checked.redemptionAuthorized!==false)return result('review');
    if(checked.state!=='allocation_checked')return result(['review','unavailable'].includes(checked.state)?checked.state:'review');
    if(!['pending','unallocated','replayed','reversed','disabled','unavailable','outside_policy','awaiting_close'].includes(checked.pool)||!['pending','replayed','reversed','disabled','unavailable','outside_policy','below_cent'].includes(checked.direct))return result('review');
    return result('allocation_checked');
   }
   if(benefitRecheckEnabled===true){
    if(recorded!=='replayed'||r.recorded_report_sha256!==proof.p_report_sha||r.recorded_evidence_reference!==proof.p_evidence_reference||typeof deps.recheckBenefits!=='function')return result(recorded==='blocked'?'blocked':'review');
    const checked=await deps.recheckBenefits(proof);
    if(!checked||checked.moneyMoved!==false||checked.redemptionAuthorized!==false)return result('review');
    if(checked.state!=='proof_rechecked')return result(['blocked','disabled','review','unavailable','not_allocated'].includes(checked.state)?checked.state:'review');
    if(!['not_allocated','reversed','review','policy_paused','policy_review','awaiting_maturity','ready_for_release_review'].includes(checked.direct)||!['not_allocated','reversed','review','unallocated','terms_required','policy_paused','policy_review','awaiting_maturity','ready_for_release_review'].includes(checked.pool))return result('review');
    return Object.freeze({state:'proof_rechecked',direct:checked.direct,pool:checked.pool,moneyMoved:false,redemptionAuthorized:false});
   }
   // Only a successful fresh independent report + PSP observation can reach
   // the realization writer. Its transaction rechecks the SAME proof and
   // the product-specific delivered period under the canonical order lock.
   // The first net observation is not a historical recheck. A later pass
   // must independently prove it again before realization is attempted.
   if(realizationEnabled===true&&recorded==='replayed'&&r.recorded_report_sha256===proof.p_report_sha&&r.recorded_evidence_reference===proof.p_evidence_reference){
    if(typeof deps.realize!=='function')return result('review');
    const realized=await deps.realize(proof);
    return result(['realized','replayed','awaiting_release','awaiting_delivery','awaiting_completion','blocked','review','disabled'].includes(realized)?realized:'review');
   }
   return result(['recorded','replayed','blocked','review','disabled'].includes(recorded)?recorded:'review');
  }
  // Every contradictory re-observation of an existing verified receipt
  // blocks eligibility durably: changed report, remote status, amount,
  // seller or correlation conflict. A network exception or incomplete
  // discovery is retryable and does not erase historical proof.
  if(read.status==='requires_review'&&/^[a-f0-9]{64}$/.test(r.recorded_report_sha256||'')){
   const flagged=await deps.flagReview({...args,p_payment:r.provider_payment_id,p_report_sha:r.recorded_report_sha256});
   return result(flagged==='review'?'review':'unavailable');
  }
  return result(['awaiting_report','coverage_incomplete','requires_review','reversed'].includes(read.status)?read.status:'review');
 }catch{return result('provider_unavailable');}
}
