// S4 read-only Payments API candidate; no endpoint, Pix issuance, RPC, grant,
// revenue or payout. All expected fields must come from a persisted server
// intent, and credentials from the verified platform-owned account.
import {mercadoPagoFetch,readMercadoPagoJson,moneyToCents} from './mercadopago.js';
import {PREMIUM_CANDIDATES} from './studio-premium-contract-v1.mjs';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
import {publicaPlan,publicaAmount} from './studio-publica-plans-v1.mjs';
const keys=new Set(PREMIUM_CANDIDATES.map(x=>x.key));
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const paymentId=x=>{if(typeof x==='number'&&!Number.isSafeInteger(x))return null;const s=typeof x==='number'||typeof x==='string'?String(x):'';return /^[0-9]{5,30}$/.test(s)?s:null;};
const sellerId=x=>{if(typeof x==='number'&&!Number.isSafeInteger(x))return null;const s=typeof x==='number'||typeof x==='string'?String(x):'';return /^[0-9]{4,20}$/.test(s)?s:null;};
const timestamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;
const amount=x=>typeof x==='number'||typeof x==='string'&&/^\d+(?:\.\d{1,2})?$/.test(x)?moneyToCents(x):null;
const refunded=x=>x===0||typeof x==='string'&&/^0(?:\.0{1,2})?$/.test(x)?0:amount(x);
const review=()=>Object.freeze({kind:'review'});
const referenceFor=id=>'tamao-studio-premium-'+id.replaceAll('-','');
function validExpected(o,sectorProductKey=null){
 return !!o&&uuid(o.id)&&uuid(o.ownerId)&&(sectorProductKey===null?keys.has(o.productKey):o.productKey===sectorProductKey&&!!(studioSectorDeliverySpec(sectorProductKey)||publicaPlan(sectorProductKey)))&&typeof o.policyVersion==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(o.policyVersion)&&
 o.reference===referenceFor(o.id)&&o.currency==='BRL'&&Number.isSafeInteger(o.grossCents)&&o.grossCents>0&&o.grossCents<=1_000_000_000&&publicaAmount(o.productKey,o.grossCents)&&
 typeof o.sellerId==='string'&&sellerId(o.sellerId)===o.sellerId&&timestamp(o.createdAt)!==null&&
 (o.providerPaymentId===null||typeof o.providerPaymentId==='string'&&paymentId(o.providerPaymentId)===o.providerPaymentId);
}
export function selectPremiumPayment(listing,expected,sectorProductKey=null){
 if(!validExpected(expected,sectorProductKey))return review();
 const p=listing?.paging,rows=listing?.results;
 if(!Number.isSafeInteger(p?.total)||p.total<0||p.offset!==0||!Array.isArray(rows))return review();
 if(p.total===0&&rows.length===0)return Object.freeze({kind:'none'});
 if(p.total!==1||rows.length!==1||rows[0]?.external_reference!==expected.reference)return review();
 const id=paymentId(rows[0]?.id);
 if(!id||expected.providerPaymentId&&id!==expected.providerPaymentId)return review();
 return Object.freeze({kind:'single',paymentId:id});
}
export async function normalizePremiumPayment(payment,expected,requestedId,observedAt,sectorProductKey=null){
 if(!validExpected(expected,sectorProductKey)||typeof requestedId!=='string'||paymentId(requestedId)!==requestedId||expected.providerPaymentId&&requestedId!==expected.providerPaymentId)return review();
 const id=paymentId(payment?.id),seller=sellerId(payment?.collector_id),gross=amount(payment?.transaction_amount),observed=timestamp(observedAt),created=timestamp(payment?.date_created);
 if(id!==requestedId||seller!==expected.sellerId||payment?.external_reference!==expected.reference||
 gross!==expected.grossCents||payment?.currency_id!=='BRL'||payment?.payment_method_id!=='pix'||payment?.live_mode!==true||
 !observed||!created||Date.parse(created)<Date.parse(expected.createdAt)||Date.parse(created)>Date.parse(observed))return review();
 if(payment?.collector?.id!=null&&sellerId(payment.collector.id)!==seller)return review();
 const status=payment.status,detail=payment.status_detail,reversed=refunded(payment.transaction_amount_refunded);
 if(typeof status!=='string'||typeof detail!=='string'||status.length>50||detail.length>120||reversed===null||reversed>gross)return review();
 const confirmed=timestamp(payment.date_approved);
 let state='review_required',disputed=false;
 if(status==='charged_back'||status==='in_mediation'){state=status==='charged_back'?'charged_back':'review_required';disputed=true;}
 else if(status==='refunded'){if(reversed!==gross)return review();state='refunded';}
 else if(reversed>0||detail==='partially_refunded'){if(reversed===0)return review();state=reversed===gross?'refunded':'review_required';}
 else if(status==='approved'&&detail==='accredited'){
  if(!confirmed||Date.parse(confirmed)<Date.parse(created)||Date.parse(confirmed)>Date.parse(observed))return review();
  state='confirmed';
 }else if(['pending','in_process','authorized'].includes(status)){state='pending';}
 else if(['cancelled','rejected'].includes(status)){state=status;}
 // Provider status alone is NOT proof of settlement or actual service delivery.
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['studio-premium-v1',expected.reference,id,status,detail,reversed,confirmed])));
 const event=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 return Object.freeze({kind:'evidence',receipt:Object.freeze({
  orderId:expected.id,ownerId:expected.ownerId,productKey:expected.productKey,policyVersion:expected.policyVersion,
  providerPaymentId:id,providerEventId:event,currency:'BRL',grossCents:gross,fundsOwner:'platform',
  providerVerified:true,reversedCents:reversed,disputed,status:state,confirmedAt:confirmed
 })});
}
// The verified account assertion must be constructed by a future server-only
// credential/identity adapter, not a caller-provided HTTP field. Read gate
// defaults false. Never fall back to another seller or create a payment when
// search returns none. An unbound intent always searches first; notification
// IDs are hints, never a way to bypass uniqueness.
export async function readPremiumProviderEvidence({readEnabled,expected,account,observedAt,sectorProductKey=null}={},deps={}){
 if(readEnabled!==true)return Object.freeze({kind:'disabled'});
 if(!validExpected(expected,sectorProductKey)||account?.verifiedPlatform!==true||account.sellerId!==expected.sellerId||
 typeof account.token!=='string'||!/^APP_USR-\S{20,}$/.test(account.token)||!timestamp(observedAt))return review();
 const fetcher=deps.fetchPayment||mercadoPagoFetch,read=deps.readJson||readMercadoPagoJson;
 const get=async path=>{const r=await fetcher(path,{accessToken:account.token,method:'GET'});if(!r.ok)throw Error('PREMIUM_PROVIDER_READ_FAILED');return read(r);};
 try{
  let id=expected.providerPaymentId;
  if(id===null){
   const list=await get('/v1/payments/search?'+new URLSearchParams({external_reference:expected.reference,limit:'2',offset:'0'}));
   const selected=selectPremiumPayment(list,expected,sectorProductKey);
   if(selected.kind!=='single')return selected;
   id=selected.paymentId;
  }
  return await normalizePremiumPayment(await get('/v1/payments/'+id),expected,id,observedAt,sectorProductKey);
 }catch{return review();}
}
