// S4 candidate, NOT wired to a deployed endpoint. A future server adapter
// must atomically persist a one-shot issuance claim before supplying post.
// No automatic retry, even after timeout. Recover using canonical GET only.
import {readPremiumProviderEvidence} from './studio-premium-provider-proof-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const state=kind=>Object.freeze({kind});
export async function requestPremiumPixCandidate({checkoutEnabled,readEnabled,orderId,ownerId}={},deps={}){
 if(checkoutEnabled!==true||readEnabled!==true)return state('disabled');
 if(!uuid(orderId)||!uuid(ownerId))return state('review');
 for(const key of ['loadContext','verifyAccount','loadIdentity','claim','post'])if(typeof deps[key]!=='function')throw Error('PREMIUM_CHECKOUT_ADAPTER_UNAVAILABLE');
 const c=await deps.loadContext({p_order:orderId,p_owner:ownerId}),e=c?.expected;
 if(!e||e.id!==orderId||e.ownerId!==ownerId||e.productKey!=='studio_extra_projects'||e.reference!=='tamao-studio-premium-'+orderId.replaceAll('-','')||e.currency!=='BRL'||!Number.isSafeInteger(e.grossCents)||e.grossCents<1||e.grossCents>1_000_000_000)return state('review');
 const now=Date.now(),created=Date.parse(e.createdAt);
 if(!Number.isFinite(created)||created>now)return state('review');
 const verified=await deps.verifyAccount();
 if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true||verified.account.sellerId!==e.sellerId)return state('review');
 // Existing or uncertain receipts must be recovered; never create another.
 if(c.receiptState!=='absent'||c.grantState!=='absent'||c.reversedCents!==0||e.providerPaymentId!==null)return state('recover');
 const evidence=await readPremiumProviderEvidence({readEnabled:true,expected:e,account:verified.account,observedAt:new Date(now).toISOString()},deps.provider);
 if(evidence.kind!=='none')return state('recover');
 const expires=created+86400000;
 if(expires<=Date.now()+60000)return state('expired');
 const identity=await deps.loadIdentity(ownerId);
 if(identity?.id!==ownerId||identity.confirmed!==true||identity.anonymous!==false||typeof identity.email!=='string'||identity.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email))return state('review');
 // Claim contract: durable, atomic and irreversible per order. An uncertain
 // or failed claim cannot authorize POST. Never reset claim on timeout.
 const claim=await deps.claim({p_order:orderId,p_owner:ownerId,p_seller:e.sellerId});
 if(claim!=='acquired')return state('recover');
 try{
  await deps.post('/v1/payments',{
   accessToken:verified.account.token,method:'POST',idempotencyKey:'studio-premium-v1-'+orderId,
   body:{transaction_amount:e.grossCents/100,description:'TAMÃO Studio — projetos adicionais',payment_method_id:'pix',
    external_reference:e.reference,date_of_expiration:new Date(expires).toISOString(),payer:{email:identity.email}}
  });
 }catch{/* Ambiguous outcome must always go through GET recovery. */}
 // Neither HTTP success nor an error proves the payment or QR. Do not expose
 // provider response, payer, token or a fabricated success to any UI.
 return state('recover');
}
