// Five local document generators share this presentation-only adapter.
// No changes to the document fields, amounts, validation or print authorization.
const DOCUMENT_TOOLS=new Set(['criar-curriculo','gerar-orcamento','gerar-recibo','criar-proposta-comercial','criar-carta-apresentacao']);
export const isStudioDocument=slug=>DOCUMENT_TOOLS.has(slug);
const MODEL_MARKUP='    const sheet = el(\'article\',\'\',\'print-sheet\');';
const MODEL_CONTROL=String.raw`
    const appearance = el('section','','ts-document-style');
    appearance.setAttribute('aria-label','Modelo visual do documento');
    const styleLabel = el('label','Modelo do documento');
    const style = el('select');
    style.id = 'ts-document-model';
    styleLabel.htmlFor = style.id;
    const models = [['classic','Clássico — discreto e formal'],['forest','Verde elegante — contemporâneo'],['navy','Azul executivo — profissional']];
    for(const [value,label] of models){const option=el('option',label);option.value=value;style.append(option);}
    const note=el('p','Escolha o visual da prévia e do PDF. Seus dados e valores não mudam.');
    appearance.append(styleLabel,style,note);
    function updateDocumentStyle(){sheet.dataset.documentModel=models.some(m=>m[0]===style.value)?style.value:'classic';}
    style.addEventListener('change',updateDocumentStyle);
    updateDocumentStyle();
`;
export function withStudioDocumentModels(slug,js){
 if(!isStudioDocument(slug))return js;
 // Only patch the shared renderer, once, not its individual document content.
 if(!js.includes(MODEL_MARKUP))return js;
 const anchor='invalidate();target.append(form);';
 if(js.split(MODEL_MARKUP).length!==2||js.split(anchor).length!==2)throw Error('Unexpected Studio printable renderer '+slug);
 return js.replace(MODEL_MARKUP,()=>MODEL_MARKUP+MODEL_CONTROL).replace(anchor,'invalidate();target.append(appearance,form);');
}
export const STUDIO_DOCUMENT_CSS=String.raw`
.ts-document-style{display:grid;gap:7px;margin:0 0 20px;padding:14px 16px;border:1px solid #d5e3d8;background:#f2f7ef;border-radius:12px;min-width:0}
.ts-document-style label{font-size:.87rem;font-weight:800;color:#13261f}
.ts-document-style select{width:100%;max-width:100%;min-height:46px;border-radius:9px;padding:9px 12px;border:1px solid #9fb5a7;background:#fffdf8;color:#13261f;font:inherit}
.ts-document-style select:focus-visible{outline:3px solid #b78019;outline-offset:3px}
.ts-document-style p{margin:0;color:#52655b;font-size:.8rem;line-height:1.45}
.print-sheet[data-document-model]{--doc-accent:#27342f;--doc-rule:#d4d9d5;--doc-soft:#f5f6f4;--doc-body:#17241e;border-top:5px solid var(--doc-accent);color:var(--doc-body);background:#fff}
.print-sheet[data-document-model=forest]{--doc-accent:#0d6b4b;--doc-rule:#b9d4c4;--doc-soft:#edf5ef;--doc-body:#13261f}
.print-sheet[data-document-model=navy]{--doc-accent:#233e63;--doc-rule:#c3d0e0;--doc-soft:#eef3f8;--doc-body:#182a40}
.print-sheet[data-document-model] h2,.print-sheet[data-document-model] h3,.print-sheet[data-document-model] .print-subtitle,.print-sheet[data-document-model] .print-metadata dt{color:var(--doc-accent)}
.print-sheet[data-document-model] h2{font-size:clamp(1.45rem,4vw,2rem);line-height:1.17;letter-spacing:-.025em;margin-bottom:7px}
.print-sheet[data-document-model] h3{border-bottom:1px solid var(--doc-rule);padding-bottom:4px;margin-top:18px}
.print-sheet[data-document-model] .print-document-header{border-color:var(--doc-rule)}
.print-sheet[data-document-model] .print-quote-table th{background:var(--doc-soft);color:var(--doc-accent)}
.print-sheet[data-document-model] .print-quote-table th,.print-sheet[data-document-model] .print-quote-table td{border-color:var(--doc-rule)}
.print-sheet[data-document-model] .print-total,.print-sheet[data-document-model] .print-amount{color:var(--doc-accent);border:1px solid var(--doc-rule);background:var(--doc-soft);padding:12px;border-radius:6px}
.print-sheet[data-document-model] .print-amount h3{border:0;margin:0 0 5px;padding:0}
.print-sheet[data-document-model=classic] h2{font-family:Georgia,'Times New Roman',serif;font-weight:700;letter-spacing:0}
.print-sheet[data-document-model=navy] h2{font-weight:850;letter-spacing:-.04em}
@media print{
 .ts-document-style{display:none!important}
 .print-sheet[data-document-model]{border:0;border-top:2pt solid var(--doc-accent);padding:10pt 0 0;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .print-sheet[data-document-model] h2{font-size:20pt;margin-bottom:6pt}
 .print-sheet[data-document-model] h3{font-size:11pt;margin-top:10pt;padding-bottom:3pt;break-after:avoid}
 .print-sheet[data-document-model] .print-total,.print-sheet[data-document-model] .print-amount{padding:8pt;break-inside:avoid;background:transparent;border:1pt solid var(--doc-rule)}
 .print-sheet[data-document-model] .print-quote-table th{background:transparent}
}
`;
