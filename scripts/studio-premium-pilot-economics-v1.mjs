// Internal pilot economics only. No checkout, money movement or approval.
// Net cents must be explicitly supplied from a verified settlement or labeled estimate.
// The pool and direct commission mirror the current candidate SQL, not a new policy.
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1_000_000_000;
export function assessStudioPilotEconomics(input={}){
 const {grossCents,realizedNetCents,taxReserveCents,variableCostCents,refundReserveCents,inviterBps,minContributionCents}=input;
 if(![grossCents,realizedNetCents,taxReserveCents,variableCostCents,refundReserveCents,minContributionCents].every(money)||grossCents===0||realizedNetCents>grossCents||minContributionCents===0||!Number.isInteger(inviterBps)||inviterBps<0||inviterBps>500)return Object.freeze({valid:false,economicPass:false,activationAuthorized:false});
 const poolMicrocents=realizedNetCents*100000;
 const directCents=Math.floor(realizedNetCents*inviterBps/10000);
 const reserveCents=taxReserveCents+variableCostCents+refundReserveCents;
 const contributionMicrocents=(realizedNetCents-directCents-reserveCents)*1000000-poolMicrocents;
 return Object.freeze({valid:true,grossCents,realizedNetCents,settlementDifferenceCents:grossCents-realizedNetCents,poolMicrocents,directCents,reserveCents,contributionMicrocents,minContributionCents,economicPass:contributionMicrocents>=minContributionCents*1000000,activationAuthorized:false});
}
