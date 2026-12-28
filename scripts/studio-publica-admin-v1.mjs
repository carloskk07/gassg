// Loaded only after a confirmed superadmin opens the hosting review queue.
import {publicationDocument,renderPublica} from './studio-publica-document-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>0;
const reportReasons={fraud:'Suspeita de fraude',privacy:'Privacidade',harassment:'Assédio',illegal:'Conteúdo ilegal',other:'Outro motivo'};
const decisions={approve:'Aprovar esta versão',reject:'Recusar esta versão',block:'Bloquear página',resolve:'Encerrar denúncias'};
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function validatePage(p){
 if(!uuid(p?.id)||!integer(p.revision)||!['active','withdrawn'].includes(p.status)||typeof p.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)||p.slug.length>48)throw Error('INVALID');
 for(const v of [p.pendingRevision,p.approvedRevision])if(v!==null&&(!integer(v)||v>p.revision))throw Error('INVALID');
 return p;
}
function validateRow(p){
 validatePage(p);
 if(!Array.isArray(p.reports)||p.reports.length>5||!p.reports.every(x=>Object.hasOwn(reportReasons,x?.reason)&&integer(x.count))||
   (p.reports.length?(!p.approvedRevision||typeof p.reportKey!=='string'||!/^[a-f0-9]{64}$/.test(p.reportKey)):p.reportKey!==null))throw Error('INVALID');
 return p;
}
function preview(doc,label){
 const canonical=publicationDocument(doc),frame=make('iframe');
 frame.title=label;frame.setAttribute('sandbox','');frame.referrerPolicy='no-referrer';
 frame.srcdoc=renderPublica(canonical,{hosted:true}).replace(/<a\s[^>]*>/gi,'<span>').replaceAll('</a>','</span>');
 const card=make('section',undefined,'tpr-version');card.append(make('h4',label),frame);
 // Inspect destinations as text. The preview cannot navigate or open a link.
 const c=canonical.content;
 const destinations=[c.page?.contact,...(c.items||[]).map(i=>i.link),...(c.blocks||[]).map(i=>i.url)].filter(Boolean);
 if(destinations.length){
  const urls=make('details');urls.append(make('summary','Destinos dos links'));
  for(const url of new Set(destinations))urls.append(make('p',url));
  card.append(urls);
 }
 return card;
}
export function mountPublicaAdmin(root,{currentAdmin,invoke,confirmDecision=message=>confirm(message),requestId=()=>crypto.randomUUID()}){
 const who=currentAdmin();let disposed=false,busy=false,epoch=0,selected=null,rows=[];
 const valid=()=>{const a=currentAdmin();return !disposed&&root.isConnected&&uuid(who?.id)&&a?.id===who.id&&a.verified===true&&a.role==='superadmin';};
 const header=make('div',undefined,'tpr-head'),notice=make('p','','tpr-note'),layout=make('div',undefined,'tpr-layout'),list=make('div',undefined,'tpr-list'),body=make('section',undefined,'tpr-detail');
 notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 const clear=()=>{for(const frame of body.querySelectorAll('iframe'))frame.srcdoc='';body.replaceChildren();selected=null;};
 const dispose=()=>{disposed=true;epoch++;clear();rows=[];root.replaceChildren();};
 const sync=()=>{if(!valid())dispose();};
 if(!valid()){dispose();return {dispose,sync};}
 const call=async payload=>{
  const lease=epoch,sessionGuard=()=>lease===epoch&&valid();
  if(!sessionGuard())throw Error('STALE');
  const data=await invoke(payload,{sessionGuard});
  if(!sessionGuard())throw Error('STALE');
  if(!data||data.error)throw Error('UNAVAILABLE');
  return data;
 };
 async function run(fn){
  if(!valid()){dispose();return;}if(busy)return;
  busy=true;root.setAttribute('aria-busy','true');
  for(const b of root.querySelectorAll('button'))b.disabled=true;
  try{await fn();}
  catch(e){
   if(!valid()||e?.status===401||e?.status===403){dispose();return;}
   clear();list.replaceChildren();rows=[];
   notice.textContent=e?.status===409||e?.message==='STALE'?'A versão ou as denúncias mudaram. Atualize a fila e confira novamente.':'Não foi possível confirmar a operação. Atualize a fila antes de tentar de novo.';
  }finally{
   busy=false;root.removeAttribute('aria-busy');
   for(const b of root.querySelectorAll('button'))b.disabled=false;
   sync();
  }
 }
 const button=(label,fn,cls='secondary')=>{const n=make('button',label,cls);n.type='button';n.addEventListener('click',()=>run(fn));return n;};
 function paintList(){
  list.replaceChildren();
  for(const row of rows){
   const buttonRow=button('',()=>open(row),'tpr-row');
   const count=row.reports.reduce((s,x)=>s+x.count,0);
   const label=[row.reviewPaid?'Pix confirmado · primeira publicação':row.pendingRevision?'Versão para revisar':'',count?count+(count===1?' denúncia':' denúncias'):''].filter(Boolean).join(' · ');
   buttonRow.append(make('strong',row.slug),make('small',label));buttonRow.setAttribute('aria-pressed',String(selected?.id===row.id));list.append(buttonRow);
  }
 }
 async function refresh(message=''){
  epoch++;clear();list.replaceChildren();rows=[];notice.textContent='Consultando fila…';
  const result=await call({action:'queue'});
  if(!Array.isArray(result.pages)||result.pages.length>25)throw Error('INVALID');
  rows=result.pages.map(validateRow);paintList();
  const refunds=Array.isArray(result.refunds)?result.refunds.slice(0,25):[];
  if(refunds.length){
   const attention=make('section',undefined,'tpr-reports');
   attention.append(make('strong','Estornos de hospedagem em acompanhamento'));
   for(const r of refunds){
    if(!uuid(r?.orderId)||![290,690,2490].includes(r.grossCents)||!['queued','requested','review'].includes(r.state))continue;
    const state=r.state==='review'?'Conferir saldo e devolução no Mercado Pago':r.state==='queued'?'Em processamento':'Aguardando confirmação';
    attention.append(make('p',state+' · R$ '+(r.grossCents/100).toFixed(2).replace('.',',')+' · Pedido '+r.orderId));
   }
   attention.append(make('small','Antes de qualquer ação manual, confira a devolução no pagamento original. Não envie outro Pix.'));
   list.prepend(attention);
  }
  notice.textContent=message+(rows.length?(rows.length===25?'Exibindo as 25 primeiras páginas.':'Selecione uma página para conferir o conteúdo.'):'Nenhuma página pendente de revisão.');
 }
 async function open(row){
  epoch++;clear();notice.textContent='Carregando as versões…';
  const detail=await call({action:'review-detail',pageId:row.id});
  const page=validatePage(detail.page);
  if(['id','revision','slug','pendingRevision','approvedRevision','status'].some(k=>page[k]!==row[k])||
     !!detail.pending!==!!row.pendingRevision||!!detail.approved!==!!row.approvedRevision)throw Error('STALE');
  const content=make('div',undefined,'tpr-versions'),actions=make('div',undefined,'tpr-actions');
  selected=row;paintList();
  body.append(make('h3',row.slug));
  if(row.reviewPaid===true)body.append(make('p','Primeira hospedagem paga. Ao aprovar, você libera a página pelo período integral. Recusar ou bloquear solicita a devolução integral do Pix.'));
  else if(row.approvedRevision&&row.pendingRevision)body.append(make('p','Atualização sem nova cobrança. Recusá-la mantém a versão aprovada e o prazo contratado.'));
  if(row.reports.length){
   const reports=make('div',undefined,'tpr-reports');
   reports.append(make('strong','Denúncias da versão aprovada'));
   for(const r of row.reports)reports.append(make('p',reportReasons[r.reason]+' · '+r.count));
   body.append(reports);
  }
  if(detail.approved)content.append(preview(detail.approved,'Versão aprovada'));
  if(detail.pending)content.append(preview(detail.pending,'Versão enviada para análise'));
  for(const key of [row.reports.length?'resolve':null,row.pendingRevision&&!row.reports.length?'approve':null,row.pendingRevision?'reject':null,'block'].filter(Boolean)){
   actions.append(button(decisions[key],()=>decide(row,key),key==='approve'?'primary':key==='block'?'tpr-block':'secondary'));
  }
  body.append(content,actions);
  notice.textContent=row.reports.length?'Confira as denúncias antes de aprovar uma atualização.':'Confira o conteúdo e os destinos dos links antes de decidir.';
 }
 async function decide(row,action){
  if(selected!==row||!rows.includes(row))throw Error('STALE');
  const msg={approve:'Aprovar a versão enviada? A exibição pública depende de uma hospedagem válida.',reject:'Recusar o envio? A versão aprovada será preservada.',block:'Bloquear esta página? Ela sairá do ar e a alteração pendente será descartada.',resolve:'Encerrar as denúncias revisadas e manter a página disponível?'};
  if(row.reviewPaid===true){
   msg.approve='Publicar agora e iniciar a vigência integral da hospedagem paga?';
   msg.reject='Recusar e solicitar imediatamente a devolução integral do Pix?';
   msg.block='Bloquear esta página e solicitar a devolução integral do Pix?';
  }
  if(!await confirmDecision(row.slug+' — '+msg[action])||!valid())return;
  const payload={action,pageId:row.id,requestId:requestId(),expectedRevision:row.revision};
  if(action==='resolve')Object.assign(payload,{snapshotRevision:row.approvedRevision,reportKey:row.reportKey});
  else if(action!=='block')payload.snapshotRevision=row.pendingRevision;
  const reply=await call(payload);
  if(reply.id!==row.id||reply.revision!==row.revision+(action==='resolve'?0:1)||
   (action==='block'&&reply.status!=='blocked')||(action==='approve'&&reply.approvedRevision!==row.pendingRevision)||
   (action==='reject'&&reply.pendingRevision!==null))throw Error('STALE');
  if(row.reviewPaid===true&&['block','reject'].includes(action)){
   await refresh('Decisão registrada. A devolução integral entrou na fila de estorno. ');return;
  }
  await refresh(({approve:'Versão aprovada.',reject:'Envio recusado.',block:'Página bloqueada.',resolve:'Denúncias encerradas.'})[action]+' ');
 }
 header.append(make('h2','Hospedagem de páginas'),button('Atualizar fila',()=>refresh()));
 layout.append(list,body);root.classList.add('tpr');root.replaceChildren(header,notice,layout);
 run(()=>refresh());
 return {dispose,sync,refresh:()=>run(()=>refresh())};
}
