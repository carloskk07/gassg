import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MONEY_PRODUCTS} from '../scripts/studio-money-catalog-v1.mjs';
import {STUDIO_OFFLINE_PACKAGES} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
import {offlineDefinition} from '../scripts/studio-offline-tools-v1.mjs';
import {offlineHelpers,runOffline,sheetText} from '../scripts/studio-offline-core-v1.mjs';
import {prepareStudioOfflinePackage} from '../scripts/studio-offline-package-v1.mjs';
import {commitRecoverableStudioPackage,recoverStudioPackage} from '../scripts/studio-sector-package-recovery-candidate-v1.mjs';

const sql=readFileSync(new URL('../scripts/studio-money-extras-v1.sql',import.meta.url),'utf8');
const prices=JSON.parse(sql.split("prices constant jsonb:='")[1].split("'::jsonb")[0]);
const hash=(bytes,type='hex')=>createHash('sha256').update(bytes).digest(type);
const helper=offlineHelpers();
const run=(slug,rows,options)=>{
 const definition=offlineDefinition(slug);
 return runOffline(definition,rows||definition.sample,options||definition.options.map(o=>o[1]),helper);
};
assert.equal(STUDIO_OFFLINE_PACKAGES.length,30);
assert.equal(Object.keys(prices).length,30);
for(const spec of STUDIO_OFFLINE_PACKAGES){
 const {productKey,sector}=spec,tool=offlineDefinition(sector);
 const product=MONEY_PRODUCTS.find(p=>p.key===productKey);
 assert.equal(product.slug,sector);assert.equal(product.cents,prices[productKey]);assert.equal(product.durationDays,30);
 const result=run(sector);
 assert.ok(result.rows.every(row=>row.length===result.headers.length));
 assert.doesNotMatch(JSON.stringify(result),/NaN|Infinity|undefined/);
 assert.throws(()=>run(sector,[]));assert.throws(()=>run(sector,[['incomplete']]));
 assert.throws(()=>run(sector,Array(501).fill(tool.sample[0])));
 const input={tool:sector};
 await assert.rejects(prepareStudioOfflinePackage(productKey,{...input,contacts:'forbidden'}),/MISMATCH/);
 await assert.rejects(prepareStudioOfflinePackage(productKey,{tool:'other'}),/MISMATCH/);
 const orderId=crypto.randomUUID(),ownerId=crypto.randomUUID(),expected={id:orderId,ownerId,productKey};
 const request={orderId,ownerId,productKey,enabled:true,consent:true,input};
 let saved=null,commits=0,reversedCents=0,receiptState='pending';
 const deps={
  loadContext:async()=>({expected,receiptState,reversedCents,grantState:saved?'active':'absent'}),
  commit:async args=>{
   assert.equal(args.p_order,orderId);assert.equal(args.p_owner,ownerId);assert.equal(args.p_product,productKey);assert.equal(args.p_files,1);
   const entry={sha256:args.p_sha,payload:args.p_payload};commits++;
   if(saved){assert.deepEqual(saved,entry);return 'replayed';}saved=entry;return 'delivered';
  }
 };
 const deliver=(patch={})=>commitRecoverableStudioPackage({...request,...patch},deps);
 assert.equal((await deliver({enabled:false})).kind,'disabled');
 assert.equal((await deliver({consent:false})).kind,'consent_required');
 assert.equal((await deliver()).kind,'blocked');assert.equal(commits,0);
 receiptState='confirmed';
 assert.equal((await deliver({ownerId:crypto.randomUUID()})).kind,'unavailable');
 const pack=await deliver();
 assert.equal(pack.kind,'delivered');assert.equal((await deliver()).kind,'replayed');
 const zip=Buffer.from(await pack.package.files[0].blob.arrayBuffer());
 assert.ok(zip.length<=1048576);
 const entries=new Map();let off=0;
 while(zip.readUInt32LE(off)===0x04034b50){
  const length=zip.readUInt32LE(off+18),nameLength=zip.readUInt16LE(off+26);
  const start=off+30+nameLength;
  entries.set(zip.subarray(off+30,start).toString(),zip.subarray(start,start+length));off=start+length;
 }
 assert.equal(entries.size,2);
 const proof=JSON.parse(entries.get('integridade.json').toString()),html=entries.get(proof.file);
 assert.equal(proof.productKey,productKey);assert.equal(proof.sha256,hash(html));
 const page=html.toString(),script=page.match(/<script>([\s\S]+)<\/script>/)[1];
 assert.ok(page.includes("script-src 'sha256-"+hash(script,'base64')+"'"));
 assert.match(page,/connect-src 'none'/);
 assert.doesNotMatch(script,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|eval)\b|\.innerHTML/);
 const recovered=await recoverStudioPackage(request,{load:async()=>saved});
 assert.equal(recovered.kind,'recovered');assert.equal(recovered.package.sha256,pack.package.sha256);
 const corrupt=structuredClone(saved);corrupt.payload.files[0]='AAAA';
 assert.equal((await recoverStudioPackage(request,{load:async()=>corrupt})).kind,'review');
 reversedCents=1;assert.equal((await deliver()).kind,'blocked');assert.equal(commits,2);
}
assert.deepEqual(helper.split(100,[1,1,1]),[34,33,33]);
assert.deepEqual(run('ratear-desconto',[['A','Um','1','0,01'],['A','Dois','1','0,01']]).rows.map(v=>v.at(-1)),['R$ 0,99','R$ 1,00']);
assert.throws(()=>run('ratear-desconto',[['A','Um','1','2']]));
assert.equal(run('dividir-conta',[['A','0,01'],['a','0,02'],['B','0,08']],['0,01','10']).summary,'Fechamento da conta · R$ 0,13');
assert.equal(run('comparar-embalagens').rows[0][0],'Marca A');
assert.equal(run('ajustar-receita').rows.at(-1)[2],'R$ 2,64');
assert.equal(run('calcular-prazo').rows[0].at(-1),'10/03/2027');
assert.equal(run('contar-dias',null,['Equipe A','04/03/2027','07/03/2027']).rows[0][5],2);
assert.equal(run('calcular-idade').rows[0][0],'28/02/2027');
assert.throws(()=>helper.date('29/02/2027'));
assert.equal(run('somar-horas',[['Área','01/02/2027','23:45','00:30','10']]).rows[0].at(-1),'0h35');
assert.throws(()=>run('somar-horas',[['X','01/02/2027','08:00','10:00','0'],['X','01/02/2027','09:00','11:00','0']]));
assert.match(run('criar-evento-ics').file.text,/RRULE:FREQ=WEEKLY;COUNT=4\r\nBEGIN:VALARM\r\nTRIGGER:-PT15M/);
assert.match(run('criar-contato-vcf').file.text,/TEL;TYPE=CELL:\+5511999990000/);
assert.throws(()=>run('criar-contato-vcf',[['X\nEND:VCARD','5599999999','*']]));
assert.equal(helper.contrast('#ffffff','#000000'),21);
assert.ok(helper.contrast(run('verificar-contraste').rows[0][5],'#FFFFFF')>=4.5);
assert.match(run('gerar-link-utm').rows[0][3],/\?item=2&utm_source=rede.*#inicio$/);
assert.throws(()=>run('gerar-link-utm',[['javascript:void(0)','a','b','c']]));
assert.equal(run('remover-duplicados').clean.length,3);
assert.equal(run('comparar-listas').rows[1].at(-1),'Ausente');
assert.equal(run('calcular-quantidade-revestimento').rows[0][3],5);
assert.equal(run('gerenciar-despesas').rows[1].at(-1),'R$ 20,00');
assert.equal(run('registrar-vendas').rows[0].at(-2),'R$ 46,00');
assert.match(sheetText([['=1+1','@nome']]),/"'=1\+1";"'@nome"/);
console.log('STUDIO_OFFLINE_OK · 30 ferramentas, integridade, consentimento, replay e recuperação.');
