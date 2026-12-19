// Candidate UI, not mounted in any production route. No synthetic numbers.
import {validateStudioPremiumAdminSummary} from '../supabase/functions/_shared/studio-premium-admin-api-candidate-v1.mjs';
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const integer=new Intl.NumberFormat('pt-BR');
const micro=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:8});
const money=n=>brl.format(n/100);
const microMoney=n=>micro.format(n/100000000);
const date=t=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(t));
const fields=[
 ['Pedidos registrados','orders','orders',integer.format,'Pedidos no período selecionado'],
 ['Total dos pedidos','orders','orderedGrossCents',money,'Não representa recebimento'],
 ['Pagamentos confirmados','orders','confirmedGrossCents',money,'Recebimentos atualmente confirmados'],
 ['Líquido comprovado','orders','historicalVerifiedNetCents',money,'Histórico de comprovações'],
 ['Receita realizada vigente','orders','currentlyRealizedNetCents',money,'Serviço entregue, líquido conferido'],
 ['Realização bloqueada','orders','blockedRealizedNetCents',money,'Histórico excluído da elegibilidade'],
 ['Estornos brutos','orders','reversedGrossCents',money,'Não confundir com líquido'],
 ['Fundo em validação','pool','pendingMicrocents',microMoney,'Ainda indisponível para resgate'],
 ['Fundo sem beneficiários','pool','unallocatedMicrocents',microMoney,'Sem participação elegível na janela'],
 ['Fundo revertido','pool','reversedMicrocents',microMoney,'Histórico de reversões'],
 ['Disponível para saque','pool','availableCents',money,'Resgate do fundo Studio desativado'],
 ['Comissões diretas acumuladas','direct','historicalCents',money,'Histórico bruto de benefícios, inclusive reversões'],
 ['Comissões diretas pendentes','direct','pendingCents',money,'Separadas do fundo coletivo'],
 ['Comissões diretas revertidas','direct','reversedCents',money,'Histórico de estornos e revisões'],
 ['Comissões diretas resgatáveis','direct','availableCents',money,'Resgate de comissão Studio desativado']
];
const queues=[['Aguardando líquido','awaitingRelease'],['Aguardando entrega','awaitingDelivery'],['Período em andamento','awaitingCompletion'],['Aguardando nova conferência','awaitingRecheck'],['Em revisão ou bloqueados','reviewOrBlocked']];
export function mountStudioPremiumAdmin(root,{enabled=false,providerDiagnosticEnabled=false,currentAccount,invoke}={}){
 if(enabled!==true)return Object.freeze({refresh:async()=>{},dispose(){}});
 const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
 const section=el('section',undefined,'card studio-premium-admin');
 section.setAttribute('aria-label','Central financeira Studio Premium');
 Object.assign(section.style,{boxSizing:'border-box',maxWidth:'1240px',margin:'0 auto',padding:'clamp(16px, 3vw, 32px)',borderRadius:'22px',overflowWrap:'anywhere'});
 const heading=el('h2','Central financeira · Studio Premium');
 heading.style.fontSize='clamp(22px, 4vw, 32px)';
 const intro=el('p','Acompanhe as receitas próprias, as etapas de conferência e o fundo coletivo. Valores por data de criação do pedido; não constituem saldo bancário.','muted');
 const controls=el('div'),label=el('label','Período dos pedidos '),select=el('select'),button=el('button','Atualizar consulta');
 for(const days of [7,30,90]){const opt=el('option',days+' dias');opt.value=String(days);select.append(opt);}select.value='30';label.append(select);button.type='button';
 Object.assign(controls.style,{display:'flex',gap:'12px',flexWrap:'wrap',alignItems:'center',margin:'20px 0'});
 controls.append(label,button);
 const status=el('p','Consulta ainda não iniciada.','muted');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const output=el('div');output.hidden=true;
 const grid=el('div');Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:'12px'});
 const values=[];
 for(const [name,group,key,format,hint] of fields){
  const card=el('div');Object.assign(card.style,{padding:'16px',minWidth:'0',border:'1px solid var(--border, #d7dedc)',borderRadius:'16px'});
  const title=el('p',name,'muted'),value=el('p','—'),note=el('p',hint,'muted');
  Object.assign(value.style,{fontSize:'clamp(22px, 4vw, 28px)',fontVariantNumeric:'tabular-nums',fontWeight:'700',margin:'8px 0'});
  card.append(title,value,note);grid.append(card);values.push({group,key,format,value});
 }
 const queueHeading=el('h3','Etapas de conferência'),queueList=el('dl'),queueValues=[];
 for(const [name,key] of queues){const dt=el('dt',name),dd=el('dd','—');dd.style.fontVariantNumeric='tabular-nums';queueList.append(dt,dd);queueValues.push({key,dd});}
 const gatesHeading=el('h3','Controles operacionais'),gates=el('ul'),gateValues=[];
 for(const [key,name] of Object.entries({checkout:'Checkout',delivery:'Entrega',net:'Conciliação do líquido',realization:'Realização financeira',pool:'Fundo coletivo',redemption:'Resgate Studio',directCommission:'Liberação comercial da comissão direta Studio'})){const li=el('li',name+' —');gates.append(li);gateValues.push({key,name,li});}
 const directPolicy=el('p','','muted');directPolicy.setAttribute('role','status');
 output.append(grid,el('h3','Política de comissão direta'),directPolicy,queueHeading,queueList,gatesHeading,gates);
 const diagnostic=el('div'),check=el('button','Verificar conta recebedora'),diagnosticStatus=el('p','Verificação ainda não iniciada.','muted');
 diagnostic.hidden=providerDiagnosticEnabled!==true;check.type='button';diagnosticStatus.setAttribute('role','status');diagnosticStatus.setAttribute('aria-live','polite');
 Object.assign(diagnostic.style,{padding:'16px',margin:'16px 0',border:'1px solid var(--border, #d7dedc)',borderRadius:'16px'});
 check.style.minHeight='44px';diagnostic.append(el('h3','Conta recebedora · Mercado Pago'),el('p','Consulta de identidade, sem gerar Pix ou movimentar dinheiro.','muted'),check,diagnosticStatus);
 section.append(heading,intro,controls,status,diagnostic,output);root.replaceChildren(section);
 let disposed=false,epoch=0,diagnosticEpoch=0;
 function clearDiagnostic(){diagnosticEpoch++;check.disabled=false;diagnosticStatus.textContent='Verificação ainda não iniciada.';}
 function clear(){output.hidden=true;directPolicy.textContent='';for(const x of values)x.value.textContent='—';for(const x of queueValues)x.dd.textContent='—';for(const x of gateValues)x.li.textContent=x.name+' —';}
 const actor=()=>{const a=currentAccount?.();return typeof a?.id==='string'&&['finance','superadmin'].includes(a.role)?a.id:null;};
 async function refresh(){
  if(disposed)return;
  const id=actor(),lease=++epoch,days=Number(select.value);if(id!==seen)clearDiagnostic();seen=id;clear();button.disabled=true;
  if(!id){status.textContent='Acesso restrito à administração financeira.';button.disabled=false;return;}
  status.textContent='Conferindo indicadores…';
  try{
   const payload=await invoke({days},id);
   if(disposed||epoch!==lease)return;
   if(actor()!==id){clear();status.textContent='Sessão alterada. Atualize a consulta.';return;}
   const data=validateStudioPremiumAdminSummary(payload,days);
   if(!data)throw Error('INVALID_SUMMARY');
   for(const x of values)x.value.textContent=x.format(data[x.group][x.key]);
   const p=data.direct.policy;
   directPolicy.textContent=(p.accrualEnabled?'Apuração habilitada':'Apuração desativada')+' · '+(p.configured?'Percentual configurado: '+new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(p.inviterBps/100)+'%':'Percentual não definido')+' · Prazo mínimo: '+p.maturityDays+' dias · '+(p.termsApproved?'Termos registrados':'Termos pendentes')+' · Resgate bloqueado.';
   for(const x of queueValues)x.dd.textContent=integer.format(data.orders[x.key]);
   for(const x of gateValues)x.li.textContent=x.name+': '+(data.controls[x.key]?'Habilitado':'Desativado');
   status.textContent='Pedidos de '+date(data.from)+' até '+date(data.to)+' (horário de Brasília).';
   output.hidden=false;
  }catch{if(!disposed&&epoch===lease){clear();status.textContent='Não foi possível confirmar os indicadores. Atualize a consulta.';}}
  finally{if(!disposed&&epoch===lease){button.disabled=false;}}
 }
 async function checkProvider(){
  if(disposed||providerDiagnosticEnabled!==true||check.disabled)return;
  const id=actor();if(id!==seen){seen=id;epoch++;clear();button.disabled=false;clearDiagnostic();status.textContent='Sessão alterada. Atualize a consulta.';}
  if(!id){diagnosticStatus.textContent='Acesso restrito à administração financeira.';return;}
  const lease=++diagnosticEpoch;check.disabled=true;diagnosticStatus.textContent='Conferindo identidade da conta…';
  try{
   const r=await invoke({days:1,action:'provider-readiness'},id);
   if(disposed||diagnosticEpoch!==lease||actor()!==id)return;
   if(!r||Object.keys(r).length!==4||r.source!=='studio_premium_provider_readiness_v1'||r.readOnly!==true||r.moneyMoved!==false||!['verified','disabled','review'].includes(r.state))throw Error('INVALID_DIAGNOSTIC');
   diagnosticStatus.textContent={verified:'Identidade da conta confirmada. Isso não homologa cobranças, tarifas ou liquidação.',disabled:'Verificação desativada.',review:'Identidade não confirmada. Revise a configuração antes de vender.'}[r.state];
  }catch{if(!disposed&&diagnosticEpoch===lease&&actor()===id)diagnosticStatus.textContent='Não foi possível confirmar a conta recebedora.';}
  finally{if(!disposed&&diagnosticEpoch===lease)check.disabled=false;}
 }
 check.addEventListener('click',checkProvider);button.addEventListener('click',refresh);select.addEventListener('change',refresh);
 // Host must call refresh on identity/role change; also clear immediately
 // when the next frame observes a changed account, without any network polling.
 let seen=actor();
 function identityChanged(){const id=actor();if(id!==seen){seen=id;epoch++;clear();clearDiagnostic();button.disabled=false;status.textContent='Sessão alterada. Atualize a consulta.';}}
 const timer=setInterval(identityChanged,250);
 return Object.freeze({refresh,identityChanged,dispose(){if(disposed)return;disposed=true;epoch++;clearInterval(timer);clearDiagnostic();clear();section.remove();}});
}
