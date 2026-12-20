import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {PDFDocument,degrees}=require('../scripts/studio-collection/vendor/pdf-lib-1.17.1.min.js');

// Build input bytes outside the page so tests can prove the reader is genuinely lazy.
export async function pdfFixture(name,pages){
 const doc=await PDFDocument.create();
 for(const [w,h,angle] of pages){
  const page=doc.addPage([w,h]);
  if(angle)page.setRotation(degrees(angle));
 }
 const bytes=await doc.save({useObjectStreams:false});
 return {name,base64:Buffer.from(bytes).toString('base64')};
}

export function attachPdfFixtures(fixtures,interval){
 if(window.PDFLib||performance.getEntriesByType('resource').some(r=>r.name.includes('/vendor/pdf-lib-')))throw Error('Leitor baixado antes do uso');
 const bag=new DataTransfer();
 for(const {name,base64} of fixtures){
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  bag.items.add(new File([bytes],name,{type:'application/pdf'}));
 }
 const p=document.querySelector('input[type=file]');
 p.files=bag.files;
 p.dispatchEvent(new Event('input',{bubbles:true}));
 p.dispatchEvent(new Event('change',{bubbles:true}));
 if(interval){
  const n=document.querySelector('[name=interval]');
  n.value=interval;n.dispatchEvent(new Event('input',{bubbles:true}));
 }
}
