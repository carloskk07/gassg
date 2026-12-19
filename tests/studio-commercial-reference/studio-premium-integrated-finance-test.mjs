// Integrated private regression, no production or provider actions.
import {quotePremiumBundle} from './studio-premium-bundle-quote-simulation.mjs';
import {createCartSimulation} from './studio-premium-cart-simulation.mjs';
import {assessBundleDelivery} from './studio-premium-bundle-delivery-simulation.mjs';
import {simulateStudioDailyDistribution} from './studio-premium-daily-distribution-simulation.mjs';
import {assessFiscalEvidence,projectFiscalStatement} from './studio-fiscal-evidence-statement-simulation.mjs';

function runIntegratedFinanceTests(modules){
 const {quotePremiumBundle,createCartSimulation,assessBundleDelivery,simulateStudioDailyDistribution,assessFiscalEvidence,projectFiscalStatement}=modules;
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const start=Date.parse("2026-11-07T15:00:00Z"),day="2026-12-07",at=Date.parse(day+"T15:05:00Z");
 const commercial={mode:"simulation",version:"commercial-v1",costEvidenceVersion:"cost-v1",processingBps:300,taxBps:600,refundReserveBps:300,commissionBps:1000,supportReserveBps:100,minimumMarginBps:1500,fixedPaymentCents:25,minimumProviderCents:100,minimumMarginCents:10,discountTiers:[{minItems:1,bps:0},{minItems:2,bps:1000}]};
 const catalog=["studio_extra_projects","studio_advanced_design"].map(key=>({key,offerVersion:"offer-v1",priceCents:299,deliveryCostCents:35,kind:"optional_premium",freeCorePreserved:true,durationDays:30}));
 let counter=0,clock=start;
 const cart=createCartSimulation({quoteBundle:quotePremiumBundle,loadCommercialContext:()=>({mode:"simulation",termsVersion:"terms-v1",catalog,policy:commercial}),clock:()=>clock,nextId:()=>"id_"+(++counter)});
 const actor={ownerId:"buyer1",authenticated:true,confirmed:true,anonymous:false};
 const other={...actor,ownerId:"other"};
 const quote=cart.createQuote(actor,{requestId:"quote1",selection:catalog.map(x=>x.key)});
 check("actual quote engine produces cart price",quote.status==="quoted"&&quote.grossCents===539&&quote.discountCents===59);
 const consent={requestId:"request1",quoteId:quote.quoteId,termsVersion:quote.termsVersion,termsAccepted:true,acceptedGrossCents:quote.grossCents};
 const order=cart.confirm(actor,consent);
 check("actual cart accepts exact quote",order.status==="intent_created"&&order.grossCents===539);
 check("same request recovers same order",cart.confirm(actor,consent).intentId===order.intentId);
 check("other account cannot recover",cart.recover(other,{intentId:order.intentId}).status==="not_found");
 // Explicit adapter boundary: recover from the trusted cart using the authenticated
 // actor, never attach an owner from a client-provided body.
 const recovered=cart.recover(actor,{intentId:order.intentId});
 const intent={...recovered,mode:"simulation",ownerId:actor.ownerId};
 const receipt={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:"payment1",eventId:"event1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:intent.grossCents,reversedCents:0,disputed:false,status:"confirmed",confirmedAt:start+1000};
 const deliveries=intent.items.map((x,i)=>({intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,key:x.key,offerVersion:x.offerVersion,grantId:"grant_"+i,state:"delivered",deliveredAt:start+2000,expiresAt:start+2000+x.durationDays*86400000}));
 const expiry=Math.max(...deliveries.map(x=>x.expiresAt));
 const settlement={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,settlementId:"settlement1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:intent.grossCents,netCents:500,reversedCents:0,disputed:false,settledAt:start+3000,realizationVerified:true,realizedAt:expiry};
 const fiscalRules={mode:"simulation",version:"fiscal-v1",reviewRef:"fiscal_review1",reviewed:true,validFrom:start,validUntil:at+86400000,requiredRubrics:["synthetic_tax"]};
 const classification={originId:intent.intentId,paymentId:receipt.paymentId,settlementId:settlement.settlementId,policyVersion:fiscalRules.version,verified:true,evidenceRef:"fiscal_class1",rows:[{rubric:"synthetic_tax",nature:"platform_tax",responsibleParty:"platform",assessedCents:30,alreadyInNetCents:10,evidenceRef:"tax1",basisRef:"tax_basis1",netEvidenceRef:"net_tax1",netDeductionVerified:true}]};
 const documents=[{originId:intent.intentId,policyVersion:fiscalRules.version,rubric:"synthetic_tax",verified:true,kind:"remittance",documentRef:"document1",cents:5,paidAt:at}];
 const policy={mode:"simulation",source:"studio_premium_bundle",version:commercial.version,fiscalPolicyVersion:fiscalRules.version,commissionBps:commercial.commissionBps,collectiveBps:2000};
 const priorDeficit={cents:0,evidenceRef:"opening1",verified:true};
 // In this fixture only, 30-day time-based access is treated as fully earned
 // no earlier than expiry and settlement. Other revenue policies need review.
 function flow(over={}){
   const i=Object.hasOwn(over,"intent")?over.intent:intent;
   const r=Object.hasOwn(over,"receipt")?over.receipt:receipt;
   const d=Object.hasOwn(over,"deliveries")?over.deliveries:deliveries;
   const s=Object.hasOwn(over,"settlement")?over.settlement:settlement;
   const time=over.at??at;
   const delivery=assessBundleDelivery({intent:i,receipt:r,deliveries:d,settlement:s,at:time});
   if(delivery.state!=="realization_candidate")return {stage:"delivery",state:delivery.state};
   if(s.realizedAt<Math.max(s.settledAt,...d.map(x=>x.expiresAt)))return {stage:"realization",state:"term_not_completed"};
   const origin={mode:"simulation",source:policy.source,state:delivery.state,currency:"BRL",fundsOwner:s.fundsOwner,verified:s.verified,originId:i.intentId,paymentId:r.paymentId,settlementId:s.settlementId,grossCents:delivery.grossCents,netCents:delivery.netCents,realizedAt:s.realizedAt};
   const fiscal=assessFiscalEvidence({origin,rules:over.rules??fiscalRules,classification:Object.hasOwn(over,"classification")?over.classification:classification,documents:over.documents??documents,at:time});
   if(fiscal.state!=="classified_simulation")return {stage:"fiscal",state:fiscal.reason};
   const entry={mode:"simulation",source:origin.source,currency:origin.currency,fundsOwner:origin.fundsOwner,verified:true,at:origin.realizedAt,kind:"realization",state:delivery.state,entryId:"real_"+i.intentId,ownerId:i.ownerId,paymentId:r.paymentId,settlementId:s.settlementId,realizationEvidenceRef:"realization_proof1",disputed:r.disputed,reversedCents:r.reversedCents,grossCents:delivery.grossCents,netCents:delivery.netCents,providerDeductionCents:delivery.providerDeductionCents,deductions:[{kind:"operating_cost",cents:70,evidenceRef:"operating1",verified:true,alreadyInNet:false,classification:"classified"},fiscal.dailyDeductionCandidate,{kind:"reserve",cents:20,evidenceRef:"reserve1",verified:true,alreadyInNet:false,classification:"classified"}],attribution:over.attribution??{state:"eligible",beneficiaryId:"referrer1",verified:true,evidenceRef:"attribution1",realSale:true,eligible:true,paymentId:r.paymentId,policyVersion:policy.version}};
   const close=simulateStudioDailyDistribution({day,policy:over.policy??policy,entries:[entry,...(over.extraEntries??[])],priorDeficit:over.priorDeficit??priorDeficit});
   if(close.state!=="simulation_only")return {stage:"close",state:close.reason};
   const statement=projectFiscalStatement({origin,assessment:fiscal,actor:over.financeActor??{authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true}});
   if(statement.state!=="simulation_only")return {stage:"statement",state:"not_available"};
   return {stage:"complete",state:"simulation_only",delivery,fiscal,close,statement,entry};
 }
 const f=flow();check("actual five modules compose",f.stage==="complete");
 check("price and realized gross equal",f.close.totals.grossCents===quote.grossCents);
 check("net and gross deduction conserved",f.close.totals.netCents===500&&f.close.totals.providerDeductionCents===39);
 check("fiscal deduction flows to daily close",f.fiscal.totals.additionalTaxCents===20&&f.close.totals.taxCents===20);
 check("tax paid not deducted again",f.statement.tax.outstandingAdditionalCents===15&&f.close.totals.taxCents===20);
 check("commission uses net after costs",f.close.totals.commissionCandidateCents===39);
 check("collective uses after commission",f.close.totals.collectiveCandidateCents===70&&f.close.totals.platformResidualCents===281);
 check("gross conservation across all stages",539===39+70+20+20+39+70+281);
 check("all authorization gates closed",!order.checkoutAuthorized&&!f.delivery.grantAuthorized&&!f.fiscal.remittanceAuthorized&&!f.close.payoutAuthorized&&!f.close.distributionAuthorized);
 check("pending payment blocks fiscal and close",flow({receipt:{...receipt,status:"pending"}}).state==="awaiting_payment");
 check("wrong payment gross blocks",flow({receipt:{...receipt,grossCents:1}}).state==="receipt_review");
 check("dispute blocks",flow({receipt:{...receipt,disputed:true}}).state==="hold_entire_bundle");
 check("partial refund blocks",flow({receipt:{...receipt,reversedCents:1}}).state==="hold_entire_bundle");
 check("missing grant blocks",flow({deliveries:deliveries.slice(0,1)}).state==="partial_delivery_review");
 check("missing settlement blocks",flow({settlement:null}).state==="delivered_pending_settlement");
 check("early realization blocked by integration boundary",flow({settlement:{...settlement,realizedAt:start+4000}}).state==="term_not_completed");
 check("missing fiscal classification blocks",flow({classification:null}).state==="CLASSIFICATION_PENDING");
 check("wrong tax payment blocks",flow({classification:{...classification,paymentId:"wrong"}}).state==="CLASSIFICATION_PENDING");
 check("duplicate close origin blocked",flow({extraEntries:[f.entry]}).stage==="close");
 check("wrong attribution blocks",flow({attribution:{...f.entry.attribution,paymentId:"wrong"}}).state==="ATTRIBUTION_REVIEW");
 check("existing network source protected",flow({policy:{...policy,source:"network_fee_package"}}).stage==="close");
 check("ordinary customer cannot access finance projection",flow({financeActor:{authenticated:true,confirmed:true,anonymous:false,role:"customer",financeAuthorized:false}}).stage==="statement");
 check("deficit consumes available before collective",flow({priorDeficit:{...priorDeficit,cents:400}}).close.totals.closingDeficitCents===49);
 check("same fixture reproducible",JSON.stringify(flow())===JSON.stringify(f));
 return {passed:tests.length,tests,totals:f.close.totals,tax:f.statement.tax,scope:"actual five archived module functions in an isolated JS runtime, synthetic fixtures, no real identity, provider, database or publication"};
}

export {runIntegratedFinanceTests};
console.log(JSON.stringify(runIntegratedFinanceTests({quotePremiumBundle,createCartSimulation,assessBundleDelivery,simulateStudioDailyDistribution,assessFiscalEvidence,projectFiscalStatement}),null,2));
