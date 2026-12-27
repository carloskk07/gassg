import assert from 'node:assert/strict';
import {pdfFixture,attachPdfFixtures} from './studio-pdf-fixtures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {validateDocument} from '../scripts/studio-document-v1.mjs';
const require=createRequire(import.meta.url);
const {PDFDocument}=require('../scripts/studio-collection/vendor/pdf-lib-1.17.1.min.js');
// Independent reader of the actual exported PNG. Explicit L/G/R tables,
// not imported from the generator. The central and end guards locate the symbol.
function readEAN13(bytes,PNG){
 const image=PNG.sync.read(bytes),y=30;
 assert.equal(image.width,476);assert.equal(image.height,256);
 const black=x=>{const i=(y*image.width+x)*4;
  assert.equal(image.data[i+3],255,'opaque barcode');
  assert.equal(image.data[i],image.data[i+1]);assert.equal(image.data[i],image.data[i+2]);
  assert.ok(image.data[i]===0||image.data[i]===255,'pure black and white');
  return image.data[i]===0;
 };
 const pixels=Array.from({length:image.width},(_,x)=>black(x));
 const start=pixels.indexOf(true),end=pixels.lastIndexOf(true);
 assert.ok(start>=44&&image.width-1-end>=28,'quiet zones');
 assert.equal((end-start+1)%95,0,'integer module width');
 const module=(end-start+1)/95;
 assert.ok(module>=1);
 let bits='';
 for(let i=0;i<95;i++){
  const value=pixels[start+i*module];
  assert.ok(pixels.slice(start+i*module,start+(i+1)*module).every(x=>x===value),'uniform module');
  bits+=value?'1':'0';
 }
 assert.equal(bits.slice(0,3),'101');assert.equal(bits.slice(45,50),'01010');assert.equal(bits.slice(92),'101');
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
 const R=['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
 const patterns=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 let parity='',left='',right='';
 for(let i=0;i<6;i++){
  const block=bits.slice(3+i*7,10+i*7),l=L.indexOf(block),g=G.indexOf(block);
  assert.ok(l>=0||g>=0,'left digit');parity+=l>=0?'L':'G';left+=String(l>=0?l:g);
  const r=R.indexOf(bits.slice(50+i*7,57+i*7));assert.ok(r>=0,'right digit');right+=String(r);
 }
 const first=patterns.indexOf(parity);assert.ok(first>=0,'first digit parity');
 const code=String(first)+left+right;
 const weighted=Array.from(code).reverse().reduce((n,d,i)=>n+Number(d)*(i%2?3:1),0);
 assert.equal(weighted%10,0,'decoded checksum');return code;
}
function entries(bytes){
 const map=new Map();let offset=0;
 while(bytes.readUInt32LE(offset)===0x04034b50){
  assert.equal(bytes.readUInt16LE(offset+8),0);
  const size=bytes.readUInt32LE(offset+18),n=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28);
  const name=bytes.subarray(offset+30,offset+30+n).toString('utf8'),start=offset+30+n+extra;
  map.set(name,bytes.subarray(start,start+size));offset=start+size;
 }
 assert.equal(bytes.readUInt32LE(offset),0x02014b50);return map;
}
export async function testCollectionFiles({origin,navigate,evaluate,downloads,PNG}){
 const url=slug=>origin+'/ferramentas/'+slug+'/';
 const poll=async(predicate,label)=>{for(let i=0;i<150;i++){if(await predicate())return;await new Promise(ok=>setTimeout(ok,40));}throw Error(label);};
 async function getDownload(label,chosen){
  const previous=new Set(fs.readdirSync(downloads));
  await evaluate("(()=>{const target=[...document.querySelectorAll('#sc-output button, #sc-controls button, .sc-book button, dialog.ts-publica-preview button')].find(n=>n.textContent==="+JSON.stringify(label)+");if(!target)throw Error('Botão ausente');target.click();})()");
  let filename;
  await poll(()=>{filename=fs.readdirSync(downloads).find(n=>!previous.has(n)&&!/\.(?:crdownload|tmp)$/.test(n)&&chosen(n));return !!filename&&fs.statSync(path.join(downloads,filename)).size>0;},'download '+label);
  return fs.readFileSync(path.join(downloads,filename));
 }
 const submit=()=>evaluate("document.querySelector('#sc-controls form').requestSubmit()");
 const ready=()=>poll(()=>evaluate("!document.querySelector('#sc-output').hidden"),'resultado esperado');
 await navigate(url('gerar-codigo-de-barras'));
 assert.equal(await evaluate("document.querySelector('.sc-luxury-editorial small').textContent"),'Exemplo ilustrativo');
 assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true,'example must not create a result');
 const setCode=value=>evaluate("(()=>{const field=document.querySelector('[name=code]');field.value="+JSON.stringify(value)+";field.dispatchEvent(new Event('input',{bubbles:true}));})()");
 // Pace consecutive saves on this document. A synthetic burst can suppress
 // the eleventh download even though generation succeeded. Every file must
 // still arrive on disk and pass the independent reader, including recovery.
 let lastSave=-Infinity;
 async function readSavedBarcode(expected){
  const wait=160-(performance.now()-lastSave);
  if(wait>0)await new Promise(done=>setTimeout(done,Math.ceil(wait)));
  lastSave=performance.now();
  const bytes=await getDownload('Baixar PNG',n=>n==='ean-'+expected+'.png');
  assert.equal(readEAN13(bytes,PNG),expected);
 }
 for(let prefix=0;prefix<10;prefix++){
  const raw=String(prefix)+'00638133393';
  // Compute the expected check digit independently from the rightmost payload digit.
  const sum=Array.from(raw).reverse().reduce((n,d,i)=>n+Number(d)*(i%2?1:3),0);
  const expected=raw+String((10-sum%10)%10);
  await setCode(prefix%2?expected:raw);
  assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true,'edit invalidates previous result');
  await submit();await ready();
  await readSavedBarcode(expected);
 }
 console.log('STUDIO_EAN13_PREFIXES_OK: ten actual PNGs decoded');
 await setCode('5901234123458');await submit();
 await poll(()=>evaluate("document.querySelector('#sc-status').dataset.error==='true'"),'reject wrong checksum');
 assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true);
 // Use a new payload so the recovery check never depends on Chromium's filename collision policy.
 await setCode('5901234123457');await submit();await ready();
 await poll(()=>evaluate("!document.querySelector('.sc-luxury-expand').hidden"),'expansion control available');
 const beforeExpand=await evaluate("document.querySelector('#sc-result').innerHTML");
 await evaluate("document.querySelector('.sc-luxury-expand').click()");
 assert.equal(await evaluate("document.querySelector('.sc-luxury-expand').getAttribute('aria-pressed')"),'true');
 assert.equal(await evaluate("document.querySelector('#sc-result').innerHTML"),beforeExpand,'expansion preserves result');
 await evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
 assert.equal(await evaluate("document.querySelector('.sc-luxury-expand').getAttribute('aria-pressed')"),'false');
 const nested=()=>{
   const field=document.querySelector('[name=code]'),focus=document.querySelector('#ts-focus');
   const expand=document.querySelector('.sc-luxury-expand');
   const escape=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
   field.focus();focus.click();expand.click();escape();
   const first=focus.getAttribute('aria-pressed')==='true'&&expand.getAttribute('aria-pressed')==='false';
   escape();
   const second=focus.getAttribute('aria-pressed')==='false'&&document.activeElement===field;
   document.querySelector('#sc-output .sc-switch').click();
   return first&&second&&document.activeElement===field&&field.value==='5901234123457';
 };
 assert.equal(await evaluate('('+nested.toString()+')()'),true,'Escape closes just the top view and returns to the field');
 console.log('STUDIO_LUXURY_EXPANSION_OK: example isolation, expansion, Escape and result preservation');

 await readSavedBarcode('5901234123457');
 console.log('STUDIO_EAN13_PNG_OK: ten leading digits, alternating 12/13-digit inputs, actual PNGs independently decoded, invalid checksum and recovery');

 for(const [slug,expected] of [['unir-pdfs',[220,230,120,130]],['separar-pdf',[130,120]],['comprimir-pdf',[120,130]]]){
  await navigate(url(slug));
  const inputs=[await pdfFixture('120.pdf',[[120,200],[130,200]])];
  if(slug==='unir-pdfs')inputs.push(await pdfFixture('220.pdf',[[220,200],[230,200]]));
  await evaluate('('+attachPdfFixtures.toString()+')('+JSON.stringify(inputs)+','+JSON.stringify(slug==='separar-pdf'?'2,1':'')+')');
  if(slug==='unir-pdfs')await evaluate("document.querySelector('ol li button').click()");
  await poll(()=>evaluate("document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li').length>0"),slug+' preflight before generation');
  const predicted=await evaluate("Array.from(document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li'),n=>({source:Number(n.dataset.sourcePage),dimension:n.querySelector('small').textContent}))");
  assert.deepEqual(predicted.map(n=>Number(n.dimension.split(' × ')[0])),expected,slug+' previsão da ordem');
  assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true,'no download before generation');
  await submit();await ready();
  assert.equal(await evaluate("performance.getEntriesByType('resource').filter(r=>r.name.includes('/vendor/pdf-lib-')).length"),1,slug+' one reader for preview and download');
  const map=await evaluate("Array.from(document.querySelectorAll('#sc-output .sc-pdf-pages li'),n=>({source:Number(n.dataset.sourcePage),dimension:n.querySelector('small').textContent}))");
  assert.deepEqual(map,predicted,slug+' previsão igual ao mapa final');
  assert.deepEqual(map.map(n=>Number(n.dimension.split(' × ')[0])),expected,slug+' mapa do resultado');
  assert.deepEqual(map.map(n=>n.source),slug==='unir-pdfs'?[1,2,1,2]:slug==='separar-pdf'?[2,1]:[1,2],slug+' ordem do mapa');
  const doc=await PDFDocument.load(await getDownload('Baixar PDF',n=>n.endsWith('.pdf')));assert.deepEqual(doc.getPages().map(p=>p.getWidth()),expected,slug);
  if(slug==='comprimir-pdf'){
    await evaluate("(()=>{const bag=new DataTransfer();bag.items.add(new File(['invalid'],'errado.txt',{type:'text/plain'}));const p=document.querySelector('input[type=file]');p.files=bag.files;p.dispatchEvent(new Event('change'));})()");
    await submit();assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true,'old PDF cannot be reused after invalid selection');
    assert.equal(await evaluate("document.querySelector('#sc-status').dataset.error"),'true');
    await evaluate("(async()=>{const d=await PDFLib.PDFDocument.create();d.addPage([240,300]);const bag=new DataTransfer();bag.items.add(new File([await d.save()],'recuperado.pdf',{type:'application/pdf'}));const p=document.querySelector('input[type=file]');p.files=bag.files;p.dispatchEvent(new Event('change'));})()");
    await submit();await ready();assert.equal(await evaluate("document.querySelector('.sc-pdf-pages li small').textContent"),'240 × 300 pt','valid PDF restores operation');
  }
 }
 // Repeated extraction, rotated page and stale/invalid interval handling.
 await navigate(url('separar-pdf'));
 const rotatedInput=await pdfFixture('rotacao.pdf',[[100,200],[150,250,90]]);
 await evaluate('('+attachPdfFixtures.toString()+')('+JSON.stringify([rotatedInput])+',"2,1,2")');
 await poll(()=>evaluate("document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li').length===3"),'rotated repeated preflight');
 assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li small'),n=>n.textContent)"),['250 × 150 pt','100 × 200 pt','250 × 150 pt']);
 await evaluate("(()=>{const n=document.querySelector('[name=interval]');n.value='9';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 await poll(()=>evaluate("!!document.querySelector('.sc-pdf-preflight [role=alert]')"),'invalid interval identified before generation');
 assert.equal(await evaluate("document.querySelector('#sc-output').hidden&&document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li').length===0"),true);
 await evaluate("(()=>{const n=document.querySelector('[name=interval]');n.value='2,1,2';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 await poll(()=>evaluate("document.querySelectorAll('.sc-pdf-preflight .sc-pdf-pages li').length===3"),'valid interval restores preflight');
 await submit();await ready();
 // The first extraction used the same canonical filename; Chromium may overwrite it.
 fs.rmSync(path.join(downloads,'paginas-extraidas.pdf'),{force:true});
 const rotatedPdf=await PDFDocument.load(await getDownload('Baixar PDF',n=>n==='paginas-extraidas.pdf'));
 assert.deepEqual(rotatedPdf.getPages().map(p=>[p.getWidth(),p.getHeight(),p.getRotation().angle]),[[150,250,90],[100,200,0],[150,250,90]]);
 console.log('STUDIO_PDF_PREFLIGHT_OK: three tools, real page order and dimensions, repeated rotated pages, invalid range and recovery');
 // Verify the image-to-PDF preview against the actual downloaded document.
 await navigate(url('converter-imagens-para-pdf'));
 const attachImages=()=>evaluate("(async()=>{const bag=new DataTransfer();for(const [w,h,color] of [[80,40,'#d00000'],[40,80,'#0000d0']]){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,w,h);bag.items.add(new File([await new Promise(ok=>c.toBlob(ok))],w+'.png',{type:'image/png'}));}const p=document.getElementById('pdf-files');p.files=bag.files;p.dispatchEvent(new Event('input',{bubbles:true}));})()");
 const submitImages=()=>evaluate("document.querySelector('#tool-workspace form').requestSubmit()");
 await attachImages();await submitImages();
 await poll(()=>evaluate("!document.getElementById('pdf-download').hidden"),'image PDF generated');
 const visual=await evaluate("Array.from(document.querySelectorAll('.ts-image-pdf-page canvas'),c=>({w:c.width,h:c.height,center:Array.from(c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data),margin:Array.from(c.getContext('2d').getImageData(1,1,1,1).data)}))");
 assert.equal(visual.length,2);assert.ok(visual[0].w>visual[0].h&&visual[1].h>visual[1].w);
 assert.ok(visual[0].center[0]>180&&visual[0].center[2]<30&&visual[1].center[2]>180&&visual[1].center[0]<30);
 assert.ok(visual.every(v=>v.margin.slice(0,3).every(x=>x===255)),'white page margins');
 const imagePdfFile=path.join(downloads,'imagens-tamao.pdf');fs.rmSync(imagePdfFile,{force:true});
 await evaluate("document.getElementById('pdf-download').click()");
 await poll(()=>fs.existsSync(imagePdfFile)&&fs.statSync(imagePdfFile).size>100,'actual image PDF downloaded');
 const imageDoc=await PDFDocument.load(fs.readFileSync(imagePdfFile));
 assert.deepEqual(imageDoc.getPages().map(p=>[p.getWidth(),p.getHeight()]),[[842,595],[595,842]]);
 await evaluate("(()=>{const bag=new DataTransfer();bag.items.add(new File(['invalid'],'invalid.png',{type:'image/png'}));const p=document.getElementById('pdf-files');p.files=bag.files;p.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.equal(await evaluate("document.getElementById('pdf-download').hidden&&document.querySelectorAll('.ts-image-pdf-page').length===0"),true);
 await submitImages();await poll(()=>evaluate("document.querySelector('#tool-workspace .tool-message[data-error=true]')!==null"),'invalid image error');
 await attachImages();await submitImages();await poll(()=>evaluate("!document.getElementById('pdf-download').hidden&&document.querySelectorAll('.ts-image-pdf-page').length===2"),'image PDF recovery');
 console.log('STUDIO_IMAGE_PDF_PREVIEW_OK: real JPEG page previews, orientation, white margins, PDF download and recovery');
 await navigate(url('baixar-planilhas'));
 for(const [index,filename,formula,style] of [[0,'fluxo-de-caixa.xlsx','SUM(C$2:C2)-SUM(D$2:D2)',7],[1,'saldo-de-estoque.xlsx','B2+C2-D2',6],[2,'orcamento-de-itens.xlsx','B2*C2-D2',7]]){
  await evaluate("document.querySelectorAll('#sc-controls article button')["+index+"].click()");
  assert.equal(await evaluate("document.querySelectorAll('.sc-workbook-preview tbody tr').length"),2);
  const sheet=entries(await getDownload('Baixar XLSX',n=>n===filename));assert.equal(sheet.size,6);
  const xml=sheet.get('xl/worksheets/sheet1.xml').toString();
  assert.ok(xml.includes(formula)&&xml.includes('r="E101"'));
  assert.match(xml,/<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/);
  assert.match(xml,/<autoFilter ref="A1:E101"/);
  assert.ok(xml.includes('r="E2" s="'+style+'"'));
  assert.equal((xml.match(/<f>/g)||[]).length,100);
  assert.ok(!xml.includes('Produto A')&&!xml.includes('Recebimento')&&!xml.includes('Serviço A'));
  const styles=sheet.get('xl/styles.xml').toString();assert.match(styles,/numFmtId="164"/);assert.match(styles,/cellXfs count="8"/);
  const rel=sheet.get('xl/_rels/workbook.xml.rels').toString();assert.match(rel,/Target="styles.xml"/);
  const types=sheet.get('[Content_Types].xml').toString();assert.match(types,/PartName="\/xl\/styles.xml"/);
  for(const content of sheet.values()){
   const valid=await evaluate("(()=>{const d=new DOMParser().parseFromString("+JSON.stringify(content.toString('utf8'))+",'application/xml');return !d.querySelector('parsererror');})()");
   assert.ok(valid,filename+' well-formed XML');
  }
 }
 console.log('STUDIO_WORKBOOK_QUALITY_OK: three real XLSX downloads, 100 formulas each, styles, filters, frozen headers and no example data');

 // Verify the downloaded PNG itself, not only the canvas shown in the editor.
 for(const [slug,w,h] of [['remover-fundo',50,30],['editar-fotografia',50,30],['melhorar-resolucao',100,60],['criar-colagem',876,444]]){
  await navigate(url(slug));
  const count=slug==='criar-colagem'?2:1;
  await evaluate("(async()=>{const bag=new DataTransfer();for(let i=0;i<"+count+";i++){const c=document.createElement('canvas');c.width=50;c.height=30;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,50,30);ctx.fillStyle=i?'#0030c0':'#c80000';ctx.fillRect(12,8,20,12);bag.items.add(new File([await new Promise(ok=>c.toBlob(ok))],i+'.png',{type:'image/png'}));}const p=document.querySelector('[name=photos]');p.files=bag.files;p.dispatchEvent(new Event('input',{bubbles:true}));p.dispatchEvent(new Event('change',{bubbles:true}));const b=document.querySelector('[name=brightness]');if(b){b.value='50';b.dispatchEvent(new Event('input',{bubbles:true}));}})()");
  await poll(()=>evaluate("(()=>{const p=document.querySelectorAll('.sc-image-live')[1];return !!p&&!p.hidden;})()"),slug+' live preview');
  assert.ok((await evaluate("document.querySelectorAll('.sc-image-live')[1].textContent")).includes(w+' × '+h+' px'),slug+' output dimensions in preview');
  await submit();await ready();
  const png=await getDownload('Baixar PNG',n=>n===slug+'.png');
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',slug+' actual PNG');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[w,h],slug+' downloaded dimensions');
  const decoded=await evaluate("(async()=>{const img=new Image();img.src='data:image/png;base64,"+png.toString('base64')+"';await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const actual=ctx.getImageData(0,0,c.width,c.height).data,visible=document.querySelector('#sc-output canvas').getContext('2d').getImageData(0,0,c.width,c.height).data;let identical=actual.length===visible.length;for(let i=0;identical&&i<actual.length;i++)if(actual[i]!==visible[i])identical=false;const point=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);return {identical,corner:point(1,1),subject:point(15,12)};})()");
  assert.equal(decoded.identical,true,slug+' downloaded pixels match final canvas');
  if(slug==='remover-fundo'){assert.equal(decoded.corner[3],0);assert.equal(decoded.subject[3],255);}
  if(slug==='editar-fotografia')assert.ok(decoded.subject[0]>=96&&decoded.subject[0]<=104);
 }
 console.log('STUDIO_IMAGE_EXPORT_QUALITY_OK: four real PNG downloads, exact dimensions and rendered pixels, transparency and brightness');
 // Known half-white rim around a dark square, plus a protected white centre.
 await navigate(url('remover-fundo'));
 const rim=async()=>{
   const c=document.createElement('canvas');c.width=7;c.height=7;
   const ctx=c.getContext('2d');
   ['#fff','#969696','#2d2d2d','#fff'].forEach((value,i)=>{ctx.fillStyle=value;ctx.fillRect(i,i,7-2*i,7-2*i);});
   const input=document.querySelector('[name=photos]'),bag=new DataTransfer();
   bag.items.add(new File([await new Promise(ok=>c.toBlob(ok))],'borda.png',{type:'image/png'}));
   input.files=bag.files;
   const spill=document.querySelector('[name=spill]');spill.value=100;spill.dispatchEvent(new Event('input',{bubbles:true}));
   input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 await evaluate('('+rim.toString()+')()');
 await poll(()=>evaluate("!document.querySelectorAll('.sc-image-live')[1].hidden"),'preview of decontaminated edge');
 await submit();await ready();
 fs.rmSync(path.join(downloads,'remover-fundo.png'),{force:true});
 const cleaned=PNG.sync.read(await getDownload('Baixar PNG',name=>name==='remover-fundo.png'));
 assert.deepEqual([cleaned.width,cleaned.height],[7,7]);
 const pixel=(x,y)=>Array.from(cleaned.data.subarray((7*y+x)*4,(7*y+x+1)*4));
 assert.equal(pixel(0,0)[3],0);
 assert.ok(Math.abs(pixel(3,1)[0]-45)<=2&&pixel(3,1)[3]===128,'cleaned edge with half coverage in PNG');
 assert.deepEqual(pixel(3,3),[255,255,255,255],'enclosed white pixels remain');
 await navigate(url('editar-imagens-em-lote'));
 await evaluate("(async()=>{const bag=new DataTransfer();for(const [name,w,h] of [['frente',80,40],['verso',40,80]]){const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').fillRect(0,0,w,h);bag.items.add(new File([await new Promise(ok=>c.toBlob(ok))],name+'.png',{type:'image/png'}));}const p=document.querySelector('[type=file]');p.files=bag.files;document.querySelector('[name=format]').value='image/png';document.querySelector('[name=edge]').value='64';p.dispatchEvent(new Event('input',{bubbles:true}));p.dispatchEvent(new Event('change',{bubbles:true}));})()");
 await poll(()=>evaluate("(()=>{const p=document.querySelectorAll('.sc-image-live')[1];return !!p&&!p.hidden;})()"),'batch live preview');
 const batchSizes=await evaluate("Array.from(document.querySelectorAll('.sc-image-dimensions small'),n=>n.textContent)");
 assert.ok(batchSizes[0].includes('64 × 32 px')&&batchSizes[1].includes('32 × 64 px'),'batch predicted dimensions');
 await submit();await ready();const zip=entries(await getDownload('Baixar imagens em ZIP',n=>n.endsWith('.zip')));assert.deepEqual([...zip.keys()],['01-frente.png','02-verso.png']);assert.deepEqual([...zip.values()].map(png=>[png.readUInt32BE(16),png.readUInt32BE(20)]),[[64,32],[32,64]],'batch ZIP dimensions match preview');
 const individual=await getDownload('Baixar',n=>n==='01-frente.png');
 assert.ok(individual.equals(zip.get('01-frente.png')),'individual download uses exact ZIP bytes');
 console.log('STUDIO_IMAGE_INSPECTION_OK · downloaded matte, protected island and matching individual/ZIP bytes');
 await navigate(url('criar-cardapio'));await evaluate("(()=>{const f=document.querySelector('form');for(const [k,v] of Object.entries({title:'Cardápio local',name:'Prato da casa',group:'Almoço',price:'12,50',detail:'Arroz & feijão'}))f.elements[k].value=v;})()");await submit();await ready();
 const html=(await getDownload('Baixar página HTML',n=>n==='criar-cardapio.html')).toString('utf8');assert.match(html,/Arroz &amp; feijão/);assert.match(html,/12,50/);assert.match(html,/Almoço/);assert.match(html,/<div class="studio-page-cards">/);await evaluate("(()=>{const n=document.querySelector('[name=layout]');n.value='list';n.dispatchEvent(new Event('input',{bubbles:true}));})()");await submit();await ready();fs.rmSync(path.join(downloads,'criar-cardapio.html'),{force:true});const editorial=(await getDownload('Baixar página HTML',n=>n==='criar-cardapio.html')).toString('utf8');assert.match(editorial,/<div class="studio-page-list">/);assert.match(editorial,/Arroz &amp; feijão/);
 await evaluate("document.querySelector('#sc-output details').open=true");
 const projectDoc=validateDocument(JSON.parse((await getDownload('Baixar projeto para Minhas criações',n=>n.endsWith('-studio.json'))).toString()));
 assert.equal(projectDoc.title,'Cardápio local');assert.equal(projectDoc.blocks[0].heading,'Prato da casa');assert.match(projectDoc.blocks[0].body,/Arroz & feijão/);
 for(const slug of ['criar-formulario','criar-pesquisa-satisfacao']){
  await navigate(url(slug));
  await evaluate("(()=>{const f=document.querySelector('form');f.elements.title.value='Consulta de teste';f.elements.questions.value='Questão um?\\nQuestão dois?';})()");await submit();await ready();
  const project=JSON.parse((await getDownload('Guardar projeto',n=>n.endsWith('.json'))).toString());
  const invite=await evaluate("document.querySelector('#sc-output textarea[readonly]').value");await navigate(invite);
  await poll(()=>evaluate("!!document.querySelector('[name=q0]')"),'destinatário do convite');
  const returnToInvitation=()=>{
    const url=location.href,field=document.querySelector('[name=q0]');
    field.focus();document.querySelector('.ts-guide-link').click();document.querySelector('.ts-return').click();
    return document.activeElement===field&&location.hash.startsWith('#convite=')&&location.href===url;
  };
  assert.equal(await evaluate('('+returnToInvitation.toString()+')()'),true,'guia preserva a pergunta e o convite');
  await evaluate("(()=>{const f=document.querySelector('form'),rating=f.elements.q0.tagName==='SELECT';f.elements.q0.value=rating?'5':'Sim';f.elements.q1.value=rating?'3':'Amanhã';})()");
  await submit();await ready();const response=JSON.parse((await getDownload('Baixar minha resposta',n=>n.endsWith('.json'))).toString());
  assert.equal(response.key,project.key);
  await navigate(url(slug));
  const attach=(selector,values)=>evaluate("(()=>{const q=document.querySelector("+JSON.stringify(selector)+"),bag=new DataTransfer();for(const [i,v] of "+JSON.stringify(values)+".entries())bag.items.add(new File([JSON.stringify(v)],i+'.json',{type:'application/json'}));q.files=bag.files;q.dispatchEvent(new Event('change'));})()");
  await attach('[name=project]',[project]);await ready();await attach('[name=answers]',[response,response]);await poll(()=>evaluate("document.querySelector('#sc-output').innerText.includes('1 resposta(s)')"),'importação idempotente');
  if(slug==='criar-pesquisa-satisfacao'){assert.match(await evaluate("document.querySelector('#sc-output').innerText"),/Média: 5 \/ 5/);const bars=await evaluate("Array.from(document.querySelectorAll('.sc-survey-distribution progress'),n=>[n.value,n.max])");assert.deepEqual(bars,[[1,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[1,1],[0,1],[0,1]]);}
 }
 for(const slug of ['trabalhos-pontuais','contribuicoes-remuneradas']){
  await navigate(url(slug));await evaluate("(()=>{const f=document.querySelector('form');for(const [key,v] of Object.entries({title:'Edição de fotos',issuer:'Organização local',description:'Editar vinte fotos',criteria:'Apresentar portfólio',pay:'140,00',closes:'2099-12-31',email:'contato@example.org'}))f.elements[key].value=v;})()");await submit();await ready();
  const invite=await evaluate("document.querySelector('#sc-output textarea[readonly]').value");await navigate(invite);
  await poll(()=>evaluate("!!document.querySelector('[name=proposal]')"),'candidatura do destinatário');
  await evaluate("(()=>{const f=document.querySelector('form');f.elements.name.value='Participante';f.elements.proposal.value='Proposta de teste';f.elements.date.value='2099-12-30';})()");await submit();await ready();
  const link=await evaluate("document.querySelector('#sc-output a').getAttribute('href')");assert.match(link,/^mailto:contato@example\.org\?/);assert.match(decodeURIComponent(link),/Proposta de teste/);
 }
 await navigate(url('controlar-estoque'));await evaluate("(()=>{const f=document.querySelector('form');f.elements.subject.value='Peça';f.elements.category.value='Saída';f.elements.quantity.value=2;})()");await submit();
 await poll(()=>evaluate("document.querySelector('#sc-status').dataset.error==='true'"),'estoque insuficiente');assert.equal(await evaluate("document.querySelector('#sc-output').hidden"),true);
 // Reopen downloads to verify encoding, escaped text, line folding and local dates.
 for(const [slug,ext,values] of [
  ['criar-contato-vcf','vcf',{name:'Ana; Silva',phone:'+55 (55) 99999-9999',company:'São Gabriel, RS'}],
  ['criar-evento-ics','ics',{name:'Reunião',start:'2026-12-14T09:00',end:'2026-12-14T10:00',alarm:'30',details:'Linha 1\nLinha 2; '+'á'.repeat(80)}]
 ]){
  await navigate(url(slug));
  await evaluate("(()=>{const f=document.querySelector('#sc-controls form');for(const [name,v] of Object.entries("+JSON.stringify(values)+"))f.elements.namedItem(name).value=v;})()");
  await submit();await ready();
  const bytes=await getDownload('Baixar '+ext.toUpperCase(),n=>n===slug+'.'+ext);
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  assert.ok(raw.endsWith('\r\n'));
  for(const line of raw.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
  const body=raw.replaceAll('\r\n ','');
  if(ext==='vcf'){
   assert.ok(body.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ana\\; Silva\r\n'));
   assert.ok(body.includes('TEL;VALUE=text;TYPE=cell:+5555999999999\r\n'));
   assert.ok(body.endsWith('ORG:São Gabriel\\, RS\r\nEND:VCARD\r\n'));
  }else{
   assert.ok(body.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
   assert.ok(body.includes('DTSTART:20261214T090000\r\nDTEND:20261214T100000\r\n'));
   assert.ok(body.includes('DESCRIPTION:Linha 1\\nLinha 2\\; '+'á'.repeat(80)+'\r\n'));
   assert.ok(body.endsWith('TRIGGER:-PT30M\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'));
  }
 }
 await navigate(url('extrair-paleta'));
 await evaluate("(async()=>{const c=document.createElement('canvas');c.width=c.height=12;const ctx=c.getContext('2d');ctx.fillStyle='#004422';ctx.fillRect(0,0,12,12);const d=new DataTransfer();d.items.add(new File([await new Promise(ok=>c.toBlob(ok))],'arte.png',{type:'image/png'}));document.querySelector('input[type=file]').files=d.files;})()");
 await submit();await ready();
 assert.equal((await getDownload('Baixar CSS',n=>n==='extrair-paleta.css')).toString(),':root {\n  --cor-1: #004422;\n}\n');
 assert.match((await getDownload('Baixar TXT',n=>n==='extrair-paleta.txt')).toString(),/#004422 · 100%/);
 // Download the formatted document and verify actual content and safe markup.
 await navigate(url('editar-documento'));
 const documentData={title:'Relatório & revisão',subtitle:'Resultados <dezembro>',author:'Equipe TAMÃO',body:'Primeira seção.\n\n# Indicadores\n\n<script>alert(1)</script> & análise.',font:'Clássica',align:'Justificado',fontSize:'18',accent:'#17335a'};
 await evaluate("(()=>{const f=document.querySelector('#sc-controls form');for(const [key,value] of Object.entries("+JSON.stringify(documentData)+")){f.elements[key].value=value;f.elements[key].dispatchEvent(new Event('input',{bubbles:true}));}})()");
 assert.equal(await evaluate("document.querySelector('.sc-document-live h1').textContent"),documentData.title);
 assert.equal(await evaluate("document.querySelector('.sc-document-live article script')===null"),true);
 await submit();await ready();
 const documentHtml=(await getDownload('Baixar documento HTML',n=>n==='documento.html')).toString('utf8');
 assert.match(documentHtml,/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; análise/);
 assert.match(documentHtml,/font-size:18px/);assert.match(documentHtml,/text-align:justify/);assert.match(documentHtml,/#17335a/);
 const exported=await evaluate("(()=>{const d=new DOMParser().parseFromString("+JSON.stringify(documentHtml)+",'text/html');return {title:d.querySelector('h1').textContent,subtitle:d.querySelector('.subtitle').textContent,author:d.querySelector('.author').textContent,blocks:Array.from(d.querySelectorAll('main>h2, main>p'),n=>n.textContent),scripts:d.querySelectorAll('script').length};})()");
 assert.deepEqual(exported,{title:documentData.title,subtitle:documentData.subtitle,author:documentData.author,blocks:['Primeira seção.','Indicadores','<script>alert(1)</script> & análise.'],scripts:0});
 await evaluate("(()=>{const n=document.querySelector('[name=title]');n.value='Versão atualizada';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.equal(await evaluate("document.querySelector('#sc-output').hidden&&document.querySelector('.sc-document-live h1').textContent==='Versão atualizada'"),true);
 console.log('STUDIO_DOCUMENT_EXPORT_OK: real HTML download, safe text, heading hierarchy, typography and stale output invalidation');
 // Complete the functional checks for the remaining legacy utilities.
 await navigate(url('calcular-porcentagem'));
 await evaluate("document.getElementById('load-example').click()");
 assert.equal(await evaluate("document.getElementById('percent-result').textContent"),'31');
 await evaluate("(()=>{const n=document.getElementById('percent-rate');n.value='invalido';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.ok(await evaluate("document.getElementById('percent-result').hidden&&document.querySelector('.ts-percent-panel [data-error=true]')!==null"));
 await evaluate("document.getElementById('load-example').click()");
 assert.equal(await evaluate("document.getElementById('percent-result').textContent"),'31');
 await navigate(url('contar-palavras'));
 await evaluate("document.getElementById('load-example').click()");
 assert.deepEqual(await evaluate("['count-0','count-2'].map(id=>document.getElementById(id).textContent)"),['4','2']);
 await navigate(url('gerar-link-whatsapp'));
 await evaluate("document.getElementById('load-example').click()");
 await evaluate("document.querySelector('#tool-workspace form').requestSubmit()");
 const wa=await evaluate("document.getElementById('wa-result').value");
 assert.equal(new URL(wa).hostname,'wa.me');assert.equal(new URL(wa).pathname,'/5511900000000');assert.equal(new URL(wa).searchParams.get('text'),'Olá! Gostaria de saber mais.');
 for(const [slug,id,expected] of [['gerar-listas','list-result','1. Revisar proposta\n2. Confirmar prazo'],['organizar-texto','text-result','pão\nAção']]){
   await navigate(url(slug));await evaluate("document.getElementById('load-example').click()");await evaluate("document.querySelector('#tool-workspace form').requestSubmit()");
   assert.equal(await evaluate("document.getElementById("+JSON.stringify(id)+").value"),expected,slug);
 }
 await navigate(url('gerar-senha'));
 await evaluate("document.getElementById('load-example').click()");await evaluate("document.querySelector('#tool-workspace form').requestSubmit()");
 assert.ok(await evaluate("(()=>{const s=document.getElementById('password-result').value;return s.length===20&&/[a-z]/.test(s)&&/[A-Z]/.test(s)&&/\\d/.test(s)&&/[^a-zA-Z0-9]/.test(s)})()"),'password composition; secret not logged');
 for(const [slug,kind] of [['organizar-lista-de-compras','shopping'],['organizar-tarefas','tasks'],['planejar-estudos','study']]){
   await navigate(url(slug));await evaluate("document.getElementById('load-example').click()");
   await evaluate("Array.from(document.querySelectorAll('#tool-workspace button')).find(b=>b.textContent==='Adicionar itens do texto').click()");
   assert.equal(await evaluate("document.querySelectorAll('.organizer-row').length"),3,slug);
   await evaluate("document.querySelector('.organizer-row input[type=checkbox]').click()");
   assert.match(await evaluate("document.querySelector('.organizer-summary').textContent"),/1 de 3 concluídos/);
   assert.ok(await evaluate("document.getElementById("+JSON.stringify(kind+'-result')+").value.includes('[x]')"));
   await evaluate("(()=>{document.querySelector('.organizer-row button').click();const n=document.getElementById("+JSON.stringify(kind+'-label')+");n.value='Item revisado';document.querySelector('#tool-workspace form').requestSubmit()})()");
   assert.ok(await evaluate("document.getElementById("+JSON.stringify(kind+'-result')+").value.includes('Item revisado')"));
   await evaluate("document.querySelector('.organizer-row button[aria-label^=Excluir]').click()");
   assert.equal(await evaluate("document.querySelectorAll('.organizer-row').length"),2,slug);
 }
 // Financial dashboards must reflect filters and actual CSV bytes.
 await navigate(url('registrar-vendas'));
 const sale=async data=>{await evaluate("(()=>{const f=document.querySelector('#sc-controls form');for(const [k,v] of Object.entries("+JSON.stringify(data)+"))f.elements[k].value=v;f.requestSubmit();})()");await ready();};
 await sale({date:'2026-11-01',subject:'=1+1',quantity:'2',amount:'12,35',category:'Loja'});
 await sale({date:'2026-12-01',subject:'Venda balcão',quantity:'3',amount:'10,10',category:'Balcão'});
 const kpis=()=>evaluate("Array.from(document.querySelectorAll('.sc-ledger-kpi'),n=>[n.querySelector('small').textContent,n.querySelector('b').textContent])");
 const all=await kpis();assert.equal(all[0][1].replace(/\s/g,''),'R$55,00');assert.equal(all[2][1],'5');
 assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.sc-ledger-bar progress'),p=>[p.value,p.max])"),[[3030,5500],[2470,5500]]);
 await evaluate("(()=>{const n=document.querySelector('[name=period]');n.value='2026-11';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.equal((await kpis())[0][1].replace(/\s/g,''),'R$24,70');
 const salesCsv=(await getDownload('Baixar consulta CSV',n=>n==='registrar-vendas-consulta.csv')).toString('utf8');
 assert.ok(salesCsv.startsWith('\ufeff'));assert.match(salesCsv,/"'=1\+1"/);assert.match(salesCsv,/;2;12,35;"Loja";24,70\r\n/);
 assert.ok(!salesCsv.includes('Venda balcão'));
 await evaluate("(()=>{const n=document.querySelector('[name=filter]');n.value='inexistente';n.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.equal(await evaluate("document.querySelector('.sc-ledger-insights')===null&&!Array.from(document.querySelectorAll('#sc-output button')).some(b=>b.textContent==='Baixar consulta CSV')"),true);
 console.log('STUDIO_LEDGER_DASHBOARD_OK: exact cents, category distribution, filtered CSV and spreadsheet injection defense');
 // Reload the same tool from a real downloaded file, without any account.
 const attachJSON=(selector,data)=>evaluate("(()=>{const p=document.querySelector("+JSON.stringify(selector)+"),bag=new DataTransfer();bag.items.add(new File(["+JSON.stringify(JSON.stringify(data))+"],'retomar.json',{type:'application/json'}));p.files=bag.files;p.dispatchEvent(new Event('change',{bubbles:true}));})()");
 const book=url('gerar-codigo-de-barras');
 await navigate(book);
 await setCode('000638133393');
 await evaluate("document.querySelector('[name=product]').value='Café 500 g'");
 await submit();await ready();
 await evaluate("[...document.querySelectorAll('#sc-output button')].find(n=>n.textContent==='Guardar produto na lista').click()");
 const products=JSON.parse((await getDownload('Baixar lista',n=>n==='produtos-ean13.json')).toString());
 assert.deepEqual(products.products,[{name:'Café 500 g',code:'0006381333935'}]);
 await navigate(book);
 const productFile='.sc-book input[type=file]';
 assert.ok(await evaluate("!document.querySelector('.sc-products button')"));
 await attachJSON(productFile,products);
 await poll(()=>evaluate("!!document.querySelector('.sc-products button')"),'saved product');
 await evaluate("document.querySelector('.sc-products button').click()");
 await ready();
 assert.equal(await evaluate("document.querySelector('[name=code]').value"),'0006381333935');
 await attachJSON(productFile,{...products,products:products.products.concat(products.products)});
 await poll(()=>evaluate("document.querySelector('#sc-status').dataset.error==='true'"),'duplicate code rejected');
 assert.equal(await evaluate("document.querySelectorAll('.sc-products .sc-toolbar').length"),1);
 for(const slug of ['criar-cardapio','criar-portfolio','criar-catalogo','criar-vitrine','criar-pagina-comercial']){
  await navigate(url(slug));
  await evaluate("document.querySelector('.sc-presence-example button').click()");await ready();
  await evaluate("("+async function(){
   const c=document.createElement('canvas');c.width=90;c.height=45;
   const input=document.querySelector('[name=photo]'),bag=new DataTransfer();
   c.getContext('2d').fillRect(0,0,30,45);
   bag.items.add(new File([await new Promise(ok=>c.toBlob(ok))],'foto.png',{type:'image/png'}));
   input.files=bag.files;
   input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
  }+")()");
  await poll(()=>evaluate("!!document.querySelector('.sc-photo:not([hidden]) img')"),slug+' photo ready');
  await evaluate("(()=>{document.querySelector('[name=layout]').value='list';document.querySelector('[name=theme]').value='wine';[...document.querySelectorAll('fieldset button')].find(n=>n.textContent==='Descer').click();})()");
  const draft=JSON.parse((await getDownload('Baixar projeto',n=>n===slug+'-com-fotos.json')).toString());
  assert.equal(draft.items[0].picture,'');assert.match(draft.items[1].picture,/^data:image\/jpeg;base64,/);
  await navigate(url(slug));
  const picker='.sc-project input[type=file]';
  await attachJSON(picker,draft);await ready();
  assert.equal(await evaluate("document.querySelector('[name=theme]').value"),'wine');
  assert.equal(await evaluate("document.querySelector('.studio-page-list article:nth-child(2) img').src"),draft.items[1].picture);
  assert.equal(await evaluate("document.querySelector('[name=name]').value"),draft.items[0].name);
  if(['criar-cardapio','criar-catalogo','criar-vitrine'].includes(slug))assert.equal(await evaluate("document.querySelector('[name=price]').value"),'19,90');
  else assert.equal(await evaluate("document.querySelector('[name=url]').value"),draft.items[0].link);
  await evaluate("[...document.querySelectorAll('#sc-result button')].find(n=>n.textContent==='Conferir página completa').click()");
  await poll(()=>evaluate("!!document.querySelector('dialog.ts-publica-preview[open]')"),slug+' full photo preview');
  const full=await evaluate("(()=>{const f=document.querySelector('.ts-publica-preview iframe');return {html:f.srcdoc,sandbox:f.getAttribute('sandbox')};})()");
  assert.equal(full.sandbox,'');assert.match(full.html,/data:image\/jpeg;base64,/);assert.match(full.html,/studio-page-list/);assert.doesNotMatch(full.html,/<a[^>]*href=/);
  fs.rmSync(path.join(downloads,'tamao-publica-projeto.json'),{force:true});
  const project=JSON.parse((await getDownload('Baixar projeto completo',n=>n==='tamao-publica-projeto.json')).toString());
  assert.equal(project.kind,'tamao.publica');assert.equal(project.content.slug,slug);assert.equal(project.content.items[0].name,draft.items[0].name);
  assert.match(project.content.items[1].picture,/^data:image\/jpeg;base64,/);
  await evaluate("[...document.querySelectorAll('dialog.ts-publica-preview button')].find(n=>n.textContent==='Fechar').click()");
  draft.items[1].picture='data:image/jpeg;base64,/9j/BADBAD==';
  await attachJSON(picker,draft);
  await poll(()=>evaluate("!!document.querySelector('.sc-project [data-error=true]')"),slug+' corrupt photo rejected');
  assert.ok(await evaluate("!!document.querySelector('.studio-page-list img')"),'existing preview retained');
 }
 for(const slug of ['criar-link-na-bio','criar-pagina-evento','criar-pagina-recomendacoes']){
  await navigate(url(slug));
  await evaluate("document.querySelector('.sc-presence-example button').click()");await ready();
  await evaluate("[...document.querySelectorAll('fieldset button')].find(n=>n.textContent==='Descer').click()");
  const draft=JSON.parse((await getDownload('Baixar projeto',n=>n===slug+'-projeto.json')).toString());
  assert.equal(draft.items.length,2);
  await navigate(url(slug));
  await attachJSON('.sc-project input[type=file]',draft);await ready();
  assert.equal(await evaluate("document.querySelector('[name=name]').value"),draft.items[0].name);
  if(slug==='criar-pagina-evento'){
   assert.equal(await evaluate("document.querySelector('[name=date]').value"),'2027-01-15');
   assert.equal(await evaluate("document.querySelector('[name=hour]').value"),'11:00');
   draft.items[0].hour='24:61';
   await attachJSON('.sc-project input[type=file]',draft);
   await poll(()=>evaluate("!!document.querySelector('.sc-project [data-error=true]')"),'invalid event time rejected');
   assert.equal(await evaluate("document.querySelector('[name=hour]').value"),'11:00');
  }else assert.equal(await evaluate("document.querySelector('[name=url]').value"),draft.items[0].link);
 }
 console.log('STUDIO_PORTABLE_OK: EAN list and eight editable page types, ordering, five photo editors and atomic rejection');
 console.log('STUDIO_LEGACY_UTILITIES_OK: nine actual results, live percentage, list editing and password composition');
 console.log('STUDIO_EVERYDAY_FILES_OK: VCF, ICS, CSS e TXT verificados.');
 console.log('STUDIO_COLLECTION_FILES_OK: PDFs reabertos e ordem conferida; ZIP/PNG e XLSX verificados; HTML, importação de pesquisas e candidaturas por convite verificadas.');
}
