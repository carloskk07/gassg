// Internal candidate: deterministic local assets, not commercial entitlement or delivery.
export function studioBrandProfile(input){
 const keys=['name','initials','tagline','primary','accent','contact'];
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)))throw Error('INVALID_BRAND');
 const clean=(s,min,max)=>{
  if(typeof s!=='string'||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('INVALID_BRAND_TEXT');
  // Reject malformed UTF-16 and XML-incompatible noncharacters before generating SVG.
  for(const ch of s){const cp=ch.codePointAt(0);if((cp>=0xd800&&cp<=0xdfff)||(cp>=0xfdd0&&cp<=0xfdef)||(cp&0xffff)>=0xfffe)throw Error('INVALID_BRAND_TEXT');}
  const v=s.trim().normalize('NFC');if(Array.from(v).length<min||Array.from(v).length>max)throw Error('INVALID_BRAND_TEXT');
  return v;
 };
 const color=c=>{if(typeof c!=='string'||!/^#[0-9a-f]{6}$/i.test(c))throw Error('INVALID_BRAND_COLOR');return c.toLowerCase();};
 const name=clean(input.name,1,48),initials=clean(input.initials,1,4),tagline=clean(input.tagline,0,80),contact=clean(input.contact,0,80),primary=color(input.primary),accent=color(input.accent);
 if(!/^[\p{L}\p{N}]{1,4}$/u.test(initials))throw Error('INVALID_BRAND_INITIALS');
 const lum=c=>c.slice(1).match(/../g).map(x=>{const n=parseInt(x,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
 const ink=c=>{const l=lum(c);return (l+.05)/.05>=1.05/(l+.05)?'#000000':'#ffffff';};
 return Object.freeze({name,initials,tagline,primary,accent,contact,primaryInk:ink(primary),accentInk:ink(accent)});
}
export function renderStudioBrandKit(input){
 const b=studioBrandProfile(input);
 const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const text=(s,x,y,size,color,max,anchor='start',weight=600)=>{
  if(!s)return '';
  const fit=Array.from(s).length*size>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':'';
  return '<text x="'+x+'" y="'+y+'" font-family="sans-serif" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" fill="'+color+'"'+fit+'>'+esc(s)+'</text>';
 };
 const svg=(w,h,body)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
 const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
 const mark=(x,y,s)=>rect(x,y,s,s,b.primary,s*.16)+text(b.initials,x+s/2,y+s*.66,Math.round(s*.46),b.primaryInk,s*.78,'middle',750);
 const logo=svg(600,600,mark(50,50,500));
 const wordmark=svg(1200,420,rect(0,0,1200,420,b.primary)+rect(0,0,360,420,'#ffffff')+mark(45,60,300)+text(b.name,395,200,72,b.primaryInk,755)+text(b.tagline,395,280,34,b.primaryInk,755,'start',400));
 const social=(w,h)=>{
  const p=Math.round(Math.min(w,h)*.08),s=Math.round(Math.min(w,h)*.22);
  return svg(w,h,rect(0,0,w,h,b.primary)+rect(p,p,w-p*2,h-p*2,'#ffffff',p*.25)+rect(p,p,w-p*2,p*.22,b.accent)+mark(p*2,p*2,s)+text(b.name,p*2,Math.round(h*.55),Math.round(Math.min(w,h)*.10),'#17251f',w-p*4)+text(b.tagline,p*2,Math.round(h*.68),Math.round(Math.min(w,h)*.042),'#25352e',w-p*4,'start',400)+text(b.contact,p*2,Math.round(h*.82),Math.round(Math.min(w,h)*.035),'#25352e',w-p*4,'start',500));
 };
 const palette=svg(1000,600,rect(0,0,1000,600,'#ffffff')+text('Identidade visual · '+b.name,50,85,42,'#17251f',900)+rect(50,130,430,320,b.primary,18)+rect(520,130,430,320,b.accent,18)+text(b.primary,265,310,48,b.primaryInk,350,'middle')+text(b.accent,735,310,48,b.accentInk,350,'middle')+text('Cor principal',50,510,28,'#25352e',430)+text('Cor de destaque',520,510,28,'#25352e',430));
 const list=[['simbolo.svg',logo],['marca-horizontal.svg',wordmark],['post-quadrado.svg',social(1080,1080)],['story-vertical.svg',social(1080,1920)],['banner-horizontal.svg',social(1600,900)],['paleta.svg',palette],['identidade.json',JSON.stringify({schema:'studio_brand_v1',name:b.name,initials:b.initials,tagline:b.tagline,primary:b.primary,accent:b.accent,contact:b.contact},null,2)+'\n']];
 return Object.freeze(list.map(([name,content])=>Object.freeze({name,content,mime:name.endsWith('.svg')?'image/svg+xml':'application/json'})));
}
