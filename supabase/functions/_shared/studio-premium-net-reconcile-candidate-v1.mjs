// Server-only candidate. No live endpoint, report generation, wallet, or payouts.
import {readPlatformNetEvidence} from './platform-net-evidence.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const result=state=>Object.freeze({state});
async function digest(s){
 if(typeof s!=='string'||s.length>8000000)throw Error('REPORT_INVALID');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function reconcileStudioNetCandidate({enabled,orderId,ownerId}={},deps={}){
 if(enabled!==true)return result('disabled');
 if(!uuid(orderId)||!uuid(ownerId))return result('review');
 const args={p_order:orderId,p_owner:ownerId};
 try{
  const context=await deps.loadContext(args),r=context?.receipt;
  if(!r||r.kind!=='studio_premium'||r.resource_id!==orderId||r.business_status!=='confirmed'||r.reversed!==false||r.external_reference!=='tamao-studio-premium-'+orderId.replaceAll('-','')||r.provider_order_id!==null||!Number.isSafeInteger(r.gross_cents)||r.gross_cents<1||!(/^[1-9][0-9]{4,19}$/).test(r.provider_payment_id||'')||!(/^[1-9][0-9]{3,19}$/).test(context.sellerId||''))return result('unavailable');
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
   const recorded=await deps.record({...args,p_seller:account.sellerId,p_payment:e.providerPaymentId,p_reference:r.external_reference,p_gross:r.gross_cents,p_net:e.netCents,p_release:e.releaseDate,p_report_sha:await digest(e.reportCsv),p_evidence_reference:e.evidenceReference});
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
