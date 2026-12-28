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
 return {fixed,brl,pct,invoice,price,mei,cash,ir,annual,nano,rent,das};
}
