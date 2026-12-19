export function pricing([raw],cfg,{root,h,table,lines,csv,file}){
 const rows=lines(raw,cfg.sale?5:4,500).map(([label,p,a,b,c])=>{
  const price=h.money(p),discount=h.pct(b);
  h.check(price>0,'Preço inválido.');
  const amount=price-h.ratio(price,discount,10000);
  if(cfg.sale){
   const cost=h.money(a),fee=h.ratio(amount,h.pct(c),10000),net=amount-fee-cost;
   return [label,h.reais(price),h.reais(amount),h.reais(fee),h.reais(cost),h.reais(net),amount?h.br(net*100/amount)+'%':'Sem receita'];
  }
  const qty=h.integer(a,1,10000);
  return [label,h.reais(price),qty,h.br(discount/100)+'%',h.reais(amount),h.reais(amount*qty),h.reais((price-amount)*qty)];
 });
 const data=[cfg.sale?['Canal','Preço','Após desconto','Taxa','Custo','Resultado','Margem']:['Promoção','Preço','Unidades','Desconto','Final unitário','Total','Economia'],...rows];
 table(root,data);file('comparativo.csv',csv(data),'text/csv');return {summary:rows.length+' cenários · arredondamento por unidade'};
}

export function agenda([limit,raw],r,{root,add,h,lines,csv,table,file}){
 const cap=h.integer(limit,1,1440);
 const entries=lines(raw,4,400).map(([d,a,b,label])=>{
  h.check(h.time(a)<h.time(b),'O término deve ser posterior ao início no mesmo dia.');
  return {d:h.iso(h.date(d)),a,b,label};
 }).sort((x,y)=>(x.d+x.a).localeCompare(y.d+y.a));
 const groups=new Map(),ical=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tamao//Agenda//PT-BR','CALSCALE:GREGORIAN'];
 const compact=s=>s.replace(/[-:]/g,'');
 const stamp=compact(new Date().toISOString().slice(0,19))+'Z';
 for(const {d,a,b,label} of entries){
  const row=groups.get(d)||{used:0,last:0,n:0};
  h.check(row.last<=h.time(a),'Conflito de horários em '+d+'.');
  row.last=h.time(b);row.n++;row.used+=h.time(b)-h.time(a);groups.set(d,row);
  ical.push('BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@agenda.tamao','DTSTAMP:'+stamp,'DTSTART:'+compact(d+'T'+a)+'00','DTEND:'+compact(d+'T'+b)+'00','SUMMARY:'+h.esc(label),'END:VEVENT');
 }
 ical.push('END:VCALENDAR');
 const rows=[['Dia','Reservas','Minutos','Ocupação','Livre (min)','Excedente'],...Array.from(groups,([d,v])=>[d.split('-').reverse().join('/'),v.n,v.used,h.br(v.used*100/cap)+'%',Math.max(0,cap-v.used),Math.max(0,v.used-cap)])];
 table(root,rows);add(root,'p','Horários locais, sem conversão de fuso. São considerados somente dias com registros.');
 file('agenda.ics',ical.map(h.fold).join('\r\n')+'\r\n','text/calendar');file('ocupacao.csv',csv(rows),'text/csv');
}
export function survey([title,raw],r,{root,h,add,table,lines,csv,file,page}){
 const rows=lines(raw,2,500);
 const data=[['Pergunta','Resposta','Quantidade','Participação']];
 add(root,'h1',title);const template=add(null,'section');add(template,'h1',title);
 const short=add(null,'section');add(short,'h1',title);
 for(const [q,group] of h.group(rows,r=>r[0])){
  const box=add(root,'article');add(box,'h2',q);
  const answers=h.group(group,r=>r[1]);
  const item=add(template,'article');add(item,'h3',q);add(item,'p','\n____________________________________\n');
  add(short,'h3',q);
  for(const [a,list] of answers){
   const per=list.length*100/group.length;
   const value=h.br(per,1)+'%';
   data.push([q,a,list.length,value]);add(box,'p',a+' · '+list.length+' ('+value+')');
   const bar=add(box,'div');bar.style.cssText='height:10px;background:#16765b;border-radius:4px;width:'+per+'%';
   add(short,'p','□  '+a);
  }
  if(r.rating){
   const total=h.sum(group,row=>h.integer(row[1],1,5));
   add(box,'strong','Média '+h.br(total/group.length)+' de 5');
  }
 }
 file('respostas.csv',csv(data),'text/csv');
 if(!r.rating){file('aberto.html',page(template),'text/html');file('alternativas.html',page(short),'text/html');}
 return {summary:rows.length+' respostas · percentual por pergunta'};
}
export function passwords([count,size,profile],r,{root,h,add,file}){
 const qty=h.integer(count,1,100),n=h.integer(size,16,96);
 const chars=['abcdefghijkmnopqrstuvwxyz','ABCDEFGHJKLMNPQRSTUVWXYZ','23456789'];
 if(profile==='Com símbolos')chars.push('#!%-_.+@?');
 const all=chars.join('');
 const index=m=>{let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0];}while(x>=4294967296-4294967296%m);return x%m;};
 const out=[];
 for(let i=0;i<qty;i++){
  let s;do{s=Array.from({length:n},()=>all[index(all.length)]).join('');}while(!chars.every(c=>Array.from(s).some(x=>c.includes(x))));
  out.push(s);
 }
 add(root,'p','O arquivo contém senhas em texto aberto. Guarde-as em local seguro e limpe o resultado após o uso.');
 const show=add(root,'details');add(show,'summary','Exibir senhas nesta tela');for(const x of out)add(show,'p',x);
 file('senhas.txt',out.join('\r\n'));return {private:true,summary:qty+' senhas geradas no aparelho'};
}
export function examine([before,after],r,{root,h,add,file,csv,table}){
 if(r.compare){
  const a=before.split(/\s+/),b=after.split(/\s+/);
  h.check(a.length<=1200&&b.length<=1200,'Compare até 1.200 palavras de cada vez.');
  const m=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)m[i][j]=a[i]===b[j]?1+m[i+1][j+1]:Math.max(m[i+1][j],m[i][j+1]);
  const diff=[['Ação','Palavra']];let i=0,j=0;
  const body=add(root,'p');
  while(i<a.length||j<b.length){
   if(a[i]===b[j]){add(body,'span',a[i++]+' ');j++;continue;}
   const del=i<a.length&&(j===b.length||m[i+1][j]>=m[i][j+1]);
   const word=del?a[i++]:b[j++];
   diff.push([del?'Removida':'Incluída',word]);
   add(body,del?'del':'ins',word+' ').style.color=del?'#9c2b20':'#006348';
  }
  const rules=[['Regra','Antes','Depois'],...[
   ['Espaços em excesso',/ {2,}/g],['Espaço antes da pontuação',/\s+[.,!?]/g],['Palavras repetidas',/(?:^|\s)(\p{L}+)\s+\1(?=\s|[.,!?]|$)/giu],
   ['Frases com mais de 25 palavras',null]
  ].map(([t,re])=>[t,...[before,after].map(s=>re?(s.match(re)||[]).length:s.split(/[.!?]/).filter(l=>l.trim().split(/\s+/).length>25).length)])];
  table(root,rules);file('revisao.csv',csv([...rules,...diff]),'text/csv');
  return {summary:(diff.length-1)+' exclusões ou inclusões · espaços ignorados no comparativo'};
 }
 const parts=before.match(/[^.!?\n]+[.!?]*/gu)?.map(s=>s.trim()).filter(Boolean)||[];
 h.check(parts.length>=3&&parts.length<=600,'Use de 3 a 600 frases separadas por pontuação ou quebra de linha.');
 const words=s=>new Set(s.toLocaleLowerCase('pt-BR').match(/[\p{L}\d]{4,}/gu)||[]);
 const keys=parts.map(words),freq=new Map();
 keys.forEach(row=>row.forEach(w=>freq.set(w,(freq.get(w)||0)+1)));
 const rank=keys.map((row,i)=>[i,h.sum([...row],w=>freq.get(w))/Math.sqrt(row.size||1)]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
 for(const [k,rate] of [['Essencial',.15],['Intermediário',.4],['Detalhado',.7]]){
  const selected=rank.slice(0,Math.ceil(parts.length*rate)).sort((a,b)=>a[0]-b[0]).map(([i])=>parts[i]).join(' ');
  const a=add(root,'article');add(a,'h2',k);add(a,'p',selected);file('resumo-'+Math.round(rate*100)+'.txt',selected);
 }
 return {summary:'Seleção por frequência de termos · confira o sentido no documento original'};
}
export function workbook([count],r,{root,add,h,file,table}){
 const n=h.integer(count,5,300);
 const sheets=[
  ['estoque',['Saldo inicial','Entradas','Saídas','Saldo final','Custo unitário','Valor em estoque'],{3:'=A#+B#-C#',5:'=D#*E#'},'Saldo final = início + entradas − saídas. Valor = saldo × custo.'],
  ['caixa',['Saldo inicial','Receitas','Despesas','Saldo final','Meta','Diferença'],{3:'=A#+B#-C#',5:'=D#-E#'},'Saldo final soma receitas e desconta despesas. Diferença = saldo − meta.'],
  ['vendas',['Unidades','Preço unitário','Custo unitário','Taxas em reais','Receita','Resultado'],{4:'=A#*B#',5:'=E#-A#*C#-D#'},'Resultado = receita − custo das unidades − taxas em reais.']
 ];
 const rows=[['Planilha','Cálculo']];
 for(const [name,cols,formulas,note] of sheets){
  const text=[cols.join(';')];
  for(let i=2;i<n+2;i++)text.push(cols.map((_,j)=>formulas[j]?.replaceAll('#',String(i))||'').join(';'));
  file(name+'.csv','\ufeff'+text.join('\r\n'),'text/csv');rows.push([name,note]);
 }
 table(root,rows);add(root,'p','Importe em uma planilha com separador ponto e vírgula e avaliação de fórmulas. Digite somente nas colunas vazias. Guarde uma cópia no formato nativo do editor para preservar as fórmulas.');
}
export function exercises([level,theme],r,{root,h,add,file,page}){
 const n=h.integer(level,2,100),a=add(root,'section'),b=add(root,'section',undefined,'folio');
 add(a,'h1',theme);add(b,'h1','Gabarito · '+theme);
 for(let i=1;i<=10;i++){
  const x=n+i,y=i+2,total=x*y;
  const tasks=[[x+' bandejas com '+y+' peças cada. Quantas peças há no total?',x+' × '+y+' = '+total],
   ['Distribua '+total+' peças igualmente em '+y+' caixas. Quantas cabem em cada uma?',total+' ÷ '+y+' = '+x],
   ['Há '+total+' vagas e '+x+' já foram ocupadas. Quantas ainda estão livres?',total+' − '+x+' = '+(total-x)]];
  const [q,ans]=tasks[(i-1)%3];add(a,'p',i+'. '+q+'  _______');add(b,'p',i+'. '+ans);
 }
 file('atividades.html',page(a),'text/html');file('gabarito.html',page(b),'text/html');
}
