// Candidate HTTP composition. Not mounted. Explicit server-only commercial
// gate required; no activation from browser flags or from an approved catalogue.
import {readJsonBody} from './domain.js';
import {studioProductOnQualityHold} from './studio-quality-hold-v1.mjs';
import {inspectStudioBundle} from './studio-bundle-quote-candidate-v1.mjs';
import {reserveStudioBundle} from './studio-bundle-intent-candidate-v1.mjs';
import {acceptStudioBundleCandidate,studioBundleAcceptanceLoader} from './studio-bundle-acceptance-candidate-v1.mjs';
import {requestStudioBundlePixCandidate} from './studio-bundle-pix-issuance-candidate-v1.mjs';
import {recoverStudioBundlePixCandidate} from './studio-bundle-pix-recovery-candidate-v1.mjs';
import {bindStudioBundlePaymentCandidate} from './studio-bundle-payment-binding-candidate-v1.mjs';
import {prepareStudioBundleCandidate,deliverPreparedStudioBundleCandidate,recoverStudioBundleProductCandidate} from '../../../scripts/studio-bundle-delivery-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const origins=new Set(['https://tamao.com.br','https://www.tamao.com.br']);
const known=new Set(['disabled','review','recover','expired','not_payable','payable','awaiting_payment','payment_confirmed','held','blocked','unavailable','conflict','consent_required','preparation_required','prepared','delivered','replayed','recovered']);
const scopeNames=new Set(['studio_bundle_accept_candidate_v1','studio_bundle_acceptance_context_candidate_v1','studio_bundle_claim_pix_candidate_v1','studio_bundle_pix_context_candidate_v1','studio_bundle_bind_payment_candidate_v1','studio_bundle_hold_payment_candidate_v1','studio_bundle_prepare_candidate_v1','studio_bundle_prepared_status_candidate_v1','studio_bundle_deliver_prepared_candidate_v1','studio_bundle_delivery_candidate_recover_v1']);
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
const stable=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
async function publicQuote(q){
 return {currency:q.currency,subtotal:q.subtotal,discount:q.discount,total:q.total,discountBps:q.discountBps,bundleTerms:q.bundleTerms,quoteSha256:await digest(stable(q)),
  lines:q.lines.map(l=>({productKey:l.key,offerId:l.offerId,listCents:l.listCents,discountCents:l.discountCents,grossCents:l.grossCents,durationDays:l.durationDays,termsVersion:l.termsVersion,approvalSha256:l.approvalSha256}))};
}
// Only display approved immutable terms that correspond to the exact quoted offer.
async function presentation(quote,catalog){
 const terms=[];
 for(const line of quote.lines){
  const v=await catalog.loadApprovedPresentation(line.key),o=v?.offer,t=v?.terms;
  if(o?.id!==line.offerId||o.productKey!==line.key||o.grossCents!==line.listCents||o.policyVersion!==line.policyVersion||o.termsVersion!==line.termsVersion||t?.version!==line.termsVersion||t.sha256!==line.approvalSha256)return null;
  // Terms body shape is deliberately checked; do not silently offer digest-only consent.
  const text=t.text??t.body;
  if(typeof text!=='string'||!text.trim()||text.length>40000||await digest(text)!==t.sha256)return null;
  terms.push({productKey:line.key,version:t.version,sha256:t.sha256,text});
 }
 return terms;
}
/** Candidate server adapter. Dependencies are injected; never accept credentials,
 * ownership, catalog prices or commercial flags from the request body.
 * @param {{enabled?:boolean, authenticate?:(token:string)=>Promise<any>, quota?:(owner:string)=>Promise<any>, commercialReady?:()=>Promise<boolean>, readReady?:()=>Promise<boolean>, rpc?:(name:string,args:Record<string,any>)=>Promise<any>, catalog?:any, ready?:(key:string)=>Promise<boolean>, policy?:any, loadPolicy?:()=>Promise<any>, loadReservation?:(args:{ownerId:string,reservationId:string})=>Promise<any>, provider?:any}} [options]
 */
export function createStudioBundleCommerceHandler({enabled=false,authenticate,quota,commercialReady,readReady,rpc,catalog,ready,policy,loadPolicy,loadReservation,provider}={}){
 return async req=>{
  const origin=req.headers.get('Origin'),allowed=!origin||origins.has(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&allowed)headers['Access-Control-Allow-Origin']=origin;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  const state=(kind,extra={})=>reply({source:'studio_bundle_commerce_v1',state:known.has(kind)?kind:'review',...extra});
  if(!allowed)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  if(enabled!==true)return reply({error:'UNAVAILABLE'},503);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))return reply({error:'LOGIN_REQUIRED'},401);
   const u=await authenticate(token.slice(7)),confirmed=Date.parse(u?.email_confirmed_at??'');
   if(!uuid(u?.id)||u.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now()||typeof u.email!=='string'||u.email.length>254||!/^\S+@\S+\.\S+$/.test(u.email))return reply({error:'LOGIN_REQUIRED'},401);
   const owner=u.id;
   await quota(owner);
   const b=await readJsonBody(req,{maxBytes:262144});
   if(b?.action==='availability'){
    if(!exact(b,['action']))return reply({error:'INVALID_REQUEST'},400);
    const canRead=await readReady()===true;
    const canBuy=canRead&&await commercialReady()===true;
    return reply({source:'studio_bundle_commerce_v1',state:'availability',readReady:canRead,commercialReady:canBuy});
   }
   if(b?.action==='quote'||b?.action==='reserve'){
    const isReserve=b.action==='reserve';
    if(!exact(b,isReserve?['action','requestId','productKeys']:['action','productKeys'])||isReserve&&!uuid(b.requestId)||!Array.isArray(b.productKeys))return reply({error:'INVALID_REQUEST'},400);
    if(b.productKeys.some(studioProductOnQualityHold))return state('unavailable');
    if(await commercialReady()!==true)return state('disabled');
    const resolvedPolicy=typeof loadPolicy==='function'?await loadPolicy():policy;
    if(!resolvedPolicy)return state('disabled');
    const quote=await inspectStudioBundle({productKeys:b.productKeys},{catalog,ready,policy:resolvedPolicy});
    if(!quote.passes)return state('unavailable');
    const terms=await presentation(quote,catalog);
    if(!terms)return state('review');
    if(!isReserve)return reply({source:'studio_bundle_commerce_v1',state:'quoted',quote:await publicQuote(quote),terms});
    const result=await reserveStudioBundle(owner,{requestId:b.requestId,productKeys:b.productKeys},{enabled:true,catalog,ready,policy:resolvedPolicy,rpc:async(name,args)=>{
     if(name!=='studio_bundle_reserve_candidate_v1'||args.p_owner!==owner||args.p_request!==b.requestId)throw Error('BUNDLE_SCOPE');
     // Preserve exactly what was presented; configuration changes require a new quote.
     if(JSON.stringify(args.p_snapshot)!==JSON.stringify(quote))throw Error('BUNDLE_QUOTE_CHANGED');
     return rpc(name,args);
    }});
    return reply({source:'studio_bundle_commerce_v1',state:'reserved',reservationId:result.reservationId,quote:await publicQuote(result.quote),terms});
   }
   if(b?.action==='history'||b?.action==='resume'){
    const resume=b.action==='resume';
    if(!exact(b,resume?['action','reservationId']:['action','cursor'])||resume&&!uuid(b.reservationId))return reply({error:'INVALID_REQUEST'},400);
    const cursor=resume?null:b.cursor;
    if(cursor!==null&&(!exact(cursor,['createdAt','id'])||!uuid(cursor.id)||typeof cursor.createdAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(cursor.createdAt)||!Number.isFinite(Date.parse(cursor.createdAt))))return reply({error:'INVALID_REQUEST'},400);
    if(await readReady()!==true)return state('disabled');
    const r=await rpc('studio_bundle_history_candidate_v1',{p_owner:owner,p_reservation:resume?b.reservationId:null,p_before:cursor?.createdAt??null,p_before_id:cursor?.id??null});
    if(r?.error||!Array.isArray(r?.data)||r.data.length>(resume?1:11))return state('review');
    const rows=r.data;
    if(resume){
     if(rows.length!==1||rows[0].reservationId!==b.reservationId)return state('unavailable');
     return reply({source:'studio_bundle_commerce_v1',state:'resumed',order:rows[0]});
    }
    const orders=rows.slice(0,10),last=orders.at(-1);
    return reply({source:'studio_bundle_commerce_v1',state:'history',orders,cursor:rows.length>10?{id:last.reservationId,createdAt:last.createdAt}:null});
   }
   if(!uuid(b?.reservationId))return reply({error:'INVALID_REQUEST'},400);
   const reservationId=b.reservationId;
   const call=async(name,args)=>{
    if(!scopeNames.has(name)||args.p_owner!==owner||args.p_reservation!==reservationId)throw Error('BUNDLE_SCOPE');
    return rpc(name,args);
   };
   const load=async args=>{
    if(args.ownerId!==owner||args.reservationId!==reservationId)throw Error('BUNDLE_SCOPE');
    const r=await loadReservation(args);
    return r?.id===reservationId&&r.ownerId===owner?r:null;
   };
   const stored=await load({ownerId:owner,reservationId});
   if(!stored)return state('unavailable');
   // Use the persisted owner-scoped snapshot, never client-supplied line items.
   // Previously issued payments remain recoverable; new sale steps are closed.
   const snapshotLines=stored.snapshot?.lines;
   const saleHeld=!Array.isArray(snapshotLines)||snapshotLines.length<2||snapshotLines.some(line=>typeof line?.key!=='string'||studioProductOnQualityHold(line.key));
   const loadIdentity=async id=>id===owner?{id:owner,confirmed:true,anonymous:false,email:u.email}:null;
   const loadAcceptance=studioBundleAcceptanceLoader(call);
   const loadContext=async args=>{
    if(args.ownerId!==owner||args.reservationId!==reservationId)throw Error('BUNDLE_SCOPE');
    const r=await call('studio_bundle_pix_context_candidate_v1',{p_owner:owner,p_reservation:reservationId});
    return r?.error?null:r?.data??null;
   };
   const deps={...provider,rpc:call,loadIdentity,loadReservation:load,loadAcceptance,loadContext,catalog,ready,policy};
   if(b.action==='accept'){
    if(!exact(b,['action','reservationId','quoteSha256','accepted'])||b.accepted!==true||typeof b.quoteSha256!=='string'||!/^[a-f0-9]{64}$/.test(b.quoteSha256))return reply({error:'INVALID_REQUEST'},400);
    if(saleHeld||await commercialReady()!==true)return state('disabled');
    if(await digest(stable(stored.snapshot))!==b.quoteSha256)return state('review');
    const a=await acceptStudioBundleCandidate(owner,{reservationId,snapshot:stored.snapshot,accepted:true},{enabled:true,loadIdentity,rpc:call});
    return reply({source:'studio_bundle_commerce_v1',state:'accepted',reservationId,acceptedAt:a.acceptedAt});
   }
   if(b.action==='prepare'){
    if(!exact(b,['action','reservationId','inputs','consent'])||b.consent!==true||!Array.isArray(b.inputs))return reply({error:'INVALID_REQUEST'},400);
    if(saleHeld||await commercialReady()!==true)return state('disabled');
    const p=await prepareStudioBundleCandidate({enabled:true,ownerId:owner,reservationId,inputs:b.inputs,consent:true},deps);
    return state(p.kind,{reservationId});
   }
   if(b.action==='request'||b.action==='recover'){
    if(!exact(b,['action','reservationId']))return reply({error:'INVALID_REQUEST'},400);
    if(await readReady()!==true)return state('disabled');
    if(b.action==='request'){
     if(saleHeld||await commercialReady()!==true)return state('disabled');
     const prepared=await call('studio_bundle_prepared_status_candidate_v1',{p_owner:owner,p_reservation:reservationId});
     if(prepared?.error||typeof prepared?.data!=='string'||!/^[a-f0-9]{64}$/.test(prepared.data))return state('preparation_required');
     const resolvedPolicy=typeof loadPolicy==='function'?await loadPolicy():policy;
     if(!resolvedPolicy)return state('disabled');
     const issued=await requestStudioBundlePixCandidate(owner,reservationId,{...deps,policy:resolvedPolicy,enabled:true,readEnabled:true});
     if(issued.kind!=='recover')return state(issued.kind);
    }
    const payment=await recoverStudioBundlePixCandidate(owner,reservationId,{...deps,enabled:true});
    if(payment.kind==='payable')return state('payable',{reservationId,grossCents:payment.grossCents,copyPaste:payment.copyPaste,expiresAt:payment.expiresAt});
    if(payment.kind==='payment_observed'){
     const bound=await bindStudioBundlePaymentCandidate(owner,reservationId,{...deps,enabled:true});
     return state(['bound','replayed'].includes(bound.kind)?'payment_confirmed':'review',{reservationId});
    }
    // Even a read-only recovery must register an already bound adverse event.
    if(payment.kind==='not_payable')await bindStudioBundlePaymentCandidate(owner,reservationId,{...deps,enabled:true});
    return state(payment.kind,{reservationId});
   }
   if(b.action==='deliver'||b.action==='download'){
    const deliver=b.action==='deliver';
    if(!exact(b,deliver?['action','reservationId']:['action','reservationId','productKey'])||!deliver&&typeof b.productKey!=='string')return reply({error:'INVALID_REQUEST'},400);
    if(await readReady()!==true)return state('disabled');
    const result=deliver?await deliverPreparedStudioBundleCandidate({enabled:true,ownerId:owner,reservationId},deps):await recoverStudioBundleProductCandidate({enabled:true,ownerId:owner,reservationId,productKey:b.productKey},deps);
    // Do not serialize Blobs or private customer inputs. The client requests
    // each original product after durable commit; exact byte encoding is explicit.
    if(deliver&&['delivered','replayed'].includes(result.kind))return state(result.kind,{reservationId,products:result.products});
    if(!deliver&&result.kind==='recovered'){
     const p=result.package,files=[];
     for(const f of p.files){
      const bytes=new Uint8Array(await f.blob.arrayBuffer());let raw='';
      for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
      files.push({name:f.name,audience:f.audience,mime:f.blob.type,base64:btoa(raw)});
     }
     return state('recovered',{reservationId,productKey:p.productKey,sha256:p.sha256,files});
    }
    return state(result.kind);
   }
   return reply({error:'INVALID_REQUEST'},400);
  }catch{return state('review');}
 };
}
