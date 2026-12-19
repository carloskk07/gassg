// Isolated candidate. Never mount until the authenticated Admin route is approved.
import {readJsonBody,DomainError} from './domain.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const controls=['checkout','delivery','net','realization','pool','redemption','directCommission'];
const orders=['orders','orderedGrossCents','confirmedOrders','confirmedGrossCents','historicalVerifiedNetCents','historicalRealizedNetCents','currentlyRealizedNetCents','blockedRealizedNetCents','reversedGrossCents','awaitingRelease','awaitingDelivery','awaitingCompletion','awaitingRecheck','reviewOrBlocked'];
const pool=['sources','historicalMicrocents','pendingMicrocents','unallocatedMicrocents','reversedMicrocents','redeemableMicrocents','availableCents'];
const direct=['awards','historicalCents','pendingCents','reversedCents','availableCents','policy'];
const policy=['configured','accrualEnabled','inviterBps','maturityDays','termsApproved'];
export function validateStudioPremiumAdminSummary(x,days){
 if(!keys(x,['source','readOnly','moneyMoved','periodBasis','from','to','controls','orders','pool','direct','currency','microcentsPerCent','notBankBalance'])||
 x.source!=='studio_premium_admin_candidate_v1'||x.readOnly!==true||x.moneyMoved!==false||x.notBankBalance!==true||
 x.periodBasis!=='order_created_at'||x.currency!=='BRL'||x.microcentsPerCent!==1000000||
 !keys(x.controls,controls)||!controls.every(k=>typeof x.controls[k]==='boolean')||x.controls.redemption||x.controls.directCommission||
 !keys(x.orders,orders)||!orders.every(k=>integer(x.orders[k]))||!keys(x.pool,pool)||!pool.every(k=>integer(x.pool[k]))||!keys(x.direct,direct)||!direct.filter(k=>k!=='policy').every(k=>integer(x.direct[k]))||!keys(x.direct.policy,policy))return null;
 const d=x.direct,q=d.policy;
 if(typeof q.configured!=='boolean'||typeof q.accrualEnabled!=='boolean'||typeof q.termsApproved!=='boolean'||!integer(q.maturityDays)||q.maturityDays<7||q.maturityDays>60||q.configured!==(q.inviterBps!==null)||(q.configured&&(!integer(q.inviterBps)||q.inviterBps<1||q.inviterBps>500))||(q.accrualEnabled&&(!q.configured||!q.termsApproved)))return null;
 if(d.awards>x.orders.orders||d.awards>d.historicalCents||(d.awards===0)!==(d.historicalCents===0)||d.pendingCents+d.reversedCents!==d.historicalCents||d.availableCents!==0||d.historicalCents>Math.floor(x.orders.historicalRealizedNetCents/20))return null;
 const from=typeof x.from==='string'?Date.parse(x.from):NaN,to=typeof x.to==='string'?Date.parse(x.to):NaN;
 if(!Number.isFinite(from)||!Number.isFinite(to)||to> Date.now()+300000||to-from<days*86400000-7200000||to-from>days*86400000+7200000)return null;
 const o=x.orders,p=x.pool;
 if(o.confirmedOrders>o.orders||o.confirmedGrossCents>o.orderedGrossCents||o.historicalVerifiedNetCents>o.orderedGrossCents||
 o.historicalRealizedNetCents>o.historicalVerifiedNetCents||o.currentlyRealizedNetCents+o.blockedRealizedNetCents!==o.historicalRealizedNetCents||
 o.reversedGrossCents>o.orderedGrossCents||o.awaitingRelease+o.awaitingDelivery+o.awaitingCompletion+o.awaitingRecheck+o.reviewOrBlocked>o.orders||
 p.sources>o.orders||p.redeemableMicrocents!==0||p.availableCents!==0||p.pendingMicrocents+p.unallocatedMicrocents+p.reversedMicrocents!==p.historicalMicrocents)return null;
 return x;
}
/** @param {{enabled?:boolean,authenticate?:(token:string)=>Promise<any>,quota?:(actor:string)=>Promise<void>,loadSummary?:(args:{p_actor:string,p_days:number})=>Promise<any>,providerDiagnosticEnabled?:boolean,verifyAccount?:()=>Promise<any>}} options */
export function createStudioPremiumAdminHandler({enabled=false,authenticate,quota,loadSummary,providerDiagnosticEnabled=false,verifyAccount}={}){
 return async req=>{
  const origin=req.headers.get('Origin');
  const allowed=!origin||origin==='https://admin.tamao.com.br';
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
  if(origin&&allowed)headers['Access-Control-Allow-Origin']=origin;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(!allowed)return reply({error:'ORIGIN_NOT_ALLOWED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
   const token=req.headers.get('Authorization')||'';
   if(token.length>8192||!/^Bearer [A-Za-z0-9._~-]+$/.test(token))return reply({error:'LOGIN_REQUIRED'},401);
   // A missing session is an authentication error even while closed.
   // A closed route never reaches Auth, quota, storage or provider calls.
   if(enabled!==true)return reply({error:'UNAVAILABLE'},503);
   const user=await authenticate(token.slice(7));
   const confirmed=typeof user?.email_confirmed_at==='string'?Date.parse(user.email_confirmed_at):NaN;
   if(!uuid(user?.id)||user.is_anonymous!==false||!Number.isFinite(confirmed)||confirmed>Date.now())return reply({error:'LOGIN_REQUIRED'},401);
   await quota(user.id);
   const body=await readJsonBody(req,{maxBytes:1024});
   const diagnostic=keys(body,['days','action'])&&body.action==='provider-readiness';
   if((!keys(body,['days'])&&!diagnostic)||!Number.isInteger(body.days)||body.days<1||body.days>90)return reply({error:'INVALID_REQUEST'},400);
   // Database SECURITY DEFINER RPC independently checks active finance/admin.
   const summary=await loadSummary({p_actor:user.id,p_days:body.days});
   const safe=validateStudioPremiumAdminSummary(summary,body.days);
   if(!safe)return reply({error:'UNAVAILABLE'},503);
   // A successful canonical finance/admin RPC is required before any PSP call.
   if(diagnostic){
    if(providerDiagnosticEnabled!==true||typeof verifyAccount!=='function')return reply({source:'studio_premium_provider_readiness_v1',state:'disabled',readOnly:true,moneyMoved:false});
    let state='review';
    try{const proof=await verifyAccount();if(proof?.kind==='verified'&&proof.account?.verifiedPlatform===true)state='verified';else if(proof?.kind==='disabled')state='disabled';}catch{/* Never disclose provider error, account identifiers or credentials. */}
    return reply({source:'studio_premium_provider_readiness_v1',state,readOnly:true,moneyMoved:false});
   }
   return reply(safe);
  }catch(error){
   if(error?.code==='42501')return reply({error:'FORBIDDEN'},403);
   if(error instanceof DomainError&&[400,413,429].includes(error.status))return reply({error:error.status===429?'TOO_MANY_REQUESTS':'INVALID_REQUEST'},error.status);
   return reply({error:'UNAVAILABLE'},503);
  }
 };
}
