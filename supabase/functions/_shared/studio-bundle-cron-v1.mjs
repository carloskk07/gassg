// Reuse authenticated coupon-net-auto cron. One leased reservation, no POST
// or new payment instrument. Deliver the previously consented private bytes.
import {bindStudioBundlePaymentCandidate} from './studio-bundle-payment-binding-candidate-v1.mjs';
import {deliverPreparedStudioBundleCandidate} from '../../../scripts/studio-bundle-delivery-candidate-v1.mjs';
import {reconcileStudioBundleNetCandidate} from './studio-bundle-reconcile-net-candidate-v1.mjs';
import {verifyPlatformMercadoPagoReceiver,readMercadoPagoJson} from './mercadopago.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const result=(state,checked=0)=>({source:'studio_bundle_cron_v1',state,checked,newChargesCreated:0,moneyMoved:false,redemptionAuthorized:false});
/** @param {{getEnv?:(key:string)=>string|undefined,client?:any,read?:(path:string,token:string)=>Promise<any>,getReports?:(query:any,token:string)=>Promise<any>,getCsv?:(name:string,token:string)=>Promise<string>,inspect?:boolean,fetchImpl?:typeof fetch}} options */
export async function runStudioBundleCron({getEnv,client,read,getReports,getCsv,inspect=false,fetchImpl}={}){
 if(inspect!==false||getEnv?.('STUDIO_BUNDLE_CRON_ENABLED')!=='true')return result('disabled');
 try{
  const claim=await client.rpc('studio_bundle_cron_claim_v1');
  if(claim.error)return result('review');
  const c=claim.data;
  if(['disabled','idle'].includes(c?.state))return result(c.state);
  if(c?.state!=='claimed'||!uuid(c.ownerId)||!uuid(c.reservationId)||['bound','delivered','netRecorded','realized','allocated','realize','allocate'].some(k=>typeof c[k]!=='boolean'))return result('review');
  const ownerId=c.ownerId,reservationId=c.reservationId;
  const owner=await client.auth.admin.getUserById(ownerId),u=owner.data?.user;
  if(owner.error||u?.id!==ownerId||u.is_anonymous!==false||!Number.isFinite(Date.parse(u.email_confirmed_at??''))||Date.parse(u.email_confirmed_at)>Date.now()||typeof u.email!=='string')return result('review',1);
  const identity={id:ownerId,confirmed:true,anonymous:false,email:u.email};
  const rpc=async(name,args)=>{
   if(!['studio_bundle_pix_context_candidate_v1','studio_bundle_bind_payment_candidate_v1','studio_bundle_hold_payment_candidate_v1','studio_bundle_deliver_prepared_candidate_v1','studio_bundle_finance_context_candidate_v1','studio_bundle_record_net_candidate_v1','studio_bundle_allocate_benefits_candidate_v1'].includes(name)||args.p_owner!==ownerId||args.p_reservation!==reservationId)throw Error('STUDIO_BUNDLE_CRON_SCOPE');
   return client.rpc(name,args);
  };
  const deps={rpc,getEnv,loadIdentity:async id=>id===ownerId?identity:null,loadContext:async a=>{
   if(a.ownerId!==ownerId||a.reservationId!==reservationId)return null;
   const r=await rpc('studio_bundle_pix_context_candidate_v1',{p_owner:ownerId,p_reservation:reservationId});return r.error?null:r.data;
  },verifyAccount:async()=>verifyPlatformMercadoPagoReceiver(getEnv,{fetchImpl}),
  fetchPayment:async(path,opts)=>{
   if(opts.method!=='GET'||!/^\/v1\/payments\/[1-9][0-9]{4,19}$/.test(path)&&!/^\/v1\/payments\/search\?external_reference=tamao-studio-bundle-[a-f0-9]{32}&limit=2&offset=0$/.test(path))throw Error('STUDIO_BUNDLE_CRON_PATH');
   return read(path,opts.accessToken);
  },readJson:readMercadoPagoJson,getReports:(q,a)=>getReports(q,a.token),getCsv:(name,a)=>getCsv(name,a.token)};
  // The first pass binds and delivers even if the customer closed the page.
  // Delivery does its own fresh proof. Later passes discover and record net.
  if(!c.delivered){
   const out=await deliverPreparedStudioBundleCandidate({enabled:true,ownerId,reservationId},deps);
   return result(out.kind,1);
  }
  if(c.allocated||c.netRecorded&&!c.realize){
   // Keep checking adverse events throughout the life of a bound payment.
   const out=await bindStudioBundlePaymentCandidate(ownerId,reservationId,{enabled:true,...deps});
   return result(out.kind,1);
  }
  const out=await reconcileStudioBundleNetCandidate({enabled:true,ownerId,reservationId,realize:c.netRecorded&&c.realize,allocate:c.netRecorded&&c.realize&&c.allocate},deps);
  return {...result(out.kind,1),benefits:out.benefits??null};
 }catch{return result('review');}
}
