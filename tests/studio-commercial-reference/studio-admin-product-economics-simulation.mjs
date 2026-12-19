// Private product economic diagnostic; simulation only.
import {allocateCents,assessBundleDelivery} from './studio-premium-bundle-delivery-simulation.mjs';
import {simulateStudioDailyDistribution} from './studio-premium-daily-distribution-simulation.mjs';

function projectProductEconomics({actor,close,bundles,allocationPolicy,allocateCents}={}){
 const flags={productionAuthorized:false,postingAuthorized:false,payoutAuthorized:false,priceChangeAuthorized:false};
 if(actor?.authenticated!==true||actor.confirmed!==true||actor.anonymous!==false||actor.role!=="finance"||actor.financeAuthorized!==true)return {state:"not_available"};
 const review=reason=>({state:"review",reason,products:null,...flags});
 const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
 const key=x=>typeof x==="string"&&/^[a-z][a-z0-9_]{1,79}$/.test(x);
 const cash=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000;
 if(allocationPolicy?.mode!=="simulation"||allocationPolicy.method!=="proportional_gross"||!ref(allocationPolicy.version)||typeof allocateCents!=="function")return review("ALLOCATION_POLICY_UNVERIFIED");
 if(close?.state!=="simulation_only"||close.distributionAuthorized!==false||close.postingAuthorized!==false||close.payoutAuthorized!==false||!Array.isArray(close.rows)||close.rows.length>1000||!close.totals)return review("CLOSE_UNAVAILABLE");
 if(!Array.isArray(bundles)||bundles.length>1000)return review("BUNDLE_INVENTORY_UNVERIFIED");
 const realized=close.rows.filter(r=>r?.kind==="realization"), reversals=close.rows.filter(r=>r?.kind==="reversal");
 if(realized.length+reversals.length!==close.rows.length||bundles.length!==realized.length)return review("INCOMPLETE_INVENTORY");
 const byPayment=new Map(),seenSettlements=new Set(),seenIntents=new Set(),seenEntries=new Set(),products=new Map();
 for(const b of bundles){
  if(b?.verified!==true||b.mode!=="simulation"||!ref(b.paymentId)||!ref(b.settlementId)||!ref(b.intentId)||byPayment.has(b.paymentId)||seenSettlements.has(b.settlementId)||seenIntents.has(b.intentId)||b.delivery?.state!=="realization_candidate"||b.delivery.postingAuthorized!==false||b.delivery.grantAuthorized!==false||b.delivery.originRef!==JSON.stringify([b.intentId,b.paymentId,b.settlementId]))return review("BUNDLE_LINK_INVALID");
  byPayment.set(b.paymentId,b);seenSettlements.add(b.settlementId);seenIntents.add(b.intentId);
 }
 const shared=["operatingCostCents","taxCents","reserveCents","commissionCents"];
 const measures=["grossCents","netCents","providerDeductionCents",...shared,"residualCents"];
 for(const r of realized){
  const b=byPayment.get(r.paymentId),d=b?.delivery;
  if(!b||!ref(r.entryId)||seenEntries.has(r.entryId)||b.settlementId!==r.settlementId||!["grossCents","netCents","providerDeductionCents",...shared].every(k=>cash(r[k]))||r.grossCents===0||r.grossCents!==r.netCents+r.providerDeductionCents||r.residualCents!==r.netCents-shared.reduce((s,k)=>s+r[k],0))return review("CLOSE_LINK_INVALID");
  seenEntries.add(r.entryId);byPayment.delete(r.paymentId);
  if(d.grossCents!==r.grossCents||d.netCents!==r.netCents||d.providerDeductionCents!==r.providerDeductionCents||!Array.isArray(d.lines)||d.lines.length<1||d.lines.length>10)return review("DELIVERY_TOTAL_MISMATCH");
  const seen=new Set();
  for(const l of d.lines){
   if(!key(l?.key)||seen.has(l.key)||!ref(l.offerVersion)||!["grossCents","netCents","discountCents","providerDeductionCents"].every(k=>cash(l[k]))||l.grossCents===0||l.grossCents!==l.netCents+l.providerDeductionCents)return review("PRODUCT_LINE_INVALID");
   seen.add(l.key);
  }
  if(!["grossCents","netCents","providerDeductionCents"].every(k=>d.lines.reduce((s,l)=>s+l[k],0)===r[k]))return review("PRODUCT_TOTAL_MISMATCH");
  const weights=d.lines.map(l=>({key:l.key,weight:l.grossCents}));
  const allocations={};
  try{for(const k of shared){const a=allocateCents(r[k],weights);if(a.length!==weights.length||a.reduce((s,x)=>s+x.cents,0)!==r[k]||new Set(a.map(x=>x.key)).size!==weights.length||a.some(x=>!seen.has(x.key)||!cash(x.cents)))return review("ALLOCATION_INVALID");allocations[k]=new Map(a.map(x=>[x.key,x.cents]));}}catch{return review("ALLOCATION_INVALID");}
  for(const l of d.lines){
   const p=products.get(l.key)??{key:l.key,realizedBundles:0,discountCents:0,offerVersions:[],...Object.fromEntries(measures.map(k=>[k,0]))};
   p.realizedBundles++;p.discountCents+=l.discountCents;
   if(!p.offerVersions.includes(l.offerVersion))p.offerVersions.push(l.offerVersion);
   for(const k of measures.slice(0,3))p[k]+=l[k];
   let deductions=0;
   for(const k of shared){const c=allocations[k].get(l.key);p[k]+=c;deductions+=c;}
   p.residualCents+=l.netCents-deductions;products.set(l.key,p);
  }
 }
 if(byPayment.size)return review("INCOMPLETE_INVENTORY");
 const result=[...products.values()].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0).map(p=>({...p,offerVersions:p.offerVersions.sort(),contributionBps:Number(BigInt(p.residualCents)*10000n/BigInt(p.grossCents)),costAttribution:"estimated_proportional",conversionRate:null}));
 const t=close.totals;
 const map={commissionCents:"commissionCandidateCents",residualCents:"realizedResidualCents"};
 if(measures.some(k=>result.reduce((s,p)=>s+p[k],0)!==t[map[k]??k]))return review("CLOSE_TOTAL_MISMATCH");
 let refund=0;
 for(const r of reversals){if(!ref(r.entryId)||seenEntries.has(r.entryId)||!ref(r.originalOriginRef)||!cash(r.netDebitCents)||r.netDebitCents===0)return review("REVERSAL_INVALID");seenEntries.add(r.entryId);refund+=r.netDebitCents;}
 if(refund!==t.netDebitCents||!Number.isSafeInteger(t.openingDeficitCents)||t.openingDeficitCents<0||!Number.isSafeInteger(t.collectiveCandidateCents)||t.collectiveCandidateCents<0||t.residualAfterDeficitCents!==t.realizedResidualCents-refund-t.openingDeficitCents||t.availableCents!==Math.max(0,t.residualAfterDeficitCents)||t.closingDeficitCents!==Math.max(0,-t.residualAfterDeficitCents)||t.collectiveCandidateCents>Math.floor(t.availableCents/2)||t.platformResidualCents!==t.availableCents-t.collectiveCandidateCents)return review("CLOSE_TOTAL_MISMATCH");
 return {state:"simulation_only",day:close.day,currency:"BRL",allocationPolicyVersion:allocationPolicy.version,products:result,unallocated:{netReversalsCents:refund,openingDeficitCents:t.openingDeficitCents,collectiveCandidateCents:t.collectiveCandidateCents},portfolioResidualBeforeAdjustmentsCents:t.realizedResidualCents,portfolioAvailableCents:t.availableCents,portfolioPlatformResidualCents:t.platformResidualCents,productProfitabilityVerified:false,conversionMeasured:false,...flags};
}

function runProductTests({allocateCents,assessBundleDelivery,simulateStudioDailyDistribution}){
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const day="2026-12-07",at=Date.parse(day+"T15:00:00Z"),start=at-31*86400000;
 const actor={authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true};
 const allocationPolicy={mode:"simulation",method:"proportional_gross",version:"study-v1"};
 const intent={mode:"simulation",state:"intent_only",intentId:"intent1",ownerId:"buyer1",currency:"BRL",policyVersion:"p1",termsVersion:"t1",createdAt:start,grossCents:539,standaloneCents:598,discountCents:59,items:["studio_advanced_design","studio_extra_projects"].map(key=>({key,offerVersion:"v1",priceCents:299,durationDays:30}))};
 const receipt={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:"payment1",eventId:"event1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:539,reversedCents:0,disputed:false,status:"confirmed",confirmedAt:start+1000};
 const deliveries=intent.items.map((x,i)=>({intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,key:x.key,offerVersion:x.offerVersion,grantId:"grant_"+i,state:"delivered",deliveredAt:start+2000,expiresAt:start+2000+x.durationDays*86400000}));
 const settlement={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,settlementId:"settlement1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:539,netCents:500,reversedCents:0,disputed:false,settledAt:start+3000,realizationVerified:true,realizedAt:at};
 const delivery=assessBundleDelivery({intent,receipt,deliveries,settlement,at});
 check("actual delivery model",delivery.state==="realization_candidate");
 const policy={mode:"simulation",source:"studio_premium_bundle",version:"p1",fiscalPolicyVersion:"tax1",commissionBps:1000,collectiveBps:2000};
 const base={mode:"simulation",source:policy.source,currency:"BRL",fundsOwner:"platform",verified:true,at};
 const entry={...base,kind:"realization",state:delivery.state,entryId:"entry1",ownerId:intent.ownerId,paymentId:receipt.paymentId,settlementId:settlement.settlementId,realizationEvidenceRef:"real1",disputed:false,reversedCents:0,grossCents:delivery.grossCents,netCents:delivery.netCents,providerDeductionCents:delivery.providerDeductionCents,deductions:[{kind:"operating_cost",cents:70,evidenceRef:"cost1",verified:true,alreadyInNet:false,classification:"classified"},{kind:"tax",cents:20,evidenceRef:"taxproof1",verified:true,alreadyInNet:false,classification:"classified",policyVersion:"tax1"},{kind:"reserve",cents:20,evidenceRef:"reserve1",verified:true,alreadyInNet:false,classification:"classified"}],attribution:{state:"eligible",beneficiaryId:"referrer1",verified:true,evidenceRef:"attr1",realSale:true,eligible:true,paymentId:receipt.paymentId,policyVersion:"p1"}};
 const priorDeficit={cents:0,evidenceRef:"open1",verified:true};
 const daily=(entries=[entry],opening=priorDeficit)=>simulateStudioDailyDistribution({day,policy,entries,priorDeficit:opening});
 const close=daily();check("actual daily close model",close.state==="simulation_only");
 const bundle={mode:"simulation",verified:true,intentId:intent.intentId,paymentId:receipt.paymentId,settlementId:settlement.settlementId,delivery};
 const run=(over={})=>projectProductEconomics({actor,close,bundles:[bundle],allocationPolicy,allocateCents,...over});
 const r=run();
 check("product view composes actual models",r.state==="simulation_only"&&r.products.length===2);
 check("gross conserved",r.products.reduce((s,p)=>s+p.grossCents,0)===539);
 check("net conserved",r.products.reduce((s,p)=>s+p.netCents,0)===500);
 check("discount conserved",r.products.reduce((s,p)=>s+p.discountCents,0)===59);
 check("commission conserved",r.products.reduce((s,p)=>s+p.commissionCents,0)===39);
 check("residual conserved",r.products.reduce((s,p)=>s+p.residualCents,0)===351);
 check("fund remains portfolio level",r.unallocated.collectiveCandidateCents===70&&r.portfolioPlatformResidualCents===281);
 check("no fictional conversion or proven profit",r.products.every(p=>p.conversionRate===null&&p.costAttribution==="estimated_proportional")&&!r.productProfitabilityVerified);
 check("all gates closed",!r.productionAuthorized&&!r.postingAuthorized&&!r.payoutAuthorized&&!r.priceChangeAuthorized);
 check("customer denied",run({actor:{...actor,role:"customer"}}).state==="not_available");
 check("unverified role denied",run({actor:{...actor,financeAuthorized:false}}).state==="not_available");
 check("missing bundle blocked",run({bundles:[]}).state==="review");
 check("wrong payment link blocked",run({bundles:[{...bundle,paymentId:"wrong"}]}).state==="review");
 check("wrong settlement link blocked",run({bundles:[{...bundle,settlementId:"wrong"}]}).state==="review");
 check("wrong product amount blocked",run({bundles:[{...bundle,delivery:{...delivery,lines:delivery.lines.map((l,i)=>i?l:{...l,grossCents:l.grossCents+1})}}]}).state==="review");
 check("duplicate product blocked",run({bundles:[{...bundle,delivery:{...delivery,lines:[delivery.lines[0],delivery.lines[0]]}}]}).state==="review");
 check("close total mismatch blocked",run({close:{...close,totals:{...close.totals,netCents:501}}}).state==="review");
 check("allocation failure blocked",run({allocateCents:()=>[]}).state==="review");
 check("non simulation policy blocked",run({allocationPolicy:{...allocationPolicy,mode:"production"}}).state==="review");
 const reversal={...base,kind:"reversal",entryId:"refund1",originalOriginRef:"older_origin",debitEvidenceRef:"debit1",netDebitCents:100,debitVerified:true,priorCloseVerified:true,previousBenefitsReconciled:true};
 const withRefund=run({close:daily([entry,reversal],{...priorDeficit,cents:50})});
 check("refund and deficit not arbitrarily attributed",withRefund.unallocated.netReversalsCents===100&&withRefund.unallocated.openingDeficitCents===50&&withRefund.portfolioAvailableCents===201&&withRefund.products.reduce((s,p)=>s+p.residualCents,0)===351);
 check("repeated projection deterministic",JSON.stringify(run())===JSON.stringify(r));
 check("order independent",JSON.stringify(run({bundles:[{...bundle,delivery:{...delivery,lines:[...delivery.lines].reverse()}}]}))===JSON.stringify(r));
 check("no customer identifiers projected",!JSON.stringify(r).includes("buyer1")&&!JSON.stringify(r).includes("referrer1")&&!JSON.stringify(r).includes("payment1"));
 return {passed:tests.length,tests,example:r,scope:"actual delivery and close models, synthetic data; proportional estimated costs, no production access or product conversion telemetry"};
}

export {projectProductEconomics,runProductTests};
console.log(JSON.stringify(runProductTests({allocateCents,assessBundleDelivery,simulateStudioDailyDistribution}),null,2));
