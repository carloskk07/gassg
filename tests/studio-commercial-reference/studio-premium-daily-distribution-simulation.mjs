// Private Studio distribution simulation. Existing TAMÃO Network policies unchanged.
function simulateStudioDailyDistribution({day,policy,entries,priorDeficit}={}){
  // Pure candidate, never a ledger or payout instruction. Trusted fixture inputs only.
  const closed={distributionAuthorized:false,commissionAuthorized:false,payoutAuthorized:false,postingAuthorized:false};
  const block=reason=>({state:"review",reason,...closed});
  const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
  const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=1_000_000_000;
  const rate=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
  const validDay=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
  const localDay=t=>{if(!Number.isSafeInteger(t)||t<0||t>253402214400000)return null;const p=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(t);const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;};
  const floorBps=(c,b)=>Number(BigInt(c)*BigInt(b)/10000n);
  if(!validDay(day)||!policy||policy.mode!=="simulation"||policy.source!=="studio_premium_bundle"||!ref(policy.version)||!ref(policy.fiscalPolicyVersion)||!rate(policy.commissionBps,10000)||!rate(policy.collectiveBps,5000))return block("POLICY_UNDEFINED");
  if(!priorDeficit||!money(priorDeficit.cents)||!ref(priorDeficit.evidenceRef)||priorDeficit.verified!==true)return block("OPENING_DEFICIT_UNVERIFIED");
  if(!Array.isArray(entries)||entries.length>1000)return block("INVALID_ENTRIES");
  const ids=new Set([priorDeficit.evidenceRef]),payments=new Set(),settlements=new Set(),rows=[];
  const claim=x=>{if(!ref(x)||ids.has(x))return false;ids.add(x);return true;};
  for(const e of entries){
    if(!e||e.source!==policy.source||e.mode!=="simulation"||e.currency!=="BRL"||e.fundsOwner!=="platform"||e.verified!==true||localDay(e.at)!==day||!claim(e.entryId))return block("INVALID_ENTRY");
    if(e.kind==="reversal"){
      // Only independently verified NET debits. No inferred refund from gross.
      // Earlier commission/fund reversals require their own approved contract.
      if(!ref(e.originalOriginRef)||!claim(e.debitEvidenceRef)||!money(e.netDebitCents)||e.netDebitCents===0||e.debitVerified!==true||e.priorCloseVerified!==true||e.previousBenefitsReconciled!==true)return block("REVERSAL_REVIEW");
      rows.push({entryId:e.entryId,kind:e.kind,originalOriginRef:e.originalOriginRef,netDebitCents:e.netDebitCents});
      continue;
    }
    if(e.kind!=="realization"||e.state!=="realization_candidate"||e.disputed!==false||e.reversedCents!==0||!ref(e.ownerId)||!ref(e.paymentId)||payments.has(e.paymentId)||!ref(e.settlementId)||settlements.has(e.settlementId)||!claim(e.realizationEvidenceRef)||!money(e.grossCents)||e.grossCents===0||!money(e.netCents)||e.netCents>e.grossCents||!money(e.providerDeductionCents)||e.grossCents-e.netCents!==e.providerDeductionCents)return block("REALIZATION_REVIEW");
    payments.add(e.paymentId);settlements.add(e.settlementId);
    const deductions=e.deductions;
    if(!Array.isArray(deductions)||deductions.length!==3||new Set(deductions.map(x=>x?.kind)).size!==3||!["operating_cost","tax","reserve"].every(k=>deductions.some(x=>x.kind===k)))return block("DEDUCTION_REVIEW");
    const classified={};
    for(const d of deductions){
      if(!money(d.cents)||!claim(d.evidenceRef)||d.verified!==true||d.alreadyInNet!==false||d.classification!=="classified")return block("DEDUCTION_REVIEW");
      if(d.kind==="tax"&&d.policyVersion!==policy.fiscalPolicyVersion)return block("TAX_REVIEW");
      classified[d.kind]=d.cents;
    }
    const base=e.netCents-classified.operating_cost-classified.tax-classified.reserve;
    const a=e.attribution;
    if(!a||a.verified!==true||!claim(a.evidenceRef)||!["none","eligible"].includes(a.state))return block("ATTRIBUTION_REVIEW");
    if(a.state==="none"&&a.beneficiaryId!==null)return block("ATTRIBUTION_REVIEW");
    if(a.state==="eligible"&&(!ref(a.beneficiaryId)||a.beneficiaryId===e.ownerId||a.realSale!==true||a.eligible!==true||a.paymentId!==e.paymentId||a.policyVersion!==policy.version))return block("ATTRIBUTION_REVIEW");
    // Proposed base: positive NET after explicit costs, tax and reserves.
    const commissionCents=a.state==="eligible"?floorBps(Math.max(0,base),policy.commissionBps):0;
    rows.push({entryId:e.entryId,kind:e.kind,paymentId:e.paymentId,settlementId:e.settlementId,grossCents:e.grossCents,netCents:e.netCents,providerDeductionCents:e.providerDeductionCents,operatingCostCents:classified.operating_cost,taxCents:classified.tax,reserveCents:classified.reserve,beneficiaryId:a.beneficiaryId,commissionCents,residualCents:base-commissionCents});
  }
  rows.sort((a,b)=>a.entryId<b.entryId?-1:a.entryId>b.entryId?1:0);
  const sum=k=>rows.reduce((s,r)=>s+(r[k]??0),0);
  const realizedResidualCents=sum("residualCents"),netDebitCents=sum("netDebitCents");
  const residualAfterDeficitCents=realizedResidualCents-netDebitCents-priorDeficit.cents;
  const availableCents=Math.max(0,residualAfterDeficitCents),closingDeficitCents=Math.max(0,-residualAfterDeficitCents);
  const collectiveCandidateCents=floorBps(availableCents,policy.collectiveBps);
  const byBeneficiary=new Map();
  for(const r of rows)if(r.commissionCents>0)byBeneficiary.set(r.beneficiaryId,(byBeneficiary.get(r.beneficiaryId)??0)+r.commissionCents);
  return {state:"simulation_only",day,timezone:"America/Sao_Paulo",policyVersion:policy.version,rows,totals:{grossCents:sum("grossCents"),netCents:sum("netCents"),providerDeductionCents:sum("providerDeductionCents"),operatingCostCents:sum("operatingCostCents"),taxCents:sum("taxCents"),reserveCents:sum("reserveCents"),commissionCandidateCents:sum("commissionCents"),realizedResidualCents,netDebitCents,openingDeficitCents:priorDeficit.cents,residualAfterDeficitCents,availableCents,closingDeficitCents,collectiveCandidateCents,platformResidualCents:availableCents-collectiveCandidateCents},commissionCandidates:[...byBeneficiary].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([beneficiaryId,cents])=>({beneficiaryId,cents})),...closed};
}

function runDistributionSelfTests(){
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const day="2026-12-07",policy={mode:"simulation",source:"studio_premium_bundle",version:"synthetic-p1",fiscalPolicyVersion:"synthetic-tax1",commissionBps:1000,collectiveBps:2000};
 const priorDeficit={cents:0,evidenceRef:"opening_1",verified:true};
 const at=Date.parse(day+"T15:00:00Z");
 const base={mode:"simulation",source:policy.source,currency:"BRL",fundsOwner:"platform",verified:true,at};
 const entry=(id,beneficiary="referrer")=>({...base,kind:"realization",state:"realization_candidate",entryId:"entry_"+id,ownerId:"buyer_"+id,paymentId:"pay_"+id,settlementId:"settlement_"+id,realizationEvidenceRef:"real_"+id,disputed:false,reversedCents:0,grossCents:1000,netCents:950,providerDeductionCents:50,deductions:[{kind:"operating_cost",cents:100,evidenceRef:"cost_"+id,verified:true,alreadyInNet:false,classification:"classified"},{kind:"tax",cents:50,evidenceRef:"tax_"+id,verified:true,alreadyInNet:false,classification:"classified",policyVersion:policy.fiscalPolicyVersion},{kind:"reserve",cents:30,evidenceRef:"reserve_"+id,verified:true,alreadyInNet:false,classification:"classified"}],attribution:{state:beneficiary===null?"none":"eligible",beneficiaryId:beneficiary,verified:true,evidenceRef:"attr_"+id,realSale:true,eligible:true,paymentId:"pay_"+id,policyVersion:policy.version}});
 const refund={...base,kind:"reversal",entryId:"refund_1",originalOriginRef:"older_origin",debitEvidenceRef:"debit_1",netDebitCents:400,debitVerified:true,priorCloseVerified:true,previousBenefitsReconciled:true};
 const a=entry("a"),b=entry("b",null);
 const run=(entries=[a,b],over={})=>simulateStudioDailyDistribution({day,policy,entries,priorDeficit,...over});
 const r=run();
 check("two sales exact net",r.totals.netCents===1900&&r.totals.providerDeductionCents===100);
 check("commission only on attributed sale",r.totals.commissionCandidateCents===77&&r.commissionCandidates.length===1);
 check("deduct expense tax reserve once",r.totals.realizedResidualCents===1463);
 check("collective uses post-commission residual",r.totals.collectiveCandidateCents===292&&r.totals.platformResidualCents===1171);
 check("no authorization",!r.distributionAuthorized&&!r.commissionAuthorized&&!r.payoutAuthorized&&!r.postingAuthorized);
 check("deterministic replay",JSON.stringify(run([b,a]))===JSON.stringify(r));
 check("same beneficiary aggregates",run([a,entry("c")]).commissionCandidates[0].cents===154);
 check("no referral explicit",run([b]).totals.commissionCandidateCents===0);
 check("unknown attribution blocked",run([{...a,attribution:null}]).state==="review");
 check("self referral blocked",run([{...a,attribution:{...a.attribution,beneficiaryId:a.ownerId}}]).state==="review");
 check("no recruitment rewards",run([{...a,attribution:{...a.attribution,realSale:false}}]).state==="review");
 check("wrong attribution payment",run([{...a,attribution:{...a.attribution,paymentId:"wrong"}}]).state==="review");
 check("duplicate entry blocked",run([a,a]).state==="review");
 check("duplicate payment under different entry blocked",run([a,{...b,paymentId:a.paymentId}]).state==="review");
 check("duplicate settlement blocked",run([a,{...b,settlementId:a.settlementId}]).state==="review");
 check("duplicate cost proof blocked",run([{...a,deductions:a.deductions.map(x=>({...x,evidenceRef:"same"}))}]).state==="review");
 check("fee already included in net not rededucted",run([{...a,deductions:a.deductions.map((x,i)=>i?x:{...x,alreadyInNet:true})}]).state==="review");
 check("missing tax classification blocked",run([{...a,deductions:a.deductions.filter(x=>x.kind!=="tax")}]).state==="review");
 check("outdated fiscal policy blocked",run([{...a,deductions:a.deductions.map(x=>x.kind==="tax"?{...x,policyVersion:"old"}:x)}]).state==="review");
 check("pending settlement excluded",run([{...a,state:"delivered_pending_settlement"}]).state==="review");
 check("third party funds excluded",run([{...a,fundsOwner:"third_party"}]).state==="review");
 check("disputed payment excluded",run([{...a,disputed:true}]).state==="review");
 check("partial refund needs review",run([{...a,reversedCents:1}]).state==="review");
 check("gross net mismatch blocked",run([{...a,providerDeductionCents:1}]).state==="review");
 check("existing network sources untouched",run([{...a,source:"network_fee_package"}]).state==="review");
 check("collective strategic cap",run([a],{policy:{...policy,collectiveBps:5001}}).state==="review");
 check("production forbidden",run([a],{policy:{...policy,mode:"production"}}).state==="review");
 check("opening deficit evidence required",run([a],{priorDeficit:{...priorDeficit,verified:false}}).state==="review");
 check("refund reduces same-day available result",run([a,b,refund]).totals.availableCents===1063);
 check("refund unverified excluded",run([a,{...refund,debitVerified:false}]).state==="review");
 check("refund benefit reconciliation required",run([a,{...refund,previousBenefitsReconciled:false}]).state==="review");
 check("duplicate debit evidence blocked",run([refund,{...refund,entryId:"refund_2"}]).state==="review");
 check("negative day carries forward",run([refund]).totals.closingDeficitCents===400&&run([refund]).totals.collectiveCandidateCents===0);
 check("opening deficit reduces distribution base",run([a],{priorDeficit:{...priorDeficit,cents:600}}).totals.availableCents===93);
 check("opening deficit exceeds residual",run([a],{priorDeficit:{...priorDeficit,cents:900}}).totals.closingDeficitCents===207);
 check("local midnight previous day rejected",run([{...a,at:Date.parse(day+"T02:59:59Z")}]).state==="review");
 check("local midnight included",run([{...a,at:Date.parse(day+"T03:00:00Z")}]).state==="simulation_only");
 check("invalid calendar day",run([],{day:"2026-02-30"}).state==="review");
 check("empty day zero",run([]).totals.availableCents===0);
 let cases=0;
 for(let deficit=0;deficit<=1000;deficit+=25)for(let bps=0;bps<=5000;bps+=500){
  const v=run([a,b,refund],{priorDeficit:{...priorDeficit,cents:deficit},policy:{...policy,collectiveBps:bps}});
  const z=v.totals;
  if(v.state!=="simulation_only"||z.availableCents-z.closingDeficitCents!==1463-400-deficit||z.collectiveCandidateCents+z.platformResidualCents!==z.availableCents||z.collectiveCandidateCents!==Math.floor(z.availableCents*bps/10000))throw Error("daily conservation");
  cases++;
 }
 check("daily allocation conservation",cases===451);
 return {passed:tests.length,tests,allocationCases:cases,example:r.totals,scope:"synthetic in-memory model, no durable deduplication or authorized distributions"};
}

export {simulateStudioDailyDistribution,runDistributionSelfTests};
