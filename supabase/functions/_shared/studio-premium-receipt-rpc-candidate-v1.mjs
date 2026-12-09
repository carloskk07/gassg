// Isolated candidate: never imported by the official Edge entrypoint.
// Caller must derive order/owner from authenticated server state and obtain
// verified provider evidence. The database independently locks and checks
// immutable bindings. This adapter does not grant authority to a browser.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const payment=v=>typeof v==='string'&&/^[0-9]{5,30}$/.test(v);
const event=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const receiptStates=new Set(['pending','confirmed','cancelled','rejected','review_required','refunded','charged_back']);
const recordResults=new Set(['pending','confirmed','held','revoked','replayed']);
const deliverResults=new Set(['delivered','already_delivered','expired','blocked','disabled','awaiting_confirmation','unavailable']);
const conflicts=new Set(['PREMIUM_RECEIPT_DATE_CONFLICT','PREMIUM_RECEIPT_EVENT_CONFLICT','PREMIUM_RECEIPT_PAYMENT_CONFLICT']);
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function createStudioPremiumReceiptRpcCandidate({enabled=false,deliveryEnabled=false,orderId,ownerId,rpc}={}){
 const gate=()=>{if(enabled!==true)throw Error('STUDIO_PREMIUM_RECEIPT_RPC_DISABLED');if(!uuid(orderId)||!uuid(ownerId)||typeof rpc!=='function')throw Error('STUDIO_PREMIUM_RECEIPT_RPC_INVALID');};
 const bound=a=>a?.p_order===orderId&&a?.p_owner===ownerId;
 const invoke=async(name,args,allowed,record=false)=>{
  let response;
  try{response=await rpc(name,args);}catch{throw Error('STUDIO_PREMIUM_RECEIPT_RPC_UNCERTAIN');}
  if(response?.error){
   if(record&&response.error.code==='P0001'&&conflicts.has(response.error.message))throw Error(response.error.message);
   throw Error('STUDIO_PREMIUM_RECEIPT_RPC_FAILED');
  }
  if(!allowed.has(response?.data))throw Error('STUDIO_PREMIUM_RECEIPT_RPC_UNCONFIRMED');
  return response.data;
 };
 return Object.freeze({
  record:async a=>{
   gate();
   if(!exact(a,['p_order','p_owner','p_reference','p_seller','p_payment','p_event','p_currency','p_amount','p_status','p_reversed','p_disputed','p_confirmed'])||!bound(a)||a.p_reference!=='tamao-studio-premium-'+orderId.replaceAll('-','')||typeof a.p_seller!=='string'||!/^[0-9]{4,20}$/.test(a.p_seller)||!payment(a.p_payment)||!event(a.p_event)||a.p_currency!=='BRL'||!Number.isSafeInteger(a.p_amount)||a.p_amount<1||a.p_amount>1_000_000_000||!receiptStates.has(a.p_status)||!Number.isSafeInteger(a.p_reversed)||a.p_reversed<0||a.p_reversed>a.p_amount||typeof a.p_disputed!=='boolean'||(a.p_confirmed!==null&&!iso(a.p_confirmed))||(a.p_status==='refunded'&&a.p_reversed!==a.p_amount)||(a.p_status==='confirmed'&&(a.p_confirmed===null||a.p_reversed!==0||a.p_disputed)))throw Error('STUDIO_PREMIUM_RECEIPT_RPC_INVALID');
   return invoke('studio_premium_record_receipt_candidate_v1',{...a},recordResults,true);
  },
  hold:async a=>{
   gate();
   if(!exact(a,['p_order','p_owner','p_payment','p_event','p_action','p_amount'])||!bound(a)||!payment(a.p_payment)||!event(a.p_event)||a.p_action!=='hold'||a.p_amount!==0)throw Error('STUDIO_PREMIUM_RECEIPT_RPC_INVALID');
   return invoke('studio_premium_apply_candidate_v1',{...a},new Set(['applied','replayed']));
  },
  deliver:async a=>{
   gate();
   if(deliveryEnabled!==true)throw Error('STUDIO_PREMIUM_DELIVERY_RPC_DISABLED');
   if(!exact(a,['p_order','p_owner'])||!bound(a))throw Error('STUDIO_PREMIUM_RECEIPT_RPC_INVALID');
   return invoke('studio_extra_deliver_candidate_v1',{...a},deliverResults);
  }
 });
}
