import assert from 'node:assert/strict';
import {compareStudioSaleScenarios,exportStudioSaleScenariosCsv} from '../scripts/studio-sale-scenarios-candidate-v1.mjs';
import {renderStudioCertificateBatch,packageStudioCertificateBatch} from '../scripts/studio-certificate-batch-candidate-v1.mjs';
import {renderStudioBrandedQuote,packageStudioBrandedQuote} from '../scripts/studio-branded-quote-candidate-v1.mjs';
const brand={name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:'contato@example.com'};
let count=0;for(let c=0;c<=50;c+=5)for(let p=1;p<=100;p+=3)for(const d of [0,100,5000,9999,10000])for(const f of [0,99,5000,10000]){
 const x=compareStudioSaleScenarios({unitCostCents:c,scenarios:[{id:'a',label:'A',listCents:p,discountBps:d,feeBps:f,fixedFeeCents:3}]}).scenarios[0];
 const discount=Math.floor((p*d+5000)/10000),paid=p-discount,fees=Math.ceil(paid*f/10000)+3;
 assert.equal(x.profitCents,paid-fees-c);assert.equal(x.paidCents,paid);assert.equal(x.feeCents,fees);assert.equal(x.marginBps,paid?Math.trunc((paid-fees-c)*10000/paid):null);count++;
}
const s={id:'direto',label:'=1+1',listCents:10000,discountBps:1000,feeBps:500,fixedFeeCents:100};
const scenario={unitCostCents:8000,scenarios:[s]};
const res=compareStudioSaleScenarios(scenario).scenarios[0];assert.equal(res.paidCents,9000);assert.equal(res.feeCents,550);assert.equal(res.profitCents,450);assert.equal(res.marginBps,500);
assert.ok(exportStudioSaleScenariosCsv(scenario).includes("\"'=1+1\""));
for(const invalid of [{...scenario,unitCostCents:-1},{...scenario,scenarios:[s,s]},{...scenario,scenarios:[{...s,feeBps:10001}]},{...scenario,scenarios:[{...s,listCents:0}]}])assert.throws(()=>compareStudioSaleScenarios(invalid));
async function readStoredZip(blob){
 assert.equal(blob.type,'application/zip');const raw=new Uint8Array(await blob.arrayBuffer()),v=new DataView(raw.buffer),out=new Map();let at=0;
 while(v.getUint32(at,true)===0x04034b50){
  assert.equal(v.getUint16(at+8,true),0);const size=v.getUint32(at+18,true),n=v.getUint16(at+26,true),extra=v.getUint16(at+28,true),start=at+30+n+extra;
  const name=new TextDecoder().decode(raw.slice(at+30,at+30+n)),bytes=raw.slice(start,start+size);
  assert.ok(!out.has(name));let crc=0xffffffff;for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc&1)?(0xedb88320^(crc>>>1)):(crc>>>1);}
  assert.equal((crc^0xffffffff)>>>0,v.getUint32(at+14,true));out.set(name,new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes));at=start+size;
 }
 assert.equal(v.getUint32(at,true),0x02014b50);return out;
}
const input={brand,event:'Oficina & estudo',date:'2028-02-29',issuer:'Organizador',participants:Array.from({length:100},(_,i)=>({id:'p'+i,name:i===0?'<script>Maria</script>':'Maria '+i}))};
const cert=renderStudioCertificateBatch(input);assert.equal(cert.length,100);assert.equal(new Set(cert.map(x=>x.name)).size,100);assert.match(cert[0].content,/&lt;script&gt;Maria&lt;\/script&gt;/);assert.doesNotMatch(cert[0].content,/<script>/);assert.match(cert[0].content,/29\/02\/2028/);assert.match(cert[99].content,/Maria 99/);
const packed=await packageStudioCertificateBatch(input),entries=await readStoredZip(packed.zip);assert.equal(entries.size,100);assert.equal(entries.get(cert[0].name),cert[0].content);
for(const invalid of [{...input,date:'2027-02-29'},{...input,participants:[input.participants[0],input.participants[0]]},{...input,participants:[{id:'../x',name:'X'}]},{...input,participants:[...input.participants,{id:'p100',name:'X'}]}])assert.throws(()=>renderStudioCertificateBatch(invalid));
const quote={brand,reference:'ORC-01',customer:'Cliente <teste>',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'Entrega & revisão',items:[{id:'x',label:'Produto A',unitCents:1000,quantity:2,discountBps:1000},{id:'y',label:'=2+2',unitCents:500,quantity:1,discountBps:0}]};
const q=renderStudioBrandedQuote(quote);assert.deepEqual(q.totals,{grossCents:2500,savingsCents:200,netCents:2300});assert.match(q.html,/Cliente &lt;teste&gt;/);assert.match(q.html,/Entrega &amp; revisão/);assert.doesNotMatch(q.html,/<teste>/);assert.ok(q.csv.includes("\"'=2+2\""));
const qp=await packageStudioBrandedQuote(quote),qfiles=await readStoredZip(qp.zip);assert.equal(qfiles.size,2);assert.equal(qfiles.get('orcamento.html'),q.html);assert.equal(qfiles.get('itens.csv'),q.csv);
for(const bad of [{...quote,validUntil:'2026-12-09'},{...quote,issued:'2026-02-30'},{...quote,conditions:'a\nb'},{...quote,items:[]}])assert.throws(()=>renderStudioBrandedQuote(bad));
const styles=['classic','editorial','minimal'];const certStyles=new Set(),quoteStyles=new Set();
for(const style of styles){
 const x=renderStudioCertificateBatch({...input,participants:input.participants.slice(0,1)},{style})[0];
 assert.ok(x.content.includes('data-studio-style="'+style+'"'));assert.match(x.content,/297mm/);assert.match(x.content,/Maria/);certStyles.add(x.content);
 const y=renderStudioBrandedQuote(quote,{style});assert.ok(y.html.includes('<body class="'+style+'">'));assert.deepEqual(y.totals,q.totals);assert.equal(y.csv,q.csv);quoteStyles.add(y.html);
 const z=await packageStudioBrandedQuote(quote,{style});assert.equal((await readStoredZip(z.zip)).get('orcamento.html'),y.html);
}
assert.equal(certStyles.size,3);assert.equal(quoteStyles.size,3);
assert.throws(()=>renderStudioCertificateBatch(input,{style:'__proto__'}));assert.throws(()=>renderStudioBrandedQuote(quote,{style:'<script>'}));
console.log('STUDIO_PROFESSIONAL_PRODUCTION_OK: '+count+' arithmetic cases; 100 certificates and branded quote ZIP/CRC verified');
