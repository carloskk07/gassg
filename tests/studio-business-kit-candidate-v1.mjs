import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {packageStudioBusinessKit} from '../scripts/studio-business-kit-candidate-v1.mjs';
const input={brand:{name:'Café & Arte',initials:'CA',tagline:'Feito com cuidado',primary:'#124a37',accent:'#e9b65a',contact:''},quote:{reference:'ORC-001',customer:'Cliente EXCLUSIVO 719',issued:'2026-12-10',validUntil:'2026-12-20',conditions:'Entrega & revisão',items:[{id:'a',label:'Produto',unitCents:10000,quantity:2,discountBps:1000}]},sales:{unitCostCents:5000,scenarios:[{id:'v',label:'CUSTO CONFIDENCIAL 829',listCents:10000,discountBps:1000,feeBps:500,fixedFeeCents:100}]},style:'editorial'};
async function unpack(p){
 const raw=new Uint8Array(await p.zip.arrayBuffer()),view=new DataView(raw.buffer),entries=new Map();let at=0;
 while(view.getUint32(at,true)===0x04034b50){
  const n=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),size=view.getUint32(at+18,true),start=at+30+n+extra;
  const name=new TextDecoder().decode(raw.slice(at+30,at+30+n));assert.ok(!entries.has(name));entries.set(name,raw.slice(start,start+size));at=start+size;
 }
 assert.equal(view.getUint32(at,true),0x02014b50);assert.equal(entries.size,p.files.length);
 assert.deepEqual(JSON.parse(new TextDecoder().decode(entries.get('integridade.json'))),p.manifest);
 for(const e of p.manifest.files){const bytes=entries.get(e.name);assert.equal(bytes.length,e.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),e.sha256);}
 return new Map([...entries].map(([k,v])=>[k,new TextDecoder('utf-8',{ignoreBOM:true}).decode(v)]));
}
for(const style of ['classic','editorial','minimal']){
 const r=await packageStudioBusinessKit({...input,style});assert.equal(r.packages.length,3);assert.deepEqual(r.totals,{grossCents:20000,savingsCents:2000,netCents:18000});
 const [marketing,customer,internal]=r.packages;
 assert.deepEqual(r.packages.map(p=>p.audience),['marketing','customer','internal']);
 assert.deepEqual(r.packages.map(p=>p.files.length),[8,2,4]);
 const [m,c,i]=await Promise.all([unpack(marketing),unpack(customer),unpack(internal)]);
 const all=m=>[...m.values()].join('\n');
 assert.doesNotMatch(all(m),/Cliente EXCLUSIVO 719|CUSTO CONFIDENCIAL 829/);
 assert.match(c.get('orcamento.html'),/Cliente EXCLUSIVO 719/);
 assert.doesNotMatch(all(c),/CUSTO CONFIDENCIAL 829|precificacao-interna/);
 assert.match(i.get('precificacao-interna.html'),/CUSTO CONFIDENCIAL 829/);
 assert.match(i.get('precificacao-interna.html'),/Confidencial/);
 assert.match(i.get('precificacao-interna.csv'),/34,50|3.450,00/);
 assert.match(await r.guide.text(),/não encaminhe ao cliente/i);
 assert.equal(JSON.parse(m.get('identidade.json')).name,input.brand.name);
 assert.ok(Object.isFrozen(r.packages));
}
for(const bad of [{...input,style:'__proto__'},{...input,quote:{...input.quote,brand:input.brand}},{...input,sales:{...input.sales,unitCostCents:-1}},{...input,extra:true}])await assert.rejects(()=>packageStudioBusinessKit(bad));
console.log('STUDIO_BUSINESS_KIT_OK: three styles, three separated audiences, actual ZIP contents, independent SHA-256, totals and confidentiality checks');
