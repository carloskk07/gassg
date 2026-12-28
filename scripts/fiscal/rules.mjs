// Shared by the public pages and the offline editions. No network, clock or storage.
// BRL in centavos, rates in hundredths of 1 percent. Round each levy separately.
export function fiscalRules(){
 const fail=message=>{throw new Error(message);};
 const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
 const brl=n=>currency.format(n/100).replace(/\u00a0/g,' ');
 const pct=n=>(n/100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
 const fixed=(v,name='Valor',optional=false)=>{
  const s=String(v??'').trim().replace(/^R\$\s*/,'');
  if(!s&&optional)return 0;
  if(!/^(?:\d{1,9}(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3}){1,2}(?:,\d{1,2})?)$/.test(s))fail(name+' precisa de um valor positivo ou zero. Use o formato 1.234,56.');
  const [a,b='']=s.replace(/\.(?=\d{3}(?:[.,]|$))/g,'').split(/[.,]/);
  return Number(a)*100+Number(b.padEnd(2,'0'));
 };
 const integer=(v,max,name,min=0)=>{
  if(!/^\d{1,3}$/.test(String(v))||Number(v)<min||Number(v)>max)fail('Confira '+name+' de '+min+' a '+max+'.');
  return Number(v);
 };
 const one=(v,list)=>list.includes(String(v))?String(v):fail('Selecione uma das opções disponíveis.');
 const positive=(n,label)=>n>0?n:fail(label+' deve ser maior que zero.');
 const round=(n,d)=>Number((BigInt(n)+BigInt(d)/2n)/BigInt(d));
 const rate=(cents,bp)=>round(BigInt(cents)*BigInt(bp),10000);
 function levies(base,reduction){
  const left=100-Number(one(reduction,['0','30','60','100']));
  const cbs=round(BigInt(base)*1040n*BigInt(left),1000000);
  const ibs=round(BigInt(base)*10n*BigInt(left),1000000);
  return {cbs,ibs,sum:cbs+ibs,base};
 }
 function invoice(v){
  const base=positive(fixed(v.base,'Base'),'A base');
  const tax=levies(base,v.reduction),test=one(v.period,['test','live'])==='test';
  const compare=String(v.cbs??'').trim()||String(v.ibs??'').trim();
  const dc=compare?fixed(v.cbs,'CBS da nota')-tax.cbs:null;
  const di=compare?fixed(v.ibs,'IBS da nota')-tax.ibs:null;
  return {...tax,dc,di,test,increase:test?0:tax.sum,total:base+(test?0:tax.sum)};
 }
 function price(v){
  const cost=positive(fixed(v.cost,'Custo'),'O custo'),credit=fixed(v.credit,'Crédito',true);
  if(credit>=cost)fail('O crédito deve ser menor que o custo. Confira se já foi descontado.');
  const margin=fixed(v.margin,'Margem'),fee=fixed(v.fee,'Taxa',true);
  if(margin+fee>=10000)fail('A soma da margem e da taxa deve ficar abaixo de 100%.');
  // Both margin and fee refer to the amount before IBS and CBS.
  const net=cost-credit,den=10000-margin-fee;
  const base=Number((BigInt(net)*10000n+BigInt(den)-1n)/BigInt(den));
  if(base>99999999999)fail('O preço ultrapassa o limite da ferramenta. Confira o custo e os percentuais.');
  const tax=levies(base,v.reduction),total=base+tax.sum,charges=rate(base,fee);
  const current=fixed(v.current,'Preço atual',true);
  return {...tax,total,net,charges,profit:base-net-charges,delta:current?total-current:null};
 }
 function mei(v){
  const next=one(v.year,['2026','2027'])==='2027';
  const start=integer(v.start,12,'o mês de abertura',1),through=integer(v.through,12,'o último mês apurado',1);
  if(start>through)fail('O mês de apuração precisa ser igual ou posterior à abertura.');
  const revenue=fixed(v.revenue,'Receita acumulada'),months=13-start,elapsed=through-start+1;
  const limit=next?(start===1?11000000:916667*months):675000*months;
  const rest=limit-revenue,forecast=round(revenue*months,elapsed);
  const band=rest>=0?'within':revenue*5<=limit*6?'up20':'over20';
  return {next,months,elapsed,revenue,limit,rest,band,forecast,monthly:rest>=0&&through<12?Math.floor(rest/(12-through)):null};
 }
 function cash(v){
  const people=integer(v.people,100,'o número de pessoas',1),income=fixed(v.income,'Renda da família');
  const status=one(v.status,['yes','unknown','no']),test=one(v.period,['test','live'])==='test';
  const services=fixed(v.services,'CBS das contas',true),gas=fixed(v.gas,'CBS do gás',true),other=fixed(v.other,'Outras compras',true);
  const threshold=87150*people,perPerson=round(income,people),within=income<=threshold;
  const eligible=within&&status==='yes',potential=services+gas+rate(other,2000);
  return {within,eligible,test,status,threshold,perPerson,services,gas,other:rate(other,2000),potential,
    total:test||!within||status==='no'?0:status==='unknown'?null:potential};
 }
 function ir(v){
  const gross=positive(fixed(v.gross,'Rendimento'),'O rendimento');
  const inss=fixed(v.inss,'Previdência',true),other=fixed(v.other,'Outras deduções',true);
  const dependents=integer(v.dependents||0,99,'o número de dependentes');
  const legal=inss+other+dependents*18959;
  if(inss>gross)fail('A contribuição informada supera o rendimento do mês.');
  const deduction=Math.max(60720,legal),base=Math.max(0,gross-deduction);
  const [bp,subtract]=base<=242880?[0,0]:base<=282665?[750,18216]:base<=375105?[1500,39416]:base<=466468?[2250,67549]:[2750,90873];
  const before=Math.max(0,rate(base,bp)-subtract);
  const reduction=Math.min(before,gross<=500000?31289:gross>=735000?0:round(97862000000n-BigInt(gross)*133145n,1000000));
  const total=before-reduction;
  return {gross,legal,deduction,base,bp,subtract,before,reduction,total,simplified:legal<=60720};
 }
 // Exercise 2027, ordinary taxable income subject to annual adjustment in 2026.
 function annual(v){
  const first=fixed(v.first,'Fonte principal'),more=fixed(v.more,'Demais fontes',true);
  const gross=positive(first+more,'A renda tributável anual');
  if(gross>60000000)fail('Acima de R$ 600 mil, confira a tributação mínima no programa oficial.');
  const paid=fixed(v.paid,'IR já pago',true),inss=fixed(v.inss,'Previdência',true);
  const dependents=integer(v.dependents||0,99,'o número de dependentes')*227508;
  const education=fixed(v.education,'Instrução',true),allowed=Math.min(356150,education);
  if(inss>gross||paid>gross)fail('Revise a previdência e o IR pago. Cada valor deve caber na renda do ano.');
  const legal=inss+dependents+allowed+fixed(v.other,'Demais deduções',true);
  const simple=Math.min(1764000,rate(gross,2000));
  // Reduction is a function of gross taxable income, not the discounted base.
  const cap=gross<=6000000?269415:gross>=8820000?0:round(842973000000n-95575n*BigInt(gross),1000000);
  const simulate=deduction=>{
   const base=Math.max(0,gross-deduction);
   const [bp,subtract]=base<=2914560?[0,0]:base<=3391980?[750,218592]:base<=4501260?[1500,472991]:base<=5597616?[2250,810585]:[2750,1090466];
   const before=Math.max(0,rate(base,bp)-subtract),reduction=Math.min(before,cap);
   return {deduction,base,before,reduction,tax:before-reduction};
  };
  const full=simulate(legal),flat=simulate(simple),best=full.tax<flat.tax?full:flat;
  return {gross,paid,allowed,ignored:education-allowed,full,flat,best,delta:Math.abs(full.tax-flat.tax),balance:best.tax-paid};
 }
 // Keep the strict test in quarter-cents. Rounding up for display must not change eligibility.
 function nano(v){
  const ordinary=fixed(v.ordinary,'Outras atividades',true),rides=fixed(v.rides,'Corridas e entregas',true);
  if(!String(v.ordinary??'').trim()&&!String(v.rides??'').trim())fail('Informe a receita de pelo menos uma atividade.');
  const choice=one(v.choice,['unknown','yes','no','mei']);
  const months=integer(v.through,12,'o mês de apuração',1),limit=5500000;
  const portions=4*ordinary+rides,within=portions<4*limit;
  const maxMore=Math.max(0,4*limit-portions-1);
  return {ordinary,rides,choice,limit,months,within,weighted:round(portions,4),portion:round(rides,4),
   regularRoom:Math.floor(maxMore/4),rideRoom:maxMore,forecast:round(portions*3,months),risk:portions*3>=limit*months};
 }
 function rent(v){
  const units=integer(v.units,999,'o número de imóveis',1),revenue=fixed(v.revenue,'Aluguéis do ano');
  const current=one(v.period,['previous','current'])==='current';
  const estimate=!String(v.reference??'').trim();
  const base=estimate?26050000:positive(fixed(v.reference,'Limite atualizado'),'O limite anual');
  // Compare exact multiples, including when the updated limit contains centavos.
  const factor=current?6:5,exceeds=revenue*5>base*factor;
  const threshold=Math.floor(base*factor/5);
  return {units,revenue,current,base,estimate,threshold,exceeds,both:units>=4&&exceeds,delta:revenue-threshold};
 }
 function das(v){
  const month=integer(v.month,12,'o mês de competência',1);
  const estimate=!String(v.guide??'').trim();
  if(month<3&&estimate)fail('Em janeiro e fevereiro, informe o valor da guia oficial do PGMEI para planejar a reserva.');
  const inss=rate(174300,500),fixedTax=700;
  const amount=estimate?inss+fixedTax:positive(fixed(v.guide,'Guia'),'O valor da guia');
  const saved=fixed(v.saved,'Reserva',true),needed=Math.max(0,amount-saved);
  const days=integer(v.days,31,'os dias de trabalho restantes',1);
  const contribution=fixed(v.contribution,'Sobra por venda',true);
  return {month,estimate,inss,fixedTax,amount,saved,needed,daily:Math.ceil(needed/days),
   sales:contribution?Math.ceil(needed/contribution):null};
 }
 // 2027, LC 123, Annexes I–V. Rates in basis points, annual offsets in reais.
 const brackets=[
  [[400,0],[730,5940],[950,13860],[1070,22500],[1430,87300]],
  [[450,0],[780,5940],[1000,13860],[1120,22500],[1470,85500]],
  [[600,0],[1120,9360],[1350,17640],[1600,35640],[2100,125640]],
  [[450,0],[900,8100],[1020,12420],[1400,39780],[2200,183780]],
  [[1550,0],[1800,4500],[1950,9900],[2050,17100],[2300,62100]]
 ];
 const names=['I','II','III','IV','V'];
 function windowFor(month,age){
  const m=integer(month,12,'o mês de apuração',1),n=integer(age,14,'o mês de atividade',1);
  const count=Math.max(0,n-2);
  const label=index=>String(index%12+1).padStart(2,'0')+'/'+Math.floor(index/12);
  const dates=Array.from({length:count},(_,i)=>label(2027*12+m-2-count+i));
  return {m,count,dates,period:count===0?'Primeira faixa':count===1?dates[0]:dates[0]+' a '+dates.at(-1)};
 }
 function effective(annex,rolling,monthly){
  const index=integer(annex,5,'o anexo',1)-1;
  const ceiling=[18000000,36000000,72000000,180000000,360000000];
  const band=ceiling.findIndex(limit=>rolling<=limit);
  if(band<0)fail('Acima de R$ 3,6 milhões na RBT12, verifique o sublimite de ICMS ou ISS no PGDAS-D.');
  const [bp,offset]=brackets[index][band],deduction=offset*100;
  // Avoid rounding the effective rate before applying it to current taxable receipts.
  const basis=BigInt(rolling||1),weighted=basis*BigInt(bp)-BigInt(deduction)*10000n;
  const effectiveRate=(round(weighted*100n,basis)/10000).toLocaleString('pt-BR',{maximumFractionDigits:4})+'%';
  const total=round(BigInt(monthly)*weighted,basis*10000n);
  return {annex:names[index],band:band+1,bp,deduction,effectiveRate,total};
 }
 function history(v){
  const data=windowFor(v.month,v.age);
  const receipts=fixed(v.receipts,'Receita acumulada',!data.count),monthly=fixed(v.monthly,'Receita do mês');
  if(!data.count&&receipts)fail('Nos dois primeiros meses, deixe a receita anterior vazia ou zerada.');
  const rolling=data.count?round(receipts*12,data.count):0;
  return {...data,receipts,monthly,rolling};
 }
 function simple(v){
  const r=history(v);
  return {...r,...effective(v.annex,r.rolling,r.monthly)};
 }
 function factor(v){
  const r=history(v),payroll=fixed(v.payroll,'Folha acumulada',!r.count);
  if(!r.count&&payroll)fail('Nos dois primeiros meses, deixe a folha anterior vazia ou zerada.');
  const special=!r.count||!payroll||!r.receipts;
  const target=Math.ceil(r.receipts*28/100);
  const third=!r.count||payroll>0&&payroll>=target;
  // The two annualization factors cancel. Compare before rounding the display.
  const ratio=r.receipts?payroll/r.receipts*100:0;
  // Don't display a rounded 28% when the payroll is a fraction of a cent below the threshold.
  const precision=Math.abs(ratio-28)<0.000001?9:6;
  const factorText=special?(third?'28%':'1%'):ratio.toLocaleString('pt-BR',{maximumFractionDigits:precision})+'%';
  const low=effective(3,r.rolling,r.monthly),high=effective(5,r.rolling,r.monthly);
  return {...r,...(third?low:high),payroll,special,third,factorText,target,margin:payroll-target,
   iii:low.total,v:high.total,difference:Math.abs(high.total-low.total)};
 }
 function quote(price,freight,credit){
  const cost=positive(fixed(price,'Valor do pedido'),'O valor do pedido'),fees=fixed(freight,'Frete',true);
  const paid=cost+fees,usable=fixed(credit,'Crédito',true);
  if(usable>=paid)fail('Confira o crédito. Ele deve ser menor que o desembolso do pedido.');
  return {paid,usable,net:paid-usable};
 }
 function suppliers(v){
  const use=one(v.mode,['cash','confirmed'])==='confirmed';
  const a=quote(v.priceA,v.freightA,v.creditA),b=quote(v.priceB,v.freightB,v.creditB);
  if(!use&&(a.usable||b.usable))fail('Para usar créditos, confirme o direito ao aproveitamento ou zere os campos de crédito.');
  return {a,b,gap:a.net-b.net,cashGap:a.paid-b.paid,total:Math.min(a.net,b.net)};
 }
 // Curated examples, not a tariff classifier. A description and a code must both match.
 const goods={
  1:['Arroz','1006.20, 1006.30, 1006.40.00','I · 1'],
  2:['Feijão','0713.33.19, 0713.33.29, 0713.33.99, 0713.35.90','I · 7'],
  3:['Leite para consumo direto','0401.10.10, 0401.10.90, 0401.20.10, 0401.20.90, 0401.40.10, 0401.50.10','I · 2'],
  4:['Leite em pó','0402.10.10, 0402.10.90, 0402.21.10, 0402.21.20, 0402.29.10, 0402.29.20','I · 3'],
  5:['Manteiga','0405.10.00','I · 5'],
  6:['Margarina','1517.10.00','I · 6'],
  7:['Café','09.01, 2101.1','I · 8'],
  8:['Farinha de mandioca','1106.20.00','I · 10'],
  9:['Tapioca','1903.00.00','I · 10'],
  10:['Farinha de milho e fubá','1102.20.00, 1103.13.00','I · 11'],
  11:['Farinha de trigo','1101.00.10','I · 13'],
  12:['Açúcar','1701.14.00, 1701.99.00','I · 14'],
  13:['Macarrão sem recheio e sem preparo adicional','1902.1','I · 15'],
  14:['Pão francês tradicional','1905.90.90','I · 16','Somente o pão com as características e a composição do item 16. Outros pães podem ter o mesmo código.'],
  15:['Aveia em grãos','1104.12.00, 1104.22.00','I · 17'],
  16:['Farinha de aveia','1102.90.00','I · 18'],
  17:['Carne bovina fresca ou congelada','02.01, 02.02','I · 19'],
  18:['Carne suína fresca ou congelada','02.03','I · 19'],
  19:['Carne de frango sem tempero','02.07','I · 19'],
  20:['Queijo muçarela, minas ou prato','0406.10.10, 0406.10.90, 0406.20.00, 0406.90.10, 0406.90.20, 0406.90.30','I · 21','Confira o tipo do queijo e o código na lista do item 21.'],
  21:['Sal de cozinha iodado','2501.00.20, 2501.00.90','I · 22'],
  22:['Erva-mate para chimarrão','09.03','I · 23'],
  23:['Ovos de consumo','0407.2','XV · 1'],
  24:['Batata fresca','07.01','XV · 2'],
  25:['Tomate fresco','0702.00.00','XV · 2'],
  26:['Cebola e alho frescos','07.03','XV · 2'],
  27:['Banana fresca','08.03','XV · 3'],
  28:['Laranja fresca','08.05','XV · 3'],
  29:['Maçã fresca','08.08','XV · 3'],
  30:['Mandioca','07.14','XV · 5'],
  31:['Óleo de babaçu alimentício','1513.21.20','I · 9'],
  41:['Iogurte ou leite fermentado','0403.20.00, 0403.90.00','VII · 2'],
  42:['Mel natural','0409.00.00','VII · 3'],
  43:['Amido de milho','1108.12.00','VII · 7'],
  44:['Óleo de soja alimentício','1507.90','VII · 8'],
  45:['Óleo de canola alimentício','15.14','VII · 8'],
  46:['Massa recheada','1902.20.00','VII · 9'],
  47:['Suco natural sem aditivos','20.09','VII · 10','Sem adição de açúcar, adoçantes ou conservantes.'],
  48:['Pão de forma','1905.90.10','VII · 12'],
  49:['Extrato de tomate','2002.90.00','VII · 13'],
  50:['Sabonete em barra','3401.11.90','VIII · 1'],
  51:['Creme dental','3306.10.00','VIII · 2'],
  52:['Escova de dentes','9603.21.00','VIII · 3'],
  53:['Papel higiênico','4818.10.00','VIII · 4'],
  54:['Água sanitária','3808.94.19','VIII · 5'],
  55:['Sabão em barra','3401.19.00','VIII · 6']
 };
 function market(v){
  const [name,codes,ref,detail]=goods[one(v.product,Object.keys(goods))];
  const zero=ref.startsWith('I ')||ref.startsWith('XV ');
  const demo=!String(v.amount??'').trim(),base=demo?10000:positive(fixed(v.amount,'Base fiscal'),'A base fiscal');
  const tax=levies(base,zero?'100':'60'),full=levies(base,'0');
  return {...tax,name,codes,ref,detail,zero,demo,total:tax.sum,full:full.sum,saving:full.sum-tax.sum};
 }
 return {fixed,brl,pct,invoice,price,mei,cash,ir,annual,nano,rent,das,simple,factor,windowFor,quote,suppliers,goods,market};
}
