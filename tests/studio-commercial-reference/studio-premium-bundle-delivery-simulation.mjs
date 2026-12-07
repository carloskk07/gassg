// Private bundle delivery and realization reference model. No production effects.
function allocateCents(total, items){
  if(!Number.isSafeInteger(total)||total<0||total>100000||!Array.isArray(items)||items.length<1||items.length>10)throw Error("INVALID_ALLOCATION");
  const seen=new Set();
  for(const x of items){if(!x||typeof x.key!=="string"||!/^[a-z][a-z0-9_]{1,79}$/.test(x.key)||seen.has(x.key)||!Number.isSafeInteger(x.weight)||x.weight<1||x.weight>100000)throw Error("INVALID_WEIGHT");seen.add(x.key);}
  const denominator=items.reduce((s,x)=>s+BigInt(x.weight),0n);
  const rows=items.map(x=>{const n=BigInt(total)*BigInt(x.weight);return {key:x.key,cents:Number(n/denominator),remainder:n%denominator};});
  let left=total-rows.reduce((s,x)=>s+x.cents,0);
  rows.sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.key<b.key?-1:a.key>b.key?1:0);
  for(let i=0;i<left;i++)rows[i].cents++;
  return rows.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0).map(({key,cents})=>({key,cents}));
}

function assessBundleDelivery({intent,receipt,deliveries,settlement,at}={}){
  // Pure read-only assessment. All evidence must originate from authoritative storage.
  // No grant, money movement, commission, fund allocation or ledger posting occurs.
  const out=(state,extra={})=>({state,...extra,grantAuthorized:false,postingAuthorized:false,commissionAuthorized:false,collectiveFundAuthorized:false});
  const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
  const time=x=>Number.isSafeInteger(x)&&x>=0;
  const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000;
  const positive=x=>money(x)&&x>0;
  const match=r=>r?.intentId===intent.intentId&&r.ownerId===intent.ownerId;
  if(!intent||intent.mode!=="simulation"||intent.state!=="intent_only"||!ref(intent.intentId)||!ref(intent.ownerId)||!ref(intent.policyVersion)||!ref(intent.termsVersion)||intent.currency!=="BRL"||!time(intent.createdAt)||!time(at)||at<intent.createdAt||!positive(intent.grossCents)||!positive(intent.standaloneCents)||!money(intent.discountCents)||intent.grossCents+intent.discountCents!==intent.standaloneCents||!Array.isArray(intent.items)||intent.items.length<1||intent.items.length>10)return out("invalid_intent");
  let weights;
  try{
    weights=intent.items.map(x=>({key:x.key,weight:x.priceCents}));
    if(intent.items.some(x=>!ref(x.offerVersion)||!Number.isSafeInteger(x.durationDays)||x.durationDays<1||x.durationDays>366)||weights.reduce((s,x)=>s+x.weight,0)!==intent.standaloneCents)return out("invalid_intent");
    const split=allocateCents(intent.grossCents,weights);
    if(split.some(x=>x.cents===0))return out("zero_value_item_review");
  }catch{return out("invalid_intent");}
  if(!receipt)return out("awaiting_payment");
  if(!match(receipt)||!ref(receipt.paymentId)||!ref(receipt.eventId)||receipt.verified!==true||receipt.fundsOwner!=="platform"||receipt.currency!=="BRL"||receipt.grossCents!==intent.grossCents||!money(receipt.reversedCents)||receipt.reversedCents>intent.grossCents||typeof receipt.disputed!=="boolean")return out("receipt_review");
  if(receipt.status==="refunded"||receipt.status==="charged_back"||receipt.reversedCents===intent.grossCents)return out("reversed");
  if(receipt.disputed||receipt.reversedCents>0||receipt.status==="review")return out("hold_entire_bundle");
  if(["pending","expired","cancelled","rejected"].includes(receipt.status))return out("awaiting_payment");
  if(receipt.status!=="confirmed"||!time(receipt.confirmedAt)||receipt.confirmedAt<intent.createdAt||receipt.confirmedAt>at)return out("receipt_review");
  const allocated=allocateCents(intent.grossCents,weights);
  const byKey=new Map(intent.items.map(x=>[x.key,x]));
  const lines=allocated.map(x=>({key:x.key,offerVersion:byKey.get(x.key).offerVersion,grossCents:x.cents,discountCents:byKey.get(x.key).priceCents-x.cents,durationDays:byKey.get(x.key).durationDays}));
  if(deliveries==null)return out("delivery_candidate",{lines});
  if(!Array.isArray(deliveries)||deliveries.length>lines.length)return out("delivery_review");
  const seen=new Set(),grantIds=new Set();
  for(const d of deliveries){
    const x=byKey.get(d?.key);
    if(!x||!match(d)||d.paymentId!==receipt.paymentId||d.offerVersion!==x.offerVersion||d.state!=="delivered"||!ref(d.grantId)||seen.has(d.key)||grantIds.has(d.grantId)||!time(d.deliveredAt)||d.deliveredAt<receipt.confirmedAt||d.deliveredAt>at||!time(d.expiresAt)||d.expiresAt-d.deliveredAt!==x.durationDays*86400000)return out("delivery_review");
    seen.add(d.key);grantIds.add(d.grantId);
  }
  // A partially delivered bundle is never represented as fully available or earned.
  if(seen.size!==lines.length)return out("partial_delivery_review",{missingKeys:lines.filter(x=>!seen.has(x.key)).map(x=>x.key)});
  const access=deliveries.map(d=>({key:d.key,active:at<d.expiresAt})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  if(!settlement)return out("delivered_pending_settlement",{access,lines});
  if(!match(settlement)||settlement.paymentId!==receipt.paymentId||!ref(settlement.settlementId)||settlement.verified!==true||settlement.fundsOwner!=="platform"||settlement.currency!=="BRL"||settlement.grossCents!==intent.grossCents||!money(settlement.netCents)||settlement.netCents>intent.grossCents||settlement.reversedCents!==0||settlement.disputed!==false||!time(settlement.settledAt)||settlement.settledAt<receipt.confirmedAt||settlement.settledAt>at)return out("settlement_review");
  if(settlement.realizationVerified!==true||!time(settlement.realizedAt)||settlement.realizedAt<Math.max(...deliveries.map(d=>d.deliveredAt))||settlement.realizedAt>at)return out("delivered_pending_realization",{access,lines});
  const nets=allocateCents(settlement.netCents,lines.map(x=>({key:x.key,weight:x.grossCents})));
  const netMap=new Map(nets.map(x=>[x.key,x.cents]));
  const financialLines=lines.map(x=>({...x,netCents:netMap.get(x.key),providerDeductionCents:x.grossCents-netMap.get(x.key)}));
  return out("realization_candidate",{access,lines:financialLines,grossCents:intent.grossCents,netCents:settlement.netCents,providerDeductionCents:intent.grossCents-settlement.netCents,originRef:JSON.stringify([intent.intentId,receipt.paymentId,settlement.settlementId])});
}

function runDeliverySelfTests(){
  const tests=[];const check=(name,ok)=>{if(!ok)throw Error(name);tests.push(name);};
  const intent={mode:"simulation",state:"intent_only",intentId:"intent_1",ownerId:"alice",currency:"BRL",policyVersion:"p1",termsVersion:"t1",createdAt:1000,grossCents:539,standaloneCents:598,discountCents:59,items:[{key:"extra_projects",offerVersion:"v1",priceCents:299,durationDays:30},{key:"advanced_design",offerVersion:"v1",priceCents:299,durationDays:30}]};
  const receipt={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:"pay_1",eventId:"evt_1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:539,reversedCents:0,disputed:false,status:"confirmed",confirmedAt:2000};
  const deliveries=intent.items.map((x,i)=>({intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,key:x.key,offerVersion:x.offerVersion,grantId:"grant_"+i,state:"delivered",deliveredAt:3000,expiresAt:3000+x.durationDays*86400000}));
  const settlement={intentId:intent.intentId,ownerId:intent.ownerId,paymentId:receipt.paymentId,settlementId:"settlement_1",verified:true,fundsOwner:"platform",currency:"BRL",grossCents:539,netCents:511,reversedCents:0,disputed:false,settledAt:2500,realizationVerified:true,realizedAt:4000};
  const a=(extra={})=>assessBundleDelivery({intent,receipt,deliveries,settlement,at:5000,...extra});
  const final=a();
  check("realization candidate only",final.state==="realization_candidate");
  check("all execution flags closed",[final,a({receipt:null}),a({deliveries:null})].every(x=>!x.grantAuthorized&&!x.postingAuthorized&&!x.commissionAuthorized&&!x.collectiveFundAuthorized));
  check("gross preserved",final.lines.reduce((s,x)=>s+x.grossCents,0)===539);
  check("discount preserved",final.lines.reduce((s,x)=>s+x.discountCents,0)===59);
  check("net preserved",final.lines.reduce((s,x)=>s+x.netCents,0)===511);
  check("provider deduction preserved",final.lines.reduce((s,x)=>s+x.providerDeductionCents,0)===28);
  check("stable tie breaker",final.lines[0].key==="advanced_design"&&final.lines[0].grossCents===270);
  check("input order independent",JSON.stringify(a({intent:{...intent,items:[...intent.items].reverse()},deliveries:[...deliveries].reverse()}))===JSON.stringify(final));
  check("exact replay returns same origin",a().originRef===final.originRef);
  check("missing receipt",a({receipt:null}).state==="awaiting_payment");
  check("pending receipt",a({receipt:{...receipt,status:"pending"}}).state==="awaiting_payment");
  check("wrong account",a({receipt:{...receipt,ownerId:"bob"}}).state==="receipt_review");
  check("wrong gross",a({receipt:{...receipt,grossCents:538}}).state==="receipt_review");
  check("unverified receipt",a({receipt:{...receipt,verified:false}}).state==="receipt_review");
  check("third party money",a({receipt:{...receipt,fundsOwner:"third_party"}}).state==="receipt_review");
  check("unknown refund state",a({receipt:{...receipt,reversedCents:undefined}}).state==="receipt_review");
  check("dispute holds entire bundle",a({receipt:{...receipt,disputed:true}}).state==="hold_entire_bundle");
  check("partial refund holds entire bundle",a({receipt:{...receipt,reversedCents:1}}).state==="hold_entire_bundle");
  check("full refund",a({receipt:{...receipt,reversedCents:539}}).state==="reversed");
  check("chargeback",a({receipt:{...receipt,status:"charged_back"}}).state==="reversed");
  check("future confirmation",a({receipt:{...receipt,confirmedAt:6000}}).state==="receipt_review");
  check("no deliveries yields candidate only",a({deliveries:null}).state==="delivery_candidate");
  check("partial delivery fails closed",a({deliveries:deliveries.slice(0,1)}).state==="partial_delivery_review");
  check("duplicate grant blocked",a({deliveries:deliveries.map(x=>({...x,grantId:"same"}))}).state==="delivery_review");
  check("duplicate item blocked",a({deliveries:[deliveries[0],deliveries[0]]}).state==="delivery_review");
  check("wrong grant account blocked",a({deliveries:deliveries.map(x=>({...x,ownerId:"bob"}))}).state==="delivery_review");
  check("wrong grant duration blocked",a({deliveries:deliveries.map(x=>({...x,expiresAt:x.expiresAt+1}))}).state==="delivery_review");
  check("settlement distinct from delivery",a({settlement:null}).state==="delivered_pending_settlement");
  check("realization distinct from settlement",a({settlement:{...settlement,realizationVerified:false}}).state==="delivered_pending_realization");
  check("wrong net blocked",a({settlement:{...settlement,netCents:540}}).state==="settlement_review");
  check("wrong settlement account",a({settlement:{...settlement,ownerId:"bob"}}).state==="settlement_review");
  check("expired access does not erase historical realization",a({at:deliveries[0].expiresAt}).access.every(x=>!x.active));
  check("cancelled intent blocked",a({intent:{...intent,state:"cancelled"}}).state==="invalid_intent");
  check("zero allocated line reviewed",a({intent:{...intent,grossCents:1,discountCents:597}}).state==="zero_value_item_review");
  check("production input blocked",a({intent:{...intent,mode:"production"}}).state==="invalid_intent");
  let cases=0;
  for(let total=0;total<=120;total++)for(let w=1;w<=9;w++){
    const weights=[{key:"alpha",weight:w},{key:"beta",weight:13-w},{key:"gamma",weight:7}];
    const rows=allocateCents(total,weights);
    if(rows.reduce((s,x)=>s+x.cents,0)!==total||rows.some((x,i)=>Math.abs(x.cents-total*weights[i].weight/20)>=1)||JSON.stringify(rows)!==JSON.stringify(allocateCents(total,[...weights].reverse())))throw Error("allocation invariant");
    cases++;
  }
  check("allocation conservation and determinism",cases===1089);
  return {passed:tests.length,tests,allocationCases:cases,example:final,scope:"synthetic pure functions only; no persistent idempotency or real provider/DB evidence"};
}

export {allocateCents,assessBundleDelivery,runDeliverySelfTests};
