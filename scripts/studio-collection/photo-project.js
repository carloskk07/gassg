// Portable drafts have their own format. They never enter the account document.
import {readJson,jsonFile,cents,safeUrl} from './ui.js';

const kind='tamao.studio.photos';
const maxBytes=20*1024*1024;
const bad=()=>Error('Arquivo incompatível. Abra um projeto com fotos salvo nesta ferramenta.');
function fields(source,schema){
 if(!source||typeof source!=='object'||Array.isArray(source)||Object.keys(source).length!==Object.keys(schema).length)throw bad();
 const clean={};
 for(const [key,max] of Object.entries(schema)){
  const value=source[key];
  if(typeof value!=='string'||value.length>max||/[\u0000\r]/.test(value))throw bad();
  if(!['intro','body'].includes(key)&&value.includes('\n'))throw bad();
  if((key==='contact'||key==='link')&&value)safeUrl(value);
  if(key==='price'&&value)cents(value);
  clean[key]=value;
 }
 return clean;
}
async function validate(data,slug,verifyPhotos){
 if(data?.kind!==kind||data.version!==1||data.slug!==slug||!Array.isArray(data.items)||
    !data.items.length||data.items.length>12)throw bad();
 const page=fields(data.page,{title:100,intro:800,theme:12,layout:12,contact:500});
 if(!['forest','ocean','wine'].includes(page.theme)||!['list','cards'].includes(page.layout))throw bad();
 const items=[];
 for(const record of data.items){
  const extra=slug==='criar-cardapio'?{cat:60,price:500}:{link:500};
  const row=fields(record,{name:100,body:550,...extra,picture:1600000});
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
 jsonFile(project,slug+'-com-fotos.json');
}
export async function readProject(file,slug){
 return validate(await readJson(file,maxBytes/1024/1024),slug,true);
}
