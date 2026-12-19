(()=>{'use strict';
const panel=document.getElementById('ts-personal');
if(!panel)return;
const toggle=panel.querySelector('#ts-personal-toggle'),content=panel.querySelector('#ts-personal-content'),notice=panel.querySelector('#ts-personal-status'),favorites=panel.querySelector('#ts-favorites'),recent=panel.querySelector('#ts-recent'),suggestions=panel.querySelector('#ts-suggestions'),forget=panel.querySelector('#ts-personal-forget'),clearRecent=panel.querySelector('#ts-recent-clear');
const KEY='tamao.studio.catalog.personal.v1',LIMIT=12;
const cards=[...document.querySelectorAll('.ts-grid > .ts-card')];
const tools=new Map();
for(const card of cards){
 const href=card.getAttribute('href'),title=card.querySelector('strong')?.textContent.trim();
 if(!/^\/ferramentas\/[a-z0-9-]+\/$/.test(href||'')||!title)continue;
 tools.set(href,{card,title,group:card.closest('.ts-group'),button:null});
}
const clean=(value,limit)=>Array.isArray(value)?[...new Set(value.filter(x=>typeof x==='string'&&tools.has(x)))].slice(0,limit):[];
let enabled=false,volatile=false,state={favorites:[],recent:[]};
function readStored(){
 try{
  const saved=JSON.parse(localStorage.getItem(KEY)||'null');
  enabled=saved?.enabled===true;
  state=enabled?{favorites:clean(saved.favorites,tools.size),recent:clean(saved.recent,LIMIT)}:{favorites:[],recent:[]};
  volatile=false;
  return true;
 }catch{volatile=true;return false;}
}
readStored();
function refreshBeforeChange(){
 if(!enabled)return false;
 if(!volatile)readStored();
 if(!enabled){render();say('Personalização desativada em outra aba.');return false;}
 return true;
}
function save(){
 try{localStorage.setItem(KEY,JSON.stringify({enabled:true,favorites:state.favorites,recent:state.recent}));volatile=false;}
 catch{volatile=true;}
}
function say(text){notice.textContent=text+(volatile?' O armazenamento está indisponível; alterações valem apenas nesta página.':'');}
function remember(href){
 if(!tools.has(href)||!refreshBeforeChange())return;
 state.recent=[href,...state.recent.filter(x=>x!==href)].slice(0,LIMIT);
 save();renderLists();
}
function link(href){
 const a=document.createElement('a');a.href=href;a.textContent=tools.get(href).title;
 a.addEventListener('click',()=>remember(href));return a;
}
function renderList(target,paths,emptyText){
 target.replaceChildren();
 if(!paths.length){const p=document.createElement('p');p.textContent=emptyText;target.append(p);return;}
 for(const href of paths)target.append(link(href));
}
function renderLists(){
 const selectedPaths=new Set(state.favorites);
 renderList(favorites,state.favorites,'Salve uma ferramenta usando o botão de favorito no catálogo.');
 renderList(recent,state.recent,'As ferramentas abertas pelo catálogo aparecerão aqui.');
 const source=state.favorites[0]||state.recent[0];
 const group=source?tools.get(source)?.group:null;
 const related=group?[...tools].filter(([href,t])=>t.group===group&&href!==source&&!state.favorites.includes(href)&&!state.recent.includes(href)).slice(0,3).map(([href])=>href):[];
 renderList(suggestions,related,'Escolha uma ferramenta para ver outras da mesma categoria.');
 clearRecent.disabled=state.recent.length===0;
 for(const [href,t] of tools){
  if(!t.button)continue;
  const selected=selectedPaths.has(href);
  if(t.button.getAttribute('aria-pressed')===String(selected))continue;
  t.button.setAttribute('aria-pressed',String(selected));t.button.textContent=selected?'★ Favorito':'☆ Favoritar';
  t.button.setAttribute('aria-label',(selected?'Remover dos favoritos: ':'Favoritar: ')+t.title);
 }
}
function toggleFavorite(href){
 if(!refreshBeforeChange())return;
 const selected=state.favorites.includes(href);
 state.favorites=selected?state.favorites.filter(x=>x!==href):[href,...state.favorites];
 save();renderLists();say(selected?'Ferramenta removida dos favoritos.':'Ferramenta adicionada aos favoritos.');
}
function mount(){
 for(const [href,t] of tools){
  if(t.button)continue;
  const wrapper=document.createElement('div');wrapper.className='ts-personal-card';
  t.card.before(wrapper);wrapper.append(t.card);
  const b=document.createElement('button');b.type='button';b.className='ts-favorite-button';
  b.addEventListener('click',()=>toggleFavorite(href));wrapper.append(b);t.button=b;
 }
}
function unmount(){
 for(const t of tools.values())if(t.button){const wrapper=t.card.parentElement;wrapper.before(t.card);wrapper.remove();t.button=null;}
}
function render(){
 toggle.hidden=enabled;content.hidden=!enabled;forget.hidden=!enabled;
 if(enabled){mount();renderLists();}else{unmount();favorites.replaceChildren();recent.replaceChildren();suggestions.replaceChildren();}
}
document.getElementById('ts-shortcuts')?.addEventListener('click',event=>{
 const link=event.target.closest('a');
 if(link)remember(link.getAttribute('href'));
});
for(const [href,t] of tools)t.card.addEventListener('click',()=>remember(href));
toggle.addEventListener('click',()=>{enabled=true;save();render();say('Personalização ativada neste navegador.');forget.focus();});
forget.addEventListener('click',()=>{
 enabled=false;state={favorites:[],recent:[]};
 try{localStorage.removeItem(KEY);volatile=false;}catch{volatile=true;}
 render();say(volatile?'Não foi possível limpar o armazenamento do navegador. Limpe os dados deste site nas configurações do navegador.':'Favoritos e histórico apagados. Personalização desativada.');toggle.focus();
});
clearRecent.addEventListener('click',()=>{if(!refreshBeforeChange())return;state.recent=[];save();renderLists();say('Histórico recente limpo.');forget.focus();});
function synchronize(){
 if(!readStored())return;
 render();
 say(enabled?'Personalização sincronizada neste navegador.':'Personalização desativada neste navegador.');
}
window.addEventListener('storage',event=>{
 if(event.key!==KEY&&event.key!==null)return;
 if(event.storageArea!==localStorage)return;
 synchronize();
});
window.addEventListener('pageshow',event=>{if(event.persisted&&!volatile)synchronize();});
render();panel.hidden=false;
// The optional panel is initially hidden. A direct link may be resolved
// before it is revealed, so restore only this explicit fragment's position.
if(location.hash==='#ts-personal')panel.scrollIntoView({block:'start',behavior:'instant'});
if(enabled&&volatile)say('Personalização temporária.');
})();