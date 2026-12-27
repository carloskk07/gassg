// Authenticated customer workspace. Only server-confirmed page/offer/receipt
// states are rendered as available. Local project imports remain private
// until explicit submission. No token, Pix or document in browser storage.
import {publicationTitle} from '/ferramentas/publica-document-v1.js';
import {showPublicaPreview,receivePublicaProject,preparePublicaCopy,PUBLICA_IMPORT_BYTES} from '/ferramentas/publica-preview-v1.js';
const plans=Object.freeze({studio_publica_30:[30,290],studio_publica_90:[90,690],studio_publica_365:[365,2490]});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const slugOk=x=>typeof x==='string'&&x.length>=4&&x.length<=48&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x);
const addr=x=>'https://tamao.com.br/publica/'+x+'/';
const money=x=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(x/100);
const date=x=>{const n=Date.parse(x);return Number.isFinite(n)?new Date(n).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'medium',timeStyle:'short'}):'—';};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,action,primary=false)=>{const b=el('button',text,primary?'tp-primary':'tp-secondary');b.type='button';b.addEventListener('click',action);return b;};
const validPage=p=>uuid(p?.id)&&slugOk(p.slug)&&Number.isSafeInteger(p.revision)&&p.revision>0&&['active','withdrawn','blocked'].includes(p.status);
const pageStatus=p=>p.status==='blocked'?'Bloqueada':p.status==='withdrawn'?'Retirada':p.live===true?'No ar':p.pendingRevision?'Em análise':p.approvedRevision?'Aprovada · sem hospedagem':'Rascunho';
const paymentStates={disabled:'Novas cobranças indisponíveis.',review:'Cobrança em conferência. Consulte novamente, sem gerar outro pedido.',recover:'Pix em recuperação. Consulte novamente em instantes.',not_issued:'Pedido ainda sem emissão. Atualize o histórico para continuar.',expired:'O código expirou. Não use o Pix anterior.',not_payable:'Nenhum Pix pendente foi localizado.',payment_confirmed:'Pagamento confirmado. Aguardando liberação da hospedagem.',delivered:'Hospedagem liberada. Confira a vigência e o endereço.',held:'Pagamento ou benefício em conferência.',reversed:'Pagamento revertido.'};
let qrPromise;
function qrLibrary(){
 if(typeof globalThis.qrcode==='function')return Promise.resolve(globalThis.qrcode);
 if(!qrPromise)qrPromise=new Promise((resolve,reject)=>{
  const s=el('script');s.src='/js/qr-generator.js';s.async=true;s.onload=()=>typeof globalThis.qrcode==='function'?resolve(globalThis.qrcode):reject(Error('QR'));s.onerror=()=>{s.remove();reject(Error('QR'));};document.head.append(s);
 }).catch(e=>{qrPromise=null;throw e;});
 return qrPromise;
}
// Integer modules, including a four-module quiet zone. This symbol encodes
// only the public URL. It never reuses checkout state or a payment canvas.
function renderPageQr(library,url){
 const qr=library(0,'M');qr.addData(url);qr.make();
 const n=qr.getModuleCount(),size=Math.ceil(1024/(n+8));
 const canvas=el('canvas');canvas.width=canvas.height=(n+8)*size;
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label','QR Code para abrir '+url);
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#000';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*size,(y+4)*size,size,size);
 return canvas;
}
function validOffer(o){
 const p=plans[o?.productKey];return p&&uuid(o.id)&&o.currency==='BRL'&&o.durationDays===p[0]&&o.grossCents===p[1]&&typeof o.terms==='string'&&o.terms.trim()&&o.terms.length<=40000&&/^[a-f0-9]{64}$/.test(o.approvalSha256)&&typeof o.policyVersion==='string'&&typeof o.termsVersion==='string';
}
export function mountPublicaWorkspace(root,{currentAccount,invoke,available=()=>true,confirmAction=message=>confirm(message),requestId=()=>crypto.randomUUID()}){
 let disposed=false,busy=false,ready=false,initial=currentAccount(),pages=[],selected=null,detail=null,orders=[],offers=[],project=null,draft=null,attempt=null,pix=null,timer=null,epoch=0,localFileLease=0;
 const handoff=new AbortController();let transferChecked=false;
 const scope=()=>{const a=currentAccount();return !disposed&&root.isConnected&&available()&&a?.verified===true&&initial?.id===a.id&&initial?.sessionKey===a.sessionKey;};
 const call=async body=>{const lease=epoch;if(!scope())throw Error('AUTH');const r=await invoke(body,{sessionGuard:()=>scope()&&lease===epoch});if(!scope()||lease!==epoch)throw Error('STALE');if(!r||r.error)throw Error(r?.error||'UNAVAILABLE');return r;};
 const main=el('section',undefined,'tp-workspace');
 const header=el('div',undefined,'tp-head'),heading=el('div');heading.append(el('h2','Minhas páginas'),el('p','Gerencie seu endereço, validade e conteúdo em um só lugar.'));header.append(heading);
 const notice=el('p','Consultando suas páginas…','tp-notice');notice.setAttribute('role','status');
 const list=el('div',undefined,'tp-pages'),workspace=el('div',undefined,'tp-editor'),history=el('div',undefined,'tp-history'),checkout=el('div',undefined,'tp-checkout');
 const local=el('div',undefined,'tp-local'),file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Escolher arquivo de projeto do TAMÃO Studio');
 const slug=el('input');slug.placeholder='minha-pagina';slug.setAttribute('aria-label','Endereço da nova página');slug.maxLength=48;slug.autocomplete='off';
 const projectName=el('p','Nenhum projeto selecionado.','tp-muted'),preview=btn('Conferir prévia',()=>run(async()=>{if(project)await showPublicaPreview(root,project,{stillCurrent:scope,offerHosting:false});})),submit=btn('Enviar para análise',()=>run(submitProject),true);
 const consent=el('input');consent.type='checkbox';consent.id='tp-consent-'+requestId();const consentLabel=el('label','Autorizo publicar o conteúdo e os contatos deste arquivo após análise e contratação.');consentLabel.htmlFor=consent.id;
 const consentRow=el('div',undefined,'tp-consent');consentRow.append(consent,consentLabel);
 const slugLabel=el('label','Endereço personalizado');slugLabel.append(slug,el('small','tamao.com.br/publica/…'));
 local.append(el('h3','Importar arquivo do Studio'),el('p','Escolha o projeto completo em JSON e reserve o endereço. A análise é gratuita. Depois da aprovação, escolha o prazo e pague por Pix.'),
  el('p','30 dias por R$ 2,90 · 90 dias por R$ 6,90 · 365 dias por R$ 24,90. Sem renovação automática.','tp-muted'),
  file,projectName,slugLabel,consentRow,preview,submit);
 header.append(btn('Atualizar',()=>run(refresh)));
 main.append(header,notice,list,workspace,local,history,checkout);root.replaceChildren(main);
 function clearPix(){pix=null;clearTimeout(timer);timer=null;checkout.replaceChildren();}
 function clearProject(){project=null;draft=null;attempt=null;file.value='';slug.value='';consent.checked=false;projectName.textContent='Nenhum projeto selecionado.';localFileLease++;}
 function say(s){notice.textContent=s;}
 function renderLocal(){const p=detail?.page;for(const node of [list,workspace,local,history,checkout])node.hidden=!ready;slugLabel.hidden=!!selected||!!draft?.created;slug.disabled=!!draft;file.disabled=busy||p?.status==='blocked';preview.disabled=busy||!project;submit.disabled=busy||!project||!consent.checked||p?.status==='blocked';}
 const errorMessage=e=>({PENDING_ORDER:'Existe um pedido pendente. Consulte o histórico antes de iniciar outro.',REVISION_CONFLICT:'A página mudou. Atualize os dados e confira antes de reenviar.',OFFER_UNAVAILABLE:'Esta oferta não está mais disponível. Atualize a página.',PAGE_LIMIT:'Você atingiu o limite de páginas.'}[e?.message]||'Não foi possível concluir. Confira o estado da página ou do pedido e tente novamente.');
 async function run(fn){
  if(busy||!scope())return;busy=true;renderLocal();main.setAttribute('aria-busy','true');
  try{await fn();}catch(e){if(scope())say(errorMessage(e));}finally{busy=false;if(scope()){main.removeAttribute('aria-busy');renderLocal();}}
 }
 function shouldDiscard(){return !project||confirmAction('Descartar o arquivo selecionado? O original permanece no aparelho.');}
 async function select(id){
  if(!shouldDiscard())return;
  epoch++;clearProject();clearPix();selected=id;detail=null;offers=[];orders=[];render();
  if(id)await loadSelected();else say('Selecione um arquivo para criar sua página.');
 }
 async function loadOrders(){
  const result=await call({action:'orders',pageId:selected});if(!Array.isArray(result.orders))throw Error('UNAVAILABLE');orders=result.orders.filter(o=>uuid(o.orderId)&&plans[o.productKey]&&o.grossCents===plans[o.productKey][1]&&o.durationDays===plans[o.productKey][0]);
 }
 async function loadSelected(){
  const info=await call({action:'detail',pageId:selected});
  if(!validPage(info.page)||info.page.id!==selected)throw Error('UNAVAILABLE');detail=info;
  await loadOrders();
  offers=[];
  if(info.page.status==='active'&&info.page.approvedRevision){try{const a=await call({action:'catalog'});if(Array.isArray(a.offers))offers=a.offers.filter(validOffer);}catch{/* sales remain hidden */}}
  render();
 }
 async function refresh(){
  clearPix();ready=false;renderLocal();const result=await call({action:'mine'});
  if(!Array.isArray(result.pages)||result.pages.length>20||!result.pages.every(validPage))throw Error('UNAVAILABLE');pages=result.pages;ready=true;
  if(selected&&pages.some(p=>p.id===selected))await loadSelected();else {selected=null;detail=null;render();}
  say('Páginas atualizadas.');
  if(!transferChecked&&!project&&!selected&&scope()){
   transferChecked=true;
   const waiting=receivePublicaProject({stillCurrent:scope,signal:handoff.signal});
   if(waiting){
    say('Recebendo uma cópia do editor neste aparelho…');
    const copy=await waiting;
    if(!scope()||selected||project)return;
    if(!copy){say('Não foi possível trazer o projeto. Volte à prévia, baixe o projeto completo e importe o arquivo aqui.');return;}
    setLocalProject(copy);
    say('Projeto recebido do editor. Confira a prévia, escolha o endereço e autorize o envio. Nada foi publicado ou cobrado.');
   }
  }
 }
 function setLocalProject(p){
  project=p;attempt=null;consent.checked=false;projectName.textContent=publicationTitle(p);
 }
 file.addEventListener('change',()=>run(async()=>{
  const chosen=file.files?.[0],lease=++localFileLease;if(!chosen)return;
  const current=()=>scope()&&lease===localFileLease;
  consent.checked=false;
  if(chosen.size>PUBLICA_IMPORT_BYTES||chosen.size===0){say('Escolha um projeto JSON do Studio com até 20 MiB.');return;}
  say('Conferindo o arquivo e as fotos neste aparelho…');
  try{
   const copy=await preparePublicaCopy(JSON.parse(await chosen.text()),current);
   if(!copy||!current())return;
   setLocalProject(copy.project);
   say('Arquivo carregado no aparelho. '+(copy.changed?copy.message+' ':'')+'Confira a prévia antes de enviar.');
  }catch{
   if(current())say('Não foi possível preparar esse arquivo. Confira se é um projeto do Studio com até 12 itens e fotos JPEG válidas.'+(project?' O projeto anterior continua selecionado.':''));
  }
 }));
 consent.addEventListener('change',renderLocal);
 async function submitProject(){
  if(!project||!consent.checked)return;
  if(!selected){
   if(!draft){if(!slugOk(slug.value.trim())){say('Escolha um endereço com 4 a 48 letras minúsculas, números e hífens.');return;}draft={id:requestId(),slug:slug.value.trim(),created:false};}
   const r=await call({action:'create',pageId:draft.id,slug:draft.slug});
   if(!validPage(r)||r.id!==draft.id)throw Error('UNAVAILABLE');
   draft.created=true;selected=r.id;detail={page:r};renderLocal();
  }
  const revision=detail?.page?.revision;if(!Number.isSafeInteger(revision))throw Error('UNAVAILABLE');
  if(!attempt)attempt={id:requestId(),revision};
  const r=await call({action:'submit',pageId:selected,requestId:attempt.id,expectedRevision:attempt.revision,document:project,confirmPublic:true});
  if(!validPage(r)||r.id!==selected)throw Error('UNAVAILABLE');
  clearProject();await refresh();say('Conteúdo enviado para análise. Nenhum pagamento foi solicitado.');
 }
 let sharingTimer;
 function sharing(p){
  const expiry=Date.parse(p.paidUntil);
  if(p.live!==true||p.status!=='active'||!Number.isSafeInteger(p.approvedRevision)||p.approvedRevision<1||!(expiry>Date.now()))return;
  const url=addr(p.slug),box=el('section',undefined,'tp-share');
  box.setAttribute('aria-label','Divulgar a página publicada');
  const active=()=>scope()&&selected===p.id&&box.isConnected&&detail?.page===p&&p.live===true&&p.status==='active'&&Date.now()<expiry;
  const feedback=el('small','');feedback.setAttribute('role','status');
  const manual=el('input');manual.readOnly=true;manual.hidden=true;manual.value=url;manual.setAttribute('aria-label','Endereço da página publicada');
  const copyManually=()=>{
   if(!active())return;
   manual.hidden=false;manual.focus();manual.select();feedback.textContent='Copie o endereço selecionado.';
  };
  const open=el('a','Abrir página publicada');open.href=url;open.target='_blank';open.rel='noopener noreferrer';
  const copy=btn('Copiar endereço',async()=>{
   if(!active())return;
   try{
    await navigator.clipboard.writeText(url);
    if(active()){manual.hidden=true;feedback.textContent='Endereço copiado.';}
   }catch{copyManually();}
  });
  box.append(open,copy);
  if(typeof navigator.share==='function')box.append(btn('Compartilhar link',async()=>{
   if(!active())return;
   try{await navigator.share({url});}catch(e){if(e?.name!=='AbortError')copyManually();}
  },true));
  const panel=el('details',undefined,'tp-page-qr');
  const label=el('summary','QR Code da página');
  const region=el('div');region.setAttribute('aria-live','polite');panel.append(label,region);
  const revoke=()=>{
   clearTimeout(sharingTimer);
   box.replaceChildren(el('small','Atualize a página para conferir a validade antes de divulgar.'));
  };
  const checkExpiry=()=>{
   if(!scope()||!box.isConnected||selected!==p.id)return;
   const left=expiry-Date.now();
   if(left<=0){revoke();return;}
   sharingTimer=setTimeout(checkExpiry,Math.min(2147483647,left));
  };
  box.addEventListener('click',event=>{
   if(!active()){event.preventDefault();event.stopImmediatePropagation();revoke();}
  },true);
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||!active()||region.querySelector('canvas'))return;
   region.textContent='Preparando QR Code…';
   try{
    const library=await qrLibrary();
    if(!active()||!panel.open)return;
    const canvas=renderPageQr(library,url);
    const download=el('a','Baixar QR Code em PNG');
    download.href=canvas.toDataURL('image/png');download.download='tamao-'+p.slug+'-qr.png';
    const caption=el('div');
    caption.append(el('strong','Para divulgar ou imprimir'),el('p','O código abre a página publicada. Ele continua o mesmo ao renovar o endereço. Teste com a câmera do celular antes de imprimir.'),download);
    region.replaceChildren(canvas,caption);
   }catch{if(active())region.textContent='Não foi possível gerar o QR Code. Copie o endereço ou feche e abra esta seção para tentar novamente.';}
  });
  box.append(manual,feedback,panel);workspace.append(box);checkExpiry();
 }
 function render(){
  clearTimeout(sharingTimer);
  list.replaceChildren();const newPage=btn('Nova página',()=>run(()=>select(null)),true);list.append(newPage);
  if(!pages.length)list.append(el('p','Você ainda não possui páginas hospedadas.','tp-muted'));
  for(const p of pages){const b=btn((p.title||p.slug)+' · '+pageStatus(p),()=>run(()=>select(p.id)));b.setAttribute('aria-pressed',String(selected===p.id));list.append(b);}
  workspace.replaceChildren();history.replaceChildren();renderLocal();
  if(!detail)return;
  const p=detail.page,stats=el('div',undefined,'tp-stats');
  const status=el('div');status.append(el('small','Situação'),el('strong',pageStatus(p)));
  const expiry=el('div');expiry.append(el('small','Validade contratada'),el('strong',p.paidUntil?date(p.paidUntil):'Sem vigência ativa'));
  const views=el('div');views.append(el('small','Carregamentos em 30 dias'),el('strong',String(Number.isSafeInteger(p.views30)?p.views30:0)));
  stats.append(status,expiry,views);workspace.append(el('h3',p.title||p.slug),stats);
  const address=el('p',addr(p.slug),'tp-address');workspace.append(address);
  sharing(p);
  for(const [name,doc] of [['Prévia da versão aprovada',detail.approved],['Prévia da versão em análise',detail.pending]])if(doc)workspace.append(btn(name,()=>run(()=>showPublicaPreview(root,doc,{stillCurrent:scope,offerHosting:false}))));
  if(p.status!=='blocked')workspace.append(btn(p.status==='withdrawn'?'Retomar publicação':'Retirar publicação',()=>run(async()=>{
   const action=p.status==='withdrawn'?'resume':'withdraw';if(!confirmAction(action==='withdraw'?'Retirar esta página do ar? O prazo contratado não é pausado.':'Retomar a página se houver prazo e versão aprovados?'))return;
   await call({action,pageId:p.id,requestId:requestId(),expectedRevision:p.revision});await refresh();
  })));
  const pending=orders.some(o=>!o.expiresAt&&o.expiredUnissued!==true&&o.receiptState!=='revoked');
  if(pending)workspace.append(el('p','Há um pedido em andamento. Consulte o histórico para continuar.','tp-muted'));
  if(!pending&&p.status==='active'&&p.approvedRevision&&!offers.length)workspace.append(el('p','Novas contratações indisponíveis no momento. Atualize em alguns minutos.','tp-muted'));
  if(p.pendingRevision&&!p.approvedRevision)workspace.append(el('p','Aguarde a revisão da página. Quando ela for aprovada, volte aqui e clique em Atualizar para escolher o plano.','tp-muted'));
  if(!pending&&offers.length&&p.status==='active'){
   const shop=el('div',undefined,'tp-plans');shop.append(el('h3',p.live?'Renovar hospedagem':'Escolher hospedagem'),el('p','Pagamento avulso. A renovação preserva os dias ainda contratados.'));
   for(const o of offers){const card=el('div',undefined,'tp-plan');card.append(el('strong',o.durationDays+' dias'),el('span',money(o.grossCents)),btn('Conferir condições',()=>showTerms(o),true));shop.append(card);}
   workspace.append(shop);
  }
  history.append(el('h3','Pedidos e pagamentos'));
  if(!orders.length)history.append(el('p','Nenhum pedido nesta página.','tp-muted'));
  for(const o of orders){
   const row=el('div',undefined,'tp-order');
   const canRequest=o.canRequest===true&&o.expiredUnissued!==true&&o.receiptState==='absent'&&p.status==='active'&&offers.some(f=>f.productKey===o.productKey);
   const label=o.receiptState==='revoked'?'Revertido':o.receiptState==='held'?'Em conferência':
    o.expiredUnissued===true?'Prazo encerrado sem emissão':o.expiresAt?'Vigência até '+date(o.expiresAt):
    o.receiptState==='confirmed'?'Confirmado · entrega em análise':canRequest?'Emissão não concluída':'Aguardando confirmação';
   row.append(el('div',o.durationDays+' dias · '+money(o.grossCents)+' · '+label));
   const receipt=el('details',undefined,'tp-contract'),summary=el('summary','Condições do pedido');
   receipt.append(summary);
   receipt.addEventListener('toggle',async()=>{
    if(!receipt.open||receipt.childElementCount>1||!scope())return;
    const content=el('div','Consultando o pedido…');receipt.append(content);
    try{
     const r=await call({action:'contract',pageId:p.id,orderId:o.orderId});
     if(r.pageId!==p.id||r.orderId!==o.orderId||r.slug!==p.slug||r.productKey!==o.productKey||
       r.durationDays!==o.durationDays||r.grossCents!==o.grossCents||!Number.isFinite(Date.parse(r.createdAt))||
       typeof r.terms!=='string'||!r.terms.trim()||r.terms.length>40000)throw Error('CONTRACT');
     const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r.terms));
     if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==r.approvalSha256)throw Error('CONTRACT');
     if(!scope()||!content.isConnected||selected!==p.id)return;
     const text=['Pedido '+r.orderId,'Registro em '+date(r.createdAt)+' (Brasília)',addr(r.slug),'',r.terms].join('\n');
     content.replaceChildren(el('pre',text,'tp-terms'),btn('Baixar condições',()=>{
      if(!scope()||selected!==p.id||!content.isConnected)return;
      const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
      const a=el('a');a.download='tamao-publica-'+r.orderId+'.txt';a.href=url;content.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
     }));
    }catch{content.remove();receipt.open=false;if(scope()&&receipt.isConnected)say('Não foi possível conferir as condições. Abra o pedido novamente.');}
   });
   row.append(receipt);
   if(o.expiredUnissued!==true)row.append(btn('Consultar pedido',()=>run(()=>payment(o,'recover'))));
   if(canRequest)row.append(btn('Gerar Pix',()=>run(async()=>{if(confirmAction('Gerar Pix de '+money(o.grossCents)+' para esta página?'))await payment(o,'request');}),true));
   history.append(row);
  }
 }
 function showTerms(o){
  if(busy||!ready||!scope()||!orders||!detail)return;
  clearPix();const note=el('p',addr(detail.page.slug)+' · '+o.durationDays+' dias por '+money(o.grossCents)+' · pagamento único','tp-address');const terms=el('pre',o.terms,'tp-terms');
  const check=el('input');check.type='checkbox';const l=el('label','Li e aceito estas condições.');l.prepend(check);
  let request=requestId();const pay=btn('Criar pedido e gerar Pix',()=>run(async()=>{
   if(!check.checked||!scope()||!confirmAction('Confirmar compra de '+money(o.grossCents)+'?'))return;
   const p=detail.page;const r=await call({action:'intent',pageId:p.id,productKey:o.productKey,offerId:o.id,policyVersion:o.policyVersion,termsVersion:o.termsVersion,requestId:request,termsAccepted:true,grossCents:o.grossCents,durationDays:o.durationDays,approvalSha256:o.approvalSha256});
   if(r.state!=='intent_created'||!uuid(r.orderId)||r.pageId!==p.id)throw Error('OFFER_UNAVAILABLE');
   const order={orderId:r.orderId,productKey:o.productKey,grossCents:o.grossCents,durationDays:o.durationDays};
   await payment(order,'request');
  }),true);
  pay.disabled=true;check.addEventListener('change',()=>{pay.disabled=!check.checked;});checkout.append(el('h3','Condições da hospedagem'),note,terms,l,pay);checkout.scrollIntoView({block:'nearest'});
 }
 async function payment(o,action){
  clearPix();const id=selected,lease=epoch,valid=()=>scope()&&id===selected&&lease===epoch;
  const issuing=action==='request';
  const check=btn('Consultar pagamento',()=>run(()=>payment(o,'recover')),true);
  check.disabled=true;
  const info=el('p',issuing?'Preparando Pix…':'Consultando pagamento…');
  info.setAttribute('role','status');
  checkout.append(el('h3','Pagamento · '+money(o.grossCents)),info,check);
  checkout.scrollIntoView({block:'nearest'});
  // An interrupted POST can be ambiguous. Automatic follow-up is GET-only
  // through the server, using exactly the same page and order.
  const consult=()=>call({action:'recover',pageId:id,orderId:o.orderId});
  try{
   let result;
   if(issuing){
    try{result=await call({action:'request',pageId:id,orderId:o.orderId});}
    catch{if(!valid())return;result={state:'recover'};}
    if(!valid())return;
    if(result.state==='recover'){
     info.textContent='Consultando o Pix deste pedido…';
     action='recover';result=await consult();
    }
   }else result=await consult();
   if(!valid())return;
   if(result.state==='delivered'){await refresh();say(paymentStates.delivered);return;}
   if(issuing){
    try{await loadOrders();if(!valid())return;render();}
    catch{if(!valid())return;say('Atualize a página para conferir o histórico do pedido.');}
   }
   info.textContent=paymentStates[result.state]||'Consulte novamente para verificar a cobrança.';
   if(action==='recover'&&result.state==='payable'){
    const code=result.pix,expires=Date.parse(code?.expiresAt);
    if(code?.grossCents!==o.grossCents||typeof code.copyPaste!=='string'||code.copyPaste.length>1024||!/^000201[ -~]+6304[0-9A-F]{4}$/.test(code.copyPaste)||!Number.isFinite(expires)||expires<=Date.now()){info.textContent='Pix inválido ou expirado. Consulte novamente.';return;}
    info.textContent='Aguardando pagamento Pix.';
    pix=code;const canvas=el('canvas');canvas.hidden=true;canvas.setAttribute('aria-label','QR Code Pix');canvas.setAttribute('role','img');
    const text=el('textarea');text.readOnly=true;text.rows=3;text.value=code.copyPaste;text.setAttribute('aria-label','Pix copia e cola');
    const copy=btn('Copiar Pix',()=>run(async()=>{if(pix!==code||!valid()||Date.now()>=expires)return;try{await navigator.clipboard.writeText(code.copyPaste);say('Pix copiado. Confira valor e recebedor no banco.');}catch{text.focus();text.select();say('Copie manualmente o código selecionado.');}}));
    copy.disabled=true;const panel=el('div',undefined,'tp-pix');panel.append(el('strong',money(o.grossCents)),canvas,text,copy,el('small','Válido até '+date(code.expiresAt)+'. Confira o valor e o recebedor antes de pagar.'));checkout.append(panel);
    timer=setTimeout(()=>{if(valid()&&pix===code){pix=null;panel.remove();say('O código Pix expirou. Consulte a cobrança.');}},Math.min(2147483647,expires-Date.now()));
    try{const library=await qrLibrary();if(valid()&&pix===code){const qr=library(0,'M');qr.addData(code.copyPaste);qr.make();const n=qr.getModuleCount(),size=5;canvas.width=canvas.height=(n+8)*size;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*size,(y+4)*size,size,size);canvas.hidden=false;}}
    catch{canvas.remove();info.textContent='Use o Pix copia e cola. Não foi possível desenhar o QR Code.';}
    finally{if(valid()&&pix===code)copy.disabled=false;}
   }
   checkout.scrollIntoView({block:'nearest'});
  }catch{
   if(valid())info.textContent='Consulta indisponível. Use “Consultar pagamento” para conferir este mesmo pedido.';
  }finally{
   if(valid()&&check.isConnected)check.disabled=false;
  }
 }
 function dispose(){
  disposed=true;epoch++;handoff.abort();clearTimeout(sharingTimer);clearPix();clearProject();root.replaceChildren();
 }
 run(refresh);
 return {mounted:true,hasUnsaved:()=>scope()&&!!project,refresh:()=>{if(!scope())dispose();else if(!project)run(refresh);},dispose};
}
