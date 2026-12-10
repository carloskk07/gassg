import assert from 'node:assert/strict';
import {studioBrandProfile,renderStudioBrandKit} from '../scripts/studio-brand-kit-candidate-v1.mjs';
import {planStudioBatchExports} from '../scripts/studio-batch-export-plan-candidate-v1.mjs';
const sample={name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:'contato@example.com'};
const assets=renderStudioBrandKit(sample);assert.equal(assets.length,7);assert.equal(new Set(assets.map(x=>x.name)).size,7);
assert.match(assets[1].content,/Café &amp; Arte/);assert.equal(JSON.parse(assets[6].content).primary,'#124a37');
assert.deepEqual(assets,renderStudioBrandKit(sample));assert.ok(Object.isFrozen(assets));
const dangerous=renderStudioBrandKit({...sample,name:'<script>alert(1)</script>',tagline:'" & < >'});
for(const x of dangerous.filter(x=>x.mime==='image/svg+xml'))assert.doesNotMatch(x.content,/<script>|onload=|<foreignObject/);
for(const patch of [{primary:'url(https://example.com)'},{accent:'#fff'},{initials:'A!'},{name:''},{contact:'x\ny'},{name:'x\u202ey'},{name:'a'.repeat(49)},{extra:1}])assert.throws(()=>studioBrandProfile({...sample,...patch}));
const lum=c=>c.slice(1).match(/../g).map(x=>{const n=parseInt(x,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
let count=0;
for(let r=0;r<=255;r+=17)for(let g=0;g<=255;g+=17)for(let b=0;b<=255;b+=17){const c='#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('');const p=studioBrandProfile({...sample,primary:c});const l=lum(c),k=lum(p.primaryInk);assert.ok((Math.max(l,k)+.05)/(Math.min(l,k)+.05)>=4.5);count++}
const p={id:'story',width:1080,height:1920,mode:'cover',format:'jpeg'},i={id:'photo',width:2000,height:1000,bytes:100000};
const plan=planStudioBatchExports([p],[i]);assert.equal(plan.jobs[0].name,'001-photo-story.jpg');assert.equal(plan.jobs[0].drawWidth,3840);assert.equal(plan.jobs[0].x,-1380);assert.equal(plan.jobs[0].y,0);assert.equal(plan.totalPixels,2073600);assert.equal(plan.execution,'sequential');
for(const w of [64,256,1080,1920])for(const h of [64,256,1080,1920])for(const mode of ['contain','cover'])for(const [iw,ih] of [[100,200],[200,100],[100,100],[4000,100]]){const q=planStudioBatchExports([{...p,width:w,height:h,mode}],[{...i,width:iw,height:ih}]).jobs[0];assert.ok(Math.abs(q.drawWidth/q.drawHeight-iw/ih)<1e-8);assert.ok(mode==='contain'?q.drawWidth<=w+1e-7&&q.drawHeight<=h+1e-7:q.drawWidth>=w-1e-7&&q.drawHeight>=h-1e-7);count+=2;}
for(const [ps,is] of [[[],[i]],[[p,p],[i]],[[p],[i,i]],[[{...p,id:'../x'}],[i]],[[{...p,width:4096,height:4096}],[i]],[[p],[{...i,bytes:16000001}]],[[p],Array.from({length:3},(_,n)=>({...i,id:'i'+n,bytes:16000000}))],[[{...p,width:4000,height:3000}],Array.from({length:9},(_,n)=>({...i,id:'i'+n}))]])assert.throws(()=>planStudioBatchExports(ps,is));
console.log('STUDIO_BRAND_AND_BATCH_PLAN_OK: '+count+' contrast/geometry assertions; no payment or delivery');
