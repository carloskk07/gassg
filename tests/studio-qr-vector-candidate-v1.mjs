import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {renderStudioQrVector} from '../scripts/studio-qr-vector-candidate-v1.mjs';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('../js/qr-generator.js',import.meta.url),'utf8'),context);
const qr=context.qrcode(0,'M');qr.addData('https://tamao.com.br/ferramentas/','Byte');qr.make();
const n=qr.getModuleCount(),matrix=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>qr.isDark(y,x)));
const svg=renderStudioQrVector(matrix,{palette:'forest',quiet:6});
assert.ok(svg.includes('viewBox="0 0 '+(n+12)+' '+(n+12)+'"'));
assert.ok(svg.includes('fill="#12382c"'));
assert.ok(!svg.includes('tamao.com.br'));
const encoded=svg.match(/<path[^>]+ d="([^"]+)"/)[1];
const cells=Array.from({length:n},()=>Array(n).fill(false));
let consumed='';
for(const m of encoded.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)){
 consumed+=m[0];const [x,y,len,back]=m.slice(1).map(Number);assert.equal(len,back);
 assert.ok(x>=6&&x+len<=n+6&&y>=6&&y<n+6);
 for(let i=0;i<len;i++){assert.equal(cells[y-6][x-6+i],false);cells[y-6][x-6+i]=true;}
}
assert.equal(consumed,encoded);assert.deepEqual(cells,matrix);
assert.throws(()=>renderStudioQrVector(matrix,{quiet:3}),/INVALID_QR_STYLE/);
assert.throws(()=>renderStudioQrVector(matrix,{palette:'"><script>'}),/INVALID_QR_STYLE/);
assert.throws(()=>renderStudioQrVector(matrix,{palette:'__proto__'}),/INVALID_QR_STYLE/);
assert.throws(()=>renderStudioQrVector([]),/INVALID_QR_SIZE/);
assert.throws(()=>renderStudioQrVector(matrix.map((r,i)=>i===0?[]:r)),/INVALID_QR_MATRIX/);
assert.throws(()=>renderStudioQrVector(matrix.map((r,i)=>i===0?r.map(()=>1):r)),/INVALID_QR_MATRIX/);
assert.throws(()=>renderStudioQrVector(Array.from({length:21},()=>Array(21).fill(false))),/EMPTY_QR_MATRIX/);
console.log('STUDIO_QR_VECTOR_CANDIDATE_OK: matrix roundtrip, quiet zone and unsafe input rejection');
