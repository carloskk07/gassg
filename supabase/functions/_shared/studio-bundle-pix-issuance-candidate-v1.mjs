// Unmounted server candidate. No production route or default POST transport.
import {prepareStudioBundlePixClaim} from './studio-bundle-pix-claim-candidate-v1.mjs';
import {verifyPlatformMercadoPagoReceiver} from './mercadopago.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const time=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):NaN;
const stable=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const state=kind=>Object.freeze({kind,chargeAllowed:false,activationAuthorized:false});
const emailOK=x=>typeof x==='string'&&x.length<=254&&/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(x);
const accountOK=v=>v?.kind==='verified'&&v.account?.verifiedPlatform===true&&typeof v.account.sellerId==='string'&&/^[1-9][0-9]{3,19}$/.test(v.account.sellerId)&&typeof v.account.token==='string'&&/^APP_USR-[^\s\x00-\x1f\x7f]{20,}$/.test(v.account.token);

// Acceptance loader is a future trusted, persisted, owner-scoped contract, NOT
// a client-provided flag. Until that contract and canonical settlement/delivery
// exist, this module must not be mounted or enabled in production.
export async function requestStudioBundlePixCandidate(owner,id,{enabled=false,readEnabled=false,loadReservation,loadAcceptance,loadIdentity,loadContext,getEnv,verifyAccount=verifyPlatformMercadoPagoReceiver,readPayment,rpc,catalog,ready,policy,fetchImpl,now=Date.now}={}){
 if(enabled!==true||readEnabled!==true)return state('disabled');
 if(!uuid(owner)||!uuid(id)||[loadReservation,loadAcceptance,loadIdentity,loadContext,getEnv,verifyAccount,readPayment,rpc,fetchImpl,now].some(f=>typeof f!=='function'))return state('review');
 let claimed=false;
 try{
  const stored=structuredClone(await loadReservation({ownerId:owner,reservationId:id}));
  if(stored?.id!==id||stored.ownerId!==owner||stored.snapshot?.passes!==true||stored.snapshot.chargeAllowed!==false||stored.snapshot.activationAuthorized!==false||!Number.isSafeInteger(stored.snapshot.total)||stored.snapshot.total<1||stored.snapshot.total>11800)return state('review');
  const created=time(stored.createdAt),expires=created+86400000;
  if(!Number.isFinite(created)||!Number.isFinite(now())||created>now())return state('review');
  if(expires<=now()+1860000)return state('expired');
  const acceptance=await loadAcceptance({ownerId:owner,reservationId:id});
  if(acceptance?.ownerId!==owner||acceptance.reservationId!==id||acceptance.accepted!==true||!Number.isFinite(time(acceptance.acceptedAt))||time(acceptance.acceptedAt)<created||time(acceptance.acceptedAt)>now()||stable(acceptance.snapshot)!==stable(stored.snapshot))return state('review');
  const identity=await loadIdentity(owner);
  if(identity?.id!==owner||identity.confirmed!==true||identity.anonymous!==false||!emailOK(identity.email))return state('review');
  const email=identity.email;
  const v=await verifyAccount(getEnv);
  if(!accountOK(v))return state('review');
  const sellerId=v.account.sellerId,token=v.account.token,reference='tamao-studio-bundle-'+id.replaceAll('-','');
  // Search by our exact reference before acquiring the irreversible claim.
  // Ambiguous, existing or malformed searches never authorize a new POST.
  const listing=await readPayment('/v1/payments/search?'+new URLSearchParams({external_reference:reference,limit:'2',offset:'0'}),{accessToken:token,method:'GET'});
  if(listing?.paging?.total!==0||listing.paging.offset!==0||!Array.isArray(listing.results)||listing.results.length!==0)return state('recover');
  // Reuse existing approved-catalog revalidation and atomic one-shot claim.
  const claim=await prepareStudioBundlePixClaim(owner,id,{enabled:true,loadReservation:async()=>stored,loadIdentity:async()=>identity,verifyAccount:async()=>v,rpc,catalog,ready,policy});
  if(claim.kind!=='claimed')return state(claim.kind==='expired'?'expired':claim.kind==='recover'?'recover':'review');
  claimed=true;
  // Independent persisted readback, never trust an unbound claim result.
  const c=await loadContext({ownerId:owner,reservationId:id});
  if(c?.reservationId!==id||c.ownerId!==owner||c.reference!==reference||c.sellerId!==sellerId||c.currency!=='BRL'||c.grossCents!==stored.snapshot.total||c.grossCents!==claim.grossCents||c.providerPaymentId!==null||time(c.createdAt)!==created||time(c.expiresAt)!==expires||time(claim.expiresAt)!==expires||!Number.isFinite(time(c.claimedAt))||time(c.claimedAt)<created||time(c.claimedAt)>now())return state('recover');
  const finalAccount=await verifyAccount(getEnv);
  if(!accountOK(finalAccount)||finalAccount.account.sellerId!==sellerId||finalAccount.account.token!==token||expires<=now()+1860000)return state('recover');
  // Explicitly injected transport only. The exact body is built server-side.
  // No response data is exposed, even on HTTP 2xx. Never retry POST.
  const response=await fetchImpl('https://api.mercadopago.com/v1/payments',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json','X-Idempotency-Key':'studio-bundle-v1-'+id},
   body:JSON.stringify({transaction_amount:c.grossCents/100,description:'TAMÃO Studio — compra agrupada',payment_method_id:'pix',external_reference:reference,date_of_expiration:new Date(expires).toISOString(),payer:{email}})
  });
  try{await response?.body?.cancel();}catch{}
  return state('recover');
 }catch{return state(claimed?'recover':'review');}
}
