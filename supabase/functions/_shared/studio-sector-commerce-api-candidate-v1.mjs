// Authenticated commercial boundary for the first 100 server-renderable products.
// A single order, canonical receiver, durable claim and canonical receipt.
// No public deployment or gate activation. All flags and owner come from server.
import {studioProductOnQualityHold} from './studio-quality-hold-v1.mjs';
import {sectorHistoryCursor,sectorHistoryPage} from './studio-sector-history-candidate-v1.mjs';
import {readJsonBody,DomainError} from './domain.js';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';
import {requestPremiumPixCandidate,recoverPremiumPixCandidate} from './studio-premium-checkout-candidate-v1.mjs';
import {reconcilePersistedPremiumCandidate} from './studio-premium-reconcile-candidate-v1.mjs';
import {createStudioPremiumPixPostCandidate} from './studio-premium-pix-post-candidate-v1.mjs';
import {createStudioPremiumReceiptRpcCandidate} from './studio-premium-receipt-rpc-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const supported=key=>{const s=studioSectorDeliverySpec(key);return !!s&&s.kind!=='campaign';};
const originSet=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const outputStates=new Set(['disabled','review','recover','expired','not_payable','payment_confirmed','held','reversed','awaiting_payment','access_active','access_expired']);
/** @param {{enabled?:boolean,authenticate?:(token:string)=>Promise<any>,quota?:(owner:string)=>Promise<void>,ready?:(product:string)=>Promise<boolean>,catalog?:any,loadOrder?:(args:any)=>Promise<any>,rpc?:(name:string,args:any)=>Promise<any>,verifyAccount?:()=>Promise<any>,provider?:any,fetchImpl?:typeof fetch,fulfillment?:any,loadHistory?:(owner:string,cursor:any,limit:number)=>Promise<any>}} options */
export function createStudioSectorCommerceHandler({enabled=false,authenticate,quota,ready,catalog,loadOrder,rpc,verifyAccount,provider,fetchImpl,fulfillment,loadHistory}={}){
 return async req=>{
  const origin=req.headers.get('Origin'),allowed=!origin||originSet.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&allowed)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  const state=s=>reply({source:'studio_sector_commerce_v1',state:outputStates.has(s)?s:'review'});
  if(!allowed)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  if(enabled!==true)return reply({error:'UNAVAILABLE'},503);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))return reply({error:'LOGIN_REQUIRED'},401);
   const u=await authenticate(token.slice(7)),confirmed=typeof u?.email_confirmed_at==='string'?Date.parse(u.email_confirmed_at):NaN;
   if(!uuid(u?.id)||u.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now()||typeof u.email!=='string'||u.email.length>254||!/^\S+@\S+\.\S+$/.test(u.email))return reply({error:'LOGIN_REQUIRED'},401);
   await quota(u.id);
   const b=await readJsonBody(req,{maxBytes:262144});
   if(b?.action==='history'){
    if(!exact(b,['action','cursor'])||!(b.cursor===null||sectorHistoryCursor(b.cursor)))return reply({error:'INVALID_REQUEST'},400);
    if(typeof loadHistory!=='function')return reply({error:'UNAVAILABLE'},503);
    return reply(sectorHistoryPage(await loadHistory(u.id,b.cursor,11),b.cursor));
   }
   if(b?.action==='catalog'){
    if(!exact(b,['action','productKey'])||!supported(b.productKey))return reply({error:'INVALID_REQUEST'},400);
    const presentation=!studioProductOnQualityHold(b.productKey)&&await ready(b.productKey)===true?await catalog.loadApprovedPresentation(b.productKey):null;
    return reply({source:'studio_sector_commerce_v1',productKey:b.productKey,offer:presentation?.offer??null,terms:presentation?.terms??null,intentAvailable:!!presentation});
   }
   if(b?.action==='intent'){
    if(!exact(b,['action','productKey','offerId','policyVersion','termsVersion','requestId','termsAccepted','grossCents','durationDays','approvalSha256'])||!supported(b.productKey)||!Number.isSafeInteger(b.grossCents)||b.grossCents<1||b.grossCents>1e9||!Number.isSafeInteger(b.durationDays)||b.durationDays<1||b.durationDays>366||typeof b.approvalSha256!=='string'||!/^[a-f0-9]{64}$/.test(b.approvalSha256))return reply({error:'INVALID_REQUEST'},400);
    if(studioProductOnQualityHold(b.productKey)||await ready(b.productKey)!==true)return reply({error:'UNAVAILABLE'},503);
    const {action,...body}=b,result=await catalog.createIntent(u.id,body);
    if(!uuid(result?.orderId))throw Error('INVALID_ORDER');
    return reply({source:'studio_sector_commerce_v1',state:'intent_created',orderId:result.orderId});
   }
   if(b?.action==='order-terms'){
    if(!exact(b,['action','orderId'])||!uuid(b.orderId))return reply({error:'INVALID_REQUEST'},400);
    const r=await rpc('studio_sector_order_terms_v1',{p_owner:u.id,p_order:b.orderId});
    if(r?.error||!Array.isArray(r?.data)||r.data.length!==1)return reply({error:'UNAVAILABLE'},404);
    const row=r.data[0];
    if(!row||row.order_id!==b.orderId||!supported(row.product_key)||typeof row.terms_body!=='string'||
      !row.terms_body.trim()||row.terms_body.length>40000||typeof row.registered_at!=='string'||!Number.isFinite(Date.parse(row.registered_at))||
      !Number.isSafeInteger(row.price_cents)||row.price_cents<1||row.price_cents>1e9||
      !Number.isSafeInteger(row.duration_days)||row.duration_days<1||row.duration_days>366)return state('review');
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.terms_body))),n=>n.toString(16).padStart(2,'0')).join('');
    if(sha!==row.approval_sha256)return state('review');
    return reply({source:'studio_sector_commerce_v1',orderId:b.orderId,productKey:row.product_key,
      registeredAt:row.registered_at,grossCents:row.price_cents,days:row.duration_days,digest:sha,text:row.terms_body});
   }
   const deliver=b?.action==='deliver',download=b?.action==='download';
   if(!b||!uuid(b.orderId)||!(deliver?exact(b,['action','orderId','input','consent'])&&b.consent===true:exact(b,['action','orderId'])&&['request','recover','download'].includes(b.action)))return reply({error:'INVALID_REQUEST'},400);
   const orderId=b.orderId,ownerId=u.id,scope={p_order:orderId,p_owner:ownerId};
   const order=await loadOrder(scope);
   if(order?.id!==orderId||order.ownerId!==ownerId||!supported(order.productKey))return state('review');
   const sectorProductKey=order.productKey;
   const call=async(name,args)=>{if(args.p_order!==orderId||args.p_owner!==ownerId)throw Error('SCOPE');const r=await rpc(name,args);if(r?.error||!r||!Object.hasOwn(r,'data'))throw Error('RPC');return r.data;};
   const loadContext=async args=>{const c=await call('studio_premium_context_candidate_v1',args);return c?.expected?.productKey===sectorProductKey?c:null;};
   if(deliver||download){
    if(!fulfillment||await fulfillment.available()!==true)return reply({error:'UNAVAILABLE'},503);
    const receipt=createStudioPremiumReceiptRpcCandidate({enabled:true,deliveryEnabled:false,orderId,ownerId,rpc});
    const observed=await reconcilePersistedPremiumCandidate({readEnabled:true,orderId,ownerId,sectorProductKey},{loadContext,verifyAccount,provider,...receipt});
    if(observed?.kind!=='recorded')return state('review');
    const fresh=await loadContext(scope);
    if(!fresh||fresh.receiptState!=='confirmed'||fresh.reversedCents!==0||!['absent','active'].includes(fresh.grantState))return state('review');
    const result=deliver?await fulfillment.commit({enabled:true,consent:true,orderId,ownerId,productKey:sectorProductKey,input:b.input},{loadContext,commit:args=>call('studio_sector_package_recoverable_commit_candidate_v1',args)}):await fulfillment.recover({enabled:true,orderId,ownerId,productKey:sectorProductKey},{load:args=>call('studio_sector_package_recover_candidate_v1',args)});
    if(!['delivered','replayed','recovered'].includes(result?.kind))return reply({source:'studio_sector_commerce_v1',state:result?.kind==='conflict'?'conflict':'review'});
    // Read canonical original bytes once more after the commit. Never
    // return caller input, unverified bytes or a public storage URL.
    const saved=await call('studio_sector_package_recover_candidate_v1',{...scope,p_product:sectorProductKey});
    if(!saved||saved.sha256!==result.package.sha256)return state('review');
    await fulfillment.decode(sectorProductKey,saved.sha256,saved.payload);
    return reply({source:'studio_sector_commerce_v1',state:result.kind,orderId,productKey:sectorProductKey,sha256:saved.sha256,payload:saved.payload});
   }
   // A hold prevents new issuance, not read-only recovery or fulfillment of past purchases.
   if(b.action==='request'&&studioProductOnQualityHold(sectorProductKey))return state('disabled');
   const issue=await ready(sectorProductKey)===true;
   if(b.action==='request'){
    if(!issue)return state('disabled');
    const verified=await verifyAccount();
    if(verified?.kind!=='verified'||verified.account?.verifiedPlatform!==true)return state('review');
    const reference=await call('studio_premium_anchor_candidate_v1',{...scope,p_seller:verified.account.sellerId});
    if(reference!=='tamao-studio-premium-'+orderId.replaceAll('-',''))return state('review');
    const p=await requestPremiumPixCandidate({checkoutEnabled:true,readEnabled:true,orderId,ownerId,sectorProductKey},{
     loadContext,verifyAccount,provider,loadIdentity:async id=>id===ownerId?{id:ownerId,confirmed:true,anonymous:false,email:u.email}:null,
     claim:args=>call('studio_premium_claim_issuance_candidate_v1',args),
     post:createStudioPremiumPixPostCandidate({enabled:true,sectorProductKey,fetchImpl})
    });
    return state(p.kind);
   }
   // Recovery must remain available for existing paid orders even when sales
   // close. Never create a new charge, grant or delivery in this action.
   const receipt=createStudioPremiumReceiptRpcCandidate({enabled:true,deliveryEnabled:false,orderId,ownerId,rpc});
   const observed=await reconcilePersistedPremiumCandidate({readEnabled:true,orderId,ownerId,sectorProductKey},{loadContext,verifyAccount,provider,...receipt});
   if(!['recorded','held_for_review','none'].includes(observed?.kind))return state('review');
   const c=await loadContext(scope);
   if(!c)return state('review');
   if(c.receiptState==='revoked'||c.grantState==='revoked')return state('reversed');
   if(c.receiptState==='held'||c.grantState==='held'||c.reversedCents>0)return state('held');
   if(c.receiptState==='confirmed')return state('payment_confirmed');
   if(!issue)return state('disabled');
   const p=await recoverPremiumPixCandidate({readEnabled:true,orderId,ownerId,sectorProductKey},{loadContext,verifyAccount,provider,loadIdentity:async id=>id===ownerId?{id:ownerId,confirmed:true,anonymous:false,email:u.email}:null});
   const after=await loadContext(scope);
   if(!after||after.receiptState==='revoked'||after.grantState==='revoked')return state(after?'reversed':'review');
   if(after.receiptState==='held'||after.grantState==='held'||after.reversedCents>0)return state('held');
   if(after.receiptState==='confirmed')return state('payment_confirmed');
   if(p.kind==='payable'&&['absent','pending'].includes(after.receiptState)&&after.grantState==='absent')return reply({source:'studio_sector_commerce_v1',state:'payable',pix:{copyPaste:p.copyPaste,expiresAt:p.expiresAt,grossCents:p.grossCents}});
   return state(p.kind);
  }catch(e){
   if(e instanceof DomainError&&[400,413,429].includes(e.status))return reply({error:e.status===429?'TOO_MANY_REQUESTS':'INVALID_REQUEST'},e.status);
   if(['SECTOR_ORDER_EXISTS','SECTOR_REPLAY_CONFLICT','SECTOR_OFFER_CHANGED'].includes(e?.code))return reply({error:e.code},409);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
