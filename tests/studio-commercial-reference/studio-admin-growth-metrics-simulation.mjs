// Private Studio growth metrics projection. No event collection or external requests.
// Catalog baseline Git blob: abb4ad76edf37694b05ca1f0522c50f291556a17
const STUDIO_CATALOG=Object.freeze(["calcular-churrasco","calcular-combustivel","calcular-consumo-energia-eletrica","calcular-consumo-gas","calcular-custo-por-quilometro","calcular-desconto","calcular-margem-lucro","calcular-porcentagem","calcular-preco-venda","calcular-quantidade-revestimento","comprimir-imagem","contar-palavras","converter-imagem","converter-imagens-para-pdf","converter-unidades","cortar-imagem","criar-carta-apresentacao","criar-cartao-digital","criar-curriculo","criar-proposta-comercial","gerar-link-whatsapp","gerar-listas","gerar-marca-dagua","gerar-orcamento","gerar-qr-code","gerar-recibo","gerar-senha","organizar-lista-de-compras","organizar-tarefas","organizar-texto","planejar-estudos","redimensionar-imagem"]);

function projectGrowthMetrics({actor,window,catalog,rows}={}){
 const flags={productionAuthorized:false,trackingEnabled:false,priceChangeAuthorized:false};
 if(actor?.authenticated!==true||actor.confirmed!==true||actor.anonymous!==false||actor.role!=="finance"||actor.financeAuthorized!==true)return {state:"not_available"};
 const review=reason=>({state:"review",reason,products:null,...flags});
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
 const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
 const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 if(!exact(window,["mode","start","end","asOf","timezone"])||window.mode!=="simulation"||window.timezone!=="America/Sao_Paulo"||![window.start,window.end,window.asOf].every(date)||window.start>=window.end||window.end>window.asOf||(Date.parse(window.end)-Date.parse(window.start))/86400000!==7)return review("INVALID_WINDOW");
 if(!Array.isArray(catalog)||catalog.length!==32||new Set(catalog).size!==32||catalog.some(x=>typeof x!=="string"||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x)))return review("CATALOG_INVALID");
 if(!Array.isArray(rows)||rows.length>32)return review("INVENTORY_INVALID");
 const bySlug=new Map(),proofs=new Set();
 const common=["state","definition","evidenceRef","start","end","verified"];
 function blockValid(b,definition,keys){
  if(!exact(b,[...common,...keys])||b.state!=="verified_aggregate"||b.definition!==definition||b.start!==window.start||b.end!==window.end||b.verified!==true||!ref(b.evidenceRef)||proofs.has(b.evidenceRef)||!keys.every(k=>count(b[k])))return false;
  proofs.add(b.evidenceRef);return true;
 }
 const pct=(n,d)=>d===0?null:Number(BigInt(n)*10000n/BigInt(d));
 // Suppress complete related count families when either side is small.
 // A true measured zero is allowed, never infer values from other published totals.
 const small=x=>x>0&&x<10;
 const hidden=(...n)=>n.some(small);
 const noData=()=>({state:"unavailable"});
 const suppressed=()=>({state:"suppressed_small_cohort"});
 for(const r of rows){
  if(!exact(r,["slug","usage","conversion","retention","search"])||!catalog.includes(r.slug)||bySlug.has(r.slug))return review("UNKNOWN_OR_DUPLICATE_PRODUCT");
  const output={slug:r.slug,usage:noData(),conversion:noData(),retention:noData(),search:noData()};
  if(r.usage!==null){
   const b=r.usage;
   if(!blockValid(b,"distinct_opted_in_accounts_completed_free_task_v1",["openedAccounts","completedAccounts"])||b.completedAccounts>b.openedAccounts)return review("USAGE_INVALID");
   output.usage=hidden(b.openedAccounts,b.completedAccounts,b.openedAccounts-b.completedAccounts)?suppressed():{state:"measured_simulation",openedAccounts:b.openedAccounts,completedAccounts:b.completedAccounts,completionBps:pct(b.completedAccounts,b.openedAccounts)};
  }
  if(r.conversion!==null){
   const b=r.conversion;
   if(!blockValid(b,"same_eligible_account_cohort_confirmed_purchase_v1",["eligibleAccounts","confirmedPurchasers"])||b.confirmedPurchasers>b.eligibleAccounts)return review("CONVERSION_INVALID");
   output.conversion=hidden(b.eligibleAccounts,b.confirmedPurchasers,b.eligibleAccounts-b.confirmedPurchasers)?suppressed():{state:"measured_simulation",eligibleAccounts:b.eligibleAccounts,confirmedPurchasers:b.confirmedPurchasers,conversionBps:pct(b.confirmedPurchasers,b.eligibleAccounts)};
  }
  if(r.retention!==null){
   const b=r.retention;
   // Cohort is newly active accounts in previous seven days, observed in current seven days.
   if(!blockValid(b,"previous_week_new_accounts_returned_this_week_v1",["previousCohortAccounts","returnedAccounts"])||b.returnedAccounts>b.previousCohortAccounts)return review("RETENTION_INVALID");
   output.retention=hidden(b.previousCohortAccounts,b.returnedAccounts,b.previousCohortAccounts-b.returnedAccounts)?suppressed():{state:"measured_simulation",previousCohortAccounts:b.previousCohortAccounts,returnedAccounts:b.returnedAccounts,retentionBps:pct(b.returnedAccounts,b.previousCohortAccounts)};
  }
  if(r.search!==null){
   const b=r.search;
   if(!blockValid(b,"search_console_finalized_page_web_v1",["impressions","clicks"])||b.clicks>b.impressions)return review("SEARCH_INVALID");
   output.search={state:"measured_simulation",impressions:b.impressions,clicks:b.clicks,ctrBps:pct(b.clicks,b.impressions)};
  }
  bySlug.set(r.slug,output);
 }
 const products=[...catalog].sort().map(slug=>bySlug.get(slug)??{slug,usage:noData(),conversion:noData(),retention:noData(),search:noData()});
 return {state:"simulation_only",period:{start:window.start,endExclusive:window.end,timezone:window.timezone},products,coverage:{catalog:32,reportedProducts:rows.length,measuredByMetric:Object.fromEntries(["usage","conversion","retention","search"].map(k=>[k,products.filter(p=>p[k].state==="measured_simulation").length]))},crossProductUniqueAccounts:null,rankingAuthorized:false,...flags};
}

function runGrowthTests(catalog){
 const tests=[],check=(name,v)=>{if(!v)throw Error(name);tests.push(name);};
 const actor={authenticated:true,confirmed:true,anonymous:false,role:"finance",financeAuthorized:true};
 const window={mode:"simulation",start:"2026-11-30",end:"2026-12-07",asOf:"2026-12-07",timezone:"America/Sao_Paulo"};
 const block=(definition,evidenceRef,extra)=>({state:"verified_aggregate",definition,evidenceRef,start:window.start,end:window.end,verified:true,...extra});
 const row={slug:"gerar-qr-code",usage:block("distinct_opted_in_accounts_completed_free_task_v1","usage1",{openedAccounts:200,completedAccounts:150}),conversion:block("same_eligible_account_cohort_confirmed_purchase_v1","conversion1",{eligibleAccounts:100,confirmedPurchasers:12}),retention:block("previous_week_new_accounts_returned_this_week_v1","retention1",{previousCohortAccounts:50,returnedAccounts:20}),search:block("search_console_finalized_page_web_v1","search1",{impressions:1000,clicks:75})};
 const run=(over={})=>projectGrowthMetrics({actor,window,catalog,rows:[row],...over});
 const withRow=patch=>run({rows:[{...row,...patch}]});
 const p=r=>r.products.find(x=>x.slug===row.slug);
 const a=run();
 check("32 routes preserved",a.products.length===32&&a.coverage.reportedProducts===1);
 check("usage completion",p(a).usage.completionBps===7500);
 check("same-cohort conversion",p(a).conversion.conversionBps===1200);
 check("retention",p(a).retention.retentionBps===4000);
 check("organic CTR independent",p(a).search.ctrBps===750);
 check("missing metrics not zero",a.products.filter(x=>x.slug!==row.slug).every(x=>x.usage.state==="unavailable"));
 check("missing source block unavailable",p(withRow({usage:null})).usage.state==="unavailable");
 check("measured zero denominator rate undefined",p(withRow({conversion:{...row.conversion,eligibleAccounts:0,confirmedPurchasers:0}})).conversion.conversionBps===null);
 check("measured zero numerator distinct",p(withRow({conversion:{...row.conversion,confirmedPurchasers:0}})).conversion.conversionBps===0);
 check("small numerator suppressed",p(withRow({conversion:{...row.conversion,confirmedPurchasers:3}})).conversion.state==="suppressed_small_cohort");
 check("small complementary count suppressed",p(withRow({conversion:{...row.conversion,confirmedPurchasers:95}})).conversion.state==="suppressed_small_cohort");
 check("small usage cohort suppressed",p(withRow({usage:{...row.usage,openedAccounts:8,completedAccounts:7}})).usage.state==="suppressed_small_cohort");
 check("small retention suppressed",p(withRow({retention:{...row.retention,returnedAccounts:2}})).retention.state==="suppressed_small_cohort");
 check("no cross-product distinct user total",a.crossProductUniqueAccounts===null);
 check("no ranking",a.rankingAuthorized===false);
 check("no tracking activated",a.trackingEnabled===false&&!a.productionAuthorized&&!a.priceChangeAuthorized);
 check("reject content from tools",withRow({usage:{...row.usage,inputText:"private"}}).state==="review");
 check("reject raw identifier",withRow({conversion:{...row.conversion,userId:"personal"}}).state==="review");
 check("reject additional row property",withRow({email:"person@example.invalid"}).state==="review");
 check("reject inconsistent cohort",withRow({conversion:{...row.conversion,confirmedPurchasers:101}}).state==="review");
 check("reject wrong retention definition",withRow({retention:{...row.retention,definition:"all_visitors"}}).state==="review");
 check("reject preliminary SEO data",withRow({search:{...row.search,definition:"search_console_preliminary"}}).state==="review");
 check("reject impossible search CTR",withRow({search:{...row.search,clicks:1001}}).state==="review");
 check("reject unverified data",withRow({search:{...row.search,verified:false}}).state==="review");
 check("reject evidence replay",withRow({search:{...row.search,evidenceRef:"usage1"}}).state==="review");
 check("reject wrong period",withRow({usage:{...row.usage,start:"2026-11-29"}}).state==="review");
 check("reject future window",run({window:{...window,asOf:"2026-12-06"}}).state==="review");
 check("reject invalid date",run({window:{...window,start:"2026-11-31"}}).state==="review");
 check("reject production mode",run({window:{...window,mode:"production"}}).state==="review");
 check("reject unknown product",run({rows:[{...row,slug:"unknown"}]}).state==="review");
 check("reject duplicate product",run({rows:[row,row]}).state==="review");
 check("reject bad catalog",run({catalog:catalog.slice(1)}).state==="review");
 check("deny unauthorized",run({actor:{...actor,financeAuthorized:false}}).state==="not_available");
 check("deny ordinary customer",run({actor:{...actor,role:"customer"}}).state==="not_available");
 check("empty report stays unavailable",run({rows:[]}).products.every(x=>x.search.state==="unavailable"));
 check("deterministic output",JSON.stringify(run())===JSON.stringify(a));
 return {passed:tests.length,tests,example:p(a),coverage:a.coverage,scope:"synthetic aggregate projection only; no collection, consent implementation, identity or real Search Console evidence"};
}

export {STUDIO_CATALOG,projectGrowthMetrics,runGrowthTests};
console.log(JSON.stringify(runGrowthTests(STUDIO_CATALOG),null,2));
