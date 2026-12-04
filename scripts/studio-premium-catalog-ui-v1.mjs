// Candidate consent surface. No checkout or automatic payment.
// resolveTerms must return the approved text for the exact terms version.
// Missing terms, changed offer or stale session always prevent consent.
import {createStudioPremiumCatalogClient} from './studio-premium-catalog-client-v1.mjs';
export function mountStudioPremiumCatalog(root,{enabled=false,currentAccount,invoke,requestId,resolveTerms,onOrder=()=>{}}={}){
 if(enabled!==true)return {refresh(){},dispose(){}};
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const shell=el('section');shell.className='card studio-premium-catalog';
 const status=el('p'),notice=el('p'),details=el('div'),price=el('h3'),duration=el('p'),terms=el('div'),label=el('label'),consent=el('input');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');notice.setAttribute('role','status');consent.type='checkbox';
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b;};
 let c,disposed=false,shown=null,termsReady=false,renderKey='',termsEpoch=0;
 const scope=()=>{const a=currentAccount?.();return !disposed&&a?.verified===true&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?JSON.stringify([a.id,a.sessionKey]):'';};
 async function task(fn){const before=scope();try{notice.textContent='';await fn();}catch(e){if(!disposed&&before&&scope()===before&&e?.code!=='ACCOUNT_CHANGED')notice.textContent=e?.code==='ORDER_EXISTS'?'Nenhum novo pedido foi criado.':'Não foi possível confirmar a solicitação. Confira as condições ou tente recuperar o mesmo pedido.';}}
 const load=button('Consultar oferta',()=>task(()=>c.load()));
 const start=button('Registrar pedido',()=>task(async()=>{if(!shown||!termsReady||!consent.checked)return;await c.begin({displayedOffer:shown,termsAccepted:true});}));
 const retry=button('Recuperar mesmo pedido',()=>task(()=>c.retry()));
 const open=button('Consultar pagamento',()=>task(async()=>{const before=scope(),s=c.getState();if(before&&s.orderId&&s.state==='intent_created')await onOrder(s.orderId,{sessionGuard:()=>!disposed&&scope()===before&&c.getState().orderId===s.orderId});}));
 consent.addEventListener('change',()=>render(c.getState()));
 function render(s){
  if(disposed)return;
  const key=JSON.stringify([scope(),s.offer]);
  if(key!==renderKey){
   renderKey=key;termsEpoch++;shown=s.offer?{...s.offer}:null;termsReady=false;consent.checked=false;terms.textContent='';
   if(shown){
    const lease=termsEpoch,before=scope(),expected=shown.termsVersion;
    terms.textContent='Consultando condições…';
    Promise.resolve().then(()=>resolveTerms?.(expected)).then(result=>{
     if(disposed||lease!==termsEpoch||scope()!==before)return;
     if(!result||result.version!==expected||typeof result.text!=='string'||!result.text.trim()||result.text.length>40000)throw Error('TERMS_UNAVAILABLE');
     terms.textContent=result.text;termsReady=true;render(c.getState());
    }).catch(()=>{if(!disposed&&lease===termsEpoch&&scope()===before){terms.textContent='Condições indisponíveis. Nenhum pedido pode ser registrado.';termsReady=false;render(c.getState());}});
   }
  }
  const messages={idle:'Consulte a disponibilidade do Studio Premium.',loading:'Consultando oferta…',empty:'Não há oferta aprovada disponível.',offer:'Confira o valor, a duração e as condições.',unavailable:'Não foi possível consultar a oferta.',offer_changed:'A oferta mudou. Consulte as condições novamente.',order_exists:'Já existe um pedido deste produto. Consulte o histórico da sua conta antes de uma nova compra.',intent_unconfirmed:'Pedido sem confirmação. Recupere a mesma solicitação.',intent_created:'Pedido registrado. Isso não confirma pagamento nem liberação do benefício.'};
  status.textContent=!s.actor?'Entre na sua conta TAMÃO.':messages[s.state]||messages.unavailable;
  details.hidden=!s.offer||!!s.orderId;
  price.textContent=s.offer?new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(s.offer.grossCents/100):'';
  duration.textContent=s.offer?'Vigência: '+s.offer.durationDays+' dias após a liberação.':'';
  load.disabled=!s.actor||s.busy||s.hasRetry||!!s.orderId;
  consent.disabled=!s.actor||s.busy||s.hasRetry||!s.intentAvailable||!termsReady;
  start.disabled=consent.disabled||!consent.checked;
  retry.hidden=!s.hasRetry;retry.disabled=s.busy;
  open.hidden=!s.orderId;open.disabled=!s.actor||s.busy||!s.orderId;
 }
 Object.assign(shell.style,{maxWidth:'640px',margin:'0 auto',padding:'clamp(16px, 4vw, 32px)',boxSizing:'border-box',overflowWrap:'anywhere'});
 Object.assign(terms.style,{whiteSpace:'pre-wrap',maxHeight:'240px',overflow:'auto',padding:'12px',border:'1px solid var(--border, #d7dedc)',borderRadius:'12px'});
 terms.tabIndex=0;terms.setAttribute('aria-label','Condições da oferta');label.append(consent,document.createTextNode(' Li e aceito estas condições.'));
 details.append(price,duration,terms,label,start);shell.append(el('h2','Studio Premium'),el('p','Projetos adicionais privados. Sua criação gratuita continua independente.'),status,load,details,retry,open,notice);root.append(shell);
 c=createStudioPremiumCatalogClient({enabled,currentAccount,invoke,requestId,onChange:render});render(c.getState());
 return {refresh:()=>render(c.getState()),hasUnsaved:()=>!disposed&&(c.getState().busy||c.getState().hasRetry),dispose(){disposed=true;termsEpoch++;c.dispose();shell.remove();}};
}
