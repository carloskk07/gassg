import { cents, money, el } from './ui.js';
import { id, workspace, quantityLabel, decimal, formatNumber, listLines } from './everyday-ui.js';

const brl = {inputmode:'decimal',placeholder:'0,00',hint:'Use vírgula para os centavos.'};
const numeric = {inputmode:'decimal',placeholder:'0,00'};
const examples={
 101:{bill:'100,00',people:3,fee:'0'},
 102:{priceA:'9,00',amountA:'500',unitA:'g',priceB:'16,00',amountB:'1',unitB:'kg'},
 103:{oldCount:4,newCount:6,ingredients:'250 g de farinha\n1/2 xícara de leite'},
 104:{mode:'Inversa',a:2,b:12,c:3},
 105:{income:'3000,00',costs:'300,00',hours:100,minutes:0},
 106:{fixed:'500,00',price:'35,00',cost:'15,00'},
 107:{prices:'10,00\n10,00\n10,00',discount:'1,00'}
};
const calculator=(caption,run)=>workspace(caption,run,{example:examples[id]});
function comparison(title,rows){
  const group=el('section',null,{class:'sc-math-comparison','aria-label':title});
  group.append(el('h4',title));
  const max=Math.max(1,...rows.map(row=>row.value));
  for(const {label,value,display} of rows){
    const line=el('div',null,{class:'sc-math-row'});
    line.append(el('span',label),el('strong',display),el('progress',null,{max,value,'aria-label':label+' · '+display}));
    group.append(line);
  }
  return [group];
}

function splitBill(data) {
  const amount = cents(data.bill);
  if (!amount) throw Error('Informe o valor da conta.');
  const people = Number(data.people);
  const rate = decimal(data.fee,'taxa de serviço',true);
  if (rate>100 || !/^\d+(?:[.,]\d{1,2})?$/.test(data.fee)) throw Error('Use uma taxa de 0 a 100 com até duas casas decimais.');
  const service = Math.floor((amount*Math.round(rate*100)+5000)/10000);
  const total = amount+service;
  const share = Math.floor(total/people);
  const extra = total%people;
  const lines = ['Conta de '+money(amount)+' e serviço de '+money(service)+'.'];
  const shareText = (count,value) => count===1
    ? '1 pessoa paga '+money(value)+'.'
    : count.toLocaleString('pt-BR')+' pessoas pagam '+money(value)+' cada.';
  if (extra) lines.push(shareText(extra,share+1));
  lines.push(shareText(people-extra,share));
  return {title:'Total de '+money(total),lines,preview:comparison('Composição da conta',[{label:'Consumo',value:amount,display:money(amount)},{label:'Serviço',value:service,display:money(service)}])};
}

function comparePackages(data) {
  const units = {g:['kg',1],kg:['kg',1000],ml:['L',1],L:['L',1000],un:['unidade',1]};
  function pack(key) {
    const [basis,scale] = units[data['unit'+key]];
    const count = decimal(data['amount'+key],'quantidade '+key);
    const price = cents(data['price'+key]);
    if (!price) throw Error('Informe os dois preços.');
    const quantity = BigInt(Math.round(count*100000))*BigInt(scale);
    const perUnit = price*(basis==='unidade'?1:1000)/(count*scale);
    return {basis,quantity,price,perUnit};
  }
  const a = pack('A'), b = pack('B');
  if (a.basis!==b.basis) throw Error('Compare duas medidas de massa, duas de volume ou duas contagens em unidades.');
  const difference = BigInt(a.price)*b.quantity-BigInt(b.price)*a.quantity;
  const title = difference===0n ? 'Os preços por unidade são iguais' : 'A embalagem '+(difference<0n?'A':'B')+' custa menos por '+a.basis;
  const price = p => (p.perUnit/100).toLocaleString('pt-BR',{
    style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:12
  });
  return {title,lines:['A · '+price(a)+' por '+a.basis,'B · '+price(b)+' por '+b.basis],preview:comparison('Preço por '+a.basis,[{label:'Embalagem A',value:a.perUnit,display:price(a)},{label:'Embalagem B',value:b.perUnit,display:price(b)}]),note:'A comparação considera a quantidade total de cada pacote.'};
}

function portions(data) {
  const factor = Number(data.newCount)/Number(data.oldCount);
  const converted = listLines(data.ingredients,100).map((line,index)=>{
    const item = line.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+)\s+(.+)$/);
    if (!item) throw Error('Na linha '+(index+1)+', escreva primeiro a quantidade e depois o ingrediente.');
    const [top,bottom='1'] = item[1].split('/');
    const value = decimal(top,'quantidade')/decimal(bottom,'denominador');
    return formatNumber(value*factor)+' '+item[2];
  });
  return {title:'Receita para '+quantityLabel(Number(data.newCount),'porção','porções'),lines:converted,note:'As quantidades são proporcionais. Confira o arredondamento de ingredientes inteiros.'};
}

function ratio(data) {
  const a = decimal(data.a,'A'), b = decimal(data.b,'B'), c = decimal(data.c,'C');
  const direct = data.mode==='Direta';
  const result = direct ? b*c/a : a*b/c;
  const factors = direct ? [b,c,a] : [a,b,c];
  return {title:'Resultado · '+formatNumber(result),lines:[
    'Proporção '+data.mode.toLowerCase(),
    'Cálculo · '+formatNumber(factors[0])+' × '+formatNumber(factors[1])+' ÷ '+formatNumber(factors[2])
  ],note:'Exibição com até cinco casas decimais ou cinco algarismos significativos para valores muito pequenos.'};
}

function hourly(data) {
  const target = cents(data.income)+cents(data.costs);
  if (!target) throw Error('Informe a remuneração desejada ou os custos mensais.');
  const minutes = Number(data.hours)*60+Number(data.minutes);
  if (!minutes || minutes>744*60) throw Error('Informe entre um minuto e 744 horas disponíveis no mês.');
  const rate = Math.ceil(target*60/minutes);
  return {title:money(rate)+' por hora',lines:[
    'Total mensal desejado · '+money(target),
    'Tempo de atendimento · '+data.hours+' h e '+data.minutes+' min'
  ],note:'Estimativa arredondada para cima no centavo. Inclua nos custos apenas os valores que você deseja recuperar.'};
}

function breakEven(data) {
  const fixed = cents(data.fixed),price = cents(data.price),cost = cents(data.cost);
  const margin = price-cost;
  if (margin<=0) throw Error('Cada venda precisa deixar uma contribuição positiva para cobrir os custos fixos.');
  const units = Math.ceil(fixed/margin);
  const gross = BigInt(price)*BigInt(units);
  if (gross>BigInt(Number.MAX_SAFE_INTEGER)) throw Error('O faturamento excede o limite de cálculo. Reduza os valores.');
  return {title:quantityLabel(units,'unidade')+' para cobrir os custos',preview:comparison('Composição do preço unitário',[{label:'Custo variável',value:cost,display:money(cost)},{label:'Contribuição',value:margin,display:money(margin)}]),lines:[
    'Contribuição por venda · '+money(margin),
    'Faturamento estimado · '+money(Number(gross)),
    'Resultado após cobrir os custos informados · '+money(units*margin-fixed)
  ]};
}

function apportion(data) {
  const values = listLines(data.prices,200).map(cents);
  const discount = cents(data.discount);
  const total = values.reduce((sum,n)=>sum+n,0);
  if (!total || discount>total) throw Error('O total deve ser positivo e o desconto deve caber no valor da compra.');
  const parts = values.map((value,index)=>{
    const product = BigInt(value)*BigInt(discount);
    return {index,share:Number(product/BigInt(total)),remainder:Number(product%BigInt(total))};
  });
  const left = discount-parts.reduce((sum,v)=>sum+v.share,0);
  const ranked = [...parts].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for (let i=0;i<left;i++) ranked[i].share++;
  const lines = parts.map(({index,share})=>'Item '+(index+1)+' · '+money(values[index])+' − '+money(share)+' = '+money(values[index]-share));
  lines.push('Desconto total · '+money(discount));
  return {title:'Total final de '+money(total-discount),lines,preview:comparison('Total antes e depois',[{label:'Antes do desconto',value:total,display:money(total)},{label:'Depois do desconto',value:total-discount,display:money(total-discount)}]),note:'Os centavos restantes vão aos itens com as maiores frações de desconto.'};
}

if (id===101) {
  const add = calculator('Dividir conta',splitBill);
  add('bill','Conta antes do serviço (R$)','text',brl);
  add('people','Número de pessoas','number',{value:2,min:1,max:10000,step:1});
  add('fee','Serviço (%)','text',{...numeric,value:'0'});
}
if (id===102) {
  const add = calculator('Comparar preços',comparePackages);
  for (const key of ['A','B']) {
    add('price'+key,'Preço da embalagem '+key+' (R$)','text',brl);
    add('amount'+key,'Quantidade total em '+key,'text',numeric);
    add('unit'+key,'Unidade de '+key,[['g','Gramas'],['kg','Quilos'],['ml','Mililitros'],['L','Litros'],['un','Unidades']]);
  }
}
if (id===103) {
  const add = calculator('Ajustar porções',portions);
  add('oldCount','Porções da receita original','number',{value:4,min:1,max:10000});
  add('newCount','Porções desejadas','number',{value:6,min:1,max:10000});
  add('ingredients','Ingredientes','textarea',{maxlength:5000,rows:6,placeholder:'250 g de farinha\n1/2 xícara de leite',hint:'Use uma linha por ingrediente, começando pela quantidade. Aceita frações como 1/2.'});
}
if (id===104) {
  const add = calculator('Calcular proporção',ratio);
  add('mode','Relação entre as grandezas',['Direta','Inversa'],{hint:'Direta se ambas aumentam juntas. Inversa se uma aumenta quando a outra diminui.'});
  add('a','A · Quantidade de referência','text',numeric);
  add('b','B · Valor que corresponde a A','text',numeric);
  add('c','C · Nova quantidade','text',numeric);
}
if (id===105) {
  const add = calculator('Estimar valor da hora',hourly);
  add('income','Remuneração mensal desejada (R$)','text',brl);
  add('costs','Outros custos mensais (R$)','text',{...brl,value:'0,00'});
  add('hours','Horas mensais para atender clientes','number',{min:0,max:744});
  add('minutes','Minutos adicionais','number',{min:0,max:59,value:0});
}
if (id===106) {
  const add = calculator('Calcular ponto de equilíbrio',breakEven);
  add('fixed','Custos fixos no período (R$)','text',brl);
  add('price','Preço por unidade (R$)','text',brl);
  add('cost','Custo variável por unidade (R$)','text',brl);
}
if (id===107) {
  const add = calculator('Distribuir desconto',apportion);
  add('prices','Preços dos itens em reais','textarea',{rows:6,maxlength:4000,placeholder:'20,00\n39,90\n45,50',hint:'Um valor por linha. Use vírgula nos centavos.'});
  add('discount','Desconto do pedido (R$)','text',brl);
}
