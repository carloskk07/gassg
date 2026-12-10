// Candidate: personalized participation certificates, no assertion of accredited qualification.
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
import {archive} from './studio-collection/zip.js';
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const clean=(s,min,max)=>{
 if(typeof s!=='string'||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('INVALID_CERTIFICATE_TEXT');
 const v=s.trim().normalize('NFC');if(Array.from(v).length<min||Array.from(v).length>max)throw Error('INVALID_CERTIFICATE_TEXT');return v;
};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function dateLabel(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2100-12-31')throw Error('INVALID_CERTIFICATE_DATE');
 const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error('INVALID_CERTIFICATE_DATE');return v.split('-').reverse().join('/');
}
export function renderStudioCertificateBatch(input){
 if(!exact(input,['brand','event','date','issuer','participants'])||!Array.isArray(input.participants)||input.participants.length<1||input.participants.length>100)throw Error('INVALID_CERTIFICATE_BATCH');
 const b=studioBrandProfile(input.brand),event=clean(input.event,1,110),date=dateLabel(input.date),issuer=clean(input.issuer,1,80);
 const ids=new Set(),names=new Set();
 const text=(value,x,y,size,color,max,weight=500)=>{
  const fit=Array.from(value).length*size>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':'';
  return '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="sans-serif" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'"'+fit+'>'+esc(value)+'</text>';
 };
 return Object.freeze(input.participants.map((p,i)=>{
  if(!exact(p,['id','name'])||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(p.id)||ids.has(p.id))throw Error('INVALID_PARTICIPANT');
  const name=clean(p.name,1,100);ids.add(p.id);
  // Names may repeat (different participants); IDs, not names, identify individual artifacts.
  names.add(name);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1404 993"><rect width="1404" height="993" fill="#ffffff"/><rect x="24" y="24" width="1356" height="945" rx="8" fill="none" stroke="'+b.primary+'" stroke-width="12"/><rect x="52" y="52" width="1300" height="889" fill="none" stroke="'+b.accent+'" stroke-width="3"/><rect x="90" y="90" width="1224" height="100" rx="12" fill="'+b.primary+'"/>'+text(b.name,702,154,42,b.primaryInk,1100,700)+text('CERTIFICADO DE PARTICIPAÇÃO',702,275,48,'#17251f',1180,750)+text('Certificamos a participação de',702,365,30,'#25352e',1180)+text(name,702,475,58,'#17251f',1180,750)+'<rect x="302" y="505" width="800" height="5" fill="'+b.accent+'"/>'+text('na atividade',702,570,28,'#25352e',1180)+text(event,702,645,39,'#17251f',1180,650)+text('Data: '+date,702,715,28,'#25352e',1180)+text('Responsável declarado: '+issuer,702,820,27,'#25352e',1180)+text('Documento produzido com os dados informados pelo organizador.',702,900,20,'#25352e',1180)+'</svg>';
  return Object.freeze({name:'certificado-'+String(i+1).padStart(3,'0')+'-'+p.id+'.svg',content:svg,mime:'image/svg+xml'});
 }));
}
export async function packageStudioCertificateBatch(input){
 const assets=renderStudioCertificateBatch(input);
 return Object.freeze({count:assets.length,files:Object.freeze(assets.map(a=>a.name)),zip:await archive(assets.map(a=>({name:a.name,blob:new Blob([a.content],{type:a.mime})})))});
}
