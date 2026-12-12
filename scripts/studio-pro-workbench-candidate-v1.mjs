// Closed-by-default internal workbench; no grant, checkout, offer or hosted storage.
import {prepareStudioPurchaseSnapshot} from './studio-sector-purchase-snapshot-candidate-v1.mjs';
import {mountStudioSectorPurchase} from './studio-sector-purchase-journey-candidate-v1.mjs';
import {mountStudioBusinessKitCandidate} from './studio-business-kit-workspace-candidate-v1.mjs';
import {mountStudioSpecializedKitsCandidate} from './studio-specialized-kits-workspace-candidate-v1.mjs';
import {mountStudioCampaignFactoryCandidate} from './studio-campaign-factory-workspace-candidate-v1.mjs';
import {mountStudioEditorialCandidate} from './studio-editorial-workspace-candidate-v1.mjs';
const el=(tag,t,a={})=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));return n;};
const button=(t,f)=>{const n=el('button',t,{type:'button'});n.addEventListener('click',f);return n;};
const products=Object.freeze([
 Object.freeze({id:'suites',title:'Suítes profissionais',desc:'50 segmentos · marca, orçamento, financeiro e planejamento',mount:(root,opts)=>mountStudioBusinessKitCandidate(root,{...opts,suiteMode:true})}),
 Object.freeze({id:'empresa',title:'Minha Empresa Pro',desc:'Identidade, divulgação e orçamento em três pacotes',mount:mountStudioBusinessKitCandidate}),
 Object.freeze({id:'planejamento',title:'Planejadores Pro',desc:'50 atividades com cálculos e relatórios independentes',mount:mountStudioSpecializedKitsCandidate}),
 Object.freeze({id:'campanhas',title:'Fábrica de Campanhas',desc:'50 segmentos · PNG, SVG, panfleto e legenda',mount:mountStudioCampaignFactoryCandidate}),
 Object.freeze({id:'editorial',title:'Central Editorial Pro',desc:'Calendários de 7 ou 30 dias e produção semanal de conteúdo',mount:mountStudioEditorialCandidate})
]);
const inactive=Object.freeze({mounted:false,refresh(){},hasUnsaved:()=>false,dispose(){}});
const identity=a=>a?.verified===true&&typeof a.id==='string'&&a.id&&typeof a.sessionKey==='string'&&a.sessionKey?JSON.stringify([a.id,a.sessionKey]):'';
function download(blob,name){const u=URL.createObjectURL(blob),a=el('a',null,{href:u,download:name});document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}}
export function mountStudioProWorkbench(root,{enabled=false,available,currentAccount,confirmDiscard=()=>false,save=download,commerce=null}={}){
 if(enabled!==true||!root?.isConnected||available?.()!==true)return inactive;
 const scope=identity(currentAccount?.());if(!scope||typeof save!=='function')return inactive;
 let closed=false,active=null,purchase=null,selected='',dirty=false,purchaseEpoch=0;
 const shell=el('section',null,{class:'bk-shell bk-workbench','aria-label':'Central Pro — ambiente interno'}),hero=el('header',null,{class:'bk-hero'});hero.append(el('p','TAMÃO STUDIO · CENTRAL PROFISSIONAL',{class:'bk-kicker'}),el('h2','Sua central de produção'),el('p','Escolha uma solução e produza seus materiais no dispositivo.'));
 const note=el('p','Ambiente interno de validação. Não representa uma oferta comercial nem libera benefícios pagos.',{class:'bk-note'}),grid=el('div',null,{class:'bk-workbench-grid'}),status=el('p',null,{role:'status','aria-live':'polite'}),host=el('div',null,{class:'bk-workbench-host'});
 const purchaseHost=el('div',null,{class:'bk-workbench-purchase'});shell.append(hero,note,grid,status,host,purchaseHost);root.append(shell);
 const current=()=>!closed&&root.isConnected&&shell.isConnected&&available?.()===true&&identity(currentAccount?.())===scope;
 function dispose(){if(closed)return;closed=true;purchaseEpoch++;purchase?.dispose();purchase=null;active?.dispose();active=null;dirty=false;shell.remove();}
 function guardedSave(blob,name){if(!current())throw Error('ACCOUNT_CHANGED');save(blob,name);}
 const commerceReady=()=>commerce?.enabled===true&&typeof commerce.liveInvoke==='function'&&typeof commerce.resolveTerms==='function'&&typeof commerce.confirmAction==='function'&&typeof commerce.requestId==='function';
 async function openPurchase(kind,input,lease){
  if(!current()||!commerceReady()||lease?.current?.()!==true)throw Error('ACCOUNT_CHANGED');
  if(purchase?.hasUnsaved()===true)throw Error('RECOVER_CURRENT_ORDER');
  const stamp=++purchaseEpoch,snapshot=await prepareStudioPurchaseSnapshot(kind,input);
  if(!current()||stamp!==purchaseEpoch||lease.current()!==true)throw Error('ACCOUNT_CHANGED');
  if(purchase?.hasUnsaved()===true)throw Error('RECOVER_CURRENT_ORDER');
  purchase?.dispose();purchase=null;purchaseHost.replaceChildren();
  // The reviewed snapshot is frozen independently of later editor changes.
  // No paid output is exposed by this local preflight.
  const intro=el('p','A compra corresponde aos dados conferidos neste momento. Alterações posteriores no editor não modificam este pedido.',{class:'bk-note'});purchaseHost.append(intro);
  purchase=mountStudioSectorPurchase(purchaseHost,{enabled:true,issuanceEnabled:commerce.issuanceEnabled===true,productKey:snapshot.productKey,available:current,currentAccount,liveInvoke:commerce.liveInvoke,resolveTerms:commerce.resolveTerms,requestId:commerce.requestId,confirmAction:commerce.confirmAction,getValidatedInput:()=>{if(!current()||stamp!==purchaseEpoch)throw Error('ACCOUNT_CHANGED');return structuredClone(snapshot.input);},save:guardedSave});
  if(!purchase.mounted){purchase=null;purchaseHost.replaceChildren();throw Error('PURCHASE_UNAVAILABLE');}
  purchaseHost.scrollIntoView({block:'nearest'});
 }
 const controls=new Map();
 function update(){for(const [id,b] of controls)b.setAttribute('aria-pressed',String(id===selected));}
 function open(product){if(!current()){dispose();return;}if(selected===product.id)return;if(purchase?.hasUnsaved()===true){status.textContent='Conclua ou recupere o pedido atual antes de trocar de ferramenta.';return;}if(dirty&&!confirmDiscard('Trocar de ferramenta e descartar os dados locais atuais?'))return;if(!current()){dispose();return;}purchaseEpoch++;purchase?.dispose();purchase=null;purchaseHost.replaceChildren();active?.dispose();active=null;host.replaceChildren();dirty=false;selected='';try{const next=product.mount(host,{enabled:true,save:guardedSave,onPurchase:commerceReady()&&['suites','planejamento'].includes(product.id)?openPurchase:undefined});if(!current()){next.dispose();dispose();return;}if(!next.mounted)throw Error('MOUNT_FAILED');active=next;selected=product.id;status.textContent=product.title+' aberto.';update();}catch{host.replaceChildren();status.textContent='Não foi possível abrir a ferramenta.';update();}}
 // Conservative dirty guard: even row additions and other button edits count.
 const mark=()=>{if(!current()){dispose();return;}if(active)dirty=true;};
 for(const event of ['input','change','click','submit'])host.addEventListener(event,mark,true);
 for(const p of products){const card=el('article',null,{class:'bk-panel'}),b=button('Abrir '+p.title,()=>open(p));controls.set(p.id,b);card.append(el('h3',p.title),el('p',p.desc),b);grid.append(card);}update();
 return Object.freeze({mounted:true,refresh(){if(!current())dispose();else purchase?.refresh();},hasUnsaved:()=>current()&&(dirty||purchase?.hasUnsaved()===true),dispose});
}
