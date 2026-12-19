// Candidate only: no payment, grant, RPC write or distribution of funds.
import {studioBundleReleasedNetEvidence} from './platform-net-evidence.js';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const state=reason=>Object.freeze({kind:'review',reason,moneyMoved:false,activationAuthorized:false});
export async function inspectStudioBundleReleasedNet({enabled=false,context,receipt,snapshot,account,payments,reports,nowMs=Date.now()}={}){
 if(enabled!==true)return Object.freeze({kind:'disabled',moneyMoved:false,activationAuthorized:false});
 try{
  if(!uuid(context?.reservationId)||!uuid(context.ownerId)||context.reference!=='tamao-studio-bundle-'+context.reservationId.replaceAll('-','')||
   context.currency!=='BRL'||!int(context.grossCents)||context.grossCents<1||context.grossCents>11800||
   account?.verifiedPlatform!==true||account.sellerId!==context.sellerId||
   receipt?.kind!=='studio_bundle'||receipt.resource_id!==context.reservationId||receipt.owner_id!==context.ownerId||
   receipt.provider_order_id!==null||receipt.provider_payment_id!==context.providerPaymentId||receipt.external_reference!==context.reference||
   receipt.gross_cents!==context.grossCents||receipt.reversed!==false||!Number.isFinite(Date.parse(receipt.paid_at))||
   !Number.isFinite(Date.parse(context.claimedAt))||Date.parse(receipt.paid_at)<Date.parse(context.claimedAt)||
   snapshot?.passes!==true||snapshot.chargeAllowed!==false||snapshot.activationAuthorized!==false||
   snapshot.currency!=='BRL'||snapshot.total!==context.grossCents||
   !Array.isArray(snapshot.lines)||snapshot.lines.length<2||snapshot.lines.length>20)return state('BUNDLE_CONTEXT_INVALID');
  const lines=[...snapshot.lines].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  if(new Set(lines.map(l=>l.key)).size!==lines.length||lines.some(l=>!studioSectorDeliverySpec(l.key)||l.passes!==true||!int(l.grossCents)||!l.grossCents||!int(l.listCents)||!int(l.discountCents)||l.listCents-l.discountCents!==l.grossCents)||lines.reduce((n,l)=>n+l.grossCents,0)!==context.grossCents)return state('BUNDLE_LINES_INVALID');
  const proof=studioBundleReleasedNetEvidence({receipt,sellerId:context.sellerId,payments,reports,nowMs});
  if(!proof.eligible)return state(proof.reason);
  // Exact largest remainder allocation of verified actual net, not estimated fee.
  const total=BigInt(context.grossCents),net=BigInt(proof.netCents);
  const shares=lines.map(l=>{const weight=BigInt(l.grossCents);return {key:l.key,grossCents:l.grossCents,netCents:Number(net*weight/total),remainder:net*weight%total};});
  let rest=proof.netCents-shares.reduce((n,l)=>n+l.netCents,0);
  for(const row of [...shares].sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.key<b.key?-1:1)){if(!rest)break;row.netCents++;rest--;}
  if(rest!==0||shares.some(l=>l.netCents>l.grossCents))return state('BUNDLE_ALLOCATION_INVALID');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof.reportCsv));
  const reportSha256=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  return Object.freeze({kind:'net_verified',reservationId:context.reservationId,providerPaymentId:proof.providerPaymentId,grossCents:context.grossCents,netCents:proof.netCents,actualProviderCents:context.grossCents-proof.netCents,evidenceReference:proof.evidenceReference,releaseDate:proof.releaseDate,reportSha256,
   lines:Object.freeze(shares.map(({remainder,...l})=>Object.freeze({...l,actualProviderCents:l.grossCents-l.netCents}))),moneyMoved:false,activationAuthorized:false});
 }catch{return state('BUNDLE_PROOF_UNAVAILABLE');}
}
