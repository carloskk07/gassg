// Internal offline compiler. No credential, hosted connection, change of flags or execution of SQL.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {MONEY_PRODUCTS} from './studio-money-catalog-v1.mjs';
import {estimate,validatePlan,kinds} from './studio-money-v1.mjs';
import {createStudioSectorTermsResolver} from './studio-sector-terms-resolver-candidate-v1.mjs';
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const version=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(s);
function reviewedText(text,min,max){
  if(typeof text!=='string'||text.trim().length<min||text.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text))throw Error('STUDIO_TERMS_INCOMPLETE');
  return text.trim();
}
function offerUuid(data){
  const hex=sha(data);
  return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
const amount=n=>'R$ '+Math.floor(n/100)+','+String(n%100).padStart(2,'0');
export async function reviewStudioOfferBatch(raw,details){
  const plan=validatePlan(raw,MONEY_PRODUCTS);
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
    const item=MONEY_PRODUCTS.find(p=>p.key===key);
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
    const offer={id:offerUuid([key,policyVersion,termsVersion,sha(text)].join('|')),productKey:key,policyVersion,termsVersion,
      grossCents:item.cents,durationDays:item.durationDays,currency:'BRL'};
    rows.push({offer,text,sha256:sha(text)});
    analysis.push({productKey:key,...economics});
  }
  const resolve=createStudioSectorTermsResolver({approvals:rows});
  for(const {offer,text} of rows)if((await resolve(termsVersion,offer))?.text!==text)throw Error('STUDIO_TERMS_MISMATCH');
  const review={schema:'studio_review_v1',reference:plan.reference,costs:plan.costs,rows,analysis};
  return {review,digest:sha(JSON.stringify(review)),salesEnabled:false};
}
// A distinct review of the exact bytes is required before exporting installation material.
// Template interpolations below are restricted to server registry keys, strict version
// identifiers, generated UUIDs/digests and bounded integers. Only hex-encoded UTF-8 is used for the terms.
export async function exportReviewedStudioBatch(plan,details,digest){
  const b=await reviewStudioOfferBatch(plan,details);
  if(!/^[a-f0-9]{64}$/.test(digest)||digest!==b.digest)throw Error('STUDIO_REVIEW_CHANGED');
  const rows=b.review.rows;
  const values=rows.map(({offer:o,sha256,text})=>{
    if(!/^studio_(suite|planner|micro)_[a-z0-9_]+$/.test(o.productKey)||!version(o.policyVersion)||!version(o.termsVersion))throw Error('STUDIO_RELEASE_INVALID');
    return "('"+o.id+"'::uuid,'"+o.productKey+"','"+o.policyVersion+"','"+o.termsVersion+"',"+o.grossCents+","+o.durationDays+",'"+sha256+"',convert_from(decode('"+Buffer.from(text,'utf8').toString('hex')+"','hex'),'UTF8'))";
  }).join(',\n');
  const sql=[
    '-- Reviewed offer data only. Owner installation in a closed maintenance window.',
    '-- Review SHA-256 '+b.digest,
    'begin;',
    "set local lock_timeout='4s';",
    'lock table public.studio_sector_intent_control_candidate_v1, public.studio_premium_controls_candidate_v1 in share mode;',
    'lock table public.studio_premium_offers_candidate_v1, public.studio_sector_offer_approval_candidate_v1 in share row exclusive mode;',
    'create temporary table studio_release_input (id uuid primary key, key text unique, policy text, terms text, price integer, days integer, digest text, body text) on commit drop;',
    'insert into pg_temp.studio_release_input values '+values+';',
    'do $review$ begin',
    ' if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and not checkout_enabled)',
    ' or not exists(select 1 from public.studio_sector_intent_control_candidate_v1 where singleton and not enabled and not checkout_ready)',
    " then raise exception 'STUDIO_SALES_NOT_CLOSED'; end if;",
    ' if exists(select 1 from pg_temp.studio_release_input i where public.studio_sector_finance_product_candidate_v1(i.key) is not true)',
    " then raise exception 'STUDIO_PRODUCT_NOT_ELIGIBLE'; end if;",
    ' if exists(select 1 from pg_temp.studio_release_input i join public.studio_sector_offer_approval_candidate_v1 a on a.product_key=i.key where a.revoked_at is null and a.offer_id<>i.id)',
    " then raise exception 'STUDIO_OFFER_CONFLICT'; end if;",
    ' insert into public.studio_premium_offers_candidate_v1(id,product_key,policy_version,terms_version,price_cents,duration_days)',
    ' select id,key,policy,terms,price,days from pg_temp.studio_release_input on conflict(id) do nothing;',
    ' insert into public.studio_sector_offer_approval_candidate_v1(offer_id,product_key,policy_version,terms_version,price_cents,duration_days,approval_sha256,approved_at,terms_body)',
    ' select id,key,policy,terms,price,days,digest,statement_timestamp(),body from pg_temp.studio_release_input on conflict(offer_id) do nothing;',
    ' if (select count(*) from pg_temp.studio_release_input i join public.studio_premium_offers_candidate_v1 f on f.id=i.id join public.studio_sector_offer_approval_candidate_v1 a on a.offer_id=f.id',
    ' where (f.product_key,f.policy_version,f.terms_version,f.price_cents,f.duration_days)=(i.key,i.policy,i.terms,i.price,i.days)',
    ' and (a.product_key,a.policy_version,a.terms_version,a.price_cents,a.duration_days,a.approval_sha256)=(i.key,i.policy,i.terms,i.price,i.days,i.digest)',
    ' and a.terms_body=i.body and a.revoked_at is null and a.approved_at<=statement_timestamp())<>'+rows.length,
    " then raise exception 'STUDIO_RELEASE_MISMATCH'; end if;",
    'end $review$;',
    'commit;',''
  ].join('\n');
  return {sql,manifest:rows,salesEnabled:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,planPath,detailsPath,out,digest]=process.argv;
  if(!planPath||!detailsPath||!out)throw Error('Informe plano.json, termos.json e uma pasta nova para revisão.');
  const parse=p=>JSON.parse(readFileSync(p,'utf8'));
  const plan=parse(planPath),details=parse(detailsPath);
  const result=await reviewStudioOfferBatch(plan,details);
  const batch=digest?await exportReviewedStudioBatch(plan,details,digest):null;
  mkdirSync(out,{recursive:false});
  const save=(name,s)=>writeFileSync(path.join(out,name),s,{flag:'wx',mode:0o600});
  save('revisao.json',JSON.stringify(result,null,2)+'\n');
  if(batch){
    save('ofertas.sql',batch.sql);
    save('condicoes.json',JSON.stringify(batch.manifest,null,2)+'\n');
    save('studio-reviewed-terms-v1.mjs','export const reviewedTerms=Object.freeze('+JSON.stringify(batch.manifest)+'.map(x=>Object.freeze({...x,offer:Object.freeze(x.offer)})));\n');
  }
  console.log(result.review.rows.length+' produtos · SHA-256 '+result.digest+' · nenhuma venda ativada');
}
