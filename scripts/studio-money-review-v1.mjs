// Shared by the private Admin screen and the offline release verifier.
// Only the caller supplies the catalog. This module cannot publish an offer.
import {estimate,validatePlan,kinds,costKeys,toHundredths} from './studio-money-v1.mjs';

async function sha(s){
  if(!globalThis.crypto?.subtle)throw Error('STUDIO_HASH_REQUIRED');
  const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
const version=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(s);
function reviewedText(text,min,max){
  if(typeof text!=='string'||text.trim().length<min||text.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text))throw Error('STUDIO_TERMS_INCOMPLETE');
  return text.trim();
}
async function offerUuid(data){
  const hex=await sha(data);
  return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
const amount=n=>'R$ '+Math.floor(n/100)+','+String(n%100).padStart(2,'0');
export async function compileStudioReview(raw,details,catalog){
  const plan=validatePlan(raw,catalog);
  if(!plan.selected.length||!plan.reference.trim())throw Error('STUDIO_COST_EVIDENCE_REQUIRED');
  if(!details||!version(details.policyVersion)||!version(details.termsVersion))throw Error('STUDIO_TERMS_VERSION');
  const {policyVersion,termsVersion}=details;
  const seller=reviewedText(details.seller,5,500);
  const support=reviewedText(details.support,6,400);
  const delivery=reviewedText(details.delivery,12,5000);
  const privacy=reviewedText(details.privacy,12,5000);
  const cancellation=reviewedText(details.cancellation,12,5000);
  const rows=[],analysis=[];
  for(const key of [...plan.selected].sort()){
    const item=catalog.find(p=>p.key===key);
    if(!item||item.delivery!=='server')throw Error('STUDIO_FULFILLMENT_UNSUPPORTED '+key);
    const economics=estimate(item,plan.costs,plan.overrides);
    if(!economics.passes)throw Error('STUDIO_MARGIN_REQUIRED '+key);
    const text=[kinds[item.kind]+' · '+item.title,item.description,
      'Compra única por Pix no valor total de '+amount(item.cents)+'. Sem renovação automática.',
      ...(item.kind==='extra'?['Ferramenta HTML para uso local em navegador com JavaScript. Extraia o ZIP e abra o arquivo. Os dados digitados na ferramenta ficam no aparelho. O arquivo baixado pode continuar em uso após o prazo de recuperação.']:[]),
      'Uma geração do pacote por pedido. Recuperação do mesmo pacote durante '+item.durationDays+' dias após a liberação.',
      'Vendedor\n'+seller,'Atendimento\n'+support,'Entrega\n'+delivery,
      'Privacidade e armazenamento\n'+privacy,'Cancelamento e reembolso\n'+cancellation,
      'Versão dos termos · '+termsVersion+' · Política · '+policyVersion].join('\n\n');
    const hash=await sha(text);
    const offer={id:await offerUuid([key,policyVersion,termsVersion,hash].join('|')),productKey:key,policyVersion,termsVersion,
      grossCents:item.cents,durationDays:item.durationDays,currency:'BRL'};
    rows.push({offer,text,sha256:hash});
    analysis.push({productKey:key,...economics});
  }
  const review={schema:'studio_review_v1',reference:plan.reference,costs:plan.costs,rows,analysis};
  return {review,digest:await sha(JSON.stringify(review)),salesEnabled:false};
}

const exact=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const short=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s);
const numeric=s=>short(s,12)&&(!s.trim()||toHundredths(s)>=0);
export const termLimits=Object.freeze({seller:500,support:400,delivery:5000,privacy:5000,cancellation:5000,policyVersion:80,termsVersion:80});
export function invalidTermFields(details){
  const minimum={seller:5,support:6,delivery:12,privacy:12,cancellation:12};
  return Object.entries(termLimits).filter(([key,max])=>{
    if(key.endsWith('Version'))return !version(details?.[key]);
    try{reviewedText(details?.[key],minimum[key],max);return false;}catch{return true;}
  }).map(([key])=>key);
}
const validDetails=d=>exact(d,Object.keys(termLimits))&&Object.entries(termLimits).every(([k,n])=>short(d[k],n));
const validTiers=t=>Array.isArray(t)&&t.length===2&&t[0]?.from===2&&t[1]?.from===5;

// Never convert a blank reserve to an approved cost. This bound is in whole
// cents after deducting the minimum, before either reserve is applied.
export function reserveBound(item,fields,rated,overrides={}){
  if(!exact(fields,costKeys)||!Object.keys(kinds).includes(item?.kind))return null;
  const n=Object.fromEntries(costKeys.map(k=>[k,['taxBps','refundBps'].includes(k)?0:toHundredths(fields[k])]));
  if(rated)n.percentage=true;
  const e=estimate(item,n,overrides);
  if(e.state==='fee')return null;
  const min=rated?Math.ceil(item.cents*n.minimum/10000):n.minimum;
  return Math.floor(e.contributionMicrocents/1000000)-min;
}

// A draft is local input only. It can contain blanks and has no offer or release status.
export function readStudioDraft(file,catalog){
  const keys=new Set(catalog.map(p=>p.key));
  if(!exact(file,['schema','mode','fields','two','five','reference','overrides','selected','details'])||
     file.schema!=='studio_preparo_v1'||!['cash','rate'].includes(file.mode)||
     !exact(file.fields,costKeys)||!costKeys.every(k=>numeric(file.fields[k]))||
     !numeric(file.two)||!numeric(file.five)||file.two.length>6||file.five.length>6||
     !short(file.reference,140)||!validDetails(file.details)||!Array.isArray(file.selected)||
     new Set(file.selected).size!==file.selected.length||file.selected.some(k=>!keys.has(k))||
     !file.overrides||Array.isArray(file.overrides)||typeof file.overrides!=='object'||
     Object.entries(file.overrides).some(([k,v])=>!keys.has(k)||!Number.isSafeInteger(v)||v<0||v>1e9))throw Error('STUDIO_DRAFT_INVALID');
  return structuredClone(file);
}
export async function createStudioReviewFile(raw,terms,catalog){
  if(!validDetails(terms)||!validTiers(raw?.tiers))throw Error('STUDIO_DRAFT_INVALID');
  const plan=validatePlan(raw,catalog),details=structuredClone(terms);
  const result=await compileStudioReview(plan,details,catalog);
  const doc={schema:'studio_revisao_v1',plan,details,digest:result.digest};
  const file={...doc,checksum:await sha(JSON.stringify(doc))};
  return {file,result};
}
export async function readStudioReviewFile(file,catalog){
  if(!exact(file,['schema','plan','details','digest','checksum'])||file.schema!=='studio_revisao_v1'||
     typeof file.digest!=='string'||typeof file.checksum!=='string'||
     !/^[0-9a-f]{64}$/.test(file.digest)||!/^[0-9a-f]{64}$/.test(file.checksum))throw Error('STUDIO_REVIEW_INVALID');
  const verified=await createStudioReviewFile(file.plan,file.details,catalog);
  if(file.digest!==verified.file.digest||file.checksum!==verified.file.checksum)throw Error('STUDIO_REVIEW_CHANGED');
  return verified;
}
