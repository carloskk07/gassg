// Optional print companion for existing certificate generator, no new paid gate.
import {renderStudioCertificateBatch} from './studio-certificate-batch-candidate-v1.mjs';
import {packageStudioVerifiedLocalFiles} from './studio-local-integrity-candidate-v1.mjs';
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderBook(assets){
 const sheets=assets.map((asset,i)=>'<section class="sheet" aria-label="Certificado '+(i+1)+'"><img alt="Certificado '+(i+1)+' de '+assets.length+'" src="data:image/svg+xml,'+esc(encodeURIComponent(asset.content))+'"></section>').join('');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src data:; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>Certificados — impressão em lote</title><style>*{box-sizing:border-box}body{margin:0;background:#eef2ef;color:#17251f;font:16px/1.5 system-ui,sans-serif}header{max-width:980px;margin:auto;padding:24px}h1{font-size:clamp(22px,4vw,34px);margin:0}main{max-width:980px;margin:auto;padding:0 16px 24px;display:grid;gap:20px}.sheet{background:white;border:1px solid #d5ded8;border-radius:8px;padding:12px}.sheet img{display:block;width:100%;height:auto}@page{size:A4 landscape;margin:10mm}@media print{html,body{margin:0;padding:0;background:white}header{display:none}main{display:block;max-width:none;margin:0;padding:0}.sheet{border:0;border-radius:0;margin:0;padding:0;width:277mm;height:189mm;display:flex;align-items:center;justify-content:center;break-inside:avoid;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.sheet img{width:100%;height:100%;object-fit:contain;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><header><h1>Certificados · '+assets.length+' arquivo(s)</h1><p>Para imprimir, use a função de impressão do navegador. Selecione A4 paisagem, escala 100%, sem cabeçalhos e rodapés. Confira a prévia: um certificado por página. Também é possível escolher salvar como PDF, quando oferecido pelo navegador.</p><p>Os arquivos permanecem locais. Certificados de participação não constituem certificação oficial.</p></header><main>'+sheets+'</main></body></html>';
}
export function renderStudioCertificatePrintBook(input,options){
 const assets=renderStudioCertificateBatch(input,options);
 return Object.freeze({html:renderBook(assets),count:assets.length});
}
export async function packageStudioCertificatePrintDelivery(input,options){
 const assets=renderStudioCertificateBatch(input,options),html=renderBook(assets);
 const files=assets.map(a=>({name:a.name,blob:new Blob([a.content],{type:a.mime})}));
 files.push({name:'imprimir-certificados.html',blob:new Blob([html],{type:'text/html;charset=utf-8'})});
 const result=await packageStudioVerifiedLocalFiles(files);
 return Object.freeze({...result,count:assets.length});
}
