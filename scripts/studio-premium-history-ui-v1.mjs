// Private candidate history. Read-only; no local storage, payment or grants.
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const instant=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const states={awaiting_payment:'Aguardando pagamento',payment_confirmed:'Pagamento confirmado • entrega pendente',access_active:'Benefício ativo',access_expired:'Benefício expirado',held:'Em conferência',reversed:'Pagamento estornado',review:'Revisão necessária'};
const cursorValid=x=>exact(x,['createdAt','id'])&&instant(x.createdAt)&&uuid(x.id);
const key=x=>x.createdAt.replace(/(?:\.(\d+))?Z$/,(_,f)=>'.'+(f||'').padEnd(6,'0')+'Z')+'|'+x.id;
const fail=code=>Object.assign(Error(code),{code});
function page(r,cursor,sectorCommerce){
 if(!exact(r,['source','orders','nextCursor'])||r.source!==(sectorCommerce===true?'studio_sector_commerce_v1':'studio_premium_catalog_candidate_v1')||!Array.isArray(r.orders)||r.orders.length>10)throw fail('UNAVAILABLE');
 let previous=cursor?key(cursor):null;const seen=new Set();
 const orders=r.orders.map(o=>{
  if(!exact(o,['id','createdAt','productKey','grossCents','durationDays','currency','state'])||!uuid(o.id)||!instant(o.createdAt)||(sectorCommerce===true?!studioSectorDeliverySpec(o.productKey)||studioSectorDeliverySpec(o.productKey).kind==='campaign':o.productKey!=='studio_extra_projects')||!Number.isSafeInteger(o.grossCents)||o.grossCents<1||o.grossCents>1_000_000_000||!Number.isSafeInteger(o.durationDays)||o.durationDays<1||o.durationDays>366||o.currency!=='BRL'||!Object.hasOwn(states,o.state)||seen.has(o.id))throw fail('UNAVAILABLE');
  const k=key(o);if(previous!==null&&k>=previous)throw fail('UNAVAILABLE');previous=k;seen.add(o.id);return {...o};
 });
 const last=orders.at(-1),next=r.nextCursor;
 if(next!==null&&(!cursorValid(next)||orders.length!==10||next.id!==last.id||next.createdAt!==last.createdAt))throw fail('UNAVAILABLE');
 return {orders,nextCursor:next?{...next}:null};
}
export function mountStudioPremiumHistory(root,{enabled=false,currentAccount,invoke,onOrder=()=>{},sectorCommerce=false}={}){
 const inactive=Object.freeze({refresh(){},dispose(){}});
 if(enabled!==true||!root?.isConnected)return inactive;
 let disposed=false,scope='',epoch=0,busy=false,orders=[],cursor=null,nextCursor=null,state='idle',pageNumber=1;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const shell=el('section');shell.className='card studio-premium-history';
 const status=el('p'),rows=el('div'),notice=el('p'),controls=el('div');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');notice.setAttribute('role','status');
 const account=()=>{const a=currentAccount?.();return !disposed&&a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id,scope:JSON.stringify([a.id,a.sessionKey])}:null;};
 const reset=()=>{epoch++;busy=false;orders=[];cursor=null;nextCursor=null;state='idle';pageNumber=1;notice.textContent='';};
 function sync(){const a=account(),next=a?.scope||'';if(next!==scope){scope=next;reset();}return a;}
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b;};
 const refreshButton=button('Consultar meus pedidos',()=>load(null,1));
 const more=button('Próximos pedidos',()=>{if(nextCursor)void load({...nextCursor},pageNumber+1);});
 async function load(at,n){
  const a=sync();if(!a||busy){render();return;}
  const lease=++epoch,current=()=>!disposed&&epoch===lease&&account()?.scope===a.scope;
  busy=true;orders=[];nextCursor=null;state='loading';notice.textContent='';render();
  try{
   if(!current())throw fail('ACCOUNT_CHANGED');
   const data=await invoke({action:'history',cursor:at?{...at}:null},a.id,{sessionGuard:current});
   if(!current())throw fail('ACCOUNT_CHANGED');
   const validated=page(data,at,sectorCommerce);orders=validated.orders;cursor=at;nextCursor=validated.nextCursor;pageNumber=n;state='ready';
  }catch(e){if(current()){orders=[];nextCursor=null;state='unavailable';}else sync();}
  finally{if(current()){busy=false;render();}else if(!disposed)render();}
 }
 function render(){
  const a=sync();if(disposed)return;
  status.textContent=!a?'Entre na sua conta TAMÃO.':state==='idle'?'Consulte os pedidos registrados na sua conta.':state==='loading'?'Consultando seus pedidos…':state==='unavailable'?'Histórico indisponível. Consulte novamente.':orders.length===0?(pageNumber===1?'Nenhum pedido encontrado.':'Não há outros pedidos nesta página.'):'Página '+pageNumber+' • '+orders.length+' pedido(s) nesta página.';
  refreshButton.disabled=!a||busy;more.hidden=!nextCursor;more.disabled=!a||busy;
  rows.replaceChildren();
  for(const o of orders){
   const spec=sectorCommerce===true?studioSectorDeliverySpec(o.productKey):null;
   const name=!spec?'Projetos adicionais':spec.kind==='extra'?'Extra — '+spec.title:(spec.kind==='suite'?'Suíte profissional — ':'Planejador — ')+spec.sector.replaceAll('-',' ');
   const card=el('article'),title=el('h3',name),meta=el('p',new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(o.grossCents/100)+' • '+o.durationDays+' dias');
   const label=el('p',states[o.state]),date=el('p',new Date(o.createdAt).toLocaleString('pt-BR'));
   const open=button('Consultar pedido',async()=>{
    const initial=account(),lease=epoch,guard=()=>!disposed&&!!initial&&account()?.scope===initial.scope&&epoch===lease&&orders.some(r=>r.id===o.id);
    if(!guard()||busy)return;
    try{notice.textContent='';await onOrder(o.id,{sessionGuard:guard,...(sectorCommerce===true?{productKey:o.productKey,grossCents:o.grossCents,state:o.state}:{})});}catch(e){if(guard())notice.textContent='Não foi possível abrir este pedido.';}
   });
   Object.assign(card.style,{border:'1px solid var(--border, #d7dedc)',borderRadius:'14px',padding:'12px',margin:'12px 0',overflowWrap:'anywhere'});
   card.append(title,label,meta,date,open);rows.append(card);
  }
 }
 Object.assign(shell.style,{maxWidth:'640px',margin:'0 auto',padding:'clamp(16px, 4vw, 32px)',boxSizing:'border-box',overflowWrap:'anywhere'});
 Object.assign(controls.style,{display:'flex',flexWrap:'wrap',gap:'8px'});
 controls.append(refreshButton,more);shell.append(el('h2','Meus pedidos Premium'),el('p','Histórico da sua conta. A consulta não cria cobranças nem libera benefícios.'),status,rows,controls,notice);root.append(shell);render();
 return Object.freeze({refresh:render,dispose(){disposed=true;reset();scope='';shell.remove();}});
}
