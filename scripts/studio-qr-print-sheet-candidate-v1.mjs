// Pure internal candidate for printable static QR labels. No payment or entitlement.
import {renderStudioQrVector} from './studio-qr-vector-candidate-v1.mjs';
export function renderStudioQrPrintSheet(items,{columns=3}={}){
 if(!Array.isArray(items)||items.length<1||items.length>24||!Number.isInteger(columns)||columns<2||columns>4)throw Error('INVALID_SHEET');
 const width=210,height=297,margin=10,cellW=(width-margin*2)/columns,cellH=46,rows=Math.floor((height-margin*2)/cellH),capacity=rows*columns;
 const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const seen=new Set();
 const labels=items.map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).length!==3||!['id','label','matrix'].every(k=>Object.hasOwn(item,k)))throw Error('INVALID_LABEL');
  if(typeof item.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(item.id)||seen.has(item.id)||typeof item.label!=='string'||item.label.trim().length<1||Array.from(item.label).length>28||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(item.label))throw Error('INVALID_LABEL');
  // Require the actual validated existing SVG renderer; retain 4-module quiet zone.
  const size=item.matrix?.length;
  const svg=renderStudioQrVector(item.matrix,{palette:'black',quiet:4});
  if(34/(size+8)<0.30)throw Error('QR_TOO_DENSE_FOR_LABEL');
  seen.add(item.id);
  return {label:escape(item.label.trim()),svg};
 });
 const pages=[];
 for(let offset=0;offset<labels.length;offset+=capacity){
  const parts=labels.slice(offset,offset+capacity).map((item,i)=>{
   const x=margin+(i%columns)*cellW,y=margin+Math.floor(i/columns)*cellH,mid=x+cellW/2;
   const qr=item.svg.replace('<svg ','<svg x="'+(mid-17).toFixed(3)+'" y="'+(y+2).toFixed(3)+'" width="34" height="34" ');
   return '<rect x="'+x.toFixed(3)+'" y="'+y.toFixed(3)+'" width="'+cellW.toFixed(3)+'" height="46" fill="none" stroke="#a0a0a0" stroke-width=".15" stroke-dasharray="1 1"/>'+qr+'<text x="'+mid.toFixed(3)+'" y="'+(y+42).toFixed(3)+'" text-anchor="middle" font-family="sans-serif" font-size="2.2" fill="#000">'+item.label+'</text>';
  });
  pages.push('<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/>'+parts.join('')+'</svg>');
 }
 return Object.freeze({format:'A4',labelCount:items.length,columns,capacity,files:Object.freeze(pages)});
}
