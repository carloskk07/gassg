import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
import os from 'node:os';
import {editions} from '../scripts/studio-offline-catalog-v1.mjs';
import {prepareStudioOfflinePackage} from '../scripts/studio-offline-package-v1.mjs';
const {chromium}=require('playwright');
const browser=await chromium.launch({executablePath:process.env.STUDIO_TEST_BROWSER||undefined,headless:true,args:['--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check']});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-editions-'));
try{
const {PDFDocument}=require('../scripts/studio-collection/vendor/pdf-lib-1.17.1.min.js');
function unpack(b){
 const out=new Map();let i=0;
 while(b.readUInt32LE(i)===0x04034b50){
  const len=b.readUInt32LE(i+18),nn=b.readUInt16LE(i+26),name=b.subarray(i+30,i+30+nn).toString();
  assert.ok(!out.has(name)&&len>0);out.set(name,b.subarray(i+30+nn,i+30+nn+len));i+=30+len+nn;
 }
 assert.ok(out.size>1);assert.equal(b.readUInt32LE(i),0x02014b50);return out;
}
const tmp=await browser.newPage();
const png=Buffer.from(await tmp.evaluate(()=>{
 const c=document.createElement('canvas');c.width=320;c.height=240;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,180,240);ctx.fillStyle='blue';ctx.fillRect(180,0,140,240);
 return c.toDataURL().split(',')[1];
}),'base64');await tmp.close();
const doc=await PDFDocument.create();for(let i=1;i<=3;i++)doc.addPage([300,400]).drawText('Page '+i,{x:55,y:55});
const pdf=Buffer.from(await doc.save());
let errors=0;
for(const width of [360,1280]){
 const page=await browser.newPage({viewport:{width,height:880},acceptDownloads:true});page.setDefaultTimeout(4500);
 const failures=[];page.on('pageerror',e=>failures.push(e.message));page.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))failures.push(r.url().slice(0,60))});page.on('dialog',d=>d.accept());
 let count=0,entries=0;
 for(const [slug,def] of editions){
  if(process.argv.length>2&&!process.argv.slice(2).includes(slug))continue;
  try{
   const productKey='studio_micro_'+slug.replaceAll('-','_');
   const pack=await prepareStudioOfflinePackage(productKey,{tool:slug});
   const files=unpack(Buffer.from(await pack.files[0].blob.arrayBuffer()));
   const target=path.resolve(dir,slug+'.html');
   fs.writeFileSync(target,files.get('tamao-'+slug+'.html'));
   await page.goto(pathToFileURL(target).href);
   await page.click('#example');
   if(['image','pdf'].includes(def.fields[0][2])){
    const isPdf=def.fields[0][2]==='pdf',files=Array.from({length:['remover-fundo','separar-pdf'].includes(slug)?1:2},(_,i)=>({name:'arquivo-'+i+(isPdf?'.pdf':'.png'),mimeType:isPdf?'application/pdf':'image/png',buffer:isPdf?pdf:png}));
    await page.locator('input[type=file]').setInputFiles(files);
   }
   await page.click('#generate');await page.waitForFunction(()=>!document.querySelector('#generate').disabled,null,{timeout:18000});
   const data=await page.evaluate(()=>[document.querySelector('#status').textContent,document.querySelector('#output').hidden,document.documentElement.scrollWidth,document.querySelector('#summary').textContent,document.querySelectorAll('#report img').length]);
   if(data[0]||data[1]||data[2]>width||!data[3])throw Error(JSON.stringify(data));
   if(data[4])await page.waitForFunction(()=>[...document.querySelectorAll('#report img')].every(im=>im.complete&&im.naturalWidth>0));
   if(slug==='remover-fundo'){
    await page.locator('#report canvas').scrollIntoViewIfNeeded();const b=await page.locator('#report canvas').boundingBox();await page.mouse.move(b.x+60,b.y+70);await page.mouse.down();await page.mouse.move(b.x+115,b.y+115,{steps:5});await page.mouse.up();
    assert.ok(await page.evaluate(()=>document.querySelector('canvas').getContext('2d').getImageData(0,0,320,240).data.some((n,i)=>i%4===3&&n<255)));
   }
   if(width===360){
    const [dl]=await Promise.all([page.waitForEvent('download'),(slug==='remover-fundo'?page.getByText('Salvar PNG transparente'):page.locator('#deliveries button').first()).click()]);
    const b=fs.readFileSync(await dl.path());assert.ok(b.length>12);
    const files=dl.suggestedFilename().endsWith('.zip')?unpack(b):new Map([[dl.suggestedFilename(),b]]);
    for(const [k,v] of files){
     if(k.endsWith('.pdf')){
      const out=await PDFDocument.load(v);assert.ok(out.getPageCount()>0);
      if(slug==='unir-pdfs')assert.equal(out.getPageCount(),9);
      if(slug==='converter-imagens-para-pdf')assert.equal(out.getPageCount(),2);
      if(slug==='comprimir-pdf')assert.ok(v.length<=pdf.length);
     }else if(k.endsWith('.svg'))assert.match(v.toString(),/^<svg /);
     else if(k.endsWith('.html')){assert.match(v.toString(),/^<!doctype html>/);assert.doesNotMatch(v.toString(),/<script|undefined|\bNaN\b/i);}
     else if(k.endsWith('.png'))assert.equal(v.readUInt32BE(),0x89504e47);
     else if(k.endsWith('.jpg'))assert.equal(v.readUInt16BE(),0xffd8);
     else if(k.endsWith('.webp'))assert.equal(v.subarray(8,12).toString(),'WEBP');
    }
    entries+=files.size;
   }
   await page.click('#clear');assert.equal(await page.locator('#output').isVisible(),false);
   if(failures.length)throw Error(failures.join('|'));
   count++;
  }catch(err){console.error(slug,width,String(err).slice(0,215),failures.splice(0,3));errors++;}
 }
 console.log('Studio',width,count,entries,errors);await page.close();
}
if(errors)process.exitCode=1;
}finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
