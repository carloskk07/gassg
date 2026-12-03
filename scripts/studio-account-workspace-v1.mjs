// Account workspace, using the same document contract and account controller.
// Candidate module: activation must follow full local Auth/Edge/browser proof.
import {createStudioAccountController} from './studio-account-controller-v1.mjs';
import {validateDocument,renderDocument,MAX_BLOCKS,THEME_KEYS} from './studio-document-v1.mjs';
const empty=()=>({version:1,theme:'forest',title:'',subtitle:'',blocks:[]});
// Models are local editable outlines, never sample identities or automatic writes.
const models=Object.freeze([
 ['personal','Página pessoal','Apresente sua trajetória e interesses.','forest',['Sobre mim','O que faço','Como entrar em contato']],
 ['card','Cartão profissional','Organize sua apresentação e contatos.','midnight',['Minha atuação','Serviços','Contato']],
 ['resume','Currículo','Destaque experiência e competências.','ocean',['Perfil profissional','Experiência','Formação','Competências']],
 ['invitation','Convite','Organize informações de um evento.','sand',['Sobre o evento','Data e horário','Local','Confirmação']],
 ['catalog','Catálogo','Apresente seus produtos ou serviços.','forest',['Sobre o negócio','Produtos e serviços','Como solicitar']]
]);
let qrLoad;
function qrLibrary(){
 if(typeof globalThis.qrcode==='function')return Promise.resolve(globalThis.qrcode);
 if(!qrLoad)qrLoad=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/js/qr-generator.js';script.async=true;
  script.onload=()=>{if(typeof globalThis.qrcode==='function')resolve(globalThis.qrcode);else{script.remove();reject(Error('QR_UNAVAILABLE'));}};
  script.onerror=()=>{script.remove();reject(Error('QR_UNAVAILABLE'));};document.head.append(script);
 }).catch(e=>{qrLoad=null;throw e;});
 return qrLoad;
}
const errorText=Object.freeze({
 LOGIN_REQUIRED:'Entre na sua conta TAMÃO para continuar.',
 INVALID_SLUG:'Escolha um endereço de 4 a 48 caracteres, sem acentos ou espaços.',
 SLUG_UNAVAILABLE:'Este endereço não está disponível. Escolha outro.',
 DRAFT_ALREADY_EXISTS:'Já existe uma criação na conta. Abra a versão salva.',
 REVISION_CONFLICT:'Outra edição foi salva. Exporte sua criação antes de abrir a versão mais recente.',
 RETRY_PENDING:'Há um salvamento sem confirmação. Tente novamente ou consulte a versão salva.',
 RATE_LIMITED:'Aguarde um pouco antes de tentar novamente.',
 ACCOUNT_CHANGED:'A conta mudou. O editor privado foi encerrado.',
 UNAVAILABLE:'Não foi possível confirmar a operação. Tente novamente.',
 LOAD_REQUIRED:'Abra sua criação antes de salvar.'
});
const msg=e=>errorText[e?.code]||'Não foi possível concluir. Confira sua conexão e os dados informados.';
export function mountStudioAccountWorkspace(root,{currentAccount,invoke,invokePublication,requestId,confirmDiscard=()=>false}){
 const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
 const button=(txt,run)=>{const e=node('button',txt);e.type='button';e.addEventListener('click',run);return e;};
 const field=(label,max,area=false)=>{const wrap=node('label',undefined,'input-wrap'),caption=node('span',label),input=node(area?'textarea':'input');input.maxLength=max;input.autocomplete='off';wrap.append(caption,input);return {wrap,input};};
 let draft=empty(),slug='',disposed=false,dirty=false,loaded=false,serial=0,actor=null,importing=false,importEpoch=0;
 const status=node('p','','notice');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const summary=node('p','','muted'),editor=node('section',undefined,'card'),blocks=node('div'),preview=node('section',undefined,'card');
 const workspace=node('div',undefined,'studio-account-grid');
 Object.assign(workspace.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,340px),1fr))',gap:'20px',alignItems:'start'});
 Object.assign(editor.style,{minWidth:'0',overflowWrap:'anywhere'});
 const controls=node('div',undefined,'actions');controls.setAttribute('aria-label','Ações da criação');
 const title=field('Nome ou título',90),subtitle=field('Apresentação',180,true),address=field('Endereço reservado',48);
 const slugValid=value=>typeof value==='string'&&value.length>=4&&value.length<=48&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
 const addressHelp=node('p','','muted');addressHelp.id='studio-address-help';
 address.input.setAttribute('aria-describedby',addressHelp.id);
 const suggestAddress=button('Sugerir endereço pelo título',()=>{
  if(!session()||!loaded||locked()||c.getState().page)return;
  const suggested=String(draft.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48).replace(/-+$/,'');
  if(!slugValid(suggested)){setStatus('Informe um título com pelo menos quatro caracteres úteis para sugerir o endereço.');return;}
  slug=suggested;address.input.value=slug;change();address.input.focus();setStatus('Sugestão preenchida. A disponibilidade será confirmada somente ao salvar.');
 });
 const saveHelp=node('p','','muted');saveHelp.id='studio-save-help';
 const theme=node('select');const themes={forest:'Verde elegante',midnight:'Noite premium',sand:'Editorial natural',ocean:'Azul contemporâneo'};
 for(const key of THEME_KEYS){const opt=node('option',themes[key]);opt.value=key;theme.append(opt);}
 const themeLabel=node('label',undefined,'input-wrap');themeLabel.append(node('span','Estilo'),theme);
 const modelPanel=node('section',undefined,'studio-model-panel');modelPanel.setAttribute('aria-label','Modelos de criação');
 const modelGrid=node('div',undefined,'studio-model-grid');
 for(const [key,label,description,style,headings] of models){
  const b=button(label,()=>{
   if(!session()||!loaded||locked()||c.getState().error==='REVISION_CONFLICT')return;
   if((dirty||draft.title||draft.blocks.length)&&!confirm('Aplicar este modelo substituirá o conteúdo no editor. A versão salva permanece intacta até você salvar. Continuar?'))return;
   draft={version:1,theme:style,title:'',subtitle:'',blocks:headings.map(heading=>({type:'text',heading,body:''}))};
   dirty=true;consent.checked=false;hydrate();setStatus('Modelo aplicado. Personalize os textos e salve quando estiver pronto.');title.input.focus();
  });
  b.className='studio-model-option';b.dataset.model=key;
  b.append(node('small',description));modelGrid.append(b);
 }
 modelPanel.append(node('h3','Comece com um modelo'),node('p','Escolha uma estrutura e personalize cada detalhe. Nada será salvo automaticamente.','muted'),modelGrid);
 const previewThemes=Object.freeze({forest:['#edf5ef','#ffffff','#18352c','#146c51'],midnight:['#0e1626','#1b293d','#f9f5e9','#f0cc81'],sand:['#f4ede1','#fffaf2','#372d24','#824b2e'],ocean:['#e9f3f8','#ffffff','#12364b','#14658b']});
 const c=createStudioAccountController({currentAccount,invoke,invokePublication,requestId,onChange:()=>{if(!disposed)update();}});
 const setStatus=(t)=>{status.textContent=t;};
 function session(){
  const a=currentAccount(),next=a?.verified===true?a.id:null;
  if(actor!==next){actor=next;serial++;importEpoch++;importing=false;draft=empty();slug='';dirty=false;loaded=false;consent.checked=false;setStatus('');c.reset();hydrate();}
  return next;
 }
 function locked(){const s=c.getState();return importing||s.busy||s.hasRetry;}
 function change(){if(locked())return;dirty=true;consent.checked=false;update();}
 function hydrate(){
  title.input.value=draft.title;subtitle.input.value=draft.subtitle;address.input.value=slug;theme.value=draft.theme;renderBlocks();update();
 }
 function renderBlocks(){
  blocks.replaceChildren();
  draft.blocks.forEach((b,i)=>{
   const card=node('fieldset',undefined,'card flat');card.append(node('legend',(i+1)+'. '+(b.type==='text'?'Texto':'Link')));
   const fields=b.type==='text'?[['heading','Título',90],['body','Texto',700,true]]:[['label','Nome do link',90],['url','Endereço HTTPS',500]];
   for(const [key,label,max,area] of fields){const f=field(label,max,area);f.input.value=b[key];f.input.addEventListener('input',()=>{b[key]=f.input.value;change();});card.append(f.wrap);}
   const up=button('Subir',()=>{if(i>0){[draft.blocks[i-1],draft.blocks[i]]=[draft.blocks[i],draft.blocks[i-1]];renderBlocks();change();}});up.dataset.boundary=String(i===0);up.disabled=i===0;
   const down=button('Descer',()=>{if(i<draft.blocks.length-1){[draft.blocks[i],draft.blocks[i+1]]=[draft.blocks[i+1],draft.blocks[i]];renderBlocks();change();}});down.dataset.boundary=String(i===draft.blocks.length-1);down.disabled=i===draft.blocks.length-1;
   card.append(up,down,button('Remover',()=>{draft.blocks.splice(i,1);renderBlocks();change();}));blocks.append(card);
  });
 }
 function update(){
  if(disposed)return;
  const next=currentAccount();if(actor!==(next?.verified===true?next.id:null)){session();return;}
  const s=c.getState();
  let documentError='';
  try{validateDocument(draft);}catch(e){documentError=String(e?.message||'Revise o conteúdo da criação.');}
  const valid=!documentError,validAddress=!!s.page||slugValid(slug);
  const active=Boolean(actor)&&loaded,lock=importing||s.busy||s.hasRetry,conflict=s.error==='REVISION_CONFLICT';
  editor.hidden=!active;preview.hidden=!active;
  address.input.disabled=!!s.page||lock;title.input.disabled=subtitle.input.disabled=theme.disabled=lock;
  suggestAddress.hidden=!!s.page;suggestAddress.disabled=!active||lock||conflict;
  address.input.setAttribute('aria-invalid',String(active&&!s.page&&!!slug&&!validAddress));
  addressHelp.textContent=s.page?'O endereço reservado não muda ao editar sua criação.':'Use 4 a 48 caracteres: letras minúsculas, números e hífens entre palavras. A disponibilidade é conferida ao salvar.';
  blocks.querySelectorAll('input,textarea,button').forEach(e=>{e.disabled=lock||e.dataset.boundary==='true';});
  addText.disabled=addLink.disabled=lock||draft.blocks.length>=MAX_BLOCKS;
  modelGrid.querySelectorAll('button').forEach(b=>b.disabled=!active||lock||conflict);
  open.disabled=!actor||s.busy||importing;save.disabled=!active||lock||conflict||!valid||!validAddress||(!dirty&&!!s.page);
  saveHelp.hidden=!active;
  saveHelp.textContent=conflict?'Abra a versão mais recente antes de salvar.':lock?'Conclua a operação atual antes de salvar.':documentError||(!validAddress?'Escolha um endereço válido antes de salvar.':s.page&&!dirty?'Nenhuma alteração para salvar.':'Pronto para salvar na conta. Isso não publica a criação.');
  retry.hidden=!s.hasRetry;retry.disabled=s.busy;retry.textContent=s.publicationRetry?'Repetir solicitação de publicação':'Tentar o mesmo salvamento';
  remove.hidden=!s.page;remove.disabled=!active||lock||conflict;
  backup.disabled=!active||!valid||s.busy||importing;
  exportPage.disabled=backup.disabled;exportHelp.hidden=!active;
  importButton.disabled=!active||lock||conflict;importInput.disabled=importButton.disabled;
  summary.textContent=!actor?'Use o acesso da sua conta existente para abrir suas criações.':!loaded?'Abra a criação salva ou comece uma nova.':importing?'Conferindo o arquivo local…':s.busy?'Operação em andamento…':s.hasRetry?'Salvamento sem confirmação. Repita a mesma solicitação ou consulte a versão salva.':conflict?'Existe uma versão mais recente. Baixe seu projeto e abra a criação salva.':dirty?'Alterações ainda não salvas.':s.page?'Versão '+s.page.revision+' salva na conta.':'Nova criação, ainda não salva.';
  publicationPanel.hidden=!s.publicationEnabled||!active||!s.page;
  if(!publicationPanel.hidden){
   const p=s.publication,labels={private:'Privada',pending:'Em análise',approved:'Publicada',rejected:'Não aprovada',withdrawn:'Retirada',blocked:'Publicação bloqueada'};
   publicationBadge.textContent=p?labels[p.status]:'Status não confirmado';
   publicationInfo.textContent=!p?'Consulte a criação salva para conferir a situação da publicação.':p.status==='pending'?'A versão enviada está em análise. Ela ainda não está disponível ao público.':p.status==='approved'?'Somente a versão aprovada está pública. Alterações no editor continuam privadas até uma nova análise.':p.status==='blocked'?'Esta conta não pode publicar páginas. Entre em contato com o atendimento.':p.status==='rejected'?'Ajuste sua criação antes de enviar uma nova solicitação.':'Sua criação está privada. Você decide quando enviá-la para análise.';
   if(dirty)publicationInfo.textContent+=' Salve as alterações antes de solicitar uma publicação.';
   const canSubmit=!!p&&!['pending','blocked'].includes(p.status)&&!dirty&&!lock&&!conflict;
   consentWrap.hidden=!p||['pending','blocked'].includes(p.status);
   consent.disabled=!canSubmit;submit.hidden=consentWrap.hidden;submit.disabled=!canSubmit||!consent.checked;
   withdraw.hidden=!p||!['pending','approved'].includes(p.status);
   withdraw.disabled=lock||conflict||!p;
   publicLink.hidden=p?.status!=='approved'||lock||conflict;
   if(!publicLink.hidden)publicLink.href='https://tamao.com.br/criacao/'+encodeURIComponent(p.slug)+'/';
   else publicLink.removeAttribute('href');
  }else{publicationBadge.textContent='';publicationInfo.textContent='';consent.checked=false;publicLink.removeAttribute('href');publicLink.hidden=true;}
  const shareUrl=approvedUrl();
  sharePanel.hidden=!shareUrl;
  if(qrUrl!==shareUrl){qrUrl='';qrCanvas.hidden=true;qrCanvas.width=0;qrCanvas.height=0;downloadQr.disabled=true;}
  shareAddress.value=shareUrl||'';
  const colors=previewThemes[draft.theme]||previewThemes.forest;
  preview.style.borderRadius='20px';preview.style.padding='clamp(16px,4vw,28px)';
  preview.dataset.theme=draft.theme;preview.style.backgroundColor=colors[0];preview.style.color=colors[2];preview.style.minWidth='0';preview.style.overflowWrap='anywhere';
  const previewHeading=node('h2',draft.title||'Sua criação');previewHeading.style.color=colors[2];preview.replaceChildren(previewHeading,node('p',draft.subtitle));
  for(const b of draft.blocks){const card=node('div',undefined,'card flat');card.style.backgroundColor=colors[1];card.style.color=colors[2];card.style.overflowWrap='anywhere';if(b.type==='text')card.append(node('h3',b.heading),node('p',b.body));else card.append(node('p',b.label+' ↗'));preview.append(card);}
 }
 async function load(){
  if(!session()||importing)return;
  if((dirty||c.getState().hasRetry)&&!confirmDiscard())return;
  const lease=++serial;setStatus('');consent.checked=false;
  try{const s=await c.load({discardRetry:true});if(disposed||lease!==serial||!session())return;draft=s.page?structuredClone(s.page.draft):empty();slug=s.page?.slug||'';dirty=false;loaded=true;hydrate();setStatus(s.page?'Criação recuperada.':'Você pode criar sua primeira página privada.');}
  catch(e){if(!disposed&&lease===serial)setStatus(msg(e));}
 }
 async function persist(replaying=false){
  if(!session()||!loaded||importing)return;
  const lease=++serial;setStatus('');const publicationRetry=replaying&&c.getState().publicationRetry;
  try{const s=await (replaying?c.retry():c.save({slug,document:structuredClone(draft)}));if(disposed||lease!==serial||!session())return;if(!publicationRetry){draft=s.page?structuredClone(s.page.draft):empty();slug=s.page?.slug||'';dirty=false;hydrate();}consent.checked=false;update();setStatus(publicationRetry?'Solicitação confirmada. Confira a situação da publicação.':s.page?(s.publicationEnabled?'Criação salva. As alterações não são publicadas automaticamente.':'Criação salva. Continua privada.'):'Criação excluída da conta.');}
  catch(e){if(!disposed&&lease===serial)setStatus(msg(e));}
 }
 function add(type){if(locked()||draft.blocks.length>=MAX_BLOCKS)return;draft.blocks.push(type==='text'?{type,heading:'',body:''}:{type,label:'',url:''});renderBlocks();change();}
 const addText=button('+ Texto',()=>add('text')),addLink=button('+ Link',()=>add('link'));
 const open=button('Abrir minha criação',load),save=button('Salvar na conta',()=>persist()),retry=button('Tentar o mesmo salvamento',()=>persist(true));
 save.setAttribute('aria-describedby',saveHelp.id);
 const remove=button('Excluir criação',async()=>{
  if(!session()||!loaded||locked()||!c.getState().page||!confirm('Excluir definitivamente a criação salva da sua conta? Alterações locais também serão descartadas.'))return;
  const lease=++serial;setStatus('');
  try{const s=await c.remove();if(disposed||lease!==serial||!session())return;if(s.page!==null)throw Error('INVALID_RESPONSE');draft=empty();slug='';dirty=false;hydrate();consent.checked=false;update();setStatus('Criação excluída da conta.');}
  catch(e){if(!disposed&&lease===serial)setStatus(msg(e));}
 });
 const publicationPanel=node('section',undefined,'card'),publicationBadge=node('strong',''),publicationInfo=node('p','','muted');
 publicationPanel.hidden=true;publicationPanel.setAttribute('aria-label','Publicação da criação');
 Object.assign(publicationPanel.style,{marginTop:'20px',padding:'clamp(16px,4vw,28px)',borderRadius:'20px'});
 const consent=node('input');consent.type='checkbox';const consentWrap=node('label');
 Object.assign(consentWrap.style,{display:'flex',gap:'12px',alignItems:'start',margin:'16px 0'});
 consentWrap.append(consent,node('span','Autorizo que a versão salva seja analisada e, se aprovada, publicada na internet. Entendo que qualquer pessoa com o link poderá acessá-la. Não inclua informações pessoais sensíveis.'));
 async function publicationAction(action){
  if(!session()||!loaded||locked()||(action==='submit'&&dirty))return;
  if(action==='submit'&&!consent.checked)return;
  if(action==='submit'&&c.getState().publication?.status==='approved'&&!confirm('Enviar a nova versão retirará temporariamente a página atual do ar até a aprovação. Continuar?'))return;
  if(action==='withdraw'&&!confirm('Retirar esta criação da internet agora? O projeto editável continuará na sua conta.'))return;
  const lease=++serial;setStatus('');
  try{
   const s=await c.publish(action,{confirmPublic:action==='submit'&&consent.checked});
   if(disposed||lease!==serial||!session())return;
   consent.checked=false;update();
   setStatus(s.publication?.status==='pending'?'Criação enviada para análise. Ainda não está pública.':'Solicitação de retirada confirmada.');
  }catch(e){if(!disposed&&lease===serial)setStatus(msg(e));}
 }
 const submit=button('Enviar para análise',()=>publicationAction('submit'));submit.className='primary';
 const withdraw=button('Retirar publicação',()=>publicationAction('withdraw'));
 const publicLink=node('a','Abrir página pública');publicLink.target='_blank';publicLink.rel='noopener noreferrer';publicLink.hidden=true;
 function approvedUrl(){
  const s=c.getState(),p=s.publication,a=currentAccount();
  return !disposed&&loaded&&actor&&a?.verified===true&&a.id===actor&&s.publicationEnabled&&p?.status==='approved'&&!s.busy&&!s.hasRetry&&s.error!=='REVISION_CONFLICT'&&/^[a-z0-9][a-z0-9-]{2,46}[a-z0-9]$/.test(p.slug)?'https://tamao.com.br/criacao/'+encodeURIComponent(p.slug)+'/':null;
 }
 const sharePanel=node('div',undefined,'studio-share-panel');sharePanel.hidden=true;
 const shareAddress=node('input');shareAddress.readOnly=true;shareAddress.setAttribute('aria-label','Endereço da página aprovada');
 const qrCanvas=node('canvas');qrCanvas.hidden=true;qrCanvas.setAttribute('role','img');qrCanvas.setAttribute('aria-label','QR Code da página aprovada');
 let qrUrl='';
 const copyLink=button('Copiar link',async()=>{
  const url=approvedUrl();if(!url)return;
  try{await navigator.clipboard.writeText(url);if(approvedUrl()===url)setStatus('Link copiado.');}
  catch{if(approvedUrl()===url){shareAddress.focus();shareAddress.select();setStatus('Selecione e copie o endereço exibido.');}}
 });
 const shareLink=button('Compartilhar',async()=>{
  const url=approvedUrl();if(!url)return;
  if(typeof navigator.share!=='function'){shareAddress.focus();shareAddress.select();setStatus('Copie o endereço para compartilhar.');return;}
  try{await navigator.share({url});}catch(e){if(e?.name!=='AbortError'&&approvedUrl()===url)setStatus('Não foi possível compartilhar. Use Copiar link.');}
 });
 const generateQr=button('Gerar QR Code',async()=>{
  const url=approvedUrl(),lease=serial;if(!url)return;
  try{
   const factory=await qrLibrary();if(serial!==lease||approvedUrl()!==url)return;
   const qr=factory(0,'M');qr.addData(url,'Byte');qr.make();
   const n=qr.getModuleCount(),quiet=4,scale=Math.max(4,Math.floor(640/(n+quiet*2)));
   qrCanvas.width=qrCanvas.height=(n+quiet*2)*scale;
   const ctx=qrCanvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,qrCanvas.width,qrCanvas.height);ctx.fillStyle='#000';
   for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(qr.isDark(row,col))ctx.fillRect((col+quiet)*scale,(row+quiet)*scale,scale,scale);
   qrUrl=url;qrCanvas.hidden=false;downloadQr.disabled=false;setStatus('QR Code pronto. Confira com a câmera antes de imprimir.');
  }catch{if(approvedUrl()===url)setStatus('Não foi possível gerar o QR Code. Tente novamente.');}
 });
 const downloadQr=button('Baixar QR Code',()=>{
  const url=approvedUrl(),lease=serial;if(!url||url!==qrUrl||qrCanvas.hidden)return;
  qrCanvas.toBlob(blob=>{if(!blob||lease!==serial||approvedUrl()!==url||qrUrl!==url)return;
   const objectUrl=URL.createObjectURL(blob),a=node('a');a.href=objectUrl;a.download='tamao-criacao-qr.png';root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  },'image/png');
 });downloadQr.disabled=true;
 const shareActions=node('div',undefined,'actions');shareActions.append(copyLink,shareLink,generateQr,downloadQr);
 sharePanel.append(node('h3','Compartilhe sua página'),node('p','O endereço e o QR Code apontam somente para a versão aprovada.','muted'),shareAddress,shareActions,qrCanvas);
 const publicationControls=node('div',undefined,'actions');publicationControls.append(submit,withdraw,publicLink);
 consent.addEventListener('change',update);
 publicationPanel.append(node('p','TAMÃO STUDIO • PUBLICAÇÃO','eyebrow'),node('h2','Sua página na internet'),publicationBadge,publicationInfo,consentWrap,publicationControls,sharePanel);
 // The exported document contains only editable blocks, never owner, slug,
 // revision, publication state or credentials. Import uses the same contract.
 const importInput=node('input');importInput.type='file';importInput.accept='.json,application/json';
 importInput.hidden=true;importInput.setAttribute('aria-label','Arquivo de projeto editável');
 const importButton=button('Importar projeto editável',()=>{
  if(session()&&loaded&&!locked()&&c.getState().error!=='REVISION_CONFLICT')importInput.click();
 });
 importInput.addEventListener('change',async()=>{
  const file=importInput.files?.[0];importInput.value='';
  const owner=session();
  if(!file||!owner||!loaded||locked()||c.getState().error==='REVISION_CONFLICT')return;
  if(file.size>65536){setStatus('O arquivo deve ter até 64 KB. Escolha um projeto JSON do Studio.');return;}
  const lease=++importEpoch,revision=serial;
  const current=()=>!disposed&&importEpoch===lease&&serial===revision&&currentAccount()?.verified===true&&currentAccount()?.id===owner;
  importing=true;setStatus('');update();
  try{
   const raw=await file.text();
   if(!current())return;
   const next=validateDocument(JSON.parse(raw));
   if((dirty||draft.title||draft.blocks.length)&&!confirm('Substituir apenas a edição local pelo arquivo? A versão salva e a página publicada permanecem intactas até você decidir salvar e publicar.'))return;
   if(!current())return;
   draft=next;dirty=true;consent.checked=false;hydrate();
   setStatus('Projeto importado. Revise os dados e salve na conta quando estiver pronto.');
  }catch{if(current())setStatus('Arquivo inválido. Use um projeto JSON exportado pelo Studio. Nenhuma alteração foi aplicada.');}
  finally{if(current()){importing=false;update();}}
 });
 function downloadLocal(kind){
  if(disposed||!session()||!loaded||c.getState().busy||importing)return;
  try{
   const d=validateDocument(draft);
   const html=kind==='html';
   if(html&&!confirm('Baixar uma cópia da edição atual para abrir fora do TAMÃO? O arquivo pode conter seus dados pessoais. Ele não publica nem altera a página no TAMÃO.'))return;
   if(disposed||!session()||!loaded)return;
   const content=html?renderDocument(d):JSON.stringify(d,null,2);
   const url=URL.createObjectURL(new Blob([content],{type:html?'text/html;charset=utf-8':'application/json'}));
   const a=node('a');a.href=url;a.download=html?'pagina-tamao.html':'projeto-tamao.json';
   try{root.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
   setStatus(html?'Arquivo HTML preparado. Abra no navegador ou imprima. Nada foi publicado no TAMÃO.':'Projeto editável preparado para baixar.');
  }catch{setStatus('Complete a criação e tente baixar novamente.');}
 }
 const backup=button('Baixar projeto editável',()=>downloadLocal('json'));
 const exportPage=button('Baixar página HTML',()=>downloadLocal('html'));
 const exportHelp=node('p','O JSON permite voltar a editar. O HTML permite abrir a cópia local no navegador, mesmo sem conexão (links externos exigem internet). Nenhum arquivo é publicado automaticamente.','muted');
 title.input.addEventListener('input',()=>{draft.title=title.input.value;change();});subtitle.input.addEventListener('input',()=>{draft.subtitle=subtitle.input.value;change();});
 address.input.addEventListener('input',()=>{slug=address.input.value;change();});theme.addEventListener('change',()=>{draft.theme=theme.value;change();});
 controls.append(open,save,retry,backup,importButton,exportPage,remove);
 editor.append(modelPanel,title.wrap,subtitle.wrap,address.wrap,addressHelp,suggestAddress,themeLabel,blocks,addText,addLink);
 workspace.append(editor,preview);root.replaceChildren(summary,controls,saveHelp,exportHelp,status,workspace,publicationPanel,importInput);
 session();hydrate();
 return Object.freeze({sync:session,hasUnsaved:()=>dirty||importing||c.getState().hasRetry||c.getState().busy,dispose(){disposed=true;serial++;importEpoch++;importing=false;c.reset();draft=empty();slug='';root.replaceChildren();}});
}
