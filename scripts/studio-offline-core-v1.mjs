// The ZIP carries a single tool and these local, deterministic helpers.
// All currency arithmetic uses cents and integer ratios. Input is never HTML.
export function offlineHelpers(){
 const check=(ok,message='Revise os valores informados.')=>{if(!ok)throw Error(message);};
 function number(x,places=2,min=0,max=100000000){
   const s=String(x).trim().replace(',','.');
   check(/^\d{1,10}(\.\d+)?$/.test(s)&&(s.split('.')[1]||'').length<=places&&Number(s)>=min&&Number(s)<=max,
    'Use um número entre '+min+' e '+max+' com até '+places+' casas decimais, sem separador de milhar.');
   return Math.round(Number(s)*10**places);
 }
 function integer(x,min=1,max=1000000){return number(x,0,min,max);}
 const money=x=>number(x),pct=x=>number(x,2,0,100);
 const br=(x,d=2)=>{check(Number.isFinite(x)&&Math.abs(x)<9e13,'Resultado fora do limite da planilha.');return x.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});};
 const reais=x=>'R$ '+br(x/100);
 const ratio=(value,num,den,mode='round')=>{
   check([value,num,den].every(Number.isSafeInteger)&&den>0&&num>=0&&value>=0,'Revise os valores e divisores.');
   const n=BigInt(num)*BigInt(value),d=BigInt(den);
   const r=Number((n+(mode==='ceil'?d-1n:mode==='floor'?0n:d/2n))/d);
   check(Number.isSafeInteger(r),'Resultado muito grande.');return r;
 };
 const key=x=>x.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
 const group=(rows,fn)=>{const map=new Map();for(const row of rows){const k=fn(row);if(!map.has(k))map.set(k,[]);map.get(k).push(row);}return map;};
 const sum=(a,fn=x=>x)=>a.reduce((n,v)=>n+fn(v),0);
 function split(total,weights){
   const base=sum(weights);check(base>0,'O total de referência deve ser positivo.');
   const out=weights.map(n=>ratio(total,n,base,'floor'));
   const order=weights.map((n,i)=>[i,Number(BigInt(n)*BigInt(total)%BigInt(base))]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
   for(let i=0,left=total-sum(out);i<left;i++)out[order[i][0]]++;
   return out;
 }
 const iso=n=>new Date(n*86400000).toISOString().slice(0,10);
 function date(s){
   const v=s.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$2-$1');
   const n=Date.parse(v+'T00:00:00Z')/86400000;
   check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isInteger(n)&&iso(n)===v&&v>='1900-01-01'&&v<='2200-12-31','Data inválida. Use dia/mês/ano entre 1900 e 2200.');
   return n;
 }
 const display=n=>iso(n).split('-').reverse().join('/');
 const dow=n=>new Date(n*86400000).getUTCDay();
 const time=s=>{check(/^([01]\d|2[0-3]):[0-5]\d$/.test(s),'Use horário de 00:00 a 23:59.');return Number(s.slice(0,2))*60+Number(s.slice(3));};
 const duration=m=>Math.floor(m/60)+'h'+String(m%60).padStart(2,'0');
 const tel=x=>{check(/^\+?[\d ()-]+$/.test(x),'Revise o telefone.');const digits=x.replace(/\D/g,'');check(/^[1-9]\d{7,14}$/.test(digits),'Inclua o código do país e o DDD.');return digits;};
 const esc=s=>s.replaceAll('\\','\\\\').replaceAll(';','\\;').replaceAll(',','\\,');
 function fold(line){
   let out='',bytes=0;
   for(const c of line){const n=new TextEncoder().encode(c).length;if(bytes+n>75){out+='\r\n ';bytes=1;}out+=c;bytes+=n;}
   return out;
 }
 const color=s=>{check(/^#[0-9a-f]{6}$/i.test(s),'Use cores como #16735C.');return s.toUpperCase();};
 const rgb=s=>color(s).slice(1).match(/../g).map(x=>parseInt(x,16));
 const mix=(s,target,f)=>'#'+rgb(s).map(n=>Math.round(n+(target-n)*f).toString(16).padStart(2,'0')).join('').toUpperCase();
 const luminance=s=>sum(rgb(s).map((n,i)=>{const v=n/255;return (v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i];}));
 const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 const ink=s=>contrast(s,'#FFFFFF')>=contrast(s,'#000000')?'#FFFFFF':'#000000';
 function months(rows,mode){
   const table=new Map();
   for(const [when,item,value,unit,discount] of rows){
     const month=iso(date(when)).slice(0,7),name=key(item),id=JSON.stringify([name,month]);
     const record=table.get(id)||{month,item,name,count:0,gross:0,discount:0,net:0};
     const n=mode==='sale'?integer(value):1,amount=ratio(money(mode==='sale'?unit:value),n,1),off=discount?money(discount):0;
     check(off<=amount,'O desconto não pode exceder a venda.');record.count+=n;record.gross+=amount;record.discount+=off;record.net+=amount-off;
     table.set(id,record);
   }
   const data=[...table.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.month.localeCompare(b.month));
   const out=data.map(r=>{
     const [y,m]=r.month.split('-').map(Number),prev=table.get(JSON.stringify([r.name,iso(Date.UTC(y,m-2,1)/86400000).slice(0,7)]));
     return [r.item,r.month,r.count,...(mode==='sale'?[reais(r.gross),reais(r.discount)]:[]),reais(r.net),prev?reais(r.net-prev.net):'Sem base anterior'];
   });
   return {headers:[mode==='sale'?'Produto':mode==='in'?'Origem':'Categoria','Mês',mode==='sale'?'Unidades':'Registros',...(mode==='sale'?['Bruto','Descontos']:[]),'Total','Variação mensal'],rows:out,summary:'Total no período · '+reais(sum(data,r=>r.net))};
 }
 return {check,number,integer,money,pct,br,reais,ratio,key,group,sum,split,iso,date,display,dow,time,duration,tel,esc,fold,color,mix,contrast,ink,months};
}

export function runOffline(definition,raw,settings,helpers){
 const {check}=helpers;
 check(Array.isArray(raw)&&raw.length>0&&raw.length<=500,'Preencha de 1 a 500 linhas.');
 const clean=(value,where)=>{
   check(typeof value==='string'&&value.trim().length>0&&value.length<=2048&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value),'Confira o campo '+where+'.');
   return value.trim();
 };
 const data=raw.map((line,i)=>{
   check(Array.isArray(line)&&line.length===definition.fields.length,'Número de colunas incorreto na linha '+(i+1)+'.');
   return line.map((s,j)=>clean(s,definition.fields[j]+' da linha '+(i+1)));
 });
 check(Array.isArray(settings)&&settings.length===definition.options.length,'Confira as opções.');
 const options=settings.map((v,i)=>clean(v,definition.options[i][0]));
 const report=definition.calculate(data,options,helpers);
 check(report.rows.length>0,'Nenhum resultado para esses filtros.');
 return report;
}

export function sheetText(lines){
 const quote=v=>{
   const s=String(v);
   return '"'+(/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(s)?"'":'')+s.replaceAll('"','""')+'"';
 };
 return '\uFEFF'+lines.map(row=>row.map(quote).join(';')).join('\r\n')+'\r\n';
}
