// Opt-in customer candidate. No standalone auth or network transport.
// The same existing editors prepare the inputs; never render raw terms as HTML.
import {createStudioBundleCustomer} from './studio-bundle-customer-candidate-v1.mjs';
const el=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
const money=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100);
const inactive=Object.freeze({mounted:false,add(){return false;},dispose(){},refresh(){},hasUnsaved:()=>false});
const accountScope=a=>a?.verified===true&&typeof a.id==='string'&&a.sessionKey?JSON.stringify([a.id,a.sessionKey]):'';
const labels={idle:'Adicione materiais conferidos para montar sua compra.',selected:'Materiais selecionados. Consulte o valor final.',quoted:'Confira o total e as condições.',reserved:'Reserva criada. Leia e aceite os termos.',quote_changed:'O valor ou as condições mudaram. Confira novamente.',accepted:'Autorize a preparação privada dos arquivos.',prepared:'Todos os arquivos foram preparados. Você pode solicitar o Pix.',payable:'Aguardando pagamento Pix.',recover:'Consulte a cobrança existente, sem emitir outra.',payment_confirmed:'Pagamento confirmado. Libere os arquivos preparados.',delivered:'Arquivos liberados. Baixe os originais.',held:'Compra retida para conferência.',expired:'Prazo encerrado. Consulte o histórico.',disabled:'Compra agrupada indisponível no momento.',review:'Não foi possível confirmar a operação. Consulte o histórico antes de pagar.',blocked:'Operação bloqueada para conferência.',unavailable:'Operação indisponível.',not_payable:'Nenhuma cobrança pendente foi confirmada.',conflict:'A compra não pode ser alterada. Consulte o histórico.',preparation_required:'Prepare os arquivos antes de solicitar o Pix.'};
function saveLocal(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;try{document.body.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}}
export function mountStudioBundlePanel(root,{enabled=false,available,currentAccount,liveInvoke,index=[],titleFor=k=>k,confirmAction=()=>false,copyText=text=>navigator.clipboard.writeText(text),save=saveLocal}={}){
 const initial=accountScope(currentAccount?.());
 if(enabled!==true||!initial||!root?.isConnected||available?.()!==true||typeof liveInvoke!=='function')return inactive;
 const shell=el('section',null,'bk-panel studio-bundle-panel'),list=el('div'),content=el('div'),history=el('section'),status=el('p'),notice=el('p');
 status.setAttribute('role','status');notice.setAttribute('role','status');
 const cart=new Map();let disposed=false,client,reader,cursor=null,historyRows=[],suppress=false,last=null,historyBusy=false;
 const active=()=>!disposed&&root.isConnected&&shell.isConnected&&available()===true&&accountScope(currentAccount())===initial;
 const scoped=()=>active()?currentAccount():null;
 const invoke=async(name,body,opts)=>{const guard=()=>active()&&opts?.sessionGuard?.()===true;if(name!=='studio-bundle-commerce'||!guard())throw Error('ACCOUNT_CHANGED');const r=await liveInvoke(name,body,{sessionGuard:guard});if(!guard())throw Error('ACCOUNT_CHANGED');return r;};
 const action=(label,fn,disabled=false)=>{const b=el('button',label);b.type='button';b.disabled=disabled;b.onclick=()=>task(fn);return b;};
 async function task(fn){if(!active())return;notice.textContent='';try{await fn();}catch(e){if(active()&&e?.code!=='ACCOUNT_CHANGED')notice.textContent='Não foi possível confirmar a operação. Confira sua compra antes de tentar novamente.';}}
 const confirm=async text=>active()&&await confirmAction(text)===true&&active();
 function fresh(){client?.dispose();client=createStudioBundleCustomer({enabled:true,currentAccount:scoped,liveInvoke:invoke,index,onChange:s=>{last=s;if(!suppress)render(s);}});suppress=true;last=client.getState();suppress=false;}
 function renderHistory(){
  history.replaceChildren(el('h3','Minhas compras agrupadas'),el('p','Consulte seus pedidos em qualquer aparelho. Nenhuma consulta emite um novo Pix.'),action('Consultar compras agrupadas',()=>loadHistory(false),historyBusy));
  for(const row of historyRows){
   const item=el('div',null,'bk-panel');
   item.append(el('p',new Date(row.createdAt).toLocaleString('pt-BR')+' · '+money(row.grossCents)),el('p',row.productKeys.map(titleFor).join(' · ')),
    action('Recuperar pedido '+row.reservationId.slice(-8),async()=>{
     if(last?.busy)return;
     if((cart.size||last?.reservationId)&&!await confirm('Abrir o pedido salvo? A lista local será descartada.'))return;
     cart.clear();fresh();await client.resume(row.reservationId);
    },historyBusy||last?.busy===true));
   history.append(item);
  }
  if(cursor)history.append(action('Ver mais compras',()=>loadHistory(true),historyBusy));
 }
 async function loadHistory(more){
  if(historyBusy)return;historyBusy=true;renderHistory();
  try{const page=await reader.history(more?cursor:null);if(!active())return;historyRows=more?[...historyRows,...page.orders]:page.orders;cursor=page.cursor;if(!historyRows.length)notice.textContent='Nenhuma compra agrupada encontrada.';}
  finally{if(active()){historyBusy=false;renderHistory();}}
 }
 function render(s){
  if(!active())return;
  last=s;list.replaceChildren();content.replaceChildren();
  status.textContent=s.busy?'Consultando com segurança…':labels[s.phase]||labels.review;
  const locked=s.busy||!!s.reservationId;
  for(const [key,item] of cart){
   const row=el('div',null,'bk-panel');row.append(el('strong',item.title),el('p',money(item.cents)),action('Remover '+item.title,()=>{if(locked)return;cart.delete(key);fresh();render(last);},locked));list.append(row);
  }
  if(!s.reservationId&&cart.size>=2)content.append(action('Conferir compra agrupada',async()=>{client.select([...cart.keys()]);await client.quote();},s.busy));
  if(s.quote){
   const summary=el('section',null,'bk-panel');summary.append(el('h3',money(s.quote.total)));
   if(s.quote.discount>0)summary.append(el('p','Economia: '+money(s.quote.discount)+' sobre os preços individuais.'));
   for(const line of s.quote.lines||[])summary.append(el('p',titleFor(line.productKey)+' · '+money(line.grossCents)));
   if(s.quote.bundleTerms){const detail=el('details'),body=el('p',s.quote.bundleTerms.text);detail.open=true;body.style.whiteSpace='pre-wrap';detail.append(el('summary','Condições da compra agrupada'),body);summary.append(detail);}
   for(const term of s.terms||[]){const detail=el('details'),heading=el('summary','Condições de '+titleFor(term.productKey)),body=el('p',term.text);body.style.whiteSpace='pre-wrap';detail.append(heading,body);summary.append(detail);}
   content.append(summary);
  }
  if(s.reservationId)content.append(el('p','Pedido: '+s.reservationId));
  if(s.phase==='quoted')content.append(action('Reservar compra',async()=>{if(await confirm('Reservar esta seleção pelo total de '+money(s.quote.total)+'? Nenhum Pix será emitido.'))await client.reserve({confirmed:true});},s.busy));
  if(['reserved','quote_changed'].includes(s.phase)){
   const box=el('label'),check=el('input');check.type='checkbox';box.append(check,el('span',' Li e aceito as condições de todos os produtos e o total apresentado.'));
   const accept=action('Aceitar condições',()=>client.accept({confirmed:true}),true);check.onchange=()=>accept.disabled=!check.checked||s.busy;
   content.append(box,accept);
  }
  if(s.phase==='accepted'){
   const label=el('label'),check=el('input');check.type='checkbox';label.append(check,el('span',' Autorizo a guarda privada dos arquivos para entrega e recuperação da compra.'));
   const prepare=action('Preparar arquivos privados',()=>client.prepare([...cart.values()].map(x=>({productKey:x.productKey,input:structuredClone(x.input)})),{consent:true}),true);
   check.onchange=()=>prepare.disabled=!check.checked||s.busy;content.append(label,prepare);
  }
  if(s.phase==='prepared')content.append(action('Gerar Pix único',async()=>{if(await confirm('Solicitar um único Pix de '+money(s.quote.total)+'?'))await client.request({confirmed:true});},s.busy));
  if(s.pix){
   const code=el('textarea');code.readOnly=true;code.value=s.pix.copyPaste;code.rows=3;code.setAttribute('aria-label','Pix copia e cola');code.style.width='100%';
   content.append(el('h3',money(s.pix.grossCents)),el('p','Válido até '+new Date(s.pix.expiresAt).toLocaleString('pt-BR')),code,action('Copiar Pix',async()=>{const p=client.getState().pix;if(!p)return;try{await copyText(p.copyPaste);if(active())notice.textContent='Confira o valor e o recebedor no banco.';}catch{if(active()){code.focus();code.select();notice.textContent='Copie o código selecionado manualmente.';}}},s.busy));
  }
  if(s.attempted&&s.reservationId&&!['held','delivered','expired'].includes(s.phase))content.append(action('Consultar pagamento',()=>client.recover(),s.busy));
  if(s.phase==='payment_confirmed')content.append(action('Liberar arquivos preparados',()=>client.deliver(),s.busy));
  if(s.phase==='delivered')for(const p of s.products)content.append(action('Baixar '+titleFor(p.productKey),async()=>{
   if(!await confirm('Baixar arquivos originais? Os materiais podem conter informações privadas.'))return;
   const files=await client.download(p.productKey);if(!active()||!Array.isArray(files))return;
   for(const f of files){const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0));save(new Blob([bytes],{type:f.mime}),f.name);}
  },s.busy));
  if(s.reservationId)content.append(action('Iniciar outra lista',async()=>{if(await confirm('Manter o pedido no histórico e limpar esta lista local? Isso não cancela o pedido.')){cart.clear();fresh();render(last);}},s.busy));
  renderHistory();
 }
 const heading=el('header');heading.append(el('p','TAMÃO STUDIO · COMPRA AGRUPADA','bk-kicker'),el('h2','Seus materiais em uma compra'),el('p','Prepare de 2 a 20 produtos, confira as condições e solicite um único Pix. A compra individual continua disponível.'));
 shell.append(heading,list,status,content,notice,history);root.append(shell);
 fresh();reader=createStudioBundleCustomer({enabled:true,currentAccount:scoped,liveInvoke:invoke,index:[]});render(last);
 return Object.freeze({mounted:true,
 add(snapshot,title){if(!active()||last.busy||last.reservationId||cart.size>=20&&!cart.has(snapshot?.productKey))return false;
  const item=index.find(x=>x.key===snapshot?.productKey);if(!item||!snapshot.input)return false;
  cart.set(item.key,{productKey:item.key,input:structuredClone(snapshot.input),title:String(title||titleFor(item.key)),cents:item.cents});fresh();render(last);shell.scrollIntoView?.({block:'nearest'});return true;},
 refresh(){if(!active()){this.dispose();return;}render(client.getState());},
 hasUnsaved:()=>active()&&(cart.size>0||last?.busy===true),
 dispose(){if(disposed)return;disposed=true;client?.dispose();reader?.dispose();cart.clear();historyRows=[];shell.remove();}
 });
}
