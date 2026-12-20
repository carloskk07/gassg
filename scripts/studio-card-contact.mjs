// Shared by the local card editor and its contract tests. A detected destination
// is only a suggestion. The author must opt in before any code or link is made.
export function cardContact(mode,raw) {
 const text=String(raw||'').trim();
 if(!text||text.length>140||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text))return null;
 if(mode==='whatsapp'){
  if(!/^\+?[\d(). \-]+$/.test(text))return null;
  let n=text.replace(/[(). \-]/g,'');
  if(/^\+?55\d{10,11}$/.test(n))n=n.replace(/^\+?55/,'');
  if(!/^[1-9]\d(?:[2-5]\d{7}|9\d{8})$/.test(n))return null;
  const number='('+n.slice(0,2)+') '+n.slice(2,-4)+'-'+n.slice(-4);
  return {url:'https://wa.me/55'+n,label:'WhatsApp',display:number};
 }
 if(mode==='email'){
  if(!/^[\w+-]+(?:\.[\w+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(text))return null;
  return {url:'mailto:'+text,label:'E-mail',display:text};
 }
 if(mode==='site'){
  if(!/^https:\/\/[a-z0-9.-]+(?:[/?#]|$)/i.test(text)||/[\s\\]|%(?:0a|0d|00)/i.test(text))return null;
  try{
   const url=new URL(text);
   if(url.protocol!=='https:'||url.username||url.password||url.port||url.href.length>160||
     !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(url.hostname))return null;
   return {url:url.href,label:'Site',display:url.hostname};
  }catch{return null;}
 }
 return null;
}

// The PDF embeds exactly the local preview. Use a hexadecimal PDF string for
// a URL with query strings or parentheses. No external images or PDF scripts.
export async function makeContactPdf(lib,png,url) {
 const {PDFDocument,PDFName,PDFHexString}=lib;
 const doc=await PDFDocument.create({updateMetadata:false});
 const page=doc.addPage([600,337.5]);
 const image=await doc.embedPng(png);
 page.drawImage(image,{x:0,y:0,width:600,height:337.5});
 const hex=Array.from(new TextEncoder().encode(url),n=>n.toString(16).padStart(2,'0')).join('');
 const links=[[32,27,416,95],[427,91,578,247]].map(rect=>doc.context.register(doc.context.obj({
  Type:'Annot',Subtype:'Link',Rect:rect,Border:[0,0,0],
  A:{Type:'Action',S:'URI',URI:PDFHexString.of(hex)}
 })));
 page.node.set(PDFName.of('Annots'),doc.context.obj(links));
 return doc.save();
}
