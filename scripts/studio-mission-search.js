(()=>{'use strict';
const panel=document.getElementById('ts-mission-search');if(!panel)return;
const input=document.getElementById('ts-mission-query'),status=document.getElementById('ts-mission-status'),clear=document.getElementById('ts-mission-clear');
const cards=[...document.querySelectorAll('[data-mission]')];
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ignore=new Set('a o os as um uma de do da dos das e ou em para por com meu minha meus minhas quero preciso gostaria fazer como hoje'.split(' '));
const words=s=>[...new Set(normalize(s).split(' ').filter(t=>t.length>1&&!ignore.has(t)))];
const entries=cards.map(card=>({card,terms:new Set(words(card.dataset.keywords+' '+card.querySelector('h3').textContent))}));
function filter(){
 const query=words(input.value);
 const hasQuery=normalize(input.value).length>0;
 let matches=0;
 for(const {card,terms} of entries){
  const matched=query.some(t=>terms.has(t));
  card.hidden=hasQuery&&!matched;
  if(!card.hidden)matches++;
 }
 status.textContent=!hasQuery?'8 planos disponíveis.':matches?matches+' plano(s) relacionado(s). Confira o resultado antes de escolher.':'Nenhum plano relacionado. Tente outra palavra ou veja todos os planos.';
}
input.addEventListener('input',filter);clear.addEventListener('click',()=>{input.value='';filter();input.focus();});
panel.hidden=false;filter();
})();
