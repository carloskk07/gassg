// Candidate: one brand, coordinated public-facing materials and private commercial reports.
import {studioBrandProfile,renderStudioBrandKit} from './studio-brand-kit-candidate-v1.mjs';
import {renderStudioBrandedQuote} from './studio-branded-quote-candidate-v1.mjs';
import {compareStudioSaleScenarios,exportStudioSaleScenariosCsv} from './studio-sale-scenarios-candidate-v1.mjs';
import {packageStudioVerifiedLocalFiles} from './studio-local-integrity-candidate-v1.mjs';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const blob=(name,content,type)=>({name,blob:new Blob([content],{type})});
const htmlType='text/html;charset=utf-8',csvType='text/csv;charset=utf-8';
const brl=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function cover(b,title,body){
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>'+esc(title)+'</title><style>*{box-sizing:border-box}body{font:16px/1.55 system-ui,sans-serif;color:#17251f;background:#f3f6f3;margin:0}main{max-width:850px;margin:auto;padding:22px}header{background:'+b.primary+';color:'+b.primaryInk+';padding:24px;border-radius:12px;border-bottom:6px solid '+b.accent+'}h1{font-size:clamp(24px,5vw,36px);margin:0;overflow-wrap:anywhere}h2{font-size:20px}section{background:#fff;border:1px solid #dae4dd;border-radius:12px;padding:20px;margin:18px 0}p,li,td,th{overflow-wrap:anywhere}a{color:#145c45}a:focus-visible{outline:3px solid #9b6500}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:8px;text-align:right;border-bottom:1px solid #dce5de}th:first-child{text-align:left}thead{background:#eef3ef}.scroll{overflow:auto}table{min-width:450px}.private{border-left:6px solid #9b6500}.note{font-size:13px;color:#53645b}@media(max-width:480px){main{padding:12px}header,section{padding:14px}}@media print{@page{size:A4;margin:12mm}body{background:white}main{padding:0}section{border:0;padding:0}.scroll{overflow:visible}table{min-width:0}tr{break-inside:avoid}thead{display:table-header-group}}</style></head><body><main><header><p>'+esc(b.name)+'</p><h1>'+esc(title)+'</h1></header>'+body+'</main></body></html>';
}
function report(b,sales){
 const result=compareStudioSaleScenarios(sales);
 const rows=result.scenarios.map(x=>'<tr><th scope="row">'+esc(x.label)+'</th><td>'+brl(x.paidCents)+'</td><td>'+brl(x.feeCents)+'</td><td>'+brl(x.profitCents)+'</td><td>'+(x.marginBps===null?'—':(x.marginBps/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%')+'</td></tr>').join('');
 return cover(b,'Análise de vendas — uso interno','<section class="private"><h2>Confidencial · custos e margens</h2><p>Não compartilhe este relatório com clientes. Custo unitário informado: '+brl(sales.unitCostCents)+'.</p><div class="scroll" tabindex="0" role="region" aria-label="Cenários de venda"><table><thead><tr><th scope="col">Cenário</th><th scope="col">Recebido</th><th scope="col">Taxas</th><th scope="col">Resultado</th><th scope="col">Margem</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">Estimativa por unidade com taxas e custos informados. Não é lucro líquido contábil nem apuração tributária.</p></section>');
}
export async function packageStudioBusinessKit(input){
 if(!exact(input,['brand','quote','sales','style'])||!['classic','editorial','minimal'].includes(input.style)||!exact(input.quote,['reference','customer','issued','validUntil','conditions','items']))throw Error('INVALID_BUSINESS_KIT');
 // Never accept a second brand for the quote. Snapshot derived content before any asynchronous hashing.
 const b=studioBrandProfile(input.brand),brand=Object.fromEntries(['name','initials','tagline','primary','accent','contact'].map(k=>[k,b[k]]));
 const assets=renderStudioBrandKit(brand),quote=renderStudioBrandedQuote({...input.quote,brand},{style:input.style});
 const salesHtml=report(b,input.sales),salesCsv=exportStudioSaleScenariosCsv(input.sales);
 const marketing=assets.map(a=>blob(a.name,a.content,a.mime));
 const customer=[blob('orcamento.html',quote.html,htmlType)];
 const privateFiles=[blob('itens.csv',quote.csv,csvType),blob('precificacao-interna.html',salesHtml,htmlType),blob('precificacao-interna.csv',salesCsv,csvType)];
 // Separate archives intentionally: no internal margin report in customer or promotional packages.
 const guide=cover(b,'Seu kit comercial','<section><h2>Divulgação</h2><p>Use o pacote de marca nas redes e materiais de divulgação. Confira contato e texto antes de publicar.</p><h2>Orçamento para o cliente</h2><p>Envie somente o pacote orçamento-cliente. O HTML inclui o nome do cliente e as condições comerciais informadas.</p></section><section class="private"><h2>Controle interno</h2><p>Guarde o pacote de controle interno. Contém itens, custos e margens; não encaminhe ao cliente. Os três ZIPs são independentes e cada um contém sua lista de integridade.</p><p>Não há envio, armazenamento online ou cobrança automática.</p></section>');
 const result=await Promise.all([packageStudioVerifiedLocalFiles(marketing),packageStudioVerifiedLocalFiles(customer),packageStudioVerifiedLocalFiles(privateFiles)]);
 return Object.freeze({guide:new Blob([guide],{type:htmlType}),packages:Object.freeze(result.map((p,i)=>Object.freeze({...p,name:['tamao-marca.zip','tamao-orcamento-cliente.zip','tamao-controle-interno.zip'][i],audience:['marketing','customer','internal'][i]}))),totals:quote.totals});
}
