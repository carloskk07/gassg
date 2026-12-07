// Private pure commercial simulation. No provider, DB, grants or production integration.
function quotePremiumBundle({catalog, selection, policy}={}) {
  // Pure simulation. Inputs must eventually come from a trusted server, not the browser.
  const fail = reason => ({status:"blocked",reason,checkoutAuthorized:false});
  const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  const key=x=>typeof x==="string"&&/^[a-z][a-z0-9_]{1,79}$/.test(x);
  const version=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
  if(!policy||policy.mode!=="simulation"||!version(policy.version)||!version(policy.costEvidenceVersion))return fail("POLICY_UNDEFINED");
  const rates=["processingBps","taxBps","refundReserveBps","commissionBps","supportReserveBps","minimumMarginBps"];
  if(!rates.every(k=>int(policy[k],0,10000))||rates.reduce((s,k)=>s+policy[k],0)>=10000||
     !int(policy.fixedPaymentCents,0,100000)||!int(policy.minimumProviderCents,1,100000)||
     !int(policy.minimumMarginCents,0,100000))return fail("COST_POLICY_INVALID");
  const tiers=policy.discountTiers;
  if(!Array.isArray(tiers)||tiers.length<1||tiers.length>10||tiers[0]?.minItems!==1||tiers[0]?.bps!==0||
     tiers.some((t,i)=>!int(t?.minItems,1,10)||!int(t?.bps,0,4000)||(i>0&&(t.minItems<=tiers[i-1].minItems||t.bps<tiers[i-1].bps))))return fail("DISCOUNT_POLICY_INVALID");
  if(!Array.isArray(catalog)||catalog.length<1||catalog.length>100||
     catalog.some(x=>!key(x?.key)||!version(x?.offerVersion)||!int(x?.priceCents,1,100000)||
       !int(x?.deliveryCostCents,0,100000)||x?.kind!=="optional_premium"||x?.freeCorePreserved!==true||
       !int(x?.durationDays,1,366))||new Set(catalog.map(x=>x.key)).size!==catalog.length)return fail("CATALOG_INVALID");
  if(!Array.isArray(selection)||selection.length<1||selection.length>10||
     selection.some(x=>!key(x))||new Set(selection).size!==selection.length)return fail("SELECTION_INVALID");
  const byKey=new Map(catalog.map(x=>[x.key,x]));
  if(selection.some(x=>!byKey.has(x)))return fail("UNKNOWN_OFFER");
  const lines=[...selection].sort().map(x=>byKey.get(x));
  const standaloneCents=lines.reduce((s,x)=>s+x.priceCents,0);
  if(standaloneCents>100000)return fail("PACKAGE_LIMIT");
  const deliveryCents=lines.reduce((s,x)=>s+x.deliveryCostCents,0);
  const ceilRate=(c,b)=>Math.floor((c*b+9999)/10000);
  const requestedBps=tiers.filter(t=>t.minItems<=lines.length).at(-1).bps;
  const maxDiscountCents=Math.floor(standaloneCents*requestedBps/10000);
  const target=standaloneCents-maxDiscountCents;
  function ledger(grossCents){
    const costs={deliveryCents,fixedPaymentCents:policy.fixedPaymentCents};
    for(const k of rates.slice(0,-1))costs[k.replace("Bps","Cents")]=ceilRate(grossCents,policy[k]);
    const totalCostCents=Object.values(costs).reduce((a,b)=>a+b,0);
    const contributionCents=grossCents-totalCostCents;
    const minimumContributionCents=Math.max(policy.minimumMarginCents,ceilRate(grossCents,policy.minimumMarginBps));
    return {costs,totalCostCents,contributionCents,minimumContributionCents};
  }
  // Scan integer cents, not binary search: individual rounded costs can jump together.
  // Choose the lowest feasible total, never silently charge more than the real avulsos.
  for(let grossCents=Math.max(target,policy.minimumProviderCents);grossCents<=standaloneCents;grossCents++){
    const l=ledger(grossCents);
    if(l.contributionCents<l.minimumContributionCents)continue;
    const discountCents=standaloneCents-grossCents;
    return {status:"simulation_only",currency:"BRL",policyVersion:policy.version,costEvidenceVersion:policy.costEvidenceVersion,
      items:lines.map(x=>({key:x.key,offerVersion:x.offerVersion,priceCents:x.priceCents,durationDays:x.durationDays})),
      standaloneCents,grossCents,discountCents,requestedBps,actualDiscountBps:Math.floor(discountCents*10000/standaloneCents),
      discountLimited:discountCents<maxDiscountCents,...l,checkoutAuthorized:false,grantAuthorized:false,collectiveFundAuthorized:false};
  }
  return fail("UNSUSTAINABLE_OR_PROVIDER_MINIMUM");
}

function runSelfTests() {
  const policy={mode:"simulation",version:"synthetic-v1",costEvidenceVersion:"synthetic-costs-v1",processingBps:300,taxBps:600,refundReserveBps:300,commissionBps:500,supportReserveBps:100,minimumMarginBps:1500,fixedPaymentCents:25,minimumProviderCents:100,minimumMarginCents:10,discountTiers:[{minItems:1,bps:0},{minItems:2,bps:1000},{minItems:3,bps:2000},{minItems:5,bps:3000}]};
  const catalog=["extra_projects","advanced_design","page_insights","extra_templates","batch_exports"].map(key=>({key,offerVersion:"synthetic-v1",priceCents:299,deliveryCostCents:35,kind:"optional_premium",freeCorePreserved:true,durationDays:30}));
  const q=(selection,p=policy,c=catalog)=>quotePremiumBundle({catalog:c,selection,policy:p});
  const tests=[];
  const check=(name,predicate)=>{if(!predicate)throw Error(name);tests.push(name)};
  const all=catalog.map(x=>x.key);
  const a=q(all.slice(0,1)),b=q(all.slice(0,2)),c=q(all.slice(0,3)),d=q(all);
  check("single item no discount",a.grossCents===299&&a.discountCents===0);
  check("two items floor discount",b.discountCents===59&&b.grossCents===539);
  check("three items progressive discount",c.discountCents===179&&c.grossCents===718);
  check("five items progressive discount",d.discountCents===448&&d.grossCents===1047);
  check("ledger exact conservation",d.grossCents===d.totalCostCents+d.contributionCents);
  check("actual discount never over promised",d.actualDiscountBps<=d.requestedBps);
  check("order-independent quote",JSON.stringify(q(all))===JSON.stringify(q([...all].reverse())));
  check("one fixed fee per package",d.costs.fixedPaymentCents===25);
  check("all gates closed",[a,b,c,d].every(x=>x.checkoutAuthorized===false&&x.grantAuthorized===false&&x.collectiveFundAuthorized===false));
  check("duplicate selection blocked",q([all[0],all[0]]).status==="blocked");
  check("unknown product blocked",q(["unknown"]).reason==="UNKNOWN_OFFER");
  check("empty selection blocked",q([]).status==="blocked");
  check("missing cost evidence blocked",q(all,{...policy,costEvidenceVersion:undefined}).status==="blocked");
  check("production mode blocked",q(all,{...policy,mode:"production"}).status==="blocked");
  check("invalid fractional money blocked",q(all,policy,catalog.map((x,i)=>i?x:{...x,priceCents:2.99})).status==="blocked");
  check("negative rate blocked",q(all,{...policy,taxBps:-1}).status==="blocked");
  check("missing rate blocked",q(all,{...policy,taxBps:undefined}).status==="blocked");
  check("excess aggregate rate blocked",q(all,{...policy,taxBps:9000}).status==="blocked");
  check("provider minimum never raises price",q([all[0]],{...policy,minimumProviderCents:300}).status==="blocked");
  check("free task cannot become paywall",q(all,policy,catalog.map((x,i)=>i?x:{...x,freeCorePreserved:false})).status==="blocked");
  check("free product not sold",q(all,policy,catalog.map((x,i)=>i?x:{...x,kind:"free"})).status==="blocked");
  check("duplicate catalog blocked",q(all,policy,[...catalog,catalog[0]]).status==="blocked");
  check("non-progressive tiers blocked",q(all,{...policy,discountTiers:[{minItems:1,bps:0},{minItems:2,bps:2000},{minItems:3,bps:1000}]}).status==="blocked");
  check("discount over strategic cap blocked",q(all,{...policy,discountTiers:[{minItems:1,bps:0},{minItems:2,bps:4001}]}).status==="blocked");
  const limited=q(all,{...policy,minimumMarginBps:6500});
  check("margin caps discount",limited.status==="simulation_only"&&limited.discountLimited&&limited.contributionCents>=limited.minimumContributionCents);
  check("loss-making sale blocked",q(all,{...policy,fixedPaymentCents:2000}).status==="blocked");
  // Compare against independent cent-by-cent enumeration on synthetic ranges.
  let cases=0;
  for(let price=99;price<=399;price+=30)for(let cost=0;cost<=100;cost+=20){
    const items=catalog.slice(0,3).map(x=>({...x,priceCents:price,deliveryCostCents:cost}));
    const actual=q(items.map(x=>x.key),policy,items);
    const sum=3*price,min=Math.max(100,sum-Math.floor(sum*.2));
    let want=null;
    for(let p=min;p<=sum;p++){
      const deductions=3*cost+25+[300,600,300,500,100].reduce((s,r)=>s+Math.ceil(p*r/10000),0);
      if(p-deductions>=Math.max(10,Math.ceil(p*.15))){want=p;break;}
    }
    if((want===null?actual.status==="blocked":actual.grossCents===want)!==true)throw Error("oracle mismatch");
    cases++;
  }
  check("independent cent oracle "+cases+" scenarios",cases===66);
  return {tests,oracleCases:cases,examples:[a,b,c,d,limited].map(x=>({items:x.items.length,standaloneCents:x.standaloneCents,grossCents:x.grossCents,discountCents:x.discountCents,contributionCents:x.contributionCents,discountLimited:x.discountLimited}))};
}

export {quotePremiumBundle,runSelfTests};
