// Candidate DOM surface; no route or activation in the official portal.
// The mount is explicitly gated and must be wired to a verified session.
import {createExtraWorkspace} from './studio-extra-workspace-candidate.mjs';
import {THEME_KEYS,MAX_BLOCKS,validateDocument} from './studio-document-v1.mjs';
export function mountExtraWorkspace(root,{currentAccount,invoke,requestId,enabled=false,confirmAction=()=>false,downloadHtml}){
 if(enabled!==true)return {refresh(){},hasUnsaved:()=>false,dispose(){}};
 const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
 const button=(txt,fn)=>{const e=el('button',txt);e.type='button';e.addEventListener('click',fn);return e;};
 const shell=el('section',undefined,'studio-extra-workspace'),list=el('section',undefined,'card'),editor=el('section',undefined,'card'),notice=el('p','','notice');
 notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 const grid=el('div',undefined,'studio-account-grid');Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:'20px',alignItems:'start'});
 for(const panel of [list,editor])Object.assign(panel.style,{minWidth:'0',overflowWrap:'anywhere'});
 const summary=el('p','','muted'),inventory=el('p','','muted'),rows=el('div'),fields=el('div'),actions=el('div',undefined,'actions');
 inventory.setAttribute('role','status');inventory.setAttribute('aria-live','polite');
 let disposed=false,lastRender='',lastIdentity='',lastStructure='',c;
 const errors={STUDIO_EXTRA_ACCESS_REQUIRED:'A edição adicional não está disponível. Seus arquivos continuam acessíveis.',STUDIO_EXTRA_REVISION_CONFLICT:'Há uma versão mais recente. Exporte seu conteúdo antes de recarregar.',STUDIO_EXTRA_CAPACITY:'Limite de projetos atingido.',DISCARD_REQUIRED:'Confirme antes de descartar alterações.',LOGIN_REQUIRED:'Entre na sua conta TAMÃO.',UNAVAILABLE:'Não foi possível confirmar. Confira sua conexão.'};
 const sessionScope=()=>{const a=currentAccount();return a?.verified===true&&typeof a.sessionKey==='string'?JSON.stringify([a.id,a.sessionKey]):'';};
 async function task(fn){const scope=sessionScope();try{notice.textContent='';await fn();}catch(e){if(!disposed&&scope&&sessionScope()===scope&&e?.code!=='ACCOUNT_CHANGED')notice.textContent=errors[e?.code]||'Não foi possível concluir a operação.';}}
 const reload=button('Atualizar projetos',()=>task(()=>c.list()));
 const create=button('Novo projeto',()=>task(()=>c.newProject({discard:!c.getState().dirty&&!c.getState().hasRetry||confirmAction('Descartar as alterações locais?')})));
 // A confirmed save/delete is distinct from the follow-up list. Never
 // describe a failed refresh as a failed mutation or query a new login.
 async function updateInventoryAfter(action){
  const scope=sessionScope();await action();
  if(disposed||!scope||sessionScope()!==scope)return;
  try{await c.list();}catch(e){
   if(!disposed&&sessionScope()===scope&&e?.code!=='ACCOUNT_CHANGED')notice.textContent='Operação confirmada. Não foi possível atualizar a lista de projetos. Use Atualizar projetos.';
  }
 }
 const save=button('Salvar na conta',()=>task(()=>updateInventoryAfter(()=>c.save())));
 const retry=button('Repetir a mesma solicitação',()=>task(()=>updateInventoryAfter(()=>c.replay())));
 const remove=button('Excluir projeto',()=>task(async()=>{if(confirmAction('Excluir definitivamente este projeto privado?'))await updateInventoryAfter(()=>c.remove({confirmDelete:true}));}));
 const exportBtn=button('Exportar HTML',()=>task(()=>downloadHtml(c.exportHtml())));
 function field(label,value,max,handler,area=false){const wrap=el('label',undefined,'input-wrap'),input=el(area?'textarea':'input');input.value=value;input.maxLength=max;input.autocomplete='off';input.addEventListener('input',()=>handler(input.value));wrap.append(el('span',label),input);return wrap;}
 function edit(fn){const d=c.getState().draft;fn(d);try{c.edit(d);}catch(e){notice.textContent=errors[e?.code]||'Editor indisponível.';}}
 function render(s){
  if(disposed)return;
  const locked=s.busy||s.hasRetry||s.error==='STUDIO_EXTRA_REVISION_CONFLICT';
  summary.textContent=!s.actor?'Acesse sua conta para consultar os projetos.':s.busy?'Processando…':s.hasRetry?'Solicitação sem confirmação. Repita a mesma operação.':s.dirty?'Alterações não salvas.':s.page?'Versão '+s.page.revision+' salva.':'Projetos privados, independentes da criação gratuita.';
  const full=s.inventory==='confirmed'&&s.projects.length>=4;
  inventory.textContent=!s.actor?'':s.inventory==='loading'?'Consultando projetos…':s.inventory==='unavailable'?'Lista indisponível. Atualize para consultar seus projetos.':s.inventory==='confirmed'?(s.projects.length===0?'Nenhum projeto adicional salvo.':s.projects.length+' de até 4 projetos adicionais salvos.'):'Lista ainda não consultada. Use Atualizar projetos.';
  if(full)inventory.textContent+=' Capacidade ocupada. A confirmação final sempre pertence ao servidor.';
  reload.disabled=!s.actor||s.busy||s.hasRetry;create.disabled=!s.actor||locked||full;editor.hidden=!s.actor||!s.loaded;
  const valid=(()=>{try{validateDocument(s.draft);return true;}catch{return false;}})();
  save.disabled=locked||!s.dirty||!valid;retry.hidden=!s.hasRetry;retry.disabled=s.busy;remove.hidden=!s.page;remove.disabled=locked;exportBtn.disabled=s.busy||!s.loaded||!valid||typeof downloadHtml!=='function';
  rows.replaceChildren();for(const p of s.projects){const b=button(p.title,()=>task(()=>c.open(p.id,{discard:!c.getState().dirty&&!c.getState().hasRetry||confirmAction('Descartar as alterações locais?')})));b.className='studio-model-option';b.disabled=s.busy;b.append(el('small','Versão '+p.revision));rows.append(b);}
  const identity=JSON.stringify([sessionScope(),s.actor,s.page?.id,s.page?.revision,s.loaded]);
  const changedIdentity=identity!==lastIdentity;lastIdentity=identity;
  if(changedIdentity)notice.textContent='';
  const structure=JSON.stringify(s.draft.blocks.map(b=>b.type));
  const changedStructure=structure!==lastStructure;lastStructure=structure;
  const sig=JSON.stringify([identity,s.draft]);
  // Retain focus during ordinary input. Rebuild only when opening, switching,
  // reordering, adding/removing, or receiving an authoritative document.
  if(sig!==lastRender){lastRender=sig;const active=document.activeElement;if(changedIdentity||changedStructure||!fields.contains(active)||active.tagName==='BUTTON'||active.tagName==='SELECT'){
   fields.replaceChildren(field('Título',s.draft.title,90,v=>edit(d=>{d.title=v;})),field('Apresentação',s.draft.subtitle,180,v=>edit(d=>{d.subtitle=v;}),true));
   const label=el('label',undefined,'input-wrap'),select=el('select');for(const key of THEME_KEYS){const opt=el('option',({forest:'Verde elegante',midnight:'Noite premium',sand:'Editorial natural',ocean:'Azul contemporâneo'})[key]);opt.value=key;select.append(opt);}select.value=s.draft.theme;select.addEventListener('change',()=>edit(d=>{d.theme=select.value;}));label.append(el('span','Estilo'),select);fields.append(label);
   s.draft.blocks.forEach((b,i)=>{const card=el('fieldset',undefined,'card flat');card.append(el('legend',(i+1)+'. '+(b.type==='text'?'Texto':'Link')));for(const [k,l,m,area] of b.type==='text'?[['heading','Título',90],['body','Texto',700,true]]:[['label','Nome do link',90],['url','Endereço HTTPS',500]])card.append(field(l,b[k],m,v=>edit(d=>{d.blocks[i][k]=v;}),area));card.append(button('Remover bloco',()=>edit(d=>d.blocks.splice(i,1))));fields.append(card);});
   if(s.draft.blocks.length<MAX_BLOCKS)fields.append(button('+ Texto',()=>edit(d=>d.blocks.push({type:'text',heading:'',body:''}))),button('+ Link',()=>edit(d=>d.blocks.push({type:'link',label:'',url:''}))));
  }}
  fields.querySelectorAll('input,textarea,select,button').forEach(x=>x.disabled=locked);
 }
 list.append(el('h3','Meus projetos'),summary,inventory,reload,create,rows);editor.append(el('h3','Editor privado'),fields,actions);actions.append(save,retry,exportBtn,remove);
 grid.append(list,editor);shell.append(el('h2','Seu espaço de criação'),el('p','Organize suas ideias e mantenha seus arquivos privados.','muted'),notice,grid);root.append(shell);
 c=createExtraWorkspace({currentAccount,invoke,requestId,enabled,onChange:render});render(c.getState());
 // Existing route must call refresh on session changes; no polling or token storage.
 return {refresh:()=>render(c.getState()),hasUnsaved(){if(disposed)return false;const s=c.getState();return s.dirty||s.hasRetry||s.busy;},dispose(){disposed=true;c.dispose();shell.remove();}};
}
