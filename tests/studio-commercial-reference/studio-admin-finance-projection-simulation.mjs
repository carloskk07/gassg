// Private read-only Admin finance projection. No endpoint or production change.
function projectAdminFinance({actor,day,close,coverage,operations}={}){
 const denied={state:"not_available"};
 const flags={productionAuthorized:false,postingAuthorized:false,payoutAuthorized:false,distributionAuthorized:false};
 if(actor?.authenticated!==true||actor.confirmed!==true||actor.anonymous!==false||actor.role!=="finance"||actor.financeAuthorized!==true)return denied;
 const review=reason=>({state:"review",reason,day,...flags,totals:null});
 const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
 const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12;
 const signed=x=>Number.isSafeInteger(x)&&Math.abs(x)<=1e12;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 if(!date(day))return review("INVALID_DAY");
 if(!coverage||coverage.mode!=="simulation"||coverage.day!==day||coverage.source!=="studio_premium_bundle"||coverage.verified!==true||!ref(coverage.evidenceRef)||!Number.isSafeInteger(coverage.expectedOperations)||coverage.expectedOperations<0||coverage.expectedOperations>1000)return review("COVERAGE_UNVERIFIED");
 if(!Array.isArray(operations)||operations.length!==coverage.expectedOperations)return review("INCOMPLETE_INVENTORY");
 const states={awaiting_payment:["Pagamento pendente","wait"],receipt_review:["Divergência de recebimento","review"],hold_entire_bundle:["Contestação ou estorno parcial","hold"],partial_delivery_review:["Entrega incompleta","review"],delivered_pending_settlement:["Conciliação pendente","wait"],term_not_completed:["Período contratado em andamento","wait"],delivered_pending_realization:["Realização pendente","wait"],fiscal_review:["Classificação tributária pendente","review"],close_review:["Apuração pendente de revisão","review"],realized:["Realização conferida","ready"],reversed:["Estorno integral","hold"]};
 const counts={},alerts=[],seen=new Set(),realized=new Map();
 for(const o of operations){
  if(!o||o.mode!=="simulation"||o.source!==coverage.source||o.day!==day||!ref(o.operationRef)||seen.has(o.operationRef)||!Object.hasOwn(states,o.state)||o.verified!==true)return review("OPERATION_UNVERIFIED");
  seen.add(o.operationRef);counts[o.state]=(counts[o.state]??0)+1;
  if(o.state==="realized"){
   if(!ref(o.closeEntryId)||realized.has(o.closeEntryId))return review("DUPLICATE_CLOSE_LINK");
   realized.set(o.closeEntryId,o.operationRef);
  }else if(states[o.state][1]!=="wait")alerts.push({operationRef:o.operationRef,state:o.state,label:states[o.state][0],severity:states[o.state][1]});
 }
 const waiting=Object.entries(counts).filter(([s])=>states[s][1]==="wait").reduce((n,[,v])=>n+v,0);
 const summary={operations:operations.length,waiting,alerts:alerts.sort((a,b)=>a.operationRef<b.operationRef?-1:a.operationRef>b.operationRef?1:0),counts:Object.keys(counts).sort().map(state=>({state,label:states[state][0],count:counts[state]}))};
 if(!close||close.state!=="simulation_only"||close.day!==day||close.timezone!=="America/Sao_Paulo"||!ref(close.policyVersion)||close.distributionAuthorized!==false||close.commissionAuthorized!==false||close.payoutAuthorized!==false||close.postingAuthorized!==false||!Array.isArray(close.rows)||!close.totals)return {...review("CLOSE_UNAVAILABLE"),...summary};
 const t=close.totals;
 const keys=["grossCents","netCents","providerDeductionCents","operatingCostCents","taxCents","reserveCents","commissionCandidateCents","netDebitCents","openingDeficitCents","availableCents","closingDeficitCents","collectiveCandidateCents","platformResidualCents"];
 if(!keys.every(k=>money(t[k]))||!signed(t.realizedResidualCents)||!signed(t.residualAfterDeficitCents))return {...review("TOTALS_INVALID"),...summary};
 const entryIds=new Set(),paymentIds=new Set(),settlementIds=new Set(),revenueRows=[],refundRows=[];
 for(const r of close.rows){
  if(!r||!ref(r.entryId)||entryIds.has(r.entryId))return {...review("CLOSE_ROWS_INVALID"),...summary};
  entryIds.add(r.entryId);
  if(r.kind==="realization"){
   if(!realized.has(r.entryId)||!ref(r.paymentId)||paymentIds.has(r.paymentId)||!ref(r.settlementId)||settlementIds.has(r.settlementId)||!["grossCents","netCents","providerDeductionCents","operatingCostCents","taxCents","reserveCents","commissionCents"].every(k=>money(r[k]))||!signed(r.residualCents)||r.grossCents!==r.netCents+r.providerDeductionCents||r.residualCents!==r.netCents-r.operatingCostCents-r.taxCents-r.reserveCents-r.commissionCents)return {...review("CLOSE_ROWS_INVALID"),...summary};
   paymentIds.add(r.paymentId);settlementIds.add(r.settlementId);revenueRows.push(r);
  }else if(r.kind==="reversal"){
   if(!money(r.netDebitCents)||r.netDebitCents===0||!ref(r.originalOriginRef))return {...review("REVERSAL_INVALID"),...summary};
   refundRows.push(r);
  }else return {...review("CLOSE_ROWS_INVALID"),...summary};
 }
 const sum=(rows,k)=>rows.reduce((s,r)=>s+r[k],0);
 if(revenueRows.length!==realized.size||!["grossCents","netCents","providerDeductionCents","operatingCostCents","taxCents","reserveCents"].every(k=>sum(revenueRows,k)===t[k])||sum(revenueRows,"commissionCents")!==t.commissionCandidateCents||sum(revenueRows,"residualCents")!==t.realizedResidualCents||sum(refundRows,"netDebitCents")!==t.netDebitCents||t.residualAfterDeficitCents!==t.realizedResidualCents-t.netDebitCents-t.openingDeficitCents||t.availableCents!==Math.max(0,t.residualAfterDeficitCents)||t.closingDeficitCents!==Math.max(0,-t.residualAfterDeficitCents)||t.collectiveCandidateCents>Math.floor(t.availableCents/2)||t.platformResidualCents+t.collectiveCandidateCents!==t.availableCents)return {...review("RECONCILIATION_MISMATCH"),...summary};
 return {state:alerts.length?"simulation_with_alerts":"simulation_only",day,scope:coverage.source,currency:"BRL",policyVersion:close.policyVersion,...summary,totals:Object.fromEntries([...keys,"realizedResidualCents","residualAfterDeficitCents"].map(k=>[k,t[k]])),recognizedOperations:revenueRows.length,reversalEntries:refundRows.length,...flags};
}

function runAdminSelfTests(){
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const day="2026-12-07",actor={authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true};
 const row={entryId:"entry1",kind:"realization",paymentId:"payment1",settlementId:"settlement1",grossCents:539,netCents:500,providerDeductionCents:39,operatingCostCents:70,taxCents:20,reserveCents:20,commissionCents:39,residualCents:351,beneficiaryId:"private_beneficiary"};
 const close={state:"simulation_only",day,timezone:"America/Sao_Paulo",policyVersion:"policy1",rows:[row],totals:{grossCents:539,netCents:500,providerDeductionCents:39,operatingCostCents:70,taxCents:20,reserveCents:20,commissionCandidateCents:39,realizedResidualCents:351,netDebitCents:0,openingDeficitCents:0,residualAfterDeficitCents:351,availableCents:351,closingDeficitCents:0,collectiveCandidateCents:70,platformResidualCents:281},distributionAuthorized:false,commissionAuthorized:false,payoutAuthorized:false,postingAuthorized:false};
 const base={mode:"simulation",source:"studio_premium_bundle",day,verified:true};
 const operations=[{...base,operationRef:"op1",state:"realized",closeEntryId:"entry1"},{...base,operationRef:"op2",state:"awaiting_payment"},{...base,operationRef:"op3",state:"fiscal_review"}];
 const coverage={...base,evidenceRef:"coverage1",expectedOperations:3};
 const run=(o={})=>projectAdminFinance({actor,day,close,coverage,operations,...o});
 const r=run();
 check("valid aggregate with alert",r.state==="simulation_with_alerts"&&r.totals.platformResidualCents===281);
 check("counts distinct",r.operations===3&&r.waiting===1&&r.alerts.length===1&&r.recognizedOperations===1);
 check("flags remain closed",!r.productionAuthorized&&!r.postingAuthorized&&!r.payoutAuthorized&&!r.distributionAuthorized);
 check("private beneficiary and payment hidden",!JSON.stringify(r).includes("private_beneficiary")&&!JSON.stringify(r).includes("payment1"));
 check("customer denied",run({actor:{...actor,role:"customer"}}).state==="not_available");
 check("unconfirmed denied",run({actor:{...actor,confirmed:false}}).state==="not_available");
 check("anonymous denied",run({actor:{...actor,anonymous:true}}).state==="not_available");
 check("unverified finance denied",run({actor:{...actor,financeAuthorized:false}}).state==="not_available");
 check("coverage absent is not zero",run({coverage:null}).totals===null);
 check("coverage mismatch",run({operations:operations.slice(0,2)}).reason==="INCOMPLETE_INVENTORY");
 check("duplicate operation",run({operations:[operations[0],operations[0],operations[2]]}).reason==="OPERATION_UNVERIFIED");
 check("unknown state",run({operations:[{...operations[0],state:"made_up"},...operations.slice(1)]}).reason==="OPERATION_UNVERIFIED");
 check("other source excluded",run({operations:[{...operations[0],source:"network_fee_package"},...operations.slice(1)]}).reason==="OPERATION_UNVERIFIED");
 check("missing close preserves alerts not balances",run({close:null}).totals===null&&run({close:null}).alerts.length===1);
 check("wrong close date",run({close:{...close,day:"2026-12-06"}}).reason==="CLOSE_UNAVAILABLE");
 check("production flags blocked",run({close:{...close,payoutAuthorized:true}}).reason==="CLOSE_UNAVAILABLE");
 check("missing row link",run({close:{...close,rows:[]}}).reason==="RECONCILIATION_MISMATCH");
 check("row arithmetic mismatch",run({close:{...close,rows:[{...row,netCents:501}]}}).reason==="CLOSE_ROWS_INVALID");
 check("duplicate close row",run({close:{...close,rows:[row,row]}}).reason==="CLOSE_ROWS_INVALID");
 check("wrong total",run({close:{...close,totals:{...close.totals,netCents:501}}}).reason==="RECONCILIATION_MISMATCH");
 check("excess fund",run({close:{...close,totals:{...close.totals,collectiveCandidateCents:176,platformResidualCents:175}}}).reason==="RECONCILIATION_MISMATCH");
 check("unlinked realization",run({operations:[{...operations[0],closeEntryId:"unknown"},...operations.slice(1)]}).reason==="CLOSE_ROWS_INVALID");
 check("duplicate realization link",run({operations:[operations[0],{...operations[0],operationRef:"op4"},operations[2]]}).reason==="DUPLICATE_CLOSE_LINK");
 check("empty verified day",run({coverage:{...coverage,expectedOperations:0},operations:[],close:{...close,rows:[],totals:Object.fromEntries(Object.keys(close.totals).map(k=>[k,0]))}}).totals.grossCents===0);
 check("no change to source data",close.rows[0].beneficiaryId==="private_beneficiary");
 check("repeat deterministic",JSON.stringify(run())===JSON.stringify(r));
 return {passed:tests.length,tests,example:r,scope:"synthetic read-only Admin projection; inventory and role are trusted fixtures, not real database authorization"};
}

export {projectAdminFinance,runAdminSelfTests};
