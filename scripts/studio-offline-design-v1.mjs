export function vector([title,detail,cta,accent,secondary],r,{root,h,add,file,escape,csv}){
 const a=h.color(accent),b=h.color(secondary),e=escape;
 h.check(a!==b,'Use duas cores diferentes.');
 h.check(title.length<=52&&detail.length<=100&&cta.length<=50,'Use até 52 caracteres no título, 100 no texto e 50 na chamada.');
 const ink=h.ink(a),paper=h.ink(b);
 const preview=add(root,'div',undefined,'grid');
 const roles=[];
 function design(w,t,kind,index,action){
  const s=Math.min(w,t),p=s*.085;
  const circle=(x,y,n,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+n+'" fill="'+fill+'"/>';
  const rect=(x,y,z,u,c,rad=0)=>'<rect x="'+x+'" y="'+y+'" width="'+z+'" height="'+u+'" fill="'+c+'" rx="'+rad+'"/>';
  const line=(v,x,y,max,base,c,weight=700)=>{
   const z=Math.min(base,max/Math.max(1,Array.from(v).length*.68));
   return '<text x="'+x+'" y="'+y+'" font-family="Arial, sans-serif" font-weight="'+weight+'" font-size="'+z+'" fill="'+c+'"'+(z<base?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+e(v)+'</text>';
  };
  const lower=r.logo ? .71 : .62;
  const emblem=kind==='orb'?circle(w*.82,t*.115,s*.25,b)+circle(w*.82,t*.115,s*.12,a):
   kind==='fold'?'<path fill="'+b+'" d="M '+(w*.32)+' 0 H '+w+' V '+(t*.36)+' Z"/>'+
    '<path fill="'+ink+'" opacity=".24" d="M '+(w*.48)+' 0 H '+w+' V '+(t*.26)+' Z"/>':
   Array.from({length:10},(_,j)=>rect(w*.45+j*w*.06,p/2+Math.sin(j*.82)*s*.04,w*.035,t*.23,b,w*.03)).join('');
  const art=rect(0,0,w,t,a)+emblem+rect(p,t*.22,p*.8,p*.8,ink,p*.12)+
    line(title,p,t*.51,w-2*p,s*.103,ink,800)+line(r.logo?detail+' · '+cta:detail,p,t*lower,w-2*p,s*.048,ink,400)+
    (r.logo?'':rect(p,t*.76,w-2*p,t*.14,b,t*.07)+line(action,p*1.5,t*.847,w-3*p,s*.04,paper));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+t+'" viewBox="0 0 '+w+' '+t+'" role="img"><title>'+e(title)+'</title>'+art+'</svg>';
  const name='arte-'+index+'-'+w+'x'+t;
  file(name+'.svg',svg,'image/svg+xml');
  const card=add(preview,'article'),img=add(card,'img');
  img.alt=title;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);add(card,'p',w+' × '+t+' px');
  roles.push([name,action,w,t]);
 }
 r.sizes.forEach(([w,t],i)=>design(w,t,r.styles[i%r.styles.length],i+1,r.actions?r.actions[i].replace('{acao}',()=>cta):cta));
 if(r.logo){
  add(root,'h2','Manual de cores');
  const chart=[[a,'Fundo principal',ink],[b,'Destaques',paper]];
  chart.forEach(([c,k,v])=>{const p=add(root,'article',k+' · '+c+' · texto '+v+' · contraste '+h.br(h.contrast(c,v))+' para 1');p.style.backgroundColor=c;p.style.color=v;});
  file('marca.css',':root{--marca:'+a+';--destaque:'+b+';--sobre-marca:'+ink+';--sobre-destaque:'+paper+'}','text/css');
 }else file('formatos.csv',csv([['Arte','Chamada','Largura','Altura'],...roles]),'text/csv');
 return {summary:roles.length+' arquivos SVG com texto e formas editáveis'};
}

export function qr([text,fg,bg,margin],r,{root,h,add,file}){
 const dark=h.color(fg),light=h.color(bg),border=h.integer(margin,4,20);
 h.check(h.contrast(dark,light)>=7&&h.contrast(dark,'#000000')<h.contrast(light,'#000000'),'Use módulos escuros e fundo claro com contraste de pelo menos 7 para 1.');
 h.check(new TextEncoder().encode(text).length<=400,'Use até 400 bytes de texto.');
 qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
 const code=qrcode(0,'Q');code.addData(text,'Byte');code.make();
 const n=code.getModuleCount(),size=n+border*2;let path='';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))path+='M'+(j+border)+' '+(i+border)+'h1v1h-1z';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size*12+'" height="'+size*12+'" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="'+light+'"/><path fill="'+dark+'" d="'+path+'"/></svg>';
 file('codigo-qr.svg',svg,'image/svg+xml');const img=add(root,'img');img.src='data:image/svg+xml,'+encodeURIComponent(svg);img.alt='Código QR gerado';
 add(root,'p',text);return {summary:n+' × '+n+' módulos · margem de '+border+' módulos · confira a leitura antes de imprimir'};
}

export function labels([start,count,caption],r,{root,h,add,file,csv}){
 h.check(/^\d{12,13}$/.test(start),'Use 12 dígitos ou um EAN-13 completo.');
 const first=Number(start.slice(0,12)),n=h.integer(count,1,120);
 h.check(first+n<=1e12,'A sequência passa do limite de 12 dígitos.');
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const R=L.map(x=>x.replace(/[01]/g,k=>1-Number(k))),G=R.map(x=>x.split('').reverse().join(''));
 const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 const rows=[['Código','Identificação']];
 root.className='grid';root.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,52mm),1fr))';
 for(let i=0;i<n;i++){
  const digits=String(first+i).padStart(12,'0');
  const check=(10-Array.from(digits).reduce((a,k,j)=>a+Number(k)*(j%2?3:1),0)%10)%10;
  const full=digits+check;
  h.check(i!==0||start.length===12||start===full,'O dígito verificador informado não confere.');
  const bits='101'+Array.from(parity[Number(full[0])],(k,j)=>(k==='L'?L:G)[full[j+1]]).join('')+'01010'+Array.from(full.slice(7),k=>R[k]).join('')+'101';
  const bars=Array.from(bits,(b,j)=>b==='1'?'<rect x="'+(j+11)+'" width="1" height="'+([0,2,46,48,92,94].includes(j)?74:69)+'"/>':'').join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="37.29mm" height="27.72mm" viewBox="0 0 113 84"><rect width="113" height="84" fill="white"/>'+bars+'<text font-family="monospace" font-size="8" x="56" y="82" text-anchor="middle">'+full+'</text></svg>';
  const box=add(root,'div');box.style.cssText='padding:2mm;border:1px dashed #bbb;break-inside:avoid;text-align:center';
  add(box,'small',caption);const img=add(box,'img');img.style.display='block';img.style.margin='auto';img.src='data:image/svg+xml,'+encodeURIComponent(svg);img.alt=full;
  rows.push([full,caption]);file('ean-'+full+'.svg',svg,'image/svg+xml');
 }
 file('sequencia.csv',csv(rows),'text/csv');return {summary:n+' etiquetas com dígito verificado · imprima em escala real'};
}
export function stationery([brand,subtitle,body,contact,accent],r,{root,h,add,page,file}){
 const c=h.color(accent),ink=h.ink(c);
 const css='@page{size:A4;margin:0}@media print{main{padding:0}.sheet{break-after:page}.sheet:last-child{break-after:auto}}';
 const draw=(label,type)=>{
  const sheet=add(null,'div',undefined,'sheet');
  sheet.style.cssText='box-sizing:border-box;width:210mm;min-height:296mm;padding:12mm 15mm;background:white;color:#162e28';
  const layout=add(sheet,'div');
  layout.style.cssText='display:grid;grid-template-columns:repeat('+r.n+',1fr);gap:0;align-content:start';
  for(let j=0;j<r.copies;j++){
   const tile=add(layout,'div');
   const reverse=type===1;
   const bg=reverse?c:'#ffffff';
   tile.style.cssText='border:.2mm dashed #727a77;box-sizing:border-box;padding:'+r.pad+'mm;background:'+bg+';color:'+(reverse?ink:'#243e37')+';min-width:0;height:'+r.height+'mm;overflow-wrap:anywhere;font-size:'+r.pt+'pt;position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:center';
   if(r.business){
    for(const x of ['left','right'])for(const y of ['top','bottom']){
     const mark=add(tile,'i');mark.style.cssText='position:absolute;'+x+':0;'+y+':0;border-'+x+':.35mm solid #222;border-'+y+':.35mm solid #222;width:2.5mm;height:2.5mm';
    }
   }
   const texts=r.business?(reverse?[brand,body,contact]:[brand,subtitle,contact]):r.invite&&reverse?['Confirmação',brand,subtitle,'Nome __________________','□ Vou participar    □ Não poderei ir',contact]:[brand,subtitle,body,contact];
   texts.forEach((txt,k)=>{const n=add(tile,k===0?'strong':'div',txt);n.style.cssText='margin:1mm 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:'+(k===0?1.45:1)+'em';});
   if(!reverse)tile.style.borderTop='1.3mm solid '+c;
  }
  root.append(sheet);file(label+'.html',page(sheet,css),'text/html');
 };
 draw(r.names[0],0);draw(r.names[1],1);
 // Measure the actual font before offering files, including on narrow screens.
 const probe=root.cloneNode(true);probe.style.cssText='position:absolute;left:-9999px;visibility:hidden';
 document.body.append(probe);
 const overflow=Array.from(probe.querySelectorAll('.sheet > div > div')).some(v=>v.scrollHeight>v.clientHeight+2||v.scrollWidth>v.clientWidth+2);
 probe.remove();h.check(!overflow,'O texto excede a área de segurança. Encurte as informações para imprimir.');
 return {css,summary:'Duas folhas A4 · use os arquivos HTML em tamanho real, sem margens do navegador'};
}
