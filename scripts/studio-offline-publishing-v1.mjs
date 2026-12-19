// Only the fields and layouts selected for the purchased edition accompany it.
export function publish([title,by,intro,detail,accent,theme],r,{root,add,h,lines,link,page,file}){
 const color=h.color(accent),ink=h.ink(color);
 const wide=theme==='Editorial', cards=theme==='Mosaico';
 const data=lines(detail,r.fields.length,60);
 const header=(par,part)=>{
  const el=add(par,'header');
  el.style.cssText='padding:clamp(16px,4vw,40px);border-radius:16px;break-inside:avoid;'+(wide?'background:'+color+';color:'+ink:'background:white;color:#173e37;border-top:10px solid '+color);
  add(el,'small',r.eyebrow.toUpperCase()+'  /  '+part);
  add(el,'h1',title).style.fontFamily=wide?'Georgia,serif':'system-ui';
  add(el,'strong',by);add(el,'p',intro);
 };
 const section=(p,row,i,compact=false)=>{
  const a=add(p,'article');a.id='item-'+(i+1);
  a.style.borderLeft='5px solid '+color;
  add(a,'small',r.fields[0].toUpperCase()+' · '+String(i+1).padStart(2,'0'));
  add(a,'h2',row[0]);
  row.slice(1).forEach((s,j)=>{
   const key=r.fields[j+1];
   add(a,'small',key.toUpperCase()).style.fontWeight='bold';
   if(key==='Link'){
    const anchor=add(add(a,'p'),'a',s);anchor.href=link(s);anchor.rel='noopener noreferrer';anchor.referrerPolicy='no-referrer';anchor.target='_blank';
   }else add(a,'p',s).style.fontSize=key==='Preço'?'1.35em':'1em';
  });
  if(compact)add(a,'strong',by);
  return a;
 };
 const index=(par)=>{
  const list=add(par,'ol');
  data.forEach(([name],i)=>{const a=add(add(list,'li'),'a',name);a.href='#item-'+(i+1);});
 };
 header(root,theme);
 if(r.index){add(root,'h2','Índice');index(root);}
 let group;
 const size=r.size||data.length;
 data.forEach((row,i)=>{
  if(i%size===0)group=add(root,'section',undefined,(cards?'grid ':'')+(r.size?'folio':''));
  const a=section(group,row,i);
  if(theme==='Essencial')a.style.cssText='border:0;border-radius:0;border-bottom:2px solid '+color+';padding:10px';
  if(r.cards)file('cartao-'+(i+1)+'.html',page(section(null,row,i,true)),'text/html');
 });
 const alt=add(null,'section');
 header(alt,r.extra);
 const body=add(alt,'div',undefined,r.grid?'grid':'');
 data.forEach((row,i)=>{
  const box=add(body,'article');
  add(box,'h2',row[0]);
  for(const k of r.order||row.slice(1).map((_,j)=>j+1)){
   const n=add(box,'p');add(n,'strong',r.fields[k]+'   ');
   if(r.fields[k]==='Link')add(n,'a',row[k]).href=link(row[k]);
   else add(n,'span',row[k]);
  }
  if(r.sign)add(box,'p','\n____________________________\n'+r.sign);
 });
 file(r.name+'.html',page(alt),'text/html');
 file('conteudo.txt',[title,by,intro,...data.map(row=>row.map((s,i)=>r.fields[i]+'\n'+s).join('\n'))].join('\n\n'));
 return {summary:data.length+' seção(ões) · '+theme+' e '+r.extra};
}

export function paperwork([brand,recipient,topic,body,closing,color,style],r,{root,add,h,file,page}){
 const accent=h.color(color);
 const font=style==='Clássico'?'Georgia,serif':'system-ui';
 const build=(model,j)=>{
  const box=add(null,'section',undefined,'folio');
  box.style.cssText='background:white;padding:clamp(15px,4vw,36px);font-family:'+font+';border-top:6px solid '+accent;
  const head=add(box,'header');
  if(style==='Destaque')head.style.cssText='padding:20px;background:'+accent+';color:'+h.ink(accent);
  if(style==='Clássico')head.style.textAlign='center';
  add(head,'small',brand.toUpperCase());add(head,'h1',model[0]);add(head,'h2',topic);
  add(head,'p',recipient);add(box,'hr');
  const list=body.split(/\n+/).filter(v=>v.trim());
  h.check(list.length<=80,'Limite de 80 parágrafos.');
  if(r.cover&&j===0){head.className='cover';head.style.breakAfter='page';}
  add(box,'p',model[1]);
  if(j===1&&!r.letter){
   const ol=add(box,'ol');list.forEach(v=>add(ol,'li',v));
  }else for(const v of list)add(box,'p',v).style.marginBlock='1rem';
  add(box,'hr');add(box,'h3',model[2]);add(box,'p',closing);add(box,'strong',brand);
  return box;
 };
 r.models.forEach((m,j)=>{
  const node=build(m,j);
  file('modelo-'+(j+1)+'.html',page(node,r.cover&&j===0?'@media print{.cover{break-after:page}}':''),'text/html');
  root.append(node);
  file('modelo-'+(j+1)+'.txt',[brand,m[0],topic,recipient,m[1],body,m[2],closing,brand].join('\n\n'));
 });
 return {summary:r.models.length+' modelos coordenados · '+style};
}

export function printBatch([brand,sub,raw,color],cfg,{root,add,h,file,page,lines,csv}){
 const accent=h.color(color),rows=lines(raw,cfg.cols.length,150);
 const generated=[];
 for(let i=0;i<rows.length;i++){
  const row=rows[i];
  const sheet=add(root,'article',undefined,cfg.full?'folio':'');
  sheet.style.borderTop='6px solid '+accent;
  add(sheet,'small',brand+' • '+String(i+1).padStart(3,'0'));
  const [title,description,foot]=cfg.render.map(t=>t.replace(/\{(\d+)\}/g,(_,n)=>row[Number(n)]));
  add(sheet,'h2',title);add(sheet,'p',description);
  if(cfg.price){
   const n=h.money(row[2]);h.check(n>0,'O valor precisa ser positivo.');
   add(sheet,'strong',h.reais(n));row[2]=h.reais(n);
  }
  if(cfg.date)h.date(row[cfg.date]);
  if(cfg.full){sheet.style.padding='min(8vw,25mm)';sheet.style.textAlign='center';sheet.style.fontFamily='Georgia,serif';sheet.style.fontSize='1.2rem';}
  if(cfg.stamps){
   const g=add(sheet,'div');g.style.display='flex';g.style.flexWrap='wrap';g.style.gap='6px';
   for(let k=1;k<=h.integer(row[1],1,30);k++){
    const v=add(g,'strong',k);v.style.cssText='border:1px dashed #55685d;padding:10px;border-radius:50%;min-width:11mm;text-align:center';
   }
  }
  add(sheet,'p',foot);add(sheet,'small',sub);
  if(cfg.sign)add(sheet,'p','\n__________________________\n'+brand);
  if(cfg.single)file('via-'+(i+1)+'.html',page(sheet),'text/html');
  generated.push(row);
 }
 if(!cfg.full&&!cfg.sign)root.className='grid';
 file('lista.csv',csv([cfg.cols,...generated]),'text/csv');
 return {summary:rows.length+' registro(s) conferidos'};
}

export function schedule([title,period,raw,theme],cfg,{root,add,h,lines,file,csv}){
 const data=lines(raw,3,250),year=h.integer(period.slice(0,4),1900,2200),month=cfg.year?1:h.integer(period.slice(5,7),1,12);
 h.check(cfg.year?/^\d{4}$/.test(period):/^\d{4}-\d\d$/.test(period),'Informe o período no formato indicado.');
 const colors=theme==='Oceano'?['#145980','#005361','#424483','#6a3d72','#2c627d']:theme==='Terracota'?['#98411b','#794c27','#813349','#4f4b2a','#93423d']:['#075f4b','#883f65','#365798','#88561f','#523875','#933820','#2e636e'];
 const keys=[...new Set(data.map(r=>r[1]))];
 const items=data.map(([d,k,t])=>{
  const date=h.iso(h.date(d));h.check(date.startsWith(period+'-'),'Existe uma data fora do período escolhido.');
  return [date,k,t];
 }).sort(([a],[b])=>a.localeCompare(b));
 add(root,'h1',title).style.color=colors[0];add(root,'p',keys.join(' · '));
 for(let n=0;n<(cfg.year?12:1);n++){
  const m=month+n,day=Date.UTC(year,m-1,1)/86400000;
  const box=add(root,'article',undefined,n?'folio':'');
  add(box,'h2',new Date(day*86400000).toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}));
  const grid=add(box,'div');grid.style.cssText='display:grid;grid-template-columns:repeat(7,minmax(0,1fr));font-size:clamp(10px,2vw,15px);gap:2px';
  for(const d of ['D','S','T','Q','Q','S','S'])add(grid,'b',d);
  for(let i=0;i<h.dow(day);i++)add(grid,'span');
  for(let i=0;i<(Date.UTC(year,m,1)/86400000-day);i++){
   const matches=items.filter(row=>row[0]===h.iso(day+i));
   const el=add(grid,'div');el.style.cssText='background:#eff4f1;padding:3px;min-height:40px;overflow-wrap:anywhere';
   add(el,'b',i+1);
   for(const [,key] of matches){
    const v=add(el,'div',key);v.style.color=colors[keys.indexOf(key)%colors.length];
   }
  }
  for(const [date,key,event] of items.filter(row=>Number(row[0].slice(5,7))===m)){
   const p=add(box,'p');add(p,'strong',date.slice(-2)+' · '+key+' — ').style.color=colors[keys.indexOf(key)%colors.length];
   add(p,'span',event);
  }
 }
 const rows=items.map(([iso,k,v])=>[iso.split('-').reverse().join('/'),k,v,...(cfg.editorial?[(/vídeo|reels/i.test(k)?'Abertura • demonstração • convite':/email|e-mail/i.test(k)?'Assunto • contexto • oferta • link':'Título • dica • exemplo • pergunta')]:[])]);
 file('programacao.csv',csv([['Dia',cfg.group,'Descrição',...(cfg.editorial?['Roteiro']:[])],...rows]),'text/csv');
 return {summary:items.length+' compromisso(s) · '+keys.length+' grupo(s)'};
}
