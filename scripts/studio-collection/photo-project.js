// Portable drafts have their own format. They never enter the account document.
import {readJson,jsonFile,cents,safeUrl} from './ui.js';

const kind='tamao.studio.photos';
const maxBytes=20*1024*1024;
const bad=()=>Error('Arquivo incompatível. Abra um projeto salvo nesta ferramenta.');
function fields(source,schema){
 if(!source||typeof source!=='object'||Array.isArray(source)||Object.keys(source).length!==Object.keys(schema).length)throw bad();
 const clean={};
 for(const [key,max] of Object.entries(schema)){
  const value=source[key];
  if(typeof value!=='string'||value.length>max||/[\u0000\r]/.test(value))throw bad();
  if(!['intro','body'].includes(key)&&value.includes('\n'))throw bad();
  if((key==='contact'||key==='link')&&value)safeUrl(value);
  if(key==='price'&&value)cents(value);
  if(key==='date'&&value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000')||new Date(value+'T12:00:00Z').toJSON()?.slice(0,10)!==value))throw bad();
  if(key==='hour'&&value&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw bad();
  clean[key]=value;
 }
 return clean;
}
async function validate(data,slug,verifyPhotos){
 if(data?.kind!==kind||data.version!==1||data.slug!==slug||!Array.isArray(data.items)||
    !data.items.length||data.items.length>12)throw bad();
 const event=slug==='criar-pagina-evento';
 const withPrice=['criar-vitrine','criar-catalogo','criar-cardapio'].includes(slug);
 const withPhotos=withPrice||slug==='criar-portfolio'||slug==='criar-pagina-comercial';
 if(!withPhotos&&!event&&!['criar-link-na-bio','criar-pagina-recomendacoes'].includes(slug))throw bad();
 const page=fields(data.page,{title:100,intro:800,theme:12,layout:12,contact:500,...(event?{date:10,place:180}:{})});
 if(!['forest','ocean','wine'].includes(page.theme)||!['list','cards'].includes(page.layout))throw bad();
 const items=[];
 for(const record of data.items){
  const extra=withPrice?{cat:60,price:500}:event?{hour:5}:{link:500};
  const row=fields(record,{name:100,body:550,...extra,picture:withPhotos?1600000:0});
  // Only accept the inline JPEG format produced by the editor. Never load URLs.
  if(row.picture){
   if(!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(row.picture))throw bad();
   if(verifyPhotos){
    const img=new Image();
    img.src=row.picture;
    try{await img.decode();}catch{throw Error('Uma foto do projeto está ilegível. O trabalho atual foi mantido.');}
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth>900||img.naturalHeight>800)throw bad();
   }
  }
  items.push(row);
 }
 return {kind,version:1,slug,page,items};
}
export async function downloadProject(slug,page,items){
 const project=await validate({kind,version:1,slug,page,items},slug,false);
 if(new Blob([JSON.stringify(project,null,2)]).size>maxBytes)throw Error('O projeto ultrapassou 20 MB. Reduza o tamanho das fotos.');
  jsonFile(project,slug+(['criar-link-na-bio','criar-pagina-evento','criar-pagina-recomendacoes'].includes(slug)?'-projeto.json':'-com-fotos.json'));
}
export async function readProject(file,slug){
 const data=await readJson(file,maxBytes/1024/1024);
 if(data?.kind==='tamao.publica'){
  const {publicationDocument}=await import('../publica-document-v1.js');
  return validate(publicationDocument(data).content,slug,true);
 }
 return validate(data,slug,true);
}
