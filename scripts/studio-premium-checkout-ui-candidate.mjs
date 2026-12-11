// Candidate surface only; no official route or activation.
import {createPremiumCheckoutClient} from './studio-premium-checkout-client-candidate.mjs';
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
export function mountPremiumCheckout(root,{enabled=false,issuanceEnabled=false,currentAccount,invoke,orderId,confirmAction=()=>false,copyText=text=>navigator.clipboard.writeText(text),loadQr=qrLibrary,sectorCommerce=false,expectedGrossCents=null,onConfirmed}={}){
 if(enabled!==true)return {refresh(){},dispose(){}};
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const shell=el('section',undefined,'card studio-premium-checkout'),status=el('p','','notice'),amount=el('h3',''),expiry=el('p','','muted'),remaining=el('p','','muted'),panel=el('div'),canvas=el('canvas'),code=el('textarea'),notice=el('p','','muted');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');notice.setAttribute('role','status');
 code.readOnly=true;code.setAttribute('aria-label','Código Pix copia e cola');code.rows=3;
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label','QR Code Pix da cobrança verificada');
 Object.assign(canvas.style,{width:'min(100%, 280px)',height:'auto',background:'#fff',display:'block',margin:'16px auto'});
 Object.assign(code.style,{width:'100%',boxSizing:'border-box',overflowWrap:'anywhere'});
 Object.assign(shell.style,{maxWidth:'640px',margin:'0 auto',padding:'clamp(16px, 4vw, 32px)',boxSizing:'border-box',overflowWrap:'anywhere',borderRadius:'20px'});
 Object.assign(panel.style,{border:'1px solid var(--border, #d7dedc)',borderRadius:'16px',padding:'16px',margin:'16px 0',minWidth:'0'});
 Object.assign(amount.style,{fontSize:'clamp(24px, 6vw, 36px)',margin:'0 0 8px',fontVariantNumeric:'tabular-nums'});
 let c,disposed=false,qrLease=0,qrKey='',renderedScope='',polls=0;
 const button=(txt,fn)=>{const b=el('button',txt);b.type='button';b.addEventListener('click',fn);return b;};
 const scope=()=>{const a=currentAccount?.();return !disposed&&a?.verified===true&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?JSON.stringify([a.id,a.sessionKey]):'';};
 async function task(fn){const before=scope();try{notice.textContent='';await fn();}catch(e){if(!disposed&&before&&scope()===before&&e?.code!=='ACCOUNT_CHANGED')notice.textContent='Não foi possível confirmar a operação. Consulte a cobrança novamente.';}}
 const request=button('Gerar Pix',()=>task(async()=>{const owner=c.getState().actor,before=scope();if(issuanceEnabled===true&&owner&&before&&await confirmAction('Confirma a solicitação de Pix para este pedido?')&&scope()===before&&c.getState().actor===owner)await c.request({confirmed:true});}));
 const check=button('Consultar cobrança',()=>task(()=>{polls=0;return c.recover();}));
 const copy=button('Copiar código Pix',()=>task(async()=>{const s=c.getState(),before=scope();if(!before||!s.pix||s.state!=='payable')return;const stillCurrent=()=>!disposed&&scope()===before&&c.getState().actor===s.actor&&c.getState().pix?.copyPaste===s.pix.copyPaste;
  try{await copyText(s.pix.copyPaste);}catch{if(stillCurrent()){code.focus();code.select();notice.textContent='Cópia automática indisponível. O código está selecionado; copie manualmente e confira o valor e o recebedor no banco.';}return;}
  if(stillCurrent())notice.textContent='Código copiado. Confira o recebedor e o valor no aplicativo do seu banco.';}));
 const paymentHint=el('p','A confirmação do Pix e a liberação do benefício são etapas diferentes.','muted');
 const messages={idle:'Consulte ou gere a cobrança vinculada ao seu pedido.',loading:'Consultando com segurança…',disabled:'Checkout indisponível no momento.',review:'Não foi possível confirmar a cobrança. Consulte novamente, sem gerar outro Pix.',recover:'A cobrança ainda está em recuperação. Consulte novamente.',expired:'O prazo desta cobrança terminou. Não utilize o código anterior.',not_payable:'Não há Pix pendente disponível. Isso não confirma a entrega do benefício.',payable:'Aguardando pagamento Pix',payment_confirmed:'Pagamento confirmado. Aguardando liberação do benefício.',access_active:sectorCommerce===true?'Benefício Premium ativo. Consulte a entrega do seu pacote.':'Benefício Premium ativo. Seus projetos adicionais estão disponíveis.',access_expired:'A validade do benefício terminou. Seus projetos continuam acessíveis.',held:'Benefício suspenso para conferência. Seus projetos continuam acessíveis.',reversed:'Pagamento revertido. Seus projetos continuam acessíveis.'};
 function clearQr(){qrLease++;qrKey='';canvas.width=canvas.height=0;canvas.style.display='none';}
 function updateRemaining(s){
  const seconds=s.pix?Math.max(0,Math.ceil((Date.parse(s.pix.expiresAt)-Date.now())/1000)):0;
  remaining.textContent=seconds>0?'Tempo restante: '+Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s':'';
 }
 function render(s){
  if(disposed)return;
  const before=s.actor?scope():'';
  if(renderedScope!==before){renderedScope=before;polls=0;notice.textContent='';clearQr();}
  if(sectorCommerce===true&&s.actor&&['payment_confirmed','access_active'].includes(s.state))onConfirmed?.(s.state);
  status.textContent=!s.actor?'Entre na sua conta TAMÃO para continuar.':s.state==='idle'&&issuanceEnabled!==true?'Consulte a cobrança existente. A emissão de novos Pix não está disponível.':messages[s.state]||messages.review;
  request.hidden=issuanceEnabled!==true;
  request.disabled=issuanceEnabled!==true||!s.actor||s.busy||s.attempted||!['idle','disabled'].includes(s.state);
  check.disabled=!s.actor||s.busy;
  panel.hidden=!s.pix;copy.disabled=!s.pix||s.busy;
  code.value=s.pix?.copyPaste||'';amount.textContent=s.pix?new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(s.pix.grossCents/100):'';
  expiry.textContent=s.pix?'Válido até '+new Date(s.pix.expiresAt).toLocaleString('pt-BR'):'';
  updateRemaining(s);
  if(!s.pix){clearQr();return;}
  const key=before+':'+s.pix.copyPaste;if(key===qrKey)return;
  clearQr();qrKey=key;const lease=qrLease,payload=s.pix.copyPaste;
  Promise.resolve().then(()=>loadQr()).then(factory=>{
   if(disposed||lease!==qrLease||scope()!==before||c.getState().pix?.copyPaste!==payload)return;
   const qr=factory(0,'M');qr.addData(payload,'Byte');qr.make();
   const n=qr.getModuleCount(),quiet=4,scale=Math.max(3,Math.floor(640/(n+quiet*2)));
   if(!Number.isInteger(n)||n<21||n>177)throw Error('QR_UNAVAILABLE');
   canvas.width=canvas.height=(n+quiet*2)*scale;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('QR_UNAVAILABLE');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
   for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(qr.isDark(row,col))ctx.fillRect((col+quiet)*scale,(row+quiet)*scale,scale,scale);
   canvas.style.display='block';
  }).catch(()=>{if(!disposed&&lease===qrLease&&scope()===before){clearQr();notice.textContent='QR Code indisponível. Use o Pix copia e cola.';}});
 }
 panel.append(amount,expiry,remaining,canvas,el('p','Escaneie no aplicativo do banco ou copie o código abaixo.'),code,copy,el('p','Confira o recebedor e o valor antes de pagar.','muted'));
 const controls=el('div',undefined,'actions');Object.assign(controls.style,{display:'flex',flexWrap:'wrap',gap:'8px'});for(const b of [request,check,copy])Object.assign(b.style,{minHeight:'44px',maxWidth:'100%',whiteSpace:'normal'});controls.append(request,check);
 const intro=el('header');intro.append(el('p','TAMÃO STUDIO · PAGAMENTO'),el('h2','Pagamento Studio Premium'),el('p','Pix • cobrança vinculada à sua conta','muted'));Object.assign(intro.style,{borderBottom:'1px solid var(--border, #d7dedc)',paddingBottom:'12px'});
 shell.append(intro,status,panel,controls,paymentHint,notice);root.append(shell);
 c=createPremiumCheckoutClient({enabled,currentAccount,invoke,orderId,onChange:render,sectorCommerce,expectedGrossCents});render(c.getState());
 const timer=setInterval(()=>{if(!disposed){const s=c.getState();if(s.actor&&!s.busy&&['payable','recover','payment_confirmed'].includes(s.state)&&!document.hidden&&polls<20){polls++;task(()=>c.recover());}}},15000);
 const expiryTimer=setInterval(()=>{if(!disposed)updateRemaining(c.getState());},1000);
 return {refresh:()=>render(c.getState()),dispose(){disposed=true;clearInterval(timer);clearInterval(expiryTimer);c.dispose();clearQr();code.value='';shell.remove();}};
}
