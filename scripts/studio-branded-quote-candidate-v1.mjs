// Candidate: local branded quote, no invoices, contracts, payment or hosted data.
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
import {compareStudioDiscounts,exportStudioDiscountCsv} from './studio-discount-batch-candidate-v1.mjs';
import {archive} from './studio-collection/zip.js';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(s,min,max)=>{
 if(typeof s!=='string'||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('INVALID_QUOTE_TEXT');
 const v=s.trim().normalize('NFC');if(Array.from(v).length<min||Array.from(v).length>max)throw Error('INVALID_QUOTE_TEXT');return v;
};
const date=v=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2100-12-31')throw Error('INVALID_QUOTE_DATE');
 const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error('INVALID_QUOTE_DATE');return v.split('-').reverse().join('/');
};
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function renderStudioBrandedQuote(input){
 const keys=['brand','reference','customer','issued','validUntil','conditions','items'];
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)))throw Error('INVALID_QUOTE');
 const b=studioBrandProfile(input.brand),ref=clean(input.reference,1,40),customer=clean(input.customer,1,120),issued=date(input.issued),valid=date(input.validUntil),conditions=clean(input.conditions,0,600);
 if(input.issued>input.validUntil)throw Error('INVALID_QUOTE_DATE_ORDER');
 const r=compareStudioDiscounts(input.items);
 const rows=r.items.map(x=>'<tr><th scope="row">'+escape(x.label)+'</th><td>'+x.quantity+'</td><td>'+money(x.unitCents)+'</td><td>'+money(x.savingsCents)+'</td><td>'+money(x.netCents)+'</td></tr>').join('');
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>Orçamento '+escape(ref)+'</title><style>*{box-sizing:border-box}body{font:15px/1.5 system-ui,sans-serif;color:#17251f;background:#fff;margin:0}main{max-width:900px;margin:auto;padding:24px}header{background:'+b.primary+';color:'+b.primaryInk+';padding:24px;border-bottom:6px solid '+b.accent+';border-radius:8px}h1{font-size:28px;margin:0}h2{font-size:19px}p{overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid #d8e4de;padding:9px;text-align:right;overflow-wrap:anywhere}th:first-child{text-align:left}thead{display:table-header-group}tr{break-inside:avoid}dt{font-weight:650}dd{margin:0 0 8px}.totals{margin-left:auto;max-width:350px;border-top:3px solid '+b.accent+';padding:12px 0}.scroll{overflow-x:auto}@media(max-width:480px){main{padding:12px}header{padding:16px}table{min-width:480px}}@media print{@page{size:A4;margin:12mm}main{padding:0}.scroll{overflow:visible}header{print-color-adjust:exact}table{min-width:0}tr{break-inside:avoid}}</style></head><body><main><header><h1>'+escape(b.name)+'</h1><p>'+escape(b.tagline)+'</p><p>'+escape(b.contact)+'</p></header><h2>Orçamento comercial · '+escape(ref)+'</h2><dl><dt>Cliente</dt><dd>'+escape(customer)+'</dd><dt>Emissão</dt><dd>'+issued+'</dd><dt>Válido até</dt><dd>'+valid+'</dd></dl><div class="scroll"><table><thead><tr><th scope="col">Item</th><th scope="col">Qtd.</th><th scope="col">Unitário</th><th scope="col">Desconto</th><th scope="col">Total</th></tr></thead><tbody>'+rows+'</tbody></table></div><section class="totals" aria-label="Valores"><p>Subtotal: '+money(r.totals.grossCents)+'</p><p>Descontos: '+money(r.totals.savingsCents)+'</p><h2>Total: '+money(r.totals.netCents)+'</h2></section><h2>Condições informadas</h2><p>'+escape(conditions||'Não informadas.')+'</p><p>Orçamento preparado com os dados do emissor. Não é documento fiscal nem comprovante de pagamento.</p></main></body></html>';
 return Object.freeze({html,csv:exportStudioDiscountCsv(input.items),totals:r.totals});
}
export async function packageStudioBrandedQuote(input){
 const r=renderStudioBrandedQuote(input);
 const files=[{name:'orcamento.html',blob:new Blob([r.html],{type:'text/html;charset=utf-8'})},{name:'itens.csv',blob:new Blob([r.csv],{type:'text/csv;charset=utf-8'})}];
 return Object.freeze({zip:await archive(files),totals:r.totals,files:Object.freeze(files.map(f=>f.name))});
}
