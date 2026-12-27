// S4 candidate, NOT wired to a deployed endpoint. A future server adapter
// must atomically persist a one-shot issuance claim before supplying post.
// No automatic retry, even after timeout. Recover using canonical GET only.
import {readMercadoPagoJson,mercadoPagoPixDeadline} from './mercadopago.js';
import {readPremiumProviderEvidence} from './studio-premium-provider-proof-v1.mjs';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
import {publicaPlan,publicaAmount,publicaDescription} from './studio-publica-plans-v1.mjs';
const exactProduct=(key,sector)=>sector===null?key==='studio_extra_projects':key===sector&&!!(studioSectorDeliverySpec(sector)||publicaPlan(sector));
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const state=kind=>Object.freeze({kind});
// Mercado Pago requires at least 30 minutes; keep one minute of headroom.
const PIX_MIN_ISSUANCE_REMAINING_MS=31*60*1000;
export async function requestPremiumPixCandidate({checkoutEnabled,readEnabled,orderId,ownerId,sectorProductKey=null}={},deps={}){
 if(checkoutEnabled!==true||readEnabled!==true)return state('disabled');
 if(!uuid(orderId)||!uuid(ownerId))return state('review');
 for(const key of ['loadContext','verifyAccount','loadIdentity','claim','post'])if(typeof deps[key]!=='function')throw Error('PREMIUM_CHECKOUT_ADAPTER_UNAVAILABLE');
 const c=await deps.loadContext({p_order:orderId,p_owner:ownerId}),e=c?.expected;
 if(!e||e.id!==orderId||e.ownerId!==ownerId||!exactProduct(e.productKey,sectorProductKey)||e.reference!=='tamao-studio-premium-'+orderId.replaceAll('-','')||e.currency!=='BRL'||!Number.isSafeInteger(e.grossCents)||e.grossCents<1||e.grossCents>1_000_000_000||!publicaAmount(e.productKey,e.grossCents))return state('review');
 const now=Date.now(),created=Date.parse(e.createdAt);
 if(!Number.isFinite(created)||created>now)return state('review');
 const verified=await deps.verifyAccount();
 if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true||verified.account.sellerId!==e.sellerId)return state('review');
 // Existing or uncertain receipts must be recovered; never create another.
 if(c.receiptState!=='absent'||c.grantState!=='absent'||c.reversedCents!==0||e.providerPaymentId!==null)return state('recover');
 const evidence=await readPremiumProviderEvidence({readEnabled:true,expected:e,account:verified.account,sectorProductKey,observedAt:new Date(now).toISOString()},deps.provider);
 if(evidence.kind!=='none')return state('recover');
 const expires=created+86400000;
 if(expires<=Date.now()+PIX_MIN_ISSUANCE_REMAINING_MS)return state('expired');
 const identity=await deps.loadIdentity(ownerId);
 if(identity?.id!==ownerId||identity.confirmed!==true||identity.anonymous!==false||typeof identity.email!=='string'||identity.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email))return state('review');
 if(expires<=Date.now()+PIX_MIN_ISSUANCE_REMAINING_MS)return state('expired');
 // Claim contract: durable, atomic and irreversible per order. An uncertain
 // or failed claim cannot authorize POST. Never reset claim on timeout.
 const claim=await deps.claim({p_order:orderId,p_owner:ownerId,p_seller:e.sellerId});
 if(claim!=='acquired')return state('recover');
 try{
  await deps.post('/v1/payments',{
   accessToken:verified.account.token,method:'POST',idempotencyKey:'studio-premium-v1-'+orderId,
   body:{transaction_amount:e.grossCents/100,description:publicaDescription(sectorProductKey)||(sectorProductKey===null?'TAMÃO Studio — projetos adicionais':'TAMÃO Studio — pacote profissional'),payment_method_id:'pix',
    external_reference:e.reference,date_of_expiration:new Date(expires).toISOString(),payer:{email:identity.email}}
  });
 }catch{/* Ambiguous outcome must always go through GET recovery. */}
 // Neither HTTP success nor an error proves the payment or QR. Do not expose
 // provider response, payer, token or a fabricated success to any UI.
 return state('recover');
}

// Parse a bounded ASCII EMV payload without accepting duplicate tags,
// trailing data or a checksum that does not cover the entire payload.
function parseEmv(value){
 const fields=new Map();
 for(let i=0;i<value.length;){
  const header=value.slice(i,i+4);
  if(!/^\d{4}$/.test(header))return null;
  const tag=header.slice(0,2),len=Number(header.slice(2));
  if(!len||fields.has(tag)||i+4+len>value.length)return null;
  fields.set(tag,value.slice(i+4,i+4+len));i+=4+len;
 }
 return fields;
}
function crc16(value){
 let crc=0xffff;
 for(const c of value){crc^=c.charCodeAt(0)<<8;for(let j=0;j<8;j++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;}
 return crc.toString(16).toUpperCase().padStart(4,'0');
}
export function validatePremiumPixCode(value,cents){
 if(typeof value!=='string'||value.length<30||value.length>1024||!/^[ -~]+$/.test(value)||!/^000201/.test(value)||!/6304[0-9A-F]{4}$/.test(value))return false;
 if(crc16(value.slice(0,-4))!==value.slice(-4))return false;
 const fields=parseEmv(value);
 if(!fields||fields.get('00')!=='01'||fields.get('01')!=='12'||fields.get('53')!=='986'||fields.get('58')!=='BR'||[...fields.keys()].at(-1)!=='63')return false;
 if(fields.has('54')&&(!/^\d{1,8}\.\d{2}$/.test(fields.get('54'))||Math.round(Number(fields.get('54'))*100)!==cents))return false;
 const pix=[...fields].filter(([tag])=>Number(tag)>=26&&Number(tag)<=51).map(([,v])=>parseEmv(v)).filter(v=>v?.get('00')?.toLowerCase()==='br.gov.bcb.pix');
 return pix.length===1&&!!pix[0].get('25')&&!pix[0].has('01');
}
// Authenticated server adapter must derive ownerId from Auth; this candidate
// does not publish an endpoint, issue payments, mutate receipts or grant access.
// Return only a verified copy-and-paste payload for local QR rendering.
export async function recoverPremiumPixCandidate({readEnabled,orderId,ownerId,sectorProductKey=null}={},deps={}){
 if(readEnabled!==true)return state('disabled');
 if(!uuid(orderId)||!uuid(ownerId))return state('review');
 if(typeof deps.loadContext!=='function'||typeof deps.verifyAccount!=='function'||typeof deps.loadIdentity!=='function')throw Error('PREMIUM_PIX_RECOVERY_ADAPTER_UNAVAILABLE');
 const identity=await deps.loadIdentity(ownerId);
 if(identity?.id!==ownerId||identity.confirmed!==true||identity.anonymous!==false)return state('review');
 const c=await deps.loadContext({p_order:orderId,p_owner:ownerId}),e=c?.expected;
 if(!e||e.id!==orderId||e.ownerId!==ownerId||!exactProduct(e.productKey,sectorProductKey))return state('review');
 if(!['absent','pending'].includes(c.receiptState)||c.grantState!=='absent'||c.reversedCents!==0)return state('not_payable');
 const verified=await deps.verifyAccount();
 if(verified?.kind!=='verified'||verified.account?.sellerId!==e.sellerId)return state('review');
 let raw=null;
 const now=Date.now();
 const proof=await readPremiumProviderEvidence({readEnabled:true,expected:e,account:verified.account,sectorProductKey,observedAt:new Date(now).toISOString()},{
  ...deps.provider,readJson:async response=>{raw=await (deps.provider?.readJson||readMercadoPagoJson)(response);return raw;}
 });
 if(proof.kind!=='evidence')return state(proof.kind==='none'?'recover':'review');
 if(proof.receipt.status!=='pending'||proof.receipt.reversedCents!==0||proof.receipt.disputed!==false||raw?.status!=='pending'||raw?.status_detail!=='pending_waiting_transfer'||raw?.date_approved!=null)return state('not_payable');
 const expiry=raw?.date_of_expiration;
 if(typeof expiry!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(expiry)||!Number.isFinite(Date.parse(expiry)))return state('review');
 const deadline=mercadoPagoPixDeadline(null,raw,e.createdAt,Date.now());
 if(!deadline)return state('expired');
 const code=raw?.point_of_interaction?.transaction_data?.qr_code;
 if(!validatePremiumPixCode(code,e.grossCents))return state('review');
 return Object.freeze({kind:'payable',copyPaste:code,expiresAt:deadline,grossCents:e.grossCents});
}
