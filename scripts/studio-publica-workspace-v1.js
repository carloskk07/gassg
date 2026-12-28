// Authenticated customer workspace. Only server-confirmed page/offer/receipt
// states are rendered as available. Local project imports remain private
// until explicit submission. No token, Pix or document in browser storage.
import {publicationTitle,publicationDocument} from '/ferramentas/publica-document-v1.js';
import {showPublicaPreview,receivePublicaProject,preparePublicaCopy,PUBLICA_IMPORT_BYTES} from '/ferramentas/publica-preview-v1.js';
const plans=Object.freeze({studio_publica_30:[30,290],studio_publica_90:[90,690],studio_publica_365:[365,2490]});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const reserved=new Set(['admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar','publica','pagamento','checkout']);
const slugOk=x=>!reserved.has(x)&&typeof x==='string'&&x.length>=4&&x.length<=48&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x);
const addr=x=>'https://tamao.com.br/publica/'+x+'/';
const money=x=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(x/100);
const date=x=>{const n=Date.parse(x);return Number.isFinite(n)?new Date(n).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'medium',timeStyle:'short'}):'—';};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,action,primary=false)=>{const b=el('button',text,primary?'tp-primary':'tp-secondary');b.type='button';b.addEventListener('click',action);return b;};
const validPage=p=>uuid(p?.id)&&slugOk(p.slug)&&Number.isSafeInteger(p.revision)&&p.revision>0&&['active','withdrawn','blocked'].includes(p.status);
const first=p=>p?.paymentFirst===true&&!p.approvedRevision&&!!p.pendingRevision;
const planVisible=p=>p?.status==='active'&&!p.refundPending&&(!!p.approvedRevision||first(p));
function exampleLink(doc){
 const content=doc?.content||doc;
 if(!content)return false;
 const demo=value=>/^https:\/\/(?:[a-z0-9-]+\.)*example\.(?:org|com|net)\.?(?:[:/?#]|$)/i.test(value||'');
 return demo(content.page?.contact)||(content.items||content.blocks||[]).some(item=>demo(item.link||item.url));
}
const closedUnpaid=o=>o?.cancelledUnpaid===true&&o.receiptState==='held'&&!o.refundState&&!o.expiresAt;
const outstanding=o=>!o.expiresAt&&o.expiredUnissued!==true&&o.receiptState!=='revoked'&&!closedUnpaid(o);
const resumable=o=>outstanding(o)&&!o.refundState&&o.anchored===true&&o.canRequest!==true&&['absent','pending'].includes(o.receiptState);
const refundLabels={queued:'Recusada · devolução integral em processamento',requested:'Estorno integral solicitado · aguardando confirmação',review:'Estorno em conferência · fale com o atendimento',confirmed:'Estorno integral confirmado'};
const correctionHints={
 text:['Texto ou identificação','Confira o título, a descrição e as informações apresentadas.'],
 link:['Destino do link','Substitua o endereço por um link público que comece com https:// e abra o destino anunciado.'],
 contact:['Contato','Corrija o link de atendimento e teste se ele leva ao contato certo.'],
 price:['Preço ou condição de venda','Confira o preço em reais e as condições descritas para este item.'],
 photo:['Foto ilegível ou incorreta','Troque a imagem por uma foto nítida que corresponda a este item.'],
 event:['Data, local ou horário','Confira a data, o local e os horários da programação.'],
 privacy:['Privacidade','Remova dados e imagens pessoais sem autorização.'],
 rights:['Direitos de uso','Use apenas imagens e textos próprios ou autorizados.'],
 policy:['Regras de publicação','Confira as condições de publicação. Em caso de dúvida, solicite uma revisão ao atendimento.']
};
const refundPending=o=>!!o.refundState&&o.refundState!=='confirmed';
const day=86400000;
function remaining(p){
 const left=Date.parse(p.paidUntil)-Date.now();
 if(p.status!=='active'||!p.live||!Number.isFinite(left))return '';
 if(left<=0)return 'Atualize para conferir a validade';
 if(left<day)return 'Vence em menos de 24 horas';
 return 'Vence em '+Math.ceil(left/day)+(left===day?' dia':' dias');
}
function estimate(p,o){
 if(first(p))return 'O prazo integral começa na aprovação.';
 const start=Math.max(Date.now(),Date.parse(p.paidUntil)||0);
 return 'Com confirmação agora, validade estimada até '+date(start+o.durationDays*day)+' (Brasília).';
}
const pageStatus=p=>p.status==='blocked'?'Bloqueada':p.status==='withdrawn'?'Retirada':p.needsCorrection===true?(p.live?'No ar · ajuste solicitado':'Ajuste solicitado'):p.live===true?'No ar':p.refundPending?'Aguardando estorno':first(p)&&!p.reviewPaid?(p.checkoutLocked?'Consultar Pix':'Escolher plano'):p.pendingRevision?'Em análise':p.approvedRevision?'Aprovada · sem hospedagem':'Rascunho';
const paymentStates={disabled:'Novas cobranças indisponíveis.',review:'Cobrança em conferência. Consulte novamente, sem gerar outro pedido.',recover:'Pix em recuperação. Consulte novamente em instantes.',not_issued:'Pedido ainda sem emissão. Atualize o histórico para continuar.',expired:'O Pix venceu. Aguarde a confirmação de cancelamento antes de escolher outro plano. Se já pagou, consulte o mesmo pedido.',not_payable:'Nenhum Pix pendente foi localizado.',payment_confirmed:'Pagamento confirmado. Aguardando liberação da hospedagem.',delivered:'Hospedagem liberada. Confira a vigência e o endereço.',held:'Pagamento ou benefício em conferência.',reversed:'Pagamento revertido.'};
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
 let disposed=false,busy=false,ready=false,initial=currentAccount(),pages=[],selected=null,detail=null,orders=[],offers=[],project=null,draft=null,attempt=null,pix=null,stopWatching=null,epoch=0,localFileLease=0;
 const handoff=new AbortController();let transferChecked=false,editor=null,needsRefresh=false,correctionTimer;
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
 const keep=el('input'),keepRow=el('label',undefined,'tp-keep');
 keep.type='checkbox';keep.autocomplete='off';keep.checked=false;
 keepRow.append(keep,el('span','Se esta versão precisar de ajustes, guardar uma cópia privada na minha conta por até 7 dias após a recusa. Opcional. Sem cópia em casos de privacidade, direitos de uso, regras de publicação ou denúncias em aberto.'));
 const slugLabel=el('label','Endereço personalizado'),example=el('small','tamao.com.br/publica/…');slugLabel.append(slug,example);
 const localTitle=el('h3'),guide=el('p'),target=el('p',undefined,'tp-address'),pricing=el('p','30 dias por R$ 2,90 · 90 dias por R$ 6,90 · 365 dias por R$ 24,90. Sem renovação automática.','tp-muted');
 const revise=btn('Editar cópia',()=>run(()=>openEditor(project,'Cópia local')));
 const remove=btn('Descartar cópia',()=>run(async()=>{
  if(!project||!confirmAction('Descartar esta cópia local? O conteúdo salvo na conta será mantido.'))return;
  clearProject();say('Cópia local descartada.');
 }));
 const fileLabel=el('label','Importar projeto do Studio (JSON)');fileLabel.append(file);
 local.append(localTitle,guide,pricing,target,fileLabel,projectName,slugLabel,revise,preview,remove,consentRow,keepRow,submit);
 header.append(btn('Atualizar',()=>run(refresh)));
 main.append(header,notice,list,workspace,local,history,checkout);root.replaceChildren(main);
 function clearPix(){stopWatching?.();stopWatching=null;pix=null;checkout.replaceChildren();}
 function clearProject(){project=null;draft=null;attempt=null;file.value='';slug.value='';keep.checked=consent.checked=false;projectName.textContent='Nenhum projeto selecionado.';localFileLease++;}
 function say(s){notice.textContent=s;}
 function renderLocal(){
  const p=detail?.page,existing=!!selected,locked=p?.status==='blocked'||p?.checkoutLocked===true;
  for(const node of [list,workspace,local,history,checkout])node.hidden=!ready;
  local.hidden=!ready||locked&&!project;
  localTitle.textContent=existing?'Atualizar esta página':'Criar uma página';
  target.textContent=p?addr(p.slug):'';target.hidden=!p;
  guide.textContent=locked?'Esta página não pode receber alterações agora. A cópia continua disponível para outro destino.':p?.approvedRevision?
   (p.pendingRevision?'O envio substitui a versão em análise. ':'')+'A atualização passa por análise gratuita e mantém o endereço, o QR Code e o prazo contratado.'+(p.live?' A versão atual continua no ar durante a vigência.':''):
   'Confira os textos, as fotos e os links. A primeira publicação exige Pix confirmado e aprovação. O prazo começa quando a página entra no ar.'+(!existing&&pages.length?' Para manter um endereço, selecione uma página na lista acima.':'');
  pricing.hidden=!!p?.approvedRevision;slugLabel.hidden=existing;slug.disabled=busy;
  file.disabled=busy||locked;consent.disabled=busy||needsRefresh||!project||existing&&!p||locked;
  keep.disabled=consent.disabled;keepRow.hidden=!project;
  preview.disabled=busy||!project;revise.disabled=busy||!project;remove.disabled=busy;
  revise.hidden=remove.hidden=!project;
  submit.disabled=consent.disabled||!consent.checked;
  submit.textContent=p?.approvedRevision?'Enviar atualização para análise':p?.refundPending?'Enviar correção':'Conferir e escolher plano';
  consentLabel.textContent=p?.approvedRevision?'Autorizo publicar esta versão no endereço acima após aprovação e com hospedagem vigente.':'Autorizo publicar o conteúdo e os contatos deste projeto após pagamento e aprovação.';
  example.textContent=slug.value.trim()?addr(slug.value.trim()):'tamao.com.br/publica/…';
 }
 slug.addEventListener('input',()=>{
  if(draft&&!draft.created&&draft.slug!==slug.value.trim())draft=null;
  keep.checked=consent.checked=false;attempt=null;renderLocal();
 });
 const errorMessage=e=>({CORRECTION_REQUIRED:'Esta versão já foi recusada. Faça o ajuste indicado antes de reenviar. Nenhum pedido foi criado.',NO_REVIEWER:'Não há outro moderador disponível para analisar a sua página. Nenhum Pix foi emitido.',INVALID_DOCUMENT:'Confira o projeto e substitua fotos ilegíveis antes de continuar.',PENDING_ORDER:'Existe um pedido pendente. Consulte o histórico antes de iniciar outro.',REVISION_CONFLICT:'A página mudou. Atualize os dados e confira antes de reenviar.',OFFER_UNAVAILABLE:'Esta oferta não está mais disponível. Atualize a página.',PAGE_LIMIT:'Você atingiu o limite de páginas.'}[e?.code||e?.message]||'Não foi possível concluir. Confira o estado da página ou do pedido e tente novamente.');
 async function run(fn){
  if(busy||editor||!scope())return;busy=true;renderLocal();main.setAttribute('aria-busy','true');
  try{await fn();}catch(e){if(scope())say(errorMessage(e));}finally{busy=false;if(scope()){main.removeAttribute('aria-busy');renderLocal();}}
 }
 async function select(id){
  if(selected===id&&project&&(!id||detail)&&!needsRefresh){local.scrollIntoView({block:'nearest'});return;}
  const destination=pages.find(p=>p.id===id);
  if(id&&(!destination||project&&(destination.status==='blocked'||destination.checkoutLocked))){say('Esta página ainda não pode receber a cópia.');return;}
  if(project&&!confirmAction('Manter a cópia local para '+(id?'atualizar '+addr(destination.slug):'criar uma nova página')+'? O envio ainda precisa da sua autorização.'))return;
  epoch++;clearPix();attempt=null;draft=null;slug.value='';keep.checked=consent.checked=false;needsRefresh=false;
  selected=id;detail=null;offers=[];orders=[];render();
  if(id)await loadSelected();
  say(project?'Cópia mantida. Confira o destino e autorize o envio quando estiver pronto.':id?'Página selecionada.':'Selecione um arquivo para criar sua página.');
  if(project)local.scrollIntoView({block:'start'});
 }
 async function loadOrders(){
  const result=await call({action:'orders',pageId:selected});if(!Array.isArray(result.orders))throw Error('UNAVAILABLE');orders=result.orders.filter(o=>uuid(o.orderId)&&plans[o.productKey]&&o.grossCents===plans[o.productKey][1]&&o.durationDays===plans[o.productKey][0]);
 }
 async function loadSelected(){
  const info=await call({action:'detail',pageId:selected});
  if(!validPage(info.page)||info.page.id!==selected||info.page.slug!==pages.find(p=>p.id===selected)?.slug)throw Error('UNAVAILABLE');
  await loadOrders();
  // During a refund transition, wait for both reads to agree before offering another Pix.
  detail={...info,page:{...info.page,refundPending:info.page.refundPending===true||orders.some(refundPending)}};
  offers=[];
  if(planVisible(detail.page)){try{const a=await call({action:'catalog'});if(Array.isArray(a.offers))offers=a.offers.filter(validOffer);}catch{/* sales remain hidden */}}
  render();
 }
 async function refresh(){
  const previous=detail?.page;clearPix();ready=false;needsRefresh=true;renderLocal();const result=await call({action:'mine'});
  if(!Array.isArray(result.pages)||result.pages.length>20||!result.pages.every(validPage))throw Error('UNAVAILABLE');pages=result.pages;ready=true;
  if(selected&&pages.some(p=>p.id===selected))await loadSelected();else {selected=null;detail=null;render();}
  const changed=project&&previous&&(previous.id!==selected||previous.revision!==detail?.page?.revision);
  if(changed||!selected&&project){attempt=null;keep.checked=consent.checked=false;}
  needsRefresh=false;
  say(changed?'A página mudou. A cópia local foi mantida. Confira a versão da conta e o destino antes de autorizar de novo.':'Páginas atualizadas.');
  if(!transferChecked&&!project&&!selected&&scope()){
   transferChecked=true;
   const waiting=receivePublicaProject({stillCurrent:scope,signal:handoff.signal});
   if(waiting){
    say('Recebendo uma cópia do editor neste aparelho…');
    const copy=await waiting;
    if(!scope()||selected||project)return;
    if(!copy){say('Não foi possível trazer o projeto. Volte à prévia, baixe o projeto completo e importe o arquivo aqui.');return;}
    setLocalProject(copy);
    say('Projeto recebido do editor. '+(pages.length?'Selecione uma página para atualizar ou crie um endereço. ':'Escolha o endereço. ')+'Nada foi publicado ou cobrado.');
   }
  }
 }
 function setLocalProject(p){
  project=p;attempt=null;keep.checked=consent.checked=false;projectName.textContent=publicationTitle(p);
 }
 async function openEditor(input,source,correction=null){
  if(!input||!ready||needsRefresh)return;
  if(project&&input!==project&&!confirmAction('Substituir a cópia local se confirmar as alterações?'))return;
  const lease=epoch,p=detail?.page;
  const current=()=>scope()&&epoch===lease&&detail?.page===p;
  const {editPublicaCopy}=await import('./studio-publica-workspace-v1.edit.js');
  if(!current()||correction&&(!(Date.parse(detail?.feedback?.until)>Date.now())||detail.feedback.copy!==input))return;
  editor=editPublicaCopy(main,input,{source,correction,address:p?addr(p.slug):'Projeto local',stillCurrent:current,confirmDiscard:confirmAction,
   onFinish:copy=>{
    editor=null;
    if(!copy||!current())return;
    file.value='';setLocalProject(copy.project);renderLocal();local.scrollIntoView({block:'start'});
    say((copy.changed?copy.message+' ':'')+'Cópia pronta. Confira a prévia e autorize o envio. Nenhuma alteração foi publicada.');
    run(()=>showPublicaPreview(root,copy.project,{stillCurrent:current,offerHosting:false}));
   }
  });
 }
 file.addEventListener('change',()=>run(async()=>{
  const chosen=file.files?.[0],lease=++localFileLease;if(!chosen)return;
  const current=()=>scope()&&lease===localFileLease;
  keep.checked=consent.checked=false;attempt=null;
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
 keep.addEventListener('change',()=>{attempt=null;});
 async function submitProject(){
  if(!project||!consent.checked||needsRefresh||selected&&!detail||detail?.page?.checkoutLocked||detail?.page?.status==='blocked')return;
  if(!selected){
   const name=slug.value.trim();
   if(!slugOk(name)){say('Escolha um endereço não reservado com 4 a 48 letras minúsculas, números e hífens.');consent.checked=false;return;}
   if(pages.some(p=>p.slug===name)){say('Este endereço já é seu. Selecione a página na lista para atualizá-la.');consent.checked=false;return;}
   if(!draft||draft.slug!==name)draft={id:requestId(),slug:name,created:false};
   let r;
   try{r=await call({action:'create',pageId:draft.id,slug:draft.slug});}
   catch(e){
    consent.checked=false;
    if(e?.message==='CONFLICT'||e?.status===409){draft=null;say('Endereço indisponível. Escolha outro para o mesmo projeto.');return;}
    if(e?.message==='PAGE_LIMIT')throw e;
    say('Confira se o endereço está disponível e tente novamente. A cópia foi mantida.');return;
   }
   if(!validPage(r)||r.id!==draft.id||r.slug!==draft.slug)throw Error('UNAVAILABLE');
   draft.created=true;selected=r.id;detail={page:r};renderLocal();
  }
  const revision=detail?.page?.revision;if(!Number.isSafeInteger(revision))throw Error('UNAVAILABLE');
  if(!attempt){
   if(detail.feedback?.copy&&JSON.stringify(publicationDocument(detail.feedback.copy))===JSON.stringify(project)){
    consent.checked=false;say(errorMessage(Error('CORRECTION_REQUIRED')));return;
   }
   const pending=detail.pending;
   if(pending&&JSON.stringify(publicationDocument(pending))===JSON.stringify(project)){
    consent.checked=false;say('Esta versão já está na conta. Consulte a situação da página.');return;
   }
   if(pending&&!confirmAction('Substituir a versão enviada para '+addr(detail.page.slug)+' pela cópia que você conferiu?'))return;
   attempt={id:requestId(),revision,keep:keep.checked};
  }
  let r;
  try{r=await call({action:'submit',pageId:selected,requestId:attempt.id,expectedRevision:attempt.revision,document:project,confirmPublic:true,keepForFix:attempt.keep});}
  catch(e){
   consent.checked=false;
   if(e?.message==='CORRECTION_REQUIRED'||e?.code==='CORRECTION_REQUIRED'){attempt=null;throw e;}
   if(e?.message==='REVISION_CONFLICT'||e?.status===409){needsRefresh=true;attempt=null;await refresh();say('A versão mudou. Confira o conteúdo atual antes de reenviar.');return;}
   throw e;
  }
  if(!validPage(r)||r.id!==selected)throw Error('UNAVAILABLE');
  clearProject();await refresh();
  if(first(detail?.page)&&detail.page.refundPending){say('Correção recebida. Aguarde a confirmação do estorno para escolher outro plano.');return;}
  say(first(detail?.page)?'Verificação técnica concluída. Escolha o plano e pague por Pix para iniciar a análise humana.':'Conteúdo enviado para análise. Nenhum pagamento foi solicitado.');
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
 function renderFeedback(p){
  const fb=detail.feedback;
  if(p.status==='blocked'||!p.needsCorrection||!fb||!Object.hasOwn(correctionHints,fb.reason))return;
  const [title,hint]=correctionHints[fb.reason],item=Number.isInteger(fb.item)&&fb.item>0&&fb.item<=12?fb.item:null;
  const summary=(item?'Item '+item+' · ':'')+title;
  const box=el('section',undefined,'tp-feedback'),actions=el('div',undefined,'tp-feedback-actions');
  box.setAttribute('aria-label','Ajuste solicitado');
  box.append(el('small',(p.approvedRevision?'Atualização recusada':'Primeira publicação recusada')+' · '+date(fb.reviewedAt)+' (Brasília)'),
   el('strong',summary),el('p',hint),
   el('p',p.approvedRevision?'A versão aprovada e o prazo contratado foram mantidos. A análise da correção é gratuita.':
    p.refundPending?'Você já pode corrigir e reenviar a página sem pagar. Um novo Pix só fica disponível após a confirmação do estorno.':
    'Confira a devolução em Pedidos e pagamentos. Reenvie a correção sem custo. Para iniciar uma nova análise, escolha o plano e confirme um novo pagamento.','tp-muted'),actions);
  workspace.append(box);
  const expires=Date.parse(fb.until);
  const current=()=>scope()&&selected===p.id&&detail?.page===p&&box.isConnected;
  const forget=()=>{
   clearTimeout(correctionTimer);
   if(detail?.feedback===fb)detail.feedback={...fb,copy:null,until:null};
   actions.replaceChildren(el('small',p.approvedRevision?'Sem cópia privada. Edite a versão aprovada ou importe o projeto corrigido abaixo.':'Sem cópia privada. Importe o projeto corrigido abaixo para manter o endereço.'));
  };
  if(!fb.copy||!(expires>Date.now())||['privacy','rights','policy'].includes(fb.reason)){forget();return;}
  const edit=btn('Corrigir esta versão',()=>run(async()=>{
   if(!current())return;
   if(Date.now()>=expires){forget();return;}
   // Another session may have removed this copy since the list was opened.
   const info=await call({action:'detail',pageId:p.id});
   if(!current())return;
   if(info.page?.id!==p.id||info.page?.revision!==p.revision||info.feedback?.revision!==fb.revision||
    !info.feedback?.copy||Date.parse(info.feedback.until)!==expires||Date.now()>=expires){
    forget();await refresh();say('A página ou a cópia mudou. Confira a versão atual na sua conta.');return;
   }
   await openEditor(fb.copy,'Cópia privada para correção',{item,reason:fb.reason,summary,hint});
  }),true);
  const discard=btn('Excluir cópia',()=>run(async()=>{
   if(!current()||!confirmAction('Excluir a cópia privada desta versão da conta? O motivo da recusa e o histórico de pagamentos serão mantidos.'))return;
   const r=await call({action:'discard-fix',pageId:p.id,expectedRevision:p.revision});
   if(!current()||r.removed!==true)throw Error('UNAVAILABLE');
   forget();await refresh();say('Cópia privada excluída da conta.'+(project?' Sua edição local foi mantida neste aparelho.':''));
  }));
  actions.append(el('small','Cópia privada até '+date(fb.until)+' (Brasília) ou até o próximo envio.'),edit,discard);
  const expire=()=>{
   if(!current())return;
   const left=expires-Date.now();
   if(left<=0)forget();else correctionTimer=setTimeout(expire,Math.min(left,2147483647));
  };
  expire();
 }
 function render(){
  clearTimeout(sharingTimer);clearTimeout(correctionTimer);
  list.replaceChildren();const newPage=btn('Nova página',()=>run(()=>select(null)),true);list.append(newPage);
  if(!pages.length)list.append(el('p','Você ainda não possui páginas hospedadas.','tp-muted'));
  for(const p of pages){const b=btn([p.title||p.slug,p.title&&p.title!==p.slug?'/'+p.slug:'',pageStatus(detail?.page?.id===p.id?detail.page:p),remaining(p)].filter(Boolean).join(' · '),()=>run(()=>select(p.id)));b.setAttribute('aria-pressed',String(selected===p.id));list.append(b);}
  workspace.replaceChildren();history.replaceChildren();renderLocal();
  if(!detail)return;
  const p=detail.page,stats=el('div',undefined,'tp-stats');
  const status=el('div');status.append(el('small','Situação'),el('strong',pageStatus(p)));
  const expiry=el('div');expiry.append(el('small','Validade contratada'),el('strong',p.paidUntil?date(p.paidUntil):'Sem vigência ativa'));
  const views=el('div');views.append(el('small','Carregamentos em 30 dias'),el('strong',String(Number.isSafeInteger(p.views30)?p.views30:0)));
  stats.append(status,expiry,views);workspace.append(el('h3',p.title||p.slug),stats);
  const address=el('p',addr(p.slug),'tp-address');workspace.append(address);
  renderFeedback(p);
  sharing(p);
  if(p.live&&remaining(p))workspace.append(el('p',remaining(p)+' · Renove quando quiser, sem perder os dias restantes.','tp-muted'));
  if(p.pendingRevision&&p.approvedRevision)workspace.append(el('p','Atualização em análise. A versão aprovada continua disponível durante a vigência.','tp-muted'));
  for(const [name,doc] of [['versão aprovada',detail.approved],[p.refundPending?'versão corrigida':first(p)&&!p.reviewPaid?'versão para pagamento':'versão em análise',detail.pending]])if(doc){
   const section=el('div',undefined,'tp-version');
   section.append(btn('Prévia da '+name,()=>run(()=>showPublicaPreview(root,doc,{stillCurrent:scope,offerHosting:false}))));
   if(p.status!=='blocked'&&!p.checkoutLocked)section.append(btn('Editar '+name,()=>run(()=>openEditor(doc,name)),true));
   workspace.append(section);
  }
  if(p.status!=='blocked'&&!p.checkoutLocked&&(!first(p)||p.status==='withdrawn'))workspace.append(btn(p.status==='withdrawn'?'Retomar publicação':'Retirar publicação',()=>run(async()=>{
   const action=p.status==='withdrawn'?'resume':'withdraw';if(!confirmAction(action==='withdraw'?'Retirar esta página do ar? O prazo contratado não é pausado.':'Retomar a página se houver prazo e versão aprovados?'))return;
   await call({action,pageId:p.id,requestId:requestId(),expectedRevision:p.revision});await refresh();
  })));
  const pending=orders.find(o=>o.refundState?refundPending(o):outstanding(o));
  if(p.refundPending){
   if(first(p))workspace.append(el('p','Sua correção está salva. Aguarde a confirmação do estorno para escolher um plano. Nenhuma nova cobrança foi gerada.','tp-stage'));
   workspace.append(btn('Consultar estorno',()=>run(refresh)));
  }else if(pending&&resumable(pending)&&p.status==='active'){
   const resume=el('section',undefined,'tp-resume');
   const caption=el('div');
   caption.append(el('strong',pending.durationDays+' dias · '+money(pending.grossCents)),el('p','Consulte o Pix deste pedido. Se já pagou, aguarde a confirmação e evite pagar de novo.'));
   resume.append(caption,btn('Retomar Pix',()=>run(()=>payment(pending,'recover')),true));
   workspace.append(resume);
  }else if(pending&&!p.reviewPaid)workspace.append(el('p','Há um pedido em andamento. Consulte o histórico para continuar.','tp-muted'));
  if(!pending&&closedUnpaid(orders[0])&&planVisible(p)&&offers.length&&!p.checkoutLocked)workspace.append(el('p','O Pix anterior foi cancelado sem pagamento. Confira sua página e escolha um plano para criar outro pedido.','tp-stage'));
  if(!pending&&planVisible(p)&&!offers.length)workspace.append(el('p','Novas contratações indisponíveis no momento. Atualize em alguns minutos.','tp-muted'));
  const example=!p.refundPending&&first(p)&&!p.checkoutLocked&&exampleLink(detail.pending);
  if(example){
   workspace.append(el('p','Há links de exemplo nesta página. Use “Editar versão para pagamento” para conferir o contato e os links dos itens. Substitua os exemplos e envie a nova versão antes de pagar.','tp-stage'));
  }else if(!p.refundPending&&first(p)&&(!pending||p.reviewPaid)){
   workspace.append(el('p',p.reviewPaid?'Pix confirmado. Sua página está em análise. A vigência integral começa na aprovação.':
    'O arquivo passou pela verificação técnica. O Pix confirmado libera a análise humana. Em caso de recusa inicial, o TAMÃO solicita a devolução integral à conta de origem.','tp-stage'));
  }else if(!first(p)&&p.pendingRevision&&!p.approvedRevision)workspace.append(el('p','Aguarde a revisão da página. Quando ela for aprovada, volte aqui e clique em Atualizar para escolher o plano.','tp-muted'));
  if(!example&&!pending&&offers.length&&planVisible(p)&&!p.checkoutLocked){
   const shop=el('div',undefined,'tp-plans');shop.append(el('h3',p.live?'Renovar hospedagem':'Escolher hospedagem'),el('p',first(p)?'Confira os dados e os links antes de pagar. O conteúdo ficará reservado até a decisão.':'Pagamento avulso. A renovação preserva os dias ainda contratados.'));
   for(const o of offers){
    const card=el('div',undefined,'tp-plan');
    card.append(el('strong',o.durationDays+' dias'),el('span',money(o.grossCents)),el('small',estimate(p,o)),btn('Conferir condições',()=>showTerms(o),true));shop.append(card);
   }
   workspace.append(shop);
  }
  history.append(el('h3','Pedidos e pagamentos'));
  if(!orders.length)history.append(el('p','Nenhum pedido nesta página.','tp-muted'));
  for(const o of orders){
   const row=el('div',undefined,'tp-order');
   const canRequest=!p.refundPending&&!closedUnpaid(o)&&!o.refundState&&o.canRequest===true&&o.expiredUnissued!==true&&o.receiptState==='absent'&&p.status==='active'&&offers.some(f=>f.productKey===o.productKey);
   const label=closedUnpaid(o)?'Pix cancelado sem pagamento':Object.hasOwn(refundLabels,o.refundState)?refundLabels[o.refundState]:o.receiptState==='revoked'?'Revertido':o.receiptState==='held'?'Em conferência':
    o.expiredUnissued===true?'Prazo encerrado sem emissão':o.expiresAt?'Vigência até '+date(o.expiresAt):
    o.receiptState==='confirmed'?(first(p)?'Pix confirmado · aguardando decisão':'Confirmado · entrega em análise'):canRequest?'Emissão não concluída':'Aguardando confirmação';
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
   if(o.refundState){
    row.append(el('small','Pedido '+o.orderId+'. A confirmação depende do Mercado Pago e do banco de origem.'));
    if(o.refundState!=='confirmed'){
     row.append(btn('Atualizar estorno',()=>run(refresh)));
     const help=el('a','Atendimento');help.href='/#contact';help.target='_blank';help.rel='noopener noreferrer';row.append(help);
    }
   }
   if(o.receiptState==='held'&&!o.refundState&&!closedUnpaid(o)){
    const help=el('a','Atendimento');help.href='/#contact';help.target='_blank';help.rel='noopener noreferrer';
    row.append(el('small','Pedido '+o.orderId+' · Aguarde a conferência. Se houver débito, guarde o comprovante.'),help);
   }
   if(!closedUnpaid(o)&&!o.refundState&&o.expiredUnissued!==true)row.append(btn('Consultar pedido',()=>run(()=>payment(o,'recover'))));
   if(canRequest)row.append(btn('Gerar Pix',()=>run(async()=>{if(confirmAction('Gerar Pix de '+money(o.grossCents)+' para esta página?'))await payment(o,'request');}),true));
   history.append(row);
  }
 }
 function showTerms(o){
  if(busy||!ready||!scope()||!orders||!detail||!planVisible(detail.page))return;
  clearPix();const current=detail.page;const note=el('p',addr(detail.page.slug)+' · '+o.durationDays+' dias por '+money(o.grossCents)+' · pagamento único','tp-address');const terms=el('pre',o.terms,'tp-terms');
  const check=el('input');check.type='checkbox';const l=el('label','Li e aceito estas condições.');l.prepend(check);
  let request=requestId();const pay=btn('Criar pedido e gerar Pix',()=>run(async()=>{
   if(!check.checked||!scope()||current!==detail?.page||!pay.isConnected||!confirmAction('Confirmar '+o.durationDays+' dias por '+money(o.grossCents)+' para '+addr(current.slug)+'?'+(first(current)?' A página só entra no ar depois da aprovação.':'')))return;
   const p=detail.page;const r=await call({action:'intent',...(o.termsVersion==='publica-20261228-v2'?{expectedRevision:p.revision}:{}),pageId:p.id,productKey:o.productKey,offerId:o.id,policyVersion:o.policyVersion,termsVersion:o.termsVersion,requestId:request,termsAccepted:true,grossCents:o.grossCents,durationDays:o.durationDays,approvalSha256:o.approvalSha256});
   if(r.state!=='intent_created'||!uuid(r.orderId)||r.pageId!==p.id)throw Error('OFFER_UNAVAILABLE');
   const order={orderId:r.orderId,productKey:o.productKey,grossCents:o.grossCents,durationDays:o.durationDays};
   await payment(order,'request');
  }),true);
  pay.disabled=true;check.addEventListener('change',()=>{pay.disabled=!check.checked;});checkout.append(el('h3','Condições da hospedagem'),note,el('p',estimate(current,o)),terms,l,pay);checkout.scrollIntoView({block:'nearest'});
 }
 async function showSettlement(o,state){
  await refresh();
  if(!scope())return;
  const current=orders.find(x=>x.orderId===o.orderId);
  if(closedUnpaid(current))say('Pix cancelado sem pagamento. Nenhuma nova cobrança foi criada.');
  else if(current?.refundState&&Object.hasOwn(refundLabels,current.refundState))say(refundLabels[current.refundState]);
  else say(state==='payment_confirmed'&&detail?.page?.reviewPaid?'Pix confirmado. A análise da sua página está em andamento.':paymentStates[state]);
 }
 // Only consult the same order. Stop on session/page changes, elapsed time or
 // replacement QR. No automatic request, local storage or payment initiation.
 function watchPayment(o,code,expires,panel,info,check,valid,consult){
  const listeners=new AbortController(),signal=listeners.signal;
  const active=()=>!signal.aborted&&pix===code&&valid()&&panel.isConnected;
  const clock=el('span',undefined,'tp-clock');panel.prepend(clock);
  const cadence=[15000,30000,60000,120000,180000];
  let reading=false,last=Date.now(),count=0,next=last+cadence[0],ticker;
  function stop(){listeners.abort();clearInterval(ticker);}
  function hide(message){
   stop();pix=null;panel.replaceChildren();panel.remove();info.textContent=message;check.disabled=false;
  }
  async function tick(returned=false){
   if(!active()){stop();if(pix===code&&!valid()){pix=null;panel.replaceChildren();panel.remove();}return;}
   const now=Date.now(),left=Math.ceil((expires-now)/1000);
   if(left<=0){hide(paymentStates.expired);return;}
   const pair=x=>String(x).padStart(2,'0');
   clock.textContent='Tempo restante · '+pair(Math.floor(left/3600))+':'+pair(Math.floor(left/60)%60)+':'+pair(left%60);
   if(document.hidden||navigator.onLine===false||reading||busy||editor||count>=cadence.length||
     now-last<8000||(!returned&&now<next))return;
   last=now;reading=true;check.disabled=true;
   try{
    const r=await consult();
    if(!active()||busy||editor)return;
    if(['payment_confirmed','delivered','held','reversed'].includes(r.state)){
     hide('Atualizando a situação do pedido…');
     await run(()=>showSettlement(o,r.state));return;
    }
    if(r.state==='expired'){hide(paymentStates.expired);return;}
    if(r.state==='payable'&&r.pix?.grossCents===o.grossCents&&r.pix?.copyPaste===code.copyPaste&&Date.parse(r.pix.expiresAt)>=expires){
     info.textContent='Aguardando pagamento Pix.';
    }else hide(paymentStates[r.state]||'Use “Consultar pagamento” para conferir o Pix deste pedido.');
   }catch{if(active())info.textContent='Conexão interrompida. Se já pagou, consulte este mesmo pedido.';}
   finally{
    reading=false;count++;last=Date.now();next=last+(cadence[count]||0);
    if(active()){
     check.disabled=false;
     if(count>=cadence.length)info.textContent='Use “Consultar pagamento” para atualizar a situação do Pix.';
    }
   }
  }
  const resume=()=>{if(!document.hidden)void tick(true);};
  document.addEventListener('visibilitychange',resume,{signal});
  window.addEventListener('focus',resume,{signal});
  window.addEventListener('online',resume,{signal});
  window.addEventListener('pageshow',resume,{signal});
  ticker=setInterval(()=>void tick(),1000);void tick();
  return stop;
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
   if(['delivered','payment_confirmed','reversed','held'].includes(result.state)){await showSettlement(o,result.state);return;}
   if(issuing){
    try{
     await loadOrders();if(!valid())return;
     // Keep a temporary checkout lock local. Never mutate the page returned
     // by the account, which may be reused by the list or the next refresh.
     if(first(detail?.page))detail={...detail,page:{...detail.page,checkoutLocked:true}};
     render();
    }
    catch{if(!valid())return;say('Atualize a página para conferir o histórico do pedido.');}
   }
   info.textContent=paymentStates[result.state]||'Consulte novamente para verificar a cobrança.';
   if(action==='recover'&&result.state==='payable'){
    const code=result.pix,expires=Date.parse(code?.expiresAt);
    if(code?.grossCents!==o.grossCents||typeof code.copyPaste!=='string'||code.copyPaste.length>1024||!/^000201[ -~]+6304[0-9A-F]{4}$/.test(code.copyPaste)||!Number.isFinite(expires)||expires<=Date.now()){info.textContent='Pix inválido ou expirado. Consulte novamente.';return;}
    info.textContent='Aguardando pagamento Pix. Vamos conferir automaticamente quando você voltar do banco.';
    pix=code;const canvas=el('canvas');canvas.hidden=true;canvas.setAttribute('aria-label','QR Code Pix');canvas.setAttribute('role','img');
    const text=el('textarea');text.readOnly=true;text.rows=3;text.value=code.copyPaste;text.setAttribute('aria-label','Pix copia e cola');
    const copy=btn('Copiar Pix',()=>run(async()=>{if(pix!==code||!valid()||Date.now()>=expires)return;try{await navigator.clipboard.writeText(code.copyPaste);say('Pix copiado. Confira valor e recebedor no banco.');}catch{text.focus();text.select();say('Copie manualmente o código selecionado.');}}));
    copy.disabled=true;const panel=el('div',undefined,'tp-pix');panel.append(el('strong',money(o.grossCents)),canvas,text,copy,el('small','Válido até '+date(code.expiresAt)+'. Confira o valor e o recebedor antes de pagar.'));checkout.append(panel);
    stopWatching=watchPayment(o,code,expires,panel,info,check,valid,consult);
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
  disposed=true;epoch++;editor?.dispose();handoff.abort();clearTimeout(sharingTimer);clearTimeout(correctionTimer);detail=null;clearPix();clearProject();root.replaceChildren();
 }
 run(refresh);
 return {mounted:true,hasUnsaved:()=>scope()&&!!(project||editor),refresh:()=>{if(!scope())dispose();else if(!project)run(refresh);},dispose};
}
