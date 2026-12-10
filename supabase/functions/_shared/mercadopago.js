const MP_API_BASE="https://api.mercadopago.com";
const MP_TIMEOUT_MS=8000;
const MAX_JSON_BYTES=300000;

function bytesToHex(bytes){
  return [...bytes].map((b)=>b.toString(16).padStart(2,"0")).join("");
}
function hexToBytes(hex){
  if(!/^[0-9a-f]+$/i.test(hex)||hex.length%2!==0)return null;
  const out=new Uint8Array(hex.length/2);
  for(let i=0;i<out.length;i++)out[i]=Number.parseInt(hex.slice(i*2,i*2+2),16);
  return out;
}
function constantTimeEqualHex(a,b){
  const left=hexToBytes(String(a??"").trim());
  const right=hexToBytes(String(b??"").trim());
  if(!left||!right||left.length!==right.length)return false;
  let diff=0;
  for(let i=0;i<left.length;i++)diff|=left[i]^right[i];
  return diff===0;
}
export function mercadoPagoConfigured(accessToken){
  const token=String(accessToken??"").trim();
  return token.length>=20&&!/[\u0000-\u001f\u007f\s]/.test(token);
}
/**
 * Conservative deadline for a Mercado Pago Pix requested with P1D.
 * The database charge creation is mandatory: an idempotent POST or a later
 * GET must never renew a previously issued Pix simply by being retried.
 * Return null (fail closed) if the persistent anchor is unavailable or old.
 *
 * This does not confirm provider payability, settlement or beneficiary.
 */
export function mercadoPagoPixDeadline(order,payment,chargeCreatedAt,nowMs=Date.now()){
  const ms=value=>{
    if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(value))return null;
    const parsed=Date.parse(value);
    return Number.isFinite(parsed)?parsed:null;
  };
  const anchor=ms(chargeCreatedAt);
  if(anchor===null||!Number.isFinite(nowMs))return null;
  // Provider creation timestamps are supplementary; the persisted anchor is
  // authoritative as the upper bound when the PSP response omits dates.
  const starts=[
    anchor,
    ms(payment?.created_date),ms(payment?.date_created),
    ms(order?.created_date),ms(order?.date_created)
  ].filter(value=>value!==null);
  const absoluteDeadlines=[
    ms(payment?.date_of_expiration),ms(payment?.expiration_date),
    ms(payment?.expires_at),ms(order?.expiration_date),ms(order?.expires_at)
  ].filter(value=>value!==null);
  const expiry=Math.min(
    ...starts.map(value=>value+86_400_000),
    ...absoluteDeadlines
  );
  // A near-expired code cannot be reliably offered to a customer.
  if(!Number.isFinite(expiry)||expiry<=nowMs+60_000)return null;
  return new Date(expiry).toISOString();
}

/**
 * @param {string} path
 * @param {{
 *   accessToken: string,
 *   method?: string,
 *   body?: unknown,
 *   idempotencyKey?: string | null,
 *   timeoutMs?: number
 * }} options
 */
export async function mercadoPagoFetch(path,options){
  const {
    accessToken,
    method="GET",
    body=null,
    idempotencyKey=null,
    timeoutMs=MP_TIMEOUT_MS
  }=options;
  if(!mercadoPagoConfigured(accessToken))throw new Error("MERCADOPAGO_ACCESS_TOKEN_INVALID");
  const safePath=String(path??"");
  if(!safePath.startsWith("/")||safePath.includes("://"))throw new Error("MERCADOPAGO_PATH_INVALID");
  const headers=new Headers({
    "Accept":"application/json",
    "Authorization":"Bearer "+String(accessToken).trim()
  });
  if(body!=null)headers.set("Content-Type","application/json");
  if(idempotencyKey){
    const key=String(idempotencyKey).trim();
    if(key.length<8||key.length>120||!/^[A-Za-z0-9._:-]+$/.test(key)){
      throw new Error("MERCADOPAGO_IDEMPOTENCY_KEY_INVALID");
    }
    headers.set("X-Idempotency-Key",key);
  }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    return await fetch(MP_API_BASE+safePath,{
      method,
      headers,
      body:body==null?undefined:JSON.stringify(body),
      signal:controller.signal
    });
  }finally{
    clearTimeout(timer);
  }
}
export async function readMercadoPagoJson(response){
  const text=await response.text();
  if(new TextEncoder().encode(text).byteLength>MAX_JSON_BYTES){
    throw new Error("MERCADOPAGO_RESPONSE_TOO_LARGE");
  }
  if(!text)return {};
  try{return JSON.parse(text)}catch{throw new Error("MERCADOPAGO_INVALID_JSON")}
}
export function safeMercadoPagoUrl(value){
  const raw=String(value??"").trim();
  if(!raw)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.username||url.password)return null;
    const host=url.hostname.toLowerCase();
    if(
      host==="mercadopago.com"
      ||host.endsWith(".mercadopago.com")
      ||host==="mercadopago.com.br"
      ||host.endsWith(".mercadopago.com.br")
    )return url.toString();
  }catch{}
  return null;
}
export function mercadoPagoQrDataUri(value){
  const raw=String(value??"").trim();
  if(!raw||raw.length>550000||!/^[A-Za-z0-9+/=\r\n]+$/.test(raw))return null;
  return "data:image/png;base64,"+raw.replace(/[\r\n]/g,"");
}
export function moneyToCents(value){
  const n=Number(value);
  if(!Number.isFinite(n)||n<=0)return null;
  const cents=Math.round(n*100);
  if(!Number.isSafeInteger(cents)||Math.abs(n*100-cents)>0.0001)return null;
  return cents;
}
export function parseMercadoPagoDate(value){
  const raw=String(value??"").trim();
  if(!raw||!Number.isFinite(Date.parse(raw)))return null;
  return new Date(raw).toISOString();
}
function parseSignatureHeader(value){
  const parts=new Map();
  for(const piece of String(value??"").split(",")){
    const idx=piece.indexOf("=");
    if(idx<=0)continue;
    parts.set(piece.slice(0,idx).trim(),piece.slice(idx+1).trim());
  }
  return {ts:parts.get("ts")??"",v1:parts.get("v1")??""};
}
export async function verifyMercadoPagoWebhook(req,secret,dataId){
  const key=String(secret??"").trim();
  const requestId=String(req.headers.get("x-request-id")??"").trim();
  const signature=String(req.headers.get("x-signature")??"").trim();
  // The official Mercado Pago SDK builds its HMAC manifest with the raw
  // query data.id, preserving case. The legacy TAMÃO validator lowercased
  // *all* resource IDs, breaking signed uppercase simulator probe IDs.
  const rawId=String(dataId??"").trim();
  if(key.length<16||!signature||!rawId)return false;
  const {ts,v1}=parseSignatureHeader(signature);
  if(!/^\d{9,16}$/.test(ts)||!v1||!/^[0-9a-f]{64}$/i.test(v1))return false;
  // Mercado Pago's signed manifest omits request-id when the provider
  // has not included x-request-id. The ID and timestamp remain HMAC-bound.
  // Requiring request-id unconditionally rejected valid simulator variants.
  const cryptoKey=await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    {name:"HMAC",hash:"SHA-256"},
    false,
    ["sign"]
  );
  // Prefer the exact SDK manifest. Retain the prior lowercase variant only
  // for compatibility with Mercado Pago's documented normalized-ID examples.
  // Neither variant can pass without a genuine HMAC under the configured key.
  const ids=rawId.toLowerCase()===rawId?[rawId]:[rawId,rawId.toLowerCase()];
  let matched=0;
  for(const id of ids){
    const manifest=`id:${id};${requestId?`request-id:${requestId};`:""}ts:${ts};`;
    const digest=await crypto.subtle.sign(
      "HMAC",
      cryptoKey,
      new TextEncoder().encode(manifest)
    );
    matched|=Number(constantTimeEqualHex(
      bytesToHex(new Uint8Array(digest)),v1.toLowerCase()
    ));
  }
  return matched!==0;
}


/**
 * Read-only, server-side proof of a previously authorized Brazilian seller.
 * The expected identity must come from an independent trusted configuration,
 * never from the returned profile or a customer's request.
 * No fallback credentials, payment creation, or raw identity disclosure.
 */
export async function verifyMercadoPagoBrazilianSeller({expectedSellerId,accessToken,fetchImpl=fetch}={}){
  const review=()=>Object.freeze({kind:"review"});
  const sellerId=value=>{
    if(typeof value==="number"&&!Number.isSafeInteger(value))return null;
    if(typeof value!=="number"&&typeof value!=="string")return null;
    const id=String(value);return /^[1-9][0-9]{3,19}$/.test(id)?id:null;
  };
  try{
    if(typeof expectedSellerId!=="string"||sellerId(expectedSellerId)!==expectedSellerId||
       typeof accessToken!=="string"||!/^APP_USR-\S{20,}$/.test(accessToken)||
       !mercadoPagoConfigured(accessToken))return review();
    const response=await fetchImpl("https://api.mercadolibre.com/users/me",{
      method:"GET",redirect:"error",headers:{Authorization:"Bearer "+accessToken,Accept:"application/json"},
      signal:AbortSignal.timeout(7000)
    });
    if(!response.ok)return review();
    const raw=await response.text();
    if(typeof raw!=="string"||raw.length>20000)return review();
    const identity=JSON.parse(raw);
    if(sellerId(identity?.id)!==expectedSellerId||identity?.site_id!=="MLB"||
       !Array.isArray(identity?.tags)||identity.tags.some(tag=>typeof tag!=="string")||
       identity.tags.includes("test_user"))return review();
    const account={verifiedPlatform:true,sellerId:expectedSellerId};
    Object.defineProperty(account,"token",{value:accessToken,enumerable:false,writable:false,configurable:false});
    return Object.freeze({kind:"verified",account:Object.freeze(account)});
  }catch{return review();}
}

/**
 * Canonical receiver configuration for TAMÃO-owned revenue.
 * The legacy Studio pin is a transitional alias, not a separate receiver.
 * A new canonical pin is optional while the legacy approved pin exists.
 * Never resolve ownership from Ads, merchant OAuth, or the provider's response.
 */
export function platformMercadoPagoReceiverConfig(getEnv){
  const review=()=>Object.freeze({kind:"review"});
  try{
    const canonical=getEnv("MERCADOPAGO_PLATFORM_SELLER_ID");
    const legacy=getEnv("STUDIO_PREMIUM_MP_SELLER_ID");
    const configured=value=>value!==undefined&&value!==null&&value!=="";
    const valid=value=>typeof value==="string"&&/^[1-9][0-9]{3,19}$/.test(value);
    if((configured(canonical)&&!valid(canonical))||(configured(legacy)&&!valid(legacy)))return review();
    if(configured(canonical)&&configured(legacy)&&canonical!==legacy)return review();
    const expectedSellerId=configured(canonical)?canonical:legacy;
    const accessToken=getEnv("MERCADOPAGO_ACCESS_TOKEN");
    if(!valid(expectedSellerId)||typeof accessToken!=="string"||
       !/^APP_USR-\S{20,}$/.test(accessToken)||!mercadoPagoConfigured(accessToken))return review();
    const config={kind:"configured",expectedSellerId};
    Object.defineProperty(config,"accessToken",{value:accessToken,enumerable:false});
    return Object.freeze(config);
  }catch{return review();}
}

export async function verifyPlatformMercadoPagoReceiver(getEnv,options={}){
  const config=platformMercadoPagoReceiverConfig(getEnv);
  if(config.kind!=="configured")return Object.freeze({kind:"review"});
  return await verifyMercadoPagoBrazilianSeller({
    expectedSellerId:config.expectedSellerId,accessToken:config.accessToken,fetchImpl:options.fetchImpl
  });
}

/**
 * Authorize a provider POST for TAMÃO-owned revenue, not for merchant sales.
 * The exact outgoing credential must be the centrally verified credential.
 * Status reads and historical refunds must not use this new-issuance gate.
 */
export async function platformMercadoPagoIssuanceAllowed(getEnv,accessToken,options={}){
  const proof=await verifyPlatformMercadoPagoReceiver(getEnv,options);
  return proof.kind==="verified"&&proof.account.token===accessToken;
}
