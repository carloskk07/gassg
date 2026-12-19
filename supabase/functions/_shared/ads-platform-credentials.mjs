import {verifyPlatformMercadoPagoReceiver,verifyMercadoPagoBrazilianSeller,moneyToCents,readMercadoPagoJson} from './mercadopago.js';
// Server-only platform account selection. Never use merchant OAuth credentials.
// A partial dedicated Ads connection must not silently switch its recipient.
export function independentAdsCredentialConfig(getEnv){
 const read=name=>String(getEnv(name)??'').trim();
 const dedicated=['ADS_MP_ACCESS_TOKEN','ADS_MP_SELLER_ID','ADS_MP_WEBHOOK_SECRET'].map(read);
 const mode=dedicated.some(Boolean)?'dedicated':'platform';
 const token=mode==='dedicated'?dedicated[0]:read('MERCADOPAGO_ACCESS_TOKEN');
 const sellerId=mode==='dedicated'?dedicated[1]:'';
 const signatureSecret=mode==='dedicated'?dedicated[2]:read('MERCADOPAGO_WEBHOOK_SECRET');
 const enabled=name=>mode==='dedicated'?read(name)==='true':
  (read(name)===''||read(name)==='true');
 return {mode,token,sellerId,signatureSecret,
  tokenConfigured:/^APP_USR-\S{20,}$/.test(token),
  sellerConfigured:mode==='platform'||/^\d{4,20}$/.test(sellerId),
  signedWebhookConfigured:signatureSecret.length>=16,
  checkoutConfigured:enabled('ADS_MP_CHECKOUT_ENABLED'),
  webhookConfigured:enabled('ADS_MP_WEBHOOK_ENABLED')};
}

export async function verifyIndependentAdsSeller(config,{fetchImpl=fetch}={}){
 if(!config.tokenConfigured||!config.sellerConfigured)throw Error('ADS_CREDENTIAL_UNAVAILABLE');
 const response=await fetchImpl('https://api.mercadolibre.com/users/me',{
  headers:{Authorization:'Bearer '+config.token,Accept:'application/json'},
  signal:AbortSignal.timeout(7000)
 });
 if(!response.ok)throw Error('ADS_SELLER_LOOKUP_FAILED');
 const raw=await response.text();
 if(raw.length>20000)throw Error('ADS_SELLER_RESPONSE_TOO_LARGE');
 const who=JSON.parse(raw),sellerId=String(who?.id??'');
 if(!/^\d{4,20}$/.test(sellerId)||
  config.mode==='dedicated'&&sellerId!==config.sellerId||
  Array.isArray(who?.tags)&&who.tags.includes('test_user'))throw Error('ADS_SELLER_MISMATCH');
 return {token:config.token,sellerId,credentialMode:config.mode};
}

export async function independentAdsProviderReadiness(getEnv,options={}){
 const config=independentAdsCredentialConfig(getEnv);
 let sellerVerified=false;
 try{await verifyIndependentAdsSeller(config,options);sellerVerified=true}catch{/* no authorization on failure */}
 return {credentialMode:config.mode,tokenConfigured:config.tokenConfigured,
  sellerConfigured:config.sellerConfigured,sellerVerified,
  checkoutConfigured:config.checkoutConfigured,webhookConfigured:config.webhookConfigured,
  signedWebhookConfigured:config.signedWebhookConfigured,
  readyForFinancialHomologation:config.tokenConfigured&&sellerVerified&&
   config.checkoutConfigured&&config.webhookConfigured&&config.signedWebhookConfigured};
}

/**
 * Read-only preflight for migration to the canonical TAMÃO receiver.
 * Does not select credentials for live checkout or historical reconciliation.
 * A separate Ads credential can belong to the same seller; compare verified
 * seller identity, not token equality alone. Never return tokens or IDs.
 */
export async function inspectAdsReceiverAlignment(getEnv,options={}){
 const result=(state,mode)=>Object.freeze({state,credentialMode:mode,readOnly:true});
 let mode='unknown';
 try{
  const ads=independentAdsCredentialConfig(getEnv);mode=ads.mode;
  const canonical=await verifyPlatformMercadoPagoReceiver(getEnv,options);
  if(canonical.kind!=='verified')return result('platform_unverified',mode);
  if(!ads.tokenConfigured||!ads.sellerConfigured)return result('ads_unverified',mode);
  if(mode==='dedicated'&&ads.sellerId!==canonical.account.sellerId)
   return result('configured_receiver_conflict',mode);
  if(ads.token===canonical.account.token)return result('same_receiver',mode);
  const proof=await verifyMercadoPagoBrazilianSeller({
   expectedSellerId:canonical.account.sellerId,accessToken:ads.token,fetchImpl:options.fetchImpl
  });
  return result(proof.kind==='verified'?'same_receiver':'ads_unverified',mode);
 }catch{return result('unavailable',mode);}
}

/**
 * Authorize only new own-revenue issuance. Call after historical lookup and
 * before claiming the one-time right to POST. Do not use on reconciliation.
 * Verify the exact token and seller that the caller will use; never swap
 * credentials underneath a reserved order.
 */
export async function assertAdsIssuanceReceiver(getEnv,{token,sellerId},{fetchImpl=fetch}={}){
 const canonical=await verifyPlatformMercadoPagoReceiver(getEnv,{fetchImpl});
 if(canonical.kind!=='verified'||canonical.account.sellerId!==sellerId)
  throw Error('ADS_CANONICAL_RECEIVER_UNVERIFIED');
 if(token===canonical.account.token)return;
 const proof=await verifyMercadoPagoBrazilianSeller({
  expectedSellerId:sellerId,accessToken:token,fetchImpl
 });
 if(proof.kind!=='verified')throw Error('ADS_CANONICAL_RECEIVER_UNVERIFIED');
}

/**
 * Diagnostic only: compare a server-owned, previously approved Ads credit
 * with the CURRENT central token. Historical evidence is not an authorization
 * pin, and cannot enable issuance, settlement, credit or refund.
 */
export async function inspectHistoricalAdsReceiver(getEnv,row,{fetchImpl=fetch}={}){
 const result=state=>Object.freeze({state,readOnly:true,financialActionTaken:false});
 const numericId=value=>{
  if(typeof value==="number"&&!Number.isSafeInteger(value))return null;
  if(typeof value!=="string"&&typeof value!=="number")return null;
  const id=String(value);return /^[1-9][0-9]{3,29}$/.test(id)?id:null;
 };
 try{
  if(!row)return result('no_history');
  const seller=numericId(row.collector_id),paymentId=numericId(row.provider_payment_id);
  if(row.status!=='approved'||!seller||seller.length>20||!paymentId||
    !/^tamao-ads-credit-[0-9a-f]{32}$/.test(row.external_reference??'')||
    !Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0)return result('history_unverified');
  const token=getEnv('MERCADOPAGO_ACCESS_TOKEN');
  const identity=await verifyMercadoPagoBrazilianSeller({
    expectedSellerId:seller,accessToken:token,fetchImpl
  });
  if(identity.kind!=='verified')return result('current_identity_unverified');
  const response=await fetchImpl('https://api.mercadopago.com/v1/payments/'+paymentId,{
    method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},
    signal:AbortSignal.timeout(7000)
  });
  if(!response.ok)return result('payment_unavailable');
  const payment=await readMercadoPagoJson(response);
  if(numericId(payment?.id)!==paymentId||numericId(payment?.collector_id)!==seller||
    payment?.external_reference!==row.external_reference||moneyToCents(payment?.transaction_amount)!==row.amount_cents||
    payment?.currency_id!=='BRL'||payment?.payment_method_id!=='pix'||payment?.live_mode!==true||
    payment?.status!=='approved'||payment?.status_detail!=='accredited'||
    (payment?.transaction_amount_refunded!==0&&payment?.transaction_amount_refunded!=='0'&&payment?.transaction_amount_refunded!=='0.00'))
     return result('payment_unverified');
  return result('historical_receiver_confirmed');
 }catch{return result('unavailable');}
}
