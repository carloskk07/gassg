// Pure internal micro-premium candidate. No UI, commercial offer, checkout or grant.
export function compareStudioDiscounts(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>100)throw Error('INVALID_BATCH_SIZE');
 const seen=new Set();
 const items=rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==5||!['id','label','unitCents','quantity','discountBps'].every(k=>Object.hasOwn(row,k)))throw Error('INVALID_ROW');
  const {id,label,unitCents,quantity,discountBps}=row;
  if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(id)||seen.has(id)||typeof label!=='string'||label.trim().length<1||label.length>120||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(label))throw Error('INVALID_ROW_IDENTITY');
  if(!Number.isSafeInteger(unitCents)||unitCents<0||unitCents>100000000||!Number.isSafeInteger(quantity)||quantity<1||quantity>10000||!Number.isSafeInteger(discountBps)||discountBps<0||discountBps>10000)throw Error('INVALID_ROW_AMOUNT');
  seen.add(id);
  const gross=BigInt(unitCents)*BigInt(quantity);
  // Round the line discount once, half-up; never independently round both outputs.
  const savings=(gross*BigInt(discountBps)+5000n)/10000n;
  return Object.freeze({id,label:label.trim(),unitCents,quantity,discountBps,grossCents:Number(gross),savingsCents:Number(savings),netCents:Number(gross-savings)});
 });
 const totals=Object.freeze(items.reduce((a,r)=>({grossCents:a.grossCents+r.grossCents,savingsCents:a.savingsCents+r.savingsCents,netCents:a.netCents+r.netCents}),{grossCents:0,savingsCents:0,netCents:0}));
 return Object.freeze({currency:'BRL',rounding:'line_discount_half_up',items:Object.freeze(items),totals});
}
export function exportStudioDiscountCsv(rows){
 const report=compareStudioDiscounts(rows);
 const quoted=value=>'"'+String(value).replace(/"/g,'""')+'"';
 const safeLabel=s=>quoted(/^[\s\uFEFF]*[=+\-@]/u.test(s)?"'"+s:s);
 const dec=(n)=>String(Math.floor(n/100))+','+String(n%100).padStart(2,'0');
 const lines=['Produto;Quantidade;Preço unitário (R$);Desconto (%);Original (R$);Economia (R$);Final (R$)'];
 for(const r of report.items)lines.push([safeLabel(r.label),r.quantity,dec(r.unitCents),dec(r.discountBps),dec(r.grossCents),dec(r.savingsCents),dec(r.netCents)].join(';'));
 const t=report.totals;lines.push(['TOTAL','','','',dec(t.grossCents),dec(t.savingsCents),dec(t.netCents)].join(';'));
 return '\uFEFF'+lines.join('\r\n')+'\r\n';
}
