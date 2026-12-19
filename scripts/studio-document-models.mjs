// Five local document generators share this presentation adapter.
// Commercial tools add optional identification and an offline HTML export; amounts, validation and print authorization stay unchanged.
const DOCUMENT_TOOLS=new Set(['criar-curriculo','gerar-orcamento','gerar-recibo','criar-proposta-comercial','criar-carta-apresentacao']);
export const isStudioDocument=slug=>DOCUMENT_TOOLS.has(slug);
const COMMERCIAL_TOOLS=new Set(['gerar-orcamento','gerar-recibo','criar-proposta-comercial']);
const COMMERCIAL_EXPORT_CSS=String.raw`
*{box-sizing:border-box}body{margin:0;background:#f2f6f3;color:#172e25;font:16px/1.55 system-ui,sans-serif}main{max-width:860px;margin:24px auto;padding:16px}.print-sheet{background:white;padding:clamp(16px,4vw,40px);border:1px solid #d2dfd5;border-radius:8px;overflow-wrap:anywhere;--doc-accent:#27342f;--doc-soft:#f5f6f4;--doc-rule:#d4d9d5;border-top:5px solid var(--doc-accent)}.print-sheet[data-document-model=forest]{--doc-accent:#0d6b4b;--doc-soft:#edf5ef;--doc-rule:#b9d4c4}.print-sheet[data-document-model=navy]{--doc-accent:#233e63;--doc-soft:#eef3f8;--doc-rule:#c3d0e0}.print-sheet h2,.print-sheet h3,.print-subtitle{color:var(--doc-accent)}h2{font-size:2em;line-height:1.15;margin:0 0 .4em}h3{font-size:1.1em;break-after:avoid}p,dd{white-space:pre-wrap;overflow-wrap:anywhere}p{margin:.5em 0}.print-document-header{border-bottom:1px solid var(--doc-rule);margin-bottom:16px;padding-bottom:12px}.print-metadata{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:8px 12px}dt{font-weight:700;color:var(--doc-accent)}dd{margin:0}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.9em}th,td{padding:9px 5px;border-bottom:1px solid var(--doc-rule);text-align:left;overflow-wrap:anywhere}th{background:var(--doc-soft)}th:first-child{width:42%}th:nth-child(2){width:12%}th:nth-child(n+2),td:nth-child(n+2){text-align:right}.print-total,.print-amount{padding:12px;background:var(--doc-soft);border:1px solid var(--doc-rule);color:var(--doc-accent);font-weight:750;break-inside:avoid}.print-total{text-align:right}.ts-commercial-identity{border-bottom:1px solid var(--doc-rule);padding-bottom:8px;margin-bottom:12px;color:var(--doc-accent);font-size:.85em}.ts-commercial-identity p{margin:3px 0}@media print{body{background:white}main{margin:0;max-width:none;padding:0}.print-sheet{border:0;border-top:2pt solid var(--doc-accent);padding:8pt 0;border-radius:0;print-color-adjust:exact}tr{break-inside:avoid}thead{display:table-header-group}}
`;
const COMMERCIAL_CONTROL=String.raw`
    const referenceField=field('Referência ou número (opcional)','ts-commercial-reference',{limit:60});
    const issuerId=field('Identificação do emissor (opcional)','ts-commercial-issuer-id',{limit:100});
    const profileKey='tamao.studio.commercial.issuer.v1';
    const issuerFieldId={'gerar-orcamento':'quote-issuer','criar-proposta-comercial':'proposal-issuer','gerar-recibo':'receipt-recipient'}[commercialFilename];
    const profile=el('section','','ts-commercial-profile');
    profile.setAttribute('aria-label','Perfil local do emissor');
    const profileStatus=el('p','','ts-commercial-profile-status');
    profileStatus.setAttribute('role','status');
    function readIssuer(){
      try{
        const value=JSON.parse(localStorage.getItem(profileKey)||'null');
        return value?.version===1&&typeof value.name==='string'&&value.name.trim().length>0&&value.name.length<=120?value.name:'';
      }catch{return '';}
    }
    const saveIssuer=button('Guardar nome do emissor',()=>{
      const name=form.querySelector('#'+issuerFieldId)?.value.trim()||'';
      if(!name||name.length>120){profileStatus.textContent='Preencha o nome do emissor antes de guardar.';return;}
      const previous=readIssuer();
      if(previous&&previous!==name&&!window.confirm('Substituir o nome do emissor guardado neste navegador?'))return;
      try{localStorage.setItem(profileKey,JSON.stringify({version:1,name}));refreshIssuer('Nome guardado neste navegador.');}
      catch{profileStatus.textContent='Não foi possível guardar o nome neste navegador.';}
    });
    const useIssuer=button('Usar nome guardado',()=>{
      const name=readIssuer(),input=form.querySelector('#'+issuerFieldId);
      if(!name||!input){refreshIssuer();return;}
      if(input.value.trim()&&input.value.trim()!==name&&!window.confirm('Substituir o nome preenchido pelo nome guardado?'))return;
      input.value=name;input.dispatchEvent(new Event('input',{bubbles:true}));
      refreshIssuer('Nome inserido neste documento.');
    });
    const forgetIssuer=button('Apagar nome guardado',()=>{
      try{localStorage.removeItem(profileKey);refreshIssuer('Nome apagado do navegador. Os campos do documento atual não foram alterados.');}
      catch{profileStatus.textContent='Não foi possível apagar. Limpe os dados deste site nas configurações do navegador.';}
    });
    saveIssuer.id='ts-commercial-save-issuer';useIssuer.id='ts-commercial-use-issuer';forgetIssuer.id='ts-commercial-forget-issuer';
    function refreshIssuer(message){
      const name=readIssuer();useIssuer.disabled=forgetIssuer.disabled=!name;
      profileStatus.textContent=message||(name?'Nome guardado: '+name:'Nenhum nome guardado.');
    }
    profile.append(el('strong','Reutilizar nome do emissor'),el('p','Opcional. Guarda somente o nome preenchido, neste navegador, para usar nos três documentos. Não guarda CPF, CNPJ, clientes, valores ou referências.'),saveIssuer,useIssuer,forgetIssuer,profileStatus);
    refreshIssuer();
    window.addEventListener('storage',event=>{if(event.key===profileKey||event.key===null)refreshIssuer();});
    window.addEventListener('pageshow',event=>{if(event.persisted)refreshIssuer();});
    const exportHtml=button('Baixar documento HTML',()=>{
      if(sheet.hidden)return;
      const copy=sheet.cloneNode(true);copy.removeAttribute('tabindex');copy.removeAttribute('id');
      const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>Documento comercial</title><style>'+commercialExportCss+'</style></head><body><main>'+copy.outerHTML+'</main></body></html>';
      const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
      const link=el('a');link.href=url;link.download=commercialFilename+'.html';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    });
    exportHtml.id='ts-commercial-download';exportHtml.hidden=true;
    function attachCommercialIdentity(){
      const ref=referenceField.text(),issuer=issuerId.text();
      if(!ref&&!issuer)return;
      const info=el('div','','ts-commercial-identity');
      if(ref)info.append(el('p','Referência: '+ref));
      if(issuer)info.append(el('p','Identificação do emissor: '+issuer));
      sheet.prepend(info);
    }
`;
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
const LIVE_INVALIDATE=String.raw`
    let previewTimer;
    const emptyPreview=el('section','','ts-document-empty');
    emptyPreview.setAttribute('aria-label','Área de prévia do documento');
    emptyPreview.append(el('span','PRÉVIA EM TEMPO REAL','ts-document-kicker'),el('h3','Seu documento aparece aqui'),el('p','Preencha os dados essenciais ou use o exemplo. A prévia acompanha suas alterações.'),el('small','O mesmo documento é usado para imprimir ou salvar em PDF.'));
    function invalidate() {
      clearTimeout(previewTimer);
      sheet.hidden = print.hidden = true;
      emptyPreview.hidden=false;
      sheet.replaceChildren();
      say(message,'');
    }
    function showPreview(explicit=false){
      const active=document.activeElement;
      let error;
      try{error=render(sheet);}catch{error='Não foi possível preparar o documento. Confira os dados e tente novamente.';}
      if(error){
        sheet.replaceChildren();
        if(explicit)say(message,error,true);
        else if(active instanceof HTMLElement&&active.isConnected&&document.activeElement!==active)active.focus({preventScroll:true});
        return false;
      }
      emptyPreview.hidden=true;
      sheet.hidden=print.hidden=false;
      if(explicit)say(message,'Documento pronto para imprimir ou salvar como PDF.');
      return true;
    }
    function queuePreview(){
      invalidate();
      previewTimer=setTimeout(()=>{if(form.isConnected)showPreview();},250);
    }
`;
export function withStudioDocumentModels(slug,js){
 if(!isStudioDocument(slug))return js;
 // Only patch the shared renderer, once, not its individual document content.
 if(!js.includes(MODEL_MARKUP))return js;
 const anchor='invalidate();target.append(form);';
 if(js.split(MODEL_MARKUP).length!==2||js.split(anchor).length!==2)throw Error('Unexpected Studio printable renderer '+slug);
 const patches=[
  ["    function invalidate() {\n      sheet.hidden = print.hidden = true;\n      sheet.replaceChildren();\n      say(message,'');\n    }", LIVE_INVALIDATE],
  ["    form.addEventListener('input',invalidate);","    form.addEventListener('input',queuePreview);\n    form.addEventListener('change',queuePreview);"],
  ["      event.preventDefault();invalidate();\n      const error = render(sheet);\n      if (error) {say(message,error,true);return;}\n      sheet.hidden = print.hidden = false;\n      say(message,'Documento pronto para imprimir ou salvar como PDF.');\n      sheet.focus();","      event.preventDefault();invalidate();\n      if (showPreview(true)) sheet.focus();"],
  ["    form.append(...fields,controls,message,sheet);","    const editor = el('div','','ts-document-editor');\n    editor.append(...fields,controls,message);\n    form.classList.add('ts-document-workspace');\n    form.append(editor,emptyPreview,sheet);"],
  ["    return invalidate;","    return queuePreview;"]
 ];
 let next=js.replace(MODEL_MARKUP,()=>MODEL_MARKUP+MODEL_CONTROL).replace(anchor,'invalidate();target.append(appearance,form);');
 // Scope the substitutions to printable(), since the legacy runtime includes other tools.
 const start=next.indexOf('  function printable('),end=next.indexOf('\n  function resume(',start);
 if(start<0||end<0)throw Error('Printable renderer missing '+slug);
 let block=next.slice(start,end);
 for(const [before,after] of patches){if(block.split(before).length!==2)throw Error('Unexpected preview anchor '+slug+': '+before);block=block.replace(before,()=>after);}
 if(COMMERCIAL_TOOLS.has(slug)){
  const inject=[
   ["    const appearance = el('section','','ts-document-style');","    const commercialExportCss="+JSON.stringify(COMMERCIAL_EXPORT_CSS)+";\n    const commercialFilename="+JSON.stringify(slug)+";\n"+COMMERCIAL_CONTROL+"\n    const appearance = el('section','','ts-document-style');"],
   ["      sheet.hidden = print.hidden = true;","      sheet.hidden = print.hidden = exportHtml.hidden = true;"],
   ["      emptyPreview.hidden=true;","      attachCommercialIdentity();\n      exportHtml.hidden=false;\n      emptyPreview.hidden=true;"],
   ["    editor.append(...fields,controls,message);","    editor.append(profile,...fields,referenceField.wrapper,issuerId.wrapper,controls,message);\n    controls.append(exportHtml);"]
  ];
  for(const [before,after] of inject){if(block.split(before).length!==2)throw Error('Commercial document anchor '+slug+': '+before);block=block.replace(before,()=>after);}
 }
 return next.slice(0,start)+block+next.slice(end);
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

.ts-commercial-identity{border-bottom:1px solid var(--doc-rule);padding-bottom:8px;margin-bottom:12px;color:var(--doc-accent);font-size:.85em}.ts-commercial-identity p{margin:3px 0}
.ts-commercial-profile{display:grid;gap:8px;padding:14px;border:1px solid #c7dfce;border-radius:12px;background:#f0f7f2;min-width:0}.ts-commercial-profile strong{color:#16513b}.ts-commercial-profile p{font-size:.82rem;margin:0;overflow-wrap:anywhere}.ts-commercial-profile .button{min-height:44px}.ts-commercial-profile-status{font-weight:700}
/* Keep the editable fields and the actual printable document together. */
.studio-layout:has(.ts-document-workspace){grid-template-columns:minmax(0,1fr)}
.studio-layout:has(.ts-document-workspace) .studio-aside{grid-template-columns:repeat(2,minmax(0,1fr))}
.studio-editor .ts-document-workspace{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:clamp(16px,3vw,32px);align-items:start}
.ts-document-editor{display:grid;gap:14px;min-width:0;grid-column:1;grid-row:1}
.ts-document-workspace>.print-sheet,.ts-document-empty{grid-column:2;grid-row:1;min-width:0}
.ts-document-empty{min-height:330px;display:grid;align-content:center;justify-items:center;gap:12px;text-align:center;background:linear-gradient(150deg,#fff,#edf5ef);border:1px dashed #a8c6b6;border-radius:16px;padding:24px;color:#315b46}
.ts-document-empty[hidden]{display:none!important}.ts-document-kicker{font-size:.72rem;font-weight:800;letter-spacing:.12em}.ts-document-empty h3,.ts-document-empty p{margin:0}.ts-document-empty p,.ts-document-empty small{max-width:31ch}
.ts-document-workspace>.print-sheet:not([hidden]){min-height:330px;box-shadow:0 12px 36px #173c2520;border-radius:8px;padding:clamp(16px,3vw,30px)}
@media(max-width:760px){.studio-editor .ts-document-workspace,.studio-layout:has(.ts-document-workspace) .studio-aside{grid-template-columns:minmax(0,1fr)}.ts-document-workspace>.print-sheet,.ts-document-empty{grid-column:1;grid-row:2}.ts-document-empty{min-height:220px}}
@media print{.studio-editor .ts-document-workspace{display:block!important}.ts-document-editor,.ts-document-empty{display:none!important}.ts-document-workspace>.print-sheet:not([hidden]){min-height:0;box-shadow:none;padding:10pt 0 0}}
`;
