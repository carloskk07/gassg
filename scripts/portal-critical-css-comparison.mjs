import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {compactReleasedCssComments,customerCriticalLayoutCss} from './build-live-portals.mjs';

// Compare the two exact stylesheet variants on the same runner, same local
// disposable build, alternating order. Never change source CSS or production.
const target=path.resolve('dist/live-portals/customer/css/marketing-premium.css');
const original=fs.readFileSync('css/marketing-premium.css','utf8');
const late=fs.readFileSync('css/public-ux.css','utf8');
const baseline=compactReleasedCssComments(original);
const candidate=compactReleasedCssComments(original+'\n'+customerCriticalLayoutCss(late));
const installed=fs.readFileSync(target,'utf8');
assert.equal(installed,candidate,'Expected exact candidate stylesheet in disposable build');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-css-compare-'));
const samples={baseline:[],candidate:[]};
try{
 for(const pair of [['baseline','candidate'],['candidate','baseline'],['baseline','candidate']]){
  for(const variant of pair){
   fs.writeFileSync(target,variant==='baseline'?baseline:candidate,'utf8');
   const report=path.join(temp,variant+'.json');
   const run=spawnSync(process.execPath,['scripts/portal-mobile-performance.mjs'],{
    env:{...process.env,TAMAO_PERF_CUSTOMER_ONLY:'1',TAMAO_PERF_REPORT:report},
    encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024
   });
   if(run.error||run.status!==0)throw Error('Local comparison failed: '+variant+' '+String(run.error||run.stderr||run.status).slice(0,1500));
   const {portals}=JSON.parse(fs.readFileSync(report,'utf8'));
   assert.equal(portals.length,1);const p=portals[0];assert.equal(p.role,'customer');
   for(const k of ['cls','lcpMs','fcpMs','blockingMs','localResourceTransferBytes'])assert.ok(Number.isFinite(p[k])&&p[k]>=0,k);
   samples[variant].push({cls:p.cls,lcpMs:p.lcpMs,fcpMs:p.fcpMs,blockingMs:p.blockingMs,transferBytes:p.localResourceTransferBytes,
    largestLayoutShifts:p.largestLayoutShifts});
  }
 }
}finally{
 fs.writeFileSync(target,installed,'utf8');
 fs.rmSync(temp,{recursive:true,force:true});
}
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const summary=Object.fromEntries(Object.entries(samples).map(([variant,rows])=>[variant,{
 count:rows.length,medianCls:median(rows.map(x=>x.cls)),maxCls:Math.max(...rows.map(x=>x.cls)),
 aboveClsTarget:rows.filter(x=>x.cls>0.1).length,medianLcpMs:median(rows.map(x=>x.lcpMs)),
 medianFcpMs:median(rows.map(x=>x.fcpMs)),medianBlockingMs:median(rows.map(x=>x.blockingMs)),
 medianTransferBytes:median(rows.map(x=>x.transferBytes))
}]));
const report={schemaVersion:1,kind:'paired-local-critical-css-comparison',limitations:['Three samples per variant, not real-user field data','Identical local network and CPU settings; no external requests','Alternating order; residual runner variability remains'],summary,samples};
fs.writeFileSync('dist/portal-critical-css-comparison.json',JSON.stringify(report,null,2)+'\n');
console.log('STUDIO_HOME_CSS_COMPARISON '+JSON.stringify(summary));
