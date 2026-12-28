import '../scripts/studio-offline-assets-build-v1.mjs';
import './fiscal-2027.mjs';
import {tools as fiscalTools} from '../scripts/fiscal/catalog.mjs';
import {editions} from '../scripts/studio-offline-catalog-v1.mjs';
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
assert.equal(STUDIO_OFFLINE_PACKAGES.length,118);
assert.equal(editions.size,68);
assert.equal(Object.keys(prices).length,50);
const upgrade=readFileSync(new URL('../scripts/studio-money-editions-v1.sql',import.meta.url),'utf8');
const next=JSON.parse(upgrade.split("prices constant jsonb:='")[1].split("'::jsonb")[0]);
assert.equal(Object.keys(next).length,68);
Object.assign(prices,next);assert.equal(Object.keys(prices).length,118);
for(const spec of STUDIO_OFFLINE_PACKAGES){
 const {productKey,sector}=spec,tool=offlineDefinition(sector);
 const product=MONEY_PRODUCTS.find(p=>p.key===productKey);
 assert.equal(product.slug,sector);assert.equal(product.cents,prices[productKey]);assert.equal(product.durationDays,30);
 if(tool){
 const result=run(sector);
 assert.ok(result.rows.every(row=>row.length===result.headers.length));
 assert.doesNotMatch(JSON.stringify(result),/NaN|Infinity|undefined/);
 assert.throws(()=>run(sector,[]));assert.throws(()=>run(sector,[['incomplete']]));
 assert.throws(()=>run(sector,Array(501).fill(tool.sample[0])));
 }else{
  assert.ok(editions.has(sector));assert.ok(next[productKey]);
 }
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
 assert.equal(page.includes('id="fiscal-bonus"'),fiscalTools.some(t=>productKey==='studio_micro_'+t.extra.replaceAll('-','_')),productKey);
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
assert.equal(run('calcular-churrasco').rows.filter(r=>r[1]==='Total').length,3);
assert.equal(run('calcular-combustivel',[['Teste','260','13','5,959','1']]).rows[0][6],'R$ 120,18');
assert.equal(run('calcular-consumo-energia-eletrica',[['Lâmpada','1000','60','1','1']]).rows[0][2],'R$ 0,70');
assert.equal(run('calcular-consumo-gas',[['Teste','100','60','10']],['13','130']).rows[0][2],'R$ 10,00');
assert.equal(run('calcular-custo-por-quilometro').rows[0].at(-1),'R$ 2,0100');
assert.equal(run('contar-palavras').rows.find(r=>r[0]==='cedo').at(-1),1);
assert.deepEqual(run('converter-unidades').rows[0].slice(-3),['1609,344','m','Exato']);
assert.equal(run('converter-unidades',[['Área','1','m²','cm²']]).rows[0][3],'10000');
assert.equal(run('converter-unidades',[['Tempo','1','min','h']]).rows[0].at(-1),'Arredondado');
assert.throws(()=>run('converter-unidades',[['Dimensão','1','kg','m']]));
assert.equal(run('gerar-listas',null,['tarefas']).rows.length,4);
assert.equal(run('organizar-texto').rows[0][2],'texto com espaços');
assert.equal(run('gerenciar-clientes',null,['Loja','28/02/2027']).rows[0][5],'R$ 200,00');
assert.equal(run('gerenciar-entregas').rows[1].at(-1),'0h30');
assert.equal(run('planejar-orcamento-familiar').rows[5].at(-1),'R$ 3.500,00');
assert.equal(run('registrar-despesas-veiculo').rows[0][3],'R$ 320,00');
assert.deepEqual(run('planejar-viagem').rows.filter(r=>r[1]==='Total').map(r=>[r[0],r.at(-1)]),[['Serra','R$ 225,00'],['Praia','R$ 305,00']]);
assert.equal(run('organizar-evento').rows[0][3],'Equipe B');
assert.equal(run('controlar-metas').rows[0].at(-1),'10/04/2027');
assert.equal(run('traduzir-texto',[['Loja','pt','casa','en','home'],['Loja','pt','casa','en','house']]).rows[0].at(-1),'Revisar traduções');
assert.equal(run('trabalhos-pontuais').rows[0].at(-1),'Retornar hoje');
assert.equal(run('contribuicoes-remuneradas').rows[1][5],'R$ 80,00');
assert.equal(run('prosperidade-coletiva',null,['350','100']).rows[1][3],'R$ 70,00');
console.log('STUDIO_OFFLINE_OK · 118 ferramentas, integridade, consentimento, replay e recuperação.');
