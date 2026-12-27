// Closed commercial contract. Only a transactionally bound authoritative
// Studio payment receipt may deliver a term. This module does not issue Pix,
// trust browser payment status, or change existing Studio offer availability.
import {publicationDocument,renderPublica,PUBLICA_CSP} from './studio-publica-document-v1.mjs';
const DAY=86400000;
export const PUBLICA_PLANS=Object.freeze([
 Object.freeze({key:'studio_publica_30',days:30,cents:290}),
 Object.freeze({key:'studio_publica_90',days:90,cents:690}),
 Object.freeze({key:'studio_publica_365',days:365,cents:2490})
]);
const planFor=key=>PUBLICA_PLANS.find(p=>p.key===key);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const timestamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const reserved=new Set(['admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar','publica','pagamento','checkout']);
export const publicaSlug=v=>typeof v==='string'&&v.length>=4&&v.length<=48&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)&&!reserved.has(v);
export function publicaAddress(slug){if(!publicaSlug(slug))throw Error('INVALID_SLUG');return 'https://tamao.com.br/publica/'+slug+'/';}
const pageOk=p=>p&&uuid(p.id)&&uuid(p.ownerId)&&publicaSlug(p.slug)&&['active','withdrawn','blocked'].includes(p.status)&&positive(p.revision)&&
 (p.approved===null||positive(p.approved?.revision)&&p.approved.revision<=p.revision&&timestamp(p.approved.at))&&
 (p.pending===null||positive(p.pending?.revision)&&p.pending.revision<=p.revision&&(p.approved===null||p.pending.revision>p.approved.revision));
// The repository implementation must run these operations with an owner/page
// lock and optimistic revision condition. No account ID supplied by the client
// may override actor obtained from a confirmed authenticated session.
export function submitPublica(page,{actor,expectedRevision,document,confirmPublic}){
 if(!pageOk(page)||page.ownerId!==actor||page.status==='blocked')throw Error('NOT_FOUND');
 if(expectedRevision!==page.revision||!positive(expectedRevision+1))throw Error('REVISION_CONFLICT');
 if(confirmPublic!==true)throw Error('CONFIRM_PUBLIC');
 return {...page,revision:page.revision+1,pending:{revision:page.revision+1,document:publicationDocument(document)}};
}
// Call only after the admin role is verified server-side. Approve EXACT
// submitted revision; edits are private until moderation, and rejection does
// not take the earlier approved version offline.
export function reviewPublica(page,{actor,adminAuthorized,expectedRevision,snapshotRevision,decision,now}){
 if(!pageOk(page)||page.status==='blocked'||!uuid(actor)||actor===page.ownerId||adminAuthorized!==true)throw Error('FORBIDDEN');
 if(expectedRevision!==page.revision||!page.pending||snapshotRevision!==page.pending.revision||!positive(expectedRevision+1))throw Error('REVIEW_STALE');
 if(!['approve','reject'].includes(decision)||!timestamp(now))throw Error('INVALID_REVIEW');
 return {...page,revision:page.revision+1,pending:null,approved:decision==='approve'?{revision:snapshotRevision,document:publicationDocument(page.pending.document),at:now}:page.approved};
}
export function setPublicaVisibility(page,{actor,adminAuthorized=false,expectedRevision,action}){
 if(!pageOk(page)||expectedRevision!==page.revision||!positive(expectedRevision+1))throw Error('REVISION_CONFLICT');
 if(action==='block'){
  if(!uuid(actor)||actor===page.ownerId||adminAuthorized!==true)throw Error('FORBIDDEN');
  return {...page,status:'blocked',revision:page.revision+1,pending:null};
 }
 if(actor!==page.ownerId||page.status==='blocked'||!['withdraw','resume'].includes(action))throw Error('NOT_FOUND');
 return {...page,status:action==='withdraw'?'withdrawn':'active',revision:page.revision+1};
}
// Term data are derived from the existing order/receipt system, via a
// server-only binding created BEFORE payment. Receipt hold, dispute or any
// reversal fail closed. All timestamps are UTC milliseconds.
function validateBoundReceipt(page,binding,receipt){
 const p=planFor(binding?.productKey);
 if(!pageOk(page)||!p||!uuid(binding.orderId)||binding.pageId!==page.id||binding.ownerId!==page.ownerId||
  binding.cents!==p.cents||binding.days!==p.days||!positive(binding.approvedRevision)||!timestamp(binding.createdAt)||
  receipt?.orderId!==binding.orderId||receipt.ownerId!==binding.ownerId||receipt.productKey!==p.key||
  receipt.priceCents!==p.cents||receipt.durationDays!==p.days||receipt.state!=='confirmed'||receipt.reversedCents!==0||
  typeof receipt.providerPaymentId!=='string'||!/^\d{5,30}$/.test(receipt.providerPaymentId)||!timestamp(receipt.confirmedAt)||receipt.confirmedAt<binding.createdAt)return null;
 return p;
}
// Deliver once, never alter a delivered interval. Extending a paid period
// preserves unused days. Expired periods restart at confirmed delivery, without
// recycling the slug. A new purchase may only be bound to an approved page.
export function deliverPublicaTerm(page,binding,receipt,existing,now){
 const plan=validateBoundReceipt(page,binding,receipt);
 if(!plan||!timestamp(now)||now<receipt.confirmedAt||!Array.isArray(existing))throw Error('UNVERIFIED_PAYMENT');
 const duplicate=existing.find(p=>p.term?.orderId===binding.orderId)?.term;
 if(duplicate){
  if(!validTerm(page,{binding,receipt,term:duplicate}))throw Error('PAYMENT_CONFLICT');
  return duplicate;
 }
 if(existing.some(p=>p.term?.providerPaymentId===receipt.providerPaymentId))throw Error('PAYMENT_CONFLICT');
 if(page.status!=='active'||!page.approved||page.approved.revision<binding.approvedRevision||binding.createdAt<page.approved.at&&page.approved.revision===binding.approvedRevision)throw Error('PAGE_UNAVAILABLE');
 let startsAt=now;
 // Only independently confirmed, current periods extend the new term. Caller
 // must provide live receipts from the authoritative ledger, not stale grants.
 for(const period of existing){
  if(period?.term?.pageId!==page.id)throw Error('INVALID_TERM');
  if(validTerm(page,period))startsAt=Math.max(startsAt,period.term.expiresAt);
 }
 const expiresAt=startsAt+plan.days*DAY;if(!timestamp(expiresAt))throw Error('INVALID_TERM');
 return {orderId:binding.orderId,pageId:page.id,productKey:plan.key,providerPaymentId:receipt.providerPaymentId,startsAt,expiresAt};
}
// A paid term is not a transferable entitlement. The public repository must
// join each term back to its current authoritative receipt and immutable
// binding on EVERY read. No cached yes/no flag or scheduled expiry required.
function validTerm(page,{binding,receipt,term}={}){
 const plan=validateBoundReceipt(page,binding,receipt);
 return Boolean(plan&&page.approved&&binding.approvedRevision<=page.approved.revision&&
  term?.orderId===binding.orderId&&term.pageId===page.id&&term.productKey===plan.key&&term.providerPaymentId===receipt.providerPaymentId&&
  timestamp(term.startsAt)&&timestamp(term.expiresAt)&&term.startsAt>=receipt.confirmedAt&&term.expiresAt-term.startsAt===plan.days*DAY);
}
export function projectPublica(page,periods,now){
 if(!pageOk(page)||page.status!=='active'||!page.approved||!timestamp(now)||!Array.isArray(periods))return null;
 const active=periods.some(period=>validTerm(page,period)&&period.term.startsAt<=now&&now<period.term.expiresAt);
 if(!active)return null;
 try{return {source:'tamao_publica_v1',slug:page.slug,revision:page.approved.revision,document:publicationDocument(page.approved.document)};}catch{return null;}
}
const HEADERS={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':PUBLICA_CSP,'Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
const missing='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Página indisponível</title><meta name="viewport" content="width=device-width,initial-scale=1"><main><h1>Página indisponível</h1><p>Esta página não está publicada ou não está mais disponível.</p><a href="https://tamao.com.br/ferramentas/">Conheça o TAMÃO Studio</a></main></html>';
// Candidate route: not registered until persistent storage, moderated reporting,
// receipt binding, recovery and actual deployment are homologated.
export async function hostedPublica(request,{readApproved}){
 const url=new URL(request.url),match=/^\/publica\/([a-z0-9-]+)\/?$/.exec(url.pathname);
 const response=(status,body,extra={})=>new Response(request.method==='HEAD'?null:body,{status,headers:{...HEADERS,...extra}});
 if(url.origin!=='https://tamao.com.br'||!match||!publicaSlug(match[1]))return response(404,missing);
 if(!['GET','HEAD'].includes(request.method))return response(405,'',{Allow:'GET, HEAD'});
 try{
  const p=await readApproved(match[1]);
  if(p===null)return response(404,missing);
  if(!p||Object.keys(p).length!==4||p.source!=='tamao_publica_v1'||p.slug!==match[1]||!positive(p.revision))throw Error('INVALID_PROJECTION');
  return response(200,renderPublica(p.document,{hosted:true}));
 }catch{return response(503,'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Tente novamente</title><h1>Não foi possível consultar esta página agora.</h1></html>');}
}
