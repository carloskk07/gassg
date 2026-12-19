import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';

// Disposable customer bundle only. Compare one HTML hint, not two builds.
assert.equal(process.env.TAMAO_PERF_TRANSPORT,'gzip');
assert.equal(process.env.TAMAO_PERF_BASE,'http://127.0.0.1:4187/');
const target=path.resolve('dist/live-portals/customer/index.html');
const installed=fs.readFileSync(target,'utf8');
const hints=installed.match(/^[ \t]*<link rel="preload" as="style" href="\.\/css\/public-ux\.css\?v=[^"\s]+" \/>\r?\n/gm)||[];
assert.equal(hints.length,1,'Expected one versioned customer preload hint');
const baseline=installed.replace(hints[0],'');
assert.ok(!baseline.includes(hints[0]));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-preload-compare-'));
const pairs=[];
let settings;
try{
 for(const order of [['baseline','candidate'],['candidate','baseline'],['candidate','baseline'],['baseline','candidate']]){
  const pair={order};
  for(const variant of order){
   fs.writeFileSync(target,variant==='baseline'?baseline:installed,'utf8');
   const report=path.join(temp,variant+'.json');
   fs.rmSync(report,{force:true});
   const run=spawnSync(process.execPath,['scripts/portal-mobile-performance.mjs'],{
    env:{...process.env,TAMAO_PERF_CUSTOMER_ONLY:'1',TAMAO_PERF_REPORT:report},
    encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024
   });
   if(run.error||run.status!==0)throw Error('Preload comparison failed: '+variant+' '+String(run.error||run.stderr||run.status).slice(0,2000));
   const data=JSON.parse(fs.readFileSync(report,'utf8'));
   assert.equal(data.transport,'gzip');
   assert.equal(data.serviceWorkerRegistrationExcluded,true);
   const config={viewport:data.viewport,network:data.network,cpuSlowdown:data.cpuSlowdown};
   if(settings)assert.deepEqual(config,settings);else settings=config;
   assert.equal(data.portals.length,1);
   const p=data.portals[0];assert.equal(p.role,'customer');
   assert.ok(p.compressedResources>0);
   const css=[...p.largestLocalAssets,...p.latestLocalAssets].find(a=>a.path==='/customer/css/public-ux.css');
   const applied=p.layoutTimeline.find(e=>e.kind==='style-loaded'&&e.detail==='/customer/css/public-ux.css');
   assert.ok(css&&applied,'Public CSS must be fetched and applied in both variants');
   const row={lcpMs:p.lcpMs,fcpMs:p.fcpMs,cls:p.cls,blockingMs:p.blockingMs,transferBytes:p.localResourceTransferBytes,
    cssStartMs:css.startMs,cssEndMs:css.endMs,cssAppliedMs:applied.atMs,cssDecodedBytes:css.decodedBytes,overflow:p.horizontalOverflow};
   for(const [key,value] of Object.entries(row))assert.ok(Number.isFinite(value)&&value>=0,key);
   pair[variant]=row;
  }
  assert.equal(pair.baseline.cssDecodedBytes,pair.candidate.cssDecodedBytes);
  pairs.push(pair);
 }
}finally{
 fs.writeFileSync(target,installed,'utf8');
 fs.rmSync(temp,{recursive:true,force:true});
}
const median=xs=>{const s=xs.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2};
const keys=Object.keys(pairs[0].baseline);
const summarize=variant=>Object.fromEntries(keys.map(k=>[k,median(pairs.map(p=>p[variant][k]))]));
const summary={baseline:summarize('baseline'),candidate:summarize('candidate'),
 pairedMedianDelta:Object.fromEntries(keys.map(k=>[k,median(pairs.map(p=>p.candidate[k]-p.baseline[k]))])),
 lcpWins:pairs.filter(p=>p.candidate.lcpMs<p.baseline.lcpMs).length,
 maxCls:{baseline:Math.max(...pairs.map(p=>p.baseline.cls)),candidate:Math.max(...pairs.map(p=>p.candidate.cls))}};
const result={schemaVersion:1,kind:'paired-local-gzip-public-style-preload',settings,
 limitations:['Four pairs, balanced order; not field data or statistical proof','Same disposable bundle, one HTML preload hint differs; local gzip, no external requests','Cold cache and storage per sample; service worker registration excluded'],summary,pairs};
fs.writeFileSync('dist/portal-public-style-preload-comparison.json',JSON.stringify(result,null,2)+'\n');
console.log('TAMAO_PUBLIC_STYLE_PRELOAD_COMPARISON '+JSON.stringify(summary));
