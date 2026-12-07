// Reproduction runner for the private commercial baseline.
// Node >= 22. No production integration or release authority.
// Run: node studio-commercial-consolidated-regression.mjs
// Verify the pinned source bytes before evaluating any module.
// Run in an isolated working copy with no production credentials.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const SPECS=[
  [
    "studio-premium-bundle-quote-simulation.mjs",
    "dffb5ba88c2dcb846e05587808aea4eb7e527534",
    "runSelfTests",
    27,
    66
  ],
  [
    "studio-premium-cart-simulation.mjs",
    "412c436dbab99997f676e9b45d0dd558b3f32ff0",
    "runCartSelfTests",
    42,
    0
  ],
  [
    "studio-premium-bundle-delivery-simulation.mjs",
    "5c88d7fb03232a0f73e973a84fe559368f3b98eb",
    "runDeliverySelfTests",
    36,
    1089
  ],
  [
    "studio-premium-daily-distribution-simulation.mjs",
    "c5dc953dffa20d2b6b1b6553755dadc7df1e6ab9",
    "runDistributionSelfTests",
    40,
    451
  ],
  [
    "studio-fiscal-evidence-statement-simulation.mjs",
    "1c53b4c66b7b37eb5fb5fdd48ac52d428dd600dc",
    "runFiscalSelfTests",
    34,
    143
  ],
  [
    "studio-premium-integrated-finance-test.mjs",
    "7b454f3e25040dcb68cd7454711df8137aa8aeae",
    "runIntegratedFinanceTests",
    28,
    0
  ],
  [
    "studio-admin-finance-projection-simulation.mjs",
    "e49d2f463a251109904a9b5098115fd70639715d",
    "runAdminSelfTests",
    26,
    0
  ],
  [
    "studio-admin-product-economics-simulation.mjs",
    "14e23c5c5cdf99d743cefbfd7dcffac537c56a1d",
    "runProductTests",
    25,
    0
  ],
  [
    "studio-admin-growth-metrics-simulation.mjs",
    "c7016fba32803411e3680ca2d4ae1ffae5532207",
    "runGrowthTests",
    36,
    0
  ],
  [
    "studio-admin-recommendations-simulation.mjs",
    "7ad82764ba14254c5ec23b838d29c63781eb3578",
    "runRecommendationTests",
    26,
    0
  ]
];
const requireOk=(ok,msg)=>{if(!ok)throw Error(msg);};
const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
async function main(){
 const verified=[];
 for(const [file,expected] of SPECS){
  const url=new URL(file,import.meta.url);
  const bytes=await readFile(url);
  requireOk(gitBlob(bytes)===expected,'Source differs: '+file);
  verified.push({file,gitBlob:expected,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const modules=Object.create(null),suites=[];
 // Existing modules have test-only top-level console output. Retain it on stderr,
 // leaving stdout available for one structured result.
 const log=console.log;
 try{
  console.log=(...args)=>console.error(...args);
  for(const [file,blob,testName,expected,expectedExtra] of SPECS){
   const m=await import(new URL(file,import.meta.url).href);
   for(const [key,value] of Object.entries(m)){
    requireOk(!Object.hasOwn(modules,key),'Duplicate exported symbol: '+key);
    modules[key]=value;
   }
   const arg=testName==='runGrowthTests'?modules.STUDIO_CATALOG:modules;
   const r=await m[testName](arg);
   const passed=r.passed??r.tests.length;
   const extra=(r.oracleCases??0)+(r.allocationCases??0)+(r.gridCases??0);
   requireOk(passed===expected&&r.tests.length===expected&&new Set(r.tests).size===expected,'Unexpected checks: '+file);
   requireOk(extra===expectedExtra,'Unexpected additional scenarios: '+file);
   suites.push({file,gitBlob:blob,passed,additionalScenarios:extra});
  }
 }finally{console.log=log;}
 const passed=suites.reduce((s,r)=>s+r.passed,0);
 const additionalScenarios=suites.reduce((s,r)=>s+r.additionalScenarios,0);
 requireOk(passed===320&&additionalScenarios===1749,'Unexpected totals');
 console.log(JSON.stringify({state:'synthetic_regression_passed',node:process.version,verified,suites,passed,additionalScenarios,browserAcceptance:'not_established',persistentTransactions:'not_established',realPaymentEvidence:'not_established',productionAuthorized:false},null,2));
}
main().catch(e=>{console.error('REGRESSION FAILED:',e.message);process.exitCode=1;});
