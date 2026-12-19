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

tool('calcular-churrasco','Ingrediente|Gramas por pessoa|Pacote (g)|Pacote (R$)','Carne|350|1000|42\nPão|80|400|8\nQueijo|60|300|18',(rows,people,h)=>{
 const out=[],totals=[];
 for(const n of people.map(v=>h.integer(v,1,10000))){
   let cost=0;
   for(const [food,each,size,price] of rows){
     const grams=h.integer(each)*n,pack=h.integer(size),units=h.ratio(grams,1,pack,'ceil'),subtotal=h.ratio(h.money(price),units,1);
     cost+=subtotal;out.push([n,'☐ '+food,grams,units,units*pack-grams,h.reais(subtotal)]);
   }
   out.push([n,'Total','','','',h.reais(cost)]);totals.push(n+' pessoas · '+h.reais(cost));
 }
 return {headers:['Pessoas','Lista de compras','Consumo (g)','Pacotes','Sobra (g)','Custo'],rows:out,summary:totals.join(' / ')};
},[['Grupo 1','8'],['Grupo 2','12'],['Grupo 3','16']],'Informe a quantidade desejada por pessoa e o tamanho real da embalagem. Use a impressão para salvar as listas em PDF.');

tool('calcular-combustivel','Trajeto|km totais|km/L|R$ por litro|Pedágios (R$)','Rota A|220|11|6,199|15\nRota B|248|13|6,299|0',(rows,_,h)=>{
 const trips=rows.map(([name,km,efficiency,price,tolls])=>{
   const d=h.number(km,3,.001),k=h.number(efficiency,3,.001),fuel=h.ratio(d,h.number(price,3),10*k),other=h.money(tolls);
   return {name,km,price,litres:d/k,fuel,other,total:fuel+other};
 }).sort((a,b)=>a.total-b.total);
 return {headers:['Trajeto','km','R$/L','Litros','Combustível','Pedágios','Total','Diferença'],rows:trips.map(t=>[t.name,t.km,t.price,h.br(t.litres,3),...[t.fuel,t.other,t.total,t.total-trips[0].total].map(h.reais)]),summary:'Menor gasto informado · '+trips[0].name+' · '+h.reais(trips[0].total)};
},[],'Inclua a volta na distância e nos pedágios quando necessário. O cálculo usa o consumo antes de arredondar os litros.');

tool('calcular-consumo-energia-eletrica','Equipamento|Potência (W)|Minutos por dia|Dias no mês|Unidades','Lâmpada|10|360|30|8\nVentilador|75|240|25|1',(rows,settings,h)=>{
 const rates=settings.map(s=>h.number(s,5,0,100)),totals=[0,0,0];let usage=0;
 const out=rows.map(([name,watt,minutes,days,units])=>{
   const wm=h.integer(watt,1,1000000)*h.integer(minutes,0,1440)*h.integer(days,1,31)*h.integer(units,1,1000);
   usage+=wm;
   return [name,h.br(wm/60000,4),...rates.map((rate,i)=>{const value=h.ratio(wm,rate,60000000);totals[i]+=value;return h.reais(value);})];
 });
 out.push(['Total mensal',h.br(usage/60000,4),...totals.map(h.reais)]);
 return {headers:['Equipamento','kWh',...settings.map(s=>'R$ '+s+'/kWh')],rows:out,summary:'Estimativa baseada na potência constante e nas tarifas informadas. Exclui cobranças fixas.'};
},[['Tarifa 1 (R$/kWh)','0,70'],['Tarifa 2 (R$/kWh)','0,85'],['Tarifa 3 (R$/kWh)','1,00']]);

tool('calcular-consumo-gas','Equipamento|Consumo (g/h)|Minutos por dia|Dias no mês','Forno|200|45|18\nFogão|160|55|30',(rows,[kg,amount],h)=>{
 const weight=h.number(kg,3,.001,10000),price=h.money(amount);let used=0,total=0;
 const output=rows.map(([name,rate,time,n])=>{
   const gramMinutes=h.integer(rate,1,100000)*h.integer(time,0,1440)*h.integer(n,1,31);
   const cost=h.ratio(gramMinutes,price,60*weight);used+=gramMinutes;total+=cost;
   return [name,h.br(gramMinutes/60000,3),h.reais(cost)];
 });
 return {headers:['Aparelho','kg por mês','Custo proporcional'],rows:output,summary:'Consumo mensal · '+h.br(used/60000,3)+' kg / '+h.reais(total)};
},[['Quantidade comprada (kg)','13'],['Preço da compra (R$)','0']],'Informe o consumo horário indicado pelo fabricante e o preço pago pelo gás.');

tool('calcular-custo-por-quilometro','Cenário|km mensais|Fixo (R$)|Combustível (R$)|Manutenção (R$)|Outros variáveis (R$)','Uso leve|500|580|300|80|45\nUso intenso|1800|580|1080|200|180',(rows,_,h)=>({
 headers:['Cenário','km','Fixo','Variável','Total','Fixo/km','Variável/km','Total/km'],
 rows:rows.map(([name,distance,f,...rest])=>{
   const km=h.number(distance,2,.01)/100,fixed=h.money(f),variable=h.sum(rest,h.money);
   return [name,h.br(km),...[fixed,variable,fixed+variable].map(h.reais),...[fixed,variable,fixed+variable].map(v=>'R$ '+h.br(v/(km*100),4))];
 }),summary:'Custos mensais divididos pela distância de cada cenário.'
}));

tool('contar-palavras','Versão|Trecho','Original|A loja abre cedo\nRevisão|A nova loja abre cedo e fecha cedo',(rows,_,h)=>{
 const versions=h.group(rows,r=>r[0]),counts=new Map(),labels=[...versions.keys()],totals=[];
 h.check(versions.size>=2&&versions.size<=10,'Use de duas a dez versões. Repita o nome para acrescentar trechos.');
 for(const [name,part] of versions){
   const index=labels.indexOf(name);let n=0;
   for(const [,text] of part)for(const word of h.key(text).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]){
     h.check(counts.has(word)||counts.size<2500,'Use até 2.500 palavras diferentes.');
     if(!counts.has(word))counts.set(word,labels.map(()=>0));
     counts.get(word)[index]++;n++;
   }
   totals.push(name+' · '+n);
 }
 return {headers:['Palavra',...labels,'Última menos primeira'],rows:[...counts].sort((a,b)=>h.sum(b[1])-h.sum(a[1])||a[0].localeCompare(b[0],'pt-BR')).map(([word,n])=>[word,...n,n.at(-1)-n[0]]),summary:totals.join(' / ')};
});

tool('converter-unidades','Medida|Valor|De|Para','Distância|1|mi|m\nTamanho|2,5|pol|cm\nPeso|900|g|kg',(rows,_,h)=>{
 const units=[
   {mm:1000,cm:10000,m:1000000,km:1000000000,pol:25400,ft:304800,mi:1609344000},
   {mg:1,g:1000,kg:1000000,t:1000000000},{ml:1,l:1000,'m³':1000000},
   {'cm²':1,'m²':10000,ha:100000000,'km²':10000000000},{s:1,min:60,h:3600,dia:86400}
 ];
 return {headers:['Medida','Original','De','Resultado','Para','Precisão'],rows:rows.map(([name,value,from,to])=>{
   const a=h.key(from),b=h.key(to),map=units.find(m=>Object.hasOwn(m,a)&&Object.hasOwn(m,b));
   h.check(map,'Unidades incompatíveis ou desconhecidas para '+name+'.');
   h.check(/^\d{1,18}([.,]\d{1,12})?$/.test(value),'Use até 18 algarismos inteiros e 12 decimais.');
   const [i,f='']=value.replace(',','.').split('.'),n=BigInt(i+f)*BigInt(map[a])*1000000000000n,d=10n**BigInt(f.length)*BigInt(map[b]);
   const formatted=((n+d/2n)/d).toString().padStart(13,'0');
   const digits=formatted.slice(-12).replace(/0+$/,'');
   return [name,value,a,formatted.slice(0,-12)+(digits?','+digits:''),b,n%d===0n?'Exato':'Arredondado'];
 }),summary:'Resultados arredondados apenas na apresentação, com até 12 casas decimais.'};
},[],'Use unidades da mesma família. Comprimento em mm, cm, m, km, pol, ft e mi. Massa em mg, g, kg e t. Volume em ml, l e m³. Área em cm², m², ha e km². Tempo em s, min, h e dia.');

tool('gerar-listas','Grupo|Item|Quantidade ou minutos|Detalhe','Cozinha|Café|2|Pacotes\nFeira|Maçã|6|Unidades',(rows,[model],h)=>{
 const names=new Map([['compras',['Setor','Comprar','Quantidade','Unidade']],['inventário',['Local','Item','Quantidade','Referência']],['tarefas',['Projeto','Atividade','Minutos','Responsável']]]);
 const labels=names.get(h.key(model));h.check(labels,'Escolha compras, inventário ou tarefas.');
 const out=[];
 for(const part of h.group(rows,r=>h.key(r[0])).values()){
   for(const [group,label,n,detail] of part)out.push([group,label,h.integer(n,0),detail,'☐']);
   if(h.key(model)==='tarefas')out.push([part[0][0],'Tempo total',h.sum(part,r=>h.integer(r[2],0)),'','']);
 }
 return {headers:[...labels,'Conferido'],rows:out,summary:model+' · '+rows.length+' itens agrupados'};
},[['Modelo','compras']],'Use compras, inventário ou tarefas. O último campo indica unidade, referência ou responsável conforme a escolha.');

tool('organizar-texto','Identificador|Texto','Linha 1|Texto   com   espaços\nLinha 2|LETRAS DIFERENTES',(rows,[recipe,find,replace],h)=>{
 const rules=new Map([['espaços',s=>s.replace(/\s+/gu,' ')],['minúsculas',s=>s.toLocaleLowerCase('pt-BR')],['maiúsculas',s=>s.toLocaleUpperCase('pt-BR')],['acentos',s=>s.normalize('NFD').replace(/\p{M}/gu,'')],['trocar',s=>{
   const parts=s.split(find);h.check(parts.length<200&&parts.length*replace.length<8000,'A substituição gera texto muito longo.');
   return parts.join(replace==='*'?'':replace);
 }]]);
 const pipeline=recipe.split(',').map(v=>rules.get(h.key(v)));
 h.check(pipeline.length<=6&&pipeline.every(Boolean),'Escolha até seis regras da lista.');
 return {headers:['Identificador','Original','Resultado','Regras'],rows:rows.map(([name,text])=>[name,text,pipeline.reduce((v,f)=>f(v),text),recipe]),summary:'Reaplique as regras trocando apenas as linhas da planilha.'};
},[['Regras na ordem desejada','espaços,minúsculas'],['Localizar','exemplo'],['Substituir por ou *','*']],'Regras disponíveis para combinar com vírgula — espaços, minúsculas, maiúsculas, acentos e trocar. A regra acentos remove os diacríticos e trocar usa busca literal.');

tool('gerenciar-clientes','Cliente ou código|Segmento|Data|Atendimento|Valor (R$)','C01|Loja|03/02/2027|Entrega|150\nC01|Loja|10/02/2027|Revisão|50\nC02|Serviço|08/02/2027|Visita|80',(rows,[segment,day],h)=>{
 const asOf=h.date(day),data=[];
 for(const part of h.group(rows,r=>JSON.stringify([h.key(r[0]),h.key(r[1])])).values()){
   if(segment!=='*'&&h.key(part[0][1])!==h.key(segment))continue;
   const events=part.map(([,,d,task,v])=>[h.date(d),task,h.money(v)]).filter(r=>r[0]<=asOf).sort((a,b)=>a[0]-b[0]);
   if(events.length)data.push([part[0][0],part[0][1],events.length,h.display(events.at(-1)[0]),asOf-events.at(-1)[0],h.reais(h.sum(events,r=>r[2])),events.map(([d,t])=>h.display(d)+' · '+t).join(' / ')]);
 }
 return {headers:['Cliente','Segmento','Atendimentos','Mais recente','Dias sem contato','Total','Histórico'],rows:data.sort((a,b)=>b[4]-a[4]),summary:'Clientes por segmento até '+h.display(asOf)};
},[['Segmento ou *','*'],['Data de referência','28/02/2027']],'Prefira códigos em vez de nomes. Para consultar todo o histórico, use uma data posterior aos atendimentos.');

tool('gerenciar-entregas','Pedido|Recebido em|Prazo|Entregue em ou *','A01|08/03/2027 09:00|08/03/2027 10:00|08/03/2027 09:45\nA02|08/03/2027 10:00|08/03/2027 11:00|*',(rows,[ref],h)=>{
 const instant=s=>{const parts=s.split(' ');h.check(parts.length===2,'Use data e hora separadas por um espaço.');return h.date(parts[0])*1440+h.time(parts[1]);};
 const now=instant(ref);let pending=0,late=0;
 const result=rows.map(([id,received,due,done])=>{
   const start=instant(received),limit=instant(due),end=done==='*'?now:instant(done);
   h.check(start<=limit&&start<=end&&end<=now,'Revise horários de '+id+'.');
   if(done==='*')pending++;if(end>limit)late++;
   return [id,done==='*'?'Pendente':'Entregue',due,h.duration(end-start),end>limit?h.duration(end-limit):'No prazo'];
 });
 return {headers:['Pedido','Situação','Prazo','Tempo decorrido','Atraso'],rows:result,summary:'Pendentes · '+pending+' / Fora do prazo · '+late};
},[['Referência local','08/03/2027 11:30']],'Use dia/mês/ano e hora local em formato de 24 horas. Registre entregas pendentes com *.');

tool('planejar-orcamento-familiar','Cenário|Receita (R$)|Fixas (R$)|Variáveis (R$)|Reserva atual (R$)','Atual|3500|1900|1100|500\nRevisado|3500|1900|920|500',(rows,[span],h)=>{
 const months=h.integer(span,1,24);h.check(rows.length*months<=3000,'Reduza o número de cenários ou meses para até 3.000 resultados.');
 return {headers:['Cenário','Mês','Entradas','Despesas','Saldo do mês','Reserva projetada'],rows:rows.flatMap(([label,gross,f,v,s])=>{
   const income=h.money(gross),expenses=h.money(f)+h.money(v),saved=h.money(s);
   return Array.from({length:months},(_,i)=>[label,i+1,...[income,expenses,income-expenses,saved+(i+1)*(income-expenses)].map(h.reais)]);
 }),summary:'Valores mensais constantes. Eventuais déficits reduzem a reserva. Sem rendimento ou juros.'};
},[['Meses','6']]);

tool('registrar-despesas-veiculo','Veículo|Data|Categoria|Custo (R$)|Odômetro (km)','Carro A|01/03/2027|Combustível|250|10300\nCarro A|17/03/2027|Manutenção|320|10800',(rows,_,h)=>{
 const result=[];
 for(const records of h.group(rows,r=>h.key(r[0])).values()){
   const entries=records.map(([v,d,c,value,km])=>({v,day:h.date(d),category:h.key(c),amount:h.money(value),km:h.integer(km,0,9999999)})).sort((a,b)=>a.day-b.day||a.km-b.km);
   h.check(entries.every((e,i)=>!i||entries[i-1].km<=e.km),'O odômetro de um veículo diminuiu. Confira os registros.');
   for(const [month,items] of h.group(entries,r=>h.iso(r.day).slice(0,7))){
     const service=items.filter(r=>r.category==='manutenção'||r.category==='revisão'),cost=h.sum(service,r=>r.amount),total=h.sum(items,r=>r.amount);
     result.push([items[0].v,month,items.at(-1).km,h.reais(cost),h.reais(total-cost),h.reais(total),service.map(s=>h.display(s.day)+' · '+s.km+' km').join(' / ')||'—']);
   }
 }
 return {headers:['Veículo','Mês','Último km','Manutenção','Outros','Total','Registro de serviços'],rows:result,summary:'Custos por veículo e mês com histórico de serviços.'};
},[],'Use manutenção ou revisão para separar esses gastos das outras despesas.');

tool('planejar-viagem','Roteiro|Despesa|Tipo|Qtd.|Preço (R$)|Pessoas','Praia|Hotel|grupo|3|300|4\nPraia|Passeio|pessoa|1|80|4\nSerra|Hospedagem|grupo|2|450|4',(rows,_,h)=>{
 const trips=[];
 for(const part of h.group(rows,r=>h.key(r[0])).values()){
   const people=h.integer(part[0][5],1,1000);let total=0;
   const lines=part.map(([name,label,mode,n,v,p])=>{
     const way=h.key(mode);h.check(h.integer(p)===people&&['grupo','pessoa'].includes(way),'Use o mesmo grupo no roteiro e indique grupo ou pessoa.');
     const qty=h.integer(n),value=h.ratio(h.money(v),qty*(way==='pessoa'?people:1),1);
     total+=value;return [name,label,way,qty,h.reais(value),h.reais(h.ratio(value,1,people))];
   });
   const avg=h.ratio(total,1,people);
   lines.push([part[0][0],'Total',people+' pessoas','',h.reais(total),h.reais(avg)]);
   trips.push({avg,lines});
 }
 return {headers:['Roteiro','Despesa','Base','Quantidade','Grupo','Por pessoa'],rows:trips.sort((a,b)=>a.avg-b.avg).flatMap(t=>t.lines),summary:'Roteiros por custo médio por viajante. Médias arredondadas ao centavo.'};
},[],'Use grupo para valores compartilhados e pessoa para valores individuais. Repita o total de viajantes nas linhas do roteiro.');

tool('organizar-evento','Evento|Data|Hora|Fornecedor|Serviço|Total (R$)|Pago (R$)|Confirmado','Festa|13/03/2027|11:00|Equipe A|Decoração|500|200|sim\nFesta|13/03/2027|10:30|Equipe B|Som|350|0|não',(rows,_,h)=>{
 let pending=0,due=0;
 const tasks=rows.map(([name,date,time,supplier,task,value,paid,ok])=>{
   const amount=h.money(value),balance=amount-h.money(paid),confirmed=h.key(ok);
   h.check(balance>=0&&['sim','não'].includes(confirmed),'Confira os valores pagos e informe sim ou não.');
   if(confirmed==='não')pending++;due+=balance;
   return {at:h.date(date)*1440+h.time(time),row:[date,time,name,supplier,task,confirmed==='sim'?'☑ Confirmado':'☐ Confirmar',h.reais(balance)]};
 });
 return {headers:['Data','Hora','Evento','Fornecedor','Serviço','Confirmação','Falta pagar'],rows:tasks.sort((a,b)=>a.at-b.at).map(t=>t.row),summary:'A confirmar · '+pending+' / Saldo a pagar · '+h.reais(due)};
});

tool('controlar-metas','Meta|Início|Última medição|Inicial|Atual|Objetivo','Leitura|01/03/2027|11/03/2027|0|75|300\nTreinos|01/03/2027|15/03/2027|0|6|12',(rows,_,h)=>({
 headers:['Meta','Evolução','Progresso','Falta','Projeção'],rows:rows.map(([label,start,day,base,level,target])=>{
   const first=h.date(start),last=h.date(day),a=h.number(base),b=h.number(level),c=h.number(target);
   h.check(last>first&&c>a,'Use uma medição posterior ao início e uma meta maior que o valor inicial.');
   const left=Math.max(c-b,0),n=b>a?h.ratio(left,last-first,b-a,'ceil'):null;
   const when=!left?'Concluída':n===null?'Sem avanço':last+n>h.date('31/12/2200')?'Fora do horizonte':h.display(last+n);
   return [label,h.br((b-a)/100),h.br(100*(b-a)/(c-a))+'%',h.br(left/100),when];
 }),summary:'Projeção linear pelo ritmo entre as duas medições. Metas de crescimento.'
}));

tool('traduzir-texto','Área|Idioma de origem|Termo|Idioma final|Tradução','Comércio|pt|pedido|es|pedido\nComércio|pt|entrega|en|delivery',(rows,[area],h)=>{
 const filtered=rows.filter(r=>area==='*'||h.key(area)===h.key(r[0])),output=[];
 for(const part of h.group(filtered,r=>JSON.stringify(r.slice(0,4).map(h.key))).values()){
   const versions=[...new Set(part.map(r=>r[4]))];
   output.push([...part[0].slice(0,4),versions.join(' / '),versions.length>1?'Revisar traduções':'Conferido']);
 }
 return {headers:['Área','Origem','Termo','Destino','Tradução informada','Variações'],rows:output.sort((a,b)=>a[2].localeCompare(b[2],'pt-BR')),summary:'Termos distintos · '+output.length};
},[['Filtrar área ou *','*']],'Informe seus pares de termos. O glossário sinaliza versões diferentes para o mesmo termo e idioma.');

tool('trabalhos-pontuais','Oportunidade|Contato|Etapa|Retorno em|Proposta (R$)','Projeto A|Loja A|Enviada|15/03/2027|460\nProjeto B|Estúdio B|Entrevista|13/03/2027|350',(rows,[ref],h)=>{
 const day=h.date(ref);
 const items=rows.map(([job,who,status,next,value])=>({job,who,status,next:h.date(next),amount:h.money(value)})).sort((a,b)=>a.next-b.next);
 return {headers:['Data de retorno','Oportunidade','Contato','Etapa','Proposta','Ação'],rows:items.map(r=>[h.display(r.next),r.job,r.who,r.status,h.reais(r.amount),r.next<day?'Revisar prazo':r.next===day?'Retornar hoje':'Agendado']),summary:'Propostas informadas · '+h.reais(h.sum(items,r=>r.amount))+'. Valores sujeitos a confirmação.'};
},[['Referência','13/03/2027']]);

tool('contribuicoes-remuneradas','Entrega|Data|Código do comprovante ou *|Combinado (R$)|Recebido (R$)','Material A|02/03/2027|P-123|160|160\nMaterial B|05/03/2027|*|120|40',(rows,_,h)=>{
 const seen=new Set();let due=0,missing=0;
 const data=rows.map(([item,day,proof,value,received])=>{
   const v=h.money(value),p=h.money(received);h.check(p<=v,'O recebido supera o combinado.');
   const state=proof==='*'?'Anexar ao arquivo pessoal':seen.has(proof)?'Conferir repetição':'Registrado';
   if(proof==='*')missing++;else seen.add(proof);
   due+=v-p;return [h.display(h.date(day)),item,proof,h.reais(v),h.reais(p),h.reais(v-p),state];
 });
 return {headers:['Data','Entrega','Referência','Combinado','Recebido','Falta receber','Comprovante'],rows:data,summary:'Comprovantes em falta · '+missing+' / Saldo informado · '+h.reais(due)};
},[],'Use apenas um código de referência do seu arquivo pessoal. O controle não recebe anexos ou pagamentos.');

tool('prosperidade-coletiva','Meta por ordem de prioridade|Objetivo (R$)|Já guardado (R$)','Reserva|1000|820\nCurso|350|100',(rows,[income,cost],h)=>{
 const budget=h.money(income)-h.money(cost);let available=Math.max(0,budget);
 const data=rows.map(([label,target,saved])=>{
   const total=h.money(target),now=h.money(saved),left=Math.max(0,total-now),value=Math.min(left,available);
   available-=value;return [label,h.reais(total),h.reais(now),h.reais(value),h.reais(left-value),total?h.br((now+value)*100/total)+'%':'—'];
 });
 return {headers:['Meta','Objetivo','Já guardado','Destinação sugerida','Falta','Cobertura'],rows:data,summary:'Saldo do orçamento · '+h.reais(budget)+' / Disponível após metas · '+h.reais(available)};
},[['Entradas do mês (R$)','0'],['Despesas do mês (R$)','0']],'Use valores do seu orçamento pessoal. A planilha respeita a ordem das metas e não realiza transferências.');
