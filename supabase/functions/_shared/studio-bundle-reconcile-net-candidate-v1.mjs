// Trusted internal worker only: re-read the provider and release CSV from
// the central receivable account. No route, transfer, award or new charge.
import {inspectStudioBundleReleasedNet} from './studio-bundle-net-candidate-v1.mjs';
import {bindStudioBundlePaymentCandidate} from './studio-bundle-payment-binding-candidate-v1.mjs';
import {mercadoPagoFetch,readMercadoPagoJson,verifyPlatformMercadoPagoReceiver} from './mercadopago.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const file=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const state=kind=>Object.freeze({kind,moneyMoved:false,activationAuthorized:false});
export async function reconcileStudioBundleNetCandidate({enabled=false,realize=false,allocate=false,ownerId,reservationId}={},deps={}){
 if(enabled!==true)return state('disabled');
 const {rpc,loadIdentity,getEnv,getReports,getCsv,verifyAccount=verifyPlatformMercadoPagoReceiver,fetchPayment=mercadoPagoFetch,readJson=readMercadoPagoJson,now=Date.now}=deps;
 if(!uuid(ownerId)||!uuid(reservationId)||typeof realize!=='boolean'||typeof allocate!=='boolean'||allocate&&!realize||[rpc,loadIdentity,getEnv,getReports,getCsv,verifyAccount,fetchPayment,readJson,now].some(f=>typeof f!=='function'))return state('review');
 try{
  const id=await loadIdentity(ownerId);
  if(id?.id!==ownerId||id.confirmed!==true||id.anonymous!==false)return state('unavailable');
  const data=await rpc('studio_bundle_finance_context_candidate_v1',{p_reservation:reservationId,p_owner:ownerId});
  if(data?.error||!data?.data)return state('unavailable');
  const {context:c,receipt:r,snapshot,recordedEvidenceReference,recordedReportSha256}=structuredClone(data.data);
  if(c?.reservationId!==reservationId||c.ownerId!==ownerId||!/^\d{5,20}$/.test(c.providerPaymentId??'')||
   r?.provider_payment_id!==c.providerPaymentId||r.resource_id!==reservationId||r.owner_id!==ownerId||
   r.held!==false||r.reversed!==false||r.gross_cents!==c.grossCents||r.external_reference!==c.reference||
   snapshot?.total!==c.grossCents||!Number.isFinite(Date.parse(r.paid_at)))return state('review');
  const v=await verifyAccount(getEnv),account=v?.account;
  if(v?.kind!=='verified'||account?.verifiedPlatform!==true||account.sellerId!==c.sellerId||typeof account.token!=='string')return state('review');
  let names;
  if(recordedEvidenceReference!==null){
   const m=typeof recordedEvidenceReference==='string'&&recordedEvidenceReference.match(/^mp-release:([A-Za-z0-9][A-Za-z0-9._-]{7,140}[.]csv):([1-9][0-9]{4,19})$/);
   if(!m||m[2]!==c.providerPaymentId||!hash(recordedReportSha256))return state('review');
   names=[m[1]];
  }else{
   if(recordedReportSha256!==null)return state('review');
   if(realize)return state('awaiting_release');
   const discovery=await getReports({status:'paid',paid_at:r.paid_at},account);
   if(discovery?.complete!==true)return state('coverage_incomplete');
   names=discovery.files;
   if(!Array.isArray(names)||names.length>10||new Set(names).size!==names.length||names.some(n=>!file(n)))return state('review');
   if(!names.length)return state('awaiting_report');
  }
  const reports=[];let bytes=0;
  for(const fileName of names){
   const csv=await getCsv(fileName,account);
   if(typeof csv!=='string'||!csv.length)return state('review');
   bytes+=new TextEncoder().encode(csv).length;if(bytes>16000000)return state('review');
   reports.push({fileName,csv});
  }
  // The final provider GET must occur after downloading the release report.
  // Reuse the exact canonical matching and persistent hold writer.
  let payment=null,observed=null;
  const bound=await bindStudioBundlePaymentCandidate(ownerId,reservationId,{enabled:true,loadContext:async()=>c,loadIdentity,getEnv,now,verifyAccount:async()=>{
   const fresh=await verifyAccount(getEnv);
   return fresh?.kind==='verified'&&fresh.account?.sellerId===account.sellerId&&fresh.account?.token===account.token?fresh:{kind:'review'};
  },fetchPayment:async(path,opts)=>{
   if(opts.method!=='GET')throw Error('BUNDLE_READ_ONLY');
   const response=await fetchPayment(path,opts);
   if(!response?.ok)return response;
   const raw=await readJson(response);
   if(path==='/v1/payments/'+c.providerPaymentId)payment=structuredClone(raw);
   return {ok:true,data:raw};
  },readJson:async response=>response.data,rpc:async(name,args)=>{
   const result=await rpc(name,args);
   if(name==='studio_bundle_bind_payment_candidate_v1'&&!result?.error&&result?.data==='replayed')observed=args.p_observed;
   return result;
  }});
  if(bound.kind!=='replayed'||!payment||!observed)return state('blocked');
  const proof=await inspectStudioBundleReleasedNet({enabled:true,context:c,receipt:r,snapshot,account,payments:[payment],reports,nowMs:now()});
  if(proof.kind!=='net_verified')return state(proof.reason==='PLATFORM_RELEASE_NOT_FOUND'?'awaiting_report':'review');
  if(proof.providerPaymentId!==c.providerPaymentId||proof.reservationId!==reservationId)return state('review');
  const result=await rpc('studio_bundle_record_net_candidate_v1',{p_reservation:reservationId,p_owner:ownerId,p_payment:c.providerPaymentId,p_seller:c.sellerId,p_reference:c.reference,p_gross:proof.grossCents,p_net:proof.netCents,p_release:proof.releaseDate,p_observed:observed,p_sha:proof.reportSha256,p_evidence:proof.evidenceReference,p_lines:proof.lines,p_realize:realize});
  if(result?.error||!['recorded','replayed','realized','disabled','blocked','review','awaiting_delivery','awaiting_completion','awaiting_release'].includes(result?.data))return state('review');
  if(allocate&&['realized','replayed'].includes(result.data)){
   const benefit=await rpc('studio_bundle_allocate_benefits_candidate_v1',{p_reservation:reservationId,p_owner:ownerId,p_payment:c.providerPaymentId,p_observed:observed,p_net:proof.netCents,p_sha:proof.reportSha256,p_evidence:proof.evidenceReference});
   if(benefit?.error||!['pending','replayed','disabled','blocked','review','unavailable','policy_paused','outside_policy','awaiting_close','awaiting_realization'].includes(benefit?.data?.state))return state('review');
   return Object.freeze({...state(result.data),benefits:benefit.data.state});
  }
  return state(result.data);
 }catch{return state('review');}
}
