// Each standalone ZIP gets only its own columns, examples and calculation.
const tools=new Map();
function tool(slug,fields,sample,calculate,options=[],note=''){
 if(tools.has(slug))throw Error('DUPLICATE_TOOL');
 tools.set(slug,{slug,fields:fields.split('|'),sample:sample.split('\n').map(s=>s.split('|')),calculate,options,note});
}
export const offlineDefinition=slug=>tools.get(slug);

tool('dividir-conta','Pessoa|Consumo (R$)','Ana|25,80\nCaio|19,20\nAna|5,00',(data,[shared,service],h)=>{
 const people=[...h.group(data,r=>h.key(r[0])).values()],own=people.map(rows=>h.sum(rows,r=>h.money(r[1])));
 const parts=h.split(h.money(shared),own.map(()=>1)),sub=own.map((v,i)=>v+parts[i]),total=h.sum(sub);
 const fee=h.ratio(total,h.pct(service),10000),tips=total?h.split(fee,sub):sub;
 return {headers:['Pessoa','Consumo','Compartilhado','Serviço','A pagar'],rows:people.map((rows,i)=>[rows[0][0],...[own[i],parts[i],tips[i],sub[i]+tips[i]].map(h.reais)]),summary:'Fechamento da conta · '+h.reais(total+fee)};
},[['Itens compartilhados (R$)','0'],['Serviço (%)','0']],'O valor compartilhado é dividido igualmente por nome. O serviço incide sobre o subtotal de cada pessoa.');

tool('comparar-embalagens','Marca|Conteúdo|Preço (R$)','Marca A|500|8,70\nMarca B|900|14,50',(rows,[need],h)=>{
 const required=h.number(need,3,.001);
 const data=rows.map(([brand,size,price])=>{
   const qty=h.number(size,3,.001),unit=h.money(price),n=h.ratio(required,1,qty,'ceil');
   return {brand,n,cost:h.ratio(n,unit,1),left:n*qty-required,per:unit*10/qty};
 }).sort((a,b)=>a.cost-b.cost||a.left-b.left);
 return {headers:['Marca','Preço por unidade (R$)','Embalagens','Sobra','Custo'],rows:data.map(r=>[r.brand,h.br(r.per,5),r.n,h.br(r.left/1000,3),h.reais(r.cost)]),summary:'Menor desembolso · '+h.reais(data[0].cost)};
},[['Quantidade necessária','1500']],'Use a mesma unidade em todas as linhas e no total, como gramas ou mililitros.');

tool('ajustar-receita','Receita|Ingrediente|Qtd. usada|Qtd. no pacote|Pacote (R$)|Porções','Bolo|Farinha|250|1000|6,40|8\nBolo|Leite|200|1000|5,20|8',(rows,_,h)=>{
 const result=[];
 for(const group of h.group(rows,r=>h.key(r[0])).values()){
   const portions=h.integer(group[0][5]);let total=0;
   for(const [name,item,used,pack,cost,n] of group){
     h.check(h.integer(n)===portions,'Use o mesmo rendimento em cada linha da receita.');
     const subtotal=h.ratio(h.money(cost),h.number(used,3,.001),h.number(pack,3,.001));total+=subtotal;
     result.push([name,item,h.reais(subtotal),portions,h.reais(h.ratio(subtotal,1,portions))]);
   }
   result.push([group[0][0],'Total da receita',h.reais(total),portions,h.reais(h.ratio(total,1,portions))]);
 }
 return {headers:['Receita','Ingrediente','Custo','Porções','Por porção'],rows:result,summary:'Custos dos ingredientes informados. O total é dividido antes do arredondamento por porção.'};
},[],'Use a mesma unidade para a quantidade usada e a embalagem de cada ingrediente.');

tool('regra-de-tres','Exercício|A|B|C|Tipo','Produção|2|15|5|direta\nTempo|4|12|6|inversa',(rows,_,h)=>{
 const out=[],questions=[];
 for(const [name,a,b,c,type] of rows){
   const [x,y,z]=[a,b,c].map(s=>h.number(s,4,.0001,1000000));
   const direct=h.key(type)==='direta';
   h.check(direct||h.key(type)==='inversa','Informe direta ou inversa.');
   const [n,d]=direct?[z,x]:[x,z],value=h.ratio(y,n,d);
   const exact=BigInt(y)*BigInt(n)===BigInt(d)*BigInt(value);
   questions.push([name,type,a+' corresponde a '+b,c+' corresponde a ____']);
   out.push([name,'('+b+' × '+(direct?c:a)+') ÷ '+(direct?a:c),(exact?'Exato':'Aproximado'),h.br(value/10000,4)]);
 }
 return {headers:['Gabarito','Cálculo','Precisão','Resultado'],rows:out,questions,summary:rows.length+' exercícios resolvidos'};
},[],'Use valores positivos. A primeira folha contém os exercícios e a segunda mostra as resoluções.');

tool('calcular-valor-hora','Cenário|Horas por mês|Ocupação (%)|Hora (R$)|Custos (R$)','Base|160|60|50|1200\nAgenda cheia|160|90|50|1200',(rows,_,h)=>({
 headers:['Cenário','Horas faturadas','Receita','Custos','Remuneração mensal'],
 rows:rows.map(([label,hours,load,rate,cost])=>{
   const billed=h.ratio(h.number(hours,2,0,744),h.pct(load),10000),income=h.ratio(billed,h.money(rate),100),fee=h.money(cost);
   return [label,h.br(billed/100),...[income,fee,income-fee].map(h.reais)];
 }),summary:'Remuneração estimada após os custos informados.'}));

tool('calcular-ponto-equilibrio','Produto|Preço (R$)|Custo unit. (R$)|Fixo (R$)|Meta (R$)|Volume','Produto A|25|15|1200|400|150\nProduto B|35|30|500|200|90',(rows,_,h)=>({
 headers:['Produto','Contribuição unitária','Equilíbrio (un.)','Para a meta (un.)','Volume','Saldo previsto'],
 rows:rows.map(([name,p,c,f,g,v])=>{
   const m=h.money(p)-h.money(c),fixed=h.money(f),target=h.money(g),volume=h.integer(v,0);
   const qty=n=>m>0?h.ratio(n,1,m,'ceil'):'Sem contribuição positiva';
   return [name,h.reais(m),qty(fixed),qty(fixed+target),volume,h.reais(m*volume-fixed)];
 }),summary:'Cada linha é um cenário independente.'}));

tool('ratear-desconto','Pedido|Item|Bruto (R$)|Desconto do pedido (R$)','001|Café|9,90|1,00\n001|Pão|4,90|1,00\n002|Chá|4,00|0,30',(rows,_,h)=>{
 const lines=[];let net=0;
 for(const items of h.group(rows,r=>r[0]).values()){
   const discount=h.money(items[0][3]),gross=items.map(r=>h.money(r[2]));
   h.check(items.every(r=>h.money(r[3])===discount)&&discount<=h.sum(gross),'Confira o desconto total repetido em cada linha do pedido.');
   const parts=discount?h.split(discount,gross):gross.map(()=>0);
   items.forEach(([id,name],i)=>{net+=gross[i]-parts[i];lines.push([id,name,...[gross[i],parts[i],gross[i]-parts[i]].map(h.reais)]);});
 }
 return {headers:['Pedido','Item','Bruto','Desconto rateado','Líquido'],rows:lines,summary:'Total após descontos · '+h.reais(net)};
},[],'Repita o desconto total do pedido nas linhas dele. Centavos restantes seguem os maiores restos, com desempate pela ordem das linhas.');

tool('contar-dias','Grupo|Descrição|Início|Fim','Equipe A|Projeto|01/03/2027|10/03/2027\nEquipe B|Férias|10/03/2027|25/03/2027',(rows,[group,start,end],h)=>{
 const min=start==='*'?-Infinity:h.date(start),max=end==='*'?Infinity:h.date(end);
 h.check(min<=max,'Revise a faixa selecionada.');
 const result=[];
 for(const [g,label,a,b] of rows){
   const from=h.date(a),to=h.date(b);h.check(from<=to,'Revise o intervalo de '+label+'.');
   const x=Math.max(from,min),y=Math.min(to,max);
   if(x>y||group!=='*'&&h.key(g)!==h.key(group))continue;
   const days=y-x+1;let working=Math.floor(days/7)*5;
   for(let i=0;i<days%7;i++)if(![0,6].includes(h.dow(x+i)))working++;
   result.push([g,label,h.display(x),h.display(y),days,working,days-working]);
 }
 return {headers:['Grupo','Período','De','Até','Dias','Seg. a sex.','Fim de semana'],rows:result,summary:'Contagem inclusiva no intervalo filtrado, sem feriados.'};
},[['Grupo ou *','*'],['A partir de ou *','*'],['Até ou *','*']]);

tool('calcular-prazo','Tarefa|Início|Dias|Dias da semana|Exceções ou *','Entrega|05/03/2027|2|12345|08/03/2027\nRevisão|04/03/2027|3|123456|*',(rows,_,h)=>({
 headers:['Tarefa','Início','Dias de trabalho','Dias corridos','Vencimento'],
 rows:rows.map(([task,start,n,mask,except])=>{
   h.check(/^[1-7]{1,7}$/.test(mask),'Use de 1 a 7 para os dias da semana.');
   const skip=new Set(except==='*'?[]:except.split(',').map(v=>h.date(v.trim())));
   const first=h.date(start);let last=first,count=h.integer(n,0,3660);
   while(count){last++;if(mask.includes(String(h.dow(last)||7))&&!skip.has(last))count--;}
   h.check(h.iso(last)<='2200-12-31','O prazo supera o ano 2200.');
   return [task,h.display(first),n,last-first,h.display(last)];
 }),summary:'O início não entra na contagem. Apenas as exceções informadas são descontadas.'
}),[],'Use 12345 para segunda a sexta e 1234567 para a semana toda. Informe datas de exceção separadas por vírgula ou * para nenhuma.');

tool('somar-horas','Projeto|Data|Entrada|Saída|Pausa (min)','Site|02/03/2027|08:30|12:00|15\nSite|02/03/2027|13:00|18:00|30',(rows,_,h)=>{
 const intervals=rows.map(([project,date,from,to,pause])=>{
   const day=h.date(date),start=h.time(from),end=h.time(to),mins=(end-start+1440)%1440,off=h.integer(pause,0,1439);
   h.check(mins>off,'A pausa precisa ser menor que o intervalo. Horas iguais não definem um turno.');
   return {project,date:h.display(day),month:h.iso(day).slice(0,7),start:day*1440+start,end:day*1440+start+mins,from,to,off,work:mins-off};
 }).sort((a,b)=>a.start-b.start);
 const lines=[],ends=new Map();
 for(const r of intervals){
   const key=h.key(r.project);
   h.check(!ends.has(key)||r.start>=ends.get(key),'Intervalos sobrepostos no mesmo projeto.');
   ends.set(key,r.end);
 }
 for(const part of h.group(intervals,r=>JSON.stringify([h.key(r.project),r.month])).values()){
   part.forEach(r=>{lines.push([r.project,r.date,r.from,r.to,r.off,h.duration(r.work)]);});
   lines.push([part[0].project,part[0].month,'Total','',h.sum(part,p=>p.off),h.duration(h.sum(part,p=>p.work))]);
 }
 return {headers:['Projeto','Data','Início','Fim','Pausa (min)','Horas'],rows:lines,summary:'Total registrado · '+h.duration(h.sum(intervals,p=>p.work))};
},[],'A saída antes da entrada indica virada de dia. O turno pertence ao mês em que começou.');

tool('calcular-idade','Grupo|Nome|Nascimento','Família|Ana|20/09/1992\nAmigos|Pedro|29/02/2000',(rows,[year,leap],h)=>{
 const y=h.integer(year,1900,2200);h.check(['28/02','01/03'].includes(leap),'Escolha 28/02 ou 01/03.');
 const dates=rows.map(([group,name,birth])=>{
   const iso=h.iso(h.date(birth)),age=y-Number(iso.slice(0,4));h.check(age>=0,'O ano escolhido antecede um nascimento.');
   let day=y+iso.slice(4);
   if(day.endsWith('-02-29')&&new Date(Date.UTC(y,1,29)).getUTCMonth()!==1)day=leap+'/'+y;
   return [h.date(day),group,name,age];
 }).sort((a,b)=>a[0]-b[0]);
 return {headers:['Data','Grupo','Nome','Idade que completa'],rows:dates.map(([d,...rest])=>[h.display(d),...rest]),summary:'Aniversários de '+y};
},[['Ano','2027'],['29/02 em ano comum','28/02']]);

tool('criar-contato-vcf','Nome|Telefone com país|E-mail ou *','Loja Centro|+55 11 99999-0000|loja@example.invalid\nOficina|+55 11 98888-0000|*',(rows,_,h)=>{
 const file=[],seen=new Set();
 const data=rows.map(([name,number,email])=>{
   const phone='+'+h.tel(number);
   h.check(!seen.has(phone),'Telefone repetido. Confira a agenda antes de exportar.');seen.add(phone);
   h.check(email==='*'||/^[^@\s,;:\\]+@[^@\s,;:\\]+\.[^@\s,;:\\]+$/.test(email),'Revise o e-mail de '+name+'.');
   file.push('BEGIN:VCARD','VERSION:3.0','FN:'+h.esc(name),'N:;'+h.esc(name)+';;;','TEL;TYPE=CELL:'+phone,...(email==='*'?[]:['EMAIL:'+h.esc(email)]),'END:VCARD');
   return [name,phone,email==='*'?'':email];
 });
 return {headers:['Nome','Telefone','E-mail'],rows:data,summary:data.length+' contatos para importar',file:{name:'contatos.vcf',type:'text/vcard',text:file.map(h.fold).join('\r\n')+'\r\n'}};
});

tool('criar-evento-ics','Evento|Data|Início|Duração (min)|Frequência|Vezes|Aviso antes (min)','Reunião|08/03/2027|13:30|60|semanal|4|15\nEntrega|11/03/2027|16:00|30|única|1|0',(rows,_,h)=>{
 const file=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TAMAO//Studio//PT-BR','CALSCALE:GREGORIAN'];
 const stamp=n=>new Date(n).toISOString().replace(/[-:]/g,'').slice(0,15);
 const now=stamp(Date.now())+'Z';
 const data=rows.map(([title,day,start,mins,freq,n,reminder])=>{
   const repeat=new Map([['diária','DAILY'],['semanal','WEEKLY'],['mensal','MONTHLY'],['única','']]).get(h.key(freq));
   h.check(repeat!==undefined,'Use única, diária, semanal ou mensal.');
   const count=h.integer(n,1,365),alarm=h.integer(reminder,0,40320),duration=h.integer(mins,1,10080);
   h.check(repeat||count===1,'Para evento único, use uma ocorrência.');
   const at=(h.date(day)*1440+h.time(start))*60000;
   const uid=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('');
   file.push('BEGIN:VEVENT','UID:'+uid+'@studio.tamao.com.br','DTSTAMP:'+now,'DTSTART:'+stamp(at),'DTEND:'+stamp(at+duration*60000),'SUMMARY:'+h.esc(title));
   if(repeat&&count>1)file.push('RRULE:FREQ='+repeat+';COUNT='+count);
   if(alarm)file.push('BEGIN:VALARM','TRIGGER:-PT'+alarm+'M','ACTION:DISPLAY','DESCRIPTION:'+h.esc(title),'END:VALARM');
   file.push('END:VEVENT');return [title,day,start,duration,freq,count,alarm];
 });
 file.push('END:VCALENDAR');
 return {headers:['Evento','Data','Hora','Minutos','Frequência','Vezes','Aviso (min)'],rows:data,summary:'Horários locais do calendário de destino. Nenhuma mensagem será enviada.',file:{name:'agenda.ics',type:'text/calendar',text:file.map(h.fold).join('\r\n')+'\r\n'}};
},[],'Use única, diária, semanal ou mensal. O aviso 0 desliga o lembrete. Meses sem o dia informado podem ser pulados pelo calendário.');

tool('extrair-paleta','Nome|Cor HEX','Marca|#146C51\nAcento|#E7A554',(rows,_,h)=>({
 headers:['Paleta','Uso sugerido','Fundo','Texto','Contraste'],rows:rows.flatMap(([label,hex])=>
   [['Destaque',h.color(hex)],['Fundo suave',h.mix(hex,255,.87)],['Faixa escura',h.mix(hex,0,.48)],['Apoio',h.mix(hex,255,.43)]].map(([use,color])=>{
     const ink=h.ink(color);return [label,use,color,ink,h.br(h.contrast(color,ink))+':1'];
   })),summary:'Cada variação mostra a opção de texto com maior contraste entre preto e branco.'
}),[],'Cole as cores HEX obtidas na ferramenta gratuita, uma por linha.');

tool('verificar-contraste','Aplicação|Texto HEX|Fundo HEX','Título|#86A78E|#FFFFFF\nConteúdo|#14201B|#FAFAFA',(rows,[target],h)=>{
 const limit=h.number(target,2,1,21)/100;
 return {headers:['Uso','Texto','Fundo','Contraste','Meta','Texto sugerido','Novo contraste'],rows:rows.map(([name,fg,bg])=>{
   const start=h.contrast(fg,bg),direction=h.ink(bg)==='#FFFFFF'?255:0;
   let color=h.color(fg);
   for(let i=1;i<=100&&h.contrast(color,bg)<limit;i++)color=h.mix(fg,direction,i/100);
   const possible=h.contrast(color,bg)>=limit;
   return [name,h.color(fg),h.color(bg),h.br(start,3)+':1',start>=limit?'Atende':'Abaixo',possible?color:'Troque o fundo',possible?h.br(h.contrast(color,bg),3)+':1':'—'];
 }),summary:'Meta escolhida · '+h.br(limit)+':1. A comparação usa a razão antes do arredondamento.'};
},[['Contraste mínimo','4,50']]);

tool('gerar-link-utm','URL completa|Origem|Mídia|Campanha','https://example.org/catalogo?item=2#inicio|rede|social|Semana da loja',(rows,_,h)=>({
 headers:['Campanha','Origem','Mídia','Link gerado'],rows:rows.map(([url,source,medium,campaign])=>{
   let link;try{link=new URL(url);}catch{throw Error('Revise a URL de destino.');}
   h.check(/^https?:\/\//i.test(url)&&!link.username&&!link.password,'Use links HTTP ou HTTPS sem credenciais.');
   for(const [name,value] of Object.entries({utm_source:source,utm_medium:medium,utm_campaign:campaign}))link.searchParams.set(name,value);
   return [campaign,source,medium,link.href];
 }),summary:'Links gerados · '+rows.length+'. Nenhum endereço foi acessado.'
}));

tool('remover-duplicados','Coluna A|Coluna B|Coluna C','Ana|Centro|01\nAna|centro|02\nCaio|Centro|01',(rows,[cols,ignore],h)=>{
 h.check(/^[ABC]{1,3}$/.test(cols)&&new Set(cols).size===cols.length&&['sim','não'].includes(h.key(ignore)),'Selecione A, B, C ou uma combinação sem repetir e informe sim ou não.');
 const fields=[...cols].map(c=>'ABC'.indexOf(c)),first=new Map(),unique=[];
 const data=rows.map((line,i)=>{
   const index=JSON.stringify(fields.map(j=>h.key(ignore)==='sim'?h.key(line[j]):line[j]));
   const old=first.get(index);
   if(!old){first.set(index,i+1);unique.push(line);}
   return [i+1,...line,old?'Repete a linha '+old:'Manter'];
 });
 return {headers:['Linha','A','B','C','Conferência'],rows:data,clean:[['A','B','C'],...unique],summary:'Registros únicos · '+unique.length+' / Repetições · '+(rows.length-unique.length)};
},[['Colunas da chave','AB'],['Ignorar maiúsculas','sim']],'Preserva a primeira ocorrência e remove espaços nas extremidades. A conferência mantém todas as linhas para revisão.');

tool('comparar-listas','Lista|Grupo|Chave|Valor','Pedidos|Centro|001|Pago\nCaixa|Centro|001|Pago\nPedidos|Centro|002|Pendente',(rows,_,h)=>{
 const names=[...new Set(rows.map(r=>r[0]))];h.check(names.length>=2&&names.length<=10,'Informe de duas a dez listas diferentes.');
 const data=[];
 for(const items of h.group(rows,r=>JSON.stringify([r[1],r[2]])).values()){
   const groups=h.group(items,r=>r[0]),values=names.map(name=>groups.get(name)?.map(r=>r[3]));
   const state=values.some(v=>v?.length>1)?'Chave repetida':values.some(v=>!v)?'Ausente':new Set(values.map(v=>v[0])).size>1?'Divergência':'Confere';
   data.push([items[0][1],items[0][2],...values.map(v=>v?v.join(' / '):'—'),state]);
 }
 return {headers:['Grupo','Chave',...names,'Resultado'],rows:data,summary:'Listas comparadas · '+names.length+' / Chaves para conferir · '+data.filter(r=>r.at(-1)!=='Confere').length};
});

tool('calcular-margem-lucro','Produto|Preço (R$)|Custo (R$)|Taxas (%)','Bolsa|80|47|5\nCarteira|35|20|3',(rows,[delta],h)=>{
 const step=h.pct(delta);h.check(step>0,'Use uma variação positiva.');
 return {headers:['Produto','Cenário','Preço','Custo','Taxas','Resultado','Margem'],rows:rows.flatMap(([item,price,cost,fee])=>{
   const p=h.money(price),c=h.money(cost),f=h.pct(fee);
   h.check(p>0,'O preço deve ser positivo.');
   return [['Atual',p,c],['Custo maior',p,h.ratio(c,10000+step,10000)],['Preço menor',h.ratio(p,10000-step,10000),c],['Custo maior e preço menor',h.ratio(p,10000-step,10000),h.ratio(c,10000+step,10000)]].map(([label,gross,expense])=>{
     const fees=h.ratio(gross,f,10000),net=gross-expense-fees;
     return [item,label,...[gross,expense,fees,net].map(h.reais),gross?h.br(net/gross*100)+'%':'Sem receita'];
   });
 }),summary:'Variação testada · '+h.br(step/100)+'%. Margem sobre o preço de cada cenário.'};
},[['Variação (%)','10']]);

tool('calcular-porcentagem','Item|Base|Percentual','Plano A|100|15\nPlano B|230|12,5',(rows,_,h)=>({
 headers:['Item','Base','Percentual','Parcela','Com acréscimo','Com redução'],rows:rows.map(([item,base,pct])=>{
   const a=h.number(base),b=h.number(pct,2,0,10000),part=h.ratio(a,b,10000);
   return [item,h.br(a/100),h.br(b/100)+'%',...[part,a+part,a-part].map(v=>h.br(v/100))];
 }),summary:'Cenários com valores arredondados a duas casas.'
}));

tool('calcular-quantidade-revestimento','Ambiente|Área (m²)|Perda (%)|m² por caixa|Caixa (R$)','Cozinha|10|10|2,20|85\nSala|18|8|2,20|85',(rows,_,h)=>{
 let total=0;
 const data=rows.map(([name,area,loss,box,price])=>{
   const a=h.number(area,3,.001,100000),extra=h.pct(loss),size=h.number(box,3,.001,100000);
   const n=h.ratio(a,10000+extra,size*10000,'ceil'),cost=h.ratio(n,h.money(price),1);total+=cost;
   return [name,h.br(a/1000,3),h.br(a*(10000+extra)/1e7,3),n,h.br(n*size/1000,3),h.reais(cost)];
 });
 return {headers:['Ambiente','Área (m²)','Com perda (m²)','Caixas','Compra (m²)','Custo'],rows:data,summary:'Compra separada por ambiente · '+h.reais(total)};
});

tool('gerar-link-whatsapp','Nome|Telefone com país|Mensagem','Ana|+55 11 99999-0000|Olá, Ana! Seu pedido está pronto.',(rows,_,h)=>({
 headers:['Nome','Mensagem','Link'],rows:rows.map(([name,number,text])=>[name,text,'https://wa.me/'+h.tel(number)+'?text='+encodeURIComponent(text)]),summary:'Apenas os links foram gerados. Nenhuma mensagem enviada.'
}));

tool('organizar-lista-de-compras','Produto|Loja|Quantidade|Preço unit. (R$)','Arroz|Centro|2|8,20\nArroz|Mercado|2|7,90\nFeijão|Mercado|1|6,80',(rows,_,h)=>{
 const stores=[...new Set(rows.map(r=>r[1]))],totals=stores.map(()=>0),missing=stores.map(()=>0),out=[];let best=0;
 h.check(stores.length<=16,'Use até 16 lojas.');
 for(const part of h.group(rows,r=>h.key(r[0])).values()){
   const prices=new Map(),qty=h.number(part[0][2],3,.001);
   for(const [,store,n,p] of part){
     h.check(!prices.has(store)&&h.number(n,3,.001)===qty,'Use uma linha por loja e a mesma quantidade por produto.');
     prices.set(store,h.ratio(h.money(p),qty,1000));
   }
   const low=Math.min(...prices.values());best+=low;
   out.push([part[0][0],...stores.map((s,i)=>{if(!prices.has(s)){missing[i]++;return 'Falta';}totals[i]+=prices.get(s);return h.reais(prices.get(s));}),stores.filter(s=>prices.get(s)===low).join(' / '),h.reais(low)]);
 }
 out.push(['Cesta',...totals.map((v,i)=>missing[i]?'Faltam '+missing[i]:h.reais(v)),'Melhores preços',h.reais(best)]);
 return {headers:['Produto',...stores,'Menor preço','Subtotal mínimo'],rows:out,summary:'Cesta combinando lojas · '+h.reais(best)};
});

tool('organizar-tarefas','Tarefa|Data|Urgente|Importante|Minutos','Fechar caixa|03/03/2027|sim|sim|30\nRevisar estoque|04/03/2027|não|sim|50',(rows,_,h)=>{
 const flag=x=>{h.check(['sim','não'].includes(h.key(x)),'Preencha com sim ou não.');return h.key(x)==='sim';};
 const entries=rows.map(([task,day,u,i,m])=>{
   const date=h.date(day),week=date-((h.dow(date)+6)%7),rank=(flag(i)?0:2)+(flag(u)?0:1);
   return {task,date,week,rank,m:h.integer(m,1,1440)};
 }).sort((a,b)=>a.week-b.week||a.rank-b.rank||a.date-b.date);
 const result=[];
 for(const part of h.group(entries,e=>e.week).values()){
   for(const e of part)result.push([h.display(e.week),h.display(e.date),['Fazer','Agendar','Delegar','Reavaliar'][e.rank],e.task,h.duration(e.m)]);
   result.push([h.display(part[0].week),'','','Total semanal',h.duration(h.sum(part,e=>e.m))]);
 }
 return {headers:['Semana de','Data','Prioridade','Tarefa','Duração'],rows:result,summary:'Semanas de segunda a domingo, em ordem de prioridade.'};
});

tool('planejar-estudos','Assunto|Primeiro estudo','Matemática|08/03/2027\nHistória|09/03/2027',(rows,[days],h)=>{
 const offsets=days.split(',').map(n=>h.integer(n.trim(),1,3650));
 h.check(offsets.length<=12&&offsets.every((v,i)=>!i||v>offsets[i-1]),'Informe até 12 intervalos crescentes em dias.');
 const out=rows.flatMap(([name,start])=>offsets.map((n,i)=>[h.date(start)+n,name,i+1,n])).sort((a,b)=>a[0]-b[0]);
 return {headers:['Data','Assunto','Revisão','Dias após estudo','Feito'],rows:out.map(([d,...r])=>[h.display(d),...r,'☐']),summary:out.length+' revisões em ordem de data.'};
},[['Dias após o primeiro estudo','1,3,7,14,30']]);

tool('gerenciar-despesas','Data|Categoria|Despesa (R$)','03/01/2027|Casa|480\n03/02/2027|Casa|500',(r,_,h)=>h.months(r,'out'));
tool('controlar-receitas','Data|Origem|Receita (R$)','03/01/2027|Loja|1200\n03/02/2027|Loja|1600',(r,_,h)=>h.months(r,'in'));
tool('registrar-vendas','Data|Item|Qtd.|Preço unit. (R$)|Desconto total (R$)','03/01/2027|Café|4|12|2\n03/02/2027|Café|5|12|1',(r,_,h)=>h.months(r,'sale'));

tool('controlar-estoque','Produto|Inicial|Atual|Saídas|Dias observados|Prazo (dias)|Segurança (un.)','Café|24|12|18|30|14|5\nChá|10|9|1|30|10|1',(rows,_,h)=>({
 headers:['Produto','Giro no período','Cobertura (dias)','Ponto de reposição','Comprar (un.)','Situação'],rows:rows.map(([name,first,last,sold,days,lead,buffer])=>{
   const a=h.integer(first,0),b=h.integer(last,0),c=h.integer(sold,0),n=h.integer(days),min=h.ratio(c,h.integer(lead,0),n,'ceil')+h.integer(buffer,0);
   return [name,a+b?h.br(2*c/(a+b)):'Sem média',c?h.br(b*n/c,1):'Sem saída',min,Math.max(0,min-b),b<=min?'Revisar reposição':'Acima do ponto'];
 }),summary:'Giro calculado pela média entre os estoques inicial e atual. Compra sugerida para cobrir prazo e segurança.'
}));

tool('controlar-contas','Vencimento|Conta|Tipo|Valor (R$)','01/03/2027|Vendas|entrada|1500\n03/03/2027|Aluguel|saída|900',(rows,[start],h)=>{
 let balance=h.money(start);
 const result=rows.map(([d,name,type,cost])=>{
   const kind=h.key(type);h.check(['entrada','saída'].includes(kind),'Use entrada ou saída.');
   return [h.date(d),name,kind,h.money(cost)*(kind==='saída'?-1:1)];
 }).sort((a,b)=>a[0]-b[0]).map(([day,name,type,cost])=>{
   balance+=cost;return [h.display(day),name,type,h.reais(Math.abs(cost)),h.reais(balance),balance<0?'Saldo negativo':'☐'];
 });
 return {headers:['Data','Conta','Tipo','Valor','Saldo','Conferência'],rows:result,summary:'Saldo final previsto · '+h.reais(balance)};
},[['Saldo inicial (R$)','0']]);
