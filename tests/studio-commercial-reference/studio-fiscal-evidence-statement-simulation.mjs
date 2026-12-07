// Private fiscal evidence and finance statement model. No tax rules or rates asserted.
function assessFiscalEvidence({origin,classification,rules,documents,at}={}){
 const blocked=(reason)=>({state:"review",reason,postingAuthorized:false,withholdingAuthorized:false,remittanceAuthorized:false,distributionAuthorized:false});
 const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
 const cash=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000000;
 const time=x=>Number.isSafeInteger(x)&&x>=0;
 const flags={postingAuthorized:false,withholdingAuthorized:false,remittanceAuthorized:false,distributionAuthorized:false};
 if(!origin||origin.mode!=="simulation"||origin.source!=="studio_premium_bundle"||origin.state!=="realization_candidate"||origin.currency!=="BRL"||origin.fundsOwner!=="platform"||origin.verified!==true||!ref(origin.paymentId)||!ref(origin.settlementId)||!ref(origin.originId)||!cash(origin.grossCents)||origin.grossCents===0||!cash(origin.netCents)||origin.netCents>origin.grossCents||!time(origin.realizedAt)||!time(at)||at<origin.realizedAt)return blocked("ORIGIN_UNVERIFIED");
 if(!rules||rules.mode!=="simulation"||!ref(rules.version)||!ref(rules.reviewRef)||rules.reviewed!==true||!time(rules.validFrom)||!time(rules.validUntil)||rules.validUntil<=rules.validFrom||origin.realizedAt<rules.validFrom||origin.realizedAt>=rules.validUntil||!Array.isArray(rules.requiredRubrics)||rules.requiredRubrics.length<1||rules.requiredRubrics.length>20||!rules.requiredRubrics.every(ref)||new Set(rules.requiredRubrics).size!==rules.requiredRubrics.length)return blocked("RULES_UNVERIFIED");
 if(!classification||classification.originId!==origin.originId||classification.paymentId!==origin.paymentId||classification.settlementId!==origin.settlementId||classification.policyVersion!==rules.version||classification.verified!==true||!ref(classification.evidenceRef)||!Array.isArray(classification.rows)||classification.rows.length!==rules.requiredRubrics.length)return blocked("CLASSIFICATION_PENDING");
 const seen=new Set(),proofs=new Set([classification.evidenceRef]),rows=[];
 for(const r of classification.rows){
  if(!r||!rules.requiredRubrics.includes(r.rubric)||seen.has(r.rubric)||!ref(r.evidenceRef)||proofs.has(r.evidenceRef)||!ref(r.basisRef)||!["platform_tax","third_party_withholding","not_applicable"].includes(r.nature)||!cash(r.assessedCents)||!cash(r.alreadyInNetCents)||r.alreadyInNetCents>r.assessedCents)return blocked("INVALID_RUBRIC");
  if(r.nature==="not_applicable"&&(r.assessedCents!==0||r.alreadyInNetCents!==0||r.responsibleParty!=="none"))return blocked("INVALID_EXEMPTION");
  if(r.nature==="platform_tax"&&(r.responsibleParty!=="platform"||r.assessedCents===0))return blocked("INVALID_PLATFORM_TAX");
  // Third-party funds/withholding are outside the own-revenue Studio model.
  if(r.nature==="third_party_withholding")return blocked("THIRD_PARTY_WITHHOLDING_REVIEW");
  if(r.alreadyInNetCents>0&&(!ref(r.netEvidenceRef)||proofs.has(r.netEvidenceRef)||r.netDeductionVerified!==true))return blocked("NET_DEDUCTION_UNVERIFIED");
  if(r.alreadyInNetCents>0)proofs.add(r.netEvidenceRef);
  seen.add(r.rubric);proofs.add(r.evidenceRef);
  rows.push({rubric:r.rubric,nature:r.nature,assessedCents:r.assessedCents,alreadyInNetCents:r.alreadyInNetCents,additionalTaxCents:r.assessedCents-r.alreadyInNetCents,evidenceRef:r.evidenceRef});
 }
 const sum=k=>rows.reduce((s,r)=>s+r[k],0);
 if(sum("alreadyInNetCents")>origin.grossCents-origin.netCents)return blocked("NET_DEDUCTION_EXCEEDS_PROOF");
 if(sum("additionalTaxCents")>1000000000)return blocked("TAX_LIMIT");
 if(!Array.isArray(documents)||documents.length>100)return blocked("DOCUMENTS_UNVERIFIED");
 const byRubric=new Map(rows.map(r=>[r.rubric,r])),paid=new Map();
 for(const d of documents){
  const r=byRubric.get(d?.rubric);
  if(!r||d.originId!==origin.originId||d.policyVersion!==rules.version||d.verified!==true||d.kind!=="remittance"||!ref(d.documentRef)||proofs.has(d.documentRef)||!cash(d.cents)||d.cents===0||!time(d.paidAt)||d.paidAt<origin.realizedAt||d.paidAt>at)return blocked("REMITTANCE_REVIEW");
  proofs.add(d.documentRef);
  paid.set(d.rubric,(paid.get(d.rubric)??0)+d.cents);
  if(paid.get(d.rubric)>r.additionalTaxCents)return blocked("REMITTANCE_EXCEEDS_OBLIGATION");
 }
 const detail=rows.sort((a,b)=>a.rubric<b.rubric?-1:a.rubric>b.rubric?1:0).map(r=>({...r,remittedSeparatelyCents:paid.get(r.rubric)??0,outstandingAdditionalCents:r.additionalTaxCents-(paid.get(r.rubric)??0)}));
 const tax=detail.reduce((s,r)=>s+r.additionalTaxCents,0);
 // Remittance reduces outstanding obligation, never deducts recognized expense again.
 return {state:"classified_simulation",originId:origin.originId,policyVersion:rules.version,currency:"BRL",rows:detail,totals:{assessedCents:sum("assessedCents"),alreadyInNetCents:sum("alreadyInNetCents"),additionalTaxCents:tax,remittedSeparatelyCents:detail.reduce((s,r)=>s+r.remittedSeparatelyCents,0),outstandingAdditionalCents:detail.reduce((s,r)=>s+r.outstandingAdditionalCents,0)},dailyDeductionCandidate:{kind:"tax",cents:tax,evidenceRef:classification.evidenceRef,verified:true,alreadyInNet:false,classification:"classified",policyVersion:rules.version},...flags};
}

function projectFiscalStatement({origin,assessment,actor}={}){
 const denied={state:"not_available"};
 if(!actor||actor.authenticated!==true||actor.confirmed!==true||actor.anonymous!==false||!origin||!assessment||assessment.state!=="classified_simulation"||assessment.originId!==origin.originId)return denied;
 // Finance role is a trusted adapter fact, not a browser argument.
 if(actor.role!=="finance"||actor.financeAuthorized!==true)return denied;
 return {state:"simulation_only",currency:"BRL",originId:origin.originId,grossCents:origin.grossCents,netCents:origin.netCents,policyVersion:assessment.policyVersion,tax:JSON.parse(JSON.stringify(assessment.totals)),rubrics:assessment.rows.map(r=>({rubric:r.rubric,nature:r.nature,assessedCents:r.assessedCents,alreadyInNetCents:r.alreadyInNetCents,additionalTaxCents:r.additionalTaxCents,remittedSeparatelyCents:r.remittedSeparatelyCents,outstandingAdditionalCents:r.outstandingAdditionalCents})),distributionAuthorized:false};
}

function runFiscalSelfTests(){
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const origin={mode:"simulation",source:"studio_premium_bundle",state:"realization_candidate",currency:"BRL",fundsOwner:"platform",verified:true,originId:"origin1",paymentId:"pay1",settlementId:"set1",grossCents:10000,netCents:9700,realizedAt:2000};
 const rules={mode:"simulation",version:"tax-study-v1",reviewRef:"review1",reviewed:true,validFrom:1000,validUntil:10000,requiredRubrics:["synthetic_a","synthetic_b","synthetic_c"]};
 const classification={originId:"origin1",paymentId:"pay1",settlementId:"set1",policyVersion:rules.version,verified:true,evidenceRef:"class1",rows:[{rubric:"synthetic_a",nature:"platform_tax",responsibleParty:"platform",assessedCents:500,alreadyInNetCents:100,evidenceRef:"a1",basisRef:"basis1",netEvidenceRef:"net1",netDeductionVerified:true},{rubric:"synthetic_b",nature:"platform_tax",responsibleParty:"platform",assessedCents:200,alreadyInNetCents:0,evidenceRef:"b1",basisRef:"basis2"},{rubric:"synthetic_c",nature:"not_applicable",responsibleParty:"none",assessedCents:0,alreadyInNetCents:0,evidenceRef:"c1",basisRef:"basis3"}]};
 const payment={originId:"origin1",policyVersion:rules.version,rubric:"synthetic_a",verified:true,kind:"remittance",documentRef:"doc1",cents:250,paidAt:3000};
 const run=(over={})=>assessFiscalEvidence({origin,rules,classification,documents:[payment],at:4000,...over});
 const mutate=(index,patch)=>({...classification,rows:classification.rows.map((x,i)=>i===index?{...x,...patch}:x)});
 const r=run();
 check("classified",r.state==="classified_simulation");
 check("tax assessed",r.totals.assessedCents===700);
 check("deduction already in NET excluded",r.totals.additionalTaxCents===600);
 check("remittance lowers outstanding only",r.totals.outstandingAdditionalCents===350&&r.dailyDeductionCandidate.cents===600);
 check("no remittance does not change tax expense",run({documents:[]}).dailyDeductionCandidate.cents===600);
 check("all gates closed",!r.postingAuthorized&&!r.withholdingAuthorized&&!r.remittanceAuthorized&&!r.distributionAuthorized);
 check("origin missing",run({origin:null}).state==="review");
 check("third party funds",run({origin:{...origin,fundsOwner:"third_party"}}).state==="review");
 check("pending realization",run({origin:{...origin,state:"pending"}}).state==="review");
 check("production blocked",run({rules:{...rules,mode:"production"}}).state==="review");
 check("unreviewed policy blocked",run({rules:{...rules,reviewed:false}}).state==="review");
 check("expired fiscal rule blocked",run({rules:{...rules,validUntil:2000}}).state==="review");
 check("future fiscal rule blocked",run({rules:{...rules,validFrom:2001}}).state==="review");
 check("classification missing",run({classification:null}).state==="review");
 check("stale policy version",run({classification:{...classification,policyVersion:"old"}}).state==="review");
 check("wrong origin",run({classification:{...classification,originId:"other"}}).state==="review");
 check("missing rubric",run({classification:{...classification,rows:classification.rows.slice(0,2)}}).state==="review");
 check("duplicate rubric",run({classification:mutate(1,{rubric:"synthetic_a"})}).state==="review");
 check("duplicate evidence",run({classification:mutate(1,{evidenceRef:"a1"})}).state==="review");
 check("unverified tax in NET",run({classification:mutate(0,{netDeductionVerified:false})}).state==="review");
 check("NET evidence limit",run({classification:mutate(0,{alreadyInNetCents:301})}).state==="review");
 check("invalid exemption",run({classification:mutate(2,{assessedCents:1})}).state==="review");
 check("third party withholding needs separate policy",run({classification:mutate(1,{nature:"third_party_withholding"})}).state==="review");
 check("duplicate remittance",run({documents:[payment,payment]}).state==="review");
 check("remittance exceeds obligation",run({documents:[{...payment,cents:401}]}).state==="review");
 check("future remittance",run({documents:[{...payment,paidAt:4001}]}).state==="review");
 check("wrong remittance origin",run({documents:[{...payment,originId:"other"}]}).state==="review");
 const actor={authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true};
 const project=a=>projectFiscalStatement({origin,assessment:r,actor:a});
 check("finance view",project(actor).state==="simulation_only");
 check("no raw evidence leak",!JSON.stringify(project(actor)).includes("class1")&&!JSON.stringify(project(actor)).includes("a1"));
 check("customer denied internal fiscal detail",project({...actor,role:"customer"}).state==="not_available");
 check("unverified finance role denied",project({...actor,financeAuthorized:false}).state==="not_available");
 check("anonymous denied",project({...actor,anonymous:true}).state==="not_available");
 check("wrong origin assessment denied",projectFiscalStatement({origin,assessment:{...r,originId:"other"},actor}).state==="not_available");
 let cases=0;
 for(let already=0;already<=300;already+=25)for(let remitted=0;remitted<=200;remitted+=20){
   const a=run({classification:mutate(0,{alreadyInNetCents:already}),documents:remitted?[{...payment,cents:remitted}]:[]});
   if(a.state!=="classified_simulation"||a.totals.additionalTaxCents!==700-already||a.totals.outstandingAdditionalCents!==700-already-remitted||a.dailyDeductionCandidate.cents!==700-already)throw Error("fiscal conservation");
   cases++;
 }
 check("fiscal conservation grid",cases===143);
 return {passed:tests.length,tests,gridCases:cases,example:r.totals,scope:"synthetic rubric amounts, no actual tax determination or database authorization"};
}

export {assessFiscalEvidence,projectFiscalStatement,runFiscalSelfTests};
