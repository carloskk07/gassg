// Pure server-side design candidate; no mounted route, DB writes, payment or real grant.
// All arguments must originate from trusted server stores after authentication.
import {STUDIO_SECTOR_DELIVERY_SPECS} from './studio-sector-delivery-registry-candidate-v1.mjs';
export const MICRO_DELIVERY_SPECS=Object.freeze([
 ['studio_micro_gerar_qr_code','qr-svg','files',1],
 ['studio_micro_calcular_desconto','discount-report','rows',100],
 ['studio_micro_calcular_preco_venda','sale-scenarios','rows',30],
 ['studio_micro_criar_logotipo','brand-kit','files',7],
 ['studio_micro_converter_imagem','image-batch','files',72],
 ['studio_micro_criar_certificado','certificate-batch','files',100],
 ['studio_micro_gerar_orcamento','branded-quote','items',100]
].map(([productKey,resource,unit,maxUnits])=>Object.freeze({productKey,resource,unit,maxUnits,version:'v1'})));
export const STUDIO_ALL_DELIVERY_SPECS=Object.freeze([...MICRO_DELIVERY_SPECS,...STUDIO_SECTOR_DELIVERY_SPECS]);
const specs=new Map(STUDIO_ALL_DELIVERY_SPECS.map(s=>[s.productKey,s]));
if(specs.size!==STUDIO_ALL_DELIVERY_SPECS.length)throw Error('DUPLICATE_DELIVERY_PRODUCT');
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,120}$/.test(v);
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const time=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?Date.parse(v):NaN;
const reply=(state,reservationCandidate=false)=>Object.freeze({state,reservationCandidate});
const match=(x,o)=>x&&x.orderId===o.id&&x.ownerId===o.ownerId&&x.offerId===o.offerId&&x.productKey===o.productKey&&x.policyVersion===o.policyVersion&&x.resourceVersion===o.resourceVersion;
export function assessMicroDeliveryCandidate({controls,actor,approval,order,receipt,grant,request,at}={}){
 if(controls?.deliveryEnabled!==true||controls?.evidenceAudited!==true)return reply('disabled');
 const now=time(at);
 if(!Number.isFinite(now)||!uuid(actor?.id)||actor.verified!==true||actor.anonymous!==false)return reply('unauthenticated');
 const o=order,s=specs.get(o?.productKey);
 if(!s||!uuid(o.id)||!uuid(o.ownerId)||o.ownerId!==actor.id||!uuid(o.offerId)||!token(o.policyVersion)||!token(o.termsVersion)||o.resourceVersion!==s.version||o.termsAccepted!==true||o.currency!=='BRL'||!amount(o.grossCents)||o.grossCents<1||!Number.isFinite(time(o.createdAt))||time(o.createdAt)>now)return reply('unavailable');
 const a=approval;
 if(!a||a.approved!==true||a.offerId!==o.offerId||a.productKey!==o.productKey||a.policyVersion!==o.policyVersion||a.termsVersion!==o.termsVersion||a.resourceVersion!==o.resourceVersion||a.currency!==o.currency||a.priceCents!==o.grossCents||a.resource!==s.resource||a.unit!==s.unit||!Number.isSafeInteger(a.units)||a.units<1||a.units>s.maxUnits||!Number.isFinite(time(a.approvedAt))||time(a.approvedAt)>time(o.createdAt)||a.revoked!==false)return reply('unavailable');
 if(!receipt)return reply('awaiting_payment');
 const r=receipt;
 if(!match(r,o)||!token(r.providerPaymentId)||r.providerVerified!==true||r.fundsOwner!=='platform'||r.centralReceiverVerified!==true||r.currency!==o.currency||r.grossCents!==o.grossCents||!amount(r.reversedCents)||r.reversedCents>o.grossCents||typeof r.disputed!=='boolean')return reply('review_required');
 if(r.status==='refunded'||r.status==='charged_back'||r.reversedCents===o.grossCents)return reply('reversed');
 if(r.disputed||r.reversedCents>0||r.status==='review_required')return reply('hold');
 if(['pending','expired','cancelled','rejected'].includes(r.status))return reply('awaiting_payment');
 if(r.status!=='confirmed'||!Number.isFinite(time(r.confirmedAt))||time(r.confirmedAt)<time(o.createdAt)||time(r.confirmedAt)>now)return reply('review_required');
 if(!grant)return reply('awaiting_grant');
 const g=grant;
 if(!match(g,o)||!uuid(g.id)||g.providerPaymentId!==r.providerPaymentId||g.resource!==s.resource||g.unit!==s.unit||g.units!==a.units||!Number.isSafeInteger(g.consumed)||!Number.isSafeInteger(g.reserved)||g.consumed<0||g.reserved<0||g.consumed+g.reserved>g.units||g.revoked!==false||!Number.isFinite(time(g.issuedAt))||time(g.issuedAt)<time(r.confirmedAt)||time(g.issuedAt)>now||!Number.isFinite(time(g.expiresAt))||time(g.expiresAt)<=time(g.issuedAt))return reply('review_required');
 if(now>=time(g.expiresAt))return reply('expired');
 const q=request;
 if(!q||Object.keys(q).length!==4||!['requestId','resource','version','units'].every(k=>Object.hasOwn(q,k))||!uuid(q.requestId)||q.resource!==s.resource||q.version!==s.version||!Number.isSafeInteger(q.units)||q.units<1||q.units>s.maxUnits)return reply('invalid_request');
 if(q.units>g.units-g.consumed-g.reserved)return reply('insufficient_units');
 // Advisory only: not an entitlement or a reservation. A transactional operation must
 // re-read/recheck all evidence, bind request ID, reserve, commit once and release on failure.
 return reply('reservation_candidate',true);
}
