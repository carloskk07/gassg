// Studio moderation workspace: only the existing verified Admin identity and
// canonical publication RPC decide authority. No private draft read or storage.
import {validateDocument} from './studio-document-v1.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugOk=s=>typeof s==='string'&&s.length>=4&&s.length<=48&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const error=code=>Object.assign(Error(code),{code});
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const reasons=Object.freeze({fraud:'Golpe ou fraude',harassment:'Assédio ou discriminação',privacy:'Exposição de dados pessoais',illegal:'Conteúdo ilegal ou perigoso',other:'Outro conteúdo inadequado'});
function queue(response,mode){
 if(!exact(response,['source','items'])||response.source!==(mode==='reports'?'studio_publication_reports_v1':'studio_publication_queue_v1')||!Array.isArray(response.items)||response.items.length>25)throw error('INVALID_RESPONSE');
 const seen=new Set();
 return response.items.map(x=>{
  if(!exact(x,['documentId','slug','revision','snapshotRevision','document','submittedAt',...(mode==='reports'?['reasons']:[])])||(mode==='reports'&&(!Array.isArray(x.reasons)||x.reasons.length<1||x.reasons.length>5||new Set(x.reasons).size!==x.reasons.length||x.reasons.some(r=>!Object.hasOwn(reasons,r))))||!UUID.test(x.documentId||'')||seen.has(x.documentId)||!slugOk(x.slug)||!Number.isSafeInteger(x.revision)||!Number.isSafeInteger(x.snapshotRevision)||x.snapshotRevision<1||x.snapshotRevision>=x.revision||typeof x.submittedAt!=='string'||!Number.isFinite(Date.parse(x.submittedAt)))throw error('INVALID_RESPONSE');
  seen.add(x.documentId);return {...x,document:validateDocument(x.document)};
 });
}
export function createStudioModerationController({currentAdmin,invoke,requestId,onChange=()=>{}}){
 let owner=null,epoch=0,items=null,busy=false,pending=null,message='',mode='queue';
 const actor=()=>{const a=currentAdmin();return a?.role==='superadmin'&&a.verified===true&&UUID.test(a.id||'')?a.id:null;};
 const state=()=>({items:items===null?null:structuredClone(items),busy,mode,pending:pending?{action:pending.action,documentId:pending.documentId}:null,message});
 const emit=()=>onChange(state());
 function reset(){epoch++;owner=null;items=null;busy=false;pending=null;message='';emit();}
 function sync(){if(owner&&actor()!==owner)reset();}
 function begin(){sync();const a=actor();if(!a)throw error('ADMIN_ACCESS_DENIED');if(busy)throw error('BUSY');owner=a;busy=true;message='';const seq=++epoch;emit();return ()=>owner===a&&actor()===a&&epoch===seq;}
 async function load(nextMode='queue'){if(pending)throw error('RETRY_PENDING');if(!['queue','reports'].includes(nextMode))throw error('INVALID_ACTION');const guard=begin();mode=nextMode;items=null;emit();try{
  const data=await invoke({action:mode},{sessionGuard:guard});if(!guard())throw error('ACCOUNT_CHANGED');
  items=queue(data,mode);message=items.length?'Fila atualizada.':mode==='reports'?'Nenhuma denúncia aberta para páginas publicadas.':'Nenhuma criação aguardando análise.';
 }catch(e){if(guard()){items=null;message='Não foi possível consultar a fila.';}throw e;}
 finally{if(guard()){busy=false;emit();}}
 return state();}
 async function send(body){const guard=begin();pending=body;emit();try{
  const res=await invoke(body,{sessionGuard:guard});if(!guard())throw error('ACCOUNT_CHANGED');
  const p=res?.publication;
  const desired={approve:'approved',reject:'rejected',block:'blocked',dismiss_reports:'approved'}[body.action];
  if(res?.source!=='studio_publication_v1'||!exact(p,['documentId','slug','revision','status','snapshotRevision'])||p.documentId!==body.documentId||p.revision!==body.expectedRevision+1||p.status!==desired||!slugOk(p.slug)||p.snapshotRevision!==(['approve','dismiss_reports'].includes(body.action)?body.snapshotRevision:null))throw error('INVALID_RESPONSE');
  pending=null;items=null;message='Decisão confirmada. Atualize a fila para continuar.';
 }catch(e){if(guard()){
  if([400,401,403,404,409,413].includes(e?.status)){pending=null;items=null;message='Decisão não confirmada. Atualize a fila antes de continuar.';}
  else message='Resposta não confirmada. Repita a mesma decisão, sem gerar outra solicitação.';
 }throw e;}finally{if(guard()){busy=false;emit();}}return state();}
 async function decide(id,action){
  sync();if(pending)throw error('RETRY_PENDING');
  if(!(mode==='reports'?['dismiss_reports','block']:['approve','reject','block']).includes(action))throw error('INVALID_ACTION');
  const item=items?.find(x=>x.documentId===id);if(!item)throw error('REVIEW_STALE');
  const key=requestId();if(!UUID.test(key))throw error('INVALID_REQUEST_ID');
  const body={action,documentId:id,requestId:key,expectedRevision:item.revision};
  if(action!=='block')body.snapshotRevision=item.snapshotRevision;
  return send(body);
 }
 async function retry(){sync();if(!pending)throw error('NO_RETRY');return send(pending);}
 return Object.freeze({load,decide,retry,reset,sync,getState:()=>{sync();return state();}});
}
export function mountStudioModeration(root,options){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn)=>{const n=el('button',text,'secondary');n.type='button';n.addEventListener('click',fn);return n;};
 let disposed=false;
 const heading=el('h2','Moderação de páginas pessoais'),status=el('p','','notice'),list=el('div');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const c=createStudioModerationController({...options,onChange:s=>{if(!disposed)paint(s);}});
 const run=fn=>()=>{Promise.resolve().then(fn).catch(()=>{});};
 const refresh=button('Criações em análise',run(()=>c.load('queue'))),reportsButton=button('Denúncias abertas',run(()=>c.load('reports'))),retry=button('Repetir a mesma decisão',run(()=>c.retry()));
 const toolbar=el('div',undefined,'actions');toolbar.append(refresh,reportsButton,retry);
 function paint(s){
  refresh.disabled=reportsButton.disabled=s.busy||!!s.pending;refresh.setAttribute('aria-pressed',String(s.mode==='queue'));reportsButton.setAttribute('aria-pressed',String(s.mode==='reports'));retry.hidden=!s.pending;retry.disabled=s.busy;
  status.textContent=s.busy?'Consultando o servidor…':s.message||'Consulte as criações enviadas voluntariamente pelos participantes.';
  list.replaceChildren();
  if(!s.items)return;
  list.append(el('p',s.items.length+' criação(ões) nesta consulta • até 25 por vez','muted'));
  for(const item of s.items){
   const card=el('article',undefined,'card');card.style.overflowWrap='anywhere';
   const d=item.document;
   card.append(el('h3',d.title),el('p',d.subtitle),el('p','/criacao/'+item.slug+'/ • versão '+item.snapshotRevision,'muted'));
   card.append(el('p',(s.mode==='reports'?'Primeira denúncia: ':'Enviada: ')+new Date(item.submittedAt).toLocaleString('pt-BR'),'muted'));
   if(s.mode==='reports')card.append(el('p','Motivos sinalizados (não são acusações verificadas): '+item.reasons.map(r=>reasons[r]).join(' • '),'notice'));
   for(const b of d.blocks){
    const section=el('div',undefined,'card flat');
    if(b.type==='text')section.append(el('strong',b.heading),el('p',b.body));
    else section.append(el('strong',b.label),el('p',b.url)); // plain text: never navigate to user links in Admin
    card.append(section);
   }
   const actions=el('div',undefined,'actions');
   for(const [action,label,question] of (s.mode==='reports'?[['dismiss_reports','Encerrar denúncias','Após revisar a versão publicada, encerrar os motivos sinalizados e manter a página no ar?'],['block','Bloquear publicação','Bloquear a página e futuras publicações desta conta?']]:[['approve','Aprovar versão','Aprovar somente esta versão para publicação?'],['reject','Rejeitar','Rejeitar esta versão e manter a criação privada?'],['block','Bloquear publicação','Bloquear a publicação desta conta, inclusive após recriar o projeto?']])){
    const b=button(label,run(async()=>{if(options.confirmDecision(question))await c.decide(item.documentId,action);}));
    b.disabled=s.busy||!!s.pending;actions.append(b);
   }
   card.append(actions);list.append(card);
  }
 }
 root.replaceChildren(el('p','TAMÃO STUDIO • GOVERNANÇA','eyebrow'),heading,el('p','Analise o conteúdo exato enviado. Nenhum rascunho privado é exibido, e nenhuma decisão ocorre automaticamente.','muted'),toolbar,status,list);
 paint(c.getState());
 return {sync:()=>c.sync(),dispose(){disposed=true;c.reset();root.replaceChildren();}};
}
