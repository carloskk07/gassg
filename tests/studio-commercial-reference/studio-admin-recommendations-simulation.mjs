// Private advisory work queue; no automatic action, deployment or price changes.
import {STUDIO_CATALOG,projectGrowthMetrics} from './studio-admin-growth-metrics-simulation.mjs';

function recommendStudioWork({actor,catalog,quality,growth,economics,policy}={}){
 const flags={productionAuthorized:false,priceChangeAuthorized:false,expansionAuthorized:false,automaticActionAuthorized:false};
 if(actor?.authenticated!==true||actor.confirmed!==true||actor.anonymous!==false||actor.role!=="finance"||actor.financeAuthorized!==true)return {state:"not_available"};
 const review=reason=>({state:"review",reason,recommendations:null,...flags});
 const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const key=x=>typeof x==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x);
 if(!Array.isArray(catalog)||catalog.length!==32||new Set(catalog).size!==32||!catalog.every(key))return review("CATALOG_INVALID");
 if(policy?.mode!=="simulation"||!ref(policy.version)||!int(policy.minAccounts,100,1000000)||!int(policy.minImpressions,1000,100000000)||!["completionBps","conversionBps","retentionBps","ctrBps"].every(k=>int(policy[k],0,10000)))return review("POLICY_INVALID");
 if(quality?.mode!=="simulation"||quality.archiveSha256!=="571a8db8881b56ece7cdbff6b74dbeecb1a62be89973b194ad957d43af198c63"||!Array.isArray(quality.pages)||quality.pages.length!==32)return review("QUALITY_INVENTORY_INVALID");
 const qmap=new Map();
 for(const q of quality.pages){
  if(!catalog.includes(q?.slug)||qmap.has(q.slug)||!["not_executed","failed","passed_fixture"].includes(q.browserState)||!["unknown","failed","passed_fixture"].includes(q.freeTask)||!["unknown","failed","passed_fixture"].includes(q.security)||!ref(q.evidenceRef))return review("QUALITY_ROW_INVALID");
  qmap.set(q.slug,q);
 }
 if(growth?.state!=="simulation_only"||growth.trackingEnabled!==false||growth.productionAuthorized!==false||!Array.isArray(growth.products)||growth.products.length!==32)return review("GROWTH_UNAVAILABLE");
 const gm=new Map();
 for(const p of growth.products){
  if(!catalog.includes(p?.slug)||gm.has(p.slug))return review("GROWTH_INVENTORY_INVALID");
  gm.set(p.slug,p);
 }
 // A daily financial projection of premium feature keys is not a weekly
 // profitability measure for free-tool slugs. Never join by similar names.
 const economicsComparable=false;
 const threshold=(m,n,d,bps,min)=>{
  if(!m||!["unavailable","suppressed_small_cohort","measured_simulation"].includes(m.state))throw Error("METRIC_INVALID");
  if(m.state!=="measured_simulation")return null;
  if(!int(m[n],0,1e9)||!int(m[d],0,1e9)||m[n]>m[d]||m[bps]!== (m[d]===0?null:Number(BigInt(m[n])*10000n/BigInt(m[d]))))throw Error("METRIC_INVALID");
  return m[d]>=min?m[bps]:null;
 };
 const recommendations=[];
 for(const slug of [...catalog].sort()){
  const q=qmap.get(slug),p=gm.get(slug);
  const add=(priority,action,reason)=>recommendations.push({slug,priority,action,reason});
  if(q.security==="failed"){add(0,"REPAIR_SECURITY","Falha de segurança registrada na evidência");continue;}
  if(q.freeTask==="failed"){add(0,"REPAIR_FREE_TASK","Jornada gratuita não conclui a tarefa");continue;}
  if(q.browserState==="failed"){add(1,"REPAIR_BROWSER","Falha de navegador registrada");continue;}
  if(q.browserState!=="passed_fixture"||q.freeTask!=="passed_fixture"||q.security!=="passed_fixture"){add(1,"COMPLETE_ACCEPTANCE","Faltam provas de navegador, tarefa gratuita ou segurança");continue;}
  let completion,conversion,retention,ctr;
  try{
   completion=threshold(p.usage,"completedAccounts","openedAccounts","completionBps",policy.minAccounts);
   conversion=threshold(p.conversion,"confirmedPurchasers","eligibleAccounts","conversionBps",policy.minAccounts);
   retention=threshold(p.retention,"returnedAccounts","previousCohortAccounts","retentionBps",policy.minAccounts);
   ctr=threshold(p.search,"clicks","impressions","ctrBps",policy.minImpressions);
  }catch{return review("METRIC_INVALID");}
  if(completion===null){add(2,"MEASURE_FREE_TASK","Amostra insuficiente ou indisponível");continue;}
  if(completion<policy.completionBps){add(1,"IMPROVE_FREE_EXPERIENCE","Conclusão gratuita abaixo do limiar experimental");continue;}
  if(retention!==null&&retention<policy.retentionBps)add(2,"INVESTIGATE_RETURN","Retorno abaixo do limiar experimental; validar utilidade recorrente");
  if(ctr!==null&&ctr<policy.ctrBps)add(2,"REVIEW_SEARCH_SNIPPET","CTR abaixo do limiar experimental; analisar intenção e posição antes de mudar títulos");
  if(conversion!==null&&conversion<policy.conversionBps)add(2,"REVIEW_PREMIUM_VALUE","Conversão abaixo do limiar experimental; não mudar preço automaticamente");
  if(conversion===null||retention===null||ctr===null)add(3,"COMPLETE_METRIC_COVERAGE","Indicadores comerciais ou de descoberta insuficientes");
  if(completion>=policy.completionBps&&conversion!==null&&conversion>=policy.conversionBps&&retention!==null&&retention>=policy.retentionBps&&ctr!==null&&ctr>=policy.ctrBps)add(3,"VERIFY_UNIT_ECONOMICS","Indicadores sintéticos satisfatórios; falta custo real e vínculo produto/período");
 }
 recommendations.sort((a,b)=>a.priority-b.priority||(a.slug<b.slug?-1:a.slug>b.slug?1:a.action<b.action?-1:a.action>b.action?1:0));
 return {state:"simulation_only",policyVersion:policy.version,archiveSha256:quality.archiveSha256,recommendations,summary:{tools:32,critical:recommendations.filter(r=>r.priority===0).length,acceptancePending:recommendations.filter(r=>r.action==="COMPLETE_ACCEPTANCE").length},economicsComparable,economicsState:economics?.state==="simulation_only"?"unmatched_daily_premium_projection":"unavailable",...flags};
}

function runRecommendationTests({STUDIO_CATALOG,projectGrowthMetrics}){
 const tests=[],check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
 const actor={authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true};
 const policy={mode:"simulation",version:"study1",minAccounts:100,minImpressions:1000,completionBps:7000,conversionBps:1000,retentionBps:3000,ctrBps:500};
 const catalog=STUDIO_CATALOG,slug="gerar-qr-code";
 const quality={mode:"simulation",archiveSha256:"571a8db8881b56ece7cdbff6b74dbeecb1a62be89973b194ad957d43af198c63",pages:catalog.map((slug,i)=>({slug,browserState:"not_executed",freeTask:"unknown",security:"unknown",evidenceRef:"preflight_"+i}))};
 const window={mode:"simulation",start:"2026-11-30",end:"2026-12-07",asOf:"2026-12-07",timezone:"America/Sao_Paulo"};
 const metric=(definition,evidenceRef,extra)=>({state:"verified_aggregate",definition,evidenceRef,start:window.start,end:window.end,verified:true,...extra});
 const row={slug,usage:metric("distinct_opted_in_accounts_completed_free_task_v1","u1",{openedAccounts:200,completedAccounts:150}),conversion:metric("same_eligible_account_cohort_confirmed_purchase_v1","c1",{eligibleAccounts:100,confirmedPurchasers:12}),retention:metric("previous_week_new_accounts_returned_this_week_v1","r1",{previousCohortAccounts:100,returnedAccounts:40}),search:metric("search_console_finalized_page_web_v1","s1",{impressions:1000,clicks:75})};
 const growth=(r=row)=>projectGrowthMetrics({actor,window,catalog,rows:r?[r]:[]});
 const qual=patch=>({...quality,pages:quality.pages.map(q=>q.slug===slug?{...q,...patch}:q)});
 const passed=qual({browserState:"passed_fixture",freeTask:"passed_fixture",security:"passed_fixture"});
 const run=(over={})=>recommendStudioWork({actor,catalog,quality:passed,growth:growth(),policy,...over});
 const actions=r=>r.recommendations.filter(x=>x.slug===slug).map(x=>x.action);
 const base=run({quality,growth:growth(null)});
 check("actual baseline requires acceptance for all tools",base.summary.acceptancePending===32&&base.recommendations.length===32);
 check("actual growth model joins 32 routes",run().summary.tools===32);
 check("security blocks commercial suggestions",JSON.stringify(actions(run({quality:qual({security:"failed",freeTask:"failed"})})))===JSON.stringify(["REPAIR_SECURITY"]));
 check("free task failure blocks marketing",actions(run({quality:qual({freeTask:"failed"})}))[0]==="REPAIR_FREE_TASK");
 check("browser failure precedes metrics",actions(run({quality:qual({browserState:"failed"})}))[0]==="REPAIR_BROWSER");
 check("missing quality blocks monetization",actions(run({quality}))[0]==="COMPLETE_ACCEPTANCE");
 check("low completion prioritized",actions(run({growth:growth({...row,usage:{...row.usage,completedAccounts:100}})}))[0]==="IMPROVE_FREE_EXPERIENCE");
 check("small denominator requires evidence",actions(run({growth:growth({...row,usage:{...row.usage,openedAccounts:50,completedAccounts:30}})}))[0]==="MEASURE_FREE_TASK");
 check("missing usage not zero",actions(run({growth:growth({...row,usage:null})}))[0]==="MEASURE_FREE_TASK");
 check("suppressed cohort not inferred",actions(run({growth:growth({...row,usage:{...row.usage,completedAccounts:3}})}))[0]==="MEASURE_FREE_TASK");
 check("low retention suggests investigation",actions(run({growth:growth({...row,retention:{...row.retention,returnedAccounts:20}})})).includes("INVESTIGATE_RETURN"));
 check("low CTR suggests review",actions(run({growth:growth({...row,search:{...row.search,clicks:20}})})).includes("REVIEW_SEARCH_SNIPPET"));
 check("low conversion suggests value review",actions(run({growth:growth({...row,conversion:{...row.conversion,eligibleAccounts:200,confirmedPurchasers:12}})})).includes("REVIEW_PREMIUM_VALUE"));
 check("healthy metrics require economics evidence",actions(run()).includes("VERIFY_UNIT_ECONOMICS"));
 check("no assumed mapping from premium finance",run({economics:{state:"simulation_only",products:[{key:"studio_extra_projects"}]}}).economicsComparable===false);
 check("incomplete commercial metrics flagged",actions(run({growth:growth({...row,search:null})})).includes("COMPLETE_METRIC_COVERAGE"));
 check("no automation or activation",!run().productionAuthorized&&!run().priceChangeAuthorized&&!run().expansionAuthorized&&!run().automaticActionAuthorized);
 check("customer denied",run({actor:{...actor,role:"customer"}}).state==="not_available");
 check("unverified finance denied",run({actor:{...actor,financeAuthorized:false}}).state==="not_available");
 check("wrong archive blocked",run({quality:{...quality,archiveSha256:"wrong"}}).state==="review");
 check("duplicate quality row blocked",run({quality:{...quality,pages:[quality.pages[0],...quality.pages.slice(0,31)]}}).state==="review");
 check("invalid growth blocked",run({growth:{state:"review"}}).state==="review");
 const bad=growth();bad.products.find(p=>p.slug===slug).usage.completionBps=9999;
 check("inconsistent metric blocked",run({growth:bad}).state==="review");
 check("policy not production",run({policy:{...policy,mode:"production"}}).state==="review");
 check("critical precedes all other actions",run({quality:qual({security:"failed"})}).recommendations[0].priority===0);
 check("deterministic",JSON.stringify(run())===JSON.stringify(run()));
 return {passed:tests.length,tests,baseline:base.summary,example:actions(run()),scope:"synthetic prioritization with actual catalog and growth function; private V9 preflight has no completed browser matrix; no real product performance or action authorization"};
}

export {recommendStudioWork,runRecommendationTests};
console.log(JSON.stringify(runRecommendationTests({STUDIO_CATALOG,projectGrowthMetrics}),null,2));
