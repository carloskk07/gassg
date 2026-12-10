import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {compareStudioDiscounts,exportStudioDiscountCsv} from '../scripts/studio-discount-batch-candidate-v1.mjs';
import {renderStudioQrPrintSheet} from '../scripts/studio-qr-print-sheet-candidate-v1.mjs';
let count=0;
for(let c=0;c<=100;c++)for(let q=1;q<=5;q++)for(const rate of [0,1,500,1250,3333,5000,9999,10000]){
 const a=compareStudioDiscounts([{id:'x',label:'A',unitCents:c,quantity:q,discountBps:rate}]).items[0];
 assert.equal(a.savingsCents,Math.floor((c*q*rate+5000)/10000));assert.equal(a.grossCents,a.netCents+a.savingsCents);count++;
}
const base={id:'a',label:'=1+1',unitCents:999,quantity:3,discountBps:1250};
const r=compareStudioDiscounts([base,{...base,id:'b',label:'B; "teste"',discountBps:10000}]);
assert.equal(r.totals.grossCents,5994);assert.equal(r.totals.savingsCents,3372);assert.equal(r.totals.netCents,2622);
const csv=exportStudioDiscountCsv([base,{...base,id:'b',label:'B; "teste"'}]);
assert.ok(csv.includes("\"'=1+1\""));assert.ok(csv.includes('"B; ""teste"""'));assert.ok(csv.includes('9,99;12,50'));
for(const rows of [[],[base,base],[{...base,unitCents:1.5}],[{...base,discountBps:10001}],[{...base,label:'x\ny'}],Array.from({length:101},(_,i)=>({...base,id:String(i)}))])assert.throws(()=>compareStudioDiscounts(rows));
const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('../js/qr-generator.js',import.meta.url),'utf8'),ctx);
const qr=ctx.qrcode(0,'M');qr.addData('https://tamao.com.br','Byte');qr.make();
const n=qr.getModuleCount(),matrix=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>qr.isDark(y,x)));
const labels=Array.from({length:24},(_,i)=>({id:String(i),label:i===0?'<teste> & "A"':'Item '+i,matrix}));
const sheets=renderStudioQrPrintSheet(labels,{columns:3});
assert.equal(sheets.files.length,2);assert.equal(sheets.capacity,18);assert.equal(sheets.labelCount,24);
assert.equal(sheets.files.map(s=>(s.match(/<path /g)||[]).length).reduce((a,b)=>a+b),24);
assert.match(sheets.files[0],/width="210mm" height="297mm"/);assert.match(sheets.files[0],/&lt;teste&gt; &amp; &quot;A&quot;/);assert.doesNotMatch(sheets.files[0],/<teste>/);
for(const bad of [[],[labels[0],labels[0]],[{...labels[0],label:'a'.repeat(29)}],[{...labels[0],matrix:[]}],[{...labels[0],matrix:Array.from({length:177},()=>Array(177).fill(true))}]])assert.throws(()=>renderStudioQrPrintSheet(bad));
assert.throws(()=>renderStudioQrPrintSheet(labels,{columns:5}));
console.log('STUDIO_MICRO_MOTORS_OK: '+count+' discount cases, CSV safety, QR label pagination and input guards');
