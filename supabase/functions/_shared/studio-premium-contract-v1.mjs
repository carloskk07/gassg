// S4 candidate: pure server-side decision contract; NO checkout, grants,
// writes, provider requests, network credits or production gate changes.
// The caller must later load evidence from the canonical transactional store,
// never construct these objects from a browser payload.
export const PREMIUM_CANDIDATES=Object.freeze([
 Object.freeze({key:'studio_extra_projects',label:'Mais projetos privados'}),
 Object.freeze({key:'studio_advanced_design',label:'Personalização avançada'}),
 Object.freeze({key:'studio_page_insights',label:'Indicadores da própria página'})
]);
export const STUDIO_FREE_FEATURES=Object.freeze(['private_project','five_models','four_themes','text_link_editor','editable_export','moderated_publication','approved_page_qr','approved_page_sharing','local_free_tools']);
const keys=new Set(PREMIUM_CANDIDATES.map(x=>x.key));
const id=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const ref=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
const amount=x=>Number.isSafeInteger(x)&&x>=0&&x<=1_000_000_000;
const positive=x=>amount(x)&&x>0;
const time=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x)&&Number.isFinite(Date.parse(x))?Date.parse(x):NaN;
const matching=(row,o)=>row&&row.orderId===o.id&&row.ownerId===o.ownerId&&row.productKey===o.productKey&&row.policyVersion===o.policyVersion;
const result=(state,accessCandidate=false,revenueCandidate=false,netCents=0)=>Object.freeze({state,accessCandidate,revenueCandidate,netCents});
// All flags default closed. No production configuration exists for this module.
export function assessPremiumEvidence({controls,order,receipt,delivery,settlement,at}={}){
 if(!controls||controls.checkoutEnabled!==true||controls.evidenceAudited!==true||controls.deliveryEnabled!==true)return result('disabled');
 const now=time(at),o=order;
 if(!Number.isFinite(now)||!o||!id(o.id)||!id(o.ownerId)||!keys.has(o.productKey)||!ref(o.policyVersion)||o.currency!=='BRL'||!positive(o.grossCents)||!ref(o.termsVersion)||o.termsAccepted!==true||!Number.isFinite(time(o.createdAt))||time(o.createdAt)>now)return result('invalid_order');
 if(!receipt)return result('awaiting_payment');
 const r=receipt;
 if(!matching(r,o)||!ref(r.providerPaymentId)||!ref(r.providerEventId)||r.currency!==o.currency||r.grossCents!==o.grossCents||r.fundsOwner!=='platform'||r.providerVerified!==true)return result('review_required');
 // Unknown or missing refund information is not proof of a clean receipt.
 if(!amount(r.reversedCents)||r.reversedCents>o.grossCents||typeof r.disputed!=='boolean')return result('review_required');
 if(r.status==='refunded'||r.status==='charged_back'||r.reversedCents===o.grossCents)return result('reversed');
 if(r.disputed||r.reversedCents>0||r.status==='review_required')return result('hold');
 if(['pending','expired','cancelled','rejected'].includes(r.status))return result('awaiting_payment');
 if(r.status!=='confirmed'||!Number.isFinite(time(r.confirmedAt))||time(r.confirmedAt)<time(o.createdAt)||time(r.confirmedAt)>now)return result('review_required');
 if(!delivery)return result('awaiting_delivery');
 const d=delivery;
 if(!matching(d,o)||d.providerPaymentId!==r.providerPaymentId||!ref(d.grantId)||d.state!=='delivered'||!Number.isFinite(time(d.deliveredAt))||time(d.deliveredAt)<time(r.confirmedAt)||time(d.deliveredAt)>now||!Number.isFinite(time(d.expiresAt))||time(d.expiresAt)<=time(d.deliveredAt))return result('review_required');
 const active=now<time(d.expiresAt);
 // Paid, delivered access and revenue are distinct: settlement may arrive later.
 if(!settlement)return result(active?'active_pending_settlement':'expired_pending_settlement',active);
 const s=settlement;
 if(!matching(s,o)||s.providerPaymentId!==r.providerPaymentId||!ref(s.settlementId)||s.currency!==o.currency||s.grossCents!==o.grossCents||!amount(s.netCents)||s.netCents>o.grossCents||s.netReconciled!==true||s.fundsOwner!=='platform'||s.disputed!==false||s.reversedCents!==0||!Number.isFinite(time(s.settledAt))||time(s.settledAt)<time(r.confirmedAt)||time(s.settledAt)>now)return result('review_required');
 // A period being sold does not itself prove all service revenue was earned.
 if(!Number.isFinite(time(s.realizedAt))||time(s.realizedAt)<time(d.deliveredAt)||time(s.realizedAt)>now||s.realizationVerified!==true||controls.revenueEnabled!==true)return result(active?'active_pending_realization':'expired_pending_realization',active);
 return result(active?'active':'expired',active,s.netCents>0,s.netCents);
}
