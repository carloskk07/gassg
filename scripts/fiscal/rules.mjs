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
 return {fixed,brl,pct,invoice,price,mei,cash,ir};
}
